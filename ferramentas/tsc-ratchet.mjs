/**
 * Catraca de tipagem: o número de erros do `tsc --noEmit` do cliente só pode diminuir.
 * Baseline em ferramentas/tsc-baseline.json (dívida declarada em AGENTS.md §6).
 * Uso: node ferramentas/tsc-ratchet.mjs [--update]   (--update só quando o número CAIR)
 */
import { spawnSync } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const BASELINE = join(HERE, 'tsc-baseline.json');
const tsc = join(process.cwd(), 'node_modules', 'typescript', 'bin', 'tsc');

const run = spawnSync(process.execPath, [tsc, '--noEmit'], { encoding: 'utf8' });
const errors = (run.stdout.match(/error TS\d+/g) || []).length;
const { maxErrors } = JSON.parse(readFileSync(BASELINE, 'utf8'));

console.log(`tsc: ${errors} erros (baseline ${maxErrors})`);
if (errors > maxErrors) {
  console.log('VEREDITO: BLOCKED — novos erros de tipo introduzidos');
  console.log(run.stdout.split('\n').filter((l) => l.includes('error TS')).join('\n'));
  process.exit(1);
}
if (process.argv.includes('--update') && errors < maxErrors) {
  writeFileSync(BASELINE, JSON.stringify({ maxErrors: errors }, null, 2) + '\n');
  console.log(`baseline reduzido para ${errors}`);
}
console.log('VEREDITO: PASS');
