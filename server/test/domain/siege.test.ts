import { SIEGE, applySiegeStrike, faceHealth, repairCost, siegeDamage, validateSiegeStrike, type SiegeStrikeInput } from '../../src/domain/siege';

const NOW = 1_000_000;
const activeWar = { status: 'ACTIVE' as const, startsAt: NOW - 10, endsAt: NOW + 1_000_000 };

const strike = (over: Partial<SiegeStrikeInput> = {}): SiegeStrikeInput => ({
  attackerOnline: true,
  attackerPos: { q: 0, r: 0 },
  target: { q: 1, r: 0 },
  layerMask: 0b000001,
  edge: 0,
  tools: [{ tag: 'pickaxe', quality: 'COMMON' }],
  attackerLastPvpAt: 0,
  now: NOW,
  war: activeWar,
  ...over,
});

describe('cerco: vida e dano (spec 057; DEC-120, DEC-126)', () => {
  it('cada material tem a vida da face; desconhecido cai na da madeira', () => {
    expect(faceHealth('WALL_WOOD')).toBe(100);
    expect(faceHealth('WALL_STONE')).toBe(300);
    expect(faceHealth('GATE_WOOD')).toBe(150);
    expect(faceHealth('WALL_MITHRIL')).toBe(100);
    expect(faceHealth(null)).toBe(100);
  });

  it('o dano é o da melhor ferramenta de cerco; sem ferramenta, nenhum', () => {
    expect(siegeDamage([{ tag: 'pickaxe', quality: 'COMMON' }])).toBe(20);
    expect(siegeDamage([{ tag: 'hammer', quality: 'COMMON' }])).toBe(12);
    expect(siegeDamage([{ tag: 'hammer', quality: 'COMMON' }, { tag: 'pickaxe', quality: 'COMMON' }])).toBe(20);
    expect(siegeDamage([{ tag: 'axe', quality: 'COMMON' }])).toBe(0);
    expect(siegeDamage([])).toBe(0);
  });
});

describe('cerco: validar o golpe', () => {
  it('o golpe válido passa', () => {
    expect(validateSiegeStrike(strike())).toEqual({ ok: true, damage: 20 });
  });

  it('recusas, na ordem: conexão, alcance, face, guerra, intervalo, ferramenta', () => {
    expect(validateSiegeStrike(strike({ attackerOnline: false }))).toEqual({ ok: false, reason: 'OFFLINE' });
    expect(validateSiegeStrike(strike({ attackerPos: { q: 3, r: 0 } }))).toEqual({ ok: false, reason: 'TARGET_NOT_IN_RANGE' });
    expect(validateSiegeStrike(strike({ edge: 1 }))).toEqual({ ok: false, reason: 'NO_STRUCTURE' });
    expect(validateSiegeStrike(strike({ edge: 6 }))).toEqual({ ok: false, reason: 'NO_STRUCTURE' });
    expect(validateSiegeStrike(strike({ war: null }))).toEqual({ ok: false, reason: 'NO_ACTIVE_WAR' });
    expect(validateSiegeStrike(strike({ war: { status: 'WARMUP', startsAt: NOW + 10, endsAt: NOW + 100 } }))).toEqual({ ok: false, reason: 'NO_ACTIVE_WAR' });
    expect(validateSiegeStrike(strike({ attackerLastPvpAt: NOW - 1000 }))).toEqual({ ok: false, reason: 'PVP_COOLDOWN' });
    expect(validateSiegeStrike(strike({ attackerLastPvpAt: NOW - SIEGE.cooldownMs }))).toMatchObject({ ok: true });
    expect(validateSiegeStrike(strike({ tools: [] }))).toEqual({ ok: false, reason: 'MISSING_TOOL' });
  });

  it('o próprio hexágono também está ao alcance', () => {
    expect(validateSiegeStrike(strike({ attackerPos: { q: 1, r: 0 } }))).toMatchObject({ ok: true });
  });
});

describe('cerco: aplicar o golpe', () => {
  it('o dano soma na camada; ao chegar à vida da face, a face golpeada cai e o dano zera', () => {
    expect(applySiegeStrike({ mask: 0b000011, damage: 60, edge: 0, damageDealt: 20, faceHealth: 100 })).toEqual({ mask: 0b000011, damage: 80, fell: false });
    expect(applySiegeStrike({ mask: 0b000011, damage: 80, edge: 0, damageDealt: 20, faceHealth: 100 })).toEqual({ mask: 0b000010, damage: 0, fell: true });
  });

  it('a última face que cai deixa a camada vazia, com dano 0', () => {
    expect(applySiegeStrike({ mask: 0b100000, damage: 290, edge: 5, damageDealt: 20, faceHealth: 300 })).toEqual({ mask: 0, damage: 0, fell: true });
  });
});

describe('cerco: custo do reparo', () => {
  it('proporcional ao dano, por face, com mínimo 1 por insumo', () => {
    // parede de madeira: 3 de madeira para 6 faces; 40 de dano numa face de 100 → ceil(3/6 × 0,4) = 1
    expect(repairCost({ wood: 3 }, 40, 100)).toEqual({ wood: 1 });
    // parede de pedra: 6 de pedra; 290 de dano numa face de 300 → ceil(6/6 × 0,9667) = 1
    expect(repairCost({ stone: 6 }, 290, 300)).toEqual({ stone: 1 });
    // portão: 4 de madeira; 1 de dano → mínimo 1
    expect(repairCost({ wood: 4 }, 1, 150)).toEqual({ wood: 1 });
    // obra mais cara (12 por 6 faces): 150 de dano em 300 → ceil(2 × 0,5) = 1; 299 → ceil(1,993) = 2
    expect(repairCost({ stone: 12, wood: 6 }, 299, 300)).toEqual({ stone: 2, wood: 1 });
  });
});
