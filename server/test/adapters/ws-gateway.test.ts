import { createServer, type Server } from 'http';
import { connect as connectTcp, type AddressInfo } from 'net';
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
  'token-ana2': { sessionId: 's3', playerId: 'ana', role: 'player', expiresAt: Number.MAX_SAFE_INTEGER },
  'token-curta': { sessionId: 's4', playerId: 'eva', role: 'player', expiresAt: 1_000 },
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
let sources: string[];
let now: number;
let gateway: ReturnType<typeof attachEventGateway>;
let url: string;

beforeEach(async () => {
  server = createServer();
  presence = [];
  errors = [];
  sources = [];
  now = 0;
  gateway = attachEventGateway(server, {
    heartbeatMs: 100,
    now: () => now,
    onPresence: async (playerId, isOnline) => {
      if (playerId === 'bob') throw new Error('banco fora');
      presence.push([playerId, isOnline]);
    },
    onError: (e, source) => {
      errors.push(e);
      sources.push(source);
    },
    path: '/v1/events',
    allowedOrigins: [ORIGIN],
    authenticate: async (token) => {
      if (token === 'token-boom') throw new Error('identidade fora');
      return SESSIONS[token] ?? null;
    },
    maxConnectionsPerPlayer: 3,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/v1/events`;
});

afterEach(async () => {
  await gateway.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function connect(token: string | null, origin = ORIGIN, autoPong = true): Promise<{ socket: WebSocket; messages: unknown[] }> {
  const headers: Record<string, string> = { origin };
  if (token) headers.cookie = `prismma_session=${token}`;
  const socket = new WebSocket(url, { headers, autoPong });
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

  it.each([
    ['quadro acima do maxPayload', 1009, (s: WebSocket) => s.send('x'.repeat(5000))],
    ['quadro de texto com UTF-8 inválido', 1007, (s: WebSocket) => s.send(Buffer.from([0xff]), { binary: false })],
  ])('rito RT01 S-01: %s fecha só aquela conexão; o processo e os outros jogadores seguem', async (_name, expectedCode, attack) => {
    const ana = await connect('token-ana');
    const mallory = await connect('token-bob');
    const closed = new Promise<number>((resolve) => mallory.socket.once('close', resolve));
    attack(mallory.socket);
    // O código diz por que a conexão caiu: o erro de protocolo (1007/1009), não outro motivo (ex.: 1006 do heartbeat).
    expect({ closeCode: await closed, errors: errors.map(String) }).toMatchObject({ closeCode: expectedCode });
    await eventually(() => errors.some((e) => e instanceof Error && 'code' in e && String(e.code).startsWith('WS_ERR_')));
    await gateway.publisher.publish(event('ana', 7));
    await eventually(() => ana.messages.length === 1);
    ana.socket.close();
  });

  it.each(['//[', 'http://['])('rito RT02 S-07: upgrade com URL malformada (%s) é recusado sem derrubar o processo', async (path) => {
    const { port } = server.address() as AddressInfo;
    const status = await new Promise<string>((resolve, reject) => {
      const socket = connectTcp(port, '127.0.0.1', () =>
        socket.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`),
      );
      socket.once('data', (data) => resolve(String(data).split('\r\n')[0] ?? ''));
      socket.once('error', reject);
    });
    expect(status).toMatch(/^HTTP\/1\.1 4\d\d /);
    const ana = await connect('token-ana');
    await gateway.publisher.publish(event('ana', 9));
    await eventually(() => ana.messages.length === 1);
    ana.socket.close();
  });

  it('rito RT02 S-07: exceção na autenticação do upgrade vira 400 e é registrada, sem derrubar o processo', async () => {
    await expect(connect('token-boom')).rejects.toThrow('HTTP 400');
    await eventually(() => errors.some((e) => e instanceof Error && e.message === 'identidade fora'));
    const ana = await connect('token-ana');
    ana.socket.close();
  });

  const closeCode = (s: WebSocket) => new Promise<number>((resolve) => s.once('close', (code) => resolve(code)));

  it('rito RT03 S-10: logout encerra só as conexões daquela sessão (código 4001)', async () => {
    const aba1 = await connect('token-ana');
    const aba2 = await connect('token-ana2');
    const code = closeCode(aba1.socket);
    gateway.disconnectSession('s1');
    expect(await code).toBe(4001);
    expect(aba2.socket.readyState).toBe(WebSocket.OPEN);
    aba2.socket.close();
  });

  it('rito RT03 S-10: eliminação da conta encerra todas as conexões do jogador', async () => {
    const aba1 = await connect('token-ana');
    const aba2 = await connect('token-ana2');
    const bob = await connect('token-bob');
    const codes = Promise.all([closeCode(aba1.socket), closeCode(aba2.socket)]);
    gateway.disconnectPlayer('ana');
    expect(await codes).toEqual([4001, 4001]);
    expect(bob.socket.readyState).toBe(WebSocket.OPEN);
    bob.socket.close();
  });

  it('rito RT03 S-10: sessão expirada encerra a conexão no heartbeat seguinte', async () => {
    const eva = await connect('token-curta');
    const code = closeCode(eva.socket);
    now = 2_000;
    expect(await code).toBe(4001);
  });

  it('rito RT03 S-11: quem não responde ao ping é encerrado e libera a vaga; quem responde fica', async () => {
    const mudo = await connect('token-ana', ORIGIN, false);
    const vivo = await connect('token-bob');
    await new Promise((resolve) => mudo.socket.once('close', resolve));
    await eventually(() => !gateway.isConnected('ana'));
    expect(vivo.socket.readyState).toBe(WebSocket.OPEN);
    vivo.socket.close();
  });

  it('rito RT03 S-13: erros rotulados pela origem (presença, conexão, upgrade)', async () => {
    const bob = await connect('token-bob');
    await eventually(() => sources.includes('presence'));
    bob.socket.send('x'.repeat(5000));
    await eventually(() => sources.includes('connection'));
    await expect(connect('token-boom')).rejects.toThrow('HTTP 400');
    await eventually(() => sources.includes('upgrade'));
  });

  it('conexão fechada deixa de receber', async () => {
    const ana = await connect('token-ana');
    ana.socket.close();
    await eventually(() => gateway.connectionCount() === 0);
  });
});

describe('rito RT04: limites do upgrade e lápides', () => {
  async function gatewayWith(extra: Partial<Parameters<typeof attachEventGateway>[1]>) {
    const srv = createServer();
    let calls = 0;
    const gw = attachEventGateway(srv, {
      path: '/v1/events',
      allowedOrigins: [ORIGIN],
      authenticate: async (token) => {
        calls++;
        return SESSIONS[token] ?? null;
      },
      ...extra,
    });
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const wsUrl = `ws://127.0.0.1:${(srv.address() as AddressInfo).port}/v1/events`;
    const open = (token: string) =>
      new Promise<WebSocket>((resolve, reject) => {
        const socket = new WebSocket(wsUrl, { headers: { origin: ORIGIN, cookie: `prismma_session=${token}` } });
        socket.once('open', () => resolve(socket));
        socket.once('unexpected-response', (_req, res) => reject(new Error(`HTTP ${res.statusCode}`)));
        socket.once('error', reject);
      });
    const stop = async () => {
      await gw.close();
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    };
    return { gw, open, stop, calls: () => calls };
  }

  it('S-18: o limite de taxa por IP barra o upgrade ANTES de consultar a sessão', async () => {
    let budget = 1;
    const t = await gatewayWith({ allowUpgrade: () => budget-- > 0 });
    const ana = await t.open('token-ana');
    await expect(t.open('token-bob')).rejects.toThrow('HTTP 429');
    expect(t.calls()).toBe(1);
    ana.close();
    await t.stop();
  });

  it('S-18: tetos de conexões por IP e global; vaga liberada ao fechar', async () => {
    const porIp = await gatewayWith({ maxConnectionsPerIp: 2, maxConnectionsPerPlayer: 10 });
    const a = await porIp.open('token-ana');
    const b = await porIp.open('token-bob');
    await expect(porIp.open('token-ana2')).rejects.toThrow('HTTP 429');
    a.close();
    await eventually(() => porIp.gw.connectionCount() === 1);
    const c = await porIp.open('token-ana2');
    b.close();
    c.close();
    await porIp.stop();

    const global = await gatewayWith({ maxConnections: 1 });
    const d = await global.open('token-ana');
    await expect(global.open('token-bob')).rejects.toThrow('HTTP 429');
    d.close();
    await global.stop();
  });

  it('S-19: sessão revogada enquanto o upgrade consultava a sessão não é aceita', async () => {
    let release: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => (release = resolve));
    const t = await gatewayWith({
      authenticate: async (token) => {
        await pending;
        return SESSIONS[token] ?? null;
      },
    });
    const attempt = t.open('token-ana');
    await tick();
    t.gw.disconnectSession('s1');
    release();
    await expect(attempt).rejects.toThrow('HTTP 401');
    expect(t.gw.connectionCount()).toBe(0);
    await t.stop();
  });

  it('S-19: jogador eliminado fica barrado; a lápide vence', async () => {
    let clock = 0;
    const t = await gatewayWith({ now: () => clock, tombstoneMs: 1_000 });
    t.gw.disconnectPlayer('ana');
    await expect(t.open('token-ana')).rejects.toThrow('HTTP 401');
    const bob = await t.open('token-bob');
    clock = 1_000;
    const ana = await t.open('token-ana');
    ana.close();
    bob.close();
    await t.stop();
  });

  it('folga para reconectar (spec 071 FR-005): a queda curta não tira o jogador do jogo; a longa, sim', async () => {
    const seen: boolean[] = [];
    const other = createServer();
    const patient = attachEventGateway(other, { path: '/v1/events', allowedOrigins: [ORIGIN], authenticate: async (token) => SESSIONS[token] ?? null, offlineGraceMs: 150, onPresence: async (_id, isOnline) => { seen.push(isOnline); } });
    await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
    const token = Object.keys(SESSIONS)[0]!;
    const open = () => new Promise<WebSocket>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${(other.address() as AddressInfo).port}/v1/events`, { headers: { origin: ORIGIN, cookie: `prismma_session=${token}` } });
      ws.once('open', () => resolve(ws)).once('error', reject);
    });
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const closed = (ws: WebSocket) => new Promise((resolve) => { ws.once('close', resolve); ws.close(); });
    await closed(await open());
    const back = await open();
    await wait(300);
    expect(seen).not.toContain(false);
    await closed(back);
    await wait(300);
    expect(seen.at(-1)).toBe(false);
    await patient.close();
    await new Promise<void>((resolve) => other.close(() => resolve()));
  });
});
