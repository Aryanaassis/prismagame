import { Item, Player } from './types';

// Encumbrance penalty: continuous penalty after exceeding carryCapacity
export const getEncumbrancePenalty = (player: Player): number => {
  const capacity = player.carryCapacity ?? 0;
  const weight = player.currentWeight ?? 0;
  if (!capacity || weight <= capacity) return 0;
  const encumbrance = weight / capacity; // 1.0 means at capacity
  const k = 0.15; // sensitivity
  const penalty = Math.min(0.5, Math.max(0, k * (encumbrance - 1))); // cap at 50%
  return penalty;
};

// Movement mode multiplier: foot|mounted|sailing|vehicle
export const getModeMultiplier = (player: Player): number => {
  const mode = player.movementMode ?? 'foot';
  switch (mode) {
    case 'mounted':
      return 1.3; // basic mount bonus
    case 'sailing':
      return 1.2; // sailing efficiency baseline
    case 'vehicle':
      return 1.1; // carts/carraige mild bonus, depends on roads
    case 'foot':
    default:
      return 1.0;
  }
};

// Aggregate buff multiplier from activeBuffs
export const getBuffMultiplier = (player: Player): number => {
  const buffs = player.activeBuffs || [];
  let mult = 1;
  for (const b of buffs) {
    if (b.type === 'speed' && typeof b.value === 'number') {
      mult *= 1 + b.value; // value as fractional bonus e.g., 0.2 = +20%
    }
  }
  return mult;
};

export const getSpeedMultiplier = (player: Player): number => {
  // Desenvolvimento: velocidade infinita
  if (player?.settings?.devInfiniteSpeed) {
    return 1_000_000; // multiplicador extremamente alto
  }
  if (!player?.equipment) return 1;
  const eq = player.equipment;
  const equippedItems: Item[] = [
    eq.mainHand,
    eq.offHand,
    eq.head,
    eq.body,
    eq.legs,
    eq.feet,
    eq.ring1,
    eq.ring2,
  ].filter(Boolean) as Item[];

  let multiplier = 1;
  for (const it of equippedItems) {
    const m = it.effects?.speedMultiplier;
    if (m && m > 0) {
      multiplier *= m;
    }
  }
  // Base attribute: speed adds +2% per point
  const baseSpeed = player.stats?.speed ?? 0;
  if (baseSpeed > 0) {
    multiplier *= (1 + 0.02 * baseSpeed);
  }
  // Apply companion speed effects when following
  const companions = player.companions || [];
  if (companions.length > 0) {
    for (const c of companions) {
      if (c.status === 'following') {
        const cm = c.effects?.speedMultiplier;
        if (cm && cm > 0) {
          multiplier *= cm;
        }
      }
    }
  }
  // Base movement mode
  multiplier *= getModeMultiplier(player);
  // Active buffs
  multiplier *= getBuffMultiplier(player);
  // Encumbrance penalty
  const encPenalty = getEncumbrancePenalty(player);
  multiplier *= (1 - encPenalty);
  // Clamp to reasonable bounds
  const minMult = 0.25;
  const maxMult = 2.5;
  return Math.min(maxMult, Math.max(minMult, multiplier));
};