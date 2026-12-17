import { type Chart, FINE_STEP, chartOf, planCourse } from '../../src/domain/course';
import { type Axial, hexDistance } from '../../src/domain/hex';
import { ALPHA } from '../support/alpha';

const WIDE = 400;
const at = (q: number, r = 0): Axial => ({ q, r });

/** Um mapa desenhado por uma função: 'L' terra, 'W' mar, null fora do mundo; `tree` diz onde há árvore. */
function chart(terrain: (q: number, r: number) => 'L' | 'W' | null, tree: (q: number, r: number) => boolean = () => false): Chart {
  const real = { L: 'PLAINS', W: 'WATER' } as const;
  return chartOf(ALPHA, { origin: at(0), wideStep: WIDE, terrainAt: (q, r) => { const t = terrain(q, r); return t && real[t]; }, objectAt: (q, r) => (tree(q, r) ? 'TREE' : null) });
}

describe('rota da viagem longa (spec 071 FR-002)', () => {
  it('em campo aberto, vai direto, com paradas a até dois passos da malha fina', () => {
    const course = planCourse(chart(() => 'L'), at(0), at(400), false);
    expect(hexDistance(course.at(-1)!, at(400))).toBeLessThanOrEqual(FINE_STEP);
    let from = at(0);
    for (const stop of course) { expect(hexDistance(from, stop)).toBeLessThanOrEqual(2 * FINE_STEP); from = stop; }
  });

  it('longe, adianta só umas células por vez', () => {
    const course = planCourse(chart(() => 'L'), at(0), at(8000), false);
    const reach = hexDistance(at(0), course.at(-1)!);
    expect(reach).toBeGreaterThan(WIDE / 2);
    expect(reach).toBeLessThanOrEqual(3 * WIDE);
  });

  it('contorna um mar largo em vez de empacar na margem', () => {
    // mar de 1.000 a 2.200 m a leste, aberto só ao sul de r = 1.200
    const map = chart((q, r) => (q > 1000 && q < 2200 && r < 1200 ? 'W' : 'L'));
    let here = at(0);
    const goal = at(3000);
    for (let i = 0; i < 40 && hexDistance(here, goal) > 40; i++) {
      const course = planCourse(map, here, goal, false);
      expect(course.length).toBeGreaterThan(0);
      here = course.at(-1)!;
    }
    expect(hexDistance(here, goal)).toBeLessThanOrEqual(40);
  });

  it('no mar, acaba na água mais perto de um destino em terra; sem nada que aproxime, não há rota', () => {
    const map = chart((q) => (q < 300 ? 'W' : 'L'));
    const course = planCourse(map, at(0), at(400), true);
    expect(course.at(-1)!.q).toBeGreaterThan(285);
    expect(course.at(-1)!.q).toBeLessThan(300);
    expect(planCourse(map, course.at(-1)!, at(400), true)).toEqual([]);
    // poça isolada: cercado, não sai do lugar
    expect(planCourse(chart((q, r) => (hexDistance(at(0), at(q, r)) < 5 ? 'W' : 'L')), at(0), at(5000), true)).toEqual([]);
    expect(planCourse(chart(() => null), at(0), at(5000), true)).toEqual([]);
  });

  it('não para em cima de árvore, e não viaja por bioma fechado demais', () => {
    const course = planCourse(chart(() => 'L', (q, r) => q % 16 === 0 && r % 16 === 0), at(1, 1), at(300), false);
    expect(course.length).toBeGreaterThan(0);
    expect(course.every((c) => !(c.q % 16 === 0 && c.r % 16 === 0))).toBe(true);
    expect(planCourse(chart(() => 'L', () => true), at(0), at(300), false)).toEqual([]);
    const { biomes } = chart(() => 'L');
    expect([biomes.has('JUNGLE'), biomes.has('FOREST'), biomes.get('LAKE')]).toEqual([false, true, { water: true, cost: 1.2 }]);
  });
});
