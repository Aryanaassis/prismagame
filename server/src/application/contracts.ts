/**
 * Contratos do Relicário (spec 077; DEC-162): o edital é público; a entrega vale só ao lado do Relicário. Cada unidade
 * entregue some e é paga com moeda nova (a fonte da Lei IV 3.1), sem taxa, numa transação só.
 */
import { type Contract, contractCounter, deliveredOf, findContract, openContracts, packDelivered } from '../domain/contracts';
import { pickInputs } from '../domain/craft';
import { hexDistance } from '../domain/hex';
import type { EconomyRules } from '../domain/trade';
import type { Clock, GameQueries, IdGenerator, UnitOfWork } from './ports';

export interface ContractDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly economy?: EconomyRules;
}

export interface ContractView extends Contract {
  readonly delivered: number;
}

/** O edital de agora, com o que já foi entregue de cada contrato. */
export async function listContracts(queries: Pick<GameQueries, 'worldCounters'>, economy: EconomyRules | undefined, now: number): Promise<ContractView[]> {
  const rules = economy?.contracts;
  if (!economy || !rules) return [];
  const open = openContracts(economy, rules, now);
  const counters = await queries.worldCounters(open.map((c) => contractCounter(rules, c)));
  return open.map((c) => ({ ...c, delivered: deliveredOf(rules, c, counters[contractCounter(rules, c)] ?? 0) }));
}

export interface DeliverInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly contractId: string;
  readonly quantity: number;
}

export type DeliverResult =
  | { readonly ok: true; readonly delivered: number; readonly paid: number; readonly remaining: number }
  | { readonly ok: false; readonly reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'CONTRACT_CLOSED' | 'NOT_AT_LOCATION' | 'BUSY' | 'INVALID_QUANTITY' | 'MISSING_ITEMS' | 'CONTRACT_FILLED' };

export function deliverContract(deps: ContractDeps, input: DeliverInput): Promise<DeliverResult> {
  return deps.uow.run(async (store): Promise<DeliverResult> => {
    const character = await store.lockCharacter(input.characterId);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const now = deps.clock.now();
    const rules = deps.economy?.contracts;
    const contract = deps.economy && rules ? findContract(deps.economy, rules, input.contractId, now) : null;
    if (!contract || !rules) return { ok: false, reason: 'CONTRACT_CLOSED' };
    if (character.level !== 0 || hexDistance(character.position, contract.at) > 1) return { ok: false, reason: 'NOT_AT_LOCATION' };
    if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
    if (!(Number.isInteger(input.quantity) && input.quantity > 0)) return { ok: false, reason: 'INVALID_QUANTITY' };
    const counter = contractCounter(rules, contract);
    const delivered = deliveredOf(rules, contract, await store.lockWorldCounter(counter));
    if (delivered >= contract.total) return { ok: false, reason: 'CONTRACT_FILLED' };
    // entrega o que se tem, até o que falta
    const stacks = await store.inventoryOf(character.id);
    const owned = stacks.reduce((n, s) => n + (s.itemId === contract.itemId ? s.quantity : 0), 0);
    const take = Math.min(input.quantity, contract.total - delivered, owned);
    if (take <= 0) return { ok: false, reason: 'MISSING_ITEMS' };
    const picked = pickInputs(stacks, { [contract.itemId]: take })!;
    const paid = take * contract.unitPrice;
    await store.changeInventory(character.id, { remove: picked, add: [] });
    await store.postLedger(character.id, [{ delta: paid, source: `contract:${contract.id}`, sink: 'character', reason: 'CONTRACT' }], deps.ids.newId(), now);
    await store.setWorldCounter(counter, packDelivered(rules, contract, delivered + take));
    return { ok: true, delivered: take, paid, remaining: contract.total - delivered - take };
  });
}
