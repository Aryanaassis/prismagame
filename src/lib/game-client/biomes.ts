/**
 * Apresentação dos 30 biomas no cliente (spec 002 FR-011/FR-012): nome, cor, sigla de 2 letras e arte.
 * Ids e nomes espelham `server/content/alpha.json`; um teste impede que divirjam. Regras (travessia, recursos)
 * ficam só no servidor.
 */
export interface BiomeStyle {
  readonly name: string;
  readonly fill: string;
  /** Duas letras, únicas entre os biomas: o terreno não depende só da cor (WCAG 1.4.1). */
  readonly abbr: string;
  /** Arte placeholder gerada por IA (DEC-24); ausente = sem arte ainda. */
  readonly image?: string;
}

export const BIOMES: Readonly<Record<string, BiomeStyle>> = {
  WATER: { name: 'Mar', fill: '#1d4e89', abbr: 'Ma', image: '/biomes/water.png' },
  ARCHIPELAGO: { name: 'Arquipélago', fill: '#276a8d', abbr: 'Aq' },
  SWAMP: { name: 'Pântano', fill: '#4b5d3a', abbr: 'Pt' },
  MANGROVE: { name: 'Manguezal', fill: '#3e6b55', abbr: 'Mg' },
  RIVER: { name: 'Rio', fill: '#3d8fd1', abbr: 'Ri' },
  LAKE: { name: 'Lago', fill: '#236f9e', abbr: 'Lg' },
  GLACIER: { name: 'Geleira', fill: '#c9e6f2', abbr: 'Gl' },
  VOLCANIC: { name: 'Vulcânico', fill: '#8a2f1d', abbr: 'Vu' },
  MOUNTAIN: { name: 'Montanha', fill: '#7a6f62', abbr: 'Mo', image: '/biomes/mountain.png' },
  ALPINE_MEADOW: { name: 'Prado Alpino', fill: '#8ea67c', abbr: 'Pa' },
  KARST: { name: 'Carste Calcário', fill: '#9ca39b', abbr: 'Ca' },
  CLOUD_FOREST: { name: 'Floresta Nebular', fill: '#3d6e5e', abbr: 'Fn' },
  BAMBOO_FOREST: { name: 'Bosque de Bambu', fill: '#5f8c49', abbr: 'Bb' },
  SALT_FLATS: { name: 'Salar', fill: '#d8d6cf', abbr: 'Sl' },
  REDWOOD_FOREST: { name: 'Bosque de Sequoias', fill: '#4c5938', abbr: 'Sq' },
  CANYON: { name: 'Cânion', fill: '#c7773f', abbr: 'Cn' },
  BASALT_PLAINS: { name: 'Campo de Basalto', fill: '#4b4e54', abbr: 'Bs' },
  MOORLAND: { name: 'Charneca', fill: '#6c6e58', abbr: 'Ch' },
  BADLANDS: { name: 'Ermos', fill: '#a8553a', abbr: 'Er' },
  CHAPARRAL: { name: 'Chaparral', fill: '#8f8856', abbr: 'Cp' },
  TAIGA: { name: 'Taiga', fill: '#2e5d4b', abbr: 'Tg' },
  TUNDRA: { name: 'Tundra', fill: '#a9b8a8', abbr: 'Tu' },
  DESERT: { name: 'Deserto', fill: '#e3c27a', abbr: 'De', image: '/biomes/desert.png' },
  MESA: { name: 'Mesa', fill: '#d9967a', abbr: 'Me' },
  SAVANNA: { name: 'Savana', fill: '#c8b25a', abbr: 'Sv' },
  HILLS: { name: 'Colinas', fill: '#7fa055', abbr: 'Co', image: '/biomes/hills.png' },
  SHRUBLAND: { name: 'Semideserto', fill: '#b89f6f', abbr: 'Sd' },
  STEPPE: { name: 'Estepe', fill: '#a3a86a', abbr: 'Es' },
  JUNGLE: { name: 'Selva', fill: '#1f7a3a', abbr: 'Se', image: '/biomes/jungle.png' },
  FOREST: { name: 'Floresta', fill: '#2f6b3a', abbr: 'Fl', image: '/biomes/forest.png' },
  PLAINS: { name: 'Planície', fill: '#b9a94f', abbr: 'Pl', image: '/biomes/plains.png' },
  // Chão da caverna, nível −1 (spec 008 FR-005; DEC-64 Q4).
  CAVE_STONE: { name: 'Caverna de Pedra', fill: '#6d6259', abbr: 'Kp' },
  CAVE_ICE: { name: 'Caverna Gelada', fill: '#7fa3b5', abbr: 'Kg' },
  CAVE_CRYSTAL: { name: 'Caverna de Cristal', fill: '#6f5fa8', abbr: 'Kc' },
  CAVE_FUNGUS: { name: 'Caverna de Fungos', fill: '#7a5672', abbr: 'Kf' },
  // Piso construído (spec 011): troca o chão, anda-se mais rápido nele
  FLOOR_WOOD: { name: 'Piso de madeira', fill: '#8a6a45', abbr: 'Pm' },
  // piso de pedra (spec 051 FR-002): lajes cinzentas
  FLOOR_STONE: { name: 'Piso de pedra', fill: '#8f8b85', abbr: 'Pp' },
  // Chão das masmorras instanciáveis (spec 018)
  DUNGEON: { name: 'Masmorra', fill: '#4a4150', abbr: 'Ms' },
};

const UNKNOWN_FILL = '#555555';

/** Estilo do bioma; um terreno desconhecido (conteúdo mais novo que o cliente) ainda é legível. */
export function biomeStyle(terrain: string): BiomeStyle {
  return BIOMES[terrain] ?? { name: terrain, fill: UNKNOWN_FILL, abbr: terrain.slice(0, 2) };
}

export const DARK_INK = '#0f172a';
export const LIGHT_INK = '#f8fafc';

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** Razão de contraste WCAG 2.x entre duas cores #rrggbb. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Tinta (escura ou clara) de maior contraste sobre a cor dada: usada na sigla. */
export function inkFor(fill: string): string {
  return contrastRatio(fill, DARK_INK) >= contrastRatio(fill, LIGHT_INK) ? DARK_INK : LIGHT_INK;
}
