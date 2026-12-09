import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EditorScreen } from '../EditorScreen';
import { useEditor } from '@/hooks/useEditor';
import type { EditorApi } from '@/lib/game-client/api';
import type { ApiResult, Catalog } from '@/lib/game-client/protocol';

const CATALOG: Catalog = {
  items: [
    { id: 'primitive-axe', name: 'Machado Primitivo', type: 'TOOL', weightGrams: 2000, toolTag: 'axe' },
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
  ],
  resources: [{ id: 'wood', itemId: 'wood', requiredSkillId: 'woodcutting', requiredToolTag: 'axe' }],
  biomes: [
    { id: 'FOREST', name: 'Floresta', traversal: 'LAND', moveCost: 1 },
    { id: 'PLAINS', name: 'Planície', traversal: 'LAND', moveCost: 1 },
  ],
  moveTimeMs: 3000,
};

const ok = <T,>(data: T): Promise<ApiResult<T>> => Promise.resolve({ ok: true, data });
const fail = (status: number, error: string, details?: string[]): Promise<ApiResult<never>> =>
  Promise.resolve(details ? { ok: false, status, error, details } : { ok: false, status, error });

function fakeApi(overrides: Partial<EditorApi> = {}): EditorApi {
  return {
    me: jest.fn(() => ok({ playerId: 'adm', role: 'admin' as const })),
    login: jest.fn(() => ok({ expiresAt: 1 })),
    logout: jest.fn(() => ok(undefined)),
    catalog: jest.fn(() => ok(CATALOG)),
    region: jest.fn((center, radius) => ok({ center, radius, tiles: [{ coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 5 } }] })),
    saveTile: jest.fn(() => ok(undefined)),
    deleteTile: jest.fn(() => ok(undefined)),
    saveItem: jest.fn(() => ok(undefined)),
    audit: jest.fn(() => ok({ entries: [{ id: 1, actorPlayerId: 'adm', action: 'TILE_UPSERT', target: '0,0', before: null, after: {}, occurredAt: 0, hash: 'h' }] })),
    verifyAudit: jest.fn(() => ok({ intact: true, firstBrokenId: null })),
    ...overrides,
  };
}

const set = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
/** Abas Radix ativam no mousedown do botão principal. */
const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0, ctrlKey: false });

function Harness({ api }: { api: EditorApi }) {
  return <EditorScreen editor={useEditor(api, 1)} />;
}

describe('Editor do mundo (Manifesto Cap. V; T-406)', () => {
  it('admin edita um hexágono existente e a região é relida do servidor', async () => {
    const api = fakeApi();
    render(<Harness api={api} />);
    fireEvent.click(await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' }));
    const form = screen.getByRole('form', { name: 'Editar hexágono' });
    set(within(form).getByLabelText('Terreno'), 'PLAINS');
    const stock = within(form).getByLabelText('Estoque de Madeira');
    set(stock, '40');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(api.saveTile).toHaveBeenCalledWith({ q: 0, r: 0 }, { terrain: 'PLAINS', resources: { wood: 40 } }));
    expect(await screen.findByRole('status')).toHaveTextContent('Hexágono (0, 0) gravado.');
    expect(api.region).toHaveBeenCalledTimes(2);
  });

  it('cria hexágono numa casa vazia e apaga um existente', async () => {
    const api = fakeApi();
    render(<Harness api={api} />);
    fireEvent.click(await screen.findByRole('gridcell', { name: 'Vazio (1, 0)' }));
    expect(screen.getByRole('heading', { name: 'Novo hexágono (1, 0)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apagar' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));
    await waitFor(() => expect(api.saveTile).toHaveBeenCalledWith({ q: 1, r: 0 }, { terrain: 'FOREST', resources: {} }));
    fireEvent.click(screen.getByRole('gridcell', { name: 'Floresta (0, 0)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(api.deleteTile).toHaveBeenCalledWith({ q: 0, r: 0 }));
  });

  it('mostra os detalhes da recusa do servidor e o erro local de estoque', async () => {
    const api = fakeApi({ deleteTile: jest.fn(() => fail(409, 'TILE_OCCUPIED')), saveTile: jest.fn(() => fail(400, 'INVALID_EDIT', ['recurso desconhecido: ouro'])) });
    render(<Harness api={api} />);
    fireEvent.click(await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Há personagens neste hexágono');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Edição recusada pelo servidor.: recurso desconhecido: ouro');
    const stock = screen.getByLabelText('Estoque de Madeira');
    set(stock, 'muito');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Estoque de wood deve ser um inteiro não negativo.');
    expect(api.saveTile).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('teclado: Enter ou espaço seleciona a casa; outras teclas não', async () => {
    render(<Harness api={fakeApi()} />);
    const empty = await screen.findByRole('gridcell', { name: 'Vazio (1, 0)' });
    fireEvent.keyDown(empty, { key: 'a' });
    expect(screen.queryByRole('form', { name: 'Editar hexágono' })).not.toBeInTheDocument();
    fireEvent.keyDown(empty, { key: 'Enter' });
    expect(screen.getByRole('heading', { name: 'Novo hexágono (1, 0)' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('gridcell', { name: 'Floresta (0, 0)' }), { key: ' ' });
    expect(screen.getByRole('heading', { name: 'Hexágono (0, 0)' })).toBeInTheDocument();
    expect(screen.getByRole('gridcell', { name: 'Floresta (0, 0)' })).toHaveAttribute('aria-selected', 'true');
  });

  it('navega para outra região com centro e raio', async () => {
    const api = fakeApi();
    render(<Harness api={api} />);
    await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' });
    set(screen.getByLabelText('q'), '7');
    set(screen.getByLabelText('raio'), '99');
    fireEvent.click(screen.getByRole('button', { name: 'Ir' }));
    await waitFor(() => expect(api.region).toHaveBeenLastCalledWith({ q: 7, r: 0 }, 20));
    set(screen.getByLabelText('r'), '');
    fireEvent.click(screen.getByRole('button', { name: 'Ir' }));
    expect(api.region).toHaveBeenCalledTimes(2);
  });

  it('tela única (DEC-55) no celular: o formulário do hexágono toma o lugar do mapa e "Voltar ao mapa" desfaz', async () => {
    render(<Harness api={fakeApi()} />);
    fireEvent.click(await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' }));
    // no celular o mapa sai de cena; no desktop (lg) continua ao lado do formulário
    expect(screen.getByTestId('editor-map-column')).toHaveClass('hidden', 'lg:flex');
    expect(screen.getByTestId('editor-form-column')).not.toHaveClass('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao mapa' }));
    expect(screen.queryByRole('form', { name: 'Editar hexágono' })).not.toBeInTheDocument();
    expect(screen.getByTestId('editor-map-column')).not.toHaveClass('hidden');
    expect(screen.getByTestId('editor-form-column')).toHaveClass('hidden', 'lg:block');
  });

  it('tela única (DEC-55) no celular: lista de itens ou formulário, um de cada vez', async () => {
    render(<Harness api={fakeApi()} />);
    await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' });
    openTab('Editor de Itens');
    expect(screen.getByTestId('items-list')).not.toHaveClass('hidden');
    expect(screen.getByTestId('items-form')).toHaveClass('hidden', 'md:block');
    fireEvent.click(within(screen.getByRole('row', { name: /Machado Primitivo/ })).getByRole('button', { name: 'Editar' }));
    expect(screen.getByTestId('items-list')).toHaveClass('hidden', 'md:block');
    expect(screen.getByTestId('items-form')).not.toHaveClass('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à lista' }));
    expect(screen.getByTestId('items-list')).not.toHaveClass('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Criar item' }));
    expect(screen.getByTestId('items-form')).not.toHaveClass('hidden');
    expect(within(screen.getByRole('form', { name: 'Editar item' })).getByLabelText('Id')).toHaveValue('');
  });

  it('Editor de Itens: cria e edita; Auditoria: cadeia e registros', async () => {
    const api = fakeApi();
    render(<Harness api={api} />);
    await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' });
    openTab('Editor de Itens');
    const form = screen.getByRole('form', { name: 'Editar item' });
    set(within(form).getByLabelText('Id'), 'stone');
    set(within(form).getByLabelText('Nome'), 'Pedra');
    set(within(form).getByLabelText('Peso (gramas)'), '1500');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar item' }));
    await waitFor(() => expect(api.saveItem).toHaveBeenCalledWith('stone', { name: 'Pedra', type: 'RESOURCE', weightGrams: 1500 }));
    expect(api.catalog).toHaveBeenCalledTimes(2);

    const row = screen.getByRole('row', { name: /Machado Primitivo/ });
    fireEvent.click(within(row).getByRole('button', { name: 'Editar' }));
    expect(within(form).getByLabelText('Id')).toHaveValue('primitive-axe');
    expect(within(form).getByLabelText('Id')).toHaveAttribute('readonly');
    set(within(form).getByLabelText('Tipo'), 'EQUIPMENT');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar item' }));
    await waitFor(() => expect(api.saveItem).toHaveBeenLastCalledWith('primitive-axe', { name: 'Machado Primitivo', type: 'EQUIPMENT', weightGrams: 2000, toolTag: 'axe' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Novo item' }));
    expect(within(form).getByLabelText('Id')).toHaveValue('');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar item' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Id:');

    openTab('Auditoria');
    expect(await screen.findByText('Cadeia íntegra')).toBeInTheDocument();
    expect(screen.getByText(/hexágono gravado · 0,0/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    expect(api.verifyAudit).toHaveBeenCalledTimes(2);
  });

  it('auditoria adulterada e sem registros', async () => {
    const api = fakeApi({ audit: jest.fn(() => ok({ entries: [] })), verifyAudit: jest.fn(() => ok({ intact: false, firstBrokenId: 4 })) });
    render(<Harness api={api} />);
    await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' });
    openTab('Auditoria');
    expect(await screen.findByText('Cadeia ADULTERADA a partir do registro #4')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma edição registrada ainda.')).toBeInTheDocument();
  });

  it('sem sessão: entra e carrega; jogador comum vê o bloqueio e pode trocar de conta', async () => {
    let calls = 0;
    const api = fakeApi({
      me: jest.fn(() => (calls++ === 0 ? fail(401, 'UNAUTHENTICATED') : ok({ playerId: 'p', role: 'player' as const }))),
    });
    render(<Harness api={api} />);
    set(await screen.findByLabelText('E-mail'), 'a@b.co');
    set(screen.getByLabelText('Senha'), 'senha-bem-longa');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Esta conta não é de administrador.')).toBeInTheDocument();
    expect(api.login).toHaveBeenCalledWith('a@b.co', 'senha-bem-longa');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com outra conta' }));
    expect(await screen.findByLabelText('E-mail')).toBeInTheDocument();
  });

  it('login recusado mostra o erro; falha do servidor no "quem sou eu" também', async () => {
    const api = fakeApi({ me: jest.fn(() => fail(401, 'UNAUTHENTICATED')), login: jest.fn(() => fail(401, 'INVALID_CREDENTIALS')) });
    render(<Harness api={api} />);
    set(await screen.findByLabelText('E-mail'), 'a@b.co');
    set(screen.getByLabelText('Senha'), 'x');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');

    render(<Harness api={fakeApi({ me: jest.fn(() => fail(0, 'NETWORK_ERROR')) })} />);
    expect(await screen.findByText('Sem conexão com o servidor.')).toBeInTheDocument();
  });

  it('sessão que expira no meio da edição volta à entrada; 403 bloqueia; sair encerra a sessão', async () => {
    const api = fakeApi({ saveTile: jest.fn(() => fail(401, 'UNAUTHENTICATED')) });
    render(<Harness api={api} />);
    fireEvent.click(await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByLabelText('E-mail')).toBeInTheDocument();

    const api2 = fakeApi({ region: jest.fn(() => fail(403, 'FORBIDDEN')) });
    const { unmount } = render(<Harness api={api2} />);
    expect(await screen.findAllByText('Esta conta não é de administrador.')).not.toHaveLength(0);
    unmount();

    const api3 = fakeApi();
    render(<Harness api={api3} />);
    await screen.findAllByRole('gridcell', { name: 'Floresta (0, 0)' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Sair' }).at(-1)!);
    expect(api3.logout).toHaveBeenCalled();
  });
});
