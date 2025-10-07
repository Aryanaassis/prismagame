"use client";

import React, { useState } from "react";
import GameView from "@/components/game/GameView";
import { AxialCoordinates } from "@/lib/types";
import { useRouter } from 'next/navigation';

export default function WorldMapPage() {
  const router = useRouter();

  const handleHexClick = (q: number, r: number) => {
    // Navigate to the region view for the clicked hex
    router.push(`/game/region/${q}_${r}`);
  };

  return (
    <div className="flex-grow p-4 flex flex-col h-full">
       <GameView
            onHexClick={handleHexClick}
          />
    </div>
  );
}
