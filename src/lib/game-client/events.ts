/**
 * Fluxo de eventos do servidor (WebSocket). Entrega é at-least-once: deduplicar por `eventId`.
 * Reconexão com backoff exponencial e jitter; ao reconectar, a tela deve reconsultar o estado.
 */
import { noteServerTime } from './server-clock';
import type { GameEvent } from './protocol';

export const RECONNECT_BASE_MS = 500;
export const RECONNECT_MAX_MS = 15_000;
/** Fechamento pelo servidor porque a sessão acabou (logout, conta eliminada, expiração): não adianta reconectar. */
export const CLOSE_SESSION_ENDED = 4001;

/** Atraso da tentativa `attempt` (0, 1, 2…): exponencial limitado, com jitter "full" em [50%, 100%]. */
export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  const ceiling = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** Math.max(0, attempt));
  return Math.round(ceiling * (0.5 + random() * 0.5));
}

/** Memória limitada de ids já vistos (eventos chegam em ordem crescente por servidor). */
export function createDeduper(capacity = 1000): (eventId: number) => boolean {
  const seen = new Set<number>();
  const order: number[] = [];
  return (eventId) => {
    if (seen.has(eventId)) return false;
    seen.add(eventId);
    order.push(eventId);
    if (order.length > capacity) seen.delete(order.shift() as number);
    return true;
  };
}

const VALID_TYPES = new Set(['ACTION_STARTED', 'ACTION_PROGRESS', 'ACTION_COMPLETED', 'ACTION_CANCELLED', 'CLAN_CHANGED', 'PVP_HIT', 'SOCIAL_CHANGED', 'QUEST_CHANGED', 'AUTO_STOPPED']);

export function parseEvent(raw: unknown): GameEvent | null {
  if (typeof raw !== 'string') return null;
  try {
    const e = JSON.parse(raw) as Partial<GameEvent>;
    const valid =
      typeof e.eventId === 'number' &&
      typeof e.type === 'string' &&
      VALID_TYPES.has(e.type) &&
      typeof e.characterId === 'string' &&
      typeof e.jobId === 'string';
    return valid ? (e as GameEvent) : null;
  } catch {
    return null;
  }
}

export interface SocketLike {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event?: { code?: number }) => void) | null;
  close(): void;
}

export interface EventStreamHandlers {
  onEvent(event: GameEvent): void;
  /** Conectou (ou reconectou): hora de reconsultar o estado autoritativo. */
  onConnected(): void;
  onDisconnected(): void;
  /** O servidor encerrou a conexão porque a sessão acabou; o fluxo não reconecta. */
  onSessionEnded?(): void;
}

export interface EventStreamOptions {
  readonly url: string;
  readonly createSocket: (url: string) => SocketLike;
  readonly schedule?: (fn: () => void, ms: number) => unknown;
  readonly cancel?: (handle: unknown) => void;
  readonly random?: () => number;
}

export function connectEventStream(options: EventStreamOptions, handlers: EventStreamHandlers): () => void {
  const schedule = options.schedule ?? ((fn, ms) => setTimeout(fn, ms));
  const cancel = options.cancel ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const isNew = createDeduper();
  let attempt = 0;
  let stopped = false;
  let socket: SocketLike | null = null;
  let timer: unknown = null;

  const open = () => {
    socket = options.createSocket(options.url);
    socket.onopen = () => {
      attempt = 0;
      handlers.onConnected();
    };
    socket.onmessage = ({ data }) => {
      const event = parseEvent(data);
      if (event && typeof event.occurredAt === 'number') noteServerTime(event.occurredAt);
      if (event && isNew(event.eventId)) handlers.onEvent(event);
    };
    socket.onclose = (event) => {
      handlers.onDisconnected();
      if (stopped) return;
      if (event?.code === CLOSE_SESSION_ENDED) {
        stopped = true;
        handlers.onSessionEnded?.();
        return;
      }
      timer = schedule(open, reconnectDelay(attempt++, options.random));
    };
  };

  open();
  return () => {
    stopped = true;
    cancel(timer);
    socket?.close();
  };
}
