import { TileInfo } from '@/components/game/RegionGrid';

// Return terrain movement cost multiplier for a tile type
export const getTerrainCost = (tileType: string): number => {
  if (tileType === 'forest') return 1.5; // +50%
  if (tileType === 'mountain') return 2.0; // +100%
  return 1;
};

// Return road movement multiplier; only finalized road segments grant bonus
export const getRoadMultiplier = (tileInfo: TileInfo): number => {
  return tileInfo.building?.templateId === 'road-segment' ? 1.4 : 1;
};

// World View time per hex in minutes based on destination biome
export const getWorldTimePerHexMinutes = (tileType: string): number => {
  if (tileType === 'forest') return 3; // +50%
  if (tileType === 'mountain') return 4; // +100%
  return 2; // plains baseline
};

// Simple greedy path generator for axial hex coordinates (q, r)
// Chooses at each step the neighbor that minimizes axial distance to target.
import type { AxialCoordinates } from '@/lib/types';

const axialDirections: AxialCoordinates[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

function axialDistance(a: AxialCoordinates, b: AxialCoordinates): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

export function generateHexPathSimple(from: AxialCoordinates, to: AxialCoordinates): AxialCoordinates[] {
  const path: AxialCoordinates[] = [];
  let current: AxialCoordinates = { q: from.q, r: from.r };
  path.push({ ...current });

  // Prevent infinite loops in case of unexpected input
  const maxSteps = 1000;
  let steps = 0;
  while ((current.q !== to.q || current.r !== to.r) && steps < maxSteps) {
    let bestCandidate: AxialCoordinates | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const d of axialDirections) {
      const candidate = { q: current.q + d.q, r: current.r + d.r };
      const dist = axialDistance(candidate, to);
      if (dist < bestDist) {
        bestDist = dist;
        bestCandidate = candidate;
      }
    }

    if (!bestCandidate) {
      break;
    }
    current = bestCandidate;
    path.push({ ...current });
    steps++;
  }

  return path;
}

// Minimal tile info type for World View pathfinding
type TileInfoMinimal = { type: string; building?: { templateId?: string } | null };

// A* pathfinding on axial hex grid using terrain minute cost per hex.
// - Blocks water tiles.
// - Optionally prefers roads by reducing step cost when present.
// - Limits path length via options.maxHex (truncate if longer).
export function planPathAStar(
  from: AxialCoordinates,
  to: AxialCoordinates,
  getTileInfo: (q: number, r: number) => TileInfoMinimal,
  options?: { preferRoads?: boolean; maxHex?: number }
): AxialCoordinates[] {
  if (from.q === to.q && from.r === to.r) return [from];

  const preferRoads = options?.preferRoads ?? false;
  const maxHex = options?.maxHex ?? 50;

  const key = (p: AxialCoordinates) => `${p.q}_${p.r}`;
  const neighbors = (p: AxialCoordinates) => axialDirections.map(d => ({ q: p.q + d.q, r: p.r + d.r }));

  const open: AxialCoordinates[] = [{ ...from }];
  const cameFrom = new Map<string, AxialCoordinates>();
  const gScore = new Map<string, number>();
  const fScore = new Map<string, number>();
  gScore.set(key(from), 0);
  const avgMinPerHex = 2.5;
  fScore.set(key(from), axialDistance(from, to) * avgMinPerHex);

  const getStepCost = (p: AxialCoordinates): number => {
    const info = getTileInfo(p.q, p.r) || { type: 'plains' };
    if (info.type === 'water') return Number.POSITIVE_INFINITY; // block water
    let minutes = getWorldTimePerHexMinutes(info.type);
    if (preferRoads && info.building?.templateId === 'road-segment') {
      const roadMult = getRoadMultiplier(info as unknown as TileInfo); // speed multiplier
      minutes = minutes / Math.max(1, roadMult);
    }
    return minutes;
  };

  const inOpen = (p: AxialCoordinates) => open.some(o => o.q === p.q && o.r === p.r);

  while (open.length > 0) {
    // pick node with lowest fScore
    let currentIndex = 0;
    let current = open[0];
    let currentF = fScore.get(key(current)) ?? Number.POSITIVE_INFINITY;
    for (let i = 1; i < open.length; i++) {
      const cand = open[i];
      const candF = fScore.get(key(cand)) ?? Number.POSITIVE_INFINITY;
      if (candF < currentF) {
        currentF = candF;
        current = cand;
        currentIndex = i;
      }
    }
    open.splice(currentIndex, 1);

    if (current.q === to.q && current.r === to.r) {
      // reconstruct path
      const path: AxialCoordinates[] = [current];
      let k = key(current);
      while (cameFrom.has(k)) {
        const prev = cameFrom.get(k)!;
        path.push(prev);
        k = key(prev);
        if (path.length > maxHex + 1) break; // protect overly long reconstruction
      }
      path.reverse();
      if (path.length > maxHex + 1) {
        return path.slice(0, maxHex + 1);
      }
      return path;
    }

    for (const nb of neighbors(current)) {
      const stepCost = getStepCost(nb);
      if (!isFinite(stepCost)) continue; // skip blocked
      const tentativeG = (gScore.get(key(current)) ?? Number.POSITIVE_INFINITY) + stepCost;
      const nbKey = key(nb);
      if (tentativeG < (gScore.get(nbKey) ?? Number.POSITIVE_INFINITY)) {
        cameFrom.set(nbKey, current);
        gScore.set(nbKey, tentativeG);
        const h = axialDistance(nb, to) * avgMinPerHex;
        fScore.set(nbKey, tentativeG + h);
        if (!inOpen(nb)) open.push(nb);
      }
    }
    // safety: avoid infinite loops
    if (cameFrom.size > 5000) break;
  }

  // Fallback to greedy path if A* fails; truncate to maxHex
  const greedy = generateHexPathSimple(from, to);
  return greedy.slice(0, Math.min(greedy.length, maxHex + 1));
}