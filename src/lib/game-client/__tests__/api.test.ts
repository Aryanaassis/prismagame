import { ACCOUNT_EXPORT_URL, createEditorApi, createGameApi, type FetchLike } from '../api';

function fakeFetch(status: number, body: unknown, capture: Array<{ url: string; init?: RequestInit }> = []): FetchLike {
  return async (url, init) => {
    capture.push({ url, init });
    const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
    // jsdom não tem `Response`; o cliente só usa ok, status e text().
    return { ok: status >= 200 && status < 300, status, text: async () => text } as unknown as Response;
  };
}

describe('createGameApi', () => {
  it('desmontar (spec 049 FR-002): a mesma rota de construir, com `dismantle`', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const api = createGameApi(fakeFetch(202, { jobId: 'j', completesAt: 5 }, calls));
    await api.dismantle('c/1', 'wooden-wall', { q: 1, r: 0 }, 7);
    expect(calls[0]).toMatchObject({ url: '/v1/characters/c%2F1/actions/build', init: { method: 'POST' } });
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ structureId: 'wooden-wall', target: { q: 1, r: 0 }, mask: 7, dismantle: true });
  });

  it('correio e amigos (spec 076): rotas e corpos', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const api = createGameApi(fakeFetch(200, {}, calls));
    await api.mail!('c1');
    await api.sendLetter!('c1', { to: 'Bia', subject: 'Oi', body: 'x' });
    await api.letter!('c1', 7, 'read');
    await api.letter!('c1', 7, 'delete');
    await api.friends!('c1');
    await api.requestFriend!('c1', 'Bia');
    await api.acceptFriend!('c1', 'c2');
    await api.dropFriend!('c1', 'c2');
    await api.block!('c1', 'Bia');
    await api.unblock!('c1', 'c2');
    expect(calls.map((c) => `${c.init?.method} ${c.url}`)).toEqual([
      'GET /v1/characters/c1/mail', 'POST /v1/characters/c1/mail', 'POST /v1/characters/c1/mail/7/read', 'DELETE /v1/characters/c1/mail/7',
      'GET /v1/characters/c1/friends', 'POST /v1/characters/c1/friends', 'POST /v1/characters/c1/friends/c2/accept', 'DELETE /v1/characters/c1/friends/c2',
      'POST /v1/characters/c1/blocks', 'DELETE /v1/characters/c1/blocks/c2',
    ]);
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({ to: 'Bia', subject: 'Oi', body: 'x' });
  });

  it('cerco (spec 057): golpear e reparar', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const api = createGameApi(fakeFetch(200, { damage: 20, layerDamage: 20, faceHealth: 100, fell: false }, calls));
    await api.siegeStrike!('c/1', { target: { q: 1, r: 0 }, layer: 'wall', edge: 3 });
    expect(calls[0]).toMatchObject({ url: '/v1/characters/c%2F1/siege/strike', init: { method: 'POST' } });
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ target: { q: 1, r: 0 }, layer: 'wall', edge: 3 });
    await api.siegeRepair!('c/1', { target: { q: 1, r: 0 }, layer: 'gate' });
    expect(calls[1]).toMatchObject({ url: '/v1/characters/c%2F1/siege/repair', init: { method: 'POST' } });
  });

  it('envia JSON na mesma origem e devolve os dados', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const api = createGameApi(fakeFetch(202, { jobId: 'j', completesAt: 5 }, calls));
    expect(await api.gather('c/1', 'wood', { q: 0, r: 0 })).toEqual({ ok: true, data: { jobId: 'j', completesAt: 5 } });
    expect(calls[0]?.url).toBe('/v1/characters/c%2F1/actions/gather');
    await api.craft('c/1', 'stone-axe');
    expect(calls[1]).toMatchObject({ url: '/v1/characters/c%2F1/actions/craft' });
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({ recipeId: 'stone-axe' });
    await api.hunt('c/1', 'wild-boar');
    expect(calls[2]).toMatchObject({ url: '/v1/characters/c%2F1/actions/hunt', init: { method: 'POST' } });
    expect(JSON.parse(String(calls[2]?.init?.body))).toEqual({ creatureId: 'wild-boar' });
    await api.hunts('c/1');
    expect(calls[3]).toMatchObject({ url: '/v1/characters/c%2F1/hunts', init: { method: 'GET' } });
    expect(calls[0]?.init).toMatchObject({ method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' } });
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ resourceId: 'wood', target: { q: 0, r: 0 } });
    // spec 011: construir
    await api.build('c/1', 'wooden-wall', { q: 1, r: 0 });
    expect(calls[4]).toMatchObject({ url: '/v1/characters/c%2F1/actions/build', init: { method: 'POST' } });
    expect(JSON.parse(String(calls[4]?.init?.body))).toEqual({ structureId: 'wooden-wall', target: { q: 1, r: 0 } });
    // spec 012: mapa agregado
    await api.lodMap('c/1', 'region');
    expect(calls[5]).toMatchObject({ url: '/v1/characters/c%2F1/map?scale=region', init: { method: 'GET' } });
    // spec 014: explorar um portal
    await api.explore('c/1', 'P3.-2');
    expect(calls[6]).toMatchObject({ url: '/v1/characters/c%2F1/actions/explore', init: { method: 'POST' } });
    expect(JSON.parse(String(calls[6]?.init?.body))).toEqual({ portalId: 'P3.-2' });
    // spec 015: prospectar
    await api.prospect('c/1', { q: 1, r: 0 });
    expect(calls[7]).toMatchObject({ url: '/v1/characters/c%2F1/actions/prospect', init: { method: 'POST' } });
    // spec 017: terraformar, sem corpo
    await api.terraform('c/1');
    expect(calls[8]).toMatchObject({ url: '/v1/characters/c%2F1/actions/terraform', init: { method: 'POST' } });
    expect(calls[8]?.init?.body).toBeUndefined();
    // spec 018: entrar e sair da masmorra
    await api.enterDungeon('c/1', 'P0.0');
    expect(calls[9]).toMatchObject({ url: '/v1/characters/c%2F1/actions/enter-dungeon', init: { method: 'POST', body: JSON.stringify({ portalId: 'P0.0' }) } });
    await api.leaveDungeon('c/1');
    expect(calls[10]).toMatchObject({ url: '/v1/characters/c%2F1/actions/leave-dungeon', init: { method: 'POST' } });
    expect(JSON.parse(String(calls[7]?.init?.body))).toEqual({ target: { q: 1, r: 0 } });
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

describe('createEditorApi (Manifesto Cap. V)', () => {
  it('monta cada rota de admin com método e corpo certos', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const api = createEditorApi(fakeFetch(200, {}, calls));
    await api.me();
    await api.login('a@b.co', 'x');
    await api.logout();
    await api.catalog();
    await api.region({ q: -3, r: 2 }, 5);
    await api.saveTile({ q: 1, r: -1 }, { terrain: 'FOREST', resources: { wood: 3 } });
    await api.deleteTile({ q: 1, r: -1 });
    await api.saveItem('iron axe', { name: 'Machado', type: 'TOOL', weightGrams: 1 });
    await api.audit(20);
    await api.verifyAudit();
    const recipe = { name: 'Lasca', skillId: 'crafting', difficulty: 0, minSkill: 0, inputs: { wood: 1 }, outputItemId: 'wood', outputQuantity: 1, baseTimeMs: 1000, requiredToolTag: null, gainChance: 0.3, gainAmount: 1 };
    await api.saveRecipe('lasca/1', recipe);
    const creature = { name: 'Javali', biomes: ['FOREST'], skill: 50, health: 40, damage: 6, attribute: 10, armor: 0, huntTimeMs: 12_000, loot: [], gainChance: 0.5, gainAmount: 1 };
    await api.saveCreature('wild boar', creature);
    expect(JSON.parse(String(calls.at(-1)?.init?.body))).toEqual(creature);
    expect(calls.map((c) => `${c.init?.method} ${c.url}`)).toEqual([
      'GET /v1/me',
      'POST /v1/sessions',
      'DELETE /v1/sessions',
      'GET /v1/catalog',
      'GET /v1/admin/tiles?q=-3&r=2&radius=5',
      'PUT /v1/admin/tiles/1/-1',
      'DELETE /v1/admin/tiles/1/-1',
      'PUT /v1/admin/items/iron%20axe',
      'GET /v1/admin/audit?limit=20',
      'GET /v1/admin/audit/verify',
      'PUT /v1/admin/recipes/lasca%2F1',
      'PUT /v1/admin/creatures/wild%20boar',
    ]);
    expect(JSON.parse(String(calls[5]?.init?.body))).toEqual({ terrain: 'FOREST', resources: { wood: 3 } });
    expect(JSON.parse(String(calls.at(-2)?.init?.body))).toEqual(recipe);
  });

  it('usa fetch global por padrão', async () => {
    const original = global.fetch;
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, text: async () => '{"role":"admin","playerId":"p"}' }) as unknown as Response);
    expect(await createEditorApi().me()).toEqual({ ok: true, data: { role: 'admin', playerId: 'p' } });
    global.fetch = original;
  });
});
