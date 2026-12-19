import unittest
from unittest import mock
from datetime import datetime, timedelta, timezone

import feedparser
import httpx
import psycopg
from psycopg.rows import dict_row

from ingest.embed import embed_posts
from ingest.feeds import (DATABASE_URL, MAX_FAILURES, check_submissions, discover_feed, drop_repeated_summaries, enrich_posts, find_icon, visit_all_pages, feed_links,
                          fetch_feed, process_pages, process_source, reject_private_hosts, retry_delay, to_post)

ATOM = b"""<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <title>Blog</title>
  <entry>
    <title> Scaling laws </title>
    <link href="https://blog.example/scaling"/>
    <updated>2026-12-01T10:00:00Z</updated>
    <summary>Short summary</summary>
    <media:thumbnail url="https://blog.example/cover.png"/>
  </entry>
  <entry><title>No link</title></entry>
  <entry>
    <title>Don&amp;#8217;t panic</title>
    <link href="https://blog.example/panic"/>
    <updated>0001-01-01T00:00:00Z</updated>
    <content type="html">&lt;p&gt;Full &lt;b&gt;article&lt;/b&gt;&lt;/p&gt;&lt;img src="/fig.png"&gt;</content>
  </entry>
</feed>"""

SOURCE = {"feed_url": "https://blog.example/feed", "etag": '"v1"', "last_modified": None}


class ToPostTest(unittest.TestCase):
    def test_maps_entry_fields(self):
        entries = feedparser.parse(ATOM).entries
        self.assertEqual(to_post(entries[0]), {
            "url": "https://blog.example/scaling",
            "title": "Scaling laws",
            "summary": "Short summary",
            "image_url": "https://blog.example/cover.png",
            "published_at": datetime(2026, 12, 1, 10, tzinfo=timezone.utc),
        })

    def test_normalizes_html_entry(self):
        post = to_post(feedparser.parse(ATOM).entries[2])
        self.assertEqual(post["title"], "Don’t panic")
        self.assertEqual(post["summary"], "Full article")
        self.assertEqual(post["image_url"], "https://blog.example/fig.png")
        self.assertIsNone(post["published_at"])

    def test_skips_entry_without_link(self):
        self.assertIsNone(to_post(feedparser.parse(ATOM).entries[1]))


class FetchFeedTest(unittest.TestCase):
    def client(self, handler):
        return httpx.Client(transport=httpx.MockTransport(handler))

    def test_not_modified_returns_no_entries(self):
        def handler(request):
            self.assertEqual(request.headers["If-None-Match"], '"v1"')
            return httpx.Response(304)
        entries, _ = fetch_feed(self.client(handler), SOURCE)
        self.assertEqual(entries, [])

    def test_parses_feed_and_returns_etag(self):
        entries, headers = fetch_feed(self.client(lambda r: httpx.Response(200, content=ATOM, headers={"ETag": '"v2"'})), SOURCE)
        self.assertEqual(len(entries), 3)
        self.assertEqual(headers["etag"], '"v2"')

    def test_http_error_raises(self):
        with self.assertRaises(httpx.HTTPStatusError):
            fetch_feed(self.client(lambda r: httpx.Response(500)), SOURCE)


class DiscoverTest(unittest.TestCase):
    def test_reads_alternate_links(self):
        html = '''<head><link rel="stylesheet" href="/a.css">
            <link rel="alternate" type="application/rss+xml" href="/blog/feed/">'''
        self.assertEqual(feed_links(html, "https://blog.example/blog/"), ["https://blog.example/blog/feed/"])

    def test_falls_back_to_common_paths(self):
        def handler(request):
            if request.url.path == "/blog/rss.xml":
                return httpx.Response(200, content=ATOM)
            return httpx.Response(404 if request.url.path != "/blog/" else 200, text="<html></html>")
        client = httpx.Client(transport=httpx.MockTransport(handler))
        self.assertEqual(discover_feed(client, "https://blog.example/blog"), "https://blog.example/blog/rss.xml")


class FindIconTest(unittest.TestCase):
    def test_keeps_the_largest_icon_that_loads(self):
        png = lambda size: b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + size.to_bytes(4, "big") * 2
        pages = {
            "/blog/": '<link rel="apple-touch-icon" href="/missing.png"><link rel="icon" href="/small.png">',
            "/": '<link rel="icon" sizes="180x180" href="/big.png">',
        }
        files = {"/small.png": png(16), "/big.png": png(180), "/favicon.ico": png(32)}

        def handler(request):
            path = request.url.path
            if path in pages:
                return httpx.Response(200, html=pages[path])
            return httpx.Response(200, content=files[path]) if path in files else httpx.Response(404, html="not found")

        client = httpx.Client(transport=httpx.MockTransport(handler))
        self.assertEqual(find_icon(client, "https://blog.example/blog/")[0], "https://blog.example/big.png")

    def test_none_when_nothing_loads(self):
        client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(404)))
        self.assertEqual(find_icon(client, "https://blog.example/"), (None, b""))


class PrivateHostTest(unittest.TestCase):
    def test_internal_addresses_are_refused(self):
        for url in ("http://127.0.0.1:5432/", "http://localhost/", "http://10.0.0.8/", "http://169.254.169.254/latest", "http://[::1]/"):
            with self.assertRaises(httpx.ConnectError, msg=url):
                reject_private_hosts(httpx.Request("GET", url))

    def test_public_address_passes(self):
        reject_private_hosts(httpx.Request("GET", "https://1.1.1.1/"))


class RetryDelayTest(unittest.TestCase):
    def test_doubles_per_failure_up_to_a_day(self):
        hour = timedelta(hours=1)
        self.assertEqual(retry_delay(hour, 1), timedelta(hours=2))
        self.assertEqual(retry_delay(hour, 3), timedelta(hours=8))
        self.assertEqual(retry_delay(hour, 9), timedelta(days=1))


class ScheduleTest(unittest.TestCase):
    """Runs against the local Postgres inside a transaction that is rolled back."""

    def setUp(self):
        try:
            self.conn = psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=2)
        except psycopg.OperationalError:
            self.skipTest("local Postgres is not running")
        self.addCleanup(self.conn.close)
        self.addCleanup(self.conn.rollback)
        self.source_id = self.conn.execute(
            """INSERT INTO sources (handle, name, site_url, feed_url, status)
               VALUES ('schedule-test', 'Test', 'https://blog.example/', 'https://blog.example/feed', 'active')
               RETURNING id"""
        ).fetchone()["id"]

    def source(self):
        return self.conn.execute("SELECT * FROM sources WHERE id = %s", (self.source_id,)).fetchone()

    def process(self, response):
        client = httpx.Client(transport=httpx.MockTransport(lambda request: response))
        process_source(self.conn, client, self.source())

    def test_success_schedules_next_fetch_and_resets_failures(self):
        self.conn.execute("UPDATE sources SET fail_count = 3, last_error = 'old' WHERE id = %s", (self.source_id,))
        self.process(httpx.Response(200, content=ATOM))
        source = self.source()
        self.assertEqual((source["fail_count"], source["last_error"]), (0, None))
        self.assertEqual(source["next_fetch_at"] - source["last_fetched_at"], timedelta(hours=1))

    def test_failure_backs_off(self):
        self.process(httpx.Response(500))
        source = self.source()
        self.assertEqual(source["fail_count"], 1)
        self.assertIn("500", source["last_error"])
        self.assertEqual(source["next_fetch_at"] - source["last_fetched_at"], timedelta(hours=2))

    def test_enrich_sets_page_image_once(self):
        self.conn.execute(
            "INSERT INTO posts (source_id, url, title, published_at) VALUES (%s, 'https://blog.example/p', 'P', now() + interval '1 hour')",
            (self.source_id,),
        )
        requests = []

        def handler(request):
            requests.append(request.url)
            return httpx.Response(200, html='<meta property="og:image" content="/cover.png">')

        client = httpx.Client(transport=httpx.MockTransport(handler))
        enrich_posts(self.conn, client, limit=1)
        enrich_posts(self.conn, client, limit=1)
        image = self.conn.execute("SELECT image_url FROM posts WHERE url = 'https://blog.example/p'").fetchone()["image_url"]
        self.assertEqual(image, "https://blog.example/cover.png")
        self.assertEqual(requests.count(httpx.URL("https://blog.example/p")), 1)

    def test_enrich_fills_missing_summary_and_clears_embedding(self):
        self.conn.execute(
            """INSERT INTO posts (source_id, url, title, image_url, embedding, published_at)
               VALUES (%s, 'https://blog.example/q', 'Q', 'https://blog.example/q.png', array_fill(0.1, ARRAY[384])::vector,
                       now() + interval '1 hour')""",
            (self.source_id,),
        )
        page = '<meta property="og:description" content="What the post is about."><meta property="og:image" content="/other.png">'
        client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(200, html=page)))
        enrich_posts(self.conn, client, limit=1)
        post = self.conn.execute(
            "SELECT summary, image_url, embedding IS NULL AS needs_embedding FROM posts WHERE url = 'https://blog.example/q'"
        ).fetchone()
        self.assertEqual(post, {"summary": "What the post is about.", "image_url": "https://blog.example/q.png", "needs_embedding": True})

    def test_enrich_reads_article_text_for_posts_with_image_and_summary(self):
        self.conn.execute("UPDATE sources SET embeddings_allowed = true WHERE id = %s", (self.source_id,))
        self.conn.execute(
            """INSERT INTO posts (source_id, url, title, summary, image_url, embedding, published_at)
               VALUES (%s, 'https://blog.example/b', 'B', 'Feed summary', 'https://blog.example/b.png',
                       array_fill(0.1, ARRAY[384])::vector, now() + interval '1 hour')""",
            (self.source_id,),
        )
        page = "<article><p>" + "The full argument of the post, in its own words. " * 10 + "</p></article>"
        client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(200, html=page)))
        enrich_posts(self.conn, client, limit=1)
        post = self.conn.execute(
            "SELECT summary, body_text, embedding IS NULL AS needs_embedding FROM posts WHERE url = 'https://blog.example/b'"
        ).fetchone()
        self.assertEqual(post["summary"], "Feed summary")
        self.assertTrue(post["body_text"].startswith("The full argument of the post"))
        self.assertTrue(post["needs_embedding"])

    def test_enrich_keeps_no_article_text_without_consent(self):
        self.conn.execute(
            """INSERT INTO posts (source_id, url, title, summary, image_url, published_at)
               VALUES (%s, 'https://blog.example/n', 'N', 'Feed summary', 'https://blog.example/n.png', now() + interval '1 hour')""",
            (self.source_id,),
        )
        page = "<article><p>" + "The full argument of the post, in its own words. " * 10 + "</p></article>"
        client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(200, html=page)))
        enrich_posts(self.conn, client, limit=1)
        post = self.conn.execute("SELECT body_text, page_checked_at FROM posts WHERE url = 'https://blog.example/n'").fetchone()
        self.assertIsNone(post["body_text"])
        self.assertIsNotNone(post["page_checked_at"])

    def test_embed_only_consenting_blogs_and_drop_article_text(self):
        other = self.conn.execute(
            """INSERT INTO sources (handle, name, site_url, feed_url, status, category)
               VALUES ('schedule-test-lab', 'Lab', 'https://lab.example/', 'https://lab.example/feed', 'active', 'lab') RETURNING id"""
        ).fetchone()["id"]
        for source_id, url in ((self.source_id, "https://blog.example/e"), (other, "https://lab.example/e")):
            self.conn.execute(
                "INSERT INTO posts (source_id, url, title, body_text, published_at) VALUES (%s, %s, 'E', 'Article words', now())",
                (source_id, url),
            )
        with mock.patch("ingest.embed.embed_texts", lambda texts: [[0.1] * 384 for _ in texts]):
            embed_posts(self.conn, limit=10_000)
        rows = {r["url"]: r for r in self.conn.execute(
            "SELECT url, embedding IS NOT NULL AS embedded, body_text FROM posts WHERE url LIKE '%/e'").fetchall()}
        self.assertEqual(rows["https://lab.example/e"]["embedded"], True)
        self.assertIsNone(rows["https://lab.example/e"]["body_text"])
        self.assertEqual(rows["https://blog.example/e"]["embedded"], False)

    def test_visit_all_pages_in_parallel_saves_every_page(self):
        urls = [f"https://{site}.example/p{i}" for site in ("a", "b", "c") for i in range(5)]
        for url in urls:
            self.conn.execute(
                "INSERT INTO posts (source_id, url, title, published_at) VALUES (%s, %s, 'T', now() + interval '1 hour')",
                (self.source_id, url),
            )
        self.conn.execute("UPDATE posts SET page_checked_at = now() WHERE NOT (url = ANY(%s))", (urls,))
        self.conn.execute("UPDATE sources SET embeddings_allowed = true WHERE id = %s", (self.source_id,))
        page = "<article><p>" + "Words from the article itself. " * 20 + "</p></article>"

        def handler(request):
            if request.url.path == "/p3":
                raise httpx.ConnectError("down")
            return httpx.Response(200, html=page)

        client = httpx.Client(transport=httpx.MockTransport(handler))
        self.assertEqual(visit_all_pages(self.conn, client), 15)
        rows = self.conn.execute(
            "SELECT url, page_checked_at IS NOT NULL AS checked, body_text IS NOT NULL AS has_body FROM posts WHERE url = ANY(%s)",
            (urls,),
        ).fetchall()
        self.assertTrue(all(row["checked"] for row in rows))
        self.assertEqual({row["url"] for row in rows if not row["has_body"]}, {f"https://{site}.example/p3" for site in "abc"})

    def test_repeated_summaries_are_dropped(self):
        for i, summary in enumerate(["Site tagline", "Site tagline", "Site tagline", "A real description"]):
            self.conn.execute(
                "INSERT INTO posts (source_id, url, title, summary) VALUES (%s, %s, 'T', %s)",
                (self.source_id, f"https://blog.example/r{i}", summary),
            )
        drop_repeated_summaries(self.conn)
        summaries = self.conn.execute(
            "SELECT summary FROM posts WHERE source_id = %s ORDER BY url", (self.source_id,)
        ).fetchall()
        self.assertEqual([row["summary"] for row in summaries], [None, None, None, "A real description"])

    def test_sitemap_source_queues_pages_then_builds_posts(self):
        source_id = self.conn.execute(
            """INSERT INTO sources (handle, name, site_url, sitemap_url, sitemap_paths, status)
               VALUES ('sitemap-test', 'Lab', 'https://lab.example/', 'https://lab.example/sitemap.xml', '{/news/}', 'active')
               RETURNING *"""
        ).fetchone()
        # lastmod just ahead of now, so this page sorts before any real queued pages.
        soon = (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()
        sitemap = f"""<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
            <url><loc>https://lab.example/news/launch</loc><lastmod>{soon}</lastmod></url>
            <url><loc>https://lab.example/careers/x</loc></url></urlset>""".encode()
        page = '<meta property="og:title" content="Launch"><meta property="article:published_time" content="2026-12-01">'

        def handler(request):
            return httpx.Response(200, content=sitemap) if request.url.path == "/sitemap.xml" else httpx.Response(200, html=page)

        client = httpx.Client(transport=httpx.MockTransport(handler))
        process_source(self.conn, client, source_id)
        self.assertEqual(process_pages(self.conn, client, limit=1), 1)
        post = self.conn.execute("SELECT title, published_at, page_checked_at FROM posts WHERE url = 'https://lab.example/news/launch'").fetchone()
        self.assertEqual(post["title"], "Launch")
        self.assertEqual(post["published_at"], datetime(2026, 12, 1, tzinfo=timezone.utc))
        self.assertIsNotNone(post["page_checked_at"])
        queued = self.conn.execute("SELECT url, checked_at FROM sitemap_pages WHERE source_id = %s", (source_id["id"],)).fetchall()
        self.assertEqual([(q["url"], q["checked_at"] is not None) for q in queued], [("https://lab.example/news/launch", True)])

    def submission(self, handle, site_url):
        return self.conn.execute(
            """INSERT INTO sources (handle, name, site_url, status, submission_id, submitted_at, verify_token)
               VALUES (%s, 'Sub', %s, 'pending', gen_random_uuid(), now(), 'tok123') RETURNING id""",
            (handle, site_url),
        ).fetchone()["id"]

    def test_submission_finds_feed_and_fetches_preview(self):
        source_id = self.submission("sub-test", "https://author.example/")

        def handler(request):
            if request.url.path == "/feed.xml":
                return httpx.Response(200, content=ATOM)
            return httpx.Response(200, html='<link rel="alternate" type="application/atom+xml" href="/feed.xml">')

        check_submissions(self.conn, httpx.Client(transport=httpx.MockTransport(handler)))
        source = self.conn.execute("SELECT * FROM sources WHERE id = %s", (source_id,)).fetchone()
        self.assertEqual((source["feed_url"], source["status"], source["last_error"]), ("https://author.example/feed.xml", "pending", None))
        self.assertIsNotNone(source["last_fetched_at"])
        posts = self.conn.execute("SELECT count(*) FROM posts WHERE source_id = %s", (source_id,)).fetchone()["count"]
        self.assertEqual(posts, 2)

    def test_submission_without_feed_reports_error(self):
        source_id = self.submission("sub-nofeed", "https://author.example/")
        check_submissions(self.conn, httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(404))))
        error = self.conn.execute("SELECT last_error FROM sources WHERE id = %s", (source_id,)).fetchone()["last_error"]
        self.assertEqual(error, "No RSS or Atom feed found at this URL.")

    def test_verification_by_meta_tag_or_file(self):
        meta_id = self.submission("sub-meta", "https://meta.example/")
        file_id = self.submission("sub-file", "https://file.example/")
        none_id = self.submission("sub-none", "https://none.example/")
        self.conn.execute("UPDATE sources SET verify_requested_at = now(), last_fetched_at = now() WHERE id IN (%s, %s, %s)", (meta_id, file_id, none_id))

        def handler(request):
            if request.url.host == "meta.example" and request.url.path == "/":
                return httpx.Response(200, html='<meta name="ai-book-verify" content="tok123">')
            if request.url.host == "file.example" and request.url.path == "/.well-known/ai-book.txt":
                return httpx.Response(200, text="tok123\n")
            return httpx.Response(404)

        check_submissions(self.conn, httpx.Client(transport=httpx.MockTransport(handler)))
        rows = {r["id"]: r for r in self.conn.execute("SELECT * FROM sources WHERE id IN (%s, %s, %s)", (meta_id, file_id, none_id))}
        self.assertIsNotNone(rows[meta_id]["verified_at"])
        self.assertIsNotNone(rows[file_id]["verified_at"])
        self.assertIsNone(rows[none_id]["verified_at"])
        self.assertIn("ai-book-verify", rows[none_id]["verify_error"])
        self.assertTrue(all(r["verify_requested_at"] is None for r in rows.values()))

    def test_disables_after_max_failures(self):
        self.conn.execute("UPDATE sources SET fail_count = %s WHERE id = %s", (MAX_FAILURES - 1, self.source_id))
        self.process(httpx.Response(500))
        self.assertEqual(self.source()["status"], "disabled")


if __name__ == "__main__":
    unittest.main()
