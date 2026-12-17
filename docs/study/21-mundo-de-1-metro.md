# Estudo 21 — Mundo de 1 metro, com chão, objeto e caverna

> **Data:** 2026-12-09 · **Decisões de origem:** DEC-61 (escala), DEC-62 (duas camadas) · **Status:** proposta ao PO
> **Fontes:** Manifesto Cap. II Art. 3 (coordenadas axiais, viewport, camadas de zoom); DEC-57 (o hexágono é a menor unidade); specs 002, 003, 005, 006; [estudo 17](17-ecologia-autossustentavel.md) (ecologia).

## 1. O que o PO decidiu

- Cada HexTile mede **1 m**: a distância entre os centros de dois vizinhos. É a quadrícula de 1 m de uma escavação arqueológica.
- O mundo da Alfa mede **1 × 1 km**. É um mundo só, contínuo e sem emenda. O zoom muda só o **nível de detalhe**, como o Cap. II Art. 3 já prevê (Cidade, Região e Continente, agregados no servidor). Não há mapa dentro do hexágono (DEC-57).
- Andar segue o **passo humano**, ~1,4 m/s, com o custo do bioma.
- **Duas camadas** (DEC-62), mecânica de gênero inspirada no Necesse, sem nada do conteúdo dele:
  - em cada hexágono, um **chão** e, por cima, **no máximo um objeto**;
  - no mundo, **dois níveis** do mesmo tamanho, **superfície** e **caverna**, cada um com chão e objeto, ligados por passagens.
- O mundo é **persistente e plenamente alterável** pelos jogadores.

## 2. As contas

| Grandeza | Valor | Hoje (2026-12-17) |
|---|---|---|
| Área de um hexágono de 1 m entre centros | √3/2 ≈ **0,866 m²** | ✅ Conferido (√3/2). |
| Hexágonos em 1 km² | ≈ **1,15 milhão** por nível; **~2,3 milhões** nos dois | ✅ Conferido. |
| Mundo hexagonal com a mesma área | raio **≈ 620** hexágonos (3R(R+1)+1 ≈ 1,15 milhão) | 🔁 Superado: o mundo virou **planetário** (spec 048, `DEC-113`): raio efetivo **248.000** hexágonos (620 × escala 400), ~496 km de diâmetro, gravando só o que muda. |
| Mundo de hoje | raio 42, ~5.400 hexágonos: dariam só ~70 × 70 m | 🔁 Histórico (o raio 42 da spec 002). |
| Viewport do Cap. II Art. 3 (raio 20) | **20 m** ao redor; 1.261 hexágonos | ✅ Igual (`VIEWPORT_DEFAULT_RADIUS` = 20). |
| Atravessar um hexágono a pé (custo 1) | 1 m ÷ 1,4 m/s ≈ **0,71 s** (hoje: 3 s por hexágono) | ✅ `moveTimeMs` = 714 ms no conteúdo; subir ou descer, 2.142 ms. |
| Cruzar o mundo a pé | ~1 km ≈ **12 min** | 🔁 Vale para 1 km; o mundo planetário leva ~98 h de ponta a ponta a pé. |

## 3. Arquitetura proposta

### 3.1 O hexágono: nível, chão e objeto

| Campo | O que guarda | Exemplos | Hoje (2026-12-17) |
|---|---|---|---|
| `level` | 0 = superfície, −1 = caverna | — | ✅ `hex_tiles.level` (0, −1 e masmorras em −100 e abaixo). |
| `floor` | o chão: o bioma natural ou um piso construído | Floresta, Deserto, Rocha de caverna, Piso de madeira, Água | ✅ `terrain_type` (o bioma) mais a camada de piso parcial (`floor_type`, `floor_mask`; spec 045). |
| `object` | no máximo um objeto, ou nada | Árvore, Arbusto, Pedra, Veio de minério, Parede, Bancada, Passagem | ✅ `object_id`; paredes e portões ficaram em camadas por face (`wall_*`, `gate_*`; specs 045 e 052). |
| `object_state` | o estado do objeto | estoque de madeira da árvore, durabilidade da parede, dono | ✅ `resources` e `regrows_at`; o dono em `owner_*`; o dano de cerco em `wall_damage`/`gate_damage` (spec 057). |

- Hoje `hex_tiles` tem `terrain_type`, `resources` e `improvement_id`. O bioma vira o chão natural, `resources` vira o estado do objeto, e `improvement_id` dá lugar ao objeto. A chave passa a ser `(level, q, r)`.
- **Objetos sólidos bloqueiam o passo**: árvore, pedra, veio, parede. Arbusto e bancada, não (proposta, Q6). O caminho (3.4) desvia deles.
- Cortar a árvore tira o objeto e deixa o chão. Construir uma parede põe um objeto. Assentar um piso troca o chão. Tudo é escrita transacional no hexágono (IMM-002).

### 3.2 Os dois níveis

- **Superfície:** biomas, árvores, arbustos, pedras e água, como o gerador da spec 002 já faz, reescalado.
- **Caverna:** o mesmo mapa embaixo. Quase toda de **rocha sólida** (objeto que se minera), com galerias naturais abertas e **veios de minério**. O chão da caverna acompanha o bioma de cima (caverna gelada sob a geleira, por exemplo).
- **Passagens:** entradas naturais geradas no mundo, e passagens cavadas pelo jogador (um objeto "Passagem" ligando o mesmo `(q, r)` nos dois níveis).
- Minerar a rocha da caverna abre o caminho e rende pedra e minério. É onde a "escala geológica" da pedra e do minério (DEC-31) ganha casa.

### 3.3 Gerado de uma vez, gravado inteiro

- O gerador da spec 002 é uma função pura, `(parâmetros, semente) → hexágonos`. Mas ele **normaliza os campos por ranking sobre o mundo inteiro** (`rankNormalize`), então só funciona gerando tudo de uma vez.
- Em ~2,3 milhões de hexágonos (dois níveis) isso ainda é viável: alguns milhões de avaliações de ruído e uma ordenação, uma vez só, no carregamento do conteúdo.
- **Proposta:** gravar os dois níveis inteiros no PostgreSQL. É a fonte única da verdade, e o mundo é todo alterável: não há "parte que ninguém toca" que valha a complexidade de gerar sob demanda. Estimativa a medir na spec: algumas centenas de MB com os índices.
- A leitura do viewport (1.261 linhas por chave primária, num nível) continua barata.
- As frequências do ruído foram calibradas para o raio 42. Em 620, elas caem na mesma proporção (÷ ~15), para cada bioma formar manchas de dezenas a centenas de metros.

### 3.4 Andar até um destino

- Com 0,71 s por hexágono, mover um vizinho por ação vira clique demais. O movimento passa a ser **até um destino**: o servidor calcula o caminho (A* sobre o custo do bioma, desviando de água e objetos sólidos).
- Isso continua dentro do Fluxo de Ação (IMM-002): um job só, com o caminho e a hora de chegada.

### 3.5 Nível de detalhe (LoD) agregado no servidor

| Nível (Cap. II Art. 3) | Célula | O que o cliente recebe | Hoje (2026-12-17) |
|---|---|---|---|
| Cidade (zoom máximo) | 1 hexágono = 1 m | Chão e objeto de cada hexágono, e os personagens | ✅ Igual (viewport de raio 20). |
| Região | super-hexágono de raio 5 (91 hexágonos, ~10 m) | O chão predominante, quantos objetos de cada tipo, ícones de pontos de interesse | ✅ Igual (`LOD_RADIUS.region` = 5). |
| Continente | super-hexágono de raio 50 (~7.650 hexágonos, ~100 m) | Bioma predominante, fronteiras de clã, capitais | ✅ Igual (`LOD_RADIUS.continent` = 50); acima disso, a pirâmide de imagens do planeta (spec 044). |

- O Cap. II Art. 3 usa como exemplo "100 tiles de floresta" virando um hexágono maior. Isso bate com a célula de Região de raio 5.
- Os agregados são por nível, ficam numa tabela própria e são mantidos a cada alteração, para nunca recalcular o mundo.
- As texturas do mapa já estão em coordenadas do mundo (spec 007). Elas servem ao chão em qualquer zoom; os objetos ganham desenho próprio por cima.

### 3.6 Coleta e caça

- **Coleta:** passa a ser **do objeto do hexágono** (cortar a árvore, colher o arbusto, quebrar a pedra, minerar o veio). A densidade de objetos vem do bioma, e a regeneração segue o estudo 17.
- **Caça:** criaturas não cabem "por hexágono". A caça passa a olhar para uma **área** (a célula de Região), com as mesmas fórmulas da spec 006. A caverna pode ter criaturas próprias.

## 4. O que muda nas specs existentes

| Spec | Muda | Hoje (2026-12-17) |
|---|---|---|
| 002 (mundo) | raio 42 → ~620; frequências reescaladas; dois níveis; chão e objeto | ✅ Feito (spec 008); depois o mundo planetário (spec 048). |
| 003 (movimento) | 3 s por vizinho → caminho até o destino a ~1,4 m/s, desviando de objetos sólidos | ✅ Feito (spec 009: A* num job só). |
| 005 (forja) | nada nas regras; o insumo passa a vir dos objetos (árvore, pedra, veio) | ✅ Feito (spec 010). |
| 006 (caça) | as opções de caça passam do hexágono para a área | ✅ Feito (spec 013: caça por área). |
| 007 (cockpit) | zoom com os três níveis; o menu mostra o chão e o objeto do hexágono; troca de nível | ✅ Feito (spec 012: zoom em três níveis). |
| Banco | `hex_tiles` ganha `level`, `floor`, `object` e `object_state` (amplia o Códice, IMM-001, pela DEC-62) e a tabela de agregados | ✅ Feito (migrações 016 e seguintes; `object_state` virou `resources`/`regrows_at`). |

O mundo da Alfa é regenerado: os personagens existentes são recolocados num ponto inicial seguro.

## 5. Perguntas ao PO

| # | Pergunta | Proposta provisória | Hoje (2026-12-17) |
|---|---|---|---|
| Q1 | Forma do mundo: hexagonal (raio ~620) ou quadrada (1 × 1 km exatos)? | Hexagonal: o gerador já faz assim, e a borda é mar. | ✅ Hexagonal; depois planetário (spec 048). |
| Q2 | Os 30 biomas cabem em 1 km²? Glaciar a 300 m de um deserto? | Sim, por ora (é fantasia); cada bioma forma manchas de dezenas a centenas de metros. | ✅ Hoje 31 biomas reais de superfície (spec 043), em manchas ×400 maiores no mundo planetário. |
| Q3 | Como se desce à caverna? | Por entradas naturais geradas e por passagens que o jogador cava (exige ferramenta). | ✅ Assim (entradas e `passage`; spec 009 e 011). |
| Q4 | O que há na caverna? | Rocha sólida, galerias abertas, veios de minério; chão que acompanha o bioma de cima. | ✅ Assim (rocha, galerias, veios; chão por `cave.floorFrom`). |
| Q5 | Quais objetos existem na Alfa? | Árvore, arbusto, pedra e veio (naturais); parede, bancada e passagem (construídos). | ✅ Somaram-se piso, pedra, portão, baú, forja e fogueira. |
| Q6 | Quais objetos bloqueiam o passo? | Árvore, pedra, veio e parede bloqueiam; arbusto e bancada não. | ✅ Assim (bancada, baú, forja, fogueira e piso não bloqueiam; paredes e portões por face). |
| Q7 | Andando até o destino, o personagem "está" nos hexágonos do caminho? | Sim: a posição avança a cada hexágono, então ele pode ser interrompido no caminho. | ✅ Assim (spec 009). |
| Q8 | Dois personagens no mesmo hexágono de 1 m? | Permitido; colisão fica para depois. | ✅ Assim. |
| Q9 | Construções ocupam vários hexágonos? | Sim: uma construção é um conjunto de paredes, pisos e objetos, um por hexágono. | ✅ Assim. |

## 6. Sequência de specs proposta

1. **008 — Mundo de 1 m:** raio ~620, dois níveis, chão e objeto, frequências reescaladas, carga e viewport medidos.
2. **009 — Andar até um destino:** caminho no servidor desviando de objetos sólidos, job único, posição avançando, troca de nível pelas passagens.
3. **010 — Coleta por objeto:** cortar, colher, quebrar e minerar; regeneração.
4. **011 — Construir:** pisos, paredes, bancadas e passagens cavadas.
5. **012 — Zoom com nível de detalhe:** agregados de Região e Continente no servidor, mantidos a cada alteração.
6. **013 — Caça por área:** as opções da spec 006 passam a vir da célula de Região.

Cada spec mede antes de afirmar: o tempo de geração, o tamanho do banco e o tempo de resposta do viewport.
