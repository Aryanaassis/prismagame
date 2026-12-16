import { render, screen } from '@testing-library/react';
import Home from '../page';

describe('página inicial', () => {
  it('"Entrar no Mundo" leva ao jogo autoritativo (/play), não ao protótipo single-player', () => {
    render(<Home />);
    expect(screen.getByRole('link', { name: /entrar no mundo/i })).toHaveAttribute('href', '/play');
  });

  it('o protótipo legado (/game) continua acessível, mas marcado como protótipo (DEC-16)', () => {
    render(<Home />);
    expect(screen.getByRole('link', { name: /protótipo/i })).toHaveAttribute('href', '/game');
  });

  it('sem números de vitrine inventados (sprites, resolução) que não dizem nada do jogo', () => {
    render(<Home />);
    expect(screen.queryByText(/Sistema de Sprites Iniciado/i)).toBeNull();
    expect(screen.queryByText(/Sprites Criados/i)).toBeNull();
  });
});
