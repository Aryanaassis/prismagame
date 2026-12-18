import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { JournalScreen } from '../JournalScreen';
import { QuestsPanel as EditorQuests } from '@/components/editor/QuestsPanel';
import { createEditorApi, createGameApi, type FetchLike } from '@/lib/game-client/api';
import { journalEntry } from '@/lib/game-client/journal';
import type { Catalog, QuestBoardData, QuestDefData } from '@/lib/game-client/protocol';

const CATALOG = {
  items: [{ id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null }],
  resources: [{ id: 'wood', itemId: 'wood', requiredSkillId: 'woodcutting', requiredToolTag: 'axe' }], biomes: [], moveTimeMs: 1, creatures: [{ id: 'wild-boar', name: 'Javali' }],
  economy: { feeRate: 0.05, tradeMs: 1, restockMs: 1, merchants: [{ id: 'orla', name: 'Relicário da Orla', at: { q: 20, r: 18 }, buys: [], sells: [] }] },
} as unknown as Catalog;
const QUEST: QuestDefData = { id: 'lenha', title: 'Lenha', intro: 'Traga lenha.', active: true, trigger: { kind: 'TALK', merchantId: 'orla' }, conditions: [], objectives: [{ kind: 'FETCH', itemId: 'wood', quantity: 3 }, { kind: 'TALK', merchantId: 'orla' }], rewards: { coins: 30 } };
const BOARD: QuestBoardData = {
  active: [{ quest: QUEST, step: 0, count: 0, ready: true }],
  available: [{ quest: { ...QUEST, id: 'longe', title: 'Longe' }, block: 'NOT_AT_TRIGGER' }, { quest: { ...QUEST, id: 'aqui', title: 'Aqui' }, block: null }],
  done: [{ id: 'velha', title: 'Velha' }],
};

type Draft = { id: string; objectives: readonly Kinded[]; conditions: unknown[]; coins: string; items: unknown[] };
type Kinded = { kind: string };
const TWO_WOOD = { inventory: { wood: 2 } };
const NO_ITEMS = { inventory: {} };
const EMPTY_BOARD: QuestBoardData = { available: [], active: [], done: [] };
const PAYLOAD = { questId: 'lenha', title: 'Lenha', change: 'COMPLETED' };
const DONE_EVENT = { eventId: 1, type: 'QUEST_CHANGED' as const, characterId: 'c1', jobId: 'j', occurredAt: 0, payload: PAYLOAD };
const OK = { ok: true, status: 200, text: async () => '{}' } as unknown as Response;
const recorder = (calls: string[]): FetchLike => async (url, init) => { calls.push(`${init?.method} ${url}`); return OK; };

describe('missões do jogador (spec 078)', () => {
  it('a aba Missões do Diário: em curso com o objetivo da vez, disponíveis com onde aceitar, concluídas', async () => {
    const act_ = jest.fn(async () => undefined);
    const load = jest.fn(async () => BOARD);
    render(<JournalScreen entries={[]} quests={{ load, act: act_, character: TWO_WOOD, catalog: CATALOG }} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Missões' }));
    const active = await screen.findByRole('listitem', { name: 'Em curso: Lenha' });
    expect(active).toHaveTextContent('Leve 3 Madeira · 2/3');
    expect(active).toHaveTextContent('Recompensa: 30 moedas');
    await act(async () => { fireEvent.click(within(active).getByRole('button', { name: 'Avançar: Lenha' })); });
    expect(act_).toHaveBeenCalledWith('lenha', 'advance');
    await act(async () => { fireEvent.click(within(active).getByRole('button', { name: 'Desistir' })); });
    expect(act_).toHaveBeenLastCalledWith('lenha', 'abandon');
    const far = screen.getByRole('listitem', { name: 'Disponível: Longe' });
    expect(far).toHaveTextContent('Aceite com o Relicário da Orla');
    expect(within(far).getByRole('button', { name: 'Aceitar: Longe' })).toBeDisabled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Aceitar: Aqui' })); });
    expect(act_).toHaveBeenLastCalledWith('aqui', 'accept');
    expect(screen.getByText('Concluídas: Velha')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('quadro vazio; sem missões no servidor, o Diário fica como era', async () => {
    const { unmount } = render(<JournalScreen entries={[]} quests={{ load: async () => EMPTY_BOARD, act: jest.fn(), character: NO_ITEMS, catalog: null }} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Missões' }));
    expect(await screen.findByText('Nenhuma missão em curso.')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma por agora.')).toBeInTheDocument();
    unmount();
    render(<JournalScreen entries={[]} />);
    expect(screen.queryByRole('tab', { name: 'Missões' })).toBeNull();
  });

  it('o diário conta a missão concluída; a API chama as rotas', async () => {
    expect(journalEntry(DONE_EVENT, null)).toMatchObject({ text: 'Missão concluída: Lenha', notify: true });
    const calls: string[] = [];
    const fetchImpl = recorder(calls);
    await createGameApi(fetchImpl).quests!('c1');
    await createGameApi(fetchImpl).questAction!('c1', 'lenha', 'advance');
    await createEditorApi(fetchImpl).listQuests!();
    await createEditorApi(fetchImpl).saveQuest!('lenha', { ...QUEST, id: undefined } as never);
    expect(calls).toEqual(['GET /v1/characters/c1/quests', 'POST /v1/characters/c1/quests/lenha/advance', 'GET /v1/admin/quests', 'PUT /v1/admin/quests/lenha']);
  });
});

describe('construtor de missões do Guardião (spec 078)', () => {
  it('lista, cria uma missão nova pelo formulário e edita uma existente', async () => {
    const load = jest.fn(async () => undefined);
    const onSave = jest.fn(async () => true);
    render(<EditorQuests catalog={CATALOG} quests={[QUEST]} load={load} onSave={onSave} />);
    expect(load).toHaveBeenCalled();
    expect(screen.getByRole('list', { name: 'Missões do mundo' })).toHaveTextContent('Leve 3 Madeira → Fale com o Relicário da Orla');
    fireEvent.click(screen.getByRole('button', { name: 'Nova missão' }));
    fireEvent.change(screen.getByLabelText('Id da missão'), { target: { value: 'javalis' } });
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Javalis' } });
    fireEvent.change(screen.getByLabelText('Relicário do gatilho'), { target: { value: 'orla' } });
    fireEvent.change(screen.getByLabelText('Tipo de objetivo'), { target: { value: 'KILL' } });
    fireEvent.change(screen.getByLabelText('Alvo do objetivo'), { target: { value: 'wild-boar' } });
    fireEvent.change(screen.getByLabelText('Quantidade'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Objetivo' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Subir objetivo' })[1]!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Remover objetivo' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Condição' }));
    fireEvent.change(screen.getByLabelText('Alvo da condição'), { target: { value: 'woodcutting' } });
    fireEvent.change(screen.getByLabelText('Pontos mínimos'), { target: { value: '10,0' } });
    fireEvent.change(screen.getByLabelText('Moedas'), { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: 'Item' }));
    fireEvent.change(screen.getByLabelText('Item da recompensa'), { target: { value: 'wood' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Gravar missão' })); });
    const draft = (onSave.mock.calls[0] as unknown as [Draft])[0];
    expect(draft).toMatchObject({ id: 'javalis', coins: '40', conditions: [{ kind: 'SKILL', ref: 'woodcutting', amount: '10,0' }], items: [{ itemId: 'wood', quantity: '1' }] });
    expect(draft.objectives.map((o) => o.kind)).toEqual(['KILL']);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Lenha' }));
    expect(screen.getByLabelText('Id da missão')).toBeDisabled();
    expect(screen.getByLabelText('Título')).toHaveValue('Lenha');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('button', { name: 'Nova missão' })).toBeInTheDocument();
  });
});
