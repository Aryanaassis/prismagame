# Estudo 38 — Movimentação: o que o jogador vê e o que o servidor faz

> Pedido do PO (2026-12-18): "faça um estudo profundo sobre a movimentação e corrija". Fontes lidas: `server/src/application/start-move.ts`, `complete-step.ts`, `route.ts`, `voyage.ts`, `server/src/domain/walk.ts`, `movement.ts`, `vitals.ts`; no cliente, `walk-motion.ts`, `HexMap.tsx`, `canvas-draw.ts`, `view-model.ts`, `useGame.ts`, `PlayScreen.tsx`; o estudo 13 (movimentação no mapa) e as specs 003, 009, 041, 070, 071 e 073.

## 1. Como o andar funciona hoje

1. **Pedido.** O clique (esquerdo no chão livre, ou "Ir para cá" no menu) manda `POST /actions/move` com o destino, o nível e, se o botão de correr está ligado, `run`.
2. **Plano.** O servidor trava o personagem e decide pelo estado: livre (`IDLE`), andando (`WALKING`: muda o destino, spec 009 FR-006) ou ocupado em outra ação (`BUSY`). Até 40 m é um caminho só (A* nos dois níveis, `findPath`); além disso, viagem longa em trechos (spec 071).
3. **Job.** Um job `MOVE` com o passo em curso; o resto do caminho vai junto (`walk.rest`). Cada passo concluído rearma o mesmo job para o seguinte, conferindo de novo paredes, portões e a margem (embarcar e atracar).
4. **Correr** (spec 073). Cada passo a pé custa 1 de vigor e leva 60% do tempo; pago na hora em que o passo começa.
5. **Na tela.** O mapa desenha o personagem andando do hexágono atual ao do passo, em linha reta, pelo tempo até `completesAt`, e a câmera o segue com suavidade (spec 041).

## 2. O que estava errado

| # | Achado | Efeito para o jogador | Gravidade |
|---|---|---|---|
| A1 | O cliente compara as horas do servidor (`completesAt`, chegada, renascimento, fauna, barras) com o relógio **do computador**. Nada corrige a diferença. | Com o relógio do PC adiantado, o personagem "teletransporta" de passo em passo (a animação acaba na hora) e as barras ficam cheias antes do tempo; atrasado, ele se arrasta e a barra para no fim esperando. É o caso comum: relógios de PC erram segundos ou minutos. | Alta |
| A2 | A animação de um passo tinha teto de 4 s. | Passo lento (subida de caverna, barco lento, terreno caro com carga) chegava antes e o boneco parava esperando o servidor, aos solavancos. O teto existia para conter o A1. | Média |
| A3 | Coletando (sobretudo na coleta automática da spec 079), "Ir para cá" vinha desabilitado com "Seu personagem já está ocupado." | Para sair dali o jogador precisava achar o botão de parar e esperar o golpe acabar. Mudar de ideia andando já era permitido; coletando, não: incoerente. | Média |
| A4 | Correndo, a decisão de pagar o passo seguinte olhava o hexágono **em que se acabou de entrar**, não o passo seguinte; e o início lia do banco o hexágono de partida só para saber se era água. | Regra frágil (o passo de barco podia ser pago e apressado em caminhos que misturassem água e terra) e uma leitura a mais a cada partida correndo. | Baixa |

Conferido e **sem defeito**: o A* é exato (heurística por `minStepMs`), a parede erguida no meio do caminho cancela o passo (`PATH_BLOCKED`), o portão é conferido a cada passo, a chegada prevista bate com a real correndo (teste da spec 073), mudar de destino no meio do caminho não salta o passo em curso, e o atraso de um reinício não teleporta (a hora conta de quando o passo é rearmado).

## 3. Correções

- **A1 — a hora do servidor no cliente** (`src/lib/game-client/server-clock.ts`). Cada hora que o servidor manda é um limite inferior da hora dele naquele instante: o `occurredAt` de cada evento do WebSocket e o cabeçalho `Date` de cada resposta HTTP. A diferença para o relógio local é o **maior** desses limites entre os 32 mais recentes (o atraso da rede só diminui a amostra, nunca aumenta). Todo lugar que comparava hora do servidor com `Date.now()` passa a usar `serverNow()`: animação do passo, barras e contagens (`useNow`), menu (`now` do `TileMenu`), contratos, comida, fauna, renascimentos e a volta da vida para caçar. Custo: uma subtração por leitura; nenhuma requisição a mais.
- **A2** — o teto do passo na tela passa a 30 s, só contra hora absurda; o passo dura o que dura.
- **A3 — andar interrompe a coleta.** Coletando, "Ir para cá" fica disponível; o servidor cancela o golpe em curso (`ACTION_CANCELLED`, motivo `MOVED`, "você foi andar" no diário) e começa a caminhada na mesma transação. A coleta não reserva nada no início (o recurso só sai na conclusão), então só o tempo do golpe se perde. Se a caminhada é recusada (sem caminho, longe demais), a coleta segue intacta. No meio da resolução do golpe, continua `BUSY` e o cliente tenta de novo. Vale só para a coleta: criar e construir já gastaram material e continuam segurando o personagem.
- **A4 — o passo de barco marcado no caminho.** O A* marca `afloat` no passo da água para a água (embarcar ainda é a pé). Correndo, o passo de barco não é pago nem apressado, e a corrida espera a terra em vez de se perder; a chegada prevista conta assim. Partir já no barco não corre (como antes), agora sem ler o banco.

## 4. Fora do escopo, anotado

- Estradas, botas e poções de velocidade do estudo 13 continuam sem conteúdo; a velocidade hoje vem do bioma, do piso, da montaria ou do barco e da corrida.
- A fauna anda com interpolação fixa de 700 ms por passo; com a hora corrigida, fica coerente com o servidor.
- Andar interrompendo a caçada ou o ofício pediria decidir o que devolver: fica para quando o PO pedir.

## 5. Decisão

`DEC-166` (provisória): hora do servidor no cliente; andar interrompe a coleta; passo de barco marcado no caminho.
