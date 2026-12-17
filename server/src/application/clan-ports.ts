/**
 * Portas dos clãs (spec 021 FR-002, FR-004; spec 022). A escrita roda dentro da transação do jogo (o `GameStore` estende
 * `ClanStore`): a fundação paga no mesmo livro-razão das moedas. A leitura (`ClanQueries`) monta a tela.
 */
import type { ClanIdentity, ClanRankDef, ClanRanks, MapRelation, RelationKind, RelationStatus } from '../domain/clan';
import type { Axial } from '../domain/hex';
import type { Level } from '../domain/walk';

export interface ClanMember {
  readonly characterId: string;
  /** O id do rank na lista do clã (spec 022); 0 é o Fundador. */
  readonly rankId: number;
  readonly joinedAt: number;
}

/** O clã travado para uma mudança: os membros e quantos convites pendentes ele tem. */
export interface LockedClan {
  readonly id: string;
  readonly name: string;
  readonly tag: string;
  readonly ranks: ClanRanks;
  readonly members: readonly ClanMember[];
  readonly pendingInvites: number;
  /** Aceita candidaturas (spec 022 I2). */
  readonly recruiting: boolean;
  /** Tesouraria e dívida de manutenção (spec 022 I4). */
  readonly treasury: number;
  readonly arrears: number;
  readonly lastUpkeepWeek: number;
}

/** Os textos do clã; o que vier `undefined` fica como está. */
export interface ClanTexts {
  readonly description?: string;
  readonly motd?: string;
  /** Só os membros leem (spec 022 I2; Manifesto II 1.6). */
  readonly internalText?: string;
}

export interface ClanApplication {
  readonly clanId: string;
  readonly characterId: string;
  readonly message: string;
  readonly at: number;
}

/** Circular do clã (spec 022 I3): mensagem enviada a todos os membros. */
export interface ClanCircular {
  readonly id: number;
  readonly authorId: string | null;
  readonly authorName: string;
  readonly body: string;
  readonly at: number;
}

/** Lançamento do extrato da tesouraria do clã (spec 022 I4). */
export interface ClanTreasuryEntry {
  readonly id: number;
  readonly kind: 'DEPOSIT' | 'WITHDRAW' | 'UPKEEP' | 'WAR' | 'LAND_TAX' | 'LAND_CLAIM';
  readonly delta: number;
  readonly characterId: string | null;
  readonly characterName: string;
  readonly at: number;
}

/** Relação diplomática vista por um dos clãs (spec 022 I5). */
export interface ClanRelationView {
  readonly clanId: string;
  readonly name: string;
  readonly tag: string;
  readonly kind: RelationKind;
  readonly status: RelationStatus;
  readonly proposedByMe: boolean;
  readonly updatedAt: number;
}

/** Personagem visível no viewport, com tag de clã e relação com o clã de quem olha (spec 022 FR-006). */
export interface VisibleCharacter {
  readonly characterId: string;
  readonly name: string;
  readonly position: Axial;
  readonly clanTag: string | null;
  readonly relation: MapRelation;
}

/** Entrada do ranking de personagens (spec 022 I6). */
export interface CharacterRankingEntry {
  readonly rank: number;
  readonly characterId: string;
  readonly name: string;
  readonly clanTag: string | null;
  readonly points: number;
}

/** Entrada do ranking de clãs (spec 022 I6). */
export interface ClanRankingEntry {
  readonly rank: number;
  readonly clanId: string;
  readonly name: string;
  readonly tag: string;
  readonly memberCount: number;
  readonly points: number;
}

export interface NewClan extends ClanIdentity {
  readonly id: string;
  readonly founderId: string;
  readonly createdAt: number;
  readonly ranks: ClanRanks;
  readonly lastUpkeepWeek?: number;
}

export interface ClanStore {
  /** O clã e o rank do personagem, com trava na linha dele; null sem clã. */
  membershipOf(characterId: string): Promise<{ clanId: string; rankId: number } | null>;
  /** O clã com trava, os membros e os convites pendentes; null se não existe. */
  lockClan(clanId: string): Promise<LockedClan | null>;
  /** Grava o clã; a unicidade de nome (chave, esqueleto) e tag é conferida aqui, até na corrida. */
  insertClan(clan: NewClan): Promise<'OK' | 'NAME_TAKEN' | 'TAG_TAKEN'>;
  /** Apaga o clã, com os membros e os convites. */
  deleteClan(clanId: string): Promise<void>;
  /** Põe o membro no clã com o rank, ou muda o rank de quem já está. */
  putMember(clanId: string, member: ClanMember): Promise<void>;
  removeMember(characterId: string): Promise<void>;
  /** Grava a lista de ranks; os membros dos ranks `removed` passam ao rank padrão (spec 022). */
  setRanks(clanId: string, ranks: ClanRanks, removed: readonly number[]): Promise<void>;
  setClanTexts(clanId: string, texts: ClanTexts): Promise<void>;
  setRecruiting(clanId: string, open: boolean): Promise<void>;
  /** O personagem com este nome (pela chave de unicidade); null se não há. */
  characterIdByNameKey(nameKey: string): Promise<string | null>;
  putInvite(invite: { clanId: string; characterId: string; invitedBy: string; at: number }): Promise<'OK' | 'ALREADY_INVITED'>;
  /** Tira o convite; diz se existia. */
  takeInvite(clanId: string, characterId: string): Promise<boolean>;
  /** Tira todos os convites recebidos pelo personagem (ao entrar num clã). */
  dropInvitesOf(characterId: string): Promise<void>;
  /** Uma candidatura pendente por personagem, em qualquer clã. */
  putApplication(application: ClanApplication): Promise<'OK' | 'ALREADY_APPLIED'>;
  /** Tira a candidatura do personagem a este clã; diz se existia. */
  takeApplication(clanId: string, characterId: string): Promise<boolean>;
  /** Tira a candidatura do personagem, onde estiver; devolve o clã dela, ou null se não havia. */
  dropApplicationOf(characterId: string): Promise<string | null>;
  /** Grava uma circular e mantém só as CIRCULAR_LIMIT mais novas do clã (spec 022 I3). */
  addCircular(circular: { clanId: string; authorId: string; body: string; at: number }): Promise<number>;
  /** Atualiza tesouraria, dívida e semana de manutenção, e grava lançamentos no extrato do clã (spec 022 I4). */
  updateTreasury(
    clanId: string,
    next: { treasury: number; arrears: number; lastUpkeepWeek?: number },
    entries: readonly { kind: ClanTreasuryEntry['kind']; delta: number; characterId: string | null; at: number }[],
  ): Promise<void>;
  /** Ids de clãs cuja última semana cobrada é menor que `week` (para o processo periódico de manutenção). */
  listClansDueUpkeep(week: number, limit: number): Promise<string[]>;
  /** Diplomacia entre dois clãs (par ordenado clanA < clanB, spec 022 I5). */
  getRelation(clanA: string, clanB: string): Promise<{ kind: RelationKind; status: RelationStatus; proposedBy: string } | null>;
  countActiveAllies(clanId: string): Promise<number>;
  putRelation(rel: { clanA: string; clanB: string; kind: RelationKind; status: RelationStatus; proposedBy: string; at: number }): Promise<void>;
  deleteRelation(clanA: string, clanB: string): Promise<boolean>;
  /** Recalcula as tabelas de ranking de personagens e clãs (spec 022 I6, FR-004). */
  recalculateRankings(now: number): Promise<{ characters: number; clans: number }>;
}

export interface ClanMemberView extends ClanMember {
  readonly name: string;
  readonly isOnline: boolean;
  readonly busy: boolean;
}

export interface ClanView {
  readonly id: string;
  readonly name: string;
  readonly tag: string;
  readonly description: string;
  readonly motd: string;
  readonly createdAt: number;
  /** A hierarquia, do topo para baixo, e o rank de quem entra. */
  readonly ranks: readonly ClanRankDef[];
  readonly defaultRank: number;
  /** Ordenados pela posição do rank e pelo nome. */
  readonly members: readonly ClanMemberView[];
  /** Convites pendentes do clã (só líderes e oficiais os veem na tela). */
  readonly invites: readonly { readonly characterId: string; readonly name: string }[];
  readonly recruiting: boolean;
  readonly internalText: string;
  /** Candidaturas pendentes, das mais antigas para as mais novas. */
  readonly applications: readonly { readonly characterId: string; readonly name: string; readonly message: string; readonly at: number }[];
  /** Circulares do clã, das mais novas para as mais antigas (até 50, spec 022 I3). */
  readonly circulars: readonly ClanCircular[];
  /** Tesouraria, dívida em atraso e extrato recente (spec 022 I4). */
  readonly treasury: number;
  readonly arrears: number;
  readonly treasuryLog: readonly ClanTreasuryEntry[];
  /** Relações diplomáticas (ativas e pendentes, spec 022 I5). */
  readonly relations: readonly ClanRelationView[];
}

/** A página pública do clã (spec 022 I2): o que qualquer um vê. */
export interface ClanPublic {
  readonly id: string;
  readonly name: string;
  readonly tag: string;
  readonly description: string;
  readonly recruiting: boolean;
  readonly memberCount: number;
  /** O nome do Fundador (o Líder). */
  readonly leader: string;
  readonly createdAt: number;
}

export const CLAN_PAGE_SIZE = 20;

/** O que a tela de Clã mostra: o clã do personagem, ou os convites que ele recebeu. */
export interface ClanScreen {
  readonly clan: ClanView | null;
  readonly rankId: number | null;
  readonly invitations: readonly { readonly clanId: string; readonly name: string; readonly tag: string }[];
  /** Sem clã: a candidatura pendente, se há. */
  readonly application: { readonly clanId: string; readonly name: string; readonly tag: string; readonly message: string } | null;
}

export interface ClanQueries {
  clanScreen(characterId: string): Promise<ClanScreen>;
  /** A página pública; null se o clã não existe. */
  publicClan(clanId: string): Promise<ClanPublic | null>;
  /**
   * Os clãs, os que recrutam primeiro, depois por membros e nome; página de CLAN_PAGE_SIZE (a partir de 0). O ranking
   * por pontos vem no I6.
   */
  listClans(page: number): Promise<{ readonly clans: readonly ClanPublic[]; readonly total: number }>;
  /** Outros personagens visíveis no raio (mesmo nível), com tag de clã e relação diplomática (spec 022 FR-006). */
  charactersInRadius(viewerCharacterId: string, center: Axial, radius: number, level?: Level): Promise<VisibleCharacter[]>;
  /** Rankings paginados (spec 022 I6, FR-005). */
  characterRankings(page: number): Promise<{ readonly entries: readonly CharacterRankingEntry[]; readonly total: number }>;
  clanRankings(page: number): Promise<{ readonly entries: readonly ClanRankingEntry[]; readonly total: number }>;
}
