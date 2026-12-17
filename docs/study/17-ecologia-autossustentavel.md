# Estudo 17 — Ecologia autossustentável: reposição de recursos, fauna e sucessão

> **Origem:** DEC-28 (PO, 2026-12-07): "estude um sistema ecológico autossustentável", em resposta à pergunta 7 da arqueologia (o estoque dos hexes hoje só cai).
> **Estatuto:** estudo (DEC-04: plano robusto antes do código). Nada aqui é regra até o PO aprovar e uma spec o transformar em requisito. Os modelos são da ecologia clássica; **todos os números são ilustrativos** e viram parâmetros de conteúdo.
> **Lei aplicável:** Manifesto Cap. I (consequência, "sistemas, não roteiros", interdependência), Cap. II (ações por timer, servidor autoritativo), Cap. IV 3.1 (moeda nasce de troféus de monstros) e 4.1 (posse de hexes; valor do hex = soma do valor dos recursos), Cap. V (ferramentas de administração).

---

## 1. O problema

Hoje cada hex nasce com um estoque fixo do bioma (ex.: Montanha `{stone: 300, wood: 20}`) e cada coleta o reduz para sempre. Num MMO persistente isso esgota o mundo perto das cidades em dias. Os planos antigos do repositório (`docs/plano-biomas-tiers.md`) propunham o oposto, **respawn por timer fixo** (comum 90–120 s), que apaga toda consequência: derrubar uma floresta inteira não muda nada.

O Manifesto pede o meio-termo que só um sistema ecológico dá:

- **Consequência e legado** (Cap. I Art. 1–3): "uma floresta pode ser desmatada para dar lugar a uma fazenda". O jogador deve conseguir mudar o mundo de forma duradoura.
- **Sistemas, não roteiros** (Cap. I Art. 2): a escassez gera demanda, e a demanda gera preço e trabalho.
- **Interdependência** (Cap. I Art. 2): jogadores, fauna e flora competem pelos mesmos recursos.

"Autossustentável" aqui significa três propriedades verificáveis:

1. **Renovação:** sem pressão, todo recurso renovável volta ao equilíbrio sozinho.
2. **Consequência:** pressão acima da capacidade de renovação degrada o hex, de forma visível e reversível só com tempo ou cuidado.
3. **Persistência global:** nenhuma espécie ou recurso renovável some do mundo inteiro por acidente. O colapso local é permitido; a extinção global, só se o PO quiser (Q4).

## 2. Lições de quem tentou

- **Ultima Online (1997).** A equipe projetou uma ecologia virtual com predadores e presas que se alimentavam e se reproduziam. Ela foi desligada antes do lançamento: os jogadores matavam tudo muito mais rápido do que qualquer população se recuperava, e a simulação custava caro ao servidor. **Lição:** o jogador é o predador dominante; o modelo precisa contar com ele desde o início e ter refúgios.
- **Eco (Strange Loop Games).** Simula populações de plantas e animais, e jogadores causam extinções reais por excesso de coleta e poluição. **Lição:** a consequência é o atrativo, mas ela exige ferramentas sociais (leis, posse) para os jogadores governarem o recurso comum. O Prismma já as tem no Manifesto (posse de hexes, prefeitos, impostos).
- **Planos antigos deste repositório.** O respawn por timer é barato e previsível, mas sem consequência. **Lição:** manter a previsibilidade (o jogador consegue planejar) sem perder a consequência.

## 3. Proposta em quatro camadas

### 3.1 Flora e recursos renováveis: crescimento logístico avaliado sob demanda

Cada recurso renovável de um hex (madeira, fruta, ervas) segue o **crescimento logístico**:

```
dS/dt = r · S · (1 − S/K)
```

- `S`: estoque atual; `K`: capacidade de suporte (o estoque inicial do bioma, hoje no conteúdo); `r`: taxa intrínseca de renovação do recurso naquele bioma.
- A equação tem **solução fechada**:

```
S(t) = K / (1 + ((K − S₀) / S₀) · e^(−r·t))
```

Isso dispensa um relógio global que percorra os 5.419 hexes. O servidor guarda `S₀` e o instante da última atualização e **calcula o estoque na hora em que alguém o lê ou coleta** (o "acertar contas com o tempo" da arqueologia, `event-system/04`, aplicado a cada hex). O custo é zero para hexes que ninguém visita, e o resultado é **determinístico**, sem RNG.

Propriedades que viram jogo:

- **Rendimento máximo sustentável:** a renovação é máxima com o estoque na metade (`S = K/2`) e vale `r·K/4` por unidade de tempo. Exemplo ilustrativo: `K = 200` madeiras, `r = 0,1/h` → uma floresta sustenta 5 madeiras/h para sempre. Coletar mais que isso derruba o estoque, e a renovação cai junto.
- **Tempo de recuperação legível:** de 20 para 100 madeiras, com os mesmos números, leva `ln(9)/0,1 ≈ 22 h`. A interface pode mostrar "recupera em ~22 h".
- **Tragédia dos comuns, com saída social:** num hex sem dono todos coletam até o colapso. Num hex com dono (Cap. IV 4.1), ele tem incentivo para manejar perto de `K/2`. A posse ganha função econômica real, e o valor do hex (soma do valor dos recursos) cai quando ele é explorado demais, o que liga a ecologia ao imposto.

**Estoque zero não se recupera sozinho** (`S₀ = 0` ⇒ `S(t) = 0`), o que equivale a uma extinção local. Duas saídas, a decidir (Q3):

- **(a) banco de sementes:** a coleta nunca leva o estoque abaixo de um piso `S_min` (ex.: 2% de `K`). É simples e evita a extinção local.
- **(b) recolonização pelos vizinhos:** um hex zerado recebe dispersão dos vizinhos com estoque, a uma taxa `d`. Uma clareira no meio da mata volta; um deserto criado por desmatamento total de uma região, não. É mais rica em consequência.

### 3.2 Recursos não renováveis: geologia

Pedra e minério não crescem. Duas opções (Q2):

- **(a) finitos:** o veio acaba. Isso empurra a exploração para longe (casa com o mundo de 30 biomas e com as embarcações) e cria legado ("a mina que secou").
- **(b) renovação geológica muito lenta:** o mesmo modelo logístico, com `r` de semanas. O mundo não esgota de vez, mas o local fica marcado por muito tempo.

Recomendo **(a) com descoberta**: veios esgotam, e novos veios surgem por prospecção (uma ação com timer, ligada a uma skill de mineração) em hexes de pedra. A escassez fica real sem que o mundo morra.

### 3.3 Sucessão: o hex muda de bioma

É a parte que entrega o "floresta desmatada vira fazenda" do Manifesto. Cada bioma pode declarar no conteúdo **transições por limiar**, com histerese:

| De | Condição (exemplo) | Para | Volta quando | Hoje (2026-12-17) |
|----|--------------------|------|--------------|---|
| FOREST | madeira < 10% de K por 3 dias | PLAINS (clareira) | sem coleta, madeira simulada > 60% de K | ❌ Sucessão por uso não implementada; a árvore cortada vira toco e volta em 24 h. |
| JUNGLE | madeira < 10% por 3 dias | SAVANNA | idem | ❌ Idem. |
| PLAINS | cultivado (sistema de agricultura) | fazenda (estado do hex, não bioma) | abandono por N dias | ✅ Lavoura por hexágono, que volta à natureza em 7 dias sem colheita (spec 068). |
| STEPPE | fruta < 5% por 7 dias | WASTELAND | recolonização vegetal | ❌ Não implementada; e o `WASTELAND` saiu do jogo (spec 043): o destino teria de ser outro bioma real (ex.: `SHRUBLAND`). |

Regras propostas:

- A transição é **lenta e anunciada**: o hex entra em estado "degradado" visível antes de mudar, o que dá tempo de reação.
- A **histerese** (limiar de ida diferente do de volta) impede que o hex fique alternando de bioma.
- A sucessão de volta segue a ecologia real (campo → arbustos → floresta) e leva muito mais tempo que a degradação. Destruir é rápido; restaurar, lento.
- Mar e Arquipélago nunca mudam por sucessão.
- Cada mudança de bioma gera um evento auditável (Cap. V) e invalida o `world_meta`? **Não:** o `world_meta` descreve o mundo gerado, e a sucessão é estado de jogo. Será preciso separar "bioma gerado" de "bioma atual" no hex.

### 3.4 Fauna: populações por região, com predadores e presas

A fauna não cabe em solução fechada, mas pode ser **agregada por região** (um grupo de hexes) e simulada em passos discretos pelo worker que já existe:

- **Modelo:** presa com crescimento logístico, predador com resposta funcional saturante (Rosenzweig–MacArthur). Ao contrário do Lotka–Volterra puro, que oscila sem amortecer e pode extinguir tudo, esse modelo tem regimes estáveis conhecidos e calibráveis.
- **O jogador é um predador** com taxa de caça própria. O troféu que vira moeda (Cap. IV 3.1) passa a ter **teto natural**: a população repõe a uma taxa finita. A ecologia limita a emissão de moeda, o que freia a inflação e os bots, e isso conversa com o estudo de moeda adiado (DEC-23).
- **Cadeia alimentar no conteúdo:** cada espécie declara o que come (recursos de flora ou outras espécies) e onde vive (biomas). Herbívoros consomem a mesma fruta que o jogador coleta; isso cria interdependência e pressões cruzadas. A validação de conteúdo recusa teias impossíveis (predador sem presa, espécie sem habitat).
- **Metapopulação e refúgios:** regiões trocam indivíduos com as vizinhas (dispersão). Regiões longe dos jogadores funcionam como **fontes** e as caçadas como **sumidouros**, como na ecologia real. Os 30 biomas, as ilhas e a água distante (que exige embarcação) viram refúgios naturais. Isso responde à lição do Ultima Online.
- **Aleatoriedade só onde a ecologia tem:** populações pequenas sofrem estocasticidade demográfica (sorteio por indivíduo com o RNG semeado do servidor). Populações grandes seguem o modelo determinístico.

### 3.5 Clima e estações (extensão)

O `r` de cada recurso e a reprodução das espécies podem variar com a estação: menos crescimento no inverno, migração de fauna. Fica fora da primeira versão, mas o desenho de parâmetros por bioma já comporta isso.

## 4. Arquitetura (encaixe no servidor atual)

| Peça | Onde | Observação | Hoje (2026-12-17) |
|------|------|-----------|---|
| `regrow(stock, K, r, dtMs)` e `harvest` com piso | `server/src/domain/ecology.ts` | puro, sem relógio e sem RNG; testável por propriedades (monotonia, limite K, MSY) | 🔁 Feito de outro jeito: renascimento por objeto (`domain/object-life.ts`, spec 010) e passo logístico por objeto com T90 (spec 016, FR-002). |
| Estoque com carimbo de tempo | `hex_tiles.resources_updated_at` (migração) | `lockTile` aplica `regrow` antes da coleta; mesma transação, sem corrida | 🔁 `hex_tiles.regrows_at` (migração 018) com índice parcial; o processo periódico renova pelo índice. |
| Parâmetros `r`, `K`, piso, transições | `alpha.json` (bioma × recurso) | validados como as regras de bioma (spec 002) | ✅ Em `alpha.json`, por objeto (`stock`, `regrowth`, `renewal.t90Ms`). |
| Sucessão | job periódico do worker + evento auditado | só para hexes com estoque abaixo de limiar (índice parcial), não varre o mundo | ❌ Não implementada (só a terraformação intencional, spec 017). |
| Fauna | tabela `populations (region, species, count, updated_at)` + passo periódico | custo proporcional ao número de regiões × espécies, não de hexes | 🔁 Sem tabela `populations`: a fauna vive em memória por região ativa (spec 042, `DEC-105`). |
| Simulador offline | `server/scripts/ecology-report.mjs` | roda um ano de jogo com pressão de coleta sintética e mede colapsos, extinções e MSY, como o `world-report` fez para os biomas | ✅ `server/scripts/simulate-flora.mjs` e `ecology-balance.mjs`. |
| Observabilidade | painel de admin (Cap. V) | estoque médio por bioma, hexes degradados, populações por região | ❌ Não há painel de ecologia no `/editor`. |

O que **não** muda: o Fluxo de Ação e as fórmulas de coleta da spec 001. A ecologia só altera o estoque que a coleta encontra.

## 5. Riscos

| Risco | Mitigação | Hoje (2026-12-17) |
|-------|-----------|---|
| Jogadores zeram tudo perto das cidades (lição UO) | piso ou recolonização; refúgios; posse de hexes com incentivo de manejo | 🔁 Resolvido pelo renascimento com prazo fixo: o objeto sempre volta; não há extinção local. |
| Oscilações ou extinção em cascata na fauna | Rosenzweig–MacArthur com parâmetros validados no simulador; dispersão entre regiões; alarme no painel | 🔁 A fauna em memória renasce por região; sem predação entre espécies. |
| Custo de CPU | flora por avaliação sob demanda (custo zero sem visita); fauna por região, em passos largos | ✅ Renovação pelo índice parcial; fauna só nas regiões com jogadores (`DEC-80`). |
| Parâmetros difíceis de calibrar | simulador offline e telemetria antes de valer em produção; tudo em conteúdo, sem código | 🟡 Parâmetros em conteúdo; telemetria ainda não existe (Estudo 18 §5). |
| Mudança de bioma confunde o jogador | estado "degradado" visível antes; evento no log; previsão de recuperação na interface | — Não se aplica (sem sucessão por uso). |
| Bot de coleta | a renovação finita limita o ganho por hex; o bot precisa se espalhar, o que é detectável | ✅ Estoque finito por objeto e prazo de renascimento. |

## 6. Recomendação e fatiamento

1. **Spec de flora** (primeiro, independe de criaturas): logístico sob demanda + piso + parâmetros por bioma + simulador offline. Valor imediato: o mundo deixa de esgotar.
2. **Spec de sucessão:** bioma atual × gerado, transições com histerese, eventos auditados.
3. **Spec de fauna:** depois que as criaturas forem definidas (mesma condição da DEC-23); entra junto com o estudo de moeda.

## 7. Perguntas ao PO

1. **Q1 — Escala de tempo:** quanto tempo real uma floresta intocada leva para se recuperar do zero ao cheio? (Ilustração: horas, dias ou semanas.) Isso fixa a ordem de grandeza dos `r`.
2. **Q2 — Minério e pedra:** finitos com prospecção de novos veios (recomendado), ou renovação geológica lenta?
3. **Q3 — Estoque zerado:** piso de banco de sementes (simples) ou recolonização pelos vizinhos (mais consequência)? Recomendo recolonização com um piso mínimo de segurança.
4. **Q4 — Extinção global:** um jogador ou clã pode extinguir uma espécie no mundo inteiro (legado máximo), ou refúgios garantem a sobrevivência global?
5. **Q5 — Sucessão:** aprova que o hex mude de bioma pela ação dos jogadores (ex.: floresta → planície), com histerese e aviso?

## 8. Respostas do PO (2026-12-07)

| Pergunta | Resposta | Decisão | Efeito no desenho | Hoje (2026-12-17) |
|----------|----------|---------|-------------------|---|
| Q1 — escala de tempo | estudar a fundo, inclusive se o tempo deve ser fixo ou dinâmico (jogadores online etc.) | — | estudo 18 (`docs/study/18-tempo-de-recuperacao.md`) | ✅ Estudo 18 feito. |
| Q2 — minério e pedra | prospecção cada vez mais rara até acabar; renovação extremamente lenta | DEC-31 | §3.2 opção (a) com renovação lenta: cada descoberta reduz a chance da próxima na região | ✅ Prospecção decrescente e veio de 180 dias (spec 015, `DEC-74`). |
| Q3 — estoque zerado | recolonização pelos vizinhos | DEC-32 | §3.1 opção (b); sem vizinho com estoque, o hex não volta | 🔁 Sem recolonização pelos vizinhos: o renascimento por objeto devolve o recurso sempre (o caso "sem vizinho, não volta" não existe). |
| Q4 — extinção global | permitida; contrapeso por criação (breed), preservação, zoológicos e agropecuária, como fazendas de espécies protegidas por um clã | DEC-33 | §3.4 ganha uma camada de **cativeiro**: populações mantidas por jogadores, fora da dinâmica selvagem, que podem reintroduzir espécies extintas na natureza | ❌ Não há extinção (a fauna renasce); cativeiro e criação não existem. |
| Q5 — sucessão | sim; terraformar de propósito deve ser incrivelmente demorado e custoso | DEC-34 | §3.3 vale para a degradação por uso; a terraformação intencional vira projeto de construção de longo prazo (estudo 12), com custo alto em recursos e tempo | 🟡 Terraformação intencional feita (spec 017, 1.000 passos); degradação por uso não. |

**Consequência da DEC-33 para a ordem das specs:** a extinção só pode entrar no jogo junto com o contrapeso. A spec de fauna selvagem e a de criação e preservação devem ser liberadas juntas, senão a primeira extinção seria irreversível sem que exista o remédio.
