# Sistema de Jogador e Estatísticas

## Visão Geral

O sistema de jogador gerencia todos os aspectos do personagem do jogador, incluindo atributos, habilidades, inventário, equipamentos e progressão.

## Estrutura do Jogador

### Tipo Principal: `Player`

```typescript
interface Player {
  id: string;
  name: string;
  level: number;
  exp: {
    current: number;
    max: number;
  };
  hp: {
    current: number;
    max: number;
  };
  mp: {
    current: number;
    max: number;
  };
  stats: {
    strength: number;
    dexterity: number;
    constitution: number;
    intelligence: number;
    wisdom: number;
    charisma: number;
  };
  attributePoints: number;
  gold: number;
  inventory: InventoryItem[];
  equipment: EquipmentSlots;
  skills: Skill[];
  knownRecipeIds: string[];
  factionId: string | null;
  worldPosition: AxialCoordinates;
  position: AxialCoordinates;
  currentView: PlayerView;
  travel: PlayerTravelState | null;
  currentAction: PlayerAction | null;
  companions: Companion[];
  companionSlots: number;
  strongholds: StrongholdClaim[];
}
```

## Atributos do Jogador

### Atributos Base

| Atributo | Descrição | Efeitos Principais |
|----------|-----------|-------------------|
| **Strength** | Força física | Dano físico, capacidade de carga |
| **Dexterity** | Destreza | Precisão, esquiva, velocidade de ataque |
| **Constitution** | Constituição | Vida máxima, resistência |
| **Intelligence** | Inteligência | Dano mágico, mana máxima |
| **Wisdom** | Sabedoria | Regeneração de mana, percepção |
| **Charisma** | Carisma | Preços no comércio, influência em facções |

### Sistema de Pontos de Atributo

- **Ganho por nível**: 3 pontos por nível
- **Custo**: 1 ponto por aumento de atributo
- **Máximo base**: Sem limite (balanceado por custo exponencial futuro)

## Sistema de Níveis e Experiência

### Progressão de Nível

```typescript
// Fórmula de experiência necessária
const baseExp = 100;
const expMultiplier = 1.5;

function calculateMaxExp(level: number): number {
  return Math.floor(baseExp * Math.pow(expMultiplier, level - 1));
}
```

### Ganho de Experiência

- **Combate**: Baseado no nível do inimigo
- **Quests**: Experiência fixa por missão
- **Crafting**: Experiência baseada na complexidade
- **Coleta**: Experiência por ação de coleta

## Habilidades do Jogador

### Habilidades Implementadas

| Habilidade | Tipo | Descrição | Efeitos |
|------------|------|-----------|---------|
| **Woodcutting** | Coleta | Corte de madeira | +Eficiência em coleta de madeira |
| **Mining** | Coleta | Mineração de recursos | +Eficiência em mineração |
| **Foraging** | Coleta | Coleta de recursos naturais | +Eficiência em coleta geral |
| **Hunting** | Combate | Rastreamento e caça | +Chance de encontrar criaturas raras |
| **Alchemy** | Crafting | Fabricação de poções | +Qualidade em poções, +Taxa de sucesso |
| **Blacksmithing** | Crafting | Fabricação de armas/armaduras | +Qualidade em equipamentos |
| **Cooking** | Crafting | Preparação de alimentos | +Bônus em consumíveis |

### Sistema de Bloqueio de Habilidades

- **Bloqueio/Desbloqueio**: Habilidades podem ser bloqueadas para evitar ganho de XP
- **Progressão**: XP ganho por ações relacionadas à habilidade
- **Bônus**: Efeitos passivos baseados no nível da habilidade

## Sistema de Vida e Mana

### Vida (HP)
- **Base**: 100 + (Constitution × 10)
- **Regeneração**: 1% por minuto (base)
- **Bônus**: Equipamentos, poções, habilidades

### Mana (MP)
- **Base**: 50 + (Intelligence × 8)
- **Regeneração**: 2% por minuto (base)
- **Bônus**: Equipamentos, poções, habilidades

## Sistema de Movimento e Posição

### Coordenadas Hexagonais

```typescript
interface AxialCoordinates {
  q: number; // Coordenada Q (eixo horizontal)
  r: number; // Coordenada R (eixo diagonal)
}
```

### Sistema de Viagem

```typescript
interface PlayerTravelState {
  from: AxialCoordinates;
  to: AxialCoordinates;
  startTime: number;
  endTime: number;
  entryPoint: EntryPoint;
}
```

### Velocidade de Movimento

| Bioma | Tempo por Hex (minutos) | Multiplicador |
|-------|-------------------------|---------------|
| **Plains** | 2.0 | 1.0x |
| **Forest** | 3.0 | 0.67x |
| **Mountain** | 4.0 | 0.5x |
| **Water** | 6.0 | 0.33x |
| **Desert** | 3.5 | 0.57x |
| **Tundra** | 3.2 | 0.63x |

### Bônus de Velocidade

- **Equipamentos**: Botas, anéis, amuletos
- **Poções**: Poções de velocidade
- **Habilidades**: Habilidades passivas
- **Estradas**: +40% de velocidade em estradas

## Sistema de Ações

### Tipos de Ação

```typescript
type PlayerActionType = 
  | 'woodcutting'
  | 'mining' 
  | 'foraging'
  | 'hunting'
  | 'crafting'
  | 'building'
  | 'alchemy';
```

### Estrutura de Ação

```typescript
interface PlayerAction {
  type: PlayerActionType;
  startTime: number;
  endTime: number;
  targetEnemyId?: string; // Para caça
}
```

## Companheiros

### Sistema de Companheiros

```typescript
interface Companion {
  id: string;
  name: string;
  npcId: string;
  status: 'following' | 'assigned';
  assignedTo: { regionId: string } | null;
  effects: {
    speedMultiplier?: number;
    combatBonus?: number;
    gatheringBonus?: number;
  };
}
```

### Slots de Companheiros

- **Slots base**: 2 slots
- **Expansão**: Via equipamentos ou habilidades
- **Efeitos**: Bônus passivos baseados no companheiro

## Dados de Exemplo do Jogador

### Jogador Inicial

```typescript
const mockPlayer: Player = {
  id: 'player-1',
  name: 'Aventureiro',
  level: 1,
  exp: { current: 0, max: 100 },
  hp: { current: 100, max: 100 },
  mp: { current: 50, max: 50 },
  stats: {
    strength: 10,
    dexterity: 10,
    constitution: 10,
    intelligence: 10,
    wisdom: 10,
    charisma: 10
  },
  attributePoints: 0,
  gold: 100,
  inventory: [
    { id: 'wood', quantity: 5 },
    { id: 'stone', quantity: 3 }
  ],
  equipment: {
    weapon: undefined,
    armor: undefined,
    accessory1: undefined,
    accessory2: undefined
  },
  skills: [
    { id: 'woodcutting', name: 'Corte de Madeira', value: 1, isLocked: false },
    { id: 'mining', name: 'Mineração', value: 1, isLocked: false },
    { id: 'foraging', name: 'Coleta', value: 1, isLocked: false },
    { id: 'hunting', name: 'Caça', value: 1, isLocked: false },
    { id: 'alchemy', name: 'Alquimia', value: 1, isLocked: false }
  ],
  knownRecipeIds: ['recipe-wood-plank', 'recipe-stone-brick'],
  factionId: null,
  worldPosition: { q: 0, r: 0 },
  position: { q: 8, r: 8 },
  currentView: { type: 'world' },
  travel: null,
  currentAction: null,
  companions: [],
  companionSlots: 2,
  strongholds: []
};
```

## Funções e Métodos Principais

### Gerenciamento de Estado

```typescript
// Atualização do jogador
updatePlayer((draft: Player) => {
  // Modificações no draft
});

// Gasto de pontos de atributo
handleSpendAttributePoint(stat: Attribute);

// Level up automático
handleLevelUp(currentXp: number, xpGain: number, maxXp: number);

// Movimento entre hexágonos
handleMoveToHex(coords: AxialCoordinates);
```

### Sistema de Ações

```typescript
// Iniciar ação de coleta
handleStartHarvesting(resource: HarvestableResource, onComplete: () => void);

// Iniciar caça
handleStartHunting(biome: BiomeType);

// Coletar ervas
handleCollectHerb(tile: AxialCoordinates, herbId: string);
```

## Balanceamento e Configurações

### Configurações de Jogador

- **Vida base**: 100
- **Mana base**: 50
- **Experiência base**: 100
- **Multiplicador de XP**: 1.5
- **Pontos por nível**: 3
- **Slots de companheiro base**: 2

### Fórmulas de Cálculo

```typescript
// Vida máxima
const maxHp = 100 + (player.stats.constitution * 10);

// Mana máxima  
const maxMp = 50 + (player.stats.intelligence * 8);

// Dano físico base
const physicalDamage = player.stats.strength * 2;

// Dano mágico base
const magicalDamage = player.stats.intelligence * 2;
```

Esta documentação fornece uma visão completa do sistema de jogador, permitindo fácil continuidade do desenvolvimento e balanceamento futuro.