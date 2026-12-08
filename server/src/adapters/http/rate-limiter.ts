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

export interface FixedWindowRateLimiter extends RateLimiter {
  /** Chaves com janela guardada (observabilidade e teste da poda). */
  size(): number;
}

export function fixedWindowRateLimiter({ limit, windowMs, clock }: FixedWindowOptions): FixedWindowRateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  let lastSweep = clock.now();
  return {
    allow(key) {
      const now = clock.now();
      // Poda as janelas vencidas a cada janela: cada IP (ou XFF forjado) novo criava uma entrada eterna e a memória
      // crescia sem limite (rito tático RT01, achado S-05).
      if (now - lastSweep >= windowMs) {
        for (const [k, w] of windows) if (now - w.start >= windowMs) windows.delete(k);
        lastSweep = now;
      }
      const current = windows.get(key);
      if (!current || now - current.start >= windowMs) {
        windows.set(key, { start: now, count: 1 });
        return true;
      }
      current.count++;
      return current.count <= limit;
    },
    size: () => windows.size,
  };
}

/**
 * Contador de falhas de login (rito tático RT02, achado S-08). Diferente do limitador de taxa, só falhas contam e
 * um sucesso zera a contagem. Duas chaves por tentativa:
 * - conta + IP, com teto baixo: quem erra a senha bloqueia só a si mesmo, não o dono da conta;
 * - conta, com teto alto: contém a força bruta com IPs rotativos sem permitir o bloqueio dirigido com poucas requisições.
 */
export interface LoginFailureGuard {
  /**
   * Checa e reserva a tentativa numa só operação síncrona: a tentativa conta como falha ANTES da verificação da senha
   * (assíncrona) e só deixa de contar se der certo. Checar antes e contar depois deixava requisições concorrentes
   * passarem todas pela checagem (rito tático RT03, achado S-09). Devolve false se bloqueada (nada é contado).
   */
  attempt(account: string, ip: string): boolean;
  /** Login certo: zera as contagens da conta e do par conta+IP. */
  succeeded(account: string, ip: string): void;
}

export interface LoginFailureOptions {
  readonly perAccountAndIp: number;
  readonly perAccount: number;
  readonly windowMs: number;
  readonly clock: Clock;
}

export function loginFailureGuard({ perAccountAndIp, perAccount, windowMs, clock }: LoginFailureOptions): LoginFailureGuard & { size(): number } {
  const failures = new Map<string, { start: number; count: number }>();
  let lastSweep = clock.now();
  const sweep = () => {
    const now = clock.now();
    if (now - lastSweep < windowMs) return;
    for (const [k, f] of failures) if (now - f.start >= windowMs) failures.delete(k);
    lastSweep = now;
  };
  const live = (key: string) => {
    const entry = failures.get(key);
    if (entry && clock.now() - entry.start >= windowMs) failures.delete(key);
    return failures.get(key)?.count ?? 0;
  };
  const bump = (key: string) => {
    const count = live(key);
    failures.set(key, { start: count === 0 ? clock.now() : (failures.get(key) as { start: number }).start, count: count + 1 });
  };
  const pair = (account: string, ip: string) => `${account}|${ip}`;
  return {
    attempt(account, ip) {
      sweep();
      if (live(pair(account, ip)) >= perAccountAndIp || live(account) >= perAccount) return false;
      bump(pair(account, ip));
      bump(account);
      return true;
    },
    succeeded(account, ip) {
      failures.delete(pair(account, ip));
      failures.delete(account);
    },
    size: () => failures.size,
  };
}
