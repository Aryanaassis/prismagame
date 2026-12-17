# 062 — Imposto de importação da cidade — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 (decisão provisória) — meta do PO: "eliminar todas as incoerências do jogo"; regra já decidida na `DEC-89` (Q4); detalhes na `DEC-143`
> **Fontes:** [spec 023](../023-commodities-regionais/spec.md) Q4 ("cidades e reinos cobram imposto de importação ajustável pelo prefeito"), [spec 032](../032-cidades-prefeito/spec.md), [spec 033](../033-mercado-jogadores/spec.md); Manifesto IV 3.2 (0 a 25%).

## Contexto (a incoerência)

O PO decidiu que o Prefeito ajusta o imposto de importação, mas a política da cidade só tem a taxa da terra e a do mercado.

## Decisões de desenho (provisórias, `DEC-143`)

- A política ganha `importTaxPct`, de 0 a 25%, e toda cidade começa em 0.
- É **importada** a commodity que não nasce em nenhum bioma dentro do raio da cidade; os outros itens nunca pagam.
- Na venda do mercado da cidade, o imposto soma à taxa de mercado, sai do que o vendedor recebe e vai para o sumidouro `tax`, como a taxa de hoje.
- Os Relicários, que não são de cidade nenhuma, seguem com a taxa do conteúdo.

## User Stories

- **US-1:** como Prefeito, protejo o produtor local taxando o que vem de fora.
- **US-2:** como vendedor, sei a taxa de importação antes de pôr à venda.

## Acceptance Scenarios

- **Given** imposto de 20% e mercado a 10%, **When** vendo 100 moedas de uma commodity de fora, **Then** recebo 70 e a taxa é 30.
- **Given** a mesma cidade, **When** a commodity nasce num bioma dela, ou o item não é commodity, **Then** pago só os 10%.
- **Given** 26%, **Then** a política é recusada com `INVALID_TAX`.

## Functional Requirements

- **FR-001:** migração 051 e os dois adaptadores guardam a taxa; política sem o campo não mexe nela.
- **FR-002:** `buyOrder` cobra o imposto da commodity importada.
- **FR-003:** o Prefeito edita a taxa na tela Cidades, e o mercado da cidade a mostra.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`p2p-market-flow`, contrato do quadro da cidade, `WorldPanels`).
- [x] **SC-002:** testes afetados verdes nos dois adaptadores e no PostgreSQL real, `tsc` 0 e Gauntlet PASS; a suíte inteira com cobertura rodou logo antes desta spec.
