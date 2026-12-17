/**
 * Alimentação (spec 069; Manifesto I Art. 2: "o minerador precisa do fazendeiro para se alimentar"). Comer cura na hora e
 * deixa o personagem bem alimentado: o trabalho rende mais rápido. Não há fome: quem não come trabalha como sempre.
 * Números provisórios (DEC-154).
 */
export interface FoodValue {
  /** Vida que devolve na hora. */
  readonly heals: number;
  /** Por quanto tempo deixa bem alimentado. */
  readonly fedMs: number;
}

export interface Meal {
  readonly fedUntil: number;
  readonly lastMealAt: number;
}

export const NOURISHMENT = {
  /** Bem alimentado, o trabalho sai 10% mais rápido. */
  speed: 1.1,
  /** Uma refeição por minuto: comida não é poção de batalha. */
  mealGapMs: 60_000,
  maxFedMs: 12 * 3_600_000,
} as const;

/** A duração do trabalho (coletar, criar, construir, prospectar, terraformar) de quem está ou não bem alimentado. */
export const laborMs = (durationMs: number, fedUntil: number | undefined, now: number): number => ((fedUntil ?? 0) > now ? Math.round(durationMs / NOURISHMENT.speed) : durationMs);

export type MealRejection = 'NOT_FOOD' | 'JUST_ATE' | 'NOT_HUNGRY';

export interface EaterState extends Partial<Meal> {
  /** Vida agora, já com a regeneração. */
  readonly health: number;
  readonly healthMax: number;
}

export type MealOutcome = { readonly ok: true; readonly health: number; readonly meal: Meal } | { readonly ok: false; readonly reason: MealRejection };

/** Uma refeição: a vida não passa do máximo e o tempo soma até o teto; se nada mudaria, recusa em vez de desperdiçar. */
export function haveMeal(food: FoodValue | undefined, eater: EaterState, now: number): MealOutcome {
  if (!food) return { ok: false, reason: 'NOT_FOOD' };
  const last = eater.lastMealAt ?? 0;
  if (last > 0 && now - last < NOURISHMENT.mealGapMs) return { ok: false, reason: 'JUST_ATE' };
  const fedBefore = Math.max(now, eater.fedUntil ?? 0);
  const health = Math.min(eater.healthMax, eater.health + food.heals);
  const fedUntil = Math.min(now + NOURISHMENT.maxFedMs, fedBefore + food.fedMs);
  if (health <= eater.health && fedUntil <= fedBefore) return { ok: false, reason: 'NOT_HUNGRY' };
  return { ok: true, health, meal: { fedUntil, lastMealAt: now } };
}

export function foodErrors(items: readonly { readonly id: string; readonly food?: FoodValue }[]): string[] {
  const valid = (n: number) => Number.isInteger(n) && n >= 0;
  return items.flatMap(({ id, food }) => (food && !(valid(food.heals) && valid(food.fedMs) && food.heals + food.fedMs > 0) ? [`item ${id}: comida inválida`] : []));
}
