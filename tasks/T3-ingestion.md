# T3: Sustainable ingestion

Parent: [task.md](task.md) · Depends on: T2.1

Keeping one scraper per site breaks every time a site changes its layout. Ingestion should rely on feeds and treat scrapers as the exception.

## Tasks
- [ ] T3.1: Feed fetcher: RSS/Atom, conditional GET (ETag / If-Modified-Since), honest User-Agent — done
- [x] T3.2: Blogs with no feed — done: one generic sitemap ingester instead of per-site scrapers (see T3.2 design). `jarvislabs` and `neptune-ai` stay disabled for now.
- [ ] T3.3: Scheduler: per-source poll interval, exponential backoff on errors, auto-disable after repeated failures — done
- [x] T3.4: Normalize title, date, summary and image — done
  - Titles and summaries become plain text: tags stripped, entities decoded, whitespace collapsed. Summaries are cut to 500 characters at a word boundary. If the summary is empty, it comes from the entry's content.
  - Dates before 1990 or more than a day in the future become NULL.
  - Image, in order: feed `media:` tags, then the first `<img>` in the summary or content, then the post page's `og:image` / `twitter:image`.
  - Page lookups happen in a background step (`enrich`), at most 20 pages per minute, newest posts first. `posts.page_checked_at` (migration 004) makes sure each page is fetched only once, even when it fails.
  - Existing local posts are wiped and fetched again so they go through the new normalization.
- [ ] T3.5: Seed the v1 blogs (`scrappers/python/`) as sources, using their feed URLs where they have one — done

- [ ] T3.6: Source icons: look up each blog's favicon / `apple-touch-icon` into `sources.icon_url`. Needed by the T6.1 server rail. — done
- [ ] T3.7: Archive backfill: one-time, slow, polite fill of older posts — todo
  - WordPress blogs (aws-ml, marktechpost, ml-mastery, analytics-vidhya, ml-cmu, oreilly-radar-ai, hunch-net): walk `feed/?paged=2,3,…` until it's empty, through the same `to_post` path.
  - Other blogs: give the source a `sitemap_url` + `sitemap_paths`, and the T3.2 sitemap ingester fills its history.
- [x] T3.8: Curate more AI blogs — done
  - Criteria: original writing on AI/ML (research, engineering or well-argued analysis), active in the last year, with a working feed. No aggregators or pure marketing.
  - Added through `db/seeds/curated_sources.sql`, with feeds found and checked by `discover`.

## Approach
- Feeds first. Most of the blogs in `scrappers/python/` publish a feed, so check each one before porting its scraper.
- Submitted blogs (T4) must give a feed URL, which means they never need a scraper.
- Store only metadata and a short summary, not full article text, unless the author opts in (see T6.3).

## T3.1 scope
- `ingest/feeds.py`, Python (same language as the existing scrapers). Two commands: `add` registers an active source (stand-in until T4.2 submissions) and `fetch` polls every active source once.
- `feedparser` for parsing, `httpx` for HTTP, `psycopg` for Postgres. Dependencies go in `ingest/requirements.txt`, kept apart from the v1 `requirements.txt`.
- Migration `002_feed_state.sql` adds `etag`, `last_modified` and `last_fetched_at` to `sources`.
- Not in T3.1: scheduling and backoff (T3.3), HTML-to-text summaries and canonical URLs (T3.4), JSON Feed.

## T3.3 scope
- Migration `003_schedule.sql` adds to `sources`: `fetch_interval` (default 1 hour), `next_fetch_at`, `fail_count` and `last_error`.
- `fetch` handles only the sources that are due. `run` repeats `fetch` every minute, as a long-running worker.
- On success: `next_fetch_at = now + fetch_interval` and `fail_count` resets to 0.
- On failure: retry after `fetch_interval × 2^fail_count`, capped at 1 day. After 10 failures in a row the source becomes `disabled` and keeps its `last_error`.
- Not in T3.3: adaptive intervals based on how often a blog posts, multiple workers (would need `FOR UPDATE SKIP LOCKED`), and running the worker in a container (decided with hosting).

## T3.6 scope
- Icon choice from the blog's page, in order: `apple-touch-icon` (180px, sharp in the rail), then an SVG `icon`, then the `icon` with the largest `sizes`, then `/favicon.ico` if it exists.
- Done in the worker tick for sources whose `icon_checked_at` (migration 005) is NULL, so each blog is looked up once. Clearing the column forces a recheck.
- If no icon is found, the UI shows the blog's initials, like Discord does for servers without an icon.

## T3.2 design: sitemap ingester
- `sources.sitemap_url` + `sources.sitemap_paths` (path prefixes such as `/news/`, `/research/`), migration 006. A source has either a `feed_url` or a `sitemap_url`.
- When a sitemap source is due, the worker fetches the sitemap (conditional GET, same etag columns and backoff) and records new matching URLs in `sitemap_pages`.
- Each tick processes up to 20 unchecked pages, newest `lastmod` first. It reads `og:title`, `og:description`, `og:image` and the publish date (`article:published_time`, `datePublished` meta or JSON-LD), then inserts the post through the same normalization. Every page is checked once.
- `lastmod` only sets the order. It is the modified date, not the publish date (Anthropic's 2023 posts show 2026).
- Not supported yet: sitemap index files (none of these sites use them) and retrying pages that failed.
- Sources: Anthropic (`/news/`, `/research/`), Thinking Machines (`/blog/`, `/news/`), LMSYS (`/blog/`), Cohere (`/blog/`, English only).

## Decisions log
- 2026-12-19 T3.2: Meta AI is left out. Its robots.txt allows general crawlers, but its notice prohibits automated collection without written permission. It can come back through T4 if Meta submits its blog.
- 2026-12-19 T3.2: sitemap + meta tags instead of per-site HTML scrapers. Sitemaps and Open Graph tags are standards and rarely change. Page layouts change all the time, which is what broke the v1 scrapers.
- 2026-12-19 T3.8: added 27 blogs. Left out: Stanford AI Lab, Chip Huyen, Jay Alammar and Harm de Vries (no post in over a year; their archives are worth reconsidering for T7), Stability AI (press releases), Alignment Forum (community forum, not a blog), Import AI (403 to bots). Simon Willison uses `/atom/entries/` (long-form only) instead of `/atom/everything/`.
- 2026-12-19 T3.6: icon URLs must be `http(s)` or `data:image/`, because clients render them as-is. `dragan-rocks` (no icon) and `neptune-ai` (blocks bots) have none and fall back to initials.
- 2026-12-19 T3.4: images whose URL has a non-image extension are rejected, because ML@CMU's feed marks a PDF as `medium="image"`. Emoji and 1×1 tracking images are skipped too. MarkTechPost returns 403 to any automated request, so its posts have no image. We don't fake a browser User-Agent to get around blocks.
- 2026-12-19 T3.4: no URL rewriting or canonical-link dedupe. Stored URLs had no tracking parameters (the only query strings are meaningful, `hunch.net/?p=`), and following `rel=canonical` risks merging posts on sites that set it wrong. The unique `url` constraint stays the dedupe.
- 2026-12-19 T3.5: the seeds live in `db/seeds/v1_sources.sql` (re-runnable, `ON CONFLICT DO NOTHING`), and the fetcher's `discover` command found the feeds. Neural Magic is dropped: it was acquired and its blog now redirects to Red Hat's. A first fetch imports whatever history the feed holds (OpenAI: 1479 posts back to 2015), which is kept.
- 2026-12-19 T3.1: summaries are stored as the feed gives them (often HTML) and images only come from `media:` tags. Hugging Face's feed has none, so `og:image` lookup goes to T3.4.
- 2026-12-19 T3: feeds are the main ingestion path and scrapers are the fallback, because maintaining scrapers doesn't scale.
