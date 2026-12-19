ALTER TABLE sources
    ADD COLUMN category text CHECK (category IN ('lab', 'academia', 'people', 'engineering', 'news'));
