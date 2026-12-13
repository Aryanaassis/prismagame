import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ClanScreen } from '../ClanScreen';
import type { ClanPublicData, ClanScreenData } from '@/lib/game-client/protocol';

const NONE: ClanScreenData = { clan: null, rankId: null, invitations: [{ clanId: 'k2', name: 'Arqueiros', tag: 'ARQ' }], application: null };
const ORLA: ClanScreenData = {
  rankId: 0,
  invitations: [],
  application: null,
  clan: {
    id: 'k1',
    name: 'Guardiões da Orla',
    tag: 'ORLA',
    description: 'Protegemos a orla',
    motd: '',
    createdAt: 0,
    ranks: [
      { id: 0, name: 'Líder', perms: 511 },
      { id: 1, name: 'Oficial', perms: 15 },
      { id: 2, name: 'Membro', perms: 0 },
    ],
    defaultRank: 2,
    members: [
      { characterId: 'eu', name: 'Aventureira', rankId: 0, joinedAt: 0, isOnline: true, busy: false },
      { characterId: 'b', name: 'Bruna', rankId: 2, joinedAt: 0, isOnline: false, busy: false },
    ],
    invites: [{ characterId: 'c', name: 'Caio' }],
    recruiting: false,
    internalText: '',
    applications: [],
    circulars: [],
    treasury: 0,
    arrears: 0,
    treasuryLog: [],
    relations: [],
  },
};

function setup(data: ClanScreenData, clans: readonly ClanPublicData[] = []) {
  const load = jest.fn(async () => data);
  const browse = jest.fn(async () => ({ clans, total: clans.length }));
  const act = jest.fn(async () => undefined);
  const view = render(<ClanScreen me="eu" load={load} browse={browse} act={act} reloadKey={0} />);
  return { load, browse, act, view };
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
    // clicar no membro abre o menu flutuante no ponto do clique
    fireEvent.click(within(list).getByRole('button', { name: 'Membro Aventureira' }), { clientX: 50, clientY: 60 });
    expect(screen.getByText('Nenhuma ação para você aqui.')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(within(list).getByRole('button', { name: 'Membro Bruna' }), { clientX: 50, clientY: 60 });
    const menu = screen.getByRole('menu', { name: 'Bruna' });
    expect(within(menu).getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Tornar Oficial', 'Expulsar', 'Passar liderança']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Tornar Oficial' }));
    expect(run).toHaveBeenCalledWith('manage', { characterId: 'b', action: 'SET_RANK', rankId: 1 });
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(within(list).getByRole('button', { name: 'Membro Bruna' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Expulsar' }));
    expect(run).toHaveBeenCalledWith('manage', { characterId: 'b', action: 'KICK' });
    fireEvent.change(screen.getByLabelText('Nome do personagem'), { target: { value: 'Caio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Convidar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('invite', { name: 'Caio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(run).toHaveBeenCalledWith('cancel-invite', { characterId: 'c' });
  });

  it('Membro sozinho: sem editar, sem convidar; sair desfaz; carregando antes da resposta', async () => {
    const solo: ClanScreenData = { ...ORLA, rankId: 2, clan: { ...ORLA.clan!, motd: 'Oi', members: [ORLA.clan!.members[0]!] } };
    const { view } = setup(solo);
    expect(screen.getByText('Carregando o clã…')).toBeInTheDocument();
    await screen.findByText('Oi');
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sair e desfazer o clã' })).toBeInTheDocument();
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Membros (1)' }));
    });
    expect(screen.queryByLabelText('Nome do personagem')).toBeNull();
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Ranks' }));
    });
    expect(screen.getByText('Só quem tem “Gerir ranks” muda a hierarquia.')).toBeInTheDocument();
    view.unmount();
  });

  // Orçamento folgado: sob carga da máquina inteira o render deste formulário já levou 5,2 s (diário, 2026-12-10).
  it('Ranks (spec 022): o Líder renomeia, marca permissões, reordena, cria e apaga, e salva a lista de baixo', async () => {
    const { act: run } = setup(ORLA);
    await screen.findByText('Protegemos a orla');
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Ranks' }));
    });
    expect(within(screen.getByRole('list', { name: 'Hierarquia' })).getByText('Líder · tudo')).toBeInTheDocument();
    const oficial = screen.getByRole('group', { name: 'Rank Oficial' });
    fireEvent.change(within(oficial).getByLabelText('Nome do rank'), { target: { value: 'Capitão' } });
    fireEvent.click(within(screen.getByRole('group', { name: 'Rank Capitão' })).getByLabelText('Diplomacia'));
    fireEvent.click(screen.getByRole('button', { name: 'Novo rank' }));
    fireEvent.change(within(screen.getByRole('group', { name: 'Rank Novo rank' })).getByLabelText('Nome do rank'), { target: { value: 'Recrutador' } });
    fireEvent.click(within(screen.getByRole('group', { name: 'Rank Recrutador' })).getByLabelText('Convidar'));
    fireEvent.click(within(screen.getByRole('group', { name: 'Rank Recrutador' })).getByRole('button', { name: 'Subir' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Rank Capitão' })).getByRole('button', { name: 'Subir' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Rank Membro' })).getByRole('button', { name: 'Descer' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Rank Capitão' })).getByLabelText('Expulsar'));
    fireEvent.click(screen.getByRole('button', { name: 'Novo rank' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Rank Novo rank' })).getByRole('button', { name: 'Apagar rank' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar ranks' }));
    await waitFor(() =>
      expect(run).toHaveBeenCalledWith('ranks', {
        ranks: [
          { id: 1, name: 'Capitão', perms: 75 },
          { name: 'Recrutador', perms: 1 },
          { id: 2, name: 'Membro', perms: 0 },
        ],
      }),
    );
  }, 20000);

  it('recrutamento (spec 022 I2): sem clã, candidatar-se a clã aberto e retirar candidatura', async () => {
    const aberto: ClanPublicData = { id: 'k1', name: 'Orla', tag: 'ORLA', description: '', recruiting: true, memberCount: 3, leader: 'Ana', createdAt: 0 };
    const fechado: ClanPublicData = { id: 'k2', name: 'Fechado', tag: 'FCH', description: '', recruiting: false, memberCount: 1, leader: 'Bia', createdAt: 0 };
    const { act: run, view } = setup({ clan: null, rankId: null, invitations: [], application: null }, [aberto, fechado]);
    await screen.findByText('[ORLA] Orla · 3 membros');
    expect(screen.queryByText(/Fechado/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Candidatar-se' }));
    fireEvent.change(screen.getByLabelText('Recado da candidatura'), { target: { value: 'Quero ajudar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar candidatura' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('apply', { clanId: 'k1', message: 'Quero ajudar' }));
    view.unmount();

    const withApp = setup({ clan: null, rankId: null, invitations: [], application: { clanId: 'k1', name: 'Orla', tag: 'ORLA', message: 'Quero ajudar' } });
    await screen.findByText('Candidatura enviada a [ORLA] Orla');
    fireEvent.click(screen.getByRole('button', { name: 'Retirar' }));
    await waitFor(() => expect(withApp.act).toHaveBeenCalledWith('withdraw', undefined));
  });

  it('recrutamento (spec 022 I2): interruptor, texto interno e aba Candidaturas com e sem permissão', async () => {
    const comApps: ClanScreenData = {
      ...ORLA,
      clan: { ...ORLA.clan!, internalText: 'Ponto no rio', applications: [{ characterId: 'd', name: 'Davi', message: 'Sou lenhador', at: 0 }] },
    };
    const { act: run, view } = setup(comApps);
    await screen.findByText('Ponto no rio');
    fireEvent.click(screen.getByLabelText('Aberto a candidaturas'));
    await waitFor(() => expect(run).toHaveBeenCalledWith('recruitment', { open: true }));
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Candidaturas (1)' }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Candidatura Davi' }), { clientX: 40, clientY: 50 });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Aceitar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('application', { characterId: 'd', accept: true }));
    view.unmount();

    // sem permissão: vê a lista mas não tem menu nem interruptor
    const member = setup({ ...comApps, rankId: 2 });
    await screen.findByText('Ponto no rio');
    expect(screen.queryByLabelText('Aberto a candidaturas')).toBeNull();
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Candidaturas (1)' }));
    });
    expect(screen.getByText('Davi')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Candidatura Davi' })).toBeNull();
    member.view.unmount();
  });

  it('circulares (spec 022 I3): quem tem permissão envia; todos leem a caixa', async () => {
    const comCirc: ClanScreenData = {
      ...ORLA,
      clan: { ...ORLA.clan!, circulars: [{ id: 1, authorId: 'eu', authorName: 'Aventureira', body: 'Reunião às 20h', at: 0 }] },
    };
    const { act: run, view } = setup(comCirc);
    await screen.findByText('Protegemos a orla');
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Circulares' }));
    });
    expect(screen.getByText('Reunião às 20h')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Texto da circular'), { target: { value: 'Caçada amanhã' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar circular' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('circular', { body: 'Caçada amanhã' }));
    view.unmount();

    const member = setup({ ...comCirc, rankId: 2 });
    await screen.findByText('Protegemos a orla');
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Circulares' }));
    });
    expect(screen.getByText('Reunião às 20h')).toBeInTheDocument();
    expect(screen.queryByLabelText('Texto da circular')).toBeNull();
    member.view.unmount();
  });

  it('tesouraria (spec 022 I4): saldo, atraso, depósito, saque com permissão e extrato', async () => {
    const comTes: ClanScreenData = {
      ...ORLA,
      clan: { ...ORLA.clan!, treasury: 80, arrears: 40, treasuryLog: [{ id: 1, kind: 'DEPOSIT', delta: 80, characterId: 'eu', characterName: 'Aventureira', at: 0 }] },
    };
    const { act: run, view } = setup(comTes);
    await screen.findByText('Protegemos a orla');
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Tesouraria' }));
    });
    expect(screen.getByText('Tesouraria: 80 moedas')).toBeInTheDocument();
    expect(screen.getByText(/Em atraso: 40 moedas/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Valor do depósito'), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Depositar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('deposit', { amount: 50 }));
    fireEvent.change(screen.getByLabelText('Valor do saque'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sacar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('withdraw-treasury', { characterId: 'eu', amount: 20 }));
    view.unmount();

    const member = setup({ ...comTes, rankId: 2 });
    await screen.findByText('Protegemos a orla');
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Tesouraria' }));
    });
    expect(screen.queryByLabelText('Valor do saque')).toBeNull();
    member.view.unmount();
  });

  it('diplomacia (spec 022 I5): propor, aceitar e encerrar relação com permissão DIPLOMACY', async () => {
    const outro: ClanPublicData = { id: 'k2', name: 'Arqueiros', tag: 'ARQ', description: '', recruiting: true, memberCount: 2, leader: 'Bia', createdAt: 0 };
    const comRel: ClanScreenData = {
      ...ORLA,
      clan: { ...ORLA.clan!, relations: [{ clanId: 'k2', name: 'Arqueiros', tag: 'ARQ', kind: 'ALLY', status: 'PENDING', proposedByMe: false, updatedAt: 0 }] },
    };
    const { act: run, view } = setup(comRel, [outro]);
    await screen.findByText('Protegemos a orla');
    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Diplomacia' }));
    });
    expect(screen.getByText('[ARQ] Arqueiros · Aliança (pendente)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Aceitar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('diplomacy-accept', { clanId: 'k2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('diplomacy-end', { clanId: 'k2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(run).toHaveBeenCalledWith('diplomacy', { clanId: 'k2', kind: 'ALLY' }));
    view.unmount();
  });
});
