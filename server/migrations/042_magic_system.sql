-- Spec 046 (Sistema de Magias; DEC-110): Grimórios por bioma, Tomos de área, Magias e Drenos Vitais/Atributos.
CREATE TABLE IF NOT EXISTS character_grimoires (
  character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  grimoire_id  VARCHAR(40) NOT NULL,
  unlocked_at  BIGINT NOT NULL,
  PRIMARY KEY (character_id, grimoire_id)
);

CREATE TABLE IF NOT EXISTS character_tomes (
  character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  tome_id      VARCHAR(40) NOT NULL,
  unlocked_at  BIGINT NOT NULL,
  PRIMARY KEY (character_id, tome_id)
);

CREATE TABLE IF NOT EXISTS character_spells (
  character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  spell_id     VARCHAR(40) NOT NULL,
  skill_value  SMALLINT NOT NULL DEFAULT 0 CHECK (skill_value >= 0 AND skill_value <= 1000),
  unlocked_at  BIGINT NOT NULL,
  PRIMARY KEY (character_id, spell_id)
);

CREATE TABLE IF NOT EXISTS character_stat_drains (
  id           UUID PRIMARY KEY,
  character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  stat         VARCHAR(20) NOT NULL CHECK (stat IN ('strength', 'dexterity', 'intelligence', 'constitution')),
  amount       SMALLINT NOT NULL CHECK (amount > 0),
  expires_at   BIGINT NULL,
  created_at   BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stat_drains_char ON character_stat_drains (character_id, expires_at);
