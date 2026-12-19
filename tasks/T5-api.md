# T5: Public read API (Hacker News style)

Parent: [task.md](task.md) · Depends on: T2.1

A simple, stable, read-only JSON API that anyone can build a custom UI on. Our own web UI (T6) uses only this API, so the API can't fall behind the UI.

Code: `webserver/` (Express + `pg`). Run with `pnpm dev`, test with `pnpm test`. The Mongo prototype was replaced in T5.1.

## Tasks
- [x] T5.1: Versioned endpoints — done
  - `GET /v0/sources`: all public sources
  - `GET /v0/sources/{handle}`: one source
  - `GET /v0/sources/{handle}/posts?limit=`: its newest posts
  - `GET /v0/posts/{id}`: one post
  - `GET /v0/newposts?limit=`: newest posts across all sources
- [x] T5.2: Cursor pagination, plus `GET /v0/updates` so clients can sync new posts — done
- [ ] T5.3: Per-IP rate limiting, CDN-cacheable responses — todo
- [ ] T5.4: Docs page with examples — todo

## T5.1 shape
- **Stack:** the existing `webserver/` stays Express, but on Postgres through `pg` instead of Mongoose. Routes live in `src/app.js` (takes a DB pool, so tests can use it), and the server starts in `src/index.js`. Tests use `node:test` against the local Postgres.
- **Source:** `{handle, name, site_url, feed_url, icon_url, description}`. Fetch state (etag, failures…) stays internal. Sources are addressed by `handle`, like `github.com/{user}`.
- **Post:** `{id, source, url, title, summary, image_url, published_at}`, where `source` is the handle.
- **Lists** are `{"items": [...]}`, never a bare array, so T5.2 can add a `next` cursor without breaking clients. `limit` defaults to 30, max 100. Newest means `published_at DESC NULLS LAST, id DESC`.
- **Public sources** have status `active` or `disabled` (a real blog whose fetching is broken). `pending` and `rejected` give 404, and so do their posts.
- **Errors:** `{"error": "..."}` with 400 (bad `limit` or id) or 404.
- No `/v0/users` until T9.

## T5.2 shape
- Post lists (`/v0/newposts`, `/v0/sources/{handle}/posts`) return `{"items": [...], "next": "<cursor>" | null}`. Pass `?cursor=<next>` for the next page.
- Cursors are opaque (base64url of the last post's `published_at` + `id`) and use keyset paging on `published_at DESC NULLS LAST, id DESC`. Pages stay stable while new posts arrive. Postgres sends the timestamp as text so microseconds aren't lost the way they would be in a JS `Date`.
- `GET /v0/updates?after=<post id>` returns posts added after that id, oldest first, with `next`. Post ids grow with every insert, so a client stores the largest id it has seen and asks for what's after it, like HN's `maxitem`. With no `after`, it starts from the beginning.
- `/v0/sources` stays a single unpaged list (22 blogs). It gets a cursor if it grows into thousands.
- Not covered by `/v0/updates`: changes to existing posts, such as an image found later by `enrich`.

## Decisions log
- 2026-12-19 T5.2: id-based `after` instead of a `since` timestamp. Ids are exact and need no clock agreement. Ids could commit out of order with several concurrent writers; with the single worker (T3.3) they can't.
- 2026-12-19 T5.1: lists return full objects, not ID lists like the HN API. HN makes clients send one request per item, which is too chatty for the reader UI and the mobile app. Kept from HN: public, read-only, versioned, plain JSON, no auth.
- 2026-12-19 T5: no auth needed for reads, `/v0` prefix from day one, and the web UI uses the public API itself.
