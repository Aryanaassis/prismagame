/**
 * CLI operacional de wipe de fim de fase (Manifesto VI, item II-10 do handoff.md):
 *   DATABASE_URL=… node dist/main/reset-characters.js --confirm --operator <quem> [--dry-run]
 * Destrutivo e deliberadamente fora da API HTTP: exige `--confirm` e `--operator`.
 * Apaga personagens, inventários, skills, jobs, clãs e livro-razão numa única transação, preservando as contas
 * (`players`) para que os jogadores voltem com o mesmo login. Pare o servidor de jogo antes.
 */
import { Pool } from 'pg';
import { migrate } from '../adapters/postgres/migrate';
import { pgDatabase } from '../adapters/postgres/sql';

const USAGE = 'uso: DATABASE_URL=… node dist/main/reset-characters.js --confirm --operator <quem> [--dry-run]';

export interface ResetCharactersArgs {
  readonly operator: string;
  readonly dryRun: boolean;
}

/** Valida os argumentos do CLI; devolve null se faltar `--confirm` ou `--operator`, ou houver argumentos extras. */
export function parseResetCharactersArgs(argv: readonly string[]): ResetCharactersArgs | null {
  const operatorAt = argv.indexOf('--operator');
  const operator = operatorAt >= 0 ? argv[operatorAt + 1] : undefined;
  const dryRun = argv.includes('--dry-run');
  const rest = argv.filter((a, i) => a !== '--confirm' && a !== '--dry-run' && i !== operatorAt && i !== operatorAt + 1);
  if (!argv.includes('--confirm') || !operator || operator.startsWith('--') || rest.length > 0) return null;
  return { operator: operator.trim(), dryRun };
}

async function main(): Promise<void> {
  const parsed = parseResetCharactersArgs(process.argv.slice(2));
  if (!parsed || !parsed.operator || !process.env.DATABASE_URL) {
    console.error(USAGE);
    process.exit(64); // EX_USAGE
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const db = pgDatabase(pool);
    await migrate(db);
    const summary = await db.transaction(async (tx) => {
      const counts = await tx.query<{ chars: number; clans: number; jobs: number }>(
        `SELECT (SELECT COUNT(*)::int FROM characters) AS chars,
                (SELECT COUNT(*)::int FROM clans) AS clans,
                (SELECT COUNT(*)::int FROM action_jobs) AS jobs`,
      );
      const before = counts.rows[0] ?? { chars: 0, clans: 0, jobs: 0 };
      if (parsed.dryRun) return before;
      await tx.query('DELETE FROM action_jobs');
      await tx.query('DELETE FROM event_outbox');
      await tx.query('DELETE FROM coin_ledger');
      await tx.query('DELETE FROM clan_rankings');
      await tx.query('DELETE FROM character_rankings');
      await tx.query('DELETE FROM clan_relations');
      await tx.query('DELETE FROM clan_circulars');
      await tx.query('DELETE FROM clan_applications');
      await tx.query('DELETE FROM clan_invites');
      await tx.query('DELETE FROM clan_members');
      await tx.query('DELETE FROM clan_ranks');
      await tx.query('DELETE FROM clans');
      await tx.query('DELETE FROM characters');
      return before;
    });
    const mode = parsed.dryRun ? '[dry-run] seriam apagados' : 'apagados';
    console.log(`${mode}: ${summary.chars} personagens, ${summary.clans} clãs, ${summary.jobs} jobs (operador: ${parsed.operator})`);
  } finally {
    await pool.end();
  }
}

if (require.main === module) void main();
