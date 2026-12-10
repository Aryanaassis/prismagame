# 016 — Flora: renovação parcial e rendimento por densidade — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** CONCLUÍDA em 2026-12-10 · APPROVED em 2026-12-10 (DEC-75, provisória: o objetivo da sessão estende a DEC-65 às pendências registradas)
> **Fontes:** DEC-35 (tempos de recuperação por recurso: frutas ~8 h, madeira ~24 h); DEC-36 (coleta dependente da densidade, "a forma exata sai da spec de flora, com simulação"); spec 010 (renascimento por processo do servidor); estudo 18 (sem isso todo renovável colapsa).

## Contexto

- Hoje a Árvore dá 5 de madeira e o Arbusto 3 de frutas, sempre o mesmo rendimento por coleta; só voltam quando esgotam (Toco → Árvore em 24 h). Um objeto colhido pela metade fica pela metade para sempre.
- O PO aprovou (DEC-36) que o rendimento caia quando o estoque cai em relação à capacidade, e (DEC-35) tempos de recuperação por recurso.

## Escopo

- **Renovação parcial:** objeto com `renewal { t90Ms }` e estoque abaixo do cheio ganha 1 unidade de cada recurso abaixo do cheio a cada passo; o passo segue a curva logística com T90 = `t90Ms` (de 10% a 90% do cheio). O processo de renascimento da spec 010 faz isso, pelo mesmo índice.
- **Rendimento por densidade:** a quantidade da coleta é o rendimento de hoje × (estoque / capacidade), com a parte fracionária sorteada. Capacidade = o estoque cheio do objeto no conteúdo.
- **Na Alfa:** Árvore com T90 de 24 h; Arbusto com T90 de 8 h. Pedra, Rocha e Veio não renovam por aqui (spec 015).
- Fora: sucessão de biomas (DEC-34); renovação de objetos sem estoque cheio no conteúdo; efeito de estação.

## User Stories

- **US-1:** como lenhador, tiro madeira de uma árvore cheia com o rendimento de sempre; quanto mais a esgoto, menos cada golpe rende.
- **US-2:** como coletor, deixo um arbusto pela metade e ele se recupera sozinho em horas, sem precisar ser destruído.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Rendimento cai com o estoque
  Given uma Árvore com 5 de 5 e um rendimento de 1
  Then a coleta dá 1
  Given a Árvore com 2 de 5 e um rendimento de 1
  Then a coleta dá 1 com chance 40% e 0 com chance 60%

Scenario: Renovação parcial
  Given um Arbusto com 1 de 3 de frutas, T90 de 8 h
  When chega a hora marcada
  Then ele passa a 2 de 3 e marca a hora da próxima unidade; ao chegar a 3 de 3, não marca mais

Scenario: Esgotado continua como antes
  Given uma Árvore com 1 de 5
  When a coleta tira a última unidade
  Then ela vira Toco, que volta a Árvore em 24 h (spec 010)
```

## Functional Requirements

- **FR-001 — Conteúdo:** `renewal?: { t90Ms }` no objeto; só vale em objeto com estoque cheio no conteúdo e que não renasce em outro (`regrowth`). Na Alfa: Árvore 24 h, Arbusto 8 h.
- **FR-002 — Passo logístico:** com `K` o cheio, `r = ln 81 / t90Ms`, `L(x) = ln(x / (K + ½ − x))` e `x` no mínimo ½, o tempo de `S` a `S + 1` é `(L(S + 1) − L(S)) / r`. Com vários recursos, o próximo passo é o menor entre os que estão abaixo do cheio.
- **FR-003 — Coleta:** depois de tirar, se o objeto não esgotou e renova, a hora da próxima unidade é marcada; esgotado, vale o `depletedInto` da spec 010.
- **FR-004 — Processo:** o hexágono vencido com objeto que renova e estoque abaixo do cheio ganha 1 de cada recurso abaixo do cheio e é remarcado, ou fica sem hora quando enche. O resto segue a spec 010.
- **FR-005 — Densidade:** `quantidade = ⌊rendimento × S / K⌋ + (sorteio < fração ? 1 : 0)`, limitada pelo estoque e pelo peso. Sem capacidade conhecida (objeto fora do conteúdo), vale o rendimento de antes.
- **FR-006 — Cliente:** objeto parcial com hora marcada mostra "Cresce +1 em ~N h" no lugar de "Rebrota".

## Success Criteria

- [x] SC-001: os três cenários acima, nos dois adaptadores (o processo lê o estoque do hexágono vencido). `flora.test.ts` (domínio), `flora-flow.test.ts` (coleta e processo), contrato `lockDueRegrowths` com o estoque na memória e no PGlite.
- [x] SC-002: simulação de uma Árvore colhida de hora em hora por 7 dias, com e sem densidade: total colhido e quanto tempo ela passa esgotada; e o tempo de 1 a 5 sem coleta (perto da T90). `scripts/simulate-flora.mjs`: rendimento 1, sem densidade 30 de madeira e 138 h de 168 como Toco, com densidade 25 e 107 h; rendimento 2, 35 e 147 h contra 30 e 133 h; de 1 a 5 sem coleta, 20,8 h (T90 24 h).
- [x] SC-003: ao vivo em 390 × 844, colher um Arbusto pela metade e ver "Cresce +1 em ~N h"; com o processo em tempo curto, ver a fruta voltar. Feito em 2026-12-10 com a T90 do Arbusto em 4 min: "Colheu Arbusto: +2 Frutas", o menu mostrou "Cresce +1 em instantes", depois "~2 min" (1 → 2), e aos ~170 s o Arbusto estava cheio, sem hora.
- [x] SC-004: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde. Servidor 874 testes (48 só na CI), 99,58% linhas / 94,26% ramos; cliente 494; Gauntlet e Validator PASS; catraca 64; `next build` 14/14.

## Decisões provisórias (DEC-75)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | Que forma para a densidade? | Linear em S/K, com a fração sorteada: o valor esperado é exato e o rendimento nunca passa do de hoje. |
| Q2 | Que curva de renovação? | Logística discreta, uma unidade por vez, com T90 do conteúdo (DEC-35). |
| Q3 | Quanto a renovação parcial dá? | 1 unidade por passo, de cada recurso abaixo do cheio. |
| Q4 | E o objeto esgotado? | Continua a spec 010 (Toco volta a Árvore inteira em 24 h). |

## Achados

- **Colheita de hora em hora ainda esgota a árvore:** a densidade não salva quem colhe sem parar; ela tira menos por golpe e a árvore passa 31 h a menos como Toco na semana (rendimento 1). Colher com folga rende mais por golpe.
- **A última unidade fica difícil:** com 1 de 5, sai com chance de 20% por golpe (rendimento 1). É o efeito pedido pela DEC-36; um golpe pode render 0 e o diário diz "+0".
- **A tela atualiza pela hora marcada:** o cliente lê o viewport de novo 10 s depois de cada hora (spec 010); entre uma leitura e outra o menu pode dizer "em instantes" por até ~10 s depois da hora.
- **A falha única do cliente na spec 015 não voltou:** mais duas rodadas completas, uma logo depois do `next build`, 494/494 (log guardado desta vez).

