# Inventário, Crafting e Variações de Itens

Todos os itens artificiais são produzidos pelos players; variações por matéria-prima, encantamentos e runas.

## Objetivo
- Sistema rico de produção com progressão e especialização.

## Estrutura de Itens
- Atributos básicos: tipo, qualidade, peso, durabilidade, afinidades.
- Modificadores: encantamentos, runas, materiais especiais.

## Crafting
- Receita com requisitos: ferramentas, habilidades, estação, tempo, energia.
- Chance de sucesso e qualidade resultante baseada em proficiências.
- Filas de crafting com cancelamento e reprocessamento.

## Notas de Unidades
- Tempo de crafting: minutos (`min`) por receita.
- Energia: pontos (`EP`) consumidos por ação.
- Fila: capacidade em contagem de receitas (`items/queue`).
- Produção: taxa por estação (`items/hour`).

### Meta‑campos Comuns (Globais)
- `content_version`: versão de receita/estação (ex.: `recipe@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `player_id`, `station_id`).
- `expires_at`: expiração ISO8601 (jobs com TTL/timeout).
- `ttl_minutes`: tempo de vida de jobs/overlays de crafting.
- `rate_limit_hint`: sugestão (ex.: `"crafts/min"`).
- `source_subsystem`: origem (ex.: `crafting-engine`).
- `correlation_id`: auditoria e rastreabilidade.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

### Detalhamento de Unidades
- `craft_time_min` por receita; `station_tier (1–5)` afeta `ratio` de tempo.
- `energy_cost_EP` por ação; regeneração `EP/min` fora de combate/trabalho.
- `success_rate_percent` por proficiência; `quality_tier (1–5)` por outcome.
- `durability_points` e degradação `durability_loss_per_use`.
- `queue_capacity_items` por estação; `jobs_inflight` máximo.
- Insumos: `items/recipe`; raridade `%`; rendimento `items/output`.

### Métricas e SLOs
- `craft_jobs_total{station}` e `craft_jobs_timeouts_total{station}`.
- `craft_latency_ms_p95` por receita/estação e `craft_failures_total`.
- `energy_consumption_ep_total{player}` e `durability_loss_total{item}`.
- `rate_limited_crafts_total{player}` e `queue_overflows_total{station}`.

## Janelas e Limites (Operação)
- Rate de crafting: `crafts/min` por jogador/estação com burst control.
- Cooldown de ações: `seconds` entre commits para evitar spam.
- Lock de estação: `min` por job ativo; `jobs_inflight` por estação.
- Falha e retry: backoff `seconds` e máximo `N` tentativas.
- Auditoria de crafting: retenção `days`; correlacionar via `correlation_id`.

### Janelas e Guard Rails
- Rate limit por receita/estação: `crafts/min`; cooldown adicional `seconds` para retries.
- Tamanho máximo de payload (evento de crafting): `KB`; fila cliente `items`.
- Tempo máximo de job: `max_job_minutes`; cancelamento seguro com rollback.
- Auditoria: `correlation_id` e retenção `≥ 30 days`; versionar receitas `content@x.y.z`.

## Integrações
- Mercado para insumos e venda de produtos.
- Construções (ferrarias, madeireiras) desbloqueiam receitas e bônus.

## Dependências
- [Economia](./economy.md)
- [Eventos](./events-api.md)
- [Construções](./building-and-settlements.md)

## Backlog (MVP)
- Modelo de item e inventário.
- Execução de crafting via eventos.