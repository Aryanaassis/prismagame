# 056 — Mundo planetário no PostgreSQL — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-16 · **Status:** concluída em 2026-12-16 (meta do PO em 2026-12-16: "eliminar todas as incoerências do jogo"; decisão provisória na `DEC-125`)
> **Fontes:** [spec 048](../048-mundo-escala-terra/spec.md) (atlas planetário, delta esparso), specs `002` (mundo), `009` (caminhada), `019`/`037` (viewport), `049` (travas); `DEC-80`, `DEC-85`, `DEC-113`, `DEC-114`.

## Contexto (a incoerência)

A spec 048 trocou o mundo pré-gravado por **atlas planetário + delta esparso**: só o hexágono que alguém muda vai para a tabela. Isso foi completo no adaptador em memória, mas não no PostgreSQL:

- a regeneração (e a primeira carga) ainda grava o mundo antigo inteiro (`geo-v6`, raio 620: 1,15 milhão de hexágonos na superfície), que discorda do atlas em ~89% dos hexágonos perto do nascimento; o mapa de região (rasterizado do atlas) mostra um bioma e o mapa local (tabela) outro;
- o viewport do PostgreSQL lê só a tabela: fora do raio 620 o mundo some na tela, embora exista para as ações;
- `readArea` (o A*) só usa o atlas quando a área não tem **nenhuma** linha gravada: uma área com uma obra vira buraco;
- as gravações (`UPDATE`) quebram num hexágono que só existe no atlas (coletar uma árvore do atlas falha); o hexágono do atlas vem sem recursos;
- o editor não abre um hexágono do atlas, e "apagar" abre um buraco em vez de devolver o gerado;
- o processo de produção (`main/index.ts`) nem passa o atlas ao PostgreSQL.

## Decisões de desenho (provisórias, `DEC-125`)

- **Uma fonte da verdade:** hexágono = linha da tabela, se houver; senão, a amostra do atlas (terreno, objeto e recursos), nos dois adaptadores.
- **Materializar ao travar para mudar:** `lockTile` de um hexágono só do atlas grava a amostra (`INSERT … ON CONFLICT DO NOTHING`) e trava a linha. Só acontece quando a linha falta, então o caminho comum não paga nada a mais. As gravações também materializam se a linha faltar. Andar (`lockTilePair`) não grava: a tabela cresce com o que muda, não com cada passo.
- **Leituras juntam hexágono a hexágono:** viewport, `tilesInRadius` e `readArea` completam com o atlas o que a tabela não tem.
- **Editor:** abre o hexágono do atlas; "apagar" devolve o hexágono ao gerado.
- **Regenerar o mundo planetário** (`worldMacroScale > 1`): apaga a tabela e não grava o mundo antigo; quem estiver na água ou sob objeto sólido (pelo atlas) volta ao nascimento. A primeira carga também não grava nada.
- **Produção:** `main/index.ts` passa o atlas ao armazém, às consultas e ao editor.
- **O mundo ao vivo** é regenerado pelo fluxo de operação (DEC-85, handoff 6.5): as obras e posses de teste somem.

## User Stories

- **US-1:** como jogador, vejo no mapa local o mesmo bioma que o mapa de região mostra.
- **US-2:** como jogador, coleto uma árvore e construo em qualquer lugar do mundo planetário, sem erro.
- **US-3:** como operador, o editor abre e apaga hexágonos sem abrir buraco no mundo.

## Acceptance Scenarios

- **Given** um hexágono intocado, **When** leio o viewport, a área do A* ou o editor, **Then** vejo a amostra do atlas, com recursos.
- **Given** uma área com uma obra gravada, **When** o A* lê a área, **Then** recebe todos os hexágonos do raio (a obra e o atlas).
- **Given** uma árvore só do atlas, **When** coleto, **Then** a madeira entra e o hexágono passa a existir na tabela com o estoque menor.
- **Given** um hexágono editado, **When** o apago no editor, **Then** ele volta a ser o do atlas.
- **Given** o mundo planetário, **When** regenero, **Then** a tabela fica vazia e ninguém fica na água.

## Functional Requirements

- **FR-001 (leitura travada):** `lockTile` materializa a amostra quando falta; `lockTilePair` devolve a amostra sem gravar; a amostra traz os recursos.
- **FR-002 (gravações):** objeto, chão, camadas modulares, posse e santuário materializam se a linha faltar.
- **FR-003 (área e viewport):** `readArea`, `tilesInRadius` e `viewportSnapshot` completam com o atlas hexágono a hexágono.
- **FR-004 (editor):** `getTile` cai no atlas; `deleteTile` devolve o gerado.
- **FR-005 (regenerar e carregar):** no mundo planetário, nada do mundo antigo é gravado; a realocação usa o atlas.
- **FR-006 (produção):** `main/index.ts` liga o atlas.
- **FR-007 (contrato):** uma suíte de contrato planetária roda os cenários acima na memória e no PostgreSQL com o mesmo atlas.

## Success Criteria

- [x] **SC-001:** a suíte planetária passa nos dois adaptadores; cada FR tem teste que falhou antes.
- [x] **SC-002:** portões verdes (servidor com PostgreSQL real, cliente, `tsc`, Gauntlet, `validate.mjs`).
- [x] **SC-003:** no jogo ao vivo, depois de regenerar, o bioma local do nascimento é o do atlas, a coleta funciona e a tabela só guarda o que mudou.
