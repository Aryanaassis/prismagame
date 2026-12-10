/** Portais vagantes (spec 014): lugar, célula selvagem, vaguear pela hora, explorar. */
import { hexDistance, hexLine, isAdjacent } from '../../src/domain/hex';
import { cellCenter, cellOf } from '../../src/domain/lod';
import { fixedRng } from '../../src/domain/random';
import {
  type PortalRules,
  hash01,
  isWild,
  portalAt,
  portalOfCell,
  portalErrors,
  portalSlot,
  resolveExplore,
  validateExploreStart,
} from '../../src/domain/portals';

const RULES: PortalRules = {
  density: 0.5,
  legMs: 300_000,
  exploreMs: 5000,
  revisitMs: 86_400_000,
  wildMax: 4,
  landMin: 0.6,
  traces: { objects: ['STUMP', 'WALL_WOOD'], biomes: ['FLOOR_WOOD'] },
  kinds: [
    { id: 'HIDEOUT', name: 'Esconderijo', weight: 3, loot: [{ itemId: 'wood', chance: 1, quantity: 2 }, { itemId: 'spider-silk', chance: 0.5, quantity: 1 }] },
    { id: 'RUIN', name: 'Ruína', weight: 2, loot: [{ itemId: 'raw-meat', chance: 1, quantity: 1 }] },
  ],
};
const isLand = (terrain: string) => terrain !== 'WATER';
const forest = (n: number) => Array.from({ length: n }, () => ({ terrain: 'FOREST', object: 'TREE' as string | null }));

describe('linha entre hexágonos', () => {
  it('um passo por vez, de ponta a ponta', () => {
    const line = hexLine({ q: 0, r: 0 }, { q: 4, r: -2 });
    expect(line[0]).toEqual({ q: 0, r: 0 });
    expect(line.at(-1)).toEqual({ q: 4, r: -2 });
    expect(line).toHaveLength(5);
    for (let k = 1; k < line.length; k++) expect(isAdjacent(line[k - 1]!, line[k]!)).toBe(true);
    expect(hexLine({ q: 3, r: 3 }, { q: 3, r: 3 })).toEqual([{ q: 3, r: 3 }]);
  });
});

describe('lugar de portal (FR-002)', () => {
  it('sorteio determinístico em [0, 1), diferente por célula', () => {
    expect(hash01(1, 2)).toBe(hash01(1, 2));
    expect(hash01(1, 2)).not.toBe(hash01(2, 1));
    const values = Array.from({ length: 1000 }, (_, k) => hash01(k, -k));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    // aproximadamente uniforme
    expect(values.filter((v) => v < 0.5).length).toBeGreaterThan(400);
    expect(values.filter((v) => v < 0.5).length).toBeLessThan(600);
  });

  it('a densidade decide se a célula tem lugar; o peso, o tipo', () => {
    const cells = Array.from({ length: 2000 }, (_, k) => ({ i: k % 50, j: Math.floor(k / 50) }));
    const slots = cells.map((c) => portalSlot(c, RULES));
    const share = slots.filter(Boolean).length / cells.length;
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.55);
    const hideouts = slots.filter((k) => k?.id === 'HIDEOUT').length / slots.filter(Boolean).length;
    expect(hideouts).toBeGreaterThan(0.5);
    expect(hideouts).toBeLessThan(0.7);
    expect(cells.every((c) => portalSlot(c, { ...RULES, density: 0 }) === null)).toBe(true);
  });
});

describe('célula selvagem (FR-003)', () => {
  it('até 4 marcas e 60% de terra', () => {
    expect(isWild(forest(91), RULES, isLand)).toBe(true);
    const stumps = (n: number) => [...forest(91 - n), ...Array.from({ length: n }, () => ({ terrain: 'FOREST', object: 'STUMP' }))];
    expect(isWild(stumps(4), RULES, isLand)).toBe(true);
    expect(isWild(stumps(5), RULES, isLand)).toBe(false);
    // piso conta como marca
    expect(isWild([...forest(86), ...Array.from({ length: 5 }, () => ({ terrain: 'FLOOR_WOOD', object: null }))], RULES, isLand)).toBe(false);
    const water = (n: number) => [...forest(91 - n), ...Array.from({ length: n }, () => ({ terrain: 'WATER', object: null }))];
    expect(isWild(water(36), RULES, isLand)).toBe(true);
    expect(isWild(water(37), RULES, isLand)).toBe(false);
    expect(isWild([], RULES, isLand)).toBe(false);
  });
});

describe('vaguear (FR-004)', () => {
  const cell = { i: 2, j: -1 };
  const center = cellCenter(cell, 5);
  const land = Array.from({ length: 91 }, (_, k) => ({ q: center.q + (k % 9) - 4, r: center.r + Math.floor(k / 9) - 4 })).filter((c) => hexDistance(c, center) <= 5);

  it('na hora t, um hexágono da célula; anda um passo de cada vez; diz quando muda', () => {
    let previous = portalAt(cell, RULES.kinds[0]!, 0, RULES, land);
    expect(previous.id).toBe('P2.-1');
    expect(previous.kind).toBe('HIDEOUT');
    let moved = 0;
    for (let t = 1000; t < 3 * RULES.legMs; t += 1000) {
      const now = portalAt(cell, RULES.kinds[0]!, t, RULES, land);
      expect(cellOf(now.coord, 5)).toEqual(cell);
      expect(hexDistance(previous.coord, now.coord)).toBeLessThanOrEqual(1);
      if (hexDistance(previous.coord, now.coord) === 1) moved++;
      expect(now.movesAt).toBeGreaterThan(t);
      // até movesAt, fica no mesmo hexágono
      expect(portalAt(cell, RULES.kinds[0]!, now.movesAt - 1, RULES, land).coord).toEqual(now.coord);
      previous = now;
    }
    expect(moved).toBeGreaterThan(2);
  });

  it('o portal da célula: só se tem lugar, é selvagem e tem terra', () => {
    const tiles = land.map((coord) => ({ coord, terrain: 'FOREST', object: 'TREE' as string | null }));
    const found = Array.from({ length: 40 }, (_, k) => ({ i: k, j: 0 })).find((c) => portalSlot(c, RULES))!;
    const centerOf = cellCenter(found, 5);
    const moved = tiles.map((t) => ({ ...t, coord: { q: t.coord.q - center.q + centerOf.q, r: t.coord.r - center.r + centerOf.r } }));
    expect(portalOfCell(found, moved, 0, RULES, isLand)).toMatchObject({ id: `P${found.i}.${found.j}` });
    const degraded = moved.map((t, k) => (k < 5 ? { ...t, object: 'STUMP' } : t));
    expect(portalOfCell(found, degraded, 0, RULES, isLand)).toBeNull();
    const empty = Array.from({ length: 40 }, (_, k) => ({ i: k, j: 0 })).find((c) => !portalSlot(c, RULES))!;
    expect(portalOfCell(empty, moved, 0, RULES, isLand)).toBeNull();
  });
});

describe('explorar (FR-006)', () => {
  const portal = { id: 'P1.1', kind: 'HIDEOUT', coord: { q: 5, r: 5 }, movesAt: 10 };
  const ctx = (over: Partial<Parameters<typeof validateExploreStart>[0]> = {}) => ({
    busyJobId: null,
    portal,
    position: { q: 5, r: 4 },
    lastVisitAt: null,
    now: 100_000_000,
    rules: RULES,
    inventoryWeightCurrent: 0,
    inventoryWeightMax: 30_000,
    itemWeights: { wood: 1000, 'spider-silk': 50 },
    ...over,
  });

  it('aceita ao lado, com a duração do conteúdo', () => {
    expect(validateExploreStart(ctx())).toEqual({ ok: true, durationMs: 5000 });
    expect(validateExploreStart(ctx({ position: { q: 5, r: 5 } })).ok).toBe(true);
  });

  it.each([
    ['BUSY', { busyJobId: 'j' }],
    ['NO_PORTAL', { portal: null }],
    ['TOO_FAR', { position: { q: 5, r: 3 } }],
    ['ALREADY_EXPLORED', { lastVisitAt: 100_000_000 - 86_399_999 }],
    ['OVERWEIGHT', { inventoryWeightCurrent: 28_000 }],
  ] as const)('recusa %s', (reason, over) => {
    expect(validateExploreStart(ctx(over))).toEqual({ ok: false, reason });
  });

  it('volta a aceitar depois de 24 h; tipo desconhecido não tem portal', () => {
    expect(validateExploreStart(ctx({ lastVisitAt: 100_000_000 - 86_400_000 })).ok).toBe(true);
    expect(validateExploreStart(ctx({ portal: { ...portal, kind: 'OUTRO' } }))).toEqual({ ok: false, reason: 'NO_PORTAL' });
  });

  it('resolução: loot sorteado se o portal ainda está a até 2; senão, NO_PORTAL', () => {
    expect(resolveExplore({ portal, position: { q: 5, r: 3 }, rules: RULES }, fixedRng([0.9]))).toEqual({ ok: true, kind: 'HIDEOUT', loot: [{ itemId: 'wood', quantity: 2 }] });
    expect(resolveExplore({ portal, position: { q: 5, r: 3 }, rules: RULES }, fixedRng([0.1]))).toEqual({ ok: true, kind: 'HIDEOUT', loot: [{ itemId: 'wood', quantity: 2 }, { itemId: 'spider-silk', quantity: 1 }] });
    expect(resolveExplore({ portal, position: { q: 5, r: 2 }, rules: RULES }, fixedRng([0.1]))).toEqual({ ok: false, reason: 'NO_PORTAL' });
    expect(resolveExplore({ portal: null, position: { q: 5, r: 5 }, rules: RULES }, fixedRng([0.1]))).toEqual({ ok: false, reason: 'NO_PORTAL' });
  });
});

describe('conteúdo dos portais (FR-001)', () => {
  const refs = { objects: new Set(['STUMP', 'WALL_WOOD']), biomes: new Set(['FLOOR_WOOD']), items: new Set(['wood', 'spider-silk', 'raw-meat']) };
  it('regras válidas não têm erro; cada problema tem a sua mensagem', () => {
    expect(portalErrors(RULES, refs)).toEqual([]);
    const bad: PortalRules = {
      ...RULES,
      density: 1.5,
      legMs: 0,
      exploreMs: -1,
      revisitMs: 1.5,
      wildMax: -1,
      landMin: 2,
      traces: { objects: ['NADA'], biomes: ['LUGAR'] },
      kinds: [{ id: 'X', name: ' ', weight: 0, loot: [{ itemId: 'ouro', chance: 2, quantity: 0 }] }],
    };
    expect(portalErrors(bad, refs)).toEqual([
      'portais: density fora de [0,1]',
      'portais: landMin fora de [0,1]',
      'portais: legMs inválido',
      'portais: exploreMs inválido',
      'portais: revisitMs inválido',
      'portais: wildMax inválido',
      'portais: marca de objeto inexistente NADA',
      'portais: marca de chão inexistente LUGAR',
      'portal X: sem nome',
      'portal X: peso deve ser > 0',
      'portal X: item inexistente ouro',
      'portal X: chance fora de (0,1] em ouro',
      'portal X: quantidade inválida em ouro',
    ]);
    expect(portalErrors({ ...RULES, kinds: [] }, refs)).toEqual(['portais: nenhum tipo']);
  });
});
