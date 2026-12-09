/**
 * Lógica pura dos editores (Manifesto Cap. V; spec 001 T-402/T-406): monta a grade da região, rascunhos de
 * formulário e o corpo das requisições. A validação de verdade é do servidor; aqui só se evita mandar lixo
 * óbvio e se mostra o erro perto do campo.
 */
import { hexDistance } from './hex-layout';
import type { Axial, AuditRecord, CatalogItem, ItemEdit, Tile, TileEdit } from './protocol';

export const ITEM_TYPES = ['TOOL', 'RESOURCE', 'CONSUMABLE', 'EQUIPMENT', 'WEAPON', 'ARMOR'] as const;
/** Atributos do servidor (Cap. IV 1.1); o rótulo é só exibição. */
export const ATTRIBUTE_LABEL: Readonly<Record<string, string>> = { strength: 'Força', dexterity: 'Destreza', intelligence: 'Inteligência', constitution: 'Constituição' };
export const EDITOR_MAX_RADIUS = 20;
const ITEM_ID = /^[a-z][a-z0-9-]{0,49}$/;
const TOOL_TAG = /^[a-z][a-z0-9-]{0,29}$/;

export interface RegionCell {
  readonly coord: Axial;
  /** null = coordenada vazia: o editor pode criar um hexágono ali. */
  readonly tile: Tile | null;
}

/** Todas as coordenadas a até `radius` passos do centro, existentes ou não, ordenadas por (r, q). */
export function regionCells(center: Axial, radius: number, tiles: readonly Tile[]): RegionCell[] {
  const byKey = new Map(tiles.map((t) => [`${t.coord.q},${t.coord.r}`, t]));
  const cells: RegionCell[] = [];
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dq = -radius; dq <= radius; dq++) {
      const coord = { q: center.q + dq, r: center.r + dr };
      if (hexDistance(center, coord) > radius) continue;
      cells.push({ coord, tile: byKey.get(`${coord.q},${coord.r}`) ?? null });
    }
  }
  return cells;
}

export interface TileDraft {
  readonly terrain: string;
  /** Objeto sobre o chão (spec 008 FR-009); vazio = nenhum. */
  readonly object: string;
  /** Estoque como texto do campo, por recurso conhecido. */
  readonly stocks: Readonly<Record<string, string>>;
}

export function tileDraft(tile: Tile | null, resourceIds: readonly string[], defaultTerrain: string): TileDraft {
  const stocks: Record<string, string> = {};
  for (const id of resourceIds) stocks[id] = String(tile?.resources[id] ?? 0);
  return { terrain: tile?.terrain ?? defaultTerrain, object: tile?.object ?? '', stocks };
}

export type Built<T> = { ok: true; value: T } | { ok: false; errors: string[] };

/** Estoques vazios ou zero não vão no corpo (o hex fica sem aquele recurso). */
export function buildTileEdit(draft: TileDraft): Built<TileEdit> {
  const errors: string[] = [];
  const resources: Record<string, number> = {};
  for (const [id, text] of Object.entries(draft.stocks)) {
    const trimmed = text.trim();
    if (trimmed === '') continue;
    if (!/^\d{1,8}$/.test(trimmed)) {
      errors.push(`Estoque de ${id} deve ser um inteiro não negativo.`);
      continue;
    }
    const stock = Number(trimmed);
    if (stock > 0) resources[id] = stock;
  }
  if (!draft.terrain) errors.push('Escolha um terreno.');
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: { terrain: draft.terrain, object: draft.object || null, resources } };
}

export interface ItemDraft {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly weightGrams: string;
  readonly toolTag: string;
  /** Velocidade de coleta (spec 005 Q11); vazio = não definida (vale 1). */
  readonly toolSpeed: string;
  /** Arma e armadura (spec 006 FR-009); vazio = o item não é arma, ou não é armadura. */
  readonly weaponDamage: string;
  readonly weaponAttribute: string;
  readonly armorValue: string;
}

const decimalText = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toLocaleString('pt-BR', { maximumFractionDigits: 2, useGrouping: false }));

export function itemDraft(item: CatalogItem | null): ItemDraft {
  if (!item) return { id: '', name: '', type: 'RESOURCE', weightGrams: '0', toolTag: '', toolSpeed: '', weaponDamage: '', weaponAttribute: '', armorValue: '' };
  return {
    id: item.id,
    name: item.name,
    type: item.type,
    weightGrams: String(item.weightGrams),
    toolTag: item.toolTag ?? '',
    toolSpeed: decimalText(item.toolSpeed),
    weaponDamage: decimalText(item.weaponDamage),
    weaponAttribute: item.weaponAttribute ?? '',
    armorValue: decimalText(item.armorValue),
  };
}

export function buildItemEdit(draft: ItemDraft): Built<{ id: string; edit: ItemEdit }> {
  const errors: string[] = [];
  const id = draft.id.trim();
  const name = draft.name.trim();
  const toolTag = draft.toolTag.trim();
  if (!ITEM_ID.test(id)) errors.push('Id: letras minúsculas, dígitos e hífen, começando por letra (até 50).');
  if (name.length < 1 || name.length > 100) errors.push('Nome: 1 a 100 caracteres.');
  if (!(ITEM_TYPES as readonly string[]).includes(draft.type)) errors.push('Tipo inválido.');
  if (!/^\d{1,7}$/.test(draft.weightGrams.trim()) || Number(draft.weightGrams) > 1_000_000) errors.push('Peso: inteiro em gramas, de 0 a 1.000.000.');
  if (toolTag !== '' && !TOOL_TAG.test(toolTag)) errors.push('Etiqueta de ferramenta: minúsculas, dígitos e hífen (ex.: axe).');
  const toolSpeed = parseToolSpeed(draft.toolSpeed, toolTag, errors);
  const combat = parseCombat(draft, errors);
  if (errors.length > 0) return { ok: false, errors };
  const edit: ItemEdit = { name, type: draft.type, weightGrams: Number(draft.weightGrams), ...(toolTag ? { toolTag } : {}), ...(toolSpeed !== null ? { toolSpeed } : {}), ...combat };
  return { ok: true, value: { id, edit } };
}

const positiveDecimal = (text: string) => {
  const t = text.trim().replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(t) && Number(t) > 0 ? Number(t) : null;
};

/** Arma (dano e atributo juntos) ou armadura, nunca os dois; os limites de verdade são do servidor. */
function parseCombat(draft: ItemDraft, errors: string[]): Pick<ItemEdit, 'weaponDamage' | 'weaponAttribute' | 'armorValue'> {
  const damageText = draft.weaponDamage.trim();
  const weapon = damageText !== '' || draft.weaponAttribute !== '';
  const damage = positiveDecimal(damageText);
  if (weapon && (damage === null || !(draft.weaponAttribute in ATTRIBUTE_LABEL))) errors.push('Arma: dano maior que 0 e um atributo.');
  const armorText = draft.armorValue.trim();
  const armor = positiveDecimal(armorText);
  if (armorText !== '' && armor === null) errors.push('Armadura: número maior que 0.');
  if (weapon && armorText !== '') errors.push('Um item é arma ou armadura, não os dois.');
  return { ...(weapon && damage !== null ? { weaponDamage: damage, weaponAttribute: draft.weaponAttribute } : {}), ...(armor !== null ? { armorValue: armor } : {}) };
}

/** Vazio = não definida; senão decimal (vírgula ou ponto) entre 0,5 e 3, e só com etiqueta (o servidor confere de novo). */
function parseToolSpeed(text: string, toolTag: string, errors: string[]): number | null {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : Number.NaN;
  if (!(n >= 0.5 && n <= 3) || toolTag === '') errors.push('Velocidade da ferramenta: entre 0,5 e 3, e só com etiqueta.');
  return n;
}

const ACTIONS: Readonly<Record<string, string>> = {
  TILE_UPSERT: 'hexágono gravado',
  TILE_DELETE: 'hexágono apagado',
  ITEM_UPSERT: 'item gravado',
  RECIPE_UPSERT: 'receita gravada',
  CREATURE_UPSERT: 'criatura gravada',
  CRAFT_MASTERWORK: 'Obra-Prima criada',
};

/** Uma linha legível por registro de auditoria. */
export function describeAudit(entry: AuditRecord): string {
  const when = new Date(entry.occurredAt).toLocaleString('pt-BR');
  return `#${entry.id} · ${when} · ${ACTIONS[entry.action] ?? entry.action} · ${entry.target}`;
}
