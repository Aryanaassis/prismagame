import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Beaker, FlaskConical, Clock, Thermometer, Zap } from 'lucide-react';
import { potions } from '@/lib/alchemy-data';
import { Player } from '@/lib/types';
import { Potion, Ingredient, AlchemicalProcess, PotionEffect } from '@/lib/alchemy-types';
import { usePlayer } from '@/contexts/PlayerContext';
import { ItemIcon } from './item-icons';

interface AlchemyLabPanelProps {
  player: Player;
  onBrew: (potion: Potion) => void;
}

const AlchemyLabPanel = ({ player, onBrew }: AlchemyLabPanelProps) => {
  const { items } = usePlayer();

  const getItemById = (id: string) => items.find(i => i.id === id);

  // Verificar se o jogador tem os ingredientes necessários
  const hasRequiredIngredients = (potion: Potion) => {
    const hasIngredients = potion.ingredients.every((ingredient: Ingredient) => {
      const invItem = player.inventory.find((i) => i.id === ingredient.id);
      return invItem && invItem.quantity >= ingredient.quantity;
    });
    return hasIngredients;
  };

  // Verificar se o jogador tem o equipamento necessário
  const hasRequiredEquipment = (potion: Potion) => {
    const requiredEquipment = potion.process.equipment;
    // TODO: Integrar com player.availableEquipment
    return requiredEquipment.length > 0; // Por enquanto, assumir que tem equipamento básico
  };

  // Verificar se o jogador tem nível de habilidade suficiente
  const hasRequiredSkill = (potion: Potion) => {
    // TODO: Integrar com sistema de habilidades de alquimia
    const playerAlchemyLevel = 1; // TODO: Integrar com sistema de habilidades de alquimia
    return playerAlchemyLevel >= potion.tier * 10; // Nível 10 por tier
  };

  const canBrew = (potion: Potion) => {
    return hasRequiredIngredients(potion) && hasRequiredEquipment(potion) && hasRequiredSkill(potion);
  };

  // Obter ícone do processo
  const getProcessIcon = (processType: string) => {
    switch (processType) {
      case 'infusion': return <Beaker className="h-4 w-4" />;
      case 'distillation': return <FlaskConical className="h-4 w-4" />;
      case 'fusion': return <Zap className="h-4 w-4" />;
      case 'crystallization': return <FlaskConical className="h-4 w-4" />;
      default: return <Beaker className="h-4 w-4" />;
    }
  };

  // Obter cor do tier
  const getTierColor = (tier: number) => {
    switch (tier) {
      case 1: return 'text-green-600 bg-green-100 border-green-300';
      case 2: return 'text-blue-600 bg-blue-100 border-blue-300';
      case 3: return 'text-purple-600 bg-purple-100 border-purple-300';
      case 4: return 'text-orange-600 bg-orange-100 border-orange-300';
      default: return 'text-gray-600 bg-gray-100 border-gray-300';
    }
  };

  // Organizar poções por tipo
  const getCategoryKey = (potion: Potion): string => {
    const firstEffect = potion.effects[0];
    if (!firstEffect) return 'outros';
    
    switch (firstEffect.type) {
      case 'heal': return 'cura';
      case 'mana': return 'mana';
      case 'buff': return 'buff';
      case 'utility': return 'utilidade';
      default: return 'outros';
    }
  };

  const categoryLabels: Record<string, string> = {
    cura: 'Poções de Cura',
    mana: 'Poções de Mana',
    buff: 'Poções de Buff',
    utilidade: 'Poções de Utilidade',
    outros: 'Outras Poções',
  };

  const grouped: Record<string, Potion[]> = React.useMemo(() => {
    const groups: Record<string, Potion[]> = {};
    for (const p of potions) {
      const key = getCategoryKey(p);
      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    }
    // Ordena cada grupo por tier e nome
    Object.keys(groups).forEach(k => 
      groups[k].sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name))
    );
    return groups;
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline flex items-center gap-2">
          <FlaskConical className="h-5 w-5" />
          Laboratório de Alquimia
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[48vh]">
          {Object.entries(grouped).map(([key, potions]) => (
            <div key={key} className="mb-6">
              <h3 className="text-sm font-semibold text-muted-foreground mb-2">
                {categoryLabels[key] || key}
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 pr-1">
                {potions.map((potion) => {
                  const canBrewPotion = canBrew(potion);
                  const potionItem = getItemById(potion.id);

                  return (
                    <Popover key={potion.id}>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className={`relative rounded-lg border bg-card/60 p-2 transition hover:bg-card overflow-hidden ${
                            canBrewPotion ? 'ring-1 ring-green-500/40' : 'opacity-60 grayscale'
                          }`}
                        >
                          {/* Badge de Tier */}
                          <div className={`absolute top-1 right-1 inline-flex items-center gap-1 rounded px-1 py-0.5 border text-[10px] ${getTierColor(potion.tier)}`}>
                            <span>{`T${potion.tier}`}</span>
                          </div>

                          <div className="flex flex-col items-center gap-2 text-center">
                            <div className="w-12 h-12 bg-muted/40 rounded-md border flex items-center justify-center">
                              {potionItem && <ItemIcon item={potionItem} size={24} />}
                            </div>
                            <p className="text-xs font-medium leading-tight truncate w-full">
                              {potion.name}
                            </p>
                          </div>
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        side="top"
                        align="center"
                        className="w-80 p-3"
                      >
                        <div className="flex items-center gap-3 mb-2">
                          <div className="w-12 h-12 bg-muted/40 rounded-md border flex items-center justify-center">
                            {potionItem && <ItemIcon item={potionItem} size={24} />}
                          </div>
                          <div>
                            <p className="font-medium leading-tight">{potion.name}</p>
                            <p className="text-xs text-muted-foreground">{potion.description}</p>
                            <div className="mt-1 inline-flex items-center gap-2 rounded-md border p-1 bg-muted/40 text-[11px] text-muted-foreground">
                              <span className={getTierColor(potion.tier).split(' ')[0]}>{`T${potion.tier}`}</span>
                              <span className="flex items-center gap-1">
                                {getProcessIcon(potion.process.type)}
                                {potion.process.type}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Informações do Processo */}
                        <div className="grid grid-cols-3 gap-2 mb-3 text-xs">
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>{potion.process.duration}s</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Thermometer className="h-3 w-3" />
                            <span>{potion.process.temperature}°C</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Zap className="h-3 w-3" />
                            <span>{potion.process.successRate}%</span>
                          </div>
                        </div>

                        {/* Ingredientes */}
                        <div className="mb-3">
                          <p className="text-xs font-medium text-muted-foreground mb-2">Ingredientes:</p>
                          <div className="grid grid-cols-2 gap-2">
                            {potion.ingredients.map((ingredient: Ingredient) => {
                              const requiredItem = getItemById(ingredient.id);
                              const have = player.inventory.find((i) => i.id === ingredient.id)?.quantity || 0;
                              const ok = have >= ingredient.quantity;
                              return (
                                <TooltipProvider key={ingredient.id}>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <div
                                        className={`flex items-center gap-1 rounded-md border p-1 ${
                                          ok ? 'bg-green-500/10 border-green-500/40' : 'bg-destructive/5 border-destructive/30'
                                        }`}
                                      >
                                        <div className="w-6 h-6 bg-muted/30 rounded flex items-center justify-center">
                                          {requiredItem && <ItemIcon item={requiredItem} size={16} />}
                                        </div>
                                        <span className={`text-[11px] ${ok ? 'text-green-600' : 'text-red-600'}`}>
                                          {have}/{ingredient.quantity}
                                        </span>
                                      </div>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>
                                        {requiredItem?.name}: necessário {ingredient.quantity}, você tem {have}
                                      </p>
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              );
                            })}
                          </div>
                        </div>

                        {/* Equipamento Necessário */}
                        {potion.process.equipment.length > 0 && (
                          <div className="mb-3">
                            <p className="text-xs font-medium text-muted-foreground mb-2">Equipamento:</p>
                            <div className="flex flex-wrap gap-1">
                              {potion.process.equipment.map((equipId: string, index: number) => (
                                <span
                                  key={index}
                                  className="inline-flex items-center gap-1 rounded-md border p-1 bg-blue-500/10 border-blue-500/30 text-[11px] text-blue-600"
                                >
                                  {equipId}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Efeitos */}
                        <div className="mb-3">
                          <p className="text-xs font-medium text-muted-foreground mb-2">Efeitos:</p>
                          <div className="space-y-1">
                            {potion.effects.map((effect: PotionEffect, index: number) => (
                              <div key={index} className="text-xs text-muted-foreground">
                                {effect.type === 'heal' && `Cura ${effect.value} de vida`}
                                {effect.type === 'mana' && `Restaura ${effect.value} de mana`}
                                {effect.type === 'buff' && `+${effect.value} ${effect.stat} por ${effect.duration}s`}
                                {effect.type === 'utility' && `Efeito especial por ${effect.duration}s`}
                              </div>
                            ))}
                          </div>
                        </div>

                        <Button
                          size="sm"
                          className="w-full"
                          onClick={() => canBrewPotion && onBrew(potion)}
                          disabled={!canBrewPotion}
                        >
                          <FlaskConical className="mr-2 h-4 w-4" />
                          Preparar Poção
                        </Button>
                      </PopoverContent>
                    </Popover>
                  );
                })}
              </div>
            </div>
          ))}
        </ScrollArea>
      </CardContent>
    </Card>
  );
};

export default AlchemyLabPanel;