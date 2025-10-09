# Events API — Templates Procedurais

Especificação de endpoints para publicação/validação/canary/rollback de templates JSON (Fauna/Flora, Dungeons, Recursos Raros), alinhada ao `events-api.md`.

## Objetivo
- Automatizar 100% a publicação de conteúdo procedural, sem ações manuais.

## Meta‑campos e Unidades
- `content_version`, `created_at_ms`, `partition_key`, `expires_at`, `ttl_minutes`/`ttl_hours`/`ttl_days`, `rate_limit_hint`, `source_subsystem`, `correlation_id`, `audit_retention_days`.
- Rate limits: `req/min` por endpoint; payload até `KB` com validação de esquema.
- Partição: `partition_key = region_id` (ou `dungeon_instance_id`).

## Endpoints
### POST /templates/spawn
- Request: `SpawnConfig` (ver Fauna/Flora).
- Validações: seed determinístico `H(world_seed, region_id, species_id)`, densidade por bioma, `spawns/min`.
- Efeitos: overlay com `ttl_days/minutes`; métricas `spawns_per_minute{species,region}`, `respawn_ttl_minutes_p95`.
- Resposta: `accepted`, `correlation_id`, `canary_status = pending`.

### POST /templates/behavior
- Request: `BehaviorConfig` (IA paramétrica).
- Validações: `ai_tick_ms`, `aggro_radius_m`, `path_budget_ms_per_tick` dentro dos SLOs.
- Efeitos: overlay de comportamento; métricas `ai_tick_ms_p95`, incidentes de agressão.
- Resposta: `accepted`, `canary_status = pending`.

### POST /templates/dungeon/layout
- Request: `DungeonLayoutConfig` com `dungeon_seed`, `reset_window_hours`.
- Validações: grafo, loops/locks, ambush `events/min` por tier.
- Métricas: `dungeon_runs_total`, `dungeon_run_duration_minutes_p95`, `dungeon_ambush_events_total`.
- Resposta: `accepted`, janela de observação `hours`.

### POST /templates/dungeon/loot
- Request: `DungeonLootConfig` com `loot_table`, `caps_items_per_week`.
- Validações: soma de `chance_percent` por tier, caps semanais.
- Métricas: `dungeon_loot_legendary_drops_total`, `loot_caps_enforced_total`.
- Resposta: `accepted`, `canary_status = pending`.

### POST /templates/rare/distribution
- Request: `RareDistributionConfig` com seeds, raridade, profundidade.
- Validações: `rarity_percentile` por bioma, respawn p95, overharvest index.
- Métricas: `rare_spawn_events_total`, `rare_respawn_ttl_days_p95`, `rare_drift_alerts_total`.
- Resposta: `accepted`, `canary_status = pending`.

### POST /templates/rare/recipe
- Request: `RareRecipeConfig` com inputs, dificuldade, EP/minutos por ação.
- Validações: `success_chance_percent` por tier e custos.
- Métricas: `legendary_recipe_crafts_total` e taxa de sucesso.
- Resposta: `accepted`, `canary_status = pending`.

### GET /templates/{correlation_id}/status
- Retorna: `canary_status ∈ {pending, observing, expanding, completed, rolled_back}` e métricas relevantes.

### POST /templates/{correlation_id}/rollback
- Rollback imediato do overlay/template na partição alvo.
- Resposta: `rolled_back` com motivos e contadores.

## Fluxo de Canary e Rollback
- Estados: `pending → observing → expanding → completed` ou `rolled_back`.
- Janelas: observação `ttl_hours`; expansão `regions/hour` com limites.
- Critérios automáticos de rollback: violação de `ai_tick_ms_p95`, `respawn_ttl_minutes_p95`, `dungeon_reset_window_breaches_total`, ou `rare_drift_alerts_total > 0`.
- Auditoria: `correlation_id` obrigatório; `audit_retention_days ≥ 30`.

## Métricas do API de Templates
- `template_publish_requests_total{endpoint}`; `template_publish_errors_total{endpoint}`.
- `template_canary_expansions_total{endpoint}`; `template_rollbacks_total{endpoint}`.
- `template_publish_latency_ms_p95{endpoint}`; `template_payload_kb_p95{endpoint}`.

## Dependências
- [Events API](./events-api.md)
- [Conteúdo e LiveOps](./content-and-liveops.md)
- [Fauna/Flora](./fauna-flora-creatures.md)
- [Dungeons](./dungeons-procedural.md)
- [Recursos Raros](./rare-resources.md)
