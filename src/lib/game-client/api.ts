/**
 * Cliente HTTP tipado. Mesma origem (o Next reescreve /v1/* para o servidor), então o cookie de
 * sessão HttpOnly viaja sozinho: o JavaScript da página nunca vê o token.
 */
import type { BoxContents } from './box';
import { noteServerTime } from './server-clock';
import type { DialogDefData, DialogEditData, DialogSummaryData, TalkResultData } from './protocol-quests';
import type { CharacterBriefData, DashboardData, InspectionData, Intervention } from './protocol-guardian';
import type { AdminRegion, ApiResult, AuditRecord, Axial, Catalog, CharacterRankingData, CharacterState, CharacterSummary, ChatChannel, ChatMessageData, LandAuctionData, CityData, CityPolicyInput, ClanCommand, ClanPublicData, ClanRankingData, ClanScreenData, ClanWarData, ContractData, ControlTowerData, QuestBoardData, QuestDefData, QuestEditData, FriendsData, MailboxData, CreatureEdit, EquipSlot, GearRef, HuntCast, HuntOptions, InventoryStack, ItemEdit, Level, LodMap, LodScale, MagicCastResult, MagicScreenData, MarketOrderData, MarketQuotesData, Me, PvpAttackResult, Quality, RecipeEdit, TileEdit, TradeRequest, Viewport } from './protocol';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const NETWORK_ERROR = 'NETWORK_ERROR';

async function call<T>(fetchImpl: FetchLike, method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  const init: RequestInit = { method, credentials: 'same-origin', headers: body === undefined ? {} : { 'content-type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  let res: Response;
  try {
    res = await fetchImpl(path, init);
  } catch {
    return { ok: false, status: 0, error: NETWORK_ERROR };
  }
  const date = res.headers?.get?.('date');
  if (date) noteServerTime(Date.parse(date));
  const text = await res.text();
  const json = text ? safeParse(text) : undefined;
  // leitura cortada no caminho chega com 200 e sem corpo: não é dado, é falha de rede
  if (res.ok && json === undefined && (method === 'GET' || text)) return { ok: false, status: 0, error: NETWORK_ERROR };
  if (res.ok) return { ok: true, data: json as T };
  const error = typeof json?.error === 'string' ? json.error : `HTTP_${res.status}`;
  return Array.isArray(json?.details) ? { ok: false, status: res.status, error, details: json.details } : { ok: false, status: res.status, error };
}

function safeParse(text: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/** Cada intervenção do Cetro na sua rota (spec 083). */
function interveneCall(fetchImpl: FetchLike, characterId: string, act: Intervention): Promise<ApiResult<unknown>> {
  const base = `/v1/admin/characters/${encodeURIComponent(characterId)}`;
  if (act.kind === 'sanction') return call(fetchImpl, 'POST', `${base}/sanctions`, { kind: act.sanction, minutes: act.minutes, reason: act.reason, confirm: act.confirm });
  if (act.kind === 'lift') return call(fetchImpl, 'DELETE', `${base}/sanctions/${act.sanction}`);
  if (act.kind === 'summon') return call(fetchImpl, 'POST', `${base}/summon`, { to: act.to, confirm: act.confirm });
  return call(fetchImpl, 'POST', `${base}/account/${act.kind}`, act.reason ? { confirm: act.confirm, reason: act.reason } : { confirm: act.confirm });
}

/** LGPD: download dos próprios dados (link comum; o cookie de sessão vai junto na mesma origem). */
export const ACCOUNT_EXPORT_URL = '/v1/accounts/me/export';

export interface GameApi {
  register(email: string, password: string): Promise<ApiResult<{ playerId: string }>>;
  login(email: string, password: string): Promise<ApiResult<{ expiresAt: number }>>;
  logout(): Promise<ApiResult<undefined>>;
  /** LGPD: elimina a própria conta (exige a senha atual). */
  deleteAccount(password: string): Promise<ApiResult<undefined>>;
  catalog(): Promise<ApiResult<Catalog>>;
  listCharacters(): Promise<ApiResult<{ characters: CharacterSummary[] }>>;
  createCharacter(name: string): Promise<ApiResult<{ characterId: string }>>;
  character(id: string): Promise<ApiResult<CharacterState>>;
  viewport(id: string, radius: number): Promise<ApiResult<Viewport>>;
  gather(id: string, resourceId: string, target: Axial, mode?: 'repeat' | 'roam'): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  /** Parar a coleta automática (spec 079). */
  stopAuto?(id: string): Promise<ApiResult<unknown>>;
  /** Construir (spec 011; spec 045): o que, onde e máscara opcional de 6 bits (1..63). */
  build(id: string, structureId: string, target: Axial, mask?: number): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  /** Desmontar faces de parede ou setores de piso (spec 049 FR-002). */
  dismantle(id: string, structureId: string, target: Axial, mask: number): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  /** Criação (spec 005): o servidor valida e retira os insumos. */
  craft(id: string, recipeId: string): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  /** Andar até o destino (spec 009); sem nível, o do personagem. */
  move(id: string, target: Axial, level?: Level, run?: boolean): Promise<ApiResult<{ jobId: string; completesAt: number; arrivesAt?: number }>>;
  /** Caçada (spec 006): o servidor valida bioma, vida, peso e ocupação. */
  hunt(id: string, creatureId: string, cast?: HuntCast): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  /** Explorar um portal vagante (spec 014 FR-006). */
  explore(id: string, portalId: string): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  /** Prospectar uma Rocha da caverna (spec 015 FR-003). */
  prospect(id: string, target: Axial): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  terraform(id: string): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  trade(id: string, request: TradeRequest): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  enterDungeon(id: string, portalId: string): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  leaveDungeon(id: string): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  /** Criaturas do hexágono onde o personagem está, com a faixa de risco (spec 006 FR-013). */
  hunts(id: string): Promise<ApiResult<HuntOptions>>;
  /** Mapa agregado (spec 012): células de Região ou Continente em volta do personagem. */
  lodMap(id: string, scale: LodScale): Promise<ApiResult<LodMap>>;
  clan(id: string): Promise<ApiResult<ClanScreenData>>;
  clanAction(id: string, action: ClanCommand, body?: object): Promise<ApiResult<{ clanId: string | null }>>;
  publicClan(clanId: string): Promise<ApiResult<ClanPublicData>>;
  listClans(page: number): Promise<ApiResult<{ clans: readonly ClanPublicData[]; total: number }>>;
  clanRankings(page: number): Promise<ApiResult<{ entries: readonly ClanRankingData[]; total: number }>>;
  characterRankings(page: number): Promise<ApiResult<{ entries: readonly CharacterRankingData[]; total: number }>>;
  marketQuotes(id: string, merchantId: string): Promise<ApiResult<MarketQuotesData>>;
  pvpAttack(id: string, targetCharacterId: string): Promise<ApiResult<PvpAttackResult>>;
  claimHex(id: string, forClan?: boolean): Promise<ApiResult<{ owner: { characterId: string | null; clanId: string | null }; cost: number }>>;
  abandonHex(id: string): Promise<ApiResult<undefined>>;
  eat(id: string, itemId: string, quality: Quality): Promise<ApiResult<{ health: number; fedUntil: number }>>;
  /** Equipar (spec 075): `item` null esvazia o lugar; ausente, volta ao automático. */
  equip?(id: string, slot: EquipSlot, item: GearRef | null | undefined): Promise<ApiResult<unknown>>;
  landAuction(id: string): Promise<ApiResult<{ auction: LandAuctionData | null }>>;
  bidLand(id: string, amount: number): Promise<ApiResult<{ amount: number; endsAt: number }>>;
  listWars(id: string): Promise<ApiResult<{ wars: readonly ClanWarData[] }>>;
  declareWar(id: string, targetClanId: string): Promise<ApiResult<ClanWarData>>;
  buildControlTower(id: string): Promise<ApiResult<ControlTowerData>>;
  attackControlTower(id: string, target: Axial): Promise<ApiResult<{ damage: number; healthAfter: number; destroyed: boolean; pointsAwarded: number }>>;
  listCities(): Promise<ApiResult<{ cities: readonly CityData[] }>>;
  foundCity(id: string, name: string): Promise<ApiResult<CityData>>;
  runForMayor(id: string, cityId: string): Promise<ApiResult<{ cycle: number }>>;
  voteMayor(id: string, cityId: string, candidateId: string): Promise<ApiResult<undefined>>;
  setCityPolicy(id: string, cityId: string, policy: CityPolicyInput): Promise<ApiResult<undefined>>;
  listCityOrders(id: string, cityId: string): Promise<ApiResult<{ orders: readonly MarketOrderData[] }>>;
  postSellOrder(id: string, cityId: string, order: { itemId: string; quality: Quality; quantity: number; unitPrice: number }): Promise<ApiResult<MarketOrderData>>;
  buyOrder(id: string, cityId: string, orderId: string, quantity: number): Promise<ApiResult<{ gross: number; fee: number; sellerNet: number; remaining: number }>>;
  cancelOrder(id: string, cityId: string, orderId: string): Promise<ApiResult<{ refunded: number }>>;
  listChat(id: string, channel: ChatChannel): Promise<ApiResult<{ channelKey: string; messages: readonly ChatMessageData[] }>>;
  sendChat(id: string, channel: ChatChannel, body: string): Promise<ApiResult<ChatMessageData>>;
  /** Correio e amigos (spec 076). Opcionais: servidores anteriores não têm. */
  mail?(id: string): Promise<ApiResult<MailboxData>>;
  sendLetter?(id: string, letter: { to: string; subject: string; body: string }): Promise<ApiResult<unknown>>;
  letter?(id: string, letterId: number, action: 'read' | 'delete'): Promise<ApiResult<unknown>>;
  friends?(id: string): Promise<ApiResult<FriendsData>>;
  requestFriend?(id: string, name: string): Promise<ApiResult<{ status: 'REQUESTED' | 'FRIENDS' }>>;
  acceptFriend?(id: string, otherId: string): Promise<ApiResult<unknown>>;
  dropFriend?(id: string, otherId: string): Promise<ApiResult<unknown>>;
  block?(id: string, name: string): Promise<ApiResult<unknown>>;
  unblock?(id: string, otherId: string): Promise<ApiResult<unknown>>;
  /** Missões (spec 078). */
  quests?(id: string): Promise<ApiResult<QuestBoardData>>;
  questAction?(id: string, questId: string, action: 'accept' | 'advance' | 'abandon'): Promise<ApiResult<unknown>>;
  dialogs?(id: string): Promise<ApiResult<{ dialogs: DialogSummaryData[] }>>;
  /** Denunciar um jogador (spec 083). */
  report?(id: string, name: string, reason: string): Promise<ApiResult<unknown>>;
  talk?(id: string, dialogId: string, answer?: { nodeId: string; option: number }): Promise<ApiResult<TalkResultData>>;
  /** Contratos do Relicário (spec 077): o edital é público. */
  contracts?(): Promise<ApiResult<{ contracts: readonly ContractData[] }>>;
  deliver?(id: string, contractId: string, quantity: number): Promise<ApiResult<{ delivered: number; paid: number; remaining: number }>>;
  setSkillLock(id: string, skillId: string, isLocked: boolean): Promise<ApiResult<undefined>>;
  getAdminMode?(id: string): Promise<ApiResult<{ available: boolean; enabled: boolean }>>;
  setAdminMode?(id: string, enabled: boolean): Promise<ApiResult<{ enabled: boolean; coins: number }>>;
  devAutoLogin?(): Promise<ApiResult<{ expiresAt: number }>>;
  magic?(id: string): Promise<ApiResult<MagicScreenData>>;
  /** Baú (spec 053): conteúdo, guardar e retirar; opcionais para clientes de teste antigos. */
  chest?(id: string, at: Axial): Promise<ApiResult<BoxContents>>;
  /** Porão do barco (spec 070 FR-005). */
  hold?(id: string, vesselId: string): Promise<ApiResult<BoxContents>>;
  holdMove?(id: string, vesselId: string, way: 'deposit' | 'withdraw', stack: InventoryStack): Promise<ApiResult<undefined>>;
  chestDeposit?(id: string, at: Axial, stack: InventoryStack): Promise<ApiResult<undefined>>;
  chestWithdraw?(id: string, at: Axial, stack: InventoryStack): Promise<ApiResult<undefined>>;
  /** Cerco (spec 057): golpear uma face e reparar uma camada; opcionais para clientes de teste antigos. */
  siegeStrike?(id: string, body: { target: Axial; layer: 'wall' | 'gate'; edge: number }): Promise<ApiResult<{ damage: number; layerDamage: number; faceHealth: number; fell: boolean }>>;
  siegeRepair?(id: string, body: { target: Axial; layer: 'wall' | 'gate' }): Promise<ApiResult<{ consumed: Readonly<Record<string, number>> }>>;
  assembleGrimoire?(id: string, grimoireId: string): Promise<ApiResult<{ grimoireId: string; spellIds: readonly string[] }>>;
  bindTome?(id: string, tomeId: string): Promise<ApiResult<{ tomeId: string; spellIds: readonly string[] }>>;
  awakenSupreme?(id: string): Promise<ApiResult<{ spellIds: readonly string[] }>>;
  castSpell?(id: string, spellId: string, mitigationItemId?: string): Promise<ApiResult<MagicCastResult>>;
}

export function createGameApi(fetchImpl: FetchLike = (input, init) => fetch(input, init)): GameApi {
  const c = encodeURIComponent;
  return {
    register: (email, password) => call(fetchImpl, 'POST', '/v1/accounts', { email, password }),
    login: (email, password) => call(fetchImpl, 'POST', '/v1/sessions', { email, password }),
    logout: () => call(fetchImpl, 'DELETE', '/v1/sessions'),
    deleteAccount: (password) => call(fetchImpl, 'DELETE', '/v1/accounts/me', { password }),
    catalog: () => call(fetchImpl, 'GET', '/v1/catalog'),
    listCharacters: () => call(fetchImpl, 'GET', '/v1/characters'),
    createCharacter: (name) => call(fetchImpl, 'POST', '/v1/characters', { name }),
    character: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}`),
    viewport: (id, radius) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/viewport?radius=${radius}`),
    gather: (id, resourceId, target, mode) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/gather`, mode ? { resourceId, target, mode } : { resourceId, target }),
    stopAuto: (id) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/stop`),
    build: (id, structureId, target, mask) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/build`, mask === undefined ? { structureId, target } : { structureId, target, mask }),
    dismantle: (id, structureId, target, mask) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/build`, { structureId, target, mask, dismantle: true }),
    hold: (id, vesselId) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/vessels/${c(vesselId)}/hold`),
    holdMove: (id, vesselId, way, stack) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/vessels/${c(vesselId)}/${way}`, stack),
    chest: (id, at) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/chests/${at.q}/${at.r}`),
    chestDeposit: (id, at, stack) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/chests/${at.q}/${at.r}/deposit`, stack),
    chestWithdraw: (id, at, stack) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/chests/${at.q}/${at.r}/withdraw`, stack),
    siegeStrike: (id, body) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/siege/strike`, body),
    siegeRepair: (id, body) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/siege/repair`, body),
    craft: (id, recipeId) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/craft`, { recipeId }),
    move: (id, target, level, run) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/move`, { target, ...(level === undefined ? {} : { level }), ...(run ? { run } : {}) }),
    hunt: (id, creatureId, cast) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/hunt`, { creatureId, ...cast }),
    prospect: (id, target) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/prospect`, { target }),
    terraform: (id) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/terraform`),
    trade: (id, request) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/trade`, request),
    enterDungeon: (id, portalId) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/enter-dungeon`, { portalId }),
    leaveDungeon: (id) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/leave-dungeon`),
    explore: (id, portalId) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/explore`, { portalId }),
    hunts: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/hunts`),
    lodMap: (id, scale) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/map?scale=${scale}`),
    clan: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/clan`),
    clanAction: (id, action, body) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/clan/${action}`, body),
    publicClan: (clanId) => call(fetchImpl, 'GET', `/v1/clans/${c(clanId)}`),
    listClans: (page) => call(fetchImpl, 'GET', `/v1/clans?page=${page}`),
    clanRankings: (page) => call(fetchImpl, 'GET', `/v1/rankings/clans?page=${page}`),
    characterRankings: (page) => call(fetchImpl, 'GET', `/v1/rankings/characters?page=${page}`),
    marketQuotes: (id, merchantId) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/markets/${c(merchantId)}`),
    pvpAttack: (id, targetCharacterId) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/pvp/attack`, { targetCharacterId }),
    claimHex: (id, forClan) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/territory/claim`, forClan ? { forClan: true } : {}),
    landAuction: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/territory/auction`),
    bidLand: (id, amount) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/territory/bid`, { amount }),
    eat: (id, itemId, quality) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/eat`, { itemId, quality }),
    equip: (id, slot, item) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/equipment`, item === undefined ? { slot } : { slot, item }),
    abandonHex: (id) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/territory/abandon`),
    listWars: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/war`),
    declareWar: (id, targetClanId) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/war/declare`, { targetClanId }),
    buildControlTower: (id) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/war/tower`),
    attackControlTower: (id, target) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/war/attack-tower`, { target }),
    listCities: () => call(fetchImpl, 'GET', '/v1/cities'),
    foundCity: (id, name) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/cities`, { name }),
    runForMayor: (id, cityId) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/cities/${c(cityId)}/run`),
    voteMayor: (id, cityId, candidateId) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/cities/${c(cityId)}/vote`, { candidateId }),
    setCityPolicy: (id, cityId, policy) => call(fetchImpl, 'PUT', `/v1/characters/${c(id)}/cities/${c(cityId)}/policy`, policy),
    listCityOrders: (id, cityId) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/cities/${c(cityId)}/orders`),
    postSellOrder: (id, cityId, order) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/cities/${c(cityId)}/orders`, order),
    buyOrder: (id, cityId, orderId, quantity) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/cities/${c(cityId)}/orders/${c(orderId)}/buy`, { quantity }),
    cancelOrder: (id, cityId, orderId) => call(fetchImpl, 'DELETE', `/v1/characters/${c(id)}/cities/${c(cityId)}/orders/${c(orderId)}`),
    listChat: (id, channel) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/chat?channel=${channel}`),
    sendChat: (id, channel, body) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/chat`, { channel, body }),
    mail: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/mail`),
    sendLetter: (id, letter) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/mail`, letter),
    letter: (id, letterId, action) => call(fetchImpl, action === 'read' ? 'POST' : 'DELETE', `/v1/characters/${c(id)}/mail/${letterId}${action === 'read' ? '/read' : ''}`),
    friends: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/friends`),
    requestFriend: (id, name) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/friends`, { name }),
    acceptFriend: (id, other) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/friends/${c(other)}/accept`),
    dropFriend: (id, other) => call(fetchImpl, 'DELETE', `/v1/characters/${c(id)}/friends/${c(other)}`),
    block: (id, name) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/blocks`, { name }),
    unblock: (id, other) => call(fetchImpl, 'DELETE', `/v1/characters/${c(id)}/blocks/${c(other)}`),
    quests: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/quests`),
    questAction: (id, questId, action) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/quests/${c(questId)}/${action}`),
    dialogs: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/dialogs`),
    report: (id, name, reason) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/reports`, { name, reason }),
    talk: (id, dialogId, answer) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/dialogs/${c(dialogId)}`, answer ?? {}),
    contracts: () => call(fetchImpl, 'GET', '/v1/contracts'),
    deliver: (id, contractId, quantity) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/contracts/${c(contractId)}/deliver`, { quantity }),
    setSkillLock: (id, skillId, isLocked) => call(fetchImpl, 'PUT', `/v1/characters/${c(id)}/skills/${c(skillId)}/lock`, { isLocked }),
    getAdminMode: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/admin-mode`),
    setAdminMode: (id, enabled) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/admin-mode`, { enabled }),
    devAutoLogin: () => call(fetchImpl, 'POST', '/v1/dev/auto-login'),
    magic: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/magic`),
    assembleGrimoire: (id, grimoireId) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/magic/grimoires/${c(grimoireId)}`),
    bindTome: (id, tomeId) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/magic/tomes/${c(tomeId)}`),
    awakenSupreme: (id) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/magic/supreme`),
    castSpell: (id, spellId, mitigationItemId) =>
      call(fetchImpl, 'POST', `/v1/characters/${c(id)}/magic/cast`, mitigationItemId ? { spellId, mitigationItemId } : { spellId }),
  };
}

/** Editores do Manifesto Cap. V (Cartográfico e de Itens) e trilha de auditoria: só admin no servidor. */
export interface EditorApi {
  me(): Promise<ApiResult<Me>>;
  login(email: string, password: string): Promise<ApiResult<{ expiresAt: number }>>;
  logout(): Promise<ApiResult<undefined>>;
  catalog(): Promise<ApiResult<Catalog>>;
  region(center: Axial, radius: number): Promise<ApiResult<AdminRegion>>;
  saveTile(coord: Axial, edit: TileEdit): Promise<ApiResult<undefined>>;
  deleteTile(coord: Axial): Promise<ApiResult<undefined>>;
  saveItem(itemId: string, edit: ItemEdit): Promise<ApiResult<undefined>>;
  /** Editor de Receitas (spec 005 FR-015): devolve quantas criações em andamento terminam com a receita anterior. */
  saveRecipe(recipeId: string, edit: RecipeEdit): Promise<ApiResult<{ activeCrafts: number }>>;
  /** Editor de Criaturas (spec 006 FR-014): devolve quantas caçadas em andamento terminam com a criatura anterior. */
  saveCreature(creatureId: string, edit: CreatureEdit): Promise<ApiResult<{ activeHunts: number }>>;
  /** Construtor de missões (spec 078). */
  listQuests?(): Promise<ApiResult<{ quests: QuestDefData[] }>>;
  saveQuest?(questId: string, edit: QuestEditData): Promise<ApiResult<{ inProgress: number }>>;
  listDialogs?(): Promise<ApiResult<{ dialogs: DialogDefData[] }>>;
  saveDialog?(dialogId: string, edit: DialogEditData): Promise<ApiResult<unknown>>;
  /** O Painel do Guardião e o Cetro da Justiça (spec 083). */
  dashboard?(): Promise<ApiResult<DashboardData>>;
  findCharacters?(name: string): Promise<ApiResult<{ characters: CharacterBriefData[] }>>;
  inspect?(characterId: string): Promise<ApiResult<InspectionData>>;
  intervene?(characterId: string, act: Intervention): Promise<ApiResult<unknown>>;
  closeReport?(reportId: number): Promise<ApiResult<unknown>>;
  myCharacters?(): Promise<ApiResult<{ characters: { id: string; name: string }[] }>>;
  audit(limit: number): Promise<ApiResult<{ entries: AuditRecord[] }>>;
  verifyAudit(): Promise<ApiResult<{ intact: boolean; firstBrokenId: number | null }>>;
}

export function createEditorApi(fetchImpl: FetchLike = (input, init) => fetch(input, init)): EditorApi {
  const c = encodeURIComponent;
  const at = ({ q, r }: Axial) => `${q}/${r}`;
  return {
    me: () => call(fetchImpl, 'GET', '/v1/me'),
    login: (email, password) => call(fetchImpl, 'POST', '/v1/sessions', { email, password }),
    logout: () => call(fetchImpl, 'DELETE', '/v1/sessions'),
    catalog: () => call(fetchImpl, 'GET', '/v1/catalog'),
    region: ({ q, r }, radius) => call(fetchImpl, 'GET', `/v1/admin/tiles?q=${q}&r=${r}&radius=${radius}`),
    saveTile: (coord, edit) => call(fetchImpl, 'PUT', `/v1/admin/tiles/${at(coord)}`, edit),
    deleteTile: (coord) => call(fetchImpl, 'DELETE', `/v1/admin/tiles/${at(coord)}`),
    saveItem: (itemId, edit) => call(fetchImpl, 'PUT', `/v1/admin/items/${c(itemId)}`, edit),
    saveRecipe: (recipeId, edit) => call(fetchImpl, 'PUT', `/v1/admin/recipes/${c(recipeId)}`, edit),
    saveCreature: (creatureId, edit) => call(fetchImpl, 'PUT', `/v1/admin/creatures/${c(creatureId)}`, edit),
    listQuests: () => call(fetchImpl, 'GET', '/v1/admin/quests'),
    saveQuest: (questId, edit) => call(fetchImpl, 'PUT', `/v1/admin/quests/${c(questId)}`, edit),
    listDialogs: () => call(fetchImpl, 'GET', '/v1/admin/dialogs'),
    saveDialog: (dialogId, edit) => call(fetchImpl, 'PUT', `/v1/admin/dialogs/${c(dialogId)}`, edit),
    dashboard: () => call(fetchImpl, 'GET', '/v1/admin/dashboard'),
    findCharacters: (name) => call(fetchImpl, 'GET', `/v1/admin/characters?name=${c(name)}`),
    inspect: (characterId) => call(fetchImpl, 'GET', `/v1/admin/characters/${c(characterId)}`),
    intervene: (characterId, act) => interveneCall(fetchImpl, characterId, act),
    closeReport: (reportId) => call(fetchImpl, 'POST', `/v1/admin/reports/${reportId}/close`),
    myCharacters: () => call(fetchImpl, 'GET', '/v1/characters'),
    audit: (limit) => call(fetchImpl, 'GET', `/v1/admin/audit?limit=${limit}`),
    verifyAudit: () => call(fetchImpl, 'GET', '/v1/admin/audit/verify'),
  };
}
