/**
 * Mundo em memória a partir do pacote de conteúdo — mesmo gerador do loader PostgreSQL (spec 002 FR-010).
 * Quando `worldMacroScale > 1` (spec 048; DEC-113), usa `PlanetaryAtlas` + delta esparso em vez de pré-alocar bilhões de hexes.
 */
import { type GameContent, generateContentLevels, objectStocks, validateWorld } from '../../domain/game-content';
import { type LayeredHex } from '../../domain/world-objects';
import { buildPlanetaryAtlas, effectiveWorldRadius } from '../../domain/planetary-world';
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

/**
 * As invariantes do nascimento (spec 002 FR-010) no mundo planetário: o hexe do nascimento amostrado pelo atlas e a
 * vizinhança imediata, que é o que `validateWorld` confere num mundo pré-gerado. Sem isto, o caminho de delta esparso
 * (spec 048) aceitaria um nascimento na água — o mesmo defeito que o loader PostgreSQL recusa.
 */
function validatePlanetarySpawn(content: GameContent): void {
  const { q, r } = content.characterTemplate.spawn;
  const neighbors = [
    { q, r },
    { q: q + 1, r },
    { q: q - 1, r },
    { q, r: r + 1 },
    { q, r: r - 1 },
    { q: q + 1, r: r - 1 },
    { q: q - 1, r: r + 1 },
  ];
  const atlas = buildPlanetaryAtlas(content);
  const hexes: LayeredHex[] = [];
  for (const coord of neighbors) {
    const biome = atlas.sampleBiome(coord.q, coord.r);
    const tile = atlas.sampleTile(coord, 0);
    if (biome === null || tile === null) continue;
    hexes.push({ coord, biome, object: tile.object });
  }
  if (!hexes.some((h) => h.coord.q === q && h.coord.r === r)) {
    throw new Error(`mundo inválido: nascimento fora do mundo gerado (${q}, ${r}) de raio ${effectiveWorldRadius(content)}`);
  }
  const violations = validateWorld(content, hexes);
  if (violations.length > 0) throw new Error(`mundo inválido: ${violations.join('; ')}`);
}

export function memorySeedFromContent(content: GameContent): MemoryWorldSeed {
  const items = itemMap(content);
  const base = {
    characters: [],
    items,
    resources: content.resources.map((r) => ({ ...r, itemWeightGrams: items[r.itemId]?.weightGrams ?? 0 })),
    recipes: content.recipes,
    creatures: content.creatures,
    skills: content.skills.map((s) => s.id),
  };
  if ((content.worldMacroScale ?? 1) > 1) {
    validatePlanetarySpawn(content);
    const atlas = buildPlanetaryAtlas(content);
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
