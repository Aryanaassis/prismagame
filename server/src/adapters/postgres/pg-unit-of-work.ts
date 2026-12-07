import type { GameStore, UnitOfWork } from '../../application/ports';
import { PgGameStore } from './pg-game-store';
import type { SqlDatabase } from './sql';

/** Cada `run` é uma transação PostgreSQL (READ COMMITTED + locks de linha explícitos). */
export class PgUnitOfWork implements UnitOfWork {
  constructor(private readonly db: SqlDatabase) {}

  run<T>(work: (store: GameStore) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new PgGameStore(tx)));
  }
}
