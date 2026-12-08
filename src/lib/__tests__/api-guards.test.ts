import { isSafeSpriteId, isAllowedPixellabEndpoint, isPixellabProxyEnabled, PIXELLAB_ALLOWED_ENDPOINTS } from '@/lib/api-guards';

describe('isSafeSpriteId', () => {
  it.each(['swamp-tile', 'enemy-giant-spider', 'overlay_rock', 'a', 'tile9'])('aceita id do catálogo: %s', (id) => {
    expect(isSafeSpriteId(id)).toBe(true);
  });

  it.each([
    '../../etc/passwd',
    '..\\..\\windows\\win.ini',
    'a/b',
    'a\\b',
    '.hidden',
    '-leading-dash',
    'UPPER',
    'with space',
    'null\u0000byte',
    '',
    'x'.repeat(65),
  ])('rejeita id inseguro: %j', (id) => {
    expect(isSafeSpriteId(id)).toBe(false);
  });

  it('rejeita valores que não são string', () => {
    expect(isSafeSpriteId(undefined)).toBe(false);
    expect(isSafeSpriteId(42)).toBe(false);
    expect(isSafeSpriteId({ toString: () => 'ok' })).toBe(false);
  });
});

describe('isAllowedPixellabEndpoint', () => {
  it('aceita todos os endpoints usados pelo cliente Pixellab', () => {
    for (const endpoint of PIXELLAB_ALLOWED_ENDPOINTS) {
      expect(isAllowedPixellabEndpoint(endpoint)).toBe(true);
    }
  });

  it.each(['/admin', '/balance/../users', '//evil.com/x', 'https://evil.com', '/create-tileset?x=1', '', undefined])(
    'rejeita endpoint fora da lista: %j',
    (endpoint) => {
      expect(isAllowedPixellabEndpoint(endpoint)).toBe(false);
    },
  );
});

describe('isPixellabProxyEnabled (rito RT01 S-03)', () => {
  it('desligado em produção, ligado no desenvolvimento e nos testes', () => {
    expect(isPixellabProxyEnabled('production')).toBe(false);
    expect(isPixellabProxyEnabled('development')).toBe(true);
    expect(isPixellabProxyEnabled('test')).toBe(true);
    expect(isPixellabProxyEnabled(undefined)).toBe(true);
  });
});
