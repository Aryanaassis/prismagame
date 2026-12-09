/** Peças SVG comuns aos mapas do /play e do /editor. */
import { hexPolygon, type Point } from '@/lib/game-client/hex-layout';
import type { Axial } from '@/lib/game-client/protocol';
import { SELECTION_RING } from '@/lib/game-client/theme';

/** "Q 3, R −2" (Cap. III 2.1: local na barra de status e no tooltip). */
export function formatCoord({ q, r }: Axial): string {
  const n = (v: number) => (v < 0 ? `−${-v}` : String(v));
  return `Q ${n(q)}, R ${n(r)}`;
}

/** Contorno duplo (escuro sob âmbar): ao menos uma camada passa de 3:1 contra qualquer terreno (WCAG 1.4.11). */
export function SelectionRing({ center, size }: { center: Point; size: number }) {
  const points = hexPolygon(center, size - 3);
  return (
    <g data-testid="selection" fill="none" pointerEvents="none">
      <polygon points={points} stroke={SELECTION_RING.dark} strokeWidth={5} />
      <polygon points={points} stroke={SELECTION_RING.light} strokeWidth={2.5} />
    </g>
  );
}

/** Foco do teclado desenhado no próprio hexágono (o CSS só o mostra em :focus-visible), no lugar do retângulo do navegador. */
export function HexFocusRing({ center, size }: { center: Point; size: number }) {
  return <polygon className="hex-focus" points={hexPolygon(center, size - 4)} fill="none" stroke={SELECTION_RING.light} strokeWidth={2} strokeDasharray="5 3" pointerEvents="none" />;
}

/** Marcador do personagem: nunca some, nem longe (raio mínimo de 7 px na tela). */
export function PlayerMarker({ center, size, k }: { center: Point; size: number; k: number }) {
  const r = Math.max(size / 3, 7 / k);
  return <circle data-testid="player-marker" cx={center.x} cy={center.y} r={r} fill="#f8fafc" stroke={SELECTION_RING.dark} strokeWidth={2 / Math.max(k, 0.5)} pointerEvents="none" />;
}

/** Coordenada "q,r" no topo do hexágono: só no zoom de perto (LoD 'near'). */
export function CoordLabel({ center, size, coord, ink }: { center: Point; size: number; coord: Axial; ink: string }) {
  return (
    <text x={center.x} y={center.y - size * 0.42} textAnchor="middle" fontSize={size / 5} fill={ink} aria-hidden="true">
      {coord.q},{coord.r}
    </text>
  );
}
