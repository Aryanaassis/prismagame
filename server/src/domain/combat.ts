/**
 * Regras puras da Lei da Espada: acerto, dano, mitigação, simulação da caçada em ticks, vida, início e resolução.
 * Ref: Manifesto Cap. IV Art. 1.1 (fórmulas, canônicas) e 1.3 (combate abstrato: "Caçar" simula vários ticks e entrega o
 * resultado no fim do timer); Cap. II Art. 2 (IMM-002, IMM-004); spec 006. Valores fora das fórmulas são PROVISÓRIOS (DEC-59).
 */
import { computeActionDuration } from './gather';
import { GATHER_SPEED, type Quality } from './quality';
import { type Rng, seededRng } from './random';
import { type CharacterSkill, gainOrCreateSkill, skillPoints } from './skills';

/** PROVISÓRIOS (DEC-59): Q2 ticks, Q4 vida na derrota, Q5 regeneração e vida mínima, Q6 punhos, Q11 sementes do risco. */
export const COMBAT = {
  hitBase: 0.5,
  hitPerPoint: 0.004,
  hitMin: 0.05,
  hitMax: 0.95,
  attributeDivisor: 200,
  armorConstant: 800,
  maxTicks: 30,
  defeatHealth: 1,
  regenMsPerPoint: 6000,
  minHuntHealthRatio: 0.3,
  fistDamage: 2,
  riskSeeds: 200,
  /** Opção B: o poder da magia entra como dano bruto; o teto é o dano da melhor arma (bear-claw-spear). */
  spellPowerToDamage: 0.125,
  spellPowerDamageCap: 15,
  /** Opção D: cada conjuração consome 1 fragmento de grimório. */
  spellFragmentsPerCast: 1,
} as const;

/** PROVISÓRIO (DEC-59 Q8): a qualidade multiplica dano e armadura pelos mesmos fatores da coleta. */
export const COMBAT_QUALITY: Readonly<Record<Quality, number>> = GATHER_SPEED;

/** PROVISÓRIO (DEC-59 Q11): faixa pela chance de vitória. */
export const RISK_BANDS = { low: 0.8, medium: 0.5 } as const;
export type RiskBand = 'LOW' | 'MEDIUM' | 'HIGH';

export const ATTRIBUTES = ['strength', 'dexterity', 'intelligence', 'constitution'] as const;
export type AttributeId = (typeof ATTRIBUTES)[number];
export type Attributes = Readonly<Record<AttributeId, number>>;
/** DEC-59 Q1: fixos em 10 nesta spec (valor padrão do esquema, migração 001). */
export const BASE_ATTRIBUTES: Attributes = { strength: 10, dexterity: 10, intelligence: 10, constitution: 10 };

/** Atributos de agora: a base menos os drenos ativos da magia, no mínimo 1 (spec 060; DEC-141). */
export function drainedAttributes(drains: readonly { readonly stat: AttributeId; readonly amount: number }[]): Attributes {
  if (drains.length === 0) return BASE_ATTRIBUTES;
  const now = { ...BASE_ATTRIBUTES };
  for (const d of drains) now[d.stat] = Math.max(1, now[d.stat] - d.amount);
  return now;
}

/** Pontos de Constituição abaixo da base: cada um aumenta o golpe recebido em 1/`attributeDivisor` (DEC-141). */
export const frailtyOf = (attributes: Attributes): number => Math.max(0, BASE_ATTRIBUTES.constitution - attributes.constitution);

/** Dano de um golpe em quem está com a Constituição drenada. */
export function damageTaken(raw: number, defender: Pick<HunterFighter, 'armor' | 'frailty'>): number {
  return finalDamage(raw * (1 + (defender.frailty ?? 0) / COMBAT.attributeDivisor), defender.armor);
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** `HitChance = 50% + (skill do atacante − skill do defensor) × 0,4%`, em [5%, 95%]; skills armazenadas (×10). */
export function hitChance(attackerSkill: number, defenderSkill: number): number {
  const diff = skillPoints(attackerSkill) - skillPoints(defenderSkill);
  return clamp(COMBAT.hitBase + diff * COMBAT.hitPerPoint, COMBAT.hitMin, COMBAT.hitMax);
}

/** `RawDamage = dano da arma × (1 + atributo relevante / 200)`. */
export function rawDamage(weaponDamage: number, attribute: number): number {
  return weaponDamage * (1 + attribute / COMBAT.attributeDivisor);
}

/** `DamageMitigation = armadura / (armadura + 800)`. */
export function damageMitigation(armor: number): number {
  return armor / (armor + COMBAT.armorConstant);
}

/** `FinalDamage = floor(RawDamage × (1 − DamageMitigation))`. */
export function finalDamage(raw: number, armor: number): number {
  return Math.floor(raw * (1 - damageMitigation(armor)));
}

export interface WeaponInstance {
  readonly itemId: string;
  readonly damage: number;
  readonly attribute: AttributeId;
  readonly quality: Quality;
}

export interface ArmorInstance {
  readonly itemId: string;
  readonly armor: number;
  readonly quality: Quality;
}

/** Dano bruto por golpe da melhor arma do inventário (DEC-59 Q7); sem arma, punhos com Força (Q6). */
export function bestWeapon(weapons: readonly Omit<WeaponInstance, 'itemId'>[], attributes: Attributes): number {
  const fists = rawDamage(COMBAT.fistDamage, attributes.strength);
  return weapons.reduce((best, w) => Math.max(best, rawDamage(w.damage * COMBAT_QUALITY[w.quality], attributes[w.attribute])), fists);
}

/** Armadura da melhor peça do inventário (DEC-59 Q7); sem armadura, 0. */
export function bestArmor(armors: readonly Omit<ArmorInstance, 'itemId'>[]): number {
  return armors.reduce((best, a) => Math.max(best, a.armor * COMBAT_QUALITY[a.quality]), 0);
}

/**
 * Efeito de magia ativo na caçada (DEC-115, opção B+D).
 * O poder da magia vira dano bruto ADICIONAL, limitado pelo teto da melhor arma:
 * a magia complementa o combate, nunca o substitui.
 */
export interface SpellEffect {
  readonly spellId: string;
  readonly power: number;
  readonly healthCost: number;
}

export interface HunterFighter {
  readonly attackSkill: number;
  readonly defenseSkill: number;
  readonly health: number;
  readonly rawDamage: number;
  readonly armor: number;
  /** Constituição drenada (spec 060); ausente = nenhuma. */
  readonly frailty?: number;
  /** Magia conjurada para esta caçada; ausente = caçada sem magia. */
  readonly spell?: SpellEffect;
}

/** Dano bruto da magia: `power × spellPowerToDamage`, limitado por `spellPowerDamageCap`. */
export function spellDamage(effect: SpellEffect): number {
  return Math.min(COMBAT.spellPowerDamageCap, Math.floor(effect.power * COMBAT.spellPowerToDamage));
}

export interface CreatureFighter {
  readonly skill: number;
  readonly health: number;
  readonly rawDamage: number;
  readonly armor: number;
}

export type HuntResult = 'VICTORY' | 'DEFEAT' | 'ESCAPED';

export interface HuntReport {
  readonly result: HuntResult;
  readonly ticks: number;
  readonly hitsDealt: number;
  readonly hitsTaken: number;
  readonly damageDealt: number;
  readonly damageTaken: number;
  /** Vida do caçador no fim (na derrota, `COMBAT.defeatHealth`). */
  readonly health: number;
}

/**
 * Golpes alternados, o caçador primeiro; cada golpe consome um sorteio. Para quando alguém cai ou no limite de ticks
 * (a criatura foge, Q2). Mesmo RNG → mesmo relato.
 */
export function simulateHunt(hunter: HunterFighter, creature: CreatureFighter, rng: Rng): HuntReport {
  const spellDealt = hunter.spell ? spellDamage(hunter.spell) : 0;
  const dealt = finalDamage(hunter.rawDamage + spellDealt, creature.armor);
  const taken = damageTaken(creature.rawDamage, hunter);
  const toHit = { hunter: hitChance(hunter.attackSkill, creature.skill), creature: hitChance(creature.skill, hunter.defenseSkill) };
  let hunterHealth = hunter.health;
  let creatureHealth = creature.health;
  const tally = { hitsDealt: 0, hitsTaken: 0, damageDealt: 0, damageTaken: 0 };
  for (let tick = 1; tick <= COMBAT.maxTicks; tick++) {
    const hunterTurn = tick % 2 === 1;
    if (rng.next() >= (hunterTurn ? toHit.hunter : toHit.creature)) continue;
    if (hunterTurn) {
      tally.hitsDealt++;
      tally.damageDealt += dealt;
      creatureHealth -= dealt;
      if (creatureHealth <= 0) return { result: 'VICTORY', ticks: tick, ...tally, health: hunterHealth };
    } else {
      tally.hitsTaken++;
      tally.damageTaken += taken;
      hunterHealth -= taken;
      if (hunterHealth <= 0) return { result: 'DEFEAT', ticks: tick, ...tally, health: COMBAT.defeatHealth };
    }
  }
  return { result: 'ESCAPED', ticks: COMBAT.maxTicks, ...tally, health: hunterHealth };
}

export interface HealthSnapshot {
  readonly current: number;
  readonly max: number;
  /** Epoch ms da última gravação da vida. */
  readonly updatedAt: number;
}

/** Vida regenerada a partir da hora, sem timer por ponto (DEC-59 Q5); nunca passa do máximo. */
export function healthAt(snapshot: HealthSnapshot, now: number): number {
  const regained = Math.floor(Math.max(0, now - snapshot.updatedAt) / COMBAT.regenMsPerPoint);
  return Math.min(snapshot.max, snapshot.current + regained);
}

/** Quando a vida enche, a partir do retrato gravado; null se já está cheia em `now`. */
export function healthFullAt(snapshot: HealthSnapshot, now: number): number | null {
  if (healthAt(snapshot, now) >= snapshot.max) return null;
  return snapshot.updatedAt + (snapshot.max - snapshot.current) * COMBAT.regenMsPerPoint;
}

/** Menor vida inteira com que se pode caçar (DEC-59 Q5). Fonte única para a validação e para `healthReadyAt`. */
export function minHuntHealth(max: number): number {
  return Math.ceil(max * COMBAT.minHuntHealthRatio);
}

/** Quando a vida regenerada chega a `target`; null se já chegou em `now`. */
export function healthReadyAt(snapshot: HealthSnapshot, target: number, now: number): number | null {
  if (healthAt(snapshot, now) >= target) return null;
  return snapshot.updatedAt + (target - snapshot.current) * COMBAT.regenMsPerPoint;
}

export interface LootEntry {
  readonly itemId: string;
  readonly chance: number;
  readonly quantity: number;
}

export interface HuntCreature {
  readonly id: string;
  readonly biomes: readonly string[];
  /** Skill de combate da criatura, armazenada (×10). */
  readonly skill: number;
  readonly health: number;
  readonly damage: number;
  readonly attribute: number;
  readonly armor: number;
  readonly huntTimeMs: number;
  readonly loot: readonly LootEntry[];
  readonly gainChance: number;
  readonly gainAmount: number;
}

export function creatureFighter(c: HuntCreature): CreatureFighter {
  return { skill: c.skill, health: c.health, rawDamage: rawDamage(c.damage, c.attribute), armor: c.armor };
}

export type HuntRejection = 'BUSY' | 'CREATURE_NOT_HERE' | 'TOO_WOUNDED' | 'OVERWEIGHT';
export type HuntValidation = { ok: true; durationMs: number } | { ok: false; reason: HuntRejection };

export interface HuntStartContext {
  readonly busyJobId: string | null;
  /** Vida já regenerada até agora. */
  readonly health: number;
  readonly healthMax: number;
  readonly attackSkill: number;
  /** Área de caça (spec 013 FR-001): a parte de cada bioma na célula de Região do personagem. */
  readonly habitat: Habitat;
  readonly creature: HuntCreature;
  readonly inventoryWeightCurrent: number;
  readonly inventoryWeightMax: number;
  readonly itemWeights: Readonly<Record<string, number>>;
}

/** Parte de cada bioma (0 a 1) na área de caça. */
export type Habitat = Readonly<Record<string, number>>;

/** A criatura está na área quando os biomas dela cobrem ao menos 10% da célula (spec 013 FR-002, DEC-72 Q2). */
export const HABITAT_MIN = 0.1;

/** As partes a partir dos chãos dos hexágonos da área. */
export function habitatOf(terrains: readonly string[]): Habitat {
  const counts: Record<string, number> = {};
  for (const t of terrains) counts[t] = (counts[t] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).map(([t, n]) => [t, n / terrains.length]));
}

/** O chão predominante da área (empate: o id menor); área vazia, ''. */
export function predominant(habitat: Habitat): string {
  const ranked = Object.entries(habitat).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
  return ranked[0]?.[0] ?? '';
}

/** Soma das partes dos biomas da criatura, com folga para o arredondamento da divisão. */
export function inHabitat(biomes: readonly string[], habitat: Habitat): boolean {
  return biomes.reduce((sum, b) => sum + (habitat[b] ?? 0), 0) >= HABITAT_MIN - 1e-9;
}

/** Peso se todo o loot cair: checado no início, para a entrega nunca falhar por peso. */
export function worstLootWeight(loot: readonly LootEntry[], itemWeights: Readonly<Record<string, number>>): number {
  return loot.reduce((sum, l) => sum + (itemWeights[l.itemId] ?? 0) * l.quantity, 0);
}

/** Verificações: estado, criatura na área, vida mínima, peso do pior caso; duração pela skill de Combate (IMM-004). */
export function validateHuntStart(ctx: HuntStartContext): HuntValidation {
  if (ctx.busyJobId !== null) return { ok: false, reason: 'BUSY' };
  if (!inHabitat(ctx.creature.biomes, ctx.habitat)) return { ok: false, reason: 'CREATURE_NOT_HERE' };
  if (ctx.health < minHuntHealth(ctx.healthMax)) return { ok: false, reason: 'TOO_WOUNDED' };
  const after = ctx.inventoryWeightCurrent + worstLootWeight(ctx.creature.loot, ctx.itemWeights);
  if (after > ctx.inventoryWeightMax) return { ok: false, reason: 'OVERWEIGHT' };
  return { ok: true, durationMs: computeActionDuration(ctx.creature.huntTimeMs, ctx.attackSkill) };
}

export interface HuntResolveContext {
  readonly hunter: HunterFighter;
  readonly creature: HuntCreature;
  readonly skills: readonly CharacterSkill[];
  readonly skillIds: { readonly attack: string; readonly defense: string };
}

export interface HuntOutcome {
  readonly report: HuntReport;
  readonly loot: { itemId: string; quantity: number }[];
  readonly gains: { attack: number; defense: number };
  readonly skills: CharacterSkill[];
}

/**
 * Sorteios na ordem: a simulação; o loot (só na vitória, um sorteio por entrada); o ganho de Combate; o ganho de
 * Defesa (só se levou golpe: aprende-se apanhando). O RNG vem semeado pelo job.
 */
export function resolveHunt({ hunter, creature, skills, skillIds }: HuntResolveContext, rng: Rng): HuntOutcome {
  const report = simulateHunt(hunter, creatureFighter(creature), rng);
  const loot = report.result === 'VICTORY' ? creature.loot.filter((l) => rng.next() < l.chance).map((l) => ({ itemId: l.itemId, quantity: l.quantity })) : [];
  const roll = () => (rng.next() < creature.gainChance ? creature.gainAmount : 0);
  const attack = gainOrCreateSkill(skills, skillIds.attack, roll());
  const defense = gainOrCreateSkill(attack.skills, skillIds.defense, report.hitsTaken > 0 ? roll() : 0);
  return { report, loot, gains: { attack: attack.gained, defense: defense.gained }, skills: defense.skills };
}

export function riskBand(winChance: number): RiskBand {
  if (winChance >= RISK_BANDS.low) return 'LOW';
  if (winChance >= RISK_BANDS.medium) return 'MEDIUM';
  return 'HIGH';
}

/** Chance de vitória por simulação de várias sementes fixas (determinística); o cliente mostra só a faixa (Q11). */
export function huntRisk(hunter: HunterFighter, creature: CreatureFighter): { winChance: number; band: RiskBand } {
  let wins = 0;
  for (let seed = 1; seed <= COMBAT.riskSeeds; seed++) {
    if (simulateHunt(hunter, creature, seededRng(seed)).result === 'VICTORY') wins++;
  }
  const winChance = wins / COMBAT.riskSeeds;
  return { winChance, band: riskBand(winChance) };
}
