import {
  MIN_SPEED_FACTOR,
  MIN_STEP_MS,
  ON_FOOT,
  type TransportSpec,
  effectiveCarryCapacity,
  effectiveTransport,
  transportCatalog,
  transportErrors,
  travelStepMs,
} from '../../src/domain/transport';
import { validateContent } from '../../src/domain/game-content';
import { checkTrade, type EconomyRules } from '../../src/domain/trade';
import { ALPHA } from '../support/alpha';

const CATALOG = transportCatalog(ALPHA.transports);

describe('transporte: montarias e veículos (spec 027; DEC-84, DEC-90)', () => {
  it('conteúdo da Alfa inclui Mula, Cavalo e Carroça válidos e à venda nos mercadores', () => {
    expect(validateContent(ALPHA)).toEqual([]);
    expect(ALPHA.transports?.map((t) => t.id)).toEqual(['pack-mule', 'riding-horse', 'wooden-cart']);
    expect(CATALOG.size).toBe(3);
  });

  it('a pé: fator 1 e bônus de carga 0', () => {
    expect(effectiveTransport([], CATALOG)).toEqual(ON_FOOT);
    expect(effectiveTransport([{ itemId: 'wood', quantity: 5 }], CATALOG)).toEqual(ON_FOOT);
    expect(travelStepMs(714, ON_FOOT)).toBe(714);
    expect(effectiveCarryCapacity(30_000, ON_FOOT)).toBe(30_000);
  });

  it('Cavalo de Montaria reduz o tempo de passo em 40% e nunca zera o tempo (sem teleporte, DEC-84)', () => {
    const profile = effectiveTransport([{ itemId: 'riding-horse', quantity: 1 }], CATALOG);
    expect(profile.speedFactor).toBe(0.6);
    expect(profile.carryBonusGrams).toBe(20_000);
    expect(travelStepMs(1000, profile)).toBe(600);
    expect(travelStepMs(50, profile)).toBe(MIN_STEP_MS);
  });

  it('sem empilhamento infinito: 5 Mulas contam como 1 montaria ativa', () => {
    const profile = effectiveTransport([{ itemId: 'pack-mule', quantity: 5 }], CATALOG);
    expect(profile.carryBonusGrams).toBe(50_000);
    expect(profile.speedFactor).toBe(0.9);
  });

  it('combina 1 montaria + 1 veículo: soma carga e respeita a velocidade da carroça', () => {
    const profile = effectiveTransport(
      [
        { itemId: 'riding-horse', quantity: 1 },
        { itemId: 'wooden-cart', quantity: 1 },
      ],
      CATALOG,
    );
    expect(profile.carryBonusGrams).toBe(140_000);
    expect(profile.speedFactor).toBe(0.85);
    expect(effectiveCarryCapacity(30_000, profile)).toBe(170_000);
  });

  it('SC-001: carga de 100 kg é recusada a pé (OVERWEIGHT) e aceita com Carroça de Madeira, viajando mais rápido', () => {
    const economy: EconomyRules = {
      feeRate: 0.05,
      tradeMs: 2000,
      restockMs: 3_600_000,
      merchants: [
        {
          id: 'mercador-da-serra',
          name: 'Mercador da Serra',
          at: { q: 70, r: 18 },
          buys: [],
          sells: [{ itemId: 'iron-ore', price: 22, stock: 100 }],
        },
      ],
    };
    const req = { merchantId: 'mercador-da-serra', side: 'buy' as const, itemId: 'iron-ore', quantity: 50 };
    const unitGrams = 2000; // 50 × 2 kg = 100 kg
    const baseState = { position: { q: 70, r: 18 }, level: 0 as const, coins: 5000, inventory: [], sold: 0, unitGrams };

    // A pé (30 kg): recusado por excesso de peso
    const onFootCap = effectiveCarryCapacity(30_000, ON_FOOT);
    expect(checkTrade(economy, req, { ...baseState, freeGrams: onFootCap })).toEqual({ ok: false, reason: 'OVERWEIGHT' });

    // Com Carroça de Madeira (150 kg): aceito e 15% mais rápido em 50 hexágonos
    const cartProfile = effectiveTransport([{ itemId: 'wooden-cart', quantity: 1 }], CATALOG);
    const cartCap = effectiveCarryCapacity(30_000, cartProfile);
    expect(checkTrade(economy, req, { ...baseState, freeGrams: cartCap }).ok).toBe(true);
    const footTripMs = 50 * travelStepMs(714, ON_FOOT);
    const cartTripMs = 50 * travelStepMs(714, cartProfile);
    expect(cartTripMs).toBeLessThan(footTripMs);
    expect(cartTripMs).toBeGreaterThanOrEqual(50 * MIN_STEP_MS);
  });

  it('transportErrors acusa item inexistente, duplicado, speedFactor fora da faixa e carga negativa', () => {
    const items = new Set(['pack-mule']);
    const bad: TransportSpec[] = [
      { id: 'pack-mule', name: 'Mula', kind: 'MOUNT', speedFactor: 0.9, carryBonusGrams: 50_000 },
      { id: 'pack-mule', name: '', kind: 'BOAT' as never, speedFactor: MIN_SPEED_FACTOR - 0.1, carryBonusGrams: -10 },
      { id: 'ghost-horse', name: 'Fantasma', kind: 'MOUNT', speedFactor: 1.5, carryBonusGrams: 1000 },
    ];
    const errs = transportErrors(bad, items);
    expect(errs.length).toBeGreaterThanOrEqual(5);
  });
});
