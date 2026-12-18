import type { LedgerEntry } from '../../domain/trade';
import type { GatherAuto } from '../../domain/action-job';
import type { ClanRanks, RelationKind, RelationStatus } from '../../domain/clan';
import type { ClanApplication, ClanMember, ClanTexts, ClanTreasuryEntry, LockedClan, NewClan } from '../../application/clan-ports';
import * as clans from './memory-clans';
import type { DungeonInstance } from '../../domain/dungeon';
import { type ActionJob, canTransition, isClaimable } from '../../domain/action-job';
import type { RecipeDefinition, ResourceDefinition } from '../../domain/content';
import type { Loadout } from '../../domain/equipment';
import type { InventoryStack } from '../../domain/craft';
import type { CreatureContent } from '../../domain/game-content';
import type { TileState } from '../../domain/gather';
import type { TileObjectState } from '../../domain/object-life';
import { characterNameKey, characterNameSkeleton } from '../../domain/identity';
import { type Axial, hexesInRadius } from '../../domain/hex';
import type { TileOwner } from '../../domain/territory';
import type { GateKeys } from '../../domain/gate';
import type { ClanWar, ControlTower } from '../../domain/war';
import * as wars from './memory-wars';
import * as holdings from './memory-holdings';
import type { Meal } from '../../domain/nourishment';
import { createMemoryCityStore } from './memory-cities';
import { createMemoryLandStore, pruneLand } from './memory-land';
import { createMemoryChestStore } from './memory-chests';
import { createMemoryVesselStore, pruneVessels } from './memory-vessels';
import { createMemoryMagicStore } from './memory-magic';
import { createMemoryP2pMarketStore } from './memory-p2p-market';
import { createMemoryChatStore } from './memory-chat';
import { createMemorySocialStore } from './memory-social';
import { createMemoryQuestStore } from './memory-quests';
import { type VitalSnapshot, type Vitals, vitalsOf } from '../../domain/vitals'; import type { Level } from '../../domain/walk';
import type { AuditEntry } from '../../application/admin-ports';
import type { AreaTile, TileModularPatch, CharacterRecord, DueRegrowth, DungeonTileWrite, TileObjectWrite, GameEvent, GameStore, GatherApplication, InsertCharacterOutcome, InventoryChange, NewCharacter, OutboxEvent } from '../../application/ports';
import type { CharacterSkill } from '../../domain/skills';
import { type ToolInstance, stackKey } from '../../domain/quality';
import { type MemoryState, type TileSeed, type OutboxRow, appendAuditRecord, gearOfState, inventoryStacks, inventoryWeight, resolveTile, tileKey } from './memory-state';

/** GameStore sobre uma cópia de trabalho do estado; a MemoryUnitOfWork decide commit ou rollback. */
export class MemoryGameStore implements GameStore {
  constructor(
    private readonly state: MemoryState,
    private readonly beforeCall: (method: keyof GameStore) => void,
  ) {}

  async insertCharacter(c: NewCharacter, maxPerPlayer: number): Promise<InsertCharacterOutcome> {
    this.beforeCall('insertCharacter');
    if (this.state.closedPlayers[c.playerId]) return 'ACCOUNT_CLOSED';
    const owned = Object.values(this.state.characters).filter((row) => row.playerId === c.playerId).length;
    if (owned >= maxPerPlayer) return 'CHARACTER_LIMIT';
    const taken = (row: { name: string }) => characterNameKey(row.name) === c.nameKey || characterNameSkeleton(row.name) === c.nameSkeleton;
    if (Object.values(this.state.characters).some(taken)) return 'NAME_TAKEN';
    this.state.inventories[c.id] = { ...c.startingItems };
    this.state.characters[c.id] = {
      id: c.id,
      playerId: c.playerId,
      name: c.name,
      position: c.position,
      level: 0,
      isOnline: c.isOnline,
      busyJobId: null,
      skills: [...c.skills],
      inventoryWeightCurrent: inventoryWeight(c.startingItems, this.state.items),
      inventoryWeightMax: c.inventoryWeightMax,
      // nasce cheia: a hora da gravação não muda a vida enquanto ela está no máximo
      health: { current: c.healthMax, max: c.healthMax, updatedAt: 0 },
      coins: 0,
      lastPvpAt: 0,
    };
    return 'OK';
  }

  async setSkillLock(characterId: string, skillId: string, isLocked: boolean): Promise<void> {
    this.beforeCall('setSkillLock');
    const row = this.requireCharacter(characterId);
    row.skills = row.skills.map((s) => (s.skillId === skillId ? { ...s, isLocked } : s));
  }

  async setPlayerOnline(playerId: string, isOnline: boolean): Promise<void> {
    this.beforeCall('setPlayerOnline');
    for (const row of Object.values(this.state.characters)) if (row.playerId === playerId) row.isOnline = isOnline;
  }

  async deleteCharactersOf(playerId: string): Promise<number> {
    this.beforeCall('deleteCharactersOf');
    this.state.closedPlayers[playerId] = true;
    const ids = Object.values(this.state.characters).filter((c) => c.playerId === playerId).map((c) => c.id);
    for (const id of ids) {
      delete this.state.characters[id];
      delete this.state.inventories[id];
    }
    for (const [jobId, job] of Object.entries(this.state.jobs)) if (ids.includes(job.characterId)) delete this.state.jobs[jobId];
    this.state.events = this.state.events.filter((e) => !ids.includes(e.characterId));
    this.state.ledger = this.state.ledger.filter((e) => !ids.includes(e.characterId));
    clans.forgetCharacters(this.state, ids);
    holdings.forgetHoldings(this.state, new Set(ids));
    pruneLand(this.state); pruneVessels(this.state);
    this.state.outboxCursor = 0;
    return ids.length;
  }

  async moveCharacter(characterId: string, to: Axial, level: Level = 0, stamina?: VitalSnapshot): Promise<void> {
    this.beforeCall('moveCharacter');
    const row = this.requireCharacter(characterId);
    row.position = { q: to.q, r: to.r }; row.level = level;
    if (stamina) row.vitals = { ...vitalsOf(row), stamina };
  }

  async markAllOffline(): Promise<void> {
    this.beforeCall('markAllOffline');
    for (const row of Object.values(this.state.characters)) row.isOnline = false;
  }

  async lockCharacter(characterId: string): Promise<CharacterRecord | null> {
    this.beforeCall('lockCharacter');
    const row = this.state.characters[characterId];
    if (!row) return null;
    const { name: _name, ...record } = row;
    return { ...record, lastPvpAt: row.lastPvpAt ?? 0, tools: this.toolsOf(characterId) };
  }

  async lockTile(coord: Axial, level: Level = 0): Promise<TileState | null> {
    this.beforeCall('lockTile');
    return this.tileAt(coord, level);
  }

  async lockTilePair(a: Axial, b: Axial, level: Level): Promise<[TileState | null, TileState | null]> {
    this.beforeCall('lockTilePair');
    return [this.tileAt(a, level), this.tileAt(b, level)];
  }

  private tileAt(coord: Axial, level: Level): TileState | null {
    const tile = resolveTile(this.state, coord, level);
    if (!tile) return null;
    const { level: _level, sanctuary, owner, ...state } = tile;
    const hasOwner = owner && (owner.characterId || owner.clanId);
    return { ...state, object: tile.object ?? null, ...(sanctuary ? { sanctuary: true } : {}), ...(hasOwner ? { owner } : {}) };
  }

  /** As chaves do portão (spec 052 FR-001): o dono e o clã dono, ou o clã do personagem dono. */
  private gateKeysOf(owner: TileOwner | undefined): { gateKeys?: GateKeys } {
    if (!owner || (!owner.characterId && !owner.clanId)) return {};
    const clanId = owner.clanId ?? (owner.characterId ? clans.membershipOf(this.state, owner.characterId)?.clanId ?? null : null);
    return { gateKeys: { characterId: owner.characterId ?? null, clanId } };
  }

  async readArea(center: Axial, radius: number, levels: readonly Level[]): Promise<AreaTile[]> {
    this.beforeCall('readArea');
    return levels.flatMap((level) =>
      hexesInRadius(center, radius).flatMap((coord) => {
        const t = resolveTile(this.state, coord, level);
        if (!t) return [];
        return [{
          q: coord.q, r: coord.r, level, terrain: t.terrain ?? 'UNKNOWN', object: t.object ?? null,
          ...(t.floorMask ? { floorType: t.floorType ?? null, floorMask: t.floorMask } : {}),
          ...(t.wallMask ? { wallType: t.wallType ?? null, wallMask: t.wallMask } : {}),
          ...(t.gateMask ? { gateType: t.gateType ?? null, gateMask: t.gateMask, ...this.gateKeysOf(t.owner) } : {}),
        }];
      }),
    );
  }

  async getResource(resourceId: string): Promise<ResourceDefinition | null> {
    this.beforeCall('getResource');
    return this.state.resources[resourceId] ?? null;
  }

  async insertJob(job: ActionJob): Promise<void> {
    this.beforeCall('insertJob');
    if (this.state.jobs[job.id]) throw new Error(`job duplicado: ${job.id}`);
    this.state.jobs[job.id] = job;
  }

  async setCharacterBusy(characterId: string, jobId: string | null): Promise<void> {
    this.beforeCall('setCharacterBusy');
    this.requireCharacter(characterId).busyJobId = jobId;
  }

  async setHealth(characterId: string, current: number, updatedAt: number): Promise<void> {
    this.beforeCall('setHealth');
    const row = this.requireCharacter(characterId);
    row.health = { ...row.health, current, updatedAt };
  }

  setLastPvpAt = async (id: string, at: number) => { this.beforeCall('setLastPvpAt'); this.requireCharacter(id).lastPvpAt = at; };
  setVitals = async (id: string, vitals: Partial<Vitals>) => { this.beforeCall('setVitals'); const row = this.requireCharacter(id); row.vitals = { ...vitalsOf(row), ...vitals }; };
  setMeal = async (id: string, meal: Meal) => { this.beforeCall('setMeal'); this.requireCharacter(id).meal = meal; };

  async setTileSanctuary(coord: Axial, sanctuary: boolean, level: Level = 0): Promise<void> {
    this.beforeCall('setTileSanctuary');
    const key = tileKey(coord, level);
    const tile = resolveTile(this.state, coord, level);
    if (!tile) throw new Error(`hexágono inexistente: (${coord.q}, ${coord.r}, ${level})`);
    this.state.tiles[key] = { ...tile, sanctuary };
  }

  async setTileOwner(coord: Axial, owner: TileOwner | null, _claimedAt: number, _taxWeek: number): Promise<void> {
    this.beforeCall('setTileOwner');
    const key = tileKey(coord, 0);
    const tile = resolveTile(this.state, coord, 0);
    if (!tile) throw new Error(`hexágono inexistente: (${coord.q}, ${coord.r}, 0)`);
    if (owner && (owner.characterId || owner.clanId)) {
      this.state.tiles[key] = { ...tile, owner, taxWeek: _taxWeek };
    } else {
      const { owner: _removed, taxWeek: _week, ...rest } = tile;
      this.state.tiles[key] = rest;
    }
  }

  async countOwnedTiles(who: { readonly characterId?: string; readonly clanId?: string }): Promise<number> {
    this.beforeCall('countOwnedTiles');
    let count = 0;
    for (const tile of Object.values(this.state.tiles)) {
      if (who.characterId && tile.owner?.characterId === who.characterId) count++;
      else if (who.clanId && tile.owner?.clanId === who.clanId) count++;
    }
    return count;
  }

  insertWar = async (w: ClanWar) => { this.beforeCall('insertWar'); wars.insertWar(this.state.wars, w); };
  findWar = async (id: string) => { this.beforeCall('findWar'); return wars.findWar(this.state.wars, id); };
  findActiveWarBetween = async (a: string, b: string) => { this.beforeCall('findActiveWarBetween'); return wars.findActiveWarBetween(this.state.wars, a, b); };
  hasActiveTruce = async (id: string, now: number) => { this.beforeCall('hasActiveTruce'); return wars.hasActiveTruce(this.state.wars, id, now); };
  listWarsOf = async (id: string) => { this.beforeCall('listWarsOf'); return wars.listWarsOf(this.state.wars, id); };
  addWarScore = async (id: string, s: 'attacker' | 'defender', p: number) => { this.beforeCall('addWarScore'); wars.addWarScore(this.state.wars, id, s, p); };
  finishWar = async (id: string, w: string | null, t: number) => { this.beforeCall('finishWar'); wars.finishWar(this.state.wars, id, w, t); };
  listWarsToConclude = async (now: number, limit: number) => { this.beforeCall('listWarsToConclude'); return wars.listWarsToConclude(this.state.wars, now, limit); };

  listTilesDueTax = async (week: number, limit: number) => { this.beforeCall('listTilesDueTax'); return holdings.listTilesDueTax(this.state, week, limit); };
  setTileTaxWeek = async (coord: Axial, week: number) => { this.beforeCall('setTileTaxWeek'); holdings.setTileTaxWeek(this.state, coord, week); };
  putControlTower = async (t: ControlTower) => { this.beforeCall('putControlTower'); wars.putControlTower(this.state.wars, t); };
  lockControlTower = async (c: Axial) => { this.beforeCall('lockControlTower'); return wars.lockControlTower(this.state.wars, c); };
  updateControlTowerHealth = async (c: Axial, h: number) => { this.beforeCall('updateControlTowerHealth'); wars.updateControlTowerHealth(this.state.wars, c, h); };
  get cities() { this.beforeCall('cities'); return createMemoryCityStore(this.state, () => undefined); }
  get p2pMarket() { this.beforeCall('p2pMarket'); return createMemoryP2pMarketStore(this.state.p2pMarket); }
  get land() { this.beforeCall('land'); return createMemoryLandStore(this.state); }
  get vessels() { this.beforeCall('vessels'); return createMemoryVesselStore(this.state); }
  get chests() { this.beforeCall('chests'); return createMemoryChestStore(this.state.chests); } get magic() { this.beforeCall('magic'); return createMemoryMagicStore(this.state.magic); }
  get chat() { this.beforeCall('chat'); return createMemoryChatStore(this.state); }
  get social() { this.beforeCall('social'); return createMemorySocialStore(this.state); }
  get quests() { this.beforeCall('quests'); return createMemoryQuestStore(this.state); }
  deleteControlTower = async (c: Axial) => { this.beforeCall('deleteControlTower'); wars.deleteControlTower(this.state.wars, c); };

  async claimDueJob(jobId: string, now: number): Promise<ActionJob | null> {
    this.beforeCall('claimDueJob');
    const job = this.state.jobs[jobId];
    if (!job || !isClaimable(job, now)) return null;
    const claimed: ActionJob = { ...job, status: 'RESOLVING' };
    this.state.jobs[jobId] = claimed;
    return claimed;
  }

  async findJob(jobId: string): Promise<ActionJob | null> {
    this.beforeCall('findJob');
    return this.state.jobs[jobId] ?? null;
  }

  async rearmJob(jobId: string, next: Pick<ActionJob, 'target' | 'completesAt' | 'walk'>): Promise<void> {
    this.beforeCall('rearmJob');
    const job = this.state.jobs[jobId];
    if (!job || job.status !== 'RESOLVING') throw new Error(`só se rearma job em resolução: ${jobId}`);
    this.state.jobs[jobId] = { ...job, ...next, status: 'PENDING' };
  }

  async setJobGather(jobId: string, gather: GatherAuto | null): Promise<boolean> {
    this.beforeCall('setJobGather');
    const job = this.state.jobs[jobId];
    if (job?.status === 'PENDING') this.state.jobs[jobId] = gather ? { ...job, gather } : (({ gather: _old, ...rest }) => rest)(job);
    return job?.status === 'PENDING';
  }

  async redirectWalk(jobId: string, walk: NonNullable<ActionJob['walk']>): Promise<boolean> {
    this.beforeCall('redirectWalk');
    // a memória serializa as transações: nada resolve o job ao mesmo tempo
    const job = this.state.jobs[jobId];
    if (!job || job.status !== 'PENDING') return false;
    this.state.jobs[jobId] = { ...job, walk };
    return true;
  }

  async finishJob(jobId: string, status: 'DONE' | 'CANCELLED'): Promise<void> {
    this.beforeCall('finishJob');
    const job = this.state.jobs[jobId];
    if (!job) throw new Error(`job inexistente: ${jobId}`);
    if (!canTransition(job.status, status)) throw new Error(`transição inválida: ${job.status} -> ${status}`);
    this.state.jobs[jobId] = { ...job, status };
  }

  async applyGather(application: GatherApplication): Promise<void> {
    this.beforeCall('applyGather');
    const { characterId, resource, quantity, level = 0 } = application;
    const tile = resolveTile(this.state, application.tile, level);
    if (!tile) throw new Error(`tile inexistente: ${tileKey(application.tile, level)}`);
    if ((tile.resources[resource.id] ?? 0) < quantity) throw new Error('recurso do tile ficaria negativo');
    await this.writeTileObject(application.tile, level, application.after);
    const inventory = this.state.inventories[characterId] ?? {};
    if (quantity > 0) inventory[resource.itemId] = (inventory[resource.itemId] ?? 0) + quantity;
    this.state.inventories[characterId] = inventory;
    const character = this.requireCharacter(characterId);
    character.inventoryWeightCurrent += application.weightAddedGrams;
    character.skills = [...application.skills];
  }

  async lockDueRegrowths(now: number, limit: number): Promise<DueRegrowth[]> {
    this.beforeCall('lockDueRegrowths');
    const characters = Object.values(this.state.characters);
    return Object.entries(this.state.regrowing)
      .filter(([, r]) => r.at <= now)
      .sort(([, a], [, b]) => a.at - b.at || a.level - b.level || a.coord.q - b.coord.q || a.coord.r - b.coord.r)
      .slice(0, limit)
      .map(([key, r]) => ({
        coord: { ...r.coord },
        level: r.level,
        object: this.state.tiles[key]?.object ?? null,
        resources: { ...(this.state.tiles[key]?.resources ?? {}) },
        occupied: characters.some((c) => c.level === r.level && c.position.q === r.coord.q && c.position.r === r.coord.r),
      }));
  }

  async writeTileObjects(writes: readonly TileObjectWrite[]): Promise<void> {
    this.beforeCall('writeTileObjects');
    // confere tudo antes de gravar: lote com hexágono inexistente não muda nada
    const missing = writes.find((w) => !this.state.tiles[tileKey(w.coord, w.level)]);
    if (missing) throw new Error(`hexágono inexistente no lote: ${tileKey(missing.coord, missing.level)}`);
    for (const w of writes) await this.writeTileObject(w.coord, w.level, w.state);
  }

  async lastPortalVisit(characterId: string, portalId: string): Promise<number | null> {
    this.beforeCall('lastPortalVisit');
    return this.state.portalVisits[`${characterId}|${portalId}`] ?? null;
  }

  async recordPortalVisit(characterId: string, portalId: string, at: number): Promise<void> {
    this.beforeCall('recordPortalVisit');
    this.state.portalVisits[`${characterId}|${portalId}`] = at;
  }

  async lockWorldCounter(name: string): Promise<number> {
    this.beforeCall('lockWorldCounter');
    return this.state.worldCounters[name] ?? 0;
  }

  async setWorldCounter(name: string, value: number): Promise<void> {
    this.beforeCall('setWorldCounter');
    this.state.worldCounters[name] = value;
  }

  async occupied(coord: Axial, level: Level): Promise<boolean> {
    this.beforeCall('occupied');
    return Object.values(this.state.characters).some((c) => c.level === level && c.position.q === coord.q && c.position.r === coord.r);
  }

  async openDungeon(instance: DungeonInstance, tiles: readonly DungeonTileWrite[]): Promise<void> {
    this.beforeCall('openDungeon');
    if (this.state.dungeons[instance.level]) throw new Error(`nível de masmorra ocupado: ${instance.level}`);
    for (const t of tiles) this.state.tiles[tileKey(t.coord, instance.level)] = { coord: { ...t.coord }, level: instance.level, terrain: t.terrain, object: t.object, resources: { ...t.resources } };
    this.state.dungeons[instance.level] = { ...instance, anchor: { ...instance.anchor } };
  }

  async findDungeon(level: number): Promise<DungeonInstance | null> {
    this.beforeCall('findDungeon');
    const found = this.state.dungeons[level];
    return found ? { ...found, anchor: { ...found.anchor } } : null;
  }

  async lockExpiredDungeons(now: number, limit: number): Promise<DungeonInstance[]> {
    this.beforeCall('lockExpiredDungeons');
    return Object.values(this.state.dungeons)
      .filter((d) => d.expiresAt <= now)
      .sort((a, b) => a.expiresAt - b.expiresAt || b.level - a.level)
      .slice(0, limit)
      .map((d) => ({ ...d, anchor: { ...d.anchor } }));
  }

  async closeDungeon(instance: DungeonInstance): Promise<void> {
    this.beforeCall('closeDungeon');
    // a memória não enumera o mapa: o disco da instância diz quais hexágonos apagar
    for (const coord of hexesInRadius(instance.anchor, instance.radius)) {
      delete this.state.tiles[tileKey(coord, instance.level)];
      delete this.state.regrowing[tileKey(coord, instance.level)];
    }
    delete this.state.dungeons[instance.level];
  }

  async charactersAt(level: number): Promise<{ id: string; busyJobId: string | null }[]> {
    this.beforeCall('charactersAt');
    return Object.values(this.state.characters).filter((c) => c.level === level).map((c) => ({ id: c.id, busyJobId: c.busyJobId }));
  }

  async writeTileFloor(coord: Axial, level: Level, terrain: string): Promise<void> {
    this.beforeCall('writeTileFloor');
    const key = tileKey(coord, level);
    const tile = resolveTile(this.state, coord, level);
    if (!tile) throw new Error(`hexágono inexistente: ${key}`);
    this.state.tiles[key] = { ...tile, terrain };
  }

  async writeTileModular(coord: Axial, level: Level, patch: TileModularPatch): Promise<void> {
    this.beforeCall('writeTileModular');
    const key = tileKey(coord, level);
    const tile = resolveTile(this.state, coord, level);
    if (!tile) throw new Error(`hexágono inexistente: ${key}`);
    const next: TileSeed = {
      ...tile,
      ...(patch.floorType !== undefined ? { floorType: patch.floorType } : {}),
      ...(patch.floorMask !== undefined ? { floorMask: patch.floorMask } : {}),
      ...(patch.wallType !== undefined ? { wallType: patch.wallType } : {}),
      ...(patch.wallMask !== undefined ? { wallMask: patch.wallMask } : {}),
      ...(patch.gateType !== undefined ? { gateType: patch.gateType } : {}),
      ...(patch.gateMask !== undefined ? { gateMask: patch.gateMask } : {}),
      ...(patch.wallDamage !== undefined ? { wallDamage: patch.wallDamage } : {}),
      ...(patch.gateDamage !== undefined ? { gateDamage: patch.gateDamage } : {}),
    };
    // dano 0, ou camada sem faces (spec 057 FR-001): sem dano guardado
    const { wallDamage, gateDamage, ...rest } = next;
    this.state.tiles[key] = {
      ...rest,
      ...(wallDamage && next.wallMask ? { wallDamage } : {}),
      ...(gateDamage && next.gateMask ? { gateDamage } : {}),
    };
  }

  async writeTileObject(coord: Axial, level: Level, state: TileObjectState): Promise<void> {
    this.beforeCall('writeTileObject');
    const key = tileKey(coord, level);
    const tile = resolveTile(this.state, coord, level);
    if (!tile) throw new Error(`hexágono inexistente: ${key}`);
    this.state.tiles[key] = { ...tile, object: state.object, resources: { ...state.resources } };
    if (state.regrowsAt === null) delete this.state.regrowing[key];
    else this.state.regrowing[key] = { at: state.regrowsAt, coord: { q: coord.q, r: coord.r }, level };
  }

  async getRecipe(recipeId: string): Promise<RecipeDefinition | null> {
    this.beforeCall('getRecipe');
    return this.state.recipes[recipeId] ?? null;
  }

  async getCreature(creatureId: string): Promise<CreatureContent | null> {
    this.beforeCall('getCreature');
    return this.state.creatures[creatureId] ?? null;
  }

  async listCreatures(): Promise<CreatureContent[]> {
    this.beforeCall('listCreatures');
    return Object.values(this.state.creatures).sort((a, b) => a.id.localeCompare(b.id));
  }

  gearOf = async (characterId: string) => { this.beforeCall('gearOf'); return gearOfState(this.state, characterId); };
  setLoadout = async (id: string, loadout: Loadout) => { this.beforeCall('setLoadout'); this.requireCharacter(id).loadout = loadout; };

  async inventoryOf(characterId: string): Promise<InventoryStack[]> {
    this.beforeCall('inventoryOf');
    return inventoryStacks(this.state.inventories[characterId] ?? {});
  }

  async itemWeights(itemIds: readonly string[]): Promise<Record<string, number>> {
    this.beforeCall('itemWeights');
    const weights: Record<string, number> = {};
    for (const id of itemIds) {
      const item = this.state.items[id];
      if (item) weights[id] = item.weightGrams;
    }
    return weights;
  }

  async membershipOf(characterId: string): Promise<{ clanId: string; rankId: number } | null> {
    this.beforeCall('membershipOf');
    return clans.membershipOf(this.state, characterId);
  }

  async lockClan(clanId: string): Promise<LockedClan | null> {
    this.beforeCall('lockClan');
    return clans.lockClan(this.state, clanId);
  }

  async insertClan(clan: NewClan): Promise<'OK' | 'NAME_TAKEN' | 'TAG_TAKEN'> {
    this.beforeCall('insertClan');
    return clans.insertClan(this.state, clan);
  }

  async deleteClan(clanId: string): Promise<void> {
    this.beforeCall('deleteClan');
    clans.deleteClan(this.state, clanId);
  }

  async putMember(clanId: string, member: ClanMember): Promise<void> {
    this.beforeCall('putMember');
    clans.putMember(this.state, clanId, member);
  }

  async removeMember(characterId: string): Promise<void> {
    this.beforeCall('removeMember');
    delete this.state.clanMembers[characterId];
  }

  async setRanks(clanId: string, ranks: ClanRanks, removed: readonly number[]): Promise<void> {
    this.beforeCall('setRanks');
    clans.setRanks(this.state, clanId, ranks, removed);
  }

  async setClanTexts(clanId: string, texts: ClanTexts): Promise<void> {
    this.beforeCall('setClanTexts');
    clans.setClanTexts(this.state, clanId, texts);
  }

  async characterIdByNameKey(nameKey: string): Promise<string | null> {
    this.beforeCall('characterIdByNameKey');
    return clans.characterIdByNameKey(this.state, nameKey);
  }

  async putInvite(invite: { clanId: string; characterId: string; invitedBy: string; at: number }): Promise<'OK' | 'ALREADY_INVITED'> {
    this.beforeCall('putInvite');
    return clans.putInvite(this.state, invite);
  }

  async takeInvite(clanId: string, characterId: string): Promise<boolean> {
    this.beforeCall('takeInvite');
    return clans.takeInvite(this.state, clanId, characterId);
  }

  async dropInvitesOf(characterId: string): Promise<void> {
    this.beforeCall('dropInvitesOf');
    clans.dropInvitesOf(this.state, characterId);
  }

  async setRecruiting(clanId: string, open: boolean): Promise<void> {
    this.beforeCall('setRecruiting');
    clans.setRecruiting(this.state, clanId, open);
  }

  async putApplication(application: ClanApplication): Promise<'OK' | 'ALREADY_APPLIED'> {
    this.beforeCall('putApplication');
    return clans.putApplication(this.state, application);
  }

  async takeApplication(clanId: string, characterId: string): Promise<boolean> {
    this.beforeCall('takeApplication');
    return clans.takeApplication(this.state, clanId, characterId);
  }

  async dropApplicationOf(characterId: string): Promise<string | null> {
    this.beforeCall('dropApplicationOf');
    return clans.dropApplicationOf(this.state, characterId);
  }

  async addCircular(circular: { clanId: string; authorId: string; body: string; at: number }): Promise<number> {
    this.beforeCall('addCircular');
    return clans.addCircular(this.state, circular);
  }

  async updateTreasury(
    clanId: string,
    next: { treasury: number; arrears: number; lastUpkeepWeek?: number },
    entries: readonly { kind: ClanTreasuryEntry['kind']; delta: number; characterId: string | null; at: number }[],
  ): Promise<void> {
    this.beforeCall('updateTreasury');
    clans.updateTreasury(this.state, clanId, next, entries);
  }

  async listClansDueUpkeep(week: number, limit: number): Promise<string[]> {
    this.beforeCall('listClansDueUpkeep');
    return clans.listClansDueUpkeep(this.state, week, limit);
  }

  async getRelation(clanA: string, clanB: string): Promise<{ kind: RelationKind; status: RelationStatus; proposedBy: string } | null> {
    this.beforeCall('getRelation');
    return clans.getRelation(this.state, clanA, clanB);
  }

  async countActiveAllies(clanId: string): Promise<number> {
    this.beforeCall('countActiveAllies');
    return clans.countActiveAllies(this.state, clanId);
  }

  async putRelation(rel: { clanA: string; clanB: string; kind: RelationKind; status: RelationStatus; proposedBy: string; at: number }): Promise<void> {
    this.beforeCall('putRelation');
    clans.putRelation(this.state, rel);
  }

  async deleteRelation(clanA: string, clanB: string): Promise<boolean> {
    this.beforeCall('deleteRelation');
    return clans.deleteRelation(this.state, clanA, clanB);
  }

  async recalculateRankings(): Promise<{ characters: number; clans: number }> {
    this.beforeCall('recalculateRankings');
    return clans.recalculateRankings(this.state);
  }

  async postLedger(characterId: string, entries: readonly LedgerEntry[], jobId: string, at: number): Promise<void> {
    this.beforeCall('postLedger');
    const character = this.requireCharacter(characterId);
    let coins = character.coins;
    for (const e of entries) coins += e.delta;
    if (coins < 0) throw new Error(`saldo insuficiente: ${characterId}`);
    character.coins = coins;
    for (const e of entries) this.state.ledger.push({ ...e, characterId, jobId, at });
  }

  async changeInventory(characterId: string, change: InventoryChange): Promise<void> {
    this.beforeCall('changeInventory');
    const character = this.requireCharacter(characterId);
    const inventory = { ...(this.state.inventories[characterId] ?? {}) };
    const shift = (stack: InventoryStack, sign: 1 | -1) => {
      const key = stackKey(stack.itemId, stack.quality);
      const quantity = (inventory[key] ?? 0) + sign * stack.quantity;
      if (quantity < 0) throw new Error(`inventário insuficiente: ${key}`);
      if (quantity === 0) delete inventory[key];
      else inventory[key] = quantity;
    };
    for (const stack of change.remove) shift(stack, -1);
    for (const stack of change.add) shift(stack, 1);
    this.state.inventories[characterId] = inventory;
    character.inventoryWeightCurrent = inventoryWeight(inventory, this.state.items);
  }

  async saveSkills(characterId: string, skills: readonly CharacterSkill[]): Promise<void> {
    this.beforeCall('saveSkills');
    const character = this.requireCharacter(characterId);
    const updated = [...character.skills];
    for (const skill of skills) {
      const at = updated.findIndex((s) => s.skillId === skill.skillId);
      if (at === -1) updated.push({ ...skill });
      else updated[at] = { ...skill };
    }
    character.skills = updated;
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    this.beforeCall('appendAudit');
    appendAuditRecord(this.state, entry);
  }

  async appendEvent(event: GameEvent): Promise<void> {
    this.beforeCall('appendEvent');
    this.state.events.push({ ...event, eventId: this.state.nextEventId++, publishedAt: null });
  }

  async findOverdueJobIds(now: number, limit: number): Promise<string[]> {
    this.beforeCall('findOverdueJobIds');
    return Object.values(this.state.jobs)
      .filter((job) => isClaimable(job, now))
      .sort((a, b) => a.completesAt - b.completesAt)
      .slice(0, limit)
      .map((job) => job.id);
  }

  async fetchUnpublishedEvents(limit: number): Promise<OutboxEvent[]> {
    this.beforeCall('fetchUnpublishedEvents');
    const { events } = this.state;
    const found: OutboxEvent[] = [];
    for (let i = this.state.outboxCursor; i < events.length && found.length < limit; i++) {
      const { publishedAt, ...event } = events[i]!;
      if (publishedAt === null) found.push({ ...event, playerId: this.requireCharacter(event.characterId).playerId });
    }
    return found;
  }

  /** Ids crescentes no array: busca binária por id, e o cursor avança sobre o prefixo já publicado. */
  async markEventsPublished(eventIds: readonly number[], now: number): Promise<void> {
    this.beforeCall('markEventsPublished');
    const { events } = this.state;
    for (const id of eventIds) {
      const at = eventIndex(events, id, this.state.outboxCursor);
      if (at >= 0) events[at]!.publishedAt = now;
    }
    let cursor = this.state.outboxCursor;
    while (cursor < events.length && events[cursor]!.publishedAt !== null) cursor++;
    this.state.outboxCursor = cursor;
  }

  private requireCharacter(characterId: string) {
    const row = this.state.characters[characterId];
    if (!row) throw new Error(`personagem inexistente: ${characterId}`);
    return row;
  }

  private toolsOf(characterId: string): ToolInstance[] {
    return inventoryStacks(this.state.inventories[characterId] ?? {}).flatMap(({ itemId, quality }) => {
      const item = this.state.items[itemId];
      if (typeof item?.toolTag !== 'string') return [];
      return [item.toolSpeed === undefined ? { tag: item.toolTag, quality } : { tag: item.toolTag, quality, speed: item.toolSpeed }];
    });
  }
}

/** Posição do evento de id `id` (ids crescentes a partir de `from`), ou −1. */
function eventIndex(events: readonly OutboxRow[], id: number, from: number): number {
  let lo = from;
  let hi = events.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const at = events[mid]!.eventId;
    if (at === id) return mid;
    if (at < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
