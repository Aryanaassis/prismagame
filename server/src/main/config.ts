/**
 * Configuração do processo (12-Factor III): só variáveis de ambiente, validadas no boot (fail-fast).
 * Segredos nunca têm default nem aparecem em mensagens de erro.
 */

export interface AppConfig {
  readonly databaseUrl: string;
  readonly redisUrl: string;
  readonly host: string;
  readonly port: number;
  readonly allowedOrigins: readonly string[];
  readonly trustedProxies: readonly string[];
  readonly secureCookies: boolean;
  readonly production: boolean;
  /** Atraso tolerado antes de o reconciliador assumir um job vencido. */
  readonly reconcileGraceMs: number;
  readonly reconcileIntervalMs: number;
  readonly outboxIntervalMs: number;
  /** Processo de renascimento dos objetos (spec 010 FR-003; DEC-68 Q6). */
  readonly regrowIntervalMs: number;
  /** Tamanho máximo do pool PostgreSQL (spec 037 FR-003). */
  readonly pgPoolMax: number;
  /** TTL do cache de sessões em memória; 0 desliga (spec 037 FR-001/003). */
  readonly sessionCacheTtlMs: number;
}

export type ConfigResult = { ok: true; config: AppConfig } | { ok: false; errors: string[] };

function intVar(env: NodeJS.ProcessEnv, name: string, fallback: number, errors: string[], min = 1, max = 2_147_483_647): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    errors.push(`${name} deve ser inteiro entre ${min} e ${max}`);
    return fallback;
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv): ConfigResult {
  const errors: string[] = [];
  const production = env.NODE_ENV === 'production';
  const required = (name: string) => {
    const value = env[name];
    if (!value) errors.push(`${name} é obrigatória`);
    return value ?? '';
  };
  const databaseUrl = required('DATABASE_URL');
  const redisUrl = required('REDIS_URL');
  const allowedOrigins = (env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  if (allowedOrigins.length === 0) errors.push('ALLOWED_ORIGINS é obrigatória (lista separada por vírgulas)');
  if (production && allowedOrigins.some((o) => !o.startsWith('https://'))) errors.push('em produção, ALLOWED_ORIGINS só aceita https://');
  const secureCookies = env.INSECURE_COOKIES === 'true' ? false : true;
  if (production && !secureCookies) errors.push('INSECURE_COOKIES é proibido em produção');

  const config: AppConfig = {
    databaseUrl,
    redisUrl,
    host: env.HOST || '0.0.0.0',
    port: intVar(env, 'PORT', 8080, errors, 1, 65_535),
    allowedOrigins,
    trustedProxies: (env.TRUST_PROXY ?? '').split(',').map((p) => p.trim()).filter(Boolean),
    secureCookies,
    production,
    reconcileGraceMs: intVar(env, 'RECONCILE_GRACE_MS', 5_000, errors),
    reconcileIntervalMs: intVar(env, 'RECONCILE_INTERVAL_MS', 2_000, errors),
    outboxIntervalMs: intVar(env, 'OUTBOX_INTERVAL_MS', 200, errors),
    regrowIntervalMs: intVar(env, 'REGROW_INTERVAL_MS', 10_000, errors),
    pgPoolMax: intVar(env, 'PG_POOL_MAX', 20, errors, 1, 200),
    sessionCacheTtlMs: intVar(env, 'SESSION_CACHE_TTL_MS', 5_000, errors, 0, 60_000),
  };
  return errors.length > 0 ? { ok: false, errors } : { ok: true, config };
}
