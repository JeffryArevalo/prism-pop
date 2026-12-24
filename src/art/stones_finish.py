"""Finishes the pictures rendered by stones.py and props.py: a deeper rim, a glow around the highlights and a little more
   color; ice becomes clear, the chain gets a shadow, and the wing is drawn here.
   python stones_finish.py        reads out/raw, writes out"""
import os
import numpy as np
from PIL import Image, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); RAW = os.path.join(OUT, 'raw')
def blur(a, r): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255
def finish(im, rim=.42, glow=.5, sat=1.10):
    A = np.asarray(im.convert('RGBA')).astype(float) / 255; c, a = A[..., :3], A[..., 3:]; s = im.width / 384; wide = np.maximum(blur(a[..., 0], 3 * s)[..., None], 1e-3)
    fill = np.where(a > .5, c, np.stack([blur((c * a)[..., i], 3 * s) for i in range(3)], -1) / wide)              # color under the soft edge
    r = np.clip((1 - blur(a[..., 0], 7 * s)[..., None]) * 2, 0, 1) * a; c = c * (1 - rim * r) + fill * rim * r * np.array([.42, .30, .52])
    hi = np.clip((c.min(-1, keepdims=True) - .55) / .45, 0, 1) * a; g = np.stack([blur((c * hi)[..., i], 9 * s) for i in range(3)], -1); c = 1 - (1 - c) * (1 - g * glow)
    l = (c * np.array([.3, .59, .11])).sum(-1, keepdims=True); c = np.clip(l + (c - l) * sat, 0, 1); return Image.fromarray((np.concatenate([c, a], -1) * 255 + .5).astype(np.uint8))
def clear_ice(im, middle):           # see-through in the middle, solid at the edges and wherever it is white
    A = np.asarray(im.convert('RGBA')).astype(float) / 255; a = A[..., 3]; s = im.width / 384; edge = 1 - np.clip((blur(a, 13 * s) - .55) / .45, 0, 1); white = np.clip((A[..., 0] - .62) / .3, 0, 1); A[..., 3] = a * np.clip(middle + (1 - middle) * np.maximum(edge * 1.3, white), 0, 1); return Image.fromarray((A * 255 + .5).astype(np.uint8))
def shadowed(im, dy=5, r=6, k=.62):  # a soft shadow under thin things, so they stand off the gem behind them
    s = im.width / 384; a = im.getchannel('A'); sh = Image.new('L', im.size, 0); sh.paste(a, (0, round(dy * s))); sh = sh.filter(ImageFilter.GaussianBlur(r * s)).point(lambda v: int(v * k)); out = Image.new('RGBA', im.size, (18, 4, 58, 0)); out.putalpha(sh); out.alpha_composite(im); return out
def wing(size=384, over=4):          # the firefly's wing: a clear membrane with a bright border and veins
    W = size * over; s = W / 384; y, x = np.mgrid[0:W, 0:W] / s; root = (20, 232)
    def lobe(cx, cy, a, b, turn): c, d = np.cos(turn), np.sin(turn); u, v = (x - cx) * c + (y - cy) * d, -(x - cx) * d + (y - cy) * c; return 1 - np.sqrt((u / a) ** 2 + (v / (b * 1.12 * (1 + .22 * u / a))) ** 2)
    f = np.maximum(lobe(138, 142, 146, 60, -.76), lobe(122, 252, 106, 42, .12)); body = np.clip(f * 90 * 1.2 + .5, 0, 1); rim = np.clip(1 - f / .115, 0, 1) ** 1.5 * body; dist = np.hypot(x - root[0], y - root[1]); ang = np.arctan2(y - root[1], x - root[0]); vein = np.zeros_like(f)
    for a in (-1.12, -.92, -.72, -.52, -.02, .16): vein = np.maximum(vein, np.clip(1.6 - np.abs(np.sin(ang - a)) * dist / 1.5, 0, 1) * (np.cos(ang - a) > 0) * np.clip(1 - dist / 270, 0, 1))
    shine = np.clip(1 - np.hypot((x - 170) / 74, (y - 78) / 40), 0, 1) ** 1.2; base = np.stack([.52 + .36 * dist / 300, .86 + .06 * np.sin(dist / 40), np.ones_like(f)], -1); light = np.clip(rim * .95 + vein * .55 + shine * .6, 0, 1)[..., None]; c = base * (1 - light) + light; al = body * np.clip(.56 + .14 * dist / 300 + rim * .7 + vein * .5 + shine * .35, 0, 1); return Image.fromarray((np.concatenate([np.clip(c, 0, 1), al[..., None]], -1) * 255 + .5).astype(np.uint8)).resize((size, size), Image.LANCZOS)
LOOK = {'boom': (.30, .22, 1.06), 'star': (.34, .15, 1.04), 'gem': (.42, .5, 1.10), 'orb': (.38, .45, 1.16), 'logo_orb': (.38, .45, 1.16), 'geode': (.40, .30, 1.10), 'chain': (.55, .20, 1.05), 'gloom': (.10, .45, 1.10), 'lantern': (.36, .40, 1.08), 'glass': (.12, .25, 1.08), 'hammer': (.40, .25, 1.08), 'swap': (.40, .25, 1.10)}      # rim, glow, color
if __name__ == '__main__':
    wing().save(os.path.join(OUT, 'wing.png'))
    for f in sorted(os.listdir(RAW)):
        n = f[:-4]; im = Image.open(os.path.join(RAW, f)).convert('RGBA'); look = next((v for k, v in LOOK.items() if n.startswith(k)), None)
        if n == 'prism': continue
        if look: im = finish(im, *look)
        if n[:5] == 'glass': im = clear_ice(im, .60 if n == 'glass1' else .88)
        if n == 'chain': im = shadowed(im)
        if n == 'logo_orb': im = im.crop(im.getbbox()).resize(im.size, Image.LANCZOS)          # fills the ring in the logo
        im.save(os.path.join(OUT, n + '.png'))
    print('done')
