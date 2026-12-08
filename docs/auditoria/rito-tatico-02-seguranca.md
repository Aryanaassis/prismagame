# Rito adversário tático 02 — Segurança/Hacker, auditor independente (spec 001)

> **Data:** 2026-12-07 · **Nível:** 1, tático · **Persona:** Segurança/Hacker (nova)
> **Auditor:** agente separado, sem o contexto da implementação e sem permissão de alterar o repositório (auditor ≠ autor, exigido pela T-503). Escolha do PO.
> **Alvo:** composição dev compilada do código em `main` (porta 8191) e leitura de `server/src` e `src/app/api`.

## Ataques da 1ª rodada

| # | Ataque | Resultado |
|---|--------|-----------|
| A1 | Cookie de sessão forjado; `Bearer` vazio | 401 / 401 ✔ |
| A2 | IDOR: GET, viewport, coleta, movimento e trava de skill com o personagem de outra conta | 403 em todos ✔ (id inexistente: 404) |
| A3 | Corrida no BUSY: 15 coletas em paralelo | 1×202 e 14×409; depois da resolução, +1 madeira e peso certo, sem duplicação ✔ |
| A4–A5 | Coleta fora do hex atual, recurso inexistente, movimento não adjacente ou para o mesmo hex | 422 em todos ✔ |
| A6 | Entradas malformadas (campos extras, tipos errados, `__proto__`, `../`, SQLi, raio 21, `text/plain`, JSON quebrado, HTML no nome, corpo de 20 KB) | 400 / 413 ✔ |
| A7 / A7b | Flood de 40 req/s: mesmo IP / `X-Forwarded-For` rotativo | 20×429 ✔ / **40×200** ✘ |
| A8 | Força bruta de login: mesmo IP / XFF rotativo | 429 depois de 10 ✔ / **nunca 429** ✘ |
| A9 | WS com Origin maligna, ausente ou `null`, sem sessão; 6ª conexão | 403/403/403/401; 429 ✔ |
| A9b / A16 | WS: quadro de 5.000 bytes (maxPayload 1.024) / 1 byte `0xFF` (UTF-8 inválido) | **processo do servidor caiu** ✘ |
| A10 | Rotas admin sem o papel | 403 / 401 ✔ |
| A11 | Exclusão e exportação de conta alheia | não há rota com id de outra conta ✔ |
| A14 | Token depois do logout; atributos do cookie | 401; `HttpOnly; SameSite=Strict` ✔ |
| A15 | 30 personagens numa conta | todos criados, sem limite ✘ |

Revisão de código das resoluções em PostgreSQL (`FOR UPDATE`, transição condicional `PENDING→RESOLVING`, débito só com saldo): nenhum caminho de duplicação.

## Achados e correções

| ID | Classe | Achado | Correção | Estado |
|----|--------|--------|----------|--------|
| S-01 | **CRÍTICO** | Um quadro WS malformado derrubava o processo autoritativo inteiro: o socket não tinha ouvinte de `'error'` | `event-gateway.ts`: `ws.on('error')` encerra só aquela conexão e registra; `wss.on('error')`. Teste `ws-gateway.test.ts` "rito RT01 S-01" (reproduz os dois ataques e prova que os outros jogadores seguem recebendo) | corrigido |
| S-02 | MAIOR | Limites de taxa só por IP: com IPs rotativos, força bruta ilimitada contra uma conta. Em produção sem `TRUST_PROXY` atrás do Next, todos dividem o limite do proxy | limite de login por conta (e-mail normalizado), 10 por 15 min, além do limite por IP; teste "rito RT01 S-02". Aviso no boot de produção sem `TRUST_PROXY` | corrigido (o aviso não impede a subida: o IP do proxy depende da implantação) |
| S-03 | MAIOR | O proxy Pixellab do Next não exige sessão: qualquer cliente consome a cota paga | desligado em produção (`isPixellabProxyEnabled`), com teste | corrigido |
| S-04 | MENOR | Personagens ilimitados por conta, com nomes únicos no mundo todo (reserva de nomes em massa) | PO decidiu 3 por conta (DEC-44): 409 `CHARACTER_LIMIT`; contagem sob trava do jogador (contrato concorrente em memória e PGlite) | corrigido |
| S-05 | MENOR | O mapa do limitador de taxa nunca era podado | poda das janelas vencidas a cada janela; teste `rate-limiter.test.ts` | corrigido |
| S-06 | MENOR | 403 para personagem alheio e 404 para inexistente revelavam que o id existe | personagem alheio responde 404 `CHARACTER_NOT_FOUND` | corrigido |

**Veredito da 1ª rodada:** incremento rejeitado (S-01).

## 2ª rodada

O auditor confirmou S-01 (quadros malformados fecham só a conexão: códigos 1009 e 1007, `/healthz` 200; opcode reservado, quadro sem máscara, ping grande e 120 upgrades interrompidos também não derrubam), S-02 por conta (variantes de e-mail normalizadas), S-03, S-05 e S-06 (404 sem oráculo). Achou dois novos:

| ID | Classe | Achado | Correção | Estado |
|----|--------|--------|----------|--------|
| S-07 | **CRÍTICO** | Um upgrade com URL malformada (`GET //[`), sem conta nem Origin, derrubava o processo: `new URL` lançava dentro de uma promessa sem `.catch` | caminho comparado sem `new URL`; `.catch` na cadeia do upgrade registra e responde 400. Testes "rito RT02 S-07" (duas URLs e autenticação que lança) | corrigido |
| S-08 | MAIOR | O limite por conta da correção do S-02 contava toda tentativa: 10 requisições de um IP bloqueavam o dono legítimo por 15 min | contador de falhas (`loginFailureGuard`): 10 por conta+IP bloqueiam só aquele IP; teto de 100 por conta contra IPs rotativos; sucesso zera; poda periódica. Testes unitários e HTTP | corrigido |

**Veredito da 2ª rodada:** incremento rejeitado (S-07).

## 3ª rodada (2026-12-08)

O auditor (agente separado, sem permissão de escrita) confirmou ao vivo S-01 (8 tipos de quadro inválido), S-02, S-05 (12.000 XFF únicos, memória estável), S-06 (5 rotas, 404 idêntico), S-07 (25 alvos malformados × 3 variações de Origin/cookie) e S-08. Em 24 grupos de ataque (cabeçalhos patológicos no upgrade, slowloris moderado com 250 conexões, corridas de nome, de BUSY e de login/logout, números extremos, `__proto__`, rotas admin e LGPD) o processo **não caiu**. Achados novos:

| ID | Classe | Achado | Correção | Estado |
|----|--------|--------|----------|--------|
| S-09 | MAIOR | TOCTOU no contador de falhas: `blocked()` era checado antes do scrypt e `failed()` contado depois; 300 logins concorrentes de 300 IPs foram todos avaliados contra o teto de 100 | `attempt()` checa e reserva numa operação síncrona: a tentativa conta antes da verificação e o sucesso zera. Teste "rito RT03 S-09" (30 concorrentes contra teto 5 → 5×401, 25×429) | corrigido |
| S-10 | MENOR | Logout e eliminação de conta não fecham os WebSockets já abertos com o token revogado | o gateway guarda a sessão de cada socket: logout fecha os da sessão, eliminação fecha os do jogador, e o heartbeat fecha os de sessão expirada, todos com código 4001; o cliente não reconecta no 4001 e volta ao login | corrigido |
| S-11 | MENOR | Sem heartbeat (ping/pong) nem keepalive no gateway: conexões semiabertas ocupam as 5 vagas do jogador e prendem a presença em "online" | ping a cada 30 s; quem não responder até o seguinte é encerrado (libera a vaga e a presença); keepalive TCP no socket do upgrade | corrigido |
| S-12 | MENOR | Unicidade de nome por igualdade exata: caixa, homóglifos (cirílico) e NFC/NFD passam como nomes distintos | PO aprovou (DEC-45): nome gravado em NFC; letras de um único alfabeto; unicidade pela chave NFKC + caixa dobrada (migração 008, coluna `char_name_key` com índice único). Resíduo: homóglifos de alfabeto inteiro (um nome todo em cirílico que imite um latino) seguem possíveis | corrigido |
| S-13 | MENOR | Erros de cliente (400 de JSON inválido, 413) respondem `INTERNAL_ERROR` e são registrados como `error`; erros de protocolo WS rotulados como "falha ao gravar presença" | 4xx com código próprio (`INVALID_REQUEST`, `PAYLOAD_TOO_LARGE`…) em nível `warn`; erros do gateway rotulados pela origem (`presence`, `connection` em warn, `upgrade`, `server`) | corrigido |

**Veredito da 3ª rodada:** incremento rejeitado (S-09). Nenhum CRÍTICO.

## 4ª rodada (2026-12-08)

O auditor confirmou ao vivo S-01 (11 quadros inválidos), S-02, S-04 (20 criações paralelas: 3×201, 17×409), S-06, S-07, S-08, **S-09** (300 logins simultâneos com XFF rotativo: exatamente 100×401 e 200×429; rajadas mistas nunca passam de 100 avaliações), S-10 (logout fecha com 4001 só a sessão; eliminação fecha todas; corrida logout × upgrade: 0 sobreviventes em 275 tentativas), S-11 (5 clientes mudos encerrados em 46 s, vaga liberada, 200 conexões vivas intactas), S-12 e S-13 (zero registros de nível error no log). S-05 confirmado pelo código. O processo não caiu.

Achados novos, todos MENORES, para o backlog:

| ID | Classe | Achado | Correção sugerida | Estado |
|----|--------|--------|-------------------|--------|
| S-14 | MENOR | A chave do nome não dobra ẞ maiúsculo nem İ ("Großmann" ≠ "GROẞMANN") | dobra completa de caixa (NFKC_Casefold) · **feito:** dobra de caixa completa (minúscula → maiúscula → minúscula, sem o ponto de İ): ẞ/ß/SS e İ/I colidem | corrigido |
| S-15 | MENOR | Preenchedores Hangul (U+115F, U+1160, U+3164, U+FFA0) são letras invisíveis: nomes invisíveis ou imitações | recusar `\p{Default_Ignorable_Code_Point}` · **feito:** letras `Default_Ignorable` recusadas no nome | corrigido |
| S-16 | MENOR | Homóglifos dentro do alfabeto (ᴏ, ɑ, ɡ, ɪ, ʰ) e alfabetos inteiros confundíveis ("Сосо Рара", "ΑΒΕ ΚΑΤΟ") | esqueleto UTS #39 na chave, ou latim restrito a letras comuns · **feito:** recusados latim fonético/técnico (IPA, extensões fonéticas, latim estendido D/E) e letras modificadoras (exceto marcas de kana); esqueleto visual (cirílico e grego confundíveis → latim, subconjunto da UTS #39) único no mundo ao lado da chave (migração 009) | corrigido |
| S-17 | MENOR (funcional) | Nomes japoneses com ー (U+30FC, Script=Common) são recusados | usar `Script_Extensions` · **feito:** grupos de alfabeto por `Script_Extensions`: ー, ゝ, ヽ aceitos | corrigido |
| S-18 | MENOR | O upgrade WS não passa pelo limitador por IP; sem teto de conexões por IP nem global (1560 upgrades/s de um IP, cada um consultando a sessão) | limitador por IP no `upgrade` antes do `authenticate`; tetos por IP e global · **feito:** o upgrade consome o mesmo limite de 20 req/s por IP da API antes de consultar a sessão; tetos de 20 conexões por IP e 10.000 no processo; IP do cliente com a regra de proxy confiável da API (endereços exatos, sem CIDR) | corrigido |
| S-19 | MENOR (só PostgreSQL, pelo código) | Corrida revogação × upgrade: a sessão lida válida antes do commit do logout aceita o socket depois do `closeWhere`; o heartbeat só confere `expiresAt` | lápides de sessão/jogador revogados no gateway, ou revalidar a sessão no heartbeat · **feito:** lápides de sessão (logout) e de jogador (eliminação) por 10 min, conferidas antes e depois do aceite | corrigido |
| S-20 | MENOR (só PostgreSQL, pelo código) | Corrida eliminação × criação de personagem: `insertCharacter` não confere o `status` do jogador e pode deixar personagem órfão de conta eliminada (LGPD) | conferir `status = 'active'` sob o `FOR UPDATE` do jogador · **feito:** `deleteCharactersOf` fecha o rol do jogador (`players.characters_closed`, migração 009) sob a trava da linha; `insertCharacter` recusa com `ACCOUNT_CLOSED` jogador inativo ou de rol fechado | corrigido |

Riscos residuais registrados: 100 falhas por conta bloqueiam o dono por 15 min (trade-off de S-02/S-08); `MemoryIdentityUnitOfWork` (só dev) clona o estado a cada operação e não poda sessões.

**Veredito da 4ª rodada:** incremento aprovado.

### Correções pós-4ª rodada (2026-12-08)

S-14 a S-20 corrigidos (tabela acima; DEC-46). Resíduos declarados: o esqueleto cobre só o cirílico e o grego mais
confundíveis com o latim (não a tabela inteira da UTS #39); o IP do upgrade atrás de proxy compara endereços exatos.
Validação independente: 5ª rodada.

## 5ª rodada (2026-12-08)

O auditor confirmou ao vivo S-01, S-02, S-04, S-06 a S-20 (S-05 e o caminho PostgreSQL de S-19/S-20 pelo código; S-03 fora do alvo). Destaques: S-18 com 20 upgrades/s e 20 conexões por IP, vaga liberada sem vazamento mesmo com handshakes abortados; S-19 com 0 sobreviventes em 400 corridas de logout/eliminação × upgrade; S-20 sem personagem órfão em 40 eliminações × 120 criações. O processo não caiu e o log não teve nenhum registro de nível error.

| ID | Classe | Achado | Correção | Estado |
|----|--------|--------|----------|--------|
| S-21 | MENOR (regressão da correção de S-16) | Nomes reais passaram a ser recusados: 々 (佐々木, 野々村), meia largura (ﾔﾏﾀﾞ), letras IPA de ortografias vivas (Həsən, Kwabɛna Ɔwusu, Ɗanɓaba) | nome gravado em NFKC (meia largura e largura total viram a forma comum; "ʰ" vira "h"); 々 e 〻 entre as marcas de kana; ə ɛ ɔ ɗ ɓ ɣ ɖ ʋ ɲ liberadas. Testes unitários; sem nova rodada do auditor (a mudança só afrouxa a recusa) | corrigido |
| S-22 | MENOR | O esqueleto tem contornos além do resíduo declarado: troca sobre a forma composta (não a NFD da UTS #39), entradas faltando (ϲ κ γ η Һ, U+01C0, U+0196), armênio, kana × kanji de glifo idêntico (へ/ヘ, 力/カ, 夕/タ) | esqueleto UTS #39 completo (NFD + confusables.txt), ou no mínimo trocar sobre NFD e ampliar a tabela | aberto |
| S-23 | MENOR | As migrações 008/009 não recalculam chave e esqueleto das linhas antigas (usam `lower(char_name)`) | recálculo no aplicativo antes dos índices únicos; premissa atual: ainda não há dados de produção | aberto |
| S-24 | MENOR (pelo código) | Tetos e limites por IP usam o endereço exato: um /64 IPv6 anula os 20 req/s e as 20 conexões e permite encher o teto global; o gateway tira `::ffff:` e a API não (orçamentos separados para IPv4 mapeado) | agrupar IPv6 por /64; normalizar a chave de IP igual na API e no gateway; reserva ou teto por conta no global | aberto |

Resíduo sem número: lápides e `closeWhere` são locais ao processo; com mais de uma instância, o logout numa não fecha os sockets da outra (hoje a implantação é de uma instância).

**Veredito da 5ª rodada:** incremento aprovado.

