# Governança Constitucional — Artigos e Gates

> **CONST.** A constituição é o DNA arquitetural do projeto. Cada artigo é um **gate**: um artefato ou código que o viola não avança. Exceção exige justificativa registrada (emenda ou exceção documentada).

## Os artigos (modelo universal)

| Art. | Gate | Descrição |
|------|------|-----------|
| **I** | **Realidade do domínio** | Nunca falsear valores/unidades; constantes da fonte canônica são sagradas. |
| **II** | **TDD / Test-First** | Teste vermelho primeiro; 100% de aprovação na suíte de testes. |
| **III** | **Performance & Eficiência** | Sem alocação/string-building desnecessário em loops quentes; limites de latência/CPU mantidos. |
| **IV** | **Evidência Operacional** | `[x]` não é prova; nada é declarado pronto sem saída mensurável ou log de execução citado. |
| **V** | **Simplicidade & Parcimônia** | Cada dependência externa exige justificativa técnica; sem wrappers desnecessários. |
| **VI** | **Anti-Superengenharia** | Usar as convenções do ecossistema diretamente; sem camadas intermediárias sem demanda real. |
| **VII** | **Contrato antes de código** | Acceptance scenarios (Given/When/Then) na especificação antes da implementação. |
| **VIII** | **Imutáveis** | Constantes de domínio, modelo central, contratos de UX e proteções de segurança preservados. |
| **IX** | **Rito adversário** | Revisar cada incremento sob uma persona nova e adversária a cada ciclo de entrega. |
| **X** | **Docs-as-code** | Todos os artefatos versionados em Markdown com rastreabilidade, dono e data de revisão. |

## Como emendar a constituição

1. A constituição só é emendada por **decisão registrada** em `.mom/memory/decisions.json`.
2. Citar explicitamente o **artigo afetado**.
3. Nenhuma spec/plan/task pode contrariar um artigo por conveniência — a saída é **emendar formalmente** ou **registrar exceção justificada**, nunca ignorar.

## Rito da Consulta (contra "regra que se lê e se viola")

Antes de **nomear**, **estruturar** ou declarar **defeito**: pesquisar no repositório com o vocabulário e padrões existentes, apresentar o achado de 1ª classe e confirmar com o Tech Lead / PO. Ver [`00-fundamentos/01-directriz-primaria.md`](../../.gaunlet/00-fundamentos/01-directriz-primaria.md).

## Exemplo de aplicação prática dos artigos

| Art. | Exemplo de Gate no Projeto |
|---|---|
| I | Tipos e grandezas do domínio padronizados; constantes canônicas sagradas |
| II | Suíte de testes automatizados com cobertura de regressão (red → green → refactor) |
| III | Orçamento de latência (< 50ms) e memória monitorados em rotas críticas |
| VIII | Schemas de banco/API protegidos contra breaking changes não autorizadas |

---

> **Nota:** os artigos são um **template vivo**. Cada projeto pode adaptar ou renumerar conforme seu domínio, mantendo o espírito fundamental (gates, evidência, imutáveis e rito adversário).
