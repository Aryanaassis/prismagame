# Runbook: spec 022 I2 (recrutamento, página pública, texto interno)

> **Para quem é:** quem pegou a tarefa 1 da fila do [handoff](handoff.md). Siga os passos **em ordem**, sem pular.
> **Como usar:**
> - cada passo tem 4 partes: **Faça**, **Código**, **Confira** e **Se falhar**;
> - só avance quando o **Confira** do passo der o resultado esperado;
> - o código abaixo foi escrito contra o código real de 2026-12-10 (commit `425c9ec`). Ele é um ponto de partida exato, não uma garantia: compile e rode os testes a cada passo.
>
> **Escopo:** a spec [`022-clas-alianca/spec.md`](../specs/022-clas-alianca/spec.md), Escopo 2 e 3.
> **Fora do escopo do I2:** circulares (I3), tesouraria (I4), diplomacia (I5) e ranking por pontos (I6).

---

## Mapa da tarefa

```text
domínio (já pronto no stash) → portas (já prontas no stash) → memória → PostgreSQL → contrato → casos de uso → HTTP → cliente → portões → prova ao vivo
```

**Arquivos que você vai tocar** (o caminho do servidor parte de `server/`):

| # | Arquivo | O que muda |
|---|---|---|
| 1 | `src/domain/clan.ts` | já vem do stash (rejeições e `APPLICATION_MAX`) |
| 2 | `src/application/clan-ports.ts` | já vem do stash (tipos e métodos novos) |
| 3 | `src/adapters/http/errors.ts` | já vem do stash (409/404) + você acrescenta 2 linhas |
| 4 | `migrations/028_clan_recruitment.sql` | já vem do stash |
| 5 | `src/adapters/memory/memory-clans.ts` | funções novas e campos novos |
| 6 | `src/adapters/memory/memory-state.ts` | campo `clanApplications` |
| 7 | `src/adapters/memory/memory-store.ts` | 4 métodos que delegam |
| 8 | `src/adapters/memory/memory-queries.ts` | 2 consultas que delegam |
| 9 | `src/adapters/postgres/pg-clan-store.ts` | funções novas e SQL |
| 10 | `src/adapters/postgres/pg-game-store.ts` | 4 métodos que delegam |
| 11 | `src/adapters/postgres/pg-game-queries.ts` | 2 consultas que delegam |
| 12 | `test/contract/game-store.contract.ts` e `test/contract/game-queries.contract.ts` | testes de contrato |
| 13 | `src/application/clans.ts` | 4 casos de uso novos + 3 ajustes |
| 14 | `test/application/clan-flow.test.ts` | testes dos casos de uso |
| 15 | `src/adapters/http/clan-routes.ts` | 4 comandos + 2 rotas públicas |
| 16 | `test/adapters/http-api.test.ts` | fluxo HTTP |
| 17 | cliente: `src/lib/game-client/protocol.ts`, `api.ts`, `clan-view.ts`, `src/components/play/ClanScreen.tsx` e os testes deles | tela |

**Antes de começar, prepare o terminal** (Git Bash):

```bash
export PATH="$(cygpath "$LOCALAPPDATA")/Programs/node-portable/node-v22.23.5-win-x64:$PATH"
cd "/d/Prismma Game 2"
node ferramentas/handoff-check.mjs     # esperado: VEREDITO: PASS
```

---

## Passo 1: restaurar o stash

**Faça:**

```bash
cd "/d/Prismma Game 2"
git -c "safe.directory=D:/Prismma Game 2" stash pop
git -c "safe.directory=D:/Prismma Game 2" status --short
```

**Confira:** o `status` mostra exatamente:

```text
 M server/src/adapters/http/errors.ts
 M server/src/application/clan-ports.ts
 M server/src/domain/clan.ts
?? previas/
?? server/migrations/028_clan_recruitment.sql
```

**Se falhar:**
- **"CONFLICT" ou "error":** rode `git -c "safe.directory=D:/Prismma Game 2" stash list`. Se o stash ainda aparece, nada se perdeu. Desfaça o que o pop deixou pela metade com `git -c "safe.directory=D:/Prismma Game 2" checkout -- server/` e pare: pergunte ao PO.
- **"No stash entries found":** o stash já foi restaurado antes. Confira se `server/migrations/028_clan_recruitment.sql` existe. Se existir, siga; se não, pare e pergunte ao PO.

**Depois, leia os 4 arquivos** do stash inteiros: `clan.ts` (só o topo, até `ClanIdentity`), `clan-ports.ts`, `errors.ts` e `028_clan_recruitment.sql`.

A partir daqui, `tsc` vai acusar erros nos adaptadores. É **esperado**: os passos 2 a 4 consertam isso.

---

## Passo 2: completar `errors.ts`

**Faça:** em `server/src/adapters/http/errors.ts`, dentro de `STATUS_BY_REASON`, logo depois de `CLAN_NOT_FOUND: 404,`, acrescente:

```ts
  RECRUITMENT_CLOSED: 409,
  NO_APPLICATION: 404,
```

**Por quê:** sem isso, as duas recusas sairiam como 422, o padrão. 409 é "conflito com o estado"; 404 é "não existe".

**Confira:** `grep -n "RECRUITMENT_CLOSED\|NO_APPLICATION" server/src/adapters/http/errors.ts` mostra as 2 linhas.

---

## Passo 3: adaptador em memória

### 3a. `server/src/adapters/memory/memory-clans.ts`

**Faça**, em ordem:

1. **Import:** troque a primeira linha de import por:

   ```ts
   import type { ClanApplication, ClanMember, ClanPublic, ClanScreen, ClanTexts, LockedClan, NewClan } from '../../application/clan-ports';
   import { CLAN_PAGE_SIZE } from '../../application/clan-ports';
   ```

   Se o lint reclamar de dois imports do mesmo módulo, junte num só.

2. **`ClanRow`:** acrescente 2 campos depois de `motd: string;`:

   ```ts
     recruiting: boolean;
     internalText: string;
   ```

3. **`ClanState`:** acrescente depois de `clanInvites`:

   ```ts
     /** Candidaturas pendentes, pelo personagem: uma por personagem (spec 022 I2). */
     clanApplications: Record<string, ClanApplication>;
   ```

4. **`lockClan`:** na linha do `return`, acrescente `recruiting: clan.recruiting`:

   ```ts
     return { id: clan.id, name: clan.name, tag: clan.tag, ranks: clan.ranks, members, pendingInvites, recruiting: clan.recruiting };
   ```

5. **`insertClan`:** no objeto gravado em `state.clans[clan.id]`, acrescente `recruiting: false, internalText: ''`.

6. **`deleteClan`:** acrescente, no fim da função:

   ```ts
     for (const [characterId, a] of Object.entries(state.clanApplications)) if (a.clanId === clanId) delete state.clanApplications[characterId];
   ```

7. **`setClanTexts`:** troque a assinatura para `texts: ClanTexts` e acrescente:

   ```ts
     if (texts.internalText !== undefined) clan.internalText = texts.internalText;
   ```

8. **Funções novas**, logo depois de `dropInvitesOf`:

   ```ts
   export function setRecruiting(state: MemoryState, clanId: string, open: boolean): void {
     const clan = state.clans[clanId];
     if (clan) clan.recruiting = open;
   }

   export function putApplication(state: MemoryState, application: ClanApplication): 'OK' | 'ALREADY_APPLIED' {
     if (state.clanApplications[application.characterId]) return 'ALREADY_APPLIED';
     if (!state.clans[application.clanId] || !state.characters[application.characterId]) throw new Error('candidatura para clã ou personagem inexistente');
     state.clanApplications[application.characterId] = { ...application };
     return 'OK';
   }

   export function takeApplication(state: MemoryState, clanId: string, characterId: string): boolean {
     const row = state.clanApplications[characterId];
     if (!row || row.clanId !== clanId) return false;
     delete state.clanApplications[characterId];
     return true;
   }

   export function dropApplicationOf(state: MemoryState, characterId: string): string | null {
     const row = state.clanApplications[characterId];
     if (!row) return null;
     delete state.clanApplications[characterId];
     return row.clanId;
   }
   ```

9. **`forgetCharacters`:** logo depois da linha que apaga os convites dos `gone`, acrescente:

   ```ts
     for (const id of ids) delete state.clanApplications[id];
   ```

10. **`clanScreen`:** são 2 mudanças.

    **(a)** No ramo **sem clã** (o `if (!membership || !clan)`), antes do `return`, calcule a candidatura:

    ```ts
        const mine = state.clanApplications[characterId];
        const target = mine ? state.clans[mine.clanId] : undefined;
        const application = mine && target ? { clanId: mine.clanId, name: target.name, tag: target.tag, message: mine.message } : null;
        return { clan: null, rankId: null, invitations, application };
    ```

    **(b)** No ramo **com clã**, antes de montar `view`:

    ```ts
      const applications = Object.values(state.clanApplications)
        .filter((a) => a.clanId === clan.id)
        .map((a) => ({ characterId: a.characterId, name: name(a.characterId), message: a.message, at: a.at }))
        .sort((a, b) => a.at - b.at || a.characterId.localeCompare(b.characterId));
    ```

    Depois acrescente ao objeto `view`: `recruiting: clan.recruiting, internalText: clan.internalText, applications`. Por fim, troque o `return` final por:

    ```ts
      return { clan: view, rankId: membership.rankId, invitations: [], application: null };
    ```

11. **Página pública e lista**, no fim do arquivo:

    ```ts
    function publicOf(state: MemoryState, clan: ClanRow): ClanPublic {
      const members = Object.entries(state.clanMembers).filter(([, m]) => m.clanId === clan.id);
      const leaderId = members.find(([, m]) => m.rankId === FOUNDER_RANK)?.[0];
      return {
        id: clan.id,
        name: clan.name,
        tag: clan.tag,
        description: clan.description,
        recruiting: clan.recruiting,
        memberCount: members.length,
        leader: leaderId ? (state.characters[leaderId]?.name ?? leaderId) : '',
        createdAt: clan.createdAt,
      };
    }

    export function publicClan(state: MemoryState, clanId: string): ClanPublic | null {
      const clan = state.clans[clanId];
      return clan ? publicOf(state, clan) : null;
    }

    /** Os que recrutam primeiro; depois mais membros; depois o nome (a mesma ordem do PostgreSQL). */
    export function listClans(state: MemoryState, page: number): { clans: ClanPublic[]; total: number } {
      const all = Object.values(state.clans)
        .map((c) => publicOf(state, c))
        .sort((a, b) => Number(b.recruiting) - Number(a.recruiting) || b.memberCount - a.memberCount || a.name.localeCompare(b.name));
      return { clans: all.slice(page * CLAN_PAGE_SIZE, (page + 1) * CLAN_PAGE_SIZE), total: all.length };
    }
    ```

    **Atenção à ordem por nome:** `localeCompare` em JS e `ORDER BY` no PostgreSQL podem ordenar acentos diferente. Nos testes de contrato, use nomes sem acento e com a primeira letra diferente, para a ordem não depender disso.

### 3b. `server/src/adapters/memory/memory-state.ts`

**Faça:**
1. Na interface `MemoryState`, depois de `clanInvites: ClanState['clanInvites'];`, acrescente `clanApplications: ClanState['clanApplications'];`.
2. Em `stateFromSeed`, no objeto inicial, troque `clanInvites: {} }` por `clanInvites: {}, clanApplications: {} }`.

**Não precisa mexer na transação** (`memory-unit-of-work.ts`): ela cuida sozinha de toda chave nova do estado.

### 3c. `server/src/adapters/memory/memory-store.ts`

**Faça:**
1. Troque o tipo de `setClanTexts` para `texts: ClanTexts` (importe `ClanTexts` de `clan-ports`).
2. Acrescente, depois de `dropInvitesOf`, 4 métodos no mesmo estilo (sempre `this.beforeCall('<nome>')` primeiro):

```ts
  async setRecruiting(clanId: string, open: boolean): Promise<void> {
    this.beforeCall('setRecruiting');
    clans.setRecruiting(this.state, clanId, open);
  }

  async putApplication(application: ClanApplication): Promise<'OK' | 'ALREADY_APPLIED'> {
    this.beforeCall('putApplication');
    return clans.putApplication(this.state, application);
  }

  async takeApplication(clanId: string, characterId: string): Promise<boolean> {
    this.beforeCall('takeApplication');
    return clans.takeApplication(this.state, clanId, characterId);
  }

  async dropApplicationOf(characterId: string): Promise<string | null> {
    this.beforeCall('dropApplicationOf');
    return clans.dropApplicationOf(this.state, characterId);
  }
```

### 3d. `server/src/adapters/memory/memory-queries.ts`

**Faça:** ao lado de `clanScreen` (linha 29), acrescente:

```ts
  async publicClan(clanId: string): Promise<ClanPublic | null> {
    return publicClan(this.read(), clanId);
  }

  async listClans(page: number): Promise<{ clans: readonly ClanPublic[]; total: number }> {
    return listClans(this.read(), page);
  }
```

Ajuste os imports: `ClanPublic` de `clan-ports`; `publicClan` e `listClans` de `./memory-clans`.

**Confira o passo 3:**

```bash
cd "/d/Prismma Game 2/server"
node ../node_modules/typescript/bin/tsc -p tsconfig.json --noEmit 2>&1 | grep -c "memory"
```

O esperado é **0**: só sobram erros nos arquivos `postgres`.

**Se falhar:** leia a mensagem do `tsc`. Quase sempre é um campo que falta num objeto (`recruiting`, `internalText`, `applications` ou `application`) ou um import.

---

## Passo 4: adaptador PostgreSQL

### 4a. `server/src/adapters/postgres/pg-clan-store.ts`

**Faça:**

1. **Imports:** acrescente `ClanApplication`, `ClanPublic` e `ClanTexts` ao import de `clan-ports`, e também o valor `CLAN_PAGE_SIZE`.

2. **`lockClan`:**
   - no tipo da linha do `query<...>`, acrescente `recruiting: boolean`;
   - no `SELECT`, troque `SELECT c.id, c.clan_name, c.tag, c.ranks, c.default_rank,` por `SELECT c.id, c.clan_name, c.tag, c.ranks, c.default_rank, c.recruiting,`;
   - no `return`, acrescente `recruiting: row.recruiting`.

3. **`setClanTexts`:** troque o corpo inteiro por:

   ```ts
   export async function setClanTexts(tx: SqlTx, clanId: string, texts: ClanTexts): Promise<void> {
     await tx.query('UPDATE clans SET description = COALESCE($2, description), motd = COALESCE($3, motd), internal_text = COALESCE($4, internal_text) WHERE id = $1', [
       clanId,
       texts.description ?? null,
       texts.motd ?? null,
       texts.internalText ?? null,
     ]);
   }
   ```

4. **Funções novas**, depois de `takeInvite`:

   ```ts
   export async function setRecruiting(tx: SqlTx, clanId: string, open: boolean): Promise<void> {
     await tx.query('UPDATE clans SET recruiting = $2 WHERE id = $1', [clanId, open]);
   }

   export async function putApplication(tx: SqlTx, a: ClanApplication): Promise<'OK' | 'ALREADY_APPLIED'> {
     const { rows } = await tx.query(
       `INSERT INTO clan_applications (character_id, clan_id, message, created_at) VALUES ($1, $2, $3, ${ms('$4')}) ON CONFLICT DO NOTHING RETURNING character_id`,
       [a.characterId, a.clanId, a.message, a.at],
     );
     return rows.length > 0 ? 'OK' : 'ALREADY_APPLIED';
   }

   export async function takeApplication(tx: SqlTx, clanId: string, characterId: string): Promise<boolean> {
     const { rows } = await tx.query('DELETE FROM clan_applications WHERE clan_id = $1 AND character_id = $2 RETURNING character_id', [clanId, characterId]);
     return rows.length > 0;
   }

   export async function dropApplicationOf(tx: SqlTx, characterId: string): Promise<string | null> {
     const { rows } = await tx.query<{ clan_id: string }>('DELETE FROM clan_applications WHERE character_id = $1 RETURNING clan_id', [characterId]);
     return rows[0]?.clan_id ?? null;
   }
   ```

5. **`forgetCharactersOf`:** **não mexa**. A tabela tem `ON DELETE CASCADE` para `characters` e para `clans`, então candidaturas de personagens e de clãs apagados somem sozinhas.

6. **`clanScreen`:** são 3 mudanças.

   **(a)** No `json_build_object` do clã, depois de `'defaultRank', c.default_rank,`, acrescente:

   ```sql
   'recruiting', c.recruiting, 'internalText', c.internal_text,
   'applications', COALESCE((SELECT json_agg(json_build_object('characterId', a.character_id, 'name', ch.char_name, 'message', a.message, 'at', ${EPOCH_MS('a.created_at')})
                                ORDER BY a.created_at, a.character_id)
                               FROM clan_applications a JOIN characters ch ON ch.id = a.character_id WHERE a.clan_id = c.id), '[]'::json),
   ```

   **(b)** Depois da coluna `AS invitations`, acrescente uma vírgula e a coluna:

   ```sql
   (SELECT json_build_object('clanId', c.id, 'name', c.clan_name, 'tag', c.tag, 'message', a.message)
      FROM clan_applications a JOIN clans c ON c.id = a.clan_id WHERE a.character_id = $1 AND m.clan_id IS NULL) AS application
   ```

   **(c)** No tipo da linha, acrescente `application: ClanScreen['application']`. Nos dois `return`:
   - sem clã: `{ clan: null, rankId: null, invitations: row?.invitations ?? [], application: row?.application ?? null }`;
   - com clã: acrescente `application: null`. Em `clan`, converta as datas: `applications: row.clan.applications.map((a) => ({ ...a, at: Number(a.at) }))`.

7. **Página pública e lista**, no fim do arquivo:

   ```ts
   const PUBLIC_COLUMNS = `c.id, c.clan_name AS name, c.tag, c.description, c.recruiting, ${EPOCH_MS('c.created_at')} AS created_at,
       (SELECT COUNT(*)::int FROM clan_members m WHERE m.clan_id = c.id) AS member_count,
       COALESCE((SELECT ch.char_name FROM clan_members m JOIN characters ch ON ch.id = m.character_id WHERE m.clan_id = c.id AND m.rank_id = 0), '') AS leader`;

   type PublicRow = { id: string; name: string; tag: string; description: string; recruiting: boolean; created_at: string | number; member_count: number; leader: string };
   const publicOf = (r: PublicRow): ClanPublic => ({ id: r.id, name: r.name, tag: r.tag, description: r.description, recruiting: r.recruiting, memberCount: r.member_count, leader: r.leader, createdAt: Number(r.created_at) });

   export async function publicClan(tx: SqlTx, clanId: string): Promise<ClanPublic | null> {
     const { rows } = await tx.query<PublicRow>(`SELECT ${PUBLIC_COLUMNS} FROM clans c WHERE c.id = $1`, [clanId]);
     return rows[0] ? publicOf(rows[0]) : null;
   }

   export async function listClans(tx: SqlTx, page: number): Promise<{ clans: ClanPublic[]; total: number }> {
     const { rows } = await tx.query<PublicRow & { total: number }>(
       `SELECT ${PUBLIC_COLUMNS}, COUNT(*) OVER ()::int AS total FROM clans c
         ORDER BY c.recruiting DESC, member_count DESC, c.clan_name LIMIT $1 OFFSET $2`,
       [CLAN_PAGE_SIZE, page * CLAN_PAGE_SIZE],
     );
     const total = rows[0]?.total ?? (await tx.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM clans')).rows[0]!.n;
     return { clans: rows.map(publicOf), total };
   }
   ```

   **Atenção:** se o `id` do clã chegar como algo que não é UUID (ex.: `"abc"`), o PostgreSQL lança erro de tipo. A rota HTTP do passo 7 já filtra o formato. Se mesmo assim der erro com ids válidos de outro formato, troque `WHERE c.id = $1` por `WHERE c.id::text = $1`.

### 4b. `server/src/adapters/postgres/pg-game-store.ts`

**Faça:**
1. Troque o tipo de `setClanTexts` (linha 195) para `ClanTexts`.
2. Acrescente, no mesmo estilo de `putInvite`:

```ts
  setRecruiting(clanId: string, open: boolean): Promise<void> {
    return clans.setRecruiting(this.tx, clanId, open);
  }

  putApplication(application: ClanApplication): Promise<'OK' | 'ALREADY_APPLIED'> {
    return clans.putApplication(this.tx, application);
  }

  takeApplication(clanId: string, characterId: string): Promise<boolean> {
    return clans.takeApplication(this.tx, clanId, characterId);
  }

  dropApplicationOf(characterId: string): Promise<string | null> {
    return clans.dropApplicationOf(this.tx, characterId);
  }
```

### 4c. `server/src/adapters/postgres/pg-game-queries.ts`

**Faça:** ao lado de `clanScreen` (linha 61):

```ts
  publicClan(clanId: string): Promise<ClanPublic | null> {
    return readOnly(this.db, (tx) => publicClan(tx, clanId));
  }

  listClans(page: number): Promise<{ clans: readonly ClanPublic[]; total: number }> {
    return readOnly(this.db, (tx) => listClans(tx, page));
  }
```

**Confira o passo 4:** `node ../node_modules/typescript/bin/tsc -p tsconfig.json --noEmit` termina **sem erro**. Se aparecer erro em teste antigo, é o passo 5.

---

## Passo 5: consertar e escrever os testes de contrato

### 5a. Testes antigos que vão quebrar (é esperado)

| Onde | Por quê | Conserto |
|---|---|---|
| `test/contract/game-store.contract.ts`, por volta da linha 605: `expect(await tx((s) => s.lockClan(K1))).toEqual({ ... pendingInvites: 0 })` | `lockClan` agora devolve `recruiting` | acrescente `recruiting: false` ao objeto esperado |
| `test/contract/game-queries.contract.ts`, linhas 209 e 241: `toEqual({ clan: null, rankId: null, invitations: ... })` | a tela agora tem `application` | acrescente `application: null` |
| Toda comparação exata de `clanScreen(...).clan` | o clã ganhou `recruiting`, `internalText` e `applications` | acrescente `recruiting: false, internalText: '', applications: []` |

**Para achar todos**, rode `npm test -- test/contract` e conserte cada falha que fale em `recruiting`, `internalText`, `applications` ou `application`.

### 5b. Teste novo do store

**Onde:** `test/contract/game-store.contract.ts`, dentro do `describe('Clãs (specs 021 e 022)'`, logo depois do teste `'convites: ...'`. As constantes `K1`, `K2`, `C1` a `C3`, `orla` e `found()` já existem no bloco.

```ts
      it('spec 022 I2: candidaturas: uma por personagem; tirar diz se existia; recrutar liga e desliga; textos internos', async () => {
        await found();
        expect(await tx((s) => s.insertClan({ ...orla, id: K2, name: 'Outros', nameKey: 'outros', nameSkeleton: 'outros', tag: 'OUT' }))).toBe('OK');
        expect((await tx((s) => s.lockClan(K1)))?.recruiting).toBe(false);
        await tx((s) => s.setRecruiting(K1, true));
        expect((await tx((s) => s.lockClan(K1)))?.recruiting).toBe(true);
        expect(await tx((s) => s.putApplication({ clanId: K1, characterId: C2, message: 'Quero entrar', at: 2_000 }))).toBe('OK');
        expect(await tx((s) => s.putApplication({ clanId: K2, characterId: C2, message: 'Outro', at: 2_001 }))).toBe('ALREADY_APPLIED');
        expect(await tx((s) => s.takeApplication(K2, C2))).toBe(false);
        expect(await tx((s) => s.takeApplication(K1, C2))).toBe(true);
        expect(await tx((s) => s.takeApplication(K1, C2))).toBe(false);
        expect(await tx((s) => s.putApplication({ clanId: K1, characterId: C3, message: 'Oi', at: 3_000 }))).toBe('OK');
        expect(await tx((s) => s.dropApplicationOf(C3))).toBe(K1);
        expect(await tx((s) => s.dropApplicationOf(C3))).toBeNull();
        await tx((s) => s.setClanTexts(K1, { internalText: 'Só para nós' }));
        // apagar o clã apaga as candidaturas para ele
        expect(await tx((s) => s.putApplication({ clanId: K2, characterId: C3, message: 'Oi', at: 4_000 }))).toBe('OK');
        await tx((s) => s.deleteClan(K2));
        expect(await tx((s) => s.dropApplicationOf(C3))).toBeNull();
      });
```

### 5c. Teste novo das consultas

**Onde:** `test/contract/game-queries.contract.ts`. Abra o arquivo e veja como o teste da linha 209 em diante prepara um clã (com o `store` e os ids `C1`, `K2` etc.). Use **a mesma preparação** e escreva um teste que confira:

1. `clanScreen` de quem tem candidatura e não tem clã → `application` com `clanId`, `name`, `tag` e `message`;
2. `clanScreen` de um membro → `clan.applications` com `characterId`, `name`, `message` e `at`, das mais antigas para as mais novas, além de `clan.recruiting` e `clan.internalText`;
3. `publicClan(K)` → `{ id, name, tag, description, recruiting, memberCount, leader, createdAt }`; `publicClan` de um id de clã que não existe (um UUID válido qualquer) → `null`;
4. `listClans(0)` → os que recrutam primeiro, depois por membros; `total` certo. `listClans(1)` com menos de 21 clãs → `clans: []` e o mesmo `total`.

**Confira o passo 5:**

```bash
cd "/d/Prismma Game 2/server"
npm test -- test/contract
```

O esperado é tudo verde, **nos dois adaptadores**: o nome do `describe` aparece duas vezes, uma com "memória" e outra com "PGlite".

**Se falhar:**
- **Passa na memória e falha no PGlite:** quase sempre é o SQL (vírgula, alias ou conversão de data com `Number(...)`). Compare com a função de convite que já funciona.
- **Ordem diferente entre os dois:** reveja a nota sobre `localeCompare` do passo 3a.

---

## Passo 6: casos de uso (`server/src/application/clans.ts`)

**Faça:**

1. **Imports:**
   - acrescente `APPLICATION_MAX` ao import de `'../domain/clan'`;
   - acrescente `recruitment?` ao tipo de `editClanTexts` (ver item 4).

2. **Toda entrada num clã apaga a candidatura.** Nos 2 lugares onde há `await cmd.store.dropInvitesOf(...)` (em `foundClan` e em `answerInvite`), acrescente logo abaixo:

   ```ts
       await cmd.store.dropApplicationOf(cmd.actor.characterId);
   ```

3. **Os 4 casos de uso novos.** Cole depois de `answerInvite`:

   ```ts
   /** Spec 022 I2: candidatar-se a um clã aberto. Uma candidatura por personagem; o texto é um recado curto. */
   export function applyToClan(deps: ClanDeps, input: ClanActor & { clanId: string; message: string }): Promise<ClanResult> {
     return run(deps, input, async (cmd) => {
       if (await cmd.store.membershipOf(cmd.actor.characterId)) return fail('ALREADY_IN_CLAN');
       const clan = await cmd.store.lockClan(input.clanId);
       if (!clan) return fail('CLAN_NOT_FOUND');
       if (!clan.recruiting) return fail('RECRUITMENT_CLOSED');
       const message = clanText(input.message, APPLICATION_MAX);
       if (message === null || message === '') return fail('INVALID_TEXT');
       const put = await cmd.store.putApplication({ clanId: clan.id, characterId: cmd.actor.characterId, message, at: cmd.now });
       if (put !== 'OK') return fail(put);
       await record(cmd, clan.id, 'APPLIED', [...memberIds(clan), cmd.actor.characterId], null);
       return { ok: true, clanId: clan.id };
     });
   }

   /** Retirar a própria candidatura (para tentar outro clã). */
   export function withdrawApplication(deps: ClanDeps, input: ClanActor): Promise<ClanResult> {
     return run(deps, input, async (cmd) => {
       const clanId = await cmd.store.dropApplicationOf(cmd.actor.characterId);
       if (!clanId) return fail('NO_APPLICATION');
       const clan = await cmd.store.lockClan(clanId);
       await record(cmd, clanId, 'APPLICATION_WITHDRAWN', [...(clan ? memberIds(clan) : []), cmd.actor.characterId], null);
       return { ok: true, clanId };
     });
   }

   /** Aceitar ou recusar uma candidatura: quem tem "aceitar candidaturas". Aceita, entra no rank padrão. */
   export function answerApplication(deps: ClanDeps, input: ClanActor & { targetCharacterId: string; accept: boolean }): Promise<ClanResult> {
     return run(deps, input, async (cmd) => {
       const own = await ownClan(cmd);
       if (!('clan' in own)) return own;
       if (!hasPermission(own.clan.ranks, own.rankId, 'ACCEPT_APPLICATIONS')) return fail('NOT_ALLOWED');
       if (!(await cmd.store.takeApplication(own.clan.id, input.targetCharacterId))) return fail('NO_APPLICATION');
       const who = [...memberIds(own.clan), input.targetCharacterId];
       if (!input.accept) {
         await record(cmd, own.clan.id, 'APPLICATION_DECLINED', who, null);
         return { ok: true, clanId: own.clan.id };
       }
       if (await cmd.store.membershipOf(input.targetCharacterId)) return fail('TARGET_IN_CLAN');
       await cmd.store.putMember(own.clan.id, { characterId: input.targetCharacterId, rankId: own.clan.ranks.defaultRank, joinedAt: cmd.now });
       await cmd.store.dropInvitesOf(input.targetCharacterId);
       await record(cmd, own.clan.id, 'JOINED', who, { action: 'CLAN_JOIN', after: { characterId: input.targetCharacterId, via: 'APPLICATION' } });
       return { ok: true, clanId: own.clan.id };
     });
   }

   /** Abrir ou fechar o clã para candidaturas: quem tem "editar textos" (decisão provisória, DEC-87). */
   export function setRecruitment(deps: ClanDeps, input: ClanActor & { open: boolean }): Promise<ClanResult> {
     return run(deps, input, async (cmd) => {
       const own = await ownClan(cmd);
       if (!('clan' in own)) return own;
       if (!hasPermission(own.clan.ranks, own.rankId, 'EDIT_TEXTS')) return fail('NOT_ALLOWED');
       await cmd.store.setRecruiting(own.clan.id, input.open);
       await record(cmd, own.clan.id, input.open ? 'RECRUITING_OPEN' : 'RECRUITING_CLOSED', memberIds(own.clan), null);
       return { ok: true, clanId: own.clan.id };
     });
   }
   ```

   **Cuidado com o retorno sem efeito:** em `answerApplication`, o `TARGET_IN_CLAN` depois do `takeApplication` devolve recusa. Como cada caso de uso roda numa transação, confira se a recusa (retorno sem exceção) desfaz o `takeApplication`. Olhe `memory-unit-of-work.ts`: ali a camada só é aplicada no fim, então **o take fica gravado**.
   - Isso é aceitável: a candidatura de quem já está em clã não serve mais.
   - Se preferir que nada mude, mova o `membershipOf` para **antes** do `takeApplication`.
   - **Recomendado:** mover para antes. É o padrão dos outros casos de uso: confere tudo, depois muda.

4. **`editClanTexts` com texto interno.** São 3 ajustes:
   - na assinatura, acrescente `internalText?: string`;
   - antes das validações, acrescente:
     ```ts
         if (input.internalText !== undefined && !hasPermission(own.clan.ranks, own.rankId, 'EDIT_TEXTS')) return fail('NOT_ALLOWED');
     ```
   - calcule `const internalText = input.internalText === undefined ? undefined : clanText(input.internalText, max);`, inclua `internalText === null` na checagem de `INVALID_TEXT` e mande `...(internalText === undefined ? {} : { internalText })` no `setClanTexts`.

5. **Gauntlet:** `editClanTexts` pode passar de complexidade 12 com o campo novo. Se o Gauntlet reprovar, extraia uma função `textsOf(input, max)` que devolve `{ texts } | 'INVALID_TEXT'`.

### 6b. Testes (`server/test/application/clan-flow.test.ts`)

**Faça:**
1. Acrescente `answerApplication`, `applyToClan`, `setRecruitment` e `withdrawApplication` ao import de `'../../src/application/clans'`.
2. Cole, no fim do `describe('clãs (spec 021)'`, antes do último `});`:

```ts
  it('spec 022 I2: o Recrutador aceita a candidatura e não expulsa; clã fechado recusa; recusas da candidatura', async () => {
    const w = world();
    const clanId = await founded(w);
    await joined(w, clanId, 'c2');
    // c2 vira Recrutador: só "aceitar candidaturas"
    const ranks = [{ id: 1, name: 'Oficial', perms: bitsOf('INVITE', 'ACCEPT_APPLICATIONS', 'KICK', 'EDIT_MOTD') }, { name: 'Recrutador', perms: bitsOf('ACCEPT_APPLICATIONS') }, { id: 2, name: 'Membro', perms: 0 }];
    expect(await editRanks(w.deps, { ...as('c1'), ranks })).toEqual({ ok: true, clanId });
    expect(await manageMember(w.deps, { ...as('c1'), action: 'SET_RANK', targetCharacterId: 'c2', rankId: 3 })).toEqual({ ok: true, clanId });
    // fechado
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: 'Oi' })).toEqual({ ok: false, reason: 'RECRUITMENT_CLOSED' });
    expect(await setRecruitment(w.deps, { ...as('c2'), open: true })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await setRecruitment(w.deps, { ...as('c1'), open: true })).toEqual({ ok: true, clanId });
    // recusas da candidatura
    expect(await applyToClan(w.deps, { ...as('c3'), clanId: 'nao-existe', message: 'Oi' })).toEqual({ ok: false, reason: 'CLAN_NOT_FOUND' });
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: '   ' })).toEqual({ ok: false, reason: 'INVALID_TEXT' });
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: 'x'.repeat(201) })).toEqual({ ok: false, reason: 'INVALID_TEXT' });
    expect(await applyToClan(w.deps, { ...as('c2'), clanId, message: 'Oi' })).toEqual({ ok: false, reason: 'ALREADY_IN_CLAN' });
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: 'Quero caçar com vocês' })).toEqual({ ok: true, clanId });
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: 'De novo' })).toEqual({ ok: false, reason: 'ALREADY_APPLIED' });
    // o Recrutador aceita: entra no rank padrão; e não consegue expulsar
    expect(await answerApplication(w.deps, { ...as('c2'), targetCharacterId: 'c3', accept: true })).toEqual({ ok: true, clanId });
    expect(await rankOf(w, 'c3')).toBe(2);
    expect(await manageMember(w.deps, { ...as('c2'), action: 'KICK', targetCharacterId: 'c3' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await answerApplication(w.deps, { ...as('c2'), targetCharacterId: 'c3', accept: true })).toEqual({ ok: false, reason: 'NO_APPLICATION' });
    expect(w.uow.snapshot().audit.at(-1)).toMatchObject({ action: 'CLAN_JOIN', target: clanId });
  });

  it('spec 022 I2: retirar a candidatura; recusar; entrar por convite apaga a candidatura; texto interno', async () => {
    const w = world();
    const clanId = await founded(w);
    expect(await setRecruitment(w.deps, { ...as('c1'), open: true })).toEqual({ ok: true, clanId });
    expect(await withdrawApplication(w.deps, as('c4'))).toEqual({ ok: false, reason: 'NO_APPLICATION' });
    expect((await applyToClan(w.deps, { ...as('c4'), clanId, message: 'Oi' })).ok).toBe(true);
    expect(await withdrawApplication(w.deps, as('c4'))).toEqual({ ok: true, clanId });
    expect((await applyToClan(w.deps, { ...as('c4'), clanId, message: 'Oi' })).ok).toBe(true);
    expect(await answerApplication(w.deps, { ...as('c1'), targetCharacterId: 'c4', accept: false })).toEqual({ ok: true, clanId });
    expect(await rankOf(w, 'c4')).toBeNull();
    // candidatura pendente + convite aceito: a candidatura some
    expect((await applyToClan(w.deps, { ...as('c4'), clanId, message: 'Oi' })).ok).toBe(true);
    await joined(w, clanId, 'c4');
    expect(await withdrawApplication(w.deps, as('c4'))).toEqual({ ok: false, reason: 'NO_APPLICATION' });
    // texto interno: quem edita textos; Membro não
    expect(await editClanTexts(w.deps, { ...as('c1'), internalText: 'Reunião no rio' })).toEqual({ ok: true, clanId });
    expect(await editClanTexts(w.deps, { ...as('c4'), internalText: 'x' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(w.uow.snapshot().clans[clanId]).toMatchObject({ internalText: 'Reunião no rio', recruiting: true });
  });
```

**Confira:** `npm test -- test/application/clan-flow.test.ts` fica todo verde.

**Se falhar:**
- **`rankOf(w, 'c3')` não dá 2:** o rank padrão mudou na sua edição de ranks. Confira o `defaultRank` com `w.uow.snapshot().clans[clanId].ranks`.
- **`'nao-existe'` lança em vez de recusar:** na memória não lança. Se lançar, é porque o teste está no PostgreSQL. Este arquivo usa só memória (`buildWorld`).

---

## Passo 7: rotas HTTP (`server/src/adapters/http/clan-routes.ts`)

**Faça:**

1. **Import:** acrescente `answerApplication`, `applyToClan`, `setRecruitment` e `withdrawApplication`.

2. **`SCHEMAS`:** acrescente 3 entradas e troque `texts`:

   ```ts
     apply: body({ clanId: ID, message: TEXT }, ['clanId', 'message']),
     application: body({ characterId: ID, accept: { type: 'boolean' } }, ['characterId', 'accept']),
     recruitment: body({ open: { type: 'boolean' } }, ['open']),
     texts: body({ description: TEXT, motd: TEXT, internalText: TEXT }, []),
   ```

3. **Comandos**, depois de `texts`:

   ```ts
     command<{ clanId: string; message: string }>('apply', SCHEMAS.apply, (who, b) => applyToClan(deps.game, { ...who, ...b }));
     command<unknown>('withdraw', null, (who) => withdrawApplication(deps.game, who));
     command<{ characterId: string; accept: boolean }>('application', SCHEMAS.application, (who, b) => answerApplication(deps.game, { ...who, targetCharacterId: b.characterId, accept: b.accept }));
     command<{ open: boolean }>('recruitment', SCHEMAS.recruitment, (who, b) => setRecruitment(deps.game, { ...who, open: b.open }));
   ```

   Ajuste também o tipo de `texts` para `{ description?: string; motd?: string; internalText?: string }`.

4. **Rotas públicas.** Exigem sessão, mas não precisam ser dono de um personagem. Cole no fim de `registerClanRoutes`:

   ```ts
     app.get<{ Params: { clanId: string } }>('/v1/clans/:clanId', { schema: { params: body({ clanId: ID }, ['clanId']) } }, async (request, res) => {
       if (!(await requireSession(deps.accounts, request, res))) return res;
       const clan = await deps.queries.publicClan(request.params.clanId);
       return clan ? res.send(clan) : res.code(404).send({ error: 'CLAN_NOT_FOUND' });
     });
     app.get<{ Querystring: { page?: number } }>(
       '/v1/clans',
       { schema: { querystring: { type: 'object', additionalProperties: false, properties: { page: { type: 'integer', minimum: 0, maximum: 100000 } } } } },
       async (request, res) => {
         if (!(await requireSession(deps.accounts, request, res))) return res;
         return res.send(await deps.queries.listClans(request.query.page ?? 0));
       },
     );
   ```

5. **O id de clã no PostgreSQL é UUID.** O padrão `ID` aceita `[A-Za-z0-9_-]`, então um id como `abc` chegaria ao SQL e lançaria erro (500). Para a página pública, valide o formato UUID:

   ```ts
   const UUID = { type: 'string', pattern: '^[0-9a-fA-F-]{36}$' } as const;
   ```

   Use `UUID` no lugar de `ID` só em `/v1/clans/:clanId`. Antes, confira se os ids de clã dos testes HTTP são UUIDs: são gerados pelo `IdGenerator` do servidor de teste.

### 7b. Teste HTTP (`server/test/adapters/http-api.test.ts`)

**Faça:** perto da linha 630 há um teste de clãs com os helpers `clan(id, path, headers, payload)` e `screen(id, headers)`, as contas `ana` (cabeçalhos `a`) e `bia` (cabeçalhos `b`), e o `clanId` fundado. Logo depois do teste existente, escreva outro **copiando a preparação dele** (registro, login, moedas e fundação). Confira:

1. `POST .../clan/apply` de `bia` com o clã fechado → **409** `RECRUITMENT_CLOSED`;
2. `POST .../clan/recruitment` de `ana` com `{ open: true }` → **200**;
3. `POST .../clan/apply` de `bia` → **200**; de novo → **409** `ALREADY_APPLIED`;
4. `GET .../clan` de `ana` → `clan.applications` tem 1 item com o nome de `bia`;
5. `GET .../clan` de `bia` → `application.clanId` é o clã;
6. `GET /v1/clans/<clanId>` → **200** com `recruiting: true` e `memberCount: 1`; com um UUID que não existe → **404**;
7. `GET /v1/clans?page=0` → `total` ≥ 1;
8. `POST .../clan/application` de `ana` com `{ characterId: <id da bia>, accept: true }` → **200**; depois, `GET .../clan` de `bia` mostra o clã;
9. `POST .../clan/withdraw` de `bia` → **404** `NO_APPLICATION`;
10. sem sessão, `GET /v1/clans` → **401**.

**Confira:** `npm test -- test/adapters/http-api.test.ts` fica todo verde.

---

## Passo 8: cliente (Next.js, na raiz do projeto)

### 8a. `src/lib/game-client/protocol.ts`

**Faça:**
1. Em `ClanScreenData.clan`, acrescente:
   ```ts
       readonly recruiting: boolean;
       readonly internalText: string;
       readonly applications: readonly { readonly characterId: string; readonly name: string; readonly message: string; readonly at: number }[];
   ```
2. Em `ClanScreenData`, acrescente:
   ```ts
     readonly application: { readonly clanId: string; readonly name: string; readonly tag: string; readonly message: string } | null;
   ```
3. Crie a interface `ClanPublicData`, com os mesmos campos de `ClanPublic` do servidor: `id`, `name`, `tag`, `description`, `recruiting`, `memberCount`, `leader` e `createdAt`.
4. Em `ClanCommand`, acrescente `| 'apply' | 'withdraw' | 'application' | 'recruitment'`.

**Depois:** os fixtures que montam `ClanScreenData` vão quebrar no `tsc`. São `src/components/play/__fixtures__/session.ts` e os testes de `ClanScreen`, `PlayScreen` e `useGame`. Acrescente neles `application: null` e, no `clan`, `recruiting: false, internalText: '', applications: []`.

### 8b. `src/lib/game-client/api.ts`

**Faça:**
- na interface `GameApi`, perto da linha 70:
  ```ts
    publicClan(clanId: string): Promise<ApiResult<ClanPublicData>>;
    listClans(page: number): Promise<ApiResult<{ clans: readonly ClanPublicData[]; total: number }>>;
  ```
- na implementação, perto da linha 100:
  ```ts
      publicClan: (clanId) => call(fetchImpl, 'GET', `/v1/clans/${c(clanId)}`),
      listClans: (page) => call(fetchImpl, 'GET', `/v1/clans?page=${page}`),
  ```

### 8c. `src/lib/game-client/clan-view.ts`

**Faça:** em `CLAN_CHANGE_TEXT`, acrescente os textos do diário dos eventos novos:

```ts
  APPLIED: 'Clã: nova candidatura',
  APPLICATION_WITHDRAWN: 'Clã: candidatura retirada',
  APPLICATION_DECLINED: 'Clã: candidatura recusada',
  RECRUITING_OPEN: 'Clã: aberto a candidaturas',
  RECRUITING_CLOSED: 'Clã: fechado a candidaturas',
```

### 8d. `src/components/play/ClanScreen.tsx`

**Faça:**

1. **`NoClan`:** recebe também `application` e uma função `browse` (para listar os clãs).
   - **Com `application`:** mostre "Candidatura enviada a [TAG] Nome", o recado e o botão **Retirar**, que chama `act('withdraw')`.
   - **Sem `application`:** mostre a seção **"Clãs que recrutam"**:
     - a lista vem de `listClans(0)`, só os com `recruiting: true`;
     - cada clã mostra `[TAG] Nome · N membros` e o botão **Candidatar-se**;
     - o botão abre um campo de recado (até 200 caracteres) e chama `act('apply', { clanId, message })`.
   - **Para carregar a lista:** o `ClanScreen` recebe hoje `load` e `act`. Acrescente uma prop `browse(): Promise<{ clans: ClanPublicData[]; total: number } | null>`. O `PlayScreen.tsx` a monta como já monta `load`: procure onde `ClanScreen` é usado e onde `api.clan(...)` é chamado.

2. **`ClanView`:** são 4 mudanças.
   - a `TabsList` passa de `grid-cols-3` para `grid-cols-4`;
   - acrescente o gatilho `<TabsTrigger value="applications">{`Candidaturas (${clan.applications.length})`}</TabsTrigger>`;
   - na Visão Geral:
     - um interruptor **"Aberto a candidaturas"**, visível só com `can(ctx, 'EDIT_TEXTS')`, que chama `act('recruitment', { open })`;
     - o **Texto interno** com o mesmo componente `ClanText`: amplie o tipo de `field` para `'description' | 'motd' | 'internalText'`;
   - aba **Candidaturas**: uma lista com nome, recado e data. Clicar num item abre o `FloatingMenu`, perto do mouse, com **Aceitar** (`act('application', { characterId, accept: true })`) e **Recusar**. Só aparece com `can(ctx, 'ACCEPT_APPLICATIONS')`; sem a permissão, mostre só a lista.

   **Modelo do menu flutuante:** a aba Membros já abre o `FloatingMenu` ao clicar num membro. Copie o jeito (`memberMenu` em `clan-view.ts` e o estado do ponto do clique no componente).

3. **Testes** (`src/components/play/__tests__/ClanScreen.test.tsx`):
   - sem clã e com candidatura → mostra "Retirar", e o clique chama `act('withdraw')`;
   - sem clã, `browse` devolve 1 clã aberto → "Candidatar-se" e o recado chamam `act('apply', { clanId, message })`;
   - com clã e permissão → a aba Candidaturas lista e o menu aceita;
   - sem permissão → sem o menu;
   - o interruptor chama `act('recruitment', { open: true })`.

**Confira o passo 8:**

```bash
cd "/d/Prismma Game 2"
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -c "error"    # não pode passar do baseline (use o ratchet abaixo)
node ferramentas/tsc-ratchet.mjs                             # esperado: 64 (baseline 64), VEREDITO: PASS
npx jest src/components/play src/lib/game-client             # esperado: tudo verde
```

---

## Passo 9: portões finais

**Faça**, nesta ordem, e **todos** têm de dar verde:

```bash
# servidor
cd "/d/Prismma Game 2/server"
node ../node_modules/typescript/bin/tsc -p tsconfig.json --noEmit                                   # sem saída = OK
TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/prismma_test npm run test:coverage -- --maxWorkers=2
#   esperado: "Tests: ... passed"; 0 failed; linhas ≥ 95% e ramos ≥ 90% (eram 99,71 / 93,52)

# raiz
cd "/d/Prismma Game 2"
npx jest                                    # cliente inteiro
node ferramentas/gauntlet.mjs --tudo        # VEREDITO: PASS
node ferramentas/tsc-ratchet.mjs            # VEREDITO: PASS (64)
node ferramentas/validate.mjs               # VEREDITO: PASS
npx next build                              # sem erro
```

**Se falhar:**

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Cobertura de ramos < 90% | ramos novos sem teste (ex.: `publicClan` null, `takeApplication` de outro clã) | escreva o teste que falta; não baixe o limiar |
| Gauntlet: "complexidade > 12" | função com muitos `if` (provável `editClanTexts` ou o `clanScreen` da memória) | extraia funções menores |
| Gauntlet: "função > 50 linhas" | componente React grande | quebre em subcomponentes (`ApplicationsTab`, `RecruitingClans`) |
| Ratchet acima de 64 | erro de tipo novo no cliente | conserte o tipo; nunca rode o `--save-baseline` |
| `next build` falha | import de servidor no cliente, ou tipo | leia a primeira mensagem de erro |

---

## Passo 10: prova ao vivo

**Pré-requisito:** duas contas de teste, nunca a do PO, e uma delas com 100 moedas ou mais. Se não houver moedas, faça antes a tarefa 2 do handoff (seção 4.2).

**Faça:**
1. **Pare o servidor** (handoff 6.2).
2. **Rebuilde:**
   ```bash
   cd "/d/Prismma Game 2/server" && rm -rf dist && node ../node_modules/typescript/bin/tsc -p tsconfig.build.json
   ```
3. **Suba o servidor de novo.** A migração 028 é aplicada sozinha. Confira no log que não houve erro.
4. **No navegador, com a conta A:** abra a tela de Clã, funde o clã (se ainda não houver) e ligue "Aberto a candidaturas".
5. **Com a conta B:** abra a tela de Clã, veja o clã em "Clãs que recrutam", candidate-se com um recado e veja "Candidatura enviada".
6. **Com a conta A:** abra a aba Candidaturas, clique na candidatura, escolha **Aceitar** no menu flutuante e veja B na aba Membros.
7. **Tire a foto da janela** (handoff 6.3) em cada etapa importante.

**Se o servidor não subir:** leia o fim do log. "relation ... already exists" indica que a migração já rodou pela metade: pare e pergunte ao PO **antes** de mexer no banco `prismma_live`.

---

## Passo 11: registrar e publicar

**Faça:**

1. **`.specify/specs/022-clas-alianca/tasks.md`:** troque `- [ ] I2` por `- [x] I2`.

2. **`.mom/memory/decisions.json`:** acrescente, **no fim** da lista `decisions`:

   ```json
   {
     "id": "DEC-87",
     "date": "<AAAA-MM-DD de hoje>",
     "title": "Recrutamento do cla: quem abre e fecha; ordem da lista de clas (spec 022 I2)",
     "choice": "1) Abrir ou fechar o cla para candidaturas usa a permissao EDIT_TEXTS. 2) A lista de clas mostra os que recrutam primeiro, depois por membros e nome, em paginas de 20; o ranking por pontos vem no I6. 3) Aceitar uma candidatura poe no rank padrao, como o convite.",
     "rationale": "Decisoes provisorias sob a autonomia da DEC-65 (spec 022 I2); o PO pode mudar."
   }
   ```

   Confira se o JSON continua válido:

   ```bash
   node -e "JSON.parse(require('fs').readFileSync('.mom/memory/decisions.json','utf8'));console.log('ok')"
   ```

3. **`.specify/wiki/log.md`:** acrescente no fim:

   ```markdown
   ## <AAAA-MM-DD> — Spec 022 I2: recrutamento, página pública e texto interno

   - Clã aberto ou fechado; candidatura (uma por personagem, recado de até 200); quem tem "aceitar candidaturas" aceita ou recusa; entrar por qualquer caminho apaga a candidatura (DEC-87).
   - Página pública `GET /v1/clans/:id` e lista `GET /v1/clans?page=`; texto interno só para os membros.
   - Portões: <números da cobertura>; Gauntlet PASS; ratchet 64. Prova ao vivo: <feita / pendente e por quê>.
   ```

4. **Commit e push** (handoff 6.4), com a mensagem:

   ```text
   feat(clas): recrutamento, página pública e texto interno (spec 022 I2)

   - Candidaturas: uma por personagem; aceitar pelo rank com a permissão.
   - Clã aberto ou fechado; página pública e lista de clãs.
   - Texto interno só para os membros; DEC-87.

   Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
   ```

5. **[`handoff.md`](handoff.md):** atualize a seção 2 (o I2 ✅, os números novos) e a fila: o próximo item passa a ser o 2.

**Pronto.** Avise o PO numa mensagem curta: o que dá para fazer agora no jogo (candidatar-se a clãs), como testar e o que ficou pendente.
