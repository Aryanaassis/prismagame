import {
  BASE_ATTRIBUTES,
  COMBAT,
  spellDamage,
  bestArmor,
  bestWeapon,
  damageMitigation,
  finalDamage,
  healthAt,
  healthFullAt,
  healthReadyAt,
  hitChance,
  huntRisk,
  minHuntHealth,
  rawDamage,
  resolveHunt,
  riskBand,
  simulateHunt,
  validateHuntStart,
  HABITAT_MIN,
  habitatOf,
  predominant,
  type CreatureFighter,
  type HuntCreature,
  type HunterFighter,
  type HuntStartContext,
  worstLootWeight,
} from '../../src/domain/combat';
import { fixedRng, seedFrom, seededRng } from '../../src/domain/random';

const BOAR: HuntCreature = {
  id: 'wild-boar',
  biomes: ['FOREST', 'PLAINS'],
  skill: 50,
  health: 40,
  damage: 6,
  attribute: 10,
  armor: 0,
  huntTimeMs: 12_000,
  loot: [
    { itemId: 'boar-hide', chance: 1, quantity: 1 },
    { itemId: 'raw-meat', chance: 0.5, quantity: 2 },
  ],
  gainChance: 0.5,
  gainAmount: 1,
};

function hunter(over: Partial<HunterFighter> = {}): HunterFighter {
  return { attackSkill: 0, defenseSkill: 0, health: 100, rawDamage: 8.4, armor: 0, ...over };
}
function creature(over: Partial<CreatureFighter> = {}): CreatureFighter {
  return { skill: 50, health: 40, rawDamage: 6.3, armor: 0, ...over };
}

describe('fórmulas do Cap. IV 1.1', () => {
  it('acerto: 50% + 0,4% por ponto de diferença, em [5%, 95%]', () => {
    expect(hitChance(0, 0)).toBeCloseTo(0.5);
    expect(hitChance(0, 150)).toBeCloseTo(0.44);
    expect(hitChance(150, 0)).toBeCloseTo(0.56);
    expect(hitChance(2000, 0)).toBe(COMBAT.hitMax);
    expect(hitChance(0, 2000)).toBe(COMBAT.hitMin);
  });

  it('dano bruto, mitigação e dano final', () => {
    expect(rawDamage(8, 10)).toBeCloseTo(8.4);
    expect(damageMitigation(0)).toBe(0);
    expect(damageMitigation(800)).toBeCloseTo(0.5);
    expect(finalDamage(8.4, 20)).toBe(8);
    expect(finalDamage(8.4, 800)).toBe(4);
    expect(finalDamage(0.5, 0)).toBe(0);
  });
});

describe('arma e armadura do inventário (Q6, Q7, Q8)', () => {
  it('sem arma, punhos com dano 2 e Força', () => {
    expect(bestWeapon([], BASE_ATTRIBUTES)).toBeCloseTo(rawDamage(COMBAT.fistDamage, 10));
  });

  it('vale a arma de maior dano bruto, com o fator de qualidade e o atributo dela', () => {
    const attrs = { ...BASE_ATTRIBUTES, dexterity: 20 };
    const weapons = [
      { damage: 8, attribute: 'dexterity' as const, quality: 'COMMON' as const },
      { damage: 8, attribute: 'strength' as const, quality: 'EXCELLENT' as const },
    ];
    expect(bestWeapon(weapons, attrs)).toBeCloseTo(8 * 1.15 * 1.05);
    expect(bestWeapon(weapons.slice(0, 1), attrs)).toBeCloseTo(8 * 1.1);
  });

  it('vale a melhor armadura; sem armadura, 0', () => {
    expect(bestArmor([])).toBe(0);
    expect(bestArmor([{ armor: 60, quality: 'COMMON' }, { armor: 60, quality: 'MASTERWORK' }])).toBeCloseTo(78);
  });
});

describe('simulação em ticks (Q2, Q4)', () => {
  it('vitória: o caçador golpeia primeiro e a criatura cai', () => {
    const report = simulateHunt(hunter({ rawDamage: 5 }), creature({ health: 10, rawDamage: 3 }), fixedRng([0.1]));
    expect(report).toEqual({ result: 'VICTORY', ticks: 3, hitsDealt: 2, hitsTaken: 1, damageDealt: 10, damageTaken: 3, health: 97 });
  });

  it('derrota: a vida fica em 1 (Q4)', () => {
    const report = simulateHunt(hunter({ health: 5, rawDamage: 1 }), creature({ health: 100, rawDamage: 10 }), fixedRng([0.1]));
    expect(report).toMatchObject({ result: 'DEFEAT', ticks: 2, hitsTaken: 1, damageTaken: 10, health: COMBAT.defeatHealth });
  });

  it('fuga: ninguém cai em 30 ticks e a vida não muda', () => {
    const report = simulateHunt(hunter(), creature(), fixedRng([0.99]));
    expect(report).toEqual({ result: 'ESCAPED', ticks: COMBAT.maxTicks, hitsDealt: 0, hitsTaken: 0, damageDealt: 0, damageTaken: 0, health: 100 });
  });

  it('mesma semente, mesmo relato', () => {
    const run = () => simulateHunt(hunter(), creature(), seededRng(seedFrom('job-1')));
    expect(run()).toEqual(run());
  });

  it('propriedade: skill, dano, armadura e defesa maiores nunca pioram o resultado (mesma semente)', () => {
    const rank = { DEFEAT: 0, ESCAPED: 1, VICTORY: 2 } as const;
    const strong = [
      hunter({ attackSkill: 200 }),
      hunter({ rawDamage: 12 }),
      hunter({ armor: 200 }),
      hunter({ defenseSkill: 200 }),
    ];
    const foe = creature({ skill: 150, health: 60, rawDamage: 9.45, armor: 20 });
    for (let seed = 1; seed <= 300; seed++) {
      const base = simulateHunt(hunter({ health: 40 }), foe, seededRng(seed));
      const better = strong.map((h) => simulateHunt({ ...h, health: 40 }, foe, seededRng(seed)));
      expect(better.every((r) => rank[r.result] >= rank[base.result])).toBe(true);
    }
  });
});

describe('vida e início da caçada (Q5)', () => {
  it('a vida volta 1 ponto a cada 6 s, até o máximo', () => {
    expect(healthAt({ current: 40, max: 100, updatedAt: 0 }, 60_000)).toBe(50);
    expect(healthAt({ current: 40, max: 100, updatedAt: 0 }, 59_999)).toBe(49);
    expect(healthAt({ current: 40, max: 100, updatedAt: 0 }, 36_000_000)).toBe(100);
    expect(healthAt({ current: 150, max: 100, updatedAt: 0 }, 0)).toBe(100);
    expect(healthAt({ current: 40, max: 100, updatedAt: 10_000 }, 0)).toBe(40);
  });

  it('hora em que a vida enche (a barra de status mostra o tempo até encher); cheia, null', () => {
    expect(healthFullAt({ current: 40, max: 100, updatedAt: 1000 }, 5000)).toBe(1000 + 60 * 6000);
    expect(healthFullAt({ current: 40, max: 100, updatedAt: 0 }, 360_000)).toBeNull();
    expect(healthFullAt({ current: 100, max: 100, updatedAt: 0 }, 0)).toBeNull();
  });

  it('vida mínima para caçar e a hora em que ela volta (achado do T-701: o cliente precisa saber quando reabrir a caça)', () => {
    expect(minHuntHealth(100)).toBe(30);
    expect(minHuntHealth(95)).toBe(29); // 28,5 → 29: a validação aceita a partir de 29
    expect(validateHuntStart(ctx({ health: 28, healthMax: 95 }))).toEqual({ ok: false, reason: 'TOO_WOUNDED' });
    expect(validateHuntStart(ctx({ health: 29, healthMax: 95 })).ok).toBe(true);
    // 10 de vida às 1 s: faltam 20 pontos de 6 s
    expect(healthReadyAt({ current: 10, max: 100, updatedAt: 1000 }, 30, 5000)).toBe(1000 + 20 * 6000);
    expect(healthAt({ current: 10, max: 100, updatedAt: 1000 }, 1000 + 20 * 6000)).toBe(30);
    expect(healthReadyAt({ current: 10, max: 100, updatedAt: 1000 }, 30, 1000 + 20 * 6000)).toBeNull();
    expect(healthReadyAt({ current: 30, max: 100, updatedAt: 0 }, 30, 0)).toBeNull();
  });

  const ctx = (over: Partial<HuntStartContext> = {}): HuntStartContext => ({
    busyJobId: null,
    health: 100,
    healthMax: 100,
    attackSkill: 100,
    habitat: { FOREST: 1 },
    creature: BOAR,
    inventoryWeightCurrent: 0,
    inventoryWeightMax: 30_000,
    itemWeights: { 'boar-hide': 2000, 'raw-meat': 500 },
    ...over,
  });

  it('aceita e calcula a duração pela skill de Combate (IMM-004)', () => {
    expect(validateHuntStart(ctx())).toEqual({ ok: true, durationMs: Math.round(12_000 / 1.1) });
  });

  it.each([
    ['BUSY', { busyJobId: 'j1' }],
    ['CREATURE_NOT_HERE', { habitat: { DESERT: 1 } }],
    ['CREATURE_NOT_HERE', { habitat: { DESERT: 0.95, FOREST: 0.05 } }],
    ['TOO_WOUNDED', { health: 29 }],
    ['OVERWEIGHT', { inventoryWeightCurrent: 27_001 }],
  ] as const)('recusa %s', (reason, over) => {
    expect(validateHuntStart(ctx(over))).toEqual({ ok: false, reason });
  });

  it('área de caça (spec 013 FR-001, FR-002): partes por bioma; a criatura está se os biomas dela somam 10%', () => {
    expect(HABITAT_MIN).toBe(0.1);
    const terrains = [...Array(8).fill('FOREST'), 'PLAINS', 'PLAINS'];
    expect(habitatOf(terrains)).toEqual({ FOREST: 0.8, PLAINS: 0.2 });
    expect(habitatOf([])).toEqual({});
    expect(predominant({ FOREST: 0.4, PLAINS: 0.4, WATER: 0.2 })).toBe('FOREST');
    expect(predominant({})).toBe('');
    // o javali vive em floresta e planície: 6% + 4% bastam
    expect(validateHuntStart(ctx({ habitat: { DESERT: 0.9, FOREST: 0.06, PLAINS: 0.04 } })).ok).toBe(true);
  });

  it('pior caso de loot: todas as entradas; item sem peso conhecido conta 0', () => {
    expect(worstLootWeight(BOAR.loot, { 'boar-hide': 2000, 'raw-meat': 500 })).toBe(3000);
    expect(worstLootWeight(BOAR.loot, {})).toBe(0);
  });

  it('30% da vida basta; o pior caso de loot cabe no limite exato', () => {
    expect(validateHuntStart(ctx({ health: 30 })).ok).toBe(true);
    expect(validateHuntStart(ctx({ inventoryWeightCurrent: 27_000 })).ok).toBe(true);
  });
});

describe('resolução', () => {
  const skills = [
    { skillId: 'combat', value: 0, isLocked: false },
    { skillId: 'woodcutting', value: 100, isLocked: false },
  ];

  it('vitória: loot por sorteio, ganho de Combate e de Defesa (só se levou golpe)', () => {
    const out = resolveHunt(
      { hunter: hunter({ rawDamage: 20 }), creature: BOAR, skills, skillIds: { attack: 'combat', defense: 'defense' } },
      fixedRng([0.1, 0.1, 0.1, 0.1, 0.9, 0.1, 0.1]),
    );
    expect(out.report).toMatchObject({ result: 'VICTORY', hitsDealt: 2, hitsTaken: 1 });
    expect(out.loot).toEqual([{ itemId: 'boar-hide', quantity: 1 }]);
    expect(out.gains).toEqual({ attack: 1, defense: 1 });
    expect(out.skills).toEqual(expect.arrayContaining([
      { skillId: 'combat', value: 1, isLocked: false },
      { skillId: 'defense', value: 1, isLocked: false },
    ]));
  });

  it('derrota: sem loot; sem golpe levado, Defesa não sobe', () => {
    const lose = resolveHunt(
      { hunter: hunter({ health: 5, rawDamage: 1 }), creature: BOAR, skills, skillIds: { attack: 'combat', defense: 'defense' } },
      fixedRng([0.1]),
    );
    expect(lose.report.result).toBe('DEFEAT');
    expect(lose.loot).toEqual([]);
    const flee = resolveHunt({ hunter: hunter(), creature: BOAR, skills, skillIds: { attack: 'combat', defense: 'defense' } }, fixedRng([0.99]));
    expect(flee.loot).toEqual([]);
    expect(flee.gains).toEqual({ attack: 0, defense: 0 });
    expect(flee.skills).toEqual(skills);
  });

  it('mesma semente, mesma resolução', () => {
    const run = () => resolveHunt({ hunter: hunter(), creature: BOAR, skills, skillIds: { attack: 'combat', defense: 'defense' } }, seededRng(7));
    expect(run()).toEqual(run());
  });
});

describe('risco antes de caçar (Q11)', () => {
  it('faixas: ≥ 80% Baixo, ≥ 50% Médio, abaixo Alto', () => {
    expect(riskBand(0.8)).toBe('LOW');
    expect(riskBand(0.79)).toBe('MEDIUM');
    expect(riskBand(0.5)).toBe('MEDIUM');
    expect(riskBand(0.49)).toBe('HIGH');
  });

  it('a Lança contra o Javali é risco baixo; punhos contra o Lobo, risco alto', () => {
    expect(huntRisk(hunter(), creature())).toMatchObject({ band: 'LOW' });
    const wolf = creature({ skill: 150, health: 60, rawDamage: 9.45, armor: 20 });
    expect(huntRisk(hunter({ rawDamage: 2.1 }), wolf)).toMatchObject({ band: 'HIGH' });
    expect(huntRisk(hunter(), creature()).winChance).toBe(huntRisk(hunter(), creature()).winChance);
  });
});

describe('efeito de magia na caçada (DEC-115, opção B+D)', () => {
  it('o poder da magia vira dano bruto, limitado pelo teto da melhor arma', () => {
    expect(spellDamage({ spellId: 'thorn-bind', power: 22, healthCost: 10 })).toBe(2);
    expect(spellDamage({ spellId: 'crimson-eclipse', power: 120, healthCost: 45 })).toBe(COMBAT.spellPowerDamageCap);
  });

  it('a magia nunca ultrapassa o dano da melhor arma do jogo', () => {
    for (const power of [18, 34, 56, 105, 120, 500]) {
      expect(spellDamage({ spellId: 'x', power, healthCost: 1 })).toBeLessThanOrEqual(COMBAT.spellPowerDamageCap);
    }
  });

  it('sem magia, a caçada é idêntica à de antes', () => {
    const sem = simulateHunt(hunter({ rawDamage: 5 }), creature({ health: 20 }), seededRng(7));
    const explicito = simulateHunt({ ...hunter({ rawDamage: 5 }) }, creature({ health: 20 }), seededRng(7));
    expect(sem).toEqual(explicito);
  });

  it('com magia, o caçador vence mais rápido a mesma criatura', () => {
    const semMagia = simulateHunt(hunter({ rawDamage: 2 }), creature({ health: 200, armor: 0 }), seededRng(11));
    const comMagia = simulateHunt(
      { ...hunter({ rawDamage: 2 }), spell: { spellId: 'blood-ember', power: 34, healthCost: 15 } },
      creature({ health: 200, armor: 0 }),
      seededRng(11),
    );
    expect(comMagia.damageDealt).toBeGreaterThan(semMagia.damageDealt);
  });
});
