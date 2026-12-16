-- Spec 056 (Mundo planetário no PostgreSQL; DEC-125): no mundo planetário a tabela hex_tiles só guarda o que mudou,
-- então o mundo registrado em world_meta começa com 0 hexágonos gravados.
ALTER TABLE world_meta DROP CONSTRAINT IF EXISTS world_meta_tile_count_check;
ALTER TABLE world_meta ADD CONSTRAINT world_meta_tile_count_check CHECK (tile_count >= 0);
