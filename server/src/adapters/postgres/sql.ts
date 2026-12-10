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
  /**
   * Leitura sem BEGIN/COMMIT (spec 019): cada comando vai direto ao pool, em autocommit. No READ COMMITTED (o padrão),
   * cada comando já tem o seu próprio instantâneo também dentro de uma transação: a leitura não perde consistência,
   * só as duas idas e voltas a mais e a conexão presa. Sem ela, a leitura cai na transação.
   */
  read?<T>(work: (tx: SqlTx) => Promise<T>): Promise<T>;
}

/** Leitura pelo caminho mais curto que o banco oferecer. */
export function readOnly<T>(db: SqlDatabase, work: (tx: SqlTx) => Promise<T>): Promise<T> {
  return db.read ? db.read(work) : db.transaction(work);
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
    read<T>(work: (tx: SqlTx) => Promise<T>): Promise<T> {
      return work({ query: (text, params) => pool.query(text, params) as never });
    },
  };
}
