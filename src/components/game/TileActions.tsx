'use client';

import { Button } from '@/components/ui/button';
import type { CSSProperties, ReactNode } from 'react';
import { Axe, Crosshair, Hand, Map, Pickaxe, Store, Swords, UserSquare, Clock, ShieldCheck } from 'lucide-react';
import { AxialCoordinates, BiomeId, Enemy, HarvestableResource, NPC, Player } from '@/lib/types';
import { ENEMY_TIERS, HUNT_TABLES, mockBuildingTemplates } from '@/lib/data';
import { TileInfo } from './RegionGrid';
import { usePlayer } from '@/contexts/PlayerContext';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { getBiomeTTL } from './ttl';
import { getSpeedMultiplier } from '@/lib/player-speed';
import { getTerrainCost, getRoadMultiplier } from '@/components/game/movement';
import { Trees, Mountain, Leaf, Sword, Speech, ShoppingCart, UserPlus, Flame } from 'lucide-react';
import { getBiomeEnemies } from '@/lib/game-catalog';
import { evaluateReadiness, getReadinessTooltip } from '@/lib/gating';



interface TileActionsProps {
  player: Player;
  tileInfo: TileInfo;
  tileCoords: AxialCoordinates;
  onMove: (coords: AxialCoordinates) => void;
  onHarvest: (resource: HarvestableResource, coords: AxialCoordinates) => void;
  onAttack: () => void;
  onTrade: () => void;
  onTalk: () => void;
  onHunt: () => void;
  /** Test-only: force tooltip open for content visibility in JSDOM */
  forceTooltipOpen?: boolean;
  /** Optional extra actions/content injected by parent */
  children?: ReactNode;
}

const TileActions = ({ player, tileInfo, tileCoords, onMove, onHarvest, onAttack, onTrade, onTalk, onHunt, forceTooltipOpen = false, children }: TileActionsProps) => {
  const { handleClaimStronghold, handleChallengeStronghold, factions, enemies, clearedRegionTiles, clearedRegionTilesAt, placedRegionBuildings, items, roadBuildOrientation, setRoadBuildOrientation, finalizeRoadAtTile, upgradeBuildingAtTile } = usePlayer();
  const iconStyle: CSSProperties = { shapeRendering: 'crispEdges' };
  const isPlayerOnTile = player.position.q === tileCoords.q && player.position.r === tileCoords.r;

  const isFortress = tileInfo.isFortress;
  const regionId = `${player.worldPosition.q}_${player.worldPosition.r}`;
  const stronghold = player.strongholds.find(s => s.id === regionId);
  const isLeader = factions.find(f => f.id === player.factionId)?.leaderId === player.id;
  const canDoAction = player.hp.current > 0 && !player.currentAction;
  // Also gate actions while traveling
  const canInteract = canDoAction && !player.travel;
  // Evaluate readiness once per tile for harvest/hunt gating
  const readiness = evaluateReadiness(player, tileInfo.type as any);
  const readinessTip = getReadinessTooltip(readiness);
  const readinessBlocked = readiness.severity === 'block';


  if (!isPlayerOnTile) {
    const from = player.position;
    const to = tileCoords;
    const distanceRaw = Math.abs(from.q - to.q) + Math.abs(from.r - to.r);
    const terrainCostRaw = getTerrainCost(tileInfo.type);
    const roadMultiplierRaw = getRoadMultiplier(tileInfo);
    const speedMultiplierRaw = getSpeedMultiplier(player);

    const safe = (n: number | undefined | null, def = 1) => (Number.isFinite(n as number) ? (n as number) : def);
    const distance = safe(distanceRaw, 0);
    const terrainCost = safe(terrainCostRaw, 1);
    const roadMultiplier = safe(roadMultiplierRaw, 1);
    const speedMultiplier = safe(speedMultiplierRaw, 1);

    const denom = Math.max(1, speedMultiplier * roadMultiplier);
    const moveDurationSeconds = distance === 0 ? 0 : (distance * terrainCost) / denom; // 1s por tile base, com guardas
    const moveDurationLabel = Number.isFinite(moveDurationSeconds) ? moveDurationSeconds.toFixed(1) : '—';

    return (
        <div className="flex flex-col gap-2 p-2 items-center">
            <p className="text-xs text-accent flex items-center justify-center gap-1">
                <Clock size={12}/> {moveDurationLabel}s travel
            </p>
            <Button size="sm" onClick={() => onMove(tileCoords)} disabled={!canInteract}><Map className="mr-2" style={iconStyle} /> Move Here</Button>
            {children}
        </div>
    );
  }
  
  const harvestables: HarvestableResource[] = ['wood', 'stone', 'berries', 'iron-ore', 'cactus-fiber', 'sandstone', 'kelp', 'fish', 'wheat', 'coal', 'froststeel-ore'];
  const availableResources = tileInfo.resources.filter(res => harvestables.includes(res as HarvestableResource)) as HarvestableResource[];
  // Bloqueia hunting em tiles em cooldown de respawn (pós-derrota)
  const key = `${tileCoords.q},${tileCoords.r}`;
  const clearedAt = clearedRegionTilesAt?.[regionId]?.[key] ?? 0;
  const ttl = getBiomeTTL(tileInfo.type as BiomeId);
  const age = Date.now() - clearedAt;
  const isClearedActive = (clearedRegionTiles?.[regionId] || []).includes(key) && age < ttl;
  const canHunt = !!HUNT_TABLES[tileInfo.type as BiomeId] && !tileInfo.enemy && !tileInfo.npc && !isClearedActive;
  // Construções posicionadas
  const existingBuilding = (placedRegionBuildings?.[regionId] || {})[key];

  // Get tier from shared config
  const getEnemyTier = (enemyId?: string): number | null => {
    if (!enemyId) return null;
    return ENEMY_TIERS[enemyId] ?? null;
  };

  const formatEnemyTooltip = (enemy?: Enemy): string => {
    if (!enemy) return '';
    const { hp, attack, defense, rewards } = enemy;
    const exp = rewards?.exp ?? 0;
    const gold = rewards?.gold ?? 0;
    return `HP ${hp} | ATK ${attack} | DEF ${defense} | EXP ${exp} | Gold ${gold}`;
  };

  const tierBadgeClass = (tier?: number): string => {
    switch (tier) {
      case 2:
        return 'bg-green-100 text-green-800 border border-green-200';
      case 3:
        return 'bg-blue-100 text-blue-800 border border-blue-200';
      case 4:
        return 'bg-purple-100 text-purple-800 border border-purple-200';
      case 5:
        return 'bg-red-100 text-red-800 border border-red-200';
      case 6:
        return 'bg-amber-100 text-amber-800 border border-amber-200';
      default:
        return 'bg-muted';
    }
  };

  const getHuntTable = (baseType: TileInfo['baseType']): { enemy?: Enemy; chance: number }[] => {
    switch (baseType as string) {
      case 'forest': {
        const goblin = enemies.find(e => e.id === 'goblin');
        const wolf = enemies.find(e => e.id === 'wolf');
        const boar = enemies.find(e => e.id === 'boar');
        const bee = enemies.find(e => e.id === 'giant-bee');
        const spider = enemies.find(e => e.id === 'giant-spider');
        const owlbear = enemies.find(e => e.id === 'owlbear');
        return [
          { enemy: goblin, chance: 40 },
          { enemy: wolf, chance: 25 },
          { enemy: boar, chance: 15 },
          { enemy: bee, chance: 10 },
          { enemy: spider, chance: 7 },
          { enemy: owlbear, chance: 3 },
        ];
      }
      case 'plains': {
        const goblin = enemies.find(e => e.id === 'goblin');
        const wolf = enemies.find(e => e.id === 'wolf');
        const boar = enemies.find(e => e.id === 'boar');
        return [
          { enemy: goblin, chance: 50 },
          { enemy: wolf, chance: 30 },
          { enemy: boar, chance: 20 },
        ];
      }
      case 'mountain': {
        const goblin = enemies.find(e => e.id === 'goblin');
        const frostWolf = enemies.find(e => e.id === 'frost-wolf');
        const golem = enemies.find(e => e.id === 'rock-golem');
        const basilisk = enemies.find(e => e.id === 'basilisk');
        const glacialGolem = enemies.find(e => e.id === 'glacial-golem');
        return [
          { enemy: goblin, chance: 50 },
          { enemy: frostWolf, chance: 25 },
          { enemy: golem, chance: 15 },
          { enemy: basilisk, chance: 7 },
          { enemy: glacialGolem, chance: 3 },
        ];
      }
      case 'water': {
        const piranha = enemies.find(e => e.id === 'piranha');
        const serpent = enemies.find(e => e.id === 'water-serpent');
        return [
          { enemy: piranha, chance: 80 },
          { enemy: serpent, chance: 20 },
        ];
      }
      case 'desert': {
        const scorpion = enemies.find(e => e.id === 'dune-scorpion');
        const beetle = enemies.find(e => e.id === 'desert-beetle');
        const elemental = enemies.find(e => e.id === 'obsidian-elemental');
        return [
          { enemy: scorpion, chance: 70 },
          { enemy: beetle, chance: 22 },
          { enemy: elemental, chance: 8 },
        ];
      }
      case 'swamp': {
        const spider = enemies.find(e => e.id === 'giant-spider');
        const goblin = enemies.find(e => e.id === 'goblin');
        const boar = enemies.find(e => e.id === 'boar');
        return [
          { enemy: spider, chance: 50 },
          { enemy: goblin, chance: 30 },
          { enemy: boar, chance: 20 },
        ];
      }
      default:
        return [];
    }
  };

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-2">
       {/* Ação prioritária: finalizar fundação de estrada, quando existir */}
       {existingBuilding?.templateId === 'road-foundation' && (
         <div className="p-2 border rounded bg-amber-50/40">
           <div className="flex items-center justify-between">
             <p className="text-[11px]">Fundação de estrada pronta para finalizar.</p>
             <Button size="sm" variant="default" onClick={() => finalizeRoadAtTile(regionId, tileCoords)} disabled={!canInteract}>Finalizar estrada</Button>
           </div>
         </div>
       )}
       {existingBuilding && (() => {
         const tmpl = mockBuildingTemplates.find(t => t.id === existingBuilding.templateId);
         const stationId = tmpl?.provides?.stationId;
         const currentTier = existingBuilding.tier ?? tmpl?.provides?.tier ?? 1;
         const maxTier = 3;
         const nextTier = Math.min(currentTier + 1, maxTier);
         const costTable: Record<string, Record<number, number>> = {
           smelter: { 2: 200, 3: 600 },
           forge: { 2: 250, 3: 750 },
           kitchen: { 2: 150, 3: 450 },
         };
         const defaultCosts: Record<number, number> = { 2: 200, 3: 600 };
         const goldCost = stationId ? (costTable[stationId] || defaultCosts)[nextTier] ?? defaultCosts[nextTier] : undefined;
         const canUpgrade = canInteract && !isFortress && stationId && stationId !== 'road' && currentTier < maxTier;
         if (!stationId || stationId === 'road') return null;
         return (
           <div className="p-2 border rounded bg-blue-50/40">
             <div className="flex items-center justify-between">
               <p className="text-[11px]">{tmpl?.name} • Tier {currentTier}</p>
               <Button size="sm" variant="secondary" onClick={() => upgradeBuildingAtTile(regionId, tileCoords)} disabled={!canUpgrade}>
                 Melhorar para T{nextTier}{goldCost ? ` (${goldCost}g)` : ''}
               </Button>
             </div>
           </div>
         );
       })()}
       {isFortress && isLeader && !stronghold?.factionId && (
         <Button size="sm" variant="secondary" onClick={() => handleClaimStronghold(regionId)} disabled={!canInteract}>
             <ShieldCheck className="mr-2"/> Claim Fortress
         </Button>
       )}
        {isFortress && isLeader && stronghold?.factionId && stronghold.factionId !== player.factionId && !stronghold.battle && (
         <Button size="sm" variant="destructive" onClick={() => handleChallengeStronghold(regionId)} disabled={!canInteract}>
             <Swords className="mr-2"/> Challenge Fortress
         </Button>
       )}
       {tileInfo.npc && tileInfo.npc.profession === 'Merchant' && <Button size="sm" variant="secondary" onClick={onTrade} disabled={!canInteract}><Store className="mr-2" style={iconStyle} />Trade</Button>}
       {tileInfo.npc && tileInfo.npc.profession !== 'Merchant' && <Button size="sm" variant="secondary" onClick={onTalk} disabled={!canInteract}><UserSquare className="mr-2" style={iconStyle} />Talk</Button>}
       {tileInfo.enemy && <Button size="sm" variant="destructive" onClick={onAttack} disabled={!canInteract}><Swords className="mr-2" style={iconStyle} />Attack</Button>}
       {Array.from(new Set(availableResources)).map((res) => {
         const isMining = ['stone', 'iron-ore', 'coal', 'sandstone', 'froststeel-ore'].includes(res);
         const isChop = res === 'wood';
         const label = isMining ? 'Mine' : isChop ? 'Chop' : 'Forage';
         const Icon = isMining ? Pickaxe : isChop ? Axe : Hand;
         const harvestBlocked = readinessBlocked;
         return (
           <Tooltip key={res} open={forceTooltipOpen}>
             <TooltipTrigger asChild>
               <Button size="sm" variant="secondary" onClick={() => onHarvest(res, tileCoords)} disabled={!canInteract || harvestBlocked}>
                 <Icon className="mr-2" style={iconStyle} />{label}
               </Button>
             </TooltipTrigger>
             {harvestBlocked ? (
               <TooltipContent side="top" align="center" className="max-w-[260px]">
                 <div className="text-xs">{readinessTip}</div>
               </TooltipContent>
             ) : null}
           </Tooltip>
         );
       })}
       {canHunt && (
         <Tooltip open={forceTooltipOpen}>
           <TooltipTrigger asChild>
             <Button size="sm" variant="secondary" onClick={onHunt} disabled={!canInteract || readinessBlocked}><Crosshair className="mr-2" style={iconStyle} />Hunt</Button>
           </TooltipTrigger>
           {readinessBlocked ? (
             <TooltipContent side="top" align="center" className="max-w-[260px]">
               <div className="text-xs">{readinessTip}</div>
             </TooltipContent>
           ) : null}
         </Tooltip>
       )}
       {canHunt && (
         <div className="text-xs text-muted-foreground p-2 border rounded">
           <p className="font-semibold mb-1">Possible creatures</p>
          <TooltipProvider>
           <ul className="space-y-1">
             {(
               HUNT_TABLES[tileInfo.type as BiomeId]
                 .map(({ id, chance }) => ({
                   enemy: enemies.find(e => e.id === id),
                   chance,
                 }))
                 .sort((a, b) => {
                   const ta = getEnemyTier(a.enemy?.id) ?? 0;
                   const tb = getEnemyTier(b.enemy?.id) ?? 0;
                   if (ta !== tb) return ta - tb;
                   return (a.enemy?.name || '').localeCompare(b.enemy?.name || '');
                 })
             ).map((entry, idx) => (
               <Tooltip key={idx} open={forceTooltipOpen}>
                 <TooltipTrigger asChild>
                   <li
                     className="flex justify-between"
                     title={formatEnemyTooltip(entry.enemy)}
                     data-enemy-id={entry.enemy?.id || undefined}
                   >
                     <span className="flex items-center gap-2">
                       <span>{entry.enemy?.name || 'Unknown'}</span>
                       {(() => {
                         const tier = getEnemyTier(entry.enemy?.id);
                         return tier ? (
                           <span className={`px-1 rounded text-[10px] ${tierBadgeClass(tier)}`}>Tier {tier}</span>
                         ) : null;
                       })()}
                     </span>
                     <span>{entry.chance}%</span>
                   </li>
                 </TooltipTrigger>
                 <TooltipContent
                   side="top"
                   align="center"
                   className="w-64"
                   data-enemy-id={entry.enemy?.id ? `${entry.enemy.id}-tooltip` : undefined}
                 >
                   <div className="space-y-1">
                     <div className="text-xs">
                       {formatEnemyTooltip(entry.enemy)}
                     </div>
                     {entry.enemy?.weaknesses && entry.enemy.weaknesses.length > 0 && (
                       <div className="text-[10px] flex flex-wrap items-center gap-1">
                         <span className="font-semibold">Weak:</span>
                         {entry.enemy.weaknesses.map((w: string) => (
                           <span key={w} className="px-1 rounded border bg-amber-50 text-amber-800 border-amber-200">{w}</span>
                         ))}
                       </div>
                     )}
                     {entry.enemy?.resistances && entry.enemy.resistances.length > 0 && (
                       <div className="text-[10px] flex flex-wrap items-center gap-1">
                         <span className="font-semibold">Resist:</span>
                         {entry.enemy.resistances.map((r: string) => (
                           <span key={r} className="px-1 rounded border bg-blue-50 text-blue-800 border-blue-200">{r}</span>
                         ))}
                       </div>
                     )}
                   </div>
                 </TooltipContent>
               </Tooltip>
             ))}
           </ul>
          </TooltipProvider>
         </div>
       )}


       {!tileInfo.enemy && availableResources.length === 0 && !tileInfo.npc && !canHunt && !isFortress && !children &&(
           <div className="text-center text-muted-foreground text-xs p-2">
               <p>Nothing to do here.</p>
           </div>
       )}
       {children}
        {player.currentAction && (
            <div className="text-center text-accent text-xs p-2 animate-pulse">
              <p>Busy: {player.currentAction.type}{player.currentAction.type === 'hunting' && player.currentAction.targetEnemyId ? ` (${enemies.find(e => e.id === player.currentAction?.targetEnemyId)?.name || 'creature'})` : ''}</p>
           </div>
        )}
      </div>
    </TooltipProvider>
   );
 };

export default TileActions;
