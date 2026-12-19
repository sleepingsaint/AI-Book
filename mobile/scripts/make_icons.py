"""Draws the AI Book app icon into every icon file app.json uses.

    venv/bin/python mobile/scripts/make_icons.py <concept>          # write the icon files
    venv/bin/python mobile/scripts/make_icons.py --preview <dir>    # render every concept side by side
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parent.parent / "assets"
SUPERSAMPLE = 4
TOP, BOTTOM = (0x6D, 0x78, 0xF7), (0x47, 0x52, 0xC4)
ACCENT = (0x58, 0x65, 0xF2)
WHITE = (255, 255, 255)
LIGHT = (0xC7, 0xCB, 0xFF)
# White blended over the blurple, so faded shapes stay opaque (Android draws the foreground over a plain layer).
FADED = (0xC4, 0xC9, 0xFB)
FAINT = (0x95, 0x9D, 0xF7)


class Canvas:
    """Drawing on a 1000-unit square centred on (500, 500), scaled to the real image."""

    def __init__(self, image, content_scale):
        self.draw = ImageDraw.Draw(image)
        self.unit = image.width / 1000 * content_scale
        self.offset = image.width / 2 - 500 * self.unit

    def xy(self, x, y):
        return (self.offset + x * self.unit, self.offset + y * self.unit)

    def polygon(self, points, fill):
        self.draw.polygon([self.xy(*p) for p in points], fill=fill)

    def circle(self, center, radius, fill):
        x, y = self.xy(*center)
        r = radius * self.unit
        self.draw.ellipse([x - r, y - r, x + r, y + r], fill=fill)

    def rect(self, box, radius, fill):
        x0, y0 = self.xy(box[0], box[1])
        x1, y1 = self.xy(box[2], box[3])
        self.draw.rounded_rectangle([x0, y0, x1, y1], radius=radius * self.unit, fill=fill)

    def line(self, start, end, width, fill):
        self.draw.line([self.xy(*start), self.xy(*end)], fill=fill, width=round(width * self.unit))
        for point in (start, end):
            self.circle(point, width / 2, fill)


def sparkle(center, radius, steps=240):
    # An astroid (a four-pointed star with curved sides), fattened so its tips survive at small sizes.
    return [(center[0] + radius * math.copysign(abs(math.cos(t)) ** 2.2, math.cos(t)),
             center[1] + radius * math.copysign(abs(math.sin(t)) ** 2.2, math.sin(t)))
            for t in (2 * math.pi * i / steps for i in range(steps))]


def quad(start, control, end, steps=40):
    return [((1 - t) ** 2 * start[0] + 2 * (1 - t) * t * control[0] + t * t * end[0],
             (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * control[1] + t * t * end[1])
            for t in (i / steps for i in range(steps + 1))]


def nodes(c):
    """An open book whose pages carry a small network of connected nodes."""
    page = quad((490, 335), (350, 270), (190, 305)) + quad((190, 680), (350, 650), (490, 725))
    for points in (page, [(1000 - x, y) for x, y in page]):
        c.polygon(points, WHITE)
    graph = {"a": (305, 450), "b": (420, 560), "c": (300, 600), "d": (585, 455), "e": (700, 560), "f": (585, 620)}
    for start, end in ("ab", "bc", "ac", "bd", "bf", "de", "ef"):
        c.line(graph[start], graph[end], 20, LIGHT)
    for name, point in graph.items():
        c.circle(point, 34 if name in "bd" else 28, ACCENT)


def feed(c):
    """A feed of post cards, with an AI sparkle on the top card."""
    for top, color in ((560, FAINT), (410, FADED), (260, WHITE)):
        c.rect((200, top, 800, top + 170), 40, color)
        c.circle((290, top + 85), 44, ACCENT if color == WHITE else LIGHT)
        c.line((370, top + 62), (710, top + 62), 24, LIGHT if color == WHITE else WHITE)
        c.line((370, top + 112), (600, top + 112), 24, LIGHT if color == WHITE else WHITE)
    c.polygon(sparkle((775, 250), 125), ACCENT)
    c.polygon(sparkle((775, 250), 95), WHITE)


def rail(c):
    """The app itself: a rail of blog icons beside a page of posts."""
    for y, color in ((330, FADED), (500, WHITE), (670, FADED)):
        c.circle((290, y), 62, color)
    c.rect((195, 440, 215, 560), 10, WHITE)
    c.rect((400, 250, 810, 750), 52, WHITE)
    for y, end in ((350, 730), (430, 700), (510, 730), (590, 640)):
        c.line((470, y), (end, y), 30, LIGHT)
    c.polygon(sparkle((700, 670), 62), ACCENT)


CONCEPTS = {"nodes": nodes, "feed": feed, "rail": rail}


def draw_icon(concept, size, content_scale=1.0, background=True):
    canvas = size * SUPERSAMPLE
    image = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    if background:
        draw = ImageDraw.Draw(image)
        for y in range(canvas):
            t = y / canvas
            draw.line([(0, y), (canvas, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(TOP, BOTTOM)))
    CONCEPTS[concept](Canvas(image, content_scale))
    return image.resize((size, size), Image.LANCZOS)


def monochrome(foreground):
    # Android tints themed icons itself, so only the shape matters: near-white stays, colored detail becomes a cut-out.
    lightest = Image.eval(foreground.convert("L"), lambda v: max(0, min(255, (v - 170) * 255 // 85)))
    alpha = Image.composite(lightest, Image.new("L", foreground.size), foreground.getchannel("A"))
    shape = Image.new("RGBA", foreground.size, (255, 255, 255, 0))
    shape.putalpha(alpha)
    return shape


def write_assets(concept):
    draw_icon(concept, 1024).convert("RGB").save(ASSETS / "icon.png")
    # Android adaptive icons are cropped to a circle or squircle; the safe zone is the middle 66%.
    foreground = draw_icon(concept, 1024, content_scale=0.62, background=False)
    foreground.save(ASSETS / "android-icon-foreground.png")
    foreground.save(ASSETS / "splash-icon.png")
    monochrome(foreground).save(ASSETS / "android-icon-monochrome.png")
    Image.new("RGB", (1024, 1024), ACCENT).save(ASSETS / "android-icon-background.png")
    draw_icon(concept, 48).save(ASSETS / "favicon.png")


def preview(directory):
    # Each concept large, on a circle mask (Android) and tiny (home-screen size), in one sheet.
    names = list(CONCEPTS)
    sheet = Image.new("RGB", (len(names) * 420 + 20, 560), (0x1E, 0x1F, 0x22))
    for i, name in enumerate(names):
        x = 20 + i * 420
        sheet.paste(draw_icon(name, 400).convert("RGB"), (x, 20))
        mask = Image.new("L", (120, 120))
        ImageDraw.Draw(mask).ellipse([0, 0, 119, 119], fill=255)
        sheet.paste(draw_icon(name, 120).convert("RGB"), (x, 430), mask)
        sheet.paste(draw_icon(name, 48).convert("RGB"), (x + 150, 466))
        ImageDraw.Draw(sheet).text((x + 230, 480), name, fill=(220, 220, 220))
    Path(directory).mkdir(parents=True, exist_ok=True)
    sheet.save(Path(directory) / "icon-concepts.png")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--preview"]:
        preview(sys.argv[2])
    else:
        write_assets(sys.argv[1])
