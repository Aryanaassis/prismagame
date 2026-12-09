# 005 — Lei da Forja (criação de itens) — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-09 · **Status:** APPROVED (DEC-56: "aprovado", com os tratamentos provisórios de Q1–Q10)
> **Fontes:** Manifesto Cap. IV Art. 2 (Lei da Forja: sucesso pelo Delta de Skill; Adição 2.1: ferramenta Excelente +5, Obra-Prima +15); Cap. II Art. 2 (ação por *timer*, IMM-002; duração IMM-004; qualidade da ferramenta na duração da coleta); Cap. IV Art. 1 Regra 2 (recursos "comprometidos para iniciar a tarefa"); Cap. V 1.2 (criação de item de alta qualidade é ação logada); Cap. VI Fase II ("criar ferramentas, armas e armaduras básicas").
> **Decisões:** DEC-47 (a Fase II começa pela Forja), DEC-48 (alcançabilidade verificada, conservação de moeda, mundo vivo), DEC-27 (qualidade e raridade são eixos distintos; qualidade age nos stats base), DEC-50 (conteúdo antigo reaproveitado), DEC-55 (tela única).
> **Origem:** estudo 20 §4.4 e §8 (receitas do projeto antigo: 2 de 3 inalcançáveis, fixas no cliente); spec 001 Q8 (qualidade da ferramenta adiada para a Forja). Depende das specs 001–004.

## Contexto

Hoje o laço do jogo é **coletar**: o personagem corta madeira e quebra pedra, e a skill sobe com o uso. Nada usa o que foi coletado. O Machado Primitivo do começo é o único equipamento, e nunca melhora.

A Lei da Forja fecha o laço: **coletar → criar → coletar melhor**. Com madeira e pedra, o jogador cria ferramentas. A ferramenta melhor deixa a coleta mais rápida, e o melhor artesão faz ferramentas melhores. É a primeira vez que um jogador produz algo que outro vai querer (o "mercado de ferramentas de alta gama" da Adição 2.1), base para os mercadores e o mercado da Fase II.

O Manifesto fixa o princípio (o sucesso vem do **Delta de Skill**, a diferença entre a skill do artesão e a dificuldade da receita) e os bônus de ferramenta (+5 e +15), mas **não traz a equação** nem a escala completa de qualidade. Esta spec propõe valores provisórios, todos marcados, e leva as lacunas ao PO.

O que esta spec **não** faz: armas e armaduras (dependem das fórmulas de combate da Lei da Espada, próxima spec), estações de trabalho e combustível, livros de receita, reparo e durabilidade, raridade e modificadores (DEC-19, loot).

## User Stories

- **P1** — Como jogador, eu quero ver as receitas que conheço, com insumos, tempo e chance, para decidir o que criar com o que coletei.
- **P1** — Como jogador, eu quero criar um item como ação por *timer* (igual à coleta), com barra no painel de Ações Ativas e notificação no fim.
- **P1** — Como jogador, eu quero que minha skill de artesão suba ao criar, e que a skill alta dê itens de qualidade melhor.
- **P1** — Como jogador, eu quero que uma ferramenta de qualidade melhor colete mais rápido, para a criação valer a pena.
- **P2** — Como jogador, eu quero ver a qualidade de cada item no inventário (Comum, Excelente, Obra-Prima) e que itens de qualidades diferentes não se misturem.
- **P2** — Como artesão, eu quero que uma ferramenta Excelente ou Obra-Prima me ajude a criar itens melhores (Adição 2.1).
- **P2** — Como administrador, eu quero editar receitas no `/editor`, com auditoria, e saber o efeito da edição sobre criações em andamento (DEC-48, mundo vivo).
- **P2** — Como PO, eu quero um teste que prove que toda receita é alcançável por um personagem novo (DEC-48, alcançabilidade).

## Acceptance Scenarios (Given/When/Then)

```gherkin
Cenário: criar uma ferramenta com sucesso
  Given um personagem livre com 2 Madeira e 3 Pedra e Artesania 0,0
  And a receita "Machado de Pedra" (Artesania, dificuldade 0,0; 2 Madeira + 3 Pedra; 10 s base)
  When ele pede para criar "Machado de Pedra"
  Then o servidor valida skill, insumos, peso e que ele está livre
  And retira os insumos na hora (Cap. IV Art. 1 Regra 2: recursos comprometidos ao iniciar)
  And agenda o job CRAFT com fim = agora + 10 s / (1 + 0,0 × 0,01) (IMM-004)
  And o painel de Ações Ativas mostra "Criando Machado de Pedra" com barra

Cenário: conclusão com qualidade decidida pelo Delta de Skill
  Given um job CRAFT que chegou ao fim
  When o servidor o resolve (uma vez só, IMM-007)
  Then sorteia sucesso e qualidade pelo Delta de Skill (com RNG injetável e semeado)
  And no sucesso entrega 1 Machado de Pedra da qualidade sorteada, no inventário, na pilha daquela qualidade
  And talvez suba Artesania (chance e quantidade da receita), respeitando trava e teto 700,0
  And emite ACTION_COMPLETED com item, quantidade, qualidade e ganho de skill
  And o cliente notifica "+1 Machado de Pedra (Excelente)"

Cenário: falha na criação
  Given um job CRAFT cujo sorteio de sucesso falhou
  Then nenhum item é entregue e os insumos não voltam (PROVISÓRIO, Q4)
  And a notificação diz "A criação de Machado de Pedra falhou"
  And a skill ainda pode subir (aprende-se errando; PROVISÓRIO, Q5)

Cenário: ferramenta de qualidade coleta mais rápido
  Given dois personagens com Lenhador 10,0, um com Machado Primitivo (Comum) e outro com Machado de Pedra Obra-Prima
  When ambos coletam Madeira
  Then a duração do segundo é menor, pelo fator de qualidade da ferramenta (PROVISÓRIO, Q6)
  And o servidor usa a melhor ferramenta da etiqueta exigida que o personagem tem

Cenário: ferramenta do artesão melhora a qualidade (Adição 2.1)
  Given uma receita com ferramenta exigida "hammer" e um artesão com Martelo de Pedra Obra-Prima
  When ele cria
  Then o Delta de Skill usado para a qualidade ganha +15 (Excelente: +5; Comum: 0)
  And o Delta usado para o sucesso não muda (o Manifesto aplica o bônus "para determinar a qualidade")

Cenário: recusas
  Given um personagem sem os insumos, ou ocupado, ou abaixo da skill mínima, ou cujo inventário passaria do peso
  When ele pede para criar
  Then o servidor recusa com o código (MISSING_INPUTS, BUSY, SKILL_TOO_LOW, OVERWEIGHT) e nada muda
```

## Functional Requirements

| ID | Requisito | Prioridade |
|----|-----------|------------|
| FR-001 | **Receita no conteúdo** (`alpha.json` → `recipes`), nunca no cliente: `id`, `name`, `skillId`, `difficulty` e `minSkill` (×10, IMM-003), `inputs` (`itemId` → quantidade), `output` (`itemId`, quantidade), `baseTimeMs`, `requiredToolTag` opcional, `gainChance`, `gainAmount`. O validador de conteúdo recusa receita com item, skill ou etiqueta desconhecidos | P1 |
| FR-002 | **Ação CRAFT** pelo fluxo IMM-002: pedido → validação no servidor (livre, `skill ≥ minSkill`, insumos, ferramenta exigida, peso final ≤ máximo) → insumos retirados na mesma transação que cria o job → job com fim calculado no servidor | P1 |
| FR-003 | **Duração** pela IMM-004 com a skill da receita: `baseTimeMs / (1 + skill × 0,01)` (skill em pontos) | P1 |
| FR-004 | **Delta de Skill** `Δ = skill − difficulty` (pontos). Sucesso e qualidade são funções puras de Δ e de um número sorteado; o RNG é injetável e semeado por job (idempotente: resolver duas vezes dá o mesmo resultado). Tabelas PROVISÓRIAS (Q1, Q2) | P1 |
| FR-005 | **Qualidade** do item criado numa escala ordenada. Provisório: Comum, Excelente e Obra-Prima, as três que o Manifesto nomeia (Q2). Itens coletados e iniciais são Comum | P1 |
| FR-006 | **Bônus da ferramenta do artesão** (Adição 2.1): se a receita exige ferramenta, a melhor que o personagem tem dá +5 (Excelente) ou +15 (Obra-Prima) ao Δ **só para a qualidade** | P2 |
| FR-007 | **Inventário por qualidade:** a pilha passa a ser (item, qualidade); pilhas de qualidades diferentes não se misturam. Peso não muda com a qualidade (Q7). Migração: o que existe vira Comum | P1 |
| FR-008 | **Qualidade da ferramenta na coleta** (Cap. II, spec 001 Q8): a duração da coleta é dividida por um fator da qualidade da melhor ferramenta exigida que o personagem tem. Fatores PROVISÓRIOS (Q6). *Esclarecido em 2026-12-09:* recurso sem ferramenta exigida pode declarar uma ferramenta que acelera (`speedToolTag`; a picareta na pedra, Q10); sem ela, fator 1. *Esclarecido em 2026-12-09 (Q11):* o fator é a velocidade do próprio item (`toolSpeed`, conteúdo editável; ausente vale 1) × o fator da qualidade; vale o maior produto entre as ferramentas da etiqueta | P1 |
| FR-009 | **Skill de artesão:** sobe ao criar, pelas regras da coleta (chance e quantidade da receita, trava, teto 7000). Skill que o personagem ainda não tem nasce com 0 no primeiro ganho | P1 |
| FR-010 | **Resolução** idempotente e atômica (IMM-007): entrega do item, ganho de skill e evento no mesmo commit. Cancelamento por saída do jogo devolve os insumos (PROVISÓRIO, Q3); a perda de 50% da Regra 2 é só para interrupção por PvP, que ainda não existe | P1 |
| FR-011 | **Eventos e diário:** ACTION_STARTED e ACTION_COMPLETED do CRAFT com receita, item, qualidade, sucesso e ganho; o diário e a notificação narram ("+1 Machado de Pedra (Excelente)", "A criação de … falhou") | P1 |
| FR-012 | **Auditoria:** criação de qualidade Obra-Prima gera registro na trilha de auditoria (Cap. V 1.2, "Criação de Item de Alta Qualidade") | P2 |
| FR-013 | **Tela de criação no `/play`**, dentro da tela única (DEC-55): lista de receitas conhecidas com insumos (tenho/preciso), tempo estimado, chance de sucesso e o botão Criar; receita impossível mostra o motivo. Onde ela mora é a Q8 | P1 |
| FR-014 | **Qualidade visível:** inventário, detalhe do item e Ações Ativas mostram a qualidade, em texto (não só cor) | P2 |
| FR-015 | **Editor de Receitas** no `/editor`: criar e editar receitas, com validação do FR-001 e registro na auditoria. Mundo vivo (DEC-48): a edição vale para criações novas; job em andamento termina com a receita da hora em que começou | P2 |
| FR-016 | **Alcançabilidade** (DEC-48): teste sobre o conteúdo prova que, partindo do personagem inicial, toda receita fica possível (grafo skill → receita → item → receita, sem ciclo sem entrada) | P1 |
| FR-017 | **Conteúdo inicial** (PROVISÓRIO, Q9): skill Artesania e três receitas só com madeira e pedra: Martelo de Pedra (ferramenta do artesão, `hammer`), Machado de Pedra (`axe`, substitui o Primitivo) e Picareta de Pedra (`pickaxe`, passa a ser exigida para pedra? Q10) | P1 |

## Success Criteria

- [x] SC-001: funções puras (Δ, sucesso, qualidade, bônus de ferramenta, duração, fator de coleta) testadas, incluindo propriedade: mesma semente → mesmo resultado; Δ maior nunca piora a distribuição de qualidade
- [x] SC-002: contrato de repositório (memória e PostgreSQL) para receitas, pilhas por qualidade, job CRAFT, devolução no cancelamento e resolução idempotente; servidor com cobertura ≥ 95% linhas / ≥ 90% ramos
- [x] SC-003: teste de alcançabilidade (FR-016) verde sobre o `alpha.json`, e vermelho sobre um conteúdo de exemplo com receita inalcançável
- [x] SC-004: teste de conservação de itens: numa criação, insumos saem e o produto entra uma vez só, mesmo com resolução repetida ou concorrente
- [x] SC-005: prova ao vivo, desktop e 390 px: coletar madeira e pedra → criar Martelo e Machado de Pedra → ver a qualidade no inventário → coletar mais rápido com o machado novo; tela única medida (DEC-55)
  - Atendido em 2026-12-09, depois da Q11: o que faltava ("coletar mais rápido com o machado novo") foi provado ao vivo no T-801 (madeira 5455 → 4743 ms com o Machado de Pedra Comum, mesma skill)
- [x] SC-006: `npm run ci` PASS, Gauntlet e catraca sem regressão, `next build` verde

## Key Entities (arquivos tocados)

| Arquivo | Ação |
|---|---|
| `server/content/alpha.json`, `server/src/domain/content.ts`, `game-content.ts` | receitas, skill Artesania, itens novos, validação |
| `server/src/domain/craft.ts` (novo) | Δ, sucesso, qualidade, bônus, duração (puro) |
| `server/src/domain/gather.ts` | fator de qualidade da ferramenta na duração |
| `server/src/domain/action-job.ts`, `application/start-craft.ts` (novo), `resolve-job.ts`, `reconcile-jobs.ts` | job CRAFT, validação, resolução, devolução |
| adaptadores memória e PostgreSQL, migração SQL | pilha (item, qualidade); receita no job; migração para Comum |
| `server/src/adapters/http` | `POST /v1/characters/:id/actions/craft`, receitas no `GET /v1/catalog`, `PUT /v1/admin/recipes/:id` |
| `src/lib/game-client/*` | protocolo, receitas e qualidade no view-model, diário |
| `src/components/play/*`, `src/components/editor/*` | tela de criação, qualidade no inventário, Editor de Receitas |

## Edge Cases

- Dois pedidos de criação ao mesmo tempo: o índice de job ativo único (IMM-007) aceita um; o outro recebe BUSY e não perde insumos.
- Insumos que somem entre o pedido e a transação (outra ação consumiu): a transação recusa, nada é retirado.
- Inventário cheio na conclusão: o peso final já foi checado no início (insumos saem, produto entra), então a entrega não falha por peso.
- Receita editada ou apagada no admin durante a criação: o job guarda a receita do início e termina com ela (FR-015).
- Personagem com duas ferramentas da mesma etiqueta: vale a de melhor qualidade, na coleta e na criação.
- Skill travada: não sobe ao criar (regra da coleta), mas a criação acontece.
- Teto total 700,0 atingido: a criação acontece, o ganho é bloqueado (spec 001).
- Item de qualidade desconhecida vindo de versão nova do servidor: o cliente mostra o código cru, nunca some.

## Questões abertas ao PO (nenhum valor de jogo foi inventado sem marcação)

> Aprovadas em 2026-12-09 (DEC-56) como estão: os tratamentos provisórios abaixo valem até o PO calibrar. São parâmetros de conteúdo, não código.

| ID | Lacuna | Tratamento provisório |
|---|---|---|
| Q1 | **Equação do sucesso pelo Δ.** O Cap. IV diz que o sucesso é "ditado pelo Delta de Skill", mas o texto da equação se perdeu | Chance = 50% + 2,5% por ponto de Δ, limitada a [5%, 99%]. Com Δ = 0, metade dá certo; 20 pontos acima, quase sempre |
| Q2 | **Escala de qualidade e equação da qualidade.** O Manifesto só nomeia Excelente e Obra-Prima | Três níveis: Comum, Excelente, Obra-Prima. No sucesso: Excelente com 10% + 1% por ponto de Δ (máx. 50%); Obra-Prima com 1% + 0,25% por ponto de Δ (máx. 10%), Δ já com o bônus da ferramenta |
| Q3 | Cancelamento sem PvP (sair do jogo, alvo some) devolve os insumos? | Devolve 100%. A Regra 2 (perde 50%) fica para quando houver PvP |
| Q4 | Na falha, os insumos se perdem? | Perdem-se todos (a falha custa; é sumidouro de recurso). Alternativa: perder metade |
| Q5 | A skill sobe também na falha? | Sobe, com a mesma chance (o laço do personagem novo não trava se ele falhar muito) |
| Q6 | **Efeito da qualidade da ferramenta na coleta** (Cap. II cita "a qualidade da Pickaxe" na duração, sem número) | Duração ÷ 1,0 (Comum), ÷ 1,15 (Excelente), ÷ 1,30 (Obra-Prima) |
| Q7 | A qualidade muda o peso ou só o efeito? | Só o efeito; o peso é do item |
| Q8 | **Onde fica a tela de criação.** A barra inferior do Cap. III tem 5 ícones fixos (Mapa, Inventário, Skills, Clã, Social), sem Criação | Aba "Criar" dentro do Inventário (é dali que saem os insumos). Alternativa: trocar Clã ("em breve") por Criação até os clãs existirem |
| Q9 | Conteúdo inicial: nomes, insumos, dificuldades e tempos | Artesania nasce em 0,0 no personagem novo. Martelo de Pedra: 1 Madeira + 2 Pedra, dif. 0,0, 8 s. Machado de Pedra: 2 Madeira + 3 Pedra, dif. 5,0, 10 s. Picareta de Pedra: 2 Madeira + 3 Pedra, dif. 5,0, 10 s. Martelo exigido nas duas últimas |
| Q10 | A pedra passa a exigir picareta? (Hoje não exige ferramenta) | Não nesta spec: a picareta só acelera (qualidade, FR-008). Exigir mudaria o começo do jogo e a Jornada Inaugural |
| Q11 | **O Machado de Pedra Comum deve coletar mais rápido que o Primitivo?** (achado ao vivo, T-503) Hoje só a qualidade acelera (Q6), então os dois são iguais, e criar o machado Comum não compensa | **Decidido pelo PO em 2026-12-09** (seguiu a recomendação): fator de velocidade por item, dado do conteúdo (`toolSpeed`, faixa 0,5–3, editável no Editor de Itens), multiplicado pelo fator de qualidade (FR-008). Valores PROVISÓRIOS: Machado e Picareta de Pedra ×1,15; Primitivo e Martelo sem valor (×1) |

## Referências (// Ref:)

- Manifesto Cap. IV Art. 2 e Adição 2.1; Art. 1 Regra 2; Cap. II Art. 2 (duração, qualidade da ferramenta); Cap. V 1.2 (ações logadas) e 2.x (ferramentas de conteúdo); Cap. VI Fase II.
- `AGENTS.md`: IMM-002, IMM-003, IMM-004, IMM-007.
- DEC-19, DEC-27, DEC-47, DEC-48, DEC-50, DEC-55.
- Estudo 20 §4.4, §6, §7 e §8; spec 001 Q8.
