# 022 — Clãs como alianças (no estilo dos clássicos de estratégia por navegador) — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** APPROVED em 2026-12-10 (pedido do PO: "quero o sistema de clã tipo OGame + Tribal Wars"; detalhes em decisões provisórias, DEC-83, sob a autonomia da DEC-65)
> **Fontes:** pedido do PO (2026-12-10); spec 021 (a base: fundar, convidar, três ranks, Mensagem do Dia); Manifesto III 2.4 (Tela de Clã: Visão Geral, Membros, Hierarquia/Política, Tesouraria); Manifesto IV 3.2 (manutenção de clã: 20 por membro por semana) e 4.3 (guerra de clãs, que depende das Torres de Controle da Fase III); Manifesto V (depósito e retirada do banco do clã são ações logadas); Manifesto II 1.6 (descrição pública e interna).
> **Regra da casa:** são as mecânicas do gênero (alianças de jogos de estratégia por navegador), não a cópia de um jogo: nomes, textos, visual e números são do Prismma.

## Contexto

- A spec 021 deu o básico. O PO quer clãs que funcionem como as alianças dos clássicos de estratégia por navegador: hierarquia com permissões finas, recrutamento por candidatura, página pública, mensagem a todos, diplomacia, pontos e ranking, e o clã no mapa.

## Escopo

1. **Ranks próprios com permissões finas.** O clã cria até 10 ranks com nome livre (ex.: "Capitão", "Recrutador") e marca, em cada um, as permissões: convidar, aceitar candidaturas, expulsar, Mensagem do Dia, editar descrição, mandar circular, gerir diplomacia, gerir ranks, sacar da tesouraria. O Fundador (o Líder da spec 021) tem todas e não se apaga; "Membro" é o rank padrão de quem entra. Só expulsa e promove quem tem a permissão e está acima do alvo na hierarquia (a ordem dos ranks).
2. **Recrutamento.** O clã fica aberto (candidaturas aceitas) ou fechado (só convite). Um personagem sem clã manda uma candidatura com um texto curto; quem tem a permissão aceita ou recusa. Uma candidatura pendente por personagem.
3. **Página pública e textos.** Qualquer um vê a página do clã: nome, tag, descrição pública, número de membros, pontos, posição no ranking, Líder, se recruta. Os membros veem também o texto interno (Manifesto II 1.6). A Mensagem do Dia continua.
4. **Circular.** Quem tem a permissão manda uma mensagem a todos os membros; ela aparece no diário e numa caixa de circulares do clã (as 50 últimas).
5. **Diplomacia.** Entre dois clãs: Aliança e Pacto de Não Agressão, propostos por um e aceitos pelo outro (qualquer lado desfaz); Hostil, declarado por um lado só. Na Fase II não há efeito de combate (não há PvP); a relação aparece na página, na lista de diplomacia e no mapa. A guerra do Manifesto IV 4.3 chega com as Torres de Controle.
6. **O clã no mapa.** Cada personagem no mapa mostra a tag do clã; a cor diz a relação com o seu clã: o seu, aliado, pacto, hostil, neutro.
7. **Pontos e ranking.** Pontos do personagem = soma das skills (em pontos inteiros) + construções de pé que ele ergueu; pontos do clã = soma dos membros. Ranking de clãs e de personagens, por página, recalculado por um processo do servidor (não a cada leitura).
8. **Tesouraria.** Membros depositam moedas; quem tem a permissão saca para um membro. Cada movimento vai ao livro-razão (spec 020) e à trilha (Manifesto V). A manutenção semanal (Manifesto IV 3.2) sai da tesouraria; sem saldo, o clã fica "em atraso" e não pode convidar nem aceitar candidaturas até pagar.
9. **Tela de Clã** com abas: Visão Geral, Membros, Ranks, Candidaturas, Diplomacia, Circulares, Tesouraria; e a página pública e o ranking acessíveis do mapa e do perfil.
10. **Menus flutuantes (direção do PO, 2026-12-10).** No PC, as ações sobre um membro (e, nas próximas specs, sobre o hexágono e o resto) abrem num menu contextual flutuante junto do mouse, no ponto do clique. Inspiração no gênero de construção e estratégia por navegador, sem copiar arte nem layout.

## User Stories

- **US-1:** como Líder, crio o rank "Recrutador", que só aceita candidaturas, e dou a ele dois membros de confiança.
- **US-2:** como jogador novo, vejo no ranking os clãs que recrutam, leio a página pública e mando uma candidatura.
- **US-3:** como diplomata do clã, proponho aliança a outro clã; quando aceitam, os membros deles aparecem em verde no meu mapa.
- **US-4:** como membro, deposito moedas na tesouraria para a manutenção da semana e vejo o extrato.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Rank com permissão fina
  Given o clã ORLA com o rank "Recrutador" que só tem "aceitar candidaturas"
  When um Recrutador aceita uma candidatura e depois tenta expulsar alguém
  Then a candidatura vira membro com o rank padrão, e a expulsão é recusada (NOT_ALLOWED)

Scenario: Candidatura em clã fechado
  Given o clã ORLA fechado para candidaturas
  When um personagem sem clã se candidata
  Then é recusado (RECRUITMENT_CLOSED)

Scenario: Aliança
  Given os clãs ORLA e ARQ, e o diplomata de ORLA propõe aliança
  When o diplomata de ARQ aceita
  Then os dois veem "Aliança" na diplomacia, e os membros de um aparecem como aliados no mapa do outro

Scenario: Manutenção sem saldo
  Given o clã ORLA com 5 membros e 40 moedas na tesouraria
  When vence a manutenção semanal de 100 moedas
  Then a tesouraria fica como está, o clã fica em atraso, e convidar ou aceitar é recusado (CLAN_IN_ARREARS) até um depósito cobrir a dívida
```

## Functional Requirements

- **FR-001:** domínio: ranks com permissões (um conjunto de bandeiras), hierarquia pela ordem, a regra "acima do alvo", diplomacia (estados e transições), pontos e manutenção. Funções puras.
- **FR-002:** banco (migração 027): `clan_ranks`, rank do membro por id do rank (o LEADER/OFFICER/MEMBER da spec 021 migra para três ranks semeados), `clans.recruiting`, `clans.internal_text`, `clan_applications`, `clan_circulars`, `clan_relations` (par ordenado, estado, quem propôs), `clans.treasury` e dívida, pontos por personagem e por clã (tabelas de ranking).
- **FR-003:** casos de uso para cada comando do escopo, cada um numa transação, com eventos CLAN_CHANGED e trilha.
- **FR-004:** processo do servidor: recalcula pontos e ranking (a cada 10 min) e cobra a manutenção (semanal), idempotente por período.
- **FR-005:** HTTP: página pública `GET /v1/clans/:id`, ranking `GET /v1/rankings/{clans,characters}?page=`, e os comandos sob `/v1/characters/:id/clan/...`.
- **FR-006:** viewport: cada personagem visível traz a tag do clã e a relação com o clã de quem vê.
- **FR-007:** cliente: as abas da Tela de Clã, a página pública, o ranking e as cores no mapa.

## Success Criteria

- [ ] SC-001: os cenários nos dois adaptadores, com contrato.
- [ ] SC-002: a matriz de permissões × hierarquia coberta por inteiro (cada permissão, autor acima, igual e abaixo do alvo).
- [ ] SC-003: conservação da moeda com a tesouraria: em 2.000 movimentos sorteados (depósito, saque, manutenção), a soma dos saldos de personagens e tesourarias bate com o livro-razão.
- [ ] SC-004: ranking de 10.000 personagens recalculado em menos de 1 s no PostgreSQL nativo (medido; DEC-80).
- [ ] SC-005: ao vivo, com a conta do PO: rank próprio, candidatura, aliança vista no mapa, depósito.
- [ ] SC-006: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde.

## Decisões provisórias (DEC-83)

- Até 10 ranks por clã; permissões, nesta ordem de bits: INVITE, ACCEPT_APPLICATIONS, KICK, EDIT_MOTD, EDIT_TEXTS, CIRCULAR, DIPLOMACY, MANAGE_RANKS, TREASURY. O Fundador tem todas. Os ranks ficam no clã em triplas [id, nome, bits] (migração 027); o membro aponta o id.
- Passar a liderança troca os dois de lugar: o Fundador antigo fica com o rank de quem assumiu.
- Candidatura com até 500 caracteres; expira em 7 dias.
- Diplomacia: Aliança e Pacto pedem aceite; Hostil é unilateral; no máximo 10 alianças por clã.
- Pontos: skills em pontos inteiros (valor / 10) + 5 por construção de pé erguida pelo personagem.
- Manutenção: 20 moedas por membro por semana (Manifesto IV 3.2), cobrada aos domingos 00:00 UTC.
- Circulares: até 1.000 caracteres; guardadas as 50 últimas por clã.
- Cores no mapa: o seu clã azul, aliado verde, pacto ciano, hostil vermelho, neutro sem cor.

## Fora do escopo (próximas specs)

- Guerra com Torres de Controle, trégua e território (Manifesto IV 4.3; Fase III).
- Fórum do clã e chat (a aba Social).
- Bandeira desenhada.
