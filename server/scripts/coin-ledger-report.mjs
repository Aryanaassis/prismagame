/**
 * Relatório do livro-razão de moedas (Portão III): emissão, sorvedouros e saldo diário.
 *
 * Lê a tabela `coin_ledger` — a única fonte da verdade da moeda (DEC-48) — e responde as três perguntas do portão:
 * de onde a moeda nasce, para onde ela morre, e como o total andou dia a dia.
 *
 * Convenção do livro: cada lançamento tem `source` (de onde sai) e `sink` (para onde vai). `character` é bolso de
 * jogador: o que sai de `character` para um mercador/`tax`/`clan` é sorvedouro; o que entra em `character` vindo de
 * mercador/cidade é emissão. Transferência entre personagens (`PVP_LOOT`, `P2P_TRADE`) não cria nem destrói.
 *
 * Uso: DATABASE_URL=postgres://… node scripts/coin-ledger-report.mjs [--out arquivo.md]
 */
import { writeFileSync } from 'node:fs';
import pg from 'pg';

const CHARACTER = 'character';

/** O que um lançamento faz com a moeda do mundo, só pelo par (source, sink). */
function flow(entry) {
  if (entry.sink === CHARACTER) return 'issuance';
  if (entry.source === CHARACTER) return 'sink';
  return 'transfer';
}

const fmt = (n) => new Intl.NumberFormat('pt-BR').format(n);
const signed = (n) => (n > 0 ? `+${fmt(n)}` : fmt(n));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('defina DATABASE_URL (postgres://usuario:senha@host:porta/banco)');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: url, max: 2 });
try {
  const { rows: totals } = await pool.query(
    `SELECT reason, source, sink, COUNT(*)::int AS entries, SUM(delta)::bigint AS total
       FROM coin_ledger GROUP BY reason, source, sink ORDER BY reason, source, sink`,
  );
  const { rows: daily } = await pool.query(
    `SELECT to_char(date_trunc('day', occurred_at), 'YYYY-MM-DD') AS day,
            SUM(CASE WHEN sink = 'character' THEN delta ELSE 0 END)::bigint AS issued,
            SUM(CASE WHEN source = 'character' THEN -delta ELSE 0 END)::bigint AS sunk,
            SUM(delta)::bigint AS net,
            COUNT(*)::int AS entries
       FROM coin_ledger GROUP BY 1 ORDER BY 1`,
  );
  const { rows: balances } = await pool.query(
    `SELECT COUNT(*)::int AS wallets, COALESCE(SUM(coins), 0)::bigint AS total,
            COALESCE(MAX(coins), 0)::bigint AS biggest
       FROM characters`,
  );
  const { rows: people } = await pool.query(
    `SELECT COALESCE(SUM(CASE WHEN sink = 'character' THEN delta ELSE 0 END), 0)::bigint AS issued,
            COALESCE(SUM(CASE WHEN source = 'character' THEN -delta ELSE 0 END), 0)::bigint AS sunk
       FROM coin_ledger`,
  );

  const byReason = new Map();
  let issued = 0;
  let sunk = 0;
  for (const row of totals) {
    const kind = flow(row);
    const total = Number(row.total);
    const key = `${row.reason} · ${row.source} → ${row.sink}`;
    byReason.set(key, { ...row, kind, total, entries: Number(row.entries) });
    if (kind === 'issuance') issued += total;
    if (kind === 'sink') sunk += -total;
  }

  const wallet = Number(balances[0]?.total ?? 0);
  const lines = [];
  lines.push('# Livro-razão de moedas — Prismma', '');
  lines.push('Fonte: tabela `coin_ledger` (só acrescentada) e `characters.coins`. Convenção: `character` é bolso de');
  lines.push('jogador; o que sai dele para mercador/taxa/clã é sorvedouro, o que entra vindo de mercador/cidade é');
  lines.push('emissão, e transferência entre personagens não cria nem destrói.', '');
  lines.push('## Números do portão', '');
  lines.push('| Medida | Valor |');
  lines.push('|---|---:|');
  lines.push(`| Emissão total | ${fmt(issued)} moedas |`);
  lines.push(`| Sorvedouro total | ${fmt(sunk)} moedas |`);
  lines.push(`| Saldo em bolsos (\`characters.coins\`) | ${fmt(wallet)} moedas |`);
  lines.push(`| Emissão − sorvedouro | ${signed(issued - sunk)} moedas |`);
  lines.push(`| Conferência (bolsos − líquido) | ${signed(wallet - (issued - sunk))} moedas |`);
  lines.push(`| Carteiras | ${fmt(Number(balances[0]?.wallets ?? 0))} personagens |`);
  lines.push(`| Maior carteira | ${fmt(Number(balances[0]?.biggest ?? 0))} moedas |`);
  lines.push(`| Lançamentos | ${fmt([...byReason.values()].reduce((s, r) => s + r.entries, 0))} |`);
  lines.push('');
  lines.push('A linha "Conferência" tem de dar **0**: ela é a prova de que o livro fecha com os bolsos (DEC-48).');
  lines.push('');

  lines.push('## Emissão e sorvedouro por motivo', '');
  lines.push('| Motivo · fluxo | Tipo | Lançamentos | Total |');
  lines.push('|---|---|---:|---:|');
  for (const [key, row] of [...byReason.entries()].sort((a, b) => Math.abs(b[1].total) - Math.abs(a[1].total))) {
    const kind = row.kind === 'issuance' ? 'emissão' : row.kind === 'sink' ? 'sorvedouro' : 'transferência';
    lines.push(`| ${key} | ${kind} | ${fmt(row.entries)} | ${signed(row.total)} |`);
  }
  lines.push('');

  lines.push('## Saldo dia a dia', '');
  lines.push('| Dia | Emissão | Sorvedouro | Líquido | Lançamentos |');
  lines.push('|---|---:|---:|---:|---:|');
  for (const row of daily) {
    lines.push(`| ${row.day} | ${fmt(Number(row.issued))} | ${fmt(Number(row.sunk))} | ${signed(Number(row.net))} | ${fmt(Number(row.entries))} |`);
  }
  if (daily.length === 0) lines.push('| — | 0 | 0 | 0 | 0 |');
  lines.push('');

  const body = lines.join('\n');
  const outIndex = process.argv.indexOf('--out');
  if (outIndex > 0 && process.argv[outIndex + 1]) {
    writeFileSync(process.argv[outIndex + 1], `${body}\n`, 'utf8');
    console.log(`relatório em ${process.argv[outIndex + 1]}`);
  } else {
    console.log(body);
  }
} finally {
  await pool.end();
}
