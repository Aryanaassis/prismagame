/**
 * Gateway WebSocket de eventos (Manifesto Cap. II Art. 2: "Notificação Servidor → Cliente via WebSocket").
 * - Autentica a sessão no upgrade (cookie ou Bearer), antes de aceitar a conexão.
 * - Confere o Origin contra lista permitida: barra Cross-Site WebSocket Hijacking (OWASP).
 * - Servidor → cliente apenas; mensagens do cliente são ignoradas (comandos vão pela API HTTP).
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
  readonly onError?: (error: unknown) => void;
  /** Teto de conexões simultâneas por jogador (anti-abuso: cada socket custa memória e fan-out). Padrão 5. */
  readonly maxConnectionsPerPlayer?: number;
}

export interface EventGateway {
  readonly publisher: EventPublisher;
  connectionCount(): number;
  isConnected(playerId: string): boolean;
  close(): Promise<void>;
}

export function attachEventGateway(server: Server, options: EventGatewayOptions): EventGateway {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const byPlayer = new Map<string, Set<WebSocket>>();

  const max = options.maxConnectionsPerPlayer ?? 5;
  server.on('upgrade', (request, socket, head) => {
    void handleUpgrade({ request, socket, head, wss, options }).then((session) => {
      if (!session) return;
      // Conferido após a autenticação, imediatamente antes da aceitação.
      if ((byPlayer.get(session.playerId)?.size ?? 0) >= max) return void reject(socket, 429);
      wss.handleUpgrade(request, socket, head, (ws) => track(byPlayer, session.playerId, ws, options));
    });
  });

  return {
    publisher: { publish: async (event) => deliver(byPlayer, event) },
    isConnected: (playerId) => byPlayer.has(playerId),
    connectionCount: () => [...byPlayer.values()].reduce((n, set) => n + set.size, 0),
    close: () =>
      new Promise((resolve) => {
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
  if (new URL(request.url ?? '/', 'http://localhost').pathname !== options.path) return reject(socket, 404);
  if (!options.allowedOrigins.includes(request.headers.origin ?? '')) return reject(socket, 403);
  const session = await options.authenticate(tokenFrom(request));
  return session ?? reject(socket, 401);
}

const STATUS_TEXT: Record<number, string> = { 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 429: 'Too Many Requests' };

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
    options.onPresence?.(playerId, isOnline).catch((error: unknown) => options.onError?.(error));
  };
  const sockets = byPlayer.get(playerId) ?? new Set<WebSocket>();
  if (sockets.size === 0) notify(true);
  sockets.add(ws);
  byPlayer.set(playerId, sockets);
  ws.on('close', () => {
    sockets.delete(ws);
    if (sockets.size > 0) return;
    byPlayer.delete(playerId);
    notify(false);
  });
}

function deliver(byPlayer: Map<string, Set<WebSocket>>, event: OutboxEvent): void {
  const { playerId, ...message } = event;
  const payload = JSON.stringify(message);
  for (const ws of byPlayer.get(playerId) ?? []) ws.send(payload);
}
