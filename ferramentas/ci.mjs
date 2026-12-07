/**
 * GAUNLET — CI Orchestrator (Universal)
 * Roda os três portões de qualidade e reporta veredito agregado.
 * Mesmo que um portão bloqueie, os demais rodam (diagnóstico completo).
 *
 * Uso: node ci.mjs  (espera gauntlet.mjs, validate.mjs, e um runner de testes)
 */

import { spawnSync } from 'child_process';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = process.cwd();

function getTestRunner() {
  if (process.env.GAUNLET_TEST_RUNNER) {
    return {
      cmd: process.env.GAUNLET_TEST_RUNNER,
      args: (process.env.GAUNLET_TEST_ARGS || 'run').split(' ')
    };
  }
  const py310 = join(ROOT, '.venv310', 'Scripts', 'python.exe');
  if (existsSync(py310)) {
    return {
      cmd: py310,
      args: ['-m', 'pytest', ...(process.env.GAUNLET_TEST_ARGS ? process.env.GAUNLET_TEST_ARGS.split(' ') : ['-q', '--disable-warnings', '--maxfail=5'])]
    };
  }
  const py = join(ROOT, '.venv', 'Scripts', 'python.exe');
  if (existsSync(py)) {
    return {
      cmd: py,
      args: ['-m', 'pytest', ...(process.env.GAUNLET_TEST_ARGS ? process.env.GAUNLET_TEST_ARGS.split(' ') : ['-q', '--disable-warnings', '--maxfail=5'])]
    };
  }
  return {
    cmd: 'vitest',
    args: ['run']
  };
}

const runnerConfig = getTestRunner();
const TEST_RUNNER = runnerConfig.cmd;
const TEST_ARGS = runnerConfig.args;
const VALIDATOR = process.env.GAUNLET_VALIDATOR || 'node';
// O padrão é um caminho (pode conter espaço): não dividir. Só a variável de ambiente é lista separada por espaço.
const VALIDATOR_ARGS = process.env.GAUNLET_VALIDATOR_ARGS
  ? process.env.GAUNLET_VALIDATOR_ARGS.split(' ')
  : [join(HERE, 'validate.mjs')];

const m360Requested = process.argv.includes('--m360');
const codeArgs = process.argv.slice(2).filter((a) => !a.startsWith('--') && !a.endsWith('.md'));
const m360Args = process.argv.slice(2).filter((a) => a.endsWith('.md') || a.startsWith('--min='));

function run(label, command, args) {
  console.log('');
  console.log('╔' + '═'.repeat(71));
  console.log(`║  ${label}`);
  console.log('╚' + '═'.repeat(71));
  const useShell = process.platform === 'win32';
  // Com shell, o Node junta os argumentos por espaço: caminhos com espaço ("D:\Prismma Game 2") precisam de aspas.
  const safeArgs = useShell ? args.map((a) => (/\s/.test(a) && !/^".*"$/.test(a) ? `"${a}"` : a)) : args;
  const res = spawnSync(command, safeArgs, { cwd: ROOT, stdio: 'inherit', shell: useShell });
  return res.status === 0;
}

console.log('═'.repeat(72));
console.log('  GAUNLET CI — Portões de Qualidade');
console.log('═'.repeat(72));

const totalPortoes = m360Requested ? 4 : 3;
const gauntletOk = run(`PORTÃO 1/${totalPortoes} — GAUNTLET (portões de código)`, 'node', [join(HERE, 'gauntlet.mjs'), ...codeArgs]);
const validateOk = run(`PORTÃO 2/${totalPortoes} — VALIDATOR (docs & MOM)`, VALIDATOR, VALIDATOR_ARGS);
const testOk = run(`PORTÃO 3/${totalPortoes} — TESTES`, TEST_RUNNER, TEST_ARGS);
let m360Ok = true;
if (m360Requested) {
  m360Ok = run(`PORTÃO 4/${totalPortoes} — M360 (auditoria multidimensional)`, 'node', [join(HERE, 'audit-matrix.mjs'), ...m360Args]);
}

console.log('');
console.log('═'.repeat(72));
console.log('  CI — RESUMO');
console.log('═'.repeat(72));
console.log(`  Gauntlet : ${gauntletOk ? '✅ PASS' : '❌ BLOCKED'}`);
console.log(`  Validator: ${validateOk ? '✅ PASS' : '❌ BLOCKED'}`);
console.log(`  Testes   : ${testOk ? '✅ PASS' : '❌ FAIL'}`);
if (m360Requested) console.log(`  M360     : ${m360Ok ? '✅ PASS' : '❌ FAIL'}`);
console.log('');
if (gauntletOk && validateOk && testOk && m360Ok) {
  console.log('  VEREDITO FINAL: PASS — árvore saudável');
  process.exit(0);
} else {
  console.log('  VEREDITO FINAL: BLOCKED — ver portões acima. Dívida declarada não é regressão.');
  process.exit(1);
}
