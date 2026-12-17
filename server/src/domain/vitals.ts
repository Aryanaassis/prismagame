/**
 * Vigor e mana (spec 073; Manifesto II 1.2 e III 2.1; DEC-158). Como a vida, são um retrato gravado que se refaz com a
 * hora, sem processo por ponto (DEC-80). Nenhum dos dois é castigo: sem vigor, anda-se como sempre; sem mana, a magia
 * custa o que sempre custou. Números provisórios.
 */
import { MIN_STEP_MS } from './transport';

export interface VitalSnapshot {
  readonly current: number;
  readonly max: number;
  /** Epoch ms da última gravação. */
  readonly updatedAt: number;
}

export interface Vitals {
  readonly stamina: VitalSnapshot;
  readonly mana: VitalSnapshot;
}

export const VITALS = {
  max: 100,
  /** Vigor: 100 em 5 minutos, ou na metade do tempo para quem está bem alimentado. */
  staminaMsPerPoint: 3_000,
  fedRegen: 2,
  /** Correr: cada hexágono custa 1 de vigor e leva 60% do tempo. */
  runCost: 1,
  runFactor: 0.6,
  /** Mana: 100 em cerca de 17 minutos. */
  manaMsPerPoint: 10_000,
  /** A mana paga até metade do preço em vida; a outra metade é sempre do corpo (Lei do Preço Vital, DEC-110). */
  manaShare: 0.5,
} as const;

const full = (): VitalSnapshot => ({ current: VITALS.max, max: VITALS.max, updatedAt: 0 });

/** Quem nunca gastou está cheio. */
export const vitalsOf = (who: { readonly vitals?: Vitals }): Vitals => who.vitals ?? { stamina: full(), mana: full() };

/** Tempo de descanso desde a gravação; bem alimentado, cada instante vale por dois. */
function restMs(at: number, now: number, fedUntil: number): number {
  const fed = Math.max(0, Math.min(now, fedUntil) - at);
  return Math.max(0, now - at) + fed * (VITALS.fedRegen - 1);
}

const regained = (s: VitalSnapshot, ms: number, msPerPoint: number): number => Math.min(s.max, s.current + Math.floor(ms / msPerPoint));

export const staminaAt = (s: VitalSnapshot, now: number, fedUntil = 0): number => regained(s, restMs(s.updatedAt, now, fedUntil), VITALS.staminaMsPerPoint);

export const manaAt = (s: VitalSnapshot, now: number): number => regained(s, Math.max(0, now - s.updatedAt), VITALS.manaMsPerPoint);

/** Quando o vigor enche; null se já está cheio. */
export function staminaFullAt(s: VitalSnapshot, now: number, fedUntil = 0): number | null {
  if (staminaAt(s, now, fedUntil) >= s.max) return null;
  const need = (s.max - s.current) * VITALS.staminaMsPerPoint;
  const fed = Math.max(0, fedUntil - s.updatedAt);
  return need <= fed * VITALS.fedRegen ? s.updatedAt + Math.ceil(need / VITALS.fedRegen) : s.updatedAt + need - fed * (VITALS.fedRegen - 1);
}

export const manaFullAt = (s: VitalSnapshot, now: number): number | null => (manaAt(s, now) >= s.max ? null : s.updatedAt + (s.max - s.current) * VITALS.manaMsPerPoint);

/** Um passo correndo: o vigor que sobra, ou null se não dá mais. */
export function payRun(s: VitalSnapshot, now: number, fedUntil = 0): VitalSnapshot | null {
  const have = staminaAt(s, now, fedUntil);
  return have < VITALS.runCost ? null : { current: have - VITALS.runCost, max: s.max, updatedAt: now };
}

export const runStepMs = (stepMs: number): number => Math.max(MIN_STEP_MS, Math.round(stepMs * VITALS.runFactor));

/** Quanto do preço em vida a mana paga: até metade, até onde houver. */
export const manaFor = (healthPrice: number, mana: number): number => Math.min(Math.floor(healthPrice * VITALS.manaShare), mana);
