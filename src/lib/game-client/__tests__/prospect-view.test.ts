import { prospectOption } from '../prospect-view';
import type { Catalog, CharacterState, Tile } from '../protocol';

const CATALOG: Catalog = {
  items: [{ id: 'pick', name: 'Picareta', type: 'TOOL', weightGrams: 1000, toolTag: 'pickaxe' }],
  resources: [],
  biomes: [],
  objects: [{ id: 'ROCK', name: 'Rocha', blocks: true }],
  moveTimeMs: 3000,
  prospecting: { object: 'ROCK', timeMs: 12_000, requiredToolTag: 'pickaxe', skillId: 'mining' },
};
const HERO: CharacterState = {
  id: 'c', name: 'Ana', position: { q: 0, r: 0 }, level: -1, isOnline: true, skills: [], inventory: { pick: 1 }, inventoryWeightCurrent: 0, inventoryWeightMax: 30000, activeJob: null,
};
const rock = (q: number, over: Partial<Tile> = {}): Tile => ({ coord: { q, r: 0 }, terrain: 'CAVE_STONE', object: 'ROCK', resources: { stone: 3 }, ...over });

describe('Prospectar no menu (spec 015 FR-005)', () => {
  it('Rocha ao lado, na caverna, com picareta: pronta, com o tempo', () => {
    expect(prospectOption(rock(1), HERO, CATALOG)).toEqual({ label: 'Prospectar Rocha', target: 'Rocha', time: '12,0 s', enabled: true });
  });

  it('ocupado ou sem picareta: desabilitada com o motivo', () => {
    const busy = { ...HERO, activeJob: { jobId: 'j', type: 'GATHER', resourceId: 'stone', target: { q: 1, r: 0 }, completesAt: 1 } };
    expect(prospectOption(rock(1), busy, CATALOG)).toMatchObject({ enabled: false, hint: 'Seu personagem já está ocupado.' });
    expect(prospectOption(rock(1), { ...HERO, inventory: {} }, CATALOG)).toMatchObject({ enabled: false, hint: 'Você não tem a ferramenta necessária.' });
    expect(prospectOption(rock(1), { ...HERO, inventory: {} }, { ...CATALOG, prospecting: { ...CATALOG.prospecting!, requiredToolTag: null } })).toMatchObject({ enabled: true });
  });

  it('nada: longe, outro objeto, superfície, servidor sem prospecção; objeto sem nome usa o id', () => {
    expect(prospectOption(rock(2), HERO, CATALOG)).toBeNull();
    expect(prospectOption(rock(1, { object: 'VEIN' }), HERO, CATALOG)).toBeNull();
    expect(prospectOption(rock(1), { ...HERO, level: 0 }, CATALOG)).toBeNull();
    expect(prospectOption(rock(1), HERO, { ...CATALOG, prospecting: undefined })).toBeNull();
    expect(prospectOption(rock(1), HERO, { ...CATALOG, objects: undefined })?.target).toBe('ROCK');
  });
});
