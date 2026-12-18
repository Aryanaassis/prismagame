'use client';
/**
 * Sessão de jogo no cliente: autenticação, escolha de personagem e estado autoritativo.
 * Regra de ouro: o estado exibido vem SEMPRE do servidor (reconsulta a cada evento/reconexão).
 * Composta por hooks pequenos de responsabilidade única (feedback, mundo, eventos, conta).
 */
import { useTalk } from './useTalk';
import { serverNow } from '@/lib/game-client/server-clock';
import type { BoxContents } from '@/lib/game-client/box';
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { GameApi } from '@/lib/game-client/api';
import type { EventStreamHandlers } from '@/lib/game-client/events';
import { appendEvent } from '@/lib/game-client/journal';
import type { ApiResult, Axial, Catalog, CharacterRankingData, CharacterState, CharacterSummary, ChatChannel, ChatMessageData, CityData, CityPolicyInput, ClanCommand, ClanPublicData, ClanRankingData, ClanScreenData, ClanWarData, ContractData, EquipSlot, QuestBoardData, GameEvent, GearRef, HuntCast, InventoryStack, HuntOptions, Level, LodMap, LodScale, MagicCastResult, MagicScreenData, MarketOrderData, LandAuctionData, MarketQuotesData, Quality, RankingPage, TradeRequest, Viewport } from '@/lib/game-client/protocol';
import { errorMessage } from '@/lib/game-client/view-model';
import type { SiegeOption } from '@/lib/game-client/siege-view';
import { setGameCosts } from '@/lib/game-client/costs';
import { setFedUntil, setNourishment } from '@/lib/game-client/nourishment';
import { wantsRun } from '@/lib/game-client/vitals-view';
import { useSocial } from './useSocial';
import { gatherMode } from '@/lib/game-client/gather-mode';
import { nextPortalMove } from '@/lib/game-client/portals';

export type Phase = 'loading' | 'signedOut' | 'choosing' | 'playing';

export interface GameDeps {
  readonly api: GameApi;
  readonly openEvents: (handlers: EventStreamHandlers) => () => void;
  readonly viewportRadius?: number;
}

type Check = <T>(result: ApiResult<T>) => result is { ok: true; data: T };

/** Fase, erro e o personagem escolhido; `check` trata 401 (volta à entrada) e traduz erros. */
function useFeedback() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const selected = useRef<string | null>(null);
  const check = useCallback(<T,>(result: ApiResult<T>): result is { ok: true; data: T } => {
    if (result.ok) return true;
    if (result.status === 401) {
      selected.current = null;
      setPhase('signedOut');
    }
    setError(errorMessage(result.error));
    return false;
  }, []) as Check;
  return { phase, setPhase, error, setError, selected, check };
}

/** Folga depois da hora do servidor, e espera mínima quando os relógios discordam (sem laço apertado). */
const READY_MARGIN_MS = 250;
const READY_MIN_WAIT_MS = 1000;

/**
 * Ferido demais para caçar (achado do T-701): nenhum evento avisa quando a vida volta ao mínimo, então o cliente lê
 * de novo na hora que o servidor informou. Se a leitura ainda disser "ferido", vem outra hora e o ciclo se repete.
 */
function useRefreshWhenReady(hunts: HuntOptions | null, refresh: () => Promise<void>) {
  // depende da leitura, não só do número: a mesma hora devolvida de novo (relógios discordando) reagenda
  useEffect(() => {
    const readyAt = hunts?.healthReadyAt ?? null;
    if (readyAt === null) return;
    const wait = Math.max(readyAt - serverNow(), READY_MIN_WAIT_MS) + READY_MARGIN_MS;
    const timer = setTimeout(() => void refresh(), wait);
    return () => clearTimeout(timer);
  }, [hunts, refresh]);
}

/** Intervalo do processo de renascimento no servidor (spec 010, DEC-68 Q6): o objeto volta até esse tempo depois da hora. */
const REGROW_PROCESS_MS = 10_000;
/** A maior espera de um agendamento: depois dela, lê de novo e reagenda. */
const MAX_WAIT_MS = 3_600_000;

/**
 * Renascimento à vista (spec 010) e portais que andam (spec 014 FR-007): o servidor não manda evento quando o objeto
 * volta nem quando o portal anda, então o cliente lê o viewport de novo quando vence o mais próximo (o renascimento,
 * com a folga do processo). A nova leitura traz as próximas horas e reagenda.
 */
function useRefreshOnRegrowth(viewport: Viewport | null, refresh: () => Promise<void>) {
  useEffect(() => {
    const regrowths = (viewport?.tiles ?? []).flatMap((t) => (t.regrowsAt === undefined ? [] : [t.regrowsAt + REGROW_PROCESS_MS]));
    const portal = nextPortalMove(viewport?.portals);
    const times = portal === null ? regrowths : [...regrowths, portal];
    if (times.length === 0) return;
    // o navegador dispara na hora um prazo acima de 24,8 dias (cascalho: 180; barco: 30): sem o teto, virava um laço
    const wait = Math.min(Math.max(Math.min(...times) - serverNow(), READY_MIN_WAIT_MS), MAX_WAIT_MS);
    const timer = setTimeout(() => void refresh(), wait);
    return () => clearTimeout(timer);
  }, [viewport, refresh]);
}

/** Aplica o passo de caminhada direto do evento WebSocket do servidor (0 ms de latência; spec 041). */
function applyWalkProgress(prev: CharacterState | null, event: GameEvent): CharacterState | null {
  if (!prev || prev.id !== event.characterId) return prev;
  const p = event.payload as { at?: { q: number; r: number; level?: number }; next?: { q: number; r: number }; completesAt?: number; arrivesAt?: number };
  if (!p.at || typeof p.at.q !== 'number' || typeof p.at.r !== 'number') return prev;
  const nextPos = { q: p.at.q, r: p.at.r };
  const job = prev.activeJob;
  const restPath = job?.walkPath ? job.walkPath.slice(1) : undefined;
  const activeJob = job && p.next && typeof p.completesAt === 'number'
    ? { ...job, target: { q: p.next.q, r: p.next.r }, completesAt: p.completesAt, ...(typeof p.arrivesAt === 'number' ? { arrivesAt: p.arrivesAt } : {}), ...(restPath ? { walkPath: restPath } : {}) }
    : job;
  return { ...prev, position: nextPos, ...(typeof p.at.level === 'number' ? { level: p.at.level } : {}), activeJob };
}

/** Mantém a fauna viva em movimento na tela mesmo quando o personagem está parado (spec 042). */
function useFaunaPoll(
  api: GameApi,
  radius: number,
  selected: MutableRefObject<string | null>,
  { viewportCenter, latestView }: Pick<WorldWriters, 'viewportCenter' | 'latestView'>,
  active: boolean,
  onViewport: (v: Viewport) => void,
) {
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => {
      const id = selected.current;
      if (!id) return;
      // uma leitura pedida depois desta é mais nova: esta não grava por cima
      const view = latestView.current;
      void api.viewport(id, radius).then((v) => { if (v.ok && view === latestView.current) { viewportCenter.current = v.data.center; onViewport(v.data); } });
    }, 2_000);
    return () => clearInterval(timer);
  }, [active, api, onViewport, radius, selected, viewportCenter, latestView]);
}

function movedFarFromCenter(at: Axial | undefined, vc: Axial | null): at is Axial {
  return Boolean(at && vc && Math.abs(at.q - vc.q) + Math.abs(at.r - vc.r) >= 8);
}

interface WorldWriters {
  readonly setCharacter: (c: CharacterState) => void;
  readonly setViewport: (v: Viewport) => void;
  readonly setHunts: (h: HuntOptions | null) => void;
  readonly viewportCenter: MutableRefObject<Axial | null>;
  /** Número da última leitura de viewport pedida (também pelo passo da caminhada). */
  readonly latestView: MutableRefObject<number>;
}

/**
 * Releitura do mundo. Várias podem estar em voo e responder fora de ordem: só a mais recente grava. A antiga que
 * chegava por último prendia a barra de ação com uma ação que já tinha acabado.
 */
function useOrderedRefresh(api: GameApi, radius: number, selected: MutableRefObject<string | null>, check: Check, w: WorldWriters) {
  const latest = useRef(0);
  // os setters do useState e as refs são estáveis: `w` é recriado a cada renderização, os membros não
  const { setCharacter, setViewport, setHunts, viewportCenter, latestView } = w;
  return useCallback(async () => {
    const id = selected.current;
    if (!id) return;
    const mine = ++latest.current;
    const view = ++latestView.current;
    const [c, v, h] = await Promise.all([api.character(id), api.viewport(id, radius), api.hunts(id)]);
    if (mine !== latest.current) return;
    if (check(c)) { setFedUntil(c.data.fedUntil); setCharacter(c.data); }
    if (check(v) && view === latestView.current) { viewportCenter.current = v.data.center; setViewport(v.data); }
    // servidor anterior à Lei da Espada não tem a rota: sem caça, sem mensagem de erro (o personagem já trata o 401)
    setHunts(h.ok ? h.data : null);
  }, [api, check, radius, selected, setCharacter, setViewport, setHunts, viewportCenter, latestView]);
}

/** Estado autoritativo do personagem escolhido: catálogo, personagem e viewport. */
function useWorld(api: GameApi, radius: number, selected: MutableRefObject<string | null>, check: Check) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [character, setCharacter] = useState<CharacterState | null>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [hunts, setHunts] = useState<HuntOptions | null>(null);

  const viewportCenter = useRef<Axial | null>(null);
  const latestView = useRef(0);
  const refreshWorld = useOrderedRefresh(api, radius, selected, check, { setCharacter, setViewport, setHunts, viewportCenter, latestView });

  const applyProgress = useCallback((event: GameEvent) => {
    setCharacter((prev) => applyWalkProgress(prev, event));
    const at = (event.payload as { at?: Axial }).at;
    const id = selected.current;
    if (id && movedFarFromCenter(at, viewportCenter.current)) {
      viewportCenter.current = at;
      const view = ++latestView.current;
      void api.viewport(id, radius).then((v) => { if (v.ok && view === latestView.current) setViewport(v.data); });
    }
  }, [api, radius, selected]);

  const ensureCatalog = useCallback(async () => {
    if (catalog) return;
    const result = await api.catalog();
    if (check(result)) { setGameCosts(result.data.costs); setNourishment(result.data); setCatalog(result.data); }
  }, [api, catalog, check]);

  const clear = useCallback(() => {
    setCharacter(null);
    setViewport(null);
    setHunts(null);
  }, []);

  useRefreshWhenReady(hunts, refreshWorld);
  useRefreshOnRegrowth(viewport, refreshWorld);
  useFaunaPoll(api, radius, selected, { viewportCenter, latestView }, Boolean(viewport?.fauna), setViewport);

  return { catalog, character, viewport, hunts, refreshWorld, applyProgress, ensureCatalog, clear };
}

/**
 * Fluxo de eventos enquanto se joga: eventos do personagem e reconexões disparam reconsulta. Os eventos da sessão
 * ficam em `events` (mais novo primeiro, sem repetir), para o diário e as notificações (spec 004 FR-011).
 */
function useEventFeed(
  active: boolean,
  deps: { openEvents: GameDeps['openEvents']; selected: MutableRefObject<string | null>; refreshWorld: () => Promise<void>; applyProgress: (e: GameEvent) => void; onSessionEnded: () => void },
) {
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<GameEvent | null>(null);
  const [events, setEvents] = useState<GameEvent[]>([]);
  const { openEvents, selected, refreshWorld, applyProgress, onSessionEnded } = deps;

  useEffect(() => {
    if (!active) return undefined;
    return openEvents({
      onEvent: (event) => {
        if (event.characterId !== selected.current) return;
        setLastEvent(event);
        setEvents((list) => appendEvent(list, event));
        if (event.type === 'ACTION_PROGRESS') {
          applyProgress(event);
          return;
        }
        // o clã não muda o mundo: a tela de Clã relê sozinha (spec 021)
        if (event.type !== 'CLAN_CHANGED' && event.type !== 'SOCIAL_CHANGED') void refreshWorld();
      },
      onConnected: () => {
        setConnected(true);
        void refreshWorld();
      },
      onDisconnected: () => setConnected(false),
      onSessionEnded,
    });
  }, [active, openEvents, refreshWorld, applyProgress, selected, onSessionEnded]);

  return { connected, lastEvent, events };
}

/** Espera entre tentativas enquanto o servidor não responde na abertura. */
const OPENING_RETRY_MS = 3_000;

/** Raio de visão do jogador, em hexes (spec 040: preenche telas largas edge-to-edge; servidor aceita até 20). */
export const VIEW_RADIUS = 18;

async function fetchCharactersOrAutoLogin(api: GameApi) {
  const first = await api.listCharacters();
  if (!first.ok && first.status === 401 && api.devAutoLogin) {
    const auto = await api.devAutoLogin();
    if (auto.ok) return api.listCharacters();
  }
  return first;
}

/** Abre a sessão; com o servidor fora do ar, tenta de novo sozinho (a tela de espera não tem botão). */
function useOpening(open: () => Promise<boolean>, setError: (message: string | null) => void) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    let failed = false;
    const attempt = async () => {
      const opened = await open();
      if (!live) return;
      if (opened) {
        if (failed) setError(null);
        return;
      }
      failed = true;
      timer = setTimeout(() => void attempt(), OPENING_RETRY_MS);
    };
    void attempt();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [open, setError]);
}

export function useGame({ api, openEvents, viewportRadius = VIEW_RADIUS }: GameDeps) {
  const fb = useFeedback();
  const { selected, check, setPhase, setError } = fb;
  const world = useWorld(api, viewportRadius, selected, check);
  // Logout em outra aba, conta eliminada ou sessão expirada: o servidor fecha o fluxo (4001) e a tela volta ao login.
  const sessionEnded = useCallback(() => setPhase('signedOut'), [setPhase]);
  const feed = useEventFeed(fb.phase === 'playing', { openEvents, selected, refreshWorld: world.refreshWorld, applyProgress: world.applyProgress, onSessionEnded: sessionEnded });
  const [characters, setCharacters] = useState<CharacterSummary[]>([]);

  const refreshCharacters = useCallback(async () => {
    const result = await fetchCharactersOrAutoLogin(api);
    if (!result.ok && result.status === 401) { setPhase('signedOut'); return true; }
    if (!check(result)) return false;
    setCharacters(result.data.characters);
    setPhase('choosing');
    return true;
  }, [api, check, setPhase]);

  useOpening(refreshCharacters, setError);

  const account = useAccount({ api, check, setError, setPhase, selected, refreshCharacters, world });

  /** Comando de jogo: o servidor valida; em sucesso, reconsulta (o evento também reconsultará). */
  const command = useCallback(
    async (send: (id: string) => Promise<ApiResult<unknown>>) => {
      const id = selected.current;
      if (!id) return;
      setError(null);
      if (check(await send(id))) await world.refreshWorld();
    },
    [check, selected, setError, world],
  );

  const adminMode = useAdminMode(api, world.character?.id ?? null, world.refreshWorld);
  const magic = useMagicActions(api, check, selected, world.refreshWorld);
  return {
    phase: fb.phase, ...useLoaders(api, check, selected), ...useTalk(api, check, selected, world.refreshWorld), ...magic, characters,
    catalog: world.catalog, character: world.character, viewport: world.viewport, hunts: world.hunts,
    error: fb.error, connected: feed.connected, lastEvent: feed.lastEvent, events: feed.events,
    ...account, ...actionCommands(api, command, world.character?.position ?? { q: 0, r: 0 }),
    ...(adminMode.available ? { adminMode } : {}),
    dismissError: () => setError(null),
  };
}

/** Ações e leitura do Sistema de Magias (spec 046; DEC-110). */
function useMagicActions(api: GameApi, check: Check, selected: MutableRefObject<string | null>, refreshWorld: () => Promise<void>) {
  const loadMagic = useCallback(async (): Promise<MagicScreenData | null> => {
    const id = selected.current;
    if (!id || !api.magic) return null;
    const res = await api.magic(id);
    return check(res) && res.ok ? res.data : null;
  }, [api, check, selected]);
  const assembleGrimoire = useCallback(async (grimoireId: string): Promise<boolean> => {
    const id = selected.current;
    if (!id || !api.assembleGrimoire) return false;
    const ok = check(await api.assembleGrimoire(id, grimoireId));
    if (ok) await refreshWorld();
    return ok;
  }, [api, check, refreshWorld, selected]);
  const bindTome = useCallback(async (tomeId: string): Promise<boolean> => {
    const id = selected.current;
    if (!id || !api.bindTome) return false;
    const ok = check(await api.bindTome(id, tomeId));
    if (ok) await refreshWorld();
    return ok;
  }, [api, check, refreshWorld, selected]);
  const awakenSupreme = useCallback(async (): Promise<boolean> => {
    const id = selected.current;
    if (!id || !api.awakenSupreme) return false;
    const ok = check(await api.awakenSupreme(id));
    if (ok) await refreshWorld();
    return ok;
  }, [api, check, refreshWorld, selected]);
  const castSpell = useCallback(async (spellId: string, mitigationItemId?: string): Promise<MagicCastResult | null> => {
    const id = selected.current;
    if (!id || !api.castSpell) return null;
    const res = await api.castSpell(id, spellId, mitigationItemId);
    if (!check(res) || !res.ok) return null;
    await refreshWorld();
    return res.data;
  }, [api, check, refreshWorld, selected]);
  return { loadMagic, assembleGrimoire, bindTome, awakenSupreme, castSpell };
}

/** Modo Admin ativável (DEC-109): consulta se disponível para a sessão e permite alternar no HUD. */
function useAdminMode(api: GameApi, characterId: string | null, refreshWorld: () => Promise<void>) {
  const [state, setState] = useState({ available: false, enabled: false });
  useEffect(() => {
    if (!characterId || !api.getAdminMode) { setState({ available: false, enabled: false }); return; }
    let live = true;
    void api.getAdminMode(characterId).then((r) => { if (live && r.ok) setState(r.data); });
    return () => { live = false; };
  }, [api, characterId]);
  const toggle = useCallback(async () => {
    if (!characterId || !api.setAdminMode) return;
    const res = await api.setAdminMode(characterId, !state.enabled);
    if (!res.ok) return;
    setState((prev) => ({ ...prev, enabled: res.data.enabled }));
    await refreshWorld();
  }, [api, characterId, refreshWorld, state.enabled]);
  return { available: state.available, enabled: state.enabled, toggle };
}

/** Mapa agregado (spec 012): leitura sob demanda, sem mexer no estado do jogo; falha vira null (e a mensagem). */
function useLoadMap(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }) {
  return useCallback(
    async (scale: LodScale): Promise<LodMap | null> => {
      const id = selected.current;
      if (!id) return null;
      const result = await api.lodMap(id, scale);
      return check(result) && result.ok ? result.data : null;
    },
    [api, check, selected],
  );
}

/** Leituras sob demanda: o mapa agregado (spec 012), Clã (021/022), Social/Chat (034) e Mundo (036). */
function useLoaders(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }) {
  return {
    loadMap: useLoadMap(api, check, selected),
    loadClan: useLoadClan(api, check, selected),
    loadChest: useLoadChest(api, check, selected),
    loadHold: useLoadHold(api, check, selected),
    browseClans: useBrowseClans(api, check),
    ...useRankings(api, check),
    loadQuotes: useLoadQuotes(api, selected),
    loadAuction: useLoadAuction(api, selected),
    loadChat: useLoadChat(api, check, selected),
    sendChat: useSendChat(api, check, selected),
    ...useSocial(api, check, selected),
    loadContracts: useLoadContracts(api, check),
    loadQuests: useLoadQuests(api, check, selected),
    ...useWorldLoaders(api, check, selected),
  };
}

/** Leituras de Cidades, Mercado P2P e Guerra de Clãs (spec 036). */
function useWorldLoaders(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }) {
  const loadCities = useCallback(async (): Promise<readonly CityData[] | null> => {
    const result = await api.listCities();
    return check(result) && result.ok ? result.data.cities : null;
  }, [api, check]);
  const loadCityOrders = useCallback(async (cityId: string): Promise<readonly MarketOrderData[] | null> => {
    const id = selected.current;
    if (!id) return null;
    const result = await api.listCityOrders(id, cityId);
    return check(result) && result.ok ? result.data.orders : null;
  }, [api, check, selected]);
  const loadWars = useCallback(async (): Promise<readonly ClanWarData[] | null> => {
    const id = selected.current;
    if (!id) return null;
    const result = await api.listWars(id);
    return check(result) && result.ok ? result.data.wars : null;
  }, [api, check, selected]);
  return { loadCities, loadCityOrders, loadWars };
}

/** Parar a coleta automática (spec 079); servidor sem a rota não recebe nada. */
const stopVia = (api: GameApi, id: string): Promise<ApiResult<unknown>> => (api.stopAuto ? api.stopAuto(id) : Promise.resolve({ ok: true as const, data: undefined }));

/** Coletar no modo escolhido (spec 079): um golpe não manda modo. */
function gatherVia(api: GameApi, id: string, resourceId: string, target: Axial): Promise<ApiResult<unknown>> {
  const mode = gatherMode();
  return mode ? api.gather(id, resourceId, target, mode) : api.gather(id, resourceId, target);
}

/** Entregar num contrato (spec 077); servidor sem a rota não recebe nada. */
function deliverVia(api: GameApi, id: string, contractId: string, quantity: number): Promise<ApiResult<unknown>> {
  return api.deliver ? api.deliver(id, contractId, quantity) : Promise.resolve({ ok: true as const, data: undefined });
}

/** Aceitar, avançar ou desistir de uma missão (spec 078). */
function questVia(api: GameApi, id: string, questId: string, action: 'accept' | 'advance' | 'abandon'): Promise<ApiResult<unknown>> {
  return api.questAction ? api.questAction(id, questId, action) : Promise.resolve({ ok: true as const, data: undefined });
}

/** O quadro de missões do personagem (spec 078). */
function useLoadQuests(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }) {
  return useCallback(async (): Promise<QuestBoardData | null> => {
    const id = selected.current;
    if (!id || !api.quests) return null;
    const result = await api.quests(id);
    return check(result) && result.ok ? result.data : null;
  }, [api, check, selected]);
}

/** O edital dos Relicários (spec 077): público, sem personagem. */
function useLoadContracts(api: GameApi, check: (result: ApiResult<unknown>) => boolean) {
  return useCallback(async (): Promise<readonly ContractData[] | null> => {
    if (!api.contracts) return null;
    const result = await api.contracts();
    return check(result) && result.ok ? result.data.contracts : null;
  }, [api, check]);
}

function useLoadChat(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }) {
  return useCallback(async (channel: ChatChannel): Promise<readonly ChatMessageData[] | null> => {
    const id = selected.current;
    if (!id) return null;
    const result = await api.listChat(id, channel);
    return check(result) && result.ok ? result.data.messages : null;
  }, [api, check, selected]);
}

function useSendChat(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }) {
  return useCallback(async (channel: ChatChannel, body: string): Promise<boolean> => {
    const id = selected.current;
    if (!id) return false;
    return check(await api.sendChat(id, channel, body));
  }, [api, check, selected]);
}

/** Rankings e página pública do clã (spec 022 FR-005/FR-007); falha vira null. */
function useRankings(api: GameApi, check: (result: ApiResult<unknown>) => boolean) {
  const loadClanRankings = useCallback(async (page: number): Promise<RankingPage<ClanRankingData> | null> => {
    const result = await api.clanRankings(page);
    return check(result) && result.ok ? result.data : null;
  }, [api, check]);
  const loadCharacterRankings = useCallback(async (page: number): Promise<RankingPage<CharacterRankingData> | null> => {
    const result = await api.characterRankings(page);
    return check(result) && result.ok ? result.data : null;
  }, [api, check]);
  const loadPublicClan = useCallback(async (clanId: string): Promise<ClanPublicData | null> => {
    const result = await api.publicClan(clanId);
    return check(result) && result.ok ? result.data : null;
  }, [api, check]);
  return { loadClanRankings, loadCharacterRankings, loadPublicClan };
}

/** O leilão da terra onde o personagem está (spec 067); falha vira null. */
function useLoadAuction(api: GameApi, selected: { readonly current: string | null }) {
  return useCallback(async (): Promise<LandAuctionData | null> => {
    const id = selected.current;
    const result = id ? await api.landAuction(id) : null;
    return result?.ok ? result.data.auction : null;
  }, [api, selected]);
}

/** Cotação viva de um Relicário ao lado (spec 061). Falha vira null, sem mensagem: o menu cai no preço do catálogo. */
function useLoadQuotes(api: GameApi, selected: { readonly current: string | null }) {
  return useCallback(async (merchantId: string): Promise<MarketQuotesData | null> => {
    const id = selected.current;
    if (!id) return null;
    const result = await api.marketQuotes(id, merchantId);
    return result.ok ? result.data : null;
  }, [api, selected]);
}

/** Lista pública de clãs (spec 022 I2); falha vira null. */
function useBrowseClans(api: GameApi, check: (result: ApiResult<unknown>) => boolean) {
  return useCallback(async (page = 0): Promise<{ readonly clans: readonly ClanPublicData[]; readonly total: number } | null> => {
    const result = await api.listClans(page);
    return check(result) && result.ok ? result.data : null;
  }, [api, check]);
}

/** Conteúdo do baú (spec 053 FR-006): leitura sob demanda; sem acesso ou falha vira null (e a mensagem). */
function useLoadChest(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }) {
  return useCallback(async (at: Axial): Promise<BoxContents | null> => {
    const id = selected.current;
    if (!id || !api.chest) return null;
    const result = await api.chest(id, at);
    return check(result) && result.ok ? result.data : null;
  }, [api, check, selected]);
}

/** Porão do barco (spec 070 FR-005): como o baú, pelo id da embarcação. */
function useLoadHold(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }) {
  return useCallback(async (vesselId: string): Promise<BoxContents | null> => {
    const id = selected.current;
    if (!id || !api.hold) return null;
    const result = await api.hold(id, vesselId);
    return check(result) && result.ok ? result.data : null;
  }, [api, check, selected]);
}

/** Tela de Clã (spec 021): leitura sob demanda; falha vira null (e a mensagem). */
function useLoadClan(api: GameApi, check: (result: ApiResult<unknown>) => boolean, selected: { readonly current: string | null }) {
  return useCallback(async (): Promise<ClanScreenData | null> => {
    const id = selected.current;
    if (!id) return null;
    const result = await api.clan(id);
    return check(result) && result.ok ? result.data : null;
  }, [api, check, selected]);
}

type Command = (send: (id: string) => Promise<ApiResult<unknown>>) => Promise<void>;

/** Cerco (spec 057): golpe ou reparo; servidor antigo sem as rotas não recebe nada. */
function sendSiege(api: GameApi, id: string, option: SiegeOption): Promise<ApiResult<unknown>> {
  if (option.kind === 'strike' && api.siegeStrike) return api.siegeStrike(id, { target: option.target, layer: option.layer, edge: option.edge ?? 0 });
  if (option.kind === 'repair' && api.siegeRepair) return api.siegeRepair(id, { target: option.target, layer: option.layer });
  return Promise.resolve({ ok: true as const, data: undefined });
}

/** Intenções do jogador: o servidor valida cada uma (coleta no hexágono do personagem ou num vizinho, spec 008 FR-012). */
function actionCommands(api: GameApi, command: Command, position: Axial) {
  return {
    gather: (resourceId: string, target: Axial = position) => command((id) => gatherVia(api, id, resourceId, target)),
    stopAuto: () => command((id) => stopVia(api, id)),
    build: (structureId: string, target: Axial, mask?: number) => command((id) => (mask === undefined ? api.build(id, structureId, target) : api.build(id, structureId, target, mask))),
    dismantle: (structureId: string, target: Axial, mask: number) => command((id) => api.dismantle(id, structureId, target, mask)),
    holdMove: (vesselId: string, way: 'deposit' | 'withdraw', stack: InventoryStack) => command((id) => (api.holdMove ? api.holdMove(id, vesselId, way, stack) : Promise.resolve({ ok: true as const, data: undefined }))),
    chestDeposit: (at: Axial, stack: InventoryStack) => command((id) => (api.chestDeposit ? api.chestDeposit(id, at, stack) : Promise.resolve({ ok: true as const, data: undefined }))),
    chestWithdraw: (at: Axial, stack: InventoryStack) => command((id) => (api.chestWithdraw ? api.chestWithdraw(id, at, stack) : Promise.resolve({ ok: true as const, data: undefined }))),
    siege: (option: SiegeOption) => command((id) => sendSiege(api, id, option)),
    craft: (recipeId: string) => command((id) => api.craft(id, recipeId)),
    move: (target: Axial, level?: Level) => command((id) => (wantsRun() ? api.move(id, target, level, true) : api.move(id, target, level))),
    hunt: (creatureId: string, cast?: HuntCast) => command((id) => (cast ? api.hunt(id, creatureId, cast) : api.hunt(id, creatureId))),
    explore: (portalId: string) => command((id) => api.explore(id, portalId)),
    prospect: (target: Axial) => command((id) => api.prospect(id, target)),
    terraform: () => command((id) => api.terraform(id)),
    trade: (request: TradeRequest) => command((id) => api.trade(id, request)),
    pvpAttack: (targetCharacterId: string) => command((id) => api.pvpAttack(id, targetCharacterId)),
    claimHex: (forClan?: boolean) => command((id) => api.claimHex(id, forClan)),
    abandonHex: () => command((id) => api.abandonHex(id)),
    eat: (itemId: string, quality: Quality) => command((id) => api.eat(id, itemId, quality)),
    equip: (slot: EquipSlot, item: GearRef | null | undefined) => command((id) => (api.equip ? api.equip(id, slot, item) : Promise.resolve({ ok: true as const, data: undefined }))),
    bidLand: (amount: number) => command((id) => api.bidLand(id, amount)),
    deliverContract: (contractId: string, quantity: number) => command((id) => deliverVia(api, id, contractId, quantity)),
    questAction: (questId: string, action: 'accept' | 'advance' | 'abandon') => command((id) => questVia(api, id, questId, action)),
    enterDungeon: (portalId: string) => command((id) => api.enterDungeon(id, portalId)),
    leaveDungeon: () => command((id) => api.leaveDungeon(id)),
    clanAction: (action: ClanCommand, body?: object) => command((id) => api.clanAction(id, action, body)),
    foundCity: (name: string) => command((id) => api.foundCity(id, name)),
    runForMayor: (cityId: string) => command((id) => api.runForMayor(id, cityId)),
    voteMayor: (cityId: string, candidateId: string) => command((id) => api.voteMayor(id, cityId, candidateId)),
    setCityPolicy: (cityId: string, policy: CityPolicyInput) => command((id) => api.setCityPolicy(id, cityId, policy)),
    postSellOrder: (cityId: string, order: { itemId: string; quality: Quality; quantity: number; unitPrice: number }) =>
      command((id) => api.postSellOrder(id, cityId, order)),
    buyOrder: (cityId: string, orderId: string, quantity: number) => command((id) => api.buyOrder(id, cityId, orderId, quantity)),
    cancelOrder: (cityId: string, orderId: string) => command((id) => api.cancelOrder(id, cityId, orderId)),
    declareWar: (targetClanId: string) => command((id) => api.declareWar(id, targetClanId)),
    buildControlTower: () => command((id) => api.buildControlTower(id)),
    attackControlTower: (target: Axial) => command((id) => api.attackControlTower(id, target)),
    toggleLock: (skillId: string, isLocked: boolean) => command((id) => api.setSkillLock(id, skillId, isLocked)),
  };
}

interface AccountDeps {
  readonly api: GameApi;
  readonly check: Check;
  readonly setError: (message: string | null) => void;
  readonly setPhase: (phase: Phase) => void;
  readonly selected: MutableRefObject<string | null>;
  readonly refreshCharacters: () => Promise<unknown>;
  readonly world: ReturnType<typeof useWorld>;
}

/** Conta e personagem: entrar, sair, escolher e criar. */
function useAccount(deps: AccountDeps) {
  const { api, check, setError, setPhase, selected, refreshCharacters, world } = deps;
  const signIn = useCallback(
    async (mode: 'login' | 'register', email: string, password: string) => {
      setError(null);
      if (mode === 'register' && !check(await api.register(email, password))) return;
      if (!check(await api.login(email, password))) return;
      await refreshCharacters();
    },
    [api, check, refreshCharacters, setError],
  );

  const signOut = useCallback(async () => {
    await api.logout();
    selected.current = null;
    world.clear();
    setPhase('signedOut');
  }, [api, selected, setPhase, world]);

  const select = useCallback(
    async (characterId: string) => {
      setError(null);
      selected.current = characterId;
      await world.ensureCatalog();
      await world.refreshWorld();
      setPhase('playing');
    },
    [selected, setError, setPhase, world],
  );

  const createCharacter = useCallback(
    async (name: string) => {
      setError(null);
      const result = await api.createCharacter(name);
      if (check(result)) await select(result.data.characterId);
    },
    [api, check, select, setError],
  );

  const deleteAccount = useDeleteAccount(deps);
  return { signIn, signOut, select, createCharacter, deleteAccount };
}

/** LGPD: exclusão da própria conta. Senha errada não sai da conta; sucesso volta à entrada. */
function useDeleteAccount(deps: AccountDeps) {
  const { api, check, setError, setPhase, selected, world } = deps;
  return useCallback(
    async (password: string) => {
      setError(null);
      const result = await api.deleteAccount(password);
      if (!result.ok && result.error === 'INVALID_CREDENTIALS') return setError('Senha incorreta: a conta não foi excluída.');
      if (!check(result)) return;
      selected.current = null;
      world.clear();
      setPhase('signedOut');
    },
    [api, check, selected, setError, setPhase, world],
  );
}

export type GameSession = ReturnType<typeof useGame>;
