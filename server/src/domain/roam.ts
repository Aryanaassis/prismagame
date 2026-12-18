/**
 * Coleta itinerante (spec 079; DEC-164): ao esvaziar o objeto, o personagem segue para o mais perto do mesmo recurso.
 * O preço é o vigor de cada mudança (estudo 37 §3); só objetos da natureza, nunca uma obra de jogador.
 */
import { type Axial, hexDistance } from './hex';
import type { ObjectBook } from './object-life';
import { type VitalSnapshot, staminaAt } from './vitals';

export const ROAM = {
  /** Vigor de cada mudança de objeto. */
  hopStamina: 25,
  /** Até onde se procura o próximo, em hexágonos (metros). */
  radius: 8,
  /** Quantos alvos se tentam antes de desistir (cercados, água no caminho). */
  tries: 4,
} as const;

/** Paga a mudança: o vigor que sobra, ou null se não há o bastante. */
export function payHop(s: VitalSnapshot, now: number, fedUntil = 0): VitalSnapshot | null {
  const have = staminaAt(s, now, fedUntil);
  return have < ROAM.hopStamina ? null : { current: have - ROAM.hopStamina, max: s.max, updatedAt: now };
}

/** Os hexágonos próximos com um objeto da natureza que dá o recurso, do mais perto ao mais longe. */
export function roamTargets(
  tiles: readonly { readonly q: number; readonly r: number; readonly object: string | null }[],
  find: { readonly from: Axial; readonly resourceId: string; readonly skip: Axial; readonly objects: ObjectBook; readonly made: ReadonlySet<string> },
): Axial[] {
  const { from, resourceId, skip, objects, made } = find;
  return tiles
    .filter((t) => t.object !== null && !made.has(t.object) && (objects.get(t.object)?.stock[resourceId] ?? 0) > 0 && !(t.q === skip.q && t.r === skip.r))
    .map((t) => ({ q: t.q, r: t.r }))
    .filter((t) => hexDistance(t, from) <= ROAM.radius)
    .sort((a, b) => hexDistance(a, from) - hexDistance(b, from) || a.q - b.q || a.r - b.r);
}
