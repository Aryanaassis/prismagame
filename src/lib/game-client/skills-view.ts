/** Tela de Skills (Manifesto Cap. III 2.3; spec 004 FR-015). Puro. Valores em décimos, como o servidor guarda. */
import type { CharacterSkill } from './protocol';
import { skillLabel } from './view-model';

/** Limite total de pontos de skill: Manifesto Cap. II 1.2 (`skill_points_cap` 7000 = 700,0). */
export const SKILL_TOTAL_CAP = 7000;

export function skillTotal(skills: readonly CharacterSkill[]): number {
  return skills.reduce((sum, s) => sum + s.value, 0);
}

/** Só as skills que o personagem possui (valor > 0), em ordem de nome. */
export function visibleSkills(skills: readonly CharacterSkill[]): CharacterSkill[] {
  return skills.filter((s) => s.value > 0).sort((a, b) => skillLabel(a.skillId).localeCompare(skillLabel(b.skillId), 'pt-BR'));
}

/** Quanto falta para o próximo ponto inteiro (1,0 = 10 décimos), em %. */
export function nextPointPercent(value: number): number {
  return (value % 10) * 10;
}
