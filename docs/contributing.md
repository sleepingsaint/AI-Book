# Contributing to AI-Book

AI-Book grows through the people who read it and the people who write the blogs. This page covers both, plus code contributions.

## Readers: suggest a blog

If a blog you read is missing, submit it. You don't need to own it.

1. Click **Submit your blog** in the top bar (or go to `/submit`).
2. Enter the blog's URL, a handle (2–39 characters: `a-z`, `0-9`, `-`; it becomes `/sources/<handle>`), its name and an optional one-line description.
3. AI-Book finds the blog's feed, fetches it once and shows a preview of the 5 newest posts. Keep the status link: it's the only way back to your submission.
4. A moderator reviews it. Once approved, the blog appears on the rail and is checked every hour.

A blog qualifies when it has:

- **Original writing on AI/ML:** research, engineering, or well-argued analysis. Not an aggregator, not press releases or pure marketing.
- **Recent activity:** at least one post in the last year.
- **An RSS or Atom feed.** Blogs without one can't be submitted yet (see "No feed?" below).

You can also help by reporting a wrong date, a broken icon or a missing post, or by proposing a topic. Open an issue in the GitHub repository and include the post or blog link.

## Blog authors and labs: get listed and verified

Everything a reader can do, you can do too. Submit your blog as above, then verify that it's yours to get the ✓ badge next to its name.

### Verify ownership

The status page shows a token. Put it on your site in **one** of two ways, then press **Check again**:

- a meta tag on the blog's home page:
  ```html
  <meta name="ai-book-verify" content="YOUR_TOKEN">
  ```
- or a file at `https://your.site/.well-known/ai-book.txt` containing just the token.

Verification proves ownership, not quality: verified blogs still go through review. **Check again** also re-runs a failed feed check, so you can fix your feed and retry from the same link.

### Choose whether your posts are embedded

Once verified, the status page has an **Allow embeddings for my posts** switch. With it on, AI Book reads the first 400 words of each post to compute an embedding, so readers can find your posts by meaning; the text is deleted as soon as the embedding exists. With it off, your posts are still listed and found by keyword search, and no embedding or article text is kept. Labs are on by default and every other blog is off until its owner chooses; see [processing.md](processing.md#3-consent-for-embeddings).

### Make your blog look good on AI-Book

AI-Book only uses what your feed and pages already publish, so these standard tags decide how your posts appear:

| What | Where it comes from | Tip |
|---|---|---|
| Title | feed entry, else `og:title` | One plain-text title per post |
| Date | feed entry, else `article:published_time` or JSON-LD `datePublished` | Posts without a date can't be placed in time. Sitemap posts without one are skipped |
| Summary | feed `<description>`/`<summary>`, else `<meta name="description">` or `og:description` | Write a real one- or two-line description. A summary shared by 3+ of your posts is treated as a site tagline and dropped |
| Image | feed `media:` tags, else the first image in the entry, else `og:image` | Link a real image file (not a PDF) |
| Icon | the largest icon your site serves | Provide a square `apple-touch-icon` of 180 px or more. Tiny favicons look blurry |
| Article text | your post page's `<article>` or `<main>` | Only read if you allow embeddings; used to compute one vector, then deleted. See [processing.md](processing.md) |

Full feeds are welcome but not needed: AI-Book never republishes your article.

### No feed?

Submissions need a feed. For blogs without one, AI-Book can read your sitemap instead. This is set up by hand: we add your sitemap URL plus the path prefixes of your posts (for example `/news/` and `/research/`), and each post page must carry `og:title` and a publish date. Ask through a GitHub issue.

### Opting out

If you'd rather your blog not be listed, open an issue in the GitHub repository from an account or address linked to the blog, and we'll remove it. A blog that blocks automated requests (a 403 for our User-Agent) is never worked around: its posts simply go without images or text.

## Developers: improve the code

- Read [`tasks/task.md`](../tasks/task.md) first. Every piece of work belongs to a task there, and decisions are logged with their reasons. New work starts by adding a task.
- Keep code simple: the plainest thing that works, few comments, and only for a non-obvious *why*.
- Run the tests for what you touch:

  ```sh
  venv/bin/python -m unittest discover ingest    # ingest worker
  cd webserver && pnpm test                       # API (needs the local database)
  cd webfrontend && pnpm test && pnpm lint        # website
  cd mobile && pnpm typecheck && npx expo lint    # app
  ```
- Changes to search ranking or embeddings must include a run of the search eval, `cd webserver && pnpm eval`, with the before and after numbers.

### Moderators

Pending submissions are handled from the command line until there are moderator accounts:

```sh
venv/bin/python -m ingest.moderate list
venv/bin/python -m ingest.moderate approve <handle>
venv/bin/python -m ingest.moderate reject <handle> "<reason shown to the submitter>"
```

Approve a blog when it meets the criteria under "Readers: suggest a blog" above.
