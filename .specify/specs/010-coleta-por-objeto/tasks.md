# 010 — Coleta por objeto e renascimento — Tarefas

> Spec: [spec.md](spec.md) · TDD: cada tarefa começa por um teste vermelho.

- [x] T1 — Domínio: `verb`, `depletedInto`, `regrowth` nos objetos; validação (referências, `afterMs`, ciclos); `afterTaking` (estado do objeto depois da coleta, substitui o `depleteObject` da spec 008) e `placed` (objeto cheio, com a hora de rebrota).
- [x] T2 — Banco e lojas: migração 018 (`hex_tiles.regrows_at` + índice parcial); `applyGather` no nível; `applyGather` grava o `after` do domínio; portas `lockDueRegrowths`, `writeTileObject` e `writeTileObjects` (lote num comando só) com a suíte de contrato nos dois adaptadores.
- [x] T3 — Aplicação: coleta no nível do personagem (sai `WRONG_LEVEL`); caso de uso `regrowObjects` (lote, adiamento com personagem no hexágono); processo periódico no runtime.
- [x] T4 — HTTP e editor: `regrowsAt` no viewport; verbo no catálogo; edição de hexágono recalcula a hora.
- [x] T5 — Cliente: verbo no menu e no diário; Toco e Arbusto colhido desenhados; "Rebrota em ~N h"; Minerar na caverna.
- [x] T6 — Medição (SC-003) e prova ao vivo (SC-001, SC-002).
- [x] T7 — Portões e documentação.
