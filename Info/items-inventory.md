# Sistema de Itens e Inventário

## Visão Geral

O sistema de itens gerencia todos os objetos do jogo, incluindo recursos, equipamentos, consumíveis e itens especiais. O inventário do jogador permite armazenamento, organização e uso de itens.

## Estrutura de Itens

### Tipo Principal: `Item`

```typescript
interface Item {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  aiHint: string;
  type: 'weapon' | 'shield' | 'armor' | 'accessory' | 'consumable' | 'resource' | 'cosmetic';
  slot?: 'mainHand' | 'offHand' | 'head' | 'body' | 'legs' | 'feet' | 'ring1' | 'ring2';
  // Tipagem de dano para armas (fraquezas/resistências)
  damageType?: 'slashing' | 'piercing' | 'blunt' | 'magic';
  /** Item exclusivo de administração; não obtível por meios normais */
  adminOnly?: boolean;
  stats?: {
    attack?: number;
    defense?: number;
  };
  effects?: {
    heal?: number;
    /** Multiplicador de velocidade de movimento (ex.: 6 = +500% sobre base) */
    speedMultiplier?: number;
    /** Kit de construção: id do template de construção erguido */
    buildTemplateId?: string;
    /** Duração da obra em milissegundos */
    buildTimeMs?: number;
    /** Consumível que ensina uma receita específica ao ser usado */
    learnRecipeId?: string;
  };
  value?: number; // valor base em ouro
  requirements?: {
    level?: number;
  };
}
```

### Tipos de Itens

| Tipo | Descrição | Exemplos |
|------|-----------|----------|
| `weapon` | Armas principais | Espadas, machados, picaretas |
| `shield` | Escudos de defesa | Escudos de madeira |
| `armor` | Armaduras | Capacetes, peitorais, botas |
| `accessory` | Acessórios | Anéis |
| `consumable` | Consumíveis (inclui kits de construção) | Poções, alimentos, kits |
| `resource` | Recursos básicos | Madeira, pedra, minério |
| `cosmetic` | Cosméticos | Avatares, visuais |

## Catálogo Completo de Itens

### Recursos Básicos

| ID | Nome | Tipo | Valor | Descrição |
|----|------|------|-------|-----------|
| `wood` | Madeira | resource | 1 | Madeira básica para crafting |
| `stone` | Pedra | resource | 2 | Pedra para construções básicas |
| `iron-ore` | Minério de Ferro | resource | 20 | Minério para fundição |
| `coal` | Carvão | resource | 20 | Combustível avançado para forja |
| `charcoal` | Carvão Vegetal | resource | 6 | Combustível básico para fundição |

### Poções e Consumíveis

| ID | Nome | Tipo | Valor | Efeitos |
|----|------|------|-------|---------|
| `healing-potion-basic` | Poção de Cura (Básica) | consumable | 25 | effects.heal: 35 |
| `mana-potion-basic` | Poção de Mana (Básica) | consumable | 30 | effects.heal: 25 |
| `strength-potion` | Poção de Força | consumable | 40 | effects.heal: 15; Em combate: buff de Força (BattleView) |
| `speed-potion` | Poção de Velocidade | consumable | 45 | effects.speedMultiplier: 1.3; Em combate: +5% crítico, -3% erro |
| `defense-potion` | Poção de Defesa | consumable | 35 | effects.heal: 10; Em combate: buff de Defesa (BattleView) |
| `anti-venom-potion` | Poção Anti-Veneno | consumable | 60 | effects.heal: 8; sem lógica de antídoto em combate (ainda) |

> Nota: Em combate, `BattleView.tsx` aplica bônus hardcoded por ID de poção (força, defesa, velocidade), independentemente dos valores em `effects`. A `speed-potion` usa `effects.speedMultiplier`. A `mana-potion-basic` possui `effects.heal`, apesar do nome.

### Equipamentos

#### Armas

| ID | Nome | Tipo | Slot | Valor | Requisitos | Efeitos |
|----|------|------|------|-------|------------|---------|
| `sword-basic` | Espada Básica | weapon | weapon | 200 | Nível 1 | Dano: 15-20 |
| `axe-woodcutter` | Machado de Lenhador | weapon | weapon | 150 | Nível 1 | +10% Eficiência em corte |
| `pickaxe-miner` | Picareta de Mineiro | weapon | weapon | 180 | Nível 1 | +10% Eficiência em mineração |
| `bow-hunter` | Arco do Caçador | weapon | weapon | 250 | Nível 5, Dex 12 | Alcance: 3 hexágonos |

#### Armaduras

| ID | Nome | Tipo | Slot | Valor | Requisitos | Efeitos |
|----|------|------|------|-------|------------|---------|
| `armor-leather` | Armadura de Couro | armor | armor | 300 | Nível 3 | Defesa: 10 |
| `helmet-leather` | Elmo de Couro | armor | armor | 120 | Nível 3 | Defesa: 5 |
| `boots-traveler` | Botas do Viajante | armor | accessory1 | 180 | Nível 2 | +10% Velocidade |

### Kits de Construção

| ID | Nome | Tipo | Valor | Efeitos |
|----|------|------|-------|---------|
| `kit-smelter-t1` | Kit: Smelter T1 | consumable | 120 | buildTemplateId: 'smelter-t1'; buildTimeMs: 20000 |
| `kit-forge-t1` | Kit: Forge T1 | consumable | 140 | buildTemplateId: 'forge-t1'; buildTimeMs: 25000 |
| `kit-camp-t1` | Kit: Camp T1 | consumable | 80 | buildTemplateId: 'camp-t1'; buildTimeMs: 15000 |
| `kit-road-foundation` | Kit: Fundação de Estrada | consumable | 40 | buildTemplateId: 'road-foundation'; buildTimeMs: 5000 |
| `kit-road-segment` | Kit: Segmento de Estrada | consumable | 25 | buildTemplateId: 'road-segment'; buildTimeMs: 8000 |
| `road-creator-instant` | Criador Instantâneo de Estradas | consumable | 0 | buildTemplateId: 'road-segment'; buildTimeMs: 0; adminOnly: true |

> Observação: Kits de estrada seguem validações e regras descritas em `GameProvider.handleUseItem` e em `building-system.md`.

### Ingredientes de Alquimia

| ID | Nome | Tipo | Valor | Uso |
|----|------|------|-------|-----|
| `water` | Água | resource | 2 | Base para poções |
| `purified-water` | Água Purificada | resource | 10 | Base para poções avançadas |
| `alchemical-salt` | Sal Alquímico | resource | 45 | Catalisador |
| `crystal-dust` | Pó de Cristal | resource | 60 | Amplificador mágico |
| `magic-ether` | Éter Mágico | resource | 120 | Componente raro |

## Sistema de Inventário

### Estrutura do Inventário

```typescript
interface InventoryItem {
  id: string;
  quantity: number;
}
```

### Capacidade do Inventário

- **Slots base**: 20 slots
- **Stack máximo**: 999 por slot (para recursos)
- **Equipamentos**: 1 por slot (não stackable)

### Gerenciamento do Inventário

#### Funções Principais

```typescript
// Adicionar item ao inventário
function addToInventory(itemId: string, quantity: number): void;

// Remover item do inventário  
function removeFromInventory(itemId: string, quantity: number): boolean;

// Verificar quantidade
function getItemQuantity(itemId: string): number;

// Mover item entre slots
function moveInventoryItem(sourceIndex: number, targetIndex: number): void;

// Dividir stack
function splitInventoryItem(sourceIndex: number, amount: number): void;
```

#### Organização

```typescript
// Estratégias de ordenação
type SortStrategy = 'name' | 'type' | 'value';

function sortInventory(strategy: SortStrategy): void;
```

## Sistema de Equipamentos

### Slots de Equipamento

```typescript
interface EquipmentSlots {
  mainHand?: Item | null;
  offHand?: Item | null;
  head?: Item | null;
  body?: Item | null;
  legs?: Item | null;
  feet?: Item | null;
  ring1?: Item | null;
  ring2?: Item | null;
}
```

### Equipar e Desequipar

```typescript
// Equipar item
function equipItem(inventoryItem: InventoryItem): void;

// Desequipar item
function unequipItem(slot: EquipmentSlot): void;

// Mover para equipamento
function moveItemToEquipment(sourceIndex: number, slot: EquipmentSlot): void;
```

### Requisitos de Equipamento

- **Nível**: Nível mínimo necessário
- **Atributos**: Atributos mínimos necessários
- **Habilidades**: Habilidades específicas (futuro)

## Sistema de Venda

### Configuração Centralizada

```typescript
export const SELLING_CONFIG = {
  BASE_SELL_RATE: 0.75,       // 75% do valor base
  MARKET_TAX_RATE: 0.01,      // 1% de imposto de mercado
  MAX_FACTION_TAX: 0.10,      // teto de 10% para imposto de facção
};
```

### Ordem de Cálculo e Arredondamento
- Valor bruto: `gross = floor(item.value * quantity * BASE_SELL_RATE)`
- Imposto de mercado: `marketTax = floor(gross * MARKET_TAX_RATE)`
- Taxa efetiva de facção: `effectiveRate = clamp(0, taxRate, MAX_FACTION_TAX)`
- Imposto de facção: `factionTax = floor((gross - marketTax) * effectiveRate)`
- Valor líquido: `net = gross - marketTax - factionTax`

### Função de Breakdown (Fonte: `src/lib/economy.ts`)

```typescript
export type SellBreakdown = {
  gross: number;
  marketTax: number;
  factionTax: number;
  net: number;
};

export function calculateSellBreakdown(item: Item, quantity: number, factionTaxRate: number): SellBreakdown {
  const baseValue = Math.max(0, item.value ?? 0) * Math.max(1, quantity);
  const gross = Math.floor(baseValue * SELLING_CONFIG.BASE_SELL_RATE);
  const marketTax = Math.floor(gross * SELLING_CONFIG.MARKET_TAX_RATE);
  const effectiveRate = Math.max(0, Math.min(SELLING_CONFIG.MAX_FACTION_TAX, factionTaxRate || 0));
  const factionTax = Math.floor((gross - marketTax) * effectiveRate);
  const net = gross - marketTax - factionTax;
  return { gross, marketTax, factionTax, net };
}
```

### Integração com Facções
- Se a região tiver uma fortaleza governada por facção diferente do jogador, o `factionTax` é depositado no `treasury` da facção governante.
- O `marketTax` é um sumidouro (removido da economia).
- O `BASE_MARKET_TAX_RATE` é centralizado em `SELLING_CONFIG` e utilizado nos cálculos de venda.

### Exemplo de Uso

```typescript
// Vender item (interface)
function sellItem(itemToSell: InventoryItem, regionId: string): void;

// Valor líquido direto
function calculateSellValue(item: Item, quantity: number, taxRate: number): number {
  return calculateSellBreakdown(item, quantity, taxRate).net;
}
```

## Itens Administrativos

### Itens Admin-Only

| ID | Nome | Tipo | Descrição |
|----|------|------|-----------|
| `boots-of-haste` | Botas da Celeridade | armor | Multiplicador de velocidade x6 (effects.speedMultiplier: 6) |
| `road-creator-instant` | Criador Instantâneo de Estradas | consumable | Constrói segmentos de estrada instantaneamente (buildTemplateId: 'road-segment') |
| `scroll-iron-ingot` | Pergaminho: Receita de Lingote de Ferro | consumable | Ensina a receita `iron-ingot` (effects.learnRecipeId) |

### Concessão de Itens Admin

```typescript
// Conceder item admin
function grantAdminItem(itemId: string): void;

// Conceder quantidade específica
function grantItemQuantity(itemId: string, quantity: number): void;
```

## Sistema de Efeitos

### Efeitos de Itens

#### Efeitos de Cura
```typescript
effects: {
  heal: number; // Quantidade de vida curada
}
```

#### Efeitos de Construção
```typescript
effects: {
  buildTemplateId: string; // ID do template de construção
  buildTimeMs: number; // Tempo de construção em ms
}
```

#### Efeitos de Aprendizado
```typescript
effects: {
  learnRecipeId: string; // ID da receita a aprender
}
```

#### Bônus de Atributos
```typescript
effects: {
  statBonus: {
    strength?: number;
    dexterity?: number;
    // ... outros atributos
  };
}
```

## Dados de Configuração

### Valores Base

```typescript
// Configurações de inventário
const INVENTORY_CONFIG = {
  BASE_SLOTS: 20,
  MAX_STACK: 999,
  SORT_STRATEGIES: ['name', 'type', 'value'] as const
};

// Configurações de venda
const SELLING_CONFIG = {
  BASE_SELL_RATE: 0.75, // 75% do valor base
  MARKET_TAX_RATE: 0.01, // 1% de imposto de mercado
  MAX_FACTION_TAX: 0.10 // 10% máximo de imposto de facção
};
```

### Fórmulas de Cálculo

```typescript
// Valor de venda (usa breakdown centralizado)
function calculateSellValue(item: Item, quantity: number, taxRate: number): number {
  return calculateSellBreakdown(item, quantity, taxRate).net;
}

// Peso do item (futuro para sistema de carga)
function calculateItemWeight(item: Item): number {
  switch (item.type) {
    case 'resource': return 0.1;
    case 'weapon': return 2.0;
    case 'armor': return 3.0;
    case 'consumable': return 0.2;
    default: return 0.5;
  }
}
```

## Interface do Usuário

### Componentes de Inventário

- **EquipmentInventoryPanel**: Visualização de equipamentos e inventário
- **ItemIcon**: Ícone do item com tooltip
- **CraftingPanel**: Interface de crafting com categorias
- **AlchemyLabPanel**: Interface específica para alquimia

### Interações

- **Drag & Drop**: Arrastar itens entre slots
- **Click Duplo**: Usar/equipar item
- **Click Direito**: Menu contextual
- **Tooltips**: Informações detalhadas do item

Esta documentação fornece uma referência completa para o sistema de itens, permitindo fácil expansão e balanceamento futuro.