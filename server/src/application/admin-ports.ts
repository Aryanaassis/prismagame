/** Portas da administração de conteúdo (FR-013). Separadas do jogo: só o papel admin chega aqui. */
import type { ModerationStore } from './moderation-ports';
import type { AttributeId } from '../domain/combat';
import type { QuestStore } from './quest-ports';
import type { RecipeDefinition } from '../domain/content';
import type { CreatureContent, ReachGraph } from '../domain/game-content';
import type { Axial } from '../domain/hex';

/** CRAFT_MASTERWORK não é edição de admin: é a criação de item de alta qualidade, ação logada (Cap. V 1.2). */
export type AuditAction =
  | 'TILE_UPSERT'
  | 'TILE_DELETE'
  | 'ITEM_UPSERT'
  | 'RECIPE_UPSERT'
  | 'CREATURE_UPSERT'
  | 'CRAFT_MASTERWORK'
  // clãs (spec 021; Manifesto V: ações logadas)
  | 'CLAN_FOUND'
  | 'CLAN_JOIN'
  | 'CLAN_LEAVE'
  | 'CLAN_KICK'
  | 'CLAN_RANK'
  | 'CLAN_TRANSFER'
  | 'CLAN_DISSOLVE'
  | 'CLAN_RANKS'
  | 'CLAN_TREASURY'
  | 'CLAN_DIPLOMACY'
  | 'DEV_GRANT'
  // atos de jogador com registro obrigatório (Manifesto V 1.2; spec 066)
  | 'TILE_OWNER'
  | 'PVP_DEFEAT'
  | 'MARKET_TRADE'
  | 'QUEST_UPSERT'
  | 'DIALOG_UPSERT'
  | 'SANCTION'
  | 'SANCTION_LIFT'
  | 'SUMMON'
  | 'KICK'
  | 'BAN'
  | 'UNBAN'
  | 'REPORT_CLOSE';

export interface AuditEntry {
  readonly actorPlayerId: string;
  readonly action: AuditAction;
  readonly target: string;
  readonly before: unknown;
  readonly after: unknown;
  readonly occurredAt: number;
}

export interface AuditRecord extends AuditEntry {
  readonly id: number;
  /** Elo da cadeia SHA-256: hash = SHA-256(hash anterior ‖ entrada canônica). */
  readonly hash: string;
}

export interface AdminTile {
  readonly coord: Axial;
  readonly terrain: string;
  readonly object: string | null;
  readonly resources: Readonly<Record<string, number>>;
  /** Hora de rebrota do objeto (spec 010 FR-007); ausente ou nula: não renasce. */
  readonly regrowsAt?: number | null;
}

export interface AdminItem {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly weightGrams: number;
  readonly toolTag: string | null;
  /** Velocidade de coleta (spec 005 Q11); null vale 1. */
  readonly toolSpeed: number | null;
  /** Arma e armadura (spec 006 FR-009): só presentes no item que é arma ou armadura. */
  readonly weaponDamage?: number;
  readonly weaponAttribute?: AttributeId;
  readonly armorValue?: number;
}

/** O conteúdo vigente no banco, para validar uma receita editada (FR-001) e a alcançabilidade (FR-016). */
export interface ContentGraph extends Omit<ReachGraph, 'characterTemplate'> {
  readonly skillIds: readonly string[];
}

/** Operações dentro de UMA transação; leituras de tile/item travam a linha. */
export interface AdminStore {
  /** Missões (spec 078): o Guardião edita as definições. */
  readonly quests: QuestStore;
  /** Sanções, denúncias e o painel (spec 083). */
  readonly moderation: ModerationStore;
  resourceIds(): Promise<string[]>;
  getTile(coord: Axial): Promise<AdminTile | null>;
  upsertTile(tile: AdminTile): Promise<void>;
  deleteTile(coord: Axial): Promise<void>;
  countCharactersAt(coord: Axial): Promise<number>;
  getItem(itemId: string): Promise<AdminItem | null>;
  /**
   * Grava o item e recalcula o peso dos inventários que o contêm; recusa se alguém estouraria o máximo, contando
   * também o pior caso das criações em andamento (entrega do produto ou devolução dos insumos, spec 005) e das caçadas
   * em andamento (todo o loot possível, spec 006). Grava o item inteiro: campo de combate ausente deixa de existir.
   */
  upsertItem(item: AdminItem): Promise<'OK' | 'WEIGHT_OVERFLOW'>;
  /** Lê e trava a receita (spec 005 FR-015). */
  getRecipe(recipeId: string): Promise<RecipeDefinition | null>;
  upsertRecipe(recipe: RecipeDefinition): Promise<void>;
  /** Lê e trava a criatura (spec 006 FR-014). */
  getCreature(creatureId: string): Promise<CreatureContent | null>;
  upsertCreature(creature: CreatureContent): Promise<void>;
  /** Caçadas em andamento contra a criatura: terminam com a criatura do início. */
  countActiveHunts(creatureId: string): Promise<number>;
  contentGraph(): Promise<ContentGraph>;
  /** Criações em andamento que começaram com a receita: terminam com a receita do início (FR-015). */
  countActiveCrafts(recipeId: string): Promise<number>;
  appendAudit(entry: AuditEntry): Promise<void>;
  /** Mais recentes primeiro. */
  listAudit(limit: number): Promise<AuditRecord[]>;
  /** Recalcula a cadeia inteira; devolve o id do primeiro registro adulterado, ou null se íntegra. */
  verifyAuditChain(): Promise<number | null>;
}

export interface AdminUnitOfWork {
  runAdmin<T>(work: (store: AdminStore) => Promise<T>): Promise<T>;
}
