/**
 * Construção modular por sub-hexágono (spec 045 FR-001; DEC-80, DEC-108).
 * Um hexágono flat-top possui 6 setores triangulares (piso) e 6 faces/arestas (parede).
 * Cada camada é uma máscara de 6 bits (0..63), permitindo todas as 63 combinações possíveis em 1 byte.
 */
import type { Axial } from './hex';

/** Todos os 6 setores ou 6 faces ativos (`0b111111`). */
export const FULL_MASK = 63;

/**
 * Direções axiais correspondentes às 6 arestas/setores do hexágono flat-top (sentido horário a partir de v0→v1):
 * 0: SE (0°–60°), 1: S (60°–120°), 2: SW (120°–180°), 3: NW (180°–240°), 4: N (240°–300°), 5: NE (300°–360°).
 */
export const EDGE_DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
];

export const SHAPE_PRESETS = {
  FULL: 0b111111,     // 6/6 inteiro
  HALF: 0b000111,     // 3/6 metade
  SINGLE: 0b000001,   // 1/6 uma face ou setor
  CORNER: 0b000011,   // 2/6 canto adjacente
  CORRIDOR: 0b001001, // 2/6 duas faces paralelas
  TRI: 0b010101,      // 3/6 alternado
} as const;

export function isValidMask(mask: number): boolean {
  return Number.isInteger(mask) && mask >= 1 && mask <= FULL_MASK;
}

/** Conta quantos bits (setores ou faces) estão ativos numa máscara de 6 bits. */
export function popcount6(mask: number): number {
  let m = mask & FULL_MASK;
  let c = 0;
  while (m > 0) {
    c += m & 1;
    m >>= 1;
  }
  return c;
}

/** Gira a máscara de 6 bits `steps` posições no sentido horário (1 passo = 60°). */
export function rotateMask(mask: number, steps = 1): number {
  const s = ((steps % 6) + 6) % 6;
  const m = mask & FULL_MASK;
  return ((m << s) | (m >> (6 - s))) & FULL_MASK;
}

/** Bits novos que `requested` acrescenta sobre `current` (construção aditiva). */
export function addedBits(current: number, requested: number): number {
  return (requested & FULL_MASK) & ~(current & FULL_MASK);
}

/** Índice da aresta oposta (0↔3, 1↔4, 2↔5). */
export function oppositeEdge(edge: number): number {
  return (edge + 3) % 6;
}

/** Devolve o índice da aresta (0..5) que liga `from` ao vizinho adjacente `to`, ou -1 se não adjacentes. */
export function edgeBetween(from: Axial, to: Axial): number {
  const dq = to.q - from.q;
  const dr = to.r - from.r;
  for (let i = 0; i < EDGE_DIRECTIONS.length; i++) {
    const d = EDGE_DIRECTIONS[i]!;
    if (d.q === dq && d.r === dr) return i;
  }
  return -1;
}

/**
 * Colisão direcional por face (FR-003): o passo de `from` para `to` é bloqueado se houver parede
 * na face de saída de `from` OU na face oposta de entrada em `to`.
 */
export function isEdgeBlocked(fromWallMask: number, toWallMask: number, from: Axial, to: Axial): boolean {
  const edge = edgeBetween(from, to);
  if (edge < 0) return false;
  const exitBit = 1 << edge;
  const entryBit = 1 << oppositeEdge(edge);
  return ((fromWallMask & exitBit) !== 0) || ((toWallMask & entryBit) !== 0);
}

/** Escala materiais de uma construção completa proporcionalmente aos `bits` novos (mínimo 1 por insumo). */
export function scaleBuildInputs(baseInputs: Readonly<Record<string, number>>, bits: number): Record<string, number> {
  const count = Math.max(1, Math.min(6, bits));
  const out: Record<string, number> = {};
  for (const [id, qty] of Object.entries(baseInputs)) {
    out[id] = Math.max(1, Math.ceil((qty * count) / 6));
  }
  return out;
}

/** Escala o tempo base proporcionalmente aos `bits` novos (mínimo 1000 ms). */
export function scaleBuildTime(baseTimeMs: number, bits: number): number {
  const count = Math.max(1, Math.min(6, bits));
  return Math.max(1000, Math.round((baseTimeMs * count) / 6));
}

/** Custo efetivo de movimento de um hexágono com piso parcial (`0..6` setores). */
export function effectiveFloorCost(baseTerrainCost: number, floorCost: number, floorMask: number): number {
  const f = popcount6(floorMask) / 6;
  if (f <= 0) return baseTerrainCost;
  if (f >= 1) return floorCost;
  return baseTerrainCost * (1 - f) + floorCost * f;
}
