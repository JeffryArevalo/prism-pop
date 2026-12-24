"""Compresses the rendered artwork in out/ to WebP and writes ../js/art.js, which build.mjs inlines into the game.
   Also puts the orb into the logo.
   Sizes: WebP stores color at half resolution, so every picture needs about twice the dots it covers on a phone (three per point)."""
import base64, io, json, os
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')
PROPS = 'orb arrowh arrowv shard0 shard1 shard2 shard3 shard4 wing lantern geode3 geode2 geode1 gloom chain glass1 glass2 star hammer swap'.split()
WORDS = {'shiny': 860, 'bright': 860, 'brilliant': 1120, 'dazzling': 1120, 'radiant': 1120, 'spectacular': 1200, 'prismpop': 1120}

def png(n): return Image.open(os.path.join(OUT, n + '.png')).convert('RGBA')
def wide(im, w): return im.resize((w, round(w * im.height / im.width)), Image.LANCZOS) if w < im.width else im
def webp(im, q): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, alpha_quality=88); return b.getvalue()

SKIN = {0: (354, 1.04, 1.0), 1: (25, 1.10, 1.08), 2: (47, 1.10, 1.20), 4: (212, 1.02, 1.05), 5: (278, .96, 1.02)}      # hue, richness, brightness
def skin(im, c):                        # Pip in the color of a gem: only the green parts change, so eyes, blush and belly stay as they are
    A = np.asarray(im).astype(float) / 255; r, g, b = A[..., 0], A[..., 1], A[..., 2]; top, low = A[..., :3].max(-1), A[..., :3].min(-1); span = np.maximum(top - low, 1e-6); hue, rich, bright = SKIN[c]
    h = np.where(top == g, 60 * ((b - r) / span + 2), np.where(top == r, 60 * (((g - b) / span) % 6), 60 * ((r - g) / span + 4))) % 360; own = np.clip((h - 62) / 22, 0, 1) * np.clip((178 - h) / 14, 0, 1) * np.clip((span - .03) / .05, 0, 1)
    H = ((hue - (h - 112) * .30) % 360) / 60; s = np.clip(span / np.maximum(top, 1e-6) * rich, 0, 1); v = np.clip(top ** .92 * bright, 0, 1); f = H % 1; p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s); k = H.astype(int) % 6
    new = np.stack([np.choose(k, x) for x in ((v, q, p, p, t, v), (t, v, v, q, p, p), (p, p, t, v, v, q))], -1); A[..., :3] += (new - A[..., :3]) * own[..., None]; return Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8))

def make(name):
    if name[:5] == 'shard': return webp(wide(png(name), 192), 82)
    if name in PROPS: return webp(png(name), 84)
    if name[:3] in ('gem', 'boo'): return webp(png(name), 88)
    if name[:3] == 'pip': return webp(png(name), 84) if len(name) == 4 else webp(skin(wide(png(name[:4]), 330), int(name[4])), 82)
    if name[:5] == 'word_': im = png(name); return webp(wide(im.crop(im.getbbox()), WORDS[name[5:]]), 74)
    if name == 'logo':                  # letters plus the orb sitting in the ring that was modelled for it
        logo = png('logo_letters'); px = logo.height / 2 * .965; cx, cy = logo.width / 2 + .02 * px, logo.height * (.5 - .013) + .455 * px; s = round(.584 * px)
        logo.alpha_composite(png('logo_orb').resize((s, s), Image.LANCZOS), (round(cx - s / 2), round(cy - s / 2))); return webp(wide(logo.crop(logo.getbbox()), 1300), 82)
    return webp(png(name).convert('RGB'), 74)          # the lands

if __name__ == '__main__':
    names = [f'{n}{k}' for k in range(6) for n in ('gem', 'boom')] + [f'gem{k}b' for k in range(6)] + PROPS + ['pip0', 'pip1', 'pip2', 'logo'] + [f'pip{k}{c}' for k in range(3) for c in SKIN] + ['word_' + w for w in WORDS] + [f'world{w}' for w in range(5)]
    with ProcessPoolExecutor(max_workers=5) as pool: files = dict(zip(names, pool.map(make, names)))
    art = {k: 'data:image/webp;base64,' + base64.b64encode(v).decode() for k, v in files.items()}
    open(os.path.join(HERE, '..', 'js', 'art.js'), 'w', encoding='utf-8', newline='\n').write('/* Made by art/pack.py from the rendered pictures. */\nconst ART = ' + json.dumps(art, separators=(',', ':')) + ';\n')
    print({k: round(len(v) / 1024, 1) for k, v in files.items()}); print('total KB', sum(map(len, files.values())) // 1024)
