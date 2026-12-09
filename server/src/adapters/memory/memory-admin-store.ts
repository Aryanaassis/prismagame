/** AdminStore sobre o estado em memória (cópia de trabalho da transação). */
import type { AdminItem, AdminStore, AdminTile, AuditEntry, AuditRecord, ContentGraph } from '../../application/admin-ports';
import { type ActionJob, pendingCraftGrams } from '../../domain/action-job';
import type { RecipeDefinition } from '../../domain/content';
import { firstBrokenLink } from '../../domain/audit-chain';
import type { Axial } from '../../domain/hex';
import { sameHex } from '../../domain/hex';
import { type ItemDefinition, type MemoryState, appendAuditRecord, combatFields, inventoryStacks, inventoryWeight, tileKey } from './memory-state';

export class MemoryAdminStore implements AdminStore {
  constructor(private readonly state: MemoryState) {}

  async resourceIds(): Promise<string[]> {
    return Object.keys(this.state.resources);
  }

  async getTile(coord: Axial): Promise<AdminTile | null> {
    const t = this.state.tiles[tileKey(coord)];
    return t ? { coord: t.coord, terrain: t.terrain ?? 'UNKNOWN', resources: { ...t.resources } } : null;
  }

  async upsertTile(tile: AdminTile): Promise<void> {
    this.state.tiles[tileKey(tile.coord)] = { coord: tile.coord, terrain: tile.terrain, resources: { ...tile.resources } };
  }

  async deleteTile(coord: Axial): Promise<void> {
    delete this.state.tiles[tileKey(coord)];
  }

  async countCharactersAt(coord: Axial): Promise<number> {
    return Object.values(this.state.characters).filter((c) => sameHex(c.position, coord)).length;
  }

  async getItem(itemId: string): Promise<AdminItem | null> {
    const i = this.state.items[itemId];
    return i ? { id: itemId, name: i.name ?? itemId, type: i.type ?? 'RESOURCE', weightGrams: i.weightGrams, toolTag: i.toolTag ?? null, toolSpeed: i.toolSpeed ?? null } : null;
  }

  async upsertItem(item: AdminItem): Promise<'OK' | 'WEIGHT_OVERFLOW'> {
    const definition: ItemDefinition = {
      weightGrams: item.weightGrams,
      name: item.name,
      type: item.type,
      ...(item.toolTag ? { toolTag: item.toolTag } : {}),
      ...(item.toolSpeed !== null ? { toolSpeed: item.toolSpeed } : {}),
      ...combatFields(this.state.items[item.id]),
    };
    const items = { ...this.state.items, [item.id]: definition };
    const holds = (characterId: string) => inventoryStacks(this.state.inventories[characterId] ?? {}).some((s) => s.itemId === item.id);
    const affected = Object.values(this.state.characters).filter((c) => holds(c.id) || this.crafting(c.id));
    const weights = affected.map((c) => ({ c, weight: inventoryWeight(this.state.inventories[c.id] ?? {}, items) }));
    const pending = (characterId: string) => {
      const craft = this.crafting(characterId)?.craft;
      return craft ? pendingCraftGrams(craft, (id) => items[id]?.weightGrams ?? 0) : 0;
    };
    if (weights.some(({ c, weight }) => weight + pending(c.id) > c.inventoryWeightMax)) return 'WEIGHT_OVERFLOW';
    this.state.items = items;
    for (const { c, weight } of weights) c.inventoryWeightCurrent = weight;
    for (const r of Object.values(this.state.resources)) if (r.itemId === item.id) this.state.resources[r.id] = { ...r, itemWeightGrams: item.weightGrams };
    return 'OK';
  }

  private crafting(characterId: string): ActionJob | undefined {
    return Object.values(this.state.jobs).find((j) => j.characterId === characterId && j.craft && (j.status === 'PENDING' || j.status === 'RESOLVING'));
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
    const items = Object.entries(s.items).map(([id, i]) => ({ id, toolTag: i.toolTag ?? null }));
    return { skillIds: [...new Set([...(s.skills ?? []), ...used])].sort(), items, resources, recipes };
  }

  async countActiveCrafts(recipeId: string): Promise<number> {
    return Object.values(this.state.jobs).filter((j) => j.craft?.recipe.id === recipeId && (j.status === 'PENDING' || j.status === 'RESOLVING')).length;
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
