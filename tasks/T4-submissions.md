# T4: Blog accounts and submission

Parent: [task.md](task.md) · Depends on: T2.2

Authors add their own blogs, so the platform grows without new scrapers. For now an account *is* a blog source: a handle, a profile, and its posts. Reader accounts are a separate, later task (T9).

## Tasks
- [x] T4.1: Blog account = one source: unique handle, profile (name, description, verified badge) in the channel panel header — done
- [x] T4.2: Submit a blog: URL + handle + name, feed found and fetched once, preview shown — done
- [x] T4.3: Ownership verification: meta tag or `/.well-known/ai-book.txt` — done
- [x] T4.4: Moderation queue: `python -m ingest.moderate list | approve | reject` — done

## Flow
1. **Submit (web UI, "+" at the bottom of the rail):** `POST /v0/submissions {url, handle, name, description?}` creates a `pending` source with a random `submission_id` and a `verify_token`, then sends `NOTIFY ai_book`. The response holds the status link `#/submit/<submission_id>`.
2. **Check (worker):** the worker `LISTEN`s on `ai_book`, so it reacts within seconds instead of on its next minute tick. It finds the feed (`discover`), fetches it once (posts are stored but stay hidden while `pending`) and gets the icon. If no feed is found or it is already listed, the error is shown on the status page.
3. **Status page (polls `GET /v0/submissions/{id}`):** state `checking | failed | in_review | approved | rejected`, a preview of the 5 newest posts, and verification instructions.
4. **Verify (optional, gets the badge):** the author adds `<meta name="ai-book-verify" content="TOKEN">` to the blog's home page or puts the token in `/.well-known/ai-book.txt`, then presses "Check again" (`POST /v0/submissions/{id}/check`). That button also re-runs a failed feed check.
5. **Moderate:** a moderator approves or rejects from the CLI. Approved means `active`, and the normal schedule takes over.

## Decisions
- **The submission id is the capability.** No accounts exist yet, so the unguessable status link is what lets the submitter come back. Everything it allows (view status, re-check) is harmless if leaked.
- **All fetching stays in the Python worker.** The API only writes the row and notifies. Feed discovery isn't duplicated in Node.
- **SSRF guard:** submitted URLs are fetched by our server, so the worker's HTTP client refuses any host that resolves to a non-public address (loopback, private, link-local), checked again on every redirect. DNS rebinding between check and connect is not covered yet; this gets revisited with hosting (T11).
- **Abuse cap:** at most 30 submissions per hour across the whole service (429 after that), until real rate limiting (T5.3).
- **Feeds only:** submitters must have an RSS/Atom feed. Sitemap sources (T3.2) stay curated.
- **Moderation is a CLI** until there are moderator accounts. Verified blogs still go through review: ownership isn't quality.

## Decisions log
- 2026-12-19 T4: the worker checks submissions between every tick step, not only at the start. A submission that arrived mid-tick waited about 25s during the first end-to-end test.
- 2026-12-19 T4.1: account = blog source for now. Proving ownership (T4.3) is how an owner claims the account, so there is no separate login yet.
- 2026-12-19 T4.3: meta tag + well-known file, no DNS TXT. Both work on most hosts, and DNS needs a resolver library and doesn't work on hosted platforms.
- 2026-12-19 T4: `/v0/submissions` is the API's first write endpoint. Reads stay public and anonymous. Writes are limited to creating and re-checking a pending submission.
