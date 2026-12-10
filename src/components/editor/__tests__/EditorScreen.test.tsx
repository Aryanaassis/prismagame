import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EditorScreen } from '../EditorScreen';
import { useEditor } from '@/hooks/useEditor';
import type { EditorApi } from '@/lib/game-client/api';
import type { ApiResult, Catalog } from '@/lib/game-client/protocol';

// Os testes do editor percorrem a tela inteira (formulário, lista, auditoria). Medido em 2026-12-10: 0,7–1,1 s com a
// máquina livre e até 5,2 s sob carga (servidor ao vivo, antivírus), que estourava o limite padrão de 5 s e deixava a
// suíte intermitente. O orçamento sobe para 20 s; o teste em si não muda (sem retry, sem mascarar falha de verdade).
jest.setTimeout(20_000);

const CATALOG: Catalog = {
  items: [
    { id: 'primitive-axe', name: 'Machado Primitivo', type: 'TOOL', weightGrams: 2000, toolTag: 'axe', toolSpeed: 1.05 },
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
    saveRecipe: jest.fn(() => ok({ activeCrafts: 0 })),
    saveCreature: jest.fn(() => ok({ activeHunts: 0 })),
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

const AXE = { id: 'stone-axe', name: 'Machado de Pedra', skillId: 'crafting', difficulty: 50, minSkill: 0, inputs: { wood: 2 }, outputItemId: 'primitive-axe', outputQuantity: 1, baseTimeMs: 10_000, requiredToolTag: null, gainChance: 0.3, gainAmount: 1 };
const FORGE: Catalog = { ...CATALOG, recipes: [AXE] };

/** Abre a aba de receitas já carregada. */
async function recipesTab(api: EditorApi) {
  render(<Harness api={api} />);
  await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' });
  openTab('Editor de Receitas');
  return screen.getByRole('form', { name: 'Editar receita' });
}

describe('Editor de Receitas (spec 005 FR-015)', () => {
  it('lista as receitas com o resumo; edita e avisa quantas criações em andamento terminam com a receita anterior', async () => {
    const api = fakeApi({ catalog: jest.fn(() => ok(FORGE)), saveRecipe: jest.fn(() => ok({ activeCrafts: 1 })) });
    const form = await recipesTab(api);
    const row = screen.getByRole('row', { name: /Machado de Pedra/ });
    expect(row).toHaveTextContent('2 Madeira → 1 Machado Primitivo');
    expect(row).toHaveTextContent('Artesania 5,0');
    fireEvent.click(within(row).getByRole('button', { name: 'Editar' }));
    expect(within(form).getByLabelText('Id')).toHaveAttribute('readonly');
    set(within(form).getByLabelText('Tempo (segundos)'), '5');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar receita' }));
    const { id: _id, ...edit } = AXE;
    await waitFor(() => expect(api.saveRecipe).toHaveBeenCalledWith('stone-axe', { ...edit, baseTimeMs: 5_000 }));
    expect(await screen.findByRole('status')).toHaveTextContent('Receita "Machado de Pedra" gravada. 1 criação em andamento termina com a receita anterior.');
    expect(api.catalog).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Salvar receita' })).toBeEnabled());
  });

  it('cria receita nova com insumos adicionados e removidos, produto e ferramenta', async () => {
    const api = fakeApi({ catalog: jest.fn(() => ok(FORGE)), saveRecipe: jest.fn(() => ok({ activeCrafts: 2 })) });
    const form = await recipesTab(api);
    set(within(form).getByLabelText('Id'), 'lasca');
    set(within(form).getByLabelText('Nome'), 'Lasca');
    set(within(form).getByLabelText('Insumo 1'), 'wood');
    fireEvent.click(within(form).getByRole('button', { name: 'Adicionar insumo' }));
    set(within(form).getByLabelText('Insumo 2'), 'primitive-axe');
    set(within(form).getByLabelText('Quantidade 2'), '3');
    fireEvent.click(within(form).getByRole('button', { name: 'Remover insumo 1' }));
    set(within(form).getByLabelText('Produto'), 'wood');
    set(within(form).getByLabelText('Ferramenta exigida'), 'axe');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar receita' }));
    await waitFor(() =>
      expect(api.saveRecipe).toHaveBeenCalledWith('lasca', expect.objectContaining({ name: 'Lasca', inputs: { 'primitive-axe': 3 }, outputItemId: 'wood', requiredToolTag: 'axe' })),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('2 criações em andamento terminam com a receita anterior.');
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Salvar receita' })).toBeEnabled());
  });

  it('erro local perto do campo e a recusa do servidor com os detalhes (alcançabilidade)', async () => {
    const api = fakeApi({ catalog: jest.fn(() => ok(FORGE)), saveRecipe: jest.fn(() => fail(400, 'INVALID_EDIT', ['receita lasca: inalcançável a partir do personagem novo'])) });
    const form = await recipesTab(api);
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar receita' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Id:');
    expect(api.saveRecipe).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('row', { name: /Machado de Pedra/ })).getByRole('button', { name: 'Editar' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar receita' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('inalcançável a partir do personagem novo');
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Salvar receita' })).toBeEnabled());
  });

  it('tela única (DEC-55) no celular: as abas quebram linha em vez de sair da tela', async () => {
    // achado ao vivo (T-601): com a quarta aba, a barra media 419 px numa janela de 406 e "Auditoria" sumia
    await recipesTab(fakeApi());
    expect(screen.getByRole('tablist')).toHaveClass('flex-wrap', 'h-auto');
  });

  it('tela única (DEC-55) no celular: lista ou formulário; servidor sem receitas mostra a lista vazia', async () => {
    await recipesTab(fakeApi());
    expect(screen.getByText('Nenhuma receita no servidor.')).toBeInTheDocument();
    expect(screen.getByTestId('recipes-form')).toHaveClass('hidden', 'md:block');
    fireEvent.click(screen.getByRole('button', { name: 'Criar receita' }));
    expect(screen.getByTestId('recipes-list')).toHaveClass('hidden', 'md:block');
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à lista' }));
    expect(screen.getByTestId('recipes-list')).not.toHaveClass('hidden');
  });
});

const BOAR = {
  id: 'wild-boar', name: 'Javali Selvagem', biomes: ['FOREST'], skill: 50, health: 40, damage: 6, attribute: 10, armor: 0, huntTimeMs: 12_000,
  loot: [{ itemId: 'wood', chance: 0.5, quantity: 2 }], gainChance: 0.5, gainAmount: 1,
};
const WILD: Catalog = { ...CATALOG, creatures: [BOAR] };

/** Abre a aba de criaturas já carregada. */
async function creaturesTab(api: EditorApi) {
  render(<Harness api={api} />);
  await screen.findByRole('gridcell', { name: 'Floresta (0, 0)' });
  openTab('Editor de Criaturas');
  return screen.getByRole('form', { name: 'Editar criatura' });
}

describe('Editor de Criaturas (spec 006 FR-014)', () => {
  it('lista as criaturas com o resumo; edita e avisa quantas caçadas em andamento terminam com a criatura anterior', async () => {
    const api = fakeApi({ catalog: jest.fn(() => ok(WILD)), saveCreature: jest.fn(() => ok({ activeHunts: 1 })) });
    const form = await creaturesTab(api);
    const row = screen.getByRole('row', { name: /Javali Selvagem/ });
    expect(row).toHaveTextContent('Floresta · vida 40 · dano 6 · 2 Madeira (50%)');
    fireEvent.click(within(row).getByRole('button', { name: 'Editar' }));
    expect(within(form).getByLabelText('Id')).toHaveAttribute('readonly');
    set(within(form).getByLabelText('Vida'), '60');
    fireEvent.click(within(form).getByLabelText('Planície'));
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar criatura' }));
    const { id: _id, ...edit } = BOAR;
    await waitFor(() => expect(api.saveCreature).toHaveBeenCalledWith('wild-boar', { ...edit, health: 60, biomes: ['FOREST', 'PLAINS'] }));
    expect(await screen.findByRole('status')).toHaveTextContent('Criatura "Javali Selvagem" gravada. 1 caçada em andamento termina com a criatura anterior.');
    expect(api.catalog).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Salvar criatura' })).toBeEnabled());
  });

  it('cria criatura nova com loot adicionado e removido; a recusa do servidor mostra os detalhes', async () => {
    const api = fakeApi({
      catalog: jest.fn(() => ok(WILD)),
      saveCreature: jest
        .fn()
        .mockImplementationOnce(() => fail(400, 'INVALID_EDIT', ['criatura rato: inalcançável a partir do personagem novo']))
        .mockImplementation(() => ok({ activeHunts: 2 })),
    });
    const form = await creaturesTab(api);
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar criatura' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Id:');
    set(within(form).getByLabelText('Id'), 'rato');
    set(within(form).getByLabelText('Nome'), 'Rato');
    fireEvent.click(within(form).getByLabelText('Floresta'));
    set(within(form).getByLabelText('Loot 1'), 'wood');
    fireEvent.click(within(form).getByRole('button', { name: 'Adicionar loot' }));
    set(within(form).getByLabelText('Loot 2'), 'primitive-axe');
    set(within(form).getByLabelText('Chance 2 (%)'), '5');
    fireEvent.click(within(form).getByRole('button', { name: 'Remover loot 1' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar criatura' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('inalcançável a partir do personagem novo');
    expect(api.saveCreature).toHaveBeenCalledWith('rato', expect.objectContaining({ name: 'Rato', biomes: ['FOREST'], loot: [{ itemId: 'primitive-axe', chance: 0.05, quantity: 1 }] }));
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Salvar criatura' })).toBeEnabled());
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar criatura' }));
    expect(await screen.findByRole('status')).toHaveTextContent('2 caçadas em andamento terminam com a criatura anterior.');
  });

  it('tela única (DEC-55) no celular: lista ou formulário; servidor sem criaturas mostra a lista vazia', async () => {
    await creaturesTab(fakeApi());
    expect(screen.getByText('Nenhuma criatura no servidor.')).toBeInTheDocument();
    expect(screen.getByTestId('creatures-form')).toHaveClass('hidden', 'md:block');
    fireEvent.click(screen.getByRole('button', { name: 'Criar criatura' }));
    expect(screen.getByTestId('creatures-list')).toHaveClass('hidden', 'md:block');
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à lista' }));
    expect(screen.getByTestId('creatures-list')).not.toHaveClass('hidden');
  });
});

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
    await waitFor(() => expect(api.saveTile).toHaveBeenCalledWith({ q: 0, r: 0 }, { terrain: 'PLAINS', object: null, resources: { wood: 40 } }));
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
    await waitFor(() => expect(api.saveTile).toHaveBeenCalledWith({ q: 1, r: 0 }, { terrain: 'FOREST', object: null, resources: {} }));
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
    expect(await screen.findByRole('alert')).toHaveTextContent('Edição recusada pelo servidor: recurso desconhecido: ouro');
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
    // a velocidade da ferramenta (spec 005 Q11) vai junto: editar outro campo não a apaga
    expect(within(form).getByLabelText('Velocidade da ferramenta (opcional)')).toHaveValue('1,05');
    await waitFor(() => expect(api.saveItem).toHaveBeenLastCalledWith('primitive-axe', { name: 'Machado Primitivo', type: 'EQUIPMENT', weightGrams: 2000, toolTag: 'axe', toolSpeed: 1.05 }));
    fireEvent.click(within(form).getByRole('button', { name: 'Novo item' }));
    expect(within(form).getByLabelText('Id')).toHaveValue('');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar item' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Id:');

    // arma (spec 006 FR-009): dano e atributo vão juntos
    set(within(form).getByLabelText('Id'), 'club');
    set(within(form).getByLabelText('Nome'), 'Porrete');
    set(within(form).getByLabelText('Tipo'), 'WEAPON');
    set(within(form).getByLabelText('Dano da arma (opcional)'), '5,5');
    set(within(form).getByLabelText('Atributo da arma'), 'strength');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar item' }));
    await waitFor(() => expect(api.saveItem).toHaveBeenLastCalledWith('club', { name: 'Porrete', type: 'WEAPON', weightGrams: 0, weaponDamage: 5.5, weaponAttribute: 'strength' }));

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
