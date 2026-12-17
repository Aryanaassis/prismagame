/**
 * Viagem longa (spec 071; DEC-156): um destino além dos 40 hexágonos é vencido em trechos, cada um com o tempo inteiro
 * dos seus passos (DEC-84). A rota (`domain/course`) dá os pontos de parada; ao fim de cada trecho, o servidor calcula o
 * próximo sobre o mundo de agora. Sem rota que aproxime, a viagem para ali. Nem o barco nem quem anda trocam de meio no
 * caminho: só o trecho final, já perto do destino, desembarca.
 */
import { planCourse } from '../domain/course';
import { type Axial, hexDistance, sameHex } from '../domain/hex';
import { travelStepMs } from '../domain/transport';
import { type Place, WALK_RADIUS, type WalkStep } from '../domain/walk';
import { moverKeyOf } from './keys';
import { transportInUse } from './carry';
import type { CharacterRecord, GameStore } from './ports';
import { type WalkRules, type Walker, shortestPath } from './route';
import { type Sea, seaFor } from './sailing';

/** Quem anda, com as leituras guardadas: cada uma acontece no máximo uma vez. */
export function walkerOf(store: GameStore, rules: WalkRules, characterId: string, way: { readonly from: Place; readonly to: Place }): Required<Walker> {
  let mover: ReturnType<typeof moverKeyOf> | undefined;
  let sea: Promise<Sea> | undefined;
  return {
    moverOf: () => (mover ??= moverKeyOf(store, characterId)),
    seaOf: () => (sea ??= seaFor(store, rules, characterId, way)),
  };
}

/** As regras com o passo de quem vai montado ou com carroça (spec 027); o barco não muda com elas. */
export async function pacedRules(store: GameStore, rules: WalkRules, character: Pick<CharacterRecord, 'id' | 'loadout'>): Promise<WalkRules> {
  if (!rules.transports || rules.transports.size === 0) return rules;
  const profile = transportInUse(await store.inventoryOf(character.id), character.loadout, rules.transports);
  return profile.speedFactor < 1 ? { ...rules, moveTimeMs: travelStepMs(rules.moveTimeMs, profile) } : rules;
}

export interface VoyageLeg {
  readonly path: readonly WalkStep[];
  /** Os pontos de parada que ficam para os próximos trechos. */
  readonly course: readonly Axial[];
}

/** O próximo trecho rumo a `goal`, seguindo a rota guardada ou, no fim dela, uma nova; null se nada aproxima. */
export async function nextLeg(store: GameStore, rules: WalkRules, trip: { readonly from: Place; readonly goal: Place; readonly course: readonly Axial[] }, who: Walker): Promise<VoyageLeg | null> {
  const { from, goal } = trip;
  if (hexDistance(from, goal) <= WALK_RADIUS) {
    const last = await shortestPath(store, rules, from, goal, who);
    if (last?.length) return { path: last, course: [] };
  }
  const kept = await follow(store, rules, trip, who);
  if (kept || !rules.chart) return kept;
  const here = rules.chart.biomes.get((await store.readArea(from, 0, [0]))[0]?.terrain ?? '');
  return follow(store, rules, { ...trip, course: planCourse(rules.chart, from, goal, here?.water ?? false) }, who);
}

/** O trecho até o primeiro ponto da rota que o mundo de agora deixa alcançar (uma parede nova pula um ponto). */
async function follow(store: GameStore, rules: WalkRules, { from, course }: { readonly from: Place; readonly course: readonly Axial[] }, who: Walker): Promise<VoyageLeg | null> {
  for (const [i, stop] of course.entries()) {
    if (hexDistance(from, stop) > WALK_RADIUS) return null;
    if (sameHex(from, stop)) continue;
    const path = await shortestPath(store, rules, from, { ...stop, level: from.level }, who);
    if (path) return { path, course: course.slice(i + 1) };
  }
  return null;
}
