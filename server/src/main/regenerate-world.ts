/**
 * CLI operacional (spec 002 FR-009): substitui o mundo persistido pelo gerado a partir do conteúdo. Uso:
 *   DATABASE_URL=… node dist/main/regenerate-world.js --confirm --operator <quem> [arquivo-de-conteúdo]
 * Destrutivo e deliberadamente fora da API HTTP: troca todos os hexes (o estoque coletado volta ao do conteúdo),
 * cancela jobs ativos e leva ao nascimento quem ficar fora do mundo ou na água. Tudo numa transação, auditada em
 * world_audit. Pare o servidor de jogo antes: jobs agendados que dispararem depois só encontrarão o job cancelado.
 */
import { Pool } from 'pg';
import { regenerateWorld } from '../adapters/postgres/content-loader';
import { migrate } from '../adapters/postgres/migrate';
import { pgDatabase } from '../adapters/postgres/sql';
import { readContent } from './runtime';

const USAGE = 'uso: DATABASE_URL=… node dist/main/regenerate-world.js --confirm --operator <quem> [arquivo-de-conteúdo]';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const operatorAt = args.indexOf('--operator');
  const operator = operatorAt >= 0 ? args[operatorAt + 1] : undefined;
  const rest = args.filter((a, i) => a !== '--confirm' && i !== operatorAt && i !== operatorAt + 1);
  if (!args.includes('--confirm') || !operator || operator.startsWith('--') || rest.length > 1 || !process.env.DATABASE_URL) {
    console.error(USAGE);
    process.exit(64); // EX_USAGE
  }
  const content = rest[0] ? readContent(rest[0]) : readContent();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const db = pgDatabase(pool);
    await migrate(db);
    const s = await regenerateWorld(db, content, { operator, now: Date.now() });
    console.log(
      `mundo regenerado: ${s.tilesBefore} → ${s.tilesAfter} hexes; ${s.jobsCancelled} jobs cancelados; ${s.charactersRelocated} personagens levados ao nascimento`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main();
