/**
 * Clãs no Postgres (spec 021 FR-002): funções sobre a transação do jogo; a PgGameStore delega a elas. Cada uma é um
 * comando só; a unicidade (nome por chave e esqueleto, tag, um Fundador por clã) fica nas restrições das migrações 026
 * e 027. Os ranks (spec 022) ficam no clã em triplas [id, nome, permissões].
 */
import { CLAN_PAGE_SIZE, type CharacterRankingEntry, type ClanApplication, type ClanMember, type ClanPublic, type ClanRankingEntry, type ClanScreen, type ClanTexts, type ClanTreasuryEntry, type ClanView, type LockedClan, type NewClan, type VisibleCharacter } from '../../application/clan-ports';
import { CIRCULAR_LIMIT, type ClanRanks, POINTS_PER_BUILD, type RelationKind, type RelationStatus, TREASURY_LOG_LIMIT, mapRelationOf, upkeepWeekOf } from '../../domain/clan';
import { type Axial, hexDistance } from '../../domain/hex';
import type { Level } from '../../domain/walk';
import { EPOCH_MS } from './pg-rows';
import type { SqlTx } from './sql';

const ms = (placeholder: string) => `to_timestamp(${placeholder}::double precision / 1000)`;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RankTriple = [number, string, number];
const ranksOf = (triples: readonly RankTriple[], defaultRank: number): ClanRanks => ({ ranks: triples.map(([id, name, perms]) => ({ id, name, perms })), defaultRank });
const triplesOf = (ranks: ClanRanks) => JSON.stringify(ranks.ranks.map((r) => [r.id, r.name, r.perms]));

export async function membershipOf(tx: SqlTx, characterId: string): Promise<{ clanId: string; rankId: number } | null> {
  const { rows } = await tx.query<{ clan_id: string; rank_id: number }>('SELECT clan_id, rank_id FROM clan_members WHERE character_id = $1 FOR UPDATE', [characterId]);
  const row = rows[0];
  return row ? { clanId: row.clan_id, rankId: row.rank_id } : null;
}

/** Trava a linha do clã (serializa as mudanças nele) e lê membros e convites no mesmo comando. */
export async function lockClan(tx: SqlTx, clanId: string): Promise<LockedClan | null> {
  if (!UUID_RE.test(clanId)) return null;
  const { rows } = await tx.query<{ id: string; clan_name: string; tag: string; ranks: RankTriple[]; default_rank: number; recruiting: boolean; treasury: string | number; arrears: string | number; last_upkeep_week: number; members: [string, number, string | number][] | null; invites: number }>(
    `SELECT c.id, c.clan_name, c.tag, c.ranks, c.default_rank, c.recruiting, c.treasury, c.arrears, c.last_upkeep_week,
            (SELECT json_agg(json_build_array(m.character_id, m.rank_id, ${EPOCH_MS('m.joined_at')}) ORDER BY m.joined_at, m.character_id) FROM clan_members m WHERE m.clan_id = c.id) AS members,
            (SELECT COUNT(*)::int FROM clan_invites i WHERE i.clan_id = c.id) AS invites
       FROM clans c WHERE c.id = $1 FOR UPDATE OF c`,
    [clanId],
  );
  const row = rows[0];
  if (!row) return null;
  const members = (row.members ?? []).map(([characterId, rankId, joined]): ClanMember => ({ characterId, rankId, joinedAt: Number(joined) }));
  return { id: row.id, name: row.clan_name, tag: row.tag, ranks: ranksOf(row.ranks, row.default_rank), members, pendingInvites: row.invites, recruiting: row.recruiting, treasury: Number(row.treasury), arrears: Number(row.arrears), lastUpkeepWeek: Number(row.last_upkeep_week) };
}

export async function insertClan(tx: SqlTx, clan: NewClan): Promise<'OK' | 'NAME_TAKEN' | 'TAG_TAKEN'> {
  const { rows } = await tx.query(
    `INSERT INTO clans (id, clan_name, name_key, name_skeleton, tag, founder_id, created_at, ranks, default_rank, last_upkeep_week)
     VALUES ($1, $2, $3, $4, $5, $6, ${ms('$7')}, $8::jsonb, $9, $10) ON CONFLICT DO NOTHING RETURNING id`,
    [clan.id, clan.name, clan.nameKey, clan.nameSkeleton, clan.tag, clan.founderId, clan.createdAt, triplesOf(clan.ranks), clan.ranks.defaultRank, clan.lastUpkeepWeek ?? upkeepWeekOf(clan.createdAt)],
  );
  if (rows.length > 0) return 'OK';
  const name = await tx.query('SELECT 1 FROM clans WHERE name_key = $1 OR name_skeleton = $2', [clan.nameKey, clan.nameSkeleton]);
  return name.rows.length > 0 ? 'NAME_TAKEN' : 'TAG_TAKEN';
}

export async function putMember(tx: SqlTx, clanId: string, member: ClanMember): Promise<void> {
  // quem já está no clã só muda de rank (a data de ingresso fica); quem está noutro clã viola a chave e lança
  const { rows } = await tx.query(
    `INSERT INTO clan_members (character_id, clan_id, rank_id, joined_at) VALUES ($1, $2, $3, ${ms('$4')})
     ON CONFLICT (character_id) DO UPDATE SET rank_id = EXCLUDED.rank_id WHERE clan_members.clan_id = EXCLUDED.clan_id RETURNING character_id`,
    [member.characterId, clanId, member.rankId, member.joinedAt],
  );
  if (rows.length === 0) throw new Error(`já está noutro clã: ${member.characterId}`);
}

/** A lista nova e, no mesmo comando, os membros dos ranks apagados para o rank padrão. */
export async function setRanks(tx: SqlTx, clanId: string, ranks: ClanRanks, removed: readonly number[]): Promise<void> {
  await tx.query(
    `WITH c AS (UPDATE clans SET ranks = $2::jsonb, default_rank = $3 WHERE id = $1 RETURNING id)
     UPDATE clan_members m SET rank_id = $3 FROM c WHERE m.clan_id = c.id AND m.rank_id = ANY($4::smallint[])`,
    [clanId, triplesOf(ranks), ranks.defaultRank, removed],
  );
}

export async function setClanTexts(tx: SqlTx, clanId: string, texts: ClanTexts): Promise<void> {
  await tx.query('UPDATE clans SET description = COALESCE($2, description), motd = COALESCE($3, motd), internal_text = COALESCE($4, internal_text) WHERE id = $1', [
    clanId,
    texts.description ?? null,
    texts.motd ?? null,
    texts.internalText ?? null,
  ]);
}

export async function characterIdByNameKey(tx: SqlTx, nameKey: string): Promise<string | null> {
  const { rows } = await tx.query<{ id: string }>('SELECT id FROM characters WHERE char_name_key = $1', [nameKey]);
  return rows[0]?.id ?? null;
}

export async function putInvite(tx: SqlTx, invite: { clanId: string; characterId: string; invitedBy: string; at: number }): Promise<'OK' | 'ALREADY_INVITED'> {
  const { rows } = await tx.query(
    `INSERT INTO clan_invites (clan_id, character_id, invited_by, created_at) VALUES ($1, $2, $3, ${ms('$4')}) ON CONFLICT DO NOTHING RETURNING clan_id`,
    [invite.clanId, invite.characterId, invite.invitedBy, invite.at],
  );
  return rows.length > 0 ? 'OK' : 'ALREADY_INVITED';
}

export async function takeInvite(tx: SqlTx, clanId: string, characterId: string): Promise<boolean> {
  const { rows } = await tx.query('DELETE FROM clan_invites WHERE clan_id = $1 AND character_id = $2 RETURNING clan_id', [clanId, characterId]);
  return rows.length > 0;
}

export async function setRecruiting(tx: SqlTx, clanId: string, open: boolean): Promise<void> {
  await tx.query('UPDATE clans SET recruiting = $2 WHERE id = $1', [clanId, open]);
}

export async function putApplication(tx: SqlTx, a: ClanApplication): Promise<'OK' | 'ALREADY_APPLIED'> {
  const { rows } = await tx.query(
    `INSERT INTO clan_applications (character_id, clan_id, message, created_at) VALUES ($1, $2, $3, ${ms('$4')}) ON CONFLICT DO NOTHING RETURNING character_id`,
    [a.characterId, a.clanId, a.message, a.at],
  );
  return rows.length > 0 ? 'OK' : 'ALREADY_APPLIED';
}

export async function takeApplication(tx: SqlTx, clanId: string, characterId: string): Promise<boolean> {
  const { rows } = await tx.query('DELETE FROM clan_applications WHERE clan_id = $1 AND character_id = $2 RETURNING character_id', [clanId, characterId]);
  return rows.length > 0;
}

export async function dropApplicationOf(tx: SqlTx, characterId: string): Promise<string | null> {
  const { rows } = await tx.query<{ clan_id: string }>('DELETE FROM clan_applications WHERE character_id = $1 RETURNING clan_id', [characterId]);
  return rows[0]?.clan_id ?? null;
}

export async function addCircular(tx: SqlTx, input: { clanId: string; authorId: string; body: string; at: number }): Promise<number> {
  const { rows } = await tx.query<{ id: string | number }>(
    `INSERT INTO clan_circulars (clan_id, author_id, author_name, body, created_at)
     VALUES ($1, $2, COALESCE((SELECT char_name FROM characters WHERE id = $2), $2::text), $3, ${ms('$4')}) RETURNING id`,
    [input.clanId, input.authorId, input.body, input.at],
  );
  await tx.query(
    `DELETE FROM clan_circulars WHERE clan_id = $1 AND id NOT IN (SELECT id FROM clan_circulars WHERE clan_id = $1 ORDER BY id DESC LIMIT $2)`,
    [input.clanId, CIRCULAR_LIMIT],
  );
  return Number(rows[0]!.id);
}

export async function updateTreasury(
  tx: SqlTx,
  clanId: string,
  next: { treasury: number; arrears: number; lastUpkeepWeek?: number },
  entries: readonly { kind: ClanTreasuryEntry['kind']; delta: number; characterId: string | null; at: number }[],
): Promise<void> {
  await tx.query('UPDATE clans SET treasury = $2, arrears = $3, last_upkeep_week = COALESCE($4, last_upkeep_week) WHERE id = $1', [
    clanId,
    next.treasury,
    next.arrears,
    next.lastUpkeepWeek ?? null,
  ]);
  for (const e of entries) {
    await tx.query(
      `INSERT INTO clan_treasury_ledger (clan_id, kind, delta, character_id, character_name, occurred_at)
       VALUES ($1, $2, $3, $4, COALESCE((SELECT char_name FROM characters WHERE id = $4), ''), ${ms('$5')})`,
      [clanId, e.kind, e.delta, e.characterId, e.at],
    );
  }
}

export async function listClansDueUpkeep(tx: SqlTx, week: number, limit: number): Promise<string[]> {
  const { rows } = await tx.query<{ id: string }>('SELECT id FROM clans WHERE last_upkeep_week < $1 ORDER BY id LIMIT $2', [week, limit]);
  return rows.map((r) => r.id);
}

export async function getRelation(tx: SqlTx, clanA: string, clanB: string): Promise<{ kind: RelationKind; status: RelationStatus; proposedBy: string } | null> {
  const { rows } = await tx.query<{ kind: RelationKind; status: RelationStatus; proposed_by: string }>('SELECT kind, status, proposed_by FROM clan_relations WHERE clan_a = $1 AND clan_b = $2', [clanA, clanB]);
  const r = rows[0];
  return r ? { kind: r.kind, status: r.status, proposedBy: r.proposed_by } : null;
}

export async function countActiveAllies(tx: SqlTx, clanId: string): Promise<number> {
  const { rows } = await tx.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM clan_relations WHERE kind = 'ALLY' AND status = 'ACTIVE' AND (clan_a = $1 OR clan_b = $1)", [clanId]);
  return rows[0]!.n;
}

export async function putRelation(tx: SqlTx, rel: { clanA: string; clanB: string; kind: RelationKind; status: RelationStatus; proposedBy: string; at: number }): Promise<void> {
  await tx.query(
    `INSERT INTO clan_relations (clan_a, clan_b, kind, status, proposed_by, updated_at) VALUES ($1, $2, $3, $4, $5, ${ms('$6')})
     ON CONFLICT (clan_a, clan_b) DO UPDATE SET kind = EXCLUDED.kind, status = EXCLUDED.status, proposed_by = EXCLUDED.proposed_by, updated_at = EXCLUDED.updated_at`,
    [rel.clanA, rel.clanB, rel.kind, rel.status, rel.proposedBy, rel.at],
  );
}

export async function deleteRelation(tx: SqlTx, clanA: string, clanB: string): Promise<boolean> {
  const { rows } = await tx.query('DELETE FROM clan_relations WHERE clan_a = $1 AND clan_b = $2 RETURNING clan_a', [clanA, clanB]);
  return rows.length > 0;
}

/**
 * Eliminação de conta: os personagens saem dos clãs antes de serem apagados. Onde era o Fundador, assume quem tem o
 * rank mais alto (o mais antigo dele); o clã que fica vazio some. Só gasta os comandos extras se algum Líder saiu.
 */
export async function forgetCharactersOf(tx: SqlTx, playerId: string): Promise<void> {
  const { rows } = await tx.query<{ clan_id: string }>(
    `WITH gone AS (DELETE FROM clan_members WHERE character_id IN (SELECT id FROM characters WHERE player_id = $1) RETURNING clan_id, rank_id)
     SELECT DISTINCT clan_id FROM gone WHERE rank_id = 0`,
    [playerId],
  );
  if (rows.length === 0) return;
  const lost = rows.map((r) => r.clan_id);
  await tx.query(
    `WITH heir AS (SELECT DISTINCT ON (m.clan_id) m.character_id FROM clan_members m JOIN clans c ON c.id = m.clan_id
                   WHERE m.clan_id = ANY($1::uuid[])
                   ORDER BY m.clan_id, (SELECT e.n FROM jsonb_array_elements(c.ranks) WITH ORDINALITY AS e(r, n) WHERE (e.r->>0)::int = m.rank_id), m.joined_at, m.character_id)
     UPDATE clan_members m SET rank_id = 0 FROM heir WHERE m.character_id = heir.character_id`,
    [lost],
  );
  await tx.query('DELETE FROM clans c WHERE c.id = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM clan_members m WHERE m.clan_id = c.id)', [lost]);
}

/** A tela de Clã (spec 021 FR-004; spec 022 I2) num comando só: o clã com membros, convites e candidaturas, ou convites/candidatura recebidos. */
export async function clanScreen(tx: SqlTx, characterId: string): Promise<ClanScreen> {
  const { rows } = await tx.query<{ rank_id: number | null; clan: (Omit<ClanView, 'ranks'> & { ranks: RankTriple[] }) | null; invitations: ClanScreen['invitations'] | null; application: ClanScreen['application'] }>(
    `SELECT m.rank_id,
            (SELECT json_build_object('id', c.id, 'name', c.clan_name, 'tag', c.tag, 'description', c.description, 'motd', c.motd, 'createdAt', ${EPOCH_MS('c.created_at')},
               'ranks', c.ranks, 'defaultRank', c.default_rank,
               'recruiting', c.recruiting, 'internalText', c.internal_text,
               'applications', COALESCE((SELECT json_agg(json_build_object('characterId', a.character_id, 'name', ch.char_name, 'message', a.message, 'at', ${EPOCH_MS('a.created_at')})
                                            ORDER BY a.created_at, a.character_id)
                                           FROM clan_applications a JOIN characters ch ON ch.id = a.character_id WHERE a.clan_id = c.id), '[]'::json),
               'circulars', COALESCE((SELECT json_agg(json_build_object('id', x.id, 'authorId', x.author_id, 'authorName', x.author_name, 'body', x.body, 'at', ${EPOCH_MS('x.created_at')}) ORDER BY x.id DESC)
                                        FROM (SELECT * FROM clan_circulars WHERE clan_id = c.id ORDER BY id DESC LIMIT ${CIRCULAR_LIMIT}) x), '[]'::json),
               'treasury', c.treasury, 'arrears', c.arrears,
               'treasuryLog', COALESCE((SELECT json_agg(json_build_object('id', t.id, 'kind', t.kind, 'delta', t.delta, 'characterId', t.character_id, 'characterName', t.character_name, 'at', ${EPOCH_MS('t.occurred_at')}) ORDER BY t.id DESC)
                                          FROM (SELECT * FROM clan_treasury_ledger WHERE clan_id = c.id ORDER BY id DESC LIMIT ${TREASURY_LOG_LIMIT}) t), '[]'::json),
               'relations', COALESCE((SELECT json_agg(json_build_object('clanId', o.id, 'name', o.clan_name, 'tag', o.tag, 'kind', r.kind, 'status', r.status, 'proposedByMe', r.proposed_by = c.id, 'updatedAt', ${EPOCH_MS('r.updated_at')}) ORDER BY o.clan_name)
                                        FROM clan_relations r JOIN clans o ON o.id = CASE WHEN r.clan_a = c.id THEN r.clan_b ELSE r.clan_a END
                                       WHERE r.clan_a = c.id OR r.clan_b = c.id), '[]'::json),
               'members', (SELECT json_agg(json_build_object('characterId', x.character_id, 'rankId', x.rank_id, 'joinedAt', ${EPOCH_MS('x.joined_at')}, 'name', ch.char_name,
                                                             'isOnline', ch.is_online, 'busy', ch.busy_job_id IS NOT NULL)
                                           ORDER BY (SELECT e.n FROM jsonb_array_elements(c.ranks) WITH ORDINALITY AS e(r, n) WHERE (e.r->>0)::int = x.rank_id), ch.char_name)
                             FROM clan_members x JOIN characters ch ON ch.id = x.character_id WHERE x.clan_id = c.id),
               'invites', COALESCE((SELECT json_agg(json_build_object('characterId', i.character_id, 'name', ch.char_name) ORDER BY ch.char_name)
                                      FROM clan_invites i JOIN characters ch ON ch.id = i.character_id WHERE i.clan_id = c.id), '[]'::json))
               FROM clans c WHERE c.id = m.clan_id) AS clan,
            (SELECT json_agg(json_build_object('clanId', c.id, 'name', c.clan_name, 'tag', c.tag) ORDER BY c.clan_name)
               FROM clan_invites i JOIN clans c ON c.id = i.clan_id WHERE i.character_id = $1 AND m.clan_id IS NULL) AS invitations,
            (SELECT json_build_object('clanId', c.id, 'name', c.clan_name, 'tag', c.tag, 'message', a.message)
               FROM clan_applications a JOIN clans c ON c.id = a.clan_id WHERE a.character_id = $1 AND m.clan_id IS NULL) AS application
       FROM (SELECT 1) AS one LEFT JOIN clan_members m ON m.character_id = $1`,
    [characterId],
  );
  const row = rows[0];
  if (!row?.clan) return { clan: null, rankId: null, invitations: row?.invitations ?? [], application: row?.application ?? null };
  const { ranks } = ranksOf(row.clan.ranks, row.clan.defaultRank);
  const clan = {
    ...row.clan,
    ranks,
    createdAt: Number(row.clan.createdAt),
    members: row.clan.members.map((m) => ({ ...m, joinedAt: Number(m.joinedAt) })),
    applications: row.clan.applications.map((a) => ({ ...a, at: Number(a.at) })),
    circulars: row.clan.circulars.map((x) => ({ ...x, id: Number(x.id), at: Number(x.at) })),
    treasury: Number(row.clan.treasury),
    arrears: Number(row.clan.arrears),
    treasuryLog: row.clan.treasuryLog.map((t) => ({ ...t, id: Number(t.id), delta: Number(t.delta), at: Number(t.at) })),
    relations: row.clan.relations.map((r) => ({ ...r, updatedAt: Number(r.updatedAt) })),
  };
  return { clan, rankId: row.rank_id, invitations: [], application: null };
}

const PUBLIC_COLUMNS = `c.id, c.clan_name AS name, c.tag, c.description, c.recruiting, ${EPOCH_MS('c.created_at')} AS created_at,
    (SELECT COUNT(*)::int FROM clan_members m WHERE m.clan_id = c.id) AS member_count,
    COALESCE((SELECT ch.char_name FROM clan_members m JOIN characters ch ON ch.id = m.character_id WHERE m.clan_id = c.id AND m.rank_id = 0), '') AS leader`;

type PublicRow = { id: string; name: string; tag: string; description: string; recruiting: boolean; created_at: string | number; member_count: number; leader: string };
const publicOf = (r: PublicRow): ClanPublic => ({ id: r.id, name: r.name, tag: r.tag, description: r.description, recruiting: r.recruiting, memberCount: r.member_count, leader: r.leader, createdAt: Number(r.created_at) });

export async function publicClan(tx: SqlTx, clanId: string): Promise<ClanPublic | null> {
  if (!UUID_RE.test(clanId)) return null;
  const { rows } = await tx.query<PublicRow>(`SELECT ${PUBLIC_COLUMNS} FROM clans c WHERE c.id = $1`, [clanId]);
  return rows[0] ? publicOf(rows[0]) : null;
}

export async function listClans(tx: SqlTx, page: number): Promise<{ clans: ClanPublic[]; total: number }> {
  const { rows } = await tx.query<PublicRow & { total: number }>(
    `SELECT ${PUBLIC_COLUMNS}, COUNT(*) OVER ()::int AS total FROM clans c
      ORDER BY c.recruiting DESC, member_count DESC, c.clan_name LIMIT $1 OFFSET $2`,
    [CLAN_PAGE_SIZE, page * CLAN_PAGE_SIZE],
  );
  const total = rows[0]?.total ?? (await tx.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM clans')).rows[0]!.n;
  return { clans: rows.map(publicOf), total };
}

/** Outros personagens visíveis no raio com tag de clã e relação diplomática (spec 022 FR-006). */
export async function charactersInRadius(tx: SqlTx, viewerCharacterId: string, center: Axial, radius: number, level: Level = 0): Promise<VisibleCharacter[]> {
  const { rows } = await tx.query<{ id: string; char_name: string; q_coord: number; r_coord: number; viewer_clan: string | null; other_clan: string | null; clan_tag: string | null; rel_kind: RelationKind | null }>(
    `WITH viewer AS (SELECT clan_id FROM clan_members WHERE character_id = $1)
     SELECT ch.id, ch.char_name, ch.q_coord, ch.r_coord,
            (SELECT clan_id FROM viewer) AS viewer_clan,
            m.clan_id AS other_clan,
            c.tag AS clan_tag,
            r.kind AS rel_kind
       FROM characters ch
       LEFT JOIN clan_members m ON m.character_id = ch.id
       LEFT JOIN clans c ON c.id = m.clan_id
       LEFT JOIN clan_relations r ON r.status = 'ACTIVE'
         AND ((r.clan_a = (SELECT clan_id FROM viewer) AND r.clan_b = m.clan_id)
           OR (r.clan_b = (SELECT clan_id FROM viewer) AND r.clan_a = m.clan_id))
      WHERE ch.id <> $1 AND ch.level = $2
        AND ch.q_coord BETWEEN $3 AND $4
        AND ch.r_coord BETWEEN $5 AND $6
      ORDER BY ch.char_name
      LIMIT 100`,
    [viewerCharacterId, level, center.q - radius, center.q + radius, center.r - radius, center.r + radius],
  );
  return rows
    .filter((r) => hexDistance(center, { q: r.q_coord, r: r.r_coord }) <= radius)
    .map((r) => ({
      characterId: r.id,
      name: r.char_name,
      position: { q: r.q_coord, r: r.r_coord },
      clanTag: r.clan_tag,
      relation: mapRelationOf(r.viewer_clan, r.other_clan, r.rel_kind),
    }));
}

/** Recalcula os rankings de personagens e clãs em lote no banco (spec 022 I6; SC-004 < 1 s para 10.000 personagens). */
export async function recalculateRankings(tx: SqlTx, now: number): Promise<{ characters: number; clans: number }> {
  await tx.query('DELETE FROM character_rankings');
  await tx.query(
    `INSERT INTO character_rankings (character_id, char_name, clan_tag, points, rank, updated_at)
     SELECT ch.id, ch.char_name, c.tag,
            (COALESCE(s.pts, 0) + ch.buildings_count * $2)::int AS points,
            ROW_NUMBER() OVER (ORDER BY (COALESCE(s.pts, 0) + ch.buildings_count * $2) DESC, ch.char_name ASC)::int AS rank,
            ${ms('$1')}
       FROM characters ch
       LEFT JOIN (SELECT character_id, SUM(value / 10)::int AS pts FROM character_skills GROUP BY character_id) s ON s.character_id = ch.id
       LEFT JOIN clan_members m ON m.character_id = ch.id
       LEFT JOIN clans c ON c.id = m.clan_id`,
    [now, POINTS_PER_BUILD],
  );
  await tx.query('DELETE FROM clan_rankings');
  await tx.query(
    `INSERT INTO clan_rankings (clan_id, clan_name, tag, member_count, points, rank, updated_at)
     SELECT c.id, c.clan_name, c.tag,
            COUNT(m.character_id)::int AS member_count,
            COALESCE(SUM(r.points), 0)::int AS points,
            ROW_NUMBER() OVER (ORDER BY COALESCE(SUM(r.points), 0) DESC, c.clan_name ASC)::int AS rank,
            ${ms('$1')}
       FROM clans c
       LEFT JOIN clan_members m ON m.clan_id = c.id
       LEFT JOIN character_rankings r ON r.character_id = m.character_id
      GROUP BY c.id, c.clan_name, c.tag`,
    [now],
  );
  const { rows } = await tx.query<{ chars: number; clans: number }>(
    'SELECT (SELECT COUNT(*)::int FROM character_rankings) AS chars, (SELECT COUNT(*)::int FROM clan_rankings) AS clans',
  );
  return { characters: rows[0]!.chars, clans: rows[0]!.clans };
}

export async function characterRankings(tx: SqlTx, page: number): Promise<{ entries: CharacterRankingEntry[]; total: number }> {
  const { rows } = await tx.query<{ rank: number; character_id: string; char_name: string; clan_tag: string | null; points: number; total: number }>(
    `SELECT rank, character_id, char_name, clan_tag, points, COUNT(*) OVER ()::int AS total
       FROM character_rankings ORDER BY rank ASC LIMIT $1 OFFSET $2`,
    [CLAN_PAGE_SIZE, page * CLAN_PAGE_SIZE],
  );
  const total = rows[0]?.total ?? (await tx.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM character_rankings')).rows[0]!.n;
  return { entries: rows.map((r) => ({ rank: r.rank, characterId: r.character_id, name: r.char_name, clanTag: r.clan_tag, points: r.points })), total };
}

export async function clanRankings(tx: SqlTx, page: number): Promise<{ entries: ClanRankingEntry[]; total: number }> {
  const { rows } = await tx.query<{ rank: number; clan_id: string; clan_name: string; tag: string; member_count: number; points: number; total: number }>(
    `SELECT rank, clan_id, clan_name, tag, member_count, points, COUNT(*) OVER ()::int AS total
       FROM clan_rankings ORDER BY rank ASC LIMIT $1 OFFSET $2`,
    [CLAN_PAGE_SIZE, page * CLAN_PAGE_SIZE],
  );
  const total = rows[0]?.total ?? (await tx.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM clan_rankings')).rows[0]!.n;
  return { entries: rows.map((r) => ({ rank: r.rank, clanId: r.clan_id, name: r.clan_name, tag: r.tag, memberCount: r.member_count, points: r.points })), total };
}
