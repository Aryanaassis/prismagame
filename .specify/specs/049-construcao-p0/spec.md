# 049 — Correções graves das construções (P0 do Estudo 25) — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-14 · **Status:** concluída em 2026-12-14; Q1 confirmada pelo PO em 2026-12-14 (`DEC-118`) (ordem do PO em 2026-12-14: "comece pelos defeitos graves das construções"; `DEC-116`)
> **Fontes:** [Estudo 25](../../../docs/study/25-auditoria-construcoes.md) (C-01 a C-05, e A-03 por dependência), specs `011`, `030`, `042` e `045`; `DEC-80`, `DEC-108`.

## Contexto

O Estudo 25 auditou o sistema de construções e achou cinco defeitos graves. Esta spec corrige os cinco. Ela também corrige o A-03, porque o desmonte (C-02) depende dele: um piso inteiro trocava o bioma do hexágono e, ao desmontá-lo, não havia como devolver o chão original.

## User Stories

- **US-1 (C-01):** como jogador, se alguém erguer uma parede na minha rota enquanto ando, eu paro diante dela; não a atravesso.
- **US-2 (C-02):** como jogador, posso desmontar faces de parede e setores de piso que construí, recebendo de volta parte do material.
- **US-3 (C-03):** como jogador, não consigo erguer parede ou piso parcial em cima de árvore, pedra, veio, entrada de caverna ou parede inteira, nem fechar as 6 faces em volta de alguém.
- **US-4 (C-04):** como dono de um hexágono, ninguém constrói nele: nem cavando uma passagem por baixo, nem com uma obra iniciada antes de eu tomar posse.
- **US-5 (C-05):** como jogador, os animais não atravessam as minhas paredes nem entram no Santuário.

## Acceptance Scenarios

- **Given** um personagem andando para (0, 3), **When** uma parede é erguida na face entre o hexágono onde ele está e o próximo, **Then** o passo seguinte é cancelado com `PATH_BLOCKED` e ele fica onde estava.
- **Given** uma parede de 6 faces (custou 3 de madeira), **When** o dono desmonta 3 faces e depois as outras 3, **Then** recebe 1 + 1 de madeira, o hexágono fica sem parede e volta a ser passável.
- **Given** um piso inteiro sobre planície, **When** é desmontado, **Then** o hexágono volta a ser planície sem piso.
- **Given** uma árvore no hexágono, **When** alguém pede uma parede parcial nele, **Then** recebe `TILE_TAKEN`.
- **Given** uma obra em andamento, **When** outro personagem toma posse do hexágono, **Then** a obra é cancelada com `TERRITORY_PROTECTED` e o material volta.
- **Given** um campo com paredes nas 6 faces de cada hexágono, **When** a fauna se move, **Then** nenhum animal sai do lugar; e nenhum entra em hexágono com Santuário.

## Functional Requirements

- **FR-001 (C-01, passo da caminhada):** a resolução de cada passo confere a parede na face de saída do hexágono atual e na face de entrada do próximo (`isEdgeBlocked`). Com parede, a caminhada para no hexágono atual com `PATH_BLOCKED`.
- **FR-002 (C-02, desmontar):** a ação `BUILD` aceita `dismantle: true` com uma `mask` (1..63) para uma estrutura modular (parede por face ou piso). Regras:
  - remove só os bits que existem no hexágono; se nenhum existe, recusa com `NOTHING_TO_DISMANTLE`;
  - exige a mesma ferramenta e a mesma posse de território da construção;
  - o tempo é **metade** do tempo da construção dos bits removidos (confirmado pelo PO, Q1);
  - devolve `floor(qty × bits / 6 × 2/3)` de cada insumo (confirmado pelo PO, Q1). A proporção de 2/3 é a do desmonte da parede inteira pela coleta (3 de madeira → 2) e nunca devolve mais do que custou, seja qual for a ordem de construir e desmontar;
  - o desmonte não sobe skill (confirmado pelo PO, Q1);
  - a gravação no PostgreSQL limpa o tipo quando a máscara chega a 0, sem o `COALESCE` que impedia gravar `NULL`.
- **FR-003 (A-03, piso inteiro):** o piso inteiro grava só `floorType` e `floorMask = 63`. O bioma original do hexágono fica intacto, e o custo de andar já vem do piso pela máscara (`effectiveFloorCost`).
- **FR-004 (C-03, lugar da obra modular):** a obra com `mask` passa pelas mesmas regras de lugar da obra inteira:
  - objeto no hexágono → `TILE_TAKEN`;
  - parede que fecharia as 6 faces de um hexágono com alguém dentro → `TILE_OCCUPIED`;
  - `mask` numa estrutura que não é parede por face nem piso → `UNBUILDABLE`.
- **FR-005 (C-04, território):**
  - o início da obra trava e lê o hexágono-alvo **uma vez** só;
  - a passagem confere a posse nos **dois** níveis;
  - a conclusão confere a posse de novo: se o hexágono passou a ter outro dono, cancela com `TERRITORY_PROTECTED` e devolve o material.
- **FR-006 (C-05, fauna):** o passo da fauna respeita a parede em cada face (`isEdgeBlocked`) e o Santuário. O viewport passa a informar `sanctuary: true` só nos hexágonos com Santuário.

## Questões ao PO

- **Q1:** os valores do desmonte (metade do tempo, 2/3 do material, sem ganho de skill) são provisórios. Servem? **Resposta do PO (2026-12-14): confirmo** (`DEC-118`).

## Success Criteria

- [x] **SC-001:** cada FR tem teste que falhou antes da correção (domínio, fluxo e contrato Memória + PGlite + PostgreSQL real).
- [x] **SC-002:** portões verdes: Jest do servidor e do cliente, `tsc` 0, Gauntlet sem regressão, `validate.mjs`.
- [x] **SC-003:** desmonte exercitado ponta a ponta no jogo ao vivo (PostgreSQL `prismma_live`, personagem conectado pela janela): parede de 6 faces (madeira 10 → 7), andar para dentro recusado (`NO_PATH`), desmontar 3 faces (→ 8; parede 56) e o resto (→ 9; tipo apagado), de novo `NOTHING_TO_DISMANTLE`, piso inteiro (bioma `HILLS` mantido) e desmontado.

## Medição (DEC-80)

Passo da caminhada no PostgreSQL real (`prismma_live`, 2,3 milhões de hexes, 3.000 amostras alternadas):

| Leitura | p50 | p95 | p99 |
|---|---|---|---|
| antes: 1 hexágono (`lockTile`) | 0,560 ms | 0,789 ms | 0,950 ms |
| depois: 2 hexágonos numa ida (`lockTilePair`) | 0,642 ms | 0,918 ms | 1,120 ms |

São +0,08 ms por passo, o mínimo para a correção: duas leituras separadas custariam cerca de +0,56 ms. A fauna só aloca para hexágonos que têm parede.
