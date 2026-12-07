
# Sistema de Facções

## Visão Geral

O sistema de facções gerencia as relações entre o jogador e os diferentes grupos do mundo do jogo. Cada facção tem suas próprias missões, recompensas, e níveis de reputação que afetam as interações do jogador.

## Estrutura de Dados

### Tipos Principais

```typescript
// Facção
interface Faction {
  id: string;
  name: string;
  description: string;
  type: FactionType;
  alignment: Alignment;
  headquarters: string;
  leader: string;
  reputationLevels: ReputationLevel[];
  quests: FactionQuest[];
  rewards: FactionReward[];
  relations: FactionRelation[];
}

// Nível de Reputação
interface ReputationLevel {
  level: number;
  name: string;
  threshold: number;
  benefits: string[];
  unlockedQuests: string[];
  unlockedRewards: string[];
}

// Missão de Facção
interface FactionQuest {
  id: string;
  name: string;
  description: string;
  type: QuestType;
  requirements: QuestRequirement[];
  rewards: QuestReward[];
  reputationGain: number;
  repeatable: boolean;
  cooldown?: number; // em horas
}
```

## Tipos de Facções

### Alinhamentos

```typescript
type Alignment = 
  | 'lawful-good'     // Ordem e bondade
  | 'neutral-good'    // Bondade sem regras rígidas
  | 'chaotic-good'    // Bondade através da liberdade
  | 'lawful-neutral'  // Ordem acima de tudo
  | 'true-neutral'    // Equilíbrio absoluto
  | 'chaotic-neutral' // Liberdade acima de tudo
  | 'lawful-evil'     // Ordem através da tirania
  | 'neutral-evil'    // Malícia sem lealdade
  | 'chaotic-evil';   // Malícia e destruição
```

### Categorias de Facções

```typescript
type FactionType = 
  | 'military'        // Forças armadas, guardas
  | 'merchant'        // Comerciantes, guildas mercantis
  | 'scholarly'       // Acadêmicos, bibliotecários
  | 'religious'       // Sacerdotes, cultos
  | 'criminal'        // Assassinos, ladrões
  | 'artisan'         // Artesãos, crafters
  | 'adventurer'      // Aventureiros, exploradores
  | 'nature'          // Druidas, protetores da natureza
  | 'mystical';       // Magos, alquimistas
```

## Catálogo de Facções

### Facções Principais

#### Guarda Real (Military - Lawful Good)
- **ID**: `royal-guard`
- **Alinhamento**: Lawful Good
- **Sede**: Castelo Real
- **Líder**: Capitão Valerius
- **Descrição**: Protetores do reino e defensores da justiça

#### Guilda dos Mercadores (Merchant - Neutral Good)
- **ID**: `merchants-guild`
- **Alinhamento**: Neutral Good
- **Sede**: Praça do Mercado
- **Líder**: Mestre Comerciante Elara
- **Descrição**: Controlam o comércio e a economia do reino

#### Academia Arcana (Scholarly - Lawful Neutral)
- **ID**: `arcane-academy`
- **Alinhamento**: Lawful Neutral
- **Sede**: Torre do Conhecimento
- **Líder**: Arquimago Theron
- **Descrição**: Guardiões do conhecimento mágico e científico

#### Círculo dos Druidas (Nature - Neutral Good)
- **ID**: `druids-circle`
- **Alinhamento**: Neutral Good
- **Sede**: Bosque Sagrado
- **Líder**: Druida Anciã Lyra
- **Descrição**: Protetores da natureza e do equilíbrio natural

#### Irmandade das Sombras (Criminal - Chaotic Neutral)
- **ID**: `shadow-brotherhood`
- **Alinhamento**: Chaotic Neutral
- **Sede**: Esconderijo Subterrâneo
- **Líder**: Mestre das Sombras Kael
- **Descrição**: Especialistas em operações furtivas e informações

#### Liga dos Artesãos (Artisan - Lawful Good)
- **ID**: `artisans-league`
- **Alinhamento**: Lawful Good
- **Sede**: Distrito dos Artesãos
- **Líder**: Mestre Artesão Borin
- **Descrição**: Mestres do crafting e da manufatura

#### Ordem dos Aventureiros (Adventurer - Neutral Good)
- **ID**: `adventurers-order`
- **Alinhamento**: Neutral Good
- **Sede**: Salão dos Aventureiros
- **Líder**: Veterano Roric
- **Descrição**: Exploradores e resolvedores de problemas

#### Culto do Vazio (Mystical - Chaotic Evil)
- **ID**: `void-cult`
- **Alinhamento**: Chaotic Evil
- **Sede**: Templo Abandonado
- **Líder**: Alto Sacerdote Malakor
- **Descrição**: Buscam poder através da destruição e caos

## Sistema de Reputação

### Níveis de Reputação

#### Estrutura Padrão

| Nível | Nome | Limiar | Status |
|-------|------|--------|--------|
| -100 | Inimigo Mortal | -1000 | Hostil |
| -50 | Inimigo | -500 | Hostil |
| -25 | Desconfiado | -250 | Cauteloso |
| 0 | Neutro | 0 | Indiferente |
| 25 | Conhecido | 250 | Amigável |
| 50 | Aliado | 500 | Confiável |
| 75 | Amigo | 750 | Leal |
| 100 | Membro Honorário | 1000 | Respeitado |

### Exemplo: Guarda Real

| Nível | Nome | Pontos | Benefícios |
|-------|------|--------|-----------|
| -100 | Criminoso Procurado | -1000 | Ataque na vista |
| -50 | Fora da Lei | -500 | Multas aumentadas |
| 0 | Cidadão | 0 | Acesso básico à cidade |
| 25 | Amigo da Guarda | 250 | -10% multas |
| 50 | Aliado da Coroa | 500 | Acesso a áreas restritas |
| 75 | Protetor do Reino | 750 | Guardas como companheiros |
| 100 | Herói Real | 1000 | Título nobre, recompensas especiais |

## Missões de Facção

### Tipos de Missões

```typescript
type QuestType = 
  | 'gathering'       // Coleta de recursos
  | 'combat'          // Derrotar inimigos
  | 'delivery'        // Entrega de itens
  | 'escort'          // Proteger NPC
  | 'investigation'   // Resolver mistérios
  | 'crafting'        // Fabricar itens
  | 'diplomacy'       // Resolver conflitos
  | 'exploration';    // Explorar áreas
```

### Exemplos de Missões

#### Guarda Real
- **"Patrulha da Cidade"** (Combat): Derrotar 10 bandidos nos arredores
- **"Entrega Urgente"** (Delivery): Levar documentos para o forte fronteiriço
- **"Investigação Criminal"** (Investigation): Descobrir fonte de contrabando

#### Guilda dos Mercadores
- **"Suprimentos Comerciais"** (Gathering): Coletar 50 unidades de recursos raros
- **"Rota Comercial Segura"** (Escort): Proteger caravana mercante
- **"Negociação Diplomática"** (Diplomacy): Resolver disputa comercial

#### Academia Arcana
- **"Pesquisa Arcan

## Fortalezas e Impostos

- `Stronghold`: cada região (`regionId = "q_r"`) pode ter uma fortaleza governante.
- `taxRate` (fração): percentual aplicado sobre vendas realizadas na região, com teto de `10%`.
  - Valor padrão ao reivindicar fortaleza: `0.05` (5%).
  - Cálculo efetivo na venda: imposto de facção incide sobre o valor após imposto de mercado e é limitado por `MAX_FACTION_TAX = 0.10`.
- Integração com venda:
  - Se a fortaleza é de facção diferente do jogador, o `factionTax` é depositado em `faction.treasury` da facção governante.
  - `marketTax = 1%` (sumidouro) é destruído.
  - Fonte: `SELLING_CONFIG` e `calculateSellBreakdown` (`src/lib/economy.ts`), uso em `handleSellItem` (`GameProvider`).

### Operações de Fortaleza
- `handleClaimStronghold(regionId)`: custo fixo de `1000g`; define `factionId` do dono e `taxRate = 0.05`.
- `handleChallengeStronghold(regionId)`: custo fixo de `5000g`; cria batalha com temporizador e placar.
- `handleContributeToBattle(regionId, points)`: incrementa pontuação na batalha ativa.
- Resolução da batalha: vencedor passa a ser o proprietário da fortaleza; atualiza `stronghold.factionId`.

## Manutenção de Facções

- Custos periódicos por território controlado:
  - `MAINTENANCE_COST_PER_TERRITORY = 250` coins.
  - `MAINTENANCE_INTERVAL = 5 * 60 * 1000` (5 minutos, ambiente de teste/dev).
- Fluxo:
  - A cada intervalo, calcula `totalCost = territories.length * MAINTENANCE_COST_PER_TERRITORY`.
  - Se `faction.treasury >= totalCost`: debita, registra log e atualiza `lastMaintenanceCheck`.
  - Caso contrário: facção perde todos os territórios (fortalezas têm `factionId = null`), com log e notificação.
- Observações:
  - Intervalos e valores são parametrizados para teste; ajustar para produção conforme balanceamento.

## Referências de Código

- `src/components/game/GameProvider.tsx`: manutenção, claim/challenge, venda com impostos de facção.
- `src/lib/economy.ts`: `SELLING_CONFIG` e `calculateSellBreakdown`.
- `src/components/game/TileActions.tsx`: UI de ações de fortaleza e finalização de estrada.