# T2: Storage and data model

Parent: [task.md](task.md)

Every other task reads or writes this data, so it blocks T3, T4, T5 and T7.

## Tasks
- [x] T2.1: Choose the database — done
- [x] T2.2: Schema: sources and posts — done
- [ ] T2.3: Move DB credentials out of code into env vars — todo (`database_v2.py` and `webserver/src/index.js` have them written in)

## T2.2 scope
- `docker-compose.yaml`: a `postgres` service on the `pgvector/pgvector:pg17` image. The Mongo services stay until the prototypes are ported, then get removed.
- `db/migrations/NNN_*.sql`: plain SQL files. On a fresh volume they run through `docker-entrypoint-initdb.d`.
- Tables: `sources` (a source is also the blog's account) and `posts`. Columns that belong to later tasks are added by those tasks in their own migrations: ingestion state (T3), verification (T4.3), embeddings (T7.1).

## Decisions log
- 2026-12-19 T2.1: Postgres + pgvector, tested in local Docker. Chosen over MongoDB because one store covers relational data, full-text search and vectors for T7.
- 2026-12-19 T2.2: plain SQL migration files, no migration tool yet.
