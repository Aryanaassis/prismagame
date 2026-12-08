import { connectEventStream, createDeduper, parseEvent, reconnectDelay, RECONNECT_MAX_MS, type SocketLike } from '../events';

class FakeSocket implements SocketLike {
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event?: { code?: number }) => void) | null = null;
  closed = false;
  close() {
    this.closed = true;
  }
}

const evt = (eventId: number, type = 'ACTION_COMPLETED') => JSON.stringify({ eventId, type, characterId: 'c', jobId: 'j', occurredAt: 1, payload: {} });

describe('reconnectDelay', () => {
  it('cresce exponencialmente com jitter e respeita o teto', () => {
    expect(reconnectDelay(0, () => 0)).toBe(250);
    expect(reconnectDelay(0, () => 1)).toBe(500);
    expect(reconnectDelay(3, () => 1)).toBe(4000);
    expect(reconnectDelay(50, () => 1)).toBe(RECONNECT_MAX_MS);
    expect(reconnectDelay(-1, () => 1)).toBe(500);
    const d = reconnectDelay(1);
    expect(d).toBeGreaterThanOrEqual(500);
    expect(d).toBeLessThanOrEqual(1000);
  });
});

describe('createDeduper', () => {
  it('descarta repetidos e esquece os mais antigos além da capacidade', () => {
    const isNew = createDeduper(2);
    expect([isNew(1), isNew(1), isNew(2), isNew(3), isNew(1)]).toEqual([true, false, true, true, true]);
  });
});

describe('parseEvent', () => {
  it('aceita só eventos bem formados', () => {
    expect(parseEvent(evt(1))).toMatchObject({ eventId: 1, type: 'ACTION_COMPLETED' });
    expect(parseEvent(evt(1, 'HACK'))).toBeNull();
    expect(parseEvent('{nao json')).toBeNull();
    expect(parseEvent(42)).toBeNull();
    expect(parseEvent(JSON.stringify({ eventId: '1', type: 'ACTION_STARTED', characterId: 'c', jobId: 'j' }))).toBeNull();
  });
});

describe('connectEventStream', () => {
  function setup() {
    const sockets: FakeSocket[] = [];
    const timers: Array<{ fn: () => void; ms: number }> = [];
    const log: string[] = [];
    const stop = connectEventStream(
      {
        url: 'ws://x/v1/events',
        createSocket: () => {
          const s = new FakeSocket();
          sockets.push(s);
          return s;
        },
        schedule: (fn, ms) => timers.push({ fn, ms }),
        cancel: () => log.push('cancel'),
        random: () => 1,
      },
      {
        onEvent: (e) => log.push(`event ${e.eventId}`),
        onConnected: () => log.push('connected'),
        onDisconnected: () => log.push('disconnected'),
        onSessionEnded: () => log.push('session ended'),
      },
    );
    return { sockets, timers, log, stop };
  }

  it('sessão encerrada pelo servidor (4001): avisa e não reconecta', () => {
    const { sockets, timers, log } = setup();
    sockets[0]!.onclose?.({ code: 4001 });
    expect(log).toEqual(['disconnected', 'session ended']);
    expect(timers).toEqual([]);
  });

  it('queda comum (1006) segue reconectando', () => {
    const { sockets, timers, log } = setup();
    sockets[0]!.onclose?.({ code: 1006 });
    expect(timers).toHaveLength(1);
    expect(log).not.toContain('session ended');
  });

  it('entrega eventos uma vez só, mesmo reenviados', () => {
    const { sockets, log } = setup();
    sockets[0]!.onopen?.();
    sockets[0]!.onmessage?.({ data: evt(1) });
    sockets[0]!.onmessage?.({ data: evt(1) });
    sockets[0]!.onmessage?.({ data: 'lixo' });
    sockets[0]!.onmessage?.({ data: evt(2) });
    expect(log).toEqual(['connected', 'event 1', 'event 2']);
  });

  it('reconecta com backoff crescente e zera o backoff ao conectar', () => {
    const { sockets, timers, log } = setup();
    sockets[0]!.onclose?.();
    expect(timers.map((t) => t.ms)).toEqual([500]);
    timers[0]!.fn();
    sockets[1]!.onclose?.();
    expect(timers.map((t) => t.ms)).toEqual([500, 1000]);
    timers[1]!.fn();
    sockets[2]!.onopen?.();
    sockets[2]!.onclose?.();
    expect(timers.at(-1)?.ms).toBe(500);
    expect(log.filter((l) => l === 'disconnected')).toHaveLength(3);
  });

  it('stop fecha o socket e não reconecta mais', () => {
    const { sockets, timers, log, stop } = setup();
    stop();
    expect(sockets[0]!.closed).toBe(true);
    sockets[0]!.onclose?.();
    expect(timers).toEqual([]);
    expect(log).toContain('cancel');
  });

  it('usa setTimeout/clearTimeout por padrão', () => {
    jest.useFakeTimers();
    const sockets: FakeSocket[] = [];
    const stop = connectEventStream(
      { url: 'ws://x', createSocket: () => (sockets.push(new FakeSocket()), sockets.at(-1)!), random: () => 1 },
      { onEvent: () => undefined, onConnected: () => undefined, onDisconnected: () => undefined },
    );
    sockets[0]!.onclose?.();
    jest.advanceTimersByTime(500);
    expect(sockets).toHaveLength(2);
    stop();
    jest.useRealTimers();
  });
});
