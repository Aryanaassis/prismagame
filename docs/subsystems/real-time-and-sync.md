# Sincronização em Tempo Real

Entrega de atualizações e estado consistente entre cliente e servidor.

## Objetivo
- Baixa latência e previsibilidade dos estados críticos.

## Tecnologias
- WebSockets (Socket.IO/Pusher) para eventos em tempo real.
- SSE como fallback; reconciliação por eventos idempotentes.

## Padrões
- Server-authoritative; cliente exibe previsão e confirmações.
- Versionamento de estado e resolução de conflitos.

## Protocolo de Reconexão
- `state_version` incremental por partição e por jogador.
- Replay de eventos por janela (ex.: 30–120s) com `from_version`.
- `ack`/`resend`: confirmação de entrega; reenvio com backoff exponencial.
- Fila local (offline-first) para comandos; validação/idempotência no servidor.
- Detecção de drift: reconciliação determinística, queda de previsões inválidas.

## Unidades e Janelas
- `state_version`: inteiro incremental.
- Janela de replay: segundos (`s`).
- Overlays climáticos: `ttl_minutes` em minutos; `rate_limit_hint` com padrões (`N/min`, `debounce-Nm`).
- Observação: deltas de overlays não alteram camadas base; afetam apenas estados temporários.

### Meta‑campos Comuns (Globais)
- `content_version`: versão do conteúdo/contrato (ex.: `sync@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `region_id`, `player_id`).
- `prev_event_id`: encadeamento/consistência de eventos.
- `expires_at`: carimbo de expiração ISO8601 (quando aplicável).
- `ttl_minutes`: tempo de vida de mensagens efêmeras/overlays.
- `rate_limit_hint`: sugestão de limite operacional (`"req/min"`, `"events/min"`).
- `source_subsystem`: origem (ex.: `sync-gateway`).
- `correlation_id`: auditoria e rastreabilidade.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

### Detalhes Operacionais
- `ping_interval_seconds`: intervalo de ping/heartbeat (`seconds`); jitter tolerado em `ms`.
- `ack_timeout_seconds`: tempo até confirmação de entrega (`seconds`).
- `resend_window_seconds`: janela máxima para reenvio (`seconds`).
- `resend_backoff_seconds`: base de backoff exponencial (`seconds`); tentativas máximas `N`.
- `req_per_minute`: limite de requisições por conexão; `cmds_per_minute` por jogador.
- `max_inflight_commands`: máximo de comandos em voo (`N`).
- `queue_capacity_items`: capacidade da fila offline por jogador (`items`).
- `payload_size_kb`: tamanho do payload por mensagem (`KB`); compressão acima de `compress_threshold_kb`.
- `subscriptions_per_player`: assinaturas simultâneas (`N`); `regions_per_player` limites por regiões.
- `idle_timeout_minutes`: desconexão por ociosidade (`minutes`).
- `events_per_minute`: fan-out por `region_id` (`events/min`).
- `clock_skew_seconds`: desvio de relógio aceito para versões/expiradores (`seconds`).

### Métricas e Alertas
- `replay_window_exhaustions_total{region}`: replays que excederam janela configurada.
- `ack_timeouts_total{region}`: número de timeouts de confirmação.
- `resend_attempts_total{region}` e `resend_failures_total{region}`.
- `rate_limited_messages_total{region}`: mensagens bloqueadas por rate limit.
- `fanout_backpressure_active{region}`: indicador binário de pressão de fan-out.

### SLOs Iniciais
- Latência p95 de entrega < `200 ms` em mesma região.
- Taxa de perda (após reenvio) < `0.1%`.
- Timeouts de `ack` por conexão < `1/min` (pico) com estabilidade.

## Dependências
- [Sistema Central](../central-system.md)
- [API de Eventos](./events-api.md)
