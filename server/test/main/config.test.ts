import { loadConfig } from '../../src/main/config';

const BASE = { DATABASE_URL: 'postgres://u:segredo@db/prismma', REDIS_URL: 'redis://redis:6379', ALLOWED_ORIGINS: 'http://localhost:9002' };

describe('configuração (fail-fast)', () => {
  it('aplica defaults seguros', () => {
    const result = loadConfig(BASE);
    expect(result).toEqual({
      ok: true,
      config: expect.objectContaining({ host: '0.0.0.0', port: 8080, secureCookies: true, production: false, allowedOrigins: ['http://localhost:9002'], regrowIntervalMs: 10_000 }),
    });
  });

  it('acumula todos os erros e nunca ecoa segredos', () => {
    const result = loadConfig({ PORT: '70000', OUTBOX_INTERVAL_MS: 'abc', DATABASE_URL: '' });
    if (result.ok) throw new Error('deveria falhar');
    expect(result.errors).toEqual([
      'DATABASE_URL é obrigatória',
      'REDIS_URL é obrigatória',
      'ALLOWED_ORIGINS é obrigatória (lista separada por vírgulas)',
      'PORT deve ser inteiro entre 1 e 65535',
      'OUTBOX_INTERVAL_MS deve ser inteiro entre 1 e 2147483647',
    ]);
    expect(JSON.stringify(loadConfig({ ...BASE, PORT: 'x' }))).not.toContain('segredo');
  });

  it('produção exige origens https e proíbe cookies inseguros', () => {
    const result = loadConfig({ ...BASE, NODE_ENV: 'production', INSECURE_COOKIES: 'true' });
    expect(result).toEqual({ ok: false, errors: ['em produção, ALLOWED_ORIGINS só aceita https://', 'INSECURE_COOKIES é proibido em produção'] });
    expect(loadConfig({ ...BASE, NODE_ENV: 'production', ALLOWED_ORIGINS: 'https://jogo.exemplo' }).ok).toBe(true);
  });

  it('TRUST_PROXY vira lista de proxies confiáveis (vazia por padrão)', () => {
    expect(loadConfig(BASE)).toMatchObject({ ok: true, config: { trustedProxies: [] } });
    expect(loadConfig({ ...BASE, TRUST_PROXY: '10.0.0.0/8, 127.0.0.1' })).toMatchObject({ ok: true, config: { trustedProxies: ['10.0.0.0/8', '127.0.0.1'] } });
  });

  it('INSECURE_COOKIES=true só fora de produção (dev em http://localhost)', () => {
    const result = loadConfig({ ...BASE, INSECURE_COOKIES: 'true', PORT: '9000' });
    expect(result).toMatchObject({ ok: true, config: { secureCookies: false, port: 9000 } });
  });
});
