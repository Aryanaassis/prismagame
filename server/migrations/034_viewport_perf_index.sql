-- 034 — Índice espacial em characters para charactersInRadius do viewport (spec 019 / DEC-80).
CREATE INDEX characters_level_coords ON characters (level, q_coord, r_coord);
