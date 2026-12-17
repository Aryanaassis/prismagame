/**
 * O que está em uso (spec 075 FR-003): o item escolhido em cada lugar ou, no automático, o mesmo que o servidor usaria.
 * Também as ferramentas: de cada tipo, a que trabalha mais rápido.
 */
import { stacksOf, type GridItem } from './item-grid';
import type { Catalog, CatalogItem, CharacterState, EquipSlot, Quality } from './protocol';

export interface Worn extends GridItem {
  /** Ninguém escolheu: é o melhor que se carrega. */
  readonly auto: boolean;
}

export const SLOT_LABEL: Readonly<Record<EquipSlot, string>> = { weapon: 'Arma', armor: 'Armadura', mount: 'Montaria', vehicle: 'Veículo' };

const itemOf = (catalog: Catalog, id: string): CatalogItem | undefined => catalog.items.find((i) => i.id === id);
const transportOf = (catalog: Catalog, id: string) => catalog.transports?.find((t) => t.id === id);

/** O lugar em que o item vai; null se não se equipa. */
export function slotFor(itemId: string, catalog: Catalog): EquipSlot | null {
  const item = itemOf(catalog, itemId);
  if (item?.weaponDamage != null) return 'weapon';
  if (item?.armorValue != null) return 'armor';
  const transport = transportOf(catalog, itemId);
  return transport ? (transport.kind === 'MOUNT' ? 'mount' : 'vehicle') : null;
}

/** Quanto o item vale no lugar dele: dano ou armadura com a qualidade; no transporte, a carga e depois o passo. */
function worth(stack: GridItem, catalog: Catalog): number {
  const item = itemOf(catalog, stack.itemId);
  const quality = catalog.gearQuality?.[stack.quality] ?? 1;
  const transport = transportOf(catalog, stack.itemId);
  if (transport) return transport.carryBonusGrams + (1 - transport.speedFactor);
  return (item?.weaponDamage ?? item?.armorValue ?? 0) * quality;
}

export function wornItems(character: CharacterState, catalog: Catalog): Readonly<Record<EquipSlot, Worn | null>> {
  const stacks = stacksOf(character);
  const wear = (slot: EquipSlot): Worn | null => {
    const choice = character.loadout?.[slot];
    if (choice === null) return null;
    const fitting = stacks.filter((s) => slotFor(s.itemId, catalog) === slot);
    const chosen = choice ? fitting.find((s) => s.itemId === choice.itemId && s.quality === choice.quality) : undefined;
    if (chosen) return { ...chosen, auto: false };
    const best = fitting.reduce<GridItem | null>((top, s) => (!top || worth(s, catalog) > worth(top, catalog) ? s : top), null);
    return best ? { ...best, auto: true } : null;
  };
  return { weapon: wear('weapon'), armor: wear('armor'), mount: wear('mount'), vehicle: wear('vehicle') };
}

const TOOL_LABEL: Readonly<Record<string, string>> = { axe: 'Machado', pickaxe: 'Picareta', hammer: 'Martelo', hoe: 'Enxada', rod: 'Vara de pesca' };
export const toolLabel = (tag: string): string => TOOL_LABEL[tag] ?? tag;

/** Por tipo de ferramenta, a que se usa (o servidor escolhe a mais rápida); null se falta. */
export function toolsInUse(character: CharacterState, catalog: Catalog): { readonly tag: string; readonly item: GridItem | null }[] {
  const tags = [...new Set(catalog.items.flatMap((i) => (i.toolTag ? [i.toolTag] : [])))];
  const stacks = stacksOf(character);
  const speed = (s: GridItem) => (itemOf(catalog, s.itemId)?.toolSpeed ?? 1) * (catalog.gearQuality?.[s.quality] ?? 1);
  return tags.map((tag) => ({ tag, item: stacks.filter((s) => itemOf(catalog, s.itemId)?.toolTag === tag).reduce<GridItem | null>((top, s) => (!top || speed(s) > speed(top) ? s : top), null) }));
}

/**
 * Como se viaja com o que está em uso: o nome curto ("Mula + Carroça") e se o passo é o do transporte. A mesma conta do
 * servidor (`effectiveTransport`): com veículo, o passo é o maior dos dois; sem ele, o da montaria; abaixo de 1, não se corre.
 */
export function rideOf(character: CharacterState, catalog: Catalog | null): { readonly label: string | null; readonly paced: boolean } {
  if (!catalog?.transports) return { label: null, paced: false };
  const { mount, vehicle } = wornItems(character, catalog);
  const factor = (w: Worn | null) => (w ? transportOf(catalog, w.itemId)?.speedFactor ?? 1 : null);
  const [m, v] = [factor(mount), factor(vehicle)];
  const speed = v !== null ? Math.max(v, m ?? 0) : (m ?? 1);
  const short = (w: Worn | null) => (w ? (itemOf(catalog, w.itemId)?.name ?? w.itemId).split(' ')[0] : null);
  const names = [short(mount), short(vehicle)].filter((n): n is string => n !== null);
  return { label: names.length > 0 ? names.join(' + ') : null, paced: speed < 1 };
}

export const qualityRank: Readonly<Record<Quality, number>> = { COMMON: 0, EXCELLENT: 1, MASTERWORK: 2 };
