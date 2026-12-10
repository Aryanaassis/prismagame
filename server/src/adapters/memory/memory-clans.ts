/**
 * Clãs em memória (specs 021 e 022): o mesmo contrato do adaptador Postgres, sobre o estado de trabalho da transação.
 * Funções sobre o estado; a MemoryGameStore delega a elas.
 */
import type { ClanMember, ClanScreen, LockedClan, NewClan } from '../../application/clan-ports';
import { type ClanRanks, FOUNDER_RANK, rankPosition } from '../../domain/clan';
import { characterNameKey } from '../../domain/identity';
import type { MemoryState } from './memory-state';

export interface ClanRow {
  readonly id: string;
  readonly name: string;
  readonly nameKey: string;
  readonly nameSkeleton: string;
  readonly tag: string;
  readonly founderId: string;
  description: string;
  motd: string;
  readonly createdAt: number;
  ranks: ClanRanks;
}

export interface MemberRow {
  readonly clanId: string;
  readonly rankId: number;
  readonly joinedAt: number;
}

export interface InviteRow {
  readonly clanId: string;
  readonly characterId: string;
  readonly invitedBy: string;
  readonly at: number;
}

/** A parte do estado dos clãs: clãs por id, membros pelo personagem, convites por "clã|personagem". */
export interface ClanState {
  clans: Record<string, ClanRow>;
  clanMembers: Record<string, MemberRow>;
  clanInvites: Record<string, InviteRow>;
}

const inviteKey = (clanId: string, characterId: string) => `${clanId}|${characterId}`;

export function membershipOf(state: MemoryState, characterId: string): { clanId: string; rankId: number } | null {
  const row = state.clanMembers[characterId];
  return row ? { clanId: row.clanId, rankId: row.rankId } : null;
}

export function lockClan(state: MemoryState, clanId: string): LockedClan | null {
  const clan = state.clans[clanId];
  if (!clan) return null;
  const members: ClanMember[] = Object.entries(state.clanMembers)
    .filter(([, m]) => m.clanId === clanId)
    .map(([characterId, m]) => ({ characterId, rankId: m.rankId, joinedAt: m.joinedAt }))
    .sort((a, b) => a.joinedAt - b.joinedAt || a.characterId.localeCompare(b.characterId));
  const pendingInvites = Object.values(state.clanInvites).filter((i) => i.clanId === clanId).length;
  return { id: clan.id, name: clan.name, tag: clan.tag, ranks: clan.ranks, members, pendingInvites };
}

export function insertClan(state: MemoryState, clan: NewClan): 'OK' | 'NAME_TAKEN' | 'TAG_TAKEN' {
  const all = Object.values(state.clans);
  if (all.some((c) => c.nameKey === clan.nameKey || c.nameSkeleton === clan.nameSkeleton)) return 'NAME_TAKEN';
  if (all.some((c) => c.tag === clan.tag)) return 'TAG_TAKEN';
  state.clans[clan.id] = { id: clan.id, name: clan.name, nameKey: clan.nameKey, nameSkeleton: clan.nameSkeleton, tag: clan.tag, founderId: clan.founderId, description: '', motd: '', createdAt: clan.createdAt, ranks: clan.ranks };
  return 'OK';
}

export function deleteClan(state: MemoryState, clanId: string): void {
  delete state.clans[clanId];
  for (const [characterId, m] of Object.entries(state.clanMembers)) if (m.clanId === clanId) delete state.clanMembers[characterId];
  for (const [key, i] of Object.entries(state.clanInvites)) if (i.clanId === clanId) delete state.clanInvites[key];
}

export function putMember(state: MemoryState, clanId: string, member: ClanMember): void {
  if (!state.clans[clanId]) throw new Error(`clã inexistente: ${clanId}`);
  if (!state.characters[member.characterId]) throw new Error(`personagem inexistente: ${member.characterId}`);
  const current = state.clanMembers[member.characterId];
  if (current && current.clanId !== clanId) throw new Error(`já está noutro clã: ${member.characterId}`);
  const otherLeader = Object.entries(state.clanMembers).some(([id, m]) => m.clanId === clanId && m.rankId === FOUNDER_RANK && id !== member.characterId);
  if (member.rankId === FOUNDER_RANK && otherLeader) throw new Error(`o clã já tem Líder: ${clanId}`);
  state.clanMembers[member.characterId] = { clanId, rankId: member.rankId, joinedAt: current?.joinedAt ?? member.joinedAt };
}

export function setRanks(state: MemoryState, clanId: string, ranks: ClanRanks, removed: readonly number[]): void {
  const clan = state.clans[clanId];
  if (!clan) return;
  clan.ranks = ranks;
  const gone = new Set(removed);
  for (const [id, m] of Object.entries(state.clanMembers)) if (m.clanId === clanId && gone.has(m.rankId)) state.clanMembers[id] = { ...m, rankId: ranks.defaultRank };
}

export function setClanTexts(state: MemoryState, clanId: string, texts: { readonly description?: string; readonly motd?: string }): void {
  const clan = state.clans[clanId];
  if (!clan) return;
  if (texts.description !== undefined) clan.description = texts.description;
  if (texts.motd !== undefined) clan.motd = texts.motd;
}

export function characterIdByNameKey(state: MemoryState, nameKey: string): string | null {
  return Object.values(state.characters).find((c) => characterNameKey(c.name) === nameKey)?.id ?? null;
}

export function putInvite(state: MemoryState, invite: InviteRow): 'OK' | 'ALREADY_INVITED' {
  const key = inviteKey(invite.clanId, invite.characterId);
  if (state.clanInvites[key]) return 'ALREADY_INVITED';
  if (!state.clans[invite.clanId] || !state.characters[invite.characterId]) throw new Error('convite para clã ou personagem inexistente');
  state.clanInvites[key] = invite;
  return 'OK';
}

export function takeInvite(state: MemoryState, clanId: string, characterId: string): boolean {
  const key = inviteKey(clanId, characterId);
  if (!state.clanInvites[key]) return false;
  delete state.clanInvites[key];
  return true;
}

export function dropInvitesOf(state: MemoryState, characterId: string): void {
  for (const [key, i] of Object.entries(state.clanInvites)) if (i.characterId === characterId) delete state.clanInvites[key];
}

/**
 * Personagens apagados (eliminação de conta) saem dos clãs: onde era o Líder, assume o Oficial mais antigo (ou o
 * Membro mais antigo); o clã que fica vazio some. Os convites recebidos somem também.
 */
export function forgetCharacters(state: MemoryState, ids: readonly string[]): void {
  const gone = new Set(ids);
  const orphaned = new Set<string>();
  for (const id of ids) {
    const row = state.clanMembers[id];
    if (row) orphaned.add(row.clanId);
    delete state.clanMembers[id];
  }
  for (const [key, i] of Object.entries(state.clanInvites)) if (gone.has(i.characterId)) delete state.clanInvites[key];
  for (const clanId of orphaned) {
    const members = Object.entries(state.clanMembers).filter(([, m]) => m.clanId === clanId);
    if (members.length === 0) deleteClan(state, clanId);
    else if (!members.some(([, m]) => m.rankId === FOUNDER_RANK)) {
      const ranks = state.clans[clanId]!.ranks;
      const [heirId, heir] = members.sort(([a, x], [b, y]) => rankPosition(ranks, x.rankId) - rankPosition(ranks, y.rankId) || x.joinedAt - y.joinedAt || a.localeCompare(b))[0]!;
      state.clanMembers[heirId] = { ...heir, rankId: FOUNDER_RANK };
    }
  }
}

/** A tela de Clã (spec 021 FR-004) sobre o estado confirmado. */
export function clanScreen(state: MemoryState, characterId: string): ClanScreen {
  const membership = state.clanMembers[characterId];
  const clan = membership ? state.clans[membership.clanId] : undefined;
  if (!membership || !clan) {
    const invitations = Object.values(state.clanInvites)
      .filter((i) => i.characterId === characterId)
      .flatMap((i) => (state.clans[i.clanId] ? [{ clanId: i.clanId, name: state.clans[i.clanId]!.name, tag: state.clans[i.clanId]!.tag }] : []))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { clan: null, rankId: null, invitations };
  }
  const name = (id: string) => state.characters[id]?.name ?? id;
  const members = Object.entries(state.clanMembers)
    .filter(([, m]) => m.clanId === clan.id)
    .map(([id, m]) => ({ characterId: id, rankId: m.rankId, joinedAt: m.joinedAt, name: name(id), isOnline: state.characters[id]?.isOnline ?? false, busy: (state.characters[id]?.busyJobId ?? null) !== null }))
    .sort((a, b) => rankPosition(clan.ranks, a.rankId) - rankPosition(clan.ranks, b.rankId) || a.name.localeCompare(b.name));
  const invites = Object.values(state.clanInvites)
    .filter((i) => i.clanId === clan.id)
    .map((i) => ({ characterId: i.characterId, name: name(i.characterId) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const view = { id: clan.id, name: clan.name, tag: clan.tag, description: clan.description, motd: clan.motd, createdAt: clan.createdAt, ranks: clan.ranks.ranks, defaultRank: clan.ranks.defaultRank, members, invites };
  return { clan: view, rankId: membership.rankId, invitations: [] };
}
