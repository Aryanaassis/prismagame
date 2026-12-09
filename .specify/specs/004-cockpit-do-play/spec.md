# 004 — Cockpit do `/play` conforme o Cap. III — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-08 · **Status:** DONE em 2026-12-08 · APPROVED (DEC-51 a DEC-54: hexágono deitado, âmbar, Playfair Display + PT Sans, spec antes da Forja; "pode começar a spec 004")
> **Fontes:** Manifesto Cap. III (Art. 1, os 4 princípios; Art. 2, anatomia da interface; Art. 3, Jornada Inaugural); Cap. II Art. 3 (coordenadas axiais).
> **Origem:** [estudo 19](../../../docs/study/19-interface-arqueologia-ao-vivo.md) (propostas P1–P13, achados A1–A18). Depende das specs 001–003.

## Contexto

O `/play` cumpre as regras do MVP, mas a tela ainda é um protótipo de duas colunas:
- o mapa encaixa o viewport inteiro, sem pan nem zoom;
- o tempo da ação é só texto;
- não há notificação nem diário;
- no celular, o mapa divide a tela com todos os painéis.

O Cap. III define o "cockpit": barra de status, viewport centrado no jogador, painel de Ações Ativas que vira menu contextual, barra inferior com 5 ícones, telas de Inventário e Skills e uma primeira experiência guiada. Esta spec leva o `/play` até lá. O mesmo mapa serve ao `/editor` (Cap. V 2.1: "renderizada com a mesma tecnologia do cliente").

## User Stories

- **P1** — Como jogador, eu quero arrastar e dar zoom no mapa (mouse, teclado e toque), para olhar ao redor sem perder de vista onde estou.
- **P1** — Como jogador, eu quero ver uma barra de progresso da minha ação e ser avisado quando ela termina, para saber o que ganhei sem procurar.
- **P1** — Como jogador no celular, eu quero o mapa como tela principal e os painéis a um toque, para jogar em sessões curtas (Cap. III 1.1).
- **P2** — Como jogador, eu quero telas de Inventário (carga, filtro, detalhe) e de Skills (total / limite, cadeado), como no Cap. III 2.2 e 2.3.
- **P2** — Como jogador novo, eu quero ser guiado na primeira coleta sem um tutorial de texto (Cap. III Art. 3).
- **P2** — Como administrador, eu quero o mesmo mapa (orientação, câmera) no Editor Cartográfico.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Hexágono deitado (DEC-51)
  Given o mapa do /play ou do /editor
  When ele é desenhado
  Then cada hexágono tem um lado plano em cima (vértices a 0°, 60°, …, 300°)
  And axial (q, r) → pixel usa x = 1,5·s·q e y = √3·s·(r + q/2)

Scenario: Arrastar sobre os hexágonos move o mapa
  Given o mapa aberto
  When o jogador pressiona sobre um hexágono e arrasta mais que o limiar de clique
  Then a câmera se desloca junto com o ponteiro e nenhum hexágono é selecionado
  When ele pressiona e solta sem passar do limiar
  Then o hexágono é selecionado e a câmera não se move

Scenario: Roda do mouse dá zoom e não rola a página
  Given o cursor sobre o mapa
  When o jogador gira a roda
  Then o zoom muda ancorado no ponto sob o cursor, dentro dos limites
  And a página não rola

Scenario: Onde estou nunca some
  Given qualquer zoom e qualquer posição da câmera
  Then o marcador do personagem é desenhado
  When o jogador aciona "Centrar em mim"
  Then a câmera centra no personagem

Scenario: Ações Ativas com progresso
  Given o personagem com um job iniciado em startedAt e concluído em completesAt
  Then o painel de Ações Ativas mostra o rótulo, a barra (agora − startedAt) / (completesAt − startedAt) e o tempo restante
  And o servidor continua decidindo o fim

Scenario: Notificação de conclusão
  Given chega pelo WebSocket um ACTION_COMPLETED de coleta com itemId e quantity
  Then aparece uma notificação discreta "+3 Frutas" que não rouba o foco
  And a entrada vai para o diário da sessão

Scenario: Celular
  Given uma tela de 390 px
  Then o mapa ocupa a área principal, a barra de status fica no topo e a barra inferior mostra Mapa, Inventário, Skills, Clã e Social
  And Clã e Social aparecem desabilitados com o rótulo "em breve" até existirem
```

## Functional Requirements

| ID | Requisito | Prioridade |
|----|-----------|------------|
| FR-001 | Geometria *flat-top* em `hex-layout.ts` (axial ↔ pixel com arredondamento cúbico, polígono, caixa) para o `/play` e o `/editor` (DEC-51) | P1 |
| FR-002 | Tema só com os tokens do Cap. III 1.2 (fundo #1a1a1a, painel #2a2a2a, texto #e0e0e0 e #a0a0a0, destaque âmbar #ffae42); restos `--ui-*` removidos (DEC-52) | P1 |
| FR-003 | Fontes Playfair Display (títulos) e PT Sans (texto) por `next/font`, servidas pelo próprio site (DEC-53) | P2 |
| FR-004 | Câmera `{x, y, k}` em funções puras: tela ↔ mundo ↔ axial, zoom ancorado, faixa visível (*culling*) com margem; limites de zoom no conteúdo do cliente (Q2) | P1 |
| FR-005 | Gestos: arrasto com limiar de clique (*pointer events*, inclusive toque), roda com `preventDefault` real (ouvinte não passivo), pinça de dois dedos, botões + / − e "Centrar em mim", teclado (setas movem a câmera; Tab, Enter e Espaço continuam selecionando) | P1 |
| FR-006 | Nível de detalhe pelo zoom: cor e sigla sempre; coordenadas "q,r" no zoom de perto (≥ 1,5×); o marcador do personagem nunca some (raio mínimo na tela). Revisado em 2026-12-08: o ícone do bioma no mapa espera arte (Q5) | P2 |
| FR-007 | *Tooltip* com nome do bioma e coordenadas no hover e no toque longo | P2 |
| FR-008 | Viewport pedido com o raio de visão do jogador (Q1); a câmera move dentro do que o servidor entregou | P1 |
| FR-009 | Servidor: `activeJob.startedAt` (de `createdAt`) no estado do personagem, memória e PostgreSQL, com contrato | P1 |
| FR-010 | Painel de Ações Ativas com barra de progresso e tempo restante; vira menu contextual quando há alvo selecionado (Cap. III 2.1) | P1 |
| FR-011 | Notificação discreta na conclusão e no cancelamento (`role="status"`, sem roubar foco), a partir dos eventos do WebSocket; diário da sessão com as últimas N entradas (Q3) | P1 |
| FR-012 | Barra de status: nome, local ("Montanha · Q 3, R −2") e estado da conexão. As barras de Vida, Vigor e Mana entram quando o servidor expuser vitais (fora desta spec) | P1 |
| FR-013 | Layout *mobile first*: mapa principal; barra inferior com Mapa, Inventário, Skills, Clã e Social (os 2 últimos desabilitados, "em breve"); no desktop, painéis lado a lado sem funções exclusivas (Cap. III 1.1) | P1 |
| FR-014 | Tela de Inventário: cabeçalho de carga, lista com filtro e ordenação (tipo, peso, nome), detalhe do item selecionado; só mostra ações que o servidor aceita | P2 |
| FR-015 | Tela de Skills: cabeçalho "Total / Limite" (ex.: 12,3 / 700,0), barra por skill e cadeado (aberto ou fechado) no lugar do *switch* | P2 |
| FR-016 | Jornada Inaugural: no primeiro acesso de um personagem, brilho no próprio marcador e num vizinho com recurso; na 1ª coleta, o ícone do Inventário pisca uma vez; na 1ª subida de skill, o de Skills. O estado "já visto" fica no cliente, por personagem | P2 |
| FR-017 | O Editor Cartográfico usa a mesma geometria e a mesma câmera (FR-001, FR-004, FR-005) | P2 |
| FR-018 | **Tela única** (DEC-55, diretriz do PO em 2026-12-08): `/play` e `/editor` cabem inteiros no viewport, no celular e no desktop; a página nunca rola. No desktop, o painel ao lado do mapa mostra uma tela por vez, com a mesma barra de 5 ícones; Diário e Conta ficam na barra de status. Rolagem só nas listas de tamanho não limitado (itens do inventário, diário, tabelas do editor), dentro de uma área fixa | P1 |

## Success Criteria

- [x] SC-001: testes das funções puras de geometria e câmera (ida e volta axial ↔ pixel em 1.000 pontos, zoom ancorado, faixa visível) e cobertura ≥ 95% no módulo `src/lib/game-client` — concluído em 2026-12-08 (game-client com 100% de linhas e 98,3% de ramos (93 testes))
- [x] SC-002: testes de componente para os gestos (limiar de arrasto × clique, roda sem rolagem, teclado) e para notificação, Ações Ativas e barra inferior — concluído em 2026-12-08 (suítes de MapViewport, PlayScreen e CockpitScreens)
- [x] SC-003: servidor com `startedAt` nos dois adaptadores (contrato) e cobertura ≥ 95% linhas / ≥ 90% ramos — concluído em 2026-12-08 (contrato `startedAt: 1_000` nos dois adaptadores; servidor com 98,94% de linhas e 93,67% de ramos (431 testes))
- [x] SC-004: contraste ≥ 4,5:1 do texto e ≥ 3:1 do destaque sobre o fundo e o painel, medidos em teste — concluído em 2026-12-08 (T-203, `theme.test.ts`)
- [x] SC-005: prova ao vivo, desktop e 390 px: arrastar, zoom, centrar em mim, coletar com barra e notificação "+N item", navegar pela barra inferior; Editor Cartográfico com a nova geometria — concluído em 2026-12-08 (T-701, desktop e 398 × 544)
- [x] SC-007: medição ao vivo (desktop e ~390 px): `scrollHeight` = altura da janela em toda fase e tela; os únicos elementos com rolagem interna são as listas permitidas no FR-018 — concluído em 2026-12-08 (T-513, refeita no T-603)
- [x] SC-006: `npm run ci` PASS, Gauntlet sem regressão, catraca de tipagem sem regressão, `next build` verde — concluído em 2026-12-08 (T-701; `next build` verde)

## Key Entities (arquivos tocados)

| Entidade | Arquivo | O que muda |
|----------|---------|------------|
| Geometria e câmera | `src/lib/game-client/hex-layout.ts`, novo `camera.ts` | *flat-top*, câmera, faixa visível |
| Mapa | `src/components/play/HexMap.tsx`, `src/components/editor/RegionMap.tsx` | geometria, gestos, LoD, *tooltip* |
| Cockpit | `src/components/play/*` | barra de status, Ações Ativas, notificações, diário, barra inferior, telas |
| Estado | `src/hooks/useGame.ts`, `src/lib/game-client/protocol.ts` | `startedAt`, feed de eventos para notificações |
| Tema | `src/app/globals.css`, `tailwind.config.ts`, `src/app/layout.tsx` | tokens e fontes |
| Servidor | `server/src/application/ports.ts`, adaptadores de consulta | `startedAt` no `activeJob` |

## Edge Cases

- [x] Arrasto que começa num hexágono e termina fora do mapa: depois do limiar, o mapa captura o ponteiro e a câmera segue até soltar (ou até o cancelamento); nada é selecionado. *Revisado em 2026-12-08: o texto original ("a câmera para onde o ponteiro saiu") foi escrito antes da captura do ponteiro, que é o comportamento padrão dos mapas e evita o arrasto preso.* Teste: `MapViewport.test.tsx`, "arrasto que sai do mapa"
- [x] Toque com dois dedos que vira um: a pinça termina e o arrasto continua sem salto. Teste: `gesture.test.ts`, "pinça que vira arrasto de um dedo"
- [x] Notificação de uma ação concluída enquanto a aba estava em segundo plano: aparece ao voltar, uma vez só (o deduplicador de eventos já existe). Falha real achada no T-701 (o relógio de 4 s corria com a aba escondida) e corrigida: o relógio só começa com a aba visível. Teste: `CockpitScreens.test.tsx`, "aba escondida"
- [x] `startedAt` ausente (servidor antigo): o painel mostra só o tempo restante, sem barra. Teste: `PlayScreen.test.tsx`, "ação em andamento…"
- [x] Relógio do cliente adiantado ou atrasado: a barra é limitada a [0, 100]%, e o fim continua vindo do servidor. Testes: `view-model.test.ts` ("fração limitada a [0, 1]") e `PlayScreen.test.tsx` (barra cheia e "concluindo…")
- [x] Hexágono selecionado sai da faixa visível depois do pan: continua selecionado e o menu continua aberto. Teste: `CockpitScreens.test.tsx`, "depois do pan"
- [x] Usuário com `prefers-reduced-motion`: brilho e piscar viram realce estático. Teste: `CockpitScreens.test.tsx` lê o `globals.css` e confere que toda animação nova está no bloco `no-preference`

## Questões abertas ao PO (nenhum valor de jogo foi inventado sem marcação)

| ID | Lacuna | Tratamento provisório |
|---|---|---|
| Q1 | Raio de visão do jogador (quantos hexes ao redor ele vê) | 12 (o servidor aceita até 20, `VIEWPORT_MAX_RADIUS`). Parâmetro do cliente, marcado provisório |
| Q2 | Limites de zoom | 0,5× a 2,5×, de 0,25× em 0,25× nos botões |
| Q3 | Tamanho do diário e duração da notificação | 50 entradas na sessão; notificação some em 4 s |
| Q4 | O diário deve persistir entre sessões (rota de histórico de eventos no servidor)? | Não nesta spec: só a sessão. Uma rota `GET /v1/characters/:id/events` fica para quando o PO pedir |
| Q5 | Ícones de bioma desenhados no mapa (o FR-006 original pedia no zoom médio) | Não há arte de ícone para o mapa; por ora o zoom de perto mostra as coordenadas. Entra quando houver a arte |
| Q6 | Ações do item (usar, equipar, examinar, destruir, linkar no chat; Cap. III 2.2) e descrição/efeitos do item | O servidor não tem essas rotas nem o catálogo traz descrição: o detalhe mostra só tipo, quantidade, peso e etiqueta de ferramenta, sem botões (FR-014: "só mostra ações que o servidor aceita"). A etiqueta aparece crua (ex.: `axe`) até haver nome para ela |

## Referências (// Ref:)

- Manifesto Cap. III: 1.1 (mobile first), 1.2 (paleta), 1.3 (texto primeiro, *tooltip*), 1.4 (feedback imediato, notificações), 2.1 a 2.3 (cockpit, inventário, skills), Art. 3 (Jornada Inaugural).
- Estudo 19: P1–P13 e achados A1, A2, A4, A5, A6, A13, A15.
- Arqueologia 01 §3.5: fórmulas de câmera e *culling* (`docs/map-rendering/` do workspace antigo).
