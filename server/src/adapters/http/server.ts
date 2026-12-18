/**
 * Composição do servidor HTTP (Fastify). Sem regra de negócio: só fronteira, validação e mapeamento.
 */
import type { ModerationDeps } from '../../application/moderation';
import { type SanctionGate, registerSanctionHook, registerStatsHook } from './moderation-gate';
import { registerModerationRoutes } from './moderation-routes';
import { registerClanRoutes } from './clan-routes';
import { registerQuestEditorRoutes } from './quest-routes';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerAccountRoutes, type AccountRouteDeps } from './account-routes';
import { registerAdminRoutes, type AdminRouteDeps } from './admin-routes';
import { registerCharacterRoutes, type CharacterRouteDeps } from './character-routes';
import { registerPrivacyRoutes } from './privacy-routes';
import type { RateLimiter } from './rate-limiter';

export type HttpDeps = AccountRouteDeps &
  CharacterRouteDeps &
  AdminRouteDeps & {
    readonly logger?: boolean;
    /** Proxies confiáveis (IPs/CIDRs): só deles o X-Forwarded-For define o IP do cliente (rate limit). */
    readonly trustedProxies?: readonly string[];
    /** Limite global por IP em TODAS as rotas (anti-flood); o de autenticação é adicional e mais estrito. */
    readonly requestRateLimiter?: RateLimiter;
    /** O Cetro da Justiça (spec 083): casos de uso, o mapa das sanções e as medições do painel. */
    readonly moderation?: ModerationDeps;
    readonly sanctionGate?: SanctionGate;
    readonly recordRequest?: (ip: string, status: number, ms: number) => void;
  };

const BODY_LIMIT_BYTES = 16 * 1024;

const CLIENT_ERROR_CODES: Readonly<Record<number, string>> = {
  400: 'INVALID_REQUEST',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
};

export function buildHttpServer(deps: HttpDeps): FastifyInstance {
  const app = Fastify({
    logger: deps.logger ?? false,
    bodyLimit: BODY_LIMIT_BYTES,
    trustProxy: deps.trustedProxies && deps.trustedProxies.length > 0 ? [...deps.trustedProxies] : false,
    // Sem coerção e sem remoção silenciosa de campos: entrada fora do contrato é 400.
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false, allErrors: false } },
  });

  const limiter = deps.requestRateLimiter;
  if (limiter) {
    app.addHook('onRequest', async (request, reply) => {
      if (!limiter.allow(request.ip)) await reply.code(429).header('retry-after', '1').send({ error: 'RATE_LIMITED' });
    });
  }

  if (deps.recordRequest) registerStatsHook(app, deps.recordRequest);
  if (deps.sanctionGate) registerSanctionHook(app, deps.sanctionGate);

  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('cache-control', 'no-store');
    reply.header('referrer-policy', 'no-referrer');
    return payload;
  });

  app.setErrorHandler((error: { statusCode?: number; validation?: unknown }, request, reply) => {
    if (error.validation) return reply.code(400).send({ error: 'INVALID_REQUEST' });
    const status = error.statusCode ?? 500;
    if (status >= 400 && status < 500) {
      // Erro do cliente (JSON quebrado, corpo grande demais, tipo de conteúdo): não é falha do servidor, logo aviso,
      // e o código diz o que houve. Antes saía como INTERNAL_ERROR em nível error (rito tático RT03, achado S-13).
      request.log.warn({ err: error }, 'requisição recusada');
      return reply.code(status).send({ error: CLIENT_ERROR_CODES[status] ?? 'INVALID_REQUEST' });
    }
    request.log.error(error);
    return reply.code(500).send({ error: 'INTERNAL_ERROR' });
  });

  app.get('/healthz', async () => ({ status: 'ok' }));
  registerAccountRoutes(app, deps);
  registerCharacterRoutes(app, deps);
  registerClanRoutes(app, deps);
  registerAdminRoutes(app, deps);
  registerQuestEditorRoutes(app, deps);
  registerPrivacyRoutes(app, deps);
  if (deps.moderation) registerModerationRoutes(app, { accounts: deps.accounts, moderation: deps.moderation });
  return app;
}
