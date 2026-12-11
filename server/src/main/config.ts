/**
 * Configuração do processo (12-Factor III): só variáveis de ambiente, validadas no boot (fail-fast).
 * Segredos nunca têm default nem aparecem em mensagens de erro.
 */

import { availableParallelism } from 'os';

export type ServerRole = 'all' | 'api' | 'worker';

export interface AppConfig {
  readonly databaseUrl: string;
  /** Réplica de leitura PostgreSQL opcional (spec 038 FR-004); sem ela, lê no primário. */
  readonly databaseReadUrl: string | null;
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
  /** Papel do nó no cluster (spec 038 FR-003): all, api (só HTTP/WS) ou worker (só jobs/laços). */
  readonly serverRole: ServerRole;
  /** Quantos processos worker lançar em cluster.ts (`auto` = todos os núcleos; padrão 1). */
  readonly workers: number;
  /** Concorrência do worker BullMQ por processo (padrão 16). */
  readonly workerConcurrency: number;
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

function parseRole(raw: string | undefined, errors: string[]): ServerRole {
  if (!raw || raw === 'all') return 'all';
  if (raw === 'api' || raw === 'worker') return raw;
  errors.push('SERVER_ROLE deve ser all, api ou worker');
  return 'all';
}

function parseWorkers(raw: string | undefined, errors: string[]): number {
  if (!raw || raw === '') return 1;
  if (raw === 'auto') return Math.max(1, availableParallelism());
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 64) {
    errors.push('WORKERS deve ser "auto" ou inteiro entre 1 e 64');
    return 1;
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
    databaseReadUrl: env.DATABASE_READ_URL?.trim() || null,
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
    serverRole: parseRole(env.SERVER_ROLE?.trim(), errors),
    workers: parseWorkers(env.WORKERS?.trim(), errors),
    workerConcurrency: intVar(env, 'WORKER_CONCURRENCY', 16, errors, 1, 128),
  };
  return errors.length > 0 ? { ok: false, errors } : { ok: true, config };
}
