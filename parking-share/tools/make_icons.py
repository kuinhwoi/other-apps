"""Draws the home-screen icons: blue rounded square, white "P", small car + heart.

Run from parking-share/:  python tools/make_icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

BLUE = (30, 99, 233, 255)       # #1E63E9
WHITE = (255, 255, 255, 255)
CORAL = (255, 107, 107, 255)    # #FF6B6B
S = 1024                        # draw big, downscale for smooth edges
OUT = Path(__file__).resolve().parent.parent / "icons"


def font(px):
    for name in ("malgunbd.ttf", "arialbd.ttf", "C:/Windows/Fonts/malgunbd.ttf", "C:/Windows/Fonts/arialbd.ttf"):
        try:
            return ImageFont.truetype(name, px)
        except OSError:
            pass
    return ImageFont.load_default(px)


def heart(d, cx, cy, r, fill):
    # two circles + a triangle
    d.ellipse((cx - 2 * r, cy - r, cx, cy + r), fill=fill)
    d.ellipse((cx, cy - r, cx + 2 * r, cy + r), fill=fill)
    d.polygon([(cx - 1.9 * r, cy + r * 0.44), (cx, cy - r * 0.2), (cx + 1.9 * r, cy + r * 0.44), (cx, cy + 2.3 * r)], fill=fill)


def car(d, cx, cy, w):
    """Side-view car silhouette centred at (cx, cy), width w."""
    h = w * 0.30
    x0, x1 = cx - w / 2, cx + w / 2
    body_top = cy - h * 0.15
    # body
    d.rounded_rectangle((x0, body_top, x1, cy + h * 0.55), radius=h * 0.28, fill=WHITE)
    # cabin
    d.polygon([
        (cx - w * 0.30, body_top + 2), (cx - w * 0.17, cy - h * 0.95),
        (cx + w * 0.15, cy - h * 0.95), (cx + w * 0.32, body_top + 2),
    ], fill=WHITE)
    # windows (cut out in blue)
    d.polygon([(cx - w * 0.22, body_top - 2), (cx - w * 0.135, cy - h * 0.75), (cx - w * 0.02, cy - h * 0.75), (cx - w * 0.02, body_top - 2)], fill=BLUE)
    d.polygon([(cx + w * 0.02, body_top - 2), (cx + w * 0.02, cy - h * 0.75), (cx + w * 0.12, cy - h * 0.75), (cx + w * 0.23, body_top - 2)], fill=BLUE)
    # wheels
    wr = h * 0.32
    for wx in (cx - w * 0.28, cx + w * 0.28):
        d.ellipse((wx - wr - 10, cy + h * 0.55 - wr - 10, wx + wr + 10, cy + h * 0.55 + wr + 10), fill=BLUE)
        d.ellipse((wx - wr, cy + h * 0.55 - wr, wx + wr, cy + h * 0.55 + wr), fill=WHITE)
        d.ellipse((wx - wr * 0.4, cy + h * 0.55 - wr * 0.4, wx + wr * 0.4, cy + h * 0.55 + wr * 0.4), fill=BLUE)


def draw(maskable):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle((0, 0, S, S), fill=BLUE)
        scale = 0.78   # keep content inside the safe circle
    else:
        d.rounded_rectangle((0, 0, S - 1, S - 1), radius=int(S * 0.22), fill=BLUE)
        scale = 1.0
    c = S / 2

    def sx(v):  # position relative to centre, scaled
        return c + (v - c) * scale

    # "P"
    f = font(int(S * 0.56 * scale))
    box = d.textbbox((0, 0), "P", font=f)
    tw, th = box[2] - box[0], box[3] - box[1]
    d.text((c - tw / 2 - box[0], sx(S * 0.40) - th / 2 - box[1]), "P", font=f, fill=WHITE)
    # car + heart below
    car(d, sx(S * 0.47), sx(S * 0.80), S * 0.42 * scale)
    heart(d, sx(S * 0.78), sx(S * 0.735), S * 0.045 * scale, CORAL)
    return img


def main():
    OUT.mkdir(exist_ok=True)
    normal, mask = draw(False), draw(True)
    for size in (180, 192, 512):
        im = normal.resize((size, size), Image.LANCZOS)
        if size == 180:  # iOS adds its own rounding and dislikes transparency
            bg = Image.new("RGBA", im.size, BLUE)
            bg.alpha_composite(mask.resize((size, size), Image.LANCZOS))
            im = bg
        im.save(OUT / f"icon-{size}.png")
    mask.resize((512, 512), Image.LANCZOS).save(OUT / "icon-512-maskable.png")


if __name__ == "__main__":
    main()
