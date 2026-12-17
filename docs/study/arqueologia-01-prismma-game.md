# Arqueologia 01 — Workspace "Prismma Game" (Firebase Studio)

> **Fonte:** workspace `studio-1098550524` do Firebase Studio, projeto Firebase `prismma-online-legacy-forger`.
> **Coletado em:** 2026-12-07, desarquivado e empacotado no próprio workspace (`tar`, com `.git`, sem `node_modules`/`.next`).
> **Cópia local:** `Firebase_Arqueologia/` na raiz do repositório, **fora do git** (`.gitignore`), pois contém `.git` e `.env` próprios.
> **Integridade:** `arq-prismma-game.tar.gz`, SHA-256 `42c61cdeecf65d3559657b6966628fec83b034694adfa8b8367fd8b3eb5083f0`; `git fsck` sem erros.
> **Estatuto:** material de inspiração (nível 3 da hierarquia de fontes). Nada aqui vence o Manifesto.
> **Conferência de 2026-12-17:** hash do pacote e todos os números do inventário (§2) reconferidos na cópia local; colunas **Hoje** nas tabelas.
> **Decisões derivadas:** DEC-19 (itens em camadas) e DEC-20 (14 biomas), em `.mom/memory/decisions.json`.

---

## 1. Visão geral

Protótipo Next.js 15 + React 18 + Tailwind/Shadcn, gerado por prompts ao Gemini no Firebase Studio. **278 commits**, cada um com o prompt do PO como mensagem (o Studio corta em ~72 caracteres: o texto integral dos prompts se perdeu), em duas campanhas:

| Campanha | Commits | Foco |
|---|---:|---|
| 21–23/07/2025 | 183 | mapa hexagonal, geração procedural do mundo, arte de biomas por IA, POIs, criaturas, caça, editores de admin |
| 03–05/10/2025 | 95 | planos de arquitetura (eventos, renderização, visão de região, geração de itens) e implementação parcial: comércio, quests, loot |

Persistência: **arquivos JSON no disco via Server Actions**. Apesar do nome do projeto Firebase, **não há Firestore nem Auth**; o Firestore aparece só como plano. Estado final: 404 na página inicial, não resolvido. O `.env` (chave Gemini) **nunca foi commitado**. Há sinais de que o workspace foi exportado para o Antigravity (`.agents/skills/fbs-to-agy-export`, `metadata.json`).

## 2. Inventário

| Item | Medida | Hoje (2026-12-17) |
|---|---|---|
| Mapa salvo | 5.400 hexes axiais (90×60), **14 biomas presentes**: water 2067, plains 916, hills 798, forest 515, steppe 243, volcanic 229, archipelago 220, mountain 146, glacier 82, jungle 75, swamp 69, tundra 31, petrified_forest 8, ashlands 1 | ✅ Conferido em `Firebase_Arqueologia/src/data/map.json` (5.400; as 14 contagens batem). |
| Biomas definidos no código | **30** (`TileType`): os 14 acima + desert, taiga, savanna, badlands, mesa, canyon, mushroom_forest, crystal_caves, faelands, boneyard, haunted_woods, mangrove, wasteland, obsidian_fields, floating_islands, river | ✅ Conferido: 30 valores no `TileType` de `world-map.tsx`. |
| Conteúdo | 3 criaturas, 7 itens, 3 POIs, 1 quest, 4 personagens (1 jogador, 3 NPCs), 1 tabela de loot, 1 modelo/1 modificador/5 raridades/1 único | ✅ Conferido nos JSON de `src/data` (4 personagens, 3 criaturas, 7 itens, 3 POIs, 1 quest). |
| Arte | 7 imagens de bioma geradas por IA (`public/generated/biomes`: desert, forest, hills, jungle, mountain, plains, water; ~250 KB cada) | ✅ Conferido: 7 PNG em `public/generated/biomes`. |
| IA (Genkit) | 5 flows: arte de bioma e visual (`gemini-2.0-flash-preview-image-generation`), narrativa (`gemini-1.5-flash`), áudio TTS, propriedades de item | ✅ Conferido: 5 arquivos em `src/ai/flows`. |
| Código | ~11,6 mil linhas TS/TSX; 13 componentes de jogo, 10 de admin | ✅ Conferido: 11.635 linhas TS/TSX em `app/`, `lib/` e `src/`; 13 componentes de jogo e 10 de admin. |
| Documentos | 18 specs em `docs/` (1.274 linhas) + 4 planos na raiz | ✅ Conferido: 18 `.md` em `docs/` (1.274 linhas) e 4 `*_PLAN.md` na raiz. |

## 3. Estudo por camada

### 3.1 Geração do mundo (`src/lib/game-data.ts`)

- PRNG semeado `sfc32` (semente 1338) com **dois fluxos separados**: um para o relevo e outro para o conteúdo (POIs e criaturas). Mudar o conteúdo não altera o relevo.
- Ruído 2D tipo Perlin (permutação embaralhada pelo PRNG, portanto determinística). Elevação por FBM (5 oitavas, persistência 0,5, lacunaridade 2, frequência 0,04), mais umidade (0,05), temperatura (0,035) e um quarto ruído "estranho" (0,15) para biomas raros.
- Máscara de ilha: `elevação × (1 − distância^1,8)`.
- Classificador `getBiome(e, m, t, weird)` com limiares fixos (ex.: `e > 0,95` glacier, `e < 0,2` water).
- **Achado:** o ruído é normalizado como `0,5 × (1 + n)` e se concentra perto de 0,5. No mapa salvo, `weird > 0,8` aconteceu em só 9 de 5.400 hexes (petrified_forest 8, ashlands 1); `weird > 0,9` e `t > 0,8` nunca aconteceram. Por isso 16 dos 30 biomas (canyon, crystal_caves, faelands, desert, savanna, mesa…) são **código morto** nesta semente. Os 14 adotados pela DEC-20 são exatamente os que o gerador consegue produzir.
- Água ocupa 38% do mapa. Hoje não existe regra de travessia.

**Aproveitamento:** portar o gerador para uma ferramenta de conteúdo do servidor (função pura `semente → HexTile[]`, testável por instantâneo) que alimente o loader idempotente existente. Os limiares e frequências viram parâmetros de conteúdo.

### 3.2 Motor de eventos (`src/lib/events.ts`, `src/app/actions/event-actions.ts`)

Redutor `processGameEvent(state, event) → state` com 27 tipos de evento: coleta (MINE/CHOP/HUNT), viagem, craft, comércio, diálogo, quests, combate, loot e TICK. Ações com tempo ficam em `currentAction` e são concluídas por um `PLAYER_ACTION_TICK` disparado **pelo cliente** via `setInterval`.

Defeitos encontrados (todos já evitados pelo `server/` atual):

| Defeito | Onde | Consequência | Hoje (2026-12-17) |
|---|---|---|---|
| "Função pura" com `Math.random` e mutação (`oreItem.quantity += 1`, `event.payload.damage = …`) | MINE/CHOP/CRAFT/INVENTORY_ITEM_ADDED, combate | estado anterior corrompido; resultado não reproduzível | ✅ Superado no `server/`: domínio puro, RNG injetável. |
| **Preço vem do cliente** no payload de compra e venda | `PLAYER_ACTION_BUY_ITEM`/`SELL_ITEM` | o jogador escolhe quanto paga | ✅ Superado: preço do servidor (spec 020). |
| `playerId` fixo no código; "TODO: validação" | `dispatchServerEvent` | sem autenticação nem autorização | ✅ Superado: sessão e validação no servidor. |
| Viagem a qualquer distância, 8 s por hex, sem caminho | `PLAYER_ACTION_TRAVEL` | atravessa água e obstáculos | ✅ Superado: caminhada pelo A* (spec 009). |
| Craft consome recursos na conclusão sem revalidar | `PLAYER_ACTION_CRAFT_COMPLETED` | estoque negativo possível | ✅ Superado: insumos saem no início, na transação (spec 005). |
| Skill limitada a 100 | craft | diverge de IMM-003 (×10, teto 7000) | ✅ Superado: ×10 com teto 7000 (IMM-003). |
| Ler tudo → processar → gravar dois JSON | Server Action | sem transação nem concorrência; duas abas perdem escrita | ✅ Superado: PostgreSQL com transação e travas. |

**Aproveitamento:** o **catálogo de ações** serve de mapa para specs futuras: comércio com NPC, diálogo, quests, craft, caça, exploração de POI e combate com retaliação. A convenção `X` → `X_COMPLETED` corresponde ao nosso job → `ACTION_COMPLETED`. Também vale o padrão "efeito impuro orquestrado fora do redutor, que gera um evento de consequência" (loot → `INVENTORY_ITEM_ADDED`): é o mesmo princípio do nosso outbox, só que sem atomicidade.

### 3.3 Itens e loot (adotado: DEC-19)

Formato de dados (`src/data/items/`):
- **Modelo base:** `id, name, itemType, slot, damageType, baseStats{damage, speed, critChance}, baseWeight (g), minLevel, tags[]`.
- **Modificador:** `id, name, type prefix|suffix, effects[{stat, method add|add_percent, value}], allowedTags[], minItemLevel, rarityWeight`.
- **Raridade:** Comum/Incomum/Raro/Épico/Lendário com `numPrefixes`, `numSuffixes`, `modifierBudget` (1,0 → 2,5).
- **Único:** `baseTemplate`, `flavorText`, `uniqueEffects[]` (inclui efeitos fora do sistema de modificadores, como `lifesteal`), `overrideStats`, `minLevel`.
- **Tabela de loot:** `rolls` e entradas `type item|procedural|gold`, `chance`, `quantity{min,max}`. A criatura referencia `lootTableId`.

**Estado real:** só os dados existem. O gerador nunca foi escrito: `generateLootForCreature` devolve placeholders (`[Generated] longsword`) com `Math.random`, e os passos 2–4 do guia continuam `☐`. O fluxo descrito (rolar o único primeiro e, se falhar, o procedural) **não** corresponde ao código, que rola todas as entradas de forma independente.

**Lacunas a decidir antes de implementar:**
1. A semântica do `modifierBudget` não está definida ("aplicar o orçamento aos valores": multiplicador? teto?).
2. A raridade é escolhida "pela sorte e pelo nível da criatura", sem fórmula.
3. `minLevel`/`minItemLevel` pressupõem um nível de personagem, e o Manifesto é baseado em skills. É preciso mapear para requisito de skill.
4. A entrada `gold` é **fonte de moeda** e precisa entrar no balanço de fontes e sumidouros do Cap. IV (IMM-005).
5. Os stats (`damage`, `speed`, `critChance`) precisam se encaixar nas fórmulas de combate do Cap. IV.

**Destino:** gerador como função de domínio no `server/` (RNG injetável, já existente), com conteúdo validado por `validateContent` e contrato de determinismo (mesma semente → mesmo item).

### 3.4 Conteúdo do mundo: criaturas, POIs, quests, NPCs

- **Criatura:** `level, stats{health, attack, defense}, compatibleBiomes[], spawnChance, lootTableId, aiHint`. A instância ganha `instanceId` e `currentHealth`.
- **POI:** `type cave|ruins|lair|resource|craft|settlement|wonder`, `compatibleBiomes`, `spawnChance` e criaturas próprias (o covil traz a wyvern).
- **Quest:** objetivos `{type: kill, target, count, current}` com recompensa e `questGiverId`. O progresso avança no evento de morte da criatura. Modelo simples e orientado a eventos, bom ponto de partida.
- **NPC = personagem** com `gold` e inventário finito: o comerciante só vende o que tem e acumula o ouro recebido. Ideia útil para a economia do Cap. IV, mas com preço calculado no servidor.

Os nomes estão em inglês e os stats são arbitrários. Servem de **formato**, não de valores.

### 3.5 Renderização do mapa (`world-map.tsx`, `docs/map-rendering/`)

A spec é a melhor peça técnica do acervo e se aplica diretamente ao `/play`:
- **Câmera única** `{x, y, k}` aplicada a um `<g transform>`, **sem `viewBox`**. Três espaços explícitos: tela, mundo e axial, com fórmulas de ida e volta.
- **Arrastar** aplicando o delta ao transform do início do gesto (sem erro acumulado); **zoom ancorado no cursor** (`x' = px − wx·k'`).
- **Culling:** cantos da tela → mundo → axial → caixa mín./máx. em q,r, com margem, e filtro.
- **LoD** como função pura do zoom: < 0,4 só cor; 0,4–1,1 ícone do bioma; > 1,1 personagens e POIs. `React.memo` por hexágono.
- Hex *flat-top*, `HEX_SIZE 60`, `axialToPixel`/`pixelToAxial` com arredondamento cúbico correto. Essa orientação foi declarada "cânone" pelo PO depois de ~15 prompts de ajuste (`9a2b3db`).
- Paleta Tailwind e ícone (lucide ou SVG próprio) para todos os 30 biomas.

**Aproveitamento:** levar as fórmulas de câmera e culling para `src/lib/game-client/hex-layout.ts` (funções puras com teste) e **derivar o `radius` pedido ao `/viewport` da câmera**, em vez de usar um valor fixo. Antes de adotar a paleta, medir o contraste: a seleção já falhou aqui uma vez (1,80:1 sobre Planície).

### 3.6 Interface: Visão de Região (`docs/region-view/`, `action-panel.tsx`)

- Duas camadas: o mapa (estratégica) só **seleciona**; o painel da região (imersiva) mostra arte do bioma em 16:9 e as ações contextuais. Um orquestrador (`PlayerView`) guarda `selectedTile` e encaminha intenções. O fluxo de dados é unidirecional.
- **Regra de ouro:** toda ação local fica desativada se o personagem não está no hex; "Viajar para aqui (Ns)" mostra o tempo estimado.
- Cartões de criatura com barra de vida e "Atacar"; cartões de POI com "Explorar"; fila de ação com barra de progresso.
- Outros painéis: personagem, inventário e skills, craft, diário de quests, diálogo de comércio, log de eventos.

**Aproveitamento:** é praticamente a evolução natural do menu contextual do `/play`. Mostrar a ETA calculada com a fórmula IMM-004 é um ganho direto.

### 3.7 Administração (`src/components/admin/`)

Editor de mapa (trocar o tipo do hex), editor de POIs e de criaturas com probabilidade de surgimento, compêndio de itens, inspeção de personagem e gerador de arte de bioma (prompt geral mais um prompt por bioma, salvo em disco). Serve de referência de UX para os editores restritos a admin (FR-013), que hoje existem só como API com auditoria.

### 3.8 IA generativa

O Genkit era usado para arte, narrativa, áudio e propriedades de itens. O PO **vetou IA na geração de itens** (`3e1b229`) e a **imersão sensorial** (`12feb43`). As 7 imagens de bioma geradas podem servir como placeholder de arte, se o PO quiser. Gerar conteúdo por IA em tempo de execução não se aproveita.

### 3.9 Sistema de eventos para MMO (`docs/event-system/`)

Três estratégias de difusão: **por proximidade** (Area of Interest, inscrição em hexes vizinhos), **global** (eventos mundiais) e **direcionada** (privados). Também prevê estado delta e previsão otimista no cliente, corrigida pelo servidor. O nosso gateway WebSocket hoje entrega só ao dono. A AoI é o próximo passo quando houver visibilidade de outros jogadores.

### 3.10 A visão por inteiro (leitura integral dos 23 documentos, 2026-12-07)

A leitura completa (blueprint, 4 planos, 18 specs) mostra uma visão coerente, mais madura do que o código que a acompanhava. Em síntese:

**Produto.** "Prismma Online: Legacy Forger": mundo persistente em mapa hexagonal, ações com fila e resolução no servidor (o blueprint já previa Cloud Tasks e Functions, o mesmo Fluxo de Ação do Manifesto Cap. II), painel de administração para editar mapa e dados, compêndio de itens.

**Contrato cliente-servidor** (`event-system/01`): o servidor é a única fonte da verdade; o cliente é um terminal de renderização que só envia **intenções**; toda intenção é validada contra regras e identidade; o cliente pode **prever** o resultado (`PredictedGameState`) para responder na hora, e sempre se reconcilia com a verdade do servidor. Fluxo: intenção → validação → processamento → persistência → difusão → reconciliação. É a mesma visão do Manifesto (IMM-002), que o `server/` atual implementa. A **previsão otimista no cliente** ainda não existe no `/play` e é um ganho de UX compatível com a arquitetura.

**Eventos** (`event-system/02`): nome `CATEGORIA_AÇÃO`; separação explícita entre **intenção** (`PLAYER_REQUESTS_MOVE`) e **consequência** (`CHARACTER_MOVEMENT_STARTED`/`_COMPLETED`); payload tipado; `origin` jogador ou sistema; e, nos eventos de inventário, **`source: LOOT | CRAFTING | TRADE`**. Esse último campo é valioso para o estudo econômico adiado (DEC-23) e para os logs obrigatórios do Cap. V: cada entrada e saída de bem fica rastreável à sua fonte.

**Determinismo** (`event-system/03`): o processador não usa relógio nem aleatoriedade; o "lançar de dados" acontece fora e o resultado viaja no evento, o que permite **replay**. O `server/` já injeta o RNG; registrar o resultado sorteado no evento é o passo que falta para o replay.

**Pulso do mundo** (`event-system/04`): um MMO precisa de um ciclo proativo para ações longas com o jogador desconectado, comportamento de NPCs, eventos mundiais, dia/noite e **reaparecimento de recursos**. A tentativa antiga só simulava esse ciclo a cada interação; o `server/` tem worker e reconciliador para ações. **Lacuna aberta:** nem o servidor nem o Manifesto definem a reposição de recursos (hoje o estoque só cai). Pergunta ao PO.

**Extensibilidade** (`event-system/05`): toda funcionalidade nova segue a mesma receita: intenção no cliente → validação no servidor → aplicação pura. No `server/` isso corresponde a `validate*` no domínio + caso de uso transacional.

**Multijogador** (`event-system/06`): difusão por proximidade (AoI), global (eventos mundiais, com moderação) e direcionada (privada); ordem FIFO; deltas em vez de estado completo. A decisão antiga por Firestore é superada pela DEC-05 (WebSocket próprio).

**Visão de Região** (`region-view/*`): ciclo **Seleção → Visualização → Decisão → Intenção → Consequência**; "a presença física é necessária para a interação" é a regra fundamental da UI; a ETA de viagem considera "o custo de movimento do terreno". Isso reabre a Q4 da spec 002 (tempo de movimento por bioma).

**Arte e tom.** Direção de arte dos biomas: paisagem de fantasia detalhada, no estilo de pintura a óleo clássica, épica. Tom de texto: fantasia sombria, "levemente áspero e realista" (prompt de narrativa). Fluxo de curadoria de arte: estilo global + descrição por bioma → prévia → aprovação humana → arquivo público com fallback. A IA em tempo de execução (narrativa e som) foi vetada depois pelo PO (`12feb43`), mas o **fluxo de curadoria** é uma ferramenta de admin reaproveitável para produzir a arte dos 23 biomas sem imagem (DEC-24, spec 002 Q6).

**Identidade visual.** O blueprint pedia roxo #673AB7, fundo #303030, dourado #FFC107 e as fontes PT Sans e Playfair. **O Manifesto Cap. III vence:** tema escuro #1a1a1a / #2a2a2a, texto #e0e0e0 / #a0a0a0, um único destaque (âmbar #ffae42 ou ciano). As fontes do blueprint podem ser candidatas, já que o Manifesto não as define.

**Itens** (versões 1 e 2 do plano): o plano evoluiu de 3 camadas para 4 (com únicos) e tabelas de loot; prevê **encantamento** (adicionar modificador com risco de destruir o item), **reforja** (sortear de novo dentro da faixa) e **gemas em encaixes**. Com a DEC-26 (faixa de rolagem), a reforja ganha significado direto.

**Mapa** (`map-rendering/*`): três espaços de coordenadas explícitos (tela, mundo, axial; referência Red Blob Games), câmera única, culling com margem de 2 hexes, LoD por zoom, `React.memo` por hexágono.

## 4. Matriz de aproveitamento

| # | Peça | Decisão | Destino no projeto atual | Hoje (2026-12-17) |
|---|---|---|---|---|
| 1 | Formato de itens em camadas + tabelas de loot | **Adotado (DEC-19)** | conteúdo + gerador de domínio no `server/` | 🟡 Só a qualidade em três níveis existe (spec 005); modelo, modificador e raridade da `DEC-19` não foram implementados. |
| 2 | 14 biomas | **Adotado (DEC-20)** | `biomes` do conteúdo; recursos por bioma a definir | 🔁 Superado: 30 biomas (`DEC-21`), depois os biomas reais (spec 043); hoje 31 de superfície. |
| 3 | Gerador de mundo semeado (relevo/umidade/temperatura, ilha, fluxos separados) | Proposto | ferramenta de conteúdo pura → loader PG | ✅ Gerador semeado no servidor, com placas e clima (specs 024 e 025) e atlas planetário (048). |
| 4 | Câmera, culling, zoom no cursor, LoD | Proposto | `src/lib/game-client/hex-layout.ts` + `/play` | ✅ Feito (specs 040 e 044). |
| 5 | Visão de Região (regra de ouro, ETA, cartões) | Proposto | evolução do menu contextual do `/play` | ✅ Feito como menu flutuante do hexágono (spec 028). |
| 6 | Formatos de criatura, POI e quest | Proposto (formato) | specs futuras de combate, exploração e quests | 🟡 Criatura feita; POI virou portal e masmorra; quest não existe. |
| 7 | Catálogo de ações (comércio, diálogo, craft, caça, explorar) | Referência | backlog de specs | ✅ Comércio, criação, caça e exploração feitos; diálogo não. |
| 8 | AoI e difusão por proximidade | Referência | gateway WS, quando houver multijogador visível | ✅ Viewport por raio no servidor e gateway WebSocket. |
| 9 | Editores de admin | Referência de UX | UI sobre a API de admin existente | ✅ `/editor` sobre a API de admin. |
| 10 | Arte de bioma (7 imagens) | Opcional | placeholder, se o PO autorizar | ✅ 7 imagens como placeholder (`DEC-24`). |
| — | JSON em disco, TICK no cliente, preço vindo do cliente, IA em runtime, skill ≤ 100 | **Rejeitado** | já superado pelo `server/` e pelo Manifesto | ✅ Rejeitado e superado. |

## 5. Lições de processo

| Evidência | Lição | Como o projeto atual já trata | Hoje (2026-12-17) |
|---|---|---|---|
| 105 de 278 prompts (38%) são "continue"/"dê continuidade"; 20 são colagens de erro do Next | implementar sem critério de pronto vira deriva | SDD com Definition of Ready/Done e `[x]` só com evidência | ✅ Segue valendo. |
| ~15 prompts para encaixar hexágonos; ~10 para a borda de seleção; ~7 para o 404 final, sem solução | sem teste automatizado, cada regressão volta pela mão do PO | TDD, `hex-layout.test.ts`, contraste medido, `next build` na CI | ✅ Segue valendo. |
| Passos do plano nunca marcados; três cópias divergentes do motor (`lib/`, `app/src/`, `src/lib/`) | planos não fechados e cópias paralelas apodrecem | fonte única, Gauntlet (S5, A1), catraca | ✅ Segue valendo. |
| Guia de itens descreve um fluxo que o código não faz | documento sem verificação mente | spec → teste → código, com evidência citada | ✅ Segue valendo; é a razão desta conferência das tabelas. |

## 6. Perguntas ao PO e respostas (2026-12-07)

| # | Pergunta | Resposta | Hoje (2026-12-17) |
|---|---|---|---|
| 1 | 14 ou 30 biomas? | **30** (DEC-21, substitui DEC-20); recalibrar o gerador para que todos surjam | ✅ Aplicado e depois trocado pelos biomas reais (spec 043). |
| 2 | Água e arquipélago | **Sistema de embarcações** complexo, escalável e aprimorável, com spec própria (DEC-22) | ❌ O sistema de embarcações não existe: a água exige embarcação e ninguém tem uma. |
| 3 | `modifierBudget` | em aberto: explicação e opções entregues ao PO | — Ainda em aberto (itens em camadas não implementados). |
| 4 | Escolha da raridade e requisito que substitui `minLevel` | em aberto: explicação e opções entregues ao PO | — Ainda em aberto. |
| 5 | Moeda no loot | **adiado** para um estudo robusto depois de biomas e criaturas definidos (DEC-23). Tensão registrada: o Cap. IV 3.1 diz que a moeda nasce da venda de troféus a NPCs e de contratos | ✅ Resolvido sem loot de moeda: a moeda nasce na venda aos Relicários (spec 020). |
| 6 | Arte de bioma gerada por IA | **sim**, como placeholder (DEC-24) | ✅ Aplicado (7 imagens). |

**Achado ao responder 3 e 4:** o Manifesto já tem uma escala de **qualidade** para itens criados (Cap. IV Art. 2, Adição 2.1: ferramentas Excelente e Obra-Prima dão +5 e +15 ao Delta de Skill). A raridade do loot e a qualidade do craft precisam ser o mesmo eixo ou eixos explicitamente distintos. O Cap. V prevê condições de quest como "Skill Mineração > 50.0, Nível > 20", ou seja, o Manifesto menciona um nível, mas não o define.

**Novas perguntas da leitura integral:** (7) Como e em que ritmo os recursos dos hexes se repõem? O Manifesto não define e hoje o estoque só cai. (8) O tempo de movimento varia por bioma ("custo de movimento do terreno", Visão de Região)? É a Q4 da spec 002.

## 7. Encerramento

- Por ordem do PO (DEC-25), a escavação do Firebase para aqui: os outros 8 workspaces não serão baixados.
- O workspace "Prismma Game" ficou **desarquivado** (o menu do Studio não oferece arquivar; o Studio arquiva por inatividade).
- Fora de escopo, por indicação do PO: as pastas locais `D:\PRISMMA`, `D:\PRISMMA_DEF` e `D:\PRISMMA_FIREBASE` são de outro projeto.
- **Causa do 404 (2026-12-08):** a pasta `app/` criada na raiz em 04/10/2025 (commits `7be78e7` a `2d90ba4`) tem prioridade sobre `src/app/` no Next e não tem `page.tsx`. Sem ela, o jogo abre. Visita ao vivo e lições de interface no [estudo 19](19-interface-arqueologia-ao-vivo.md).
- **Jogabilidade, funções e conteúdo jogados ao vivo (2026-12-08):** [estudo 20](20-jogabilidade-arqueologia.md).
