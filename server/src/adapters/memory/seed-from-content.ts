/**
 * Mundo em memória a partir do pacote de conteúdo — mesmo gerador do loader PostgreSQL (spec 002 FR-010).
 * Só a superfície: a caverna não é visível por nenhuma porta até a spec 009 (spec 008 FR-011).
 */
import { type GameContent, generateContentWorld, objectStocks, validateWorld } from '../../domain/game-content';
import { type ItemDefinition, type MemoryWorldSeed, combatFields } from './memory-state';

export function memorySeedFromContent(content: GameContent): MemoryWorldSeed {
  const items: Record<string, ItemDefinition> = {};
  for (const i of content.items) {
    items[i.id] = {
      weightGrams: i.weightGrams,
      name: i.name,
      type: i.type,
      ...(i.toolTag ? { toolTag: i.toolTag } : {}),
      ...(i.toolSpeed !== undefined ? { toolSpeed: i.toolSpeed } : {}),
      ...combatFields(i),
    };
  }
  const world = generateContentWorld(content);
  const violations = validateWorld(content, world);
  if (violations.length > 0) throw new Error(`mundo inválido: ${violations.join('; ')}`);
  const stock = objectStocks(content);
  return {
    characters: [],
    items,
    resources: content.resources.map((r) => ({ ...r, itemWeightGrams: items[r.itemId]?.weightGrams ?? 0 })),
    recipes: content.recipes,
    creatures: content.creatures,
    skills: content.skills.map((s) => s.id),
    tiles: world.map(({ coord, biome, object }) => ({ coord, terrain: biome, object, resources: stock(object) })),
  };
}
