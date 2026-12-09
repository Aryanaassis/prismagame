# 004 — Cockpit do `/play` conforme o Cap. III — Tasks

> **Spec:** [`spec.md`](spec.md) · **Plan:** [`plan.md`](plan.md) · **Estado:** IN_PROGRESS
> Regra: `[x]` só com evidência citada (Art. IV). Node usado nas medições: 22.23.5.

## Incremento 1 — Hexágono deitado (DEC-51)

- [x] T-101: `hex-layout.ts` *flat-top* (axial → pixel, pixel → axial com arredondamento cúbico, polígono, caixa) e testes reescritos
  - Evidência (2026-12-08): `hex-layout.test.ts` 7 verdes (antes vermelho: 5 falhas): fórmulas, 6 vizinhos a √3·s, lado plano em cima, ida e volta em 1.024 pontos, arredondamento para o hex que contém o ponto, caixa justa
- [x] T-102: `HexMap` (`/play`) e `RegionMap` (`/editor`) na nova geometria; testes de componente verdes
  - Evidência (2026-12-08): os dois mapas usam só `hex-layout`, então mudaram sem tocar nos componentes. `src/lib/game-client`, `src/components/play` e `src/components/editor`: 9 suítes e 68 testes verdes; `npm run ci` PASS (51 suítes e 313 testes); catraca 64 (base 66)
- [x] T-103: prova ao vivo dos dois mapas
  - Evidência (2026-12-08): composição dev (memória) + Next em `:9002`, conta admin de dev. `/play`: hexes deitados encaixados, seleção do vizinho com contorno, "Mover para cá · 4,8 s" (Montanha). `/editor`: região de raio 6 com 127 hexes; o primeiro polígono no DOM tem vértices a 0°, 60°, … (lado plano em cima)
  - Achado (já existia antes): o contorno de foco do navegador desenha um retângulo em volta do `<g>` clicado. Vai para a T-302: o foco passa a ser desenhado no próprio hexágono

## Incremento 2 — Tema e fontes (DEC-52, DEC-53)

- [x] T-201: tokens do Cap. III; restos `--ui-*` removidos sem quebrar rotas em uso
  - Evidência (2026-12-08): bloco `.dark` com os valores exatos da paleta (`theme.ts`, `MANIFESTO_PALETTE`). O painel era #292929 e o destaque `38 98% 63%` não era #ffae42; o teste pegou os dois. Primário e anel de foco agora em âmbar. `--ui-*` e a regra `body` morta saíram; `.road` ficou (usada pelo `RegionGrid` do protótipo). Mapas: fundo `bg-background`, rejunte e anel de seleção pelas constantes do tema (`HEX_GROUT`, `SELECTION_RING`); o anel âmbar passa 3:1 em todos os terrenos (`biomes.test.ts`)
- [x] T-202: Playfair Display e PT Sans por `next/font`
  - Evidência (2026-12-08): `layout.tsx` com `next/font/google` (variáveis `--font-headline` e `--font-sans`); `h1`–`h3` e `CardTitle` em Playfair. Ao vivo: corpo em "PT Sans", título "Seus personagens" em "Playfair Display", as duas fontes carregadas e **0 recursos de outra origem** (`performance.getEntriesByType('resource')`). `lang` passou de `en` para `pt-BR`
- [x] T-203: teste de contraste dos tokens (SC-004)
  - Evidência (2026-12-08): `theme.test.ts` 5 verdes (antes vermelho): tokens = paleta, texto e texto secundário ≥ 4,5:1 sobre fundo e painel, texto do botão ≥ 4,5:1 sobre o âmbar, destaque ≥ 3:1. `npm run ci` PASS (52 suítes e 318 testes); catraca 64. Prova ao vivo no `/play` (botão "Mover para cá" âmbar, anel âmbar). O `next build` fica para a T-701 (sobrescreveria o `.next` do dev no ar)

## Incremento 3 — Câmera

- [x] T-301: `camera.ts` puro (tela ↔ mundo ↔ axial, zoom ancorado, pan, faixa visível, centrar)
  - Evidência (2026-12-08): `camera.test.ts` 9 verdes, `gesture.test.ts` 6 verdes (antes vermelhos: módulos inexistentes). Cobertura: `camera.ts` 100%; `gesture.ts` 100% das linhas e 95% dos ramos. Bug achado ao vivo e reproduzido em teste antes da correção: depois de um zoom pela roda (1,3498…), o botão + caía em 1,4999… e o LoD "perto" não ligava; `zoomStep` agora fixa o múltiplo exato. O teclado virou a função pura `cameraForKey`
- [x] T-302: `useCamera`: arrasto com limiar, pinça, roda não passiva, teclado, botões + / − e "Centrar em mim"; foco de teclado desenhado no hexágono (sem o retângulo padrão do navegador)
  - Evidência (2026-12-08): `MapViewport` + `useMapCamera` em `src/components/map/`; `MapViewport.test.tsx` 10 verdes (clique sem arrasto seleciona; arrasto move e engole o clique; pinça; roda com `defaultPrevented`; botões com limites; teclado; tooltip; recentrar; ResizeObserver). Ao vivo no `/play`: arrasto de 200×60 move a câmera 200×60 sem selecionar (registro de eventos); roda despachada no SVG dá zoom e é impedida de rolar a página (a ferramenta de rolagem do navegador não gera `wheel`, então não serve de prova); + e "Centrar em mim" deixam o marcador no centro exato (440, 440 num SVG de 879); Tab desenha o contorno tracejado âmbar no hexágono, e o retângulo do navegador sumiu. Pinça só provada no jsdom (sem toque real aqui)
- [x] T-303: LoD (coordenadas no zoom de perto; FR-006 revisado, ícone em Q5), marcador sempre visível, *tooltip*; raio de visão (Q1)
  - Evidência (2026-12-08): `hex-parts.test.tsx` 3 verdes (marcador ≥ 7 px na tela, "Q 3, R −2", rótulo de coordenada). `useGame` pede raio 12 (`VIEW_RADIUS`, teste vermelho → verde). Ao vivo: 423 hexes carregados e 247 desenhados (culling); a 1,5× aparecem 247 coordenadas; tooltip "Vulcânico · Q −4, R −1" no hover
- [x] T-304: Editor Cartográfico com a mesma câmera
  - Evidência (2026-12-08): `RegionMap` usa `MapViewport` ("Centrar na região"). Ao vivo: carregar a região (5, 0) recentra a câmera e deixa "Montanha (5, 0)" no centro do SVG (440, 439). `npm run ci` PASS (Gauntlet sem dívida nova, 55+ suítes); catraca 64
  - Observação para o incremento 5: o mapa ainda é `aspect-square` (879 px de altura numa janela de 585), então os botões ficam abaixo da dobra; e no editor uma região de raio 6 ocupa só o meio do quadro em zoom 1

## Incremento 4 — Ações Ativas e notificações

- [x] T-401: servidor: `activeJob.startedAt` (porta, memória, PostgreSQL, contrato)
  - Evidência (2026-12-08): contrato `game-queries` exige `startedAt: 1_000` (= `createdAt` do job); vermelho nos dois adaptadores (`queries.test.ts` e `pg-unit-of-work.test.ts`: 2 falhas), depois verde (48). Suíte inteira do servidor: 431 testes, cobertura 98,94% das linhas e 93,67% dos ramos. PostgreSQL lê `created_at` do job; nenhuma migração
- [x] T-402: painel de Ações Ativas com barra e tempo restante
  - Evidência (2026-12-08): `ActivityPanels.tsx` (`ActiveActions`), região nomeada "Ações Ativas" (a contagem não é região viva, para o leitor de tela não anunciar a cada 250 ms). Sem `startedAt` (servidor antigo): só o tempo restante. Testes do `PlayScreen` vermelhos antes, verdes depois. Ao vivo: "Coletando Madeira", barra a 25% e "faltam 4,1 s"
  - Achado de acessibilidade (já existia): o wrapper `ui/progress.tsx` do shadcn não repassava `value` ao Radix, então **nenhuma** barra do site informava `aria-valuenow` (a de peso do inventário aparecia como "indeterminate"). Corrigido, com teste
- [x] T-403: `journal.ts` (evento + catálogo → texto), notificações e diário da sessão
  - Evidência (2026-12-08): `journal.test.ts` 10 verdes, `journal.ts` 100% das linhas (os testes foram escritos antes do código, mas não rodados no vermelho antes de implementar). `useGame` guarda os eventos da sessão sem repetir `eventId` (teste). Ao vivo: notificação "+1 Madeira · Lenhador +0,1" no rodapé, sumindo em 4 s; diário com 6 entradas
  - Erro meu, achado ao vivo e corrigido com teste antes: o diário mostrava "woodcutting +1". Eu tinha suposto que o id da skill era o nome exibido e esquecido que o valor é guardado em décimos. O mapa de nomes saiu do `SidePanels` para `skillLabel` no `view-model`
  - Achado de layout, corrigido: com o diário, o painel lateral ficou mais alto que o mapa, a linha da grade esticou o mapa `aspect-square` e empurrou o painel para fora da tela (rolagem horizontal). `items-start` e `min-w-0`; o incremento 5 refaz esse layout

## Incremento 5 — Anatomia mobile first

- [x] T-501: barra de status
  - Evidência (2026-12-08): `Cockpit.tsx` (`StatusBar`): nome, local "Montanha · Q 0, R 0" (`locationText` e `formatCoord`, puros, no `view-model`; o `journal` e os mapas usam o mesmo formato) e conexão. Testes vermelhos antes (6 falhas), verdes depois. Vitais ficam fora (FR-012)
- [x] T-502: barra inferior (Mapa, Inventário, Skills; Clã e Social "em breve") e layout desktop
  - Evidência (2026-12-08): `BottomNav` com `aria-current`; Sair e LGPD num botão "Conta" da barra de status (o Cap. III fixa os 5 ícones). As telas só mudam a visibilidade no celular; no desktop (lg) tudo fica lado a lado, sem funções exclusivas. O cockpit tem altura fixa (`100dvh`): o mapa não rola a página. Ao vivo no desktop (1280 × 529): sem rolagem, botões de zoom visíveis, painel lateral rolando sozinho, barra inferior escondida. No celular, numa janela *popup* de 398 × 544 medida por JavaScript (o `iframe` é barrado pelo próprio `X-Frame-Options: DENY`, que fica; não há captura de tela nessa largura): sem rolagem; barra inferior no rodapé; Mapa, Inventário, Skills e Conta aparecem uma por vez; Clã e Social desabilitados; ao voltar ao Mapa, o marcador está no centro exato
  - Bug evitado com teste antes do código: o mapa escondido mede 0 e a câmera pularia para o tamanho padrão; `useMapCamera` ignora medidas 0. Também resolve a rolagem horizontal do incremento 4 (o mapa não é mais `aspect-square`)

## Incremento 5b — Tela única (DEC-55)

- [x] T-511: `/play` sem rolagem de página: painel do desktop com uma tela por vez e a barra de 5 ícones; Diário e Conta na barra de status; painéis compactos
  - Evidência (2026-12-08): testes de navegação reescritos antes do código (vermelho com 2 falhas, depois verde). Cockpit `fixed inset-0`: o `main` media 585,33 px numa janela de 585 e os elementos invisíveis do Next somavam 2 px de rolagem; fixo na janela, ele não entra na altura do documento. Painéis compactos: miniatura do bioma, Ações Ativas numa linha, cartões sem o espaçamento do shadcn. `overflow-y-auto` no painel só como rede de segurança (nunca rola nas medições)
- [x] T-512: `/editor` sem rolagem de página (mapa ocupa o espaço livre; formulário e tabelas em área fixa)
  - Evidência (2026-12-08): testes do editor vermelhos antes (2 falhas). No celular, o formulário do hexágono toma o lugar do mapa ("Voltar ao mapa"), e o Editor de Itens mostra a lista ou o formulário ("Criar item", "Voltar à lista"); formulários em duas colunas. Primeira medição: mapa de 75 px e dois formulários rolando no celular, e o de itens rolando no desktop. Depois da correção: zero
- [x] T-513: medição ao vivo (SC-007) em desktop e ~390 px
  - Evidência (2026-12-08): script que percorre cada tela e mede rolagem da página (V e H), elementos com rolagem interna ativa e elementos cortados. `/play` (escolha de personagem, Mapa com hexágono selecionado, Inventário, Skills, Diário, Conta) e `/editor` (Cartográfico com e sem formulário, Itens com e sem formulário, Auditoria), em 1266 × 544 e 398 × 544 (janela *popup*): **0 em tudo**. No celular com hexágono selecionado, o mapa fica com 227 px numa janela de 544. `npm run ci` PASS (57 suítes e 366 testes); catraca 64

## Incremento 6 — Inventário, Skills e Jornada Inaugural

- [x] T-601: tela de Inventário (carga, filtro, ordenação, detalhe)
  - Evidência (2026-12-08): `inventory-view.ts` puro (linhas, rótulos de tipo, ordenação nome/peso/tipo, filtro, tipos presentes) e `InventoryScreen`, com testes antes (vermelho). Detalhe com tipo, quantidade, peso unitário e total e etiqueta de ferramenta; sem botões, porque o servidor não aceita usar, equipar nem destruir (Q6). Ao vivo: "6,5 kg / 30,0 kg", filtros Todos/Ferramenta/Recurso, ordenação por peso Madeira → Machado → Pedra, detalhe do Machado Primitivo
- [x] T-602: tela de Skills (total / limite, barra, cadeado)
  - Evidência (2026-12-08): `skills-view.ts` (limite 7000 do Cap. II 1.2, total, só valor > 0, % até o próximo ponto) e `SkillsScreen` com cadeado (`aria-pressed`) no lugar do *switch*. `formatSkill` passou a usar vírgula ("10,5"), como o FR-015 e o resto da interface. Ao vivo: "30,3 / 700,0"; Coleta 10,0 (barra 0%), Lenhador 10,2 (20%), Mineração 10,1 (10%)
- [x] T-603: Jornada Inaugural
  - Evidência (2026-12-08): `journey.ts` puro (estado por personagem, alvo vizinho em ordem fixa, eventos, telas abertas) e `useJourney` (aplica cada evento uma vez e guarda no `localStorage`). Brilho no mapa pulsa; ícone da barra pisca uma vez; com `prefers-reduced-motion`, sem movimento. Skills só pisca depois de o Inventário ser visto (Art. 3). Ao vivo com o Aldric: brilho no personagem e em (1, 0); "Coletar Pedra" apagou o brilho; na conclusão, "Inventário (novidade)" piscou; aberto, passou para "Skills (novidade)"; aberto, gravado `{introDone, inventory: done, skills: done}`. Medição DEC-55 refeita com as telas novas (Inventário com detalhe, Skills) a 1280 × 585 e 398 × 544: zero rolagem. `npm run ci` PASS (61 suítes, 385 testes); catraca 64

## Verificação

- [x] T-701: suítes, cobertura, `npm run ci`, catraca, `next build`; prova ao vivo em desktop e 390 px (SC-005, SC-006)
  - Evidência (2026-12-08): `npm run ci` PASS (61 suítes, 385 testes; Gauntlet sem regressão); catraca 64 (baseline 66). Cobertura: `src/lib/game-client` 100% linhas e 98,3% ramos; servidor 98,94% linhas e 93,67% ramos (431 testes). `next build` verde: `/play` 132 kB e `/editor` 133 kB de JS inicial.
  - Prova ao vivo, desktop (1280 × 585): arrasto real de 150 × 80 px moveu a câmera exatamente isso; roda deu zoom 1,57× sem rolar a página; "Centrar em mim" voltou ao centro; "Coletar Madeira" com barra de 7% a 53% e notificação "+1 Madeira"; a barra inferior troca as telas.
  - Prova ao vivo, 398 × 544: arrasto por toque, zoom pelo botão, centrar, "Coletar Pedra" com barra e "+1 Pedra"; Inventário e Skills escondem o mapa e Mapa o devolve; página sem rolagem. Editor Cartográfico com hexágono *flat-top* (1º vértice a 0°, 2º a 60°) e sem rolagem.
  - Casos de borda da spec: todos com teste. Achado e corrigido: a notificação que chegava com a aba escondida sumia antes de o jogador voltar (o relógio de 4 s agora só começa com a aba visível). O texto do arrasto que sai do mapa foi revisado para a captura do ponteiro. `npm run ci` PASS (61 suítes, 389 testes); catraca 64.
  - Falso alarme registrado: um clique sintético depois de um arrasto foi engolido. Não é bug: todo toque real começa com `pointerdown`, que desarma a trava.
