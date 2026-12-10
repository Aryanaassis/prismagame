import { dungeonOption, isDungeonLevel } from '../dungeon-view';
import type { Catalog, CharacterState, Portal, Tile } from '../protocol';

const CATALOG = {
  items: [],
  biomes: [],
  resources: [],
  recipes: [],
  portals: { exploreMs: 5000, kinds: [{ id: 'RUIN', name: 'Ruína' }, { id: 'HIDEOUT', name: 'Esconderijo' }] },
  dungeons: { kinds: ['RUIN'], enterMs: 3000, ttlMs: 7_200_000, exitObject: 'DUNGEON_EXIT' },
} as unknown as Catalog;
const HERO = { position: { q: 0, r: 0 }, level: 0, skills: [], inventory: {}, activeJob: null } as unknown as CharacterState;
const RUIN: Portal = { id: 'P0.0', kind: 'RUIN', coord: { q: 1, r: 0 }, movesAt: 9 };
const tile = (q: number, r: number, object?: string): Tile => ({ coord: { q, r }, terrain: 'FOREST', resources: {}, ...(object ? { object } : {}) });

describe('dungeonOption (spec 018 FR-007)', () => {
  it('nível de masmorra: de −100 para baixo', () => {
    expect([isDungeonLevel(0), isDungeonLevel(-1), isDungeonLevel(-100), isDungeonLevel(undefined)]).toEqual([false, false, true, false]);
  });

  it('entrar: no portal de Ruína ao lado; longe, dica; ocupado, dica; Esconderijo e caverna, nada', () => {
    expect(dungeonOption(tile(1, 0), HERO, [RUIN], CATALOG)).toEqual({ kind: 'enter', portalId: 'P0.0', label: 'Entrar na masmorra: Ruína', target: 'Entrar', time: '3,0 s', enabled: true });
    expect(dungeonOption(tile(3, 0), HERO, [{ ...RUIN, coord: { q: 3, r: 0 } }], CATALOG)).toMatchObject({ enabled: false, hint: expect.any(String) });
    expect(dungeonOption(tile(1, 0), { ...HERO, activeJob: {} } as unknown as CharacterState, [RUIN], CATALOG)).toMatchObject({ enabled: false });
    expect(dungeonOption(tile(1, 0), HERO, [{ ...RUIN, kind: 'HIDEOUT' }], CATALOG)).toBeNull();
    expect(dungeonOption(tile(1, 0), { ...HERO, level: -1 }, [RUIN], CATALOG)).toBeNull();
    expect(dungeonOption(tile(1, 0), HERO, [RUIN], { ...CATALOG, dungeons: undefined } as unknown as Catalog)).toBeNull();
  });

  it('sair: só na saída, no próprio hexágono, dentro da masmorra', () => {
    const inside = { ...HERO, level: -100 };
    expect(dungeonOption(tile(0, 0, 'DUNGEON_EXIT'), inside, [], CATALOG)).toEqual({ kind: 'leave', label: 'Sair da masmorra', target: 'Sair', time: '3,0 s', enabled: true });
    expect(dungeonOption(tile(1, 0, 'DUNGEON_EXIT'), inside, [], CATALOG)).toBeNull();
    expect(dungeonOption(tile(0, 0), inside, [], CATALOG)).toBeNull();
  });
});
