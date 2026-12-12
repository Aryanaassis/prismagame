/** Testes do domínio de construção modular por sub-hexágono (spec 045 SC-001). */
import {
  addedBits,
  EDGE_DIRECTIONS,
  edgeBetween,
  effectiveFloorCost,
  FULL_MASK,
  isEdgeBlocked,
  isValidMask,
  oppositeEdge,
  popcount6,
  rotateMask,
  scaleBuildInputs,
  scaleBuildTime,
  SHAPE_PRESETS,
} from '../../src/domain/modular-build';

describe('modular-build (spec 045)', () => {
  it('valida todas as 63 combinações possíveis (1..63) e rejeita 0, negativos e > 63', () => {
    expect(isValidMask(0)).toBe(false);
    expect(isValidMask(-1)).toBe(false);
    expect(isValidMask(64)).toBe(false);
    expect(isValidMask(1.5)).toBe(false);
    for (let m = 1; m <= FULL_MASK; m++) {
      expect(isValidMask(m)).toBe(true);
      expect(popcount6(m)).toBeGreaterThanOrEqual(1);
      expect(popcount6(m)).toBeLessThanOrEqual(6);
    }
    expect(popcount6(FULL_MASK)).toBe(6);
    expect(popcount6(SHAPE_PRESETS.HALF)).toBe(3);
  });

  it('gira máscaras em múltiplos de 60° preservando o número de bits', () => {
    expect(rotateMask(0b000001, 1)).toBe(0b000010);
    expect(rotateMask(0b100000, 1)).toBe(0b000001);
    expect(rotateMask(SHAPE_PRESETS.HALF, 3)).toBe(0b111000);
    expect(rotateMask(SHAPE_PRESETS.HALF, 6)).toBe(SHAPE_PRESETS.HALF);
    expect(addedBits(0b000111, 0b111111)).toBe(0b111000);
    expect(addedBits(0b000111, 0b000111)).toBe(0);
  });

  it('mapeia as 6 arestas e bloqueia movimento apenas ao cruzar uma face com parede', () => {
    const origin = { q: 0, r: 0 };
    for (let e = 0; e < 6; e++) {
      const neighbor = EDGE_DIRECTIONS[e]!;
      expect(edgeBetween(origin, neighbor)).toBe(e);
      expect(edgeBetween(neighbor, origin)).toBe(oppositeEdge(e));
      // Parede apenas na face `e` de origin bloqueia saída por `e`, mas não pelas outras 5 faces
      const mask = 1 << e;
      expect(isEdgeBlocked(mask, 0, origin, neighbor)).toBe(true);
      expect(isEdgeBlocked(0, 1 << oppositeEdge(e), origin, neighbor)).toBe(true);
      const otherNeighbor = EDGE_DIRECTIONS[(e + 1) % 6]!;
      expect(isEdgeBlocked(mask, 0, origin, otherNeighbor)).toBe(false);
    }
  });

  it('escala custo de materiais, tempo e custo de movimento do piso proporcionalmente à cobertura', () => {
    expect(scaleBuildInputs({ wood: 3 }, 6)).toEqual({ wood: 3 });
    expect(scaleBuildInputs({ wood: 3 }, 3)).toEqual({ wood: 2 });
    expect(scaleBuildInputs({ wood: 3 }, 1)).toEqual({ wood: 1 });
    expect(scaleBuildTime(6000, 3)).toBe(3000);
    expect(scaleBuildTime(6000, 1)).toBe(1000);
    expect(effectiveFloorCost(1.4, 0.8, 0)).toBe(1.4);
    expect(effectiveFloorCost(1.4, 0.8, FULL_MASK)).toBe(0.8);
    expect(effectiveFloorCost(1.4, 0.8, SHAPE_PRESETS.HALF)).toBeCloseTo(1.1, 5);
  });
});
