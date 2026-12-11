/**
 * Abstração mínima de SQL comum ao driver `pg` (produção) e ao PGlite (testes).
 */
import type { Pool } from 'pg';

export interface SqlResult<Row> {
  rows: Row[];
}

export interface SqlTx {
  /** `name` opcional ativa prepared statement no driver `pg` (spec 037), evitando replanejamento a cada chamada. */
  query<Row = Record<string, unknown>>(text: string, params?: unknown[], name?: string): Promise<SqlResult<Row>>;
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

function makeTx(runner: { query(q: unknown, values?: unknown[]): Promise<unknown> }): SqlTx {
  return {
    query: (text, params, name) =>
      (name ? runner.query({ name, text, ...(params ? { values: params } : {}) }) : runner.query(text, params)) as never,
  };
}

/** Adapta um Pool do `pg`: uma conexão dedicada por transação, BEGIN/COMMIT/ROLLBACK explícitos. */
export function pgDatabase(pool: Pool): SqlDatabase {
  const poolTx = makeTx(pool);
  return {
    async transaction<T>(work: (tx: SqlTx) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(makeTx(client));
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
      return work(poolTx);
    },
  };
}
