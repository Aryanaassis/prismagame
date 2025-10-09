# Construções e Assentamentos

Casas, estradas, indústrias (ferrarias, madeireiras) com NPCs operando estruturas.

## Objetivo
- Prover progressão territorial e produtiva dos players.

## Mecânicas
- Construção por etapas com insumos e tempo de obra.
- Upgrades e manutenção; ocupação de tiles na Region Map.
- NPCs alocados operam produção contínua.

## Notas de Unidades
- Tempo de obra: minutos (`min`), exibidos no HUD.
- Logística: custos de deslocamento em `min/hex` (ver Mapas e Locomoção).
- Capacidade/produção: contagem por tile (`units/tile`).

### Detalhamento de Unidades
- `build_time_min` por etapa; `station_tier`/`upgrade_tier` (1–5) afeta `ratio`.
- Insumos: `items/stage` e `coins` por etapa; manutenção `coins/day`.
- Produção contínua (NPC): `items/hour` por estrutura; `jobs_inflight` máximos.
- Ocupação: `tiles` por estrutura; densidade `units/tile`.
- Energia/trabalho: `EP/min` por obra quando aplicável.

## Janelas e Limites (Operação)
- Fila de obras por região: `items/queue`; `jobs_inflight` por estrutura.
- Rate de commits de construção: `events/min` por jogador/assentamento; cooldown `seconds`.
- Tempo máximo por etapa: `max_stage_minutes`; cancelamento/rollback seguro.
- Auditoria: `correlation_id`; retenção `≥ 30 days`; versionamento `content@x.y.z` de blueprints.

## Integrações
- Crafting (estações), Mercado (insumos), Estradas (logística).

## Dependências
- [Inventário e Crafting](./inventory-crafting.md)
- [Mapas e Locomoção](./map-and-movement.md)
- [Eventos](./events-api.md)

## Backlog (MVP)
- Modelo de obra e fila de construção.
- Aplicação de deltas na região.
