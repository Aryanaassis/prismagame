import { editItem, editTile, readAudit, removeTile, verifyAudit, type Actor } from '../../src/application/admin';
import { objectBook } from '../../src/domain/object-life';
import { buildWorld } from '../support/world';

const ADMIN: Actor = { playerId: 'adm', role: 'admin' };
const PLAYER: Actor = { playerId: 'p', role: 'player' };

function world() {
  const w = buildWorld({
    tiles: [
      { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 5 } },
      { coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {} },
    ],
  });
  return { ...w, admin: { admin: w.uow, clock: w.clock } };
}

describe('Editor Cartográfico', () => {
  it('admin edita; a auditoria guarda antes e depois na mesma transação', async () => {
    const w = world();
    expect(await editTile(w.admin, ADMIN, { q: 1, r: 0 }, { terrain: 'MOUNTAIN', resources: { wood: 7 } })).toEqual({ ok: true });
    const audit = await readAudit(w.admin, ADMIN, 10);
    expect(audit).toEqual({
      ok: true,
      entries: [
        expect.objectContaining({
          actorPlayerId: 'adm',
          action: 'TILE_UPSERT',
          target: '1,0',
          before: { coord: { q: 1, r: 0 }, terrain: 'PLAINS', object: null, resources: {} },
          after: { coord: { q: 1, r: 0 }, terrain: 'MOUNTAIN', object: null, resources: { wood: 7 } },
          occurredAt: w.clock.now(),
        }),
      ],
    });
    expect(await verifyAudit(w.admin, ADMIN)).toEqual({ ok: true, intact: true, firstBrokenId: null });
  });

  it('admin põe e tira o objeto do hexágono (spec 008 FR-009); id fora do padrão é recusado', async () => {
    const w = world();
    expect(await editTile(w.admin, ADMIN, { q: 1, r: 0 }, { terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } })).toEqual({ ok: true });
    expect(await w.uow.runAdmin((s) => s.getTile({ q: 1, r: 0 }))).toEqual({ coord: { q: 1, r: 0 }, terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } });
    expect(await editTile(w.admin, ADMIN, { q: 1, r: 0 }, { terrain: 'FOREST', object: 'árvore', resources: {} })).toMatchObject({ ok: false, reason: 'INVALID_EDIT' });
  });

  it('trocar o objeto recalcula a hora de rebrota (spec 010 FR-007): toco ganha a hora, árvore perde', async () => {
    const w = world();
    const objects = objectBook([{ id: 'TREE', blocks: true, stock: { wood: 5 } }, { id: 'STUMP', blocks: false, stock: {}, regrowth: { into: 'TREE', afterMs: 1000 } }]);
    const admin = { ...w.admin, objects };
    expect(await editTile(admin, ADMIN, { q: 1, r: 0 }, { terrain: 'FOREST', object: 'STUMP', resources: {} })).toEqual({ ok: true });
    expect(w.uow.snapshot().regrowing['1,0']?.at).toBe(w.clock.now() + 1000);
    const audit = await readAudit(admin, ADMIN, 1);
    expect(audit.ok && audit.entries[0]?.after).toEqual({ coord: { q: 1, r: 0 }, terrain: 'FOREST', object: 'STUMP', resources: {}, regrowsAt: w.clock.now() + 1000 });
    expect(await editTile(admin, ADMIN, { q: 1, r: 0 }, { terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } })).toEqual({ ok: true });
    expect(w.uow.snapshot().regrowing).toEqual({});
  });

  it('jogador comum é barrado em toda operação de editor', async () => {
    const w = world();
    expect(await editTile(w.admin, PLAYER, { q: 0, r: 0 }, { terrain: 'X', resources: {} })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await removeTile(w.admin, PLAYER, { q: 1, r: 0 })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await editItem(w.admin, PLAYER, 'wood', { name: 'x', type: 'RESOURCE', weightGrams: 1 })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await readAudit(w.admin, PLAYER, 10)).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await verifyAudit(w.admin, PLAYER)).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });

  it('edição inválida não grava nem audita', async () => {
    const w = world();
    expect(await editTile(w.admin, ADMIN, { q: 0, r: 0 }, { terrain: 'FOREST', resources: { ouro: 1 } })).toEqual({
      ok: false,
      reason: 'INVALID_EDIT',
      details: ['recurso desconhecido: ouro'],
    });
    expect(await readAudit(w.admin, ADMIN, 10)).toEqual({ ok: true, entries: [] });
  });

  it('não apaga hexágono ocupado nem inexistente; apaga e audita o livre', async () => {
    const w = world();
    expect(await removeTile(w.admin, ADMIN, { q: 0, r: 0 })).toEqual({ ok: false, reason: 'TILE_OCCUPIED' });
    expect(await removeTile(w.admin, ADMIN, { q: 9, r: 9 })).toEqual({ ok: false, reason: 'TILE_NOT_FOUND' });
    expect(await removeTile(w.admin, ADMIN, { q: 1, r: 0 })).toEqual({ ok: true });
    expect(w.uow.snapshot().tiles['1,0']).toBeUndefined();
    const audit = await readAudit(w.admin, ADMIN, 10);
    expect(audit.ok && audit.entries[0]).toMatchObject({ action: 'TILE_DELETE', target: '1,0', after: null });
  });
});

describe('Editor de Itens', () => {
  it('cria ferramenta nova e audita', async () => {
    const w = world();
    expect(await editItem(w.admin, ADMIN, 'iron-axe', { name: '  Machado de Ferro ', type: 'TOOL', weightGrams: 2500, toolTag: 'axe' })).toEqual({ ok: true });
    const audit = await readAudit(w.admin, ADMIN, 10);
    expect(audit.ok && audit.entries[0]).toMatchObject({ action: 'ITEM_UPSERT', target: 'iron-axe', before: null, after: { name: 'Machado de Ferro', toolTag: 'axe' } });
  });

  it('recusa entrada inválida e peso que estouraria inventários', async () => {
    const w = world();
    expect(await editItem(w.admin, ADMIN, 'wood', { name: '', type: 'RESOURCE', weightGrams: 1 })).toMatchObject({ ok: false, reason: 'INVALID_EDIT' });
    // c1 tem 1 machado: 2000 g → 40000 g > 30000.
    expect(await editItem(w.admin, ADMIN, 'primitive-axe', { name: 'Machado', type: 'TOOL', weightGrams: 40_000, toolTag: 'axe' })).toEqual({ ok: false, reason: 'WEIGHT_OVERFLOW' });
    expect(await readAudit(w.admin, ADMIN, 10)).toEqual({ ok: true, entries: [] });
  });

  it('limite da auditoria é saneado (0..500)', async () => {
    const w = world();
    await editTile(w.admin, ADMIN, { q: 1, r: 0 }, { terrain: 'MOUNTAIN', resources: {} });
    expect(await readAudit(w.admin, ADMIN, -5)).toEqual({ ok: true, entries: [] });
    expect((await readAudit(w.admin, ADMIN, 10_000)).ok).toBe(true);
  });
});
