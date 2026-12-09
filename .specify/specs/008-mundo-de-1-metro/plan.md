# 008 — Mundo de 1 metro — Plano

> Spec: [spec.md](spec.md) · Decisões: DEC-61 a DEC-64

## Desenho

### Domínio (servidor)

- **`world-objects.ts` (novo), puro.**
  - `placeSurfaceObjects(hexes, densities, seed)`: um hash da semente com `(q, r)` dá um número uniforme por hexágono. As densidades do bioma, acumuladas, escolhem o objeto ou nada.
  - `generateCave(surface, params, seed)`:
    - galerias: o ruído "em crista", normalizado por posto, abre a fração `galleryFraction`;
    - câmaras: um segundo ruído, de frequência baixa, abre os picos;
    - veios: um terceiro ruído, por posto, dentro da rocha;
    - chão: pela regra `floorFrom` do conteúdo, a partir do bioma de cima.
  - `clearSpawn(hexes, spawn, radius)`: tira os objetos num raio em volta do nascimento.
- **`game-content.ts`.**
  - Entra o catálogo `objects` (`id`, `name`, `blocks`, `stock`).
  - `BiomeContent.resources` vira `objects` (densidades).
  - Os biomas ganham `layer` (`SURFACE` por padrão, ou `CAVE`). Só os de superfície entram nas regras do gerador.
  - Entra `cave` (frações, frequências e `floorFrom`).
  - `generateContentWorld` devolve `{ surface, cave }`, cada hexágono com `object` e `resources` (o estado do objeto).
  - `validateWorld` exige que o nascimento não tenha objeto sólido.
  - `objectRules()` diz o que bloqueia o passo.
- **`gather.ts`.** `TileState` ganha `object: string | null`.
- **`movement.ts`.** Entra a recusa `BLOCKED` (destino com objeto sólido), depois de `REQUIRES_VESSEL`.

### Adaptadores

- **Migração `016_world_layers.sql`.**
  - `hex_tiles` ganha `level SMALLINT NOT NULL DEFAULT 0` e `object_id VARCHAR(30)`.
  - A chave primária passa a `(level, q_coord, r_coord)`.
  - `terrain_type` continua guardando o chão. Trocar o nome da coluna não muda nada para o jogo e mexeria em toda consulta.
- **PostgreSQL.**
  - O loader e a regeneração gravam os dois níveis em lotes de 20.000, com `unnest`.
  - As consultas e travas do jogo e do editor filtram `level = 0`.
  - A coleta apaga o objeto quando o estoque zera.
  - A regeneração também recoloca quem está em hexágono com objeto sólido.
- **Memória.** Guarda só a superfície (FR-011), com `object`. A coleta apaga o objeto quando o estoque zera.
- **HTTP.**
  - O catálogo leva `objects`.
  - O viewport e o editor levam `object`.
  - A edição de hexágono aceita `object`.
  - O movimento recebe `objectRules`.

### Cliente

- `protocol.ts`: `object` no hexágono e `objects` no catálogo.
- `view-model.ts`: um vizinho com objeto sólido dá "Mover" desabilitado com o motivo `BLOCKED`.
- `HexMap.tsx`: um ícone vetorial do objeto sobre o chão.
- `SidePanels.tsx`: o menu mostra o objeto.
- `terrain-textures.ts`: texturas dos quatro biomas de caverna.
- Editor: a escolha do objeto.

### Conteúdo

- `alpha.json`:
  - `worldRadius` 620;
  - frequências ÷ 14,76 (620/42);
  - `moveTimeMs` 714;
  - catálogo de 5 objetos naturais;
  - densidades por bioma (DEC-64);
  - 4 biomas de caverna e o bloco `cave`.
- Os conteúdos de teste mudam do mesmo jeito, com raio pequeno.

## Medições (SC-001 a SC-003)

O PostgreSQL de produção não está disponível nesta máquina (sem Docker). Por isso a carga, o tamanho e a latência são medidos no PGlite (PostgreSQL 17 em WASM, o mesmo dos testes), e a medição diz isso. O número do PostgreSQL nativo fica para o primeiro ambiente com banco.

## Riscos

- **Memória da geração (~590 MB por nível).** Gerar e gravar um nível de cada vez, liberando o primeiro antes do segundo.
- **Fixtures de teste com `resources` por bioma.** A troca para `objects` é mecânica, feita junto com a validação.
