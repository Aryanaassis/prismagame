// Utility functions for combat balance

/**
 * Compute poison DOT percent based on enemy tier.
 * - Base: 3% per tick
 * - Cap: 6% per tick
 * - Linear scale by tier, clamped to [base, cap]
 */
export const computePoisonDotPercent = (tier: number): number => {
  const base = 0.03;
  const cap = 0.06;
  const effectiveTier = Math.max(1, Math.floor(tier || 1));
  const scaled = base * effectiveTier;
  return Math.min(Math.max(scaled, base), cap);
};