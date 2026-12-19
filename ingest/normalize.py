import posixpath
import re
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse
from xml.etree import ElementTree

SUMMARY_LENGTH = 500
BODY_WORDS = 400
EARLIEST_DATE = datetime(1990, 1, 1, tzinfo=timezone.utc)
BLOCK_TAGS = {"p", "br", "div", "li", "ul", "ol", "tr", "td", "blockquote", "pre",
              "h1", "h2", "h3", "h4", "h5", "h6", "figure", "figcaption", "section", "article"}
HIDDEN_TAGS = {"script", "style"}
ARTICLE_SKIP = {"script", "style", "noscript", "nav", "header", "footer", "aside", "form", "button", "svg", "pre"}
ARTICLE_BLOCKS = {"p", "li", "h1", "h2", "h3", "h4", "blockquote"}
ARTICLE_CONTAINERS = {"article", "main"}
IMAGE_EXTENSIONS = {"", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"}
DATE_FORMATS = ("%B %d, %Y", "%b %d, %Y", "%Y-%m-%d")
JSON_LD_DATE = re.compile(r'"datePublished"\s*:\s*"([^"]+)"')
SITEMAP_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"


class TextParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.image = None
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in HIDDEN_TAGS:
            self.hidden += 1
        elif tag in BLOCK_TAGS:
            self.parts.append(" ")
        elif tag == "img" and self.image is None and is_content_image(dict(attrs)):
            self.image = dict(attrs)["src"]

    def handle_endtag(self, tag):
        if tag in HIDDEN_TAGS:
            self.hidden = max(0, self.hidden - 1)
        elif tag in BLOCK_TAGS:
            self.parts.append(" ")

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


class ArticleParser(HTMLParser):
    """Collects paragraph-like text, outside page chrome, noting whether it sits in <article>/<main>."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks = []
        self.current = []
        self.skip = self.container = self.block = 0

    def flush(self):
        text = " ".join("".join(self.current).split())
        if len(text) >= 20:
            self.blocks.append((self.container > 0, text))
        self.current = []

    def handle_starttag(self, tag, attrs):
        if tag in ARTICLE_SKIP:
            self.skip += 1
        elif tag in ARTICLE_CONTAINERS:
            self.container += 1
        elif tag in ARTICLE_BLOCKS:
            self.flush()
            self.block += 1

    def handle_endtag(self, tag):
        if tag in ARTICLE_SKIP:
            self.skip = max(0, self.skip - 1)
        elif tag in ARTICLE_CONTAINERS:
            self.flush()
            self.container = max(0, self.container - 1)
        elif tag in ARTICLE_BLOCKS:
            self.flush()
            self.block = max(0, self.block - 1)

    def handle_data(self, data):
        if self.block and not self.skip:
            self.current.append(data)


def article_text(markup, words=BODY_WORDS):
    parser = ArticleParser()
    parser.feed(markup or "")
    parser.close()
    parser.flush()
    inside = [text for in_container, text in parser.blocks if in_container]
    chosen = inside if len(" ".join(inside).split()) >= 50 else [text for _, text in parser.blocks]
    return " ".join(" ".join(chosen).split()[:words]) or None


class MetaParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        key = attrs.get("property") or attrs.get("name") or attrs.get("itemprop")
        if tag == "meta" and key and attrs.get("content"):
            self.meta.setdefault(key, attrs["content"])


def page_meta(markup):
    parser = MetaParser()
    parser.feed(markup)
    return parser.meta


class IconLinkParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        rel = (attrs.get("rel") or "").lower().split()
        if tag == "link" and attrs.get("href") and ("icon" in rel or "apple-touch-icon" in rel):
            self.links.append(attrs)


def icon_rank(link):
    rel = link["rel"].lower().split()
    if "apple-touch-icon" in rel:
        return (3, 0)
    if link.get("type") == "image/svg+xml" or link["href"].lower().endswith(".svg"):
        return (2, 0)
    sizes = [int(size.split("x")[0]) for size in (link.get("sizes") or "").lower().split() if "x" in size and size.split("x")[0].isdigit()]
    return (1, max(sizes, default=0))


def page_icon(markup, page_url):
    parser = IconLinkParser()
    parser.feed(markup)
    if not parser.links:
        return None
    icon = urljoin(page_url, max(parser.links, key=icon_rank)["href"])
    # API clients put this straight into <img src>, so only web and inline-image URLs are allowed.
    return icon if icon.startswith(("https://", "http://", "data:image/")) else None


def is_content_image(attrs):
    src = attrs.get("src") or ""
    tiny = attrs.get("width") in ("0", "1") or attrs.get("height") in ("0", "1")
    return bool(src) and "emoji" not in src and "emoji" not in (attrs.get("class") or "") and not tiny


def is_image_url(url):
    # Feeds mislabel files (ML@CMU marks a PDF as medium="image"), so trust the extension when there is one.
    return bool(url) and posixpath.splitext(urlparse(url).path)[1].lower() in IMAGE_EXTENSIONS


def parse_html(markup):
    parser = TextParser()
    parser.feed(markup or "")
    parser.close()
    return " ".join("".join(parser.parts).split()), parser.image


def clean_text(markup):
    return parse_html(markup)[0]


def shorten(text, limit=SUMMARY_LENGTH):
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(",.;:") + "…"


def valid_date(value):
    if value and EARLIEST_DATE <= value <= datetime.now(timezone.utc) + timedelta(days=1):
        return value
    return None


def meta_image(meta, page_url):
    image = meta.get("og:image") or meta.get("twitter:image")
    return urljoin(page_url, image) if is_image_url(image) else None


def meta_summary(meta):
    return shorten(clean_text(meta.get("og:description") or meta.get("description"))) or None


def parse_date(text):
    text = (text or "").strip()
    if not text:
        return None
    try:
        value = datetime.fromisoformat(text)
    except ValueError:
        for date_format in DATE_FORMATS:
            try:
                value = datetime.strptime(text, date_format)
                break
            except ValueError:
                continue
        else:
            return None
    return valid_date(value if value.tzinfo else value.replace(tzinfo=timezone.utc))


def page_post(markup, page_url):
    meta = page_meta(markup)
    title = clean_text(meta.get("og:title") or meta.get("twitter:title"))
    json_ld_date = JSON_LD_DATE.search(markup)
    published = parse_date(meta.get("article:published_time") or meta.get("datePublished") or (json_ld_date and json_ld_date.group(1)))
    # Undated pages under a blog path are team, product or category pages, not posts.
    if not title or not published:
        return None
    return {
        "url": page_url,
        "title": title,
        "summary": meta_summary(meta),
        "image_url": meta_image(meta, page_url),
        "published_at": published,
        "body_text": article_text(markup),
    }


def sitemap_entries(content, paths):
    for node in ElementTree.fromstring(content).iter(f"{SITEMAP_NS}url"):
        url = (node.findtext(f"{SITEMAP_NS}loc") or "").strip()
        path = urlparse(url).path
        if any(path.startswith(prefix) and len(path.rstrip("/")) > len(prefix.rstrip("/")) for prefix in paths):
            yield url, parse_date(node.findtext(f"{SITEMAP_NS}lastmod"))
