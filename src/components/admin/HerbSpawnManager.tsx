'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { herbSpawnConfig } from '@/lib/herb-spawn-config';
import { herbs } from '@/lib/alchemy-data';

interface HerbSpawnSettings {
  [key: string]: {
    enabled: boolean;
    baseChance: number;
    maxPerRegion: number;
    respawnTime: number;
  };
}

export function HerbSpawnManager() {
  const [settings, setSettings] = useState<HerbSpawnSettings>({});
  const [selectedBiome, setSelectedBiome] = useState<string>('forest');

  // Inicializar configurações
  useEffect(() => {
    const initialSettings: HerbSpawnSettings = {};
    herbSpawnConfig.forEach(config => {
      initialSettings[`${config.herbId}-${config.biome}`] = {
        enabled: true,
        baseChance: config.baseChance,
        maxPerRegion: config.maxPerRegion,
        respawnTime: config.respawnTime
      };
    });
    setSettings(initialSettings);
  }, []);

  const filteredConfigs = herbSpawnConfig.filter(config => config.biome === selectedBiome);

  const handleSettingChange = (key: string, field: string, value: any) => {
    setSettings(prev => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: value
      }
    }));
  };

  const saveSettings = () => {
    // Aqui você implementaria a lógica para salvar as configurações
    // Por exemplo, salvar no localStorage ou enviar para uma API
    console.log('Salvando configurações:', settings);
    alert('Configurações de spawn de ervas salvas!');
  };

  const resetToDefault = () => {
    const defaultSettings: HerbSpawnSettings = {};
    herbSpawnConfig.forEach(config => {
      defaultSettings[`${config.herbId}-${config.biome}`] = {
        enabled: true,
        baseChance: config.baseChance,
        maxPerRegion: config.maxPerRegion,
        respawnTime: config.respawnTime
      };
    });
    setSettings(defaultSettings);
  };

  const getHerbName = (herbId: string) => {
    const herb = herbs.find(h => h.id === herbId);
    return herb ? herb.name : herbId;
  };

  const getHerbTier = (herbId: string) => {
    const herb = herbs.find(h => h.id === herbId);
    return herb ? herb.tier : 1;
  };

  const getTierColor = (tier: number) => {
    switch (tier) {
      case 1: return 'text-green-600';
      case 2: return 'text-blue-600';
      case 3: return 'text-purple-600';
      case 4: return 'text-orange-600';
      default: return 'text-gray-600';
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Gerenciador de Spawn de Ervas</CardTitle>
        <CardDescription>
          Configure as taxas de spawn e limites de ervas por bioma
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Seletor de Bioma */}
        <div className="space-y-2">
          <Label htmlFor="biome-select">Bioma</Label>
          <Select value={selectedBiome} onValueChange={setSelectedBiome}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione um bioma" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="forest">Floresta</SelectItem>
              <SelectItem value="mountain">Montanha</SelectItem>
              <SelectItem value="desert">Deserto</SelectItem>
              <SelectItem value="tundra">Tundra</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Lista de Ervas do Bioma Selecionado */}
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-semibold">Ervas do Bioma</h3>
            <div className="flex gap-2">
              <Button variant="outline" onClick={resetToDefault}>
                Restaurar Padrões
              </Button>
              <Button onClick={saveSettings}>
                Salvar Configurações
              </Button>
            </div>
          </div>

          {filteredConfigs.map(config => {
            const settingKey = `${config.herbId}-${config.biome}`;
            const setting = settings[settingKey];
            const herbName = getHerbName(config.herbId);
            const herbTier = getHerbTier(config.herbId);

            if (!setting) return null;

            return (
              <Card key={settingKey} className="p-4">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className={`font-semibold ${getTierColor(herbTier)}`}>
                      {herbName} <span className="text-sm text-gray-500">(Tier {herbTier})</span>
                    </h4>
                    <p className="text-sm text-gray-600">
                      Nível mínimo: {config.minLevel}
                    </p>
                  </div>
                  <Switch
                    checked={setting.enabled}
                    onCheckedChange={(checked) => 
                      handleSettingChange(settingKey, 'enabled', checked)
                    }
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Chance Base */}
                  <div className="space-y-2">
                    <Label htmlFor={`chance-${settingKey}`}>
                      Chance Base (%)
                    </Label>
                    <Input
                      id={`chance-${settingKey}`}
                      type="number"
                      min="0"
                      max="100"
                      value={setting.baseChance}
                      onChange={(e) => 
                        handleSettingChange(settingKey, 'baseChance', Number(e.target.value))
                      }
                      disabled={!setting.enabled}
                    />
                    <p className="text-xs text-gray-500">
                      Padrão: {config.baseChance}%
                    </p>
                  </div>

                  {/* Máximo por Região */}
                  <div className="space-y-2">
                    <Label htmlFor={`max-${settingKey}`}>
                      Máximo por Região
                    </Label>
                    <Input
                      id={`max-${settingKey}`}
                      type="number"
                      min="1"
                      max="50"
                      value={setting.maxPerRegion}
                      onChange={(e) => 
                        handleSettingChange(settingKey, 'maxPerRegion', Number(e.target.value))
                      }
                      disabled={!setting.enabled}
                    />
                    <p className="text-xs text-gray-500">
                      Padrão: {config.maxPerRegion}
                    </p>
                  </div>

                  {/* Tempo de Respawn */}
                  <div className="space-y-2">
                    <Label htmlFor={`respawn-${settingKey}`}>
                      Respawn (min)
                    </Label>
                    <Input
                      id={`respawn-${settingKey}`}
                      type="number"
                      min="1"
                      max="1000"
                      value={setting.respawnTime}
                      onChange={(e) => 
                        handleSettingChange(settingKey, 'respawnTime', Number(e.target.value))
                      }
                      disabled={!setting.enabled}
                    />
                    <p className="text-xs text-gray-500">
                      Padrão: {config.respawnTime} min
                    </p>
                  </div>
                </div>

                {/* Modificadores de Condições */}
                <div className="mt-4 p-3 bg-gray-50 rounded-lg">
                  <h5 className="text-sm font-medium mb-2">Modificadores de Condições</h5>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="font-medium">Estações:</span>
                      <ul className="text-gray-600">
                        {Object.entries(config.seasonalModifiers).map(([season, mod]) => (
                          <li key={season}>
                            {season}: {mod}x
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <span className="font-medium">Clima:</span>
                      <ul className="text-gray-600">
                        {Object.entries(config.weatherModifiers).map(([weather, mod]) => (
                          <li key={weather}>
                            {weather}: {mod}x
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <span className="font-medium">Horário:</span>
                      <ul className="text-gray-600">
                        {Object.entries(config.timeModifiers).map(([time, mod]) => (
                          <li key={time}>
                            {time}: {mod}x
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <span className="font-medium">Informações:</span>
                      <ul className="text-gray-600">
                        <li>Nível: {config.minLevel}+</li>
                        <li>Nível: {config.minLevel}+</li>
                        <li>Bioma: {config.biome}</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Estatísticas do Bioma */}
        <Card className="p-4 bg-blue-50">
          <h3 className="font-semibold mb-2">Estatísticas do Bioma</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="font-medium">Total de Ervas:</span>
              <p>{filteredConfigs.length}</p>
            </div>
            <div>
              <span className="font-medium">Ervas Ativas:</span>
              <p>
                {filteredConfigs.filter(config => 
                  settings[`${config.herbId}-${config.biome}`]?.enabled
                ).length}
              </p>
            </div>
            <div>
              <span className="font-medium">Tier Médio:</span>
              <p>
                {(
                  filteredConfigs.reduce((sum, config) => 
                    sum + getHerbTier(config.herbId), 0
                  ) / filteredConfigs.length
                ).toFixed(1)}
              </p>
            </div>
            <div>
              <span className="font-medium">Chance Total:</span>
              <p>
                {filteredConfigs.reduce((sum, config) => {
                  const setting = settings[`${config.herbId}-${config.biome}`];
                  return sum + (setting?.enabled ? setting.baseChance : 0);
                }, 0)}%
              </p>
            </div>
          </div>
        </Card>
      </CardContent>
    </Card>
  );
}