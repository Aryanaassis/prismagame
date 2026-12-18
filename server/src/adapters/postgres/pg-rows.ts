/** Mapeamento linha SQL → tipos do domínio (sem lógica de negócio). */
import type { Meal } from '../../domain/nourishment';
import type { ArmorInstance, AttributeId, WeaponInstance } from '../../domain/combat';
import type { Loadout } from '../../domain/equipment';
import type { Vitals } from '../../domain/vitals';
import type { SqlTx } from './sql';
import type { TradeJobData } from '../../domain/trade';
import type { GatherAuto, ActionJob, ActionType, BuildJobData, CraftJobData, ExploreJobData, HuntJobData, JobStatus, WalkJobData } from '../../domain/action-job';
import type { Level } from '../../domain/walk';
import type { RecipeDefinition, ResourceDefinition } from '../../domain/content';
import type { CreatureContent } from '../../domain/game-content';
import type { CharacterSkill } from '../../domain/skills';
import type { Quality, ToolInstance } from '../../domain/quality';
import type { CharacterRecord } from '../../application/ports';

export interface CharacterRow {
  id: string;
  player_id: string;
  q_coord: number;
  r_coord: number;
  level: number;
  is_online: boolean;
  busy_job_id: string | null;
  inventory_weight_current: number;
  inventory_weight_max: number;
  coins: string | number;
  health_current: number;
  health_max: number;
  /** Epoch ms (bigint chega como texto). */
  health_updated_ms: string | number;
  last_pvp_at?: string | number;
  fed_until: string | number;
  last_meal_at: string | number;
  stamina: VitalColumns;
  mana: VitalColumns;
  loadout: Loadout;
}

/** [atual, máximo, hora da gravação] */
export type VitalColumns = [number, number, number];

/** Colunas da vida (spec 006 FR-006), com a hora em milissegundos; `p` é o prefixo da tabela (ex.: 'c.'). */
export const healthColumns = (p = '') =>
  `${p}health_current, ${p}health_max, ROUND(EXTRACT(EPOCH FROM ${p}health_updated_at) * 1000)::bigint AS health_updated_ms, ${p}fed_until, ${p}last_meal_at,
   json_build_array(${p}stamina_current, ${p}stamina_max, ${p}stamina_at) AS stamina, json_build_array(${p}mana_current, ${p}mana_max, ${p}mana_at) AS mana, ${p}loadout`;

const toVital = ([current, max, updatedAt]: VitalColumns) => ({ current, max, updatedAt: Number(updatedAt) });
export const toVitals = (row: Pick<CharacterRow, 'stamina' | 'mana'>): Vitals => ({ stamina: toVital(row.stamina), mana: toVital(row.mana) });

/** Vigor e mana (spec 073): só o que veio muda. */
export async function setVitalsRow(tx: SqlTx, characterId: string, { stamina, mana }: Partial<Vitals>): Promise<void> {
  const { rows } = await tx.query(
    `UPDATE characters SET stamina_current = COALESCE($2, stamina_current), stamina_at = COALESCE($3, stamina_at),
            mana_current = COALESCE($4, mana_current), mana_at = COALESCE($5, mana_at) WHERE id = $1 RETURNING id`,
    [characterId, stamina?.current ?? null, stamina?.updatedAt ?? null, mana?.current ?? null, mana?.updatedAt ?? null],
  );
  if (rows.length === 0) throw new Error(`personagem inexistente: ${characterId}`);
}

/** Refeição (spec 069). */
export async function setMealRow(tx: SqlTx, characterId: string, meal: Meal): Promise<void> {
  const { rows } = await tx.query('UPDATE characters SET fed_until = $2, last_meal_at = $3 WHERE id = $1 RETURNING id', [characterId, meal.fedUntil, meal.lastMealAt]);
  if (rows.length === 0) throw new Error(`personagem inexistente: ${characterId}`);
}

/** Armas e armaduras carregadas, por item e qualidade (a mesma ordem da memória). */
export async function gearRows(tx: SqlTx, characterId: string): Promise<{ weapons: WeaponInstance[]; armors: ArmorInstance[] }> {
  // ordem por item e qualidade (a mesma da memória)
  const { rows } = await tx.query<{ item_key: string; quality: Quality; damage: number | null; attribute: AttributeId | null; armor: number | null }>(
    `SELECT i.item_key, ci.quality, (i.effects->>'weapon_damage')::float8 AS damage, i.effects->>'weapon_attribute' AS attribute, (i.effects->>'armor_value')::float8 AS armor
       FROM character_inventory ci JOIN items i ON i.id = ci.item_id
      WHERE ci.character_id = $1 AND ci.quantity > 0 AND (i.effects ? 'weapon_damage' OR i.effects ? 'armor_value')
      ORDER BY i.item_key, array_position(ARRAY['COMMON','EXCELLENT','MASTERWORK']::varchar[], ci.quality)`,
    [characterId],
  );
  return {
    weapons: rows.flatMap((r) => (r.damage !== null && r.attribute !== null ? [{ itemId: r.item_key, damage: r.damage, attribute: r.attribute, quality: r.quality }] : [])),
    armors: rows.flatMap((r) => (r.armor !== null ? [{ itemId: r.item_key, armor: r.armor, quality: r.quality }] : [])),
  };
}

/** O que está equipado (spec 075). */
export async function setLoadoutRow(tx: SqlTx, characterId: string, loadout: Loadout): Promise<void> {
  const { rows } = await tx.query('UPDATE characters SET loadout = $2 WHERE id = $1 RETURNING id', [characterId, JSON.stringify(loadout)]);
  if (rows.length === 0) throw new Error(`personagem inexistente: ${characterId}`);
}

export function toHealth(row: Pick<CharacterRow, 'health_current' | 'health_max' | 'health_updated_ms'>): CharacterRecord['health'] {
  return { current: row.health_current, max: row.health_max, updatedAt: Number(row.health_updated_ms) };
}

export interface JobRow {
  id: string;
  character_id: string;
  action_type: string;
  resource_id: string | null;
  q_coord: number;
  r_coord: number;
  status: string;
  created_ms: string | number;
  completes_ms: string | number;
  craft: CraftJobData | null;
  hunt: HuntJobData | null;
  walk: WalkJobData | null;
  build: BuildJobData | null;
  explore: ExploreJobData | null;
  trade: TradeJobData | null;
  gather: GatherAuto | null;
}

export interface CreatureRow {
  id: string;
  creature_name: string;
  biomes: string[];
  skill: number;
  health: number;
  damage: number;
  attribute: number;
  armor: number;
  hunt_time_ms: number;
  loot: CreatureContent['loot'];
  gain_chance: number;
  gain_amount: number;
}

export const CREATURE_SELECT = `SELECT id, creature_name, biomes, skill, health, damage, attribute, armor, hunt_time_ms, loot, gain_chance, gain_amount
  FROM creature_definitions`;

export function toCreature(row: CreatureRow): CreatureContent {
  return {
    id: row.id,
    name: row.creature_name,
    biomes: row.biomes,
    skill: row.skill,
    health: row.health,
    damage: row.damage,
    attribute: row.attribute,
    armor: row.armor,
    huntTimeMs: row.hunt_time_ms,
    loot: row.loot,
    gainChance: row.gain_chance,
    gainAmount: row.gain_amount,
  };
}

export interface ResourceRow {
  id: string;
  item_key: string;
  weight: number;
  skill_name: string;
  required_tool_tag: string | null;
  speed_tool_tag: string | null;
  base_time_ms: number;
  yield_base: number;
  yield_per_skill_point: number;
  gain_chance: number;
  gain_amount: number;
}

export interface RecipeRow {
  id: string;
  recipe_name: string;
  skill_name: string;
  difficulty: number;
  min_skill: number;
  inputs: Record<string, number>;
  output_key: string;
  output_quantity: number;
  base_time_ms: number;
  required_tool_tag: string | null;
  gain_chance: number;
  gain_amount: number;
  station: string | null;
}

export const EPOCH_MS = (column: string) => `ROUND(EXTRACT(EPOCH FROM ${column}) * 1000)::bigint`;

export const JOB_COLUMNS = `id, character_id, action_type, resource_id, q_coord, r_coord, status,
  ${EPOCH_MS('created_at')} AS created_ms, ${EPOCH_MS('completes_at')} AS completes_ms, craft, hunt, walk, build, explore, trade, gather`;

export const RECIPE_SELECT = `SELECT rd.id, rd.recipe_name, s.skill_name, rd.difficulty, rd.min_skill, rd.inputs, i.item_key AS output_key,
  rd.output_quantity, rd.base_time_ms, rd.required_tool_tag, rd.gain_chance, rd.gain_amount, rd.station
  FROM recipe_definitions rd JOIN skills s ON s.id = rd.skill_id JOIN items i ON i.id = rd.output_item_id`;

export function toRecipe(row: RecipeRow): RecipeDefinition {
  return {
    id: row.id,
    name: row.recipe_name,
    skillId: row.skill_name,
    difficulty: row.difficulty,
    minSkill: row.min_skill,
    inputs: row.inputs,
    outputItemId: row.output_key,
    outputQuantity: row.output_quantity,
    baseTimeMs: row.base_time_ms,
    requiredToolTag: row.required_tool_tag,
    gainChance: row.gain_chance,
    gainAmount: row.gain_amount,
    // só quando existe: a receita sem estação é igual à de antes da spec 054 (memória e PostgreSQL concordam)
    ...(row.station ? { station: row.station } : {}),
  };
}

export const RESOURCE_SELECT = `SELECT rd.id, i.item_key, i.weight, s.skill_name, rd.required_tool_tag, rd.speed_tool_tag, rd.base_time_ms,
  rd.yield_base, rd.yield_per_skill_point, rd.gain_chance, rd.gain_amount
  FROM resource_definitions rd JOIN items i ON i.id = rd.item_id JOIN skills s ON s.id = rd.required_skill_id`;

export function toCharacter(row: CharacterRow, skills: CharacterSkill[], tools: ToolInstance[]): CharacterRecord {
  return {
    id: row.id,
    playerId: row.player_id,
    position: { q: row.q_coord, r: row.r_coord },
    level: row.level as Level,
    isOnline: row.is_online,
    busyJobId: row.busy_job_id,
    skills,
    tools,
    inventoryWeightCurrent: row.inventory_weight_current,
    inventoryWeightMax: row.inventory_weight_max,
    coins: Number(row.coins),
    health: toHealth(row),
    lastPvpAt: Number(row.last_pvp_at ?? 0),
    meal: { fedUntil: Number(row.fed_until), lastMealAt: Number(row.last_meal_at) },
    vitals: toVitals(row),
    loadout: row.loadout,
  };
}

/** Muda a coleta automática do job pendente (spec 079 FR-004); false se ele já está em resolução. */
export async function setJobGatherRow(tx: SqlTx, jobId: string, gather: GatherAuto | null): Promise<boolean> {
  const { rows } = await tx.query(
    `UPDATE action_jobs SET gather = $2 WHERE id = (SELECT id FROM action_jobs WHERE id = $1 AND status = 'PENDING' FOR UPDATE SKIP LOCKED) RETURNING id`,
    [jobId, gather ? JSON.stringify(gather) : null],
  );
  return rows.length > 0;
}

export function toJob(row: JobRow): ActionJob {
  return {
    id: row.id,
    characterId: row.character_id,
    type: row.action_type as ActionType,
    resourceId: row.resource_id,
    target: { q: row.q_coord, r: row.r_coord },
    status: row.status as JobStatus,
    createdAt: Number(row.created_ms),
    completesAt: Number(row.completes_ms),
    ...(row.craft ? { craft: row.craft } : {}),
    ...(row.hunt ? { hunt: row.hunt } : {}),
    ...(row.walk ? { walk: row.walk } : {}),
    ...(row.build ? { build: row.build } : {}),
    ...(row.explore ? { explore: row.explore } : {}),
    ...(row.trade ? { trade: row.trade } : {}),
    ...(row.gather ? { gather: row.gather } : {}),
  };
}

export function toResource(row: ResourceRow): ResourceDefinition {
  return {
    id: row.id,
    itemId: row.item_key,
    itemWeightGrams: row.weight,
    requiredSkillId: row.skill_name,
    requiredToolTag: row.required_tool_tag,
    // só quando existe: o recurso sem ferramenta que acelera é igual ao de antes da Forja (memória e PostgreSQL concordam)
    ...(row.speed_tool_tag ? { speedToolTag: row.speed_tool_tag } : {}),
    baseTimeMs: row.base_time_ms,
    yieldBase: row.yield_base,
    yieldPerSkillPoint: row.yield_per_skill_point,
    gainChance: row.gain_chance,
    gainAmount: row.gain_amount,
  };
}
