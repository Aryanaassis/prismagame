/**
 * Tesouraria do clã e manutenção semanal (spec 022 I4, SC-003): depósito, saque, atraso bloqueando recrutamento,
 * quitação automática no depósito, idempotência por semana e conservação da moeda em 2.000 movimentos sorteados.
 */
import { UPKEEP_PER_MEMBER, upkeepWeekOf } from '../../src/domain/clan';
import { seededRng } from '../../src/domain/random';
import { answerApplication, applyToClan, foundClan, inviteToClan, setRecruitment } from '../../src/application/clans';
import { chargeClanUpkeep, depositToTreasury, withdrawFromTreasury } from '../../src/application/clan-treasury';
import { buildWorld, characterSeed } from '../support/world';

const WEEK_MS = 7 * 86_400_000;
const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });

describe('tesouraria do clã e manutenção semanal (spec 022 I4)', () => {
  it('cenário da spec: manutenção sem saldo põe em atraso e bloqueia convite e candidatura até o depósito quitar', async () => {
    const w = buildWorld({
      characters: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map((id) => characterSeed(id, { coins: 500 })),
      tiles: [{ coord: { q: 0, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} }],
    });
    w.clock.advance(10 * WEEK_MS);
    const founded = await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORLA' });
    const clanId = founded.ok ? founded.clanId! : '';
    expect(await setRecruitment(w.deps, { ...as('c1'), open: true })).toEqual({ ok: true, clanId });
    for (const id of ['c2', 'c3', 'c4', 'c5']) {
      expect((await applyToClan(w.deps, { ...as(id), clanId, message: 'Oi' })).ok).toBe(true);
      expect((await answerApplication(w.deps, { ...as('c1'), targetCharacterId: id, accept: true })).ok).toBe(true);
    }
    // 5 membros, 40 moedas na tesouraria
    expect(await depositToTreasury(w.deps, { ...as('c1'), amount: 40 })).toEqual({ ok: true, clanId });
    expect(w.uow.snapshot().clans[clanId]).toMatchObject({ treasury: 40, arrears: 0 });
    // mesma semana: idempotente (não cobra)
    expect(await chargeClanUpkeep(w.deps)).toEqual({ checked: 0, paid: 0, inArrears: 0 });
    // vira a semana: 5 × 20 = 100 > 40 → tesouraria intacta (40), arrears = 100
    w.clock.advance(WEEK_MS);
    expect(await chargeClanUpkeep(w.deps)).toEqual({ checked: 1, paid: 0, inArrears: 1 });
    expect(await chargeClanUpkeep(w.deps)).toEqual({ checked: 0, paid: 0, inArrears: 0 });
    expect(w.uow.snapshot().clans[clanId]).toMatchObject({ treasury: 40, arrears: 5 * UPKEEP_PER_MEMBER });
    // em atraso: convite, aceite de candidatura e saque recusados com CLAN_IN_ARREARS
    expect(await inviteToClan(w.deps, { ...as('c1'), targetName: 'c6' })).toEqual({ ok: false, reason: 'CLAN_IN_ARREARS' });
    expect((await applyToClan(w.deps, { ...as('c6'), clanId, message: 'Quero entrar' })).ok).toBe(true);
    expect(await answerApplication(w.deps, { ...as('c1'), targetCharacterId: 'c6', accept: true })).toEqual({ ok: false, reason: 'CLAN_IN_ARREARS' });
    expect(await withdrawFromTreasury(w.deps, { ...as('c1'), targetCharacterId: 'c2', amount: 10 })).toEqual({ ok: false, reason: 'CLAN_IN_ARREARS' });
    // depósito de 60 cobre a dívida (40 + 60 = 100 → paga 100, sobra 0, arrears = 0)
    expect(await depositToTreasury(w.deps, { ...as('c2'), amount: 60 })).toEqual({ ok: true, clanId });
    expect(w.uow.snapshot().clans[clanId]).toMatchObject({ treasury: 0, arrears: 0 });
    expect(await answerApplication(w.deps, { ...as('c1'), targetCharacterId: 'c6', accept: true })).toEqual({ ok: true, clanId });
  });

  it('saque exige permissão TREASURY, saldo e membro; recusas cobertas; trilha registrada', async () => {
    const w = buildWorld({
      characters: ['c1', 'c2', 'c3'].map((id) => characterSeed(id, { coins: 300 })),
      tiles: [{ coord: { q: 0, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} }],
    });
    w.clock.advance(10 * WEEK_MS);
    const founded = await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORLA' });
    const clanId = founded.ok ? founded.clanId! : '';
    expect((await setRecruitment(w.deps, { ...as('c1'), open: true })).ok).toBe(true);
    expect((await applyToClan(w.deps, { ...as('c2'), clanId, message: 'Oi' })).ok).toBe(true);
    expect((await answerApplication(w.deps, { ...as('c1'), targetCharacterId: 'c2', accept: true })).ok).toBe(true);

    expect(await depositToTreasury(w.deps, { ...as('c1'), amount: 0 })).toEqual({ ok: false, reason: 'INVALID_AMOUNT' });
    expect(await depositToTreasury(w.deps, { ...as('c3'), amount: 10 })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(await depositToTreasury(w.deps, { ...as('c1'), amount: 999 })).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    expect(await depositToTreasury(w.deps, { ...as('c1'), amount: 100 })).toEqual({ ok: true, clanId });

    expect(await withdrawFromTreasury(w.deps, { ...as('c1'), targetCharacterId: 'c2', amount: -5 })).toEqual({ ok: false, reason: 'INVALID_AMOUNT' });
    expect(await withdrawFromTreasury(w.deps, { ...as('c3'), targetCharacterId: 'c2', amount: 10 })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(await withdrawFromTreasury(w.deps, { ...as('c2'), targetCharacterId: 'c2', amount: 10 })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await withdrawFromTreasury(w.deps, { ...as('c1'), targetCharacterId: 'c3', amount: 10 })).toEqual({ ok: false, reason: 'TARGET_NOT_FOUND' });
    expect(await withdrawFromTreasury(w.deps, { ...as('c1'), targetCharacterId: 'c2', amount: 150 })).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    expect(await withdrawFromTreasury(w.deps, { ...as('c1'), targetCharacterId: 'c2', amount: 40 })).toEqual({ ok: true, clanId });
    expect(w.uow.snapshot().clans[clanId]!.treasury).toBe(60);
    expect(w.uow.snapshot().characters.c2!.coins).toBe(340);
    expect(w.uow.snapshot().audit.filter((a) => a.action === 'CLAN_TREASURY')).toHaveLength(2);
    // manutenção com saldo suficiente paga direto
    w.clock.advance(WEEK_MS);
    expect(await chargeClanUpkeep(w.deps)).toEqual({ checked: 1, paid: 1, inArrears: 0 });
    expect(w.uow.snapshot().clans[clanId]).toMatchObject({ treasury: 20, arrears: 0, lastUpkeepWeek: upkeepWeekOf(w.deps.clock.now()) });
  });

  it('SC-003: conservação da moeda em 2.000 movimentos sorteados (depósito, saque e manutenção)', async () => {
    const startCoins = 50_000;
    const w = buildWorld({
      characters: ['c1', 'c2', 'c3'].map((id) => characterSeed(id, { coins: startCoins })),
      tiles: [{ coord: { q: 0, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} }],
    });
    w.clock.advance(100 * WEEK_MS);
    const founded = await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORLA' });
    const clanId = founded.ok ? founded.clanId! : '';
    expect((await setRecruitment(w.deps, { ...as('c1'), open: true })).ok).toBe(true);
    for (const id of ['c2', 'c3']) {
      expect((await applyToClan(w.deps, { ...as(id), clanId, message: 'Oi' })).ok).toBe(true);
      expect((await answerApplication(w.deps, { ...as('c1'), targetCharacterId: id, accept: true })).ok).toBe(true);
    }

    const rng = seededRng(20261210);
    const members = ['c1', 'c2', 'c3'];
    for (let step = 0; step < 2_000; step++) {
      const roll = rng.next();
      if (roll < 0.45) {
        const who = members[Math.floor(rng.next() * members.length)]!;
        const amount = 1 + Math.floor(rng.next() * 120);
        await depositToTreasury(w.deps, { ...as(who), amount });
      } else if (roll < 0.85) {
        const target = members[Math.floor(rng.next() * members.length)]!;
        const amount = 1 + Math.floor(rng.next() * 100);
        await withdrawFromTreasury(w.deps, { ...as('c1'), targetCharacterId: target, amount });
      } else {
        w.clock.advance(WEEK_MS);
        await chargeClanUpkeep(w.deps);
      }
    }

    const snap = w.uow.snapshot();
    // 1) cada personagem fecha exatamente com o seu livro-razão
    for (const id of members) {
      const delta = snap.ledger.filter((e) => e.characterId === id).reduce((acc, e) => acc + e.delta, 0);
      expect(startCoins + delta).toBe(snap.characters[id]!.coins);
      expect(snap.characters[id]!.coins).toBeGreaterThanOrEqual(0);
    }
    // 2) a tesouraria do clã fecha exatamente com o extrato da tesouraria
    const treasuryDelta = (snap.clanTreasuryLog[clanId] ?? []).reduce((acc, e) => acc + e.delta, 0);
    expect(treasuryDelta).toBe(snap.clans[clanId]!.treasury);
    expect(snap.clans[clanId]!.treasury).toBeGreaterThanOrEqual(0);
    // 3) conservação global: saldo inicial total - taxa de fundação (100) - manutenções pagas = saldos + tesouraria
    const upkeepPaid = (snap.clanTreasuryLog[clanId] ?? []).filter((e) => e.kind === 'UPKEEP').reduce((acc, e) => acc - e.delta, 0);
    const totalChars = members.reduce((acc, id) => acc + snap.characters[id]!.coins, 0);
    expect(totalChars + snap.clans[clanId]!.treasury).toBe(members.length * startCoins - 100 - upkeepPaid);
  });
});
