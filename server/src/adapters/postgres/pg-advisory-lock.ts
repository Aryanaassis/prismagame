/**
 * Eleição de líder não-bloqueante via PostgreSQL Advisory Locks (spec 038 FR-002; DEC-101).
 * Garante que laços periódicos (outbox, reconciler, regrowth, rankings) rodem em apenas 1 nó por vez,
 * com failover automático imediato caso o líder caia.
 */
import type { Pool } from 'pg';
import type { LeaderLock } from '../../application/cluster-ports';

export function pgAdvisoryLock(pool: Pool): LeaderLock {
  return {
    async tryRun(lockKey: number, work: () => Promise<void>): Promise<boolean> {
      const client = await pool.connect();
      let acquired = false;
      try {
        const { rows } = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1) AS locked', [lockKey]);
        acquired = rows[0]?.locked === true;
        if (!acquired) return false;
        await work();
        return true;
      } finally {
        if (acquired) {
          await client.query('SELECT pg_advisory_unlock($1)', [lockKey]).catch(() => undefined);
        }
        client.release();
      }
    },
  };
}
