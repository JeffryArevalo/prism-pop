"""Everything around the gems, in the same studio: the Prism Orb, rocks, chain, gloom, lantern, ice and the helpers.

    blender -b --factory-startup -P props.py -- OUT_DIR SIZE SAMPLES JOBS

Jobs: orb, geode1..3, chain, gloom, lantern, glass1, glass2, hammer, swap, and logo_orb (the orb for the logo, SIZE 760).
Afterwards stones_finish.py."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio import *
rn = random.Random(7)

def curve(pts, r, mat, closed=False, res=8, radii=None):            # a round tube along points
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, (p, q) in enumerate(zip(sp.points, pts)): p.co = (*q, 1); p.radius = radii[i] if radii else 1
    sp.use_cyclic_u = closed; cu.bevel_depth = r; cu.bevel_resolution = res; cu.use_fill_caps = True; ob = bpy.data.objects.new('t', cu); sc.collection.objects.link(ob); cu.materials.append(mat); return ob
def plate(outline, depth, bevel, mat, z=0, seg=5):                  # a flat shape with a soft edge
    cu = bpy.data.curves.new('p', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    for o in (outline if isinstance(outline[0], list) else [outline]):
        sp = cu.splines.new('POLY'); sp.points.add(len(o) - 1); sp.use_cyclic_u = True
        for p, q in zip(sp.points, o): p.co = (*q, 0, 1)
    cu.extrude = depth; cu.bevel_depth = bevel; cu.bevel_resolution = seg; cu.offset = -bevel; ob = bpy.data.objects.new('p', cu); ob.location.z = z; sc.collection.objects.link(ob); cu.materials.append(mat); return ob
def lathe(profile, mat, seg=96):                                    # profile: (radius, height), turned around the upright axis of the picture
    bm = bmesh.new(); rings = [[bm.verts.new((r * math.cos(2 * math.pi * k / seg), y, r * math.sin(2 * math.pi * k / seg))) for k in range(seg)] for r, y in profile]
    for a, b in zip(rings, rings[1:]):
        for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('l'); bm.to_mesh(me); bm.free(); o = mesh(me, .012, 3, 25); me.materials.append(mat); return o
def soft(points, n=8):                                              # a smooth line through points
    out = []; P = [points[0]] + points + [points[-1]]
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]): out += [tuple(.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3) for p, q, r, s in zip(a, b, c, d)) for t in [k / n for k in range(n)]]
    return out + [points[-1]]
def carve(ob, tool): m = ob.modifiers.new('x', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = tool; m.solver = 'EXACT'; m.material_mode = 'TRANSFER'; tool.hide_render = True; return tool
def glow(stops, axis='Z', a=0, b=1, power=1):                       # shines by itself; the color runs along one axis
    m, nt, o = material(); e = node(nt, 'ShaderNodeEmission'); g = node(nt, 'ShaderNodeNewGeometry'); s = node(nt, 'ShaderNodeSeparateXYZ'); cr = ramp(nt, stops); nt.links.new(g.outputs['Position'], s.inputs[0]); nt.links.new(remap(nt, s.outputs[axis], a, b), cr.inputs[0]); nt.links.new(cr.outputs[0], e.inputs[0]); e.inputs[1].default_value = power; nt.links.new(e.outputs[0], o.inputs[0]); return m
def halo(stops, center, r, power=1):                                # the same, spreading from a point
    m, nt, o = material(); e = node(nt, 'ShaderNodeEmission'); g = node(nt, 'ShaderNodeNewGeometry'); d = node(nt, 'ShaderNodeVectorMath', operation='DISTANCE'); d.inputs[1].default_value = center; nt.links.new(g.outputs['Position'], d.inputs[0]); cr = ramp(nt, stops); nt.links.new(remap(nt, d.outputs['Value'], 0, r), cr.inputs[0]); nt.links.new(cr.outputs[0], e.inputs[0]); e.inputs[1].default_value = power; nt.links.new(e.outputs[0], o.inputs[0]); return m
steel = lambda: painted([(0, (.010, .012, .06)), (.40, (.07, .09, .28)), (.62, (.24, .30, .62)), (.80, (.50, .58, .90)), (.92, (.90, .95, 1)), (1, (1, 1, 1))], (-.40, .66, .62), .35, .12)
wood = lambda: painted([(0, (.10, .018, .002)), (.5, (.34, .095, .012)), (.8, (.66, .25, .05)), (1, (1, .60, .22))], (-.5, .55, .66), .10, .25)
red = lambda: painted([(0, (.14, 0, .02)), (.42, (.50, .002, .04)), (.76, (.98, .012, .07)), (.93, (1, .11, .15)), (1, (1, .55, .50))], (-.42, .62, .66), .30, .06)

# ---------- the Prism Orb: a cut ball, every facet its own color ----------
def orb():
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.985); bm.transform(Matrix.Rotation(R(8), 4, 'Z') @ Matrix.Rotation(R(31.7), 4, 'X')); me = bpy.data.meshes.new('o'); bm.to_mesh(me); bm.free(); o = mesh(me, .011, 3, 5)
    m, nt, out = material(); e = node(nt, 'ShaderNodeEmission'); hue = node(nt, 'ShaderNodeAttribute', attribute_name='hue'); sp = node(nt, 'ShaderNodeAttribute', attribute_name='spark'); H = [(1, .02, .05), (1, .22, 0), (1, .66, 0), (.10, .80, .04), (0, .66, .72), (.01, .20, 1), (.34, .02, 1), (1, .02, .60), (1, .02, .05)]; cr = ramp(nt, [(i / 8, h) for i, h in enumerate(H)]); nt.links.new(hue.outputs['Fac'], cr.inputs[0])
    lite = node(nt, 'ShaderNodeMix', data_type='RGBA'); lite.inputs[7].default_value = (1, 1, 1, 1); nt.links.new(remap(nt, sp.outputs['Fac'], .60, 1.30, 0, .92), lite.inputs[0]); nt.links.new(cr.outputs[0], lite.inputs[6]); nt.links.new(lite.outputs[2], e.inputs[0]); nt.links.new(remap(nt, sp.outputs['Fac'], -.75, .45, .13, 1.10), e.inputs[1])
    gl = node(nt, 'ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .05; fr = node(nt, 'ShaderNodeFresnel'); mx = node(nt, 'ShaderNodeMixShader'); nt.links.new(madd(nt, fr.outputs[0], .9, 0), mx.inputs[0]); nt.links.new(e.outputs[0], mx.inputs[1]); nt.links.new(gl.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
    edge = painted([(0, (.10, .02, .30)), (.5, (.55, .50, .95)), (.75, (1, 1, 1)), (1, (1, 1, 1))], (-.42, .62, .66)); me.materials.append(m); me.materials.append(edge); o.modifiers['b'].material = 1
    a, h = me.attributes.new('spark', 'FLOAT', 'FACE'), me.attributes.new('hue', 'FLOAT', 'FACE'); L = Vector((-.42, .58, .70)).normalized()
    for f in me.polygons:
        n = f.normal; h.data[f.index].value = (math.atan2(f.center.y, f.center.x) / (2 * math.pi) + .30 * f.center.xy.length + rn.uniform(-.045, .045)) % 1; a.data[f.index].value = n.dot(L) + rn.choice((-.20, -.04, .10, .24))
    return [o]

# ---------- rocks ----------
ROCK = [(-.90, -.60), (-.62, -.93), (.05, -.96), (.66, -.90), (.95, -.55), (.92, .10), (.94, .62), (.60, .94), (-.02, .92), (-.64, .95), (-.95, .58), (-.92, -.02)]
def rock_paint(): return painted([(0, (.012, .008, .05)), (.36, (.050, .038, .14)), (.62, (.115, .095, .26)), (.83, (.215, .19, .42)), (.92, (.42, .39, .70)), (1, (.86, .84, 1))], (-.42, .62, .66), .08, .3)
def rock(seed, table=.42):
    q = random.Random(seed); top = [(az + q.uniform(-9, 9), q.uniform(48, 60), q.uniform(0, .05)) for az in range(0, 360, 30)] + [(az + q.uniform(-14, 14), q.uniform(24, 34), q.uniform(-.34, -.14)) for az in range(15, 375, 45)] + [(az, 9, q.uniform(-.75, -.45)) for az in (40, 170, 285)]
    bm = cut(rounded(ROCK, .10), top, [(az, 60, 0) for az in range(0, 360, 45)], table, .25); o = solid(bm, bevel=.045); o.modifiers['b'].segments = 4; o.data.materials.append(rock_paint()); return o
def prism_cutter(outline, z0, z1, mat, taper=1):                    # an upright block with the given outline; taper: size at the bottom
    if sum(outline[i - 1][0] * outline[i][1] - outline[i][0] * outline[i - 1][1] for i in range(len(outline))) < 0: outline = outline[::-1]
    bm = bmesh.new(); lo = [bm.verts.new((x * taper, y * taper, z0)) for x, y in outline]; hi = [bm.verts.new((x, y, z1)) for x, y in outline]; bm.faces.new(lo[::-1]); bm.faces.new(hi); n = len(lo)
    for i in range(n): bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('c', me); sc.collection.objects.link(o); me.materials.append(mat); return o
def crack(pts, w0, w1, mat, z0=-.1):
    n = len(pts); left, right = [], []
    for i, p in enumerate(pts):
        a, b = Vector(pts[max(0, i - 1)]), Vector(pts[min(n - 1, i + 1)]); d = (b - a).normalized(); w = (w0 + (w1 - w0) * i / (n - 1)) * (1 if i % 2 else .72); left.append((p[0] - d.y * w, p[1] + d.x * w)); right.append((p[0] + d.y * w, p[1] - d.x * w))
    return prism_cutter(left + right[::-1], z0, 2, mat)
def crystal(loc, tip, r, mat):                                      # six sides and a point
    d = Vector(tip) - Vector(loc); h = d.length; bm = bmesh.new(); a = [bm.verts.new((r * .82 * math.cos(R(60 * k)), r * .82 * math.sin(R(60 * k)), 0)) for k in range(6)]; b = [bm.verts.new((r * math.cos(R(60 * k)), r * math.sin(R(60 * k)), h - r * 1.15)) for k in range(6)]; t = bm.verts.new((r * .1, -r * .1, h)); bm.faces.new(a[::-1])
    for k in range(6): bm.faces.new((a[k], a[(k + 1) % 6], b[(k + 1) % 6], b[k])); bm.faces.new((b[k], b[(k + 1) % 6], t))
    me = bpy.data.meshes.new('q'); bm.to_mesh(me); bm.free(); o = mesh(me, r * .07, 2, 15); o.location = loc; o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); me.materials.append(mat); return o
def geode(k):
    if k == 3: return [rock(5)]
    if k == 2:
        o = rock(5); hot = glow([(0, (1, .30, 1)), (.4, (.52, .03, .95)), (1, (.10, 0, .30))], 'Z', -.10, .50, 1.25); rays = [[(.03, .02), (.20, .16), (.27, .36), (.46, .50), (.52, .74), (.70, 1.1)], [(-.02, .03), (-.18, .22), (-.30, .26), (-.42, .52), (-.40, .72), (-.56, 1.1)], [(-.03, -.02), (-.24, -.08), (-.40, -.22), (-.64, -.20), (-1.1, -.34)], [(0, -.04), (.02, -.28), (-.10, -.46), (.02, -.66), (-.06, -1.1)], [(.04, 0), (.30, -.10), (.44, -.04), (.66, -.22), (1.1, -.22)]]
        return [o] + [carve(o, crack(p, .080, .034, hot)) for p in rays] + [carve(o, prism_cutter(rounded([at(.17 * (1 if i % 2 else .72), 40 * i) for i in range(9)], .01, 2), -.1, 2, hot))]
    o = rock(5); lining = halo([(0, (1, .50, 1)), (.30, (.70, .09, .98)), (.62, (.25, .012, .60)), (1, (.10, .004, .30))], (0, -.02, -.3), 1.12, 1.0)
    rim = [at(q, a) for q, a in zip((.74, .82, .71, .83, .74, .81, .70, .84, .75, .80), range(8, 368, 36))]; obs = [o, carve(o, prism_cutter(rounded(rim, .04, 3), -.30, .46, lining, .50))]
    gem = painted([(0, (.07, .001, .28)), (.36, (.24, .006, .70)), (.60, (.56, .045, .98)), (.78, (.88, .20, 1)), (.92, (1, .62, 1)), (1, (1, 1, 1))], (-.42, .60, .68), .40, .05)
    for a, l, r, z in ((90, .52, .185, .56), (32, .50, .16, .48), (148, .50, .16, .48), (-18, .52, .15, .42), (198, .52, .15, .42), (-58, .50, .155, .40), (238, .50, .155, .40), (270, .10, .22, .92)): u = at(1, a); obs.append(crystal((u[0] * .10, u[1] * .10 - .03, -.25), (u[0] * l, u[1] * l - .03, z), r, gem))
    return obs

# ---------- chain, gloom, lantern ----------
def link(c, ang, edge, mat, L=.265, W=.165, r=.066):
    pts = []; H = L - W
    for k in range(40): a = 2 * math.pi * k / 40; x = W * math.cos(a) + (H if math.cos(a) > 0 else -H); y = W * math.sin(a); pts.append((x, 0, y) if edge else (x, y, 0))
    o = curve(pts, r, mat, True, 6); o.location = (*c, .02); o.rotation_euler.z = R(ang); return o
def chain():
    s = steel(); obs = []
    for q, a in ((1, 45), (-1, -45)):
        u = Vector(at(1, a))
        for k in range(-3, 4):
            if abs(k) > 0: p = u * (k * .345); o = link(p, a, k % 2 != 0, s); o.location.z += .12 * (q > 0); obs.append(o)
    g = gold(); body = plate(rounded([(.33, -.36), (.33, .16), (-.33, .16), (-.33, -.36)], .10, 8), .10, .075, g, .42, 6); arc = [(.19 * math.cos(R(a)), .15 + .21 * math.sin(R(a)), .40) for a in range(0, 181, 9)]; bow = curve([(.19, 0, .40)] + arc + [(-.19, 0, .40)], .062, s); dark = glow([(0, (.03, .006, .02)), (1, (.03, .006, .02))]); hole = plate([(.075 * math.cos(R(a)), -.055 + .075 * math.sin(R(a))) for a in range(0, 360, 12)], .01, .002, dark, .60); slot = plate([(-.034, -.07), (.034, -.07), (.055, -.23), (-.055, -.23)], .01, .002, dark, .60)
    return obs + [bow, body, hole, slot]
def gloom():
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=160, v_segments=80, radius=1)
    for v in bm.verts:
        p = v.co.copy(); a = math.atan2(p.y, p.x); w = p.xy.length; lump = .085 * math.sin(a * 6 + .7) + .045 * math.sin(a * 4 - 1.1) + .03 * math.sin(a * 9 + 2); k = 1 + lump * w ** 3; v.co = (p.x * k * .84, p.y * k * .82 - .01 + (.05 * w ** 4 if p.y > 0 else 0), p.z * .62)
    me = bpy.data.meshes.new('g'); bm.to_mesh(me); bm.free(); o = mesh(me, 0, 0, 0); goo = painted([(0, (.30, .05, .95)), (.16, (.10, .010, .40)), (.34, (.022, .001, .085)), (.62, (.036, .003, .15)), (.82, (.085, .010, .34)), (.94, (.27, .06, .80)), (1, (.62, .32, 1))], (-.40, .62, .67), .85, .16); me.materials.append(goo); obs = [o]
    for x, y, r in ((.62, .60, .15), (.80, .42, .085), (-.70, -.58, .13), (-.52, .72, .09)): bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=(x, y, .1)); b = bpy.context.object; [setattr(f, 'use_smooth', True) for f in b.data.polygons]; b.data.materials.append(goo); obs.append(b)
    return obs
def lantern():
    g = gold(); r = red(); obs = [lathe([(.30, -.93), (.40, -.90), (.40, -.83), (.50, -.78), (.55, -.70), (.55, -.62), (.48, -.58)], g), lathe([(.52, .42), (.60, .45), (.60, .53), (.53, .57)], g), lathe([(.585, .54), (.54, .60), (.40, .71), (.24, .80), (.12, .83)], r), lathe([(.13, .81), (.15, .85), (.09, .90)], g)]
    fire = halo([(0, (1, 1, .86)), (.18, (1, .88, .30)), (.46, (1, .46, .03)), (.78, (.92, .17, .006)), (1, (.52, .06, .004))], (0, -.16, .50), .72, 1.12); body = lathe([(.46, -.62), (.52, -.40), (.545, -.08), (.53, .22), (.48, .46)], fire); obs.append(body)
    flame = plate([(x, y) for x, y in soft([(0, .17), (.085, .0), (.125, -.17), (.075, -.33), (0, -.375), (-.075, -.33), (-.125, -.17), (-.085, 0), (0, .17)], 8)][:-1], .01, .008, glow([(0, (1, .80, .22)), (.5, (1, .97, .70)), (1, (1, 1, 1))], 'Y', -.40, .10, 1.3), .62); obs.append(flame)
    for a in (-72, -36, 0, 36, 72): obs.append(curve([((q + .012) * math.sin(R(a)), y, (q + .012) * math.cos(R(a))) for q, y in soft([(.47, -.62), (.53, -.40), (.555, -.08), (.54, .22), (.49, .46)], 6)], .036, g))
    obs.append(curve([(.125 * math.cos(R(a)), 1.0 - .06 + .125 * math.sin(R(a)) * .9, 0) for a in range(0, 360, 10)], .040, g, True)); [setattr(o, 'location', o.location + Vector((0, -.045, 0))) for o in obs]; return obs

# ---------- ice under a gem ----------
def ice(k):
    paint = painted([(0, (.01, .08, .36)), (.40, (.03, .22, .70)), (.64, (.08, .38, .92)), (.83, (.20, .56, 1) if k == 1 else (.42, .76, 1)), (.92, (.86, .98, 1)), (1, (1, 1, 1))], (-.42, .62, .66), .55, .05); o = plate(rounded([(.96, -.96), (.96, .96), (-.96, .96), (-.96, -.96)], .32, 26), .05, .15, paint, 0, 16); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); o = mesh(me, 0, 0, 0); [setattr(f, 'use_smooth', False) for f in me.polygons]          # flat faces: carving would bend the light otherwise
    white = glow([(0, (.86, .97, 1)), (1, (.86, .97, 1))]); lines = [[(-.50, 1.1), (-.34, .52), (-.44, .20), (-.12, -.16), (-.20, -.52), (-.02, -1.1)], [(-.12, -.16), (.30, .04), (.52, -.12), (1.1, .06)], [(.30, .04), (.42, .48), (.32, .74), (.46, 1.1)], [(-.44, .20), (-.80, .10), (-1.1, .22)], [(-.20, -.52), (-.58, -.62), (-.72, -.86), (-1.1, -.98)], [(.52, -.12), (.58, -.54), (.80, -.70), (.78, -1.1)]] if k == 2 else [[(-1.1, .42), (-.70, .52), (-.46, 1.1)], [(1.1, -.44), (.68, -.56), (.50, -1.1)]]
    return [o] + [carve(o, crack(p, .030 if k == 2 else .020, .024 if k == 2 else .016, white, .10)) for p in lines]

# ---------- helpers ----------
def hammer():
    g, w, r = gold(), wood(), red(); obs = []
    def turned(prof, mat, frame): o = lathe(prof, mat); o.matrix_world = frame; return o
    F = Matrix.Translation((.06, -.06, 0)) @ Matrix.Rotation(R(33), 4, 'Z'); obs.append(turned([(.075, -1.0), (.085, -.96), (.072, -.55), (.078, .30)], w, F)); obs.append(turned([(.02, -1.16), (.10, -1.13), (.135, -1.05), (.11, -.97), (.075, -.94)], g, F))
    H = F @ Matrix.Translation((0, .52, 0)) @ Matrix.Rotation(R(-90), 4, 'Z'); obs += [turned([(.28, -.36), (.325, -.20), (.335, 0), (.325, .20), (.28, .36)], r, H)] + [turned([(.30 * 1.02, s * .30), (.375, s * .33), (.395, s * .40), (.395, s * .47), (.365, s * .53), (.30, s * .55)], g, H) for s in (-1, 1)] + [turned([(.345, -.045), (.36, -.03), (.36, .03), (.345, .045)], g, H)]
    for o in obs: o.scale = (.93,) * 3
    return obs
def swap():
    obs = []; blue = painted([(0, (0, .02, .26)), (.42, (.002, .10, .66)), (.70, (.004, .24, .95)), (.84, (.010, .40, 1)), (.94, (.16, .72, 1)), (1, (.80, .98, 1))], (-.42, .62, .66), .45, .06); orange = painted([(0, (.26, .012, 0)), (.42, (.66, .06, .002)), (.70, (.98, .17, .004)), (.84, (1, .28, .010)), (.94, (1, .60, .12)), (1, (1, .95, .70))], (-.42, .62, .66), .45, .06)
    for k, mat in enumerate((blue, orange)):
        o = [at(.86, a) for a in range(168, 41, -7)] + [at(1.07, 38), at(.655, 3), at(.31, 38), at(.50, 41)] + [at(.50, a) for a in range(48, 169, 8)]
        a = plate(o, .06, .085, mat, 0, 6); a.rotation_euler.z = math.pi * k; a.scale = (.98,) * 3; a.location = (0, .035 if k == 0 else -.035, 0); obs.append(a)
    return obs

show(JOBS, lambda j: {'geode': geode, 'glass': ice}[j[:5]](int(j[-1])) if j[-1].isdigit() else {'orb': orb, 'logo_orb': orb, 'chain': chain, 'gloom': gloom, 'lantern': lantern, 'hammer': hammer, 'swap': swap}[j]())
