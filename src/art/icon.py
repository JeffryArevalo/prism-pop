"""Makes the home screen icon (icon.png), the browser tab icon (icon.b64) and the picture shown when the link is shared (share.jpg).
   Needs out/ (from bake.mjs) and ../js/art.js (from pack.py)."""
import base64, io, json, math, os
from PIL import Image, ImageFilter, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); ROOT = os.path.join(HERE, '..', '..')
def png(n): return Image.open(os.path.join(OUT, n + '.png'))
js = open(os.path.join(HERE, '..', 'js', 'art.js'), encoding='utf-8').read(); logo = Image.open(io.BytesIO(base64.b64decode(json.loads(js[js.index('{'):js.rindex('}') + 1])['logo'].split(',')[1]))).convert('RGBA')
def glow(size, inner, outer, cx=.5, cy=.42):
    w, h = size; im = Image.new('RGB', (w, h)); g = Image.radial_gradient('L').resize((int(w * 1.9), int(w * 1.9)))   # 0 in the middle, 255 at the rim
    m = Image.new('L', (w, h), 255); m.paste(g, (int(w * cx - g.width / 2), int(h * cy - g.height / 2))); return Image.composite(Image.new('RGB', (w, h), outer), Image.new('RGB', (w, h), inner), m)
def rays(im, cx, cy, n=14, alpha=26):
    o = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(o); R = max(im.size) * 1.5
    for k in range(n):
        a = 2 * math.pi * k / n; b = a + math.pi / n; d.polygon([(cx, cy), (cx + R * math.cos(a), cy + R * math.sin(a)), (cx + R * math.cos(b), cy + R * math.sin(b))], fill=(255, 255, 255, alpha))
    return Image.alpha_composite(im.convert('RGBA'), o.filter(ImageFilter.GaussianBlur(2)))
def pip(size, pose=1):                       # the pupils are drawn by the page, so add them here
    im = png(f'pip{pose}').convert('RGBA').resize((1024, 1024), Image.LANCZOS); d = ImageDraw.Draw(im); y = [27, 29.6, 25.4][pose] * 10.24
    for x in (277.5, 648):
        for r, c, ox, oy in ((43, (32, 19, 58), 0, 0), (13, (255, 255, 255), -14, -16), (7, (190, 184, 204), 12, 15)): d.ellipse([x + ox - r, y + oy - r, x + ox + r, y + oy + r], fill=c)
    return im.resize((size, size), Image.LANCZOS)
def put_on(im, pic, x, y, shadow=.45, blur=14, drop=12):
    if shadow: s = Image.new('RGBA', im.size, (0, 0, 0, 0)); s.paste((24, 4, 80, int(255 * shadow)), (round(x), round(y + drop)), pic.split()[3]); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(blur)))
    l = Image.new('RGBA', im.size, (0, 0, 0, 0)); l.paste(pic, (round(x), round(y)), pic); return Image.alpha_composite(im, l)
def gem(name, size, turn=0): return png(name).convert('RGBA').rotate(turn, Image.BICUBIC, expand=False).resize((size, size), Image.LANCZOS)
ic = rays(glow((720, 720), (255, 120, 200), (92, 40, 205)), 360, 330); ic = put_on(ic, gem('orb', 560), 80, -40, .35, 20, 16); ic = put_on(ic, pip(820), -50, 96)
ic = ic.convert('RGB').resize((180, 180), Image.LANCZOS); ic.save(os.path.join(ROOT, 'icon.png'), optimize=True)
b = io.BytesIO(); ic.resize((64, 64), Image.LANCZOS).save(b, 'PNG', optimize=True); open(os.path.join(HERE, 'icon.b64'), 'w').write('data:image/png;base64,' + base64.b64encode(b.getvalue()).decode())
W, H = 1200, 630; sh = rays(glow((W, H), (255, 138, 208), (98, 44, 212), .80, .5), 965, 330, 18, 34)
for name, size, x, y, turn in (('gem0', 150, 40, 420, 14), ('boom2', 140, 190, 480, -10), ('gem4', 130, 330, 455, 8), ('gem3', 120, 470, 500, -14), ('gem5', 135, 590, 470, 12), ('gem1', 110, 20, 60, -16), ('gem3', 90, 1100, 40, 20), ('gem2', 80, 720, 30, -12)): sh = put_on(sh, gem(name, size, turn), x, y)
lg = logo.resize((690, round(690 * logo.height / logo.width)), Image.LANCZOS); sh = put_on(sh, lg, 60, 60); sh = put_on(sh, pip(480), 725, 130)
sh.convert('RGB').save(os.path.join(ROOT, 'share.jpg'), quality=86, optimize=True); print('icon.png, icon.b64, share.jpg')
