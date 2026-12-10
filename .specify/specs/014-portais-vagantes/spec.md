# 014 — Portais vagantes — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** CONCLUÍDA em 2026-12-10 · APPROVED em 2026-12-10 (DEC-73, provisória: o objetivo da sessão estende a DEC-65 à spec pedida pelo PO na DEC-69)
> **Fontes:** DEC-69 (pedido do PO); spec 012 (célula de Região); spec 011 (construções); spec 010 (toco e arbusto colhido); spec 006 (loot); Manifesto Cap. II Art. 2 (Fluxo de Ação).
> **Origem:** pedido do PO em 2026-12-10: esconderijos, pontos de interesse e entradas de masmorra como portais que vagueiam só por regiões selvagens. Mecânica de gênero; nada do conteúdo de outro jogo.

## Contexto

- O mundo tem 12.700 células de Região na superfície (spec 012). O que os jogadores fazem deixa marca nelas: tocos e arbustos colhidos (spec 010), paredes, bancadas, passagens e pisos (spec 011).
- O PO quer lugares que só existem onde o mundo está intocado, que andam sozinhos e que somem quando a região é degradada, voltando se ela se recuperar.

## Escopo

- **Selvagem:** uma célula de Região da superfície é selvagem quando quase não tem marcas dos jogadores e é sobretudo terra.
- **Portal:** algumas células têm um lugar fixo para portal, sorteado pela posição da célula. O portal existe enquanto a célula é selvagem e vagueia dentro dela, de ponto em ponto, num caminho que depende só da hora.
- **Tipos na Alfa:** Esconderijo e Ruína, cada um com o seu loot. A entrada de masmorra fica reservada para a spec das masmorras (não há masmorras ainda).
- **Explorar:** ação pelo Fluxo de Ação (job `EXPLORE`), ao lado do portal; uma vez por personagem e portal a cada 24 h.
- **Mapa:** o portal aparece no mapa local, na posição de agora, e no mapa de Região, na célula.
- Fora: entrada de masmorra; portais na caverna; presença de personagens como influência (povoamento) e a sucessão ecológica (DEC-34), que entram quando houver cidades e ecologia; portais que atravessam células.

## User Stories

- **US-1:** como explorador, vejo no mapa de Região onde há portais e vou até um.
- **US-2:** como explorador, chego ao lado do portal, que se move devagar, e exploro o esconderijo: recebo o que ele guarda.
- **US-3:** como jogador, corto a floresta em volta de um portal até virar tocos e o portal some; um dia depois, quando as árvores voltam, ele reaparece.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Portal em região selvagem
  Given uma célula de Região com lugar de portal, sem marcas de jogadores e só de terra
  Then o portal aparece no mapa, num hexágono da célula que muda com a hora

Scenario: Região degradada
  Given a célula do portal com 5 tocos
  Then o portal não aparece, e explorar é recusado com NO_PORTAL
  When os tocos voltam a ser árvores
  Then o portal aparece de novo

Scenario: Explorar
  Given um personagem a até 1 hexágono do portal
  When ele explora
  Then um job EXPLORE de 5 s começa; ao fim, se o portal ainda está a até 2 hexágonos, o loot entra no inventário
  And explorar o mesmo portal de novo antes de 24 h é recusado com ALREADY_EXPLORED
```

## Functional Requirements

- **FR-001 — Regras no conteúdo:** `portals { density, legMs, exploreMs, revisitMs, wildMax, landMin, traces: { objects, biomes }, kinds: [{ id, name, weight, loot }] }`. Na Alfa: densidade 0,06; trecho de 5 min; explorar 5 s; revisita 24 h; até 4 marcas; 60% de terra; marcas: Toco, Arbusto colhido, Parede, Bancada, Passagem e Piso de madeira; Esconderijo (peso 3) e Ruína (peso 2).
- **FR-002 — Lugar de portal:** a célula `(i, j)` da superfície tem lugar de portal quando o sorteio `hash(i, j)` fica abaixo da densidade; o tipo sai de outro sorteio, pelos pesos. Determinístico: o mesmo em todo servidor.
- **FR-003 — Selvagem:** a célula é selvagem quando as marcas (objetos e chãos listados) somam no máximo `wildMax` e a terra é ao menos `landMin` dos hexágonos que existem nela.
- **FR-004 — Vaguear:** os pontos de passagem do trecho `k` são hexágonos de terra da célula sorteados por `hash(i, j, k)`. Na hora `t`, o portal está no hexágono da linha entre o ponto `k` e o `k + 1`, na fração do trecho que já passou (`k = ⌊t / legMs⌋`). A resposta diz quando ele muda de hexágono (`movesAt`).
- **FR-005 — Leitura:** o viewport traz `portals: [{ id, kind, coord, movesAt }]` no raio; o mapa de Região traz `portal: kind` nas células com portal (sai das contagens da spec 012, sem ler hexágonos). O Continente não mostra portais: saber se cada uma das ~84 células de Região dentro de cada célula de Continente é selvagem exigiria as contagens do mundo inteiro a cada leitura. Na caverna, nenhum.
- **FR-006 — Explorar:** `POST /v1/characters/:id/actions/explore { portalId }`. Valida: ocupado (BUSY), portal existe agora (NO_PORTAL), a até 1 hexágono (TOO_FAR), não explorado nas últimas 24 h (ALREADY_EXPLORED), peso do pior caso do loot (OVERWEIGHT). Job `EXPLORE` de `exploreMs`. A resolução confere de novo o portal (a até 2, para o passo dado enquanto se explora); sem ele, cancela com NO_PORTAL. Com ele: sorteia o loot, grava a visita e o evento.
- **FR-007 — Cliente:** o portal desenhado no mapa local (anel que brilha) e no agregado; no menu do hexágono do portal, "Explorar Esconderijo · 5 s" com o motivo quando não dá; o mapa relê na hora do `movesAt` mais próximo.

## Success Criteria

- [x] SC-001: os três cenários acima, nos dois adaptadores. Os cenários rodam na aplicação (`explore-flow.test.ts`, adaptador de memória); a parte que depende do banco (job EXPLORE, visitas, `portalKind` no job ativo) tem contrato rodado na memória e no PGlite.
- [x] SC-002: no mundo da Alfa, entre 500 e 1.000 lugares de portal; o viewport com portais continua abaixo de 100 ms no PGlite. Medido (`scripts/measure-portals.mjs`): 756 lugares em 12.901 células de Região, 459 selvagens hoje (261 Esconderijos, 198 Ruínas; os outros caem no mar ou no litoral). Viewport com portais: raio 12 em 30 / 57 ms (mediana / p95), raio 20 em 53 / 82 ms.
- [x] SC-003: ao vivo em 390 × 844, achar um portal no mapa de Região, ir até ele e explorar; degradar a célula (tocos) e ver o portal sumir. Feito em 2026-12-10: 10 luzes no mapa de Região em volta do personagem; a Ruína P8.-15 andou um hexágono enquanto ele chegava (a tela releu no `movesAt`); "Explorar Ruína" → "Explorando Ruína" → diário "Explorou Ruína: +2 Carne Crua"; de novo, "Você já explorou este portal hoje.". Um admin pôs 5 tocos na célula: a luz e o Explorar sumiram, e a Região mostrou "Toco 5" sem portal; com as árvores de volta, o portal voltou.
- [x] SC-004: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde. Servidor 850 testes (46 só na CI), 99,59% linhas / 94,40% ramos; cliente 488; Gauntlet e Validator PASS; catraca 64; `next build` 14/14.

## Decisões provisórias (DEC-73)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | O que é "influência dos jogadores"? | As marcas que ficam no mundo: tocos, arbustos colhidos, construções e pisos, contados na célula. Presença de personagens fica para quando houver cidades. |
| Q2 | Quanta marca a célula aguenta? | Até 4 (de 91 hexágonos). Cortar uma árvore não espanta o portal; cortar um bosque, sim. Como o toco volta a árvore em 24 h, a região se recupera sozinha. |
| Q3 | Guardar a posição dos portais? | Não: a posição é função da célula e da hora. Nada a processar no servidor, e o cliente pode prever o próximo passo. |
| Q4 | O que dá um portal na Alfa? | Esconderijo: materiais (madeira, pedra, seda); Ruína: carne e peles. A entrada de masmorra espera a spec das masmorras. |
| Q5 | Quantas vezes explorar? | Uma por personagem e portal a cada 24 h. |

## Achados

- **Continente sem portais:** saber se cada uma das ~84 células de Região dentro de uma célula de Continente é selvagem pediria as contagens do mundo inteiro a cada leitura. Só o mapa local e a Região mostram portais (FR-005 ajustado).
- **Selvagem pelas contagens:** a Região decide pelo `lod_counts` da spec 012 (`isWildCounts`), sem ler hexágonos; o viewport e a exploração leem os 91 hexágonos da célula. As duas formas são a mesma regra, com teste.
- **Hash fraco:** o FNV sem finalizador deixava o portal parado entre as pernas; com o `fmix32` do Murmur3, ele anda.
- **459 de 756:** os lugares que caem no mar ou no litoral (menos de 60% de terra) não têm portal; a densidade de 6% ficou dentro da meta mesmo assim.
- **Prova:** personagem sem WebSocket fica offline e a caminhada é cancelada (`OFFLINE`), como deve ser; a prova passou a escolher o personagem na tela antes de andar.
- **Gauntlet:** o medidor de aninhamento lê `/>}` seguido de outra `/` na mesma linha como regex; a linha do comando Explorar foi quebrada como as vizinhas.
- **Sem aviso de degradação por terceiros:** como o renascimento, a mudança feita por outro (aqui, o admin) só aparece na próxima releitura do viewport, no `movesAt` do portal à vista.
