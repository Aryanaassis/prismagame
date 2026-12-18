/** GameQueries sobre PostgreSQL: leituras sem lock, numa transação curta (snapshot consistente). */
import type { Catalog, CharacterSummary, CharacterView, GameQueries, LodCountRow, TileView, ViewportSnapshot } from '../../application/ports';
import type { GatherMode } from '../../domain/action-job';
import { type RelationKind, mapRelationOf } from '../../domain/clan';
import type { CharacterSkill } from '../../domain/skills';
import { type Axial, hexesInRadius } from '../../domain/hex';
import { type TileAtlas, packKey } from './pg-tiles';
import { type Cell, cellCenter, cellOf } from '../../domain/lod';
import type { WalkJobData } from '../../domain/action-job';
import { arrivalOf, walkPathOf } from '../../domain/movement';
import type { Level } from '../../domain/walk';
import { type SqlDatabase, readOnly } from './sql';
import type { CharacterRankingEntry, ClanPublic, ClanRankingEntry, ClanScreen, VisibleCharacter } from '../../application/clan-ports';
import { characterRankings, charactersInRadius, clanRankings, clanScreen, listClans, publicClan } from './pg-clan-store';
import { CREATURE_SELECT, type CreatureRow, type VitalColumns, toVitals, healthColumns, type RecipeRow, RECIPE_SELECT, toCreature, toHealth, toRecipe } from './pg-rows';
import type { Loadout } from '../../domain/equipment';
import type { AttributeId } from '../../domain/combat';
import type { Quality } from '../../domain/quality';

interface CatalogItemRow {
  item_key: string;
  item_name: string;
  item_type: string;
  weight: number;
  tool_tag: string | null;
  tool_speed: number | null;
  weapon_damage: number | null;
  weapon_attribute: AttributeId | null;
  armor_value: number | null;
}

interface CharacterViewRow {
  gather_mode: GatherMode | null;
  skills: Array<[string, number, boolean]>;
  inventory: Array<[string, Quality, number]>;
  vessels: Array<[string, string, number | null, number | null, Record<string, number>]> | null;
  id: string;
  char_name: string;
  player_id: string;
  q_coord: number;
  r_coord: number;
  level: number;
  is_online: boolean;
  inventory_weight_current: number;
  inventory_weight_max: number;
  coins: string | number;
  health_current: number;
  health_max: number;
  health_updated_ms: string | number;
  fed_until: string | number;
  stamina: VitalColumns;
  mana: VitalColumns;
  loadout: Loadout;
  job_id: string | null;
  creature_id: string | null;
  structure_id: string | null;
  dismantle: boolean | null;
  portal_kind: string | null;
  action_type: string | null;
  resource_id: string | null;
  recipe_id: string | null;
  job_q: number | null;
  job_r: number | null;
  started_ms: string | null;
  completes_ms: string | null;
  walk: WalkJobData | null;
}

export class PgGameQueries implements GameQueries {
  /** Com o atlas, o viewport do mundo planetário completa o que a tabela não tem (spec 056 FR-003). */
  constructor(private readonly db: SqlDatabase, private readonly atlas?: TileAtlas) {}

  clanScreen(characterId: string): Promise<ClanScreen> {
    return readOnly(this.db, (tx) => clanScreen(tx, characterId));
  }

  publicClan(clanId: string): Promise<ClanPublic | null> {
    return readOnly(this.db, (tx) => publicClan(tx, clanId));
  }

  listClans(page: number): Promise<{ clans: readonly ClanPublic[]; total: number }> {
    return readOnly(this.db, (tx) => listClans(tx, page));
  }

  charactersInRadius(viewerCharacterId: string, center: Axial, radius: number, level: Level = 0): Promise<VisibleCharacter[]> {
    return readOnly(this.db, (tx) => charactersInRadius(tx, viewerCharacterId, center, radius, level));
  }

  characterRankings(page: number): Promise<{ entries: readonly CharacterRankingEntry[]; total: number }> {
    return readOnly(this.db, (tx) => characterRankings(tx, page));
  }

  clanRankings(page: number): Promise<{ entries: readonly ClanRankingEntry[]; total: number }> {
    return readOnly(this.db, (tx) => clanRankings(tx, page));
  }

  catalog(): Promise<Catalog> {
    return readOnly(this.db, async (tx) => {
      const items = await tx.query<CatalogItemRow>(
        `SELECT item_key, item_name, item_type, weight, effects->>'tool_tag' AS tool_tag, (effects->>'tool_speed')::float8 AS tool_speed,
                (effects->>'weapon_damage')::float8 AS weapon_damage, effects->>'weapon_attribute' AS weapon_attribute, (effects->>'armor_value')::float8 AS armor_value
           FROM items ORDER BY item_key`,
      );
      const resources = await tx.query<{ id: string; item_key: string; skill_name: string; required_tool_tag: string | null }>(
        `SELECT rd.id, i.item_key, s.skill_name, rd.required_tool_tag
           FROM resource_definitions rd JOIN items i ON i.id = rd.item_id JOIN skills s ON s.id = rd.required_skill_id ORDER BY rd.id`,
      );
      const recipes = await tx.query<RecipeRow>(`${RECIPE_SELECT} ORDER BY rd.id`);
      const creatures = await tx.query<CreatureRow>(`${CREATURE_SELECT} ORDER BY id`);
      return {
        recipes: recipes.rows.map(toRecipe),
        creatures: creatures.rows.map(toCreature),
        items: items.rows.map((r) => ({
          id: r.item_key,
          name: r.item_name,
          type: r.item_type,
          weightGrams: r.weight,
          toolTag: r.tool_tag,
          toolSpeed: r.tool_speed,
          weaponDamage: r.weapon_damage,
          weaponAttribute: r.weapon_attribute,
          armorValue: r.armor_value,
        })),
        resources: resources.rows.map((r) => ({ id: r.id, itemId: r.item_key, requiredSkillId: r.skill_name, requiredToolTag: r.required_tool_tag })),
      };
    });
  }

  listCharacters(playerId: string): Promise<CharacterSummary[]> {
    return readOnly(this.db, async (tx) => {
      const { rows } = await tx.query<{ id: string; char_name: string; q_coord: number; r_coord: number; level: number }>(
        'SELECT id, char_name, q_coord, r_coord, level FROM characters WHERE player_id = $1 ORDER BY created_at, id',
        [playerId],
      );
      return rows.map((r) => ({ id: r.id, name: r.char_name, position: { q: r.q_coord, r: r.r_coord }, level: r.level as Level }));
    });
  }

  getCharacter(characterId: string): Promise<CharacterView | null> {
    return readOnly(this.db, async (tx) => {
      const { rows } = await tx.query<CharacterViewRow>(
        `SELECT c.id, c.char_name, c.player_id, c.q_coord, c.r_coord, c.level, c.is_online, c.inventory_weight_current, c.inventory_weight_max, c.coins, ${healthColumns('c.')},
                j.id AS job_id, j.action_type, j.resource_id, j.craft->'recipe'->>'id' AS recipe_id, j.hunt->'creature'->>'id' AS creature_id, j.build->'structure'->>'id' AS structure_id, (j.build->>'dismantle')::boolean AS dismantle, j.explore->'kind'->>'id' AS portal_kind, j.q_coord AS job_q, j.r_coord AS job_r, j.walk, j.gather->>'mode' AS gather_mode,
                ROUND(EXTRACT(EPOCH FROM j.created_at) * 1000)::bigint AS started_ms,
                ROUND(EXTRACT(EPOCH FROM j.completes_at) * 1000)::bigint AS completes_ms,
                (SELECT COALESCE(json_agg(json_build_array(s.skill_name, cs.value, cs.is_locked) ORDER BY s.skill_name), '[]')
                   FROM character_skills cs JOIN skills s ON s.id = cs.skill_id WHERE cs.character_id = c.id) AS skills,
                -- ordem por item e qualidade (a mesma da memória: COMMON < EXCELLENT < MASTERWORK)
                (SELECT COALESCE(json_agg(json_build_array(i.item_key, ci.quality, ci.quantity)
                          ORDER BY i.item_key, array_position(ARRAY['COMMON','EXCELLENT','MASTERWORK']::varchar[], ci.quality)), '[]')
                   FROM character_inventory ci JOIN items i ON i.id = ci.item_id WHERE ci.character_id = c.id) AS inventory,
                (SELECT json_agg(json_build_array(v.id, v.kind, v.q_coord, v.r_coord, v.refits) ORDER BY v.id) FROM vessels v WHERE v.owner_id = c.id) AS vessels
           FROM characters c LEFT JOIN action_jobs j ON j.id = c.busy_job_id
          WHERE c.id = $1`,
        [characterId],
        'get_char_view_v6',
      );
      const c = rows[0];
      if (!c) return null;
      // skills e inventário vêm no mesmo comando, como arrays compactos (uma ida e volta em vez de três)
      return toView(
        c,
        c.skills.map(([skill_name, value, is_locked]) => ({ skill_name, value, is_locked })),
        c.inventory.map(([item_key, quality, quantity]) => ({ item_key, quality, quantity })),
      );
    });
  }

  worldCounters(names: readonly string[]): Promise<Readonly<Record<string, number>>> {
    if (names.length === 0) return Promise.resolve({});
    return readOnly(this.db, async (tx) => {
      const { rows } = await tx.query<{ name: string; value: string | number }>('SELECT name, value FROM world_counters WHERE name = ANY($1::text[])', [[...names]]);
      return Object.fromEntries(rows.map((r) => [r.name, Number(r.value)]));
    });
  }

  lodCounts(level: Level, radius: number, cells: readonly Cell[]): Promise<LodCountRow[]> {
    if (cells.length === 0) return Promise.resolve([]);
    if (this.atlas) return this.planetaryLodCounts(this.atlas, level, radius, cells);
    const is = cells.map((c) => c.i);
    const js = cells.map((c) => c.j);
    return readOnly(this.db, async (tx) => {
      const { rows } = await tx.query<{ ci: number; cj: number; kind: 'T' | 'O'; key: string; n: number }>(
        `SELECT l.ci, l.cj, l.kind, l.key, l.n FROM lod_counts l
           JOIN unnest($3::int[], $4::int[]) AS c(i, j) ON l.ci = c.i AND l.cj = c.j
          WHERE l.level = $1 AND l.scale = $2 AND l.n > 0
            -- a faixa usa o prefixo da chave primária (level, scale, ci, cj): sem ela, a junção varria a escala inteira
            AND l.ci BETWEEN $5 AND $6 AND l.cj BETWEEN $7 AND $8
          ORDER BY l.ci, l.cj, l.kind, l.key`,
        [level, radius, is, js, Math.min(...is), Math.max(...is), Math.min(...js), Math.max(...js)],
      );
      return rows.map((r) => ({ i: r.ci, j: r.cj, kind: r.kind, key: r.key, n: r.n }));
    });
  }

  /** Contagem do atlas por célula: o atlas não muda, então cada célula é contada uma vez (LRU limitada, DEC-80). */
  private readonly atlasCells = new Map<string, Map<string, number>>();

  private atlasCell(atlas: TileAtlas, level: Level, radius: number, cell: Cell): Map<string, number> {
    const key = `${level}:${radius}:${cell.i},${cell.j}`;
    const hit = this.atlasCells.get(key);
    if (hit) {
      this.atlasCells.delete(key);
      this.atlasCells.set(key, hit);
      return hit;
    }
    const center = cellCenter(cell, radius);
    const counts = atlas.countDisc?.(center, radius, level) ?? sumSamples(atlas, center, radius, level);
    if (this.atlasCells.size >= ATLAS_CELL_CACHE) this.atlasCells.delete(this.atlasCells.keys().next().value!);
    this.atlasCells.set(key, counts);
    return counts;
  }

  /**
   * As células do atlas em fatias de `LOD_SLICE_MS` (DEC-137): 217 células de Continente são 1,7 milhão de hexágonos, e
   * contá-las de uma vez parava o jogo de todos. Roda antes da transação, para não segurar uma conexão do pool.
   */
  private async atlasCounts(atlas: TileAtlas, level: Level, radius: number, cells: readonly Cell[]): Promise<Map<string, Map<string, number>>> {
    const counts = new Map<string, Map<string, number>>();
    let sliceStart = performance.now();
    for (const c of cells) {
      counts.set(`${c.i},${c.j}`, new Map(this.atlasCell(atlas, level, radius, c)));
      if (performance.now() - sliceStart < LOD_SLICE_MS) continue;
      await new Promise((resolve) => setImmediate(resolve));
      sliceStart = performance.now();
    }
    return counts;
  }

  /**
   * Zoom no mundo planetário (spec 056 FR-003): a base é o atlas; cada linha gravada na célula troca a amostra do atlas
   * pelo que está gravado. Os contadores por gatilho (lod_counts) só servem ao mundo pré-gravado.
   */
  private async planetaryLodCounts(atlas: TileAtlas, level: Level, radius: number, cells: readonly Cell[]): Promise<LodCountRow[]> {
    const sorted = [...cells].sort((a, b) => a.i - b.i || a.j - b.j);
    const counts = await this.atlasCounts(atlas, level, radius, sorted);
    return readOnly(this.db, async (tx) => {
      const centers = sorted.map((c) => cellCenter(c, radius));
      const qs = centers.map((c) => c.q);
      const rs = centers.map((c) => c.r);
      const { rows } = await tx.query<{ q_coord: number; r_coord: number; terrain_type: string; object_id: string | null }>(
        `SELECT q_coord, r_coord, terrain_type, object_id FROM hex_tiles
          WHERE level = $1 AND q_coord BETWEEN $2::int AND $3::int AND r_coord BETWEEN $4::int AND $5::int`,
        [level, Math.min(...qs) - radius, Math.max(...qs) + radius, Math.min(...rs) - radius, Math.max(...rs) + radius],
      );
      for (const row of rows) {
        const cell = cellOf({ q: row.q_coord, r: row.r_coord }, radius);
        const cellCounts = counts.get(`${cell.i},${cell.j}`);
        if (!cellCounts) continue;
        const base = atlas.sampleTile({ q: row.q_coord, r: row.r_coord }, level);
        if (base) countTile(cellCounts, base.terrain, base.object ?? null, -1);
        countTile(cellCounts, row.terrain_type, row.object_id, 1);
      }
      return sorted.flatMap((c) =>
        [...counts.get(`${c.i},${c.j}`)!]
          .filter(([, n]) => n > 0)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([k, n]) => ({ i: c.i, j: c.j, kind: k[0] as 'T' | 'O', key: k.slice(2), n })),
      );
    });
  }

  tilesInRadius(center: Axial, radius: number, level: Level = 0): Promise<TileView[]> {
    return readOnly(this.db, async (tx) => {
      // Caixa delimitadora (usa a PK) + distância hexagonal exata.
      const { rows } = await tx.query<TileRow>(
        `SELECT hex_tiles.q_coord, hex_tiles.r_coord, terrain_type, object_id, resources, regrows_at, floor_type, floor_mask, wall_type, wall_mask, gate_type, gate_mask, wall_damage, gate_damage, sanctuary,
         owner_character_id, owner_clan_id,
         CASE WHEN owner_clan_id IS NOT NULL THEN '[' || (SELECT tag FROM clans WHERE id = owner_clan_id) || ']'
              WHEN owner_character_id IS NOT NULL THEN (SELECT char_name FROM characters WHERE id = owner_character_id) END AS owner_name,
         ct.clan_id AS tower_clan, ct.health AS tower_health, ct.max_health AS tower_max
          FROM hex_tiles LEFT JOIN control_towers ct ON $4 = 0 AND ct.q_coord = hex_tiles.q_coord AND ct.r_coord = hex_tiles.r_coord
          WHERE level = $4 AND hex_tiles.q_coord BETWEEN $1::int - $3::int AND $1::int + $3::int
            AND hex_tiles.r_coord BETWEEN $2::int - $3::int AND $2::int + $3::int
            AND (abs(hex_tiles.q_coord - $1::int) + abs(hex_tiles.r_coord - $2::int) + abs(hex_tiles.q_coord + hex_tiles.r_coord - $1::int - $2::int)) <= 2 * $3::int
          ORDER BY hex_tiles.q_coord, hex_tiles.r_coord`,
        [center.q, center.r, radius, level],
        'tiles_in_radius_v6',
      );
      return withAtlas(rows.map(toTileView), this.atlas, center, radius, level);
    });
  }

  viewportSnapshot(characterId: string, radius: number): Promise<ViewportSnapshot | null> {
    return readOnly(this.db, async (tx) => {
      const { rows } = await tx.query<ViewportSnapshotRow>(VIEWPORT_SNAPSHOT_SQL, [characterId, radius], 'viewport_snap_v6');
      const row = rows[0];
      if (!row) return null;
      return {
        playerId: row.player_id,
        viewerClanId: row.viewer_clan,
        position: { q: row.q_coord, r: row.r_coord },
        level: row.level as Level,
        tiles: withAtlas(row.tiles.map(toTileView), this.atlas, { q: row.q_coord, r: row.r_coord }, radius, row.level as Level),
        characters: row.chars.map(toVisibleChar),
      };
    });
  }
}

interface TileRow {
  q_coord: number;
  r_coord: number;
  terrain_type: string;
  object_id: string | null;
  resources: Record<string, number>;
  regrows_at: string | number | null;
  floor_type: string | null;
  floor_mask: number;
  wall_type: string | null;
  wall_mask: number;
  wall_damage?: number;
  gate_damage?: number;
  owner_character_id?: string | null;
  owner_clan_id?: string | null;
  owner_name?: string | null;
  tower_clan?: string | null;
  tower_health?: number | null;
  tower_max?: number | null;
  gate_type: string | null;
  gate_mask: number;
  sanctuary: boolean;
}

interface CharSnapRow {
  id: string;
  char_name: string;
  q_coord: number;
  r_coord: number;
  viewer_clan: string | null;
  other_clan: string | null;
  clan_tag: string | null;
  rel_kind: RelationKind | null;
}

interface ViewportSnapshotRow {
  player_id: string;
  viewer_clan: string | null;
  q_coord: number;
  r_coord: number;
  level: number;
  tiles: TileRow[];
  chars: CharSnapRow[];
}

const toTileView = (r: TileRow): TileView => ({
  coord: { q: r.q_coord, r: r.r_coord },
  terrain: r.terrain_type,
  object: r.object_id,
  resources: r.resources,
  ...(r.regrows_at === null ? {} : { regrowsAt: Number(r.regrows_at) }),
  ...(r.floor_mask ? { floorType: r.floor_type, floorMask: Number(r.floor_mask) } : {}),
  ...(r.wall_mask ? { wallType: r.wall_type, wallMask: Number(r.wall_mask) } : {}),
  ...(r.gate_mask ? { gateType: r.gate_type, gateMask: Number(r.gate_mask) } : {}),
  ...(r.wall_damage ? { wallDamage: Number(r.wall_damage) } : {}),
  ...(r.gate_damage ? { gateDamage: Number(r.gate_damage) } : {}),
  ...(r.tower_clan ? { tower: { clanId: r.tower_clan, health: Number(r.tower_health), maxHealth: Number(r.tower_max) } } : {}),
  ...(r.owner_character_id || r.owner_clan_id ? { owner: { characterId: r.owner_character_id ?? null, clanId: r.owner_clan_id ?? null, name: r.owner_name ?? '' } } : {}),
  ...(r.sanctuary ? { sanctuary: true as const } : {}),
});

/** Células do atlas guardadas: 217 por leitura do zoom, com folga para ~9 áreas abertas. */
const ATLAS_CELL_CACHE = 2048;

/** Quanto a contagem do zoom trabalha antes de devolver a vez aos outros jogadores. */
const LOD_SLICE_MS = 5;

function sumSamples(atlas: TileAtlas, center: Axial, radius: number, level: Level): Map<string, number> {
  const counts = new Map<string, number>();
  for (const coord of hexesInRadius(center, radius)) {
    const t = atlas.sampleTile(coord, level);
    if (t) countTile(counts, t.terrain, t.object ?? null, 1);
  }
  return counts;
}

function countTile(counts: Map<string, number>, terrain: string, object: string | null, d: number): void {
  counts.set(`T:${terrain}`, (counts.get(`T:${terrain}`) ?? 0) + d);
  if (object) counts.set(`O:${object}`, (counts.get(`O:${object}`) ?? 0) + d);
}

/**
 * Hexágono a hexágono (spec 056 FR-003): o gravado vence; o que falta no raio vem do atlas. Ordem (q, r), como a do
 * SQL. Sem atlas (mundo pré-gravado), nada muda.
 */
function withAtlas(stored: TileView[], atlas: TileAtlas | undefined, center: Axial, radius: number, level: Level): TileView[] {
  if (!atlas) return stored;
  const have = new Set(stored.map((t) => packKey(t.coord.q, t.coord.r)));
  for (const coord of hexesInRadius(center, radius)) {
    if (have.has(packKey(coord.q, coord.r))) continue;
    const tile = atlas.sampleTile(coord, level);
    if (tile) stored.push({ coord, terrain: tile.terrain, object: tile.object ?? null, resources: { ...(tile.resources ?? {}) } });
  }
  return stored.sort((a, b) => a.coord.q - b.coord.q || a.coord.r - b.coord.r);
}

const toVisibleChar = (r: CharSnapRow): VisibleCharacter => ({
  characterId: r.id,
  name: r.char_name,
  position: { q: r.q_coord, r: r.r_coord },
  clanTag: r.clan_tag,
  relation: mapRelationOf(r.viewer_clan, r.other_clan, r.rel_kind),
});

const VIEWPORT_SNAPSHOT_SQL = `WITH me AS (
  SELECT id, player_id, q_coord, r_coord, level FROM characters WHERE id = $1
),
viewer AS (
  SELECT clan_id FROM clan_members WHERE character_id = $1
),
t AS (
  SELECT h.q_coord, h.r_coord, h.terrain_type, h.object_id, h.resources, h.regrows_at, h.floor_type, h.floor_mask, h.wall_type, h.wall_mask, h.gate_type, h.gate_mask, h.wall_damage, h.gate_damage, h.sanctuary,
         h.owner_character_id, h.owner_clan_id,
         CASE WHEN h.owner_clan_id IS NOT NULL THEN '[' || (SELECT tag FROM clans WHERE id = h.owner_clan_id) || ']'
              WHEN h.owner_character_id IS NOT NULL THEN (SELECT char_name FROM characters WHERE id = h.owner_character_id) END AS owner_name,
         ct.clan_id AS tower_clan, ct.health AS tower_health, ct.max_health AS tower_max
    FROM me JOIN hex_tiles h ON h.level = me.level
    LEFT JOIN control_towers ct ON h.level = 0 AND ct.q_coord = h.q_coord AND ct.r_coord = h.r_coord
   WHERE h.q_coord BETWEEN me.q_coord - $2::int AND me.q_coord + $2::int
     AND h.r_coord BETWEEN me.r_coord - $2::int AND me.r_coord + $2::int
     AND (abs(h.q_coord - me.q_coord) + abs(h.r_coord - me.r_coord) + abs(h.q_coord + h.r_coord - me.q_coord - me.r_coord)) <= 2 * $2::int
   ORDER BY h.q_coord, h.r_coord
),
nearby AS (
  SELECT ch.id, ch.char_name, ch.q_coord, ch.r_coord
    FROM me JOIN characters ch ON ch.level = me.level AND ch.id <> me.id
   WHERE ch.q_coord BETWEEN me.q_coord - $2::int AND me.q_coord + $2::int
     AND ch.r_coord BETWEEN me.r_coord - $2::int AND me.r_coord + $2::int
     AND (abs(ch.q_coord - me.q_coord) + abs(ch.r_coord - me.r_coord) + abs(ch.q_coord + ch.r_coord - me.q_coord - me.r_coord)) <= 2 * $2::int
   LIMIT 100
),
c AS (
  SELECT ch.id, ch.char_name, ch.q_coord, ch.r_coord,
         (SELECT clan_id FROM viewer) AS viewer_clan,
         m.clan_id AS other_clan,
         cl.tag AS clan_tag,
         r.kind AS rel_kind
    FROM nearby ch
    LEFT JOIN clan_members m ON m.character_id = ch.id
    LEFT JOIN clans cl ON cl.id = m.clan_id
    LEFT JOIN clan_relations r ON r.status = 'ACTIVE'
      AND ((r.clan_a = (SELECT clan_id FROM viewer) AND r.clan_b = m.clan_id)
        OR (r.clan_b = (SELECT clan_id FROM viewer) AND r.clan_a = m.clan_id))
   ORDER BY ch.char_name
)
SELECT me.player_id, me.q_coord, me.r_coord, me.level, (SELECT clan_id FROM viewer) AS viewer_clan,
       COALESCE((SELECT json_agg(t) FROM t), '[]'::json) AS tiles,
       COALESCE((SELECT json_agg(c) FROM c), '[]'::json) AS chars
  FROM me`;

function toView(
  c: CharacterViewRow,
  skills: ReadonlyArray<{ skill_name: string; value: number; is_locked: boolean }>,
  inventory: ReadonlyArray<{ item_key: string; quality: Quality; quantity: number }>,
): CharacterView {
  const totals: Record<string, number> = {};
  for (const i of inventory) totals[i.item_key] = (totals[i.item_key] ?? 0) + i.quantity;
  const activeJob =
    c.job_id === null
      ? null
      : { jobId: c.job_id, type: c.action_type ?? '', resourceId: c.resource_id, recipeId: c.recipe_id, creatureId: c.creature_id, ...(c.structure_id ? { structureId: c.structure_id } : {}), ...(c.dismantle ? { dismantle: true as const } : {}), ...(c.portal_kind ? { portalKind: c.portal_kind } : {}), target: { q: c.job_q ?? 0, r: c.job_r ?? 0 }, startedAt: Number(c.started_ms), completesAt: Number(c.completes_ms), ...walkOf(c), ...autoOf(c) };
  return {
    id: c.id,
    name: c.char_name,
    playerId: c.player_id,
    position: { q: c.q_coord, r: c.r_coord },
    level: c.level as Level,
    isOnline: c.is_online,
    skills: skills.map((s): CharacterSkill => ({ skillId: s.skill_name, value: s.value, isLocked: s.is_locked })),
    inventory: totals,
    stacks: inventory.map((i) => ({ itemId: i.item_key, quality: i.quality, quantity: i.quantity })),
    inventoryWeightCurrent: c.inventory_weight_current,
    inventoryWeightMax: c.inventory_weight_max,
    coins: Number(c.coins),
    health: toHealth(c),
    fedUntil: Number(c.fed_until),
    vitals: toVitals(c),
    loadout: c.loadout,
    vessels: (c.vessels ?? []).map(([id, kind, q, r, refits]) => ({ id, kind, at: q === null || r === null ? null : { q, r }, refits })),
    activeJob,
  };
}

/** Destino, chegada e trilha da caminhada (specs 009 FR-012 e 041 FR-001). */
/** A coleta automática: o modo do golpe, ou a caminhada itinerante que retoma a coleta (spec 079). */
const autoOf = (c: CharacterViewRow): { auto?: GatherMode } => (c.gather_mode ? { auto: c.gather_mode } : c.walk?.then ? { auto: 'roam' } : {});

function walkOf(c: CharacterViewRow): { destination: WalkJobData['destination'] | null; arrivesAt: number | null; walkPath?: Axial[]; goal?: WalkJobData['destination']; running?: true } {
  if (!c.walk) return { destination: null, arrivesAt: null };
  return {
    destination: c.walk.destination,
    arrivesAt: arrivalOf(Number(c.completes_ms), c.walk),
    ...(c.walk.run === undefined ? {} : { running: true as const }),
    walkPath: walkPathOf({ q: c.job_q ?? 0, r: c.job_r ?? 0 }, c.walk.rest),
    ...(c.walk.goal ? { goal: c.walk.goal } : {}),
  };
}
