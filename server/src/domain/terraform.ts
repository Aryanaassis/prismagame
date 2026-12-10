/**
 * Terraformação intencional (spec 017, DEC-34): mudar o bioma de um hexágono de propósito, passo a passo, muito devagar
 * e caro. O progresso é do hexágono, num contador do mundo (spec 015), e soma o trabalho de todos.
 */
import { type InventoryStack, pickInputs } from './craft';
import { computeActionDuration } from './gather';
import type { Axial } from './hex';
import type { Rng } from './random';
import { type CharacterSkill, findSkill, gainOrCreateSkill } from './skills';

export interface Terraform {
  readonly id: string;
  readonly name: string;
  readonly from: readonly string[];
  readonly to: string;
  /** O que cada passo gasta. */
  readonly inputs: Readonly<Record<string, number>>;
  /** Passos até o chão virar `to`. */
  readonly steps: number;
  readonly timeMs: number;
  readonly skillId: string;
  readonly gainChance: number;
  readonly gainAmount: number;
}

export type TerraformRejection = 'BUSY' | 'NOT_TERRAFORMABLE' | 'MISSING_INPUTS';

/** A transição que parte deste chão, ou null. */
export function terraformFor(list: readonly Terraform[], terrain: string): Terraform | null {
  return list.find((t) => t.from.includes(terrain)) ?? null;
}

/** O contador do mundo com o progresso do hexágono (cabe nos 40 caracteres do nome). */
export function terraformCounter(transition: Terraform, coord: Axial): string {
  return `tf:${transition.id}:${coord.q}:${coord.r}`;
}

export interface TerraformStartContext {
  readonly busyJobId: string | null;
  readonly level: number;
  readonly terrain: string | null;
  readonly inventory: readonly InventoryStack[];
  readonly skills: readonly CharacterSkill[];
  readonly list: readonly Terraform[];
}

export type TerraformValidation = { ok: true; durationMs: number; transition: Terraform; consumed: InventoryStack[] } | { ok: false; reason: TerraformRejection };

/** FR-002: livre, na superfície, num chão com transição, com os itens do passo. */
export function validateTerraformStart(ctx: TerraformStartContext): TerraformValidation {
  if (ctx.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  const transition = ctx.level === 0 && ctx.terrain !== null ? terraformFor(ctx.list, ctx.terrain) : null;
  if (!transition) return { ok: false, reason: 'NOT_TERRAFORMABLE' };
  const consumed = pickInputs(ctx.inventory, transition.inputs);
  if (!consumed) return { ok: false, reason: 'MISSING_INPUTS' };
  const skill = findSkill(ctx.skills, transition.skillId)?.value ?? 0;
  return { ok: true, durationMs: computeActionDuration(transition.timeMs, skill), transition, consumed };
}

/** FR-003: um passo a mais; no total, pronto. Um sorteio para a skill. */
export function resolveTerraformStep(
  input: { progress: number; transition: Terraform; skills: readonly CharacterSkill[] },
  rng: Rng,
): { progress: number; done: boolean; skillGain: number; skills: CharacterSkill[] } {
  const progress = input.progress + 1;
  const rolled = rng.next() < input.transition.gainChance ? input.transition.gainAmount : 0;
  const { skills, gained } = gainOrCreateSkill(input.skills, input.transition.skillId, rolled);
  return { progress, done: progress >= input.transition.steps, skillGain: gained, skills };
}

/** FR-001: referências, números e um bioma em no máximo uma transição. */
export function terraformErrors(list: readonly Terraform[], refs: { biomes: ReadonlySet<string>; items: ReadonlySet<string>; skills: ReadonlySet<string> }): string[] {
  const seen = new Set<string>();
  return list.flatMap((t) => {
    const tag = `terraformação ${t.id}`;
    const errors = [...t.from, t.to].filter((b) => !refs.biomes.has(b)).map((b) => `${tag}: bioma inexistente ${b}`);
    if (t.from.includes(t.to)) errors.push(`${tag}: from contém o próprio to`);
    for (const [item, n] of Object.entries(t.inputs)) {
      if (!refs.items.has(item)) errors.push(`${tag}: item inexistente ${item}`);
      if (!(Number.isInteger(n) && n > 0)) errors.push(`${tag}: quantidade inválida de ${item}`);
    }
    if (!refs.skills.has(t.skillId)) errors.push(`${tag}: skill inexistente ${t.skillId}`);
    const numbers = [t.steps, t.timeMs].every((n) => Number.isInteger(n) && n > 0) && t.gainChance >= 0 && t.gainChance <= 1 && Number.isInteger(t.gainAmount) && t.gainAmount >= 0;
    if (!numbers) errors.push(`${tag}: steps, timeMs, gainChance ou gainAmount inválido`);
    for (const b of t.from) {
      if (seen.has(b)) errors.push(`${tag}: bioma ${b} já está em outra transição`);
      seen.add(b);
    }
    return errors;
  });
}
