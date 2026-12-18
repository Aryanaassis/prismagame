/**
 * Mundo em memória a partir do pacote de conteúdo — mesmo gerador do loader PostgreSQL (spec 002 FR-010).
 * Quando `worldMacroScale > 1` (spec 048; DEC-113), usa `PlanetaryAtlas` + delta esparso em vez de pré-alocar bilhões de hexes.
 */
import { type GameContent, generateContentLevels, objectStocks, validateWorld } from '../../domain/game-content';
import { type PlanetaryAtlas, buildPlanetaryAtlas, validatePlanetarySpawn } from '../../domain/planetary-world';
import { type ItemDefinition, type MemoryWorldSeed, combatFields } from './memory-state';

function itemMap(content: GameContent): Record<string, ItemDefinition> {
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
  return items;
}

/** `planet`: o atlas já construído, para não montá-lo duas vezes. */
export function memorySeedFromContent(content: GameContent, planet?: PlanetaryAtlas): MemoryWorldSeed {
  const items = itemMap(content);
  const base = {
    characters: [],
    items,
    resources: content.resources.map((r) => ({ ...r, itemWeightGrams: items[r.itemId]?.weightGrams ?? 0 })),
    recipes: content.recipes,
    creatures: content.creatures,
    skills: content.skills.map((s) => s.id),
    quests: content.quests ?? [],
    dialogs: content.dialogs ?? [],
  };
  if ((content.worldMacroScale ?? 1) > 1) {
    validatePlanetarySpawn(content);
    const atlas = planet ?? buildPlanetaryAtlas(content);
    return { ...base, tiles: [], tileFallback: (coord, level) => atlas.sampleTile(coord, level) };
  }
  const { surface, cave } = generateContentLevels(content);
  const violations = validateWorld(content, surface);
  if (violations.length > 0) throw new Error(`mundo inválido: ${violations.join('; ')}`);
  const stock = objectStocks(content);
  return {
    ...base,
    tiles: [
      ...surface.map(({ coord, biome, object }) => ({ coord, terrain: biome, object, resources: stock(object) })),
      ...cave.map(({ coord, biome, object }) => ({ coord, level: -1 as const, terrain: biome, object, resources: stock(object) })),
    ],
  };
}
