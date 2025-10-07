# Runbook — Publicação Automática de Templates Procedurais

Este runbook descreve o fluxo 100% automatizado de publicação, validação, canary e rollback para templates JSON (Fauna/Flora, Dungeons, Recursos Raros).

## Pré‑requisitos
- Templates válidos: `SpawnConfig`, `BehaviorConfig`, `DungeonLayoutConfig`, `DungeonLootConfig`, `RareDistributionConfig`, `RareRecipeConfig`.
- Meta‑campos: `content_version`, `correlation_id`, `partition_key`, `ttl_*`, `audit_retention_days`.

## Passos
1) Validação local
- Validar schema JSON e unidades; calcular seeds determinísticos.
- Checar guard rails por bioma/tier (densidade, raridade, respawn p95, ai_tick p95).

2) Publicação canary
- Enviar para endpoints de templates com `regions_canary` e `ttl_hours`.
- Confirmar resposta `accepted` e guardar `correlation_id`.

3) Observação
- Monitorar métricas: `spawns_per_minute`, `respawn_ttl_minutes_p95`, `ai_tick_ms_p95`, `dungeon_run_duration_minutes_p95`, `rare_drift_alerts_total`.
- Critérios de sucesso: nenhuma violação de SLO por janela; índices de overharvest estáveis.

4) Expansão
- Aumentar `regions/hour` automaticamente se critérios de sucesso forem atendidos.
- Continuar coleta de métricas e verificação de SLO.

5) Rollback automático
- Disparado ao violar critérios: latência p95, respawn p95, resets de dungeon, drift de raridade.
- Endpoint: `POST /templates/{correlation_id}/rollback`.

## Operação
- Rate limits: `req/min` por endpoint; backoff automático em erros 429/5xx.
- Auditoria: reter logs ≥ `audit_retention_days`; usar `correlation_id` para rastreio completo.

## Alertas
- `template_publish_errors_total` > 0 na janela.
- `template_rollbacks_total` > 0 após expansão.
- Picos em `template_publish_latency_ms_p95` ou `template_payload_kb_p95`.

## Integrações
- Events API Templates: `docs/subsystems/events-api-templates.md`.
- Subsystems: Fauna/Flora, Dungeons, Recursos Raros.