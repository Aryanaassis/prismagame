# 007 — Cockpit compacto e rpgístico — Plano

> **Spec:** [`spec.md`](spec.md) · **Tarefas:** [`tasks.md`](tasks.md)

## Abordagem

Só o cliente muda: nenhuma regra de jogo, nenhum contrato do servidor. Cada incremento começa pelo teste de tela ou de função (vermelho), depois o código.

| Incremento | Onde | Ideia |
|---|---|---|
| 1. Mapa contínuo | `src/lib/game-client/terrain-textures.ts` (novo, puro), `src/components/map/TerrainDefs.tsx` (novo), `HexMap.tsx` | Cada bioma ganha um motivo (árvores, capim, ondas, dunas, rochas, cristais…) e duas tintas derivadas da cor do bioma. Um `<pattern>` por bioma em coordenadas do mundo, então a textura atravessa os hexágonos sem emenda. O polígono usa o padrão como preenchimento e como contorno de 1 px, o que tapa a fresta do antisserrilhado. |
| 2. Barra de status e barra inferior | `Cockpit.tsx`, `hunt-view.ts` (`healthText` ganha a razão) | Vida como barra; conexão como ponto; faixa de progresso; rótulos em maiúsculas espaçadas. |
| 3. Menu do hexágono | `SidePanels.tsx`, `ActivityPanels.tsx`, `view-model.ts`/`hunt-view.ts` (campos `target` e `time`, sem mudar `label`) | Linhas de comando agrupadas; linha de ocupação; Ações Ativas numa linha; uma notificação por vez. |
| 4. Inventário | `InventoryScreen.tsx`, `inventory-view.ts` | Grade de espaços; filtro e ordem em `<select>`; rótulos de Arma e Armadura. |
| 5. Prova | `ferramentas/celular.mjs` | Medir os cinco tamanhos, menu aberto e caçando; fotos. |

## Riscos

- **Desempenho do SVG.** Os padrões são definidos uma vez só (em `<defs>`), e cada hexágono só os referencia. O nível de detalhe do `MapViewport` continua.
- **WCAG 1.4.1.** Sem a sigla, o terreno não depende só da cor: cada família de bioma tem um motivo próprio. O nome do terreno está no nome acessível do hexágono e no título do menu.
- **Testes que procuram a sigla, os chips ou "Livre para agir."** Atualizados no mesmo incremento, com a nova expectativa escrita antes.
