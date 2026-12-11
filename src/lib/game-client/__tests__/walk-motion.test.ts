import { followCamera, idleMotion, sampleMotion, syncMotion } from '../walk-motion';

describe('walk-motion (spec 041)', () => {
  it('interpola linearmente durante passos de caminhada sem frear no meio', () => {
    const t0 = idleMotion({ x: 0, y: 0 });
    const t1 = syncMotion(t0, {
      position: { x: 0, y: 0 },
      stepTarget: { x: 100, y: 0 },
      completesAt: 2_000,
      epochNow: 1_000,
      perfNow: 500,
    });
    expect(t1.continuous).toBe(true);
    const half = sampleMotion(t1, 1_000);
    expect(half.moving).toBe(true);
    expect(half.point.x).toBeCloseTo(50, 1);

    // Passo seguinte emenda a partir da posição atual sem salto
    const t2 = syncMotion(t1, {
      position: { x: 100, y: 0 },
      stepTarget: { x: 200, y: 0 },
      completesAt: 3_000,
      epochNow: 2_000,
      perfNow: 1_200,
    });
    expect(t2.from.x).toBeCloseTo(70, 1);
    expect(t2.to.x).toBe(200);
  });

  it('finaliza suavemente na chegada e aplica follow exponencial na câmera', () => {
    const walking = syncMotion(idleMotion({ x: 0, y: 0 }), {
      position: { x: 0, y: 0 },
      stepTarget: { x: 100, y: 0 },
      completesAt: 2_000,
      epochNow: 1_000,
      perfNow: 0,
    });
    const arrived = syncMotion(walking, {
      position: { x: 100, y: 0 },
      stepTarget: null,
      completesAt: null,
      epochNow: 1_800,
      perfNow: 800,
    });
    expect(arrived.continuous).toBe(false);
    expect(sampleMotion(arrived, 1_100)).toEqual({ point: { x: 100, y: 0 }, moving: false });

    const cam = { x: 0, y: 0, k: 1 };
    const next = followCamera(cam, { x: 100, y: 0 }, { width: 600, height: 600 }, 16);
    expect(next.x).toBeGreaterThan(0);
    expect(next.x).toBeLessThan(200);
  });
});
