import { depositToChest, openChest, withdrawFromChest } from '../../src/application/chest';
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { DEFAULT_RANKS } from '../../src/domain/clan';
import { objectBook } from '../../src/domain/object-life';
import { buildWorld, characterSeed } from '../support/world';

/** (1, 0) tem um baú; c1 está ao lado com 10 de madeira; c2 é estranho; c3 é do clã de c1. */
const OBJECTS = [{ id: 'CHEST_WOOD', blocks: false, stock: { wood: 2 } }];
const items = { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 }, ingot: { weightGrams: 50_000 } };
const tile = (q: number, over = {}) => ({ coord: { q, r: 0 }, terrain: 'PLAINS', resources: {}, ...over });
const CHEST = { q: 1, r: 0 };

function world({ owner = { characterId: 'c1', clanId: null } as { characterId: string | null; clanId: string | null } | null, weightMax = 200_000 } = {}) {
  const w = buildWorld({
    items,
    tiles: [tile(0), tile(1, { object: 'CHEST_WOOD', resources: { wood: 2 } }), tile(2), tile(3)],
    characters: [
      characterSeed('c1', { inventory: { 'primitive-axe': 1, wood: 10, ingot: 2 }, inventoryWeightMax: weightMax }),
      characterSeed('c2', { position: { q: 2, r: 0 }, inventory: { 'primitive-axe': 1, wood: 5 } }),
      characterSeed('c3', { position: { q: 2, r: 0 }, inventory: {} }),
    ],
  });
  const ready = w.uow.run(async (s) => {
    if (owner) await s.setTileOwner(CHEST, owner, 0, 0);
    await s.insertClan({ id: 'k1', name: 'Guardiões', nameKey: 'guardiões', nameSkeleton: 'guardiões', tag: 'GRD', founderId: 'c1', createdAt: 0, ranks: DEFAULT_RANKS });
    await s.putMember('k1', { characterId: 'c1', rankId: 0, joinedAt: 0 });
    await s.putMember('k1', { characterId: 'c3', rankId: 2, joinedAt: 0 });
  });
  const rdeps = { ...w.deps, objects: objectBook(OBJECTS) };
  return { ...w, ready, rdeps, inv: (id: string) => w.uow.snapshot().inventories[id] ?? {}, char: (id: string) => w.uow.snapshot().characters[id]! };
}
const who = (id: string) => ({ playerId: `player-of-${id}`, characterId: id, at: CHEST });

describe('baú (spec 053)', () => {
  it('o dono guarda: sai do inventário, entra no baú, o peso cai (FR-004)', async () => {
    const w = world();
    await w.ready;
    expect(await depositToChest(w.deps, { ...who('c1'), itemId: 'wood', quality: 'COMMON', quantity: 3 })).toEqual({ ok: true });
    expect(w.inv('c1').wood).toBe(7);
    expect(w.char('c1').inventoryWeightCurrent).toBe(2000 + 7000 + 100_000);
    expect(await openChest(w.deps, who('c1'))).toEqual({ ok: true, items: [{ itemId: 'wood', quality: 'COMMON', quantity: 3 }], usedGrams: 3000, capacityGrams: 100_000 });
  });

  it('o clã do dono retira; acima da carga, OVERWEIGHT (FR-004)', async () => {
    const w = world();
    await w.ready;
    await depositToChest(w.deps, { ...who('c1'), itemId: 'wood', quality: 'COMMON', quantity: 5 });
    await w.uow.run((s) => s.moveCharacter('c3', { q: 2, r: 0 }, 0));
    expect(await withdrawFromChest(w.deps, { ...who('c3'), itemId: 'wood', quality: 'COMMON', quantity: 2 })).toEqual({ ok: true });
    expect(w.inv('c3').wood).toBe(2);
    expect(await withdrawFromChest(w.deps, { ...who('c3'), itemId: 'wood', quality: 'COMMON', quantity: 9 })).toEqual({ ok: false, reason: 'MISSING_ITEMS' });
    const light = world({ weightMax: 102_500 });
    await light.ready;
    await depositToChest(light.deps, { ...who('c1'), itemId: 'ingot', quality: 'COMMON', quantity: 1 });
    expect(await withdrawFromChest(light.deps, { ...who('c1'), itemId: 'ingot', quality: 'COMMON', quantity: 1 })).toEqual({ ok: false, reason: 'OVERWEIGHT' });
  });

  it('cheio: CHEST_FULL e nada muda', async () => {
    const w = world();
    await w.ready;
    expect(await depositToChest(w.deps, { ...who('c1'), itemId: 'ingot', quality: 'COMMON', quantity: 2 })).toEqual({ ok: true });
    expect(await depositToChest(w.deps, { ...who('c1'), itemId: 'wood', quality: 'COMMON', quantity: 1 })).toEqual({ ok: false, reason: 'CHEST_FULL' });
    expect(w.inv('c1').wood).toBe(10);
  });

  it('o estranho não abre, não guarda, não retira: CHEST_LOCKED', async () => {
    const w = world();
    await w.ready;
    expect(await openChest(w.deps, who('c2'))).toEqual({ ok: false, reason: 'CHEST_LOCKED' });
    expect(await depositToChest(w.deps, { ...who('c2'), itemId: 'wood', quality: 'COMMON', quantity: 1 })).toEqual({ ok: false, reason: 'CHEST_LOCKED' });
    expect(await withdrawFromChest(w.deps, { ...who('c2'), itemId: 'wood', quality: 'COMMON', quantity: 1 })).toEqual({ ok: false, reason: 'CHEST_LOCKED' });
  });

  it('sem dono, o baú abandonado abre para todos', async () => {
    const w = world({ owner: null });
    await w.ready;
    expect(await depositToChest(w.deps, { ...who('c2'), itemId: 'wood', quality: 'COMMON', quantity: 1 })).toEqual({ ok: true });
  });

  it.each([
    ['longe', { ...who('c1'), at: { q: 3, r: 0 } }, 'NOT_AT_LOCATION'],
    ['sem baú', { ...who('c1'), at: { q: 0, r: 0 } }, 'NO_CHEST'],
    ['quantidade zero', { ...who('c1'), quantity: 0 }, 'INVALID_QUANTITY'],
    ['sem o item', { ...who('c1'), itemId: 'stone' }, 'MISSING_ITEMS'],
    ['outro jogador', { ...who('c1'), playerId: 'intruso' }, 'FORBIDDEN'],
  ])('guardar recusa: %s', async (_n, over, reason) => {
    const w = world();
    await w.ready;
    expect(await depositToChest(w.deps, { itemId: 'wood', quality: 'COMMON', quantity: 1, ...over })).toEqual({ ok: false, reason });
  });

  it('ocupado: BUSY', async () => {
    const w = world();
    await w.ready;
    await w.uow.run((s) => s.setCharacterBusy('c1', 'job-x'));
    expect(await depositToChest(w.deps, { ...who('c1'), itemId: 'wood', quality: 'COMMON', quantity: 1 })).toEqual({ ok: false, reason: 'BUSY' });
  });

  describe('desmontar pela coleta (FR-005)', () => {
    const gather = (id: string) => ({ playerId: `player-of-${id}`, characterId: id, resourceId: 'wood', target: CHEST });

    it('com itens: CHEST_NOT_EMPTY; o estranho: CHEST_LOCKED; vazio e com a chave: desmonta', async () => {
      const w = world();
      await w.ready;
      await depositToChest(w.deps, { ...who('c1'), itemId: 'wood', quality: 'COMMON', quantity: 1 });
      expect(await startGather(w.deps, gather('c1'))).toEqual({ ok: false, reason: 'CHEST_NOT_EMPTY' });
      expect(await startGather(w.deps, gather('c2'))).toEqual({ ok: false, reason: 'CHEST_LOCKED' });
      await withdrawFromChest(w.deps, { ...who('c1'), itemId: 'wood', quality: 'COMMON', quantity: 1 });
      expect(await startGather(w.deps, gather('c1'))).toMatchObject({ ok: true });
    });

    it('itens guardados durante o desmonte: a coleta é cancelada na conclusão', async () => {
      const w = world();
      await w.ready;
      await startGather(w.deps, gather('c1'));
      await w.uow.run((s) => s.chests.changeChest({ ...CHEST, level: 0 }, { remove: [], add: [{ itemId: 'wood', quality: 'COMMON', quantity: 1 }] }));
      w.clock.advance(60_000);
      expect(await resolveJob(w.rdeps, 'job-1')).toBe('CANCELLED');
      expect(w.uow.snapshot().tiles['1,0']?.object).toBe('CHEST_WOOD');
      expect(w.uow.snapshot().events.at(-1)?.payload).toMatchObject({ reason: 'CHEST_NOT_EMPTY' });
    });
  });
});

describe('baú: recusas de acesso e de quantidade (spec 053 FR-004)', () => {
  it('personagem, dono, longe, sem baú, ocupado, quantidade inválida, faltando no baú', async () => {
    const w = world();
    await w.ready;
    const move = { itemId: 'wood', quality: 'COMMON' as const, quantity: 1 };
    expect(await openChest(w.deps, { playerId: 'x', characterId: 'ninguem', at: CHEST })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await openChest(w.deps, { playerId: 'player-of-c2', characterId: 'c1', at: CHEST })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await openChest(w.deps, { ...who('c1'), at: { q: 3, r: 0 } })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });
    expect(await openChest(w.deps, { ...who('c1'), at: { q: 0, r: 0 } })).toEqual({ ok: false, reason: 'NO_CHEST' });
    expect(await withdrawFromChest(w.deps, { ...who('c1'), ...move, quantity: 0 })).toEqual({ ok: false, reason: 'INVALID_QUANTITY' });
    expect(await withdrawFromChest(w.deps, { ...who('c1'), ...move })).toEqual({ ok: false, reason: 'MISSING_ITEMS' });
    expect(await withdrawFromChest(w.deps, { ...who('c2'), ...move })).toEqual({ ok: false, reason: 'CHEST_LOCKED' });
    await w.uow.run((s) => s.setCharacterBusy('c1', 'job-x'));
    expect(await withdrawFromChest(w.deps, { ...who('c1'), ...move })).toEqual({ ok: false, reason: 'BUSY' });
    expect(await depositToChest(w.deps, { ...who('c1'), ...move })).toEqual({ ok: false, reason: 'BUSY' });
  });
});
