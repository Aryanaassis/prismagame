/**
 * Casos de uso dos editores (FR-013): só o papel admin; toda edição bem-sucedida grava, na MESMA
 * transação, um registro de auditoria com o estado anterior e o novo (não-repúdio).
 */
import { type ObjectBook, placed } from '../domain/object-life';
import type { RecipeDefinition } from '../domain/content';
import { type CreatureContent, creatureErrors, type ReachGraph, recipeErrors } from '../domain/game-content';
import type { Axial } from '../domain/hex';
import { isAttribute, type ItemEdit, type TileEdit, validateItemEdit, validateTileEdit } from '../domain/admin-edits';
import { type AdminContent, newlyUnreachable, replaceById } from './admin-reach';
import type { AdminItem, AdminUnitOfWork, AuditRecord, ContentGraph } from './admin-ports';
import type { PlayerRole } from './identity-ports';
import type { Clock } from './ports';

export type { AdminContent } from './admin-reach';

export interface AdminDeps {
  readonly admin: AdminUnitOfWork;
  readonly clock: Clock;
  /** Sem ele, os editores não checam a alcançabilidade com caçada e o de criaturas não conhece biomas. */
  readonly content?: AdminContent;
  /** Ciclo de vida dos objetos: a edição de hexágono recalcula a hora de rebrota (spec 010 FR-007). */
  readonly objects?: ObjectBook;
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
    const object = edit.object ?? null;
    const { regrowsAt } = placed(object, deps.objects ?? new Map(), deps.clock.now());
    const after = { coord, terrain: edit.terrain, object, resources: edit.resources, ...(regrowsAt === null ? {} : { regrowsAt }) };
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
  const after = itemOf(itemId, edit);
  return deps.admin.runAdmin(async (store) => {
    const unreachable = deps.content ? await itemReach(await store.contentGraph(), deps.content, after) : [];
    if (unreachable.length > 0) return { ok: false, reason: 'INVALID_EDIT', details: unreachable } as const;
    const before = await store.getItem(itemId);
    if ((await store.upsertItem(after)) === 'WEIGHT_OVERFLOW') return { ok: false, reason: 'WEIGHT_OVERFLOW' } as const;
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'ITEM_UPSERT', target: itemId, before, after, occurredAt: deps.clock.now() });
    return { ok: true } as const;
  });
}

function itemOf(id: string, edit: ItemEdit): AdminItem {
  return {
    id,
    name: edit.name.trim(),
    type: edit.type,
    weightGrams: edit.weightGrams,
    toolTag: edit.toolTag ?? null,
    toolSpeed: edit.toolSpeed ?? null,
    ...(edit.weaponDamage !== undefined && isAttribute(edit.weaponAttribute) ? { weaponDamage: edit.weaponDamage, weaponAttribute: edit.weaponAttribute } : {}),
    ...(edit.armorValue !== undefined ? { armorValue: edit.armorValue } : {}),
  };
}

/** Arma mais fraca, ferramenta trocada: a edição do item também pode deixar algo inalcançável (spec 006 FR-010). */
async function itemReach(graph: ContentGraph, content: AdminContent, item: AdminItem): Promise<string[]> {
  const { id, toolTag, weaponDamage, weaponAttribute, armorValue } = item;
  const reachItem = { id, toolTag, ...(weaponDamage !== undefined ? { weaponDamage, weaponAttribute } : {}), ...(armorValue !== undefined ? { armorValue } : {}) };
  return newlyUnreachable(graph, content.template, content.combat, { items: replaceById(graph.items, reachItem) });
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
    const details = recipeEditErrors(graph, start, after, deps.content?.combat);
    if (details.length > 0) return { ok: false, reason: 'INVALID_EDIT', details } as const;
    const before = await store.getRecipe(recipeId);
    await store.upsertRecipe(after);
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'RECIPE_UPSERT', target: recipeId, before, after, occurredAt: deps.clock.now() });
    return { ok: true, activeCrafts: await store.countActiveCrafts(recipeId) } as const;
  });
}

function recipeEditErrors(graph: ContentGraph, start: ReachStart, recipe: RecipeDefinition, combat: AdminContent['combat'] | undefined): string[] {
  const tags = new Set(graph.items.flatMap((i) => (i.toolTag ? [i.toolTag] : [])));
  const errors = recipeErrors(recipe, new Set(graph.skillIds), new Set(graph.items.map((i) => i.id)), tags);
  if (errors.length > 0) return errors;
  // material de caça conta como fonte quando há o bloco de combate (spec 006 FR-010)
  return newlyUnreachable(graph, start, combat, { recipes: [...graph.recipes.filter((r) => r.id !== recipe.id), recipe] });
}

/** Criatura como o editor a envia: o id vem da rota. */
export type CreatureEdit = Omit<CreatureContent, 'id'>;

/**
 * Editor de Criaturas (spec 006 FR-014). Valida como o carregador (FR-001) e recusa a edição que deixa criatura ou
 * receita inalcançável (FR-010). Mundo vivo: caçadas em andamento terminam com a criatura do início; a resposta diz
 * quantas são, para o editor avisar.
 */
export async function editCreature(
  deps: AdminDeps,
  actor: Actor,
  creatureId: string,
  edit: CreatureEdit,
): Promise<{ ok: true; activeHunts: number } | Forbidden | Invalid> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const after: CreatureContent = { ...edit, id: creatureId, name: edit.name.trim() };
  return deps.admin.runAdmin(async (store) => {
    const graph = await store.contentGraph();
    const details = creatureEditErrors(graph, deps.content, after);
    if (details.length > 0) return { ok: false, reason: 'INVALID_EDIT', details } as const;
    const before = await store.getCreature(creatureId);
    await store.upsertCreature(after);
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'CREATURE_UPSERT', target: creatureId, before, after, occurredAt: deps.clock.now() });
    return { ok: true, activeHunts: await store.countActiveHunts(creatureId) } as const;
  });
}

function creatureEditErrors(graph: ContentGraph, content: AdminContent | undefined, creature: CreatureContent): string[] {
  const traversal = new Map((content?.biomes ?? []).map((b) => [b.id, b.traversal]));
  const errors = creatureErrors(creature, traversal, new Set(graph.items.map((i) => i.id)));
  if (errors.length > 0 || !content) return errors;
  return newlyUnreachable(graph, content.template, content.combat, { creatures: replaceById(graph.creatures ?? [], creature) });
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
