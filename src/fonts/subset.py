"""Cuts the Fredoka font down to the letters the game uses and writes it as text for build.mjs. Usage: python subset.py <folder with the brotli package>"""
import base64, io, os, sys; sys.path.append(sys.argv[1])
from fontTools.ttLib import TTFont; from fontTools.varLib import instancer; from fontTools import subset
H = os.path.dirname(os.path.abspath(__file__)); f = instancer.instantiateVariableFont(TTFont(os.path.join(H, 'fredoka-Fredoka_wdth,wght.ttf')), {'wdth': 100, 'wght': (400, 700)})
o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'tnum', 'mark', 'ccmp']; s = subset.Subsetter(o); s.populate(text=''.join(map(chr, range(32, 127))) + '×·’‘“”…+−'); s.subset(f); f.flavor = 'woff2'
b = io.BytesIO(); f.save(b); open(os.path.join(H, 'fredoka.b64'), 'w').write(base64.b64encode(b.getvalue()).decode()); print('KB', round(len(b.getvalue()) / 1024, 1))
