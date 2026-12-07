'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { NPCSpawnConfig, loadNPCSpawnConfig, saveNPCSpawnConfig, resetNPCSpawnConfig, defaultNPCSpawnConfig } from '@/lib/npc-spawn-config';

export const NPCSpawnManager: React.FC = () => {
  const { toast } = useToast();
  const [config, setConfig] = useState<NPCSpawnConfig>(defaultNPCSpawnConfig);

  // Carregar configuração ao montar o componente
  useEffect(() => {
    setConfig(loadNPCSpawnConfig());
  }, []);

  // Salvar configuração quando ela mudar
  useEffect(() => {
    saveNPCSpawnConfig(config);
  }, [config]);

  const handleConfigChange = (biome: keyof NPCSpawnConfig, field: string, value: any) => {
    setConfig(prev => ({
      ...prev,
      [biome]: {
        ...prev[biome],
        [field]: value
      }
    }));
  };

  const handleChanceChange = (biome: keyof NPCSpawnConfig, value: string) => {
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue >= 0 && numValue <= 1) {
      handleConfigChange(biome, 'chance', numValue);
    }
  };

  const handleNPCIdsChange = (biome: keyof NPCSpawnConfig, value: string) => {
    const npcIds = value.split(',').map(id => id.trim()).filter(id => id.length > 0);
    handleConfigChange(biome, 'npcIds', npcIds);
  };

  const handleReset = () => {
    const defaultConfig = resetNPCSpawnConfig();
    setConfig(defaultConfig);
    toast({
      title: 'Configuração resetada',
      description: 'Configurações de spawn de NPCs foram resetadas para os valores padrão.',
    });
  };

  const handleSave = () => {
    saveNPCSpawnConfig(config);
    toast({
      title: 'Configuração salva',
      description: 'Configurações de spawn de NPCs foram salvas com sucesso.',
    });
  };

  const formatPercentage = (value: number) => `${(value * 100).toFixed(1)}%`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Gerenciador de Spawn de NPCs</CardTitle>
        <CardDescription>
          Configure as porcentagens de spawn de NPCs por bioma. Valores entre 0 (0%) e 1 (100%).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Forest */}
        <div className="space-y-4 p-4 border rounded-lg">
          <div className="flex items-center justify-between">
            <Label htmlFor="forest-enabled" className="text-lg font-semibold">Floresta</Label>
            <Switch
              id="forest-enabled"
              checked={config.forest.enabled}
              onCheckedChange={(checked) => handleConfigChange('forest', 'enabled', checked)}
            />
          </div>
          {config.forest.enabled && (
            <div className="space-y-3">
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
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.forest.chance)}
                  </span>
                </div>
              </div>
              <div>
                <Label htmlFor="forest-npcids">IDs dos NPCs (separados por vírgula)</Label>
                <Input
                  id="forest-npcids"
                  value={config.forest.npcIds.join(', ')}
                  onChange={(e) => handleNPCIdsChange('forest', e.target.value)}
                  placeholder="npc-1, npc-5, npc-7"
                />
              </div>
            </div>
          )}
        </div>

        {/* Mountain */}
        <div className="space-y-4 p-4 border rounded-lg">
          <div className="flex items-center justify-between">
            <Label htmlFor="mountain-enabled" className="text-lg font-semibold">Montanha</Label>
            <Switch
              id="mountain-enabled"
              checked={config.mountain.enabled}
              onCheckedChange={(checked) => handleConfigChange('mountain', 'enabled', checked)}
            />
          </div>
          {config.mountain.enabled && (
            <div className="space-y-3">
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
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.mountain.chance)}
                  </span>
                </div>
              </div>
              <div>
                <Label htmlFor="mountain-npcids">IDs dos NPCs (separados por vírgula)</Label>
                <Input
                  id="mountain-npcids"
                  value={config.mountain.npcIds.join(', ')}
                  onChange={(e) => handleNPCIdsChange('mountain', e.target.value)}
                  placeholder="npc-2, npc-6"
                />
              </div>
            </div>
          )}
        </div>

        {/* Plains */}
        <div className="space-y-4 p-4 border rounded-lg">
          <div className="flex items-center justify-between">
            <Label htmlFor="plains-enabled" className="text-lg font-semibold">Planície</Label>
            <Switch
              id="plains-enabled"
              checked={config.plains.enabled}
              onCheckedChange={(checked) => handleConfigChange('plains', 'enabled', checked)}
            />
          </div>
          {config.plains.enabled && (
            <div className="space-y-3">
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
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.plains.chance)}
                  </span>
                </div>
              </div>
              <div>
                <Label htmlFor="plains-npcids">IDs dos NPCs (separados por vírgula)</Label>
                <Input
                  id="plains-npcids"
                  value={config.plains.npcIds.join(', ')}
                  onChange={(e) => handleNPCIdsChange('plains', e.target.value)}
                  placeholder="npc-3, npc-4"
                />
              </div>
            </div>
          )}
        </div>

        {/* Water */}
        <div className="space-y-4 p-4 border rounded-lg">
          <div className="flex items-center justify-between">
            <Label htmlFor="water-enabled" className="text-lg font-semibold">Água</Label>
            <Switch
              id="water-enabled"
              checked={config.water.enabled}
              onCheckedChange={(checked) => handleConfigChange('water', 'enabled', checked)}
            />
          </div>
          {config.water.enabled && (
            <div className="space-y-3">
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
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.water.chance)}
                  </span>
                </div>
              </div>
              <div>
                <Label htmlFor="water-npcids">IDs dos NPCs (separados por vírgula)</Label>
                <Input
                  id="water-npcids"
                  value={config.water.npcIds.join(', ')}
                  onChange={(e) => handleNPCIdsChange('water', e.target.value)}
                  placeholder="npc-8, npc-9"
                />
              </div>
            </div>
          )}
        </div>

        {/* Desert */}
        <div className="space-y-4 p-4 border rounded-lg">
          <div className="flex items-center justify-between">
            <Label htmlFor="desert-enabled" className="text-lg font-semibold">Deserto</Label>
            <Switch
              id="desert-enabled"
              checked={config.desert.enabled}
              onCheckedChange={(checked) => handleConfigChange('desert', 'enabled', checked)}
            />
          </div>
          {config.desert.enabled && (
            <div className="space-y-3">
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
                  />
                  <span className="text-sm text-muted-foreground min-w-[60px]">
                    {formatPercentage(config.desert.chance)}
                  </span>
                </div>
              </div>
              <div>
                <Label htmlFor="desert-npcids">IDs dos NPCs (separados por vírgula)</Label>
                <Input
                  id="desert-npcids"
                  value={config.desert.npcIds.join(', ')}
                  onChange={(e) => handleNPCIdsChange('desert', e.target.value)}
                  placeholder="npc-10, npc-11"
                />
              </div>
            </div>
          )}
        </div>

        {/* Ações */}
        <div className="flex gap-4 pt-4">
          <Button onClick={handleSave} className="flex-1">
            Salvar Configuração
          </Button>
          <Button onClick={handleReset} variant="outline" className="flex-1">
            Resetar para Padrão
          </Button>
        </div>

        {/* Resumo */}
        <div className="p-4 bg-muted rounded-lg">
          <h4 className="font-semibold mb-2">Resumo das Configurações Atuais:</h4>
          <div className="text-sm space-y-1">
            <div>Floresta: {config.forest.enabled ? formatPercentage(config.forest.chance) : 'Desativado'}</div>
            <div>Montanha: {config.mountain.enabled ? formatPercentage(config.mountain.chance) : 'Desativado'}</div>
            <div>Planície: {config.plains.enabled ? formatPercentage(config.plains.chance) : 'Desativado'}</div>
            <div>Água: {config.water.enabled ? formatPercentage(config.water.chance) : 'Desativado'}</div>
            <div>Deserto: {config.desert.enabled ? formatPercentage(config.desert.chance) : 'Desativado'}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};