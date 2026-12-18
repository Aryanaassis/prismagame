/** Spec 083: as regras puras das sanções e a medição do painel. */
import { createRequestStats } from '../../src/adapters/http/moderation-gate';
import { confirms, isHeld, isJailed, isMuted, validMinutes, validReason } from '../../src/domain/moderation';

describe('sanções (spec 083)', () => {
  it('vigência, prazo, motivo e a confirmação pelo nome', () => {
    expect([isMuted({ mutedUntil: 10 }, 5), isMuted({ mutedUntil: 10 }, 10), isMuted(undefined, 0)]).toEqual([true, false, false]);
    expect([isHeld({ frozenUntil: 10 }, 5), isHeld({ jailedUntil: 10 }, 5), isHeld({ mutedUntil: 10 }, 5), isJailed({ jailedUntil: 10 }, 11)]).toEqual([true, true, false, false]);
    expect([validMinutes(0), validMinutes(1), validMinutes(43_200), validMinutes(43_201), validMinutes(1.5)]).toEqual([false, true, true, false, false]);
    expect([validReason('ok'), validReason('ofensa'), validReason('x'.repeat(201))]).toEqual([false, true, false]);
    expect([confirms(' Bia ', 'bia'), confirms('Bi', 'Bia')]).toEqual([true, false]);
  });

  it('a medição: latência dos últimos 5 min e o IP que insiste em recusas', () => {
    let t = 1_000_000;
    const s = createRequestStats(() => t);
    for (let i = 0; i < 31; i++) s.record('9.9.9.9', 400, 2);
    s.record('1.1.1.1', 200, 10);
    const now = s.stats(3);
    expect(now).toMatchObject({ connections: 3, latency: { requests: 32 }, noisyIps: [{ ip: '9.9.9.9', failures: 31 }] });
    t += 11 * 60_000;
    s.record('1.1.1.1', 200, 4);
    expect(s.stats(0)).toMatchObject({ latency: { avgMs: 4, p95Ms: 4, requests: 1 }, noisyIps: [] });
  });
});
