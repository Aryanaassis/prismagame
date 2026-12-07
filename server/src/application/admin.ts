/**
 * Casos de uso dos editores (FR-013): só o papel admin; toda edição bem-sucedida grava, na MESMA
 * transação, um registro de auditoria com o estado anterior e o novo (não-repúdio).
 */
import type { Axial } from '../domain/hex';
import { type ItemEdit, type TileEdit, validateItemEdit, validateTileEdit } from '../domain/admin-edits';
import type { AdminUnitOfWork, AuditRecord } from './admin-ports';
import type { PlayerRole } from './identity-ports';
import type { Clock } from './ports';

export interface AdminDeps {
  readonly admin: AdminUnitOfWork;
  readonly clock: Clock;
}

export interface Actor {
  readonly playerId: string;
  readonly role: PlayerRole;
}

type Forbidden = { ok: false; reason: 'FORBIDDEN' };
type Invalid = { ok: false; reason: 'INVALID_EDIT'; details: string[] };
const FORBIDDEN: Forbidden = { ok: false, reason: 'FORBIDDEN' };
const key = (c: Axial) => `${c.q},${c.r}`;

export async function editTile(deps: AdminDeps, actor: Actor, coord: Axial, edit: TileEdit): Promise<{ ok: true } | Forbidden | Invalid> {
  if (actor.role !== 'admin') return FORBIDDEN;
  return deps.admin.runAdmin(async (store) => {
    const details = validateTileEdit(edit, new Set(await store.resourceIds()));
    if (details.length > 0) return { ok: false, reason: 'INVALID_EDIT', details } as const;
    const before = await store.getTile(coord);
    const after = { coord, terrain: edit.terrain, resources: edit.resources };
    await store.upsertTile(after);
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'TILE_UPSERT', target: key(coord), before, after, occurredAt: deps.clock.now() });
    return { ok: true } as const;
  });
}

export async function removeTile(
  deps: AdminDeps,
  actor: Actor,
  coord: Axial,
): Promise<{ ok: true } | Forbidden | { ok: false; reason: 'TILE_NOT_FOUND' | 'TILE_OCCUPIED' }> {
  if (actor.role !== 'admin') return FORBIDDEN;
  return deps.admin.runAdmin(async (store) => {
    const before = await store.getTile(coord);
    if (!before) return { ok: false, reason: 'TILE_NOT_FOUND' } as const;
    if ((await store.countCharactersAt(coord)) > 0) return { ok: false, reason: 'TILE_OCCUPIED' } as const;
    await store.deleteTile(coord);
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'TILE_DELETE', target: key(coord), before, after: null, occurredAt: deps.clock.now() });
    return { ok: true } as const;
  });
}

export async function editItem(
  deps: AdminDeps,
  actor: Actor,
  itemId: string,
  edit: ItemEdit,
): Promise<{ ok: true } | Forbidden | Invalid | { ok: false; reason: 'WEIGHT_OVERFLOW' }> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const details = validateItemEdit(edit);
  if (details.length > 0) return { ok: false, reason: 'INVALID_EDIT', details };
  return deps.admin.runAdmin(async (store) => {
    const before = await store.getItem(itemId);
    const after = { id: itemId, name: edit.name.trim(), type: edit.type, weightGrams: edit.weightGrams, toolTag: edit.toolTag ?? null };
    if ((await store.upsertItem(after)) === 'WEIGHT_OVERFLOW') return { ok: false, reason: 'WEIGHT_OVERFLOW' } as const;
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'ITEM_UPSERT', target: itemId, before, after, occurredAt: deps.clock.now() });
    return { ok: true } as const;
  });
}

/** Verificação de integridade da trilha (cadeia SHA-256) sob demanda. */
export async function verifyAudit(deps: AdminDeps, actor: Actor): Promise<{ ok: true; intact: boolean; firstBrokenId: number | null } | Forbidden> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const firstBrokenId = await deps.admin.runAdmin((store) => store.verifyAuditChain());
  return { ok: true, intact: firstBrokenId === null, firstBrokenId };
}

export async function readAudit(deps: AdminDeps, actor: Actor, limit: number): Promise<{ ok: true; entries: AuditRecord[] } | Forbidden> {
  if (actor.role !== 'admin') return FORBIDDEN;
  return { ok: true, entries: await deps.admin.runAdmin((store) => store.listAudit(Math.min(Math.max(limit, 0), 500))) };
}
