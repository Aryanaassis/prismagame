# 002 — Mundo: 30 biomas e gerador procedural — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-07 · **Status:** APPROVED (direção do PO: DEC-21, DEC-22, DEC-24; "prossiga conforme sua lógica")
> **Fontes:** Manifesto Cap. I (o mapa como tela), Cap. II Art. 1 (`HexTiles`) e Art. 3 (coordenadas axiais, viewport), Cap. V (ferramentas do designer).
> **Origem:** arqueologia [`docs/study/arqueologia-01-prismma-game.md`](../../../docs/study/arqueologia-01-prismma-game.md) §3.1 (gerador semeado da tentativa anterior). Depende da spec 001.

## Contexto

Hoje o mundo tem 3 biomas, um por setor de 120° (`biomeIndexAt`), e raio 20 (1.261 hexes). O PO decidiu por 30 biomas (DEC-21) e por exigir embarcação na água (DEC-22). O gerador da tentativa anterior só produzia 14 biomas porque classificava ruído **bruto** com limiares absolutos, e o ruído se concentra perto de 0,5. Esta spec troca o mundo por um gerador procedural determinístico, **dirigido por dados**, em que cada limiar é uma **fração de área** e não um valor de ruído.

## User Stories

- **P1** — Como jogador, eu quero um mundo variado com 30 biomas coerentes (costas, cordilheiras, desertos quentes, tundras frias), para que explorar valha a pena.
- **P1** — Como jogador, eu quero saber que não posso entrar na água sem embarcação, para entender o limite do mundo antes de existirem barcos.
- **P1** — Como designer, eu quero ajustar a geração (semente, tamanho, proporções e regras de cada bioma) só editando conteúdo, sem mexer em código.
- **P2** — Como operador, eu quero que trocar o gerador nunca apague o mundo em silêncio: a regeneração é explícita, auditada e reposiciona quem ficaria em lugar inválido.
- **P2** — Como jogador, eu quero distinguir os 30 biomas no mapa sem depender só da cor.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Determinismo
  Given o mesmo conteúdo (semente, raio, parâmetros e regras)
  When o mundo é gerado duas vezes
  Then os dois mundos são idênticos hex a hex

Scenario: Todos os 30 biomas surgem
  Given o conteúdo padrão (semente e raio do alpha)
  When o mundo é gerado
  Then cada um dos 30 biomas ocupa ao menos 1 hex
  And a água (WATER + ARCHIPELAGO) ocupa entre 30% e 45% do mundo

Scenario: Bioma inalcançável é erro de conteúdo
  Given uma regra de classificação que nunca pode casar ou um bioma sem regra
  When o conteúdo é validado
  Then a validação falha citando o bioma

Scenario: Nascimento em terra
  Given o mundo gerado
  Then o hex de nascimento do modelo de personagem é de travessia LAND
  And se não for, o carregamento falha (fail-fast), nunca cria personagem na água

Scenario: Água exige embarcação (DEC-22)
  Given um personagem livre ao lado de um hex de travessia WATER
  When ele envia ACTION_START(MOVE) para esse hex
  Then a resposta é REJECTED(REQUIRES_VESSEL)
  And nenhum job é criado

Scenario: Mundo existente não é sobrescrito em silêncio
  Given um banco com hexes gerados por outra semente, raio ou versão do gerador (ou pelo gerador de setores)
  When o servidor carrega o conteúdo
  Then o carregamento falha com mensagem que indica o comando de regeneração
  And nenhum hex é alterado

Scenario: Regeneração explícita
  Given o operador executa regenerate-world --confirm
  Then numa única transação: os hexes são substituídos pelo novo mundo,
       jobs ativos (PENDING e RESOLVING) são cancelados e seus personagens liberados,
       personagens fora do mundo ou em hex WATER vão para o nascimento,
       e um registro de auditoria guarda semente, raio, versão e contagens
```

## Functional Requirements

| ID | Requisito | Prioridade |
|----|-----------|------------|
| FR-001 | 30 biomas no conteúdo (DEC-21), id `MAIÚSCULO_COM_SUBLINHADO`, nome pt-BR, travessia `LAND` ou `WATER`, estoque inicial de recursos | P1 |
| FR-002 | Gerador puro no domínio: `(parâmetros, semente) → hexes`, sem I/O e sem `Math.random` (RNG injetável) | P1 |
| FR-003 | Campos por hex: elevação (FBM com máscara de ilha), umidade, temperatura, estranheza e rio, cada um de ruído com semente própria | P1 |
| FR-004 | Cada campo é **normalizado por posto** (rank) para [0, 1]: um limiar `x` passa a significar "a fração `x` do mundo abaixo dele" | P1 |
| FR-005 | Classificação por **lista ordenada de regras** no conteúdo (`bioma` + intervalos por campo); a primeira que casa vence; a última regra não tem condição (padrão) | P1 |
| FR-006 | Validação de conteúdo: toda regra aponta para um bioma existente; todo bioma tem ao menos uma regra; intervalos dentro de [0, 1] e não vazios; exatamente uma regra padrão, no fim | P1 |
| FR-007 | Movimento para hex `WATER` → `REJECTED(REQUIRES_VESSEL)` até a spec de embarcações (DEC-22) | P1 |
| FR-008 | Metadados do mundo persistidos (`world_meta`: semente, raio, versão do gerador, data); o loader só insere num mundo vazio ou idêntico | P1 |
| FR-009 | CLI `regenerate-world --confirm`, transacional e auditada (cenário acima) | P2 |
| FR-010 | Adaptador em memória gera o mesmo mundo do PostgreSQL (mesma função de domínio) | P1 |
| FR-011 | Cliente `/play`: nome, cor e **sigla de 2 letras única** para os 30 biomas; contraste da seleção ≥ 3:1 sobre todas as cores (WCAG 1.4.11); terreno não depende só da cor (1.4.1) | P2 |
| FR-012 | Arte de bioma (DEC-24): as 7 imagens de IA entram em `public/biomes/` como placeholder, com mapa bioma → imagem; biomas sem imagem usam fallback | P2 |

## Success Criteria

- [x] SC-001: 30/30 biomas presentes no mundo padrão; água entre 30% e 45%
- [x] SC-002: determinismo provado (mesma semente → mesmo mundo; semente diferente → mundo diferente)
- [x] SC-003: geração do mundo padrão em < 1 s no Node 22 (medido)
- [x] SC-004: contrato de `GameStore`/loader verde em memória **e** PGlite, incluindo REQUIRES_VESSEL e a recusa de mundo divergente
- [x] SC-005: servidor mantém cobertura ≥ 95% linhas / ≥ 90% ramos; Gauntlet sem baseline em `server/`
- [x] SC-006: contraste medido para as 30 cores (relatório no teste)

## Key Entities (arquivos tocados)

| Entidade | Arquivo | O que muda |
|----------|---------|------------|
| Ruído e campos | `server/src/domain/world-noise.ts` | novo: ruído 2D semeado, FBM, normalização por posto |
| Gerador | `server/src/domain/world-gen.ts` | novo: campos → regras → bioma por hex |
| Conteúdo | `server/src/domain/game-content.ts`, `server/content/alpha.json` | biomas com travessia; bloco `world`; fim do "exatamente 3"; validação das regras |
| Movimento | `server/src/domain/movement.ts`, `application/start-move.ts` | rejeição `REQUIRES_VESSEL` |
| Persistência | `server/migrations/007_world_meta.sql`, `adapters/postgres/content-loader.ts`, `adapters/memory/seed-from-content.ts` | metadados; loader fail-fast; memória usa o gerador |
| Operação | `server/src/main/` (CLI) | `regenerate-world` |
| Cliente | `src/components/play/HexMap.tsx`, `src/lib/game-client/biomes.ts`, `public/biomes/*` | paleta, siglas, nomes, arte |

## Edge Cases

- [ ] Raio pequeno (testes): nem todos os biomas cabem. A presença dos 30 só é exigida para o conteúdo padrão; a validação de conteúdo verifica alcançabilidade lógica, não por amostra.
- [ ] Empates no posto (valores iguais): desempate estável pela ordem dos hexes, para manter o determinismo.
- [ ] Recurso esgotado e regeneração: regenerar repõe estoques (é um mundo novo). Por isso só acontece com `--confirm` e fica auditado.
- [ ] Personagem ocupado durante a regeneração: o job é cancelado (`CANCELLED`) e um evento `ACTION_CANCELLED` sai pelo outbox.
- [ ] Editor cartográfico (admin) pode pintar qualquer hex com qualquer bioma: o terreno precisa existir no conteúdo.

## Questões abertas ao PO (nenhum valor de jogo foi inventado)

| ID | Lacuna | Tratamento provisório |
|---|---|---|
| Q1 | Tamanho do mundo | raio 42 (5.419 hexes, ≈ os 5.400 da tentativa anterior), parâmetro de conteúdo |
| Q2 | `RIVER` e `MANGROVE` exigem embarcação? `FLOATING_ISLANDS` são alcançáveis como? | `RIVER`, `MANGROVE` e `FLOATING_ISLANDS` como `LAND`; só `WATER` e `ARCHIPELAGO` exigem embarcação |
| Q3 | Recursos de cada um dos 30 biomas (só existem madeira, pedra e frutas) | estoques provisórios com os 3 recursos atuais; biomas inóspitos com pouco ou nada |
| Q4 | Tempo de movimento por bioma (Q10 da spec 001: fixo) | **resolvida** pela DEC-29 e pela spec 003: `moveTimeMs` × custo do bioma |
| Q5 | Proporções e regras de cada bioma | tabela provisória no conteúdo, calibrada para água ≈ 38% (a referência) e os 30 presentes |
| Q6 | Arte dos outros 23 biomas | fallback de cor; sem imagem |

## Referências (// Ref:)

- `// Ref:` `docs/Manifesto … Capítulo II …txt` Art. 1 (HexTiles), Art. 3 (axial, viewport)
- `// Ref:` `.mom/memory/decisions.json` DEC-21, DEC-22, DEC-24
- `// Ref:` `Firebase_Arqueologia/src/lib/game-data.ts` (gerador original, só como inspiração; fora do git)
