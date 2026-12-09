/**
 * Editor de Criaturas (spec 006 FR-014), lógica pura: o formulário fala as unidades do designer (pontos de skill com
 * uma casa, segundos, porcentagem) e o corpo enviado, as do servidor (×10, ms, fração). Aqui só se barra o óbvio perto
 * do campo; referências, biomas de terra e alcançabilidade (FR-010) são do servidor.
 */
import type { Built } from './editor';
import type { Catalog, CatalogCreature, CreatureEdit, LootEntry } from './protocol';

export interface LootDraft {
  readonly itemId: string;
  readonly chancePercent: string;
  readonly quantity: string;
}

export interface CreatureDraft {
  readonly id: string;
  readonly name: string;
  readonly biomes: readonly string[];
  readonly skill: string;
  readonly health: string;
  readonly damage: string;
  readonly attribute: string;
  readonly armor: string;
  readonly huntTimeSeconds: string;
  readonly loot: readonly LootDraft[];
  readonly gainChancePercent: string;
  readonly gainAmount: string;
}

const CREATURE_ID = /^[a-z][a-z0-9-]{0,49}$/;
const SKILL_MAX_POINTS = 700;
const MAX_SECONDS = 86_400;
const EMPTY_LOOT: LootDraft = { itemId: '', chancePercent: '100', quantity: '1' };

const pt = (n: number, digits: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: digits, useGrouping: false });
const points = (stored: number) => (stored / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const percent = (fraction: number) => pt(Math.round(fraction * 1000) / 10, 1);

export function creatureDraft(c: CatalogCreature | null): CreatureDraft {
  if (!c) {
    return { id: '', name: '', biomes: [], skill: '0,0', health: '10', damage: '1', attribute: '10', armor: '0', huntTimeSeconds: '10', loot: [EMPTY_LOOT], gainChancePercent: '50', gainAmount: '0,1' };
  }
  return {
    id: c.id,
    name: c.name,
    biomes: [...c.biomes],
    skill: points(c.skill),
    health: String(c.health),
    damage: pt(c.damage, 2),
    attribute: pt(c.attribute, 2),
    armor: pt(c.armor, 2),
    huntTimeSeconds: pt(c.huntTimeMs / 1000, 3),
    loot: c.loot.map((l) => ({ itemId: l.itemId, chancePercent: percent(l.chance), quantity: String(l.quantity) })),
    gainChancePercent: percent(c.gainChance),
    gainAmount: points(c.gainAmount),
  };
}

/** Número decimal com vírgula ou ponto e até `digits` casas; null se não for. */
function decimal(text: string, digits: number): number | null {
  const t = text.trim().replace(',', '.');
  return new RegExp(`^\\d+(\\.\\d{1,${digits}})?$`).test(t) ? Number(t) : null;
}

const positiveInt = (text: string) => (/^\d{1,7}$/.test(text.trim()) && Number(text) > 0 ? Number(text) : null);

function skillPoints(text: string, label: string, errors: string[]): number {
  const n = decimal(text, 1);
  if (n === null || n > SKILL_MAX_POINTS) errors.push(`${label}: de 0 a 700, com até uma casa decimal.`);
  return Math.round((n ?? 0) * 10);
}

function buildLoot(rows: readonly LootDraft[], errors: string[]): LootEntry[] {
  const seen = new Set<string>();
  return rows
    .filter((r) => r.itemId.trim() !== '')
    .map((row) => {
      const itemId = row.itemId.trim();
      const chance = decimal(row.chancePercent, 1);
      if (chance === null || chance < 0.1 || chance > 100) errors.push(`Chance de ${itemId}: de 0,1 a 100%.`);
      const quantity = positiveInt(row.quantity);
      if (quantity === null) errors.push(`Quantidade de ${itemId}: inteiro positivo.`);
      if (seen.has(itemId)) errors.push(`Loot repetido: ${itemId}.`);
      seen.add(itemId);
      return { itemId, chance: (chance ?? 0) / 100, quantity: quantity ?? 0 };
    });
}

/** Vida, dano, atributo e armadura: os números da luta (Cap. IV 1.1). */
function buildFight(draft: CreatureDraft, errors: string[]): Pick<CreatureEdit, 'health' | 'damage' | 'attribute' | 'armor'> {
  const health = positiveInt(draft.health);
  if (health === null) errors.push('Vida: inteiro positivo.');
  const damage = decimal(draft.damage, 2);
  if (damage === null || damage <= 0) errors.push('Dano: número maior que 0.');
  const attribute = decimal(draft.attribute, 2);
  if (attribute === null) errors.push('Atributo: número de 0 em diante.');
  const armor = decimal(draft.armor, 2);
  if (armor === null) errors.push('Armadura: número de 0 em diante.');
  return { health: health ?? 0, damage: damage ?? 0, attribute: attribute ?? 0, armor: armor ?? 0 };
}

export function buildCreatureEdit(draft: CreatureDraft): Built<{ id: string; edit: CreatureEdit }> {
  const errors: string[] = [];
  const id = draft.id.trim();
  const name = draft.name.trim();
  if (!CREATURE_ID.test(id)) errors.push('Id: letras minúsculas, dígitos e hífen, começando por letra (até 50).');
  if (name.length < 1 || name.length > 100) errors.push('Nome: 1 a 100 caracteres.');
  if (draft.biomes.length === 0) errors.push('Escolha pelo menos um bioma.');
  const skill = skillPoints(draft.skill, 'Skill', errors);
  const fight = buildFight(draft, errors);
  const seconds = decimal(draft.huntTimeSeconds, 3);
  if (seconds === null || seconds < 0.1 || seconds > MAX_SECONDS) errors.push('Tempo: de 0,1 a 86.400 segundos.');
  const loot = buildLoot(draft.loot, errors);
  const gain = decimal(draft.gainChancePercent, 1);
  if (gain === null || gain > 100) errors.push('Chance de ganho: de 0 a 100%.');
  const gainAmount = skillPoints(draft.gainAmount, 'Ganho de skill', errors);
  if (errors.length > 0) return { ok: false, errors };
  const edit: CreatureEdit = { name, biomes: [...draft.biomes], skill, ...fight, huntTimeMs: Math.round((seconds ?? 0) * 1000), loot, gainChance: (gain ?? 0) / 100, gainAmount };
  return { ok: true, value: { id, edit } };
}

/** "Floresta · vida 40 · dano 6 · 1 Couro de Javali (100%)"; id fora do catálogo aparece cru. */
export function describeCreature(c: Pick<CatalogCreature, 'biomes' | 'health' | 'damage' | 'loot'>, catalog: Catalog): string {
  const biome = (id: string) => catalog.biomes.find((b) => b.id === id)?.name ?? id;
  const item = (id: string) => catalog.items.find((i) => i.id === id)?.name ?? id;
  const loot = c.loot.length === 0 ? 'sem loot' : c.loot.map((l) => `${l.quantity} ${item(l.itemId)} (${percent(l.chance)}%)`).join(', ');
  return `${c.biomes.map(biome).join(', ')} · vida ${c.health} · dano ${pt(c.damage, 2)} · ${loot}`;
}
