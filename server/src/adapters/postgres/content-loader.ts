/**
 * Carrega um pacote de conteúdo validado no PostgreSQL, de forma idempotente.
 * Catálogo (skills, itens, recursos): upsert — a versão do conteúdo manda.
 * Mundo (hex_tiles): gerado pelo gerador procedural (spec 002) só num banco vazio; num mundo existente, apenas
 * confere que é o mesmo (world_meta) e insere hexes ausentes — NUNCA repõe estoque nem troca terreno em silêncio.
 * Trocar o mundo é só por `regenerateWorld` (CLI `regenerate-world --confirm`), transacional e auditado.
 */
import { type GameContent, generateContentWorld, validateContent, validateWorld } from '../../domain/game-content';
import { GENERATOR_VERSION, type GeneratedHex, type WorldGenParams, worldIdentity } from '../../domain/world-gen';
import type { CraftJobData } from '../../domain/action-job';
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
  const world = generateContentWorld(content);
  const worldViolations = validateWorld(content, world);
  if (worldViolations.length > 0) throw new InvalidContentError(worldViolations);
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

    await tx.query('DELETE FROM hex_tiles');
    await insertTiles(tx, content, world);

    const water = content.biomes.filter((b) => b.traversal === 'WATER').map((b) => b.id);
    const { q, r } = content.characterTemplate.spawn;
    const { rows: relocated } = await tx.query(
      `UPDATE characters c SET q_coord = $1, r_coord = $2
        WHERE NOT EXISTS (SELECT 1 FROM hex_tiles t WHERE t.q_coord = c.q_coord AND t.r_coord = c.r_coord AND t.terrain_type <> ALL($3::text[]))
        RETURNING c.id`,
      [q, r, water],
    );

    const params = JSON.stringify(worldParams(content));
    await tx.query('DELETE FROM world_meta');
    await tx.query('INSERT INTO world_meta (generator_version, params, tile_count) VALUES ($1, $2, $3)', [GENERATOR_VERSION, params, world.length]);
    const summary: RegenerationSummary = {
      tilesBefore: before[0]?.n ?? 0,
      tilesAfter: world.length,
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
async function upsertCatalog(tx: SqlTx, content: GameContent): Promise<void> {
  for (const s of content.skills) {
    await tx.query(
      `INSERT INTO skills (skill_name, description, primary_attribute) VALUES ($1, $2, $3)
         ON CONFLICT (skill_name) DO UPDATE SET description = EXCLUDED.description, primary_attribute = EXCLUDED.primary_attribute`,
      [s.id, s.description, s.primaryAttribute],
    );
  }
  for (const i of content.items) {
    await tx.query(
      `INSERT INTO items (item_key, item_name, item_type, weight, is_stackable, effects) VALUES ($1, $2, $3, $4, TRUE, $5)
         ON CONFLICT (item_key) DO UPDATE SET item_name = EXCLUDED.item_name, item_type = EXCLUDED.item_type,
           weight = EXCLUDED.weight, effects = EXCLUDED.effects`,
      [i.id, i.name, i.type, i.weightGrams, i.toolTag ? JSON.stringify({ tool_tag: i.toolTag }) : null],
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
  for (const r of content.recipes) {
    await tx.query(
      `INSERT INTO recipe_definitions (id, recipe_name, skill_id, difficulty, min_skill, inputs, output_item_id, output_quantity, base_time_ms, required_tool_tag, gain_chance, gain_amount)
         VALUES ($1, $2, (SELECT id FROM skills WHERE skill_name = $3), $4, $5, $6, (SELECT id FROM items WHERE item_key = $7), $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO UPDATE SET recipe_name = EXCLUDED.recipe_name, skill_id = EXCLUDED.skill_id, difficulty = EXCLUDED.difficulty,
           min_skill = EXCLUDED.min_skill, inputs = EXCLUDED.inputs, output_item_id = EXCLUDED.output_item_id, output_quantity = EXCLUDED.output_quantity,
           base_time_ms = EXCLUDED.base_time_ms, required_tool_tag = EXCLUDED.required_tool_tag, gain_chance = EXCLUDED.gain_chance, gain_amount = EXCLUDED.gain_amount`,
      [r.id, r.name, r.skillId, r.difficulty, r.minSkill, JSON.stringify(r.inputs), r.outputItemId, r.outputQuantity, r.baseTimeMs, r.requiredToolTag, r.gainChance, r.gainAmount],
    );
  }
}

const worldParams = (content: GameContent): WorldGenParams => ({ ...content.world, radius: content.worldRadius });

async function ensureWorld(tx: SqlTx, content: GameContent): Promise<number> {
  const params = worldParams(content);
  const { rows } = await tx.query<{ generator_version: string; params: WorldGenParams }>('SELECT generator_version, params FROM world_meta');
  const stored = rows[0];
  if (!stored) {
    const { rows: existing } = await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM hex_tiles');
    if ((existing[0]?.n ?? 0) > 0) throw new WorldMismatchError('há hexes sem metadados (mundo anterior ao gerador procedural)');
  } else if (stored.generator_version !== GENERATOR_VERSION || worldIdentity(stored.params) !== worldIdentity(params)) {
    throw new WorldMismatchError(`gerador ${stored.generator_version} com outros parâmetros`);
  }
  const world = generateContentWorld(content);
  const violations = validateWorld(content, world);
  if (violations.length > 0) throw new InvalidContentError(violations);
  const inserted = await insertTiles(tx, content, world);
  if (!stored) {
    await tx.query('INSERT INTO world_meta (generator_version, params, tile_count) VALUES ($1, $2, $3)', [GENERATOR_VERSION, JSON.stringify(params), world.length]);
  }
  return inserted;
}

/** Insere os hexes ausentes do mundo gerado (ON CONFLICT DO NOTHING preserva estoque e terreno existentes). */
async function insertTiles(tx: SqlTx, content: GameContent, world: readonly GeneratedHex[]): Promise<number> {
  const biomes = new Map(content.biomes.map((b) => [b.id, b]));
  const { rows } = await tx.query(
    `INSERT INTO hex_tiles (q_coord, r_coord, terrain_type, resources)
     SELECT * FROM unnest($1::int[], $2::int[], $3::text[], $4::jsonb[])
     ON CONFLICT (q_coord, r_coord) DO NOTHING RETURNING q_coord`,
    [world.map((h) => h.coord.q), world.map((h) => h.coord.r), world.map((h) => h.biome), world.map((h) => JSON.stringify(biomes.get(h.biome)?.resources ?? {}))],
  );
  return rows.length;
}
