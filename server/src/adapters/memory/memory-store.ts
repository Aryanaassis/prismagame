import { type ActionJob, canTransition, isClaimable } from '../../domain/action-job';
import type { RecipeDefinition, ResourceDefinition } from '../../domain/content';
import type { ArmorInstance, WeaponInstance } from '../../domain/combat';
import type { InventoryStack } from '../../domain/craft';
import type { CreatureContent } from '../../domain/game-content';
import { depleteObject, type TileState } from '../../domain/gather';
import { characterNameKey, characterNameSkeleton } from '../../domain/identity';
import type { Axial } from '../../domain/hex';
import type { AuditEntry } from '../../application/admin-ports';
import type { CharacterRecord, GameEvent, GameStore, GatherApplication, InsertCharacterOutcome, InventoryChange, NewCharacter, OutboxEvent } from '../../application/ports';
import type { CharacterSkill } from '../../domain/skills';
import { type ToolInstance, stackKey } from '../../domain/quality';
import { type MemoryState, appendAuditRecord, inventoryStacks, inventoryWeight, tileKey } from './memory-state';

/** GameStore sobre uma cópia de trabalho do estado; a MemoryUnitOfWork decide commit ou rollback. */
export class MemoryGameStore implements GameStore {
  constructor(
    private readonly state: MemoryState,
    private readonly beforeCall: (method: keyof GameStore) => void,
  ) {}

  async insertCharacter(c: NewCharacter, maxPerPlayer: number): Promise<InsertCharacterOutcome> {
    this.beforeCall('insertCharacter');
    if (this.state.closedPlayers[c.playerId]) return 'ACCOUNT_CLOSED';
    const owned = Object.values(this.state.characters).filter((row) => row.playerId === c.playerId).length;
    if (owned >= maxPerPlayer) return 'CHARACTER_LIMIT';
    const taken = (row: { name: string }) => characterNameKey(row.name) === c.nameKey || characterNameSkeleton(row.name) === c.nameSkeleton;
    if (Object.values(this.state.characters).some(taken)) return 'NAME_TAKEN';
    this.state.inventories[c.id] = { ...c.startingItems };
    this.state.characters[c.id] = {
      id: c.id,
      playerId: c.playerId,
      name: c.name,
      position: c.position,
      isOnline: c.isOnline,
      busyJobId: null,
      skills: [...c.skills],
      inventoryWeightCurrent: inventoryWeight(c.startingItems, this.state.items),
      inventoryWeightMax: c.inventoryWeightMax,
      // nasce cheia: a hora da gravação não muda a vida enquanto ela está no máximo
      health: { current: c.healthMax, max: c.healthMax, updatedAt: 0 },
    };
    return 'OK';
  }

  async setSkillLock(characterId: string, skillId: string, isLocked: boolean): Promise<void> {
    this.beforeCall('setSkillLock');
    const row = this.requireCharacter(characterId);
    row.skills = row.skills.map((s) => (s.skillId === skillId ? { ...s, isLocked } : s));
  }

  async setPlayerOnline(playerId: string, isOnline: boolean): Promise<void> {
    this.beforeCall('setPlayerOnline');
    for (const row of Object.values(this.state.characters)) if (row.playerId === playerId) row.isOnline = isOnline;
  }

  async deleteCharactersOf(playerId: string): Promise<number> {
    this.beforeCall('deleteCharactersOf');
    this.state.closedPlayers[playerId] = true;
    const ids = Object.values(this.state.characters).filter((c) => c.playerId === playerId).map((c) => c.id);
    for (const id of ids) {
      delete this.state.characters[id];
      delete this.state.inventories[id];
    }
    for (const [jobId, job] of Object.entries(this.state.jobs)) if (ids.includes(job.characterId)) delete this.state.jobs[jobId];
    this.state.events = this.state.events.filter((e) => !ids.includes(e.characterId));
    return ids.length;
  }

  async moveCharacter(characterId: string, to: Axial): Promise<void> {
    this.beforeCall('moveCharacter');
    this.requireCharacter(characterId).position = to;
  }

  async markAllOffline(): Promise<void> {
    this.beforeCall('markAllOffline');
    for (const row of Object.values(this.state.characters)) row.isOnline = false;
  }

  async lockCharacter(characterId: string): Promise<CharacterRecord | null> {
    this.beforeCall('lockCharacter');
    const row = this.state.characters[characterId];
    if (!row) return null;
    const { name: _name, ...record } = row;
    return { ...record, tools: this.toolsOf(characterId) };
  }

  async lockTile(coord: Axial): Promise<TileState | null> {
    this.beforeCall('lockTile');
    const tile = this.state.tiles[tileKey(coord)];
    return tile ? { ...tile, object: tile.object ?? null } : null;
  }

  async getResource(resourceId: string): Promise<ResourceDefinition | null> {
    this.beforeCall('getResource');
    return this.state.resources[resourceId] ?? null;
  }

  async insertJob(job: ActionJob): Promise<void> {
    this.beforeCall('insertJob');
    if (this.state.jobs[job.id]) throw new Error(`job duplicado: ${job.id}`);
    this.state.jobs[job.id] = job;
  }

  async setCharacterBusy(characterId: string, jobId: string | null): Promise<void> {
    this.beforeCall('setCharacterBusy');
    this.requireCharacter(characterId).busyJobId = jobId;
  }

  async setHealth(characterId: string, current: number, updatedAt: number): Promise<void> {
    this.beforeCall('setHealth');
    const row = this.requireCharacter(characterId);
    row.health = { ...row.health, current, updatedAt };
  }

  async claimDueJob(jobId: string, now: number): Promise<ActionJob | null> {
    this.beforeCall('claimDueJob');
    const job = this.state.jobs[jobId];
    if (!job || !isClaimable(job, now)) return null;
    const claimed: ActionJob = { ...job, status: 'RESOLVING' };
    this.state.jobs[jobId] = claimed;
    return claimed;
  }

  async finishJob(jobId: string, status: 'DONE' | 'CANCELLED'): Promise<void> {
    this.beforeCall('finishJob');
    const job = this.state.jobs[jobId];
    if (!job) throw new Error(`job inexistente: ${jobId}`);
    if (!canTransition(job.status, status)) throw new Error(`transição inválida: ${job.status} -> ${status}`);
    this.state.jobs[jobId] = { ...job, status };
  }

  async applyGather(application: GatherApplication): Promise<void> {
    this.beforeCall('applyGather');
    const { characterId, resource, quantity } = application;
    const tile = this.state.tiles[tileKey(application.tile)];
    if (!tile) throw new Error(`tile inexistente: ${tileKey(application.tile)}`);
    const remaining = (tile.resources[resource.id] ?? 0) - quantity;
    if (remaining < 0) throw new Error('recurso do tile ficaria negativo');
    this.state.tiles[tileKey(application.tile)] = depleteObject({ ...tile, resources: { ...tile.resources, [resource.id]: remaining } });
    const inventory = this.state.inventories[characterId] ?? {};
    if (quantity > 0) inventory[resource.itemId] = (inventory[resource.itemId] ?? 0) + quantity;
    this.state.inventories[characterId] = inventory;
    const character = this.requireCharacter(characterId);
    character.inventoryWeightCurrent += application.weightAddedGrams;
    character.skills = [...application.skills];
  }

  async getRecipe(recipeId: string): Promise<RecipeDefinition | null> {
    this.beforeCall('getRecipe');
    return this.state.recipes[recipeId] ?? null;
  }

  async getCreature(creatureId: string): Promise<CreatureContent | null> {
    this.beforeCall('getCreature');
    return this.state.creatures[creatureId] ?? null;
  }

  async listCreatures(): Promise<CreatureContent[]> {
    this.beforeCall('listCreatures');
    return Object.values(this.state.creatures).sort((a, b) => a.id.localeCompare(b.id));
  }

  async gearOf(characterId: string): Promise<{ weapons: WeaponInstance[]; armors: ArmorInstance[] }> {
    this.beforeCall('gearOf');
    const stacks = inventoryStacks(this.state.inventories[characterId] ?? {});
    const item = (id: string) => this.state.items[id];
    return {
      weapons: stacks.flatMap(({ itemId, quality }) => {
        const i = item(itemId);
        return i?.weaponDamage !== undefined && i.weaponAttribute !== undefined ? [{ damage: i.weaponDamage, attribute: i.weaponAttribute, quality }] : [];
      }),
      armors: stacks.flatMap(({ itemId, quality }) => {
        const armor = item(itemId)?.armorValue;
        return armor !== undefined ? [{ armor, quality }] : [];
      }),
    };
  }

  async inventoryOf(characterId: string): Promise<InventoryStack[]> {
    this.beforeCall('inventoryOf');
    return inventoryStacks(this.state.inventories[characterId] ?? {});
  }

  async itemWeights(itemIds: readonly string[]): Promise<Record<string, number>> {
    this.beforeCall('itemWeights');
    const weights: Record<string, number> = {};
    for (const id of itemIds) {
      const item = this.state.items[id];
      if (item) weights[id] = item.weightGrams;
    }
    return weights;
  }

  async changeInventory(characterId: string, change: InventoryChange): Promise<void> {
    this.beforeCall('changeInventory');
    const character = this.requireCharacter(characterId);
    const inventory = { ...(this.state.inventories[characterId] ?? {}) };
    const shift = (stack: InventoryStack, sign: 1 | -1) => {
      const key = stackKey(stack.itemId, stack.quality);
      const quantity = (inventory[key] ?? 0) + sign * stack.quantity;
      if (quantity < 0) throw new Error(`inventário insuficiente: ${key}`);
      if (quantity === 0) delete inventory[key];
      else inventory[key] = quantity;
    };
    for (const stack of change.remove) shift(stack, -1);
    for (const stack of change.add) shift(stack, 1);
    this.state.inventories[characterId] = inventory;
    character.inventoryWeightCurrent = inventoryWeight(inventory, this.state.items);
  }

  async saveSkills(characterId: string, skills: readonly CharacterSkill[]): Promise<void> {
    this.beforeCall('saveSkills');
    const character = this.requireCharacter(characterId);
    const updated = [...character.skills];
    for (const skill of skills) {
      const at = updated.findIndex((s) => s.skillId === skill.skillId);
      if (at === -1) updated.push({ ...skill });
      else updated[at] = { ...skill };
    }
    character.skills = updated;
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    this.beforeCall('appendAudit');
    appendAuditRecord(this.state, entry);
  }

  async appendEvent(event: GameEvent): Promise<void> {
    this.beforeCall('appendEvent');
    this.state.events.push({ ...event, eventId: this.state.events.length + 1, publishedAt: null });
  }

  async findOverdueJobIds(now: number, limit: number): Promise<string[]> {
    this.beforeCall('findOverdueJobIds');
    return Object.values(this.state.jobs)
      .filter((job) => isClaimable(job, now))
      .sort((a, b) => a.completesAt - b.completesAt)
      .slice(0, limit)
      .map((job) => job.id);
  }

  async fetchUnpublishedEvents(limit: number): Promise<OutboxEvent[]> {
    this.beforeCall('fetchUnpublishedEvents');
    return this.state.events
      .filter((e) => e.publishedAt === null)
      .slice(0, limit)
      .map(({ publishedAt: _published, ...event }) => ({ ...event, playerId: this.requireCharacter(event.characterId).playerId }));
  }

  async markEventsPublished(eventIds: readonly number[], now: number): Promise<void> {
    this.beforeCall('markEventsPublished');
    for (const e of this.state.events) if (eventIds.includes(e.eventId)) e.publishedAt = now;
  }

  private requireCharacter(characterId: string) {
    const row = this.state.characters[characterId];
    if (!row) throw new Error(`personagem inexistente: ${characterId}`);
    return row;
  }

  private toolsOf(characterId: string): ToolInstance[] {
    return inventoryStacks(this.state.inventories[characterId] ?? {}).flatMap(({ itemId, quality }) => {
      const item = this.state.items[itemId];
      if (typeof item?.toolTag !== 'string') return [];
      return [item.toolSpeed === undefined ? { tag: item.toolTag, quality } : { tag: item.toolTag, quality, speed: item.toolSpeed }];
    });
  }
}
