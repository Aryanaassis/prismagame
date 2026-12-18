/**
 * O caminho de quem anda ou navega (specs 009, 019, 045, 052 e 070): o que cada hexágono custa, o grafo sobre a área
 * lida e o caminho mais rápido lendo só a vizinhança que ele precisa.
 */
import { type GateKeys, type MoverKey, closedEdges } from '../domain/gate';
import type { MovementRule, ObjectRule } from '../domain/game-content';
import { type Axial, hexDistance, sameHex } from '../domain/hex';
import { effectiveFloorCost, isEdgeBlocked } from '../domain/modular-build';
import type { Chart } from '../domain/course';
import type { TileOwner } from '../domain/territory';
import type { TransportSpec } from '../domain/transport';
import type { VesselBook } from '../domain/vessel';
import { type Level, type Place, WALK_RADIUS, type WalkGraph, type WalkStep, findPath, placeKey } from '../domain/walk';
import { ownerKeysOf } from './keys';
import type { AreaTile, GameStore } from './ports';
import { NO_SEA, type Sea } from './sailing';

/** As regras de quem anda: tempos do conteúdo e o que cada bioma e objeto permitem. */
export interface WalkRules {
  readonly moveTimeMs: number;
  /** Descer ou subir por uma entrada de caverna (spec 009 Q5). */
  readonly climbTimeMs: number;
  /** Regras de movimento por bioma do conteúdo: embarcação (spec 002) e custo (spec 003). */
  readonly biomes: ReadonlyMap<string, MovementRule>;
  /** O que cada objeto impede ou liga (spec 008 FR-008; spec 009 FR-009); objeto fora do conteúdo não faz nada. */
  readonly objects: ReadonlyMap<string, ObjectRule>;
  /** Montarias e veículos (spec 027): reduzem tempo do passo sem teleporte. */
  readonly transports?: ReadonlyMap<string, TransportSpec>;
  /** Embarcações (spec 070); sem elas, a água não se atravessa. */
  readonly vessels?: VesselBook;
  /** Mapa das viagens longas (spec 071); sem ele, o alcance é o de um caminho só. */
  readonly chart?: Chart;
}

/** Quem anda, lido só se o caminho precisar: as chaves do portão (clã) e o barco. */
export interface Walker {
  moverOf?(): Promise<MoverKey>;
  seaOf?(): Promise<Sea>;
}

type EnterTile = { readonly terrain?: string; readonly object?: string | null; readonly floorType?: string | null; readonly floorMask?: number; readonly wallMask?: number; readonly q?: number; readonly r?: number };
type FromTile = { readonly terrain?: string; readonly object?: string | null; readonly wallMask?: number; readonly q: number; readonly r: number };

export const isWater = (rules: Pick<WalkRules, 'biomes'>, tile: { readonly terrain?: string } | null | undefined): boolean => rules.biomes.get(tile?.terrain ?? '')?.requiresVessel ?? false;

/** Há um barco atracado no hexágono? Cardume e recife não fecham o mar (spec 072). */
export const isVessel = (rules: Pick<WalkRules, 'vessels'>, tile: { readonly object?: string | null }): boolean => (tile.object ? rules.vessels?.kinds.has(tile.object) ?? false : false);

/** Entrar na água: do mar, a bordo e sem outro barco no lugar; da terra, só no próprio barco (spec 070 FR-003). */
function enterWaterMs(rules: Pick<WalkRules, 'moveTimeMs' | 'biomes' | 'vessels'>, tile: EnterTile, from: FromTile | null | undefined, sea: Sea): number | null {
  if (isWater(rules, from)) return sea.stepMs === null || isVessel(rules, tile) ? null : Math.round(sea.stepMs * (rules.biomes.get(tile.terrain ?? '')?.moveCost ?? 1));
  return from && sea.boardAt && tile.q === sea.boardAt.q && tile.r === sea.boardAt.r ? rules.moveTimeMs : null;
}

/** Não se pisa em terra vindo da água se o lugar em que o barco ficaria já está tomado (outro barco, cardume ou recife). */
const cannotLand = (rules: Pick<WalkRules, 'biomes'>, from: FromTile | null | undefined): boolean => isWater(rules, from) && Boolean(from?.object);

/** Passável e quanto custa entrar: água sem barco, objeto sólido e paredes na face bloqueiam (FR-002; spec 045). */
export function enterMs(rules: Pick<WalkRules, 'moveTimeMs' | 'biomes' | 'objects' | 'vessels'>, tile: EnterTile | null | undefined, fromTile?: FromTile | null, sea: Sea = NO_SEA): number | null {
  if (!tile) return null;
  const biome = rules.biomes.get(tile.terrain ?? '');
  if (biome?.requiresVessel) return enterWaterMs(rules, tile, fromTile, sea);
  if (cannotLand(rules, fromTile)) return null;
  if (tile.object && rules.objects.get(tile.object)?.blocks) return null;
  if (fromTile && tile.q !== undefined && tile.r !== undefined && isEdgeBlocked(fromTile.wallMask ?? 0, tile.wallMask ?? 0, fromTile, { q: tile.q, r: tile.r })) {
    return null;
  }
  return Math.round(rules.moveTimeMs * landCost(rules, tile, biome?.moveCost ?? 1));
}

function landCost(rules: Pick<WalkRules, 'biomes'>, tile: EnterTile, baseCost: number): number {
  if (!tile.floorType || !tile.floorMask) return baseCost;
  return effectiveFloorCost(baseCost, rules.biomes.get(tile.floorType)?.moveCost ?? baseCost, tile.floorMask);
}

/** O grafo do caminho sobre os hexágonos lidos (FR-002; spec 045); o portão fecha para quem não tem a chave (spec 052). */
export function walkGraph(rules: WalkRules, area: readonly AreaTile[], mover?: MoverKey, sea: Sea = NO_SEA): WalkGraph {
  const tiles = new Map(area.map((t) => [placeKey(t), t.gateMask ? { ...t, wallMask: closedEdges(t, mover) } : t]));
  return {
    enterMs: (p, from) => enterMs(rules, tiles.get(placeKey(p)), from ? tiles.get(placeKey(from)) : undefined, sea),
    afloat: (p, from) => isWater(rules, tiles.get(placeKey(p))) && isWater(rules, tiles.get(placeKey(from))),
    linksLevels: (p) => {
      const object = tiles.get(placeKey(p))?.object;
      return object ? rules.objects.get(object)?.linksLevels ?? false : false;
    },
    climbTimeMs: rules.climbTimeMs,
    minStepMs: cheapestStepMs(rules, sea),
  };
}

/** O passo mais barato possível, em terra ou no mar: o piso que mantém o A* exato. */
function cheapestStepMs(rules: WalkRules, sea: Sea): number {
  let land = 1;
  let water = 1;
  for (const b of rules.biomes.values()) {
    if (b.requiresVessel) water = Math.min(water, b.moveCost);
    else land = Math.min(land, b.moveCost);
  }
  const onFoot = Math.round(rules.moveTimeMs * land);
  return sea.stepMs === null ? onFoot : Math.min(onFoot, Math.round(sea.stepMs * water));
}

/** Os níveis que o caminho pode usar: o da partida e o do destino (descer para subir de novo não encurta nada). */
function levelsOf(from: Place, to: Place): Level[] {
  return from.level === to.level ? [from.level] : [from.level, to.level];
}

/**
 * O grafo em volta de `from`. Quem anda só é consultado quando a área pede: o clã, se há portão (spec 052); o barco, se
 * o caminho parte da água (spec 070). O caminho comum não paga nenhuma das leituras (DEC-80).
 */
async function graphAround(store: Pick<GameStore, 'readArea'>, rules: WalkRules, from: Place, disc: { readonly radius: number; readonly levels: readonly Level[]; readonly boardAt?: Axial }, who: Walker = {}): Promise<WalkGraph> {
  const area = await store.readArea(from, disc.radius, disc.levels);
  const mover = who.moverOf && area.some((t) => t.gateMask) ? await who.moverOf() : undefined;
  const afloat = from.level === 0 && isWater(rules, area.find((t) => t.level === from.level && sameHex(t, from)));
  const sea = who.seaOf && (afloat || disc.boardAt) ? await who.seaOf() : NO_SEA;
  return walkGraph(rules, area, mover, disc.boardAt ? { ...sea, boardAt: disc.boardAt } : sea);
}

/** Folga além da distância no disco pequeno: cobre o contorno de um obstáculo comum sem ir ao raio inteiro. */
export const NEAR_MARGIN = 3;

/**
 * O caminho mais rápido lendo só a vizinhança que ele precisa (spec 019): primeiro o disco de raio distância + folga;
 * o raio inteiro (4.921 hexes por nível) só quando o disco não basta. Exato: todo caminho que sai do disco de raio R
 * dá ao menos R + 1 passos, cada um custando ao menos `minStepMs`; se o achado não custa mais que isso, é o ótimo.
 * Antes, todo passo a um vizinho lia e montava os 4.921 hexes dentro da transação.
 */
export async function shortestPath(store: Pick<GameStore, 'readArea'>, deps: WalkRules, from: Place, to: Place, who: Walker & { readonly boardAt?: Axial } = {}): Promise<WalkStep[] | null> {
  const sea = who.boardAt ? { boardAt: who.boardAt } : {};
  const disc = (radius: number) => graphAround(store, deps, from, { radius, levels: levelsOf(from, to), ...sea }, who);
  const near = hexDistance(from, to) + NEAR_MARGIN;
  if (near < WALK_RADIUS) {
    const graph = await disc(near);
    const path = findPath(graph, from, to, near);
    if (path && totalMs(path) <= (near + 1) * graph.minStepMs) return path;
  }
  return findPath(await disc(WALK_RADIUS), from, to);
}

/** As chaves do portão de um hexágono travado (spec 052 FR-001); sem portão, nada é lido. */
export async function gateKeysOfTile(store: Pick<GameStore, 'membershipOf'>, tile: { readonly gateMask?: number; readonly owner?: TileOwner }): Promise<GateKeys | undefined> {
  return tile.gateMask ? ownerKeysOf(store, tile.owner) : undefined;
}

/** As faces fechadas de um hexágono travado para quem anda; sem portão, só a parede, sem ler nada. */
export async function closedEdgesOfTile(store: Pick<GameStore, 'membershipOf'>, tile: { readonly wallMask?: number; readonly gateMask?: number; readonly owner?: TileOwner }, mover: () => Promise<MoverKey>): Promise<number> {
  if (!tile.gateMask) return tile.wallMask ?? 0;
  const gateKeys = await gateKeysOfTile(store, tile);
  return closedEdges({ wallMask: tile.wallMask ?? 0, gateMask: tile.gateMask, ...(gateKeys ? { gateKeys } : {}) }, await mover());
}

function totalMs(path: readonly WalkStep[]): number {
  let ms = 0;
  for (const step of path) ms += step.durationMs;
  return ms;
}
