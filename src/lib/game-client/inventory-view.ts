/**
 * A ficha de um item (Manifesto Cap. III 2.2; spec 075 FR-004): o que o catálogo e a qualidade dizem dele, pronto para a
 * tela. Item fora do catálogo nunca some: aparece com o id e tipo desconhecido.
 */
import { qualityLabel } from './craft-view';
import { foodOf, foodText } from './nourishment';
import type { Catalog, CatalogItem, InventoryStack } from './protocol';
import { formatKg } from './view-model';
import { toolLabel } from './worn';

const TYPE_LABEL: Readonly<Record<string, string>> = {
  TOOL: 'Ferramenta',
  RESOURCE: 'Recurso',
  CONSUMABLE: 'Consumível',
  EQUIPMENT: 'Equipamento',
  WEAPON: 'Arma',
  ARMOR: 'Armadura',
  UNKNOWN: 'Desconhecido',
};

const ATTRIBUTE_LABEL: Readonly<Record<string, string>> = { strength: 'força', dexterity: 'destreza', intelligence: 'inteligência', constitution: 'constituição' };

export const itemTypeLabel = (type: string): string => TYPE_LABEL[type] ?? type;

export const itemName = (itemId: string, catalog: Catalog | null): string => catalog?.items.find((i) => i.id === itemId)?.name ?? itemId;

const decimal = (n: number, digits = 1) => n.toLocaleString('pt-BR', { maximumFractionDigits: digits });

type Fact = readonly [label: string, value: string];

/** O que o item faz em uso: dano, armadura, trabalho, carga ou alimento, já com a qualidade. */
function workFacts(item: CatalogItem, quality: InventoryStack['quality'], catalog: Catalog): Fact[] {
  const factor = catalog.gearQuality?.[quality] ?? 1;
  const ride = catalog.transports?.find((t) => t.id === item.id);
  const food = foodOf(item.id);
  const facts: Fact[] = [];
  if (item.weaponDamage != null) facts.push(['Dano', `${decimal(item.weaponDamage * factor)}${item.weaponAttribute ? ` (${ATTRIBUTE_LABEL[item.weaponAttribute] ?? item.weaponAttribute})` : ''}`]);
  if (item.armorValue != null) facts.push(['Armadura', decimal(item.armorValue * factor)]);
  if (item.toolTag) facts.push(['Serve como', toolLabel(item.toolTag)]);
  if (item.toolSpeed != null) facts.push(['Velocidade da ferramenta', `×${decimal(item.toolSpeed, 2)}`]);
  if (ride && ride.carryBonusGrams > 0) facts.push(['Carga', `+${formatKg(ride.carryBonusGrams)}`]);
  if (ride && ride.speedFactor < 1) facts.push(['Passo', `${Math.round((1 / ride.speedFactor - 1) * 100)}% mais rápido`]);
  if (food) facts.push(['Ao comer', foodText(food)]);
  return facts;
}

/** As linhas da ficha, na ordem da tela. */
export function itemFacts({ itemId, quality, quantity }: InventoryStack, catalog: Catalog | null): Fact[] {
  const item = catalog?.items.find((i) => i.id === itemId);
  const weight = !item ? '—' : quantity > 1 ? `${formatKg(item.weightGrams)} cada · ${formatKg(item.weightGrams * quantity)} no total` : formatKg(item.weightGrams);
  return [
    ['Tipo', itemTypeLabel(item?.type ?? 'UNKNOWN')],
    ['Qualidade', qualityLabel(quality)],
    ...(item && catalog ? workFacts(item, quality, catalog) : []),
    ['Peso', weight],
  ];
}
