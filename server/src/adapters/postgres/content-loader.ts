/**
 * Carrega um pacote de conteúdo validado no PostgreSQL, de forma idempotente.
 * Catálogo (skills, itens, recursos): upsert — a versão do conteúdo manda.
 * Mundo (hex_tiles): gerado pelo gerador procedural (spec 002) só num banco vazio, nos dois níveis (spec 008); num
 * mundo existente, apenas confere que é o mesmo (world_meta) e insere hexes ausentes — NUNCA repõe estoque nem troca
 * terreno em silêncio. Com todos os hexes presentes, nem gera: o mundo de 1 × 1 km leva dezenas de segundos.
 * Trocar o mundo é só por `regenerateWorld` (CLI `regenerate-world --confirm`), transacional e auditado.
 */
import { type GameContent, generateContentLevels, objectStocks, validateContent, validateWorld } from '../../domain/game-content';
import { seedDialogRow, seedQuestRow } from './pg-quest-store';
import { GENERATOR_VERSION, worldIdentity } from '../../domain/world-gen';
import { buildPlanetaryAtlas, isPlanetary, validatePlanetarySpawn } from '../../domain/planetary-world';
import type { LayeredHex } from '../../domain/world-objects';
import type { CraftJobData } from '../../domain/action-job';
import { itemEffects, upsertCreatureRow, upsertRecipeRow } from './pg-admin-store';
import { PgGameStore } from './pg-game-store';
import type { SqlDatabase, SqlTx } from './sql';

export class InvalidContentError extends Error {
  constructor(readonly violations: readonly string[]) {
    super(`conteúdo inválido: ${violations.join('; ')}`);
  }
}

/** O banco guarda outro mundo: só a regeneração explícita (`regenerate-world --confirm`) pode trocá-lo. */
export class WorldMismatchError extends Error {
  constructor(reason: string) {
    super(`mundo persistido diverge do conteúdo: ${reason}. Para substituí-lo, execute regenerate-world --confirm`);
  }
}

export async function loadContent(db: SqlDatabase, content: GameContent): Promise<{ tilesInserted: number }> {
  const violations = validateContent(content);
  if (violations.length > 0) throw new InvalidContentError(violations);

  return db.transaction(async (tx) => {
    await upsertCatalog(tx, content);
    return { tilesInserted: await ensureWorld(tx, content) };
  });
}

export interface RegenerationSummary {
  readonly tilesBefore: number;
  readonly tilesAfter: number;
  readonly jobsCancelled: number;
  readonly charactersRelocated: number;
}

/**
 * Substitui o mundo persistido pelo gerado a partir do conteúdo (spec 002 FR-009), numa única transação:
 * troca os hexes, cancela jobs ativos (liberando os personagens e avisando pelo outbox), leva ao nascimento
 * quem ficou fora do mundo ou num hex de água, regrava world_meta e registra a operação em world_audit.
 */
export async function regenerateWorld(db: SqlDatabase, content: GameContent, opts: { operator: string; now: number }): Promise<RegenerationSummary> {
  if (opts.operator.trim() === '') throw new Error('regeneração exige o operador responsável');
  const violations = validateContent(content);
  if (violations.length > 0) throw new InvalidContentError(violations);
  // mundo planetário (spec 056 FR-005): nada do mundo pré-gerado vai para a tabela; o nascimento é conferido no atlas
  const planetary = isPlanetary(content);
  if (planetary) validatePlanetarySpawn(content);
  const world = planetary ? null : generateLevels(content);
  const occurredAt = new Date(opts.now).toISOString();

  return db.transaction(async (tx) => {
    await upsertCatalog(tx, content);
    const { rows: before } = await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM hex_tiles');

    const { rows: cancelled } = await tx.query<{ id: string; character_id: string; craft: CraftJobData | null }>(
      `UPDATE action_jobs SET status = 'CANCELLED' WHERE status IN ('PENDING', 'RESOLVING') RETURNING id, character_id, craft`,
    );
    await tx.query('UPDATE characters SET busy_job_id = NULL WHERE busy_job_id IS NOT NULL');
    const store = new PgGameStore(tx);
    for (const job of cancelled) {
      // a criação cancelada devolve os insumos que tirou (spec 005 FR-010, DEC-56 Q3)
      const refunded = job.craft?.consumed ?? null;
      if (refunded) await store.changeInventory(job.character_id, { remove: [], add: refunded });
      await tx.query(
        `INSERT INTO event_outbox (event_type, character_id, job_id, occurred_at, payload) VALUES ('ACTION_CANCELLED', $1, $2, $3, $4)`,
        [job.character_id, job.id, occurredAt, JSON.stringify(refunded ? { reason: 'WORLD_REGENERATED', refunded } : { reason: 'WORLD_REGENERATED' })],
      );
    }

    // TRUNCATE (transacional no PostgreSQL) devolve o espaço na hora: o DELETE de milhões de linhas deixava a tabela com
    // centenas de MB de páginas vazias, e a varredura da área do A* passava de 30 ms para 300 ms (spec 056; DEC-80)
    // o TRUNCATE não dispara os gatilhos de linha: os contadores do zoom (spec 012) recomeçam junto, senão dobrariam
    await tx.query('TRUNCATE hex_tiles, lod_counts');
    const tilesAfter = world ? await insertTiles(tx, content, world) : 0;

    // Fora do mundo, na água ou sob objeto sólido, no nível onde está: volta ao nascimento, na superfície
    // (spec 002 FR-009; spec 008 FR-007; spec 009 FR-011).
    const water = content.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id);
    const solid = content.objects.filter((o) => o.blocks).map((o) => o.id);
    const { q, r } = content.characterTemplate.spawn;
    const { rows: relocated } = planetary ? await relocateByAtlas(tx, content, new Set(water), new Set(solid)) : await tx.query(
      `UPDATE characters c SET q_coord = $1, r_coord = $2, level = 0
        WHERE NOT EXISTS (SELECT 1 FROM hex_tiles t
                           WHERE t.level = c.level AND t.q_coord = c.q_coord AND t.r_coord = c.r_coord
                             AND t.terrain_type <> ALL($3::text[]) AND (t.object_id IS NULL OR t.object_id <> ALL($4::text[])))
        RETURNING c.id`,
      [q, r, water, solid],
    );

    const params = JSON.stringify(worldParams(content));
    await tx.query('DELETE FROM world_meta');
    await tx.query('INSERT INTO world_meta (generator_version, params, tile_count) VALUES ($1, $2, $3)', [GENERATOR_VERSION, params, tilesAfter]);
    const summary: RegenerationSummary = {
      tilesBefore: before[0]?.n ?? 0,
      tilesAfter,
      jobsCancelled: cancelled.length,
      charactersRelocated: relocated.length,
    };
    await tx.query(
      `INSERT INTO world_audit (operator, generator_version, params, tiles_before, tiles_after, jobs_cancelled, characters_relocated, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [opts.operator.trim(), GENERATOR_VERSION, params, summary.tilesBefore, summary.tilesAfter, summary.jobsCancelled, summary.charactersRelocated, occurredAt],
    );
    return summary;
  });
}

/** Catálogo (skills, itens, recursos): upsert — a versão do conteúdo manda. */
/**
 * Só o catálogo (skills, itens, recursos, receitas e criaturas), sem tocar no mundo. É o que a carga de medição
 * precisa: o mundo planetário (spec 048) é amostrado pelo PlanetaryAtlas e não precisa estar na tabela.
 */
export function loadCatalog(db: SqlDatabase, content: GameContent): Promise<void> {
  return db.transaction((tx) => upsertCatalog(tx, content));
}

/**
 * A skill que uma coleta exige nasce com o personagem novo; quem já existia recebe a que o conteúdo passou a exigir
 * (spec 068: Agricultura), com o valor do modelo. As outras nascem no primeiro ganho.
 */
async function backfillGatherSkills(tx: SqlTx, content: GameContent): Promise<void> {
  const needed = new Set(content.resources.map((r) => r.requiredSkillId));
  for (const s of content.characterTemplate.skills) {
    if (!needed.has(s.skillId)) continue;
    await tx.query(
      `INSERT INTO character_skills (character_id, skill_id, value, is_locked)
       SELECT c.id, k.id, $2, FALSE FROM characters c JOIN skills k ON k.skill_name = $1
        WHERE NOT EXISTS (SELECT 1 FROM character_skills cs WHERE cs.character_id = c.id AND cs.skill_id = k.id)`,
      [s.skillId, s.value],
    );
  }
}

async function upsertCatalog(tx: SqlTx, content: GameContent): Promise<void> {
  for (const s of content.skills) {
    await tx.query(
      `INSERT INTO skills (skill_name, description, primary_attribute) VALUES ($1, $2, $3)
         ON CONFLICT (skill_name) DO UPDATE SET description = EXCLUDED.description, primary_attribute = EXCLUDED.primary_attribute`,
      [s.id, s.description, s.primaryAttribute],
    );
  }
  await backfillGatherSkills(tx, content);
  for (const i of content.items) {
    await tx.query(
      `INSERT INTO items (item_key, item_name, item_type, weight, is_stackable, effects) VALUES ($1, $2, $3, $4, TRUE, $5)
         ON CONFLICT (item_key) DO UPDATE SET item_name = EXCLUDED.item_name, item_type = EXCLUDED.item_type,
           weight = EXCLUDED.weight, effects = EXCLUDED.effects`,
      [i.id, i.name, i.type, i.weightGrams, itemEffects(i)],
    );
  }
  for (const r of content.resources) {
    await tx.query(
      `INSERT INTO resource_definitions (id, item_id, required_skill_id, required_tool_tag, base_time_ms, yield_base, yield_per_skill_point, gain_chance, gain_amount, speed_tool_tag)
         VALUES ($1, (SELECT id FROM items WHERE item_key = $2), (SELECT id FROM skills WHERE skill_name = $3), $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO UPDATE SET item_id = EXCLUDED.item_id, required_skill_id = EXCLUDED.required_skill_id,
           required_tool_tag = EXCLUDED.required_tool_tag, base_time_ms = EXCLUDED.base_time_ms, yield_base = EXCLUDED.yield_base,
           yield_per_skill_point = EXCLUDED.yield_per_skill_point, gain_chance = EXCLUDED.gain_chance, gain_amount = EXCLUDED.gain_amount,
           speed_tool_tag = EXCLUDED.speed_tool_tag`,
      [r.id, r.itemId, r.requiredSkillId, r.requiredToolTag, r.baseTimeMs, r.yieldBase, r.yieldPerSkillPoint, r.gainChance, r.gainAmount, r.speedToolTag ?? null],
    );
  }
  for (const r of content.recipes) await upsertRecipeRow(tx, r);
  for (const c of content.creatures) await upsertCreatureRow(tx, c);
  for (const q of content.quests ?? []) await seedQuestRow(tx, q);
  for (const d of content.dialogs ?? []) await seedDialogRow(tx, d);
}

/**
 * Tudo o que decide o mundo gerado: relevo e clima (spec 002), raio, densidades de objeto e caverna (spec 008).
 * Mudar qualquer um muda o mundo, e só a regeneração explícita pode trocá-lo.
 */
const worldParams = (content: GameContent) => ({
  ...content.world,
  radius: content.worldRadius,
  objects: Object.fromEntries(content.biomes.flatMap((b) => (b.objects ? [[b.id, b.objects]] : []))),
  cave: content.cave,
  spawn: content.characterTemplate.spawn,
  // só no planetário: o mundo pré-gerado de antes não é o mesmo mundo (spec 056)
  ...(isPlanetary(content) ? { macroScale: content.worldMacroScale } : {}),
});

/**
 * Realocação no mundo planetário (spec 056 FR-005): a tabela acabou de ser esvaziada, então o hexágono de cada
 * personagem é o do atlas. Fora dele (masmorra, fora do mundo), na água ou sob objeto sólido: volta ao nascimento.
 */
async function relocateByAtlas(tx: SqlTx, content: GameContent, water: ReadonlySet<string>, solid: ReadonlySet<string>): Promise<{ rows: { id: string }[] }> {
  const atlas = buildPlanetaryAtlas(content);
  const { rows } = await tx.query<{ id: string; q_coord: number; r_coord: number; level: number }>('SELECT id, q_coord, r_coord, level FROM characters');
  const lost = rows
    .filter((c) => {
      const tile = c.level === 0 || c.level === -1 ? atlas.sampleTile({ q: c.q_coord, r: c.r_coord }, c.level) : null;
      return !tile || water.has(tile.terrain) || (tile.object !== null && tile.object !== undefined && solid.has(tile.object));
    })
    .map((c) => c.id);
  if (lost.length === 0) return { rows: [] };
  const { q, r } = content.characterTemplate.spawn;
  return tx.query<{ id: string }>('UPDATE characters SET q_coord = $2, r_coord = $3, level = 0 WHERE id = ANY($1::uuid[]) RETURNING id', [lost, q, r]);
}

/** Os dois níveis do mundo (spec 008 FR-005), com as invariantes do nascimento conferidas na superfície. */
interface Levels {
  readonly surface: readonly LayeredHex[];
  readonly cave: readonly LayeredHex[];
}

function generateLevels(content: GameContent): Levels {
  const levels = generateContentLevels(content);
  const violations = validateWorld(content, levels.surface);
  if (violations.length > 0) throw new InvalidContentError(violations);
  return levels;
}

/**
 * O conteúdo só acrescenta ao mundo planetário (spec 072 FR-002)? O atlas é amostrado na hora e a tabela guarda cada
 * hexágono mudado por inteiro: um objeto novo, com a densidade depois das que já existiam, só aparece onde não havia
 * nada. Nenhum hexágono conhecido muda, então não há o que regenerar. Objeto sólido não entra: prenderia alguém.
 */
function enriches(content: GameContent, stored: object, next: ReturnType<typeof worldParams>): boolean {
  if (!isPlanetary(content)) return false;
  const before = (stored as { objects?: Record<string, Record<string, number>> }).objects ?? {};
  if (worldIdentity({ ...stored, objects: null }) !== worldIdentity({ ...next, objects: null }) || worldIdentity(before) === worldIdentity(next.objects)) return false;
  const solid = new Set(content.objects.filter((o) => o.blocks).map((o) => o.id));
  if (Object.keys(before).some((biome) => !next.objects[biome])) return false;
  return Object.entries(next.objects).every(([biome, now]) => {
    const old = before[biome] ?? {};
    const kept = Object.keys(old).length;
    return Object.keys(now).length >= kept && Object.entries(now).every(([id, share], i) => (i < kept ? old[id] === share : !(id in old) && !solid.has(id)));
  });
}

async function ensureWorld(tx: SqlTx, content: GameContent): Promise<number> {
  const params = worldParams(content);
  const { rows } = await tx.query<{ generator_version: string; params: object; tile_count: number }>('SELECT generator_version, params, tile_count FROM world_meta');
  const stored = rows[0];
  const { rows: existing } = await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM hex_tiles');
  const present = existing[0]?.n ?? 0;
  if (!stored) {
    if (present > 0) throw new WorldMismatchError('há hexes sem metadados (mundo anterior ao gerador procedural)');
  } else if (stored.generator_version === GENERATOR_VERSION && enriches(content, stored.params, params)) {
    await tx.query('UPDATE world_meta SET params = $1', [JSON.stringify(params)]);
    return 0;
  } else if (stored.generator_version !== GENERATOR_VERSION || worldIdentity(stored.params) !== worldIdentity(params)) {
    throw new WorldMismatchError(`gerador ${stored.generator_version} com outros parâmetros`);
  } else if (present >= stored.tile_count || isPlanetary(content)) {
    // planetário: a tabela só guarda o que mudou; não há o que completar (spec 056 FR-005)
    return 0;
  }
  if (isPlanetary(content)) {
    validatePlanetarySpawn(content);
    await tx.query('INSERT INTO world_meta (generator_version, params, tile_count) VALUES ($1, $2, 0)', [GENERATOR_VERSION, JSON.stringify(params)]);
    return 0;
  }
  const inserted = await insertTiles(tx, content, generateLevels(content));
  if (!stored) {
    await tx.query('INSERT INTO world_meta (generator_version, params, tile_count) VALUES ($1, $2, $3)', [GENERATOR_VERSION, JSON.stringify(params), inserted]);
  }
  return inserted;
}

/** Hexes por lote do INSERT: limita o tamanho de cada comando no mundo de 2,3 milhões de hexes. */
export const TILE_BATCH = 20_000;

/**
 * Insere os hexes ausentes dos dois níveis (ON CONFLICT DO NOTHING preserva estoque, objeto e chão existentes).
 * O estado inicial de cada objeto é o estoque do catálogo (spec 008 FR-002).
 */
async function insertTiles(tx: SqlTx, content: GameContent, levels: Levels): Promise<number> {
  const stock = objectStocks(content);
  let inserted = 0;
  for (const [level, hexes] of [[0, levels.surface], [-1, levels.cave]] as const) {
    for (let start = 0; start < hexes.length; start += TILE_BATCH) {
      const batch = hexes.slice(start, start + TILE_BATCH);
      const { rows } = await tx.query<{ n: number }>(
        `WITH ins AS (
           INSERT INTO hex_tiles (level, q_coord, r_coord, terrain_type, object_id, resources)
           SELECT $1::smallint, * FROM unnest($2::int[], $3::int[], $4::text[], $5::text[], $6::jsonb[])
           ON CONFLICT (level, q_coord, r_coord) DO NOTHING RETURNING 1)
         SELECT count(*)::int AS n FROM ins`,
        [level, batch.map((h) => h.coord.q), batch.map((h) => h.coord.r), batch.map((h) => h.biome), batch.map((h) => h.object), batch.map((h) => JSON.stringify(stock(h.object)))],
      );
      inserted += rows[0]?.n ?? 0;
    }
  }
  return inserted;
}
