CREATE TABLE topics (
    slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name text NOT NULL,
    description text NOT NULL,
    keywords text NOT NULL,
    position int NOT NULL
);
