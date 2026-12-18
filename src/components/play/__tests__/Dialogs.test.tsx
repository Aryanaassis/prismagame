import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TalkWindow } from '../TalkWindow';
import { DialogsPanel } from '../../editor/DialogsPanel';
import { freshNodeId, treeOrder } from '@/lib/game-client/dialog-tree';
import type { Catalog, DialogDefData, TalkResultData } from '@/lib/game-client/protocol';

const CATALOG = {
  items: [{ id: 'bread', name: 'Pão', type: 'FOOD', weightGrams: 350, toolTag: null }],
  resources: [], biomes: [], moveTimeMs: 1000,
  economy: { merchants: [{ id: 'orla', name: 'Relicário da Orla', at: { q: 1, r: 0 }, buys: [], sells: [] }] },
} as unknown as Catalog;
const DEF: DialogDefData = {
  id: 'conversa', merchantId: 'orla', title: 'Conversa', active: true, root: 'a',
  nodes: [
    { id: 'a', text: 'Olá.', options: [{ text: 'Trabalho?', next: 'b' }, { text: 'Selos.', check: { skillId: 'mining', min: 100 }, next: 'c', failNext: 'a' }] },
    { id: 'b', text: 'Peles.', options: [{ text: 'Pão?', action: { kind: 'GIVE_ITEM', itemId: 'bread', quantity: 2 }, next: 'a' }] },
    { id: 'c', text: 'Serra.', options: [{ text: 'Volta.', next: 'a' }] },
    { id: 'solta', text: 'Ninguém.', options: [{ text: 'x' }] },
  ],
};

const NEED = { skillId: 'mining', min: 100 };
const FIRST: TalkResultData = { node: { dialogId: 'conversa', nodeId: 'a', text: 'Olá.', options: [{ text: 'Pão?', enabled: true, goesOn: true }, { text: 'Selos.', enabled: false, goesOn: false, need: NEED }, { text: 'Tchau.', enabled: true, goesOn: false }] } };
const AFTER_GIFT: TalkResultData = { node: { dialogId: 'conversa', nodeId: 'fim', text: 'De novo.', options: [{ text: 'Tchau.', enabled: true, goesOn: false }] }, gave: { itemId: 'bread', quantity: 2 } };

describe('diálogo em árvore na tela (spec 082)', () => {
  it('a árvore: ordem da conversa, recuo por nível, cada fala uma vez, a solta no fim', () => {
    expect(treeOrder(DEF).map((r) => [r.node.id, r.depth, r.loose])).toEqual([['a', 0, false], ['b', 1, false], ['c', 1, false], ['solta', 0, true]]);
    expect(freshNodeId(DEF.nodes)).toBe('fala-5');
  });

  it('a conversa: a fala, as respostas, o presente avisado e o fim fecha a janela', async () => {
    const talk = jest.fn(async (_id: string, answer?: { nodeId: string; option: number }): Promise<TalkResultData | null> => (answer ? (answer.nodeId === 'a' ? AFTER_GIFT : { node: null }) : FIRST));
    const onClose = jest.fn();
    render(<TalkWindow merchantId="orla" merchantName="Relicário da Orla" catalog={CATALOG} loadDialogs={async () => [{ id: 'conversa', title: 'Conversa', merchantId: 'orla' }, { id: 'outra', title: 'Outra', merchantId: 'serra' }]} talk={talk} onClose={onClose} />);
    const box = await screen.findByRole('dialog', { name: 'Conversa: Relicário da Orla' });
    expect(await within(box).findByText('Olá.')).toBeInTheDocument();
    expect(within(box).getByRole('button', { name: /Selos\..*pede Mineração 10,0/ })).toBeDisabled();
    fireEvent.click(within(box).getByRole('button', { name: /Pão\?/ }));
    expect(await within(box).findByRole('status')).toHaveTextContent('Recebeu 2 Pão.');
    expect(talk).toHaveBeenLastCalledWith('conversa', { nodeId: 'a', option: 0 });
    fireEvent.click(within(box).getByRole('button', { name: /Tchau/ }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('o editor: a árvore com a fala solta marcada; nova fala ligada à resposta; grava inteiro', async () => {
    const onSave = jest.fn(async () => true);
    render(<DialogsPanel catalog={CATALOG} dialogs={[DEF]} quests={[]} load={async () => undefined} loadQuests={async () => undefined} onSave={onSave} />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar Conversa' }));
    const tree = screen.getByRole('list', { name: 'Árvore da conversa' });
    expect(within(tree).getAllByRole('listitem', { name: /^Fala / }).map((li) => li.getAttribute('aria-label'))).toEqual(['Fala a', 'Fala b', 'Fala c', 'Fala solta']);
    expect(within(tree).getByText(/solta: nenhuma resposta leva até aqui/)).toBeInTheDocument();
    const c = within(tree).getByRole('listitem', { name: 'Fala c' });
    fireEvent.click(within(c).getByRole('button', { name: 'Nova fala depois desta resposta' }));
    expect(within(tree).getByRole('listitem', { name: 'Fala fala-5' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Gravar conversa' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const saved = (onSave.mock.calls[0] as unknown as [DialogDefData])[0];
    expect(saved.nodes.find((n) => n.id === 'c')?.options[0]).toEqual({ text: 'Volta.', next: 'fala-5' });
    expect(saved.nodes.at(-1)).toEqual({ id: 'fala-5', text: '', options: [{ text: 'Até logo.' }] });
  });
});
