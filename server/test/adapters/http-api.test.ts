import { vesselBook } from '../../src/domain/vessel';
import { createSanctionGate } from '../../src/adapters/http/moderation-gate';
import { ALPHA } from '../support/alpha';
import type { FastifyInstance } from 'fastify';
import { buildHttpServer } from '../../src/adapters/http/server';
import { MemoryIdentityUnitOfWork } from '../../src/adapters/memory/memory-identity';
import { scryptHasher } from '../../src/adapters/crypto/scrypt-hasher';
import { sessionTokens } from '../../src/adapters/crypto/session-tokens';
import { fixedWindowRateLimiter, loginFailureGuard } from '../../src/adapters/http/rate-limiter';
import { BOAR, ROUGH_AXE, WOOD, buildWorld } from '../support/world';
import { request, fetchRaw } from '../support/http-client';

// Suíte de integração com sockets reais (servidor em loopback): sob carga paralela (suítes PGlite/WASM ocupando CPU),
// o 1º teste paga o carregamento a frio de Fastify/ajv/ws e passou de 5 s (medido em 2026-12-07). Orçamento explícito e finito.
jest.setTimeout(20_000);

const ECONOMY = {
  feeRate: 0.05,
  tradeMs: 2_000,
  restockMs: 3_600_000,
  merchants: [
    { id: 'mercador', name: 'Mercador', at: { q: 1, r: 0 }, localBiomes: ['FOREST'], importTaxRate: 0, buys: [{ itemId: 'boar-hide', price: 12 }], sells: [{ itemId: 'stone-axe', price: 60, stock: 3 }] },
    { id: 'serra', name: 'Mercador da Serra', at: { q: 51, r: 0 }, localBiomes: ['MOUNTAIN'], importTaxRate: 0.1, buys: [{ itemId: 'wood', price: 20 }], sells: [] },
  ],
  commodities: [
    { id: 'wood', name: 'Madeira de Lei', category: 'TOOLS' as const, originBiomes: ['FOREST'], basePrice: 14, rarity: 0.6 },
  ],
  contracts: { periodMs: 43_200_000, durationMs: 86_400_000, perMerchant: 2, minUnits: 5, maxUnits: 20, premium: 1.5 },
};
const apps: FastifyInstance[] = [];
afterAll(async () => {
  await Promise.all(apps.map((a) => a.close()));
});

const PASSWORD = 'cavalo correto bateria grampo';
const TEMPLATE = {
  spawn: { q: 0, r: 0 },
  skills: [{ skillId: 'woodcutting', value: 100, isLocked: false }],
  startingItems: { 'primitive-axe': 1 },
  inventoryWeightMax: 30_000,
  healthMax: 100,
};

const BIOMES = [
  { id: 'WATER', name: 'Mar', traversal: 'WATER' as const, moveCost: 1 },
  { id: 'MOUNTAIN', name: 'Montanha', traversal: 'LAND' as const, moveCost: 1.6 },
];
const OBJECTS = [
  { id: 'TREE', name: 'Árvore', blocks: true },
  { id: 'BUSH', name: 'Arbusto', blocks: false },
];

/** Construções (spec 011): uma sem ferramenta, com o insumo que o personagem novo tem; outra exige martelo. */
const POST = { id: 'axe-post', name: 'Marco', places: { object: 'BUSH' }, inputs: { 'primitive-axe': 1 }, requiredToolTag: null, skillId: 'crafting', baseTimeMs: 1000, gainChance: 0, gainAmount: 0 };
const WALL = { ...POST, id: 'wooden-wall', name: 'Parede', places: { object: 'TREE' }, requiredToolTag: 'hammer' };
const WORKBENCH = { object: 'BUSH', speed: 1.25 };

/** Receita sem ferramenta, com o insumo que o personagem novo já tem (o Machado Primitivo). */
const SPLIT_AXE = { ...ROUGH_AXE, id: 'split-axe', name: 'Desmontar Machado', requiredToolTag: null, inputs: { 'primitive-axe': 1 }, outputItemId: 'wood' };

const revoked: { sessions: string[]; players: string[] } = { sessions: [], players: [] };
beforeEach(() => {
  revoked.sessions = [];
  revoked.players = [];
});

/** Portais (spec 014): toda célula tem lugar; a de (0, 0) é selvagem (3 de 4 hexágonos são terra). */
const PORTALS = {
  rules: {
    density: 1, legMs: 300_000, exploreMs: 5000, revisitMs: 86_400_000, wildMax: 4, landMin: 0.6,
    traces: { objects: [], biomes: [] },
    kinds: [{ id: 'HIDEOUT', name: 'Esconderijo', weight: 1, loot: [{ itemId: 'wood', chance: 1, quantity: 1 }] }],
  },
  isLand: (terrain: string) => terrain !== 'WATER',
};

function server(limit = 100): { app: FastifyInstance; world: ReturnType<typeof buildWorld>; identity: MemoryIdentityUnitOfWork } {
  const world = buildWorld({
    characters: [],
    resources: [WOOD],
    recipes: [ROUGH_AXE, SPLIT_AXE],
    creatures: [BOAR],
    tiles: [
      { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 1_000_000 } },
      { coord: { q: 1, r: 0 }, resources: {} },
      { coord: { q: -1, r: 0 }, terrain: 'WATER', resources: {} },
      { coord: { q: 0, r: 1 }, terrain: 'MOUNTAIN', resources: {} },
    ],
  });
  const identity = new MemoryIdentityUnitOfWork();
  const adminDeps = { admin: world.uow, clock: world.clock, content: { template: TEMPLATE, combat: { attackSkillId: 'combat', defenseSkillId: 'defense' }, biomes: BIOMES, merchants: ['mercador', 'serra'] } };
  // o Cetro da Justiça (spec 083): o mapa das sanções é relido na hora a cada sanção
  const sanctionGate = createSanctionGate(() => world.uow.runAdmin((s) => s.moderation.activeSanctions(world.clock.now())), () => world.clock.now());
  const moderation = { ...adminDeps, uow: world.uow, ids: world.ids, identity, jail: { q: 1, r: 0, level: 0 }, onSanctions: () => void sanctionGate.refresh(), onPlayerEnded: (p: string) => void revoked.players.push(p) };
  const app = buildHttpServer({
    game: { ...world.deps, vessels: vesselBook(ALPHA) },
    queries: world.uow.queries(),
    admin: adminDeps,
    moderation,
    sanctionGate,
    recordRequest: () => undefined,
    moveTimeMs: 3000,
    climbTimeMs: 9000,
    biomes: BIOMES,
    objects: OBJECTS,
    structures: [POST, WALL],
    workbench: WORKBENCH,
    portals: PORTALS,
    prospecting: { object: 'ROCK', into: 'VEIN', baseChance: 0.25, budget: 5000, timeMs: 12_000, requiredToolTag: 'pickaxe', skillId: 'mining', gainChance: 0.3, gainAmount: 1 },
    dungeons: { kinds: ['RUIN'], enterMs: 3000, ttlMs: 7_200_000, radius: 8, biome: 'DUNGEON', wallObject: 'DUNGEON_WALL', chestObject: 'DUNGEON_CHEST', exitObject: 'DUNGEON_EXIT', chests: 3, pillarChance: 0.12 },
    terraforming: [{ id: 'reforest', name: 'Reflorestar', from: ['PLAINS'], to: 'FOREST', inputs: { fruit: 10 }, steps: 1000, timeMs: 600_000, skillId: 'foraging', gainChance: 0.3, gainAmount: 1 }],
    economy: ECONOMY,
    accounts: { identity, hasher: scryptHasher({ cost: 2 ** 10, blockSize: 8, parallelization: 1 }), tokens: sessionTokens, clock: world.clock, ids: world.ids },
    template: TEMPLATE,
    combat: { attackSkillId: 'combat', defenseSkillId: 'defense' },
    authRateLimiter: fixedWindowRateLimiter({ limit, windowMs: 60_000, clock: world.clock }),
    secureCookies: true,
    onSessionRevoked: (sessionId) => revoked.sessions.push(sessionId),
    onAccountErased: (playerId) => revoked.players.push(playerId),
  });
  apps.push(app);
  return { app, world, identity };
}

async function signedIn(app: FastifyInstance, email = 'a@b.co') {
  await request(app, { method: 'POST', url: '/v1/accounts', payload: { email, password: PASSWORD } });
  const res = await request(app, { method: 'POST', url: '/v1/sessions', payload: { email, password: PASSWORD } });
  const cookie = res.cookies.find((c) => c.name === 'prismma_session');
  if (!cookie) throw new Error('sem cookie de sessão');
  return { cookie: `prismma_session=${cookie.value}`, bearer: `Bearer ${cookie.value}` };
}

describe('API HTTP — contas e sessões', () => {
  it('GET /healthz responde ok', async () => {
    const { app } = server();
    expect((await request(app, { method: 'GET', url: '/healthz' })).json()).toEqual({ status: 'ok' });
  });

  it('registra (201), recusa e-mail repetido (409) e entrada inválida (400)', async () => {
    const { app } = server();
    const created = await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 'a@b.co', password: PASSWORD } });
    expect(created.statusCode).toBe(201);
    expect((await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 'a@b.co', password: PASSWORD } })).statusCode).toBe(409);
    const weak = await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 'c@d.co', password: 'curta' } });
    expect(weak.statusCode).toBe(400);
    expect(weak.json()).toEqual({ error: 'PASSWORD_TOO_SHORT' });
  });

  it('esquema rejeita campos extras e tipos errados (validação na fronteira)', async () => {
    const { app } = server();
    const extra = await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 'a@b.co', password: PASSWORD, role: 'admin' } });
    expect(extra.statusCode).toBe(400);
    const wrongType = await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 1, password: PASSWORD } });
    expect(wrongType.statusCode).toBe(400);
  });

  it('login define cookie HttpOnly, Secure, SameSite=Strict; credencial errada é 401 genérico', async () => {
    const { app } = server();
    await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 'a@b.co', password: PASSWORD } });
    const ok = await request(app, { method: 'POST', url: '/v1/sessions', payload: { email: 'a@b.co', password: PASSWORD } });
    expect(ok.statusCode).toBe(200);
    expect(ok.cookies[0]).toMatchObject({ name: 'prismma_session', httpOnly: true, secure: true, sameSite: 'Strict', path: '/' });
    const bad = await request(app, { method: 'POST', url: '/v1/sessions', payload: { email: 'a@b.co', password: 'senha errada bem longa' } });
    expect(bad.statusCode).toBe(401);
    expect(bad.json()).toEqual({ error: 'INVALID_CREDENTIALS' });
  });

  it('limita tentativas de login por IP (429)', async () => {
    const { app } = server(2);
    const attempt = () => request(app, { method: 'POST', url: '/v1/sessions', payload: { email: 'x@y.co', password: PASSWORD } });
    expect((await attempt()).statusCode).toBe(401);
    expect((await attempt()).statusCode).toBe(401);
    expect((await attempt()).statusCode).toBe(429);
  });

  it('logout revoga a sessão', async () => {
    const { app } = server();
    const { cookie } = await signedIn(app);
    expect((await request(app, { method: 'DELETE', url: '/v1/sessions', headers: { cookie } })).statusCode).toBe(204);
    expect((await request(app, { method: 'POST', url: '/v1/characters', headers: { cookie }, payload: { name: 'Aethelred' } })).statusCode).toBe(401);
  });

  it('limita também o registro por IP (429)', async () => {
    const { app } = server(1);
    const reg = (email: string) => request(app, { method: 'POST', url: '/v1/accounts', payload: { email, password: PASSWORD } });
    expect((await reg('a@b.co')).statusCode).toBe(201);
    expect((await reg('c@d.co')).statusCode).toBe(429);
  });

  it('falha interna vira 500 genérico, sem vazar detalhes', async () => {
    const { app, world } = server();
    const { bearer } = await signedIn(app);
    world.uow.failNext('insertCharacter');
    const res = await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name: 'Aethelred' } });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'INTERNAL_ERROR' });
  });

  it('rito RT02 S-04: o 4º personagem da conta é 409 CHARACTER_LIMIT', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const create = (name: string) => request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name } });
    for (const name of ['Primeiro', 'Segundo', 'Terceiro']) expect((await create(name)).statusCode).toBe(201);
    const res = await create('Quatro');
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'CHARACTER_LIMIT' });
  });

  it('JSON malformado é 400 (erro de cliente preserva o status)', async () => {
    const { app } = server();
    const res = await fetchRaw(app, '/v1/accounts', '{nao-e-json');
    expect(res.status).toBe(400);
  });

  it('rito RT03 S-13: erro do cliente tem código próprio, não INTERNAL_ERROR', async () => {
    const { app } = server();
    expect((await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 'a@b.co', password: 'x'.repeat(17_000) } })).json()).toEqual({ error: 'PAYLOAD_TOO_LARGE' });
    const quebrado = await fetchRaw(app, '/v1/accounts', '{"email":NaN}');
    expect(quebrado.status).toBe(400);
    expect(await quebrado.json()).toEqual({ error: 'INVALID_REQUEST' });
  });

  it('rito RT03 S-10: logout e eliminação avisam quem mantém conexões abertas', async () => {
    const { app } = server();
    const { cookie } = await signedIn(app);
    expect((await request(app, { method: 'DELETE', url: '/v1/sessions', headers: { cookie } })).statusCode).toBe(204);
    expect(revoked.sessions).toHaveLength(1);
    // Logout com token já revogado ou desconhecido: nada a encerrar.
    await request(app, { method: 'DELETE', url: '/v1/sessions', headers: { cookie } });
    expect(revoked.sessions).toHaveLength(1);
    const outra = await signedIn(app, 'c@d.co');
    expect((await request(app, { method: 'DELETE', url: '/v1/accounts/me', headers: { cookie: outra.cookie }, payload: { password: PASSWORD } })).statusCode).toBe(204);
    expect(revoked.players).toHaveLength(1);
  });

  it('atrás de proxy confiável, o rate limit é por cliente real (X-Forwarded-For)', async () => {
    const world = buildWorld({ characters: [] });
    const app = buildHttpServer({
      game: world.deps,
      queries: world.uow.queries(),
      admin: { admin: world.uow, clock: world.clock },
      moveTimeMs: 3000,
      climbTimeMs: 9000,
      biomes: BIOMES,
      objects: OBJECTS,
      accounts: { identity: new MemoryIdentityUnitOfWork(), hasher: scryptHasher({ cost: 2 ** 10, blockSize: 8, parallelization: 1 }), tokens: sessionTokens, clock: world.clock, ids: world.ids },
      template: TEMPLATE, combat: { attackSkillId: 'combat', defenseSkillId: 'defense' },
      authRateLimiter: fixedWindowRateLimiter({ limit: 1, windowMs: 60_000, clock: world.clock }),
      secureCookies: true,
      trustedProxies: ['127.0.0.1', '::1', '::ffff:127.0.0.1'],
    });
    apps.push(app);
    const attempt = (ip: string) => request(app, { method: 'POST', url: '/v1/sessions', headers: { 'x-forwarded-for': ip }, payload: { email: 'x@y.co', password: PASSWORD } });
    expect((await attempt('203.0.113.1')).statusCode).toBe(401);
    expect((await attempt('203.0.113.1')).statusCode).toBe(429);
    expect((await attempt('203.0.113.2')).statusCode).toBe(401);
  });

  it('rito RT01 S-02 / RT02 S-08: falhas por conta barram IPs rotativos; o dono segue entrando', async () => {
    const world = buildWorld({ characters: [] });
    const app = buildHttpServer({
      game: world.deps,
      queries: world.uow.queries(),
      admin: { admin: world.uow, clock: world.clock },
      moveTimeMs: 3000,
      climbTimeMs: 9000,
      biomes: BIOMES,
      objects: OBJECTS,
      accounts: { identity: new MemoryIdentityUnitOfWork(), hasher: scryptHasher({ cost: 2 ** 10, blockSize: 8, parallelization: 1 }), tokens: sessionTokens, clock: world.clock, ids: world.ids },
      template: TEMPLATE, combat: { attackSkillId: 'combat', defenseSkillId: 'defense' },
      authRateLimiter: fixedWindowRateLimiter({ limit: 100, windowMs: 60_000, clock: world.clock }),
      loginFailures: loginFailureGuard({ perAccountAndIp: 2, perAccount: 3, windowMs: 60_000, clock: world.clock }),
      secureCookies: true,
      trustedProxies: ['127.0.0.1', '::1', '::ffff:127.0.0.1'],
    });
    apps.push(app);
    const attempt = (ip: string, email: string, password = 'senha errada bem longa') =>
      request(app, { method: 'POST', url: '/v1/sessions', headers: { 'x-forwarded-for': ip }, payload: { email, password } });
    expect((await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 'dono@y.co', password: PASSWORD } })).statusCode).toBe(201);
    // Atacante num IP só: 2 falhas bloqueiam só ele; o dono, de outro IP, entra.
    expect((await attempt('203.0.113.66', 'dono@y.co')).statusCode).toBe(401);
    expect((await attempt('203.0.113.66', 'DONO@y.co ')).statusCode).toBe(401);
    expect((await attempt('203.0.113.66', 'dono@y.co')).statusCode).toBe(429);
    expect((await attempt('198.51.100.7', 'dono@y.co', PASSWORD)).statusCode).toBe(200);
    // O sucesso zera a contagem; com IPs rotativos, o teto por conta (3 falhas) barra a força bruta.
    for (const ip of ['203.0.113.1', '203.0.113.2', '203.0.113.3']) expect((await attempt(ip, 'dono@y.co')).statusCode).toBe(401);
    expect((await attempt('203.0.113.4', 'dono@y.co')).statusCode).toBe(429);
    expect((await attempt('203.0.113.5', 'outra@y.co')).statusCode).toBe(401);
  });

  it('rito RT03 S-09: o teto por conta vale também para tentativas concorrentes (contadas antes do scrypt)', async () => {
    const world = buildWorld({ characters: [] });
    const app = buildHttpServer({
      game: world.deps,
      queries: world.uow.queries(),
      admin: { admin: world.uow, clock: world.clock },
      moveTimeMs: 3000,
      climbTimeMs: 9000,
      biomes: BIOMES,
      objects: OBJECTS,
      accounts: { identity: new MemoryIdentityUnitOfWork(), hasher: scryptHasher({ cost: 2 ** 10, blockSize: 8, parallelization: 1 }), tokens: sessionTokens, clock: world.clock, ids: world.ids },
      template: TEMPLATE, combat: { attackSkillId: 'combat', defenseSkillId: 'defense' },
      authRateLimiter: fixedWindowRateLimiter({ limit: 1000, windowMs: 60_000, clock: world.clock }),
      loginFailures: loginFailureGuard({ perAccountAndIp: 2, perAccount: 5, windowMs: 60_000, clock: world.clock }),
      secureCookies: true,
      trustedProxies: ['127.0.0.1', '::1', '::ffff:127.0.0.1'],
    });
    apps.push(app);
    expect((await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 'alvo@y.co', password: PASSWORD } })).statusCode).toBe(201);
    const rajada = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        request(app, { method: 'POST', url: '/v1/sessions', headers: { 'x-forwarded-for': `203.0.113.${i + 1}` }, payload: { email: 'alvo@y.co', password: 'senha errada bem longa' } }),
      ),
    );
    const codes = rajada.map((r) => r.statusCode);
    expect(codes.filter((c) => c === 401)).toHaveLength(5);
    expect(codes.filter((c) => c === 429)).toHaveLength(25);
  });

  it('sem proxy confiável, X-Forwarded-For é ignorado (não dá para burlar o limite)', async () => {
    const { app } = server(1);
    const attempt = (ip: string) => request(app, { method: 'POST', url: '/v1/sessions', headers: { 'x-forwarded-for': ip }, payload: { email: 'x@y.co', password: PASSWORD } });
    expect((await attempt('203.0.113.1')).statusCode).toBe(401);
    expect((await attempt('203.0.113.2')).statusCode).toBe(429);
  });

  it('limite global por IP vale para qualquer rota (inclusive leituras), com Retry-After', async () => {
    const world = buildWorld({ characters: [] });
    const app = buildHttpServer({
      game: world.deps,
      queries: world.uow.queries(),
      admin: { admin: world.uow, clock: world.clock },
      moveTimeMs: 3000,
      climbTimeMs: 9000,
      biomes: BIOMES,
      objects: OBJECTS,
      accounts: { identity: new MemoryIdentityUnitOfWork(), hasher: scryptHasher({ cost: 2 ** 10, blockSize: 8, parallelization: 1 }), tokens: sessionTokens, clock: world.clock, ids: world.ids },
      template: TEMPLATE, combat: { attackSkillId: 'combat', defenseSkillId: 'defense' },
      authRateLimiter: fixedWindowRateLimiter({ limit: 100, windowMs: 60_000, clock: world.clock }),
      requestRateLimiter: fixedWindowRateLimiter({ limit: 2, windowMs: 1_000, clock: world.clock }),
      secureCookies: true,
    });
    apps.push(app);
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).statusCode).toBe(200);
    expect((await request(app, { method: 'GET', url: '/healthz' })).statusCode).toBe(200);
    const limited = await request(app, { method: 'GET', url: '/v1/catalog' });
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['retry-after']).toBe('1');
    world.clock.advance(1_000);
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).statusCode).toBe(200);
  });

  it('LGPD: exporta os próprios dados como anexo; exige sessão', async () => {
    const { app } = server();
    expect((await request(app, { method: 'GET', url: '/v1/accounts/me/export' })).statusCode).toBe(401);
    const { cookie } = await signedIn(app, 'titular@b.co');
    await request(app, { method: 'POST', url: '/v1/characters', headers: { cookie }, payload: { name: 'Titular' } });
    const res = await request(app, { method: 'GET', url: '/v1/accounts/me/export', headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.json().account.email).toBe('titular@b.co');
    expect(res.json().characters.map((c: { name: string }) => c.name)).toEqual(['Titular']);
    expect(res.body).not.toContain('scrypt');
  });

  it('LGPD: elimina a conta com reconfirmação de senha; sessão e cookie morrem; e-mail fica livre', async () => {
    const { app } = server();
    const { cookie } = await signedIn(app, 'sair@b.co');
    await request(app, { method: 'POST', url: '/v1/characters', headers: { cookie }, payload: { name: 'Partindo' } });
    const sem = { method: 'DELETE' as const, url: '/v1/accounts/me' };
    expect((await request(app, { ...sem, payload: { password: PASSWORD } })).statusCode).toBe(401);
    expect((await request(app, { ...sem, headers: { cookie }, payload: {} })).statusCode).toBe(400);
    expect((await request(app, { ...sem, headers: { cookie }, payload: { password: 'errada errada errada' } })).statusCode).toBe(403);
    const ok = await request(app, { ...sem, headers: { cookie }, payload: { password: PASSWORD } });
    expect(ok.statusCode).toBe(204);
    expect(ok.cookies.find((c) => c.name === 'prismma_session')?.value).toBe('');
    expect((await request(app, { method: 'GET', url: '/v1/characters', headers: { cookie } })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url: '/v1/sessions', payload: { email: 'sair@b.co', password: PASSWORD } })).statusCode).toBe(401);
    const again = await signedIn(app, 'sair@b.co');
    expect((await request(app, { method: 'GET', url: '/v1/characters', headers: { cookie: again.cookie } })).json().characters).toEqual([]);
  });

  it('LGPD: a eliminação usa o limite estrito de autenticação (anti força bruta)', async () => {
    const { app } = server(3);
    const { cookie } = await signedIn(app, 'bruto@b.co');
    expect((await request(app, { method: 'DELETE', url: '/v1/accounts/me', headers: { cookie }, payload: { password: 'x' } })).statusCode).toBe(403);
    expect((await request(app, { method: 'DELETE', url: '/v1/accounts/me', headers: { cookie }, payload: { password: 'x' } })).statusCode).toBe(429);
  });

  it('respostas da API trazem cabeçalhos de segurança e não são cacheadas', async () => {
    const { app } = server();
    const res = await request(app, { method: 'GET', url: '/healthz' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('API HTTP — personagem e Fluxo de Ação', () => {
  it('rotas de jogo exigem sessão (401)', async () => {
    const { app } = server();
    expect((await request(app, { method: 'POST', url: '/v1/characters/x/actions/gather', payload: { resourceId: 'wood', target: { q: 0, r: 0 } } })).statusCode).toBe(401);
    expect((await request(app, { method: 'PUT', url: '/v1/characters/x/skills/woodcutting/lock', payload: { isLocked: true } })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url: '/v1/characters', payload: { name: 'Aethelred' } })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: 'Bearer forjado' }, payload: { name: 'Aethelred' } })).statusCode).toBe(401);
  });

  it('cria personagem, inicia coleta (202) e recusa a segunda ação (409 BUSY)', async () => {
    const { app, world } = server();
    const { bearer } = await signedIn(app);
    const created = await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name: 'Aethelred' } });
    expect(created.statusCode).toBe(201);
    const { characterId } = created.json();

    const gather = { resourceId: 'wood', target: { q: 0, r: 0 } };
    const started = await request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/gather`, headers: { authorization: bearer }, payload: gather });
    expect(started.statusCode).toBe(202);
    expect(started.json()).toMatchObject({ jobId: expect.any(String), completesAt: expect.any(Number) });
    expect(world.scheduler.scheduled).toHaveLength(1);

    const again = await request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/gather`, headers: { authorization: bearer }, payload: gather });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ error: 'BUSY' });
  });

  it('não deixa um jogador agir com o personagem de outro: responde como inexistente (404, rito RT01 S-06)', async () => {
    const { app } = server();
    const owner = await signedIn(app, 'dono@b.co');
    const intruder = await signedIn(app, 'intruso@b.co');
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: owner.bearer }, payload: { name: 'Aethelred' } })).json();
    const res = await request(app, {
      method: 'POST',
      url: `/v1/characters/${characterId}/actions/gather`,
      headers: { authorization: intruder.bearer },
      payload: { resourceId: 'wood', target: { q: 0, r: 0 } },
    });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'CHARACTER_NOT_FOUND' });
  });

  it('trava de skill (204) e erros mapeados (404/422)', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name: 'Aethelred' } })).json();
    const lock = (id: string, skill: string) =>
      request(app, { method: 'PUT', url: `/v1/characters/${id}/skills/${skill}/lock`, headers: { authorization: bearer }, payload: { isLocked: true } });
    expect((await lock(characterId, 'woodcutting')).statusCode).toBe(204);
    expect((await lock(characterId, 'alchemy')).statusCode).toBe(422);
    expect((await lock('nao-existe', 'woodcutting')).statusCode).toBe(404);
  });

  it('nome inválido (400) e repetido (409)', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const create = (name: string) => request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name } });
    expect((await create('<script>')).statusCode).toBe(400);
    expect((await create('Aethelred')).statusCode).toBe(201);
    expect((await create('Aethelred')).statusCode).toBe(409);
  });

  it('leituras: meus personagens, estado e viewport — só do dono', async () => {
    const { app } = server();
    const owner = await signedIn(app, 'dono@b.co');
    const other = await signedIn(app, 'outro@b.co');
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: owner.bearer }, payload: { name: 'Aethelred' } })).json();

    const list = await request(app, { method: 'GET', url: '/v1/characters', headers: { authorization: owner.bearer } });
    expect(list.json()).toEqual({ characters: [{ id: characterId, name: 'Aethelred', position: { q: 0, r: 0 }, level: 0 }] });
    expect((await request(app, { method: 'GET', url: '/v1/characters', headers: { authorization: other.bearer } })).json()).toEqual({ characters: [] });

    const view = await request(app, { method: 'GET', url: `/v1/characters/${characterId}`, headers: { authorization: owner.bearer } });
    expect(view.json()).toMatchObject({ id: characterId, inventory: { 'primitive-axe': 1 }, stacks: [{ itemId: 'primitive-axe', quality: 'COMMON', quantity: 1 }], activeJob: null, health: { current: 100, max: 100, fullAt: null } });
    expect(view.json().playerId).toBeUndefined();
    expect((await request(app, { method: 'GET', url: `/v1/characters/${characterId}`, headers: { authorization: other.bearer } })).statusCode).toBe(404);

    const vp = await request(app, { method: 'GET', url: `/v1/characters/${characterId}/viewport?radius=1`, headers: { authorization: owner.bearer } });
    expect(vp.statusCode).toBe(200);
    expect(vp.json()).toMatchObject({ center: { q: 0, r: 0 }, radius: 1, tiles: [expect.objectContaining({ coord: { q: -1, r: 0 }, terrain: 'WATER' }), expect.objectContaining({ coord: { q: 0, r: 0 } }), expect.objectContaining({ coord: { q: 0, r: 1 }, terrain: 'MOUNTAIN' }), expect.objectContaining({ coord: { q: 1, r: 0 } })] });
    expect((await request(app, { method: 'GET', url: `/v1/characters/${characterId}/viewport`, headers: { authorization: owner.bearer } })).json().radius).toBe(20);
    expect((await request(app, { method: 'GET', url: `/v1/characters/${characterId}/viewport?radius=99`, headers: { authorization: owner.bearer } })).statusCode).toBe(400);
    expect((await request(app, { method: 'GET', url: `/v1/characters/x/viewport?radius=1`, headers: { authorization: owner.bearer } })).statusCode).toBe(404);
    expect((await request(app, { method: 'GET', url: '/v1/characters' })).statusCode).toBe(401);
    expect((await request(app, { method: 'GET', url: `/v1/characters/${characterId}` })).statusCode).toBe(401);
    expect((await request(app, { method: 'GET', url: `/v1/characters/${characterId}/viewport` })).statusCode).toBe(401);
  });

  it('movimento: 202 com a chegada, 422 com o motivo, 400 fora do esquema, 401 sem sessão', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name: 'Aethelred' } })).json();
    const move = (target: { q: number; r: number }, headers: Record<string, string> = { authorization: bearer }, level?: number) =>
      request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/move`, headers, payload: level === undefined ? { target } : { target, level } });
    expect((await move({ q: 3, r: 0 })).json()).toEqual({ error: 'NO_SUCH_TILE' });
    expect((await move({ q: 3, r: 0 })).statusCode).toBe(422);
    expect((await move({ q: 41, r: 0 })).json()).toEqual({ error: 'TOO_FAR' });
    expect((await move({ q: 1, r: 0 }, { authorization: bearer }, 5)).statusCode).toBe(400);
    const water = await move({ q: -1, r: 0 });
    expect([water.statusCode, water.json()]).toEqual([422, { error: 'REQUIRES_VESSEL' }]);
    expect((await move({ q: 1, r: 0 }, {})).statusCode).toBe(401);
    const ok = await move({ q: 1, r: 0 });
    expect([ok.statusCode, Object.keys(ok.json()).sort()]).toEqual([202, ['arrivesAt', 'completesAt', 'jobId']]);
    // andando, pedir o passo em curso mantém a caminhada (spec 009 FR-006)
    const again = await move({ q: 1, r: 0 });
    expect([again.statusCode, again.json().jobId]).toEqual([202, ok.json().jobId]);
  });

  it('criação (spec 005): 202 com a receita possível, 422 com o motivo, 409 BUSY, 400 fora do esquema', async () => {
    const { app, world } = server();
    const { bearer } = await signedIn(app);
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name: 'Aethelred' } })).json();
    const craft = (recipeId: unknown, headers: Record<string, string> = { authorization: bearer }) =>
      request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/craft`, headers, payload: { recipeId } });

    expect((await craft('rough-axe', {})).statusCode).toBe(401);
    expect([(await craft('rough-axe')).statusCode, (await craft('rough-axe')).json()]).toEqual([422, { error: 'MISSING_TOOL' }]);
    expect((await craft('nao-existe')).json()).toEqual({ error: 'UNKNOWN_RECIPE' });
    expect((await craft('../x')).statusCode).toBe(400);
    expect((await craft(7)).statusCode).toBe(400);

    const ok = await craft('split-axe');
    expect(ok.statusCode).toBe(202);
    expect(ok.json()).toMatchObject({ jobId: expect.any(String), completesAt: expect.any(Number) });
    expect(world.scheduler.scheduled).toHaveLength(1);
    expect((await craft('split-axe')).statusCode).toBe(409);
    const view = await request(app, { method: 'GET', url: `/v1/characters/${characterId}`, headers: { authorization: bearer } });
    expect(view.json()).toMatchObject({ inventory: {}, activeJob: { type: 'CRAFT', recipeId: 'split-axe' } });
  });

  it('caçada (spec 006): opções com risco, 202 ao caçar, 422 com o motivo, 409 BUSY, 400 fora do esquema', async () => {
    const { app, world } = server();
    const { bearer } = await signedIn(app);
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name: 'Aethelred' } })).json();
    const hunt = (creatureId: unknown, headers: Record<string, string> = { authorization: bearer }) =>
      request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/hunt`, headers, payload: { creatureId } });

    const options = await request(app, { method: 'GET', url: `/v1/characters/${characterId}/hunts`, headers: { authorization: bearer } });
    // sem arma, os punhos não derrubam o Javali: risco alto, mas caçar é permitido
    // a área de caça vai junto (spec 013 FR-003)
    expect(options.json()).toEqual({ biome: 'FOREST', habitat: expect.arrayContaining([expect.objectContaining({ biome: 'FOREST' })]), creatures: [{ creatureId: 'wild-boar', name: 'Javali Selvagem', risk: 'HIGH', durationMs: 12_000, available: true, reason: null }], healthReadyAt: null });
    expect((await request(app, { method: 'GET', url: `/v1/characters/${characterId}/hunts` })).statusCode).toBe(401);

    expect((await hunt('wild-boar', {})).statusCode).toBe(401);
    expect([(await hunt('dragao')).statusCode, (await hunt('dragao')).json()]).toEqual([422, { error: 'UNKNOWN_CREATURE' }]);
    expect((await hunt('../x')).statusCode).toBe(400);
    const ok = await hunt('wild-boar');
    expect(ok.statusCode).toBe(202);
    expect(ok.json()).toMatchObject({ jobId: expect.any(String), completesAt: expect.any(Number) });
    expect(world.scheduler.scheduled).toHaveLength(1);
    expect((await hunt('wild-boar')).statusCode).toBe(409);
    const view = await request(app, { method: 'GET', url: `/v1/characters/${characterId}`, headers: { authorization: bearer } });
    expect(view.json()).toMatchObject({ activeJob: { type: 'HUNT', creatureId: 'wild-boar' }, health: { current: 100, max: 100, fullAt: null } });
  });

  it('catálogo público', async () => {
    const { app } = server();
    const res = await request(app, { method: 'GET', url: '/v1/catalog' });
    expect(res.statusCode).toBe(200);
    expect(res.json().resources).toEqual([expect.objectContaining({ id: 'wood', requiredToolTag: 'axe' })]);
    // spec 005 FR-001, FR-013: as receitas vêm do servidor, nunca do cliente
    expect(res.json().recipes).toEqual([ROUGH_AXE, SPLIT_AXE]);
    // spec 006 FR-001: as criaturas também vêm do servidor
    expect(res.json().creatures).toEqual([BOAR]);
    // a chance que o cliente mostra usa os parâmetros do servidor: recalibrar (DEC-56 Q1) não exige mudar o cliente
    expect(res.json().craftRules).toEqual({ successChance: { base: 0.5, perPoint: 0.025, min: 0.05, max: 0.99 } });
    // spec 003 FR-004: biomas e tempo base vêm do conteúdo, para o cliente estimar a duração do passo
    expect(res.json()).toMatchObject({ biomes: BIOMES, moveTimeMs: 3000 });
    // spec 008 FR-010: o cliente sabe o nome de cada objeto e se ele bloqueia o passo
    expect(res.json().objects).toEqual(OBJECTS);
    // spec 011 FR-007: o menu Construir lê do servidor o que se constrói e a bancada
    expect(res.json().structures).toEqual([POST, WALL]);
    expect(res.json().workbench).toEqual(WORKBENCH);
  });

  it('portais (spec 014 FR-005, FR-006): no viewport, no mapa de Região, no catálogo; explorar 202, de novo 409', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const headers = { authorization: bearer };
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers, payload: { name: 'Aethelred' } })).json();
    const view = (await request(app, { method: 'GET', url: `/v1/characters/${characterId}/viewport?radius=3`, headers })).json();
    expect(view.portals).toEqual([expect.objectContaining({ id: 'P0.0', kind: 'HIDEOUT', movesAt: expect.any(Number) })]);
    const map = (await request(app, { method: 'GET', url: `/v1/characters/${characterId}/map?scale=region`, headers })).json();
    expect(map.cells[0]).toMatchObject({ i: 0, j: 0, portal: 'HIDEOUT' });
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().portals).toEqual({ exploreMs: 5000, kinds: [{ id: 'HIDEOUT', name: 'Esconderijo' }] });
    const explore = (body: unknown) => request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/explore`, headers, payload: body as object });
    expect((await explore({ portalId: 'P9.9' })).json()).toEqual({ error: 'NO_PORTAL' });
    const started = await explore({ portalId: 'P0.0' });
    expect(started.statusCode).toBe(202);
    expect(started.json()).toEqual({ jobId: expect.any(String), completesAt: expect.any(Number) });
    expect((await explore({ portalId: 'P0.0' })).statusCode).toBe(409);
    expect((await explore({ portal: 'P0.0' })).statusCode).toBe(400);
  });

  it('prospectar (spec 015 FR-003): regras no catálogo; na superfície, 422 NOT_PROSPECTABLE; corpo inválido, 400', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const headers = { authorization: bearer };
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers, payload: { name: 'Aethelred' } })).json();
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().prospecting).toEqual({ object: 'ROCK', timeMs: 12_000, requiredToolTag: 'pickaxe', skillId: 'mining' });
    const prospect = (body: object) => request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/prospect`, headers, payload: body });
    const refused = await prospect({ target: { q: 1, r: 0 } });
    expect([refused.statusCode, refused.json()]).toEqual([422, { error: 'NOT_PROSPECTABLE' }]);
    expect((await prospect({ at: { q: 1, r: 0 } })).statusCode).toBe(400);
  });

  it('masmorras (spec 018 FR-007): no catálogo; entrar sem portal, 422 NO_PORTAL; sair fora dela, 422 NOT_IN_DUNGEON; corpo inválido, 400', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const headers = { authorization: bearer };
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers, payload: { name: 'Aethelred' } })).json();
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().dungeons).toEqual({ kinds: ['RUIN'], enterMs: 3000, ttlMs: 7_200_000, exitObject: 'DUNGEON_EXIT' });
    const enter = await request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/enter-dungeon`, headers, payload: { portalId: 'P9.9' } });
    expect([enter.statusCode, enter.json()]).toEqual([422, { error: 'NO_PORTAL' }]);
    expect((await request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/enter-dungeon`, headers, payload: {} })).statusCode).toBe(400);
    const leave = await request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/leave-dungeon`, headers });
    expect([leave.statusCode, leave.json()]).toEqual([422, { error: 'NOT_IN_DUNGEON' }]);
  });

  it('terraformar (spec 017 FR-004): transições no catálogo; na Floresta, 422 NOT_TERRAFORMABLE', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const headers = { authorization: bearer };
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers, payload: { name: 'Aethelred' } })).json();
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().terraforming).toEqual([{ id: 'reforest', name: 'Reflorestar', from: ['PLAINS'], to: 'FOREST', inputs: { fruit: 10 }, steps: 1000, timeMs: 600_000, skillId: 'foraging' }]);
    const refused = await request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/terraform`, headers });
    expect([refused.statusCode, refused.json()]).toEqual([422, { error: 'NOT_TERRAFORMABLE' }]);
  });

  it('negociar (spec 020 FR-004): mercadores no catálogo; sem o item, 422; corpo inválido, 400; o estado traz o saldo', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const headers = { authorization: bearer };
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers, payload: { name: 'Aethelred' } })).json();
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().economy).toEqual(ECONOMY);
    const trade = (body: object) => request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/trade`, headers, payload: body });
    const refused = await trade({ merchantId: 'mercador', side: 'sell', itemId: 'boar-hide', quantity: 1 });
    expect([refused.statusCode, refused.json()]).toEqual([422, { error: 'MISSING_ITEMS' }]);
    expect((await trade({ merchantId: 'mercador', side: 'steal', itemId: 'boar-hide', quantity: 1 })).statusCode).toBe(400);
    expect((await trade({ merchantId: 'mercador', side: 'sell', itemId: 'boar-hide', quantity: 0 })).statusCode).toBe(400);
    expect((await request(app, { method: 'GET', url: `/v1/characters/${characterId}`, headers })).json().coins).toBe(0);
  });

  it('clãs (spec 021 FR-004): fundar, convidar, aceitar, gerir, textos, sair; tela de cada um; erros e corpo inválido', async () => {
    const { app, world } = server();
    const a = { authorization: (await signedIn(app)).bearer };
    const b = { authorization: (await signedIn(app, 'b@b.co')).bearer };
    const { characterId: ana } = (await request(app, { method: 'POST', url: '/v1/characters', headers: a, payload: { name: 'Aethelred' } })).json();
    const { characterId: bia } = (await request(app, { method: 'POST', url: '/v1/characters', headers: b, payload: { name: 'Brunhilda' } })).json();
    const clan = (id: string, path: string, headers: Record<string, string>, payload?: object) =>
      request(app, { method: 'POST', url: `/v1/characters/${id}/clan/${path}`, headers, ...(payload ? { payload } : {}) });
    const screen = async (id: string, headers: Record<string, string>) => (await request(app, { method: 'GET', url: `/v1/characters/${id}/clan`, headers })).json();

    const poor = await clan(ana, 'found', a, { name: 'Guardiões da Orla', tag: 'orla' });
    expect([poor.statusCode, poor.json()]).toEqual([422, { error: 'NOT_ENOUGH_COINS' }]);
    await world.uow.run((s) => s.postLedger(ana, [{ delta: 150, source: 'merchant:m', sink: 'character', reason: 'SELL' }], ana, 0));
    const founded = await clan(ana, 'found', a, { name: 'Guardiões da Orla', tag: 'orla' });
    expect(founded.statusCode).toBe(200);
    const { clanId } = founded.json();
    expect([(await clan(bia, 'found', b, { name: 'Guardioes', tag: 'ORLA' })).statusCode]).toEqual([422]);
    expect((await clan(ana, 'invite', a, { name: 'brunhilda' })).statusCode).toBe(200);
    expect(await screen(bia, b)).toEqual({ clan: null, rankId: null, invitations: [{ clanId, name: 'Guardiões da Orla', tag: 'ORLA' }], application: null });
    expect((await clan(bia, 'accept', b, { clanId })).statusCode).toBe(200);
    const denied = await clan(bia, 'texts', b, { description: 'x' });
    expect([denied.statusCode, denied.json()]).toEqual([403, { error: 'NOT_ALLOWED' }]);
    expect((await clan(ana, 'manage', a, { characterId: bia, action: 'SET_RANK', rankId: 1 })).statusCode).toBe(200);
    expect((await clan(bia, 'texts', b, { motd: 'Caçada às 20 h' })).statusCode).toBe(200);
    const view = await screen(ana, a);
    expect(view).toMatchObject({ rankId: 0, clan: { tag: 'ORLA', motd: 'Caçada às 20 h', defaultRank: 2, members: [{ name: 'Aethelred', rankId: 0 }, { name: 'Brunhilda', rankId: 1 }] } });
    // spec 022: ranks próprios pelo HTTP; a recusa do domínio vira 422
    expect((await clan(ana, 'ranks', a, { ranks: [{ id: 1, name: 'Capitão', perms: 15 }, { name: 'Recrutador', perms: 1 }, { id: 2, name: 'Membro', perms: 0 }] })).statusCode).toBe(200);
    expect((await screen(ana, a)).clan.ranks.map((r: { name: string }) => r.name)).toEqual(['Líder', 'Capitão', 'Recrutador', 'Membro']);
    const badRanks = await clan(ana, 'ranks', a, { ranks: [{ id: 1, name: 'Capitão', perms: 15 }] });
    expect([badRanks.statusCode, badRanks.json()]).toEqual([422, { error: 'INVALID_RANKS' }]);
    expect((await clan(ana, 'ranks', a, { ranks: [{ name: 'X', perms: -1 }] })).statusCode).toBe(400);
    expect((await clan(ana, 'invite', a, { name: 'ninguém' })).json()).toEqual({ error: 'TARGET_NOT_FOUND' });
    expect((await clan(ana, 'cancel-invite', a, { characterId: bia })).json()).toEqual({ error: 'NO_INVITE' });
    expect((await clan(ana, 'decline', a, { clanId })).json()).toEqual({ error: 'NO_INVITE' });
    const leader = await clan(ana, 'leave', a);
    expect([leader.statusCode, leader.json()]).toEqual([422, { error: 'LEADER_MUST_TRANSFER' }]);
    expect((await clan(bia, 'leave', b)).json()).toEqual({ clanId: null });
    // corpo inválido, outro jogador, sem sessão
    expect((await clan(ana, 'manage', a, { characterId: bia, action: 'BAN' })).statusCode).toBe(400);
    expect((await clan(ana, 'found', a, {})).statusCode).toBe(400);
    expect((await clan(bia, 'leave', a)).json()).toEqual({ error: 'CHARACTER_NOT_FOUND' });
    expect((await request(app, { method: 'GET', url: `/v1/characters/${bia}/clan`, headers: a })).statusCode).toBe(404);
    expect((await request(app, { method: 'GET', url: `/v1/characters/${bia}/clan` })).statusCode).toBe(401);
    expect((await clan(ana, 'leave', {})).statusCode).toBe(401);
  });

  it('recrutamento, página pública e texto interno de clã (spec 022 I2)', async () => {
    const { app, world } = server();
    const a = { authorization: (await signedIn(app)).bearer };
    const b = { authorization: (await signedIn(app, 'b@b.co')).bearer };
    const { characterId: ana } = (await request(app, { method: 'POST', url: '/v1/characters', headers: a, payload: { name: 'Aethelred' } })).json();
    const { characterId: bia } = (await request(app, { method: 'POST', url: '/v1/characters', headers: b, payload: { name: 'Brunhilda' } })).json();
    const clan = (id: string, path: string, headers: Record<string, string>, payload?: object) =>
      request(app, { method: 'POST', url: `/v1/characters/${id}/clan/${path}`, headers, ...(payload ? { payload } : {}) });
    const screen = async (id: string, headers: Record<string, string>) => (await request(app, { method: 'GET', url: `/v1/characters/${id}/clan`, headers })).json();

    await world.uow.run((s) => s.postLedger(ana, [{ delta: 150, source: 'merchant:m', sink: 'character', reason: 'SELL' }], ana, 0));
    const { clanId } = (await clan(ana, 'found', a, { name: 'Guardiões da Orla', tag: 'orla' })).json();
    // fechado → 409; abrir → 200; candidatar-se → 200; repetir → 409
    const closed = await clan(bia, 'apply', b, { clanId, message: 'Quero entrar' });
    expect([closed.statusCode, closed.json()]).toEqual([409, { error: 'RECRUITMENT_CLOSED' }]);
    expect((await clan(ana, 'recruitment', a, { open: true })).statusCode).toBe(200);
    expect((await clan(bia, 'apply', b, { clanId, message: '   ' })).statusCode).toBe(422);
    expect((await clan(bia, 'apply', b, { clanId, message: 'Quero ajudar' })).statusCode).toBe(200);
    const dup = await clan(bia, 'apply', b, { clanId, message: 'De novo' });
    expect([dup.statusCode, dup.json()]).toEqual([409, { error: 'ALREADY_APPLIED' }]);
    expect((await screen(ana, a)).clan.applications).toMatchObject([{ characterId: bia, name: 'Brunhilda', message: 'Quero ajudar' }]);
    expect((await screen(bia, b)).application).toEqual({ clanId, name: 'Guardiões da Orla', tag: 'ORLA', message: 'Quero ajudar' });
    // página pública e lista paginada
    const pub = await request(app, { method: 'GET', url: `/v1/clans/${clanId}`, headers: b });
    expect(pub.statusCode).toBe(200);
    expect(pub.json()).toMatchObject({ id: clanId, recruiting: true, memberCount: 1, leader: 'Aethelred' });
    const missing = await request(app, { method: 'GET', url: '/v1/clans/00000000-0000-4000-8000-000000000999', headers: b });
    expect([missing.statusCode, missing.json()]).toEqual([404, { error: 'CLAN_NOT_FOUND' }]);
    const list = await request(app, { method: 'GET', url: '/v1/clans?page=0', headers: b });
    expect(list.statusCode).toBe(200);
    expect(list.json().total).toBeGreaterThanOrEqual(1);
    // aceitar candidatura e conferir texto interno
    expect((await clan(ana, 'texts', a, { internalText: 'Ponto no rio' })).statusCode).toBe(200);
    expect((await clan(ana, 'circular', a, { body: 'Reunião geral' })).statusCode).toBe(200);
    expect((await clan(ana, 'deposit', a, { amount: 30 })).statusCode).toBe(200);
    expect((await clan(ana, 'application', a, { characterId: bia, accept: true })).statusCode).toBe(200);
    expect((await clan(ana, 'withdraw-treasury', a, { characterId: bia, amount: 10 })).statusCode).toBe(200);
    expect((await screen(bia, b)).clan).toMatchObject({ id: clanId, internalText: 'Ponto no rio', treasury: 20, arrears: 0, circulars: [{ authorName: 'Aethelred', body: 'Reunião geral' }] });
    expect((await clan(bia, 'circular', b, { body: 'Sem permissão' })).statusCode).toBe(403);
    expect((await clan(bia, 'withdraw-treasury', b, { characterId: bia, amount: 5 })).statusCode).toBe(403);
    // diplomacia via HTTP (I5): segundo clã propõe e aceita
    expect((await clan(bia, 'leave', b)).statusCode).toBe(200);
    await world.uow.run((s) => s.postLedger(bia, [{ delta: 150, source: 'merchant:m', sink: 'character', reason: 'SELL' }], bia, 0));
    const { clanId: arqId } = (await clan(bia, 'found', b, { name: 'Arqueiros', tag: 'ARQ' })).json();
    expect((await clan(ana, 'diplomacy', a, { clanId: arqId, kind: 'ALLY' })).statusCode).toBe(200);
    expect((await clan(bia, 'diplomacy-accept', b, { clanId })).statusCode).toBe(200);
    expect((await screen(ana, a)).clan.relations).toMatchObject([{ clanId: arqId, tag: 'ARQ', kind: 'ALLY', status: 'ACTIVE' }]);
    const vp = await request(app, { method: 'GET', url: `/v1/characters/${ana}/viewport?radius=5`, headers: a });
    expect(vp.json().characters).toMatchObject([{ characterId: bia, clanTag: 'ARQ', relation: 'ALLY' }]);
    expect((await clan(bia, 'diplomacy-end', b, { clanId })).statusCode).toBe(200);
    // rankings (I6)
    await world.uow.run((s) => s.recalculateRankings(1_000));
    const rClans = await request(app, { method: 'GET', url: '/v1/rankings/clans?page=0', headers: a });
    expect(rClans.statusCode).toBe(200);
    expect(rClans.json().total).toBe(2);
    const rChars = await request(app, { method: 'GET', url: '/v1/rankings/characters?page=0', headers: a });
    expect(rChars.statusCode).toBe(200);
    expect(rChars.json().total).toBe(2);
    expect((await request(app, { method: 'GET', url: '/v1/rankings/clans' })).statusCode).toBe(401);
    const noApp = await clan(bia, 'withdraw', b);
    expect([noApp.statusCode, noApp.json()]).toEqual([404, { error: 'NO_APPLICATION' }]);
    // sem sessão → 401
    expect((await request(app, { method: 'GET', url: '/v1/clans' })).statusCode).toBe(401);
    expect((await request(app, { method: 'GET', url: `/v1/clans/${clanId}` })).statusCode).toBe(401);
    // spec 023 (SC-002): cotação local funciona junto ao mercador e recusa à distância (NOT_AT_LOCATION)
    const localQ = await request(app, { method: 'GET', url: `/v1/characters/${ana}/markets/mercador`, headers: a });
    expect(localQ.statusCode).toBe(200);
    expect(localQ.json().quotes).toMatchObject([{ commodityId: 'wood', isLocal: true, importTax: 0 }]);
    const farQ = await request(app, { method: 'GET', url: `/v1/characters/${ana}/markets/serra`, headers: a });
    expect([farQ.statusCode, farQ.json()]).toEqual([422, { error: 'NOT_AT_LOCATION' }]);
    expect((await request(app, { method: 'GET', url: `/v1/characters/${ana}/markets/mercador` })).statusCode).toBe(401);
  });

  it('mapa agregado (spec 012 FR-003): escala válida, só o dono', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name: 'Aethelred' } })).json();
    const map = (scale: string, headers: Record<string, string> = { authorization: bearer }) => request(app, { method: 'GET', url: `/v1/characters/${characterId}/map?scale=${scale}`, headers });
    const region = await map('region');
    expect(region.statusCode).toBe(200);
    expect(region.json()).toMatchObject({ scale: 'region', radius: 5, level: 0, cells: [{ i: 0, j: 0, center: { q: 0, r: 0 }, terrain: expect.any(String) }] });
    expect((await map('continent')).json()).toMatchObject({ scale: 'continent', radius: 50 });
    expect((await map('galaxy')).statusCode).toBe(400);
    expect((await map('region', {})).statusCode).toBe(401);
    expect((await request(app, { method: 'GET', url: '/v1/characters/outro/map?scale=region', headers: { authorization: bearer } })).statusCode).toBe(404);
  });

  it('construir (spec 011 FR-002): sessão, construção conhecida, recusas do domínio e 202 com o job', async () => {
    const { app, world } = server();
    const { bearer } = await signedIn(app);
    const { characterId } = (await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: bearer }, payload: { name: 'Aethelred' } })).json();
    const build = (structureId: unknown, target: unknown = { q: 0, r: 1 }, headers: Record<string, string> = { authorization: bearer }) =>
      request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/build`, headers, payload: { structureId, target } });
    expect((await build('axe-post', undefined, {})).statusCode).toBe(401);
    expect([(await build('wooden-wall')).statusCode, (await build('wooden-wall')).json()]).toEqual([422, { error: 'MISSING_TOOL' }]);
    expect((await build('castelo')).json()).toEqual({ error: 'UNKNOWN_STRUCTURE' });
    expect((await build('axe-post', { q: -1, r: 0 })).json()).toEqual({ error: 'UNBUILDABLE' });
    expect((await build('axe-post', { q: 0.5, r: 0 })).statusCode).toBe(400);
    // spec 049 FR-002: desmontar é a mesma rota, com `dismantle` booleano; estrutura que não é modular não desmonta
    const dismantle = (payload: Record<string, unknown>) => request(app, { method: 'POST', url: `/v1/characters/${characterId}/actions/build`, headers: { authorization: bearer }, payload: { structureId: 'axe-post', target: { q: 0, r: 1 }, ...payload } });
    expect((await dismantle({ mask: 63, dismantle: 'sim' })).statusCode).toBe(400);
    expect((await dismantle({ mask: 63, dismantle: true })).json()).toEqual({ error: 'UNBUILDABLE' });
    const ok = await build('axe-post');
    expect([ok.statusCode, ok.json()]).toEqual([202, { jobId: expect.any(String), completesAt: expect.any(Number) }]);
    expect(world.scheduler.scheduled).toHaveLength(1);
  });

  it('PvP direto (spec 029 FR-006): exige sessão, valida corpo e aplica proteções de presença/novato/alvo', async () => {
    const { app, world } = server();
    const s1 = await signedIn(app, 'pvp1@b.co');
    const a = { authorization: s1.bearer };
    const b = { authorization: (await signedIn(app, 'pvp2@b.co')).bearer };
    const c1 = (await request(app, { method: 'POST', url: '/v1/characters', headers: a, payload: { name: 'Guerreiro' } })).json().characterId;
    const c2 = (await request(app, { method: 'POST', url: '/v1/characters', headers: b, payload: { name: 'Alvo' } })).json().characterId;
    expect((await request(app, { method: 'POST', url: `/v1/characters/${c1}/pvp/attack`, payload: { targetCharacterId: c2 } })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url: `/v1/characters/${c1}/pvp/attack`, headers: a, payload: { targetCharacterId: '' } })).statusCode).toBe(400);
    // Sem WS, recusa OFFLINE; online no spawn, recusa NOVICE_PROTECTED
    const off = await request(app, { method: 'POST', url: `/v1/characters/${c1}/pvp/attack`, headers: a, payload: { targetCharacterId: c2 } });
    expect([off.statusCode, off.json()]).toEqual([422, { error: 'OFFLINE' }]);
    const p1 = (await world.uow.run((s) => s.lockCharacter(c1)))!.playerId;
    await world.uow.run((s) => s.setPlayerOnline(p1, true));
    const nov = await request(app, { method: 'POST', url: `/v1/characters/${c1}/pvp/attack`, headers: a, payload: { targetCharacterId: c2 } });
    expect([nov.statusCode, nov.json()]).toEqual([422, { error: 'NOVICE_PROTECTED' }]);
    const miss = await request(app, { method: 'POST', url: `/v1/characters/${c1}/pvp/attack`, headers: a, payload: { targetCharacterId: '00000000-0000-4000-8000-000000000999' } });
    expect([miss.statusCode, miss.json()]).toEqual([404, { error: 'TARGET_NOT_FOUND' }]);
  });

  it('Posse de hexágono (spec 030 FR-004): exige sessão e recusa zona de nascimento / sem posse', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app, 'terra@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Colono' } })).json().characterId;
    expect((await request(app, { method: 'POST', url: `/v1/characters/${cid}/territory/claim`, payload: {} })).statusCode).toBe(401);
    const spawnRes = await request(app, { method: 'POST', url: `/v1/characters/${cid}/territory/claim`, headers: h, payload: {} });
    expect([spawnRes.statusCode, spawnRes.json()]).toEqual([422, { error: 'TOO_CLOSE_TO_SPAWN' }]);
    const abRes = await request(app, { method: 'POST', url: `/v1/characters/${cid}/territory/abandon`, headers: h });
    expect([abRes.statusCode, abRes.json()]).toEqual([422, { error: 'NOT_OWNER' }]);
  });

  it('Baú (spec 053 FR-003, FR-004): exige sessão, valida corpo e recusa onde não há baú', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app, 'bau@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Guardador' } })).json().characterId;
    expect((await request(app, { method: 'GET', url: `/v1/characters/${cid}/chests/0/0` })).statusCode).toBe(401);
    const none = await request(app, { method: 'GET', url: `/v1/characters/${cid}/chests/0/0`, headers: h });
    expect([none.statusCode, none.json()]).toEqual([422, { error: 'NO_CHEST' }]);
    const far = await request(app, { method: 'POST', url: `/v1/characters/${cid}/chests/9/9/deposit`, headers: h, payload: { itemId: 'wood', quality: 'COMMON', quantity: 1 } });
    expect([far.statusCode, far.json()]).toEqual([422, { error: 'NOT_AT_LOCATION' }]);
    const bad = await request(app, { method: 'POST', url: `/v1/characters/${cid}/chests/0/0/withdraw`, headers: h, payload: { itemId: 'wood', quality: 'COMMON', quantity: 0 } });
    expect(bad.statusCode).toBe(400);
  });

  it('Porão (spec 070 FR-005): exige sessão, só o dono abre, valida o corpo; a ficha traz a frota', async () => {
    const { app, world } = server();
    const { bearer } = await signedIn(app, 'mar@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Navegante' } })).json().characterId;
    await world.uow.run((s) => s.vessels.insertVessel({ id: 'boat', ownerId: cid, kind: 'RAFT', at: { q: -1, r: 0 }, refits: {} }));
    const url = `/v1/characters/${cid}/vessels`;
    expect((await request(app, { method: 'GET', url: `${url}/boat/hold` })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url: `${url}/boat/deposit`, payload: { itemId: 'wood', quality: 'COMMON', quantity: 1 } })).statusCode).toBe(401);
    const other = await request(app, { method: 'GET', url: `${url}/ghost/hold`, headers: h });
    expect([other.statusCode, other.json()]).toEqual([403, { error: 'NOT_YOUR_VESSEL' }]);
    const open = await request(app, { method: 'GET', url: `${url}/boat/hold`, headers: h });
    expect([open.statusCode, open.json()]).toEqual([200, { items: [], usedGrams: 0, capacityGrams: 60_000 }]);
    const axe = { itemId: 'primitive-axe', quality: 'COMMON', quantity: 1 };
    expect((await request(app, { method: 'POST', url: `${url}/boat/deposit`, headers: h, payload: axe })).statusCode).toBe(204);
    expect((await request(app, { method: 'POST', url: `${url}/boat/withdraw`, headers: h, payload: { ...axe, quantity: 0 } })).statusCode).toBe(400);
    const none = await request(app, { method: 'POST', url: `${url}/boat/withdraw`, headers: h, payload: { ...axe, quantity: 2 } });
    expect([none.statusCode, none.json()]).toEqual([422, { error: 'MISSING_ITEMS' }]);
    const me = (await request(app, { method: 'GET', url: `/v1/characters/${cid}`, headers: h })).json();
    expect(me.vessels).toEqual([{ id: 'boat', kind: 'RAFT', at: { q: -1, r: 0 }, refits: {} }]);
  });

  it('Comer (spec 069): exige sessão, valida o corpo, recusa pelas regras, e o catálogo traz as comidas', async () => {
    const { app } = server();
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().nourishment).toMatchObject({ speed: 1.1 });
    const { bearer } = await signedIn(app, 'fome@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Faminto' } })).json().characterId;
    const url = `/v1/characters/${cid}/eat`;
    expect((await request(app, { method: 'POST', url, payload: { itemId: 'bread', quality: 'COMMON' } })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url, headers: h, payload: { itemId: 'bread' } })).statusCode).toBe(400);
    const refused = await request(app, { method: 'POST', url, headers: h, payload: { itemId: 'tijolo', quality: 'COMMON' } });
    expect([refused.statusCode, refused.json()]).toEqual([422, { error: 'NOT_FOOD' }]);
  });

  it('Equipar (spec 075): exige sessão, valida o corpo, recusa pelas regras e a leitura traz o que se usa', async () => {
    const { app } = server();
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().gearQuality).toEqual({ COMMON: 1, EXCELLENT: 1.15, MASTERWORK: 1.3 });
    const { bearer } = await signedIn(app, 'arma@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Armado' } })).json().characterId;
    const url = `/v1/characters/${cid}/equipment`;
    expect((await request(app, { method: 'POST', url, payload: { slot: 'weapon' } })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url, headers: h, payload: { slot: 'boots' } })).statusCode).toBe(400);
    const missing = await request(app, { method: 'POST', url, headers: h, payload: { slot: 'weapon', item: { itemId: 'stone-spear', quality: 'COMMON' } } });
    expect([missing.statusCode, missing.json()]).toEqual([422, { error: 'MISSING_ITEMS' }]);
    const wrong = await request(app, { method: 'POST', url, headers: h, payload: { slot: 'armor', item: { itemId: 'primitive-axe', quality: 'COMMON' } } });
    expect([wrong.statusCode, wrong.json()]).toEqual([400, { error: 'WRONG_SLOT' }]);
    const bare = await request(app, { method: 'POST', url, headers: h, payload: { slot: 'weapon', item: null } });
    expect(bare.json()).toEqual({ loadout: { weapon: null } });
    expect((await request(app, { method: 'GET', url: `/v1/characters/${cid}`, headers: h })).json().loadout).toEqual({ weapon: null });
  });

  it('Coleta automática (spec 079): modo na coleta e parar exige sessão; sem automática, NOT_AUTO', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app, 'auto@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Lenhadora' } })).json().characterId;
    const gather = `/v1/characters/${cid}/actions/gather`;
    expect((await request(app, { method: 'POST', url: gather, headers: h, payload: { resourceId: 'wood', target: { q: 0, r: 0 }, mode: 'sempre' } })).statusCode).toBe(400);
    expect((await request(app, { method: 'POST', url: gather, headers: h, payload: { resourceId: 'wood', target: { q: 0, r: 0 }, mode: 'repeat' } })).statusCode).toBe(202);
    const stop = `/v1/characters/${cid}/actions/stop`;
    expect((await request(app, { method: 'POST', url: stop })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url: stop, headers: h })).statusCode).toBe(200);
    const again = await request(app, { method: 'POST', url: stop, headers: h });
    expect([again.statusCode, again.json()]).toEqual([409, { error: 'NOT_AUTO' }]);
  });

  it('Contratos do Relicário (spec 077): edital público; entregar exige sessão, corpo válido e estar no Relicário', async () => {
    const { app } = server();
    const board = (await request(app, { method: 'GET', url: '/v1/contracts' })).json().contracts;
    // só a Serra encomenda: a madeira nasce na floresta, que é a província da Orla
    expect(board.length).toBeGreaterThan(0);
    expect(board.every((c: { merchantId: string; itemId: string; delivered: number }) => c.merchantId === 'serra' && c.itemId === 'wood' && c.delivered === 0)).toBe(true);
    const { bearer } = await signedIn(app, 'contrato@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Mascate' } })).json().characterId;
    const url = `/v1/characters/${cid}/contracts/${board[0].id}/deliver`;
    expect((await request(app, { method: 'POST', url, payload: { quantity: 1 } })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url, headers: h, payload: { quantity: 0 } })).statusCode).toBe(400);
    expect((await request(app, { method: 'POST', url: `/v1/characters/${cid}/contracts/lixo/deliver`, headers: h, payload: { quantity: 1 } })).statusCode).toBe(400);
    const far = await request(app, { method: 'POST', url, headers: h, payload: { quantity: 1 } });
    expect([far.statusCode, far.json()]).toEqual([422, { error: 'NOT_AT_LOCATION' }]);
    const closed = await request(app, { method: 'POST', url: `/v1/characters/${cid}/contracts/serra_1_0/deliver`, headers: h, payload: { quantity: 1 } });
    expect([closed.statusCode, closed.json()]).toEqual([404, { error: 'CONTRACT_CLOSED' }]);
  });

  it('Correio e amigos (spec 076): carta, caixa, ler, apagar, amizade, bloqueio e recusas', async () => {
    const { app } = server();
    const ana = await signedIn(app, 'ana@b.co');
    const bia = await signedIn(app, 'bia@b.co');
    const ha = { authorization: ana.bearer };
    const hb = { authorization: bia.bearer };
    const a = (await request(app, { method: 'POST', url: '/v1/characters', headers: ha, payload: { name: 'Anastasia' } })).json().characterId;
    const b = (await request(app, { method: 'POST', url: '/v1/characters', headers: hb, payload: { name: 'Bianca' } })).json().characterId;
    const mail = (id: string) => `/v1/characters/${id}/mail`;
    expect((await request(app, { method: 'GET', url: mail(a) })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url: mail(a), headers: ha, payload: { to: 'Bianca' } })).statusCode).toBe(400);
    expect((await request(app, { method: 'POST', url: mail(a), headers: ha, payload: { to: 'bianca', subject: 'Oi', body: 'Venha ao porto.' } })).statusCode).toBe(201);
    const nobody = await request(app, { method: 'POST', url: mail(a), headers: ha, payload: { to: 'Ninguém', subject: 'Oi', body: 'x' } });
    expect([nobody.statusCode, nobody.json()]).toEqual([404, { error: 'RECIPIENT_NOT_FOUND' }]);
    const box = (await request(app, { method: 'GET', url: mail(b), headers: hb })).json();
    expect(box).toMatchObject({ unread: 1, letters: [{ fromName: 'Anastasia', subject: 'Oi', body: 'Venha ao porto.' }] });
    const id = box.letters[0].id;
    expect((await request(app, { method: 'POST', url: `${mail(b)}/${id}/read`, headers: hb })).statusCode).toBe(200);
    expect((await request(app, { method: 'DELETE', url: `${mail(a)}/${id}`, headers: ha })).json()).toEqual({ error: 'LETTER_NOT_FOUND' });
    expect((await request(app, { method: 'GET', url: mail(b), headers: ha })).json()).toEqual({ error: 'CHARACTER_NOT_FOUND' });
    expect((await request(app, { method: 'DELETE', url: `${mail(b)}/${id}`, headers: hb })).statusCode).toBe(200);

    const friends = (id: string) => `/v1/characters/${id}/friends`;
    expect((await request(app, { method: 'POST', url: friends(a), headers: ha, payload: { name: 'Bianca' } })).json()).toEqual({ status: 'REQUESTED' });
    expect((await request(app, { method: 'GET', url: friends(b), headers: hb })).json()).toMatchObject({ friends: [{ characterId: a, name: 'Anastasia', status: 'INCOMING' }], blocked: [] });
    expect((await request(app, { method: 'POST', url: `${friends(b)}/${a}/accept`, headers: hb })).statusCode).toBe(200);
    expect((await request(app, { method: 'GET', url: friends(a), headers: ha })).json().friends[0]).toMatchObject({ characterId: b, status: 'FRIEND' });
    expect((await request(app, { method: 'DELETE', url: `${friends(a)}/${b}`, headers: ha })).statusCode).toBe(200);
    expect((await request(app, { method: 'DELETE', url: `${friends(a)}/${b}`, headers: ha })).json()).toEqual({ error: 'NO_REQUEST' });
    expect((await request(app, { method: 'POST', url: `/v1/characters/${b}/blocks`, headers: hb, payload: { name: 'Anastasia' } })).statusCode).toBe(200);
    expect((await request(app, { method: 'GET', url: friends(b), headers: hb })).json().blocked).toEqual([{ characterId: a, name: 'Anastasia' }]);
    expect((await request(app, { method: 'DELETE', url: `/v1/characters/${b}/blocks/${a}`, headers: hb })).statusCode).toBe(200);
    expect((await request(app, { method: 'DELETE', url: `/v1/characters/${b}/blocks/${a}`, headers: hb })).json()).toEqual({ error: 'NOT_BLOCKED' });
    const hasty = await request(app, { method: 'POST', url: mail(a), headers: ha, payload: { to: 'Bianca', subject: 'De novo', body: 'x' } });
    expect([hasty.statusCode, hasty.json()]).toEqual([429, { error: 'MAIL_COOLDOWN' }]);
  });

  it('Cerco (spec 057 FR-003, FR-004): exige sessão, valida corpo e recusa pelas regras', async () => {
    const { app } = server();
    // o catálogo traz a vida das faces e o dano das ferramentas, para o cliente mostrar o que o servidor usa
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().siege).toEqual({ faceHealth: { WALL_WOOD: 100, WALL_STONE: 300, GATE_WOOD: 150 }, toolDamage: { pickaxe: 20, hammer: 12 } });
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().costs).toEqual({ landClaim: 200, landTax: 50, controlTower: 500, cityFound: 10_000, mayorFee: 10_000, warDeclare: 50_000, clanFound: 100 });
    const { bearer } = await signedIn(app, 'cerco@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Sitiante' } })).json().characterId;
    const strike = { target: { q: 1, r: 0 }, layer: 'wall', edge: 3 };
    expect((await request(app, { method: 'POST', url: `/v1/characters/${cid}/siege/strike`, payload: strike })).statusCode).toBe(401);
    const noClan = await request(app, { method: 'POST', url: `/v1/characters/${cid}/siege/strike`, headers: h, payload: strike });
    expect([noClan.statusCode, noClan.json()]).toEqual([422, { error: 'NOT_IN_CLAN' }]);
    expect((await request(app, { method: 'POST', url: `/v1/characters/${cid}/siege/strike`, headers: h, payload: { ...strike, edge: 6 } })).statusCode).toBe(400);
    expect((await request(app, { method: 'POST', url: `/v1/characters/${cid}/siege/strike`, headers: h, payload: { ...strike, layer: 'floor' } })).statusCode).toBe(400);
    const nothing = await request(app, { method: 'POST', url: `/v1/characters/${cid}/siege/repair`, headers: h, payload: { target: { q: 0, r: 0 }, layer: 'gate' } });
    expect([nothing.statusCode, nothing.json()]).toEqual([422, { error: 'NOTHING_TO_REPAIR' }]);
    const far = await request(app, { method: 'POST', url: `/v1/characters/${cid}/siege/repair`, headers: h, payload: { target: { q: 9, r: 9 }, layer: 'wall' } });
    expect([far.statusCode, far.json()]).toEqual([422, { error: 'NOT_AT_LOCATION' }]);
  });

  it('Guerra de Clãs (spec 031 FR-004): exige sessão, lista guerras e valida pré-requisitos', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app, 'guerra@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'General' } })).json().characterId;
    expect((await request(app, { method: 'GET', url: `/v1/characters/${cid}/war` })).statusCode).toBe(401);
    const list = await request(app, { method: 'GET', url: `/v1/characters/${cid}/war`, headers: h });
    expect([list.statusCode, list.json()]).toEqual([200, { wars: [] }]);
    const decl = await request(app, { method: 'POST', url: `/v1/characters/${cid}/war/declare`, headers: h, payload: { targetClanId: 'k2' } });
    expect([decl.statusCode, decl.json()]).toEqual([422, { error: 'NOT_IN_CLAN' }]);
    const tower = await request(app, { method: 'POST', url: `/v1/characters/${cid}/war/tower`, headers: h });
    expect([tower.statusCode, tower.json()]).toEqual([422, { error: 'NOT_IN_CLAN' }]);
  });

  it('Cidades e Governança (spec 032 FR-004): exige sessão, lista cidades e valida posse na fundação', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app, 'cidade@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Prefeito' } })).json().characterId;
    expect((await request(app, { method: 'GET', url: '/v1/cities' })).statusCode).toBe(401);
    const list = await request(app, { method: 'GET', url: '/v1/cities', headers: h });
    expect([list.statusCode, list.json()]).toEqual([200, { cities: [] }]);
    const found = await request(app, { method: 'POST', url: `/v1/characters/${cid}/cities`, headers: h, payload: { name: 'Porto Alvo' } });
    expect([found.statusCode, found.json()]).toEqual([422, { error: 'NOT_OWNER' }]);
  });

  it('ações do personagem: cada rota exige sessão e responde a regra do jogo, nunca 500', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app, 'acoes@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Aprendiz' } })).json().characterId;
    const base = `/v1/characters/${cid}`;
    const far = { target: { q: 40, r: 40 } };
    const calls: Array<[string, object | undefined]> = [
      ['/actions/prospect', far],
      ['/actions/enter-dungeon', { portalId: 'P1.1' }],
      ['/actions/leave-dungeon', undefined],
      ['/actions/trade', { merchantId: 'nenhum', side: 'buy', itemId: 'stone-axe', quantity: 1 }],
      ['/actions/terraform', undefined],
      ['/actions/explore', { portalId: 'P1.1' }],
      ['/war/tower', undefined],
      ['/war/attack-tower', far],
      ['/territory/claim', {}],
      ['/territory/abandon', undefined],
      ['/pvp/attack', { targetCharacterId: 'ninguem' }],
      ['/siege/repair', { target: { q: 0, r: 0 }, layer: 'wall' }],
    ];
    for (const [path, payload] of calls) {
      const anon = await request(app, { method: 'POST', url: base + path, ...(payload ? { payload } : {}) });
      expect([path, anon.statusCode]).toEqual([path, 401]);
      const res = await request(app, { method: 'POST', url: base + path, headers: h, ...(payload ? { payload } : {}) });
      expect([path, res.statusCode >= 400 && res.statusCode < 500, typeof res.json().error]).toEqual([path, true, 'string']);
    }
  });

  it('Cidades e mercado (spec 032/033): toda rota exige sessão e recusa cidade inexistente', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app, 'rotas-cidade@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Vereador' } })).json().characterId;
    const base = `/v1/characters/${cid}/cities/c99`;
    const calls: Array<[string, string, object | undefined]> = [
      ['POST', `${base}/run`, {}],
      ['POST', `${base}/vote`, { candidateId: cid }],
      ['PUT', `${base}/policy`, { landTaxPct: 5, marketTaxPct: 5, sanctuary: false }],
      ['POST', `${base}/orders`, { itemId: 'wood', quality: 'COMMON', quantity: 1, unitPrice: 5 }],
      ['POST', `${base}/orders/o1/buy`, { quantity: 1 }],
      ['DELETE', `${base}/orders/o1`, undefined],
    ];
    for (const [method, url, payload] of calls) {
      const anon = await request(app, { method: method as 'POST', url, ...(payload ? { payload } : {}) });
      expect([url, anon.statusCode]).toEqual([url, 401]);
      const res = await request(app, { method: method as 'POST', url, headers: h, ...(payload ? { payload } : {}) });
      expect([url, res.statusCode]).toEqual([url, 404]);
    }
    // corpo inválido é 400 antes de qualquer regra
    expect((await request(app, { method: 'PUT', url: `${base}/policy`, headers: h, payload: { landTaxPct: 'x' } })).statusCode).toBe(400);
    expect((await request(app, { method: 'POST', url: `${base}/orders`, headers: h, payload: { itemId: 'wood' } })).statusCode).toBe(400);
  });

  it('Mercado P2P (spec 033 FR-004): exige sessão e retorna 404 para cidade inexistente', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app, 'p2p@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Mercador' } })).json().characterId;
    expect((await request(app, { method: 'GET', url: `/v1/characters/${cid}/cities/c99/orders` })).statusCode).toBe(401);
    const miss = await request(app, { method: 'GET', url: `/v1/characters/${cid}/cities/c99/orders`, headers: h });
    expect([miss.statusCode, miss.json()]).toEqual([404, { error: 'CITY_NOT_FOUND' }]);
  });

  it('Social/Chat (spec 034 FR-004): envia e lê mensagem regional, exige sessão e valida canal', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app, 'chat@b.co');
    const h = { authorization: bearer };
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: h, payload: { name: 'Mensageiro' } })).json().characterId;
    expect((await request(app, { method: 'GET', url: `/v1/characters/${cid}/chat` })).statusCode).toBe(401);
    const post = await request(app, { method: 'POST', url: `/v1/characters/${cid}/chat`, headers: h, payload: { channel: 'local', body: 'Saudações!' } });
    expect([post.statusCode, post.json().body]).toEqual([201, 'Saudações!']);
    const list = await request(app, { method: 'GET', url: `/v1/characters/${cid}/chat?channel=local`, headers: h });
    expect(list.statusCode).toBe(200);
    expect(list.json().messages.map((m: { body: string }) => m.body)).toEqual(['Saudações!']);
  });

  it('coordenadas fora do esquema são 400', async () => {
    const { app } = server();
    const { bearer } = await signedIn(app);
    const res = await request(app, {
      method: 'POST',
      url: '/v1/characters/x/actions/gather',
      headers: { authorization: bearer },
      payload: { resourceId: 'wood', target: { q: 1.5, r: 0 } },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('API HTTP — editores (admin)', () => {
  async function asAdmin() {
    const ctx = server();
    const player = await signedIn(ctx.app, 'jogador@b.co');
    await ctx.identity.run((s) => s.insertPlayer({ id: 'adm', email: 'adm@b.co', passwordHash: 'x' }));
    await ctx.identity.run((s) => s.setRole('adm@b.co', 'admin'));
    await request(ctx.app, { method: 'POST', url: '/v1/accounts', payload: { email: 'chefe@b.co', password: PASSWORD } });
    await ctx.identity.run((s) => s.setRole('chefe@b.co', 'admin'));
    const admin = await signedIn(ctx.app, 'chefe@b.co');
    return { ...ctx, admin: { authorization: admin.bearer }, player: { authorization: player.bearer } };
  }

  it('construtor de missões (spec 078): o Guardião grava e lista; o jogador vê, aceita, cumpre e recebe', async () => {
    const { app, admin, player } = await asAdmin();
    const quest = { title: 'Visita', intro: 'Fale comigo.', active: true, trigger: { kind: 'TALK', merchantId: 'mercador' }, conditions: [], objectives: [{ kind: 'TALK', merchantId: 'mercador', text: 'Volte aqui.' }], rewards: { coins: 25 } };
    expect((await request(app, { method: 'PUT', url: '/v1/admin/quests/visita', headers: player, payload: quest })).statusCode).toBe(403);
    expect((await request(app, { method: 'PUT', url: '/v1/admin/quests/visita', headers: admin, payload: { ...quest, objectives: [] } })).statusCode).toBe(400);
    const bad = await request(app, { method: 'PUT', url: '/v1/admin/quests/visita', headers: admin, payload: { ...quest, rewards: { coins: 5000 } } });
    expect([bad.statusCode, bad.json()]).toEqual([400, { error: 'INVALID_EDIT', details: ['recompensa: moedas de 0 a 1000'] }]);
    expect((await request(app, { method: 'PUT', url: '/v1/admin/quests/visita', headers: admin, payload: quest })).json()).toEqual({ inProgress: 0 });
    expect((await request(app, { method: 'GET', url: '/v1/admin/quests', headers: admin })).json().quests.map((q: { id: string }) => q.id)).toEqual(['visita']);
    expect((await request(app, { method: 'GET', url: '/v1/admin/quests', headers: player })).statusCode).toBe(403);
    const audit = await request(app, { method: 'GET', url: '/v1/admin/audit?limit=1', headers: admin });
    expect(audit.json().entries[0]).toMatchObject({ action: 'QUEST_UPSERT', target: 'visita' });

    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: player, payload: { name: 'Andarilha' } })).json().characterId;
    const base = `/v1/characters/${cid}/quests`;
    expect((await request(app, { method: 'GET', url: base })).statusCode).toBe(401);
    expect((await request(app, { method: 'GET', url: base, headers: player })).json()).toMatchObject({ available: [{ quest: { id: 'visita' }, block: null }], active: [], done: [] });
    expect((await request(app, { method: 'POST', url: `${base}/visita/fugir`, headers: player })).statusCode).toBe(400);
    expect((await request(app, { method: 'POST', url: `${base}/nada/accept`, headers: player })).json()).toEqual({ error: 'QUEST_NOT_FOUND' });
    expect((await request(app, { method: 'POST', url: `${base}/visita/accept`, headers: player })).statusCode).toBe(200);
    expect((await request(app, { method: 'POST', url: `${base}/visita/advance`, headers: player })).json()).toEqual({ completed: true, step: 1 });
    expect((await request(app, { method: 'GET', url: `/v1/characters/${cid}`, headers: player })).json().coins).toBe(25);
    expect((await request(app, { method: 'GET', url: base, headers: admin })).json()).toEqual({ error: 'CHARACTER_NOT_FOUND' });
    expect((await request(app, { method: 'POST', url: `${base}/visita/abandon`, headers: player })).json()).toEqual({ error: 'NOT_IN_PROGRESS' });

    // diálogos (spec 082): o Guardião grava a conversa; o jogador conversa; a resposta que começa a missão segue as regras dela (já feita)
    const dialog = { merchantId: 'mercador', title: 'Prosa', active: true, root: 'a', nodes: [{ id: 'a', text: 'Olá.', options: [{ text: 'Trabalho?', next: 'b' }, { text: 'Tchau.' }] }, { id: 'b', text: 'Visite-me.', options: [{ text: 'Aceito.', action: { kind: 'START_QUEST', questId: 'visita' } }] }] };
    expect((await request(app, { method: 'PUT', url: '/v1/admin/dialogs/prosa', headers: player, payload: dialog })).statusCode).toBe(403);
    expect((await request(app, { method: 'PUT', url: '/v1/admin/dialogs/prosa', headers: admin, payload: { ...dialog, root: 'z' } })).json()).toEqual({ error: 'INVALID_EDIT', details: ['início: nó inexistente z'] });
    expect((await request(app, { method: 'PUT', url: '/v1/admin/dialogs/prosa', headers: admin, payload: dialog })).statusCode).toBe(200);
    expect((await request(app, { method: 'GET', url: '/v1/admin/dialogs', headers: admin })).json().dialogs.map((d: { id: string }) => d.id)).toEqual(['prosa']);
    expect((await request(app, { method: 'GET', url: '/v1/admin/dialogs', headers: player })).statusCode).toBe(403);
    const talk = `/v1/characters/${cid}/dialogs`;
    expect((await request(app, { method: 'GET', url: talk, headers: player })).json()).toEqual({ dialogs: [{ id: 'prosa', title: 'Prosa', merchantId: 'mercador' }] });
    expect((await request(app, { method: 'POST', url: `${talk}/prosa`, headers: player, payload: {} })).json().node).toMatchObject({ nodeId: 'a', text: 'Olá.' });
    expect((await request(app, { method: 'POST', url: `${talk}/prosa`, headers: player, payload: { nodeId: 'a', option: 0 } })).json().node).toMatchObject({ nodeId: 'b' });
    expect((await request(app, { method: 'POST', url: `${talk}/prosa`, headers: player, payload: { nodeId: 'b', option: 9 } })).statusCode).toBe(400);
    expect((await request(app, { method: 'POST', url: `${talk}/prosa`, headers: player, payload: { nodeId: 'b', option: 0 } })).json()).toEqual({ error: 'ALREADY_DONE' });
    expect((await request(app, { method: 'POST', url: `${talk}/nada`, headers: player, payload: {} })).json()).toEqual({ error: 'DIALOG_NOT_FOUND' });
    expect((await request(app, { method: 'GET', url: talk, headers: admin })).json()).toEqual({ error: 'CHARACTER_NOT_FOUND' });
  });

  it('Cetro da Justiça (spec 083): painel, busca, ficha, sanção que barra a escrita, denúncia e banimento', async () => {
    const { app, admin, player } = await asAdmin();
    const cid = (await request(app, { method: 'POST', url: '/v1/characters', headers: player, payload: { name: 'Bia' } })).json().characterId;
    const other = await signedIn(app, 'ana@b.co');
    const ana = (await request(app, { method: 'POST', url: '/v1/characters', headers: { authorization: other.bearer }, payload: { name: 'Ana' } })).json().characterId;
    expect((await request(app, { method: 'GET', url: '/v1/admin/dashboard', headers: player })).statusCode).toBe(403);
    const board = (await request(app, { method: 'GET', url: '/v1/admin/dashboard', headers: admin })).json();
    expect(board).toMatchObject({ world: { openReports: 0 }, runtime: null, reports: [] });
    expect((await request(app, { method: 'GET', url: '/v1/admin/characters?name=bi', headers: admin })).json().characters.map((c: { name: string }) => c.name)).toEqual(['Bia']);
    expect((await request(app, { method: 'GET', url: `/v1/admin/characters/${cid}`, headers: admin })).json()).toMatchObject({ character: { name: 'Bia' }, sanctions: {} });
    const sanctions = `/v1/admin/characters/${cid}/sanctions`;
    expect((await request(app, { method: 'POST', url: sanctions, headers: admin, payload: { kind: 'FREEZE', minutes: 5, reason: 'teste', confirm: 'Ana' } })).json()).toEqual({ error: 'NOT_CONFIRMED' });
    expect((await request(app, { method: 'POST', url: sanctions, headers: admin, payload: { kind: 'SUMIR', minutes: 5, reason: 'teste', confirm: 'Bia' } })).statusCode).toBe(400);
    expect((await request(app, { method: 'POST', url: sanctions, headers: admin, payload: { kind: 'MUTE', minutes: 5, reason: 'ofensas', confirm: 'Bia' } })).statusCode).toBe(200);
    await new Promise((r) => setImmediate(r));
    const say = await request(app, { method: 'POST', url: `/v1/characters/${cid}/chat`, headers: player, payload: { channel: 'local', body: 'oi' } });
    expect([say.statusCode, say.json()]).toEqual([423, { error: 'MUTED' }]);
    expect((await request(app, { method: 'POST', url: sanctions, headers: admin, payload: { kind: 'FREEZE', minutes: 5, reason: 'parado', confirm: 'Bia' } })).statusCode).toBe(200);
    await new Promise((r) => setImmediate(r));
    expect((await request(app, { method: 'POST', url: `/v1/characters/${cid}/actions/move`, headers: player, payload: { target: { q: 1, r: 0 } } })).json()).toEqual({ error: 'FROZEN' });
    expect((await request(app, { method: 'GET', url: `/v1/characters/${cid}`, headers: player })).statusCode).toBe(200);
    expect((await request(app, { method: 'DELETE', url: `${sanctions}/FREEZE`, headers: admin })).statusCode).toBe(200);
    expect((await request(app, { method: 'DELETE', url: `${sanctions}/FREEZE`, headers: admin })).json()).toEqual({ error: 'NOT_SANCTIONED' });
    const rep = await request(app, { method: 'POST', url: `/v1/characters/${ana}/reports`, headers: { authorization: other.bearer }, payload: { name: 'Bia', reason: 'xingou no chat' } });
    expect(rep.statusCode).toBe(200);
    expect((await request(app, { method: 'POST', url: `/v1/characters/${ana}/reports`, headers: player, payload: { name: 'Bia', reason: 'xingou' } })).json()).toEqual({ error: 'CHARACTER_NOT_FOUND' });
    const open = (await request(app, { method: 'GET', url: '/v1/admin/dashboard', headers: admin })).json().reports;
    expect(open.map((r: { targetName: string }) => r.targetName)).toEqual(['Bia']);
    expect((await request(app, { method: 'POST', url: `/v1/admin/reports/${open[0].id}/close`, headers: admin })).statusCode).toBe(200);
    expect((await request(app, { method: 'POST', url: `/v1/admin/characters/${cid}/summon`, headers: admin, payload: { to: ana, confirm: 'Bia' } })).json()).toEqual({ error: 'GUARDIAN_NOT_FOUND' });
    expect((await request(app, { method: 'POST', url: `/v1/admin/characters/${cid}/account/ban`, headers: admin, payload: { confirm: 'Bia', reason: 'robô' } })).statusCode).toBe(200);
    expect((await request(app, { method: 'GET', url: `/v1/characters/${cid}`, headers: player })).statusCode).toBe(401);
    expect((await request(app, { method: 'POST', url: `/v1/admin/characters/${cid}/account/unban`, headers: admin, payload: { confirm: 'Bia' } })).statusCode).toBe(200);
    expect((await request(app, { method: 'POST', url: `/v1/admin/characters/${cid}/account/kick`, headers: { authorization: other.bearer }, payload: { confirm: 'Bia' } })).statusCode).toBe(403);
  });

  it('admin edita hexágono e item; tudo aparece na auditoria', async () => {

    const { app, admin } = await asAdmin();
    expect((await request(app, { method: 'PUT', url: '/v1/admin/tiles/1/0', headers: admin, payload: { terrain: 'MOUNTAIN', resources: { wood: 3 } } })).statusCode).toBe(204);
    expect((await request(app, { method: 'PUT', url: '/v1/admin/items/iron-axe', headers: admin, payload: { name: 'Machado de Ferro', type: 'TOOL', weightGrams: 2500, toolTag: 'axe', toolSpeed: 1.3 } })).statusCode).toBe(204);
    // a velocidade da ferramenta (spec 005 Q11) chega ao catálogo
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().items.find((i: { id: string }) => i.id === 'iron-axe')).toMatchObject({ toolSpeed: 1.3 });
    expect((await request(app, { method: 'DELETE', url: '/v1/admin/tiles/1/0', headers: admin })).statusCode).toBe(204);
    const audit = await request(app, { method: 'GET', url: '/v1/admin/audit?limit=2', headers: admin });
    expect(audit.json().entries.map((e: { action: string; target: string }) => [e.action, e.target])).toEqual([
      ['TILE_DELETE', '1,0'],
      ['ITEM_UPSERT', 'iron-axe'],
    ]);
    expect((await request(app, { method: 'GET', url: '/v1/admin/audit', headers: admin })).json().entries).toHaveLength(3);
    expect((await request(app, { method: 'GET', url: '/v1/admin/audit/verify', headers: admin })).json()).toEqual({ intact: true, firstBrokenId: null });
  });

  it('jogador comum recebe 403; sem sessão, 401', async () => {
    const { app, player } = await asAdmin();
    expect((await request(app, { method: 'PUT', url: '/v1/admin/tiles/1/0', headers: player, payload: { terrain: 'X', resources: {} } })).statusCode).toBe(403);
    expect((await request(app, { method: 'DELETE', url: '/v1/admin/tiles/1/0', headers: player })).statusCode).toBe(403);
    expect((await request(app, { method: 'PUT', url: '/v1/admin/items/wood', headers: player, payload: { name: 'x', type: 'RESOURCE', weightGrams: 1 } })).statusCode).toBe(403);
    expect((await request(app, { method: 'GET', url: '/v1/admin/audit', headers: player })).statusCode).toBe(403);
    expect((await request(app, { method: 'GET', url: '/v1/admin/audit/verify', headers: player })).statusCode).toBe(403);
    expect((await request(app, { method: 'GET', url: '/v1/admin/audit/verify' })).statusCode).toBe(401);
    expect((await request(app, { method: 'GET', url: '/v1/admin/audit' })).statusCode).toBe(401);
    expect((await request(app, { method: 'DELETE', url: '/v1/admin/tiles/1/0' })).statusCode).toBe(401);
    expect((await request(app, { method: 'PUT', url: '/v1/admin/tiles/1/0', payload: { terrain: 'X', resources: {} } })).statusCode).toBe(401);
    expect((await request(app, { method: 'PUT', url: '/v1/admin/items/wood', payload: { name: 'x', type: 'RESOURCE', weightGrams: 1 } })).statusCode).toBe(401);
  });

  it('Editor de Receitas: cria, audita, aparece no catálogo e recusa o inválido (spec 005 FR-015)', async () => {
    const { app, admin, player } = await asAdmin();
    const recipe = { name: 'Lasca', skillId: 'crafting', difficulty: 0, minSkill: 0, inputs: { wood: 1 }, outputItemId: 'wood', outputQuantity: 1, baseTimeMs: 1000, requiredToolTag: null, gainChance: 0.3, gainAmount: 1 };
    const put = (headers: Record<string, string>, payload: object) => request(app, { method: 'PUT', url: '/v1/admin/recipes/lasca', headers, payload });
    const ok = await put(admin, recipe);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ activeCrafts: 0 });
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().recipes.map((r: { id: string }) => r.id)).toContain('lasca');
    expect((await request(app, { method: 'GET', url: '/v1/admin/audit?limit=1', headers: admin })).json().entries[0]).toMatchObject({ action: 'RECIPE_UPSERT', target: 'lasca' });

    // a alcançabilidade (FR-016) é provada no caso de uso; aqui, o mapeamento do INVALID_EDIT com detalhes
    const invalid = await put(admin, { ...recipe, inputs: { ouro: 1 } });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toEqual({ error: 'INVALID_EDIT', details: ['receita lasca: insumo inexistente ouro'] });
    expect((await put(admin, { ...recipe, extra: 1 })).statusCode).toBe(400);
    expect((await put(admin, { ...recipe, inputs: { 'não id': 1 } })).statusCode).toBe(400);
    expect((await put(player, recipe)).statusCode).toBe(403);
    expect((await put({}, recipe)).statusCode).toBe(401);
  });

  it('Editor de Criaturas: cria, audita, aparece no catálogo e recusa o inválido (spec 006 FR-014)', async () => {
    const { app, admin, player } = await asAdmin();
    const { id: _id, ...boar } = BOAR;
    // o catálogo de teste tem Montanha e Mar; fraca o bastante para o personagem novo vencer de punhos (FR-010)
    const creature = { ...boar, name: 'Javali Velho', biomes: ['MOUNTAIN'], health: 4, damage: 1, loot: [{ itemId: 'wood', chance: 0.5, quantity: 1 }] };
    const put = (headers: Record<string, string>, payload: object) => request(app, { method: 'PUT', url: '/v1/admin/creatures/old-boar', headers, payload });
    const ok = await put(admin, creature);
    expect(ok.json()).toEqual({ activeHunts: 0 });
    expect(ok.statusCode).toBe(200);
    expect((await request(app, { method: 'GET', url: '/v1/catalog' })).json().creatures.map((c: { id: string }) => c.id)).toEqual(['old-boar', 'wild-boar']);
    expect((await request(app, { method: 'GET', url: '/v1/admin/audit?limit=1', headers: admin })).json().entries[0]).toMatchObject({ action: 'CREATURE_UPSERT', target: 'old-boar' });

    const invalid = await put(admin, { ...creature, biomes: ['WATER'] });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toEqual({ error: 'INVALID_EDIT', details: ['criatura old-boar: bioma WATER não é terra'] });
    expect((await put(admin, { ...creature, extra: 1 })).statusCode).toBe(400);
    expect((await put(admin, { ...creature, loot: [{ itemId: 'wood', chance: 1 }] })).statusCode).toBe(400);
    expect((await put(player, creature)).statusCode).toBe(403);
    expect((await put({}, creature)).statusCode).toBe(401);
  });

  it('Editor de Itens: arma e armadura passam pela rota (spec 006 FR-009)', async () => {
    const { app, admin, world } = await asAdmin();
    const put = (payload: object) => request(app, { method: 'PUT', url: '/v1/admin/items/club', headers: admin, payload });
    expect((await put({ name: 'Porrete', type: 'WEAPON', weightGrams: 1500, weaponDamage: 5, weaponAttribute: 'strength' })).statusCode).toBe(204);
    expect(world.uow.snapshot().items.club).toMatchObject({ type: 'WEAPON', weaponDamage: 5, weaponAttribute: 'strength' });
    expect((await put({ name: 'Porrete', type: 'WEAPON', weightGrams: 1500, weaponDamage: 5 })).json()).toEqual({
      error: 'INVALID_EDIT',
      details: ['arma exige dano > 0 e um atributo (strength, dexterity, intelligence, constitution); dano até 10.000'],
    });
  });

  it('erros mapeados: 400 com detalhes, 404, 409', async () => {
    const { app, admin } = await asAdmin();
    const invalid = await request(app, { method: 'PUT', url: '/v1/admin/tiles/0/0', headers: admin, payload: { terrain: 'FOREST', resources: { ouro: 1 } } });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toEqual({ error: 'INVALID_EDIT', details: ['recurso desconhecido: ouro'] });
    expect((await request(app, { method: 'DELETE', url: '/v1/admin/tiles/9/9', headers: admin })).statusCode).toBe(404);
    expect((await request(app, { method: 'PUT', url: '/v1/admin/tiles/abc/0', headers: admin, payload: { terrain: 'X', resources: {} } })).statusCode).toBe(400);
    expect((await request(app, { method: 'GET', url: '/v1/admin/audit?limit=-1', headers: admin })).statusCode).toBe(400);
  });

  it('Editor Cartográfico lê qualquer região com o estoque exato; só admin; raio limitado', async () => {
    const { app, admin, player } = await asAdmin();
    const res = await request(app, { method: 'GET', url: '/v1/admin/tiles?q=0&r=0&radius=1', headers: admin });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ center: { q: 0, r: 0 }, radius: 1 });
    expect(res.json().tiles.find((t: { coord: { q: number; r: number } }) => t.coord.q === 0 && t.coord.r === 0)).toMatchObject({ resources: { wood: 1_000_000 } });
    expect((await request(app, { method: 'GET', url: '/v1/admin/tiles?q=0&r=0', headers: admin })).json().radius).toBe(10);
    expect((await request(app, { method: 'GET', url: '/v1/admin/tiles?q=0&r=0&radius=21', headers: admin })).statusCode).toBe(400);
    expect((await request(app, { method: 'GET', url: '/v1/admin/tiles?q=0&r=0', headers: player })).statusCode).toBe(403);
    expect((await request(app, { method: 'GET', url: '/v1/admin/tiles?q=0&r=0' })).statusCode).toBe(401);
  });

  it('GET /v1/me devolve o papel da sessão', async () => {
    const { app, admin, player } = await asAdmin();
    expect((await request(app, { method: 'GET', url: '/v1/me', headers: admin })).json()).toMatchObject({ role: 'admin' });
    expect((await request(app, { method: 'GET', url: '/v1/me', headers: player })).json()).toMatchObject({ role: 'player' });
    expect((await request(app, { method: 'GET', url: '/v1/me' })).statusCode).toBe(401);
  });
});
