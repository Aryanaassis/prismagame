/**
 * Casos de uso: iniciar uma caçada e listar as opções de caça do hexágono (spec 006 FR-002, FR-013; Manifesto Cap. IV
 * 1.3, Cap. II Art. 2, IMM-002). O job guarda a criatura e o caçador da hora do início: a resolução só simula, com a
 * semente do job (FR-003), e termina com a criatura daquela hora (mundo vivo, FR-014). A vida é fixada no início: não
 * regenera durante a caçada.
 */
import type { ActionJob } from '../domain/action-job';
import {
  type Attributes,
  type Habitat,
  type HunterFighter,
  type HuntRejection,
  type SpellEffect,
  type RiskBand,
  bestArmor,
  bestWeapon,
  creatureFighter,
  frailtyOf,
  healthAt,
  healthReadyAt,
  habitatOf,
  huntRisk,
  inHabitat,
  minHuntHealth,
  predominant,
  validateHuntStart,
} from '../domain/combat';
import type { CombatContent, CreatureContent } from '../domain/game-content';
import { worstLootWeight } from '../domain/combat';
import { computeActionDuration } from '../domain/gather';
import { findSkill } from '../domain/skills';
import { seedFrom, seededRng } from '../domain/random';
import { LOD_RADIUS, cellCenter, cellOf } from '../domain/lod';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { type CastRefusal, applyCast, attributesOf, planCast, spellPower } from './spellcraft';
import { scheduleSafely } from './scheduling';
import { capacityFor } from './carry';
import type { TransportSpec } from '../domain/transport';
import { wornGear } from '../domain/equipment';

export interface StartHuntDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly scheduler: JobScheduler;
  /** Skills de ataque e defesa do conteúdo (spec 006 Q3). */
  readonly combat: CombatContent;
  /** Transportes (spec 027): somam capacidade (spec 055). */
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

export interface StartHuntInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly creatureId: string;
  /** Magia conjurada para esta caçada (opção B+D). O custo em vida e fragmentos é cobrado agora. */
  readonly spellId?: string;
  /** Contramedida gasta para amenizar o preço da magia (spec 060). */
  readonly mitigationItemId?: string;
}

export type StartHuntRejection =
  | HuntRejection
  | 'FORBIDDEN'
  | 'CHARACTER_NOT_FOUND'
  | 'UNKNOWN_CREATURE'
  | CastRefusal;

export type StartHuntResult = { ok: true; jobId: string; completesAt: number } | { ok: false; reason: StartHuntRejection };

export async function startHunt(deps: StartHuntDeps, input: StartHuntInput): Promise<StartHuntResult> {
  const result = await deps.uow.run((store) => createHuntJob(store, deps, input));
  if (result.ok) await scheduleSafely(deps.scheduler, result.jobId, result.completesAt);
  return result;
}

/** O que a validação e o retrato precisam: a área de caça, vida de agora, caçador e pesos do loot. */
interface HuntScene {
  readonly character: CharacterRecord;
  readonly habitat: Habitat;
  readonly health: number;
  readonly hunter: HunterFighter;
}

async function sceneOf(
  store: GameStore,
  deps: Pick<StartHuntDeps, 'combat'>,
  character: CharacterRecord,
  now: number,
  attributes: Attributes,
  spell?: SpellEffect,
): Promise<HuntScene> {
  // a área de caça é a célula de Região onde está, no nível dele (spec 013 FR-001)
  const radius = LOD_RADIUS.region;
  const area = await store.readArea(cellCenter(cellOf(character.position, radius), radius), radius, [character.level]);
  const gear = wornGear(await store.gearOf(character.id), character.loadout);
  // com magia, o caçador entra na luta já pagando o custo vital (Lei do Preço Vital): a simulação parte dessa vida,
  // e a resolução grava a vida que sai dela — sem isso, o custo seria devolvido no fim da caçada
  const health = healthAt(character.health, now) - (spell?.healthCost ?? 0);
  const skill = (id: string) => findSkill(character.skills, id)?.value ?? 0;
  const frailty = frailtyOf(attributes);
  const hunter: HunterFighter = {
    attackSkill: skill(deps.combat.attackSkillId),
    defenseSkill: skill(deps.combat.defenseSkillId),
    health,
    rawDamage: bestWeapon(gear.weapons, attributes),
    armor: bestArmor(gear.armors),
    ...(frailty > 0 ? { frailty } : {}),
    ...(spell ? { spell } : {}),
  };
  return { character, habitat: habitatOf(area.map((t) => t.terrain)), health, hunter };
}

async function validate(store: GameStore, scene: HuntScene, creature: CreatureContent, transports?: ReadonlyMap<string, TransportSpec>) {
  const itemWeights = await store.itemWeights(creature.loot.map((l) => l.itemId));
  const { character } = scene;
  const inventoryWeightMax = await capacityFor(store, character, worstLootWeight(creature.loot, itemWeights), transports);
  return validateHuntStart({
    busyJobId: character.busyJobId,
    health: scene.health,
    healthMax: character.health.max,
    attackSkill: scene.hunter.attackSkill,
    habitat: scene.habitat,
    creature,
    inventoryWeightCurrent: character.inventoryWeightCurrent,
    inventoryWeightMax,
    itemWeights,
  });
}

async function createHuntJob(store: GameStore, deps: StartHuntDeps, input: StartHuntInput): Promise<StartHuntResult> {
  const character = await store.lockCharacter(input.characterId);
  if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  const creature = await store.getCreature(input.creatureId);
  if (!creature) return { ok: false, reason: 'UNKNOWN_CREATURE' };

  const now = deps.clock.now();
  const request = input.spellId ? { spellId: input.spellId, ...(input.mitigationItemId ? { mitigationItemId: input.mitigationItemId } : {}) } : null;
  const plan = request ? await planCast(store, character, request, healthAt(character.health, now), now) : null;
  if (plan && 'refused' in plan) return { ok: false, reason: plan.refused };
  // o dreno desta conjuração só pesa na próxima luta: os atributos são os de antes dela
  const attributes = await attributesOf(store, character.id, now);
  const effect = plan ? { spellId: plan.spell.id, power: spellPower(plan.spell.basePower, plan.skillValue, attributes), healthCost: plan.cost.healthCost } : undefined;
  const scene = await sceneOf(store, deps, character, now, attributes, effect);
  const validation = await validate(store, scene, creature, deps.transports);
  if (!validation.ok) return validation;

  const job: ActionJob = {
    id: deps.ids.newId(),
    characterId: character.id,
    type: 'HUNT',
    resourceId: null,
    target: character.position,
    status: 'PENDING',
    createdAt: now,
    completesAt: now + validation.durationMs,
    hunt: { creature, hunter: scene.hunter, skillIds: { attack: deps.combat.attackSkillId, defense: deps.combat.defenseSkillId } },
  };
  await store.insertJob(job);
  // fixa a vida de agora (já com o custo vital da magia, se houver): a regeneração para durante a caçada e volta a
  // contar a partir do fim
  await store.setHealth(character.id, scene.health, now);
  if (plan) await applyCast(store, character.id, plan, { rng: seededRng(seedFrom(`${job.id}:magia`)), drainId: deps.ids.newId(), now });
  await store.setCharacterBusy(character.id, job.id);
  await store.appendEvent({ type: 'ACTION_STARTED', characterId: character.id, jobId: job.id, occurredAt: now, payload: { creatureId: creature.id, completesAt: job.completesAt } });
  return { ok: true, jobId: job.id, completesAt: job.completesAt };
}

export interface HuntOption {
  readonly creatureId: string;
  readonly name: string;
  /** Só a faixa (DEC-59 Q11): o número exato não sai do servidor. */
  readonly risk: RiskBand;
  readonly durationMs: number;
  readonly available: boolean;
  readonly reason: HuntRejection | null;
}

/**
 * `healthReadyAt`: quando a vida volta ao mínimo para caçar (null se já está lá ou se o personagem está ocupado, porque
 * o fim da ação já faz o cliente ler de novo). Com ele o cliente reabre a caça na hora certa sem conhecer a regra.
 */
export type HuntOptionsResult =
  | { ok: true; biome: string; habitat: Array<{ biome: string; share: number }>; creatures: HuntOption[]; healthReadyAt: number | null }
  | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

/** Criaturas da área de caça (a célula de Região do personagem, spec 013), com risco, duração e o motivo quando não dá (FR-013). */
export function huntOptions(deps: Pick<StartHuntDeps, 'uow' | 'clock' | 'combat' | 'transports'>, input: { playerId: string; characterId: string }): Promise<HuntOptionsResult> {
  return deps.uow.run(async (store): Promise<HuntOptionsResult> => {
    const character = await store.lockCharacter(input.characterId);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const now = deps.clock.now();
    const scene = await sceneOf(store, deps, character, now, await attributesOf(store, character.id, now));
    const here = (await store.listCreatures()).filter((c) => inHabitat(c.biomes, scene.habitat));
    const creatures: HuntOption[] = [];
    for (const creature of here) {
      const validation = await validate(store, scene, creature, deps.transports);
      creatures.push({
        creatureId: creature.id,
        name: creature.name,
        risk: huntRisk(scene.hunter, creatureFighter(creature)).band,
        durationMs: computeActionDuration(creature.huntTimeMs, scene.hunter.attackSkill),
        available: validation.ok,
        reason: validation.ok ? null : validation.reason,
      });
    }
    const readyAt = character.busyJobId === null ? healthReadyAt(character.health, minHuntHealth(character.health.max), now) : null;
    return { ok: true, biome: predominant(scene.habitat), habitat: habitatList(scene.habitat), creatures, healthReadyAt: readyAt };
  });
}

/** As partes em ordem decrescente (empate: o id menor), com duas casas. */
function habitatList(habitat: Habitat): Array<{ biome: string; share: number }> {
  return Object.entries(habitat)
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
    .map(([biome, share]) => ({ biome, share: Math.round(share * 100) / 100 }));
}
