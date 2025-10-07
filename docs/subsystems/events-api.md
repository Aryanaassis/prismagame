# API de Eventos

Contrato de eventos que o sistema central consome e emite.

## Objetivo
- Padronizar comunicação entre cliente e servidores.

## Tipos de Evento (exemplos)
- `time_passed`, `move_started`, `move_finished`
- `harvest_started`, `harvest_finished`, `chop_tree`, `plant_tree`
- `build_started`, `build_finished`, `upgrade_performed`
- `craft_started`, `craft_finished`
- `battle_started`, `battle_resolved`
- `inventory_added`, `inventory_removed`
- `market_order_created`, `market_order_executed`

## Mensagens de Tempo Real e Reconexão
- `sync_handshake`: `{ client_id, player_id, app_version, capabilities[] }`
- `sync_state_subscribe`: `{ region_id, from_version? }`
- `sync_state_delta`: `{ region_id, state_version, events[] }`
- `sync_ack`: `{ region_id, last_received_version }`
- `sync_resend_request`: `{ region_id, from_version, to_version? }`
- `command_queue_commit`: `{ client_seq, idempotency_key, command }`

### Semântica
- Entrega pelo menos uma vez; aplicação idempotente pelo servidor.
- Janela de replay configurável (ex.: 30–120s) por partição.
- Drift detection: cliente descarta previsões conflitantes e aplica estado autoritativo.
 - Nota: ver "Campos Opcionais (Meta)" para `ttl_minutes`/`rate_limit_hint` em overlays climáticos e alertas.

### Exemplos JSON
```json
// sync_handshake
{
  "type": "sync_handshake",
  "payload": {
    "client_id": "c-7b9",
    "player_id": "p-123",
    "app_version": "1.0.3",
    "capabilities": ["offline_queue", "delta_replay"]
  },
  "correlation_id": "corr-001"
}

// sync_state_subscribe
{
  "type": "sync_state_subscribe",
  "payload": { "region_id": "r-5f", "from_version": 102 }
}

// sync_state_delta
{
  "type": "sync_state_delta",
  "payload": {
    "region_id": "r-5f",
    "state_version": 110,
    "events": [
      { "type": "move_finished", "actor_id": "p-123", "payload": { "to": "hex-9a" } },
      { "type": "harvest_finished", "actor_id": "p-456", "payload": { "node_id": "n-77" } }
    ]
  }
}

// sync_ack
{
  "type": "sync_ack",
  "payload": { "region_id": "r-5f", "last_received_version": 110 }
}

// sync_resend_request
{
  "type": "sync_resend_request",
  "payload": { "region_id": "r-5f", "from_version": 98, "to_version": 110 }
}

// command_queue_commit
{
  "type": "command_queue_commit",
  "payload": {
    "client_seq": 42,
    "idempotency_key": "idem-42",
    "command": { "type": "move_requested", "payload": { "to": "hex-9a" } }
  }
}
```

## Erros e Códigos
- `ERR_VERSION_WINDOW_EXPIRED`: janela de replay expirou; enviar `sync_state_subscribe` sem `from_version` para snapshot atual.
- `ERR_IDEMPOTENCY_REPLAY`: comando duplicado detectado; ignorado com log.
- `ERR_REGION_NOT_FOUND`: assinatura inválida; verificar `region_id`.

## Notas de Unidades e Limites
- Taxas por tipo: `req/min` para `sync_*` e `command_*` por conexão.
- Tamanho de payload: `KB` por mensagem; lotes em `events/batch` e `KB/batch`.
- Janela de versão: validade de `from_version` em `seconds`; expira com `ERR_VERSION_WINDOW_EXPIRED`.
- Timeout de `ack`: `seconds` até confirmação; após, iniciar `sync_resend_request`.
- Idempotência: `idempotency_ttl_minutes` (minutos) para dedupe; retenção de auditoria em `days`.
- Reenvio: backoff exponencial com base em `seconds`; máximo de tentativas `N`.
- Limites de assinatura: `subscriptions/player` em contagem (`N`); `regions/player` por jogador.
- Rate limit de `sync_resend_request`: `req/min` por conexão.
- Fila cliente: capacidade `items` para `command_queue_commit` offline-first.
- Throughput de fan-out: `events/min` por `region_id` na emissão de `sync_state_delta`.
- `ERR_RATE_LIMITED`: reduzir frequência e aplicar backoff exponencial.

## Travessia Interpartição (Handoff)
- `exit_region`: `{ player_id, from_region_id, edge, position_hint }`
- `enter_region`: `{ player_id, to_region_id, edge, position_final }`
- `handoff_confirm`: `{ player_id, from_region_id, to_region_id, state_version }`

### Exemplos JSON — Clima e Hidrologia
```json
// weather_update (overlay climático sazonal)
{
  "type": "weather_update",
  "payload": {
    "region_id": "r-5f",
    "season_phase": 0.35,
    "temperature_delta": -1.8,
    "precip_delta_mm": 12.0,
    "wind": { "dir_deg": 245, "speed_ms": 6.2 },
    "ttl_minutes": 15,
    "rate_limit_hint": "1/min"
  },
  "correlation_id": "corr-w-002"
}

// flood_alert (estado temporário sem mudar topologia)
{
  "type": "flood_alert",
  "payload": {
    "region_id": "r-5f",
    "river_id": "rv-12",
    "level": "warning",
    "flow_cms": 180.5,
    "affected_hexes": ["hex-9a", "hex-9b"],
    "ttl_minutes": 30,
    "rate_limit_hint": "debounce-5m"
  },
  "correlation_id": "corr-f-007"
}
```

### Semântica (Clima/Hidrologia)
- `weather_update` é overlay; não altera camadas base (elevação/rios).
- `flood_alert` representa estado transitório; expirável por TTL.
- Entrega segue regras de reconexão e deltas (`sync_state_delta`).

### Limites e Unidades (Clima/Hidrologia)
- Unidades:
  - `temperature_delta` em °C; `precip_delta_mm` em mm; `wind.speed_ms` em m/s; `flow_cms` em m³/s.
- Limites recomendados por evento:
  - `temperature_delta ∈ [-10.0, +10.0]` por overlay;
  - `precip_delta_mm ∈ [0, 200]` por atualização;
  - `wind.speed_ms ∈ [0, 40]` com `dir_deg ∈ [0, 360)`;
  - `flow_cms ≥ 0`.
- TTL padrão:
  - `weather_update.ttl = 15 min` (configurável 5–30 min);
  - `flood_alert.ttl = 30 min` com revalidação a cada 5 min.
- Rate limits:
  - `weather_update` no máximo 1/min por região;
  - `flood_alert` no máximo 1/5min por rio/região (debounce).
- Observações:
  - Overlays não podem causar violações de invariantes: não mudam topologia; apenas estados temporários.
 - Exceder limites deve gerar `ERR_RATE_LIMITED` e logs com `correlation_id`.
 - Payload opcional:
   - `ttl_minutes` e `rate_limit_hint` podem ser incluídos nos payloads como sugestão ao cliente/operador.

## Esquema
- `event_id`, `type`, `timestamp`, `actor_id`, `target_id`, `region_id`, `payload`, `idempotency_key`, `correlation_id`.

### Campos Opcionais (Meta)
- `ttl_minutes` (overlay expira após N minutos; não altera base).
- `rate_limit_hint` (sugestão operacional: ex. `1/min`, `debounce-5m`).
 - Unidades e faixas recomendadas:
   - `ttl_minutes`: inteiro positivo; recomenda-se 1–120 minutos para overlays climáticos.
   - `rate_limit_hint`: texto livre com padrões sugeridos (`N/min`, `debounce-Nm`).
 - Observação: meta-campos não participam das validações de invariantes de topologia; apenas guiam cliente/operador.
 
### Meta‑campos Comuns (Globais)
- `content_version` (`x.y.z`): versão do conteúdo/tuning aplicado ao evento.
- `created_at_ms`: timestamp epoch em milissegundos; usado para ordenação e latência.
- `partition_key`: chave de partição primária (ex.: `region_id`), para roteamento.
- `prev_event_id`: causalidade explícita em cadeias (opcional).
- `state_version`: versão autoritativa do estado no momento da emissão.
- `idempotency_ttl_minutes`: janela para dedupe/replay seguro.
- `expires_at`: timestamp absoluto para expiração de estados/claims.
- `source_subsystem`: origem declarada (`economy`, `crafting`, `world_gen`, `security`).
- `audit_retention_days`: recomendação mínima de retenção de logs (≥ 30/90 conforme sensibilidade).

### Unidades e Janelas (Operação)
- Latência alvo por tipo de evento: `events_latency_ms{type}` (p50/p95/p99).
- Rate limits: `req/min` para `sync_*` e `command_*`; `events/min` por `region_id` em fan‑out.
- Janela de replay: validade de `from_version` em `seconds` (erro se expirar).
- `ack_timeout_seconds` e `resend_backoff_seconds` com máximo `N` tentativas.
- Tamanho de payload: `KB` por mensagem; lotes em `events/batch` e `KB/batch`.
- Auditoria: `correlation_id` obrigatório em ações sensíveis; retenção `audit_retention_days`.
 

## Regras
- Idempotência, autorização, validação de invariantes.

## Dependências
- [Sistema Central](../central-system.md)
- [Persistência](./persistence-and-storage.md)