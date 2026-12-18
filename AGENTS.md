# AGENTS.md — Prismma Eternal

> **Leia `.gaunlet/AGENTS.md` ANTES de qualquer trabalho.** O Gaunlet é a bíblia universal.
> Este arquivo define a identidade e as regras ESPECÍFICAS deste projeto; o Gaunlet define o que vale para TODOS.
> Hierarquia (Diretriz Zero): este `AGENTS.md` > `CLAUDE.md` > `.specify/specs/` > código.

---

## 0. Diretriz de Engenharia (DEC-04, ordem do PO em 2026-12-06)

> **Objetivo:** entregar o MMO Prismma Eternal. O que não existe ganha um plano robusto **antes** do código.
> **Padrão:** as práticas mais maduras da indústria para sistemas complexos. Não é sugestão: é portão.

| Área | Norma adotada | Como é verificada aqui |
|---|---|---|
| Processo | SDD (spec → plano → tasks → código), Definition of Ready/Done | `.specify/specs/`, `validate.mjs` |
| Arquitetura | Clean/Hexagonal Architecture (portas e adaptadores), C4 para documentação, ADRs | portão A1, `docs/central-system.md`, `.mom/memory/decisions.json` |
| Qualidade de produto | ISO/IEC 25010 (confiabilidade, segurança, manutenibilidade, desempenho) | M360 em cada marco |
| Testes | Pirâmide de testes, TDD, **contract tests** de portas, integração com banco real, cobertura do servidor ≥ 95% linhas e ≥ 90% ramos | Jest + `coverageThreshold`, CI com PostgreSQL |
| Consistência | Fonte única da verdade no PostgreSQL, transações ACID, transactional outbox, resolução idempotente, reconciliação | contract suite + teste de concorrência (SC-001) |
| Segurança | OWASP ASVS nível 2, OWASP Top 10, menor privilégio, zero segredos no repositório (12-factor) | rito adversário, `npm audit`, revisão de rotas |
| Operação | SLOs explícitos, logs estruturados, métricas, migrações só para frente | `docs/central-system.md` §7 |
| Versionamento | Git Flow do Manifesto Cap. VI (`master`/`develop`/`feature/*`), Conventional Commits, SemVer, PR com revisão + CI verde | CI (`.github/workflows/ci.yml`) |
| Dívida | Nunca escondida: baseline do Gauntlet e **catraca** de tipagem (só pode cair) | `gauntlet.baseline.json`, `ferramentas/tsc-baseline.json` |

**Regras derivadas:**
1. Código novo nasce limpo: o Gauntlet passa **sem baseline** em `server/`.
2. Nenhuma fórmula de jogo é inventada: o que o manifesto não define vira **parâmetro de conteúdo** com valor provisório marcado e uma pergunta aberta ao PO (spec 001, seção Q).
3. Nenhum portão de CI usa `continue-on-error`. Dívida antiga entra no baseline ou na catraca.
4. Toda spec de conteúdo (DEC-48, lição do [estudo 20](docs/study/20-jogabilidade-arqueologia.md)) cumpre três regras:
   - **alcançabilidade verificada:** um teste prova que toda receita e toda quest são alcançáveis por um personagem novo;
   - **conservação de moeda:** todo saldo muda por lançamento com fonte e destino;
   - **mundo vivo:** surgimento, renascimento e estoque são processos do servidor, nunca sorteio feito só na geração.
5. **Tela única** (DEC-55): toda tela cabe inteira no viewport, no celular e no desktop. A página nunca rola; quando o conteúdo não cabe, a tela se divide (abas, barra inferior). Rolagem só em listas de tamanho não limitado (itens do inventário, diário, tabelas do editor), dentro de uma área fixa.
6. **Cada bit e cada ciclo contam** (DEC-80, ordem do PO em 2026-12-10). O servidor é escrito como se rodasse no limite do hardware ruim, com a mentalidade de quem fazia jogos em 8 bits com 32 KB de RAM. RAM e CPU nunca são dados como garantidos. Isto vale para todo código novo, não só para specs de desempenho:
   - **Medir antes e depois:** toda mudança em caminho quente (rota de jogo, resolução de job, processo periódico, geração) traz o número antes e depois (tempo, alocação, RSS) na spec ou no commit. Sem número, não é otimização; com piora, não entra.
   - **Dados compactos:** arrays tipados e estruturas planas em vez de objetos por hexágono; chaves numéricas empacotadas em vez de strings (`"q,r"`); nada de cópia, `map`/`filter` encadeados ou objetos temporários no laço quente.
   - **Trabalho proporcional ao que mudou:** índices, deltas e lotes; nunca varrer o mundo inteiro, nunca uma consulta por hexágono, nunca recalcular o que pode ser guardado ou derivado na hora.
   - **Banco enxuto:** uma ida e volta por ação sempre que der, `INSERT`/`UPDATE` em lote, colunas mínimas no `SELECT`, índices que cubram a consulta.
   - **Memória tem orçamento:** o processo do servidor e cada estrutura grande (mundo, viewport, filas) têm um teto em MB declarado e conferido; vazamento é defeito.
   - **Ordem da DEC-79:** medir → otimizar em TypeScript → portar para Rust (WASM ou N-API) só o trecho quente que a medição provar → reescrita só se um orçamento continuar estourado por CPU.
7. **Toda dúvida gera um estudo profundo** (DEC-144, ordem do PO em 2026-12-17). Dúvida de projeto não se resolve por palpite nem vai crua ao PO. Antes da pergunta vem um estudo em `docs/study/`, com decisões e código relidos, números medidos ou simulados, referências externas, opções comparadas, recomendação e limites. Modelo: [estudo 26](docs/study/26-capacidade-no-mundo-planetario.md).

---

## 1. Identidade

| Item | Valor |
|---|---|
| Produto | Prismma Eternal — simulador de sociedade medieval fantástica, massivo e persistente, em mapa hexagonal (Manifesto Cap. I) |
| Servidor (alvo canônico) | Node.js + TypeScript (`server/`), PostgreSQL, Redis, WebSocket, Docker (Manifesto Cap. II Art. 4) |
| Cliente | Next.js 15 · React 18 · TypeScript · Tailwind · Radix/Shadcn (`src/`) |
| Estado atual do cliente | **Protótipo single-player** (estado em `localStorage`, regras em componentes). Referência de UX, **não** de regras |
| Testes | Cliente: Jest + Testing Library (`src/**/__tests__/`). Servidor: Jest + ts-jest (`server/test/`) |
| Rodar o cliente | `npm run dev` → `http://localhost:9002/` |
| Arquitetura | [`docs/central-system.md`](docs/central-system.md) · Roteiro: [`docs/implementation-guide.md`](docs/implementation-guide.md) |

### Hierarquia das fontes de design (achado de 1ª classe, 2026-12-06)
1. **Manifestos** `docs/Manifesto do Mundo Vindouro Capítulo I–VI` — declaram-se "a Lei"; desvio exige novo artigo.
2. Specs SDD (`.specify/specs/`).
3. Estudos e planos (`docs/study/`, `docs/plano-*.md`, `docs/subsystems/`, `Info/`).
4. `docs/blueprint.md` e o protótipo em `src/` — **divergem do manifesto em vários pontos** (tabela abaixo).

| Tema | Manifesto (vence) | Divergente | Status |
|---|---|---|---|
| Backend | PostgreSQL + Redis + Node (Cap. II Art. 4) | Firebase/Firestore (`docs/blueprint.md`); `firebase` em `package.json` | Manifesto adotado (DEC-05) |
| Taxa de mercado | 5% ajustável pelo prefeito (Cap. IV 3.2) | 1% (`src/lib/economy.ts`) | Servidor segue o manifesto: taxa de 5% (`economy.feeRate`) e taxa do mercado da cidade 0–25% pelo Prefeito, padrão 5% (spec 032). O 1% ficou só no protótipo `/game` (2026-12-17) |
| Atributos/vida base | 4 atributos, vida/vigor/mana 100 (Cap. II 1.2) | 5 atributos (inclui `speed`), vida 50, mana 20 (`src/lib/data.ts`) | Servidor segue o manifesto: 4 atributos (`combat.ts`) e vida 100 (`characterTemplate.healthMax`); vigor e mana 100 desde a spec 073 (2026-12-17) |
| Combate | Fórmulas de acerto/dano/mitigação (Cap. IV 1.1) | variação aleatória e crítico próprios (`BattleView.tsx`) | Implementado no servidor (spec 006 e PvP da spec 029); o `BattleView.tsx` ficou só no protótipo `/game` (2026-12-17) |
| Fluxo git | "GitHub Flow" (Cap. II Art. 4) **×** Git Flow master/develop/feature (Cap. VI Art. 3) | — | **Conflito interno do manifesto**; adotado Cap. VI (mais específico e posterior), pendente PO (DEC-06) |
| Santuário | Ativo por padrão em cidades iniciais (Cap. IV 1.4 Regra 3) | Mundo nasce sem cidades e sem lei; Santuário só por Prefeito eleito em cidade de jogadores | **Emenda do PO** (DEC-38, DEC-42): prevalece sobre o Manifesto |
| Registro de chat | Toda conversa é registrada (Cap. V 1.2) | Guardam-se as 100 últimas mensagens por canal | **Emenda do PO** (DEC-152): prevalece sobre o Manifesto |

### Conexão com o Gaunlet
`.gaunlet` é uma **junção local** para `D:\Gaunlet`, fora do git. Em outra máquina: `cmd /c mklink /J .gaunlet <caminho>` (Windows) ou `ln -s <caminho> .gaunlet`.

---

## 2. Imutáveis (Art. VIII)

> Fonte: **os manifestos**, não o protótipo. Nada abaixo muda sem ordem expressa do PO. Espelho em [`.mom/constraints/rules.json`](.mom/constraints/rules.json).

| ID | Sujeito | Regra | Fonte |
|---|---|---|---|
| IMM-001 | Esquema de dados | Entidades e tipos do Códice (Players, Characters, Skills, CharacterSkills, Items, CharacterInventory, HexTiles, Clans) | Cap. II Art. 1 |
| IMM-002 | Fluxo de Ação | Iniciação → validação no servidor → job → resolução atômica → notificação | Cap. II Art. 2 |
| IMM-003 | Unidades | Skills inteiras ×10 (teto total 7000); peso em gramas; coordenadas axiais | Cap. II 1.2–1.3, Art. 3 |
| IMM-004 | Duração de ação | `base_time / (1 + skill * 0.01)` | Cap. II Art. 2 |
| IMM-005 | Leis de sistema | Fórmulas de combate, Protocolo de Prioridade, sumidouros/fontes de moeda, governança e guerra | Cap. IV |
| IMM-006 | Escopo e portões de fase | MVP restrito; fases com critérios de saída | Cap. VI |
| IMM-007 | Proteções de estabilidade | Rollback transacional, resolução idempotente, reconciliador, índice de job ativo único | `docs/central-system.md` §5 |

Os valores do protótipo (`SELLING_CONFIG`, veneno, prontidão, tabelas de caça) **não** são imutáveis: são dívida a reconciliar com o Cap. IV.

---

## 3. Camadas (anéis A1) — [`ferramentas/gauntlet.config.json`](ferramentas/gauntlet.config.json)

**Servidor (`server/src/`)**, imports relativos e portanto verificados pelo A1:

| Anel | Pasta | Pode importar |
|---:|---|---|
| 0 | `domain/` | nada |
| 1 | `application/` | `domain` |
| 2 | `adapters/` | `domain`, `application` |
| 3 | `main/` | tudo |

**Cliente (`src/`)**: `lib`=0 · `ai`/`hooks`/`contexts`=1 · `components`=2 · `app`=3.

> ⚠️ **Limitações conhecidas do `gauntlet.mjs` universal** (reportar ao repositório do Gaunlet):
> 1. só verifica imports relativos, e o cliente usa majoritariamente o alias `@/` (≈416 de ≈508 imports);
> 2. casa anéis **por prefixo** (`"application".startsWith("app")`), por isso as chaves do servidor vêm antes em `rings`. Sonda negativa (import `domain → adapters`) comprovou que o A1 bloqueia no servidor.
> 3. em JSX, um `/` depois de `}` (ex.: `onSave={f} />`) é lido como início de regex se houver outro `/` na mesma linha (ex.: `</Tag>`): a `}` some e o S1 mede a função até o fim do arquivo. Contorno: quebrar a linha (achado em 2026-12-08, `EditorScreen.tsx`).

---

## 4. Build & test

```bash
# Cliente e portões
npm test                     # Jest do cliente
npm run gauntlet:all         # S1-S5, A1, N1 na árvore (contra o baseline)
npm run validate:docs        # links .md + .mom + specs
npm run typecheck:ratchet    # tsc do cliente: erros só podem cair
npm run ci                   # gauntlet + validate + jest

# Prova em celular (DEC-55), com cliente e servidor de jogo no ar
node ferramentas/celular.mjs [--largura 390] [--altura 844]   # Chrome próprio + emulação CDP; GET /medir, POST /clicar, /tamanho, /foto, /fim

# Servidor (em server/)
npm test                     # domínio, aplicação, contratos (memória + PostgreSQL/PGlite)
npm run test:coverage        # com limiares de cobertura
TEST_DATABASE_URL=postgres://… npm test   # + PostgreSQL real e concorrência multi-conexão
```

> Por que emular, e não redimensionar a janela: nesta máquina a janela do Chrome não aceita redimensionar, a altura útil da tela (672 px) não comporta um celular de 844, e o Chrome impõe largura mínima (inclusive no headless, que dá 512 px). A emulação dá o tamanho exato. Para tamanhos reais até uns 640 px de altura, uma janela em modo app (`chrome --app=URL --window-size=404,<altura>`) também serve.

Node.js: nesta máquina há um Node 22 LTS **portátil** em `%LOCALAPPDATA%\Programs\node-portable` (fora do PATH do sistema).

---

## 5. Definition of Done

Lista universal: [`.gaunlet/06-steering-por-projeto/definition-of-done.md`](.gaunlet/06-steering-por-projeto/definition-of-done.md). Específico deste projeto:
- Gauntlet sem regressão; `server/` sem baseline.
- Servidor: cobertura nos limiares e suíte de contrato verde em **todos** os adaptadores.
- Feature exercitada de ponta a ponta (navegador ou cliente de teste), não só unitário.
- Commit em Conventional Commits descrevendo o que mudou.

---

## 6. Dívida declarada (medida em 2026-12-06, Node 22.23.5)

| Item | Situação |
|---|---|
| Segurança | ✅ path traversal em `user-sprites` corrigido · ✅ proxy restrito (lista de endpoints, sem CORS aberto) · ✅ `.kilocode/mcp.json` fora do git. **Pendente do PO:** trocar as chaves Pixellab e Brave expostas em disco; renomear `NEXT_PUBLIC_PIXELLAB_API_KEY` → `PIXELLAB_API_KEY` em `.env.local`. `/admin` do protótipo sem autenticação: substituído pelo `/editor` sobre a API de admin do servidor (T-406) |
| Testes do cliente | 522/522 verdes, 2026-12-10 · servidor 1.077+ testes, 99,69% linhas / 93,32% ramos, com a integração no PostgreSQL 16.6 nativo |
| Tipagem do cliente | ✅ 0 erros (`tsc --noEmit`, 2026-12-10), catraca em 0; `typescript.ignoreBuildErrors` removido de `next.config.ts` |
| Gauntlet | 73 itens no baseline (S1, S2, S3, S4, S5), 0 regressões |
| Dependências | ✅ `firebase` removido de `package.json`; código morto de `genkit` substituído por stubs locais com `zod` |
| Fonte de verdade do cliente | conteúdo duplicado entre `lib/data.ts` e `lib/game-catalog.ts` |
| Docs | ✅ 0 links quebrados |

---

## 7. Governança

- Decisões: [`.mom/memory/decisions.json`](.mom/memory/decisions.json) (append-only) · Regras: [`.mom/constraints/rules.json`](.mom/constraints/rules.json)
- Constituição SDD: [`.specify/memory/constitution.md`](.specify/memory/constitution.md)
- Specs ativas: [`001-mvp-core-loop`](.specify/specs/001-mvp-core-loop/spec.md) (portão da Alfa, concluída em 2026-12-08; T-006 com o PO) · [`002-mundo-30-biomas`](.specify/specs/002-mundo-30-biomas/spec.md) (mundo, concluída em 2026-12-07) · [`003-movimento-por-bioma`](.specify/specs/003-movimento-por-bioma/spec.md) (concluída em 2026-12-07) · [`004-cockpit-do-play`](.specify/specs/004-cockpit-do-play/spec.md) (interface do Cap. III, concluída em 2026-12-08; Q5 e Q6 com o PO) · [`005-lei-da-forja`](.specify/specs/005-lei-da-forja/spec.md) (criação de itens, Fase II; aprovada em 2026-12-09, DEC-56; concluída em 2026-12-09, Q11 na DEC-58) · [`006-lei-da-espada`](.specify/specs/006-lei-da-espada/spec.md) (caçadas PvE, Fase II; aprovada em 2026-12-09, DEC-59; concluída em 2026-12-09; Q13 a Q16 com o PO) · [`007-cockpit-compacto`](.specify/specs/007-cockpit-compacto/spec.md) (interface compacta e rpgística; aprovada e concluída em 2026-12-09, DEC-60) · [`008-mundo-de-1-metro`](.specify/specs/008-mundo-de-1-metro/spec.md) (hexágono de 1 m, mundo de 1 × 1 km, chão + objeto, superfície + caverna; DEC-61 a DEC-64; concluída em 2026-12-09) · [`009-andar-ate-um-destino`](.specify/specs/009-andar-ate-um-destino/spec.md) (caminhada por A* num job só, entradas de caverna, nível do personagem; DEC-67; concluída em 2026-12-09) · [`010-coleta-por-objeto`](.specify/specs/010-coleta-por-objeto/spec.md) (verbo por objeto, toco e arbusto colhido, renascimento por processo do servidor, minerar na caverna; DEC-68; concluída em 2026-12-10) · [`011-construir`](.specify/specs/011-construir/spec.md) (ação BUILD: parede, bancada, piso e passagem cavada; desmontar pela coleta; DEC-70; concluída em 2026-12-10) · [`012-zoom-regiao-continente`](.specify/specs/012-zoom-regiao-continente/spec.md) (células de Região e Continente, contadores por gatilho, seletor de escala; DEC-71; concluída em 2026-12-10) · [`013-caca-por-area`](.specify/specs/013-caca-por-area/spec.md) (área de caça pela célula de Região, criaturas da caverna; DEC-72; concluída em 2026-12-10) · [`014-portais-vagantes`](.specify/specs/014-portais-vagantes/spec.md) (portais que vagueiam pelas células selvagens e somem com a degradação; ação EXPLORE; DEC-69, DEC-73; concluída em 2026-12-10) · [`015-prospeccao-minerio`](.specify/specs/015-prospeccao-minerio/spec.md) (minério de cobre, prospecção cada vez mais rara, veio que volta em 180 dias; DEC-31, DEC-74; concluída em 2026-12-10) · [`016-flora-densidade`](.specify/specs/016-flora-densidade/spec.md) (rendimento pela densidade e renovação parcial logística; DEC-35, DEC-36, DEC-75; concluída em 2026-12-10) · [`017-terraformacao`](.specify/specs/017-terraformacao/spec.md) (Reflorestar: 1.000 passos coletivos por hexágono; DEC-34, DEC-76; concluída em 2026-12-10) · [`018-masmorras`](.specify/specs/018-masmorras/spec.md) (instâncias temporárias pela Ruína; DEC-77, DEC-78; concluída em 2026-12-10) · [`019-carga-realista`](.specify/specs/019-carga-realista/spec.md) (medição com carga realista em degraus 100/200/400 e perfil CPU/memória; DEC-79, DEC-80; concluída em 2026-12-10) · [`020-mercador`](.specify/specs/020-mercador/spec.md) (moeda com livro-razão, Mercador da Orla, taxa de 5%; DEC-81; concluída em 2026-12-10) · [`021-clas`](.specify/specs/021-clas/spec.md) (fundar, convidar, gerir, tela de Clã; DEC-82) · [`022-clas-alianca`](.specify/specs/022-clas-alianca/spec.md) (clãs como alianças; DEC-83, DEC-87; concluída em 2026-12-10) · [`023-commodities-regionais`](.specify/specs/023-commodities-regionais/spec.md) (12 commodities por bioma/atividade, mercados locais e imposto de importação; DEC-84, DEC-89; concluída em 2026-12-10) · [`024-geografia-logica`](.specify/specs/024-geografia-logica/spec.md) (clima por causa, rios que descem; DEC-85; concluída em 2026-12-10) · [`025-placas-tectonicas`](.specify/specs/025-placas-tectonicas/spec.md) (placas, deriva, relevo erodido; DEC-86; concluída em 2026-12-10) · [`026-lagos`](.specify/specs/026-lagos/spec.md) (bioma `LAKE` em depressões interiores preenchidas; `geo-v6-lakes`; concluída em 2026-12-10) · [`027-transporte-montarias`](.specify/specs/027-transporte-montarias/spec.md) (montarias e veículos sem teleporte: Mula, Cavalo e Carroça; DEC-84, DEC-90; concluída em 2026-12-10) · [`028-cockpit-desktop`](.specify/specs/028-cockpit-desktop/spec.md) (mapa 100% full-bleed no desktop, HUD flutuante medieval tátil, atalhos de teclado e tooltip de hover; DEC-91; concluída em 2026-12-11) · [`029-pvp-lei-da-espada`](.specify/specs/029-pvp-lei-da-espada/spec.md) (PvP direto em tick de 2 s, Protocolo de Prioridade com perda de 50%, Santuário e saque de 10% no livro-razão; Fase III-1; DEC-92; concluída em 2026-12-11) · [`030-posse-de-hexagono`](.specify/specs/030-posse-de-hexagono/spec.md) (posse de hexágono por personagem/clã, proteção de construção e imposto semanal canônico do Manifesto IV 3.2; Fase III-2; DEC-93; concluída em 2026-12-11) · [`031-guerra-de-clas`](.specify/specs/031-guerra-de-clas/spec.md) (declaração por 50.000 moedas, aviso prévio de 24 h, duração de 7 dias, Torres de Controle e trégua de 30 dias; Fase III-3; DEC-94; concluída em 2026-12-11) · [`032-cidades-prefeito`](.specify/specs/032-cidades-prefeito/spec.md) (cidades de jogadores, eleição mensal com taxa de 10.000 moedas e 1 voto por conta, impostos 0–25% e Santuário pelo Prefeito; Fase III-4; DEC-95; concluída em 2026-12-11) · [`033-mercado-jogadores`](.specify/specs/033-mercado-jogadores/spec.md) (mercado P2P local por cidade sem teleporte, custódia de itens e taxa ajustada pelo Prefeito; Fase III-5; DEC-96; concluída em 2026-12-11) · [`034-social-chat`](.specify/specs/034-social-chat/spec.md) (chat regional e de clã com retenção de 100 mensagens, anti-flood e aba Social ativa no cliente; Fase III-6; DEC-97; concluída em 2026-12-11) · [`035-jornada-inaugural`](.specify/specs/035-jornada-inaugural/spec.md) (Jornada Inaugural fluida em 5 marcos, pulsos de atenção no DesktopDock e guia dispensável; Fase III-7; DEC-98; concluída em 2026-12-11) · [`036-telas-mundo-ui`](.specify/specs/036-telas-mundo-ui/spec.md) (telas de Cidades, Mercado P2P e Guerra de Clãs no cliente; Fase III-8; DEC-99; concluída em 2026-12-11) · [`037-escala-servidor`](.specify/specs/037-escala-servidor/spec.md) (cache de sessão com invalidação imediata, viewport unificado com prepared statement e pool configurável; Fase III-9; DEC-100; concluída em 2026-12-11) · [`038-servidor-universal`](.specify/specs/038-servidor-universal/spec.md) (servidor universal multi-core e multi-servidor: barramento Local/IPC/Redis, leader lock no PostgreSQL, papéis api/worker/all, réplica de leitura e cache de catálogo; DEC-101; concluída em 2026-12-11) · [`039-overhaul-ui-vfx-qol`](.specify/specs/039-overhaul-ui-vfx-qol/spec.md) (overhaul de performance na janela, movimentos fluidos GPU, linha de rota, VFX flutuantes, atalho C e seletores por nome; DEC-102; concluída em 2026-12-11) · [`040-mapa-canvas-60fps`](.specify/specs/040-mapa-canvas-60fps/spec.md) (motor de mapa em HTML5 Canvas 2D HiDPI com camada estática pré-assada e câmera rAF direta a 0,188 ms/movimento; DEC-103; concluída em 2026-12-11) · [`041-movimentacao-continua`](.specify/specs/041-movimentacao-continua/spec.md) (movimentação contínua 60 FPS, Path Trace real do A* estilo HoMM, câmera follow suave e clique direito para andar; DEC-104; concluída em 2026-12-11) · [`042-fauna-viva`](.specify/specs/042-fauna-viva/spec.md) (bestiário de 14 espécies Tiers 1–6, IA por região ativa em memória com 0 escritas no banco e renderização 60 FPS no Canvas 2D; DEC-105; concluída em 2026-12-12) · [`043-biomas-reais-terra`](.specify/specs/043-biomas-reais-terra/spec.md) (substituição dos 10 biomas fantásticos por biomas reais do planeta Terra com paleta natural WCAG; DEC-106; concluída em 2026-12-12) · [`044-mapa-rasterizado-lod`](.specify/specs/044-mapa-rasterizado-lod/spec.md) (pirâmide rasterizada estilo Dynmap/Pl3xmap `z=0..3` com relevo noroeste, zoom infinito com troca automática de LoD em 3 px/hex e camada clicável; DEC-107; concluída em 2026-12-12) · [`045-construcao-modular`](.specify/specs/045-construcao-modular/spec.md) (construção modular por sub-hexágono com bitmasks de 6 bits para pisos parciais e paredes por face, colisão direcional no A*, `HexShapePicker` e Canvas 2D; DEC-108; concluída em 2026-12-12) · [`046-sistema-magias`](.specify/specs/046-sistema-magias/spec.md) (Sistema de Magias com 6 Grimórios por bioma via fragmentos de criaturas mágicas, 3 Tomos de área, Magias Supremas, skill por magia no teto de 7000 e dreno vital/atributos com contramedidas; DEC-110; concluída em 2026-12-12) · [`047-alinhamento-lore`](.specify/specs/047-alinhamento-lore/spec.md) (alinhamento canônico de fauna, loot, receitas de contramedidas, Relicários Antigos, Cápsula Rompida/Ruína Antiga e prólogo de despertar ao Lore Canônico; DEC-111, DEC-112; concluída em 2026-12-12) · [`048-mundo-escala-terra`](.specify/specs/048-mundo-escala-terra/spec.md) (1 hex = 1 m mantido com biomas, rios e continentes escalados 400×: raio 248.000 hexes = 496 km de diâmetro / ~184,5 bilhões de hexes, `PlanetaryAtlas` O(1) com delta esparso e pirâmide rasterizada `z=0..15`; DEC-113; concluída em 2026-12-12) · [`049-construcao-p0`](.specify/specs/049-construcao-p0/spec.md) (correções graves das construções do Estudo 25: parede no passo, desmonte modular, lugar da obra modular, posse nos dois níveis e na conclusão, fauna contra paredes e Santuário, piso inteiro sem trocar o bioma; DEC-116; concluída em 2026-12-14, Q1 confirmada na DEC-118) · [`050-construcao-p1`](.specify/specs/050-construcao-p1/spec.md) (defeitos de alta severidade das construções do Estudo 25: parede num modelo só, custo do que falta e seletor com custo, paleta por material no Canvas, recusa O(1) do hexágono fechado; DEC-117; concluída em 2026-12-14) · [`051-construcao-p2`](.specify/specs/051-construcao-p2/spec.md) (lacunas de conteúdo das construções: parede e piso de pedra, prévia da obra no mapa, menu sem piso e passagem na masmorra; DEC-119; concluída em 2026-12-14, Q1 a Q4 respondidas na DEC-120) · [`052-portao`](.specify/specs/052-portao/spec.md) (portão por face em camada própria, só em hexágono com dono; passam o dono e o clã dele; parede para estranhos e para a fauna; DEC-121; concluída em 2026-12-14) · [`053-bau`](.specify/specs/053-bau/spec.md) (baú de madeira só em hexágono com dono, mesmas chaves do portão, 100 kg, guardar e retirar instantâneos na transação, desmonte só vazio; DEC-122; concluída em 2026-12-16) · [`054-forja`](.specify/specs/054-forja/spec.md) (estação na receita: forja e fogueira liberam o lingote de cobre e a carne assada, conferidas no início e na conclusão; DEC-123; concluída em 2026-12-16) · [`055-carga-coerente`](.specify/specs/055-carga-coerente/spec.md) (uma regra de carga: base mais transporte em toda ação, sem o CHECK da base no banco, recusa ao tirar o transporte carregado, modo admin dentro da capacidade; DEC-124; concluída em 2026-12-16) · [`056-mundo-planetario-pg`](.specify/specs/056-mundo-planetario-pg/spec.md) (mundo planetário completo no PostgreSQL: atlas mais delta esparso nos dois adaptadores, materialização ao mudar, viewport e A* hexágono a hexágono, regeneração com TRUNCATE; DEC-125; concluída em 2026-12-16) · [`057-cerco`](.specify/specs/057-cerco/spec.md) (cerco: paredes e portões com vida, golpeados só em guerra de clãs ativa contra o dono, com picareta ou martelo; reparo pelo dono com material proporcional ao dano; DEC-120, DEC-126; concluída em 2026-12-16) · [`058-relogio-do-mundo`](.specify/specs/058-relogio-do-mundo/spec.md) (relógio do mundo: o servidor conclui guerras e eleições vencidas e cobra o imposto semanal da terra, do personagem ou do clã, com a taxa da cidade e uma vez por semana; arredondamento de moeda único; DEC-127; concluída em 2026-12-16) · [`059-fontes-das-commodities`](.specify/specs/059-fontes-das-commodities/spec.md) (cada commodity nasce nos biomas de origem, entra em receita e é comprada nos dois Relicários; DEC-140; concluída em 2026-12-17) · [`060-magia-e-terra-jogaveis`](.specify/specs/060-magia-e-terra-jogaveis/spec.md) (magia na caçada pela tela, drenos que valem no combate, terra do clã; DEC-141; concluída em 2026-12-17) · [`061-mercado-vivo`](.specify/specs/061-mercado-vivo/spec.md) (preço da commodity reage ao volume; DEC-142; concluída em 2026-12-17) · [`062-imposto-de-importacao`](.specify/specs/062-imposto-de-importacao/spec.md) (imposto de importação do Prefeito; DEC-143; concluída em 2026-12-17) · [`063-pedra-que-volta`](.specify/specs/063-pedra-que-volta/spec.md) (a Pedra da superfície volta em 180 dias e a obra limpa o cascalho; DEC-146; concluída em 2026-12-17) · [`064-clareiras`](.specify/specs/064-clareiras/spec.md) (constrói-se sobre toco e arbusto colhido; a natureza retoma o chão desmontado; DEC-147; concluída em 2026-12-17) · [`065-imposto-justo`](.specify/specs/065-imposto-justo/spec.md) (imposto pelo valor real de recursos e melhorias; DEC-148; concluída em 2026-12-17) · [`066-ritos-da-cidade-e-da-guerra`](.specify/specs/066-ritos-da-cidade-e-da-guerra/spec.md) (Câmara Municipal, Prefeito eleito, despojos de guerra e trilha de auditoria; DEC-149; concluída em 2026-12-17) · [`067-leilao-de-terra`](.specify/specs/067-leilao-de-terra/spec.md) (leilão em zona segura; DEC-150; concluída em 2026-12-17) · [`068-lavoura`](.specify/specs/068-lavoura/spec.md) (trigo, batata e arroz por solo; colheita com dono; DEC-153, provisória; concluída em 2026-12-17) · [`069-comer`](.specify/specs/069-comer/spec.md) (comida cura e acelera o trabalho; DEC-154, provisória; concluída em 2026-12-17) · [`070-embarcacoes`](.specify/specs/070-embarcacoes/spec.md) (barcos com dono, porão e melhorias; concluída em 2026-12-17, DEC-155) · [`071-viagem-longa`](.specify/specs/071-viagem-longa/spec.md) (destino a qualquer distância, em trechos; concluída em 2026-12-17, DEC-156) · [`072-pesca-e-biomas-vazios`](.specify/specs/072-pesca-e-biomas-vazios/spec.md) (cardumes, sal e caça; concluída em 2026-12-17, DEC-157) · [`073-vigor-e-mana`](.specify/specs/073-vigor-e-mana/spec.md) (correr e dividir o preço da magia; concluída em 2026-12-17, DEC-158) · [`074-mouse-que-age`](.specify/specs/074-mouse-que-age/spec.md) (cursor da ação e menu de ícones; concluída em 2026-12-17, DEC-159) · [`075-itens-visuais`](.specify/specs/075-itens-visuais/spec.md) (grade, equipamento e janelas de itens; concluída em 2026-12-17, DEC-160) · [`076-correio-e-amigos`](.specify/specs/076-correio-e-amigos/spec.md) (cartas, amigos e bloqueio; concluída em 2026-12-17, DEC-161) · [`077-contratos-do-relicario`](.specify/specs/077-contratos-do-relicario/spec.md) (contratos governamentais da Lei IV 3.1; concluída em 2026-12-17, DEC-162) · [`078-construtor-de-missoes`](.specify/specs/078-construtor-de-missoes/spec.md) (o Tear do Destino da Lei V 2.3; concluída em 2026-12-17, DEC-163) · [`079-coleta-continua`](.specify/specs/079-coleta-continua/spec.md) (coletar até acabar ou itinerante, pago em vigor; concluída em 2026-12-18, DEC-164) · [`080-menu-por-categoria`](.specify/specs/080-menu-por-categoria/spec.md) (uma categoria por vez, sempre na tela, construção inteligente; concluída em 2026-12-18, DEC-165) · [`081-movimentacao-coerente`](.specify/specs/081-movimentacao-coerente/spec.md) (hora do servidor no cliente, andar interrompe a coleta, passo de barco; concluída em 2026-12-18, DEC-166) · [`082-dialogo-em-arvore`](.specify/specs/082-dialogo-em-arvore/spec.md) (o Editor de Diálogo da Lei V 2.3; concluída em 2026-12-18, DEC-167) · [`083-guardiao-e-moderacao`](.specify/specs/083-guardiao-e-moderacao/spec.md) (Painel do Guardião e Cetro da Justiça da Lei V 1.1 e 1.3; concluída em 2026-12-18, DEC-168)
- Wiki: [`.specify/wiki/index.md`](.specify/wiki/index.md) · diário: [`.specify/wiki/log.md`](.specify/wiki/log.md) · handoff: [`.specify/wiki/handoff.md`](.specify/wiki/handoff.md)
