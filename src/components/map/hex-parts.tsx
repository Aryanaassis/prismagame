/** Peças SVG comuns aos mapas do /play e do /editor. */
import { hexPolygon, type Point } from '@/lib/game-client/hex-layout';
import type { Axial } from '@/lib/game-client/protocol';
import { SELECTION_RING } from '@/lib/game-client/theme';

// O formato de coordenada mora no view-model (puro); reexportado aqui para os mapas.
export { formatCoord } from '@/lib/game-client/view-model';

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

/** Marcador do personagem: nunca some, nem longe (raio mínimo de 7 px na tela), com deslizamento suave GPU (spec 039). */
export function PlayerMarker({ center, size, k }: { center: Point; size: number; k: number }) {
  const r = Math.max(size / 3, 7 / k);
  const stroke = 2 / Math.max(k, 0.5);
  return (
    <g className="player-token" style={{ transform: `translate(${center.x}px, ${center.y}px)` }} pointerEvents="none">
      <circle className="player-halo" cx={0} cy={0} r={r * 1.45} fill="none" stroke="#ffae42" strokeWidth={stroke * 0.8} opacity={0.55} />
      <circle data-testid="player-marker" cx={0} cy={0} r={r} fill="#f8fafc" stroke={SELECTION_RING.dark} strokeWidth={stroke} />
    </g>
  );
}

/** Linha tracejada fluida ligando o personagem ao destino da caminhada (spec 039 FR-002). */
export function WalkTrail({ from, to }: { from: Point; to: Point }) {
  return (
    <line
      data-testid="walk-trail"
      className="walk-trail"
      x1={from.x}
      y1={from.y}
      x2={to.x}
      y2={to.y}
      stroke="#f5d48a"
      strokeWidth={2.5}
      strokeDasharray="6 6"
      strokeLinecap="round"
      opacity={0.75}
      pointerEvents="none"
    />
  );
}

/** Coordenada "q,r" no topo do hexágono: só no zoom de perto (LoD 'near'). */
export function CoordLabel({ center, size, coord, ink }: { center: Point; size: number; coord: Axial; ink: string }) {
  return (
    <text x={center.x} y={center.y - size * 0.42} textAnchor="middle" fontSize={size / 5} fill={ink} aria-hidden="true">
      {coord.q},{coord.r}
    </text>
  );
}

/**
 * Brilho suave da Jornada Inaugural (Manifesto Cap. III Art. 3): contorno âmbar que pulsa devagar; sem movimento
 * para quem pede menos animação (o contorno fica parado). O alvo vizinho começa depois do personagem.
 */
export function JourneyGlow({ center, size, coord, testId }: { center: Point; size: number; coord: Axial; testId: string }) {
  return (
    <polygon
      data-testid={testId}
      data-coord={`${coord.q},${coord.r}`}
      className={testId === 'journey-target' ? 'journey-glow journey-glow-late' : 'journey-glow'}
      points={hexPolygon(center, size - 2)}
      fill="none"
      stroke={SELECTION_RING.light}
      strokeWidth={4}
      pointerEvents="none"
    />
  );
}

/**
 * Portal vagante (spec 014 FR-007): uma luz azulada no alto à direita do hexágono, para não ficar sob o marcador do
 * personagem. Arte provisória; o nome acessível fica no hexágono.
 */
/** Mercador (spec 020): uma tenda âmbar com bandeirola, no canto de cima à esquerda; não pega cliques. */
export function MerchantStall({ center, size }: { center: Point; size: number }) {
  const x = center.x - size * 0.3;
  const y = center.y - size * 0.22;
  const w = size * 0.26;
  return (
    <g data-testid="merchant-stall" pointerEvents="none">
      <polygon points={`${x - w},${y + w * 0.8} ${x},${y - w * 0.6} ${x + w},${y + w * 0.8}`} fill="#d9a441" stroke="#5a3d10" strokeWidth={1.5} strokeLinejoin="round" />
      <line x1={x} y1={y + w * 0.8} x2={x} y2={y + w * 0.05} stroke="#5a3d10" strokeWidth={1.5} />
      <line x1={x} y1={y - w * 0.6} x2={x} y2={y - w * 1.2} stroke="#5a3d10" strokeWidth={1.2} />
      <polygon points={`${x},${y - w * 1.2} ${x + w * 0.6},${y - w * 1.0} ${x},${y - w * 0.8}`} fill="#c0392b" />
    </g>
  );
}

export function PortalWisp({ center, size, kind }: { center: Point; size: number; kind: string }) {
  const x = center.x + size * 0.32;
  const y = center.y - size * 0.3;
  return (
    <g data-testid="portal-wisp" data-kind={kind} className="portal-wisp" pointerEvents="none">
      <circle cx={x} cy={y} r={size * 0.24} fill="#9be7ff" opacity={0.35} />
      <circle cx={x} cy={y} r={size * 0.13} fill="#e8fbff" stroke="#5fc9ef" strokeWidth={1.5} />
    </g>
  );
}
