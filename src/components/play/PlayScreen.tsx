'use client';
import { serverNow } from '@/lib/game-client/server-clock';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DesktopDock, DesktopMiniJournal, DesktopTopBar, JourneyGuide, ShortcutHelpModal } from './DesktopHud';
import { FloatingEffects } from './FloatingEffects';
import { SocialScreen } from './SocialScreen';
import { JournalScreen } from './JournalScreen';
import type { Compose } from './MailFriends';
import { resolveShortcut } from '@/lib/game-client/desktop-shortcuts';
import { AccountPanel } from './AccountPanel';
import type { GameSession } from '@/hooks/useGame';
import type { Axial, CharacterState, FaunaEntityData, Portal, Tile, VisibleCharacterData } from '@/lib/game-client/protocol';
import { exploreOption, portalName } from '@/lib/game-client/portals';
import { useMapActions, type MapActions, type OpenWindow } from '@/hooks/useMapActions';
import { WindowHost } from './WindowHost';
import { merchantAt, merchantMarks } from '@/lib/game-client/trade-view';
import { ClanScreen } from './ClanScreen';
import { FloatingPanel, type MenuPoint } from './FloatingMenu';
import { dungeonOption, isDungeonLevel } from '@/lib/game-client/dungeon-view';
import { AuthPanel } from './AuthPanel';
import { CharacterPicker } from './CharacterPicker';
import { TileMenu } from './SidePanels';
import { hexDistance } from '@/lib/game-client/hex-layout';
import { objectsNear } from '@/lib/game-client/craft-view';
import { InventoryScreen, type InventoryTab } from './InventoryScreen';
import { stacksOf } from '@/lib/game-client/item-grid';
import { MagicScreen } from './MagicScreen';
import { SkillsScreen } from './SkillsScreen';
import { useJourney } from '@/hooks/useJourney';
import { introTarget } from '@/lib/game-client/journey';
import { ActiveActions, Notifications } from './ActivityPanels';
import { BottomNav, StatusBar, paneClass, type Screen } from './Cockpit';
import { HexMap, terrainLabel } from './HexMap';
import { actionProgress, jobEndsAt, locationText } from '@/lib/game-client/view-model';
import { journalEntry, type JournalEntry } from '@/lib/game-client/journal';
import { healthText } from '@/lib/game-client/hunt-view';
import { vesselAboard } from '@/lib/game-client/vessel-view';
import { runBlocked, toggleRun, vitalTexts } from '@/lib/game-client/vitals-view';
import { cycleGather } from '@/lib/game-client/gather-mode';
import { CellPanel, OverviewMap, TravelMenu, ScaleSwitch, useOverview } from './OverviewMap';

/** Relógio de parede só quando há contagem ativa (ação ou regeneração de vida; spec 039 FR-001). */
function useNow(active: boolean, intervalMs = 250): number {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!active) return;
    setNow(serverNow());
    const id = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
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
  desktop: boolean;
  onCloseDrawer(): void;
  actions: MapActions;
  /** Pedido de abrir a aba Criar (clique na bancada, na forja ou na fogueira). */
  openTab: OpenTab;
  /** Correio e amigos (spec 076): a carta a abrir e o aviso que relê. */
  social: SocialPane;
}

type SocialPane = { readonly compose: Compose | null; readonly reloadKey: number; write(to: string): void };

type OpenTab = { readonly tab: InventoryTab; readonly seq: number } | null;

type Overview = ReturnType<typeof useOverview>;

/**
 * Painel ao lado do mapa: uma tela por vez (DEC-55). No celular, na tela Mapa, ele tem a altura do conteúdo, mas
 * encolhe quando o mapa chega à altura mínima (45%) e então rola por dentro: a lista de ações do hexágono cresce com
 * o conteúdo do bioma (coletas e criaturas). Medido no T-701 da spec 006: com `shrink-0`, em 390×544, o mapa caía
 * para 28 px durante a caçada. Em celular alto e no desktop o painel cabe inteiro e não rola.
 */
function sideAsideClass(desktop: boolean, onMap: boolean, showCellDrawer: boolean): string {
  if (!desktop) return `flex min-h-0 flex-col overflow-y-auto pt-1.5 ${onMap ? '' : 'flex-1'}`;
  if (onMap && !showCellDrawer) return 'contents';
  return 'fixed bottom-20 right-3 top-28 z-20 flex w-[404px] flex-col overflow-y-auto rounded-xl border border-amber-500/35 bg-[#1b1612]/95 p-3 shadow-2xl backdrop-blur-sm';
}

function MapPaneBody(props: Pick<SidePanesProps, 'session' | 'character' | 'current' | 'now' | 'overview' | 'menuAt' | 'onCloseMenu' | 'desktop' | 'actions' | 'social'> & { onMap: boolean }) {
  const { session, character, current, now, overview, menuAt, onCloseMenu, desktop, actions, social, onMap } = props;
  if (overview.scale !== 'local') return overview.cell || !desktop ? <CellPanel scale={overview.scale} cell={overview.cell} catalog={session.catalog} /> : null;
  const tileMenu = current ? <TileActions session={session} character={character} current={current} now={now} actions={actions} write={social.write} onDone={onCloseMenu} /> : null;
  if (tileMenu && menuAt && onMap) {
    return (
      <FloatingPanel at={menuAt} label="Ações do hexágono" onClose={onCloseMenu} className="w-max min-w-[240px] max-w-[min(354px,calc(100vw-16px))]">
        {tileMenu}
      </FloatingPanel>
    );
  }
  if (tileMenu && !desktop) return tileMenu;
  return <p className={desktop ? 'sr-only' : 'px-1 text-xs text-muted-foreground'}>Selecione um hexágono para ver as ações.</p>;
}

function SidePanes(props: SidePanesProps) {
  const { screen, session, character, current, journal, now, overview, menuAt, onCloseMenu, desktop, onCloseDrawer, actions, openTab, social } = props;
  const onMap = screen === 'map';
  const showCellDrawer = overview.scale !== 'local' && overview.cell !== null;
  const mapPaneClass = desktop && onMap && !showCellDrawer ? 'contents' : paneClass(screen, 'map');
  return (
    <aside className={sideAsideClass(desktop, onMap, showCellDrawer)}>
      {desktop && !onMap ? (
        <div className="mb-2 flex items-center justify-end">
          <Button type="button" variant="ghost" size="sm" aria-label="Fechar painel" onClick={onCloseDrawer} className="h-7 gap-1 px-2 text-xs text-amber-200/80 hover:text-amber-100">
            <X className="h-3.5 w-3.5" /> Fechar (Esc)
          </Button>
        </div>
      ) : null}
      <div data-testid="pane-map" className={mapPaneClass}>
        <div className={desktop ? 'fixed right-3 top-28 z-20 w-72' : ''}>
          <ActiveActions character={character} catalog={session.catalog} now={now} onStop={() => void session.stopAuto()} />
        </div>
        <MapPaneBody session={session} character={character} current={current} now={now} overview={overview} menuAt={menuAt} onCloseMenu={onCloseMenu} desktop={desktop} actions={actions} social={social} onMap={onMap} />
      </div>
      <div data-testid="pane-inventory" className={paneClass(screen, 'inventory')}>
        <InventoryScreen character={character} catalog={session.catalog} now={now} nearby={objectsNear(session.viewport?.tiles ?? [], character.position)} openTab={openTab} onEquip={(slot, item) => void session.equip(slot, item)} onCraft={(id) => void session.craft(id)} onEat={(id, quality) => void session.eat(id, quality)} />
      </div>
      <OtherPanes screen={screen} session={session} character={character} journal={journal} social={social} />
    </aside>
  );
}

/** O menu do hexágono selecionado, com as ações ligadas à sessão; fecha o menu flutuante ao disparar uma ação. */
function TileActions({ session, character, current, now, actions, write, onDone }: { session: GameSession; character: CharacterState; current: Tile; now: number; actions: MapActions; write(to: string): void; onDone(): void }) {
  const { catalog } = session;
  if (!catalog) return null;
  const targets = (session.viewport?.characters ?? []).filter((c) => c.position.q === current.coord.q && c.position.r === current.coord.r);
  const run = (fn: () => Promise<void>) => { onDone(); actions.forget(); void fn(); };
  const open = (window: OpenWindow) => { onDone(); actions.open(window); };
  const near = hexDistance(current.coord, character.position) <= 1;
  const merchant = near && (character.level ?? 0) === 0 ? merchantAt(current.coord, catalog) : null;
  return (
    <TileMenu
      tile={current}
      character={character}
      catalog={catalog}
      hunts={session.hunts}
      now={now}
      onGather={(id) => run(() => session.gather(id, current.coord))}
      onMove={(t, level) => run(() => session.move(t.coord, level))}
      onHunt={(id, cast) => run(() => (cast ? session.hunt(id, cast) : session.hunt(id)))}
      loadMagic={session.loadMagic}
      onBuild={(id, mask) => run(() => (mask === undefined ? session.build(id, current.coord) : session.build(id, current.coord, mask)))}
      onDismantle={(id, mask) => run(() => session.dismantle(id, current.coord, mask))}
      explore={exploreOption(current.coord, character, session.viewport?.portals, catalog)}
      onExplore={(id) => run(() => session.explore(id))}
      onProspect={() => run(() => session.prospect(current.coord))}
      onTerraform={() => run(() => session.terraform())}
      dungeon={dungeonOption(current, character, session.viewport?.portals, catalog)}
      merchant={merchant?.name ?? null}
      onTrade={() => open({ kind: 'trade', at: current.coord })}
      onTalk={() => open({ kind: 'talk', at: current.coord })}
      onDungeon={(option) => run(() => (option.kind === 'leave' ? session.leaveDungeon() : session.enterDungeon(option.portalId ?? '')))}
      pvpTargets={targets}
      onAttack={(targetId) => run(() => session.pvpAttack(targetId))}
      onClaim={(forClan) => run(() => session.claimHex(forClan))}
      onAbandon={() => run(() => session.abandonHex())}
      auction={current.sanctuary ? { load: session.loadAuction, bid: async (amount) => run(() => session.bidLand(amount)) } : null}
      viewTiles={session.viewport?.tiles ?? []}
      viewerClanId={session.viewport?.viewerClanId ?? null}
      onSiege={(option) => run(() => session.siege(option))}
      onAttackTower={() => run(() => session.attackControlTower(current.coord))}
      onHold={(vesselId) => open({ kind: 'hold', vesselId })}
      onLetter={(name) => { onDone(); write(name); }}
      onFriend={(name) => run(async () => { await session.requestFriend(name); })}
      onReport={session.report}
      chest={near && (current.object ?? '').startsWith('CHEST_')}
      onChest={() => open({ kind: 'chest', at: current.coord })}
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

/** Selecionar um hexágono; no desktop, guarda o ponto do clique para o menu flutuar ali (nunca empurra o mapa). */
function useTileMenu(setSelected: (tile: Tile | null) => void) {
  const [at, setAt] = useState<MenuPoint | null>(null);
  const desktop = useDesktop();
  const close = useCallback(() => {
    setAt(null);
    if (desktop) setSelected(null);
  }, [desktop, setSelected]);
  const select = useCallback(
    (tile: Tile, point?: MenuPoint) => {
      setSelected(tile);
      setAt(desktop ? (point ?? { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 2) }) : null);
    },
    [desktop, setSelected],
  );
  return { at, close, select };
}

/** As telas que não dependem do hexágono: Skills, Clã (spec 021), Diário e Conta. */
function OtherPanes(props: Pick<SidePanesProps, 'screen' | 'session' | 'character' | 'journal' | 'social'>) {
  const { screen, session, character, journal, social } = props;
  // a tela de Clã relê a cada evento de clã
  const clanKey = session.events.filter((e) => e.type === 'CLAN_CHANGED').length;
  return (
    <>
      <div data-testid="pane-skills" className={paneClass(screen, 'skills')}>
        <SkillsScreen character={character} onToggleLock={(id, locked) => void session.toggleLock(id, locked)} />
      </div>
      <div data-testid="pane-magic" className={paneClass(screen, 'magic')}>
        {screen === 'magic' ? (
          <MagicScreen
            load={session.loadMagic}
            assembleGrimoire={session.assembleGrimoire}
            bindTome={session.bindTome}
            awakenSupreme={session.awakenSupreme}
            castSpell={session.castSpell}
          />
        ) : null}
      </div>
      <div data-testid="pane-clan" className={paneClass(screen, 'clan')}>
        {screen === 'clan' ? <ClanScreen me={character.id} load={session.loadClan} browse={session.browseClans} act={session.clanAction} reloadKey={clanKey} war={{ load: session.loadWars, declare: session.declareWar, buildTower: session.buildControlTower, browseClans: session.browseClans, loadClan: session.loadPublicClan }} /> : null}
      </div>
      <div data-testid="pane-social" className={paneClass(screen, 'social')}>
        {screen === 'social' ? <SocialScreen load={session.loadChat} send={session.sendChat} {...worldPanels(session, character)} social={{ actions: session, ...social }} /> : null}
      </div>
      <div data-testid="pane-journal" className={paneClass(screen, 'journal')}>
        <JournalScreen entries={journal} quests={{ load: session.loadQuests, act: session.questAction, character, catalog: session.catalog, reloadKey: `${session.events.filter((e) => e.type === 'QUEST_CHANGED' || e.type === 'ACTION_COMPLETED').length}@${character.position.q},${character.position.r}` }} />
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

/** Cidades e Mercado P2P da tela Social (spec 036/039), ligados à sessão. */
function worldPanels(session: GameSession, character: CharacterState) {
  const me = character.id;
  return {
    cities: { me, load: session.loadCities, found: session.foundCity, run: session.runForMayor, vote: session.voteMayor, setPolicy: session.setCityPolicy },
    market: { me, loadCities: session.loadCities, loadOrders: session.loadCityOrders, post: session.postSellOrder, buy: session.buyOrder, cancel: session.cancelOrder, catalog: session.catalog, inventory: character.inventory, stacks: stacksOf(character), at: { position: character.position, level: character.level ?? 0 } },
    contracts: { load: session.loadContracts, deliver: session.deliverContract, character, catalog: session.catalog },
    ranking: { loadClans: session.loadClanRankings, loadCharacters: session.loadCharacterRankings, loadClan: session.loadPublicClan },
  };
}

interface WorldProps {
  onMap: boolean;
  character: CharacterState;
  tiles: readonly Tile[];
  selected: Axial | null;
  onSelect(tile: Tile, at?: MenuPoint): void;
  actions: MapActions;
  onQuickMove(coord: Axial): void;
  /** Clique no mapa afastado: abre o menu da viagem longa (spec 071). */
  onSelectFar(coord: Axial, at: MenuPoint): void;
  /** Primeiro olhar da Jornada Inaugural (FR-016). */
  intro: boolean;
  overview: Overview;
  catalog: GameSession['catalog'];
  /** Portais vagantes do viewport (spec 014). */
  portals?: readonly Portal[];
  /** Outros personagens visíveis no raio (spec 022 FR-006). */
  characters?: readonly VisibleCharacterData[];
  /** Fauna viva visível no raio (spec 042 FR-004). */
  fauna?: readonly FaunaEntityData[];
}

function walkProps(character: CharacterState) {
  const level = character.level ?? 0;
  const job = character.activeJob;
  const destination = job?.destination && job.destination.level === level ? job.destination : null;
  const walkStep = job?.type === 'MOVE' && destination ? { target: job.target, completesAt: job.completesAt } : null;
  return { level, destination, walkStep, walkPath: job?.walkPath, vessel: vesselAboard(character)?.kind ?? null };
}

/** O mapa: no celular só na tela Mapa, com pelo menos 45% da coluna; no desktop sempre à vista, à esquerda (DEC-55). */
function World(props: WorldProps) {
  const { onMap, character, tiles, selected, onSelect, actions, onQuickMove, onSelectFar, intro, overview, catalog, portals, characters, fauna } = props;
  const [scaleReq, setScaleReq] = useState<{ scale: 'local' | 'region' | 'continent'; seq: number } | null>(null);
  const wisps = useMemo(() => (portals ?? []).map((p) => ({ coord: p.coord, kind: p.kind, name: portalName(p.kind, catalog) })), [portals, catalog]);
  const { level, destination, walkStep, walkPath, vessel } = walkProps(character);
  const merchants = useMemo(() => merchantMarks(catalog, level), [catalog, level]);
  const homeKey = `${character.id}@${level}`;
  const surface = level === 0;
  const chooseScale = useCallback((s: 'local' | 'region' | 'continent') => {
    overview.setScale(s);
    if (surface) setScaleReq((prev) => ({ scale: s, seq: (prev?.seq ?? 0) + 1 }));
  }, [overview, surface]);
  return (
    <section aria-label="Mundo" className={`${onMap ? 'flex' : 'hidden'} relative min-h-[45%] flex-1 rounded-lg border bg-background p-1 lg:flex lg:min-h-0 lg:rounded-none lg:border-0 lg:p-0`}>
      <LevelBadge level={level} />
      <ScaleSwitch scale={overview.scale} onChange={chooseScale} />
      {!surface && overview.map ? (
        <OverviewMap map={overview.map} position={character.position} catalog={catalog} selected={overview.cell} onSelect={overview.setCell} homeKey={homeKey} />
      ) : !surface && overview.scale !== 'local' ? (
        <p className="m-auto text-sm text-muted-foreground">Carregando o mapa…</p>
      ) : (
        <HexMap tiles={tiles} position={character.position} selected={selected} onSelect={onSelect} actionAt={actions.actionAt} onAct={actions.run} onQuickMove={onQuickMove} onSelectFar={onSelectFar} homeKey={homeKey} journey={intro ? { target: introTarget(tiles, character.position) } : null} destination={destination} walkStep={walkStep} walkPath={walkPath} portals={wisps} merchants={merchants} characters={characters} fauna={fauna} vessel={vessel} runBlocked={runBlocked(character, catalog)} showRaster={surface} lodMap={overview.map} selectedCell={overview.cell} onSelectCell={overview.setCell} catalog={catalog} scale={overview.scale} scaleRequest={scaleReq} onScaleChange={overview.setScale} />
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

/** Atalhos de teclado do desktop (spec 028 FR-004). */
function useDesktopShortcuts(enabled: boolean, onToggle: (s: Screen) => void, onClose: () => void, onHelp: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveShortcut({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, target: e.target as HTMLElement | null });
      if (!action) return;
      if (action.kind === 'run') toggleRun();
      else if (action.kind === 'gather') cycleGather();
      else if (action.kind === 'toggle') onToggle(action.screen);
      else if (action.kind === 'close') onClose();
      else onHelp();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, onToggle, onClose, onHelp]);
}

function CockpitBars(props: {
  desktop: boolean;
  character: CharacterState;
  location: string;
  connected: boolean;
  health: ReturnType<typeof healthText> | null;
  progress: number | null;
  now: number;
  screen: Screen;
  onToggle(s: Screen): void;
  onOpenHelp(): void;
  adminMode?: GameSession['adminMode'];
  catalog: GameSession['catalog'];
}) {
  const { desktop, character, location, connected, health, progress, now, screen, onToggle, onOpenHelp, adminMode, catalog } = props;
  if (desktop) {
    return <DesktopTopBar catalog={catalog} character={character} location={location} connected={connected} health={health} progress={progress} now={now} screen={screen} onToggle={onToggle} onOpenHelp={onOpenHelp} adminMode={adminMode} />;
  }
  return <StatusBar name={character.name} location={location} connected={connected} health={health} vitals={vitalTexts(character, now)} coins={character.coins} progress={progress} screen={screen} onToggle={onToggle} />;
}

function CockpitFooter(props: {
  desktop: boolean;
  screen: Screen;
  journal: readonly JournalEntry[];
  journey: ReturnType<typeof useJourney>;
  helpOpen: boolean;
  onChange(s: Screen): void;
  onToggleJournal(): void;
  onCloseHelp(): void;
}) {
  const { desktop, screen, journal, journey, helpOpen, onChange, onToggleJournal, onCloseHelp } = props;
  if (!desktop) return <BottomNav screen={screen} onChange={onChange} attention={journey} />;
  return (
    <>
      <JourneyGuide step={journey.step} onDismiss={journey.dismiss} />
      <DesktopMiniJournal entries={journal} onExpand={onToggleJournal} />
      <DesktopDock screen={screen} onChange={onChange} attention={journey} />
      <ShortcutHelpModal open={helpOpen} onClose={onCloseHelp} />
    </>
  );
}

const layoutClasses = (desktop: boolean) => ({
  root: desktop ? 'relative flex min-h-0 flex-1 flex-col' : 'grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto]',
  body: desktop ? 'relative flex min-h-0 flex-1' : 'flex min-h-0 flex-col gap-2 p-2',
});

const needsClock = (character: CharacterState | null): boolean => Boolean(character?.activeJob || character?.health?.fullAt || character?.vitals?.stamina.fullAt || character?.vitals?.mana.fullAt);

function gameDerived(character: CharacterState, viewport: NonNullable<GameSession['viewport']>, selected: Tile | null, now: number) {
  return {
    current: selectedTile(viewport.tiles, selected),
    location: locationText(character.position, viewport.tiles, terrainLabel),
    health: character.health ? healthText(character.health, now) : null,
    progress: jobProgress(character, now),
  };
}

/** O ponto escolhido no mapa afastado, para o menu da viagem longa (spec 071). */
function useFarPoint() {
  const [point, setPoint] = useState<{ readonly coord: Axial; readonly at: MenuPoint } | null>(null);
  const open = useCallback((coord: Axial, at: MenuPoint) => setPoint({ coord, at }), []);
  const close = useCallback(() => setPoint(null), []);
  return { point, open, close };
}

/** Escrever a alguém leva à tela Social, no Correio; o aviso de carta ou amizade relê as listas. */
function useSocialPane(events: GameSession['events'], setScreen: (s: Screen) => void): SocialPane {
  const [compose, setCompose] = useState<Compose | null>(null);
  const reloadKey = events.filter((e) => e.type === 'SOCIAL_CHANGED').length;
  const write = useCallback((to: string) => { setScreen('social'); setCompose((prev) => ({ to, seq: (prev?.seq ?? 0) + 1 })); }, [setScreen]);
  return useMemo(() => ({ compose, reloadKey, write }), [compose, reloadKey, write]);
}

/** Clicar numa bancada, forja ou fogueira abre o Inventário na aba Criar. */
function useCraftTab(setScreen: (s: Screen) => void) {
  const [openTab, setOpenTab] = useState<OpenTab>(null);
  const showCraft = () => { setScreen('inventory'); setOpenTab((prev) => ({ tab: 'craft', seq: (prev?.seq ?? 0) + 1 })); };
  return { openTab, showCraft };
}

const flipScreen = (s: Screen) => (prev: Screen) => (prev === s ? 'map' : s);

function GameView({ session }: { session: GameSession }) {
  const [selected, setSelected] = useState<Tile | null>(null);
  const desktop = useDesktop();
  const menu = useTileMenu(setSelected);
  const [screen, setScreen] = useState<Screen>('map');
  const [helpOpen, setHelpOpen] = useState(false);
  const { character, viewport, catalog, events } = session;
  const now = useNow(needsClock(character));
  const journal = useMemo(() => events.map((e) => journalEntry(e, catalog)).filter((e): e is JournalEntry => e !== null), [events, catalog]);
  const char = character ?? NO_CHARACTER;
  const journey = useJourney(character ? character.id : null, events, screen);
  const overview = useOverview(session.loadMap, char);
  const toggleScreen = useCallback((s: Screen) => setScreen(flipScreen(s)), []);
  const closeAll = useCallback(() => { setHelpOpen(false); menu.close(); setScreen('map'); }, [menu]);
  useDesktopShortcuts(desktop, toggleScreen, closeAll, useCallback(() => setHelpOpen((v) => !v), []));
  const far = useFarPoint();
  const { openTab, showCraft } = useCraftTab(setScreen);
  const social = useSocialPane(events, setScreen);
  const actions = useMapActions(session, showCraft);
  const quickMove = (to: Axial) => { actions.forget(); void session.move(to, char.level); };
  if (!character || !viewport) return <p className="p-4 text-center text-muted-foreground">Carregando o mundo…</p>;
  const { current, location, health, progress } = gameDerived(character, viewport, selected, now);
  const css = layoutClasses(desktop);
  return (
    <div className={css.root}>
      <CockpitBars catalog={catalog} desktop={desktop} character={character} location={location} connected={session.connected} health={health} progress={progress} now={now} screen={screen} onToggle={toggleScreen} onOpenHelp={() => setHelpOpen(true)} adminMode={session.adminMode} />
      <div className={css.body}>
        <World onMap={screen === 'map'} character={character} tiles={viewport.tiles} selected={current?.coord ?? null} onSelect={menu.select} actions={actions} onQuickMove={quickMove} onSelectFar={far.open} intro={journey.intro} overview={overview} catalog={catalog} portals={viewport.portals} characters={viewport.characters} fauna={viewport.fauna} />
        <SidePanes screen={screen} session={session} character={character} current={current} journal={journal} now={now} overview={overview} menuAt={menu.at} onCloseMenu={menu.close} desktop={desktop} onCloseDrawer={() => setScreen('map')} actions={actions} openTab={openTab} social={social} />
      </div>
      <CockpitFooter desktop={desktop} screen={screen} journal={journal} journey={journey} helpOpen={helpOpen} onChange={setScreen} onToggleJournal={() => toggleScreen('journal')} onCloseHelp={() => setHelpOpen(false)} />
      {far.point ? (
        <FloatingPanel at={far.point.at} label="Viagem" onClose={far.close} className="w-[280px]">
          <TravelMenu from={character.position} to={far.point.coord} afloat={vesselAboard(character) !== null} onTravel={(to) => { far.close(); void session.move(to, 0); }} />
        </FloatingPanel>
      ) : null}
      {catalog ? <WindowHost session={session} character={character} catalog={catalog} actions={actions} /> : null}
      <FloatingEffects events={events} catalog={catalog} />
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
