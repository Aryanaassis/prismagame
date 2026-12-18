/**
 * Montagem comum do servidor (HTTP + WebSocket + laços de reconciliação e outbox).
 * Produção (index.ts) e desenvolvimento (dev.ts) só diferem nos adaptadores injetados.
 */
import { type ModerationDeps, releaseDue } from '../application/moderation';
import { createRequestStats, createSanctionGate } from '../adapters/http/moderation-gate';
import type { Axial } from '../domain/hex';
import type { Level } from '../domain/walk';
import type { PlanetaryAtlas } from '../domain/planetary-world';
import { readFileSync } from 'fs';
import { BlockList, isIP } from 'net';
import { join } from 'path';
import type { IncomingMessage } from 'http';
import type { FastifyInstance } from 'fastify';
import { createFaunaWorld } from '../adapters/fauna/fauna-world';
import { registerAdminModeRoutes } from '../adapters/http/admin-mode-routes';
import { registerMagicRoutes } from '../adapters/http/magic-routes';
import { registerTileRoutes } from '../adapters/http/tile-routes';
import { createWorldTileCache } from '../adapters/tiles/world-tile-cache';
import { fixedWindowRateLimiter, loginFailureGuard } from '../adapters/http/rate-limiter';
import { buildHttpServer } from '../adapters/http/server';
import { localClusterBus } from '../adapters/cluster/cluster-bus';
import { LEADER_LOCK, type ClusterBus, type ControlMessage, type LeaderLock } from '../application/cluster-ports';
import { attachEventGateway } from '../adapters/ws/event-gateway';
import { authenticate, type AccountDeps } from '../application/accounts';
import { resetPresence, setPresence } from '../application/presence';
import type { AdminUnitOfWork } from '../application/admin-ports';
import type { Clock, GameQueries, IdGenerator, JobScheduler, UnitOfWork } from '../application/ports';
import { reconcileJobs } from '../application/reconcile-jobs';
import { regrowDue } from '../application/regrow-objects';
import { closeExpiredDungeons } from '../application/dungeon';
import { runWorldClock } from '../application/world-clock';
import { landAppraiser } from '../domain/land-value';
import { regionalEconomy } from '../domain/commodities';
import { chargeClanUpkeep } from '../application/clan-treasury';
import { madeObjects, objectBook } from '../domain/object-life';
import { relayOutbox } from '../application/relay-outbox';
import { resolveJob } from '../application/resolve-job';
import type { PortalWorld } from '../application/explore';
import { type GameContent, movementRules, objectRules } from '../domain/game-content';
import { transportCatalog } from '../domain/transport';
import { vesselBook } from '../domain/vessel';
import { type Chart, chartOf } from '../domain/course';
import type { Rng } from '../domain/random';
import { startPeriodic } from './periodic';

/** Tempo para o jogador reconectar sem perder a ação em curso (spec 071 FR-005; provisório, DEC-156). */
const OFFLINE_GRACE_MS = 20_000;

export const CONTENT_FILE = join(__dirname, '..', '..', 'content', 'alpha.json');

export function readContent(file: string = CONTENT_FILE): GameContent {
  return JSON.parse(readFileSync(file, 'utf8')) as GameContent;
}

export interface RuntimeDeps {
  readonly uow: UnitOfWork;
  readonly queries: GameQueries;
  readonly admin: AdminUnitOfWork;
  readonly accounts: AccountDeps;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly rng: Rng;
  readonly content: GameContent;
  /** Recebe a função de resolução para montar o gatilho (fila Redis ou timer). */
  readonly makeScheduler: (resolve: (jobId: string) => Promise<unknown>) => JobScheduler;
  readonly allowedOrigins: readonly string[];
  readonly trustedProxies: readonly string[];
  readonly secureCookies: boolean;
  readonly reconcileGraceMs: number;
  readonly reconcileIntervalMs: number;
  readonly outboxIntervalMs: number;
  /** Renascimento dos objetos (spec 010 FR-003); padrão 10 s (DEC-68 Q6). */
  readonly regrowIntervalMs?: number;
  /** Barramento universal de eventos e controle entre núcleos/servidores (spec 038 FR-001). */
  readonly clusterBus?: ClusterBus;
  /** Lock consultivo para eleição de líder dos laços periódicos (spec 038 FR-002). */
  readonly leaderLock?: LeaderLock;
  /** Papel do nó no cluster: `all` (padrão), `api` (sem laços periódicos) ou `worker`. */
  readonly role?: 'all' | 'api' | 'worker';
  /** Desligar em modo multi-nó para não derrubar presença de outros servidores (spec 038 FR-003). */
  readonly resetPresenceOnBoot?: boolean;
  /** Gancho opcional para invalidar caches locais ao receber mensagem de controle do cluster. */
  readonly onControl?: (message: ControlMessage) => void;
  /** Permite ativar Modo Admin em servidores de desenvolvimento (nunca em produção; DEC-109). */
  readonly allowDevAdminMode?: boolean;
  /** Login automático só em desenvolvimento para cair direto na seleção de personagem. */
  readonly devAutoLogin?: { readonly email: string; readonly password: string };
  readonly logger: boolean;
  /** O atlas planetário que o servidor já construiu (spec 048); a pirâmide do mapa o reaproveita (DEC-133). */
  readonly atlas?: PlanetaryAtlas;
}

export interface Runtime {
  readonly app: FastifyInstance;
  /** Resolve um job (usado pelo worker da fila em produção). */
  resolve(jobId: string): Promise<unknown>;
  stop(): Promise<void>;
}

export async function startRuntime(deps: RuntimeDeps): Promise<Runtime> {
  const { uow, clock, ids, rng } = deps;
  if (deps.resetPresenceOnBoot !== false) await resetPresence({ uow });
  const bus = deps.clusterBus ?? localClusterBus();
  const ownsBus = !deps.clusterBus;

  // A caminhada rearma o job a cada passo e agenda o seguinte (spec 009 FR-004): a resolução precisa do agendador, que
  // por sua vez chama a resolução. A ligação é tardia, pelo objeto abaixo.
  const transports = transportCatalog(deps.content.transports);
  const vessels = vesselBook(deps.content);
  // a viagem longa planeja o próximo trecho na resolução (spec 071): as mesmas regras de quem começa a andar
  const walk = { moveTimeMs: deps.content.moveTimeMs, climbTimeMs: deps.content.climbTimeMs, biomes: movementRules(deps.content.biomes), objects: objectRules(deps.content.objects), transports, vessels, ...(deps.atlas ? { chart: planetChart(deps.content, deps.atlas) } : {}) };
  const lateScheduler: JobScheduler = { schedule: (jobId, runAt) => game.scheduler.schedule(jobId, runAt) };
  const objects = objectBook(deps.content.objects);
  const portals = portalWorld(deps.content);
  const appraiser = landAppraiser(deps.content);
  const fauna = createFaunaWorld({
    creatures: deps.content.creatures,
    landBiomes: new Set(deps.content.biomes.filter((b) => b.traversal === 'LAND').map((b) => b.id)),
    blockingObjects: new Set(deps.content.objects.filter((o) => o.blocks).map((o) => o.id)),
    rng,
  });
  // os preços das commodities são a cotação regional de cada mercador (spec 023 FR-004; DEC-131)
  const economy = deps.content.economy ? regionalEconomy(deps.content.economy) : undefined;
  const atlas = deps.atlas;
  const natural = atlas ? { natural: (coord: Axial, level: Level) => atlas.sampleTile(coord, level) } : {};
  const made = madeObjects(deps.content.structures ?? [], objects);
  const resolveDeps = { ...natural, made, vessels, uow, clock, rng, ids, walk, scheduler: lateScheduler, objects, build: { biomes: walk.biomes, objects: walk.objects }, ...(portals ? { portals } : {}), ...(deps.content.prospecting ? { prospecting: deps.content.prospecting } : {}), ...(deps.content.terraforming ? { terraforming: deps.content.terraforming } : {}), ...(deps.content.dungeons ? { dungeons: deps.content.dungeons } : {}), ...(economy ? { economy } : {}), ...(transports.size > 0 ? { transports } : {}) };
  const resolve = (jobId: string) => resolveJob(resolveDeps, jobId);
  const game = { uow, clock, ids, rng, made, vessels, scheduler: deps.makeScheduler(resolve) };

  // Ligação tardia: o gateway se acopla ao servidor HTTP, que precisa consultar a presença.
  let isConnected: (playerId: string) => boolean = () => false;
  // O mesmo orçamento por IP vale para a API e para o upgrade do WebSocket (RT04 S-18).
  const requestRateLimiter = fixedWindowRateLimiter({ limit: 20, windowMs: 1_000, clock });
  let disconnectSession: (sessionId: string) => void = () => undefined;
  let disconnectPlayer: (playerId: string) => void = () => undefined;
  const adminDeps = { admin: deps.admin, clock, objects, content: { template: deps.content.characterTemplate, combat: deps.content.combat, biomes: deps.content.biomes, merchants: (deps.content.economy?.merchants ?? []).map((m) => m.id) } };
  // o Cetro da Justiça (spec 083): medições do painel, o mapa das sanções deste processo e os casos de uso
  const requestStats = createRequestStats(() => clock.now());
  let connectionCount: () => number = () => 0;
  const sanctionGate = createSanctionGate(() => deps.admin.runAdmin((s) => s.moderation.activeSanctions(clock.now())), () => clock.now());
  const moderation: ModerationDeps = {
    ...adminDeps,
    uow,
    ids,
    identity: deps.accounts.identity,
    jail: deps.content.moderation?.jail ?? DEFAULT_JAIL,
    runtime: () => requestStats.stats(connectionCount()),
    onSanctions: () => void bus.publishControl({ type: 'SANCTIONS_CHANGED' }),
    onPlayerEnded: (playerId) => void bus.publishControl({ type: 'PLAYER_ENDED', playerId }),
  };
  const app = buildHttpServer({
    game,
    queries: deps.queries,
    admin: adminDeps,
    moderation,
    sanctionGate,
    recordRequest: requestStats.record,
    moveTimeMs: deps.content.moveTimeMs,
    climbTimeMs: deps.content.climbTimeMs,
    ...(walk.chart ? { chart: walk.chart } : {}),
    biomes: deps.content.biomes.map(({ id, name, traversal, moveCost }) => ({ id, name, traversal, moveCost })),
    objects: deps.content.objects.map(({ id, name, blocks, linksLevels, verb, clearable }) => ({ id, name, blocks, linksLevels: linksLevels ?? false, ...(verb ? { verb } : {}), ...(clearable ? { clearable } : {}) })),
    structures: deps.content.structures,
    vessels: deps.content.vessels ?? [],
    foods: new Map(deps.content.items.flatMap((i) => (i.food ? [[i.id, i.food] as const] : []))),
    workbench: deps.content.workbench,
    ...(portals ? { portals } : {}),
    ...(deps.content.prospecting ? { prospecting: deps.content.prospecting } : {}),
    ...(deps.content.terraforming ? { terraforming: deps.content.terraforming } : {}),
    ...(deps.content.dungeons ? { dungeons: deps.content.dungeons } : {}),
    ...(economy ? { economy } : {}),
    ...(transports.size > 0 ? { transports } : {}),
    fauna,
    isPlayerOnline: (playerId) => isConnected(playerId),
    accounts: deps.accounts,
    template: deps.content.characterTemplate,
    combat: deps.content.combat,
    authRateLimiter: fixedWindowRateLimiter({ limit: 10, windowMs: 60_000, clock }),
    loginFailures: loginFailureGuard({ perAccountAndIp: 10, perAccount: 100, windowMs: 15 * 60_000, clock }),
    // Uso legítimo do cliente fica muito abaixo de 20 req/s por IP (ações são serializadas pelo BUSY).
    requestRateLimiter,
    secureCookies: deps.secureCookies,
    onSessionRevoked: (sessionId) => void bus.publishControl({ type: 'SESSION_REVOKED', sessionId }),
    onAccountErased: (playerId) => void bus.publishControl({ type: 'ACCOUNT_ERASED', playerId }),
    trustedProxies: deps.trustedProxies,
    logger: deps.logger,
  });
  const worldTiles = createWorldTileCache(deps.content, deps.atlas);
  // com o atlas do servidor (produção, cluster, medição), a pirâmide é montada agora, na subida: montada na primeira
  // imagem do mapa, parava o laço de eventos de todos os jogadores por ~29 s (DEC-133)
  if (deps.atlas) worldTiles.warm();
  registerTileRoutes(app, worldTiles);
  const devMode = Boolean(deps.allowDevAdminMode && process.env.NODE_ENV !== 'production');
  registerAdminModeRoutes(app, {
    uow,
    clock,
    ids,
    content: deps.content,
    accounts: deps.accounts,
    activeIds: new Set<string>(),
    allowDevAdminMode: devMode,
    ...(devMode && deps.devAutoLogin ? { devAutoLogin: deps.devAutoLogin } : {}),
    secureCookies: deps.secureCookies,
  });
  registerMagicRoutes(app, {
    uow,
    clock,
    ids,
    rng,
    accounts: deps.accounts,
  });
  const log = app.log;

  const gateway = attachEventGateway(app.server, {
    path: '/v1/events',
    allowedOrigins: deps.allowedOrigins,
    authenticate: (token) => authenticate(deps.accounts, token),
    allowUpgrade: (ip) => requestRateLimiter.allow(ip),
    clientIp: (request) => clientIp(request, deps.trustedProxies),
    offlineGraceMs: OFFLINE_GRACE_MS,
    onPresence: (playerId, isOnline) => setPresence({ uow }, playerId, isOnline),
    // RT03 S-13: erro de protocolo do cliente é esperado sob ataque (aviso); os demais são falha do servidor.
    onError: (error, source) => {
      if (source === 'connection') log.warn({ err: error }, 'gateway de eventos: conexão encerrada por erro de protocolo do cliente');
      else if (source === 'presence') log.error({ err: error }, 'gateway de eventos: falha ao gravar presença');
      else log.error({ err: error, source }, 'gateway de eventos: falha interna');
    },
  });
  isConnected = gateway.isConnected;
  disconnectSession = gateway.disconnectSession;
  disconnectPlayer = gateway.disconnectPlayer;
  connectionCount = gateway.connectionCount;

  const unsubEvents = bus.onEvent((event) => gateway.publisher.publish(event));
  const unsubControl = bus.onControl((msg) => {
    if (msg.type === 'SESSION_REVOKED') disconnectSession(msg.sessionId);
    else if (msg.type === 'ACCOUNT_ERASED' || msg.type === 'PLAYER_ENDED') disconnectPlayer(msg.playerId);
    else if (msg.type === 'SANCTIONS_CHANGED') void sanctionGate.refresh().catch((error: unknown) => log.error({ err: error }, 'mapa das sanções falhou'));
    deps.onControl?.(msg);
  });

  const guarded = (lockKey: number, fn: () => Promise<void>) =>
    deps.leaderLock ? () => deps.leaderLock!.tryRun(lockKey, fn).then(() => undefined) : fn;
  const runLoops = deps.role !== 'api';
  const noopStop = () => Promise.resolve();

  const stopReconciler = runLoops
    ? startPeriodic(
        guarded(LEADER_LOCK.RECONCILER, async () => {
          const report = await reconcileJobs(resolveDeps, { graceMs: deps.reconcileGraceMs, batchSize: 100 });
          if (report.resolved + report.cancelled > 0) log.info({ report }, 'reconciliador resolveu jobs órfãos');
        }),
        deps.reconcileIntervalMs,
        (error) => log.error({ err: error }, 'reconciliador falhou'),
      )
    : noopStop;
  const stopRelay = runLoops
    ? startPeriodic(
        guarded(LEADER_LOCK.OUTBOX_RELAY, () =>
          relayOutbox({ uow, publisher: { publish: (e) => bus.publishEvent(e) }, clock }, { batchSize: 200 }).then(() => undefined),
        ),
        deps.outboxIntervalMs,
        (error) => log.error({ err: error }, 'relay do outbox falhou'),
      )
    : noopStop;

  const stopRegrowth = runLoops
    ? startPeriodic(
        guarded(LEADER_LOCK.REGROWTH, async () => {
          const report = await regrowDue({ uow, clock, objects, vessels, ...natural });
          if (report.regrown + report.postponed > 0) log.info({ report }, 'renascimento de objetos');
          const dungeons = await closeExpiredDungeons({ uow, clock, ids });
          if (dungeons.closed > 0) log.info({ dungeons }, 'masmorras vencidas fechadas');
          const upkeep = await chargeClanUpkeep({ uow, clock, ids });
          if (upkeep.checked > 0) log.info({ upkeep }, 'manutenção semanal de clãs');
          // guerras vencidas, eleições vencidas e imposto da terra (spec 058): nenhum processo os rodava
          const worldClock = await runWorldClock({ uow, clock, ids, appraiser });
          // o fim das penas de prisão (spec 083): volta para onde estava
          const jail = await releaseDue(moderation);
          if (jail.released > 0) log.info({ jail }, 'presos soltos');
          if (Object.values(worldClock).some((n) => n > 0)) log.info({ worldClock }, 'relógio do mundo');
        }),
        deps.regrowIntervalMs ?? 10_000,
        (error) => log.error({ err: error }, 'renascimento de objetos falhou'),
      )
    : noopStop;

  const stopRankings = runLoops
    ? startPeriodic(
        guarded(LEADER_LOCK.RANKINGS, async () => {
          const report = await uow.run((s) => s.recalculateRankings(clock.now()));
          if (report.characters > 0) log.info({ report }, 'rankings recalculados');
        }),
        600_000,
        (error) => log.error({ err: error }, 'recálculo de rankings falhou'),
      )
    : noopStop;

  // o mapa das sanções de cada processo (spec 083): relido a cada 5 s; a mensagem do barramento adianta a releitura
  const stopSanctions = startPeriodic(() => sanctionGate.refresh(), 5_000, (error) => log.error({ err: error }, 'mapa das sanções falhou'));

  const stopFauna =
    deps.role !== 'worker'
      ? startPeriodic(
          () => {
            fauna.tick(clock.now());
            return Promise.resolve();
          },
          500,
          (error) => log.error({ err: error }, 'simulação de fauna falhou'),
        )
      : noopStop;

  return {
    app,
    resolve,
    async stop() {
      unsubEvents();
      unsubControl();
      await Promise.allSettled([stopReconciler(), stopRelay(), stopRegrowth(), stopRankings(), stopFauna(), stopSanctions()]);
      await gateway.close();
      if (ownsBus) await bus.close();
      await app.close();
    },
  };
}

/** A prisão sem conteúdo que a defina: a caverna sob a origem (spec 083). */
const DEFAULT_JAIL = { q: 0, r: 0, level: -1 };

/** Encerramento elegante em SIGTERM/SIGINT (orquestradores enviam SIGTERM antes de matar). */
export function onShutdown(log: FastifyInstance['log'], close: () => Promise<void>): void {
  let shuttingDown = false;
  const handler = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    log.info({ signal }, 'encerrando com elegância');
    close().then(
      () => process.exit(0),
      (error: unknown) => {
        log.error({ err: error }, 'falha no encerramento');
        process.exit(1);
      },
    );
  };
  process.on('SIGTERM', () => handler('SIGTERM'));
  process.on('SIGINT', () => handler('SIGINT'));
}

/**
 * IP do cliente no upgrade do WebSocket, com a mesma regra da API: o X-Forwarded-For só vale se o socket vem de um
 * proxy confiável; aí conta o endereço mais à direita que não seja de proxy. Limitação: compara endereços exatos
 * (sem faixas CIDR); com TRUST_PROXY em CIDR, o IP do proxy é usado (limite mais estrito, nunca mais frouxo).
 */
/** Proxies confiáveis como em TRUST_PROXY: IP exato ou faixa CIDR (mesma semântica do `trustProxy` do Fastify). */
function trustedSet(trustedProxies: readonly string[]): (ip: string) => boolean {
  const list = new BlockList();
  for (const entry of trustedProxies) {
    const [address = '', prefix] = entry.trim().split('/');
    const family = isIP(address) === 6 ? 'ipv6' : 'ipv4';
    if (isIP(address) === 0) continue;
    if (prefix === undefined) list.addAddress(address, family);
    else list.addSubnet(address, Number(prefix), family);
  }
  return (ip) => isIP(ip) !== 0 && list.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');
}

export function clientIp(request: IncomingMessage, trustedProxies: readonly string[]): string {
  const strip = (ip: string) => ip.trim().replace(/^::ffff:/, '');
  const trusted = trustedSet(trustedProxies);
  const remote = strip(request.socket.remoteAddress ?? '');
  if (!trusted(remote)) return remote;
  const header = request.headers['x-forwarded-for'];
  const chain = (Array.isArray(header) ? header.join(',') : header ?? '').split(',').map(strip).filter(Boolean);
  for (let i = chain.length - 1; i >= 0; i--) if (!trusted(chain[i] as string)) return chain[i] as string;
  return remote;
}

/** O mapa das viagens longas (spec 071): o atlas, com uma amostra por célula na malha larga. */
function planetChart(content: GameContent, atlas: PlanetaryAtlas): Chart {
  return chartOf(content, { origin: content.characterTemplate.spawn, wideStep: atlas.macroScale, terrainAt: atlas.sampleBiome, objectAt: (q, r) => atlas.sampleTile({ q, r }, 0)?.object ?? null });
}

/** Portais do conteúdo (spec 014): terra é o bioma de terra que não pede embarcação. */
function portalWorld(content: GameContent): PortalWorld | null {
  if (!content.portals) return null;
  const land = new Set(content.biomes.filter((b) => b.traversal === 'LAND').map((b) => b.id));
  return { rules: content.portals, isLand: (terrain) => land.has(terrain) };
}
