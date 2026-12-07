import { readFileSync } from 'fs';
import { join } from 'path';
import { InvalidContentError, loadContent, WorldMismatchError } from '../../src/adapters/postgres/content-loader';
import { PgUnitOfWork } from '../../src/adapters/postgres/pg-unit-of-work';
import { createCharacter } from '../../src/application/characters';
import { setPresence } from '../../src/application/presence';
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import type { GameContent } from '../../src/domain/game-content';
import { seededRng } from '../../src/domain/random';
import { ManualClock, RecordingScheduler } from '../support/world';
import { freshDatabase } from '../support/pg-world';

jest.setTimeout(60_000);

const ALPHA: GameContent = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8'));
const PLAYER = '00000000-0000-4000-8000-0000000000e1';
let n = 0;
const ids = { newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };

describe('conteúdo da Alfa no PostgreSQL + ciclo completo (ponta a ponta)', () => {
  it('carrega idempotente, cria personagem pelo template, coleta e resolve', async () => {
    const { db, close } = await freshDatabase();
    try {
      expect(await loadContent(db, ALPHA)).toEqual({ tilesInserted: 5419 });
      expect(await loadContent(db, ALPHA)).toEqual({ tilesInserted: 0 });

      await db.transaction((tx) => tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ($1, 'e2e@test', 'x')`, [PLAYER]));
      const uow = new PgUnitOfWork(db);
      const clock = new ManualClock(Date.UTC(2026, 0, 1));
      const created = await createCharacter({ uow, ids, template: ALPHA.characterTemplate }, { playerId: PLAYER, name: 'Aethelred' });
      if (!created.ok) throw new Error(created.reason);
      await setPresence({ uow }, PLAYER, true);

      const deps = { uow, clock, ids, scheduler: new RecordingScheduler(), rng: seededRng(7) };
      const started = await startGather(deps, { playerId: PLAYER, characterId: created.characterId, resourceId: 'wood', target: ALPHA.characterTemplate.spawn });
      if (!started.ok) throw new Error(started.reason);
      clock.advance(started.completesAt - clock.now());
      expect(await resolveJob(deps, started.jobId)).toBe('RESOLVED');

      const character = await uow.run((s) => s.lockCharacter(created.characterId));
      // floor(yieldBase 1 + 10 pontos × 0,02) = 1 madeira de 1000 g sobre o machado de 2000 g.
      expect(character).toMatchObject({ busyJobId: null, inventoryWeightCurrent: 2000 + 1000 });
      const tile = await uow.run((s) => s.lockTile({ q: 0, r: 0 }));
      expect(tile?.resources).toEqual({ stone: 300, wood: 19 });
    } finally {
      await close();
    }
  });

  it('registra o mundo em world_meta e recusa conteúdo com outro mundo, sem alterar nada (spec 002 FR-008)', async () => {
    const { db, close } = await freshDatabase();
    try {
      await loadContent(db, ALPHA);
      const meta = await db.transaction((tx) => tx.query<{ generator_version: string; tile_count: number }>('SELECT generator_version, tile_count FROM world_meta'));
      expect(meta.rows).toEqual([{ generator_version: expect.any(String), tile_count: 5419 }]);
      await db.transaction((tx) => tx.query('DELETE FROM hex_tiles WHERE q_coord = 1 AND r_coord = 0'));
      expect(await loadContent(db, ALPHA)).toEqual({ tilesInserted: 1 });

      const otherSeed = { ...ALPHA, version: 'x', world: { ...ALPHA.world, seed: 7 } };
      await expect(loadContent(db, otherSeed)).rejects.toBeInstanceOf(WorldMismatchError);
      await expect(loadContent(db, { ...ALPHA, worldRadius: 41 })).rejects.toThrow(/regenerate-world --confirm/);
      const kept = await db.transaction((tx) => tx.query<{ n: number }>('SELECT count(*)::int AS n FROM hex_tiles'));
      expect(kept.rows[0]?.n).toBe(5419);
    } finally {
      await close();
    }
  });

  it('recusa banco com hexes sem metadados (mundo de setores, anterior à spec 002)', async () => {
    const { db, close } = await freshDatabase();
    try {
      await db.transaction((tx) => tx.query(`INSERT INTO hex_tiles (q_coord, r_coord, terrain_type) VALUES (0, 0, 'FOREST')`));
      await expect(loadContent(db, ALPHA)).rejects.toThrow(/sem metadados/);
    } finally {
      await close();
    }
  });

  it('recusa mundo cujo nascimento cai na água', async () => {
    const { db, close } = await freshDatabase();
    try {
      // borda do mundo: sempre oceano pela máscara de ilha
      const drowned = { ...ALPHA, characterTemplate: { ...ALPHA.characterTemplate, spawn: { q: 42, r: 0 } } };
      await expect(loadContent(db, drowned)).rejects.toThrow(/nascimento em WATER/);
    } finally {
      await close();
    }
  });

  it('conteúdo inválido é recusado antes de tocar o banco', async () => {
    const { db, close } = await freshDatabase();
    try {
      await expect(loadContent(db, { ...ALPHA, biomes: [] })).rejects.toBeInstanceOf(InvalidContentError);
    } finally {
      await close();
    }
  });
});
