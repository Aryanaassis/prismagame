# Conteúdo e LiveOps

Pipeline de conteúdo procedural/curado, versionamento e eventos sazonais.

## Meta‑campos Comuns (Globais)
- `content_version`: versão do pacote de conteúdo (ex.: `content@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: partição operacional (ex.: `region_id`/`faction_id`).
- `expires_at`: expiração ISO8601 (para flags/overlays efêmeros).
- `ttl_minutes`: TTL curto para overlays e flags.
- `ttl_days`: TTL sazonal para eventos e tunings.
- `rate_limit_hint`: sugestão (ex.: `events/min`).
- `source_subsystem`: origem (`liveops`, `content-pipeline`).
- `correlation_id`: correlação para auditoria/rollback.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

## Objetivo
- Iterar conteúdo sem quebrar estados e manter retenção saudável.

## Pipeline
- DSL/JSON para POIs, receitas, criaturas e dungeons.
- Versionamento com migrações; band-aids compatíveis; testes automáticos.

## LiveOps
- Eventos sazonais, metas semanais, recompensas limitadas por esforço.
- Rotação de raridades e condições ambientais (temporadas).

### Métricas e Unidades Padronizadas
- Ativações: `liveops_activations_total{partition}`.
- Rollbacks: `liveops_rollbacks_total{partition}`.
- Latência de ativação: `liveops_activation_latency_ms_p95`.
- Progresso de canary: `liveops_canary_progress_percent{region}`.
- Flags expiradas: `liveops_overlay_expirations_total`.
- Erros de rollout: `liveops_rollout_errors_total{type}`.
- Taxa de expansão: `liveops_regions_per_hour`.
- Janelas: usar `minutes`, `hours`, `days` conforme tipo de operação.

## Ferramentas
- Painéis de ativação de eventos; flags por região e facção.

## Guia de Migração Procedural
- Versionamento semântico da geração: `world-gen@MAJOR.MINOR.PATCH`.
- Compatibilidade: manter projeções/deltas estáveis; a base gerada por seed é imutável.
- Estratégias de rollout:
  - Canary por regiões/hex: ativar nova versão em pequeno subconjunto.
  - Dual-run: comparar campos (`elevation`, `moisture`, `temperature`) entre versões.
  - Freeze: impedir mudanças em regiões ativas durante migração crítica.
- Migrações de conteúdo:
  - DSL versionado e migrações com validação automática.
  - Reprocessamento seguro: aplicar apenas em conteúdos curados, não em base procedural.
- Testes e validação:
  - Seeds canônicas (`42`, `1337`, `2024`); invariantes checados em CI.
  - Metamorphic testing para garantir consistência sob alterações controladas.

## Unidades Operacionais (LiveOps)
- Janela de evento: `days` (duração) e horários em `hours` por região/facção.
- Canary: janela em `hours`; taxa de expansão `regions/hour`.
- Rate limit de ativação: `events/min` por partição (`region_id`).
- TTL de flags/overlays: `ttl_minutes` (curto) e `ttl_days` (sazonal).
- Rotação de raridades: `%` por bioma/item; limites de variação por `week`.
- Schedules: janelas de `hours` e guarda-chuvas de rollback `minutes`.
- Versão de conteúdo: `content@x.y.z`; compatibilidade forward-only para curados.
- Métricas: `liveops_activations_total`, `liveops_rollbacks_total`, `liveops_canary_progress{region}`.

### SLOs Iniciais
- `liveops_activation_latency_ms_p95 < 250` durante janelas de ativação.
- `liveops_rollout_errors_total` = 0 por `1h` após cada etapa de canary.
- `liveops_overlay_expirations_total` esperado dentro do `ttl_days` planejado (variação ±5%).

## Tuning de Biomas (Operacional)
- Objetivo: ajustar thresholds de classificação de biomas sem alterar camadas base.
- Princípios:
  - Range-limited: tuning não pode mover fronteiras > 1 hex por ciclo sazonal.
  - Reversibilidade: mudanças devem ter rollback simples.
  - Canary: aplicar por subconjunto de regiões antes do rollout amplo.
- DSL de tuning (exemplo):
```json
{
  "biome_tuning_version": "1.0.0",
  "thresholds": {
    "desert": { "P_max": 260, "T_min": 17 },
    "taiga": { "T_min": -12, "T_max": 6, "P_min": 280, "P_max": 820 },
    "temperate_forest": { "T_min": 4, "T_max": 19, "P_min": 650, "P_max": 1600 }
  },
  "seasonal_modifiers": {
    "summer": { "P_scale": 0.95 },
    "winter": { "T_shift": -1.0 }
  },
  "canary_regions": ["R-0007", "R-0012"],
  "ttl_days": 30
}
```
 - Unidades: `P` em mm/ano; `T` em °C; `ttl_days` em dias.
- Template por Região (overlay de tuning)
```json
{
  "region_id": "R-0007",
  "biome_tuning_version": "1.0.0",
  "threshold_overrides": {
    "desert": { "P_max": 255 },
    "temperate_forest": { "P_min": 700, "P_max": 1550 }
  },
  "seasonal_modifiers": { "summer": { "P_scale": 0.97 } },
  "ttl_days": 14,
  "correlation_id": "corr-bio-001"
}
```
- Guard rails:
  - Validar contra `seam_inconsistency_count` e `hydro_conservation_error_ppm`.
  - Não alterar `world_seed`/camadas base; apenas mapeamento de classificação.
  - Fixar versões e logs com `correlation_id` para auditoria.

## Dependências
- [Testes e Qualidade](./testing-and-quality.md)
- [Biomas e POIs](./biomes-and-pois.md)