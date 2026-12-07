/** Suíte de contrato da porta AdminStore: memória e PostgreSQL DEVEM concordar. */
import type { AdminUnitOfWork } from '../../src/application/admin-ports';
import type { MemoryWorldSeed } from '../../src/adapters/memory/memory-state';
import { characterSeed, WOOD } from '../support/world';

export type AdminFactory = (seed: MemoryWorldSeed) => Promise<AdminUnitOfWork>;

const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const C1 = '00000000-0000-4000-8000-0000000000c1';

const SEED: MemoryWorldSeed = {
  characters: [characterSeed(C1, { playerId: '00000000-0000-4000-8000-0000000000a1', inventory: { 'primitive-axe': 1, wood: 10 } })],
  tiles: [
    { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 10 } },
    { coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {} },
  ],
  resources: [WOOD],
  items: { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 } },
};

export function describeAdminStoreContract(name: string, factory: AdminFactory): void {
  describe(`contrato AdminStore — ${name}`, () => {
    let uow: AdminUnitOfWork;
    beforeEach(async () => {
      uow = await factory(SEED);
    });

    it('lê, cria, altera e apaga hexágonos', async () => {
      expect(await uow.runAdmin((s) => s.resourceIds())).toEqual(['wood']);
      expect(await uow.runAdmin((s) => s.getTile({ q: 0, r: 0 }))).toEqual({ coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 10 } });
      await uow.runAdmin((s) => s.upsertTile({ coord: { q: 5, r: 5 }, terrain: 'MOUNTAIN', resources: { wood: 3 } }));
      await uow.runAdmin((s) => s.upsertTile({ coord: { q: 0, r: 0 }, terrain: 'PLAINS', resources: {} }));
      expect(await uow.runAdmin((s) => s.getTile({ q: 5, r: 5 }))).toEqual({ coord: { q: 5, r: 5 }, terrain: 'MOUNTAIN', resources: { wood: 3 } });
      expect((await uow.runAdmin((s) => s.getTile({ q: 0, r: 0 })))?.terrain).toBe('PLAINS');
      await uow.runAdmin((s) => s.deleteTile({ q: 1, r: 0 }));
      expect(await uow.runAdmin((s) => s.getTile({ q: 1, r: 0 }))).toBeNull();
    });

    it('conta personagens num hexágono', async () => {
      expect(await uow.runAdmin((s) => s.countCharactersAt({ q: 0, r: 0 }))).toBe(1);
      expect(await uow.runAdmin((s) => s.countCharactersAt({ q: 1, r: 0 }))).toBe(0);
    });

    it('itens: cria, lê e altera peso recalculando inventários', async () => {
      expect(await uow.runAdmin((s) => s.getItem('wood'))).toMatchObject({ id: 'wood', weightGrams: 1000, toolTag: null });
      expect(await uow.runAdmin((s) => s.getItem('nada'))).toBeNull();
      expect(await uow.runAdmin((s) => s.upsertItem({ id: 'iron-axe', name: 'Machado de Ferro', type: 'TOOL', weightGrams: 2500, toolTag: 'axe' }))).toBe('OK');
      expect(await uow.runAdmin((s) => s.getItem('iron-axe'))).toEqual({ id: 'iron-axe', name: 'Machado de Ferro', type: 'TOOL', weightGrams: 2500, toolTag: 'axe' });

      // 10 madeiras: 2000 + 10×1500 = 17000 g (cabe em 30000).
      expect(await uow.runAdmin((s) => s.upsertItem({ id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1500, toolTag: null }))).toBe('OK');
      // 10 madeiras × 3000 + 2000 = 32000 g > 30000: recusado e nada muda.
      expect(await uow.runAdmin((s) => s.upsertItem({ id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 3000, toolTag: null }))).toBe('WEIGHT_OVERFLOW');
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
