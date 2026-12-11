
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Trash2, Upload, Eye } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import SpriteUpload from './SpriteUpload';
import { SPRITE_CATALOG } from '@/lib/sprites';
import { GAME_CATALOG } from '@/lib/game-catalog';

interface SpriteCategory {
  id: string;
  name: string;
  description: string;
  layer: 'base' | 'overlay' | 'character';
  subcategories: SpriteSubcategory[];
}

interface SpriteSubcategory {
  id: string;
  name: string;
  description: string;
  elements: SpriteElement[];
}

interface SpriteElement {
  id: string;
  name: string;
  description: string;
  spriteId: string;
  currentSprite?: string;
  example?: string;
}

const SPRITE_CATEGORIES: SpriteCategory[] = [
  {
    id: 'world-view',
    name: 'World View',
    description: 'Visão geral do mundo com hexágonos',
    layer: 'base',
    subcategories: [
      {
        id: 'hexatiles-base',
        name: 'Camada 0 - Hexatiles (base)',
        description: 'Terrenos hexagonais base do world view',
        elements: [
          { id: 'plains-hex', name: 'Planícies (Hex)', description: 'Terreno de grama hexagonal', spriteId: 'plains-hex' },
          { id: 'forest-hex', name: 'Florestas (Hex)', description: 'Áreas com árvores hexagonais', spriteId: 'forest-hex' },
          { id: 'mountain-hex', name: 'Montanhas (Hex)', description: 'Terreno rochoso hexagonal', spriteId: 'mountain-hex' },
          { id: 'water-hex', name: 'Água (Hex)', description: 'Rios e lagos hexagonais', spriteId: 'water-hex' },
          { id: 'desert-hex', name: 'Deserto (Hex)', description: 'Areia e terreno árido hexagonal', spriteId: 'desert-hex' },
        ]
      },
      {
        id: 'overlay-elements',
        name: 'Camada 1 - Elementos de Sobreposição',
        description: 'Elementos que aparecem sobre os hexatiles',
        elements: [
          { id: 'road-hex', name: 'Estradas (Hex)', description: 'Caminhos hexagonais', spriteId: 'road-hex' },
          { id: 'fortress-hex', name: 'Fortaleza (Hex)', description: 'Estrutura defensiva hexagonal', spriteId: 'fortress-hex' },
          { id: 'building-hex', name: 'Construções (Hex)', description: 'Edifícios hexagonais', spriteId: 'building-hex' },
        ]
      },
      {
        id: 'player-world',
        name: 'Camada 2 - Avatar do Player',
        description: 'Jogador no world view',
        elements: [
          { id: 'player-world', name: 'Jogador (World)', description: 'Avatar do jogador no world view', spriteId: 'character-player-world' },
        ]
      }
    ]
  },
  {
    id: 'region-view',
    name: 'Region View',
    description: 'Visão detalhada da região com tiles quadrados',
    layer: 'base',
    subcategories: buildRegionViewSubcategories()
  },
  {
    id: 'items',
    name: 'Itens',
    description: 'Sprites para itens coletáveis e recursos',
    layer: 'overlay',
    subcategories: [
      {
        id: 'basic-resources',
        name: 'Recursos Básicos',
        description: 'Materiais fundamentais para crafting',
        elements: [
          { id: 'wood', name: 'Madeira', description: 'Recurso de madeira', spriteId: 'item-wood' },
          { id: 'stone', name: 'Pedra', description: 'Recurso de pedra', spriteId: 'item-stone' },
          { id: 'iron-ore', name: 'Minério de Ferro', description: 'Minério de ferro bruto', spriteId: 'item-iron-ore' },
          { id: 'coal', name: 'Carvão', description: 'Combustível para forja', spriteId: 'item-coal' },
          { id: 'berries', name: 'Frutas Silvestres', description: 'Frutas coletáveis', spriteId: 'item-berries' },
          { id: 'wheat', name: 'Trigo', description: 'Cultivo agrícola', spriteId: 'item-wheat' },
          { id: 'fish', name: 'Peixe', description: 'Recurso aquático', spriteId: 'item-fish' },
          { id: 'kelp', name: 'Alga Marinha', description: 'Planta aquática', spriteId: 'item-kelp' },
          { id: 'cactus-fiber', name: 'Fibra de Cacto', description: 'Recurso do deserto', spriteId: 'item-cactus-fiber' },
          { id: 'sandstone', name: 'Arenito', description: 'Pedra do deserto', spriteId: 'item-sandstone' },
          { id: 'froststeel-ore', name: 'Minério de Aço Gélido', description: 'Minério raro de montanha', spriteId: 'item-froststeel-ore' },
        ]
      },
      {
        id: 'craft-materials',
        name: 'Materiais de Craft',
        description: 'Materiais obtidos de criaturas e recursos especiais',
        elements: [
          { id: 'torn-cloth', name: 'Tecido Rasgado', description: 'Material de costura', spriteId: 'item-torn-cloth' },
          { id: 'bone-shards', name: 'Fragmentos de Osso', description: 'Material de criaturas', spriteId: 'item-bone-shards' },
          { id: 'wolf-pelt', name: 'Pele de Lobo', description: 'Pele de animal', spriteId: 'item-wolf-pelt' },
          { id: 'wolf-fang', name: 'Presa de Lobo', description: 'Dente de predador', spriteId: 'item-wolf-fang' },
          { id: 'boar-hide', name: 'Couro de Javali', description: 'Couro resistente', spriteId: 'item-boar-hide' },
          { id: 'spider-silk', name: 'Seda de Aranha', description: 'Material de tecelagem', spriteId: 'item-spider-silk' },
          { id: 'bee-stinger', name: 'Ferrão de Abelha', description: 'Material venenoso', spriteId: 'item-bee-stinger' },
          { id: 'owlbear-feather', name: 'Pena de Urso-coruja', description: 'Material raro', spriteId: 'item-owlbear-feather' },
          { id: 'owlbear-claw', name: 'Garra de Urso-coruja', description: 'Material poderoso', spriteId: 'item-owlbear-claw' },
          { id: 'golem-fragment', name: 'Fragmento de Golem', description: 'Material elemental', spriteId: 'item-golem-fragment' },
          { id: 'basilisk-hide', name: 'Couro de Basilisco', description: 'Material resistente', spriteId: 'item-basilisk-hide' },
          { id: 'venom-gland', name: 'Glândula de Veneno', description: 'Material tóxico', spriteId: 'item-venom-gland' },
          { id: 'raw-obsidian', name: 'Obsidiana Bruta', description: 'Material vulcânico', spriteId: 'item-raw-obsidian' },
          { id: 'chitin-plate', name: 'Placa de Quitina', description: 'Material de exoesqueleto', spriteId: 'item-chitin-plate' },
          { id: 'frost-wolf-pelt', name: 'Pele de Lobo de Gelo', description: 'Material do frio', spriteId: 'item-frost-wolf-pelt' },
          { id: 'frozen-heart', name: 'Coração Congelado', description: 'Núcleo elemental', spriteId: 'item-frozen-heart' },
        ]
      },
      {
        id: 'processed-items',
        name: 'Itens Processados',
        description: 'Materiais refinados e alimentos',
        elements: [
          { id: 'iron-ingot', name: 'Lingote de Ferro', description: 'Metal refinado', spriteId: 'item-iron-ingot' },
          { id: 'steel-ingot', name: 'Lingote de Aço', description: 'Metal avançado', spriteId: 'item-steel-ingot' },
          { id: 'froststeel-ingot', name: 'Lingote de Aço Gélido', description: 'Metal mágico', spriteId: 'item-froststeel-ingot' },
          { id: 'charcoal', name: 'Carvão Vegetal', description: 'Combustível básico', spriteId: 'item-charcoal' },
          { id: 'raw-meat', name: 'Carne Crua', description: 'Alimento básico', spriteId: 'item-raw-meat' },
          { id: 'cooked-meat', name: 'Carne Cozida', description: 'Alimento preparado', spriteId: 'item-cooked-meat' },
          { id: 'bread', name: 'Pão', description: 'Alimento de trigo', spriteId: 'item-bread' },
          { id: 'honey', name: 'Mel', description: 'Doce natural', spriteId: 'item-honey' },
        ]
      },
      {
        id: 'potions-consumables',
        name: 'Poções e Consumíveis',
        description: 'Itens de uso único e poções',
        elements: [
          { id: 'healing-potion', name: 'Poção de Cura', description: 'Restaura saúde', spriteId: 'item-healing-potion' },
          { id: 'mana-potion', name: 'Poção de Mana', description: 'Restaura mana', spriteId: 'item-mana-potion' },
          { id: 'anti-venom-potion', name: 'Poção Antiveneno', description: 'Neutraliza veneno', spriteId: 'item-anti-venom-potion' },
        ]
      },
      {
        id: 'equipment',
        name: 'Equipamentos',
        description: 'Armas, armaduras e ferramentas',
        elements: [
          { id: 'wooden-club', name: 'Clava de Madeira', description: 'Arma básica', spriteId: 'item-wooden-club' },
          { id: 'stone-axe', name: 'Machado de Pedra', description: 'Ferramenta de corte', spriteId: 'item-stone-axe' },
          { id: 'stone-sword', name: 'Espada de Pedra', description: 'Arma de pedra', spriteId: 'item-stone-sword' },
          { id: 'stone-pickaxe', name: 'Picareta de Pedra', description: 'Ferramenta de mineração', spriteId: 'item-stone-pickaxe' },
          { id: 'iron-sword', name: 'Espada de Ferro', description: 'Arma de metal', spriteId: 'item-iron-sword' },
          { id: 'iron-axe', name: 'Machado de Ferro', description: 'Ferramenta avançada', spriteId: 'item-iron-axe' },
          { id: 'iron-pickaxe', name: 'Picareta de Ferro', description: 'Ferramenta de mineração avançada', spriteId: 'item-iron-pickaxe' },
          { id: 'steel-sword', name: 'Espada de Aço', description: 'Arma de alta qualidade', spriteId: 'item-steel-sword' },
          { id: 'steel-pickaxe', name: 'Picareta de Aço', description: 'Ferramenta de elite', spriteId: 'item-steel-pickaxe' },
          { id: 'obsidian-sword', name: 'Espada de Obsidiana', description: 'Arma afiada mas frágil', spriteId: 'item-obsidian-sword' },
          { id: 'obsidian-axe', name: 'Machado de Obsidiana', description: 'Ferramenta de obsidiana', spriteId: 'item-obsidian-axe' },
          { id: 'froststeel-sword', name: 'Espada de Aço Gélido', description: 'Arma mágica do frio', spriteId: 'item-froststeel-sword' },
          { id: 'mithril-sword', name: 'Espada de Mithril', description: 'Arma lendária leve', spriteId: 'item-mithril-sword' },
          { id: 'stinger-dart', name: 'Dardo de Ferrão', description: 'Arma de arremesso', spriteId: 'item-stinger-dart' },
          { id: 'wolf-fang-daggers', name: 'Adagas de Presa de Lobo', description: 'Armas duplas', spriteId: 'item-wolf-fang-daggers' },
          { id: 'owlbear-battle-axe', name: 'Machado de Batalha de Urso-coruja', description: 'Arma pesada poderosa', spriteId: 'item-owlbear-battle-axe' },
        ]
      },
      {
        id: 'armors',
        name: 'Armaduras',
        description: 'Proteções para o personagem',
        elements: [
          { id: 'cloth-armor', name: 'Armadura de Tecido', description: 'Armadura básica', spriteId: 'item-cloth-armor' },
          { id: 'leather-armor', name: 'Armadura de Couro', description: 'Armadura de couro', spriteId: 'item-leather-armor' },
          { id: 'rustic-leather-armor', name: 'Armadura de Couro Rústica', description: 'Armadura de couro resistente', spriteId: 'item-rustic-leather-armor' },
          { id: 'iron-armor', name: 'Armadura de Ferro', description: 'Armadura de metal', spriteId: 'item-iron-armor' },
          { id: 'steel-armor', name: 'Armadura de Aço', description: 'Armadura de alta qualidade', spriteId: 'item-steel-armor' },
          { id: 'silk-armor', name: 'Armadura de Seda', description: 'Armadura leve e ágil', spriteId: 'item-silk-armor' },
          { id: 'chitin-armor', name: 'Armadura de Quitina', description: 'Armadura de exoesqueleto', spriteId: 'item-chitin-armor' },
          { id: 'froststeel-armor', name: 'Armadura de Aço Gélido', description: 'Armadura mágica do frio', spriteId: 'item-froststeel-armor' },
          { id: 'frost-wolf-hide-armor', name: 'Armadura de Pele de Lobo de Gelo', description: 'Armadura quente do frio', spriteId: 'item-frost-wolf-hide-armor' },
          { id: 'adamantine-armor', name: 'Armadura de Adamantina', description: 'Armadura lendária', spriteId: 'item-adamantine-armor' },
        ]
      },
      {
        id: 'shields-accessories',
        name: 'Escudos e Acessórios',
        description: 'Proteções adicionais e itens decorativos',
        elements: [
          { id: 'wooden-shield', name: 'Escudo de Madeira', description: 'Escudo básico', spriteId: 'item-wooden-shield' },
          { id: 'leather-helmet', name: 'Capacete de Couro', description: 'Proteção para cabeça', spriteId: 'item-leather-helmet' },
          { id: 'leather-boots', name: 'Botas de Couro', description: 'Calçado básico', spriteId: 'item-leather-boots' },
          { id: 'anti-venom-boots', name: 'Botas Antiveneno', description: 'Proteção contra veneno', spriteId: 'item-anti-venom-boots' },
          { id: 'boots-of-haste', name: 'Botas da Celeridade', description: 'Aumenta velocidade', spriteId: 'item-boots-of-haste' },
          { id: 'gold-ring', name: 'Anel de Ouro', description: 'Acessório decorativo', spriteId: 'item-gold-ring' },
        ]
      },
      {
        id: 'construction-kits',
        name: 'Kits de Construção',
        description: 'Kits para construir estruturas e estradas',
        elements: [
          { id: 'kit-smelter-t1', name: 'Kit: Fundição T1', description: 'Kit para construir fundição', spriteId: 'item-kit-smelter-t1' },
          { id: 'kit-forge-t1', name: 'Kit: Forja T1', description: 'Kit para construir forja', spriteId: 'item-kit-forge-t1' },
          { id: 'kit-camp-t1', name: 'Kit: Acampamento T1', description: 'Kit para construir acampamento', spriteId: 'item-kit-camp-t1' },
          { id: 'kit-road-foundation', name: 'Kit: Fundação de Estrada', description: 'Kit para preparar estrada', spriteId: 'item-kit-road-foundation' },
          { id: 'kit-road-segment', name: 'Kit: Segmento de Estrada', description: 'Kit para construir estrada', spriteId: 'item-kit-road-segment' },
          { id: 'road-creator-instant', name: 'Criador Instantâneo de Estradas', description: 'Ferramenta de teste', spriteId: 'item-road-creator-instant' },
        ]
      },
      {
        id: 'special-items',
        name: 'Itens Especiais',
        description: 'Pergaminhos e itens únicos',
        elements: [
          { id: 'scroll-iron-ingot', name: 'Pergaminho: Lingote de Ferro', description: 'Ensinar receita', spriteId: 'item-scroll-iron-ingot' },
          { id: 'slime-gel', name: 'Gel de Slime', description: 'Substância pegajosa', spriteId: 'item-slime-gel' },
        ]
      }
    ]
  },
  {
    id: 'creatures',
    name: 'Criaturas',
    description: 'Sprites para inimigos e criaturas hostis',
    layer: 'overlay',
    subcategories: [
      {
        id: 'common-creatures',
        name: 'Criaturas Comuns',
        description: 'Inimigos encontrados em várias regiões',
        elements: [
          { id: 'goblin', name: 'Goblin', description: 'Criatura pequena e astuta', spriteId: 'enemy-goblin' },
          { id: 'wolf', name: 'Lobo', description: 'Predador selvagem', spriteId: 'enemy-wolf' },
          { id: 'boar', name: 'Javali', description: 'Animal selvagem agressivo', spriteId: 'enemy-boar' },
          { id: 'giant-bee', name: 'Abelha Gigante', description: 'Inseto voador perigoso', spriteId: 'enemy-giant-bee' },
          { id: 'giant-spider', name: 'Aranha Gigante', description: 'Aracnídeo venenoso', spriteId: 'enemy-giant-spider' },
        ]
      },
      {
        id: 'powerful-creatures',
        name: 'Criaturas Poderosas',
        description: 'Inimigos mais fortes e raros',
        elements: [
          { id: 'owlbear', name: 'Urso-coruja', description: 'Criatura mítica poderosa', spriteId: 'enemy-owlbear' },
          { id: 'rock-golem', name: 'Golem de Pedra', description: 'Construto elemental de pedra', spriteId: 'enemy-rock-golem' },
          { id: 'frost-wolf', name: 'Lobo de Gelo', description: 'Predador adaptado ao frio', spriteId: 'enemy-frost-wolf' },
          { id: 'basilisk', name: 'Basilisco', description: 'Réptil venenoso lendário', spriteId: 'enemy-basilisk' },
          { id: 'glacial-golem', name: 'Golem Glacial', description: 'Construto elemental de gelo', spriteId: 'enemy-glacial-golem' },
        ]
      },
      {
        id: 'aquatic-creatures',
        name: 'Criaturas Aquáticas',
        description: 'Inimigos encontrados em água',
        elements: [
          { id: 'piranha', name: 'Piranha', description: 'Peixe predador aquático', spriteId: 'enemy-piranha' },
          { id: 'water-serpent', name: 'Serpente Aquática', description: 'Réptil aquático gigante', spriteId: 'enemy-water-serpent' },
        ]
      },
      {
        id: 'desert-creatures',
        name: 'Criaturas do Deserto',
        description: 'Inimigos adaptados ao deserto',
        elements: [
          { id: 'dune-scorpion', name: 'Escorpião das Dunas', description: 'Aracnídeo do deserto', spriteId: 'enemy-dune-scorpion' },
          { id: 'desert-beetle', name: 'Besouro do Deserto', description: 'Inseto resistente do deserto', spriteId: 'enemy-desert-beetle' },
        ]
      },
      {
        id: 'elemental-creatures',
        name: 'Criaturas Elementais',
        description: 'Inimigos baseados em elementos',
        elements: [
          { id: 'obsidian-elemental', name: 'Elemental de Obsidiana', description: 'Construto vulcânico', spriteId: 'enemy-obsidian-elemental' },
        ]
      }
    ]
  },
  {
    id: 'npcs',
    name: 'NPCs',
    description: 'Sprites para personagens não-jogáveis',
    layer: 'overlay',
    subcategories: [
      {
        id: 'merchant-npcs',
        name: 'NPCs Comerciantes',
        description: 'Vendedores e comerciantes',
        elements: [
          { id: 'merchant', name: 'Comerciante', description: 'NPC comerciante', spriteId: 'character-merchant' },
        ]
      },
      {
        id: 'combat-npcs',
        name: 'NPCs de Combate',
        description: 'Guerreiros e guardas',
        elements: [
          { id: 'warrior', name: 'Guerreiro', description: 'NPC guerreiro', spriteId: 'character-warrior' },
          { id: 'guard', name: 'Guarda', description: 'NPC guarda da cidade', spriteId: 'character-guard' },
        ]
      },
      {
        id: 'specialist-npcs',
        name: 'NPCs Especialistas',
        description: 'Especialistas em diferentes áreas',
        elements: [
          { id: 'mage', name: 'Mago', description: 'NPC mago', spriteId: 'character-mage' },
          { id: 'herbalist', name: 'Herbalista', description: 'NPC especialista em plantas', spriteId: 'character-herbalist' },
          { id: 'blacksmith', name: 'Ferreiro', description: 'NPC especialista em metalurgia', spriteId: 'character-blacksmith' },
        ]
      },
      {
        id: 'other-npcs',
        name: 'Outros NPCs',
        description: 'NPCs diversos e genéricos',
        elements: [
          { id: 'npc-other', name: 'Outros NPCs', description: 'NPCs diversos', spriteId: 'npc-other' },
        ]
      }
    ]
  }
];

export default function SpriteManager() {
  const { toast } = useToast();
  const [selectedElement, setSelectedElement] = useState<SpriteElement | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [currentSprites, setCurrentSprites] = useState<Record<string, string>>({});

  useEffect(() => {
    // Carregar sprites atuais do localStorage
    const loadCurrentSprites = () => {
      const sprites: Record<string, string> = {};
      SPRITE_CATEGORIES.forEach(category => {
        category.subcategories.forEach(subcategory => {
          subcategory.elements.forEach(element => {
            const spriteData = localStorage.getItem(`sprite-${element.spriteId}`);
            if (spriteData) {
              sprites[element.spriteId] = spriteData;
            } else if (category.id === 'region-view') {
              const def = SPRITE_CATALOG[element.spriteId];
              if (def?.path) {
                sprites[element.spriteId] = def.path;
              }
            }
          });
        });
      });
      setCurrentSprites(sprites);
    };

    loadCurrentSprites();
  }, []);

  // Hidratar e sincronizar com API de sprites do usuário
  useEffect(() => {
    const hydrateFromServer = async () => {
      try {
        const res = await fetch('/api/user-sprites');
        const json = await res.json();
        if (json?.ok && json?.sprites) {
          const index = json.sprites as Record<string, { imageData: string; filePath?: string }>;
          const next: Record<string, string> = {};
          Object.entries(index).forEach(([id, entry]) => {
            if (entry?.imageData) {
              localStorage.setItem(`sprite-${id}`, entry.imageData);
              next[id] = entry.imageData;
            }
          });
          setCurrentSprites(prev => ({ ...prev, ...next }));
        }
      } catch (e) {
        // Silencioso: ambiente dev pode não ter API configurada ainda
      }
    };
    hydrateFromServer();
  }, []);

  const handleUploadClick = (element: SpriteElement) => {
    setSelectedElement(element);
    setShowUpload(true);
  };

  const handleUploadComplete = (spriteId: string, spriteData: string) => {
    setCurrentSprites(prev => ({
      ...prev,
      [spriteId]: spriteData
    }));
    setShowUpload(false);
    setSelectedElement(null);
    
    toast({
      title: "Sprite carregado!",
      description: "O sprite foi carregado com sucesso e será usado no jogo.",
    });
  };

  const handleDeleteSprite = (spriteId: string) => {
    localStorage.removeItem(`sprite-${spriteId}`);
    setCurrentSprites(prev => {
      const newSprites = { ...prev };
      delete newSprites[spriteId];
      return newSprites;
    });
    
    // Remover no servidor para manter índice limpo
    fetch(`/api/user-sprites?id=${encodeURIComponent(spriteId)}`, { method: 'DELETE' })
      .then(res => res.json())
      .then(json => {
        if (json?.ok) {
          toast({ title: 'Sprite removido no servidor', description: 'O sprite foi removido do índice.', });
        } else if (json?.error) {
          toast({ variant: 'destructive', title: 'Falha ao remover no servidor', description: json.error });
        }
      })
      .catch(() => {
        // Falha de rede não deve bloquear fluxo
      });
    
    toast({
      title: "Sprite removido",
      description: "O sprite foi removido do armazenamento local.",
    });
  };

  const handleViewSprite = (spriteId: string) => {
    const spriteData = currentSprites[spriteId];
    if (spriteData) {
      const newWindow = window.open();
      if (newWindow) {
        newWindow.document.write(`
          <html>
            <head><title>Sprite: ${spriteId}</title></head>
            <body style="margin: 0; padding: 20px; background: #f5f5f5;">
              <h2>Sprite: ${spriteId}</h2>
              <img src="${spriteData}" style="max-width: 100%; border: 2px solid #ccc; border-radius: 8px;" />
              <p><strong>URL:</strong> ${spriteData.substring(0, 100)}...</p>
            </body>
          </html>
        `);
      }
    }
  };

  return (
    <div className="space-y-6">
      <Tabs defaultValue="world-view" className="w-full">
        <TabsList className="flex w-full overflow-x-hidden [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {SPRITE_CATEGORIES.map(category => (
            <TabsTrigger
              key={category.id}
              value={category.id}
              className="flex-1 min-w-0 whitespace-nowrap text-xs px-2 py-1.5 truncate"
            >
              {category.name}
            </TabsTrigger>
          ))}
        </TabsList>

        {SPRITE_CATEGORIES.map(category => (
          <TabsContent key={category.id} value={category.id} className="space-y-6">
            <div className="space-y-4">
              {category.subcategories.map(subcategory => (
                <div key={subcategory.id} className="space-y-3">
                  <div className="border-b pb-2">
                    <h3 className="text-lg font-semibold">{subcategory.name}</h3>
                    <p className="text-sm text-gray-600">{subcategory.description}</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {subcategory.elements.map(element => {
                      const hasSprite = !!currentSprites[element.spriteId];
                      
                      return (
                        <Card key={element.id} className="relative">
                          <CardHeader className="pb-3">
                            <CardTitle className="text-lg flex items-center justify-between">
                              {element.name}
                              <Badge variant={hasSprite ? "default" : "secondary"}>
                                {hasSprite ? "Carregado" : "Não carregado"}
                              </Badge>
                            </CardTitle>
                            <CardDescription>{element.description}</CardDescription>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            {hasSprite && (
                              <div className="flex space-x-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleViewSprite(element.spriteId)}
                                >
                                  <Eye className="w-4 h-4 mr-1" />
                                  Ver
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleDeleteSprite(element.spriteId)}
                                >
                                  <Trash2 className="w-4 h-4 mr-1" />
                                  Remover
                                </Button>
                              </div>
                            )}
                            
                            <Button
                              onClick={() => handleUploadClick(element)}
                              className="w-full"
                              variant={hasSprite ? "outline" : "default"}
                            >
                              <Upload className="w-4 h-4 mr-2" />
                              {hasSprite ? "Substituir Sprite" : "Carregar Sprite"}
                            </Button>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>
        ))}
      </Tabs>

      {showUpload && selectedElement && (
        <SpriteUpload
          elementName={selectedElement.name}
          elementType={selectedElement.spriteId.split('-')[0]}
          onSuccess={(spriteData) => {
            // Salvar o sprite no localStorage com o ID específico do elemento
            if (spriteData && spriteData.imageData) {
              localStorage.setItem(`sprite-${selectedElement.spriteId}`, spriteData.imageData);
              handleUploadComplete(selectedElement.spriteId, spriteData.imageData);
              // Persistir no servidor
              fetch('/api/user-sprites', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: selectedElement.spriteId, imageData: spriteData.imageData })
              })
              .then(res => res.json())
              .then(json => {
                if (json?.ok) {
                  toast({ title: 'Sprite salvo no servidor', description: 'Persistência concluída com sucesso.' });
                } else if (json?.error) {
                  toast({ variant: 'destructive', title: 'Falha ao salvar no servidor', description: json.error });
                }
              })
              .catch(() => {
                toast({ variant: 'destructive', title: 'Erro de rede', description: 'Não foi possível salvar no servidor.' });
              });
            }
          }}
          onCancel={() => {
            setShowUpload(false);
            setSelectedElement(null);
          }}
        />
      )}
    </div>
  );
}
         
function SpriteManager_Duplicate_Removed() {
  const { toast } = useToast();
  const [selectedElement, setSelectedElement] = useState<SpriteElement | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [currentSprites, setCurrentSprites] = useState<Record<string, string>>({});

  useEffect(() => {
    // Carregar sprites atuais do localStorage
    const loadCurrentSprites = useCallback(async () => {
      const sprites: Record<string, string> = {};
    
      // Carrega sprites do localStorage e aplica fallback do catálogo
      ([] as SpriteElement[]).forEach((element) => {
        const key = `sprite-${element.spriteId}`;
        const imageData = typeof window !== 'undefined' ? localStorage.getItem(key) : null;
        if (imageData) {
          sprites[element.spriteId] = imageData;
        } else {
          const def = SPRITE_CATALOG[element.spriteId];
          if (def?.path) {
            sprites[element.spriteId] = def.path;
          }
        }
      });
    
      setCurrentSprites(sprites);
    }, []);

    loadCurrentSprites();
  }, []);

  // Hidratar e sincronizar com API de sprites do usuário
  useEffect(() => {
    const hydrateFromServer = async () => {
      try {
        const res = await fetch('/api/user-sprites');
        const json = await res.json();
        if (json?.ok && json?.sprites) {
          const index = json.sprites as Record<string, { imageData: string; filePath?: string }>;
          const next: Record<string, string> = {};
          Object.entries(index).forEach(([id, entry]) => {
            if (entry?.imageData) {
              // Persistir no localStorage para que o jogo priorize sprite local
              localStorage.setItem(`sprite-${id}`, entry.imageData);
              next[id] = entry.imageData;
            }
          });
          setCurrentSprites(prev => ({ ...prev, ...next }));
        }
      } catch (e) {
        // Silencioso: ambiente dev pode não ter API configurada ainda
      }
    };
    hydrateFromServer();
  }, []);

  const handleUploadClick = (element: SpriteElement) => {
    setSelectedElement(element);
    setShowUpload(true);
  };

  const handleUploadComplete = (spriteId: string, spriteData: string) => {
    setCurrentSprites(prev => ({
      ...prev,
      [spriteId]: spriteData
    }));
    setShowUpload(false);
    setSelectedElement(null);
    
    toast({
      title: "Sprite carregado!",
      description: "O sprite foi carregado com sucesso e será usado no jogo.",
    });
  };

  const handleDeleteSprite = (spriteId: string) => {
    localStorage.removeItem(`sprite-${spriteId}`);
    setCurrentSprites(prev => {
      const newSprites = { ...prev };
      delete newSprites[spriteId];
      return newSprites;
    });
    
    // Remover no servidor para manter índice limpo
    fetch(`/api/user-sprites?id=${encodeURIComponent(spriteId)}`, { method: 'DELETE' })
      .then(res => res.json())
      .then(json => {
        if (json?.ok) {
          toast({ title: 'Sprite removido no servidor', description: 'O sprite foi removido do índice.', });
        } else if (json?.error) {
          toast({ variant: 'destructive', title: 'Falha ao remover no servidor', description: json.error });
        }
      })
      .catch(() => {
        // Falha de rede não deve bloquear fluxo
      });
    
    toast({
      title: "Sprite removido",
      description: "O sprite foi removido do armazenamento local.",
    });
  };

  const handleViewSprite = (spriteId: string) => {
    const spriteData = currentSprites[spriteId];
    if (spriteData) {
      const newWindow = window.open();
      if (newWindow) {
        newWindow.document.write(`
          <html>
            <head><title>Sprite: ${spriteId}</title></head>
            <body style="margin: 0; padding: 20px; background: #f5f5f5;">
              <h2>Sprite: ${spriteId}</h2>
              <img src="${spriteData}" style="max-width: 100%; border: 2px solid #ccc; border-radius: 8px;" />
              <p><strong>URL:</strong> ${spriteData.substring(0, 100)}...</p>
            </body>
          </html>
        `);
      }
    }
  };

  return (
    <div className="space-y-6">
      <Tabs defaultValue="world-view" className="w-full">
        <TabsList className="flex w-full overflow-x-hidden [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {SPRITE_CATEGORIES.map(category => (
            <TabsTrigger
              key={category.id}
              value={category.id}
              className="flex-1 min-w-0 whitespace-nowrap text-xs px-2 py-1.5 truncate"
            >
              {category.name}
            </TabsTrigger>
          ))}
        </TabsList>

        {SPRITE_CATEGORIES.map(category => (
          <TabsContent key={category.id} value={category.id} className="space-y-6">
            <div className="space-y-4">
              {category.subcategories.map(subcategory => (
                <div key={subcategory.id} className="space-y-3">
                  <div className="border-b pb-2">
                    <h3 className="text-lg font-semibold">{subcategory.name}</h3>
                    <p className="text-sm text-gray-600">{subcategory.description}</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {subcategory.elements.map(element => {
                      const hasSprite = !!currentSprites[element.spriteId];
                      
                      return (
                        <Card key={element.id} className="relative">
                          <CardHeader className="pb-3">
                            <CardTitle className="text-lg flex items-center justify-between">
                              {element.name}
                              <Badge variant={hasSprite ? "default" : "secondary"}>
                                {hasSprite ? "Carregado" : "Não carregado"}
                              </Badge>
                            </CardTitle>
                            <CardDescription>{element.description}</CardDescription>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            {hasSprite && (
                              <div className="flex space-x-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleViewSprite(element.spriteId)}
                                >
                                  <Eye className="w-4 h-4 mr-1" />
                                  Ver
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleDeleteSprite(element.spriteId)}
                                >
                                  <Trash2 className="w-4 h-4 mr-1" />
                                  Remover
                                </Button>
                              </div>
                            )}
                            
                            <Button
                              onClick={() => handleUploadClick(element)}
                              className="w-full"
                              variant={hasSprite ? "outline" : "default"}
                            >
                              <Upload className="w-4 h-4 mr-2" />
                              {hasSprite ? "Substituir Sprite" : "Carregar Sprite"}
                            </Button>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>
        ))}
      </Tabs>

      {showUpload && selectedElement && (
        <SpriteUpload
          elementName={selectedElement.name}
          elementType={selectedElement.spriteId.split('-')[0]}
          onSuccess={(spriteData) => {
            // Salvar o sprite no localStorage com o ID específico do elemento
            if (spriteData && spriteData.imageData) {
              localStorage.setItem(`sprite-${selectedElement.spriteId}`, spriteData.imageData);
              handleUploadComplete(selectedElement.spriteId, spriteData.imageData);
              // Persistir no servidor
              fetch('/api/user-sprites', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: selectedElement.spriteId, imageData: spriteData.imageData })
              })
              .then(res => res.json())
              .then(json => {
                if (json?.ok) {
                  toast({ title: 'Sprite salvo no servidor', description: 'Persistência concluída com sucesso.' });
                } else if (json?.error) {
                  toast({ variant: 'destructive', title: 'Falha ao salvar no servidor', description: json.error });
                }
              })
              .catch(() => {
                toast({ variant: 'destructive', title: 'Erro de rede', description: 'Não foi possível salvar no servidor.' });
              });
            }
          }}
          onCancel={() => {
            setShowUpload(false);
            setSelectedElement(null);
          }}
        />
      )}
    </div>
  );
}
         
function buildRegionViewSubcategories(): SpriteSubcategory[] {
  const subs: SpriteSubcategory[] = [];
  const biomes = GAME_CATALOG.biomes;
  biomes.forEach((b) => {
    subs.push({
      id: `tiles-base-${b.id}`,
      name: `${b.name} - Camada 0 - Tiles (base)`,
      description: `Terrenos de ${b.name} no region view`,
      elements: [
        { id: `${b.id}-tile`, name: `${b.name} (Tile)`, description: `Tile de ${b.name}`, spriteId: `${b.id}-tile` },
      ],
    });
    subs.push({
      id: `overlay-${b.id}`,
      name: `${b.name} - Camada 1 - Sobreposição`,
      description: 'Árvores, pedras, estradas, construções, fortalezas, etc',
      elements: [
        { id: `tree-${b.id}`, name: 'Árvores', description: 'Árvores e vegetação alta', spriteId: 'overlay-tree' },
        { id: `rock-${b.id}`, name: 'Pedras', description: 'Formações rochosas', spriteId: 'overlay-rock' },
        { id: `ore-iron-${b.id}`, name: 'Minério: Ferro', description: 'Depósitos de ferro', spriteId: 'overlay-ore-iron' },
        { id: `ore-coal-${b.id}`, name: 'Minério: Carvão', description: 'Depósitos de carvão', spriteId: 'overlay-ore-coal' },
        { id: `ore-sandstone-${b.id}`, name: 'Minério: Arenito', description: 'Depósitos de arenito', spriteId: 'overlay-ore-sandstone' },
        { id: `ore-froststeel-${b.id}`, name: 'Minério: Froststeel', description: 'Depósitos raros de froststeel', spriteId: 'overlay-ore-froststeel' },
        { id: `road-${b.id}`, name: 'Estrada', description: 'Tile de estrada', spriteId: 'road-tile' },
        { id: `building-${b.id}`, name: 'Construções', description: 'Tiles de construção', spriteId: 'building-tile' },
        { id: `fortress-${b.id}`, name: 'Fortaleza', description: 'Fortaleza', spriteId: 'fortress-tile' },
        { id: `obstacle-${b.id}`, name: 'Obstáculos', description: 'Overlay de obstáculos', spriteId: 'overlay-obstacle' },
      ],
    });
    subs.push({
      id: `player-region-${b.id}`,
      name: `${b.name} - Camada 2 - Avatar do Player`,
      description: 'Jogador no region view',
      elements: [
        { id: `player-region-${b.id}`, name: 'Jogador (Region)', description: 'Avatar do jogador no region view', spriteId: 'character-player-region' },
      ],
    });
  });
  return subs;
}
         