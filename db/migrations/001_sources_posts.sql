CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE sources (
    id          bigserial PRIMARY KEY,
    handle      text NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9][a-z0-9-]{1,38}$'),
    name        text NOT NULL,
    site_url    text NOT NULL UNIQUE,
    feed_url    text UNIQUE,
    icon_url    text,
    description text,
    status      text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'active', 'disabled', 'rejected')),
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE posts (
    id           bigserial PRIMARY KEY,
    source_id    bigint NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    url          text NOT NULL UNIQUE,
    title        text NOT NULL,
    summary      text,
    image_url    text,
    published_at timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX posts_source_published_idx ON posts (source_id, published_at DESC);
CREATE INDEX posts_created_idx ON posts (created_at DESC);
