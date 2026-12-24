/* ============================================================
   THE BOARD
   Lays out the playfield, plays back the steps the rules engine
   returns, and turns touches into moves. Positions are in cells
   (x = column, y = row); drawing goes through the tile list L.
   ============================================================ */
const GEM = 1.05;                      // gem picture size relative to a cell
const PULL = 36, TOPSPEED = 19;        // falling: PULL x seconds squared, up to a speed the eye can follow
const T1 = TOPSPEED / 2 / PULL, D1 = PULL * T1 * T1, fallAt = d => (d <= D1 ? Math.sqrt(d / PULL) : T1 + (d - D1) / TOPSPEED) * 1000;
const fallen = ms => { const s = ms / 1000; return s <= T1 ? PULL * s * s : D1 + (s - T1) * TOPSPEED; };

const SHADE = [0, 1, 2, 3, 4, 5].map(c => 'shadegem' + c);

const Board = {
  cv: null, game: null, busy: false, locked: true, u: 60, cell: 40, dpr: 2, ox: 0, oy: 0, left: 0, topY: 0, head: new Float32Array(TILE), sheet: '',
  actors: new Map(), glass: [], chain: [], block: [], glow: [], lit: [], fx: new Fx(), top: new Fx(), texts: [],
  shake: 0, dim: 0, dimTo: 0, sel: -1, cursor: -1, tool: null, hint: null, allow: null, spot: null, queued: null, look: { x: 0, y: 0 }, glint: 0,

  /* ---------- setting up ---------- */
  init() { this.cv = $('#touch'); Stage.init(); this.bindInput(); },
  load(game) {
    this.game = game; this.actors.clear(); this.fx.clear(); this.top.clear(); this.texts.length = 0;
    this.sel = this.cursor = -1; this.tool = null; this.hint = null; this.allow = null; this.spot = null; this.queued = null; this.shake = 0; this.dim = this.dimTo = 0; this.busy = false;
    this.sync(); this.layout();
  },
  sync() {                              // picture := rules (also repairs any mismatch after a turn)
    const g = this.game, keep = new Map(); let fixed = 0;
    for (const i of g.T.live) {
      const m = g.gem[i]; if (!m) continue;
      let a = this.actors.get(m.id); const x = g.col(i), y = g.row(i);
      if (!a) { a = this.make(m, x, y); fixed++; }
      else if (Math.abs(a.x - x) + Math.abs(a.y - y) > .01 || a.sp !== m.sp || a.color !== m.color) { fixed++; }
      a.x = x; a.y = y; a.color = m.color; a.sp = m.sp; a.primed = 0; a.dx = a.dy = 0; a.v = 0; keep.set(m.id, a);
    }
    this.actors = keep; this.glass = [...g.glass]; this.chain = [...g.chain]; this.block = [...g.block]; this.glow = new Array(g.T.N).fill(0);
    return fixed;
  },
  make(m, x, y) { return { id: m.id, color: m.color, sp: m.sp, x, y, dx: 0, dy: 0, ox: 0, oy: 0, vx: 0, vy: 0, q: 0, vq: 0, s: 1, r: 0, a: 1, f: 0, z: 0, up: 0, lift: 0, hint: 0, v: 0, seed: rnd(9) }; },
  actorAt(i) { const m = this.game.gem[i]; return m && this.actors.get(m.id); },

  /* ---------- size and frame ---------- */
  layout() {
    if (!this.game) return;
    const box = $('#boardBox').getBoundingClientRect(), app = $('#app').getBoundingClientRect(), hud = $('#hud').getBoundingClientRect(), { R, C } = this.game.T, real = window.devicePixelRatio || 1; if (box.width < 40) return;
    // One picture dot for every screen dot (iPhones have three per point): cells and positions are whole dots, or everything turns soft.
    const dpr = this.dpr = Math.min(real, box.width > 700 ? 2 : 3) * Stage.q, u = this.u = Math.floor(Math.min((box.width - 14) / (C + .22), (box.height - 10) / (R + .22), 92) * dpr), cell = this.cell = u / dpr, snap = (v, o) => Math.round((v + o) * real) / real - o;
    const left = this.left = snap(box.left - app.left + (box.width - C * cell) / 2, app.left), top = this.topY = snap(box.top - app.top + (box.height - R * cell) / 2, app.top), far = 1.5 * u;
    // The canvas also reaches over the goals, because things fly there: dots from the corner of the board to each edge.
    const edge = (room, need) => Math.ceil(Math.min(room * dpr, Math.max(far, need * dpr))), ox = this.ox = edge(left, left - hud.left + app.left + 12), oy = this.oy = edge(top, top - hud.top + app.top + 12), w = ox + C * u + edge(app.width - left - C * cell, hud.right - app.left - left - C * cell + 12), h = oy + R * u + edge(app.height - top - R * cell, 0);
    Object.assign(this.cv.style, { left: left - cell / 2 + 'px', top: top - cell / 2 + 'px', width: (C + 1) * cell + 'px', height: (R + 1) * cell + 'px' });
    const extra = [], T = this.game, has = k => T.goal(k) || T[k]?.some?.(Boolean); if (has('glass')) extra.push('glass1', 'glass2'); if (T.block.some(b => b && b !== GLOOM) || has('geode')) extra.push('geode1', 'geode2', 'geode3'); if (T.block.includes(GLOOM) || has('gloom')) extra.push('gloom'); if (has('chain')) extra.push('chain'); if (T.goal('lantern')) extra.push('lantern'); if (Flow.toolsOn()) extra.push('hammer');
    const key = [u, extra, Stage.mode].join(), sheet = key === this.sheet ? null : Sheet.build(u, extra, Math.min(4096, Stage.painter.max)); this.sheet = key;
    const pad = this.pad = Math.round(u * .75), rim = Math.round(u * .2), clip = document.createElement('canvas'), cg = clip.getContext('2d'); clip.width = Math.ceil((C * u + 2 * rim) / 2); clip.height = Math.ceil((R * u + 2 * rim) / 2); const path = this.outline(.055, .26); cg.scale(.5, .5); cg.translate(rim, rim); cg.fill(path);
    this.head.set([w, h, ox - rim, oy - rim, clip.width * 2, clip.height * 2, Sheet.step, rim]); this.W = C * u + 2 * pad; this.H = R * u + 2 * pad;
    Stage.setup([w, h], [sheet, [this.drawFrame()], [clip]], [left - ox / dpr, top - oy / dpr, w / dpr, h / dpr], path); this.draw(0);
  },
  at(x, y) { return [(x - this.left) / this.cell, (y - this.topY) / this.cell]; },          // points on the page -> cells

  outline(off, rad) {                   // rounded contour around all cells of the level
    const { R, C, hole } = this.game.T, u = this.u, inn = (r, c) => r >= 0 && c >= 0 && r < R && c < C && !hole[r * C + c], next = new Map(), path = new Path2D();
    const add = (a, b, c, d) => { const k = a + ',' + b; if (!next.has(k)) next.set(k, []); next.get(k).push([c, d]); };
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (inn(r, c)) {
      if (!inn(r - 1, c)) add(c, r, c + 1, r); if (!inn(r, c + 1)) add(c + 1, r, c + 1, r + 1); if (!inn(r + 1, c)) add(c + 1, r + 1, c, r + 1); if (!inn(r, c - 1)) add(c, r + 1, c, r);
    }
    while (next.size) {
      const k0 = next.keys().next().value; let [x, y] = k0.split(',').map(Number), px = 0, py = 0; const pts = [], sx = x, sy = y;
      do {
        const k = x + ',' + y, list = next.get(k); let n = 0;
        if (list.length > 1) n = list.findIndex(([a, b]) => (px * (b - y) - py * (a - x)) > 0); if (n < 0) n = 0;    // corners that only touch stay separate
        const [a, b] = list.splice(n, 1)[0]; if (!list.length) next.delete(k);
        pts.push([x, y]); px = a - x; py = b - y; x = a; y = b;
      } while (x !== sx || y !== sy);
      const P = pts.filter((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]); });
      const Q = P.map((p, i) => {
        const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], d1 = [Math.sign(p[0] - a[0]), Math.sign(p[1] - a[1])], d2 = [Math.sign(b[0] - p[0]), Math.sign(b[1] - p[1])];
        return { x: (p[0] + off * (d1[1] + d2[1])) * u, y: (p[1] - off * (d1[0] + d2[0])) * u, r: (d1[0] * d2[1] - d1[1] * d2[0] > 0 ? rad + off : Math.max(.04, rad - off)) * u };
      });
      const L = Q.length, m = i => [(Q[i % L].x + Q[(i + 1) % L].x) / 2, (Q[i % L].y + Q[(i + 1) % L].y) / 2];
      path.moveTo(...m(L - 1)); for (let i = 0; i < L; i++) { const e = m(i); path.arcTo(Q[i].x, Q[i].y, e[0], e[1], Q[i].r); path.lineTo(...e); } path.closePath();
    }
    return path;
  },
  drawFrame() {
    const c = document.createElement('canvas'), { u } = this, { R, C, live, exit } = this.game.T; c.width = this.W; c.height = this.H;
    const g = c.getContext('2d'); g.translate(this.pad, this.pad); const lin = (y0, y1, ...s) => { const k = g.createLinearGradient(0, y0, 0, y1); s.forEach((v, i) => k.addColorStop(i / (s.length - 1), v)); return k; }, H = R * u;
    const rim = this.outline(.19, .28), body = this.outline(.165, .28), line = this.outline(.095, .26), floor = this.outline(.055, .26), shift = (p, d, fill) => { g.save(); g.clip(p); g.translate(0, d); g.fillStyle = fill; g.fill(p); g.restore(); };
    g.save(); g.shadowColor = 'rgba(14,2,52,.62)'; g.shadowBlur = u * .5; g.shadowOffsetY = u * .15; g.fillStyle = '#2c1579'; g.fill(rim); g.restore();
    g.fillStyle = '#3a1c9c'; g.fill(rim); shift(rim, -u * .035, lin(-u * .2, H, '#ffffff', '#d8caff', '#a98cf6'));             // a thick rounded rim: light above, shade below
    g.save(); g.clip(body); g.translate(0, u * .025); g.fillStyle = lin(-u * .2, H + u * .2, '#c9b6ff', '#9b7cf4', '#7a55e2'); g.fill(body); g.restore();
    g.fillStyle = '#2a1183'; g.fill(line); shift(line, -u * .02, '#4a28b8'); g.fillStyle = lin(0, H, '#2a1766', '#1d0f50', '#150a3f'); g.fill(floor);
    const tiles = [0, 1].map(k => {                                    // a sunken seat for every gem
      const t = document.createElement('canvas'); t.width = t.height = u; const q = t.getContext('2d'), p = Math.max(1, Math.round(u * .028)), s = u - 2 * p, r = u * .2, box = d => { q.beginPath(); q.roundRect(p, p + d, s, s, r); };
      const w = q.createLinearGradient(0, 0, 0, u); w.addColorStop(0, k ? 'rgba(96,72,190,.42)' : 'rgba(118,92,214,.46)'); w.addColorStop(1, k ? 'rgba(130,104,226,.50)' : 'rgba(152,126,240,.56)');
      box(0); q.fillStyle = 'rgba(176,156,255,.50)'; q.fill(); q.save(); box(0); q.clip(); q.globalCompositeOperation = 'destination-out'; box(-u * .02); q.fill(); q.restore(); q.save(); box(-u * .02); q.clip(); box(0); q.fillStyle = w; q.fill();
      const d = q.createLinearGradient(0, p, 0, p + u * .17); d.addColorStop(0, 'rgba(10,2,44,.50)'); d.addColorStop(1, 'rgba(10,2,44,0)'); box(0); q.fillStyle = d; q.fill(); q.restore(); return t;
    });
    for (const i of live) { const r = Math.floor(i / C), q = i % C; g.drawImage(tiles[(r + q) % 2], q * u, r * u); }
    if (this.game.goal('lantern')) for (const i of live) if (exit[i]) {      // where lanterns leave
      const x = (i % C + .5) * u, y = (Math.floor(i / C) + 1) * u + u * .12; g.fillStyle = '#ffcf4d'; g.strokeStyle = '#7a3c00'; g.lineWidth = u * .035; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(x - u * .19, y - u * .09); g.lineTo(x + u * .19, y - u * .09); g.lineTo(x, y + u * .12); g.closePath(); g.stroke(); g.fill();
    }
    return c;
  },

  /* ---------- drawing ---------- */
  draw(dt) {
    const G = this.game; if (!G) return; const h = Math.min(dt, 34) / 1000, now = clock.t, { C, R, live } = G.T, u = this.u, list = [...this.actors.values()], high = [], soft = 1 - Math.exp(-dt / 60);
    this.fx.step(dt); this.top.step(dt); this.dim += (this.dimTo - this.dim) * Math.min(1, dt / 110); L.begin(this.head); L.u = u; L.ox = this.ox; L.oy = this.oy;
    if (this.shake > .002) { const m = this.shake * u * (calm ? .15 : 1); L.ox += Math.sin(now * .047) * m; L.oy += Math.cos(now * .055) * m; this.shake *= Math.exp(-dt / 130); }
    const board = (p, c, a) => L.tile(L.ox + C * u / 2, L.oy + R * u / 2, this.W / 2, this.H / 2, 0, 0, 1, 1, c, a, 0, LAYER, p, 0, 0, 0); board(0, WHITE.c, 1);

    for (const i of live) {
      const x = i % C + .5, y = Math.floor(i / C) + .5; if (this.glass[i]) L.pic('glass' + this.glass[i], x, y);
      if (this.glow[i] > .01) { L.box(x, y, .94, .94, .2, this.lit[i] || WHITE.c, this.glow[i] * .50, 0, 1, .35); this.glow[i] *= Math.exp(-dt / 150); }
    }
    if (this.sel >= 0) this.ringCell(this.sel, SUN, now); if (this.cursor >= 0) this.ringCell(this.cursor, [.5, .94, 1], now);
    if (this.tool) for (const i of live) if (this.toolFits(i)) L.box(i % C + .5, Math.floor(i / C) + .5, .94, .94, .2, SUN, .13 + .07 * Math.sin(now / 170 + i), 0, 1, 1);

    // springs: every gem can be pushed around by explosions and squashes when it lands
    for (const a of list) {
      if (a.ox || a.vx) { a.vx += (-420 * a.ox - 24 * a.vx) * h; a.ox += a.vx * h; if (Math.abs(a.ox) + Math.abs(a.vx) < .002) a.ox = a.vx = 0; }
      if (a.oy || a.vy) { a.vy += (-420 * a.oy - 24 * a.vy) * h; a.oy += a.vy * h; if (Math.abs(a.oy) + Math.abs(a.vy) < .002) a.oy = a.vy = 0; }
      if (a.q || a.vq) { a.vq += (-640 * a.q - 17 * a.vq) * h; a.q = clamp(a.q + a.vq * h, -.28, .28); if (Math.abs(a.q) + Math.abs(a.vq) < .003) a.q = a.vq = 0; }
      const up = a.up || (this.sel >= 0 && !a.fall && a.x === this.sel % C && a.y === Math.floor(this.sel / C) ? .6 : 0); if (a.lift !== up) { a.lift += (up - a.lift) * soft; if (Math.abs(a.lift - up) < .004) a.lift = up; }
      if (a.z || a.lift > .02) high.push(a); else this.drawShade(a);
    }
    for (const a of list) if (a.fall && !a.z) this.drawGem(a, now, 1); for (const a of list) if (!a.fall && !a.z && a.lift <= .02) this.drawGem(a, now, 0);
    for (const i of live) if (this.block[i] || this.chain[i]) this.drawBlock(i, now);
    if (this.dim > .01) {                // darkens everything but the lit cells (tutorial, Prism Orb)
      board(1, [.04, .012, .15], this.dim); const p = this.pad, { W, H } = this;
      if (this.spot) for (const i of this.spot) {
        const c = i % C, r = Math.floor(i / C), x = c + .5, y = r + .5, m = G.gem[i], a = m && this.actors.get(m.id); L.tile(L.ox + x * u, L.oy + y * u, u / 2, u / 2, (p + c * u) / W, (p + r * u) / H, (p + c * u + u) / W, (p + r * u + u) / H, WHITE.c, Math.min(1, this.dim * 3), 0, LAYER, 0, 0, 0, 0);
        if (this.glass[i]) L.pic('glass' + this.glass[i], x, y); if (a && !high.includes(a)) { this.drawShade(a); this.drawGem(a, now, 0); } if (this.block[i] || this.chain[i]) this.drawBlock(i, now); L.box(x, y, 1, 1, .2, SUN, .55 + .25 * Math.sin(now / 200), .045, 1, 1);
      }
    }
    for (const a of high) { this.drawShade(a); this.drawGem(a, now, 0); }
    if (!calm && now > this.glint && !this.busy) { this.glint = now + rnd(160, 420); const a = pick(list); if (a && !a.fall && a.sp !== SP.LANTERN) this.fx.add({ x: a.x + rnd(.24, .40), y: a.y + rnd(.20, .34), s: .05, s1: .05, life: 520, t: 0, k: 'glint' }); }
    this.fx.draw(); this.drawTexts(dt); L.ox = this.ox; L.oy = this.oy; this.top.draw(); L.f = Stage.show(L.f, L.n);
  },
  ringCell(i, c, now) { const x = i % this.game.T.C + .5, y = Math.floor(i / this.game.T.C) + .5, p = 1.0 - .03 * Math.sin(now / 170); L.box(x, y, .96, .96, .2, c, .22, 0, 1, 1); L.box(x, y, p, p, .22, c, .95, .06); },
  drawShade(a) {
    const s = a.s * (1 + .10 * a.lift); if (a.a < .05 || s < .05) return; L.pic(a.color < 0 || a.sp === SP.LANTERN ? 'shadeorb' : SHADE[a.color], a.x + a.dx + a.ox + .5 + .02 * a.lift, a.y + a.dy + a.oy + .56 + .13 * a.lift, s * (1 + a.q), s * (1 - a.q), 0, a.a * (.62 - .18 * a.lift), 0, 0, WHITE.c, a.fall ? 1 : 0);
  },
  drawGem(a, now, clip) {
    if (a.a <= .01 || a.s <= .01) return; const t = now / 1000 + a.seed, col = tint(a.color).c, sp = a.sp, fast = Math.min(.17, a.v * .0095), al = a.a; let x = a.x + a.dx + a.ox + .5, y = a.y + a.dy + a.oy + .5 - .05 * a.lift, k = a.s * (1 + .14 * a.lift), sx = k * (1 + a.q) * (1 - fast * .55), sy = k * (1 - a.q) * (1 + fast), r = a.r, shine = 0, f = Math.max(a.f, a.primed ? .3 + .3 * Math.sin(now / 42) : 0);
    if (a.hint) L.glow(x, y, .92, col, a.hint, .2);
    if (!sp) {                           // light wanders over the stones: a slow band across the board, and whenever one moves
      const d = Math.abs(((now / 1000 + 1.5) % 5.5) * 8.5 - 4 - x - y * .55) / 1.7; shine = Math.max(d < 1 ? (1 - d) * (1 - d) : 0, Math.min(1, a.lift), fast * 4); if (shine < .004 || calm) shine = 0;
    } else {
      const pulse = .5 + .5 * Math.sin(t * 4.2);
      if (sp === SP.LANTERN) { r += Math.sin(t * 2.1) * .07; L.glow(x, y + .08, .66 + .06 * Math.sin(t * 7.3) * Math.sin(t * 3.1), [1, .62, .2], .62 * al, .3); }
      else if (sp === SP.PRISM) { L.glow(x, y, .90 + .06 * pulse, [.55 + .45 * Math.sin(t * 2.4), .55 + .45 * Math.sin(t * 2.4 + 2.1), .55 + .45 * Math.sin(t * 2.4 + 4.2)], .85 * al, .2); r += t * .5; sx *= 1 + .02 * Math.sin(t * 3); sy *= 1 + .02 * Math.sin(t * 3); }
      else L.glow(x, y, .78 + .07 * pulse, col, (a.primed ? .95 : .60) * al, .1);
      if (sp === SP.COMET) {             // the firefly hovers and flaps
        y -= .03 + .035 * Math.sin(t * 5); const w = .66 + .34 * Math.abs(Math.sin(t * (a.fly ? 42 : 17)));
        for (const s of [1, -1]) { const g = r + s * .16, px = s * .46 * w * k, py = -.276 * k, c = Math.cos(g), d = Math.sin(g); L.pic('wing', x + s * .02 * k + px * c - py * d, y + .02 + px * d + py * c, s * w * k, k, g, al); }
        sx *= .80; sy *= .80;
      }
      if (sp === SP.BOOM) { const b = a.primed ? 1 + .09 * Math.sin(t * 30) : 1 + .025 * pulse; sx *= b; sy *= b; }
    }
    L.pic(gemArt(a.color, sp), x, y, sx, sy, r, al, f, shine, WHITE.c, clip);
    if (sp === SP.H || sp === SP.V) { const p = (t * .8) % 1, e = Math.sin(p * Math.PI) * .8 * al, d = .07 + p * .40; for (const s of [-d, d]) L.glow(sp === SP.H ? x + s * k : x, sp === SP.H ? y : y + s * k, .15 * k, [.75, .88, 1], e, 1.2); }
    else if (sp === SP.BOOM) { L.glow(x, y, (.30 + .07 * Math.sin(t * 5)) * k, SUN, .8 * al, 1.1); L.star(x, y, (.40 + .05 * Math.sin(t * 5)) * k, WHITE.c, .8 * al, t * .7); }
    else if (sp === SP.PRISM) { L.glow(x, y, .30 * k, WHITE.c, .55 * al, .8); L.star(x, y, (.46 + .06 * Math.sin(t * 4)) * k, WHITE.c, .85 * al, -t * .4); }
  },
  drawBlock(i, now) {
    const { C } = this.game.T, x = i % C + .5, y = Math.floor(i / C) + .5, b = this.block[i];
    if (b === GLOOM) {
      const t = now / 1000 + i * 1.7, k = this.born?.[i] ? clamp((now - this.born[i]) / 420, 0, 1) : 1, e = k < 1 ? ease.back(k) : 1, w = .035 * Math.sin(t * 2.6), lx = clamp((this.look.x - x) * .012, -.035, .035), ly = clamp((this.look.y - y) * .012, -.03, .03), blink = (t * .37 + i * .31) % 1 > .955 ? .12 : 1;
      L.pic('gloom', x, y + .02, e * (1 + w), e * (1 - w)); for (const d of [-.135, .135]) { L.box(x + d * e, y - .01, .176 * e, .21 * blink * e, .088 * e, [.94, .90, 1]); if (blink === 1) { L.box(x + d * e + lx, y + ly, .096 * e, .096 * e, .048 * e, [.10, .04, .20]); L.box(x + d * e + lx - .016, y + ly - .018, .03 * e, .03 * e, .015 * e, WHITE.c); } }
    } else if (b) L.pic('geode' + b, x, y);
    if (this.chain[i]) L.pic('chain', x, y);
  },

  /* ---------- floating numbers ---------- */
  say(x, y, str, c, size = .42, life = 820) { if (this.texts.length < 40) this.texts.push({ x, y, str: String(str), c, size, life, t: 0 }); },
  drawTexts(dt) {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const w = this.texts[i]; w.t += dt; if (w.t >= w.life) { this.texts.splice(i, 1); continue; }
      const k = w.t / w.life, s = k < .2 ? ease.back(k / .2) : 1; L.text(w.str, w.x + .5, w.y + .5 - .75 * ease.out(k), w.size, w.c, k > .65 ? 1 - (k - .65) / .35 : 1, s);
    }
  },

  /* ---------- helpers for the choreography ---------- */
  xy(i) { return [this.game.col(i), this.game.row(i)]; },
  push(x, y, power, reach = 3.2) {      // a blast shoves its neighbours
    for (const a of this.actors.values()) { const dx = a.x - x, dy = a.y - y, d = Math.hypot(dx, dy); if (d < .3 || d > reach) continue; const f = power * (1 - d / reach) / d; a.vx += dx * f; a.vy += dy * f; }
  },
  kick(v) { this.shake = Math.min(.09, Math.max(this.shake, v * .6)); },
  fly(name, i, gi, delay = 0, size = 1) {      // something collected travels up to its goal; size < 1: it appears only when it leaves
    const [x, y] = this.xy(i), to = Hud.goalSpot(gi); if (!to) return;
    const x0 = x + .5, y0 = y + .5, [x1, y1] = this.at(to[0], to[1]), small = to[2] / this.cell / (SIZE[name] || GEM), far = Math.hypot(x1 - x0, y1 - y0), ms = 430 + far * 34, cx = x0 + (x0 < x1 ? -1 : 1) * rnd(.6, 1.5), cy = y0 + rnd(.1, .7), all = delay + ms, me = this, shade = name.startsWith('gem') ? 'shade' + name : name === 'chain' ? '' : 'shadeorb'; let last = 0;
    Hud.expect(gi);
    this.top.effect(all, t => {         // lifts off the board, waits for its turn, then swings up
      t *= all; if (size < 1 && t < delay) return; const k = clamp((t - delay) / ms, 0, 1), e = ease.in(k) * .5 + ease.io(k) * .5, f = 1 - e, px = f * f * x0 + 2 * f * e * cx + e * e * x1, py = f * f * y0 + 2 * f * e * cy + e * e * y1, s = lerp((1 + .16 * ease.out(Math.min(1, t / 110))) * size, small, ease.io(k));
      if (shade) L.pic(shade, px + .03, py + .22, s, s, 0, .45 * f); L.pic(name, px, py, s, s, Math.sin(k * 6.283) * .16, 1, size < 1 ? 0 : Math.max(0, .5 * (1 - t / 150)));
      if (k > 0 && t - last > 40) { last = t; if (me.top.p.length < 160) me.top.add({ x: px + rnd(-.12, .12), y: py + rnd(-.12, .12), vx: rnd(-.5, .5), vy: rnd(-.5, .5), s: rnd(.14, .32), life: 340, c: SUN }); }
    });
    at(all, () => { Hud.collect(gi); this.top.flash(x1, y1, SUN, .6, 240, .7); this.top.sparks(x1, y1, SUN, 4, 3, .28, 340); });
  },
  release(a) { this.actors.delete(a.id); },
  burst(a, x, y, big) {
    const t = tint(a.color); this.fx.flash(x + .5, y + .5, t.c, big ? 1.05 : .85, 280, .95); this.fx.ring(x + .5, y + .5, t.c, .2, big ? .95 : .72, 340, .55, .22); this.fx.shatter(x + .5, y + .5, t.s, big ? 6 : 5, big ? 6 : 4.6); this.fx.sparks(x + .5, y + .5, t.c, big ? 6 : 4, 4.6, .3, 460);
  },

  /* ---------- playback ---------- */
  async play(steps) {
    this.hint = null; let praise = 0;
    for (let n = 0; n < steps.length; n++) {
      const s = steps[n];
      if (s.k === 'swap') await this.playSwap(s);
      else if (s.k === 'wave') { await this.playWave(s, steps[n + 1]?.k === 'fall'); if (s.chain > praise) praise = s.chain; }
      else if (s.k === 'fall') await this.playFall(s);
      else if (s.k === 'spread') await this.playSpread(s);
      else if (s.k === 'shuffle') await this.playShuffle(s);
    }
    return praise;
  },
  async playSwap({ i, j }) {
    const g = this.game, [xi, yi] = this.xy(i), [xj, yj] = this.xy(j), at0 = (x, y) => [...this.actors.values()].find(a => Math.abs(a.x - x) < .01 && Math.abs(a.y - y) < .01), a = at0(xi, yi), b = at0(xj, yj);
    if (!a || !b) return; Sound.play('swap');
    const [ax, ay, bx, by] = [a.x + a.dx, a.y + a.dy, b.x + b.dx, b.y + b.dy]; a.dx = a.dy = b.dx = b.dy = 0; a.z = 1;
    const under = Math.hypot(ax - xi, ay - yi) > .1;             // already on its way with the finger: carry on without stopping first
    await tween(under ? 170 : 200, k => { a.x = lerp(ax, xj, k); a.y = lerp(ay, yj, k); b.x = lerp(bx, xi, k); b.y = lerp(by, yi, k); a.s = 1 + .13 * Math.sin(k * Math.PI); b.s = 1 - .10 * Math.sin(k * Math.PI); }, under ? ease.out : ease.sine);
    a.z = 0; a.x = xj; a.y = yj; b.x = xi; b.y = yi; a.s = b.s = 1;
  },
  async playBad(i, j) {                 // not a match: the gems bump and return
    const a = this.actorAt(i), b = this.actorAt(j), [xi, yi] = this.xy(i), [xj, yj] = this.xy(j); if (!a) return;
    Sound.play('bad'); buzz(18); const [ax, ay] = [a.dx, a.dy]; a.dx = a.dy = 0; if (b) b.dx = b.dy = 0;
    await tween(290, k => { const e = Math.sin(Math.min(1, k * 1.4) * Math.PI) * .42; a.x = xi + ax * (1 - k) + (xj - xi) * e * (1 - Math.min(1, Math.hypot(ax, ay))); a.y = yi + ay * (1 - k) + (yj - yi) * e * (1 - Math.min(1, Math.hypot(ax, ay))); if (b) { b.x = xj - (xj - xi) * e * .5; b.y = yj - (yj - yi) * e * .5; } }, ease.lin);
    a.x = xi; a.y = yi; a.vx = (xi - xj) * 3; a.vy = (yi - yj) * 3; if (b) { b.x = xj; b.y = yj; }
  },
  async playWave(s, thenFall) {
    const goals = new Map(); for (const e of s.ev) if (e.e === 'goal' && e.id) goals.set(e.id, e.g);
    this.flown = 0; let made = 0; for (const e of s.ev) if (e.e === 'make') made = 1;
    for (const e of s.ev) { const f = this.on[e.e]; if (f) at(e.t, () => f.call(this, e, s, goals)); }
    await wait(s.dur + (made ? 240 : 175) + (thenFall ? 0 : 90));
  },
  async playFall(s) {
    const g = this.game, C = g.T.C, end = [], columns = new Map(); let last = 0;
    for (const p of s.paths) {
      const w = p.way, first = w[1], x0 = p.from < 0 ? first % C : p.from % C, y0 = p.from < 0 ? Math.floor(first / C) - 1 : Math.floor(p.from / C);
      let a = this.actors.get(p.id); if (!a) { a = this.make({ id: p.id, color: p.color, sp: p.sp }, x0, y0); this.actors.set(p.id, a); }
      const pure = w.every((v, n) => n % 2 === 0 || v % C === x0); a.path = { w, x0, y0, d: 30 }; a.fall = 1; a.x = x0; a.y = y0; a.dx = a.dy = 0; end.push(a); if (pure) { if (!columns.has(x0)) columns.set(x0, []); columns.get(x0)?.push(a); } else columns.set(x0, null);
    }
    // In a straight column the lowest gem lets go first and the others follow, so it looks like falling and not like sliding.
    if ([...columns.values()].every(Boolean)) for (const [x, col] of columns) { const row = a => Math.floor(a.path.w[a.path.w.length - 1] / C); col.sort((a, b) => row(b) - row(a)).forEach((a, n) => { a.path.d = (x * 7) % 24 + n * 21; }); }
    for (const a of end) last = Math.max(last, fallAt(a.path.w[a.path.w.length - 2]) + a.path.d);
    await tween(last + 1, (_, k) => {
      const ms = k * (last + 1);
      for (const a of end) {
        if (!a.path) continue; const { w, x0, y0, d } = a.path, go = Math.max(0, ms - d), u = fallen(go); let px = x0, py = y0, done = true; a.v = Math.min(TOPSPEED, 2 * PULL * go / 1000);
        for (let n = 0; n < w.length; n += 2) { const tx = w[n + 1] % C, ty = Math.floor(w[n + 1] / C); if (u >= w[n]) { px = tx; py = ty; continue; } const f = clamp(u - w[n] + 1, 0, 1); px = lerp(px, tx, f); py = lerp(py, ty, f); done = false; break; }
        a.x = px; a.y = py;
        if (done) this.land(a, w[w.length - 2]);
      }
    }, ease.lin);
    for (const a of end) { a.path = null; a.fall = 0; a.v = 0; }
    await wait(70);
  },
  land(a, far) {                        // from stretched to squashed in one movement
    const v = Math.min(1, far / 4); a.path = null; a.fall = 0; a.q = -Math.min(.17, a.v * .0095) * .7; a.v = 0; a.vq = 2.6 + 2.6 * v; a.vy = -1.1 * v; Sound.play('land', { n: a.x });
  },
  async playSpread({ i, j, id }) {
    const a = this.actors.get(id), [x, y] = this.xy(j), [x0, y0] = this.xy(i); Sound.play('spread');
    this.fx.effect(280, k => { const e = ease.io(k), s = .55 * (1 - .2 * k); L.pic('gloom', lerp(x0, x, e) + .5, lerp(y0, y, e) + .5 - Math.sin(k * Math.PI) * .4, s, s); });
    await wait(200); if (a) { tween(160, k => { a.s = 1 - k; }).then(() => this.release(a)); }
    this.born = this.born || {}; this.born[j] = clock.t; this.block[j] = GLOOM; this.fx.puff(x + .5, y + .5, [.36, .16, .66], 7, .8); Hud.unGoal('gloom'); await wait(260);
  },
  async playShuffle(s) {
    Ui.toast('No moves left. Shuffling!'); Sound.play('shuffle'); const C = this.game.T.C, cx = (C - 1) / 2, cy = (this.game.T.R - 1) / 2, all = [...this.actors.values()].filter(a => a.sp !== SP.LANTERN), from = all.map(a => [a.x, a.y]);
    await tween(420, k => all.forEach((a, n) => { const [x, y] = from[n], q = k * 2.6, c = Math.cos(q), d = Math.sin(q), dx = (x - cx) * (1 - k * .86), dy = (y - cy) * (1 - k * .86); a.x = cx + dx * c - dy * d; a.y = cy + dx * d + dy * c; a.s = 1 - .35 * k; a.r = k * 3; }), ease.in);
    const to = new Map(s.where.map(w => [w.id, w])), mid = new Map(all.map(a => [a.id, [a.x, a.y]]));
    for (const a of all) { const w = to.get(a.id); if (w) { a.color = w.color; a.sp = w.sp; } else this.release(a); }
    for (const w of s.where) if (!this.actors.has(w.id)) { this.actors.set(w.id, this.make(w, cx, cy)); }
    const go = s.where.map(w => [this.actors.get(w.id), w.i % C, Math.floor(w.i / C), ...(mid.get(w.id) || this.xy(w.i))]);
    this.fx.flash(cx + .5, cy + .5, NIGHT, 2.8, 360);
    await tween(420, k => go.forEach(([a, x, y, mx, my]) => { a.x = lerp(mx, x, k); a.y = lerp(my, y, k); a.s = lerp(.65, 1, k); a.r = 0; }), ease.back);
    go.forEach(([a, x, y]) => { a.x = x; a.y = y; a.s = 1; });
  },
  async dropIn() {                      // the opening: gems rain in, column by column
    const { R, C } = this.game.T, all = [...this.actors.values()], end = all.map(a => [a, a.y, (R - a.y) * 30 + Math.abs(a.x - (C - 1) / 2) * 30]); let ticks = 0;
    for (const e of end) { e[0].y -= R + 1.5; e[0].fall = 1; }
    const total = Math.max(...end.map(e => e[2])) + fallAt(R + 1.5);
    await tween(total, (_, k) => { const ms = k * total; for (const e of end) { const [a, y, d] = e; if (!a.fall) continue; const go = Math.max(0, ms - d); a.v = Math.min(TOPSPEED, 2 * PULL * go / 1000); a.y = Math.min(y, y - R - 1.5 + fallen(go)); if (a.y >= y) { a.fall = 0; a.q = -.10; a.v = 0; a.vq = 4.6; if (ticks++ % 3 === 0) Sound.play('land', { n: a.x }); } } }, ease.lin);
    for (const [a, y] of end) { a.y = y; a.fall = 0; a.v = 0; }
  },

  /* ---------- what each event looks and sounds like ---------- */
  mid(i) { return [this.game.col(i) + .5, this.game.row(i) + .5]; },
  burstStar(x, y, r, c, ms = 380) { this.fx.effect(ms, k => { L.star(x, y, r * Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) * (1 - k * .3), c, 1 - k * k, .5 + k * .5); }); },
  on: {
    match(e, s) {
      for (const i of e.cells) { this.glow[i] = 1; this.lit[i] = tint(e.color).c; }
      Sound.play('match', { chain: s.chain, n: e.n }); buzz(s.chain > 2 ? 14 : 8);
    },
    pts(e, s) {
      Hud.score(e.n); if (e.small) return;
      const [x, y] = this.xy(e.i), t = tint(e.color ?? -1), late = e.big && s.ev.some(v => v.e === 'fuse' || v.e === 'nova' || v.e === 'prism') ? 560 : 0; at(late, () => this.say(x, y, e.n, e.big ? CREAM : t.b, e.big ? .62 : .46, e.big ? 1050 : 860));
    },
    goal(e) { if (e.id) return; const n = { glass: 'glass1', geode: 'geode1', gloom: 'gloom', chain: 'chain' }[e.k]; if (n) this.fly(n, e.i, e.g, 60); else { Hud.expect(e.g); at(260, () => Hud.collect(e.g)); } },
    pop(e, s, goals) {
      const a = this.actors.get(e.id), [x, y] = this.xy(e.i); if (!a) return; this.release(a); this.glow[e.i] = Math.max(this.glow[e.i], .7); this.lit[e.i] = tint(a.color).c;
      const gi = goals.get(e.id), goes = gi !== undefined, turn = goes ? Math.min(560, 30 + 50 * this.flown++) : 0, im = { ...a, dx: 0, dy: 0, lift: 0, z: 1 };
      if (e.to >= 0) {                   // becomes part of a new special gem: all of them run together, then the collected ones leave from there
        const [tx, ty] = this.xy(e.to), c = tint(a.color).c, own = e.to === e.i; if (goes) this.fly('gem' + a.color, e.to, gi, 130 + turn, .6);
        this.fx.effect(own ? 150 : 170, k => { const q = ease.in(k); im.x = lerp(x, tx, q); im.y = lerp(y, ty, q); im.s = own ? 1 + .12 * k : 1 - .4 * k; im.f = k * .8; if (!own) L.line(lerp(x, tx, Math.max(0, q - .3)) + .5, lerp(y, ty, Math.max(0, q - .3)) + .5, im.x + .5, im.y + .5, .30 * (1 - k * .5), c, .6 * k, .3); this.drawGem(im, clock.t); });
        return;
      }
      if (goes) this.fly('gem' + a.color, e.i, gi, turn);
      else {                             // swells, lights up, bursts
        const side = rnd() < .5 ? -1 : 1; this.fx.effect(200, k => { if (k < .40) { const q = ease.out(k / .40); im.s = 1 + .20 * q; im.f = q * .55; } else { const q = (k - .40) / .60; im.s = 1.20 * (1 - ease.in(q)); im.f = .55; im.a = 1 - q * q; im.r = q * .6 * side; } this.drawGem(im, clock.t); });
      }
      at(goes ? 0 : 78, () => this.burst(a, x, y, e.how === 1 || e.how === 3)); if (e.how) Sound.play('pop', { k: e.i });
    },
    make(e) {
      const [x, y] = this.xy(e.i), a = this.make({ id: e.id, color: e.color, sp: e.sp }, x, y); a.s = 0; a.z = 1; a.primed = e.primed || 0; this.actors.set(e.id, a); const c = tint(e.from ?? e.color).c;
      at(e.primed ? 0 : 145, () => { Sound.play('make', { sp: e.sp }); this.fx.flash(x + .5, y + .5, c, 1.7, 420); this.fx.ring(x + .5, y + .5, c, .2, 1.45, 480); this.burstStar(x + .5, y + .5, 1.7, c, 460); this.fx.sparks(x + .5, y + .5, c, 12, 5.6, .42, 640); a.f = 1; tween(460, k => { a.s = .3 + .7 * k; }, ease.elastic).then(() => { a.z = 0; a.s = 1; }); tween(320, k => { a.f = 1 - k; }); this.push(x, y, 3.2, 2.2); });
    },
    arm(e) { const a = this.actors.get(e.id), [x, y] = this.mid(e.i), c = tint(a?.color).c; if (!a) return; a.sp = e.sp; a.f = 1; tween(280, k => { a.f = 1 - k; a.s = 1 + .30 * Math.sin(k * Math.PI); }); this.fx.ring(x, y, c, .2, 1, 340, .7); this.fx.sparks(x, y, c, 5, 4, .34, 420); },
    spend(e) {                          // finale: a spare move shoots out of the counter
      const a = this.actors.get(e.id), [x, y] = this.mid(e.i), [x0, y0] = this.at(...Hud.movesSpot()), c = tint(e.color).c; Hud.spend(e.use); Sound.play('spend', { k: e.i });
      this.top.effect(230, k => { const q = ease.in(k), p = Math.max(0, q - .16), hx = lerp(x0, x, q), hy = lerp(y0, y, q); L.line(lerp(x0, x, p), lerp(y0, y, p), hx, hy, .22, SUN, .9, .8); L.glow(hx, hy, .7, SUN, 1, 1.2); this.top.add({ x: hx, y: hy, vx: rnd(-1, 1), vy: rnd(-1, 1), s: .42, life: 320, r: rnd(1.5), c: SUN }); });
      at(230, () => { if (a) { a.sp = e.sp; a.f = 1; tween(300, k => { a.f = 1 - k; a.s = 1 + .34 * Math.sin(k * Math.PI); }); } this.fx.ring(x, y, c, .2, 1.1, 340); this.fx.flash(x, y, c, 1, 260); });
    },
    prime(e) { const a = this.actors.get(e.id); if (a) a.primed = 1; },
    beam(e) {
      const { R, C } = this.game.T, x = e.i !== undefined ? this.xy(e.i)[0] : e.c, y = e.i !== undefined ? this.xy(e.i)[1] : e.r, c = tint(e.color).c;
      this.fx.beam(x + .5, y + .5, e.dir, -.35, (e.dir === 'h' ? C : R) + .35, c, e.mega); this.fx.flash(x + .5, y + .5, c, e.mega ? 2.2 : 1.4, 340); this.kick(e.mega ? .11 : .05); Sound.play('line', { mega: e.mega }); buzz(e.mega ? 40 : 18);
    },
    boom(e) {
      const [x, y] = this.mid(e.i), c = tint(e.color).c, r = e.rad + .5; this.fx.flash(x, y, c, r * 2.2, 520, .9); this.fx.flash(x, y, CREAM, r * 1.5, 340); this.fx.ring(x, y, c, .3, r * 1.65, 520, 1, .4); this.fx.ring(x, y, SUN, .1, r * 1.15, 380, .8, .3); this.burstStar(x, y, r * 1.7, SUN, 420);
      this.fx.sparks(x, y, SUN, 10, 5 * r, .5, 640); this.fx.sparks(x, y, c, 8, 4 * r, .5, 720); this.fx.shatter(x, y, tint(e.color).s, 7, 4.4 * r, .5); this.fx.puff(x, y, [.30, .16, .50], 5, r * .9, 2 * r);
      this.push(e.i % this.game.T.C, Math.floor(e.i / this.game.T.C), 9 * e.rad, e.rad + 3); this.kick(e.rad > 1 ? .15 : .10); Sound.play('boom', { big: e.rad > 1 }); buzz(e.rad > 1 ? 70 : 38);
    },
    prism(e) {
      const [x, y] = this.xy(e.i); this.dimTo = .42; at(170 + e.n * 48 + 120, () => { this.dimTo = 0; }); Sound.play('prism', { n: e.n });
      const orb = this.make({ id: -1, color: -1, sp: SP.PRISM }, x, y), ms = 190 + e.n * 48 + 160; this.fx.effect(ms, k => { orb.s = (k > .9 ? (1 - k) * 10 : ease.out(Math.min(1, k * 8)) * .2 + .85) * (1.10 + .10 * Math.sin(k * ms * .024)); orb.r = k * ms * .010; this.drawGem(orb, clock.t); });
      for (let n = 0; n < 5; n++) at(n * 70, () => this.fx.ring(x + .5, y + .5, tint(n).c, 1.7, .2, 340, .7));
    },
    zap(e) {
      const [x0, y0] = this.mid(e.i), [x, y] = this.mid(e.to), a = this.actors.get(e.id), c = tint(e.color).c; this.fx.bolt(x0, y0, x, y, c); this.fx.flash(x, y, c, 1, 300); this.fx.sparks(x, y, c, 3, 3, .3, 360); Sound.play('zap', { k: e.k });
      if (a) { a.f = 1; tween(110, k => { a.s = 1 + .18 * k; }); tween(300, k => { a.f = 1 - k; a.s = 1.18 - .18 * k; }, ease.lin, 130); }
    },
    launch(e) { this.fx.ring(...this.mid(e.i), tint(e.color).c, .2, 1.4, 360); },
    comet(e) {                          // a firefly sets off
      const [x0, y0] = this.xy(e.i), [x1, y1] = this.xy(e.to), c = tint(e.color).c, a = this.make({ id: -2, color: e.color, sp: e.carry && e.carry !== SP.COMET ? e.carry : SP.COMET }, x0, y0), side = rnd() < .5 ? -1 : 1, far = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / far, ny = (x1 - x0) / far, arc = side * (1.1 + far * .16); a.fly = 1; let last = 0; Sound.play('fly');
      this.fx.effect(e.dur, k => {
        const q = ease.sine(k), w = Math.sin(q * Math.PI) * arc; a.x = lerp(x0, x1, q) + nx * w; a.y = lerp(y0, y1, q) + ny * w - .4 * Math.sin(k * Math.PI); a.s = 1 + .35 * Math.sin(k * Math.PI); a.r = Math.sin(k * 11) * .14; a.lift = Math.sin(k * Math.PI);
        const s = .62 + .07 * Math.sin(k * 24); L.pic('aim', x1 + .5, y1 + .5, s * 1.3, s * 1.3, -k * 5, Math.min(1, k * 6) * .95, 0, 0, c); this.drawShade(a); this.drawGem(a, clock.t);
        const t = k * e.dur; if (t - last > 20) { last = t; this.fx.add({ x: a.x + .5, y: a.y + .5, vx: rnd(-.8, .8), vy: rnd(-.8, .8), s: rnd(.25, .5), life: 460, c }); this.fx.add({ k: 'glow', x: a.x + .5, y: a.y + .5, s: .9, s1: .2, life: 320, a: .55, c }); }
      });
    },
    impact(e) { const [x, y] = this.mid(e.i), c = tint(e.color).c; this.fx.flash(x, y, c, 1.5, 340); this.fx.ring(x, y, c, .2, 1.25, 380); this.burstStar(x, y, 1.2, c, 320); this.fx.sparks(x, y, c, 8, 5, .4); this.push(x - .5, y - .5, 3.5, 2.2); this.kick(.03); Sound.play('impact'); },
    glass(e) { const [x, y] = this.mid(e.i); this.glass[e.i] = e.left; this.fx.shatter(x, y, ICE, e.left ? 4 : 8, 4.6, .42); this.fx.flash(x, y, ICE, .9, 260, .7); if (!e.left) this.fx.sparks(x, y, ICE, 6, 4, .36); Sound.play(e.left ? 'crack' : 'glass', { k: e.i }); },
    geode(e) { const [x, y] = this.mid(e.i); this.block[e.i] = e.left; this.fx.shatter(x, y, STONE, e.left ? 5 : 8, 5, .48); this.fx.puff(x, y, [.56, .53, .68], e.left ? 3 : 6, .8); if (!e.left) { this.fx.flash(x, y, NIGHT, 1.2, 320); this.fx.shatter(x, y, [.86, .45, 1], 5, 5, .36); this.fx.sparks(x, y, NIGHT, 9, 5.5, .42); } this.kick(.022); Sound.play('rock', { left: e.left }); },
    gloom(e) { const [x, y] = this.mid(e.i); this.block[e.i] = 0; if (this.born) delete this.born[e.i]; this.fx.puff(x, y, [.40, .20, .76], 10, .95, 2.6); this.fx.flash(x, y, NIGHT, 1.1, 320, .8); this.fx.sparks(x, y, NIGHT, 7, 4.6, .36); Sound.play('gloom'); },
    chain(e) { const [x, y] = this.mid(e.i); this.chain[e.i] = e.left; this.fx.shatter(x, y, STEEL, 8, 5.4, .30); this.fx.flash(x, y, STEEL, 1, 280); this.fx.sparks(x, y, WHITE.c, 5, 4, .3, 380); const a = this.actorAt(e.i); if (a) a.vq = 5; Sound.play('chain'); },
    home(e) { const a = this.actors.get(e.id), [x, y] = this.mid(e.i); if (a) this.release(a); this.fx.flash(x, y, SUN, 1.6, 420); this.fx.ring(x, y, SUN, .2, 1.8, 540); this.fx.sparks(x, y, SUN, 14, 6, .5, 740); Sound.play('lantern'); const q = Hud.goalIndex('lantern'); if (q >= 0) this.fly('lantern', e.i, q); },
    fuse(e) { const [x, y] = this.mid(e.i), c = tint(e.color).c; this.fx.flash(x, y, WHITE.c, 2.4, 380); for (let n = 0; n < 3; n++) this.fx.ring(x, y, c, 2.6 - n * .3, .2, 270 + n * 70, .85); this.burstStar(x, y, 2.4, c, 440); this.fx.sparks(x, y, c, 14, 7, .5, 680); Sound.play('fuse', { kind: e.kind }); buzz(30); if (e.kind === 'mega') { const a = this.make({ id: -3, color: e.color, sp: SP.H }, x - .5, y - .5); this.fx.effect(430, k => { a.s = 1 + 1.7 * ease.back(Math.min(1, k * 1.6)); a.r = Math.sin(k * 26) * .05; a.f = k > .8 ? (k - .8) * 5 : 0; this.drawGem(a, clock.t); }); } },
    nova(e) {                           // two Prism Orbs: the whole board goes
      const [x, y] = this.xy(e.i), max = Math.hypot(this.game.T.R, this.game.T.C); this.dimTo = .5; at(400, () => { this.dimTo = 0; }); Sound.play('nova'); buzz([30, 40, 90]);
      const a = this.make({ id: -4, color: -1, sp: SP.PRISM }, x, y); this.fx.effect(420, k => { const g = k * k; L.glow(x + .5, y + .5, 1.4 + 4.2 * g, [.80, .72, 1], g, .7, .5); a.s = 1 + 2.2 * ease.in(k); a.r = k * 7; a.f = .34 * g; this.drawGem(a, clock.t); });
      for (let n = 0; n < 6; n++) at(420 + n * 75, () => { this.fx.ring(x + .5, y + .5, tint(n).c, .3, max, 900, .95, .26); this.kick(.12); }); at(420, () => { this.fx.flash(x + .5, y + .5, WHITE.c, max * .9, 620); this.burstStar(x + .5, y + .5, max * .7, CREAM, 560); });
    },
    smash(e) { const [x, y] = this.mid(e.i); this.fx.flash(x, y, SUN, 1.7, 340); this.fx.ring(x, y, SUN, .2, 1.6, 400); this.burstStar(x, y, 1.6, SUN, 360); this.kick(.07); this.push(x - .5, y - .5, 5, 2.4); Sound.play('smash'); buzz(35); },
    turn(e) { const a = this.actors.get(e.id), [x, y] = this.xy(e.i); if (a) this.release(a); const o = this.make({ id: e.nid, color: -1, sp: SP.PRISM }, x, y); this.actors.set(e.nid, o); o.f = 1; tween(520, k => { o.s = .4 + .6 * k; o.f = 1 - Math.min(1, k); }, ease.elastic); for (let n = 0; n < 6; n++) at(n * 45, () => this.fx.ring(x + .5, y + .5, tint(n).c, .2, 1.7, 460, .7)); this.burstStar(x + .5, y + .5, 1.8, WHITE.c, 460); this.fx.sparks(x + .5, y + .5, WHITE.c, 14, 6, .5, 680); Sound.play('make', { sp: SP.PRISM }); },
  },

  /* ---------- touch, mouse and keyboard ---------- */
  cellAt(ev) {
    const b = $('#app').getBoundingClientRect(), [x, y] = this.at(ev.clientX - b.left, ev.clientY - b.top); this.look.x = x; this.look.y = y;
    return { x, y, i: this.game ? this.game.at(Math.floor(y), Math.floor(x)) : -1 };
  },
  can(i) { return i >= 0 && this.game.canGrab(i); },
  ready() { return this.game && !this.locked && this.game.status === 'play'; },
  bindInput() {
    const cv = this.cv; let d = null;
    const drop = () => { if (d?.a) { const a = d.a, x = a.dx, y = a.dy; a.dx = a.dy = 0; a.ox += x; a.oy += y; a.up = 0; } if (d?.b) { d.b.ox += d.b.dx; d.b.oy += d.b.dy; d.b.dx = d.b.dy = 0; } d = null; };
    cv.addEventListener('pointerdown', ev => {
      if (Flow.tapAnywhere()) return; const p = this.cellAt(ev); if (!this.ready() || p.i < 0 || (d && d.id !== ev.pointerId)) return;
      Flow.touched(); this.cursor = -1; try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
      if (this.tool) { Flow.useTool(p.i, null); d = this.tool === 'swap' ? { id: ev.pointerId, i: p.i, x: p.x, y: p.y, tool: 1 } : null; return; }
      const a = !this.busy && this.can(p.i) ? this.actorAt(p.i) : null; d = { id: ev.pointerId, i: p.i, x: p.x, y: p.y, a }; if (a) { a.up = 1; Sound.play('pick'); }
    });
    cv.addEventListener('pointermove', ev => {
      const p = this.cellAt(ev); if (!d || d.id !== ev.pointerId) return; const dx = p.x - d.x, dy = p.y - d.y, h = Math.abs(dx) > Math.abs(dy), v = h ? dx : dy, j = this.neighbour(d.i, h ? Math.sign(dx) : 0, h ? 0 : Math.sign(dy));
      if (d.b) { d.b.dx = d.b.dy = 0; d.b = null; }
      if (d.a) { const w = clamp(v, -.5, .5) * (j >= 0 && this.can(j) ? 1 : .18); d.a.dx = h ? w : 0; d.a.dy = h ? 0 : w; if (j >= 0 && this.can(j) && !this.busy) { d.b = this.actorAt(j); if (d.b) { d.b.dx = h ? -w * .5 : 0; d.b.dy = h ? 0 : -w * .5; } } }
      if (Math.abs(v) > .40) { const i = d.i, a = d.a, t = d.tool; if (a) a.up = 0; d = null; if (j >= 0) { this.sel = -1; if (t) Flow.useTool(i, j); else Flow.swap(i, j); } else drop(); }
    });
    const up = ev => {
      if (!d || d.id !== ev.pointerId) return; const p = this.cellAt(ev), { i, tool } = d, dx = p.x - d.x, dy = p.y - d.y, h = Math.abs(dx) > Math.abs(dy), v = h ? dx : dy, a = d.a;
      if (ev.type === 'pointerup' && Math.abs(v) > .2) { const j = this.neighbour(i, h ? Math.sign(dx) : 0, h ? 0 : Math.sign(dy)); if (j >= 0) { if (a) a.up = 0; d = null; this.sel = -1; if (tool) Flow.useTool(i, j); else Flow.swap(i, j); return; } }
      drop(); if (tool || ev.type !== 'pointerup') return;
      if (this.sel >= 0 && this.game.adjacent(this.sel, i)) { const s = this.sel; this.sel = -1; Flow.swap(s, i); } else this.sel = this.sel === i || !this.can(i) ? -1 : i;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', e => e.preventDefault());
  },
  neighbour(i, dx, dy) { const T = this.game.T; return dx < 0 ? T.L[i] : dx > 0 ? T.Rt[i] : dy < 0 ? T.U[i] : dy > 0 ? T.D[i] : -1; },
  key(k) {
    const D = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (!this.ready()) return false;
    if (this.cursor < 0) { if (!D && k !== 'Enter' && k !== ' ') return false; const L = this.game.T.live; this.cursor = L[L.length >> 1]; return true; }
    if (D) {
      if (this.sel >= 0) { const j = this.neighbour(this.sel, ...D), i = this.sel; this.sel = -1; if (j >= 0) { this.cursor = j; Flow.swap(i, j); } return true; }
      const T = this.game.T; let x = this.cursor % T.C, y = Math.floor(this.cursor / T.C); do { x += D[0]; y += D[1]; } while (x >= 0 && y >= 0 && x < T.C && y < T.R && T.hole[y * T.C + x]); if (x >= 0 && y >= 0 && x < T.C && y < T.R) this.cursor = y * T.C + x; return true;
    }
    if (k === 'Enter' || k === ' ') { if (this.tool) Flow.useTool(this.cursor, null); else this.sel = this.sel === this.cursor ? -1 : this.cursor; return true; }
    return false;
  },
  toolFits(i) { const g = this.game, m = g.gem[i]; return this.tool === 'hammer' ? !!(g.block[i] || (m && m.sp !== SP.LANTERN)) : this.tool === 'swap' ? g.canGrab(i) : g.canGrab(i) && m.sp !== SP.LANTERN && m.sp !== SP.PRISM; },

  /* ---------- a gentle nudge when the player is stuck ---------- */
  nudge() {
    if (!this.hint) return; const [i, j] = this.hint, a = this.actorAt(i), b = this.actorAt(j); if (!a || !b) return;
    const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y); tween(1300, k => { const w = Math.pow(Math.sin(k * Math.PI * 3), 2) * .12 * (1 - k * .5); a.ox = dx * w; a.oy = dy * w; b.ox = -dx * w; b.oy = -dy * w; a.hint = b.hint = Math.sin(k * Math.PI) * .85; }, ease.lin).then(() => { a.hint = b.hint = 0; });
  },
};
function buzz(ms) { if (Save.set.buzz && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }
