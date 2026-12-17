/**
 * Spec 056 FR-005: no mundo planetário, nem a primeira carga nem a regeneração gravam o mundo pré-gerado; a
 * regeneração esvazia a tabela e realoca pelo atlas quem ficou na água, sob objeto sólido ou fora do mundo.
 */
import { loadContent, regenerateWorld, WorldMismatchError } from '../../src/adapters/postgres/content-loader';
import { PgGameQueries } from '../../src/adapters/postgres/pg-game-queries';
import { PgUnitOfWork } from '../../src/adapters/postgres/pg-unit-of-work';
import type { SqlDatabase } from '../../src/adapters/postgres/sql';
import { createCharacter } from '../../src/application/characters';
import { buildPlanetaryAtlas } from '../../src/domain/planetary-world';
import type { GameContent } from '../../src/domain/game-content';
import { hexesInRadius } from '../../src/domain/hex';
import { freshDatabase } from '../support/pg-world';
import { CLASSIC_ALPHA, MINI_ALPHA } from '../support/alpha';

jest.setTimeout(120_000);

const PLAYER = '00000000-0000-4000-8000-0000000000f1';
let n = 0;
const ids = { newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
const scalar = async <T>(db: SqlDatabase, sql: string, params: unknown[] = []): Promise<T> => (await db.transaction((tx) => tx.query<{ v: T }>(sql, params))).rows[0]!.v;

async function character(db: SqlDatabase, name: string, at: { q: number; r: number }, level = 0): Promise<string> {
  const created = await createCharacter({ uow: new PgUnitOfWork(db), ids, template: MINI_ALPHA.characterTemplate }, { playerId: PLAYER, name });
  if (!created.ok) throw new Error(created.reason);
  await db.transaction((tx) => tx.query('UPDATE characters SET q_coord = $2, r_coord = $3, level = $4 WHERE id = $1', [created.characterId, at.q, at.r, level]));
  return created.characterId;
}

describe('mundo planetário no PostgreSQL (spec 056 FR-005)', () => {
  const atlas = buildPlanetaryAtlas(MINI_ALPHA);
  const water = new Set(MINI_ALPHA.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id));
  const spawn = MINI_ALPHA.characterTemplate.spawn;
  // na escala ×400 a água fica a quilômetros: procura em passos de 1 km nas seis direções
  const far = [1, 0, -1].flatMap((dq) => [1, 0, -1].map((dr) => ({ dq, dr }))).filter(({ dq, dr }) => dq !== 0 || dr !== 0);
  const probes = far.flatMap(({ dq, dr }) => Array.from({ length: 16_000 }, (_, k) => ({ q: spawn.q + dq * (k + 1) * 1000, r: spawn.r + dr * (k + 1) * 1000 })));
  const wet = probes.find((c) => water.has(atlas.sampleTile(c, 0)?.terrain ?? ''))!;
  const dry = hexesInRadius(spawn, 3).find((c) => { const t = atlas.sampleTile(c, 0); return t && !water.has(t.terrain) && !t.object; })!;

  it('a primeira carga não grava hexágonos; a segunda também não; o mundo pré-gerado de antes é recusado', async () => {
    const { db, close } = await freshDatabase();
    try {
      await loadContent(db, MINI_ALPHA);
      await loadContent(db, MINI_ALPHA);
      expect(await scalar<number>(db, 'SELECT count(*)::int AS v FROM hex_tiles')).toBe(0);
    } finally {
      await close();
    }
    const old = await freshDatabase();
    try {
      await loadContent(old.db, CLASSIC_ALPHA);
      await expect(loadContent(old.db, MINI_ALPHA)).rejects.toBeInstanceOf(WorldMismatchError);
    } finally {
      await old.close();
    }
  });

  it('acréscimo ao mundo (spec 072 FR-002): objeto novo depois dos antigos entra sem regenerar; mudar o que havia, não', async () => {
    // o mundo de antes da pesca: cada bioma até onde o cardume entrou
    const upTo = (objects: Readonly<Record<string, number>>) => { const list = Object.entries(objects); const cut = list.findIndex(([o]) => o === 'FISH_SHOAL'); return Object.fromEntries(cut < 0 ? list : list.slice(0, cut)); };
    const old: GameContent = { ...MINI_ALPHA, biomes: MINI_ALPHA.biomes.map((b) => (b.objects ? { ...b, objects: upTo(b.objects) } : b)) };
    const { db, close } = await freshDatabase();
    try {
      await loadContent(db, old);
      await loadContent(db, MINI_ALPHA);
      await loadContent(db, MINI_ALPHA);
      // tirar, mudar a densidade ou acrescentar algo sólido muda hexágonos conhecidos
      await expect(loadContent(db, old)).rejects.toBeInstanceOf(WorldMismatchError);
      const tweak = (objects: Record<string, number>): GameContent => ({ ...MINI_ALPHA, biomes: MINI_ALPHA.biomes.map((b) => (b.id === 'PLAINS' ? { ...b, objects } : b)) });
      const plains = MINI_ALPHA.biomes.find((b) => b.id === 'PLAINS')!.objects!;
      await expect(loadContent(db, tweak({ ...plains, BUSH: 0.2 }))).rejects.toBeInstanceOf(WorldMismatchError);
      await expect(loadContent(db, tweak({ ...plains, TREE: 0.01 }))).rejects.toBeInstanceOf(WorldMismatchError);
      await expect(loadContent(db, tweak({ SALT_CRUST: 0.01, ...plains }))).rejects.toBeInstanceOf(WorldMismatchError);
      // e o que já existia segue igual, hexágono a hexágono
      const before = buildPlanetaryAtlas(old);
      for (const c of [...hexesInRadius(spawn, 25), ...hexesInRadius(wet, 25)]) {
        const was = before.sampleTile(c, 0)!;
        const now = atlas.sampleTile(c, 0)!;
        expect(now.terrain).toBe(was.terrain);
        if (was.object) expect(now.object).toBe(was.object);
        else expect([null, 'FISH_SHOAL', 'SALT_CRUST']).toContain(now.object);
      }
      expect(hexesInRadius(wet, 25).some((c) => atlas.sampleTile(c, 0)?.object === 'FISH_SHOAL')).toBe(true);
      expect(hexesInRadius(wet, 60).some((c) => atlas.sampleTile(c, 0)?.object === 'ENTRANCE' && water.has(atlas.sampleBiome(c.q, c.r)!))).toBe(false);
    } finally {
      await close();
    }
  });

  it('regenerar esvazia a tabela e realoca pelo atlas: na água e na masmorra voltam ao nascimento; em terra fica', async () => {
    const { db, close } = await freshDatabase();
    try {
      await loadContent(db, CLASSIC_ALPHA);
      await db.transaction((tx) => tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ($1, 'planeta@test', 'x')`, [PLAYER]));
      const swimmer = await character(db, 'Nadador', wet);
      const walker = await character(db, 'Andarilho', dry);
      const delver = await character(db, 'Explorador', dry, -100);
      const summary = await regenerateWorld(db, MINI_ALPHA, { operator: 'teste', now: Date.UTC(2026, 11, 16) });
      expect(summary.tilesAfter).toBe(0);
      expect(await scalar<number>(db, 'SELECT count(*)::int AS v FROM hex_tiles')).toBe(0);
      const at = async (id: string) => (await db.transaction((tx) => tx.query<{ q: number; r: number; level: number }>('SELECT q_coord AS q, r_coord AS r, level FROM characters WHERE id = $1', [id]))).rows[0];
      expect(await at(swimmer)).toEqual({ q: spawn.q, r: spawn.r, level: 0 });
      expect(await at(delver)).toEqual({ q: spawn.q, r: spawn.r, level: 0 });
      expect(await at(walker)).toEqual({ q: dry.q, r: dry.r, level: 0 });
      // depois de regenerar, a carga reconhece o mundo planetário
      await loadContent(db, MINI_ALPHA);
    } finally {
      await close();
    }
  });
});

describe('zoom planetário em fatias (DEC-137)', () => {
  it('contar muitas células devolve a vez ao laço de eventos e só abre a transação depois', async () => {
    const busy = (ms: number) => { const end = performance.now() + ms; while (performance.now() < end); };
    const events: string[] = [];
    const countDisc = () => { busy(6); events.push('célula'); return new Map([['T:PLAINS', 1]]); };
    const db = { transaction: <T,>(work: (tx: never) => Promise<T>) => { events.push('transação'); return work({ query: async () => ({ rows: [] }) } as never); } };
    const queries = new PgGameQueries(db as unknown as SqlDatabase, { sampleTile: () => null, countDisc });
    const pending = queries.lodCounts(0, 50, [{ i: 0, j: 0 }, { i: 1, j: 0 }, { i: 2, j: 0 }]);
    setImmediate(() => events.push('outro jogador'));
    expect(await pending).toEqual([0, 1, 2].map((i) => ({ i, j: 0, kind: 'T', key: 'PLAINS', n: 1 })));
    expect(events.indexOf('outro jogador')).toBeLessThan(events.lastIndexOf('célula'));
    expect(events.at(-1)).toBe('transação');
  });
});
