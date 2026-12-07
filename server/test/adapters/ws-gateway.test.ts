import { createServer, type Server } from 'http';
import type { AddressInfo } from 'net';
import WebSocket from 'ws';
import { attachEventGateway } from '../../src/adapters/ws/event-gateway';
import type { SessionRecord } from '../../src/application/identity-ports';
import type { OutboxEvent } from '../../src/application/ports';
import { eventually } from '../support/eventually';

// Suíte de integração com sockets reais (servidor em loopback): sob carga paralela (suítes PGlite/WASM ocupando CPU),
// o 1º teste paga o carregamento a frio de Fastify/ajv/ws e passou de 5 s (medido em 2026-12-07). Orçamento explícito e finito.
jest.setTimeout(20_000);

const ORIGIN = 'https://jogo.prismma.test';
const SESSIONS: Record<string, SessionRecord> = {
  'token-ana': { sessionId: 's1', playerId: 'ana', role: 'player', expiresAt: Number.MAX_SAFE_INTEGER },
  'token-bob': { sessionId: 's2', playerId: 'bob', role: 'player', expiresAt: Number.MAX_SAFE_INTEGER },
};

const event = (playerId: string, eventId: number): OutboxEvent => ({
  eventId,
  playerId,
  type: 'ACTION_COMPLETED',
  characterId: 'c1',
  jobId: 'j1',
  occurredAt: 1,
  payload: { quantity: 2 },
});

let server: Server;
let presence: Array<[string, boolean]>;
let errors: unknown[];
let gateway: ReturnType<typeof attachEventGateway>;
let url: string;

beforeEach(async () => {
  server = createServer();
  presence = [];
  errors = [];
  gateway = attachEventGateway(server, {
    onPresence: async (playerId, isOnline) => {
      if (playerId === 'bob') throw new Error('banco fora');
      presence.push([playerId, isOnline]);
    },
    onError: (e) => errors.push(e),
    path: '/v1/events',
    allowedOrigins: [ORIGIN],
    authenticate: async (token) => SESSIONS[token] ?? null,
    maxConnectionsPerPlayer: 3,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/v1/events`;
});

afterEach(async () => {
  await gateway.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function connect(token: string | null, origin = ORIGIN): Promise<{ socket: WebSocket; messages: unknown[] }> {
  const headers: Record<string, string> = { origin };
  if (token) headers.cookie = `prismma_session=${token}`;
  const socket = new WebSocket(url, { headers });
  const messages: unknown[] = [];
  socket.on('message', (data) => messages.push(JSON.parse(String(data))));
  return new Promise((resolve, reject) => {
    socket.once('open', () => resolve({ socket, messages }));
    socket.once('unexpected-response', (_req, res) => reject(new Error(`HTTP ${res.statusCode}`)));
    socket.once('error', reject);
  });
}

const tick = () => new Promise((r) => setTimeout(r, 50));

describe('gateway WebSocket de eventos', () => {
  it('entrega o evento só às conexões do dono', async () => {
    const ana = await connect('token-ana');
    const bob = await connect('token-bob');
    await gateway.publisher.publish(event('ana', 7));
    await eventually(() => ana.messages.length === 1);
    await tick(); // janela para uma entrega indevida a bob aparecer
    expect(ana.messages).toEqual([{ eventId: 7, type: 'ACTION_COMPLETED', characterId: 'c1', jobId: 'j1', occurredAt: 1, payload: { quantity: 2 } }]);
    expect(bob.messages).toEqual([]);
    ana.socket.close();
    bob.socket.close();
  });

  it('entrega a todas as abas abertas do mesmo jogador', async () => {
    const tab1 = await connect('token-ana');
    const tab2 = await connect('token-ana');
    await gateway.publisher.publish(event('ana', 1));
    await eventually(() => tab1.messages.length + tab2.messages.length === 2);
    expect([tab1.messages.length, tab2.messages.length]).toEqual([1, 1]);
    tab1.socket.close();
    tab2.socket.close();
  });

  it('teto de conexões por jogador (429), sem afetar outros jogadores; vaga liberada ao fechar', async () => {
    const tabs = [await connect('token-ana'), await connect('token-ana'), await connect('token-ana')];
    await expect(connect('token-ana')).rejects.toThrow('HTTP 429');
    const bob = await connect('token-bob');
    tabs[0]!.socket.close();
    await eventually(() => gateway.connectionCount() === 3);
    const again = await connect('token-ana');
    expect(gateway.connectionCount()).toBe(4);
    for (const c of [...tabs.slice(1), bob, again]) c.socket.close();
  });

  it('recusa conexão sem sessão válida (401)', async () => {
    await expect(connect(null)).rejects.toThrow('HTTP 401');
    await expect(connect('forjado')).rejects.toThrow('HTTP 401');
  });

  it('aceita Bearer no lugar do cookie (clientes não-navegador)', async () => {
    const socket = new WebSocket(url, { headers: { origin: ORIGIN, authorization: 'Bearer token-bob' } });
    await new Promise((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });
    expect(gateway.connectionCount()).toBe(1);
    socket.close();
  });

  it('caminho desconhecido é 404', async () => {
    const socket = new WebSocket(url.replace('/v1/events', '/outro'), { headers: { origin: ORIGIN, cookie: 'prismma_session=token-ana' } });
    const status = await new Promise((resolve) => socket.once('unexpected-response', (_req, res) => resolve(res.statusCode)));
    expect(status).toBe(404);
  });

  it('recusa origem não permitida (403) — proteção contra CSWSH', async () => {
    await expect(connect('token-ana', 'https://site-malicioso.test')).rejects.toThrow('HTTP 403');
  });

  it('jogador sem conexão aberta: publicar não falha (o cliente reconsulta ao reconectar)', async () => {
    await expect(gateway.publisher.publish(event('ninguem', 1))).resolves.toBeUndefined();
  });

  it('presença: online na 1ª conexão, offline só quando fecha a última', async () => {
    const tab1 = await connect('token-ana');
    const tab2 = await connect('token-ana');
    expect(gateway.isConnected('ana')).toBe(true);
    tab1.socket.close();
    await eventually(() => gateway.connectionCount() === 1);
    expect(presence).toEqual([['ana', true]]);
    expect(gateway.isConnected('ana')).toBe(true);
    tab2.socket.close();
    await eventually(() => presence.length === 2);
    expect(presence).toEqual([['ana', true], ['ana', false]]);
  });

  it('falha ao gravar presença é reportada e não derruba a conexão', async () => {
    const bob = await connect('token-bob');
    await eventually(() => errors.length === 1);
    expect(bob.socket.readyState).toBe(WebSocket.OPEN);
    bob.socket.close();
  });

  it('conexão fechada deixa de receber', async () => {
    const ana = await connect('token-ana');
    ana.socket.close();
    await eventually(() => gateway.connectionCount() === 0);
  });
});
