/**
 * Abstração mínima de SQL comum ao driver `pg` (produção) e ao PGlite (testes).
 */
import type { Pool } from 'pg';

export interface SqlResult<Row> {
  rows: Row[];
}

export interface SqlTx {
  query<Row = Record<string, unknown>>(text: string, params?: unknown[]): Promise<SqlResult<Row>>;
}

export interface SqlDatabase {
  transaction<T>(work: (tx: SqlTx) => Promise<T>): Promise<T>;
}

/** Adapta um Pool do `pg`: uma conexão dedicada por transação, BEGIN/COMMIT/ROLLBACK explícitos. */
export function pgDatabase(pool: Pool): SqlDatabase {
  return {
    async transaction<T>(work: (tx: SqlTx) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work({ query: (text, params) => client.query(text, params) as never });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
