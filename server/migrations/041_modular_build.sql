-- Spec 045 (Construção Modular por Sub-Hexágono; DEC-108):
-- Máscaras compactas de 6 bits (0..63) para pisos parciais (setores 0..5) e paredes por face (arestas 0..5).
ALTER TABLE hex_tiles
  ADD COLUMN IF NOT EXISTS floor_type VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS floor_mask SMALLINT NOT NULL DEFAULT 0 CHECK (floor_mask >= 0 AND floor_mask <= 63),
  ADD COLUMN IF NOT EXISTS wall_type  VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS wall_mask  SMALLINT NOT NULL DEFAULT 0 CHECK (wall_mask >= 0 AND wall_mask <= 63);
