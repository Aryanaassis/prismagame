# Persistência e Armazenamento

Modelagem de dados e estratégias para um mundo infinito e mutável.

## Objetivo
- Garantir estado consistente, consulta performática e escalabilidade.

## Tecnologias (proposta)
- PostgreSQL para dados relacionais (players, itens, ordens, receitas).
- Redis para fila/eventos e caches quentes.
- Object storage para snapshots e regiões (chunks/deltas).

## Estratégias
- Event-sourcing com projeções para consultas.
- Particionamento por `region_id` e sharding por carga.
- Índices por consultas críticas (mercado, inventário, posição).

## Snapshots e Compaction
- Snapshots por idade/tamanho; rotação e retenção configuráveis.
- Compaction de `state_deltas` por janela e limiar de alterações.
- Tiered storage: quente (recentes), morno (snapshots), frio (arquivos históricos).
- GC: limpeza de deltas obsoletos, verificação de integridade e auditoria.

## Unidades e Retenções
- Idade de snapshot: dias (`d`) e tamanho em `MB/GB`.
- Janela de compaction: minutos (`min`) e mínimo de alterações (`N`).
- Tier quente: retenção em horas (`h`); tier morno: dias (`d`); tier frio: semanas (`w`).
- TTL de deltas obsoletos: dias (`d`), com GC em janelas de horas (`h`).
- Tamanho máximo de chunk: `MB` por região para controle de I/O.

### Meta‑campos Comuns (Globais)
- `content_version`: versão de esquema/política (ex.: `storage@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `region_id`, `partition_id`).
- `expires_at`: expiração ISO8601 (ex.: TTLs de deltas/snapshots).
- `ttl_hours`/`ttl_days`/`ttl_weeks`: tempos de vida conforme tier/artefato.
- `rate_limit_hint`: sugestão (ex.: `"ops/min"`, `"MB/s"`).
- `source_subsystem`: origem (ex.: `storage-engine`).
- `correlation_id`: auditoria e rastreabilidade.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

### Notas de Unidades (Detalhamento)
- Snapshots: `snapshot_interval_hours`, `snapshot_duration_ms`, `snapshot_size_MB`.
- Compaction: `compaction_window_min`, `compaction_min_changes_N`, `compaction_bytes_saved_MB`.
- Throughput: `read_MB_s`, `write_MB_s` (orçamentos por partição/worker).
- DLQ/Projeções: retenção `days`; backlogs em `items/partition`.
- Tiers de storage: `hot_tier_retention_hours`, `warm_tier_retention_days`, `cold_tier_retention_weeks`.

### Janelas e Limites (Operação)
- Snapshots:
  - Idade alvo `snapshot_interval_hours` com SLO de `snapshot_duration_ms` p95.
  - Concurrency: `max_concurrent_snapshots_per_partition = N` (evitar contenção de I/O).
  - Alertas: `snapshot_failures_total` e duração acima de baseline por `15 min`.
- Compaction:
  - Janela `compaction_window_min`; mínimo `compaction_min_changes_N` para acionar.
  - Limites: bytes por operação `MB` e taxa `ops/min` por partição.
- GC/Retenção:
  - TTL de deltas obsoletos em `days`; executar GC por janelas `h`.
  - Auditoria: `correlation_id` em operações críticas; retenção `≥ 30 days`.
- I/O e Tamanho:
  - Tamanho máximo por chunk de região `MB`; budget de `read/write MB/s` por worker.
  - Pausas/backpressure se exceder budget por `minutes`.

### Métricas e SLOs
- `snapshot_duration_ms_p95` e `snapshot_failures_total{partition}`.
- `compaction_ops_total{partition}` e `compaction_bytes_saved_MB_total`.
- `gc_runs_total{partition}` e `dlq_items_total{partition}`.
- `io_read_MB_s_budget_breaches_total{worker}` e `io_write_MB_s_budget_breaches_total{worker}`.

## Backups e DR
- Snapshots periódicos e reprocessamento de eventos.

## Dependências
- [Sistema Central](../central-system.md)
- [Eventos](./events-api.md)
