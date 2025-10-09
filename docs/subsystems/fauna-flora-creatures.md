# Fauna, Flora e Criaturas

Recursos naturais e criaturas como fontes de matérias-primas.

## Objetivo
- Ecossistema vivo com crescimento e extração sustentada.

## Princípio de Automação
- Tudo configurável via DSL/JSON versionado; sem ações manuais operacionais.
- Tuning fechado por telemetria (controladores) e canary por região; rollback automático.
- Overlays sazonais e de ecologia são efêmeros e não mutam a base procedural.

## Meta‑campos Comuns (Globais)
- `content_version`: versão do pacote (ex.: `fauna-flora@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: partição operacional (ex.: `region_id`/`biome_id`).
- `expires_at`: expiração ISO8601 (para overlays efêmeros).
- `ttl_minutes`: TTL curto para flags e ajustes locais.
- `ttl_days`: TTL sazonal para ciclos e overlays.
- `rate_limit_hint`: sugestão (ex.: `spawns/min`, `harvests/min`).
- `source_subsystem`: origem (`worldgen`, `ecology`, `fauna-ai`).
- `correlation_id`: correlação para auditoria/rollback.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

## Crescimento
- Árvores: ciclos de idade; respawn baseado em bioma e manejo.
- Minérios: veios com esgotamento e regeneração lenta.
- Criaturas: spawns com territórios e drops.

### Unidades de Crescimento (Padronizadas)
- Flora: `growth_rate_percent_per_day`, `growth_cycle_days`, `yield_items_per_cycle`.
- Minério: `deposit_size_items`, `regeneration_items_per_day`, `depletion_items_per_week`.
- Sazonalidade: modificadores por `season_phase ∈ [0,1]` em `T` (°C) e `P` (mm/ano).

## Impactos
- Overharvest reduz qualidade/quantidade; incentiva logística e manejo.
 - Tuning operacional (LiveOps) pode ajustar densidade por bioma sazonalmente (TTL/guard rails).

### Automação de Impactos
- Controlador de extração: alvo `overharvest_index_target` com ajuste automático de respawn.
- Diminishing returns: `harvest_dr_per_minute_percent` por jogador/região.
- Caps automatizados: `rare_caps_items_per_week{region}` aplicados via eventos.

## Unidades e Métricas
- Densidade por tile: `entities_per_tile` (contagem por tile quadrado em Region Map).
- Respawn: eventos por tempo (`spawns_per_hour`) e janelas de variação sazonais.
- Qualidade do recurso: escala ordinal 1–5.
- Raridade: percentil por bioma (%).
- Influência climática: thresholds por `T_final` (°C) e `P` (mm/ano).
- Observação operacional: ajustes sazonais via LiveOps usam overlays com `ttl_days`; não alteram camadas base.

### Métricas Padronizadas (Fauna/Flora)
- `spawns_per_minute{species,region}`.
- `despawns_per_minute{species,region}`.
- `respawn_ttl_minutes{node}` p95/p99.
- `entities_per_tile{region}` e `entities_per_km2{biome}`.
- `yield_items_per_cycle{resource}`.
- `rare_drop_percent{species}` e `rare_drop_ppm{species}`.
- `overharvest_index{region}` com alvo e desvio.
- `ecology_carrying_capacity_items{region}`.

### Notas de Unidades (Padronização)
- Densidade ecológica: `entities/km2` (World Map) e `entities/tile` (Region Map).
- Spawn/respawn: `spawns/hour` por região/bioma; mínimo por nó `respawn_min_hours`.
- Crescimento flora: `growth_rate_percent/day`; ciclo `growth_cycle_days`; rendimento `items/cycle`.
- Veios de minério: `deposit_size_items`, regeneração `items/day`, esgotamento `items/week`.
- Criaturas (combate): `hp_points`, `dps`, velocidade `tiles/min`, alcance `aggression_radius_tiles`.
- Loot/drops: taxa `%`, quantidade `items/kill`, raridade `rarity_percentile`.
- Sazonalidade: `season_phase ∈ [0,1]` com modificadores de `T`/`P`.
- Energia/Estamina: custo por ação `EP/action`; recuperação `EP/min`.

### IA Paramétrica (Automatizada)
- Tick: `ai_tick_ms` (p50/p95/p99).
- Alcance: `aggro_radius_m`.
- Movimento: `move_speed_m_s` e `path_budget_ms_per_tick`.
- Conjuro/ataques: `cast_time_ms`, `cooldown_seconds`, `crit_chance_percent`.
- Fuga/ameaça: `flee_threshold_percent`, `enrage_threshold_percent`.
- Estados e transições definidas em DSL; sem scripts manuais por evento.

## Notas de Unidades (Detalhamento)
- Criaturas (atributos físicos): peso (`kg`), tamanho (`m`), velocidade (`m/s`).
- Comportamento: agressividade por níveis (`tier 1–5`).
- Drops: taxas em `%` e quantidade média por abate (`items/kill`).
- Flora (ciclos): tempo de crescimento em dias (`d`), rendimento por ciclo (`items/cycle`).
- Spawns: densidade por hex/região (`spawns/hex`) e por hora (`spawns/hour`).

### Ecologia Procedural
- Reprodução: `reproduction_rate_percent_per_day`.
- Migração: `migration_rate_per_hour{species}`.
- Predação: `predator_success_percent{species}`.
- Flora: `flora_growth_mm_per_day`, `flora_decay_percent_per_day`.

## Janelas e Limites (Operação)
- Spawns: `spawns/min` por tile/sala com variação por `minutes`.
- Respawn mínimo: `hours` por nó; guard rails por bioma.
- Caps de coleta: `items/week` por jogador/região para raros.
- Eventos sazonais: overlays com `ttl_days`; rate limit `events/min` (LiveOps).
- Backoff de falhas: `seconds` para retries de respawn anômalo; máximo `N`.
- Auditoria: retenção `days` com `correlation_id` em abates/coletas.

### SLOs Iniciais
- `ai_tick_ms_p95 < 20` sob carga nominal.
- `respawn_ttl_minutes_p95` dentro de alvo por bioma.
- `overharvest_index{region}` estabilizado no alvo em `7 days`.
- `rare_drop_ppm` estabilidade ±10% em `30 days` (anti‑drift).

### Métricas e Alertas
- `spawn_rate_per_region{biome}`: `spawns/hour` (monitorar desvios sazonais).
- `respawn_anomaly_count{biome}`: eventos fora de faixa; alertar se > 0 por 15min.
- `overharvest_index{region}`: consumo vs regeneração (`items/day`); acionar tuning se > threshold.
- `rare_drop_ppm{species}`: partes por milhão para ultra raros; revisar se drift.
- `creature_aggression_incidents{region}`: picos fora de contexto; verificar overlays/clima.

## DSLs (Templates)
### SpawnConfig (JSON)
```json
{
  "content_version": "fauna-flora@1.0.0",
  "species_id": "wolf",
  "partition_key": "R-0012",
  "spawns_per_min": 0.8,
  "respawn_ttl_minutes": 12,
  "carrying_capacity_items": 120,
  "season_modifiers": { "winter": { "spawns_per_min": 0.6 } },
  "rare_drop_percent": 1.5,
  "ttl_days": 30,
  "correlation_id": "corr-fauna-001"
}
```

### BehaviorConfig (JSON)
```json
{
  "species_id": "wolf",
  "ai_tick_ms": 5,
  "aggro_radius_m": 12,
  "move_speed_m_s": 5.2,
  "path_budget_ms_per_tick": 1.2,
  "cast_time_ms": 0,
  "cooldown_seconds": 0.5,
  "flee_threshold_percent": 25,
  "enrage_threshold_percent": 10,
  "content_version": "fauna-flora@1.0.0",
  "correlation_id": "corr-ai-001"
}
```

## Dependências
- [Biomas e POIs](./biomes-and-pois.md)
- [Eventos](./events-api.md)
 - [Conteúdo e LiveOps](./content-and-liveops.md)

## Backlog (MVP)
- Tabelas de crescimento por bioma.
- Eventos de colheita/abate e respawn.
- Controladores de respawn e overharvest.
- Validação automática de templates e canary por região.
