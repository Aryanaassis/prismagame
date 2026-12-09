-- 016 — Mundo de 1 m com duas camadas (spec 008 FR-002; DEC-61, DEC-62).
-- Cada hexágono passa a ter um nível (0 superfície, −1 caverna), o chão (terrain_type, o mesmo de antes)
-- e no máximo um objeto (object_id); resources passa a ser o estado do objeto (o estoque dele).
ALTER TABLE hex_tiles ADD COLUMN level SMALLINT NOT NULL DEFAULT 0 CHECK (level IN (0, -1));
ALTER TABLE hex_tiles ADD COLUMN object_id VARCHAR(30);
ALTER TABLE hex_tiles DROP CONSTRAINT hex_tiles_pkey;
ALTER TABLE hex_tiles ADD PRIMARY KEY (level, q_coord, r_coord);
