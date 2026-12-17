# Estudo 30 — Embarcações e viagem longa

> **Origem:** pedido do PO em 2026-12-17 ("prossiga com os barcos, do estudo até o fim") e `DEC-22`.
> **Estatuto:** estudo (`DEC-04`). As escolhas aplicadas são provisórias (`DEC-155`, `DEC-156`) e revisáveis pelo PO.
> **Método:** decisões, [estudo 13](13-movimentacao-no-mapa.md) e código relidos; planeta medido em [`measure-waters.mjs`](../../server/scripts/measure-waters.mjs); viagens simuladas com as regras do servidor em [`simulate-voyage.mjs`](../../server/scripts/simulate-voyage.mjs); referências de outros jogos e de navios reais.

---

## 1. Resposta curta

1. **Sem barco, 47% da terra do planeta era inalcançável.** Há 100 massas de terra; a do nascimento tem 53%. Outras duas, com 28,5% e 13,6%, ficam a 4,8 e 4,0 km por água.
2. **Só o barco não resolveria.** Um clique leva 40 m. A travessia mais curta pediria cerca de 100 cliques, um a cada meio minuto. O jogo precisava de **viagem longa**, por mar e por terra.
3. **O barco é um objeto do mundo, com dono.** Fica onde foi deixado, leva a carga no porão e apodrece em 30 dias sem uso. Não vai no bolso, como o cavalo e a carroça.
4. **Três cascos e duas melhorias**, todas no conteúdo: jangada, barco a remo e veleiro; velas e porão, três níveis cada.

## 2. O planeta medido

| Medida | Valor |
|---|---|
| Mar, arquipélago e lagos | 42,0%, 4,0% e 1,8% da superfície |
| Terra ligada ao nascimento | 53,1% |
| Outras terras grandes | 28,5% a 4,8 km; 13,6% a 4,0 km; 3,7% a 28,8 km |
| Água mais perto do nascimento | lago a 4,8 km (1 h a pé); arquipélago a 14,8 km (2,9 h) |

A travessia é curta para um veleiro e longa para uma jangada: isso dá valor a cada casco.

## 3. Decisões

| Pergunta | Opções | Escolha e motivo |
|---|---|---|
| Onde fica o barco? | item no inventário; objeto no mundo | **objeto**: `DEC-84` diz que tudo é carregado por alguém; barco no bolso anularia a margem e o porto |
| Como se embarca? | botão próprio; andar até ele | **andar até ele**: nenhuma ação nova; pisar em terra atraca |
| Onde vai a carga? | somar ao que o personagem carrega; porão próprio | **porão**: reaproveita o baú (spec 053) e evita o caso de desembarcar acima do peso |
| Quem usa? | todos; clã; dono | **dono**: só ele mexe, então nada disputa o mesmo barco |
| Como aprimora? | casco novo; melhoria no casco | **os dois**: a melhoria é uma obra do conteúdo, sem migração para criar outra |
| O que acontece com o abandonado? | fica; apodrece | **apodrece em 30 dias**, pelo mesmo relógio da lavoura. Barcos de jogadores que saíram não entopem a margem |

### Velocidades

Navios vikings faziam de 9 a 19 km/h em média ([Viking ship](https://en.wikipedia.org/wiki/Viking_ship)). A escada jangada → barco a remo → veleiro é a mesma de [Wurm Online](https://www.wurmpedia.com/index.php/Corbita).

| Casco | Velocidade | Porão | Material | 4,0 km |
|---|---|---|---|---|
| Jangada | 4,6 km/h | 60 kg | 12 madeiras | 52 min |
| Barco a remo | 6,3 km/h | 150 kg | 8 madeiras de lei, 10 madeiras, 2 lingotes de ferro | 38 min |
| Veleiro | 9,2 km/h | 500 kg | 20 madeiras de lei, 4 lingotes de ferro, 6 sedas | 26 min |
| Veleiro com velas 3 | 12,6 km/h | 500 kg | mais 18 sedas e 6 madeiras de lei | 19 min |

A seda, o ferro e a madeira de lei vêm de biomas diferentes: o veleiro nasce do comércio.

## 4. A viagem longa

A primeira versão ia em linha reta e contornava o que coubesse em 40 m. **A simulação a derrubou:** nas travessias de 4 e 5 km, o barco empacava nos primeiros 50 passos. O litoral do planeta é recortado a cada 28 m, numa faixa de 170 m de cada lado da margem.

A versão final traça a rota no mapa natural em duas malhas:

- a **larga**, com uma amostra a cada 400 m, contorna mares e continentes;
- a **fina**, a cada 8 m, acha a passagem no litoral até o próximo ponto da larga;
- entre um ponto e outro, o caminho é o de sempre, sobre o mundo como está agora, com paredes e árvores.

| Viagem simulada | Resultado | Tempo de jogo |
|---|---|---|
| 5 km a pé, leste e norte | chegou | 1,5 h |
| 4,0 km por mar | parou na margem, a 220 m do ponto em terra | 25 min de veleiro |
| 4,8 km por mar | parou na margem, a 100 m | 32 min |
| 28,8 km por mar | parou na margem, a 100 m | 3,2 h |

**Custo no servidor:** cada trecho de 16 passos leva de 1 a 5 ms (mediana); cada rota nova, que vale por cerca de 800 m, leva até 37 ms. Os dois têm teto de nós abertos (`DEC-80`).

Cada passo leva o tempo inteiro dele: não é viagem instantânea (`DEC-84`).

## 5. Incoerências achadas na prova ao vivo

Nenhuma nasceu dos barcos; a prova só as mostrou.

1. **O cliente pedia o mundo sem parar perto de cascalho.** O navegador dispara na hora um agendamento de mais de 24,8 dias. O cascalho e os veios esgotados voltam em 180: ao lado deles, o jogo fazia três consultas a cada 60 ms até o servidor recusar tudo. Agora o agendamento tem teto de 1 hora.
2. **O mapa da Região ficava preto.** Numa tela de 1280 × 800 ele pedia mais de 100 imagens de uma vez, e o servidor aceita 20 pedidos por segundo. Agora vêm primeiro as grosseiras, depois as finas, até 10 por segundo, e a recusada volta à fila.
3. **Uma queda de um segundo na rede cancelava a ação.** Numa travessia de 26 minutos isso seria fatal. Há 20 segundos para reconectar.
4. **A barra de cima somava a carroça duas vezes** na capacidade de carga: mostrava 270 kg onde o servidor permite 150.
5. **A leitura da fauna** podia quebrar com resposta vazia e gravar uma vista atrasada por cima da nova.

## 6. Limites

- Uma pessoa por barco: passageiros e tripulação ficam para depois.
- Não há vento, tempestade nem dano no mar; combate no mar é o PvP comum, de hexágono vizinho.
- O mar ainda não dá nada: pesca é o próximo passo natural, e o arquipélago, origem do sal marinho no conteúdo, não tem onde coletá-lo.
- A rota usa o mapa natural. Uma muralha construída no caminho é contornada só de perto; se fechar a passagem, a viagem para e avisa.
- Quem viaja precisa ficar conectado, como em toda ação.
- Uma poça do litoral pode estar isolada do mar: o barco lançado nela não sai. O mapa da Região mostra a diferença.

## 7. Perguntas ao PO (nenhuma bloqueia)

- **Q1:** o clã deve poder usar o barco do membro?
- **Q2:** os prazos e velocidades agradam? São números do conteúdo.
- **Q3:** a pesca entra em seguida?
