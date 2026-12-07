// Lightweight gating heuristics for actions and biomes
// Provides readiness evaluation and simple thresholds per biome tier

import type { Player, BiomeId } from './types';

export interface TierRequirements {
  minLevel: number;
  minGearScore: number;
  minStats?: Partial<Player['stats']>;
  recommendedItemIds?: string[];
  description?: string;
}

export interface ReadinessResult {
  tier: number;
  biome: BiomeId;
  levelRatio: number; // 0..1
  gearRatio: number; // 0..1
  statsRatio: number; // 0..1 (averaged across required stats)
  readiness: number; // weighted 0..1
  severity: 'ok' | 'warn' | 'block';
  deficits: Array<{ key: string; current: number; required: number }>;
  requirements: TierRequirements;
}

export const getBiomeTier = (biome: BiomeId): number => {
  switch (biome) {
    case 'plains':
    case 'coast':
      return 1;
    case 'forest':
    case 'savanna':
      return 2;
    case 'mountain':
    case 'swamp':
      return 3;
    case 'desert':
    case 'jungle':
      return 4;
    case 'tundra':
    case 'glacier':
      return 5;
    case 'volcanic':
      return 6;
    default:
      return 1;
  }
};

export const getTierRequirements = (tier: number): TierRequirements => {
  // Baseline thresholds — tuneable. Designed to be forgiving but informative.
  // GearScore is sum of attack+defense across equipped items.
  const reqByTier: Record<number, TierRequirements> = {
    1: { minLevel: 1, minGearScore: 4, minStats: { constitution: 5 }, recommendedItemIds: ['stone-axe', 'cloth-armor'], description: 'Iniciante, seguro. Explore e colete.' },
    2: { minLevel: 3, minGearScore: 8, minStats: { constitution: 8, strength: 6 }, recommendedItemIds: ['stone-sword', 'wooden-shield', 'leather-helmet'], description: 'Intermediário, criaturas mais fortes e recursos úteis.' },
    3: { minLevel: 6, minGearScore: 14, minStats: { constitution: 12, strength: 10 }, recommendedItemIds: ['stone-sword', 'cloth-armor'], description: 'Desafio, inclinação e hostilidade crescentes.' },
    4: { minLevel: 10, minGearScore: 22, minStats: { constitution: 15, strength: 12, dexterity: 10 }, recommendedItemIds: ['stone-sword', 'cloth-armor', 'defense-potion'], description: 'Clima severo, recursos raros, combate mais punitivo.' },
    5: { minLevel: 12, minGearScore: 28, minStats: { constitution: 18, strength: 14, dexterity: 12 }, recommendedItemIds: ['stone-sword', 'cloth-armor', 'speed-potion'], description: 'Frio extremo e inimigos resistentes; exigente.' },
    6: { minLevel: 15, minGearScore: 36, minStats: { constitution: 20, strength: 16, dexterity: 14 }, recommendedItemIds: ['iron-armor', 'wolf-fang-daggers'], description: 'Ambiente vulcânico, perigos extremos e recursos lendários.' },
  };
  return reqByTier[tier] ?? reqByTier[1];
};

export const computeGearScore = (player: Player): number => {
  const eq = player.equipment || {};
  const slots = ['mainHand','offHand','head','body','legs','feet','ring1','ring2'] as const;
  let total = 0;
  for (const s of slots) {
    const it = (eq as any)[s];
    if (!it) continue;
    const atk = it.stats?.attack ?? 0;
    const def = it.stats?.defense ?? 0;
    total += (atk + def);
  }
  return Math.max(0, Math.floor(total));
};

export function evaluateReadiness(player: Player, biome: BiomeId): ReadinessResult {
  const tier = getBiomeTier(biome);
  const req = getTierRequirements(tier);
  const level = player.level ?? 1;
  const gear = computeGearScore(player);
  const stats = player.stats || { strength: 0, dexterity: 0, intelligence: 0, constitution: 0 };

  // Ratios 0..1
  const levelRatio = Math.min(1, level / req.minLevel);
  const gearRatio = Math.min(1, gear / req.minGearScore);
  let statsRatio = 1;
  const deficits: Array<{ key: string; current: number; required: number }> = [];
  if (req.minStats) {
    const keys = Object.keys(req.minStats) as Array<keyof Player['stats']>;
    const ratios: number[] = [];
    for (const k of keys) {
      const required = (req.minStats as any)[k] ?? 0;
      const current = (stats as any)[k] ?? 0;
      const r = required > 0 ? Math.min(1, current / required) : 1;
      ratios.push(r);
      if (current < required) {
        deficits.push({ key: String(k), current, required });
      }
    }
    statsRatio = ratios.length ? ratios.reduce((a,b)=>a+b,0) / ratios.length : 1;
  }

  // Weighted readiness: level 40%, gear 40%, stats 20%
  const readiness = 0.4 * levelRatio + 0.4 * gearRatio + 0.2 * statsRatio;
  let severity: ReadinessResult['severity'] = 'ok';
  if (readiness < 0.5) severity = 'block';
  else if (readiness < 0.8) severity = 'warn';

  return { tier, biome, levelRatio, gearRatio, statsRatio, readiness, severity, deficits, requirements: req };
}

export function getReadinessTooltip(r: ReadinessResult): string {
  const pct = Math.round(r.readiness * 100);
  const parts = [
    `Tier ${r.tier} (${r.biome}) — prontidão: ${pct}%`,
    `Nível: ${Math.round(r.levelRatio*100)}% | Equipamento: ${Math.round(r.gearRatio*100)}% | Atributos: ${Math.round(r.statsRatio*100)}%`,
  ];
  if (r.deficits.length) {
    parts.push('Faltando: ' + r.deficits.map(d => `${d.key} ${d.current}/${d.required}`).join(', '));
  }
  return parts.join('\n');
}