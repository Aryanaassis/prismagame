# Operações e Observabilidade

Garantir visibilidade, confiabilidade e respostas rápidas no mundo procedural.

## Objetivo
- Monitorar SCUE e subsistemas com métricas, logs e traces padronizados.

## Observabilidade
- OpenTelemetry: instrumentação em SCUE, workers e API.
- Métricas: latência por evento, backlog por partição, taxa de rejeição, tempo por tick.
- Logs estruturados: `correlation_id`, `event_id`, `region_id`, nível e contexto.
- Traces distribuídos: pipeline de eventos, aplicação de deltas e projeções.

## Métricas (nomenclatura recomendada)
- `events_latency_ms{type,partition}` (p50/p95/p99)
- `events_backlog{partition}` (count)
- `events_reject_rate{type}` (ratio)
- `tick_duration_ms{partition}` (p95)
- `snapshot_duration_ms{partition}`; `snapshot_failures_total`
- `compaction_ops_total{partition}`; `compaction_bytes_saved`
- `rt_reconnects_total{region}`; `rt_resends_total{region}`
- `dlq_size{partition}`; `dlq_reprocessed_total`

### Meta‑campos Comuns (Globais)
- `content_version`: versão de contrato/observabilidade (ex.: `ops@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `region_id`, `partition_id`).
- `expires_at`: expiração ISO8601 (quando aplicável a janelas efêmeras).
- `ttl_minutes`/`ttl_hours`: tempos de vida para janelas/overlays de painel.
- `rate_limit_hint`: sugestão (ex.: `"events/min"`).
- `source_subsystem`: origem (ex.: `ops-gateway`).
- `correlation_id`: auditoria e rastreabilidade.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

## SLOs (iniciais)
- Latência p95 de `move_*` < 250ms; `harvest_*` < 400ms.
- Backlog por partição < 1k eventos por > 5min.
- Falhas de snapshot/compaction < 0.1%/dia.
- Taxa de erro global < 1% em 15min.

### Janelas e Unidades de SLO
- Latência: `events_latency_ms_p95` por tipo e partição `min`.
- Backlog: `events_backlog` com janela de observação `5–15 min`.
- Erros: `error_rate_percent` agregado por `15 min`.

## Painéis
- Visão por partição: backlog, latência, erros, DLQ.
- Tempo real: reconexões, resends, versões de estado entregues.
- Persistência: snapshots, compactions, bytes salvos e duração.

## SLOs e Alertas
- SLOs: latência p95 de eventos críticos, backlog máximo por partição, taxa de erro < 1%.
- Alertas: violação de SLOs, aumento súbito de DLQ, falhas de snapshot/compaction.

## Notas de Unidades e Janelas (Operação)
- Latência: `ms` por tipo de evento; agregação por janelas `min` (5/15min).
- Backlog: `items/partition`; crescimento `items/min`; thresholds por `N` e `minutes`.
- DLQ: `events/min`; alerta se `> 0` por `3 min`; retenção `days`.
- Snapshots: `snapshot_duration_ms` p95; idade em `d`; tamanho `MB/GB`.
- Compaction: janela `min`; `compaction_ops/min`; `compaction_bytes_saved_MB`.
- Tempo real: `req/min`, `cmds/min`; reconexões por `min`; `ack_timeout_seconds`, `resend_backoff_seconds`.
- Overlays (clima): `overlay events/min`; `ttl_minutes`; costura com `ΔT/ΔP/Δflow` limites por partição.
- Locomoção: `travel_time_adjustment_ratio`; janelas de observação `min`; alertas em `15 min`.
- Auditoria: `correlation_id` obrigatório em incidentes/rollbacks; retenção `≥ 30 days`.

## Runbooks
- Backlog elevado: escala consumidores, aplica backpressure e investiga partições.
- DLQ: auditoria, correção de invariantes e reprocessamento seguro.
- Snapshot falhou: reexecutar com locks, verificar storage tier, restaurar último válido.

## Resiliência
- Circuit breakers em consumidores; retries exponenciais com limites.
- Chaos engineering em ambientes de staging; testes de partição/reconexão.

## Métricas de Overlays (Clima/Hidrologia)
- `weather_updates_total{region}`: contagem de overlays aplicados.
- `overlay_ttl_expirations{region}`: expirados por TTL; observar backlog.
- `overlay_rate_limited_total{region}`: eventos bloqueados por rate limit.
- `flood_alerts_active{region}`: cheias ativas; acompanhar duração média.
- `edge_flow_mismatch_count{region}`: discrepâncias de costura detectadas.

## Métricas de Locomoção
- `travel_time_base_minutes_sum{region}`: soma de minutos calculados sem modificadores.
- `travel_time_adjusted_minutes_sum{region}`: soma com estrada/terreno/clima aplicados.
- `travel_time_adjusted_by_climate_total{region}`: contagem de viagens impactadas por overlays climáticos.
- `travel_time_adjustment_ratio{region}`: `adjusted/base` agregado (monitorar desvios sazonais).

## Alertas (Locomoção)
- `travel_time_adjustment_ratio` > 1.3 por 15min → investigar tuning/clima.
- Divergência súbita entre `base` e `adjusted` sem mudanças de estrada → revisar dados de overlay.

## Alertas (Overlays)
- `weather_updates_total` acima de baseline por 15min → investigar origem (tuning/evento sazonal).
- `overlay_rate_limited_total` > 0 por 5min → revisar limites e backpressure.
- `flood_alerts_active` crescendo com duração média > 30min → verificar anomalias e dados de precipitação.
- `edge_flow_mismatch_count` > 0 → acionar teste de costura e inspeção de fronteiras.

## Dependências
- [Sistema Central](../central-system.md)
- [Persistência](./persistence-and-storage.md)
- [Tempo Real](./real-time-and-sync.md)
