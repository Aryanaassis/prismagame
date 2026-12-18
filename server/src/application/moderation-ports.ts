/** Porta da moderação (spec 083): sanções, denúncias e as leituras do Painel do Guardião, na transação do admin. */
import type { Axial } from '../domain/hex';
import type { SanctionKind, Sanctions } from '../domain/moderation';

export interface Place extends Axial {
  readonly level: number;
}

export interface SanctionRow extends Sanctions {
  readonly characterId: string;
}

export interface ReportRecord {
  readonly id: number;
  readonly reporterId: string;
  readonly reporterName: string;
  readonly targetId: string;
  readonly targetName: string;
  readonly reason: string;
  readonly createdAt: number;
}

export interface CharacterBrief {
  readonly id: string;
  readonly name: string;
  readonly playerId: string;
  readonly level: number;
  readonly position: Axial;
  readonly coins: number;
  readonly online: boolean;
}

/** As leituras do banco para o painel (valem para o cluster inteiro). */
export interface WorldMetrics {
  readonly charactersOnline: number;
  readonly registrations24h: number;
  readonly activeCharacters24h: number;
  readonly moneySupply: number;
  readonly trades24h: { readonly count: number; readonly volume: number };
  /** Por motivo do livro-razão: o que entrou (fontes) e o que saiu (sumidouros) em 24 h. */
  readonly flows24h: readonly { readonly reason: string; readonly in: number; readonly out: number }[];
  readonly bigEntries24h: readonly { readonly characterName: string; readonly delta: number; readonly reason: string; readonly at: number }[];
  /** Personagens cujas moedas não batem com a soma dos lançamentos. */
  readonly unledgered: readonly { readonly characterName: string; readonly coins: number; readonly ledger: number }[];
  readonly openReports: number;
}

export interface ModerationStore {
  /** As sanções em vigor agora (para o mapa de cada processo). */
  activeSanctions(now: number): Promise<SanctionRow[]>;
  sanctionsOf(characterId: string): Promise<Sanctions>;
  /** Grava (ou tira, com null) uma sanção. */
  setSanction(characterId: string, kind: SanctionKind, until: number | null): Promise<void>;
  /** De onde o preso saiu, para voltar ao fim da pena. */
  setJailFrom(characterId: string, from: Place | null): Promise<void>;
  jailFrom(characterId: string): Promise<Place | null>;
  /** Presos com a pena vencida e o lugar de volta. */
  dueReleases(now: number, limit: number): Promise<{ characterId: string; from: Place | null }[]>;
  findCharacters(namePrefix: string, limit: number): Promise<CharacterBrief[]>;
  character(characterId: string): Promise<CharacterBrief | null>;
  addReport(report: { reporterId: string; targetId: string; reason: string; at: number }): Promise<void>;
  /** A última denúncia deste para aquele (epoch ms), para o limite de uma por dia. */
  lastReport(reporterId: string, targetId: string): Promise<number | null>;
  openReports(limit: number): Promise<ReportRecord[]>;
  closeReport(reportId: number, by: string, at: number): Promise<boolean>;
  metrics(now: number, bigDelta: number): Promise<WorldMetrics>;
  /** Os últimos eventos do personagem (mais recentes primeiro). */
  recentEvents(characterId: string, limit: number): Promise<{ type: string; at: number; payload: Record<string, unknown> }[]>;
}
