-- 010 — Lei da Forja (spec 005 FR-007, FR-008).
-- Pilhas do inventário por qualidade: (personagem, item, qualidade). Tudo o que já existe vira Comum.
-- Recurso ganha a ferramenta que acelera sem ser exigida (ex.: picareta na pedra).

ALTER TABLE character_inventory
    ADD COLUMN quality VARCHAR(12) NOT NULL DEFAULT 'COMMON'
    CHECK (quality IN ('COMMON', 'EXCELLENT', 'MASTERWORK'));
ALTER TABLE character_inventory DROP CONSTRAINT character_inventory_character_id_item_id_key;
ALTER TABLE character_inventory ADD CONSTRAINT character_inventory_stack_key UNIQUE (character_id, item_id, quality);

ALTER TABLE resource_definitions ADD COLUMN speed_tool_tag VARCHAR(30);
