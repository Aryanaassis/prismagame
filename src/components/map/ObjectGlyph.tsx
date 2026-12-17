/**
 * Desenho vetorial provisório do objeto sobre o chão (spec 008 FR-010), até a arte final: vetor próprio, sem sprite
 * de terceiros. Fica no centro do hexágono e não recebe clique (o clique é do hexágono).
 */
import type { ReactNode } from 'react';
import { COMMODITY_ART, commodityDots } from '@/lib/game-client/commodity-art';
import type { Point } from '@/lib/game-client/hex-layout';

const TRUNK = '#5b3a24';
const LEAF = '#2c5530';
const LEAF_LIGHT = '#4f7d45';
const STONE = '#8d8984';
const STONE_DARK = '#5f5b57';
const ROCK = '#57514c';
const ORE = '#c8843f';
const PLANK = '#9a6b3f';
const PLANK_DARK = '#4a2f1a';

/** Polígono irregular de pedra, em frações do raio do hexágono. */
const boulder = (s: number) => `${-0.5 * s},${0.2 * s} ${-0.3 * s},${-0.35 * s} ${0.15 * s},${-0.45 * s} ${0.5 * s},${-0.1 * s} ${0.4 * s},${0.35 * s} ${-0.2 * s},${0.42 * s}`;

const DRAW: Readonly<Record<string, (s: number) => ReactNode>> = {
  TREE: (s) => (
    <>
      <rect x={-0.08 * s} y={0.1 * s} width={0.16 * s} height={0.45 * s} fill={TRUNK} />
      <circle r={0.48 * s} cy={-0.08 * s} fill={LEAF} stroke="#1c3a20" strokeWidth={1} />
      <circle r={0.2 * s} cx={-0.14 * s} cy={-0.22 * s} fill={LEAF_LIGHT} />
    </>
  ),
  BUSH: (s) => (
    <>
      <circle r={0.22 * s} cx={-0.2 * s} cy={0.08 * s} fill={LEAF_LIGHT} />
      <circle r={0.24 * s} cx={0.16 * s} cy={0.06 * s} fill={LEAF_LIGHT} />
      <circle r={0.22 * s} cy={-0.14 * s} fill={LEAF_LIGHT} />
      <circle r={0.05 * s} cx={-0.1 * s} cy={-0.05 * s} fill="#b3363f" />
      <circle r={0.05 * s} cx={0.14 * s} cy={0.1 * s} fill="#b3363f" />
    </>
  ),
  // o que fica depois da coleta (spec 010): dá para pisar, e volta com o tempo
  STUMP: (s) => (
    <>
      <ellipse rx={0.24 * s} ry={0.1 * s} cy={0.16 * s} fill="#3e2818" />
      <rect x={-0.2 * s} y={-0.06 * s} width={0.4 * s} height={0.22 * s} fill={TRUNK} />
      <ellipse rx={0.2 * s} ry={0.08 * s} cy={-0.06 * s} fill="#b08a5a" stroke={TRUNK} strokeWidth={1} />
    </>
  ),
  BUSH_BARE: (s) => (
    <>
      <circle r={0.2 * s} cx={-0.18 * s} cy={0.08 * s} fill="#6b7f4a" />
      <circle r={0.22 * s} cx={0.15 * s} cy={0.06 * s} fill="#6b7f4a" />
      <circle r={0.2 * s} cy={-0.12 * s} fill="#6b7f4a" />
    </>
  ),
  STONE: (s) => <polygon points={boulder(0.8 * s)} fill={STONE} stroke={STONE_DARK} strokeWidth={1.5} />,
  // cascalho da pedra quebrada (spec 063): baixo, dá para pisar e construir
  STONE_SPENT: (s) => <polygon points={boulder(0.35 * s)} fill={STONE} stroke={STONE_DARK} strokeWidth={1} />,
  ROCK: (s) => <polygon points={boulder(1.25 * s)} fill={ROCK} stroke="#2f2b28" strokeWidth={1.5} />,
  VEIN: (s) => (
    <>
      <polygon points={boulder(1.25 * s)} fill={ROCK} stroke="#2f2b28" strokeWidth={1.5} />
      <path d={`M${-0.35 * s},${0.1 * s} L${-0.05 * s},${-0.1 * s} L${0.3 * s},${0.05 * s}`} stroke={ORE} strokeWidth={2.5} fill="none" />
    </>
  ),
  // veio esgotado (spec 015): cascalho baixo com um fio apagado; dá para pisar
  VEIN_SPENT: (s) => (
    <>
      <polygon points={boulder(0.6 * s)} fill={STONE_DARK} stroke="#2f2b28" strokeWidth={1} />
      <path d={`M${-0.2 * s},${0.05 * s} L${0.15 * s},${-0.03 * s}`} stroke="#7a5a3a" strokeWidth={1.5} fill="none" />
    </>
  ),
  // masmorra (spec 018): bloco de cantaria, a saída com a luz de fora e o baú com tampa e fecho
  DUNGEON_WALL: (s) => <rect x={-0.6 * s} y={-0.5 * s} width={1.2 * s} height={1 * s} rx={0.08 * s} fill="#3a3340" stroke="#1d1a21" strokeWidth={1.5} />,
  DUNGEON_EXIT: (s) => (
    <>
      <path d={`M${-0.35 * s},${0.4 * s} V${-0.1 * s} A${0.35 * s},${0.35 * s} 0 0 1 ${0.35 * s},${-0.1 * s} V${0.4 * s} Z`} fill="#e9d9a6" stroke="#5a4a2a" strokeWidth={1.5} />
    </>
  ),
  DUNGEON_CHEST: (s) => (
    <>
      <rect x={-0.4 * s} y={-0.2 * s} width={0.8 * s} height={0.5 * s} fill="#7a4e24" stroke="#3a2410" strokeWidth={1.5} />
      <rect x={-0.4 * s} y={-0.34 * s} width={0.8 * s} height={0.16 * s} fill="#8f5c2c" stroke="#3a2410" strokeWidth={1.2} />
      <rect x={-0.06 * s} y={-0.14 * s} width={0.12 * s} height={0.14 * s} fill="#d8b04a" />
    </>
  ),
  // boca escura com borda de pedra e degraus: dá para pisar (spec 009 FR-009)
  ENTRANCE: (s) => (
    <>
      <ellipse rx={0.5 * s} ry={0.34 * s} fill={STONE} stroke={STONE_DARK} strokeWidth={1.5} />
      <ellipse rx={0.36 * s} ry={0.22 * s} cy={0.03 * s} fill="#121010" />
      <path d={`M${-0.16 * s},${-0.06 * s} H${0.16 * s} M${-0.12 * s},${0.04 * s} H${0.12 * s} M${-0.08 * s},${0.13 * s} H${0.08 * s}`} stroke="#3d3935" strokeWidth={1.5} />
    </>
  ),
  // construções (spec 011): paliçada de troncos (sólida), bancada (dá para pisar), passagem escorada
  WALL_WOOD: (s) => (
    <>
      {[-0.36, -0.12, 0.12, 0.36].map((x) => (
        <rect key={x} x={(x - 0.11) * s} y={-0.42 * s} width={0.22 * s} height={0.8 * s} rx={0.06 * s} fill={PLANK} stroke={PLANK_DARK} strokeWidth={1} />
      ))}
      <rect x={-0.5 * s} y={-0.12 * s} width={s} height={0.1 * s} fill={PLANK_DARK} />
    </>
  ),
  // Câmara Municipal (spec 066): salão de pedra clara com o estandarte
  TOWN_HALL: (s) => (
    <>
      <rect x={-0.55 * s} y={-0.4 * s} width={1.1 * s} height={0.85 * s} fill="#c9bfa6" stroke="#4a4030" strokeWidth={1.5} />
      <circle r={0.14 * s} cy={-0.1 * s} fill="#b3312a" stroke="#5e1713" strokeWidth={1} />
    </>
  ),
  WORKBENCH: (s) => (
    <>
      <rect x={-0.4 * s} y={-0.2 * s} width={0.8 * s} height={0.18 * s} fill={PLANK} stroke={PLANK_DARK} strokeWidth={1} />
      <path d={`M${-0.32 * s},${-0.02 * s} V${0.34 * s} M${0.32 * s},${-0.02 * s} V${0.34 * s}`} stroke={PLANK_DARK} strokeWidth={2.5} />
      <rect x={-0.12 * s} y={-0.3 * s} width={0.26 * s} height={0.1 * s} fill={STONE} />
    </>
  ),
  PASSAGE: (s) => (
    <>
      <rect x={-0.36 * s} y={-0.3 * s} width={0.72 * s} height={0.6 * s} fill="#121010" stroke={PLANK} strokeWidth={3} />
      <path d={`M${-0.14 * s},${-0.26 * s} V${0.26 * s} M${0.14 * s},${-0.26 * s} V${0.26 * s} M${-0.14 * s},${-0.1 * s} H${0.14 * s} M${-0.14 * s},${0.08 * s} H${0.14 * s}`} stroke={PLANK} strokeWidth={1.5} />
    </>
  ),
};

/** Objeto fora da tabela: um losango neutro, para o hexágono não parecer vazio. */
const fallback = (s: number) => <polygon points={`0,${-0.3 * s} ${0.3 * s},0 0,${0.3 * s} ${-0.3 * s},0`} fill="#a0a0a0" stroke="#5f5b57" />;

/** Fonte de commodity (spec 059): o mesmo desenho do mapa em Canvas. */
function commodityGlyph(id: string): ((s: number) => ReactNode) | undefined {
  const art = COMMODITY_ART[id];
  return art && ((s) => commodityDots(art).map((d, i) => <circle key={i} cx={d.x * s} cy={d.y * s} r={d.r * s} fill={d.fill} stroke="#1d1a21" strokeWidth={0.8} />));
}

export function ObjectGlyph({ id, center, size }: { id: string; center: Point; size: number }) {
  return (
    <g data-object={id} transform={`translate(${center.x} ${center.y})`} pointerEvents="none" aria-hidden="true">
      {(DRAW[id] ?? commodityGlyph(id) ?? fallback)(size)}
    </g>
  );
}
