import { fireEvent, render, screen } from '@testing-library/react';
import { HexShapePicker } from '../HexShapePicker';
import { SHAPE_PRESETS } from '@/lib/game-client/build-view';

describe('HexShapePicker (spec 045)', () => {
  it('permite escolher presets, girar 60° e alternar qualquer face individual', () => {
    const onChange = jest.fn();
    const onConfirm = jest.fn();
    render(<HexShapePicker kind="wall" mask={SHAPE_PRESETS.SINGLE} currentMask={0} onChange={onChange} onConfirm={onConfirm} />);

    fireEvent.click(screen.getByRole('button', { name: 'Metade' }));
    expect(onChange).toHaveBeenCalledWith(SHAPE_PRESETS.HALF);

    fireEvent.click(screen.getByRole('button', { name: 'Girar formato' }));
    expect(onChange).toHaveBeenCalledWith(0b000010);

    fireEvent.click(screen.getByRole('button', { name: 'Face N' }));
    expect(onChange).toHaveBeenCalledWith(0b010001);

    fireEvent.click(screen.getByRole('button', { name: 'Construir' }));
    expect(onConfirm).toHaveBeenCalledWith(SHAPE_PRESETS.SINGLE);
  });

  it('funciona no modo piso com setores clicáveis e desabilita Construir se não há setores novos', () => {
    const onChange = jest.fn();
    const onConfirm = jest.fn();
    render(<HexShapePicker kind="floor" mask={SHAPE_PRESETS.HALF} currentMask={SHAPE_PRESETS.HALF} onChange={onChange} onConfirm={onConfirm} />);

    expect(screen.getByRole('button', { name: 'Construir' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Setor N' }));
    expect(onChange).toHaveBeenCalledWith(SHAPE_PRESETS.HALF | 0b010000);
  });

  it('desmonta só o que já está construído no formato escolhido (spec 049 FR-002)', () => {
    const onDismantle = jest.fn();
    render(<HexShapePicker kind="wall" mask={SHAPE_PRESETS.FULL} currentMask={SHAPE_PRESETS.HALF} onChange={jest.fn()} onConfirm={jest.fn()} onDismantle={onDismantle} />);
    const button = screen.getByRole('button', { name: 'Desmontar 3 faces' });
    fireEvent.click(button);
    expect(onDismantle).toHaveBeenCalledWith(SHAPE_PRESETS.HALF);
  });

  it('sem nada construído no formato, Desmontar fica desabilitado; sem onDismantle, nem aparece', () => {
    const { rerender } = render(<HexShapePicker kind="floor" mask={0b111000} currentMask={0b000111} onChange={jest.fn()} onConfirm={jest.fn()} onDismantle={jest.fn()} />);
    expect(screen.getByRole('button', { name: /^Desmontar/ })).toBeDisabled();
    rerender(<HexShapePicker kind="floor" mask={0b111000} currentMask={0b000111} onChange={jest.fn()} onConfirm={jest.fn()} />);
    expect(screen.queryByRole('button', { name: /^Desmontar/ })).toBeNull();
  });

  it('mostra o custo e o tempo da escolha e inativa Construir com o motivo (spec 050 FR-003)', () => {
    const quote = (m: number) => (m === SHAPE_PRESETS.SINGLE ? { materials: '1 Madeira', time: '0,9 s' } : { materials: '2 Madeira', time: '2,7 s', hint: 'Faltam materiais.' });
    const { rerender } = render(<HexShapePicker kind="wall" mask={SHAPE_PRESETS.SINGLE} currentMask={0} onChange={jest.fn()} onConfirm={jest.fn()} quote={quote} />);
    expect(screen.getByText('1 Madeira · 0,9 s')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Construir' })).toBeEnabled();
    rerender(<HexShapePicker kind="wall" mask={SHAPE_PRESETS.HALF} currentMask={0} onChange={jest.fn()} onConfirm={jest.fn()} quote={quote} />);
    expect(screen.getByText('2 Madeira · 2,7 s')).toBeInTheDocument();
    expect(screen.getByText('Faltam materiais.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Construir' })).toBeDisabled();
  });
});

