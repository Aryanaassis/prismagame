# Sistema de Combate

## Visão Geral

O sistema de combate é baseado em turnos e utiliza atributos do jogador, equipamentos e habilidades para determinar o resultado das batalhas. O sistema é modular e suporta diferentes tipos de inimigos, efeitos de status e mecânicas de batalha.

## Estrutura de Dados

### Tipos Principais

```typescript
// Entidade de combate
interface CombatEntity {
  id: string;
  name: string;
  type: 'player' | 'enemy' | 'companion';
  stats: CombatStats;
  equipment: EquipmentSlots;
  skills: Skill[];
  statusEffects: StatusEffect[];
  currentHealth: number;
  currentMana: number;
}

// Estatísticas de combate
interface CombatStats {
  health: number;
  mana: number;
  strength: number;
  dexterity: number;
  intelligence: number;
  constitution: number;
  speed: number;
  luck: number;
}

// Efeito de status
interface StatusEffect {
  id: string;
  name: string;
  type: 'buff' | 'debuff' | 'damage-over-time';
  duration: number; // em turnos
  effect: (target: CombatEntity) => void;
  description: string;
}
```

## Atributos de Combate

### Atributos Principais

| Atributo | Descrição | Efeitos |
|----------|-----------|---------|
| **Força** | Poder físico | Dano de armas corpo a corpo, capacidade de carga |
| **Destreza** | Agilidade e precisão | Dano à distância, chance de acerto crítico, esquiva |
| **Inteligência** | Poder mágico | Dano mágico, mana máxima, resistência mágica |
| **Constituição** | Resistência física | Vida máxima, resistência a dano físico, regeneração |
| **Velocidade** | Rapidez de ação | Ordem de iniciativa, número de ações por turno |
| **Sorte** | Fortuna em batalha | Chance de crítico, chance de esquiva, drops melhores |

### Fórmulas de Cálculo

```typescript
// Vida máxima
function calculateMaxHealth(baseHealth: number, constitution: number): number {
  return baseHealth + (constitution * 10);
}

// Mana máxima
function calculateMaxMana(baseMana: number, intelligence: number): number {
  return baseMana + (intelligence * 8);
}

// Dano físico
function calculatePhysicalDamage(strength: number, weaponDamage: number): number {
  return Math.floor(weaponDamage * (1 + strength / 50));
}

// Dano mágico
function calculateMagicalDamage(intelligence: number, spellPower: number): number {
  return Math.floor(spellPower * (1 + intelligence / 40));
}

// Chance de crítico
function calculateCriticalChance(dexterity: number, luck: number): number {
  return Math.min(5 + (dexterity * 0.5) + (luck * 0.3), 50); // Máximo 50%
}

// Chance de esquiva
function calculateDodgeChance(dexterity: number, speed: number): number {
  return Math.min(10 + (dexterity * 0.4) + (speed * 0.3), 75); // Máximo 75%
}
```

## Sistema de Turnos

### Fluxo de Batalha

1. **Iniciativa**: Determina ordem baseada na velocidade
2. **Fase do Jogador**: Ações disponíveis baseadas em habilidades e equipamentos
3. **Fase dos Inimigos**: Ações dos inimigos baseadas em IA
4. **Resolução de Efeitos**: Aplicação de efeitos de status
5. **Fim do Turno**: Verificação de condições de vitória/derrota

### Ações Disponíveis

```typescript
type CombatAction = 
  | 'attack'          // Ataque básico
  | 'skill'           // Habilidade especial
  | 'item'            // Usar item
  | 'defend'          // Defender (reduz dano)
  | 'flee'            // Tentar fugir
  | 'wait';           // Passar turno
```

## Consumíveis em Combate (MVP)

- Efeitos duram toda a batalha (MVP).
- Cura:
  - O botão "Usar Poção de Cura" consome o primeiro item com `effects.heal > 0` e aplica `heal` ao HP.
- Buffs aplicados por ID (hardcoded em `BattleView.tsx`):
  - `strength-potion`: +20% força; possui `effects.heal: 15` no mock, mas em combate atua como buff.
  - `defense-potion`: +15% defesa; possui `effects.heal: 10` no mock, mas em combate atua como buff.
  - `speed-potion`: usa `effects.speedMultiplier` (padrão `1.3`), +5% chance de crítico e -3% chance de erro.
  - `mana-potion-basic`: +2% chance de crítico; também é considerada para cura por possuir `effects.heal: 25`.
- Veneno (implementado):
  - Inimigos venenosos têm 25% de chance de aplicar `poisoned` em acertos.
  - Dano por veneno (DOT) é ~3% do HP máximo por tick.
  - `anti-venom-potion`: cura o veneno e concede resistência temporária por ~3 minutos (`poisonResistUntil`), bloqueando novo envenenamento. Durante a resistência, o log exibe "resists the poison".
- Observações:
  - `BattleView` lê poções por ID e aplica bônus independente dos valores de `effects` para força/defesa/mana.
  - No futuro, `effects` devem refletir buffs diretamente (ex.: `strengthMultiplier`, `defenseMultiplier`, `critBonus`), eliminando discrepâncias.
  - UI: badges de `Envenenado` e `Resistência` com tooltips estão visíveis na batalha e no perfil.

## Tipos de Inimigos

### Inimigos Comuns

| Tipo | Força | Destreza | Inteligência | Constituição | Drops |
|------|-------|----------|-------------|-------------|-------|
| **Goblin** | 8 | 12 | 4 | 6 | Pequenas poções, moedas |
| **Orc** | 15 | 6 | 3 | 12 | Armas básicas, couro |
| **Esqueleto** | 10 | 8 | 5 | 8 | Ossos, poções de mana |
| **Lobo** | 12 | 14 | 2 | 10 | Peles, dentes |

### Inimigos Élites

| Tipo | Força | Destreza | Inteligência | Constituição | Drops |
|------|-------|----------|-------------|-------------|-------|
| **Troll** | 25 | 4 | 6 | 20 | Poções grandes, equipamentos raros |
| **Mago Negro** | 6 | 8 | 25 | 8 | Pergaminhos, cristais mágicos |
| **Dragão** | 30 | 12 | 20 | 30 | Escamas, artefatos lendários |

## Sistema de Habilidades

### Habilidades de Combate

#### Guerreiro
- **Golpe Poderoso**: Dano extra + chance de atordoar
- **Defesa Total**: +50% defesa por 2 turnos
- **Fúria**: +25% dano, -25% defesa por 3 turnos

#### Arqueiro
- **Tiro Preciso**: Dano alto + ignora parte da defesa
- **Chuva de Flechas**: Ataque em área
- **Flecha Envenenada**: Dano + veneno por 3 turnos

#### Mago
- **Bola de Fogo**: Dano mágico em área
- **Escudo Arcano**: Absorve dano mágico
- **Nevasca**: Dano de gelo + reduz velocidade

### Árvore de Habilidades

#### Níveis 1-10: Aprendiz
- Habilidades básicas de classe
- Efeitos simples
- Baixo custo de mana

#### Níveis 11-25: Veterano
- Habilidades avançadas
- Efeitos combinados
- Custo moderado de mana

#### Níveis 26-50: Mestre
- Habilidades especializadas
- Efeitos poderosos
- Alto custo de mana

#### Níveis 51+: Lendário
- Habilidades únicas
- Efeitos transformadores
- Custo muito alto de mana

## Efeitos de Status

### Buffs (Benéficos)

| Efeito | Descrição | Duração |
|--------|-----------|---------|
| **Força Aumentada** | +25% força | 3 turnos |
| **Velocidade Dobrada** | +100% velocidade | 2 turnos |
| **Proteção Divina** | Imunidade a dano físico | 1 turno |
| **Regeneração** | Cura 10% da vida por turno | 5 turnos |

### Debuffs (Prejudiciais)

| Efeito | Descrição | Duração |
|--------|-----------|---------|
| **Envenenado** | Dano de ~3% da vida por turno | 4 turnos |
| **Atordoado** | Não pode agir | 1 turno |
| **Congelado** | -50% velocidade, vulnerável a fogo | 3 turnos |
| **Amaldiçoado** | -25% todos os atributos | 5 turnos |

### Efeitos de Dano Contínuo

| Efeito | Descrição | Duração |
|--------|-----------|---------|
| **Sangramento** | Dano físico por turno | 3 turnos |
| **Queimadura** | Dano de fogo por turno | 3 turnos |
| **Choque** | Dano elétrico + chance de atordoar | 2 turnos |

## Sistema de Equipamentos

### Bônus de Equipamento

| Tipo | Atributos Principais | Efeitos Especiais |
|------|---------------------|------------------|
| **Espada** | Força, Destreza | Chance de crítico aumentada |
| **Arco** | Destreza, Velocidade | Alcance aumentado |
| **Cajado** | Inteligência, Mana | Dano mágico aumentado |
| **Armadura** | Constituição, Força | Redução de dano físico |
| **Amuleto** | Todos os atributos | Efeitos especiais únicos |

### Qualidade de Equipamento

| Qualidade | Multiplicador | Efeitos Especiais |
|-----------|--------------|------------------|
| **Comum** | 1.0x | Nenhum |
| **Incomum** | 1.2x | +1 atributo secundário |
| **Raro** | 1.5x | +2 atributos, efeito especial |
| **Épico** | 2.0x | +3 atributos, múltiplos efeitos |
| **Lendário** | 3.0x | +5 atributos, efeitos únicos |

## Sistema de Recompensas

### Experiência

```typescript
// Cálculo de experiência
function calculateExperienceGain(enemyLevel: number, playerLevel: number, difficulty: number): number {
  const baseExp = enemyLevel * 10;
  const levelDifference = Math.max(playerLevel - enemyLevel, -5); // Mínimo -5
  const multiplier = 1 + (levelDifference * 0.1);
  return Math.floor(baseExp * multiplier * difficulty);
}
```

### Drops

#### Tabelas de Drop

```typescript
interface DropTable {
  common: DropItem[];    // 60% chance
  uncommon: DropItem[];  // 25% chance  
  rare: DropItem[];      // 10% chance
  epic: DropItem[];      // 4% chance
  legendary: DropItem[]; // 1% chance
}

interface DropItem {
  itemId: string;
  quantity: number;
  chance: number; // Chance dentro da categoria
}
```

### Fatores que Afetam Drops

- **Sorte do jogador**: +1% chance por ponto de sorte
- **Habilidades de coleta**: Bônus específicos
- **Buffs temporários**: Efeitos de poções e encantamentos
- **Dificuldade da batalha**: Multiplicador baseado no desafio

## Configurações de Balanceamento

### Valores Base

```typescript
const COMBAT_CONFIG = {
  BASE_CRITICAL_MULTIPLIER: 1.5,
  MAX_CRITICAL_CHANCE: 0.5, // 50%
  MAX_DODGE_CHANCE: 0.75,   // 75%
  BASE_FLEE_CHANCE: 0.3,    // 30%
  STATUS_EFFECT_DURATION: {
    short: 2,
    medium: 4,
    long: 6
  },
  EXPERIENCE_CURVE: {
    base: 100,
    multiplier: 1.1 // 10% aumento por nível
  }
};
```

### Fórmulas Avançadas

```typescript
// Dano final com crítico
function calculateFinalDamage(baseDamage: number, critical: boolean, defenderDefense: number): number {
  let damage = baseDamage;
  
  if (critical) {
    damage *= COMBAT_CONFIG.BASE_CRITICAL_MULTIPLIER;
  }
  
  // Redução por defesa
  const defenseReduction = defenderDefense * 0.1;
  damage = Math.max(damage - defenseReduction, 1); // Mínimo 1 de dano
  
  return Math.floor(damage);
}

// Chance de fuga
function calculateFleeChance(playerSpeed: number, enemySpeed: number, attempts: number): number {
  const baseChance = COMBAT_CONFIG.BASE_FLEE_CHANCE;
  const speedDifference = (playerSpeed - enemySpeed) * 0.02;
  const attemptPenalty = attempts * 0.1;
  
  return Math.max(baseChance + speedDifference - attemptPenalty, 0.1); // Mínimo 10%
}
```

## Interface do Usuário

### Componentes de Combate

- **BattleView**: Visualização principal da batalha
- **CombatLog**: Registro de ações e resultados
- **ActionBar**: Barra de ações disponíveis
- **HealthBars**: Barras de vida e mana
- **StatusEffects**: Indicadores de efeitos ativos

### Estados de Batalha

```typescript
type BattleState = 
  | 'preparation'    // Antes da batalha
  | 'player-turn'    // Turno do jogador
  | 'enemy-turn'     // Turno dos inimigos
  | 'resolution'     // Resolução de efeitos
  | 'victory'        // Vitória
  | 'defeat'         // Derrota
  | 'fled';          // Fuga bem-sucedida
```

Esta documentação fornece uma base completa para expansão e balanceamento do sistema de combate.