# Recursos Raros e Receitas Difíceis

Recursos raros originam itens poderosos com receitas complexas.

## Objetivo
- Criar metas de longo prazo e valor estratégico.

## Geração
- Probabilidades baixas por bioma; requisitos de exploração/dungeon.

### Automação e DSL
- Distribuição 100% procedural via DSL/JSON versionado; sem ajustes manuais.
- Seeds determinísticos: `rare_seed = H(world_seed, region_id, biome, resource_id)`.
- Canary por região com rollback automático em caso de drift ou overharvest.

## Unidades e Escalas
- `rarity_percentile`: percentil por bioma (`%`).
- `deposit_volume_m3`: tamanho do veio em volume (`m³`) ou `deposit_mass_tons` em massa (`tons`).
- `depth_m`: metros (`m`) abaixo da superfície.
- `respawn_cooldown_days`: dias (`d`).
- `recipe_difficulty_tier`: níveis (`tier 1–5`).

### Métricas Padronizadas
- `rare_spawn_events_total{region}`.
- `rare_respawn_ttl_days_p95{resource}`.
- `overharvest_index{region}`.
- `legendary_recipe_crafts_total{region}`.
- `rare_trade_value_total_coins{region}` e `rare_tax_collected_total_coins{region}`.
- `rare_drift_alerts_total{resource}` (desvio de `rarity_percentile`).

## Notas de Unidades (Detalhamento)
- `spawn_chance_percent`: `%` por bioma/POI; variação guiada por `season_phase` (semana sazonal).
- `items_per_node`: yield médio; caps por `items_per_week`.
- Extração: `extraction_ep_per_action` (EP/ação) e `extraction_minutes_per_action` (`min`).
- Comércio: `coins_per_item`; impostos `tax_percent` (ver Economia).
- Segurança: `risk_tier` (`tier 1–5`).
- Reset/regeneração: `reset_window_hours` por instância/região em conteúdos sazonais.

### Meta‑campos Comuns (Globais)
- `content_version`: versão de recursos/receitas (ex.: `rare@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `region_id`, `poi_id`).
- `expires_at`: expiração ISO8601 (ex.: janelas sazonais, resets).
- `ttl_days`/`ttl_hours`: tempo de vida para overlays/tuning.
- `rate_limit_hint`: sugestão de limite (ex.: `"events/min"`, `"regions/hour"`).
- `source_subsystem`: origem (ex.: `rare-resource-engine`).
- `correlation_id`: auditoria e rastreabilidade.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

### SLOs Iniciais
- `rare_respawn_ttl_days_p95` dentro do alvo por bioma.
- `rare_drift_alerts_total` = 0 em janela de `7 days`.
- `overharvest_index{region}` estabilizado em `14 days`.

### Métricas e Alertas
- `rare_spawn_events_total{region}` e `overharvest_index{region}`.
- `respawn_anomaly_count{region}`: divergência significativa de `respawn_cooldown_days` esperado.
- `legendary_recipe_crafts_total{region}` e taxa de sucesso por tier.
- `trade_value_total_coins{region}` e `tax_collected_total_coins{region}`.

## DSLs (Templates)
### RareDistributionConfig (JSON)
```json
{
  "content_version": "rare@1.0.0",
  "partition_key": "R-0007",
  "resource_id": "ancient_core",
  "rare_seed": "seed-hex-R-0007-temperate-ancient_core",
  "rarity_percentile": 98,
  "deposit_volume_m3": 1.8,
  "depth_m": 42,
  "respawn_cooldown_days": 21,
  "season_modifiers": { "winter": { "rarity_percentile": 97 } },
  "ttl_days": 60,
  "correlation_id": "corr-rare-001"
}
```

### RareRecipeConfig (JSON)
```json
{
  "content_version": "rare@1.0.0",
  "recipe_id": "ancient_core_forge",
  "recipe_difficulty_tier": 5,
  "inputs": [
    { "item_id": "ancient_core", "qty": 1 },
    { "item_id": "mythic_essence", "qty": 3 },
    { "item_id": "arcane_binding", "qty": 2 }
  ],
  "extraction_ep_per_action": 20,
  "extraction_minutes_per_action": 3,
  "success_chance_percent": 35,
  "ttl_hours": 12,
  "correlation_id": "corr-rare-recipe-001"
}
```

## Receitas
- Multi-etapas, insumos raros, habilidades altas, falhas custosas.

## Dependências
- [Economia](./economy.md)
- [Inventário e Crafting](./inventory-crafting.md)
