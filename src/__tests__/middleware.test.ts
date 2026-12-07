/** @jest-environment node */
import { NextRequest } from 'next/server';
import { config, middleware } from '../middleware';

describe('middleware de CSP', () => {
  it('aplica CSP com nonce no pedido (para o Next) e na resposta; nonce muda a cada requisição', () => {
    const first = middleware(new NextRequest('http://localhost:9002/play'));
    const second = middleware(new NextRequest('http://localhost:9002/play'));
    const policy = first.headers.get('content-security-policy')!;
    expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(policy).toContain('connect-src \'self\' ws://localhost:8080');
    expect(first.headers.get('x-middleware-request-content-security-policy')).toBe(policy);
    expect(first.headers.get('x-middleware-request-x-nonce')).toBeTruthy();
    expect(second.headers.get('content-security-policy')).not.toBe(policy);
  });

  it('vale só para /play (o legado fica fora)', () => {
    expect(config.matcher).toEqual(['/play']);
  });
});
