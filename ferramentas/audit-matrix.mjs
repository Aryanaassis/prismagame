/**
 * GAUNLET — Portão M360: Validador de Auditoria Multidimensional (Universal)
 * Avalia o relatório pericial da matriz Módulos x POVs.
 *
 * Checa:
 *  - Células avaliadas (🟢 Aprovadas, 🟡 Alertas, 🔴 Críticas) — CONTADAS no dossiê;
 *  - Índice de conformidade percentual (C >= mínimo) e zero críticos;
 *  - Seções canônicas (Catálogo de Módulos, Catálogo de POVs, Heatmap, Veredito);
 *  - Tabela "TOTAL GERAL", se houver, tem de BATER com as células contadas;
 *  - (opcional, por projeto) matriz completa: `M360.modulos` × `M360.povs` células;
 *  - (opcional, por projeto) `M360.marcaExigida`: texto que o dossiê precisa trazer
 *    (ex.: a versão vigente da identidade do projeto).
 *
 * ⚠️ O veredito vem das células, nunca da nota que o dossiê se dá: até 2026-09-27 a
 * tabela declarada prevalecia sobre a contagem, e um dossiê de outra versão da identidade
 * de um projeto passava (achado no Prismma).
 *
 * Uso:
 *   node audit-matrix.mjs <caminho_do_relatorio.md>
 *   node audit-matrix.mjs --min=95 <caminho_do_relatorio.md>
 */

import { readFileSync, existsSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PADRAO = { minCompliance: 95, maxCritical: 0 };

const lerJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

function loadConfig() {
  const candidatos = [process.cwd(), HERE, dirname(HERE)].map((d) => join(d, 'gauntlet.config.json'));
  const achado = candidatos.filter(existsSync).map(lerJson).find(Boolean);
  return { ...PADRAO, ...(achado?.M360 ?? {}) };
}

function procurarEm(dir) {
  if (!existsSync(dir)) return null;
  const arquivos = readdirSync(dir).filter((f) => f.endsWith('.md'));
  const escolhido = arquivos.find((f) => f.includes('auditoria_mestre')) ?? arquivos.find((f) => f.startsWith('auditoria'));
  return escolhido ? join(dir, escolhido) : null;
}

function findReportFile() {
  const pedido = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (pedido) return [join(process.cwd(), pedido), pedido].find(existsSync) ?? null;
  return [join(process.cwd(), 'docs'), process.cwd()].map(procurarEm).find(Boolean) ?? null;
}

function parseMinCompliance(conf) {
  const val = parseFloat(process.argv.find((a) => a.startsWith('--min='))?.split('=')[1]);
  return Number.isNaN(val) ? conf.minCompliance : val;
}

/* ─── contagem ───────────────────────────────────────────────────────── */

const INICIO_AVALIACAO = /^##\s*M\d+/i;
const FIM_AVALIACAO = /^#+\s*(?:[6-9]\.|\b(?:Apontamento|Veredito|Conclusão|Sumário))/i;
const CELULA = /^\s*[*-]\s+\*{0,2}POV/i;
const SELOS = { aprovado: /🟢\s*\*{0,2}APROVADO/i, alerta: /🟡\s*\*{0,2}ALERTA/i, critico: /🔴\s*\*{0,2}(?:CRÍTICO|FALHA|CRITICO)/i };

/** As linhas de célula (POV) dentro da seção de avaliação. */
function linhasDeCelula(conteudo) {
  let dentro = false;
  return conteudo.split('\n').filter((linha) => {
    if (INICIO_AVALIACAO.test(linha)) dentro = true;
    if (FIM_AVALIACAO.test(linha)) dentro = false;
    return dentro && CELULA.test(linha);
  });
}

function contarCelulas(conteudo) {
  const celulas = linhasDeCelula(conteudo);
  const conta = (tipo) => celulas.filter((l) => SELOS[tipo].test(l)).length;
  return { total: celulas.length, aprovado: conta('aprovado'), alerta: conta('alerta'), critico: conta('critico') };
}

const TOTAL_DECLARADO = /\|\s*\*{0,2}TOTAL GERAL[^\n|]*\|[^\n|]*\|\s*\*{0,2}(\d+)\*{0,2}\s*\|\s*\*{0,2}(\d+)\*{0,2}\s*\|\s*\*{0,2}(\d+)\*{0,2}\s*\|/i;

/** A tabela declarada, se existir, tem de bater com a contagem — senão é problema. */
function divergenciaDeclarada(conteudo, c) {
  const m = conteudo.match(TOTAL_DECLARADO);
  if (!m) return null;
  const [a, l, k] = m.slice(1, 4).map(Number);
  if (a === c.aprovado && l === c.alerta && k === c.critico) return null;
  return `a tabela TOTAL GERAL declara ${a}/${l}/${k} (aprovadas/alertas/críticas), mas as células contadas são ${c.aprovado}/${c.alerta}/${c.critico} — vale a contagem`;
}

/* ─── exigências ─────────────────────────────────────────────────────── */

const ESTRUTURA = [
  ['Catálogo de Módulos', /Módulo|Catálogo dos \d+ Módulos/i],
  ['Catálogo de POVs', /POV|Pontos de Vista/i],
  ['Matriz / Heatmap Consolidado', /Matriz Consolidada|Heatmap|TOTAL GERAL/i],
  ['Veredito Pericial Final', /Veredito|Conclusão/i],
];

function matrizIncompleta(c, conf) {
  if (!conf.modulos || !conf.povs || c.total === conf.modulos * conf.povs) return null;
  return `matriz incompleta: ${c.total} células avaliadas, esperadas ${conf.modulos * conf.povs} (${conf.modulos} módulos × ${conf.povs} pontos de vista)`;
}

function marcaAusente(conteudo, conf) {
  if (!conf.marcaExigida || conteudo.includes(conf.marcaExigida)) return null;
  return `o dossiê não traz a marca exigida pelo projeto: "${conf.marcaExigida}"`;
}

function problemas(conteudo, c, conf) {
  return [
    c.critico > conf.maxCritical ? `${c.critico} achado(s) crítico(s) — tolerância ${conf.maxCritical}` : null,
    divergenciaDeclarada(conteudo, c),
    matrizIncompleta(c, conf),
    marcaAusente(conteudo, conf),
    ...ESTRUTURA.filter(([, re]) => !re.test(conteudo)).map(([nome]) => `dossiê incompleto — falta: ${nome}`),
  ].filter(Boolean);
}

/* ─── relatório ──────────────────────────────────────────────────────── */

const pct = (n, total) => (total > 0 ? ((n / total) * 100).toFixed(1) : '0.0');

function imprimirContagem(arquivo, c, { taxa, minimo }) {
  console.log(`\n  📄 Relatório Analisado: ${arquivo}`);
  console.log(`  📊 Células Avaliadas : ${c.total}`);
  console.log(`  🟢 Células Aprovadas : ${c.aprovado} (${pct(c.aprovado, c.total)}%)`);
  console.log(`  🟡 Alertas Preventivos: ${c.alerta} (${pct(c.alerta, c.total)}%)`);
  console.log(`  🔴 Achados Críticos  : ${c.critico}`);
  console.log(`  🎯 Taxa de Conformidade: ${taxa.toFixed(1)}% (Mínimo exigido: ${minimo.toFixed(1)}%)`);
}

function veredito(motivos, taxa) {
  console.log('\n' + '─'.repeat(72));
  if (motivos.length) {
    console.log('  ❌ VEREDITO: BLOCKED');
    for (const m of motivos) console.log(`  Motivo: ${m}`);
  } else {
    console.log(taxa >= 99 ? '  🛡️  VEREDITO: PASS (APROVADO COM HONRAS)' : '  ✅ VEREDITO: PASS (APROVADO)');
  }
  console.log('═'.repeat(72));
  process.exit(motivos.length ? 1 : 0);
}

function run() {
  console.log('═'.repeat(72));
  console.log('  GAUNTLET — Portão M360: Auditoria Multidimensional (Matriz POV x Módulo)');
  console.log('═'.repeat(72));
  const arquivo = findReportFile();
  if (!arquivo) {
    console.log('\n  ❌ Nenhum dossiê encontrado. Uso: node audit-matrix.mjs <caminho_do_relatorio.md>');
    return veredito(['relatório ausente'], 0);
  }
  const conf = loadConfig();
  const conteudo = readFileSync(arquivo, 'utf8');
  const c = contarCelulas(conteudo);
  const taxa = c.total > 0 ? (c.aprovado / c.total) * 100 : 0;
  const minimo = parseMinCompliance(conf);
  imprimirContagem(arquivo, c, { taxa, minimo });
  const abaixo = taxa < minimo ? [`conformidade ${taxa.toFixed(1)}% abaixo do mínimo ${minimo.toFixed(1)}%`] : [];
  veredito([...abaixo, ...problemas(conteudo, c, conf)], taxa);
}

run();
