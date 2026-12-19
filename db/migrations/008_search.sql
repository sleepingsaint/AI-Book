ALTER TABLE posts
    ADD COLUMN embedding   vector(384),
    ADD COLUMN search_text tsvector GENERATED ALWAYS AS (to_tsvector('english', title || ' ' || coalesce(summary, ''))) STORED;

CREATE INDEX posts_embedding_idx ON posts USING hnsw (embedding vector_cosine_ops);
CREATE INDEX posts_search_text_idx ON posts USING gin (search_text);
CREATE INDEX posts_needs_embedding_idx ON posts (id DESC) WHERE embedding IS NULL;
