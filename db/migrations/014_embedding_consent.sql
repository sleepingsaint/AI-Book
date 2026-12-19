-- T13.1: whether a blog's posts may be embedded. embeddings_allowed is the verified owner's decision (NULL = none yet);
-- without one, labs are on and every other category needs approval.
ALTER TABLE sources
    ADD COLUMN embeddings_allowed boolean,
    ADD COLUMN embeddings_on boolean GENERATED ALWAYS AS (coalesce(embeddings_allowed, category = 'lab', false)) STORED;

UPDATE posts p SET embedding = NULL
FROM sources s WHERE s.id = p.source_id AND NOT s.embeddings_on AND p.embedding IS NOT NULL;

-- T13.5: article text is only kept until its vector exists.
UPDATE posts SET body_text = NULL WHERE body_text IS NOT NULL;
