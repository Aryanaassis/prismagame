import type { GameStore, UnitOfWork } from '../../application/ports';
import { PgGameStore } from './pg-game-store';
import type { SqlDatabase } from './sql';
import type { TileAtlas } from './pg-tiles';

/** Cada `run` é uma transação PostgreSQL (READ COMMITTED + locks de linha explícitos). */
export class PgUnitOfWork implements UnitOfWork {
  /** Com o atlas, o mundo planetário (spec 048/056): o hexágono intocado vem dele e se materializa ao mudar. */
  constructor(private readonly db: SqlDatabase, private readonly atlas?: TileAtlas) {}

  run<T>(work: (store: GameStore) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new PgGameStore(tx, this.atlas)));
  }
}
