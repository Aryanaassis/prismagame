# 005 — Lei da Forja — Tarefas

> **Spec:** [`spec.md`](spec.md) · **Plano:** [`plan.md`](plan.md) · Cada tarefa fecha com evidência (teste vermelho antes, verde depois, ou prova ao vivo).

## Incremento 1 — Regras puras da Forja

- [x] T-101: `quality.ts`: escala ordenada, fator de coleta (Q6), bônus do artesão (+5 / +15, Adição 2.1)
  - Evidência (2026-12-09): `test/domain/quality.test.ts` vermelho antes (módulo ausente), verde depois; 100% de linhas e ramos
- [x] T-102: `craft.ts`: Δ, chance de sucesso (Q1), sorteio de qualidade (Q2), validação de início, resolução com ganho de skill (Q5); semente por job
  - Evidência (2026-12-09): `test/domain/craft.test.ts` (16 testes) vermelho antes, verde depois; `craft.ts` com 100% de linhas e ramos. `RecipeDefinition` em `content.ts`; `seedFrom` (FNV-1a) em `random.ts`. Insumos: a pior qualidade sai primeiro. A skill ausente nasce no primeiro ganho (FR-009). Correção do próprio teste: o sorteio 0,11 caía na fronteira 0,01 + 0,1 = 0,110000…01 do ponto flutuante; trocado por 0,12
- [x] T-103: propriedades: mesma semente → mesmo resultado; Δ maior nunca piora chance nem qualidade; chance sempre em [5%, 99%]
  - Evidência (2026-12-09): varredura de Δ de −60 a +60 em passos de 0,5 no `craft.test.ts`; semente repetida no `craft.test.ts` e no `random.test.ts`. Servidor: 450 testes, 98,94% linhas / 93,4% ramos

## Incremento 2 — Conteúdo

- [x] T-201: receitas no esquema e no validador de conteúdo (FR-001)
  - Evidência (2026-12-09): `GameContent.recipes` obrigatório; 14 casos de violação novos no `game-content.test.ts`, vermelhos antes. A validação de receita é uma tabela de verificações (`recipeErrors`), para caber na regra de complexidade
- [x] T-202: `alpha.json`: Artesania, Martelo, Machado e Picareta de Pedra (Q9)
  - Evidência (2026-12-09): versão `alpha-4`; skill `crafting` (Artesania) em 0,0 no modelo de personagem; três receitas com os valores da Q9 e ganho 30% / +0,1 (mesmo da coleta). Pesos provisórios dos itens novos: Martelo 1,5 kg, Machado e Picareta 2,5 kg. O arquivo foi reescrito pelo Python só depois de conferir que a ida e volta do JSON era idêntica ao original
- [x] T-203: teste de alcançabilidade (FR-016, SC-003)
  - Evidência (2026-12-09): `unreachableRecipes` (ponto fixo sobre skill → recurso/receita → item) verde no `alpha.json` e vermelho nos exemplos: skill mínima que nada sobe (o caso do projeto antigo), ciclo sem entrada, ferramenta só de receita inalcançável, recurso sem a skill. O validador recusa conteúdo com receita inalcançável. Servidor: 472 testes, 99,01% linhas / 94,21% ramos. Achado: a picareta não teria efeito, porque a pedra não exige ferramenta; FR-008 esclarecido com `speedToolTag` (incremento 3)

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
