/**
 * Catálogo de conteúdo num banco de medição: skills, itens, recursos, receitas e criaturas — tudo menos o mundo.
 *
 * Por que existe: com o mundo planetário (spec 048) `ensureWorld` monta o índice raster do atlas antes de saber se já
 * há hexes, o que custa dezenas de segundos mesmo com o mundo pronto. Para medir a carga (II-4/III-9) só o catálogo é
 * necessário: o mundo amostrado pelo `PlanetaryAtlas` já está no código, não na tabela.
 *
 * Uso: DATABASE_URL=postgres://… node scripts/load-catalog.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { validateContent } from '../dist/domain/game-content.js';
import { pgDatabase } from '../dist/adapters/postgres/sql.js';
import { migrate } from '../dist/adapters/postgres/migrate.js';
import { loadCatalog } from '../dist/adapters/postgres/content-loader.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const content = JSON.parse(readFileSync(join(__dirname, '..', 'content', 'alpha.json'), 'utf8'));

const violations = validateContent(content);
if (violations.length > 0) throw new Error(`conteúdo inválido: ${violations.join('; ')}`);

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
try {
  await migrate(pgDatabase(pool));
  const started = performance.now();
  await loadCatalog(pgDatabase(pool), content);
  console.log(`catálogo carregado em ${((performance.now() - started) / 1000).toFixed(1)} s (${content.version})`);
} finally {
  await pool.end();
}
