/**
 * Posse de terra e o que é do personagem, em memória: o imposto da semana (spec 058) e o que o banco solta (SET NULL)
 * ou apaga (CASCADE) quando a conta é apagada (LGPD) — posse, prefeito, candidaturas, ordens à venda e masmorras.
 */
import type { Axial } from '../../domain/hex';
import type { TileOwner } from '../../domain/territory';
import { type MemoryState, tileKey } from './memory-state';

export function listTilesDueTax(state: MemoryState, week: number, limit: number): { coord: Axial; owner: TileOwner }[] {
  return Object.values(state.tiles)
    .filter((t) => (t.level ?? 0) === 0 && t.owner && (t.owner.characterId || t.owner.clanId) && (t.taxWeek ?? 0) < week)
    .sort((a, b) => a.coord.q - b.coord.q || a.coord.r - b.coord.r)
    .slice(0, limit)
    .map((t) => ({ coord: { q: t.coord.q, r: t.coord.r }, owner: { characterId: t.owner!.characterId ?? null, clanId: t.owner!.clanId ?? null } }));
}

export function setTileTaxWeek(state: MemoryState, coord: Axial, week: number): void {
  const key = tileKey(coord, 0);
  const tile = state.tiles[key];
  if (tile?.owner) state.tiles[key] = { ...tile, taxWeek: week };
}

export function forgetHoldings(state: MemoryState, ids: ReadonlySet<string>): void {
  for (const [key, t] of Object.entries(state.tiles)) {
    if (!t.owner?.characterId || !ids.has(t.owner.characterId)) continue;
    const { owner: _owner, taxWeek: _week, ...rest } = t;
    state.tiles[key] = rest;
  }
  const { cities, candidates, votes } = state.cities;
  for (const city of Object.values(cities)) if (city.mayorId && ids.has(city.mayorId)) cities[city.id] = { ...city, mayorId: null };
  for (const key of Object.keys(candidates)) if (ids.has(key.split(':')[2]!)) delete candidates[key];
  for (const [key, candidateId] of Object.entries(votes)) if (ids.has(candidateId)) delete votes[key];
  for (const id of ids) delete state.magic[id];
  const orders = state.p2pMarket.orders;
  for (const [id, o] of Object.entries(orders)) if (ids.has(o.sellerId)) delete orders[id];
  for (const [level, d] of Object.entries(state.dungeons)) {
    if (!ids.has(d.characterId)) continue;
    delete state.dungeons[level];
    for (const key of Object.keys(state.tiles)) if (state.tiles[key]!.level === d.level) delete state.tiles[key];
  }
}
