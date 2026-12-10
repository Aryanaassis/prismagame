import { formatWait, healthText, huntActions, huntAreaText, huntCompletedText, RISK_LABEL } from '../hunt-view';
import { jobLabel, journalEntry } from '../journal';
import type { Catalog, CharacterState, HuntOptions } from '../protocol';

const CATALOG: Catalog = {
  items: [
    { id: 'boar-hide', name: 'Couro de Javali', type: 'RESOURCE', weightGrams: 1500, toolTag: null },
    { id: 'raw-meat', name: 'Carne Crua', type: 'CONSUMABLE', weightGrams: 500, toolTag: null },
  ],
  resources: [],
  biomes: [],
  moveTimeMs: 3000,
  creatures: [{
    id: 'wild-boar', name: 'Javali', biomes: ['FOREST'], skill: 50, health: 40, damage: 6, attribute: 10, armor: 0,
    huntTimeMs: 12_000, loot: [], gainChance: 0.5, gainAmount: 1,
  }],
};
const HERO = { activeJob: null } as unknown as CharacterState;
const OPTIONS: HuntOptions = {
  biome: 'FOREST',
  creatures: [
    { creatureId: 'wild-boar', name: 'Javali', risk: 'LOW', durationMs: 20_000, available: true, reason: null },
    { creatureId: 'wolf-pup', name: 'Filhote de Lobo', risk: 'HIGH', durationMs: 30_000, available: false, reason: 'TOO_WOUNDED' },
  ],
};
const event = (type: 'ACTION_STARTED' | 'ACTION_COMPLETED', payload: Record<string, unknown>) => ({ eventId: 1, type, characterId: 'c1', jobId: 'j', occurredAt: 0, payload });

describe('área de caça (spec 013 FR-005)', () => {
  it('os dois biomas de maior parte, com o nome do bioma; sem habitat (servidor antigo), nada', () => {
    const habitat = [{ biome: 'FOREST', share: 0.8 }, { biome: 'PLAINS', share: 0.15 }, { biome: 'WATER', share: 0.05 }];
    expect(huntAreaText({ biome: 'FOREST', habitat, creatures: [] })).toBe('Área: Floresta 80% · Planície 15%');
    expect(huntAreaText({ biome: 'CAVE_STONE', habitat: [{ biome: 'CAVE_STONE', share: 1 }], creatures: [] })).toBe('Área: Caverna de Pedra 100%');
    expect(huntAreaText({ biome: 'FOREST', creatures: [] })).toBeNull();
    expect(huntAreaText(null)).toBeNull();
  });
});

describe('hunt-view (spec 006 FR-012, FR-013)', () => {
  it('vida: cheia, regenerando com o tempo até encher, e parada na caçada', () => {
    expect(healthText({ current: 100, max: 100, fullAt: null }, 0)).toEqual({ short: 'Vida 100/100', long: 'Vida 100/100', current: 100, max: 100 });
    expect(healthText({ current: 76, max: 100, fullAt: 144_000 }, 0)).toEqual({ short: 'Vida 76/100', long: 'Vida 76/100 · cheia em 2 min 24 s', current: 76, max: 100 });
    expect(healthText({ current: 76, max: 100, fullAt: 30_000 }, 0).long).toBe('Vida 76/100 · cheia em 30 s');
    // o relógio local passou do fim estimado antes da reconsulta: não mostra tempo negativo
    expect(healthText({ current: 99, max: 100, fullAt: 1_000 }, 5_000).long).toBe('Vida 99/100 · cheia em instantes');
    expect(healthText({ current: 40, max: 100, fullAt: null }, 0).long).toBe('Vida 40/100 · sem regenerar durante a caçada');
    expect(formatWait(600_000)).toBe('10 min');
    expect(formatWait(59_400)).toBe('60 s');
  });

  it('vida sobe na tela entre leituras, pelo ritmo do servidor (achado do T-701: a barra ficava parada em 1)', () => {
    // vida 1 lida em 0, cheia em 594 s (99 pontos de 6 s)
    const hurt = { current: 1, max: 100, fullAt: 594_000, msPerPoint: 6000 };
    expect(healthText(hurt, 0).short).toBe('Vida 1/100');
    expect(healthText(hurt, 5_999).short).toBe('Vida 1/100');
    expect(healthText(hurt, 6_000).short).toBe('Vida 2/100');
    expect(healthText(hurt, 60_000)).toEqual({ short: 'Vida 11/100', long: 'Vida 11/100 · cheia em 8 min 54 s', current: 11, max: 100 });
    expect(healthText(hurt, 594_000)).toEqual({ short: 'Vida 100/100', long: 'Vida 100/100', current: 100, max: 100 });
    expect(healthText(hurt, 700_000).short).toBe('Vida 100/100');
    // relógio local atrás do servidor: nunca mostra menos do que a leitura
    expect(healthText(hurt, -60_000).short).toBe('Vida 1/100');
    // servidor sem o ritmo (anterior a este achado): mostra a leitura, como antes
    expect(healthText({ current: 1, max: 100, fullAt: 594_000 }, 60_000).short).toBe('Vida 1/100');
  });

  it('ações de caça: risco em faixa, duração, e o motivo quando não dá; ocupado bloqueia tudo', () => {
    expect(huntActions(OPTIONS, HERO)).toEqual([
      { kind: 'hunt', creatureId: 'wild-boar', label: 'Caçar Javali · 20,0 s', target: 'Javali', time: '20,0 s', risk: 'Risco baixo', enabled: true },
      { kind: 'hunt', creatureId: 'wolf-pup', label: 'Caçar Filhote de Lobo · 30,0 s', target: 'Filhote de Lobo', time: '30,0 s', risk: 'Risco alto', enabled: false, hint: 'Você está ferido demais para caçar.' },
    ]);
    const busy = { activeJob: { jobId: 'j', type: 'GATHER' } } as unknown as CharacterState;
    expect(huntActions(OPTIONS, busy)[0]).toMatchObject({ enabled: false, hint: 'Seu personagem já está ocupado.' });
    expect(huntActions(null, HERO)).toEqual([]);
    expect(RISK_LABEL.MEDIUM).toBe('Risco médio');
  });

  it('relato da caçada: vitória com loot e ganhos, derrota, fuga, criatura fora do catálogo', () => {
    const report = { creatureId: 'wild-boar', result: 'VICTORY', ticks: 9, hitsDealt: 5, hitsTaken: 4, damageDealt: 40, damageTaken: 24, health: 76 };
    expect(huntCompletedText({ ...report, loot: [{ itemId: 'boar-hide', quantity: 2 }, { itemId: 'raw-meat', quantity: 1 }], gains: { attack: 1, defense: 0 } }, CATALOG, { attack: 'combat', defense: 'defense' })).toEqual({
      tone: 'success',
      text: 'Venceu Javali: +2 Couro de Javali, +1 Carne Crua · −24 vida · Combate +0,1',
    });
    expect(huntCompletedText({ ...report, loot: [], gains: { attack: 0, defense: 0 } }, CATALOG).text).toBe('Venceu Javali: nada aproveitável · −24 vida');
    expect(huntCompletedText({ ...report, result: 'DEFEAT', health: 1, loot: [], gains: { attack: 1, defense: 1 } }, CATALOG)).toEqual({
      tone: 'warning',
      text: 'Derrotado por Javali · vida 1 · Combate +0,1 · Defesa +0,1',
    });
    expect(huntCompletedText({ ...report, creatureId: 'x', result: 'ESCAPED', damageTaken: 0, loot: [], gains: { attack: 0, defense: 0 } }, CATALOG)).toEqual({ tone: 'info', text: 'x escapou' });
  });

  it('diário e Ações Ativas narram a caçada', () => {
    expect(journalEntry(event('ACTION_STARTED', { creatureId: 'wild-boar', completesAt: 9 }), CATALOG)?.text).toBe('Começou: caçar Javali');
    const done = journalEntry(event('ACTION_COMPLETED', { creatureId: 'wild-boar', result: 'DEFEAT', damageTaken: 99, health: 1, loot: [], gains: { attack: 0, defense: 0 } }), CATALOG);
    expect(done).toMatchObject({ tone: 'warning', text: 'Derrotado por Javali · vida 1', notify: true });
    expect(jobLabel({ jobId: 'j', type: 'HUNT', resourceId: null, creatureId: 'wild-boar', target: { q: 0, r: 0 }, completesAt: 1 }, CATALOG)).toBe('Caçando Javali');
    expect(jobLabel({ jobId: 'j', type: 'HUNT', resourceId: null, target: { q: 0, r: 0 }, completesAt: 1 }, null)).toBe('Caçando');
  });
});
