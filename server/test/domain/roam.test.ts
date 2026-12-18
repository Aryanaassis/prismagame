import { ROAM, payHop, roamTargets } from '../../src/domain/roam';
import { objectBook } from '../../src/domain/object-life';

const objects = objectBook([{ id: 'TREE', blocks: true, stock: { wood: 5 } }, { id: 'BUSH', blocks: false, stock: { fruit: 3 } }, { id: 'WALL_WOOD', blocks: true, stock: { wood: 2 } }]);
const tile = (q: number, r: number, object: string | null) => ({ q, r, object });

describe('coleta itinerante: regras (spec 079)', () => {
  it('o mais perto primeiro, só da natureza, dentro do raio, sem o que acabou de esvaziar', () => {
    const tiles = [tile(3, 0, 'TREE'), tile(1, 0, 'TREE'), tile(0, 2, 'TREE'), tile(2, 0, 'WALL_WOOD'), tile(1, 1, 'BUSH'), tile(0, 0, null), tile(9, 0, 'TREE'), tile(-1, 0, 'TREE')];
    expect(roamTargets(tiles, { from: { q: 0, r: 0 }, resourceId: 'wood', skip: { q: -1, r: 0 }, objects, made: new Set(['WALL_WOOD']) })).toEqual([{ q: 1, r: 0 }, { q: 0, r: 2 }, { q: 3, r: 0 }]);
  });

  it('a mudança custa 25 de vigor; sem ele, não se muda; bem alimentado, volta mais depressa', () => {
    const at = (current: number) => ({ current, max: 100, updatedAt: 1000 });
    expect(payHop(at(30), 1000)).toEqual({ current: 30 - ROAM.hopStamina, max: 100, updatedAt: 1000 });
    expect(payHop(at(24), 1000)).toBeNull();
    expect(payHop(at(20), 1000 + 15_000)).toEqual({ current: 0, max: 100, updatedAt: 16_000 });
    expect(payHop(at(10), 1000 + 15_000, 1_000_000)).toBeNull();
    expect(payHop(at(20), 1000 + 15_000, 1_000_000)).toEqual({ current: 5, max: 100, updatedAt: 16_000 });
  });
});
