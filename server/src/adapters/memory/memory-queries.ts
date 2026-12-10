/** GameQueries sobre o estado em memória (lê o estado confirmado; nunca a cópia de uma transação). */
import type { Catalog, CharacterSummary, CharacterView, GameQueries, TileView } from '../../application/ports';
import { type Axial, hexesInRadius } from '../../domain/hex';
import { walkView } from '../../domain/movement';
import type { Level } from '../../domain/walk';
import { type MemoryState, inventoryStacks, tileKey } from './memory-state';

/** Total por item (somando as qualidades) e as pilhas por qualidade (spec 005 FR-007). */
function inventoryViews(inventory: Readonly<Record<string, number>>): Pick<CharacterView, 'inventory' | 'stacks'> {
  const stacks = inventoryStacks(inventory);
  const totals: Record<string, number> = {};
  for (const s of stacks) totals[s.itemId] = (totals[s.itemId] ?? 0) + s.quantity;
  return { inventory: totals, stacks };
}

export class MemoryGameQueries implements GameQueries {
  constructor(private readonly read: () => MemoryState) {}

  async catalog(): Promise<Catalog> {
    const state = this.read();
    const byId = <T extends { id: string }>(a: T, b: T) => a.id.localeCompare(b.id);
    return {
      items: Object.entries(state.items)
        .map(([id, i]) => ({
          id,
          name: i.name ?? id,
          type: i.type ?? (i.toolTag ? 'TOOL' : 'RESOURCE'),
          weightGrams: i.weightGrams,
          toolTag: i.toolTag ?? null,
          toolSpeed: i.toolSpeed ?? null,
          weaponDamage: i.weaponDamage ?? null,
          weaponAttribute: i.weaponAttribute ?? null,
          armorValue: i.armorValue ?? null,
        }))
        .sort(byId),
      resources: Object.values(state.resources)
        .map((r) => ({ id: r.id, itemId: r.itemId, requiredSkillId: r.requiredSkillId, requiredToolTag: r.requiredToolTag }))
        .sort(byId),
      recipes: Object.values(state.recipes).sort(byId),
      creatures: Object.values(state.creatures).sort(byId),
    };
  }

  async listCharacters(playerId: string): Promise<CharacterSummary[]> {
    return Object.values(this.read().characters)
      .filter((c) => c.playerId === playerId)
      .map((c) => ({ id: c.id, name: c.name, position: c.position, level: c.level }));
  }

  async getCharacter(characterId: string): Promise<CharacterView | null> {
    const state = this.read();
    const c = state.characters[characterId];
    if (!c) return null;
    const job = c.busyJobId ? state.jobs[c.busyJobId] : undefined;
    return {
      id: c.id,
      name: c.name,
      playerId: c.playerId,
      position: c.position,
      level: c.level,
      isOnline: c.isOnline,
      skills: c.skills,
      ...inventoryViews(state.inventories[c.id] ?? {}),
      inventoryWeightCurrent: c.inventoryWeightCurrent,
      inventoryWeightMax: c.inventoryWeightMax,
      health: c.health,
      activeJob: job ? { jobId: job.id, type: job.type, resourceId: job.resourceId, recipeId: job.craft?.recipe.id ?? null, creatureId: job.hunt?.creature.id ?? null, ...(job.build ? { structureId: job.build.structure.id } : {}), target: job.target, startedAt: job.createdAt, completesAt: job.completesAt, ...walkView(job) } : null,
    };
  }

  async tilesInRadius(center: Axial, radius: number, level: Level = 0): Promise<TileView[]> {
    // Visita só os hexes do raio (O(raio²)), já na ordem (q, r), em vez de varrer o mundo inteiro.
    const { tiles, regrowing } = this.read();
    return hexesInRadius(center, radius)
      .map((coord) => [tileKey(coord, level), tiles[tileKey(coord, level)]] as const)
      .filter((entry): entry is readonly [string, NonNullable<(typeof entry)[1]>] => entry[1] !== undefined)
      .map(([key, t]) => {
        const at = regrowing[key]?.at;
        return { coord: t.coord, terrain: t.terrain ?? 'UNKNOWN', object: t.object ?? null, resources: { ...t.resources }, ...(at === undefined ? {} : { regrowsAt: at }) };
      });
  }
}
