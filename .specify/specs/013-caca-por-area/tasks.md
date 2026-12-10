# 013 — Caça por área — Tarefas

> Spec: [spec.md](spec.md) · TDD: cada tarefa começa por um teste vermelho.

- [x] T1 — Domínio: habitat da célula (partes por bioma) e presença da criatura (`HABITAT_MIN`); `validateHuntStart` com o habitat. `habitatOf`, `predominant`, `inHabitat` em `domain/combat.ts`.
- [x] T2 — Aplicação: `startHunt` e `huntOptions` leem a célula de Região com `readArea`; resposta com `biome` e `habitat`. Os três cenários em `test/application/hunt-flow.test.ts`; `readArea` já tem contrato nos dois adaptadores (spec 009).
- [x] T3 — Conteúdo: Morcego e Aranha da Caverna, seda de aranha; validação de conteúdo. `alpha-7`; sem a lança, o morcego ainda cai a socos (porta de entrada da caça na caverna).
- [x] T4 — Cliente: a área no grupo de caça. `huntAreaText` em `hunt-view.ts`.
- [x] T5 — Medição (SC-002) e prova ao vivo (SC-003). Opções de caça em 6,3 ms de mediana no PGlite; prova em 390 × 844.
- [x] T6 — Portões e documentação.
