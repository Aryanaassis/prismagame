/**
 * Spec 054 FR-003 e FR-004: receita com estação (forja, fogueira) só começa e só termina com o objeto a até 1 hexágono,
 * no mesmo nível. Sem ele no início: NEEDS_STATION e nada sai; sumiu no meio: cancela e devolve os insumos.
 */
import type { RecipeDefinition } from '../../src/domain/content';
import { resolveJob } from '../../src/application/resolve-job';
import { startCraft } from '../../src/application/start-craft';
import { buildWorld, characterSeed } from '../support/world';

const SMELT: RecipeDefinition = {
  id: 'copper-ingot',
  name: 'Lingote de cobre',
  skillId: 'crafting',
  difficulty: 0,
  minSkill: 0,
  inputs: { 'copper-ore': 2, wood: 1 },
  outputItemId: 'copper-ingot',
  outputQuantity: 1,
  baseTimeMs: 12_000,
  requiredToolTag: null,
  gainChance: 0,
  gainAmount: 0,
  station: 'FORGE',
};
const items = { wood: { weightGrams: 1000 }, 'copper-ore': { weightGrams: 1500 }, 'copper-ingot': { weightGrams: 1000 } };
const plain = (q: number, r: number, over = {}) => ({ coord: { q, r }, terrain: 'PLAINS', resources: {}, ...over });
const smith = () => characterSeed('c1', { inventory: { 'copper-ore': 2, wood: 1 }, skills: [] });
const craft = { playerId: 'player-of-c1', characterId: 'c1', recipeId: SMELT.id };

function world(forgeAt: { q: number; r: number; level?: -1 } | null) {
  const tiles = [plain(0, 0), plain(1, 0), plain(2, 0)];
  const placed = forgeAt ? [...tiles.filter((t) => forgeAt.level !== undefined || t.coord.q !== forgeAt.q || t.coord.r !== forgeAt.r), plain(forgeAt.q, forgeAt.r, { object: 'FORGE', ...(forgeAt.level ? { level: forgeAt.level } : {}) })] : tiles;
  const w = buildWorld({ characters: [smith()], tiles: placed, items, recipes: [SMELT] });
  return { ...w, rdeps: { ...w.deps, craftRng: () => ({ next: () => 0 }) } };
}
const inventory = (w: ReturnType<typeof world>) => w.uow.snapshot().inventories.c1 ?? {};

describe('estação da receita (spec 054)', () => {
  it('sem forja: NEEDS_STATION e nada sai do inventário (FR-003)', async () => {
    const w = world(null);
    expect(await startCraft(w.deps, craft)).toEqual({ ok: false, reason: 'NEEDS_STATION' });
    expect(inventory(w)).toEqual({ 'copper-ore': 2, wood: 1 });
  });

  it('forja a 2 hexágonos ou em outro nível não serve (FR-003)', async () => {
    expect(await startCraft(world({ q: 2, r: 0 }).deps, craft)).toEqual({ ok: false, reason: 'NEEDS_STATION' });
    expect(await startCraft(world({ q: 1, r: 0, level: -1 }).deps, craft)).toEqual({ ok: false, reason: 'NEEDS_STATION' });
  });

  it('forja ao lado: insumos saem no início, o lingote entra na conclusão (FR-003, FR-004)', async () => {
    const w = world({ q: 1, r: 0 });
    const started = await startCraft(w.deps, craft);
    expect(started).toMatchObject({ ok: true });
    expect(inventory(w)).toEqual({});
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('RESOLVED');
    expect(inventory(w)).toEqual({ 'copper-ingot#MASTERWORK': 1 });
  });

  it('a forja some no meio: cancela com NEEDS_STATION e devolve os insumos (FR-004)', async () => {
    const w = world({ q: 1, r: 0 });
    await startCraft(w.deps, craft);
    await w.uow.run((s) => s.writeTileObject({ q: 1, r: 0 }, 0, { object: null, resources: {}, regrowsAt: null }));
    w.clock.advance(60_000);
    expect(await resolveJob(w.rdeps, 'job-1')).toBe('CANCELLED');
    expect(inventory(w)).toEqual({ 'copper-ore': 2, wood: 1 });
    expect(w.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'NEEDS_STATION' });
  });
});
