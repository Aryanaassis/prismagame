/**
 * Os padrões de textura do mapa (spec 007 FR-001), definidos uma vez só. Em `userSpaceOnUse`, no espaço do mundo:
 * a textura atravessa os hexágonos do mesmo bioma sem emenda e anda com a câmera. Cada motivo fica a 4 unidades da
 * borda do seu quarto, então o ladrilho se repete sem corte.
 */
import type { ReactNode } from 'react';
import { TEXTURE_TILE, allTextures, type Motif, type TerrainTexture } from '@/lib/game-client/terrain-textures';

type Ink = { d: string; l: string };
type Draw = (c: Ink) => ReactNode;

const line = (c: string, w = 1.5) => ({ fill: 'none', stroke: c, strokeWidth: w, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });
const tri = (x: number, y: number, s: number) => `${x},${y - s} ${x - s * 0.8},${y + s * 0.6} ${x + s * 0.8},${y + s * 0.6}`;
const diamond = (x: number, y: number, s: number) => `${x},${y - s} ${x + s * 0.6},${y} ${x},${y + s} ${x - s * 0.6},${y}`;

const DRAW: Readonly<Record<Motif, Draw>> = {
  waves: ({ l }) => <path d="M6 14q5-4 10 0t10 0M22 34q5-4 10 0t10 0" {...line(l)} opacity={0.6} />,
  ripples: ({ l }) => <path d="M6 12h14M26 24h16M8 38h18" {...line(l, 1)} opacity={0.6} />,
  islets: ({ d, l }) => (<><ellipse cx={14} cy={14} rx={6} ry={4} fill={l} opacity={0.7} /><ellipse cx={34} cy={34} rx={5} ry={3} fill={l} opacity={0.7} /><circle cx={14} cy={13} r={2} fill={d} /></>),
  reeds: ({ d }) => <path d="M10 22v-10M13 22v-8M34 40v-10M37 40v-7M24 10v-5" {...line(d)} />,
  roots: ({ d }) => <path d="M8 20q4-8 8 0M14 20q4-8 8 0M28 40q4-8 8 0M34 40q4-8 8 0" {...line(d)} />,
  ice: ({ d, l }) => (<><path d="M8 10l8 8 4-3M30 28l6 10 6-4" {...line(d, 1)} /><path d="M22 8l6 4" {...line(l, 1)} /></>),
  lava: ({ l }) => <path d="M6 12l8 6 6-4 8 8M26 36l6-6 10 4" {...line(l, 2)} opacity={0.9} />,
  peaks: ({ d, l }) => (<><polygon points={tri(14, 18, 9)} fill={d} /><polygon points={tri(14, 13, 4)} fill={l} /><polygon points={tri(34, 38, 7)} fill={d} /></>),
  clouds: ({ l }) => (<><ellipse cx={14} cy={14} rx={8} ry={4} fill={l} opacity={0.7} /><ellipse cx={34} cy={34} rx={7} ry={3.5} fill={l} opacity={0.7} /></>),
  crystals: ({ d, l }) => (<><polygon points={diamond(12, 14, 7)} fill={l} /><polygon points={diamond(34, 32, 6)} fill={l} /><polygon points={diamond(26, 12, 3)} fill={d} /></>),
  mushrooms: ({ d, l }) => (<><path d="M8 18a6 5 0 0 1 12 0zM28 38a5 4 0 0 1 10 0z" fill={l} /><path d="M14 18v4M33 38v3" {...line(d, 2)} /></>),
  sparkles: ({ l }) => <path d="M12 8v8M8 12h8M34 28v8M30 32h8M26 12v3M24.5 13.5h3" {...line(l, 1)} />,
  bones: ({ d }) => <path d="M8 12l8 8M16 12l-8 8M30 32h10M30 30v4M40 30v4" {...line(d)} />,
  deadtrees: ({ d }) => <path d="M14 24v-14M14 16l-4-4M14 14l4-5M34 42v-12M34 34l4-4M34 32l-4-4" {...line(d)} />,
  strata: ({ d }) => <path d="M4 12q10 3 20 0t20 0M4 28q10 3 20 0t20 0" {...line(d, 1)} opacity={0.7} />,
  shards: ({ l }) => (<><polygon points="10,8 14,20 8,20" fill={l} opacity={0.6} /><polygon points="32,28 38,40 30,38" fill={l} opacity={0.6} /></>),
  ash: ({ d, l }) => (<><circle cx={10} cy={10} r={1.5} fill={d} /><circle cx={30} cy={16} r={1.2} fill={l} /><circle cx={18} cy={34} r={1.5} fill={l} /><circle cx={38} cy={38} r={1.2} fill={d} /></>),
  cracks: ({ d }) => <path d="M6 10l8 6-2 6 6 4M28 30l6 4 8-2" {...line(d, 1)} />,
  stumps: ({ d, l }) => (<><ellipse cx={14} cy={16} rx={5} ry={3} fill={d} /><ellipse cx={14} cy={15} rx={3} ry={1.5} fill={l} /><ellipse cx={34} cy={36} rx={4} ry={2.5} fill={d} /></>),
  pines: ({ d }) => (<><polygon points={tri(12, 14, 8)} fill={d} /><polygon points={tri(34, 20, 7)} fill={d} /><polygon points={tri(22, 38, 8)} fill={d} /></>),
  tufts: ({ l }) => <path d="M8 20l2-6 2 6M30 14l2-5 2 5M20 40l2-6 2 6" {...line(l, 1)} />,
  dunes: ({ d, l }) => (<><path d="M4 18q10-8 20 0" {...line(d)} opacity={0.6} /><path d="M22 38q10-8 20 0" {...line(l)} opacity={0.7} /></>),
  grass: ({ d }) => <path d="M8 20l2-6 2 6M28 12l2-6 2 6M18 38l2-6 2 6M36 34l2-5 2 5" {...line(d, 1.2)} />,
  hills: ({ d }) => <path d="M4 20q8-10 16 0M24 40q8-10 16 0" {...line(d)} />,
  canopy: ({ d, l }) => (<><circle cx={10} cy={10} r={6} fill={d} /><circle cx={30} cy={14} r={7} fill={d} /><circle cx={16} cy={32} r={7} fill={d} /><circle cx={36} cy={36} r={6} fill={d} /><circle cx={28} cy={12} r={2.5} fill={l} opacity={0.4} /></>),
  trees: ({ d, l }) => (<><circle cx={12} cy={12} r={6} fill={d} /><circle cx={34} cy={22} r={7} fill={d} /><circle cx={20} cy={38} r={6} fill={d} /><circle cx={32} cy={20} r={2.5} fill={l} opacity={0.35} /></>),
  planks: ({ d }) => <path d="M2 12h44M2 24h44M2 36h44M18 4v8M34 12v12M12 24v12M30 36v10" {...line(d, 1)} opacity={0.8} />,
  speckle: ({ d }) => (<><circle cx={12} cy={12} r={1.5} fill={d} /><circle cx={36} cy={30} r={1.5} fill={d} /></>),
};

/** Os quatro quartos do ladrilho de 96: o motivo de 48 normal, espelhado e deslocado (até 4, dentro da margem). */
const QUARTERS = ['translate(0 0)', 'translate(96 0) scale(-1 1)', 'translate(4 52)', 'translate(92 44) scale(-1 1)'];

function TexturePattern({ t }: { t: TerrainTexture }) {
  return (
    <pattern id={t.id} patternUnits="userSpaceOnUse" width={TEXTURE_TILE} height={TEXTURE_TILE}>
      <rect width={TEXTURE_TILE} height={TEXTURE_TILE} fill={t.base} />
      {QUARTERS.map((transform) => (
        <g key={transform} transform={transform}>
          {DRAW[t.motif]({ d: t.dark, l: t.light })}
        </g>
      ))}
    </pattern>
  );
}

const TEXTURES = allTextures();

export function TerrainDefs() {
  return (
    <defs>
      {TEXTURES.map((t) => (
        <TexturePattern key={t.id} t={t} />
      ))}
    </defs>
  );
}
