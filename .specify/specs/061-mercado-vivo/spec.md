# 061 — Mercado que reage ao volume — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 (decisão provisória) — meta do PO: "eliminar todas as incoerências do jogo"; regra já pedida na spec 023; detalhes na `DEC-142`
> **Fontes:** [spec 023](../023-commodities-regionais/spec.md) (cenário "O mercado reage ao volume"), [spec 059](../059-fontes-das-commodities/spec.md); `DEC-80`, `DEC-84`, `DEC-131`.

## Contexto (a incoerência)

A spec 023 diz que cada unidade vendida derruba o preço e que ele volta com o tempo. As fórmulas existem (`volumeFactor`, `decayedVolume`), mas a troca passa sempre volume 0: o Relicário compra sem limite pelo preço cheio. Com as commodities coletáveis (spec 059), isso é moeda sem fim. E o cliente nunca mostra a cotação viva que o servidor já sabia responder.

## Decisões de desenho (provisórias, `DEC-142`)

- Vale só para commodities; os outros itens seguem com preço fixo.
- Cada unidade é cobrada pelo preço do momento: vender 10 rende menos que 10 vezes a primeira.
- O volume é dividido por dois a cada hora, vai de −100 a 100 e fica num contador só por mercador e item (o mesmo lugar do estoque, spec 020): nada de tabela nova nem de varredura.
- A troca confere o preço de novo na conclusão; o diário mostra o que de fato se recebeu ou pagou.

## User Stories

- **US-1:** como comerciante, vejo o preço cair enquanto vendo, e levo a próxima carga a outra região.
- **US-2:** como jogador, vejo no menu do Relicário o preço de agora e o total de vender tudo.

## Acceptance Scenarios

- **Given** o Relicário paga 28 pela Madeira de Lei, **When** vendo 20 de uma vez, **Then** recebo menos que 20 × 28, e a próxima unidade vale menos.
- **Given** o preço caiu, **When** passam horas, **Then** ele volta ao valor da cotação.
- **Given** compro e revendo no mesmo Relicário, **Then** nunca lucro.

## Functional Requirements

- **FR-001:** `tradeGross` soma o preço unidade a unidade a partir do volume de agora; a troca grava o volume novo na mesma transação.
- **FR-002:** `GET …/markets/:id` responde com o volume de agora e o total de vender o que o personagem leva.
- **FR-003:** o menu do Relicário usa essa cotação quando o personagem está ao lado.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`trade-flow`, `market-quotes`, `trade-view`).
- [x] **SC-002:** portões verdes (os mesmos números da spec 060).
- [x] **SC-003:** ao vivo: 20 de Madeira de Lei renderam 165 em vez de 200, e a unidade caiu de 10 para 7.
