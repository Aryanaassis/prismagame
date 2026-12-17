/**
 * Objetos sobre o chão no cliente (spec 008 FR-010): nome de exibição. Ids e nomes espelham os objetos de
 * `server/content/alpha.json`; um teste impede que divirjam. Regras (bloqueio, estoque) ficam no servidor e chegam
 * pelo catálogo.
 */
export const OBJECT_NAMES: Readonly<Record<string, string>> = {
  TREE: 'Árvore',
  BUSH: 'Arbusto',
  STONE: 'Pedra',
  STONE_SPENT: 'Cascalho',
  ROCK: 'Rocha',
  VEIN: 'Veio',
  VEIN_SPENT: 'Veio esgotado',
  STUMP: 'Toco',
  BUSH_BARE: 'Arbusto colhido',
  ENTRANCE: 'Entrada de caverna',
  WALL_WOOD: 'Parede de madeira',
  WALL_STONE: 'Parede de pedra',
  GATE_WOOD: 'Portão de madeira',
  CHEST_WOOD: 'Baú de madeira',
  WORKBENCH: 'Bancada',
  FORGE: 'Forja',
  FIREPIT: 'Fogueira',
  PASSAGE: 'Passagem',
  TOWN_HALL: 'Câmara Municipal',
  // spec 068: a lavoura, do broto ao ponto de colher
  WHEAT_SPROUT: 'Broto de trigo',
  WHEAT_RIPE: 'Trigo maduro',
  POTATO_SPROUT: 'Rama de batata',
  POTATO_RIPE: 'Batata madura',
  RICE_SPROUT: 'Muda de arroz',
  RICE_RIPE: 'Arroz maduro',
  // spec 072: a pesca
  FISH_SHOAL: 'Cardume',
  FISH_SPENT: 'Cardume disperso',
  // spec 070: as embarcações
  RAFT: 'Jangada',
  ROWBOAT: 'Barco a remo',
  SAILBOAT: 'Veleiro',
  // spec 018: a masmorra
  DUNGEON_WALL: 'Parede da masmorra',
  DUNGEON_EXIT: 'Saída da masmorra',
  DUNGEON_CHEST: 'Baú',
  // spec 059: as fontes das commodities e o que sobra delas
  IRON_OUTCROP: 'Afloramento de ferro',
  IRON_SPENT: 'Afloramento esgotado',
  HARDWOOD_TREE: 'Árvore de lei',
  HARDWOOD_STUMP: 'Toco de lei',
  OBSIDIAN_OUTCROP: 'Veio de obsidiana',
  OBSIDIAN_SPENT: 'Veio de obsidiana esgotado',
  FLINT_NODULE: 'Nódulo de sílex',
  FLINT_SPENT: 'Cascalho de sílex',
  SILK_COCOON: 'Casulos de seda',
  SILK_COCOON_BARE: 'Casulos vazios',
  AMBER_DEPOSIT: 'Âmbar exposto',
  AMBER_SPENT: 'Âmbar colhido',
  FROST_HERB: 'Erva glacial',
  FROST_HERB_BARE: 'Erva glacial colhida',
  RESIN_SHRUB: 'Arbusto resinoso',
  RESIN_SHRUB_BARE: 'Arbusto resinoso colhido',
  SALT_CRUST: 'Crosta de sal',
  SALT_SPENT: 'Crosta de sal raspada',
  SPICE_BUSH: 'Especiaria silvestre',
  SPICE_BUSH_BARE: 'Especiaria colhida',
};

/** Nome do objeto; um objeto desconhecido (conteúdo mais novo que o cliente) mostra o próprio id. */
export function objectName(id: string): string {
  return OBJECT_NAMES[id] ?? id;
}

/** Pretérito do verbo regular (spec 010 FR-008): Cortar → Cortou, Colher → Colheu, Polir → Poliu. */
export function pastTense(verb: string): string {
  return verb.replace(/ar$/, 'ou').replace(/er$/, 'eu').replace(/ir$/, 'iu');
}
