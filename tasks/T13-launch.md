# T13: Responsible collection and consent before launch

Parent: [task.md](task.md) · Must finish before: T11 (public hosting)

AI Book shows other people's writing. Before it's public, collection has to respect what each site allows, keep no more of an article than needed, and let authors decide whether their posts are used for AI features.

## Tasks
- [x] T13.1: Embedding consent — done
  - `sources.embeddings_allowed` holds the owner's decision (NULL = none yet). The effective setting is the generated column `sources.embeddings_on = coalesce(embeddings_allowed, category = 'lab')`: **labs are on by default**, every other category (People, Academia, Engineering, News & tutorials, Other) needs the owner's explicit approval.
  - A verified owner turns it on or off from their blog's submission status page (`POST /v0/submissions/:id/embeddings`). Turning it on queues the blog's pages to be read again; turning it off deletes the blog's vectors at once.
  - The worker reads article text and computes vectors only for blogs where `embeddings_on`.
  - Migration 014 deletes the vectors of every non-lab blog.
  - Curated blogs have no owner link yet, so their owners can't change the setting until owner accounts exist (T9); until then a request goes through the takedown contact (T13.6).
- [ ] T13.2: Keyword search by default — todo (depends on T13.1)
  - `/v0/search` ranks by Postgres full-text search (title and description) for every blog. Meaning-based ranking only blends in for posts from blogs that opted in.
  - The search eval (`pnpm eval`) gets a keyword-only baseline, and the app's example searches (T10.10) are re-checked.
- [ ] T13.3: Related posts and topics without embeddings — todo (decided: keyword-based)
  - Topics: a post is on a topic when its title or description matches the topic's keyword list (full-text search), ranked by match strength; counts as today.
  - Related posts: posts from other blogs that share the most distinctive words of this post's title and description (full-text ranking), one per blog as today.
  - Opted-in posts may still use vectors between themselves later; not part of this task.
- [ ] T13.4: Respect robots.txt and terms — todo
  - The worker reads each site's `robots.txt` (cached daily) and skips disallowed URLs for `*` and for our User-Agent, for feeds, sitemaps and post pages alike.
  - A one-time review of the terms of every listed blog; blogs that forbid automated collection are disabled with the reason kept.
- [x] T13.5: Keep no article text — done
  - Article text is read only for blogs with `embeddings_on`, used to compute the vector, and deleted in the same update; only the vector stays. Migration 014 deletes all stored article text.
  - Cost: re-embedding (a model change, or a post's description changing) works from title and description only, unless the pages are read again.
- [ ] T13.6: About page: "not affiliated with the blogs listed", how posts are shown (title, the author's description, link), and a takedown contact (email or form, not only GitHub issues) — todo
- [ ] T13.7: Moderator view of broken blogs: disabled sources with their last error and failure count, to fix or remove them — todo

## T13.3 options (decided 2026-12-19: keyword-based)
Related posts (T7.5) and topic pages (T7.6) are built on embeddings. Without consent from most blogs they'd only cover opted-in posts. Options:
- **Keyword-based for everyone:** topics match their keyword lists with full-text search; related posts share the most distinctive title and description words. Works for every blog from day one; less clever than embeddings.
- **Opted-in posts only:** keep the embedding versions and show them only between opted-in blogs. Hidden or thin at launch.
- **Hide both until enough owners opt in.**

## Decisions log
- 2026-12-19 T13.1/T13.5: shipped. Migration 014 removed 1,297 vectors from 40 non-lab blogs and all stored article text; the 3,086 lab vectors were kept (computed before T13.5, so already from title + summary + article text). Owners switch from the submission page; turning on re-reads the blog's pages.
- 2026-12-19 T13.1: labs (category `lab`) get embeddings by default, because they are organisations publishing for wide reach; individual and academic blogs need their owner's explicit approval. Engineering, News & tutorials and Other also need approval for now (the cautious choice; one line to change). An owner's decision always beats the category default, so a lab can opt out.
- 2026-12-19 T13.3: related posts and topics become keyword-based for every blog, so both work from day one without embeddings. The alternatives were embeddings among opted-in blogs only (empty at launch) or hiding both.
- 2026-12-19 T13: launch with keyword search; embeddings (superseded in part by the T13.1 lab default below) (semantic search, and anything else built on vectors) only for blogs whose verified owner explicitly allows it. Authors decide whether their writing is used for AI features, which matches AI Book's "posts belong to their authors" principle.
- 2026-12-19 T13.5: no article text is stored long-term, even for opted-in blogs. A stored copy isn't needed once the vector exists.
