"""Draws the AI Book app icon into every icon file app.json uses. Run: venv/bin/python mobile/scripts/make_icons.py"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parent.parent / "assets"
SUPERSAMPLE = 4
TOP, BOTTOM = (0x6D, 0x78, 0xF7), (0x47, 0x52, 0xC4)
WHITE = (255, 255, 255, 255)
LINES = (0xC7, 0xCB, 0xFF, 255)

# The design lives on a 1000-unit square, centred on (500, 500).
LEFT_PAGE_TOP, LEFT_PAGE_BOTTOM = ((488, 485), (360, 425), (225, 455)), ((225, 770), (360, 740), (488, 805))
SPARKLES = (((500, 300), 125), ((680, 225), 48))
PAGE_LINES = (((275, 520), (440, 545)), ((275, 585), (440, 610)), ((275, 650), (395, 670)))


def quad(start, control, end, steps=40):
    return [((1 - t) ** 2 * start[0] + 2 * (1 - t) * t * control[0] + t * t * end[0],
             (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * control[1] + t * t * end[1])
            for t in (i / steps for i in range(steps + 1))]


def left_page():
    (spine_top, top_control, outer_top), (outer_bottom, bottom_control, spine_bottom) = LEFT_PAGE_TOP, LEFT_PAGE_BOTTOM
    return quad(spine_top, top_control, outer_top) + quad(outer_bottom, bottom_control, spine_bottom)


def sparkle(center, radius, steps=240):
    # An astroid: a four-pointed star with curved sides.
    return [(center[0] + radius * math.cos(t) ** 3, center[1] + radius * math.sin(t) ** 3)
            for t in (2 * math.pi * i / steps for i in range(steps))]


def mirror(points):
    return [(1000 - x, y) for x, y in points]


def draw_icon(size, content_scale=1.0, background=True, mono=False):
    canvas = size * SUPERSAMPLE
    image = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    if background:
        for y in range(canvas):
            t = y / canvas
            draw.line([(0, y), (canvas, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(TOP, BOTTOM)))

    unit = canvas / 1000 * content_scale
    offset = canvas / 2 - 500 * unit

    def place(points):
        return [(offset + x * unit, offset + y * unit) for x, y in points]

    for page in (left_page(), mirror(left_page())):
        draw.polygon(place(page), fill=WHITE)
    for center, radius in SPARKLES:
        draw.polygon(place(sparkle(center, radius)), fill=WHITE)
    if not mono:
        for line in PAGE_LINES:
            for points in (line, mirror(line)):
                draw.line(place(points), fill=LINES, width=round(22 * unit))
    return image.resize((size, size), Image.LANCZOS)


def main():
    draw_icon(1024).convert("RGB").save(ASSETS / "icon.png")
    # Android adaptive icons are cropped to a circle or squircle; the safe zone is the middle 66%.
    draw_icon(1024, content_scale=0.62, background=False).save(ASSETS / "android-icon-foreground.png")
    draw_icon(1024, content_scale=0.62, background=False, mono=True).save(ASSETS / "android-icon-monochrome.png")
    background = Image.new("RGB", (1024, 1024))
    ImageDraw.Draw(background).rectangle([0, 0, 1024, 1024], fill=(0x58, 0x65, 0xF2))
    background.save(ASSETS / "android-icon-background.png")
    draw_icon(1024, content_scale=0.62, background=False).save(ASSETS / "splash-icon.png")
    draw_icon(48).save(ASSETS / "favicon.png")


if __name__ == "__main__":
    main()
