/**
 * Domínio puro do Sistema de Magias (spec 046; DEC-110).
 * Hierarquia: Fragmentos de Grimório (drop de criaturas mágicas) → Grimórios por Bioma → Tomos de Área → Magias Supremas.
 * Lei do Preço Vital: toda magia drena Vida (HP) e/ou Atributos (temporário ou permanente), amenizável por skill e contramedidas.
 */
import type { Rng } from './random';

export type MagicTier = 'GRIMOIRE' | 'TOME' | 'SUPREME';
export type DrainStat = 'strength' | 'dexterity' | 'intelligence' | 'constitution';

export interface StatDrainSpec {
  readonly stat: DrainStat;
  readonly amount: number;
  /** Duração em ms; null = dreno PERMANENTE (magia suprema sem proteção). */
  readonly durationMs: number | null;
}

export interface SpellDefinition {
  readonly id: string;
  readonly name: string;
  readonly tier: MagicTier;
  readonly description: string;
  readonly healthCost: number;
  readonly statDrain?: StatDrainSpec;
  readonly basePower: number;
  readonly gainChance: number;
  readonly gainAmount: number;
}

export interface GrimoireDefinition {
  readonly id: string;
  readonly name: string;
  readonly biomes: readonly string[];
  readonly fragmentItemId: string;
  readonly fragmentsRequired: number;
  readonly spellIds: readonly string[];
}

export interface TomeDefinition {
  readonly id: string;
  readonly name: string;
  readonly requiredGrimoires: readonly string[];
  readonly spellIds: readonly string[];
}

export interface MitigationDefinition {
  readonly itemId: string;
  readonly name: string;
  /** Fração do dreno de HP removida (0.5 = −50%, 1 = anula 100%). */
  readonly healthReduction: number;
  /** Anula o dreno de atributos (temporário ou permanente). */
  readonly blocksStatDrain: boolean;
}

export const SPELL_SKILL_PREFIX = 'spell:';
export const spellSkillId = (spellId: string): string => `${SPELL_SKILL_PREFIX}${spellId}`;

/**
 * Fragmento de grimório que a magia consome ao ser conjurada (DEC-115, opção D).
 * Magia de grimório consome o fragmento daquele bioma; magia de tomo consome o fragmento
 * do primeiro grimório que o compõe; as supremas consomem o fragmento das profundezas.
 */
export function spellFragmentId(spellId: string): string | null {
  for (const g of GRIMOIRES) if (g.spellIds.includes(spellId)) return g.fragmentItemId;
  for (const t of TOMES) {
    if (!t.spellIds.includes(spellId)) continue;
    const first = grimoireById(t.requiredGrimoires[0] ?? '');
    return first ? first.fragmentItemId : null;
  }
  if (SUPREME_SPELL_IDS.includes(spellId)) return 'grimoire-frag-depths';
  return null;
}

export const GRIMOIRES: readonly GrimoireDefinition[] = [
  { id: 'grimoire-forest', name: 'Grimório das Matas', biomes: ['FOREST', 'BAMBOO_FOREST', 'REDWOOD_FOREST', 'JUNGLE'], fragmentItemId: 'grimoire-frag-forest', fragmentsRequired: 3, spellIds: ['thorn-bind', 'sap-mend'] },
  { id: 'grimoire-water', name: 'Grimório das Águas e Brumas', biomes: ['SWAMP', 'MANGROVE', 'CLOUD_FOREST', 'RIVER', 'LAKE'], fragmentItemId: 'grimoire-frag-water', fragmentsRequired: 3, spellIds: ['mire-miasma', 'mist-veil'] },
  { id: 'grimoire-mountain', name: 'Grimório da Pedra e Serra', biomes: ['MOUNTAIN', 'HILLS', 'KARST', 'CANYON'], fragmentItemId: 'grimoire-frag-mountain', fragmentsRequired: 3, spellIds: ['granite-skin', 'tremor-pulse'] },
  { id: 'grimoire-fire', name: 'Grimório das Areias e Fogo', biomes: ['DESERT', 'MESA', 'VOLCANIC', 'BASALT_PLAINS', 'SHRUBLAND', 'BADLANDS'], fragmentItemId: 'grimoire-frag-fire', fragmentsRequired: 3, spellIds: ['blood-ember', 'scorch-mirage'] },
  { id: 'grimoire-frost', name: 'Grimório do Gelo e Vento', biomes: ['TUNDRA', 'GLACIER', 'TAIGA', 'ALPINE_MEADOW', 'MOORLAND'], fragmentItemId: 'grimoire-frag-frost', fragmentsRequired: 3, spellIds: ['frost-shroud', 'gale-lance'] },
  { id: 'grimoire-depths', name: 'Grimório das Profundezas', biomes: ['CAVE_STONE', 'CAVE_ICE', 'CAVE_CRYSTAL', 'CAVE_FUNGUS', 'DUNGEON'], fragmentItemId: 'grimoire-frag-depths', fragmentsRequired: 3, spellIds: ['abyssal-echo', 'silk-hex'] },
];

export const TOMES: readonly TomeDefinition[] = [
  { id: 'tome-wilds', name: 'Tomo da Vida e Terra', requiredGrimoires: ['grimoire-forest', 'grimoire-mountain'], spellIds: ['living-fortress'] },
  { id: 'tome-elements', name: 'Tomo das Chamas e Brumas', requiredGrimoires: ['grimoire-water', 'grimoire-fire'], spellIds: ['boil-blood'] },
  { id: 'tome-twilight', name: 'Tomo do Gelo e Abismo', requiredGrimoires: ['grimoire-frost', 'grimoire-depths'], spellIds: ['void-shatter'] },
];

export const SUPREME_SPELL_IDS: readonly string[] = ['crimson-eclipse', 'world-heart'];

export const SPELLS: readonly SpellDefinition[] = [
  { id: 'thorn-bind', name: 'Raízes Enredantes', tier: 'GRIMOIRE', description: 'Raízes espinhosas irrompem do solo prendendo o alvo.', healthCost: 10, basePower: 22, gainChance: 0.75, gainAmount: 2 },
  { id: 'sap-mend', name: 'Seiva de Sangue', tier: 'GRIMOIRE', description: 'Converte vigor próprio em regeneração concentrada.', healthCost: 8, basePower: 18, gainChance: 0.75, gainAmount: 2 },
  { id: 'mire-miasma', name: 'Miasma Corrosivo', tier: 'GRIMOIRE', description: 'Névoa ácida dos pântanos que corrói armaduras.', healthCost: 12, basePower: 26, gainChance: 0.75, gainAmount: 2 },
  { id: 'mist-veil', name: 'Véu de Bruma', tier: 'GRIMOIRE', description: 'Manto de névoa úmida que dificulta ataques inimigos.', healthCost: 9, basePower: 20, gainChance: 0.75, gainAmount: 2 },
  { id: 'granite-skin', name: 'Pele de Granito', tier: 'GRIMOIRE', description: 'Endurece a carne como rocha da serra.', healthCost: 11, basePower: 24, gainChance: 0.75, gainAmount: 2 },
  { id: 'tremor-pulse', name: 'Pulso Sísmico', tier: 'GRIMOIRE', description: 'Onda de choque subterrânea que abala inimigos próximos.', healthCost: 14, basePower: 30, gainChance: 0.75, gainAmount: 2 },
  { id: 'blood-ember', name: 'Brasa Sanguínea', tier: 'GRIMOIRE', description: 'Chama alimentada pelo próprio sangue do conjurador.', healthCost: 15, basePower: 34, gainChance: 0.75, gainAmount: 2 },
  { id: 'scorch-mirage', name: 'Miragem Escaldante', tier: 'GRIMOIRE', description: 'Calor seco que distorce a visão e queima o alvo.', healthCost: 12, basePower: 27, gainChance: 0.75, gainAmount: 2 },
  { id: 'frost-shroud', name: 'Mortalha de Gelo', tier: 'GRIMOIRE', description: 'Geada cortante que retarda movimentos hostis.', healthCost: 13, basePower: 28, gainChance: 0.75, gainAmount: 2 },
  { id: 'gale-lance', name: 'Lança Boreal', tier: 'GRIMOIRE', description: 'Estaca de vento congelante perfurante.', healthCost: 14, basePower: 31, gainChance: 0.75, gainAmount: 2 },
  { id: 'abyssal-echo', name: 'Eco Abissal', tier: 'GRIMOIRE', description: 'Ressonância das cavernas que revela perigos e fere a mente.', healthCost: 12, basePower: 26, gainChance: 0.75, gainAmount: 2 },
  { id: 'silk-hex', name: 'Maldição da Teia', tier: 'GRIMOIRE', description: 'Fios arcanos drenam a agilidade do oponente.', healthCost: 11, basePower: 24, gainChance: 0.75, gainAmount: 2 },
  { id: 'living-fortress', name: 'Bastião Vivo', tier: 'TOME', description: 'Arte da Era Antiga: ergue muralha de raízes e granito ao redor do conjurador.', healthCost: 22, statDrain: { stat: 'constitution', amount: 1, durationMs: 300_000 }, basePower: 52, gainChance: 0.85, gainAmount: 3 },
  { id: 'boil-blood', name: 'Fervura Carmesim', tier: 'TOME', description: 'Arte da Era Antiga: vapor escaldante e chamas líquidas devastam o campo.', healthCost: 25, statDrain: { stat: 'strength', amount: 1, durationMs: 300_000 }, basePower: 58, gainChance: 0.85, gainAmount: 3 },
  { id: 'void-shatter', name: 'Fratura Abissal', tier: 'TOME', description: 'Eco do despertar divino: gelo abissal estilhaça defesas inimigas.', healthCost: 24, statDrain: { stat: 'intelligence', amount: 1, durationMs: 300_000 }, basePower: 56, gainChance: 0.85, gainAmount: 3 },
  { id: 'crimson-eclipse', name: 'Eclipse Carmesim', tier: 'SUPREME', description: 'Magia Suprema da Era Antiga: o poder que outrora assustou os deuses consome sua essência vital.', healthCost: 45, statDrain: { stat: 'constitution', amount: 1, durationMs: null }, basePower: 120, gainChance: 1, gainAmount: 5 },
  { id: 'world-heart', name: 'Coração do Mundo', tier: 'SUPREME', description: 'Magia Suprema desperta pelo retorno divino: canaliza todos os biomas numa onda primordial.', healthCost: 35, statDrain: { stat: 'strength', amount: 2, durationMs: 600_000 }, basePower: 105, gainChance: 1, gainAmount: 5 },
];

export const MITIGATIONS: readonly MitigationDefinition[] = [
  { itemId: 'siphon-elixir', name: 'Elixir de Sifão', healthReduction: 0.5, blocksStatDrain: false },
  { itemId: 'amber-chalice', name: 'Cálice de Âmbar', healthReduction: 1.0, blocksStatDrain: false },
  { itemId: 'preservation-seal', name: 'Selo de Preservação', healthReduction: 0.25, blocksStatDrain: true },
];

export const grimoireById = (id: string) => GRIMOIRES.find((g) => g.id === id) ?? null;
export const tomeById = (id: string) => TOMES.find((t) => t.id === id) ?? null;
export const spellById = (id: string) => SPELLS.find((s) => s.id === id) ?? null;
export const mitigationById = (id: string) => MITIGATIONS.find((m) => m.itemId === id) ?? null;

export interface EffectiveSpellCost {
  readonly healthCost: number;
  readonly statDrain: StatDrainSpec | null;
  readonly consumedItemId: string | null;
}

/**
 * Calcula o preço real da conjuração:
 * - A maestria na skill da magia (0..1000) reduz o dreno de HP em até 35%.
 * - Contramedidas amenizam (−50%), anulam HP (100%) ou bloqueiam o dreno de atributo.
 */
export function effectiveSpellCost(spell: SpellDefinition, skillValue: number, mitigation: MitigationDefinition | null): EffectiveSpellCost {
  const masteryDiscount = Math.min(0.35, (Math.max(0, skillValue) / 1000) * 0.35);
  const afterMastery = Math.max(1, Math.round(spell.healthCost * (1 - masteryDiscount)));
  const healthCost = mitigation ? Math.max(0, Math.round(afterMastery * (1 - mitigation.healthReduction))) : afterMastery;
  const statDrain = spell.statDrain && !mitigation?.blocksStatDrain ? spell.statDrain : null;
  return { healthCost, statDrain, consumedItemId: mitigation ? mitigation.itemId : null };
}

export type CastRejection = 'SPELL_NOT_LEARNED' | 'INSUFFICIENT_HEALTH' | 'UNKNOWN_MITIGATION' | 'MISSING_MITIGATION';

export interface CastOutcome {
  readonly power: number;
  readonly healthDrained: number;
  readonly statDrain: StatDrainSpec | null;
  readonly skillGain: number;
}

/** Valida se o personagem pode pagar o custo vital sem morrer (precisa sobrar >= 1 HP). */
export function validateCast(input: {
  readonly learned: boolean;
  readonly health: number;
  readonly cost: EffectiveSpellCost;
  readonly hasMitigation: boolean;
}): CastRejection | null {
  if (!input.learned) return 'SPELL_NOT_LEARNED';
  if (input.cost.consumedItemId && !input.hasMitigation) return 'MISSING_MITIGATION';
  if (input.health - input.cost.healthCost < 1) return 'INSUFFICIENT_HEALTH';
  return null;
}

/** Calcula potência final e ganho de skill da magia conjurada. */
export function resolveCast(spell: SpellDefinition, skillValue: number, cost: EffectiveSpellCost, rng: Rng): CastOutcome {
  const power = Math.round(spell.basePower * (1 + Math.max(0, skillValue) * 0.001));
  const skillGain = rng.next() < spell.gainChance ? spell.gainAmount : 0;
  return { power, healthDrained: cost.healthCost, statDrain: cost.statDrain, skillGain };
}
