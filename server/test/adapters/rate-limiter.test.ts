import { fixedWindowRateLimiter, loginFailureGuard } from '../../src/adapters/http/rate-limiter';
import { ManualClock } from '../support/world';

describe('fixedWindowRateLimiter', () => {
  it('limita por chave dentro da janela e reabre na janela seguinte', () => {
    const clock = new ManualClock(0);
    const limiter = fixedWindowRateLimiter({ limit: 2, windowMs: 1_000, clock });
    expect([limiter.allow('a'), limiter.allow('a'), limiter.allow('a'), limiter.allow('b')]).toEqual([true, true, false, true]);
    clock.advance(1_000);
    expect(limiter.allow('a')).toBe(true);
  });

  it('rito RT01 S-05: poda as janelas vencidas (memória não cresce com chaves novas para sempre)', () => {
    const clock = new ManualClock(0);
    const limiter = fixedWindowRateLimiter({ limit: 1, windowMs: 1_000, clock });
    for (let i = 0; i < 500; i++) limiter.allow(`203.0.113.${i}`);
    expect(limiter.size()).toBe(500);
    clock.advance(1_000);
    limiter.allow('198.51.100.1');
    expect(limiter.size()).toBe(1);
  });
});

describe('loginFailureGuard (ritos RT02 S-08 e RT03 S-09)', () => {
  const build = () => {
    const clock = new ManualClock(0);
    return { clock, guard: loginFailureGuard({ perAccountAndIp: 2, perAccount: 3, windowMs: 1_000, clock }) };
  };

  it('falhas num IP bloqueiam só esse IP para a conta; outro IP segue livre', () => {
    const { guard } = build();
    expect([guard.attempt('a@b.co', 'ip1'), guard.attempt('a@b.co', 'ip1'), guard.attempt('a@b.co', 'ip1')]).toEqual([true, true, false]);
    expect(guard.attempt('a@b.co', 'ip2')).toBe(true);
  });

  it('teto por conta barra IPs rotativos; sucesso zera; a janela expira', () => {
    const { clock, guard } = build();
    for (const ip of ['i1', 'i2', 'i3']) expect(guard.attempt('a@b.co', ip)).toBe(true);
    expect(guard.attempt('a@b.co', 'i9')).toBe(false);
    guard.succeeded('a@b.co', 'i9');
    expect(guard.attempt('a@b.co', 'i9')).toBe(true);
    guard.attempt('a@b.co', 'i1');
    guard.attempt('a@b.co', 'i1');
    expect(guard.attempt('a@b.co', 'i1')).toBe(false);
    clock.advance(1_000);
    expect(guard.attempt('a@b.co', 'i1')).toBe(true);
  });

  it('poda falhas vencidas (e-mails novos não acumulam para sempre)', () => {
    const { clock, guard } = build();
    for (let i = 0; i < 100; i++) guard.attempt(`u${i}@b.co`, 'ip');
    expect(guard.size()).toBe(200);
    clock.advance(1_000);
    guard.attempt('novo@b.co', 'ip');
    expect(guard.size()).toBe(2);
  });
});
