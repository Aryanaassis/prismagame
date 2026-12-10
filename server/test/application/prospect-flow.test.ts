/**
 * Prospecção e minério (spec 015 FR-002 a FR-004): começar, achar ou não, cada vez mais raro, alvo que sumiu; e o
 * veio que se esgota e volta em 180 dias.
 */
import { resolveJob } from '../../src/application/resolve-job';
import { startProspect } from '../../src/application/prospect';
import { startGather } from '../../src/application/start-gather';
import { objectBook } from '../../src/domain/object-life';
import type { ProspectRules } from '../../src/domain/prospect';
import { fixedRng } from '../../src/domain/random';
import { buildWorld, characterSeed } from '../support/world';

const RULES: ProspectRules = { object: 'ROCK', into: 'VEIN', baseChance: 0.25, budget: 4, timeMs: 12_000, requiredToolTag: 'pickaxe', skillId: 'mining', gainChance: 0.3, gainAmount: 1 };
const DAY = 86_400_000;
const BOOK = objectBook([
  { id: 'ROCK', blocks: true, stock: { stone: 3 } },
  { id: 'VEIN', blocks: true, stock: { 'copper-ore': 2, stone: 1 }, depletedInto: 'VEIN_SPENT' },
  { id: 'VEIN_SPENT', blocks: false, stock: {}, regrowth: { into: 'VEIN', afterMs: 180 * DAY } },
]);
const ROCK = { coord: { q: 1, r: 0 }, level: -1 as const, terrain: 'CAVE_STONE', object: 'ROCK', resources: { stone: 3 } };
const HERE = { coord: { q: 0, r: 0 }, level: -1 as const, terrain: 'CAVE_STONE', object: null, resources: {} };

function world(over: { level?: 0 | -1; inventory?: Record<string, number>; rolls?: number[] } = {}) {
  const w = buildWorld({
    characters: [characterSeed('c1', { level: over.level ?? -1, inventory: over.inventory ?? { pick: 1 }, skills: [{ skillId: 'mining', value: 0, isLocked: false }] })],
    tiles: [HERE, ROCK],
    items: { pick: { weightGrams: 1000, toolTag: 'pickaxe' }, stone: { weightGrams: 1000 }, 'copper-ore': { weightGrams: 1500 } },
    resources: [
      { id: 'copper-ore', itemId: 'copper-ore', requiredSkillId: 'mining', requiredToolTag: 'pickaxe', baseTimeMs: 10_000, yieldBase: 2, yieldPerSkillPoint: 0, gainChance: 0, gainAmount: 0, itemWeightGrams: 1500 },
      { id: 'stone', itemId: 'stone', requiredSkillId: 'mining', requiredToolTag: null, baseTimeMs: 8000, yieldBase: 1, yieldPerSkillPoint: 0, gainChance: 0, gainAmount: 0, itemWeightGrams: 1000 },
    ],
  });
  const rolls = over.rolls ?? [0.1, 0.1];
  return { ...w, start: { ...w.deps, prospecting: RULES }, resolve: { ...w.deps, prospecting: RULES, objects: BOOK, prospectRng: () => fixedRng(rolls) } };
}
const INPUT = { playerId: 'player-of-c1', characterId: 'c1', target: { q: 1, r: 0 } };
const rockAt = async (w: ReturnType<typeof world>) => (await w.uow.run((s) => s.lockTile({ q: 1, r: 0 }, -1)))?.object;
const counter = (w: ReturnType<typeof world>) => w.uow.run((s) => s.lockWorldCounter('veins-found'));

describe('prospectar (FR-003, FR-004)', () => {
  it('achou: a Rocha vira Veio, o contador sobe, a skill sobe e o evento diz found', async () => {
    const w = world();
    expect(await startProspect(w.start, INPUT)).toEqual({ ok: true, jobId: 'job-1', completesAt: 1_000_000 + 12_000 });
    expect(w.uow.snapshot().jobs['job-1']).toMatchObject({ type: 'PROSPECT', target: { q: 1, r: 0 } });
    w.clock.advance(12_000);
    expect(await resolveJob(w.resolve, 'job-1')).toBe('RESOLVED');
    expect(await rockAt(w)).toBe('VEIN');
    expect(await counter(w)).toBe(1);
    expect(w.uow.snapshot().events.at(-1)).toMatchObject({ type: 'ACTION_COMPLETED', payload: { prospect: true, found: true, skillGain: 1, at: { q: 1, r: 0, level: -1 } } });
    expect(w.uow.snapshot().characters.c1?.busyJobId).toBeNull();
  });

  it('não achou: a Rocha fica e o contador não sobe', async () => {
    const w = world({ rolls: [0.9, 0.9] });
    await startProspect(w.start, INPUT);
    w.clock.advance(12_000);
    await resolveJob(w.resolve, 'job-1');
    expect(await rockAt(w)).toBe('ROCK');
    expect(await counter(w)).toBe(0);
    expect(w.uow.snapshot().events.at(-1)).toMatchObject({ payload: { found: false, skillGain: 0 } });
  });

  it('cada vez mais raro: com metade do orçamento, 0,2 não acha mais; no orçamento, NOTHING_LEFT', async () => {
    const w = world({ rolls: [0.2, 0.9] });
    await w.uow.run((s) => s.setWorldCounter('veins-found', 2));
    await startProspect(w.start, INPUT);
    w.clock.advance(12_000);
    await resolveJob(w.resolve, 'job-1');
    expect(await rockAt(w)).toBe('ROCK');
    await w.uow.run((s) => s.setWorldCounter('veins-found', 4));
    expect(await startProspect(w.start, INPUT)).toEqual({ ok: false, reason: 'NOTHING_LEFT' });
  });

  it('recusas: superfície, sem picareta, longe, sem regras, dono, personagem', async () => {
    expect(await startProspect(world({ level: 0 }).start, INPUT)).toEqual({ ok: false, reason: 'NOT_PROSPECTABLE' });
    expect(await startProspect(world({ inventory: {} }).start, INPUT)).toEqual({ ok: false, reason: 'MISSING_TOOL' });
    const w = world();
    expect(await startProspect(w.start, { ...INPUT, target: { q: 3, r: 0 } })).toEqual({ ok: false, reason: 'NOT_PROSPECTABLE' });
    expect(await startProspect(w.deps, INPUT)).toEqual({ ok: false, reason: 'NOT_PROSPECTABLE' });
    expect(await startProspect(w.start, { ...INPUT, playerId: 'x' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await startProspect(w.start, { ...INPUT, characterId: 'x' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
  });

  it('a Rocha sumiu antes do fim (minerada por outro): cancela com TARGET_GONE; sem regras na resolução, também', async () => {
    const w = world();
    await startProspect(w.start, INPUT);
    await w.uow.run((s) => s.writeTileObject({ q: 1, r: 0 }, -1, { object: null, resources: {}, regrowsAt: null }));
    w.clock.advance(12_000);
    expect(await resolveJob(w.resolve, 'job-1')).toBe('CANCELLED');
    expect(w.uow.snapshot().events.at(-1)).toMatchObject({ type: 'ACTION_CANCELLED', payload: { reason: 'TARGET_GONE' } });
    const bare = world();
    await startProspect(bare.start, INPUT);
    bare.clock.advance(12_000);
    expect(await resolveJob(bare.deps, 'job-1')).toBe('CANCELLED');
  });
});

describe('minério e renovação geológica (FR-001)', () => {
  it('o Veio dá minério com picareta; esgotado, vira Veio esgotado, que renasce em 180 dias', async () => {
    const w = world();
    await w.uow.run((s) => s.writeTileObject({ q: 1, r: 0 }, -1, { object: 'VEIN', resources: { 'copper-ore': 2, stone: 0 }, regrowsAt: null }));
    const gather = { ...w.deps, objects: BOOK };
    expect(await startGather(gather, { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'copper-ore', target: { q: 1, r: 0 } })).toMatchObject({ ok: true });
    w.clock.advance(60_000);
    await resolveJob({ ...w.resolve }, 'job-1');
    const tile = await w.uow.run((s) => s.lockTile({ q: 1, r: 0 }, -1));
    expect(tile?.object).toBe('VEIN_SPENT');
    const inv = w.uow.snapshot().inventories.c1 ?? {};
    expect(Object.entries(inv).filter(([k]) => k.startsWith('copper-ore')).reduce((n, [, v]) => n + v, 0)).toBe(2);
    const regrow = Object.values(w.uow.snapshot().regrowing);
    expect(regrow).toEqual([{ at: 1_060_000 + 180 * DAY, coord: { q: 1, r: 0 }, level: -1 }]);
  });
});
