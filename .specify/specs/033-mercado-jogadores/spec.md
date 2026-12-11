# Spec 033 — Mercado entre Jogadores por Povoado (Fase III, Item III-5)

**Status:** concluída em 2026-12-11 (`DEC-96`, decisão provisória sob `DEC-65` e `DEC-89`)
**Decisões relacionadas:** DEC-48 (conservação de moeda/itens), DEC-65, DEC-84 (sem teleporte), DEC-89 (mercado local por povoado), DEC-95 (cidades e taxa do Prefeito), DEC-96
**Fonte canônica:** Manifesto Capítulo IV, Artigo 3.2 (Taxa de Mercado de 5% ajustável pelo Prefeito)

## Contexto

Com cidades de jogadores e taxas ajustáveis pelo Prefeito (Spec 032), esta spec entrega o **mercado entre jogadores local por cidade** (sem teleporte de itens nem de moeda, `DEC-84`/`DEC-89`): jogadores presentes nos limites da cidade publicam ordens de venda (itens ficam custodiados na ordem), outros jogadores presentes na mesma cidade compram parcial ou totalmente pagando a taxa da cidade (`city.marketTaxPct`), e ordens abertas podem ser canceladas devolvendo os itens restantes.

## User Stories

### US-1 — Publicar e cancelar ordem de venda local
Como artesão ou coletor dentro dos limites de uma cidade, quero listar itens do meu inventário para venda por um preço unitário, sabendo que posso cancelar a ordem e reaver os itens não vendidos.

### US-2 — Comprar de outro jogador com taxa do Prefeito e conservação exata
Como comprador dentro da mesma cidade, quero comprar toda ou parte de uma ordem aberta, recebendo os itens no meu inventário (respeitando minha capacidade de carga) e transferindo o líquido ao vendedor pelo livro-razão após a taxa da cidade.

## Acceptance Scenarios

```gherkin
Scenario: Venda local entre dois jogadores conserva moeda e itens e aplica taxa da cidade
  Given cidade com marketTaxPct = 5%, vendedor com 10 madeiras e comprador com 100 moedas dentro da cidade
  When vendedor publica ordem de 10 madeiras a 10 moedas cada e comprador compra 4 unidades
  Then comprador paga 40 moedas, taxa é 2 moedas (sumidouro tax) e vendedor recebe 38 moedas no livro-razão
  And comprador recebe 4 madeiras e a ordem segue aberta com 6 unidades restantes

Scenario: Cancelamento devolve exatamente o saldo restante de itens
  Given ordem aberta com 6 madeiras restantes
  When o vendedor cancela a ordem
  Then as 6 madeiras voltam ao inventário do vendedor e a ordem muda para CANCELLED

Scenario: Presença obrigatória na cidade (sem teleporte, DEC-84/89)
  Given personagem fora do raio da cidade
  When tenta publicar, comprar ou cancelar ordem
  Then o servidor recusa com NOT_AT_LOCATION (422)
```

## Functional Requirements

- **FR-001 (Domínio puro):** `server/src/domain/p2p-market.ts` implementa `P2P_MARKET`, `marketFee(gross, taxPct)`, `validateSellOrder(...)` e `computeFill(...)`.
- **FR-002 (Migração):** `039_p2p_market.sql` cria `market_orders` (com índice parcial em ordens abertas por cidade) e adiciona `'P2P_TRADE'` em `coin_ledger`.
- **FR-003 (Portas e adaptadores):** `P2pMarketStore` (`p2p-market-ports.ts`, `memory-p2p-market.ts`, `pg-p2p-market-store.ts`) passa no contrato Memória + PGlite.
- **FR-004 (Casos de uso e HTTP):** `postSellOrder`, `buyOrder`, `cancelOrder`, `listCityOrders` em `server/src/application/p2p-market.ts` + rotas em `city-routes.ts`.
- **FR-005 (Cliente):** Métodos tipados em `api.ts` e tradução de erros em `view-model.ts`.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem taxa da cidade (0% a 25%), preenchimento parcial/total e conservação de moeda/itens.
- [x] **SC-002:** Testes de aplicação, contrato (Memória + PGlite) e HTTP provam publicação, compra parcial, cancelamento, presença obrigatória e capacidade de carga.
- [x] **SC-003:** Todos os portões passam e prova ao vivo em `prismma_live` com migração `039`.
