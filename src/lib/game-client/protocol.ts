/**
 * Contrato do cliente com o servidor autoritativo (server/src/adapters/http, server/src/adapters/ws).
 * O cliente nunca decide regra de jogo: só envia intenções e exibe o estado que o servidor devolve.
 */

export interface Axial {
  readonly q: number;
  readonly r: number;
}

export interface CharacterSkill {
  readonly skillId: string;
  /** Valor armazenado ×10 (100 = 10.0). */
  readonly value: number;
  readonly isLocked: boolean;
}

/** 0 superfície, −1 caverna (spec 009). */
export type Level = number;

/** Um hexágono num nível. */
export interface Place extends Axial {
  readonly level: Level;
}

export interface CharacterSummary {
  readonly id: string;
  readonly name: string;
  readonly position: Axial;
  /** Nível onde está (spec 009). Ausente em servidores anteriores: superfície. */
  readonly level?: Level;
}

export interface ActiveJob {
  readonly jobId: string;
  readonly type: string;
  readonly resourceId: string | null;
  /** Receita em criação (CRAFT, spec 005). Opcional: servidores anteriores à Forja não mandam. */
  readonly recipeId?: string | null;
  /** Criatura caçada (HUNT, spec 006). Opcional: servidores anteriores à Lei da Espada não mandam. */
  readonly creatureId?: string | null;
  /** Construção em andamento (BUILD, spec 011). */
  readonly structureId?: string;
  /** Desmonte em andamento (spec 049 FR-002). */
  readonly dismantle?: true;
  /** Tipo do portal explorado (EXPLORE, spec 014). */
  readonly portalKind?: string;
  readonly target: Axial;
  /** Início do job (ms). Opcional: servidores anteriores à spec 004 não mandam; sem ele, não há barra. */
  readonly startedAt?: number;
  readonly completesAt: number;
  /** Caminhada (spec 009): o destino e a chegada; null nas outras ações. `target` é o passo em curso. */
  readonly destination?: Place | null;
  readonly arrivesAt?: number | null;
  /** Passos restantes do A* (spec 041): usados pelo Path Trace estilo HoMM. */
  readonly walkPath?: readonly Axial[];
  /** Correndo (spec 073). */
  readonly running?: true;
  /** Coleta automática em curso (spec 079). */
  readonly auto?: 'repeat' | 'roam';
  /** Viagem longa (spec 071): o destino final; `destination` é o fim do trecho em curso. */
  readonly goal?: Place;
}

export type Quality = 'COMMON' | 'EXCELLENT' | 'MASTERWORK';

/** Os lugares do boneco (spec 075): arma, armadura, montaria e veículo. */
export type EquipSlot = 'weapon' | 'armor' | 'mount' | 'vehicle';

export interface GearRef {
  readonly itemId: string;
  readonly quality: Quality;
}

export interface InventoryStack {
  readonly itemId: string;
  readonly quality: Quality;
  readonly quantity: number;
}

/** Uma embarcação do personagem (spec 070): `refits` é o nível de cada melhoria. */
export interface VesselData {
  readonly id: string;
  readonly kind: string;
  readonly at: Axial | null;
  readonly refits: Readonly<Record<string, number>>;
}

export interface CharacterState extends CharacterSummary {
  readonly isOnline: boolean;
  readonly skills: readonly CharacterSkill[];
  /** Total por item, somando as qualidades. */
  readonly inventory: Readonly<Record<string, number>>;
  /** Pilhas por qualidade (spec 005 FR-007). Opcional: servidores anteriores à Forja não mandam; sem elas, tudo é Comum. */
  readonly stacks?: readonly InventoryStack[];
  readonly inventoryWeightCurrent: number;
  readonly inventoryWeightMax: number;
  readonly activeJob: ActiveJob | null;
  /** Embarcações (spec 070); a sem lugar é a em que o personagem está. Opcional: servidores anteriores não mandam. */
  readonly vessels?: readonly VesselData[];
  /** Vida já regenerada até agora (spec 006 FR-006). Opcional: servidores anteriores à Lei da Espada não mandam. */
  readonly health?: Health;
  /** Vigor e mana já regenerados até agora (spec 073). Opcional: servidores anteriores não mandam. */
  readonly vitals?: { readonly stamina: Health; readonly mana: Health };
  /** Saldo de moedas (spec 020). Opcional: servidores anteriores não mandam. */
  readonly coins?: number;
  /** Bem alimentado até esta hora (spec 069); 0 ou ausente, não está. */
  readonly fedUntil?: number;
  /** O que se escolheu usar (spec 075): lugar ausente é automático; null, vazio de propósito. */
  readonly loadout?: Partial<Readonly<Record<EquipSlot, GearRef | null>>>;
}

/** Mercador (spec 020): o que compra e o que vende, com o preço antes da taxa e o estoque por período. */
export interface CatalogMerchant {
  readonly id: string;
  readonly name: string;
  readonly at: Axial;
  readonly buys: readonly { readonly itemId: string; readonly price: number }[];
  readonly sells: readonly { readonly itemId: string; readonly price: number; readonly stock: number }[];
  /** Biomas da província do mercado: a commodity deles é local (spec 023). */
  readonly localBiomes?: readonly string[];
}

export type TradeSide = 'sell' | 'buy';

export interface TradeRequest {
  readonly merchantId: string;
  readonly side: TradeSide;
  readonly itemId: string;
  readonly quantity: number;
}

/** `fullAt`: quando enche; null se cheia ou se a regeneração está parada (caçando). */
export interface Health {
  readonly current: number;
  readonly max: number;
  readonly fullAt: number | null;
  /** Ritmo da regeneração (ms por ponto). Opcional: sem ele, a tela mostra a leitura até a próxima. */
  readonly msPerPoint?: number;
}

export type RiskBand = 'LOW' | 'MEDIUM' | 'HIGH';

/** Criatura caçável no hexágono do personagem, como o servidor a avalia (spec 006 FR-013, Q11: só a faixa de risco). */
export interface HuntOption {
  readonly creatureId: string;
  readonly name: string;
  readonly risk: RiskBand;
  readonly durationMs: number;
  readonly available: boolean;
  readonly reason: string | null;
}

export interface HuntOptions {
  readonly biome: string;
  /** Área de caça (spec 013): a parte de cada bioma na célula de Região, em ordem decrescente. */
  readonly habitat?: ReadonlyArray<{ readonly biome: string; readonly share: number }>;
  readonly creatures: readonly HuntOption[];
  /** Quando a vida volta ao mínimo para caçar (null ou ausente: nada a esperar). O cliente lê de novo nessa hora. */
  readonly healthReadyAt?: number | null;
}

/** Loot da criatura: chance em (0, 1]. */
export interface LootEntry {
  readonly itemId: string;
  readonly chance: number;
  readonly quantity: number;
}

/** Criatura como o Editor de Criaturas a envia (spec 006 FR-014): o id vai na rota. Skill e ganho em ×10. */
export interface CreatureEdit {
  readonly name: string;
  readonly biomes: readonly string[];
  readonly skill: number;
  readonly health: number;
  readonly damage: number;
  readonly attribute: number;
  readonly armor: number;
  readonly huntTimeMs: number;
  readonly loot: readonly LootEntry[];
  readonly gainChance: number;
  readonly gainAmount: number;
}

export interface CatalogCreature extends CreatureEdit {
  readonly id: string;
}

export interface Tile {
  readonly coord: Axial;
  /** O chão do hexágono de 1 m: bioma ou piso (spec 008). */
  readonly terrain: string;
  /** No máximo um objeto sobre o chão (spec 008); `resources` é o estoque dele. Ausente em servidores anteriores. */
  readonly object?: string | null;
  readonly resources: Readonly<Record<string, number>>;
  /** Hora em que o objeto renasce (spec 010 FR-007); só no hexágono que espera renascer. */
  readonly regrowsAt?: number;
  /** Piso parcial (spec 045): tipo + máscara de 6 bits (1..63). */
  readonly floorType?: string | null;
  readonly floorMask?: number;
  /** Paredes por face (spec 045): tipo + máscara de 6 bits (1..63). */
  readonly wallType?: string | null;
  readonly wallMask?: number;
  /** Portão por face (spec 052): tipo + máscara de 6 bits (1..63); passa o dono e o clã dele. */
  readonly gateType?: string | null;
  readonly gateMask?: number;
  /** Dano de cerco da parede e do portão (spec 057); ausente, 0. */
  readonly wallDamage?: number;
  readonly gateDamage?: number;
  /** Zona segura (spec 029); só vem quando é. */
  readonly sanctuary?: boolean;
  /** Dono da terra (spec 030 FR-005; DEC-129): nome do personagem ou `[TAG]` do clã. */
  readonly owner?: { readonly characterId: string | null; readonly clanId: string | null; readonly name: string };
  /** Torre de Controle (spec 031; DEC-130): o clã e a vida. */
  readonly tower?: { readonly clanId: string; readonly health: number; readonly maxHealth: number };
}

export interface Viewport {
  readonly center: Axial;
  /** Nível dos hexágonos (spec 009): o do personagem. Ausente em servidores anteriores: superfície. */
  readonly level?: Level;
  readonly radius: number;
  readonly tiles: readonly Tile[];
  /** O clã de quem olha (DEC-129); ausente em servidores anteriores. */
  readonly viewerClanId?: string | null;
  /** Portais vagantes no raio (spec 014 FR-005). Ausente em servidores anteriores ou sem portais no conteúdo. */
  readonly portals?: readonly Portal[];
  /** Outros personagens visíveis no raio com tag de clã e relação diplomática (spec 022 FR-006). */
  readonly characters?: readonly VisibleCharacterData[];
  /** Fauna viva visível no raio (spec 042 FR-004). */
  readonly fauna?: readonly FaunaEntityData[];
}

export type FaunaBehavior = 'NEUTRAL' | 'ELUSIVE' | 'AGGRESSIVE' | 'DEFENSIVE' | 'TERRITORIAL';
export type FaunaRole = 'PREY' | 'SKIRMISHER' | 'BRUTE' | 'RANGED' | 'ELITE';

export interface FaunaEntityData {
  readonly id: string;
  readonly speciesId: string;
  readonly name: string;
  readonly behavior: FaunaBehavior;
  readonly role: FaunaRole;
  readonly tier: number;
  readonly coord: Axial;
  readonly target: Axial | null;
  readonly stepCompletesAt: number | null;
  readonly state: 'IDLE' | 'WANDER' | 'FLEE' | 'ALERT' | 'RETURN';
  readonly hp: number;
  readonly maxHp: number;
}

export type MapRelation = 'OWN' | 'ALLY' | 'NAP' | 'HOSTILE' | 'NEUTRAL';

export interface VisibleCharacterData {
  readonly characterId: string;
  readonly name: string;
  readonly position: Axial;
  readonly clanTag: string | null;
  readonly relation: MapRelation;
}

/** Portal vagante (spec 014): id da célula, tipo, onde está agora e quando anda para o hexágono seguinte. */
export interface Portal {
  readonly id: string;
  readonly kind: string;
  readonly coord: Axial;
  readonly movesAt: number;
}

export interface CatalogItem {
  readonly id: string;
  readonly name: string;
  /** TOOL, RESOURCE, CONSUMABLE ou EQUIPMENT (Editor de Itens). */
  readonly type: string;
  readonly weightGrams: number;
  readonly toolTag: string | null;
  /** Velocidade de coleta da ferramenta (spec 005 Q11); ausente ou null vale 1. */
  readonly toolSpeed?: number | null;
  /** Arma e armadura (spec 006 FR-009). Opcionais: servidores anteriores à Lei da Espada não mandam. */
  readonly weaponDamage?: number | null;
  readonly weaponAttribute?: string | null;
  readonly armorValue?: number | null;
}

export interface CatalogResource {
  readonly id: string;
  readonly itemId: string;
  readonly requiredSkillId: string;
  readonly requiredToolTag: string | null;
}

/** Receita do servidor (spec 005 FR-001). Skills em ×10, como no resto do protocolo. */
export interface CatalogRecipe {
  readonly id: string;
  readonly name: string;
  readonly skillId: string;
  readonly difficulty: number;
  readonly minSkill: number;
  readonly inputs: Readonly<Record<string, number>>;
  readonly outputItemId: string;
  readonly outputQuantity: number;
  readonly baseTimeMs: number;
  readonly requiredToolTag: string | null;
  readonly gainChance: number;
  readonly gainAmount: number;
  /** Objeto que precisa estar a até 1 hexágono (spec 054: forja, fogueira). */
  readonly station?: string;
}

/** Receita como o Editor de Receitas a envia (spec 005 FR-015): o id vai na rota. */
export type RecipeEdit = Omit<CatalogRecipe, 'id'>;

/** Parâmetros PROVISÓRIOS da chance de sucesso (DEC-56 Q1), publicados pelo servidor: o cliente só estima. */
export interface CraftRules {
  readonly successChance: { readonly base: number; readonly perPoint: number; readonly min: number; readonly max: number };
}

/** Bioma do conteúdo do servidor (spec 003 FR-004): base da estimativa do passo e da recusa na água. */
export interface CatalogBiome {
  readonly id: string;
  readonly name: string;
  readonly traversal: 'LAND' | 'WATER';
  readonly moveCost: number;
}

/** Objeto do conteúdo do servidor (spec 008 FR-010): nome e se bloqueia o passo. */
export interface CatalogObject {
  readonly id: string;
  readonly name: string;
  readonly blocks: boolean;
  /** Entrada de caverna: liga os dois níveis (spec 009). */
  readonly linksLevels?: boolean;
  /** Verbo da coleta no menu, no infinitivo: Cortar, Colher, Quebrar, Minerar (spec 010 FR-005). */
  readonly verb?: string;
  /** Resto que a obra limpa: não impede construir (spec 063 FR-002). */
  readonly clearable?: boolean;
}

/** O que se constrói (spec 011 FR-001): um objeto sobre o chão ou um chão novo (piso). */
export interface CatalogStructure {
  readonly id: string;
  readonly name: string;
  readonly places: { readonly object: string } | { readonly floor: string };
  /** Passagem: o mesmo objeto na superfície e na caverna. */
  readonly bothLevels?: boolean;
  readonly clears?: readonly string[];
  /** Lavoura (spec 068): os biomas em que se planta. */
  readonly soil?: readonly string[];
  /** Estaleiro (spec 070): obra na água; com `refit`, melhora um barco em vez de lançar outro. */
  readonly afloat?: true;
  readonly refit?: { readonly kinds: readonly string[]; readonly maxLevel: number; readonly stepFactor?: number; readonly holdGrams?: number };
  readonly inputs: Readonly<Record<string, number>>;
  readonly requiredToolTag: string | null;
  readonly skillId: string;
  readonly baseTimeMs: number;
  readonly gainChance: number;
  readonly gainAmount: number;
}

/** Mapa agregado (spec 012): escala, célula e o resumo do servidor. */
export type LodScale = 'region' | 'continent';

export interface LodCell {
  readonly i: number;
  readonly j: number;
  readonly center: Axial;
  readonly terrain: string;
  readonly terrainShare: number;
  readonly objects: Readonly<Record<string, number>>;
  /** Tipo do portal da célula (spec 014 FR-005): só na Região; null sem portal; ausente em servidores anteriores. */
  readonly portal?: string | null;
}

export interface LodMap {
  readonly scale: LodScale;
  readonly radius: number;
  readonly level: Level;
  readonly cells: readonly LodCell[];
}

export interface Catalog {
  readonly items: readonly CatalogItem[];
  readonly resources: readonly CatalogResource[];
  readonly biomes: readonly CatalogBiome[];
  /** Objetos (spec 008). Opcional: servidores anteriores ao mundo de 1 m não mandam. */
  readonly objects?: readonly CatalogObject[];
  /** Tempo base de um passo; a duração efetiva é a calculada pelo servidor. */
  readonly moveTimeMs: number;
  /** Descer ou subir por uma entrada de caverna (spec 009). Ausente em servidores anteriores. */
  readonly climbTimeMs?: number;
  /** Receitas e regras de criação (spec 005). Opcionais: servidores anteriores à Forja não mandam. */
  readonly recipes?: readonly CatalogRecipe[];
  readonly craftRules?: CraftRules;
  /** Criaturas (spec 006). Opcional: servidores anteriores à Lei da Espada não mandam. */
  readonly creatures?: readonly CatalogCreature[];
  /** Construções e bancada (spec 011). Opcionais: servidores anteriores não mandam. */
  readonly structures?: readonly CatalogStructure[];
  /** Cascos (spec 070): o passo na água e o porão. Opcional: servidores anteriores não mandam. */
  readonly vessels?: readonly { readonly id: string; readonly stepFactor: number; readonly holdGrams: number }[];
  readonly workbench?: { readonly object: string; readonly speed: number };
  /** Montarias e veículos (spec 027) e quanto a qualidade multiplica arma e armadura (spec 075). Opcionais: servidores anteriores não mandam. */
  readonly transports?: readonly { readonly id: string; readonly kind: 'MOUNT' | 'VEHICLE'; readonly speedFactor: number; readonly carryBonusGrams: number }[];
  readonly gearQuality?: Readonly<Record<Quality, number>>;
  /** Portais vagantes (spec 014): duração da exploração e nomes dos tipos. Opcional: servidores anteriores não mandam. */
  readonly portals?: { readonly exploreMs: number; readonly kinds: readonly { readonly id: string; readonly name: string }[] };
  /** Prospecção (spec 015): o objeto que se examina, o tempo base, a ferramenta e a skill. Opcional: servidores anteriores não mandam. */
  readonly prospecting?: { readonly object: string; readonly timeMs: number; readonly requiredToolTag: string | null; readonly skillId: string };
  /** Masmorras (spec 018): os tipos de portal que levam a uma, o tempo de entrar e sair, o prazo e o objeto da saída. */
  readonly dungeons?: { readonly kinds: readonly string[]; readonly enterMs: number; readonly ttlMs: number; readonly exitObject: string };
  /** O que se come, o que cada comida faz e quanto o trabalho acelera (spec 069). */
  readonly nourishment?: { readonly speed: number; readonly foods: Readonly<Record<string, { readonly heals: number; readonly fedMs: number }>> };
  /** Custos que o servidor cobra (DEC-132). */
  readonly costs?: { readonly landClaim: number; readonly landTax?: number; readonly controlTower: number; readonly cityFound: number; readonly mayorFee: number; readonly warDeclare: number; readonly clanFound: number };
  /** Cerco (spec 057; DEC-126): vida de uma face por material e dano por ferramenta, como o servidor usa. */
  readonly siege?: { readonly faceHealth: Readonly<Record<string, number>>; readonly toolDamage: Readonly<Record<string, number>> };
  /** Moeda e mercadores (spec 020): a taxa sobre toda transação, a duração, o período do estoque e os mercadores. */
  readonly economy?: {
    readonly feeRate: number;
    readonly tradeMs: number;
    readonly restockMs: number;
    readonly merchants: readonly CatalogMerchant[];
    /** Commodities regionais (spec 023): os preços dos mercadores já são a cotação regional (DEC-131). */
    readonly commodities?: readonly { readonly id: string; readonly originBiomes: readonly string[] }[];
  };
  /** Terraformação (spec 017): transições do chão, com o custo de cada passo. */
  readonly terraforming?: readonly {
    readonly id: string;
    readonly name: string;
    readonly from: readonly string[];
    readonly to: string;
    readonly inputs: Readonly<Record<string, number>>;
    readonly steps: number;
    readonly timeMs: number;
    readonly skillId: string;
  }[];
}

/** CLAN_CHANGED (spec 021): algo mudou no clã; PVP_HIT (spec 029): golpe PvP direto. */
export type GameEventType = 'ACTION_STARTED' | 'ACTION_PROGRESS' | 'ACTION_COMPLETED' | 'ACTION_CANCELLED' | 'CLAN_CHANGED' | 'PVP_HIT' | 'SOCIAL_CHANGED' | 'QUEST_CHANGED' | 'AUTO_STOPPED';

/** Resultado de um golpe PvP direto (spec 029 FR-006). */
export interface PvpAttackResult {
  readonly hit: boolean;
  readonly damage: number;
  readonly defenderHealthAfter: number;
  readonly defeated: boolean;
  readonly coinLoot: number;
  readonly interrupted: boolean;
}

/** Canais e mensagem do chat Social (spec 034 FR-005). */
export type ChatChannel = 'local' | 'clan';
/** Correio e amigos (spec 076). */
export type { ContractData, FriendData, FriendsData, LetterData, MailboxData } from './protocol-social';
export type { DialogAction, DialogDefData, DialogEditData, DialogNodeData, DialogOptionData, DialogSummaryData, QuestBoardData, QuestDefData, QuestEditData, QuestObjective, QuestViewData, TalkNodeData, TalkResultData } from './protocol-quests';

export interface ChatMessageData {
  readonly id: number;
  readonly channelKey: string;
  readonly authorId: string | null;
  readonly authorName: string;
  readonly body: string;
  readonly sentAt: number;
}

/** Cidade de jogadores e política do Prefeito (spec 032 / 036). */
export interface CityData {
  readonly id: string;
  readonly name: string;
  readonly center: Axial;
  readonly radius: number;
  readonly mayorId: string | null;
  /** Nome do Prefeito e candidatos da eleição em curso; ausentes em servidor anterior. */
  readonly mayorName?: string | null;
  /** O Prefeito venceu uma eleição? Só assim liga o Santuário (spec 066). */
  readonly mayorElected?: boolean;
  readonly candidates?: readonly { readonly characterId: string; readonly name: string }[];
  readonly landTaxPct: number;
  readonly marketTaxPct: number;
  /** Imposto sobre commodity de fora (spec 062); ausente em servidor anterior. */
  readonly importTaxPct?: number;
  readonly sanctuary: boolean;
  readonly electionCycle: number;
  readonly electionEndsAt: number;
  readonly foundedAt: number;
}

/** Leilão da terra em que o personagem está (spec 067); `amount` nulo: ninguém deu lance. */
export interface LandAuctionData {
  readonly amount: number | null;
  readonly endsAt: number | null;
  readonly minimum: number;
  readonly leading: boolean;
}

export interface CityPolicyInput {
  readonly landTaxPct: number;
  readonly marketTaxPct: number;
  /** Imposto sobre commodity de fora (spec 062); ausente em servidor anterior. */
  readonly importTaxPct?: number;
  readonly sanctuary: boolean;
}

/** Ordem de venda no Mercado P2P local por cidade (spec 033 / 036). */
export type OrderStatus = 'OPEN' | 'FILLED' | 'CANCELLED';
export interface MarketOrderData {
  readonly id: string;
  readonly cityId: string;
  readonly sellerId: string;
  readonly itemId: string;
  readonly quality: Quality;
  readonly quantity: number;
  readonly remaining: number;
  readonly unitPrice: number;
  readonly status: OrderStatus;
  readonly createdAt: number;
}

/** Guerra de Clãs e Torre de Controle (spec 031 / 036). */
export type WarStatus = 'WARMUP' | 'ACTIVE' | 'ENDED';
export interface ClanWarData {
  readonly id: string;
  readonly attackerClanId: string;
  readonly defenderClanId: string;
  readonly declaredAt: number;
  readonly startsAt: number;
  readonly endsAt: number;
  readonly scoreAttacker: number;
  readonly scoreDefender: number;
  readonly status: WarStatus;
  readonly winnerClanId: string | null;
  readonly truceUntil: number;
}

export interface ControlTowerData {
  readonly coord: Axial;
  readonly clanId: string;
  readonly health: number;
  readonly maxHealth: number;
  readonly value: number;
  readonly builtAt: number;
}

/** Um rank do clã (spec 022): a ordem da lista é a hierarquia; `perms` é a máscara de bits de CLAN_PERMISSIONS. */
export interface ClanRankDef {
  readonly id: number;
  readonly name: string;
  readonly perms: number;
}

export interface ClanMemberView {
  readonly characterId: string;
  readonly name: string;
  readonly rankId: number;
  readonly joinedAt: number;
  readonly isOnline: boolean;
  readonly busy: boolean;
}

/** A página pública do clã (spec 022 I2): o que qualquer jogador vê. */
export interface ClanPublicData {
  readonly id: string;
  readonly name: string;
  readonly tag: string;
  readonly description: string;
  readonly recruiting: boolean;
  readonly memberCount: number;
  readonly leader: string;
  readonly createdAt: number;
}

/** Página de um ranking: 20 por página, a partir de 0 (spec 022 I6). */
export interface RankingPage<T> {
  readonly entries: readonly T[];
  readonly total: number;
}

export interface CharacterRankingData {
  readonly rank: number;
  readonly characterId: string;
  readonly name: string;
  readonly clanTag: string | null;
  readonly points: number;
}

export interface ClanRankingData {
  readonly rank: number;
  readonly clanId: string;
  readonly name: string;
  readonly tag: string;
  readonly memberCount: number;
  readonly points: number;
}

/** Cotação local de uma commodity regional (spec 023 FR-004, DEC-89). */
export interface CommodityQuoteData {
  readonly commodityId: string;
  readonly name: string;
  readonly category: 'WEAPONS' | 'ARMOR' | 'TOOLS' | 'POTIONS' | 'FOOD';
  readonly isLocal: boolean;
  readonly distance: number;
  readonly sellPrice: number;
  readonly buyPrice: number;
  readonly importTax: number;
  /** Quanto o personagem leva e quanto renderia vender tudo, antes da taxa (spec 061). */
  readonly held?: number;
  readonly heldGross?: number;
}

export interface MarketQuotesData {
  readonly merchantId: string;
  readonly name: string;
  readonly importTaxRate: number;
  readonly quotes: readonly CommodityQuoteData[];
}

/** A tela de Clã (specs 021 e 022): o clã do personagem com membros, convites e candidaturas, ou convites/candidatura recebidos. */
export interface ClanScreenData {
  readonly clan: {
    readonly id: string;
    readonly name: string;
    readonly tag: string;
    readonly description: string;
    readonly motd: string;
    readonly createdAt: number;
    readonly ranks: readonly ClanRankDef[];
    readonly defaultRank: number;
    readonly members: readonly ClanMemberView[];
    readonly invites: readonly { readonly characterId: string; readonly name: string }[];
    readonly recruiting: boolean;
    readonly internalText: string;
    readonly applications: readonly { readonly characterId: string; readonly name: string; readonly message: string; readonly at: number }[];
    readonly circulars: readonly { readonly id: number; readonly authorId: string | null; readonly authorName: string; readonly body: string; readonly at: number }[];
    readonly treasury: number;
    readonly arrears: number;
    readonly treasuryLog: readonly { readonly id: number; readonly kind: 'DEPOSIT' | 'WITHDRAW' | 'UPKEEP' | 'WAR' | 'LAND_TAX' | 'LAND_CLAIM'; readonly delta: number; readonly characterId: string | null; readonly characterName: string; readonly at: number }[];
    readonly relations: readonly { readonly clanId: string; readonly name: string; readonly tag: string; readonly kind: 'ALLY' | 'NAP' | 'HOSTILE'; readonly status: 'PENDING' | 'ACTIVE'; readonly proposedByMe: boolean; readonly updatedAt: number }[];
  } | null;
  readonly rankId: number | null;
  readonly invitations: readonly { readonly clanId: string; readonly name: string; readonly tag: string }[];
  readonly application: { readonly clanId: string; readonly name: string; readonly tag: string; readonly message: string } | null;
}

export type ClanCommand = 'found' | 'invite' | 'cancel-invite' | 'accept' | 'decline' | 'leave' | 'manage' | 'texts' | 'ranks' | 'apply' | 'withdraw' | 'application' | 'recruitment' | 'circular' | 'deposit' | 'withdraw-treasury' | 'diplomacy' | 'diplomacy-accept' | 'diplomacy-end';

export interface GameEvent {
  readonly eventId: number;
  readonly type: GameEventType;
  readonly characterId: string;
  readonly jobId: string;
  readonly occurredAt: number;
  readonly payload: Readonly<Record<string, unknown>>;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; details?: readonly string[] };

/** Quem está logado (o cliente mostra os editores só para admin; quem autoriza é o servidor). */
export interface Me {
  readonly playerId: string;
  readonly role: 'player' | 'admin';
}

/** Região lida pelo Editor Cartográfico: estoque exato, sem depender de personagem. */
export type AdminRegion = Viewport;

/** Edição de hexágono (PUT /v1/admin/tiles/:q/:r). */
export interface TileEdit {
  readonly terrain: string;
  /** Objeto sobre o chão (spec 008 FR-009); nulo tira o objeto. */
  readonly object?: string | null;
  readonly resources: Readonly<Record<string, number>>;
}

/** Edição ou criação de item (PUT /v1/admin/items/:itemId). */
export interface ItemEdit {
  readonly name: string;
  readonly type: string;
  readonly weightGrams: number;
  readonly toolTag?: string;
  readonly toolSpeed?: number;
  readonly weaponDamage?: number;
  readonly weaponAttribute?: string;
  readonly armorValue?: number;
}

/** Registro da trilha de auditoria (append-only, encadeada por SHA-256). */
export interface AuditRecord {
  readonly id: number;
  readonly actorPlayerId: string;
  readonly action: string;
  readonly target: string;
  readonly before: unknown;
  readonly after: unknown;
  readonly occurredAt: number;
  readonly hash: string;
}

export * from './protocol-magic';
