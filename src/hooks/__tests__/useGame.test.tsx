import { act, renderHook, waitFor } from '@testing-library/react';
import { useGame } from '../useGame';
import type { GameApi } from '@/lib/game-client/api';
import type { EventStreamHandlers } from '@/lib/game-client/events';
import type { CharacterState } from '@/lib/game-client/protocol';

const HERO: CharacterState = {
  id: 'c1',
  name: 'Ana',
  position: { q: 0, r: 0 },
  isOnline: true,
  skills: [{ skillId: 'woodcutting', value: 100, isLocked: false }],
  inventory: { 'primitive-axe': 1 },
  inventoryWeightCurrent: 2000,
  inventoryWeightMax: 30000,
  activeJob: null,
};
const ok = <T,>(data: T) => Promise.resolve({ ok: true as const, data });
const fail = (status: number, error: string) => Promise.resolve({ ok: false as const, status, error });

/** Renascimento (spec 010): dois tocos, um vence em 20 s e outro muito depois; e a árvore de volta. */
const STUMP = { coord: { q: 1, r: 0 }, terrain: 'FOREST', object: 'STUMP', resources: {}, regrowsAt: 1_020_000 };
const LATE_STUMP = { ...STUMP, coord: { q: 2, r: 0 }, regrowsAt: 1_900_000 };
const STUMPS_VIEW = { center: { q: 0, r: 0 }, radius: 6, tiles: [STUMP, LATE_STUMP] };
const TREE_VIEW = { center: { q: 0, r: 0 }, radius: 6, tiles: [{ ...STUMP, object: 'TREE', resources: { wood: 5 }, regrowsAt: undefined }] };

function fakeApi(overrides: Partial<GameApi> = {}): GameApi {
  return {
    register: jest.fn(() => ok({ playerId: 'p' })),
    login: jest.fn(() => ok({ expiresAt: 1 })),
    logout: jest.fn(() => ok(undefined)),
    deleteAccount: jest.fn(() => ok(undefined)),
    catalog: jest.fn(() => ok({ items: [], resources: [], biomes: [], moveTimeMs: 3000 })),
    listCharacters: jest.fn(() => ok({ characters: [{ id: 'c1', name: 'Ana', position: { q: 0, r: 0 } }] })),
    createCharacter: jest.fn(() => ok({ characterId: 'c2' })),
    character: jest.fn(() => ok(HERO)),
    viewport: jest.fn(() => ok({ center: { q: 0, r: 0 }, radius: 6, tiles: [] })),
    gather: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    build: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    dismantle: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    lodMap: jest.fn(() => ok({ scale: 'region' as const, radius: 5, level: 0 as const, cells: [] })),
    craft: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    move: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    setSkillLock: jest.fn(() => ok(undefined)),
    hunt: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    explore: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    prospect: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    terraform: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    trade: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    pvpAttack: jest.fn(() => ok({ hit: true, damage: 10, defenderHealthAfter: 90, defeated: false, coinLoot: 0, interrupted: false })),
    claimHex: jest.fn(() => ok({ owner: { characterId: 'c1', clanId: null }, cost: 200 })),
    abandonHex: jest.fn(() => ok(undefined)),
    eat: jest.fn(() => ok({ health: 90, fedUntil: 9 })),
    landAuction: jest.fn(() => ok({ auction: { amount: 300, endsAt: 9, minimum: 315, leading: false } })),
    bidLand: jest.fn(() => ok({ amount: 315, endsAt: 9 })),
    listWars: jest.fn(() => ok({ wars: [] })),
    declareWar: jest.fn(() => ok({ id: 'w1', attackerClanId: 'k1', defenderClanId: 'k2', declaredAt: 0, startsAt: 1, endsAt: 2, scoreAttacker: 0, scoreDefender: 0, status: 'WARMUP' as const, winnerClanId: null, truceUntil: 3 })),
    buildControlTower: jest.fn(() => ok({ coord: { q: 0, r: 0 }, clanId: 'k1', health: 500, maxHealth: 500, value: 1000, builtAt: 0 })),
    attackControlTower: jest.fn(() => ok({ damage: 10, healthAfter: 490, destroyed: false, pointsAwarded: 0 })),
    listCities: jest.fn(() => ok({ cities: [] })),
    foundCity: jest.fn(() => ok({ id: 'ct1', name: 'Vila', center: { q: 0, r: 0 }, radius: 10, mayorId: 'c1', landTaxPct: 0, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 1, foundedAt: 0 })),
    runForMayor: jest.fn(() => ok({ cycle: 1 })),
    voteMayor: jest.fn(() => ok(undefined)),
    setCityPolicy: jest.fn(() => ok(undefined)),
    listCityOrders: jest.fn(() => ok({ orders: [] })),
    postSellOrder: jest.fn(() => ok({ id: 'o1', cityId: 'ct1', sellerId: 'c1', itemId: 'wood', quality: 'COMMON' as const, quantity: 1, remaining: 1, unitPrice: 10, status: 'OPEN' as const, createdAt: 0 })),
    buyOrder: jest.fn(() => ok({ gross: 40, fee: 2, sellerNet: 38, remaining: 0 })),
    cancelOrder: jest.fn(() => ok({ refunded: 1 })),
    listChat: jest.fn(() => ok({ channelKey: 'reg:0:0.0', messages: [] })),
    sendChat: jest.fn(() => ok({ id: 1, channelKey: 'reg:0:0.0', authorId: 'c1', authorName: 'Ana', body: 'Oi', sentAt: 1 })),
    clan: jest.fn(() => ok({ clan: null, rankId: null, invitations: [], application: null })),
    clanAction: jest.fn(() => ok({ clanId: null })),
    publicClan: jest.fn(() => ok({ id: 'k1', name: 'Orla', tag: 'ORLA', description: '', recruiting: true, memberCount: 1, leader: 'Ana', createdAt: 0 })),
    listClans: jest.fn(() => ok({ clans: [], total: 0 })),
    clanRankings: jest.fn(() => ok({ entries: [], total: 0 })),
    characterRankings: jest.fn(() => ok({ entries: [], total: 0 })),
    marketQuotes: jest.fn(() => ok({ merchantId: 'mercador', name: 'Mercador', importTaxRate: 0, quotes: [] })),
    enterDungeon: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    leaveDungeon: jest.fn(() => ok({ jobId: 'j', completesAt: 1 })),
    hunts: jest.fn(() => ok({ biome: 'FOREST', creatures: [] })),
    ...overrides,
  };
}

function setup(api: GameApi) {
  let handlers: EventStreamHandlers | null = null;
  const stop = jest.fn();
  const openEvents = jest.fn((h: EventStreamHandlers) => {
    handlers = h;
    return stop;
  });
  const hook = renderHook(() => useGame({ api, openEvents }));
  return { ...hook, stop, openEvents, handlers: () => handlers! };
}

describe('useGame', () => {
  it('sem sessão (401) vai para a tela de entrada; login leva à escolha de personagem', async () => {
    const listCharacters = jest
      .fn()
      .mockImplementationOnce(() => fail(401, 'UNAUTHENTICATED'))
      .mockImplementation(() => ok({ characters: [] }));
    const api = fakeApi({ listCharacters });
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('signedOut'));
    await act(() => result.current.signIn('register', 'a@b.co', 'senha longa demais'));
    expect(api.register).toHaveBeenCalledWith('a@b.co', 'senha longa demais');
    expect(result.current.phase).toBe('choosing');
  });

  it('servidor fora do ar na abertura: tenta de novo sozinho até responder, sem prender a tela (DEC-138)', async () => {
    jest.useFakeTimers();
    try {
      let up = false;
      const api = fakeApi({ listCharacters: jest.fn(() => (up ? ok({ characters: [] }) : fail(500, 'HTTP_500'))) as GameApi['listCharacters'] });
      const { result } = setup(api);
      await act(() => jest.advanceTimersByTimeAsync(0));
      expect(result.current.phase).toBe('loading');
      expect(result.current.error).toBe('O servidor não respondeu. Tente de novo em instantes.');
      up = true;
      await act(() => jest.advanceTimersByTimeAsync(3_000));
      expect(result.current.phase).toBe('choosing');
      expect(result.current.error).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('erro de login vira mensagem amigável e não avança', async () => {
    const api = fakeApi({ listCharacters: jest.fn(() => fail(401, 'UNAUTHENTICATED')), login: jest.fn(() => fail(401, 'INVALID_CREDENTIALS')) });
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('signedOut'));
    await act(() => result.current.signIn('login', 'a@b.co', 'x'));
    expect(result.current.error).toBe('E-mail ou senha incorretos.');
    expect(result.current.phase).toBe('signedOut');
  });

  it('escolher personagem carrega catálogo, estado e viewport, e abre o fluxo de eventos', async () => {
    const api = fakeApi();
    const { result, openEvents, stop, unmount } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.select('c1'));
    expect(result.current.phase).toBe('playing');
    expect(result.current.character).toEqual(HERO);
    // raio de visão padrão: 18 hexes (spec 040: preenche telas largas edge-to-edge)
    expect(api.viewport).toHaveBeenCalledWith('c1', 18);
    expect(openEvents).toHaveBeenCalledTimes(1);
    unmount();
    expect(stop).toHaveBeenCalled();
  });

  it('eventos do personagem e reconexões reconsultam o servidor; de outro personagem, não', async () => {
    const api = fakeApi();
    const { result, handlers } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.select('c1'));
    const calls = () => (api.character as jest.Mock).mock.calls.length;
    const before = calls();
    await act(async () => handlers().onEvent({ eventId: 1, type: 'ACTION_COMPLETED', characterId: 'outro', jobId: 'j', occurredAt: 1, payload: {} }));
    expect(calls()).toBe(before);
    await act(async () => handlers().onEvent({ eventId: 2, type: 'ACTION_COMPLETED', characterId: 'c1', jobId: 'j', occurredAt: 1, payload: {} }));
    await waitFor(() => expect(calls()).toBe(before + 1));
    expect(result.current.lastEvent?.eventId).toBe(2);
    // o diário guarda só os eventos do personagem, sem repetir eventId (entrega at-least-once)
    await act(async () => handlers().onEvent({ eventId: 2, type: 'ACTION_COMPLETED', characterId: 'c1', jobId: 'j', occurredAt: 1, payload: {} }));
    expect(result.current.events.map((e) => e.eventId)).toEqual([2]);
    await act(async () => handlers().onConnected());
    await waitFor(() => expect(result.current.connected).toBe(true));
    act(() => handlers().onDisconnected());
    expect(result.current.connected).toBe(false);
  });

  it('releituras fora de ordem: a resposta antiga que chega por último não sobrescreve a nova (barra de ação presa)', async () => {
    const busy = { ...HERO, activeJob: { jobId: 'j1', type: 'GATHER', completesAt: 5 } } as unknown as CharacterState;
    let release: ((v: unknown) => void) | null = null;
    const character = jest
      .fn()
      .mockImplementationOnce(() => ok(HERO))
      // 1ª releitura (antiga, ainda com a ação ativa): só responde depois
      .mockImplementationOnce(() => new Promise((res) => { release = () => res({ ok: true, data: busy }); }))
      // 2ª releitura (nova, a ação já acabou): responde na hora
      .mockImplementation(() => ok(HERO));
    const api = fakeApi({ character });
    const { result, handlers } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.select('c1'));
    await act(async () => handlers().onEvent({ eventId: 1, type: 'ACTION_STARTED', characterId: 'c1', jobId: 'j1', occurredAt: 1, payload: {} }));
    await act(async () => handlers().onEvent({ eventId: 2, type: 'ACTION_COMPLETED', characterId: 'c1', jobId: 'j1', occurredAt: 2, payload: {} }));
    await waitFor(() => expect(release).not.toBeNull());
    await act(async () => { release!(undefined); await Promise.resolve(); });
    expect(result.current.character?.activeJob).toBeNull();
  });

  it('comandos: coletar no hexágono atual, mover, travar skill; erro do servidor vira mensagem', async () => {
    const api = fakeApi({ move: jest.fn(() => fail(422, 'NOT_ADJACENT')) });
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.select('c1'));
    await act(() => result.current.gather('wood'));
    expect(api.gather).toHaveBeenCalledWith('c1', 'wood', { q: 0, r: 0 });
    // alcance de 1 m (spec 008 FR-012): a árvore do lado
    await act(() => result.current.gather('wood', { q: 1, r: 0 }));
    expect(api.gather).toHaveBeenLastCalledWith('c1', 'wood', { q: 1, r: 0 });
    // spec 011: construir no hexágono escolhido
    await act(() => result.current.build('wooden-wall', { q: 1, r: 0 }));
    expect(api.build).toHaveBeenLastCalledWith('c1', 'wooden-wall', { q: 1, r: 0 });
    await act(() => result.current.craft('stone-axe'));
    expect(api.craft).toHaveBeenCalledWith('c1', 'stone-axe');
    // spec 012: o mapa agregado é lido sob demanda
    expect(await result.current.loadMap('region')).toEqual({ scale: 'region', radius: 5, level: 0, cells: [] });
    expect(api.lodMap).toHaveBeenCalledWith('c1', 'region');
    await act(() => result.current.toggleLock('woodcutting', true));
    expect(api.setSkillLock).toHaveBeenCalledWith('c1', 'woodcutting', true);
    await act(() => result.current.hunt('wild-boar'));
    expect(api.hunt).toHaveBeenCalledWith('c1', 'wild-boar');
    await act(() => result.current.move({ q: 5, r: 0 }));
    expect(result.current.error).toBe('Só é possível mover para um hexágono vizinho.');
    act(() => result.current.dismissError());
    expect(result.current.error).toBeNull();
  });

  it('criar personagem já entra no jogo; sessão expirada no meio volta para a entrada', async () => {
    const api = fakeApi();
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.createCharacter('Bia'));
    expect(api.character).toHaveBeenCalledWith('c2');
    expect(result.current.phase).toBe('playing');

    (api.gather as jest.Mock).mockImplementationOnce(() => fail(401, 'UNAUTHENTICATED'));
    await act(() => result.current.gather('wood'));
    expect(result.current.phase).toBe('signedOut');
    await act(() => result.current.gather('wood'));
    expect(api.gather).toHaveBeenCalledTimes(1);
  });

  it('LGPD: excluir a conta volta à entrada; senha errada não sai; outro erro vira mensagem', async () => {
    const deleteAccount = jest
      .fn()
      .mockImplementationOnce(() => fail(403, 'INVALID_CREDENTIALS'))
      .mockImplementationOnce(() => fail(0, 'NETWORK_ERROR'))
      .mockImplementation(() => ok(undefined));
    const api = fakeApi({ deleteAccount });
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.select('c1'));
    await act(() => result.current.deleteAccount('errada'));
    expect(result.current.error).toBe('Senha incorreta: a conta não foi excluída.');
    expect(result.current.phase).toBe('playing');
    await act(() => result.current.deleteAccount('certa'));
    expect(result.current.error).toBe('Sem conexão com o servidor.');
    expect(result.current.phase).toBe('playing');
    await act(() => result.current.deleteAccount('certa'));
    expect(deleteAccount).toHaveBeenLastCalledWith('certa');
    expect(result.current.phase).toBe('signedOut');
    expect(result.current.character).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('sair encerra a sessão; erro ao listar personagens vira mensagem', async () => {
    const api = fakeApi();
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.signOut());
    expect(api.logout).toHaveBeenCalled();
    expect(result.current.phase).toBe('signedOut');

    const broken = setup(fakeApi({ listCharacters: jest.fn(() => fail(0, 'NETWORK_ERROR')) }));
    await waitFor(() => expect(broken.result.current.error).toBe('Sem conexão com o servidor.'));
    expect(broken.result.current.phase).toBe('loading');
  });

  it('registro recusado não tenta login; catálogo é carregado uma vez só', async () => {
    const api = fakeApi({ register: jest.fn(() => fail(409, 'EMAIL_TAKEN')) });
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.signIn('register', 'a@b.co', 'x'));
    expect(api.login).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Este e-mail já está em uso.');
    await act(() => result.current.select('c1'));
    await act(() => result.current.select('c1'));
    expect(api.catalog).toHaveBeenCalledTimes(1);
  });

  it('falhas parciais: viewport/catálogo/estado indisponíveis viram mensagem sem travar a tela', async () => {
    const api = fakeApi({
      catalog: jest.fn(() => fail(503, 'HTTP_503')),
      viewport: jest.fn(() => fail(0, 'NETWORK_ERROR')),
      character: jest.fn(() => fail(500, 'INTERNAL_ERROR')),
    });
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.select('c1'));
    expect(result.current.phase).toBe('playing');
    expect(result.current.catalog).toBeNull();
    expect(result.current.character).toBeNull();
    expect(result.current.error).toBe('Sem conexão com o servidor.');
    // Sem estado carregado, a coleta mira a origem; o servidor é quem valida a localização.
    await act(() => result.current.gather('wood'));
    expect(api.gather).toHaveBeenCalledWith('c1', 'wood', { q: 0, r: 0 });
    // alcance de 1 m (spec 008 FR-012): a árvore do lado
    await act(() => result.current.gather('wood', { q: 1, r: 0 }));
    expect(api.gather).toHaveBeenLastCalledWith('c1', 'wood', { q: 1, r: 0 });
  });

  it('comandos e reconsultas sem personagem escolhido não chamam o servidor', async () => {
    const api = fakeApi();
    const { result, handlers } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.move({ q: 1, r: 0 }));
    expect(api.move).not.toHaveBeenCalled();
    await act(() => result.current.select('c1'));
    await act(() => result.current.signOut());
    const before = (api.character as jest.Mock).mock.calls.length;
    expect(result.current.phase).toBe('signedOut');
    // Um evento tardio do socket já encerrado não reconsulta nada.
    await act(async () => handlers().onConnected());
    expect((api.character as jest.Mock).mock.calls.length).toBe(before);
  });

  it('nome repetido na criação vira mensagem e não entra no jogo', async () => {
    const api = fakeApi({ createCharacter: jest.fn(() => fail(409, 'NAME_TAKEN')) });
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.createCharacter('Ana'));
    expect(result.current.error).toBe('Este nome já está em uso.');
    expect(result.current.phase).toBe('choosing');
  });

  it('caça (spec 006 FR-013): as opções do hexágono vêm junto com o mundo; servidor sem caça não vira erro', async () => {
    const options = { biome: 'FOREST', creatures: [{ creatureId: 'wild-boar', name: 'Javali', risk: 'LOW' as const, durationMs: 20_000, available: true, reason: null }] };
    const api = fakeApi({ hunts: jest.fn(() => ok(options)) });
    const { result } = setup(api);
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.select('c1'));
    expect(api.hunts).toHaveBeenCalledWith('c1');
    expect(result.current.hunts).toEqual(options);

    const old = fakeApi({ hunts: jest.fn(() => fail(404, 'HTTP_404')) });
    const second = setup(old);
    await waitFor(() => expect(second.result.current.phase).toBe('choosing'));
    await act(() => second.result.current.select('c1'));
    expect(second.result.current.hunts).toBeNull();
    expect(second.result.current.error).toBeNull();
  });

  it('ferido demais para caçar: lê de novo sozinho quando a vida volta ao mínimo (achado do T-701)', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    try {
      const hunts = jest
        .fn()
        .mockImplementationOnce(() => ok({ biome: 'FOREST', creatures: [], healthReadyAt: 1_005_000 }))
        .mockImplementation(() => ok({ biome: 'FOREST', creatures: [], healthReadyAt: null }));
      const api = fakeApi({ hunts });
      const { result } = setup(api);
      await waitFor(() => expect(result.current.phase).toBe('choosing'));
      await act(() => result.current.select('c1'));
      const before = hunts.mock.calls.length;
      await act(async () => {
        jest.advanceTimersByTime(4_000);
      });
      expect(hunts).toHaveBeenCalledTimes(before);
      await act(async () => {
        jest.advanceTimersByTime(2_000);
      });
      expect(hunts).toHaveBeenCalledTimes(before + 1);
      // pronto: nada mais agendado
      await act(async () => {
        jest.advanceTimersByTime(60_000);
      });
      expect(hunts).toHaveBeenCalledTimes(before + 1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('prazo de meses à vista (cascalho, barco): o agendamento nunca passa do que o navegador aceita', async () => {
    const timers = jest.spyOn(window, 'setTimeout');
    const viewport = jest.fn(() => ok({ ...STUMPS_VIEW, tiles: [{ ...STUMP, regrowsAt: Date.now() + 180 * 86_400_000 }] }));
    const { result } = setup(fakeApi({ viewport }));
    await waitFor(() => expect(result.current.phase).toBe('choosing'));
    await act(() => result.current.select('c1'));
    const delays = timers.mock.calls.map(([, ms]) => ms ?? 0);
    expect(Math.max(...delays)).toBe(3_600_000);
    timers.mockRestore();
  });

  it('renascimento à vista (spec 010): lê o viewport de novo quando vence, com a folga do processo do servidor', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    try {
      const viewport = jest.fn().mockImplementationOnce(() => ok(STUMPS_VIEW)).mockImplementation(() => ok(TREE_VIEW));
      const { result } = setup(fakeApi({ viewport }));
      await waitFor(() => expect(result.current.phase).toBe('choosing'));
      await act(() => result.current.select('c1'));
      const before = viewport.mock.calls.length;
      // vence em 20 s; o processo roda a cada 10 s: a leitura vem até 30 s depois, não antes da hora
      await act(async () => {
        jest.advanceTimersByTime(20_000);
      });
      expect(viewport).toHaveBeenCalledTimes(before);
      await act(async () => {
        jest.advanceTimersByTime(11_000);
      });
      expect(viewport).toHaveBeenCalledTimes(before + 1);
      expect(result.current.viewport?.tiles[0]?.object).toBe('TREE');
      await act(async () => {
        jest.advanceTimersByTime(120_000);
      });
      expect(viewport).toHaveBeenCalledTimes(before + 1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('portal que anda (spec 014 FR-007): lê o viewport de novo na hora em que ele muda de hexágono', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    try {
      const portals = [{ id: 'P0.0', kind: 'HIDEOUT', coord: { q: 1, r: 0 }, movesAt: 1_005_000 }];
      const viewport = jest.fn().mockImplementationOnce(() => ok({ ...TREE_VIEW, portals })).mockImplementation(() => ok(TREE_VIEW));
      const explore = jest.fn(() => ok({ jobId: 'j', completesAt: 1 }));
      const { result } = setup(fakeApi({ viewport, explore }));
      await waitFor(() => expect(result.current.phase).toBe('choosing'));
      await act(() => result.current.select('c1'));
      const before = viewport.mock.calls.length;
      await act(async () => {
        jest.advanceTimersByTime(4_000);
      });
      expect(viewport).toHaveBeenCalledTimes(before);
      await act(async () => {
        jest.advanceTimersByTime(1_500);
      });
      expect(viewport).toHaveBeenCalledTimes(before + 1);
      await act(() => result.current.explore('P0.0'));
      expect(explore).toHaveBeenCalledWith('c1', 'P0.0');
    } finally {
      jest.useRealTimers();
    }
  });

  it('hora de prontidão já passada (relógios diferentes): espera ao menos 1 s, sem laço apertado', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    try {
      const hunts = jest.fn(() => ok({ biome: 'FOREST', creatures: [], healthReadyAt: 999_000 }));
      const api = fakeApi({ hunts });
      const { result } = setup(api);
      await waitFor(() => expect(result.current.phase).toBe('choosing'));
      await act(() => result.current.select('c1'));
      const before = hunts.mock.calls.length;
      await act(async () => {
        jest.advanceTimersByTime(900);
      });
      expect(hunts).toHaveBeenCalledTimes(before);
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      expect(hunts).toHaveBeenCalledTimes(before + 1);
      // a mesma hora de novo: reagenda, em vez de parar de ler
      await act(async () => {
        jest.advanceTimersByTime(1_300);
      });
      expect(hunts).toHaveBeenCalledTimes(before + 2);
    } finally {
      jest.useRealTimers();
    }
  });
});
