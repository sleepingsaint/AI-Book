ALTER TABLE sources
    ADD COLUMN submission_id       uuid UNIQUE,
    ADD COLUMN submitted_at        timestamptz,
    ADD COLUMN verify_token        text,
    ADD COLUMN verify_requested_at timestamptz,
    ADD COLUMN verify_error        text,
    ADD COLUMN verified_at         timestamptz,
    ADD COLUMN review_note         text;
