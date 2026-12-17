/**
 * Raiz de composição de DESENVOLVIMENTO: tudo em memória, sem PostgreSQL nem Redis.
 * Mesmo runtime de produção; estado some ao reiniciar. NUNCA usar em produção (recusa NODE_ENV=production).
 */
import { randomBytes, randomUUID } from 'crypto';
import { cryptoRng } from '../adapters/crypto/crypto-rng';
import { PRODUCTION_SCRYPT, scryptHasher } from '../adapters/crypto/scrypt-hasher';
import { sessionTokens } from '../adapters/crypto/session-tokens';
import { MemoryIdentityUnitOfWork } from '../adapters/memory/memory-identity';
import { MemoryUnitOfWork } from '../adapters/memory/memory-unit-of-work';
import { memorySeedFromContent } from '../adapters/memory/seed-from-content';
import { timerScheduler, type TimerScheduler } from '../adapters/queue/timer-scheduler';
import { grantRole, registerAccount, type AccountDeps } from '../application/accounts';
import { createCharacter } from '../application/characters';
import type { Clock, IdGenerator } from '../application/ports';
import { validateContent } from '../domain/game-content';
import { buildPlanetaryAtlas, isPlanetary } from '../domain/planetary-world';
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
  const atlas = isPlanetary(content) ? buildPlanetaryAtlas(content) : undefined;
  const uow = new MemoryUnitOfWork(memorySeedFromContent(content, atlas));
  const accounts: AccountDeps = { identity: new MemoryIdentityUnitOfWork(), hasher: scryptHasher(PRODUCTION_SCRYPT), tokens: sessionTokens, clock, ids };
  await seedDevAdmin(accounts);
  const devAutoLogin = await seedDevAutoLogin(accounts, uow, ids, content.characterTemplate);
  const runtime = await startRuntime({
    uow,
    queries: uow.queries(),
    admin: uow,
    accounts,
    clock,
    ids,
    rng: cryptoRng,
    content,
    ...(atlas ? { atlas } : {}),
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
    regrowIntervalMs: Number(process.env.REGROW_INTERVAL_MS ?? 10_000),
    allowDevAdminMode: true,
    devAutoLogin,
    logger: true,
  });
  await runtime.app.listen({ host: '127.0.0.1', port: Number(process.env.PORT ?? 8080) });
  onShutdown(runtime.app.log, async () => {
    scheduler?.cancelAll();
    await runtime.stop();
  });
}

/**
 * Conta admin de desenvolvimento: a identidade em memória nasce vazia a cada boot e o CLI `grant-role` só fala com
 * PostgreSQL. Com DEV_ADMIN_EMAIL, cria a conta e a promove a admin; sem DEV_ADMIN_PASSWORD, gera uma senha
 * aleatória e a imprime no console (só aqui: esta composição recusa NODE_ENV=production).
 */
async function seedDevAdmin(accounts: AccountDeps): Promise<void> {
  const email = process.env.DEV_ADMIN_EMAIL;
  if (!email) return;
  const password = process.env.DEV_ADMIN_PASSWORD ?? randomBytes(12).toString('base64url');
  const created = await registerAccount(accounts, { email, password });
  if (!created.ok) throw new Error(`DEV_ADMIN_EMAIL recusado: ${created.reason}`);
  await grantRole(accounts, email, 'admin');
  console.log(`[dev] conta admin: ${email}${process.env.DEV_ADMIN_PASSWORD ? '' : ` · senha: ${password}`}`);
}

async function seedDevAutoLogin(
  accounts: AccountDeps,
  uow: MemoryUnitOfWork,
  ids: IdGenerator,
  template: ReturnType<typeof readContent>['characterTemplate'],
): Promise<{ email: string; password: string }> {
  const email = 'dev@prismma.local';
  const password = randomBytes(16).toString('base64url');
  const created = await registerAccount(accounts, { email, password });
  if (created.ok) {
    await grantRole(accounts, email, 'admin');
    await createCharacter({ uow, ids, template }, { playerId: created.playerId, name: 'Viajante' });
  }
  return { email, password };
}

main().catch((error: unknown) => {
  console.error('[dev] falha fatal', error);
  process.exit(1);
});
