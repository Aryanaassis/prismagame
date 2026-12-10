# 017 — Terraformação intencional — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** CONCLUÍDA em 2026-12-10 · APPROVED em 2026-12-10 (DEC-76, provisória: o objetivo da sessão estende a DEC-65 às pendências registradas)
> **Fontes:** DEC-34 (a ação dos jogadores pode mudar o bioma; terraformar de propósito é muito demorado e custoso); spec 011 (o chão construído já troca o bioma do hexágono); spec 014 (a floresta restaurada traz os portais de volta); spec 015 (contador do mundo).

## Contexto

- A mudança de bioma por efeito da ação já existe: o piso construído (spec 011) troca o chão do hexágono, e a degradação (spec 014) tira os portais de uma região.
- Falta o caminho de volta, de propósito: transformar um campo aberto em floresta. A DEC-34 pede que seja "incrivelmente demorado e custoso".

## Escopo

- **Ação TERRAFORM** no hexágono onde o personagem está, na superfície: cada ação é um passo da transição do bioma, custa itens e tempo e sobe uma skill.
- **Progresso coletivo por hexágono:** os passos de qualquer personagem somam no contador do mundo do hexágono (spec 015). Quando chegam ao total, o chão vira o bioma de destino e o contador volta a zero.
- **Na Alfa, "Reflorestar":** Planície, Estepe, Savana, Ermo ou Badlands → Floresta; 10 Frutas (as sementes) e 10 min por passo; 1.000 passos (~167 h de trabalho e 10.000 frutas); skill Coleta.
- Fora: outras transições; perda do progresso com o tempo; objetos nascendo no bioma novo (a floresta nasce sem árvores; o mundo de 1 m não planta sozinho); sucessão natural sem jogadores.

## User Stories

- **US-1:** como clã que quer de volta os portais de uma região degradada, reflorestamos um campo, passo a passo, juntando o trabalho de todos.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Um passo
  Given um personagem numa Planície com 10 Frutas e o contador do hexágono em 41
  When conclui Reflorestar
  Then perde 10 Frutas, o contador vai a 42 e o diário diz "Reflorestou: 42/1000"

Scenario: O último passo
  Given o contador em 999
  When conclui Reflorestar
  Then o chão vira Floresta, o contador volta a 0 e o diário diz "O hexágono virou Floresta!"

Scenario: Recusas
  Given um personagem em Floresta, na caverna, ocupado ou sem as frutas
  Then Reflorestar é recusado (NOT_TERRAFORMABLE, BUSY ou MISSING_INPUTS)
  And se o chão mudou ou as frutas sumiram antes da conclusão, o job é cancelado sem gastar nada
```

## Functional Requirements

- **FR-001 — Conteúdo:** `terraforming: [{ id, name, from[], to, inputs, steps, timeMs, skillId, gainChance, gainAmount }]`; biomas, itens e skill existentes, `from` sem o `to`, um bioma em no máximo um `from`.
- **FR-002 — Início:** no próprio hexágono, nível 0, livre, com a transição do chão e os itens; a duração é a do tempo base com a skill (como a coleta).
- **FR-003 — Conclusão:** relê o chão e o inventário com trava; sem transição ou sem itens, cancela (TARGET_GONE, MISSING_INPUTS). Senão consome os itens, soma 1 ao contador `tf:<id>:<q>:<r>`, e no total troca o chão e zera o contador; skill e evento.
- **FR-004 — HTTP:** `POST /actions/terraform` sem corpo; o catálogo leva as transições.
- **FR-005 — Cliente:** grupo "Terraformar" no menu do próprio hexágono com o nome, o custo e o tempo; diário com o passo e o total.

## Success Criteria

- [x] SC-001: os três cenários acima (memória; o contador e o job TERRAFORM com contrato nos dois adaptadores). `terraform-flow.test.ts` (passo, último passo, recusas, cancelamentos sem gasto); contrato do job TERRAFORM e do contador com o maior nome possível na memória e no PGlite; rota com 422 no HTTP.
- [x] SC-002: o custo total da Alfa: tempo de trabalho e frutas de um reflorestamento, sozinho e em 10. 10.000 Frutas; sozinho, 166,7 h de trabalho (151,5 h com Coleta 100); em 10, 16,7 h de cada um. As frutas são o custo maior: um Arbusto dá 3 e se renova em ~8 h (spec 016), ~3.300 colheitas de arbusto cheio.
- [x] SC-003: ao vivo em 390 × 844, com conteúdo de prova de 2 passos, reflorestar uma Planície e ver o chão virar Floresta. Feito em 2026-12-10 em Colinas (21, −120), posta na transição da prova porque o nascimento não tem Planície perto: o menu mostrou "Terraformar · Floresta · 4,5 s · 10 Frutas por passo · 2 passos"; o diário, "Reflorestar: 1/2 · Coleta +0,1" e "O hexágono virou Floresta!"; o hexágono passou a Floresta.
- [x] SC-004: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde. Servidor 885 testes (49 só na CI), 99,56% linhas / 94,12% ramos; cliente 497; Gauntlet e Validator PASS; catraca 64; `next build` 14/14.

## Decisões provisórias (DEC-76)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | Onde se terraforma? | No hexágono do personagem, na superfície. |
| Q2 | O progresso é de quem? | Do hexágono: soma de todos, no contador do mundo. |
| Q3 | Quanto custa? | 1.000 passos de 10 min e 10 Frutas: ~167 h de trabalho e 10.000 frutas. |
| Q4 | Quando se gasta? | Na conclusão de cada passo; sem os itens, cancela sem gastar. |
| Q5 | A floresta nova tem árvores? | Não nesta spec. |

## Achados

- **O nome do botão no menu:** a linha mostra só o destino ("Floresta"); o nome completo, "Reflorestar: Floresta", fica para o leitor de tela, como nas outras linhas do menu.
- **O progresso não aparece no menu:** o contador do hexágono não vai no viewport; quem chega a um hexágono pela metade só vê o progresso no diário, depois do primeiro passo. Fica para quando houver um sinal de terraformação no mapa.
- **A floresta nova nasce sem árvores** (Q5): o bioma muda, os objetos não. A área do hexágono mudou na hora no mapa ("Colinas 88% · Floresta 12%").

