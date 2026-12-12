import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MagicScreen } from '../MagicScreen';
import type { MagicScreenData } from '@/lib/game-client/protocol';

const EMPTY_DATA: MagicScreenData = {
  health: { current: 100, max: 100 },
  grimoires: [
    { id: 'verdant', name: 'Grimório da Selva', biomes: ['FOREST'], fragmentItemId: 'grimoire-frag-verdant', fragmentsHave: 3, fragmentsRequired: 3, unlocked: false, spellIds: ['thorn-lash'] },
  ],
  tomes: [
    { id: 'wilds', name: 'Tomo das Terras Selvagens', requiredGrimoires: ['verdant', 'mire'], unlocked: false, canBind: false, spellIds: ['wild-surge'] },
  ],
  supreme: { unlocked: false, canAwaken: false, spellIds: ['world-sunder'] },
  spells: [
    { id: 'thorn-lash', name: 'Chicote de Espinhos', tier: 'grimoire', description: 'Raízes vivas.', learned: false, skillValue: 0, baseHealthCost: 12, effectiveHealthCost: 12, statDrain: null, basePower: 24 },
  ],
  mitigations: [
    { itemId: 'siphon-elixir', name: 'Elixir de Sifão', quantity: 2, healthReduction: 0.5, blocksStatDrain: false },
  ],
  drains: [],
};

describe('MagicScreen (spec 046)', () => {
  it('inicia sem magias conhecidas e permite montar grimório quando há fragmentos', async () => {
    const assembleGrimoire = jest.fn().mockResolvedValue(true);
    render(
      <MagicScreen
        load={jest.fn().mockResolvedValue(EMPTY_DATA)}
        assembleGrimoire={assembleGrimoire}
        bindTome={jest.fn().mockResolvedValue(false)}
        awakenSupreme={jest.fn().mockResolvedValue(false)}
        castSpell={jest.fn().mockResolvedValue(null)}
      />,
    );
    await waitFor(() => expect(screen.getByText(/não conhece nenhuma magia/i)).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Grimórios/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Montar' }));
    await waitFor(() => expect(assembleGrimoire).toHaveBeenCalledWith('verdant'));
  });

  it('conjura magia aprendida com contrapeso selecionado e exibe resultado', async () => {
    const learnedData: MagicScreenData = {
      ...EMPTY_DATA,
      spells: [{ ...EMPTY_DATA.spells[0]!, learned: true, skillValue: 100 }],
    };
    const castSpell = jest.fn().mockResolvedValue({
      spellId: 'thorn-lash', power: 26, healthDrained: 6, healthRemaining: 94, statDrain: null, skillGain: 10,
    });
    render(
      <MagicScreen
        load={jest.fn().mockResolvedValue(learnedData)}
        assembleGrimoire={jest.fn()}
        bindTome={jest.fn()}
        awakenSupreme={jest.fn()}
        castSpell={castSpell}
      />,
    );
    await waitFor(() => expect(screen.getByText('Chicote de Espinhos')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Elixir de Sifão/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar' }));
    await waitFor(() => expect(castSpell).toHaveBeenCalledWith('thorn-lash', 'siphon-elixir'));
    expect(screen.getByRole('status')).toHaveTextContent(/poder 26/i);
  });
});
