/**
 * Prova em celular (DEC-55, tela única): abre um Chrome próprio, com perfil temporário, e emula um aparelho pela
 * depuração remota (CDP `Emulation.setDeviceMetricsOverride`). Dá o tamanho exato pedido, coisa que a janela do
 * navegador nem sempre aceita (janela maximizada, tela menor que o aparelho, largura mínima do Chrome).
 * A emulação só vale enquanto a conexão está aberta, por isso esta ferramenta fica de pé e recebe comandos por HTTP.
 *
 * Uso:   node ferramentas/celular.mjs [--largura 390] [--altura 844] [--url http://localhost:9002/play] [--porta 9444]
 * Chrome: CHROME_PATH, ou o caminho padrão do sistema. Ctrl+C (ou POST /fim) fecha o Chrome e apaga o perfil.
 * Precisa do cliente (`npm run dev`) e do servidor de jogo no ar; a conta de teste se cria por POST /eval.
 *
 * Comandos (JSON no corpo; mande o corpo de um arquivo, `curl --data-binary @arquivo`, se tiver acentos no Windows):
 *   GET  /medir                         viewport, rolagem da página, áreas que rolam, altura do maior SVG (o mapa)
 *   POST /eval     {"expr": "..."}      avalia JS na página (aceita Promise) e devolve o valor
 *   POST /clicar   {"texto": "..."}     clica no primeiro botão cujo texto ou aria-label contém o trecho
 *   POST /tamanho  {"largura", "altura"} troca o aparelho emulado
 *   POST /ir       {"url": "..."}       navega e espera carregar
 *   POST /foto     {"arquivo": "..."}   salva a tela em PNG (caminho absoluto)
 *   POST /fim                           fecha o Chrome, apaga o perfil e sai
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DEFAULTS = { largura: 390, altura: 844, url: 'http://localhost:9002/play', porta: 9444 };
const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

function parseArgs(argv) {
  const opts = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, '');
    if (!(key in opts)) throw new Error(`opção desconhecida: ${argv[i]}`);
    opts[key] = typeof DEFAULTS[key] === 'number' ? Number(argv[i + 1]) : argv[i + 1];
  }
  return opts;
}

function findChrome() {
  const found = [process.env.CHROME_PATH, ...CHROME_CANDIDATES].find((p) => p && existsSync(p));
  if (!found) throw new Error('Chrome não encontrado: defina CHROME_PATH');
  return found;
}

/** Porta 0: o Chrome escolhe uma livre e a escreve em DevToolsActivePort (não colide com o Chrome do usuário). */
async function launchChrome(profile) {
  const args = [`--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', 'about:blank'];
  const child = spawn(findChrome(), args, { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100; i++) {
    if (existsSync(portFile)) return { child, port: Number(readFileSync(portFile, 'utf8').split('\n')[0]) };
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('o Chrome não abriu a depuração remota');
}

async function connect(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      pending.set(++seq, resolve);
      ws.send(JSON.stringify({ id: seq, method, params }));
    });
  return { send, close: () => ws.close() };
}

/** Fecha pelo protocolo: no Windows o processo lançado pode repassar a execução e sair, e `kill` não pegaria o navegador. */
async function closeBrowser(port) {
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));
  ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
  await new Promise((resolve) => setTimeout(resolve, 800));
}

function emulate(cdp, largura, altura) {
  return Promise.all([
    cdp.send('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 3, mobile: true }),
    cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }),
  ]);
}

async function evaluate(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  const failure = r.result?.exceptionDetails;
  return failure ? { erro: failure.exception?.description ?? failure.text } : { valor: r.result?.result?.value };
}

/** Tela única (DEC-55): a página não rola; listas podem rolar dentro da própria área; o mapa é o maior SVG. */
const MEASURE = `(() => {
  const page = document.scrollingElement;
  const scrolling = [...document.querySelectorAll('*')]
    .filter((e) => e.scrollHeight > e.clientHeight + 1 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY))
    .map((e) => (e.getAttribute('aria-label') || e.dataset.testid || e.tagName) + ': ' + (e.scrollHeight - e.clientHeight) + ' px');
  const svg = [...document.querySelectorAll('svg')].sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0];
  return {
    viewport: innerWidth + 'x' + innerHeight,
    rolagemDaPagina: page.scrollHeight - page.clientHeight,
    areasRolando: scrolling,
    alturaDoMapa: svg ? Math.round(svg.getBoundingClientRect().height) : null,
  };
})()`;

const clickExpr = (texto) => `(() => {
  const want = ${JSON.stringify(texto)}.normalize('NFC');
  const has = (e) => (e.innerText || '').normalize('NFC').includes(want) || (e.getAttribute('aria-label') || '').normalize('NFC').includes(want);
  const el = [...document.querySelectorAll('button')].find(has) || [...document.querySelectorAll('[aria-label]')].find(has);
  if (!el) return { clicou: false, motivo: 'não achei' };
  if (el.disabled) return { clicou: false, motivo: 'desabilitado', texto: el.innerText };
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  return { clicou: true, texto: (el.innerText || el.getAttribute('aria-label')).slice(0, 80) };
})()`;

function routes(cdp) {
  return {
    'GET /medir': () => evaluate(cdp, MEASURE),
    'POST /eval': (b) => evaluate(cdp, b.expr),
    'POST /clicar': (b) => evaluate(cdp, clickExpr(b.texto)),
    'POST /tamanho': async (b) => (await emulate(cdp, b.largura, b.altura), { largura: b.largura, altura: b.altura }),
    'POST /ir': async (b) => {
      await cdp.send('Page.navigate', { url: b.url });
      await new Promise((r) => setTimeout(r, 2500));
      return { url: b.url };
    },
    'POST /foto': async (b) => {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(b.arquivo, Buffer.from(shot.result.data, 'base64'));
      return { arquivo: b.arquivo };
    },
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      resolve(text ? JSON.parse(text) : {});
    });
  });
}

function serve(cdp, porta, stop) {
  const table = {
    ...routes(cdp),
    // no Windows, Ctrl+C não chega a um processo em segundo plano: encerrar por HTTP
    'POST /fim': () => (setTimeout(stop, 50), { encerrando: true }),
  };
  const server = createServer(async (req, res) => {
    const handler = table[`${req.method} ${req.url}`];
    let out;
    try {
      out = handler ? await handler(await readBody(req)) : { erro: `rota desconhecida: ${req.method} ${req.url}` };
    } catch (error) {
      out = { erro: String(error) };
    }
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(out));
  });
  server.listen(porta, '127.0.0.1');
  return server;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const profile = mkdtempSync(join(tmpdir(), 'prismma-celular-'));
  const { child, port } = await launchChrome(profile);
  const cdp = await connect(port);
  await Promise.all([cdp.send('Page.enable'), cdp.send('Runtime.enable')]);
  await emulate(cdp, opts.largura, opts.altura);
  await routes(cdp)['POST /ir']({ url: opts.url });
  let server;
  const stop = async () => {
    server.close();
    cdp.close();
    await closeBrowser(port).catch(() => child.kill());
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    console.log('celular encerrado: Chrome fechado e perfil apagado');
    process.exit(0);
  };
  server = serve(cdp, opts.porta, stop);
  console.log(`celular ${opts.largura}x${opts.altura} pronto: http://127.0.0.1:${opts.porta} (Ctrl+C ou POST /fim encerra)`);
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((error) => {
  console.error(`[celular] ${error.message}`);
  process.exit(1);
});
