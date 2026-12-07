/**
 * Skills à la Ultima Online.
 * Ref: Manifesto Cap. II 1.2 (`skill_points_cap` 7000 = 700.0) e 1.3 (`value` inteiro ×10, `is_locked`).
 */

export const SKILL_TOTAL_CAP = 7000;
const STORAGE_SCALE = 10;

export interface CharacterSkill {
  readonly skillId: string;
  readonly value: number;
  readonly isLocked: boolean;
}

/** Converte o valor armazenado (inteiro ×10) em pontos de exibição: 100 → 10.0. */
export function skillPoints(storedValue: number): number {
  return storedValue / STORAGE_SCALE;
}

export function totalSkillValue(skills: readonly CharacterSkill[]): number {
  return skills.reduce((sum, s) => sum + s.value, 0);
}

export function findSkill(skills: readonly CharacterSkill[], skillId: string): CharacterSkill | undefined {
  return skills.find((s) => s.skillId === skillId);
}

/** Trava ou destrava uma skill (`is_locked`). Devolve null se o personagem não tem a skill. */
export function setSkillLock(skills: readonly CharacterSkill[], skillId: string, isLocked: boolean): CharacterSkill[] | null {
  if (!findSkill(skills, skillId)) return null;
  return skills.map((s) => (s.skillId === skillId ? { ...s, isLocked } : s));
}

/**
 * Aplica ganho a uma skill respeitando a trava e o teto total.
 * Ao atingir o teto, o ganho é bloqueado (spec 001 Q3: queda de outras skills não definida pelo manifesto).
 */
export function applySkillGain(skills: readonly CharacterSkill[], skillId: string, gain: number): CharacterSkill[] {
  if (!Number.isInteger(gain)) throw new RangeError(`ganho de skill deve ser inteiro, recebido ${gain}`);
  const target = findSkill(skills, skillId);
  const headroom = SKILL_TOTAL_CAP - totalSkillValue(skills);
  const applied = Math.min(gain, headroom);
  if (!target || target.isLocked || applied <= 0) return [...skills];
  return skills.map((s) => (s.skillId === skillId ? { ...s, value: s.value + applied } : s));
}
