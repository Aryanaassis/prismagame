/**
 * Prospecção (spec 015, DEC-31): examinar uma Rocha da caverna atrás de um veio novo. A chance cai a cada veio achado
 * no mundo, até zero: o contador é do mundo, não do personagem.
 */
import { computeActionDuration } from './gather';
import { type ToolInstance, bestToolQuality } from './quality';
import type { Rng } from './random';
import { type CharacterSkill, findSkill, gainOrCreateSkill } from './skills';

export interface ProspectRules {
  /** O objeto que se examina (Rocha) e o que ele vira quando se acha o veio. */
  readonly object: string;
  readonly into: string;
  readonly baseChance: number;
  /** Quantos veios novos o mundo pode dar. */
  readonly budget: number;
  readonly timeMs: number;
  readonly requiredToolTag: string | null;
  readonly skillId: string;
  readonly gainChance: number;
  readonly gainAmount: number;
}

/** Alcance: a Rocha do lado (a caverna se abre pela coleta, spec 010). */
export const PROSPECT_REACH = 1;

/** Nome do contador do mundo com os veios achados. */
export const VEINS_FOUND = 'veins-found';

/** FR-002: linear no contador, nunca abaixo de zero. */
export function prospectChance(rules: ProspectRules, found: number): number {
  return Math.max(0, rules.baseChance * (1 - found / rules.budget));
}

export type ProspectRejection = 'BUSY' | 'NOT_PROSPECTABLE' | 'NOT_AT_LOCATION' | 'MISSING_TOOL' | 'NOTHING_LEFT';

export interface ProspectStartContext {
  readonly busyJobId: string | null;
  /** Nível do personagem: só na caverna (−1). */
  readonly level: number;
  /** Objeto do hexágono-alvo, no nível do personagem; null se não há objeto ou hexágono. */
  readonly targetObject: string | null;
  readonly distance: number;
  readonly tools: readonly ToolInstance[];
  readonly skills: readonly CharacterSkill[];
  readonly found: number;
  readonly rules: ProspectRules;
}

/** FR-003: estado, lugar, alcance, ferramenta e se ainda há o que achar; a duração segue o IMM-004. */
export function validateProspectStart(ctx: ProspectStartContext): { ok: true; durationMs: number } | { ok: false; reason: ProspectRejection } {
  const { rules } = ctx;
  if (ctx.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (ctx.level !== -1 || ctx.targetObject !== rules.object) return { ok: false, reason: 'NOT_PROSPECTABLE' };
  if (ctx.distance > PROSPECT_REACH) return { ok: false, reason: 'NOT_AT_LOCATION' };
  if (rules.requiredToolTag !== null && bestToolQuality(ctx.tools, rules.requiredToolTag) === null) return { ok: false, reason: 'MISSING_TOOL' };
  if (prospectChance(rules, ctx.found) <= 0) return { ok: false, reason: 'NOTHING_LEFT' };
  const skill = findSkill(ctx.skills, rules.skillId)?.value ?? 0;
  return { ok: true, durationMs: computeActionDuration(rules.timeMs, skill) };
}

/** FR-004: um sorteio contra a chance de agora e outro para a skill. */
export function resolveProspect(input: { skills: readonly CharacterSkill[]; found: number; rules: ProspectRules }, rng: Rng): { found: boolean; skillGain: number; skills: CharacterSkill[] } {
  const found = rng.next() < prospectChance(input.rules, input.found);
  const rolled = rng.next() < input.rules.gainChance ? input.rules.gainAmount : 0;
  const { skills, gained } = gainOrCreateSkill(input.skills, input.rules.skillId, rolled);
  return { found, skillGain: gained, skills };
}

/** Referências e parâmetros (FR-001). */
export function prospectErrors(rules: ProspectRules, refs: { objects: ReadonlySet<string>; skills: ReadonlySet<string>; toolTags: ReadonlySet<string> }): string[] {
  const errors: string[] = [];
  if (!refs.objects.has(rules.object)) errors.push(`prospecção: objeto inexistente ${rules.object}`);
  if (!refs.objects.has(rules.into)) errors.push(`prospecção: objeto inexistente ${rules.into}`);
  if (!refs.skills.has(rules.skillId)) errors.push(`prospecção: skill inexistente ${rules.skillId}`);
  if (rules.requiredToolTag !== null && !refs.toolTags.has(rules.requiredToolTag)) errors.push(`prospecção: nenhuma ferramenta com etiqueta ${rules.requiredToolTag}`);
  if (!(rules.baseChance > 0 && rules.baseChance <= 1)) errors.push('prospecção: baseChance fora de (0,1]');
  if (!(Number.isInteger(rules.budget) && rules.budget > 0)) errors.push('prospecção: budget inválido');
  if (!(Number.isInteger(rules.timeMs) && rules.timeMs > 0)) errors.push('prospecção: timeMs inválido');
  if (!(rules.gainChance >= 0 && rules.gainChance <= 1)) errors.push('prospecção: gainChance fora de [0,1]');
  if (!(Number.isInteger(rules.gainAmount) && rules.gainAmount >= 0)) errors.push('prospecção: gainAmount inválido');
  return errors;
}
