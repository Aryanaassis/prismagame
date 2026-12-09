# 008 — Mundo de 1 metro — Tarefas

> Spec: [spec.md](spec.md) · Plano: [plan.md](plan.md) · TDD: cada tarefa começa por um teste vermelho.

- [x] T1 — Domínio: `world-objects.ts` (objetos da superfície, caverna, clareira), com testes.
- [x] T2 — Conteúdo: catálogo `objects`, densidades por bioma, `layer`, `cave`; validação; `generateContentWorld` em dois níveis; `validateWorld` e `objectRules`.
- [x] T3 — Movimento: recusa `BLOCKED`; coleta com alcance de 1 m (FR-012, consequência do bloqueio).
- [x] T4 — Memória: objeto no hexágono, a coleta apaga o objeto esgotado, a semente a partir do conteúdo.
- [x] T5 — PostgreSQL: migração 016, loader e regeneração em lotes com os dois níveis, consultas por nível, coleta apagando o objeto, recolocação.
- [x] T6 — HTTP: catálogo com objetos, viewport e editor com objeto, edição de objeto, movimento com `objectRules`.
- [x] T7 — Conteúdo da Alfa: raio 620, frequências, passo de 714 ms, objetos, caverna.
- [x] T8 — Cliente: protocolo, "Mover" bloqueado, ícone do objeto no mapa, objeto no menu, texturas de caverna, editor.
- [x] T9 — Medições SC-001 a SC-003 (PGlite) e ciclo da Alfa (SC-004).
- [x] T10 — Portões: CI, Gauntlet, catraca de tipos, `next build`; documentação (AGENTS.md, diário, evidências).
