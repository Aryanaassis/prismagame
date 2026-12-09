/**
 * Editor de Criaturas e combate nos editores (spec 006 FR-009, FR-010, FR-014): só admin, validação do carregador,
 * alcançabilidade com caçada, auditoria com antes e depois, e o mundo vivo (caçada em andamento termina com a
 * criatura do início; o editor de itens conta o pior loot das caçadas em andamento).
 */
import { type AdminContent, editCreature, editItem, editRecipe, readAudit, type Actor, type CreatureEdit } from '../../src/application/admin';
import { startHunt } from '../../src/application/start-hunt';
import type { RecipeDefinition } from '../../src/domain/content';
import { BOAR, buildWorld, characterSeed } from '../support/world';

const ADMIN: Actor = { playerId: 'adm', role: 'admin' };
const PLAYER: Actor = { playerId: 'p', role: 'player' };
const COMBAT = { attackSkillId: 'combat', defenseSkillId: 'defense' };
const ITEMS = {
  'stone-spear': { weightGrams: 2000, weaponDamage: 8, weaponAttribute: 'dexterity' as const, name: 'Lança de Pedra', type: 'WEAPON' },
  'leather-jerkin': { weightGrams: 3000, armorValue: 60 },
  'boar-hide': { weightGrams: 800 },
  'raw-meat': { weightGrams: 500 },
};
const JERKIN: RecipeDefinition = {
  id: 'leather-jerkin', name: 'Gibão de Couro', skillId: 'crafting', difficulty: 100, minSkill: 0, inputs: { 'boar-hide': 3 },
  outputItemId: 'leather-jerkin', outputQuantity: 1, baseTimeMs: 10_000, requiredToolTag: null, gainChance: 0.3, gainAmount: 1,
};
/** O personagem novo nasce com a Lança: o Javali é caçável e o Gibão (couro de Javali) é alcançável. */
const CONTENT: AdminContent = {
  template: { skills: [{ skillId: 'crafting', value: 0, isLocked: false }], startingItems: { 'stone-spear': 1 }, healthMax: 100 },
  combat: COMBAT,
  biomes: [
    { id: 'FOREST', traversal: 'LAND' },
    { id: 'LAKE', traversal: 'WATER' },
  ],
};
const { id: _id, ...BOAR_EDIT } = BOAR;
const edit = (patch: Partial<CreatureEdit> = {}): CreatureEdit => ({ ...BOAR_EDIT, ...patch });

function world(inventoryWeightMax = 30_000) {
  const w = buildWorld({
    characters: [characterSeed('c1', { inventory: { 'stone-spear': 1 }, inventoryWeightMax })],
    items: ITEMS,
    tiles: [{ coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: {} }],
    resources: [],
    recipes: [JERKIN],
    creatures: [BOAR],
  });
  return { ...w, admin: { admin: w.uow, clock: w.clock, content: CONTENT }, hunt: { ...w.deps, combat: COMBAT } };
}

describe('Editor de Criaturas (FR-014)', () => {
  it('admin cria e edita; a auditoria guarda antes e depois; a resposta conta as caçadas em andamento', async () => {
    const w = world();
    expect(await editCreature(w.admin, ADMIN, 'boar-2', edit({ name: '  Javali Velho ', health: 30 }))).toEqual({ ok: true, activeHunts: 0 });
    await startHunt(w.hunt, { playerId: 'player-of-c1', characterId: 'c1', creatureId: 'wild-boar' });
    expect(await editCreature(w.admin, ADMIN, 'wild-boar', edit({ huntTimeMs: 20_000 }))).toEqual({ ok: true, activeHunts: 1 });

    const snap = w.uow.snapshot();
    expect(snap.creatures['boar-2']).toMatchObject({ id: 'boar-2', name: 'Javali Velho', health: 30 });
    expect(snap.creatures['wild-boar']?.huntTimeMs).toBe(20_000);
    // mundo vivo: a caçada em andamento guarda a criatura do início
    expect(snap.jobs['job-1']?.hunt?.creature.huntTimeMs).toBe(12_000);
    const audit = await readAudit(w.admin, ADMIN, 10);
    expect(audit.ok && audit.entries.map((e) => [e.action, e.target])).toEqual([
      ['CREATURE_UPSERT', 'wild-boar'],
      ['CREATURE_UPSERT', 'boar-2'],
    ]);
    expect(audit.ok && audit.entries[0]).toMatchObject({ before: BOAR, after: { ...BOAR, huntTimeMs: 20_000 } });
    expect(audit.ok && audit.entries[1]).toMatchObject({ before: null, after: { id: 'boar-2' } });
  });

  it('jogador comum é barrado', async () => {
    expect(await editCreature(world().admin, PLAYER, 'wild-boar', edit())).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });

  it('recusa, sem gravar nem auditar, o que o carregador recusaria (FR-001)', async () => {
    const w = world();
    const result = await editCreature(w.admin, ADMIN, 'wild-boar', edit({ name: ' ', biomes: ['LAKE', 'VULCAO'], health: 0, loot: [{ itemId: 'ouro', chance: 2, quantity: 1 }] }));
    expect(result).toEqual({
      ok: false,
      reason: 'INVALID_EDIT',
      details: [
        'criatura wild-boar: sem nome',
        'criatura wild-boar: bioma inexistente VULCAO',
        'criatura wild-boar: bioma LAKE não é terra',
        'criatura wild-boar: health inválido',
        'criatura wild-boar: loot inexistente ouro',
        'criatura wild-boar: chance de ouro fora de (0, 1]',
      ],
    });
    expect(w.uow.snapshot().creatures['wild-boar']).toEqual(BOAR);
    expect(await readAudit(w.admin, ADMIN, 10)).toEqual({ ok: true, entries: [] });
  });

  it('recusa a edição que deixa criatura ou receita inalcançável a partir do personagem novo (FR-010)', async () => {
    const w = world();
    // invencível: nenhuma semente vence de Lança
    expect(await editCreature(w.admin, ADMIN, 'wild-boar', edit({ health: 100_000 }))).toEqual({
      ok: false,
      reason: 'INVALID_EDIT',
      details: ['criatura wild-boar: inalcançável a partir do personagem novo', 'receita leather-jerkin: inalcançável a partir do personagem novo'],
    });
    // sem o couro, o Gibão perde a única fonte
    expect(await editCreature(w.admin, ADMIN, 'wild-boar', edit({ loot: [{ itemId: 'raw-meat', chance: 1, quantity: 1 }] }))).toEqual({
      ok: false,
      reason: 'INVALID_EDIT',
      details: ['receita leather-jerkin: inalcançável a partir do personagem novo'],
    });
    expect(w.uow.snapshot().creatures['wild-boar']).toEqual(BOAR);
  });

  it('sem o conteúdo de combate o editor de criaturas não valida bioma: recusa', async () => {
    const w = world();
    const bare = { admin: w.uow, clock: w.clock };
    expect(await editCreature(bare, ADMIN, 'wild-boar', edit())).toMatchObject({ ok: false, reason: 'INVALID_EDIT', details: ['criatura wild-boar: bioma inexistente FOREST'] });
  });
});

describe('combate nos outros editores (FR-009, FR-010)', () => {
  it('Editor de Receitas: material de caça conta como fonte', async () => {
    const w = world();
    const { id: _jid, ...jerkin } = JERKIN;
    expect(await editRecipe(w.admin, ADMIN, CONTENT.template, 'hide-cap', { ...jerkin, name: 'Gorro de Couro', inputs: { 'boar-hide': 1 } })).toEqual({ ok: true, activeCrafts: 0 });
  });

  it('Editor de Itens: grava arma e armadura, e recusa a que deixa uma criatura inalcançável', async () => {
    const w = world();
    expect(await editItem(w.admin, ADMIN, 'stone-spear', { name: 'Lança de Pedra', type: 'WEAPON', weightGrams: 2000, weaponDamage: 9, weaponAttribute: 'strength' })).toEqual({ ok: true });
    expect(w.uow.snapshot().items['stone-spear']).toMatchObject({ weaponDamage: 9, weaponAttribute: 'strength' });
    expect(await editItem(w.admin, ADMIN, 'leather-jerkin', { name: 'Gibão de Couro', type: 'ARMOR', weightGrams: 3000, armorValue: 80 })).toEqual({ ok: true });
    expect(w.uow.snapshot().items['leather-jerkin']).toMatchObject({ armorValue: 80 });
    // a Lança vira recurso: o personagem novo luta de punhos e não vence o Javali
    expect(await editItem(w.admin, ADMIN, 'stone-spear', { name: 'Lança de Pedra', type: 'RESOURCE', weightGrams: 2000 })).toEqual({
      ok: false,
      reason: 'INVALID_EDIT',
      details: ['criatura wild-boar: inalcançável a partir do personagem novo', 'receita leather-jerkin: inalcançável a partir do personagem novo'],
    });
    expect(w.uow.snapshot().items['stone-spear']).toMatchObject({ weaponDamage: 9 });
  });

  it('Editor de Itens: o peso conta o pior loot da caçada em andamento', async () => {
    // Lança 2000 + pior loot (1 couro + 2 carnes): com o couro a 1000, 2000 + 1000 + 1000 = 4000
    const w = world(4_000);
    await startHunt(w.hunt, { playerId: 'player-of-c1', characterId: 'c1', creatureId: 'wild-boar' });
    const hide = (weightGrams: number) => editItem(w.admin, ADMIN, 'boar-hide', { name: 'Couro de Javali', type: 'RESOURCE', weightGrams });
    expect(await hide(1_001)).toEqual({ ok: false, reason: 'WEIGHT_OVERFLOW' });
    expect(await hide(1_000)).toEqual({ ok: true });
  });
});
