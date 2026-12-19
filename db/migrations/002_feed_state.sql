ALTER TABLE sources
    ADD COLUMN etag            text,
    ADD COLUMN last_modified   text,
    ADD COLUMN last_fetched_at timestamptz;
