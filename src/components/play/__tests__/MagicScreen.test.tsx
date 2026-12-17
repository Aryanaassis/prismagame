import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { spellPriceText } from '@/lib/game-client/magic-view';
import { MagicScreen } from '../MagicScreen';
import { SpellChoice } from '../SpellChoice';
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
    fireEvent.click(screen.getByRole('button', { name: 'Treinar' }));
    await waitFor(() => expect(castSpell).toHaveBeenCalledWith('thorn-lash', 'siphon-elixir'));
    expect(screen.getByRole('status')).toHaveTextContent(/poder 26/i);
  });
});

describe('magia na caçada (spec 060)', () => {
  const tome = { ...EMPTY_DATA.spells[0]!, id: 'living-fortress', name: 'Bastião Vivo', tier: 'TOME', learned: true, effectiveHealthCost: 22, statDrain: { stat: 'constitution', amount: 1, permanent: false, durationMs: 300_000 }, fragmentItemId: 'f', fragmentsHave: 2 };
  const seal = { itemId: 'preservation-seal', name: 'Selo de Preservação', quantity: 1, healthReduction: 0.25, blocksStatDrain: true };
  const data: MagicScreenData = { ...EMPTY_DATA, spells: [tome, { ...tome, id: 'seca', name: 'Sem fragmento', fragmentsHave: 0 }], mitigations: [seal] };

  it('escolhe a magia e a contramedida e mostra o preço; magia sem fragmento não se escolhe', async () => {
    const onCast = jest.fn();
    const { rerender } = render(<SpellChoice load={async () => data} cast={null} onCast={onCast} />);
    fireEvent.change(await screen.findByLabelText('Magia da caçada'), { target: { value: 'living-fortress' } });
    expect(onCast).toHaveBeenCalledWith({ spellId: 'living-fortress' });
    expect(screen.getByRole('option', { name: /Sem fragmento/ })).toBeDisabled();
    rerender(<SpellChoice load={async () => data} cast={{ spellId: 'living-fortress' }} onCast={onCast} />);
    expect(screen.getByText('Custa 22 de vida, 1 fragmento e 1 de Constituição por 5 min')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('group', { name: 'Contramedida' })).getByRole('button', { name: /^Selo de Preservação/ }));
    expect(onCast).toHaveBeenLastCalledWith({ spellId: 'living-fortress', mitigationItemId: 'preservation-seal' });
    expect(spellPriceText(tome, seal)).toBe('Custa 17 de vida, 1 fragmento e 1 Selo de Preservação');
    // a mana paga até metade, depois da contramedida (spec 073)
    expect(spellPriceText(tome, seal, { current: 100, max: 100, share: 0.5 })).toBe('Custa 9 de vida, 8 de mana, 1 fragmento e 1 Selo de Preservação');
  });

  it('quem não conhece magia não vê a escolha', async () => {
    const load = jest.fn(async () => EMPTY_DATA);
    render(<SpellChoice load={load} cast={null} onCast={jest.fn()} />);
    await waitFor(() => expect(load).toHaveBeenCalled());
    expect(screen.queryByLabelText('Magia da caçada')).toBeNull();
  });
});
