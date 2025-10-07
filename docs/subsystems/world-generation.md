# Geração Procedural e Mapas

Define como o mundo é gerado: World Map (hexágonos) e Region Map (quadrados).

## Meta‑campos Comuns (Globais)
- `content_version`: versão do pacote/algoritmo (ex.: `world-gen@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: partição operacional (ex.: `region_id`).
- `expires_at`: expiração ISO8601 (para overlays climáticos/temporais).
- `ttl_minutes`: TTL curto para overlays efêmeros.
- `ttl_hours`: TTL médio para observações/canaries.
- `ttl_days`: TTL sazonal para ajustes de bioma e eventos.
- `rate_limit_hint`: sugestão (ex.: `regions/min`, `tiles/min`).
- `source_subsystem`: origem (`worldgen`, `climate`, `hydrology`).
- `correlation_id`: correlação para auditoria/rollback.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

## Objetivo
- Mundo persistente, virtualmente infinito, com biomas, POIs e recursos.

## Biomas por Tile (World Map)
- Perlin/Simplex noise por `world_seed` para distribuição de biomas.
- Cada hex: `biome`, `elevation`, `moisture`, `temperature`.

## Region Map (Quadrados)
- Geração sob demanda ao entrar na região.
- Tiles: natureza (floresta, montanha, rio, lago), POIs ocasionais, cabana de NPC.
- Probabilidades dependentes do bioma do hex pai.

## POIs
- Templatizados por bioma; raridade variável; dungeons e pontos de interesse.

## Persistência
- Armazena apenas deltas (modificações dos players) e snapshots.

## Escalabilidade
- Particionamento por `region_id`; streaming incremental.

## Dependências
- [Biomas e POIs](./biomes-and-pois.md)
- [Persistência e Armazenamento](./persistence-and-storage.md)
- [Mapas e Locomoção](./map-and-movement.md)
 - [Clima, Hidrologia e Tectônica](./climate-hydrology-tectonics.md)

## Backlog (MVP)
- Definir seeds e ruídos.
- Implementar geração de bioma por hex.
- Geração de region tiles on-demand.

## Referências
- Veja [Sistema Central](../central-system.md) para integração de eventos.

## RNG e Seeds Canônicos
- RNG: PCG/Xoroshiro com implementação única no repositório.
- Namespaces de seed por subsistema: `world`, `climate`, `hydrology`, `fauna`, `poi`.
- Regra: mesma `world_seed` → mesmos campos base (elevação, umidade, temperatura).
- Derivações por região/hex: `seed = H(world_seed, region_id|hex_id, namespace)`.
- Projeções usam apenas deltas; geração base nunca é mutada.

## Notas de Unidades
- Temperatura (`temperature`): °C.
- Umidade (`moisture`): % de saturação (0–100).
- Precipitação anual (`P`): mm/ano (quando referenciada por clima/hidrologia).
- Elevação (`elevation`): metros (m).
- Vazão de rios (`river_flow`): m³/s.

## Notas de Resolução e Seeds (Determinismo)
- Resolução horizontal (World Map): `hex_edge_m` e `hex_area_m2` fixos por versão.
- Resolução vertical: `elevation_resolution_m` (passo de quantização em metros).
- Escala de ruído: `noise_scale_hex_km` (km) e `noise_scale_region_m` (m).
- RNG: período ≥ `2^64`; distribuição uniforme; seed inicial `world_seed:uint64`.
- Derivação canônica de seeds: `seed = H(world_seed, region|hex, namespace)` com `H=Blake3`.
- Estabilidade de versão: `world-gen@x.y.z` define todas as constantes e escalas.
- Latência de geração: `generate_region_ms` (p95/p99) e `generate_tile_ms` metas por worker.
- Memória: `region_gen_peak_MB` e `tile_gen_peak_MB` por processo.
- Reprodutibilidade: registrar `correlation_id`, `world_seed`, `content_version` e `algo_version`.
- Janelas de canary: `canary_regions` por release e observação `hours` com rollback se falhar.

### Métricas Padronizadas
- Latência de região: `worldgen_generate_region_ms_p95` / `_p99`.
- Latência de tile: `worldgen_generate_tile_ms_p95` / `_p99`.
- Throughput: `worldgen_regions_per_minute{partition}` e `worldgen_tiles_per_minute{partition}`.
- Inflight: `worldgen_regions_inflight{partition}` e `worldgen_tiles_inflight{partition}`.
- Backlog: `worldgen_backlog_regions_items{partition}` e `worldgen_backlog_tiles_items{partition}`.
- Erros: `worldgen_errors_total{type}` (ex.: `seed_mismatch`, `noise_out_of_range`).
- Memória pico: `worldgen_region_gen_peak_MB` e `worldgen_tile_gen_peak_MB`.
- CPU orçamento: `worldgen_cpu_ms_per_region` e `worldgen_cpu_ms_per_tile`.
- Canary: `worldgen_canary_regions{release}` e `worldgen_canary_failures_total`.

## Escalas e Coordenadas
- Tamanho de hex (World Map): `hex_edge_m` (metros na aresta) e `hex_area_m2`.
- Tamanho de tile (Region Map): `tile_size_m` (lado) e `tiles_per_region`.
- Coordenadas: `hex_id` (axial/cúbica), `region_id` (derivado de `hex_id`), `tile_id` (`{x,y}`).
- Granularidade de ruído: `noise_scale_hex` (km) e `noise_scale_region` (m).
- Altimetria: resolução vertical por `elevation_resolution_m` (passo de quantização).

## Janelas Operacionais
- Atualizações climáticas: `ttl_minutes` para overlays; janela de canary em `hours` por região.
- Rate limiting de geração sob demanda: `regions/min` e `tiles/min` por worker.
- Backpressure: fila máxima `regions_inflight` e `tiles_inflight` por partição.
- Migração de versão (`world-gen@x.y.z`): freeze window em `min` e observação em `hours`.
 - Orçamento de CPU: `cpu_ms/region` e `cpu_ms/tile`; limite de concorrência `workers/partition`.
 - Persistência: tamanho médio de snapshot `MB` e idade máxima `days` antes de compaction.

### SLOs Iniciais
- `worldgen_generate_region_ms_p95 < 500` sob carga nominal.
- `worldgen_generate_tile_ms_p95 < 50` sob carga nominal.
- `worldgen_backlog_regions_items{partition} < 500` por `5 min`.
- `worldgen_errors_total{type}` = 0 por `1h` após migração.

## Exemplos de Seeds
- `world_seed = 42`: mapa base estável para dev; rios curtos, montanhas moderadas.
- `world_seed = 1337`: variação com cadeias montanhosas mais marcadas.
- `world_seed = 2024`: clima mais úmido em latitudes médias.
Observação: qualquer mudança no algoritmo exige migração/versionamento em LiveOps.