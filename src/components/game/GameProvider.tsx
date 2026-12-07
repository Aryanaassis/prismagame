
'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { produce } from 'immer';
import { useToast } from '@/hooks/use-toast';
import { Player, InventoryItem, Recipe, Quest, PlayerQuest, Faction, PlayerFactionStatus, StrongholdClaim, Item, AxialCoordinates, PlayerAction, Attribute, PlayerActionType, HarvestableResource, LogMessage, ChatMessage, Skill, PlayerTravelState, EntryPoint, Enemy, NPC, Battle, Companion, BuildingInstance } from '@/lib/types';
import { mockPlayer, mockItems as initialMockItems, mockRecipes, mockQuests, mockFactions, mockPlayerFactions, mockStrongholdClaims, mockEnemies as initialMockEnemies, HUNT_TABLES, mockNPCs, mockBuildingTemplates } from '@/lib/data';
import { PlayerContext } from '@/contexts/PlayerContext';
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { PanelLeft } from "lucide-react";
import PlayerProfilePanel from "@/components/game/PlayerProfilePanel";
import StatsPanel from "@/components/game/StatsPanel";
import QuestsPanel from "@/components/game/QuestsPanel";
import SkillsPanel from "@/components/game/SkillsPanel";
import { ScrollArea } from '../ui/scroll-area';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../ui/accordion';
import { getTileInfo, BiomeType } from './GameView';
import { getRegionTileInfo } from '@/components/game/RegionGrid';
import { getBiomeTTL } from './ttl';
import { getSpeedMultiplier } from '@/lib/player-speed';
import { getWorldTimePerHexMinutes } from '@/components/game/movement';
import { SELLING_CONFIG, calculateSellBreakdown } from '@/lib/economy';
import { evaluateReadiness } from '@/lib/gating';
import { trackEvent } from '@/lib/telemetry';
import { ROAD_CONFIG, computeRoadLineTiles, neighborsForFoundation, toRoadLineOrientation } from '@/lib/road-utils';

const initialChatMessages: ChatMessage[] = [
    { sender: 'System', text: 'Welcome to Prismma Eternal!', color: 'text-yellow-400' },
    { sender: 'Elara', text: 'Anyone want to group up for the Spider Queen?', color: 'text-blue-300' },
];

const MAINTENANCE_COST_PER_TERRITORY = 250;
const MAINTENANCE_INTERVAL = 5 * 60 * 1000; // 5 minutes for testing
const BASE_MARKET_TAX_RATE = SELLING_CONFIG.MARKET_TAX_RATE; // centralizado em SELLING_CONFIG
const ROAD_FOUNDATION_TTL_MS = ROAD_CONFIG.foundationTTL; // 15 dias

// Helper: safe stringify with cycle & DOM guards
const safeStringify = (value: any) => {
  const seen = new WeakSet();
  return JSON.stringify(value, (key, val) => {
    if (typeof val === 'object' && val !== null) {
      const isDom = (typeof window !== 'undefined') && (val as any)?.nodeType && (val as any)?.nodeName;
      if (isDom) {
        try {
          return `[DOM:${(val as any).nodeName}]`;
        } catch (_) {
          return '[DOM]';
        }
      }
      if (seen.has(val)) return '[Circular]';
      seen.add(val);
    }
    if (typeof val === 'function') return undefined;
    return val;
  });
};

const safeSetItem = (key: string, value: any) => {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, safeStringify(value));
  } catch (err: any) {
    const isQuota = err && (err.name === 'QuotaExceededError' || err.code === 22);
    if (isQuota) {
      try {
        const evictKeys = [
          'entityPositions',
          'placedRegionBuildings',
          'forcedRegionSpawns',
          'clearedRegionTiles',
          'clearedRegionTilesAt',
          'enemiesState',
          'itemsState',
          'strongholdsState',
          'factionsState',
        ];
        for (const k of evictKeys) {
          try { window.localStorage.removeItem(k); } catch (_) {}
        }
        window.localStorage.setItem(key, safeStringify(value));
        return;
      } catch (_) {
        try {
          window.sessionStorage.setItem(key, safeStringify(value));
        } catch (_) {}
      }
      return; // swallow quota errors to avoid crashing UI
    }
    // swallow other errors silently to prevent noisy dev overlay
  }
};

// Upgrades de construção: limites e custos por estação
const BUILDING_UPGRADE_MAX_TIER = 3;
const DEFAULT_UPGRADE_COSTS: Record<number, number> = { 2: 200, 3: 600 };
const BUILDING_UPGRADE_COSTS: Record<string, Record<number, number>> = {
  smelter: { 2: 200, 3: 600 },
  forge: { 2: 250, 3: 750 },
  kitchen: { 2: 150, 3: 450 },
};

export const GameProvider = ({ children }: { children: React.ReactNode }) => {
  const [player, setPlayer] = useState<Player>(mockPlayer);
  const [quests, setQuests] = useState<PlayerQuest[]>([]);
  const { toast } = useToast();
  const [factions, setFactions] = useState<Faction[]>(mockFactions);
  const [playerFactions, setPlayerFactions] = useState<PlayerFactionStatus[]>(mockPlayerFactions);
  const [strongholds, setStrongholds] = useState<StrongholdClaim[]>(mockStrongholdClaims);
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initialChatMessages);
  
  // Game Data State
  const [items, setItems] = useState<Item[]>(initialMockItems);
  const [enemies, setEnemies] = useState<Enemy[]>(initialMockEnemies);
  // Region cleared tiles (remove enemy icon after victory)
  const [clearedRegionTiles, setClearedRegionTiles] = useState<Record<string, string[]>>({});
  const [lastEngagedRegionTile, setLastEngagedRegionTileState] = useState<{ regionId: string; tile: AxialCoordinates } | null>(null);
  const [clearedRegionTilesAt, setClearedRegionTilesAt] = useState<Record<string, Record<string, number>>>({});
  // Forced spawns per region tile: regionId -> { "q,r": enemyId }
  const [forcedRegionSpawns, setForcedRegionSpawns] = useState<Record<string, Record<string, string>>>({});
  // Captured NPC tiles: regionId -> ["q,r"] (NPC removed from tile after capture)
  const [capturedRegionNpcTiles, setCapturedRegionNpcTiles] = useState<Record<string, string[]>>({});
  // Placed companions on region tiles: regionId -> { "q,r": companionId }
  const [placedRegionCompanions, setPlacedRegionCompanions] = useState<Record<string, Record<string, string>>>({});
  // Ephemeral placement mode state
  const [companionPlacement, setCompanionPlacement] = useState<{ companionId: string } | null>(null);
  // Placed buildings on region tiles: regionId -> { "q,r": BuildingInstance }
  const [placedRegionBuildings, setPlacedRegionBuildings] = useState<Record<string, Record<string, BuildingInstance>>>({});
  // Orientação atual para construção de estrada (completa: 3, segmento: 6)
  const [roadBuildOrientation, setRoadBuildOrientation] = useState<
    | 'vertical'
    | 'diagUp'
    | 'diagDown'
    | 'segN'
    | 'segNE'
    | 'segSE'
    | 'segS'
    | 'segSW'
    | 'segNW'
  >('vertical');
  // Destaques temporários de obstáculos: regionId -> { "q,r": expiresAt }
  const [obstacleHighlights, setObstacleHighlights] = useState<Record<string, Record<string, number>>>({});

  // Posições dinâmicas de NPCs e criaturas: regionId -> { "q,r": { entityId, type } }
  const [entityPositions, setEntityPositions] = useState<Record<string, Record<string, { entityId: string; type: 'npc' | 'enemy' }>>>({});
  
  // Hidratar sprites do servidor no localStorage na montagem do app
  useEffect(() => {
    const hydrateFromServer = async () => {
      try {
        const res = await fetch('/api/user-sprites');
        const json = await res.json();
        if (json?.ok && json?.sprites) {
          const index = json.sprites as Record<string, { imageData: string; filePath?: string }>;
          Object.entries(index).forEach(([id, entry]) => {
            if (entry?.imageData) {
              window.localStorage.setItem(`sprite-${id}`, entry.imageData);
            }
          });
        }
      } catch (e) {
        // Ambiente dev pode não ter API configurada
      }
    };
    hydrateFromServer();
  }, []);
  
  const highlightObstacles = React.useCallback((regionId: string, keys: string[], durationMs: number = 1500) => {
    setObstacleHighlights(prev => {
      const bucket = { ...(prev[regionId] || {}) };
      const expiresAt = Date.now() + durationMs;
      for (const k of keys) bucket[k] = expiresAt;
      return { ...prev, [regionId]: bucket };
    });
    // Cleanup após expiração para evitar acúmulo
    setTimeout(() => {
      setObstacleHighlights(prev => {
        const bucket = { ...(prev[regionId] || {}) };
        const now = Date.now();
        let changed = false;
        for (const k of keys) {
          if (bucket[k] && bucket[k] <= now) { delete bucket[k]; changed = true; }
        }
        const next = { ...prev, [regionId]: bucket };
        if (Object.keys(bucket).length === 0) { delete next[regionId]; }
        return changed ? next : prev;
      });
    }, durationMs + 50);
  }, []);


  // Load state from localStorage on initial client-side mount
  useEffect(() => {
    try {
      const savedPlayer = window.localStorage.getItem('playerState');
      if (savedPlayer) {
        const parsed = JSON.parse(savedPlayer);
        // Migration/fallback: ensure known recipes are present to avoid empty crafting tab
        if (!Array.isArray(parsed.knownRecipeIds) || parsed.knownRecipeIds.length === 0) {
          parsed.knownRecipeIds = Array.isArray(parsed.knownRecipeIds) && parsed.knownRecipeIds.length > 0
            ? parsed.knownRecipeIds
            : (mockPlayer.knownRecipeIds || []);
        }
        setPlayer(parsed);
      }
      
      const savedFactions = window.localStorage.getItem('factionsState');
      if (savedFactions) setFactions(JSON.parse(savedFactions));
      
      const savedStrongholds = window.localStorage.getItem('strongholdsState');
      if (savedStrongholds) setStrongholds(JSON.parse(savedStrongholds));
      
      const savedItems = window.localStorage.getItem('itemsState');
      if (savedItems) {
        const parsedItems: Item[] = JSON.parse(savedItems);
        // Migração: garantir que novos itens do catálogo padrão existam
        const existingIds = new Set(parsedItems.map(i => i.id));
        const missingFromSaved = initialMockItems.filter(i => !existingIds.has(i.id));
        const mergedItems = parsedItems.concat(missingFromSaved);
        setItems(mergedItems);
      }

      const savedEnemies = window.localStorage.getItem('enemiesState');
      if (savedEnemies) setEnemies(JSON.parse(savedEnemies));

      const savedCleared = window.localStorage.getItem('clearedRegionTiles');
      if (savedCleared) setClearedRegionTiles(JSON.parse(savedCleared));

      const savedLastEngaged = window.localStorage.getItem('lastEngagedRegionTile');
      if (savedLastEngaged) setLastEngagedRegionTileState(JSON.parse(savedLastEngaged));
      const savedClearedAt = window.localStorage.getItem('clearedRegionTilesAt');
      if (savedClearedAt) setClearedRegionTilesAt(JSON.parse(savedClearedAt));

      const savedForcedSpawns = window.localStorage.getItem('forcedRegionSpawns');
      if (savedForcedSpawns) setForcedRegionSpawns(JSON.parse(savedForcedSpawns));

      const savedCapturedNpcTiles = window.localStorage.getItem('capturedRegionNpcTiles');
      if (savedCapturedNpcTiles) setCapturedRegionNpcTiles(JSON.parse(savedCapturedNpcTiles));

      const savedPlacedCompanions = window.localStorage.getItem('placedRegionCompanions');
      if (savedPlacedCompanions) setPlacedRegionCompanions(JSON.parse(savedPlacedCompanions));

      const savedPlacedBuildings = window.localStorage.getItem('placedRegionBuildings');
      if (savedPlacedBuildings) setPlacedRegionBuildings(JSON.parse(savedPlacedBuildings));

      const savedEntityPositions = window.localStorage.getItem('entityPositions');
      if (savedEntityPositions) setEntityPositions(JSON.parse(savedEntityPositions));

    } catch (error) {
      console.error("Failed to parse state from localStorage", error);
    }

    // Dev/testing: grant 9 road foundation kits once to help testing road building
    try {
      const grantKey = 'dev:grantedRoadKits9';
      const alreadyGranted = window.localStorage.getItem(grantKey);
      if (!alreadyGranted) {
        const roadKitId = 'kit-road-foundation';
        updatePlayer(draft => {
          const existing = draft.inventory.find(i => i.id === roadKitId);
          if (existing) existing.quantity += 9;
          else draft.inventory.push({ id: roadKitId, quantity: 9 });
        });
        window.localStorage.setItem(grantKey, String(Date.now()));
        toast({ title: 'Kits de estrada concedidos', description: 'Fornecidos 9x Fundação de Estrada para testes.' });
        addLog('Admin concedeu 9x <strong>Kit: Fundação de Estrada</strong> para testes.');
      }
    } catch (e) {
      // swallow
    }

    // Dev/testing: grant 12 road segment kits once to help testing segment building
    try {
      const grantKeySeg = 'dev:grantedRoadSegmentKits12';
      const alreadyGrantedSeg = window.localStorage.getItem(grantKeySeg);
      if (!alreadyGrantedSeg) {
        const roadSegKitId = 'kit-road-segment';
        updatePlayer(draft => {
          const existing = draft.inventory.find(i => i.id === roadSegKitId);
          if (existing) existing.quantity += 12;
          else draft.inventory.push({ id: roadSegKitId, quantity: 12 });
        });
        window.localStorage.setItem(grantKeySeg, String(Date.now()));
        toast({ title: 'Kits de segmento concedidos', description: 'Fornecidos 12x Segmento de Estrada para testes.' });
        addLog('Admin concedeu 12x <strong>Kit: Segmento de Estrada</strong> para testes.');
      }
    } catch (e) {
      // swallow
    }

    // Dev/testing: grant 1 instant road creator once to help testing instant roads
    try {
      const grantKeyInstant = 'dev:grantedRoadCreatorInstant1';
      const alreadyGrantedInstant = window.localStorage.getItem(grantKeyInstant);
      if (!alreadyGrantedInstant) {
        const instantId = 'road-creator-instant';
        updatePlayer(draft => {
          const existing = draft.inventory.find(i => i.id === instantId);
          if (existing) existing.quantity += 1;
          else draft.inventory.push({ id: instantId, quantity: 1 });
        });
        window.localStorage.setItem(grantKeyInstant, String(Date.now()));
        toast({ title: 'Criador Instantâneo concedido', description: 'Você recebeu 1x Criador Instantâneo de Estradas para testes.' });
        addLog('Admin concedeu 1x <strong>Criador Instantâneo de Estradas</strong> para testes.');
      }
    } catch (e) {
      // swallow
    }
  }, []);


  // Save state to localStorage on every change
  useEffect(() => {
    if (typeof window !== 'undefined') {
        // Prune expirados de tiles limpos antes de persistir usando TTL por bioma
        const now = Date.now();
        let prunedTiles: Record<string, string[]> = {};
        let prunedAt: Record<string, Record<string, number>> = {};
        let changed = false;

        Object.keys(clearedRegionTiles).forEach(regionId => {
          const keys = clearedRegionTiles[regionId] || [];
          const bucket = clearedRegionTilesAt[regionId] || {};
          // Deriva TTL por bioma a partir do regionId (q_r)
          const [qStr, rStr] = regionId.split('_');
          const q = Number(qStr);
          const r = Number(rStr);
          const biome = getTileInfo(q, r, strongholds).type;
          const ttl = getBiomeTTL(biome);
          const kept = keys.filter(k => (now - (bucket[k] || 0)) < ttl);
          prunedTiles[regionId] = kept;
          const keptAt: Record<string, number> = {};
          kept.forEach(k => { keptAt[k] = bucket[k]; });
          prunedAt[regionId] = keptAt;
          if (kept.length !== keys.length) changed = true;
        });

        // Remove regiões vazias
        Object.keys(prunedTiles).forEach(regionId => {
          if ((prunedTiles[regionId] || []).length === 0) {
            delete prunedTiles[regionId];
            delete prunedAt[regionId];
            changed = true;
          }
        });

        if (changed) {
          setClearedRegionTiles(prunedTiles);
          setClearedRegionTilesAt(prunedAt);
        }

        // Prune fundações de estrada expiradas (não finalizadas por 15 dias)
        let prunedBuildings: Record<string, Record<string, BuildingInstance>> = {};
        let buildingsChanged = false;
        Object.keys(placedRegionBuildings).forEach(regionId => {
          const bucket = placedRegionBuildings[regionId] || {};
          const nextBucket: Record<string, BuildingInstance> = {};
          Object.keys(bucket).forEach(key => {
            const b = bucket[key];
            if (b?.templateId === 'road-foundation') {
              const placedAt = (b as any).placedAt || (b as any).createdAt || 0;
              if (placedAt && (now - placedAt) >= ROAD_FOUNDATION_TTL_MS) {
                buildingsChanged = true; // drop expired foundation
                return;
              }
            }
            nextBucket[key] = b;
          });
          if (Object.keys(nextBucket).length > 0) {
            prunedBuildings[regionId] = nextBucket;
          } else if (Object.keys(bucket).length > 0) {
            buildingsChanged = true; // region emptied
          }
        });
        if (buildingsChanged) {
          setPlacedRegionBuildings(prunedBuildings);
        }

        safeSetItem('playerState', player);
        safeSetItem('factionsState', factions);
        safeSetItem('strongholdsState', strongholds);
        safeSetItem('itemsState', items);
        safeSetItem('enemiesState', enemies);
        safeSetItem('clearedRegionTiles', changed ? prunedTiles : clearedRegionTiles);
        safeSetItem('lastEngagedRegionTile', lastEngagedRegionTile);
        safeSetItem('clearedRegionTilesAt', changed ? prunedAt : clearedRegionTilesAt);
        safeSetItem('forcedRegionSpawns', forcedRegionSpawns);
        safeSetItem('capturedRegionNpcTiles', capturedRegionNpcTiles);
        safeSetItem('placedRegionCompanions', placedRegionCompanions);
        safeSetItem('placedRegionBuildings', buildingsChanged ? prunedBuildings : placedRegionBuildings);
        safeSetItem('entityPositions', entityPositions);
    }
  }, [player, factions, strongholds, items, enemies, clearedRegionTiles, lastEngagedRegionTile, clearedRegionTilesAt, forcedRegionSpawns, capturedRegionNpcTiles, placedRegionCompanions, placedRegionBuildings, entityPositions]);

  const addLog = React.useCallback((message: string) => {
    const time = new Date().toLocaleTimeString('en-US', { hour12: false });
    setLogs(prevLogs => [{ time, message },...prevLogs, ]);
  }, []);
  
  const updatePlayer = React.useCallback((updater: (draft: Player) => void) => {
    // Garantir que a base do produce nunca seja indefinida
    setPlayer(prev => produce(prev ?? mockPlayer, updater));
  }, []);
  
  const updateItem = React.useCallback((itemData: Item) => {
    setItems(prev => produce(prev, draft => {
      const index = draft.findIndex(i => i.id === itemData.id);
      if (index > -1) {
          draft[index] = itemData;
      } else {
          draft.push(itemData);
      }
    }));
  }, []);

  const updateEnemy = React.useCallback((enemyData: Enemy) => {
    setEnemies(prev => produce(prev, draft => {
      const index = draft.findIndex(e => e.id === enemyData.id);
      if (index > -1) {
          draft[index] = enemyData;
      } else {
          draft.push(enemyData);
      }
    }));
  }, []);
  
  // Territory Maintenance Effect
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      
      setFactions(prev => produce(prev, draftFactions => {
        draftFactions.forEach(faction => {
          if (!faction.id) return; // Skip if faction has no ID
          
          const territories = strongholds.filter(s => s.factionId === faction.id);
          if (territories.length === 0) {
            faction.lastMaintenanceCheck = now;
            return;
          }

          const lastCheck = faction.lastMaintenanceCheck || 0;
          if (now - lastCheck > MAINTENANCE_INTERVAL) {
            const totalCost = territories.length * MAINTENANCE_COST_PER_TERRITORY;

            if (faction.treasury >= totalCost) {
              faction.treasury -= totalCost;
              faction.lastMaintenanceCheck = now;
              const message = `Facção ${faction.name} pagou ${totalCost} de ouro em custos de manutenção do território.`;
              setTimeout(() => {
                addLog(message);
                toast({ title: "Manutenção Paga", description: message });
              }, 0);
            } else {
              const message = `A facção ${faction.name} faliu e perdeu todos os seus territórios por não conseguir pagar ${totalCost} de ouro em manutenção!`;
              setTimeout(() => {
                addLog(`<span class="text-destructive font-bold">${message}</span>`);
                toast({ variant: 'destructive', title: "Facção em Colapso!", description: message });
              }, 0);
              
              // Handle territory loss in the strongholds state update below
              setStrongholds(prevStrongholds => produce(prevStrongholds, draftStrongholds => {
                draftStrongholds.forEach(stronghold => {
                  if (stronghold.factionId === faction.id) {
                    stronghold.factionId = null;
                  }
                });
              }));
              
              faction.lastMaintenanceCheck = now; // Update check time to prevent spam
            }
          }
        });
      }));
    }, MAINTENANCE_INTERVAL); // Check every interval

    return () => clearInterval(interval);
  }, [strongholds, toast, addLog]);

  // Sistema de movimento aleatório para NPCs e criaturas
  useEffect(() => {
    const moveEntities = () => {
      setEntityPositions(prev => {
        const next = { ...prev };
        let changed = false;

        Object.keys(next).forEach(regionId => {
          const regionEntities = next[regionId];
          if (!regionEntities) return;

          const [qStr, rStr] = regionId.split('_');
          const regionQ = Number(qStr);
          const regionR = Number(rStr);
          const biome = getTileInfo(regionQ, regionR, strongholds).type as BiomeType;
          const fortressCoords = { q: 8, r: 8 };

          Object.keys(regionEntities).forEach(key => {
            // 50% de chance de mover a cada ciclo
            if (Math.random() < 0.5) return;

            const entity = regionEntities[key];
            if (!entity) return;

            const [currentQ, currentR] = key.split(',').map(Number);
            
            // Direções possíveis (vizinhos adjacentes em coordenadas hexagonais)
            const directions = [
              { q: 1, r: 0 },   // direita
              { q: 1, r: -1 },  // direita-cima
              { q: 0, r: -1 },  // cima
              { q: -1, r: 0 },  // esquerda
              { q: -1, r: 1 },  // esquerda-baixo
              { q: 0, r: 1 },   // baixo
            ];

            // Embaralhar direções para movimento aleatório
            const shuffledDirections = [...directions].sort(() => Math.random() - 0.5);

            for (const dir of shuffledDirections) {
              const newQ = currentQ + dir.q;
              const newR = currentR + dir.r;
              
              // Verificar se está dentro dos limites do grid (16x16)
              if (newQ < 0 || newQ >= 16 || newR < 0 || newR >= 16) continue;

              const newKey = `${newQ},${newR}`;
              
              // Verificar se o tile de destino já está ocupado
              if (regionEntities[newKey]) continue;

              // Verificar se o tile de destino é válido (não é fortaleza, não tem construção, etc.)
              const tileInfo = getRegionTileInfo(newQ, newR, biome, regionId, fortressCoords, enemies, mockNPCs);
              
              // NPCs não podem se mover para tiles com inimigos
              if (entity.type === 'npc' && tileInfo.enemy) continue;
              
              // Criaturas não podem se mover para tiles com outras criaturas
              if (entity.type === 'enemy' && tileInfo.enemy) continue;
              
              // Verificar se há construções no tile
              const buildingAtTile = (placedRegionBuildings[regionId] || {})[newKey];
              if (buildingAtTile && !buildingAtTile.templateId.startsWith('road')) continue;

              // Verificar se há companheiros posicionados no tile
              const companionAtTile = (placedRegionCompanions[regionId] || {})[newKey];
              if (companionAtTile) continue;

              // Verificar se o tile está limpo (sem inimigos)
              const clearedKeys = clearedRegionTiles[regionId] || [];
              const clearedAt = clearedRegionTilesAt[regionId]?.[newKey] ?? 0;
              const age = Date.now() - clearedAt;
              const ttl = getBiomeTTL(biome);
              const isClearedActive = clearedKeys.includes(newKey) && age < ttl;
              if (isClearedActive) continue;

              // Verificar se há spawn forçado no tile
              const forcedSpawn = (forcedRegionSpawns[regionId] || {})[newKey];
              if (forcedSpawn) continue;

              // Mover a entidade
              delete regionEntities[key];
              regionEntities[newKey] = entity;
              changed = true;
              break;
            }
          });

          if (Object.keys(regionEntities).length === 0) {
            delete next[regionId];
          } else {
            next[regionId] = regionEntities;
          }
        });

        return changed ? next : prev;
      });
    };

    // Mover entidades a cada 5-10 segundos (aleatório)
    const interval = setInterval(moveEntities, 5000 + Math.random() * 5000);
    return () => clearInterval(interval);
  }, [strongholds, enemies, placedRegionBuildings, placedRegionCompanions, clearedRegionTiles, clearedRegionTilesAt, forcedRegionSpawns]);

  useEffect(() => {
    if (!player || !player.travel) return;
  
    const { to, endTime, entryPoint } = player.travel;
    const now = Date.now();
  
    let travelTimeout: NodeJS.Timeout;
  
    const finishTravel = () => {
      updatePlayer(draft => {
        if (draft.travel && draft.travel.endTime <= Date.now()) {
          draft.worldPosition = to;

          // Calculate spawn position based on entry point
          const gridSize = 16;
          const mid = Math.floor((gridSize-1) / 2);
          switch(entryPoint) {
            case 'N': draft.position = { q: mid, r: 0 }; break;
            case 'NE': draft.position = { q: gridSize - 1, r: 0 }; break;
            case 'SE': draft.position = { q: gridSize - 1, r: gridSize - 1 }; break;
            case 'S': draft.position = { q: mid, r: gridSize - 1 }; break;
            case 'SW': draft.position = { q: 0, r: gridSize - 1 }; break;
            case 'NW': draft.position = { q: 0, r: 0 }; break;
            default: draft.position = { q: mid, r: mid };
          }

          draft.travel = null;
          const arrivalMessage = `You have arrived at region <strong>(${to.q}, ${to.r})</strong>.`;
          setTimeout(() => {
            toast({
              title: 'Arrived!',
              description: `You have reached region (${to.q}, ${to.r}).`,
            });
            addLog(arrivalMessage);
          }, 0);
        }
      });
    };
  
    if (now >= endTime) {
      finishTravel();
    } else {
      const remainingTime = endTime - now;
      travelTimeout = setTimeout(finishTravel, remainingTime);
    }
  
    return () => clearTimeout(travelTimeout);
  }, [player, player?.travel, updatePlayer, toast, addLog]);

  // Regional movement completion effect
  useEffect(() => {
    if (!player || !player.currentAction || player.currentAction.type !== 'moving') return;

    const { endTime, to } = player.currentAction;
    const now = Date.now();

    let movementTimeout: NodeJS.Timeout;

    const finishMovement = () => {
      updatePlayer(draft => {
        if (draft.currentAction?.type === 'moving' && draft.currentAction?.endTime <= Date.now()) {
          // Update player position to target
          if (draft.currentAction.to) {
            draft.position = draft.currentAction.to;
          }
          
          // Clear the action
          draft.currentAction = null;
          
          const arrivalMessage = `You have moved to tile <strong>(${to?.q}, ${to?.r})</strong>.`;
          setTimeout(() => {
            toast({
              title: 'Movement Complete!',
              description: `You have reached tile (${to?.q}, ${to?.r}).`,
            });
            addLog(arrivalMessage);
          }, 0);
        }
      });
    };

    if (now >= endTime) {
      finishMovement();
    } else {
      const remainingTime = endTime - now;
      movementTimeout = setTimeout(finishMovement, remainingTime);
    }

    return () => clearTimeout(movementTimeout);
  }, [player, player?.currentAction, updatePlayer, toast, addLog]);

  // Safety: clear stale or invalid actions to unblock UI
  useEffect(() => {
    if (!player || !player.currentAction) return;

    const { startTime, endTime, type } = player.currentAction;
    const now = Date.now();

    const missingTimes = typeof startTime !== 'number' || typeof endTime !== 'number';
    const invalidRange = !missingTimes && (isNaN(startTime) || isNaN(endTime) || endTime <= startTime);
    const expired = !missingTimes && now >= endTime + 1000;

    if (missingTimes || invalidRange || expired) {
      updatePlayer(draft => {
        if (draft.currentAction?.type === 'moving' && draft.currentAction?.to && expired) {
          draft.position = draft.currentAction.to;
        }
        draft.currentAction = null;
      });
      addLog('Recovered from stale action state.');
    }
  }, [player, player?.currentAction, updatePlayer, addLog]);

  // Safety: clear stale or invalid travel to unblock UI
  useEffect(() => {
    if (!player || !player.travel) return;

    const { from, to, startTime, endTime, entryPoint } = player.travel;
    const now = Date.now();

    const missingTimes = typeof startTime !== 'number' || typeof endTime !== 'number';
    const invalidRange = !missingTimes && (isNaN(startTime) || isNaN(endTime) || endTime <= startTime);
    const expired = !missingTimes && now >= endTime + 1000;

    if (missingTimes || invalidRange || expired) {
      updatePlayer(draft => {
        if (expired && draft.travel?.to && draft.travel?.endTime <= Date.now()) {
          // Finalize travel position similar to finishTravel
          draft.worldPosition = draft.travel.to;
          const gridSize = 16;
          const mid = Math.floor((gridSize - 1) / 2);
          switch (entryPoint) {
            case 'N': draft.position = { q: mid, r: 0 }; break;
            case 'NE': draft.position = { q: gridSize - 1, r: 0 }; break;
            case 'SE': draft.position = { q: gridSize - 1, r: gridSize - 1 }; break;
            case 'S': draft.position = { q: mid, r: gridSize - 1 }; break;
            case 'SW': draft.position = { q: 0, r: gridSize - 1 }; break;
            case 'NW': draft.position = { q: 0, r: 0 }; break;
            default: draft.position = { q: mid, r: mid };
          }
        }
        draft.travel = null;
      });
      addLog('Recovered from stale travel state.');
    }
  }, [player, player?.travel, updatePlayer, addLog]);

  const addChatMessage = React.useCallback((message: ChatMessage) => {
    setChatMessages(prevMessages => [...prevMessages, message]);
  }, []);

  const setCurrentView = React.useCallback((view: Player['currentView']) => {
    updatePlayer(draft => {
      draft.currentView = view;
    });
  }, [updatePlayer]);
  
  const handleMoveToHex = React.useCallback((coords: AxialCoordinates) => {
    if (player.travel || player.currentAction) return;

    const from = player.worldPosition;
    const to = coords;
    
    // Simple distance for now, a real implementation would use pathfinding
    const distance = Math.max(Math.abs(from.q - to.q), Math.abs(from.r - to.r), Math.abs(-from.q-from.r - (-to.q-to.r)));

    // For simplicity, we'll just use the destination's terrain type for cost.
    // A real implementation would sum costs along a path.
    const tileInfo = getTileInfo(to.q, to.r, strongholds);
    // Minutos por hex baseado no bioma destino (helper compartilhado)
    const timePerHex = getWorldTimePerHexMinutes(tileInfo.type);
    
    // Aplicar multiplicador de velocidade de equipamentos
    const speedMultiplier = getSpeedMultiplier(player);
    const travelTime = (distance * timePerHex * 60 * 1000) / Math.max(1, speedMultiplier); // em ms

    const dq = to.q - from.q;
    const dr = to.r - from.r;
    let entryPoint: EntryPoint = 'Center';
    if (dq === 0 && dr < 0) entryPoint = 'S';
    else if (dq > 0 && dr < 0) entryPoint = 'SW';
    else if (dq > 0 && dr === 0) entryPoint = 'NW'; // Simplified axial direction
    else if (dq === 0 && dr > 0) entryPoint = 'N';
    else if (dq < 0 && dr > 0) entryPoint = 'NE';
    else if (dq < 0 && dr === 0) entryPoint = 'SE'; // Simplified axial direction


    const travelState: PlayerTravelState = {
        from: from,
        to: to,
        startTime: Date.now(),
        endTime: Date.now() + travelTime,
        entryPoint,
    };

    updatePlayer(draft => {
        draft.travel = travelState;
    });
    
    const travelMessage = `Traveling to (${to.q}, ${to.r})... Will take ${(travelTime / (60 * 1000)).toFixed(1)} minutes.`;
    addLog(travelMessage);
    toast({
        title: "Journey Started",
        description: travelMessage,
    });

  }, [player, player?.travel, player?.currentAction, player?.worldPosition, strongholds, updatePlayer, addLog, toast]);

  const handleMoveWithinRegion = React.useCallback((coords: AxialCoordinates) => {
    if (player.currentAction || player.travel) return;

    const from = player.position;
    const to = coords;
    
    // Calculate movement duration using the same logic as TileActions
    const distance = Math.max(
      Math.abs(from.q - to.q),
      Math.abs(from.r - to.r),
      Math.abs(-from.q - from.r - (-to.q - to.r))
    );
    const regionId = `${player.worldPosition.q}_${player.worldPosition.r}`;
    const parentBiome = getTileInfo(player.worldPosition.q, player.worldPosition.r, strongholds).type;
    const tileInfo = getRegionTileInfo(to.q, to.r, parentBiome, regionId);
    
    // Import movement calculation functions
    const { getTerrainCost, getRoadMultiplier } = require('@/components/game/movement');
    const terrainCost = getTerrainCost(tileInfo.type);
    const roadMultiplier = getRoadMultiplier(tileInfo);
    const speedMultiplier = getSpeedMultiplier(player);
    
    // 1 second per tile base, modified by terrain, roads, and player speed
    const moveDurationSeconds = (distance * 1 * terrainCost) / Math.max(1, speedMultiplier * roadMultiplier);
    const moveDurationMs = moveDurationSeconds * 1000;

    // Set the moving action
    const movingAction: PlayerAction = {
      type: 'moving' as PlayerActionType,
      startTime: Date.now(),
      endTime: Date.now() + moveDurationMs,
      from,
      to,
    };

    updatePlayer(draft => {
      draft.currentAction = movingAction;
    });

    const moveMessage = `Moving to tile (${to.q}, ${to.r})... Will take ${moveDurationSeconds.toFixed(1)} seconds.`;
    addLog(moveMessage);
    toast({
      title: "Moving",
      description: `Moving to tile (${to.q}, ${to.r})`,
    });

  }, [player, player?.currentAction, player?.travel, player?.position, player?.worldPosition, strongholds, updatePlayer, addLog, toast]);

 const handleLevelUp = React.useCallback((currentXp: number, xpGain: number, maxXp: number) => {
    let leveledUp = false;
    let newLevel = 0;
    
    updatePlayer(draft => {
        if (currentXp + xpGain >= maxXp) {
            draft.level += 1;
            newLevel = draft.level;
            draft.exp.current = (currentXp + xpGain) % maxXp;
            draft.exp.max = Math.floor(draft.exp.max * 1.5);
            draft.attributePoints += 3;
            leveledUp = true;
        } else {
            draft.exp.current += xpGain;
        }
    });

    if (leveledUp) {
        const message = `You have reached level <strong>${newLevel}</strong>! You have 3 new attribute points.`;
        setTimeout(() => {
             toast({
                title: "Level Up!",
                description: `You have reached level ${newLevel}! You have 3 new attribute points.`,
            });
            addLog(message);
        }, 0);
    }
}, [updatePlayer, toast, addLog]);

  const handleUpdateQuests = React.useCallback(async (action: 'accept' | 'complete', questId: string) => {
    let questDef: Quest | undefined;
    let shouldComplete = false;
    let questAccepted = false;

    setQuests(prev => produce(prev, draft => {
      if (action === 'accept') {
        if (!draft.some(q => q.questId === questId)) {
          questDef = mockQuests.find(q => q.id === questId);
          if (questDef) {
            draft.push({ questId, status: 'active', progress: {} });
            questAccepted = true;
          }
        }
      } else if (action === 'complete') {
        const questIndex = draft.findIndex(q => q.questId === questId);
        if (questIndex !== -1) {
          questDef = mockQuests.find(q => q.id === questId);
          if (questDef) {
            draft[questIndex].status = 'completed';
            shouldComplete = true; // Flag to process rewards outside produce
          }
        }
      }
    }));
    
    if (questAccepted && questDef) {
        toast({ title: "Quest Accepted!", description: `Started: ${questDef.title}` });
        addLog(`Quest Accepted: <strong>${questDef.title}</strong>`);
    }

    if (shouldComplete && questDef) {
        // Use a separate async function to handle post-state-update logic
        const processCompletion = async () => {
          updatePlayer(playerDraft => {
            playerDraft.gold += questDef!.rewards.gold;
          });
          handleLevelUp(player.exp.current, questDef!.rewards.exp, player.exp.max);
          const message = `Quest Complete: <strong>${questDef!.title}</strong>. Rewards: ${questDef!.rewards.exp} EXP, ${questDef!.rewards.gold} Gold.`;
          toast({ title: "Quest Complete!", description: `+${questDef!.rewards.exp} EXP, +${questDef!.rewards.gold} Gold` });
          addLog(message);
        };
        await processCompletion();
    }
  }, [quests, updatePlayer, handleLevelUp, toast, player?.exp?.current, player?.exp?.max, addLog]);


  const updateQuestProgress = React.useCallback(async (type: 'harvest' | 'craft' | 'defeat', targetId: string) => {
    setQuests(prev => produce(prev, draft => {
      draft.forEach(playerQuest => {
        if (playerQuest.status === 'active') {
          const questDef = mockQuests.find(q => q.id === playerQuest.questId);
          questDef?.objectives.forEach(obj => {
            if (obj.type === type && obj.targetId === targetId) {
              const currentProgress = playerQuest.progress[obj.id] || 0;
              if (currentProgress < obj.quantity) {
                playerQuest.progress[obj.id] = currentProgress + 1;
                const message = `${questDef.title}: ${obj.description} (${currentProgress + 1}/${obj.quantity})`;
                setTimeout(() => {
                  toast({
                    title: "Quest Progress",
                    description: message,
                  });
                   addLog(`Quest Progress: ${message}`);
                }, 0);
              }
            }
          });
        }
      });
    }));
  }, [toast, addLog]);

  const handleSpendAttributePoint = React.useCallback((stat: Attribute) => {
    if (!player || player.attributePoints <= 0) return;
    
    updatePlayer(draft => {
      draft.stats[stat] += 1;
      draft.attributePoints -= 1;
    });

    const message = `Your base <strong>${stat}</strong> has increased to ${player.stats[stat] + 1}.`;
    toast({
      title: 'Attribute Increased',
      description: `Your base ${stat} has increased to ${player.stats[stat] + 1}.`,
    });
    addLog(message);
  }, [player, toast, updatePlayer, addLog]);

  const handleCreateFaction = React.useCallback((name: string, tag: string) => {
    if (player.factionId) return; // Already in a faction

    const newFaction: Faction = {
      id: `faction-${Date.now()}`,
      name,
      tag,
      leaderId: player.id,
      treasury: 0,
      lastMaintenanceCheck: Date.now(),
    };

    setFactions(prev => produce(prev, draft => {
      draft.push(newFaction);
    }));

    setPlayerFactions(prev => produce(prev, draft => {
        const index = draft.findIndex(pf => pf.playerId === player.id);
        if (index > -1) {
            draft[index].factionId = newFaction.id;
            draft[index].role = 'leader';
        } else {
            draft.push({ playerId: player.id, factionId: newFaction.id, role: 'leader' });
        }
    }));

    updatePlayer(draft => {
        draft.factionId = newFaction.id;
    });

    toast({ title: "Faction Created", description: `You have founded ${name}.` });
    addLog(`You have founded the faction: <strong>${name}</strong>.`);
  }, [player?.id, player?.factionId, toast, updatePlayer, addLog]);

  const handleJoinFaction = React.useCallback((factionId: string) => {
    if (!player || player.factionId) return;

    setPlayerFactions(prev => produce(prev, draft => {
        const index = draft.findIndex(pf => pf.playerId === player.id);
        if (index > -1) {
            draft[index].factionId = factionId;
            draft[index].role = 'member';
        } else {
            draft.push({ playerId: player.id, factionId: factionId, role: 'member' });
        }
    }));

    updatePlayer(draft => {
        draft.factionId = factionId;
    });
    
    const faction = factions.find(f => f.id === factionId);
    toast({ title: "Faction Joined", description: `You have joined ${faction?.name}.` });
    addLog(`You have joined <strong>${faction?.name}</strong>.`);
  }, [player?.id, player?.factionId, factions, toast, updatePlayer, addLog]);

  const handleLeaveFaction = React.useCallback(() => {
    if (!player || !player.factionId) return;
    const faction = factions.find(f => f.id === player.factionId);


    setPlayerFactions(prev => produce(prev, draft => {
        const index = draft.findIndex(pf => pf.playerId === player.id);
        if(index > -1) {
          draft[index].factionId = null;
        }
    }));

    updatePlayer(draft => {
        draft.factionId = null;
    });

    toast({ title: "You have left your faction." });
    addLog(`You have left <strong>${faction?.name}</strong>.`);
  }, [player?.id, player?.factionId, toast, updatePlayer, addLog, factions]);

  const updateFaction = React.useCallback((factionId: string, updates: Partial<Faction>) => {
    setFactions(prev => produce(prev, draft => {
        const faction = draft.find(f => f.id === factionId);
        if (faction) {
            Object.assign(faction, updates);
        }
    }));
  }, []);

  const updatePlayerFactionStatus = React.useCallback((playerId: string, updates: Partial<PlayerFactionStatus>) => {
      setPlayerFactions(prev => produce(prev, draft => {
          const playerStatus = draft.find(pf => pf.playerId === playerId);
          if (playerStatus) {
              Object.assign(playerStatus, updates);
          }
      }));
  }, []);

  const updateStronghold = React.useCallback((strongholdId: string, updates: Partial<StrongholdClaim>) => {
    setStrongholds(prev => produce(prev, draft => {
        const stronghold = draft.find(s => s.id === strongholdId);
        if (stronghold) {
            Object.assign(stronghold, updates);
        }
    }));
  }, []);

  const handleClaimStronghold = React.useCallback((strongholdId: string) => {
    if (!player || !player.factionId) return;
    const cost = 1000;
    
    const faction = factions.find(f => f.id === player.factionId);
    if (!faction || faction.treasury < cost) {
        toast({ variant: 'destructive', title: "Cannot Claim", description: `Your faction needs ${cost} gold in its treasury.` });
        return;
    }

    setFactions(prev => produce(prev, draft => {
        const f = draft.find(f => f.id === player.factionId);
        if(f) f.treasury -= cost;
    }));

    setStrongholds(prev => produce(prev, draft => {
        let stronghold = draft.find(s => s.id === strongholdId);
        if (!stronghold) {
            stronghold = { id: strongholdId, factionId: null, battle: null, taxRate: 0.05, lastActivityAt: null };
            draft.push(stronghold);
        }
        if (stronghold && !stronghold.factionId) {
            stronghold.factionId = player.factionId;
            toast({ title: "Territory Claimed!", description: `Your faction now controls stronghold ${strongholdId}.` });
            addLog(`Your faction spent 1000 gold and now controls <strong>stronghold ${strongholdId}</strong>.`);
        }
    }));
  }, [player?.factionId, toast, addLog, factions]);

  const handleChallengeStronghold = React.useCallback((strongholdId: string) => {
    if (!player || !player.factionId) return;
    const cost = 5000;

    const faction = factions.find(f => f.id === player.factionId);
    if (!faction || faction.treasury < cost) {
        toast({ variant: 'destructive', title: "Cannot Challenge", description: `Your faction needs ${cost} gold in its treasury to issue a challenge.` });
        return;
    }

    setFactions(prev => produce(prev, draft => {
        const f = draft.find(f => f.id === player.factionId);
        if(f) f.treasury -= cost;
    }));

    setStrongholds(prev => produce(prev, draft => {
        const stronghold = draft.find(s => s.id === strongholdId);
        if (stronghold && stronghold.factionId && stronghold.factionId !== player.factionId && !stronghold.battle) {
            const battle: Battle = {
                challengerFactionId: player.factionId!,
                defenderFactionId: stronghold.factionId,
                startTime: Date.now(),
                endTime: Date.now() + 5 * 60 * 1000, // 5 minutes
                scores: {
                    [player.factionId!]: 0,
                    [stronghold.factionId]: 0,
                },
            };
            stronghold.battle = battle;
            toast({ title: "Challenge Issued!", description: `Your faction is challenging for control of stronghold ${strongholdId}. The battle begins now!` });
            addLog(`Your faction spent 5000 gold to challenge for control of <strong>stronghold ${strongholdId}</strong>.`);
        }
    }));
  }, [player?.factionId, toast, addLog, factions]);

  const handleContributeToBattle = React.useCallback((strongholdId: string) => {
    if (!player || !player.factionId) return;

    setStrongholds(prev => produce(prev, draft => {
      const stronghold = draft.find(s => s.id === strongholdId);
      if (stronghold?.battle) {
        stronghold.battle.scores[player.factionId!] += 10;
        toast({ title: "You contributed to the battle!", description: "+10 points for your faction." });
        addLog(`You fought for your faction, gaining <strong>10 points</strong>.`);
      }
    }));
  }, [player?.factionId, toast, addLog]);

  const handleEquipItem = React.useCallback((inventoryItem: InventoryItem) => {
    const itemToEquip = items.find(i => i.id === inventoryItem.id);
    if (!itemToEquip || !itemToEquip.slot) return;

    // Check requirements
    if (itemToEquip.requirements?.level && player?.level && player.level < itemToEquip.requirements.level) {
      toast({
        variant: "destructive",
        title: "Cannot Equip Item",
        description: `You must be level ${itemToEquip.requirements.level} to equip this item.`,
      });
      return;
    }
  
    updatePlayer(draft => {
      const targetSlot = itemToEquip.slot!;
      const currentItemInSlot = draft.equipment[targetSlot];
  
      if (currentItemInSlot) {
        const existingIndex = draft.inventory.findIndex(i => i.id === currentItemInSlot.id);
        if (existingIndex > -1) {
          draft.inventory[existingIndex].quantity += 1;
        } else {
          draft.inventory.push({ id: currentItemInSlot.id, quantity: 1 });
        }
      }
      
      draft.equipment[targetSlot] = itemToEquip;
  
      const inventoryItemIndex = draft.inventory.findIndex(i => i.id === itemToEquip.id);
      if (inventoryItemIndex > -1) {
        if (draft.inventory[inventoryItemIndex].quantity > 1) {
          draft.inventory[inventoryItemIndex].quantity -= 1;
        } else {
          draft.inventory.splice(inventoryItemIndex, 1);
        }
      }
    });

    toast({
      title: 'Item Equipped',
      description: `${itemToEquip.name} equipped to ${itemToEquip.slot}.`,
    });
    addLog(`Equipped <strong>${itemToEquip.name}</strong>.`);
  }, [player?.level, toast, updatePlayer, addLog, items]);

  const handleUnequipItem = React.useCallback((slot: keyof Player['equipment']) => {
    if (!player?.equipment) return;
    const itemToUnequip = player.equipment[slot];
    if (!itemToUnequip) return;
  
    updatePlayer(draft => {
      const existingItemIndex = draft.inventory.findIndex(i => i.id === itemToUnequip.id);
      if (existingItemIndex > -1) {
        draft.inventory[existingItemIndex].quantity += 1;
      } else {
        draft.inventory.push({ id: itemToUnequip.id, quantity: 1 });
      }
  
      draft.equipment[slot] = undefined;
    });

    toast({
      title: 'Item Unequipped',
      description: `${itemToUnequip.name} moved to inventory.`,
    });
    addLog(`Unequipped <strong>${itemToUnequip.name}</strong>.`);
  }, [player?.equipment, toast, updatePlayer, addLog]);

  const handleMoveInventoryItem = React.useCallback((sourceIndex: number, targetIndex: number) => {
    if (!player?.inventory) return;
    if (sourceIndex === targetIndex) return;

    updatePlayer(draft => {
      if (sourceIndex < 0 || sourceIndex >= draft.inventory.length) return;
      const sourceItem = draft.inventory[sourceIndex];
      if (!sourceItem) return;

      // Drop to an empty slot (beyond current length): push to end
      if (targetIndex < 0) return;
      if (targetIndex >= draft.inventory.length) {
        draft.inventory.splice(sourceIndex, 1);
        draft.inventory.push(sourceItem);
        return;
      }

      const targetItem = draft.inventory[targetIndex];
      if (!targetItem) {
        // Insert at position by moving item
        draft.inventory.splice(sourceIndex, 1);
        draft.inventory.splice(targetIndex, 0, sourceItem);
        return;
      }

      if (targetItem.id === sourceItem.id) {
        // Merge stacks when same item id
        targetItem.quantity += sourceItem.quantity;
        draft.inventory.splice(sourceIndex, 1);
      } else {
        // Swap items
        draft.inventory[sourceIndex] = targetItem;
        draft.inventory[targetIndex] = sourceItem;
      }
    });
  }, [player?.inventory, updatePlayer]);

  const handleMoveItemToEquipment = React.useCallback((sourceIndex: number, slot: keyof Player['equipment']) => {
    if (!player) return;
    const inv = player.inventory;
    if (sourceIndex < 0 || sourceIndex >= inv.length) return;
    const invItem = inv[sourceIndex];
    const itemDetails = items.find(i => i.id === invItem.id);
    if (!itemDetails) return;
    // Validate slot and level requirements
    if (!itemDetails.slot || itemDetails.slot !== slot) {
      toast({ title: 'Cannot Equip', description: 'Item not compatible with this slot.' });
      return;
    }
    if (itemDetails.requirements?.level && player.level < itemDetails.requirements.level) {
      toast({ title: 'Requirement Not Met', description: `Requires level ${itemDetails.requirements.level}.` });
      return;
    }

    updatePlayer(draft => {
      // Handle swap: if something is already equipped in the slot, move it back to inventory
      const equipped = draft.equipment[slot];
      if (equipped) {
        const idx = draft.inventory.findIndex(i => i.id === equipped.id);
        if (idx > -1) draft.inventory[idx].quantity += 1;
        else draft.inventory.push({ id: equipped.id, quantity: 1 });
      }
      // Equip the item
      draft.equipment[slot] = itemDetails;
      // Reduce from inventory
      if (invItem.quantity > 1) {
        draft.inventory[sourceIndex].quantity -= 1;
      } else {
        draft.inventory.splice(sourceIndex, 1);
      }
    });

    toast({ title: 'Item Equipped', description: `${itemDetails.name} equipped to ${slot}.` });
    addLog(`Equipped <strong>${itemDetails.name}</strong> to <em>${slot}</em>.`);
  }, [player, items, updatePlayer, toast, addLog]);

  const handleSplitInventoryItem = React.useCallback((sourceIndex: number, amount: number) => {
    if (!player?.inventory) return;
    updatePlayer(draft => {
      if (sourceIndex < 0 || sourceIndex >= draft.inventory.length) return;
      const stack = draft.inventory[sourceIndex];
      if (!stack || stack.quantity <= 1) return;
      const splitAmount = Math.min(amount, stack.quantity - 1);
      if (splitAmount <= 0) return;
      stack.quantity -= splitAmount;
      draft.inventory.push({ id: stack.id, quantity: splitAmount });
    });
  }, [player?.inventory, updatePlayer]);

  const handleSortInventory = React.useCallback((strategy: 'name' | 'type' = 'name') => {
    updatePlayer(draft => {
      const withDetails = draft.inventory.map(inv => ({
        inv,
        details: items.find(i => i.id === inv.id)
      }));
      withDetails.sort((a, b) => {
        const ad = a.details, bd = b.details;
        if (strategy === 'type') {
          const at = ad?.type ?? '';
          const bt = bd?.type ?? '';
          if (at !== bt) return at.localeCompare(bt);
        }
        const an = ad?.name ?? a.inv.id;
        const bn = bd?.name ?? b.inv.id;
        return an.localeCompare(bn);
      });
      draft.inventory = withDetails.map(w => ({ id: w.inv.id, quantity: w.inv.quantity }));
    });
  }, [items, updatePlayer]);

  // Companions: add and toggle follow/assigned
  const handleAddCompanion = React.useCallback((companion: Companion) => {
    updatePlayer(draft => {
      const slots = draft.companionSlots ?? 0;
      const comps = draft.companions ?? [];
      if (slots > 0 && comps.length >= slots) {
        return; // No available slots
      }
      draft.companions = [...comps, { ...companion }];
    });
    toast({ title: 'Companion Added', description: `${companion.name} joined you.` });
    addLog(`Companion <strong>${companion.name}</strong> added.`);
  }, [updatePlayer, toast, addLog]);

  const handleToggleCompanionStatus = React.useCallback((companionId: string) => {
    updatePlayer(draft => {
      const comps = draft.companions ?? [];
      const idx = comps.findIndex(c => c.id === companionId);
      if (idx === -1) return;
      const current = comps[idx];
      const nextStatus = current.status === 'following' ? 'assigned' : 'following';
      comps[idx] = { ...current, status: nextStatus };
      draft.companions = comps;
    });
  }, [updatePlayer]);

  const handleCraftItem = React.useCallback(async (recipe: Recipe) => {
    if (!player?.inventory) return;
    
    const hasIngredients = recipe.inputs.every(input => {
      const itemInInventory = player.inventory.find(invItem => invItem.id === input.id);
      return itemInInventory && itemInInventory.quantity >= input.quantity;
    });

    if (!hasIngredients) {
      toast({
        variant: "destructive",
        title: "Crafting Failed",
        description: "You don't have the required ingredients.",
      });
      return;
    }

    // Prevent crafting admin-only outputs
    const craftedItemDetails = items.find(i => i.id === recipe.output.id);
    if (craftedItemDetails?.adminOnly) {
      toast({
        variant: "destructive",
        title: "Crafting Unavailable",
        description: "This recipe produces an admin-only item.",
      });
      return;
    }

    const craftTimeMs = recipe.craftTimeMs ?? 0;

    if (craftTimeMs > 0) {
      if (player.currentAction) {
        toast({
          variant: 'destructive',
          title: 'Ocupado',
          description: 'Conclua a ação atual antes de iniciar crafting.',
        });
        return;
      }

      const speedMultiplier = getSpeedMultiplier(player);
      const duration = Math.floor(craftTimeMs / Math.max(1, speedMultiplier));

      // Consume ingredients now; output will be granted after duration
      updatePlayer(draft => {
        recipe.inputs.forEach(input => {
          const itemIndex = draft.inventory.findIndex(invItem => invItem.id === input.id);
          if (itemIndex > -1) {
            draft.inventory[itemIndex].quantity -= input.quantity;
            if (draft.inventory[itemIndex].quantity <= 0) {
              draft.inventory.splice(itemIndex, 1);
            }
          }
        });
        const newAction: PlayerAction = { type: 'crafting', startTime: Date.now(), endTime: Date.now() + duration };
        draft.currentAction = newAction;
      });

      toast({ title: 'Crafting iniciado', description: `Fabricando ${craftedItemDetails?.name || 'item'}... levará ${Math.round(duration/1000)}s (ajustado por Speed).` });
      addLog(`Você iniciou crafting de <strong>${craftedItemDetails?.name}</strong>.`);

      setTimeout(async () => {
        updatePlayer(draft => {
          // Grant output and clear action
          const outputItem = recipe.output;
          const existingOutputIndex = draft.inventory.findIndex(item => item.id === outputItem.id);
          if (existingOutputIndex > -1) {
            draft.inventory[existingOutputIndex].quantity += outputItem.quantity;
          } else {
            draft.inventory.push({ ...outputItem });
          }
          draft.currentAction = null;
        });

        toast({ title: 'Item Crafted!', description: `You successfully crafted a ${craftedItemDetails?.name || 'new item'}.` });
        addLog(`Crafted <strong>${craftedItemDetails?.name}</strong>.`);
        await updateQuestProgress('craft', recipe.id);
      }, duration);
    } else {
      // Instant crafting (no duration specified)
      updatePlayer(draft => {
        // Consume ingredients
        recipe.inputs.forEach(input => {
          const itemIndex = draft.inventory.findIndex(invItem => invItem.id === input.id);
          if (itemIndex > -1) {
            draft.inventory[itemIndex].quantity -= input.quantity;
            if (draft.inventory[itemIndex].quantity <= 0) {
              draft.inventory.splice(itemIndex, 1);
            }
          }
        });

        // Add output
        const outputItem = recipe.output;
        const existingOutputIndex = draft.inventory.findIndex(item => item.id === outputItem.id);
        if (existingOutputIndex > -1) {
          draft.inventory[existingOutputIndex].quantity += outputItem.quantity;
        } else {
          draft.inventory.push({ ...outputItem });
        }
      });

      toast({ title: 'Item Crafted!', description: `You successfully crafted a ${craftedItemDetails?.name || 'new item'}.` });
      addLog(`Crafted <strong>${craftedItemDetails?.name}</strong>.`);
      await updateQuestProgress('craft', recipe.id);
    }
  }, [player?.inventory, toast, updatePlayer, updateQuestProgress, addLog, items]);

  // Receitas aprendidas
  const isRecipeKnown = React.useCallback((recipeId: string) => {
    const known = player?.knownRecipeIds ?? [];
    return known.includes(recipeId);
  }, [player?.knownRecipeIds]);

  const learnRecipe = React.useCallback((recipeId: string) => {
    if (isRecipeKnown(recipeId)) {
      toast({ title: 'Receita já conhecida', description: 'Você já aprendeu esta receita.' });
      return;
    }
    updatePlayer(draft => {
      const existing = draft.knownRecipeIds ?? [];
      draft.knownRecipeIds = [...existing, recipeId];
    });
    const recipeDef = mockRecipes.find(r => r.id === recipeId);
    const recipeName = recipeDef?.name || recipeId;
    toast({ title: 'Nova Receita', description: `Você aprendeu: ${recipeName}` });
    addLog(`Aprendeu a receita <strong>${recipeName}</strong>.`);
  }, [isRecipeKnown, updatePlayer, toast, addLog]);

  const placeBuildingAtTile = React.useCallback((regionId: string, tile: AxialCoordinates, templateId: string) => {
    // Bloquear durante ações
    if (player.currentAction) {
      toast({ variant: 'destructive', title: 'Ação em andamento', description: 'Não é possível construir durante uma ação ativa.' });
      return;
    }

    const key = `${tile.q},${tile.r}`;
    // Derivar bioma da região a partir do regionId
    const [qStr, rStr] = regionId.split('_');
    const q = Number(qStr);
    const r = Number(rStr);
    const biome = getTileInfo(q, r, strongholds).type as BiomeType;
    const fortressCoords = { q: 8, r: 8 };
    let info = getRegionTileInfo(tile.q, tile.r, biome, regionId, fortressCoords, enemies, mockNPCs);

    // Aplicar overlays de estado como em RegionView
    const ttl = getBiomeTTL(biome);
    const clearedKeys = clearedRegionTiles[regionId] || [];
    const clearedAt = clearedRegionTilesAt[regionId]?.[key] ?? 0;
    const age = Date.now() - clearedAt;
    const isClearedActive = clearedKeys.includes(key) && age < ttl;
    const forcedId = (forcedRegionSpawns[regionId] || {})[key];
    if (forcedId) {
      const forcedEnemy = enemies.find(e => e.id === forcedId) || null;
      info = { ...info, enemy: forcedEnemy };
    } else if (isClearedActive) {
      info = { ...info, enemy: null };
    }

    // Validar restrições
    if (info.isFortress) {
      toast({ variant: 'destructive', title: 'Local indisponível', description: 'Não é possível construir na fortaleza.' });
      return;
    }
    const existing = (placedRegionBuildings[regionId] || {})[key];
    if (existing) {
      toast({ variant: 'destructive', title: 'Já existe construção', description: 'Este tile já possui uma construção.' });
      return;
    }

    const template = mockBuildingTemplates.find(t => t.id === templateId);
    if (!template) {
      toast({ variant: 'destructive', title: 'Modelo inválido', description: 'Modelo de construção não encontrado.' });
      return;
    }

    if (!template.allowedBiomes.includes(info.baseType)) {
      toast({ variant: 'destructive', title: 'Bioma não suportado', description: `Este modelo requer biomas: ${template.allowedBiomes.join(', ')}.` });
      return;
    }

    // Para road-foundation, permitir e eliminar recursos, criaturas e NPCs naturais no tile alvo
    if (template.id === 'road-foundation') {
      let removed = false;
      if (info.enemy) {
        // Marca tile como limpo (remove inimigo e força de spawn se houver)
        markRegionTileCleared(regionId, tile);
        removed = true;
      }
      if (info.npc) {
        // Remove NPC natural deste tile
        setCapturedRegionNpcTiles(prev => {
          const list = prev[regionId] || [];
          const k = `${tile.q},${tile.r}`;
          if (list.includes(k)) return prev;
          return { ...prev, [regionId]: [...list, k] };
        });
        removed = true;
      }
      if (info.resources && info.resources.length > 0) {
        // Recursos são procedurais; serão ocultados pela presença da construção na renderização
        removed = true;
      }
      if (removed) {
        toast({ title: 'Traçado liberado', description: 'Recursos, criaturas e NPCs naturais foram removidos.' });
      }
    } else {
      // Para outras construções, manter regra original: bloquear se houver inimigo
      if (info.enemy) {
        toast({ variant: 'destructive', title: 'Local perigoso', description: 'Elimine a criatura antes de construir.' });
        return;
      }
    }

    // Validação extra: para road-foundation, bloquear se houver obstáculo no caminho (vizinhos no eixo da orientação)
    if (template.id === 'road-foundation') {
      const neighbors: AxialCoordinates[] = neighborsForFoundation(tile, toRoadLineOrientation(roadBuildOrientation));

      const bucket = placedRegionBuildings[regionId] || {};
      const obstacleKeys: string[] = [];
      for (const n of neighbors) {
        const nk = `${n.q},${n.r}`;
        const neighborBuilding = bucket[nk];
        if (neighborBuilding && !neighborBuilding.templateId.startsWith('road')) {
          obstacleKeys.push(nk);
        }
        // Permitir passagem pela fortaleza: não construir nela, mas vizinhos podem tocar
        const fortressCoords = { q: 8, r: 8 };
        const nInfo = getRegionTileInfo(n.q, n.r, biome, regionId, fortressCoords, enemies, mockNPCs);
        if (nInfo.isFortress) {
          // Nada a fazer: apenas não bloqueia, a via pode passar adjacente
          continue;
        }
      }
      if (obstacleKeys.length > 0) {
        highlightObstacles(regionId, obstacleKeys, 1500);
        toast({ variant: 'destructive', title: 'Caminho bloqueado', description: 'Há obstáculos adjacentes na direção selecionada.' });
        return;
      }
    }

    // Criar instância e posicionar
    const instance: BuildingInstance = {
      id: `building-${template.id}-${Date.now()}`,
      templateId: template.id,
      biome: info.baseType,
      placedAt: Date.now(),
      ownerId: player.id,
      orientation: template.id.startsWith('road') ? roadBuildOrientation : undefined,
      tier: (mockBuildingTemplates.find(t => t.id === template.id)?.provides?.tier) ?? undefined,
    };

    setPlacedRegionBuildings(prev => {
      const bucket = prev[regionId] || {};
      return { ...prev, [regionId]: { ...bucket, [key]: instance } };
    });

    toast({ title: 'Construção realizada', description: `Construído: ${template.name} em (${tile.q}, ${tile.r}).` });
    addLog(`Você construiu <strong>${template.name}</strong> em (${tile.q}, ${tile.r}).`);
  }, [player?.currentAction, player?.id, strongholds, enemies, clearedRegionTiles, clearedRegionTilesAt, forcedRegionSpawns, placedRegionBuildings, roadBuildOrientation, toast, addLog]);

  const handleUseItem = React.useCallback((inventoryItem: InventoryItem) => {
    const itemDetails = items.find(i => i.id === inventoryItem.id);
    if (!itemDetails || itemDetails.type !== 'consumable') return;

    // Construção via kit
    const templateId = itemDetails.effects?.buildTemplateId;
    if (templateId) {
      if (player.currentAction) {
        toast({ variant: 'destructive', title: 'Ação em andamento', description: 'Conclua a ação atual antes de iniciar uma obra.' });
        return;
      }

      const regionId = `${player.worldPosition.q}_${player.worldPosition.r}`;
      const biome = getTileInfo(player.worldPosition.q, player.worldPosition.r, strongholds).type as BiomeType;
      const fortressCoords = { q: 8, r: 8 };
      const template = mockBuildingTemplates.find(t => t.id === templateId);
      if (!template) {
        toast({ variant: 'destructive', title: 'Modelo inválido', description: 'Modelo de construção não encontrado.' });
        return;
      }

      // Estradas: construir ao longo da linha de orientação atual; outros kits constroem no tile atual
      if (templateId === 'road-foundation' || templateId === 'road-segment') {
        const lineTiles: AxialCoordinates[] = computeRoadLineTiles(roadBuildOrientation);

        // Pré-validação: bloquear se houver construções não-estrada em qualquer tile da linha (fortaleza é exceção)
        const bucket = placedRegionBuildings[regionId] || {};
        const obstacleKeys: string[] = [];
        for (const t of lineTiles) {
          const k = `${t.q},${t.r}`;
          const existing = bucket[k];
          const infoT = getRegionTileInfo(t.q, t.r, biome, regionId, fortressCoords, enemies, mockNPCs);
          if (infoT.isFortress) continue;
          if (existing && !existing.templateId.startsWith('road')) {
            obstacleKeys.push(k);
          }
        }
        if (obstacleKeys.length > 0) {
          highlightObstacles(regionId, obstacleKeys, 1500);
          toast({ variant: 'destructive', title: 'Caminho bloqueado', description: 'Há construções no traçado selecionado.' });
          return;
        }

        // Custo coletivo para iniciar obra de fundação de estrada (linha inteira)
        const ROAD_KIT_GOLD_COST = ROAD_CONFIG.foundationGoldCost; // centralizado
        if (templateId === 'road-foundation') {
          if (player.gold < ROAD_KIT_GOLD_COST) {
            toast({ variant: 'destructive', title: 'Ouro insuficiente', description: `Você precisa de ${ROAD_KIT_GOLD_COST}g para iniciar a obra da estrada.` });
            return;
          }
        }

        const baseBuildDuration = itemDetails.effects?.buildTimeMs ?? (process.env.NODE_ENV === 'test' ? 1000 : 60000);
        const speedMultiplier = getSpeedMultiplier(player);
        const duration = Math.floor(baseBuildDuration / Math.max(1, speedMultiplier));
        const action: PlayerAction = { type: 'building', startTime: Date.now(), endTime: Date.now() + duration };
        updatePlayer(draft => {
          if (templateId === 'road-foundation') {
            draft.gold = Math.max(0, draft.gold - ROAD_KIT_GOLD_COST);
          }
          draft.currentAction = action;
          const idx = draft.inventory.findIndex(i => i.id === inventoryItem.id);
          if (idx > -1) {
            draft.inventory[idx].quantity -= 1;
            if (draft.inventory[idx].quantity === 0) draft.inventory.splice(idx, 1);
          }
        });

        if (templateId === 'road-foundation') {
          toast({ title: 'Obra iniciada', description: `Custou ${ROAD_KIT_GOLD_COST}g (item endgame). Preparando fundações na linha ${roadBuildOrientation}. Levará ${Math.round(duration/1000)}s (ajustado por Speed).` });
        } else {
          toast({ title: 'Construção iniciada', description: `Erguendo ${template.name} na linha ${roadBuildOrientation}. Levará ${Math.round(duration/1000)}s (ajustado por Speed).` });
        }
        addLog(`Você iniciou a construção de <strong>${template.name}</strong> na linha ${roadBuildOrientation}.`);

        setTimeout(() => {
          updatePlayer(draft => { draft.currentAction = null; });

          if (templateId === 'road-segment') {
            const bucket2 = placedRegionBuildings[regionId] || {};
            const blocking: string[] = [];
            for (const t of lineTiles) {
              const k = `${t.q},${t.r}`;
              const existing = bucket2[k];
              const infoT = getRegionTileInfo(t.q, t.r, biome, regionId, fortressCoords, enemies, mockNPCs);
              if (infoT.isFortress) blocking.push(k);
              if (existing && !existing.templateId.startsWith('road')) blocking.push(k);
            }
            if (blocking.length > 0) {
              highlightObstacles(regionId, blocking, 1500);
              toast({ variant: 'destructive', title: 'Impossível construir', description: 'Há construções no traçado. O kit não foi consumido.' });
              return;
            }

            // Construir segmentos
            setPlacedRegionBuildings(prev => {
              const bucket3 = prev[regionId] || {};
              const nextBucket = { ...bucket3 };
              for (const t of lineTiles) {
                const k = `${t.q},${t.r}`;
                const infoT = getRegionTileInfo(t.q, t.r, biome, regionId, fortressCoords, enemies, mockNPCs);
                if (infoT.isFortress) continue;
                const existing = nextBucket[k];
                if (existing && existing.templateId === 'road-foundation') {
                  nextBucket[k] = {
                    id: `building-road-segment-${Date.now()}-${k}`,
                    templateId: 'road-segment',
                    biome: infoT.baseType,
                    placedAt: Date.now(),
                    ownerId: player.id,
                    orientation: existing.orientation || roadBuildOrientation,
                  };
                } else if (!existing) {
                  nextBucket[k] = {
                    id: `building-road-segment-${Date.now()}-${k}`,
                    templateId: 'road-segment',
                    biome: infoT.baseType,
                    placedAt: Date.now(),
                    ownerId: player.id,
                    orientation: roadBuildOrientation,
                  };
                }
              }
              return { ...prev, [regionId]: nextBucket };
            });

            toast({ title: 'Segmento construído', description: `Segmento ${roadBuildOrientation} completo.` });
            addLog(`Você construiu <strong>segmentos de estrada</strong> completos na orientação ${roadBuildOrientation}.`);
            return;
          }

          // Fundação: construir em todos os tiles da linha (pulando fortaleza)
          for (const t of lineTiles) {
            const infoT = getRegionTileInfo(t.q, t.r, biome, regionId, fortressCoords, enemies, mockNPCs);
            if (infoT.isFortress) continue;
            placeBuildingAtTile(regionId, t, templateId);
          }
        }, duration);
        return;
      }

      // Kits de construção não-estrada: construir apenas no tile atual do jogador
      const baseBuildDuration = itemDetails.effects?.buildTimeMs ?? (process.env.NODE_ENV === 'test' ? 1000 : 60000);
      const speedMultiplier = getSpeedMultiplier(player);
      const duration = Math.floor(baseBuildDuration / Math.max(1, speedMultiplier));
      const action: PlayerAction = { type: 'building', startTime: Date.now(), endTime: Date.now() + duration };
      updatePlayer(draft => {
        draft.currentAction = action;
        const idx = draft.inventory.findIndex(i => i.id === inventoryItem.id);
        if (idx > -1) {
          draft.inventory[idx].quantity -= 1;
          if (draft.inventory[idx].quantity === 0) draft.inventory.splice(idx, 1);
        }
      });
      toast({ title: 'Construção iniciada', description: `Erguendo ${template.name} no tile atual. Levará ${Math.round(duration/1000)}s (ajustado por Speed).` });
      addLog(`Você iniciou a construção de <strong>${template.name}</strong> no tile atual.`);

      setTimeout(() => {
        updatePlayer(draft => { draft.currentAction = null; });
        placeBuildingAtTile(regionId, player.worldPosition, templateId);
      }, duration);
      return;
    }

    // Consumíveis simples (efeitos diversos)
    let healAmount = 0;
    let restoreManaAmount = 0;
    let curedPoison = false;
    let grantedPoisonResist = false;
    const poisonResistDurationMs = itemDetails.effects?.poisonResistMs ?? 3 * 60 * 1000; // default 3 minutes
    updatePlayer(draft => {
      if (itemDetails.effects?.heal) {
        healAmount = itemDetails.effects.heal;
        draft.hp.current = Math.min(draft.hp.max, draft.hp.current + healAmount);
      }
      if (itemDetails.effects?.restoreMana) {
        restoreManaAmount = itemDetails.effects.restoreMana;
        draft.mp.current = Math.min(draft.mp.max, draft.mp.current + restoreManaAmount);
      }
      if (itemDetails.effects?.curePoison) {
        if (!draft.ailments) draft.ailments = {};
        const isPoisoned = draft.ailments.poisoned ?? false;
        // Sempre conceder resistência temporária após usar antídoto
        draft.ailments.poisonResistUntil = Date.now() + poisonResistDurationMs;
        grantedPoisonResist = true;
        if (isPoisoned) {
          draft.ailments.poisoned = false;
          curedPoison = true;
        }
      }
      const itemIndex = draft.inventory.findIndex(i => i.id === inventoryItem.id);
      if (itemIndex > -1) {
        draft.inventory[itemIndex].quantity -= 1;
        if (draft.inventory[itemIndex].quantity === 0) {
          draft.inventory.splice(itemIndex, 1);
        }
      }
    });

    // Aprender receita via item consumível
    const recipeToLearn = itemDetails.effects?.learnRecipeId;
    if (recipeToLearn) {
      learnRecipe(recipeToLearn);
    }
    if (healAmount > 0) {
      const message = `You recovered <strong>${healAmount} HP</strong>.`;
      setTimeout(() => {
        toast({ title: `You used a ${itemDetails.name}`, description: `You recovered ${healAmount} HP.`});
        addLog(message);
      }, 0);
    }
    if (restoreManaAmount > 0) {
      const message = `You recovered <strong>${restoreManaAmount} MP</strong>.`;
      setTimeout(() => {
        toast({ title: `You used a ${itemDetails.name}`, description: `You recovered ${restoreManaAmount} MP.`});
        addLog(message);
      }, 0);
    }
    if (curedPoison) {
      const message = `Poison neutralized.`;
      setTimeout(() => {
        toast({ title: `You used a ${itemDetails.name}`, description: `Poison neutralized.`});
        addLog(message);
      }, 0);
    }
    if (grantedPoisonResist) {
      const minutes = Math.round(poisonResistDurationMs / 60000);
      const message = `Poison resistance active for ${minutes} minutes.`;
      setTimeout(() => {
        toast({ title: `You used a ${itemDetails.name}`, description: message });
        addLog(message);
      }, 0);
    }
  }, [items, player?.currentAction, player?.worldPosition, player?.position, strongholds, enemies, clearedRegionTiles, clearedRegionTilesAt, forcedRegionSpawns, placedRegionBuildings, updatePlayer, toast, addLog, placeBuildingAtTile, learnRecipe, roadBuildOrientation, highlightObstacles]);

  // Admin: concede item diretamente ao inventário
  const grantAdminItem = React.useCallback((itemId: Item['id']) => {
    const itemDetails = items.find(i => i.id === itemId);
    if (!itemDetails) {
      toast({ title: 'Item não encontrado', description: `ID inválido: ${itemId}` });
      return;
    }
    if (!itemDetails.adminOnly) {
      toast({ title: 'Item não é admin-only', description: 'Apenas itens admin podem ser concedidos por este botão.' });
      return;
    }

    updatePlayer(draft => {
      const existing = draft.inventory.find(i => i.id === itemId);
      if (existing) {
        existing.quantity += 1;
      } else {
        draft.inventory.push({ id: itemId, quantity: 1 });
      }
    });

    toast({ title: 'Item concedido', description: `Você recebeu: ${itemDetails.name}` });
    addLog(`Admin concedeu <strong>${itemDetails.name}</strong>.`);
  }, [items, updatePlayer, toast, addLog]);

  // Dev: conceder qualquer item com quantidade específica
  const grantItemQuantity = React.useCallback((itemId: Item['id'], quantity: number) => {
    const itemDetails = items.find(i => i.id === itemId);
    if (!itemDetails) {
      toast({ title: 'Item não encontrado', description: `ID inválido: ${itemId}` });
      return;
    }
    if (quantity <= 0) {
      toast({ title: 'Quantidade inválida', description: `Quantidade deve ser positiva.` });
      return;
    }
    updatePlayer(draft => {
      const existing = draft.inventory.find(i => i.id === itemId);
      if (existing) existing.quantity += quantity;
      else draft.inventory.push({ id: itemId, quantity });
    });
    toast({ title: 'Itens concedidos', description: `Você recebeu ${quantity}x ${itemDetails.name}.` });
    addLog(`Concedido ${quantity}x <strong>${itemDetails.name}</strong>.`);
  }, [items, updatePlayer, toast, addLog]);

    const handleStartHarvesting = React.useCallback((resource: HarvestableResource, onComplete: () => void) => {
    if (player.currentAction) return;

    // Use the current region tile biome (player.position) for readiness gating
    const worldBiome = getTileInfo(player.worldPosition.q, player.worldPosition.r, strongholds).type as BiomeType;
    const regionId = `${player.worldPosition.q}_${player.worldPosition.r}`;
    const regionStronghold = strongholds?.find(s => s.regionId === regionId);
    const fortressCoords = regionStronghold ? { q: regionStronghold.q, r: regionStronghold.r } : undefined;
    const tileInfo = getRegionTileInfo(player.position.q, player.position.r, worldBiome, regionId, fortressCoords, enemies, mockNPCs);
    const currentBiome = tileInfo.type as BiomeType;

    const readiness = evaluateReadiness(player, currentBiome);
    const isTestEnv = typeof process !== 'undefined' && process.env.NODE_ENV === 'test';
    if (!isTestEnv) {
      if (readiness.severity === 'block') {
        toast({ variant: 'destructive', title: 'Ação bloqueada', description: 'Prontidão insuficiente para coletar recursos aqui. Veja sugestões no cabeçalho.' });
        addLog(`Gating: coleta bloqueada em <strong>${currentBiome}</strong> — prontidão ${Math.round(readiness.readiness * 100)}%.`);
        trackEvent('harvest_blocked', { biome: currentBiome, resource, readiness: readiness.readiness, severity: readiness.severity });
        return;
      } else if (readiness.severity === 'warn') {
        toast({ title: 'Aviso de prontidão', description: 'Coleta possível, mas atenção: recomenda-se melhorar equipamento/atributos.' });
      }
    }
    trackEvent('harvest_start', { biome: currentBiome, resource, readiness: readiness.readiness, severity: readiness.severity });

    const miningResources = new Set<HarvestableResource>(['stone', 'iron-ore', 'coal', 'sandstone', 'froststeel-ore']);
    const actionType: PlayerActionType = resource === 'wood' ? 'woodcutting' : miningResources.has(resource) ? 'mining' : 'foraging';
    const baseHarvestDuration = process.env.NODE_ENV === 'test' ? 1000 : 10 * 1000; // shorter in tests
    const speedMultiplier = getSpeedMultiplier(player);
    const harvestDuration = baseHarvestDuration / Math.max(1, speedMultiplier);

    const newAction: PlayerAction = {
      type: actionType,
      startTime: Date.now(),
      endTime: Date.now() + harvestDuration,
    };
    
    updatePlayer(draft => {
      draft.currentAction = newAction;
    });

    const startMessage = `You begin ${actionType}...`;
    toast({
      title: startMessage,
      description: `This will take ${harvestDuration / 1000} seconds.`
    });
    addLog(startMessage);


    setTimeout(async () => {
        const skillId = newAction.type;
        
        updatePlayer(draft => {
            if (draft.currentAction?.type !== actionType) return;
            
            const existingResource = draft.inventory.find((item) => item.id === resource);
            if (existingResource) {
                existingResource.quantity += 1;
            } else {
                draft.inventory.push({ id: resource, quantity: 1 });
            }

            const currentSkill = draft.skills.find(s => s.id === skillId);
            if (currentSkill && !currentSkill.isLocked) {
                currentSkill.value += 0.1;
            }
            
            draft.currentAction = null;
        });

        const successMessage = `You gathered 1 <strong>${resource}</strong>. Your ${skillId} skill increased.`;
        toast({
          title: 'Resource Gathered',
          description: `You gathered 1 ${resource}. Your ${skillId} skill increased.`,
        });
        addLog(successMessage);

        trackEvent('harvest_complete', { biome: getTileInfo(player.worldPosition.q, player.worldPosition.r, strongholds).type as BiomeType, resource, success: true });

        await updateQuestProgress('harvest', resource);
        onComplete();
    }, harvestDuration);

  }, [player, toast, updatePlayer, updateQuestProgress, addLog]);


  const handleStartHunting = React.useCallback((biome: BiomeType) => {
    if (player.currentAction) return;

    // Use the selected tile biome for readiness gating and telemetry
    const currentBiome = biome;
    const readiness = evaluateReadiness(player, currentBiome);
    if (readiness.severity === 'block') {
      toast({ variant: 'destructive', title: 'Ação bloqueada', description: 'Prontidão insuficiente para caçar aqui. Veja sugestões no cabeçalho.' });
      addLog(`Gating: caça bloqueada em <strong>${currentBiome}</strong> — prontidão ${Math.round(readiness.readiness * 100)}%.`);
      trackEvent('hunt_blocked', { biome: currentBiome, readiness: readiness.readiness, severity: readiness.severity });
      return;
    } else if (readiness.severity === 'warn') {
      toast({ title: 'Aviso de prontidão', description: 'Caça possível, mas recomendo melhorar equipamento/atributos.' });
    }
    trackEvent('hunt_start', { biome: currentBiome, readiness: readiness.readiness, severity: readiness.severity });

    const baseHuntDuration = 30 * 1000; // 30 segundos
    const speedMultiplier = getSpeedMultiplier(player);
    const huntDuration = baseHuntDuration / Math.max(1, speedMultiplier);
    // Preselect enemy at the start using shared hunt tables to keep consistency
    const pickEnemyForBiome = (): Enemy | null => {
      const table = HUNT_TABLES[biome];
      if (!table || table.length === 0) return null;
      const roll = Math.random() * 100;
      let cumulative = 0;
      for (const { id, chance } of table) {
        cumulative += chance;
        if (roll < cumulative) {
          return enemies.find(e => e.id === id) || null;
        }
      }
      const last = table[table.length - 1];
      return enemies.find(e => e.id === last.id) || null;
    };

    const preselectedEnemy = pickEnemyForBiome();

    const newAction: PlayerAction = {
      type: 'hunting',
      startTime: Date.now(),
      endTime: Date.now() + huntDuration,
      targetEnemyId: preselectedEnemy?.id,
    };
    
    updatePlayer(draft => {
      draft.currentAction = newAction;
    });

    const startMessage = preselectedEnemy ? `You begin hunting... Tracking <strong>${preselectedEnemy.name}</strong>.` : "You begin hunting...";
    toast({
      title: "Hunting",
      description: `${preselectedEnemy ? `Tracking ${preselectedEnemy.name}. ` : ''}This will take ${huntDuration / 1000} seconds.`
    });
    addLog(startMessage);

    // After hunting completes, spawn the creature at the current tile
    const regionId = `${player.worldPosition.q}_${player.worldPosition.r}`;
    const spawnTile = { ...player.position };
    setTimeout(() => {
      // Ensure action still matches and player is free
      updatePlayer(draft => {
        const isSameAction = draft.currentAction?.type === 'hunting' && draft.currentAction?.startTime === newAction.startTime;
        if (isSameAction) {
          draft.currentAction = null;
        }
      });
      if (preselectedEnemy?.id) {
        const key = `${spawnTile.q},${spawnTile.r}`;
        setForcedRegionSpawns(prev => {
          const bucket = prev[regionId] || {};
          return { ...prev, [regionId]: { ...bucket, [key]: preselectedEnemy!.id } };
        });
        toast({ title: 'Creature Spawned', description: `${preselectedEnemy.name} appeared at (${spawnTile.q}, ${spawnTile.r}).` });
        addLog(`A <strong>${preselectedEnemy.name}</strong> appeared at <strong>(${spawnTile.q}, ${spawnTile.r})</strong>.`);
        trackEvent('hunt_complete', { biome: getTileInfo(player.worldPosition.q, player.worldPosition.r, strongholds).type as BiomeType, enemyId: preselectedEnemy.id, found: true });
      } else {
        toast({ title: 'Hunt Complete', description: `No creature found.` });
        addLog('Hunt complete, but no creature was found.');
        trackEvent('hunt_complete', { biome: getTileInfo(player.worldPosition.q, player.worldPosition.r, strongholds).type as BiomeType, found: false });
      }
    }, huntDuration);

  }, [player, toast, updatePlayer, handleLevelUp, addLog, enemies, updateQuestProgress]);

  const toggleSkillLock = React.useCallback((skillId: Skill['id']) => {
    updatePlayer(draft => {
      const skill = draft.skills.find(s => s.id === skillId);
      if (skill) {
        skill.isLocked = !skill.isLocked;
        const status = skill.isLocked ? "locked" : "unlocked";
        addLog(`Skill <strong>${skill.name}</strong> is now ${status}.`);
        toast({
          title: `Skill ${status}`,
          description: `You will ${skill.isLocked ? 'no longer' : 'now'} gain experience in ${skill.name}.`
        });
      }
    });
  }, [updatePlayer, addLog, toast]);

    const handleSellItem = React.useCallback((itemToSell: InventoryItem, regionId: string) => {
        if (!player?.inventory) return;
        
        const itemDetails = items.find(i => i.id === itemToSell.id);
        if (!itemDetails) {
            toast({ variant: 'destructive', title: 'Sale Failed', description: 'Unknown item. Cannot sell.' });
            return;
        }

        const playerInventoryIndex = player.inventory.findIndex(i => i.id === itemToSell.id && i.quantity >= itemToSell.quantity);

        if (playerInventoryIndex === -1) {
            toast({ variant: 'destructive', title: 'Sale Failed', description: "You don't have enough of that item to sell." });
            return;
        }

        // 1. Calculate breakdown using centralized SELLING_CONFIG
        const stronghold = strongholds.find(s => s.id === regionId);
        const factionRate = stronghold?.factionId && stronghold.factionId !== player.factionId ? (stronghold.taxRate ?? 0) : 0;
        const breakdown = calculateSellBreakdown(itemDetails, itemToSell.quantity, factionRate);
        const marketTax = breakdown.marketTax;
        let factionTax = 0;
        let taxMessage = ` (Market Tax: ${marketTax}g).`;

        // 2. Deposit faction tax if applicable
        if (stronghold?.factionId && stronghold.factionId !== player.factionId) {
            const rulingFaction = factions.find(f => f.id === stronghold.factionId);
            if (rulingFaction) {
                factionTax = breakdown.factionTax;
                setFactions(produce(draft => {
                    const f = draft.find(fac => fac.id === stronghold.factionId);
                    if (f) {
                        f.treasury += factionTax;
                    }
                }));
                taxMessage = ` (Market Tax: ${marketTax}g, Faction Tax: ${factionTax}g).`;
            }
        }
        
        // 3. Update player state with net earnings
        const finalEarnings = breakdown.net;

        updatePlayer(draft => {
            const itemIndex = draft.inventory.findIndex(i => i.id === itemToSell.id);
            draft.inventory[itemIndex].quantity -= itemToSell.quantity;
            if (draft.inventory[itemIndex].quantity <= 0) {
                draft.inventory.splice(itemIndex, 1);
            }
            draft.gold += finalEarnings;
        });

        toast({ title: 'Sale successful!', description: `You sold ${itemToSell.quantity}x ${itemDetails?.name} for ${finalEarnings} gold.` });
        addLog(`You sold ${itemToSell.quantity}x <strong>${itemDetails?.name}</strong> for ${finalEarnings} gold${taxMessage}`);
  }, [player?.inventory, player?.factionId, factions, strongholds, toast, updatePlayer, addLog, items]);

  // Sistema de coleta de ervas
  const handleCollectHerb = React.useCallback((tile: AxialCoordinates, herbId: string, onComplete?: () => void) => {
    const regionId = `${player.worldPosition.q}_${player.worldPosition.r}`;
    const key = `${tile.q},${tile.r}`;
    
    // Verificar se há uma ação em andamento
    if (player.currentAction) {
      toast({ variant: 'destructive', title: 'Ação em andamento', description: 'Conclua a ação atual antes de coletar.' });
      return;
    }

    // Verificar se a erva realmente existe neste tile
    const biome = getTileInfo(player.worldPosition.q, player.worldPosition.r, strongholds).type as BiomeType;
    const fortressCoords = { q: 8, r: 8 };
    const tileInfo = getRegionTileInfo(tile.q, tile.r, biome, regionId, fortressCoords, enemies, mockNPCs);
    
    const hasHerb = tileInfo.resources?.some(resource => resource === herbId);
    if (!hasHerb) {
      toast({ variant: 'destructive', title: 'Erva não encontrada', description: 'Esta erva não está mais disponível.' });
      return;
    }

    // Duração base para coleta (5 segundos)
    const baseCollectDuration = process.env.NODE_ENV === 'test' ? 1000 : 5000;
    const speedMultiplier = getSpeedMultiplier(player);
    const collectDuration = baseCollectDuration / Math.max(1, speedMultiplier);

    const newAction: PlayerAction = {
      type: 'foraging',
      startTime: Date.now(),
      endTime: Date.now() + collectDuration,
    };

    updatePlayer(draft => {
      draft.currentAction = newAction;
    });

    toast({
      title: 'Coletando erva...',
      description: `Coletando ${herbId}. Levará ${Math.round(collectDuration/1000)}s.`
    });
    addLog(`Você começou a coletar <strong>${herbId}</strong>.`);

    // Após a coleta
    setTimeout(() => {
      updatePlayer(draft => {
        if (draft.currentAction?.type === 'foraging' && draft.currentAction?.startTime === newAction.startTime) {
          // Adicionar a erva ao inventário
          const existingHerb = draft.inventory.find(item => item.id === herbId);
          if (existingHerb) {
            existingHerb.quantity += 1;
          } else {
            draft.inventory.push({ id: herbId, quantity: 1 });
          }

          // Aumentar habilidade de alquimia (usando foraging como base)
          const foragingSkill = draft.skills.find(skill => skill.id === 'foraging');
          if (foragingSkill && !foragingSkill.isLocked) {
            foragingSkill.value += 0.2; // Mais XP para coleta de ervas específicas
          }

          draft.currentAction = null;
        }
      });

      // Atualizar progresso de quests
      updateQuestProgress('harvest', herbId);

      toast({ title: 'Erva coletada!', description: `Você coletou 1x ${herbId}.` });
      addLog(`Você coletou <strong>${herbId}</strong>.`);

      if (onComplete) onComplete();
    }, collectDuration);

  }, [player?.currentAction, player?.worldPosition, strongholds, enemies, updatePlayer, toast, addLog, updateQuestProgress]);

  // Fix: defina dentro do componente para capturar setters de estado
  const setLastEngagedRegionTile = (regionId: string, tile: AxialCoordinates) => {
    setLastEngagedRegionTileState({ regionId, tile });
  };

  const markRegionTileCleared = (regionId: string, tile: AxialCoordinates) => {
    const key = `${tile.q},${tile.r}`;
    setClearedRegionTiles(prev => {
      const list = prev[regionId] || [];
      if (list.includes(key)) return prev;
      return { ...prev, [regionId]: [...list, key] };
    });
    setClearedRegionTilesAt(prev => {
      const bucket = prev[regionId] || {};
      return { ...prev, [regionId]: { ...bucket, [key]: Date.now() } };
    });
    // Remove any forced spawn for this tile when cleared (defeated)
    setForcedRegionSpawns(prev => {
      const bucket = { ...(prev[regionId] || {}) };
      delete bucket[key];
      const next = { ...prev, [regionId]: bucket };
      // Cleanup empty region entries
      if (Object.keys(bucket).length === 0) {
        delete next[regionId];
      }
      return next;
    });
  };

  const handleCaptureNpc = React.useCallback((npc: NPC, regionId: string, tile: AxialCoordinates) => {
    // Validate companion slot availability
    const currentCompanions = player?.companions || [];
    const slots = player?.companionSlots || 0;
    if (currentCompanions.length >= slots) {
      toast({ variant: 'destructive', title: 'Sem slots de companheiro', description: 'Libere um slot para capturar este NPC.' });
      addLog(`Falha ao capturar <strong>${npc.name}</strong>: sem slots de companheiro.`);
      return;
    }

    // Add as companion (simple effect baseline)
    const newCompanion: Companion = {
      id: `companion-${npc.id}-${Date.now()}`,
      name: npc.name,
      npcId: npc.id,
      status: 'following',
      assignedTo: null,
      effects: { speedMultiplier: 0.95 },
    };

    updatePlayer(draft => {
      draft.companions = [...(draft.companions || []), newCompanion];
    });

    // Mark tile as captured to remove NPC from region view
    const key = `${tile.q},${tile.r}`;
    setCapturedRegionNpcTiles(prev => {
      const list = prev[regionId] || [];
      if (list.includes(key)) return prev;
      return { ...prev, [regionId]: [...list, key] };
    });

    toast({ title: 'NPC capturado!', description: `${npc.name} agora está seguindo você.` });
    addLog(`Você capturou <strong>${npc.name}</strong>. Agora é seu companheiro.`);
  }, [player?.companions, player?.companionSlots, toast, addLog, updatePlayer]);

  const startCompanionPlacement = React.useCallback((companionId: string) => {
    setCompanionPlacement({ companionId });
    toast({ title: 'Posicionamento', description: 'Selecione um tile sem criatura para posicionar.' });
  }, [toast]);

  const cancelCompanionPlacement = React.useCallback(() => {
    setCompanionPlacement(null);
  }, []);

  const placeCompanionAtTile = React.useCallback((regionId: string, tile: AxialCoordinates) => {
    if (!companionPlacement) return;
    const { companionId } = companionPlacement;
    const key = `${tile.q},${tile.r}`;
    // Update placed mapping
    setPlacedRegionCompanions(prev => {
      const bucket = prev[regionId] || {};
      return { ...prev, [regionId]: { ...bucket, [key]: companionId } };
    });
    // Update companion status
    updatePlayer(draft => {
      const c = (draft.companions || []).find(x => x.id === companionId);
      if (c) {
        c.status = 'assigned';
        c.assignedTo = { regionId };
      }
    });
    setCompanionPlacement(null);
    toast({ title: 'Companheiro posicionado', description: 'O NPC foi colocado neste tile.' });
  }, [companionPlacement, updatePlayer, toast]);

  const recallCompanion = React.useCallback((companionId: string) => {
    // Remove from any placed mappings
    setPlacedRegionCompanions(prev => {
      const next = { ...prev };
      for (const regionId of Object.keys(next)) {
        const bucket = { ...next[regionId] };
        for (const k of Object.keys(bucket)) {
          if (bucket[k] === companionId) {
            delete bucket[k];
          }
        }
        next[regionId] = bucket;
      }
      return next;
    });
    // Update companion status
    updatePlayer(draft => {
      const c = (draft.companions || []).find(x => x.id === companionId);
      if (c) {
        c.status = 'following';
        c.assignedTo = null;
      }
    });
    toast({ title: 'Companheiro recolhido', description: 'O NPC voltou a acompanhar você.' });
  }, [updatePlayer, toast]);

  // Posicionar imediatamente no tile atual do jogador (sem modo interativo)
  const placeCompanionAtPlayerTile = React.useCallback((companionId: string) => {
    // Bloquear durante ações
    if (player.currentAction) {
      toast({ variant: 'destructive', title: 'Ação em andamento', description: 'Não é possível posicionar enquanto há uma ação ativa.' });
      return;
    }

    const regionId = `${player.worldPosition.q}_${player.worldPosition.r}`;
    const tile = { ...player.position };
    const key = `${tile.q},${tile.r}`;

    // Derivar bioma da região atual
    const biome = getTileInfo(player.worldPosition.q, player.worldPosition.r, strongholds).type;
    const fortressCoords = { q: 8, r: 8 };
    let info = getRegionTileInfo(tile.q, tile.r, biome, regionId, fortressCoords, enemies, mockNPCs);

    // Aplicar overlays de estado como em RegionView
    const ttl = getBiomeTTL(biome);
    const clearedKeys = clearedRegionTiles[regionId] || [];
    const clearedAt = clearedRegionTilesAt[regionId]?.[key] ?? 0;
    const age = Date.now() - clearedAt;
    const isClearedActive = clearedKeys.includes(key) && age < ttl;
    const forcedId = (forcedRegionSpawns[regionId] || {})[key];
    if (forcedId) {
      const forcedEnemy = enemies.find(e => e.id === forcedId) || null;
      info = { ...info, enemy: forcedEnemy };
    } else if (isClearedActive) {
      info = { ...info, enemy: null };
    }

    // Verificar restrições básicas: sem inimigo no tile
    if (info.enemy) {
      toast({ variant: 'destructive', title: 'Tile indisponível', description: 'Não é possível posicionar em um tile com criatura.' });
      return;
    }

    // Atualizar mapeamento de posicionamento
    setPlacedRegionCompanions(prev => {
      const bucket = prev[regionId] || {};
      return { ...prev, [regionId]: { ...bucket, [key]: companionId } };
    });

    // Atualizar status do companheiro
    updatePlayer(draft => {
      const c = (draft.companions || []).find(x => x.id === companionId);
      if (c) {
        c.status = 'assigned';
        c.assignedTo = { regionId };
      }
    });

    // Garantir que qualquer modo anterior seja limpo
    setCompanionPlacement(null);

  toast({ title: 'Companheiro posicionado', description: 'Posicionado no tile atual do avatar.' });
  }, [player?.currentAction, player?.worldPosition, player?.position, strongholds, enemies, clearedRegionTiles, clearedRegionTilesAt, forcedRegionSpawns, updatePlayer, toast]);

  const finalizeRoadAtTile = React.useCallback((regionId: string, tile: AxialCoordinates) => {
    if (player.currentAction) {
      toast({ variant: 'destructive', title: 'Ação em andamento', description: 'Não é possível finalizar enquanto há uma ação ativa.' });
      return;
    }
    const key = `${tile.q},${tile.r}`;
    const existing = (placedRegionBuildings[regionId] || {})[key];
    if (!existing || existing.templateId !== 'road-foundation') {
      toast({ variant: 'destructive', title: 'Sem fundação', description: 'Não há fundação de estrada neste tile.' });
      return;
    }
    const [qStr, rStr] = regionId.split('_');
    const q = Number(qStr);
    const r = Number(rStr);
    const biome = getTileInfo(q, r, strongholds).type as BiomeType;
    const fortressCoords = { q: 8, r: 8 };
    let info = getRegionTileInfo(tile.q, tile.r, biome, regionId, fortressCoords, enemies, mockNPCs);
    if (info.isFortress || info.enemy) {
      toast({ variant: 'destructive', title: 'Local indisponível', description: 'Não é possível finalizar aqui.' });
      return;
    }
    const template = mockBuildingTemplates.find(t => t.id === 'road-segment');
    if (!template || !template.allowedBiomes.includes(info.baseType)) {
      toast({ variant: 'destructive', title: 'Bioma não suportado', description: 'Estrada não suportada neste bioma.' });
      return;
    }
    // Custo e duração para finalização (endgame)
    const FINALIZE_GOLD_COST = ROAD_CONFIG.finalizeGoldCost; // centralizado
    if (player.gold < FINALIZE_GOLD_COST) {
      toast({ variant: 'destructive', title: 'Ouro insuficiente', description: `Você precisa de ${FINALIZE_GOLD_COST}g para finalizar a estrada.` });
      return;
    }

    const baseFinalizeDuration = process.env.NODE_ENV === 'test' ? 1000 : 30000; // 30s base (1s nos testes)
    const speedMultiplier = getSpeedMultiplier(player);
    const duration = Math.floor(baseFinalizeDuration / Math.max(1, speedMultiplier));

    // Registrar ação e debitar custo
    updatePlayer(draft => {
      draft.gold = Math.max(0, draft.gold - FINALIZE_GOLD_COST);
      draft.currentAction = { type: 'building', startTime: Date.now(), endTime: Date.now() + duration };
    });

    toast({ title: 'Finalização iniciada', description: `Custou ${FINALIZE_GOLD_COST}g (endgame) e levará ${Math.round(duration/1000)}s (ajustado por Speed).` });
    addLog(`Você iniciou a finalização da estrada em (${tile.q}, ${tile.r}) por <strong>${FINALIZE_GOLD_COST}g</strong>.`);

    setTimeout(() => {
      // Encerrar ação
      updatePlayer(draft => { draft.currentAction = null; });

      const instance: BuildingInstance = {
        id: `building-${template.id}-${Date.now()}`,
        templateId: template.id,
        biome: info.baseType,
        placedAt: Date.now(),
        ownerId: player.id,
        orientation: existing.orientation || roadBuildOrientation,
        tier: (mockBuildingTemplates.find(t => t.id === template.id)?.provides?.tier) ?? undefined,
      };
      setPlacedRegionBuildings(prev => {
        const bucket = prev[regionId] || {};
        const nextBucket = { ...bucket };
        nextBucket[key] = instance;
        return { ...prev, [regionId]: nextBucket };
      });

      toast({ title: 'Estrada finalizada', description: `Estrada em (${tile.q}, ${tile.r}).` });
      addLog(`Você finalizou a estrada em (${tile.q}, ${tile.r}).`);
    }, duration);
  }, [player?.currentAction, player?.id, strongholds, enemies, placedRegionBuildings, roadBuildOrientation, toast, addLog]);

  // Upgrade de construção em tile
  const upgradeBuildingAtTile = React.useCallback((regionId: string, tile: AxialCoordinates) => {
    if (player.currentAction) {
      toast({ variant: 'destructive', title: 'Ação em andamento', description: 'Não é possível melhorar durante uma ação ativa.' });
      return;
    }
    const key = `${tile.q},${tile.r}`;
    const existing = (placedRegionBuildings[regionId] || {})[key];
    if (!existing) {
      toast({ variant: 'destructive', title: 'Sem construção', description: 'Não há construção neste tile.' });
      return;
    }
    const template = mockBuildingTemplates.find(t => t.id === existing.templateId);
    if (!template) {
      toast({ variant: 'destructive', title: 'Modelo inválido', description: 'Modelo de construção não encontrado.' });
      return;
    }
    const stationId = template.provides?.stationId;
    if (!stationId || stationId === 'road') {
      toast({ variant: 'destructive', title: 'Não suportado', description: 'Estradas ou construções sem estação não possuem upgrade.' });
      return;
    }
    const currentTier = existing.tier ?? template.provides?.tier ?? 1;
    if (currentTier >= BUILDING_UPGRADE_MAX_TIER) {
      toast({ variant: 'destructive', title: 'Tier máximo', description: 'Esta construção já está no tier máximo.' });
      return;
    }
    const targetTier = currentTier + 1;
    const costTable = BUILDING_UPGRADE_COSTS[stationId] || DEFAULT_UPGRADE_COSTS;
    const goldCost = costTable[targetTier] ?? DEFAULT_UPGRADE_COSTS[targetTier];
    if ((player.gold ?? 0) < goldCost) {
      toast({ variant: 'destructive', title: 'Ouro insuficiente', description: `Você precisa de ${goldCost}g para melhorar para T${targetTier}.` });
      return;
    }

    const baseUpgradeDuration = process.env.NODE_ENV === 'test' ? 1000 : 20000;
    const speedMultiplier = getSpeedMultiplier(player);
    const duration = Math.floor(baseUpgradeDuration / Math.max(1, speedMultiplier));

    updatePlayer(draft => {
      draft.gold = Math.max(0, draft.gold - goldCost);
      draft.currentAction = { type: 'building', startTime: Date.now(), endTime: Date.now() + duration };
    });

    const tmplName = template.name;
    toast({ title: 'Upgrade iniciado', description: `Melhorando ${tmplName} para T${targetTier}. Custo ${goldCost}g, leva ${Math.round(duration/1000)}s.` });
    addLog(`Você iniciou o upgrade de <strong>${tmplName}</strong> para <strong>T${targetTier}</strong>.`);

    setTimeout(() => {
      updatePlayer(draft => { draft.currentAction = null; });

      setPlacedRegionBuildings(prev => {
        const bucket = prev[regionId] || {};
        const inst = bucket[key];
        if (!inst) return prev;
        const nextInst: BuildingInstance = { ...inst, tier: targetTier };
        return { ...prev, [regionId]: { ...bucket, [key]: nextInst } };
      });

      toast({ title: 'Upgrade concluído', description: `${tmplName} agora é T${targetTier}.` });
      addLog(`Você melhorou <strong>${tmplName}</strong> para <strong>T${targetTier}</strong>.`);
    }, duration);
  }, [player?.currentAction, player?.gold, placedRegionBuildings, toast, addLog]);

  // Função para inicializar posições de entidades em uma região
  const initializeEntityPositions = React.useCallback((regionId: string, npcs: NPC[], enemies: Enemy[]) => {
    setEntityPositions(prev => {
      const regionEntities = { ...(prev[regionId] || {}) };
      let changed = false;

      // Adicionar NPCs que ainda não estão posicionados
      npcs.forEach(npc => {
        const existingPosition = Object.entries(regionEntities).find(([_, entity]) =>
          entity.entityId === npc.id && entity.type === 'npc'
        );
        
        if (!existingPosition) {
          // Encontrar uma posição aleatória vazia
          const gridSize = 16;
          let attempts = 0;
          while (attempts < 50) {
            const q = Math.floor(Math.random() * gridSize);
            const r = Math.floor(Math.random() * gridSize);
            const key = `${q},${r}`;
            
            if (!regionEntities[key]) {
              regionEntities[key] = { entityId: npc.id, type: 'npc' };
              changed = true;
              break;
            }
            attempts++;
          }
        }
      });

      // Adicionar inimigos que ainda não estão posicionados
      enemies.forEach(enemy => {
        const existingPosition = Object.entries(regionEntities).find(([_, entity]) =>
          entity.entityId === enemy.id && entity.type === 'enemy'
        );
        
        if (!existingPosition) {
          // Encontrar uma posição aleatória vazia
          const gridSize = 16;
          let attempts = 0;
          while (attempts < 50) {
            const q = Math.floor(Math.random() * gridSize);
            const r = Math.floor(Math.random() * gridSize);
            const key = `${q},${r}`;
            
            if (!regionEntities[key]) {
              regionEntities[key] = { entityId: enemy.id, type: 'enemy' };
              changed = true;
              break;
            }
            attempts++;
          }
        }
      });

      if (changed) {
        return { ...prev, [regionId]: regionEntities };
      }
      return prev;
    });
  }, []);

  const availableStations = React.useMemo(() => {
    const map: Record<string, number> = {};
    const regionId = player?.currentView?.type === 'region'
      ? player?.currentView?.regionId as string
      : `${player?.worldPosition?.q}_${player?.worldPosition?.r}`;
    const bucket = regionId ? (placedRegionBuildings[regionId] || {}) : {};
    Object.values(bucket).forEach(inst => {
      const template = mockBuildingTemplates.find(t => t.id === inst.templateId);
      const stationId = template?.provides?.stationId;
      if (!stationId || stationId === 'road') return;
      const providedTier = template?.provides?.tier;
      const tier = typeof inst.tier === 'number' ? inst.tier : (providedTier ?? 1);
      if (!map[stationId] || tier > map[stationId]) {
        map[stationId] = tier;
      }
    });
    return map;
  }, [placedRegionBuildings, player?.currentView, player?.worldPosition]);

  const contextValue = {
    player,
    updatePlayer,
    setCurrentView,
    handleMoveToHex,
    handleMoveWithinRegion,
    handleLevelUp,
    quests,
    handleUpdateQuests,
    updateQuestProgress,
    factions,
    playerFactions,
    strongholds,
    handleCreateFaction,
    handleJoinFaction,
    handleLeaveFaction,
    handleClaimStronghold,
    handleChallengeStronghold,
    handleContributeToBattle,
    updateFaction,
    updatePlayerFactionStatus,
    updateStronghold,
    handleEquipItem,
    handleUnequipItem,
    handleMoveInventoryItem,
    handleMoveItemToEquipment,
    handleSplitInventoryItem,
    handleSortInventory,
    handleCraftItem,
    isRecipeKnown,
    learnRecipe,
    handleStartHunting,
    handleStartHarvesting,
    handleCollectHerb,
    handleUseItem,
    handleAddCompanion,
    handleToggleCompanionStatus,
    grantAdminItem,
    grantItemQuantity,
    handleSpendAttributePoint,
    toggleSkillLock,
    logs,
    addLog,
    chatMessages,
    addChatMessage,
    handleSellItem,
    items,
    updateItem,
    enemies,
    updateEnemy,
    forcedRegionSpawns,
    spawnEnemyAtTile: (regionId: string, tile: AxialCoordinates, enemyId: string) => {
      const key = `${tile.q},${tile.r}`;
      setForcedRegionSpawns(prev => {
        const bucket = prev[regionId] || {};
        return { ...prev, [regionId]: { ...bucket, [key]: enemyId } };
      });
    },
    placedRegionCompanions,
    companionPlacement,
    startCompanionPlacement,
    cancelCompanionPlacement,
    placeCompanionAtTile,
    placeCompanionAtPlayerTile,
    recallCompanion,
    placedRegionBuildings,
    placeBuildingAtTile,
    roadBuildOrientation,
    setRoadBuildOrientation,
    finalizeRoadAtTile,
    availableStations,
    upgradeBuildingAtTile,
    obstacleHighlights,
    highlightObstacles,
    capturedRegionNpcTiles,
    clearedRegionTiles,
    clearedRegionTilesAt,
    markRegionTileCleared,
    handleCaptureNpc,
    lastEngagedRegionTile,
    setLastEngagedRegionTile,
    entityPositions,
    initializeEntityPositions,
  };

  const PlayerSidebar = () => (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-4 p-4">
        <PlayerProfilePanel player={player} />
        <Accordion type="multiple" defaultValue={['attributes']} className="w-full">
          <AccordionItem value="attributes">
            <AccordionTrigger>Attributes</AccordionTrigger>
            <AccordionContent>
              <StatsPanel player={player} onSpendAttributePoint={handleSpendAttributePoint} />
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="skills">
            <AccordionTrigger>Skills</AccordionTrigger>
            <AccordionContent>
              <SkillsPanel player={player} onToggleLock={toggleSkillLock} />
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="quests">
            <AccordionTrigger>Quests</AccordionTrigger>
            <AccordionContent>
              <QuestsPanel quests={mockQuests} playerQuests={quests} onUpdateQuests={handleUpdateQuests} />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </ScrollArea>
  );

  return (
    <PlayerContext.Provider value={contextValue}>
       <div className="h-screen w-screen bg-background text-foreground font-sans">
        <main className="h-full flex flex-col">
          {children}
        </main>
      </div>
    </PlayerContext.Provider>
  );
};
