/**
 * CLI só de desenvolvimento (DEC-88): credita moedas a um personagem pelo livro-razão (`DEV_GRANT`). Uso:
 *   DATABASE_URL=… node dist/main/grant-coins.js --confirm --operator <quem> <nome-do-personagem> <moedas>
 * Deliberadamente fora da API HTTP e exige `--confirm`.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { migrate } from '../adapters/postgres/migrate';
import { PgUnitOfWork } from '../adapters/postgres/pg-unit-of-work';
import { pgDatabase } from '../adapters/postgres/sql';
import { grantDevCoins } from '../application/dev-coins';

const USAGE = 'uso: DATABASE_URL=… node dist/main/grant-coins.js --confirm --operator <quem> <nome-do-personagem> <moedas>';

export interface GrantCoinsArgs {
  readonly operator: string;
  readonly characterName: string;
  readonly amount: number;
}

/** Valida os argumentos do CLI; devolve null se faltar `--confirm`, `--operator`, nome ou moedas inteiras positivas. */
export function parseGrantCoinsArgs(argv: readonly string[]): GrantCoinsArgs | null {
  const operatorAt = argv.indexOf('--operator');
  const operator = operatorAt >= 0 ? argv[operatorAt + 1] : undefined;
  const rest = argv.filter((a, i) => a !== '--confirm' && i !== operatorAt && i !== operatorAt + 1);
  if (!argv.includes('--confirm') || !operator || operator.startsWith('--') || rest.length !== 2) return null;
  const [characterName, rawAmount] = rest;
  const amount = Number(rawAmount);
  if (!characterName || !Number.isInteger(amount) || amount <= 0) return null;
  return { operator, characterName, amount };
}

async function main(): Promise<void> {
  const parsed = parseGrantCoinsArgs(process.argv.slice(2));
  if (!parsed || !process.env.DATABASE_URL) {
    console.error(USAGE);
    process.exit(64); // EX_USAGE
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const db = pgDatabase(pool);
    await migrate(db);
    const result = await grantDevCoins({ uow: new PgUnitOfWork(db), clock: { now: () => Date.now() }, ids: { newId: () => randomUUID() } }, parsed);
    if (!result.ok) {
      console.error(`recusado: ${result.reason}`);
      process.exitCode = 1;
      return;
    }
    console.log(`creditadas ${parsed.amount} moedas para ${parsed.characterName} (saldo: ${result.coins})`);
  } finally {
    await pool.end();
  }
}

if (require.main === module) void main();
