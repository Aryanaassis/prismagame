/**
 * Hexágonos no PostgreSQL: leitura travada (FOR UPDATE) de um só ou do par de um passo (spec 049; DEC-80) e as
 * gravações de um hexágono (chão, camadas modulares, objeto). Fora de `hex_tiles`, o hex planetário vem do atlas
 * (spec 048).
 */
import type { AreaTile, TileModularPatch } from '../../application/ports';
import type { TileState } from '../../domain/gather';
import type { TileObjectState } from '../../domain/object-life';
import { type Axial, hexesInRadius } from '../../domain/hex';
import type { Level } from '../../domain/walk';
import type { SqlTx } from './sql';

export interface TileAtlas {
  sampleTile(coord: Axial, level: Level): { terrain: string; object?: string | null; resources?: Readonly<Record<string, number>> } | null;
  /** Contagem de um disco (`T:chão`, `O:objeto`) de uma vez; sem ela, o zoom soma `sampleTile`. */
  countDisc?(center: Axial, radius: number, level: Level): Map<string, number>;
}

/**
 * Grava a amostra do atlas quando a linha falta (spec 056): o hexágono passa a existir na tabela, com o terreno, o
 * objeto e os recursos do atlas. Concorrência: `ON CONFLICT DO NOTHING` (quem chegar depois só encontra a linha).
 * Devolve se havia o que gravar.
 */
export async function materialize(tx: SqlTx, atlas: TileAtlas | undefined, coord: Axial, level: Level): Promise<boolean> {
  const tile = atlas?.sampleTile(coord, level);
  if (!tile) return false;
  await tx.query(
    `INSERT INTO hex_tiles (level, q_coord, r_coord, terrain_type, object_id, resources) VALUES ($3, $1, $2, $4, $5, $6)
     ON CONFLICT (level, q_coord, r_coord) DO NOTHING`,
    [coord.q, coord.r, level, tile.terrain, tile.object ?? null, JSON.stringify(tile.resources ?? {})],
  );
  return true;
}

/** `UPDATE … RETURNING` num hexágono; se a linha falta e o atlas tem o hexágono, materializa e repete (spec 056 FR-002). */
export async function updateTile(tx: SqlTx, atlas: TileAtlas | undefined, coord: Axial, level: Level, sql: string, params: unknown[]): Promise<boolean> {
  const first = await tx.query(sql, params);
  if (first.rows.length > 0) return true;
  if (!(await materialize(tx, atlas, coord, level))) return false;
  return (await tx.query(sql, params)).rows.length > 0;
}

interface LockTileRow {
  q_coord: number;
  r_coord: number;
  terrain_type: string;
  object_id: string | null;
  resources: Record<string, number>;
  sanctuary: boolean;
  owner_character_id: string | null;
  owner_clan_id: string | null;
  floor_type: string | null;
  floor_mask: number;
  wall_type: string | null;
  wall_mask: number;
  gate_type: string | null;
  gate_mask: number;
  wall_damage: number;
  gate_damage: number;
  last_tax_week: number;
}

const COLUMNS = 'q_coord, r_coord, terrain_type, object_id, resources, sanctuary, owner_character_id, owner_clan_id, floor_type, floor_mask, wall_type, wall_mask, gate_type, gate_mask, wall_damage, gate_damage, last_tax_week';

/**
 * Trava o hexágono para mudar. Só do atlas: grava a amostra e trava a linha (spec 056 FR-001), para que a mudança
 * seguinte e uma transação concorrente vejam a mesma linha. O caminho comum (linha existe) é uma ida e volta só.
 */
export async function lockTile(tx: SqlTx, atlas: TileAtlas | undefined, coord: Axial, level: Level): Promise<TileState | null> {
  const select = () => tx.query<LockTileRow>(`SELECT ${COLUMNS} FROM hex_tiles WHERE level = $3 AND q_coord = $1 AND r_coord = $2 FOR UPDATE`, [coord.q, coord.r, level]);
  const { rows } = await select();
  if (rows[0] || !(await materialize(tx, atlas, coord, level))) return toTile(atlas, coord, level, rows[0]);
  return toTile(atlas, coord, level, (await select()).rows[0]);
}

/** Uma ida e volta; ORDER BY trava na mesma ordem em toda transação (sem impasse entre dois que se cruzam). */
export async function lockTilePair(tx: SqlTx, atlas: TileAtlas | undefined, a: Axial, b: Axial, level: Level): Promise<[TileState | null, TileState | null]> {
  const { rows } = await tx.query<LockTileRow>(
    `SELECT ${COLUMNS} FROM hex_tiles
      WHERE level = $5 AND ((q_coord = $1 AND r_coord = $2) OR (q_coord = $3 AND r_coord = $4))
      ORDER BY q_coord, r_coord FOR UPDATE`,
    [a.q, a.r, b.q, b.r, level],
  );
  const find = (c: Axial) => rows.find((r) => r.q_coord === c.q && r.r_coord === c.r);
  return [toTile(atlas, a, level, find(a)), toTile(atlas, b, level, find(b))];
}

function toTile(atlas: TileAtlas | undefined, coord: Axial, level: Level, row: LockTileRow | undefined): TileState | null {
  if (!row) {
    const tile = atlas?.sampleTile(coord, level);
    if (!tile) return null;
    return { coord: { q: coord.q, r: coord.r }, terrain: tile.terrain, object: tile.object ?? null, resources: { ...(tile.resources ?? {}) }, sanctuary: false };
  }
  const owner = row.owner_character_id || row.owner_clan_id ? { characterId: row.owner_character_id, clanId: row.owner_clan_id } : undefined;
  return {
    coord: { q: coord.q, r: coord.r }, terrain: row.terrain_type, object: row.object_id, resources: row.resources,
    ...(row.sanctuary ? { sanctuary: true } : {}), ...(owner ? { owner, taxWeek: Number(row.last_tax_week) } : {}),
    ...(row.floor_mask ? { floorType: row.floor_type, floorMask: row.floor_mask } : {}),
    ...(row.wall_mask ? { wallType: row.wall_type, wallMask: row.wall_mask } : {}),
    ...(row.gate_mask ? { gateType: row.gate_type, gateMask: row.gate_mask } : {}),
    ...(row.wall_damage ? { wallDamage: row.wall_damage } : {}),
    ...(row.gate_damage ? { gateDamage: row.gate_damage } : {}),
  };
}

const missing = (coord: Axial, level: Level) => new Error(`hexágono inexistente: ${level}:${coord.q},${coord.r}`);

export async function writeTileFloor(tx: SqlTx, atlas: TileAtlas | undefined, coord: Axial, level: Level, terrain: string): Promise<void> {
  const sql = 'UPDATE hex_tiles SET terrain_type = $4 WHERE level = $3 AND q_coord = $1 AND r_coord = $2 RETURNING q_coord';
  if (!(await updateTile(tx, atlas, coord, level, sql, [coord.q, coord.r, level, terrain]))) throw missing(coord, level);
}

/** Campo ausente no patch fica como está; presente (mesmo null) é gravado — o COALESCE antigo não deixava apagar. */
export async function writeTileModular(tx: SqlTx, atlas: TileAtlas | undefined, coord: Axial, level: Level, patch: TileModularPatch): Promise<void> {
  const ok = await updateTile(tx, atlas, coord, level,
    `UPDATE hex_tiles SET floor_type = CASE WHEN $8 THEN $4 ELSE floor_type END, floor_mask = COALESCE($5, floor_mask),
            wall_type = CASE WHEN $9 THEN $6 ELSE wall_type END, wall_mask = COALESCE($7, wall_mask),
            gate_type = CASE WHEN $12 THEN $10 ELSE gate_type END, gate_mask = COALESCE($11, gate_mask),
            -- dano de cerco (spec 057 FR-001): a camada que fica sem faces zera o dela
            wall_damage = CASE WHEN COALESCE($7, wall_mask) = 0 THEN 0 ELSE COALESCE($13, wall_damage) END,
            gate_damage = CASE WHEN COALESCE($11, gate_mask) = 0 THEN 0 ELSE COALESCE($14, gate_damage) END
      WHERE level = $3 AND q_coord = $1 AND r_coord = $2 RETURNING q_coord`,
    [coord.q, coord.r, level, patch.floorType ?? null, patch.floorMask ?? null, patch.wallType ?? null, patch.wallMask ?? null, 'floorType' in patch, 'wallType' in patch,
      patch.gateType ?? null, patch.gateMask ?? null, 'gateType' in patch, patch.wallDamage ?? null, patch.gateDamage ?? null],
  );
  if (!ok) throw missing(coord, level);
}

export async function writeTileObject(tx: SqlTx, atlas: TileAtlas | undefined, coord: Axial, level: Level, state: TileObjectState): Promise<void> {
  const sql = 'UPDATE hex_tiles SET object_id = $4, resources = $5, regrows_at = $6 WHERE level = $3 AND q_coord = $1 AND r_coord = $2 RETURNING q_coord';
  if (!(await updateTile(tx, atlas, coord, level, sql, [coord.q, coord.r, level, state.object, JSON.stringify(state.resources), state.regrowsAt]))) throw missing(coord, level);
}

type AreaRow = {
  level: number; q_coord: number; r_coord: number; terrain_type: string; object_id: string | null; floor_type: string | null; floor_mask: number;
  wall_type: string | null; wall_mask: number; gate_type: string | null; gate_mask: number; owner_character_id: string | null; gate_clan_id: string | null;
};

/**
 * Os hexágonos do disco, para o caminho (spec 019): caixa (PK) + distância hexagonal exata, sem trava. O portão traz as
 * chaves do dono, com o clã buscado só onde há portão (spec 052). Sem mundo na tabela (planetário, spec 048), o
 * terreno vem do atlas, o mesmo que o caminho de memória amostra.
 */
export async function readArea(tx: SqlTx, atlas: TileAtlas | undefined, center: Axial, radius: number, levels: readonly Level[]): Promise<AreaTile[]> {
  const { rows } = await tx.query<AreaRow>(
    `SELECT level, q_coord, r_coord, terrain_type, object_id, floor_type, floor_mask, wall_type, wall_mask, gate_type, gate_mask, owner_character_id,
            CASE WHEN gate_mask > 0 THEN COALESCE(owner_clan_id, (SELECT m.clan_id FROM clan_members m WHERE m.character_id = owner_character_id)) END AS gate_clan_id
       FROM hex_tiles
      WHERE level = ANY($4::smallint[]) AND q_coord BETWEEN $1::int - $3::int AND $1::int + $3::int
        AND r_coord BETWEEN $2::int - $3::int AND $2::int + $3::int
        AND (abs(q_coord - $1::int) + abs(r_coord - $2::int) + abs(q_coord + r_coord - $1::int - $2::int)) <= 2 * $3::int`,
    [center.q, center.r, radius, [...levels]],
  );
  const stored = rows.map((r): AreaTile => ({
    q: r.q_coord, r: r.r_coord, level: r.level as Level, terrain: r.terrain_type, object: r.object_id,
    ...(r.floor_mask ? { floorType: r.floor_type, floorMask: r.floor_mask } : {}),
    ...(r.wall_mask ? { wallType: r.wall_type, wallMask: r.wall_mask } : {}),
    ...(r.gate_mask ? { gateType: r.gate_type, gateMask: r.gate_mask } : {}),
    ...(r.gate_mask && (r.owner_character_id || r.gate_clan_id) ? { gateKeys: { characterId: r.owner_character_id, clanId: r.gate_clan_id } } : {}),
  }));
  if (!atlas) return stored;
  // hexágono a hexágono (spec 056 FR-003): o gravado vence; o que falta vem do atlas (uma área com uma obra não vira buraco)
  for (const level of levels) {
    const have = new Set(stored.filter((t) => t.level === level).map((t) => packKey(t.q, t.r)));
    for (const coord of hexesInRadius(center, radius)) {
      if (have.has(packKey(coord.q, coord.r))) continue;
      const tile = atlas.sampleTile(coord, level);
      if (tile) stored.push({ q: coord.q, r: coord.r, level, terrain: tile.terrain, object: tile.object ?? null });
    }
  }
  return stored;
}

/** Chave numérica de (q, r) (DEC-80): sem strings no laço da área; exata para |q|, |r| < 2^24. */
export const packKey = (q: number, r: number): number => (q + 0x800000) * 0x1000000 + (r + 0x800000);
