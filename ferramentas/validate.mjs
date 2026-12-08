/**
 * GAUNLET — Validator: Doc Tree & MOM Consistency (Universal)
 * Checa: links quebrados em .md, .mom/ consistente, specs SDD estruturadas.
 * Veredito binário: PASS / BLOCKED.
 *
 * Uso: node validate.mjs
 */

import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { join, dirname, normalize, sep } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.next', '.swc', '.worktrees', 'coverage',
  '.venv', '.venv310', 'venv', 'venv-tfdml', '__pycache__', '.pytest_cache', '.hypothesis', 'htmlcov'
]);

function walk(dir, out) {
  let entries;
  try { entries = readdirSync(dir); } catch (e) { return out; }
  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry) || entry.startsWith('.venv') || entry.startsWith('venv')) continue;
    const full = join(dir, entry);
    let st;
    try { st = statSync(full); } catch (e) { continue; }
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function listMdFiles() {
  return walk(ROOT, []).filter((f) => f.endsWith('.md'));
}

function relativePath(f) {
  return normalize(f).split('\\').join('/').replace(normalize(ROOT).split('\\').join('/') + '/', '');
}

// Caminho local apontado pelo link (sem âncora, sem :linha), ou '' se for externo/âncora
function localLinkTarget(rawTarget) {
  if (!rawTarget || /^(https?:\/\/|#|mailto:)/.test(rawTarget)) return '';
  let target = rawTarget.replace(/^file:\/\/\/?/, '');
  const hashIdx = target.indexOf('#');
  if (hashIdx !== -1) target = target.slice(0, hashIdx);
  return target.replace(/:\d+$/, '');
}

const GAUNLET_DIR = normalize(join(ROOT, '.gaunlet'));
const GAUNLET_PRESENT = existsSync(GAUNLET_DIR);
const isInside = (path, dir) => path === dir || path.startsWith(dir + sep);

function checkLinks() {
  const mdFiles = listMdFiles();
  const issues = [];
  for (const file of mdFiles) {
    const content = readFileSync(file, 'utf8');
    const linkRe = /\[[^\]]*\]\(([^)]+)\)/g;
    let m;
    while ((m = linkRe.exec(content)) !== null) {
      const rawTarget = m[1].trim();
      const target = localLinkTarget(rawTarget);
      if (!target) continue;
      if (/^[A-Za-z]:[\\/]/.test(target)) {
        if (!existsSync(normalize(target))) issues.push(`${relativePath(file)} -> ${rawTarget} (não existe)`);
        continue;
      }
      const resolved = normalize(join(dirname(file), target));
      // `.gaunlet` é junção local fora do git (AGENTS.md): sem ela (ex.: CI), seus links não são verificáveis.
      if (!GAUNLET_PRESENT && isInside(resolved, GAUNLET_DIR)) continue;
      if (!existsSync(resolved)) issues.push(`${relativePath(file)} -> ${rawTarget} (não existe)`);
    }
  }
  return issues;
}

function checkMom() {
  const issues = [];
  const constraintsPath = join(ROOT, '.mom', 'constraints', 'rules.json');
  const decisionsPath = join(ROOT, '.mom', 'memory', 'decisions.json');
  if (!existsSync(constraintsPath)) issues.push('.mom/constraints/rules.json não existe');
  if (!existsSync(decisionsPath)) issues.push('.mom/memory/decisions.json não existe');
  for (const [label, p] of [['constraints', constraintsPath], ['decisions', decisionsPath]]) {
    if (!existsSync(p)) continue;
    try {
      const data = JSON.parse(readFileSync(p, 'utf8'));
      if (!data.project) issues.push(`.mom ${label}: campo 'project' obrigatório`);
      if (label === 'constraints' && !Array.isArray(data.constraints)) issues.push('.mom constraints: constraints deve ser array');
      if (label === 'decisions' && !Array.isArray(data.decisions)) issues.push('.mom decisions: decisions deve ser array');
    } catch (e) {
      issues.push(`.mom ${label}: JSON inválido (${e.message})`);
    }
  }
  return issues;
}

function checkSpecs() {
  const issues = [];
  const specsDir = join(ROOT, '.specify', 'specs');
  if (!existsSync(specsDir)) return issues;
  for (const entry of readdirSync(specsDir)) {
    const specDir = join(specsDir, entry);
    if (!statSync(specDir).isDirectory()) continue;
    const specMd = join(specDir, 'spec.md');
    if (!existsSync(specMd)) { issues.push(`spec ${entry}/spec.md não existe`); continue; }
    const content = readFileSync(specMd, 'utf8');
    const required = ['## User Stories', '## Acceptance Scenarios', '## Functional Requirements'];
    for (const section of required) {
      if (!content.includes(section)) issues.push(`spec ${entry}/spec.md falta seção '${section}'`);
    }
  }
  return issues;
}

function run() {
  console.log('═'.repeat(72));
  console.log('  GAUNTLET VALIDATOR — Árvore de Docs & MOM (Universal)');
  console.log('═'.repeat(72));
  const linkIssues = checkLinks();
  const momIssues = checkMom();
  const specIssues = checkSpecs();
  const all = [...linkIssues.map((i) => `[link] ${i}`), ...momIssues, ...specIssues.map((i) => `[spec] ${i}`)];

  if (all.length === 0) {
    console.log(`  ✅ ${listMdFiles().length} arquivos .md · links OK · .mom OK · specs OK`);
    console.log('  VEREDITO: PASS');
    process.exit(0);
  }
  console.log('');
  for (const i of all) console.log(`  ❌ ${i}`);
  console.log(`\n  VEREDITO: BLOCKED (${all.length} problemas)`);
  process.exit(1);
}

run();
