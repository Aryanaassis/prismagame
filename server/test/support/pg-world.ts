import { PGlite } from '@electric-sql/pglite';
import { itemEffects, upsertCreatureRow } from '../../src/adapters/postgres/pg-admin-store';
import type { MemoryWorldSeed } from '../../src/adapters/memory/memory-state';
import { migrate } from '../../src/adapters/postgres/migrate';
import type { SqlDatabase, SqlTx } from '../../src/adapters/postgres/sql';
import { parseStackKey } from '../../src/domain/quality';
import type { RecipeDefinition } from '../../src/domain/content';

let migrated: Promise<Blob> | null = null;

/** As migrações rodam uma vez por processo; cada banco novo nasce de uma cópia do diretório já migrado. */
function migratedImage(): Promise<Blob> {
  migrated ??= (async () => {
    const pg = new PGlite();
    await migrate({ transaction: (work) => pg.transaction((tx) => work(tx as unknown as SqlTx)) });
    const image = await pg.dumpDataDir('none');
    await pg.close();
    return image;
  })();
  return migrated;
}

/** PostgreSQL real (WASM) em memória, no estado das migrações de produção. */
export async function freshDatabase(): Promise<{ db: SqlDatabase; close: () => Promise<void> }> {
  const pg = new PGlite({ loadDataDir: await migratedImage() });
  const db: SqlDatabase = {
    transaction: (work) => pg.transaction((tx) => work(tx as unknown as SqlTx)),
    // o caminho de leitura sem transação, como no pool de produção (spec 019)
    read: (work) => work(pg as unknown as SqlTx),
  };
  return { db, close: () => pg.close() };
}

export async function seedDatabase(db: SqlDatabase, seed: MemoryWorldSeed): Promise<void> {
  await db.transaction(async (tx) => {
    await seedCatalog(tx, seed);
    // um INSERT para o mundo inteiro (não um por hexágono)
    const t = seed.tiles;
    if (t.length > 0) {
      await tx.query(
        `INSERT INTO hex_tiles (q_coord, r_coord, resources, terrain_type, object_id, level)
         SELECT * FROM unnest($1::int[], $2::int[], $3::jsonb[], $4::text[], $5::text[], $6::smallint[])`,
        [t.map((x) => x.coord.q), t.map((x) => x.coord.r), t.map((x) => JSON.stringify(x.resources)), t.map((x) => x.terrain ?? 'UNKNOWN'), t.map((x) => x.object ?? null), t.map((x) => x.level ?? 0)],
      );
    }
    for (const c of seed.characters) await seedCharacter(tx, c);
  });
}

async function seedCatalog(tx: SqlTx, seed: MemoryWorldSeed): Promise<void> {
  const recipes = seed.recipes ?? [];
  const skillNames = new Set([
    ...seed.characters.flatMap((c) => c.skills.map((s) => s.skillId)),
    ...seed.resources.map((r) => r.requiredSkillId),
    ...recipes.map((r) => r.skillId),
  ]);
  for (const name of skillNames) await tx.query('INSERT INTO skills (skill_name) VALUES ($1)', [name]);
  for (const [key, item] of Object.entries(seed.items)) {
    await tx.query(
      `INSERT INTO items (item_key, item_name, item_type, weight, is_stackable, effects) VALUES ($1, $5, $2, $3, TRUE, $4)`,
      [key, item.toolTag ? 'TOOL' : 'RESOURCE', item.weightGrams, itemEffects(item), key],
    );
  }
  for (const r of seed.resources) {
    await tx.query(
      `INSERT INTO resource_definitions (id, item_id, required_skill_id, required_tool_tag, base_time_ms, yield_base, yield_per_skill_point, gain_chance, gain_amount)
       VALUES ($1, (SELECT id FROM items WHERE item_key = $2), (SELECT id FROM skills WHERE skill_name = $3), $4, $5, $6, $7, $8, $9)`,
      [r.id, r.itemId, r.requiredSkillId, r.requiredToolTag, r.baseTimeMs, r.yieldBase, r.yieldPerSkillPoint, r.gainChance, r.gainAmount],
    );
  }
  for (const r of recipes) await insertRecipe(tx, r);
  for (const c of seed.creatures ?? []) await upsertCreatureRow(tx, c);
}

/** Mesmo INSERT do carregador de conteúdo (sem o upsert). */
export async function insertRecipe(tx: SqlTx, r: RecipeDefinition): Promise<void> {
  await tx.query(
    `INSERT INTO recipe_definitions (id, recipe_name, skill_id, difficulty, min_skill, inputs, output_item_id, output_quantity, base_time_ms, required_tool_tag, gain_chance, gain_amount)
     VALUES ($1, $2, (SELECT id FROM skills WHERE skill_name = $3), $4, $5, $6, (SELECT id FROM items WHERE item_key = $7), $8, $9, $10, $11, $12)`,
    [r.id, r.name, r.skillId, r.difficulty, r.minSkill, JSON.stringify(r.inputs), r.outputItemId, r.outputQuantity, r.baseTimeMs, r.requiredToolTag, r.gainChance, r.gainAmount],
  );
}

async function seedCharacter(tx: SqlTx, c: MemoryWorldSeed['characters'][number]): Promise<void> {
  await tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ($1, $2, 'x') ON CONFLICT DO NOTHING`, [c.playerId, `${c.playerId}@test`]);
  const weight = await tx.query<{ w: number }>(
    `SELECT COALESCE(SUM(i.weight * q.qty), 0)::int AS w FROM jsonb_each_text($1::jsonb) AS e(key, qty_text)
       CROSS JOIN LATERAL (SELECT e.qty_text::int AS qty) q JOIN items i ON i.item_key = e.key`,
    [JSON.stringify(totalsByItem(c.inventory))],
  );
  await tx.query(
    `INSERT INTO characters (id, player_id, char_name, char_name_key, char_name_skeleton, q_coord, r_coord, is_online, inventory_weight_current, inventory_weight_max,
                             health_current, health_max, health_updated_at, coins)
     VALUES ($1, $2, $8::text, lower($8::text), lower($8::text), $3, $4, $5, $6, $7, $9, $10, to_timestamp($11::double precision / 1000), $12)`,
    [c.id, c.playerId, c.position.q, c.position.r, c.isOnline, weight.rows[0]?.w ?? 0, c.inventoryWeightMax, c.id, c.health.current, c.health.max, c.health.updatedAt, c.coins ?? 0],
  );
  for (const s of c.skills) {
    await tx.query(
      `INSERT INTO character_skills (character_id, skill_id, value, is_locked) VALUES ($1, (SELECT id FROM skills WHERE skill_name = $2), $3, $4)`,
      [c.id, s.skillId, s.value, s.isLocked],
    );
  }
  for (const [key, qty] of Object.entries(c.inventory)) {
    const { itemId, quality } = parseStackKey(key);
    await tx.query(`INSERT INTO character_inventory (character_id, item_id, quality, quantity) VALUES ($1, (SELECT id FROM items WHERE item_key = $2), $3, $4)`, [c.id, itemId, quality, qty]);
  }
}

/** Total por item (as pilhas de qualidades diferentes pesam igual: DEC-56 Q7). */
function totalsByItem(inventory: Readonly<Record<string, number>>): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const [key, qty] of Object.entries(inventory)) {
    const { itemId } = parseStackKey(key);
    totals[itemId] = (totals[itemId] ?? 0) + qty;
  }
  return totals;
}
