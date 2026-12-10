-- 020 — Zoom com Região e Continente (spec 012 FR-001, FR-002).
-- Contagens por célula e nível: quantos hexágonos de cada chão (kind T) e quantos objetos de cada tipo (kind O).
-- Escala = raio da célula (5 Região, 50 Continente). Mantidas pelos gatilhos abaixo a cada alteração de hex_tiles:
-- o mundo nunca é recalculado. Linhas com n = 0 ficam (a leitura filtra n > 0).
CREATE TABLE lod_counts (
    level  SMALLINT NOT NULL,
    scale  SMALLINT NOT NULL CHECK (scale IN (5, 50)),
    ci     INT NOT NULL,
    cj     INT NOT NULL,
    kind   CHAR(1) NOT NULL CHECK (kind IN ('T', 'O')),
    key    VARCHAR(30) NOT NULL,
    -- sem CHECK (n >= 0): a subtração entra como linha proposta negativa antes do ON CONFLICT somar
    n      INT NOT NULL,
    PRIMARY KEY (level, scale, ci, cj, kind, key)
);

-- Célula de raio rad que contém (q, r): fórmula fechada de "hexágono de hexágonos" (Sander Evers), a mesma de
-- server/src/domain/lod.ts. Uma expressão só, sem FROM, para o planejador embutir a função na consulta (com subconsulta,
-- cada chamada rodava um plano próprio). Divisão com piso em float8: exata para |q|, |r| muito além do mundo.
CREATE FUNCTION lod_cell(q INT, r INT, rad INT) RETURNS INT[] LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT ARRAY[
    floor((1 + floor((r + (3 * rad + 2) * q)::float8 / (3 * rad * rad + 3 * rad + 1))
             - floor((-q - r + (3 * rad + 2) * r)::float8 / (3 * rad * rad + 3 * rad + 1))) / 3)::int,
    floor((1 + floor((-q - r + (3 * rad + 2) * r)::float8 / (3 * rad * rad + 3 * rad + 1))
             - floor((q + (3 * rad + 2) * (-q - r))::float8 / (3 * rad * rad + 3 * rad + 1))) / 3)::int
  ]
$$;

-- Aplica as diferenças de `src` (um SELECT com level, q_coord, r_coord, terrain_type, object_id e d = +1 ou −1) nas
-- duas escalas; chaves que se anulam não escrevem. As linhas entram em ordem fixa para duas transações não se travarem
-- uma à outra (spec 012 Q4). Esta função só monta o SQL: as tabelas de transição de um gatilho são visíveis apenas ao
-- EXECUTE da própria função do gatilho.
CREATE FUNCTION lod_apply_sql(src TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT format($q$
    INSERT INTO lod_counts (level, scale, ci, cj, kind, key, n)
    SELECT level, scale, c[1], c[2], kind, key, sum(d)::int
    FROM (
      SELECT x.level, s.scale, lod_cell(x.q_coord, x.r_coord, s.scale) AS c, k.kind, k.key, x.d
      FROM (%s) AS x
      CROSS JOIN (VALUES (5::smallint), (50::smallint)) AS s(scale)
      CROSS JOIN LATERAL (VALUES ('T', x.terrain_type), ('O', x.object_id)) AS k(kind, key)
      WHERE k.key IS NOT NULL
    ) t
    GROUP BY level, scale, c[1], c[2], kind, key
    HAVING sum(d) <> 0
    ORDER BY level, scale, c[1], c[2], kind, key
    ON CONFLICT (level, scale, ci, cj, kind, key) DO UPDATE SET n = lod_counts.n + EXCLUDED.n
  $q$, src)
$$;

CREATE FUNCTION lod_after_insert() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE lod_apply_sql('SELECT level, q_coord, r_coord, terrain_type, object_id, 1 AS d FROM new_rows');
  RETURN NULL;
END $$;

CREATE FUNCTION lod_after_delete() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE lod_apply_sql('SELECT level, q_coord, r_coord, terrain_type, object_id, -1 AS d FROM old_rows');
  RETURN NULL;
END $$;

-- Só as linhas que trocaram de chão ou de objeto: a coleta que só baixa o estoque não toca nos contadores.
CREATE FUNCTION lod_after_update() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE lod_apply_sql($s$
    SELECT o.level, o.q_coord, o.r_coord, o.terrain_type, o.object_id, -1 AS d
    FROM old_rows o JOIN new_rows n USING (level, q_coord, r_coord)
    WHERE o.terrain_type IS DISTINCT FROM n.terrain_type OR o.object_id IS DISTINCT FROM n.object_id
    UNION ALL
    SELECT n.level, n.q_coord, n.r_coord, n.terrain_type, n.object_id, 1 AS d
    FROM old_rows o JOIN new_rows n USING (level, q_coord, r_coord)
    WHERE o.terrain_type IS DISTINCT FROM n.terrain_type OR o.object_id IS DISTINCT FROM n.object_id
  $s$);
  RETURN NULL;
END $$;

CREATE TRIGGER hex_tiles_lod_insert AFTER INSERT ON hex_tiles REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION lod_after_insert();
CREATE TRIGGER hex_tiles_lod_delete AFTER DELETE ON hex_tiles REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION lod_after_delete();
CREATE TRIGGER hex_tiles_lod_update AFTER UPDATE ON hex_tiles REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION lod_after_update();

-- O mundo que já existe.
DO $$ BEGIN EXECUTE lod_apply_sql('SELECT level, q_coord, r_coord, terrain_type, object_id, 1 AS d FROM hex_tiles'); END $$;
