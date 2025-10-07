# Biomas e Pontos de Interesse

Catálogo de biomas, plantas, animais, monstros, dungeons e POIs.

## Objetivo
- Definir diversidade ecológica e conteúdo por região.

## Biomas (exemplos)
- Floresta, Taiga, Deserto, Pantano, Planície, Montanha, Tundra, Costa.

### Classificação por Clima (exemplo)
- Entradas: `T_final` (°C), `P` (mm/ano), altitude (m), distância ao mar (km).
- Regras simplificadas:
  - Deserto: `P < 250` e `T_final > 18`.
  - Taiga: `T_final ∈ [−10, 5]` e `P ∈ [300, 800]`.
  - Tundra: `T_final < 0` e altitude > 1500 ou alta latitude.
  - Pantano: `P > 1200` e altitude < 200 com proximidade de rios/lagos.
  - Floresta temperada: `T_final ∈ [5, 18]` e `P ∈ [700, 1500]`.
  - Montanha: altitude > 2000 (bioma sobreposto: ajustar flora/fauna por faixa).
  - Costa: distância ao mar < 10 km (aplicar mod de salinidade e ventos).
- Observação: thresholds são exemplos; calibrar por seeds canônicas e tuning.
 - Nota operacional (explícita): thresholds são ajustados exclusivamente via LiveOps/Tuning por overlay com `ttl_days`. Não alteram camadas base; exigem `canary_regions`, `correlation_id` e guard rails. Ver [Conteúdo e LiveOps](./content-and-liveops.md) e [Runbook — Tuning de Biomas](../runbooks/biome-tuning-checklist.md).

## Conteúdo por Bioma
- Plantas e árvores, animais e criaturas, minérios e raridades.

### Notas de Unidades
- Densidade de conteúdo: `entities_per_tile` por tile; `pois_per_region` por região.
- Respawn de recursos: `spawns_per_hour` por bioma; variação sazonal guiada por `season_phase ∈ [0,1]`.
- Raridade: `rarity_percentile` (%) por item/recurso; caps operacionais por `items_per_week`.
- Influência climática: thresholds usando `T_final` (°C) e `P` (mm/ano).
- POIs: distribuição `pois_per_km2` ou `pois_per_hex` conforme mapa; janelas de ativação em `hours`.

### Meta‑campos Comuns (Globais)
- `content_version`: versão do catálogo/overlay de biomas/POIs (ex.: `biomes@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `region_id`).
- `expires_at`: carimbo de expiração ISO8601 derivado de `ttl_days`.
- `ttl_days`: tempo de vida para overlays/tuning sazonais.
- `rate_limit_hint`: sugestão de limite (ex.: `"regions/hour"`, `"events/min"`).
- `source_subsystem`: origem (ex.: `biome-engine`, `pois-service`).
- `correlation_id`: auditoria e rastreabilidade.
- `audit_retention_days`: retenção mínima recomendada (≥ 30 dias).

## POIs
- Vilas abandonadas, cabanas de NPC, ruínas, dungeons, santuários.

### Janelas e Limites (Operação)
- Ativação/descoberta: `events/min` por região com canary.
- Rotação de POIs sazonais: `ttl_days` e expansão `regions/hour` (ver LiveOps).
- Guard rails: limites de densidade `pois/hex` e respawn mínimo `hours`.

### Métricas e Alertas
- `pois_activation_rate{region}`: ativações/descobertas por minuto.
- `biome_threshold_overrides_total{region}`: número de ajustes de thresholds por LiveOps.
- `overdensity_alerts_total{region}`: alertas por excesso de densidade (`pois_per_hex`, `pois_per_km2`).
- `respawn_anomaly_count{region}`: desvios significativos de `spawns_per_hour` esperado.
- `liveops_canary_breaches_total{region}`: violações de canary/regressões em tuning.

## Dependências
- [Geração Procedural](./world-generation.md)
- [Fauna/Flora](./fauna-flora-creatures.md)