import {
  normalizeEmail,
  validateEmail,
  validatePassword,
  validateCharacterName,
  characterNameKey,
  normalizeCharacterName,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from '../../src/domain/identity';
import { setSkillLock } from '../../src/domain/skills';

describe('e-mail', () => {
  it('normaliza com trim e minúsculas', () => {
    expect(normalizeEmail('  Alice@Example.COM ')).toBe('alice@example.com');
  });
  it.each(['a@b.co', 'nome.sobrenome+tag@dominio.com.br'])('aceita %s', (email) => {
    expect(validateEmail(email)).toBe(true);
  });
  it.each(['', 'sem-arroba', 'a@', '@b.com', 'a b@c.com', `${'x'.repeat(250)}@b.com`])('rejeita %j', (email) => {
    expect(validateEmail(email)).toBe(false);
  });
});

describe('senha (OWASP ASVS 2.1: comprimento, sem regras de composição)', () => {
  it('limites são 12 e 128 caracteres', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(12);
    expect(PASSWORD_MAX_LENGTH).toBe(128);
  });
  it('aceita frase longa sem exigir símbolos', () => {
    expect(validatePassword('cavalo correto bateria grampo')).toEqual({ ok: true });
  });
  it('rejeita curta, longa demais ou só espaços', () => {
    expect(validatePassword('curta')).toEqual({ ok: false, reason: 'PASSWORD_TOO_SHORT' });
    expect(validatePassword('x'.repeat(129))).toEqual({ ok: false, reason: 'PASSWORD_TOO_LONG' });
    expect(validatePassword(' '.repeat(20))).toEqual({ ok: false, reason: 'PASSWORD_TOO_SHORT' });
  });
  it('conta caracteres Unicode, não bytes', () => {
    expect(validatePassword('ação'.repeat(3))).toEqual({ ok: true });
  });
});

describe('nome de personagem (Cap. II 1.2: VARCHAR(50) único)', () => {
  it.each(['Aethelred', 'Ana Lúcia', "D'Artagnan", 'Jean-Luc'])('aceita %s', (name) => {
    expect(validateCharacterName(name)).toBe(true);
  });
  it.each(['ab', 'x'.repeat(51), '1nicia com número', 'tem<script>', '  espaços  ', 'duplo  espaço'])('rejeita %j', (name) => {
    expect(validateCharacterName(name)).toBe(false);
  });

  describe('rito RT03 S-12: homóglifos, caixa e normalização', () => {
    it.each(['Владимир', 'Ἀλέξανδρος', 'さくら姫', '김민준'])('aceita nome num alfabeto só: %s', (name) => {
      expect(validateCharacterName(normalizeCharacterName(name))).toBe(true);
    });
    it.each(['Nome Disputad\u043e', 'P\u0430ulo', 'Ana Ωmega'])('rejeita mistura de alfabetos: %j', (name) => {
      expect(validateCharacterName(normalizeCharacterName(name))).toBe(false);
    });
    it('NFD vira NFC antes de validar: "José" decomposto é aceito e igual ao composto', () => {
      const nfd = 'Jose\u0301';
      expect(validateCharacterName(nfd)).toBe(false);
      expect(normalizeCharacterName(nfd)).toBe('José');
      expect(validateCharacterName(normalizeCharacterName(nfd))).toBe(true);
    });
    it('a chave de unicidade ignora caixa e largura', () => {
      expect(characterNameKey('Nome Disputado')).toBe(characterNameKey('NOME DISPUTADO'));
      expect(characterNameKey('nome')).toBe(characterNameKey('\uff4e\uff4f\uff4d\uff45'));
      expect(characterNameKey('Strauß')).toBe(characterNameKey('STRAUSS'));
      expect(characterNameKey('Ana')).not.toBe(characterNameKey('Ama'));
    });
  });
});

describe('trava de skill (Cap. II 1.3: is_locked)', () => {
  const skills = [
    { skillId: 'mining', value: 100, isLocked: false },
    { skillId: 'woodcutting', value: 50, isLocked: false },
  ];
  it('trava e destrava a skill indicada sem tocar as outras', () => {
    const locked = setSkillLock(skills, 'mining', true);
    expect(locked).toEqual([{ skillId: 'mining', value: 100, isLocked: true }, skills[1]]);
    expect(setSkillLock(locked ?? [], 'mining', false)).toEqual(skills);
  });
  it('skill inexistente devolve null', () => {
    expect(setSkillLock(skills, 'alchemy', true)).toBeNull();
  });
});
