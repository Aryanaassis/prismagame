import { readFileSync } from 'fs';
import { join } from 'path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { PlayScreen } from '../PlayScreen';
import { Notifications } from '../ActivityPanels';
import { NOTIFY_MS, type JournalEntry } from '@/lib/game-client/journal';
import { CATALOG, HERO, VIEW, session } from '../__fixtures__/session';
import type { Catalog, CatalogRecipe } from '@/lib/game-client/protocol';
import type { GameEvent } from '@/lib/game-client/protocol';

const nav = (name: string | RegExp) => within(screen.getByRole('navigation', { name: 'Telas do jogo' })).getByRole('button', { name });
const ev = (eventId: number, type: GameEvent['type'], payload: GameEvent['payload']): GameEvent => ({ eventId, type, characterId: 'c1', jobId: 'j', occurredAt: 0, payload });
const GATHERED = ev(2, 'ACTION_COMPLETED', { resourceId: 'wood', itemId: 'wood', quantity: 3, skillGain: 1 });
/** Vizinho a leste com recurso: o alvo do primeiro olhar. */
const RICH = { ...VIEW, tiles: [...VIEW.tiles.filter((t) => t.coord.q !== 1), { coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: { wood: 4 } }] };

beforeEach(() => localStorage.clear());

describe('tela de Inventário (spec 004 FR-014)', () => {
  const rich = { ...HERO, inventory: { 'primitive-axe': 1, wood: 3, gema: 2 } };

  it('carga, filtro por tipo, ordenação e detalhe do item; sem ações que o servidor não aceita', () => {
    render(<PlayScreen session={session({ character: rich })} />);
    fireEvent.click(nav('Inventário'));
    const inv = screen.getByRole('region', { name: 'Inventário' });
    expect(within(inv).getByText('4,0 kg / 30,0 kg')).toBeInTheDocument();
    const items = () => within(within(inv).getByRole('list', { name: 'Itens' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(items()).toEqual(['gema ×2', 'Machado Primitivo ×1', 'Madeira ×3']);
    // spec 007 FR-007: espaço quadrado com o nome; a quantidade no canto só quando passa de 1
    const slot = within(inv).getByRole('button', { name: 'Madeira ×3' });
    expect(slot).toHaveTextContent('Madeira3');
    expect(within(inv).getByRole('button', { name: 'Machado Primitivo ×1' })).toHaveTextContent(/^Machado Primitivo$/);

    // filtro e ordem em listas de escolha, numa linha só
    const sort = within(inv).getByRole('combobox', { name: 'Ordenar por' });
    fireEvent.change(sort, { target: { value: 'weight' } });
    expect(sort).toHaveValue('weight');
    expect(items()).toEqual(['Madeira ×3', 'Machado Primitivo ×1', 'gema ×2']);
    fireEvent.change(sort, { target: { value: 'type' } });
    expect(items()).toEqual(['gema ×2', 'Machado Primitivo ×1', 'Madeira ×3']);

    const filter = within(inv).getByRole('combobox', { name: 'Filtrar por tipo' });
    fireEvent.change(filter, { target: { value: 'RESOURCE' } });
    expect(items()).toEqual(['Madeira ×3']);
    fireEvent.change(filter, { target: { value: 'ALL' } });
    expect(items()).toHaveLength(3);

    expect(within(inv).getByText('Toque num item para ver os detalhes.')).toBeInTheDocument();
    fireEvent.click(within(inv).getByRole('button', { name: 'Machado Primitivo ×1' }));
    const detail = within(inv).getByRole('region', { name: 'Detalhes do item' });
    expect(within(detail).getByRole('heading', { name: 'Machado Primitivo' })).toBeInTheDocument();
    expect(detail).toHaveTextContent('TipoFerramenta');
    expect(detail).toHaveTextContent('Peso2,0 kg cada · 2,0 kg no total');
    expect(detail).toHaveTextContent('Ferramenta paraaxe');
    expect(detail).not.toHaveTextContent('Velocidade da ferramenta');
    expect(within(detail).queryByRole('button')).toBeNull();

    // item fora do catálogo: sem peso conhecido
    fireEvent.click(within(inv).getByRole('button', { name: 'gema ×2' }));
    expect(within(inv).getByRole('region', { name: 'Detalhes do item' })).toHaveTextContent('Peso—');
  });

  it('item que sai do inventário fecha o detalhe; inventário vazio avisa', () => {
    const s = session({ character: rich });
    const { rerender } = render(<PlayScreen session={s} />);
    fireEvent.click(within(screen.getByRole('list', { name: 'Itens' })).getByRole('button', { name: 'Madeira ×3' }));
    const axeOnly = { ...rich, inventory: { 'primitive-axe': 1 } };
    rerender(<PlayScreen session={{ ...s, character: axeOnly }} />);
    expect(screen.queryByRole('region', { name: 'Detalhes do item' })).toBeNull();
    const empty = { ...rich, inventory: {} };
    rerender(<PlayScreen session={{ ...s, character: empty }} />);
    expect(screen.getByText('Inventário vazio.')).toBeInTheDocument();
  });
});

/** Catálogo com a Forja: Martelo (livre) e Machado (exige martelo), como no alpha.json. */
const HAMMER: CatalogRecipe = {
  id: 'stone-hammer',
  name: 'Martelo de Pedra',
  skillId: 'crafting',
  difficulty: 0,
  minSkill: 0,
  inputs: { wood: 1, stone: 2 },
  outputItemId: 'stone-hammer',
  outputQuantity: 1,
  baseTimeMs: 8000,
  requiredToolTag: null,
  gainChance: 0.3,
  gainAmount: 1,
};
const AXE: CatalogRecipe = { ...HAMMER, id: 'stone-axe', name: 'Machado de Pedra', difficulty: 50, inputs: { wood: 2, stone: 3 }, outputItemId: 'stone-axe', requiredToolTag: 'hammer' };
const FORGE: Catalog = {
  ...CATALOG,
  items: [
    ...CATALOG.items,
    { id: 'stone', name: 'Pedra', type: 'RESOURCE', weightGrams: 1500, toolTag: null },
    { id: 'stone-hammer', name: 'Martelo de Pedra', type: 'TOOL', weightGrams: 1500, toolTag: 'hammer' },
    { id: 'stone-axe', name: 'Machado de Pedra', type: 'TOOL', weightGrams: 2500, toolTag: 'axe', toolSpeed: 1.15 },
  ],
  recipes: [HAMMER, AXE],
  craftRules: { successChance: { base: 0.5, perPoint: 0.025, min: 0.05, max: 0.99 } },
};

describe('criação e qualidade (spec 005 FR-013, FR-014)', () => {
  const crafter = { ...HERO, inventory: { 'primitive-axe': 1, wood: 2, stone: 3 } };

  it('aba Criar: insumos tenho / preciso, tempo, chance; Criar pede ao servidor; a impossível diz o motivo', () => {
    const s = session({ catalog: FORGE, character: crafter });
    render(<PlayScreen session={s} />);
    fireEvent.click(nav('Inventário'));
    const inv = screen.getByRole('region', { name: 'Inventário' });
    fireEvent.click(within(inv).getByRole('tab', { name: 'Criar' }));
    const recipes = within(inv).getByRole('list', { name: 'Receitas' });
    const hammer = within(recipes).getByRole('listitem', { name: 'Martelo de Pedra' });
    expect(hammer).toHaveTextContent('Madeira 2/1');
    expect(hammer).toHaveTextContent('Pedra 3/2');
    expect(hammer).toHaveTextContent('8,0 s');
    expect(hammer).toHaveTextContent('chance 50%');
    fireEvent.click(within(hammer).getByRole('button', { name: 'Criar Martelo de Pedra' }));
    expect(s.craft).toHaveBeenCalledWith('stone-hammer');

    const axe = within(recipes).getByRole('listitem', { name: 'Machado de Pedra' });
    expect(axe).toHaveTextContent('Você não tem a ferramenta necessária.');
    expect(within(axe).getByRole('button', { name: 'Criar Machado de Pedra' })).toBeDisabled();
    // tenho / preciso em texto, também na receita bloqueada por outro motivo
    expect(within(axe).getByText('Pedra 3/3')).toBeInTheDocument();

    fireEvent.click(within(inv).getByRole('tab', { name: 'Itens' }));
    expect(within(inv).getByRole('list', { name: 'Itens' })).toBeInTheDocument();
  });

  it('estação (spec 054 FR-006): sempre visível; sem a forja ao lado, diz qual falta; com ela no viewport, libera', () => {
    const SMELT: CatalogRecipe = { ...HAMMER, id: 'copper-ingot', name: 'Lingote de Cobre', inputs: { wood: 1 }, station: 'FORGE' };
    const catalog = { ...FORGE, recipes: [SMELT], objects: [{ id: 'FORGE', name: 'Forja', blocks: false }] } as Catalog;
    const open = (viewport = VIEW) => {
      render(<PlayScreen session={session({ catalog, character: crafter, viewport })} />);
      fireEvent.click(nav('Inventário'));
      const inv = screen.getByRole('region', { name: 'Inventário' });
      fireEvent.click(within(inv).getByRole('tab', { name: 'Criar' }));
      return within(inv).getByRole('listitem', { name: 'Lingote de Cobre' });
    };
    const far = open();
    expect(far).toHaveTextContent('na Forja');
    expect(far).toHaveTextContent('Precisa de Forja ao lado.');
    expect(within(far).getByRole('button', { name: 'Criar Lingote de Cobre' })).toBeDisabled();
    document.body.innerHTML = '';
    const withForge = { ...VIEW, tiles: [...VIEW.tiles.filter((t) => t.coord.q !== 1 || t.coord.r !== 0), { coord: { q: 1, r: 0 }, terrain: 'PLAINS', object: 'FORGE', resources: {} }] };
    const near = open(withForge);
    expect(within(near).getByRole('button', { name: 'Criar Lingote de Cobre' })).toBeEnabled();
  });

  it('servidor sem receitas: a aba Criar explica, sem lista vazia', () => {
    render(<PlayScreen session={session()} />);
    fireEvent.click(nav('Inventário'));
    fireEvent.click(screen.getByRole('tab', { name: 'Criar' }));
    expect(screen.getByText('Nenhuma receita conhecida.')).toBeInTheDocument();
  });

  it('qualidade em texto na lista e no detalhe; pilhas de qualidades diferentes não se misturam', () => {
    const stacks = [
      { itemId: 'stone-axe', quality: 'COMMON' as const, quantity: 1 },
      { itemId: 'stone-axe', quality: 'MASTERWORK' as const, quantity: 1 },
    ];
    const owner = { ...HERO, inventory: { 'stone-axe': 2 }, stacks };
    render(<PlayScreen session={session({ catalog: FORGE, character: owner })} />);
    fireEvent.click(nav('Inventário'));
    const inv = screen.getByRole('region', { name: 'Inventário' });
    const items = within(within(inv).getByRole('list', { name: 'Itens' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(items).toEqual(['Machado de Pedra ×1', 'Machado de Pedra Obra-Prima ×1']);
    expect(within(inv).getByRole('button', { name: 'Machado de Pedra Obra-Prima ×1' })).toHaveTextContent('Obra-Prima');
    fireEvent.click(within(inv).getByRole('button', { name: 'Machado de Pedra Obra-Prima ×1' }));
    const detail = within(inv).getByRole('region', { name: 'Detalhes do item' });
    expect(detail).toHaveTextContent('QualidadeObra-Prima');
    // Q11: a velocidade do próprio item, para o jogador ver por que o machado novo coleta mais rápido
    expect(detail).toHaveTextContent('Velocidade da ferramenta×1,15');
  });

  it('Ações Ativas: "Criando Martelo de Pedra", também no Inventário enquanto cria', () => {
    // achado ao vivo (T-503): quem criava pela aba Criar não via o andamento, que só aparecia na tela Mapa
    const job = { jobId: 'j', type: 'CRAFT', resourceId: null, recipeId: 'stone-hammer', target: { q: 0, r: 0 }, startedAt: 0, completesAt: 8000 };
    render(<PlayScreen session={session({ catalog: FORGE, character: { ...crafter, activeJob: job } })} />);
    expect(screen.getAllByRole('region', { name: 'Ações Ativas' })[0]).toHaveTextContent('Criando Martelo de Pedra');
    fireEvent.click(nav('Inventário'));
    const inv = screen.getByRole('region', { name: 'Inventário' });
    expect(within(inv).getByRole('region', { name: 'Ações Ativas' })).toHaveTextContent('Criando Martelo de Pedra');
  });

  it('livre, o Inventário não repete o "Livre para agir"', () => {
    render(<PlayScreen session={session({ catalog: FORGE, character: crafter })} />);
    fireEvent.click(nav('Inventário'));
    expect(within(screen.getByRole('region', { name: 'Inventário' })).queryByText('Livre para agir.')).toBeNull();
  });
});

describe('tela de Skills (spec 004 FR-015)', () => {
  it('total / limite, barra até o próximo ponto e cadeado no lugar do switch', () => {
    const skills = [
      { skillId: 'woodcutting', value: 105, isLocked: false },
      { skillId: 'foraging', value: 18, isLocked: true },
      { skillId: 'mining', value: 0, isLocked: false },
    ];
    const s = session({ character: { ...HERO, skills } });
    render(<PlayScreen session={s} />);
    const panel = screen.getByRole('region', { name: 'Skills' });
    expect(within(panel).getByText('12,3 / 700,0')).toBeInTheDocument();
    expect(within(panel).getByRole('progressbar', { name: 'Total de pontos de skill' })).toHaveAttribute('aria-valuenow', String((123 / 7000) * 100));
    // só as skills com valor > 0
    expect(within(panel).queryByText('Mineração')).toBeNull();
    expect(within(panel).getByText('10,5')).toBeInTheDocument();
    expect(within(panel).getByRole('progressbar', { name: 'Lenhador até o próximo ponto' })).toHaveAttribute('aria-valuenow', '50');
    expect(within(panel).queryByRole('switch')).toBeNull();
    const lock = within(panel).getByRole('button', { name: 'Travar Lenhador' });
    expect(lock).toHaveAttribute('aria-pressed', 'false');
    expect(within(panel).getByRole('button', { name: 'Travar Coleta' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(lock);
    expect(s.toggleLock).toHaveBeenCalledWith('woodcutting', true);
    fireEvent.click(within(panel).getByRole('button', { name: 'Travar Coleta' }));
    expect(s.toggleLock).toHaveBeenLastCalledWith('foraging', false);
  });

  it('sem skills ainda: um convite, não uma lista vazia', () => {
    const fresh = { ...HERO, skills: [{ skillId: 'woodcutting', value: 0, isLocked: false }] };
    render(<PlayScreen session={session({ character: fresh })} />);
    expect(screen.getByRole('region', { name: 'Skills' })).toHaveTextContent('0,0 / 700,0');
    expect(screen.getByText('As skills aparecem na primeira coleta.')).toBeInTheDocument();
  });
});

describe('Jornada Inaugural (spec 004 FR-016)', () => {
  it('primeiro olhar: brilho no personagem e num vizinho com recurso; a primeira ação apaga', () => {
    const s = session({ viewport: RICH });
    const { rerender } = render(<PlayScreen session={s} />);
    expect(screen.getByTestId('journey-marker')).toBeInTheDocument();
    expect(screen.getByTestId('journey-target')).toHaveAttribute('data-coord', '1,0');
    rerender(<PlayScreen session={{ ...s, events: [ev(1, 'ACTION_STARTED', { resourceId: 'wood' })] }} />);
    expect(screen.queryByTestId('journey-marker')).toBeNull();
    expect(screen.queryByTestId('journey-target')).toBeNull();
  });

  it('1ª coleta: Inventário pisca; aberto o Inventário, Skills pisca; o "já visto" fica salvo por personagem', () => {
    const s = session({ viewport: RICH });
    const { rerender, unmount } = render(<PlayScreen session={s} />);
    rerender(<PlayScreen session={{ ...s, events: [GATHERED] }} />);
    expect(nav('Inventário (novidade)')).toHaveAttribute('data-attention', 'true');
    expect(nav('Skills')).not.toHaveAttribute('data-attention');
    fireEvent.click(nav('Inventário (novidade)'));
    expect(nav('Inventário')).not.toHaveAttribute('data-attention');
    expect(nav('Skills (novidade)')).toHaveAttribute('data-attention', 'true');
    fireEvent.click(nav('Skills (novidade)'));
    expect(nav('Skills')).not.toHaveAttribute('data-attention');
    expect(JSON.parse(localStorage.getItem('prismma.journey.v1.c1')!)).toEqual({ introDone: true, inventory: 'done', skills: 'done' });
    unmount();

    // de volta, o mesmo personagem não vê de novo o primeiro olhar; outro personagem vê
    render(<PlayScreen session={s} />);
    expect(screen.queryByTestId('journey-marker')).toBeNull();

  });

  it('outro personagem tem a própria jornada; armazenamento corrompido recomeça', () => {
    localStorage.setItem('prismma.journey.v1.c1', JSON.stringify({ introDone: true, inventory: 'done', skills: 'done' }));
    localStorage.setItem('prismma.journey.v1.c2', '{quebrado');
    const s = session({ viewport: RICH });
    const { rerender } = render(<PlayScreen session={s} />);
    expect(screen.queryByTestId('journey-marker')).toBeNull();
    rerender(<PlayScreen session={{ ...s, character: { ...HERO, id: 'c2' } }} />);
    expect(screen.getByTestId('journey-marker')).toBeInTheDocument();
  });

  it('coleta concluída com o Inventário já aberto não pisca', () => {
    const s = session({ viewport: RICH });
    const { rerender } = render(<PlayScreen session={s} />);
    fireEvent.click(nav('Inventário'));
    rerender(<PlayScreen session={{ ...s, events: [GATHERED] }} />);
    expect(nav('Inventário')).not.toHaveAttribute('data-attention');
    expect(nav('Skills (novidade)')).toHaveAttribute('data-attention', 'true');
  });
});

// jsdom 20 não tem PointerEvent: o mínimo para os gestos do mapa (clientX/Y vêm de MouseEvent).
class FakePointerEvent extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
    this.pointerType = init.pointerType ?? 'mouse';
  }
}
(globalThis as unknown as { PointerEvent: typeof FakePointerEvent }).PointerEvent = FakePointerEvent;

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
};
const toast = (id: number): JournalEntry => ({ id, at: 0, tone: 'success', text: `+${id} Madeira`, notify: true });

describe('casos de borda (spec 004)', () => {
  afterEach(() => {
    setHidden(false);
    jest.useRealTimers();
  });

  it('hexágono selecionado continua selecionado, com o menu aberto, depois do pan', () => {
    render(<PlayScreen session={session()} />);
    const cell = screen.getByLabelText('Floresta (0, 0) — você está aqui');
    fireEvent.click(cell);
    const svg = screen.getByRole('grid', { name: 'Mapa' });
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 100, pointerId: 1, pointerType: 'mouse', button: 0 });
    fireEvent.pointerMove(svg, { clientX: 400, clientY: 300, pointerId: 1, pointerType: 'mouse', buttons: 1 });
    fireEvent.pointerUp(svg, { clientX: 400, clientY: 300, pointerId: 1 });
    expect(cell).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'Coletar Madeira' })).toBeInTheDocument();
  });

  it('notificação que chega com a aba escondida espera a volta: aparece então por 4 s, uma vez só', () => {
    jest.useFakeTimers();
    const { rerender } = render(<Notifications entries={[]} />);
    setHidden(true);
    rerender(<Notifications entries={[toast(3)]} />);
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('+3 Madeira')).toBeInTheDocument();
    act(() => setHidden(false));
    act(() => {
      jest.advanceTimersByTime(NOTIFY_MS - 1);
    });
    expect(screen.getByText('+3 Madeira')).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.queryByText('+3 Madeira')).toBeNull();
    // a mesma entrada não volta; esconder e voltar de novo não repete nada
    rerender(<Notifications entries={[toast(3)]} />);
    act(() => setHidden(true));
    act(() => setHidden(false));
    expect(screen.queryByText('+3 Madeira')).toBeNull();
  });

  it('prefers-reduced-motion: brilho e piscar só se movem dentro do bloco no-preference', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    const start = css.indexOf('@media (prefers-reduced-motion: no-preference)');
    const end = css.indexOf('@keyframes journey-glow');
    expect(start).toBeGreaterThan(-1);
    const outside = css.slice(0, start) + css.slice(end);
    expect(outside).not.toMatch(/animation:\s*(journey-glow|nav-blink)/);
    expect(css.slice(start, end)).toMatch(/animation:\s*journey-glow/);
    expect(css.slice(start, end)).toMatch(/animation:\s*nav-blink/);
    // fora do bloco, o realce estático continua
    expect(css.slice(0, start)).toMatch(/\.journey-glow \{\s*filter: drop-shadow/);
  });
});

