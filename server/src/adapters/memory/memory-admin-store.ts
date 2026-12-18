/** AdminStore sobre o estado em memória (cópia de trabalho da transação). */
import type { AdminItem, AdminStore, AdminTile, AuditEntry, AuditRecord, ContentGraph } from '../../application/admin-ports';
import { type ActionJob, pendingCraftGrams } from '../../domain/action-job';
import type { RecipeDefinition } from '../../domain/content';
import type { CreatureContent } from '../../domain/game-content';
import { firstBrokenLink } from '../../domain/audit-chain';
import { createMemoryQuestStore } from './memory-quests';
import { createMemoryModerationStore } from './memory-moderation';
import type { Axial } from '../../domain/hex';
import { sameHex } from '../../domain/hex';
import { type ItemDefinition, type MemoryState, appendAuditRecord, combatFields, inventoryStacks, inventoryWeight, resolveTile, tileKey } from './memory-state';

const isActive = (j: ActionJob) => j.status === 'PENDING' || j.status === 'RESOLVING';

/** Pior caso do que o job em andamento ainda entrega: criação (produto ou devolução) ou caçada (todo o loot). */
function pendingGrams(job: ActionJob | undefined, weightOf: (itemId: string) => number): number {
  if (job?.craft) return pendingCraftGrams(job.craft, weightOf);
  return (job?.hunt?.creature.loot ?? []).reduce((sum, l) => sum + weightOf(l.itemId) * l.quantity, 0);
}

export class MemoryAdminStore implements AdminStore {
  constructor(private readonly state: MemoryState) {}

  get quests() { return createMemoryQuestStore(this.state); }

  get moderation() { return createMemoryModerationStore(this.state); }

  async resourceIds(): Promise<string[]> {
    return Object.keys(this.state.resources);
  }

  async getTile(coord: Axial): Promise<AdminTile | null> {
    // o hexágono intocado do mundo planetário vem do atlas (spec 056 FR-004)
    const t = resolveTile(this.state, coord, 0);
    return t ? { coord: t.coord, terrain: t.terrain ?? 'UNKNOWN', object: t.object ?? null, resources: { ...t.resources } } : null;
  }

  async upsertTile(tile: AdminTile): Promise<void> {
    const key = tileKey(tile.coord);
    this.state.tiles[key] = { coord: tile.coord, terrain: tile.terrain, object: tile.object, resources: { ...tile.resources } };
    if (tile.regrowsAt === undefined || tile.regrowsAt === null) delete this.state.regrowing[key];
    else this.state.regrowing[key] = { at: tile.regrowsAt, coord: { q: tile.coord.q, r: tile.coord.r }, level: 0 };
  }

  async deleteTile(coord: Axial): Promise<void> {
    delete this.state.tiles[tileKey(coord)];
    delete this.state.regrowing[tileKey(coord)];
  }

  async countCharactersAt(coord: Axial): Promise<number> {
    return Object.values(this.state.characters).filter((c) => sameHex(c.position, coord)).length;
  }

  async getItem(itemId: string): Promise<AdminItem | null> {
    const i = this.state.items[itemId];
    return i ? { id: itemId, name: i.name ?? itemId, type: i.type ?? 'RESOURCE', weightGrams: i.weightGrams, toolTag: i.toolTag ?? null, toolSpeed: i.toolSpeed ?? null, ...combatFields(i) } : null;
  }

  async upsertItem(item: AdminItem): Promise<'OK' | 'WEIGHT_OVERFLOW'> {
    const definition: ItemDefinition = {
      weightGrams: item.weightGrams,
      name: item.name,
      type: item.type,
      ...(item.toolTag ? { toolTag: item.toolTag } : {}),
      ...(item.toolSpeed !== null ? { toolSpeed: item.toolSpeed } : {}),
      ...combatFields(item),
    };
    const items = { ...this.state.items, [item.id]: definition };
    const holds = (characterId: string) => inventoryStacks(this.state.inventories[characterId] ?? {}).some((s) => s.itemId === item.id);
    const affected = Object.values(this.state.characters).filter((c) => holds(c.id) || this.active(c.id));
    const weights = affected.map((c) => ({ c, weight: inventoryWeight(this.state.inventories[c.id] ?? {}, items) }));
    const pending = (characterId: string) => pendingGrams(this.active(characterId), (id) => items[id]?.weightGrams ?? 0);
    if (weights.some(({ c, weight }) => weight + pending(c.id) > c.inventoryWeightMax)) return 'WEIGHT_OVERFLOW';
    this.state.items = items;
    for (const { c, weight } of weights) c.inventoryWeightCurrent = weight;
    for (const r of Object.values(this.state.resources)) if (r.itemId === item.id) this.state.resources[r.id] = { ...r, itemWeightGrams: item.weightGrams };
    return 'OK';
  }

  /** Criação ou caçada em andamento: as que entregam itens no fim. */
  private active(characterId: string): ActionJob | undefined {
    return Object.values(this.state.jobs).find((j) => j.characterId === characterId && (j.craft || j.hunt) && isActive(j));
  }

  async getCreature(creatureId: string): Promise<CreatureContent | null> {
    const c = this.state.creatures[creatureId];
    return c ? structuredClone(c) : null;
  }

  async upsertCreature(creature: CreatureContent): Promise<void> {
    this.state.creatures[creature.id] = structuredClone(creature);
  }

  async countActiveHunts(creatureId: string): Promise<number> {
    return Object.values(this.state.jobs).filter((j) => j.hunt?.creature.id === creatureId && isActive(j)).length;
  }

  async getRecipe(recipeId: string): Promise<RecipeDefinition | null> {
    return this.state.recipes[recipeId] ?? null;
  }

  async upsertRecipe(recipe: RecipeDefinition): Promise<void> {
    this.state.recipes[recipe.id] = structuredClone(recipe);
  }

  async contentGraph(): Promise<ContentGraph> {
    const s = this.state;
    const resources = Object.values(s.resources);
    const recipes = Object.values(s.recipes).sort((a, b) => a.id.localeCompare(b.id));
    // A memória não tem tabela de skills: valem as que o conteúdo e os personagens usam.
    const used = [...resources.map((r) => r.requiredSkillId), ...recipes.map((r) => r.skillId), ...Object.values(s.characters).flatMap((c) => c.skills.map((k) => k.skillId))];
    const items = Object.entries(s.items).map(([id, i]) => ({ id, toolTag: i.toolTag ?? null, ...combatFields(i) }));
    const creatures = Object.values(s.creatures).sort((a, b) => a.id.localeCompare(b.id));
    return { skillIds: [...new Set([...(s.skills ?? []), ...used])].sort(), items, resources, recipes, creatures };
  }

  async countActiveCrafts(recipeId: string): Promise<number> {
    return Object.values(this.state.jobs).filter((j) => j.craft?.recipe.id === recipeId && isActive(j)).length;
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    appendAuditRecord(this.state, entry);
  }

  async verifyAuditChain(): Promise<number | null> {
    const records = this.state.audit.map(({ id: _id, previousHash, hash, ...entry }) => ({ entry, previousHash, hash }));
    const broken = firstBrokenLink(records);
    return broken === null ? null : this.state.audit[broken]!.id;
  }

  async listAudit(limit: number): Promise<AuditRecord[]> {
    return limit > 0 ? this.state.audit.slice(-limit).reverse().map(({ previousHash: _p, ...r }) => r) : [];
  }
}
