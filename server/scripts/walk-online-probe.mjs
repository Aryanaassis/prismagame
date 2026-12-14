/**
 * Experimento: um passo de caminhada com o jogador ONLINE (WebSocket aberto e vivo) — o passo é cancelado?
 * Cria a conta, abre a conexão de eventos, confirma no banco que is_online = true, e só então move.
 * Ref: docs/central-system.md §5; diagnóstico de 13/12/2026.
 */
import WebSocket from 'ws';
import pg from 'pg';

const base = process.argv[2] ?? 'http://127.0.0.1:8080';
const origin = process.argv[3] ?? 'http://localhost:9002';
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:55432/prismma_test';

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 2 });
const ip = '10.99.7.7';

async function call(method, path, body, cookie) {
  const headers = { 'x-forwarded-for': ip };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null, setCookie: res.headers.getSetCookie() };
}

async function isOnline(characterId) {
  const { rows } = await pool.query('SELECT is_online FROM characters WHERE id = $1', [characterId]);
  return rows[0]?.is_online;
}

async function jobStatus(jobId) {
  const { rows } = await pool.query('SELECT status, q_coord, r_coord FROM action_jobs WHERE id = $1', [jobId]);
  return rows[0];
}

async function events(characterId) {
  const { rows } = await pool.query(
    "SELECT event_type, payload FROM event_outbox WHERE character_id = $1 AND event_type LIKE 'ACTION_%' ORDER BY occurred_at",
    [characterId],
  );
  return rows;
}

const tag = Date.now().toString(36);
const credentials = { email: `onl-${tag}@example.test`, password: `senha-de-onl-${tag}` };
await call('POST', '/v1/accounts', credentials);
const login = await call('POST', '/v1/sessions', credentials);
const cookie = login.setCookie.map((c) => c.split(';')[0]).find((c) => c.startsWith('prismma_session='));

const nome = `Andarilho ${tag.replace(/[0-9]/g, '').slice(0, 8) || 'Zeta'}`;
const created = await call('POST', '/v1/characters', { name: nome }, cookie);
const characterId = created.json?.characterId;
console.log('personagem', created.status, nome, characterId);

// 1. Abre a conexão de eventos e espera ela estar realmente aberta.
const ws = new WebSocket(base.replace(/^http/, 'ws') + '/v1/events', { headers: { cookie, origin, 'x-forwarded-for': ip } });
const received = [];
ws.on('message', (data) => received.push(JSON.parse(String(data))));
await new Promise((resolve, reject) => {
  ws.once('open', resolve);
  ws.once('error', reject);
});
console.log('ws aberto');

// 2. A presença é gravada de forma assíncrona pelo gateway: confere no banco antes de mover.
for (let i = 0; i < 20; i++) {
  if (await isOnline(characterId)) break;
  await new Promise((r) => setTimeout(r, 100));
}
console.log('is_online antes de mover:', await isOnline(characterId));

// 3. Move um hex e acompanha.
const move = await call('POST', `/v1/characters/${characterId}/actions/move`, { target: { q: 20, r: 18 } }, cookie);
console.log('move', move.status, JSON.stringify(move.json));
await new Promise((r) => setTimeout(r, 6000));

const job = await jobStatus(move.json.jobId);
console.log('job:', JSON.stringify(job));
console.log('is_online depois:', await isOnline(characterId));
const state = await call('GET', `/v1/characters/${characterId}`, undefined, cookie);
console.log('posição:', JSON.stringify(state.json?.position));
console.log('eventos no banco:');
for (const e of await events(characterId)) console.log('  ', e.event_type, JSON.stringify(e.payload));
console.log('eventos recebidos no ws:', received.map((e) => e.type).join(', ') || '(nenhum)');

ws.close();
await pool.end();
