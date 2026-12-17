/** Caso de uso: comer (spec 069 FR-001). Instantâneo, uma unidade por vez, e só parado: a caçada já levou a vida da hora. */
import { healthAt } from '../domain/combat';
import { type FoodValue, type MealRejection, haveMeal } from '../domain/nourishment';
import { staminaAt, vitalsOf } from '../domain/vitals';
import type { Quality } from '../domain/quality';
import type { Clock, UnitOfWork } from './ports';

export interface EatDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly foods: ReadonlyMap<string, FoodValue>;
}

export interface EatInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly itemId: string;
  readonly quality: Quality;
}

export type EatRejection = MealRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'BUSY' | 'MISSING_ITEMS';
export type EatResult = { readonly ok: true; readonly health: number; readonly fedUntil: number } | { readonly ok: false; readonly reason: EatRejection };

export async function eat(deps: EatDeps, input: EatInput): Promise<EatResult> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    if (ch.busyJobId !== null) return { ok: false, reason: 'BUSY' };
    const now = deps.clock.now();
    const meal = haveMeal(deps.foods.get(input.itemId), { health: healthAt(ch.health, now), healthMax: ch.health.max, ...(ch.meal ?? {}) }, now);
    if (!meal.ok) return meal;
    const stack = (await store.inventoryOf(ch.id)).find((s) => s.itemId === input.itemId && s.quality === input.quality);
    if (!stack) return { ok: false, reason: 'MISSING_ITEMS' };
    await store.changeInventory(ch.id, { remove: [{ ...stack, quantity: 1 }], add: [] });
    await store.setHealth(ch.id, meal.health, now);
    await store.setMeal(ch.id, meal.meal);
    // o vigor descansado até aqui conta no ritmo de antes; daqui em diante, no de quem comeu (spec 073)
    const { stamina } = vitalsOf(ch);
    await store.setVitals(ch.id, { stamina: { ...stamina, current: staminaAt(stamina, now, ch.meal?.fedUntil), updatedAt: now } });
    return { ok: true, health: meal.health, fedUntil: meal.meal.fedUntil };
  });
}
