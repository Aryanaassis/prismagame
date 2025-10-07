# Runbook — Tuning de Biomas

Checklist operacional para ajustar thresholds de classificação de biomas sem quebrar invariantes.

## Pré‑checagens
- Confirmar versão de tuning (`biome_tuning_version`) e `correlation_id` da mudança.
- Validar JSON/DSL conforme `docs/subsystems/content-and-liveops.md`.
- Checar seeds canônicas (`42`, `1337`, `2024`) em staging; `seam_inconsistency_count` deve ser 0.
- Garantir que camadas base (elevação/rios) não serão alteradas.

## Ativação (Canary)
- Selecionar `canary_regions` (2–5 regiões) com diversidade de biomas.
- Aplicar tuning com `ttl_days` definido; registrar rollout window.
- Anotar métricas:
  - `weather_updates_total`, `overlay_rate_limited_total`.
  - `hydro_conservation_error_ppm`, `seam_inconsistency_count`.
- Comunicar janelas de impacto aos times (conteúdo/ops).

## Unidades e Janelas (TTL/Canary)
- TTL de overlays de tuning: dias (`ttl_days`) ou minutos (`ttl_minutes`) quando apropriado.
- Janela canary: horas (`h`) por região; mínimo de 24–48h.
- Thresholds de observação: deslocamento < 1 hex; `edge_flow_mismatch_count = 0`.
- Rate limits operacionais durante canary: `overlay events/min` com bursts controlados.

## Monitoramento
- 24–48h de observação: avaliar deslocamento de fronteiras de biomas (<1 hex permitido).
- Verificar taxa de `flood_alerts_active` e ocorrências inesperadas.
- Auditar mercado e fauna/flora em regiões canary.

## Rollback
- Se houver violação (costura, conservação hídrica, conteúdo), reverter tuning imediatamente.
- Limpar overlays expirados (`ttl_minutes`) e confirmar retorno aos thresholds anteriores.
- Registrar incidente com `correlation_id`, causas e ações corretivas.

## Rollout Amplo
- Expandir tuning gradualmente; manter canary ativo como controle.
- Atualizar `biome_tuning_version` e publicar nota em LiveOps.

## Referências
- `docs/subsystems/content-and-liveops.md`
- `docs/subsystems/operations-and-observability.md`
- `docs/subsystems/climate-hydrology-tectonics.md`