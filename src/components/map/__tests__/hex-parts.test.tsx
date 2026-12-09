import { render, screen } from '@testing-library/react';
import { CoordLabel, PlayerMarker, formatCoord } from '../hex-parts';

describe('peças dos mapas', () => {
  it('formatCoord usa o sinal de menos tipográfico (Cap. III 2.1: "Q 3, R −2")', () => {
    expect(formatCoord({ q: 3, r: -2 })).toBe('Q 3, R \u22122');
    expect(formatCoord({ q: 0, r: 0 })).toBe('Q 0, R 0');
  });

  it('o marcador do personagem nunca fica menor que 7 px na tela', () => {
    const { rerender } = render(
      <svg>
        <PlayerMarker center={{ x: 0, y: 0 }} size={28} k={1} />
      </svg>,
    );
    expect(Number(screen.getByTestId('player-marker').getAttribute('r'))).toBeCloseTo(28 / 3, 6);
    rerender(
      <svg>
        <PlayerMarker center={{ x: 0, y: 0 }} size={28} k={0.5} />
      </svg>,
    );
    // 9,33 de mundo × 0,5 = 4,7 px seria pequeno demais: fica 7 / 0,5 = 14 de mundo
    expect(Number(screen.getByTestId('player-marker').getAttribute('r'))).toBe(14);
  });

  it('CoordLabel escreve "q,r"', () => {
    const { container } = render(
      <svg>
        <CoordLabel center={{ x: 0, y: 0 }} size={20} coord={{ q: -3, r: 4 }} ink="#000" />
      </svg>,
    );
    expect(container.querySelector('text')?.textContent).toBe('-3,4');
  });
});
