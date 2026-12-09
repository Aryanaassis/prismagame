# 005 — Lei da Forja — Plano Técnico

> **Spec:** [`spec.md`](spec.md) · **Dono:** Arquiteto de Sistemas · **Revisão:** 2026-12-09 · **Status:** IN_PROGRESS
> Decisões: DEC-47, DEC-48, DEC-27, DEC-55, DEC-56.

## Estratégia

Sete incrementos, cada um entregável sozinho, com TDD e prova. A regra de jogo é pura, no anel 0 do servidor (`server/src/domain`). Os casos de uso só orquestram a transação. O cliente só desenha e pede.

1. **Regras puras da Forja** (FR-003 a FR-006, FR-008, FR-009). `domain/quality.ts` (escala ordenada, fator de coleta, bônus do artesão) e `domain/craft.ts` (Δ, chance de sucesso, sorteio de qualidade, validação de início, resolução). Semente por job (`seedFromJobId`), para que a mesma criação sempre dê o mesmo resultado. Testes de propriedade: Δ maior nunca piora a chance nem a distribuição de qualidade.
2. **Conteúdo** (FR-001, FR-016, FR-017). Receitas no esquema e no validador de conteúdo; `alpha.json` com Artesania, Martelo, Machado e Picareta de Pedra; teste de alcançabilidade sobre o grafo do conteúdo (verde no `alpha.json`, vermelho num exemplo inalcançável).
3. **Inventário por qualidade** (FR-007, FR-008). Migração 010: `character_inventory` ganha `quality` na chave, tudo o que existe vira Comum. Adaptadores memória e PostgreSQL, contrato. A coleta usa a melhor ferramenta da etiqueta e divide a duração pelo fator de qualidade. Protocolo do inventário com qualidade; o cliente continua aceitando o formato antigo durante a transição.
4. **Ação CRAFT no servidor** (FR-002, FR-010 a FR-012). Migração 011: job CRAFT com a receita do início guardada no próprio job. `start-craft` (validação + retirada dos insumos na mesma transação), resolução (entrega, skill, evento, auditoria da Obra-Prima), cancelamento com devolução. Rota `POST /v1/characters/:id/actions/craft`; receitas no `GET /v1/catalog`. Teste de conservação de itens (SC-004).
5. **Tela de criação no `/play`** (FR-013, FR-014, FR-011). Aba "Criar" no Inventário (DEC-56): receitas com insumos (tenho / preciso), tempo, chance e motivo de impossibilidade; qualidade no inventário, no detalhe e nas Ações Ativas; diário e notificação. Medição da tela única (DEC-55).
6. **Editor de Receitas** (FR-015). Aba no `/editor`, rota admin com auditoria; efeito declarado: vale para criações novas.
7. **Verificação** (SC-001 a SC-006).

## Arquivos

| Arquivo | Ação | Incremento |
|---|---|---|
| `server/src/domain/quality.ts`, `craft.ts` + testes | criar | 1 |
| `server/src/domain/content.ts`, `game-content.ts`, `server/content/alpha.json` + testes; `server/test/content/reachability.test.ts` | editar/criar | 2 |
| `server/migrations/010_inventory_quality.sql`; adaptadores memória e PostgreSQL; contrato do `GameStore` | criar/editar | 3 |
| `server/src/domain/gather.ts`, `application/start-gather.ts` | editar | 3 |
| `server/migrations/011_craft_job.sql`; `domain/action-job.ts`; `application/start-craft.ts`, `resolve-job.ts`, `reconcile-jobs.ts`; `adapters/http` | criar/editar | 4 |
| `src/lib/game-client/protocol.ts`, `api.ts`, `view-model.ts`, `journal.ts`, `inventory-view.ts`, `craft-view.ts` (novo) | editar/criar | 3–5 |
| `src/components/play/InventoryScreen.tsx`, `CraftPanel.tsx` (novo), `ActivityPanels.tsx` | editar/criar | 5 |
| `src/components/editor/RecipesPanel.tsx` (novo), `EditorScreen.tsx`, `src/hooks/useEditor.ts` | criar/editar | 6 |

## Riscos

| Risco | Mitigação |
|---|---|
| A chave do inventário muda e quebra consultas, exportação LGPD e exclusão de conta | contrato dos dois adaptadores cobre leitura, escrita, exportação e exclusão; migração testada no PostgreSQL de teste |
| Retirar insumos no início e devolver no cancelamento duplica ou perde itens | tudo na mesma transação do job; teste de conservação com resolução repetida e concorrente |
| Valores provisórios (DEC-56) mudam depois | ficam no conteúdo ou em constantes nomeadas e marcadas PROVISÓRIO, com teste da forma (monotonia), não só dos números |
| Cliente antigo recebe inventário com qualidade | o protocolo novo é aditivo e o cliente aceita os dois formatos até o incremento 5 |

## Verificação

- [ ] Servidor: suíte verde, contratos memória e PostgreSQL, cobertura ≥ 95% linhas / ≥ 90% ramos
- [ ] Cliente: `npm run ci` PASS, catraca sem regressão, `next build` verde
- [ ] Ao vivo, desktop e 390 px: o laço coletar → criar → coletar mais rápido; tela única medida
