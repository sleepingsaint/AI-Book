# T6: Discord-style web UI

Parent: [task.md](task.md) · Depends on: T5.1

Prototype: `webfrontend/` (React + Vite, Sidebar / EntryList / EntryView). Its `api.ts` still calls the old Mongo endpoints (`/sources`, `/sources/:id/entries`) and has to move to `/v0`.

## Layout
| Discord | AI-Book |
|---|---|
| Server rail | Blog icons (favicons). Hover or expand shows the name and a link to the blog. |
| Channel list | Posts of the selected blog, newest first, with unread dots |
| Chat window | Reader pane showing the selected post |

## Tasks
- [x] T6.1: Server rail: icons, tooltip/expand with name + link — done ("followed on top" moves to T6.4)
- [x] T6.2: Channel panel: post list (newest 100; infinite scroll waits for T5.2 cursors) — done
- [x] T6.3: Reader pane — done: level 3 (summary card + open in new tab)
- [ ] T6.4: Followed blogs and unread markers, stored on the device (moved to an account in T9.1) — todo
- [ ] T6.5: Levels 1–2 of the reader pane below. Needs T4.3 opt-in and an `embeddable` check in ingestion. — todo
- [x] T6.6: Rail sections — done
  - `sources.category` (migration 009) is one of `lab | academia | people | engineering | news`, or NULL ("Other"). Existing blogs get theirs from `db/seeds/categories.sql`. Submitted blogs get one on approval: `moderate approve <handle> --category people`.
  - The API returns `category` on each source. The rail shows sections in a fixed order with a small header. Collapsed it shows a short label; expanded it shows the name and a count. Clicking a header folds the section, like a Discord server folder.
- [x] T6.7: Top nav bar — done
  - Full-width bar above the three columns: AI-Book name, Blogs and Topics tabs, Submit your blog on the right. The rail keeps All blogs + blog sections only.
- [x] T6.8: URLs + one layout — done (route parsing tested in `webfrontend/test/routes.test.ts`, `pnpm test`)
  - Hash routes (blog paths shortened in T6.11, replaced by real paths in T6.12: `/`, `/sources/<handle>`, `/topics/<slug>`, `/submit`): `#/`, `#/<handle>`, `#/topics`, `#/topics/<slug>`, each optionally ending in `/posts/<id>` for the open post; `#/submit[/<id>]` stays a dialog over the current page. Unknown hashes show all blogs.
  - Layout: nav bar, then sidebar (Blogs: blog rail; Topics: topic list with post counts), middle list with a breadcrumb header (Blogs › OpenAI, Topics › Inference), reader. `#/topics` shows the card grid next to the sidebar.
  - Links are real `<a href>` links where possible, so middle-click / open in new tab works.
  - Later: search in the nav bar (done as T6.9).
- [ ] T6.10: Topic tags on posts — dropped (reason: posts belong to their blogs; we don't label them with our own tags)

## T6.3: showing a post safely
Most blogs block iframes (`X-Frame-Options` / CSP `frame-ancestors`), so in-app viewing can't be the only option. Fallback order:
1. **Reader view.** Only for verified blogs whose owners opt in (T4.3): their feed's full content, cleaned with DOMPurify and rendered without scripts.
2. **Sandboxed iframe.** Only when the ingestion check found the page allows framing (an `embeddable` flag stored per source), with `sandbox="allow-scripts allow-popups"` and no same-origin access.
3. **Summary card + "Open in new tab"** (`rel="noopener noreferrer"`). This is the default for everything else.

## Demo scope (T6.1–T6.3)
- An "All blogs" home button at the top of the rail (like Discord's DM button) shows `/v0/newposts`.
- The rail toggles between icons only and icons + name + site link. Collapsed, hovering shows the name.
- Blogs without an icon show their initials. Post links open only if they are `http(s)`.
- Discord's palette: rail `#1e1f22`, channels `#2b2d31`, chat `#313338`, accent `#5865f2`.
- `fetch` replaces axios. API base from `VITE_API_URL`, default `http://localhost:8000/v0`.

## Decisions log
- 2026-12-19 T6.3: the prototype's plain iframe is removed, because most blogs refuse framing and an unsandboxed frame is unsafe. The summary card is the default.
- 2026-12-19 T6.3: no proxying or re-hosting of full articles without the author's opt-in (legal and trust reasons). Opening in a new tab is the default.
