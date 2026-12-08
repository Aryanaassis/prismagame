/**
 * Casos de uso de leitura (com autorização): o jogador só vê o estado dos próprios personagens.
 * Viewport: Manifesto Cap. II Art. 3 / spec 001 FR-011 (raio configurável, padrão 20).
 */
import type { Axial } from '../domain/hex';
import type { PlayerRole } from './identity-ports';
import type { CharacterSummary, CharacterView, GameQueries, TileView } from './ports';

export const VIEWPORT_DEFAULT_RADIUS = 20;
export const VIEWPORT_MAX_RADIUS = 20;

type Denied = { ok: false; reason: 'CHARACTER_NOT_FOUND' | 'FORBIDDEN' };

export function listMyCharacters(queries: GameQueries, playerId: string): Promise<CharacterSummary[]> {
  return queries.listCharacters(playerId);
}

export async function viewCharacter(queries: GameQueries, playerId: string, characterId: string): Promise<{ ok: true; character: CharacterView } | Denied> {
  const character = await queries.getCharacter(characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== playerId) return { ok: false, reason: 'FORBIDDEN' };
  return { ok: true, character };
}

export async function viewport(
  queries: GameQueries,
  input: { playerId: string; characterId: string; radius?: number },
): Promise<{ ok: true; center: CharacterView['position']; radius: number; tiles: TileView[] } | Denied | { ok: false; reason: 'INVALID_RADIUS' }> {
  const radius = input.radius ?? VIEWPORT_DEFAULT_RADIUS;
  if (!Number.isInteger(radius) || radius < 0 || radius > VIEWPORT_MAX_RADIUS) return { ok: false, reason: 'INVALID_RADIUS' };
  const seen = await viewCharacter(queries, input.playerId, input.characterId);
  if (!seen.ok) return seen;
  const center = seen.character.position;
  return { ok: true, center, radius, tiles: await queries.tilesInRadius(center, radius) };
}

/**
 * Leitura de uma região qualquer do mundo para o Editor Cartográfico (Cap. V; FR-013): só admin. Diferente do
 * viewport, não depende de personagem e mostra o estoque exato de cada hex.
 */
export async function adminRegion(
  queries: GameQueries,
  actor: { readonly role: PlayerRole },
  center: Axial,
  radius: number,
): Promise<{ ok: true; center: Axial; radius: number; tiles: TileView[] } | { ok: false; reason: 'FORBIDDEN' | 'INVALID_RADIUS' }> {
  if (actor.role !== 'admin') return { ok: false, reason: 'FORBIDDEN' };
  if (!Number.isInteger(radius) || radius < 0 || radius > VIEWPORT_MAX_RADIUS) return { ok: false, reason: 'INVALID_RADIUS' };
  return { ok: true, center, radius, tiles: await queries.tilesInRadius(center, radius) };
}
