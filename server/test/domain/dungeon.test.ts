/** Masmorras (spec 018): nível, geração, saída e conteúdo. */
import { type DungeonRules, dungeonErrors, dungeonLevel, generateDungeon, isDungeonLevel, validateLeave } from '../../src/domain/dungeon';
import { hexDistance } from '../../src/domain/hex';

const RULES: DungeonRules = { kinds: ['RUIN'], enterMs: 3000, ttlMs: 7_200_000, radius: 8, biome: 'DUNGEON', wallObject: 'DUNGEON_WALL', chestObject: 'DUNGEON_CHEST', exitObject: 'DUNGEON_EXIT', chests: 3, pillarChance: 0.12 };
const ANCHOR = { q: 21, r: -120 };

describe('masmorras (spec 018)', () => {
  it('níveis: −100 em diante, de volta ao começo depois de 30.000', () => {
    expect([dungeonLevel(0), dungeonLevel(1), dungeonLevel(30_000)]).toEqual([-100, -101, -100]);
    expect([isDungeonLevel(0), isDungeonLevel(-1), isDungeonLevel(-100), isDungeonLevel(-5000)]).toEqual([false, false, true, true]);
  });

  it('geração (FR-002): disco com borda de parede, a saída na âncora, baús longe e alcançáveis; a mesma semente dá o mesmo mapa', () => {
    const tiles = generateDungeon(42, ANCHOR, RULES);
    expect(tiles).toHaveLength(1 + 3 * 8 * 9);
    expect(tiles.every((t) => t.terrain === 'DUNGEON')).toBe(true);
    expect(tiles.filter((t) => hexDistance(t.coord, ANCHOR) === 8).every((t) => t.object === 'DUNGEON_WALL')).toBe(true);
    expect(tiles.find((t) => t.coord.q === ANCHOR.q && t.coord.r === ANCHOR.r)?.object).toBe('DUNGEON_EXIT');
    const chests = tiles.filter((t) => t.object === 'DUNGEON_CHEST');
    expect(chests).toHaveLength(3);
    expect(chests.every((t) => hexDistance(t.coord, ANCHOR) >= 4)).toBe(true);
    expect(tiles.filter((t) => hexDistance(t.coord, ANCHOR) === 1).every((t) => t.object !== 'DUNGEON_WALL')).toBe(true);
    expect(generateDungeon(42, ANCHOR, RULES)).toEqual(tiles);
    expect(generateDungeon(43, ANCHOR, RULES)).not.toEqual(tiles);
  });

  it('sair (FR-004): livre, na própria masmorra, na saída', () => {
    const instance = { level: -100, characterId: 'c1', portalId: 'P0.0', anchor: ANCHOR, radius: 8, openedAt: 0, expiresAt: 1 };
    const base = { busyJobId: null, level: -100, position: ANCHOR, instance, characterId: 'c1' };
    expect(validateLeave(base)).toBeNull();
    expect(validateLeave({ ...base, busyJobId: 'j' })).toBe('BUSY');
    expect(validateLeave({ ...base, level: 0 })).toBe('NOT_IN_DUNGEON');
    expect(validateLeave({ ...base, instance: null })).toBe('NOT_IN_DUNGEON');
    expect(validateLeave({ ...base, characterId: 'c2' })).toBe('NOT_IN_DUNGEON');
    expect(validateLeave({ ...base, position: { q: 22, r: -120 } })).toBe('NOT_AT_EXIT');
  });

  it('conteúdo (FR-001)', () => {
    const objects = new Map([['DUNGEON_WALL', { stock: {} }], ['DUNGEON_CHEST', { stock: { ore: 2 } }], ['DUNGEON_EXIT', { stock: {} }]]);
    const refs = { kinds: new Set(['RUIN']), biomes: new Set(['DUNGEON']), objects };
    expect(dungeonErrors(RULES, refs)).toEqual([]);
    const bad = { ...RULES, kinds: ['X'], biome: 'Y', exitObject: 'DUNGEON_CHEST', chestObject: 'Z', radius: 2 };
    expect(dungeonErrors(bad, refs)).toEqual([
      'masmorras: tipo de portal inexistente X',
      'masmorras: bioma inexistente Y',
      'masmorras: objeto inexistente Z',
      'masmorras: DUNGEON_CHEST não pode ter estoque (não editável)',
      'masmorras: enterMs, ttlMs, radius (≥ 3), chests ou pillarChance inválido',
    ]);
  });
});
