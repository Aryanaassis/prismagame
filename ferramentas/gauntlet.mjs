/**
 * GAUNLET — Code Quality Gates (Universal)
 * Portões de qualidade agnósticos de linguagem/stack (S1-S5, A1, N1).
 *   JS/TS : análise léxica em Node puro (comentários, strings e regex são ignorados).
 *   Python: métricas AST via gauntlet_python.py (só stdlib), mesmos portões.
 * Veredito binário: PASS / BLOCKED. Dívida declarada no baseline não bloqueia; regressão bloqueia.
 *
 * Uso:
 *   node gauntlet.mjs                  # arquivos tocados (git diff + novos) ou árvore inteira sem git
 *   node gauntlet.mjs --tudo           # árvore inteira
 *   node gauntlet.mjs <arquivo>        # arquivo(s) específico(s)
 *   node gauntlet.mjs --save-baseline  # grava gauntlet.baseline.json com a dívida atual da árvore
 *   node gauntlet.mjs --strict         # ignora o baseline: toda violação bloqueia
 *
 * Config: gauntlet.config.json (caminhos, limites, anéis e overrides por extensão em "languages").
 * Python: interpretador em GAUNLET_PYTHON (ex.: ".venv/Scripts/python.exe"), senão py -3 / python3 / python.
 */

import { readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'fs';
import { execSync, spawnSync } from 'child_process';
import { join, relative, dirname, basename, extname } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ARGS = process.argv.slice(2);
const PYTHON_ANALYZER = join(HERE, 'gauntlet_python.py');
const PYTHON_CANDIDATES = [['py', '-3'], ['python3'], ['python']];
const BASELINE_FILE = join(process.cwd(), 'gauntlet.baseline.json');
const GATE_KEYS = ['S1', 'S2', 'S3', 'S4', 'S5', 'A1', 'N1'];
const TOOL_GATES = { PARSE: { label: 'Arquivo não analisável' }, PY: { label: 'Analisador Python indisponível' } };
const IGNORE_DIRS = [
  'node_modules', '.git', '.worktrees', 'dist', 'build', '.next', 'coverage',
  '.venv', '.venv310', 'venv', '__pycache__', '.pytest_cache', '.hypothesis', 'htmlcov'
];

// Config: procura gauntlet.config.json no cwd, na pasta da ferramenta, ou acima
function loadConfig() {
  const candidates = [
    join(process.cwd(), 'gauntlet.config.json'),
    join(HERE, 'gauntlet.config.json'),
    join(dirname(HERE), 'gauntlet.config.json')
  ];
  for (const p of candidates) {
    if (existsSync(p)) return JSON.parse(readFileSync(p, 'utf8'));
  }
  // default
  return {
    dirs: ['src'],
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs', '.py'],
    S1: { label: 'Função <= 50 linhas', limit: 50 },
    S2: { label: 'Complexidade ciclomática <= 12', limit: 12 },
    S3: { label: 'Aninhamento de chaves <= 5', limit: 5 },
    S4: { label: 'Parâmetros <= 5', limit: 5 },
    S5: { label: 'Arquivo <= 700 linhas', limit: 700 },
    A1: { label: 'Anéis de dependência (aponta para dentro)' },
    N1: { label: 'Nomenclatura (camelCase/PascalCase/UPPER_SNAKE)' },
    languages: { '.py': { S3: { label: 'Aninhamento <= 4 blocos', limit: 4 }, N1: { label: 'Nomenclatura PEP 8' } } },
    rings: {
      core: 0,
      domain: 1, entities: 1, physics: 1,
      services: 2, scanner: 2, camera: 2,
      presentation: 3, ui: 3, renderer: 3
    }
  };
}

const CONFIG = loadConfig();
const RINGS = CONFIG.rings || {};
const EXCLUDES = new Set([...IGNORE_DIRS, ...(CONFIG.exclude || [])]);

// ---------------------------------------------------------------------------
// 1. Coleta de arquivos alvo
// ---------------------------------------------------------------------------

function matchesExt(f) {
  return CONFIG.extensions.some((e) => f.endsWith(e));
}

function walk(dir, out) {
  let entries;
  try { entries = readdirSync(dir).sort(); } catch (e) { return out; }
  for (const entry of entries) {
    if (EXCLUDES.has(entry)) continue;
    const full = join(dir, entry);
    let st;
    try { st = statSync(full); } catch (e) { continue; }
    if (st.isDirectory()) walk(full, out);
    else if (matchesExt(entry)) out.push(full);
  }
  return out;
}

function listAllFiles() {
  const out = [];
  for (const d of CONFIG.dirs) {
    const abs = join(process.cwd(), d);
    if (existsSync(abs)) walk(abs, out);
  }
  return out;
}

// Prefixo relativo de um diretório vigiado ('.' vigia a raiz inteira)
function dirPrefix(d) {
  return d === '.' ? '' : `${d}/`;
}

function isTarget(relPath) {
  return CONFIG.dirs.some((d) => relPath.startsWith(dirPrefix(d)) || relPath === d);
}

function gitLines(command) {
  try {
    const out = execSync(command, { cwd: process.cwd(), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    return out.split('\n').map((s) => s.trim()).filter(Boolean);
  } catch (e) { return null; }
}

function getTargetFiles() {
  if (ARGS.includes('--tudo') || ARGS.includes('--save-baseline')) return listAllFiles();

  const specific = ARGS.filter((a) => !a.startsWith('--') && matchesExt(a));
  if (specific.length > 0) return specific.map((f) => join(process.cwd(), f)).filter(existsSync);

  const touched = gitLines('git diff --name-only --relative HEAD');
  if (touched === null) return listAllFiles(); // sem git
  const untracked = gitLines('git ls-files --others --exclude-standard') || []; // arquivo novo DEVE passar
  return [...new Set([...touched, ...untracked])]
    .filter((s) => isTarget(s) && matchesExt(s))
    .map((f) => join(process.cwd(), f))
    .filter(existsSync);
}

function toRelative(file) {
  return relative(process.cwd(), file).split('\\').join('/');
}

// ---------------------------------------------------------------------------
// 2. Métricas JS/TS (léxicas)
// ---------------------------------------------------------------------------

const REGEX_PRECEDERS = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);

function blank(text) {
  return text.replace(/[^\n]/g, ' ');
}

function quotedEnd(code, start, quote) {
  for (let i = start + 1; i < code.length; i++) {
    if (code[i] === '\\') { i++; continue; }
    if (code[i] === quote) return i + 1;
    if (code[i] === '\n' && quote !== '`') return i;
  }
  return code.length;
}

// Fim do literal regex começando em `start`, ou `start` se for divisão
function regexEnd(code, start) {
  let inClass = false;
  for (let i = start + 1; i < code.length; i++) {
    const ch = code[i];
    if (ch === '\n') return start;
    if (ch === '\\') { i++; continue; }
    if (ch === '[') inClass = true;
    else if (ch === ']') inClass = false;
    else if (ch === '/' && !inClass) return i + 1 + (code.slice(i + 1).match(/^[a-z]*/)[0].length);
  }
  return start;
}

function literalEnd(code, i, prev) {
  const pair = code.slice(i, i + 2);
  if (pair === '//') { const e = code.indexOf('\n', i); return e === -1 ? code.length : e; }
  if (pair === '/*') { const e = code.indexOf('*/', i + 2); return e === -1 ? code.length : e + 2; }
  if (code[i] === '"' || code[i] === "'" || code[i] === '`') return quotedEnd(code, i, code[i]);
  if (code[i] === '/' && REGEX_PRECEDERS.has(prev)) return regexEnd(code, i);
  return i;
}

// Troca comentários, strings e regex por espaços (preservando linhas): chaves ali não são código
function blankJsLiterals(code) {
  let out = '';
  let prev = '';
  let i = 0;
  while (i < code.length) {
    const end = literalEnd(code, i, prev);
    if (end > i) { out += blank(code.slice(i, end)); prev = 'x'; i = end; continue; }
    if (!/\s/.test(code[i])) prev = code[i];
    out += code[i];
    i++;
  }
  return out;
}

function countNewlines(text, from, to = text.length) {
  let n = 0;
  for (let i = from; i < to; i++) if (text[i] === '\n') n++;
  return n;
}

function blockEnd(clean, start) {
  let depth = 1;
  let i = start + 1;
  while (i < clean.length && depth > 0) {
    if (clean[i] === '{') depth++;
    else if (clean[i] === '}') depth--;
    i++;
  }
  return i;
}

function jsComplexity(body) {
  const branch = (body.match(/\b(if|for|while|switch|case|catch|else if)\b/g) || []).length;
  const ops = (body.match(/&&|\|\||\?/g) || []).length;
  return branch + ops;
}

function findJsFunctions(clean) {
  const functions = [];
  const fnRe = /(?:function\s+(\w*)\s*|=>)\s*\(([^)]*)\)\s*\{/g;
  let m;
  while ((m = fnRe.exec(clean)) !== null) {
    const start = clean.indexOf('{', m.index + m[0].length - 1);
    const end = blockEnd(clean, start);
    functions.push({
      name: m[1] || 'anônima',
      line: countNewlines(clean, 0, m.index) + 1,
      lines: countNewlines(clean, start, end),
      complexity: jsComplexity(clean.slice(start, end)),
      params: m[2].split(',').map((s) => s.trim()).filter((s) => s.length > 0).length
    });
    fnRe.lastIndex = end;
  }
  return functions;
}

function braceNesting(clean) {
  let maxDepth = 0;
  let depth = 0;
  for (const ch of clean) {
    if (ch === '{') { depth++; maxDepth = Math.max(maxDepth, depth); }
    else if (ch === '}') depth = Math.max(0, depth - 1);
  }
  return maxDepth;
}

function jsNaming(clean) {
  const naming = [];
  const classRe = /(?:class|interface|enum)\s+([A-Za-z_$][\w$]*)/g;
  let m;
  while ((m = classRe.exec(clean)) !== null) {
    if (!/^[A-Z][A-Za-z0-9]*$/.test(m[1])) naming.push({ subject: `classe '${m[1]}'`, line: countNewlines(clean, 0, m.index) + 1, detail: 'não é PascalCase' });
  }
  return naming;
}

function analyzeJsFile(file) {
  let code;
  try { code = readFileSync(file, 'utf8'); } catch (e) { return null; }
  const clean = blankJsLiterals(code);
  const imports = [...code.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => ({ module: m[1], level: -1, line: countNewlines(code, 0, m.index) + 1 }));
  return {
    file,
    fileLines: code.split('\n').length,
    functions: findJsFunctions(clean),
    blocks: [{ name: 'arquivo', line: null, nesting: braceNesting(clean) }],
    naming: jsNaming(clean),
    imports
  };
}

// ---------------------------------------------------------------------------
// 3. Métricas Python (AST via gauntlet_python.py)
// ---------------------------------------------------------------------------

function findPythonCommand() {
  const candidates = process.env.GAUNLET_PYTHON ? [process.env.GAUNLET_PYTHON.split(' ')] : PYTHON_CANDIDATES;
  for (const [cmd, ...args] of candidates) {
    if (spawnSync(cmd, [...args, '--version'], { encoding: 'utf8' }).status === 0) return { cmd, args };
  }
  return null;
}

// Sem interpretador ou com analisador quebrado, nada foi verificado: bloqueia em vez de passar
function toolFailure(files, reason) {
  return files.map((file) => ({ file, fileLines: 0, toolError: reason }));
}

function analyzePythonFiles(files) {
  if (files.length === 0) return [];
  const python = findPythonCommand();
  if (!python) return toolFailure(files, 'nenhum interpretador encontrado (GAUNLET_PYTHON, py, python3, python) — portões não verificáveis');

  const run = spawnSync(python.cmd, [...python.args, '-I', PYTHON_ANALYZER], {
    input: JSON.stringify({ files }),
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024
  });
  if (run.status !== 0) return toolFailure(files, `gauntlet_python.py falhou: ${String(run.stderr || run.error).trim().slice(-400)}`);
  return JSON.parse(run.stdout);
}

// ---------------------------------------------------------------------------
// 4. Portão arquitetural (A1) — anéis de dependência
// ---------------------------------------------------------------------------

// Diretório vigiado que contém o arquivo e o caminho relativo a ele
function watchedRoot(rel) {
  const d = CONFIG.dirs.find((dir) => rel.startsWith(dirPrefix(dir)));
  if (d === undefined) return null;
  return { rootDir: join(process.cwd(), d), relFromRoot: rel.slice(dirPrefix(d).length) };
}

// Anel = primeiro segmento do caminho dentro do diretório vigiado (core/, services/, ...)
function ringOf(relFromRoot) {
  const first = relFromRoot.split('/')[0].replace(/\.[^.]+$/, '');
  for (const [key, val] of Object.entries(RINGS)) {
    if (first === key || first.startsWith(key)) return val;
  }
  return -1;
}

function resolveRelativePath(fromRel, target) {
  const parts = fromRel.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

// `from ..x import y` (level 2) sobe um pacote; `from pkg.x` com pkg = diretório vigiado vira `x`
function resolvePythonModule(imp, relFromRoot, rootDir) {
  const parts = imp.module.split('.');
  if (imp.level > 0) {
    const base = relFromRoot.split('/').slice(0, -1);
    if (imp.level - 1 > base.length) return null;
    return [...base.slice(0, base.length - (imp.level - 1)), ...parts].join('/');
  }
  if (parts[0] === basename(rootDir)) return parts.slice(1).join('/');
  return existsSync(join(rootDir, parts[0])) || existsSync(join(rootDir, `${parts[0]}.py`)) ? parts.join('/') : null;
}

function importTarget(metrics, imp, root) {
  if (imp.level === -1) {
    const relativeImport = imp.module.startsWith('./') || imp.module.startsWith('../');
    return relativeImport ? resolveRelativePath(root.relFromRoot, imp.module) : null; // externo ou absoluto
  }
  return resolvePythonModule(imp, root.relFromRoot, root.rootDir);
}

function ringViolations(metrics, rel) {
  const root = watchedRoot(rel);
  if (!root) return [];
  const fromRing = ringOf(root.relFromRoot);
  if (fromRing === -1) return [];
  const issues = [];
  for (const imp of metrics.imports || []) {
    const target = importTarget(metrics, imp, root);
    const toRing = target ? ringOf(target) : -1;
    if (toRing > fromRing) {
      issues.push({ gate: 'A1', subject: `${root.relFromRoot} -> ${target}`, line: imp.line, detail: `(anel ${fromRing} -> ${toRing})` });
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// 5. Avaliação dos portões (limites por extensão via "languages")
// ---------------------------------------------------------------------------

function gatesFor(file) {
  const override = (CONFIG.languages || {})[extname(file)] || {};
  const gates = { ...TOOL_GATES };
  for (const key of GATE_KEYS) gates[key] = { ...CONFIG[key], ...(override[key] || {}) };
  return gates;
}

function limitIssue(gates, gate, subject, line, value) {
  return value > gates[gate].limit ? [{ gate, subject, line, value }] : [];
}

function functionIssues(gates, fn) {
  const subject = `função '${fn.name}'`;
  return [
    ...limitIssue(gates, 'S1', subject, fn.line, fn.lines),
    ...limitIssue(gates, 'S2', subject, fn.line, fn.complexity),
    ...(fn.nesting === undefined ? [] : limitIssue(gates, 'S3', subject, fn.line, fn.nesting)),
    ...limitIssue(gates, 'S4', subject, fn.line, fn.params)
  ];
}

function evaluate(metrics) {
  const rel = toRelative(metrics.file);
  if (metrics.toolError) return { file: rel, fileLines: 0, issues: [{ gate: 'PY', subject: 'arquivo', line: null, detail: metrics.toolError }] };
  if (metrics.parseError) return { file: rel, fileLines: metrics.fileLines, issues: [{ gate: 'PARSE', subject: 'arquivo', line: null, detail: metrics.parseError }] };

  const gates = gatesFor(metrics.file);
  const issues = [
    ...limitIssue(gates, 'S5', 'arquivo', null, metrics.fileLines),
    ...metrics.functions.flatMap((fn) => functionIssues(gates, fn)),
    ...metrics.blocks.flatMap((b) => limitIssue(gates, 'S3', b.name, b.line, b.nesting)),
    ...ringViolations(metrics, rel),
    ...metrics.naming.map((n) => ({ gate: 'N1', ...n }))
  ];
  return { file: rel, fileLines: metrics.fileLines, issues, gates };
}

function render(issue, gates) {
  const label = (gates || TOOL_GATES)[issue.gate].label;
  const line = issue.line ? ` (linha ${issue.line})` : '';
  const value = issue.value === undefined ? '' : `: ${issue.value}`;
  const detail = issue.detail ? ` ${issue.detail}` : '';
  return `${issue.gate} ${label} — ${issue.subject}${line}${value}${detail}`;
}

// ---------------------------------------------------------------------------
// 6. Baseline — dívida declarada vs regressão
// ---------------------------------------------------------------------------

function loadBaseline() {
  if (ARGS.includes('--strict') || !existsSync(BASELINE_FILE)) return {};
  return JSON.parse(readFileSync(BASELINE_FILE, 'utf8')).files || {};
}

function saveBaseline(results) {
  const files = {};
  for (const r of results.filter((x) => x.issues.length > 0).sort((a, b) => a.file.localeCompare(b.file))) {
    files[r.file] = r.issues.map(({ gate, subject, value }) => ({ gate, subject, value: value === undefined ? null : value }));
  }
  writeFileSync(BASELINE_FILE, JSON.stringify({ version: 1, files }, null, 2) + '\n', 'utf8');
  return Object.values(files).reduce((sum, list) => sum + list.length, 0);
}

function groupByKey(issues) {
  const groups = new Map();
  for (const issue of issues) {
    const key = `${issue.gate}|${issue.subject}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(issue);
  }
  for (const list of groups.values()) list.sort((a, b) => (b.value || 0) - (a.value || 0));
  return groups;
}

// Regressão = violação a mais por (portão, sujeito) ou valor maior que o declarado
function splitRegressions(issues, declared) {
  const known = groupByKey(declared || []);
  const regressions = [];
  const debts = [];
  for (const [key, list] of groupByKey(issues)) {
    const base = known.get(key) || [];
    list.forEach((issue, i) => {
      const worse = i >= base.length || (issue.value || 0) > (base[i].value || 0);
      (worse ? regressions : debts).push(issue);
    });
  }
  return { regressions, debts };
}

// ---------------------------------------------------------------------------
// 7. Runner
// ---------------------------------------------------------------------------

function analyzeAll(files) {
  const pythonFiles = files.filter((f) => f.endsWith('.py'));
  const otherMetrics = files.filter((f) => !f.endsWith('.py')).map(analyzeJsFile).filter(Boolean);
  return [...otherMetrics, ...analyzePythonFiles(pythonFiles)].map(evaluate);
}

function printHeader(files, baseline) {
  console.log('═'.repeat(72));
  console.log('  GAUNTLET — Portões de Qualidade (Universal)');
  console.log('═'.repeat(72));
  console.log(`  Arquivos analisados: ${files.length}`);
  if (Object.keys(baseline).length > 0) console.log(`  Baseline ativo: ${Object.keys(baseline).length} arquivos com dívida declarada`);
  console.log('');
}

function printResults(results, baseline) {
  let regressionCount = 0;
  let debtCount = 0;
  for (const r of results) {
    const { regressions, debts } = splitRegressions(r.issues, baseline[r.file]);
    regressionCount += regressions.length;
    debtCount += debts.length;
    if (regressions.length > 0) {
      console.log(`  ❌ ${r.file} (${r.fileLines} linhas)`);
      for (const i of regressions) console.log(`       ${render(i, r.gates)}`);
    }
    if (debts.length > 0) console.log(`  🟡 ${r.file} — ${debts.length} itens de dívida declarada (baseline)`);
  }
  return { regressionCount, debtCount };
}

function verdict(files, counts) {
  console.log('');
  if (counts.regressionCount > 0) {
    console.log(`  VEREDITO: BLOCKED (${counts.regressionCount} violações fora do baseline)`);
    return 1;
  }
  if (files.length === 0 && listAllFiles().length === 0) {
    console.log('  VEREDITO: BLOCKED — nenhum arquivo na árvore vigiada (confira "dirs" e "extensions" no gauntlet.config.json)');
    return 1;
  }
  if (files.length === 0) console.log('  VEREDITO: PASS — nenhum arquivo tocado');
  else if (counts.debtCount > 0) console.log(`  VEREDITO: PASS (0 regressões; ${counts.debtCount} itens de dívida declarada)`);
  else console.log('  VEREDITO: PASS — árvore limpa');
  return 0;
}

function run() {
  const files = getTargetFiles();
  const results = analyzeAll(files);

  if (ARGS.includes('--save-baseline')) {
    const total = saveBaseline(results);
    console.log(`  Baseline gravado em ${toRelative(BASELINE_FILE)}: ${total} itens de dívida em ${files.length} arquivos analisados.`);
    process.exit(files.length === 0 ? 1 : 0);
  }

  const baseline = loadBaseline();
  printHeader(files, baseline);
  process.exit(verdict(files, printResults(results, baseline)));
}

run();
