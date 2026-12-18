/**
 * Portas da camada de aplicação (Clean Architecture: a aplicação define, os adaptadores implementam).
 * Ref: docs/central-system.md §4–§5.
 */
import type { MagicStore } from './magic-ports';
import type { GatherAuto, GatherMode } from '../domain/action-job';
import type { Meal } from '../domain/nourishment';
import type { GateKeys } from '../domain/gate';
import type { DungeonInstance } from '../domain/dungeon';
import type { TileObjectState } from '../domain/object-life';
import type { ActionJob, JobStatus } from '../domain/action-job';
import type { ArmorInstance, AttributeId, HealthSnapshot, WeaponInstance } from '../domain/combat';
import type { RecipeDefinition, ResourceDefinition } from '../domain/content';
import type { InventoryStack } from '../domain/craft';
import type { LedgerEntry } from '../domain/trade';
import type { TileOwner } from '../domain/territory';
import type { ClanWar, ControlTower } from '../domain/war';
import type { ClanQueries, ClanStore, VisibleCharacter } from './clan-ports';
import type { CityStore } from './city-ports';
import type { LandStore } from './land-ports';
import type { VesselStore } from './vessel-ports';
import type { Vessel } from '../domain/vessel';
import type { VitalSnapshot, Vitals } from '../domain/vitals';
import type { Loadout } from '../domain/equipment';
import type { P2pMarketStore } from './p2p-market-ports';
import type { ChestStore } from './chest-ports';
import type { ChatStore } from './chat-ports';
import type { SocialStore } from './social-ports';
import type { QuestStore } from './quest-ports';
import type { CreatureContent, Traversal } from '../domain/game-content';
import type { GatherCharacterState, TileState } from '../domain/gather';
import type { Axial } from '../domain/hex';
import type { Cell, CellCount } from '../domain/lod';
import type { Level, Place } from '../domain/walk';
import type { CharacterSkill } from '../domain/skills';
import type { AuditEntry } from './admin-ports';

export interface Clock {
  /** Epoch em milissegundos, sempre do servidor. */
  now(): number;
}

export interface IdGenerator {
  newId(): string;
}

export interface CharacterRecord extends GatherCharacterState {
  readonly id: string;
  readonly playerId: string;
  readonly isOnline: boolean;
  /** Vida gravada (spec 006 FR-006); a atual sai de `healthAt` com a hora. */
  readonly health: HealthSnapshot;
  /** Nível em que está: 0 superfície, −1 caverna (spec 009 FR-008). */
  readonly level: Level;
  /** Saldo de moedas (spec 020): só muda por `postLedger`. */
  readonly coins: number;
  /** Último golpe PvP desferido em epoch ms (spec 029; Manifesto IV 1.2). */
  readonly lastPvpAt?: number;
  /** Última refeição e até quando está bem alimentado (spec 069); ausente, nunca comeu. */
  readonly meal?: Meal;
  /** Vigor e mana gravados (spec 073); ausentes, cheios. */
  readonly vitals?: Vitals;
  /** O que está equipado (spec 075); ausente, tudo no automático. */
  readonly loadout?: Loadout;
}

/** Um hexágono lido para o caminho (spec 009 FR-002; spec 045): sem trava, nos dois níveis. */
export interface AreaTile extends Place {
  readonly terrain: string;
  readonly object: string | null;
  readonly floorType?: string | null;
  readonly floorMask?: number;
  readonly wallType?: string | null;
  readonly wallMask?: number;
  readonly gateType?: string | null;
  readonly gateMask?: number;
  /** Só no hexágono com portão e dono: quem passa (spec 052 FR-001). */
  readonly gateKeys?: GateKeys;
}

export interface TileModularPatch {
  readonly floorType?: string | null;
  readonly floorMask?: number;
  readonly wallType?: string | null;
  readonly wallMask?: number;
  readonly gateType?: string | null;
  readonly gateMask?: number;
  /** Dano de cerco (spec 057); a camada que fica com máscara 0 zera o dela. */
  readonly wallDamage?: number;
  readonly gateDamage?: number;
}

export interface GatherApplication {
  readonly characterId: string;
  readonly tile: Axial;
  /** Nível do hexágono (spec 010 FR-001); ausente, superfície. */
  readonly level?: Level;
  readonly resource: ResourceDefinition;
  readonly quantity: number;
  readonly weightAddedGrams: number;
  readonly skills: readonly CharacterSkill[];
  /** O objeto do hexágono depois da coleta, calculado pelo domínio (spec 010 FR-002); a loja confere o estoque e grava. */
  readonly after: TileObjectState;
}

export interface TileObjectWrite {
  readonly coord: Axial;
  readonly level: Level;
  readonly state: TileObjectState;
}

/** Um hexágono com renascimento vencido (spec 010 FR-003); `occupied`: há personagem nele (FR-004). */
/** Um hexágono novo de masmorra (spec 018 FR-003), com o estoque do objeto. */
export interface DungeonTileWrite {
  readonly coord: Axial;
  readonly terrain: string;
  readonly object: string | null;
  readonly resources: Readonly<Record<string, number>>;
}

export interface DueRegrowth {
  readonly coord: Axial;
  readonly level: Level;
  readonly object: string | null;
  /** O estoque de agora: a renovação parcial soma a ele (spec 016 FR-004). */
  readonly resources: Readonly<Record<string, number>>;
  readonly occupied: boolean;
}

/** Troca no inventário (pilhas por qualidade); o peso atual é recalculado pelo adaptador. */
export interface InventoryChange {
  readonly remove: readonly InventoryStack[];
  readonly add: readonly InventoryStack[];
}

export interface NewCharacter {
  readonly id: string;
  readonly playerId: string;
  readonly name: string;
  /** Chave de unicidade do nome (`characterNameKey`): o nome é único no mundo por esta chave, não pelo texto exato. */
  readonly nameKey: string;
  /** Esqueleto visual (`characterNameSkeleton`), também único: barra nomes que só imitam outro (RT04 S-16). */
  readonly nameSkeleton: string;
  readonly position: Axial;
  readonly skills: readonly CharacterSkill[];
  readonly startingItems: Readonly<Record<string, number>>;
  readonly inventoryWeightMax: number;
  /** Nasce com a vida cheia (spec 006 FR-006). */
  readonly healthMax: number;
  /** Presença no nascimento: o jogador pode já estar conectado ao criar o personagem. */
  readonly isOnline: boolean;
}

/** ACTION_PROGRESS: um passo da caminhada (spec 009 FR-007). */
/** CLAN_CHANGED (spec 021): algo mudou no clã; o `jobId` é o id do comando, e o cliente relê a tela de Clã. */
export type GameEventType = 'ACTION_STARTED' | 'ACTION_PROGRESS' | 'ACTION_COMPLETED' | 'ACTION_CANCELLED' | 'CLAN_CHANGED' | 'PVP_HIT' | 'SOCIAL_CHANGED' | 'QUEST_CHANGED' | 'AUTO_STOPPED';

export interface GameEvent {
  readonly type: GameEventType;
  readonly characterId: string;
  readonly jobId: string;
  readonly occurredAt: number;
  readonly payload: Readonly<Record<string, unknown>>;
}

/** Evento do outbox pronto para entrega: identificador para deduplicação e dono para roteamento. */
export interface OutboxEvent extends GameEvent {
  readonly eventId: number;
  readonly playerId: string;
}

export interface EventPublisher {
  /** Entrega ao(s) cliente(s) do jogador. Lançar = não entregue (o relay tenta de novo). */
  publish(event: OutboxEvent): Promise<void>;
}

export type InsertCharacterOutcome = 'OK' | 'NAME_TAKEN' | 'CHARACTER_LIMIT' | 'ACCOUNT_CLOSED';

/** Operações dentro de UMA transação. Leituras com "lock" bloqueiam a linha até o commit. */
export interface GameStore extends ClanStore {
  /**
   * Cria o personagem com skills e itens iniciais; o peso atual é calculado pelos itens.
   * Recusa com CHARACTER_LIMIT se o jogador já tem `maxPerPlayer` personagens; a contagem trava o jogador, então
   * criações concorrentes da mesma conta não furam o limite.
   */
  insertCharacter(character: NewCharacter, maxPerPlayer: number): Promise<InsertCharacterOutcome>;
  setSkillLock(characterId: string, skillId: string, isLocked: boolean): Promise<void>;
  /** Presença (Cap. II: "vivo e online?"): marca todos os personagens do jogador. */
  setPlayerOnline(playerId: string, isOnline: boolean): Promise<void>;
  /** Põe o personagem no hexágono, no nível dado (padrão: superfície); correndo, grava junto o vigor (spec 073; DEC-80). */
  moveCharacter(characterId: string, to: Axial, level?: Level, stamina?: VitalSnapshot): Promise<void>;
  /** Boot: nenhuma conexão sobrevive a um reinício; zera presença órfã. */
  markAllOffline(): Promise<void>;
  /**
   * Direito de eliminação (LGPD art. 18): apaga os personagens do jogador com inventário, skills, jobs
   * e eventos do outbox (evento órfão travaria o relay). Devolve quantos personagens foram apagados.
   * Também FECHA o rol do jogador: depois disso `insertCharacter` dele dá ACCOUNT_CLOSED. Sem isso, uma criação
   * autenticada antes da eliminação e gravada depois deixava personagem órfão de conta eliminada (RT04 S-20).
   */
  deleteCharactersOf(playerId: string): Promise<number>;
  lockCharacter(characterId: string): Promise<CharacterRecord | null>;
  /** O hexágono no nível dado (padrão: superfície, spec 009 FR-008). */
  lockTile(coord: Axial, level?: Level): Promise<TileState | null>;
  /**
   * Os dois hexágonos de um passo ou de uma obra, no mesmo nível, numa ida e volta só e travados sempre na mesma ordem
   * (q, r) — dois que se cruzam não se travam um ao outro (spec 049; DEC-80). Devolve na ordem pedida.
   */
  lockTilePair(a: Axial, b: Axial, level: Level): Promise<[TileState | null, TileState | null]>;
  /** Hexágonos dos níveis pedidos a até `radius` de `center`, sem trava (caminho, spec 009 FR-002). */
  readArea(center: Axial, radius: number, levels: readonly Level[]): Promise<AreaTile[]>;
  getResource(resourceId: string): Promise<ResourceDefinition | null>;
  insertJob(job: ActionJob): Promise<void>;
  setCharacterBusy(characterId: string, jobId: string | null): Promise<void>;
  /** Grava a vida e a hora da gravação, base da regeneração (spec 006 FR-006); personagem inexistente lança. */
  setHealth(characterId: string, current: number, updatedAt: number): Promise<void>;
  /** Registra o instante do último golpe PvP do personagem (spec 029; Manifesto IV 1.2). */
  setLastPvpAt(characterId: string, at: number): Promise<void>;
  /** Grava a refeição (spec 069). */
  setMeal(characterId: string, meal: Meal): Promise<void>;
  /** Grava vigor, mana ou os dois (spec 073). */
  setVitals(characterId: string, vitals: Partial<Vitals>): Promise<void>;
  /** Grava o que está equipado (spec 075). */
  setLoadout(characterId: string, loadout: Loadout): Promise<void>;
  /** Liga ou desliga o estado de Santuário num hexágono (spec 029; Manifesto IV 1.4 Regra 3). */
  setTileSanctuary(coord: Axial, sanctuary: boolean, level?: Level): Promise<void>;
  /** Define ou limpa o dono de um hexágono na superfície (spec 030; Manifesto IV 4.1). */
  setTileOwner(coord: Axial, owner: TileOwner | null, claimedAt: number, taxWeek: number): Promise<void>;
  /** Conta quantos hexágonos pertencem a um personagem ou clã (spec 030 FR-003). */
  countOwnedTiles(who: { readonly characterId?: string; readonly clanId?: string }): Promise<number>;
  /** Guerra de clãs e Torres de Controle (spec 031 FR-003; Manifesto IV 4.3). */
  insertWar(war: ClanWar): Promise<void>;
  findWar(warId: string): Promise<ClanWar | null>;
  findActiveWarBetween(clanA: string, clanB: string): Promise<ClanWar | null>;
  hasActiveTruce(clanId: string, now: number): Promise<boolean>;
  listWarsOf(clanId: string): Promise<ClanWar[]>;
  addWarScore(warId: string, side: 'attacker' | 'defender', points: number): Promise<void>;
  finishWar(warId: string, winnerClanId: string | null, truceUntil: number): Promise<void>;
  /** Guerras ainda abertas cujo fim já passou, das mais antigas (spec 058 FR-001). */
  listWarsToConclude(now: number, limit: number): Promise<string[]>;
  /** Hexágonos com dono cujo imposto está atrás da semana `week` (spec 058 FR-001). */
  listTilesDueTax(week: number, limit: number): Promise<{ coord: Axial; owner: TileOwner }[]>;
  /** Marca a semana do imposto pago, sem mexer no dono nem na reivindicação. */
  setTileTaxWeek(coord: Axial, week: number): Promise<void>;
  putControlTower(tower: ControlTower): Promise<void>;
  lockControlTower(coord: Axial): Promise<ControlTower | null>;
  updateControlTowerHealth(coord: Axial, health: number): Promise<void>;
  deleteControlTower(coord: Axial): Promise<void>;
  /** Cidades, eleições e políticas do Prefeito (spec 032; Manifesto IV 4.2). */
  readonly cities: CityStore;
  /** Despojos de guerra e leilões de terra (specs 066 e 067). */
  readonly land: LandStore;
  /** Embarcações e porões (spec 070). */
  readonly vessels: VesselStore;
  /** Mercado entre jogadores local por cidade (spec 033; DEC-89, DEC-96). */
  readonly p2pMarket: P2pMarketStore;
  readonly chests: ChestStore;
  /** Perfil mágico (spec 046), na mesma transação do jogo (DEC-128). */
  readonly magic: MagicStore;
  /** Social: chat regional e de clã (spec 034; DEC-97). */
  readonly chat: ChatStore;
  /** Correio e amigos (spec 076; DEC-161). */
  readonly social: SocialStore;
  /** Missões (spec 078). */
  readonly quests: QuestStore;
  /** Transição condicional PENDING→RESOLVING; devolve null se outro processo já reivindicou ou se não venceu. */
  claimDueJob(jobId: string, now: number): Promise<ActionJob | null>;
  /** O job, sem trava; ler depois de `lockCharacter` do dono (a trava do personagem serializa). */
  findJob(jobId: string): Promise<ActionJob | null>;
  finishJob(jobId: string, status: Extract<JobStatus, 'DONE' | 'CANCELLED'>): Promise<void>;
  /**
   * Rearma a caminhada para o passo seguinte (spec 009 FR-004): RESOLVING → PENDING com o novo alvo, hora e resto.
   */
  rearmJob(jobId: string, next: Pick<ActionJob, 'target' | 'completesAt' | 'walk'>): Promise<void>;
  /**
   * Troca o resto da caminhada (mudar de destino, FR-006), só se o job está PENDING e ninguém o resolve agora.
   * false: o passo está sendo resolvido neste instante (o cliente tenta de novo).
   */
  redirectWalk(jobId: string, walk: NonNullable<ActionJob['walk']>): Promise<boolean>;
  /** Muda a coleta automática do job pendente (spec 079); false se ele já está em resolução. */
  setJobGather(jobId: string, gather: GatherAuto | null): Promise<boolean>;
  applyGather(application: GatherApplication): Promise<void>;
  /** Até `limit` hexágonos com renascimento vencido em `now`, pela ordem da hora, travados (spec 010 FR-003). */
  lockDueRegrowths(now: number, limit: number): Promise<DueRegrowth[]>;
  /** Troca o objeto, o estoque e a hora de rebrota do hexágono; inexistente lança. */
  writeTileObject(coord: Axial, level: Level, state: TileObjectState): Promise<void>;
  /** O mesmo, em lote num comando só (processo de renascimento, SC-003); algum inexistente lança e nada muda. */
  writeTileObjects(writes: readonly TileObjectWrite[]): Promise<void>;
  /** Há personagem no hexágono e nível (spec 011 FR-003: objeto sólido não vai sobre alguém). */
  occupied(coord: Axial, level: Level): Promise<boolean>;
  /** Última exploração do portal pelo personagem (spec 014 FR-006); nunca, null. */
  lastPortalVisit(characterId: string, portalId: string): Promise<number | null>;
  recordPortalVisit(characterId: string, portalId: string, at: number): Promise<void>;
  /** Contador do mundo (spec 015 FR-002), travado até o fim da transação; nunca gravado, 0. */
  lockWorldCounter(name: string): Promise<number>;
  setWorldCounter(name: string, value: number): Promise<void>;
  /** Abre uma masmorra (spec 018 FR-003): a instância e os hexágonos do nível dela, que deve estar vazio. */
  openDungeon(instance: DungeonInstance, tiles: readonly DungeonTileWrite[]): Promise<void>;
  /** A instância do nível; nenhuma, null. */
  findDungeon(level: number): Promise<DungeonInstance | null>;
  /** Até `limit` instâncias vencidas em `now`, travadas (FR-005). */
  lockExpiredDungeons(now: number, limit: number): Promise<DungeonInstance[]>;
  /** Apaga a instância e os hexágonos do nível dela (DEC-77: tudo lá dentro é temporário). */
  closeDungeon(instance: DungeonInstance): Promise<void>;
  /** Os personagens no nível, com o job em curso (o fechamento os devolve à entrada). */
  charactersAt(level: number): Promise<{ id: string; busyJobId: string | null }[]>;
  /** Troca o chão do hexágono (piso construído, spec 011); inexistente lança. */
  writeTileFloor(coord: Axial, level: Level, terrain: string): Promise<void>;
  /** Atualiza piso parcial / paredes por face (spec 045); inexistente lança. */
  writeTileModular(coord: Axial, level: Level, patch: TileModularPatch): Promise<void>;
  getRecipe(recipeId: string): Promise<RecipeDefinition | null>;
  /** Criatura vigente do conteúdo (spec 006 FR-001); desconhecida é null. */
  getCreature(creatureId: string): Promise<CreatureContent | null>;
  /** Todas as criaturas vigentes, por id (opções de caça). */
  listCreatures(): Promise<CreatureContent[]>;
  /** Armas e armaduras do inventário, uma por pilha (item, qualidade) (spec 006 Q7); ler depois de `lockCharacter`. */
  gearOf(characterId: string): Promise<{ weapons: WeaponInstance[]; armors: ArmorInstance[] }>;
  /** Pilhas do personagem por item e qualidade; ler depois de `lockCharacter` (a trava do personagem serializa). */
  inventoryOf(characterId: string): Promise<InventoryStack[]>;
  /** Peso unitário (gramas) dos itens pedidos; item desconhecido fica de fora. */
  itemWeights(itemIds: readonly string[]): Promise<Record<string, number>>;
  /** Tira e põe pilhas e recalcula o peso; lança (e a transação desfaz) se faltar o que tirar. */
  changeInventory(characterId: string, change: InventoryChange): Promise<void>;
  /**
   * Lançamentos no livro-razão e o saldo mudado pela soma deles, juntos (spec 020 FR-002; DEC-48). O saldo nunca fica
   * negativo: um lançamento que o deixaria abaixo de zero lança erro (a transação desfaz tudo).
   */
  postLedger(characterId: string, entries: readonly LedgerEntry[], jobId: string, at: number): Promise<void>;
  /** Grava as skills dadas; a que o personagem ainda não tem é criada (spec 005 FR-009). */
  saveSkills(characterId: string, skills: readonly CharacterSkill[]): Promise<void>;
  /** Trilha de auditoria encadeada (a mesma dos editores), na transação do jogo. */
  appendAudit(entry: AuditEntry): Promise<void>;
  appendEvent(event: GameEvent): Promise<void>;
  findOverdueJobIds(now: number, limit: number): Promise<string[]>;
  /** Eventos ainda não publicados, em ordem, travados para esta transação (SKIP LOCKED). */
  fetchUnpublishedEvents(limit: number): Promise<OutboxEvent[]>;
  markEventsPublished(eventIds: readonly number[], now: number): Promise<void>;
}

export interface UnitOfWork {
  /** Executa `work` atomicamente: tudo é confirmado, ou nada (exceção ⇒ rollback). */
  run<T>(work: (store: GameStore) => Promise<T>): Promise<T>;
}

export interface JobScheduler {
  /** Agenda o gatilho de resolução. Perder um gatilho é tolerado: o reconciliador cobre. */
  schedule(jobId: string, runAt: number): Promise<void>;
}

/* ---------------------------- Lado de leitura ---------------------------- */

export interface CharacterSummary {
  readonly id: string;
  readonly name: string;
  readonly position: Axial;
  /** 0 superfície, −1 caverna (spec 009 FR-008). */
  readonly level: Level;
}

export interface ActiveJobView {
  readonly jobId: string;
  readonly type: string;
  readonly resourceId: string | null;
  /** Receita em criação (CRAFT); null nas outras ações. */
  readonly recipeId: string | null;
  /** Criatura caçada (HUNT); null nas outras ações. */
  readonly creatureId: string | null;
  /** Construção em andamento (BUILD, spec 011 FR-007); só nela. */
  readonly structureId?: string;
  /** Desmonte em andamento (spec 049 FR-002); ausente na obra comum. */
  readonly dismantle?: true;
  /** Tipo do portal explorado (EXPLORE, spec 014 FR-007); só nela. */
  readonly portalKind?: string;
  readonly target: Axial;
  /** Quando o job foi criado (ms). Com `completesAt`, dá a barra de progresso do cliente (spec 004 FR-009). */
  readonly startedAt: number;
  readonly completesAt: number;
  /** Caminhada (spec 009 FR-012): o destino e a chegada; null nas outras ações. */
  readonly destination: Place | null;
  readonly arrivesAt: number | null;
  /** Passos restantes do A* (spec 041 FR-001); presente só em caminhadas. */
  readonly walkPath?: readonly Axial[];
  /** Correndo (spec 073). */
  readonly running?: true;
  /** Viagem longa (spec 071): o destino final, além do fim do trecho (`destination`). */
  readonly goal?: Place;
  /** Coleta automática em curso (spec 079): até acabar ou itinerante. */
  readonly auto?: GatherMode;
}

export interface CharacterView extends CharacterSummary {
  readonly playerId: string;
  readonly isOnline: boolean;
  readonly skills: readonly CharacterSkill[];
  /** Total por item, somando as qualidades (compatível com o cliente de antes da Forja). */
  readonly inventory: Readonly<Record<string, number>>;
  /** Pilhas por qualidade (spec 005 FR-007), ordenadas por item e qualidade. */
  readonly stacks: readonly InventoryStack[];
  readonly inventoryWeightCurrent: number;
  readonly inventoryWeightMax: number;
  /** Saldo de moedas (spec 020). */
  readonly coins: number;
  /** Retrato gravado da vida; o caso de uso de leitura regenera com a hora (spec 006 FR-006). */
  readonly health: HealthSnapshot;
  /** Bem alimentado até esta hora (epoch ms); 0, nunca comeu (spec 069). */
  readonly fedUntil: number;
  /** Retrato do vigor e da mana (spec 073); a leitura regenera com a hora. */
  readonly vitals: Vitals;
  /** O que está equipado (spec 075). */
  readonly loadout: Loadout;
  /** As embarcações do personagem (spec 070); a sem lugar é a em que ele está a bordo. */
  readonly vessels: readonly Omit<Vessel, 'ownerId'>[];
  readonly activeJob: ActiveJobView | null;
}

export interface TileView {
  readonly coord: Axial;
  /** O chão: bioma natural ou piso (spec 008 FR-002). */
  readonly terrain: string;
  /** No máximo um objeto sobre o chão; `resources` é o estoque dele (spec 008 FR-002). */
  readonly object: string | null;
  readonly resources: Readonly<Record<string, number>>;
  /** Hora em que o objeto renasce; só no hexágono que espera renascer (spec 010 FR-007). */
  readonly regrowsAt?: number;
  /** Piso parcial (spec 045): tipo + máscara de 6 bits (1..63). */
  readonly floorType?: string | null;
  readonly floorMask?: number;
  /** Paredes por face (spec 045): tipo + máscara de 6 bits (1..63). */
  readonly wallType?: string | null;
  readonly wallMask?: number;
  /** Portão por face (spec 052): tipo + máscara de 6 bits (1..63). */
  readonly gateType?: string | null;
  readonly gateMask?: number;
  /** Dano de cerco (spec 057 FR-005): só quando maior que 0. */
  readonly wallDamage?: number;
  readonly gateDamage?: number;
  /** Dono da terra (spec 030 FR-005; DEC-129): o nome é o do personagem ou a tag do clã entre colchetes. */
  readonly owner?: TileOwnerView;
  /** Torre de Controle no hexágono (spec 031; DEC-130): o clã e a vida. */
  readonly tower?: { readonly clanId: string; readonly health: number; readonly maxHealth: number };
  /** Só presente (true) no hexágono com Santuário (spec 029; spec 049 FR-006): a fauna não entra. */
  readonly sanctuary?: true;
}

export interface CatalogItem {
  readonly id: string;
  readonly name: string;
  /** Tipo do item (Cap. V, Editor de Itens): TOOL, RESOURCE, CONSUMABLE ou EQUIPMENT. */
  readonly type: string;
  readonly weightGrams: number;
  readonly toolTag: string | null;
  /** Velocidade de coleta da ferramenta (spec 005 Q11); null vale 1. */
  readonly toolSpeed: number | null;
  /** Arma (spec 006 FR-009): dano base e atributo; null se não é arma. */
  readonly weaponDamage: number | null;
  readonly weaponAttribute: AttributeId | null;
  /** Armadura (spec 006 FR-009); null se não é armadura. */
  readonly armorValue: number | null;
}

export interface CatalogResource {
  readonly id: string;
  readonly itemId: string;
  readonly requiredSkillId: string;
  readonly requiredToolTag: string | null;
}

export interface Catalog {
  readonly items: readonly CatalogItem[];
  readonly resources: readonly CatalogResource[];
  /** Receitas vigentes (spec 005 FR-001, FR-013), ordenadas por id. */
  readonly recipes: readonly RecipeDefinition[];
  /** Criaturas vigentes (spec 006 FR-001), ordenadas por id. */
  readonly creatures: readonly CreatureContent[];
}

/** Bioma como o cliente o vê (spec 003 FR-004): vem do conteúdo, não do banco. */
/** Objeto no catálogo do cliente (spec 008 FR-010): nome e se bloqueia o passo. */
export interface CatalogObject {
  readonly id: string;
  readonly name: string;
  readonly blocks: boolean;
  /** Entrada de caverna: liga os dois níveis (spec 009 FR-009). */
  readonly linksLevels?: boolean;
  /** Verbo da coleta no menu (spec 010 FR-005). */
  readonly verb?: string;
  /** Resto que a obra limpa (spec 063 FR-002). */
  readonly clearable?: boolean;
}

export interface CatalogBiome {
  readonly id: string;
  readonly name: string;
  readonly traversal: Traversal;
  readonly moveCost: number;
}

/** Leitura unificada do viewport numa única ida ao banco (spec 037 FR-002). */
export interface TileOwnerView {
  readonly characterId: string | null;
  readonly clanId: string | null;
  readonly name: string;
}

export interface ViewportSnapshot {
  readonly playerId: string;
  /** O clã de quem olha, para o cliente saber se a terra é do clã dele (DEC-129). */
  readonly viewerClanId: string | null;
  readonly position: Axial;
  readonly level: Level;
  readonly tiles: TileView[];
  readonly characters: VisibleCharacter[];
}

/** Consultas sem lock (lado de leitura). Autorização fica na aplicação, não aqui. */
export interface GameQueries extends ClanQueries {
  /** Catálogo público vigente (reflete edições do admin), ordenado por id. */
  catalog(): Promise<Catalog>;
  listCharacters(playerId: string): Promise<CharacterSummary[]>;
  getCharacter(characterId: string): Promise<CharacterView | null>;
  /** Hexágonos existentes do nível a até `radius` passos de `center`, ordenados por (q, r). */
  tilesInRadius(center: Axial, radius: number, level?: Level): Promise<TileView[]>;
  /** Viewport completo (dono, posição, hexes e personagens visíveis) numa única ida (spec 037). */
  viewportSnapshot?(characterId: string, radius: number): Promise<ViewportSnapshot | null>;
  /** Contagens (n > 0) das células pedidas de raio `radius`, no nível, ordenadas por (i, j, kind, key) (spec 012 FR-002). */
  lodCounts(level: Level, radius: number, cells: readonly Cell[]): Promise<LodCountRow[]>;
  /** Contadores do mundo, sem trava, numa leitura só; os nunca gravados ficam de fora (spec 061). */
  worldCounters(names: readonly string[]): Promise<Readonly<Record<string, number>>>;
}

export interface LodCountRow extends Cell, CellCount {}
