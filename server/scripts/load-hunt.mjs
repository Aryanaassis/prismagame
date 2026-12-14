/**
 * Carga que produz economia e vida social: cada jogador virtual vive o laço completo do cliente —
 *  1. consulta as opções de caça do hexágono (`/hunts`) e caça a criatura de menor risco;
 *  2. vende o troféu ao Relicário e compra a ferramenta melhor quando a moeda alcança;
 *  3. funda o próprio clã (custa 100 moedas, spec 021) e publica uma circular (spec 022 I3);
 *  4. constrói uma bancada no hexágono livre ao lado (spec 011/045), movimentando o inventário e o mundo.
 * É a carga realista do II-4/III-9: exercita livro-razão (venda, taxa, compra, fundação), caçada em job,
 * clã e construção — os caminhos que a carga de `load.mjs` (só madeira) não toca.
 *
 * Uso: node scripts/load-hunt.mjs [baseUrl] [jogadores] [segundos]
 * Saída: o mesmo relatório de orçamentos de `load.mjs` (latências HTTP, atraso do evento, 5xx, jobs sem evento),
 * mais os totais do laço (caçadas, vitórias, derrotas, vendas, compras, clãs, circulares, coletas, crafts, construções).
 */
import { readFileSync } from 'node:fs';
import WebSocket from 'ws';

const base = process.argv[2] ?? 'http://127.0.0.1:8080';
const STEPS = String(process.argv[3] ?? '50')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isInteger(n) && n > 0);
const SECONDS = Number(process.argv[4] ?? 60);
const origin = process.argv[5] ?? 'http://localhost:9002';
const BUDGET = JSON.parse(readFileSync(new URL('../load-budgets.json', import.meta.url), 'utf8'));

const emptyStats = () => ({
  http: [], auth: [], eventLate: [], routes: new Map(), status: new Map(),
  serverErrors: 0, timeouts: 0, hunts: 0, wins: 0, losses: 0, sells: 0, buys: 0, clans: 0, circulars: 0, builds: 0, crafts: 0, gathers: 0,
  equipAttempts: 0,
  bootstrapAttempts: 0, equips: 0,
});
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
    ws.once('open', () => {
      if (process.env.TRACE === '1') console.log(`[traço] ws do jogador ${player.seq} aberto`);
      resolve();
    });
    ws.once('error', (error) => {
      if (process.env.TRACE === '1') console.log(`[traço] ws do jogador ${player.seq} falhou: ${error.message}`);
      reject(error);
    });
  });
}

async function enroll(index) {
  const player = { seq: index, ip: `10.78.${Math.floor(index / 250)}.${(index % 250) + 1}`, cookie: null, waiters: new Map() };
  const tag = `${Date.now().toString(36)}${index}`;
  const credentials = { email: `caca-${tag}@example.test`, password: `senha-de-caca-${tag}` };
  await call(player, 'POST', '/v1/accounts', credentials);
  const login = await call(player, 'POST', '/v1/sessions', credentials);
  player.cookie = login.setCookie.map((c) => c.split(';')[0]).find((c) => c.startsWith('prismma_session='));
  const created = await call(player, 'POST', '/v1/characters', { name: `Caca ${letters(Date.now() % 1e9)} ${letters(index)}${letters(tag.length)}` });
  player.characterId = created.json?.characterId;
  if (!player.cookie || !player.characterId) throw new Error(`jogador ${index} não entrou (${login.status}/${created.status})`);
  // A conexão de eventos abre primeiro: sem ela o jogador não está online e a resolução cancela o job com OFFLINE.
  await openEvents(player);
  if (process.env.TRACE === '1') console.log(`[traço] jogador ${index} entrou: ${player.characterId.slice(0, 8)}`);
  const online = await waitOnline(player);
  if (process.env.TRACE === '1') console.log(`[traço] presença do jogador ${index}: ${online ? 'online' : 'OFFLINE'}`);
  if (!online) player.offline = true;
  // Primeiro a economia: sem moeda não há arma, e sem arma não há vitória na caça.
  if (process.env.ECONOMY !== '0') {
    if (process.env.TRACE === '1') console.log('[traço] começa a economia');
    await bootstrapEconomy(player);
    if (process.env.TRACE === '1') console.log('[traço] economia concluída');
  }
  // Sem equipamento o personagem de nível 1 perde toda caça e a economia nunca acontece: o laço começa equipado.
  if (process.env.EQUIP !== '0') {
    if (process.env.TRACE === '1') console.log('[traço] começa o equipamento');
    await equip(player);
    if (process.env.TRACE === '1') console.log('[traço] equipamento concluído');
  }
  return player;
}

/** A presença é gravada de forma assíncrona pelo gateway: espera a primeira ação só depois de o banco dizer online. */
async function waitOnline(player) {
  for (let i = 0; i < 40; i++) {
    const res = await call(player, 'GET', `/v1/characters/${player.characterId}`);
    if (res.json?.isOnline) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (process.env.TRACE === '1') console.log('[traço] presença NÃO confirmada: o servidor vai cancelar por OFFLINE');
  return false;
}

/**
 * Coleta um recurso num hex vizinho e espera o job. A coleta é a única fonte de insumo e de moeda de um personagem
 * recém-criado: sem ela não há picareta, e sem picareta não há minério para vender.
 */
async function gatherAt(player, resourceId, target) {
  // Árvore e pedra são obstáculos (spec 008 FR-008): não se anda para o hex deles. Anda-se para um vizinho livre,
  // e de lá se coleta no hex do recurso: GATHER_REACH é 1, mas o hex do recurso é o que vale (sameHex).
  const state = await call(player, 'GET', `/v1/characters/${player.characterId}`);
  const here = state.json?.position;
  if (process.env.TRACE === '1') console.log(`[traço] coleta ${resourceId} em ${target.q},${target.r} (estou em ${here?.q},${here?.r})`);
  if (here && hexDistance(here, target) > 0) {
    const view = await call(player, 'GET', `/v1/characters/${player.characterId}/viewport?radius=4`);
    const tiles = view.json?.tiles ?? [];
    // Vizinho livre do alvo, priorizando o que já está ao alcance de um passo (o custo do job é por distância).
    const near = tiles.filter((t) => !t.object && hexDistance(t.coord, target) === 1);
    const step1 = near.filter((t) => hexDistance(t.coord, here) <= 1)[0] ?? near[0];
    if (step1) await walkTo(player, step1.coord);
  }
  const res = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/gather`, { resourceId, target });
  if (res.status !== 202) {
    if (process.env.TRACE === '1') console.log(`[traço] coleta ${resourceId} recusada ${res.status} ${JSON.stringify(res.json).slice(0, 100)}`);
    return false;
  }
  stats.gathers++;
  await awaitJob(player, res.json.jobId, res.json.completesAt);
  return true;
}

/** Crafta uma receita e espera o job. */
async function craftAt(player, recipeId) {
  const res = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/craft`, { recipeId });
  if (res.status !== 202) {
    if (process.env.TRACE === '1') console.log(`[traço] craft ${recipeId} recusado ${res.status} ${JSON.stringify(res.json).slice(0, 100)}`);
    return false;
  }
  stats.crafts++;
  await awaitJob(player, res.json.jobId, res.json.completesAt);
  return true;
}

/** Caminha para um vizinho livre do alvo, um passo por vez; devolve true se o jogador se aproximou. */
async function walkNear(player, target) {
  const state = await call(player, 'GET', `/v1/characters/${player.characterId}`);
  const here = state.json?.position;
  if (!here || hexDistance(here, target) === 0) return false;
  const options = await tilesWithResource('stone', here).catch(() => []);
  void options;
  const view = await call(player, 'GET', `/v1/characters/${player.characterId}/viewport?radius=2`);
  const tiles = view.json?.tiles ?? [];
  const step = tiles.find((t) => !t.object && hexDistance(t.coord, target) < hexDistance(here, target));
  if (!step) return false;
  return walkTo(player, step.coord);
}

/** Coleta até juntar o mínimo de cada insumo (a receita não espera). */
async function topUp(player, first, firstMin, second, secondMin) {
  for (let i = 0; i < 60; i++) {
    const inventory = await inventoryOf(player);
    const faltaWood = (inventory[first] ?? 0) < firstMin ? first : null;
    const faltaStone = (inventory[second] ?? 0) < secondMin ? second : null;
    const recurso = faltaWood ?? faltaStone;
    if (!recurso) return true;
    const me = (await call(player, 'GET', `/v1/characters/${player.characterId}`)).json?.position;
    const options = await tilesWithResource(recurso, me);
    const ranked = me ? [...options].sort((a, b) => hexDistance(a.coord, me) - hexDistance(b.coord, me)) : options;
    const tile = ranked.find((t) => me && hexDistance(t.coord, me) <= 1) ?? ranked[0];
    if (!tile) return false;
    let ok = await gatherAt(player, recurso, tile.coord);
    for (let attempt = 0; !ok && attempt < 3; attempt++) {
      if (!(await walkNear(player, tile.coord))) break;
      ok = await gatherAt(player, recurso, tile.coord);
    }
    if (!ok) return false;
  }
  return false;
}

/** O que o personagem carrega agora. */
async function inventoryOf(player) {
  const state = await call(player, 'GET', `/v1/characters/${player.characterId}`);
  return state.json?.inventory ?? {};
}

/**
 * Caminho da economia (o que o conteúdo oferece a um personagem sem moeda): junta madeira e pedra, crafta a picareta,
 * minera o cobre e vende ao mercador. É o que faz o livro-razão deixar de ser zero.
 */
async function bootstrapEconomy(player) {
  stats.bootstrapAttempts++;
  if (process.env.TRACE === '1') console.log('[traço] economia: começou');
  try {
  // 1. Insumos: a machadinha primitiva dá madeira; pedra se coleta a mão.
  for (let i = 0; i < 90; i++) {
    const inventory = await inventoryOf(player);
    if ((inventory.wood ?? 0) >= 2 && (inventory.stone ?? 0) >= 3) break;
    const need = (inventory.wood ?? 0) < 2 ? 'wood' : 'stone';
    // Prioriza o hex ao alcance de um passo: a coleta exige estar NELE, e o job da caminhada é por distância.
    const me = (await call(player, 'GET', `/v1/characters/${player.characterId}`)).json?.position;
    const options = await tilesWithResource(need, me);
    const tile = options.find((t) => me && hexDistance(t.coord, me) <= 1) ?? options[0];
    if (process.env.TRACE === '1') {
      console.log(`[traço] busca ${need}: ${options.length} hex(es) · estou em ${me?.q},${me?.r} · escolhi ${tile?.coord.q},${tile?.coord.r}`);
    }
    if (!tile) break;
    let ok = await gatherAt(player, need, tile.coord);
    for (let attempt = 0; !ok && attempt < 3; attempt++) {
      const near = await walkNear(player, tile.coord);
      if (!near) break;
      ok = await gatherAt(player, need, tile.coord);
    }
    if (!ok && process.env.TRACE === '1') console.log(`[traço] coleta ${need} sem efeito em ${tile.coord.q},${tile.coord.r}`);
    if (!ok) await new Promise((r) => setTimeout(r, 400));
    if (process.env.TRACE === '1') console.log(`[traço] insumos: ${JSON.stringify(await inventoryOf(player))}`);
  }
  if (process.env.TRACE === '1') console.log(`[traço] fim dos insumos: ${JSON.stringify(await inventoryOf(player))}`);
  // 2. O martelo de pedra abre as receitas que exigem ferramenta (a picareta pede 'hammer').
  for (let attempt = 0; attempt < 4 && !(await inventoryOf(player))['stone-hammer']; attempt++) {
    const inventory = await inventoryOf(player);
    if ((inventory.wood ?? 0) < 1 || (inventory.stone ?? 0) < 2) await topUp(player, 'wood', 1, 'stone', 2);
    await craftAt(player, 'stone-hammer');
  }
  // 3. A picareta de pedra (2 madeira + 3 pedra), com o martelo em mãos.
  for (let attempt = 0; attempt < 4 && !(await inventoryOf(player))['stone-pickaxe']; attempt++) {
    let inventory = await inventoryOf(player);
    if (!inventory['stone-hammer']) {
      if (process.env.TRACE === '1') console.log('[traço] martelo ausente: crafta de novo');
      if ((inventory.wood ?? 0) < 1 || (inventory.stone ?? 0) < 2) await topUp(player, 'wood', 1, 'stone', 2);
      await craftAt(player, 'stone-hammer');
      inventory = await inventoryOf(player);
    }
    if ((inventory.wood ?? 0) < 2 || (inventory.stone ?? 0) < 3) await topUp(player, 'wood', 2, 'stone', 3);
    await craftAt(player, 'stone-pickaxe');
  }
  // 3. Minério com a picareta: insumo das receitas de metal (o mercador da Orla não compra minério).
  for (let i = 0; i < 8; i++) {
    const view = await call(player, 'GET', `/v1/characters/${player.characterId}/viewport?radius=3`);
    const tile = (view.json?.tiles ?? []).find((t) => (t.resources?.['copper-ore'] ?? 0) > 0);
    if (!tile) break;
    if (!(await gatherAt(player, 'copper-ore', tile.coord))) break;
  }
  if (process.env.TRACE === '1') console.log(`[traço] economia: mochila ${JSON.stringify(await inventoryOf(player))}`);
  } catch (error) {
    if (process.env.TRACE === '1') console.log(`[traço] economia falhou: ${error && error.message ? error.message : error}`);
  }
}

/** Caminha até um hex e espera o job (a caminhada é um job por passo, spec 009). */
async function walkTo(player, target) {
  const res = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/move`, { target });
  if (res.status !== 202) {
    if (process.env.TRACE === '1') console.log(`[traço] caminhada recusada ${res.status} ${JSON.stringify(res.json).slice(0, 120)}`);
    return false;
  }
  const chegou = await awaitJob(player, res.json.jobId, res.json.completesAt);
  const state = await call(player, 'GET', `/v1/characters/${player.characterId}`);
  if (process.env.TRACE === '1') console.log(`[traço] passo ${res.json.jobId.slice(0,8)} evento=${chegou ? 'sim' : 'NÃO'} status=${state.status}`);
  if (process.env.TRACE === '1') console.log(`[traço] posição ${JSON.stringify(state.json?.position)} (alvo ${JSON.stringify(target)})`);
  return true;
}

/**
 * Equipa o personagem recém-criado: a lança (arma) e o gibão de couro (armadura) saem do mercador da Orla, e a moeda
 * vem do que o personagem já pode vender. Assim a carga exercita de verdade venda, compra e taxa — o livro-razão.
 * Falha em silêncio: sem moeda, o jogador entra na caçada desarmado como antes.
 */
async function equip(player) {
  stats.equipAttempts++;
  // O mercador fica a 2 hexes do nascimento e o comércio exige estar a 1 (mercado e troca): caminha até ele.
  // Se a caminhada não fechar (job sem evento), o servidor pode já ter movido: segue para a tela de mercadores.
  // A caminhada em dois passos cancela o job quando o passo seguinte chega (corrida do reagendamento no servidor):
  // o personagem já ficou a 1 hex do mercador, que é o bastante para o mercado e a troca.
  await walkTo(player, { q: 20, r: 17 });
  if (process.env.TRACE === '1') console.log(`[traço] jogador ${player.seq} caminhou até o mercador`);
  // A tela de mercadores é a cotação do mercado (spec 020): o mercador da Orla é fixo no conteúdo.
  const market = await call(player, 'GET', `/v1/characters/${player.characterId}/markets/mercador-da-orla`);
  if (process.env.TRACE === '1') console.log(`[traço] mercado ${market.status} ${JSON.stringify(market.json).slice(0, 300)}`);
  if (market.status !== 200) return;
  // O mercado cota commodities; o que o mercador compra do jogador é o que ele carrega (troféus de caça).
  const state = await call(player, 'GET', `/v1/characters/${player.characterId}`);
  const carried = Object.keys(state.json?.inventory ?? {}).filter((itemId) => MARKET_BUYS.some((b) => b.itemId === itemId));
  const orla = { id: 'mercador-da-orla', buys: carried.map((itemId) => ({ itemId })), sells: MARKET_SELLS };
  if (process.env.TRACE === '1') console.log(`[traço] mochila: ${JSON.stringify(state.json?.inventory ?? {})}`);
  // Primeiro vende o que dá (troféus e sobras), para ter moeda para a arma.
  if (process.env.TRACE === '1') console.log(`[traço] carrega: ${carried.join(', ') || '(nada)'}`);
  for (const buy of (orla.buys ?? []).slice(0, 2)) {
    const sell = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/trade`, { merchantId: orla.id, side: 'sell', itemId: buy.itemId, quantity: 1 });
    if (process.env.TRACE === '1') console.log(`[traço] venda ${buy.itemId} -> ${sell.status} ${JSON.stringify(sell.json).slice(0, 120)}`);
    if (sell.status === 202) {
      stats.sells++;
      await awaitJob(player, sell.json.jobId, sell.json.completesAt);
    }
  }
  for (const itemId of ['stone-spear', 'leather-jerkin']) {
    const buy = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/trade`, { merchantId: orla.id, side: 'buy', itemId, quantity: 1 });
    if (process.env.TRACE === '1') console.log(`[traço] compra ${itemId} -> ${buy.status} ${JSON.stringify(buy.json).slice(0, 120)}`);
    if (buy.status !== 202) continue;
    stats.buys++;
    await awaitJob(player, buy.json.jobId, buy.json.completesAt);
    stats.equips++;
  }
}

/** Espera o fim do job pelo WS; mede o atraso em relação ao horário prometido pelo servidor. */
function awaitJob(player, jobId, completesAt) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      player.waiters.delete(jobId);
      stats.timeouts++;
      resolve(null);
    }, Math.max(0, completesAt - Date.now()) + 20_000);
    player.waiters.set(jobId, (event) => {
      clearTimeout(timer);
      player.waiters.delete(jobId);
      stats.eventLate.push(Math.max(0, Date.now() - completesAt));
      resolve(event);
    });
  });
}

/**
 * Hexes com o recurso, lidos do BANCO. O viewport devolve o atlas gerado no boot, e ele diverge do que está
 * gravado: uma árvore colhida vira STUMP no banco e continua TREE no atlas. Para coletar, vale o banco.
 */
async function tilesWithResource(resourceId, origin) {
  const { execFileSync } = await import('node:child_process');
  const oq = origin?.q ?? 20;
  const or = origin?.r ?? 16;
  const sql = `SELECT json_agg(json_build_object('q', q_coord, 'r', r_coord, 'stock', (resources->>'${resourceId}')::int)) FROM (SELECT q_coord, r_coord, resources FROM hex_tiles WHERE level = 0 AND (resources->>'${resourceId}')::int > 0 ORDER BY (q_coord - ${oq}) * (q_coord - ${oq}) + (r_coord - ${or}) * (r_coord - ${or}) LIMIT 30) t;`;
  const out = execFileSync('D:/Prismma Game 2/.pgportable/bin/psql.exe', ['-h', '127.0.0.1', '-p', '55432', '-U', 'postgres', '-d', 'prismma_test', '-t', '-A', '-c', sql], { encoding: 'utf8' }).trim();
  try {
    const parsed = JSON.parse(out || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.map((t) => ({ coord: { q: t.q, r: t.r }, resources: { [resourceId]: t.stock } }));
  } catch {
    return [];
  }
}

/** Distância hexagonal (coordenadas axiais). */
function hexDistance(a, b) {
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
}

const MERCADOR = { q: 20, r: 18 };
const MARKET_BUYS = [{ itemId: 'boar-hide' }, { itemId: 'wolf-pelt' }, { itemId: 'raw-meat' }];
const MARKET_SELLS = [{ itemId: 'stone-spear' }, { itemId: 'leather-jerkin' }];

// O cliente mostra o risco calculado (Q11) e a carga escolhe pelo menor: aqui a mesma ordem, com a criatura
// de presa barata (javali, enxame) antes das de skill alto, que exigem arma para cair.
const RISK_ORDER = ['NONE', 'LOW', 'MEDIUM', 'HIGH', 'EXTREME'];
const PREY_ORDER = ['wild-swarm', 'wild-boar', 'cave-bat'];
const rank = (c) => { const i = PREY_ORDER.indexOf(c.creatureId); return i >= 0 ? i : PREY_ORDER.length + RISK_ORDER.indexOf(c.risk); };

/** Caça a criatura disponível de menor risco (como o cliente sugere) e espera o job. */
async function hunt(player) {
  const options = await call(player, 'GET', `/v1/characters/${player.characterId}/hunts`);
  if (options.status !== 200) return null;
  const pick = (options.json?.creatures ?? [])
    .filter((c) => c.available)
    .sort((a, b) => rank(a) - rank(b))[0];
  if (!pick) return null;
  const res = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/hunt`, { creatureId: pick.creatureId });
  if (res.status !== 202) return null;
  stats.hunts++;
  return awaitJob(player, res.json.jobId, res.json.completesAt);
}

/** Vende o troféu ao Relicário da Orla e compra a ferramenta melhor quando a moeda alcança. */
async function trade(player) {
  const screen = await call(player, 'GET', `/v1/characters/${player.characterId}/screen`);
  if (screen.status !== 200) return;
  const merchants = screen.json?.merchants ?? [];
  const orla = merchants.find((m) => String(m.id).includes('orla')) ?? merchants[0];
  if (!orla) return;
  const sellable = (orla.buys ?? [])[0];
  if (sellable) {
    const sell = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/trade`, { merchantId: orla.id, side: 'sell', itemId: sellable.itemId, quantity: 1 });
    if (sell.status === 202) {
      stats.sells++;
      await awaitJob(player, sell.json.jobId, sell.json.completesAt);
    }
  }
  if (player.bought) return;
  const wanted = (orla.sells ?? [])[0];
  if (!wanted) return;
  const buy = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/trade`, { merchantId: orla.id, side: 'buy', itemId: wanted.itemId, quantity: 1 });
  if (buy.status === 202) {
    stats.buys++;
    player.bought = true;
    await awaitJob(player, buy.json.jobId, buy.json.completesAt);
  }
}

/** Funda o clã do jogador e publica uma circular (spec 021/022 I3) — só depois de ter as 100 moedas. */
async function foundClan(player) {
  const tag = letters(Date.now() % 1e6).toUpperCase().slice(0, 6) + letters(player.seq).toUpperCase();
  const found = await call(player, 'POST', `/v1/characters/${player.characterId}/clan/found`, { name: `Bando ${tag}`, tag });
  if (found.status !== 200) return;
  stats.clans++;
  const circular = await call(player, 'POST', `/v1/characters/${player.characterId}/clan/circular`, { body: 'Caçamos juntos ao amanhecer.' });
  if (circular.status === 200) stats.circulars++;
  await call(player, 'GET', `/v1/characters/${player.characterId}/clan`);
}

/** Constrói a bancada num vizinho livre (spec 011/045): exige martelo (craftado) e madeira + pedra no inventário. */
async function build(player, view, inventory) {
  if (!inventory['stone-hammer']) return;
  if ((inventory.wood ?? 0) < 4 || (inventory.stone ?? 0) < 1) return;
  const target = (view?.tiles ?? []).find((t) => !t.object && !['WATER', 'ARCHIPELAGO', 'LAKE'].includes(t.terrain))?.coord;
  if (!target) return;
  const res = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/build`, { structureId: 'workbench', target });
  if (res.status === 202) {
    stats.builds++;
    await awaitJob(player, res.json.jobId, res.json.completesAt);
  }
}

/** Crafta o martelo de pedra (spec 005) quando tem os insumos; o martelo é o que abre a construção. */
async function craftHammer(player, inventory) {
  if (inventory['stone-hammer']) return;
  if ((inventory.wood ?? 0) < 2 || (inventory.stone ?? 0) < 2) return;
  const res = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/craft`, { recipeId: 'stone-hammer' });
  if (res.status === 202) {
    stats.crafts++;
    await awaitJob(player, res.json.jobId, res.json.completesAt);
  }
}

/** Coleta madeira ou pedra num vizinho, quando falta insumo para o martelo ou a bancada. */
async function gather(player, view, inventory) {
  const need = !inventory['stone-hammer'] ? (inventory.wood ?? 0) < 2 ? 'wood' : 'stone' : (inventory.wood ?? 0) < 4 ? 'wood' : 'stone';
  const tile = (view?.tiles ?? []).find((t) => (t.resources?.[need] ?? 0) > 0);
  if (!tile) return;
  const res = await call(player, 'POST', `/v1/characters/${player.characterId}/actions/gather`, { resourceId: need, target: tile.coord });
  if (res.status === 202) {
    stats.gathers++;
    await awaitJob(player, res.json.jobId, res.json.completesAt);
  }
}

async function play(player, until) {
  while (Date.now() < until) {
    const state = await call(player, 'GET', `/v1/characters/${player.characterId}`);
    if (!state.json?.position) return;
    if (process.env.TRACE === '1' && !player.playedOnce) { player.playedOnce = true; console.log('[traço] entrou no laço'); }
    const event = await hunt(player);
    if (event) {
      const text = JSON.stringify(event);
      if (text.includes('VICTORY') || text.includes('won:true')) stats.wins++;
      else stats.losses++;
      await trade(player);
      if (!player.clan) {
        await foundClan(player);
        player.clan = true;
      }
    } else {
      // sem caça disponível agora (vida baixa ou área vazia): espera o repique de vida e tenta de novo
      await new Promise((r) => setTimeout(r, 2_000));
    }
    if (player.built) continue;
    const inventory = state.json.inventory ?? {};
    const view = await call(player, 'GET', `/v1/characters/${player.characterId}/viewport?radius=3`);
    await craftHammer(player, inventory);
    await gather(player, view.json, inventory);
    await build(player, view.json, inventory);
    player.built = stats.builds > 0;
  }
}

function report(enrolled, target) {
  const http = { p50: percentile(stats.http, 50), p95: percentile(stats.http, 95), p99: percentile(stats.http, 99) };
  const late = { p50: percentile(stats.eventLate, 50), p95: percentile(stats.eventLate, 95), max: percentile(stats.eventLate, 100) };
  console.log(`\n=== Degrau: ${target} jogadores (caça + comércio + clã + construção) ===`);
  console.log(`jogadores: ${enrolled}/${target} · duração: ${SECONDS}s · requisições: ${stats.http.length} (${(stats.http.length / SECONDS).toFixed(1)}/s)`);
  console.log(`caçadas: ${stats.hunts} · vitórias: ${stats.wins} · derrotas: ${stats.losses} · vendas: ${stats.sells} · compras: ${stats.buys} · clãs: ${stats.clans} · circulares: ${stats.circulars} · coletas: ${stats.gathers} · crafts: ${stats.crafts} · construções: ${stats.builds}`);
  console.log(`equipamentos: ${stats.equips} itens em ${stats.equipAttempts} jogadores`);
  console.log(`eventos: ${stats.eventLate.length} · timeouts: ${stats.timeouts} · 5xx: ${stats.serverErrors}`);
  console.log(`autenticação ms   p50 ${percentile(stats.auth, 50).toFixed(0)} · p95 ${percentile(stats.auth, 95).toFixed(0)} · máx ${percentile(stats.auth, 100).toFixed(0)}`);
  console.log(`HTTP de jogo ms   p50 ${http.p50.toFixed(1)} · p95 ${http.p95.toFixed(1)} · p99 ${http.p99.toFixed(1)}`);
  console.log(`atraso do evento ms   p50 ${late.p50} · p95 ${late.p95} · máx ${late.max}`);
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
  players.forEach((p, i) => (p.seq = i));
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
