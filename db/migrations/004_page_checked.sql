ALTER TABLE posts ADD COLUMN page_checked_at timestamptz;

CREATE INDEX posts_needs_image_idx ON posts (published_at DESC NULLS LAST)
    WHERE image_url IS NULL AND page_checked_at IS NULL;
