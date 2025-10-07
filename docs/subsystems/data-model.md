# Modelo de Dados Unificado

Entidades e identificadores utilizados pelo Sistema Central e pelos subsistemas.

## Identificadores e Coordenadas
- `world_seed`: string/number que inicializa toda geração procedural.
- `hex_id`: coord axial/cúbica do tile do World Map (ex.: `{q,r}` ou `{x,y,z}`).
- `region_id`: derivado de `hex_id` (ex.: `region:<hex_id>`).
- `tile_id`: índice do tile quadrado dentro de uma `region` (ex.: `{x,y}` local).
- `actor_id`: jogador ou entidade que dispara eventos.
- `node_id`: recurso natural (árvore, minério, etc.).
- `item_id`: instância de item no inventário.

## Entidades
- `Player`: `player_id`, `position(hex_id|region_id|tile_id)`, `xp`, `level`, `energy`, `inventory[]`, `equipment{}`.
- `Hex`: `hex_id`, `biome`, `elevation`, `moisture`, `temperature`.
- `Region`: `region_id`, `parent_hex_id`, `tiles[]`, `deltas[]` (modificações persistidas).
- `Tile`: `tile_id`, `kind` (floresta, montanha, rio, lago, caminho), `nodes[]`.
- `ResourceNode`: `node_id`, `type` (árvore/minério), `biome`, `rarity`, `hp`, `respawn_at`.
- `Item`: `item_id`, `template_id`, `quality`, `durability`, `mods[]` (encantos/runas/materiais).
- `Recipe`: `template_id`, `inputs[]`, `station?`, `time`, `skill_req`, `outputs[]`.
- `Event`: `event_id`, `type`, `timestamp`, `actor_id`, `target_id?`, `region_id?`, `payload`, `idempotency_key`, `correlation_id`.
  - `Claim`: `claim_id`, `owner_id`, `region_id|tile_id`, `expires_at`, `rights`.
  - Observação (unidades): `temperature` em `°C`; `moisture` em `%`; `elevation` em `m`; campos de hidrologia como `river_flow` em `m³/s`.
 - `Faction/Guild`: `faction_id`, `name`, `members[]`, `reputation`, `charter`, `treasury`.
 - `Contract`: `contract_id`, `parties[]`, `terms`, `escrow`, `penalties`, `status`.
 - `ClimateCell`: `hex_id`, `season`, `temperature`, `moisture`, `wind`, `river_flow?`.

## Relações
- `Region` pertence a `Hex`.
- `Tile` pertence a `Region`; `nodes` pertencem a `Tile`.
- `Events` mutam projeções: `player_state`, `region_state`, `inventory_state`.

## Projeções (Read Models)
- `player_state`: posição, energia, inventário, equipamento.
- `region_state`: tiles e deltas aplicadas (estradas, árvores cortadas/plantadas).
- `inventory_state`: itens por jogador com filtros.
 - `governance_state`: claims, facções/guildas, reputação.
 - `climate_state`: variáveis de clima por região/hex.

## Notas
- Idempotência em todos os eventos mutáveis via `idempotency_key`.
- Seeds e ruídos determinísticos por `world_seed` garantem reprodutibilidade.
 - RNG canônico (PCG/Xoroshiro) com namespaces de seed por subsistema.

## Meta‑campos e Unidades (Globais)
- Tempo: `min`, `h`, `d`, `w` conforme domínio; latência `ms`.
- Moeda/recursos: `coins`, `coins/item`, taxas em `%`; energia `EP`.
- Meta‑campos comuns em eventos/entidades:
  - `ttl_minutes`: vencimento de estados temporários/overlays (ex.: clima, alertas).
  - `expires_at`: timestamp absoluto de expiração (claims/licenças/contratos).
  - `rate_limit_hint`: sugestão operacional (`"1/min"`, `"debounce-5m"`).
  - `idempotency_ttl_minutes`: janela de tolerância para replays/retries.
  - `content@version`: versão de charter/tuning/conteúdo (`x.y.z`).
  - `audit_retention_days`: retenção mínima recomendada para logs/decisões.
- Observação (unidades canônicas): `temperature (°C)`, `moisture (%)`, `elevation (m)`, `river_flow (m³/s)`.