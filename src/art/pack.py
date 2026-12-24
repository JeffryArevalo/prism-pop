"""Compresses the rendered artwork in out/ to WebP and writes ../js/art.js, which build.mjs inlines into the game.
   Also makes the small blurred backdrops and the logo with its orb.
   Sizes: WebP stores color at half resolution, so every picture needs about twice the dots it covers on a phone (three per point)."""
import base64, io, json, os
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageFilter, ImageEnhance
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')
PROPS = 'orb arrow wing lantern geode3 geode2 geode1 gloom chain glass1 glass2 star hammer swap'.split()
WORDS = {'shiny': 860, 'bright': 860, 'brilliant': 1120, 'dazzling': 1120, 'radiant': 1120, 'spectacular': 1200, 'prismpop': 1120}

def png(n): return Image.open(os.path.join(OUT, n + '.png')).convert('RGBA')
def wide(im, w): return im.resize((w, round(w * im.height / im.width)), Image.LANCZOS) if w < im.width else im
def webp(im, q): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, alpha_quality=88); return b.getvalue()

def make(name):
    if name in PROPS: return webp(png(name), 84)
    if name[:3] in ('gem', 'boo'): return webp(png(name), 88)
    if name[:3] == 'pip': return webp(png(name), 84)
    if name[:5] == 'word_': im = png(name); return webp(wide(im.crop(im.getbbox()), WORDS[name[5:]]), 74)
    if name == 'logo':                  # letters plus the orb sitting in the ring that was modelled for it
        logo = png('logo_letters'); px = logo.height / 2 * .965; cx, cy = logo.width / 2 + .02 * px, logo.height * (.5 - .013) + .455 * px; s = round(.584 * px)
        logo.alpha_composite(png('logo_orb').resize((s, s), Image.LANCZOS), (round(cx - s / 2), round(cy - s / 2))); return webp(wide(logo.crop(logo.getbbox()), 1300), 82)
    im = png('world' + name[-1]).convert('RGB')
    if name[:5] == 'world': return webp(im, 72)
    return webp(ImageEnhance.Color(im.resize((300, 720), Image.LANCZOS).crop((0, 80, 300, 640)).filter(ImageFilter.GaussianBlur(3.2))).enhance(1.12), 60)

if __name__ == '__main__':
    names = [f'{n}{k}' for k in range(6) for n in ('gem', 'boom')] + PROPS + ['pip0', 'pip1', 'pip2', 'logo'] + ['word_' + w for w in WORDS] + [f'{n}{w}' for w in range(5) for n in ('world', 'bg')]
    with ProcessPoolExecutor(max_workers=5) as pool: files = dict(zip(names, pool.map(make, names)))
    art = {k: 'data:image/webp;base64,' + base64.b64encode(v).decode() for k, v in files.items()}
    open(os.path.join(HERE, '..', 'js', 'art.js'), 'w', encoding='utf-8', newline='\n').write('/* Made by art/pack.py from the rendered pictures. */\nconst ART = ' + json.dumps(art, separators=(',', ':')) + ';\n')
    print({k: round(len(v) / 1024, 1) for k, v in files.items()}); print('total KB', sum(map(len, files.values())) // 1024)
