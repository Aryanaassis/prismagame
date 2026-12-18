/**
 * Portas de coordenação multi-core e multi-servidor (spec 038; DEC-101).
 * Permitem que N processos e M servidores compartilhem o mesmo mundo sem perder eventos nem duplicar laços.
 */
import type { OutboxEvent } from './ports';

export type ControlMessage =
  | { readonly type: 'SESSION_REVOKED'; readonly sessionId: string }
  | { readonly type: 'ACCOUNT_ERASED'; readonly playerId: string }
  /** O Guardião baniu ou desconectou o jogador (spec 083): o mesmo efeito da conta apagada nas sessões. */
  | { readonly type: 'PLAYER_ENDED'; readonly playerId: string }
  /** Uma sanção mudou (spec 083): cada processo relê o mapa das sanções. */
  | { readonly type: 'SANCTIONS_CHANGED' }
  | { readonly type: 'ROLE_CHANGED' }
  | { readonly type: 'CATALOG_CHANGED' };

export interface ClusterBus {
  publishEvent(event: OutboxEvent): Promise<void>;
  publishControl(message: ControlMessage): Promise<void>;
  onEvent(handler: (event: OutboxEvent) => Promise<void> | void): () => void;
  onControl(handler: (message: ControlMessage) => Promise<void> | void): () => void;
  close(): Promise<void>;
}

/** Lock distribuído não-bloqueante para laços periódicos únicos no mundo (outbox, reconciler, regrowth, rankings). */
export interface LeaderLock {
  tryRun(lockKey: number, work: () => Promise<void>): Promise<boolean>;
}

/** Chaves fixas dos locks consultivos (namespace numérico estável do Prismma). */
export const LEADER_LOCK = {
  RECONCILER: 700_001,
  OUTBOX_RELAY: 700_002,
  REGROWTH: 700_003,
  RANKINGS: 700_004,
} as const;
