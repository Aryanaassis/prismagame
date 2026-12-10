# 015 — Prospecção e minério — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** CONCLUÍDA em 2026-12-10 · APPROVED em 2026-12-10 (DEC-74, provisória: o objetivo da sessão estende a DEC-65 às pendências registradas)
> **Fontes:** DEC-31 (prospecção cada vez mais rara até acabar; renovação geológica extremamente lenta); DEC-35 (pedra e minério em escala geológica); DEC-68 (veio não volta até esta spec); spec 010 (ciclo de vida dos objetos); spec 009 (caverna); Manifesto Cap. II Art. 2 (Fluxo de Ação).

## Contexto

- A caverna tem Rocha (3 de pedra) e Veio (2 de pedra), que se esgotam e abrem o hexágono (spec 010). O Veio ainda não dá minério e nada volta.
- O PO decidiu (DEC-31) que veios se esgotam, que novos surgem por prospecção com chance cada vez menor a cada descoberta, até acabar, e que há renovação geológica, extremamente lenta.

## Escopo

- **Minério:** item Minério de Cobre; o Veio passa a dar minério (com picareta) e um pouco de pedra.
- **Renovação geológica:** o Veio esgotado vira "Veio esgotado", que volta a Veio em 180 dias (pelo processo de renascimento da spec 010).
- **Prospectar:** ação pelo Fluxo de Ação (job `PROSPECT`) numa Rocha a até 1 hexágono, na caverna, com picareta. Ao fim, com a chance de agora, a Rocha vira Veio. A chance cai a cada veio achado no mundo, até zero.
- Fora: fundição e o que se faz com o minério (spec de metalurgia); outros minérios; prospecção na superfície; rendimento por densidade (DEC-36, spec de flora).

## User Stories

- **US-1:** como minerador, quebro um Veio com a picareta e recebo minério de cobre.
- **US-2:** como prospector, examino a rocha da caverna e às vezes acho um veio novo; com o tempo, todo mundo acha cada vez menos, até não haver mais o que achar.
- **US-3:** como jogador paciente, volto a um veio esgotado meses depois e ele se renovou.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Minerar um veio
  Given um personagem com picareta ao lado de um Veio
  When ele minera o minério
  Then recebe minério de cobre; esgotado o veio, o hexágono fica com "Veio esgotado", que volta a Veio em 180 dias

Scenario: Prospectar
  Given um personagem com picareta ao lado de uma Rocha, na caverna, com 0 veios achados no mundo
  When ele prospecta e o sorteio fica abaixo da chance base
  Then a Rocha vira Veio, o contador do mundo sobe 1 e a skill de mineração pode subir
  When o sorteio fica acima da chance
  Then a Rocha continua e o diário diz que nada foi achado

Scenario: Cada vez mais raro até acabar
  Given o contador do mundo em metade do orçamento
  Then a chance é metade da base
  Given o contador no orçamento
  Then prospectar é recusado com NOTHING_LEFT
```

## Functional Requirements

- **FR-001 — Conteúdo:** item `copper-ore` (Minério de Cobre, recurso, 1.500 g); recurso `copper-ore` (mineração, exige `pickaxe`, 10 s); Veio com estoque `{ copper-ore: 2, stone: 1 }`, `depletedInto: VEIN_SPENT`; objeto `VEIN_SPENT` (Veio esgotado, não bloqueia, `regrowth: { into: VEIN, afterMs: 180 dias }`); `prospecting { object: ROCK, into: VEIN, baseChance, budget, timeMs, requiredToolTag, skillId, gainChance, gainAmount }`. Na Alfa: chance base 0,25; orçamento 5.000 veios; 12 s; picareta; mineração.
- **FR-002 — Chance:** `chance = baseChance × (1 − achados / budget)`, nunca abaixo de 0. Os achados são um contador do mundo, guardado e travado na transação que conclui a prospecção.
- **FR-003 — Começar:** `POST /v1/characters/:id/actions/prospect { target }`. Valida: ocupado (BUSY), na caverna e com uma Rocha no alvo (NOT_PROSPECTABLE), a até 1 hexágono (NOT_AT_LOCATION), com a ferramenta (MISSING_TOOL), chance de agora maior que zero (NOTHING_LEFT). Job `PROSPECT` de `timeMs`.
- **FR-004 — Concluir:** trava o contador e o hexágono. Se o alvo não é mais Rocha, cancela (TARGET_GONE). Senão sorteia (pelo job) contra a chance de agora: achou, a Rocha vira Veio com o estoque dele e o contador sobe; não achou, nada muda. Em ambos, a skill pode subir; o evento diz `found`.
- **FR-005 — Cliente:** no menu do hexágono de Rocha, grupo "Prospectar" com o tempo e o motivo quando não dá; diário "Achou um Veio! · Mineração +0,1" ou "Prospectou: nada achado"; Ações Ativas "Prospectando".

## Success Criteria

- [x] SC-001: os três cenários acima, nos dois adaptadores (contador do mundo e job PROSPECT com contrato). Cenários em `prospect-flow.test.ts` (memória); contador e job PROSPECT com contrato na memória e no PGlite.
- [x] SC-002: a curva de raridade simulada com o orçamento da Alfa: quantas prospecções em média para achar o 1º, o 2.500º e o 4.900º veio. `scripts/simulate-prospect.mjs`: esperado 4, 8 e 198 prospecções (simulado 4,1, 8,7 e 206); o último veio pede 20.000; o orçamento inteiro, ~182 mil prospecções (159 mil na simulação semeada).
- [x] SC-003: ao vivo em 390 × 844, descer à caverna, prospectar uma Rocha até achar um Veio e minerar o minério. Feito em 2026-12-10: descida pela entrada ao lado do nascimento; 14 prospecções na Rocha (21, −123), a 14ª "Achou um Veio! · Mineração +0,1"; "Minerar Veio: Minério de Cobre" duas vezes (+1 cada) e "Pedra" uma; o hexágono virou "Veio esgotado", "Rebrota em ~180 dias".
- [x] SC-004: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde. Servidor 866 testes (48 só na CI), 99,57% linhas / 94,43% ramos; cliente 494; Gauntlet e Validator PASS; catraca 64; `next build` 14/14.

## Decisões provisórias (DEC-74)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | Que minério? | Cobre, o primeiro da Idade do Metal; outros vêm com a metalurgia. |
| Q2 | Quanto tempo a renovação geológica? | 180 dias para o Veio esgotado voltar a Veio: "extremamente lenta" em escala de jogo, mas mensurável. A Rocha e a Pedra da superfície não voltam. |
| Q3 | Como a chance cai? | Linear no contador do mundo: `base × (1 − achados / orçamento)`. Simples de explicar e de medir; o orçamento é o total de veios novos que o mundo pode dar. |
| Q4 | Chance base e orçamento? | 25% e 5.000 (o mundo já nasce com ~4% da rocha da caverna em veios). |
| Q5 | Skill muda a chance? | Não nesta spec: a raridade é do mundo, não do personagem. A skill sobe com a prática. |
| Q6 | Onde? | Só na caverna, na Rocha. |

## Achados

- **Dois botões com o mesmo nome:** o Veio dá minério e pedra, e as duas linhas se chamavam "Minerar Veio" para o leitor de tela. Objeto com mais de um recurso agora diz o que sai ("Minerar Veio: Minério de Cobre").
- **"Rebrota em ~4320 h":** ilegível para a renovação geológica; acima de 3 dias, o menu fala em dias ("Rebrota em ~180 dias").
- **13 prospecções sem achar** (2,4% de chance com 25%): conferido o primeiro sorteio do gerador semeado pelo id do job em 20 mil ids (24,8% abaixo de 0,25); foi azar. A 14ª achou.
- **Limite por IP na prova:** as leituras rápidas do script da prova bateram no limite de 20 por segundo ("Muitas tentativas"); é o limite funcionando, não defeito.
- **Um teste do cliente falhou uma vez** logo depois do `next build` e não se repetiu em duas rodadas completas (494/494); não foi possível ver qual, e fica anotado.

