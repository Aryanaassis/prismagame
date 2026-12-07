/** @jest-environment node */
import { contentSecurityPolicy, newNonce } from '../csp';

const directives = (policy: string) => Object.fromEntries(policy.split('; ').map((d) => [d.split(' ')[0], d.split(' ').slice(1)]));

describe('contentSecurityPolicy', () => {
  it('produção: scripts só com nonce + strict-dynamic, sem eval nem inline; bloqueios estruturais', () => {
    const d = directives(contentSecurityPolicy({ nonce: 'abc', connectSources: ['wss://jogo.test:8080'], development: false }));
    expect(d['script-src']).toEqual(["'self'", "'nonce-abc'", "'strict-dynamic'"]);
    expect(d['script-src']).not.toContain("'unsafe-inline'");
    expect(d['connect-src']).toEqual(["'self'", 'wss://jogo.test:8080']);
    expect(d['object-src']).toEqual(["'none'"]);
    expect(d['frame-ancestors']).toEqual(["'none'"]);
    expect(d['base-uri']).toEqual(["'self'"]);
    expect(d).not.toHaveProperty('upgrade-insecure-requests');
  });

  it('desenvolvimento: libera eval (HMR); produção não', () => {
    expect(directives(contentSecurityPolicy({ nonce: 'n', connectSources: [], development: true }))['script-src']).toContain("'unsafe-eval'");
    expect(directives(contentSecurityPolicy({ nonce: 'n', connectSources: [], development: false }))['script-src']).not.toContain("'unsafe-eval'");
  });

  it('nonce é novo a cada chamada e tem ao menos 128 bits', () => {
    const a = newNonce();
    expect(a).not.toBe(newNonce());
    expect(atob(a)).toMatch(/^[0-9a-f-]{36}$/);
  });
});
