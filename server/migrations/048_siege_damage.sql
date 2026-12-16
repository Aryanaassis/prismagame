-- Cerco (spec 057 FR-001; DEC-120, DEC-126): dano de cerco por hexágono e camada. Dois inteiros pequenos, sem estrutura
-- por face (DEC-80); a face golpeada cai quando o dano chega à vida de uma face, e o dano volta a 0.
ALTER TABLE hex_tiles
  ADD COLUMN IF NOT EXISTS wall_damage SMALLINT NOT NULL DEFAULT 0 CHECK (wall_damage >= 0),
  ADD COLUMN IF NOT EXISTS gate_damage SMALLINT NOT NULL DEFAULT 0 CHECK (gate_damage >= 0);
