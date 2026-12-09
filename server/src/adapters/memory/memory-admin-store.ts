/** AdminStore sobre o estado em memória (cópia de trabalho da transação). */
import type { AdminItem, AdminStore, AdminTile, AuditEntry, AuditRecord } from '../../application/admin-ports';
import { chainHash, firstBrokenLink, GENESIS_HASH } from '../../domain/audit-chain';
import type { Axial } from '../../domain/hex';
import { sameHex } from '../../domain/hex';
import { type ItemDefinition, type MemoryState, inventoryStacks, inventoryWeight, tileKey } from './memory-state';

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
    return i ? { id: itemId, name: i.name ?? itemId, type: i.type ?? 'RESOURCE', weightGrams: i.weightGrams, toolTag: i.toolTag ?? null } : null;
  }

  async upsertItem(item: AdminItem): Promise<'OK' | 'WEIGHT_OVERFLOW'> {
    const definition: ItemDefinition = { weightGrams: item.weightGrams, name: item.name, type: item.type, ...(item.toolTag ? { toolTag: item.toolTag } : {}) };
    const items = { ...this.state.items, [item.id]: definition };
    const holds = (characterId: string) => inventoryStacks(this.state.inventories[characterId] ?? {}).some((s) => s.itemId === item.id);
    const affected = Object.values(this.state.characters).filter((c) => holds(c.id));
    const weights = affected.map((c) => ({ c, weight: inventoryWeight(this.state.inventories[c.id] ?? {}, items) }));
    if (weights.some(({ c, weight }) => weight > c.inventoryWeightMax)) return 'WEIGHT_OVERFLOW';
    this.state.items = items;
    for (const { c, weight } of weights) c.inventoryWeightCurrent = weight;
    for (const r of Object.values(this.state.resources)) if (r.itemId === item.id) this.state.resources[r.id] = { ...r, itemWeightGrams: item.weightGrams };
    return 'OK';
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    const previousHash = this.state.audit.at(-1)?.hash ?? GENESIS_HASH;
    const copy = structuredClone(entry);
    this.state.audit.push({ ...copy, id: this.state.audit.length + 1, previousHash, hash: chainHash(previousHash, copy) });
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
