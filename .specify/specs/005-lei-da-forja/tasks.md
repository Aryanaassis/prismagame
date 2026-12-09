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

- [x] T-301: migração 010 e adaptadores (memória, PostgreSQL), contrato incluindo exportação e exclusão de conta
  - Evidência: `server/migrations/010_inventory_quality.sql` (chave `(personagem, item, qualidade)`, tudo vira Comum; `speed_tool_tag`); pilha em memória por `stackKey` (`domain/quality.ts`); contrato GameStore e GameQueries com pilhas por qualidade, verde em memória e PGlite; `privacy.test.ts`: exportação leva `stacks`, eliminação não deixa inventário órfão (bug do adaptador de memória corrigido).
- [x] T-302: coleta com a melhor ferramenta e o fator de qualidade (FR-008)
  - Evidência: `gather.ts` `toolSpeed` (exigida ou `speedToolTag`); `gather.test.ts` 'qualidade da ferramenta na coleta'; `alpha.json` pedra com `speedToolTag: pickaxe`; validação recusa etiqueta que acelera sem ferramenta.
- [x] T-303: protocolo do inventário com qualidade; cliente compatível
  - Evidência: `CharacterView.stacks` (HTTP `http-api.test.ts`); `inventory` segue como total por item, então o cliente atual não muda; `protocol.ts` ganha `stacks?` opcional.

## Incremento 4 — Ação CRAFT no servidor

- [x] T-401: migração 011 e job CRAFT com a receita guardada
  - Evidência (2026-12-09): `server/migrations/011_craft_job.sql`: tabela `recipe_definitions` (o carregador de conteúdo faz upsert), coluna `action_jobs.craft` (receita do início + insumos retirados), `CRAFT` nas restrições do job (só ele tem `craft`), `CRAFT_MASTERWORK` na trilha. Porta `GameStore` ganha `getRecipe`, `inventoryOf`, `itemWeights`, `changeInventory`, `saveSkills`, `appendAudit` (a cadeia de hash é a mesma dos editores, agora em função compartilhada). Contrato com 7 casos novos, vermelhos antes, verdes em memória e PGlite. A pilha que zera é apagada (o esquema exige `quantity > 0`)
- [x] T-402: `start-craft` (validação, retirada dos insumos), rota HTTP, receitas no catálogo
  - Evidência: `application/start-craft.ts` (job, retirada, ocupado e evento na mesma transação); `POST /v1/characters/:id/actions/craft` (`recipeId` no esquema; 202, 422 com o motivo, 409 BUSY, 400, 401); `Catalog.recipes` e `ActiveJobView.recipeId` (aditivos) nos dois adaptadores e no `http-api.test.ts`
- [x] T-403: resolução, cancelamento com devolução, eventos, auditoria da Obra-Prima
  - Evidência: `resolve-job.ts` `completeCraft` com a receita do job (FR-015, provado trocando a receita no meio) e sorteio semeado pelo id do job (`craftRng` injetável); falha não devolve insumos e a skill sobe (Q4, Q5); Obra-Prima vai para `admin_audit`; cancelamento por saída devolve cada insumo na qualidade em que saiu (Q3). **Achado:** a regeneração do mundo cancelava jobs direto em SQL e perderia os insumos de uma criação; agora devolve (`pg-world-regeneration.test.ts`, vermelho antes)
- [x] T-404: teste de conservação de itens (SC-004)
  - Evidência: `test/application/craft-flow.test.ts` (19 testes): inventário + insumos em jobs ativos constantes no início; resolução tripla concorrente, repetida e pelo reconciliador entrega uma vez só; cancelamento repõe o total; falha injetada no meio desfaz tudo e o reconciliador conclui. Servidor: 515 testes, 99,05% linhas / 94,02% ramos; Gauntlet PASS sem item do `server/`. Risco (fechado no T-601): se o admin aumentar o peso de um item durante a criação, a entrega podia passar do máximo e o job falharia em toda tentativa. A coleta não tem o risco: ela limita a quantidade pelo peso livre na resolução

## Incremento 5 — Tela de criação

- [x] T-501: `craft-view.ts` puro (tenho / preciso, tempo, chance, motivo)
  - Evidência (2026-12-09): `craft-view.test.ts` 7 verdes; motivos com os códigos e a ordem do `validateCraftStart`; tempo pela IMM-004. A chance não é fórmula copiada: o servidor publica `craftRules.successChance` no `/v1/catalog` (teste no `http-api.test.ts`), e sem ela o cliente mostra "—" em vez de inventar. Erros meus no próprio teste, corrigidos: chance do Machado com dificuldade 5,0 (37,5%, não 5%) e o teto de 99%
- [x] T-502: aba "Criar" no Inventário; qualidade no inventário, no detalhe e nas Ações Ativas; diário
  - Evidência: `InventoryScreen` com abas Itens / Criar (`CraftPanel`); uma linha por pilha (item, qualidade), qualidade em texto na lista e no detalhe; `jobLabel` "Criando …"; diário "+1 Machado de Pedra (Excelente) · Artesania +0,1", "A criação de … falhou", "insumos devolvidos", "o mundo foi regenerado"; `api.craft` e `useGame.craft`. A qualidade só existe depois da conclusão, então as Ações Ativas mostram a receita, e a qualidade vem na notificação. `npm run ci` PASS (63 suítes, 406 testes); catraca 64 (baseline 66)
- [x] T-503: prova ao vivo e medição da tela única
  - Evidência (2026-12-09): composição dev (memória) + Next `:9002`, personagem novo online pelo WebSocket. Coleta na Montanha de partida até o servidor recusar por peso (OVERWEIGHT a 30 kg). Pela tela: Martelo habilitado e Machado/Picareta desabilitados por falta de martelo; "Criar Martelo" retirou os insumos na hora (Madeira 10→9, Pedra 12→10) → "+1 Martelo de Pedra (Comum)"; "Criar Machado" → "Criando Machado de Pedra" com barra → "+1 Machado de Pedra (Comum)". Medição, desktop 1280 × 585 e popup 406 × 506: página sem rolagem vertical nem horizontal e nada cortado em Itens, Criar e Mapa; com uma ação em andamento, a lista de receitas rola por dentro (212 de 268 px), como permite a DEC-55
  - Achado de UX, corrigido com teste antes: quem criava pela aba Criar não via o andamento (as Ações Ativas só existiam no Mapa). O Inventário mostra as Ações Ativas enquanto há ação. Os testes antigos que buscavam a região única passaram a olhar o painel do Mapa (o jsdom não esconde o painel inativo)
  - Achado de laboratório: um cliente só HTTP (sem WebSocket) fica offline, e o servidor cancela cada coleta no vencimento (spec 001 Q4). Não é bug; a prova precisa do navegador
  - **Achado de design para o PO (Q11 da spec):** o Machado de Pedra Comum coleta na mesma velocidade do Machado Primitivo, porque pela Q6 só a qualidade acelera. Assim, o "coletar mais rápido com o machado novo" do SC-005 só acontece com Excelente ou Obra-Prima

## Incremento 6 — Editor de Receitas

- [x] T-601: rota admin e auditoria; aba no `/editor`
  - Evidência (2026-12-09): `PUT /v1/admin/recipes/:recipeId` (só admin) valida com o mesmo `recipeErrors` do carregador (FR-001) e recusa a edição que deixa alguma receita inalcançável a partir do personagem novo (FR-016; conta só as que a edição torna inalcançáveis, não as que já eram). Grava e audita `RECIPE_UPSERT` com antes e depois na mesma transação (migração 012). Responde `activeCrafts`: criações em andamento terminam com a receita do início (FR-015), e o editor avisa quantas são. Porta `AdminStore` (`getRecipe`, `upsertRecipe`, `contentGraph`, `countActiveCrafts`) na suíte de contrato, memória e PGlite. `test/application/recipe-editor.test.ts` (7 testes). Servidor: 527 testes, 99,09% linhas / 93,77% ramos
  - Risco do incremento 4 fechado: o Editor de Itens recusa (`WEIGHT_OVERFLOW`) o peso que tornaria impossível a entrega de uma criação em andamento, contando o pior caso entre o produto e a devolução dos insumos (`pendingCraftGrams`); provado nos dois adaptadores
  - Cliente: aba "Editor de Receitas" no `/editor` (`RecipesPanel`) com lista e resumo ("2 Madeira + 3 Pedra → 1 Machado de Pedra"), formulário nas unidades do designer (pontos de skill, segundos, %), insumos por linha; `recipe-draft.ts` com ida e volta exata (6 testes); a auditoria nomeia "receita gravada" e "Obra-Prima criada". `npm run ci` PASS (417 testes); catraca 64 (baseline 66)
  - Prova ao vivo (dev em memória + conta admin local): Machado de Pedra de 10 s para 7 s pelo formulário → aviso "gravada", catálogo e trilha (`RECIPE_UPSERT stone-axe 10000→7000`); Martelo com skill mínima 5,0 recusado, listando Machado, Picareta e Martelo como inalcançáveis. Medição em 1266 × 544 e 406 × 544: sem rolagem de página e nada fora da largura; o formulário de receita rola na própria área (424 de 877 px no desktop)
  - Achados ao vivo, corrigidos com teste antes: (1) com a quarta aba, a barra de abas media 419 px em 406 e "Auditoria" saía da tela no celular; as abas agora quebram linha. (2) A recusa mostrava "servidor.: detalhes"; o ponto final dá lugar aos dois-pontos
  - Não provado ao vivo: o aviso de criação em andamento (exige um jogador criando no mesmo instante); coberto em teste de caso de uso e de tela

## Verificação

- [x] T-701: suítes, cobertura, `npm run ci`, catraca, `next build`; prova ao vivo em desktop e 390 px (SC-005, SC-006)
  - Evidência (2026-12-09), por critério:
    - SC-001: `test/domain/craft.test.ts` (propriedade: Δ maior nunca piora sucesso nem qualidade; mesma semente, mesmo resultado)
    - SC-002: contratos `game-store`, `game-queries` e `admin-store` em memória e PGlite (receitas, pilhas por qualidade, job CRAFT, devolução, resolução idempotente, editor). Servidor 527 testes, **99,04–99,09% linhas / 93,77% ramos** (meta 95/90)
    - SC-003: `test/domain/game-content.test.ts`: verde sobre o `alpha.json`, vermelho sobre receita inalcançável; o validador e o Editor de Receitas recusam
    - SC-004: `craft-flow.test.ts`, "SC-004 — conservação de itens" (resolução repetida e concorrente)
    - SC-006: `npm run ci` PASS (417 testes, Gauntlet 0 regressões, docs); catraca 64 (baseline 66); `next build` verde (`/play` 15,7 kB, `/editor` 9,39 kB)
  - SC-005, prova ao vivo em **390 × 544** (popup; o desktop 1280 × 585 foi provado no T-503), com conta e personagem novos e online pelo WebSocket:
    - coleta de 4 madeiras e 6 pedras na Montanha de partida; na aba Criar, só o Martelo habilitado
    - Martelo pela tela: a primeira tentativa **falhou** e consumiu os insumos (Q4), com o diário "A criação de Martelo de Pedra falhou"; depois **Martelo de Pedra Excelente** e Machado de Pedra Comum; Artesania 0,0 → 0,4
    - qualidade na tela: lista "Martelo de Pedra Excelente ×1" e detalhe "Qualidade: Excelente"
    - com a ação em andamento, "Criando Martelo de Pedra" aparece no próprio Inventário; nenhuma tela com rolagem de página ou corte
    - **não atendido:** coletar madeira com o Machado de Pedra Comum levou 5430 ms, contra 5455 ms com o Primitivo; a diferença é só a skill (6000 / 1,105 contra 6000 / 1,100). Fator de ferramenta 1 nos dois: é a Q11, aberta para o PO
  - **Achado fora da spec, anterior a ela:** `server/test/adapters/ws-gateway.test.ts`, caso "RT01 S-01: quadro de texto com UTF-8 inválido", falhou em 2 de 4 rodadas da suíte completa sob carga (cobertura + navegador + Next ao lado): a espera pelo erro `WS_ERR_*` estoura os 3 s do `eventually`. Passa isolado e nas outras rodadas. A spec 005 não tocou no gateway nem no teste; fica para correção própria. Investigação no mesmo dia, sem causa encontrada:
    - hipótese do heartbeat de 100 ms derrubando a conexão (1006) antes do ataque: uma sonda com o event loop travado não reproduziu
    - 0 falhas em 15 rodadas do arquivo com 6 processos queimando CPU, e 0 em 3 rodadas da suíte completa com cobertura
    - o teste passou a verificar o código de fechamento (1009 e 1007) e a mostrar os erros registrados: se voltar a falhar, a mensagem diz o motivo real. Em aberto até reaparecer

## Q11 — Velocidade da ferramenta por item (decidida pelo PO em 2026-12-09)

- [x] T-801: `toolSpeed` por item (conteúdo e Editor de Itens) × fator de qualidade na coleta
  - Evidência (2026-12-09): `toolSpeed` (gather.ts) usa o maior produto velocidade do item × qualidade entre as ferramentas da etiqueta; teste vermelho antes, verde depois. `ToolInstance.speed` vem do item nos dois adaptadores (contrato do jogo; no PostgreSQL, em `items.effects.tool_speed`). O Editor de Itens preserva e edita o campo (contrato admin, rota HTTP, formulário; sem isso, salvar o Machado pelo editor apagaria a velocidade). Validação no conteúdo e na edição: faixa 0,5–3 e só com etiqueta. `alpha.json`: Machado e Picareta de Pedra ×1,15 (PROVISÓRIO). O detalhe do item no `/play` mostra "Velocidade da ferramenta ×1,15"
  - Servidor 534 testes, 99,05% linhas / 93,95% ramos; `npm run ci` PASS (417), catraca 64
  - Prova ao vivo (dev em memória, personagem novo, Lenhador 10,0 nas duas medições): madeira com o Primitivo 5455 ms; Martelo e Machado de Pedra criados, os dois Comum; madeira com o Machado de Pedra **4743 ms** (= 6000 / 1,1 / 1,15). Fecha o SC-005

