"""The studio shared by stones.py and props.py: light, camera, a saw that cuts stones with planes, and the materials.
Both scripts take the same arguments: OUT_DIR SIZE SAMPLES JOBS."""
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector
R = math.radians; I = Matrix.Identity(4)
OUT, SIZE, SPP, JOBS = (lambda a: (os.path.abspath(a[0]), int(a[1]), int(a[2]), a[3].split(',')))(sys.argv[sys.argv.index('--') + 1:])

# ---------- the studio ----------
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .015
cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 16; cy.transmission_bounces = 14; cy.glossy_bounces = 6; cy.sample_clamp_indirect = 8; cy.blur_glossy = .3
sc.render.film_transparent = True; cy.film_transparent_glass = False; sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.use_persistent_data = True
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.16; co = bpy.data.objects.new('c', cam); co.location = (0, 0, 6); sc.collection.objects.link(co); sc.camera = co
def node(nt, t, **k):
    n = nt.nodes.new(t)
    for a, v in k.items(): setattr(n, a, v)
    return n
def material(): m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); return m, nt, node(nt, 'ShaderNodeOutputMaterial')
def ramp(nt, stops):
    cr = node(nt, 'ShaderNodeValToRGB'); el = cr.color_ramp.elements; el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1); el[1].position, el[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, c in stops[1:-1]: el.new(p).color = (*c, 1)
    return cr
def dot(nt, out, v): d = node(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); d.inputs[1].default_value = v; nt.links.new(out, d.inputs[0]); return d.outputs['Value']
def remap(nt, val, a, b, c=0, d=1): m = node(nt, 'ShaderNodeMapRange'); [setattr(m.inputs[k], 'default_value', v) for k, v in zip(('From Min', 'From Max', 'To Min', 'To Max'), (a, b, c, d))]; nt.links.new(val, m.inputs['Value']); return m.outputs[0]
def madd(nt, val, k, add): m = node(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD'); m.inputs[1].default_value = k; nt.links.new(val, m.inputs[0]); (setattr(m.inputs[2], 'default_value', add) if isinstance(add, (int, float)) else nt.links.new(add, m.inputs[2])); return m.outputs[0]

def sky(low, high, k):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear(); o = node(nt, 'ShaderNodeOutputWorld'); bg = node(nt, 'ShaderNodeBackground'); tc = node(nt, 'ShaderNodeTexCoord'); s = node(nt, 'ShaderNodeSeparateXYZ'); cr = ramp(nt, [(0, low), (1, high)]); nt.links.new(tc.outputs['Generated'], s.inputs[0]); nt.links.new(remap(nt, s.outputs['Y'], -1, 1), cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], o.inputs[0]); bg.inputs[1].default_value = k
def softbox(loc, w, h, power, color=(1, 1, 1), edge=.2):             # fades towards its edges, so every reflection gets a gradient
    bpy.ops.mesh.primitive_plane_add(size=2, location=loc); ob = bpy.context.object; ob.scale = (w / 2, h / 2, 1); ob.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); m, nt, o = material(); e = node(nt, 'ShaderNodeEmission'); tc = node(nt, 'ShaderNodeTexCoord'); l = node(nt, 'ShaderNodeVectorMath', operation='LENGTH'); nt.links.new(tc.outputs['Object'], l.inputs[0]); mr = node(nt, 'ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); mr.inputs['From Min'].default_value = 1; mr.inputs['From Max'].default_value = edge; mr.inputs['To Max'].default_value = power; nt.links.new(l.outputs['Value'], mr.inputs['Value']); e.inputs[0].default_value = (*color, 1); nt.links.new(mr.outputs[0], e.inputs[1]); nt.links.new(e.outputs[0], o.inputs[0]); ob.data.materials.append(m); ob.visible_camera = False; ob.visible_shadow = False; return ob
sky((.14, .10, .34), (1, 1, 1), .42)
RIG = {s: [softbox((-2.6 * s, 3.4, 1.55), 3.2, 2.0, 10), softbox((3.6 * s, .5, 1.1), 1.3, 2.8, 4.5), softbox((-.55 * s, .75, 4.6), .55, .35, 9, edge=.1)] for s in (1, -1)}
softbox((.2, -4, 1.0), 4.0, 1.0, 1.2, (.85, .8, 1))
def light_from(side):
    for s in RIG:
        for ob in RIG[s]: ob.hide_render = s != side

# ---------- outlines ----------
def rounded(p, r, seg=7):          # rounds the corners; r is one number or one per corner
    out = []; n = len(p)
    for i in range(n):
        q = r[i] if isinstance(r, (list, tuple)) else r; a, b, c = Vector(p[i - 1]), Vector(p[i]), Vector(p[(i + 1) % n]); u = (a - b).normalized(); v = (c - b).normalized(); ang = u.angle(v); t = min(q / math.tan(ang / 2), (a - b).length * .49, (c - b).length * .49); q = t * math.tan(ang / 2); s = b + u * t; e = b + v * t; m = b + (u + v).normalized() * (q / math.sin(ang / 2)); a0 = math.atan2(*(s - m).yx); d = (math.atan2(*(e - m).yx) - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [tuple(m + Vector((math.cos(a0 + d * k / seg), math.sin(a0 + d * k / seg))) * q) for k in range(seg + 1)]
    return out
def at(rad, deg): return (rad * math.cos(R(deg)), rad * math.sin(R(deg)))
def poly(n, rad, off=90): return [at(rad, off + 360 * i / n) for i in range(n)]
def heart_half():
    r, cx, cy = .50, .465, .36; tip = Vector((0, -.93)); d = tip - Vector((cx, cy)); a0 = math.degrees(math.acos(-cx / r)); a1 = math.degrees(math.atan2(d.y, d.x) + math.acos(r / d.length)); lobe = [(cx + at(r, a)[0], cy + at(r, a)[1]) for a in [a1 + (a0 - a1) * i / 26 for i in range(27)]]; lobe[-1] = (0, lobe[-1][1])
    t = Vector(lobe[0]); u = (t - tip).normalized(); q = .10; ph = math.atan2(u.x, u.y); m = Vector((0, tip.y + q / math.sin(ph))); arc = [(m.x + q * math.cos(b), m.y + q * math.sin(b)) for b in [-math.pi / 2 + (math.pi / 2 - ph) * i / 5 for i in range(6)]]; arc[0] = (0, arc[0][1])
    return arc + [tuple(Vector(arc[-1]).lerp(t, k / 4) + Vector((u.y, -u.x)) * .022 * math.sin(math.pi * k / 4)) for k in range(1, 4)] + lobe

# ---------- cutting ----------
def cut(outline, top, bottom, table, girdle=.10, mirrors=()):        # top, bottom: (direction, slope, shift inwards) of every facet
    if sum(outline[i - 1][0] * outline[i][1] - outline[i][0] * outline[i - 1][1] for i in range(len(outline))) < 0: outline = outline[::-1]
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, -3)) for x, y in outline]); ex = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, 6), verts=[v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    def saw(co, no):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no, clear_outer=True); e = [e for e in bm.edges if e.is_boundary]
        if e: bmesh.ops.edgeloop_fill(bm, edges=e)
    def facet(az, slope, shift, z, up): u = Vector(at(1, az)); h = max(Vector(p).dot(u) for p in outline) - shift; s, c = math.sin(R(slope)), math.cos(R(slope)); saw((u.x * h, u.y * h, z), (u.x * s, u.y * s, up * c))
    for t in top: facet(*t, 0, 1)
    saw((0, 0, table), (0, 0, 1))
    for t in bottom: facet(*t, -girdle, -1)
    for no in mirrors: bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(abs(v.co.dot(Vector(no))) < 1e-4 for v in f.verts)], context='FACES')      # open on the mirror, so that the parts join
    return bm
def solid(bm, places=(I,), bevel=.016):
    big = bmesh.new()
    for m in places: me = bpy.data.meshes.new('t'); c = bm.copy(); c.transform(m); (m.determinant() < 0) and bmesh.ops.reverse_faces(c, faces=c.faces); c.to_mesh(me); c.free(); big.from_mesh(me); bpy.data.meshes.remove(me)
    bm.free(); bmesh.ops.remove_doubles(big, verts=big.verts, dist=2e-4); bmesh.ops.dissolve_limit(big, angle_limit=R(.8), verts=big.verts, edges=big.edges); bmesh.ops.recalc_face_normals(big, faces=big.faces); me = bpy.data.meshes.new('g'); big.to_mesh(me); big.free(); return mesh(me, bevel, 3, 9)
def mesh(me, bevel, seg, ang):
    ob = bpy.data.objects.new('g', me); sc.collection.objects.link(ob)
    if bevel: b = ob.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = R(ang); b.harden_normals = True
    for f in me.polygons: f.use_smooth = True
    return ob
ROUND = 6
# ---------- materials ----------
#          deep              middle             hot              tint of the glass
COLOR = [((.20, 0, .022), (.80, .002, .025), (1, .13, .07), (1, .42, .42)), ((.42, .035, 0), (.98, .155, 0), (1, .50, .03), (1, .68, .40)), ((.62, .17, 0), (1, .50, 0), (1, .92, .16), (1, .88, .45)),
         ((0, .10, .04), (.005, .42, .045), (.16, .95, .10), (.45, 1, .5)), ((0, .015, .26), (.002, .12, .92), (.03, .62, 1), (.5, .75, 1)), ((.075, 0, .24), (.36, .008, .86), (.86, .20, 1), (.78, .5, 1)), ((.16, .16, .16), (.55, .55, .55), (1, 1, 1), (1, 1, 1))]
def glass(tint, dens=.35, edge=0, side=1):
    m, nt, o = material(); p = node(nt, 'ShaderNodeBsdfPrincipled'); p.inputs['Transmission Weight'].default_value = 1; p.inputs['Roughness'].default_value = .012; p.inputs['IOR'].default_value = 1.5; v = node(nt, 'ShaderNodeVolumeAbsorption'); v.inputs['Color'].default_value = (*tint, 1); v.inputs['Density'].default_value = dens; nt.links.new(p.outputs[0], o.inputs['Surface']); nt.links.new(v.outputs[0], o.inputs['Volume'])
    if edge: g = node(nt, 'ShaderNodeNewGeometry'); p.inputs['Emission Color'].default_value = (*[.45 + .55 * t for t in tint], 1); nt.links.new(remap(nt, dot(nt, g.outputs['Normal'], (-.45 * side, .62, .35)), -.15, .85, 0, .85 * edge), p.inputs['Emission Strength'])         # polished edges catch the light
    return m
def foil(deep, col, hot, power, side=1, flat=.62):
    m, nt, o = material(); e = node(nt, 'ShaderNodeEmission'); g = node(nt, 'ShaderNodeNewGeometry'); sp = node(nt, 'ShaderNodeAttribute', attribute_name='spark'); L = (.55 * side, -.83, 0); face = dot(nt, g.outputs['True Normal'], tuple(1.5 * c for c in L)); s = node(nt, 'ShaderNodeMath', operation='ADD'); nt.links.new(face, s.inputs[0]); nt.links.new(sp.outputs['Fac'], s.inputs[1]); cr = ramp(nt, [(0, deep), (.52, col), (1, hot)]); nt.links.new(remap(nt, madd(nt, dot(nt, g.outputs['Position'], L), flat, s.outputs[0]), -1.15, 1.15), cr.inputs[0]); nt.links.new(cr.outputs[0], e.inputs[0]); e.inputs[1].default_value = power; nt.links.new(e.outputs[0], o.inputs[0]); return m
def painted(stops, light=(-.42, .62, .66), gloss=0, rough=.1):       # metal and enamel: the color follows the angle to the light
    m, nt, o = material(); e = node(nt, 'ShaderNodeEmission'); g = node(nt, 'ShaderNodeNewGeometry'); cr = ramp(nt, stops); nt.links.new(remap(nt, dot(nt, g.outputs['Normal'], Vector(light).normalized()), -1, 1), cr.inputs[0]); nt.links.new(cr.outputs[0], e.inputs[0]); gl = node(nt, 'ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = rough; mx = node(nt, 'ShaderNodeMixShader'); fr = node(nt, 'ShaderNodeFresnel'); nt.links.new(madd(nt, fr.outputs[0], gloss, 0), mx.inputs[0]); nt.links.new(e.outputs[0], mx.inputs[1]); nt.links.new(gl.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs[0]); return m
def gold(): return painted([(0, (.15, .018, 0)), (.33, (.40, .085, 0)), (.56, (.78, .24, .004)), (.75, (1, .47, .016)), (.86, (1, .70, .08)), (.945, (1, .91, .40)), (1, (1, 1, .88))], gloss=.22)
def show(jobs, make, side=lambda j: 1):       # renders every job; make(name) returns the objects in the picture
    for j in jobs:
        light_from(side(j)); obs = make(j); sc.render.filepath = f'{OUT}/{j}.png'; bpy.ops.render.render(write_still=True); [bpy.data.objects.remove(o) for o in obs]; print('DONE', j, flush=True)
