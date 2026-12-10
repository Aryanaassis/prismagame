# 010 — Coleta por objeto e renascimento — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** CONCLUÍDA em 2026-12-10 (aprovada pela DEC-68, provisória pela DEC-65)
> **Fontes:** Manifesto Cap. II Art. 2 (Fluxo de Ação); DEC-31 (minério finito, renovação geológica lenta), DEC-32 (recolonização), DEC-35 (tempos de recuperação), DEC-48 regra 3 (mundo vivo), DEC-62 (chão + objeto); [estudo 17](../../../docs/study/17-ecologia-autossustentavel.md), [estudo 18](../../../docs/study/18-tempo-de-recuperacao.md), [estudo 21](../../../docs/study/21-mundo-de-1-metro.md) §3.6; specs 001 (coleta), 008 (objetos), 009 (nível do personagem).
> **Origem:** terceira spec da sequência 008 a 013 (estudo 21 §6).

## Contexto

- Desde a spec 008 a coleta tira do estoque do objeto do hexágono, e o objeto esgotado some. Mas nada volta: uma árvore cortada deixa o chão vazio para sempre. A DEC-48 (regra 3, mundo vivo) exige que renascimento e estoque sejam processos do servidor.
- Na caverna (spec 009) a coleta é recusada com `WRONG_LEVEL`: a rocha que cerca as galerias não se minera, e o personagem não abre caminho.
- O menu chama tudo de "Coletar". Num mundo de objetos, a ação tem o verbo do objeto: cortar a árvore, colher o arbusto, quebrar a pedra, minerar a rocha e o veio.

## Escopo

- Coleta no nível do personagem, incluindo minerar na caverna.
- Objeto esgotado que vira outro objeto (árvore → toco, arbusto → arbusto colhido) ou some (pedra, rocha, veio).
- Renascimento: um processo do servidor devolve o objeto inteiro depois do tempo do conteúdo.
- Verbo da ação por objeto, no conteúdo; tempo de rebrota visível no menu do hexágono.
- Fora: prospecção de veios novos e a renovação geológica da DEC-31 (pedra e minério não voltam nesta spec); rendimento que cai com a densidade (DEC-36, que pede estoques maiores que os de um objeto de 1 m); sucessão de bioma (DEC-34); itens de minério (o veio rende pedra até haver metalurgia).

## User Stories

- **US-1:** como jogador, ao lado de uma árvore, escolho "Cortar Árvore"; quando a madeira acaba, fica um toco onde dá para passar, e um dia depois a árvore volta.
- **US-2:** como jogador na caverna, mino a rocha ao meu lado; quando ela acaba, o hexágono abre e eu ando por ele.
- **US-3:** como jogador, vejo no menu de um toco ou de um arbusto colhido quando ele volta.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Cortar a árvore até o fim
  Given um personagem ao lado de uma Árvore com 1 de madeira
  When a coleta de madeira termina
  Then o hexágono passa a ter um Toco, sem estoque e sem bloquear o passo
  And o Toco tem hora de rebrota = agora + 24 h (conteúdo)

Scenario: Renascimento por processo do servidor
  Given um Toco cuja hora de rebrota já passou
  When o processo de renascimento do servidor roda
  Then o hexágono volta a ter uma Árvore com o estoque cheio (5 de madeira) e sem hora de rebrota

Scenario: Ninguém fica preso dentro de uma árvore
  Given um personagem parado sobre um Toco vencido
  When o processo de renascimento roda
  Then a Árvore não volta enquanto ele estiver ali; o renascimento é adiado

Scenario: Minerar na caverna abre caminho
  Given um personagem na caverna ao lado de uma Rocha com 1 de pedra
  When a mineração termina
  Then ele recebe pedra, a Rocha some, e o hexágono passa a ser transitável
  And a Rocha não volta (DEC-31: renovação geológica fica para a spec de prospecção)

Scenario: Verbo e rebrota no menu
  Given o catálogo com o verbo de cada objeto
  Then o menu mostra "Cortar Árvore", "Colher Arbusto", "Quebrar Pedra", "Minerar Rocha"
  And num Toco mostra "Rebrota em ~N h"
```

## Functional Requirements

- **FR-001 — Coleta no nível:** `gather` lê o hexágono no nível do personagem (spec 009). A recusa `WRONG_LEVEL` deixa de existir. As regras da coleta (alcance de 1 m, ferramenta, skill, estoque) não mudam.
- **FR-002 — Objeto esgotado:** quando o estoque de um objeto chega a zero, ele vira `depletedInto` (outro objeto do catálogo) ou, sem `depletedInto`, sai do hexágono. Tudo na mesma transação da coleta (IMM-007).
- **FR-003 — Renascimento:** um objeto pode ter `regrowth: { into, afterMs }`. Ao surgir no hexágono por esgotamento, a hora de rebrota é gravada (`hex_tiles.regrows_at`). Um processo periódico do servidor troca os objetos vencidos pelo `into`, com o estoque inicial dele, e limpa a hora. Em lotes, pela ordem da hora, com índice parcial: o custo é o dos hexágonos vencidos, não o do mundo.
- **FR-004 — Ninguém preso:** se o `into` bloqueia o passo e há personagem no hexágono, o renascimento é adiado por `regrowRetryMs`.
- **FR-005 — Verbo:** cada objeto coletável tem `verb` no conteúdo (Cortar, Colher, Quebrar, Minerar). O catálogo o entrega ao cliente.
- **FR-006 — Conteúdo da Alfa:** Toco (`STUMP`, não bloqueia, sem estoque, vira Árvore em 24 h, DEC-35); Arbusto colhido (`BUSH_BARE`, não bloqueia, vira Arbusto em 8 h, DEC-35); Árvore → Toco; Arbusto → Arbusto colhido; Pedra, Rocha e Veio somem. Validação: `depletedInto` e `regrowth.into` existem no catálogo; `afterMs` > 0; sem ciclo de esgotamento.
- **FR-007 — Viewport:** cada hexágono traz `regrowsAt` (ou nulo). O editor (Cap. V) que troca o objeto de um hexágono recalcula a hora: com `regrowth`, agora + `afterMs`; sem, nula (efeito declarado sobre o mundo existente, DEC-48 regra 3).
- **FR-008 — Cliente:** o menu usa o verbo ("Cortar Árvore · Madeira"); o diário diz "Cortou", "Colheu", "Quebrou", "Minerou"; Toco e Arbusto colhido têm desenho próprio e mostram "Rebrota em ~N h"; na caverna, a Rocha e o Veio ao lado oferecem "Minerar".

## Success Criteria

- [x] SC-001: o ciclo cortar → toco → árvore de volta roda no servidor de desenvolvimento com o tempo de rebrota encurtado por um conteúdo de teste. Com rebrota de 20 s: a árvore ao lado foi cortada até virar Toco ("rebrota em 19,6 s"), o personagem pisou no toco, saiu, e a Árvore voltou com 5 de madeira. Pela tela em 390 × 844: grupo "Cortar", Toco desenhado, "Rebrota em instantes", e o mapa trocou o toco pela árvore sozinho, uns 30 s depois, sem nenhuma ação.
- [x] SC-002: ao vivo, na caverna, minerar a rocha ao lado abre o hexágono e o personagem anda por ele. Rocha em (21, −123): o passo foi recusado com `BLOCKED`; minerada até o fim (3 de pedra), sumiu, e o passo seguinte entrou nela.
- [x] SC-003: o processo de renascimento com 10.000 hexágonos vencidos termina cada lote de 500 em menos de 200 ms (PGlite). Medido (`server/scripts/measure-regrowth.mjs`): 20 lotes, mediana 20,4 ms, máximo 36,4 ms, os 10.000 renascidos.
- [x] SC-004: servidor 741 testes (99,6 % linhas, 94,38 % ramos); cliente 465; Gauntlet 0 regressões; catraca de tipos 64; `next build` verde.

## Achados da implementação e da prova

- **Lote lento:** com um `UPDATE` por hexágono, o lote de 500 levava mediana 140 ms e máximo 216 ms, acima da SC-003. A gravação do lote virou um comando só (`writeTileObjects`, `jsonb_to_recordset`): 20 ms.
- **O mapa não via o renascimento:** o processo do servidor não gera evento para o jogador, e o mapa só mostraria a árvore na próxima ação. O cliente relê o viewport quando vence o renascimento mais próximo à vista, com a folga do intervalo do processo (10 s).
- **Verbo só no nome acessível:** na primeira prova o menu mostrava o grupo "Coletar" com a linha "Madeira". O grupo passou a levar o verbo do objeto ("Cortar").
- **Prova pela API sem WebSocket:** sem conexão o personagem fica offline e a ação é cancelada no vencimento (spec 001 Q4). Não é defeito; o roteiro da prova passou a abrir o WebSocket.

## Decisões provisórias (DEC-68, pela DEC-65)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | Árvore cortada some ou deixa toco? | Deixa um Toco transitável, que vira Árvore em 24 h (DEC-35, madeira comum). |
| Q2 | Arbusto colhido? | Vira Arbusto colhido, transitável, que volta cheio em 8 h (DEC-35, frutas). |
| Q3 | Pedra, rocha e veio voltam? | Não nesta spec. A DEC-31 pede prospecção com chance decrescente e renovação geológica; isso vira uma spec própria. |
| Q4 | Rebrota contínua (logística) ou de uma vez? | De uma vez, quando vence. Um objeto de 1 m tem estoque de 3 a 5: o modelo logístico do estudo 17 é para manchas maiores e fica para quando houver densidade (DEC-36). |
| Q5 | Personagem em cima do toco vencido? | Adia 60 s (`regrowRetryMs`), para não prender ninguém dentro de uma árvore. |
| Q6 | De quanto em quanto tempo roda o processo? | A cada 10 s, até 500 hexágonos por lote. |
