/** AdminStore sobre PostgreSQL. Auditoria é append-only também no banco (trigger, migração 004). */
import { createPgModerationStore } from './pg-moderation-store';
import type { AdminItem, AdminStore, AdminTile, AdminUnitOfWork, AuditEntry, AuditRecord, ContentGraph } from '../../application/admin-ports';
import { createPgQuestStore } from './pg-quest-store';
import type { AttributeId } from '../../domain/combat';
import type { RecipeDefinition } from '../../domain/content';
import type { CreatureContent } from '../../domain/game-content';
import { chainHash, firstBrokenLink, GENESIS_HASH } from '../../domain/audit-chain';
import type { Axial } from '../../domain/hex';
import { CREATURE_SELECT, type CreatureRow, RECIPE_SELECT, RESOURCE_SELECT, type RecipeRow, type ResourceRow, toCreature, toRecipe, toResource } from './pg-rows';
import type { TileAtlas } from './pg-tiles';
import type { SqlDatabase, SqlTx } from './sql';

const ms = (placeholder: string) => `to_timestamp(${placeholder}::double precision / 1000)`;

/** O que vai para `items.effects`: ferramenta (spec 005 Q11), arma e armadura (spec 006 FR-009). */
export interface ItemEffectsInput {
  readonly toolTag?: string | null | undefined;
  readonly toolSpeed?: number | null | undefined;
  readonly weaponDamage?: number | undefined;
  readonly weaponAttribute?: AttributeId | undefined;
  readonly armorValue?: number | undefined;
}

/** `items.effects` em JSON; null para item sem efeito. A velocidade só existe com a etiqueta. */
export function itemEffects(item: ItemEffectsInput): string | null {
  const effects = {
    ...(item.toolTag ? { tool_tag: item.toolTag } : {}),
    ...(item.toolTag && item.toolSpeed !== null && item.toolSpeed !== undefined ? { tool_speed: item.toolSpeed } : {}),
    ...(item.weaponDamage !== undefined ? { weapon_damage: item.weaponDamage } : {}),
    ...(item.weaponAttribute !== undefined ? { weapon_attribute: item.weaponAttribute } : {}),
    ...(item.armorValue !== undefined ? { armor_value: item.armorValue } : {}),
  };
  return Object.keys(effects).length === 0 ? null : JSON.stringify(effects);
}

/** Mesma escrita para o carregador de conteúdo e para o futuro Editor de Criaturas (spec 006 FR-014). */
export async function upsertCreatureRow(tx: SqlTx, c: CreatureContent): Promise<void> {
  await tx.query(
    `INSERT INTO creature_definitions (id, creature_name, biomes, skill, health, damage, attribute, armor, hunt_time_ms, loot, gain_chance, gain_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (id) DO UPDATE SET creature_name = EXCLUDED.creature_name, biomes = EXCLUDED.biomes, skill = EXCLUDED.skill,
         health = EXCLUDED.health, damage = EXCLUDED.damage, attribute = EXCLUDED.attribute, armor = EXCLUDED.armor,
         hunt_time_ms = EXCLUDED.hunt_time_ms, loot = EXCLUDED.loot, gain_chance = EXCLUDED.gain_chance, gain_amount = EXCLUDED.gain_amount`,
    [c.id, c.name, JSON.stringify(c.biomes), c.skill, c.health, c.damage, c.attribute, c.armor, c.huntTimeMs, JSON.stringify(c.loot), c.gainChance, c.gainAmount],
  );
}

/** Mesma escrita para o carregador de conteúdo e para o Editor de Receitas. */
export async function upsertRecipeRow(tx: SqlTx, r: RecipeDefinition): Promise<void> {
  await tx.query(
    `INSERT INTO recipe_definitions (id, recipe_name, skill_id, difficulty, min_skill, inputs, output_item_id, output_quantity, base_time_ms, required_tool_tag, gain_chance, gain_amount, station)
       VALUES ($1, $2, (SELECT id FROM skills WHERE skill_name = $3), $4, $5, $6, (SELECT id FROM items WHERE item_key = $7), $8, $9, $10, $11, $12, $13)
       ON CONFLICT (id) DO UPDATE SET recipe_name = EXCLUDED.recipe_name, skill_id = EXCLUDED.skill_id, difficulty = EXCLUDED.difficulty,
         min_skill = EXCLUDED.min_skill, inputs = EXCLUDED.inputs, output_item_id = EXCLUDED.output_item_id, output_quantity = EXCLUDED.output_quantity,
         base_time_ms = EXCLUDED.base_time_ms, required_tool_tag = EXCLUDED.required_tool_tag, gain_chance = EXCLUDED.gain_chance, gain_amount = EXCLUDED.gain_amount,
         station = EXCLUDED.station`,
    [r.id, r.name, r.skillId, r.difficulty, r.minSkill, JSON.stringify(r.inputs), r.outputItemId, r.outputQuantity, r.baseTimeMs, r.requiredToolTag, r.gainChance, r.gainAmount, r.station ?? null],
  );
}

const ACTIVE_CRAFT = `action_type = 'CRAFT' AND status IN ('PENDING', 'RESOLVING')`;
const ACTIVE_HUNT = `action_type = 'HUNT' AND status IN ('PENDING', 'RESOLVING')`;

/** Colunas de `items.effects` que o editor e o grafo leem (ferramenta, arma, armadura). */
const EFFECT_COLUMNS = `effects->>'tool_tag' AS tool_tag, (effects->>'tool_speed')::float8 AS tool_speed,
  (effects->>'weapon_damage')::float8 AS weapon_damage, effects->>'weapon_attribute' AS weapon_attribute, (effects->>'armor_value')::float8 AS armor_value`;

interface EffectRow {
  item_key: string;
  tool_tag: string | null;
  tool_speed: number | null;
  weapon_damage: number | null;
  weapon_attribute: AttributeId | null;
  armor_value: number | null;
}

/** Só os campos de combate presentes (o item que não é arma não tem `weaponDamage`). */
function combatOf(r: EffectRow): Pick<AdminItem, 'weaponDamage' | 'weaponAttribute' | 'armorValue'> {
  return {
    ...(r.weapon_damage !== null && r.weapon_attribute !== null ? { weaponDamage: r.weapon_damage, weaponAttribute: r.weapon_attribute } : {}),
    ...(r.armor_value !== null ? { armorValue: r.armor_value } : {}),
  };
}

/**
 * Quantos personagens passariam do máximo com o novo peso ($2) do item ($1): inventário recalculado mais o pior caso
 * da criação em andamento (entrega do produto ou devolução dos insumos). Pré-checagem: o CHECK do banco abortaria a transação.
 */
const OVERFLOW_SQL = `WITH nw AS (SELECT item_key, CASE WHEN item_key = $1 THEN $2::int ELSE weight END AS w FROM items),
  inv AS (SELECT ci.character_id, SUM(nw.w * ci.quantity) AS grams
            FROM character_inventory ci JOIN items i ON i.id = ci.item_id JOIN nw ON nw.item_key = i.item_key GROUP BY ci.character_id),
  pending AS (SELECT j.character_id, GREATEST(
      COALESCE((SELECT nw.w FROM nw WHERE nw.item_key = j.craft->'recipe'->>'outputItemId'), 0) * (j.craft->'recipe'->>'outputQuantity')::int,
      COALESCE((SELECT SUM(nw.w * (s->>'quantity')::int) FROM jsonb_array_elements(j.craft->'consumed') s JOIN nw ON nw.item_key = s->>'itemId'), 0)
    ) AS grams FROM action_jobs j WHERE ${ACTIVE_CRAFT}
    UNION ALL
    -- caçada: todo o loot possível (spec 006); o personagem tem no máximo um job ativo
    SELECT j.character_id, COALESCE((SELECT SUM(nw.w * (l->>'quantity')::int) FROM jsonb_array_elements(j.hunt->'creature'->'loot') l
      JOIN nw ON nw.item_key = l->>'itemId'), 0) FROM action_jobs j WHERE ${ACTIVE_HUNT})
  SELECT count(*) AS n FROM characters c LEFT JOIN inv ON inv.character_id = c.id LEFT JOIN pending p ON p.character_id = c.id
   WHERE (p.character_id IS NOT NULL OR c.id IN (SELECT ci.character_id FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE i.item_key = $1))
     AND COALESCE(inv.grams, 0) + COALESCE(p.grams, 0) > c.inventory_weight_max`;

export class PgAdminStore implements AdminStore {
  constructor(private readonly tx: SqlTx, private readonly atlas?: TileAtlas) {}

  get quests() { return createPgQuestStore(this.tx); }

  get moderation() { return createPgModerationStore(this.tx); }

  async resourceIds(): Promise<string[]> {
    const { rows } = await this.tx.query<{ id: string }>('SELECT id FROM resource_definitions ORDER BY id');
    return rows.map((r) => r.id);
  }

  async getTile(coord: Axial): Promise<AdminTile | null> {
    // Superfície (nível 0): o editor ainda não desce à caverna (spec 008 FR-009).
    const { rows } = await this.tx.query<{ terrain_type: string; object_id: string | null; resources: Record<string, number> }>(
      'SELECT terrain_type, object_id, resources FROM hex_tiles WHERE level = 0 AND q_coord = $1 AND r_coord = $2 FOR UPDATE',
      [coord.q, coord.r],
    );
    const row = rows[0];
    if (row) return { coord: { q: coord.q, r: coord.r }, terrain: row.terrain_type, object: row.object_id, resources: row.resources };
    // o hexágono intocado do mundo planetário vem do atlas; apagar a linha devolve o gerado (spec 056 FR-004)
    const sample = this.atlas?.sampleTile(coord, 0);
    return sample ? { coord: { q: coord.q, r: coord.r }, terrain: sample.terrain, object: sample.object ?? null, resources: { ...(sample.resources ?? {}) } } : null;
  }

  async upsertTile(tile: AdminTile): Promise<void> {
    await this.tx.query(
      `INSERT INTO hex_tiles (level, q_coord, r_coord, terrain_type, object_id, resources, regrows_at) VALUES (0, $1, $2, $3, $4, $5, $6)
       ON CONFLICT (level, q_coord, r_coord) DO UPDATE
         SET terrain_type = EXCLUDED.terrain_type, object_id = EXCLUDED.object_id, resources = EXCLUDED.resources, regrows_at = EXCLUDED.regrows_at`,
      [tile.coord.q, tile.coord.r, tile.terrain, tile.object, JSON.stringify(tile.resources), tile.regrowsAt ?? null],
    );
  }

  async deleteTile(coord: Axial): Promise<void> {
    await this.tx.query('DELETE FROM hex_tiles WHERE level = 0 AND q_coord = $1 AND r_coord = $2', [coord.q, coord.r]);
  }

  async countCharactersAt(coord: Axial): Promise<number> {
    const { rows } = await this.tx.query<{ n: string }>('SELECT count(*) AS n FROM characters WHERE q_coord = $1 AND r_coord = $2', [coord.q, coord.r]);
    return Number(rows[0]?.n ?? 0);
  }

  async getItem(itemId: string): Promise<AdminItem | null> {
    const { rows } = await this.tx.query<EffectRow & { item_name: string; item_type: string; weight: number }>(
      `SELECT item_key, item_name, item_type, weight, ${EFFECT_COLUMNS} FROM items WHERE item_key = $1 FOR UPDATE`,
      [itemId],
    );
    const r = rows[0];
    return r ? { id: r.item_key, name: r.item_name, type: r.item_type, weightGrams: r.weight, toolTag: r.tool_tag, toolSpeed: r.tool_speed, ...combatOf(r) } : null;
  }

  async upsertItem(item: AdminItem): Promise<'OK' | 'WEIGHT_OVERFLOW'> {
    const overflow = await this.tx.query<{ n: string }>(OVERFLOW_SQL, [item.id, item.weightGrams]);
    if (Number(overflow.rows[0]?.n ?? 0) > 0) return 'WEIGHT_OVERFLOW';
    await this.tx.query(
      `INSERT INTO items (item_key, item_name, item_type, weight, is_stackable, effects) VALUES ($1, $2, $3, $4, TRUE, $5)
       ON CONFLICT (item_key) DO UPDATE SET item_name = EXCLUDED.item_name, item_type = EXCLUDED.item_type, weight = EXCLUDED.weight,
         effects = EXCLUDED.effects`,
      [item.id, item.name, item.type, item.weightGrams, itemEffects(item)],
    );
    await this.tx.query(
      `UPDATE characters c SET inventory_weight_current = (
         SELECT COALESCE(SUM(i.weight * ci.quantity), 0) FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE ci.character_id = c.id)
        WHERE c.id IN (SELECT ci.character_id FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE i.item_key = $1)`,
      [item.id],
    );
    return 'OK';
  }

  async getRecipe(recipeId: string): Promise<RecipeDefinition | null> {
    const { rows } = await this.tx.query<RecipeRow>(`${RECIPE_SELECT} WHERE rd.id = $1 FOR UPDATE OF rd`, [recipeId]);
    return rows[0] ? toRecipe(rows[0]) : null;
  }

  upsertRecipe(recipe: RecipeDefinition): Promise<void> {
    return upsertRecipeRow(this.tx, recipe);
  }

  async contentGraph(): Promise<ContentGraph> {
    const skills = await this.tx.query<{ skill_name: string }>('SELECT skill_name FROM skills ORDER BY skill_name');
    const items = await this.tx.query<EffectRow>(`SELECT item_key, ${EFFECT_COLUMNS} FROM items ORDER BY item_key`);
    const resources = await this.tx.query<ResourceRow>(`${RESOURCE_SELECT} ORDER BY rd.id`);
    const recipes = await this.tx.query<RecipeRow>(`${RECIPE_SELECT} ORDER BY rd.id`);
    const creatures = await this.tx.query<CreatureRow>(`${CREATURE_SELECT} ORDER BY id`);
    return {
      skillIds: skills.rows.map((r) => r.skill_name),
      items: items.rows.map((r) => ({ id: r.item_key, toolTag: r.tool_tag, ...combatOf(r) })),
      resources: resources.rows.map(toResource),
      recipes: recipes.rows.map(toRecipe),
      creatures: creatures.rows.map(toCreature),
    };
  }

  async getCreature(creatureId: string): Promise<CreatureContent | null> {
    const { rows } = await this.tx.query<CreatureRow>(`${CREATURE_SELECT} WHERE id = $1 FOR UPDATE`, [creatureId]);
    return rows[0] ? toCreature(rows[0]) : null;
  }

  upsertCreature(creature: CreatureContent): Promise<void> {
    return upsertCreatureRow(this.tx, creature);
  }

  async countActiveHunts(creatureId: string): Promise<number> {
    const { rows } = await this.tx.query<{ n: string }>(`SELECT count(*) AS n FROM action_jobs WHERE ${ACTIVE_HUNT} AND hunt->'creature'->>'id' = $1`, [creatureId]);
    return Number(rows[0]?.n ?? 0);
  }

  async countActiveCrafts(recipeId: string): Promise<number> {
    const { rows } = await this.tx.query<{ n: string }>(`SELECT count(*) AS n FROM action_jobs WHERE ${ACTIVE_CRAFT} AND craft->'recipe'->>'id' = $1`, [recipeId]);
    return Number(rows[0]?.n ?? 0);
  }

  appendAudit(entry: AuditEntry): Promise<void> {
    return appendAuditRow(this.tx, entry);
  }

  async listAudit(limit: number): Promise<AuditRecord[]> {
    const { rows } = await this.tx.query<AuditRow>(`${AUDIT_SELECT} ORDER BY id DESC LIMIT $1`, [Math.max(0, limit)]);
    return rows.map(toAuditRecord);
  }

  async verifyAuditChain(): Promise<number | null> {
    const { rows } = await this.tx.query<AuditRow>(`${AUDIT_SELECT} ORDER BY id ASC`);
    const records = rows.map(toAuditRecord);
    const broken = firstBrokenLink(
      records.map(({ id: _id, hash, ...entry }, i) => ({ entry, hash, previousHash: rows[i]!.previous_hash })),
    );
    return broken === null ? null : records[broken]!.id;
  }
}

const AUDIT_CHAIN_LOCK = 7_413_001;
const AUDIT_SELECT = `SELECT id, actor_player_id, action, target, before_state, after_state, previous_hash, entry_hash,
       ROUND(EXTRACT(EPOCH FROM occurred_at) * 1000)::bigint AS occurred_ms FROM admin_audit`;

interface AuditRow {
  id: string;
  actor_player_id: string;
  action: AuditRecord['action'];
  target: string;
  before_state: unknown;
  after_state: unknown;
  previous_hash: string;
  entry_hash: string;
  occurred_ms: string;
}

function toAuditRecord(r: AuditRow): AuditRecord {
  return {
    id: Number(r.id),
    actorPlayerId: r.actor_player_id,
    action: r.action,
    target: r.target,
    before: r.before_state,
    after: r.after_state,
    occurredAt: Number(r.occurred_ms),
    hash: r.entry_hash,
  };
}

export class PgAdminUnitOfWork implements AdminUnitOfWork {
  constructor(private readonly db: SqlDatabase, private readonly atlas?: TileAtlas) {}

  runAdmin<T>(work: (store: AdminStore) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new PgAdminStore(tx, this.atlas)));
  }
}

/** Elo novo da trilha encadeada, na transação dada (o mesmo para o admin e para o jogo). */
export async function appendAuditRow(tx: SqlTx, entry: AuditEntry): Promise<void> {
  // Serializa quem escreve na trilha: sem isso, duas transações simultâneas leriam o mesmo elo e bifurcariam a cadeia.
  await tx.query('SELECT pg_advisory_xact_lock($1)', [AUDIT_CHAIN_LOCK]);
  const last = await tx.query<{ entry_hash: string }>('SELECT entry_hash FROM admin_audit ORDER BY id DESC LIMIT 1');
  const previousHash = last.rows[0]?.entry_hash ?? GENESIS_HASH;
  await tx.query(
    `INSERT INTO admin_audit (actor_player_id, action, target, before_state, after_state, occurred_at, previous_hash, entry_hash)
     VALUES ($1, $2, $3, $4, $5, ${ms('$6')}, $7, $8)`,
    [entry.actorPlayerId, entry.action, entry.target, JSON.stringify(entry.before), JSON.stringify(entry.after), entry.occurredAt, previousHash, chainHash(previousHash, entry)],
  );
}
