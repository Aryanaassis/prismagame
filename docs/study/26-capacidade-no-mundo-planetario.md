# Estudo 26 — A terra deve se calibrar sozinha no mundo planetário?

> **Origem:** dúvida aberta da spec de calibração (`DEC-37`, `DEC-39`, `DEC-40`, `DEC-41`) e diretriz do PO de 2026-12-17: toda dúvida gera um estudo profundo (`DEC-144`).
> **Estatuto:** estudo (`DEC-04`). Recomenda; não decide.
> **Método:** leitura das decisões e do código, medição do mundo real em volta do nascimento, simulador reproduzível [`server/scripts/simulate-regional-capacity.mjs`](../../server/scripts/simulate-regional-capacity.mjs) e casos de outros jogos. Continua o [estudo 18](18-tempo-de-recuperacao.md).

---

## 1. Resposta curta

1. **Não calibrar.** No planeta, a distância já regula a riqueza da terra: a floresta perto da cidade rareia, o coletor anda mais, e nada entra em colapso, nem com 5.000 jogadores numa cidade só.
2. **A regra global (`DEC-40` ao pé da letra) faz mal:** em 27 dias leva o planeta inteiro ao piso de um quarto da riqueza.
3. **A regra por região também faz mal, e de outro jeito:** ela enriquece a terra onde há mais gente. A cidade cheia nunca sente escassez e perde-se o motivo para fundar outra cidade, viajar ou comerciar.
4. **Há um defeito real ao lado:** a Pedra da superfície nunca volta, embora a `DEC-31` e a `DEC-35` peçam renovação geológica.

**Correção declarada.** Antes deste estudo, a recomendação dada ao PO era aplicar a regra por região, com a explicação de que "áreas muito exploradas renderiam menos". As duas coisas estavam erradas: a `DEC-40` **aumenta** a capacidade onde a demanda é alta, e a simulação não apoia a versão regional.

## 2. O que as decisões pedem e o que existe hoje

| Decisão | O que pede | Hoje |
|---|---|---|
| `DEC-35` | tempo de volta fixo por recurso | ✅ Árvore 24 h, Arbusto 8 h; ❌ Pedra da superfície não volta |
| `DEC-36` | coleta rende menos no objeto esgotado | ✅ `densityQuantity` (spec 016) |
| `DEC-37`, `DEC-40` | capacidade ajustada todo dia pela demanda, alvo de 60% da renovação máxima, +25% / −5% por dia, de ×0,25 a ×100 | ❌ não existe |
| `DEC-39` | modificador global lento da renovação, até ±25%, anunciado como estação | ❌ não existe |
| `DEC-41` | terra mais rica **e** terras novas | 🟡 terras novas existem desde o mundo planetário (`DEC-113`); as do outro lado da água abriram com as embarcações (spec 070) |

Três fatos mudaram desde que o PO aprovou a calibração (2026-12-07):

- **O tamanho.** O mundo do estudo 18 tinha raio 42. O atual tem 184,5 bilhões de hexágonos, 52% de terra.
- **A forma do estoque.** Não há mais um estoque contínuo por hexágono, e sim objetos: uma árvore com 5 madeiras num hexágono de 1 m.
- **A coleta pela densidade** (`DEC-36`) já foi aplicada. O estudo 18 §3.2 mostrou que é ela que evita o colapso.

## 3. O mundo medido

Em volta do nascimento (20, 16), contado no atlas do jogo:

| Raio | Árvores | Arbustos | Pedras | Afloramentos de ferro |
|---|---|---|---|---|
| 100 m | 10.072 | 2.983 | 67 | 0 |
| 250 m | 52.338 | 17.149 | 5.581 | 285 |
| 500 m | 126.968 | 59.407 | 57.996 | 3.034 |
| 1.000 m | 390.274 | 223.901 | 281.456 | 14.992 |

No planeta inteiro (amostra de 200 mil hexágonos), 4,81% dos hexágonos têm árvore. A renovação máxima é de cerca de 2 bilhões de madeiras por hora. Chegar à pressão-alvo de 60% pediria uns **3,6 milhões de coletores de madeira ao mesmo tempo**. Por isso o sinal global é zero na prática e a regra só desce.

## 4. Simulação

### 4.1 Modelo

- Uma cidade só, no nascimento: o pior caso para a terra.
- Anéis de 10 m até 3 km, com a contagem real de objetos. O coletor escolhe o lugar de menor tempo por unidade, somando caminhada, carga, ação e procura.
- Fórmulas do jogo: duração, rendimento pela densidade, renovação por partes, Toco em 24 h, Arbusto em 8 h. Skill 50.
- 60% dos conectados coletam (40% madeira, 35% fruta, 25% pedra), com pico às 20 h: as mesmas hipóteses do estudo 18.
- População do estudo 18 §9.2: pico de 50, sobe a 1.000, cai a 200, em 84 dias.
- Regiões de calibração com 250 m de raio.

### 4.2 Madeira por hora de coletor (distância média até ela)

| Semana | Pico | Sem calibração | Global (`DEC-40`) | Por região | Região, só para cima |
|---|---|---|---|---|---|
| 2 | 50 | 332 (77 m) | 290 (93 m) | 290 (93 m) | 332 (77 m) |
| 4 | 682 | 161 (189 m) | 104 (331 m) | 213 (138 m) | 213 (138 m) |
| 7 | 1.000 | 127 (251 m) | 79 (467 m) | 223 (131 m) | 223 (131 m) |
| 12 | 200 | 223 (131 m) | 138 (227 m) | 252 (113 m) | 251 (113 m) |
| — | 5.000 fixos | 73 (515 m) | 47 (895 m) | 223 (131 m) | 223 (131 m) |

Riqueza da terra no fim da semana, por região: na semana 7, a cidade fica em **×5,0** e a terra selvagem em **×0,25**. Com 5.000 jogadores fixos, a cidade chega a **×25**: uma árvore com 125 madeiras num hexágono de 1 m.

### 4.3 Leitura

- **Sem calibração nada quebra.** Com 20 vezes mais gente, o rendimento cai a 38% do inicial e a distância triplica. Nenhum coletor fica sem o que fazer, e, quando a população cai, a floresta se recupera sozinha.
- **A global pune todo mundo:** com 1.000 jogadores, 79 por hora em vez de 127.
- **A regional apaga a geografia:** 5.000 pessoas numa cidade rendem o mesmo que 1.000. Sem ela, a escassez empurra as pessoas para fora.
- **Espalhar já resolve.** Com 1.000 jogadores numa cidade, cada coletor tira 127 por hora. Em cinco cidades de 200, tira 223: **75% a mais**, sem regra nenhuma.
- **Transporte também resolve.** Com a Carroça, os mesmos 1.000 jogadores vão de 127 para 306 por hora.
- **"Só para cima" corrige o empobrecimento do selvagem**, mas mantém a capital sem escassez.

A fundação de cidades (`DEC-38`), o transporte (`DEC-90`) e o comércio entre regiões (`DEC-84`) só têm função se a terra perto da multidão render menos. A calibração desliga esse motor.

### 4.4 A pedra que não volta

200 jogadores fixos, um ano, uma cidade:

| A Pedra volta em | Por hora, semana 12 | Por hora, semana 52 | Distância, semana 52 |
|---|---|---|---|
| nunca (hoje) | 30 | 17 | 2.028 m |
| 180 dias | 31 | 23 | 861 m |
| 30 dias | 35 | 34 | 481 m |
| 7 dias | 43 | 43 | 339 m |

Sem volta, o deserto de pedra em volta da cidade cresce para sempre e pune quem chega depois. O Veio e os afloramentos já voltam em 180 dias; só a Pedra e a Rocha ficaram de fora (`DEC-74`, provisória).

## 5. O que outros jogos ensinam

| Jogo | O que fez | Lição para nós |
|---|---|---|
| **Ultima Online** | Economia fechada: o que os jogadores guardavam impedia o mundo de repor. Raph Koster escreveu que os ciclos fechados "were basically a mistake", que "it is local scarcity that is interesting" e que o sistema "has to be visible and responsive to players" ([parte 2](https://www.raphkoster.com/2006/06/04/uos-resource-system-part-2/), [parte 3](https://www.raphkoster.com/2006/06/05/uos-resource-system-part-3/)) | A escassez local é o que dá jogo. Regra invisível parece sorteio. |
| **EVE Online** | O multiplicador de recompensa de cada sistema **cai** quando ele é explorado demais e volta ao equilíbrio quando fica vazio ([anúncio do sistema](https://www.eveonline.com/news/view/concord-introduces-the-dynamic-bounty-system)) | Quando há regulador regional, ele vai no sentido contrário ao da `DEC-40`: espalha as pessoas. Aqui a densidade e a distância já fazem isso. |
| **Albion Online** | Em agosto de 2026 desfez uma mudança na escala dinâmica de surgimento depois de protestos ([MMOs.com](https://mmos.com/?p=222705)). O sistema dinâmico em si continua | Mexer na taxa do mundo por trás do jogador custa confiança. |

Na ecologia, o padrão é o mesmo: quem coleta a partir de um ponto fixo cria um halo de esgotamento em volta dele ([Rueffler e Lehmann, 2024](https://www.biorxiv.org/content/10.1101/2024.06.13.598783v1.abstract), sobre aves marinhas; [Levi e outros, 2011](https://ueaeprints.uea.ac.uk/id/eprint/30571/), sobre caça em volta de povoados).

**Limite das fontes:** do EVE e de Levi foram lidos os resumos da busca, não os textos completos. Do caso Albion, só a imprensa; os números da mudança não foram encontrados.

## 6. Opções

| Opção | A favor | Contra |
|---|---|---|
| **A. Não calibrar** (recomendada) | nada colapsa; cidades, transporte e comércio ganham função; custo zero de servidor; regra legível | cidade gigante fica pobre de madeira; é a intenção |
| B. Global (`DEC-40`) | é o que foi aprovado | empobrece o planeta a ×0,25 |
| C. Por região | experiência estável | apaga a escassez local; selvagem a ×0,25; árvore de 125 madeiras; exige guardar e aplicar um fator por região |
| D. Região, só para cima | não empobrece o selvagem | a capital continua sem escassez |

## 7. Recomendação

1. **Revogar a `DEC-37` e a `DEC-40`.** A capacidade fica fixa no conteúdo.
2. **Revogar a `DEC-39`.** No planeta, o estoque médio é sempre cheio, e o sinal da válvula não existe. Se o PO quiser estações do ano, elas merecem estudo próprio, como conteúdo e não como correção.
3. **Dar a `DEC-41` por atendida** na parte das terras novas; as ilhas seguem com as embarcações (`DEC-22`).
4. **A Pedra da superfície volta em 180 dias**, como o Veio. Respeita o "extremamente lenta" da `DEC-31` e impede o deserto permanente.
5. **Medir antes de mexer de novo:** raio do halo e distância média por cidade, na telemetria (IV-4 do roteiro). Sinal de alerta: a distância média da madeira passar de 500 m por quatro semanas.

## 8. Achado lateral: o limite da renovação

O servidor renova no máximo 500 objetos a cada 10 s, ou 50 por segundo. Pela simulação, uma cidade de 1.000 jogadores a pé pede perto de 10 por segundo, e com carroça, 24. O teto seria atingido com cerca de **5.000 jogadores a pé ou 2.000 com carroça**, espalhados em cidades de 1.000. Acima disso as árvores voltariam com atraso. Não afeta o jogo hoje. É uma conta, não uma medição: precisa de prova de carga antes de abrir para esse público.

## 9. Limites deste estudo

- Só madeira, fruta e pedra comuns. As commodities da spec 059 têm densidade bem menor e não foram simuladas.
- Uma região do mundo (62,8% colinas, 37,2% floresta). Uma cidade no deserto seria outra história.
- Coletores iguais, que conhecem o mapa todo, e sem disputa pelo mesmo objeto.
- O passo médio é uniforme; rios e relevo não desviam a rota.
- As duas primeiras versões do simulador tinham defeitos (estoque contínuo que travava perto de zero; tempo perdido quando um anel acabava). Os números acima são da versão corrigida, com tempo ocioso de 0% na madeira e na fruta.

## 10. Perguntas ao PO

1. **Q1 — Calibração:** aprova revogar a `DEC-37`, a `DEC-39` e a `DEC-40`, e deixar a distância regular a terra?
2. **Q2 — Pedra:** aprova que a Pedra da superfície volte em 180 dias, como o Veio?

## 11. Respostas do PO (2026-12-17)

| Pergunta | Resposta | Registro |
|---|---|---|
| Q1 — Calibração | "abandone o ajuste" | `DEC-145` |
| Q2 — Pedra | "faça a pedra voltar em 180 dias" | `DEC-146`, [spec 063](../../.specify/specs/063-pedra-que-volta/spec.md) |
