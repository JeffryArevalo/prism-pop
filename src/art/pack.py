"""Compresses the rendered artwork in out/ to WebP and writes ../js/art.js, which build.mjs inlines into the game.
   Also makes the small blurred backdrops and the logo with its orb. Takes a minute or two."""
import base64, io, json, os
from PIL import Image, ImageFilter, ImageEnhance
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')
art, sizes = {}, {}
def put(name, im, q, method=6):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=method, alpha_quality=90, exact=False); art[name] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode(); sizes[name] = len(b.getvalue())
def png(n): return Image.open(os.path.join(OUT, n + '.png'))
for k in range(6):
    put(f'gem{k}', png(f'gem{k}').convert('RGBA'), 93); put(f'boom{k}', png(f'boom{k}').convert('RGBA'), 92)
for n in 'orb arrow wing lantern geode3 geode2 geode1 gloom chain glass1 glass2 star hammer swap'.split():
    put(n, png(n).convert('RGBA'), 90)
for k in range(3): put(f'pip{k}', png(f'pip{k}').convert('RGBA').resize((400, 400), Image.LANCZOS), 90)
# logo: letters plus the orb sitting in the ring that was modelled for it
logo = png('logo_letters').convert('RGBA'); px = logo.height / 2; r = .285 * px; cx, cy = logo.width / 2 + .02 * px, logo.height / 2 + .455 * px
orb = png('logo_orb').convert('RGBA'); s = round(r * 2 * 1.025); orb = orb.resize((s, s), Image.LANCZOS); logo.alpha_composite(orb, (round(cx - s / 2), round(cy - s / 2)))
box = logo.getbbox(); logo = logo.crop(box); logo = logo.resize((860, round(860 * logo.height / logo.width)), Image.LANCZOS); put('logo', logo, 88)
for n in 'shiny bright brilliant dazzling radiant spectacular prismpop'.split():
    im = png('word_' + n).convert('RGBA'); im = im.crop(im.getbbox()); put('word_' + n, im.resize((round(im.width * 200 / im.height), 200), Image.LANCZOS), 82)
for w in range(5):
    im = png(f'world{w}').convert('RGB'); put(f'world{w}', im.resize((800, 1920), Image.LANCZOS), 80)
    b = im.resize((300, 720), Image.LANCZOS).crop((0, 80, 300, 640)).filter(ImageFilter.GaussianBlur(3.2)); put(f'bg{w}', ImageEnhance.Color(b).enhance(1.12), 60)
open(os.path.join(HERE, '..', 'js', 'art.js'), 'w', encoding='utf-8').write('/* Made by art/pack.py from the rendered pictures. */\nconst ART = ' + json.dumps(art, separators=(',', ':')) + ';\n')
print({k: round(v / 1024, 1) for k, v in sizes.items()}); print('total KB', sum(sizes.values()) // 1024)
