# Handoff: roteiro para retomar o Prismma Eternal

> **Atualizado em:** 2026-12-18, depois das specs 079 (coleta contínua e itinerante), 080 (menu por categoria) 081 (movimentação coerente), 082 (diálogo em árvore) e 083 (Painel do Guardião e moderação), DEC-164 a DEC-168. O PO autorizou seguir sozinho o roteiro do estudo 28 §5 até o fim. Meta do PO em curso: eliminar as incoerências do jogo.
> **Para quem é:** qualquer pessoa ou agente que retome o trabalho, mesmo sem contexto. Siga as seções **na ordem**. Cada passo diz o comando, o que esperar e o que fazer se der errado.
> **Leia antes:** [`AGENTS.md`](../../AGENTS.md) (regras do projeto, que valem acima deste arquivo) e `.gaunlet/AGENTS.md`.

---

## 0. Regras de ouro (não quebre nenhuma)

1. **Pare e pergunte ao PO** (o dono do produto, o usuário) só quando a decisão for dele: gosto, prioridade, regra de jogo nova sem spec. No resto, decida, registre a decisão provisória (seção 5) e siga. A autonomia vem das DEC-65 e DEC-73 a DEC-76.
2. **TDD:** escreva o teste, veja-o **falhar**, depois escreva o código.
3. **Uma coisa de cada vez:** termine um passo (portões verdes) antes de começar o próximo.
4. **Nunca** versione `download.zip`, `Downloads/` nem `previas/`. **Nunca** mexa nas chaves Pixellab/Brave: quem as rotaciona é o PO.
5. **Nunca** escreva dados pessoais (e-mail, nomes de contas reais) em arquivos versionados: o repositório é público.
6. **Nunca** mexa em `D:\PRISMMA`, `_DEF` ou `_FIREBASE`: são outro projeto.
7. **Nunca** controle o personagem do PO ("Aventureira", `po@prismma.local`). Para testes ao vivo, use contas próprias de teste.
8. **Jogo:**
   - sem viagem instantânea: nada de fast-travel nem de portais de viagem (DEC-84); os portais de masmorra continuam (DEC-85);
   - no PC, as ações abrem num menu flutuante junto do mouse;
   - mecânicas de gênero podem; copiar um jogo existente (nomes, arte, textos), não.
9. **Desempenho:** features primeiro, mas meça antes e depois em todo caminho quente (DEC-79/80).
10. **Processos:** pare só os processos que você mesmo iniciou.
11. **Respostas ao PO:** em português, curtas e sem jargão.

---

## 1. Ritual de início (faça sempre, ~5 min)

**Atalho:** um comando faz todas as verificações abaixo e diz o que fazer em cada falha:

```bash
export PATH="$(cygpath "$LOCALAPPDATA")/Programs/node-portable/node-v22.23.5-win-x64:$PATH"
cd "/d/Prismma Game 2" && node ferramentas/handoff-check.mjs     # esperado: VEREDITO: PASS
```

Se der `FAIL`, resolva os itens marcados `FALHOU` antes de trabalhar. Os itens `AVISO` (cliente, janela) não impedem o trabalho, mas o PO quer o jogo aberto (seção 6.1).

**Verificação manual** (a mesma coisa, passo a passo), no **Git Bash**. A raiz do projeto é `D:\Prismma Game 2`.

```bash
# 1. Node portátil (não há Node global nem Docker na máquina)
export PATH="$(cygpath "$LOCALAPPDATA")/Programs/node-portable/node-v22.23.5-win-x64:$PATH"
node --version            # esperado: v22.x

# 2. Estado do git
cd "/d/Prismma Game 2"
git -c "safe.directory=D:/Prismma Game 2" status --short     # esperado: só "?? previas/" (e nada mais)
git -c "safe.directory=D:/Prismma Game 2" log --oneline -3   # esperado: o commit deste handoff no topo (ou mais novo)
git -c "safe.directory=D:/Prismma Game 2" stash list         # esperado: stash@{0}: On main: spec 022 I2 em andamento (recrutamento)

# 3. Servidor do jogo
curl -s -o /dev/null -w "%{http_code}\n" --max-time 5 http://127.0.0.1:8080/   # 404 = no ar; 000 = fora
```

**Se algo não bater:**
- **O `status` mostra arquivos modificados que você não conhece:** não apague nada; pergunte ao PO.
- **O servidor está fora:** suba-o (seção 6.2).
- **O banco não responde:** é o PostgreSQL 16 portátil, na porta 55432. Veja a memória do agente "PostgreSQL portátil" ou pergunte ao PO.

---

## 2. Onde estamos

- **Commits mais recentes:**
  - 2026-12-17: zoom sem parar o servidor (DEC-137), recusas com texto (DEC-138), eleição e ranking (DEC-139), commodities (spec 059, DEC-140), magia e terra do clã (spec 060), mercado vivo (spec 061), importação (spec 062);
  - `ee50b32`: portão de cobertura do servidor fechado (90,04% de ramos);
  - `6d7fbbc`: clã desfeito igual nos adaptadores (DEC-135);
  - `7f9a445`: terra do clã pela tesouraria (DEC-134) e teste do runtime;
  - `d35e36b`: pirâmide do mapa sem congelar o servidor (DEC-133);
  - `db23634`: custos e números do servidor no catálogo (DEC-132);
  - `ec7bbaa`: vida das faces do cerco vinda do catálogo; `7847bae`: mercado regional de verdade (DEC-131);
  - `0cabde0`: Torre de Controle visível e atacável (DEC-130);
  - `a56fcfe`: dono da terra visível (DEC-129);
  - `c63f6ec`: magia na transação do jogo (DEC-128);
  - `0420720`: relógio do mundo, exclusão de conta igual nos adaptadores, mercado P2P sem vendedor fantasma e arredondamento de moeda (spec 058, DEC-127);
  - `83ebb13`: cerco (spec 057, DEC-126);
  - `4e87102`: "Entrar no Mundo" leva ao /play e o objeto sob o personagem aparece no mapa; `460026e`: zoom planetário pelo atlas e barra de ação sem releitura antiga;
  - `e956a2a`: mundo planetário no PostgreSQL (spec 056, DEC-125);
  - `8dbb5d9`: carga coerente (spec 055, DEC-124);
  - `d98e5ea`: forja e fogueira (spec 054, DEC-123);
  - `e5fbfa0`: baú (spec 053, DEC-122);
  - `be88ac4`: portão (spec 052, DEC-121);
  - `103d60a`: regras de portão, baú, forja e cerco (DEC-120); `ef80691`: lacunas de conteúdo das construções (spec 051, DEC-119);
  - `0ab01a7`: valores do desmonte confirmados (DEC-118); `3dc8bf7`: defeitos de alta severidade das construções (spec 050, DEC-117);
  - `4b24645`: correções graves das construções (spec 049, DEC-116);
  - `696f466`: magia na caçada (DEC-115), scripts de carga e medição, auditoria;
  - `b889bd0`: nascimento validado no mundo planetário (DEC-114);
  - `7b2fbdd`/`cf93169`: mundo planetário, 1 m/hex com proporções ×400 (spec 048, DEC-113).
- **Portões atuais (2026-12-16):** cobertura do servidor de volta ao portão: linhas 96,8%, ramos 90,04%, funções 96,6% (com o PostgreSQL real; estava 93,5/84,4 e o CI vermelho); servidor 1.306 testes, cliente 606, Gauntlet PASS.
- **Portões anteriores (2026-12-14):**
  - suíte do servidor (spec 052): 1.242 testes verdes e 1 pulado **com** PostgreSQL real (com o jogo ao vivo no ar, rode `real-postgres.test.ts` à parte: em paralelo ele estoura o tempo e dá impasse); tsc 0 erros. Rode sempre por `npm test` (o `--experimental-vm-modules` é obrigatório para o PGlite; `npx jest` direto derruba as suítes de adaptador);
  - PostgreSQL real (2026-12-14): rodado com `TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/prismma_test` e **`--testTimeout=60000`** (sem ele, o preparo de cada teste passa dos 5 s nesta máquina e os impasses viram cascata);
  - suíte do cliente: 575/575 testes verdes, tsc 0 erros (2026-12-16);
  - Gauntlet: PASS (0 regressões);
  - ratchet de tipos (`ferramentas/tsc-baseline.json`): **0 erros** (zerado de 64);
  - `firebase` removido e código morto de `genkit` substituído por stubs locais.
- **Mundo ao vivo** (banco `prismma_live`):
  - mundo planetário (spec 048/056): `hex_tiles` guarda só o que mudou; o resto vem do atlas (regenerado em 2026-12-16, de 2.310.122 para 0 hexágonos gravados);
  - nascimento em (20, 16); Mercador da Orla em (20, 18); Mercador da Serra em (70, 18);
  - conta de teste fixa para a janela visível: `viajante@prismma.local` / `SenhaTeste123!` (personagem `Viajante`); em 2026-12-14 o banco `prismma_live` tinha sumido e foi recriado vazio, com a conta criada de novo;
  - o PostgreSQL portátil certo é o do projeto: `.pgportable/bin/pg_ctl.exe -D .pgportable/data -o "-p 55432" -l .pgportable/pg.log start` (a cópia em `%TEMP%\pgportable` é outra pasta de dados, sem o `prismma_live`).

| Spec | Estado |
|---|---|
| [022 clãs como alianças](../specs/022-clas-alianca/tasks.md) | ✅ concluída (I1–I6) |
| [023 commodities regionais](../specs/023-commodities-regionais/spec.md) | ✅ concluída (DEC-89: 12 commodities por bioma, mercados locais, imposto de importação) |
| [024 geografia](../specs/024-geografia-logica/spec.md) · [025 placas](../specs/025-placas-tectonicas/spec.md) | ✅ concluídas |
| [019 carga realista](../specs/019-carga-realista/spec.md) | ✅ concluída (degraus 100/200/400 medidos; índice espacial de viewport aplicado) |
| [026 lagos](../specs/026-lagos/spec.md) | ✅ concluída (bioma `LAKE`, `geo-v6-lakes`, contraste WCAG no cliente) |
| [027 transporte](../specs/027-transporte-montarias/spec.md) | ✅ concluída (DEC-90: Mula, Cavalo e Carroça; carga e velocidade sem teleporte) |
| [028 cockpit desktop](../specs/028-cockpit-desktop/spec.md) | ✅ concluída (DEC-91: mapa 100% full-bleed no desktop, HUD flutuante medieval, atalhos e tooltip de hover) |
| [029 PvP Lei da Espada](../specs/029-pvp-lei-da-espada/spec.md) | ✅ concluída (Fase III-1, DEC-92: PvP direto 2 s, Protocolo de Prioridade 50%, Santuário, proteção de novato e saque de 10% pelo livro-razão) |
| [030 Posse de Hexágono](../specs/030-posse-de-hexagono/spec.md) | ✅ concluída (Fase III-2, DEC-93: reivindicar/abandonar hexágono, proteção de construção e imposto semanal canônico do Manifesto IV 3.2) |
| [031 Guerra de Clãs](../specs/031-guerra-de-clas/spec.md) | ✅ concluída (Fase III-3, DEC-94: declaração 50k, 24 h warmup, 7 d ativa, Torres de Controle e trégua de 30 d) |
| [032 Cidades e Prefeito](../specs/032-cidades-prefeito/spec.md) | ✅ concluída (Fase III-4, DEC-95: fundação, eleição mensal 1 voto/conta, impostos 0–25% e Santuário pelo Prefeito) |
| [033 Mercado P2P](../specs/033-mercado-jogadores/spec.md) | ✅ concluída (Fase III-5, DEC-96: ordens locais por cidade sem teleporte, custódia de itens e taxa do Prefeito) |
| [034 Social e Chat](../specs/034-social-chat/spec.md) | ✅ concluída (Fase III-6, DEC-97: chat regional e de clã, retenção 100 msgs, anti-flood 2 s e aba Social ativa) |
| [035 Jornada Inaugural](../specs/035-jornada-inaugural/spec.md) | ✅ concluída (Fase III-7, DEC-98: 5 marcos orgânicos, pulsos de atenção no DesktopDock e guia dispensável) |
| [036 Telas de Mundo](../specs/036-telas-mundo-ui/spec.md) | ✅ concluída (Fase III-8, DEC-99: abas Cidades e Mercado no Social, aba Guerra no Clã) |
| [037 Escala do Servidor](../specs/037-escala-servidor/spec.md) | ✅ concluída (Fase III-9, DEC-100: cache de sessão, viewport unificado com prepared statement, PG_POOL_MAX e medição antes × depois até 400 jog.) |
| [038 Servidor Universal](../specs/038-servidor-universal/spec.md) | ✅ concluída (DEC-101: barramento Local/IPC/Redis, pg_try_advisory_lock, SERVER_ROLE all/api/worker, réplica DATABASE_READ_URL, cache de catálogo e launcher cluster.ts multi-core) |
| [039 Overhaul UI/VFX/QoL](../specs/039-overhaul-ui-vfx-qol/spec.md) | ✅ concluída (DEC-102: mapa 60 fps memoizado, useNow condicional, deslizamento GPU + linha de rota, VFX flutuantes, atalho C e seletores por nome) |
| [040 Mapa Canvas 60 FPS](../specs/040-mapa-canvas-60fps/spec.md) | ✅ concluída (DEC-103: motor HTML5 Canvas 2D HiDPI com camada estática pré-assada, 0 nós SVG, 0 re-renders no arrasto e 0,188 ms/movimento) |
| [041 Movimentação Contínua](../specs/041-movimentacao-continua/spec.md) | ✅ concluída (DEC-104: walkPath real do A*, interpolação linear 60 FPS sem frear entre passos, câmera follow exponencial, Path Trace HoMM e clique direito para andar) |
| [042 Fauna Viva](../specs/042-fauna-viva/spec.md) | ✅ concluída (DEC-105: bestiário de 14 espécies Tiers 1–6, simulador em memória por região ativa com 0 escritas/passo e renderização 60 FPS no Canvas 2D) |
| [043 Biomas Reais da Terra](../specs/043-biomas-reais-terra/spec.md) | ✅ concluída (DEC-106: 10 biomas fantásticos substituídos por biomas reais da Terra em `alpha.json`, paleta WCAG e texturas do Canvas) |
| [044 Mapa Rasterizado + LoD 3 px](../specs/044-mapa-rasterizado-lod/spec.md) | ✅ concluída (DEC-107: pirâmide PNG `z=0..3` estilo Dynmap/Pl3xmap com relevo, zoom infinito com troca em 3 px/hex e camada clicável no Canvas) |
| [045 Construção Modular](../specs/045-construcao-modular/spec.md) | ✅ concluída (DEC-108: bitmasks de 6 bits `1..63` para pisos parciais e paredes por face, colisão direcional no A*, `HexShapePicker` e renderização Canvas 2D) |
| [046 Sistema de Magias](../specs/046-sistema-magias/spec.md) | ✅ concluída (DEC-110: grimórios por bioma, tomos, supremas e dreno vital; DEC-115: magia na caçada com custo vital e fragmento) |
| [047 Alinhamento à lore](../specs/047-alinhamento-lore/spec.md) | ✅ concluída (DEC-111 lore canônica; DEC-112 conteúdo alinhado) |
| [048 Mundo em escala da Terra](../specs/048-mundo-escala-terra/spec.md) | ✅ concluída (DEC-113: 1 m/hex com biomas e rios ×400, atlas planetário e delta esparso; DEC-114: nascimento validado) |
| [049 Correções graves das construções](../specs/049-construcao-p0/spec.md) | ✅ concluída (DEC-116: P0 do Estudo 25 e A-03; desmonte com valores confirmados pelo PO, DEC-118) |
| [050 Defeitos de alta severidade das construções](../specs/050-construcao-p1/spec.md) | ✅ concluída (DEC-117: A-01, A-02, A-04 e A-05.1 do Estudo 25; Fase 2 concluída) |
| [051 Lacunas de conteúdo das construções](../specs/051-construcao-p2/spec.md) | ✅ concluída (DEC-119: parede e piso de pedra, prévia da obra no mapa, menu da masmorra; regras de portão, baú, forja e cerco decididas na DEC-120) |
| [052 Portão](../specs/052-portao/spec.md) | ✅ concluída (DEC-121: camada de faces própria, só em hexágono com dono) |
| [053 Baú](../specs/053-bau/spec.md) | ✅ concluída (DEC-122: mesmas chaves do portão, 100 kg, desmonte só vazio) |
| [054 Forja e fogueira](../specs/054-forja/spec.md) | ✅ concluída (DEC-123: estação na receita; lingote de cobre e carne assada) |
| [055 Carga coerente](../specs/055-carga-coerente/spec.md) | ✅ concluída (DEC-124: base mais transporte em toda ação) |
| [056 Mundo planetário no PostgreSQL](../specs/056-mundo-planetario-pg/spec.md) | ✅ concluída (DEC-125: atlas mais delta esparso nos dois adaptadores; `prismma_live` regenerado) |
| [057 Cerco](../specs/057-cerco/spec.md) | ✅ concluída (DEC-126: paredes e portões com vida, golpe só em guerra ativa, reparo pelo dono; Q1 e Q2 com o PO) |
| [058 Relógio do mundo](../specs/058-relogio-do-mundo/spec.md) | ✅ concluída (DEC-127: guerras, eleições e imposto da terra rodam sozinhos) |
| [059 Commodities](../specs/059-fontes-das-commodities/spec.md) | ✅ concluída (DEC-140: fonte no bioma de origem, receitas e compra nos dois Relicários) |
| [060 Magia e terra do clã](../specs/060-magia-e-terra-jogaveis/spec.md) | ✅ concluída (DEC-141: magia na caçada pela tela, drenos que valem, terra para o clã) |
| [061 Mercado vivo](../specs/061-mercado-vivo/spec.md) | ✅ concluída (DEC-142: o preço da commodity reage ao volume) |
| [062 Imposto de importação](../specs/062-imposto-de-importacao/spec.md) | ✅ concluída (DEC-143: taxa do Prefeito sobre commodity de fora) |
| [063 A pedra que volta](../specs/063-pedra-que-volta/spec.md) | ✅ concluída (DEC-146: Pedra da superfície volta em 180 dias; a obra limpa o cascalho) |
| [064 Clareiras](../specs/064-clareiras/spec.md) | ✅ concluída (DEC-147: a obra limpa o toco; a natureza retoma o chão desmontado) |
| [065 Imposto justo](../specs/065-imposto-justo/spec.md) | ✅ concluída (DEC-148: valor real de recursos e melhorias) |
| [066 Ritos da cidade e da guerra](../specs/066-ritos-da-cidade-e-da-guerra/spec.md) | ✅ concluída (DEC-149: Câmara Municipal, Prefeito eleito, despojos, auditoria) |
| [067 Leilão de terra](../specs/067-leilao-de-terra/spec.md) | ✅ concluída (DEC-150: leilão de 24 h em zona segura) |
| [068 Lavoura](../specs/068-lavoura/spec.md) | ✅ concluída (DEC-153: trigo, batata e arroz por solo) |
| [069 Comer](../specs/069-comer/spec.md) | ✅ concluída (DEC-154: comida cura e acelera o trabalho) |
| [070 Embarcações](../specs/070-embarcacoes/spec.md) | ✅ concluída (DEC-155: barco com dono, porão e melhorias; migração 055) |
| [071 Viagem longa](../specs/071-viagem-longa/spec.md) | ✅ concluída (DEC-156: destino a qualquer distância, em trechos; 20 s para reconectar) |
| [072 Pesca e biomas vazios](../specs/072-pesca-e-biomas-vazios/spec.md) | ✅ concluída (DEC-157: cardumes, sal, caça em toda terra; conteúdo que só acrescenta entra sem regenerar o mundo) |
| [073 Vigor e mana](../specs/073-vigor-e-mana/spec.md) | ✅ concluída (DEC-158: vigor para correr, mana paga até metade do preço em vida; migração 056) |
| [074 Mouse que age](../specs/074-mouse-que-age/spec.md) | ✅ concluída (DEC-159: cursor da ação, clique esquerdo age, direito abre menu de ícones) |
| [075 Itens visuais](../specs/075-itens-visuais/spec.md) | ✅ concluída (DEC-160: grade com desenhos, equipamento no servidor, janelas de baú, porão e mercador; migração 057) |
| [076 Correio e amigos](../specs/076-correio-e-amigos/spec.md) | ✅ concluída (DEC-161: carta só de texto, amigos, bloqueio silencioso; migração 058) |
| [077 Contratos do Relicário](../specs/077-contratos-do-relicario/spec.md) | ✅ concluída (DEC-162: encomendas de commodity de fora, pagas com moeda nova, edital público; migração 059) |
| [078 Construtor de missões](../specs/078-construtor-de-missoes/spec.md) | ✅ concluída (DEC-163: missão como dado no `/editor`, gatilho, condições, objetivos FETCH/KILL/REACH/TALK e recompensas; migração 060) |
| [079 Coleta contínua](../specs/079-coleta-continua/spec.md) | ✅ concluída (DEC-164: um golpe, até acabar ou itinerante, botão e tecla F; a itinerante paga 25 de vigor por troca; migração 061) |
| [080 Menu por categoria](../specs/080-menu-por-categoria/spec.md) | ✅ concluída (DEC-165: uma categoria por vez, sempre inteiro na tela; Construir por tipo, com o que falta) |
| [081 Movimentação coerente](../specs/081-movimentacao-coerente/spec.md) | ✅ concluída (DEC-166: hora do servidor no cliente, andar interrompe a coleta, passo de barco marcado no caminho) |
| [082 Diálogo em árvore](../specs/082-dialogo-em-arvore/spec.md) | ✅ concluída (DEC-167: conversas dos Relicários como dado, editor em árvore, CHECK_SKILL, GIVE_ITEM uma vez, START_QUEST; migração 062) |
| [083 Guardião e moderação](../specs/083-guardiao-e-moderacao/spec.md) | ✅ concluída (DEC-168: painel com métricas, balança e alertas; MUTE, FREEZE, JAIL, SUMMON, desconectar e banir com confirmação dupla; denúncias; migração 063) |

---

## 3. Fila de trabalho (faça nesta ordem)

| # | Tarefa | Seção |
|---|---|---|
| 1 | ~~Terminar a spec 022 **I2** (recrutamento, página pública, texto interno)~~ ✅ | **[runbook-022-i2.md](runbook-022-i2.md)** |
| 2 | ~~Destravar a prova ao vivo dos clãs (a conta de teste não tem moedas)~~ ✅ | 4.2 |
| 3 | ~~Spec 022 **I3**: circulares~~ ✅ | 4.3 |
| 4 | ~~Spec 022 **I4**: tesouraria e manutenção~~ ✅ | 4.3 |
| 5 | ~~Spec 022 **I5**: diplomacia e o clã no mapa~~ ✅ | 4.3 |
| 6 | ~~Spec 022 **I6**: pontos e ranking~~ ✅ | 4.3 |
| 7 | ~~Spec 023: commodities regionais e mercados locais~~ ✅ | 4.4 |
| 8 | ~~Retomar a spec 019 (otimização)~~ ✅ | 4.5 |
| 9 | ~~II-5: Dívida declarada do cliente (tipagem 64 → 0, remover `firebase`/`genkit`)~~ ✅ | 7.2 |
| 10 | ~~II-6: Spec 026 — Lagos como bioma (`LAKE`, `geo-v6-lakes`)~~ ✅ | 7.2 |
| 11 | ~~II-3: Spec 027 — Transporte (montarias e veículos sem teleporte)~~ ✅ | 7.2 |
| 12 | ~~II-7, II-8, II-10 (parte do agente): relatório de prontidão e script `reset-characters.ts`~~ ✅ | 7.2 |
| 13 em diante | **Portão II → III:** aguarda revisão do PO (II-7 a II-10) ou abertura da Fase III (7.3) | **7** |

**Fim de cada tarefa:**
1. Marque o `[x]` em `.specify/specs/022-clas-alianca/tasks.md`.
2. Registre no diário (seção 5).
3. Faça o commit e o push (seção 6.4).
4. Atualize este handoff: seção 2 e fila.

---

## 4. Passo a passo

### 4.1 Spec 022 I2: recrutamento, página pública, texto interno

> **Use o [runbook-022-i2.md](runbook-022-i2.md).** Ele traz o código de cada camada, os testes prontos, o que conferir e o que fazer em cada falha. O resumo abaixo é só o mapa.

**Objetivo**, pelas seções Escopo 2 e 3 de [`spec.md`](../specs/022-clas-alianca/spec.md):
- o clã fica aberto ou fechado para candidaturas;
- um personagem sem clã manda **uma** candidatura (texto de até 200 caracteres);
- quem tem a permissão `ACCEPT_APPLICATIONS` aceita ou recusa;
- qualquer um vê a página pública do clã;
- só os membros leem o texto interno.

**Modelo a copiar:** o fluxo de **convite** da spec 021/022 I1 já faz quase o mesmo, em cada camada. Para cada passo abaixo, abra o arquivo, ache a função de convite citada e escreva a de candidatura do mesmo jeito.

#### Passo 1: restaurar o trabalho guardado

```bash
cd "/d/Prismma Game 2"
git -c "safe.directory=D:/Prismma Game 2" stash pop
```

O stash devolve 3 arquivos modificados e 1 arquivo novo:
- `server/src/domain/clan.ts`:
  - rejeições novas: `CLAN_NOT_FOUND`, `RECRUITMENT_CLOSED`, `ALREADY_APPLIED` e `NO_APPLICATION`;
  - `APPLICATION_MAX = 200`.
- `server/src/adapters/http/errors.ts`: `ALREADY_APPLIED` responde 409 e `CLAN_NOT_FOUND` responde 404.
- `server/src/application/clan-ports.ts`:
  - tipos: `ClanTexts`, `ClanApplication`, `ClanPublic`, `CLAN_PAGE_SIZE = 20`;
  - novos métodos do `ClanStore`: `setRecruiting`, `putApplication`, `takeApplication` e `dropApplicationOf`;
  - campos novos: em `LockedClan`, `recruiting`; em `ClanView`, `recruiting`, `internalText` e `applications`; em `ClanScreen`, `application`;
  - novos métodos de `ClanQueries`: `publicClan` e `listClans`.
- `server/migrations/028_clan_recruitment.sql`, arquivo novo:
  - colunas `clans.recruiting` e `clans.internal_text`;
  - tabela `clan_applications`, com a chave no personagem (uma candidatura por personagem).

Leia esses 4 arquivos inteiros antes de continuar.

**Se o `stash pop` der conflito:** pare, rode `git stash list` para confirmar que o stash continua lá (um pop com conflito não apaga o stash) e peça ajuda ao PO.

**Depois do stash pop, a compilação vai quebrar:** os adaptadores ainda não implementam os métodos novos. É esperado, e os passos 2 a 5 consertam isso.

#### Passo 2: adaptador em memória

Arquivo: `server/src/adapters/memory/memory-clans.ts`. O modelo é `putInvite` e `takeInvite` (por volta da linha 104).

1. No `MemoryState`, crie `clanApplications: Record<string, ClanApplicationRow>`, com o id do personagem como chave. Inicialize o campo onde `clanInvites` é inicializado: procure `clanInvites` em `memory-store.ts`.
2. Implemente `putApplication`, que devolve `'ALREADY_APPLIED'` se a chave já existe. Implemente também `takeApplication`, `dropApplicationOf` e `setRecruiting`.
3. Em `lockClan`, devolva `recruiting`. Em `clanScreen`, preencha `recruiting`, `internalText` e `applications` (das mais antigas para as mais novas). Para quem não tem clã, preencha `application`.
4. Implemente `publicClan` e `listClans`: os que recrutam primeiro, depois por número de membros (decrescente) e pelo nome. Ligue as duas em `memory-queries.ts`, do mesmo jeito que `clanScreen`.
5. Ao **entrar** num clã, a candidatura do personagem tem de sumir. Faça como os convites: procure onde `dropInvitesOf` é chamado.
6. Ao **desfazer** o clã, as candidaturas para ele também somem. Procure o `delete state.clanInvites[...]` (por volta da linha 72).

#### Passo 3: adaptador PostgreSQL

Arquivo: `server/src/adapters/postgres/pg-clan-store.ts`. Os modelos são `putInvite` (linha 77) e `clanScreen` (linha 113).
- **`putApplication`:** `INSERT ... ON CONFLICT DO NOTHING RETURNING`. Sem linha devolvida, responda `'ALREADY_APPLIED'`.
- **Ligações:** ligue os métodos novos em `pg-game-store.ts` e as consultas em `pg-game-queries.ts`, do mesmo jeito que `clanScreen`.
- **Migração:** a 028 roda sozinha ao subir o servidor ou os testes. Confirme que o runner pega os arquivos por número: veja como a `027_clan_ranks.sql` foi aplicada.

#### Passo 4: testes de contrato

Os testes de contrato rodam nos **dois** adaptadores, memória e PGlite.
- **Em `server/test/contract/game-store.contract.ts`**, no bloco `describe('Clãs (specs 021 e 022)'` (linha 589), copie o teste `'convites: um por clã e personagem…'` (linha 609) e crie `'candidaturas: uma por personagem; tirar diz se existia; entrar num clã apaga a candidatura'`.
- **Em `server/test/contract/game-queries.contract.ts`**, teste:
  - `publicClan`: o que existe e o `null`;
  - `listClans`: a ordem e a paginação de 20;
  - `clanScreen`: com candidaturas e com `application`.

Rode:

```bash
cd "/d/Prismma Game 2/server"
npm test -- test/contract
```

Os testes novos passam nos dois adaptadores.

#### Passo 5: casos de uso

Arquivo: `server/src/application/clans.ts`. O modelo é `inviteToClan` e `answerInvite`, nas linhas 97 e 126. Use sempre o helper `run(deps, input, ...)`: ele dá a transação, os eventos `CLAN_CHANGED` e a trilha.

| Caso de uso | Regras e recusas, nesta ordem |
|---|---|
| `applyToClan(actor, {clanId, message})` | já em clã → `ALREADY_IN_CLAN`; clã não existe → `CLAN_NOT_FOUND`; fechado → `RECRUITMENT_CLOSED`; texto vazio ou com mais de 200 caracteres → recusa de texto (use a mesma de `editClanTexts`); já tem candidatura → `ALREADY_APPLIED` |
| `withdrawApplication(actor)` | sem candidatura → `NO_APPLICATION` |
| `answerApplication(actor, {characterId, accept})` | sem `ACCEPT_APPLICATIONS` → `NOT_ALLOWED`; sem a candidatura → `NO_APPLICATION`. Se aceitar, entra no **rank padrão**, os convites e as candidaturas dele somem, e quem se candidatou é avisado |
| `setRecruitment(actor, {open})` | só com a permissão `EDIT_TEXTS` |
| `editClanTexts` (já existe) | aceita `internalText`, com a mesma permissão e o mesmo tamanho da descrição |

**Decisão provisória:** "abrir/fechar" usa `EDIT_TEXTS`. Registre-a na DEC nova (seção 5).

**Testes:** em `server/test/application/clan-flow.test.ts`, copie o estilo do teste da linha 149, "spec 022: o Líder cria o rank Recrutador…". Cubra:
- o cenário "Rank com permissão fina" da spec: o Recrutador aceita a candidatura e não consegue expulsar;
- o cenário "Candidatura em clã fechado": a recusa é `RECRUITMENT_CLOSED`;
- cada recusa da tabela acima.

#### Passo 6: rotas HTTP

Arquivo: `server/src/adapters/http/clan-routes.ts`.
- **Comandos:** use o helper da linha 58, que monta `POST /v1/characters/:characterId/clan/<path>`. Rotas novas: `apply`, `withdraw`, `application` (para responder) e `recruitment`.
- **Leitura pública**, sem ser dono do personagem, mas autenticado como as outras:
  - `GET /v1/clans/:clanId`: 404 se não existe;
  - `GET /v1/clans?page=0`.
- **Teste:** em `server/test/adapters/http-api.test.ts`, perto da linha 630, use os helpers `clan(...)` e `screen(...)`. Faça um fluxo completo: abrir o clã, candidatar-se, ver a candidatura, aceitar e ver o novo membro. Inclua os códigos 404, 409 e 422.

#### Passo 7: cliente (Next.js, na raiz)

| Arquivo | O que fazer |
|---|---|
| `src/lib/game-client/protocol.ts` (linha 344) | espelhar os campos novos de `ClanScreen`/`ClanView` e `ClanPublic` |
| `src/lib/game-client/api.ts` (linha 100) | `publicClan(id)` e `listClans(page)`; os comandos já passam por `clanAction` |
| `src/lib/game-client/clan-view.ts` | o rótulo das ações e o texto do diário (`CLAN_CHANGE_TEXT`) para candidatura |
| `src/components/play/ClanScreen.tsx` | aba **Candidaturas** (lista, com Aceitar e Recusar no menu flutuante `FloatingMenu`); o interruptor Aberto/Fechado; o campo do texto interno; sem clã, a lista de clãs e o botão "Candidatar-se" |
| Testes em `src/components/play/__tests__/ClanScreen.test.tsx` e `src/lib/game-client/__tests__/clan-view.test.ts` | cobrir o que for novo |

#### Passo 8: portões

Feche os passos 1 a 7 antes de começar este. Todos os portões têm de dar verde.

```bash
# servidor
cd "/d/Prismma Game 2/server"
node ../node_modules/typescript/bin/tsc -p tsconfig.json --noEmit
TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/prismma_test npm run test:coverage -- --maxWorkers=2
#   esperado: 0 falhas; linhas ≥ 95% e ramos ≥ 90% (estavam em 99,71 / 93,52)

# raiz
cd "/d/Prismma Game 2"
npx jest src/components/play src/lib/game-client     # testes do cliente
node ferramentas/gauntlet.mjs --tudo                  # esperado: VEREDITO: PASS
node ferramentas/tsc-ratchet.mjs                      # esperado: 64 (não pode subir)
node ferramentas/validate.mjs                         # esperado: VEREDITO: PASS
npx next build                                        # esperado: build sem erro
```

**Se o Gauntlet reprovar:** função com mais de 50 linhas, complexidade acima de 12 ou aninhamento acima de 5. Quebre a função em funções menores; não mexa no baseline.

#### Passo 9: prova ao vivo

1. Rebuilde o servidor e reinicie-o (seção 6.2). A migração 028 roda ao subir.
2. Com **duas contas de teste** (nunca a do PO): uma funda o clã e o abre; a outra se candidata; a primeira aceita.
3. Tire a foto da janela (seção 6.3).
4. **Se não houver moedas para fundar o clã:** faça a seção 4.2 antes.

**Pronto quando:**
- os portões estão verdes;
- a prova ao vivo foi feita, ou a pendência foi registrada;
- `tasks.md` está com `[x] I2`;
- o diário foi atualizado;
- o commit `feat(clas): recrutamento, página pública e texto interno (spec 022 I2)` foi enviado.

### 4.2 Destravar a prova ao vivo dos clãs

- **Problema:** fundar um clã custa 100 moedas. A conta de teste `teste-cla` tem 0, porque perde as caçadas.
- **Onde se ganha moeda:** só vendendo ao Mercador da Orla (`server/content/alpha.json`, `economy.merchants`):
  - pele de javali: 12;
  - pelego de lobo: 20;
  - seda de aranha: 3;
  - carne crua: 2.
- **Caminho recomendado:** um comando só de desenvolvimento, `server/src/main/grant-coins.ts`, no modelo de `grant-role.ts`.
  - Ele credita moedas **pelo livro-razão** (spec 020), com motivo próprio (ex.: `DEV_GRANT`) e registro na trilha. Assim a conservação da moeda continua valendo.
  - Teste que ele recusa rodar sem `--confirm` e que o livro-razão fecha.
  - Registre uma DEC provisória: "moeda de desenvolvimento, só por CLI do operador".
- **Alternativa sem código novo:** equipar a conta de teste (lança e gibão de couro) e caçar coelhos ou javalis perto do nascimento. É lento e incerto.

### 4.3 Spec 022 I3 a I6

Para **cada** incremento, use o mesmo roteiro da 4.1:
1. Leia a parte da spec (Escopo, Acceptance Scenarios, FR e SC).
2. Faça a migração nova, com o próximo número livre em `server/migrations/`.
3. Escreva o domínio puro, com testes.
4. Escreva os adaptadores de memória e PostgreSQL, com contrato.
5. Escreva os casos de uso, as rotas e o cliente.
6. Rode os portões e faça a prova ao vivo.

| Incremento | Escopo na spec | Atenção especial |
|---|---|---|
| I3 Circulares | Escopo 4 | guardar as 50 últimas; permissão `CIRCULAR`; aparece no diário |
| I4 Tesouraria | Escopo 8 | **todo** movimento pelo livro-razão; SC-003: teste de propriedade com 2.000 movimentos sorteados; atraso → recusa `CLAN_IN_ARREARS`; a manutenção roda num processo do servidor (`server/src/main/periodic.ts`), idempotente por semana |
| I5 Diplomacia e mapa | Escopo 5 e 6; FR-006 | Aliança e Pacto (propõe e aceita), Hostil (um lado só); a tag e a cor da relação no viewport de cada personagem visível |
| I6 Pontos e ranking | Escopo 7; FR-004; SC-004 | processo a cada 10 min; **medir** 10.000 personagens em menos de 1 s no PostgreSQL nativo e registrar o número |

Ao fechar o I6, marque os SC-001 a SC-006 da spec 022, mude o Status para concluída e atualize a lista de specs em `AGENTS.md`, seção 7.

### 4.4 Spec 023: commodities regionais

**Não implemente** antes de o PO responder às perguntas abertas da spec. Se ele não tiver respondido:
1. mande as perguntas a ele, curtas e numeradas;
2. siga para a 4.5.

### 4.5 Spec 019: otimização

Retome pelo `tasks.md` da spec 019. A regra da DEC-79:
1. medir com carga realista;
2. otimizar em TypeScript;
3. portar só os trechos quentes provados;
4. reescrever só se o orçamento continuar estourado por CPU.

Registre sempre as medidas de antes e de depois.

---

## 5. Registrar decisões e o diário

- **Decisão:** acrescente uma entrada **no fim** de `.mom/memory/decisions.json`. O arquivo só recebe acréscimos (append-only).
  - A próxima decisão é a **DEC-155**.
  - Campos: `id`, `date` (AAAA-MM-DD), `title`, `choice` e `rationale`, em português e sem acentos, como as anteriores.
  - Use uma decisão para tudo o que você decidir no lugar do PO.
- **Diário:** acrescente no fim de `.specify/wiki/log.md` uma seção `## AAAA-MM-DD — <assunto>`, com 2 a 4 tópicos: o que mudou, o que foi medido e o que ficou pendente.
- **Specs:** spec nova vai em `.specify/specs/NNN-nome/spec.md`, com as seções obrigatórias User Stories, Acceptance Scenarios e Functional Requirements. O `node ferramentas/validate.mjs` confere a estrutura.

---

## 6. Operação

### 6.1 Processos que ficam rodando

O PO quer o jogo **sempre aberto e logado**, para acompanhar as mudanças.

| O quê | Porta | Como subir (Git Bash, com o Node portátil no PATH) |
|---|---|---|
| Servidor do jogo | 8080 | seção 6.2 |
| Cliente (Next) | 9002 | na raiz: `node node_modules/next/dist/bin/next dev -p 9002`, em segundo plano |
| Janela visível do jogo | 9444 (controle) | na raiz: `node ferramentas/celular.mjs --largura 1280 --altura 800`, em segundo plano |

### 6.2 Parar e subir o servidor do jogo

```bash
S="<uma pasta temporária sua>"        # ex.: a pasta de rascunho da sessão
cd "/d/Prismma Game 2/server"

# parar: cria o arquivo de parada e espera a porta cair
touch "$S/live-stop"

# rebuild (sempre depois de mudar o servidor)
rm -rf dist && node ../node_modules/typescript/bin/tsc -p tsconfig.build.json

# subir (em segundo plano)
rm -f "$S/live-stop"
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/prismma_live PORT=8080 \
  MEASURE_STOP_FILE="$(cygpath -w "$S/live-stop")" \
  node --max-old-space-size=4096 scripts/serve-measure.mjs > "$S/live-server.log" 2>&1
```

Confira com `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/`: a resposta esperada é **404**, que significa servidor no ar.

### 6.3 Foto da janela do jogo

```bash
curl -s -X POST http://127.0.0.1:9444/foto --data '{"arquivo":"C:/caminho/absoluto/foto.png"}'
```

**Atenção:** no fim da última sessão o `/foto` **travava** sem responder.
1. Se travar de novo, pare o processo da janela (só se foi você quem o iniciou).
2. Suba-o de novo (6.1) e faça login com uma conta de teste.
3. Avise o PO, porque isso fecha a janela que ele vê.

### 6.4 Commit e push

- **Autor:** o mesmo dos commits anteriores do projeto. O comando abaixo o copia do último commit (`$(git log -1 --format=%an)` e `%ae`), sem você digitar nada. Não escreva o e-mail em nenhum arquivo do repositório.
- **Mensagem:** em português, no padrão Conventional Commits, terminada pela linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Comandos:**

```bash
cd "/d/Prismma Game 2"
git -c "safe.directory=D:/Prismma Game 2" add <arquivos específicos>     # nunca "git add -A": previas/ não entra
git -c "safe.directory=D:/Prismma Game 2" \
    -c user.name="$(git -c "safe.directory=D:/Prismma Game 2" log -1 --format=%an)" \
    -c user.email="$(git -c "safe.directory=D:/Prismma Game 2" log -1 --format=%ae)" \
    commit -F <arquivo-com-a-mensagem>
timeout 120 git -c "safe.directory=D:/Prismma Game 2" -c credential.interactive=never push origin main
```

O push direto na `main` está autorizado pelo PO.

### 6.5 Mundo: regenerar e ver a prévia

- **Prévia em PNG** (não muda nada no jogo):
  ```bash
  cd "/d/Prismma Game 2/server"
  node scripts/world-preview.mjs --out "../previas/<nome>.png" [--crop q,r,raio --scale 4]
  ```
- **Regenerar o mundo ao vivo:** leva ~4 min e apaga o mundo atual (a DEC-85 permite, porque estamos em desenvolvimento).
  1. Pare o servidor.
  2. Rode:
     ```bash
     DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/prismma_live node --max-old-space-size=6144 dist/main/regenerate-world.js --confirm --operator <quem>
     ```
  3. Suba o servidor de novo.
- **Ao mudar o gerador ou `alpha.json`**, o nascimento pode deixar de ser floresta. O teste `game-content.test.ts` acusa isso. Escolha um hex de FLORESTA com árvores e pedras por perto e ponha o mercador 2 hexes ao lado.

### 6.6 Pendências conhecidas do mundo (spec 025)

Nenhuma é urgente:
- **Calibração da capacidade (DEC-37/39/40):** abandonada pelo PO (DEC-145, [estudo 26](../../docs/study/26-capacidade-no-mundo-planetario.md)). Não implemente.
- **Auditoria do Manifesto:** o [estudo 28](../../docs/study/28-auditoria-do-manifesto.md) lista o que foi corrigido, o que confere e o que ainda falta construir. O PO respondeu as duas perguntas (DEC-151 e DEC-152).
- **Semente 42:** gera um continente só. A spec aceita 5 de 6 sementes com vários continentes.
- **Arte pintada do mapa no cliente:** é um esforço à parte. As imagens de referência do PO são só inspiração.
- **Geração do mundo inteiro:** leva ~25 s, uma vez por mundo.

---

## 7. Rota até o projeto pronto (lançamento)

> **O que é "pronto":** a Fase IV do [Manifesto VI](../../docs/), o roadmap oficial do produto: "o mundo canônico é iniciado; todas as funcionalidades planejadas estão ativas". Cada fase é um **portão**: só se abre a seguinte quando **todos** os critérios de saída da atual estão provados.
> **Como ler esta seção:** cada item diz o que é, se já existe spec, o que só o PO decide (🟥) e como provar que terminou. Faça os itens **na ordem** das tabelas. Para todo item sem spec, siga a receita 7.5.

### 7.1 Onde estamos no roadmap

| Fase (Manifesto VI) | Estado |
|---|---|
| **I. Alfa Interna**: ciclo de ação confiável, editores de mapa e item, cobertura acima de 80%, loop coletar → skill → coletar mais rápido | ✅ portão fechado (spec 001, concluída em 2026-12-08) |
| **II. Beta Fechado**: forja, caçadas PvE, mercadores, clãs básicos | funcionalidades ✅ (005, 006, 020 a 028); faltam os critérios que dependem de pessoas (II-7 a II-10) |
| **III. Beta Aberto**: PvP em zonas, posse de hexágono, escala para milhares, Jornada Inaugural | funcionalidades ✅ (029 a 039); faltam a medição com milhares de jogadores e os critérios que dependem de pessoas (7.3) |
| **IV. Lançamento** | não começou (7.4) |

### 7.2 Fechar a Fase II (Beta Fechado)

**Funcionalidades e trabalho técnico** (o agente faz):

| # | Item | Spec | Como provar que terminou |
|---|---|---|---|
| II-1 | Clãs como alianças, I2 a I6 | ✅ spec 022 | os SC-001 a SC-006 da spec 022 marcados; prova ao vivo |
| II-2 | Commodities regionais e mercados locais | ✅ specs 023, 059 e 061 | 🟥 o PO responde Q2 a Q4; depois, os SC da spec |
| II-3 | Transporte: veículos e montarias (a única forma de levar carga longe, DEC-84) | ✅ spec 027 | carga levada entre dois mercados por montaria, medida em tempo e peso |
| II-4 | 200 jogadores simultâneos estáveis | ✅ specs 019 e 037 | `server/scripts/load.mjs` com 200 jogadores: os orçamentos de latência da spec 019 cumpridos e medidos |
| II-5 | Dívida declarada (`AGENTS.md`, seção 6) | sem spec: tarefas | ratchet de tipos de 64 a **0**; `genkit` e `firebase` removidos se não usados; o conteúdo duplicado `lib/data.ts` × `lib/game-catalog.ts` unificado; `next.config.ts` sem ignorar erros de build |
| II-6 | Lagos como bioma (pendência da spec 025) | ✅ spec 026 | lagos aparecem nas depressões e os rios entram e saem deles |

**Critérios de saída que dependem de pessoas** (o agente prepara; o PO conduz 🟥):

| # | Critério do Manifesto VI | O que o agente faz | O que o PO faz 🟥 |
|---|---|---|---|
| II-7 | Progressão de combate e criação "justa", sem explorações óbvias | roda simulações de equilíbrio (há `server/scripts/ecology-balance.mjs` e `simulate-*.mjs` como modelo) e escreve um relatório com números | convida os 100 a 200 jogadores, lê o feedback e aprova |
| II-8 | Economia inicial estável (sem hiperinflação nem deflação) | um painel/relatório da massa de moeda pelo livro-razão (spec 020): emissão, sumidouros e saldo total por dia | aprova o relatório depois de semanas de jogo |
| II-9 | Bugs críticos resolvidos | corrige cada bug reportado com teste de regressão | define o que é "crítico" e onde os bugs são reportados |
| II-10 | Data wipe no fim da fase | usa `dist/main/regenerate-world.js` e um script de reset de personagens (a escrever, com `--confirm`) | autoriza o dia do wipe |

**Portão II → III:** todos os itens II-1 a II-10 provados, mais uma decisão `DEC-xx` "Fase II concluída", registrada com a aprovação explícita do PO.

### 7.3 Fase III (Beta Aberto)

| # | Item | Spec | 🟥 O PO decide antes |
|---|---|---|---|
| III-1 | PvP em tempo real em zonas designadas (Manifesto IV, Lei da Espada) | ✅ spec 029 | quais zonas, perda ao morrer, proteção do novato |
| III-2 | Posse de hexágono por jogador ou clã (sistema político) | ✅ specs 030, 065 e 067 | o custo de reivindicar, o limite por clã, o que a posse dá |
| III-3 | Guerra de clãs com Torres de Controle, trégua e território (fora do escopo da 022; Manifesto IV 4.3) | ✅ specs 031, 057 e 066 | regras de declaração, trégua e vitória |
| III-4 | Cidades, prefeito e imposto (Manifesto IV 3.2; Q4 da 023) | ✅ specs 032, 062 e 066 | se o imposto existe e quem o fixa |
| III-5 | Mercado entre jogadores (ordens de compra e venda) por povoado (Q3 da 023) | ✅ spec 033 | se é local por povoado |
| III-6 | Social: chat e fórum do clã | ✅ spec 034 (chat; fórum não) | moderação e o que fica guardado |
| III-7 | Jornada Inaugural fluida (a experiência do novo jogador) | ✅ spec 035 | o roteiro dos primeiros 30 minutos |
| III-8 | Polimento da UI (Manifesto III), incluindo a arte pintada do mapa (pendência da 025) | ✅ specs 028, 036 e 039 | o estilo visual (as referências dele, sem copiar) |
| III-9 | Escala para milhares de jogadores | 🟡 specs 037 e 038; falta medir com milhares | o orçamento de custo do servidor |

**Critérios de saída da Fase III:**
- **milhares de jogadores simultâneos sem degradação crítica:** medido com `load.mjs` ampliado;
- **economia de mercado entre jogadores que não colapsa:** relatório do livro-razão;
- **Jornada Inaugural fluida:** o PO aprova 🟥;
- **uma semana sem bug que quebre o jogo:** registro de bugs;
- **data wipe final e definitivo** 🟥.

### 7.4 Fase IV (Lançamento)

| # | Item | O que fazer |
|---|---|---|
| IV-1 | Fluxo de trabalho do Manifesto VI, Artigo 3: `master`, `develop`, `feature/*` e PR com revisão | 🟥 hoje o PO autoriza push direto na `main`. Antes do lançamento, propor a troca para o fluxo do Manifesto, com proteção de branch |
| IV-2 | CI e CD com servidor de staging | GitHub Actions: testes a cada push; implantação em staging a cada merge na `develop` |
| IV-3 | Hospedagem de produção, backup e restauração | 🟥 onde hospedar e quanto custa; o agente prepara o ensaio de restauração (há `server/scripts/backup-drill.sh`) |
| IV-4 | Telemetria e alertas (`docs/plano-telemetria-metricas.md`) | métricas de latência, erros e economia, com alertas |
| IV-5 | Segurança | 🟥 o PO troca as chaves Pixellab e Brave expostas; o agente faz a revisão de segurança (`/security-review`) e corrige o que achar |
| IV-6 | Mundo canônico | regenerar o mundo final com a semente escolhida pelo PO 🟥 (há a prévia em PNG, 6.5) e abrir |

**Projeto pronto =**
- IV-1 a IV-6 feitos;
- todas as specs do índice em `AGENTS.md`, seção 7, concluídas;
- o PO declara o lançamento numa `DEC` 🟥.

### 7.5 Receita para um item que ainda não tem spec

1. **Fonte:** leia no Manifesto (`docs/Manifesto do Mundo Vindouro Capítulo *.txt`) o trecho do item. O Manifesto manda sobre o protótipo (`AGENTS.md`, seção 1).
2. **Spec nova:** crie `.specify/specs/0NN-nome-curto/spec.md`, usando como modelo [`025-placas-tectonicas/spec.md`](../specs/025-placas-tectonicas/spec.md).
   - **Seções obrigatórias:** User Stories, Acceptance Scenarios (Gherkin), Functional Requirements e Success Criteria.
   - **Cabeçalho:** `Status: DRAFT`.
3. **Perguntas ao PO:** tudo o que está marcado 🟥 vira "Perguntas abertas (decisão do PO)", numeradas.
   - **Sem resposta:** se não houver resposta e a regra for reversível, decida de forma provisória, registre a `DEC-xx` e marque a spec `APPROVED (decisão provisória)` (autonomia da DEC-65).
   - **Irreversível** (dinheiro, wipe, regra de jogo central): **espere o PO**.
4. **Tarefas:** crie `tasks.md` na pasta da spec, com incrementos I1, I2…, cada um pequeno e entregável. Use [`022-clas-alianca/tasks.md`](../specs/022-clas-alianca/tasks.md) como modelo.
5. **Cada incremento** segue o roteiro do [runbook-022-i2.md](runbook-022-i2.md):
   1. migração;
   2. domínio puro com testes;
   3. adaptadores de memória e PostgreSQL, com contrato;
   4. casos de uso;
   5. HTTP;
   6. cliente;
   7. portões;
   8. prova ao vivo;
   9. registro e commit.
6. **Ao concluir a spec:**
   - marque os SC;
   - mude o Status para `concluída em AAAA-MM-DD`;
   - acrescente-a ao índice do `AGENTS.md`, seção 7;
   - atualize este handoff: seções 2, 3 e 7.

### 7.6 Quando parar e chamar o PO

- Um item 🟥 sem resposta, e a decisão não é reversível.
- Um portão de fase: nunca declare uma fase concluída sem a aprovação dele.
- Qualquer ação destrutiva no banco `prismma_live` fora do fluxo de regenerar o mundo (6.5).
- Qualquer custo em dinheiro: hospedagem, serviços pagos, chaves.
- Algo que contradiz o Manifesto ou uma `DEC` anterior.
