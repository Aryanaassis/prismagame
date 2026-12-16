# 058 — Relógio do mundo: guerra, eleição e imposto — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-16 · **Status:** concluída em 2026-12-16 (decisão provisória) — meta do PO em 2026-12-16: "eliminar todas as incoerências do jogo"; regras já decididas nas `DEC-93`, `DEC-94` e `DEC-95`; detalhes na `DEC-127`
> **Fontes:** [spec 030](../030-posse-de-hexagono/spec.md) (imposto semanal), [spec 031](../031-guerra-de-clas/spec.md) (fim da guerra e trégua), [spec 032](../032-cidades-prefeito/spec.md) (eleição mensal e taxa do prefeito), [spec 022](../022-clas-alianca/spec.md) I4 (manutenção semanal, o modelo); Manifesto IV 3.2, 4.2 e 4.3; `DEC-80`, `IMM-007`.

## Contexto (a incoerência)

As specs 030, 031 e 032 entregaram as regras (`concludeWar`, `concludeElection`, `collectLandTax`), mas **nenhum processo do servidor as chama**: no jogo vivo, uma guerra nunca termina nem dá trégua, o prefeito nunca é trocado e a posse de terra não paga imposto. Além disso, o imposto tinha três defeitos:

1. o hexágono do **clã** nunca pagava (a cobrança respondia "sem dono");
2. a taxa do prefeito (`landTaxPct` da cidade) nunca entrava na conta;
3. pagar reescrevia a data da reivindicação.

## Decisões de desenho (provisórias, `DEC-127`)

- **Um laço só:** o processo periódico que já roda o renascimento, as masmorras e a manutenção dos clãs (com a trava de líder) também conclui as guerras vencidas, fecha as eleições vencidas e cobra o imposto da semana, em lotes de até 100, sem varrer o mundo (`DEC-80`).
- **Idempotência por semana:** o hexágono guarda a semana do último imposto (`last_tax_week`). A reivindicação conta como paga na semana dela; a cobrança só passa pelos que estão atrás e confere de novo com o hexágono travado.
- **Quem paga:** o personagem dono paga com as moedas dele (`LAND_TAX`, sumidouro `tax`); o clã dono paga pela tesouraria (extrato `LAND_TAX`, migração 049). Sem saldo, a terra é liberada, como a `DEC-93` manda.
- **Taxa do prefeito:** a do hexágono é a `landTaxPct` da cidade cujo raio o cobre; fora de cidade, 0.
- **Destino da moeda:** o imposto continua indo para o sumidouro `tax` (`DEC-93`); a tesouraria da cidade fica fora desta spec.

## User Stories

- **US-1:** como clã que declarou guerra, vejo a guerra acabar sozinha depois de 7 dias, com o vencedor e a trégua de 30 dias do perdedor.
- **US-2:** como morador de uma cidade, vejo a eleição fechar sozinha no fim do ciclo e o novo prefeito assumir.
- **US-3:** como dono de terra, pago o imposto da semana uma vez; sem saldo, perco a terra.
- **US-4:** como clã dono de terra, pago o imposto pela tesouraria.

## Acceptance Scenarios

- **Given** uma guerra cujo fim já passou, **When** o processo roda, **Then** ela fica `ENDED`, com o vencedor pelos pontos e a trégua do perdedor; rodar de novo não muda nada.
- **Given** uma cidade cuja eleição venceu, **When** o processo roda, **Then** o mais votado vira prefeito e o ciclo avança.
- **Given** um hexágono de personagem reivindicado na semana passada, **When** o processo roda, **Then** o imposto da fórmula canônica sai das moedas dele uma vez só nesta semana.
- **Given** um hexágono do clã, **When** o processo roda, **Then** o imposto sai da tesouraria, com extrato `LAND_TAX`.
- **Given** um hexágono dentro de uma cidade com `landTaxPct` 10, **When** o imposto é cobrado, **Then** a conta usa os 10%.
- **Given** um dono sem saldo, **When** o processo roda, **Then** o hexágono fica sem dono.

## Functional Requirements

- **FR-001 (portas):** `GameStore` ganha `listWarsToConclude(now, limit)` e `listTilesDueTax(week, limit)`; `CityStore` ganha `listCitiesDueElection(now, limit)`; `lockTile` traz `taxWeek` no hexágono com dono; `setTileTaxWeek(coord, week)` marca a semana sem mexer na reivindicação. Memória e PostgreSQL passam no contrato.
- **FR-002 (imposto):** `collectLandTax` cobra o personagem ou o clã, com a taxa da cidade, só se a semana está atrás.
- **FR-003 (laço):** `runWorldClock` conclui guerras, eleições e imposto em lotes e devolve as contagens; o servidor o roda no laço periódico com a trava de líder.

## Success Criteria

- [x] **SC-001:** cada FR tem teste que falhou antes (aplicação e contrato Memória + PGlite + PostgreSQL real).
- [x] **SC-002:** portões verdes: servidor, cliente, `tsc`, Gauntlet e `validate.mjs`.
- [x] **SC-003:** no jogo ao vivo, o log do servidor mostra o relógio do mundo rodando, e a guerra de teste da spec 057, com o fim adiantado, termina sozinha.
