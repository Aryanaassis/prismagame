/**
 * Valor da terra para o imposto semanal (spec 065; Manifesto IV 3.2): `ValorRecursos` é a soma do valor base do que há
 * no hexágono; `ValorMelhorias`, a soma do custo de construção do que se ergueu nele. Árvore, pedra e veio são recurso,
 * nunca melhoria; parede, piso e portão contam pelas faces que existem.
 */
import type { StructureContent } from './build';
import type { TileState } from './gather';
import { popcount6 } from './modular-build';
import type { EconomyRules } from './trade';
import { WAR } from './war';

export interface LandAppraiser {
  resources(tile: TileState): number;
  improvements(tile: TileState, hasTower: boolean): number;
}

/** Valor base de cada item: o do conteúdo, o da commodity ou o que um mercador paga ou cobra; sem nenhum, 0. */
export function baseValues(economy: EconomyRules | undefined): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  for (const m of economy?.merchants ?? []) for (const o of m.sells) out.set(o.itemId, Math.min(o.price, out.get(o.itemId) ?? Infinity));
  for (const m of economy?.merchants ?? []) for (const o of m.buys) out.set(o.itemId, o.price);
  for (const c of economy?.commodities ?? []) out.set(c.id, c.basePrice);
  for (const [id, value] of Object.entries(economy?.baseValues ?? {})) out.set(id, value);
  return out;
}

export interface AppraisalContent {
  readonly economy?: EconomyRules;
  readonly resources: readonly { readonly id: string; readonly itemId: string }[];
  readonly structures?: readonly StructureContent[];
}

export function landAppraiser(content: AppraisalContent): LandAppraiser {
  const values = baseValues(content.economy);
  const itemOf = new Map(content.resources.map((r) => [r.id, r.itemId]));
  const costOf = new Map<string, number>();
  for (const s of content.structures ?? []) {
    const cost = Object.entries(s.inputs).reduce((sum, [id, n]) => sum + n * (values.get(id) ?? 0), 0);
    costOf.set('floor' in s.places ? s.places.floor : s.places.object, cost);
  }
  const layer = (type: string | null | undefined, mask: number | undefined) => ((costOf.get(type ?? '') ?? 0) * popcount6(mask ?? 0)) / 6;
  return {
    // o estoque de uma obra é o material que volta ao desmontar: já está no custo dela
    resources: (tile) => (costOf.has(tile.object ?? '') ? 0 : Object.entries(tile.resources).reduce((sum, [id, n]) => sum + n * (values.get(itemOf.get(id) ?? id) ?? 0), 0)),
    improvements: (tile, hasTower) =>
      (costOf.get(tile.object ?? '') ?? 0) + layer(tile.floorType, tile.floorMask) + layer(tile.wallType, tile.wallMask) + layer(tile.gateType, tile.gateMask) + (hasTower ? WAR.towerBuildCost : 0),
  };
}
