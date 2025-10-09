# Dungeons Procedurais

Geração de layouts, temas e desafios com progressão de risco/tempo.

## Objetivo
- Criar conteúdo exploratório com rejogabilidade e recompensas significativas.

## Geração
- Layouts: grafos conectados; células com chaves/portas; loops e atalhos.
- Temas por bioma: estética, inimigos e enigmas correspondentes.
- Curva de risco/tempo: profundidade controla dificuldade e rareza de recursos.

### Automação e DSL
- Todo layout/tema/loot definido via DSL/JSON versionado; sem edição manual.
- Canary por `region_id`/instância; rollback automático se métricas violarem guard rails.
- Seeds determinísticos: `dungeon_seed = H(world_seed, region_id, biome, variant)`.

## Mecânicas
- Visibilidade limitada; eventos de emboscada; recursos de sobrevivência.
- Saídas seguras; checkpoints com custo.
 - Raridade/temas sazonais via LiveOps (canary por região, TTL e guard rails).

### IA e Eventos (Procedural)
- Spawns e emboscadas em `events/min` por sala conforme `difficulty_tier`.
- Puzzles parametrizados: `puzzle_steps`, `failure_penalty_seconds`, `hint_ttl_minutes`.
- Hazards: `hazard_damage_per_second`, `hazard_duration_seconds`, `cooldown_seconds`.

## Unidades e Dificuldade
- `run_duration_minutes`: duração por run (`min`), variando por profundidade.
- `difficulty_tier`: tiers (`1–5`) com requisitos mínimos de equipamento/habilidade.
- `rarity_percentile`: percentil de raridade (%) e `loot_chance_percent` por tier.
- `depth_m` ou `floor_index ∈ [1..N]` para profundidade/nível.
- Ambientais: `ambient_temperature_c` (°C); `precip` não aplicável (interno); riscos específicos por tema.

### Métricas Padronizadas
- `dungeon_runs_total{region}` e `dungeon_run_duration_minutes_p95`.
- `dungeon_evacuations_due_timeout_total{region}`.
- `dungeon_ambush_events_total{region, tier}`.
- `dungeon_checkpoint_purchases_total{region}`.
- `dungeon_loot_legendary_drops_total{region}`.
- `dungeon_layout_rollbacks_total{region}`.
- `dungeon_reset_window_breaches_total{region}`.

## Janelas e Limites (Operação)
- Spawns: `spawns/min` por sala/célula; janelas de variação por `minutes`.
- Checkpoints: custo em `coins` e cooldown em `minutes`.
- Emboscadas: taxa `events/min` com limites por tier/bioma.
- Tempo máximo de run: `max_run_minutes` (minutos) antes de evacuação automática.
- Rewards: tabelas com `%` por tier e caps semanais (`items/week`).
- Reset de dungeon: janela de regeneração em `hours` por instância/região.
- Fail-safe: rollback de layout em `minutes` e retenção de auditoria `days`.

### Meta‑campos Comuns (Globais)
- `content_version`: versão de layout/tema/loot (ex.: `dungeon@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `region_id`, `dungeon_instance_id`).
- `expires_at`: expiração ISO8601 (ex.: instâncias temporárias, resets programados).
- `ttl_hours`: tempo de vida para instâncias/regeneração (`hours`).
- `rate_limit_hint`: sugestão de limite (ex.: `"spawns/min"`, `"events/min"`).
- `source_subsystem`: origem (ex.: `dungeon-engine`).
- `correlation_id`: auditoria e rastreabilidade.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

### SLOs Iniciais
- `dungeon_run_duration_minutes_p95` dentro do alvo por `difficulty_tier`.
- `dungeon_reset_window_breaches_total` = 0 por `24h`.
- `dungeon_layout_rollbacks_total` = 0 em canary de `2h`.
- `dungeon_ambush_events_total` dentro de variação ±10% do plano.

## DSLs (Templates)
### DungeonLayoutConfig (JSON)
```json
{
  "content_version": "dungeon@1.0.0",
  "partition_key": "R-0007",
  "dungeon_instance_id": "D-42",
  "dungeon_seed": "seed-hex-R-0007-forest-variant-a",
  "difficulty_tier": 3,
  "floor_count": 6,
  "graph": { "rooms": 24, "loops": 2, "keys": 3, "locks": 3 },
  "ambush_rate_events_per_min": 1.2,
  "checkpoint_cost_coins": 75,
  "reset_window_hours": 6,
  "expires_at": "2025-12-31T23:59:59Z",
  "audit_retention_days": 30,
  "correlation_id": "corr-dun-001"
}
```

### DungeonLootConfig (JSON)
```json
{
  "content_version": "dungeon@1.0.0",
  "partition_key": "R-0007",
  "dungeon_instance_id": "D-42",
  "rarity_percentile": 92,
  "loot_table": [
    { "item_id": "legendary_amulet", "chance_percent": 0.25 },
    { "item_id": "rare_gem", "chance_percent": 3.5 },
    { "item_id": "coin_pouch", "chance_percent": 18.0 }
  ],
  "caps_items_per_week": 2,
  "ttl_hours": 6,
  "correlation_id": "corr-dun-loot-001"
}
```

### Métricas e Alertas
- `runs_total{region}` e `evacuations_due_timeout_total{region}`.
- `checkpoint_purchases_total{region}` e `checkpoint_cooldown_violations_total{region}`.
- `ambush_events_total{region}` com `tier` e `biome` como labels.
- `loot_legendary_drops_total{region}`; `loot_caps_enforced_total{region}`.
- `layout_rollbacks_total{region}` e `reset_window_breaches_total{region}`.

## Dependências
- [Biomas e POIs](./biomes-and-pois.md)
 - [Fauna/Flora](./fauna-flora-creatures.md)
 - [Conteúdo e LiveOps](./content-and-liveops.md)
