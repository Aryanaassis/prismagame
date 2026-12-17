/** Testes de domínio puro da Fauna Viva (spec 042 SC-001; Estudo 22). */
import { spawnRegionFauna, stepFaunaEntity, type FaunaSpec, type FaunaTileSample } from '../../src/domain/fauna';
import { hexDistance } from '../../src/domain/hex';
import { seededRng } from '../../src/domain/random';

const ELUSIVE_SPEC: FaunaSpec = {
  id: 'forest-sprite', name: 'Espírito da Floresta', biomes: ['FOREST'], tier: 2,
  behavior: 'ELUSIVE', role: 'PREY', health: 45, moveTimeMs: 460, leashRadius: 6, aggroRadius: 3,
};

const AGGRO_SPEC: FaunaSpec = {
  id: 'forest-wolf', name: 'Lobo da Floresta', biomes: ['FOREST'], tier: 2,
  behavior: 'AGGRESSIVE', role: 'SKIRMISHER', health: 80, moveTimeMs: 560, leashRadius: 4, aggroRadius: 3,
};

const TILES: FaunaTileSample[] = [
  { coord: { q: 0, r: 0 }, terrain: 'FOREST', walkable: true, sanctuary: false },
  { coord: { q: 1, r: 0 }, terrain: 'FOREST', walkable: true, sanctuary: false },
  { coord: { q: 2, r: 0 }, terrain: 'FOREST', walkable: true, sanctuary: true },
  { coord: { q: -1, r: 0 }, terrain: 'FOREST', walkable: true, sanctuary: false },
  { coord: { q: 0, r: 1 }, terrain: 'WATER', walkable: false, sanctuary: false },
];

describe('fauna domain (spec 042)', () => {
  it('spawnRegionFauna só posiciona criaturas em hexes transitáveis fora de Santuário', () => {
    const entities = spawnRegionFauna({
      regionKey: 'reg:0,0', tiles: TILES, specs: [AGGRO_SPEC], rng: seededRng(42), level: 0, now: 1_000, maxCount: 4,
    });
    expect(entities.length).toBe(3);
    for (const e of entities) {
      expect(e.coord).not.toEqual({ q: 2, r: 0 });
      expect(e.coord).not.toEqual({ q: 0, r: 1 });
    }
  });

  it('criatura ELUSIVE foge na direção oposta quando jogador se aproxima', () => {
    const base = {
      id: 'e1', speciesId: ELUSIVE_SPEC.id, name: ELUSIVE_SPEC.name, behavior: ELUSIVE_SPEC.behavior, role: ELUSIVE_SPEC.role,
      tier: 2, level: 0, coord: { q: 0, r: 0 }, target: null, stepCompletesAt: null, leashOrigin: { q: 0, r: 0 },
      state: 'IDLE' as const, hp: 45, maxHp: 45, nextDecisionAt: 0,
    };
    const next = stepFaunaEntity(base, ELUSIVE_SPEC, {
      now: 1_000, players: [{ q: 1, r: 0 }], rng: seededRng(1), walkable: () => true, sanctuary: () => false,
    });
    expect(next.state).toBe('FLEE');
    expect(next.target).not.toBeNull();
    expect(hexDistance(next.target!, { q: 1, r: 0 })).toBeGreaterThan(1);
  });

  it('criatura AGGRESSIVE persegue fora de Santuário, ignora jogador em Santuário e respeita leash', () => {
    const base = {
      id: 'e2', speciesId: AGGRO_SPEC.id, name: AGGRO_SPEC.name, behavior: AGGRO_SPEC.behavior, role: AGGRO_SPEC.role,
      tier: 2, level: 0, coord: { q: 0, r: 0 }, target: null, stepCompletesAt: null, leashOrigin: { q: 0, r: 0 },
      state: 'IDLE' as const, hp: 80, maxHp: 80, nextDecisionAt: 0,
    };
    const chasing = stepFaunaEntity(base, AGGRO_SPEC, {
      now: 1_000, players: [{ q: 3, r: 0 }], rng: seededRng(2), walkable: () => true, sanctuary: () => false,
    });
    expect(chasing.state).toBe('ALERT');
    expect(chasing.target).toEqual({ q: 1, r: 0 });

    // Jogador dentro de Santuário não gera perseguição
    const safe = stepFaunaEntity(base, AGGRO_SPEC, {
      now: 1_000, players: [{ q: 2, r: 0 }], rng: seededRng(2), walkable: () => true, sanctuary: (c) => c.q === 2 && c.r === 0,
    });
    expect(safe.state).not.toBe('ALERT');

    // Fora do leashRadius: retorna para a origem
    const far = { ...base, coord: { q: 6, r: 0 } };
    const returning = stepFaunaEntity(far, AGGRO_SPEC, {
      now: 1_000, players: [], rng: seededRng(3), walkable: () => true, sanctuary: () => false,
    });
    expect(returning.state).toBe('RETURN');
    expect(hexDistance(returning.target!, base.leashOrigin)).toBeLessThan(6);
  });

  const wolf = (over = {}) => ({
    id: 'w', speciesId: AGGRO_SPEC.id, name: AGGRO_SPEC.name, behavior: AGGRO_SPEC.behavior, role: AGGRO_SPEC.role,
    tier: 2, level: 0, coord: { q: 0, r: 0 }, target: null, stepCompletesAt: null, leashOrigin: { q: 0, r: 0 },
    state: 'IDLE' as const, hp: 80, maxHp: 80, nextDecisionAt: 0, ...over,
  });
  const ctx = (over = {}) => ({ now: 1_000, players: [] as { q: number; r: number }[], rng: seededRng(5), walkable: () => true, sanctuary: () => false, ...over });

  it('bordas da IA: colado no jogador fica em alerta; sem vizinho livre descansa; passo em curso espera; ao chegar decide', () => {
    expect(stepFaunaEntity(wolf(), AGGRO_SPEC, ctx({ players: [{ q: 1, r: 0 }] }))).toMatchObject({ state: 'ALERT', target: null });
    expect(stepFaunaEntity(wolf(), AGGRO_SPEC, ctx({ walkable: () => false }))).toMatchObject({ state: 'IDLE' });
    const walking = wolf({ target: { q: 1, r: 0 }, stepCompletesAt: 2_000, state: 'WANDER' });
    expect(stepFaunaEntity(walking, AGGRO_SPEC, ctx())).toBe(walking);
    expect(stepFaunaEntity(walking, AGGRO_SPEC, ctx({ now: 2_000 }))).toMatchObject({ coord: { q: 1, r: 0 }, state: 'IDLE' });
    const chasing = wolf({ target: { q: 1, r: 0 }, stepCompletesAt: 2_000, state: 'ALERT' });
    expect(stepFaunaEntity(chasing, AGGRO_SPEC, ctx({ now: 2_000 }))).toMatchObject({ coord: { q: 1, r: 0 }, state: 'ALERT', nextDecisionAt: 2_200 });
    expect(stepFaunaEntity(wolf({ nextDecisionAt: 5_000 }), AGGRO_SPEC, ctx())).toMatchObject({ nextDecisionAt: 5_000 });
  });

  it('o espírito encurralado (sem saída que afaste) não foge; na borda da coleira a fera não persegue', () => {
    const sprite = { ...wolf(), speciesId: ELUSIVE_SPEC.id, behavior: ELUSIVE_SPEC.behavior, role: ELUSIVE_SPEC.role };
    const cornered = stepFaunaEntity(sprite, ELUSIVE_SPEC, ctx({ players: [{ q: -1, r: 0 }], walkable: (c: { q: number; r: number }) => c.q === -1 && c.r === 0 }));
    expect(cornered.state).not.toBe('FLEE');
    // na borda da coleira, a fera não começa perseguição nova (volta para a origem)
    expect(stepFaunaEntity(wolf({ coord: { q: 4, r: 0 } }), AGGRO_SPEC, ctx({ players: [{ q: 6, r: 0 }] })).state).not.toBe('ALERT');
  });

  it('sem espécie ou sem hexágono do bioma, nada nasce', () => {
    expect(spawnRegionFauna({ regionKey: 'r', tiles: TILES, specs: [], rng: seededRng(1), level: 0, now: 0, maxCount: 4 })).toEqual([]);
    expect(spawnRegionFauna({ regionKey: 'r', tiles: TILES.filter((t) => t.terrain === 'WATER'), specs: [AGGRO_SPEC], rng: seededRng(1), level: 0, now: 0, maxCount: 4 })).toEqual([]);
    expect(spawnRegionFauna({ regionKey: 'r', tiles: [{ coord: { q: 0, r: 0 }, terrain: 'DESERT', walkable: true, sanctuary: false }], specs: [AGGRO_SPEC], rng: seededRng(1), level: 0, now: 0, maxCount: 4 })).toEqual([]);
  });
});
