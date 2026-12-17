# 070 — Embarcações — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — pedido do PO ("prossiga com os barcos"); `DEC-22`; decisão provisória `DEC-155`
> **Fontes:** [estudo 30](../../../docs/study/30-embarcacoes-e-viagem-longa.md); specs [002](../002-mundo-30-biomas/spec.md), [011](../011-construir/spec.md), [053](../053-bau/spec.md), [055](../055-carga-coerente/spec.md).

## User Stories

- **US-1:** como explorador, construo um barco na margem e atravesso para uma terra que a pé não alcanço.
- **US-2:** como mercador, levo no porão o que não caberia nas costas.
- **US-3:** como dono, sei que meu barco está onde o deixei e que só eu mexo nele.

## Acceptance Scenarios

- **Given** a água ao lado e nenhum barco meu ali, **When** ando para ela, **Then** `REQUIRES_VESSEL`.
- **Given** 12 madeiras e um martelo, **When** construo a Jangada na água vizinha, **Then** ela fica atracada ali e é minha.
- **Given** meu barco atracado, **When** ando até ele, **Then** estou a bordo e navego; **When** piso em terra, **Then** ele atraca no último hexágono de água.
- **Given** um barco de outro, **Then** não entro nele, não passo por cima e não atraco no mesmo lugar.
- **Given** carga no porão, **When** navego, **Then** ela vai junto; só o dono a abre, a bordo ou ao lado.
- **Given** 30 dias sem uso, **Then** o barco apodrece com o que houver dentro.
- **Given** que fui derrotado no mar, **Then** volto ao nascimento e o barco fica atracado onde caí.

## Functional Requirements

- **FR-001:** conteúdo `alpha-22`: `vessels` (passo e porão de cada casco) e as obras `afloat`, com `refit` nas melhorias; migração 055.
- **FR-002:** lançar e melhorar são obras: mesma ferramenta, material, tempo e devolução; a melhoria de nível N custa N vezes o material; até 5 barcos por personagem.
- **FR-003:** entra-se na água a partir da terra só no próprio barco, e só quando ele é o destino; a bordo, a água livre é caminho.
- **FR-004:** o tempo do passo na água é o do casco com as melhorias; montaria e carroça não contam; o piso é o dos transportes (`DEC-84`).
- **FR-005:** porão por `GET /vessels/:id/hold`, `POST …/deposit` e `…/withdraw`, com as regras do baú.
- **FR-006:** desmanchar leva metade do tempo, exige porão vazio e devolve 2/3 do casco.
- **FR-007:** o hexágono de água oferece Estaleiro, Embarcar ou Navegar; o mapa desenha o barco, atracado e em uso.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`sailing-flow`, `vessel`, `vessel-view`, `Vessels`, contrato nos dois adaptadores).
- [x] **SC-002:** suítes completas verdes com PostgreSQL real, cobertura no portão, `tsc` 0 e Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste, e telas conferidas por foto.
