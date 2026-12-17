/** Testes de fluxo completo do Sistema de Magias (spec 046 SC-001; DEC-110). */
import { MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { memorySeedFromContent } from '../../src/adapters/memory/seed-from-content';
import { createCharacter } from '../../src/application/characters';
import { assembleGrimoire, awakenSupreme, bindTome, castSpell, viewMagic } from '../../src/application/magic';
import { GRIMOIRES } from '../../src/domain/magic';
import { seededRng } from '../../src/domain/random';
import { MINI_ALPHA } from '../support/alpha';

describe('magic flow (spec 046)', () => {
  it('nasce sem magias; monta grimórios com fragmentos, encaderna tomos, desperta supremo e conjura com dreno vital e contramedida', async () => {
    const uow = new MemoryUnitOfWork(memorySeedFromContent(MINI_ALPHA));
    const clock = { now: () => 10_000 };
    let seq = 0;
    const ids = { newId: () => `m-${++seq}` };
    const deps = { uow, clock, ids, rng: seededRng(42) };

    const created = await createCharacter({ uow, ids, template: MINI_ALPHA.characterTemplate }, { playerId: 'p1', name: 'Arcanista' });
    if (!created.ok) throw new Error('expected ok');
    const cid = created.characterId;

    // 1. Nasce sem magias conhecidas
    const initial = await viewMagic(deps, 'p1', cid);
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;
    expect(initial.data.spells.every((s) => !s.learned)).toBe(true);

    // 2. Concede 3 fragmentos de cada grimório, os das três conjurações (um cada, DEC-115) + 1 Cálice de Âmbar + 1 Selo de Preservação
    await uow.run((store) => store.changeInventory(cid, {
      remove: [],
      add: [
        ...GRIMOIRES.map((g) => ({ itemId: g.fragmentItemId, quality: 'COMMON' as const, quantity: g.id === 'grimoire-depths' ? 5 : g.id === 'grimoire-forest' ? 4 : 3 })),
        { itemId: 'amber-chalice', quality: 'COMMON', quantity: 1 },
        { itemId: 'preservation-seal', quality: 'COMMON', quantity: 1 },
      ],
    }));

    // 3. Monta todos os 6 grimórios
    for (const g of GRIMOIRES) {
      const r = await assembleGrimoire(deps, 'p1', cid, g.id);
      expect(r.ok).toBe(true);
    }

    // 4. Encaderna os 3 tomos e desperta as magias supremas
    expect((await bindTome(deps, 'p1', cid, 'tome-wilds')).ok).toBe(true);
    expect((await bindTome(deps, 'p1', cid, 'tome-elements')).ok).toBe(true);
    expect((await bindTome(deps, 'p1', cid, 'tome-twilight')).ok).toBe(true);
    expect((await awakenSupreme(deps, 'p1', cid)).ok).toBe(true);

    // 5. Conjura sem contramedida: drena HP e ganha skill da magia
    const cast1 = await castSpell(deps, { playerId: 'p1', characterId: cid, spellId: 'thorn-bind' });
    expect(cast1.ok).toBe(true);
    if (!cast1.ok) return;
    // a mana paga metade do preço (spec 073)
    expect([cast1.data.healthDrained, cast1.data.manaSpent, cast1.data.healthRemaining]).toEqual([5, 5, 95]);
    const after = await viewMagic(deps, 'p1', cid);
    expect(after).toMatchObject({ data: { mana: { current: 95, max: 100, share: 0.5 } } });

    // 6. Conjura Magia Suprema com Cálice de Âmbar: anula 100% do dreno de HP (mas sofre dreno permanente de Constituição)
    const cast2 = await castSpell(deps, { playerId: 'p1', characterId: cid, spellId: 'crimson-eclipse', mitigationItemId: 'amber-chalice' });
    expect(cast2.ok).toBe(true);
    if (!cast2.ok) return;
    expect(cast2.data.healthDrained).toBe(0);
    expect(cast2.data.statDrain?.expiresAt).toBeNull();

    // 7. Conjura com Selo de Preservação: bloqueia o dreno permanente de atributo; sem mana, o corpo paga tudo
    await uow.run((s) => s.setVitals(cid, { mana: { current: 0, max: 100, updatedAt: clock.now() } }));
    const cast3 = await castSpell(deps, { playerId: 'p1', characterId: cid, spellId: 'crimson-eclipse', mitigationItemId: 'preservation-seal' });
    expect(cast3.ok).toBe(true);
    if (!cast3.ok) return;
    expect(cast3.data.statDrain).toBeNull();
    expect([cast3.data.manaSpent, cast3.data.healthDrained > 30]).toEqual([0, true]);

    // sem fragmento, o treino também é recusado (spec 060)
    expect(await castSpell(deps, { playerId: 'p1', characterId: cid, spellId: 'thorn-bind' })).toEqual({ ok: false, reason: 'MISSING_FRAGMENT' });

    // 8. O que já foi desbloqueado não se desbloqueia de novo; outro jogador e personagem inexistente são recusados
    expect(await assembleGrimoire(deps, 'p1', cid, GRIMOIRES[0]!.id)).toEqual({ ok: false, reason: 'ALREADY_UNLOCKED' });
    expect(await bindTome(deps, 'p1', cid, 'tome-wilds')).toEqual({ ok: false, reason: 'ALREADY_UNLOCKED' });
    expect(await awakenSupreme(deps, 'p1', cid)).toEqual({ ok: false, reason: 'ALREADY_UNLOCKED' });
    for (const [player, id, reason] of [['p2', cid, 'FORBIDDEN'], ['p1', 'ninguem', 'CHARACTER_NOT_FOUND']] as const) {
      expect(await viewMagic(deps, player, id)).toEqual({ ok: false, reason });
      expect(await assembleGrimoire(deps, player, id, GRIMOIRES[0]!.id)).toEqual({ ok: false, reason });
      expect(await bindTome(deps, player, id, 'tome-wilds')).toEqual({ ok: false, reason });
      expect(await awakenSupreme(deps, player, id)).toEqual({ ok: false, reason });
      expect(await castSpell(deps, { playerId: player, characterId: id, spellId: 'thorn-bind' })).toEqual({ ok: false, reason });
    }
  });
});
