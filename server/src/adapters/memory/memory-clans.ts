/**
 * Clãs em memória (specs 021 e 022): o mesmo contrato do adaptador Postgres, sobre o estado de trabalho da transação.
 * Funções sobre o estado; a MemoryGameStore delega a elas.
 */
import { CLAN_PAGE_SIZE, type CharacterRankingEntry, type ClanApplication, type ClanCircular, type ClanMember, type ClanPublic, type ClanRankingEntry, type ClanRelationView, type ClanScreen, type ClanTexts, type ClanTreasuryEntry, type LockedClan, type NewClan, type VisibleCharacter } from '../../application/clan-ports';
import { CIRCULAR_LIMIT, type ClanRanks, FOUNDER_RANK, type RelationKind, type RelationStatus, TREASURY_LOG_LIMIT, characterPoints, clanPair, mapRelationOf, rankPosition, upkeepWeekOf } from '../../domain/clan';
import { type Axial, hexDistance } from '../../domain/hex';
import type { Level } from '../../domain/walk';
import { pruneLand } from './memory-land';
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
  recruiting: boolean;
  internalText: string;
  treasury: number;
  arrears: number;
  lastUpkeepWeek: number;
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

export interface RelationRow {
  readonly clanA: string;
  readonly clanB: string;
  readonly kind: RelationKind;
  readonly status: RelationStatus;
  readonly proposedBy: string;
  readonly updatedAt: number;
}

/** A parte do estado dos clãs: clãs por id, membros pelo personagem, convites por "clã|personagem". */
export interface ClanState {
  clans: Record<string, ClanRow>;
  clanMembers: Record<string, MemberRow>;
  clanInvites: Record<string, InviteRow>;
  /** Candidaturas pendentes, pelo personagem: uma por personagem (spec 022 I2). */
  clanApplications: Record<string, ClanApplication>;
  /** Circulares por clã, das mais novas para as mais antigas (spec 022 I3). */
  clanCirculars: Record<string, ClanCircular[]>;
  nextCircularId: number;
  /** Extrato da tesouraria por clã, do mais novo ao mais antigo (spec 022 I4). */
  clanTreasuryLog: Record<string, ClanTreasuryEntry[]>;
  nextTreasuryId: number;
  /** Relações diplomáticas pelo par ordenado "clanA|clanB" (spec 022 I5). */
  clanRelations: Record<string, RelationRow>;
  /** Rankings materializados pelo processo periódico (spec 022 I6). */
  characterRankings: CharacterRankingEntry[];
  clanRankings: ClanRankingEntry[];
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
  return { id: clan.id, name: clan.name, tag: clan.tag, ranks: clan.ranks, members, pendingInvites, recruiting: clan.recruiting, treasury: clan.treasury, arrears: clan.arrears, lastUpkeepWeek: clan.lastUpkeepWeek };
}

export function insertClan(state: MemoryState, clan: NewClan): 'OK' | 'NAME_TAKEN' | 'TAG_TAKEN' {
  const all = Object.values(state.clans);
  if (all.some((c) => c.nameKey === clan.nameKey || c.nameSkeleton === clan.nameSkeleton)) return 'NAME_TAKEN';
  if (all.some((c) => c.tag === clan.tag)) return 'TAG_TAKEN';
  state.clans[clan.id] = { id: clan.id, name: clan.name, nameKey: clan.nameKey, nameSkeleton: clan.nameSkeleton, tag: clan.tag, founderId: clan.founderId, description: '', motd: '', recruiting: false, internalText: '', treasury: 0, arrears: 0, lastUpkeepWeek: clan.lastUpkeepWeek ?? upkeepWeekOf(clan.createdAt), createdAt: clan.createdAt, ranks: clan.ranks };
  return 'OK';
}

export function deleteClan(state: MemoryState, clanId: string): void {
  delete state.clans[clanId];
  for (const [characterId, m] of Object.entries(state.clanMembers)) if (m.clanId === clanId) delete state.clanMembers[characterId];
  for (const [key, i] of Object.entries(state.clanInvites)) if (i.clanId === clanId) delete state.clanInvites[key];
  for (const [characterId, a] of Object.entries(state.clanApplications)) if (a.clanId === clanId) delete state.clanApplications[characterId];
  delete state.clanCirculars[clanId];
  delete state.clanTreasuryLog[clanId];
  for (const [key, r] of Object.entries(state.clanRelations)) if (r.clanA === clanId || r.clanB === clanId) delete state.clanRelations[key];
  // o que o banco solta (SET NULL) ou apaga (CASCADE) com o clã (DEC-135): terra, torres, guerras e ranking
  for (const [key, t] of Object.entries(state.tiles)) {
    if (t.owner?.clanId !== clanId) continue;
    const { owner: _owner, taxWeek: _week, ...rest } = t;
    state.tiles[key] = rest;
  }
  for (const [key, tower] of Object.entries(state.wars.towers)) if (tower.clanId === clanId) delete state.wars.towers[key];
  for (const [id, war] of Object.entries(state.wars.wars)) {
    if (war.attackerClanId === clanId || war.defenderClanId === clanId) delete state.wars.wars[id];
    else if (war.winnerClanId === clanId) state.wars.wars[id] = { ...war, winnerClanId: null };
  }
  pruneLand(state);
  state.clanRankings = state.clanRankings.filter((r) => r.clanId !== clanId);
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

export function setClanTexts(state: MemoryState, clanId: string, texts: ClanTexts): void {
  const clan = state.clans[clanId];
  if (!clan) return;
  if (texts.description !== undefined) clan.description = texts.description;
  if (texts.motd !== undefined) clan.motd = texts.motd;
  if (texts.internalText !== undefined) clan.internalText = texts.internalText;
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

export function setRecruiting(state: MemoryState, clanId: string, open: boolean): void {
  const clan = state.clans[clanId];
  if (clan) clan.recruiting = open;
}

export function putApplication(state: MemoryState, application: ClanApplication): 'OK' | 'ALREADY_APPLIED' {
  if (state.clanApplications[application.characterId]) return 'ALREADY_APPLIED';
  if (!state.clans[application.clanId] || !state.characters[application.characterId]) throw new Error('candidatura para clã ou personagem inexistente');
  state.clanApplications[application.characterId] = { ...application };
  return 'OK';
}

export function takeApplication(state: MemoryState, clanId: string, characterId: string): boolean {
  const row = state.clanApplications[characterId];
  if (!row || row.clanId !== clanId) return false;
  delete state.clanApplications[characterId];
  return true;
}

export function dropApplicationOf(state: MemoryState, characterId: string): string | null {
  const row = state.clanApplications[characterId];
  if (!row) return null;
  delete state.clanApplications[characterId];
  return row.clanId;
}

export function addCircular(state: MemoryState, input: { clanId: string; authorId: string; body: string; at: number }): number {
  if (!state.clans[input.clanId]) throw new Error(`clã inexistente: ${input.clanId}`);
  const id = state.nextCircularId++;
  const authorName = state.characters[input.authorId]?.name ?? input.authorId;
  const list = state.clanCirculars[input.clanId] ?? [];
  list.unshift({ id, authorId: input.authorId, authorName, body: input.body, at: input.at });
  if (list.length > CIRCULAR_LIMIT) list.length = CIRCULAR_LIMIT;
  state.clanCirculars[input.clanId] = list;
  return id;
}

export function updateTreasury(
  state: MemoryState,
  clanId: string,
  next: { treasury: number; arrears: number; lastUpkeepWeek?: number },
  entries: readonly { kind: ClanTreasuryEntry['kind']; delta: number; characterId: string | null; at: number }[],
): void {
  const clan = state.clans[clanId];
  if (!clan) throw new Error(`clã inexistente: ${clanId}`);
  if (next.treasury < 0 || next.arrears < 0) throw new Error('tesouraria ou dívida negativa');
  clan.treasury = next.treasury;
  clan.arrears = next.arrears;
  if (next.lastUpkeepWeek !== undefined) clan.lastUpkeepWeek = next.lastUpkeepWeek;
  const log = state.clanTreasuryLog[clanId] ?? [];
  for (const e of entries) {
    const id = state.nextTreasuryId++;
    const characterName = e.characterId ? (state.characters[e.characterId]?.name ?? e.characterId) : '';
    log.unshift({ id, kind: e.kind, delta: e.delta, characterId: e.characterId, characterName, at: e.at });
  }
  state.clanTreasuryLog[clanId] = log;
}

export function listClansDueUpkeep(state: MemoryState, week: number, limit: number): string[] {
  return Object.values(state.clans)
    .filter((c) => c.lastUpkeepWeek < week)
    .map((c) => c.id)
    .sort()
    .slice(0, limit);
}

const relKey = (a: string, b: string) => `${a}|${b}`;

export function getRelation(state: MemoryState, clanA: string, clanB: string): { kind: RelationKind; status: RelationStatus; proposedBy: string } | null {
  const row = state.clanRelations[relKey(clanA, clanB)];
  return row ? { kind: row.kind, status: row.status, proposedBy: row.proposedBy } : null;
}

export function countActiveAllies(state: MemoryState, clanId: string): number {
  return Object.values(state.clanRelations).filter((r) => r.kind === 'ALLY' && r.status === 'ACTIVE' && (r.clanA === clanId || r.clanB === clanId)).length;
}

export function putRelation(state: MemoryState, rel: { clanA: string; clanB: string; kind: RelationKind; status: RelationStatus; proposedBy: string; at: number }): void {
  state.clanRelations[relKey(rel.clanA, rel.clanB)] = { clanA: rel.clanA, clanB: rel.clanB, kind: rel.kind, status: rel.status, proposedBy: rel.proposedBy, updatedAt: rel.at };
}

export function deleteRelation(state: MemoryState, clanA: string, clanB: string): boolean {
  const key = relKey(clanA, clanB);
  if (!state.clanRelations[key]) return false;
  delete state.clanRelations[key];
  return true;
}

function relationsOf(state: MemoryState, clanId: string): ClanRelationView[] {
  return Object.values(state.clanRelations)
    .filter((r) => r.clanA === clanId || r.clanB === clanId)
    .flatMap((r) => {
      const otherId = r.clanA === clanId ? r.clanB : r.clanA;
      const other = state.clans[otherId];
      return other ? [{ clanId: otherId, name: other.name, tag: other.tag, kind: r.kind, status: r.status, proposedByMe: r.proposedBy === clanId, updatedAt: r.updatedAt }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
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
  for (const id of ids) {
    delete state.clanApplications[id];
    for (const list of Object.values(state.clanCirculars)) {
      for (let i = 0; i < list.length; i++) if (list[i]!.authorId === id) list[i] = { ...list[i]!, authorId: null };
    }
  }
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

function noClanScreen(state: MemoryState, characterId: string): ClanScreen {
  const invitations = Object.values(state.clanInvites)
    .filter((i) => i.characterId === characterId)
    .flatMap((i) => (state.clans[i.clanId] ? [{ clanId: i.clanId, name: state.clans[i.clanId]!.name, tag: state.clans[i.clanId]!.tag }] : []))
    .sort((a, b) => a.name.localeCompare(b.name));
  const mine = state.clanApplications[characterId];
  const target = mine ? state.clans[mine.clanId] : undefined;
  const application = mine && target ? { clanId: mine.clanId, name: target.name, tag: target.tag, message: mine.message } : null;
  return { clan: null, rankId: null, invitations, application };
}

/** A tela de Clã (spec 021 FR-004; spec 022 I2) sobre o estado confirmado. */
export function clanScreen(state: MemoryState, characterId: string): ClanScreen {
  const membership = state.clanMembers[characterId];
  const clan = membership ? state.clans[membership.clanId] : undefined;
  if (!membership || !clan) return noClanScreen(state, characterId);
  const name = (id: string) => state.characters[id]?.name ?? id;
  const members = Object.entries(state.clanMembers)
    .filter(([, m]) => m.clanId === clan.id)
    .map(([id, m]) => ({ characterId: id, rankId: m.rankId, joinedAt: m.joinedAt, name: name(id), isOnline: state.characters[id]?.isOnline ?? false, busy: (state.characters[id]?.busyJobId ?? null) !== null }))
    .sort((a, b) => rankPosition(clan.ranks, a.rankId) - rankPosition(clan.ranks, b.rankId) || a.name.localeCompare(b.name));
  const invites = Object.values(state.clanInvites)
    .filter((i) => i.clanId === clan.id)
    .map((i) => ({ characterId: i.characterId, name: name(i.characterId) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const applications = Object.values(state.clanApplications)
    .filter((a) => a.clanId === clan.id)
    .map((a) => ({ characterId: a.characterId, name: name(a.characterId), message: a.message, at: a.at }))
    .sort((a, b) => a.at - b.at || a.characterId.localeCompare(b.characterId));
  const circulars = [...(state.clanCirculars[clan.id] ?? [])];
  const treasuryLog = (state.clanTreasuryLog[clan.id] ?? []).slice(0, TREASURY_LOG_LIMIT);
  const relations = relationsOf(state, clan.id);
  const view = { id: clan.id, name: clan.name, tag: clan.tag, description: clan.description, motd: clan.motd, createdAt: clan.createdAt, ranks: clan.ranks.ranks, defaultRank: clan.ranks.defaultRank, members, invites, recruiting: clan.recruiting, internalText: clan.internalText, applications, circulars, treasury: clan.treasury, arrears: clan.arrears, treasuryLog, relations };
  return { clan: view, rankId: membership.rankId, invitations: [], application: null };
}

function publicOf(state: MemoryState, clan: ClanRow): ClanPublic {
  const members = Object.entries(state.clanMembers).filter(([, m]) => m.clanId === clan.id);
  const leaderId = members.find(([, m]) => m.rankId === FOUNDER_RANK)?.[0];
  return {
    id: clan.id,
    name: clan.name,
    tag: clan.tag,
    description: clan.description,
    recruiting: clan.recruiting,
    memberCount: members.length,
    leader: leaderId ? (state.characters[leaderId]?.name ?? leaderId) : '',
    createdAt: clan.createdAt,
  };
}

export function publicClan(state: MemoryState, clanId: string): ClanPublic | null {
  const clan = state.clans[clanId];
  return clan ? publicOf(state, clan) : null;
}

/** Os que recrutam primeiro; depois mais membros; depois o nome (a mesma ordem do PostgreSQL). */
export function listClans(state: MemoryState, page: number): { clans: ClanPublic[]; total: number } {
  const all = Object.values(state.clans)
    .map((c) => publicOf(state, c))
    .sort((a, b) => Number(b.recruiting) - Number(a.recruiting) || b.memberCount - a.memberCount || a.name.localeCompare(b.name));
  return { clans: all.slice(page * CLAN_PAGE_SIZE, (page + 1) * CLAN_PAGE_SIZE), total: all.length };
}

/** Outros personagens visíveis no raio com tag de clã e relação diplomática (spec 022 FR-006). */
export function charactersInRadius(state: MemoryState, viewerCharacterId: string, center: Axial, radius: number, level: Level = 0): VisibleCharacter[] {
  const viewerClanId = state.clanMembers[viewerCharacterId]?.clanId ?? null;
  return Object.values(state.characters)
    .filter((c) => c.id !== viewerCharacterId && c.level === level && hexDistance(center, c.position) <= radius)
    .map((c) => {
      const otherClanId = state.clanMembers[c.id]?.clanId ?? null;
      const clanTag = otherClanId ? (state.clans[otherClanId]?.tag ?? null) : null;
      const activeKind = viewerClanId && otherClanId && viewerClanId !== otherClanId ? activeRelationKind(state, viewerClanId, otherClanId) : null;
      return { characterId: c.id, name: c.name, position: c.position, clanTag, relation: mapRelationOf(viewerClanId, otherClanId, activeKind) };
    })
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 100);
}

function activeRelationKind(state: MemoryState, a: string, b: string): RelationKind | null {
  const [lo, hi] = clanPair(a, b);
  const rel = state.clanRelations[relKey(lo, hi)];
  return rel && rel.status === 'ACTIVE' ? rel.kind : null;
}

/** Recalcula os rankings de personagens e clãs em memória (spec 022 I6). */
export function recalculateRankings(state: MemoryState): { characters: number; clans: number } {
  const chars = Object.values(state.characters)
    .map((c) => {
      const clanId = state.clanMembers[c.id]?.clanId ?? null;
      return { characterId: c.id, name: c.name, clanTag: clanId ? (state.clans[clanId]?.tag ?? null) : null, points: characterPoints(c.skills) };
    })
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
    .map((c, i) => ({ rank: i + 1, ...c }));
  const ptsByChar = new Map(chars.map((c) => [c.characterId, c.points]));
  const clansList = Object.values(state.clans)
    .map((c) => {
      const members = Object.entries(state.clanMembers).filter(([, m]) => m.clanId === c.id);
      const points = members.reduce((sum, [id]) => sum + (ptsByChar.get(id) ?? 0), 0);
      return { clanId: c.id, name: c.name, tag: c.tag, memberCount: members.length, points };
    })
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
    .map((c, i) => ({ rank: i + 1, ...c }));
  state.characterRankings = chars;
  state.clanRankings = clansList;
  return { characters: chars.length, clans: clansList.length };
}

export function characterRankings(state: MemoryState, page: number): { entries: CharacterRankingEntry[]; total: number } {
  return { entries: state.characterRankings.slice(page * CLAN_PAGE_SIZE, (page + 1) * CLAN_PAGE_SIZE), total: state.characterRankings.length };
}

export function clanRankings(state: MemoryState, page: number): { entries: ClanRankingEntry[]; total: number } {
  return { entries: state.clanRankings.slice(page * CLAN_PAGE_SIZE, (page + 1) * CLAN_PAGE_SIZE), total: state.clanRankings.length };
}
