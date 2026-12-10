# Handoff — estado do projeto em 2026-12-10

> Para quem retomar o trabalho (pessoa ou agente). Leia antes [`AGENTS.md`](../../AGENTS.md) e `.gaunlet/AGENTS.md`. Diário completo em [`log.md`](log.md); decisões em [`.mom/memory/decisions.json`](../../.mom/memory/decisions.json) (última: DEC-86).

## Onde estamos

- **Último commit:** `e2e028f` feat(mundo): placas tectônicas, deriva e relevo erodido (spec 025), já no GitHub (`main`).
- **Portões no último commit:**
  - suíte do servidor: 1039 testes passaram, 1 pulado;
  - cobertura: 99,71% das linhas e 93,52% dos ramos (mínimos: 95% e 90%);
  - Gauntlet: PASS, 0 regressões;
  - ratchet de tipos: 64 erros, igual ao baseline.
- **Mundo ao vivo** (banco `prismma_live`): regenerado com a spec 025, gerador `geo-v5-plates`, conteúdo `alpha-16`.
  - 2.310.122 hexes.
  - Nascimento na floresta em (20, 16); Mercador da Orla em (20, 18).
  - O PO joga com a "Aventureira" (`po@prismma.local`). Não roteirizar o personagem do PO.

## Specs: estado

| Spec | Estado | Próximo passo |
|---|---|---|
| [022 clãs como alianças](../specs/022-clas-alianca/tasks.md) | I1 concluído; **I2 em andamento** | Retomar o stash (abaixo); depois I3 a I6 |
| [023 commodities regionais](../specs/023-commodities-regionais/spec.md) | DRAFT; perguntas abertas com o PO | Esperar o PO; depende da 024 (já feita) |
| [024 geografia com lógica](../specs/024-geografia-logica/spec.md) | Concluída (commit `b6e2e7f`) | — |
| [025 placas tectônicas](../specs/025-placas-tectonicas/spec.md) | Concluída (commit `e2e028f`) | Ver "pendências do mundo" |
| [019 carga realista](../specs/019-carga-realista/spec.md) | Pausada (DEC-79/80: features antes da otimização) | Retomar depois das features |

### Spec 022 I2: trabalho guardado em `stash@{0}`

O stash "spec 022 I2 em andamento (recrutamento)" mexe em 3 arquivos e traz uma migração nova. Restaurar com `git stash pop`.

**Já feito no stash:**
- `clan.ts`: rejeições `CLAN_NOT_FOUND`, `RECRUITMENT_CLOSED`, `ALREADY_APPLIED` e `NO_APPLICATION`; `APPLICATION_MAX = 200`.
- `errors.ts`: `ALREADY_APPLIED` responde 409 e `CLAN_NOT_FOUND` responde 404.
- `clan-ports.ts`:
  - `recruiting`, `ClanTexts.internalText` e `ClanApplication`;
  - `putApplication`, `takeApplication`, `dropApplicationOf` e `setRecruiting`;
  - `ClanView` com `recruiting`, `internalText` e `applications`;
  - `ClanPublic`, `CLAN_PAGE_SIZE = 20`, `ClanScreen.application`, `publicClan` e `listClans`.
- `migrations/028_clan_recruitment.sql`.

**Falta:**
- adaptadores de memória e de PostgreSQL;
- casos de uso, rotas HTTP e testes (contrato nos dois adaptadores);
- cliente: aba Candidaturas e página pública;
- portões e prova ao vivo.

**A prova ao vivo dos clãs está travada:** a conta de teste `teste-cla` não tem moedas (perde as lutas de caça). Para testar, é preciso outra fonte de moedas.

### Pendências do mundo (spec 025)

- **Semente 42:** fica com um continente só. As outras 5 sementes medidas têm 3 a 4 continentes. O critério SC-001 aceita 5 de 6.
- **Lagos:** não existem como bioma; ficaram fora do escopo.
- **Arte pintada do mapa no cliente:** esforço à parte. As imagens de referência do PO são só inspiração; não copiar.
- **Tempo de geração:** o mundo inteiro leva ~25 s (eram 15 s na spec 024). É uma vez por mundo.

## Como rodar (Windows, sem Node global nem Docker)

**Node portátil**, no Git Bash:

```bash
export PATH="$(cygpath "$LOCALAPPDATA")/Programs/node-portable/node-v22.23.5-win-x64:$PATH"
```

**PostgreSQL 16 portátil**, porta 55432. Bancos: `prismma_live` (jogo) e `prismma_test` (testes).

**Portões** (comandos em `server/`, exceto onde indicado):

| Portão | Comando |
|---|---|
| Testes | `npm test -- <arquivos>` |
| Cobertura | `TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/prismma_test npm run test:coverage -- --maxWorkers=2` |
| Tipos | `node ../node_modules/typescript/bin/tsc -p tsconfig.json --noEmit` |
| Build | `rm -rf dist && node ../node_modules/typescript/bin/tsc -p tsconfig.build.json` |
| Gauntlet (na raiz) | `node ferramentas/gauntlet.mjs --tudo` |
| Ratchet de tipos (na raiz) | `node ferramentas/tsc-ratchet.mjs` (baseline 64) |

**Jogo ao vivo** (o PO pede que fique sempre aberto e logado):
- **Servidor (porta 8080):**
  ```bash
  DATABASE_URL=.../prismma_live PORT=8080 MEASURE_STOP_FILE=<arquivo> node --max-old-space-size=4096 scripts/serve-measure.mjs
  ```
  Para parar, crie o arquivo de parada.
- **Cliente:** `next dev -p 9002`, na raiz.
- **Janela visível:** `node ferramentas/celular.mjs --largura 1280 --altura 800`. Controle na porta 9444; `POST /foto {"arquivo": "<caminho absoluto>"}`.
  - **Atenção:** na última sessão o `/foto` travou (não respondia). Ao retomar, verifique se a janela responde e reabra-a se for preciso.

**Regenerar o mundo ao vivo:** pare o servidor antes. Leva ~4 min.

```bash
DATABASE_URL=.../prismma_live node --max-old-space-size=6144 dist/main/regenerate-world.js --confirm --operator <quem>
```

**Prévia do mundo em PNG:**

```bash
node scripts/world-preview.mjs --out <arquivo.png> [--crop q,r,raio --scale 4]
```

As prévias ficam em `previas/`, que não vai para o git.

## Regras que valem sempre

- **Commits:**
  - em português, no padrão Conventional Commits;
  - `git -c safe.directory=...` em cada comando;
  - autor "Isaac Oliveira";
  - rodapé `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Nunca versionar** `download.zip` nem `Downloads/`.
- **Chaves Pixellab/Brave expostas:** quem rotaciona é o PO; não mexer nelas.
- **Fora do escopo:** `D:\PRISMMA`, `_DEF` e `_FIREBASE` são outro projeto.
- **Sem viagem instantânea:** sem fast-travel nem portais de viagem (DEC-84). Os portais de masmorra continuam (DEC-85).
- **Interface no PC:** ações em menu flutuante junto do mouse.
- **Desempenho:** features primeiro, mas cada caminho quente é medido antes e depois (DEC-79/80).
- **Originalidade:** mecânicas de gênero sim; cópia de jogo existente não (nomes, arte, textos).
- **Autonomia:** DEC-65 e DEC-73 a DEC-76 permitem escrever, implementar e provar specs com decisões provisórias registradas. Parar só no que só o PO decide.
