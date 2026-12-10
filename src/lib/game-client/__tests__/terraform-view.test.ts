import { terraformOption } from '../terraform-view';
import type { Catalog, CharacterState, Tile } from '../protocol';

const CATALOG = {
  items: [{ id: 'fruit', name: 'Frutas', type: 'RESOURCE', weightGrams: 100 }],
  biomes: [{ id: 'FOREST', name: 'Floresta', traversal: 'LAND', moveCost: 1 }],
  resources: [],
  recipes: [],
  terraforming: [{ id: 'reforest', name: 'Reflorestar', from: ['PLAINS'], to: 'FOREST', inputs: { fruit: 10 }, steps: 1000, timeMs: 600_000, skillId: 'foraging' }],
} as unknown as Catalog;
const HERO = { position: { q: 0, r: 0 }, level: 0, skills: [], inventory: { fruit: 10 }, activeJob: null } as unknown as CharacterState;
const PLAINS: Tile = { coord: { q: 0, r: 0 }, terrain: 'PLAINS', resources: {} };

describe('terraformOption (spec 017 FR-005)', () => {
  it('no próprio hexágono de Planície: nome, destino, tempo e custo', () => {
    expect(terraformOption(PLAINS, HERO, CATALOG)).toEqual({ label: 'Reflorestar: Floresta', target: 'Floresta', time: '600,0 s', cost: '10 Frutas por passo · 1000 passos', enabled: true });
  });

  it('ocupado, sem frutas; nada longe, na caverna, sem transição ou sem conteúdo', () => {
    expect(terraformOption(PLAINS, { ...HERO, activeJob: {} } as unknown as CharacterState, CATALOG)).toMatchObject({ enabled: false, hint: expect.any(String) });
    expect(terraformOption(PLAINS, { ...HERO, inventory: { fruit: 9 } }, CATALOG)).toMatchObject({ enabled: false, hint: 'Faltam materiais.' });
    expect(terraformOption({ ...PLAINS, coord: { q: 1, r: 0 } }, HERO, CATALOG)).toBeNull();
    expect(terraformOption(PLAINS, { ...HERO, level: -1 }, CATALOG)).toBeNull();
    expect(terraformOption({ ...PLAINS, terrain: 'FOREST' }, HERO, CATALOG)).toBeNull();
    expect(terraformOption(PLAINS, HERO, { ...CATALOG, terraforming: undefined } as unknown as Catalog)).toBeNull();
  });
});
