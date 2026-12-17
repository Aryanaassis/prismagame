# Sistema de Agricultura Completo - Estudo

## Visão Geral
Este estudo propõe um sistema de agricultura completo que simula o ciclo real de cultivo, desde a preparação do solo até a colheita e replantio, em harmonia com os outros sistemas do jogo.

## 1. Ciclo de Vida das Plantações

### Fases do Crescimento
1. **Preparação do Solo** (30-60 segundos)
2. **Germinação** (60-120 segundos)
3. **Crescimento** (120-300 segundos)
4. **Maturação** (60-120 segundos)
5. **Colheita** (30-60 segundos)
6. **Replantio** (opcional, 30-60 segundos)

### Tempos por Tipo de Planta

| Plantação | Preparação | Germinação | Crescimento | Maturação | Total | Hoje (2026-12-17) |
|-----------|------------|------------|-------------|-----------|-------|---|
| **Trigo** | 45s | 90s | 180s | 90s | 405s (6:45) | Soma conferida; ver [estudo 29](29-agricultura.md): hoje há trigo, batata e arroz, com ciclos de 12 a 20 h (specs 068 e 069). |
| **Cenoura** | 30s | 60s | 150s | 60s | 300s (5:00) | Soma conferida; ver [estudo 29](29-agricultura.md): hoje há trigo, batata e arroz, com ciclos de 12 a 20 h (specs 068 e 069). |
| **Batata** | 45s | 75s | 165s | 75s | 360s (6:00) | Soma conferida; ver [estudo 29](29-agricultura.md): hoje há trigo, batata e arroz, com ciclos de 12 a 20 h (specs 068 e 069). |
| **Tomate** | 60s | 120s | 240s | 120s | 540s (9:00) | Soma conferida; ver [estudo 29](29-agricultura.md): hoje há trigo, batata e arroz, com ciclos de 12 a 20 h (specs 068 e 069). |
| **Pimenta** | 75s | 150s | 300s | 150s | 675s (11:15) | Soma conferida; ver [estudo 29](29-agricultura.md): hoje há trigo, batata e arroz, com ciclos de 12 a 20 h (specs 068 e 069). |
| **Cogumelo** | 90s | 180s | 360s | 180s | 810s (13:30) | Soma conferida; ver [estudo 29](29-agricultura.md): hoje há trigo, batata e arroz, com ciclos de 12 a 20 h (specs 068 e 069). |

## 2. Recursos e Ferramentas Necessários

### Ferramentas de Agricultura
- **Enxada** - Para preparar o solo
- **Sementes** - Para plantar
- **Regador** - Para irrigação (opcional)
- **Foice** - Para colheita

### Recursos Consumíveis
- **Solo Fértil** - Pode ser obtido de compostagem
- **Água** - Para irrigação
- **Fertilizante** - Para acelerar crescimento

## 3. Mecânicas de Agricultura

### 3.1 Preparação do Solo
- **Ação**: Usar enxada em tile vazio
- **Tempo**: 30-60 segundos
- **Resultado**: Tile se torna "solo preparado"
- **Requisitos**: Tile deve ser de bioma adequado

### 3.2 Plantio
- **Ação**: Usar sementes no solo preparado
- **Tempo**: 15-30 segundos
- **Resultado**: Planta na fase de germinação
- **Requisitos**: Solo preparado + sementes

### 3.3 Manutenção
- **Irrigação**: Aumenta velocidade de crescimento em 25%
- **Fertilização**: Aumenta velocidade em 50%
- **Proteção**: Contra pragas e intempéries

### 3.4 Colheita
- **Ação**: Usar foice na planta madura
- **Tempo**: 30-60 segundos
- **Resultado**: Recursos + possibilidade de sementes
- **Chance de Sementes**: 25-50% base + bônus de habilidade

## 4. Habilidades de Agricultura

### Habilidade Principal: Agricultura
- **Nível 1**: Plantação básica
- **Nível 10**: +10% velocidade de crescimento
- **Nível 25**: +25% chance de sementes
- **Nível 50**: Plantas de tier superior
- **Nível 75**: Agricultura em biomas adversos
- **Nível 100**: Cultivo especializado

### Habilidades Secundárias
- **Irrigação**: Eficiência no uso de água
- **Compostagem**: Produção de fertilizante
- **Melhoramento**: Qualidade dos produtos

## 5. Integração com Outros Sistemas

### 5.1 Sistema Climático
- **Chuva**: Acelera crescimento em 15%
- **Seco**: Desacelera crescimento em 20%
- **Geada**: Danifica plantas sensíveis
- **Sol Forte**: Acelera maturação

### 5.2 Sistema de Estações
- **Primavera**: +20% crescimento
- **Verão**: +10% crescimento, risco de seca
- **Outono**: Crescimento normal
- **Inverno**: -50% crescimento, plantas congelam

### 5.3 Sistema de NPCs
- **Fazendeiros**: Vendem sementes e ferramentas
- **Mercadores**: Compram produtos agrícolas
- **Guilda de Agricultores**: Missões e recompensas

### 5.4 Sistema de Crafting
- **Novas Receitas**:
  - Pão (Trigo)
  - Sopa de Legumes (Múltiplas plantações)
  - Conservas (Preservação)
  - Bebidas Fermentadas

## 6. Economia e Comércio

### Produtos por Tier
- **Tier 1**: Trigo, Cenoura (básico)
- **Tier 2**: Batata, Tomate (intermediário)
- **Tier 3**: Pimenta, Cogumelo (avançado)
- **Tier 4**: Plantas especiais (raro)

### Mercados
- **Mercado Local**: Preços básicos
- **Mercado Regional**: Preços melhores
- **Exportação**: Preços premium

## 7. Implementação Técnica

### 7.1 Estrutura de Dados
```typescript
interface FarmPlot {
  id: string;
  position: AxialCoordinates;
  biome: string;
  soilQuality: number; // 1-100
  waterLevel: number; // 1-100
  currentCrop: CropInstance | null;
  lastTended: number; // timestamp
  ownerId: string | null;
}

interface CropInstance {
  cropId: string;
  plantedAt: number;
  currentPhase: 'germination' | 'growth' | 'maturation';
  phaseProgress: number; // 0-100
  health: number; // 1-100
  quality: number; // 1-100
  fertilized: boolean;
  irrigated: boolean;
}
```

### 7.2 Sistema de Tempo
- **Tempo Real**: Plantas crescem mesmo quando offline
- **Escala de Tempo**: 1 minuto real = 1 hora de jogo
- **Persistência**: Estado salvo no servidor

### 7.3 Interface do Usuário
- **Visão da Fazenda**: Grid de tiles cultiváveis
- **Indicadores Visuais**: Fase, saúde, qualidade
- **Alertas**: Plantas prontas para colheita
- **Estatísticas**: Produção, lucros, eficiência

## 8. Balanceamento

### 8.1 Tempos vs. Recompensas
- **Investimento de Tempo**: 5-15 minutos por ciclo
- **Recompensas**: Proporcionais ao tempo investido
- **Risco vs. Retorno**: Plantas de alto tier = maior risco

### 8.2 Integração com Outras Atividades
- **Agricultura**: Atividade passiva/longa
- **Mineração**: Atividade ativa/curta
- **Combate**: Atividade de risco/recompensa
- **Crafting**: Atividade de processamento

## 9. Expansões Futuras

### 9.1 Sistema de Animais
- Gado, galinhas, abelhas
- Produção de leite, ovos, mel
- Simbiose com agricultura

### 9.2 Sistema de Genética
- Cruzamento de plantas
- Melhoramento genético
- Plantas híbridas

### 9.3 Sistema de Automação
- Irrigação automática
- Colheita automática
- NPCs trabalhadores

## 10. Conclusão

O sistema de agricultura proposto oferece:
- **Profundidade**: Ciclo completo e realista
- **Engajamento**: Atividade contínua e recompensadora
- **Integração**: Harmonia com outros sistemas
- **Escalabilidade**: Expansões futuras possíveis
- **Balanceamento**: Tempos proporcionais às recompensas

Este sistema transforma a agricultura de uma atividade secundária em um pilar fundamental da economia do jogo, oferecendo uma experiência rica e satisfatória para jogadores que preferem atividades pacíficas e produtivas.