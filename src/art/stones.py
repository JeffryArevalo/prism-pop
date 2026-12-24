"""The gems, modelled and lit in Blender 4.5 (free, blender.org). Every stone is cut the way a jeweller cuts one: a smooth
outline, then flat planes. The top is clear glass, the back is a colored foil whose facets differ in brightness.

    blender -b --factory-startup -P stones.py -- OUT_DIR SIZE SAMPLES JOBS        e.g.  out/raw 384 64 gem0,gem0b,boom0

Jobs: gem0..5, gem0b..5b (the same stone with the light on the other side), boom0..5 (set in gold), arrowh, arrowv,
shard0..4 (grey, colored by the game), star. Afterwards stones_finish.py adds the glow and the darker rim."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio import *

def shape(k, bevel=.016, up=33, down=44, table=.27):
    ring = lambda n, slope, shift=0, off=0: [(360 / n * i + off, slope, shift) for i in range(n)]
    if k == 0: az = [-42, -14, 14, 42, 70, 98, 128]; return solid(cut(heart_half(), [(a, up, 0) for a in az] + [(a + 14, up + 9, .012) for a in az[:-1]], [(a, down, 0) for a in (-42, -10, 24, 58, 92, 126)], table, mirrors=[(1, 0, 0)]), [I, Matrix.Scale(-1, 4, (1, 0, 0))], bevel)
    if k == 1: return solid(cut(rounded(poly(6, 1.0), .13), ring(6, up) + ring(6, up - 3, -.015, 30), ring(6, down) + ring(6, down - 2, 0, 30), table), bevel=bevel)
    if k == 2:
        n = Vector(at(1.04, 90)) - Vector(at(.60, 54)); az = math.degrees(math.atan2(-n.x, n.y)); arm = rounded([(0, 0), at(.60, 54), at(1.04, 90), at(.60, 126)], [.0001, .0001, .15, .0001])
        return solid(cut(arm, [(az, up, 0), (180 - az, up, 0)], [(az, down, 0), (180 - az, down, 0)], table, mirrors=[(math.sin(R(a)), -math.cos(R(a)), 0) for a in (54, 126)]), [Matrix.Translation((0, -.055, 0)) @ Matrix.Rotation(R(72 * i), 4, 'Z') for i in range(5)], bevel)
    if k == 3: return solid(cut(rounded([(.88, -.55), (.88, .55), (.55, .88), (-.55, .88), (-.88, .55), (-.88, -.55), (-.55, -.88), (.55, -.88)], .06), ring(8, 50) + ring(8, 30, -.115), ring(8, 60) + ring(8, 42, -.203) + ring(8, 25, -.84), .235), bevel=bevel)
    if k == 4:
        r, cy_ = .665, -.29; a1 = 90 - math.degrees(math.acos(r / (1.0 - cy_))); arc = [(at(r, a)[0], cy_ + at(r, a)[1]) for a in [180 - a1 + (180 + 2 * a1) * i / 40 for i in range(41)]]; o = arc + rounded(arc[:-1] + [arc[-1], (0, 1.0)], [.0001] * 41 + [.09], 6)[-7:]
        return solid(cut(o, [(a, up, 0) for a in (a1 - 1, -8, -45, -90, -135, -172, 181 - a1)] + [(a, up + 9, .012) for a in (8, -27, -67, -113, -153, 172)], [(a, down, 0) for a in (a1 - 1, -8, -49, -90, -131, -172, 181 - a1)], table), bevel=bevel)
    if k == 5: w, h = .80, 1.0; s = math.degrees(math.atan2(w, h)); side = (s, 180 - s, 180 + s, -s); return solid(cut(rounded([(w, 0), (0, h), (-w, 0), (0, -h)], [.12, .10, .12, .10]), [(a, up, 0) for a in side] + [(0, up - 1, -.02), (180, up - 1, -.02), (90, up - 4, -.02), (270, up - 4, -.02)], [(a, down, 0) for a in side] + ring(4, down - 4, -.03), table), bevel=bevel)
def stone(k, power=1.22, edge=.22, side=1, back=None, bevel=.016, ob=None, **cfg):
    o = ob or shape(k, bevel, **cfg); deep, col, hot, tint = COLOR[min(k, 6)]; [o.data.materials.append(m) for m in (glass(tint, side=side), back or foil(deep, col, hot, power, side), glass(tint, edge=edge, side=side))]; o.modifiers['b'].material = 2; rn = random.Random(1); at_ = o.data.attributes.new('spark', 'FLOAT', 'FACE')
    for i, f in enumerate(sorted(o.data.polygons, key=lambda f: math.atan2(f.center.y, f.center.x))):
        slope = math.degrees(math.acos(max(-1, min(1, -f.normal.z))))
        if k == 3: at_.data[f.index].value = (.55 if slope > 51 else -.55 if slope > 33 else .20) + rn.uniform(-.12, .12)           # a step cut: light and dark frames inside each other
        else: at_.data[f.index].value = (.35 if i % 2 else -.35) * rn.uniform(.55, 1.2)
        if f.normal.z < -.05: f.material_index = 1
    return o

# ---------- the pieces ----------
def setting(k, r=.115):             # a golden tube around the outline of a stone
    o = shape(k, 0); bm = bmesh.new(); bm.from_mesh(o.data); bpy.data.objects.remove(o); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, -.05), plane_no=(0, 0, 1), clear_outer=True, clear_inner=True); near = {}
    for e in bm.edges: a, b = e.verts; near.setdefault(a, []).append(b); near.setdefault(b, []).append(a)
    first = cur = next(iter(near)); prev = None; pts = []
    while True:
        pts.append(cur.co.xy.copy()); prev, cur = cur, [v for v in near[cur] if v is not prev][0]
        if cur is first: break
    bm.free(); cu = bpy.data.curves.new('b', 'CURVE'); cu.dimensions = '3D'; sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (q.x, q.y, 0, 1)
    sp.use_cyclic_u = True; cu.bevel_depth = r; cu.bevel_resolution = 10; ob = bpy.data.objects.new('b', cu); sc.collection.objects.link(ob); cu.materials.append(gold()); return ob
def arrow(v):                       # a two-headed arrow, cut like a crystal
    L, H, t, s, h = .97, .47, .20, .36, .26; bm = bmesh.new(); V = lambda *p: bm.verts.new(p)
    for q in (-1, 1): T, A, B, C = V(q * L, 0, 0), V(q * s, H, 0), V(q * s, 0, h), V(q * s, -H, 0); [bm.faces.new(x) for x in ((T, A, B), (T, B, C), (A, C, B), (T, C, A))]
    a = [V(-s - .02, t, 0), V(s + .02, t, 0), V(s + .02, 0, h * .62), V(-s - .02, 0, h * .62), V(-s - .02, -t, 0), V(s + .02, -t, 0)]; [bm.faces.new([a[i] for i in x]) for x in ((0, 1, 2, 3), (3, 2, 5, 4), (0, 3, 4), (1, 5, 2), (0, 4, 5, 1))]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('a'); bm.to_mesh(me); bm.free(); o = mesh(me, .035, 4, 12); o.rotation_euler.z = math.pi / 2 if v else 0; o.data.materials.append(painted([(0, (.10, .12, .50)), (.55, (.24, .36, .95)), (.68, (.52, .68, 1)), (.80, (.93, .97, 1)), (1, (1, 1, 1))], (-.30, .74, .60))); return o
SHARDS = [[(-.55, -.80), (.70, -.30), (.05, .92)], [(-.30, -.92), (.48, -.35), (.34, .60), (-.42, .85)], [(-.22, -.98), (.30, -.62), (.16, .98), (-.26, .30)], [(-.72, -.38), (.10, -.82), (.78, -.12), (.30, .74), (-.52, .52)], [(-.62, -.55), (.66, -.62), (.42, .58), (-.30, .66)]]
def shard(n):
    p = SHARDS[n]; az = [math.degrees(math.atan2(-(p[(i + 1) % len(p)][0] - p[i][0]), p[(i + 1) % len(p)][1] - p[i][1])) for i in range(len(p))]; return stone(6, 1.15, .5, ob=solid(cut(rounded(p, .06), [(a, 40, 0) for a in az], [(a, 48, 0) for a in az], .22), bevel=.02))
def gold_star(): o = shape(2, .035, up=30, table=.6); o.data.materials.append(painted([(0, (.18, .022, 0)), (.33, (.50, .10, 0)), (.56, (.78, .19, .001)), (.75, (1, .40, .004)), (.88, (1, .62, .02)), (.955, (1, .82, .09)), (1, (1, .93, .30))], gloss=.12)); return o       # a warmer gold than the frames: it is shown large

def make(j):
    k = int(j[-1]) if j[-1].isdigit() else int(j[3]) if j[:3] == 'gem' else 0
    if j[:3] == 'gem': return [stone(k, side=-1 if j[-1] == 'b' else 1)]
    if j[:4] == 'boom': obs = [stone(k, 1.45), setting(k)]; obs[0].scale = (.86,) * 3; obs[1].scale = (.905,) * 3; return obs
    if j[:5] == 'arrow': return [arrow(j[-1] == 'v')]
    if j[:5] == 'shard': return [shard(k)]
    return [gold_star()]
show(JOBS, make, lambda j: -1 if j[-1] == 'b' else 1)
