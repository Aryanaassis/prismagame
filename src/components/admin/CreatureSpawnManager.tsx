'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { 
  CreatureSpawnSettings, 
  loadCreatureSpawnConfig, 
  saveCreatureSpawnConfig, 
  resetCreatureSpawnConfig,
  formatPercentage 
} from '@/lib/creature-spawn-config';

export default function CreatureSpawnManager() {
  const [config, setConfig] = useState<CreatureSpawnSettings>(loadCreatureSpawnConfig());

  // Carregar configuração ao montar o componente
  useEffect(() => {
    setConfig(loadCreatureSpawnConfig());
  }, []);

  // Salvar configuração quando ela mudar
  useEffect(() => {
    saveCreatureSpawnConfig(config);
  }, [config]);

  const handleConfigChange = (biome: keyof CreatureSpawnSettings, field: keyof CreatureSpawnSettings['forest'], value: any) => {
    setConfig(prev => ({
      ...prev,
      [biome]: {
        ...prev[biome],
        [field]: value
      }
    }));
  };

  const handleChanceChange = (biome: keyof CreatureSpawnSettings, value: string) => {
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue >= 0 && numValue <= 1) {
      handleConfigChange(biome, 'chance', numValue);
    }
  };

  const handleReset = () => {
    const defaultConfig = resetCreatureSpawnConfig();
    setConfig(defaultConfig);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Configuração de Spawn de Criaturas</CardTitle>
          <CardDescription>
            Configure as chances de spawn de criaturas por bioma. Valores entre 0 e 1 (0% a 100%).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Floresta */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Floresta</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="forest-enabled">Habilitar Spawn</Label>
                <Switch
                  id="forest-enabled"
                  checked={config.forest.enabled}
                  onCheckedChange={(checked) => handleConfigChange('forest', 'enabled', checked)}
                />
              </div>
              
              <div>
                <Label htmlFor="forest-chance">Chance de Spawn</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="forest-chance"
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={config.forest.chance}
                    onChange={(e) => handleChanceChange('forest', e.target.value)}
                    disabled={!config.forest.enabled}
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.forest.chance)}
                  </span>
                </div>
              </div>
              
              <div>
                <Label>Criaturas Disponíveis</Label>
                <div className="text-sm text-muted-foreground mt-1">
                  {config.forest.creatureIds.join(', ')}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Montanha */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Montanha</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="mountain-enabled">Habilitar Spawn</Label>
                <Switch
                  id="mountain-enabled"
                  checked={config.mountain.enabled}
                  onCheckedChange={(checked) => handleConfigChange('mountain', 'enabled', checked)}
                />
              </div>
              
              <div>
                <Label htmlFor="mountain-chance">Chance de Spawn</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="mountain-chance"
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={config.mountain.chance}
                    onChange={(e) => handleChanceChange('mountain', e.target.value)}
                    disabled={!config.mountain.enabled}
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.mountain.chance)}
                  </span>
                </div>
              </div>
              
              <div>
                <Label>Criaturas Disponíveis</Label>
                <div className="text-sm text-muted-foreground mt-1">
                  {config.mountain.creatureIds.join(', ')}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Planície */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Planície</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="plains-enabled">Habilitar Spawn</Label>
                <Switch
                  id="plains-enabled"
                  checked={config.plains.enabled}
                  onCheckedChange={(checked) => handleConfigChange('plains', 'enabled', checked)}
                />
              </div>
              
              <div>
                <Label htmlFor="plains-chance">Chance de Spawn</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="plains-chance"
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={config.plains.chance}
                    onChange={(e) => handleChanceChange('plains', e.target.value)}
                    disabled={!config.plains.enabled}
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.plains.chance)}
                  </span>
                </div>
              </div>
              
              <div>
                <Label>Criaturas Disponíveis</Label>
                <div className="text-sm text-muted-foreground mt-1">
                  {config.plains.creatureIds.join(', ')}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Água */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Água</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="water-enabled">Habilitar Spawn</Label>
                <Switch
                  id="water-enabled"
                  checked={config.water.enabled}
                  onCheckedChange={(checked) => handleConfigChange('water', 'enabled', checked)}
                />
              </div>
              
              <div>
                <Label htmlFor="water-chance">Chance de Spawn</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="water-chance"
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={config.water.chance}
                    onChange={(e) => handleChanceChange('water', e.target.value)}
                    disabled={!config.water.enabled}
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.water.chance)}
                  </span>
                </div>
              </div>
              
              <div>
                <Label>Criaturas Disponíveis</Label>
                <div className="text-sm text-muted-foreground mt-1">
                  {config.water.creatureIds.join(', ')}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Deserto */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Deserto</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="desert-enabled">Habilitar Spawn</Label>
                <Switch
                  id="desert-enabled"
                  checked={config.desert.enabled}
                  onCheckedChange={(checked) => handleConfigChange('desert', 'enabled', checked)}
                />
              </div>
              
              <div>
                <Label htmlFor="desert-chance">Chance de Spawn</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="desert-chance"
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={config.desert.chance}
                    onChange={(e) => handleChanceChange('desert', e.target.value)}
                    disabled={!config.desert.enabled}
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.desert.chance)}
                  </span>
                </div>
              </div>
              
              <div>
                <Label>Criaturas Disponíveis</Label>
                <div className="text-sm text-muted-foreground mt-1">
                  {config.desert.creatureIds.join(', ')}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Resumo e Ações */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Resumo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-sm space-y-1">
                <div>Floresta: {config.forest.enabled ? formatPercentage(config.forest.chance) : 'Desativado'}</div>
                <div>Montanha: {config.mountain.enabled ? formatPercentage(config.mountain.chance) : 'Desativado'}</div>
                <div>Planície: {config.plains.enabled ? formatPercentage(config.plains.chance) : 'Desativado'}</div>
                <div>Água: {config.water.enabled ? formatPercentage(config.water.chance) : 'Desativado'}</div>
                <div>Deserto: {config.desert.enabled ? formatPercentage(config.desert.chance) : 'Desativado'}</div>
              </div>
              
              <div className="flex gap-2">
                <Button onClick={handleReset} variant="outline">
                  Resetar para Padrão
                </Button>
              </div>
            </CardContent>
          </Card>
        </CardContent>
      </Card>
    </div>
  );
}