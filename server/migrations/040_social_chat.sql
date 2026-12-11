-- 040 — Social: Chat Regional e Chat de Clã (spec 034; DEC-80, DEC-97).
CREATE TABLE chat_messages (
    id          BIGSERIAL PRIMARY KEY,
    channel_key VARCHAR(64) NOT NULL,
    author_id   UUID REFERENCES characters(id) ON DELETE SET NULL,
    author_name VARCHAR(50) NOT NULL,
    body        VARCHAR(300) NOT NULL,
    sent_at     BIGINT NOT NULL
);

CREATE INDEX chat_messages_channel_id ON chat_messages (channel_key, id DESC);
CREATE INDEX chat_messages_author_sent ON chat_messages (author_id, sent_at DESC) WHERE author_id IS NOT NULL;
