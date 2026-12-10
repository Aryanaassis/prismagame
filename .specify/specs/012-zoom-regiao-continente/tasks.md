# 012 — Zoom com Região e Continente — Tarefas

> Spec: [spec.md](spec.md) · TDD: cada tarefa começa por um teste vermelho.

- [x] T1 — Domínio: `cellOf`, `cellCenter`, `cellsAround`, resumo da célula (chão predominante, objetos). `server/src/domain/lod.ts`, 7 testes.
- [x] T2 — Banco: migração 020 (`lod_counts`, função de célula em SQL, gatilhos, preenchimento); porta de leitura nos dois adaptadores com contrato. `lodCounts` na `GameQueries`; `test/adapters/pg-lod.test.ts` confere `lod_cell` contra `cellOf` e os contadores contra a recontagem depois de cada tipo de alteração.
- [x] T3 — Aplicação e HTTP: caso de uso do mapa agregado e a rota. `lodMap` e `GET /v1/characters/:id/map?scale=region|continent`.
- [x] T4 — Cliente: seletor de escala, células desenhadas, resumo ao tocar. `lib/game-client/lod.ts`, `components/play/OverviewMap.tsx`.
- [x] T5 — Medição (SC-002) e prova ao vivo (SC-003). `server/scripts/measure-lod.mjs`; prova em 390 × 844.
- [x] T6 — Portões e documentação.
