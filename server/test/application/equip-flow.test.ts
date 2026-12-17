/** Spec 075 (equipar): escolher o que se usa muda a luta, o passo e a carga; o servidor confere tudo. */
import { carryCapacity } from '../../src/application/carry';
import { equip } from '../../src/application/equip';
import { startHunt } from '../../src/application/start-hunt';
import { pacedRules } from '../../src/application/voyage';
import type { WalkRules } from '../../src/application/route';
import type { TransportSpec } from '../../src/domain/transport';
import { BOAR, buildWorld, characterSeed } from '../support/world';

const MULE: TransportSpec = { id: 'pack-mule', name: 'Mula', kind: 'MOUNT', carryBonusGrams: 50_000, speedFactor: 1 };
const HORSE: TransportSpec = { id: 'riding-horse', name: 'Cavalo', kind: 'MOUNT', carryBonusGrams: 20_000, speedFactor: 0.6 };
const TRANSPORTS = new Map([[MULE.id, MULE], [HORSE.id, HORSE]]);
const items = {
  'stone-spear': { weightGrams: 2000, weaponDamage: 8, weaponAttribute: 'dexterity' as const },
  'wolf-fang-dagger': { weightGrams: 500, weaponDamage: 5, weaponAttribute: 'dexterity' as const },
  'leather-jerkin': { weightGrams: 3000, armorValue: 60 },
  'pack-mule': { weightGrams: 0 },
  'riding-horse': { weightGrams: 0 },
  ore: { weightGrams: 1500 },
};
const ME = { playerId: 'player-of-c1', characterId: 'c1' };

function world(inventory: Record<string, number>) {
  const w = buildWorld({
    characters: [characterSeed('c1', { inventory, inventoryWeightMax: 30_000 })],
    tiles: [{ coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: {} }],
    items,
    creatures: [BOAR],
  });
  return { ...w, deps: { ...w.deps, transports: TRANSPORTS, combat: { attackSkillId: 'combat', defenseSkillId: 'defense' } } };
}
const loadout = (w: ReturnType<typeof world>) => w.uow.snapshot().characters.c1?.loadout;
const capacity = (w: ReturnType<typeof world>) => w.uow.run(async (s) => carryCapacity(s, (await s.lockCharacter('c1'))!, TRANSPORTS));

describe('equipar (spec 075)', () => {
  it('a arma escolhida é a que caça, mesmo pior; voltar ao automático usa a melhor de novo', async () => {
    const w = world({ 'stone-spear': 1, 'wolf-fang-dagger': 1 });
    expect(await equip(w.deps, { ...ME, slot: 'weapon', item: { itemId: 'wolf-fang-dagger', quality: 'COMMON' } })).toEqual({ ok: true, loadout: { weapon: { itemId: 'wolf-fang-dagger', quality: 'COMMON' } } });
    await startHunt(w.deps, { ...ME, creatureId: 'wild-boar' });
    expect(w.uow.snapshot().jobs['job-1']?.hunt?.hunter.rawDamage).toBeCloseTo(5 * 1.05);
    const again = world({ 'stone-spear': 1, 'wolf-fang-dagger': 1 });
    await equip(again.deps, { ...ME, slot: 'weapon', item: { itemId: 'wolf-fang-dagger', quality: 'COMMON' } });
    expect(await equip(again.deps, { ...ME, slot: 'weapon' })).toEqual({ ok: true, loadout: {} });
    await startHunt(again.deps, { ...ME, creatureId: 'wild-boar' });
    expect(again.uow.snapshot().jobs['job-1']?.hunt?.hunter.rawDamage).toBeCloseTo(8 * 1.05);
  });

  it('tirar a armadura deixa o caçador sem ela', async () => {
    const w = world({ 'leather-jerkin': 1 });
    await equip(w.deps, { ...ME, slot: 'armor', item: null });
    await startHunt(w.deps, { ...ME, creatureId: 'wild-boar' });
    expect(w.uow.snapshot().jobs['job-1']?.hunt?.hunter.armor).toBe(0);
  });

  it('a montaria escolhida dá o passo e a carga; desmontar volta ao passo a pé', async () => {
    const w = world({ 'pack-mule': 1, 'riding-horse': 1 });
    expect(await capacity(w)).toBe(80_000);
    await equip(w.deps, { ...ME, slot: 'mount', item: { itemId: 'riding-horse', quality: 'COMMON' } });
    expect(await capacity(w)).toBe(50_000);
    const rules = { moveTimeMs: 1000, climbTimeMs: 1000, biomes: new Map(), objects: new Map(), transports: TRANSPORTS } as unknown as WalkRules;
    const paced = await w.uow.run(async (s) => pacedRules(s, rules, (await s.lockCharacter('c1'))!));
    expect(paced.moveTimeMs).toBeLessThan(1000);
    await equip(w.deps, { ...ME, slot: 'mount', item: null });
    expect(await capacity(w)).toBe(30_000);
    expect(await w.uow.run(async (s) => pacedRules(s, rules, (await s.lockCharacter('c1'))!))).toBe(rules);
    expect(loadout(w)).toEqual({ mount: null });
  });

  it('desmontar carregado além do que sobra: OVERWEIGHT e nada muda', async () => {
    const w = world({ 'pack-mule': 1, ore: 30 });
    expect(await equip(w.deps, { ...ME, slot: 'mount', item: null })).toEqual({ ok: false, reason: 'OVERWEIGHT' });
    expect(loadout(w)).toBeUndefined();
  });

  it.each([
    ['personagem de outro jogador', { ...ME, playerId: 'intruso' }, { slot: 'weapon' as const }, 'FORBIDDEN'],
    ['personagem inexistente', { ...ME, characterId: 'x' }, { slot: 'weapon' as const }, 'CHARACTER_NOT_FOUND'],
    ['item que não se carrega', ME, { slot: 'weapon' as const, item: { itemId: 'stone-spear', quality: 'EXCELLENT' as const } }, 'MISSING_ITEMS'],
    ['item no lugar errado', ME, { slot: 'armor' as const, item: { itemId: 'stone-spear', quality: 'COMMON' as const } }, 'WRONG_SLOT'],
  ])('recusa %s', async (_label, who, input, reason) => {
    const w = world({ 'stone-spear': 1 });
    expect(await equip(w.deps, { ...who, ...input })).toEqual({ ok: false, reason });
  });

  it('ocupado não troca de equipamento', async () => {
    const w = world({ 'stone-spear': 1 });
    await startHunt(w.deps, { ...ME, creatureId: 'wild-boar' });
    expect(await equip(w.deps, { ...ME, slot: 'weapon', item: null })).toEqual({ ok: false, reason: 'BUSY' });
  });
});
