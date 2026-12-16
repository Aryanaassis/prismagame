/**
 * Objetos sobre o chão no cliente (spec 008 FR-010): nome de exibição. Ids e nomes espelham os objetos de
 * `server/content/alpha.json`; um teste impede que divirjam. Regras (bloqueio, estoque) ficam no servidor e chegam
 * pelo catálogo.
 */
export const OBJECT_NAMES: Readonly<Record<string, string>> = {
  TREE: 'Árvore',
  BUSH: 'Arbusto',
  STONE: 'Pedra',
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
  // spec 018: a masmorra
  DUNGEON_WALL: 'Parede da masmorra',
  DUNGEON_EXIT: 'Saída da masmorra',
  DUNGEON_CHEST: 'Baú',
};

/** Nome do objeto; um objeto desconhecido (conteúdo mais novo que o cliente) mostra o próprio id. */
export function objectName(id: string): string {
  return OBJECT_NAMES[id] ?? id;
}

/** Pretérito do verbo regular (spec 010 FR-008): Cortar → Cortou, Colher → Colheu, Polir → Poliu. */
export function pastTense(verb: string): string {
  return verb.replace(/ar$/, 'ou').replace(/er$/, 'eu').replace(/ir$/, 'iu');
}
