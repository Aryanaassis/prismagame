# 005 — Lei da Forja — Tarefas

> **Spec:** [`spec.md`](spec.md) · **Plano:** [`plan.md`](plan.md) · Cada tarefa fecha com evidência (teste vermelho antes, verde depois, ou prova ao vivo).

## Incremento 1 — Regras puras da Forja

- [ ] T-101: `quality.ts`: escala ordenada, fator de coleta (Q6), bônus do artesão (+5 / +15, Adição 2.1)
- [ ] T-102: `craft.ts`: Δ, chance de sucesso (Q1), sorteio de qualidade (Q2), validação de início, resolução com ganho de skill (Q5); semente por job
- [ ] T-103: propriedades: mesma semente → mesmo resultado; Δ maior nunca piora chance nem qualidade; chance sempre em [5%, 99%]

## Incremento 2 — Conteúdo

- [ ] T-201: receitas no esquema e no validador de conteúdo (FR-001)
- [ ] T-202: `alpha.json`: Artesania, Martelo, Machado e Picareta de Pedra (Q9)
- [ ] T-203: teste de alcançabilidade (FR-016, SC-003)

## Incremento 3 — Inventário por qualidade

- [ ] T-301: migração 010 e adaptadores (memória, PostgreSQL), contrato incluindo exportação e exclusão de conta
- [ ] T-302: coleta com a melhor ferramenta e o fator de qualidade (FR-008)
- [ ] T-303: protocolo do inventário com qualidade; cliente compatível

## Incremento 4 — Ação CRAFT no servidor

- [ ] T-401: migração 011 e job CRAFT com a receita guardada
- [ ] T-402: `start-craft` (validação, retirada dos insumos), rota HTTP, receitas no catálogo
- [ ] T-403: resolução, cancelamento com devolução, eventos, auditoria da Obra-Prima
- [ ] T-404: teste de conservação de itens (SC-004)

## Incremento 5 — Tela de criação

- [ ] T-501: `craft-view.ts` puro (tenho / preciso, tempo, chance, motivo)
- [ ] T-502: aba "Criar" no Inventário; qualidade no inventário, no detalhe e nas Ações Ativas; diário
- [ ] T-503: prova ao vivo e medição da tela única

## Incremento 6 — Editor de Receitas

- [ ] T-601: rota admin e auditoria; aba no `/editor`

## Verificação

- [ ] T-701: suítes, cobertura, `npm run ci`, catraca, `next build`; prova ao vivo em desktop e 390 px (SC-005, SC-006)
