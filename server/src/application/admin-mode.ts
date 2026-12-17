/**
 * Modo Admin / Sandbox ativável (DEC-109): libera moedas, todas as skills no máximo (respeitando IMM-003),
 * ferramentas/equipamentos MASTERWORK, montarias/carroça e estoque de recursos pelo livro-razão e inventário reais.
 * Segurança (OWASP): permitido apenas para contas com `role === 'admin'` ou quando `allowDevAdminMode` está ativo em dev.
 */
import type { InventoryStack } from '../domain/craft';
import type { GameContent } from '../domain/game-content';
import { type CharacterSkill, SKILL_TOTAL_CAP } from '../domain/skills';
import { effectiveCarryCapacity, transportCatalog } from '../domain/transport';
import type { Loadout } from '../domain/equipment';
import { transportInUse } from './carry';
import type { Clock, IdGenerator, UnitOfWork } from './ports';

export const ADMIN_TARGET_COINS = 999_999_999;
export const ADMIN_RESOURCE_STOCK = 50;

export interface AdminModeDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly content: GameContent;
  readonly activeIds: Set<string>;
}

export interface ToggleAdminModeInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly enabled: boolean;
}

export type ToggleAdminModeResult =
  | { readonly ok: true; readonly enabled: boolean; readonly coins: number }
  | { readonly ok: false; readonly reason: 'CHARACTER_NOT_FOUND' | 'FORBIDDEN' };

function buildAdminSkills(content: GameContent): CharacterSkill[] {
  const count = Math.max(1, content.skills.length);
  const perSkill = Math.min(1000, Math.floor(SKILL_TOTAL_CAP / count));
  return content.skills.map((s) => ({ skillId: s.id, value: perSkill, isLocked: false }));
}

const isGear = (type: string) => type === 'TOOL' || type === 'WEAPON' || type === 'ARMOR' || type === 'TRANSPORT';

/**
 * Equipamento e transportes primeiro (1 de cada, Obra-Prima); depois os recursos, até ADMIN_RESOURCE_STOCK de cada,
 * só enquanto couberem na capacidade com os transportes (spec 055 FR-005). O equipamento entra mesmo acima dela.
 */
function buildAdminTopUp(content: GameContent, current: readonly InventoryStack[], character: { inventoryWeightCurrent: number; inventoryWeightMax: number; loadout?: Loadout }): InventoryStack[] {
  const owned = new Map<string, number>();
  for (const s of current) owned.set(s.itemId, (owned.get(s.itemId) ?? 0) + s.quantity);
  const add: InventoryStack[] = [];
  let weight = character.inventoryWeightCurrent;
  for (const item of content.items.filter((i) => isGear(i.type))) {
    if ((owned.get(item.id) ?? 0) >= 1) continue;
    add.push({ itemId: item.id, quality: 'MASTERWORK', quantity: 1 });
    owned.set(item.id, 1);
    weight += item.weightGrams;
  }
  const carried = [...owned].map(([itemId, quantity]) => ({ itemId, quantity }));
  const capacity = effectiveCarryCapacity(character.inventoryWeightMax, transportInUse(carried, character.loadout, transportCatalog(content.transports)));
  // a mesma quantidade de cada recurso, a maior que caiba (até ADMIN_RESOURCE_STOCK): encher 50 de cada em ordem deixava
  // os últimos de fora (os fragmentos de grimório ou a madeira, conforme a ordem) e o sandbox não testava tudo
  const resources = content.items.filter((i) => !isGear(i.type));
  const missing = (id: string) => Math.max(0, ADMIN_RESOURCE_STOCK - (owned.get(id) ?? 0));
  const free = Math.max(0, capacity - weight);
  let each = ADMIN_RESOURCE_STOCK;
  const weightFor = (n: number) => resources.reduce((sum, i) => sum + i.weightGrams * Math.min(n, missing(i.id)), 0);
  while (each > 0 && weightFor(each) > free) each--;
  for (const item of resources) {
    const quantity = Math.min(each, missing(item.id));
    if (quantity > 0) add.push({ itemId: item.id, quality: 'COMMON', quantity });
  }
  return add;
}

/** O mesmo equipamento, com montaria e veículo de volta ao automático. */
function mounted(loadout: Loadout | undefined): Loadout {
  if (!loadout || (loadout.mount === undefined && loadout.vehicle === undefined)) return loadout ?? {};
  const { mount: _mount, vehicle: _vehicle, ...rest } = loadout;
  return rest;
}

export async function toggleAdminMode(deps: AdminModeDeps, input: ToggleAdminModeInput): Promise<ToggleAdminModeResult> {
  return deps.uow.run(async (store) => {
    const character = await store.lockCharacter(input.characterId);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const now = deps.clock.now();
    if (!input.enabled) {
      deps.activeIds.delete(character.id);
      await store.appendAudit({ actorPlayerId: input.playerId, action: 'DEV_GRANT', target: character.id, before: { adminMode: true }, after: { adminMode: false }, occurredAt: now });
      return { ok: true, enabled: false, coins: character.coins };
    }
    deps.activeIds.add(character.id);
    const deltaCoins = Math.max(0, ADMIN_TARGET_COINS - character.coins);
    if (deltaCoins > 0) {
      await store.postLedger(character.id, [{ delta: deltaCoins, source: 'dev:admin-mode', sink: 'character', reason: 'DEV_GRANT' }], deps.ids.newId(), now);
    }
    await store.saveSkills(character.id, buildAdminSkills(deps.content));
    const inventory = await store.inventoryOf(character.id);
    // a montaria e a carroça que o modo dá entram em uso: a pé, só o equipamento já passa da carga (spec 075)
    const loadout = mounted(character.loadout);
    if (loadout !== character.loadout) await store.setLoadout(character.id, loadout);
    const toAdd = buildAdminTopUp(deps.content, inventory, { ...character, loadout });
    if (toAdd.length > 0) await store.changeInventory(character.id, { remove: [], add: toAdd });
    await store.appendAudit({
      actorPlayerId: input.playerId,
      action: 'DEV_GRANT',
      target: character.id,
      before: { coins: character.coins },
      after: { adminMode: true, coins: character.coins + deltaCoins, itemsAdded: toAdd.length },
      occurredAt: now,
    });
    return { ok: true, enabled: true, coins: character.coins + deltaCoins };
  });
}
