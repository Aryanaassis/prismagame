/**
 * Clãs no Postgres (spec 021 FR-002): funções sobre a transação do jogo; a PgGameStore delega a elas. Cada uma é um
 * comando só; a unicidade (nome por chave e esqueleto, tag, um Líder por clã) fica nas restrições da migração 026.
 */
import type { ClanMember, ClanScreen, ClanView, LockedClan, NewClan } from '../../application/clan-ports';
import type { ClanRank } from '../../domain/clan';
import { EPOCH_MS } from './pg-rows';
import type { SqlTx } from './sql';

const ms = (placeholder: string) => `to_timestamp(${placeholder}::double precision / 1000)`;

export async function membershipOf(tx: SqlTx, characterId: string): Promise<{ clanId: string; rank: ClanRank } | null> {
  const { rows } = await tx.query<{ clan_id: string; clan_rank: ClanRank }>('SELECT clan_id, clan_rank FROM clan_members WHERE character_id = $1 FOR UPDATE', [characterId]);
  const row = rows[0];
  return row ? { clanId: row.clan_id, rank: row.clan_rank } : null;
}

/** Trava a linha do clã (serializa as mudanças nele) e lê membros e convites no mesmo comando. */
export async function lockClan(tx: SqlTx, clanId: string): Promise<LockedClan | null> {
  const { rows } = await tx.query<{ id: string; clan_name: string; tag: string; members: [string, ClanRank, string | number][] | null; invites: number }>(
    `SELECT c.id, c.clan_name, c.tag,
            (SELECT json_agg(json_build_array(m.character_id, m.clan_rank, ${EPOCH_MS('m.joined_at')}) ORDER BY m.joined_at, m.character_id) FROM clan_members m WHERE m.clan_id = c.id) AS members,
            (SELECT COUNT(*)::int FROM clan_invites i WHERE i.clan_id = c.id) AS invites
       FROM clans c WHERE c.id = $1 FOR UPDATE OF c`,
    [clanId],
  );
  const row = rows[0];
  if (!row) return null;
  const members = (row.members ?? []).map(([characterId, rank, joined]): ClanMember => ({ characterId, rank, joinedAt: Number(joined) }));
  return { id: row.id, name: row.clan_name, tag: row.tag, members, pendingInvites: row.invites };
}

export async function insertClan(tx: SqlTx, clan: NewClan): Promise<'OK' | 'NAME_TAKEN' | 'TAG_TAKEN'> {
  const { rows } = await tx.query(
    `INSERT INTO clans (id, clan_name, name_key, name_skeleton, tag, founder_id, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, ${ms('$7')}) ON CONFLICT DO NOTHING RETURNING id`,
    [clan.id, clan.name, clan.nameKey, clan.nameSkeleton, clan.tag, clan.founderId, clan.createdAt],
  );
  if (rows.length > 0) return 'OK';
  const name = await tx.query('SELECT 1 FROM clans WHERE name_key = $1 OR name_skeleton = $2', [clan.nameKey, clan.nameSkeleton]);
  return name.rows.length > 0 ? 'NAME_TAKEN' : 'TAG_TAKEN';
}

export async function putMember(tx: SqlTx, clanId: string, member: ClanMember): Promise<void> {
  // quem já está no clã só muda de rank (a data de ingresso fica); quem está noutro clã viola a chave e lança
  const { rows } = await tx.query(
    `INSERT INTO clan_members (character_id, clan_id, clan_rank, joined_at) VALUES ($1, $2, $3, ${ms('$4')})
     ON CONFLICT (character_id) DO UPDATE SET clan_rank = EXCLUDED.clan_rank WHERE clan_members.clan_id = EXCLUDED.clan_id RETURNING character_id`,
    [member.characterId, clanId, member.rank, member.joinedAt],
  );
  if (rows.length === 0) throw new Error(`já está noutro clã: ${member.characterId}`);
}

export async function setClanTexts(tx: SqlTx, clanId: string, texts: { readonly description?: string; readonly motd?: string }): Promise<void> {
  await tx.query('UPDATE clans SET description = COALESCE($2, description), motd = COALESCE($3, motd) WHERE id = $1', [clanId, texts.description ?? null, texts.motd ?? null]);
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

/**
 * Eliminação de conta: os personagens saem dos clãs antes de serem apagados. Onde era o Líder, assume o Oficial mais
 * antigo (ou o Membro mais antigo); o clã que fica vazio some. Só gasta os comandos extras se algum Líder saiu.
 */
export async function forgetCharactersOf(tx: SqlTx, playerId: string): Promise<void> {
  const { rows } = await tx.query<{ clan_id: string }>(
    `WITH gone AS (DELETE FROM clan_members WHERE character_id IN (SELECT id FROM characters WHERE player_id = $1) RETURNING clan_id, clan_rank)
     SELECT DISTINCT clan_id FROM gone WHERE clan_rank = 'LEADER'`,
    [playerId],
  );
  if (rows.length === 0) return;
  const lost = rows.map((r) => r.clan_id);
  await tx.query(
    `WITH heir AS (SELECT DISTINCT ON (clan_id) character_id FROM clan_members WHERE clan_id = ANY($1::uuid[])
                   ORDER BY clan_id, (clan_rank = 'OFFICER') DESC, joined_at, character_id)
     UPDATE clan_members m SET clan_rank = 'LEADER' FROM heir WHERE m.character_id = heir.character_id`,
    [lost],
  );
  await tx.query('DELETE FROM clans c WHERE c.id = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM clan_members m WHERE m.clan_id = c.id)', [lost]);
}

/** A tela de Clã (spec 021 FR-004) num comando só: o clã com membros e convites, ou os convites recebidos. */
export async function clanScreen(tx: SqlTx, characterId: string): Promise<ClanScreen> {
  const { rows } = await tx.query<{ clan_rank: ClanRank | null; clan: ClanView | null; invitations: ClanScreen['invitations'] | null }>(
    `SELECT m.clan_rank,
            (SELECT json_build_object('id', c.id, 'name', c.clan_name, 'tag', c.tag, 'description', c.description, 'motd', c.motd, 'createdAt', ${EPOCH_MS('c.created_at')},
               'members', (SELECT json_agg(json_build_object('characterId', x.character_id, 'rank', x.clan_rank, 'joinedAt', ${EPOCH_MS('x.joined_at')}, 'name', ch.char_name,
                                                             'isOnline', ch.is_online, 'busy', ch.busy_job_id IS NOT NULL)
                                           ORDER BY CASE x.clan_rank WHEN 'LEADER' THEN 0 WHEN 'OFFICER' THEN 1 ELSE 2 END, ch.char_name)
                             FROM clan_members x JOIN characters ch ON ch.id = x.character_id WHERE x.clan_id = c.id),
               'invites', COALESCE((SELECT json_agg(json_build_object('characterId', i.character_id, 'name', ch.char_name) ORDER BY ch.char_name)
                                      FROM clan_invites i JOIN characters ch ON ch.id = i.character_id WHERE i.clan_id = c.id), '[]'::json))
               FROM clans c WHERE c.id = m.clan_id) AS clan,
            (SELECT json_agg(json_build_object('clanId', c.id, 'name', c.clan_name, 'tag', c.tag) ORDER BY c.clan_name)
               FROM clan_invites i JOIN clans c ON c.id = i.clan_id WHERE i.character_id = $1 AND m.clan_id IS NULL) AS invitations
       FROM (SELECT 1) AS one LEFT JOIN clan_members m ON m.character_id = $1`,
    [characterId],
  );
  const row = rows[0];
  if (!row?.clan) return { clan: null, rank: null, invitations: row?.invitations ?? [] };
  const clan = { ...row.clan, createdAt: Number(row.clan.createdAt), members: row.clan.members.map((m) => ({ ...m, joinedAt: Number(m.joinedAt) })) };
  return { clan, rank: row.clan_rank, invitations: [] };
}
