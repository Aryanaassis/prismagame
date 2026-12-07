"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { usePlayer } from "@/contexts/PlayerContext";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ENEMY_TIERS } from "@/lib/data";
import { computePoisonDotPercent } from "@/lib/balance";

type LogEntry = { ts: number; text: string };

export default function BattleView() {
  const {
    player,
    enemies,
    updatePlayer,
    setCurrentView,
    addLog,
    updateQuestProgress,
    handleUseItem,
    items,
    markRegionTileCleared,
    lastEngagedRegionTile,
  } = usePlayer();

  const enemy = useMemo(() => {
    if (player.currentView.type !== "battle") return undefined;
    const id = player.currentView.enemyId || player.currentAction?.targetEnemyId;
    return enemies.find((e) => e.id === id);
  }, [player.currentView, player.currentAction, enemies]);

  // HP numéricos
  const [pHP, setPHP] = useState(player.hp.current);
  const [eHP, setEHP] = useState(enemy?.hp ?? 0);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [resolved, setResolved] = useState(false);
  const [outcome, setOutcome] = useState<"win" | "lose" | "flee" | "draw" | null>(null);
  const [reward, setReward] = useState<{ gold: number; exp: number; loot: { id: string; quantity: number }[] } | null>(null);
  const tickRef = useRef<NodeJS.Timeout | null>(null);
  const [tickMs, setTickMs] = useState(1000);
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const [playerDamagePulse, setPlayerDamagePulse] = useState(false);
  const [enemyDamagePulse, setEnemyDamagePulse] = useState(false);
  const [playerCritPulse, setPlayerCritPulse] = useState(false);
  const [enemyCritPulse, setEnemyCritPulse] = useState(false);
  const [playerMissPulse, setPlayerMissPulse] = useState(false);
  // Badge de tipo de dano nos logs
  const typeClasses: Record<string, string> = {
    slashing: 'bg-green-100 text-green-700',
    piercing: 'bg-blue-100 text-blue-700',
    blunt: 'bg-purple-100 text-purple-700',
    magic: 'bg-amber-100 text-amber-700',
  };
  const [enemyMissPulse, setEnemyMissPulse] = useState(false);
  const [playerLastHit, setPlayerLastHit] = useState<{ value: number; type: 'normal' | 'crit' | 'miss' } | null>(null);
  const [enemyLastHit, setEnemyLastHit] = useState<{ value: number; type: 'normal' | 'crit' | 'miss' } | null>(null);
  const [showEnemyStats, setShowEnemyStats] = useState(false);
  const [showMicroChart, setShowMicroChart] = useState(true);
  const [showPlayerStats, setShowPlayerStats] = useState(false);
  const [showAnimations, setShowAnimations] = useState(true);
  // Estatísticas da batalha
  const [stats, setStats] = useState({
    playerHits: 0,
    playerCrits: 0,
    playerMisses: 0,
    playerDamageTotal: 0,
    playerMaxHit: 0,
    playerHitStreak: 0,
    playerCritStreak: 0,
    playerMaxHitStreak: 0,
    playerMaxCritStreak: 0,
    playerDamageTimeline: [] as number[],
    enemyHits: 0,
    enemyCrits: 0,
    enemyMisses: 0,
    enemyDamageTotal: 0,
    enemyMaxHit: 0,
    enemyHitStreak: 0,
    enemyCritStreak: 0,
    enemyMaxHitStreak: 0,
    enemyMaxCritStreak: 0,
    enemyDamageTimeline: [] as number[],
  });

  useEffect(() => {
    // Preferência de exibição do micro gráfico
    try {
      const v = localStorage.getItem('showMicroChart');
      if (v !== null) setShowMicroChart(v === 'true');
    } catch {}
  }, []);

  useEffect(() => {
    // Preferência de animações
    try {
      const v = localStorage.getItem('showAnimations');
      if (v !== null) setShowAnimations(v === 'true');
    } catch {}
  }, []);

  const handleCloseBattle = () => {
    // Retorna para a RegionView se possível; fallback para última região engajada; caso contrário, world
    const returnTo = player.currentView.type === 'battle' ? player.currentView.returnTo : null;
    if (returnTo?.type === 'region') {
      setCurrentView({ type: 'region', regionId: returnTo.regionId });
      return;
    }
    if (lastEngagedRegionTile?.regionId) {
      setCurrentView({ type: 'region', regionId: lastEngagedRegionTile.regionId });
      return;
    }
    setCurrentView({ type: 'world' });
  };

  useEffect(() => {
    if (!enemy) {
      // Fallback: sem inimigo, retorna ao mapa
      setCurrentView({ type: "world" });
      return;
    }

    setLogs((l) => [...l, { ts: Date.now(), text: `Encounter: ${enemy.name}` }]);

    // Helper: read explicit damageType from weapon, fallback to heuristic
    const getDamageType = () => {
      const mh = player.equipment.mainHand;
      if (mh?.damageType) return mh.damageType;
      const id = mh?.id?.toLowerCase() || '';
      const hint = mh?.aiHint?.toLowerCase() || '';
      if (id.includes('sword') || id.includes('axe') || hint.includes('sword') || hint.includes('axe')) return 'slashing';
      if (id.includes('dart') || id.includes('stinger') || hint.includes('dart') || hint.includes('stinger')) return 'piercing';
      if (id.includes('club') || hint.includes('club')) return 'blunt';
      return 'slashing';
    };

    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

    // Calcular efeitos ativos de poções
    const getActivePotionEffects = () => {
      const effects = {
        strengthMultiplier: 1,
        defenseMultiplier: 1,
        speedMultiplier: 1,
        critBonus: 0,
        missReduction: 0,
      };

      // Verificar se o jogador tem efeitos de poções ativos
      // Para MVP, vamos considerar que poções têm efeitos temporários que duram a batalha inteira
      // Em uma implementação futura, isso seria baseado em timestamps
      player.inventory.forEach(invItem => {
        const item = items.find(it => it.id === invItem.id);
        if (item?.type === 'consumable' && item.effects) {
          // Poção de Força
          if (item.id === 'strength-potion') {
            effects.strengthMultiplier = 1.2; // +20% de força
          }
          // Poção de Defesa
          else if (item.id === 'defense-potion') {
            effects.defenseMultiplier = 1.15; // +15% de defesa
          }
          // Poção de Velocidade
          else if (item.id === 'speed-potion') {
            effects.speedMultiplier = item.effects.speedMultiplier || 1.3; // +30% de velocidade
            effects.critBonus += 0.05; // +5% de chance de crítico
            effects.missReduction += 0.03; // -3% de chance de erro
          }
          // Poção de Mana Básica (pequeno bônus de crítico)
          else if (item.id === 'mana-potion-basic') {
            effects.critBonus += 0.02; // +2% de chance de crítico
          }
        }
      });

      return effects;
    };

    const potionEffects = getActivePotionEffects();

    tickRef.current = setInterval(() => {
      setLogs((prev) => {
        const totalAttack = Object.values(player.equipment).reduce(
          (sum, item) => sum + (item?.stats?.attack ?? 0),
          Math.floor(player.stats.strength * potionEffects.strengthMultiplier)
        );
        const totalDefense = Object.values(player.equipment).reduce(
          (sum, item) => sum + (item?.stats?.defense ?? 0),
          Math.floor(player.stats.constitution * potionEffects.defenseMultiplier)
        );
        const baseCritChance = 0.15;
        const baseMissChance = 0.1;
        const variance = 0.2; // ±20% variância no dano
        const calcHit = (atk: number, def: number, critChance: number, missChance: number) => {
          let base = Math.max(1, atk - def);
          // miss
          if (Math.random() < missChance) return { dmg: 0, type: 'miss' as const };
          // aplica variância
          const varianceMultiplier = 1 + (Math.random() * (2 * variance) - variance);
          base = Math.max(1, Math.floor(base * varianceMultiplier));
          // crítico
          if (Math.random() < critChance) return { dmg: Math.floor(base * 1.8), type: 'crit' as const };
          return { dmg: base, type: 'normal' as const };
        };

        // Ajustes por arma/skill do jogador e resistências/fragilidades do inimigo
        const dmgType = getDamageType();
        const swordSkill = player.skills.find(s => s.id === 'swordsmanship')?.value ?? 0;
        const dexSkill = player.stats.dexterity ?? 0;
        const defenseSkill = player.skills.find(s => s.id === 'defense')?.value ?? 0;
        let pCrit = baseCritChance;
        let pMiss = baseMissChance;
        if (enemy.weaknesses?.includes(dmgType)) {
          pCrit += 0.05; pMiss -= 0.03;
        }
        if (enemy.resistances?.includes(dmgType)) {
          pCrit -= 0.05; pMiss += 0.03;
        }
        // Skill bonus: slashing uses swordsmanship; piercing benefits lightly from dexterity
        const skillBonus = dmgType === 'piercing' ? clamp(dexSkill / 400, 0, 0.03) : clamp(swordSkill / 400, 0, 0.05);
        pCrit = clamp(pCrit + skillBonus + potionEffects.critBonus, 0, 0.5);
        pMiss = clamp(pMiss - skillBonus - potionEffects.missReduction, 0, 0.5);

        let eCrit = baseCritChance;
        let eMiss = baseMissChance;
        const defBonus = clamp(defenseSkill / 400, 0, 0.05);
        eCrit = clamp(eCrit - defBonus, 0, 0.5);
        eMiss = clamp(eMiss + defBonus, 0, 0.5);

        // Balanceamento por Tier do inimigo: tiers altos reduzem seu miss e aumentam seu crit;
        // também ajustam levemente as chances do jogador para enfatizar desafio em tiers altos.
        const tier = ENEMY_TIERS[enemy.id] ?? 1;
        if (tier > 1) {
          const capped = Math.min(10, Math.max(2, tier));
          const adj = (capped - 1) * 0.02; // 2% por nível acima do 1
          pCrit = clamp(pCrit - adj, 0, 0.5);
          pMiss = clamp(pMiss + adj, 0, 0.5);
          eCrit = clamp(eCrit + adj * 0.5, 0, 0.5);
          eMiss = clamp(eMiss - adj * 0.3, 0, 0.5);
        } else {
          // Tier 1: combate mais indulgente
          pCrit = clamp(pCrit + 0.02, 0, 0.5);
          pMiss = clamp(pMiss - 0.01, 0, 0.5);
          eCrit = clamp(eCrit - 0.02, 0, 0.5);
        }

        // Multiplicadores por tipo de dano contra fraquezas/resistências
        const typeMult = (
          enemy.weaknesses?.includes(dmgType) ? 1.2 : 1
        ) * (
          enemy.resistances?.includes(dmgType) ? 0.8 : 1
        );

        const playerHit = (() => {
          const h = calcHit(totalAttack, enemy.defense, pCrit, pMiss);
          const adjusted = Math.max(0, Math.floor(h.dmg * typeMult));
          return { ...h, dmg: adjusted };
        })();

        // Tipo de dano do inimigo (heurístico simples por nome/id)
        const getEnemyDamageType = () => {
          const key = (enemy.id + ' ' + enemy.name).toLowerCase();
          if (key.includes('archer') || key.includes('arrow')) return 'piercing';
          if (key.includes('mage') || key.includes('wizard')) return 'magic';
          if (key.includes('club') || key.includes('brute')) return 'blunt';
          return 'blunt';
        };
        const eDmgType = getEnemyDamageType();

        const enemyHit = calcHit(enemy.attack, totalDefense, eCrit, eMiss);

        setEHP((hp) => Math.max(0, hp - playerHit.dmg));
        setPHP((hp) => Math.max(0, hp - enemyHit.dmg));

        // Atualiza estatísticas (inclui streaks)
        setStats((prev) => {
          const pHitStreak = playerHit.type !== 'miss' ? prev.playerHitStreak + 1 : 0;
          const pCritStreak = playerHit.type === 'crit' ? prev.playerCritStreak + 1 : 0;
          const eHitStreak = enemyHit.type !== 'miss' ? prev.enemyHitStreak + 1 : 0;
          const eCritStreak = enemyHit.type === 'crit' ? prev.enemyCritStreak + 1 : 0;
          const pTimeline = [...prev.playerDamageTimeline, playerHit.dmg];
          if (pTimeline.length > 30) pTimeline.shift();
          const eTimeline = [...prev.enemyDamageTimeline, enemyHit.dmg];
          if (eTimeline.length > 30) eTimeline.shift();
          return {
            playerHits: prev.playerHits + (playerHit.type !== 'miss' ? 1 : 0),
            playerCrits: prev.playerCrits + (playerHit.type === 'crit' ? 1 : 0),
            playerMisses: prev.playerMisses + (playerHit.type === 'miss' ? 1 : 0),
            playerDamageTotal: prev.playerDamageTotal + playerHit.dmg,
            playerMaxHit: Math.max(prev.playerMaxHit, playerHit.dmg),
            playerHitStreak: pHitStreak,
            playerCritStreak: pCritStreak,
            playerMaxHitStreak: Math.max(prev.playerMaxHitStreak, pHitStreak),
            playerMaxCritStreak: Math.max(prev.playerMaxCritStreak, pCritStreak),
            playerDamageTimeline: pTimeline,
            enemyHits: prev.enemyHits + (enemyHit.type !== 'miss' ? 1 : 0),
            enemyCrits: prev.enemyCrits + (enemyHit.type === 'crit' ? 1 : 0),
            enemyMisses: prev.enemyMisses + (enemyHit.type === 'miss' ? 1 : 0),
            enemyDamageTotal: prev.enemyDamageTotal + enemyHit.dmg,
            enemyMaxHit: Math.max(prev.enemyMaxHit, enemyHit.dmg),
            enemyHitStreak: eHitStreak,
            enemyCritStreak: eCritStreak,
            enemyMaxHitStreak: Math.max(prev.enemyMaxHitStreak, eHitStreak),
            enemyMaxCritStreak: Math.max(prev.enemyMaxCritStreak, eCritStreak),
            enemyDamageTimeline: eTimeline,
          };
        });

        if (playerHit.dmg > 0) {
          setEnemyDamagePulse(true);
          setTimeout(() => setEnemyDamagePulse(false), 250);
          if (playerHit.type === 'crit') {
            setEnemyCritPulse(true);
            setTimeout(() => setEnemyCritPulse(false), 350);
          }
        } else if (playerHit.type === 'miss') {
          setEnemyMissPulse(true);
          setTimeout(() => setEnemyMissPulse(false), 200);
        }
        if (enemyHit.dmg > 0) {
          setPlayerDamagePulse(true);
          setTimeout(() => setPlayerDamagePulse(false), 250);
          if (enemyHit.type === 'crit') {
            setPlayerCritPulse(true);
            setTimeout(() => setPlayerCritPulse(false), 350);
          }
        } else if (enemyHit.type === 'miss') {
          setPlayerMissPulse(true);
          setTimeout(() => setPlayerMissPulse(false), 200);
        }

        // Badges efêmeros de dano
        setEnemyLastHit({ value: playerHit.dmg, type: playerHit.type });
        setTimeout(() => setEnemyLastHit(null), 900);
        setPlayerLastHit({ value: enemyHit.dmg, type: enemyHit.type });
        setTimeout(() => setPlayerLastHit(null), 900);

        const entries: LogEntry[] = [];
        const pMsg =
          playerHit.type === 'miss'
            ? `${player.name} misses ${enemy.name} [${dmgType}]`
            : `${player.name} ${playerHit.type === 'crit' ? 'CRITS ' : ''}hits ${enemy.name} for ${playerHit.dmg} [${dmgType}]`;
        const eMsg =
          enemyHit.type === 'miss'
            ? `${enemy.name} misses ${player.name} [${eDmgType}]`
            : `${enemy.name} ${enemyHit.type === 'crit' ? 'CRITS ' : ''}hits ${player.name} for ${enemyHit.dmg} [${eDmgType}]`;
        entries.push({ ts: Date.now(), text: pMsg });
        entries.push({ ts: Date.now(), text: eMsg });
        // Aplicar envenenamento se inimigo venenoso acertar
        if (enemyHit.type !== 'miss') {
          const poisonousIds = new Set(['giant-spider','giant-bee','dune-scorpion','basilisk','water-serpent']);
          if (poisonousIds.has(enemy.id) && !player.ailments?.poisoned) {
            const now = Date.now();
            const resistActive = (player.ailments?.poisonResistUntil ?? 0) > now;
            if (resistActive) {
              entries.push({ ts: now, text: `${player.name} resists the poison.` });
            } else {
              const poisonChance = 0.25; // 25%
              if (Math.random() < poisonChance) {
                updatePlayer((draft) => {
                  draft.ailments = { ...(draft.ailments || {}), poisoned: true };
                });
                entries.push({ ts: Date.now(), text: `${player.name} is poisoned!` });
              }
            }
          }
        }
        // DOT de veneno escalado por tier: base ~3% (cap 6%)
        if (player.ailments?.poisoned) {
          const tier = ENEMY_TIERS[enemy.id] ?? 1;
          const dotPercent = computePoisonDotPercent(tier);
          const poisonDamage = Math.max(1, Math.floor(player.hp.max * dotPercent));
          setPHP((hp) => Math.max(0, hp - poisonDamage));
          entries.push({ ts: Date.now(), text: `${player.name} suffers ${poisonDamage} poison damage (tier ${tier})` });
        }
        return [...prev, ...entries];
      });
    }, tickMs);

    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [enemy, player.equipment, player.stats.strength, player.stats.constitution, player.name, setCurrentView, tickMs]);

  useEffect(() => {
    // Auto-scroll para última entrada do log
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  useEffect(() => {
    // Restaurar preferência de velocidade: prioriza Player.settings, fallback para localStorage
    const fromPlayer = player.settings?.battleSpeedMs;
    if (fromPlayer && [600, 1000, 1500].includes(fromPlayer)) {
      setTickMs(fromPlayer);
      return;
    }
    try {
      const stored = localStorage.getItem('battleSpeedMs');
      const parsed = stored ? parseInt(stored, 10) : NaN;
      if (!Number.isNaN(parsed) && [600, 1000, 1500].includes(parsed)) {
        setTickMs(parsed);
      }
    } catch {}
  }, []);

  useEffect(() => {
    // Persistir preferência de velocidade em Player.settings e também em localStorage
    updatePlayer((draft) => {
      if (!draft.settings) draft.settings = {};
      draft.settings.battleSpeedMs = tickMs;
    });
    try {
      localStorage.setItem('battleSpeedMs', String(tickMs));
    } catch {}
  }, [tickMs, updatePlayer]);

  useEffect(() => {
    if (!enemy || resolved) return;
    if (eHP <= 0 || pHP <= 0) {
      setResolved(true);
      if (tickRef.current) {
        clearInterval(tickRef.current);
        tickRef.current = null;
      }

      const win = eHP <= 0 && pHP > 0;
      const lose = pHP <= 0 && eHP > 0;

      if (win) {
        setLogs((l) => [...l, { ts: Date.now(), text: `Victory against ${enemy.name}!` }]);
        addLog(`Defeated ${enemy.name}`);
        updateQuestProgress?.('defeat', enemy.id);
        const loot = enemy.rewards?.loot ?? [];
        updatePlayer((draft) => {
          draft.hp.current = Math.max(0, Math.min(draft.hp.max, pHP)); // mantém HP pós-batalha
          draft.gold += enemy.rewards?.gold ?? 1;
          draft.exp.current = Math.min(draft.exp.max, draft.exp.current + (enemy.rewards?.exp ?? 2));
          // adicionar loot ao inventário
          loot.forEach(({ id, quantity }) => {
            const existing = draft.inventory.find((inv) => inv.id === id);
            if (existing) existing.quantity += quantity;
            else draft.inventory.push({ id, quantity });
          });
          const hunting = draft.skills.find(s => s.id === 'hunting');
          if (hunting) hunting.value = (hunting.value || 0) + 0.4;
          draft.currentAction = null;
        });
        setOutcome('win');
        setReward({ gold: enemy.rewards?.gold ?? 1, exp: enemy.rewards?.exp ?? 2, loot });
        // Persiste histórico
        try {
          const rec = {
            ts: Date.now(),
            enemy: { id: enemy.id, name: enemy.name, tier: ENEMY_TIERS[enemy.id] ?? 1 },
            outcome: 'win' as const,
            reward: { gold: enemy.rewards?.gold ?? 0, exp: enemy.rewards?.exp ?? 0, loot },
            stats: {
              player: {
                hits: stats.playerHits,
                crits: stats.playerCrits,
                misses: stats.playerMisses,
                damageTotal: stats.playerDamageTotal,
                maxHit: stats.playerMaxHit,
                maxHitStreak: stats.playerMaxHitStreak,
                maxCritStreak: stats.playerMaxCritStreak,
              },
              enemy: {
                hits: stats.enemyHits,
                crits: stats.enemyCrits,
                misses: stats.enemyMisses,
                damageTotal: stats.enemyDamageTotal,
                maxHit: stats.enemyMaxHit,
                maxHitStreak: stats.enemyMaxHitStreak,
                maxCritStreak: stats.enemyMaxCritStreak,
              },
            },
          };
          const prev = JSON.parse(localStorage.getItem('battleHistory') || '[]');
          const next = [rec, ...prev].slice(0, 8);
          localStorage.setItem('battleHistory', JSON.stringify(next));
        } catch {}
        // Marca tile como limpo ao retornar para a região
        const ret = player.currentView.type === 'battle' ? player.currentView.returnTo : undefined;
        if (ret && ret.type === 'region' && lastEngagedRegionTile && lastEngagedRegionTile.regionId === ret.regionId) {
          markRegionTileCleared(ret.regionId, lastEngagedRegionTile.tile);
          const t = lastEngagedRegionTile.tile;
          addLog(`Tile limpo em <strong>${ret.regionId}</strong> (${t.q},${t.r}).`);
        }
      } else if (lose) {
        setLogs((l) => [...l, { ts: Date.now(), text: `Defeated by ${enemy.name}...` }]);
        addLog(`Lost to ${enemy.name}`);
        updatePlayer((draft) => {
          draft.hp.current = Math.max(1, Math.floor(draft.hp.max * 0.1));
          const hunting = draft.skills.find(s => s.id === 'hunting');
          if (hunting) hunting.value = (hunting.value || 0) + 0.2;
          draft.currentAction = null;
        });
        setOutcome('lose');
        // Persiste histórico
        try {
          const rec = {
            ts: Date.now(),
            enemy: { id: enemy.id, name: enemy.name, tier: ENEMY_TIERS[enemy.id] ?? 1 },
            outcome: 'lose' as const,
            reward: { gold: enemy.rewards?.gold ?? 0, exp: enemy.rewards?.exp ?? 0, loot: enemy.rewards?.loot ?? [] },
            stats: {
              player: {
                hits: stats.playerHits,
                crits: stats.playerCrits,
                misses: stats.playerMisses,
                damageTotal: stats.playerDamageTotal,
                maxHit: stats.playerMaxHit,
                maxHitStreak: stats.playerMaxHitStreak,
                maxCritStreak: stats.playerMaxCritStreak,
              },
              enemy: {
                hits: stats.enemyHits,
                crits: stats.enemyCrits,
                misses: stats.enemyMisses,
                damageTotal: stats.enemyDamageTotal,
                maxHit: stats.enemyMaxHit,
                maxHitStreak: stats.enemyMaxHitStreak,
                maxCritStreak: stats.enemyMaxCritStreak,
              },
            },
          };
          const prev = JSON.parse(localStorage.getItem('battleHistory') || '[]');
          const next = [rec, ...prev].slice(0, 8);
          localStorage.setItem('battleHistory', JSON.stringify(next));
        } catch {}
      } else {
        // Ambos 0: empate improvável, trata como vitória do jogador
        updatePlayer((draft) => {
          draft.hp.current = Math.max(1, Math.min(draft.hp.max, pHP));
          draft.currentAction = null;
        });
        setOutcome('draw');
        // Persiste histórico
        try {
          const rec = {
            ts: Date.now(),
            enemy: { id: enemy.id, name: enemy.name, tier: ENEMY_TIERS[enemy.id] ?? 1 },
            outcome: 'draw' as const,
            reward: { gold: enemy.rewards?.gold ?? 0, exp: enemy.rewards?.exp ?? 0, loot: enemy.rewards?.loot ?? [] },
            stats: {
              player: {
                hits: stats.playerHits,
                crits: stats.playerCrits,
                misses: stats.playerMisses,
                damageTotal: stats.playerDamageTotal,
                maxHit: stats.playerMaxHit,
                maxHitStreak: stats.playerMaxHitStreak,
                maxCritStreak: stats.playerMaxCritStreak,
              },
              enemy: {
                hits: stats.enemyHits,
                crits: stats.enemyCrits,
                misses: stats.enemyMisses,
                damageTotal: stats.enemyDamageTotal,
                maxHit: stats.enemyMaxHit,
                maxHitStreak: stats.enemyMaxHitStreak,
                maxCritStreak: stats.enemyMaxCritStreak,
              },
            },
          };
          const prev = JSON.parse(localStorage.getItem('battleHistory') || '[]');
          const next = [rec, ...prev].slice(0, 8);
          localStorage.setItem('battleHistory', JSON.stringify(next));
        } catch {}
      }
    }
  }, [eHP, pHP, enemy, updatePlayer, addLog, setCurrentView, player.currentView, updateQuestProgress, resolved]);

  const handleContinue = () => {
    if (player.currentView.type === 'battle' && player.currentView.returnTo) {
      setCurrentView(player.currentView.returnTo);
    } else {
      setCurrentView({ type: 'world' });
    }
  };

  const pPct = Math.round((pHP / player.hp.max) * 100);
  const ePct = enemy ? Math.round((eHP / enemy.hp) * 100) : 0;

  return (
    <div className="flex h-full w-full items-start justify-center p-4">
      <div className="w-full max-w-3xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-sm text-muted-foreground">Batalha</div>
          <div className="flex items-center gap-2">
            <button
              className="rounded border px-2 py-1 text-xs text-neutral-700"
              onClick={() => {
                setShowAnimations((prev) => {
                  const next = !prev;
                  try { localStorage.setItem('showAnimations', String(next)); } catch {}
                  return next;
                });
              }}
              title="Ativar/Desativar animações"
            >
              {showAnimations ? 'Animações: Ativas' : 'Animações: Desativadas'}
            </button>
            <button
              className="rounded bg-neutral-200 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-300"
              onClick={handleCloseBattle}
            >
              Fechar
            </button>
          </div>
        </div>
        <div className="rounded-md border p-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              className="font-semibold hover:underline"
              title="Ver atributos do jogador"
              onClick={() => setShowPlayerStats((s) => !s)}
            >
              {player.name}
            </button>
            <div className="text-sm flex items-center gap-2">
              HP {pHP}/{player.hp.max}
              {player.ailments?.poisoned && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="ml-2 text-xs rounded bg-purple-100 text-purple-700 px-2 py-0.5">Envenenado</span>
                    </TooltipTrigger>
                    <TooltipContent>
                      <span>Sofrendo dano por veneno. Use antídoto.</span>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {((player.ailments?.poisonResistUntil ?? 0) > Date.now()) && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="ml-2 text-xs rounded bg-green-100 text-green-700 px-2 py-0.5">Resistência</span>
                    </TooltipTrigger>
                    <TooltipContent>
                      <span>Resistente a veneno por {(() => { const ms = (player.ailments?.poisonResistUntil ?? 0) - Date.now(); const rem = Math.max(0, ms); const m = Math.floor(rem/60000); const s = Math.floor((rem%60000)/1000); return `${m}m ${s}s`; })()}</span>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {playerLastHit && (
                <span
                  className={cn(
                    "text-xs px-1 rounded transition-opacity",
                    showAnimations && "animate-[hit-float_900ms_ease-out]",
                    playerLastHit.type === 'miss'
                      ? "text-neutral-500 translate-x-[2px] opacity-80"
                      : playerLastHit.type === 'crit'
                        ? "text-red-600 font-semibold filter drop-shadow-[0_0_4px_rgba(220,38,38,0.6)] scale-105"
                        : "text-neutral-700"
                  )}
                >
                  {playerLastHit.type === 'miss' ? 'miss' : `-${playerLastHit.value}`}
                </span>
              )}
            </div>
          </div>
          <div className="mt-2 h-3 w-full rounded bg-neutral-200">
            <div
              className={cn(
                "h-3 rounded transition-all",
                "bg-green-500",
                showAnimations && playerDamagePulse && "animate-pulse",
                playerCritPulse && "bg-green-600 ring-2 ring-green-400",
                showAnimations && playerCritPulse && "animate-[bar-shake_300ms_ease-out]",
                playerMissPulse && "ring-2 ring-neutral-300",
                showAnimations && playerMissPulse && "animate-[miss-swipe_250ms_ease-out]"
              )}
              style={{ width: `${Math.max(0, Math.min(100, pPct))}%` }}
            />
          </div>
          <div className="mt-1 text-xs text-neutral-600">Streak: acertos {stats.playerHitStreak} • críticos {stats.playerCritStreak}</div>

          {showPlayerStats && (
            <div className="mt-3 rounded border bg-neutral-50 p-3 text-sm">
              <div className="flex items-center justify-between">
                <div className="font-semibold">Atributos do Jogador</div>
                <button
                  className="text-xs rounded bg-neutral-200 px-2 py-0.5 text-neutral-700 hover:bg-neutral-300"
                  onClick={() => setShowPlayerStats(false)}
                  title="Fechar atributos"
                >
                  Fechar
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div>
                  <div>Nome: {player.name}</div>
                  <div>HP Máx: {player.hp.max}</div>
                  <div>Força: {player.stats.strength}</div>
                  <div>Constituição: {player.stats.constitution}</div>
                </div>
                <div>
                  <div>
                    ATK Efetivo: {player.stats.strength + (Object.values(player.equipment || {}).reduce((acc: number, it: any) => acc + (it?.stats?.attack || 0), 0))}
                  </div>
                  <div>
                    DEF Efetiva: {player.stats.constitution + (Object.values(player.equipment || {}).reduce((acc: number, it: any) => acc + (it?.stats?.defense || 0), 0))}
                  </div>
                  <div className="mt-1">Equipamento:</div>
                  <ul className="list-disc pl-5">
                    <li>Principal: {player.equipment?.mainHand?.name || player.equipment?.mainHand?.id || '-'}</li>
                    <li>Secundário: {player.equipment?.offHand?.name || player.equipment?.offHand?.id || '-'}</li>
                    <li>Corpo: {player.equipment?.body?.name || player.equipment?.body?.id || '-'}</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-md border p-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              className="font-semibold hover:underline"
              title="Ver atributos do inimigo"
              onClick={() => setShowEnemyStats((s) => !s)}
            >
              {enemy?.name ?? "Unknown"}
            </button>
            <div className="text-sm flex items-center gap-2">HP {eHP}/{enemy?.hp ?? 0}
              {enemyLastHit && (
                <span
                  className={cn(
                    "text-xs px-1 rounded transition-opacity",
                    showAnimations && "animate-[hit-float_900ms_ease-out]",
                    enemyLastHit.type === 'miss'
                      ? "text-neutral-500 translate-x-[2px] opacity-80"
                      : enemyLastHit.type === 'crit'
                        ? "text-red-600 font-semibold filter drop-shadow-[0_0_4px_rgba(220,38,38,0.6)] scale-105"
                        : "text-neutral-700"
                  )}
                >
                  {enemyLastHit.type === 'miss' ? 'miss' : `-${enemyLastHit.value}`}
                </span>
              )}
            </div>
          </div>
          <div className="mt-2 h-3 w-full rounded bg-neutral-200">
            <div
              className={cn(
                "h-3 rounded transition-all",
                "bg-red-500",
                showAnimations && enemyDamagePulse && "animate-pulse",
                enemyCritPulse && "bg-red-600 ring-2 ring-red-400",
                showAnimations && enemyCritPulse && "animate-[bar-shake_300ms_ease-out]",
                enemyMissPulse && "ring-2 ring-neutral-300",
                showAnimations && enemyMissPulse && "animate-[miss-swipe_250ms_ease-out]"
              )}
              style={{ width: `${Math.max(0, Math.min(100, ePct))}%` }}
            />
          </div>
          <div className="mt-1 text-xs text-neutral-600">Streak: acertos {stats.enemyHitStreak} • críticos {stats.enemyCritStreak}</div>
          {showEnemyStats && enemy && (
            <div className="mt-3 rounded border bg-neutral-50 p-3 text-sm">
              <div className="flex items-center justify-between">
                <div className="font-semibold">Atributos</div>
                <button
                  className="text-xs rounded bg-neutral-200 px-2 py-0.5 text-neutral-700 hover:bg-neutral-300"
                  onClick={() => setShowEnemyStats(false)}
                  title="Fechar atributos"
                >
                  Fechar
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div>
                  <div>ID: {enemy.id}</div>
                  <div>Nome: {enemy.name}</div>
                  <div>Tier: {ENEMY_TIERS[enemy.id] ?? 1}</div>
                  <div>HP: {enemy.hp}</div>
                </div>
                <div>
                  <div>ATK: {enemy.attack}</div>
                  <div>DEF: {enemy.defense}</div>
                  <div>
                    Fraquezas: {enemy.weaknesses && enemy.weaknesses.length > 0 ? enemy.weaknesses.join(', ') : '—'}
                  </div>
                  <div>
                    Resistências: {enemy.resistances && enemy.resistances.length > 0 ? enemy.resistances.join(', ') : '—'}
                  </div>
                </div>
              </div>
              <div className="mt-2">
                <div className="font-semibold mb-1">Recompensas</div>
                <div>EXP: {enemy.rewards?.exp ?? 0} • Ouro: {enemy.rewards?.gold ?? 0}</div>
                {enemy.rewards?.loot && enemy.rewards.loot.length > 0 && (
                  <div className="mt-1">Itens: {enemy.rewards.loot.map((l, i) => `${l.id} x${l.quantity}`).join(', ')}</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Botões de opções de batalha - posicionados logo abaixo das barras de vida */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold text-neutral-700">Velocidade:</span>
            <button
              className={`rounded px-3 py-1 text-neutral-700 ${tickMs === 1500 ? 'bg-neutral-300' : 'bg-neutral-200'} hover:bg-neutral-300`}
              onClick={() => setTickMs(1500)}
              disabled={resolved}
            >
              Lento
            </button>
            <button
              className={`rounded px-3 py-1 text-neutral-700 ${tickMs === 1000 ? 'bg-neutral-300' : 'bg-neutral-200'} hover:bg-neutral-300`}
              onClick={() => setTickMs(1000)}
              disabled={resolved}
            >
              Normal
            </button>
            <button
              className={`rounded px-3 py-1 text-neutral-700 ${tickMs === 600 ? 'bg-neutral-300' : 'bg-neutral-200'} hover:bg-neutral-300`}
              onClick={() => setTickMs(600)}
              disabled={resolved}
            >
              Rápido
            </button>
          </div>
          <div className="flex justify-end gap-2">
          <button
            className="rounded bg-neutral-200 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-300"
            onClick={() => {
              // Resolver instantaneamente
              setEHP(0);
            }}
          >
            Skip
          </button>
          <button
            className="rounded bg-neutral-200 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-300"
            onClick={() => {
              // Usar primeira poção de cura disponível
              const invPotion = player.inventory.find((inv) => {
                const item = items.find((it) => it.id === inv.id);
                return item?.type === 'consumable' && !!item.effects?.heal && inv.quantity > 0;
              });
              if (!invPotion) {
                setLogs((l) => [...l, { ts: Date.now(), text: `No healing potion available.` }]);
                return;
              }
              handleUseItem(invPotion);
              setLogs((l) => [...l, { ts: Date.now(), text: `Used a potion.` }]);
              // Atualiza pHP local após cura
              const healedItem = items.find((it) => it.id === invPotion.id);
              const heal = healedItem?.effects?.heal ?? 0;
              if (heal > 0) {
                setPHP((hp) => Math.min(player.hp.max, hp + heal));
              }
            }}
          >
            Usar Poção de Cura
          </button>
          <button
            className="rounded bg-neutral-200 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-300"
            onClick={() => {
              // Usar primeira poção de buff disponível (força, defesa, velocidade)
              const invPotion = player.inventory.find((inv) => {
                const item = items.find((it) => it.id === inv.id);
                return item?.type === 'consumable' &&
                       (item.id === 'strength-potion' ||
                        item.id === 'defense-potion' ||
                        item.id === 'speed-potion' ||
                        item.id === 'mana-potion-basic') &&
                       inv.quantity > 0;
              });
              if (!invPotion) {
                setLogs((l) => [...l, { ts: Date.now(), text: `No buff potion available.` }]);
                return;
              }
              handleUseItem(invPotion);
              const potionItem = items.find((it) => it.id === invPotion.id);
              setLogs((l) => [...l, { ts: Date.now(), text: `Used ${potionItem?.name || 'buff potion'}.` }]);
            }}
          >
            Usar Poção de Buff
          </button>
          <button
            className={`rounded px-3 py-1 text-sm ${(!player.ailments?.poisoned || !player.inventory.some((inv) => { const item = items.find((it) => it.id === inv.id); return item?.type === 'consumable' && item.effects?.curePoison && inv.quantity > 0; })) ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed' : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'}`}
            disabled={!player.ailments?.poisoned || !player.inventory.some((inv) => { const item = items.find((it) => it.id === inv.id); return item?.type === 'consumable' && item.effects?.curePoison && inv.quantity > 0; })}
            onClick={() => {
              // Usar antídoto (anti-venom) se disponível
              const invAntidote = player.inventory.find((inv) => {
                const item = items.find((it) => it.id === inv.id);
                return item?.type === 'consumable' && item.effects?.curePoison && inv.quantity > 0;
              });
              if (!player.ailments?.poisoned) {
                setLogs((l) => [...l, { ts: Date.now(), text: `No poison to cure.` }]);
                return;
              }
              if (!invAntidote) {
                setLogs((l) => [...l, { ts: Date.now(), text: `No anti-venom available.` }]);
                return;
              }
              handleUseItem(invAntidote);
              const potionItem = items.find((it) => it.id === invAntidote.id);
              setLogs((l) => [...l, { ts: Date.now(), text: `Used ${potionItem?.name || 'anti-venom'}.` }]);
              // Atualiza pHP local após cura (se tiver heal)
              const heal = potionItem?.effects?.heal ?? 0;
              if (heal > 0) {
                setPHP((hp) => Math.min(player.hp.max, hp + heal));
              }
            }}
          >
            Usar Antídoto
          </button>
          <button
            className="rounded bg-neutral-200 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-300"
            onClick={() => {
              // Fugir da batalha
              if (tickRef.current) {
                clearInterval(tickRef.current);
                tickRef.current = null;
              }
              setResolved(true);
              addLog(`You fled from ${enemy?.name ?? 'the enemy'}.`);
              updatePlayer((draft) => {
                // pequeno custo: nada por enquanto, só encerrar ação
                draft.currentAction = null;
              });
              setOutcome('flee');
            }}
          >
            Fugir
          </button>
          </div>
        </div>

        {/* Painel de logs e loot - agora rolável */}
        <div className="rounded-md border p-4">
          <div className="mb-2 text-sm font-semibold">Registro de Batalha</div>
          <div className="grid grid-cols-2 gap-4 max-h-64 overflow-auto">
            <div>
              <div ref={logContainerRef} className="text-sm">
                {logs.map((l, idx) => {
                  const match = l.text.match(/\[(slashing|piercing|blunt|magic)\]$/);
                  const dmgT = match?.[1] || null;
                  const baseText = l.text.replace(/\s*\[(slashing|piercing|blunt|magic)\]$/, '').trim();
                  return (
                    <div
                      key={`${l.ts}-${idx}`}
                      className={cn(
                        "py-0.5",
                        l.text.includes('CRITS') ? "text-red-600 font-semibold" :
                        l.text.includes('misses') ? "text-neutral-500 italic" :
                        "text-neutral-700"
                      )}
                      title={l.text}
                    >
                      <span>{new Date(l.ts).toLocaleTimeString()} - {baseText}</span>
                      {dmgT && (
                        <span className={cn("ml-2 inline-block rounded px-2 py-0.5 text-xs", typeClasses[dmgT])}>
                          {dmgT}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="text-sm font-semibold mb-1">Loot</div>
              {resolved && outcome === 'win' && reward && reward.loot && reward.loot.length > 0 ? (
                <div className="text-sm">
                  {reward.loot.map((it, idx) => (
                    <div key={`${it.id}-${idx}`}>• {it.id} x{it.quantity}</div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">Loot aparece aqui ao fim da batalha.</div>
              )}
            </div>
          </div>
        </div>

        {resolved && (
          <div className="rounded-md border p-4 bg-neutral-50">
          <div className="mb-2 text-sm font-semibold">Batalha encerrada</div>
          <div className="text-sm mb-3">
            {outcome === 'win' && (
                <span>
                  Vitória contra {enemy?.name}. {reward ? `+${reward.gold} ouro, +${reward.exp} EXP.` : ''}
                </span>
              )}
              {outcome === 'lose' && (
                <span>Derrota contra {enemy?.name}. Você se recupera parcialmente.</span>
              )}
              {outcome === 'draw' && (
                <span>Empate improvável. Você segue em frente.</span>
              )}
              {outcome === 'flee' && (
                <span>Você fugiu da batalha.</span>
              )}
          </div>
          {/* Estatísticas resumidas */}
          <div className="rounded-md border p-3 mb-3">
            <div className="flex items-center justify-between mb-1">
              <div className="text-sm font-semibold">Estatísticas</div>
              <button
                className="text-xs rounded bg-neutral-200 px-2 py-0.5 text-neutral-700 hover:bg-neutral-300"
                onClick={() => {
                  setShowMicroChart((v) => {
                    try { localStorage.setItem('showMicroChart', String(!v)); } catch {}
                    return !v;
                  });
                }}
                title="Mostrar/ocultar gráfico de dano"
              >
                {showMicroChart ? 'Ocultar gráfico' : 'Mostrar gráfico'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <div className="font-semibold mb-1">Você</div>
                <div>Acertos: {stats.playerHits} ({(stats.playerHits + stats.playerMisses) > 0 ? Math.round((stats.playerHits / (stats.playerHits + stats.playerMisses)) * 100) : 0}%)</div>
                <div>Críticos: {stats.playerCrits}</div>
                <div>Erros: {stats.playerMisses}</div>
                <div>Dano total: {stats.playerDamageTotal}</div>
                <div>Maior dano: {stats.playerMaxHit}</div>
                <div>Média por hit: {stats.playerHits > 0 ? Math.round(stats.playerDamageTotal / stats.playerHits) : 0}</div>
                <div>Sequência máx. acertos: {stats.playerMaxHitStreak}</div>
                <div>Sequência máx. críticos: {stats.playerMaxCritStreak}</div>
                <div>Sequência atual acertos: {stats.playerHitStreak}</div>
                <div>Sequência atual críticos: {stats.playerCritStreak}</div>
              </div>
              <div>
                <div className="font-semibold mb-1">Inimigo</div>
                <div>Acertos: {stats.enemyHits} ({(stats.enemyHits + stats.enemyMisses) > 0 ? Math.round((stats.enemyHits / (stats.enemyHits + stats.enemyMisses)) * 100) : 0}%)</div>
                <div>Críticos: {stats.enemyCrits}</div>
                <div>Erros: {stats.enemyMisses}</div>
                <div>Dano total: {stats.enemyDamageTotal}</div>
                <div>Maior dano: {stats.enemyMaxHit}</div>
                <div>Média por hit: {stats.enemyHits > 0 ? Math.round(stats.enemyDamageTotal / stats.enemyHits) : 0}</div>
                <div>Sequência máx. acertos: {stats.enemyMaxHitStreak}</div>
                <div>Sequência máx. críticos: {stats.enemyMaxCritStreak}</div>
                <div>Sequência atual acertos: {stats.enemyHitStreak}</div>
                <div>Sequência atual críticos: {stats.enemyCritStreak}</div>
              </div>
            </div>
            {/* Micro gráfico de dano por turno */}
            {showMicroChart && (
            <div className="mt-3">
              <div className="text-sm font-semibold mb-1">Micro gráfico de dano (últimos {Math.max(stats.playerDamageTimeline.length, stats.enemyDamageTimeline.length)} ticks)</div>
              {(() => {
                const pMax = stats.playerDamageTimeline.length ? Math.max(...stats.playerDamageTimeline) : 0;
                const eMax = stats.enemyDamageTimeline.length ? Math.max(...stats.enemyDamageTimeline) : 0;
                const maxV = Math.max(pMax, eMax, 1);
                const BarRow = ({ values, color }:{ values:number[]; color:string }) => (
                  <div className="flex items-end gap-[2px] h-10">
                    {values.map((v, i) => (
                      <span
                        key={i}
                        className="inline-block w-[6px] rounded-sm"
                        style={{ height: `${Math.max(2, Math.round((v / maxV) * 40))}px`, backgroundColor: color }}
                        title={`${v}`}
                      />
                    ))}
                  </div>
                );
                return (
                  <div className="space-y-2">
                    <div>
                      <div className="text-xs text-neutral-600 mb-1">Você</div>
                      <BarRow values={stats.playerDamageTimeline} color="#16a34a" />
                    </div>
                    <div>
                      <div className="text-xs text-neutral-600 mb-1">Inimigo</div>
                      <BarRow values={stats.enemyDamageTimeline} color="#ef4444" />
                    </div>
                  </div>
                );
              })()}
            </div>
            )}
          </div>

          {/* Histórico de Batalhas */}
          {resolved && (
            <div className="rounded-md border p-3 mb-3">
              <div className="flex items-center justify-between mb-1">
                <div className="text-sm font-semibold">Histórico de Batalhas</div>
                <button
                  className="text-xs rounded bg-neutral-200 px-2 py-0.5 text-neutral-700 hover:bg-neutral-300"
                  onClick={() => { try { localStorage.removeItem('battleHistory'); } catch {} }}
                  title="Limpar histórico"
                >
                  Limpar
                </button>
              </div>
              {(() => {
                try {
                  const hist: any[] = JSON.parse(localStorage.getItem('battleHistory') || '[]');
                  if (!hist.length) return <div className="text-xs text-muted-foreground">Sem batalhas registradas.</div>;
                  return (
                    <div className="text-sm max-h-40 overflow-auto space-y-1">
                      {hist.map((h, i) => (
                        <div key={`${h.ts}-${i}`} className="flex items-center justify-between">
                          <div>
                            <span className="font-semibold">{h.enemy?.name || 'Enemy'}</span>
                            <span className="ml-2 text-xs text-neutral-500">Tier {h.enemy?.tier ?? '?'}</span>
                            <span className="ml-2 text-xs text-neutral-500">{new Date(h.ts).toLocaleString()}</span>
                          </div>
                          <div className={cn(
                            'text-xs rounded px-2 py-0.5',
                            h.outcome === 'win' ? 'bg-green-100 text-green-700' :
                            h.outcome === 'lose' ? 'bg-red-100 text-red-700' :
                            'bg-neutral-100 text-neutral-700'
                          )}>
                            {h.outcome}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                } catch {
                  return <div className="text-xs text-muted-foreground">Erro ao carregar histórico.</div>;
                }
              })()}
            </div>
          )}
          {/* Loot movido para coluna direita do painel de logs */}
          <div className="flex justify-end">
            <button
              className="rounded bg-neutral-200 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-300"
              onClick={handleContinue}
            >
              Continuar
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}