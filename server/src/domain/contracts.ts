/**
 * Contratos do Relicário (spec 077; Manifesto IV 3.1; DEC-162): a cada período cada Relicário publica encomendas de
 * commodities que não nascem na província dele, pagas acima da cotação com moeda nova. O contrato não é gravado: sai do
 * Relicário e do período (função pura); só o que foi entregue vai a um contador do mundo, um por vaga.
 */
import type { Axial } from './hex';
import { seededRng } from './random';
import type { EconomyRules, Merchant } from './trade';

export interface ContractRules {
  /** De quanto em quanto tempo saem contratos novos. */
  readonly periodMs: number;
  /** Quanto tempo cada um fica aberto (até 4 períodos). */
  readonly durationMs: number;
  readonly perMerchant: number;
  readonly minUnits: number;
  readonly maxUnits: number;
  /** Quanto acima da cotação do Relicário se paga por unidade. */
  readonly premium: number;
}

export interface Contract {
  /** `relicário_período_vaga`. */
  readonly id: string;
  readonly merchantId: string;
  readonly merchantName: string;
  readonly at: Axial;
  readonly itemId: string;
  readonly total: number;
  /** Moedas por unidade, sem taxa. */
  readonly unitPrice: number;
  readonly startsAt: number;
  readonly endsAt: number;
}

/** O contador guarda `período × SPAN + entregues`: virou o período, a vaga recomeça sem apagar nada. */
export const CONTRACT_SPAN = 1024;

const hashText = (text: string): number => [...text].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);

/** Commodities que o Relicário compra e não nascem na província dele: é a demanda que move o comércio entre regiões. */
function wanted(economy: EconomyRules, merchant: Merchant): Merchant['buys'] {
  const local = new Set(merchant.localBiomes ?? []);
  const foreign = new Set((economy.commodities ?? []).filter((c) => !c.originBiomes.some((b) => local.has(b))).map((c) => c.id));
  return merchant.buys.filter((b) => foreign.has(b.itemId));
}

/** Os contratos que o Relicário publica no período: sorteio fixo pelo Relicário e pelo período. */
export function contractsOf(economy: EconomyRules, rules: ContractRules, merchant: Merchant, period: number): Contract[] {
  const pool = [...wanted(economy, merchant)];
  const rng = seededRng(hashText(merchant.id) ^ Math.imul(period, 2654435761));
  const out: Contract[] = [];
  for (let slot = 0; slot < rules.perMerchant && pool.length > 0; slot++) {
    const [offer] = pool.splice(Math.floor(rng.next() * pool.length), 1);
    const total = rules.minUnits + Math.floor(rng.next() * (rules.maxUnits - rules.minUnits + 1));
    const startsAt = period * rules.periodMs;
    out.push({ id: `${merchant.id}_${period}_${slot}`, merchantId: merchant.id, merchantName: merchant.name, at: merchant.at, itemId: offer!.itemId, total, unitPrice: Math.max(1, Math.round(offer!.price * rules.premium)), startsAt, endsAt: startsAt + rules.durationMs });
  }
  return out;
}

/** Os contratos abertos agora, de todos os Relicários, do mais novo para o mais antigo. */
export function openContracts(economy: EconomyRules, rules: ContractRules, now: number): Contract[] {
  const last = Math.floor(now / rules.periodMs);
  const first = Math.floor((now - rules.durationMs) / rules.periodMs) + 1;
  const out: Contract[] = [];
  for (let p = last; p >= Math.max(0, first); p--) for (const m of economy.merchants) out.push(...contractsOf(economy, rules, m, p));
  return out.filter((c) => c.startsAt <= now && now < c.endsAt);
}

/** O contrato aberto com este id; null se não existe, já venceu ou é forjado. */
export function findContract(economy: EconomyRules, rules: ContractRules, id: string, now: number): Contract | null {
  const match = /^(.+)_(\d{1,9})_(\d{1,3})$/.exec(id);
  const merchant = match ? economy.merchants.find((m) => m.id === match[1]) : undefined;
  if (!match || !merchant) return null;
  const contract = contractsOf(economy, rules, merchant, Number(match[2]))[Number(match[3])];
  return contract && contract.id === id && contract.startsAt <= now && now < contract.endsAt ? contract : null;
}

/** A vaga reaproveitada a cada ciclo de períodos: a tabela de contadores não cresce com o tempo. */
export function contractCounter(rules: ContractRules, contract: Contract): string {
  const period = Math.floor(contract.startsAt / rules.periodMs);
  const slot = Number(contract.id.slice(contract.id.lastIndexOf('_') + 1));
  const cycle = Math.ceil(rules.durationMs / rules.periodMs) + 1;
  return `ctr:${contract.merchantId}:${(period % cycle) * rules.perMerchant + slot}`;
}

export const deliveredOf = (rules: ContractRules, contract: Contract, value: number): number =>
  Math.floor(value / CONTRACT_SPAN) === Math.floor(contract.startsAt / rules.periodMs) ? value % CONTRACT_SPAN : 0;

export const packDelivered = (rules: ContractRules, contract: Contract, delivered: number): number => Math.floor(contract.startsAt / rules.periodMs) * CONTRACT_SPAN + delivered;

export function contractRulesErrors(rules: ContractRules): string[] {
  const errors: string[] = [];
  const positive = (n: number) => Number.isInteger(n) && n > 0;
  if (!positive(rules.periodMs) || !positive(rules.durationMs) || rules.durationMs > 4 * rules.periodMs) errors.push('contratos: período e duração inteiros, duração até 4 períodos');
  if (!positive(rules.perMerchant) || rules.perMerchant > 8) errors.push('contratos: de 1 a 8 por Relicário');
  if (!positive(rules.minUnits) || rules.maxUnits < rules.minUnits || rules.maxUnits >= CONTRACT_SPAN) errors.push('contratos: unidades inválidas');
  if (!(rules.premium >= 1 && rules.premium <= 5)) errors.push('contratos: prêmio fora de [1, 5]');
  return errors;
}
