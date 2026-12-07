/**
 * Limitador de taxa por chave (ex.: IP) em janela fixa — contra força bruta em login/registro.
 * Ref: OWASP ASVS V2.2.1 (anti-automação). Em memória: vale por instância. Com várias réplicas,
 * substituir por implementação Redis da mesma interface (T-302).
 */
import type { Clock } from '../../application/ports';

export interface RateLimiter {
  /** true se a requisição pode seguir; registra a tentativa. */
  allow(key: string): boolean;
}

export interface FixedWindowOptions {
  readonly limit: number;
  readonly windowMs: number;
  readonly clock: Clock;
}

export function fixedWindowRateLimiter({ limit, windowMs, clock }: FixedWindowOptions): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    allow(key) {
      const now = clock.now();
      const current = windows.get(key);
      if (!current || now - current.start >= windowMs) {
        windows.set(key, { start: now, count: 1 });
        return true;
      }
      current.count++;
      return current.count <= limit;
    },
  };
}
