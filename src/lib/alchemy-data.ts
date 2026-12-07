// Dados para o sistema de Alquimia e Herbalismo
import { Herb, Potion, AlchemyEquipment, HerbSpawnConfig, AlchemySkill } from './alchemy-types';

// Ervas por bioma
export const herbs: Herb[] = [
  // Floresta - Tier 1-4
  {
    id: 'sun-herb',
    name: 'Erva-do-Sol',
    description: 'Uma erva dourada que cresce em clareiras ensolaradas. Possui propriedades curativas.',
    tier: 1,
    biome: ['forest'],
    rarity: 'common',
    properties: [
      { type: 'healing', potency: 25 }
    ],
    spawnConditions: [
      { type: 'time', value: 'day', modifier: 1.5 },
      { type: 'weather', value: 'sunny', modifier: 1.2 }
    ],
    baseYield: 3,
    value: 5
  },
  {
    id: 'glow-moss',
    name: 'Musgo-Luminoso',
    description: 'Um musgo que emite uma suave luz azul à noite. Restaura energia mágica.',
    tier: 2,
    biome: ['forest'],
    rarity: 'uncommon',
    properties: [
      { type: 'mana', potency: 15 }
    ],
    spawnConditions: [
      { type: 'time', value: 'night', modifier: 2.0 },
      { type: 'moon', value: 'full', modifier: 1.5 }
    ],
    baseYield: 2,
    value: 12
  },
  {
    id: 'shadow-root',
    name: 'Raiz-Sombria',
    description: 'Uma raiz negra que cresce em áreas sombrias. Concede resistência a venenos.',
    tier: 3,
    biome: ['forest'],
    rarity: 'rare',
    properties: [
      { type: 'defense', potency: 20, duration: 300 }
    ],
    spawnConditions: [
      { type: 'time', value: 'night', modifier: 1.8 },
      { type: 'weather', value: 'cloudy', modifier: 1.3 }
    ],
    baseYield: 1,
    value: 25
  },
  {
    id: 'fairy-flower',
    name: 'Flor-de-Fada',
    description: 'Uma flor delicada que brilha com cores iridescentes. Aumenta a agilidade.',
    tier: 4,
    biome: ['forest'],
    rarity: 'epic',
    properties: [
      { type: 'utility', potency: 15, duration: 600 }
    ],
    spawnConditions: [
      { type: 'season', value: 'spring', modifier: 2.0 },
      { type: 'time', value: 'dawn', modifier: 1.5 }
    ],
    baseYield: 1,
    value: 50
  },

  // Montanha - Tier 1-4
  {
    id: 'stone-lichen',
    name: 'Líquen-Pedra',
    description: 'Um líquen resistente que cresce sobre rochas. Fortalece a defesa física.',
    tier: 1,
    biome: ['mountain'],
    rarity: 'common',
    properties: [
      { type: 'defense', potency: 10, duration: 300 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'sunny', modifier: 1.2 }
    ],
    baseYield: 3,
    value: 6
  },
  {
    id: 'crystal-grass',
    name: 'Cristal-Erva',
    description: 'Uma erva com pequenos cristais nas folhas. Amplifica poderes mágicos.',
    tier: 2,
    biome: ['mountain'],
    rarity: 'uncommon',
    properties: [
      { type: 'mana', potency: 25 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'clear', modifier: 1.3 }
    ],
    baseYield: 2,
    value: 15
  },
  {
    id: 'ethereal-dew',
    name: 'Orvalho-Eterno',
    description: 'Gotas de orvalho que nunca evaporam. Concede regeneração passiva.',
    tier: 3,
    biome: ['mountain'],
    rarity: 'rare',
    properties: [
      { type: 'healing', potency: 5, duration: 900 }
    ],
    spawnConditions: [
      { type: 'time', value: 'dawn', modifier: 2.0 },
      { type: 'weather', value: 'rainy', modifier: 1.5 }
    ],
    baseYield: 1,
    value: 30
  },
  {
    id: 'peak-flower',
    name: 'Flor-do-Pico',
    description: 'Uma flor que só cresce nos picos mais altos. Concede visão noturna.',
    tier: 4,
    biome: ['mountain'],
    rarity: 'epic',
    properties: [
      { type: 'utility', potency: 1, duration: 1200 }
    ],
    spawnConditions: [
      { type: 'season', value: 'summer', modifier: 1.8 }
    ],
    baseYield: 1,
    value: 60
  },

  // Deserto - Tier 1-4
  {
    id: 'blood-cactus',
    name: 'Cacto-Sangue',
    description: 'Um cacto com seiva vermelha. Concede resistência ao calor.',
    tier: 1,
    biome: ['desert'],
    rarity: 'common',
    properties: [
      { type: 'defense', potency: 15, duration: 600 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'sunny', modifier: 1.5 }
    ],
    baseYield: 2,
    value: 8
  },
  {
    id: 'quicksand-plant',
    name: 'Areia-Movediça',
    description: 'Uma planta camuflada na areia. Concede habilidades de camuflagem.',
    tier: 2,
    biome: ['desert'],
    rarity: 'uncommon',
    properties: [
      { type: 'utility', potency: 20, duration: 300 }
    ],
    spawnConditions: [
      { type: 'time', value: 'day', modifier: 1.3 }
    ],
    baseYield: 1,
    value: 18
  },
  {
    id: 'mirage-flower',
    name: 'Flor-do-Mirage',
    description: 'Uma flor que cria ilusões para se proteger. Concede habilidades ilusórias.',
    tier: 3,
    biome: ['desert'],
    rarity: 'rare',
    properties: [
      { type: 'utility', potency: 25, duration: 180 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'hot', modifier: 1.8 }
    ],
    baseYield: 1,
    value: 35
  },
  {
    id: 'deep-root',
    name: 'Raiz-Profunda',
    description: 'Uma raiz que atinge lençóis freáticos profundos. Detecta fontes de água.',
    tier: 4,
    biome: ['desert'],
    rarity: 'epic',
    properties: [
      { type: 'utility', potency: 1, duration: 900 }
    ],
    spawnConditions: [
      { type: 'season', value: 'winter', modifier: 2.0 }
    ],
    baseYield: 1,
    value: 70
  },

  // Tundra - Tier 1-4
  {
    id: 'ice-lichen',
    name: 'Líquen-Gelo',
    description: 'Um líquen que sobrevive em temperaturas congelantes. Concede resistência ao frio.',
    tier: 1,
    biome: ['tundra'],
    rarity: 'common',
    properties: [
      { type: 'defense', potency: 20, duration: 600 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'cold', modifier: 1.5 }
    ],
    baseYield: 2,
    value: 10
  },
  {
    id: 'frost-flower',
    name: 'Flor-Gélida',
    description: 'Uma flor que emana frio intenso. Pode congelar inimigos.',
    tier: 2,
    biome: ['tundra'],
    rarity: 'uncommon',
    properties: [
      { type: 'offense', potency: 15, duration: 120 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'snow', modifier: 1.8 }
    ],
    baseYield: 1,
    value: 20
  },
  {
    id: 'aurora-moss',
    name: 'Musgo-Aurora',
    description: 'Um musgo que brilha com as cores da aurora. Concede clarividência.',
    tier: 3,
    biome: ['tundra'],
    rarity: 'rare',
    properties: [
      { type: 'utility', potency: 30, duration: 300 }
    ],
    spawnConditions: [
      { type: 'time', value: 'night', modifier: 2.0 },
      { type: 'weather', value: 'clear', modifier: 1.5 }
    ],
    baseYield: 1,
    value: 40
  },
  {
    id: 'eternal-crystal',
    name: 'Cristal-Eterno',
    description: 'Um cristal que nunca derrete. Concede imortalidade temporária.',
    tier: 4,
    biome: ['tundra'],
    rarity: 'epic',
    properties: [
      { type: 'defense', potency: 999, duration: 10 }
    ],
    spawnConditions: [
      { type: 'season', value: 'winter', modifier: 2.5 },
      { type: 'moon', value: 'full', modifier: 2.0 }
    ],
    baseYield: 1,
    value: 100
  },

  // Costa (Coast) - Tier 1-4
  {
    id: 'sea-grass',
    name: 'Erva-Marinha',
    description: 'Plantas costeiras resistentes ao sal. Cura leve e refrescante.',
    tier: 1,
    biome: ['coast'],
    rarity: 'common',
    properties: [
      { type: 'healing', potency: 15 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'breeze', modifier: 1.2 },
      { type: 'time', value: 'day', modifier: 1.2 }
    ],
    baseYield: 3,
    value: 6
  },
  {
    id: 'salt-bloom',
    name: 'Flor-de-Sal',
    description: 'Cristais florais formados pela maresia. Restaura mana de forma estável.',
    tier: 2,
    biome: ['coast'],
    rarity: 'uncommon',
    properties: [
      { type: 'mana', potency: 20 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'clear', modifier: 1.3 },
      { type: 'time', value: 'dusk', modifier: 1.2 }
    ],
    baseYield: 2,
    value: 14
  },
  {
    id: 'foam-blossom',
    name: 'Flor-da-Espuma',
    description: 'Flores delicadas que surgem onde ondas quebram. Concede leve camuflagem.',
    tier: 3,
    biome: ['coast'],
    rarity: 'rare',
    properties: [
      { type: 'utility', potency: 10, duration: 300 }
    ],
    spawnConditions: [
      { type: 'time', value: 'dawn', modifier: 1.6 },
      { type: 'weather', value: 'fog', modifier: 1.4 }
    ],
    baseYield: 1,
    value: 28
  },
  {
    id: 'pearl-moss',
    name: 'Musgo-Pérola',
    description: 'Musgo brilhante com pequenas pérolas naturais. Aumenta qualidade de poções.',
    tier: 4,
    biome: ['coast'],
    rarity: 'epic',
    properties: [
      { type: 'utility', potency: 15, duration: 600 }
    ],
    spawnConditions: [
      { type: 'moon', value: 'full', modifier: 1.8 },
      { type: 'time', value: 'night', modifier: 1.5 }
    ],
    baseYield: 1,
    value: 55
  },

  // Savana - Tier 1-4
  {
    id: 'acacia-leaf',
    name: 'Folha-de-Acácia',
    description: 'Folhas aromáticas de acácia. Cura moderada e estabiliza o corpo.',
    tier: 1,
    biome: ['savanna'],
    rarity: 'common',
    properties: [
      { type: 'healing', potency: 20 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'sunny', modifier: 1.2 }
    ],
    baseYield: 3,
    value: 7
  },
  {
    id: 'savanna-sage',
    name: 'Sálvia-da-Savana',
    description: 'Erva aromática que melhora foco. Regenera mana lentamente.',
    tier: 2,
    biome: ['savanna'],
    rarity: 'uncommon',
    properties: [
      { type: 'mana', potency: 18 }
    ],
    spawnConditions: [
      { type: 'time', value: 'dawn', modifier: 1.4 }
    ],
    baseYield: 2,
    value: 16
  },
  {
    id: 'thornbloom',
    name: 'Flor-Espinho',
    description: 'Flores protegidas por espinhos. Aumenta defesa e retaliação leve.',
    tier: 3,
    biome: ['savanna'],
    rarity: 'rare',
    properties: [
      { type: 'defense', potency: 15, duration: 600 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'dry', modifier: 1.3 }
    ],
    baseYield: 1,
    value: 27
  },
  {
    id: 'sunmirror',
    name: 'Espelho-do-Sol',
    description: 'Cristais naturais que refletem luz intensa. Melhora furtividade diurna.',
    tier: 4,
    biome: ['savanna'],
    rarity: 'epic',
    properties: [
      { type: 'utility', potency: 20, duration: 300 }
    ],
    spawnConditions: [
      { type: 'time', value: 'day', modifier: 1.6 },
      { type: 'weather', value: 'clear', modifier: 1.4 }
    ],
    baseYield: 1,
    value: 60
  },

  // Pântano (Swamp) - Tier 1-4
  {
    id: 'swamp-reed',
    name: 'Junco-de-Pântano',
    description: 'Juncos medicinais que crescem em águas rasas. Purifica toxinas leves.',
    tier: 1,
    biome: ['swamp'],
    rarity: 'common',
    properties: [
      { type: 'healing', potency: 10 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'rainy', modifier: 1.3 }
    ],
    baseYield: 3,
    value: 6
  },
  {
    id: 'mud-lotus',
    name: 'Lótus-de-Lama',
    description: 'Flores que se abrem após chuvas. Regenera mana e foco.',
    tier: 2,
    biome: ['swamp'],
    rarity: 'uncommon',
    properties: [
      { type: 'mana', potency: 22 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'stormy', modifier: 1.5 },
      { type: 'time', value: 'dusk', modifier: 1.2 }
    ],
    baseYield: 2,
    value: 18
  },
  {
    id: 'witch-fennel',
    name: 'Erva-da-Bruxa',
    description: 'Erva rara de pântano com aroma forte. Potencializa poções ofensivas.',
    tier: 3,
    biome: ['swamp'],
    rarity: 'rare',
    properties: [
      { type: 'offense', potency: 20, duration: 120 }
    ],
    spawnConditions: [
      { type: 'time', value: 'night', modifier: 1.6 },
      { type: 'weather', value: 'fog', modifier: 1.4 }
    ],
    baseYield: 1,
    value: 32
  },
  {
    id: 'black-orchid',
    name: 'Orquídea-Negra',
    description: 'Orquídea profundamente escura. Concede camuflagem pantanosa excepcional.',
    tier: 4,
    biome: ['swamp'],
    rarity: 'epic',
    properties: [
      { type: 'utility', potency: 25, duration: 300 }
    ],
    spawnConditions: [
      { type: 'moon', value: 'new', modifier: 1.8 }
    ],
    baseYield: 1,
    value: 70
  },

  // Selva (Jungle) - Tier 1-4
  {
    id: 'fern-heart',
    name: 'Coração-de-Samambaia',
    description: 'Broto central de grandes samambaias. Cura e vigor.',
    tier: 1,
    biome: ['jungle'],
    rarity: 'common',
    properties: [
      { type: 'healing', potency: 18 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'humid', modifier: 1.3 }
    ],
    baseYield: 3,
    value: 7
  },
  {
    id: 'spirit-vine',
    name: 'Cipó-Espírito',
    description: 'Cipós místicos que ressoam com energia. Regenera mana rapidamente.',
    tier: 2,
    biome: ['jungle'],
    rarity: 'uncommon',
    properties: [
      { type: 'mana', potency: 28 }
    ],
    spawnConditions: [
      { type: 'time', value: 'night', modifier: 1.5 }
    ],
    baseYield: 2,
    value: 20
  },
  {
    id: 'venom-lily',
    name: 'Lírio-Venenoso',
    description: 'Flor com seiva tóxica. Aumenta poder ofensivo envenenado.',
    tier: 3,
    biome: ['jungle'],
    rarity: 'rare',
    properties: [
      { type: 'offense', potency: 25, duration: 120 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'stormy', modifier: 1.3 }
    ],
    baseYield: 1,
    value: 35
  },
  {
    id: 'dream-orchid',
    name: 'Orquídea-Onírica',
    description: 'Orquídea rara que induz sonhos lúcidos. Melhora invisibilidade.',
    tier: 4,
    biome: ['jungle'],
    rarity: 'epic',
    properties: [
      { type: 'utility', potency: 20, duration: 240 }
    ],
    spawnConditions: [
      { type: 'moon', value: 'full', modifier: 1.7 }
    ],
    baseYield: 1,
    value: 75
  },

  // Geleira (Glacier) - Tier 1-4
  {
    id: 'snow-thyme',
    name: 'Tomilho-de-Neve',
    description: 'Erva aromática que resiste ao gelo. Aumenta resistência ao frio.',
    tier: 1,
    biome: ['glacier'],
    rarity: 'common',
    properties: [
      { type: 'defense', potency: 18, duration: 600 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'snow', modifier: 1.4 }
    ],
    baseYield: 3,
    value: 9
  },
  {
    id: 'glacial-algae',
    name: 'Alga-Glacial',
    description: 'Microflora do gelo. Recupera mana e estabiliza poções frias.',
    tier: 2,
    biome: ['glacier'],
    rarity: 'uncommon',
    properties: [
      { type: 'mana', potency: 22 }
    ],
    spawnConditions: [
      { type: 'time', value: 'dawn', modifier: 1.5 }
    ],
    baseYield: 2,
    value: 18
  },
  {
    id: 'diamond-lichen',
    name: 'Líquen-Diamante',
    description: 'Líquen extremamente duro. Fortalece defesa e eficiência.',
    tier: 3,
    biome: ['glacier'],
    rarity: 'rare',
    properties: [
      { type: 'defense', potency: 25, duration: 600 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'clear', modifier: 1.3 }
    ],
    baseYield: 1,
    value: 40
  },
  {
    id: 'star-ice',
    name: 'Gelo-Estelar',
    description: 'Formações raras de gelo com brilho estelar. Melhora clarividência.',
    tier: 4,
    biome: ['glacier'],
    rarity: 'epic',
    properties: [
      { type: 'utility', potency: 25, duration: 300 }
    ],
    spawnConditions: [
      { type: 'moon', value: 'crescent', modifier: 1.6 }
    ],
    baseYield: 1,
    value: 90
  },

  // Vulcânico - Tier 1-4
  {
    id: 'ash-herb',
    name: 'Erva-de-Cinza',
    description: 'Erva que cresce em cinzas quentes. Resistência a calor e queimaduras.',
    tier: 1,
    biome: ['volcanic'],
    rarity: 'common',
    properties: [
      { type: 'defense', potency: 20, duration: 600 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'hot', modifier: 1.4 }
    ],
    baseYield: 3,
    value: 10
  },
  {
    id: 'ember-bloom',
    name: 'Flor-Brasa',
    description: 'Flores que resistem a brasas. Reforça mana ígnea.',
    tier: 2,
    biome: ['volcanic'],
    rarity: 'uncommon',
    properties: [
      { type: 'mana', potency: 26 }
    ],
    spawnConditions: [
      { type: 'time', value: 'dusk', modifier: 1.4 }
    ],
    baseYield: 2,
    value: 22
  },
  {
    id: 'smoke-sage',
    name: 'Sálvia-Fumaça',
    description: 'Erva aromática em fumarolas. Aumenta ataque com dano de fogo.',
    tier: 3,
    biome: ['volcanic'],
    rarity: 'rare',
    properties: [
      { type: 'offense', potency: 28, duration: 120 }
    ],
    spawnConditions: [
      { type: 'weather', value: 'windy', modifier: 1.3 }
    ],
    baseYield: 1,
    value: 42
  },
  {
    id: 'obsidian-orchid',
    name: 'Orquídea-de-Obsidiana',
    description: 'Orquídea resistente feita de vidro vulcânico. Excelente camuflagem em rochas.',
    tier: 4,
    biome: ['volcanic'],
    rarity: 'epic',
    properties: [
      { type: 'utility', potency: 30, duration: 300 }
    ],
    spawnConditions: [
      { type: 'moon', value: 'new', modifier: 1.7 }
    ],
    baseYield: 1,
    value: 95
  }
];

// Poções e Elixires
export const potions: Potion[] = [
  // Poções de Cura - Tier 1-3
  {
    id: 'minor-healing-potion',
    name: 'Poção de Cura Menor',
    description: 'Uma poção básica que restaura uma pequena quantidade de saúde.',
    tier: 1,
    ingredients: [
      { id: 'sun-herb', quantity: 2 },
      { id: 'water', quantity: 1 }
    ],
    process: {
      type: 'infusion',
      duration: 30,
      equipment: ['mortar', 'alembic'],
      temperature: 80,
      successRate: 85
    },
    effects: [
      { type: 'heal', value: 25 }
    ],
    qualityTiers: [
      { quality: 'poor', minSkill: 1, effectMultiplier: 0.7, durationMultiplier: 1.0, appearance: 'Líquido turvo' },
      { quality: 'normal', minSkill: 10, effectMultiplier: 1.0, durationMultiplier: 1.0, appearance: 'Líquido vermelho claro' },
      { quality: 'good', minSkill: 25, effectMultiplier: 1.2, durationMultiplier: 1.0, appearance: 'Líquido vermelho brilhante' },
      { quality: 'excellent', minSkill: 50, effectMultiplier: 1.4, durationMultiplier: 1.0, appearance: 'Líquido rubi' },
      { quality: 'perfect', minSkill: 75, effectMultiplier: 1.6, durationMultiplier: 1.0, appearance: 'Líquido rubi luminoso' }
    ],
    type: 'potion',
    value: 15
  },
  {
    id: 'healing-potion',
    name: 'Poção de Cura',
    description: 'Uma poção eficaz que restaura uma quantidade moderada de saúde.',
    tier: 2,
    ingredients: [
      { id: 'sun-herb', quantity: 3 },
      { id: 'stone-lichen', quantity: 1 },
      { id: 'water', quantity: 1 }
    ],
    process: {
      type: 'infusion',
      duration: 45,
      equipment: ['mortar', 'alembic'],
      temperature: 85,
      successRate: 75
    },
    effects: [
      { type: 'heal', value: 50 }
    ],
    qualityTiers: [
      { quality: 'poor', minSkill: 15, effectMultiplier: 0.7, durationMultiplier: 1.0, appearance: 'Líquido avermelhado' },
      { quality: 'normal', minSkill: 25, effectMultiplier: 1.0, durationMultiplier: 1.0, appearance: 'Líquido vermelho' },
      { quality: 'good', minSkill: 40, effectMultiplier: 1.2, durationMultiplier: 1.0, appearance: 'Líquido vermelho intenso' },
      { quality: 'excellent', minSkill: 60, effectMultiplier: 1.4, durationMultiplier: 1.0, appearance: 'Líquido escarlate' },
      { quality: 'perfect', minSkill: 80, effectMultiplier: 1.6, durationMultiplier: 1.0, appearance: 'Líquido escarlate brilhante' }
    ],
    type: 'potion',
    value: 30
  },
  {
    id: 'greater-healing-potion',
    name: 'Poção de Cura Maior',
    description: 'Uma poção poderosa que restaura uma grande quantidade de saúde.',
    tier: 3,
    ingredients: [
      { id: 'sun-herb', quantity: 5 },
      { id: 'ethereal-dew', quantity: 2 },
      { id: 'crystal-grass', quantity: 1 },
      { id: 'purified-water', quantity: 1 }
    ],
    process: {
      type: 'distillation',
      duration: 60,
      equipment: ['retort', 'filter'],
      temperature: 90,
      successRate: 60
    },
    effects: [
      { type: 'heal', value: 100 }
    ],
    qualityTiers: [
      { quality: 'poor', minSkill: 30, effectMultiplier: 0.7, durationMultiplier: 1.0, appearance: 'Líquido denso' },
      { quality: 'normal', minSkill: 45, effectMultiplier: 1.0, durationMultiplier: 1.0, appearance: 'Líquido vermelho escuro' },
      { quality: 'good', minSkill: 60, effectMultiplier: 1.2, durationMultiplier: 1.0, appearance: 'Líquido carmesim' },
      { quality: 'excellent', minSkill: 75, effectMultiplier: 1.4, durationMultiplier: 1.0, appearance: 'Líquido carmesim brilhante' },
      { quality: 'perfect', minSkill: 90, effectMultiplier: 1.6, durationMultiplier: 1.0, appearance: 'Líquido carmesim luminoso' }
    ],
    type: 'potion',
    value: 60
  },

  // Poções de Mana - Tier 1-3
  {
    id: 'minor-mana-potion',
    name: 'Poção de Mana Menor',
    description: 'Uma poção básica que restaura uma pequena quantidade de mana.',
    tier: 1,
    ingredients: [
      { id: 'glow-moss', quantity: 2 },
      { id: 'water', quantity: 1 }
    ],
    process: {
      type: 'infusion',
      duration: 35,
      equipment: ['mortar', 'alembic'],
      temperature: 75,
      successRate: 80
    },
    effects: [
      { type: 'mana', value: 15 }
    ],
    qualityTiers: [
      { quality: 'poor', minSkill: 5, effectMultiplier: 0.7, durationMultiplier: 1.0, appearance: 'Líquido azul pálido' },
      { quality: 'normal', minSkill: 15, effectMultiplier: 1.0, durationMultiplier: 1.0, appearance: 'Líquido azul claro' },
      { quality: 'good', minSkill: 30, effectMultiplier: 1.2, durationMultiplier: 1.0, appearance: 'Líquido azul' },
      { quality: 'excellent', minSkill: 55, effectMultiplier: 1.4, durationMultiplier: 1.0, appearance: 'Líquido azul intenso' },
      { quality: 'perfect', minSkill: 80, effectMultiplier: 1.6, durationMultiplier: 1.0, appearance: 'Líquido azul luminoso' }
    ],
    type: 'potion',
    value: 20
  },
  {
    id: 'mana-potion',
    name: 'Poção de Mana',
    description: 'Uma poção eficaz que restaura uma quantidade moderada de mana.',
    tier: 2,
    ingredients: [
      { id: 'glow-moss', quantity: 3 },
      { id: 'crystal-grass', quantity: 1 },
      { id: 'purified-water', quantity: 1 }
    ],
    process: {
      type: 'distillation',
      duration: 50,
      equipment: ['alembic', 'filter'],
      temperature: 80,
      successRate: 70
    },
    effects: [
      { type: 'mana', value: 30 }
    ],
    qualityTiers: [
      { quality: 'poor', minSkill: 20, effectMultiplier: 0.7, durationMultiplier: 1.0, appearance: 'Líquido azul pálido' },
      { quality: 'normal', minSkill: 35, effectMultiplier: 1.0, durationMultiplier: 1.0, appearance: 'Líquido azul' },
      { quality: 'good', minSkill: 50, effectMultiplier: 1.2, durationMultiplier: 1.0, appearance: 'Líquido azul intenso' },
      { quality: 'excellent', minSkill: 70, effectMultiplier: 1.4, durationMultiplier: 1.0, appearance: 'Líquido azul profundo' },
      { quality: 'perfect', minSkill: 85, effectMultiplier: 1.6, durationMultiplier: 1.0, appearance: 'Líquido azul luminoso' }
    ],
    type: 'potion',
    value: 40
  },
  {
    id: 'greater-mana-potion',
    name: 'Poção de Mana Maior',
    description: 'Uma poção poderosa que restaura uma grande quantidade de mana.',
    tier: 3,
    ingredients: [
      { id: 'glow-moss', quantity: 5 },
      { id: 'crystal-grass', quantity: 2 },
      { id: 'ethereal-dew', quantity: 1 },
      { id: 'purified-water', quantity: 1 }
    ],
    process: {
      type: 'distillation',
      duration: 65,
      equipment: ['retort', 'filter', 'crystalloscope'],
      temperature: 85,
      successRate: 55
    },
    effects: [
      { type: 'mana', value: 60 }
    ],
    qualityTiers: [
      { quality: 'poor', minSkill: 40, effectMultiplier: 0.7, durationMultiplier: 1.0, appearance: 'Líquido azul escuro' },
      { quality: 'normal', minSkill: 55, effectMultiplier: 1.0, durationMultiplier: 1.0, appearance: 'Líquido azul profundo' },
      { quality: 'good', minSkill: 70, effectMultiplier: 1.2, durationMultiplier: 1.0, appearance: 'Líquido azul cobalto' },
      { quality: 'excellent', minSkill: 80, effectMultiplier: 1.4, durationMultiplier: 1.0, appearance: 'Líquido azul safira' },
      { quality: 'perfect', minSkill: 95, effectMultiplier: 1.6, durationMultiplier: 1.0, appearance: 'Líquido azul safira luminoso' }
    ],
    type: 'potion',
    value: 80
  },

  // Poções de Buff - Tier 2-4
  {
    id: 'strength-potion',
    name: 'Poção de Força',
    description: 'Uma poção que aumenta temporariamente a força física.',
    tier: 2,
    ingredients: [
      { id: 'stone-lichen', quantity: 3 },
      { id: 'blood-cactus', quantity: 1 },
      { id: 'alchemical-salt', quantity: 1 }
    ],
    process: {
      type: 'fusion',
      duration: 40,
      equipment: ['mortar', 'crucible'],
      temperature: 120,
      successRate: 65
    },
    effects: [
      { type: 'buff', value: 5, duration: 600, stat: 'strength' }
    ],
    qualityTiers: [
      { quality: 'poor', minSkill: 25, effectMultiplier: 0.7, durationMultiplier: 0.8, appearance: 'Líquido marrom' },
      { quality: 'normal', minSkill: 40, effectMultiplier: 1.0, durationMultiplier: 1.0, appearance: 'Líquido marrom avermelhado' },
      { quality: 'good', minSkill: 55, effectMultiplier: 1.2, durationMultiplier: 1.2, appearance: 'Líquido marrom intenso' },
      { quality: 'excellent', minSkill: 75, effectMultiplier: 1.4, durationMultiplier: 1.4, appearance: 'Líquido marrom brilhante' },
      { quality: 'perfect', minSkill: 90, effectMultiplier: 1.6, durationMultiplier: 1.6, appearance: 'Líquido marrom luminoso' }
    ],
    type: 'potion',
    value: 50
  },
  {
    id: 'agility-potion',
    name: 'Poção de Agilidade',
    description: 'Uma poção que aumenta temporariamente a agilidade e velocidade.',
    tier: 3,
    ingredients: [
      { id: 'fairy-flower', quantity: 2 },
      { id: 'quicksand-plant', quantity: 1 },
      { id: 'crystal-dust', quantity: 1 }
    ],
    process: {
      type: 'infusion',
      duration: 45,
      equipment: ['mortar', 'alembic'],
      temperature: 70,
      successRate: 60
    },
    effects: [
      { type: 'buff', value: 5, duration: 600, stat: 'dexterity' }
    ],
    qualityTiers: [
      { quality: 'poor', minSkill: 35, effectMultiplier: 0.7, durationMultiplier: 0.8, appearance: 'Líquido verde pálido' },
      { quality: 'normal', minSkill: 50, effectMultiplier: 1.0, durationMultiplier: 1.0, appearance: 'Líquido verde' },
      { quality: 'good', minSkill: 65, effectMultiplier: 1.2, durationMultiplier: 1.2, appearance: 'Líquido verde esmeralda' },
      { quality: 'excellent', minSkill: 80, effectMultiplier: 1.4, durationMultiplier: 1.4, appearance: 'Líquido verde esmeralda brilhante' },
      { quality: 'perfect', minSkill: 95, effectMultiplier: 1.6, durationMultiplier: 1.6, appearance: 'Líquido verde esmeralda luminoso' }
    ],
    type: 'potion',
    value: 70
  },
  {
    id: 'invisibility-potion',
    name: 'Poção de Invisibilidade',
    description: 'Uma poção rara que concede invisibilidade temporária.',
    tier: 4,
    ingredients: [
      { id: 'mirage-flower', quantity: 3 },
      { id: 'aurora-moss', quantity: 2 },
      { id: 'ethereal-essence', quantity: 1 },
      { id: 'magical-ether', quantity: 1 }
    ],
    process: {
      type: 'crystallization',
      duration: 90,
      equipment: ['retort', 'crystalloscope', 'prism'],
      temperature: 25,
      successRate: 40
    },
    effects: [
      { type: 'utility', value: 1, duration: 180 }
    ],
    qualityTiers: [
      { quality: 'poor', minSkill: 60, effectMultiplier: 0.7, durationMultiplier: 0.7, appearance: 'Líquido transparente' },
      { quality: 'normal', minSkill: 75, effectMultiplier: 1.0, durationMultiplier: 1.0, appearance: 'Líquido quase invisível' },
      { quality: 'good', minSkill: 85, effectMultiplier: 1.2, durationMultiplier: 1.2, appearance: 'Líquido invisível' },
      { quality: 'excellent', minSkill: 95, effectMultiplier: 1.4, durationMultiplier: 1.4, appearance: 'Líquido completamente invisível' },
      { quality: 'perfect', minSkill: 100, effectMultiplier: 1.6, durationMultiplier: 1.6, appearance: 'Líquido imperceptível' }
    ],
    type: 'potion',
    value: 150
  }
];

// Equipamentos de Alquimia
export const alchemyEquipment: AlchemyEquipment[] = [
  {
    id: 'basic-mortar',
    name: 'Mortário Básico',
    description: 'Um mortário de pedra para triturar ingredientes.',
    tier: 1,
    type: 'mortar',
    bonuses: {
      quality: 5,
      speed: 0,
      success: 0,
      yield: 0
    },
    value: 50
  },
  {
    id: 'basic-alembic',
    name: 'Alambique Básico',
    description: 'Um alambique de vidro para destilação simples.',
    tier: 1,
    type: 'alembic',
    bonuses: {
      quality: 0,
      speed: 10,
      success: 5,
      yield: 0
    },
    value: 75
  },
  {
    id: 'golden-mortar',
    name: 'Mortário Dourado',
    description: 'Um mortário de ouro que melhora a qualidade das poções.',
    tier: 2,
    type: 'mortar',
    bonuses: {
      quality: 15,
      speed: 5,
      success: 10,
      yield: 5
    },
    requirements: {
      level: 25
    },
    value: 200
  },
  {
    id: 'arcane-alembic',
    name: 'Alambique Arcano',
    description: 'Um alambique encantado que destila essências puras.',
    tier: 3,
    type: 'alembic',
    bonuses: {
      quality: 20,
      speed: 15,
      success: 15,
      yield: 10
    },
    requirements: {
      level: 50
    },
    value: 500
  }
];

// Configuração de spawn de ervas
/* deprecated duplicate, use '@/lib/herb-spawn-config' */ const legacyHerbSpawnConfig: HerbSpawnConfig[] = [
  {
    herbId: 'sun-herb',
    biome: 'forest',
    baseChance: 15,
    minLevel: 1,
    maxPerRegion: 10,
    respawnTime: 30,
    seasonalModifiers: {
      spring: 1.5,
      summer: 2.0,
      autumn: 1.0,
      winter: 0.5
    },
    weatherModifiers: {
      sunny: 1.8,
      rainy: 0.7,
      cloudy: 1.2,
      stormy: 0.3
    },
    timeModifiers: {
      day: 1.5,
      night: 0.5,
      dawn: 1.2,
      dusk: 1.0
    }
  },
  {
    herbId: 'glow-moss',
    biome: 'forest',
    baseChance: 8,
    minLevel: 10,
    maxPerRegion: 5,
    respawnTime: 60,
    seasonalModifiers: {
      spring: 1.2,
      summer: 1.0,
      autumn: 1.5,
      winter: 0.8
    },
    weatherModifiers: {
      sunny: 0.8,
      rainy: 1.5,
      cloudy: 1.0,
      stormy: 0.5
    },
    timeModifiers: {
      day: 0.3,
      night: 2.0,
      dawn: 0.8,
      dusk: 1.2
    }
  }
];

// Habilidades de Alquimia
export const alchemySkills: AlchemySkill[] = [
  {
    id: 'herbalism',
    name: 'Herbalismo',
    value: 1,
    isLocked: false,
    description: 'Habilidade de identificar e coletar plantas selvagens.',
    unlocksAtLevel: 1,
    bonuses: {
      yield: 5,
      discovery: 10
    }
  },
  {
    id: 'basic-brewing',
    name: 'Preparação Básica',
    value: 1,
    isLocked: false,
    description: 'Habilidade de preparar poções básicas.',
    unlocksAtLevel: 1,
    bonuses: {
      quality: 5,
      success: 10
    }
  },
  {
    id: 'advanced-extraction',
    name: 'Extração Avançada',
    value: 0,
    isLocked: true,
    description: 'Técnicas avançadas de extração de essências.',
    unlocksAtLevel: 25,
    bonuses: {
      quality: 15,
      yield: 10,
      speed: 10
    }
  },
  {
    id: 'master-combination',
    name: 'Combinação Mestre',
    value: 0,
    isLocked: true,
    description: 'Habilidade de combinar ingredientes complexos.',
    unlocksAtLevel: 50,
    bonuses: {
      quality: 25,
      success: 20,
      discovery: 25
    }
  },
  {
    id: 'transmutation',
    name: 'Transmutação',
    value: 0,
    isLocked: true,
    description: 'Arte de transformar materiais básicos.',
    unlocksAtLevel: 75,
    bonuses: {
      quality: 35,
      success: 30,
      yield: 20
    }
  }
];