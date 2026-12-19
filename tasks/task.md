# T0: AI-Book

An open home for AI/ML blogs, like GitHub for AI writing: authors submit their blogs, readers follow them in a Discord-style reader (web and mobile app), search every post by meaning and get notified about new posts. A public API (in the style of the Hacker News API) lets anyone build their own UI on top.

![graph](graph.svg)

## Tasks
- [x] T1: v1 static pipeline (scrapers → SQLite → JSON files via GitHub Actions) — done. Keeps running until T3 replaces it.
- [ ] T2: Storage and data model — todo (T2.3 left) → [T2-storage.md](T2-storage.md)
  - [x] T2.1: Choose the database — done (local Docker Postgres + pgvector)
  - [x] T2.2: Schema: sources and posts — done (`db/migrations/001_sources_posts.sql`)
  - [ ] T2.3: Move DB credentials out of code into env vars — todo (`webserver/` and `ingest/` read `DATABASE_URL`; `database_v2.py` still has a key in it)
- [ ] T3: Sustainable ingestion — todo (T3.7 left) → [T3-ingestion.md](T3-ingestion.md)
  - [x] T3.1: Feed fetcher (RSS/Atom, conditional GET) — done (`ingest/feeds.py`)
  - [x] T3.2: Blogs with no feed: generic sitemap ingester — done (Anthropic, Thinking Machines, LMSYS, Cohere; Meta AI left out) (prototype: `scrappers_v2/`)
  - [x] T3.3: Scheduler with per-source cadence and backoff — done (`python -m ingest.feeds run`)
  - [x] T3.4: Normalize posts (text, dates, images) — done (`ingest/normalize.py`)
  - [x] T3.5: Seed the v1 blogs as sources using their feeds — done (`db/seeds/v1_sources.sql`, 20 of 23 have feeds)
  - [x] T3.6: Source icons (favicon lookup) — done (18 of 22 blogs have one)
  - [ ] T3.7: Archive backfill of older posts (WordPress `?paged=N` first, then sitemaps) — todo
  - [x] T3.8: Curate more high-quality AI blogs — done (+27, `db/seeds/curated_sources.sql`; 49 blogs, 3,238 posts)
  - [x] T3.9: Fill missing post descriptions from the page's meta tags — done
  - [x] T3.10: Better blog icons: download every candidate (blog page, site home, /apple-touch-icon.png, /favicon.ico), keep the largest image that really loads; `icons` command to recheck all blogs — done
  - [x] T3.11: Icons with a transparent margin around a filled tile (Amazon Science): ingest measures the margin as `icon_inset`; website and app zoom the icon to crop it, so our white backing doesn't show as a ring — done
- [x] T4: Blog accounts and submission — done → [T4-submissions.md](T4-submissions.md)
  - [x] T4.1: Blog account = one source (handle, profile) — done
  - [x] T4.2: Submit a blog (URL + handle), feed checked, preview — done
  - [x] T4.3: Ownership verification (meta tag / well-known file) — done
  - [x] T4.4: Moderation queue (CLI) — done
- [ ] T5: Public read API (Hacker News style) — todo (T5.3, T5.4 left) → [T5-api.md](T5-api.md) (prototype: `webserver/`)
  - [x] T5.1: Versioned read-only endpoints `/v0/...` — done (`webserver/src/app.js`)
  - [x] T5.2: Cursor pagination and change feed (`/v0/updates`) — done (web UI scrolls infinitely)
  - [ ] T5.3: Rate limiting and caching — todo
  - [ ] T5.4: API docs page — todo
- [ ] T6: Discord-style web UI — todo (T6.4, T6.5 left) → [T6-ui.md](T6-ui.md) (prototype: `webfrontend/`)
  - [x] T6.1: Server rail: blog icons, expand to name + link — done
  - [x] T6.2: Channel panel: posts of the selected blog — done (newest 100)
  - [x] T6.3: Reader pane: summary card + open on the author's site — done
  - [ ] T6.4: Followed blogs and unread markers, stored on the device — todo
  - [x] T6.6: Rail grouped into sections by `sources.category` (labs, academia, people, engineering, news) — done
  - [x] T6.7: Top nav bar: Blogs / Topics tabs and Submit your blog — done
  - [x] T6.8: URLs for every view (Back/Forward work, links shareable) + one layout everywhere with a topics sidebar — done
  - [x] T6.9: Search box in the nav bar, usable from every page (inside a blog it searches that blog) — done
  - Topics tab icon: a tag instead of #
  - [x] T6.11: Blogs are the default URL (`#/`, `#/<handle>`, `#/?q=`), topics keep `#/topics/...` (reserved handles undone in T6.12). Rail sections get a divider and a clearer heading — done
  - [x] T6.12: Real paths instead of # URLs: `/`, `/sources/<handle>`, `/topics/<slug>`, each optionally `/posts/<id>`; `/submit`. Links stay plain `<a href>`, clicks are handled in the page. Reserved handles dropped (the /sources/ prefix avoids collisions). Hosting must serve index.html for unknown paths (T11) — done
  - [ ] T6.10: Topic tags on posts — dropped (reason: posts belong to their blogs; no custom tags on them)
  - [ ] T6.5: In-app reading: sanitized reader view for opted-in blogs, sandboxed embed where allowed — todo
- [ ] T7: Knowledge base and semantic search — todo (T7.4.4, T7.7.2 left; limited to opted-in blogs by T13) → [T7-search.md](T7-search.md)
  - [x] T7.1: Embedding pipeline (local bge-small, worker) — done
  - [x] T7.2: Search endpoint `/v0/search` (vector + keyword, RRF) — done
  - [x] T7.3: Search UI — done
  - [ ] T7.4: Search quality: fix poor results for paraphrased questions — todo (eval set, article text and undated-page fix done; re-ranker paused)
  - [x] T7.5: Related posts from other blogs under each post — done
  - [x] T7.6: Topic pages: posts on one topic across all blogs (hand-picked topics, shown as cards) — done
  - [ ] T7.7: Embedding backends: CPU locally, hosted embedding API in production — todo (T7.7.2 with T11; local GPU dropped)
- [ ] T8: Notifications for new posts — todo
  - [ ] T8.1: Web push per device for followed blogs — todo
  - [ ] T8.2: Outgoing webhooks and RSS for API users — todo
- [ ] T9: Reader accounts (later) — todo
  - [ ] T9.1: Reader sign-in, sync follows from device — todo
  - [ ] T9.2: Bookmarks — todo
  - [ ] T9.3: Recommended posts (from embeddings + bookmarks) — todo
  - [ ] T9.4: Email digest — todo
- [ ] T10: Mobile app — todo (T10.3, T10.4 left) → [T10-mobile.md](T10-mobile.md)
  - [x] T10.1: Choose framework — done (Expo / React Native)
  - [x] T10.2: Discord-style layout on mobile, built on the public API — done
  - [ ] T10.3: Mobile push notifications — todo
  - [ ] T10.4: Shared TypeScript API client for web + mobile — todo
  - [x] T10.5: Global search bar on the home screen — done
  - [x] T10.6: Post descriptions in the list, with a Settings switch to hide them — done
  - [x] T10.7: Bottom tab bar: Blogs / Topics / Settings — done
  - [x] T10.8: Search icon in the top bar of every tab, opening a Search screen (all blogs); the search box leaves the Blogs tab — done
  - [x] T10.9: Setting "Search position": Top bar (🔍 icon) or Bottom bar (a Search tab, default); one shared search view behind both — done
  - [x] T10.10: Example searches on the empty Search screen, as tappable chips — done
  - [x] T10.11: Swipe right on the Blogs tab (rail or post list) to expand the rail into a full-page grid of sources (icons with names, grouped by section); tapping one opens it and collapses the grid, swiping left or ✕ closes it — done
  - [x] T10.12: Rail section labels in the app: a labelled bar (like the website's T6.11) and a divider between sections, sized for the 68 px rail — done
  - [x] T10.13: App name and icon: title and home-screen name "AI Book" (no dash); an icon (the app itself: a rail of blog icons beside a page of posts, with an AI sparkle, on blurple), drawn by `mobile/scripts/make_icons.py rail` into every icon file Expo uses (iOS, Android adaptive + monochrome, favicon) — done
- [ ] T11: Hosting and deployment (Postgres, ingest worker, API) — todo. The worker must run under a supervisor that restarts it. Once the worker is hosted, T1 (v1 pipeline) is retired.
- [x] T12: Docs (`docs/`): the platform idea, how readers and blog owners/labs contribute, and the rules for processing posts and building embeddings for semantic search — done
- [ ] T13: Responsible collection and consent before launch — active → [T13-launch.md](T13-launch.md)
  - [x] T13.1: Embedding consent: on by default for labs; individual, academic and other blogs need their verified owner's approval — done
  - [ ] T13.2: Keyword search by default; meaning-based ranking only for opted-in blogs — todo
  - [ ] T13.3: Related posts and topics without embeddings — todo (keyword-based)
  - [ ] T13.4: Respect robots.txt and each blog's terms — todo
  - [x] T13.5: Keep no article text (vector only) — done
  - [ ] T13.6: About page: not affiliated, how posts are shown, takedown contact — todo
  - [ ] T13.7: Moderator view of broken blogs — todo

## Decisions log
- 2026-12-19 T0: direction changes from "scrape a fixed list of blogs" to "a platform authors submit to". Scraping can't be kept up across many sites, so feeds plus submissions become the main source of posts.
- 2026-12-19 T1: keep v1 running until T3 replaces it. No new work on v1.
- 2026-12-19 T2–T6: the existing v2 code (`scrappers_v2/`, `webserver/`, `webfrontend/`, `docker-compose.yaml`, `database_v2.py`) counts as prototypes under T3, T5, T6 and T2.1. None of it is marked done.
- 2026-12-19 T2.1: Postgres + pgvector in local Docker for now. Hosting is decided later.
- 2026-12-19 T4/T9: an "account" means a blog source for now. Reader accounts (bookmarks, recommendations) come later as T9. Until then, follows and unread state live on the device, and email digest moves to T9.
- 2026-12-19 T10: add a mobile app. It uses the same public API as the web UI.
- 2026-12-19 T11: added as a node. Several tasks put off "where does this run" until hosting is decided, so it needs a place in the graph.
- 2026-12-19 T10.1: Expo (React Native) over Flutter, so the app shares TypeScript types and the API client with the React web UI.

- 2026-12-19 T3.7: feeds only hold recent posts (WordPress defaults to 10), so older posts need a one-time backfill. Added after the demo showed few posts per blog.

- 2026-12-19 T6.6: the rail is grouped by category, because 53 alphabetical icons made the original blogs hard to find. The category is stored on the source and returned by the API, so every client groups the same way.

- 2026-12-19 T3: the worker crashed after migration 009 ("cached plan must not change result type"), because psycopg's cached plan for a `SELECT *` broke when a column was added. Worker queries now list their columns. Any database error outside a single source's fetch still stops the worker, so T11 needs a supervisor that restarts it.

- 2026-12-19 T10.2: tried on a phone with Expo Go.
- 2026-12-19 T3.9: 329 of 4,006 posts had no description (every Hugging Face post, plus some from Mistral, DeepMind and OpenAI) because their feeds carry none. The image step already visits post pages, so it now also reads the meta description. That's no extra requests for posts without an image, and one visit for posts that have an image but no description.
- 2026-12-19 T3.9: a description shared by 3+ posts of one blog is dropped as a site tagline or category (Hugging Face and Anthropic pages carry the site tagline; the Google Research feed puts a category name like "Generative AI" in its description). The worker re-applies this every tick, so it also catches new posts, and dropped posts aren't refetched once their page has been checked.
- 2026-12-19 T3.9: no first-paragraph fallback when a page has no meta description. Authors control what their first paragraph says, and a guessed excerpt can be off-topic or misleading. Posts without a real description just show title and date.
- 2026-12-19 T7: AI-Book's edge over RSS readers is the whole collection: cross-blog topics, related posts, discovery, author profiles. Reading features (unread, reader view) aren't the focus. Related posts (T7.5) and topic pages (T7.6) come next, after search quality (T7.4), because both depend on good embeddings.
- 2026-12-19 T7.7: production will embed through a hosted embedding API, with the provider chosen later using the T7.4 measuring set. Local development uses this machine's GPU (GeForce 940MX) for embedding, with a CPU fallback. Queries and posts must always use the same model, so changing provider means re-embedding every post (and a migration if the vector size changes).
- 2026-12-19 T6.7/T10.7: Topics moved out of the blog rail into real navigation, because a rail button under "All blogs" was easy to miss. The website gets a top nav bar (Blogs, Topics, Submit), and the app a bottom tab bar (Blogs, Topics, Settings), the standard pattern on phones. Submit moves to the nav bar too, since it sat at the bottom of a 50-icon rail.
- 2026-12-19 T6.8: the website gets one layout everywhere (nav bar, sidebar, list, reader) and a URL for each view, because the separate topic page left no way to move around. In Topics the sidebar lists all topics, so you can jump between them without going back to the grid. Search in the nav bar and topic tags on posts come later.
- 2026-12-19 T6.10: dropped topic tags on posts. Posts are the property of their sources, so AI-Book doesn't label them with its own tags. Topics stay as separate pages that collect posts, without marking the posts themselves.
- 2026-12-19 T3.10: the icon finder used to trust the first icon a page named, without checking the file. Lilian Weng's named icon is a 404, and sites listing no icon fell back to a blurry 16 px favicon. Now every candidate is downloaded and the largest real image wins. An SVG counts as 96 px: better than a tiny favicon, but a 180 px app icon beats it, because SVG favicons are often drawn for a dark or light browser theme (W&B's is a dark-mode icon). The site's home page is checked too, because blogs on a subpath (huggingface.co/blog) often name fewer icons than the main site.
- 2026-12-19 T6.7: the Topics tab uses a tag icon instead of #. The # was a Discord channel marker and meant nothing here.
- 2026-12-19 T3.10: after the recheck, 19 blogs got a better icon. Four have none: karpathy, fast.ai and dragan.rocks serve no icon at all, and Neptune blocks our requests, so they keep the initials. Hunch.net, Simon Willison and Google Research only serve 16–20 px favicons. Drawing tiny icons smaller (first on white, then on a dark circle) was tried and reverted: Google Research turned into a big white, then black, circle, and the original stretched look was better.
- 2026-12-19 T3.11: Amazon Science's icon is a dark tile inside a transparent margin, and our white backing (needed for dark logos on transparent backgrounds) shows through the margin as a white ring. Removing the backing would make dark logos vanish on the dark rail, so instead the ingest worker measures the margin, only when the content is a filled tile (its outline is opaque), and the clients zoom it away.
- 2026-12-19 T6.8: the rail's "All blogs" item is removed on the website; the nav bar's Blogs tab, the AI-Book name and the "Blogs ›" breadcrumb already lead there. The app keeps it, since its rail is the only way back to all blogs there.
- 2026-12-19 T3.11: any clear margin counts, plus one pixel for the anti-aliased edge: Amazon's is only 3 px of 180, yet it showed as a ring at rail size. Of 53 blogs only Amazon Science has a tile in a clear margin (inset 2.2%).
- 2026-12-19 T6.11: blogs are the site's default view, so their URLs drop the /blogs prefix (#/openai instead of #/blogs/openai). In return the API refuses the handles topics, posts and submit, which would collide with those paths. Rail section headings became labelled bars with a divider between sections, replacing faint 10 px text.
- 2026-12-19 T6.12: real paths replace # URLs (cleaner, and what people expect to share). A blog lives under /sources/<handle> (first /blog/, renamed to match /topics and the API's /v0/sources), which also means no handle can collide with /topics or /submit, so T6.11's reserved handles are dropped. Cost: the production host must answer every path with index.html; noted for T11.
- 2026-12-19 T12: docs live in `docs/` as three pages (idea, contributing, processing and search) and describe what the code does today, with numbers taken from the code. The task files stay the record of why.
- 2026-12-19 T10.8: app search moves from a box on the Blogs tab to an icon in the top bar that opens its own screen, so it's reachable from every tab (same reasoning as the website's T6.9).
- 2026-12-19 T10.9: search position is a reader setting (top-bar icon or bottom tab). The bottom tab is the default, as you asked; the top-bar icon keeps the tab bar to three items for those who prefer it. The bottom tab is reached as `/find`, since a tab and the stacked search screen can't share one route name.
- 2026-12-19 T10.8: the app's Blogs tab drops the "All blogs" heading; a heading (name, ✓, description) only shows when one blog is selected.
- 2026-12-19 T10.10: the example searches are chosen by running them against the live index and keeping ones whose top 4 results are clearly on topic. Some natural phrasings ("why models make things up", "shrinking model weights to fewer bits") still return weak results and were left out (see T7.4). The list lives in the app and should be re-checked when ranking changes.
- 2026-12-19 T10.11: the grid follows the finger while dragging and, on release, opens or closes if it was dragged 30% of the screen width or flicked; otherwise it springs back. Taps (✕, picking a source) still use the plain slide.
- 2026-12-19 T10.11: the grid slides in from the left over the Blogs area (220 ms, Animated with the native driver) and slides back out on close. The rail and post list stay mounted underneath, so the list keeps its scroll position.
- 2026-12-19 T10.11: the swipe is caught anywhere on the Blogs area (rail and post list), not just the 68 px rail: on the rail alone it was hard to hit, and a slightly diagonal start let the rail's scroll view take the touch. Once a swipe is recognised, scrolling can't take it back.
- 2026-12-19 T10.11: the swipe uses React Native's own PanResponder and LayoutAnimation, not a gesture library, so it runs in Expo Go without a development build. It only claims clearly horizontal moves, so the rail's vertical scrolling keeps working.
- 2026-12-19 T10.13: the app icon is drawn by a script instead of a hand-made image file, so it can be re-rendered at any size and tweaked in code. The app keeps its top bar; only the dash goes from the title.
- 2026-12-19 T10.13: the first icon (open book with sparkles) read as a generic book icon. Three concepts were rendered side by side (`make_icons.py --preview <dir>`): nodes, feed and rail. Rail was chosen because it mirrors the app's own layout and stays clear at home-screen size. The other two stay in the script as alternatives.
- 2026-12-19 T13: launch with keyword search only; embeddings only for blogs whose verified owner explicitly allows it, so authors decide whether their writing is used for AI features. T7's semantic search, related posts and topics are kept but limited to opted-in blogs (T13.3: keyword-based related posts and topics for every blog). T13 must finish before public hosting (T11).
- 2026-12-19 T13.1: semantic search stays on for lab blogs by default; individual and academic blogs (and, for now, every other category) need the owner's explicit approval. Owners' decisions override the default either way.

## Current focus
T13.1 and T13.5 done. Next: T13.2 keyword search for non-lab blogs and T13.3 keyword-based related posts and topics.
