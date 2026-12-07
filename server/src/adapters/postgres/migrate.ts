/**
 * Executor de migrações: aplica `migrations/*.sql` em ordem, cada uma numa transação, uma única vez.
 * Migrações são só para frente; nunca editar uma migração já aplicada (criar uma nova).
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import type { SqlDatabase } from './sql';

export const MIGRATIONS_DIR = join(__dirname, '..', '..', '..', 'migrations');

export async function migrate(db: SqlDatabase, dir: string = MIGRATIONS_DIR): Promise<string[]> {
  await db.transaction((tx) =>
    tx.query('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())'),
  );
  const applied: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (await applyOne(db, dir, file)) applied.push(file);
  }
  return applied;
}

async function applyOne(db: SqlDatabase, dir: string, file: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const done = await tx.query('SELECT 1 FROM schema_migrations WHERE version = $1', [file]);
    if (done.rows.length > 0) return false;
    for (const statement of splitStatements(readFileSync(join(dir, file), 'utf8'))) {
      await tx.query(statement);
    }
    await tx.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
    return true;
  });
}

const DOLLAR_TAG = /^\$[A-Za-z_]*\$/;

/** Fim (exclusivo) do trecho que começa em `start` e termina no próximo `closing` (ou no fim do script). */
function skipTo(script: string, start: number, closing: string, inclusive: boolean): number {
  const at = script.indexOf(closing, start);
  if (at === -1) return script.length;
  return inclusive ? at + closing.length : at;
}

/**
 * Divide o script em comandos por `;` de nível superior: ignora `;` dentro de strings ('…'),
 * de corpos com dollar-quoting ($$…$$ ou $tag$…$tag$) e de comentários de linha (--).
 */
export function splitStatements(script: string): string[] {
  const statements: string[] = [];
  let current = '';
  let i = 0;
  while (i < script.length) {
    const dollar = DOLLAR_TAG.exec(script.slice(i, i + 64));
    let end: number;
    if (script.startsWith('--', i)) {
      i = skipTo(script, i, '\n', false);
      continue;
    } else if (dollar) {
      end = skipTo(script, i + dollar[0].length, dollar[0], true);
    } else if (script[i] === "'") {
      end = skipTo(script, i + 1, "'", true);
    } else if (script[i] === ';') {
      statements.push(current);
      current = '';
      i++;
      continue;
    } else {
      end = i + 1;
    }
    current += script.slice(i, end);
    i = end;
  }
  statements.push(current);
  return statements.map((s) => s.trim()).filter((s) => s.length > 0);
}
