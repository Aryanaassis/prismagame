import { fireEvent, render, screen } from '@testing-library/react';
import { FloatingMenu, placeMenu } from '../FloatingMenu';

describe('menu flutuante junto do mouse (direção do PO)', () => {
  it('abre à direita e abaixo do clique; vira quando não cabe; nunca sai da janela', () => {
    const view = { width: 1000, height: 600 };
    expect(placeMenu({ x: 100, y: 100 }, { width: 200, height: 150 }, view)).toEqual({ x: 108, y: 100 });
    expect(placeMenu({ x: 900, y: 100 }, { width: 200, height: 150 }, view)).toEqual({ x: 692, y: 100 });
    expect(placeMenu({ x: 100, y: 550 }, { width: 200, height: 150 }, view)).toEqual({ x: 108, y: 442 });
    expect(placeMenu({ x: 5, y: 5 }, { width: 2000, height: 2000 }, view)).toEqual({ x: 8, y: 8 });
    // spec 080 FR-002: sem espaço nem à direita nem à esquerda do clique, encosta na borda direita
    expect(placeMenu({ x: 150, y: 100 }, { width: 900, height: 150 }, view)).toEqual({ x: 92, y: 100 });
    // clique no canto inferior direito: inteiro dentro da janela
    expect(placeMenu({ x: 995, y: 595 }, { width: 300, height: 400 }, view)).toEqual({ x: 687, y: 192 });
  });

  it('escolher roda a ação e fecha; Esc e clique fora fecham; item desabilitado não roda', () => {
    const onClose = jest.fn();
    const go = jest.fn();
    const off = jest.fn();
    render(
      <div>
        <p>fora</p>
        <FloatingMenu at={{ x: 10, y: 10 }} title="Bruna" onClose={onClose} items={[{ key: 'a', label: 'Expulsar', danger: true, onSelect: go }, { key: 'b', label: 'Nada', hint: 'x', disabled: true, onSelect: off }]} />
      </div>,
    );
    expect(screen.getByRole('menu', { name: 'Bruna' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Expulsar' })).toHaveFocus();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Expulsar' }));
    expect([go.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 1]);
    fireEvent.click(screen.getByRole('menuitem', { name: /Nada/ }));
    expect(off).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.pointerDown(screen.getByText('fora'));
    fireEvent.pointerDown(screen.getByRole('menuitem', { name: 'Expulsar' }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
