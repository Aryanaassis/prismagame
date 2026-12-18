/** Spec 083: o Painel do Guardião e o Cetro da Justiça pelos casos de uso, com os adaptadores em memória. */
import { MemoryIdentityUnitOfWork } from '../../src/adapters/memory/memory-identity';
import { createSanctionGate } from '../../src/adapters/http/moderation-gate';
import { closeReport, dashboard, endPlayer, inspect, lift, releaseDue, reportPlayer, sanction, searchCharacters, summon } from '../../src/application/moderation';
import { startMove } from '../../src/application/start-move';
import { ManualClock, buildWorld, characterSeed } from '../support/world';

const GUARD = { playerId: 'p-guard', role: 'admin' as const };
const PLAYER = { playerId: 'p-bia', role: 'player' as const };
const WALK = { moveTimeMs: 1000, climbTimeMs: 1000, biomes: new Map(), objects: new Map() };

async function world() {
  const w = buildWorld({ characters: [characterSeed('bia', { playerId: 'p-bia', position: { q: 0, r: 0 } }), characterSeed('guarda', { playerId: 'p-guard', position: { q: 3, r: 0 } }), characterSeed('ana', { playerId: 'p-ana', position: { q: 1, r: 0 } })], tiles: [-2, -1, 0, 1, 2, 3, 4].map((q) => ({ coord: { q, r: 0 }, resources: {} })) });
  const identity = new MemoryIdentityUnitOfWork();
  await identity.run(async (s) => { await s.insertPlayer({ id: 'p-bia', email: 'bia@b.co', passwordHash: 'h' }); await s.insertSession({ id: 's1', playerId: 'p-bia', tokenHash: 'tok', createdAt: 0, expiresAt: 9e15 }); });
  const clock = new ManualClock(1_000_000);
  const events: string[] = [];
  const deps = { admin: w.uow, clock, uow: w.uow, ids: w.deps.ids, identity, jail: { q: 4, r: 0, level: 0 }, onSanctions: () => events.push('sanções'), onPlayerEnded: (p: string) => events.push(`fim:${p}`) };
  return { ...w, deps, identity, clock, events };
}
const char = (w: Awaited<ReturnType<typeof world>>, id: string) => w.uow.snapshot().characters[id]!;

describe('Cetro da Justiça (spec 083)', () => {
  it('só o Guardião; a confirmação é o nome digitado; motivo e prazo válidos', async () => {
    const w = await world();
    const mute = { kind: 'MUTE' as const, minutes: 10, reason: 'ofensas', confirm: 'bia' };
    expect(await sanction(w.deps, PLAYER, 'bia', mute)).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await sanction(w.deps, GUARD, 'bia', { ...mute, confirm: 'ana' })).toEqual({ ok: false, reason: 'NOT_CONFIRMED' });
    expect(await sanction(w.deps, GUARD, 'bia', { ...mute, minutes: 0 })).toEqual({ ok: false, reason: 'INVALID_SANCTION' });
    expect(await sanction(w.deps, GUARD, 'bia', { ...mute, reason: '' })).toEqual({ ok: false, reason: 'INVALID_SANCTION' });
    expect(await sanction(w.deps, GUARD, 'nada', mute)).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await sanction(w.deps, GUARD, 'bia', { ...mute, confirm: ' BIA ' })).toEqual({ ok: true });
    const gate = createSanctionGate(() => w.uow.runAdmin((s) => s.moderation.activeSanctions(w.clock.now())), () => w.clock.now());
    await gate.refresh();
    expect([gate.muted('bia'), gate.held('bia'), gate.muted('ana')]).toEqual([true, false, false]);
    w.clock.advance(11 * 60_000);
    expect(gate.muted('bia')).toBe(false);
    expect(w.uow.snapshot().audit.at(-1)).toMatchObject({ action: 'SANCTION', target: 'bia', after: { kind: 'MUTE', reason: 'ofensas' } });
    expect(w.events).toEqual(['sanções']);
  });

  it('congelar cancela a caminhada; prender leva à prisão e, vencida a pena, volta; tirar antes também volta', async () => {
    const w = await world();
    await startMove({ ...w.deps, ...WALK, scheduler: w.scheduler }, { playerId: 'p-bia', characterId: 'bia', target: { q: -2, r: 0 } });
    expect(char(w, 'bia').busyJobId).not.toBeNull();
    expect(await sanction(w.deps, GUARD, 'bia', { kind: 'FREEZE', minutes: 5, reason: 'investigação', confirm: 'bia' })).toEqual({ ok: true });
    expect(char(w, 'bia').busyJobId).toBeNull();
    expect(await sanction(w.deps, GUARD, 'bia', { kind: 'JAIL', minutes: 60, reason: 'trapaça', confirm: 'bia' })).toEqual({ ok: true });
    expect(char(w, 'bia').position).toEqual({ q: 4, r: 0 });
    expect(await releaseDue(w.deps)).toEqual({ released: 0 });
    w.clock.advance(61 * 60_000);
    expect(await releaseDue(w.deps)).toEqual({ released: 1 });
    expect(char(w, 'bia').position).toEqual({ q: 0, r: 0 });
    await sanction(w.deps, GUARD, 'bia', { kind: 'JAIL', minutes: 60, reason: 'de novo', confirm: 'bia' });
    expect(await lift(w.deps, GUARD, 'bia', 'JAIL')).toEqual({ ok: true });
    expect(char(w, 'bia').position).toEqual({ q: 0, r: 0 });
    expect(await lift(w.deps, GUARD, 'bia', 'JAIL')).toEqual({ ok: false, reason: 'NOT_SANCTIONED' });
    expect(await lift(w.deps, PLAYER, 'bia', 'JAIL')).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });

  it('convocar para o lado do Guardião; derrubar e banir encerram as sessões; desbanir volta', async () => {
    const w = await world();
    expect(await summon(w.deps, GUARD, 'bia', { to: 'ana', confirm: 'bia' })).toEqual({ ok: false, reason: 'GUARDIAN_NOT_FOUND' });
    expect(await summon(w.deps, GUARD, 'bia', { to: 'guarda', confirm: 'bia' })).toEqual({ ok: true });
    expect(char(w, 'bia').position).toEqual({ q: 3, r: 0 });
    expect(await endPlayer(w.deps, GUARD, 'bia', { action: 'KICK', confirm: 'bia' })).toEqual({ ok: true });
    expect(await w.identity.run((s) => s.findActiveSession('tok', 1))).toBeNull();
    expect(await endPlayer(w.deps, GUARD, 'bia', { action: 'BAN', confirm: 'bia' })).toEqual({ ok: false, reason: 'INVALID_SANCTION' });
    expect(await endPlayer(w.deps, GUARD, 'bia', { action: 'BAN', confirm: 'bia', reason: 'robô' })).toEqual({ ok: true });
    expect(await w.identity.run((s) => s.findPlayerById('p-bia'))).toMatchObject({ status: 'banned' });
    expect(await endPlayer(w.deps, GUARD, 'bia', { action: 'UNBAN', confirm: 'bia' })).toEqual({ ok: true });
    expect(await w.identity.run((s) => s.findPlayerById('p-bia'))).toMatchObject({ status: 'active' });
    expect(await endPlayer(w.deps, GUARD, 'ana', { action: 'KICK', confirm: 'ana' })).toEqual({ ok: true });
    expect(await endPlayer(w.deps, GUARD, 'ana', { action: 'BAN', confirm: 'ana', reason: 'x y z' })).toEqual({ ok: false, reason: 'NO_SUCH_PLAYER' });
    expect(w.events).toEqual(['fim:p-bia', 'fim:p-bia', 'fim:p-ana']);
    expect(w.uow.snapshot().audit.map((a) => a.action)).toEqual(['SUMMON', 'KICK', 'BAN', 'UNBAN', 'KICK']);
  });

  it('denúncia: uma por alvo por dia; o painel mostra os alertas; a ficha mostra os atos', async () => {
    const w = await world();
    const me = { playerId: 'p-ana', characterId: 'ana' };
    expect(await reportPlayer(w.deps, { ...me, targetName: 'Bia', reason: 'xingou no chat' })).toEqual({ ok: true });
    expect(await reportPlayer(w.deps, { ...me, targetName: 'bia', reason: 'de novo' })).toEqual({ ok: false, reason: 'REPORT_COOLDOWN' });
    expect(await reportPlayer(w.deps, { ...me, targetName: 'ana', reason: 'eu mesma' })).toEqual({ ok: false, reason: 'RECIPIENT_NOT_FOUND' });
    expect(await reportPlayer(w.deps, { ...me, targetName: 'bia', reason: 'x' })).toEqual({ ok: false, reason: 'INVALID_MESSAGE' });
    expect(await reportPlayer(w.deps, { ...me, playerId: 'p-bia', targetName: 'bia', reason: 'xyz' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await reportPlayer(w.deps, { ...me, characterId: 'nada', targetName: 'bia', reason: 'xyz' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    const board = await dashboard({ ...w.deps, runtime: () => ({ connections: 1, cpuPercent: 1, rssMb: 1, heapMb: 1, loopDelayMs: 1, latency: { avgMs: 1, p95Ms: 2, requests: 3 }, noisyIps: [{ ip: '1.2.3.4', failures: 40 }] }) }, GUARD);
    expect(board.ok && board.alerts.map((a) => a.text)).toEqual(['IP 1.2.3.4: 40 recusas de validação em 10 min.', '1 denúncia aberta.']);
    expect(board.ok && board.reports.map((r) => [r.reporterName, r.targetName, r.reason])).toEqual([['ana', 'bia', 'xingou no chat']]);
    expect(await closeReport(w.deps, GUARD, board.ok ? board.reports[0]!.id : 0)).toEqual({ ok: true });
    expect(await closeReport(w.deps, GUARD, 999)).toEqual({ ok: false, reason: 'REPORT_NOT_FOUND' });
    expect(await dashboard(w.deps, PLAYER)).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await closeReport(w.deps, PLAYER, 1)).toEqual({ ok: false, reason: 'FORBIDDEN' });
    await sanction(w.deps, GUARD, 'bia', { kind: 'MUTE', minutes: 5, reason: 'ofensas', confirm: 'bia' });
    const sheet = await inspect(w.deps, GUARD, 'bia');
    expect(sheet.ok && [sheet.character.name, Object.keys(sheet.sanctions), sheet.acts.map((a) => a.action)]).toEqual(['bia', ['mutedUntil'], ['SANCTION']]);
    expect(await inspect(w.deps, GUARD, 'nada')).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await inspect(w.deps, PLAYER, 'bia')).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await searchCharacters(w.deps, GUARD, 'b')).toMatchObject({ ok: true, characters: [{ id: 'bia' }] });
    expect(await searchCharacters(w.deps, PLAYER, 'b')).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });
});
