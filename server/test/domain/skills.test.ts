import {
  SKILL_TOTAL_CAP,
  skillPoints,
  totalSkillValue,
  applySkillGain,
  type CharacterSkill,
} from '../../src/domain/skills';

const skill = (skillId: string, value: number, isLocked = false): CharacterSkill => ({ skillId, value, isLocked });

describe('skills (Manifesto Cap. II 1.2–1.3)', () => {
  it('valor armazenado é inteiro ×10 (100 = 10.0 pontos)', () => {
    expect(skillPoints(100)).toBe(10);
    expect(skillPoints(1)).toBe(0.1);
  });

  it('teto total canônico é 7000 (700.0 pontos)', () => {
    expect(SKILL_TOTAL_CAP).toBe(7000);
  });

  it('soma o total de todas as skills', () => {
    expect(totalSkillValue([skill('mining', 100), skill('woodcutting', 250)])).toBe(350);
  });

  it('ganho aumenta a skill alvo e não toca as outras', () => {
    const before = [skill('mining', 100), skill('woodcutting', 100)];
    const after = applySkillGain(before, 'woodcutting', 5);
    expect(after).toEqual([skill('mining', 100), skill('woodcutting', 105)]);
    expect(before[1]?.value).toBe(100); // imutável
  });

  it('skill travada não ganha (is_locked)', () => {
    const skills = [skill('mining', 100, true)];
    expect(applySkillGain(skills, 'mining', 5)).toEqual(skills);
  });

  it('não ultrapassa o teto total: ganho é limitado ao que resta', () => {
    const skills = [skill('mining', 6998), skill('woodcutting', 0)];
    expect(applySkillGain(skills, 'woodcutting', 5)).toEqual([skill('mining', 6998), skill('woodcutting', 2)]);
    const full = [skill('mining', 7000), skill('woodcutting', 0)];
    expect(applySkillGain(full, 'woodcutting', 5)).toEqual(full);
  });

  it('skill inexistente ou ganho não positivo não muda nada', () => {
    const skills = [skill('mining', 100)];
    expect(applySkillGain(skills, 'alchemy', 5)).toEqual(skills);
    expect(applySkillGain(skills, 'mining', 0)).toEqual(skills);
    expect(applySkillGain(skills, 'mining', -3)).toEqual(skills);
  });

  it('ganho fracionário é rejeitado (valores são inteiros)', () => {
    expect(() => applySkillGain([skill('mining', 100)], 'mining', 1.5)).toThrow(RangeError);
  });
});
