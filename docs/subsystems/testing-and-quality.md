# Testes e Qualidade

Estratégia de validação para manter estabilidade do mundo e sistemas.

## Objetivo
- Garantir correção, performance e segurança.

## Abordagens
- Unit, integração, E2E (Playwright).
- Property-based tests para economia e simulação.
- Load testing (k6/Artillery) e perf tracing.
 - Metamorphic testing: invariantes sob transformações no input procedural.
 - Testes de reconexão e partição de rede com replays e `state_version`.

## Casos de Teste — RNG e Seeds
- Seeds canônicas: `42`, `1337`, `2024`.
- Invariantes: mesmo `world_seed` gera mesmos campos base; deltas não alteram base.
- Namespaces: `H(seed, region|hex, namespace)` gera sequências distintas estáveis.
- Testes de regressão: versionamento de algoritmo exige fixtures atualizadas.

## Testes de Costura (Clima/Hidrologia)
- Objetivo: garantir continuidade entre partições vizinhas para clima e fluxo.
- Setup:
  - Use `world_seed = 42`, `region_id A = "R-0007"`, `region_id B = "R-0008"` adjacentes.
  - Geração base fixa (elevação/rios) e overlays dinâmicos com `season_phase = 0.35`.
- Checks:
  - Diferença de temperatura nas células de borda adjacentes < `ΔT_max = 1.0°C`.
  - Diferença de precipitação < `ΔP_max = 5 mm`.
  - Continuidade de fluxo: `edge_flow_A ≈ edge_flow_B` com erro relativo < 2%.
  - Nenhum ciclo detectado ao unir grafos de rios A∪B.
- Relato:
  - Emitir métricas `seam_inconsistency_count` e falhar caso > 0.
  - Logar `correlation_id` e seeds/versões para reprodutibilidade.

### Exemplo Numérico (Borda A↔B)
- Células de fronteira:
  - A.hex=`hex-A1`: `T=12.4°C`, `P=840mm`, `edge_flow=21.0 m³/s`.
  - B.hex=`hex-B1`: `T=11.7°C`, `P=844mm`, `edge_flow=20.6 m³/s`.
- Validações:
  - `ΔT = 0.7°C ≤ 1.0°C` (ok).
  - `ΔP = 4mm ≤ 5mm` (ok).
  - Erro relativo de fluxo = `|21.0-20.6|/((21.0+20.6)/2) ≈ 1.93% ≤ 2%` (ok).
- Resultado: `seam_inconsistency_count = 0`.

## Validações de Meta‑campos (TTL/Rate Hint)
- Objetivo: garantir que overlays climáticos declarem meta‑campos adequados quando presentes.
- Regras:
  - `ttl_minutes` (opcional) deve ser inteiro positivo; recomendado 1–120 para overlays.
  - `rate_limit_hint` (opcional) deve seguir padrões legíveis (ex.: `1/min`, `debounce-5m`).
  - Meta‑campos não afetam invariantes de topologia (rios/placas), apenas operação/cliente.
  - Métricas: `overlay_ttl_expirations{region}` deve refletir expirados; `overlay_rate_limited_total{region}` deve acompanhar bloqueios por hint.
- Teste sugerido:
  - Emite `weather_update` com `ttl_minutes=15` e `rate_limit_hint="1/min"`.
  - Verifica presença dos campos, faixa válida e que invariantes de costura permanecem satisfeitas.

## Testes de Unidades (Crafting/Economia)
- Crafting:
  - Verificar `Recipe.time` em minutos (`min`) e consumo de `EP` por ação.
  - Simular fila com capacidade (`items/queue`) e taxa (`items/hour`).
- Economia:
  - Validar `tick` de índices em segundos (`s`).
  - Confirmar `frete` em `min/hex` e custo adicional em `coins` por distância.
  - Testar limites de ordens por minuto (`orders/min`) sem afetar invariantes.

## Invariantes
- Conservação de inventário, integridade de ordens, consistência de eventos.

## Notas de Unidades e Janelas (Teste)
- Janelas de execução: `min` por suíte; latência alvo `ms` por caso crítico.
- Seeds: conjunto canônico (`42`, `1337`, `2024`); amostragem `N` por property‑based.
- Carga: `req/min` e `cmds/min`; duração de load test `minutes`.
- Dados de fixture: tamanho `MB`; throughput de leitura `MB/s`.
- Tolerâncias: `ΔT/ΔP/Δflow` conforme clima/hidrologia; `travel_time_adjustment_ratio` em locomoção.
- Alertas de QA: falhas recorrentes por `minutes`; thresholds por `N`.

## Dependências
- [Sistema Central](../central-system.md)
- [API de Eventos](./events-api.md)

## Invariantes do MVP
- Geração determinística por `world_seed` (mesmo seed → mesmo mapa base).
- Idempotência de `move_*`, `harvest_*`, `craft_*` e `inventory_*`.
- Conservação: nenhum item aparece/desaparece sem evento válido.
- Chegada e posição: não existem posições impossíveis (fora de adjacência permitida).