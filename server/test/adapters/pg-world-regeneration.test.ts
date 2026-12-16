import { InvalidContentError, loadContent, regenerateWorld, WorldMismatchError } from '../../src/adapters/postgres/content-loader';
import { PgUnitOfWork } from '../../src/adapters/postgres/pg-unit-of-work';
import type { SqlDatabase } from '../../src/adapters/postgres/sql';
import { createCharacter } from '../../src/application/characters';
import { setPresence } from '../../src/application/presence';
import { startCraft } from '../../src/application/start-craft';
import { startMove } from '../../src/application/start-move';
import { type GameContent, generateContentLevels, generateContentWorld, movementRules, objectRules } from '../../src/domain/game-content';
import { seededRng } from '../../src/domain/random';
import { GENERATOR_VERSION } from '../../src/domain/world-gen';
import { freshDatabase } from '../support/pg-world';
import { ManualClock, RecordingScheduler } from '../support/world';
import { hexDistance } from '../../src/domain/hex';
import { CLASSIC_ALPHA as ALPHA } from '../support/alpha';

jest.setTimeout(60_000);

/** Mundo novo: mesmo conteúdo, raio menor (30 → 3·30·31 + 1 = 2791 hexes por nível, 5582 nos dois). */
const SMALLER: GameContent = { ...ALPHA, worldRadius: 30 };
const PLAYER = '00000000-0000-4000-8000-0000000000f1';
const NOW = Date.UTC(2026, 11, 7);
let n = 0;
const ids = { newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };

const scalar = async <T>(db: SqlDatabase, sql: string, params: unknown[] = []): Promise<T> =>
  (await db.transaction((tx) => tx.query<{ v: T }>(sql, params))).rows[0]!.v;

async function character(db: SqlDatabase, name: string, at?: { q: number; r: number }, playerId = PLAYER): Promise<string> {
  const created = await createCharacter({ uow: new PgUnitOfWork(db), ids, template: ALPHA.characterTemplate }, { playerId, name });
  if (!created.ok) throw new Error(created.reason);
  if (at) await db.transaction((tx) => tx.query('UPDATE characters SET q_coord = $2, r_coord = $3 WHERE id = $1', [created.characterId, at.q, at.r]));
  return created.characterId;
}

describe('regenerate-world (spec 002 FR-009, cenário "Regeneração explícita")', () => {
  it('numa transação: troca os hexes, cancela jobs ativos, realoca quem ficou fora, na água ou sob objeto sólido e audita', async () => {
    const newWorld = generateContentWorld(SMALLER);
    const water = newWorld.find((h) => h.biome === 'WATER')!.coord;
    const tree = newWorld.find((h) => h.object === 'TREE')!.coord;
    const outside = { q: 40, r: 0 }; // existe no raio 42, não no 30

    const { db, close } = await freshDatabase();
    try {
      await loadContent(db, ALPHA);
      await db.transaction((tx) => tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ($1, 'regen@test', 'x')`, [PLAYER]));
      const worker = await character(db, 'Trabalhador');
      const swimmer = await character(db, 'Nadador', water);
      const lost = await character(db, 'Perdido', outside);
      // terceiro personagem é o limite por jogador: o preso sob a árvore é de outro jogador
      const climber = '00000000-0000-4000-8000-0000000000f3';
      await db.transaction((tx) => tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ($1, 'preso@test', 'x')`, [climber]));
      const stuck = await character(db, 'Preso', tree, climber);
      // na caverna, dentro da rocha do mundo novo: volta ao nascimento, na superfície (spec 009 FR-011)
      const spelunker = '00000000-0000-4000-8000-0000000000f4';
      await db.transaction((tx) => tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ($1, 'caverna@test', 'x')`, [spelunker]));
      const rock = generateContentLevels(SMALLER).cave.find((h) => h.object === 'ROCK')!.coord;
      const caver = await character(db, 'Espeleologo', rock, spelunker);
      await db.transaction((tx) => tx.query('UPDATE characters SET level = -1 WHERE id = $1', [caver]));
      const uow = new PgUnitOfWork(db);
      await setPresence({ uow }, PLAYER, true);
      const deps = { uow, clock: new ManualClock(NOW), ids, scheduler: new RecordingScheduler(), rng: seededRng(1) };
      const moveDeps = { ...deps, moveTimeMs: ALPHA.moveTimeMs, climbTimeMs: ALPHA.climbTimeMs, biomes: movementRules(ALPHA.biomes), objects: objectRules(ALPHA.objects) };
      const spawn = ALPHA.characterTemplate.spawn;
      const step = newWorld.find((h) => hexDistance(h.coord, spawn) === 1 && h.object === null)!.coord;
      const started = await startMove(moveDeps, { playerId: PLAYER, characterId: worker, target: step });
      if (!started.ok) throw new Error(started.reason);
      // criação em andamento: os insumos já saíram do inventário e têm de voltar (spec 005 FR-010)
      const artisan = '00000000-0000-4000-8000-0000000000f2';
      await db.transaction((tx) => tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ($1, 'artesao@test', 'x')`, [artisan]));
      const crafter = await character(db, 'Artesao', undefined, artisan);
      await db.transaction((tx) =>
        tx.query(
          `INSERT INTO character_inventory (character_id, item_id, quality, quantity)
           SELECT $1, id, 'COMMON', CASE item_key WHEN 'wood' THEN 1 ELSE 2 END FROM items WHERE item_key IN ('wood', 'stone')`,
          [crafter],
        ),
      );
      const crafting = await startCraft(deps, { playerId: artisan, characterId: crafter, recipeId: 'stone-hammer' });
      if (!crafting.ok) throw new Error(crafting.reason);
      const inventoryOf = (id: string) =>
        scalar(db, `SELECT json_object_agg(i.item_key, ci.quantity ORDER BY i.item_key) AS v FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE ci.character_id = $1`, [id]);
      expect(await inventoryOf(crafter)).toEqual({ 'primitive-axe': 1 });

      const summary = await regenerateWorld(db, SMALLER, { operator: 'ops@teste', now: NOW });

      expect(summary).toEqual({ tilesBefore: 10_838, tilesAfter: 5582, jobsCancelled: 2, charactersRelocated: 4 });
      // os contadores do zoom (spec 012) contam o mundo novo, uma vez só: o TRUNCATE não dispara os gatilhos de linha (spec 056)
      const counted = await scalar<number>(db, "SELECT COALESCE(sum(n), 0)::int AS v FROM lod_counts WHERE kind = 'T' AND scale = 5 AND level = 0");
      expect(counted).toBe(await scalar<number>(db, 'SELECT count(*)::int AS v FROM hex_tiles WHERE level = 0'));
      expect(await inventoryOf(crafter)).toEqual({ 'primitive-axe': 1, stone: 2, wood: 1 });
      expect(await scalar(db, `SELECT payload AS v FROM event_outbox WHERE job_id = $1 AND event_type = 'ACTION_CANCELLED'`, [crafting.jobId])).toEqual({
        reason: 'WORLD_REGENERATED',
        refunded: [{ itemId: 'wood', quality: 'COMMON', quantity: 1 }, { itemId: 'stone', quality: 'COMMON', quantity: 2 }],
      });
      expect(await scalar(db, 'SELECT count(*)::int AS v FROM hex_tiles')).toBe(5582);
      expect(await scalar(db, `SELECT status AS v FROM action_jobs WHERE id = $1`, [started.jobId])).toBe('CANCELLED');
      expect(await scalar(db, 'SELECT count(*)::int AS v FROM characters WHERE busy_job_id IS NOT NULL')).toBe(0);
      expect(await scalar(db, `SELECT payload AS v FROM event_outbox WHERE job_id = $1 AND event_type = 'ACTION_CANCELLED'`, [started.jobId])).toEqual({ reason: 'WORLD_REGENERATED' });
      const { q, r } = ALPHA.characterTemplate.spawn;
      for (const id of [worker, swimmer, lost, stuck, caver]) {
        expect(await scalar(db, `SELECT json_build_object('q', q_coord, 'r', r_coord, 'level', level) AS v FROM characters WHERE id = $1`, [id])).toEqual({ q, r, level: 0 });
      }

      const audit = await db.transaction((tx) => tx.query('SELECT operator, generator_version, tiles_before, tiles_after, jobs_cancelled, characters_relocated FROM world_audit'));
      expect(audit.rows).toEqual([
        { operator: 'ops@teste', generator_version: GENERATOR_VERSION, tiles_before: 10_838, tiles_after: 5582, jobs_cancelled: 2, characters_relocated: 4 },
      ]);
      await expect(db.transaction((tx) => tx.query('DELETE FROM world_audit'))).rejects.toThrow(/append-only/);

      // o mundo novo passa a ser o oficial: o loader o aceita e recusa o antigo
      expect(await loadContent(db, SMALLER)).toEqual({ tilesInserted: 0 });
      await expect(loadContent(db, ALPHA)).rejects.toBeInstanceOf(WorldMismatchError);
    } finally {
      await close();
    }
  });

  it('também substitui um banco legado (hexes sem world_meta) e funciona num banco vazio', async () => {
    const { db, close } = await freshDatabase();
    try {
      await db.transaction((tx) => tx.query(`INSERT INTO hex_tiles (q_coord, r_coord, terrain_type) VALUES (0, 0, 'FOREST'), (99, 0, 'PLAINS')`));
      expect(await regenerateWorld(db, ALPHA, { operator: 'ops', now: NOW })).toEqual({ tilesBefore: 2, tilesAfter: 10_838, jobsCancelled: 0, charactersRelocated: 0 });
      expect(await loadContent(db, ALPHA)).toEqual({ tilesInserted: 0 });
    } finally {
      await close();
    }
  });

  it('conteúdo inválido ou nascimento na água: recusa sem alterar nada', async () => {
    const { db, close } = await freshDatabase();
    try {
      await loadContent(db, ALPHA);
      await expect(regenerateWorld(db, { ...ALPHA, biomes: [] }, { operator: 'ops', now: NOW })).rejects.toBeInstanceOf(InvalidContentError);
      const drowned = { ...ALPHA, characterTemplate: { ...ALPHA.characterTemplate, spawn: { q: 42, r: 0 } } };
      await expect(regenerateWorld(db, drowned, { operator: 'ops', now: NOW })).rejects.toThrow(/nascimento em WATER/);
      await expect(regenerateWorld(db, ALPHA, { operator: ' ', now: NOW })).rejects.toThrow(/operador/);
      expect(await scalar(db, 'SELECT count(*)::int AS v FROM world_audit')).toBe(0);
      expect(await scalar(db, 'SELECT count(*)::int AS v FROM hex_tiles')).toBe(10_838);
    } finally {
      await close();
    }
  });
});
