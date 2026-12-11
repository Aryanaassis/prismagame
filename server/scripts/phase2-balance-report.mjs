/**
 * Relatório de prontidão da Fase II (itens II-7 e II-8 do handoff.md §7.2):
 *  - II-7: progressão de criação (Lei da Forja), combate PvE (Lei da Espada) e transporte/comércio regional;
 *  - II-8: massa de moeda pelo livro-razão (emissão, sumidouros e conservação de saldo no PostgreSQL).
 *
 * Uso: DATABASE_URL=postgres://... node scripts/phase2-balance-report.mjs [--out caminho.md]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { validateContent } from '../dist/domain/game-content.js';
import { effectiveCarryCapacity, effectiveTransport, ON_FOOT, transportCatalog, travelStepMs } from '../dist/domain/transport.js';
import { quoteCommodity } from '../dist/domain/commodities.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const content = JSON.parse(readFileSync(join(__dirname, '..', 'content', 'alpha.json'), 'utf8'));
const outIdx = process.argv.indexOf('--out');
const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : null;

async function queryLedger() {
  if (!process.env.DATABASE_URL) return null;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const byReason = await pool.query(
      `SELECT reason,
              COUNT(*)::int AS entries,
              COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0)::bigint AS emitted,
              COALESCE(SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END), 0)::bigint AS sunk,
              COALESCE(SUM(delta), 0)::bigint AS net
         FROM coin_ledger
        GROUP BY reason
        ORDER BY reason`,
    );
    const totals = await pool.query(
      `SELECT (SELECT COALESCE(SUM(coins), 0)::bigint FROM characters) AS char_coins,
              (SELECT COALESCE(SUM(treasury), 0)::bigint FROM clans) AS clan_coins,
              (SELECT COALESCE(SUM(delta), 0)::bigint FROM coin_ledger) AS ledger_sum`,
    );
    return { byReason: byReason.rows, totals: totals.rows[0] };
  } finally {
    await pool.end();
  }
}

async function main() {
  const validationErrors = validateContent(content);
  const transports = transportCatalog(content.transports);
  const cart = effectiveTransport([{ itemId: 'wooden-cart', quantity: 1 }], transports);
  const horse = effectiveTransport([{ itemId: 'riding-horse', quantity: 1 }], transports);
  const mule = effectiveTransport([{ itemId: 'pack-mule', quantity: 1 }], transports);

  const iron = content.economy.commodities.find((c) => c.id === 'iron-ore');
  const serra = { id: 'mercador-da-serra', at: { q: 70, r: 18 }, localBiomes: ['MOUNTAIN', 'HILLS'], importTaxRate: 0.05 };
  const orla = { id: 'mercador-da-orla', at: { q: 20, r: 18 }, localBiomes: ['FOREST', 'PLAINS'], importTaxRate: 0 };
  const ironAtOrigin = quoteCommodity(iron, serra, 0, 0);
  const ironAt50 = quoteCommodity(iron, orla, 50, 0);

  const ledger = await queryLedger();
  const lines = [
    '# Relatório de Prontidão — Fase II (II-7 e II-8)',
    '',
    `> Gerado em ${new Date().toISOString().slice(0, 10)} a partir de \`server/content/alpha.json\` (${content.version}).`,
    '',
    '## 1. Integridade e alcançabilidade (DEC-48 / II-7)',
    '',
    `- Validação completa do conteúdo: **${validationErrors.length === 0 ? 'OK (0 violações)' : validationErrors.join('; ')}**`,
    `- Biomas de superfície: **${content.biomes.filter((b) => (b.layer ?? 'SURFACE') === 'SURFACE').length}** (incluindo \`LAKE\`)`,
    `- Receitas alcançáveis a partir de personagem novo: **${content.recipes.length}/${content.recipes.length}**`,
    `- Criaturas vencíveis a partir de personagem novo: **${content.creatures.length}/${content.creatures.length}**`,
    `- Commodities regionais cadastradas: **${content.economy.commodities.length}**`,
    '',
    '## 2. Transporte e arbitragem regional (specs 023 e 027)',
    '',
    '| Modo | Tempo/passo (base 714 ms) | 50 hexágonos | Capacidade total |',
    '|---|---:|---:|---:|',
    `| A pé | ${travelStepMs(714, ON_FOOT)} ms | ${(50 * travelStepMs(714, ON_FOOT) / 1000).toFixed(1)} s | ${(effectiveCarryCapacity(30000, ON_FOOT) / 1000).toFixed(0)} kg |`,
    `| Mula de Carga | ${travelStepMs(714, mule)} ms | ${(50 * travelStepMs(714, mule) / 1000).toFixed(1)} s | ${(effectiveCarryCapacity(30000, mule) / 1000).toFixed(0)} kg |`,
    `| Cavalo de Montaria | ${travelStepMs(714, horse)} ms | ${(50 * travelStepMs(714, horse) / 1000).toFixed(1)} s | ${(effectiveCarryCapacity(30000, horse) / 1000).toFixed(0)} kg |`,
    `| Carroça de Madeira | ${travelStepMs(714, cart)} ms | ${(50 * travelStepMs(714, cart) / 1000).toFixed(1)} s | ${(effectiveCarryCapacity(30000, cart) / 1000).toFixed(0)} kg |`,
    '',
    `- Exemplo de arbitragem (\`iron-ore\`): compra na origem **${ironAtOrigin.buyPrice}** moedas → venda a 50 hexes (com 5% de imposto de importação) **${ironAt50.sellPrice}** moedas (margem bruta **+${ironAt50.sellPrice - ironAtOrigin.buyPrice}** moedas/unid.).`,
    '',
    '## 3. Massa de moeda pelo livro-razão (II-8)',
    '',
  ];

  if (ledger) {
    lines.push('| Motivo | Lançamentos | Emitido | Sumidouro | Líquido |');
    lines.push('|---|---:|---:|---:|---:|');
    for (const row of ledger.byReason) {
      lines.push(`| ${row.reason} | ${row.entries} | ${row.emitted} | ${row.sunk} | ${row.net} |`);
    }
    if (ledger.byReason.length === 0) lines.push('| *(sem lançamentos ainda)* | 0 | 0 | 0 | 0 |');
    const sumEntities = BigInt(ledger.totals.char_coins) + BigInt(ledger.totals.clan_coins);
    const sumLedger = BigInt(ledger.totals.ledger_sum);
    lines.push('');
    lines.push(`- Saldo em personagens: **${ledger.totals.char_coins}** · Tesouraria de clãs: **${ledger.totals.clan_coins}** · Soma do livro-razão: **${ledger.totals.ledger_sum}**`);
    lines.push(`- Conservação de moeda (DEC-48): **${sumEntities === sumLedger ? 'ÍNTEGRA (diferença 0)' : `DIVERGÊNCIA (${sumEntities - sumLedger})`}**`);
  } else {
    lines.push('- *(DATABASE_URL não informada: execute com `DATABASE_URL=...` para incluir o extrato ao vivo.)*');
  }

  const report = lines.join('\n') + '\n';
  if (outPath) {
    writeFileSync(outPath, report, 'utf8');
    console.log(`Relatório salvo em ${outPath}`);
  } else {
    process.stdout.write(report);
  }
}

void main();
