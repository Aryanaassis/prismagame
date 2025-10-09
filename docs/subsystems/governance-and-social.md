# Governança e Sistemas Sociais

Estruturas emergentes de propriedade, reputação, facções e contratos.

## Objetivo
- Incentivar dinâmicas sociais orgânicas e regulação mínima pelo sistema.

## Mecânicas
- Propriedade: claims de tiles e licenças temporárias.
- Reputação: métricas por facção/assentamento; histórico público.
- Facções e guildas: cartas, estatutos e objetivos; votos e tributos.
- Contratos: empréstimos, serviços, transporte; escrows e penalidades.
- Crimes e justiça: flags de crime, multas, banimentos temporários em regiões.

## Unidades e Escalas
- Reputação: escala `0–100` por facção/assentamento.
- Claims/licenças: duração em dias (`d`) com `expires_at`.
- Multas e tributos: `coins` e percentuais (`%`) sobre transações.
- Contratos: valor em `coins`, prazo em dias (`d`), penalidades por tier.
- Bans: duração em horas/dias (`h/d`) por gravidade.

### Notas de Unidades (Detalhamento)
- `reputation_points` em `0–100` com deltas por evento (`±N`).
- `claim_ttl_days` e `license_ttl_days` com renovação e `expires_at`.
- `treasury_balance` em `coins` e `tax_rate_percent` em `%`.
- `contract_value_coins`, `contract_term_days`, `penalty_tier (1–5)`.
- `ban_duration_hours`/`ban_duration_days` conforme gravidade.

### Janelas e Limites (Operação)
- Propostas e votos:
  - Janela de votação: `hours` com `quorum_percent` e `threshold_percent`.
  - Rate limit de propostas: `proposals/day` por facção/guilda.
  - Cooldown entre propostas: `hours`; evitar spam e flapping.
- Alterações de membros/claims:
  - Rate limit: `events/min` por facção; auditoria com `correlation_id`.
  - TTL de claims/licenças: `days`; janela de renovação em `hours`.
- Cartas/estatutos:
  - Versão de charter `content@x.y.z`; retenção de histórico `days`.
- Penalidades e bans:
  - Multas em `coins` com teto por `day/week` para evitar abuso.
  - Bans com janela de revisão `hours` e logs estruturados.
- Auditoria e retenção:
  - `correlation_id` obrigatório em decisões; retenção `≥ 90 days`.
  - Logs com `faction_id`/`contract_id`/`region_id` para rastreabilidade.

### Métricas e Alertas
- `proposal_rate_per_faction`: `proposals/day`; alertar flapping se > baseline por 15min.
- `vote_participation_percent`: participação vs `quorum_percent`; acionar revisão se abaixo.
- `claim_expirations_total{region}`: expirações/dia; observar picos.
- `contract_breach_rate_percent`: violações por `day/week`; avaliar penalidades/abuso.
- `ban_review_latency_hours`: tempo até revisão; SLO por gravidade.

## Integrações
- Mercado (pós-MVP), Construções, NPCs, Estradas.

## Dependências
- [Persistência](./persistence-and-storage.md)
- [Eventos](./events-api.md)
- [Segurança](./security.md)
