# Estudo 12: Sistema de Construções e Assentamentos (Consequências e Plano)

## 1) Objetivo
- Definir claramente as consequências sistêmicas de implementar Construções e Assentamentos.
- Orientar um MVP seguro e incremental que habilite estações produtivas (ex.: Fundição, Ferraria) sem quebrar o loop atual de jogo.
- Antecipar impactos em UI/UX, estado de jogo, economia, progressão, observabilidade e mitigação de abusos.

## 2) Escopo
- Construções do jogador e/ou facção em `tiles` de região.
- Estações produtivas operadas pelo jogador (manual) ou por NPCs (automatizado, pós-MVP).
- Upgrades, manutenção e capacidade (níveis/tiers).
- Integração com Crafting, Economia, Quests e Região.

## 3) Consequências por Domínio
- Estado do Jogador
  - Novo campo de disponibilidade de estações: o que o jogador pode usar e com qual tier.
  - Ações de construção e crafting consomem tempo e energia (EP) e alteram inventário.
  - Gate de receitas: certas receitas só habilitam quando a estação requerida está acessível.
- Estado da Região
  - Instâncias de construções por tile: ocupação, tipo, tier, estado (ativo/inativo), capacidade e manutenção.
  - Deltas de região (log de mudanças) para auditoria e sincronização em tempo real.
- Inventário e Insumos
  - Custos de construção: madeira, pedra, minérios, etc.
  - Crafting com combustível/insumo (ex.: carvão/charcoal para Fundição).
- Tempo / Energia (EP)
  - Construir, manter e operar receitas consome minutos e EP.
  - Filas e throughput por estação (capacidade por minuto, em lotes ou fila).
- NPCs e Produção Contínua (Pós-MVP)
  - NPCs operam estações com custo de manutenção e eficiência variável.
  - Escalonamento requer limites (cap, impostos, gargalos logísticos).
- Logística e Estradas
  - Impacto do tipo de terreno no deslocamento de insumos.
  - Estradas reduzem custos/tempo mas demandam construção/manutenção.
- Economia e Mercado
  - Oferta de itens craftados aumenta; preço e valor ajustam via mercado (pós-MVP dinâmico).
  - Taxas e impostos locais em regiões reclamadas por facções.
- Quests e Progressão
  - Novas missões: construir/operar, manter, entregar produção.
  - Gate de equipamentos/itens por tier de estação.
- Balanceamento e Tiers
  - Tier da estação determina receitas habilitadas e eficiência.
  - Curvas de custo/benefício para evitar snowballing.
- Segurança e Abusos
  - Rate limiting por ações (craft/build), quotas, checagens de duplicidade via `correlation_id`.
  - Itens `adminOnly` não entram em rotas normais; ferramentas de validação em servidor (pós-MVP backend).
- Persistência e Sincronização
  - Serialização das construções e jobs de crafting.
  - Sincronização cliente ↔ servidor; no MVP, persistência local e simulação client-side.
- Observabilidade
  - Métricas: builds por hora, EP gasto, sucesso/falha, tempo médio por job, utilização por estação.
  - Logs: criação/upgrade/manutenção, início/fim de jobs, consumo de insumos.

## 4) Modelo de Dados (MVP)
- Recipe (cliente)
  - `id`, `name`, `description`, `inputs[]`, `output`.
  - `stationRequired?: { id: string; minTier: number }`.
  - `craftTimeMinutes?: number`, `energyCostEP?: number` (opcional, pode entrar depois).
- Player
  - `availableStations?: { id: string; tier: number }[]` (client-side, denormalizado para UI/gating).
- RegionTileBuilding (client-only, pós-MVP)
  - `{ tileId, buildingId, tier, status, capacity }`.
- CraftingJob (client-only)
  - `{ jobId, recipeId, startTime, endTime, state: 'queued'|'running'|'done'|'failed' }`.

## 5) Fluxos Principais
- Construir Estação (MVP simplificado)
  - Ação do jogador consome insumos e ativa `availableStations` com tier inicial.
  - Sem ocupar fisicamente um tile no MVP; representação abstrata para habilitar receitas.
- Operar Receita
  - UI exibe receitas; aquelas com `stationRequired` são bloqueadas se indisponíveis.
  - Ao fabricar: valida itens, valida estação/tier, consome EP/tempo (simples), produz saída.
- Upgrade / Manutenção (Pós-MVP)
  - Aumenta tier/capacidade; requer insumos e tempo.

## 6) Regras de Negócio (MVP)
- Gate de Estação: `canCraft` exige todos os insumos e `stationRequired` disponível com tier ≥ `minTier`.
- Consumo: Ao craftar, remove insumos do inventário, adiciona o item de saída.
- Tempo/EP: Inicialmente opcional (apenas UI); posterior integração com fila e EP.

## 7) Janelas e Limites
- Máx. receitas por minuto: proteção de abuso (ex.: 10/min local).
- Máx. jobs ativos por estação: (ex.: 1 no MVP, filas depois).
- TTL opcional para jobs; logs com `correlation_id` para idempotência.

## 8) Métricas
- `craft_attempts_total`, `craft_success_total`, `craft_fail_total`.
- `station_gate_block_total` por estação/receita.
- `avg_craft_minutes`, `avg_ep_spent`, `resource_consumption_total`.

## 9) Testes
- Unit: gating de estação em `canCraft`, consumo de insumos, atualização de inventário.
- UI: mostrar badge “Requer Estação” e desabilitar botão quando indisponível.
- E2E (local): construir estação habilita receita; fabricar produz saída.

## 10) Roadmap
- MVP (cliente)
  - Adicionar `stationRequired` ao tipo Recipe.
  - Incluir receita “smelt-iron” (iron-ore + charcoal → iron-ingot) com `Fundição T1`.
  - Gating na UI (`CraftingPanel`) e no handler de craft (client-side): bloquear sem estação.
  - Botão admin/dev para “Conceder Estação Fundição T1” (opcional para validação local).
- Pós-MVP
  - `availableStations` populadas por construção real em tiles; fila de jobs; EP/tempo efetivos.
  - NPCs operando estações; impostos e mercado dinâmico; manutenção e degradação.

## 11) Riscos e Mitigações
- Risco: Excesso de receitas bloqueadas sem estação → Frustração.
  - Mitigação: Mensagens claras na UI, objetivos guiados, receita inicial sem gate.
- Risco: Snowball econômico.
  - Mitigação: Caps, custos crescentes por tier, escassez de insumos raros.
- Risco: Complexidade de sincronização.
  - Mitigação: MVP client-side com modelo simples; backend só depois.

## 12) Decisões
- O MVP introduz o gate por estação no cliente, sem persistência de construções em tiles.
- A primeira receita gated será “smelt-iron” exigindo Fundição T1.

---
Este estudo orienta a implementação incremental: começamos pelo gate de estação em receitas, adicionamos a receita de derretimento de ferro e a UI correspondente. Em seguida, evoluímos para construção real em tiles e produção automatizada.