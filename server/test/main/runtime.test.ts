/**
 * O runtime inteiro em memória (a mesma composição de produção, sem PostgreSQL): as rotas que só ele registra — magia,
 * modo admin e mapa rasterizado — respondem pela HTTP de verdade, com sessão.
 */
import { randomUUID } from 'crypto';
import { scryptHasher } from '../../src/adapters/crypto/scrypt-hasher';
import { sessionTokens } from '../../src/adapters/crypto/session-tokens';
import { MemoryIdentityUnitOfWork } from '../../src/adapters/memory/memory-identity';
import { MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { memorySeedFromContent } from '../../src/adapters/memory/seed-from-content';
import { seededRng } from '../../src/domain/random';
import { startRuntime, type Runtime } from '../../src/main/runtime';
import { CLASSIC_ALPHA } from '../support/alpha';
import { request } from '../support/http-client';
import { RecordingScheduler } from '../support/world';

const PASSWORD = 'cavalo correto bateria grampo';
const HOUR = 3_600_000;

describe('runtime em memória: rotas de magia, modo admin e mapa (DEC-128, DEC-133)', () => {
  let runtime: Runtime;
  let cookie: string;
  let characterId: string;
  let store: MemoryUnitOfWork;

  beforeAll(async () => {
    // o relógio anda a cada leitura: o limite de requisições por IP do runtime se renova como no jogo de verdade
    let t = 1_800_000_000_000;
    const clock = { now: () => (t += 250) };
    const ids = { newId: () => randomUUID() };
    const uow = new MemoryUnitOfWork(memorySeedFromContent(CLASSIC_ALPHA));
    store = uow;
    runtime = await startRuntime({
      uow,
      queries: uow.queries(),
      admin: uow,
      accounts: { identity: new MemoryIdentityUnitOfWork(), hasher: scryptHasher({ cost: 2 ** 10, blockSize: 8, parallelization: 1 }), tokens: sessionTokens, clock, ids },
      clock,
      ids,
      rng: seededRng(7),
      content: CLASSIC_ALPHA,
      makeScheduler: () => new RecordingScheduler(),
      allowedOrigins: ['http://localhost:9002'],
      trustedProxies: [],
      secureCookies: false,
      reconcileGraceMs: HOUR,
      reconcileIntervalMs: HOUR,
      outboxIntervalMs: HOUR,
      regrowIntervalMs: HOUR,
      allowDevAdminMode: true,
      logger: false,
    });
    const app = runtime.app;
    await request(app, { method: 'POST', url: '/v1/accounts', payload: { email: 'mago@b.co', password: PASSWORD } });
    const login = await request(app, { method: 'POST', url: '/v1/sessions', payload: { email: 'mago@b.co', password: PASSWORD } });
    cookie = `prismma_session=${login.cookies.find((c) => c.name === 'prismma_session')!.value}`;
    characterId = (await request(app, { method: 'POST', url: '/v1/characters', headers: { cookie }, payload: { name: 'Arcano' } })).json().characterId;
  }, 60_000);

  afterAll(async () => {
    await runtime.stop();
  });

  const get = (url: string, auth = true) => request(runtime.app, { method: 'GET', url, ...(auth ? { headers: { cookie } } : {}) });
  const post = (url: string, payload: object = {}, auth = true) => request(runtime.app, { method: 'POST', url, payload, ...(auth ? { headers: { cookie } } : {}) });

  it('magia: sessão, dono, tela, e as recusas de montar, encadernar, despertar e conjurar', async () => {
    const base = `/v1/characters/${characterId}/magic`;
    expect((await get(base, false)).statusCode).toBe(401);
    const screen = await get(base);
    expect(screen.statusCode).toBe(200);
    expect(screen.json().spells.every((s: { learned: boolean }) => !s.learned)).toBe(true);
    expect((await get(`/v1/characters/${randomUUID()}/magic`)).statusCode).toBe(404);
    expect((await post(`${base}/grimoires/inexistente`)).json()).toEqual({ error: 'UNKNOWN_GRIMOIRE' });
    expect((await post(`${base}/grimoires/grimoire-forest`)).json()).toEqual({ error: 'MISSING_INPUTS' });
    expect((await post(`${base}/tomes/inexistente`)).json()).toEqual({ error: 'UNKNOWN_TOME' });
    const tome = screen.json().tomes[0].id;
    expect((await post(`${base}/tomes/${tome}`)).json()).toEqual({ error: 'MISSING_GRIMOIRES' });
    expect((await post(`${base}/supreme`)).json()).toEqual({ error: 'MISSING_TOMES' });
    expect((await post(`${base}/cast`, { spellId: 'inexistente' })).json()).toEqual({ error: 'UNKNOWN_SPELL' });
    expect((await post(`${base}/cast`, { spellId: 'thorn-bind' })).json()).toEqual({ error: 'SPELL_NOT_LEARNED' });
    expect((await post(`${base}/cast`, { spellId: 'thorn-bind', mitigationItemId: 'nada' })).json()).toEqual({ error: 'UNKNOWN_MITIGATION' });
  });

  it('modo admin (DEC-109): lê, liga com o estoque de recursos e desliga', async () => {
    const base = `/v1/characters/${characterId}/admin-mode`;
    expect((await get(base, false)).statusCode).toBe(401);
    expect((await get(base)).json()).toEqual({ available: true, enabled: false });
    const on = await post(base, { enabled: true });
    expect(on.statusCode).toBe(200);
    expect(on.json()).toMatchObject({ enabled: true });
    expect((await get(base)).json()).toEqual({ available: true, enabled: true });
    // com os fragmentos, o grimório monta pela rota e o feitiço conjura
    await store.run((s) => s.changeInventory(characterId, { remove: [], add: [{ itemId: 'grimoire-frag-forest', quality: 'COMMON', quantity: 3 }] }));
    const magic = `/v1/characters/${characterId}/magic`;
    expect((await post(`${magic}/grimoires/grimoire-forest`)).json()).toEqual({ grimoireId: 'grimoire-forest', spellIds: ['thorn-bind', 'sap-mend'] });
    const cast = await post(`${magic}/cast`, { spellId: 'thorn-bind' });
    expect(cast.statusCode).toBe(200);
    expect(cast.json()).toMatchObject({ spellId: 'thorn-bind' });
    expect((await post(base, { enabled: false })).json()).toMatchObject({ enabled: false });
    expect((await post(`/v1/characters/${randomUUID()}/admin-mode`, { enabled: true })).statusCode).toBe(404);
  });

  it('mapa rasterizado: a descrição da pirâmide e as imagens fora dela', async () => {
    const meta = await get('/v1/world/tiles/meta', false);
    expect(meta.statusCode).toBe(200);
    expect(meta.json()).toMatchObject({ tileSize: 256, minZoom: 0 });
    expect((await get('/v1/world/tiles/0/5/5.png', false)).statusCode).toBe(404);
    expect((await get('/v1/world/tiles/x/0/0.png', false)).statusCode).toBeGreaterThanOrEqual(400);
  });
});
