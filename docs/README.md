# AI-Book

AI-Book is one place to follow what AI labs, researchers and engineers write on their own blogs. Think of it as a GitHub for AI blogs: every blog keeps its own home, and AI-Book makes all of them easy to follow, browse and search together.

- [Contributing](contributing.md): how readers, blog authors and labs add to AI-Book.
- [Processing and search](processing.md): the rules for collecting posts and building the embeddings behind semantic search.

## The idea

Good AI writing is spread over dozens of sites: lab blogs, university groups, personal blogs and engineering teams. Each has its own layout, feed and schedule, so keeping up means many tabs or a generic RSS reader that knows nothing about the field.

AI-Book does three things a feed reader doesn't:

1. **One place for the field.** A curated set of AI blogs, grouped into Labs, Academia, People, Engineering and News & tutorials, collected without per-site scrapers.
2. **Search by meaning.** Ask "why do models make things up" and find posts about hallucination, even when they never use your words.
3. **Connections across blogs.** Every post shows related posts from *other* blogs, and topic pages gather what everyone has written about one subject, like inference or interpretability.

## Principles

- **Posts belong to their authors.** AI-Book shows a post's title, the summary its author published, its image and a link. Reading happens on the author's site. We don't rewrite, summarize with AI or tag posts with our own labels.
- **The original is one click away.** Every post links to the source, and every blog links to its home page.
- **Authors decide about AI use.** Posts are only embedded for meaning-based search when the blog allows it: labs by default, everyone else only with the owner's permission.
- **Polite collection.** Feeds and standard page tags first, an honest User-Agent, conditional requests, and no workarounds when a site blocks bots. See [processing.md](processing.md).
- **Open to new blogs.** Anyone can submit a blog with a feed, and owners can verify it. See [contributing.md](contributing.md).

## What's in the box

| Part | Folder | What it does |
|---|---|---|
| Database | `db/` | Postgres with pgvector: sources, posts, embeddings, topics |
| Ingest worker | `ingest/` | Python. Reads feeds and sitemaps, cleans posts, builds embeddings |
| API | `webserver/` | Node. The public read API under `/v0`, search, submissions |
| Website | `webfrontend/` | React. Sources rail, post list and reader; topics |
| App | `mobile/` | Expo (iOS and Android). Blogs, Topics and Settings tabs |

### The public API

Reads are public and need no key. Lists are paginated with a `next` cursor.

| Endpoint | Returns |
|---|---|
| `GET /v0/sources`, `/v0/sources/:handle` | blogs and their profile |
| `GET /v0/sources/:handle/posts`, `/v0/newposts` | posts of one blog, newest posts overall |
| `GET /v0/posts/:id`, `/v0/posts/:id/related` | one post, related posts from other blogs |
| `GET /v0/search?q=` | posts ranked by meaning and keywords |
| `GET /v0/topics`, `/v0/topics/:slug` | topics with counts, posts on one topic |
| `GET /v0/updates?after=<id>` | every post added after an id, for mirrors and bots |
| `POST /v0/submissions` | submit a blog (see [contributing.md](contributing.md)) |

## Running it locally

```sh
docker compose up -d                          # Postgres + pgvector
venv/bin/python -m ingest.feeds run           # ingest worker, ticks every minute
cd webserver && pnpm dev                      # API on :8000
cd webfrontend && pnpm dev                    # website on :5173
cd mobile && npx expo start                   # app, open in Expo Go
```

The decisions behind all of this, and what's planned next, are in [`tasks/task.md`](../tasks/task.md).
