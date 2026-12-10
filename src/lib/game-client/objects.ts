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
  ENTRANCE: 'Entrada de caverna',
};

/** Nome do objeto; um objeto desconhecido (conteúdo mais novo que o cliente) mostra o próprio id. */
export function objectName(id: string): string {
  return OBJECT_NAMES[id] ?? id;
}
