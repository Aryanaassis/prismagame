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
});
