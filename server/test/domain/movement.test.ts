import { hexDistance } from '../../src/domain/hex';
import { arrivalAt, arrivalOf, planned, validateWalkStart, type WalkStartInput } from '../../src/domain/movement';
import { findPath, type Place, WALK_RADIUS, type WalkGraph, placeKey } from '../../src/domain/walk';

const at = (q: number, r: number, level: 0 | -1 = 0): Place => ({ q, r, level });

/** Grafo de teste: tudo é terra de custo 1 (passo de 1000 ms), salvo os hexágonos listados. */
function graph(options: { walls?: Place[]; slow?: Place[]; links?: Place[]; climbTimeMs?: number } = {}): WalkGraph {
  const walls = new Set((options.walls ?? []).map(placeKey));
  const slow = new Set((options.slow ?? []).map(placeKey));
  const links = new Set((options.links ?? []).map(placeKey));
  return {
    enterMs: (p) => (walls.has(placeKey(p)) ? null : slow.has(placeKey(p)) ? 3000 : 1000),
    linksLevels: (p) => links.has(placeKey(p)),
    climbTimeMs: options.climbTimeMs ?? 2000,
    minStepMs: 1000,
  };
}

describe('caminho até um destino (spec 009 FR-002)', () => {
  it('em campo aberto, o caminho tem tantos passos quanto a distância, cada um com seu tempo', () => {
    const path = findPath(graph(), at(0, 0), at(5, -2))!;
    expect(path).toHaveLength(5);
    expect(path.at(-1)).toEqual({ ...at(5, -2), durationMs: 1000 });
    path.forEach((step, i) => expect(hexDistance(step, i === 0 ? at(0, 0) : path[i - 1]!)).toBe(1));
  });

  it('desvia de objeto sólido e da água no caminho reto', () => {
    const walls = [at(1, 0), at(2, 0), at(3, 0)];
    const path = findPath(graph({ walls }), at(0, 0), at(4, 0))!;
    expect(path.some((s) => walls.some((w) => w.q === s.q && w.r === s.r))).toBe(false);
    expect(path.at(-1)).toMatchObject(at(4, 0));
  });

  it('prefere o terreno rápido quando o lento custa mais que a volta (spec 003)', () => {
    // reto: 3 passos lentos (9 s); a volta por cima: 4 passos rápidos (4 s)
    const path = findPath(graph({ slow: [at(1, 0), at(2, 0)] }), at(0, 0), at(3, 0))!;
    expect(path.reduce((t, s) => t + s.durationMs, 0)).toBe(4000);
  });

  it('cercado ou longe demais: sem caminho', () => {
    const ring = [at(1, 0), at(1, -1), at(0, -1), at(-1, 0), at(-1, 1), at(0, 1)];
    expect(findPath(graph({ walls: ring }), at(0, 0), at(3, 0))).toBeNull();
    expect(findPath(graph(), at(0, 0), at(WALK_RADIUS + 1, 0))).toBeNull();
  });

  it('pela entrada de caverna, desce ao mesmo (q, r) do outro nível ao custo de subir ou descer', () => {
    const path = findPath(graph({ links: [at(2, 0), at(2, 0, -1)], climbTimeMs: 2500 }), at(0, 0), at(4, 0, -1))!;
    expect(path.map((s) => [s.q, s.r, s.level, s.durationMs])).toEqual([
      [1, 0, 0, 1000],
      [2, 0, 0, 1000],
      [2, 0, -1, 2500],
      [3, 0, -1, 1000],
      [4, 0, -1, 1000],
    ]);
  });

  it('sem entrada dos dois lados (ou com rocha embaixo), não se troca de nível', () => {
    expect(findPath(graph({ links: [at(2, 0)] }), at(0, 0), at(4, 0, -1))).toBeNull();
    expect(findPath(graph({ links: [at(2, 0), at(2, 0, -1)], walls: [at(2, 0, -1)] }), at(0, 0), at(4, 0, -1))).toBeNull();
  });
});

describe('início da caminhada (spec 009 FR-003, FR-006)', () => {
  const free = { exists: true, requiresVessel: false, blocked: false };
  const base: WalkStartInput = { state: 'IDLE', from: at(0, 0), destination: at(3, 0), destinationTile: free };

  it('aceita e pede o caminho; a chegada soma os passos', () => {
    expect(validateWalkStart(base)).toEqual({ ok: true, stay: false });
    const path = findPath(graph(), at(0, 0), at(3, 0))!;
    expect(planned(path)).toEqual({ ok: true, path });
    expect(arrivalAt(10_000, path)).toBe(13_000);
  });

  it('sem caminho: NO_PATH', () => {
    expect(planned(null)).toEqual({ ok: false, reason: 'NO_PATH' });
  });

  it.each<[string, Partial<WalkStartInput>, string]>([
    ['ocupado em outra ação', { state: 'BUSY' }, 'BUSY'],
    ['já está lá', { destination: at(0, 0) }, 'ALREADY_THERE'],
    ['longe demais', { destination: at(WALK_RADIUS + 1, 0) }, 'TOO_FAR'],
    ['fora do mundo', { destinationTile: { ...free, exists: false } }, 'NO_SUCH_TILE'],
    ['água', { destinationTile: { ...free, requiresVessel: true } }, 'REQUIRES_VESSEL'],
    ['objeto sólido', { destinationTile: { ...free, blocked: true } }, 'BLOCKED'],
  ])('%s: %s', (_label, change, reason) => {
    expect(validateWalkStart({ ...base, ...change })).toEqual({ ok: false, reason });
  });

  it('andando, mudar o destino para o passo em curso encerra a caminhada nele', () => {
    expect(validateWalkStart({ ...base, state: 'WALKING', destination: at(0, 0) })).toEqual({ ok: true, stay: true });
  });
});

describe('passos de barco (estudo 38)', () => {
  const graph: WalkGraph = { enterMs: () => 1000, afloat: (p, from) => p.q >= 2 && from.q >= 2, linksLevels: () => false, climbTimeMs: 0, minStepMs: 1000 };

  it('só o passo da água para a água é do barco; embarcar é a pé', () => {
    const path = findPath(graph, { q: 0, r: 0, level: 0 }, { q: 4, r: 0, level: 0 }, 10)!;
    expect(path.map((s) => [s.q, s.afloat ?? false])).toEqual([[1, false], [2, false], [3, true], [4, true]]);
  });

  it('a chegada prevista não apressa o barco nem gasta nele o vigor da corrida', () => {
    const rest = [{ q: 1, r: 0, level: 0, durationMs: 1000 }, { q: 2, r: 0, level: 0, durationMs: 1000, afloat: true as const }, { q: 3, r: 0, level: 0, durationMs: 1000 }];
    expect(arrivalOf(0, { rest, run: 2 })).toBe(600 + 1000 + 600);
    expect(arrivalOf(0, { rest, run: 1 })).toBe(600 + 1000 + 1000);
  });
});
