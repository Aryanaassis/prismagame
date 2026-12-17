/** Testes do Modo Admin ativável (DEC-109). */
import { MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { memorySeedFromContent } from '../../src/adapters/memory/seed-from-content';
import { ADMIN_TARGET_COINS, toggleAdminMode } from '../../src/application/admin-mode';
import { createCharacter } from '../../src/application/characters';
import { withCarryCapacity } from '../../src/application/carry';
import { transportCatalog } from '../../src/domain/transport';
import { MINI_ALPHA } from '../support/alpha';

describe('admin-mode (DEC-109)', () => {
  it('ativa modo admin concedendo moedas pelo livro-razão, skills 100.0 e todos os itens, e desativa limpando a flag', async () => {
    const uow = new MemoryUnitOfWork(memorySeedFromContent(MINI_ALPHA));
    const clock = { now: () => 1_000 };
    let seq = 0;
    const ids = { newId: () => `id-${++seq}` };
    const created = await createCharacter({ uow, ids, template: MINI_ALPHA.characterTemplate }, { playerId: 'p1', name: 'AdminHero' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const activeIds = new Set<string>();
    const on = await toggleAdminMode({ uow, clock, ids, content: MINI_ALPHA, activeIds }, {
      playerId: 'p1',
      characterId: created.characterId,
      enabled: true,
    });
    expect(on).toEqual({ ok: true, enabled: true, coins: ADMIN_TARGET_COINS });
    expect(activeIds.has(created.characterId)).toBe(true);

    const view = await uow.queries().getCharacter(created.characterId);
    expect(view?.coins).toBe(ADMIN_TARGET_COINS);
    // oito habilidades e teto de 7000 (IMM-003): o modo reparte por igual
    expect(view?.skills.every((s) => s.value === 875)).toBe(true);
    expect(view?.inventory['stone-hammer']).toBe(1);
    expect(view?.inventory['wood']).toBeGreaterThan(0);
    // os leves entram primeiro: os fragmentos de grimório cabem, e a magia se testa no sandbox
    expect(view?.inventory['grimoire-frag-forest']).toBeGreaterThanOrEqual(3);
    // spec 055 FR-005: o reforço cabe na capacidade (base + transporte), como o PostgreSQL exige da aplicação
    const capacity = withCarryCapacity(view!, transportCatalog(MINI_ALPHA.transports)).inventoryWeightMax;
    expect(view!.inventoryWeightCurrent).toBeLessThanOrEqual(capacity);

    const off = await toggleAdminMode({ uow, clock, ids, content: MINI_ALPHA, activeIds }, {
      playerId: 'p1',
      characterId: created.characterId,
      enabled: false,
    });
    expect(off).toEqual({ ok: true, enabled: false, coins: ADMIN_TARGET_COINS });
    expect(activeIds.has(created.characterId)).toBe(false);
  });

  it('a pé de propósito (spec 075): montaria e carroça voltam ao automático, e o reforço cabe na capacidade', async () => {
    const uow = new MemoryUnitOfWork(memorySeedFromContent(MINI_ALPHA));
    const ids = { newId: (() => { let n = 0; return () => `id-${++n}`; })() };
    const created = await createCharacter({ uow, ids, template: MINI_ALPHA.characterTemplate }, { playerId: 'p1', name: 'Andarilho' });
    if (!created.ok) throw new Error('sem personagem');
    await uow.run((s) => s.setLoadout(created.characterId, { mount: null, vehicle: null }));
    await toggleAdminMode({ uow, clock: { now: () => 1_000 }, ids, content: MINI_ALPHA, activeIds: new Set() }, { playerId: 'p1', characterId: created.characterId, enabled: true });
    const view = await uow.queries().getCharacter(created.characterId);
    expect(view!.loadout).toEqual({});
    expect(view!.inventoryWeightCurrent).toBeLessThanOrEqual(withCarryCapacity(view!, transportCatalog(MINI_ALPHA.transports)).inventoryWeightMax);
  });

  it('recusa ativação para personagem de outro jogador', async () => {
    const uow = new MemoryUnitOfWork(memorySeedFromContent(MINI_ALPHA));
    const clock = { now: () => 1_000 };
    let seq = 0;
    const ids = { newId: () => `id-${++seq}` };
    const created = await createCharacter({ uow, ids, template: MINI_ALPHA.characterTemplate }, { playerId: 'p1', name: 'OutroHero' });
    if (!created.ok) throw new Error('expected ok');
    const res = await toggleAdminMode({ uow, clock, ids, content: MINI_ALPHA, activeIds: new Set() }, {
      playerId: 'p2',
      characterId: created.characterId,
      enabled: true,
    });
    expect(res).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });
});
