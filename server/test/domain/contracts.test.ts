import { CONTRACT_SPAN, contractCounter, contractRulesErrors, contractsOf, deliveredOf, findContract, openContracts, packDelivered } from '../../src/domain/contracts';
import { regionalEconomy } from '../../src/domain/commodities';
import type { EconomyRules } from '../../src/domain/trade';
import { ALPHA } from '../support/alpha';

const H = 3_600_000;
const RULES = { periodMs: 12 * H, durationMs: 24 * H, perMerchant: 2, minUnits: 5, maxUnits: 20, premium: 1.5 };
const ECONOMY: EconomyRules = regionalEconomy(ALPHA.economy!);
const orla = ECONOMY.merchants[0]!;
const local = (itemId: string) => ECONOMY.commodities!.find((c) => c.id === itemId)!.originBiomes.some((b) => (orla.localBiomes ?? []).includes(b));

describe('contratos do Relicário (spec 077)', () => {
  it('o conteúdo traz regras válidas e todo contador cabe no nome do mundo', () => {
    expect(contractRulesErrors(ALPHA.economy!.contracts!)).toEqual([]);
    for (const m of ECONOMY.merchants) for (const c of contractsOf(ECONOMY, RULES, m, 99_999)) expect(contractCounter(RULES, c).length).toBeLessThanOrEqual(40);
  });

  it('cada período: 2 contratos de commodities de fora da província, 5 a 20 unidades, 1,5 vez a cotação; o mesmo período dá os mesmos', () => {
    for (let p = 40_000; p < 40_050; p++) {
      const list = contractsOf(ECONOMY, RULES, orla, p);
      expect(list).toHaveLength(2);
      expect(new Set(list.map((c) => c.itemId)).size).toBe(2);
      for (const c of list) {
        expect(local(c.itemId)).toBe(false);
        expect(c.total).toBeGreaterThanOrEqual(5);
        expect(c.total).toBeLessThanOrEqual(20);
        expect(c.unitPrice).toBe(Math.round(orla.buys.find((b) => b.itemId === c.itemId)!.price * 1.5));
        expect([c.startsAt, c.endsAt]).toEqual([p * 12 * H, p * 12 * H + 24 * H]);
      }
      expect(contractsOf(ECONOMY, RULES, orla, p)).toEqual(list);
    }
    expect(new Set(Array.from({ length: 30 }, (_, i) => contractsOf(ECONOMY, RULES, orla, i).map((c) => c.itemId).join())).size).toBeGreaterThan(5);
  });

  it('abertos agora: os do período atual e do anterior; acha pelo id; vencido ou forjado, null', () => {
    const now = 40_000 * 12 * H + 5;
    const open = openContracts(ECONOMY, RULES, now);
    expect(open).toHaveLength(ECONOMY.merchants.length * 4);
    const old = open.at(-1)!;
    expect(findContract(ECONOMY, RULES, old.id, now)).toEqual(old);
    expect(findContract(ECONOMY, RULES, old.id, old.endsAt)).toBeNull();
    expect(findContract(ECONOMY, RULES, `${orla.id}_40000_7`, now)).toBeNull();
    expect(findContract(ECONOMY, RULES, 'nenhum_40000_0', now)).toBeNull();
    expect(findContract(ECONOMY, RULES, 'lixo', now)).toBeNull();
    expect(openContracts(ECONOMY, RULES, 5)).toHaveLength(ECONOMY.merchants.length * 2);
  });

  it('o contador da vaga recomeça no período seguinte sem apagar nada; a vaga se repete a cada ciclo', () => {
    const [a] = contractsOf(ECONOMY, RULES, orla, 10);
    const [b] = contractsOf(ECONOMY, RULES, orla, 13);
    expect(contractCounter(RULES, a!)).not.toBe(contractCounter(RULES, contractsOf(ECONOMY, RULES, orla, 11)[0]!));
    expect(contractCounter(RULES, a!)).toBe(contractCounter(RULES, b!));
    const packed = packDelivered(RULES, a!, 7);
    expect(deliveredOf(RULES, a!, packed)).toBe(7);
    expect(deliveredOf(RULES, b!, packed)).toBe(0);
    expect(packed % CONTRACT_SPAN).toBe(7);
  });

  it('sem commodity de fora, nada; regras inválidas são apontadas', () => {
    expect(contractsOf({ ...ECONOMY, commodities: [] }, RULES, orla, 1)).toEqual([]);
    expect(contractRulesErrors({ ...RULES, durationMs: 60 * H })).toHaveLength(1);
    expect(contractRulesErrors({ ...RULES, perMerchant: 0, minUnits: 9, maxUnits: 3, premium: 0.5 })).toHaveLength(3);
  });
});
