import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { startMove } from '../../src/application/start-move';
import { viewport } from '../../src/application/queries';
import { hexesInRadius } from '../../src/domain/hex';
import { edgeBetween } from '../../src/domain/modular-build';
import { DEFAULT_RANKS } from '../../src/domain/clan';
import { buildWorld, characterSeed } from '../support/world';

/**
 * Um campo de raio 6 (custo 1, passo de 1000 ms) com uma árvore, água, montanha, um arbusto e uma entrada de caverna
 * em (3, -3). Embaixo, só a galeria da entrada até (5, -3) está aberta; o resto da caverna é rocha.
 */
const SPECIAL: Record<string, { terrain?: string; object?: string }> = {
  '1,0': { object: 'TREE' },
  '-1,0': { terrain: 'WATER' },
  '0,-1': { terrain: 'MOUNTAIN' },
  '-1,1': { object: 'BUSH' },
  '3,-3': { object: 'ENTRANCE' },
};
const OPEN_CAVE = new Set(['3,-3', '4,-3', '5,-3']);
const TILES = [
  ...hexesInRadius({ q: 0, r: 0 }, 6).map((coord) => ({ coord, resources: {}, ...SPECIAL[`${coord.q},${coord.r}`] })),
  ...hexesInRadius({ q: 0, r: 0 }, 6).map((coord) => {
    const key = `${coord.q},${coord.r}`;
    return { coord, level: -1 as const, terrain: 'CAVE_STONE', object: key === '3,-3' ? 'ENTRANCE' : OPEN_CAVE.has(key) ? null : 'ROCK', resources: {} };
  }),
];
const OBJECTS = new Map([
  ['TREE', { blocks: true, linksLevels: false }],
  ['ROCK', { blocks: true, linksLevels: false }],
  ['BUSH', { blocks: false, linksLevels: false }],
  ['ENTRANCE', { blocks: false, linksLevels: true }],
]);
const BIOMES = new Map([
  ['WATER', { requiresVessel: true, moveCost: 1 }],
  ['MOUNTAIN', { requiresVessel: false, moveCost: 1.6 }],
]);
const RULES = { moveTimeMs: 1000, climbTimeMs: 3000, biomes: BIOMES, objects: OBJECTS };
const input = { playerId: 'player-of-c1', characterId: 'c1', target: { q: 3, r: 0 } };

function world(characters = [characterSeed('c1')]) {
  const w = buildWorld({ tiles: TILES, characters });
  const resolveDeps = { ...w.deps, walk: RULES };
  return { ...w, moveDeps: { ...w.deps, ...RULES }, resolveDeps, character: () => w.uow.snapshot().characters['c1']! };
}

/** Resolve os passos vencidos até a caminhada acabar; devolve as posições por onde passou. */
async function walkAll(w: ReturnType<typeof world>, jobId = 'job-1'): Promise<string[]> {
  const trail: string[] = [];
  for (let i = 0; i < 50 && w.character().busyJobId === jobId; i++) {
    w.clock.advance(w.uow.snapshot().jobs[jobId]!.completesAt - w.clock.now());
    await resolveJob(w.resolveDeps, jobId);
    const c = w.character();
    trail.push(`${c.position.q},${c.position.r}@${c.level}`);
  }
  return trail;
}

describe('Fluxo de Ação — andar até um destino (spec 009)', () => {
  it('um job só: a posição avança a cada passo, com eventos de progresso, até a chegada', async () => {
    const w = world();
    const now = w.clock.now();
    // reto passaria pela árvore em (1, 0): o caminho desvia e leva 4 passos
    const started = await startMove(w.moveDeps, { ...input, target: { q: 2, r: 0 } });
    expect(started).toEqual({ ok: true, jobId: 'job-1', completesAt: now + 1000, arrivesAt: now + 3000 });
    expect(await startGather(w.deps, { ...input, resourceId: 'wood', target: { q: 0, r: 0 } })).toEqual({ ok: false, reason: 'BUSY' });

    const trail = await walkAll(w);
    expect(trail).toHaveLength(3);
    expect(trail.some((p) => p.startsWith('1,0@'))).toBe(false);
    expect(trail.at(-1)).toBe('2,0@0');
    expect(w.character().busyJobId).toBeNull();
    expect(w.uow.snapshot().jobs['job-1']!.status).toBe('DONE');
    expect(w.uow.snapshot().events.map((e) => e.type)).toEqual(['ACTION_STARTED', 'ACTION_PROGRESS', 'ACTION_PROGRESS', 'ACTION_COMPLETED']);
    expect(w.uow.snapshot().events.at(-1)?.payload).toEqual({ to: { q: 2, r: 0, level: 0 } });
  });

  it('o passo seguinte é agendado pela resolução (FR-004)', async () => {
    const w = world();
    await startMove(w.moveDeps, { ...input, target: { q: 0, r: 2 } });
    w.clock.advance(1000);
    await resolveJob({ ...w.resolveDeps, scheduler: w.scheduler }, 'job-1');
    expect(w.scheduler.scheduled.map((s) => s.runAt - w.clock.now())).toEqual([0, 1000]);
  });

  it('montanha custa mais (spec 003) e o caminho a evita quando a volta é mais curta', async () => {
    const w = world();
    expect(await startMove(w.moveDeps, { ...input, target: { q: 0, r: -1 } })).toMatchObject({ ok: true, completesAt: w.clock.now() + 1600 });
    const around = world();
    await startMove(around.moveDeps, { ...input, target: { q: 1, r: -2 } });
    expect(await walkAll(around)).not.toContain('0,-1@0');
  });

  it.each([
    [{ ...input, playerId: 'intruso' }, 'FORBIDDEN'],
    [{ ...input, characterId: 'x' }, 'CHARACTER_NOT_FOUND'],
    [{ ...input, target: { q: 41, r: 0 } }, 'TOO_FAR'],
    [{ ...input, target: { q: 7, r: 0 } }, 'NO_SUCH_TILE'],
    [{ ...input, target: { q: -1, r: 0 } }, 'REQUIRES_VESSEL'],
    [{ ...input, target: { q: 1, r: 0 } }, 'BLOCKED'],
    [{ ...input, target: { q: 0, r: 0 } }, 'ALREADY_THERE'],
    [{ ...input, target: { q: 0, r: 0 }, level: -1 as const }, 'BLOCKED'],
  ])('recusa %j sem criar job', async (bad, reason) => {
    const w = world();
    expect(await startMove(w.moveDeps, bad)).toEqual({ ok: false, reason });
    expect(w.uow.snapshot().events).toEqual([]);
  });

  it('destino cercado de objetos sólidos: NO_PATH', async () => {
    const w = world();
    for (const coord of hexesInRadius({ q: -3, r: 3 }, 1)) if (coord.q !== -3 || coord.r !== 3) w.uow.setTileObject(coord, 'TREE');
    expect(await startMove(w.moveDeps, { ...input, target: { q: -3, r: 3 } })).toEqual({ ok: false, reason: 'NO_PATH' });
  });

  it('destino fechado pelas 6 faces: BLOCKED sem rodar o A* (spec 050 FR-006)', async () => {
    const w = world();
    await w.uow.run((s) => s.writeTileModular({ q: 0, r: 2 }, 0, { wallType: 'WALL_WOOD', wallMask: 63 }));
    // o A* daria NO_PATH depois de ler a área; BLOCKED só sai da recusa no início, antes dele
    expect(await startMove(w.moveDeps, { ...input, target: { q: 0, r: 2 } })).toEqual({ ok: false, reason: 'BLOCKED' });
  });

  it('arbusto não bloqueia (spec 008 FR-008)', async () => {
    const w = world();
    expect((await startMove(w.moveDeps, { ...input, target: { q: -1, r: 1 } })).ok).toBe(true);
  });

  it('mudar o destino no meio: o passo em curso termina e o caminho novo segue dele (FR-006)', async () => {
    const w = world();
    await startMove(w.moveDeps, { ...input, target: { q: 3, r: 0 } });
    const step = w.uow.snapshot().jobs['job-1']!;
    const changed = await startMove(w.moveDeps, { ...input, target: { q: 0, r: 3 } });
    expect(changed).toMatchObject({ ok: true, jobId: 'job-1', completesAt: step.completesAt });
    expect(w.uow.snapshot().jobs['job-1']!.target).toEqual(step.target);
    expect((await walkAll(w)).at(-1)).toBe('0,3@0');
    // voltar ao passo em curso encerra a caminhada nele
    const back = world();
    await startMove(back.moveDeps, { ...input, target: { q: 3, r: 0 } });
    const first = back.uow.snapshot().jobs['job-1']!.target;
    await startMove(back.moveDeps, { ...input, target: first });
    expect(await walkAll(back)).toEqual([`${first.q},${first.r}@0`]);
  });

  it('ocupado em outra ação não muda de destino: BUSY; a coleta, andar interrompe (estudo 38), menos no meio da resolução', async () => {
    const gathering = buildWorld({ tiles: [{ coord: { q: 0, r: 0 }, resources: { wood: 10 } }, { coord: { q: 1, r: 0 }, resources: {} }] });
    const started = await startGather(gathering.deps, { ...input, resourceId: 'wood', target: { q: 0, r: 0 } });
    await gathering.uow.run((s) => s.claimDueJob(started.ok ? started.jobId : '', Number.MAX_SAFE_INTEGER));
    expect(await startMove({ ...gathering.deps, ...RULES }, { ...input, target: { q: 1, r: 0 } })).toEqual({ ok: false, reason: 'BUSY' });
  });

  it('mudar o destino enquanto o passo é resolvido: BUSY (o cliente tenta de novo)', async () => {
    const w = world();
    await startMove(w.moveDeps, { ...input, target: { q: 0, r: 3 } });
    await w.uow.run((s) => s.claimDueJob('job-1', Number.MAX_SAFE_INTEGER));
    expect(await startMove(w.moveDeps, { ...input, target: { q: 3, r: 0 } })).toEqual({ ok: false, reason: 'BUSY' });
  });

  it('job MOVE de antes da caminhada (sem walk): um passo na superfície', async () => {
    const w = world();
    await w.uow.run(async (s) => {
      await s.insertJob({ id: 'old', characterId: 'c1', type: 'MOVE', resourceId: null, target: { q: 0, r: 1 }, status: 'PENDING', createdAt: 0, completesAt: 0 });
      await s.setCharacterBusy('c1', 'old');
    });
    expect(await resolveJob(w.resolveDeps, 'old')).toBe('RESOLVED');
    expect([w.character().position, w.character().level, w.character().busyJobId]).toEqual([{ q: 0, r: 1 }, 0, null]);
  });

  it('objeto sólido surge no caminho: para no hexágono atual com PATH_BLOCKED (FR-005)', async () => {
    const w = world();
    await startMove(w.moveDeps, { ...input, target: { q: 0, r: 3 } });
    w.clock.advance(1000);
    await resolveJob(w.resolveDeps, 'job-1');
    const reached = { ...w.character().position };
    const next = w.uow.snapshot().jobs['job-1']!.target;
    w.uow.setTileObject(next, 'TREE');
    w.clock.advance(1000);
    expect(await resolveJob(w.resolveDeps, 'job-1')).toBe('CANCELLED');
    expect(w.character().position).toEqual(reached);
    expect(w.character().busyJobId).toBeNull();
    expect(w.uow.snapshot().events.at(-1)?.payload).toEqual({ reason: 'PATH_BLOCKED' });
  });

  it.each([
    ['na face de entrada do próximo hexágono', 'next'],
    ['na face de saída do hexágono atual', 'here'],
  ] as const)('parede erguida no caminho %s: para no hexágono atual com PATH_BLOCKED (spec 049 FR-001)', async (_n, where) => {
    const w = world();
    await startMove(w.moveDeps, { ...input, target: { q: 0, r: 3 } });
    w.clock.advance(1000);
    await resolveJob(w.resolveDeps, 'job-1');
    const reached = { ...w.character().position };
    const next = w.uow.snapshot().jobs['job-1']!.target;
    const [tile, edge] = where === 'next' ? [next, edgeBetween(next, reached)] : [reached, edgeBetween(reached, next)];
    await w.uow.run((s) => s.writeTileModular(tile, 0, { wallType: 'WALL_WOOD', wallMask: 1 << edge }));
    w.clock.advance(1000);
    expect(await resolveJob(w.resolveDeps, 'job-1')).toBe('CANCELLED');
    expect(w.character().position).toEqual(reached);
    expect(w.uow.snapshot().events.at(-1)?.payload).toEqual({ reason: 'PATH_BLOCKED' });
  });

  it('parede numa face que não é a do passo não atrapalha', async () => {
    const w = world();
    await startMove(w.moveDeps, { ...input, target: { q: 0, r: 3 } });
    w.clock.advance(1000);
    await resolveJob(w.resolveDeps, 'job-1');
    const reached = { ...w.character().position };
    const next = w.uow.snapshot().jobs['job-1']!.target;
    const other = (edgeBetween(next, reached) + 1) % 6;
    await w.uow.run((s) => s.writeTileModular(next, 0, { wallType: 'WALL_WOOD', wallMask: 1 << other }));
    w.clock.advance(1000);
    expect(await resolveJob(w.resolveDeps, 'job-1')).toBe('RESOLVED');
    expect(w.character().position).toEqual(next);
  });

  it('o passo que sumiu cancela com TARGET_GONE', async () => {
    const w = world();
    await startMove(w.moveDeps, { ...input, target: { q: 0, r: 2 } });
    w.uow.removeTile(w.uow.snapshot().jobs['job-1']!.target);
    w.clock.advance(1000);
    expect(await resolveJob(w.resolveDeps, 'job-1')).toBe('CANCELLED');
    expect(w.uow.snapshot().events.at(-1)?.payload).toEqual({ reason: 'TARGET_GONE' });
  });

  it('offline no meio: cancela e fica onde chegou', async () => {
    const w = world();
    await startMove(w.moveDeps, { ...input, target: { q: 0, r: 3 } });
    w.clock.advance(1000);
    await resolveJob(w.resolveDeps, 'job-1');
    const reached = { ...w.character().position };
    w.uow.setOnline('c1', false);
    w.clock.advance(1000);
    expect(await resolveJob(w.resolveDeps, 'job-1')).toBe('CANCELLED');
    expect(w.character().position).toEqual(reached);
    expect(w.uow.snapshot().events.at(-1)?.payload).toEqual({ reason: 'OFFLINE' });
  });

  it('desce pela entrada, anda na caverna e sobe (FR-002, FR-008, FR-009)', async () => {
    const w = world();
    const down = await startMove(w.moveDeps, { ...input, target: { q: 5, r: -3 }, level: -1 });
    expect(down.ok).toBe(true);
    const trail = await walkAll(w);
    expect(trail).toContain('3,-3@0');
    expect(trail).toContain('3,-3@-1');
    expect(trail.at(-1)).toBe('5,-3@-1');
    const climb = w.uow.snapshot().events.find((e) => e.type === 'ACTION_PROGRESS' && (e.payload['next'] as { level: number }).level === -1);
    expect(climb?.payload['next']).toEqual({ q: 3, r: -3, level: -1, durationMs: 3000 });

    // na caverna: o viewport mostra a caverna; a coleta lê o hexágono da caverna, sem a madeira de cima (spec 010 FR-001)
    const seen = await viewport(w.uow.queries(), { playerId: 'player-of-c1', characterId: 'c1', radius: 1 });
    expect(seen.ok && [seen.level, seen.tiles.every((t) => t.terrain === 'CAVE_STONE')]).toEqual([-1, true]);
    expect(await startGather(w.deps, { ...input, resourceId: 'wood', target: { q: 5, r: -3 } })).toEqual({ ok: false, reason: 'RESOURCE_UNAVAILABLE' });

    // sem dizer o nível, o destino é no nível do personagem; subir é pedir a superfície
    expect(await startMove(w.moveDeps, { ...input, target: { q: 0, r: 0 } })).toEqual({ ok: false, reason: 'BLOCKED' });
    expect((await startMove(w.moveDeps, { ...input, target: { q: 3, r: -2 }, level: 0 })).ok).toBe(true);
    expect((await walkAll(w, 'job-2')).at(-1)).toBe('3,-2@0');
  });
});

describe('portão na caminhada (spec 052 FR-003)', () => {
  // (0, 2) fechado: parede em 5 faces e portão na face N, a que dá para (0, 1)
  const ROOM = { q: 0, r: 2 };
  const north = edgeBetween(ROOM, { q: 0, r: 1 });
  async function room(w: ReturnType<typeof world>, owner: { characterId: string | null; clanId: string | null } | null) {
    await w.uow.run(async (s) => {
      await s.writeTileModular(ROOM, 0, { wallType: 'WALL_WOOD', wallMask: 63 & ~(1 << north), gateType: 'GATE_WOOD', gateMask: 1 << north });
      if (owner) await s.setTileOwner(ROOM, owner, 0, 0);
    });
  }
  async function clan(w: ReturnType<typeof world>, members: string[]) {
    await w.uow.run(async (s) => {
      await s.insertClan({ id: 'k1', name: 'Guardiões', nameKey: 'guardiões', nameSkeleton: 'guardiões', tag: 'GRD', founderId: members[0]!, createdAt: 0, ranks: DEFAULT_RANKS });
      for (const [i, characterId] of members.entries()) await s.putMember('k1', { characterId, rankId: i === 0 ? 0 : 2, joinedAt: 0 });
    });
  }

  it.each([
    ['o dono', { characterId: 'c1', clanId: null }, []],
    ['o clã dono', { characterId: null, clanId: 'k1' }, ['c1']],
    ['o clã do personagem dono', { characterId: 'c2', clanId: null }, ['c2', 'c1']],
    ['qualquer um, sem dono', null, []],
  ] as const)('passa pelo portão: %s', async (_n, owner, members) => {
    // o dono c2 fica longe, na outra ponta do campo
    const w = world([characterSeed('c1'), characterSeed('c2', { position: { q: 5, r: -5 } })]);
    if (members.length > 0) await clan(w, [...members]);
    await room(w, owner);
    expect(await startMove(w.moveDeps, { ...input, target: ROOM })).toMatchObject({ ok: true });
    expect((await walkAll(w)).at(-1)).toBe('0,2@0');
  });

  it('o estranho esbarra: BLOCKED na hora', async () => {
    const w = world();
    await room(w, { characterId: 'c2', clanId: null });
    expect(await startMove(w.moveDeps, { ...input, target: ROOM })).toEqual({ ok: false, reason: 'BLOCKED' });
  });

  it('portão de outro dono surge na frente do passo: PATH_BLOCKED', async () => {
    const w = world();
    await startMove(w.moveDeps, { ...input, target: { q: 0, r: 3 } });
    w.clock.advance(1000);
    await resolveJob(w.resolveDeps, 'job-1');
    const reached = { ...w.character().position };
    const next = w.uow.snapshot().jobs['job-1']!.target;
    await w.uow.run(async (s) => {
      await s.writeTileModular(next, 0, { gateType: 'GATE_WOOD', gateMask: 1 << edgeBetween(next, reached) });
      await s.setTileOwner(next, { characterId: 'c2', clanId: null }, 0, 0);
    });
    w.clock.advance(1000);
    expect(await resolveJob(w.resolveDeps, 'job-1')).toBe('CANCELLED');
    expect(w.uow.snapshot().events.at(-1)?.payload).toEqual({ reason: 'PATH_BLOCKED' });
  });
});


describe('andar: transporte e piso parcial (specs 027 e 045)', () => {
  const HORSE = { id: 'riding-horse', name: 'Cavalo', kind: 'MOUNT' as const, speedFactor: 0.6, carryBonusGrams: 0 };
  it('o cavalo encurta todos os passos da caminhada, não só o primeiro', async () => {
    const w = buildWorld({ tiles: TILES, characters: [characterSeed('c1', { inventory: { 'riding-horse': 1 } })], items: { 'riding-horse': { weightGrams: 0 } } });
    const deps = { ...w.deps, ...RULES, transports: new Map([[HORSE.id, HORSE]]) };
    const started = await startMove(deps, input);
    expect(started).toMatchObject({ ok: true });
    if (!started.ok) return;
    expect(started.completesAt - w.clock.now()).toBe(600);
    // a árvore em (1, 0) obriga o desvio: 4 passos, todos de 600 ms
    expect((started as { arrivesAt?: number }).arrivesAt! - w.clock.now()).toBe(2400);
  });

  it('o piso parcial deixa o passo mais barato na proporção dos setores', async () => {
    const floored = TILES.map((t) => (t.coord.q === 1 && t.coord.r === -1 && !('level' in t) ? { ...t, floorType: 'FLOOR_WOOD', floorMask: 0b000111 } : t));
    const w = buildWorld({ tiles: floored, characters: [characterSeed('c1')] });
    const rules = { ...RULES, biomes: new Map([...BIOMES, ['FLOOR_WOOD', { requiresVessel: false, moveCost: 0.5 }]]) };
    const started = await startMove({ ...w.deps, ...rules }, { ...input, target: { q: 1, r: -1 } });
    // metade dos setores com piso de custo 0,5: 1 × 0,5 + 0,5 × 0,5 = 0,75
    expect(started).toMatchObject({ ok: true });
    if (started.ok) expect(started.completesAt - w.clock.now()).toBe(750);
  });
});
