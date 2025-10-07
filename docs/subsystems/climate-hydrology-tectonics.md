# Clima, Hidrologia e Tectônica

Objetivo: definir modelos determinísticos e consistentes para clima (atmosfera), hidrologia (ciclo da água, rios e lagos) e tectônica (placas, elevação e falhas), alinhados com a geração procedural e com continuidade entre partições/hexes.

## Princípios
- Determinismo e idempotência: a mesma `world_seed` e versão produzem o mesmo mapa base.
- Continuidade espacial: sem “costuras” perceptíveis nas fronteiras de regiões/partições.
- Estabilidade temporal controlada: variações meteorológicas lentas, sazonais, previsíveis.
- Conservação: balanço hídrico consistente (precipitação − evaporação ≈ escoamento + armazenamento).
- Escalabilidade: camadas em resoluções diferentes; agregação por região/hex.

## Seeds e RNG
- Canonical: ver `docs/subsystems/world-generation.md`.
- Namespaces propostos:
  - `climate_seed = H("climate", world_seed)`
  - `hydrology_seed = H("hydrology", world_seed)`
  - `tectonics_seed = H("tectonics", world_seed)`
- Por região/hex: `region_climate_seed = H("climate", world_seed, region_id)` (similar para hidrologia/tectônica).
- Versões: `world-gen@MAJOR.MINOR.PATCH` devem fixar algoritmos; mudanças em `MINOR/PATCH` não alteram topologia de rios/placas.

## Camadas de Dados
- Altitude/elevação (m): base da tectônica + erosão.
- Temperatura (°C): função de latitude, altitude (lapse rate), continentalidade e ruído.
- Precipitação (mm/ano): orográfica (barlavento/sotavento), monções, correntes oceânicas simplificadas.
- Umidade do solo (%): estoque e recarga; sazonal.
- Escoamento/fluxo (m³/s): acumulado por célula; rede de drenagem.
- Placas tectônicas: `plate_id`, tipo (oceânica/continental), vetores de movimento.
- Falhas/limites: colisão (uplift), subducção, rifte.

## Tectônica (Geração de Elevação)
- Placas via Voronoi sobre `tectonics_seed` (N≈10–30, variável por mundo).
- Vetor de movimento por placa: módulo e direção estáveis (ruído em `tectonics_seed`).
- Uplift em limites de colisão: intensidade ~ produto das velocidades relativas.
- Rift/subdução: redução de altitude e criação de fossas/vales.
- Altitude inicial = base + uplift − subsidência; depois aplica erosão macro (hidro + térmica) para suavizar.
- Classificar células em oceânicas/continentais para ajustar níveis de base e plataformas marítimas.

## Clima (Atmosfera Simplificada)
- Temperatura:
  - Gradiente latitudinal: mais frio em altas latitudes.
  - Lapse rate (aprox.): −6.5 °C por km de altitude.
  - Continentalidade: células longe do mar têm maior amplitude térmica e, em média, mais secas.
  - Ruído suave (PCG/Xoroshiro) para variação regional, respeitando continuidade.
- Vento e pressão (simplificados):
  - Campo de vento derivado de gradiente de temperatura/pressão em baixa resolução.
  - Direções prevalentes por faixa latitudinal; ajustar por barreiras orográficas.
- Precipitação:
  - Transporte de umidade ao longo do vento; condensação ao cruzar elevações (barlavento).
  - Sombra de chuva (sotavento) e desertos subtropicais por subsidência.
  - Padrões sazonais (monções) com fase anual lenta.

## Hidrologia (Rios, Lagos e Bacias)
- Direção de fluxo: apontar para vizinho de menor potencial (altitude ajustada por saturação/obstruções).
- Acumulação (flow accumulation): somar contribuições upstream; define início de rios quando acumulação > limiar.
- Ordenação (Strahler): classificar troncos e tributários; usado em largura visual e relevância.
- Lagos e planícies alagáveis: formar em depressões sem saída; permitir overspill ao atingir cota.
- Continuidade oceânica: garantir que a rede principal tenha saída ao oceano; sem loops.
- Bacias: identificar por traçado de linhas divisórias e somas de precipitação → escoamento.

## Algoritmos e Fórmulas (Sugestões)
- Temperatura:
  - `T_base(lat) = T0 − k_lat * |lat|`
  - `T_alt = T_base − k_alt * altitude_km`
  - `T_final = T_alt + noise_climate(x,y)`
- Precipitação:
  - `P = base_monsoon(lat) + orographic_gain(wind, slope_normal) − rain_shadow(slope_leeward)`
- Fluxo:
  - `dir = argmin_neighbor(potential)`; `accum(cell) = Σ accum(upstream) + local_runoff`
- `runoff ≈ precip − evap − infiltration`

## Unidades e Convenções
- Altitude: metros (`m`).
- Temperatura (`T`): graus Celsius (`°C`).
- Precipitação anual (`P`): milímetros por ano (`mm/ano`).
- Umidade do solo: porcentagem de saturação (`%`).
- Vento: direção em graus (`deg`) e velocidade em metros por segundo (`m/s`).
- Fluxo/Vazão (`flow`): metros cúbicos por segundo (`m³/s`).
- Overlays climáticos em tempo real: `ttl_minutes` (minutos) e hints de frequência (`rate_limit_hint`).

### Meta‑campos Comuns (Globais)
- `content_version`: versão do conteúdo/classe de overlay (ex.: `weather@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `region_id`).
- `prev_event_id`: referência para encadeamento/consistência quando aplicável.
- `expires_at`: carimbo de expiração ISO8601 derivado de `ttl_minutes`.
- `ttl_minutes`: tempo de vida do overlay/alerta.
- `rate_limit_hint`: sugestão de limite operacional (ex.: `"1/min"`, `"debounce-5m"`).
- `source_subsystem`: origem (ex.: `climate-engine`, `hydro-engine`).
- `correlation_id`: ID para auditoria e rastreabilidade cruzada.
- `audit_retention_days`: política de retenção mínima recomendada (≥ 30 dias).

### Unidades e Nomes Padronizados
- Temperatura média: `temperature_c` (`°C`).
- Delta de temperatura: `temperature_delta_c` (`°C`).
- Precipitação base: `precip_mm_per_year` (`mm/ano`).
- Delta de precipitação: `precip_delta_mm` (`mm`).
- Vento: `wind_speed_ms` (`m/s`) e `wind_dir_deg` (`deg`).
- Vazão de rios: `flow_m3_per_s` (`m³/s`).
- Fase sazonal: `season_phase ∈ [0,1]` (fração do ciclo).
- Handshake de borda: `edge_handshake_interval_minutes` (`min`).
- Tolerâncias de costura: `delta_T_c`, `delta_precip_mm`, `delta_flow_m3_per_s`.

## Frequência de Simulação
- Mapas base (tectônica, altitude, rede de rios) são gerados offline (determinísticos) por `world_seed` e versão.
- Clima dinâmico (temperatura/precipitação/vento) varia sazonalmente (período ~30–90 dias no tempo de jogo).
- Umidade do solo e cheia de rios ajustam diariamente; eventos extremos são raros e monitorados.
- Regras de atualização em tempo real nunca alteram topologia de rios/placas, apenas intensidades (vazão, inundação).

## Continuidade entre Partições
- Bordas com “ghost cells” (células de halo) para cálculo de vento/fluxo na fronteira.
- Handshake de borda: exportar/consumir valores agregados (`edge_flow`, `edge_wind`) conforme `docs/subsystems/real-time-and-sync.md`.
- Testes de costura: diferença máxima tolerada de temperatura/precipitação/fluxo entre células adjacentes de partições distintas.

## Biomas e Interações
- Biomas (ver `docs/subsystems/biomes-and-pois.md`): classificados por `T_final`, `P`, altitude e distância ao mar.
- Fauna/flora (`docs/subsystems/fauna-flora-creatures.md`): densidade e tipos seguem biomas e proximidade de água.
- Assentamentos (`docs/subsystems/building-and-settlements.md`): evitar zonas de inundação/pântano; priorizar fontes hídricas.
- Recursos raros (`docs/subsystems/rare-resources.md`): veios próximos a falhas, vulcões e zonas metamórficas.
- Dungeons (`docs/subsystems/dungeons-procedural.md`): karst (cársticas), vulcânicas e glaciares baseadas no terreno.

## Observabilidade e SLOs
- Métricas:
  - `worldgen_climate_ms`, `worldgen_hydro_ms`, `worldgen_tectonics_ms` (tempo de geração).
  - `hydro_conservation_error_ppm` (erro de balanço hídrico).
  - `river_segments_total`, `closed_basins_total`, `seam_inconsistency_count`.
- SLOs iniciais:
  - Geração p95 < 2s por região para cada camada principal.
  - Erro de conservação hídrica < 50 ppm.
  - Inconsistências de costura = 0 em regressão.

## Testes e Invariantes
- Invariantes:
  - Nenhum ciclo na rede de rios; toda bacia tem sumidouro (oceano/lago fechado registrado).
  - Temperatura decresce com altitude em média (lapse rate).
  - Precipitação maior em barlavento de cadeias montanhosas que em sotavento.
  - Continuidade de fluxo nas fronteiras: diferenças < limiar.
- Seeds canônicas (exemplos):
  - `world_seed = 42`, `climate_seed = H("climate", 42)`, `region_id = "R-0007"`.
  - Validar bacias, rede, biomas esperados em 3 latitudes.
- Testes:
  - Property-based (fluxo sem ciclos, monotonicidade de potencial).
  - Metamórficos (pequenas alterações de ruído não mudam topologia de rios/placas).
  - Regressão por versão (fixar outputs chave por seeds canônicas).

## Integração com Eventos
- Eventos de clima: `weather_update{region, season_phase, temp_delta, precip_delta}` para camadas dinâmicas.
- Alerta de cheia: `flood_alert{region, river_id, level}`; não altera topologia, apenas estados temporários.
- Handshake de borda: ver `docs/subsystems/events-api.md` para `sync_state_delta` com overlays climáticos.

## Notas de Implementação
- Preferir PCG/Xoroshiro para ruídos multi-escala; fixar escala por camada.
- Pré-computar mapas em tiles com cache persistente (`docs/subsystems/persistence-and-storage.md`).
- Indexar por `region_id` e `hex_id`; evitar recalcular vizinhos em tempo real.
- Expor APIs somente de leitura para camadas base; overlays climáticos com TTL curto.

## Referências
- `docs/subsystems/world-generation.md`
- `docs/subsystems/biomes-and-pois.md`
- `docs/subsystems/real-time-and-sync.md`
- `docs/subsystems/events-api.md`
- `docs/subsystems/testing-and-quality.md`

Camadas físicas para biomas, rios e relevo verossímeis.

## Objetivo
- Tornar o mundo coerente e dinâmico com clima e geografia simulada.

## Tectônica
- Placas com bordas e movimentos determinísticos por seed.
- Elevação derivada (montanhas/vales); falhas e alinhamentos de cadeias.

## Hidrologia
- Bacias hidrográficas; geração de rios por gradiente de elevação e fluxo acumulado.
- Lagos e pântanos por depressões; deltas em costa.

## Clima e Estações
- Campos de temperatura/umidade por latitude, altitude e oceanicidade.
- Estações: variação sazonal de respawn, mobilidade e riscos ambientais.

## Unidades e Limites
- Temperatura: graus Celsius (`°C`); deltas de curto prazo em `°C`.
- Precipitação: milímetros por ano (`mm/ano`) base; deltas operacionais (`precip_delta_mm`) em `mm`.
- Vento: direção (`deg`) e velocidade (`m/s`).
- Vazão de rios: `m³/s`; continuidade de fluxo nas bordas com tolerância baixa.
- Overlays: `ttl_minutes` e `rate_limit_hint` para operações em tempo real.

### Notas de Unidades (Detalhamento)
- `temperature_delta` em `°C` com faixa operacional recomendada `[-10.0, +10.0]` por overlay.
- `precip_delta_mm` em `mm` com faixa `0–200` por atualização sazonal.
- `wind.speed_ms` em `m/s` com `0–40`; `wind.dir_deg ∈ [0, 360)`.
- `flow_cms` em `m³/s` com `≥ 0`; valores agregados por `region_id` em janelas de `min`.
- `season_phase` em `0..1` (fração do ciclo sazonal); ciclo típico `w` (4–13 semanas no tempo de jogo).

### Janelas e Limites (Operação)
- Overlays climáticos (`weather_update`):
  - TTL padrão `ttl_minutes = 15` (configurável `5–30 min`).
  - Frequência alvo `overlay events/min` por partição (`region_id`); bursts controlados.
  - Hint de limite: `rate_limit_hint = "1/min"` (ajustar por temporada).
- Alertas de cheia (`flood_alert`):
  - TTL padrão `ttl_minutes = 30`; revalidação a cada `5 min`.
  - Hint de limite: `rate_limit_hint = "debounce-5m"` para evitar flapping.
- Handshake de bordas:
  - Intervalo de exportação/consumo de borda `edge_handshake_interval_minutes = 1–5`.
  - Guard rails de costura: `delta_T_c ≤ 0.5`, `delta_precip_mm ≤ 5`, `delta_flow_m3_per_s ≤ 0.5` entre partições.
- Sazonalidade:
  - `season_phase` avança em janelas de `hours` agregadas; ciclo total em `days`/`w`.
  - Overlays sazonais devem respeitar conservação hídrica agregada por bacia.
- Conservação e continuidade:
  - `hydro_conservation_error_ppm < 50` (SLO); acionar alerta operacional ao exceder por `15 min`.
  - `seam_inconsistency_count = 0`; discrepâncias acionam teste de costura.
- Observabilidade (taxas):
  - `weather_updates_total{region}`; `overlay_rate_limited_total{region}` (esperado `= 0`).
  - `overlay_ttl_expirations{region}` monitorado por janela `min`.
- Auditoria e retenção:
  - `correlation_id` obrigatório em overlays/alertas; versão de conteúdo `content@x.y.z` quando aplicável.
  - Retenção de auditoria `days` (recomendado `≥ 30 d`).

## Integrações
- Biomas, POIs, Fauna/Flora, Mapas e Locomoção.

## Dependências
- [Geração Procedural](./world-generation.md)
- [Fauna/Flora](./fauna-flora-creatures.md)