/**
 * Casos de uso de personagem: criação (Cap. II 1.2) e trava de skill (Cap. II 1.3).
 */
import type { CharacterTemplate } from '../domain/content';
import { MAX_CHARACTERS_PER_PLAYER, characterNameKey, characterNameSkeleton, normalizeCharacterName, validateCharacterName } from '../domain/identity';
import { setSkillLock } from '../domain/skills';
import type { IdGenerator, UnitOfWork } from './ports';

export interface CreateCharacterDeps {
  readonly uow: UnitOfWork;
  readonly ids: IdGenerator;
  readonly template: CharacterTemplate;
  /** O jogador tem conexão de eventos aberta agora? (ausente = não) */
  readonly isPlayerOnline?: (playerId: string) => boolean;
}

export type CreateCharacterResult = { ok: true; characterId: string } | { ok: false; reason: 'INVALID_NAME' | 'NAME_TAKEN' | 'CHARACTER_LIMIT' | 'ACCOUNT_CLOSED' };

export async function createCharacter(deps: CreateCharacterDeps, input: { playerId: string; name: string }): Promise<CreateCharacterResult> {
  const name = normalizeCharacterName(input.name);
  if (!validateCharacterName(name)) return { ok: false, reason: 'INVALID_NAME' };
  const { template } = deps;
  const id = deps.ids.newId();
  const outcome = await deps.uow.run((store) =>
    store.insertCharacter({
      id,
      playerId: input.playerId,
      name,
      nameKey: characterNameKey(name),
      nameSkeleton: characterNameSkeleton(name),
      position: template.spawn,
      skills: template.skills,
      startingItems: template.startingItems,
      inventoryWeightMax: template.inventoryWeightMax,
      healthMax: template.healthMax,
      isOnline: deps.isPlayerOnline?.(input.playerId) ?? false,
    }, MAX_CHARACTERS_PER_PLAYER),
  );
  return outcome === 'OK' ? { ok: true, characterId: id } : { ok: false, reason: outcome };
}

export interface ToggleSkillLockInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly skillId: string;
  readonly isLocked: boolean;
}

export type ToggleSkillLockResult = { ok: true } | { ok: false; reason: 'CHARACTER_NOT_FOUND' | 'FORBIDDEN' | 'UNKNOWN_SKILL' };

export function toggleSkillLock(deps: { uow: UnitOfWork }, input: ToggleSkillLockInput): Promise<ToggleSkillLockResult> {
  return deps.uow.run(async (store): Promise<ToggleSkillLockResult> => {
    const character = await store.lockCharacter(input.characterId);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    if (!setSkillLock(character.skills, input.skillId, input.isLocked)) return { ok: false, reason: 'UNKNOWN_SKILL' };
    await store.setSkillLock(character.id, input.skillId, input.isLocked);
    return { ok: true };
  });
}
