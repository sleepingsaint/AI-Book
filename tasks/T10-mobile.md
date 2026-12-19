# T10: Mobile app

Parent: [task.md](task.md) · Depends on: T5.1 (public API)

The AI-Book reader on iOS and Android, built with Expo (React Native), on the same public `/v0` API as the web UI.

## Tasks
- [x] T10.1: Framework: Expo — done
- [x] T10.2: Discord-style app in `mobile/` — done (checked on a phone with Expo Go)
  - Home: blog rail (same sections as T6.6) + post list with search (`/v0/search`) and infinite scroll (`next` cursors).
  - Post screen: image, title, blog, date, summary, and "Read on <blog>", which opens the article in the system in-app browser (`expo-web-browser`).
  - Routing with `expo-router`: `/` and `/post/[id]`.
- [ ] T10.3: Mobile push for followed blogs (with T8) — todo
- [ ] T10.4: Shared API client: types + fetch helpers in one package used by `webfrontend/` and `mobile/` — todo

- [x] T10.5: Global search bar — done
  - One bar across the top of the home screen, above the rail and list, that always searches every blog. Results show each post's blog. Picking a blog in the rail leaves the search.
- [x] T10.6: Descriptions + Settings — done
  - The post list shows up to 3 lines of each post's description under the title.
  - A Settings screen (gear in the header) with "Show descriptions", on by default and saved on the device (AsyncStorage). Read through a small React context so every screen sees the change at once.
- [x] T10.7: Bottom tab bar — done
  - `expo-router/js-tabs` (the old `Tabs` export is deprecated in SDK 58): Blogs (rail + posts + search), Topics (chips + topic posts), Settings. The post screen stays a stack screen above the tabs. The post row is shared by both lists.

## Decisions
- **Reading:** `expo-web-browser` opens SFSafariViewController / Chrome Custom Tabs. The article runs in the OS browser, isolated from our app (no cookies or JS bridge into it), but the reader stays inside the app. On mobile this is the safe in-app view that T6.3 couldn't offer on the web.
- **API address:** `EXPO_PUBLIC_API_URL` if set. Otherwise the dev machine's host from the Expo dev server (`Constants.expoConfig.hostUri`) on port 8000, so Expo Go on a phone on the same Wi-Fi reaches the local API.
- **Package manager:** pnpm with `node-linker=hoisted`, which Expo's Metro bundler needs.

## Decisions log
- 2026-12-19 T10.2: the app starts with its own copy of the small API client (`mobile/src/api.ts`). The web one depends on Vite (`import.meta.env`), and a shared package needs Metro and Vite workspace setup. Sharing is T10.4, so the duplication stays visible.
- 2026-12-19 T10.5: one global search bar replaces the per-blog search box. A single box is clearer on a small screen. Searching within a blog can come back later as a filter on the results.
- 2026-12-19 T10.2: in the post list and on the post screen, only the blog name shrinks (cut with "…"). The date keeps its width, because long names like "Ahead of AI (Sebastian Raschka)" were wrapping the date onto two lines.
- 2026-12-19 T10.2: list dates are right-aligned in every view and drop the year for this year ("Dec 19"). A fixed date column is easier to scan in a date-sorted list and leaves the blog name more room. The post screen keeps the full date.
- 2026-12-19 T10.2: correction: the date is right-aligned only when the blog name shares its row (all blogs, search). In a single blog's list the row holds only the date, so it stays left under the title instead of leaving an empty line.
