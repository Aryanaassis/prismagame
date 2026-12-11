/**
 * Tesouraria do clã e manutenção semanal (spec 022 I4; Manifesto IV 3.2 e V).
 * Todo movimento entre personagem e tesouraria passa pelo livro-razão (spec 020) e pela trilha de auditoria na mesma
 * transação, preservando a conservação da moeda (SC-003).
 */
import { type ClanRejection, depositOutcome, hasPermission, upkeepOutcome, upkeepWeekOf } from '../domain/clan';
import type { ClanActor, ClanDeps, ClanResult } from './clans';
import type { Clock, IdGenerator, UnitOfWork } from './ports';

const fail = (reason: ClanRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND'): ClanResult => ({ ok: false, reason });
const validAmount = (n: number) => Number.isInteger(n) && n > 0 && n <= 1_000_000_000;

/** Depósito de moedas na tesouraria do clã; quita dívida de manutenção automaticamente se o saldo cobrir. */
export async function depositToTreasury(deps: ClanDeps, input: ClanActor & { amount: number }): Promise<ClanResult> {
  if (!validAmount(input.amount)) return fail('INVALID_AMOUNT');
  return deps.uow.run(async (store) => {
    const actor = await store.lockCharacter(input.characterId);
    if (!actor) return fail('CHARACTER_NOT_FOUND');
    if (actor.playerId !== input.playerId) return fail('FORBIDDEN');
    const membership = await store.membershipOf(input.characterId);
    const clan = membership ? await store.lockClan(membership.clanId) : null;
    if (!membership || !clan) return fail('NOT_IN_CLAN');
    if (actor.coins < input.amount) return fail('NOT_ENOUGH_COINS');
    const now = deps.clock.now();
    const commandId = deps.ids.newId();
    const out = depositOutcome(clan.treasury, clan.arrears, input.amount);
    await store.postLedger(input.characterId, [{ delta: -input.amount, source: 'character', sink: `clan:${clan.id}`, reason: 'CLAN' }], commandId, now);
    const entries = [
      { kind: 'DEPOSIT' as const, delta: input.amount, characterId: input.characterId, at: now },
      ...(out.paidUpkeep > 0 ? [{ kind: 'UPKEEP' as const, delta: -out.paidUpkeep, characterId: null, at: now }] : []),
    ];
    await store.updateTreasury(clan.id, { treasury: out.treasury, arrears: out.arrears }, entries);
    for (const m of clan.members) {
      await store.appendEvent({ type: 'CLAN_CHANGED', characterId: m.characterId, jobId: commandId, occurredAt: now, payload: { clanId: clan.id, change: 'TREASURY_DEPOSIT' } });
    }
    await store.appendAudit({
      actorPlayerId: input.playerId,
      action: 'CLAN_TREASURY',
      target: clan.id,
      before: { treasury: clan.treasury, arrears: clan.arrears },
      after: { kind: 'DEPOSIT', characterId: input.characterId, amount: input.amount, paidUpkeep: out.paidUpkeep, treasury: out.treasury, arrears: out.arrears },
      occurredAt: now,
    });
    return { ok: true, clanId: clan.id };
  });
}

/** Saque da tesouraria para um membro do clã (permissão TREASURY; bloqueado em atraso). */
export async function withdrawFromTreasury(deps: ClanDeps, input: ClanActor & { targetCharacterId: string; amount: number }): Promise<ClanResult> {
  if (!validAmount(input.amount)) return fail('INVALID_AMOUNT');
  return deps.uow.run(async (store) => {
    const actor = await store.lockCharacter(input.characterId);
    if (!actor) return fail('CHARACTER_NOT_FOUND');
    if (actor.playerId !== input.playerId) return fail('FORBIDDEN');
    const membership = await store.membershipOf(input.characterId);
    const clan = membership ? await store.lockClan(membership.clanId) : null;
    if (!membership || !clan) return fail('NOT_IN_CLAN');
    if (!hasPermission(clan.ranks, membership.rankId, 'TREASURY')) return fail('NOT_ALLOWED');
    if (clan.arrears > 0) return fail('CLAN_IN_ARREARS');
    if (!clan.members.some((m) => m.characterId === input.targetCharacterId)) return fail('TARGET_NOT_FOUND');
    if (clan.treasury < input.amount) return fail('NOT_ENOUGH_COINS');
    const now = deps.clock.now();
    const commandId = deps.ids.newId();
    const nextTreasury = clan.treasury - input.amount;
    await store.updateTreasury(clan.id, { treasury: nextTreasury, arrears: 0 }, [{ kind: 'WITHDRAW', delta: -input.amount, characterId: input.targetCharacterId, at: now }]);
    await store.postLedger(input.targetCharacterId, [{ delta: input.amount, source: `clan:${clan.id}`, sink: 'character', reason: 'CLAN' }], commandId, now);
    for (const m of clan.members) {
      await store.appendEvent({ type: 'CLAN_CHANGED', characterId: m.characterId, jobId: commandId, occurredAt: now, payload: { clanId: clan.id, change: 'TREASURY_WITHDRAW' } });
    }
    await store.appendAudit({
      actorPlayerId: input.playerId,
      action: 'CLAN_TREASURY',
      target: clan.id,
      before: { treasury: clan.treasury },
      after: { kind: 'WITHDRAW', by: input.characterId, targetCharacterId: input.targetCharacterId, amount: input.amount, treasury: nextTreasury },
      occurredAt: now,
    });
    return { ok: true, clanId: clan.id };
  });
}

/** Processo periódico idempotente por semana UTC: cobra a manutenção semanal (20 por membro) dos clãs vencidos. */
export async function chargeClanUpkeep(deps: { readonly uow: UnitOfWork; readonly clock: Clock; readonly ids: IdGenerator }, limit = 100): Promise<{ checked: number; paid: number; inArrears: number }> {
  const now = deps.clock.now();
  const week = upkeepWeekOf(now);
  const dueIds = await deps.uow.run((s) => s.listClansDueUpkeep(week, limit));
  let paid = 0;
  let inArrears = 0;
  for (const clanId of dueIds) {
    const status = await chargeOneClan(deps, clanId, week, now);
    if (status === 'PAID') paid++;
    else if (status === 'ARREARS') inArrears++;
  }
  return { checked: dueIds.length, paid, inArrears };
}

async function chargeOneClan(deps: { readonly uow: UnitOfWork; readonly ids: IdGenerator }, clanId: string, week: number, now: number): Promise<'PAID' | 'ARREARS' | 'SKIP'> {
  return deps.uow.run(async (store) => {
    const clan = await store.lockClan(clanId);
    if (!clan || clan.lastUpkeepWeek >= week) return 'SKIP';
    const out = upkeepOutcome(clan.treasury, clan.arrears, clan.members.length);
    const entries = out.paidUpkeep > 0 ? [{ kind: 'UPKEEP' as const, delta: -out.paidUpkeep, characterId: null, at: now }] : [];
    await store.updateTreasury(clan.id, { treasury: out.treasury, arrears: out.arrears, lastUpkeepWeek: week }, entries);
    const change = out.arrears > 0 ? 'UPKEEP_ARREARS' : 'UPKEEP_PAID';
    const jobId = deps.ids.newId();
    for (const m of clan.members) {
      await store.appendEvent({ type: 'CLAN_CHANGED', characterId: m.characterId, jobId, occurredAt: now, payload: { clanId: clan.id, change } });
    }
    return out.arrears > 0 ? 'ARREARS' : 'PAID';
  });
}
