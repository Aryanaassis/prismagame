/**
 * Alcançabilidade nos editores (spec 005 FR-016, spec 006 FR-010): a edição não pode deixar inalcançável, a partir do
 * personagem novo, uma receita ou criatura que hoje é alcançável. O que já era inalcançável não bloqueia a edição.
 */
import { type CombatContent, type ReachGraph, type Traversal, unreachableCreatures, unreachableRecipes } from '../domain/game-content';
import type { ContentGraph } from './admin-ports';

/** Conteúdo que não mora no banco e os editores precisam: personagem novo, skills de combate e biomas. */
export interface AdminContent {
  readonly template: ReachGraph['characterTemplate'];
  readonly combat: CombatContent;
  readonly biomes: readonly { readonly id: string; readonly traversal: Traversal }[];
  /** Os Relicários (os NPCs) que uma missão pode citar (spec 078). */
  readonly merchants?: readonly string[];
}

type Change = Partial<Pick<ReachGraph, 'items' | 'recipes' | 'creatures'>>;

/** Mensagens das criaturas e receitas que a mudança torna inalcançáveis (criaturas primeiro). */
export function newlyUnreachable(graph: ContentGraph, start: ReachGraph['characterTemplate'], combat: CombatContent | undefined, change: Change): string[] {
  const before: ReachGraph = { ...graph, characterTemplate: start, ...(combat ? { combat } : {}) };
  const after: ReachGraph = { ...before, ...change };
  const fresh = (find: (g: ReachGraph) => string[]) => {
    const was = new Set(find(before));
    return find(after).filter((id) => !was.has(id));
  };
  return [
    ...fresh(unreachableCreatures).map((id) => `criatura ${id}: inalcançável a partir do personagem novo`),
    ...fresh(unreachableRecipes).map((id) => `receita ${id}: inalcançável a partir do personagem novo`),
  ];
}

/** Substitui (ou acrescenta) o elemento de mesmo id, mantendo a ordem. */
export function replaceById<T extends { readonly id: string }>(list: readonly T[], next: T): T[] {
  return list.some((x) => x.id === next.id) ? list.map((x) => (x.id === next.id ? next : x)) : [...list, next];
}
