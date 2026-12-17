# Estudo 20 — Jogabilidade, funções e conteúdo do "Prismma Game", jogados ao vivo

> **Origem:** pedido do PO (2026-12-08): "aprofunde seu estudo de jogabilidade, interface, funções e conteúdo em geral do arquivo arqueológico".
> **Estatuto:** estudo (DEC-04). Recomenda; não decide. A régua são os Manifestos (Cap. IV, leis do jogo; Cap. V, administração; Cap. VI, escopo da Fase II).
> **Complementa:** [`arqueologia-01-prismma-game.md`](arqueologia-01-prismma-game.md) (camadas e documentos) e o [estudo 19](19-interface-arqueologia-ao-vivo.md) (interface).

---

## 1. Resposta curta

1. **O jogo antigo tinha a forma de um jogo, mas quase nenhuma regra por trás.** Das 8 ações do jogador, só duas mudavam o mundo como prometiam: **viajar** e **criar item**. Caçar levava 12 s e não dava nada. Explorar não fazia nada. Minerar e cortar davam +1 item sem ferramenta, sem subir skill e sem esgotar o hex.
2. **O conteúdo não se fechava.** O mundo salvo tem 5.400 hexes e **nenhuma criatura**, então a única quest (matar 3 wyverns) é impossível. Das 3 receitas, 2 são inalcançáveis: cada uma exige uma skill que só sobe fabricando a própria receita.
3. **A economia criava moeda.** Cada venda ao mercador soma 10 de ouro ao jogador sem tirar do mercador (medido: 10.500 → 10.510). O preço vinha do cliente, igual para qualquer item.
4. **O que vale levar** são **formatos e ideias**, não regras:
   - criatura, POI, quest e tabela de loot como dados;
   - o laço "aceitar → objetivo → entregar";
   - o painel de inspeção do admin;
   - receitas com skill mínima;
   - a lição de que **todo conteúdo precisa de verificação automática de alcançabilidade e conservação**.
   É isso que a Fase II pede (Lei da Forja, Lei da Espada, mercadores NPC).
5. **Proposta:** três regras de engenharia para as specs da Fase II (§7) e quatro perguntas ao PO (§9).

## 2. Método

- **Código:** leitura integral do motor (`src/lib/events.ts`, 751 linhas), da ação de servidor (`event-actions.ts`), do gerador e da persistência (`game-data.ts`), do loot (`loot-generation-service.ts`), dos diálogos de comércio e quest e dos 10 componentes de admin.
- **Conteúdo:** análise por script de `characters.json`, `creatures.json`, `pois.json`, `quests.json`, `items.json`, das tabelas de loot, dos itens em camadas e do mapa salvo (`map.json`, 5.400 hexes).
- **Ao vivo:** na cópia `_vivo` (servidor `:9004`, sem chave Gemini), cada ação foi exercida pela interface e o resultado foi conferido no JSON gravado.
  - Para não esperar viagens de 8 s por hex, o personagem foi **posicionado direto no JSON da cópia** antes de cada cenário (mercador, Celestia, montanha com caverna).
  - O JSON foi restaurado ao fim. O original em `Firebase_Arqueologia/` não foi tocado.

## 3. O laço de jogo como existia

| Ação | Onde aparece | Duração | O que o código promete | O que acontece de fato (ao vivo) | No `/play` hoje (2026-12-17) |
|---|---|---|---|---|---|
| Viajar | qualquer hex não atual | 8 s × distância | ir ao destino | **Funciona**, mas é teletransporte a qualquer distância: atravessa água, geleira e ilhas flutuantes. O botão mostra outro tempo (estudo 19, A3) | ✅ Caminhada passo a passo pelo A*, 714 ms por metro, sem teletransporte (specs 009 e 041; `DEC-84`). |
| Minerar ("Mine Iron") | Montanha | 10 s | +1 Minério de Ferro | +1 minério (11 → 12). **Sem ferramenta, sem subir Mining (ficou 15) e sem estoque no hex** | ✅ Por objeto (veio), com ferramenta, estoque no hexágono e ganho de skill (specs 010 e 015). |
| Cortar ("Cut Wood") | Floresta | 8 s | +1 Madeira de Carvalho | o mesmo padrão (código idêntico ao da mineração) | ✅ Por objeto (árvore), com machado, estoque e renascimento (spec 010). |
| Caçar ("Hunt") | qualquer terreno, menos água, arquipélago e geleira | 12 s | — | **Nada**: o tratamento de conclusão é um `return currentState` ("Placeholder") | ✅ Job de caçada com fórmulas do Cap. IV e loot (specs 006 e 013). |
| Explorar POI | hex com POI | — | — | **Nada**: o motor não trata o evento. Nenhum retorno na tela | ✅ Portais vagantes e masmorras (specs 014 e 018). |
| Criar item | aba Crafting | 5 s | consome insumos, dá o item, +1 na skill da receita | **Funciona** (–1 madeira, +1 Cabo de Madeira, skill Woodworking descoberta com 1). É a **única ação que sobe skill** | ✅ Receitas com alcançabilidade testada, qualidade, bancada e estação (specs 005 e 054). |
| Atacar criatura | hex com criatura | instantâneo | dano = Força × [0,75; 1,25), revide da criatura | **Inexercível**: não há criatura no mapa. Pelo código, a vida do jogador pode chegar a 0 sem consequência | ✅ Na caçada (spec 006); PvP direto entre jogadores (spec 029). |
| Comerciar | hex do mercador | instantâneo | compra a 25, venda a 10 | funciona e **cria moeda** (§4.2) | ✅ Relicários com livro-razão, taxa de 5% e cotação regional (specs 020 e 023; `DEC-131`). |
| Falar / quest | hex da quest-giver | instantâneo | aceitar, progredir, entregar | aceitar funciona. **Progredir é impossível** (§4.3) | ❌ Quests não existem; a Jornada Inaugural guia por marcos (spec 035). |

**Ritmo:** o cliente pergunta ao servidor a cada 2 s se a ação acabou (`PLAYER_ACTION_TICK`) e recarrega o estado inteiro (mapa de 334 KB e personagens). A ação só termina enquanto a aba está aberta: **com o jogador desconectado, o mundo para**. É o contrário do Manifesto (Cap. II Art. 2, ações que correm no servidor).

## 4. Sistemas

### 4.1 Progressão

- **Skills de 0 a 100 por skill** (Swordsmanship 75, Mining 15…). O Manifesto usa ×10, teto total de 700,0 e trava (IMM-003). Fórmula de ganho: +1 fixo por criação. **Coletar não ensina nada**, e isso quebra o laço central do MVP ("coletar → skill sobe → coletar mais rápido").
- **Nível 12, 4 atributos, Vida, Mana e Stamina** aparecem na tela, mas nada os usa, salvo a Força no dano. Não há experiência, regeneração nem morte. Mana e Stamina nunca gastam.
- **Peso máximo de 150 kg** exibido; nenhuma ação confere peso. O mercador vende sem limite de carga.

### 4.2 Economia

- **Preço vindo do cliente** (`price: 10` e `price: 25` fixos no diálogo), igual para minério e para o Machado de Ferro.
- **Venda cria moeda:** o jogador recebe e o mercador não paga. Medido: jogador 500 → 485 (vendeu 1 madeira por 10, comprou 1 minério por 25) e mercador 10.000 → 10.025. A soma subiu 10.
- **O loot de criatura gera "Gold" como item de inventário** (`id: 'gold'`), separado do campo `gold` do personagem: duas moedas que não se somam.
- Não há taxa de mercado, sumidouro nem registro. Compare com o Cap. IV 3.2 (5% ajustável) e o Cap. V 1.1 ("Balança Econômica" com alerta de duplicação).

### 4.3 Quests

- **Formato:** `{id, title, description, objectives: [{type: 'kill', target, count, current}], rewards: {type: 'gold', gold}, questGiverId}`.
- **Laço:** falar → aceitar → matar → entregar → ouro. A entrega é conferida no servidor.
- **Uma quest só, e impossível:** o alvo `mountain-wyvern` existe apenas dentro da definição do POI "Wyvern's Lair", e o mapa salvo tem 15 covis e **0 criaturas** (o mapa foi gerado antes das criaturas, ou elas nunca foram gravadas; em todo caso, nada as recoloca).
- **Diálogo pobre:** a fala própria da Celestia nunca aparece quando há quest a oferecer. Em seu lugar entra a descrição da quest, escrita em terceira pessoa ("Celestia… has asked you"). As falas de progresso e entrega são fixas no componente e falam de "montanhas" para qualquer quest.
- **Só um tipo de objetivo** (`kill`). O Cap. V 2.3 pede FETCH, KILL, REACH e TALK, além de gatilhos, condições e recompensas variadas.

### 4.4 Criação (*crafting*)

| Receita | Insumos | Skill exigida | Quem sobe essa skill | Alcançável do zero? | No `/play` hoje (2026-12-17) |
|---|---|---|---|---|---|
| Wooden Handle | 1 Oak Wood | Woodworking 0 | a própria receita | **Sim** | 🔁 Receitas novas no `alpha.json` (15), todas alcançáveis por personagem novo (teste de alcançabilidade). |
| Iron Axe Head | 3 Iron Ore | Blacksmithing 10 | só a própria receita | **Não** (precisa de 10 para ganhar o 1º ponto) | 🔁 Idem. |
| Iron Axe | 1 Head + 1 Handle | Weaponsmithing 15 | só a própria receita | **Não** (o personagem semente tem 1) | 🔁 Idem. |

- As receitas estão **fixas no componente** do cliente, não no conteúdo.
- A interface **esconde** o que não pode ser feito. O servidor **não confere** insumos nem skill: um insumo ausente é simplesmente pulado, e o item sai de graça se o pedido chegar direto.

### 4.5 Combate

Pelo código (inexercível ao vivo): o combate é instantâneo, por clique e sem *timer*. A fórmula é própria (não a do Cap. IV 1.1) e usa `Math.random` dentro do redutor. A criatura revida, e não há fuga, morte do jogador nem recuperação. O loot (tabela por criatura, *rolls* × chance) cai no inventário. Itens "procedurais" viram o *placeholder* `[Generated] longsword`.

### 4.6 Mundo e conteúdo

- **Mapa:** 90 × 60 = 5.400 hexes, semente 1338, 14 dos 30 biomas, 38% água (já registrado na arqueologia 01).
- **Criaturas:** 3 definidas (Goblin Scout nv 2, Forest Wolf nv 4, Swamp Lurker nv 7) e a Wyvern só dentro do POI. O Swamp Lurker não tem tabela de loot, e o Forest Wolf usa a tabela do goblin.
- **POIs:** 3 tipos (Echoing Cave ×84, Forgotten Ruins ×48, Wyvern's Lair ×15), sem nada a explorar dentro.
- **Surgimento só na geração:** `spawnChance` é sorteado uma vez, quando o mapa nasce. Editar criaturas e POIs no admin **não muda o mundo existente**, e o que morre não volta.
- **NPCs:**
  - Barnaby, mercador, fica numa **geleira**;
  - Celestia, que dá a quest, fica numa montanha;
  - Bjorna, guarda, fica num vulcão e não tem função;
  - nenhum NPC tem rotina, estoque que se renove ou preço próprio.
- **Itens:** 7 no compêndio. Os 2 gerados por IA pesam **15 g** (machado e espadão), contra 2.500 g do Machado de Ferro.
- **Mistura de idiomas:** compêndio em inglês, raridades e modificadores em português ("Comum", "Afiada", "Lâmina Vampírica").
- **Itens em camadas** (raridade × modelo × modificadores × únicos): formato bom, já adotado (DEC-19, DEC-26, DEC-27). O gerador nunca foi escrito.

### 4.7 Administração (contra o Cap. V)

| Ferramenta antiga | O que faz | Cap. V | Situação aqui | No `/play` hoje (2026-12-17) |
|---|---|---|---|---|
| Compêndio de itens | lista e detalhe | 2.2 | `/editor` (T-406) cria e edita, com auditoria | ✅ `/editor` (itens, receitas e criaturas), com auditoria SHA-256. |
| Editor de mapa | troca o terreno e adiciona hex vizinho por direção | 2.1 | `/editor` cria, edita e apaga com estoque exato. O "adicionar na direção X" é uma boa ideia de UX | ✅ `/editor`; no mundo planetário, apagar devolve o hexágono gerado (spec 056). O "adicionar na direção X" não foi feito. |
| Editor de POI e de criatura | forma, biomas compatíveis, % de surgimento, imagem por IA | 2.2 | não existe; será preciso na Fase II. **Precisa afetar o mundo vivo** (§4.6) | 🟡 Criaturas sim (`PUT /v1/admin/creatures/:id`); POI não existe (os portais vêm das regras do conteúdo). |
| Visualizador e inspeção de personagem | busca, inventário, adicionar item, "Ban" | 1.3 | não existe. O "Ban" antigo só gravava `status: 'Banned'`, sem efeito nem auditoria. "Mute", "Jail" e "Force Disconnect" eram botões sem ação | ❌ Igual: não existe moderação (banir, silenciar); a conta só tem o status `banned`, sem rota nem efeito pela API. |
| Criar personagem | nome, nível, clã, posição | — | jogador cria pelo `/play` (T-202) | ✅ Igual. |
| Gerador de arte de bioma | *prompt* geral e por bioma | — | arte placeholder já trazida (DEC-24) | ✅ Igual (arte placeholder); o mapa usa texturas próprias e a pirâmide rasterizada (spec 044). |

## 5. Achados, em ordem de gravidade

| # | Achado | Classe | No `/play` hoje (2026-12-17) |
|---|---|---|---|
| J1 | Venda ao NPC cria moeda; preço vindo do cliente | economia / segurança | ✅ Resolvido: preço do servidor e moeda só por livro-razão (spec 020). |
| J2 | Servidor sem validação (`// TODO: Add event validation`): distância, local, insumos e skill não são conferidos; jogador fixo `uuid-aethelred` | segurança | ✅ Resolvido: servidor autoritativo valida tudo (spec 001 em diante). |
| J3 | Mundo sem criaturas, e quest e combate impossíveis | conteúdo | 🟡 Criaturas e combate resolvidos; quests continuam inexistentes. |
| J4 | 2 de 3 receitas inalcançáveis | conteúdo / progressão | ✅ Resolvido: alcançabilidade testada (`DEC-48`). |
| J5 | Coletar não sobe skill; ação de caçar e explorar vazias | progressão | ✅ Resolvido: coleta, caça e exploração sobem skill e dão resultado. |
| J6 | O mundo só avança com a aba aberta (*tick* do cliente) | arquitetura | ✅ Resolvido: o servidor resolve os jobs e roda os processos periódicos (`DEC-127`). |
| J7 | Surgimento só na geração: o admin edita definições que não afetam o mundo, e nada renasce | conteúdo / operação | ✅ Resolvido: renascimento e surgimento são processos do servidor (spec 010, fauna da spec 042). |
| J8 | Vitais, nível, atributos e peso decorativos | progressão | ✅ Resolvido: vida, carga e skills têm efeito (specs 006, 027 e 055). |
| J9 | Moeda em dois lugares (campo `gold` e item "Gold") | economia | ✅ Resolvido: moeda só no saldo do personagem, com livro-razão. |
| J10 | Redutor com `Math.random` e mutação de objetos (`quantity += 1`) | arquitetura (já em arqueologia 01) | ✅ Resolvido: RNG injetável e semeado, domínio puro. |

Todos estes já estão **superados** no `server/` onde há sistema equivalente: validação no servidor, ações como *job*, skill por uso com IMM-004, estoque por hex, peso em gramas e trava. Eles servem de **lista de verificação** para o que a Fase II vai construir.

## 6. O que aproveitar

| Peça | Como entra | Destino | No `/play` hoje (2026-12-17) |
|---|---|---|---|
| Formato de criatura (nível, vida, ataque, defesa, biomas, % de surgimento, `lootTableId`) | conteúdo validado. Atributos e fórmulas do **Cap. IV 1.1**, não os antigos | spec de Combate PvE (Lei da Espada) | ✅ Feito (spec 006; fauna na 042). |
| Tabela de loot (`rolls`, `chance`, `quantity {min,max}`, tipos item / procedural / moeda) | conteúdo validado, RNG injetável e semeado, moeda num lugar só | Combate PvE e itens em camadas | ✅ Feito (loot por criatura com chance e quantidade). |
| Formato de POI (tipo, biomas, criaturas residentes) | POI com conteúdo a explorar (*job* com resultado) | spec de Exploração | ✅ Feito como portais vagantes e masmorras (specs 014 e 018). |
| Quest (objetivo, contagem, entrega no servidor) | ampliar para os 4 objetivos e as condições do Cap. V 2.3 | spec de Quests (pós-Fase II?) | ❌ Não feito. |
| Receita com skill mínima | receitas no conteúdo, com **verificação de alcançabilidade** | spec de Crafting (Lei da Forja) | ✅ Feito (spec 005). |
| Mercador com estoque e ouro próprios | preço do servidor, taxa do Cap. IV, estoque que se renova | spec de Mercadores NPC | ✅ Feito (spec 020; estoque por período). |
| Inspeção de personagem e intervenções | Cap. V 1.3 com confirmação dupla e auditoria (já temos a trilha SHA-256) | spec de Moderação | ❌ Não feito. |
| "Adicionar hex na direção X" | atalho no Editor Cartográfico | melhoria do `/editor` | ❌ Não feito. |

## 7. Três regras de engenharia para as specs da Fase II

1. **Alcançabilidade verificada.** O validador de conteúdo prova, num teste, que toda receita, toda quest e todo alvo de quest são alcançáveis a partir de um personagem novo. É um grafo (skill → receita → item → receita), e um ciclo sem entrada falha o teste. Isso pegaria J3 e J4.
2. **Conservação de moeda.** Toda mudança de saldo é um lançamento com fonte e destino, e um teste de propriedade garante que a massa monetária só muda pelas fontes e sumidouros declarados no Cap. IV. É a base da "Balança Econômica" do Cap. V 1.1. Isso pegaria J1 e J9.
3. **Mundo vivo, não fotografia.** Surgimento, renascimento e estoque são processos do servidor (estudos 17 e 18; DEC-28 a DEC-42), nunca sorteios feitos só na geração. Editar uma definição no admin tem efeito declarado sobre o mundo existente. Isso pegaria J7.

## 8. Relação com o Manifesto Cap. VI (Fase II)

| Feature da Fase II | O que a arqueologia oferece | O que falta | No `/play` hoje (2026-12-17) |
|---|---|---|---|
| Crafting completo (Lei da Forja) | formato de receita; itens em camadas (DEC-19) | receitas no conteúdo, alcançabilidade, qualidade (Cap. IV) | ✅ Feito (spec 005, com qualidade). |
| Combate PvE por *timer* (Lei da Espada) | formatos de criatura e loot | fórmulas do Cap. IV 1.1, combate como *job*, morte e recuperação, renascimento | ✅ Feito (spec 006). |
| Mercadores NPC | diálogo de troca, estoque e ouro do NPC | preço do servidor, taxa, renovação, conservação | ✅ Feito (spec 020; Relicários na 047). |
| Clãs | nada (só o campo `clan`) | spec própria | ✅ Feito (specs 021 e 022). |

## 9. Perguntas ao PO

1. **Ordem da Fase II.** A arqueologia ajuda mais em **Combate PvE** (formatos de criatura e loot prontos) e em **Crafting**. *Recomendação:* começar pela **Forja**, que estende o laço de coleta que já funciona (madeira e pedra → ferramenta melhor → coleta mais rápida), e depois a Espada.
2. **Regras do §7.** Adotar as três como regra para todas as specs de conteúdo (registrar como DEC)?
3. **Quests e POIs.** Entram na Fase II (o Cap. VI não as lista) ou ficam para depois?
4. **Conteúdo antigo.** Aproveitar nomes e descrições (Goblin Scout, Forest Wolf, Echoing Cave, Lâmina Vampírica…) como conteúdo inicial, traduzidos e revistos, ou começar do zero?

### Respostas do PO (2026-12-08)

1. **Ordem:** a Fase II começa pela Forja (DEC-47).
2. **Regras do §7:** adotadas para toda spec de conteúdo (DEC-48).
3. **Quests e POIs:** entram na Fase II (DEC-49).
4. **Conteúdo antigo:** reaproveitado, traduzido e revisto (DEC-50).
