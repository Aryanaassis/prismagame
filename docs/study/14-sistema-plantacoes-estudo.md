# Estudo 14: Sistema de Plantações

## 1) Objetivo
- Implementar um sistema simples de plantações, uma por tier
- Plantações aparecem raramente em seus respectivos biomas
- Não devem aparecer em tiles onde já existe outro recurso
- Integrar com sistema de crafting e economia existente

## 2) Plantações por Tier

### Tier 1: Trigo (Wheat)
- **Bioma**: Planícies (Plains)
- **Chance de Spawn**: 2% (raro)
- **Recurso Coletado**: Sementes de Trigo (Wheat Seeds)
- **Uso**: Fabricação de Pão (Bread)
- **Sprite ID**: `crop-wheat`

### Tier 2: Cenoura (Carrot)
- **Bioma**: Florestas (Forest)
- **Chance de Spawn**: 1.5% (raro)
- **Recurso Coletado**: Cenoura (Carrot)
- **Uso**: Consumível de cura leve, ingrediente para sopas
- **Sprite ID**: `crop-carrot`

### Tier 3: Batata (Potato)
- **Bioma**: Montanhas (Mountains)
- **Chance de Spawn**: 1% (raro)
- **Recurso Coletado**: Batata (Potato)
- **Uso**: Consumível de cura média, ingrediente para pratos
- **Sprite ID**: `crop-potato`

### Tier 4: Tomate (Tomato)
- **Bioma**: Pântanos (Swamp)
- **Chance de Spawn**: 0.8% (raro)
- **Recurso Coletado**: Tomate (Tomato)
- **Uso**: Ingrediente para pratos avançados, consumível de status
- **Sprite ID**: `crop-tomato`

### Tier 5: Pimenta (Pepper)
- **Bioma**: Desertos (Desert)
- **Chance de Spawn**: 0.6% (raro)
- **Recurso Coletado**: Pimenta (Pepper)
- **Uso**: Ingrediente para pratos picantes, buff de dano temporário
- **Sprite ID**: `crop-pepper`

### Tier 6: Cogumelo Azul (Blue Mushroom)
- **Bioma**: Tundra (Tundra)
- **Chance de Spawn**: 0.5% (raro)
- **Recurso Coletado**: Cogumelo Azul (Blue Mushroom)
- **Uso**: Ingrediente alquímico, consumível mágico
- **Sprite ID**: `crop-blue-mushroom`

## 3) Regras de Spawn

### Condições de Spawn
- Apenas em tiles vazios (sem recursos, construções, NPCs ou criaturas)
- Apenas em biomas específicos
- Chance muito baixa para manter raridade
- Não pode spawnar em tiles adjacentes a outras plantações

### Lógica de Spawn
```typescript
// Pseudocódigo para spawn de plantações
function spawnCrops(q: number, r: number, biome: string) {
  if (tileHasResource(q, r) || tileHasBuilding(q, r) || tileHasEntity(q, r)) {
    return null; // Tile ocupado
  }
  
  const cropNoise = pseudoRandom(q, r, 'crop-spawn');
  const cropChance = getCropChanceForBiome(biome);
  
  if (cropNoise > (1 - cropChance)) {
    return getCropForBiome(biome);
  }
  
  return null;
}
```

## 4) Integração com Sistema Existente

### Sistema de Recursos
- Adicionar novos tipos de recursos (crops)
- Integrar com inventário existente
- Adicionar receitas de crafting usando plantações

### Sistema de Sprites
- Criar sprites para cada plantação
- Integrar com sistema de upload de sprites
- Adicionar ao catálogo de sprites

### Sistema de Biomas
- Mapear plantações para biomas específicos
- Usar sistema de noise existente para spawn
- Integrar com sistema de configuração de spawn

## 5) Novas Receitas de Crafting

### Tier 1
- **Pão**: Trigo (3) → Pão (1) - Cura 20 HP

### Tier 2  
- **Sopa de Cenoura**: Cenoura (2) + Água (1) → Sopa de Cenoura (1) - Cura 40 HP

### Tier 3
- **Purê de Batata**: Batata (3) + Leite (1) → Purê de Batata (1) - Cura 60 HP

### Tier 4
- **Salada**: Tomate (2) + Cenoura (1) → Salada (1) - Cura 50 HP + Buff de Agilidade

### Tier 5
- **Molho Picante**: Pimenta (2) + Tomate (1) → Molho Picante (1) - Buff de Dano +10%

### Tier 6
- **Poção de Mana**: Cogumelo Azul (1) + Água (1) → Poção de Mana (1) - Restaura 30 MP

## 6) Implementação Técnica

### Novos Tipos de Dados
```typescript
interface CropResource {
  id: string;
  name: string;
  tier: number;
  biome: string;
  spawnChance: number;
  spriteId: string;
}

interface CropSpawnConfig {
  enabled: boolean;
  chance: number;
  cropIds: string[];
}
```

### Integração com RegionGrid
- Modificar geração de recursos para incluir plantações
- Adicionar verificação de tiles vazios
- Implementar lógica de spawn raro

### Sistema de Configuração
- Adicionar configuração de spawn de plantações por bioma
- Interface administrativa para controle
- Persistência via localStorage

## 7) Roadmap de Implementação

### Fase 1: Estudo e Planejamento
- [x] Criar documento de estudo
- [ ] Definir sprites e recursos

### Fase 2: Implementação Básica
- [ ] Adicionar tipos de dados para plantações
- [ ] Implementar lógica de spawn no RegionGrid
- [ ] Criar sprites básicos

### Fase 3: Integração
- [ ] Adicionar plantações ao inventário
- [ ] Implementar receitas de crafting
- [ ] Testar sistema completo

### Fase 4: Polimento
- [ ] Interface administrativa
- [ ] Balanceamento
- [ ] Documentação

## 8) Considerações de Balanceamento

### Raridade
- Plantações devem ser raras para manter valor
- Chance de spawn muito baixa (0.5% - 2%)
- Não podem ser farmadas facilmente

### Valor Econômico
- Plantações de tiers mais altos = mais raras
- Receitas mais poderosas requerem plantações raras
- Incentiva exploração de diferentes biomas

### Progressão
- Plantações seguem progressão de tiers
- Cada tier desbloqueia novas receitas
- Integração com sistema de crafting existente

## 9) Testes

### Testes Unitários
- Spawn em tiles vazios
- Não spawn em tiles ocupados
- Chance correta por bioma
- Integração com inventário

### Testes de Integração
- Coleta de plantações
- Crafting com recursos de plantações
- Persistência de configurações

### Testes de Balanceamento
- Frequência de spawn
- Valor econômico
- Progressão de dificuldade