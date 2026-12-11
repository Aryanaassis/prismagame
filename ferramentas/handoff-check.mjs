#!/usr/bin/env node
/**
 * Ritual de início do handoff (.specify/wiki/handoff.md, seção 1) num comando só:
 *   node ferramentas/handoff-check.mjs
 * Confere o Node, o git (árvore limpa, stash da spec 022 I2), o PostgreSQL portátil, o servidor do jogo, o cliente e
 * a janela visível. Para cada item, imprime OK ou FALHOU com o que fazer. Sai com código 1 se algo essencial falhou.
 * Só lê: não muda nada no projeto nem nos processos.
 */
import { execFileSync } from 'node:child_process';
import { connect } from 'node:net';

const ROOT = new URL('..', import.meta.url);
const results = [];

function git(...args) {
  return execFileSync('git', ['-c', `safe.directory=${decodeURIComponent(ROOT.pathname).replace(/^\/([A-Za-z]:)/, '$1').replace(/\/$/, '')}`, ...args], { cwd: ROOT, encoding: 'utf8' }).trim();
}

function check(name, essential, fn) {
  try {
    const out = fn();
    results.push({ name, essential, ok: out.ok, detail: out.detail, fix: out.fix });
  } catch (error) {
    results.push({ name, essential, ok: false, detail: String(error.message ?? error).split('\n')[0], fix: 'veja o erro acima' });
  }
}

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = connect({ port, host: '127.0.0.1' });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(1500, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

function checkNode() {
  const major = Number(process.versions.node.split('.')[0]);
  return { ok: major >= 22, detail: `node ${process.versions.node}`, fix: 'export PATH="$(cygpath "$LOCALAPPDATA")/Programs/node-portable/node-v22.23.5-win-x64:$PATH"' };
}

function checkTree() {
  const dirty = git('status', '--porcelain').split('\n').filter((l) => l && l !== '?? previas/');
  return { ok: dirty.length === 0, detail: dirty.length === 0 ? 'árvore limpa (só previas/ fora do git)' : `${dirty.length} mudança(s): ${dirty.slice(0, 5).join(' | ')}`, fix: 'NÃO apague nada: se as mudanças não são suas, pergunte ao PO' };
}

function checkStash() {
  const list = git('stash', 'list');
  const has = list.includes('spec 022 I2');
  return { ok: has, detail: has ? 'stash@{0} da spec 022 I2 presente' : 'stash da spec 022 I2 ausente (já restaurado?)', fix: 'se o runbook 022 I2 já começou, ignore; senão, procure com git stash list' };
}

function checkHead() {
  return { ok: true, detail: `HEAD: ${git('log', '--oneline', '-1')}`, fix: '' };
}

async function checkPorts() {
  const items = [
    ['PostgreSQL portátil (55432)', 55432, true, 'suba o PostgreSQL portátil (memória do agente "postgres-portatil") ou peça ao PO'],
    ['Servidor do jogo (8080)', 8080, false, 'handoff.md seção 6.2'],
    ['Cliente Next (9002)', 9002, false, 'handoff.md seção 6.1'],
    ['Janela visível (9444)', 9444, false, 'handoff.md seção 6.1'],
  ];
  for (const [name, port, essential, fix] of items) {
    const ok = await portOpen(port);
    results.push({ name, essential, ok, detail: ok ? 'respondendo' : 'fechada', fix });
  }
}

check('Node 22+', true, checkNode);
check('Último commit', false, checkHead);
check('Árvore do git', true, checkTree);
check('Stash da spec 022 I2', false, checkStash);
await checkPorts();

let fatal = false;
for (const r of results) {
  const mark = r.ok ? 'OK     ' : r.essential ? 'FALHOU ' : 'AVISO  ';
  console.log(`${mark} ${r.name}: ${r.detail}`);
  if (!r.ok && r.fix) console.log(`        → ${r.fix}`);
  if (!r.ok && r.essential) fatal = true;
}
console.log(fatal ? '\nVEREDITO: FAIL — resolva os itens FALHOU antes de trabalhar.' : '\nVEREDITO: PASS — pode seguir para a fila de trabalho (handoff.md seção 3).');
process.exit(fatal ? 1 : 0);
