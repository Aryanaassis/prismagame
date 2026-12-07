import { ACCOUNT_EXPORT_URL, createGameApi, type FetchLike } from '../api';

function fakeFetch(status: number, body: unknown, capture: Array<{ url: string; init?: RequestInit }> = []): FetchLike {
  return async (url, init) => {
    capture.push({ url, init });
    const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
    // jsdom não tem `Response`; o cliente só usa ok, status e text().
    return { ok: status >= 200 && status < 300, status, text: async () => text } as unknown as Response;
  };
}

describe('createGameApi', () => {
  it('envia JSON na mesma origem e devolve os dados', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const api = createGameApi(fakeFetch(202, { jobId: 'j', completesAt: 5 }, calls));
    expect(await api.gather('c/1', 'wood', { q: 0, r: 0 })).toEqual({ ok: true, data: { jobId: 'j', completesAt: 5 } });
    expect(calls[0]?.url).toBe('/v1/characters/c%2F1/actions/gather');
    expect(calls[0]?.init).toMatchObject({ method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' } });
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ resourceId: 'wood', target: { q: 0, r: 0 } });
  });

  it('erro do servidor vira { ok:false, status, error } — com detalhes quando houver', async () => {
    expect(await createGameApi(fakeFetch(409, { error: 'BUSY' })).move('c', { q: 1, r: 0 })).toEqual({ ok: false, status: 409, error: 'BUSY' });
    expect(await createGameApi(fakeFetch(400, { error: 'INVALID_EDIT', details: ['x'] })).catalog()).toEqual({ ok: false, status: 400, error: 'INVALID_EDIT', details: ['x'] });
    expect(await createGameApi(fakeFetch(502, '<html>gateway</html>')).listCharacters()).toEqual({ ok: false, status: 502, error: 'HTTP_502' });
  });

  it('falha de rede vira NETWORK_ERROR (status 0)', async () => {
    const api = createGameApi(async () => {
      throw new TypeError('failed to fetch');
    });
    expect(await api.logout()).toEqual({ ok: false, status: 0, error: 'NETWORK_ERROR' });
  });

  it('resposta vazia (204) é sucesso sem corpo', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const api = createGameApi(fakeFetch(204, undefined, calls));
    expect(await api.setSkillLock('c', 'woodcutting', true)).toEqual({ ok: true, data: undefined });
    expect(calls[0]).toMatchObject({ url: '/v1/characters/c/skills/woodcutting/lock', init: { method: 'PUT' } });
  });

  it('LGPD: exclusão envia DELETE com a senha; exportação é um link da mesma origem', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    expect(await createGameApi(fakeFetch(204, undefined, calls)).deleteAccount('minha senha')).toEqual({ ok: true, data: undefined });
    expect(calls[0]).toMatchObject({ url: '/v1/accounts/me', init: { method: 'DELETE' } });
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ password: 'minha senha' });
    expect(ACCOUNT_EXPORT_URL).toBe('/v1/accounts/me/export');
  });

  it('usa o fetch global por padrão', async () => {
    const original = global.fetch;
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, text: async () => '{"characters":[]}' })) as unknown as typeof fetch;
    try {
      expect(await createGameApi().listCharacters()).toEqual({ ok: true, data: { characters: [] } });
    } finally {
      global.fetch = original;
    }
  });

  it('cobre todas as rotas do contrato', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const api = createGameApi(fakeFetch(200, {}, calls));
    await api.register('a@b.co', 'x');
    await api.login('a@b.co', 'x');
    await api.createCharacter('Ana');
    await api.character('c');
    await api.viewport('c', 5);
    expect(calls.map((c) => `${c.init?.method} ${c.url}`)).toEqual([
      'POST /v1/accounts',
      'POST /v1/sessions',
      'POST /v1/characters',
      'GET /v1/characters/c',
      'GET /v1/characters/c/viewport?radius=5',
    ]);
    expect(calls[3]?.init?.body).toBeUndefined();
  });
});
