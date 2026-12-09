/**
 * Paleta canônica do Manifesto Cap. III 1.2 (tema escuro; destaque âmbar: DEC-52). O `globals.css` a expressa
 * como tokens HSL; o teste de tema confere que os dois não divergem e mede o contraste.
 */
export const MANIFESTO_PALETTE = {
  background: '#1a1a1a',
  panel: '#2a2a2a',
  text: '#e0e0e0',
  textSecondary: '#a0a0a0',
  accent: '#ffae42',
} as const;

/** "H S% L%" (formato dos tokens do shadcn) → "#rrggbb". */
export function hslToHex(value: string): string {
  const [h = 0, s = 0, l = 0] = value.replace(/%/g, '').split(/\s+/).map(Number);
  const sat = s / 100;
  const lig = l / 100;
  const chroma = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lig - chroma / 2;
  const [r, g, b] = h < 60 ? [chroma, x, 0] : h < 120 ? [x, chroma, 0] : h < 180 ? [0, chroma, x] : h < 240 ? [0, x, chroma] : h < 300 ? [x, 0, chroma] : [chroma, 0, x];
  return `#${[r, g, b].map((c) => Math.round((c + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** Anel de seleção dos mapas: contorno duplo (escuro sob âmbar). O teste dos biomas mede ≥ 3:1 contra todo terreno. */
export const SELECTION_RING = { dark: MANIFESTO_PALETTE.background, light: MANIFESTO_PALETTE.accent } as const;

/** Rejunte entre hexágonos: a cor do fundo, para o mapa parecer recortado no próprio tema. */
export const HEX_GROUT = MANIFESTO_PALETTE.background;
