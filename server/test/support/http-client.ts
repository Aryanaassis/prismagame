/**
 * Cliente HTTP de teste: servidor Fastify real numa porta efêmera de loopback + fetch nativo.
 * (O `inject` do Fastify depende do pacote `cookie`, publicado só como ESM e incompatível com o Jest CJS.)
 */
import type { FastifyInstance } from 'fastify';

export interface ParsedCookie {
  name: string;
  value: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite?: string;
  path?: string;
}

export interface TestResponse {
  statusCode: number;
  headers: Record<string, string>;
  cookies: ParsedCookie[];
  body: string;
  json(): any; // eslint-disable-line @typescript-eslint/no-explicit-any -- corpo arbitrário em asserções
}

export interface TestRequest {
  method: string;
  url: string;
  payload?: unknown;
  headers?: Record<string, string>;
}

const started = new WeakMap<FastifyInstance, Promise<string>>();

function baseUrl(app: FastifyInstance): Promise<string> {
  let url = started.get(app);
  if (!url) {
    url = app.listen({ port: 0, host: '127.0.0.1' });
    started.set(app, url);
  }
  return url;
}

export function parseSetCookie(header: string): ParsedCookie {
  const [pair = '', ...attributes] = header.split(';').map((p) => p.trim());
  const [name = '', ...value] = pair.split('=');
  const attr = (key: string) => attributes.find((a) => a.toLowerCase().startsWith(key.toLowerCase()));
  const cookie: ParsedCookie = { name, value: value.join('='), httpOnly: !!attr('HttpOnly'), secure: !!attr('Secure') };
  const sameSite = attr('SameSite=')?.split('=')[1];
  const path = attr('Path=')?.split('=')[1];
  if (sameSite) cookie.sameSite = sameSite;
  if (path) cookie.path = path;
  return cookie;
}

export async function request(app: FastifyInstance, req: TestRequest): Promise<TestResponse> {
  const headers: Record<string, string> = { ...(req.headers ?? {}) };
  if (req.payload !== undefined) headers['content-type'] = 'application/json';
  const init: RequestInit = { method: req.method, headers };
  if (req.payload !== undefined) init.body = JSON.stringify(req.payload);
  const res = await fetch(`${await baseUrl(app)}${req.url}`, init);
  const body = await res.text();
  return {
    statusCode: res.status,
    headers: Object.fromEntries(res.headers.entries()),
    cookies: res.headers.getSetCookie().map(parseSetCookie),
    body,
    json: () => JSON.parse(body),
  };
}

/** POST com corpo cru (para testar JSON malformado). */
export async function fetchRaw(app: FastifyInstance, url: string, body: string): Promise<Response> {
  return fetch(`${await baseUrl(app)}${url}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
}
