import {
  normalizeEmail,
  validateEmail,
  validatePassword,
  validateCharacterName,
  characterNameKey,
  characterNameSkeleton,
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

  describe('rito RT04 S-14 a S-17', () => {
    const ok = (name: string) => validateCharacterName(normalizeCharacterName(name));

    it('S-14: dobra de caixa completa (ẞ, ß, SS; İ e I)', () => {
      expect(characterNameKey('GROẞMANN')).toBe(characterNameKey('Großmann'));
      expect(characterNameKey('Grossmann')).toBe(characterNameKey('Großmann'));
      expect(characterNameKey('İsa')).toBe(characterNameKey('Isa'));
    });

    it.each(['\u115F\u115F\u115F', '\u1160abc', '김\u3164철수', '\uFFA0\uFFA0\uFFA0'])('S-15: recusa letras invisíveis (%j)', (name) => {
      expect(ok(name)).toBe(false);
    });

    it.each(['Nome Disputad\u1D0F', 'B\u0251n\u0251n\u0251', 'Ga\u0261o', 'L\u026Ano', 'Kaz\u02BEa'])('S-16: recusa latim fonético e letras modificadoras (%j)', (name) => {
      expect(ok(name)).toBe(false);
    });

    it('S-16 / RT05 S-21: modificadora com forma de compatibilidade é gravada como a letra comum ("ʰ" → "h")', () => {
      expect(normalizeCharacterName('Joaʰo')).toBe('Joaho');
      expect(characterNameKey(normalizeCharacterName('Joaʰo'))).toBe(characterNameKey('Joaho'));
    });

    it('S-16: nomes de alfabeto inteiro confundível têm o mesmo esqueleto do latino', () => {
      expect(characterNameSkeleton('\u0421\u043e\u0441\u043e \u0420\u0430\u0440\u0430')).toBe(characterNameSkeleton('Coco Papa'));
      expect(characterNameSkeleton('\u0391\u0392\u0395 \u039a\u0391\u03a4\u039f')).toBe(characterNameSkeleton('ABE KATO'));
      // Só o que se confunde: "Вов" (в minúsculo não parece b) não imita "Bob".
      expect(characterNameSkeleton('\u0412\u043e\u0432')).not.toBe(characterNameSkeleton('Bob'));
      // A caixa segue irrelevante dentro do próprio alfabeto.
      expect(characterNameKey('\u0412\u041e\u0412')).toBe(characterNameKey('\u0432\u043e\u0432'));
    });

    it.each(['ルーク', 'さくら姫', 'いすゞ'])('S-17: aceita nomes japoneses com marcas de kana (%s)', (name) => {
      expect(ok(name)).toBe(true);
    });

    it.each(['佐々木小次郎', '野々村', 'Həsən Məmmədov', 'Kwabɛna Ɔwusu', 'Ɗanɓaba', 'ﾔﾏﾀﾞ', 'ｎｏｍｅ'])(
      'RT05 S-21: aceita nomes reais que a correção da 4ª rodada barrava (%s)',
      (name) => {
        expect(ok(name)).toBe(true);
      },
    );

    it('RT05 S-21: meia largura e largura total são gravadas na forma comum', () => {
      expect(normalizeCharacterName('ﾔﾏﾀﾞ')).toBe('ヤマダ');
      expect(normalizeCharacterName('ｎｏｍｅ')).toBe('nome');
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
