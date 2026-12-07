'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { loadCropSpawnConfig, saveCropSpawnConfig, defaultCropSpawnConfig, cropResources } from '@/lib/crop-spawn-config';
import { CropSpawnConfig } from '@/lib/types';
import { Leaf } from 'lucide-react';

const CropSpawnManager: React.FC = () => {
  const [config, setConfig] = useState<Record<string, CropSpawnConfig>>({});
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    const savedConfig = loadCropSpawnConfig();
    setConfig(savedConfig);
  }, []);

  const handleToggle = (biome: string) => {
    setConfig(prev => ({
      ...prev,
      [biome]: {
        ...prev[biome],
        enabled: !prev[biome].enabled
      }
    }));
    setHasChanges(true);
  };

  const handleChanceChange = (biome: string, chance: number) => {
    setConfig(prev => ({
      ...prev,
      [biome]: {
        ...prev[biome],
        chance: Math.max(0, Math.min(1, chance))
      }
    }));
    setHasChanges(true);
  };

  const handleSave = () => {
    saveCropSpawnConfig(config);
    setHasChanges(false);
  };

  const handleReset = () => {
    setConfig(defaultCropSpawnConfig);
    setHasChanges(true);
  };

  const getBiomeDisplayName = (biome: string): string => {
    const names: Record<string, string> = {
      plains: 'Planícies',
      forest: 'Floresta',
      mountain: 'Montanha',
      swamp: 'Pântano',
      desert: 'Deserto',
      tundra: 'Tundra'
    };
    return names[biome] || biome;
  };

  const getCropForBiome = (biome: string) => {
    return cropResources.find(crop => crop.biome === biome);
  };

  if (Object.keys(config).length === 0) {
    return <div>Carregando configurações...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Configuração de Spawn de Plantações</h2>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            onClick={handleReset}
            disabled={!hasChanges}
          >
            Restaurar Padrões
          </Button>
          <Button 
            onClick={handleSave}
            disabled={!hasChanges}
          >
            Salvar Configurações
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.entries(config).map(([biome, biomeConfig]) => {
          const crop = getCropForBiome(biome);
          
          return (
            <Card key={biome} className="relative">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Leaf className="w-5 h-5 text-green-500" />
                  {getBiomeDisplayName(biome)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor={`${biome}-enabled`} className="text-sm font-medium">
                    Ativar Spawn
                  </Label>
                  <Switch
                    id={`${biome}-enabled`}
                    checked={biomeConfig.enabled}
                    onCheckedChange={() => handleToggle(biome)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor={`${biome}-chance`} className="text-sm font-medium">
                    Chance de Spawn: {(biomeConfig.chance * 100).toFixed(1)}%
                  </Label>
                  <Input
                    id={`${biome}-chance`}
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={(biomeConfig.chance * 100).toFixed(1)}
                    onChange={(e) => handleChanceChange(biome, parseFloat(e.target.value) / 100)}
                    disabled={!biomeConfig.enabled}
                  />
                </div>

                {crop && (
                  <div className="text-sm text-muted-foreground space-y-1">
                    <div><strong>Plantação:</strong> {crop.name}</div>
                    <div><strong>Tier:</strong> {crop.tier}</div>
                    <div><strong>Sprite:</strong> {crop.spriteId}</div>
                  </div>
                )}

                <div className="text-xs text-muted-foreground">
                  <strong>Condições:</strong> Apenas em tiles vazios (sem recursos, inimigos, NPCs)
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Informações do Sistema</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p><strong>Total de Plantações:</strong> {cropResources.length}</p>
          <p><strong>Biomas Ativos:</strong> {Object.values(config).filter(c => c.enabled).length}</p>
          <p><strong>Chance Média:</strong> {(Object.values(config).reduce((sum, c) => sum + c.chance, 0) / Object.values(config).length * 100).toFixed(1)}%</p>
          <p className="text-muted-foreground">
            As plantações aparecem raramente em seus respectivos biomas, apenas em tiles completamente vazios.
            Cada bioma tem uma plantação específica por tier.
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

export default CropSpawnManager;