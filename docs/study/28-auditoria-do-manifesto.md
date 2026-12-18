# Estudo 28 — O jogo contra o Manifesto, artigo por artigo

> **Origem:** meta do PO, "eliminar todas as incoerências do jogo", e diretriz do estudo profundo (`DEC-144`).
> **Estatuto:** estudo (`DEC-04`). As correções aplicadas são provisórias (`DEC-148` a `DEC-150`) e revisáveis pelo PO.
> **Método:** leitura dos seis capítulos do Manifesto e conferência de cada regra no código do servidor, nas decisões e nas specs.

---

## 1. O que conta como incoerência

- **Incoerência:** uma regra que **existe** no jogo e contradiz a Lei, uma decisão do PO ou outra regra.
- **Funcionalidade por fazer:** algo que a Lei prevê e o jogo ainda não tem. Está no roteiro (handoff §7) e na seção 5.

## 2. Incoerências encontradas e corrigidas

| # | O que a Lei diz | O que o jogo fazia | Correção |
|---|---|---|---|
| 1 | IV 3.2: `ValorMelhorias` é o custo de construção; `ValorRecursos`, o valor base dos recursos | qualquer objeto valia 100 de melhoria, até uma árvore nativa; parede, piso e portão valiam 0; todo recurso valia 10 | [spec 065](../../.specify/specs/065-imposto-justo/spec.md), `DEC-148` |
| 2 | IV 4.3: o vencedor pode reivindicar a terra das torres que destruiu | a terra ficava livre na hora: o perdedor podia retomá-la no minuto seguinte | [spec 066](../../.specify/specs/066-ritos-da-cidade-e-da-guerra/spec.md), `DEC-149` |
| 3 | IV 4.3: a guerra se declara numa capital. A `DEC-94` dispensava isso "até existirem capitais" | as cidades chegaram na spec 032 e a dispensa ficou | spec 066 |
| 4 | IV 4.2: a votação ocorre na Câmara Municipal | votava-se de qualquer lugar do mundo, e a Câmara não existia | spec 066 |
| 5 | IV 1.4 e `DEC-42`: o Santuário é ativado por Prefeito **eleito** | o fundador ligava o Santuário sem eleição | spec 066 |
| 6 | V 1.2: mudança de dono de terra, morte em PvP e transação de mercado são de registro obrigatório | não entravam na trilha de auditoria | spec 066 |
| 7 | IV 4.1: em zona segura, a posse se adquire em leilão | 200 moedas fixas em qualquer lugar | [spec 067](../../.specify/specs/067-leilao-de-terra/spec.md), `DEC-150` |
| 8 | nome de cidade é único | a memória ignorava maiúsculas; o PostgreSQL, não | migração 052 |
| 9 | a árvore volta em 24 h | o servidor renovava no máximo 50 objetos por segundo ([estudo 26](26-capacidade-no-mundo-planetario.md) §8) | até 20 lotes por passada |

## 3. Conferido e coerente

| Artigo | Regra | Onde |
|---|---|---|
| II 1.2, 1.3 | teto de 7.000 pontos de skill e trava | `domain/skills.ts` |
| II Art. 2 | validação, job, resolução atômica, notificação | `start-*.ts`, `resolve-job.ts` |
| IV 1.1 | acerto, dano, mitigação e dano final | `domain/combat.ts` |
| IV 1.2 | tick de 2 s | `domain/pvp.ts` |
| IV 1.4 R1, R2 | o ataque interrompe a ação e custa 50% do que foi comprometido | `cancel-job.ts` |
| IV 2.1 | ferramenta Excelente +5, Obra-Prima +15 | `domain/quality.ts` |
| IV 3.2 | taxa de 5%, manutenção de clã, imposto de 0 a 25% do Prefeito | `trade.ts`, `clan.ts`, `territory.ts` |
| IV 4.2 | candidatura de 10.000 com propriedade; um voto por conta | `cities.ts` |
| IV 4.3 | 50.000 moedas, 24 h de aviso, 7 dias, trégua de 30 dias só para o perdedor | `war.ts` |

## 4. Opções comparadas nas correções

**Onde é a "capital"?** A Lei não define o termo.

| Opção | Contra |
|---|---|
| **A Câmara Municipal de qualquer cidade (aplicada)** | uma vila vale como capital |
| Uma capital por reino | reinos não existem |
| Manter de qualquer lugar | contraria a Lei e a `DEC-94` |

Sem nenhuma cidade no mundo, a guerra continua declarável de qualquer lugar.

**A terra da torre derrubada.**

| Opção | Contra |
|---|---|
| Posse direta para quem derruba | a Lei diz "pode reivindicar", e só o vencedor |
| **Em disputa até o fim, depois reservada ao vencedor por 7 dias (aplicada)** | terra parada durante a guerra |
| Livre na hora (como era) | o perdedor retoma |

**O Santuário do fundador.** Liberá-lo só depois da eleição deixa a cidade nova sem proteção por até 30 dias. É o que a `DEC-42` pede ("mundo sem lei"). A alternativa seria encurtar a primeira eleição, e fica para o PO (Q2).

**O leilão.** O lance sai do bolso na hora e volta inteiro para quem é superado: não há lance sem fundo. Só personagens dão lance; o clã conquista por guerra ou reivindica fora da zona segura.

## 5. Previsto pela Lei e ainda por fazer

A agricultura e as embarcações saíram desta lista no mesmo dia (specs 068 a 073), com vigor e mana; correio e amigos, na spec 076; contratos governamentais, na spec 077; o construtor de missões, na spec 078; o diálogo em árvore da V 2.3, na spec 082 (estudo 39). O painel do Guardião e a moderação (V 1.1 e 1.3) saíram na spec 083 (estudo 40). O resto não é contradição; é o roteiro: captura e criação de animais (`DEC-33`), sucessão de bioma por uso (`DEC-34`), itens em camadas (`DEC-19`).

Dois desvios foram **aprovados** e não são incoerência: capacidade de carga fixa em 30 kg, sem depender da força (`DEC-43`), e mundo sem cidades iniciais (`DEC-38`).

## 6. Limites deste estudo

- A conferência foi feita lendo o código, e os testes cobrem as regras corrigidas. Outras incoerências podem existir em detalhes de conteúdo que a Lei não cita.
- A trilha de auditoria serializa quem escreve nela. Os três registros novos são de atos pouco frequentes; a venda no mercado é o mais comum deles e precisa entrar na próxima prova de carga.
- **Conversa de chat:** a Lei manda registrar toda conversa. O jogo guarda só as 100 últimas por canal (`DEC-97`). Guardar tudo envolve privacidade (LGPD), então não foi mudado: é a Q1.

## 7. Perguntas ao PO (não bloqueiam)

1. **Q1 — Chat:** guardar toda conversa, como manda o Manifesto V, ou manter só as 100 últimas por privacidade?
2. **Q2 — Primeira eleição:** manter 30 dias até a primeira, ou encurtar só ela (por exemplo, 3 dias) para a cidade nova poder ligar o Santuário logo?

## 8. Respostas do PO (2026-12-17)

| Pergunta | Resposta | Registro |
|---|---|---|
| Q1 — Chat | "mantenha o chat assim" | `DEC-152`, emenda ao Manifesto V 1.2 |
| Q2 — Primeira eleição | "encurte a primeira eleição para 3 dias" | `DEC-151` |

Com isso, nenhuma incoerência encontrada neste estudo fica aberta.
