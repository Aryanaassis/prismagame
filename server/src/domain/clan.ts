/**
 * Clãs (spec 021; spec 022; Manifesto II 1.6, III 2.4, VI Fase II): nome e tag únicos, um clã por personagem, ranks
 * próprios com permissões finas e a hierarquia. Regras puras; os casos de uso só leem o banco e aplicam.
 */
import { characterNameKey, characterNameSkeleton, normalizeCharacterName, validateCharacterName } from './identity';

export interface ClanRules {
  /** Taxa de fundação: sumidouro de moeda (DEC-82). */
  readonly foundCost: number;
  readonly maxInvites: number;
  /** Tamanho máximo da descrição pública e da Mensagem do Dia. */
  readonly textMax: number;
}

export const DEFAULT_CLAN_RULES: ClanRules = { foundCost: 100, maxInvites: 20, textMax: 500 };

/** Tamanho máximo do texto de uma candidatura (spec 022 I2): um recado curto, não uma carta. */
export const APPLICATION_MAX = 200;

/** Circulares do clã (spec 022 I3; DEC-83): até 1.000 caracteres, guardadas as 50 últimas por clã. */
export const CIRCULAR_MAX = 1000;
export const CIRCULAR_LIMIT = 50;

/** Manutenção semanal do clã (spec 022 I4; Manifesto IV 3.2): 20 moedas por membro, aos domingos 00:00 UTC. */
export const UPKEEP_PER_MEMBER = 20;
export const TREASURY_LOG_LIMIT = 50;
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
/** 1970-01-04 00:00:00 UTC foi domingo (3 dias após a época Unix). */
const FIRST_SUNDAY_MS = 3 * DAY_MS;

/** Índice inteiro da semana UTC (vira exatamente aos domingos 00:00 UTC). */
export function upkeepWeekOf(now: number): number {
  return Math.floor((now - FIRST_SUNDAY_MS) / WEEK_MS);
}

/** Resultado puro de um depósito: se houver dívida e o saldo novo cobrir, quita a dívida no ato. */
export function depositOutcome(treasury: number, arrears: number, amount: number): { treasury: number; arrears: number; paidUpkeep: number } {
  const next = treasury + amount;
  if (arrears > 0 && next >= arrears) return { treasury: next - arrears, arrears: 0, paidUpkeep: arrears };
  return { treasury: next, arrears, paidUpkeep: 0 };
}

/** Resultado puro da manutenção semanal (Manifesto IV 3.2): sem saldo, a tesouraria fica intacta e o clã entra em atraso. */
export function upkeepOutcome(treasury: number, arrears: number, memberCount: number): { treasury: number; arrears: number; paidUpkeep: number } {
  const due = memberCount * UPKEEP_PER_MEMBER;
  if (due <= 0) return { treasury, arrears, paidUpkeep: 0 };
  if (arrears === 0 && treasury >= due) return { treasury: treasury - due, arrears: 0, paidUpkeep: due };
  return { treasury, arrears: arrears + due, paidUpkeep: 0 };
}

/** Diplomacia entre clãs (spec 022 I5; DEC-83): Aliança e Pacto com aceite; Hostil unilateral; até 10 alianças. */
export type RelationKind = 'ALLY' | 'NAP' | 'HOSTILE';
export type RelationStatus = 'PENDING' | 'ACTIVE';
export type MapRelation = 'OWN' | 'ALLY' | 'NAP' | 'HOSTILE' | 'NEUTRAL';
export const MAX_ALLIES = 10;

/** Par canônico ordenado para indexar a relação entre dois clãs. */
export function clanPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

/** Relação de mapa de um personagem visto com o clã de quem olha (FR-006). */
export function mapRelationOf(viewerClanId: string | null, otherClanId: string | null, activeKind: RelationKind | null): MapRelation {
  if (!viewerClanId || !otherClanId) return 'NEUTRAL';
  if (viewerClanId === otherClanId) return 'OWN';
  return activeKind ?? 'NEUTRAL';
}

/** Pontos de um personagem (spec 022 I6; DEC-83): soma das skills em pontos inteiros (valor/10) + 5 por construção de pé. */
export const POINTS_PER_BUILD = 5;
export function characterPoints(skills: readonly { readonly value: number }[], buildingsCount = 0): number {
  let sum = buildingsCount * POINTS_PER_BUILD;
  for (const s of skills) sum += Math.floor(s.value / 10);
  return sum;
}

export type ClanRejection =
  | 'ALREADY_IN_CLAN'
  | 'NOT_IN_CLAN'
  | 'INVALID_NAME'
  | 'INVALID_TAG'
  | 'INVALID_TEXT'
  | 'NAME_TAKEN'
  | 'TAG_TAKEN'
  | 'NOT_ENOUGH_COINS'
  | 'NOT_ALLOWED'
  | 'TARGET_NOT_FOUND'
  | 'TARGET_IN_CLAN'
  | 'ALREADY_INVITED'
  | 'TOO_MANY_INVITES'
  | 'NO_INVITE'
  | 'LEADER_MUST_TRANSFER'
  | 'INVALID_RANKS'
  | 'TOO_MANY_RANKS'
  | 'CLAN_NOT_FOUND'
  | 'RECRUITMENT_CLOSED'
  | 'ALREADY_APPLIED'
  | 'NO_APPLICATION'
  | 'CLAN_IN_ARREARS'
  | 'INVALID_AMOUNT'
  | 'SAME_CLAN'
  | 'TOO_MANY_ALLIES'
  | 'NO_RELATION'
  | 'RELATION_EXISTS';

export interface ClanIdentity {
  readonly name: string;
  readonly nameKey: string;
  readonly nameSkeleton: string;
  readonly tag: string;
}

const TAG = /^[A-Z0-9]{2,5}$/;

/** Nome com as regras do nome de personagem; tag de 2 a 5 caracteres A–Z e 0–9, guardada em maiúsculas. */
export function clanIdentity(rawName: string, rawTag: string): ClanIdentity | 'INVALID_NAME' | 'INVALID_TAG' {
  const name = normalizeCharacterName(rawName.trim());
  if (!validateCharacterName(name)) return 'INVALID_NAME';
  const tag = rawTag.trim().toUpperCase();
  if (!TAG.test(tag)) return 'INVALID_TAG';
  return { name, nameKey: characterNameKey(name), nameSkeleton: characterNameSkeleton(name), tag };
}

/** Texto livre (descrição, Mensagem do Dia): aparado, até `max` caracteres; vazio vale (apaga). */
export function clanText(raw: string, max: number): string | null {
  const text = raw.trim();
  return [...text].length <= max ? text : null;
}

/**
 * Spec 022 (DEC-83): cada clã define até 10 ranks com nome livre e permissões finas. A ordem da lista é a hierarquia
 * (o índice 0 manda mais). O rank 0 é o do Fundador (o Líder): tem tudo, não muda e não sai do topo. As permissões
 * cabem num inteiro (um bit cada), gravado assim no banco e no protocolo.
 */
export const CLAN_PERMISSIONS = ['INVITE', 'ACCEPT_APPLICATIONS', 'KICK', 'EDIT_MOTD', 'EDIT_TEXTS', 'CIRCULAR', 'DIPLOMACY', 'MANAGE_RANKS', 'TREASURY'] as const;
export type ClanPermission = (typeof CLAN_PERMISSIONS)[number];
export const permissionBit = (p: ClanPermission): number => 1 << CLAN_PERMISSIONS.indexOf(p);
export const ALL_PERMISSIONS = (1 << CLAN_PERMISSIONS.length) - 1;
export const bitsOf = (...ps: readonly ClanPermission[]): number => ps.reduce((acc, p) => acc | permissionBit(p), 0);

export const FOUNDER_RANK = 0;
export const MAX_RANKS = 10;
const RANK_NAME_MAX = 30;

export interface ClanRankDef {
  readonly id: number;
  readonly name: string;
  readonly perms: number;
}

/** Os ranks de um clã: a lista ordenada e o rank de quem entra. */
export interface ClanRanks {
  readonly ranks: readonly ClanRankDef[];
  readonly defaultRank: number;
}

/** Os três ranks da spec 021, ponto de partida de todo clã novo (e da migração dos antigos). */
export const DEFAULT_RANKS: ClanRanks = {
  ranks: [
    { id: FOUNDER_RANK, name: 'Líder', perms: ALL_PERMISSIONS },
    { id: 1, name: 'Oficial', perms: bitsOf('INVITE', 'ACCEPT_APPLICATIONS', 'KICK', 'EDIT_MOTD') },
    { id: 2, name: 'Membro', perms: 0 },
  ],
  defaultRank: 2,
};

/** A posição do rank na hierarquia (0 = topo); o rank que não existe fica abaixo de todos. */
export function rankPosition(ranks: ClanRanks, rankId: number): number {
  const at = ranks.ranks.findIndex((r) => r.id === rankId);
  return at < 0 ? ranks.ranks.length : at;
}

/** As permissões de quem tem o rank (o Fundador tem todas, aconteça o que acontecer). */
export function permsOf(ranks: ClanRanks, rankId: number): number {
  if (rankId === FOUNDER_RANK) return ALL_PERMISSIONS;
  return ranks.ranks.find((r) => r.id === rankId)?.perms ?? 0;
}

export const hasPermission = (ranks: ClanRanks, rankId: number, p: ClanPermission): boolean => (permsOf(ranks, rankId) & permissionBit(p)) !== 0;

const above = (ranks: ClanRanks, a: number, b: number) => rankPosition(ranks, a) < rankPosition(ranks, b);

export type MemberAction = 'KICK' | 'SET_RANK' | 'TRANSFER';

/**
 * FR-001: quem age sobre um membro. Expulsar pede a permissão e estar acima do alvo; mudar o rank pede "gerir ranks",
 * estar acima do alvo e dar um rank abaixo do seu (nunca o do Fundador); passar a liderança é só do Fundador.
 */
export function mayManage(ranks: ClanRanks, actor: number, action: MemberAction, target: number, newRank: number | null = null): boolean {
  switch (action) {
    case 'KICK':
      return hasPermission(ranks, actor, 'KICK') && above(ranks, actor, target);
    case 'SET_RANK':
      return (
        hasPermission(ranks, actor, 'MANAGE_RANKS') &&
        above(ranks, actor, target) &&
        newRank !== null &&
        newRank !== target &&
        newRank !== FOUNDER_RANK &&
        ranks.ranks.some((r) => r.id === newRank) &&
        above(ranks, actor, newRank)
      );
    case 'TRANSFER':
      return actor === FOUNDER_RANK && target !== FOUNDER_RANK;
  }
}

export interface RankInput {
  /** O id de um rank que já existe; sem id, é um rank novo. */
  readonly id?: number;
  readonly name: string;
  readonly perms: number;
}

export type RankEditRejection = 'NOT_ALLOWED' | 'INVALID_RANKS' | 'TOO_MANY_RANKS';

/**
 * Editar os ranks: quem tem "gerir ranks" manda a lista inteira dos ranks abaixo do seu, na ordem nova. Os de cima (o seu
 * incluso) ficam como estão; ninguém dá permissão que não tem; nomes de 1 a 30 caracteres, sem repetir; o rank padrão
 * não sai. Devolve a lista nova e os ranks apagados (os membros deles vão para o padrão).
 */
export function planRanks(current: ClanRanks, actor: number, below: readonly RankInput[]): { ranks: ClanRanks; removed: number[] } | RankEditRejection {
  if (!hasPermission(current, actor, 'MANAGE_RANKS')) return 'NOT_ALLOWED';
  const keep = current.ranks.slice(0, rankPosition(current, actor) + 1);
  if (keep.length + below.length > MAX_RANKS) return 'TOO_MANY_RANKS';
  const mine = permsOf(current, actor);
  const editable = new Set(current.ranks.slice(keep.length).map((r) => r.id));
  let nextId = Math.max(...current.ranks.map((r) => r.id)) + 1;
  const made: ClanRankDef[] = [];
  for (const input of below) {
    const name = input.name.trim();
    const badId = input.id !== undefined && !editable.has(input.id);
    const badName = [...name].length === 0 || [...name].length > RANK_NAME_MAX;
    const badPerms = !Number.isInteger(input.perms) || input.perms < 0 || (input.perms & ~mine) !== 0;
    if (badId || badName || badPerms) return 'INVALID_RANKS';
    made.push({ id: input.id ?? nextId++, name, perms: input.perms });
  }
  const ranks = [...keep, ...made];
  const names = new Set(ranks.map((r) => r.name.toLocaleLowerCase('pt-BR')));
  const ids = new Set(ranks.map((r) => r.id));
  if (names.size !== ranks.length || ids.size !== ranks.length || !ids.has(current.defaultRank)) return 'INVALID_RANKS';
  return { ranks: { ranks, defaultRank: current.defaultRank }, removed: current.ranks.filter((r) => !ids.has(r.id)).map((r) => r.id) };
}

/** Sair: qualquer um, menos o Líder com outros membros (passa a liderança antes). O último a sair desfaz o clã. */
export function leaveOutcome(rank: number, members: number): 'LEAVE' | 'DISSOLVE' | 'LEADER_MUST_TRANSFER' {
  if (members <= 1) return 'DISSOLVE';
  return rank === FOUNDER_RANK ? 'LEADER_MUST_TRANSFER' : 'LEAVE';
}
