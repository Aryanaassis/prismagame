/**
 * Teste de carga do ciclo do jogador (spec 001; M360 M05 × POV 19).
 * Cada jogador virtual repete o que o cliente `/play` faz: coletar → esperar o evento pelo WS →
 * reconsultar estado e viewport; coleta de uma árvore vizinha e, sem nenhuma, dá um passo a um vizinho livre.
 * Cada jogador tem IP próprio via X-Forwarded-For (o servidor só honra isso de proxy confiável — DEC-14).
 *
 * Uso: node scripts/load.mjs [baseUrl] [jogadores] [segundos] [origin]
 * Saída: latências HTTP (p50/p95/p99) no todo e por rota, atraso dos eventos em relação ao prometido, erros. Código 1
 * se houver 5xx ou se algum orçamento de `load-budgets.json` (o todo, o evento ou uma rota) for violado (spec 019).
 */
import { readFileSync } from 'fs';
import WebSocket from 'ws';

const base = process.argv[2] ?? 'http://127.0.0.1:8080';
const STEPS = String(process.argv[3] ?? '50')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isInteger(n) && n > 0);
const SECONDS = Number(process.argv[4] ?? 60);
const origin = process.argv[5] ?? 'http://localhost:9002';
const BUDGET = JSON.parse(readFileSync(new URL('../load-budgets.json', import.meta.url), 'utf8'));
const NEIGHBORS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

const emptyStats = () => ({ http: [], auth: [], eventLate: [], routes: new Map(), status: new Map(), serverErrors: 0, timeouts: 0, gathers: 0, moves: 0 });
let stats = emptyStats();

/** Nome só com letras (regra do domínio): número em base 26 com a–z. */
function letters(n) {
  let out = '';
  do {
    out = String.fromCharCode(97 + (n % 26)) + out;
    n = Math.floor(n / 26);
  } while (n > 0);
  return out;
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

async function call(player, method, path, body) {
  const headers = { 'x-forwarded-for': player.ip };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (player.cookie) headers.cookie = player.cookie;
  const started = performance.now();
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  // Autenticação (scrypt, CPU-bound por projeto) é medida à parte do jogo.
  const elapsed = performance.now() - started;
  const route = `${method} ${path.replace(/[0-9a-f-]{36}/g, ':id').replace(/\?.*/, '')}`;
  if (path === '/v1/accounts' || path === '/v1/sessions') stats.auth.push(elapsed);
  else {
    stats.http.push(elapsed);
    if (!stats.routes.has(route)) stats.routes.set(route, []);
    stats.routes.get(route).push(elapsed);
  }
  const key = `${route} ${res.status}`;
  stats.status.set(key, (stats.status.get(key) ?? 0) + 1);
  if (res.status >= 500) stats.serverErrors++;
  return { status: res.status, json: text ? JSON.parse(text) : null, setCookie: res.headers.getSetCookie() };
}

async function enroll(index) {
  const player = { ip: `10.77.${Math.floor(index / 250)}.${(index % 250) + 1}`, cookie: null, waiters: new Map() };
  const tag = `${Date.now().toString(36)}${index}`;
  const credentials = { email: `carga-${tag}@example.test`, password: `senha-de-carga-${tag}` };
  await call(player, 'POST', '/v1/accounts', credentials);
  const login = await call(player, 'POST', '/v1/sessions', credentials);
  player.cookie = login.setCookie.map((c) => c.split(';')[0]).find((c) => c.startsWith('prismma_session='));
  const created = await call(player, 'POST', '/v1/characters', { name: `Carga ${letters(Date.now() % 1e9)} ${letters(index)}` });
  player.characterId = created.json?.characterId;
  if (!player.cookie || !player.characterId) throw new Error(`jogador ${index} não entrou (${login.status}/${created.status})`);
  await openEvents(player);
  return player;
}

function openEvents(player) {
  const ws = new WebSocket(base.replace(/^http/, 'ws') + '/v1/events', { headers: { cookie: player.cookie, origin, 'x-forwarded-for': player.ip } });
  player.ws = ws;
  ws.on('message', (data) => {
    const event = JSON.parse(String(data));
    const waiter = player.waiters.get(event.jobId);
    if (waiter && event.type !== 'ACTION_STARTED' && event.type !== 'ACTION_PROGRESS') waiter(event);
  });
  return new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
}

/** Espera o fim do job pelo WS; mede o atraso em relação ao horário prometido pelo servidor. */
function awaitJob(player, jobId, completesAt) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      player.waiters.delete(jobId);
      stats.timeouts++;
      resolve(null);
    }, Math.max(0, completesAt - Date.now()) + 15_000);
    player.waiters.set(jobId, (event) => {
      clearTimeout(timer);
      player.waiters.delete(jobId);
      stats.eventLate.push(Math.max(0, Date.now() - completesAt));
      resolve(event);
    });
  });
}

// como no /play: coleta de um vizinho com madeira (o objeto ocupa o hexágono; DEC-61); senão, passo a um vizinho livre
async function act(player, position, tiles) {
  const near = NEIGHBORS.map(([dq, dr]) => tiles.get(`${position.q + dq},${position.r + dr}`)).filter(Boolean);
  const tree = near.find((t) => (t.resources?.wood ?? 0) > 0);
  if (tree) {
    const gather = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/gather`, { resourceId: 'wood', target: tree.coord });
    if (gather.status === 202) {
      stats.gathers++;
      return awaitJob(player, gather.json.jobId, gather.json.completesAt);
    }
  }
  const free = near.filter((t) => !t.object && !['WATER', 'ARCHIPELAGO'].includes(t.terrain));
  if (free.length === 0) return null;
  const step = free[Math.floor(Math.random() * free.length)];
  const move = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/move`, { target: step.coord });
  if (move.status !== 202) return null;
  stats.moves++;
  return awaitJob(player, move.json.jobId, move.json.completesAt);
}

async function play(player, until) {
  while (Date.now() < until) {
    const [state, view] = await Promise.all([
      call(player, 'GET', `/v1/characters/${player.characterId}`),
      call(player, 'GET', `/v1/characters/${player.characterId}/viewport?radius=6`),
    ]);
    const position = state.json?.position;
    if (!position) return;
    await act(player, position, new Map((view.json?.tiles ?? []).map((t) => [`${t.coord.q},${t.coord.r}`, t])));
  }
}

function report(enrolled, target) {
  const http = { p50: percentile(stats.http, 50), p95: percentile(stats.http, 95), p99: percentile(stats.http, 99) };
  const late = { p50: percentile(stats.eventLate, 50), p95: percentile(stats.eventLate, 95), max: percentile(stats.eventLate, 100) };
  console.log(`\n=== Degrau: ${target} jogadores ===`);
  console.log(`jogadores: ${enrolled}/${target} · duração: ${SECONDS}s · requisições: ${stats.http.length} (${(stats.http.length / SECONDS).toFixed(1)}/s)`);
  console.log(`coletas: ${stats.gathers} · movimentos: ${stats.moves} · eventos recebidos: ${stats.eventLate.length} · sem evento (timeout): ${stats.timeouts}`);
  console.log(`autenticação ms (scrypt N=2^17, rajada)   p50 ${percentile(stats.auth, 50).toFixed(0)} · p95 ${percentile(stats.auth, 95).toFixed(0)} · máx ${percentile(stats.auth, 100).toFixed(0)}`);
  console.log(`HTTP de jogo ms   p50 ${http.p50.toFixed(1)} · p95 ${http.p95.toFixed(1)} · p99 ${http.p99.toFixed(1)}`);
  console.log(`atraso do evento ms (após o prometido)   p50 ${late.p50} · p95 ${late.p95} · máx ${late.max}`);
  console.log('respostas:', Object.fromEntries([...stats.status.entries()].sort()));
  const routeViolations = [];
  for (const [route, times] of [...stats.routes.entries()].sort()) {
    const p95 = percentile(times, 95);
    const budget = BUDGET.routes?.[route]?.p95Ms;
    console.log(`  ${route.padEnd(48)} n ${String(times.length).padStart(6)} · p50 ${percentile(times, 50).toFixed(1).padStart(6)} · p95 ${p95.toFixed(1).padStart(6)} · p99 ${percentile(times, 99).toFixed(1).padStart(6)} ms${budget ? ` (orçamento ${budget})` : ''}`);
    if (budget && p95 > budget) routeViolations.push(`${route} p95 ${p95.toFixed(0)} ms > ${budget}`);
  }
  const violations = [
    ...routeViolations,
    stats.serverErrors > 0 ? `${stats.serverErrors} respostas 5xx` : null,
    stats.timeouts > 0 ? `${stats.timeouts} jobs sem evento` : null,
    http.p95 > BUDGET.httpP95Ms ? `HTTP p95 ${http.p95.toFixed(0)} ms > ${BUDGET.httpP95Ms}` : null,
    late.p95 > BUDGET.eventLateP95Ms ? `atraso p95 ${late.p95} ms > ${BUDGET.eventLateP95Ms}` : null,
  ].filter(Boolean);
  console.log(violations.length === 0 ? 'CARGA OK (orçamentos respeitados)' : `CARGA FALHOU: ${violations.join('; ')}`);
  return violations.length === 0;
}

const ENROLL_BATCH = Math.max(1, Number(process.env.ENROLL_BATCH ?? 25));

async function enrollAll(target) {
  const players = [];
  for (let i = 0; i < target; i += ENROLL_BATCH) {
    const size = Math.min(ENROLL_BATCH, target - i);
    const results = await Promise.allSettled(Array.from({ length: size }, (_, k) => enroll(i + k)));
    for (const r of results) if (r.status === 'fulfilled') players.push(r.value);
  }
  return players;
}

let allOk = true;
for (const target of STEPS) {
  stats = emptyStats();
  const players = await enrollAll(target);
  const until = Date.now() + SECONDS * 1_000;
  await Promise.all(players.map((p) => play(p, until)));
  for (const p of players) p.ws.close();
  if (!report(players.length, target) || players.length !== target) allOk = false;
}
process.exit(allOk ? 0 : 1);
