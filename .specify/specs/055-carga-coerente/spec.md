# 055 — Carga coerente — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-16 · **Status:** concluída em 2026-12-16 (meta do PO em 2026-12-16: "eliminar todas as incoerências do jogo"; decisão provisória na `DEC-124`)
> **Fontes:** specs `027` (transporte: SC "compra 100 kg com a carroça"), `020` (mercador), `033` (mercado entre jogadores), `053` (baú), `005`/`006`/`014` (criar, caçar, explorar); `DEC-80`, `DEC-90`, `DEC-109`.

## Contexto (a incoerência)

A carga máxima tinha **duas regras** ao mesmo tempo:

- mercador, baú e mercado entre jogadores somavam o bônus da montaria e do veículo (spec 027);
- coleta, criação, caçada e exploração usavam só a base (30 kg);
- o PostgreSQL tinha um `CHECK (inventory_weight_current <= inventory_weight_max)` com a base, e a memória não conferia nada.

Efeitos: com a carroça, a compra de 100 kg prometida pela spec 027 quebrava a resolução do job no PostgreSQL (passava na memória); quem comprava acima da base não conseguia coletar mais nada; o modo admin (DEC-109) dava erro 500 no PostgreSQL; a tela mostrava "x / 30 kg" mesmo com a carroça.

## Decisões de desenho (provisórias, `DEC-124`)

- **Uma regra só:** capacidade = base do personagem + bônus do transporte ativo (`effectiveCarryCapacity`, spec 027), em toda ação que acrescenta itens.
- **O banco deixa de conferir a base:** a migração 046 tira o `CHECK` da base, porque o limite depende do que se carrega; a aplicação confere a capacidade em cada entrada. Memória e PostgreSQL passam a concordar.
- **Sem leitura a mais no caminho comum (DEC-80):** a coleta só lê o inventário (para achar o transporte) quando a base não basta.
- **Tirar o transporte de quem está carregado:** vender, guardar no baú ou pôr à venda a montaria ou o veículo é recusado com `OVERWEIGHT` se o que sobra passar da capacidade sem ele.
- **A tela mostra a capacidade efetiva:** a leitura do personagem devolve `inventoryWeightMax` já com o transporte.
- **Modo admin:** dá as ferramentas, os equipamentos e os transportes primeiro; depois os recursos, até 50 de cada, só enquanto couberem.

## User Stories

- **US-1:** como mercador com carroça, compro 100 kg e sigo coletando e criando dentro da capacidade da carroça.
- **US-2:** como jogador, vejo na tela a mesma capacidade que o servidor usa.
- **US-3:** como operador, ligo o modo admin sem erro em qualquer banco.

## Acceptance Scenarios

- **Given** um personagem com a carroça e 100 kg de minério, **When** coleta madeira, **Then** a coleta acontece (a capacidade é 150 kg).
- **Given** o mesmo personagem, **When** vende a carroça, **Then** recebe `OVERWEIGHT` e nada muda.
- **Given** um personagem a pé com 30 kg, **When** coleta, **Then** recebe `OVERWEIGHT`.
- **Given** a carroça no inventário, **When** leio o personagem, **Then** `inventoryWeightMax` é 150.000 g.
- **Given** o modo admin no PostgreSQL, **When** o ligo, **Then** ele funciona e o peso fica dentro da capacidade.

## Functional Requirements

- **FR-001 (dados):** migração 046 sem o `CHECK` da base; o contrato prova que memória e PostgreSQL aceitam peso acima da base.
- **FR-002 (aplicação):** `carryCapacity` e `capacityFor` (preguiçosa) num só módulo; coleta (início e conclusão), criação, caçada e exploração usam a capacidade efetiva, como mercador, baú e mercado.
- **FR-003 (tirar o transporte):** venda ao mercador, depósito no baú e ordem de venda no mercado recusam `OVERWEIGHT` quando a saída do transporte deixaria a carga acima da capacidade.
- **FR-004 (leitura):** `GET /v1/characters/:id` devolve a capacidade efetiva.
- **FR-005 (modo admin):** o reforço do modo admin cabe na capacidade.

## Success Criteria

- [x] **SC-001:** cada FR tem teste que falhou antes.
- [x] **SC-002:** portões verdes (servidor com PostgreSQL real, cliente, `tsc`, Gauntlet, `validate.mjs`).
- [x] **SC-003:** no jogo ao vivo, o modo admin liga sem erro e a compra acima da base com transporte conclui.
