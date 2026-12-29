#!/usr/bin/env python3
"""Rebuild every GovernorBrief logo and icon file from one definition.

    python3 tests/make-logo.py

The symbol is the G block: a printing block with a serif G on its face, built exactly like
the BLOOM Learning Labs B block and in the same colours: ink navy, ivory and teal.
Beside it the name is set in Source Serif 4, then a hairline, then the strapline in Source Sans 3.
One-colour versions for single-colour printing are written to brand/mono/.

Needs: fonttools, brotli, uharfbuzz, Pillow and playwright (pip). Set CHROMIUM to a browser
path if playwright has none of its own. The lettering is saved as outlines, so the logos
never depend on a font being installed.
"""
import io, os

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Learning Labs block colours: ink on light, ivory on dark, and the square behind the icons.
MIDNIGHT, WHITE, TILE = "#162b3c", "#f7f5f0", "#15293a"
NAME = "GovernorBrief"
STRAP = "From Information to Assurance"


# ---------------------------------------------------------------- lettering
class Face:
    def __init__(self, file):
        self.tt = TTFont(os.path.join(ROOT, "fonts", file + ".woff2"))
        buf = io.BytesIO()
        self.tt.flavor = None
        self.tt.save(buf)
        self.hb = hb.Font(hb.Face(buf.getvalue()))
        self.glyphs = self.tt.getGlyphSet()
        self.order = self.tt.getGlyphOrder()
        self.em = self.tt["head"].unitsPerEm
        self.cap = self.tt["OS/2"].sCapHeight / self.em


SERIF, SANS = Face("source-serif-4-600"), Face("source-sans-3-400")


def run(text, f, size, x, baseline, tracking=0.0):
    """Outline one run of text. Returns (path data, ink left, ink right)."""
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(f.hb, buf, {"kern": True, "liga": False})
    k = size / f.em
    out, pen_x, lo, hi = [], x, None, None
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        name = f.order[info.codepoint]
        t = (k, 0, 0, -k, pen_x + pos.x_offset * k, baseline)
        sp = SVGPathPen(f.glyphs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
        f.glyphs[name].draw(TransformPen(sp, t))
        if sp.getCommands():
            out.append(sp.getCommands())
            bp = BoundsPen(f.glyphs)
            f.glyphs[name].draw(TransformPen(bp, t))
            lo = bp.bounds[0] if lo is None else min(lo, bp.bounds[0])
            hi = bp.bounds[2] if hi is None else max(hi, bp.bounds[2])
        pen_x += pos.x_advance * k + tracking * size
    return "".join(out), lo, hi


def set_at(text, f, size, left, baseline, tracking=0.0):
    """The same, with the ink starting exactly at `left`. Returns (path data, ink right)."""
    _, lo, _ = run(text, f, size, 0, baseline, tracking)
    d, _, hi = run(text, f, size, left - lo, baseline, tracking)
    return d, hi


# ---------------------------------------------------------------- the G block
# Same grid and shapes as the B and A blocks: the block fills x 14..107, y 14..110.
def letter(cap, base):
    size = cap / SERIF.cap
    _, lo, hi = run("G", SERIF, size, 0, base)
    return run("G", SERIF, size, 67 - (lo + hi) / 2, base)[0]


G = letter(53, 93.1)
ON_DARK = dict(out=WHITE, lid="#24415a", acc="#2db5a8", face="#1b3347", flute=TILE)
ON_LIGHT = dict(out=MIDNIGHT, lid="#e6e1d4", acc="#157a70", face="#ffffff", flute="#f7f5f0")


def one_colour(ink):
    paper = "#ffffff" if ink != "#ffffff" else "none"
    return dict(out=ink, lid=paper, acc=ink, face=paper, flute=paper)


def block(c):
    o, a = c["out"], c["acc"]
    return (f'<path d="M20.2 94.1 32 107.1H101" fill="none" stroke="{o}" stroke-opacity=".16" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<polygon points="18.2,22.6 89.2,18.6 102,29.6 32,29.6" fill="{c["lid"]}" stroke="{o}" stroke-width="4.5" stroke-linejoin="round"/>'
            f'<path d="M27.2 23.4 83.2 20.2" fill="none" stroke="{a}" stroke-width="2.6" stroke-linecap="round" stroke-opacity=".85"/>'
            f'<polygon points="18.2,22.6 32,29.6 32,103.6 18.2,91.6" fill="{o}" stroke="{o}" stroke-width="4.5" stroke-linejoin="round"/>'
            f'<path d="M24.6 33.1V90.6" fill="none" stroke="{c["flute"]}" stroke-opacity=".3" stroke-width="1.6" stroke-linecap="round"/>'
            f'<rect x="31" y="28.6" width="72" height="76" rx="3.5" fill="{c["face"]}" stroke="{o}" stroke-width="4.5" stroke-linejoin="round"/>'
            f'<rect x="36.5" y="34.1" width="61" height="65" rx="1.5" fill="none" stroke="{a}" stroke-opacity=".28" stroke-width="1.3"/>'
            f'<path d="{G}" transform="translate(2.4 2.2)" fill="{a}" fill-opacity=".28"/>'
            f'<path d="{G}" fill="{o}" stroke="{o}" stroke-width="1.2" stroke-linejoin="round"/>')


def favicon():
    """The block redrawn on a 32 x 32 pixel grid for browser tabs: no fine lines, a larger G,
    and the front face sitting exactly on pixel boundaries at 32 px."""
    size = 13 / SERIF.cap
    _, lo, hi = run("G", SERIF, size, 0, 25.5)
    g = run("G", SERIF, size, 18 - (lo + hi) / 2, 25.5)[0]
    o, a, f = ON_DARK["out"], ON_DARK["acc"], ON_DARK["face"]
    return (f'<path d="M2 5 26 2 30 8H6Z" fill="{a}"/><path d="M2 5 6 8V30L2 26Z" fill="{o}"/>'
            f'<path d="M6 8H30V30H6Z" fill="{o}"/><path d="M8 10H28V28H8Z" fill="{f}"/>'
            f'<path d="{g}" fill="{o}" stroke="{o}" stroke-width=".6"/>')


# ---------------------------------------------------------------- lockups
# Lockups are 112 units high and shown at 56 px, or 48 px on phones. Widths are multiples of 14,
# so both sizes are whole pixels. At 56 px the right edge of the block falls on a pixel boundary.
H, K = 112, 10 / 9
BLOCK_X = 104 - 105.25 * K       # outer right edge of the block at 104 units (52 px)
BLOCK_Y = (H - 96 * K) / 2 - 14 * K
NAME_X, NAME_SIZE = 130, 61


def svg(w, h, body, label, bg=None):
    r = f'<rect width="{w:.0f}" height="{h:.0f}" rx="16" fill="{bg}"/>' if bg else ""
    return (f'<svg role="img" aria-label="{label}" xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" '
            f'height="{h:.0f}" viewBox="0 0 {w:.0f} {h:.0f}"><title>{label}</title>{r}{body}</svg>\n')


def lockup(kind, ink, bg=None, pad=0, mono=False):
    """kind: 'primary' (block and name), 'full' (with hairline and strapline), 'wordmark' (name only)."""
    if mono and ink == WHITE:
        ink = "#ffffff"
    c = one_colour(ink) if mono else (ON_DARK if ink == WHITE else ON_LIGHT)
    base = 58 + SERIF.cap * NAME_SIZE / 2
    if kind == "wordmark":
        d, hi = set_at(NAME, SERIF, NAME_SIZE, 2, SERIF.cap * NAME_SIZE + 4, .01)
        return svg(hi + 2, SERIF.cap * NAME_SIZE + 8, f'<path d="{d}" fill="{ink}"/>', NAME)
    d, right = set_at(NAME, SERIF, NAME_SIZE, NAME_X, base, .01)
    parts = [f'<g transform="translate({BLOCK_X:.3f} {BLOCK_Y:.3f}) scale({K:.5f})">{block(c)}</g>', f'<path d="{d}" fill="{ink}"/>']
    if kind == "full":
        rule = 2 * round((right + 26) / 2) + 1
        size = 35
        sd, right = set_at(STRAP, SANS, size, rule + 27, 58 + SANS.cap * size / 2)
        parts.append(f'<path d="M{rule} 32V84" stroke="{ink}" stroke-opacity=".35" stroke-width="2" fill="none"/><path d="{sd}" fill="{ink}"/>')
    w = -(-(right + 4) // 14) * 14
    return svg(w + 2 * pad, H + 2 * pad, f'<g transform="translate({pad} {pad})">{"".join(parts)}</g>', NAME + (". " + STRAP + "." if kind == "full" else ""), bg)


def tile(scale, c=ON_DARK, bg=TILE, rx=0):
    """The block alone on a 100-unit square, `scale` being the share of the height it fills."""
    k = scale * 100 / 96
    r = f'<rect width="100" height="100" rx="{rx}" fill="{bg}"/>' if bg else ""
    return (f'<svg role="img" aria-label="{NAME}" xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><title>{NAME}</title>{r}'
            f'<g transform="translate({50 - 60.5 * k:.3f} {50 - 62 * k:.3f}) scale({k:.5f})">{block(c)}</g></svg>\n')


# ---------------------------------------------------------------- output
def write(rel, text):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)
    return path


SHOTS = []


def png(src_rel, dst_rel, width=None, height=None):
    """Queue a PNG render (transparent background); they are all drawn in one browser at the end."""
    SHOTS.append((src_rel, dst_rel, width, height))


def render():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None)
        pg = b.new_page()
        for src, dst, width, height in SHOTS:
            text = open(os.path.join(ROOT, src), encoding="utf-8").read()
            w0, h0 = (float(v) for v in text.split('viewBox="0 0 ')[1].split('"')[0].split())
            w, h = width or round(height * w0 / h0), height or round(width * h0 / w0)
            pg.set_viewport_size({"width": w, "height": h})
            pg.set_content(f"<style>*{{margin:0}}svg{{display:block;width:{w}px;height:{h}px}}</style>{text}")
            os.makedirs(os.path.dirname(os.path.join(ROOT, dst)), exist_ok=True)
            pg.screenshot(path=os.path.join(ROOT, dst), omit_background=True)
        b.close()


def main():
    # logos used by the site
    write("logo-header-light.svg", lockup("primary", MIDNIGHT))
    write("logo-header-white.svg", lockup("primary", WHITE))
    write("logo-lockup-light.svg", lockup("full", MIDNIGHT))
    write("logo-lockup-white.svg", lockup("full", WHITE))
    write("logo-lockup-dark.svg", lockup("full", WHITE, bg="#163047", pad=35))
    write("logo-mark.svg", tile(.78, rx=18))
    write("logo-mark-white.svg", tile(.96, bg=None))
    write("logo-mark-midnight.svg", tile(.96, ON_LIGHT, bg=None))

    # browser and phone icons
    write("favicon.svg", f'<svg role="img" aria-label="{NAME}" xmlns="http://www.w3.org/2000/svg" width="32" height="32" '
          f'viewBox="0 0 32 32"><title>{NAME}</title><rect width="32" height="32" rx="6" fill="{TILE}"/>{favicon()}</svg>\n')
    write("icon-square.tmp.svg", tile(.74))      # phones round the corners themselves
    for n in (16, 32, 48):
        png("favicon.svg", f"favicon-{n}.png", n, n)
    for f, n in (("apple-touch-icon.png", 180), ("icon-192.png", 192), ("icon-512.png", 512)):
        png("icon-square.tmp.svg", f, n, n)

    # brand kit: name-only logo and ready-to-place PNGs for documents and slides
    write("brand/logo-wordmark-light.svg", lockup("wordmark", MIDNIGHT))
    write("brand/logo-wordmark-white.svg", lockup("wordmark", WHITE))
    for src, dst in (("logo-header-light.svg", "logo-primary-midnight"), ("logo-header-white.svg", "logo-primary-white"),
                     ("logo-lockup-light.svg", "logo-full-midnight"), ("logo-lockup-white.svg", "logo-full-white"),
                     ("brand/logo-wordmark-light.svg", "logo-wordmark-midnight"), ("brand/logo-wordmark-white.svg", "logo-wordmark-white")):
        png(src, f"brand/png/{dst}.png", width=1600)
    png("logo-mark.svg", "brand/png/symbol-tile.png", 1024, 1024)
    png("logo-mark-midnight.svg", "brand/png/symbol-midnight.png", 1024, 1024)
    png("logo-mark-white.svg", "brand/png/symbol-white.png", 1024, 1024)
    png("logo-header-white.svg", "tests/summary/logo-header-white.png", width=1600)

    # one-colour versions, for single-colour printing, engraving, embroidery and fax-quality copies
    for kind, name in (("primary", "logo-primary"), ("full", "logo-full")):
        write(f"brand/mono/{name}-midnight.svg", lockup(kind, MIDNIGHT, mono=True))
        write(f"brand/mono/{name}-white.svg", lockup(kind, WHITE, mono=True))
        write(f"brand/mono/{name}-black.svg", lockup(kind, "#000000", mono=True))
    write("brand/mono/symbol-midnight.svg", tile(.96, one_colour(MIDNIGHT), bg=None))
    write("brand/mono/symbol-white.svg", tile(.96, one_colour("#ffffff"), bg=None))

    render()
    os.remove(os.path.join(ROOT, "icon-square.tmp.svg"))
    ims = [Image.open(os.path.join(ROOT, f"favicon-{n}.png")).convert("RGBA") for n in (16, 32, 48)]
    ims[2].save(os.path.join(ROOT, "favicon.ico"), format="ICO", sizes=[(16, 16), (32, 32), (48, 48)], append_images=ims[:2])
    os.remove(os.path.join(ROOT, "favicon-48.png"))
    print("logo files rebuilt")


if __name__ == "__main__":
    main()
