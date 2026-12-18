import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import { FriendsPanel, MailPanel } from '../MailFriends';
import { PlayScreen } from '../PlayScreen';
import { useSocial } from '@/hooks/useSocial';
import { journalEntry } from '@/lib/game-client/journal';
import type { GameApi } from '@/lib/game-client/api';
import type { FriendsData, MailboxData } from '@/lib/game-client/protocol';
import { CATALOG, HERO, VIEW, session } from '../__fixtures__/session';
import { TileMenu } from '../SidePanels';

const LETTER = { id: 7, fromId: 'c2', fromName: 'Bia', subject: 'Porto', body: 'Venha ao porto\namanhã.', sentAt: 1_700_000_000_000, readAt: null };
const mailActions = (box: MailboxData = { letters: [LETTER], unread: 1 }) => ({
  loadMail: jest.fn(async () => box), sendLetter: jest.fn(async () => true), readLetter: jest.fn(async () => true), deleteLetter: jest.fn(async () => true),
});
const FRIENDS: FriendsData = {
  friends: [
    { characterId: 'c2', name: 'Bia', online: true, status: 'FRIEND' },
    { characterId: 'c3', name: 'Caio', online: false, status: 'INCOMING' },
    { characterId: 'c4', name: 'Duda', online: false, status: 'OUTGOING' },
  ],
  blocked: [{ characterId: 'c9', name: 'Zeca' }],
};
const friendActions = () => ({
  loadFriends: jest.fn(async () => FRIENDS), requestFriend: jest.fn(async () => true), acceptFriend: jest.fn(async () => true), dropFriend: jest.fn(async () => true),
  blockCharacter: jest.fn(async () => true), unblockCharacter: jest.fn(async () => true),
});

describe('correio (spec 076)', () => {
  it('lista, abre (marca como lida), responde e apaga', async () => {
    const a = mailActions();
    render(<MailPanel actions={a} />);
    expect(await screen.findByText('1 não lida · guarda as 100 mais novas')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Porto/ }));
    expect(a.readLetter).toHaveBeenCalledWith(7);
    const letter = screen.getByRole('article', { name: 'Carta: Porto' });
    expect(letter).toHaveTextContent('De Bia');
    expect(letter).toHaveTextContent('Venha ao porto amanhã.');
    fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
    const form = screen.getByRole('form', { name: 'Nova carta' });
    expect(within(form).getByLabelText('Para')).toHaveValue('Bia');
    expect(within(form).getByLabelText('Assunto')).toHaveValue('Re: Porto');
    fireEvent.change(within(form).getByLabelText('Texto da carta'), { target: { value: 'Vou sim.' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Enviar' })); });
    expect(a.sendLetter).toHaveBeenCalledWith('Bia', 'Re: Porto', 'Vou sim.');
    expect(screen.queryByRole('form', { name: 'Nova carta' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Porto/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Apagar carta' })); });
    expect(a.deleteLetter).toHaveBeenCalledWith(7);
  });

  it('caixa vazia; escrever a partir de fora já traz o destinatário', async () => {
    const a = mailActions({ letters: [], unread: 0 });
    const { rerender } = render(<MailPanel actions={a} />);
    expect(await screen.findByText('Nenhuma carta.')).toBeInTheDocument();
    rerender(<MailPanel actions={a} compose={{ to: 'Caio', seq: 1 }} />);
    expect(screen.getByLabelText('Para')).toHaveValue('Caio');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Escrever' }));
    expect(screen.getByLabelText('Para')).toHaveValue('');
  });
});

describe('amigos (spec 076)', () => {
  it('amigo, pedido recebido e feito, cada um com o que dá para fazer; bloqueados', async () => {
    const a = friendActions();
    const onWrite = jest.fn();
    render(<FriendsPanel actions={a} onWrite={onWrite} />);
    const list = await screen.findByRole('list', { name: 'Lista de amigos' });
    expect(within(list).getByText('quer ser seu amigo')).toBeInTheDocument();
    expect(within(list).getByText('pedido enviado')).toBeInTheDocument();
    expect(within(list).getAllByLabelText('conectado')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Escrever a Bia' }));
    expect(onWrite).toHaveBeenCalledWith('Bia');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Aceitar Caio' })); });
    expect(a.acceptFriend).toHaveBeenCalledWith('c3');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Cancelar pedido a Duda' })); });
    expect(a.dropFriend).toHaveBeenCalledWith('c4');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Bloquear Bia' })); });
    expect(a.blockCharacter).toHaveBeenCalledWith('Bia');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Desbloquear Zeca' })); });
    expect(a.unblockCharacter).toHaveBeenCalledWith('c9');
    fireEvent.change(screen.getByLabelText('Pedir amizade a'), { target: { value: 'Elisa' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir' })); });
    expect(a.requestFriend).toHaveBeenCalledWith('Elisa');
    await waitFor(() => expect(screen.getByLabelText('Pedir amizade a')).toHaveValue(''));
  });
});

describe('avisos e sessão (spec 076)', () => {
  it('o diário conta carta, pedido e aceite, e avisa', () => {
    const ev = (change: string) => journalEntry({ eventId: 1, type: 'SOCIAL_CHANGED', characterId: 'c1', jobId: 'j', occurredAt: 0, payload: { change, from: 'Bia' } }, null);
    expect(ev('MAIL')).toMatchObject({ text: 'Carta de Bia', notify: true });
    expect(ev('FRIEND_REQUEST')?.text).toBe('Bia quer ser seu amigo');
    expect(ev('FRIEND_ACCEPTED')?.text).toBe('Bia aceitou sua amizade');
  });

  it('a sessão chama a API pelo personagem escolhido; sem personagem ou sem servidor novo, nada', async () => {
    const api = { mail: jest.fn(async () => ({ ok: true, data: { letters: [], unread: 0 } })), requestFriend: jest.fn(async () => ({ ok: true, data: { status: 'REQUESTED' } })) } as unknown as GameApi;
    const check = jest.fn(() => true);
    const { result } = renderHook(() => useSocial(api, check, { current: 'c1' }));
    expect(await result.current.loadMail()).toEqual({ letters: [], unread: 0 });
    expect(await result.current.requestFriend('Bia')).toBe(true);
    expect(api.requestFriend).toHaveBeenCalledWith('c1', 'Bia');
    expect(await result.current.loadFriends()).toBeNull();
    const none = renderHook(() => useSocial(api, check, { current: null }));
    expect(await none.result.current.sendLetter('a', 'b', 'c')).toBe(false);
    expect(await none.result.current.loadMail()).toBeNull();
  });

  it('no menu do mapa, quem está ali: escrever carta abre o Correio com o nome; pedir amizade manda o pedido', async () => {
    const other = { characterId: 'c2', name: 'Bia', position: { q: 0, r: 0 }, relation: 'NEUTRAL' } as never;
    const s = session({ viewport: { ...VIEW, characters: [other] }, character: HERO });
    render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByLabelText(/\(0, 0\) — você está aqui/));
    fireEvent.click(within(screen.getByRole('region', { name: 'Hexágono selecionado' })).getByRole('tab', { name: 'Pessoas' }));
    fireEvent.click(within(screen.getByRole('region', { name: 'Hexágono selecionado' })).getByRole('button', { name: 'Pedir amizade a Bia' }));
    expect(s.requestFriend).toHaveBeenCalledWith('Bia');
    fireEvent.click(screen.getByLabelText(/\(0, 0\) — você está aqui/));
    fireEvent.click(within(screen.getByRole('region', { name: 'Hexágono selecionado' })).getByRole('tab', { name: 'Pessoas' }));
    fireEvent.click(within(screen.getByRole('region', { name: 'Hexágono selecionado' })).getByRole('button', { name: 'Escrever carta a Bia' }));
    expect(await screen.findByLabelText('Para')).toHaveValue('Bia');
    expect(screen.getByRole('tab', { name: 'Correio' })).toHaveAttribute('aria-selected', 'true');
  });

  it('denunciar quem está ali (spec 083): o motivo vai para o Guardião e o formulário fecha', async () => {
    const report = jest.fn(async () => true);
    render(<TileMenu tile={{ coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {} }} character={HERO} catalog={CATALOG} onGather={jest.fn()} onMove={jest.fn()} pvpTargets={[{ characterId: 'b', name: 'Bia', position: { q: 1, r: 0 } } as never]} onLetter={jest.fn()} onReport={report} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Pessoas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Denunciar Bia' }));
    const form = screen.getByRole('form', { name: 'Denunciar Bia' });
    expect(within(form).getByRole('button', { name: 'Enviar denúncia' })).toBeDisabled();
    fireEvent.change(within(form).getByLabelText('Motivo da denúncia'), { target: { value: 'xingou no chat' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Enviar denúncia' }));
    await waitFor(() => expect(report).toHaveBeenCalledWith('Bia', 'xingou no chat'));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Denunciar Bia' })).toBeNull());
  });
});
