/**
 * A aplicação das sanções e as medições do Painel (spec 083; DEC-168). Cada processo guarda só os personagens
 * sancionados (em geral nenhum) e os relê a cada 5 s ou quando um Guardião sanciona: a conferência por requisição é
 * uma consulta a um mapa, sem leitura do banco. A latência e as recusas por IP são medidas em cada resposta.
 */
import type { FastifyInstance } from 'fastify';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import type { RuntimeStats } from '../../application/moderation';
import type { SanctionRow } from '../../application/moderation-ports';
import { MODERATION, type Sanctions, isHeld, isMuted } from '../../domain/moderation';

export interface SanctionGate {
  refresh(): Promise<void>;
  held(characterId: string): boolean;
  muted(characterId: string): boolean;
}

export function createSanctionGate(load: () => Promise<SanctionRow[]>, now: () => number): SanctionGate {
  let map = new Map<string, Sanctions>();
  return {
    async refresh() { map = new Map((await load()).map((r) => [r.characterId, r])); },
    held: (id) => isHeld(map.get(id), now()),
    muted: (id) => isMuted(map.get(id), now()),
  };
}

const CHARACTER_WRITE = /^\/v1\/characters\/([^/?]+)\/([^?]*)/;
const SPEECH = /^(chat|mail)$/;

/** Toda escrita de um personagem congelado ou preso é recusada; o silenciado não fala no chat nem manda carta. */
export function registerSanctionHook(app: FastifyInstance, gate: SanctionGate): void {
  app.addHook('preHandler', async (request, reply) => {
    if (request.method === 'GET') return;
    const m = CHARACTER_WRITE.exec(request.url);
    if (!m) return;
    const [, id, rest] = m as unknown as [string, string, string];
    if (gate.held(id)) return reply.code(423).send({ error: 'FROZEN' });
    if (SPEECH.test(rest) && gate.muted(id)) return reply.code(423).send({ error: 'MUTED' });
  });
}

const WINDOW_MS = 5 * 60_000;
const VALIDATION = new Set([400, 401, 403, 422]);

/** Latência das últimas respostas e recusas de validação por IP (Manifesto V 1.1). */
export function createRequestStats(now: () => number) {
  const samples: { at: number; ms: number }[] = [];
  const failures = new Map<string, number[]>();
  const loop = monitorEventLoopDelay({ resolution: 20 });
  loop.enable();
  let cpu = process.cpuUsage();
  let cpuAt = now();
  const record = (ip: string, status: number, ms: number) => {
    const t = now();
    samples.push({ at: t, ms });
    while (samples.length > 0 && samples[0]!.at < t - WINDOW_MS) samples.shift();
    if (!VALIDATION.has(status)) return;
    const list = (failures.get(ip) ?? []).filter((x) => x >= t - MODERATION.failuresWindowMs);
    list.push(t);
    failures.set(ip, list);
  };
  const cpuPercent = () => {
    const used = process.cpuUsage(cpu);
    const t = now();
    const pct = t > cpuAt ? ((used.user + used.system) / 1000 / (t - cpuAt)) * 100 : 0;
    cpu = process.cpuUsage();
    cpuAt = t;
    return Math.round(pct * 10) / 10;
  };
  const stats = (connections: number): RuntimeStats => {
    const t = now();
    const recent = samples.filter((s) => s.at >= t - WINDOW_MS).map((s) => s.ms).sort((a, b) => a - b);
    const avg = recent.length > 0 ? recent.reduce((n, x) => n + x, 0) / recent.length : 0;
    const noisy = [...failures].map(([ip, at]) => ({ ip, failures: at.filter((x) => x >= t - MODERATION.failuresWindowMs).length })).filter((f) => f.failures > MODERATION.failuresPerIp);
    const mem = process.memoryUsage();
    return {
      connections,
      cpuPercent: cpuPercent(),
      rssMb: Math.round(mem.rss / 1_048_576),
      heapMb: Math.round(mem.heapUsed / 1_048_576),
      loopDelayMs: Math.round(loop.percentile(95) / 1e5) / 10,
      latency: { avgMs: Math.round(avg * 10) / 10, p95Ms: Math.round((recent[Math.floor(recent.length * 0.95)] ?? 0) * 10) / 10, requests: recent.length },
      noisyIps: noisy,
    };
  };
  return { record, stats };
}

export function registerStatsHook(app: FastifyInstance, record: (ip: string, status: number, ms: number) => void): void {
  app.addHook('onResponse', async (request, reply) => { record(request.ip, reply.statusCode, reply.elapsedTime); });
}
