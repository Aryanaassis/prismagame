# Mapas e Locomoção

World Map (hexágonos) e Region Map (quadrados). Barra de progresso indica tempo de viagem.

## Objetivo
- Navegação clara e determinística com custos visíveis para o jogador.

## Locomoção
- Tempo de viagem = distância + fatores (terreno, clima, estrada).
- Progresso client-side visual, confirmado por evento server-side.

## Unidades e Custos
- Distância (World Map): número de passos entre hex (adjacência de 6).
- Custo base por hex: 2 minutos (`min`) para um hexágono de planície (160m a ~5km/h).
- Modificadores de Terreno:
  - Planície: 2.0 min/hex (base)
  - Floresta: 3.0 min/hex (+50%)
  - Montanha: 4.0 min/hex (+100%)
  - Água: Intransponível.
  - Estrada: redução percentual (ex.: −20%).
- Modificadores de Clima (overlay): `temperature_delta` e `precip_delta_mm` mapeiam para ajuste de tempo em minutos (curto prazo), sem alterar topologia.
- Barra de progresso: exibe tempo restante em minutos.

## Exemplos Numéricos
- Base: 5 hex de planície → `5 * 2 min/hex = 10 min`.
- Com estrada (−20%): `10 min * 0.8 = 8 min`.
- Floresta (3 hex) e Planície (2 hex): `(3 * 3) + (2 * 2) = 13 min`.
- Clima (+10% por precipitação): `13 min * 1.1 ≈ 14.3 min`.
- `travel_time_adjustment_ratio = adjusted/base` (ver Observabilidade).

## Notas de Unidades (Movimento)
- Tempo base por passo: `min/hex` (World Map) e `min/tile` (Region Map).
- Modificadores: fatores multiplicativos (`ratio`) aplicados por estrada/terreno/clima.
- Energia de viagem: `EP/hex` ou `EP/min` quando aplicável a stamina.
- Ajuste por clima: `temperature_delta (°C)`, `precip_delta_mm (mm)` → mapeados para `ratio`.
- Métrica chave: `travel_time_adjustment_ratio = adjusted/base` (agregado em `min`).

### Velocidades e Custos
- Velocidade base: `tiles/min` (Region) e `hex/min` (World).
- Custo energético: `EP/hex` e `EP/tile`; recuperação `EP/min` parado.
- Custos de terreno: `cost_ratio` por tipo (estrada, floresta, montanha, rio).
- Custos climáticos: mapeamento de `ΔT/ΔP` para `ratio` com limites por bioma.
- Limites de path: `max_path_hex` por requisição e `max_path_minutes` por viagem.

## Janelas e Limites (Operação)
- `move_request` (API de Eventos):
  - Rate limit: `req/min` por jogador (definir baseline por fase do jogo).
  - Comprimento máximo de path por requisição: `hex` (ex.: `≤ 12 hex`).
  - `ack_timeout_seconds` (confirmação server-side) com `resend_backoff_seconds` e `N` tentativas.
- Atualizações de progresso (cliente):
  - `progress_updates/min` com jitter tolerado em `ms`.
  - Latência alvo de renderização: `ms` por tick de barra.
- Cooldowns operacionais:
  - `cooldown_between_moves_seconds` para evitar spam de requisições.
  - Janela de reconexão com reaplicação de progresso: `minutes` (compatível com `sync_state_delta`).
- Guard rails de tuning/clima:
  - Investigar se `travel_time_adjustment_ratio > 1.3` por `15 min` (ver Operações).
  - Alinhamento com overlays climáticos (`ttl_minutes` e `rate_limit_hint`).
- Auditoria:
  - `correlation_id` em eventos de locomoção; retenção `days`.

### Métricas
- `travel_time_base_minutes_sum{region}` e `travel_time_adjusted_minutes_sum{region}`.
- `travel_time_adjustment_ratio{region}` (agregado); alertas conforme Operações.
- `move_request_rate{player}`: `req/min`; revisar picos e flapping.

## Coordenadas e Pathfinding
- Coordenadas canônicas: axial (q,r) com conversão para cubo (x,y,z).
- Adjacência: 6 vizinhos por hex; custos base e modificadores (estrada/terreno/clima).
- Heurística: distância hex (chebyshev em cubo) e penalidades por risco.
- Region Map: grid quadrado com 4/8 vizinhos; custos locais por tile.

## Estradas e Modificações
- Players constroem estradas que reduzem tempo e custo.
- Persistidas como deltas na região.

## Dependências
- [Geração Procedural](../../../docs/subsystems/world-generation.md)
- [Tempo Real](../../../docs/subsystems/real-time-and-sync.md)
- [Eventos](../../../docs/subsystems/events-api.md)

## Backlog (MVP)
- Pathfinding simples entre hex adjacentes.
- Barra de progresso e confirmação de chegada.
