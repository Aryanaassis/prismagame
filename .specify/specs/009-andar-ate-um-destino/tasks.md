# 009 — Andar até um destino — Tarefas

> Spec: [spec.md](spec.md) · TDD: cada tarefa começa por um teste vermelho.

- [x] T1 — Domínio: `walk.ts` (A* em dois níveis, custo por bioma, entradas como ligação, raio de 40 m); validação do início da caminhada.
- [x] T2 — Mundo: objeto `ENTRANCE`, `cave.entrances`, `climbTimeMs`; entradas geradas nos dois níveis, com a caverna aberta embaixo; validação.
- [x] T3 — Job: `walk` no job `MOVE` (resto do caminho, nível, destino); rearmar o job a cada passo; parar com `PATH_BLOCKED`; mudar de destino; evento `ACTION_PROGRESS`.
- [x] T4 — Nível do personagem: migração 017 (`characters.level`, `action_jobs.walk`), lojas em memória e PostgreSQL, viewport no nível, coleta e caça com `WRONG_LEVEL`, regeneração.
- [x] T5 — HTTP: `move` com `level`, recusas novas, catálogo com `climbTimeMs`, resolução com o reagendamento.
- [x] T6 — Cliente: "Ir para cá", descer e subir, nível no mapa, destino marcado, progresso fora do diário.
- [x] T7 — Medições (SC-001) e prova ao vivo (SC-002, SC-003).
- [x] T8 — Portões e documentação.
