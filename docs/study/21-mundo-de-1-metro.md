# Estudo 21 — Mundo de 1 metro, com camadas

> **Data:** 2026-12-09 · **Decisão de origem:** DEC-61 · **Status:** proposta ao PO
> **Fontes:** Manifesto Cap. II Art. 3 (coordenadas axiais, viewport, camadas de zoom); DEC-57 (o hexágono é a menor unidade); specs 002, 003, 005, 006; [estudo 17](17-ecologia-autossustentavel.md) (ecologia).

## 1. O que o PO decidiu

- Cada HexTile mede **1 m**: a distância entre os centros de dois vizinhos. É a quadrícula de 1 m de uma escavação arqueológica.
- O mundo da Alfa mede **1 × 1 km**. É um mundo só, contínuo e sem emenda. O zoom muda só o **nível de detalhe**, como o Cap. II Art. 3 já prevê (Cidade, Região e Continente, agregados no servidor). Não há mapa dentro do hexágono (DEC-57).
- Andar segue o **passo humano**, ~1,4 m/s, com o custo do bioma.
- Cada hexágono tem **camadas** em profundidade, que podem ser escavadas.
- O mundo é **persistente e plenamente alterável** pelos jogadores.

## 2. As contas

| Grandeza | Valor |
|---|---|
| Área de um hexágono de 1 m entre centros | √3/2 ≈ **0,866 m²** |
| Hexágonos em 1 km² | ≈ **1,15 milhão** |
| Mundo hexagonal com a mesma área | raio **≈ 620** hexágonos (3R(R+1)+1 ≈ 1,15 milhão) |
| Mundo de hoje | raio 42, ~5.400 hexágonos: dariam só ~70 × 70 m |
| Viewport do Cap. II Art. 3 (raio 20) | **20 m** ao redor; 1.261 hexágonos |
| Atravessar um hexágono a pé (custo 1) | 1 m ÷ 1,4 m/s ≈ **0,71 s** (hoje: 3 s por hexágono) |
| Cruzar o mundo a pé | ~1 km ≈ **12 min** |

## 3. Arquitetura proposta

### 3.1 Superfície: gerada de uma vez, gravada inteira

- O gerador da spec 002 é uma função pura, `(parâmetros, semente) → hexágonos`. Mas ele **normaliza os campos por ranking sobre o mundo inteiro** (`rankNormalize`), então só funciona gerando tudo de uma vez.
- Em 1,15 milhão de hexágonos isso ainda é viável: alguns milhões de avaliações de ruído e uma ordenação. Leva segundos, uma vez só, no carregamento do conteúdo.
- A tabela `hex_tiles` com 1,15 milhão de linhas fica na casa de ~150 MB com o índice. A leitura do viewport (1.261 linhas por chave primária) continua barata.
- **Proposta:** manter a superfície materializada no PostgreSQL, como hoje. É a fonte única da verdade, e toda alteração de jogador é uma escrita transacional nela.
- As frequências do ruído foram calibradas para o raio 42. Em 620, elas caem na mesma proporção (÷ ~15), para cada bioma formar manchas de dezenas a centenas de metros.

### 3.2 Camadas: nascem da semente, só se grava o que muda

- 1,15 milhão de hexágonos × várias camadas não cabe materializado sem necessidade.
- **Proposta:** o perfil de camadas de cada hexágono é uma **função pura** de `(semente, q, r, bioma)`: material, espessura e conteúdo de cada camada (solo, argila, cascalho, rocha; minério; achados).
- Só quando um jogador escava, aterra ou enterra algo, a camada alterada é gravada (`hex_strata`, chave `(q, r, nível)`). Ler uma camada é: o que está gravado, senão o que a semente diz.
- O mundo continua inteiro persistente e alterável. A diferença é só não gravar o que ninguém tocou.

### 3.3 Nível de detalhe (LoD) agregado no servidor

| Nível (Cap. II Art. 3) | Célula | O que o cliente recebe |
|---|---|---|
| Cidade (zoom máximo) | 1 hexágono = 1 m | Cada hexágono, com recursos, personagens e, depois, construções |
| Região | super-hexágono de raio 5 (91 hexágonos, ~10 m) | O bioma predominante, a contagem de recursos, ícones de pontos de interesse |
| Continente | super-hexágono de raio 50 (~7.650 hexágonos, ~100 m) | Bioma predominante, fronteiras de clã, capitais |

- O Cap. II Art. 3 usa como exemplo "100 tiles de floresta" virando um hexágono maior. Isso bate com a célula de Região de raio 5.
- Os agregados ficam numa tabela própria e são mantidos a cada alteração, contando quantos hexágonos de cada bioma há na célula, para nunca recalcular o mundo.
- As texturas do mapa já estão em coordenadas do mundo (spec 007). Elas escalam com o zoom sem emenda.

### 3.4 Andar até um destino

- Com 0,71 s por hexágono, mover um vizinho por ação vira clique demais. O movimento passa a ser **até um destino**: o servidor calcula o caminho (A* sobre o custo do bioma, com a água intransponível como hoje).
- Isso continua dentro do Fluxo de Ação (IMM-002): um job só, com o caminho e a hora de chegada.

### 3.5 Recursos e caças em 1 m

- Num hexágono de 1 m cabe uma árvore, um arbusto ou uma pedra. A coleta passa a ser **do que está no hexágono**.
- A densidade vem do bioma (uma floresta tem árvore em boa parte dos hexágonos; uma planície, raramente). A regeneração segue o estudo 17.
- Criaturas não cabem "por hexágono". A caça passa a olhar para uma **área** (a célula de Região), com as mesmas fórmulas da spec 006.

## 4. O que muda nas specs existentes

| Spec | Muda |
|---|---|
| 002 (mundo) | raio 42 → ~620; frequências reescaladas; agregados de LoD |
| 003 (movimento) | 3 s por vizinho → caminho até o destino a ~1,4 m/s |
| 005 (forja) | nada nas regras; o insumo passa a vir de árvores e pedras por hexágono |
| 006 (caça) | as opções de caça passam do hexágono para a área |
| 007 (cockpit) | zoom com os três níveis; o menu mostra o conteúdo do hexágono de 1 m |
| Banco | `hex_strata` (nova entidade: amplia o Códice, IMM-001, por esta decisão do PO) e tabela de agregados |

O mundo da Alfa é regenerado: os personagens existentes são recolocados num ponto inicial seguro.

## 5. Perguntas ao PO

| # | Pergunta | Proposta provisória |
|---|---|---|
| Q1 | Forma do mundo: hexagonal (raio ~620) ou quadrada (1 × 1 km exatos)? | Hexagonal: o gerador já faz assim, e a borda é mar. |
| Q2 | Os 30 biomas cabem em 1 km²? Glaciar a 300 m de um deserto? | Sim, por ora (é fantasia); cada bioma forma manchas de dezenas a centenas de metros. |
| Q3 | Unidade da escavação: camadas naturais ou níveis artificiais de 10 cm, como na arqueologia? | Camadas naturais por bioma (espessura em cm), escavadas em níveis de 10 cm. |
| Q4 | Até onde se cava? | Até a rocha, ~3 m na Alfa; a rocha exige ferramenta própria. |
| Q5 | O que as camadas guardam? | Material (vira item: terra, argila, cascalho, pedra), minério e achados. Jogadores também podem enterrar itens. |
| Q6 | Um buraco muda o hexágono para quem anda? | Sim: buraco de mais de 50 cm é intransponível até ser aterrado. |
| Q7 | Andando até o destino, o personagem "está" nos hexágonos do caminho? | Sim: a posição avança a cada hexágono, então ele pode ser interrompido no caminho. |
| Q8 | Dois personagens no mesmo hexágono de 1 m? | Permitido; colisão fica para depois. |
| Q9 | Construções ocupam vários hexágonos? | Sim, quando houver construção (fora da Alfa). |

## 6. Sequência de specs proposta

1. **008 — Mundo de 1 m:** raio ~620, frequências reescaladas, recursos por hexágono, carga e viewport medidos.
2. **009 — Andar até um destino:** caminho no servidor, job único, posição avançando.
3. **010 — Camadas e escavação:** perfil pela semente, `hex_strata`, ações de cavar e aterrar.
4. **011 — Zoom com nível de detalhe:** agregados de Região e Continente no servidor, mantidos a cada alteração.
5. **012 — Caça por área:** as opções da spec 006 passam a vir da célula de Região.

Cada spec mede antes de afirmar: o tempo de geração, o tamanho do banco e o tempo de resposta do viewport.
