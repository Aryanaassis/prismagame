/**
 * Caso de uso: negociar com um mercador (spec 020 FR-003). O início confere tudo e marca o job; a conclusão confere
 * de novo com trava (inventário, saldo, estoque do período) e faz tudo numa transação: itens, lançamentos, estoque e
 * evento. O preço fixo só muda num deploy; o da commodity anda com o volume (spec 061), e vale o da conclusão.
 */
import type { ActionJob } from '../domain/action-job';
import { lotPrice, packVolume, quoter, volumeAt, volumeCounter } from '../domain/commodities';
import { pickInputs } from '../domain/craft';
import { type EconomyRules, type TradeCheck, type TradeRejection, type TradeRequest, checkTrade, ledgerOf, packSold, soldNow, stockCounter } from '../domain/trade';
import { type TransportSpec, effectiveCarryCapacity, effectiveTransport } from '../domain/transport';
import { type CancelReason, cancelJob } from './cancel-job';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { scheduleSafely } from './scheduling';
import { removalOverweight } from './carry';

export interface StartTradeDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  /** Sem economia no conteúdo, não há mercador. */
  readonly economy?: EconomyRules;
  /** Montarias e veículos (spec 027): ampliam a capacidade de carga na compra. */
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

export type StartTradeResult = { ok: true; jobId: string; completesAt: number } | { ok: false; reason: TradeRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

export async function startTrade(deps: StartTradeDeps, input: TradeRequest & { playerId: string; characterId: string }): Promise<StartTradeResult> {
  const result = await deps.uow.run((store) => createTradeJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

async function createTradeJob(store: GameStore, deps: StartTradeDeps, input: TradeRequest & { playerId: string; characterId: string }): Promise<StartTradeResult> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (!deps.economy) return { ok: false, reason: 'NO_MERCHANT' };
  const now = deps.clock.now();
  const request: TradeRequest = { merchantId: input.merchantId, side: input.side, itemId: input.itemId, quantity: input.quantity };
  const check = await checkWithStore(store, deps.economy, request, character, now, deps.transports);
  if (!check.ok) return check;
  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'TRADE',
    resourceId: null,
    target: character.position,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + deps.economy.tradeMs,
    trade: check.data,
  };
  await store.insertJob(job);
  await store.setCharacterBusy(character.id, job.id);
  await store.appendEvent({ type: 'ACTION_STARTED', characterId: character.id, jobId: job.id, occurredAt: now, payload: { trade: check.data, completesAt: job.completesAt } });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

/** Commodity: o preço do lote com o volume de agora, e o volume que ele deixa (spec 061). Nos outros itens, null. */
async function marketLot(store: GameStore, rules: EconomyRules, request: TradeRequest, now: number) {
  const quote = quoter(rules, request.merchantId, request.itemId);
  if (!quote || !Number.isInteger(request.quantity) || request.quantity < 1) return null;
  const volume = volumeAt(await store.lockWorldCounter(volumeCounter(request.merchantId, request.itemId)), now);
  return lotPrice(quote, request.side, request.quantity, volume);
}

/** O estado da negociação lido do banco: inventário e, só na compra, o que já se vendeu no período (com trava). */
async function checkWithStore(
  store: GameStore,
  rules: EconomyRules,
  request: TradeRequest,
  character: CharacterRecord,
  now: number,
  transports?: ReadonlyMap<string, TransportSpec>,
): Promise<TradeCheck> {
  const lot = await marketLot(store, rules, request, now);
  const base = { position: character.position, level: character.level, coins: character.coins, ...(lot ? { gross: lot.gross } : {}) };
  if (request.side === 'sell') {
    const inventory = await store.inventoryOf(character.id);
    // vender o transporte de quem está carregado acima do que sobra (spec 055 FR-003)
    if (transports?.has(request.itemId)) {
      const removed = pickInputs(inventory, { [request.itemId]: request.quantity }) ?? [];
      const grams = ((await store.itemWeights([request.itemId]))[request.itemId] ?? 0) * request.quantity;
      if (await removalOverweight(store, character, removed, grams, transports)) return { ok: false, reason: 'OVERWEIGHT' };
    }
    return checkTrade(rules, request, { ...base, inventory, sold: 0 });
  }
  const sold = soldNow(await store.lockWorldCounter(stockCounter(request.merchantId, request.itemId)), now, rules.restockMs);
  const unitGrams = (await store.itemWeights([request.itemId]))[request.itemId] ?? 0;
  const capacity = transports && transports.size > 0
    ? effectiveCarryCapacity(character.inventoryWeightMax, effectiveTransport(await store.inventoryOf(character.id), transports))
    : character.inventoryWeightMax;
  return checkTrade(rules, request, { ...base, inventory: [], sold, unitGrams, freeGrams: capacity - character.inventoryWeightCurrent });
}

/** Na conclusão, o que mudou desde o início vira o motivo do cancelamento; o resto, alvo sumido. */
function cancelReasonOf(reason: TradeRejection): CancelReason {
  return reason === 'MISSING_ITEMS' || reason === 'NOT_ENOUGH_COINS' || reason === 'OUT_OF_STOCK' || reason === 'OVERWEIGHT' ? reason : 'TARGET_GONE';
}

export interface TradeCompletion {
  readonly job: ActionJob;
  readonly character: CharacterRecord;
  readonly now: number;
  readonly rules?: EconomyRules;
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

/** FR-003: confere de novo e faz a troca: itens, lançamentos (o saldo junto), estoque, evento. */
export async function completeTrade(store: GameStore, input: TradeCompletion): Promise<'RESOLVED' | 'CANCELLED'> {
  const { job, character, now, rules, transports } = input;
  const request = job.trade;
  if (!request || !rules) return cancelJob(store, job, now, 'TARGET_GONE');
  const check = await checkWithStore(store, rules, request, character, now, transports);
  if (!check.ok) return cancelJob(store, job, now, cancelReasonOf(check.reason));
  const { data } = check;
  const stack = { itemId: data.itemId, quality: 'COMMON' as const, quantity: data.quantity };
  if (data.side === 'sell') await store.changeInventory(character.id, { remove: pickInputs(await store.inventoryOf(character.id), { [data.itemId]: data.quantity }) ?? [], add: [] });
  else await store.changeInventory(character.id, { remove: [], add: [stack] });
  await store.postLedger(character.id, ledgerOf(data), job.id, now);
  const lot = await marketLot(store, rules, request, now);
  if (lot) await store.setWorldCounter(volumeCounter(data.merchantId, data.itemId), packVolume(lot.volume, now));
  if (data.side === 'buy') {
    const counter = stockCounter(data.merchantId, data.itemId);
    const sold = soldNow(await store.lockWorldCounter(counter), now, rules.restockMs);
    await store.setWorldCounter(counter, packSold(sold + data.quantity, now, rules.restockMs));
  }
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  const coins = character.coins + ledgerOf(data).reduce((sum, e) => sum + e.delta, 0);
  await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: character.id, jobId: job.id, occurredAt: now, payload: { trade: data, coins } });
  return 'RESOLVED';
}
