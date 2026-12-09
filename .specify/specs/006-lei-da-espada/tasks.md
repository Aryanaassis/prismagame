# 006 — Lei da Espada — Tarefas

> **Spec:** [`spec.md`](spec.md) · **Plano:** [`plan.md`](plan.md) · Cada tarefa fecha com evidência (teste vermelho antes, verde depois, ou prova ao vivo).

## Incremento 1 — Regras puras do combate

- [x] T-101: acerto, dano e mitigação (Cap. IV 1.1), com os limites [5%, 95%]
- [x] T-102: melhor arma e armadura do inventário, com o fator de qualidade (Q7, Q8); punhos sem arma (Q6)
- [x] T-103: simulação em *ticks* (Q2): vitória, derrota (vida 1, Q4), fuga; mesma semente → mesmo relato
- [x] T-104: regeneração a partir da hora (Q5) e validação do início (BUSY, CREATURE_NOT_HERE, TOO_WOUNDED, OVERWEIGHT)
- [x] T-105: resolução (loot só na vitória, ganho de Combate e Defesa) e faixa de risco (Q11); propriedades de monotonia
  - Evidência (2026-12-09): `server/src/domain/combat.ts` (novo, puro) e `test/domain/combat.test.ts` (23 testes) escritos antes; vermelho por módulo inexistente, depois verde. Cobertura de `combat.ts`: 100% linhas e funções. Propriedade de monotonia sobre 300 sementes contra o Filhote de Lobo: skill, dano, armadura ou defesa maiores nunca trocam vitória por fuga ou fuga por derrota (cada golpe consome um sorteio, então o caçador mais forte acerta em todos os sorteios em que o mais fraco acertou). Faixa de risco por 200 sementes fixas: Lança contra Javali = risco baixo; punhos contra Lobo = risco alto (2 de dano por golpe, 30 golpes necessários, 15 possíveis)
  - Refatoração: o ganho que cria a skill no primeiro ponto saiu de `craft.ts` para `skills.ts` (`gainOrCreateSkill`), usado pela Forja e pela caçada; testes da Forja intactos e verdes
  - Servidor 557 testes (32 pulados já existentes: PostgreSQL real e latência isolada), 99,09% linhas / 94,11% ramos; `tsc` limpo; `npm run ci` PASS (417), Gauntlet 0 regressões

## Incremento 2 — Conteúdo

- [x] T-201: criaturas e itens de combate no esquema e no validador
  - Evidência (2026-12-09): `game-content.ts` ganha `CreatureContent`, `CombatContent` (skills de ataque e defesa, vida máxima) e os campos de arma (`weaponDamage`, `weaponAttribute`) e armadura (`armorValue`) do item. Testes antes: 22 casos novos de recusa (arma sem atributo, atributo desconhecido, armadura negativa, arma e armadura juntas, skill de combate inexistente, vida máxima, criatura duplicada, sem nome, sem bioma, bioma inexistente ou de água, números fora da faixa, loot inexistente, chance fora de (0, 1], quantidade). As verificações de item e de combate saíram de `validateContent` para funções próprias (limite S1 do Gauntlet)
- [x] T-202: `alpha.json` (Q9) e alcançabilidade estendida (SC-003)
  - Evidência (2026-12-09): `alpha-5` com Combate e Defesa (0,0 no personagem novo), Lança de Pedra (dano 8, Destreza; 2 Madeira + 2 Pedra, Martelo), Gibão de Couro (armadura 60; 3 Pele de Javali), Javali Selvagem e Filhote de Lobo com os números da Q9. PROVISÓRIOS, não fixados na Q9 e escolhidos aqui: pesos (Lança 2 kg, Gibão 3 kg, Pele de Javali 0,8 kg, Carne 0,5 kg, Pele de Lobo 1 kg), dificuldades (Lança 5,0, Gibão 10,0), tempos (Lança 10 s, Gibão 12 s, caçada 12 s e 15 s), ganho (Javali 50%, Lobo 60%, +0,1)
  - Alcançabilidade: o ponto fixo agora coleta, cria e caça. Uma criatura conta como caçada quando o melhor equipamento Comum alcançável, com as skills alcançáveis e a vida cheia, vence em ao menos uma das 200 sementes do risco. Testes antes, vermelhos e depois verdes: sem a receita da Lança, nenhuma criatura cai (punhos tiram 2 de 40 em no máximo 15 golpes) e o Gibão fica inalcançável; sem o Javali, o Gibão fica inalcançável; uma criatura que só cai com Combate alto exige outra que faça a skill subir; o validador recusa criatura invencível
  - Achado para o T-601: o Editor de Receitas monta o grafo do banco sem criaturas, então hoje vê o Gibão como inalcançável (antes e depois de qualquer edição, por isso não recusa por engano). Uma receita nova com Pele de Lobo seria recusada por engano: o grafo do editor precisa incluir criaturas quando elas forem para o banco
  - Carne Crua e Pele de Lobo ficam sem receita que as use (Q13); nenhuma regra do validador exige uso
  - Cliente: rótulos "Combate" e "Defesa" na tela de Skills (`skillLabel`, teste vermelho antes)
  - Servidor 586 testes, 99,15% linhas / 94,39% ramos (`game-content.ts` 100% linhas; os 2 ramos descobertos já existiam); `tsc` limpo; `npm run ci` PASS (417), Gauntlet 0 regressões

## Incremento 3 — Vida no servidor

- [x] T-301: migração, adaptadores e contrato da vida com regeneração
  - Evidência (2026-12-09): migração 013 (`health_updated_at`; vida e máximo já existiam desde a 001). `CharacterRecord.health` e `CharacterView.health` trazem o retrato gravado (vida, máximo, hora); `GameStore.setHealth` grava vida e hora e lança para personagem inexistente. O personagem novo nasce com a vida máxima do modelo, nos dois adaptadores. A leitura pelo jogador (`viewCharacter`, com a hora do servidor) devolve `{ current, max, fullAt }`: vida regenerada e hora em que enche (`healthFullAt`, puro)
  - Mudança no incremento 2: a vida máxima saiu do bloco `combat` e foi para `characterTemplate.healthMax`, onde já estão as outras propriedades do personagem novo; assim criar personagem não ganhou parâmetro novo
  - Testes: `healthFullAt`; contrato do repositório (nasce cheio com o máximo do modelo; `setHealth`; personagem inexistente) e de leitura (retrato) nos dois adaptadores, inclusive PostgreSQL (PGlite) com a migração; caso de uso (40 de vida às 1 s → 50 aos 61 s, enche aos 361 s; cheia → `fullAt` null); criação com máximo 90 vindo do modelo; rota HTTP devolve a vida. Os testes foram escritos antes do código, mas a rodada vermelha não foi registrada neste incremento (a primeira execução já foi com a implementação)
  - Servidor 592 testes (33 pulados: os 32 de antes e o contrato novo na suíte de PostgreSQL real), 99,12% linhas / 94,42% ramos; ramos descobertos só em linhas anteriores; `tsc` limpo; `npm run ci` PASS (417), Gauntlet 0 regressões

## Incremento 4 — Ação HUNT no servidor

- [ ] T-401: job HUNT, início, resolução, cancelamento, eventos, rota, catálogo; conservação (SC-004)

## Incremento 5 — `/play`

- [ ] T-501: Caçar no menu, vida, Ações Ativas, diário; tela única medida

## Incremento 6 — Editor

- [ ] T-601: Editor de Criaturas e campos de combate no Editor de Itens, com auditoria

## Incremento 7 — Verificação

- [ ] T-701: SC-001 a SC-006
