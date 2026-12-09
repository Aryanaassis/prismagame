/**
 * Casos de uso dos editores (FR-013): só o papel admin; toda edição bem-sucedida grava, na MESMA
 * transação, um registro de auditoria com o estado anterior e o novo (não-repúdio).
 */
import type { RecipeDefinition } from '../domain/content';
import { type ReachGraph, recipeErrors, unreachableRecipes } from '../domain/game-content';
import type { Axial } from '../domain/hex';
import { type ItemEdit, type TileEdit, validateItemEdit, validateTileEdit } from '../domain/admin-edits';
import type { AdminUnitOfWork, AuditRecord, ContentGraph } from './admin-ports';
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
    const after = { id: itemId, name: edit.name.trim(), type: edit.type, weightGrams: edit.weightGrams, toolTag: edit.toolTag ?? null, toolSpeed: edit.toolSpeed ?? null };
    if ((await store.upsertItem(after)) === 'WEIGHT_OVERFLOW') return { ok: false, reason: 'WEIGHT_OVERFLOW' } as const;
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'ITEM_UPSERT', target: itemId, before, after, occurredAt: deps.clock.now() });
    return { ok: true } as const;
  });
}

/** Receita como o editor a envia: o id vem da rota. */
export type RecipeEdit = Omit<RecipeDefinition, 'id'>;
/** De onde parte a alcançabilidade: o personagem novo do conteúdo. */
export type ReachStart = ReachGraph['characterTemplate'];

/**
 * Editor de Receitas (spec 005 FR-015). Valida como o carregador (FR-001) e recusa a edição que deixa alguma receita
 * inalcançável a partir do personagem novo (FR-016). Mundo vivo: criações em andamento terminam com a receita do início;
 * a resposta diz quantas são, para o editor avisar.
 */
export async function editRecipe(
  deps: AdminDeps,
  actor: Actor,
  start: ReachStart,
  recipeId: string,
  edit: RecipeEdit,
): Promise<{ ok: true; activeCrafts: number } | Forbidden | Invalid> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const after: RecipeDefinition = { ...edit, id: recipeId, name: edit.name.trim() };
  return deps.admin.runAdmin(async (store) => {
    const graph = await store.contentGraph();
    const details = recipeEditErrors(graph, start, after);
    if (details.length > 0) return { ok: false, reason: 'INVALID_EDIT', details } as const;
    const before = await store.getRecipe(recipeId);
    await store.upsertRecipe(after);
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'RECIPE_UPSERT', target: recipeId, before, after, occurredAt: deps.clock.now() });
    return { ok: true, activeCrafts: await store.countActiveCrafts(recipeId) } as const;
  });
}

function recipeEditErrors(graph: ContentGraph, start: ReachStart, recipe: RecipeDefinition): string[] {
  const tags = new Set(graph.items.flatMap((i) => (i.toolTag ? [i.toolTag] : [])));
  const errors = recipeErrors(recipe, new Set(graph.skillIds), new Set(graph.items.map((i) => i.id)), tags);
  if (errors.length > 0) return errors;
  const reach = (recipes: readonly RecipeDefinition[]) => new Set(unreachableRecipes({ ...graph, characterTemplate: start, recipes }));
  const was = reach(graph.recipes);
  const now = reach([...graph.recipes.filter((r) => r.id !== recipe.id), recipe]);
  return [...now].filter((id) => !was.has(id)).map((id) => `receita ${id}: inalcançável a partir do personagem novo`);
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
