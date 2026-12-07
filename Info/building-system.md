# Sistema de Construção

## Visão Geral

O sistema de construção permite aos jogadores criar estruturas, edifícios e melhorias no mundo do jogo. O sistema é baseado em templates de construção que definem requisitos, tempo de construção e funcionalidades.

## Estrutura de Dados

### Tipos Principais

```typescript
// Template de construção
interface BuildingTemplate {
  id: string;
  name: string;
  description: string;
  category: BuildingCategory;
  tier: BuildingTier;
  requirements: BuildingRequirement[];
  constructionTime: number; // em milissegundos
  cost: BuildingCost[];
  functionality: BuildingFunctionality[];
  spriteId: string;
  size: BuildingSize;
  placementRules: PlacementRule[];
}

// Requisitos de construção
interface BuildingRequirement {
  type: 'level' | 'skill' | 'building' | 'resource';
  value: number | string;
  itemId?: string;
  skillId?: string;
}

// Custo de construção
interface BuildingCost {
  itemId: string;
  quantity: number;
}

// Funcionalidade do edifício
interface BuildingFunctionality {
  type: 'storage' | 'production' | 'crafting' | 'defense' | 'housing' | 'special';
  effect: (building: BuildingInstance) => void;
  description: string;
}
```

## Categorias de Construção

### Categorias Disponíveis

```typescript
type BuildingCategory = 
  | 'residential'     // Moradias, casas
  | 'commercial'      | // Lojas, mercados
  | 'industrial'      // Fábricas, oficinas
  | 'agricultural'    // Fazendas, plantações
  | 'military'        // Fortificações, quartéis
  | 'cultural'        // Templos, bibliotecas
  | 'infrastructure'  // Estradas, pontes
  | 'decorative';     // Decorações, jardins
```

## Tiers de Construção

### Níveis de Desenvolvimento

| Tier | Nome | Descrição | Requisitos |
|------|------|-----------|------------|
| **1** | Básico | Estruturas simples | Nível 1, recursos básicos |
| **2** | Intermediário | Melhorias funcionais | Nível 10, recursos intermediários |
| **3** | Avançado | Estruturas especializadas | Nível 25, recursos avançados |
| **4** | Épico | Construções poderosas | Nível 50, recursos raros |
| **5** | Lendário | Maravilhas arquitetônicas | Nível 75, recursos lendários |

## Catálogo de Construções

### Templates Implementados (MVP)

| ID | Nome | Biomas Permitidos | Custo | Provides |
|----|------|--------------------|-------|----------|
| `smelter-t1` | Fundição T1 | montanha, planícies, floresta | madeira(5), pedra(5) | estação: 'smelter', tier 1 |
| `forge-t1` | Forja T1 | montanha, planícies | madeira(6), pedra(8) | estação: 'forge', tier 1 |
| `camp-t1` | Acampamento T1 | floresta, planícies, montanha, deserto, tundra | madeira(8) | estação: 'kitchen', tier 1 |
| `road-foundation` | Fundação de Estrada | floresta, planícies, montanha, deserto, tundra | madeira(2), pedra(1) | estação: 'road', tier 0 |
| `road-segment` | Estrada | floresta, planícies, montanha, deserto, tundra | — | estação: 'road', tier 1 |

### Residencial

#### Casa Básica (Tier 1)
- **ID**: `basic-house`
- **Categoria**: residential
- **Custo**: madeira(50), pedra(30)
- **Tempo**: 2 minutos
- **Funcionalidade**: Abriga 2 NPCs, +5 felicidade

#### Mansão (Tier 3)
- **ID**: `mansion`
- **Categoria**: residential
- **Custo**: madeira(200), pedra(150), vidro(50)
- **Tempo**: 10 minutos
- **Funcionalidade**: Abriga 8 NPCs, +20 felicidade, +10% renda

### Comercial

#### Loja de Comércio (Tier 2)
- **ID**: `trade-shop`
- **Categoria**: commercial
- **Custo**: madeira(100), pedra(80), ferro(20)
- **Tempo**: 5 minutos
- **Funcionalidade**: +15% preços de venda, acesso a itens raros

#### Mercado Central (Tier 4)
- **ID**: `central-market`
- **Categoria**: commercial
- **Custo**: pedra(300), mármore(100), ouro(50)
- **Tempo**: 20 minutos
- **Funcionalidade**: +30% preços de venda, acesso global

### Industrial

#### Fornalha (Tier 1)
- **ID**: `furnace`
- **Categoria**: industrial
- **Custo**: pedra(40), ferro(20)
- **Tempo**: 3 minutos
- **Funcionalidade**: Fundição de minérios, produção de barras

#### Fábrica Avançada (Tier 4)
- **ID**: `advanced-factory`
- **Categoria**: industrial
- **Custo**: aço(200), mecanismos(100), cristal(50)
- **Tempo**: 25 minutos
- **Funcionalidade**: Produção em massa, automação

### Agrícola

#### Fazenda Básica (Tier 1)
- **ID**: `basic-farm`
- **Categoria**: agricultural
- **Custo**: madeira(30), sementes(10)
- **Tempo**: 2 minutos
- **Funcionalidade**: Produção de alimentos básicos

#### Estufa (Tier 3)
- **ID**: `greenhouse`
- **Categoria**: agricultural
- **Custo**: vidro(80), ferro(40), sementes-raras(20)
- **Tempo**: 8 minutos
- **Funcionalidade**: Produção durante todo o ano, cultivos especiais

### Militar

#### Torre de Guarda (Tier 2)
- **ID**: `watchtower`
- **Categoria**: military
- **Custo**: pedra(60), madeira(40)
- **Tempo**: 4 minutos
- **Funcionalidade**: Visão estendida, defesa contra invasões

#### Fortaleza (Tier 5)
- **ID**: `fortress`
- **Categoria**: military
- **Custo**: pedra(500), aço(200), mecanismos-defesa(100)
- **Tempo**: 40 minutos
- **Funcionalidade**: Defesa máxima, quartel para tropas

### Cultural

#### Biblioteca (Tier 3)
- **ID**: `library`
- **Categoria**: cultural
- **Custo**: madeira(120), papel(80), livros(50)
- **Tempo**: 12 minutos
- **Funcionalidade**: +20% experiência, pesquisa de tecnologias

#### Templo (Tier 4)
- **ID**: `temple`
- **Categoria**: cultural
- **Custo**: mármore(150), ouro(80), incenso(30)
- **Tempo**: 18 minutos
- **Funcionalidade**: Bênçãos divinas, cura acelerada

### Infraestrutura (MVP)

#### Fundação de Estrada
- **ID**: `road-foundation`
- **Categoria**: infrastructure
- **Custo**: madeira(2), pedra(1) + `24000` ouro por linha
- **Tempo**: conforme `effects.buildTimeMs` do kit; ajustado por velocidade
- **Funcionalidade**: prepara leito; linhas completas `vertical`, `diagUp`, `diagDown`

#### Estrada (Segmento)
- **ID**: `road-segment`
- **Categoria**: infrastructure
- **Custo**: — (consome kit de segmento)
- **Tempo**: conforme `effects.buildTimeMs` do kit; ajustado por velocidade
- **Funcionalidade**: bônus de movimento; converte fundações existentes; orientações `segN`, `segNE`, `segSE`, `segS`, `segSW`, `segNW`

#### Lógica de Estradas
- **Orientações e traçado**: fundação traça linha completa; segmento traça meia linha a partir da borda até o centro.
- **Validações**: bloqueios por fortaleza e por construções não-estrada; para segmento é tudo ou nada (não consome kit se houver bloqueio).
- **Consumo e custos**: debita ouro ao iniciar fundação; consumo do kit ao iniciar obra; finalização manual por tile via `finalizeRoadAtTile(regionId, tile)` custa `5000` ouro e `30s` base.
- **Limpeza e persistência**: remove visualmente recursos/NPC/inimigos ao construir; fundação tem TTL `ROAD_FOUNDATION_TTL_MS` (15 dias) e é podada; estados persistem em `localStorage`.

### Decorativo

#### Jardim (Tier 1)
- **ID**: `garden`
- **Categoria**: decorative
- **Custo**: flores(10), terra(20)
- **Tempo**: 1 minuto
- **Funcionalidade**: +5 felicidade, beleza estética

#### Fonte (Tier 3)
- **ID**: `fountain`
- **Categoria**: decorative
- **Custo**: mármore(60), água-cristalina(20)
- **Tempo**: 6 minutos
- **Funcionalidade**: +15 felicidade, atração turística

## Sistema de Produção

### Edifícios Produtivos

#### Produção por Tempo

```typescript
interface ProductionBuilding extends BuildingTemplate {
  productionRate: number; // Itens por minuto
  inputResources: ResourceInput[];
  outputResources: ResourceOutput[];
  storageCapacity: number;
  workersRequired: number;
}
```

#### Exemplos de Produção

| Edifício | Entrada | Saída | Taxa | Capacidade |
|----------|---------|-------|------|------------|
| **Fornalha** | Minério de Ferro(2) | Barra de Ferro(1) | 10/min | 100 |
| **Serraria** | Tronco(1) | Madeira(4) | 15/min | 150 |
| **Fazenda** | Sementes(1) | Trigo(3) | 20/min | 200 |
| **Mina** | - | Minério(1) | 5/min | 50 |

### Cadeias de Produção

#### Metalurgia
1. **Mina** → Minério de Ferro
2. **Fornalha** → Barra de Ferro
3. **Forja** → Equipamentos

#### Agricultura
1. **Fazenda** → Trigo
2. **Moinho** → Farinha
3. **Padaria** → Pão

#### Têxtil
1. **Fazenda de Algodão** → Algodão
2. **Tear** → Tecido
3. **Alfaiataria** → Roupas

## Sistema de Armazenamento

### Tipos de Armazenamento

| Edifício | Capacidade | Recursos Especiais | Bônus |
|----------|------------|-------------------|-------|
| **Baú** | 100 slots | Nenhum | - |
| **Armazém** | 500 slots | Recursos básicos | +10% eficiência |
| **Silo** | 300 slots | Recursos agrícolas | +25% preservação |
| **Cofre** | 200 slots | Itens valiosos | Segurança extra |

### Gestão de Inventário

```typescript
interface StorageBuilding extends BuildingTemplate {
  storageSlots: number;
  acceptedCategories: ItemCategory[];
  securityLevel: number;
  accessPermissions: PermissionLevel;
}
```

## Sistema de Defesa

### Estruturas Defensivas

#### Defesa Passiva
- **Muralhas**: Bloqueiam movimento inimigo
- **Portões**: Controlam acesso
- **Armadilhas**: Dano automático

#### Defesa Ativa
- **Torres**: Ataque à distância
- **Canhões**: Dano em área
- **Magias**: Efeitos especiais

### Estatísticas de Defesa

```typescript
interface DefenseStats {
  health: number;
  defense: number;
  attackRange: number;
  attackDamage: number;
  attackSpeed: number;
  specialEffects: DefenseEffect[];
}
```

## Sistema de NPCs e Habitação

### Requisitos de Habitação

| Tipo de NPC | Espaço Necessário | Requisitos Especiais |
|-------------|------------------|---------------------|
| **Trabalhador** | 1 espaço | Acesso ao trabalho |
| **Comerciante** | 2 espaços | Loja próxima |
| **Soldado** | 1 espaço | Quartel disponível |
| **Nobre** | 4 espaços | Luxo, segurança |

### Felicidade e Produtividade

```typescript
interface HappinessSystem {
  baseHappiness: number;
  housingQuality: number; // 1-5 estrelas
  amenities: number; // Serviços disponíveis
  safety: number; // Nível de segurança
  employment: number; // Oportunidades de trabalho
  
  calculateProductivity(): number {
    return baseHappiness * (housingQuality * 0.2) * (safety * 0.1);
  }
}
```

## Sistema de Upgrade

### Melhorias de Edifícios

#### Níveis de Upgrade

| Nível | Custo Multiplicador | Benefícios | Tempo |
|-------|---------------------|------------|-------|
| **1** | 1.0x | +10% eficiência | 1.0x |
| **2** | 1.5x | +25% eficiência | 1.2x |
| **3** | 2.0x | +50% eficiência | 1.5x |
| **4** | 3.0x | +100% eficiência | 2.0x |

### Requisitos de Upgrade

- **Nível do jogador**
- **Habilidades específicas**
- **Recursos avançados**
- **Edifícios predecessores**

## Sistema de Zoneamento

### Tipos de Zonas

```typescript
type ZoneType = 
  | 'residential'    // Moradias
  | 'commercial'     // Comércio
  | 'industrial'     // Indústria
  | 'agricultural'   // Agricultura
  | 'military'       // Militar
  | 'cultural'       // Cultural
  | 'mixed';         // Misto
```

### Regras de Zoneamento

- **Compatibilidade**: Quais zonas podem coexistir
- **Densidade**: Número máximo de edifícios por área
- **Serviços**: Requisitos de infraestrutura
- **Impacto Ambiental**: Efeitos no ambiente

## Interface do Usuário

### Modo de Construção

```typescript
interface BuildModeState {
  active: boolean;
  selectedTemplate: BuildingTemplate | null;
  placementGrid: PlacementGrid;
  validPlacement: boolean;
  rotation: number;
  previewMode: boolean;
}
```

### Componentes de Interface

- **BuildingCatalog**: Catálogo de templates disponíveis
- **PlacementGrid**: Grade de posicionamento
- **ConstructionQueue**: Fila de construções
- **BuildingInfo**: Informações detalhadas do edifício
- **UpgradePanel**: Interface de melhorias

## Configurações de Balanceamento

### Valores Base

```typescript
const BUILDING_CONFIG = {
  BASE_CONSTRUCTION_TIME: 60000, // 1 minuto base
  UPGRADE_TIME_MULTIPLIER: 1.2, // +20% por nível
  STORAGE_BASE_CAPACITY: 100,
  PRODUCTION_BASE_RATE: 10, // itens por minuto
  HAPPINESS_BASE_LEVEL: 50,
  DEFENSE_BASE_HEALTH: 1000
};
```

### Fórmulas de Cálculo

```typescript
// Tempo de construção
function calculateConstructionTime(baseTime: number, skillLevel: number, helpers: number): number {
  const skillReduction = baseTime * (skillLevel * 0.01); // 1% por nível
  const helperReduction = baseTime * (helpers * 0.05); // 5% por ajudante
  return Math.max(baseTime - skillReduction - helperReduction, baseTime * 0.1); // Mínimo 10%
}

// Eficiência de produção
function calculateProductionEfficiency(buildingLevel: number, workerSkill: number, happiness: number): number {
  const levelBonus = 1 + (buildingLevel * 0.1); // +10% por nível
  const skillBonus = 1 + (workerSkill * 0.02); // +2% por ponto de habilidade
  const happinessBonus = 1 + (happiness * 0.01); // +1% por ponto de felicidade
  
  return levelBonus * skillBonus * happinessBonus;
}

// Custo de upgrade
function calculateUpgradeCost(baseCost: BuildingCost[], upgradeLevel: number): BuildingCost[] {
  return baseCost.map(cost => ({
    ...cost,
    quantity: Math.floor(cost.quantity * Math.pow(1.5, upgradeLevel - 1))
  }));
}
```

## Integração com Outros Sistemas

### Economia
- Custo de construção e manutenção
- Renda de edifícios comerciais
- Impostos e taxas

### Facções
- Estilos arquitetônicos únicos
- Bônus para facções específicas
- Missões de construção

### Progressão
- Desbloqueio de novas construções
- Requisitos de nível e habilidade
- Árvores de tecnologia

Esta documentação fornece uma base completa para expansão e balanceamento do sistema de construção.

## Implementação Atual (Estradas)

- Escopo mínimo: `road-foundation` e `road-segment` em `placedRegionBuildings` por `regionId`.
- Orientações:
  - Fundação (linha completa): `vertical`, `diagUp`, `diagDown`.
  - Segmentos (meia linha): `segN`, `segNE`, `segSE`, `segS`, `segSW`, `segNW`.
- Fundação de Estrada:
  - Custo por linha: `ROAD_KIT_GOLD_COST = 24000` coins (endgame; ~1500g/tile para 16 tiles).
  - Tempo base de obra: `60s` (ou `1s` em testes), ajustado por `getSpeedMultiplier(player)`.
  - Ocupa todos os tiles da linha, pulando fortaleza; remove visualmente recursos, inimigos e NPCs naturais.
  - TTL: expira se não finalizada em `15 dias` (`ROAD_FOUNDATION_TTL_MS = 15 * 24 * 60 * 60 * 1000`), sendo removida automaticamente do estado.
- Segmento de Estrada:
  - Construção em linha: valida bloqueios (fortaleza ou outras construções) em modo "tudo ou nada"; não consome kit se bloqueado.
  - Converte fundações existentes em segmentos; caso contrário, cria segmentos novos com a orientação atual.
  - Movimento: apenas `road-segment` concede bônus (`getRoadMultiplier` retorna `1.4`).
- Finalização de Estrada (tile único):
  - Função `finalizeRoadAtTile(regionId, tile)` cria um `BuildingInstance` (`road-segment`) sobre a fundação.
  - Custo por tile: `FINALIZE_GOLD_COST = 5000` coins.
  - Tempo base: `30s` (ou `1s` em testes), ajustado por `getSpeedMultiplier(player)`.
  - Regras: não pode ser fortaleza nem haver inimigo; bioma deve ser permitido pelo template.
- Persistência e limpeza:
  - Estados persistidos em `localStorage`: `placedRegionBuildings`, `capturedRegionNpcTiles`, `entityPositions` etc.
  - Fundações expiradas são podadas ao salvar/atualizar estado, com base em `ROAD_FOUNDATION_TTL_MS`.
- Ferramentas de teste/dev:
  - Concede `9x` kits de fundação (`kit-road-foundation`) uma vez, usando chave `dev:grantedRoadKits9`.
- UI e renderização:
  - `RegionGrid` renderiza linhas completas para fundação e segmentos conforme a orientação; sobrepõe `tileInfo.building`.
  - `RegionView` normaliza o tipo visual do tile e oculta recursos/NPC/inimigo quando existe `road-*`.

### Referências de Código
- `src/components/game/GameProvider.tsx`: custos/tempos, validações, TTL e finalização.
- `src/components/game/RegionGrid.tsx`: renderização por orientação.
- `src/components/game/movement.ts`: `getRoadMultiplier`.