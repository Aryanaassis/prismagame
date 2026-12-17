import { MAIL, cleanBody, cleanSubject, mailTooSoon } from '../../src/domain/mail';

describe('correio: regras puras (spec 076)', () => {
  it('assunto numa linha só; corpo guarda as linhas e tira os controles', () => {
    expect(cleanSubject('  Olá\n  amiga\t ')).toBe('Olá amiga');
    expect(cleanBody('Oi,\r\n\r\n\r\n\r\nvenha\u0007 ao porto.  ')).toBe('Oi,\n\nvenha ao porto.');
    expect(cleanSubject('   ')).toBeNull();
    expect(cleanSubject('x'.repeat(MAIL.subjectMax + 1))).toBeNull();
    expect(cleanBody('x'.repeat(MAIL.bodyMax))).toHaveLength(MAIL.bodyMax);
    expect(cleanBody('x'.repeat(MAIL.bodyMax + 1))).toBeNull();
  });

  it('uma carta a cada 10 s por remetente', () => {
    expect(mailTooSoon(null, 0)).toBe(false);
    expect(mailTooSoon(1000, 1000 + MAIL.cooldownMs - 1)).toBe(true);
    expect(mailTooSoon(1000, 1000 + MAIL.cooldownMs)).toBe(false);
  });
});
