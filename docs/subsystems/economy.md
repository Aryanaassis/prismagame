# Economia e Mercado (Player-Driven)

Preços dinâmicos com base em oferta e demanda, mercados regionais e ordens.

## Objetivo
- Incentivar especialização, comércio e logística com preços emergentes.

## Modelo
- Ordens de compra/venda (limit/market), leilão contínuo por região.
- Índices de preço por item e região com suavização exponencial.
- Custos de transação: taxas, frete, risco e tempo.

## Unidades e Taxas
- Moeda: `coins` (unidade base).
- Preço: `coins/item` por template de item.
- Taxas: percentual (`%`) sobre valor transacionado.
- Frete/logística: minutos (`min/hex`) e custo adicional em `coins`.
- Tick de mercado: segundos (`s`) para atualização de índices.

### Meta‑campos Comuns (Globais)
- `content_version`: versão de contrato de mercado (ex.: `market@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `region_id`, `item_id`).
- `expires_at`: expiração ISO8601 (ex.: listagens com TTL).
- `ttl_minutes`/`ttl_hours`: tempo de vida para listagens/ordens.
- `rate_limit_hint`: sugestão (ex.: `"orders/min"`, `"ticks/s"`).
- `source_subsystem`: origem (ex.: `market-engine`).
- `correlation_id`: auditoria e rastreabilidade.
- `audit_retention_days`: retenção mínima recomendada (≥ 90 dias).

## Janelas e Limites (Operação)
- Ordens: `orders/min` por jogador/região; burst control com cooldown em `min`.
- Atualização de índices: `ticks/s` (config) e janela de suavização em `min`.
- Profundidade mínima de livro: `items` e `coins` por preço (anti‑spoofing).
- Circuit breakers: limiar de variação `%` por `min`; freeze `minutes`.
- Auditoria: retenção de trades/logs em `days`; correlação `correlation_id`.

### Notas de Unidades (Detalhamento)
- Preço e impostos: `coins/item`, `tax_rate_percent`, `fee_percent`.
- Logística: `min/hex` e custo adicional em `coins`; risco `tier 1–5`.
- Índices: janela EMA `ema_window_minutes`, `market_tick_seconds`.
- Liquidez e profundidade: `items/price_level`, `coins/price_level`.
- Volatilidade: `volatility_percent` por `minutes`; bandas de controle `%`.
- Circuit breakers: `variation_threshold_percent` por janela `min`; `freeze_minutes`.
- Rate limiting: `orders/min` por jogador e por item; cooldown `minutes`.
- Auditoria e retenção: `audit_retention_days ≥ 90`; `correlation_id` obrigatório.

### Métricas e SLOs
- `orders_total{region,item}` e `orders_rate_limited_total{player}`.
- `trade_value_total_coins{region}` e `tax_collected_total_coins{region}`.
- `orderbook_depth_items{item,price_level}` e `orderbook_depth_coins{item,price_level}`.
- `market_tick_latency_ms_p95` (< 300 ms intra‑região) e `index_update_failures_total`.
- `circuit_breaker_triggers_total{region}` e `freeze_minutes_total{region}`.

## Anti-manipulação
- Limites por actor, detecção de spoofing, circuit-breakers.

## Integrações
- Crafting consome matérias-primas; drops de criaturas alimentam oferta.
- Construção demanda insumos; estradas reduzem custos de logística.

## Dependências
- [Inventário e Crafting](./inventory-crafting.md)
- [Eventos](./events-api.md)
- [Persistência](./persistence-and-storage.md)

## Métricas
- Liquidez por item, volatilidade, profundidade de livro de ordens.

## Backlog (MVP)
- Livro de ordens por item/região.
- Execução atômica de trades via eventos.

## Estado: Pós-MVP
- Para um MVP totalmente procedural e enxuto, o mercado será adiado.
- Foco inicial em recursos, inventário e crafting; preços dinâmicos entram após base sólida.
