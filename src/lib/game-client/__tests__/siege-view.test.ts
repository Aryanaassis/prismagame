import { edgeToward, layerHealthText, siegeOptions } from '../siege-view';
import type { Catalog, CharacterState, Tile } from '../protocol';

const catalog = {
  items: [
    { id: 'stone-pickaxe', name: 'Picareta de Pedra', toolTag: 'pickaxe' },
    { id: 'stone-hammer', name: 'Martelo de Pedra', toolTag: 'hammer' },
    { id: 'wood', name: 'Madeira' },
  ],
} as unknown as Catalog;

const me = (inventory: Record<string, number>, at = { q: 0, r: 0 }) => ({ id: 'c1', position: at, inventory, activeJob: null }) as unknown as CharacterState;
const ENEMY = { characterId: null, clanId: 'k2', name: '[SER]' };
const OURS = { characterId: null, clanId: 'k1', name: '[ORL]' };
const fort = (over: Partial<Tile> = {}): Tile => ({ coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {}, owner: ENEMY, ...over });

describe('cerco no cliente (spec 057 FR-005)', () => {
  it('a face de um hexágono voltada para o vizinho segue a mesma ordem do servidor (SE, S, SW, NW, N, NE)', () => {
    expect(edgeToward({ q: 1, r: 0 }, { q: 0, r: 0 })).toBe(3);
    expect(edgeToward({ q: 0, r: 0 }, { q: 1, r: 0 })).toBe(0);
    expect(edgeToward({ q: 0, r: 0 }, { q: 0, r: -1 })).toBe(4);
    expect(edgeToward({ q: 0, r: 0 }, { q: 3, r: 0 })).toBe(-1);
  });

  it('golpear: a parede e o portão do vizinho na face voltada para mim, e a minha face voltada para ele', () => {
    const tiles = [fort({ wallType: 'WALL_WOOD', wallMask: 0b001000, wallDamage: 40, gateType: 'GATE_WOOD', gateMask: 0b001000 })];
    const mine: Tile = { coord: { q: 0, r: 0 }, terrain: 'PLAINS', resources: {}, wallType: 'WALL_STONE', wallMask: 0b000001, owner: ENEMY };
    const opts = siegeOptions(tiles[0]!, me({ 'stone-pickaxe': 1 }), catalog, [mine, ...tiles], 'k1');
    expect(opts.map((o) => [o.kind, o.label, o.target, o.layer, o.edge])).toEqual([
      ['strike', 'Golpear parede (60/100)', { q: 1, r: 0 }, 'wall', 3],
      ['strike', 'Golpear portão (150/150)', { q: 1, r: 0 }, 'gate', 3],
      ['strike', 'Golpear parede daqui (300/300)', { q: 0, r: 0 }, 'wall', 0],
    ]);
  });

  it('sem ferramenta de cerco, nada de golpear; longe ou no próprio hexágono, também não', () => {
    const tile = fort({ wallType: 'WALL_WOOD', wallMask: 0b001000 });
    expect(siegeOptions(tile, me({}), catalog, [tile])).toEqual([]);
    expect(siegeOptions(tile, me({ 'stone-pickaxe': 1 }, { q: 3, r: 0 }), catalog, [tile])).toEqual([]);
    expect(siegeOptions({ ...tile, coord: { q: 0, r: 0 } }, me({ 'stone-pickaxe': 1 }), catalog, [])).toEqual([]);
  });

  it('reparar: com martelo, a camada danificada da terra minha ou do meu clã (também a do meu hexágono)', () => {
    const tile = fort({ coord: { q: 0, r: 0 }, wallType: 'WALL_WOOD', wallMask: 0b000011, wallDamage: 40, owner: OURS });
    expect(siegeOptions(tile, me({ 'stone-hammer': 1 }), catalog, [tile], 'k1').map((o) => [o.kind, o.label, o.layer])).toEqual([['repair', 'Reparar parede (60/100)', 'wall']]);
    expect(siegeOptions({ ...tile, wallDamage: undefined }, me({ 'stone-hammer': 1 }), catalog, [tile], 'k1')).toEqual([]);
    // a terra de outros não se repara
    expect(siegeOptions({ ...tile, owner: ENEMY }, me({ 'stone-hammer': 1 }), catalog, [tile], 'k1')).toEqual([]);
  });

  it('a terra minha, do meu clã ou sem dono não se golpeia (a guerra é contra o dono)', () => {
    const wall = { wallType: 'WALL_WOOD', wallMask: 0b001000 };
    for (const owner of [OURS, { characterId: 'c1', clanId: null, name: 'Eu' }, undefined]) {
      const t = fort({ ...wall, owner });
      expect(siegeOptions(t, me({ 'stone-pickaxe': 1 }), catalog, [t], 'k1')).toEqual([]);
    }
  });

  it('texto da vida da camada para o menu', () => {
    expect(layerHealthText('WALL_STONE', 120)).toBe('180/300');
    expect(layerHealthText('GATE_WOOD', undefined)).toBe('150/150');
  });

  it('a vida da face vem do catálogo do servidor, quando ele manda', () => {
    const withTable = { ...catalog, siege: { faceHealth: { WALL_WOOD: 250 }, toolDamage: { pickaxe: 20 } } } as unknown as Catalog;
    const t = fort({ wallType: 'WALL_WOOD', wallMask: 0b001000, wallDamage: 50 });
    expect(siegeOptions(t, me({ 'stone-pickaxe': 1 }), withTable, [t], 'k1').map((o) => o.label)).toEqual(['Golpear parede (200/250)']);
    // ferramenta fora da tabela do servidor não golpeia
    expect(siegeOptions(t, me({ 'stone-hammer': 1 }), withTable, [t], 'k1')).toEqual([]);
  });
});
