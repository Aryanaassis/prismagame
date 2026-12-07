import { startPeriodic } from '../../src/main/periodic';
import { eventually } from '../support/eventually';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('startPeriodic', () => {
  it('nunca sobrepõe execuções e continua após erro', async () => {
    let active = 0;
    let maxActive = 0;
    let calls = 0;
    const errors: unknown[] = [];
    const stop = startPeriodic(
      async () => {
        calls++;
        active++;
        maxActive = Math.max(maxActive, active);
        await wait(15);
        active--;
        if (calls === 1) throw new Error('falha transitória');
      },
      5,
      (e) => errors.push(e),
    );
    await eventually(() => calls > 2 && errors.length === 1);
    await stop();
    const callsAtStop = calls;
    await wait(40);
    expect(maxActive).toBe(1);
    expect(errors).toHaveLength(1);
    expect(calls).toBeGreaterThan(2);
    expect(calls).toBe(callsAtStop);
  });
});
