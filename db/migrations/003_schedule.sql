ALTER TABLE sources
    ADD COLUMN fetch_interval interval    NOT NULL DEFAULT '1 hour',
    ADD COLUMN next_fetch_at  timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN fail_count     integer     NOT NULL DEFAULT 0,
    ADD COLUMN last_error     text;

CREATE INDEX sources_due_idx ON sources (next_fetch_at) WHERE status = 'active';
