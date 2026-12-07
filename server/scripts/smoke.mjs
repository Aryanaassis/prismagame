#!/usr/bin/env node
/**
 * Smoke ponta a ponta contra um servidor no ar (dev ou Docker Compose).
 * Uso: node scripts/smoke.mjs [baseUrl] [origin] [wsUrl]
 * (wsUrl: quando a API passa por um proxy HTTP — ex.: Next em :9002 — e o WebSocket vai direto ao servidor.)
 * Caminho: registro → login → WebSocket → criar personagem → coletar → ACTION_STARTED/COMPLETED.
 */
import { randomBytes } from 'crypto';
import WebSocket from 'ws';

const base = process.argv[2] ?? 'http://127.0.0.1:8080';
const origin = process.argv[3] ?? 'http://localhost:9002';
const wsUrl = process.argv[4] ?? base.replace(/^http/, 'ws') + '/v1/events';
const fail = (msg) => {
  console.error(`SMOKE FALHOU: ${msg}`);
  process.exit(1);
};
const step = (msg) => console.log(`✓ ${msg}`);

async function call(method, path, body, cookie) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    fail(`${method} ${path}: resposta não é JSON (HTTP ${res.status})`);
  }
  return { status: res.status, json, setCookie: res.headers.getSetCookie() };
}

const suffix = randomBytes(4).toString('hex');
const email = `smoke-${suffix}@example.test`;
const password = `senha-de-smoke-${suffix}`;

// Atrás de proxy (wsUrl explícito), só /v1/* é encaminhado: a checagem de vida usa o catálogo público.
const proxied = process.argv[4] !== undefined;
const health = await call('GET', proxied ? '/v1/catalog' : '/healthz');
if (health.status !== 200) fail(`${proxied ? 'catálogo' : 'healthz'} ${health.status}`);
step(proxied ? `catálogo via proxy (${health.json.resources.length} recursos)` : 'healthz');

const reg = await call('POST', '/v1/accounts', { email, password });
if (reg.status !== 201) fail(`registro ${reg.status} ${JSON.stringify(reg.json)}`);
step('registro');

const login = await call('POST', '/v1/sessions', { email, password });
const cookie = login.setCookie.map((c) => c.split(';')[0]).find((c) => c.startsWith('prismma_session='));
if (login.status !== 200 || !cookie) fail(`login ${login.status}`);
step('login (cookie de sessão)');

const events = [];
const ws = new WebSocket(wsUrl, { headers: { cookie, origin } });
ws.on('message', (data) => events.push(JSON.parse(String(data))));
await new Promise((resolve, reject) => {
  ws.once('open', resolve);
  ws.once('unexpected-response', (_q, r) => reject(new Error(`WS HTTP ${r.statusCode}`)));
  ws.once('error', reject);
}).catch((e) => fail(e.message));
step('WebSocket autenticado');

const created = await call('POST', '/v1/characters', { name: `Smoke ${suffix.replace(/\d/g, 'x')}` }, cookie);
if (created.status !== 201) fail(`criar personagem ${created.status} ${JSON.stringify(created.json)}`);
const { characterId } = created.json;
step(`personagem ${characterId}`);

const started = await call('POST', `/v1/characters/${characterId}/actions/gather`, { resourceId: 'wood', target: { q: 0, r: 0 } }, cookie);
if (started.status !== 202) fail(`coleta ${started.status} ${JSON.stringify(started.json)}`);
const { jobId, completesAt } = started.json;
step(`coleta iniciada (conclui em ${completesAt - Date.now()} ms)`);

const busy = await call('POST', `/v1/characters/${characterId}/actions/gather`, { resourceId: 'wood', target: { q: 0, r: 0 } }, cookie);
if (busy.status !== 409) fail(`segunda ação deveria ser 409, foi ${busy.status}`);
step('segunda ação recusada (BUSY)');

const deadline = completesAt + 15_000;
while (Date.now() < deadline && !events.some((e) => e.jobId === jobId && e.type !== 'ACTION_STARTED')) {
  await new Promise((r) => setTimeout(r, 100));
}
const types = events.filter((e) => e.jobId === jobId).map((e) => e.type);
if (!types.includes('ACTION_STARTED')) fail(`sem ACTION_STARTED (${JSON.stringify(types)})`);
const done = events.find((e) => e.jobId === jobId && e.type === 'ACTION_COMPLETED');
if (!done) fail(`sem ACTION_COMPLETED (${JSON.stringify(events)})`);
if (Date.now() < completesAt - 50) fail('concluiu antes do horário calculado pelo servidor');
step(`ACTION_COMPLETED: ${JSON.stringify(done.payload)}`);

async function waitFor(jobId, until) {
  while (Date.now() < until && !events.some((e) => e.jobId === jobId && e.type !== 'ACTION_STARTED')) await new Promise((r) => setTimeout(r, 100));
  return events.find((e) => e.jobId === jobId && e.type !== 'ACTION_STARTED');
}

const state = await call('GET', `/v1/characters/${characterId}`, undefined, cookie);
if (state.status !== 200 || !(state.json.inventory.wood >= 1) || state.json.activeJob !== null) fail(`estado ${state.status} ${JSON.stringify(state.json)}`);
step(`estado: inventário ${JSON.stringify(state.json.inventory)}, ${state.json.inventoryWeightCurrent}/${state.json.inventoryWeightMax} g`);

const vp = await call('GET', `/v1/characters/${characterId}/viewport?radius=2`, undefined, cookie);
if (vp.status !== 200 || vp.json.tiles.length !== 19) fail(`viewport ${vp.status} (${vp.json?.tiles?.length} tiles)`);
step(`viewport raio 2: ${vp.json.tiles.length} hexágonos`);

const move = await call('POST', `/v1/characters/${characterId}/actions/move`, { target: { q: 1, r: 0 } }, cookie);
if (move.status !== 202) fail(`movimento ${move.status} ${JSON.stringify(move.json)}`);
const moved = await waitFor(move.json.jobId, move.json.completesAt + 15_000);
if (moved?.type !== 'ACTION_COMPLETED') fail(`movimento não concluiu: ${JSON.stringify(moved)}`);
const after = await call('GET', `/v1/characters/${characterId}`, undefined, cookie);
if (after.json.position.q !== 1 || after.json.position.r !== 0) fail(`posição ${JSON.stringify(after.json.position)}`);
step('movimento ao vizinho (1,0) concluído');

// LGPD art. 18: portabilidade e eliminação (por último: destrói a conta do smoke).
const exported = await call('GET', '/v1/accounts/me/export', undefined, cookie);
if (exported.status !== 200 || exported.json.account.email !== email || exported.json.characters.length !== 1) fail(`exportação ${exported.status}`);
step(`exportação dos dados: conta + ${exported.json.characters.length} personagem`);
const wrong = await call('DELETE', '/v1/accounts/me', { password: 'senha errada do smoke' }, cookie);
if (wrong.status !== 403) fail(`exclusão com senha errada deveria ser 403: ${wrong.status}`);
const erased = await call('DELETE', '/v1/accounts/me', { password }, cookie);
if (erased.status !== 204) fail(`exclusão ${erased.status}`);
const gone = await call('GET', '/v1/characters', undefined, cookie);
const relogin = await call('POST', '/v1/sessions', { email, password });
if (gone.status !== 401 || relogin.status !== 401) fail(`conta excluída ainda acessível (${gone.status}/${relogin.status})`);
step('exclusão da conta: senha errada recusada; sessão e login mortos');

ws.close();
console.log('SMOKE OK');
process.exit(0);
