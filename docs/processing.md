# Processing and search

How AI-Book collects posts, what it keeps, and how it builds the embeddings behind semantic search, related posts and topics. All of it runs in the ingest worker (`ingest/`), except query-time search, which runs in the API (`webserver/`).

## 1. Collecting posts

**Feeds first.** Every submitted blog must have an RSS or Atom feed. Per-site HTML scrapers broke whenever a site changed its layout, so they're not used.

**Sitemaps when there's no feed.** A few curated blogs (Anthropic, Thinking Machines, LMSYS, Cohere) have no usable feed. For those, the worker reads the sitemap, keeps URLs under the blog's post paths (for example `/news/`), and reads each new page's standard tags: `og:title`, `og:description`, `og:image` and the publish date. A page without a title or publish date is skipped. The sitemap's `lastmod` only sets the order, because it's the modified date, not the publish date.

**Politeness rules:**

- An honest User-Agent, `AI-Book-FeedFetcher/0.1`. We never pretend to be a browser, and a site that blocks us stays blocked.
- Conditional requests (`ETag` / `If-Modified-Since`), so an unchanged feed costs one short reply.
- Each blog is checked once an hour. After an error, the wait doubles each time, up to one day; after 10 failures in a row the blog is disabled and its last error is kept.
- Post pages are visited once each, at most 20 per minute in normal running, and at most 2 at a time per site during a backfill.
- Submitted URLs that point to private or local network addresses are refused, checked again after every redirect.
- A site whose terms forbid automated collection isn't added, even if `robots.txt` allows it (Meta AI was left out for this reason). `robots.txt` isn't checked automatically yet: curated and submitted blogs are reviewed by hand.

## 2. Cleaning a post

| Field | Rule |
|---|---|
| URL | Stored as given; the URL is the post's identity, so the same URL is never stored twice. No canonical-link merging, because some sites set it wrong |
| Title | Plain text: tags stripped, entities decoded, whitespace collapsed |
| Date | From the feed or page. Dates before 1990 or more than a day in the future are dropped as wrong |
| Summary | The author's own description: the feed's, else the page's `description` / `og:description` meta tag. Made plain text and cut to 500 characters at a word boundary. A summary shared by 3 or more posts of one blog is a site tagline or category name, and is removed |
| Image | Feed `media:` tags, else the first image in the entry, else `og:image` / `twitter:image`. Non-image files (PDFs), emoji and 1×1 tracking pixels are skipped |
| Blog icon | Every icon the blog page and the site's home page name, plus `/apple-touch-icon.png` and `/favicon.ico`. Each is downloaded and the largest that really loads wins; an SVG counts as 96 px. A tile inside a clear margin is zoomed so the margin doesn't show |

**What we never do:**

- **Invent a summary.** If the author wrote none, the post shows only its title and date. We don't fall back to the first paragraph, because it can be off-topic or misleading.
- **Generate text about a post,** such as AI summaries or tags. Posts are their authors' property.
- **Republish article text.** See the next section.

## 3. Consent for embeddings

Embeddings (meaning-based search) are only computed for blogs that allow it:

- **Labs** (category Labs) are on by default: organisations publishing for wide reach.
- **Every other blog** (People, Academia, Engineering, News & tutorials, Other) is off until its **verified owner** switches it on from the blog's submission page.
- An owner's choice always wins, so a lab can switch it off too. Switching off deletes the blog's vectors at once.

Blogs without consent are still listed, shown and found by keyword search; nothing about them is embedded.

## 4. Article text (only to compute the embedding)

A title and a one-line summary often don't say what a post is really about. So for blogs that allow embeddings, the worker visits each post page once and reads the **first 400 words** of the article:

- Text comes from `<article>` or `<main>` when that holds at least 50 words, else from the whole page.
- Only paragraphs, list items, headings and quotes of at least 20 characters count. Navigation, headers, footers, forms, scripts and code blocks are skipped.

The text is used **only** to compute the post's embedding and is **deleted in the same step** that stores the vector; no copy is kept. For blogs without consent, no article text is kept at all. Readers always read the post on the author's site.

## 5. Embeddings

Each post of a consenting blog gets one vector that captures what it's about.

| | |
|---|---|
| Model | [`BAAI/bge-small-en-v1.5`](https://huggingface.co/BAAI/bge-small-en-v1.5): 384 dimensions, normalized, reads up to 512 tokens |
| Post text | title, then summary, then article text, each on its own line. The title and summary go first so they always fit within 512 tokens |
| Query text | the search words prefixed with `Represent this sentence for searching relevant passages: `, as the model expects for queries |
| Where | posts: the ingest worker, in batches of 256 on CPU (or a local GPU with `EMBED_DEVICE=cuda`). Queries: the API, with the same model in JavaScript. Both produce the same vectors |
| Storage | `posts.embedding`, a pgvector column with an HNSW index (cosine distance) |

**When a post is (re-)embedded:** every worker tick embeds the posts of consenting blogs that have no vector. When a post gains article text or its first summary, its vector is cleared so it's recomputed. Since article text isn't kept, a later re-embed (a description removed as a repeated tagline, or a model change) works from the title and description unless the pages are read again; switching consent on reads every page of the blog again.

**Changing the model** means re-embedding every post (`venv/bin/python -m ingest.feeds embed` after clearing the column), and changing the query side in `webserver/src/embed.js` to match. The topic thresholds below were read off this model's scores and must be checked again. A hosted embedding API is planned for production (task T7.7.2).

## 6. Search, related posts and topics

**Search** (`/v0/search?q=`) combines two rankings. Only consenting blogs' posts have vectors, so for every other blog search is by keywords alone:

1. **Meaning:** the 50 posts whose vectors are closest to the query's.
2. **Keywords:** the 50 best Postgres full-text matches on title and summary (English stemming).

The two lists are merged with reciprocal rank fusion: each post scores `1 / (60 + rank)` in each list it appears in, and the sums decide the order. Meaning finds posts that use different words, and keywords keep exact names and terms (model names, "RLHF") on top. Searching inside one blog applies the same steps to that blog's posts.

**Related posts** (`/v0/posts/:id/related`): the 100 posts nearest to this one, from other blogs only, keeping the closest post per blog so one blog can't fill the list. Up to 5 are shown.

**Topics** (`/v0/topics/:slug`) are a hand-picked list of 26 subjects, such as Agents, Retrieval & RAG and Interpretability (`db/seeds/topics.sql`). Each has a name, a description and keywords. A post belongs to a topic when its vector is close to the topic's description:

- a cosine similarity of at least **0.72**, or
- at least **0.68** when the post also contains one of the topic's keywords.

A topic page shows its 40 closest posts, newest first. Its counts (blogs and posts) cover every match. Topics never label the posts themselves: they're pages that collect posts.

## 7. Checking search quality

`webserver/eval/search-cases.json` holds 20 queries with the posts they should find, written as plain questions ("why models make things up"). `cd webserver && pnpm eval` reports how many cases find a right post in the top 10, and the mean reciprocal rank. Any change to processing, embeddings or ranking should be measured with it before it ships; earlier results are kept in `webserver/eval/`.
