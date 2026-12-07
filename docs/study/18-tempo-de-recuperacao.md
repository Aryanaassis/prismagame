# Estudo 18 — Tempo de recuperação dos recursos: quanto, e se fixo ou dinâmico

> **Origem:** resposta do PO à Q1 do estudo 17 (2026-12-07): "faça o estudo completo de quanto tempo seria bom para o equilíbrio do game, se seria um tempo fixo ou dinâmico dependendo da quantidade de players online etc."
> **Estatuto:** estudo (DEC-04). Recomenda; não decide. Os números de conteúdo citados são os provisórios das specs 001–003.
> **Método:** conta analítica + simulador determinístico [`server/scripts/ecology-balance.mjs`](../../server/scripts/ecology-balance.mjs), reproduzível (`npm run build`, depois o comando de cada tabela). Decisões relacionadas: DEC-28, DEC-31 a DEC-34.

---

## 1. Resposta curta

1. **O tempo de recuperação não se escolhe sozinho.** Ele é um de três botões presos por uma equação; com o conteúdo atual, nenhum tempo entre 6 h e 7 dias evita o colapso.
2. **Sem coleta dependente da densidade, todo recurso renovável colapsa**, seja qual for o tempo. Essa regra é pré-requisito, não ajuste.
3. **Recomendo tempo fixo por recurso**, com ritmo legível pelo jogador: frutas ≈ 8 h, madeira ≈ 24 h (até 72 h para madeiras nobres), ervas raras ≈ 7 dias; minério em escala geológica (DEC-31).
4. **Contra tempo dinâmico por jogadores online.** No regime saudável ele quase não muda nada; com poucos jogadores, ele piora o jogo; com muitos, ele só imita o que um estoque maior faria, e convida a abuso.
5. **A população se acomoda pela capacidade do mundo**, não pelo relógio: estoque por hex calibrado para a população de projeto do servidor, mais cidades, e mundo que cresce (embarcações, novas terras) quando a população cresce.

## 2. A equação que governa tudo

Com crescimento logístico (estudo 17 §3.1), a renovação máxima de um hex é `r·K/4`, e `T90` (tempo de 10% a 90% de K) vale `ln(81)/r`. Somando o mundo:

```
coletores sustentados = ln(81) · ΣK / (4 · T90 · h)
```

- `ΣK`: estoque total do recurso no mundo (hexes × K por hex).
- `T90`: o tempo de recuperação, que o jogador sente.
- `h`: quanto um coletor tira por hora (fórmulas da spec 001: duração e rendimento pela skill, carga máxima, caminhada).

**Com o conteúdo atual** (madeira: ΣK = 132.160 em 3.360 hexes de terra; coletor de skill 50 tira até 1.573/h):

| T90 da madeira | renovação máxima do mundo | coletores de madeira sustentados |
|----------------|---------------------------|----------------------------------|
| 6 h | 24.199/h | 15,4 |
| 24 h | 6.050/h | 3,8 |
| 72 h | 2.017/h | 1,3 |
| 7 dias | 864/h | 0,5 |

Um servidor com 200 jogadores no pico tem, em média, ~32 coletores de madeira (65% online em média, 60% deles coletando, 40% deles em madeira). **Para sustentar isso com o conteúdo atual, a madeira teria de se recuperar em menos de 1 h**, o que apaga a consequência que o Manifesto pede. Os estoques provisórios da spec 002 (Q3) foram pensados para um mundo que só esgota, não para um que se renova.

## 3. O simulador

Modelo, com as simplificações declaradas:

- Mundo padrão (semente 1338, raio 42), só terra; estoque logístico por hex avaliado sob demanda, como proposto no estudo 17.
- Recolonização pelos vizinhos (DEC-32): um hex vazio volta a crescer a partir de 1 unidade.
- Jogadores com skill 50, partindo de 1 ou 5 cidades; escolhem o hex utilizável mais próximo da sua cidade, coletam até encher o inventário (28 madeiras, 140 frutas, 18 pedras) e voltam para descarregar. Movimento a 4,04 s/hex (custo médio da spec 003).
- População com ciclo diário: pico às 20 h, vale às 8 h (35% do pico); 60% dos online coletam; mistura 40% madeira, 35% fruta, 25% pedra.
- Frutas recuperam 3× mais rápido que madeira; pedra em 90 dias (não renovável na prática).
- Métricas da segunda semana (regime), em 14 dias simulados, passo de 1 minuto.

**Correção durante o estudo:** a primeira versão recolonizava a partir de 2% de K a cada leitura de um hex vazio e, com isso, criava estoque do nada a cada esvaziamento (balanço de massa: 13,7 milhões extraídos com o estoque quase intacto). Todos os números abaixo são da versão corrigida, cujo balanço fecha (ex.: estoque × 20, coleta gulosa: 2,64 milhões de estoque, 2,71 milhões extraídos, estoque final perto de zero).

Legenda das colunas: **madeira/h** = rendimento por hora de coletor; **dist.** = distância média (em hexes) entre a cidade e onde a madeira foi coletada; **pico÷vale** = rendimento no pico dividido pelo do vale (abaixo de ~0,6 indica superlotação); **estoque** = estoque médio da madeira no fim.

### 3.1 Coleta gulosa: colapso com qualquer tempo

Jogadores esvaziam cada hex até não render mais uma ação (comportamento natural se a ação rende o mesmo até o fim).

Conteúdo atual, 5 cidades (`--hubs 5`):

| T90 madeira | pico 50 | pico 200 | pico 1.000 |
|-------------|---------|----------|------------|
| 6 h | 196/h, dist. 20,8 | 60/h | 12/h |
| 24 h | 47/h | 15/h | 3/h |
| 72 h | 13/h | 5/h | 1/h |

Estoque × 20, 5 cidades (`--hubs 5 --kscale 20`):

| T90 madeira | pico 50 | pico 200 | pico 1.000 |
|-------------|---------|----------|------------|
| 6 h | 656/h, estoque 35% | 103/h, estoque 0% | 13/h |
| 24 h | 554/h, estoque 13% | 15/h | 3/h |
| 72 h | 529/h, estoque 8% | 5/h | 1/h |

Mesmo com 20× mais estoque, 200 jogadores zeram a madeira do mundo em duas semanas. É a lição do Ultima Online (estudo 17 §2) reproduzida em números: **um hex esvaziado deixa de crescer**, porque a renovação logística depende do estoque que sobrou.

### 3.2 Coleta dependente da densidade: o sistema se sustenta

O jogador deixa um hex quando ele cai abaixo de 50% de K. É o que um jogador racional faz se **o rendimento da ação cai com a densidade do recurso** (numa floresta rala, achar a árvore leva mais tempo). Coincide com o ponto de renovação máxima (K/2).

Estoque × 20, 5 cidades, abandono em 50% (`--hubs 5 --kscale 20 --leave 0.5`):

| T90 madeira | pico 50 | pico 200 | pico 1.000 |
|-------------|---------|----------|------------|
| 6 h | 1.251/h · dist. 2,7 · estoque 96% | 1.106/h · dist. 4,0 · 92% | 891/h · dist. 6,8 · 77% |
| 24 h | 1.063/h · dist. 4,1 · 92% | 905/h · dist. 6,2 · 82% | 671/h · dist. 11,0 · 52% |
| 72 h | 912/h · dist. 5,7 · 86% | 745/h · dist. 8,6 · 68% | 257/h · dist. 15,2 · 50% · pico÷vale 0,38 |
| 7 dias | 771/h · dist. 7,6 · 74% | 552/h · dist. 12,9 · 50% | 110/h · dist. 17,7 · 50% · pico÷vale 0,38 |

Em 14 dias, com 200 jogadores e 72 h, o mundo extraiu 8 milhões de madeiras, três vezes o estoque total. A renovação trabalha. E agora **o tempo de recuperação importa**: ele vira a distância que o jogador anda para achar madeira (4 hexes com 6 h, 13 com 7 dias). Esse é o sinal de escassez que alimenta preço e comércio (Manifesto Cap. I Art. 2). Com 1.000 jogadores e 72 h ou mais, o mundo satura: todos os hexes param em 50% e o rendimento no pico cai a 38% do rendimento no vale.

### 3.3 Cidades: geografia pesa tanto quanto o tempo

Mesma configuração com 1 cidade (`--hubs 1 --kscale 20 --leave 0.5`), comparada a 5 cidades:

| T90 72 h | 1 cidade | 5 cidades |
|----------|----------|-----------|
| pico 50 | 532/h · dist. 14,7 | 912/h · dist. 5,7 |
| pico 200 | 450/h · dist. 19,5 | 745/h · dist. 8,6 |
| pico 1.000 | 257/h · dist. 26,1 | 257/h · dist. 15,2 |

Espalhar a população por mais cidades rende 65–70% a mais sem mexer em nenhum tempo, até o ponto em que o mundo inteiro satura (1.000 jogadores).

### 3.4 Fixo × dinâmico

Três políticas a T90 = 72 h, com coleta dependente da densidade e 5 cidades:

| Política | pico 50 | pico 200 | pico 1.000 |
|----------|---------|----------|------------|
| **fixa** | 912/h | 745/h · pico÷vale 0,88 | 257/h · pico÷vale 0,38 |
| **por online** (renovação × online ÷ referência, limitada a 0,5–2) | 800/h (pior) | 749/h · pico÷vale 1,03 | 507/h · pico÷vale 0,51 |
| **por saúde** (ajuste diário pelo esgotamento perto das cidades) | 801/h | 606/h | 128/h |

Leitura:

- **Por online, com poucos jogadores, piora o jogo** (912 → 800/h): o servidor pequeno recebe renovação pela metade justamente quando precisa de vida.
- **Com 200 jogadores, não muda nada** de relevante: o multiplicador oscila entre 0,54 e 1,54 ao longo do dia e a média fica perto de 1. Ele só suaviza o pico (pico÷vale de 0,88 para 1,03).
- **Com 1.000 jogadores, ajuda** (257 → 507/h), mas só porque o multiplicador fica preso em 2,0. É o mesmo efeito de projetar o mundo com o dobro de capacidade, sem a parte ruim.
- **A parte ruim:** é uma regra invisível e não local (um hex no fim do mundo cresce mais rápido porque há mais gente online em outro lugar); quebra a promessa "recupera em ~22 h" da interface; e premia quem deixa contas extras logadas para acelerar a renovação.
- **Por saúde, do jeito que simulei, falhou:** com a coleta dependente da densidade nenhum hex cai abaixo de 30% de K, o sinal ficou em zero e o controle cortou a renovação à toa. Um controle automático só é tão bom quanto o sinal que lê. Bem especificado (estoque médio perto das cidades contra uma meta), ele serve como válvula de segurança lenta, não como regra principal.

## 4. Recomendação

### 4.1 Tempo de recuperação: fixo, por recurso, no conteúdo

O tempo deve ser previsível, para o jogador planejar ("recupera em ~22 h") e para a escassez ser legível. A escolha segue o ritmo de jogo:

| Recurso | T90 proposto | Por quê |
|---------|--------------|---------|
| Frutas e coleta básica | ≈ 8 h | o que se colheu numa sessão volta na mesma data de jogo; recurso de quem está começando |
| Madeira comum | ≈ 24 h | o ciclo diário: a floresta que você explorou hoje volta amanhã |
| Madeiras nobres, fibras | 48–72 h | escassez visível e motivo para ir longe ou comprar |
| Ervas raras | ≈ 7 dias | raridade real; valor de mercado alto |
| Pedra e minério | renovação geológica (meses) + prospecção decrescente | DEC-31; nas simulações, a pedra some em dias com 200 jogadores |

São valores iniciais para o PO aprovar e para a telemetria corrigir (§4.5).

### 4.2 Coleta dependente da densidade: obrigatória

O rendimento (ou a duração) da coleta passa a depender de `S/K`. Sem isso, os números do §3.1 mostram que nenhum tempo salva o recurso. Isso **altera a fórmula de coleta da spec 001**, então precisa de aprovação do PO: a forma exata (ex.: duração dividida por `S/K`, com piso) fica para a spec de flora, com simulação antes.

### 4.3 Capacidade do mundo calibrada pela população de projeto

O botão certo para o tamanho da população é **quanto o mundo produz** (ΣK e número de hexes), e não o relógio. Regra de calibração proposta:

```
ΣK ≈ demanda média de coleta × T90 × 4 / (ln 81 × pressão-alvo)
```

com **pressão-alvo** de 0,5–0,7 (no pico, a demanda usa 50–70% da renovação máxima: há escassez perto das cidades e fartura longe). Para 200 jogadores no pico e madeira a 24 h, isso dá cerca de **10 a 20 vezes os estoques atuais**. O valor exato sai do simulador quando os parâmetros forem aprovados.

### 4.4 Quando a população cresce: o mundo cresce, não o relógio

- **Mais cidades**, espalhadas (§3.3): o efeito mais barato.
- **Fronteira:** o arquipélago e as terras além do mar, alcançáveis por embarcações (DEC-22), funcionam como reserva de capacidade que se abre com o tempo. Liga a ecologia à próxima spec.
- **Novos mundos** (shards) quando um servidor passa da população de projeto, decisão de operação (Cap. VI).
- **Gargalo de saturação:** pico÷vale abaixo de ~0,6 por vários dias é o sinal de que o servidor passou da capacidade.

### 4.5 Ajuste dinâmico permitido: lento, limitado e anunciado

Fica um único modificador global, como válvula de segurança e nunca como regra principal:

- calculado **uma vez por dia**, pelo estoque médio perto das cidades contra a meta, **nunca** pelo número de jogadores online;
- limitado a ±25% e variando no máximo 5% por dia;
- **anunciado no jogo** como estação ou fenômeno natural ("um verão fértil"), para não ser regra invisível;
- ajustável pelos administradores (Manifesto Cap. V), com registro auditado.

## 5. Telemetria para calibrar com jogadores reais

| Métrica | Alarme |
|---------|--------|
| Distância média até o recurso, por cidade | sobe sem parar por uma semana |
| Rendimento pico ÷ vale | abaixo de 0,6 por 3 dias |
| Estoque médio no raio 15 das cidades | abaixo de 50% de K |
| Hexes sem estoque e sem vizinho para recolonizar | qualquer aumento contínuo (risco de extinção local permanente) |
| Veios ativos de minério por região | queda mais rápida que a prospecção repõe |

## 6. Limites deste estudo

- Os jogadores simulados são idênticos (skill 50) e só coletam; não há mercado, armazém nem transporte em grupo.
- Distância medida a partir da cidade, sem custo de terreno por rota.
- 14 dias simulados: tendências de meses (minério, sucessão) ficam fora.
- A coleta dependente da densidade foi modelada como decisão do jogador (abandonar abaixo de 50% de K), e não como fórmula de rendimento; a spec de flora precisa simular a fórmula escolhida.

## 7. Perguntas ao PO

1. **Q1 — Tempos:** aprova os T90 do §4.1 como ponto de partida (frutas ≈ 8 h, madeira ≈ 24 h, nobres 48–72 h, ervas raras ≈ 7 dias)?
2. **Q2 — Densidade:** aprova que o rendimento da coleta caia com o esgotamento do hex? Isso altera a fórmula de coleta da spec 001.
3. **Q3 — População de projeto:** para quantos jogadores simultâneos (pico) cada servidor deve ser calibrado? Esse número fixa os estoques por bioma (§4.3).
4. **Q4 — Cidades iniciais:** quantas, e onde? O estudo mostra que 5 cidades rendem 65–70% a mais que 1.
5. **Q5 — Modificador global:** aprova a válvula lenta, limitada e anunciada do §4.5, em vez de renovação por jogadores online?
