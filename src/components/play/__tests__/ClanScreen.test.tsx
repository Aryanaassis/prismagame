import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ClanScreen } from '../ClanScreen';
import type { ClanScreenData } from '@/lib/game-client/protocol';

const NONE: ClanScreenData = { clan: null, rank: null, invitations: [{ clanId: 'k2', name: 'Arqueiros', tag: 'ARQ' }] };
const ORLA: ClanScreenData = {
  rank: 'LEADER',
  invitations: [],
  clan: {
    id: 'k1',
    name: 'Guardiões da Orla',
    tag: 'ORLA',
    description: 'Protegemos a orla',
    motd: '',
    createdAt: 0,
    members: [
      { characterId: 'eu', name: 'Aventureira', rank: 'LEADER', joinedAt: 0, isOnline: true, busy: false },
      { characterId: 'b', name: 'Bruna', rank: 'MEMBER', joinedAt: 0, isOnline: false, busy: false },
    ],
    invites: [{ characterId: 'c', name: 'Caio' }],
  },
};

function setup(data: ClanScreenData) {
  const load = jest.fn(async () => data);
  const act = jest.fn(async () => undefined);
  const view = render(<ClanScreen me="eu" load={load} act={act} reloadKey={0} />);
  return { load, act, view };
}

describe('ClanScreen (spec 021 FR-005)', () => {
  it('sem clã: aceitar ou recusar convites e fundar com nome e tag (tag em maiúsculas)', async () => {
    const { act: run, load } = setup(NONE);
    await screen.findByText('[ARQ] Arqueiros');
    fireEvent.click(screen.getByRole('button', { name: 'Aceitar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('accept', { clanId: 'k2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recusar' }));
    expect(run).toHaveBeenCalledWith('decline', { clanId: 'k2' });
    const found = screen.getByRole('button', { name: 'Fundar · 100 moedas' });
    expect(found).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nome do clã'), { target: { value: 'Guardiões da Orla' } });
    fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'orla' } });
    fireEvent.click(found);
    await waitFor(() => expect(run).toHaveBeenCalledWith('found', { name: 'Guardiões da Orla', tag: 'ORLA' }));
    // cada comando relê a tela
    await waitFor(() => expect(load.mock.calls.length).toBeGreaterThanOrEqual(3));
  });

  it('Líder: descrição, membros com status e gestão, convidar e cancelar convite, sair', async () => {
    const { act: run } = setup(ORLA);
    await screen.findByText('Protegemos a orla');
    fireEvent.click(screen.getByRole('button', { name: 'Editar Mensagem do Dia' }));
    fireEvent.change(screen.getByLabelText('Mensagem do Dia'), { target: { value: 'Caçada às 20 h' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('texts', { motd: 'Caçada às 20 h' }));
    fireEvent.click(screen.getByRole('button', { name: 'Editar Descrição' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sair do clã' }));
    expect(run).toHaveBeenCalledWith('leave', undefined);
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Membros (2)' }));
    });
    const list = screen.getByRole('list', { name: 'Membros' });
    expect(within(list).getByText('Offline · desde 01/01/1970')).toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: /Aventureira/ })).toBeNull();
    fireEvent.click(within(list).getByRole('button', { name: 'Promover Bruna' }));
    expect(run).toHaveBeenCalledWith('manage', { characterId: 'b', action: 'PROMOTE' });
    fireEvent.change(screen.getByLabelText('Nome do personagem'), { target: { value: 'Caio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Convidar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('invite', { name: 'Caio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(run).toHaveBeenCalledWith('cancel-invite', { characterId: 'c' });
  });

  it('Membro sozinho: sem editar, sem convidar; sair desfaz; carregando antes da resposta', async () => {
    const solo: ClanScreenData = { ...ORLA, rank: 'MEMBER', clan: { ...ORLA.clan!, motd: 'Oi', members: [ORLA.clan!.members[0]!] } };
    const { view } = setup(solo);
    expect(screen.getByText('Carregando o clã…')).toBeInTheDocument();
    await screen.findByText('Oi');
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sair e desfazer o clã' })).toBeInTheDocument();
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Membros (1)' }));
    });
    expect(screen.queryByLabelText('Nome do personagem')).toBeNull();
    view.unmount();
  });
});
