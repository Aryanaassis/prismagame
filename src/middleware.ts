/**
 * CSP com nonce só no cliente novo `/play` (Strangler Fig, DEC-16): o legado `/game` não foi auditado
 * para CSP e uma política global poderia quebrá-lo em silêncio.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { eventStreamUrl } from '@/lib/game-client/ws-url';
import { contentSecurityPolicy, newNonce } from '@/lib/security/csp';

export function middleware(request: NextRequest): NextResponse {
  const nonce = newNonce();
  const events = new URL(eventStreamUrl(request.nextUrl, process.env.NEXT_PUBLIC_GAME_WS_URL)).origin;
  const policy = contentSecurityPolicy({ nonce, connectSources: [events], development: process.env.NODE_ENV !== 'production' });
  // O Next lê o nonce do cabeçalho CSP da requisição e o aplica aos próprios scripts.
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', policy);
  return response;
}

export const config = { matcher: ['/play'] };
