/**
 * GameStore sobre PostgreSQL. Garantias (docs/central-system.md §5):
 * - `lockCharacter`/`lockTile` usam `SELECT … FOR UPDATE`;
 * - `claimDueJob` é um UPDATE condicional: sob concorrência, só uma transação vence;
 * - `finishJob` impõe a máquina de estados do domínio no próprio UPDATE.
 */
import type { ClanRanks, RelationKind, RelationStatus } from '../../domain/clan';
import type { ClanApplication, ClanMember, ClanTexts, ClanTreasuryEntry, LockedClan, NewClan } from '../../application/clan-ports';
import * as clans from './pg-clan-store';
import type { LedgerEntry } from '../../domain/trade';
import { type ActionJob, type JobStatus, canTransition } from '../../domain/action-job';
import type { ArmorInstance, AttributeId, WeaponInstance } from '../../domain/combat';
import type { RecipeDefinition, ResourceDefinition } from '../../domain/content';
import type { CreatureContent } from '../../domain/game-content';
import type { InventoryStack } from '../../domain/craft';
import type { CharacterSkill } from '../../domain/skills';
import type { AuditEntry } from '../../application/admin-ports';
import { appendAuditRow } from './pg-admin-store';
import type { TileState } from '../../domain/gather';
import { hexesInRadius, type Axial } from '../../domain/hex';
import type { TileOwner } from '../../domain/territory';
import type { ClanWar, ControlTower } from '../../domain/war';
import * as pgWars from './pg-war-store';
import { createPgCityStore } from './pg-city-store';
import { createPgP2pMarketStore } from './pg-p2p-market-store';
import type { TileModularPatch } from '../../application/ports';
import { createPgChatStore } from './pg-chat-store';
import type { Level } from '../../domain/walk';
import type { TileObjectState } from '../../domain/object-life';
import type { DungeonInstance } from '../../domain/dungeon';
import type { AreaTile, CharacterRecord, DueRegrowth, DungeonTileWrite, TileObjectWrite, GameEvent, GameEventType, GameStore, GatherApplication, InsertCharacterOutcome, InventoryChange, NewCharacter, OutboxEvent } from '../../application/ports';
import { type CharacterRow, type JobRow, type RecipeRow, type ResourceRow, type CreatureRow, CREATURE_SELECT, EPOCH_MS, toCharacter, toCreature, toJob, toRecipe, toResource, healthColumns, JOB_COLUMNS, RECIPE_SELECT, RESOURCE_SELECT } from './pg-rows';
import type { SqlTx } from './sql';
import type { Quality, ToolInstance } from '../../domain/quality';

const ALL_STATUSES: readonly JobStatus[] = ['PENDING', 'RESOLVING', 'DONE', 'CANCELLED'];
const MS = 'to_timestamp($MS::double precision / 1000)';
const ms = (placeholder: string) => MS.replace('$MS', placeholder);

export class PgGameStore implements GameStore {
  /**
   * O atlas planetário completa o que não está em `hex_tiles`: com o mundo planetário (spec 048) os hexes não cabem na
   * tabela, e o terreno vem do mesmo gerador determinístico que o caminho de memória usa (`tileFallback`).
   */
  constructor(
    private readonly tx: SqlTx,
    private readonly atlas?: { sampleTile(coord: Axial, level: Level): { terrain: string; object?: string | null } | null },
  ) {}

  async insertCharacter(c: NewCharacter, maxPerPlayer: number): Promise<InsertCharacterOutcome> {
    // A trava na linha do jogador serializa criações concorrentes da mesma conta: sem ela, duas transações contariam
    // o mesmo total e ambas inseririam além do limite.
    const player = await this.tx.query<{ status: string; characters_closed: boolean }>(
      'SELECT status, characters_closed FROM players WHERE id = $1 FOR UPDATE',
      [c.playerId],
    );
    const p = player.rows[0];
    if (p && (p.status !== 'active' || p.characters_closed)) return 'ACCOUNT_CLOSED';
    const owned = await this.tx.query('SELECT COUNT(*)::int AS n FROM characters WHERE player_id = $1', [c.playerId]);
    if ((owned.rows[0] as { n: number }).n >= maxPerPlayer) return 'CHARACTER_LIMIT';
    const { rows } = await this.tx.query(
      // Sem alvo no ON CONFLICT: vale tanto o nome exato quanto a chave de unicidade (migração 008, RT03 S-12).
      `INSERT INTO characters (id, player_id, char_name, char_name_key, char_name_skeleton, q_coord, r_coord, inventory_weight_max, is_online, health_current, health_max)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10) ON CONFLICT DO NOTHING RETURNING id`,
      [c.id, c.playerId, c.name, c.nameKey, c.nameSkeleton, c.position.q, c.position.r, c.inventoryWeightMax, c.isOnline, c.healthMax],
    );
    if (rows.length === 0) return 'NAME_TAKEN';
    for (const skill of c.skills) {
      await this.tx.query(
        `INSERT INTO character_skills (character_id, skill_id, value, is_locked)
         VALUES ($1, (SELECT id FROM skills WHERE skill_name = $2), $3, $4)`,
        [c.id, skill.skillId, skill.value, skill.isLocked],
      );
    }
    for (const [itemKey, quantity] of Object.entries(c.startingItems)) {
      await this.tx.query(
        `INSERT INTO character_inventory (character_id, item_id, quantity) VALUES ($1, (SELECT id FROM items WHERE item_key = $2), $3)`,
        [c.id, itemKey, quantity],
      );
    }
    await this.tx.query(
      `UPDATE characters SET inventory_weight_current = (
         SELECT COALESCE(SUM(i.weight * ci.quantity), 0) FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE ci.character_id = $1)
       WHERE id = $1`,
      [c.id],
    );
    return 'OK';
  }

  async setSkillLock(characterId: string, skillId: string, isLocked: boolean): Promise<void> {
    await this.tx.query(
      `UPDATE character_skills SET is_locked = $3
        WHERE character_id = $1 AND skill_id = (SELECT id FROM skills WHERE skill_name = $2)`,
      [characterId, skillId, isLocked],
    );
  }

  async setPlayerOnline(playerId: string, isOnline: boolean): Promise<void> {
    await this.tx.query('UPDATE characters SET is_online = $2 WHERE player_id = $1', [playerId, isOnline]);
  }

  async deleteCharactersOf(playerId: string): Promise<number> {
    // Fecha o rol antes de apagar (RT04 S-20). O UPDATE trava a linha do jogador: uma criação em curso (que a trava
    // com FOR UPDATE) termina antes e é apagada aqui; uma posterior vê o rol fechado.
    await this.tx.query('UPDATE players SET characters_closed = TRUE WHERE id = $1', [playerId]);
    // Solta o busy_job antes: a FK characters → action_jobs não tem cascata (jobs caem em cascata ao apagar o personagem).
    await this.tx.query('UPDATE characters SET busy_job_id = NULL WHERE player_id = $1', [playerId]);
    await this.tx.query('DELETE FROM event_outbox WHERE character_id IN (SELECT id FROM characters WHERE player_id = $1)', [playerId]);
    await clans.forgetCharactersOf(this.tx, playerId);
    const { rows } = await this.tx.query('DELETE FROM characters WHERE player_id = $1 RETURNING id', [playerId]);
    return rows.length;
  }

  async moveCharacter(characterId: string, to: Axial, level: Level = 0): Promise<void> {
    await this.tx.query('UPDATE characters SET q_coord = $2, r_coord = $3, level = $4 WHERE id = $1', [characterId, to.q, to.r, level]);
  }

  async markAllOffline(): Promise<void> {
    await this.tx.query('UPDATE characters SET is_online = FALSE WHERE is_online');
  }

  /** Personagem, skills e ferramentas num só comando (spec 019: eram três idas e voltas em toda ação). */
  async lockCharacter(characterId: string): Promise<CharacterRecord | null> {
    const { rows } = await this.tx.query<CharacterRow & { skills: Array<[string, number, boolean]>; tools: Array<[string, Quality, number | null]> }>(
      `SELECT c.id, c.player_id, c.q_coord, c.r_coord, c.level, c.is_online, c.busy_job_id, c.inventory_weight_current, c.inventory_weight_max, c.coins, c.last_pvp_at, ${healthColumns('c.')},
              (SELECT COALESCE(json_agg(json_build_array(s.skill_name, cs.value, cs.is_locked) ORDER BY s.id), '[]')
                 FROM character_skills cs JOIN skills s ON s.id = cs.skill_id WHERE cs.character_id = c.id) AS skills,
              (SELECT COALESCE(json_agg(json_build_array(t.tag, t.quality, t.speed) ORDER BY t.tag, t.quality, t.speed), '[]')
                 FROM (SELECT DISTINCT i.effects->>'tool_tag' AS tag, ci.quality, (i.effects->>'tool_speed')::float8 AS speed
                         FROM character_inventory ci JOIN items i ON i.id = ci.item_id
                        WHERE ci.character_id = c.id AND i.effects ? 'tool_tag') t) AS tools
         FROM characters c WHERE c.id = $1 FOR UPDATE OF c`,
      [characterId],
    );
    const row = rows[0];
    if (!row) return null;
    const skills = row.skills.map(([skillId, value, isLocked]) => ({ skillId, value, isLocked }));
    // velocidade só quando o item a define (Q11): ausente vale 1
    const tools = row.tools.map(([tag, quality, speed]): ToolInstance => (speed === null ? { tag, quality } : { tag, quality, speed }));
    return toCharacter(row, skills, tools);
  }

  async lockTile(coord: Axial, level: Level = 0): Promise<TileState | null> {
    type LockTileRow = { terrain_type: string; object_id: string | null; resources: Record<string, number>; sanctuary: boolean; owner_character_id: string | null; owner_clan_id: string | null; floor_type: string | null; floor_mask: number; wall_type: string | null; wall_mask: number };
    const { rows } = await this.tx.query<LockTileRow>(
      'SELECT terrain_type, object_id, resources, sanctuary, owner_character_id, owner_clan_id, floor_type, floor_mask, wall_type, wall_mask FROM hex_tiles WHERE level = $3 AND q_coord = $1 AND r_coord = $2 FOR UPDATE',
      [coord.q, coord.r, level],
    );
    const row = rows[0];
    if (!row) {
      // Mundo planetário (spec 048): fora de `hex_tiles` o hex existe no atlas, e é ele que diz terreno e obstáculo.
      const tile = this.atlas?.sampleTile(coord, level);
      if (!tile) return null;
      return { coord: { q: coord.q, r: coord.r }, terrain: tile.terrain, object: tile.object ?? null, resources: {}, sanctuary: false };
    }
    const owner = row.owner_character_id || row.owner_clan_id ? { characterId: row.owner_character_id, clanId: row.owner_clan_id } : undefined;
    return {
      coord: { q: coord.q, r: coord.r }, terrain: row.terrain_type, object: row.object_id, resources: row.resources,
      ...(row.sanctuary ? { sanctuary: true } : {}), ...(owner ? { owner } : {}),
      ...(row.floor_mask ? { floorType: row.floor_type, floorMask: row.floor_mask } : {}),
      ...(row.wall_mask ? { wallType: row.wall_type, wallMask: row.wall_mask } : {}),
    };
  }

  async readArea(center: Axial, radius: number, levels: readonly Level[]): Promise<AreaTile[]> {
    // Caixa delimitadora (usa a PK) + distância hexagonal exata, nos níveis pedidos; sem trava (só planeja o caminho).
    const { rows } = await this.tx.query<{ level: number; q_coord: number; r_coord: number; terrain_type: string; object_id: string | null; floor_type: string | null; floor_mask: number; wall_type: string | null; wall_mask: number }>(
      `SELECT level, q_coord, r_coord, terrain_type, object_id, floor_type, floor_mask, wall_type, wall_mask FROM hex_tiles
        WHERE level = ANY($4::smallint[]) AND q_coord BETWEEN $1::int - $3::int AND $1::int + $3::int
          AND r_coord BETWEEN $2::int - $3::int AND $2::int + $3::int
          AND (abs(q_coord - $1::int) + abs(r_coord - $2::int) + abs(q_coord + r_coord - $1::int - $2::int)) <= 2 * $3::int`,
      [center.q, center.r, radius, [...levels]],
    );
    const stored = rows.map((r) => ({
      q: r.q_coord, r: r.r_coord, level: r.level as Level, terrain: r.terrain_type, object: r.object_id,
      ...(r.floor_mask ? { floorType: r.floor_type, floorMask: r.floor_mask } : {}),
      ...(r.wall_mask ? { wallType: r.wall_type, wallMask: r.wall_mask } : {}),
    }));
    // Sem mundo na tabela (planetário, spec 048), o terreno vem do atlas — o mesmo que o caminho de memória amostra.
    return stored.length > 0 || !this.atlas ? stored : this.sampledArea(center, radius, levels);
  }

  private sampledArea(center: Axial, radius: number, levels: readonly Level[]): AreaTile[] {
    const out: AreaTile[] = [];
    for (const level of levels) {
      for (const coord of hexesInRadius(center, radius)) {
        const tile = this.atlas?.sampleTile(coord, level);
        if (tile) out.push({ q: coord.q, r: coord.r, level, terrain: tile.terrain, object: tile.object ?? null });
      }
    }
    return out;
  }

  async getResource(resourceId: string): Promise<ResourceDefinition | null> {
    const { rows } = await this.tx.query<ResourceRow>(`${RESOURCE_SELECT} WHERE rd.id = $1`, [resourceId]);
    return rows[0] ? toResource(rows[0]) : null;
  }

  async insertJob(job: ActionJob): Promise<void> {
    await this.tx.query(
      `INSERT INTO action_jobs (id, character_id, action_type, resource_id, q_coord, r_coord, status, created_at, completes_at, craft, hunt, walk, build, explore, trade)
       VALUES ($1, $2, $3, $4, $5, $6, $7, ${ms('$8')}, ${ms('$9')}, $10, $11, $12, $13, $14, $15)`,
      [
        job.id, job.characterId, job.type, job.resourceId, job.target.q, job.target.r, job.status, job.createdAt, job.completesAt,
        job.craft ? JSON.stringify(job.craft) : null, job.hunt ? JSON.stringify(job.hunt) : null, job.walk ? JSON.stringify(job.walk) : null,
        job.build ? JSON.stringify(job.build) : null, job.explore ? JSON.stringify(job.explore) : null, job.trade ? JSON.stringify(job.trade) : null,
      ],
    );
  }

  membershipOf(characterId: string): Promise<{ clanId: string; rankId: number } | null> {
    return clans.membershipOf(this.tx, characterId);
  }

  lockClan(clanId: string): Promise<LockedClan | null> {
    return clans.lockClan(this.tx, clanId);
  }

  insertClan(clan: NewClan): Promise<'OK' | 'NAME_TAKEN' | 'TAG_TAKEN'> {
    return clans.insertClan(this.tx, clan);
  }

  async deleteClan(clanId: string): Promise<void> {
    await this.tx.query('DELETE FROM clans WHERE id = $1', [clanId]);
  }

  putMember(clanId: string, member: ClanMember): Promise<void> {
    return clans.putMember(this.tx, clanId, member);
  }

  async removeMember(characterId: string): Promise<void> {
    await this.tx.query('DELETE FROM clan_members WHERE character_id = $1', [characterId]);
  }

  setRanks(clanId: string, ranks: ClanRanks, removed: readonly number[]): Promise<void> {
    return clans.setRanks(this.tx, clanId, ranks, removed);
  }

  setClanTexts(clanId: string, texts: ClanTexts): Promise<void> {
    return clans.setClanTexts(this.tx, clanId, texts);
  }

  characterIdByNameKey(nameKey: string): Promise<string | null> {
    return clans.characterIdByNameKey(this.tx, nameKey);
  }

  putInvite(invite: { clanId: string; characterId: string; invitedBy: string; at: number }): Promise<'OK' | 'ALREADY_INVITED'> {
    return clans.putInvite(this.tx, invite);
  }

  takeInvite(clanId: string, characterId: string): Promise<boolean> {
    return clans.takeInvite(this.tx, clanId, characterId);
  }

  async dropInvitesOf(characterId: string): Promise<void> {
    await this.tx.query('DELETE FROM clan_invites WHERE character_id = $1', [characterId]);
  }

  setRecruiting(clanId: string, open: boolean): Promise<void> {
    return clans.setRecruiting(this.tx, clanId, open);
  }

  putApplication(application: ClanApplication): Promise<'OK' | 'ALREADY_APPLIED'> {
    return clans.putApplication(this.tx, application);
  }

  takeApplication(clanId: string, characterId: string): Promise<boolean> {
    return clans.takeApplication(this.tx, clanId, characterId);
  }

  dropApplicationOf(characterId: string): Promise<string | null> {
    return clans.dropApplicationOf(this.tx, characterId);
  }

  addCircular(circular: { clanId: string; authorId: string; body: string; at: number }): Promise<number> {
    return clans.addCircular(this.tx, circular);
  }

  updateTreasury(
    clanId: string,
    next: { treasury: number; arrears: number; lastUpkeepWeek?: number },
    entries: readonly { kind: ClanTreasuryEntry['kind']; delta: number; characterId: string | null; at: number }[],
  ): Promise<void> {
    return clans.updateTreasury(this.tx, clanId, next, entries);
  }

  listClansDueUpkeep(week: number, limit: number): Promise<string[]> {
    return clans.listClansDueUpkeep(this.tx, week, limit);
  }

  getRelation(clanA: string, clanB: string): Promise<{ kind: RelationKind; status: RelationStatus; proposedBy: string } | null> {
    return clans.getRelation(this.tx, clanA, clanB);
  }

  countActiveAllies(clanId: string): Promise<number> {
    return clans.countActiveAllies(this.tx, clanId);
  }

  putRelation(rel: { clanA: string; clanB: string; kind: RelationKind; status: RelationStatus; proposedBy: string; at: number }): Promise<void> {
    return clans.putRelation(this.tx, rel);
  }

  deleteRelation(clanA: string, clanB: string): Promise<boolean> {
    return clans.deleteRelation(this.tx, clanA, clanB);
  }

  recalculateRankings(now: number): Promise<{ characters: number; clans: number }> {
    return clans.recalculateRankings(this.tx, now);
  }

  /** Um comando: os lançamentos e o saldo juntos; o CHECK (coins >= 0) recusa o saldo negativo e desfaz a transação. */
  async postLedger(characterId: string, entries: readonly LedgerEntry[], jobId: string, at: number): Promise<void> {
    await this.tx.query(
      `WITH e AS (SELECT * FROM unnest($2::bigint[], $3::text[], $4::text[], $5::text[]) AS t(delta, source, sink, reason)),
            c AS (UPDATE characters SET coins = coins + (SELECT sum(delta) FROM e) WHERE id = $1 RETURNING id)
       INSERT INTO coin_ledger (character_id, delta, source, sink, reason, job_id, occurred_at)
       SELECT c.id, e.delta, e.source, e.sink, e.reason, $6, ${ms('$7')} FROM c, e`,
      [characterId, entries.map((e) => e.delta), entries.map((e) => e.source), entries.map((e) => e.sink), entries.map((e) => e.reason), jobId, at],
    );
  }

  async lastPortalVisit(characterId: string, portalId: string): Promise<number | null> {
    const { rows } = await this.tx.query<{ at: string | number }>(
      `SELECT ${EPOCH_MS('visited_at')} AS at FROM portal_visits WHERE character_id = $1 AND portal_id = $2`,
      [characterId, portalId],
    );
    return rows[0] ? Number(rows[0].at) : null;
  }

  async lockWorldCounter(name: string): Promise<number> {
    // a linha nasce em 0 na primeira vez, para que o FOR UPDATE tenha o que travar
    await this.tx.query('INSERT INTO world_counters (name, value) VALUES ($1, 0) ON CONFLICT (name) DO NOTHING', [name]);
    const { rows } = await this.tx.query<{ value: string | number }>('SELECT value FROM world_counters WHERE name = $1 FOR UPDATE', [name]);
    return Number(rows[0]?.value ?? 0);
  }

  async setWorldCounter(name: string, value: number): Promise<void> {
    await this.tx.query(
      'INSERT INTO world_counters (name, value) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value',
      [name, value],
    );
  }

  async recordPortalVisit(characterId: string, portalId: string, at: number): Promise<void> {
    await this.tx.query(
      `INSERT INTO portal_visits (character_id, portal_id, visited_at) VALUES ($1, $2, ${ms('$3')})
       ON CONFLICT (character_id, portal_id) DO UPDATE SET visited_at = EXCLUDED.visited_at`,
      [characterId, portalId, at],
    );
  }

  async setCharacterBusy(characterId: string, jobId: string | null): Promise<void> {
    const { rows } = await this.tx.query('UPDATE characters SET busy_job_id = $2 WHERE id = $1 RETURNING id', [characterId, jobId]);
    if (rows.length === 0) throw new Error(`personagem inexistente: ${characterId}`);
  }
  async setHealth(characterId: string, current: number, updatedAt: number): Promise<void> {
    const { rows } = await this.tx.query(`UPDATE characters SET health_current = $2, health_updated_at = ${ms('$3')} WHERE id = $1 RETURNING id`, [characterId, current, updatedAt]);
    if (rows.length === 0) throw new Error(`personagem inexistente: ${characterId}`);
  }

  async setLastPvpAt(characterId: string, at: number): Promise<void> {
    const { rows } = await this.tx.query('UPDATE characters SET last_pvp_at = $2 WHERE id = $1 RETURNING id', [characterId, at]);
    if (rows.length === 0) throw new Error(`personagem inexistente: ${characterId}`);
  }

  async setTileSanctuary(coord: Axial, sanctuary: boolean, level: Level = 0): Promise<void> {
    const { rows } = await this.tx.query('UPDATE hex_tiles SET sanctuary = $4 WHERE level = $3 AND q_coord = $1 AND r_coord = $2 RETURNING q_coord', [coord.q, coord.r, level, sanctuary]);
    if (rows.length === 0) throw new Error(`hexágono inexistente: (${coord.q}, ${coord.r}, ${level})`);
  }

  async setTileOwner(coord: Axial, owner: TileOwner | null, claimedAt: number, taxWeek: number): Promise<void> {
    const charId = owner?.characterId ?? null;
    const clanId = owner?.clanId ?? null;
    const { rows } = await this.tx.query(
      'UPDATE hex_tiles SET owner_character_id = $3, owner_clan_id = $4, claimed_at = $5, last_tax_week = $6 WHERE level = 0 AND q_coord = $1 AND r_coord = $2 RETURNING q_coord',
      [coord.q, coord.r, charId, clanId, owner ? claimedAt : 0, owner ? taxWeek : 0],
    );
    if (rows.length === 0) throw new Error(`hexágono inexistente: (${coord.q}, ${coord.r}, 0)`);
  }

  async countOwnedTiles(who: { readonly characterId?: string; readonly clanId?: string }): Promise<number> {
    if (who.characterId) {
      const { rows } = await this.tx.query<{ c: string }>('SELECT COUNT(*)::text AS c FROM hex_tiles WHERE owner_character_id = $1', [who.characterId]);
      return Number(rows[0]?.c ?? 0);
    }
    if (who.clanId) {
      const { rows } = await this.tx.query<{ c: string }>('SELECT COUNT(*)::text AS c FROM hex_tiles WHERE owner_clan_id = $1', [who.clanId]);
      return Number(rows[0]?.c ?? 0);
    }
    return 0;
  }

  insertWar = (w: ClanWar) => pgWars.insertWar(this.tx, w);
  findWar = (id: string) => pgWars.findWar(this.tx, id);
  findActiveWarBetween = (a: string, b: string) => pgWars.findActiveWarBetween(this.tx, a, b);
  hasActiveTruce = (id: string, now: number) => pgWars.hasActiveTruce(this.tx, id, now);
  listWarsOf = (id: string) => pgWars.listWarsOf(this.tx, id);
  addWarScore = (id: string, s: 'attacker' | 'defender', p: number) => pgWars.addWarScore(this.tx, id, s, p);
  finishWar = (id: string, w: string | null, t: number) => pgWars.finishWar(this.tx, id, w, t);
  putControlTower = (t: ControlTower) => pgWars.putControlTower(this.tx, t);
  lockControlTower = (c: Axial) => pgWars.lockControlTower(this.tx, c);
  updateControlTowerHealth = (c: Axial, h: number) => pgWars.updateControlTowerHealth(this.tx, c, h);
  get cities() { return createPgCityStore(this.tx); }
  get p2pMarket() { return createPgP2pMarketStore(this.tx); }
  get chat() { return createPgChatStore(this.tx); }
  deleteControlTower = (c: Axial) => pgWars.deleteControlTower(this.tx, c);


  async claimDueJob(jobId: string, now: number): Promise<ActionJob | null> {
    const { rows } = await this.tx.query<JobRow>(
      `UPDATE action_jobs SET status = 'RESOLVING'
        WHERE id = $1 AND status = 'PENDING' AND completes_at <= ${ms('$2')}
        RETURNING ${JOB_COLUMNS}`,
      [jobId, now],
    );
    return rows[0] ? toJob(rows[0]) : null;
  }

  async findJob(jobId: string): Promise<ActionJob | null> {
    const { rows } = await this.tx.query<JobRow>(`SELECT ${JOB_COLUMNS} FROM action_jobs WHERE id = $1`, [jobId]);
    return rows[0] ? toJob(rows[0]) : null;
  }

  async rearmJob(jobId: string, next: Pick<ActionJob, 'target' | 'completesAt' | 'walk'>): Promise<void> {
    const { rows } = await this.tx.query(
      `UPDATE action_jobs SET status = 'PENDING', q_coord = $2, r_coord = $3, completes_at = ${ms('$4')}, walk = $5
        WHERE id = $1 AND status = 'RESOLVING' RETURNING id`,
      [jobId, next.target.q, next.target.r, next.completesAt, next.walk ? JSON.stringify(next.walk) : null],
    );
    if (rows.length === 0) throw new Error(`só se rearma job em resolução: ${jobId}`);
  }

  async redirectWalk(jobId: string, walk: NonNullable<ActionJob['walk']>): Promise<boolean> {
    // SKIP LOCKED: se a resolução do passo trava o job agora, não espera (evita o impasse com a trava do personagem).
    const { rows } = await this.tx.query(
      `UPDATE action_jobs SET walk = $2
        WHERE id = (SELECT id FROM action_jobs WHERE id = $1 AND status = 'PENDING' FOR UPDATE SKIP LOCKED) RETURNING id`,
      [jobId, JSON.stringify(walk)],
    );
    return rows.length > 0;
  }

  async finishJob(jobId: string, status: 'DONE' | 'CANCELLED'): Promise<void> {
    const allowedFrom = ALL_STATUSES.filter((from) => canTransition(from, status));
    const { rows } = await this.tx.query<{ status: string }>(
      `UPDATE action_jobs SET status = $2 WHERE id = $1 AND status = ANY($3::text[]) RETURNING status`,
      [jobId, status, allowedFrom],
    );
    if (rows.length === 0) throw new Error(`transição inválida ou job inexistente: ${jobId} -> ${status}`);
  }

  async applyGather(application: GatherApplication): Promise<void> {
    await this.takeFromTile(application);
    if (application.quantity > 0) await this.addToInventory(application);
    await this.tx.query('UPDATE characters SET inventory_weight_current = inventory_weight_current + $2 WHERE id = $1', [
      application.characterId,
      application.weightAddedGrams,
    ]);
    for (const skill of application.skills) {
      await this.tx.query(
        `UPDATE character_skills SET value = $3
          WHERE character_id = $1 AND skill_id = (SELECT id FROM skills WHERE skill_name = $2)`,
        [application.characterId, skill.skillId, skill.value],
      );
    }
  }

  async getRecipe(recipeId: string): Promise<RecipeDefinition | null> {
    const { rows } = await this.tx.query<RecipeRow>(`${RECIPE_SELECT} WHERE rd.id = $1`, [recipeId]);
    return rows[0] ? toRecipe(rows[0]) : null;
  }

  async getCreature(creatureId: string): Promise<CreatureContent | null> {
    const { rows } = await this.tx.query<CreatureRow>(`${CREATURE_SELECT} WHERE id = $1`, [creatureId]);
    return rows[0] ? toCreature(rows[0]) : null;
  }

  async listCreatures(): Promise<CreatureContent[]> {
    const { rows } = await this.tx.query<CreatureRow>(`${CREATURE_SELECT} ORDER BY id`);
    return rows.map(toCreature);
  }

  async gearOf(characterId: string): Promise<{ weapons: WeaponInstance[]; armors: ArmorInstance[] }> {
    // ordem por item e qualidade (a mesma da memória)
    const { rows } = await this.tx.query<{ quality: Quality; damage: number | null; attribute: AttributeId | null; armor: number | null }>(
      `SELECT ci.quality, (i.effects->>'weapon_damage')::float8 AS damage, i.effects->>'weapon_attribute' AS attribute, (i.effects->>'armor_value')::float8 AS armor
         FROM character_inventory ci JOIN items i ON i.id = ci.item_id
        WHERE ci.character_id = $1 AND ci.quantity > 0 AND (i.effects ? 'weapon_damage' OR i.effects ? 'armor_value')
        ORDER BY i.item_key, array_position(ARRAY['COMMON','EXCELLENT','MASTERWORK']::varchar[], ci.quality)`,
      [characterId],
    );
    return {
      weapons: rows.flatMap((r) => (r.damage !== null && r.attribute !== null ? [{ damage: r.damage, attribute: r.attribute, quality: r.quality }] : [])),
      armors: rows.flatMap((r) => (r.armor !== null ? [{ armor: r.armor, quality: r.quality }] : [])),
    };
  }

  async inventoryOf(characterId: string): Promise<InventoryStack[]> {
    const { rows } = await this.tx.query<{ item_key: string; quality: Quality; quantity: number }>(
      `SELECT i.item_key, ci.quality, ci.quantity FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE ci.character_id = $1
        ORDER BY i.item_key, array_position(ARRAY['COMMON','EXCELLENT','MASTERWORK']::varchar[], ci.quality)`,
      [characterId],
    );
    return rows.map((r) => ({ itemId: r.item_key, quality: r.quality, quantity: r.quantity }));
  }

  async itemWeights(itemIds: readonly string[]): Promise<Record<string, number>> {
    const { rows } = await this.tx.query<{ item_key: string; weight: number }>('SELECT item_key, weight FROM items WHERE item_key = ANY($1::text[])', [itemIds]);
    return Object.fromEntries(rows.map((r) => [r.item_key, r.weight]));
  }

  async changeInventory(characterId: string, change: InventoryChange): Promise<void> {
    for (const stack of change.remove) await this.takeStack(characterId, stack);
    for (const stack of change.add) {
      await this.tx.query(
        `INSERT INTO character_inventory (character_id, item_id, quality, quantity) VALUES ($1, (SELECT id FROM items WHERE item_key = $2), $3, $4)
         ON CONFLICT (character_id, item_id, quality) DO UPDATE SET quantity = character_inventory.quantity + EXCLUDED.quantity`,
        [characterId, stack.itemId, stack.quality, stack.quantity],
      );
    }
    await this.tx.query(
      `UPDATE characters SET inventory_weight_current = (
         SELECT COALESCE(SUM(i.weight * ci.quantity), 0) FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE ci.character_id = $1)
       WHERE id = $1`,
      [characterId],
    );
  }

  async saveSkills(characterId: string, skills: readonly CharacterSkill[]): Promise<void> {
    for (const skill of skills) {
      await this.tx.query(
        `INSERT INTO character_skills (character_id, skill_id, value, is_locked) VALUES ($1, (SELECT id FROM skills WHERE skill_name = $2), $3, $4)
         ON CONFLICT (character_id, skill_id) DO UPDATE SET value = EXCLUDED.value, is_locked = EXCLUDED.is_locked`,
        [characterId, skill.skillId, skill.value, skill.isLocked],
      );
    }
  }

  appendAudit(entry: AuditEntry): Promise<void> {
    return appendAuditRow(this.tx, entry);
  }

  async appendEvent(event: GameEvent): Promise<void> {
    await this.tx.query(
      `INSERT INTO event_outbox (event_type, character_id, job_id, occurred_at, payload) VALUES ($1, $2, $3, ${ms('$4')}, $5)`,
      [event.type, event.characterId, event.jobId, event.occurredAt, JSON.stringify(event.payload)],
    );
  }

  async findOverdueJobIds(now: number, limit: number): Promise<string[]> {
    const { rows } = await this.tx.query<{ id: string }>(
      `SELECT id FROM action_jobs WHERE status = 'PENDING' AND completes_at <= ${ms('$1')} ORDER BY completes_at LIMIT $2`,
      [now, limit],
    );
    return rows.map((r) => r.id);
  }

  async fetchUnpublishedEvents(limit: number): Promise<OutboxEvent[]> {
    const { rows } = await this.tx.query<{
      id: string; event_type: GameEventType; character_id: string; job_id: string; occurred_ms: string; payload: Record<string, unknown>; player_id: string;
    }>(
      `SELECT o.id, o.event_type, o.character_id, o.job_id, ROUND(EXTRACT(EPOCH FROM o.occurred_at) * 1000)::bigint AS occurred_ms,
              o.payload, c.player_id
         FROM event_outbox o JOIN characters c ON c.id = o.character_id
        WHERE o.published_at IS NULL ORDER BY o.id LIMIT $1 FOR UPDATE OF o SKIP LOCKED`,
      [limit],
    );
    return rows.map((r) => ({
      eventId: Number(r.id),
      type: r.event_type,
      characterId: r.character_id,
      jobId: r.job_id,
      occurredAt: Number(r.occurred_ms),
      payload: r.payload,
      playerId: r.player_id,
    }));
  }

  async markEventsPublished(eventIds: readonly number[], now: number): Promise<void> {
    await this.tx.query(`UPDATE event_outbox SET published_at = ${ms('$2')} WHERE id = ANY($1::bigint[])`, [eventIds, now]);
  }

  /** Confere o estoque na linha travada e grava o objeto que o domínio calculou (spec 010 FR-002). */
  private async takeFromTile({ tile, level = 0, resource, quantity, after }: GatherApplication): Promise<void> {
    const { rows } = await this.tx.query(
      `UPDATE hex_tiles SET object_id = $5, resources = $6, regrows_at = $7
        WHERE level = $3 AND q_coord = $1 AND r_coord = $2 AND COALESCE((resources->>$4)::int, 0) >= $8
        RETURNING q_coord`,
      [tile.q, tile.r, level, resource.id, after.object, JSON.stringify(after.resources), after.regrowsAt, quantity],
    );
    if (rows.length === 0) throw new Error(`tile inexistente ou recurso insuficiente em ${tile.q},${tile.r}`);
  }

  async lockDueRegrowths(now: number, limit: number): Promise<DueRegrowth[]> {
    const { rows } = await this.tx.query<{ q_coord: number; r_coord: number; level: number; object_id: string | null; resources: Record<string, number>; occupied: boolean }>(
      `SELECT t.q_coord, t.r_coord, t.level, t.object_id, t.resources,
              EXISTS (SELECT 1 FROM characters c WHERE c.q_coord = t.q_coord AND c.r_coord = t.r_coord AND c.level = t.level) AS occupied
         FROM hex_tiles t
        WHERE t.regrows_at IS NOT NULL AND t.regrows_at <= $1
        ORDER BY t.regrows_at, t.level, t.q_coord, t.r_coord
        LIMIT $2
        FOR UPDATE OF t SKIP LOCKED`,
      [now, limit],
    );
    return rows.map((r) => ({ coord: { q: r.q_coord, r: r.r_coord }, level: r.level as Level, object: r.object_id, resources: r.resources, occupied: r.occupied }));
  }

  async writeTileObjects(writes: readonly TileObjectWrite[]): Promise<void> {
    if (writes.length === 0) return;
    const rows = writes.map((w) => ({ level: w.level, q: w.coord.q, r: w.coord.r, object: w.state.object, resources: w.state.resources, regrows_at: w.state.regrowsAt }));
    const { rows: updated } = await this.tx.query(
      `UPDATE hex_tiles t SET object_id = x.object, resources = x.resources, regrows_at = x.regrows_at
         FROM jsonb_to_recordset($1::jsonb) AS x(level smallint, q int, r int, object text, resources jsonb, regrows_at bigint)
        WHERE t.level = x.level AND t.q_coord = x.q AND t.r_coord = x.r
        RETURNING t.q_coord`,
      [JSON.stringify(rows)],
    );
    // a transação desfaz o lote inteiro quando algum hexágono não existe
    if (updated.length !== writes.length) throw new Error(`hexágono inexistente no lote: ${writes.length - updated.length} de ${writes.length}`);
  }

  async occupied(coord: Axial, level: Level): Promise<boolean> {
    const { rows } = await this.tx.query('SELECT 1 FROM characters WHERE q_coord = $1 AND r_coord = $2 AND level = $3 LIMIT 1', [coord.q, coord.r, level]);
    return rows.length > 0;
  }

  async openDungeon(instance: DungeonInstance, tiles: readonly DungeonTileWrite[]): Promise<void> {
    const d = instance;
    await this.tx.query(
      `INSERT INTO dungeon_instances (level, character_id, portal_id, anchor_q, anchor_r, radius, opened_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [d.level, d.characterId, d.portalId, d.anchor.q, d.anchor.r, d.radius, d.openedAt, d.expiresAt],
    );
    await this.tx.query(
      `INSERT INTO hex_tiles (level, q_coord, r_coord, terrain_type, object_id, resources)
       SELECT $1::smallint, * FROM unnest($2::int[], $3::int[], $4::text[], $5::text[], $6::jsonb[])`,
      [d.level, tiles.map((t) => t.coord.q), tiles.map((t) => t.coord.r), tiles.map((t) => t.terrain), tiles.map((t) => t.object), tiles.map((t) => JSON.stringify(t.resources))],
    );
  }

  async findDungeon(level: number): Promise<DungeonInstance | null> {
    const { rows } = await this.tx.query<DungeonRow>(`${DUNGEON_SELECT} WHERE level = $1`, [level]);
    return rows[0] ? toDungeon(rows[0]) : null;
  }

  async lockExpiredDungeons(now: number, limit: number): Promise<DungeonInstance[]> {
    const { rows } = await this.tx.query<DungeonRow>(`${DUNGEON_SELECT} WHERE expires_at <= $1 ORDER BY expires_at, level DESC LIMIT $2 FOR UPDATE SKIP LOCKED`, [now, limit]);
    return rows.map(toDungeon);
  }

  async closeDungeon(instance: DungeonInstance): Promise<void> {
    await this.tx.query('DELETE FROM hex_tiles WHERE level = $1', [instance.level]);
    await this.tx.query('DELETE FROM dungeon_instances WHERE level = $1', [instance.level]);
  }

  async charactersAt(level: number): Promise<{ id: string; busyJobId: string | null }[]> {
    const { rows } = await this.tx.query<{ id: string; busy_job_id: string | null }>('SELECT id, busy_job_id FROM characters WHERE level = $1 ORDER BY id', [level]);
    return rows.map((r) => ({ id: r.id, busyJobId: r.busy_job_id }));
  }

  async writeTileFloor(coord: Axial, level: Level, terrain: string): Promise<void> {
    const { rows } = await this.tx.query('UPDATE hex_tiles SET terrain_type = $4 WHERE level = $3 AND q_coord = $1 AND r_coord = $2 RETURNING q_coord', [coord.q, coord.r, level, terrain]);
    if (rows.length === 0) throw new Error(`hexágono inexistente: ${level}:${coord.q},${coord.r}`);
  }

  async writeTileModular(coord: Axial, level: Level, patch: TileModularPatch): Promise<void> {
    const { rows } = await this.tx.query(
      'UPDATE hex_tiles SET floor_type = COALESCE($4, floor_type), floor_mask = COALESCE($5, floor_mask), wall_type = COALESCE($6, wall_type), wall_mask = COALESCE($7, wall_mask) WHERE level = $3 AND q_coord = $1 AND r_coord = $2 RETURNING q_coord',
      [coord.q, coord.r, level, patch.floorType ?? null, patch.floorMask ?? null, patch.wallType ?? null, patch.wallMask ?? null],
    );
    if (rows.length === 0) throw new Error(`hexágono inexistente: ${level}:${coord.q},${coord.r}`);
  }

  async writeTileObject(coord: Axial, level: Level, state: TileObjectState): Promise<void> {
    const { rows } = await this.tx.query(
      'UPDATE hex_tiles SET object_id = $4, resources = $5, regrows_at = $6 WHERE level = $3 AND q_coord = $1 AND r_coord = $2 RETURNING q_coord',
      [coord.q, coord.r, level, state.object, JSON.stringify(state.resources), state.regrowsAt],
    );
    if (rows.length === 0) throw new Error(`hexágono inexistente: ${level}:${coord.q},${coord.r}`);
  }


  private async addToInventory({ characterId, resource, quantity }: GatherApplication): Promise<void> {
    await this.tx.query(
      `INSERT INTO character_inventory (character_id, item_id, quantity)
       VALUES ($1, (SELECT id FROM items WHERE item_key = $2), $3)
       ON CONFLICT (character_id, item_id, quality) DO UPDATE SET quantity = character_inventory.quantity + EXCLUDED.quantity`,
      [characterId, resource.itemId, quantity],
    );
  }

  /** Tira da pilha (item, qualidade): a pilha que zera é apagada (o esquema exige quantity > 0), a outra diminui. */
  private async takeStack(characterId: string, { itemId, quality, quantity }: InventoryStack): Promise<void> {
    const where = `character_id = $1 AND item_id = (SELECT id FROM items WHERE item_key = $2) AND quality = $3`;
    const params = [characterId, itemId, quality, quantity];
    const emptied = await this.tx.query(`DELETE FROM character_inventory WHERE ${where} AND quantity = $4 RETURNING id`, params);
    if (emptied.rows.length > 0) return;
    const reduced = await this.tx.query(`UPDATE character_inventory SET quantity = quantity - $4 WHERE ${where} AND quantity > $4 RETURNING id`, params);
    if (reduced.rows.length === 0) throw new Error(`inventário insuficiente: ${itemId}#${quality}`);
  }
}

interface DungeonRow {
  level: number;
  character_id: string;
  portal_id: string;
  anchor_q: number;
  anchor_r: number;
  radius: number;
  opened_at: string;
  expires_at: string;
}

const DUNGEON_SELECT = 'SELECT level, character_id, portal_id, anchor_q, anchor_r, radius, opened_at, expires_at FROM dungeon_instances';

function toDungeon(r: DungeonRow): DungeonInstance {
  return { level: r.level, characterId: r.character_id, portalId: r.portal_id, anchor: { q: r.anchor_q, r: r.anchor_r }, radius: r.radius, openedAt: Number(r.opened_at), expiresAt: Number(r.expires_at) };
}

