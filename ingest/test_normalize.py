import unittest
from datetime import datetime, timedelta, timezone

from ingest.normalize import (article_text, clean_text, is_image_url, meta_image, meta_summary, page_icon, page_meta, page_post, parse_date, parse_html, shorten,
                              sitemap_entries, valid_date)


class NormalizeTest(unittest.TestCase):
    def test_html_becomes_plain_text(self):
        markup = "<p>Why don&#8217;t <em>agents</em> overfit?</p><p>Next&nbsp;para</p><script>x()</script>"
        self.assertEqual(clean_text(markup), "Why don’t agents overfit? Next para")

    def test_first_image_is_found(self):
        self.assertEqual(parse_html('<p>a</p><img src="/one.png"><img src="/two.png">')[1], "/one.png")

    def test_emoji_and_tracking_pixels_are_not_images(self):
        markup = ('<img class="wp-smiley" src="https://s.w.org/images/core/emoji/17/72x72/1f5e3.png">'
                  '<img src="/pixel.gif" width="1" height="1"><img src="/real.jpg">')
        self.assertEqual(parse_html(markup)[1], "/real.jpg")

    def test_image_url_trusts_extension(self):
        self.assertTrue(is_image_url("https://x/a.JPG"))
        self.assertTrue(is_image_url("https://lh3.googleusercontent.com/abc=w528"))
        self.assertFalse(is_image_url("https://x/featured_image.pdf"))
        self.assertFalse(is_image_url(None))

    def test_plain_text_is_kept(self):
        self.assertEqual(clean_text("a < b & c"), "a < b & c")

    def test_shorten_cuts_at_word_boundary(self):
        self.assertEqual(shorten("alpha beta gamma", limit=12), "alpha beta…")
        self.assertEqual(shorten("short", limit=12), "short")

    def test_impossible_dates_become_none(self):
        now = datetime.now(timezone.utc)
        self.assertIsNone(valid_date(datetime(1, 1, 1, tzinfo=timezone.utc)))
        self.assertIsNone(valid_date(now + timedelta(days=30)))
        self.assertEqual(valid_date(now), now)

    def test_page_image_prefers_og_and_resolves_relative(self):
        markup = '<meta name="twitter:image" content="/tw.png"><meta content="/og.png?a=1&amp;b=2" property="og:image">'
        self.assertEqual(meta_image(page_meta(markup), "https://blog.example/post"), "https://blog.example/og.png?a=1&b=2")
        self.assertIsNone(meta_image(page_meta("<html></html>"), "https://blog.example/post"))

    def test_meta_summary_prefers_og_then_description(self):
        self.assertEqual(meta_summary(page_meta('<meta name="description" content="Plain &amp; short">')), "Plain & short")
        both = '<meta name="description" content="plain"><meta property="og:description" content="Open Graph">'
        self.assertEqual(meta_summary(page_meta(both)), "Open Graph")
        self.assertIsNone(meta_summary(page_meta("<html></html>")))


    def test_page_icon_prefers_touch_icon_then_svg_then_largest(self):
        base = "https://blog.example/blog/"
        small = '<link rel="icon" sizes="16x16" href="/16.png">'
        large = '<link rel="shortcut icon" sizes="192x192" href="/192.png">'
        svg = '<link rel="icon" type="image/svg+xml" href="/logo.svg">'
        touch = '<link rel="apple-touch-icon" href="touch.png">'
        self.assertEqual(page_icon(small + large, base), "https://blog.example/192.png")
        self.assertEqual(page_icon(small + large + svg, base), "https://blog.example/logo.svg")
        self.assertEqual(page_icon(small + svg + touch, base), "https://blog.example/blog/touch.png")
        self.assertIsNone(page_icon('<link rel="stylesheet" href="/a.css">', base))
        self.assertIsNone(page_icon('<link rel="icon" href="javascript:alert(1)">', base))


    def test_parse_date_formats(self):
        utc = timezone.utc
        self.assertEqual(parse_date("2026-12-03T00:00:00.000Z"), datetime(2026, 12, 3, tzinfo=utc))
        self.assertEqual(parse_date("2025-09-10T07:01:00+00:00"), datetime(2025, 9, 10, 7, 1, tzinfo=utc))
        self.assertEqual(parse_date("December 16, 2026"), datetime(2026, 12, 16, tzinfo=utc))
        self.assertEqual(parse_date("2025-12-16"), datetime(2025, 12, 16, tzinfo=utc))
        self.assertIsNone(parse_date("yesterday"))
        self.assertIsNone(parse_date(None))

    def test_page_post_reads_open_graph(self):
        markup = """<head><meta property="og:title" content="Introducing 100K context windows">
            <meta property="og:description" content="Claude&#x27;s context window expands.">
            <meta property="og:image" content="/cover.png">
            <script type="application/ld+json">{"datePublished": "2023-05-11T00:00:00.000Z"}</script></head>"""
        self.assertEqual(page_post(markup, "https://lab.example/news/100k"), {
            "url": "https://lab.example/news/100k",
            "title": "Introducing 100K context windows",
            "summary": "Claude's context window expands.",
            "image_url": "https://lab.example/cover.png",
            "published_at": datetime(2023, 5, 11, tzinfo=timezone.utc),
            "body_text": None,
        })
        self.assertIsNone(page_post("<head><title>No og</title></head>", "https://lab.example/x"))
        undated = '<meta property="og:title" content="Alignment team"><p>We study how to make models safe and honest.</p>'
        self.assertIsNone(page_post(undated, "https://lab.example/research/team/alignment"))

    def test_article_text_prefers_article_and_skips_page_chrome(self):
        paragraph = "Language models sometimes state false things with confidence, and we explain why that happens. " * 5
        markup = f"""<nav><ul><li>Home and all the other menu links</li></ul></nav>
            <p>Subscribe to our newsletter for weekly updates</p>
            <article><h2>Why models hallucinate</h2><p>{paragraph}</p><script>track()</script>
            <aside><p>Related: some other post you might like</p></aside></article>
            <footer><p>Copyright 2026 Example Lab, all rights reserved</p></footer>"""
        text = article_text(markup)
        self.assertTrue(text.startswith("Why models hallucinate Language models sometimes"))
        for chrome in ("menu links", "newsletter", "Related", "Copyright", "track"):
            self.assertNotIn(chrome, text)
        self.assertEqual(len(article_text(markup, words=5).split()), 5)

    def test_article_text_falls_back_to_whole_page_and_none(self):
        self.assertEqual(article_text("<div><p>A page with no article tag but real text.</p></div>"),
                         "A page with no article tag but real text.")
        self.assertIsNone(article_text("<nav><p>Only navigation links here</p></nav>"))

    def test_sitemap_entries_keep_posts_under_paths(self):
        xml = b"""<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
            <url><loc>https://lab.example/news</loc></url>
            <url><loc>https://lab.example/news/launch</loc><lastmod>2026-12-01</lastmod></url>
            <url><loc>https://lab.example/research/paper/</loc></url>
            <url><loc>https://lab.example/fr/news/launch</loc></url>
            <url><loc>https://lab.example/careers/engineer</loc></url></urlset>"""
        self.assertEqual(list(sitemap_entries(xml, ["/news/", "/research/"])), [
            ("https://lab.example/news/launch", datetime(2026, 12, 1, tzinfo=timezone.utc)),
            ("https://lab.example/research/paper/", None),
        ])


if __name__ == "__main__":
    unittest.main()
