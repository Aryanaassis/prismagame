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

- [x] T-401: job HUNT, início, resolução, cancelamento, eventos, rota, catálogo; conservação (SC-004)
  - Evidência (2026-12-09): testes antes (`hunt-flow.test.ts`, vermelho por módulo inexistente; contratos e HTTP escritos junto), depois verdes. Migração 014: `creature_definitions` e `action_jobs.hunt`, com a regra de que todo HUNT tem o retrato e nenhum outro tipo tem. O job guarda a criatura e o caçador do início (skills, vida regenerada até ali, melhor arma e armadura com a qualidade); a vida é fixada no início e não regenera durante a caçada (a leitura mostra `fullAt` null). A resolução só simula, com a semente do job: loot Comum só na vitória, Combate e Defesa, vida gravada, evento com o relato (resultado, ticks, golpes, dano levado, vida, loot, ganhos). Offline: cancela sem loot e sem mexer na vida (Q10)
  - Provado nos testes: retrato no job; vida regenerada até o início; armadura Excelente ×1,15; recusas (FORBIDDEN, CHARACTER_NOT_FOUND, UNKNOWN_CREATURE, CREATURE_NOT_HERE, TOO_WOUNDED, OVERWEIGHT, BUSY) sem efeito colateral; vitória com números exatos (5 golpes de 8 derrubam o Javali no tick 9; 4 × 6 de dano levado; vida 76); derrota com vida 1; mundo vivo (criatura editada no meio da caçada não muda o resultado); mesma semente, mesmo relato; SC-004 (três resoluções concorrentes, uma vence, loot uma vez; falha no meio desfaz e o reconciliador conclui)
  - Contratos (memória e PostgreSQL/PGlite): `getCreature`, `listCreatures`, `gearOf` (armas e armaduras por pilha e qualidade), job HUNT guardado e devolvido; catálogo com criaturas e números de combate dos itens; job ativo com `creatureId`; o Editor de Itens preserva arma e armadura ao editar (os campos chegam ao editor no T-601)
  - HTTP: `POST /v1/characters/:id/actions/hunt` (202, 422 com o motivo, 409 BUSY, 400 fora do esquema, 401) e `GET /v1/characters/:id/hunts` (criaturas do bioma do hexágono com a faixa de risco, a duração e o motivo quando não dá); catálogo com as criaturas
  - Pendências para o T-601 (editor): o grafo do Editor de Receitas não traz criaturas; a recusa de peso do Editor de Itens conta criações em andamento, mas ainda não o pior caso de loot das caçadas em andamento
  - Achado para o PO (Q14, nova): o personagem nasce numa Montanha; a Floresta mais próxima fica a 9 hexágonos do nascimento e a Planície a 11. Para caçar, o personagem novo precisa andar até lá. Nada foi mudado
  - Servidor 622 testes (36 pulados: os de PostgreSQL real e latência isolada, que crescem com os contratos), 99,05% linhas / 94,34% ramos; `start-hunt.ts` 100%; `tsc` limpo; `npm run ci` PASS (417), Gauntlet 0 regressões

## Incremento 5 — `/play`

- [x] T-501: Caçar no menu, vida, Ações Ativas, diário; tela única medida
  - Evidência (2026-12-09): testes antes (`hunt-view.test.ts` vermelho por módulo inexistente; API, `useGame` e `PlayScreen` com 4 falhas), depois verdes. Novo `hunt-view.ts` (puro): vida curta na barra de status e, no título, o tempo até encher (arredondado para cima) ou "sem regenerar durante a caçada"; botões "Caçar <criatura> · <duração>" com a faixa de risco e o motivo quando não dá; relato no diário e na notificação (vitória com loot, vida perdida e ganhos; derrota com a vida que sobrou; fuga). `jobLabel` "Caçando <criatura>". As opções de caça vêm do servidor junto com o personagem e o viewport; servidor sem a rota (anterior à spec 006) não mostra caça nem erro, e sem vida no personagem a barra não mostra vida
  - Prova ao vivo (Chrome, servidor dev em memória com conteúdo de teste nascendo na Floresta (1, −9), fora do repositório; `alpha.json` intocado): o menu mostrou Coletar Madeira, Coletar Frutas, "Caçar Javali Selvagem · 12,0 s" e "Caçar Filhote de Lobo · 15,0 s", ambos Risco alto; ao caçar, Ações Ativas "Caçando Javali Selvagem" com barra, e todas as ações bloqueadas com o motivo; ao fim, vida 100 → 58 com "cheia em 4 min 2 s" no título, e o diário com "Começou: caçar Javali Selvagem" e "Javali Selvagem escapou · −42 vida". Tela única: 0 px de rolagem na página e no painel em 501×587 e 1266×587
  - Achado para o PO (Q15, nova): com os números provisórios, de punhos o caçador nunca vence o Javali (0 vitórias em 200 sementes: o Javali sempre escapa no limite de 30 ticks); com a Lança de Pedra (Madeira + Pedra) vence 181 de 200 e o risco cai para Baixo. O Filhote de Lobo fica em Risco alto mesmo com Lança e Gibão (66 vitórias em 200). A faixa "Risco alto" não distingue "vitória impossível" de "difícil". Nada foi mudado
  - Achado de interface: no celular, com quatro ações e motivos no menu, o mapa encolhe (cerca de 70 px de altura durante a caçada); continua sem rolagem, mas fica pequeno. Fica para a verificação final (T-701)
  - CI do cliente 424 testes (eram 417), Gauntlet 0 regressões (duas violações apontadas no caminho e corrigidas: 6 parâmetros no `StatusBar` e aninhamento 6 no teste), validador PASS

## Incremento 6 — Editor

- [x] T-601: Editor de Criaturas e campos de combate no Editor de Itens, com auditoria
  - Evidência (2026-12-09): testes antes, nos dois lados. No servidor, `creature-editor.test.ts` falhou por não existir `editCreature`; as validações novas do domínio e os contratos também falharam. No cliente, `creature-draft.test.ts` falhou por não existir o módulo, com mais 9 falhas no editor, na API e na tela. Depois, tudo verde
  - Bug latente corrigido: o Editor de Itens só aceitava TOOL, RESOURCE, CONSUMABLE e EQUIPMENT. Salvar a Lança (WEAPON) ou o Gibão (ARMOR) seria recusado. Os tipos WEAPON e ARMOR entraram nos dois lados
  - Editor de Itens: dano e atributo da arma, ou armadura (os dois juntos são recusados, como no carregador), com limites (dano até 10.000, armadura até 100.000). O item é gravado inteiro, então tirar os campos deixa de ser arma; isso encerra a preservação provisória do incremento 4. A tabela ganhou a coluna Combate ("dano 8 (Destreza)", "armadura 60")
  - Alcançabilidade nos editores (FR-010, `admin-reach.ts`): os três editores recusam a edição que deixa criatura ou receita inalcançável a partir do personagem novo, contando a caçada. Isso resolve a pendência do T-401: uma receita nova com Pele de Javali agora é aceita. O Editor de Itens também passou a checar (antes não checava nem a troca de ferramenta). Criatura nova que o personagem novo não vence é recusada, como a receita nova inalcançável
  - Trava de peso do Editor de Itens: conta o pior loot das caçadas em andamento (memória e SQL), resolvendo a outra pendência do T-401
  - Editor de Criaturas: `PUT /v1/admin/creatures/:id` (200 `{activeHunts}`, 400 com detalhes, 401, 403), validação do carregador (`creatureErrors`, agora exportado), auditoria `CREATURE_UPSERT` (migração 015), mundo vivo avisado antes e depois de gravar ("1 caçada em andamento termina com a criatura anterior"). Aba nova no `/editor`, com biomas de terra em caixas de marcar, loot por linha e números nas unidades do designer
  - Prova ao vivo (Chrome, servidor dev em memória com `alpha.json` e uma conta admin de teste gerada na hora e apagada depois): a aba lista Javali e Filhote de Lobo com o resumo; editar a vida do Javali de 40 para 45 gravou, auditou (antes 40, depois 45) e o catálogo passou a mostrar 45; vida 100.000 foi recusada com "criatura wild-boar: inalcançável…; receita leather-jerkin: inalcançável…"; salvar a Lança como WEAPON deu 204; a tabela de itens mostrou a coluna Combate. Tela única no desktop (1280×585): página com 0 px de rolagem
  - Não medido ao vivo: o celular. A janela do Chrome não aceitou o redimensionamento desta vez (continuou 1280×585); o comportamento lista ou formulário está coberto pelos testes de tela
  - Achado de interface (para o T-701): com os 28 biomas de terra do `alpha.json`, o formulário de criatura passa 323 px da altura da coluna em 1280×585 e rola dentro da própria área (a página não rola). As receitas têm a mesma rede de segurança, mas não chegam a usá-la. Opções: recolher os biomas num seletor, ou mostrar só os escolhidos com um "adicionar bioma"
  - Servidor 642 testes (36 pulados), 99,08% linhas / 94,68% ramos; `admin-reach.ts` e `admin-edits.ts` 100%; `tsc` limpo. Cliente 432 testes; Gauntlet 0 regressões (uma violação de aninhamento no esquema do loot, apontada e corrigida); validador PASS

## Incremento 7 — Verificação

- [ ] T-701: SC-001 a SC-006
