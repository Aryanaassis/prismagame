import { foundClan } from '../../src/application/clans';
import { depositToTreasury } from '../../src/application/clan-treasury';
import { repairStructure, strikeStructure, type SiegeDeps } from '../../src/application/siege';
import { declareWar, type WarDeps } from '../../src/application/war';
import type { StructureContent } from '../../src/domain/build';
import { SIEGE } from '../../src/domain/siege';
import { buildWorld, characterSeed } from '../support/world';

const common = { requiredToolTag: 'hammer', skillId: 'crafting', gainChance: 1, gainAmount: 1 };
const WALL: StructureContent = { ...common, id: 'wooden-wall', name: 'Parede de madeira', places: { object: 'WALL_WOOD' }, inputs: { wood: 3 }, baseTimeMs: 6000 };
const STONE: StructureContent = { ...common, id: 'stone-wall', name: 'Parede de pedra', places: { object: 'WALL_STONE' }, inputs: { stone: 6 }, baseTimeMs: 6000 };
const GATE: StructureContent = { ...common, id: 'wooden-gate', name: 'Portão de madeira', places: { object: 'GATE_WOOD' }, inputs: { wood: 4 }, baseTimeMs: 8000 };

const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });
/** O forte do clã de c2: (11, 0), com parede de madeira nas faces 3 (NW, para c1 em (10, 0)) e 0, e portão na face 1. */
const FORT = { q: 11, r: 0 };

function world(opts: { attackerInventory?: Record<string, number>; ownerInventory?: Record<string, number> } = {}) {
  const w = buildWorld({
    tiles: [
      { coord: { q: 10, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: FORT, level: 0, terrain: 'PLAINS', object: null, resources: {}, wallType: 'WALL_WOOD', wallMask: 0b001001, gateType: 'GATE_WOOD', gateMask: 0b000010 },
      { coord: { q: 30, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {}, wallType: 'WALL_STONE', wallMask: 0b000001 },
    ],
    items: {
      'stone-pickaxe': { weightGrams: 2500, toolTag: 'pickaxe' },
      'stone-hammer': { weightGrams: 1000, toolTag: 'hammer' },
      wood: { weightGrams: 1000 },
      stone: { weightGrams: 2000 },
    },
    characters: [
      characterSeed('c1', { position: { q: 10, r: 0 }, coins: 100_000, inventory: opts.attackerInventory ?? { 'stone-pickaxe': 1 } }),
      characterSeed('c2', { position: { q: 12, r: 0 }, coins: 100_000, inventory: opts.ownerInventory ?? { 'stone-hammer': 1, wood: 5 } }),
      characterSeed('c3', { position: { q: 10, r: 1 }, coins: 0, inventory: { 'stone-pickaxe': 1, 'stone-hammer': 1, wood: 5 } }),
    ],
  });
  let now = 1_700_000_000_000;
  const clock = { now: () => now };
  const warDeps: WarDeps = { uow: w.uow, clock, ids: { newId: () => `war-${now}` } };
  const sdeps: SiegeDeps = { uow: w.uow, clock, structures: new Map([WALL, STONE, GATE].map((s) => [s.id, s])) };
  const tile = (c = FORT) => w.uow.run((s) => s.lockTile(c, 0));
  return { ...w, warDeps, sdeps, tile, setNow: (t: number) => { now = t; }, advance: (ms: number) => { now += ms; } };
}

/** Dois clãs; c2 dono do forte pelo clã; c1 declara guerra e espera o aviso prévio. */
async function atWar(w: ReturnType<typeof world>, opts: { ownerByCharacter?: boolean } = {}) {
  const k1 = await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORL' });
  const k2 = await foundClan(w.deps, { ...as('c2'), name: 'Serra', tag: 'SER' });
  if (!k1.ok || !k1.clanId || !k2.ok || !k2.clanId) throw new Error('clãs');
  const owner = opts.ownerByCharacter ? { characterId: 'c2', clanId: null } : { characterId: null, clanId: k2.clanId };
  await w.uow.run(async (s) => {
    await s.setTileOwner(FORT, owner, 0, 0);
    await s.setTileOwner({ q: 30, r: 0 }, owner, 0, 0);
  });
  await depositToTreasury(w.deps, { ...as('c1'), amount: 60_000 });
  const decl = await declareWar(w.warDeps, { ...as('c1'), targetClanId: k2.clanId });
  if (!decl.ok) throw new Error(decl.reason);
  return { k1: k1.clanId, k2: k2.clanId, war: decl.war };
}

const hit = (edge = 3, layer: 'wall' | 'gate' = 'wall', target = FORT) => ({ ...as('c1'), target, layer, edge });

describe('cerco: golpear parede e portão (spec 057 FR-003; DEC-120)', () => {
  it('em guerra ativa, a picareta tira 20 por golpe; no 5º, a face golpeada cai e o dano zera', async () => {
    const w = world();
    const { war } = await atWar(w);
    expect(await strikeStructure(w.sdeps, hit())).toEqual({ ok: false, reason: 'NO_ACTIVE_WAR' });
    w.setNow(war.startsAt + 1000);
    for (let i = 1; i <= 4; i++) {
      expect(await strikeStructure(w.sdeps, hit())).toEqual({ ok: true, damage: 20, layerDamage: 20 * i, faceHealth: 100, fell: false });
      w.advance(SIEGE.cooldownMs);
    }
    expect(await strikeStructure(w.sdeps, hit())).toEqual({ ok: true, damage: 20, layerDamage: 0, faceHealth: 100, fell: true });
    const t = await w.tile();
    expect(t?.wallMask).toBe(0b000001);
    expect(t).not.toHaveProperty('wallDamage');
  });

  it('o portão cai do mesmo jeito; o dono por personagem também conta pelo clã dele', async () => {
    const w = world();
    const { war } = await atWar(w, { ownerByCharacter: true });
    w.setNow(war.startsAt + 1000);
    for (let i = 0; i < 7; i++) {
      expect(await strikeStructure(w.sdeps, hit(1, 'gate'))).toMatchObject({ ok: true, fell: false });
      w.advance(SIEGE.cooldownMs);
    }
    expect(await strikeStructure(w.sdeps, hit(1, 'gate'))).toMatchObject({ ok: true, fell: true, faceHealth: 150 });
    expect((await w.tile())?.gateMask ?? 0).toBe(0);
  });

  it('recusas: intervalo de 2 s, face inexistente, longe, sem ferramenta, sem clã, dono do próprio clã', async () => {
    const w = world();
    const { war } = await atWar(w);
    w.setNow(war.startsAt + 1000);
    expect(await strikeStructure(w.sdeps, hit())).toMatchObject({ ok: true });
    expect(await strikeStructure(w.sdeps, hit())).toEqual({ ok: false, reason: 'PVP_COOLDOWN' });
    w.advance(SIEGE.cooldownMs);
    expect(await strikeStructure(w.sdeps, hit(2))).toEqual({ ok: false, reason: 'NO_STRUCTURE' });
    expect(await strikeStructure(w.sdeps, hit(0, 'wall', { q: 30, r: 0 }))).toEqual({ ok: false, reason: 'TARGET_NOT_IN_RANGE' });
    // c3 não tem clã
    expect(await strikeStructure(w.sdeps, { ...hit(), ...as('c3') })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    // o próprio dono não está em guerra consigo mesmo
    expect(await strikeStructure(w.sdeps, { ...hit(0), ...as('c2') })).toEqual({ ok: false, reason: 'NO_ACTIVE_WAR' });
    expect(await strikeStructure(w.sdeps, { ...hit(), playerId: 'outro' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    const unarmed = world({ attackerInventory: {} });
    const again = await atWar(unarmed);
    unarmed.setNow(again.war.startsAt + 1000);
    expect(await strikeStructure(unarmed.sdeps, hit())).toEqual({ ok: false, reason: 'MISSING_TOOL' });
    // nada mudou nas recusas: só o primeiro golpe
    expect((await w.tile())?.wallDamage).toBe(20);
  });

  it('hexágono sem dono: ninguém está em guerra com ele', async () => {
    const w = world();
    const { war } = await atWar(w);
    await w.uow.run((s) => s.setTileOwner(FORT, null, 0, 0));
    w.setNow(war.startsAt + 1000);
    expect(await strikeStructure(w.sdeps, hit())).toEqual({ ok: false, reason: 'NO_ACTIVE_WAR' });
  });
});

describe('cerco: reparar (spec 057 FR-004)', () => {
  it('o dono repara com martelo, gastando material proporcional ao dano; o dano zera', async () => {
    const w = world();
    const { war } = await atWar(w);
    w.setNow(war.startsAt + 1000);
    await strikeStructure(w.sdeps, hit());
    w.advance(SIEGE.cooldownMs);
    await strikeStructure(w.sdeps, hit());
    expect((await w.tile())?.wallDamage).toBe(40);
    expect(await repairStructure(w.sdeps, { ...as('c2'), target: FORT, layer: 'wall' })).toEqual({ ok: true, consumed: { wood: 1 } });
    expect(await w.tile()).not.toHaveProperty('wallDamage');
    expect(await w.uow.run((s) => s.inventoryOf('c2'))).toEqual(expect.arrayContaining([expect.objectContaining({ itemId: 'wood', quantity: 4 })]));
  });

  it('recusas: nada a reparar, sem chave, sem martelo, sem material, longe', async () => {
    const w = world({ ownerInventory: { wood: 5 } });
    const { war } = await atWar(w);
    expect(await repairStructure(w.sdeps, { ...as('c2'), target: FORT, layer: 'wall' })).toEqual({ ok: false, reason: 'NOTHING_TO_REPAIR' });
    w.setNow(war.startsAt + 1000);
    await strikeStructure(w.sdeps, hit());
    expect(await repairStructure(w.sdeps, { ...as('c1'), target: FORT, layer: 'wall' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await repairStructure(w.sdeps, { ...as('c2'), target: FORT, layer: 'wall' })).toEqual({ ok: false, reason: 'MISSING_TOOL' });
    expect(await repairStructure(w.sdeps, { ...as('c2'), target: { q: 30, r: 0 }, layer: 'wall' })).toEqual({ ok: false, reason: 'NOT_AT_LOCATION' });

    const poor = world({ ownerInventory: { 'stone-hammer': 1 } });
    const pw = await atWar(poor);
    poor.setNow(pw.war.startsAt + 1000);
    await strikeStructure(poor.sdeps, hit());
    expect(await repairStructure(poor.sdeps, { ...as('c2'), target: FORT, layer: 'wall' })).toEqual({ ok: false, reason: 'MISSING_INPUTS' });
    expect((await poor.tile())?.wallDamage).toBe(20);
  });
});

describe('cerco: recusas de personagem e de camada', () => {
  it('golpe: personagem que não existe, de outro jogador; reparo: ocupado, sem nada no hexágono, e o portão', async () => {
    const w = world();
    const { war } = await atWar(w);
    w.setNow(war.startsAt + 1000);
    expect(await strikeStructure(w.sdeps, { ...hit(), characterId: 'ninguem' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await repairStructure(w.sdeps, { playerId: 'x', characterId: 'ninguem', target: FORT, layer: 'wall' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await repairStructure(w.sdeps, { playerId: 'x', characterId: 'c2', target: FORT, layer: 'wall' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    // um hexágono sem camada nenhuma não tem o que reparar; e um que não existe também não
    expect(await repairStructure(w.sdeps, { ...as('c2'), target: { q: 13, r: 0 }, layer: 'gate' })).toEqual({ ok: false, reason: 'NOTHING_TO_REPAIR' });
    // o portão golpeado e reparado pelo dono
    await strikeStructure(w.sdeps, hit(1, 'gate'));
    expect((await w.tile())?.gateDamage).toBe(20);
    expect(await repairStructure(w.sdeps, { ...as('c2'), target: FORT, layer: 'gate' })).toEqual({ ok: true, consumed: { wood: 1 } });
    // ocupado não repara
    await w.uow.run((s) => s.setCharacterBusy('c2', 'job-x'));
    w.advance(SIEGE.cooldownMs);
    await strikeStructure(w.sdeps, hit(1, 'gate'));
    expect(await repairStructure(w.sdeps, { ...as('c2'), target: FORT, layer: 'gate' })).toEqual({ ok: false, reason: 'BUSY' });
  });
});
