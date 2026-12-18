import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { buildPreview } from '@/lib/game-client/build-preview';
import type { CatalogCreature, LodMap, Viewport } from '@/lib/game-client/protocol';
import { PlayScreen } from '../PlayScreen';
import { CATALOG, EAST, HERO, ORIGIN, VIEW, session } from '../__fixtures__/session';

/** Ações Ativas do painel do Mapa (o Inventário repete a mesma região enquanto há ação; o jsdom não esconde o painel inativo). */
const activeOnMapPane = () => within(screen.getByTestId('pane-map'));
const activeOnMap = () => within(screen.getByTestId('pane-map')).getByRole('region', { name: 'Ações Ativas' });

/** Caçando o Javali (spec 006): vida parada, job HUNT com a criatura. */
const HUNTING = { ...HERO, health: { current: 76, max: 100, fullAt: null }, activeJob: { jobId: 'j', type: 'HUNT', resourceId: null, creatureId: 'wild-boar', target: ORIGIN, startedAt: 0, completesAt: 20_000 } };
const BOAR: CatalogCreature = {
  id: 'wild-boar', name: 'Javali', biomes: ['FOREST'], skill: 50, health: 40, damage: 6, attribute: 10, armor: 0,
  huntTimeMs: 12_000, loot: [], gainChance: 0.5, gainAmount: 1,
};
const WITH_BOAR = { ...CATALOG, creatures: [BOAR] };
/** Construção (spec 011): parede de 3 madeira, com martelo. */
const WALL = { id: 'wooden-wall', name: 'Parede de madeira', places: { object: 'WALL_WOOD' }, inputs: { wood: 3 }, requiredToolTag: 'hammer', skillId: 'crafting', baseTimeMs: 6000, gainChance: 0.3, gainAmount: 1 };
const HAMMER = { id: 'stone-hammer', name: 'Martelo de Pedra', type: 'TOOL', weightGrams: 1000, toolTag: 'hammer' };

describe('PlayScreen', () => {
  afterEach(() => {
    jest.useRealTimers();
    // a Jornada Inaugural guarda o "já visto" no navegador; cada teste começa do zero
    localStorage.clear();
  });

  it('LGPD: painel da conta oferece download dos dados e exclusão só com senha e confirmação', async () => {
    const s = session();
    render(<PlayScreen session={s} />);
    expect(screen.getByText('Baixar meus dados (JSON)')).toHaveAttribute('href', '/v1/accounts/me/export');
    const erase = screen.getByText('Excluir conta permanentemente');
    expect(erase).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Senha atual'), { target: { value: 'minha senha' } });
    expect(erase).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Entendo que a exclusão é permanente'));
    expect(erase).toBeEnabled();
    fireEvent.click(erase);
    await waitFor(() => expect(s.deleteAccount).toHaveBeenCalledWith('minha senha'));
  });

  it('LGPD: o painel também aparece na escolha de personagem (conta sem personagens)', () => {
    render(<PlayScreen session={session({ phase: 'choosing', characters: [] })} />);
    expect(screen.getByText('Minha conta e privacidade')).toBeInTheDocument();
  });

  it('fases de carregamento', () => {
    const { rerender } = render(<PlayScreen session={session({ phase: 'loading' })} />);
    expect(screen.getByText('Conectando ao servidor…')).toBeInTheDocument();
    rerender(<PlayScreen session={session({ character: null })} />);
    expect(screen.getByText('Carregando o mundo…')).toBeInTheDocument();
  });

  it('entrada: alterna para criar conta e envia credenciais', async () => {
    const s = session({ phase: 'signedOut' });
    render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByText('Não tem conta? Criar conta'));
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'a@b.co' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha bem longa' } });
    fireEvent.click(screen.getByText('Criar conta e entrar'));
    await waitFor(() => expect(s.signIn).toHaveBeenCalledWith('register', 'a@b.co', 'senha bem longa'));
    fireEvent.click(screen.getByText('Já tem conta? Entrar'));
    expect(screen.getAllByText('Entrar').length).toBeGreaterThan(0);
  });

  it('escolha de personagem: lista, seleciona, cria e sai', async () => {
    const s = session({ phase: 'choosing', characters: [{ id: 'c1', name: 'Ana', position: { q: 2, r: -1 } }] });
    render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByText('Ana'));
    expect(s.select).toHaveBeenCalledWith('c1');
    fireEvent.change(screen.getByLabelText('Novo personagem'), { target: { value: '  Bia  ' } });
    fireEvent.click(screen.getByText('Criar'));
    await waitFor(() => expect(s.createCharacter).toHaveBeenCalledWith('Bia'));
    fireEvent.click(screen.getByText('Sair'));
    expect(s.signOut).toHaveBeenCalled();
  });

  it('sem personagens mostra o convite para criar', () => {
    render(<PlayScreen session={session({ phase: 'choosing', characters: [] })} />);
    expect(screen.getByText('Você ainda não tem personagens.')).toBeInTheDocument();
  });

  it('desktop (direção do PO): o menu do hexágono flutua junto do mouse; Esc fecha sem abrir painel lateral', () => {
    const prevMatchMedia = window.matchMedia;
    const media = { matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() };
    window.matchMedia = jest.fn(() => media) as unknown as typeof window.matchMedia;
    try {
      const s = session();
      render(<PlayScreen session={s} />);
      // spec 028: atalho 'i' abre Inventário no desktop e 'Escape' fecha
      fireEvent.keyDown(window, { key: 'i' });
      expect(screen.getByTestId('pane-inventory')).not.toHaveClass('hidden');
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.getByTestId('pane-inventory')).toHaveClass('hidden');
      // spec 028: hover no hexágono mostra tooltip sem chamada extra ao servidor
      fireEvent.mouseEnter(screen.getByLabelText('Planície (1, 0)'));
      expect(screen.getByTestId('hex-hover-tooltip')).toHaveTextContent(/Planície.*1 m/);
      fireEvent.mouseLeave(screen.getByLabelText('Planície (1, 0)'));
      expect(screen.queryByTestId('hex-hover-tooltip')).toBeNull();
      // menu contextual flutuante junto do mouse
      fireEvent.click(screen.getByLabelText('Floresta (0, 0) — você está aqui'), { clientX: 300, clientY: 200 });
      const panel = screen.getByRole('dialog', { name: 'Ações do hexágono' });
      expect(panel).toHaveStyle({ left: '308px', top: '200px' });
      fireEvent.click(within(panel).getByRole('button', { name: 'Coletar Madeira' }));
      expect(s.gather).toHaveBeenCalledWith('wood', { q: 0, r: 0 });
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Ações do hexágono' })).toBeNull();
      // fechado o flutuante no desktop, nunca cai no painel lateral antigo (mantém o mapa 100% livre)
      expect(screen.queryByRole('button', { name: 'Coletar Madeira' })).toBeNull();
    } finally {
      window.matchMedia = prevMatchMedia;
    }
  });

  it('jogo: mapa, inventário com nomes e peso, skills e menu contextual', () => {
    const s = session();
    render(<PlayScreen session={s} />);
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('online')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Machado Primitivo ×1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /×2$/ })).toBeInTheDocument();
    expect(screen.getByText(/4,0 kg/)).toBeInTheDocument();
    expect(screen.getByText('10,5')).toBeInTheDocument();
    expect(screen.getByText('Selecione um hexágono para ver as ações.')).toBeInTheDocument();

    expect(screen.queryByTestId('selection')).toBeNull();
    fireEvent.click(screen.getByLabelText('Floresta (0, 0) — você está aqui'));
    expect(screen.getByTestId('selection')).toBeInTheDocument();
    expect(screen.getByLabelText('Floresta (0, 0) — você está aqui')).toHaveAttribute('aria-selected', 'true');
    // spec 040 (DEC-103): mapa contínuo renderizado em HTML5 Canvas 2D (zero polígonos SVG, 60 FPS no arrasto)
    expect(screen.queryByText('Fl')).toBeNull();
    expect(screen.queryByText('DE')).toBeNull();
    expect(screen.getByRole('grid', { name: 'Mapa' }).tagName).toBe('CANVAS');
    expect(screen.getByAltText('Paisagem: Floresta')).toHaveAttribute('src', '/biomes/forest.png');
    fireEvent.click(screen.getByRole('button', { name: 'Coletar Madeira' }));
    expect(s.gather).toHaveBeenCalledWith('wood', { q: 0, r: 0 });

    fireEvent.keyDown(screen.getByLabelText('Planície (1, 0)'), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Ir para cá · 1 m' }));
    expect(s.move).toHaveBeenCalledWith({ q: 1, r: 0 }, undefined);

    fireEvent.keyDown(screen.getByLabelText('DESCONHECIDO (3, 0)'), { key: 'x' });
    fireEvent.keyDown(screen.getByLabelText('DESCONHECIDO (3, 0)'), { key: ' ' });
    // a 3 m: anda até lá (spec 009)
    expect(screen.getByRole('button', { name: 'Ir para cá · 3 m' })).toBeEnabled();

    fireEvent.click(screen.getByLabelText('Travar Lenhador'));
    expect(s.toggleLock).toHaveBeenCalledWith('woodcutting', true);
    fireEvent.click(screen.getByText('Sair'));
    expect(s.signOut).toHaveBeenCalled();
  });

  it('ação em andamento, reconexão, skill desconhecida, item fora do catálogo e erro', () => {
    jest.useFakeTimers().setSystemTime(1_000_000);
    const traveling = { jobId: 'j', type: 'MOVE', resourceId: null, target: EAST, completesAt: 1_002_500 };
    const odd = { ...HERO, skills: [{ skillId: 'alquimia', value: 1, isLocked: true }], inventory: { gema: 1 }, activeJob: traveling };
    const s = session({ connected: false, catalog: null, error: 'Seu personagem já está ocupado.', character: odd });
    const { rerender } = render(<PlayScreen session={s} />);
    expect(screen.getByText('reconectando…')).toBeInTheDocument();
    // servidor antigo, sem startedAt: só o tempo restante, sem barra (spec 004, casos de borda)
    expect(activeOnMap()).toHaveTextContent('Viajando para Q 1, R 0faltam 2,5 s');
    expect(activeOnMapPane().queryByRole('progressbar', { name: /^Progresso de/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'gema ×1' })).toBeInTheDocument();
    expect(screen.getByText('alquimia')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Fechar'));
    expect(s.dismissError).toHaveBeenCalled();

    const gathering = { jobId: 'j', type: 'GATHER', resourceId: 'wood', target: ORIGIN, startedAt: 990_000, completesAt: 999_000 };
    const late = { ...s.character!, activeJob: gathering };
    rerender(<PlayScreen session={{ ...s, character: late }} />);
    // sem catálogo, o rótulo cai no genérico; relógio além do fim: barra cheia e "concluindo"
    expect(activeOnMap()).toHaveTextContent('Coletandoconcluindo…');
    expect(activeOnMapPane().getByRole('progressbar', { name: 'Progresso de Coletando' })).toHaveAttribute('aria-valuenow', '100');
    // a barra de peso também informa o valor ao leitor de tela (o wrapper do shadcn engolia `value`)
    expect(screen.getByRole('progressbar', { name: 'Peso do inventário' })).toHaveAttribute('aria-valuenow');
    act(() => {
      jest.advanceTimersByTime(300);
    });
    jest.useRealTimers();
  });

  it('Ações Ativas: barra (agora − início) / (fim − início) e tempo restante', () => {
    jest.useFakeTimers().setSystemTime(1_000_000);
    const job = { jobId: 'j', type: 'GATHER', resourceId: 'wood', target: ORIGIN, startedAt: 999_000, completesAt: 1_003_000 };
    render(<PlayScreen session={session({ character: { ...HERO, activeJob: job } })} />);
    expect(activeOnMap()).toHaveTextContent('Coletando Madeirafaltam 3,0 s');
    expect(activeOnMapPane().getByRole('progressbar', { name: 'Progresso de Coletando Madeira' })).toHaveAttribute('aria-valuenow', '25');
  });

  it('Ações Ativas numa caminhada (achado da prova da spec 009): barra e tempo até a chegada, não até o fim do passo', () => {
    jest.useFakeTimers().setSystemTime(1_000_000);
    const job = { jobId: 'w', type: 'MOVE', resourceId: null, target: { q: 1, r: 0 }, startedAt: 999_000, completesAt: 999_500, destination: { q: 3, r: 0, level: 0 as const }, arrivesAt: 1_003_000 };
    render(<PlayScreen session={session({ character: { ...HERO, activeJob: job } })} />);
    expect(activeOnMap()).toHaveTextContent('faltam 3,0 s');
    expect(activeOnMapPane().getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByTestId('job-strip')).toHaveStyle({ width: '25%' });
  });

  it('conclusão vira notificação que some em 4 s e fica no diário; início de ação só no diário', () => {
    jest.useFakeTimers();
    const started = { eventId: 1, type: 'ACTION_STARTED' as const, characterId: 'c1', jobId: 'j', occurredAt: 1_000, payload: { resourceId: 'wood', completesAt: 7_000 } };
    const done = { eventId: 2, type: 'ACTION_COMPLETED' as const, characterId: 'c1', jobId: 'j', occurredAt: 7_000, payload: { resourceId: 'wood', itemId: 'wood', quantity: 3, skillGain: 0 } };
    const s = session();
    const { rerender } = render(<PlayScreen session={s} />);
    rerender(<PlayScreen session={{ ...s, events: [started] }} />);
    const toasts = screen.getByRole('status', { name: 'Notificações' });
    expect(toasts).toBeEmptyDOMElement();
    rerender(<PlayScreen session={{ ...s, events: [done, started] }} />);
    expect(toasts).toHaveTextContent('+3 Madeira');
    // o mesmo evento de novo (re-render) não repete a notificação
    rerender(<PlayScreen session={{ ...s, events: [done, started] }} />);
    expect(toasts.children).toHaveLength(1);
    act(() => {
      jest.advanceTimersByTime(4_000);
    });
    expect(toasts).toBeEmptyDOMElement();
    const journal = screen.getByRole('region', { name: 'Diário da sessão (2)' });
    expect(journal).toHaveTextContent('+3 Madeira');
    expect(journal).toHaveTextContent('Começou: coletar Madeira');
  });

  it('barra de status: nome, local e conexão (Cap. III 2.1)', () => {
    render(<PlayScreen session={session()} />);
    const bar = screen.getByRole('banner');
    expect(bar).toHaveTextContent('Ana');
    expect(bar).toHaveTextContent('Floresta · Q 0, R 0');
    expect(bar).toHaveTextContent('online');
  });

  it('tela única (DEC-55): a barra de 5 ícones troca o painel; o mapa fica sempre à vista no desktop', () => {
    render(<PlayScreen session={session()} />);
    const nav = screen.getByRole('navigation', { name: 'Telas do jogo' });
    // a mesma barra no celular e no desktop: o painel mostra uma tela por vez em qualquer largura
    expect(nav).not.toHaveClass('lg:hidden');
    const map = screen.getByRole('button', { name: 'Mapa' });
    expect(map).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('region', { name: 'Mundo' })).not.toHaveClass('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Inventário' }));
    expect(screen.getByRole('button', { name: 'Inventário' })).toHaveAttribute('aria-current', 'page');
    expect(map).not.toHaveAttribute('aria-current');
    // no celular o mapa dá lugar à tela; no desktop ele continua ao lado
    expect(screen.getByRole('region', { name: 'Mundo' })).toHaveClass('hidden', 'lg:flex');
    expect(screen.getByTestId('pane-inventory')).not.toHaveClass('hidden');
    expect(screen.getByTestId('pane-map')).toHaveClass('hidden');
    expect(screen.getByTestId('pane-map')).not.toHaveClass('lg:flex');
    fireEvent.click(screen.getByRole('button', { name: 'Skills' }));
    expect(screen.getByTestId('pane-skills')).not.toHaveClass('hidden');
    expect(screen.getByTestId('pane-inventory')).toHaveClass('hidden');
    // Spec 034: Social agora está ativo e abre o chat regional/de clã
    fireEvent.click(screen.getByRole('button', { name: 'Social' }));
    expect(screen.getByTestId('pane-social')).not.toHaveClass('hidden');
    // spec 021: o Clã funciona
    fireEvent.click(screen.getByRole('button', { name: 'Clã' }));
    expect(screen.getByTestId('pane-clan')).not.toHaveClass('hidden');
    // Diário e Conta ficam na barra de status (o Cap. III fixa os 5 ícones da barra inferior)
    for (const [button, pane] of [['Diário', 'pane-journal'], ['Conta', 'pane-account']] as const) {
      fireEvent.click(screen.getByRole('button', { name: button }));
      expect(screen.getByTestId(pane)).not.toHaveClass('hidden');
      expect(screen.getByRole('button', { name: button })).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(screen.getByRole('button', { name: button }));
      expect(screen.getByTestId('pane-map')).not.toHaveClass('hidden');
    }
  });


  it('celular baixo (achado do T-701 da spec 006): o mapa guarda altura mínima e o menu rola dentro do painel', () => {
    render(<PlayScreen session={session()} />);
    // medido em 390×544: com o painel do tamanho do conteúdo, o mapa caía para 28 px durante a caçada
    const world = screen.getByRole('region', { name: 'Mundo' });
    expect(world).toHaveClass('min-h-[45%]', 'lg:min-h-0');
    // a coluna do celular não cresce com o conteúdo (achado da spec 009: "Caverna de Pedra · Q 22, R −123" levou a 404 px em 390)
    expect(world.parentElement!.parentElement).toHaveClass('grid-cols-[minmax(0,1fr)]');
    const panel = screen.getByTestId('pane-map').parentElement as HTMLElement;
    // o painel encolhe (sem shrink-0) e rola por dentro; no Mapa ele não cresce além do conteúdo
    expect(panel).not.toHaveClass('shrink-0');
    expect(panel).toHaveClass('min-h-0', 'overflow-y-auto');
    // nas outras telas o painel ocupa tudo, como antes
    fireEvent.click(screen.getByRole('button', { name: 'Inventário' }));
    expect(panel).toHaveClass('flex-1');
  });

  it('caça (spec 006 FR-013): vida na barra de status, Caçar no menu do hexágono com risco e motivo, Ações Ativas', () => {
    jest.useFakeTimers({ now: 0 });
    const hunts = {
      biome: 'FOREST',
      creatures: [
        { creatureId: 'wild-boar', name: 'Javali', risk: 'MEDIUM' as const, durationMs: 20_000, available: true, reason: null },
        { creatureId: 'wolf-pup', name: 'Filhote de Lobo', risk: 'HIGH' as const, durationMs: 30_000, available: false, reason: 'OVERWEIGHT' as const },
      ],
    };
    const s = session({ character: { ...HERO, health: { current: 76, max: 100, fullAt: 144_000 } }, hunts });
    const { rerender } = render(<PlayScreen session={s} />);
    // spec 007 FR-005: Vida em barra fina, com o número e o tempo até encher no nome acessível
    const vida = within(screen.getByRole('banner')).getByRole('meter', { name: 'Vida 76/100 · cheia em 2 min 24 s' });
    expect(vida).toHaveAttribute('aria-valuenow', '76');
    expect(vida).toHaveTextContent('76/100');
    fireEvent.click(screen.getByLabelText('Floresta (0, 0) — você está aqui'));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    fireEvent.click(within(menu).getByRole('tab', { name: 'Caçar' }));
    fireEvent.click(within(menu).getByRole('button', { name: /Caçar Javali · 20,0 s/ }));
    expect(s.hunt).toHaveBeenCalledWith('wild-boar');
    expect(within(menu).getByText('Risco médio')).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /Caçar Filhote de Lobo/ })).toBeDisabled();
    // o risco fica à direita da linha; o motivo (que não é a ocupação) fica sob a ação
    expect(within(menu).getByText('Risco alto')).toBeInTheDocument();
    expect(within(menu).getByText('Seu inventário está pesado demais.')).toBeInTheDocument();
    expect(within(menu).getByText('Caçar')).toBeInTheDocument();
    // vizinho não oferece caça: só no hexágono onde o personagem está
    fireEvent.click(screen.getByLabelText(/Planície \(1, 0\)/));
    expect(within(screen.getByRole('region', { name: 'Hexágono selecionado' })).queryByRole('button', { name: /Caçar/ })).toBeNull();
    // caçando: Ações Ativas nomeia a criatura e a vida fica parada
    rerender(<PlayScreen session={{ ...s, character: HUNTING, catalog: WITH_BOAR }} />);
    expect(activeOnMap()).toHaveTextContent('Caçando Javali');
    expect(within(screen.getByRole('banner')).getByRole('meter', { name: 'Vida 76/100 · sem regenerar durante a caçada' })).toBeInTheDocument();
  });

  it('servidor sem vida no personagem (anterior à spec 006) não mostra a vida', () => {
    render(<PlayScreen session={session()} />);
    expect(within(screen.getByRole('banner')).queryByText(/Vida/)).toBeNull();
  });

  it('sem ação em andamento, Ações Ativas some (spec 007 FR-004)', () => {
    render(<PlayScreen session={session()} />);
    expect(screen.queryByText('Livre para agir.')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Ações Ativas' })).toBeNull();
    expect(screen.queryByTestId('job-strip')).toBeNull();
  });

  it('ocupado (spec 007 FR-002 a FR-004): lista de comandos, motivo uma vez só e faixa de progresso', () => {
    jest.useFakeTimers().setSystemTime(1_000_000);
    const job = { jobId: 'j', type: 'GATHER', resourceId: 'wood', target: ORIGIN, startedAt: 999_000, completesAt: 1_003_000 };
    const hunts = { biome: 'FOREST', creatures: [{ creatureId: 'wild-boar', name: 'Javali', risk: 'LOW' as const, durationMs: 12_000, available: true, reason: null }] };
    render(<PlayScreen session={session({ character: { ...HERO, activeJob: job }, hunts })} />);
    expect(screen.getByTestId('job-strip')).toHaveStyle({ width: '25%' });
    fireEvent.click(screen.getByLabelText('Floresta (0, 0) — você está aqui'));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    expect(within(menu).getAllByText('Seu personagem já está ocupado.')).toHaveLength(1);
    expect(within(menu).getByText('Coletar')).toBeInTheDocument();
    const gather = within(menu).getByRole('button', { name: 'Coletar Madeira' });
    expect(gather).toBeDisabled();
    expect(gather).toHaveTextContent('Madeira');
    expect(gather).not.toHaveTextContent('Coletar');
    fireEvent.click(within(menu).getByRole('tab', { name: 'Caçar' }));
    const hunt = within(menu).getByRole('button', { name: /Caçar Javali/ });
    expect(hunt).toHaveTextContent('Javali');
    expect(hunt).toHaveTextContent('12,0 s');
    // âmbar com moderação: nenhuma ação do menu é botão cheio
    for (const b of within(menu).getAllByRole('button')) expect(b).not.toHaveClass('bg-primary');
    jest.useRealTimers();
  });

  it('uma notificação por vez (spec 007 FR-006): a mais recente fica, o diário guarda todas', () => {
    jest.useFakeTimers();
    const done = (eventId: number, quantity: number) => ({ eventId, type: 'ACTION_COMPLETED' as const, characterId: 'c1', jobId: 'j' + eventId, occurredAt: eventId, payload: { resourceId: 'wood', itemId: 'wood', quantity, skillGain: 0 } });
    const s = session();
    const { rerender } = render(<PlayScreen session={s} />);
    rerender(<PlayScreen session={{ ...s, events: [done(1, 2)] }} />);
    rerender(<PlayScreen session={{ ...s, events: [done(2, 5), done(1, 2)] }} />);
    const toasts = screen.getByRole('status', { name: 'Notificações' });
    expect(toasts.children).toHaveLength(1);
    expect(toasts).toHaveTextContent('+5 Madeira');
    expect(screen.getByRole('region', { name: 'Diário da sessão (2)' })).toHaveTextContent('+2 Madeira');
    jest.useRealTimers();
  });

  it('mundo de 1 m (spec 008 FR-010): objeto desenhado sobre o chão, no nome e no menu; árvore ao lado se coleta e bloqueia o passo', () => {
    const objects = [{ id: 'TREE', name: 'Árvore', blocks: true }, { id: 'BUSH', name: 'Arbusto', blocks: false }];
    const tiles = [...VIEW.tiles, { coord: { q: 0, r: 1 }, terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } }];
    const s = session({ catalog: { ...CATALOG, objects }, viewport: { ...VIEW, tiles } });
    render(<PlayScreen session={s} />);
    const tree = screen.getByLabelText('Floresta, Árvore (0, 1)');
    expect(tree.querySelector('[data-object="TREE"]')).not.toBeNull();
    // sem objeto, nenhum desenho por cima do chão
    expect(screen.getByLabelText('Planície (1, 0)').querySelector('[data-object]')).toBeNull();
    fireEvent.click(tree);
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    expect(within(menu).getByText('Árvore')).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole('tab', { name: 'Mover' }));
    expect(within(menu).getByRole('button', { name: 'Ir para cá · 1 m' })).toBeDisabled();
    expect(within(menu).getByText('Há algo sólido no caminho.')).toBeInTheDocument();
    fireEvent.click(within(menu).getAllByRole('tab')[0]!);
    fireEvent.click(within(menu).getByRole('button', { name: 'Coletar Madeira' }));
    expect(s.gather).toHaveBeenCalledWith('wood', { q: 0, r: 1 });
  });

  it('coleta por objeto (spec 010 FR-008): verbo no menu, toco desenhado e a hora da rebrota', () => {
    jest.useFakeTimers().setSystemTime(1_000_000);
    const objects = [{ id: 'TREE', name: 'Árvore', blocks: true, verb: 'Cortar' }, { id: 'STUMP', name: 'Toco', blocks: false }];
    const stump = { coord: { q: 1, r: 0 }, terrain: 'FOREST', object: 'STUMP', resources: {}, regrowsAt: 1_000_000 + 24 * 3_600_000 };
    const tree = { coord: { q: 0, r: 1 }, terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } };
    const tiles = [...VIEW.tiles.filter((t) => !(t.coord.q === 1 && t.coord.r === 0)), stump, tree];
    const s = session({ catalog: { ...CATALOG, objects }, viewport: { ...VIEW, tiles } });
    render(<PlayScreen session={s} />);
    const stumpHex = screen.getByLabelText('Floresta, Toco (1, 0)');
    expect(stumpHex.querySelector('[data-object="STUMP"] *')).not.toBeNull();
    fireEvent.click(stumpHex);
    expect(within(screen.getByRole('region', { name: 'Hexágono selecionado' })).getByText('Rebrota em ~24 h')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Floresta, Árvore (0, 1)'));
    // o grupo do menu leva o verbo do objeto; a linha, o que sai dele
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    expect(within(menu).getByText('Cortar')).toBeInTheDocument();
    expect(within(menu).queryByText('Coletar')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cortar Árvore' }));
    expect(s.gather).toHaveBeenCalledWith('wood', { q: 0, r: 1 });
  });

  it('construir (spec 080): categoria Construir com materiais e tempo; constrói ao lado', () => {
    const s = session({ catalog: { ...CATALOG, items: [...CATALOG.items, HAMMER], structures: [WALL], objects: [{ id: 'WALL_WOOD', name: 'Parede de madeira', blocks: true }] }, character: { ...HERO, inventory: { ...HERO.inventory, wood: 3, 'stone-hammer': 1 } } });
    render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByLabelText('Planície (1, 0)'));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    expect(within(menu).queryByRole('button', { name: 'Construir Parede de madeira' })).toBeNull();
    fireEvent.click(within(menu).getByRole('tab', { name: 'Construir' }));
    expect(within(menu).getByText('3 Madeira')).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole('button', { name: 'Construir Parede de madeira' }));
    expect(s.build).toHaveBeenCalledWith('wooden-wall', { q: 1, r: 0 });
  });

  it('desmontar (spec 049 FR-002): no Formato da parede, Desmontar manda à sessão só as faces que existem', () => {
    const walled = { coord: { q: 1, r: 0 }, terrain: 'PLAINS', object: null, resources: {}, wallType: 'WALL_WOOD', wallMask: 0b000111 };
    const tiles = [...VIEW.tiles.filter((t) => !(t.coord.q === 1 && t.coord.r === 0)), walled];
    const s = session({
      catalog: { ...CATALOG, items: [...CATALOG.items, HAMMER], structures: [WALL], objects: [{ id: 'WALL_WOOD', name: 'Parede de madeira', blocks: true }] },
      character: { ...HERO, inventory: { ...HERO.inventory, wood: 3, 'stone-hammer': 1 } },
      viewport: { ...VIEW, tiles },
    });
    render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByLabelText('Planície (1, 0)'));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    fireEvent.click(within(menu).getByRole('tab', { name: 'Construir' }));
    fireEvent.click(within(menu).getByRole('button', { name: 'Formato de Parede de madeira' }));
    fireEvent.click(within(menu).getByRole('button', { name: 'Desmontar 3 faces' }));
    expect(s.dismantle).toHaveBeenCalledWith('wooden-wall', { q: 1, r: 0 }, 0b000111);
  });

  it('prévia da obra (spec 051 FR-003): o Formato aberto publica a escolha no mapa; fechado, some', () => {
    const s = session({ catalog: { ...CATALOG, items: [...CATALOG.items, HAMMER], structures: [WALL], objects: [{ id: 'WALL_WOOD', name: 'Parede de madeira', blocks: true }] }, character: { ...HERO, inventory: { ...HERO.inventory, wood: 3, 'stone-hammer': 1 } } });
    render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByLabelText('Planície (1, 0)'));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    fireEvent.click(within(menu).getByRole('tab', { name: 'Construir' }));
    const shape = within(menu).getByRole('button', { name: 'Formato de Parede de madeira' });
    fireEvent.click(shape);
    expect(buildPreview()).toEqual({ coord: { q: 1, r: 0 }, kind: 'wall', mask: 63, currentMask: 0, material: 'WALL_WOOD' });
    fireEvent.click(within(menu).getByRole('button', { name: 'Metade' }));
    expect(buildPreview()?.mask).toBe(0b000111);
    fireEvent.click(shape);
    expect(buildPreview()).toBeNull();
  });

  it('baú (spec 053 FR-006): ao lado, o menu oferece Abrir baú e lê o conteúdo do hexágono certo', async () => {
    const chestTile = { coord: { q: 1, r: 0 }, terrain: 'PLAINS', object: 'CHEST_WOOD', resources: { wood: 2 } };
    const tiles = [...VIEW.tiles.filter((t) => !(t.coord.q === 1 && t.coord.r === 0)), chestTile];
    const s = session({ viewport: { ...VIEW, tiles } });
    render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByLabelText(/\(1, 0\)/));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    fireEvent.click(within(menu).getByRole('tab', { name: 'Lugar' }));
    fireEvent.click(within(menu).getByRole('button', { name: 'Abrir baú' }));
    // spec 075 FR-005: o baú abre numa janela, ao lado da mochila
    const box = await screen.findByRole('dialog', { name: 'Baú' });
    expect(s.loadChest).toHaveBeenCalledWith({ q: 1, r: 0 });
    expect(within(box).getByRole('list', { name: 'No baú' })).toBeInTheDocument();
    expect(within(box).getByRole('button', { name: 'Madeira ×2' })).toBeInTheDocument();
  });

  it('zoom (spec 012 FR-005): Região desenha as células; tocar numa mostra o resumo; Local volta ao mapa de hexágonos', async () => {
    const REGION: LodMap = {
      scale: 'region', radius: 5, level: 0,
      cells: [
        { i: 0, j: 0, center: ORIGIN, terrain: 'FOREST', terrainShare: 0.67, objects: { TREE: 31 } },
        { i: 1, j: 0, center: { q: 11, r: -5 }, terrain: 'PLAINS', terrainShare: 1, objects: {} },
      ],
    };
    const loadMap = jest.fn(async (_scale: 'region' | 'continent') => REGION);
    render(<PlayScreen session={session({ loadMap })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Região' }));
    expect(loadMap).toHaveBeenCalledWith('region');
    const cells = await screen.findAllByRole('gridcell', { name: /^Região: / });
    expect(cells).toHaveLength(2);
    expect(screen.getByText('Toque numa célula para ver o resumo.')).toBeInTheDocument();
    fireEvent.click(cells[1]!);
    expect(within(screen.getByRole('region', { name: 'Célula selecionada' })).getByText('Sem objetos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Região' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Local' }));
    expect(screen.queryByRole('region', { name: 'Célula selecionada' })).toBeNull();
    expect(screen.queryAllByRole('gridcell', { name: /^Região: / })).toHaveLength(0);
  });

  it('portais vagantes (spec 014 FR-007): luz no mapa, nome no hexágono, Explorar no menu e portal na Região', async () => {
    const portals = [{ id: 'P0.0', kind: 'HIDEOUT', coord: EAST, movesAt: 9e15 }];
    const catalog = { ...CATALOG, portals: { exploreMs: 5000, kinds: [{ id: 'HIDEOUT', name: 'Esconderijo' }] } };
    const REGION: LodMap = { scale: 'region', radius: 5, level: 0, cells: [{ i: 0, j: 0, center: ORIGIN, terrain: 'FOREST', terrainShare: 1, objects: {}, portal: 'HIDEOUT' }] };
    const s = session({ catalog, viewport: { ...VIEW, portals }, loadMap: jest.fn(async () => REGION) });
    render(<PlayScreen session={s} />);
    expect(screen.getByTestId('portal-wisp')).toHaveAttribute('data-kind', 'HIDEOUT');
    fireEvent.click(screen.getByLabelText('Planície, portal: Esconderijo (1, 0)'));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    expect(within(menu).getByText('Explorar')).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole('button', { name: 'Explorar Esconderijo' }));
    expect(s.explore).toHaveBeenCalledWith('P0.0');
    fireEvent.click(screen.getByRole('button', { name: 'Região' }));
    fireEvent.click(await screen.findByRole('gridcell', { name: /portal: Esconderijo$/ }));
    expect(within(screen.getByRole('region', { name: 'Célula selecionada' })).getByText('Portal vagante: Esconderijo')).toBeInTheDocument();
  });

  it('prospectar (spec 015 FR-005): na caverna, a Rocha ao lado tem o grupo Prospectar', () => {
    const catalog = {
      ...CATALOG,
      items: [...CATALOG.items, { id: 'pick', name: 'Picareta', type: 'TOOL', weightGrams: 1000, toolTag: 'pickaxe' }],
      objects: [{ id: 'ROCK', name: 'Rocha', blocks: true }],
      prospecting: { object: 'ROCK', timeMs: 12_000, requiredToolTag: 'pickaxe', skillId: 'mining' },
    };
    const viewport: Viewport = { center: ORIGIN, level: -1, radius: 1, tiles: [{ coord: ORIGIN, terrain: 'CAVE_STONE', resources: {} }, { coord: EAST, terrain: 'CAVE_STONE', object: 'ROCK', resources: { stone: 3 } }] };
    const s = session({ catalog, viewport, character: { ...HERO, level: -1, inventory: { pick: 1 } } });
    render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByLabelText(/Rocha \(1, 0\)/));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    fireEvent.click(within(menu).getByRole('tab', { name: 'Ofícios' }));
    expect(within(menu).getByText('Prospectar')).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole('button', { name: 'Prospectar Rocha' }));
    expect(s.prospect).toHaveBeenCalledWith(EAST);
  });

  it('terraformar (spec 017 FR-005): no próprio hexágono de Planície, o grupo Terraformar com o custo', () => {
    const catalog = {
      ...CATALOG,
      items: [...CATALOG.items, { id: 'fruit', name: 'Frutas', type: 'RESOURCE', weightGrams: 100, toolTag: null }],
      terraforming: [{ id: 'reforest', name: 'Reflorestar', from: ['PLAINS'], to: 'FOREST', inputs: { fruit: 10 }, steps: 1000, timeMs: 600_000, skillId: 'foraging' }],
    };
    const viewport: Viewport = { center: ORIGIN, radius: 1, tiles: [{ coord: ORIGIN, terrain: 'PLAINS', resources: {} }, { coord: EAST, terrain: 'PLAINS', resources: {} }] };
    const s = session({ catalog, viewport, character: { ...HERO, inventory: { fruit: 12 } } });
    render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByLabelText(/\(0, 0\)/));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    expect(within(menu).getByText('10 Frutas por passo · 1000 passos')).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole('button', { name: /^Reflorestar: / }));
    expect(s.terraform).toHaveBeenCalled();
  });

  it('mercador (spec 020 FR-005): saldo no topo, tenda no mapa, vender com o líquido da taxa', () => {
    const merchant = { id: 'orla', name: 'Mercador da Orla', at: EAST, buys: [{ itemId: 'boar-hide', price: 12 }], sells: [{ itemId: 'stone-axe', price: 60, stock: 3 }] };
    const catalog = {
      ...CATALOG,
      items: [...CATALOG.items, { id: 'boar-hide', name: 'Pele de Javali', type: 'RESOURCE', weightGrams: 800, toolTag: null }, { id: 'stone-axe', name: 'Machado de Pedra', type: 'TOOL', weightGrams: 2500, toolTag: 'axe' }],
      economy: { feeRate: 0.05, tradeMs: 2_000, restockMs: 3_600_000, merchants: [merchant] },
    };
    const s = session({ catalog, character: { ...HERO, inventory: { 'boar-hide': 3 }, coins: 7 } });
    render(<PlayScreen session={s} />);
    expect(screen.getByLabelText('7 moedas')).toBeInTheDocument();
    expect(screen.getByTestId('merchant-stall')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/mercador: Mercador da Orla \(1, 0\)/));
    const menu = screen.getByRole('region', { name: 'Hexágono selecionado' });
    // spec 075 FR-005: a banca abre numa janela; cada item com o preço líquido da taxa
    fireEvent.click(within(menu).getByRole('button', { name: 'Negociar com Mercador da Orla' }));
    const stall = screen.getByRole('dialog', { name: 'Mercador da Orla' });
    fireEvent.click(within(stall).getByRole('button', { name: 'Machado de Pedra ×1' }));
    expect(within(stall).getByRole('button', { name: 'Comprar Machado de Pedra' })).toBeDisabled();
    fireEvent.click(within(stall).getByRole('button', { name: 'Pele de Javali ×3' }));
    expect(within(stall).getByRole('button', { name: 'Vender 3 Pele de Javali' })).toHaveTextContent('(+34)');
    expect(within(stall).getByRole('button', { name: 'Vender 1 Pele de Javali' })).toHaveTextContent('(+11)');
    // clique direito leva a pilha inteira
    fireEvent.contextMenu(within(stall).getByRole('button', { name: 'Pele de Javali ×3' }));
    expect(s.trade).toHaveBeenCalledWith({ merchantId: 'orla', side: 'sell', itemId: 'boar-hide', quantity: 3 });
  });

  it('caverna e caminhada (spec 009 FR-012): descer pela entrada; o destino da caminhada aparece no mapa', () => {
    const objects = [{ id: 'ENTRANCE', name: 'Entrada de caverna', blocks: false, linksLevels: true }];
    const tiles = VIEW.tiles.map((t) => (t.coord.q === 1 && t.coord.r === 0 ? { ...t, object: 'ENTRANCE' } : t));
    const s = session({ catalog: { ...CATALOG, objects, climbTimeMs: 2142 }, viewport: { ...VIEW, tiles } });
    const { rerender } = render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByLabelText('Planície, Entrada de caverna (1, 0)'));
    fireEvent.click(screen.getByRole('button', { name: 'Descer à caverna · 1 m' }));
    expect(s.move).toHaveBeenCalledWith({ q: 1, r: 0 }, -1);
    expect(screen.queryByTestId('walk-destination')).toBeNull();
    const walking = { ...s.character!, activeJob: { jobId: 'w', type: 'MOVE', resourceId: null, target: { q: 1, r: 0 }, startedAt: 0, completesAt: 9, destination: { q: 3, r: 0, level: 0 as const }, arrivesAt: 99 } };
    rerender(<PlayScreen session={{ ...s, character: walking }} />);
    expect(screen.getByTestId('walk-destination')).toBeInTheDocument();
    // destino em outro nível não se marca no mapa à vista
    const below = { q: 3, r: 0, level: -1 as const };
    const walkingBelow = { ...walking, activeJob: { ...walking.activeJob, destination: below } };
    rerender(<PlayScreen session={{ ...s, character: walkingBelow }} />);
    expect(screen.queryByTestId('walk-destination')).toBeNull();
    // o mapa diz o nível: na superfície, nada; na caverna, um selo
    expect(screen.queryByText('Caverna', { selector: '[data-testid="map-level"]' })).toBeNull();
    const inCave = { ...s.character!, level: -1 as const };
    rerender(<PlayScreen session={{ ...s, character: inCave }} />);
    expect(screen.getByTestId('map-level')).toHaveTextContent('Caverna');
  });

  it('hexágono selecionado que sai do viewport (após mover) limpa o menu; ação indisponível mostra o motivo', () => {
    const s = session({ character: { ...HERO, inventory: {} } });
    const { rerender } = render(<PlayScreen session={s} />);
    fireEvent.click(screen.getByLabelText('Floresta (0, 0) — você está aqui'));
    expect(screen.getByText('Você não tem a ferramenta necessária.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Coletar Madeira' })).toBeDisabled();
    rerender(<PlayScreen session={{ ...s, viewport: { ...VIEW, tiles: VIEW.tiles.slice(1) } }} />);
    expect(screen.getByText('Selecione um hexágono para ver as ações.')).toBeInTheDocument();
  });
});
