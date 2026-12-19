import argparse
import base64
import calendar
import ipaddress
import os
import socket
import sys
import queue
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

import feedparser
import httpx
import psycopg
from psycopg.rows import dict_row

from ingest.embed import embed_posts
from ingest.normalize import (article_text, clean_text, icon_inset, image_size, is_image_url, meta_image, meta_summary, page_icons, page_meta, page_post,
                              parse_html, shorten, sitemap_entries, valid_date)

USER_AGENT = "AI-Book-FeedFetcher/0.1"
DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://aibook:aibook@localhost:5432/aibook")
FEED_TYPES = {"application/rss+xml", "application/atom+xml", "application/feed+xml"}
COMMON_FEED_PATHS = ("feed/", "feed.xml", "rss.xml", "atom.xml", "index.xml", "rss/")
MAX_RETRY_DELAY = timedelta(days=1)
MAX_FAILURES = 10
POLL_SECONDS = 60
PAGES_PER_TICK = 20
REPEATED_SUMMARY = 3
PAGE_WORKERS = 16
PAGES_PER_SITE = 2
NOTIFY_CHANNEL = "ai_book"


class FeedLinkParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        rel = (attrs.get("rel") or "").lower().split()
        if tag == "link" and "alternate" in rel and attrs.get("type") in FEED_TYPES and attrs.get("href"):
            self.hrefs.append(attrs["href"])


def feed_links(html, base_url):
    parser = FeedLinkParser()
    parser.feed(html)
    return [urljoin(base_url, href) for href in parser.hrefs]


def discover_feed(client, site_url):
    candidates = []
    try:
        page = client.get(site_url)
        if page.is_success and feedparser.parse(page.content).entries:
            return str(page.url)
        candidates += feed_links(page.text, str(page.url))
    except httpx.HTTPError:
        pass
    candidates += [urljoin(site_url.rstrip("/") + "/", path) for path in COMMON_FEED_PATHS]

    for url in candidates:
        try:
            response = client.get(url)
        except httpx.HTTPError:
            continue
        if response.is_success and feedparser.parse(response.content).entries:
            return str(response.url)
    return None


def to_post(entry):
    url = entry.get("link")
    title = clean_text(entry.get("title"))
    if not url or not title:
        return None

    summary, summary_image = parse_html(entry.get("summary"))
    content, content_image = parse_html(entry["content"][0].get("value") if entry.get("content") else "")
    inline_image = summary_image or content_image
    parsed = entry.get("published_parsed") or entry.get("updated_parsed")
    published_at = datetime.fromtimestamp(calendar.timegm(parsed), timezone.utc) if parsed else None

    return {
        "url": url,
        "title": title,
        "summary": shorten(summary or content) or None,
        "image_url": image_of(entry) or (urljoin(url, inline_image) if is_image_url(inline_image) else None),
        "published_at": valid_date(published_at),
    }


def image_of(entry):
    for media in entry.get("media_thumbnail", []) + entry.get("media_content", []):
        if media.get("medium", "image") == "image" and is_image_url(media.get("url")):
            return media["url"]
    return None


def conditional_get(client, source, url):
    headers = {}
    if source["etag"]:
        headers["If-None-Match"] = source["etag"]
    if source["last_modified"]:
        headers["If-Modified-Since"] = source["last_modified"]

    response = client.get(url, headers=headers)
    if response.status_code == 304:
        return None, response.headers
    response.raise_for_status()
    return response.content, response.headers


def fetch_feed(client, source):
    content, headers = conditional_get(client, source, source["feed_url"])
    return (feedparser.parse(content).entries if content else []), headers


def insert_post(conn, source_id, post, page_checked=False):
    return conn.execute(
        # Article text is only kept for blogs that allow embeddings (T13.1), until the embed step has used it.
        """INSERT INTO posts (source_id, url, title, summary, image_url, published_at, body_text, page_checked_at)
           SELECT %s, %s, %s, %s, %s, %s, CASE WHEN embeddings_on THEN %s END, CASE WHEN %s THEN now() END
           FROM sources WHERE id = %s
           ON CONFLICT (url) DO NOTHING""",
        (source_id, post["url"], post["title"], post["summary"], post["image_url"], post["published_at"],
         post.get("body_text"), page_checked, source_id),
    ).rowcount


def queue_page(conn, source_id, url, lastmod):
    return conn.execute(
        "INSERT INTO sitemap_pages (url, source_id, lastmod) VALUES (%s, %s, %s) ON CONFLICT (url) DO NOTHING",
        (url, source_id, lastmod),
    ).rowcount


def fetch_source(conn, client, source):
    if source["feed_url"]:
        entries, headers = fetch_feed(client, source)
    else:
        content, headers = conditional_get(client, source, source["sitemap_url"])
        entries = list(sitemap_entries(content, source["sitemap_paths"])) if content else []

    with conn.transaction():
        if source["feed_url"]:
            added = sum(insert_post(conn, source["id"], post) for post in filter(None, map(to_post, entries)))
        else:
            added = sum(queue_page(conn, source["id"], url, lastmod) for url, lastmod in entries)
        conn.execute(
            """UPDATE sources SET etag = COALESCE(%s, etag), last_modified = COALESCE(%s, last_modified),
                   last_fetched_at = now(), next_fetch_at = now() + fetch_interval,
                   fail_count = 0, last_error = NULL
               WHERE id = %s""",
            (headers.get("etag"), headers.get("last-modified"), source["id"]),
        )
    return added


def retry_delay(fetch_interval, fail_count):
    return min(fetch_interval * 2 ** fail_count, MAX_RETRY_DELAY)


def record_failure(conn, source, error):
    fail_count = source["fail_count"] + 1
    conn.execute(
        """UPDATE sources SET fail_count = %s, last_error = %s, last_fetched_at = now(),
               next_fetch_at = now() + %s,
               status = CASE WHEN %s >= %s THEN 'disabled' ELSE status END
           WHERE id = %s""",
        (fail_count, str(error), retry_delay(source["fetch_interval"], fail_count), fail_count, MAX_FAILURES, source["id"]),
    )
    return fail_count


def process_source(conn, client, source):
    try:
        added = fetch_source(conn, client, source)
        print(f"{source['handle']}: {added} new {'posts' if source['feed_url'] else 'pages queued'}")
    except Exception as error:
        # One bad feed must not stop the worker; the error is kept on the source row.
        fail_count = record_failure(conn, source, error)
        print(f"{source['handle']}: failure {fail_count}/{MAX_FAILURES}: {error}", file=sys.stderr)


def fetch_due(conn, client):
    sources = conn.execute(
        """SELECT id, handle, feed_url, sitemap_url, sitemap_paths, etag, last_modified, fetch_interval, fail_count
           FROM sources
           WHERE status = 'active' AND (feed_url IS NOT NULL OR sitemap_url IS NOT NULL) AND next_fetch_at <= now()
           ORDER BY next_fetch_at"""
    ).fetchall()
    for source in sources:
        process_source(conn, client, source)


def page_details(client, url):
    try:
        response = client.get(url)
        if response.is_success and "html" in response.headers.get("content-type", ""):
            meta = page_meta(response.text)
            return meta_image(meta, str(response.url)), meta_summary(meta), article_text(response.text)
    except httpx.HTTPError:
        pass
    return None, None, None


def save_page(conn, post_id, image, summary, body):
    # New text changes what the post is about, so its embedding is cleared for the embed step to redo.
    # Article text is only kept for blogs that allow embeddings (T13.1).
    conn.execute(
        """UPDATE posts p SET image_url = COALESCE(p.image_url, %(image)s), summary = COALESCE(p.summary, %(summary)s),
               body_text = CASE WHEN s.embeddings_on THEN COALESCE(%(body)s, p.body_text) END,
               embedding = CASE WHEN (s.embeddings_on AND %(body)s::text IS NOT NULL)
                                     OR (p.summary IS NULL AND %(summary)s::text IS NOT NULL)
                                THEN NULL ELSE p.embedding END,
               page_checked_at = now()
           FROM sources s WHERE s.id = p.source_id AND p.id = %(id)s""",
        {"image": image, "summary": summary, "body": body, "id": post_id},
    )


def enrich_posts(conn, client, limit=PAGES_PER_TICK):
    posts = conn.execute(
        """SELECT id, url FROM posts WHERE page_checked_at IS NULL
           ORDER BY published_at DESC NULLS LAST LIMIT %s""",
        (limit,),
    ).fetchall()
    for post in posts:
        save_page(conn, post["id"], *page_details(client, post["url"]))


def visit_all_pages(conn, client, per_site=PAGES_PER_SITE, workers=PAGE_WORKERS):
    posts = conn.execute("SELECT id, url FROM posts WHERE page_checked_at IS NULL").fetchall()
    lanes = defaultdict(list)
    seen = Counter()
    for post in posts:
        site = urlparse(post["url"]).hostname
        lanes[(site, seen[site] % per_site)].append(post)
        seen[site] += 1
    results = queue.Queue()

    def visit(lane):
        for post in lane:
            try:
                results.put((post["id"], *page_details(client, post["url"])))
            except Exception:
                results.put((post["id"], None, None, None))

    # Threads only download; every database write happens here, on this connection.
    with ThreadPoolExecutor(workers) as pool:
        for lane in sorted(lanes.values(), key=len, reverse=True):
            pool.submit(visit, lane)
        for done in range(1, len(posts) + 1):
            save_page(conn, *results.get())
            if done % 200 == 0 or done == len(posts):
                print(f"visited {done}/{len(posts)} pages", flush=True)
    return len(posts)


def drop_repeated_summaries(conn, client=None):
    # Text shared by several posts of one blog is a site tagline or a category name, not a description.
    return conn.execute(
        """UPDATE posts SET summary = NULL, embedding = NULL
           WHERE (source_id, summary) IN (
               SELECT source_id, summary FROM posts WHERE summary IS NOT NULL
               GROUP BY source_id, summary HAVING count(*) >= %s)""",
        (REPEATED_SUMMARY,),
    ).rowcount


def process_pages(conn, client, limit=PAGES_PER_TICK):
    pages = conn.execute(
        """SELECT sp.url, sp.source_id FROM sitemap_pages sp JOIN sources s ON s.id = sp.source_id
           WHERE sp.checked_at IS NULL AND s.status = 'active'
           ORDER BY sp.lastmod DESC NULLS LAST LIMIT %s""",
        (limit,),
    ).fetchall()
    added = 0
    for page in pages:
        post = None
        try:
            response = client.get(page["url"])
            if response.is_success and "html" in response.headers.get("content-type", ""):
                post = page_post(response.text, page["url"])
        except httpx.HTTPError:
            pass
        with conn.transaction():
            if post:
                added += insert_post(conn, page["source_id"], post, page_checked=True)
            conn.execute("UPDATE sitemap_pages SET checked_at = now() WHERE url = %s", (page["url"],))
    return added


def owns_site(client, site_url, token):
    try:
        page = client.get(site_url)
        if page.is_success and page_meta(page.text).get("ai-book-verify") == token:
            return True
        file = client.get(urljoin(site_url, "/.well-known/ai-book.txt"))
        return file.is_success and token in file.text
    except httpx.HTTPError:
        return False


def check_new_submission(conn, client, source):
    feed_url = discover_feed(client, source["site_url"])
    if not feed_url:
        error = "No RSS or Atom feed found at this URL."
    elif conn.execute("SELECT 1 FROM sources WHERE feed_url = %s AND id <> %s", (feed_url, source["id"])).fetchone():
        error = "This feed is already on AI-Book."
    else:
        conn.execute("UPDATE sources SET feed_url = %s WHERE id = %s", (feed_url, source["id"]))
        process_source(conn, client, {**source, "feed_url": feed_url})
        return
    conn.execute("UPDATE sources SET last_error = %s, last_fetched_at = now() WHERE id = %s", (error, source["id"]))


def check_submissions(conn, client):
    new = conn.execute(
        # Explicit columns: psycopg caches plans, and SELECT * breaks a running worker when a migration adds a column.
        """SELECT id, handle, site_url, feed_url, sitemap_url, sitemap_paths, etag, last_modified, fetch_interval, fail_count
           FROM sources WHERE status = 'pending' AND submission_id IS NOT NULL
           AND last_fetched_at IS NULL AND last_error IS NULL"""
    ).fetchall()
    for source in new:
        check_new_submission(conn, client, source)

    for source in conn.execute("SELECT id, site_url, verify_token FROM sources WHERE verify_requested_at IS NOT NULL").fetchall():
        verified = owns_site(client, source["site_url"], source["verify_token"])
        conn.execute(
            """UPDATE sources SET verify_requested_at = NULL,
                   verified_at = CASE WHEN %s THEN now() ELSE verified_at END,
                   verify_error = CASE WHEN %s THEN NULL ELSE %s END
               WHERE id = %s""",
            (verified, verified, "Token not found in a <meta name=\"ai-book-verify\"> tag on your home page "
             "or in /.well-known/ai-book.txt.", source["id"]),
        )


def icon_bytes(client, url):
    if url.startswith("data:"):
        header, _, payload = url.partition(",")
        return base64.b64decode(payload) if header.endswith(";base64") else payload.encode()
    response = client.get(url)
    return response.content if response.is_success else b""


def find_icon(client, site_url):
    home = urljoin(site_url, "/")
    candidates = []
    for page_url in dict.fromkeys([site_url, home]):
        try:
            page = client.get(page_url)
            if page.is_success:
                candidates += page_icons(page.text, str(page.url))
        except httpx.HTTPError:
            pass
    candidates += [urljoin(home, "/apple-touch-icon.png"), urljoin(home, "/favicon.ico")]
    best, best_data, best_size = None, b"", 0
    for url in dict.fromkeys(candidates):
        try:
            data = icon_bytes(client, url)
        except (httpx.HTTPError, ValueError):
            continue
        size = image_size(data) or 0
        if size > best_size:
            best, best_data, best_size = url, data, size
    return best, best_data


def update_icons(conn, client):
    sources = conn.execute("SELECT id, site_url FROM sources WHERE icon_checked_at IS NULL").fetchall()
    for source in sources:
        url, data = find_icon(client, source["site_url"])
        if url:
            conn.execute("UPDATE sources SET icon_url = %s, icon_inset = %s, icon_checked_at = now() WHERE id = %s", (url, icon_inset(data), source["id"]))
        else:
            conn.execute("UPDATE sources SET icon_checked_at = now() WHERE id = %s", (source["id"],))


def tick(conn, client):
    # Submissions are checked between steps so a submitter never waits for a whole tick.
    for step in (fetch_due, update_icons, process_pages, drop_repeated_summaries, enrich_posts, drop_repeated_summaries, embed_posts):
        step(conn, client)
        check_submissions(conn, client)


def reject_private_hosts(request):
    # Submitted URLs are fetched from our server, so never let them reach internal addresses (also on redirects).
    try:
        addresses = {info[4][0] for info in socket.getaddrinfo(request.url.host, None)}
    except socket.gaierror as error:
        raise httpx.ConnectError(f"cannot resolve {request.url.host}", request=request) from error
    if not all(ipaddress.ip_address(address.split("%")[0]).is_global for address in addresses):
        raise httpx.ConnectError(f"{request.url.host} is not a public address", request=request)


def http_client():
    return httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=20, follow_redirects=True,
                        event_hooks={"request": [reject_private_hosts]})


def add_source(conn, handle, name, site_url, feed_url):
    conn.execute(
        "INSERT INTO sources (handle, name, site_url, feed_url, status) VALUES (%s, %s, %s, %s, 'active')",
        (handle, name, site_url, feed_url),
    )


def run(conn, client):
    conn.execute(f"LISTEN {NOTIFY_CHANNEL}")
    next_tick = time.monotonic()
    while True:
        check_submissions(conn, client)
        if time.monotonic() >= next_tick:
            tick(conn, client)
            next_tick = time.monotonic() + POLL_SECONDS
        for _ in conn.notifies(timeout=max(0, next_tick - time.monotonic()), stop_after=1):
            pass


def main():
    parser = argparse.ArgumentParser(prog="python -m ingest.feeds")
    commands = parser.add_subparsers(dest="command", required=True)
    add = commands.add_parser("add", help="register an active blog source")
    for field in ("handle", "name", "site_url", "feed_url"):
        add.add_argument(field)
    commands.add_parser("fetch", help="fetch due sources, look up missing icons and a batch of post images, once")
    commands.add_parser("run", help="repeat fetch every minute")
    commands.add_parser("embed", help="embed every post that has no vector yet")
    commands.add_parser("icons", help="look up the icon of every blog again")
    commands.add_parser("pages", help="visit every unchecked post page in parallel (image, description, article text), then embed in batches")
    discover = commands.add_parser("discover", help="find the feed URL of a site")
    discover.add_argument("site_url")
    args = parser.parse_args()

    if args.command == "discover":
        with http_client() as client:
            print(discover_feed(client, args.site_url) or "no feed found")
        return

    with psycopg.connect(DATABASE_URL, row_factory=dict_row, autocommit=True) as conn:
        if args.command == "add":
            add_source(conn, args.handle, args.name, args.site_url, args.feed_url)
            return
        if args.command == "embed":
            while (count := embed_posts(conn)):
                print(f"embedded {count} posts")
            return
        with http_client() as client:
            if args.command == "icons":
                conn.execute("UPDATE sources SET icon_checked_at = NULL")
                update_icons(conn, client)
                return
            if args.command == "pages":
                visit_all_pages(conn, client)
                drop_repeated_summaries(conn)
                while (count := embed_posts(conn)):
                    print(f"embedded {count} posts", flush=True)
                return
            if args.command == "fetch":
                check_submissions(conn, client)
                tick(conn, client)
            else:
                run(conn, client)


if __name__ == "__main__":
    main()
