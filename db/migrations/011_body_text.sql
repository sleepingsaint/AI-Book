-- T7.4.2: article text for search only. Never returned by the API.
ALTER TABLE posts ADD COLUMN body_text text;

DROP INDEX posts_needs_image_idx;
CREATE INDEX posts_needs_page_idx ON posts (published_at DESC NULLS LAST) WHERE page_checked_at IS NULL;

-- Every post gets one more page visit to read its article text.
UPDATE posts SET page_checked_at = NULL;

-- T7.4.3: sitemap pages without a publish date are team, product or category pages, not posts.
DELETE FROM posts p USING sources s WHERE p.source_id = s.id AND s.sitemap_url IS NOT NULL AND p.published_at IS NULL;
