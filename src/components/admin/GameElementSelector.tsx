'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Palette, Map, Hexagon, Package, User } from 'lucide-react';

export interface GameElement {
  id: string;
  name: string;
  type: 'tile' | 'hexatile' | 'item' | 'character';
  category: string;
  description: string;
  currentRepresentation: string; // Como é renderizado atualmente
  visualDescription: string; // Descrição para geração do sprite
  size: number;
  style: string;
  tags: string[];
}

interface GameElementSelectorProps {
  onElementSelect: (element: GameElement) => void;
  selectedElement?: GameElement;
}

// Elementos do jogo baseados na estrutura atual
const GAME_ELEMENTS: GameElement[] = [
  // Tiles do Region View (quadrados)
  {
    id: 'plains-tile',
    name: 'Plains',
    type: 'tile',
    category: 'region',
    description: 'Terreno plano com grama',
    currentRepresentation: 'Tile quadrado verde claro no mapa regional',
    visualDescription: 'green grass plains with small flowers, flat terrain, game map tile',
    size: 32,
    style: 'pixel art, top-down view, seamless edges',
    tags: ['nature', 'grass', 'plains', 'region']
  },
  {
    id: 'forest-tile',
    name: 'Forest',
    type: 'tile',
    category: 'region',
    description: 'Área florestal densa',
    currentRepresentation: 'Tile quadrado verde escuro com árvores',
    visualDescription: 'dense forest with tall trees, woodland, game map tile',
    size: 32,
    style: 'pixel art, top-down view, seamless edges',
    tags: ['nature', 'forest', 'trees', 'region']
  },
  {
    id: 'mountain-tile',
    name: 'Mountain',
    type: 'tile',
    category: 'region',
    description: 'Terreno montanhoso rochoso',
    currentRepresentation: 'Tile quadrado cinza com picos',
    visualDescription: 'rocky mountain peaks with snow, elevated terrain, game map tile',
    size: 32,
    style: 'pixel art, top-down view, seamless edges',
    tags: ['mountain', 'rock', 'snow', 'region']
  },
  {
    id: 'water-tile',
    name: 'Water',
    type: 'tile',
    category: 'region',
    description: 'Corpo de água',
    currentRepresentation: 'Tile quadrado azul com ondulações',
    visualDescription: 'clear blue water with waves, aquatic terrain, game map tile',
    size: 32,
    style: 'pixel art, top-down view, seamless edges',
    tags: ['water', 'ocean', 'lake', 'region']
  },

  // Hexatiles do World View (hexagonais)
  {
    id: 'desert-hexatile',
    name: 'Desert',
    type: 'hexatile',
    category: 'world',
    description: 'Deserto arenoso vasto',
    currentRepresentation: 'Hexatile amarelo com dunas no mapa mundial',
    visualDescription: 'sandy desert with dunes, arid landscape, hexagonal game tile',
    size: 64,
    style: 'pixel art, strategic view, clean hexagonal edges',
    tags: ['desert', 'sand', 'arid', 'world']
  },
  {
    id: 'tundra-hexatile',
    name: 'Tundra',
    type: 'hexatile',
    category: 'world',
    description: 'Terreno congelado do norte',
    currentRepresentation: 'Hexatile branco/azul com gelo',
    visualDescription: 'frozen tundra with ice and snow, cold landscape, hexagonal game tile',
    size: 64,
    style: 'pixel art, strategic view, clean hexagonal edges',
    tags: ['tundra', 'snow', 'ice', 'cold', 'world']
  },
  {
    id: 'jungle-hexatile',
    name: 'Jungle',
    type: 'hexatile',
    category: 'world',
    description: 'Selva tropical densa',
    currentRepresentation: 'Hexatile verde escuro com vegetação densa',
    visualDescription: 'dense jungle with exotic plants, tropical forest, hexagonal game tile',
    size: 64,
    style: 'pixel art, strategic view, clean hexagonal edges',
    tags: ['jungle', 'tropical', 'forest', 'world']
  },

  // Itens do Inventário
  {
    id: 'healing-potion',
    name: 'Healing Potion',
    type: 'item',
    category: 'consumable',
    description: 'Poção que restaura pontos de vida',
    currentRepresentation: 'Ícone de frasco vermelho no inventário',
    visualDescription: 'red healing potion in glass bottle, magical liquid, game item icon',
    size: 32,
    style: 'pixel art, clear silhouette, item icon',
    tags: ['potion', 'healing', 'consumable', 'magic']
  },
  {
    id: 'iron-sword',
    name: 'Iron Sword',
    type: 'item',
    category: 'weapon',
    description: 'Espada básica de ferro',
    currentRepresentation: 'Ícone de espada no inventário',
    visualDescription: 'iron sword with leather grip, medieval weapon, game item icon',
    size: 32,
    style: 'pixel art, clear silhouette, item icon',
    tags: ['sword', 'weapon', 'iron', 'medieval']
  },
  {
    id: 'wooden-shield',
    name: 'Wooden Shield',
    type: 'item',
    category: 'armor',
    description: 'Escudo básico de madeira',
    currentRepresentation: 'Ícone de escudo no inventário',
    visualDescription: 'wooden shield with metal boss, defensive equipment, game item icon',
    size: 32,
    style: 'pixel art, clear silhouette, item icon',
    tags: ['shield', 'armor', 'wood', 'defense']
  },
  {
    id: 'gold-coin',
    name: 'Gold Coin',
    type: 'item',
    category: 'currency',
    description: 'Moeda de ouro',
    currentRepresentation: 'Ícone de moeda dourada',
    visualDescription: 'shiny gold coin with intricate design, currency, game item icon',
    size: 16,
    style: 'pixel art, clear silhouette, item icon',
    tags: ['coin', 'currency', 'gold', 'money']
  },

  // Personagens
  {
    id: 'hero-character',
    name: 'Hero',
    type: 'character',
    category: 'player',
    description: 'Personagem principal do jogador',
    currentRepresentation: 'Sprite do herói em várias direções',
    visualDescription: 'brave hero with armor and sword, game character sprite, expressive',
    size: 64,
    style: 'pixel art, character sprite, multiple directions',
    tags: ['hero', 'player', 'adventurer', 'character']
  },
  {
    id: 'goblin-character',
    name: 'Goblin',
    type: 'character',
    category: 'enemy',
    description: 'Criatura goblin hostil',
    currentRepresentation: 'Sprite do goblin em combate',
    visualDescription: 'ugly goblin with green skin and sharp teeth, enemy creature, game character sprite',
    size: 48,
    style: 'pixel art, character sprite, menacing',
    tags: ['goblin', 'enemy', 'monster', 'character']
  },
  {
    id: 'merchant-character',
    name: 'Merchant',
    type: 'character',
    category: 'npc',
    description: 'Comerciante NPC',
    currentRepresentation: 'Sprite do comerciante com mercadorias',
    visualDescription: 'friendly merchant with robes and goods, NPC character, game character sprite',
    size: 48,
    style: 'pixel art, character sprite, friendly',
    tags: ['merchant', 'npc', 'trader', 'character']
  }
];

export default function GameElementSelector({ onElementSelect, selectedElement }: GameElementSelectorProps) {
  const [selectedCategory, setSelectedCategory] = useState('all');

  const categories = [
    { id: 'all', name: 'Todos', icon: Palette },
    { id: 'region', name: 'Region Tiles', icon: Map },
    { id: 'world', name: 'World Hexatiles', icon: Hexagon },
    { id: 'item', name: 'Itens', icon: Package },
    { id: 'character', name: 'Personagens', icon: User }
  ];

  const filteredElements = selectedCategory === 'all' 
    ? GAME_ELEMENTS 
    : GAME_ELEMENTS.filter(element => 
        element.category === selectedCategory || 
        element.type === selectedCategory
      );

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'tile': return Map;
      case 'hexatile': return Hexagon;
      case 'item': return Package;
      case 'character': return User;
      default: return Palette;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'tile': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'hexatile': return 'bg-green-100 text-green-800 border-green-200';
      case 'item': return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'character': return 'bg-orange-100 text-orange-800 border-orange-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Palette className="w-5 h-5" />
          Selecionar Elemento do Jogo
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={selectedCategory} onValueChange={setSelectedCategory}>
          <TabsList className="grid grid-cols-5 mb-4">
            {categories.map((category) => {
              const Icon = category.icon;
              return (
                <TabsTrigger key={category.id} value={category.id} className="flex items-center gap-2">
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{category.name}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>

          {categories.map((category) => (
            <TabsContent key={category.id} value={category.id}>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredElements.map((element) => {
                  const TypeIcon = getTypeIcon(element.type);
                  const isSelected = selectedElement?.id === element.id;
                  
                  return (
                    <Card 
                      key={element.id}
                      className={`cursor-pointer transition-all hover:shadow-md ${
                        isSelected ? 'ring-2 ring-blue-500 border-blue-500' : ''
                      }`}
                      onClick={() => onElementSelect(element)}
                    >
                      <CardContent className="p-4 space-y-3">
                        {/* Cabeçalho */}
                        <div className="flex items-start justify-between">
                          <div className="space-y-1">
                            <h4 className="font-medium text-sm">{element.name}</h4>
                            <div className="flex items-center gap-2">
                              <TypeIcon className="w-3 h-3 text-gray-500" />
                              <Badge variant="outline" className={`text-xs ${getTypeColor(element.type)}`}>
                                {element.type}
                              </Badge>
                            </div>
                          </div>
                          <Badge variant="secondary" className="text-xs">
                            {element.size}px
                          </Badge>
                        </div>

                        {/* Descrição */}
                        <p className="text-xs text-gray-600 line-clamp-2">
                          {element.description}
                        </p>

                        {/* Representação Atual */}
                        <div className="text-xs text-gray-500">
                          <strong>Renderizado como:</strong> {element.currentRepresentation}
                        </div>

                        {/* Tags */}
                        <div className="flex flex-wrap gap-1">
                          {element.tags.slice(0, 3).map((tag, index) => (
                            <Badge key={index} variant="secondary" className="text-xs">
                              {tag}
                            </Badge>
                          ))}
                          {element.tags.length > 3 && (
                            <Badge variant="secondary" className="text-xs">
                              +{element.tags.length - 3}
                            </Badge>
                          )}
                        </div>

                        {/* Botão de Seleção */}
                        <Button
                          size="sm"
                          variant={isSelected ? "default" : "outline"}
                          className="w-full"
                          onClick={(e) => {
                            e.stopPropagation();
                            onElementSelect(element);
                          }}
                        >
                          {isSelected ? '✓ Selecionado' : 'Selecionar'}
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}