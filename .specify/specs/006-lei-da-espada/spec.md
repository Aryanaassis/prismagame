# 006 — Lei da Espada (caçadas PvE) — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-09 · **Status:** APPROVED (DEC-59: "aprovado, sigo suas recomendações", com os tratamentos provisórios de Q1–Q13)
> **Fontes:** Manifesto Cap. IV Art. 1.1 (HitChance, RawDamage, DamageMitigation, FinalDamage), 1.3 (combate abstrato: "Caçar" num HexTile simula vários *ticks* em segundo plano e entrega o resultado no fim do *timer*), 1.4 (prioridade de ação); Cap. II Art. 2 (ação por *timer*, IMM-002); Cap. III (menu contextual do Hexágono de Floresta: "Coletar Madeira", "Caçar"); Cap. V (Editor de NPC: atributos de combate); Cap. VI Fase II ("Lei da Espada para caçadas PvE baseadas em timer"; "progressão de skills de combate [...] justa").
> **Decisões:** DEC-47 (depois da Forja, o Combate PvE), DEC-48 (alcançabilidade, conservação, mundo vivo), DEC-50 (criaturas do projeto antigo como conteúdo inicial), DEC-27 (qualidade age nos stats base), DEC-55 (tela única), DEC-56 e DEC-58 (Forja, qualidade e velocidade de ferramenta).
> **Origem:** estudo 03 (criaturas do Tier 1: Goblin, Javali Selvagem, Filhote de Lobo, Abelha Gigante); estudo 05 (equipamento do protótipo antigo, Firebase, só como referência). Depende das specs 001–005.

## Contexto

Hoje o laço é **coletar → criar → coletar melhor**. Os personagens têm atributos (Força, Destreza, Inteligência, Constituição) e vida no banco desde a migração 001, mas nenhuma regra os usa. Não há criaturas nem armas.

A Lei da Espada abre o segundo laço da Fase II: **criar arma → caçar → trazer material da caça → criar melhor**. A caçada é uma ação por *timer* num hexágono, como a coleta. O servidor simula a luta em *ticks* com as fórmulas do Cap. IV e entrega o resultado no fim: material da criatura, ganho de skill e a vida que sobrou.

O Manifesto fixa as fórmulas do dano e do acerto. Não fixa quem são as criaturas, quantos *ticks* tem uma caçada, o que acontece na derrota, nem como a vida volta. Esta spec propõe valores provisórios, todos marcados, e leva as lacunas ao PO.

O que esta spec **não** faz:
- combate em tempo real e PvP (1.2), nem a regra 1 do 1.4 (a ameaça PvP interrompe ações), que só faz sentido com PvP;
- moeda, troféus vendidos a NPCs e mercadores (Cap. IV Art. 3; próxima frente da Fase II);
- criaturas visíveis andando no mapa, magia, efeitos, raridade e modificadores de loot (DEC-19);
- slots de equipamento além do mínimo decidido na Q7.

## User Stories

- **P1** — Como jogador, eu quero escolher "Caçar" num hexágono e ver quais criaturas vivem ali, com o risco estimado, para decidir se vale a pena.
- **P1** — Como jogador, eu quero que a caçada seja uma ação por *timer*, com barra no painel de Ações Ativas e um relato no fim (golpes dados, golpes levados, resultado).
- **P1** — Como jogador, eu quero ver minha vida e que ela volte com o tempo, para saber quando posso caçar de novo.
- **P1** — Como jogador, eu quero que minha skill de combate suba ao caçar e que uma arma e uma armadura melhores mudem o resultado.
- **P1** — Como jogador, eu quero criar uma arma e uma armadura simples na Forja, com material da coleta e da caça.
- **P2** — Como administrador, eu quero criar e editar criaturas no `/editor`, com auditoria, sabendo o efeito sobre caçadas em andamento (DEC-48, mundo vivo).
- **P2** — Como PO, eu quero um teste que prove que toda criatura e todo material de caça são alcançáveis por um personagem novo (DEC-48).

## Acceptance Scenarios (Given/When/Then)

```gherkin
Cenário: caçar com vitória
  Given um personagem livre num hexágono de Floresta, com vida 100/100 e uma Lança de Pedra
  And a criatura "Javali Selvagem" vive em Floresta (PROVISÓRIO, Q9)
  When ele pede para caçar "Javali Selvagem"
  Then o servidor valida que ele está livre, que a criatura vive ali e que a vida está acima do mínimo (Q5)
  And agenda o job HUNT com fim calculado no servidor (IMM-002, IMM-004)
  And o painel de Ações Ativas mostra "Caçando Javali Selvagem" com barra
  When o job chega ao fim
  Then o servidor simula os ticks com as fórmulas do Cap. IV 1.1, com RNG semeado pelo job (resolver duas vezes dá o mesmo resultado)
  And a criatura cai antes do personagem
  And entrega o material da criatura (ex.: Pele de Javali, Carne Crua) e talvez suba a skill de combate
  And grava a vida que sobrou
  And o diário narra "Você caçou um Javali Selvagem: 6 golpes dados, 2 levados (−14 de vida). +1 Pele de Javali"

Cenário: caçar com derrota
  Given um personagem com vida baixa contra uma criatura mais forte
  When a simulação leva a vida dele a 0 antes da criatura
  Then nenhum material é entregue
  And a consequência da derrota é aplicada (PROVISÓRIO, Q4)
  And o diário narra a derrota, sem esconder o motivo

Cenário: a vida volta com o tempo
  Given um personagem com vida 40/100 e sem ação de combate em curso
  When passa o tempo
  Then a vida sobe pela taxa de regeneração (PROVISÓRIO, Q5), calculada no servidor a partir da hora, sem job por tick

Cenário: arma e armadura mudam o resultado
  Given dois personagens iguais, um sem arma e outro com Lança de Pedra e Gibão de Couro
  When ambos caçam a mesma criatura com a mesma semente
  Then o segundo causa mais dano por golpe (RawDamage) e recebe menos (DamageMitigation)

Cenário: recusas
  Given um personagem ocupado, ou num hexágono onde a criatura não vive, ou com vida abaixo do mínimo, ou com inventário que passaria do peso com o material
  When ele pede para caçar
  Then o servidor recusa com o código (BUSY, CREATURE_NOT_HERE, TOO_WOUNDED, OVERWEIGHT) e nada muda
```

## Functional Requirements

| ID | Requisito | Prioridade |
|----|-----------|------------|
| FR-001 | **Criatura no conteúdo** (`alpha.json` → `creatures`), nunca no cliente: `id`, `name`, `biomes`, `skill` (×10, IMM-003), `health`, `damage`, `armor`, `attribute`, `huntTimeMs`, `loot` (item, chance, quantidade), `combatSkillId` que sobe ao caçá-la, `gainChance`, `gainAmount`. O validador recusa bioma, item ou skill desconhecidos | P1 |
| FR-002 | **Ação HUNT** pelo fluxo IMM-002: pedido → validação no servidor (livre, criatura vive no bioma do hexágono, vida ≥ mínimo, peso do pior caso de loot ≤ máximo) → job com fim calculado no servidor. Duração pela IMM-004 com a skill de combate | P1 |
| FR-003 | **Simulação por ticks** (Cap. IV 1.3), pura e no anel 0: alternância de golpes do personagem e da criatura até um cair ou acabar o número máximo de *ticks* (Q2). RNG injetável e semeado por job; mesma semente → mesmo relato | P1 |
| FR-004 | **Acerto** (Cap. IV 1.1): `HitChance = 50 + (skill do atacante − skill do defensor) × 0,4`, limitada a [5%, 95%], skills em pontos | P1 |
| FR-005 | **Dano** (Cap. IV 1.1): `RawDamage = dano da arma × (1 + atributo relevante / 200)`; `Mitigação = armadura / (armadura + 800)`; `FinalDamage = floor(RawDamage × (1 − Mitigação))`. Sem arma, dano de punhos (Q6). Atributo relevante por arma (Q1) | P1 |
| FR-006 | **Vida do personagem:** `health_current` e `health_max` (já no esquema) entram no domínio. O resultado da caçada grava a vida que sobrou. Regeneração calculada a partir da hora, sem *timer* por ponto (Q5). *Esclarecido em 2026-12-09:* a vida máxima do personagem novo é do modelo (`characterTemplate.healthMax`, conteúdo); a leitura do personagem devolve a vida já regenerada e a hora em que enche | P1 |
| FR-007 | **Derrota:** vida a 0 encerra a caçada sem loot, com a consequência da Q4. Nunca apaga item ou skill sem estar escrito no conteúdo | P1 |
| FR-008 | **Skills de combate** (Q3): sobem ao caçar pelas regras da coleta (chance, quantidade, trava, teto 700,0). Skill que o personagem não tem nasce com 0 no primeiro ganho | P1 |
| FR-009 | **Arma e armadura:** item com `weaponDamage` e `attribute`, ou com `armorValue`, como dado do conteúdo editável no Editor de Itens. A qualidade multiplica o valor base (DEC-27; fatores da Q8). Como o personagem usa (melhor do inventário ou slot equipado) é a Q7 | P1 |
| FR-010 | **Receitas de combate** (Q9): pelo menos uma arma e uma armadura na Forja, uma delas com material de caça. Teste de alcançabilidade estendido (DEC-48): criatura → loot → receita → arma → criatura mais forte, a partir do personagem novo e sem ciclo sem entrada | P1 |
| FR-011 | **Resolução** idempotente e atômica (IMM-007): loot, ganho de skill, vida e evento no mesmo commit. Cancelamento por saída do jogo: Q10. Teste de conservação de itens (loot entra uma vez só) | P1 |
| FR-012 | **Eventos e diário:** ACTION_STARTED e ACTION_COMPLETED do HUNT com criatura, vitória ou derrota, golpes, vida perdida, loot e ganho; o diário e a notificação narram | P1 |
| FR-013 | **`/play`, na tela única (DEC-55):** "Caçar" no menu do hexágono, com as criaturas do bioma, o risco estimado (chance de vitória pela simulação do servidor ou uma faixa, Q11) e o motivo quando não dá; vida na barra de status com o tempo até encher; Ações Ativas com "Caçando …" | P1 |
| FR-014 | **Editor de Criaturas** no `/editor` (Cap. V, Editor de NPC): criar e editar criaturas, com validação do FR-001, auditoria e o efeito declarado (mundo vivo: caçada em andamento termina com a criatura da hora em que começou) | P2 |
| FR-015 | **Atributos:** os quatro atributos do esquema ficam fixos em 10 nesta spec (não sobem nem se distribuem) e entram só pelo FR-005; a progressão dos atributos é a Q1 | P2 |

## Success Criteria

- [x] SC-001: funções puras (acerto, dano, mitigação, simulação, regeneração) testadas, com propriedades: mesma semente → mesmo relato; skill, arma ou armadura maiores nunca pioram a chance de vitória
- [x] SC-002: contrato de repositório (memória e PostgreSQL) para criaturas, job HUNT, vida e resolução idempotente; servidor com cobertura ≥ 95% linhas / ≥ 90% ramos
- [x] SC-003: alcançabilidade (FR-010) verde no `alpha.json` e vermelha num conteúdo de exemplo com criatura impossível ou material sem fonte
- [x] SC-004: conservação: o loot entra uma vez só, mesmo com resolução repetida ou concorrente
- [x] SC-005: prova ao vivo, desktop e 390 px: criar a arma → caçar → ver o relato e a vida cair → ver a vida voltar → criar a armadura com o material → caçar de novo com resultado melhor; tela única medida (DEC-55). **Provado no desktop e em 390×844 (T-701).** Em 390×544 o mapa caía para 28 px durante a caçada; corrigido (mapa com 45% da coluna, 178 px)
- [x] SC-006: `npm run ci` PASS, Gauntlet e catraca sem regressão, `next build` verde

## Key Entities (arquivos tocados, previsão)

| Arquivo | Ação |
|---|---|
| `server/content/alpha.json`, `server/src/domain/game-content.ts` | criaturas, itens de combate e de caça, receitas, validação, alcançabilidade |
| `server/src/domain/combat.ts` (novo) | acerto, dano, mitigação, simulação, regeneração (puro) |
| `server/src/domain/action-job.ts`, `application/start-hunt.ts` (novo), `resolve-job.ts`, `reconcile-jobs.ts` | job HUNT, validação, resolução |
| adaptadores memória e PostgreSQL, migração SQL | criaturas, vida, criatura do início guardada no job |
| `server/src/adapters/http` | `POST /v1/characters/:id/actions/hunt`, criaturas no `GET /v1/catalog`, `PUT /v1/admin/creatures/:id` |
| `src/lib/game-client/*`, `src/components/play/*`, `src/components/editor/*` | menu Caçar, vida, relato no diário, Editor de Criaturas |

## Edge Cases

- Dois pedidos ao mesmo tempo: o índice de job ativo único (IMM-007) aceita um; o outro recebe BUSY.
- Personagem se move ou sai do jogo durante a caçada: a ação de *timer* segue as regras de cancelamento já existentes (Q10 decide o que a criatura "leva").
- Criatura editada ou apagada no admin durante a caçada: o job guarda a criatura do início e termina com ela.
- Inventário cheio na conclusão: o peso do pior caso de loot foi checado no início, então a entrega não falha por peso.
- Vida maior que o máximo depois de uma edição de conteúdo: limita ao máximo na leitura, nunca grava valor inválido.
- Simulação que chega ao limite de *ticks* sem vencedor: a criatura foge, sem loot, e o personagem fica com a vida que tinha (Q2).
- Arma de qualidade desconhecida vinda de versão nova do servidor: o cliente mostra o código cru, nunca some.

## Questões abertas ao PO (nenhum valor de jogo foi inventado sem marcação)

> Aprovadas em 2026-12-09 (DEC-59) como estão: os tratamentos provisórios abaixo valem até o PO calibrar. São parâmetros de conteúdo, não código.

| ID | Lacuna | Tratamento provisório |
|---|---|---|
| Q1 | **Atributo relevante e progressão dos atributos.** O Cap. IV usa "Atributo Relevante" na fórmula, mas não diz qual é para cada arma, nem como os atributos crescem | Força para armas de impacto e corte, Destreza para lança e arco. Atributos fixos em 10 nesta spec (bônus de +5% no dano); a progressão fica para uma spec própria |
| Q2 | **Ticks da caçada.** Quantos golpes cabem numa caçada e o que acontece se ninguém cair | Até 30 *ticks* (15 golpes de cada lado). Sem vencedor, a criatura foge: sem loot, sem perda extra. Conta: com a Lança contra o Javali, 48% de acerto e 8 de dano; 5 acertos derrubam, e 15 golpes dão 7,2 em média. Com 20 *ticks* daria 4,8, e quase toda caçada terminaria em fuga |
| Q3 | **Quais skills de combate.** O Manifesto fala em "skills de combate" sem listar | Duas: Combate (acerto e duração) e Defesa (entra como skill do defensor quando a criatura ataca). Nascem em 0,0 |
| Q4 | **Consequência da derrota** | Vida fica em 1, sem perder itens nem skill; a caçada só custa o tempo e a espera da vida. Alternativas: perder parte do material carregado; voltar ao ponto de nascimento |
| Q5 | **Regeneração e vida mínima para caçar** | Vida volta 1 ponto a cada 6 s fora de combate (100 em 10 min). Caçar exige vida ≥ 30% do máximo |
| Q6 | **Dano sem arma** | Punhos com dano 2 (quase inútil, para empurrar a criação da arma) |
| Q7 | **Como a arma e a armadura são usadas.** Slots exigem uma tela de equipamento, que não está no Cap. III | Sem slots nesta spec: vale a melhor arma e a melhor armadura do inventário, como as ferramentas da Forja. Slots (mão, corpo) entram quando houver mais de uma peça por parte do corpo |
| Q8 | **Efeito da qualidade em arma e armadura** (DEC-27) | Os mesmos fatores da coleta: ×1,0, ×1,15, ×1,30 sobre o dano e sobre a armadura |
| Q9 | **Conteúdo inicial** (DEC-50, estudo 03) | Javali Selvagem (Floresta e Planície; skill 5,0, vida 40, dano 6, armadura 0; Pele de Javali e Carne Crua) e Filhote de Lobo (Floresta; skill 15,0, vida 60, dano 9, armadura 20; Pele de Lobo). Lança de Pedra (2 Madeira + 2 Pedra; dano 8, Destreza) e Gibão de Couro (3 Pele de Javali; armadura 60). O Goblin fica para quando houver humanoides e moeda |
| Q10 | **Saída do jogo no meio da caçada** | Cancela sem loot e sem perda de vida (só a vitória ou a derrota simuladas mudam a vida) |
| Q11 | **Risco mostrado antes de caçar** | O servidor calcula a chance de vitória simulando 200 sementes e devolve uma faixa (Baixo, Médio, Alto risco); o número exato não aparece, para não virar planilha |
| Q12 | **População de criaturas por hexágono.** O estudo 18 manda coleta dependente da densidade para recursos; vale para criaturas? | Não nesta spec: criatura não se esgota. A densidade entra junto com a telemetria (estudo 18 §5) |
| Q14 | **Distância até a caça** (achado no incremento 4). O personagem nasce numa Montanha; a Floresta mais próxima fica a 9 hexágonos e a Planície a 11 | **Decidido (DEC-66, 2026-12-09):** o nascimento passou para uma clareira de Floresta, (21, −122), com 23 árvores, 11 pedras e 12 arbustos a até 6 m. No mundo de 1 m (spec 008) a Floresta mais próxima do nascimento antigo ficava a 122 m |
| Q15 | **Primeira caçada impossível de punhos** (achado no incremento 5). De punhos, 0 vitórias em 200 contra o Javali (sempre escapa); com a Lança de Pedra, 181. A faixa "Risco alto" não avisa que é impossível | Em aberto. Opções: aceitar (a Lança vira o primeiro objetivo, e a caçada de punhos ainda dá Combate); subir o dano de punhos ou baixar a vida do Javali; mostrar "sem chance" quando a simulação nunca vence |
| Q16 | **Custo do primeiro laço** (achado no T-701, ao vivo). Lança a 38% (2,6 tentativas, 5,3 Madeira e 5,3 Pedra, e a Floresta não tem Pedra); Gibão a 25% (4 tentativas = 12 Peles = 12 vitórias, de 6 a 42 de vida cada, cerca de 31 min de regeneração). O Gibão tira só 1 de dano por golpe do Javali (6 → 5) | Em aberto. Opções: aceitar (o Gibão é meta de médio prazo); subir a chance das receitas de nível 1 ou baixar o custo em Peles; subir a armadura do Gibão ou baixar a constante de mitigação (800) |
| Q13 | **Carne Crua sem uso** fere a alcançabilidade "útil" | Carne entra como material só de venda futura (mercadores) e fica marcada no conteúdo como "sem uso ainda"; alternativa: tirar do loot até haver culinária |

## Referências (// Ref:)

- Manifesto Cap. IV Art. 1.1, 1.3 e 1.4; Art. 3 (moeda, fora de escopo); Cap. II Art. 2; Cap. III (menu contextual); Cap. V (Editor de NPC, ações logadas); Cap. VI Fase II.
- `AGENTS.md`: IMM-002, IMM-003, IMM-004, IMM-007.
- DEC-19, DEC-27, DEC-47, DEC-48, DEC-50, DEC-55, DEC-56, DEC-58.
- Estudo 03 (Tier 1), estudo 05 (equipamento do protótipo, só referência), estudo 18 (densidade).
