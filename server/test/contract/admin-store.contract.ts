/** Suíte de contrato da porta AdminStore: memória e PostgreSQL DEVEM concordar. */
import type { AdminStore, AdminUnitOfWork } from '../../src/application/admin-ports';
import type { UnitOfWork } from '../../src/application/ports';
import { startCraft } from '../../src/application/start-craft';
import { startHunt } from '../../src/application/start-hunt';
import type { MemoryWorldSeed } from '../../src/adapters/memory/memory-state';
import { seededRng } from '../../src/domain/random';
import { BOAR, characterSeed, ManualClock, RecordingScheduler, ROUGH_AXE, WOOD } from '../support/world';

/** O jogo vem junto para pôr uma criação em andamento (o editor de itens a considera). */
export type AdminFactory = (seed: MemoryWorldSeed) => Promise<{ admin: AdminUnitOfWork; game: UnitOfWork }>;

const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const C1 = '00000000-0000-4000-8000-0000000000c1';
const C2 = '00000000-0000-4000-8000-0000000000c2';
const P2 = '00000000-0000-4000-8000-0000000000a2';

const SEED: MemoryWorldSeed = {
  characters: [
    characterSeed(C1, { playerId: '00000000-0000-4000-8000-0000000000a1', inventory: { 'primitive-axe': 1, wood: 10 } }),
    // artesão longe dos hexágonos que os testes de mapa contam
    characterSeed(C2, { playerId: P2, position: { q: 2, r: 0 }, inventory: { 'stone-hammer': 1, wood: 3 }, inventoryWeightMax: 6_000 }),
  ],
  tiles: [
    { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 10 } },
    { coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {} },
    { coord: { q: 2, r: 0 }, terrain: 'PLAINS', resources: {} },
  ],
  resources: [WOOD],
  items: { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, 'stone-hammer': { weightGrams: 1500, toolTag: 'hammer' }, wood: { weightGrams: 1000 } },
  recipes: [ROUGH_AXE],
};

let n = 0;
const ids = { newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
const craftDeps = (game: UnitOfWork) => ({ uow: game, clock: new ManualClock(), ids, scheduler: new RecordingScheduler(), rng: seededRng(1) });

export function describeAdminStoreContract(name: string, factory: AdminFactory): void {
  describe(`contrato AdminStore — ${name}`, () => {
    let uow: AdminUnitOfWork;
    let game: UnitOfWork;
    beforeEach(async () => {
      ({ admin: uow, game } = await factory(SEED));
    });

    it('moderação (spec 083): sanções em vigor, prisão e volta, busca, denúncias e o painel', async () => {
      const mod = <T>(fn: (m: AdminStore['moderation']) => Promise<T>) => uow.runAdmin((s) => fn(s.moderation));
      expect(await mod((m) => m.activeSanctions(1_000))).toEqual([]);
      await mod((m) => m.setSanction(C1, 'MUTE', 5_000));
      await mod((m) => m.setSanction(C2, 'FREEZE', 500));
      expect(await mod((m) => m.activeSanctions(1_000))).toEqual([{ characterId: C1, mutedUntil: 5_000 }]);
      expect(await mod((m) => m.sanctionsOf(C2))).toEqual({ frozenUntil: 500 });
      await mod((m) => m.setSanction(C1, 'MUTE', null));
      expect(await mod((m) => m.sanctionsOf(C1))).toEqual({});
      await mod((m) => m.setSanction(C2, 'JAIL', 2_000));
      await mod((m) => m.setJailFrom(C2, { q: 2, r: 0, level: 0 }));
      expect(await mod((m) => m.jailFrom(C2))).toEqual({ q: 2, r: 0, level: 0 });
      expect(await mod((m) => m.dueReleases(1_500, 10))).toEqual([]);
      expect(await mod((m) => m.dueReleases(2_000, 10))).toEqual([{ characterId: C2, from: { q: 2, r: 0, level: 0 } }]);
      const names = (await mod((m) => m.findCharacters('', 10))).map((c) => c.id);
      expect(names).toEqual(expect.arrayContaining([C1, C2]));
      expect(await mod((m) => m.character(C2))).toMatchObject({ id: C2, playerId: P2, position: { q: 2, r: 0 }, level: 0 });
      expect(await mod((m) => m.character('00000000-0000-4000-8000-0000000000ff'))).toBeNull();
      expect(await mod((m) => m.lastReport(C1, C2))).toBeNull();
      await mod((m) => m.addReport({ reporterId: C1, targetId: C2, reason: 'xingou', at: 10 }));
      await mod((m) => m.addReport({ reporterId: C1, targetId: C2, reason: 'de novo', at: 20 }));
      expect(await mod((m) => m.lastReport(C1, C2))).toBe(20);
      const open = await mod((m) => m.openReports(10));
      expect(open.map((r) => [r.reason, r.reporterId, r.targetId])).toEqual([['de novo', C1, C2], ['xingou', C1, C2]]);
      expect(await mod((m) => m.closeReport(open[0]!.id, ADMIN, 30))).toBe(true);
      expect(await mod((m) => m.closeReport(open[0]!.id, ADMIN, 31))).toBe(false);
      const metrics = await mod((m) => m.metrics(Date.now(), 10_000));
      expect(metrics).toMatchObject({ openReports: 1, unledgered: [], bigEntries24h: [], trades24h: { count: 0, volume: 0 } });
      expect(typeof metrics.moneySupply).toBe('number');
      expect(await mod((m) => m.recentEvents(C1, 5))).toEqual([]);
    });

    it('receitas: lê, cria, altera; grafo do conteúdo; criações em andamento por receita (spec 005 FR-015)', async () => {
      expect(await uow.runAdmin((s) => s.getRecipe('rough-axe'))).toEqual(ROUGH_AXE);
      expect(await uow.runAdmin((s) => s.getRecipe('nada'))).toBeNull();
      await uow.runAdmin((s) => s.upsertRecipe({ ...ROUGH_AXE, id: 'axe-2', name: 'Machado Duplo', inputs: { wood: 4 }, requiredToolTag: null }));
      await uow.runAdmin((s) => s.upsertRecipe({ ...ROUGH_AXE, baseTimeMs: 4_000 }));
      expect(await uow.runAdmin((s) => s.getRecipe('axe-2'))).toEqual({ ...ROUGH_AXE, id: 'axe-2', name: 'Machado Duplo', inputs: { wood: 4 }, requiredToolTag: null });
      // spec 054 FR-002: a estação vai e volta; sem ela, o campo não aparece
      await uow.runAdmin((s) => s.upsertRecipe({ ...ROUGH_AXE, id: 'axe-3', station: 'FORGE' }));
      expect(await uow.runAdmin((s) => s.getRecipe('axe-3'))).toEqual({ ...ROUGH_AXE, id: 'axe-3', station: 'FORGE' });
      await uow.runAdmin((s) => s.upsertRecipe({ ...ROUGH_AXE, id: 'axe-3' }));
      expect(await uow.runAdmin((s) => s.getRecipe('axe-3'))).toEqual({ ...ROUGH_AXE, id: 'axe-3' });

      const graph = await uow.runAdmin((s) => s.contentGraph());
      expect(graph.skillIds).toEqual(['crafting', 'woodcutting']);
      expect(graph.items).toEqual([
        { id: 'primitive-axe', toolTag: 'axe' },
        { id: 'stone-hammer', toolTag: 'hammer' },
        { id: 'wood', toolTag: null },
      ]);
      expect(graph.resources.map((r) => r.id)).toEqual(['wood']);
      expect(graph.recipes.map((r) => [r.id, r.baseTimeMs])).toEqual([
        ['axe-2', 8_000],
        ['axe-3', 8_000],
        ['rough-axe', 4_000],
      ]);

      expect(await uow.runAdmin((s) => s.countActiveCrafts('rough-axe'))).toBe(0);
      expect(await startCraft(craftDeps(game), { playerId: P2, characterId: C2, recipeId: 'rough-axe' })).toMatchObject({ ok: true });
      expect(await uow.runAdmin((s) => s.countActiveCrafts('rough-axe'))).toBe(1);
      expect(await uow.runAdmin((s) => s.countActiveCrafts('axe-2'))).toBe(0);
      // a trilha aceita a ação nova (migração 012 no PostgreSQL)
      await uow.runAdmin((s) => s.appendAudit({ actorPlayerId: ADMIN, action: 'RECIPE_UPSERT', target: 'axe-2', before: null, after: { id: 'axe-2' }, occurredAt: 1 }));
      expect((await uow.runAdmin((s) => s.listAudit(1)))[0]).toMatchObject({ action: 'RECIPE_UPSERT', target: 'axe-2' });
    });

    it('item: o peso conta o pior caso da criação em andamento (entrega ou devolução)', async () => {
      await startCraft(craftDeps(game), { playerId: P2, characterId: C2, recipeId: 'rough-axe' });
      // C2 (máximo 6000): martelo 1500 + 1 madeira 1000 depois de retirar 2; entregar o machado soma o peso dele.
      const axe = (weightGrams: number) => uow.runAdmin((s) => s.upsertItem({ id: 'primitive-axe', name: 'Machado', type: 'TOOL', weightGrams, toolTag: 'axe', toolSpeed: null }));
      expect(await axe(3_600)).toBe('WEIGHT_OVERFLOW');
      expect(await axe(3_500)).toBe('OK');
      // com o machado leve, pesa mais devolver 2 madeiras: 1500 + madeira + 2 × madeira
      expect(await axe(0)).toBe('OK');
      const wood = (weightGrams: number) => uow.runAdmin((s) => s.upsertItem({ id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams, toolTag: null, toolSpeed: null }));
      expect(await wood(1_600)).toBe('WEIGHT_OVERFLOW');
      expect(await wood(1_500)).toBe('OK');
    });

    it('lê, cria, altera e apaga hexágonos', async () => {
      expect(await uow.runAdmin((s) => s.resourceIds())).toEqual(['wood']);
      expect(await uow.runAdmin((s) => s.getTile({ q: 0, r: 0 }))).toEqual({ coord: { q: 0, r: 0 }, terrain: 'FOREST', object: null, resources: { wood: 10 } });
      await uow.runAdmin((s) => s.upsertTile({ coord: { q: 5, r: 5 }, terrain: 'MOUNTAIN', object: 'TREE', resources: { wood: 3 } }));
      await uow.runAdmin((s) => s.upsertTile({ coord: { q: 0, r: 0 }, terrain: 'PLAINS', object: null, resources: {} }));
      expect(await uow.runAdmin((s) => s.getTile({ q: 5, r: 5 }))).toEqual({ coord: { q: 5, r: 5 }, terrain: 'MOUNTAIN', object: 'TREE', resources: { wood: 3 } });
      expect((await uow.runAdmin((s) => s.getTile({ q: 0, r: 0 })))?.terrain).toBe('PLAINS');
      await uow.runAdmin((s) => s.deleteTile({ q: 1, r: 0 }));
      expect(await uow.runAdmin((s) => s.getTile({ q: 1, r: 0 }))).toBeNull();
    });

    it('a hora de rebrota gravada pelo editor vale para o renascimento; nula, apaga (spec 010 FR-007)', async () => {
      await uow.runAdmin((s) => s.upsertTile({ coord: { q: 5, r: 5 }, terrain: 'FOREST', object: 'STUMP', resources: {}, regrowsAt: 500 }));
      expect(await game.run((s) => s.lockDueRegrowths(500, 10))).toEqual([{ coord: { q: 5, r: 5 }, level: 0, object: 'STUMP', resources: {}, occupied: false }]);
      await uow.runAdmin((s) => s.upsertTile({ coord: { q: 5, r: 5 }, terrain: 'FOREST', object: 'TREE', resources: { wood: 5 }, regrowsAt: null }));
      expect(await game.run((s) => s.lockDueRegrowths(500, 10))).toEqual([]);
      await uow.runAdmin((s) => s.upsertTile({ coord: { q: 1, r: 0 }, terrain: 'FOREST', object: 'STUMP', resources: {}, regrowsAt: 1 }));
      await uow.runAdmin((s) => s.deleteTile({ q: 1, r: 0 }));
      expect(await game.run((s) => s.lockDueRegrowths(500, 10))).toEqual([]);
    });

    it('conta personagens num hexágono', async () => {
      expect(await uow.runAdmin((s) => s.countCharactersAt({ q: 0, r: 0 }))).toBe(1);
      expect(await uow.runAdmin((s) => s.countCharactersAt({ q: 1, r: 0 }))).toBe(0);
    });

    it('item com arma e armadura: grava, lê, troca e limpa (spec 006 FR-009)', async () => {
      const armed: MemoryWorldSeed = {
        ...SEED,
        characters: [characterSeed(C1, { playerId: '00000000-0000-4000-8000-0000000000a1', inventory: { 'stone-spear': 1 } })],
        items: { ...SEED.items, 'stone-spear': { weightGrams: 2000, weaponDamage: 8, weaponAttribute: 'dexterity' } },
      };
      const { admin, game: world } = await factory(armed);
      expect(await admin.runAdmin((s) => s.getItem('stone-spear'))).toMatchObject({ weaponDamage: 8, weaponAttribute: 'dexterity' });
      const spear = { id: 'stone-spear', name: 'Lança de Pedra', type: 'WEAPON', weightGrams: 2200, toolTag: null, toolSpeed: null };
      expect(await admin.runAdmin((s) => s.upsertItem({ ...spear, weaponDamage: 9, weaponAttribute: 'strength' }))).toBe('OK');
      expect(await admin.runAdmin((s) => s.getItem('stone-spear'))).toEqual({ ...spear, weaponDamage: 9, weaponAttribute: 'strength' });
      expect((await world.run((s) => s.gearOf(C1))).weapons).toEqual([{ itemId: 'stone-spear', damage: 9, attribute: 'strength', quality: 'COMMON' }]);
      // o editor manda o item inteiro: sem os campos, deixa de ser arma
      expect(await admin.runAdmin((s) => s.upsertItem({ ...spear, type: 'ARMOR', armorValue: 40 }))).toBe('OK');
      expect(await admin.runAdmin((s) => s.getItem('stone-spear'))).toEqual({ ...spear, type: 'ARMOR', armorValue: 40 });
      expect(await world.run((s) => s.gearOf(C1))).toEqual({ weapons: [], armors: [{ itemId: 'stone-spear', armor: 40, quality: 'COMMON' }] });
      const graph = await admin.runAdmin((s) => s.contentGraph());
      expect(graph.items.find((i) => i.id === 'stone-spear')).toEqual({ id: 'stone-spear', toolTag: null, armorValue: 40 });
    });

    it('criaturas: lê, cria, altera; grafo do conteúdo; caçadas em andamento; o peso conta o pior loot (spec 006 FR-014)', async () => {
      const hunting: MemoryWorldSeed = {
        ...SEED,
        // C1 caça o Javali (pior loot: 1 couro + 2 carnes) com máximo 6000: madeira 1000 + 1500 de loot
        characters: [characterSeed(C1, { playerId: '00000000-0000-4000-8000-0000000000a1', inventory: { wood: 1 }, inventoryWeightMax: 6_000 })],
        items: { ...SEED.items, 'boar-hide': { weightGrams: 500 }, 'raw-meat': { weightGrams: 500 } },
        creatures: [BOAR],
      };
      const { admin, game: world } = await factory(hunting);
      expect(await admin.runAdmin((s) => s.getCreature('wild-boar'))).toEqual(BOAR);
      expect(await admin.runAdmin((s) => s.getCreature('nada'))).toBeNull();
      await admin.runAdmin((s) => s.upsertCreature({ ...BOAR, id: 'boar-2', name: 'Javali Velho', biomes: ['PLAINS', 'FOREST'] }));
      await admin.runAdmin((s) => s.upsertCreature({ ...BOAR, health: 30 }));
      expect(await admin.runAdmin((s) => s.getCreature('boar-2'))).toEqual({ ...BOAR, id: 'boar-2', name: 'Javali Velho', biomes: ['PLAINS', 'FOREST'] });
      expect((await admin.runAdmin((s) => s.contentGraph())).creatures?.map((c) => [c.id, c.health])).toEqual([
        ['boar-2', 40],
        ['wild-boar', 30],
      ]);

      expect(await admin.runAdmin((s) => s.countActiveHunts('wild-boar'))).toBe(0);
      const hunt = { uow: world, clock: new ManualClock(), ids, scheduler: new RecordingScheduler(), combat: { attackSkillId: 'combat', defenseSkillId: 'defense' } };
      expect(await startHunt(hunt, { playerId: '00000000-0000-4000-8000-0000000000a1', characterId: C1, creatureId: 'wild-boar' })).toMatchObject({ ok: true });
      expect(await admin.runAdmin((s) => s.countActiveHunts('wild-boar'))).toBe(1);
      expect(await admin.runAdmin((s) => s.countActiveHunts('boar-2'))).toBe(0);
      // 1000 de madeira + couro + 2 carnes: com a carne a 2000, 1000 + 500 + 4000 = 5500 cabe; a 2300, 6100 não
      const meat = (weightGrams: number) => admin.runAdmin((s) => s.upsertItem({ id: 'raw-meat', name: 'Carne Crua', type: 'CONSUMABLE', weightGrams, toolTag: null, toolSpeed: null }));
      expect(await meat(2_300)).toBe('WEIGHT_OVERFLOW');
      expect(await meat(2_000)).toBe('OK');
      // a trilha aceita a ação nova (migração 015 no PostgreSQL)
      await admin.runAdmin((s) => s.appendAudit({ actorPlayerId: ADMIN, action: 'CREATURE_UPSERT', target: 'boar-2', before: null, after: { id: 'boar-2' }, occurredAt: 1 }));
      expect((await admin.runAdmin((s) => s.listAudit(1)))[0]).toMatchObject({ action: 'CREATURE_UPSERT', target: 'boar-2' });
    });

    it('itens: cria, lê e altera peso recalculando inventários', async () => {
      expect(await uow.runAdmin((s) => s.getItem('wood'))).toMatchObject({ id: 'wood', weightGrams: 1000, toolTag: null });
      expect(await uow.runAdmin((s) => s.getItem('nada'))).toBeNull();
      expect(await uow.runAdmin((s) => s.upsertItem({ id: 'iron-axe', name: 'Machado de Ferro', type: 'TOOL', weightGrams: 2500, toolTag: 'axe', toolSpeed: 1.3 }))).toBe('OK');
      // a velocidade da ferramenta (spec 005 Q11) sobrevive à ida e volta
      expect(await uow.runAdmin((s) => s.getItem('iron-axe'))).toEqual({ id: 'iron-axe', name: 'Machado de Ferro', type: 'TOOL', weightGrams: 2500, toolTag: 'axe', toolSpeed: 1.3 });
      expect((await uow.runAdmin((s) => s.getItem('wood')))?.toolSpeed).toBeNull();

      // 10 madeiras: 2000 + 10×1500 = 17000 g (cabe em 30000).
      expect(await uow.runAdmin((s) => s.upsertItem({ id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1500, toolTag: null, toolSpeed: null }))).toBe('OK');
      // 10 madeiras × 3000 + 2000 = 32000 g > 30000: recusado e nada muda.
      expect(await uow.runAdmin((s) => s.upsertItem({ id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 3000, toolTag: null, toolSpeed: null }))).toBe('WEIGHT_OVERFLOW');
      expect((await uow.runAdmin((s) => s.getItem('wood')))?.weightGrams).toBe(1500);
    });

    it('cadeia de hash: vazia é íntegra; o elo depende de toda a entrada (antes/depois inclusos)', async () => {
      expect(await uow.runAdmin((s) => s.verifyAuditChain())).toBeNull();
      const base = { actorPlayerId: ADMIN, action: 'ITEM_UPSERT' as const, target: 'wood', occurredAt: 5_000 };
      await uow.runAdmin((s) => s.appendAudit({ ...base, before: { weightGrams: 1000, name: 'Madeira' }, after: { name: 'Madeira', weightGrams: 1500 } }));
      await uow.runAdmin((s) => s.appendAudit({ ...base, before: null, after: null }));
      const [second, first] = await uow.runAdmin((s) => s.listAudit(2));
      expect(first!.hash).not.toBe(second!.hash);
      expect(await uow.runAdmin((s) => s.verifyAuditChain())).toBeNull();
    });

    it('auditoria: append-only, mais recente primeiro, limite respeitado (inclusive 0)', async () => {
      const entry = (target: string, occurredAt: number) => ({ actorPlayerId: ADMIN, action: 'TILE_UPSERT' as const, target, before: null, after: { terrain: 'X' }, occurredAt });
      await uow.runAdmin(async (s) => {
        await s.appendAudit(entry('a', 1_000));
        await s.appendAudit(entry('b', 2_000));
        await s.appendAudit(entry('c', 3_000));
      });
      const latest = await uow.runAdmin((s) => s.listAudit(2));
      expect(latest.map((r) => [r.target, r.occurredAt, r.actorPlayerId, r.after])).toEqual([
        ['c', 3_000, ADMIN, { terrain: 'X' }],
        ['b', 2_000, ADMIN, { terrain: 'X' }],
      ]);
      expect(latest[0]!.id).toBeGreaterThan(latest[1]!.id);
      expect(await uow.runAdmin((s) => s.listAudit(0))).toEqual([]);
      expect(latest[0]!.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(latest[0]!.hash).not.toBe(latest[1]!.hash);
      expect(await uow.runAdmin((s) => s.verifyAuditChain())).toBeNull();
    });
  });
}
