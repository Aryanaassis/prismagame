/**
 * Tela de Inventário (Manifesto Cap. III 2.2; spec 004 FR-014). Puro: inventário do servidor + catálogo → linhas que
 * a tela filtra e ordena. Item fora do catálogo nunca some: aparece com o id e tipo desconhecido.
 */
import type { Catalog, InventoryStack } from './protocol';

export type InventorySort = 'name' | 'weight' | 'type';
export const INVENTORY_SORTS: readonly { id: InventorySort; label: string }[] = [
  { id: 'name', label: 'Nome' },
  { id: 'weight', label: 'Peso' },
  { id: 'type', label: 'Tipo' },
];

export interface InventoryRow {
  /** Chave da pilha: o id do item (Comum) ou `item#QUALIDADE`, como no servidor. */
  readonly id: string;
  readonly itemId: string;
  /** Qualidade da pilha (spec 005 FR-014); Comum quando o servidor não manda pilhas. */
  readonly quality: string;
  readonly name: string;
  /** Tipo do catálogo (TOOL, RESOURCE…) ou UNKNOWN para item fora dele. */
  readonly type: string;
  readonly quantity: number;
  readonly unitGrams: number | null;
  readonly totalGrams: number | null;
  readonly toolTag: string | null;
  /** Velocidade de coleta do item (spec 005 Q11); null quando o item não define (vale 1). */
  readonly toolSpeed: number | null;
}

const TYPE_LABEL: Readonly<Record<string, string>> = {
  TOOL: 'Ferramenta',
  RESOURCE: 'Recurso',
  CONSUMABLE: 'Consumível',
  EQUIPMENT: 'Equipamento',
  WEAPON: 'Arma',
  ARMOR: 'Armadura',
  UNKNOWN: 'Desconhecido',
};

export function itemTypeLabel(type: string): string {
  return TYPE_LABEL[type] ?? type;
}

function row({ itemId, quality, quantity }: InventoryStack, catalog: Catalog | null): InventoryRow {
  const id = quality === 'COMMON' ? itemId : `${itemId}#${quality}`;
  const item = catalog?.items.find((i) => i.id === itemId);
  if (!item) return { id, itemId, quality, name: itemId, type: 'UNKNOWN', quantity, unitGrams: null, totalGrams: null, toolTag: null, toolSpeed: null };
  return { id, itemId, quality, name: item.name, type: item.type, quantity, unitGrams: item.weightGrams, totalGrams: item.weightGrams * quantity, toolTag: item.toolTag, toolSpeed: item.toolSpeed ?? null };
}

/** Uma linha por pilha (item, qualidade); sem pilhas (servidor anterior à Forja), uma por item, tudo Comum. */
export function inventoryRows(inventory: Readonly<Record<string, number>>, catalog: Catalog | null, stacks?: readonly InventoryStack[]): InventoryRow[] {
  const source = stacks ?? Object.entries(inventory).map(([itemId, quantity]) => ({ itemId, quality: 'COMMON' as const, quantity }));
  return source.filter((s) => s.quantity > 0).map((s) => row(s, catalog));
}

const byName = (a: InventoryRow, b: InventoryRow) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
const byType = (a: string, b: string) => itemTypeLabel(a).localeCompare(itemTypeLabel(b), 'pt-BR');
const COMPARE: Readonly<Record<InventorySort, (a: InventoryRow, b: InventoryRow) => number>> = {
  name: byName,
  // mais pesado primeiro; sem peso conhecido vai para o fim
  weight: (a, b) => (b.totalGrams ?? -1) - (a.totalGrams ?? -1) || byName(a, b),
  type: (a, b) => byType(a.type, b.type) || byName(a, b),
};

export function sortRows(rows: readonly InventoryRow[], by: InventorySort): InventoryRow[] {
  return [...rows].sort(COMPARE[by]);
}

/** `ALL` mostra tudo. */
export function filterRows(rows: readonly InventoryRow[], type: string): InventoryRow[] {
  return type === 'ALL' ? [...rows] : rows.filter((r) => r.type === type);
}

/** Tipos presentes no inventário, em ordem de rótulo: viram os botões de filtro. */
export function typesPresent(rows: readonly InventoryRow[]): string[] {
  return [...new Set(rows.map((r) => r.type))].sort(byType);
}
