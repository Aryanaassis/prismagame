import { SKILL_TOTAL_CAP, nextPointPercent, skillTotal, visibleSkills } from '../skills-view';

const skills = [
  { skillId: 'woodcutting', value: 105, isLocked: false },
  { skillId: 'mining', value: 0, isLocked: false },
  { skillId: 'foraging', value: 18, isLocked: true },
];

describe('tela de Skills (spec 004 FR-015; Manifesto Cap. III 2.3)', () => {
  it('limite total do Manifesto (Cap. II 1.2: 7000 = 700,0) e total em décimos', () => {
    expect(SKILL_TOTAL_CAP).toBe(7000);
    expect(skillTotal(skills)).toBe(123);
    expect(skillTotal([])).toBe(0);
  });

  it('só as skills que o personagem possui (valor > 0), em ordem de nome', () => {
    expect(visibleSkills(skills).map((s) => s.skillId)).toEqual(['foraging', 'woodcutting']);
  });

  it('progresso até o próximo ponto inteiro: 10,5 → 50%; 1,8 → 80%; 3,0 → 0%', () => {
    expect([105, 18, 30].map(nextPointPercent)).toEqual([50, 80, 0]);
  });
});
