# Prismma Eternal — Cliente Web (Next.js)

Projeto Next.js (App Router) com UI baseada em Radix/Shadcn. Este repositório contém o cliente web do jogo "Prismma Eternal" e materiais de documentação.

## Requisitos
- Node.js 18+ (recomendado 20+)
- npm 9+

## Setup
1. Instale dependências:
   - `npm install`
2. Ambiente de desenvolvimento (sem Turbopack devido ao Babel):
   - `npm run dev`
   - Abre em `http://localhost:9002/`
3. Build de produção:
   - `npm run build`
4. Start de produção:
   - `npx next start -p 9002`
   - Abre em `http://localhost:9002/`

## Estrutura
- `src/app/` páginas e layouts (App Router)
- `src/components/` componentes UI e de jogo
- `src/contexts/` contexto do jogador
- `src/lib/` utilitários e tipos

## Notas
- O projeto usa Babel (ver `babel.config.js`), por isso Turbopack está desabilitado.
- Tailwind configurado em `tailwind.config.ts`; estilos globais em `src/app/globals.css`.

## Onde começar
- Página inicial: `src/app/page.tsx`
- Visão do jogo: `src/app/game/page.tsx`

---
Consulte `docs/` para manifestos e especificações dos subsistemas.

## Constituição (Gaunlet)
Este projeto é regido pelo Gaunlet. Antes de qualquer trabalho, leia [`AGENTS.md`](AGENTS.md) e `.gaunlet/AGENTS.md`.
- Hierarquia de autoridade: `.gaunlet/00-fundamentos/00-directriz-zero.md`
- Spec-first (SDD): `.gaunlet/01-frameworks/sdd.md`
- Artigos e gates: [`.specify/memory/constitution.md`](.specify/memory/constitution.md)
- Portões de qualidade: `npm run ci` (gauntlet + validate + jest)
