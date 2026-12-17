/**
 * Baú (spec 053 FR-003, FR-004; DEC-120, DEC-122): abrir, guardar e retirar. Ações instantâneas, sem job, na mesma
 * transação: os itens saem de um lado e entram no outro, sem criar nem perder nada.
 */
import { CHEST_CAPACITY_GRAMS, CHEST_REACH, chestWeight, isChestObject } from '../domain/chest';
import type { InventoryStack } from '../domain/craft';
import { admits } from '../domain/gate';
import { type Axial, hexDistance } from '../domain/hex';
import type { Quality } from '../domain/quality';
import type { TransportSpec } from '../domain/transport';
import type { Place } from '../domain/walk';
import { moverKeyOf, ownerKeysOf } from './keys';
import type { CharacterRecord, GameStore, InventoryChange, UnitOfWork } from './ports';
import { carryCapacity, removalOverweight } from './carry';

export interface ChestDeps {
  readonly uow: UnitOfWork;
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

export interface ChestInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly at: Axial;
}

export interface ChestMove extends ChestInput {
  readonly itemId: string;
  readonly quality: Quality;
  readonly quantity: number;
}

type AccessRejection = 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_AT_LOCATION' | 'NO_CHEST' | 'CHEST_LOCKED';
export type ChestRejection = AccessRejection | 'BUSY' | 'INVALID_QUANTITY' | 'MISSING_ITEMS' | 'CHEST_FULL' | 'OVERWEIGHT';

export type OpenChestResult =
  | { ok: true; items: InventoryStack[]; usedGrams: number; capacityGrams: number }
  | { ok: false; reason: AccessRejection };

/** Um lugar que guarda pilhas: o baú do hexágono (spec 053) ou o porão do barco (spec 070). */
export interface Box {
  read(): Promise<InventoryStack[]>;
  change(change: InventoryChange): Promise<void>;
}

/** Aberto para quem tem a chave e está ao alcance. */
export interface Opened {
  readonly ok: true;
  readonly character: CharacterRecord;
  readonly box: Box;
  readonly capacityGrams: number;
}

/** Personagem, alcance, baú e chave, nesta ordem; trava o personagem e depois o hexágono (que serializa o baú). */
async function access(store: GameStore, input: ChestInput): Promise<Opened | { ok: false; reason: AccessRejection }> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  if (hexDistance(character.position, input.at) > CHEST_REACH) return { ok: false, reason: 'NOT_AT_LOCATION' };
  const tile = await store.lockTile(input.at, character.level);
  if (!tile || !isChestObject(tile.object)) return { ok: false, reason: 'NO_CHEST' };
  const keys = await ownerKeysOf(store, tile.owner);
  if (keys && !admits(keys, await moverKeyOf(store, character.id))) return { ok: false, reason: 'CHEST_LOCKED' };
  const place = { q: input.at.q, r: input.at.r, level: character.level };
  const box: Box = { read: () => store.chests.lockChest(place), change: (c) => store.chests.changeChest(place, c) };
  return { ok: true, character, box, capacityGrams: CHEST_CAPACITY_GRAMS[tile.object!] ?? 0 };
}

async function weightsOf(store: GameStore, stacks: readonly InventoryStack[], extra: string): Promise<Record<string, number>> {
  return store.itemWeights([...new Set([...stacks.map((s) => s.itemId), extra])]);
}

export async function listBox(store: GameStore, opened: Opened): Promise<OpenChestResult> {
  const items = await opened.box.read();
  const weights = await store.itemWeights(items.map((s) => s.itemId));
  return { ok: true, items, usedGrams: chestWeight(items, weights), capacityGrams: opened.capacityGrams };
}

type Wanted = Pick<ChestMove, 'itemId' | 'quality' | 'quantity'>;
type MoveResult = { ok: true } | { ok: false; reason: ChestRejection };
type Transports = ReadonlyMap<string, TransportSpec> | undefined;

/** Do inventário para o baú ou porão, até a capacidade dele. */
export async function depositInto(store: GameStore, opened: Opened, input: Wanted, transports: Transports): Promise<MoveResult> {
  const { character, box } = opened;
  if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) return { ok: false, reason: 'INVALID_QUANTITY' };
  const stack = (await store.inventoryOf(character.id)).find((s) => s.itemId === input.itemId && s.quality === input.quality);
  if (!stack || stack.quantity < input.quantity) return { ok: false, reason: 'MISSING_ITEMS' };
  const items = await box.read();
  const weights = await weightsOf(store, items, input.itemId);
  if (chestWeight(items, weights) + (weights[input.itemId] ?? 0) * input.quantity > opened.capacityGrams) return { ok: false, reason: 'CHEST_FULL' };
  const moved = { itemId: input.itemId, quality: input.quality, quantity: input.quantity };
  // guardar o transporte de quem está carregado acima do que sobra (spec 055 FR-003)
  if (await removalOverweight(store, character, [moved], (weights[input.itemId] ?? 0) * input.quantity, transports)) return { ok: false, reason: 'OVERWEIGHT' };
  await store.changeInventory(character.id, { remove: [moved], add: [] });
  await box.change({ remove: [], add: [moved] });
  return { ok: true };
}

/** Do baú ou porão para o inventário, até o que o personagem carrega. */
export async function withdrawFrom(store: GameStore, opened: Opened, input: Wanted, transports: Transports): Promise<MoveResult> {
  const { character, box } = opened;
  if (character.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) return { ok: false, reason: 'INVALID_QUANTITY' };
  const stack = (await box.read()).find((s) => s.itemId === input.itemId && s.quality === input.quality);
  if (!stack || stack.quantity < input.quantity) return { ok: false, reason: 'MISSING_ITEMS' };
  const weight = (await store.itemWeights([input.itemId]))[input.itemId] ?? 0;
  const maxWeight = await carryCapacity(store, character, transports);
  if (character.inventoryWeightCurrent + weight * input.quantity > maxWeight) return { ok: false, reason: 'OVERWEIGHT' };
  const moved = { itemId: input.itemId, quality: input.quality, quantity: input.quantity };
  await box.change({ remove: [moved], add: [] });
  await store.changeInventory(character.id, { remove: [], add: [moved] });
  return { ok: true };
}

export async function openChest(deps: ChestDeps, input: ChestInput): Promise<OpenChestResult> {
  return deps.uow.run(async (store) => {
    const opened = await access(store, input);
    return opened.ok ? listBox(store, opened) : opened;
  });
}

export async function depositToChest(deps: ChestDeps, input: ChestMove): Promise<MoveResult> {
  return deps.uow.run(async (store) => {
    const opened = await access(store, input);
    return opened.ok ? depositInto(store, opened, input, deps.transports) : opened;
  });
}

export async function withdrawFromChest(deps: ChestDeps, input: ChestMove): Promise<MoveResult> {
  return deps.uow.run(async (store) => {
    const opened = await access(store, input);
    return opened.ok ? withdrawFrom(store, opened, input, deps.transports) : opened;
  });
}

/** O baú do hexágono deixa este personagem desmontá-lo pela coleta (spec 053 FR-005)? Sem baú, nada a dizer. */
export async function chestDismantleProblem(store: GameStore, characterId: string, tile: { readonly object?: string | null; readonly owner?: import('../domain/territory').TileOwner }, at: Place): Promise<'CHEST_LOCKED' | 'CHEST_NOT_EMPTY' | null> {
  if (!isChestObject(tile.object)) return null;
  const keys = await ownerKeysOf(store, tile.owner);
  if (keys && !admits(keys, await moverKeyOf(store, characterId))) return 'CHEST_LOCKED';
  return (await store.chests.lockChest(at)).length > 0 ? 'CHEST_NOT_EMPTY' : null;
}
