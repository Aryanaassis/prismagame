import { CHAT, clanChannelKey, isFlooding, localChannelKey, sanitizeChatBody } from '../../src/domain/chat';

describe('chat domain (spec 034; DEC-97)', () => {
  it('higieniza texto: remove espaços extras e controles, rejeita vazio ou > 300 caracteres', () => {
    expect(sanitizeChatBody('  Olá\n\tmundo!  ')).toBe('Olá mundo!');
    expect(sanitizeChatBody('   ')).toBeNull();
    expect(sanitizeChatBody('\u0000\u0007')).toBeNull();
    expect(sanitizeChatBody('a'.repeat(CHAT.maxLength))).toHaveLength(CHAT.maxLength);
    expect(sanitizeChatBody('a'.repeat(CHAT.maxLength + 1))).toBeNull();
  });

  it('deriva chaves de canal regional (mesma célula de Região + nível) e de clã', () => {
    expect(localChannelKey({ q: 0, r: 0 }, 0)).toBe(localChannelKey({ q: 2, r: 1 }, 0));
    expect(localChannelKey({ q: 0, r: 0 }, 0)).not.toBe(localChannelKey({ q: 0, r: 0 }, -1));
    expect(localChannelKey({ q: 0, r: 0 }, 0)).not.toBe(localChannelKey({ q: 40, r: 0 }, 0));
    expect(clanChannelKey('k1')).toBe('clan:k1');
  });

  it('detecta flood abaixo do intervalo mínimo de 2.000 ms', () => {
    expect(isFlooding(null, 10_000)).toBe(false);
    expect(isFlooding(8_500, 10_000)).toBe(true);
    expect(isFlooding(8_000, 10_000)).toBe(false);
  });
});
