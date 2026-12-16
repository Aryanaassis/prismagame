/**
 * Editor de Receitas (spec 005 FR-015), lógica pura: o formulário fala as unidades do designer (pontos de skill
 * com uma casa, segundos, porcentagem) e o corpo enviado, as do servidor (×10, ms, fração). Aqui só se barra o
 * óbvio perto do campo; referências, faixas do conteúdo e alcançabilidade (FR-016) são do servidor.
 */
import type { Built } from './editor';
import type { Catalog, CatalogRecipe, RecipeEdit } from './protocol';

export interface InputDraft {
  readonly itemId: string;
  readonly quantity: string;
}

export interface RecipeDraft {
  readonly id: string;
  readonly name: string;
  readonly skillId: string;
  readonly difficulty: string;
  readonly minSkill: string;
  readonly inputs: readonly InputDraft[];
  readonly outputItemId: string;
  readonly outputQuantity: string;
  readonly baseTimeSeconds: string;
  readonly requiredToolTag: string;
  readonly gainChancePercent: string;
  readonly gainAmount: string;
  /** Objeto exigido ao lado (spec 054), vazio = nenhum. */
  readonly station: string;
}

const RECIPE_ID = /^[a-z][a-z0-9-]{0,49}$/;
const TOOL_TAG = /^[a-z][a-z0-9-]{0,29}$/;
const STATION = /^[A-Z][A-Z0-9_]{0,29}$/;
const SKILL_MAX_POINTS = 700;
const MAX_SECONDS = 86_400;

const pt = (n: number, digits: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: digits, useGrouping: false });
const points = (stored: number) => (stored / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function recipeDraft(recipe: CatalogRecipe | null): RecipeDraft {
  if (!recipe) {
    return { id: '', name: '', skillId: 'crafting', difficulty: '0,0', minSkill: '0,0', inputs: [{ itemId: '', quantity: '1' }], outputItemId: '', outputQuantity: '1', baseTimeSeconds: '8', requiredToolTag: '', gainChancePercent: '30', gainAmount: '0,1', station: '' };
  }
  return {
    id: recipe.id,
    name: recipe.name,
    skillId: recipe.skillId,
    difficulty: points(recipe.difficulty),
    minSkill: points(recipe.minSkill),
    inputs: Object.entries(recipe.inputs).map(([itemId, quantity]) => ({ itemId, quantity: String(quantity) })),
    outputItemId: recipe.outputItemId,
    outputQuantity: String(recipe.outputQuantity),
    baseTimeSeconds: pt(recipe.baseTimeMs / 1000, 3),
    requiredToolTag: recipe.requiredToolTag ?? '',
    gainChancePercent: pt(Math.round(recipe.gainChance * 1000) / 10, 1),
    gainAmount: points(recipe.gainAmount),
    station: recipe.station ?? '',
  };
}

/** Número decimal com vírgula ou ponto e até `digits` casas; null se não for. */
function decimal(text: string, digits: number): number | null {
  const t = text.trim().replace(',', '.');
  return new RegExp(`^\\d+(\\.\\d{1,${digits}})?$`).test(t) ? Number(t) : null;
}

const positiveInt = (text: string) => (/^\d{1,7}$/.test(text.trim()) && Number(text) > 0 ? Number(text) : null);

/** Pontos de skill (uma casa) → valor armazenado ×10. */
function skillPoints(text: string, label: string, errors: string[]): number {
  const n = decimal(text, 1);
  if (n === null || n > SKILL_MAX_POINTS) errors.push(`${label}: de 0 a 700, com até uma casa decimal.`);
  return Math.round((n ?? 0) * 10);
}

function buildInputs(rows: readonly InputDraft[], errors: string[]): Record<string, number> {
  const inputs: Record<string, number> = {};
  for (const row of rows.filter((r) => r.itemId.trim() !== '')) {
    const id = row.itemId.trim();
    const quantity = positiveInt(row.quantity);
    if (quantity === null) errors.push(`Quantidade de ${id}: inteiro positivo.`);
    if (id in inputs) errors.push(`Insumo repetido: ${id}.`);
    inputs[id] = quantity ?? 0;
  }
  if (Object.keys(inputs).length === 0) errors.push('Pelo menos um insumo.');
  return inputs;
}

function buildTiming(draft: RecipeDraft, errors: string[]): Pick<RecipeEdit, 'baseTimeMs' | 'gainChance'> {
  const seconds = decimal(draft.baseTimeSeconds, 3);
  if (seconds === null || seconds < 0.1 || seconds > MAX_SECONDS) errors.push('Tempo: de 0,1 a 86.400 segundos.');
  const percent = decimal(draft.gainChancePercent, 1);
  if (percent === null || percent > 100) errors.push('Chance de ganho: de 0 a 100%.');
  return { baseTimeMs: Math.round((seconds ?? 0) * 1000), gainChance: (percent ?? 0) / 100 };
}

export function buildRecipeEdit(draft: RecipeDraft): Built<{ id: string; edit: RecipeEdit }> {
  const errors: string[] = [];
  const id = draft.id.trim();
  const name = draft.name.trim();
  const tool = draft.requiredToolTag.trim();
  if (!RECIPE_ID.test(id)) errors.push('Id: letras minúsculas, dígitos e hífen, começando por letra (até 50).');
  if (name.length < 1 || name.length > 100) errors.push('Nome: 1 a 100 caracteres.');
  if (!draft.skillId.trim()) errors.push('Escolha a skill.');
  const difficulty = skillPoints(draft.difficulty, 'Dificuldade', errors);
  const minSkill = skillPoints(draft.minSkill, 'Skill mínima', errors);
  const inputs = buildInputs(draft.inputs, errors);
  if (!draft.outputItemId.trim()) errors.push('Escolha o produto.');
  const outputQuantity = positiveInt(draft.outputQuantity);
  if (outputQuantity === null) errors.push('Quantidade produzida: inteiro positivo.');
  if (tool !== '' && !TOOL_TAG.test(tool)) errors.push('Ferramenta: minúsculas, dígitos e hífen (ex.: hammer).');
  const station = draft.station.trim();
  if (station !== '' && !STATION.test(station)) errors.push('Estação: id de objeto em maiúsculas (ex.: FORGE).');
  const timing = buildTiming(draft, errors);
  const gainAmount = skillPoints(draft.gainAmount, 'Ganho de skill', errors);
  if (errors.length > 0) return { ok: false, errors };
  const edit: RecipeEdit = {
    name,
    skillId: draft.skillId.trim(),
    difficulty,
    minSkill,
    inputs,
    outputItemId: draft.outputItemId.trim(),
    outputQuantity: outputQuantity as number,
    baseTimeMs: timing.baseTimeMs,
    requiredToolTag: tool === '' ? null : tool,
    gainChance: timing.gainChance,
    gainAmount,
    ...(station !== '' ? { station } : {}),
  };
  return { ok: true, value: { id, edit } };
}

/** "2 Madeira + 3 Pedra → 1 Machado de Pedra"; id fora do catálogo aparece cru. */
export function describeRecipe(recipe: Pick<CatalogRecipe, 'inputs' | 'outputItemId' | 'outputQuantity'>, catalog: Catalog): string {
  const name = (id: string) => catalog.items.find((i) => i.id === id)?.name ?? id;
  const inputs = Object.entries(recipe.inputs).map(([id, qty]) => `${qty} ${name(id)}`);
  return `${inputs.join(' + ')} → ${recipe.outputQuantity} ${name(recipe.outputItemId)}`;
}
