/**
 * Regras dos editores de conteúdo (Manifesto Cap. V; spec 001 FR-013).
 * Validação pura: o que não passa aqui nunca chega ao banco nem à trilha de auditoria.
 */

import { ATTRIBUTES, type AttributeId } from './combat';
import { isToolSpeed } from './quality';

export const ITEM_TYPES = ['TOOL', 'RESOURCE', 'CONSUMABLE', 'EQUIPMENT', 'WEAPON', 'ARMOR'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

const MAX_TILE_STOCK = 10_000_000;
const MAX_ITEM_WEIGHT_GRAMS = 1_000_000;
const MAX_WEAPON_DAMAGE = 10_000;
const MAX_ARMOR = 100_000;
const TERRAIN = /^[A-Z][A-Z_]{0,29}$/;
const TOOL_TAG = /^[a-z][a-z0-9-]{0,29}$/;

export interface TileEdit {
  readonly terrain: string;
  /** Objeto sobre o chão (spec 008 FR-009); ausente ou nulo: nenhum. */
  readonly object?: string | null;
  readonly resources: Readonly<Record<string, number>>;
}

export interface ItemEdit {
  readonly name: string;
  readonly type: string;
  readonly weightGrams: number;
  readonly toolTag?: string;
  /** Velocidade de coleta da ferramenta (spec 005 Q11); ausente vale 1. */
  readonly toolSpeed?: number;
  /** Arma (spec 006 FR-009): dano base e atributo relevante; os dois juntos. */
  readonly weaponDamage?: number;
  readonly weaponAttribute?: string;
  /** Armadura (spec 006 FR-009). Arma e armadura no mesmo item são recusadas, como no carregador. */
  readonly armorValue?: number;
}

export function validateTileEdit(edit: TileEdit, knownResources: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  if (!TERRAIN.test(edit.terrain)) errors.push('terreno deve ser MAIÚSCULO_COM_SUBLINHADO (1–30)');
  if (edit.object !== undefined && edit.object !== null && !TERRAIN.test(edit.object)) errors.push('objeto deve ser MAIÚSCULO_COM_SUBLINHADO (1–30)');
  for (const [resourceId, stock] of Object.entries(edit.resources)) {
    if (!knownResources.has(resourceId)) errors.push(`recurso desconhecido: ${resourceId}`);
    if (!Number.isInteger(stock) || stock < 0 || stock > MAX_TILE_STOCK) errors.push(`estoque inválido de ${resourceId}`);
  }
  return errors;
}

export function validateItemEdit(edit: ItemEdit): string[] {
  const errors: string[] = [];
  const name = edit.name.trim();
  if (name.length < 1 || name.length > 100) errors.push('nome deve ter 1–100 caracteres');
  if (!(ITEM_TYPES as readonly string[]).includes(edit.type)) errors.push(`tipo deve ser um de ${ITEM_TYPES.join(', ')}`);
  if (!Number.isInteger(edit.weightGrams) || edit.weightGrams < 0 || edit.weightGrams > MAX_ITEM_WEIGHT_GRAMS) errors.push('peso deve ser inteiro em gramas (0–1.000.000)');
  if (edit.toolTag !== undefined && !TOOL_TAG.test(edit.toolTag)) errors.push('etiqueta de ferramenta inválida');
  if (edit.toolSpeed !== undefined && (edit.toolTag === undefined || !isToolSpeed(edit.toolSpeed))) errors.push('velocidade de ferramenta exige etiqueta e fica entre 0,5 e 3');
  return [...errors, ...combatEditErrors(edit)];
}

const positive = (n: number | undefined, max: number) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= max;

function combatEditErrors(edit: ItemEdit): string[] {
  const errors: string[] = [];
  const weapon = edit.weaponDamage !== undefined || edit.weaponAttribute !== undefined;
  if (weapon && !(positive(edit.weaponDamage, MAX_WEAPON_DAMAGE) && isAttribute(edit.weaponAttribute))) {
    errors.push(`arma exige dano > 0 e um atributo (${ATTRIBUTES.join(', ')}); dano até 10.000`);
  }
  if (edit.armorValue !== undefined && !positive(edit.armorValue, MAX_ARMOR)) errors.push('armadura deve ser > 0; armadura até 100.000');
  if (weapon && edit.armorValue !== undefined) errors.push('arma e armadura ao mesmo tempo');
  return errors;
}

export const isAttribute = (v: unknown): v is AttributeId => (ATTRIBUTES as readonly unknown[]).includes(v);
