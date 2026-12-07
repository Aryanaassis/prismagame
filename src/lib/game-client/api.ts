/**
 * Cliente HTTP tipado. Mesma origem (o Next reescreve /v1/* para o servidor), então o cookie de
 * sessão HttpOnly viaja sozinho: o JavaScript da página nunca vê o token.
 */
import type { ApiResult, Axial, Catalog, CharacterState, CharacterSummary, Viewport } from './protocol';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const NETWORK_ERROR = 'NETWORK_ERROR';

async function call<T>(fetchImpl: FetchLike, method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  const init: RequestInit = { method, credentials: 'same-origin', headers: body === undefined ? {} : { 'content-type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  let res: Response;
  try {
    res = await fetchImpl(path, init);
  } catch {
    return { ok: false, status: 0, error: NETWORK_ERROR };
  }
  const text = await res.text();
  const json = text ? safeParse(text) : undefined;
  if (res.ok) return { ok: true, data: json as T };
  const error = typeof json?.error === 'string' ? json.error : `HTTP_${res.status}`;
  return Array.isArray(json?.details) ? { ok: false, status: res.status, error, details: json.details } : { ok: false, status: res.status, error };
}

function safeParse(text: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/** LGPD: download dos próprios dados (link comum; o cookie de sessão vai junto na mesma origem). */
export const ACCOUNT_EXPORT_URL = '/v1/accounts/me/export';

export interface GameApi {
  register(email: string, password: string): Promise<ApiResult<{ playerId: string }>>;
  login(email: string, password: string): Promise<ApiResult<{ expiresAt: number }>>;
  logout(): Promise<ApiResult<undefined>>;
  /** LGPD: elimina a própria conta (exige a senha atual). */
  deleteAccount(password: string): Promise<ApiResult<undefined>>;
  catalog(): Promise<ApiResult<Catalog>>;
  listCharacters(): Promise<ApiResult<{ characters: CharacterSummary[] }>>;
  createCharacter(name: string): Promise<ApiResult<{ characterId: string }>>;
  character(id: string): Promise<ApiResult<CharacterState>>;
  viewport(id: string, radius: number): Promise<ApiResult<Viewport>>;
  gather(id: string, resourceId: string, target: Axial): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  move(id: string, target: Axial): Promise<ApiResult<{ jobId: string; completesAt: number }>>;
  setSkillLock(id: string, skillId: string, isLocked: boolean): Promise<ApiResult<undefined>>;
}

export function createGameApi(fetchImpl: FetchLike = (input, init) => fetch(input, init)): GameApi {
  const c = encodeURIComponent;
  return {
    register: (email, password) => call(fetchImpl, 'POST', '/v1/accounts', { email, password }),
    login: (email, password) => call(fetchImpl, 'POST', '/v1/sessions', { email, password }),
    logout: () => call(fetchImpl, 'DELETE', '/v1/sessions'),
    deleteAccount: (password) => call(fetchImpl, 'DELETE', '/v1/accounts/me', { password }),
    catalog: () => call(fetchImpl, 'GET', '/v1/catalog'),
    listCharacters: () => call(fetchImpl, 'GET', '/v1/characters'),
    createCharacter: (name) => call(fetchImpl, 'POST', '/v1/characters', { name }),
    character: (id) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}`),
    viewport: (id, radius) => call(fetchImpl, 'GET', `/v1/characters/${c(id)}/viewport?radius=${radius}`),
    gather: (id, resourceId, target) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/gather`, { resourceId, target }),
    move: (id, target) => call(fetchImpl, 'POST', `/v1/characters/${c(id)}/actions/move`, { target }),
    setSkillLock: (id, skillId, isLocked) => call(fetchImpl, 'PUT', `/v1/characters/${c(id)}/skills/${c(skillId)}/lock`, { isLocked }),
  };
}
