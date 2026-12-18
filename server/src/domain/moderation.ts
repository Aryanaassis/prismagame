/**
 * O Cetro da Justiça (Manifesto V 1.3; spec 083; DEC-168): as sanções do Guardião sobre um personagem e as denúncias
 * dos jogadores. Regras puras; quem aplica e grava é a aplicação.
 */
export type SanctionKind = 'MUTE' | 'FREEZE' | 'JAIL';

export const MODERATION = {
  minMinutes: 1,
  maxMinutes: 30 * 24 * 60,
  reasonMax: 200,
  reportReasonMax: 200,
  /** Uma denúncia por alvo a cada 24 h, por quem denuncia. */
  reportEveryMs: 24 * 3_600_000,
  /** Lançamento do livro-razão que vira alerta (Manifesto V 1.1: transação de alto valor). */
  bigLedgerDelta: 10_000,
  /** Recusas de validação por IP, em 10 minutos, que viram alerta. */
  failuresPerIp: 30,
  failuresWindowMs: 10 * 60_000,
} as const;

/** Até quando cada sanção vale (epoch ms); ausente, não há. */
export interface Sanctions {
  readonly mutedUntil?: number;
  readonly frozenUntil?: number;
  readonly jailedUntil?: number;
}

export const untilField = { MUTE: 'mutedUntil', FREEZE: 'frozenUntil', JAIL: 'jailedUntil' } as const satisfies Record<SanctionKind, keyof Sanctions>;

const live = (until: number | undefined, now: number) => until !== undefined && until > now;

export const isMuted = (s: Sanctions | undefined, now: number): boolean => live(s?.mutedUntil, now);
/** Congelado ou preso: não age. */
export const isHeld = (s: Sanctions | undefined, now: number): boolean => live(s?.frozenUntil, now) || live(s?.jailedUntil, now);
export const isJailed = (s: Sanctions | undefined, now: number): boolean => live(s?.jailedUntil, now);

/** O prazo em minutos é válido? */
export const validMinutes = (m: number): boolean => Number.isInteger(m) && m >= MODERATION.minMinutes && m <= MODERATION.maxMinutes;

/** O motivo é obrigatório: o Livro dos Atos registra por que se puniu. */
export const validReason = (text: string, max: number = MODERATION.reasonMax): boolean => text.trim().length >= 3 && text.length <= max;

/** A confirmação dupla: o nome digitado bate com o do personagem (sem diferença de caixa nem de espaços nas pontas). */
export const confirms = (typed: string, name: string): boolean => typed.trim().toLocaleLowerCase('pt-BR') === name.trim().toLocaleLowerCase('pt-BR');
