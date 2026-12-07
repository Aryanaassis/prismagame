"use client";

import { createContext, useContext } from 'react';
import { Player, PlayerQuest, Recipe, Faction, PlayerFactionStatus, StrongholdClaim, NPC, InventoryItem, Item, AxialCoordinates, PlayerAction, Attribute, HarvestableResource, LogMessage, ChatMessage, Skill, Enemy, Companion, BuildingInstance } from '@/lib/types';

interface PlayerContextType {
  player: Player;
  updatePlayer: (updater: (draft: Player) => void) => void;
  setCurrentView: (view: Player['currentView']) => void;
  handleMoveToHex: (coords: AxialCoordinates) => void;
  handleMoveWithinRegion: (targetTile: AxialCoordinates) => void;
  handleLevelUp: (currentXp: number, xpGain: number, maxXp: number) => void;
  quests: PlayerQuest[];
  handleUpdateQuests: (action: 'accept' | 'complete', questId: string) => void;
  updateQuestProgress: (type: 'harvest' | 'craft' | 'defeat', targetId: string) => void;
  factions: Faction[];
  playerFactions: PlayerFactionStatus[];
  strongholds: StrongholdClaim[];
  handleCreateFaction: (name: string, tag: string) => void;
  handleJoinFaction: (factionId: string) => void;
  handleLeaveFaction: () => void;
  handleClaimStronghold: (strongholdId: string) => void;
  handleChallengeStronghold: (strongholdId: string) => void;
  handleContributeToBattle: (strongholdId: string) => void;
  updateFaction: (factionId: string, updates: Partial<Faction>) => void;
  updatePlayerFactionStatus: (playerId: string, updates: Partial<PlayerFactionStatus>) => void;
  updateStronghold: (strongholdId: string, updates: Partial<StrongholdClaim>) => void;
  handleEquipItem: (item: InventoryItem) => void;
  handleUnequipItem: (slot: keyof Player['equipment']) => void;
  handleMoveInventoryItem: (sourceIndex: number, targetIndex: number) => void;
  handleMoveItemToEquipment: (sourceIndex: number, slot: keyof Player['equipment']) => void;
  handleSplitInventoryItem: (sourceIndex: number, amount: number) => void;
  handleSortInventory: (strategy?: 'name' | 'type') => void;
  handleCraftItem: (recipe: Recipe) => void;
  // Receitas aprendidas
  isRecipeKnown: (recipeId: string) => boolean;
  learnRecipe: (recipeId: string) => void;
  handleStartHunting: (biome: 'forest' | 'plains' | 'mountain' | 'water' | 'desert') => void;
  handleStartHarvesting: (resource: HarvestableResource, onComplete: () => void) => void;
  handleCollectHerb: (tile: AxialCoordinates, herbId: string, onComplete?: () => void) => void;
  handleUseItem: (item: InventoryItem) => void;
  handleSpendAttributePoint: (stat: Attribute) => void;
  toggleSkillLock: (skillId: Skill['id']) => void;
  // Companions
  handleAddCompanion: (companion: Companion) => void;
  handleToggleCompanionStatus: (companionId: string) => void;
  handleCaptureNpc: (npc: NPC, regionId: string, tile: AxialCoordinates) => void;
  // Companion placement
  placedRegionCompanions: Record<string, Record<string, string>>; // regionId -> { "q,r": companionId }
  companionPlacement: { companionId: string } | null;
  startCompanionPlacement: (companionId: string) => void;
  cancelCompanionPlacement: () => void;
  placeCompanionAtPlayerTile: (companionId: string) => void;
  placeCompanionAtTile: (regionId: string, tile: AxialCoordinates) => void;
  recallCompanion: (companionId: string) => void;
  // Buildings
  placedRegionBuildings: Record<string, Record<string, BuildingInstance>>; // regionId -> { "q,r": BuildingInstance }
  placeBuildingAtTile: (regionId: string, tile: AxialCoordinates, templateId: string) => void;
  upgradeBuildingAtTile: (regionId: string, tile: AxialCoordinates) => void;
  availableStations: Record<string, number>;
  // Estradas: orientação de fundação (3) e segmento (6)
  roadBuildOrientation:
    | 'vertical'
    | 'diagUp'
    | 'diagDown'
    | 'segN'
    | 'segNE'
    | 'segSE'
    | 'segS'
    | 'segSW'
    | 'segNW';
  setRoadBuildOrientation: (
    orientation:
      | 'vertical'
      | 'diagUp'
      | 'diagDown'
      | 'segN'
      | 'segNE'
      | 'segSE'
      | 'segS'
      | 'segSW'
      | 'segNW'
  ) => void;
  finalizeRoadAtTile: (regionId: string, tile: AxialCoordinates) => void;
  // Destaque temporário de obstáculos para construção
  obstacleHighlights: Record<string, Record<string, number>>; // regionId -> { "q,r": expiresAt }
  highlightObstacles: (regionId: string, keys: string[], durationMs?: number) => void;
  logs: LogMessage[];
  addLog: (message: string) => void;
  chatMessages: ChatMessage[];
  addChatMessage: (message: ChatMessage) => void;
  handleSellItem: (item: InventoryItem, regionId: string) => void;
  items: Item[];
  updateItem: (item: Item) => void;
  enemies: Enemy[];
  updateEnemy: (enemy: Enemy) => void;
  // Admin: conceder item diretamente ao inventário
  grantAdminItem: (itemId: Item['id']) => void;
  // Dev: conceder qualquer item com quantidade específica
  grantItemQuantity: (itemId: Item['id'], quantity: number) => void;
  // Forced spawns on region tiles
  forcedRegionSpawns: Record<string, Record<string, string>>;
  spawnEnemyAtTile: (regionId: string, tile: AxialCoordinates, enemyId: string) => void;
  // Captured NPC tiles
  capturedRegionNpcTiles: Record<string, string[]>; // regionId -> ["q,r"]
  // Região: controle de inimigos removidos
  clearedRegionTiles: Record<string, string[]>; // regionId -> ["q,r"]
  markRegionTileCleared: (regionId: string, tile: AxialCoordinates) => void;
  lastEngagedRegionTile: { regionId: string; tile: AxialCoordinates } | null;
  setLastEngagedRegionTile: (regionId: string, tile: AxialCoordinates) => void;
  clearedRegionTilesAt: Record<string, Record<string, number>>; // regionId -> { "q,r": timestamp }
  // Sistema de movimento de entidades
  entityPositions: Record<string, Record<string, { entityId: string; type: 'npc' | 'enemy' }>>; // regionId -> { "q,r": { entityId, type } }
  initializeEntityPositions: (regionId: string, npcs: NPC[], enemies: Enemy[]) => void;
}

export const PlayerContext = createContext<PlayerContextType | undefined>(undefined);

export const usePlayer = () => {
  const context = useContext(PlayerContext);
  if (!context) {
    throw new Error('usePlayer must be used within a GameProvider');
  }
  return context;
};
