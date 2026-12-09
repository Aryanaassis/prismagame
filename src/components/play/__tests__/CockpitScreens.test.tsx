import { fireEvent, render, screen, within } from '@testing-library/react';
import { PlayScreen } from '../PlayScreen';
import { HERO, VIEW, session } from '../__fixtures__/session';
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
    const items = () => within(within(inv).getByRole('list', { name: 'Itens' })).getAllByRole('button').map((b) => b.textContent);
    expect(items()).toEqual(['gema×2', 'Machado Primitivo×1', 'Madeira×3']);

    fireEvent.click(within(inv).getByRole('button', { name: 'Peso' }));
    expect(within(inv).getByRole('button', { name: 'Peso' })).toHaveAttribute('aria-pressed', 'true');
    expect(items()).toEqual(['Madeira×3', 'Machado Primitivo×1', 'gema×2']);
    fireEvent.click(within(inv).getByRole('button', { name: 'Tipo' }));
    expect(items()).toEqual(['gema×2', 'Machado Primitivo×1', 'Madeira×3']);

    fireEvent.click(within(inv).getByRole('button', { name: 'Recurso' }));
    expect(items()).toEqual(['Madeira×3']);
    fireEvent.click(within(inv).getByRole('button', { name: 'Todos' }));
    expect(items()).toHaveLength(3);

    expect(within(inv).getByText('Toque num item para ver os detalhes.')).toBeInTheDocument();
    fireEvent.click(within(inv).getByRole('button', { name: 'Machado Primitivo ×1' }));
    const detail = within(inv).getByRole('region', { name: 'Detalhes do item' });
    expect(within(detail).getByRole('heading', { name: 'Machado Primitivo' })).toBeInTheDocument();
    expect(detail).toHaveTextContent('TipoFerramenta');
    expect(detail).toHaveTextContent('Peso2,0 kg cada · 2,0 kg no total');
    expect(detail).toHaveTextContent('Ferramenta paraaxe');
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
