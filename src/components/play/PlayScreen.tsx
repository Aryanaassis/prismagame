'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { AccountPanel } from './AccountPanel';
import type { GameSession } from '@/hooks/useGame';
import type { Axial, CharacterState, Portal, Tile, VisibleCharacterData } from '@/lib/game-client/protocol';
import { exploreOption, portalName } from '@/lib/game-client/portals';
import { merchantMarks, merchantOption } from '@/lib/game-client/trade-view';
import { ClanScreen } from './ClanScreen';
import { FloatingPanel, type MenuPoint } from './FloatingMenu';
import { dungeonOption, isDungeonLevel } from '@/lib/game-client/dungeon-view';
import { AuthPanel } from './AuthPanel';
import { CharacterPicker } from './CharacterPicker';
import { TileMenu } from './SidePanels';
import { InventoryScreen } from './InventoryScreen';
import { SkillsScreen } from './SkillsScreen';
import { useJourney } from '@/hooks/useJourney';
import { introTarget } from '@/lib/game-client/journey';
import { ActiveActions, JournalPanel, Notifications } from './ActivityPanels';
import { BottomNav, StatusBar, paneClass, type Screen } from './Cockpit';
import { HexMap, terrainLabel } from './HexMap';
import { actionProgress, jobEndsAt, locationText } from '@/lib/game-client/view-model';
import { journalEntry, type JournalEntry } from '@/lib/game-client/journal';
import { healthText } from '@/lib/game-client/hunt-view';
import { CellPanel, OverviewMap, ScaleSwitch, useOverview } from './OverviewMap';

/** Relógio de parede para a contagem regressiva (só exibição; o servidor decide o fim da ação). */
function useNow(intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function ErrorBanner({ message, onDismiss }: { message: string | null; onDismiss(): void }) {
  if (!message) return null;
  return (
    <div role="alert" className="mx-auto mb-4 flex max-w-3xl items-center justify-between rounded-md border border-destructive bg-destructive/10 px-4 py-2 text-sm">
      <span>{message}</span>
      <Button variant="ghost" size="sm" onClick={onDismiss}>
        Fechar
      </Button>
    </div>
  );
}

interface SidePanesProps {
  screen: Screen;
  session: GameSession;
  character: CharacterState;
  current: Tile | null;
  journal: readonly JournalEntry[];
  now: number;
  overview: Overview;
  /** Desktop: onde o hexágono foi clicado; o menu dele flutua ali (direção do PO). Null: o menu fica no painel. */
  menuAt: MenuPoint | null;
  onCloseMenu(): void;
}

type Overview = ReturnType<typeof useOverview>;

/**
 * Painel ao lado do mapa: uma tela por vez (DEC-55). No celular, na tela Mapa, ele tem a altura do conteúdo, mas
 * encolhe quando o mapa chega à altura mínima (45%) e então rola por dentro: a lista de ações do hexágono cresce com
 * o conteúdo do bioma (coletas e criaturas). Medido no T-701 da spec 006: com `shrink-0`, em 390×544, o mapa caía
 * para 28 px durante a caçada. Em celular alto e no desktop o painel cabe inteiro e não rola.
 */
function SidePanes(props: SidePanesProps) {
  const { screen, session, character, current, journal, now, overview, menuAt, onCloseMenu } = props;
  const { catalog } = session;
  const onMap = screen === 'map';
  const tileMenu = current ? <TileActions session={session} character={character} current={current} now={now} /> : null;
  return (
    <aside className={`flex min-h-0 flex-col overflow-y-auto pt-1.5 ${onMap ? '' : 'flex-1'} lg:col-start-2 lg:row-start-2 lg:flex-1 lg:p-3`}>
      <div data-testid="pane-map" className={paneClass(screen, 'map')}>
        <ActiveActions character={character} catalog={catalog} now={now} />
        {overview.scale !== 'local' ? (
          <CellPanel scale={overview.scale} cell={overview.cell} catalog={catalog} />
        ) : tileMenu && menuAt && onMap ? (
          <FloatingPanel at={menuAt} label="Ações do hexágono" onClose={onCloseMenu} className="max-h-[85vh] w-[340px] overflow-y-auto">
            {tileMenu}
          </FloatingPanel>
        ) : (
          tileMenu ?? <p className="px-1 text-xs text-muted-foreground">Selecione um hexágono para ver as ações.</p>
        )}
      </div>
      <div data-testid="pane-inventory" className={paneClass(screen, 'inventory')}>
        <InventoryScreen character={character} catalog={catalog} now={now} onCraft={(id) => void session.craft(id)} />
      </div>
      <OtherPanes screen={screen} session={session} character={character} journal={journal} />
    </aside>
  );
}

/** O menu do hexágono selecionado, com as ações ligadas à sessão. */
function TileActions({ session, character, current, now }: { session: GameSession; character: CharacterState; current: Tile; now: number }) {
  const { catalog } = session;
  if (!catalog) return null;
  return (
    <TileMenu
      tile={current}
      character={character}
      catalog={catalog}
      hunts={session.hunts}
      now={now}
      onGather={(id) => void session.gather(id, current.coord)}
      onMove={(t, level) => void session.move(t.coord, level)}
      onHunt={(id) => void session.hunt(id)}
      onBuild={(id) => void session.build(id, current.coord)}
      explore={exploreOption(current.coord, character, session.viewport?.portals, catalog)}
      onExplore={(id) => void session.explore(id)}
      onProspect={() => void session.prospect(current.coord)}
      onTerraform={() => void session.terraform()}
      dungeon={dungeonOption(current, character, session.viewport?.portals, catalog)}
      trade={merchantOption(current.coord, character, catalog)}
      onTrade={(request) => void session.trade(request)}
      onDungeon={(option) => void (option.kind === 'leave' ? session.leaveDungeon() : session.enterDungeon(option.portalId ?? ''))}
    />
  );
}

/** Desktop (≥1024 px, o `lg` da grade): lá o menu do hexágono flutua junto do mouse; no celular fica no painel. */
function useDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(min-width: 1024px)');
    const sync = () => setDesktop(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  return desktop;
}

/** Selecionar um hexágono; no desktop, guarda o ponto do clique para o menu flutuar ali. */
function useTileMenu(setSelected: (tile: Tile) => void) {
  const [at, setAt] = useState<MenuPoint | null>(null);
  const desktop = useDesktop();
  const close = useCallback(() => setAt(null), []);
  const select = (tile: Tile, point?: MenuPoint) => {
    setSelected(tile);
    setAt(desktop && point ? point : null);
  };
  return { at, close, select };
}

/** As telas que não dependem do hexágono: Skills, Clã (spec 021), Diário e Conta. */
function OtherPanes({ screen, session, character, journal }: Pick<SidePanesProps, 'screen' | 'session' | 'character' | 'journal'>) {
  // a tela de Clã relê a cada evento de clã
  const clanKey = session.events.filter((e) => e.type === 'CLAN_CHANGED').length;
  return (
    <>
      <div data-testid="pane-skills" className={paneClass(screen, 'skills')}>
        <SkillsScreen character={character} onToggleLock={(id, locked) => void session.toggleLock(id, locked)} />
      </div>
      <div data-testid="pane-clan" className={paneClass(screen, 'clan')}>
        {screen === 'clan' ? <ClanScreen me={character.id} load={session.loadClan} browse={session.browseClans} act={session.clanAction} reloadKey={clanKey} /> : null}
      </div>
      <div data-testid="pane-journal" className={paneClass(screen, 'journal')}>
        <JournalPanel entries={journal} />
      </div>
      <div data-testid="pane-account" className={paneClass(screen, 'account')}>
        <AccountPanel onDelete={session.deleteAccount} />
        <Button variant="ghost" className="w-full" onClick={() => void session.signOut()}>
          Sair
        </Button>
      </div>
    </>
  );
}

interface WorldProps {
  onMap: boolean;
  character: CharacterState;
  tiles: readonly Tile[];
  selected: Axial | null;
  onSelect(tile: Tile, at?: MenuPoint): void;
  /** Primeiro olhar da Jornada Inaugural (FR-016). */
  intro: boolean;
  overview: Overview;
  catalog: GameSession['catalog'];
  /** Portais vagantes do viewport (spec 014). */
  portals?: readonly Portal[];
  /** Outros personagens visíveis no raio (spec 022 FR-006). */
  characters?: readonly VisibleCharacterData[];
}

/** O mapa: no celular só na tela Mapa, com pelo menos 45% da coluna; no desktop sempre à vista, à esquerda (DEC-55). */
function World(props: WorldProps) {
  const { onMap, character, tiles, selected, onSelect, intro, overview, catalog, portals, characters } = props;
  const wisps = useMemo(() => (portals ?? []).map((p) => ({ coord: p.coord, kind: p.kind, name: portalName(p.kind, catalog) })), [portals, catalog]);
  const job = character.activeJob;
  const level = character.level ?? 0;
  const merchants = useMemo(() => merchantMarks(catalog, level), [catalog, level]);
  const destination = job?.destination && job.destination.level === level ? job.destination : null;
  // andando, a câmera segue o personagem; ao trocar de nível, recentra (spec 009 FR-012)
  const homeKey = destination ? `${character.id}@${character.position.q},${character.position.r}` : `${character.id}@${level}`;
  return (
    <section
      aria-label="Mundo"
      className={`${onMap ? 'flex' : 'hidden'} relative min-h-[45%] flex-1 rounded-lg lg:min-h-0 border bg-background p-1 lg:col-start-1 lg:row-span-2 lg:row-start-2 lg:m-3 lg:mr-0 lg:flex`}
    >
      <LevelBadge level={level} />
      <ScaleSwitch scale={overview.scale} onChange={overview.setScale} />
      {overview.map ? (
        <OverviewMap map={overview.map} position={character.position} catalog={catalog} selected={overview.cell} onSelect={overview.setCell} homeKey={homeKey} />
      ) : overview.scale !== 'local' ? (
        <p className="m-auto text-sm text-muted-foreground">Carregando o mapa…</p>
      ) : (
      <HexMap
        tiles={tiles}
        position={character.position}
        selected={selected}
        onSelect={onSelect}
        homeKey={homeKey}
        journey={intro ? { target: introTarget(tiles, character.position) } : null}
        destination={destination}
        portals={wisps}
        merchants={merchants}
        characters={characters}
      />
      )}
    </section>
  );
}

/** Andamento da ação para a faixa da barra de status; sem ação ou sem início conhecido (servidor antigo), nada. */
function jobProgress(character: CharacterState, now: number): number | null {
  const job = character.activeJob;
  if (!job || job.startedAt === undefined) return null;
  return actionProgress(job.startedAt, jobEndsAt(job), now);
}

/** O hexágono selecionado como está agora no viewport; null se saiu dele (depois de mover). */
function selectedTile(tiles: readonly Tile[], selected: Tile | null): Tile | null {
  if (!selected) return null;
  return tiles.find((t) => t.coord.q === selected.coord.q && t.coord.r === selected.coord.r) ?? null;
}

/** Antes do personagem carregar, o mapa agregado não tem posição: fica na escala Local. */
const NO_CHARACTER = { position: { q: 0, r: 0 }, level: 0 } as CharacterState;

function GameView({ session }: { session: GameSession }) {
  const [selected, setSelected] = useState<Tile | null>(null);
  const menu = useTileMenu(setSelected);
  const [screen, setScreen] = useState<Screen>('map');
  const now = useNow();
  const { character, viewport, catalog, events } = session;
  const journal = useMemo(() => events.map((e) => journalEntry(e, catalog)).filter((e): e is JournalEntry => e !== null), [events, catalog]);
  const journey = useJourney(character?.id ?? null, events, screen);
  const overview = useOverview(session.loadMap, character ?? NO_CHARACTER);
  if (!character || !viewport) return <p className="p-4 text-center text-muted-foreground">Carregando o mundo…</p>;
  const current = selectedTile(viewport.tiles, selected);
  // Tela única (DEC-55): celular = coluna (status, conteúdo, barra); desktop = grade com o mapa à esquerda e o painel
  // de uma tela por vez à direita. `lg:contents` faz do mapa e do painel células da grade no desktop.
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_360px]">
      <StatusBar
        name={character.name}
        location={locationText(character.position, viewport.tiles, terrainLabel)}
        connected={session.connected}
        health={character.health ? healthText(character.health, now) : null}
        coins={character.coins}
        progress={jobProgress(character, now)}
        screen={screen}
        onToggle={(s) => setScreen(screen === s ? 'map' : s)}
      />
      <div className="flex min-h-0 flex-col gap-2 p-2 lg:contents">
        <World onMap={screen === 'map'} character={character} tiles={viewport.tiles} selected={current?.coord ?? null} onSelect={menu.select} intro={journey.intro} overview={overview} catalog={catalog} portals={viewport.portals} characters={viewport.characters} />
        <SidePanes screen={screen} session={session} character={character} current={current} journal={journal} now={now} overview={overview} menuAt={menu.at} onCloseMenu={menu.close} />
      </div>
      <BottomNav screen={screen} onChange={setScreen} attention={journey} />
      <Notifications entries={journal} />
    </div>
  );
}

function PhaseBody({ session }: { session: GameSession }) {
  switch (session.phase) {
    case 'loading':
      return <p className="text-center text-muted-foreground">Conectando ao servidor…</p>;
    case 'signedOut':
      return <AuthPanel onSubmit={session.signIn} />;
    case 'choosing':
      return (
        <div className="mx-auto max-w-md space-y-4">
          <CharacterPicker characters={session.characters} onSelect={(id) => void session.select(id)} onCreate={session.createCharacter} onSignOut={() => void session.signOut()} />
          <AccountPanel onDelete={session.deleteAccount} />
        </div>
      );
    default:
      return <GameView session={session} />;
  }
}

export function PlayScreen({ session }: { session: GameSession }) {
  // Jogando, o cockpit é fixo na janela (DEC-55): não entra na altura do documento, então nada empurra a página
  // (nem o arredondamento do 100dvh, nem os elementos invisíveis do Next). Nas outras fases, página comum.
  const playing = session.phase === 'playing';
  return (
    <main className={playing ? 'fixed inset-0 flex flex-col bg-background' : 'min-h-screen bg-background p-4'}>
      <ErrorBanner message={session.error} onDismiss={session.dismissError} />
      <PhaseBody session={session} />
    </main>
  );
}

/** O nível fora da superfície: Caverna (spec 009) ou Masmorra (spec 018). */
function LevelBadge({ level }: { level: number }) {
  if (level !== -1 && !isDungeonLevel(level)) return null;
  return (
    <span data-testid="map-level" className="pointer-events-none absolute right-2 top-2 z-10 rounded bg-black/60 px-2 py-0.5 font-headline text-xs text-amber-100">
      {level === -1 ? 'Caverna' : 'Masmorra'}
    </span>
  );
}
