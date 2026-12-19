ALTER TABLE sources
    ADD COLUMN sitemap_url   text,
    ADD COLUMN sitemap_paths text[];

CREATE TABLE sitemap_pages (
    url        text PRIMARY KEY,
    source_id  bigint NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    lastmod    timestamptz,
    checked_at timestamptz
);

CREATE INDEX sitemap_pages_unchecked_idx ON sitemap_pages (lastmod DESC NULLS LAST) WHERE checked_at IS NULL;
