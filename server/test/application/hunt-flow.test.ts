/**
 * Fluxo da ação HUNT (spec 006 incremento 4): início com o retrato do caçador e da criatura, resolução idempotente com
 * loot, skills, vida e evento; cancelamento sem loot; opções de caça com risco (FR-002, FR-007, FR-011 a FR-013; SC-004).
 */
import { huntOptions, startHunt } from '../../src/application/start-hunt';
import { resolveJob } from '../../src/application/resolve-job';
import { reconcileJobs } from '../../src/application/reconcile-jobs';
import { viewCharacter } from '../../src/application/queries';
import type { CreatureContent } from '../../src/domain/game-content';
import { fixedRng } from '../../src/domain/random';
import { BOAR, buildWorld, characterSeed } from '../support/world';

const ITEMS = {
  'stone-spear': { weightGrams: 2000, weaponDamage: 8, weaponAttribute: 'dexterity' as const },
  'leather-jerkin': { weightGrams: 3000, armorValue: 60 },
  'boar-hide': { weightGrams: 800 },
  'raw-meat': { weightGrams: 500 },
  'grimoire-frag-forest': { weightGrams: 50 },
  'preservation-seal': { weightGrams: 120 },
};
const COMBAT = { attackSkillId: 'combat', defenseSkillId: 'defense' };
const START = { playerId: 'player-of-c1', characterId: 'c1', creatureId: 'wild-boar' };

/**
 * Caçador com Lança numa Floresta (0,0), com um Deserto ao lado (1,0), na mesma célula de Região; outro Deserto em
 * (11,−5), na célula vizinha; `rolls` fixa os sorteios da caçada.
 */
function hunt(overrides: Partial<ReturnType<typeof characterSeed>> = {}, rolls?: number[], creature: CreatureContent = BOAR) {
  const w = buildWorld({
    characters: [characterSeed('c1', { inventory: { 'stone-spear': 1 }, ...overrides })],
    items: ITEMS,
    tiles: [
      { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: {} },
      { coord: { q: 1, r: 0 }, terrain: 'DESERT', resources: {} },
      { coord: { q: 11, r: -5 }, terrain: 'DESERT', resources: {} },
    ],
    resources: [],
    creatures: [creature],
  });
  const base = { ...w.deps, combat: COMBAT };
  const deps = rolls ? { ...base, huntRng: () => fixedRng(rolls) } : base;
  return { ...w, deps };
}

/** Quantidade de um item no inventário do personagem (todas as qualidades). */
function held(w: ReturnType<typeof hunt>, itemId: string): number {
  return Object.entries(w.uow.snapshot().inventories.c1 ?? {}).filter(([key]) => key.split('#')[0] === itemId).reduce((sum, [, n]) => sum + n, 0);
}

describe('StartHunt — Fluxo de Ação (IMM-002, FR-002)', () => {
  it('cria o job com o retrato do caçador e da criatura, fixa a vida, ocupa, agenda e registra evento', async () => {
    const w = hunt();
    const result = await startHunt(w.deps, START);

    expect(result).toEqual({ ok: true, jobId: 'job-1', completesAt: w.clock.now() + 12_000 });
    const snap = w.uow.snapshot();
    expect(snap.jobs['job-1']).toMatchObject({ type: 'HUNT', resourceId: null, status: 'PENDING', target: { q: 0, r: 0 } });
    expect(snap.jobs['job-1']?.hunt).toEqual({
      creature: BOAR,
      hunter: { attackSkill: 0, defenseSkill: 0, health: 100, rawDamage: 8 * 1.05, armor: 0 },
      skillIds: { attack: 'combat', defense: 'defense' },
    });
    expect(snap.characters.c1?.health).toEqual({ current: 100, max: 100, updatedAt: w.clock.now() });
    expect(snap.characters.c1?.busyJobId).toBe('job-1');
    expect(w.scheduler.scheduled).toEqual([{ jobId: 'job-1', runAt: w.clock.now() + 12_000 }]);
    expect(snap.events.at(-1)).toMatchObject({ type: 'ACTION_STARTED', payload: { creatureId: 'wild-boar', completesAt: w.clock.now() + 12_000 } });
  });

  it('a vida do caçador é a regenerada até o início; a duração cai com a skill de Combate (IMM-004)', async () => {
    const w = hunt({ health: { current: 40, max: 100, updatedAt: 1_000_000 - 60_000 }, skills: [{ skillId: 'combat', value: 1000, isLocked: false }] });
    expect(await startHunt(w.deps, START)).toMatchObject({ completesAt: w.clock.now() + 6_000 });
    expect(w.uow.snapshot().jobs['job-1']?.hunt?.hunter).toMatchObject({ attackSkill: 1000, health: 50 });
    expect(w.uow.snapshot().characters.c1?.health).toEqual({ current: 50, max: 100, updatedAt: w.clock.now() });
  });

  it('a armadura do inventário entra no retrato, com o fator de qualidade (Q7, Q8)', async () => {
    const w = hunt({ inventory: { 'stone-spear': 1, 'leather-jerkin#EXCELLENT': 1 } });
    await startHunt(w.deps, START);
    expect(w.uow.snapshot().jobs['job-1']?.hunt?.hunter.armor).toBeCloseTo(60 * 1.15);
  });

  it.each([
    ['personagem de outro jogador', { ...START, playerId: 'intruso' }, 'FORBIDDEN'],
    ['personagem inexistente', { ...START, characterId: 'nao-existe' }, 'CHARACTER_NOT_FOUND'],
    ['criatura desconhecida', { ...START, creatureId: 'dragao' }, 'UNKNOWN_CREATURE'],
  ])('recusa %s', async (_label, input, reason) => {
    const w = hunt();
    expect(await startHunt(w.deps, input)).toEqual({ ok: false, reason });
    expect(w.uow.snapshot().jobs).toEqual({});
  });

  it.each([
    ['criatura que não vive na área', { position: { q: 11, r: -5 } }, 'CREATURE_NOT_HERE'],
    ['vida abaixo de 30%', { health: { current: 29, max: 100, updatedAt: 1_000_000 } }, 'TOO_WOUNDED'],
    ['peso do pior caso de loot', { inventoryWeightMax: 3_000 }, 'OVERWEIGHT'],
  ])('recusa %s e nada muda', async (_label, overrides, reason) => {
    const w = hunt(overrides);
    const before = w.uow.snapshot().characters.c1?.health;
    expect(await startHunt(w.deps, START)).toEqual({ ok: false, reason });
    expect(w.uow.snapshot().events).toEqual([]);
    expect(w.uow.snapshot().characters.c1?.health).toEqual(before);
  });

  it('segundo pedido enquanto caça: BUSY', async () => {
    const w = hunt();
    await startHunt(w.deps, START);
    expect(await startHunt(w.deps, START)).toEqual({ ok: false, reason: 'BUSY' });
  });
});

describe('Resolução do HUNT (FR-003, FR-007, FR-008, FR-011, FR-012)', () => {
  it('vitória: entrega o loot (Comum), sobe Combate e Defesa, grava a vida, libera e relata', async () => {
    // todos os golpes acertam: a Lança tira 8, o Javali cai no 5º golpe (tick 9) depois de acertar 4 × 6; loot e ganhos com 0,1
    const w = hunt({}, [0.1]);
    await startHunt(w.deps, START);
    w.clock.advance(12_000);

    expect(await resolveJob(w.deps, 'job-1')).toBe('RESOLVED');
    const snap = w.uow.snapshot();
    expect(snap.inventories.c1).toEqual({ 'stone-spear': 1, 'boar-hide': 1, 'raw-meat': 2 });
    expect(snap.characters.c1?.inventoryWeightCurrent).toBe(2000 + 800 + 1000);
    expect(snap.characters.c1?.skills).toEqual(expect.arrayContaining([
      { skillId: 'combat', value: 1, isLocked: false },
      { skillId: 'defense', value: 1, isLocked: false },
    ]));
    expect(snap.characters.c1?.health).toEqual({ current: 76, max: 100, updatedAt: w.clock.now() });
    expect(snap.characters.c1?.busyJobId).toBeNull();
    expect(snap.jobs['job-1']?.status).toBe('DONE');
    expect(snap.events.at(-1)).toMatchObject({
      type: 'ACTION_COMPLETED',
      payload: {
        creatureId: 'wild-boar', result: 'VICTORY', ticks: 9, hitsDealt: 5, hitsTaken: 4, damageTaken: 24, health: 76,
        loot: [{ itemId: 'boar-hide', quantity: 1 }, { itemId: 'raw-meat', quantity: 2 }], gains: { attack: 1, defense: 1 },
      },
    });
  });

  it('derrota: sem loot, a vida fica em 1 (Q4) e nada mais se perde', async () => {
    const w = hunt({}, [0.1], { ...BOAR, damage: 60 });
    await startHunt(w.deps, START);
    w.clock.advance(12_000);
    await resolveJob(w.deps, 'job-1');

    const snap = w.uow.snapshot();
    expect(snap.inventories.c1).toEqual({ 'stone-spear': 1 });
    expect(snap.characters.c1?.health.current).toBe(1);
    expect(snap.events.at(-1)).toMatchObject({ type: 'ACTION_COMPLETED', payload: { result: 'DEFEAT', loot: [], health: 1 } });
  });

  it('a caçada termina com a criatura do início, mesmo que o conteúdo mude (mundo vivo, FR-014)', async () => {
    const w = hunt({}, [0.1]);
    await startHunt(w.deps, START);
    w.uow.replaceCreature({ ...BOAR, loot: [{ itemId: 'boar-hide', chance: 1, quantity: 5 }] });
    w.clock.advance(12_000);
    await resolveJob(w.deps, 'job-1');
    expect(held(w, 'boar-hide')).toBe(1);
  });

  it('a semente é o job: a mesma caçada dá sempre o mesmo relato (FR-003)', async () => {
    const reports = [];
    for (let i = 0; i < 2; i++) {
      const w = hunt();
      await startHunt(w.deps, START);
      w.clock.advance(12_000);
      await resolveJob(w.deps, 'job-1');
      reports.push(w.uow.snapshot().events.at(-1)?.payload);
    }
    expect(reports[0]).toEqual(reports[1]);
  });

  it('personagem offline no vencimento: cancela sem loot e sem mexer na vida (Q10)', async () => {
    const w = hunt({}, [0.1]);
    await startHunt(w.deps, START);
    const health = w.uow.snapshot().characters.c1?.health;
    w.uow.setOnline('c1', false);
    w.clock.advance(12_000);

    expect(await resolveJob(w.deps, 'job-1')).toBe('CANCELLED');
    const snap = w.uow.snapshot();
    expect(snap.inventories.c1).toEqual({ 'stone-spear': 1 });
    expect(snap.characters.c1?.health).toEqual(health);
    expect(snap.characters.c1?.busyJobId).toBeNull();
    expect(snap.events.at(-1)).toEqual(expect.objectContaining({ type: 'ACTION_CANCELLED', payload: { reason: 'OFFLINE' } }));
  });

  it('durante a caçada a vida não regenera na leitura (fullAt null)', async () => {
    const w = hunt({ health: { current: 50, max: 100, updatedAt: 1_000_000 } });
    await startHunt(w.deps, START);
    w.clock.advance(6_000);
    const seen = await viewCharacter(w.uow.queries(), 'player-of-c1', 'c1', w.clock.now());
    expect(seen).toMatchObject({ ok: true, character: { health: { current: 50, max: 100, fullAt: null }, activeJob: { type: 'HUNT', creatureId: 'wild-boar' } } });
  });
});

describe('SC-004 — conservação na caçada', () => {
  it('o loot entra uma vez só, com resolução repetida e concorrente', async () => {
    const w = hunt({}, [0.1]);
    await startHunt(w.deps, START);
    w.clock.advance(12_000);

    const outcomes = await Promise.all([1, 2, 3].map(() => resolveJob(w.deps, 'job-1')));
    expect(outcomes.filter((o) => o === 'RESOLVED')).toHaveLength(1);
    expect(await resolveJob(w.deps, 'job-1')).toBe('SKIPPED');
    expect((await reconcileJobs(w.deps, { graceMs: 0, batchSize: 10 })).resolved).toBe(0);
    expect(held(w, 'boar-hide')).toBe(1);
    expect(held(w, 'raw-meat')).toBe(2);
  });

  it('falha no meio da resolução desfaz tudo e o reconciliador conclui depois', async () => {
    const w = hunt({}, [0.1]);
    await startHunt(w.deps, START);
    w.clock.advance(12_000);
    w.uow.failNext('setHealth');
    await expect(resolveJob(w.deps, 'job-1')).rejects.toThrow();
    expect(w.uow.snapshot().jobs['job-1']?.status).toBe('PENDING');
    expect(held(w, 'boar-hide')).toBe(0);

    expect(await reconcileJobs(w.deps, { graceMs: 0, batchSize: 10 })).toEqual({ resolved: 1, skipped: 0, cancelled: 0 });
    expect(held(w, 'boar-hide')).toBe(1);
  });
});

describe('Opções de caça (FR-013, Q11)', () => {
  it('lista as criaturas da área, com faixa de risco, duração e o motivo quando não dá', async () => {
    const w = hunt();
    expect(await huntOptions(w.deps, { playerId: 'player-of-c1', characterId: 'c1' })).toEqual({
      ok: true,
      biome: 'DESERT',
      habitat: [{ biome: 'DESERT', share: 0.5 }, { biome: 'FOREST', share: 0.5 }],
      creatures: [{ creatureId: 'wild-boar', name: 'Javali Selvagem', risk: 'LOW', durationMs: 12_000, available: true, reason: null }],
      healthReadyAt: null,
    });
    // ferido: a hora em que a vida volta ao mínimo, para o cliente reabrir a caça sozinho (achado do T-701)
    const hurt = hunt({ health: { current: 10, max: 100, updatedAt: 1_000_000 } });
    expect(await huntOptions(hurt.deps, { playerId: 'player-of-c1', characterId: 'c1' })).toMatchObject({
      creatures: [{ creatureId: 'wild-boar', available: false, reason: 'TOO_WOUNDED' }],
      healthReadyAt: 1_000_000 + 20 * 6000,
    });
    // ocupado: o fim da ação já faz o cliente ler de novo, então não há hora a esperar
    const busyHurt = hunt({ health: { current: 10, max: 100, updatedAt: 1_000_000 } });
    await busyHurt.uow.run((store) => store.setCharacterBusy('c1', 'outro-job'));
    expect(await huntOptions(busyHurt.deps, { playerId: 'player-of-c1', characterId: 'c1' })).toMatchObject({
      creatures: [{ creatureId: 'wild-boar', available: false, reason: 'BUSY' }],
      healthReadyAt: null,
    });
    const desert = hunt({ position: { q: 11, r: -5 } });
    expect(await huntOptions(desert.deps, { playerId: 'player-of-c1', characterId: 'c1' })).toEqual({ ok: true, biome: 'DESERT', habitat: [{ biome: 'DESERT', share: 1 }], creatures: [], healthReadyAt: null });
    expect(await huntOptions(w.deps, { playerId: 'intruso', characterId: 'c1' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await huntOptions(w.deps, { playerId: 'player-of-c1', characterId: 'x' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    // área sem hexágonos (fora do mundo): nenhum bioma, nenhuma criatura, e caçar é recusado
    const lost = hunt({ position: { q: 5, r: 5 } });
    expect(await huntOptions(lost.deps, { playerId: 'player-of-c1', characterId: 'c1' })).toEqual({ ok: true, biome: '', habitat: [], creatures: [], healthReadyAt: null });
    expect(await startHunt(lost.deps, START)).toEqual({ ok: false, reason: 'CREATURE_NOT_HERE' });
  });
});

describe('Caça por área (spec 013)', () => {
  const WOLF: CreatureContent = { ...BOAR, id: 'wolf-pup', name: 'Filhote de Lobo', biomes: ['FOREST'] };
  const BAT: CreatureContent = { ...BOAR, id: 'cave-bat', name: 'Morcego da Caverna', biomes: ['CAVE_STONE'] };
  const ring = (center: { q: number; r: number }, n: number, terrain: string, level: 0 | -1 = 0) =>
    Array.from({ length: n }, (_, k) => ({ coord: { q: center.q + k, r: center.r }, level, terrain, resources: {} }));
  const world = (tiles: ReturnType<typeof ring>, over: Partial<ReturnType<typeof characterSeed>> = {}) => {
    const w = buildWorld({ characters: [characterSeed('c1', { inventory: { 'stone-spear': 1 }, ...over })], items: ITEMS, tiles, resources: [], creatures: [BOAR, WOLF, BAT] });
    return { ...w, deps: { ...w.deps, combat: COMBAT } };
  };
  const ids = async (w: ReturnType<typeof world>) => {
    const r = await huntOptions(w.deps, { playerId: 'player-of-c1', characterId: 'c1' });
    return r.ok ? r.creatures.map((c) => c.creatureId) : [];
  };

  it('clareira: o personagem na planície, dentro de uma célula de floresta, vê o lobo', async () => {
    // (0,0) a (2,0) planície, (3,0) a (5,0) e (−5..−1, 0) floresta: 3 de planície em 11
    const w = world([...ring({ q: 0, r: 0 }, 3, 'PLAINS'), ...ring({ q: 3, r: 0 }, 3, 'FOREST'), ...ring({ q: -5, r: 0 }, 5, 'FOREST')]);
    expect(await ids(w)).toEqual(['wild-boar', 'wolf-pup']);
    expect(await startHunt(w.deps, { ...START, creatureId: 'wolf-pup' })).toMatchObject({ ok: true });
  });

  it('bioma raro na célula: abaixo de 10%, o lobo não está, e caçá-lo é recusado', async () => {
    const w = world([...ring({ q: -5, r: 0 }, 11, 'DESERT'), ...ring({ q: -5, r: 1 }, 10, 'DESERT'), { coord: { q: 0, r: -1 }, level: 0, terrain: 'FOREST', resources: {} }]);
    expect(await ids(w)).toEqual([]);
    expect(await startHunt(w.deps, { ...START, creatureId: 'wolf-pup' })).toEqual({ ok: false, reason: 'CREATURE_NOT_HERE' });
  });

  it('caverna: as criaturas do nível −1, e não as da superfície em cima', async () => {
    const w = world([...ring({ q: 0, r: 0 }, 5, 'FOREST'), ...ring({ q: 0, r: 0 }, 5, 'CAVE_STONE', -1)], { level: -1 });
    expect(await ids(w)).toEqual(['cave-bat']);
    expect(await startHunt(w.deps, { ...START, creatureId: 'cave-bat' })).toMatchObject({ ok: true });
  });
});

describe('Caçada com magia (DEC-115, opções B+D)', () => {
  /** Caçador que aprendeu Raízes Enredantes (custo vital 10 na skill 0) e carrega um fragmento das Matas. */
  async function withSpell(fragment: string, creature: CreatureContent = BOAR) {
    const w = hunt({ inventory: { 'stone-spear': 1, [fragment]: 2 } }, [0.1], creature);
    await w.uow.run((s) => s.magic.unlockSpells('c1', ['thorn-bind'], w.clock.now()));
    return w;
  }

  it('o custo vital entra no retrato do caçador e não é devolvido ao fim da caçada', async () => {
    const w = await withSpell('grimoire-frag-forest', { ...BOAR, damage: 0 });
    expect(await startHunt(w.deps, { ...START, spellId: 'thorn-bind' })).toMatchObject({ ok: true });
    expect(w.uow.snapshot().jobs['job-1']?.hunt?.hunter.health).toBe(95);
    expect(w.uow.snapshot().characters.c1?.health.current).toBe(95);

    // a outra metade saiu da mana (spec 073)
    expect(w.uow.snapshot().characters.c1?.vitals?.mana.current).toBe(95);

    w.clock.advance(12_000);
    await resolveJob(w.deps, 'job-1');
    expect(w.uow.snapshot().characters.c1?.health.current).toBe(95);
  });

  it('consome o fragmento na qualidade que o caçador tem, não só a Comum', async () => {
    const w = await withSpell('grimoire-frag-forest#EXCELLENT');
    expect(await startHunt(w.deps, { ...START, spellId: 'thorn-bind' })).toMatchObject({ ok: true });
    expect(held(w, 'grimoire-frag-forest')).toBe(1);
  });

  it('sem fragmento, a magia é recusada e nada é cobrado', async () => {
    const w = hunt();
    await w.uow.run((s) => s.magic.unlockSpells('c1', ['thorn-bind'], w.clock.now()));
    expect(await startHunt(w.deps, { ...START, spellId: 'thorn-bind' })).toEqual({ ok: false, reason: 'MISSING_FRAGMENT' });
    expect(w.uow.snapshot().characters.c1?.health.current).toBe(100);
  });

  /** Conhece Bastião Vivo (tomo: 22 de vida, −1 Constituição por 5 min) e carrega o fragmento e o Selo de Preservação. */
  async function withTome(extra: Record<string, number> = {}) {
    const w = hunt({ inventory: { 'stone-spear': 1, 'grimoire-frag-forest': 1, ...extra } }, [0.1], { ...BOAR, damage: 0 });
    await w.uow.run((s) => s.magic.unlockSpells('c1', ['living-fortress'], w.clock.now()));
    return w;
  }
  const profile = (w: Awaited<ReturnType<typeof withTome>>) => w.uow.run((s) => s.magic.getProfile('c1', w.clock.now()));

  it('spec 060: a caçada paga o dreno de atributo e pode dar maestria, como o treino', async () => {
    const w = await withTome();
    expect(await startHunt(w.deps, { ...START, spellId: 'living-fortress' })).toMatchObject({ ok: true });
    const after = await profile(w);
    expect(after.drains).toMatchObject([{ stat: 'constitution', amount: 1, expiresAt: w.clock.now() + 300_000 }]);
    // o dreno desta conjuração só pesa na próxima luta
    expect(w.uow.snapshot().jobs['job-1']?.hunt?.hunter.frailty).toBeUndefined();
    expect([0, 3]).toContain(after.spellSkills['living-fortress']);
  });

  it('spec 060: a contramedida é gasta e segura o dreno; sem ela no inventário, recusa sem cobrar nada', async () => {
    const w = await withTome({ 'preservation-seal': 1 });
    expect(await startHunt(w.deps, { ...START, spellId: 'living-fortress', mitigationItemId: 'preservation-seal' })).toMatchObject({ ok: true });
    expect(held(w, 'preservation-seal')).toBe(0);
    expect(held(w, 'grimoire-frag-forest')).toBe(0);
    expect((await profile(w)).drains).toEqual([]);
    expect(w.uow.snapshot().characters.c1?.health.current).toBe(100 - (17 - 8)); // 22 com o Selo são 17; a mana paga 8 (spec 073)

    const poor = await withTome();
    expect(await startHunt(poor.deps, { ...START, spellId: 'living-fortress', mitigationItemId: 'preservation-seal' })).toEqual({ ok: false, reason: 'MISSING_MITIGATION' });
    expect(held(poor, 'grimoire-frag-forest')).toBe(1);
  });

  it('spec 060: os drenos ativos entram no retrato do caçador, e passam quando vencem', async () => {
    const w = await withTome();
    const now = w.clock.now();
    await w.uow.run(async (s) => {
      await s.magic.addStatDrain('c1', { id: 'd1', stat: 'dexterity', amount: 4, expiresAt: now + 1000 }, now);
      await s.magic.addStatDrain('c1', { id: 'd2', stat: 'constitution', amount: 2, expiresAt: null }, now);
      await s.magic.addStatDrain('c1', { id: 'd3', stat: 'intelligence', amount: 5, expiresAt: now + 1000 }, now);
    });
    expect(await startHunt(w.deps, { ...START, spellId: 'living-fortress' })).toMatchObject({ ok: true });
    const hunter = w.uow.snapshot().jobs['job-1']?.hunt?.hunter;
    expect(hunter?.rawDamage).toBeCloseTo(8 * 1.03);
    expect(hunter?.frailty).toBe(2);
    expect(hunter?.spell?.power).toBe(26);
    expect((await w.uow.run((s) => s.magic.activeDrains('c1', now + 1000))).map((d) => d.id)).toEqual(expect.arrayContaining(['d2']));
    expect((await w.uow.run((s) => s.magic.activeDrains('c1', now + 1000))).map((d) => d.id)).not.toContain('d1');
  });
});
