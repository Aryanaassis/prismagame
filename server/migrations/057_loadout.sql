-- 057 — O que o personagem usa (spec 075; DEC-160): por lugar, o item escolhido ou null (vazio de propósito). Lugar ausente é o
-- automático de sempre (o melhor que se carrega), então ninguém perde nada ao migrar.
ALTER TABLE characters ADD COLUMN loadout JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(loadout) = 'object');
