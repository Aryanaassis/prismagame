/**
 * Gateway WebSocket de eventos (Manifesto Cap. II Art. 2: "Notificação Servidor → Cliente via WebSocket").
 * - Autentica a sessão no upgrade (cookie ou Bearer), antes de aceitar a conexão.
 * - Confere o Origin contra lista permitida: barra Cross-Site WebSocket Hijacking (OWASP).
 * - Servidor → cliente apenas; mensagens do cliente são ignoradas (comandos vão pela API HTTP).
 * - A conexão vive só enquanto a sessão vive: logout, eliminação da conta e expiração a encerram (RT03 S-10).
 * - Heartbeat ping/pong e keepalive TCP: conexão semiaberta não ocupa vaga nem prende a presença (RT03 S-11).
 * - Antes de consultar a sessão, o upgrade passa pelo limite de taxa por IP; há tetos de conexões por IP e global
 *   (RT04 S-18). Sessões e jogadores encerrados ficam numa lista de lápides consultada no aceite (RT04 S-19).
 */
import type { IncomingMessage, Server } from 'http';
import type { Duplex } from 'stream';
import { WebSocketServer, type WebSocket } from 'ws';
import type { SessionRecord } from '../../application/identity-ports';
import type { EventPublisher, OutboxEvent } from '../../application/ports';

export interface EventGatewayOptions {
  readonly path: string;
  readonly allowedOrigins: readonly string[];
  readonly authenticate: (token: string) => Promise<SessionRecord | null>;
  /** Chamado na 1ª conexão (true) e ao fechar a última (false) de cada jogador. Falha é registrada, não derruba. */
  readonly onPresence?: (playerId: string, isOnline: boolean) => Promise<void>;
  /**
   * Quanto esperar a reconexão antes de dar o jogador por ausente (spec 071 FR-005). Ausente, a ação em curso é cancelada:
   * sem folga, uma queda de um segundo na rede encerrava uma travessia de meia hora. Padrão: nenhuma.
   */
  readonly offlineGraceMs?: number;
  /**
   * Falhas, rotuladas pela origem: `presence` (gravar presença), `connection` (erro de protocolo do cliente, esperado
   * sob ataque: registrar como aviso), `upgrade` (exceção ao aceitar), `server` (o próprio WebSocketServer). RT03 S-13.
   */
  readonly onError?: (error: unknown, source: GatewayErrorSource) => void;
  /** Intervalo do heartbeat; quem não responder ao ping até o próximo é encerrado. Padrão 30 s. */
  readonly heartbeatMs?: number;
  /** Relógio para a expiração da sessão e das lápides (padrão Date.now). */
  readonly now?: () => number;
  /** Limite de taxa por IP, consultado ANTES da sessão (cada consulta custa uma ida ao banco). Ausente = sem limite. */
  readonly allowUpgrade?: (ip: string) => boolean;
  /** IP do cliente (padrão: endereço do socket). Atrás de proxy confiável, o runtime lê o X-Forwarded-For. */
  readonly clientIp?: (request: IncomingMessage) => string;
  /** Teto de conexões simultâneas por IP. Padrão 20. */
  readonly maxConnectionsPerIp?: number;
  /** Teto global de conexões do processo. Padrão 10.000. */
  readonly maxConnections?: number;
  /** Quanto tempo uma sessão ou jogador encerrado fica barrado no aceite. Padrão 10 min (a corrida dura milissegundos). */
  readonly tombstoneMs?: number;
  /** Teto de conexões simultâneas por jogador (anti-abuso: cada socket custa memória e fan-out). Padrão 5. */
  readonly maxConnectionsPerPlayer?: number;
}

export type GatewayErrorSource = 'presence' | 'connection' | 'upgrade' | 'server';

/** Código de fechamento enviado quando a sessão deixa de valer (faixa 4000–4999 é da aplicação). */
export const CLOSE_SESSION_ENDED = 4001;

export interface EventGateway {
  readonly publisher: EventPublisher;
  /** Encerra as conexões abertas com esta sessão (logout). */
  disconnectSession(sessionId: string): void;
  /** Encerra todas as conexões do jogador (eliminação da conta). */
  disconnectPlayer(playerId: string): void;
  connectionCount(): number;
  isConnected(playerId: string): boolean;
  close(): Promise<void>;
}

export function attachEventGateway(server: Server, options: EventGatewayOptions): EventGateway {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const byPlayer = new Map<string, Set<WebSocket>>();
  const sessionOf = new WeakMap<WebSocket, SessionRecord>();
  const alive = new WeakSet<WebSocket>();
  const now = options.now ?? Date.now;
  const byIp = new Map<string, number>();
  let total = 0;
  // Lápides: chave `s:<sessionId>` ou `p:<playerId>` → instante em que expira. Fecham a corrida em que a sessão foi
  // lida válida, o logout/eliminação terminou e só então o socket foi aceito (RT04 S-19).
  const tombstones = new Map<string, number>();
  const buried = (session: SessionRecord) => {
    const t = now();
    return (tombstones.get(`s:${session.sessionId}`) ?? 0) > t || (tombstones.get(`p:${session.playerId}`) ?? 0) > t;
  };
  const bury = (key: string) => tombstones.set(key, now() + (options.tombstoneMs ?? 10 * 60_000));
  const ipOf = options.clientIp ?? ((request: IncomingMessage) => request.socket.remoteAddress ?? '');
  const maxPerIp = options.maxConnectionsPerIp ?? 20;
  const maxTotal = options.maxConnections ?? 10_000;
  wss.on('error', (error) => options.onError?.(error, 'server'));

  const heartbeat = setInterval(() => {
    for (const sockets of byPlayer.values()) {
      for (const ws of sockets) {
        if ((sessionOf.get(ws)?.expiresAt ?? 0) <= now()) {
          ws.close(CLOSE_SESSION_ENDED, 'session ended');
          continue;
        }
        if (!alive.has(ws)) {
          ws.terminate();
          continue;
        }
        alive.delete(ws);
        ws.ping();
      }
    }
    const t = now();
    for (const [key, until] of tombstones) if (until <= t) tombstones.delete(key);
  }, options.heartbeatMs ?? 30_000);
  heartbeat.unref();

  const closeWhere = (predicate: (session: SessionRecord) => boolean) => {
    for (const sockets of byPlayer.values()) {
      for (const ws of sockets) {
        const session = sessionOf.get(ws);
        if (session && predicate(session)) ws.close(CLOSE_SESSION_ENDED, 'session ended');
      }
    }
  };

  const max = options.maxConnectionsPerPlayer ?? 5;
  const overCapacity = (ip: string) => total >= maxTotal || (byIp.get(ip) ?? 0) >= maxPerIp;
  server.on('upgrade', (request, socket, head) => {
    const ip = ipOf(request);
    // Antes de qualquer consulta: limite de taxa e tetos por IP e global (RT04 S-18).
    if ((options.allowUpgrade && !options.allowUpgrade(ip)) || overCapacity(ip)) return void reject(socket, 429);
    handleUpgrade({ request, socket, head, wss, options })
      .then((session) => {
        if (!session) return;
        // Conferido após a autenticação, imediatamente antes da aceitação.
        if (buried(session)) return void reject(socket, 401);
        if ((byPlayer.get(session.playerId)?.size ?? 0) >= max || overCapacity(ip)) return void reject(socket, 429);
        if ('setKeepAlive' in socket && typeof socket.setKeepAlive === 'function') socket.setKeepAlive(true, options.heartbeatMs ?? 30_000);
        wss.handleUpgrade(request, socket, head, (ws) => {
          sessionOf.set(ws, session);
          alive.add(ws);
          total++;
          byIp.set(ip, (byIp.get(ip) ?? 0) + 1);
          ws.on('pong', () => alive.add(ws));
          ws.on('close', () => {
            total--;
            const left = (byIp.get(ip) ?? 1) - 1;
            if (left > 0) byIp.set(ip, left);
            else byIp.delete(ip);
          });
          track(byPlayer, session.playerId, ws, options);
          // A revogação pode ter chegado durante o próprio handshake.
          if (buried(session)) ws.close(CLOSE_SESSION_ENDED, 'session ended');
        });
      })
      // Nenhuma exceção do upgrade pode virar rejeição não tratada: no Node 22 isso encerra o processo
      // (rito tático RT02, achado S-07).
      .catch((error: unknown) => {
        options.onError?.(error, 'upgrade');
        if (!socket.destroyed) reject(socket, 400);
      });
  });

  return {
    publisher: { publish: async (event) => deliver(byPlayer, event) },
    disconnectSession: (sessionId) => {
      bury(`s:${sessionId}`);
      closeWhere((s) => s.sessionId === sessionId);
    },
    disconnectPlayer: (playerId) => {
      bury(`p:${playerId}`);
      closeWhere((s) => s.playerId === playerId);
    },
    isConnected: (playerId) => byPlayer.has(playerId),
    connectionCount: () => [...byPlayer.values()].reduce((n, set) => n + set.size, 0),
    close: () =>
      new Promise((resolve) => {
        clearInterval(heartbeat);
        for (const ws of wss.clients) ws.terminate();
        wss.close(() => resolve());
      }),
  };
}

interface UpgradeContext {
  readonly request: IncomingMessage;
  readonly socket: Duplex;
  readonly head: Buffer;
  readonly wss: WebSocketServer;
  readonly options: EventGatewayOptions;
}

async function handleUpgrade({ request, socket, options }: UpgradeContext): Promise<SessionRecord | null> {
  // Comparação direta do caminho, sem `new URL`: um alvo malformado (ex.: `//[`) fazia o parser lançar (RT02 S-07).
  if ((request.url ?? '/').split('?')[0] !== options.path) return reject(socket, 404);
  if (!options.allowedOrigins.includes(request.headers.origin ?? '')) return reject(socket, 403);
  const session = await options.authenticate(tokenFrom(request));
  return session ?? reject(socket, 401);
}

const STATUS_TEXT: Record<number, string> = { 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 429: 'Too Many Requests' };

function reject(socket: Duplex, status: number): null {
  socket.write(`HTTP/1.1 ${status} ${STATUS_TEXT[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
  return null;
}

function tokenFrom(request: IncomingMessage): string {
  const auth = request.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim();
  const match = /(?:^|;\s*)prismma_session=([^;]*)/.exec(request.headers.cookie ?? '');
  return match?.[1] ?? '';
}

function track(byPlayer: Map<string, Set<WebSocket>>, playerId: string, ws: WebSocket, options: EventGatewayOptions): void {
  const notify = (isOnline: boolean) => {
    options.onPresence?.(playerId, isOnline).catch((error: unknown) => options.onError?.(error, 'presence'));
  };
  const sockets = byPlayer.get(playerId) ?? new Set<WebSocket>();
  if (sockets.size === 0) notify(true);
  sockets.add(ws);
  byPlayer.set(playerId, sockets);
  // Erro de protocolo do cliente (quadro acima do maxPayload, UTF-8 inválido…) sem ouvinte vira exceção não tratada
  // e derruba o processo inteiro (rito tático RT01, achado S-01). Encerra só esta conexão e registra.
  ws.on('error', (error) => {
    options.onError?.(error, 'connection');
    ws.terminate();
  });
  ws.on('close', () => {
    sockets.delete(ws);
    if (sockets.size > 0) return;
    byPlayer.delete(playerId);
    if (!options.offlineGraceMs) return notify(false);
    setTimeout(() => { if (!byPlayer.has(playerId)) notify(false); }, options.offlineGraceMs).unref();
  });
}

function deliver(byPlayer: Map<string, Set<WebSocket>>, event: OutboxEvent): void {
  const { playerId, ...message } = event;
  const payload = JSON.stringify(message);
  for (const ws of byPlayer.get(playerId) ?? []) ws.send(payload);
}
