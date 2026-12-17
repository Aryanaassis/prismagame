# Estudo 19 — A interface do "Prismma Game" vista ao vivo, e o que aplicar no `/play`

> **Origem:** pedido do PO (2026-12-08): "estude tudo sobre a interface e veja o que pode ser aplicado".
> **Estatuto:** estudo (DEC-04). Recomenda; não decide. A régua é o **Manifesto Cap. III** (UI/UX), que vence o protótipo antigo e o atual.
> **Complementa:** [`arqueologia-01-prismma-game.md`](arqueologia-01-prismma-game.md) §3.5–3.7, que estudou a interface só pelos documentos, porque a página dava 404.

---

## 1. Resposta curta

1. **O 404 tinha causa simples.** Em 04/10/2025 nasceu uma pasta `app/` na raiz, ao lado de `src/app/`. O Next prefere a da raiz, que não tem `page.tsx`. Os ~7 prompts gastos no erro mexiam no lugar errado. Sem essa pasta, o jogo abre.
2. **A interface antiga tem boas ideias e execução frágil.** Vale levar para o `/play`:
   - a câmera com zoom ancorado no cursor, o *culling* e o nível de detalhe por zoom;
   - a fila de ações com barra de progresso;
   - o painel da região com arte e descrição;
   - o diário de eventos e o detalhe de item.
   Não vale levar o layout, que no celular empilha 2.329 px com o mapa enterrado, nem o cálculo de tempo feito no cliente, que mentia: o botão prometia 126 s e a viagem levava 50 s.
3. **O nosso `/play` já está à frente** em regra, acessibilidade e honestidade do tempo exibido. Está atrás em **câmera** (não há pan nem zoom), em **feedback** (o tempo é só texto, e não há barra, notificação nem diário) e em **anatomia** (o Cap. III pede barra de status, painel de Ações Ativas e barra inferior com 5 ícones).
4. **Recomendação:** abrir uma spec pequena, *Cockpit do `/play` conforme o Cap. III* (§6), antes ou junto da primeira frente da Fase II. Ela serve ao critério de saída da Alfa ("o loop é **percebido** como funcional") e a toda tela futura.

## 2. Método

- **Código:** leitura integral da interface do jogo (`src/app/page.tsx`, `src/components/game/*`, cerca de 2.500 linhas), do tema (`globals.css`, `tailwind.config.ts`) e do roteamento.
- **Ao vivo:** cópia de trabalho sem a `app/` da raiz (`Firebase_Arqueologia/_vivo/`, fora do git), servida em `:9004`. O original ficou em `:9003`, reproduzindo o 404.
  - Exercitados: mapa (zoom, hover, seleção, arrasto), viagem, fila, abas de inventário, skills, crafting e quests, detalhe de item e Admin (compêndio, editor de mapa, editor de criaturas).
  - Larguras: desktop a 1280 px e celular a 390 px, num `iframe` da mesma origem.
- **Sem a chave Gemini:** cada ação do jogo antigo dispara duas chamadas ao Gemini, para narrativa e áudio. O `.env` da cópia foi desligado para não gastar a cota do PO. As falhas são tratadas no código, e o jogo seguiu funcionando.

## 3. Como era a interface

- **Cabeçalho** com logo e título em serifa (Playfair Display). **Abas** "World | Admin Panel" no mesmo nível: o painel de administração ficava a um clique de qualquer jogador.
- **World**, em três colunas no desktop:
  - **esquerda:** cartão do personagem (Vida, Mana e Stamina em barras coloridas, 4 atributos), abas Inventory/Skills/Crafting/Quests e o Event Log;
  - **centro:** mapa SVG com zoom 30/60/100% e fila de ações;
  - **direita:** painel da região (imagem 16:9, nome e descrição do bioma, "Immediate Actions" e cartões de NPC, criatura e POI).
- **Admin:** compêndio de itens, editor de mapa, de POI e de criaturas (com % de surgimento), visualizador de personagens e criação de personagem.
- **Tema:** escuro, com fundo `hsl(0 0% 10%)`, cartão `16%`, texto `88%`, texto secundário `63%` e destaque âmbar. São os valores do Manifesto Cap. III 1.2. O primário era roxo.

## 4. Achados ao vivo

| # | Achado | Evidência | Lição para o `/play` | No `/play` hoje (2026-12-17) |
|---|---|---|---|---|
| A1 | **Arrastar sobre os hexágonos não move o mapa.** O pan só começa no fundo, e com o mapa cheio quase não há fundo | `handleMouseDown` sai cedo se o alvo é `g.group`; arrasto de 300 px sobre hexes não moveu nada | Pan por *pointer events* com limiar: o gesto é clique se mover menos de ~5 px, e arrasto se passar disso | ✅ O mapa em Canvas arrasta de qualquer ponto (spec 040). |
| A2 | **A roda do mouse sobre o mapa fez zoom e rolou a página ao mesmo tempo** | Rolando a página para cima com o cursor no mapa, o zoom foi ao máximo (2,0) | `wheel` nativo com `{ passive: false }`. O `onWheel` do React não garante o `preventDefault` | ✅ `wheel` com `{ passive: false }` em `HexMap.tsx`: o zoom não rola a página. |
| A3 | **O tempo prometido mentia: "Travel (126s)" e a fila mostrou 50 s** | Cliente: distância × custo do bioma (em segundos); servidor: distância × 8 s | Já resolvido aqui: o `/play` usa a mesma regra do servidor (`moveTimeMs × moveCost`, spec 003). **Manter: o cliente nunca inventa fórmula** | ✅ O tempo mostrado vem da mesma regra do servidor. |
| A4 | **Cada clique no mapa recentra a câmera** no hex escolhido: o mapa "pula" | efeito sobre `selectedTile` | Recentrar só sob pedido (botão "centrar em mim") ou quando o personagem chega | ✅ A câmera só se recentra ao trocar de personagem ou de nível, e segue o personagem só enquanto ele anda sem o jogador ter arrastado. |
| A5 | **O jogador não aparece na abertura.** A 30% de zoom o marcador do personagem fica oculto (aparece só acima de 0,7) e os botões de zoom centram no meio da tela | capturas a 30% e 100% | O "você está aqui" não pode depender do LoD. Botão "centrar em mim" | ✅ A câmera abre centrada no personagem. |
| A6 | O *tooltip* de hover ficou preso no hex anterior depois do clique | captura após selecionar (-4,-3) | O *tooltip* segue o hover, não a seleção | ✅ *Tooltip* de hover independente da seleção (spec 028). |
| A7 | **Painel de ações vazio sem explicação** (Geleira: nem coleta nem caça) | "Immediate Actions" sem nada | O `/play` já diz o motivo (`hint`). Manter | ✅ O menu dá o motivo do bloqueio (`hint`). |
| A8 | Arte de bioma e de item eram *placeholders* de `placehold.co` ("400 × 250") | capturas | Arte local (já temos 7 biomas, DEC-24), sem depender de serviço externo | ✅ Arte local e texturas próprias do mapa, sem serviço externo. |
| A9 | No detalhe de item, "Drop" e "Equip" não fazem nada, e os efeitos aparecem como JSON cru | diálogo do Iron Axe | Só mostrar ação que exista no servidor. Efeitos em texto (Cap. III 1.3: texto primeiro) | ✅ O inventário só oferece ações que o servidor tem (o equipamento vale pelo melhor item carregado). |
| A10 | O Crafting **esconde as receitas que você ainda não pode fazer** | só "Wooden Handle" visível | Listar todas, com o motivo do bloqueio (falta X, skill Y) | ✅ A criação lista todas as receitas, com o motivo do bloqueio (falta material, skill ou estação). |
| A11 | Skills em "75 / 100" por skill | aba Skills | O Manifesto usa ×10 e teto total de 700,0 (IMM-003). O cabeçalho do Cap. III 2.3 é "Total / Limite" | ✅ Skills em "Total / Limite" (x / 700,0), com barra e cadeado. |
| A12 | O editor de mapa mostra "Plains" para um hex vulcânico | Tile Editor em (-4, -3) | O formulário relê o hex selecionado. O nosso `/editor` já relê do servidor | ✅ O `/editor` relê o hexágono do servidor. |
| A13 | **No celular, a página tem 2.329 px:** personagem, inventário e diário vêm antes do mapa, e ao selecionar algo a página rola sozinha | `iframe` a 390 px | Viola o Cap. III 1.1 (mobile first). Mapa primeiro, painéis por barra inferior | ✅ Tela única no celular e no desktop (`DEC-55`). |
| A14 | A primeira carga parou em "Loading World Data…" até recarregar | 1 vez, logo após compilar | O cliente precisa de tempo-limite e de "tentar de novo" visível (o `/play` tem `ErrorBanner`) | ✅ `ErrorBanner` com tentar de novo. |
| A15 | O diário de eventos vivia só na memória e sumia ao recarregar | recarga após a viagem | Diário alimentado pelos eventos do servidor (outbox/WS), relido ao entrar | 🟡 O diário vem dos eventos do servidor, mas só na sessão: some ao recarregar. Foi decisão da spec 004 (Q4); a rota de histórico espera o PO. |
| A16 | Interface inteira em inglês. Fontes carregadas do Google em tempo de execução | `layout.tsx` | Português. Fontes servidas pelo próprio site (`next/font`): nenhuma requisição a terceiros (LGPD) | ✅ Português; fontes pelo `next/font`. |
| A17 | Hexágonos sem `role` nem `tabindex`: o mapa é inacessível por teclado | código | O `/play` já tem `role="grid"`, teclado e sigla de 2 letras. Manter | ✅ O Canvas tem `role="grid"`, foco e teclado. |
| A18 | A IA era chamada a cada ação (narrativa e áudio) **mesmo depois do veto** do PO à imersão sensorial (`12feb43`) | `page.tsx` | Decisão do PO precisa virar código e teste, não só prompt | ✅ O `/play` não chama IA (o `genkit` virou stub). |

## 5. O que aplicar, item por item, contra o Cap. III

| # | Peça antiga | Situação no `/play` | Proposta | Base no Cap. III | No `/play` hoje (2026-12-17) |
|---|---|---|---|---|---|
| P1 | Câmera `{x,y,k}`, zoom no cursor, *culling* por caixa axial, LoD (cor → ícone → personagens), `React.memo` por hex | Sem pan nem zoom: `viewBox` encaixa o raio inteiro | Funções puras em `hex-layout.ts` (tela ↔ mundo ↔ axial, faixa visível), com teste. Pan com limiar (A1), roda nativa (A2), pinça no toque. O raio pedido ao `/viewport` deriva da câmera. O "você está aqui" nunca some (A5) | 2.1 viewport centrado no jogador; 1.1 | ✅ Câmera, zoom no cursor, *culling* e LoD em Canvas (specs 040 e 044). |
| P2 | Ícone por bioma no zoom médio | Sigla de 2 letras (WCAG 1.4.1) | Manter a sigla e somar o ícone como apoio, no zoom médio | 1.3 texto primeiro, ícone de apoio | 🔁 Superado: as siglas de 2 letras saíram do mapa (`DEC-60`); o bioma se lê pela textura e pelo *tooltip*. |
| P3 | *Tooltip* de hover (nome e coordenada) | Só `aria-label` | *Tooltip* no hover e no toque longo | 1.3 tooltip sempre | ✅ *Tooltip* de hover (spec 028). |
| P4 | Fila com barra de progresso e tempo restante | Texto "Coletando… 4s" | Painel **Ações Ativas** com barra. Exige `startedAt` (ou duração) no `ActiveJob` do protocolo: hoje só há `completesAt` | 1.4 contador em área dedicada; 2.1 região direita | ✅ Ações Ativas com barra (`startedAt` no protocolo). |
| P5 | Event Log | Não existe | **Notificação discreta** na conclusão ("+3 Frutas") e diário a partir dos eventos do servidor (A15) | 1.4 notificações; Art. 3 | ✅ Notificação e diário da sessão (spec 004). |
| P6 | Painel da região: arte 16:9, nome e descrição | Arte para 7 biomas, sem descrição | Descrição de cada bioma como **conteúdo** do catálogo (30 textos, sem IA) | 2.1 menu contextual | ❌ Os biomas ainda não têm descrição no catálogo. |
| P7 | Cartões de NPC, criatura e POI com botão "Too Far" | Só coleta e movimento | Formato de referência para as specs de combate, comércio e exploração (Fase II) | 2.1 alvos HexTile/Character | ✅ Menu do hexágono com caça, comércio, exploração, PvP, cerco e território. |
| P8 | Detalhe de item (nome, descrição, peso, tipo) | Lista nome × quantidade | Tela de Inventário: lista com filtro e ordenação, detalhe à direita, **cabeçalho de carga** | 2.2 | ✅ Inventário em grade com filtro e cabeçalho de carga (spec 007). |
| P9 | Skills com barra | Valor e *switch* | Cabeçalho "Total / Limite (x / 700,0)", barra e **cadeado** em vez de *switch* | 2.3 | ✅ Feito. |
| P10 | Barras de Vida, Mana e Stamina | Não existem: o servidor ainda não tem vitais | **Barra de status:** nome, local ("Montanha · Q 3, R -2") e, quando o servidor expuser, Vida (vermelho), Vigor (verde) e Mana (azul) | 2.1 região superior | ✅ Barra de status com nome, local, Vida, carga e moedas; Vigor e Mana não existem no servidor. |
| P11 | Abas World/Admin para todos | `/editor` separado e só para admin | Manter a separação (FR-013) | — | ✅ Igual. |
| P12 | Editor de criaturas com % de surgimento, editor de POI | — | Referência de UX para os editores da Fase II | Cap. V | 🟡 Editor de criaturas existe; de POI, não. |
| P13 | Tema escuro com a paleta do Manifesto | O `.dark` do nosso `globals.css` **já tem a paleta**, e é ele que vale: a classe `bg-background` do `<body>` vence a regra antiga `body { background: #0b1020 }`, que ficou como resto morto, junto com outros tokens `--ui-*` | Apagar os restos e usar só os tokens do Cap. III em `/play` e `/editor` | 1.2 | ✅ Igual. |

**Não levar:** IA em tempo de execução por ação; preço vindo do cliente; teto de 100 por skill; *polling* de 2 s com recarga total do estado (o `/play` usa WebSocket); layout em três colunas empilhadas; dependência de `placehold.co`; fontes de terceiros.

## 6. Proposta: spec 004, "Cockpit do `/play` conforme o Cap. III"

Incrementos pequenos, cada um com teste e prova ponta a ponta:

1. **Tema:** só os tokens do Cap. III 1.2, sem os restos `--ui-*` (P13). Fontes locais.
2. **Câmera:** pan, zoom (roda, botões, pinça), *culling*, LoD, "centrar em mim", *tooltip* (P1–P3). Viewport pedido pela câmera.
3. **Ações Ativas e notificações:** barra de progresso (com `startedAt` no protocolo), notificação de conclusão e diário (P4, P5).
4. **Anatomia mobile first:** barra de status no topo, mapa como tela principal, barra inferior com Mapa, Inventário e Skills ativos. Clã e Social aparecem desabilitados, com o rótulo "em breve", até existirem (P10).
5. **Inventário e Skills** como telas do Cap. III 2.2 e 2.3 (P8, P9).
6. **Jornada Inaugural (Art. 3):** brilho no personagem e no hex de recurso vizinho; o ícone do Inventário pisca na primeira coleta e o de Skills na primeira subida.

## 7. Perguntas ao PO

1. **Orientação dos hexágonos.** Em 2025-07 você declarou cânone o hex **deitado** (*flat-top*, commit `9a2b3db`). O `/play` atual usa o hex **em pé** (*pointy-top*). O Manifesto só exige coordenadas axiais. *Recomendação:* decidir antes da câmera (incremento 2), porque muda as fórmulas e os testes. Tecnicamente os dois servem.
2. **Cor de destaque.** O Cap. III cita âmbar (#ffae42) ou ciano (#00ffff). O nosso tema e o jogo antigo usam âmbar. *Recomendação:* âmbar.
3. **Tipografia.** O jogo antigo usava Playfair Display (títulos) e PT Sans (texto). O `/play` usa a fonte do sistema. Adotar o par, servido localmente?
4. **Ordem.** A spec 004 entra antes da primeira frente da Fase II, ou em paralelo?

### Respostas do PO (2026-12-08)

1. **Orientação:** hexágono deitado (*flat-top*), como no cânone de 2025 (DEC-51).
2. **Destaque:** âmbar #ffae42 (DEC-52).
3. **Tipografia:** Playfair Display + PT Sans, servidas pelo próprio site (DEC-53).
4. **Ordem:** spec 004 antes da Forja (DEC-54).
