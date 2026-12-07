"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import { usePlayer } from "@/contexts/PlayerContext";
import CraftingPanel from "@/components/game/CraftingPanel";
import { cn } from "@/lib/utils";

/**
 * DungeonView (MVP)
 * - Renderiza um grid simples de salas (9x9) com caminho central e algumas salas especiais
 * - Mostra um header com informações básicas e botão de voltar
 * - Exibe o CraftingPanel com override de estações disponíveis (ex.: Kitchen T1 dentro da dungeon)
 */
export default function DungeonView() {
  const { player, setCurrentView, handleCraftItem } = usePlayer();

  if (player.currentView.type !== "dungeon") {
    return null;
  }

  const { dungeonId, seed, theme, returnTo } = player.currentView;

  // Layout mínimo fixo para MVP (pode evoluir para geração por seed)
  const size = 9;
  const rooms: ("wall" | "path" | "treasure" | "altar")[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      // Corredor principal em cruz
      if (r === Math.floor(size / 2) || c === Math.floor(size / 2)) return "path";
      // Sala de tesouro no canto superior direito
      if (r === 1 && c === size - 2) return "treasure";
      // Altar no centro
      if (r === Math.floor(size / 2) && c === Math.floor(size / 2)) return "altar";
      return "wall";
    })
  );

  const palette: Record<(typeof rooms)[number][number], string> = {
    wall: "bg-muted/40",
    path: "bg-primary/20",
    treasure: "bg-yellow-500/30",
    altar: "bg-purple-500/30",
  };

  // Estações dentro da dungeon (exemplo: cozinha improvisada T1 para poções/comidas simples)
  const dungeonStations: Record<string, number> = { kitchen: 1 };

  return (
    <div className="flex flex-col w-full h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-background/60">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (returnTo) {
                setCurrentView(returnTo);
              } else {
                setCurrentView({ type: "world" });
              }
            }}
          >
            Voltar
          </Button>
          <div className="flex flex-col leading-tight">
            <span className="font-semibold">Dungeon: {dungeonId}</span>
            <span className="text-xs text-muted-foreground">
              {theme ? `Tema: ${theme}` : "Tema: demo-cripta"} {seed ? `• Seed: ${seed}` : ""}
            </span>
          </div>
        </div>
      </div>

      {/* Corpo: Grid da Dungeon + Painel de Crafting */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-3 p-3">
        {/* Grid da Dungeon */}
        <div className="flex items-center justify-center">
          <div
            className="grid"
            style={{
              gridTemplateColumns: `repeat(${size}, 28px)`,
              gridTemplateRows: `repeat(${size}, 28px)`,
              gap: "3px",
            }}
          >
            {rooms.map((row, r) =>
              row.map((cell, c) => (
                <div
                  key={`${r}-${c}`}
                  className={cn(
                    "rounded-sm border",
                    palette[cell],
                    cell === "path" && "border-primary/40",
                    cell === "treasure" && "border-yellow-500/50",
                    cell === "altar" && "border-purple-500/50"
                  )}
                  title={
                    cell === "wall"
                      ? "Parede"
                      : cell === "path"
                      ? "Corredor"
                      : cell === "treasure"
                      ? "Sala do Tesouro"
                      : "Altar"
                  }
                />
              ))
            )}
          </div>
        </div>

        {/* Painel lateral: Crafting dentro da dungeon */}
        <div className="border rounded-md p-2 bg-background/60">
          <h3 className="text-sm font-semibold mb-2">Acampamento da Dungeon</h3>
          <p className="text-xs text-muted-foreground mb-3">
            Há uma estação improvisada de cozinha (T1) disponível neste nível.
          </p>
          <CraftingPanel
            player={player}
            onCraft={(recipe) => handleCraftItem(recipe)}
            // Override opcional para disponibilizar estação interna à dungeon
            availableStationsOverride={dungeonStations}
          />
        </div>
      </div>
    </div>
  );
}