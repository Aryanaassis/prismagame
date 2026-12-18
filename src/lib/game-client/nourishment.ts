/**
 * Alimentação no cliente (spec 069): o que cada comida faz vem do catálogo, e o fim do efeito vem do personagem. Como os
 * custos (DEC-132), ficam num lugar só, para todo tempo mostrado na tela ser o que o servidor cobra.
 */
import type { Catalog } from './protocol';
import { serverNow } from './server-clock';

export interface FoodValue {
  readonly heals: number;
  readonly fedMs: number;
}

let speed = 1;
let foods: Readonly<Record<string, FoodValue>> = {};
let fedUntil = 0;

export function setNourishment(catalog: Pick<Catalog, 'nourishment'> | null): void {
  speed = catalog?.nourishment?.speed ?? 1;
  foods = catalog?.nourishment?.foods ?? {};
}

export function setFedUntil(at: number | undefined): void {
  fedUntil = at ?? 0;
}

export const foodOf = (itemId: string): FoodValue | null => foods[itemId] ?? null;

/** Bem alimentado, o trabalho sai mais rápido: o mesmo arredondamento do servidor. */
export const laborMs = (durationMs: number, now = serverNow()): number => (fedUntil > now ? Math.round(durationMs / speed) : durationMs);

const HOUR = 3_600_000;

const span = (ms: number): string => (ms >= HOUR ? `${(ms / HOUR).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h` : `${Math.max(1, Math.round(ms / 60_000))} min`);

/** "+12 de vida · bem alimentado por 4 h" */
export function foodText(food: FoodValue): string {
  return [food.heals > 0 ? `+${food.heals} de vida` : '', food.fedMs > 0 ? `bem alimentado por ${span(food.fedMs)}` : ''].filter(Boolean).join(' · ');
}

/** "Bem alimentado por mais ~3 h: o trabalho sai 10% mais rápido"; null sem o efeito. */
export function fedText(until: number | undefined, now: number): string | null {
  if (!until || until <= now) return null;
  return `Bem alimentado por mais ~${span(until - now)}: o trabalho sai ${Math.round((speed - 1) * 100)}% mais rápido`;
}
