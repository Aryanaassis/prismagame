/**
 * Raiz de composição de DESENVOLVIMENTO: tudo em memória, sem PostgreSQL nem Redis.
 * Mesmo runtime de produção; estado some ao reiniciar. NUNCA usar em produção (recusa NODE_ENV=production).
 */
import { randomUUID } from 'crypto';
import { cryptoRng } from '../adapters/crypto/crypto-rng';
import { PRODUCTION_SCRYPT, scryptHasher } from '../adapters/crypto/scrypt-hasher';
import { sessionTokens } from '../adapters/crypto/session-tokens';
import { MemoryIdentityUnitOfWork } from '../adapters/memory/memory-identity';
import { MemoryUnitOfWork } from '../adapters/memory/memory-unit-of-work';
import { memorySeedFromContent } from '../adapters/memory/seed-from-content';
import { timerScheduler, type TimerScheduler } from '../adapters/queue/timer-scheduler';
import type { Clock, IdGenerator } from '../application/ports';
import { validateContent } from '../domain/game-content';
import { onShutdown, readContent, startRuntime } from './runtime';

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    console.error('[dev] composição em memória recusada com NODE_ENV=production');
    process.exit(78);
  }
  const clock: Clock = { now: () => Date.now() };
  const ids: IdGenerator = { newId: () => randomUUID() };
  // CONTENT_FILE: outro pacote de conteúdo (ex.: nascimento no litoral para testar REQUIRES_VESSEL ao vivo).
  const content = readContent(process.env.CONTENT_FILE);
  const violations = validateContent(content);
  if (violations.length > 0) throw new Error(`conteúdo inválido: ${violations.join('; ')}`);

  let scheduler: TimerScheduler | undefined;
  const uow = new MemoryUnitOfWork(memorySeedFromContent(content));
  const runtime = await startRuntime({
    uow,
    queries: uow.queries(),
    admin: uow,
    accounts: { identity: new MemoryIdentityUnitOfWork(), hasher: scryptHasher(PRODUCTION_SCRYPT), tokens: sessionTokens, clock, ids },
    clock,
    ids,
    rng: cryptoRng,
    content,
    makeScheduler: (resolve) => {
      scheduler = timerScheduler(clock, resolve, (error) => console.error('[dev] resolução falhou', error));
      return scheduler;
    },
    allowedOrigins: (process.env.ALLOWED_ORIGINS ?? 'http://localhost:9002,http://127.0.0.1:9002').split(',').map((o) => o.trim()),
    // Em dev, o Next (porta 9002) faz proxy de /v1/* pelo loopback.
    trustedProxies: ['127.0.0.1', '::1'],
    secureCookies: false,
    reconcileGraceMs: 5_000,
    reconcileIntervalMs: 2_000,
    outboxIntervalMs: 100,
    logger: true,
  });
  await runtime.app.listen({ host: '127.0.0.1', port: Number(process.env.PORT ?? 8080) });
  onShutdown(runtime.app.log, async () => {
    scheduler?.cancelAll();
    await runtime.stop();
  });
}

main().catch((error: unknown) => {
  console.error('[dev] falha fatal', error);
  process.exit(1);
});
