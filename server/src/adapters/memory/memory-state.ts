/**
 * Estado do mundo em memória (adaptador para testes e desenvolvimento local).
 * Mesmo contrato do adaptador Postgres; nunca usado em produção.
 */
import type { Meal } from '../../domain/nourishment';
import type { DialogDef } from '../../domain/dialogs';
import type { QuestDef } from '../../domain/quests';
import type { MagicState } from './memory-magic';
import type { LedgerEntry } from '../../domain/trade';
import type { ClanState } from './memory-clans';
import { emptyWarState, type WarState } from './memory-wars';
import { emptyCityState, type CityState } from './memory-cities';
import { emptyLandState, type LandState } from './memory-land';
import { emptyP2pMarketState, type P2pMarketState } from './memory-p2p-market';
import type { ChestState } from './memory-chests';
import type { Vitals } from '../../domain/vitals';
import { emptyVesselState, type VesselState } from './memory-vessels';
import { emptyChatState, type ChatState } from './memory-chat';
import { emptySocialState, type SocialState } from './memory-social';
import { emptyQuestState, type QuestState } from './memory-quests';
import { emptyModerationState, type ModerationState } from './memory-moderation';
import type { DungeonInstance } from '../../domain/dungeon';
import type { ArmorInstance, AttributeId, HealthSnapshot, WeaponInstance } from '../../domain/combat';
import type { Loadout } from '../../domain/equipment';
import type { CreatureContent } from '../../domain/game-content';
import type { InventoryStack } from '../../domain/craft';
import { parseStackKey, qualityRank } from '../../domain/quality';
import type { ActionJob } from '../../domain/action-job';
import type { RecipeDefinition, ResourceDefinition } from '../../domain/content';
import { chainHash, GENESIS_HASH } from '../../domain/audit-chain';
import type { TileState } from '../../domain/gather';
import type { Axial } from '../../domain/hex';
import type { Level } from '../../domain/walk';
import type { CharacterSkill } from '../../domain/skills';
import type { AuditEntry, AuditRecord } from '../../application/admin-ports';
import type { GameEvent } from '../../application/ports';

export interface OutboxRow extends GameEvent {
  eventId: number;
  publishedAt: number | null;
}

export interface ItemDefinition {
  readonly weightGrams: number;
  readonly toolTag?: string;
  readonly toolSpeed?: number;
  readonly name?: string;
  readonly type?: string;
  /** Arma e armadura (spec 006 FR-009). */
  readonly weaponDamage?: number;
  readonly weaponAttribute?: AttributeId;
  readonly armorValue?: number;
}

/** Só os números de combate de um item (o Editor de Itens ainda não os edita: são preservados, spec 006 T-601). */
export function combatFields(item: Pick<ItemDefinition, "weaponDamage" | "weaponAttribute" | "armorValue"> | undefined): Pick<ItemDefinition, 'weaponDamage' | 'weaponAttribute' | 'armorValue'> {
  if (!item) return {};
  return {
    ...(item.weaponDamage !== undefined ? { weaponDamage: item.weaponDamage } : {}),
    ...(item.weaponAttribute !== undefined ? { weaponAttribute: item.weaponAttribute } : {}),
    ...(item.armorValue !== undefined ? { armorValue: item.armorValue } : {}),
  };
}

export interface CharacterRow {
  id: string;
  playerId: string;
  name: string;
  position: Axial;
  /** 0 superfície, −1 caverna (spec 009 FR-008). */
  level: Level;
  isOnline: boolean;
  busyJobId: string | null;
  skills: CharacterSkill[];
  inventoryWeightCurrent: number;
  inventoryWeightMax: number;
  health: HealthSnapshot;
  /** Saldo de moedas (spec 020). */
  coins: number;
  /** Último golpe PvP em epoch ms (spec 029). */
  lastPvpAt?: number;
  meal?: Meal;
  vitals?: Vitals;
  loadout?: Loadout;
}

/** Um lançamento do livro-razão em memória (spec 020 FR-002). */
export interface LedgerRow extends LedgerEntry {
  readonly characterId: string;
  readonly jobId: string;
  readonly at: number;
}

export interface TileSeed extends TileState {
  readonly terrain?: string;
  /** Sem nível, superfície (spec 009 FR-008). */
  readonly level?: Level;
}

export interface MemoryState {
  characters: Record<string, CharacterRow>;
  wars: WarState;
  cities: CityState;
  land: LandState;
  p2pMarket: P2pMarketState;
  chests: ChestState;
  /** Embarcações e porões (spec 070). */
  fleet: VesselState;
  /** Perfil mágico por personagem (spec 046; DEC-128). */
  magic: MagicState;
  chat: ChatState;
  social: SocialState;
  quests: QuestState;
  inventories: Record<string, Record<string, number>>;
  tiles: Record<string, TileSeed>;
  /** Amostrador procedural sob demanda para mundos planetários em delta esparso (spec 048; DEC-80). */
  tileFallback?: (coord: Axial, level: Level) => TileSeed | null;
  resources: Record<string, ResourceDefinition>;
  items: Record<string, ItemDefinition>;
  recipes: Record<string, RecipeDefinition>;
  creatures: Record<string, CreatureContent>;
  /** Skills do conteúdo (a memória não tem tabela; sem semente, valem as que o conteúdo usa). */
  skills?: readonly string[];
  jobs: Record<string, ActionJob>;
  events: OutboxRow[];
  /** Próximo id do outbox (sequência: não se repete quando a eliminação da conta tira eventos do meio). */
  nextEventId: number;
  /** Índice do primeiro evento possivelmente não publicado: o relay não varre o histórico inteiro a cada volta. */
  outboxCursor: number;
  audit: Array<AuditRecord & { previousHash: string }>;
  /** Sanções e denúncias (spec 083). */
  moderation: ModerationState;
  /** Jogadores com o rol de personagens fechado pela eliminação da conta (RT04 S-20). */
  closedPlayers: Record<string, true>;
  /** Hexágonos que esperam renascer, pela chave de `tileKey` (spec 010 FR-003): o índice parcial da memória. */
  regrowing: Record<string, { readonly at: number; readonly coord: Axial; readonly level: Level }>;
  /** Última exploração por personagem e portal, pela chave `personagem|portal` (spec 014 FR-006). */
  portalVisits: Record<string, number>;
  /** Contadores do mundo (spec 015 FR-002). */
  worldCounters: Record<string, number>;
  /** Masmorras abertas, pelo nível (spec 018). */
  dungeons: Record<string, DungeonInstance>;
  /** Livro-razão das moedas, só acrescentado (spec 020). */
  ledger: LedgerRow[];
  /** Clãs (spec 021). */
  clans: ClanState['clans'];
  clanMembers: ClanState['clanMembers'];
  clanInvites: ClanState['clanInvites'];
  clanApplications: ClanState['clanApplications'];
  clanCirculars: ClanState['clanCirculars'];
  nextCircularId: number;
  clanTreasuryLog: ClanState['clanTreasuryLog'];
  nextTreasuryId: number;
  clanRelations: ClanState['clanRelations'];
  characterRankings: ClanState['characterRankings'];
  clanRankings: ClanState['clanRankings'];
}

export interface CharacterSeed {
  readonly id: string;
  readonly playerId: string;
  readonly position: Axial;
  readonly level?: Level;
  readonly isOnline: boolean;
  readonly skills: readonly CharacterSkill[];
  readonly inventory: Readonly<Record<string, number>>;
  readonly inventoryWeightMax: number;
  readonly health: HealthSnapshot;
  /** Saldo inicial (spec 020); sem ele, 0. */
  readonly coins?: number;
}

export interface MemoryWorldSeed {
  readonly characters: readonly CharacterSeed[];
  readonly tiles: readonly TileSeed[];
  readonly tileFallback?: (coord: Axial, level: Level) => TileSeed | null;
  readonly resources: readonly ResourceDefinition[];
  readonly items: Readonly<Record<string, ItemDefinition>>;
  readonly recipes?: readonly RecipeDefinition[];
  readonly creatures?: readonly CreatureContent[];
  readonly skills?: readonly string[];
  /** Missões do conteúdo (spec 078). */
  readonly quests?: readonly QuestDef[];
  readonly dialogs?: readonly DialogDef[];
}

/** Chave do hexágono no mapa: "q,r" na superfície, "q,r@-1" na caverna. */
export function tileKey(coord: Axial, level: Level = 0): string {
  return level === 0 ? `${coord.q},${coord.r}` : `${coord.q},${coord.r}@${level}`;
}

/** Lê um hexágono do delta esparso ou, se intocado, do gerador procedural sob demanda (spec 048). */
export function resolveTile(state: Pick<MemoryState, 'tiles' | 'tileFallback'>, coord: Axial, level: Level = 0): TileSeed | undefined {
  return state.tiles[tileKey(coord, level)] ?? state.tileFallback?.(coord, level) ?? undefined;
}

/** Peso de um inventário por pilha (`stackKey`): a qualidade não muda o peso (DEC-56 Q7). */
export function inventoryWeight(inventory: Readonly<Record<string, number>>, items: Readonly<Record<string, ItemDefinition>>): number {
  return Object.entries(inventory).reduce((sum, [key, qty]) => sum + (items[parseStackKey(key).itemId]?.weightGrams ?? 0) * qty, 0);
}

/** Pilhas do inventário em memória, ordenadas por item e qualidade (a mesma ordem do PostgreSQL). */
export function inventoryStacks(inventory: Readonly<Record<string, number>>): InventoryStack[] {
  return Object.entries(inventory)
    .filter(([, quantity]) => quantity > 0)
    .map(([key, quantity]) => ({ ...parseStackKey(key), quantity }))
    .sort((a, b) => a.itemId.localeCompare(b.itemId) || qualityRank(a.quality) - qualityRank(b.quality));
}

/** Armas e armaduras carregadas, por item e qualidade. */
export function gearOfState(state: Pick<MemoryState, 'inventories' | 'items'>, characterId: string): { weapons: WeaponInstance[]; armors: ArmorInstance[] } {
  const stacks = inventoryStacks(state.inventories[characterId] ?? {});
  return {
    weapons: stacks.flatMap(({ itemId, quality }) => {
      const i = state.items[itemId];
      return i?.weaponDamage !== undefined && i.weaponAttribute !== undefined ? [{ itemId, damage: i.weaponDamage, attribute: i.weaponAttribute, quality }] : [];
    }),
    armors: stacks.flatMap(({ itemId, quality }) => {
      const armor = state.items[itemId]?.armorValue;
      return armor !== undefined ? [{ itemId, armor, quality }] : [];
    }),
  };
}

export function stateFromSeed(seed: MemoryWorldSeed): MemoryState {
  const state: MemoryState = { characters: {}, wars: emptyWarState(), cities: emptyCityState(), land: emptyLandState(), p2pMarket: emptyP2pMarketState(), chests: {}, fleet: emptyVesselState(), magic: {}, chat: emptyChatState(), social: emptySocialState(), quests: emptyQuestState(seed.quests, seed.dialogs), moderation: emptyModerationState(), inventories: {}, tiles: {}, resources: {}, items: { ...seed.items }, recipes: {}, creatures: {}, jobs: {}, events: [], nextEventId: 1, outboxCursor: 0, audit: [], closedPlayers: {}, regrowing: {}, portalVisits: {}, worldCounters: {}, dungeons: {}, ledger: [], clans: {}, clanMembers: {}, clanInvites: {}, clanApplications: {}, clanCirculars: {}, nextCircularId: 1, clanTreasuryLog: {}, nextTreasuryId: 1, clanRelations: {}, characterRankings: [], clanRankings: [] };
  for (const c of seed.characters) {
    const { inventory, ...rest } = c;
    state.inventories[c.id] = { ...inventory };
    state.characters[c.id] = { ...rest, level: c.level ?? 0, name: c.id, skills: [...c.skills], busyJobId: null, inventoryWeightCurrent: inventoryWeight(inventory, seed.items), coins: c.coins ?? 0 };
  }
  for (const t of seed.tiles) state.tiles[tileKey(t.coord, t.level)] = { ...t, resources: { ...t.resources } };
  for (const r of seed.resources) state.resources[r.id] = r;
  for (const r of seed.recipes ?? []) state.recipes[r.id] = r;
  for (const c of seed.creatures ?? []) state.creatures[c.id] = c;
  if (seed.skills) state.skills = [...seed.skills];
  if (seed.tileFallback) state.tileFallback = seed.tileFallback;
  return state;
}

/** Elo novo da trilha encadeada (o mesmo para o admin e para o jogo). */
export function appendAuditRecord(state: MemoryState, entry: AuditEntry): void {
  const previousHash = state.audit.at(-1)?.hash ?? GENESIS_HASH;
  const copy = structuredClone(entry);
  state.audit.push({ ...copy, id: state.audit.length + 1, previousHash, hash: chainHash(previousHash, copy) });
}
