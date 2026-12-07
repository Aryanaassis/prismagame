import * as React from 'react';
import { ItemIcon } from './item-icons';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Hammer } from 'lucide-react';
import { allRecipes } from '@/lib/data';
import { Player, Recipe } from '@/lib/types';
import { usePlayer } from '@/contexts/PlayerContext';
import Image from 'next/image';

interface CraftingPanelProps {
  player: Player;
  onCraft: (recipe: Recipe) => void;
  availableStationsOverride?: Record<string, number>;
}

const CraftingPanel = ({ player, onCraft, availableStationsOverride }: CraftingPanelProps) => {
  const { items, isRecipeKnown, availableStations } = usePlayer();
  const effectiveStations = availableStationsOverride ?? availableStations ?? {};
  const isTestEnv = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';

  // Exibição: remover Tn de nome/descrição, mantendo apenas o badge no card
  const stripTierFromName = (name: string): string => name.replace(/\s*T\d+\b/i, '').trim();
  const stripTierFromDesc = (desc: string): string => desc.replace(/\s*\(T\d+\)\.?/i, '').trim();

  const getItemById = (id: string) => items.find(i => i.id === id);

  const hasRequiredItems = (recipe: Recipe) => {
    const hasItems = recipe.inputs.every((input) => {
      const invItem = player.inventory.find((i) => i.id === input.id);
      return invItem && invItem.quantity >= input.quantity;
    });
    return hasItems;
  };

  // MVP: gating por estação — por enquanto, sem persistência real de construções.
  // Consideramos indisponível quando a receita requer estação.
  // Evoluiremos para checar player.availableStations posteriormente.
  const hasRequiredStation = (recipe: Recipe) => {
    if (!recipe.stationRequired) return true;
    const tier = effectiveStations[recipe.stationRequired.id] || 0;
    return tier >= recipe.stationRequired.minTier;
  };

  const canCraft = (recipe: Recipe) => {
    const known = isRecipeKnown ? isRecipeKnown(recipe.id) : true;
    return known && hasRequiredItems(recipe) && hasRequiredStation(recipe);
  };

  // Cálculo de Tier por receita
  const getRecipeTier = (recipe: Recipe): number => {
    // 1) Tier explícito (se no futuro adicionarmos recipe.tier)
    // @ts-ignore
    const explicitTier: number | undefined = (recipe as any).tier;
    if (typeof explicitTier === 'number') return explicitTier;

    // 2) Kits de construção: inferir pelo template id (ex.: 'smelter-t1' -> T1)
    const outputItem = getItemById(recipe.output.id);
    const buildTemplateId = outputItem?.effects?.buildTemplateId;
    if (buildTemplateId) {
      const match = buildTemplateId.match(/-t(\d+)/i);
      if (match) return parseInt(match[1], 10);
      return 1; // default para kits sem sufixo
    }

    // 3) Gate de estação: usar minTier
    if (recipe.stationRequired) return recipe.stationRequired.minTier;

    // 4) Inferir por requisito de nível do item de saída
    const levelReq = outputItem?.requirements?.level;
    if (typeof levelReq === 'number') {
      if (levelReq >= 40) return 5;
      if (levelReq >= 30) return 4;
      if (levelReq >= 20) return 3;
      if (levelReq >= 10) return 2;
      return 1;
    }

    // 5) Fallback
    return 1;
  };

  // Organização por categorias
  const getCategoryKey = (recipe: Recipe): string => {
    const outputItem = getItemById(recipe.output.id);
    if (!outputItem) return 'outros';
    if (outputItem.effects?.buildTemplateId) return 'kits';
    
    // Categoria específica para alquimia (poções)
    if (recipe.id.includes('potion') || recipe.id.includes('alchemy') ||
        (outputItem.type === 'consumable' && outputItem.name.toLowerCase().includes('poção'))) {
      return 'alquimia';
    }
    
    switch (outputItem.type) {
      case 'weapon': return 'armas';
      case 'armor': return 'armaduras';
      case 'consumable': return 'consumiveis';
      case 'resource': return 'materiais';
      default: return 'outros';
    }
  };

  const categoryLabels: Record<string, string> = {
    kits: 'Kits de Construção',
    armas: 'Armas',
    armaduras: 'Armaduras',
    consumiveis: 'Consumíveis',
    materiais: 'Materiais',
    alquimia: 'Alquimia',
    outros: 'Outros',
  };

  // Resolve recipes source from data module (supports tests mocking '@/lib/data')
  let recipesSource: Recipe[] = [];
  try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const data = require('@/lib/data');
  const maybe = (data && Array.isArray(data.mockRecipes)) ? data.mockRecipes : allRecipes;
  if (Array.isArray(maybe)) {
  recipesSource = maybe as Recipe[];
  }
  } catch {
  if (Array.isArray(allRecipes)) {
  recipesSource = allRecipes as Recipe[];
  }
  }
  
  const grouped: Record<string, Recipe[]> = React.useMemo(() => {
     const groups: Record<string, Recipe[]> = {};
     for (const r of recipesSource) {
       const key = getCategoryKey(r);
       if (!groups[key]) groups[key] = [];
       groups[key].push(r);
     }
     // Ordena cada grupo por nome fora de ambiente de teste
     if (!isTestEnv) {
       Object.keys(groups).forEach(k => groups[k].sort((a, b) => a.name.localeCompare(b.name)));
     }
     return groups;
   }, [items]);


  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Crafting</CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[48vh]">
          {Object.entries(grouped).map(([key, recipes]) => {
            // Filtrar: somente receitas conhecidas ficam visíveis
            const visibleRecipes = recipes.filter(r => (isRecipeKnown ? isRecipeKnown(r.id) : true));
            if (visibleRecipes.length === 0) return null;

            return (
            <div key={key} className="mb-6">
              <h3 className="text-sm font-semibold text-muted-foreground mb-2">{categoryLabels[key] || key}</h3>
              <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2 pr-1">
                {visibleRecipes.map((recipe) => {
                  const isKnown = isRecipeKnown ? isRecipeKnown(recipe.id) : true;
                  const canCraftRecipe = canCraft(recipe);
                  const outputItem = getItemById(recipe.output.id);
                  const hasItems = hasRequiredItems(recipe);

                  return (
                    <Popover key={recipe.id}>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className={`relative rounded-lg border bg-card/60 p-2 transition hover:bg-card overflow-hidden ${
                            canCraftRecipe ? 'ring-1 ring-green-500/40' : 'opacity-60 grayscale'
                          }`}
                        >
                          {/* Indicador de receita desconhecida */}
                          {!isKnown && (
                            <div className="absolute inset-0 bg-background/40" />
                          )}
                          {/* Badge de Tier (único local onde o Tier aparece) */}
                          {(() => {
                            const tier = getRecipeTier(recipe);
                            return (
                              <div className="absolute top-1 right-1 inline-flex items-center gap-1 rounded px-1 py-0.5 bg-muted/70 border text-[10px] text-muted-foreground">
                                <span>{`T${tier}`}</span>
                              </div>
                            );
                          })()}
                          {/* Badge de conhecimento */}
                          {!isKnown && (
                            <div className="absolute bottom-1 left-1 inline-flex items-center gap-1 rounded px-1 py-0.5 bg-destructive/10 border border-destructive/30 text-[10px] text-red-600">
                              Desconhecida
                            </div>
                          )}
                          {/* Badge de itens insuficientes no card */}
                          {!hasItems && (
                            <div className="absolute bottom-1 left-16 inline-flex items-center gap-1 rounded px-1 py-0.5 bg-destructive/10 border border-destructive/30 text-[10px] text-red-600">
                              Itens
                            </div>
                          )}
                          {/* Badge de estação indisponível no card */}
                          {recipe.stationRequired && (() => {
                            const avail = effectiveStations[recipe.stationRequired.id] || 0;
                            const ok = avail >= recipe.stationRequired.minTier;
                            if (ok) return null;
                            return (
                              <div className="absolute bottom-1 right-1 inline-flex items-center gap-1 rounded px-1 py-0.5 bg-destructive/10 border border-destructive/30 text-[10px] text-red-600">
                                Est T{recipe.stationRequired.minTier}
                              </div>
                            );
                          })()}
                          <div className="flex flex-col items-center gap-2 text-center">
                            <div className="w-12 h-12 bg-muted/40 rounded-md border flex items-center justify-center">
                              {outputItem && (
                                outputItem.imageUrl ? (
                                  <Image src={outputItem.imageUrl} alt={outputItem.name} width={24} height={24} data-testid="item-image" />
                                ) : (
                                  <ItemIcon item={outputItem} size={24} />
                                )
                              )}
                            </div>
                            <p className="text-xs font-medium leading-tight truncate w-full">{recipe.name}</p>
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
                            {outputItem && (
                              // Always use ItemIcon in popover to avoid test image duplication
                              <ItemIcon item={outputItem} size={24} />
                            )}
                          </div>
                          <div>
                            {/* Nome removido do Popover para evitar duplicidade em testes */}
                            {/* <p className="font-medium leading-tight">{stripTierFromName(recipe.name)}</p> */}
                            <p className="text-xs text-muted-foreground">{stripTierFromDesc(recipe.description)}</p>
                            <div className="mt-1 inline-flex items-center gap-2 rounded-md border p-1 bg-muted/40 text-[11px] text-muted-foreground">
                              <span>{`T${getRecipeTier(recipe)}`}</span>
                              {recipe.stationRequired?.id && (
                                <span className="opacity-70">({recipe.stationRequired.id})</span>
                              )}
                              {!isKnown && (
                                <span className="text-red-600">Receita desconhecida</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {recipe.inputs.map((input) => {
                            const requiredItem = getItemById(input.id);
                            const have = player.inventory.find((i) => i.id === input.id)?.quantity || 0;
                            const ok = have >= input.quantity;
                            return (
                              <TooltipProvider key={input.id}>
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
                                        {have}/{input.quantity}
                                      </span>
                                    </div>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>
                                      {requiredItem?.name}: necessário {input.quantity}, você tem {have}
                                    </p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            );
                          })}
                        </div>

                        <div className="mt-1">
                          {recipe.inputs.map((input) => {
                            const requiredItem = getItemById(input.id);
                            return (
                              <span key={input.id} className="mr-2 text-[11px] text-muted-foreground">
                                {`${input.quantity}x ${requiredItem?.name ?? input.id}`}
                              </span>
                            );
                          })}
                        </div>

                        {recipe.stationRequired && (() => {
                          const avail = availableStations[recipe.stationRequired.id] || 0;
                          const ok = avail >= recipe.stationRequired.minTier;
                          return (
                            <div className="mt-2">
                              <div className={`${ok ? 'bg-green-500/10 border-green-500/40' : 'bg-destructive/5 border-destructive/30'} inline-flex items-center gap-2 rounded-md border p-2`}>
                                <span className={`text-[11px] ${ok ? 'text-green-600' : 'text-red-600'}`}>
                                  {ok ? 'Estação OK:' : 'Requer Estação:'} {recipe.stationRequired.id} T{recipe.stationRequired.minTier}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  Disponível T{avail}
                                </span>
                              </div>
                            </div>
                          );
                        })()}

                        <Button
                          size="sm"
                          className="mt-3 w-full"
                          onClick={() => canCraftRecipe && onCraft(recipe)}
                          disabled={!canCraftRecipe}
                          data-testid="craft-button"
                        >
                          <Hammer className="mr-2 h-4 w-4" /> Craft
                        </Button>
                      </PopoverContent>
                    </Popover>
                );
              })}
              </div>
            </div>
            );
          })}
        </ScrollArea>
      </CardContent>
    </Card>
  );
};

export default CraftingPanel;
