-- Spec 052 (Portão; DEC-120, DEC-121): camada de faces de portão, separada da parede.
-- Máscara de 6 bits (0..63), como a parede; a face de portão bloqueia quem não tem a chave do dono do hexágono.
ALTER TABLE hex_tiles
  ADD COLUMN IF NOT EXISTS gate_type VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS gate_mask SMALLINT NOT NULL DEFAULT 0 CHECK (gate_mask >= 0 AND gate_mask <= 63);
