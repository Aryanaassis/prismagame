import { noteServerTime, resetServerClock, serverNow } from '../server-clock';
import { syncMotion, idleMotion } from '../walk-motion';

describe('hora do servidor no cliente (estudo 38)', () => {
  afterEach(() => resetServerClock());

  it('relógio do computador atrasado ou adiantado: a diferença é o maior limite inferior recebido', () => {
    const local = Date.now();
    noteServerTime(local + 5_000, local);
    noteServerTime(local + 4_200, local);
    expect(serverNow() - Date.now()).toBeGreaterThanOrEqual(4_990);
    resetServerClock();
    noteServerTime(local - 90_000, local);
    expect(Math.round((serverNow() - Date.now()) / 1000)).toBe(-90);
    noteServerTime(Number.NaN, local);
    expect(Math.round((serverNow() - Date.now()) / 1000)).toBe(-90);
  });

  it('o passo lento é desenhado no tempo dele, sem chegar antes', () => {
    const track = syncMotion(idleMotion({ x: 0, y: 0 }), { position: { x: 0, y: 0 }, stepTarget: { x: 30, y: 0 }, completesAt: 10_000, epochNow: 0, perfNow: 0 });
    expect(track.endMs).toBe(10_000);
  });
});
