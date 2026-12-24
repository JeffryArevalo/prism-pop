/* ============================================================
   THE BOARD
   Draws the playfield, plays back the steps the rules engine
   returns, and turns touches into moves.
   ============================================================ */
const MARGIN = .75;                    // spare room around the board, in cells, for blasts and glows
const GEM = 1.05;                      // gem picture size relative to a cell
const fallAt = u => (u <= 4 ? Math.sqrt(u / 62) * 1000 : (Math.sqrt(4 / 62) + (u - 4) / (2 * 62 * Math.sqrt(4 / 62))) * 1000);
const fallen = ms => { const s = ms / 1000, s4 = Math.sqrt(4 / 62); return s <= s4 ? 62 * s * s : 4 + (s - s4) * 2 * 62 * s4; };

const Board = {
  cv: null, ctx: null, game: null, busy: false, locked: true, u: 60, cell: 40, dpr: 2,
  actors: new Map(), glass: [], chain: [], block: [], glow: [], fx: new Fx(), top: new Fx(), texts: [],
  shake: 0, dim: 0, dimTo: 0, sel: -1, cursor: -1, tool: null, hint: null, allow: null, spot: null, queued: null, look: { x: 0, y: 0 },

  /* ---------- setting up ---------- */
  init() {
    this.cv = $('#board'); this.ctx = this.cv.getContext('2d'); this.tcv = $('#top'); this.tctx = this.tcv.getContext('2d');
    this.bindInput();
  },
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
      a.x = x; a.y = y; a.color = m.color; a.sp = m.sp; a.primed = 0; a.dx = a.dy = 0; keep.set(m.id, a);
    }
    this.actors = keep; this.glass = [...g.glass]; this.chain = [...g.chain]; this.block = [...g.block]; this.glow = new Array(g.T.N).fill(0);
    return fixed;
  },
  make(m, x, y) { return { id: m.id, color: m.color, sp: m.sp, x, y, dx: 0, dy: 0, ox: 0, oy: 0, vx: 0, vy: 0, q: 0, vq: 0, s: 1, r: 0, a: 1, f: 0, z: 0, seed: rnd(9) }; },
  actorAt(i) { const m = this.game.gem[i]; return m && this.actors.get(m.id); },

  /* ---------- size and frame ---------- */
  layout() {
    if (!this.game) return;
    const box = $('#boardBox').getBoundingClientRect(), app = $('#app').getBoundingClientRect(), { R, C } = this.game.T, real = window.devicePixelRatio || 1;
    if (box.width < 40) return;
    // One picture dot for every screen dot (iPhones have three per point): cells, margin and position are whole dots, or everything turns soft.
    this.dpr = Math.min(real, box.width > 700 ? 2 : 3);
    this.u = Math.floor(Math.min((box.width - 14) / (C + .22), (box.height - 10) / (R + .22), 92) * this.dpr); this.m = Math.round(MARGIN * this.u); this.cell = this.u / this.dpr;
    const m = this.m / this.dpr, snap = (v, o) => Math.round((v + o) * real) / real - o;
    this.cv.width = C * this.u + 2 * this.m; this.cv.height = R * this.u + 2 * this.m; this.cv.style.width = this.cv.width / this.dpr + 'px'; this.cv.style.height = this.cv.height / this.dpr + 'px';
    this.left = snap(box.left - app.left + (box.width - C * this.cell) / 2 - m, app.left) + m; this.topY = snap(box.top - app.top + (box.height - R * this.cell) / 2 - m, app.top) + m;
    this.cv.style.left = this.left - m + 'px'; this.cv.style.top = this.topY - m + 'px';
    this.tcv.width = Math.round(app.width * this.dpr); this.tcv.height = Math.round(app.height * this.dpr);
    sheet.clear(); this.words = new Map(); this.frame = this.drawFrame(); this.topDirty = true;
  },
  // cell centre -> units of the layer above the panels
  toTop(x, y) { return [this.left / this.cell + x + .5, this.topY / this.cell + y + .5]; },
  cssToTop(x, y) { return [x / this.cell, y / this.cell]; },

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
    const c = document.createElement('canvas'), { u } = this, { R, C, live, exit } = this.game.T; c.width = this.cv.width; c.height = this.cv.height;
    const g = c.getContext('2d'); g.translate(this.m, this.m);
    const rim = this.rim = this.outline(.17, .26), line = this.outline(.105, .26), floor = this.outline(.06, .26); this.clip = this.outline(.055, .26);
    g.save(); g.shadowColor = 'rgba(16,4,50,.55)'; g.shadowBlur = u * .5; g.shadowOffsetY = u * .16; g.fillStyle = '#3b2392'; g.fill(rim); g.restore();
    let k = g.createLinearGradient(0, -u * .2, 0, R * u); k.addColorStop(0, '#ffffff'); k.addColorStop(.35, '#d9ccff'); k.addColorStop(1, '#9d84ee'); g.fillStyle = k; g.fill(rim);
    g.fillStyle = '#4b2fae'; g.fill(line);
    k = g.createLinearGradient(0, 0, 0, R * u); k.addColorStop(0, '#2b1a6c'); k.addColorStop(1, '#1b0f4b'); g.fillStyle = k; g.fill(floor);
    for (const i of live) {
      const r = Math.floor(i / C), q = i % C, p = u * .035;
      g.fillStyle = (r + q) % 2 ? 'rgba(160,140,255,.10)' : 'rgba(160,140,255,.19)'; g.beginPath(); g.roundRect(q * u + p, r * u + p, u - 2 * p, u - 2 * p, u * .2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.roundRect(q * u + p * 2, r * u + p * 1.6, u - 4 * p, u * .10, u * .05); g.fill();
    }
    if (this.game.goal('lantern')) for (const i of live) if (exit[i]) {      // where lanterns leave
      const x = (i % C + .5) * u, y = (Math.floor(i / C) + 1) * u + u * .12; g.fillStyle = '#ffcf4d'; g.strokeStyle = '#7a3c00'; g.lineWidth = u * .035; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(x - u * .19, y - u * .09); g.lineTo(x + u * .19, y - u * .09); g.lineTo(x, y + u * .12); g.closePath(); g.stroke(); g.fill();
    }
    return c;
  },

  /* ---------- drawing ---------- */
  draw(dt) {
    const g = this.ctx, u = this.u, G = this.game; if (!G) return;
    const h = Math.min(dt, 34) / 1000, now = clock.t, { C } = G.T;
    this.fx.step(dt); this.dim += (this.dimTo - this.dim) * Math.min(1, dt / 90);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height);
    let sx = 0, sy = 0, sr = 0;
    if (this.shake > .002) { const m = this.shake * u * (calm ? .15 : 1); sx = Math.sin(now * .071) * m; sy = Math.cos(now * .083) * m; sr = calm ? 0 : Math.sin(now * .061) * this.shake * .02; this.shake *= Math.exp(-dt / 105); }
    g.translate(this.cv.width / 2 + sx, this.cv.height / 2 + sy); g.rotate(sr); g.translate(-this.cv.width / 2 + this.m, -this.cv.height / 2 + this.m);
    g.drawImage(this.frame, -this.m, -this.m);

    for (const i of G.T.live) {
      const x = (i % C) * u, y = Math.floor(i / C) * u;
      if (this.glass[i]) g.drawImage(sprite('glass' + this.glass[i], u), x, y);
      if (this.glow[i] > .01) { g.globalAlpha = this.glow[i] * .55; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x + u * .035, y + u * .035, u * .93, u * .93, u * .2); g.fill(); g.globalAlpha = 1; this.glow[i] *= Math.exp(-dt / 120); }
    }
    if (this.sel >= 0) this.ringCell(this.sel, '#fff3b0', now); if (this.cursor >= 0) this.ringCell(this.cursor, '#7ff0ff', now);
    if (this.tool) for (const i of G.T.live) if (this.toolFits(i)) { g.globalAlpha = .10 + .07 * Math.sin(now / 170 + i); g.fillStyle = '#ffe37a'; g.beginPath(); g.roundRect((i % C) * u + 2, Math.floor(i / C) * u + 2, u - 4, u - 4, u * .2); g.fill(); g.globalAlpha = 1; }

    // springs: every gem can be pushed around by explosions and squashes when it lands
    const list = [...this.actors.values()], high = [];
    for (const a of list) {
      if (a.ox || a.vx) { a.vx += (-520 * a.ox - 26 * a.vx) * h; a.ox += a.vx * h; if (Math.abs(a.ox) + Math.abs(a.vx) < .002) a.ox = a.vx = 0; }
      if (a.oy || a.vy) { a.vy += (-520 * a.oy - 26 * a.vy) * h; a.oy += a.vy * h; if (Math.abs(a.oy) + Math.abs(a.vy) < .002) a.oy = a.vy = 0; }
      if (a.q || a.vq) { a.vq += (-900 * a.q - 26 * a.vq) * h; a.q = clamp(a.q + a.vq * h, -.3, .3); if (Math.abs(a.q) + Math.abs(a.vq) < .002) a.q = a.vq = 0; }
    }
    g.save(); g.clip(this.clip); for (const a of list) if (a.fall) this.drawGem(g, a, now); g.restore();
    for (const a of list) if (!a.fall) { if (a.z) high.push(a); else this.drawGem(g, a, now); }
    for (const i of G.T.live) {
      const x = (i % C + .5) * u, y = (Math.floor(i / C) + .5) * u, b = this.block[i];
      if (b === GLOOM) this.drawGloom(g, i, x, y, now);
      else if (b) { const s = Math.round(u * 1.06); g.drawImage(sprite('geode' + b, s), Math.round(x - s / 2), Math.round(y - s / 2)); }
      if (this.chain[i]) { const s = Math.round(u * 1.02); g.drawImage(sprite('chain', s), Math.round(x - s / 2), Math.round(y - s / 2)); }
    }
    for (const a of high) this.drawGem(g, a, now);
    if (this.dim > .01) this.drawDim(g);
    this.fx.draw(g, u); this.drawTexts(g, dt, u);

    // the layer above the panels
    this.top.step(dt);
    if (this.top.busy || this.topDirty) { const t = this.tctx; t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, this.tcv.width, this.tcv.height); this.top.draw(t, u); this.topDirty = this.top.busy; }
  },
  ringCell(i, color, now) {
    const g = this.ctx, u = this.u, x = (i % this.game.T.C) * u, y = Math.floor(i / this.game.T.C) * u, p = u * (.02 + .02 * Math.sin(now / 160));
    g.lineWidth = u * .07; g.strokeStyle = color; g.beginPath(); g.roundRect(x + p, y + p, u - 2 * p, u - 2 * p, u * .22); g.stroke();
    g.globalAlpha = .18; g.fillStyle = color; g.fill(); g.globalAlpha = 1;
  },
  drawDim(g) {                          // darkens everything but the lit cells (tutorial, Prism Orb)
    const { u, m } = this; g.save(); g.clip(this.rim); g.fillStyle = `rgba(10,3,38,${this.dim})`; const p = new Path2D(); p.rect(-m, -m, this.cv.width, this.cv.height);
    if (this.spot) for (const i of this.spot) p.roundRect((i % this.game.T.C) * u + 1, Math.floor(i / this.game.T.C) * u + 1, u - 2, u - 2, u * .2);
    g.fill(p, 'evenodd'); g.restore();
    if (this.lit) for (const a of this.lit) if (this.actors.has(a.id)) this.drawGem(g, a, clock.t);
  },
  drawGem(g, a, now) {
    if (a.a <= .01 || a.s <= .01) return;
    const u = this.u, t = now / 1000 + a.seed, px = Math.round(u * GEM); let x = (a.x + a.dx + a.ox + .5) * u, y = (a.y + a.dy + a.oy + .5) * u, sx = a.s * (1 + a.q), sy = a.s * (1 - a.q), r = a.r;
    const name = gemArt(a.color, a.sp), rgb = tint(a.color).rgb;
    g.globalAlpha = a.a;
    if (a.sp) {
      const pulse = .5 + .5 * Math.sin(t * 4.2);
      if (a.sp === SP.LANTERN) { r += Math.sin(t * 2.1) * .07; this.halo(g, x, y + u * .08, '255,176,60', 1.15 + .12 * Math.sin(t * 7.3) * Math.sin(t * 3.1), .55); }
      else if (a.sp === SP.PRISM) { this.halo(g, x, y, `${127 + 127 * Math.sin(t * 2.4) | 0},${127 + 127 * Math.sin(t * 2.4 + 2.1) | 0},${127 + 127 * Math.sin(t * 2.4 + 4.2) | 0}`, 1.5 + .12 * pulse, .8); sx *= 1 + .03 * Math.sin(t * 3); sy *= 1 - .03 * Math.sin(t * 3); }
      else this.halo(g, x, y, rgb, 1.35 + .15 * pulse, a.primed ? .95 : .55);
      if (a.sp === SP.COMET) {           // the firefly hovers and flaps
        y -= u * (.03 + .035 * Math.sin(t * 5)); const w = Math.round(u * .92), f = .66 + .34 * Math.abs(Math.sin(t * (a.fly ? 42 : 17)));
        for (const s of [1, -1]) { g.save(); g.translate(x + s * u * .02 * a.s, y + u * .02); g.rotate(r + s * .16); g.scale(a.s * f, a.s); g.drawImage(sprite(s > 0 ? 'wing' : 'wingR', w), s > 0 ? 0 : -w, -w * .80); g.restore(); }
        sx *= .80; sy *= .80;
      }
      if (a.sp === SP.H) sx *= 1 + .035 * pulse; if (a.sp === SP.V) sy *= 1 + .035 * pulse;
      if (a.sp === SP.BOOM) { const k = a.primed ? 1 + .09 * Math.sin(t * 34) : 1 + .025 * pulse; sx *= k; sy *= k; }
    }
    const still = sx === 1 && sy === 1 && !r, im = sprite(name, still ? px : px * 1.4), f = Math.max(a.f, a.primed ? .35 + .35 * Math.sin(now / 38) : 0);   // moving pictures come from a larger copy, so they stay sharp
    if (still) { g.drawImage(im, Math.round(x - px / 2), Math.round(y - px / 2)); if (f > .01) { g.globalAlpha = a.a * f; g.drawImage(sprite('white' + this.solid(a), px), Math.round(x - px / 2), Math.round(y - px / 2)); } }
    else { g.save(); g.translate(x, y); if (r) g.rotate(r); g.scale(sx, sy); g.drawImage(im, -px / 2, -px / 2, px, px); if (f > .01) { g.globalAlpha = a.a * f; g.drawImage(sprite('white' + this.solid(a), px), -px / 2, -px / 2, px, px); } g.restore(); }
    g.globalAlpha = 1;
  },
  solid(a) { return a.sp === SP.PRISM ? 'orb' : a.sp === SP.LANTERN ? 'lantern' : (a.sp === SP.BOOM ? 'boom' : 'gem') + a.color; },
  halo(g, x, y, rgb, s, al) { s *= this.u; const old = g.globalAlpha; g.globalCompositeOperation = 'lighter'; g.globalAlpha = old * al; g.drawImage(light(rgb.length > 12 || rgb.includes('.') ? rgb : this.near(rgb)), x - s / 2, y - s / 2, s, s); g.globalCompositeOperation = 'source-over'; g.globalAlpha = old; },
  near(rgb) { return rgb.split(',').map(v => Math.round(+v / 24) * 24).join(','); },    // keeps the glow cache small
  drawGloom(g, i, x, y, now) {
    const u = this.u, t = now / 1000 + i * 1.7, s = Math.round(u * 1.12), k = this.born?.[i] ? clamp((now - this.born[i]) / 420, 0, 1) : 1, e = k < 1 ? ease.back(k) : 1;
    g.save(); g.translate(x, y + u * .02); g.scale(e * (1 + .035 * Math.sin(t * 2.6)), e * (1 - .035 * Math.sin(t * 2.6))); g.drawImage(sprite('gloom', s), -s / 2, -s / 2);
    const lx = clamp((this.look.x - x / u) * .012, -.035, .035) * u, ly = clamp((this.look.y - y / u) * .012, -.03, .03) * u, blink = (t * .37 + i * .31) % 1 > .955 ? .12 : 1;
    for (const d of [-1, 1]) { g.fillStyle = '#efe6ff'; g.beginPath(); g.ellipse(d * u * .135, -u * .03, u * .088, u * .105 * blink, 0, 0, 7); g.fill(); if (blink === 1) { g.fillStyle = '#1b0b33'; g.beginPath(); g.arc(d * u * .135 + lx, -u * .02 + ly, u * .046, 0, 7); g.fill(); } }
    g.strokeStyle = '#c9a8ff'; g.lineWidth = u * .028; g.lineCap = 'round'; g.beginPath(); g.moveTo(-u * .07, u * .155); g.quadraticCurveTo(0, u * .12, u * .07, u * .155); g.stroke(); g.restore();
  },

  /* ---------- floating numbers ---------- */
  say(x, y, str, color, size = .42, life = 820) { if (this.texts.length < 40) this.texts.push({ x, y, str: String(str), color, size, life, t: 0 }); },
  drawTexts(g, dt, u) {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const w = this.texts[i]; w.t += dt; if (w.t >= w.life) { this.texts.splice(i, 1); continue; }
      const k = w.t / w.life, s = k < .16 ? ease.back(k / .16) : 1, key = w.str + w.color + w.size; let c = this.words.get(key);
      if (!c) {
        c = document.createElement('canvas'); const px = Math.round(w.size * u), m = c.getContext('2d'); m.font = `700 ${px}px Fredoka, sans-serif`; c.width = Math.ceil(m.measureText(w.str).width + px * .5); c.height = Math.ceil(px * 1.45);
        const q = c.getContext('2d'); q.font = `700 ${px}px Fredoka, sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round'; q.strokeStyle = 'rgba(38,8,84,.92)'; q.lineWidth = px * .24; q.strokeText(w.str, c.width / 2, c.height / 2); q.fillStyle = w.color; q.fillText(w.str, c.width / 2, c.height / 2);
        if (this.words.size > 160) this.words.clear(); this.words.set(key, c);
      }
      g.globalAlpha = k > .65 ? 1 - (k - .65) / .35 : 1; g.drawImage(c, (w.x + .5) * u - c.width * s / 2, (w.y + .5 - .75 * ease.out(k)) * u - c.height * s / 2, c.width * s, c.height * s);
    }
    g.globalAlpha = 1;
  },

  /* ---------- helpers for the choreography ---------- */
  xy(i) { return [this.game.col(i), this.game.row(i)]; },
  push(x, y, power, reach = 3.2) {      // a blast shoves its neighbours
    for (const a of this.actors.values()) { const dx = a.x - x, dy = a.y - y, d = Math.hypot(dx, dy); if (d < .3 || d > reach) continue; const f = power * (1 - d / reach) / d; a.vx += dx * f; a.vy += dy * f; }
  },
  kick(v) { this.shake = Math.min(.16, Math.max(this.shake, v)); },
  fly(name, i, gi, delay = 0) {         // something collected travels up to its goal
    const [x, y] = this.xy(i), [x0, y0] = this.toTop(x, y), to = Hud.goalSpot(gi); if (!to) return;
    const [x1, y1] = this.cssToTop(...to), im = sprite(name, this.u * 1.12), ms = 520 + Math.hypot(x1 - x0, y1 - y0) * 26, bend = (x0 < x1 ? -1 : 1) * rnd(.6, 1.8), me = this; let last = 0;
    Hud.expect(gi);
    this.top.effect(ms, (g, k, u) => {
      const e = ease.io(k), x = lerp(x0, x1, e) + Math.sin(e * Math.PI) * bend, y = lerp(y0, y1, e) - Math.sin(k * Math.PI) * .5, s = (k < .15 ? 1 + k * 1.6 : lerp(1.24, .62, (k - .15) / .85)) * u * .9;
      g.drawImage(im, x * u - s / 2, y * u - s / 2, s, s);
      if (k * ms - last > 45) { last = k * ms; me.top.add({ im: starLight, add: 1, x, y, vx: rnd(-.6, .6), vy: rnd(-.6, .6), s: rnd(.2, .4), life: 320 }); }
    }, delay);
    at(delay + ms, () => { Hud.collect(gi); this.top.sparks(x1, y1, '255,240,180', 4, 2.6, .3, 320); });
  },
  release(a) { this.actors.delete(a.id); },
  burst(a, x, y, big) {
    const t = tint(a.color), kind = this.solid(a);
    this.fx.flash(x + .5, y + .5, t.rgb, big ? .95 : .72, 230, .9); this.fx.shatter(x + .5, y + .5, kind, big ? 6 : 4, big ? 6.5 : 5); this.fx.sparks(x + .5, y + .5, t.rgb, big ? 6 : 3, 4.2, .3, 420);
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
    await tween(150, k => { a.x = lerp(ax, xj, k); a.y = lerp(ay, yj, k); b.x = lerp(bx, xi, k); b.y = lerp(by, yi, k); a.s = 1 + .16 * Math.sin(k * Math.PI); b.s = 1 - .10 * Math.sin(k * Math.PI); }, ease.io);
    a.z = 0; a.x = xj; a.y = yj; b.x = xi; b.y = yi; a.s = b.s = 1;
  },
  async playBad(i, j) {                 // not a match: the gems bump and return
    const a = this.actorAt(i), b = this.actorAt(j), [xi, yi] = this.xy(i), [xj, yj] = this.xy(j); if (!a) return;
    Sound.play('bad'); buzz(18); const [ax, ay] = [a.dx, a.dy]; a.dx = a.dy = 0; if (b) b.dx = b.dy = 0;
    await tween(250, k => { const e = Math.sin(Math.min(1, k * 1.5) * Math.PI) * .42; a.x = xi + ax * (1 - k) + (xj - xi) * e * (1 - Math.min(1, Math.hypot(ax, ay))); a.y = yi + ay * (1 - k) + (yj - yi) * e * (1 - Math.min(1, Math.hypot(ax, ay))); if (b) { b.x = xj - (xj - xi) * e * .5; b.y = yj - (yj - yi) * e * .5; } }, ease.lin);
    a.x = xi; a.y = yi; a.vx = (xi - xj) * 3; a.vy = (yi - yj) * 3; if (b) { b.x = xj; b.y = yj; }
  },
  async playWave(s, thenFall) {
    const goals = new Map(); for (const e of s.ev) if (e.e === 'goal' && e.id) goals.set(e.id, e.g);
    let made = 0; for (const e of s.ev) if (e.e === 'make') made = 1;
    for (const e of s.ev) { const f = this.on[e.e]; if (f) at(e.t, () => f.call(this, e, s, goals)); }
    await wait(s.dur + (made ? 210 : 150) + (thenFall ? 0 : 90));
  },
  async playFall(s) {
    const g = this.game, C = g.T.C, straight = new Map(), end = []; let last = 0;
    for (const p of s.paths) {
      const w = p.way, first = w[1], x0 = p.from < 0 ? first % C : p.from % C, y0 = p.from < 0 ? Math.floor(first / C) - 1 : Math.floor(p.from / C);
      let a = this.actors.get(p.id); if (!a) { a = this.make({ id: p.id, color: p.color, sp: p.sp }, x0, y0); this.actors.set(p.id, a); }
      const col = x0, pure = w.every((v, n) => n % 2 === 0 || v % C === col); if (!straight.has(col)) straight.set(col, rnd(0, 34));
      a.path = { w, x0, y0, d: pure ? straight.get(col) : 17 }; a.fall = 1; a.x = x0; a.y = y0; a.dx = a.dy = 0; end.push(a); last = Math.max(last, fallAt(w[w.length - 2]) + a.path.d);
    }
    let live = end.length;
    await tween(last + 1, (_, k) => {
      const ms = k * (last + 1);
      for (const a of end) {
        if (!a.path) continue; const { w, x0, y0, d } = a.path, u = fallen(Math.max(0, ms - d)); let px = x0, py = y0, done = true;
        for (let n = 0; n < w.length; n += 2) { const tx = w[n + 1] % C, ty = Math.floor(w[n + 1] / C); if (u >= w[n]) { px = tx; py = ty; continue; } const f = clamp(u - w[n] + 1, 0, 1); px = lerp(px, tx, f); py = lerp(py, ty, f); done = false; break; }
        a.x = px; a.y = py;
        if (done) { a.path = null; a.fall = 0; const v = Math.min(1, w[w.length - 2] / 5); a.vq = 3.2 + 3.2 * v; a.vy = -1.2 * v; live--; Sound.play('land', { n: a.x }); }
      }
    }, ease.lin);
    for (const a of end) { a.path = null; a.fall = 0; }
    await wait(55);
  },
  async playSpread({ i, j, id }) {
    const a = this.actors.get(id), [x, y] = this.xy(j), [x0, y0] = this.xy(i); Sound.play('spread');
    this.fx.effect(260, (g, k, u) => { const s = u * .62 * (1 - .2 * k), e = ease.io(k); g.drawImage(sprite('gloom', Math.round(u * .62)), (lerp(x0, x, e) + .5) * u - s / 2, (lerp(y0, y, e) + .5 - Math.sin(k * Math.PI) * .4) * u - s / 2, s, s); });
    await wait(200); if (a) { tween(160, k => { a.s = 1 - k; }).then(() => this.release(a)); }
    this.born = this.born || {}; this.born[j] = clock.t; this.block[j] = GLOOM; this.fx.puff(x + .5, y + .5, '#5b2aa8', 7, .7); Hud.unGoal('gloom'); await wait(260);
  },
  async playShuffle(s) {
    Ui.toast('No moves left. Shuffling!'); Sound.play('shuffle'); const C = this.game.T.C, cx = (C - 1) / 2, cy = (this.game.T.R - 1) / 2, all = [...this.actors.values()].filter(a => a.sp !== SP.LANTERN), from = all.map(a => [a.x, a.y]);
    await tween(420, k => all.forEach((a, n) => { const [x, y] = from[n], q = k * 2.6, c = Math.cos(q), d = Math.sin(q), dx = (x - cx) * (1 - k * .86), dy = (y - cy) * (1 - k * .86); a.x = cx + dx * c - dy * d; a.y = cy + dx * d + dy * c; a.s = 1 - .35 * k; a.r = k * 3; }), ease.in);
    const to = new Map(s.where.map(w => [w.id, w])), mid = new Map(all.map(a => [a.id, [a.x, a.y]]));
    for (const a of all) { const w = to.get(a.id); if (w) { a.color = w.color; a.sp = w.sp; } else this.release(a); }
    for (const w of s.where) if (!this.actors.has(w.id)) { this.actors.set(w.id, this.make(w, cx, cy)); }
    const go = s.where.map(w => [this.actors.get(w.id), w.i % C, Math.floor(w.i / C), ...(mid.get(w.id) || this.xy(w.i))]);
    this.fx.flash(cx + .5, cy + .5, '200,170,255', 2.4, 320);
    await tween(420, k => go.forEach(([a, x, y, mx, my]) => { a.x = lerp(mx, x, k); a.y = lerp(my, y, k); a.s = lerp(.65, 1, k); a.r = 0; }), ease.back);
    go.forEach(([a, x, y]) => { a.x = x; a.y = y; a.s = 1; });
  },
  async dropIn() {                      // the opening: gems rain in, column by column
    const { R, C } = this.game.T, all = [...this.actors.values()], end = all.map(a => [a, a.y, (R - a.y) * 26 + Math.abs(a.x - (C - 1) / 2) * 34 + rnd(24)]); let ticks = 0;
    for (const e of end) { e[0].y -= R + 1.5; e[0].fall = 1; }
    const total = Math.max(...end.map(e => e[2])) + fallAt(R + 1.5);
    await tween(total, (_, k) => { const ms = k * total; for (const e of end) { const [a, y, d] = e; if (!a.fall) continue; const f = fallen(Math.max(0, ms - d)); a.y = Math.min(y, y - R - 1.5 + f); if (a.y >= y) { a.fall = 0; a.vq = 5; if (ticks++ % 3 === 0) Sound.play('land', { n: a.x }); } } }, ease.lin);
    for (const [a, y] of end) { a.y = y; a.fall = 0; }
  },

  /* ---------- what each event looks and sounds like ---------- */
  on: {
    match(e, s) {
      for (const i of e.cells) this.glow[i] = 1;
      Sound.play('match', { chain: s.chain, n: e.n }); buzz(s.chain > 2 ? 14 : 8);
    },
    pts(e, s) {
      Hud.score(e.n); if (e.small) return;
      const [x, y] = this.xy(e.i), t = tint(e.color ?? -1), late = e.big && s.ev.some(v => v.e === 'fuse' || v.e === 'nova' || v.e === 'prism') ? 560 : 0; at(late, () => this.say(x, y, e.n, e.big ? '#fff3a8' : t.b, e.big ? .62 : .46, e.big ? 1000 : 820));
    },
    goal(e) { if (e.id) return; const n = { glass: 'glass1', geode: 'geode1', gloom: 'gloom', chain: 'chain' }[e.k]; if (n) this.fly(n, e.i, e.g, 60); else { Hud.expect(e.g); at(260, () => Hud.collect(e.g)); } },
    pop(e, s, goals) {
      const a = this.actors.get(e.id), [x, y] = this.xy(e.i); if (!a) return; this.release(a); this.glow[e.i] = Math.max(this.glow[e.i], .7);
      const gi = goals.get(e.id); if (gi !== undefined) this.fly('gem' + a.color, e.i, gi, rnd(0, 90));
      if (e.to >= 0 && e.to !== e.i) {   // drawn into the new special gem
        const [tx, ty] = this.xy(e.to), im = { ...a, z: 1 }; this.fx.effect(150, (g, k) => { im.x = lerp(x, tx, ease.in(k)); im.y = lerp(y, ty, ease.in(k)); im.s = 1 - .45 * k; im.f = k * .8; this.drawGem(g, im, clock.t); });
        return;
      }
      const im = { ...a, dx: 0, dy: 0 }; if (gi === undefined) this.fx.effect(110, (g, k) => { im.s = 1 + .22 * Math.sin(k * 2.2); im.f = k; im.a = 1 - k * k * .7; this.drawGem(g, im, clock.t); });
      at(gi === undefined ? 70 : 0, () => this.burst(a, x, y, e.how === 1 || e.how === 3)); if (e.how) Sound.play('pop', { k: e.i });
    },
    make(e) {
      const [x, y] = this.xy(e.i), a = this.make({ id: e.id, color: e.color, sp: e.sp }, x, y); a.s = 0; a.z = 1; a.primed = e.primed || 0; this.actors.set(e.id, a); const rgb = tint(e.from ?? e.color).rgb;
      at(e.primed ? 0 : 120, () => { Sound.play('make', { sp: e.sp }); this.fx.flash(x + .5, y + .5, rgb, 1.5, 340); this.fx.ring(x + .5, y + .5, rgb, .2, 1.25, 420); this.fx.sparks(x + .5, y + .5, rgb, 9, 5.2, .4, 560); a.f = 1; tween(420, k => { a.s = .3 + .7 * k; }, ease.elastic).then(() => { a.z = 0; a.s = 1; }); tween(260, k => { a.f = 1 - k; }); this.push(x, y, 3.2, 2.2); });
    },
    arm(e) { const a = this.actors.get(e.id), [x, y] = this.xy(e.i); if (!a) return; a.sp = e.sp; a.f = 1; tween(240, k => { a.f = 1 - k; a.s = 1 + .35 * Math.sin(k * Math.PI); }); this.fx.sparks(x + .5, y + .5, tint(a.color).rgb, 5, 4, .34, 380); },
    spend(e) {                          // finale: a spare move shoots out of the counter
      const a = this.actors.get(e.id), [x, y] = this.xy(e.i), [x1, y1] = this.toTop(x, y), [x0, y0] = this.cssToTop(...Hud.movesSpot()), rgb = tint(e.color).rgb; Hud.spend(e.use); Sound.play('spend', { k: e.i });
      this.top.effect(230, (g, k, u) => { const q = ease.in(k), hx = lerp(x0, x1, q), hy = lerp(y0, y1, q), r = u * 1.3; g.globalCompositeOperation = 'lighter'; g.drawImage(light('255,226,130'), hx * u - r / 2, hy * u - r / 2, r, r); this.top.add({ im: starLight, add: 1, x: hx, y: hy, s: .5, life: 300, r: rnd(1.5) }); });
      at(230, () => { if (a) { a.sp = e.sp; a.f = 1; tween(260, k => { a.f = 1 - k; a.s = 1 + .4 * Math.sin(k * Math.PI); }); } this.fx.ring(x + .5, y + .5, rgb, .2, 1, 300); });
    },
    prime(e) { const a = this.actors.get(e.id); if (a) a.primed = 1; },
    beam(e) {
      const { R, C } = this.game.T, x = e.i !== undefined ? this.xy(e.i)[0] : e.c, y = e.i !== undefined ? this.xy(e.i)[1] : e.r;
      this.fx.beam(x + .5, y + .5, e.dir, -.35, (e.dir === 'h' ? C : R) + .35, tint(e.color).rgb, e.mega); this.fx.flash(x + .5, y + .5, tint(e.color).rgb, e.mega ? 2 : 1.3, 300); this.kick(e.mega ? .11 : .055); Sound.play('line', { mega: e.mega }); buzz(e.mega ? 40 : 18);
    },
    boom(e) {
      const [x, y] = this.xy(e.i), rgb = tint(e.color).rgb, r = e.rad + .5; clock.hold = Math.max(clock.hold, calm ? 0 : e.rad > 1 ? 85 : 45);
      this.fx.flash(x + .5, y + .5, '255,244,214', r * 1.5, 300); this.fx.flash(x + .5, y + .5, rgb, r * 2.1, 420, .8); this.fx.ring(x + .5, y + .5, rgb, .3, r * 1.55, 460); this.fx.ring(x + .5, y + .5, '255,220,150', .1, r * 1.1, 330, .7); this.fx.sparks(x + .5, y + .5, rgb, 12, 5 * r, .5, 620);
      this.push(x, y, 10 * e.rad, e.rad + 3); this.kick(e.rad > 1 ? .15 : .10); Sound.play('boom', { big: e.rad > 1 }); buzz(e.rad > 1 ? 70 : 38);
    },
    prism(e) {
      const [x, y] = this.xy(e.i); this.dimTo = .42; at(170 + e.n * 48 + 120, () => { this.dimTo = 0; }); Sound.play('prism', { n: e.n });
      const orb = this.make({ id: -1, color: -1, sp: SP.PRISM }, x, y), ms = 190 + e.n * 48 + 160; this.fx.effect(ms, (g, k, u) => { orb.s = (k > .9 ? (1 - k) * 10 : 1) * (1.15 + .12 * Math.sin(k * ms * .03)); orb.r = k * ms * .012; this.drawGem(g, orb, clock.t); });
      for (let n = 0; n < 5; n++) at(n * 60, () => this.fx.ring(x + .5, y + .5, tint(n).rgb, 1.5, .2, 280, .6));
    },
    zap(e) {
      const [x0, y0] = this.xy(e.i), [x, y] = this.xy(e.to), a = this.actors.get(e.id), rgb = tint(e.color).rgb; this.fx.bolt(x0 + .5, y0 + .5, x + .5, y + .5, rgb); this.fx.flash(x + .5, y + .5, rgb, .85, 240); Sound.play('zap', { k: e.k });
      if (a) { a.f = 1; tween(90, k => { a.s = 1 + .18 * k; }); tween(300, k => { a.f = 1 - k; a.s = 1.18 - .18 * k; }, ease.lin, 120); }
    },
    launch(e) { const [x, y] = this.xy(e.i); this.fx.ring(x + .5, y + .5, tint(e.color).rgb, .2, 1.3, 300); },
    comet(e) {                          // a firefly sets off
      const [x0, y0] = this.xy(e.i), [x1, y1] = this.xy(e.to), rgb = tint(e.color).rgb, a = this.make({ id: -2, color: e.color, sp: e.carry && e.carry !== SP.COMET ? e.carry : SP.COMET }, x0, y0), side = rnd() < .5 ? -1 : 1, L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L, arc = side * (1.1 + L * .16); a.fly = 1; let last = 0; Sound.play('fly');
      this.fx.effect(e.dur, (g, k) => {
        const q = ease.io(k), w = Math.sin(q * Math.PI) * arc; a.x = lerp(x0, x1, q) + nx * w; a.y = lerp(y0, y1, q) + ny * w - .4 * Math.sin(k * Math.PI); a.s = 1 + .35 * Math.sin(k * Math.PI); a.r = Math.sin(k * 14) * .16; this.drawGem(g, a, clock.t);
        const t = k * e.dur; if (t - last > 22) { last = t; this.fx.add({ im: starLight, add: 1, x: a.x + .5, y: a.y + .5, vx: rnd(-.8, .8), vy: rnd(-.8, .8), s: rnd(.25, .5), life: 420 }); this.fx.add({ im: light(rgb), add: 1, x: a.x + .5, y: a.y + .5, s: .7, life: 260, a: .6 }); }
      });
      this.fx.effect(e.dur, (g, k, u) => { const s = u * (.62 + .1 * Math.sin(k * 30)); g.globalAlpha = .8; g.strokeStyle = `rgba(${rgb},.95)`; g.lineWidth = u * .05; g.setLineDash([u * .14, u * .11]); g.lineDashOffset = -k * u * 2; g.beginPath(); g.arc((x1 + .5) * u, (y1 + .5) * u, s * .72, 0, 7); g.stroke(); });
    },
    impact(e) { const [x, y] = this.xy(e.i), rgb = tint(e.color).rgb; this.fx.flash(x + .5, y + .5, rgb, 1.3, 280); this.fx.ring(x + .5, y + .5, rgb, .2, 1.1, 320); this.fx.sparks(x + .5, y + .5, rgb, 8, 5, .4); this.push(x, y, 3.5, 2.2); this.kick(.03); Sound.play('impact'); },
    glass(e) { const [x, y] = this.xy(e.i); this.glass[e.i] = e.left; this.fx.shatter(x + .5, y + .5, 'glass2', e.left ? 3 : 6, 4.6, .46); if (!e.left) this.fx.sparks(x + .5, y + .5, '170,225,255', 5, 4, .36); Sound.play(e.left ? 'crack' : 'glass', { k: e.i }); },
    geode(e) { const [x, y] = this.xy(e.i); this.block[e.i] = e.left; this.fx.shatter(x + .5, y + .5, e.left ? 'geode3' : 'geode1', e.left ? 4 : 7, 5, .5); this.fx.puff(x + .5, y + .5, '#8f88ad', e.left ? 3 : 6, .7); if (!e.left) this.fx.sparks(x + .5, y + .5, '220,120,255', 9, 5.5, .42); this.kick(.022); Sound.play('rock', { left: e.left }); },
    gloom(e) { const [x, y] = this.xy(e.i); this.block[e.i] = 0; if (this.born) delete this.born[e.i]; this.fx.puff(x + .5, y + .5, '#6a34c2', 10, .85, 2.6); this.fx.sparks(x + .5, y + .5, '190,130,255', 7, 4.6, .36); Sound.play('gloom'); },
    chain(e) { const [x, y] = this.xy(e.i); this.chain[e.i] = e.left; this.fx.shatter(x + .5, y + .5, 'chain', 6, 5.4, .55); this.fx.flash(x + .5, y + .5, '225,232,255', .9, 240); const a = this.actorAt(e.i); if (a) a.vq = 6; Sound.play('chain'); },
    home(e) { const a = this.actors.get(e.id), [x, y] = this.xy(e.i); if (a) this.release(a); this.fx.ring(x + .5, y + .5, '255,190,80', .2, 1.7, 480); this.fx.sparks(x + .5, y + .5, '255,200,90', 14, 6, .5, 700); Sound.play('lantern'); const q = Hud.goalIndex('lantern'); if (q >= 0) this.fly('lantern', e.i, q); },
    fuse(e) { const [x, y] = this.xy(e.i), rgb = tint(e.color).rgb; clock.hold = Math.max(clock.hold, calm ? 0 : 60); this.fx.flash(x + .5, y + .5, '255,255,255', 2.2, 320); for (let n = 0; n < 3; n++) this.fx.ring(x + .5, y + .5, rgb, 2.4 - n * .3, .2, 240 + n * 60, .8); this.fx.sparks(x + .5, y + .5, rgb, 14, 7, .5, 620); Sound.play('fuse', { kind: e.kind }); buzz(30); if (e.kind === 'mega') { const a = this.make({ id: -3, color: e.color, sp: SP.H }, x, y); this.fx.effect(430, (g, k) => { a.s = 1 + 1.7 * ease.back(Math.min(1, k * 1.6)); a.r = Math.sin(k * 40) * .06; a.f = k > .8 ? (k - .8) * 5 : 0; this.drawGem(g, a, clock.t); }); } },
    nova(e) {                           // two Prism Orbs: the whole board goes
      const [x, y] = this.xy(e.i), max = Math.hypot(this.game.T.R, this.game.T.C); clock.hold = calm ? 0 : 120; this.dimTo = .5; at(400, () => { this.dimTo = 0; }); Sound.play('nova'); buzz([30, 40, 90]);
      const a = this.make({ id: -4, color: -1, sp: SP.PRISM }, x, y); this.fx.effect(420, (g, k) => { a.s = 1 + 2.2 * ease.in(k); a.r = k * 9; a.f = k * k; this.drawGem(g, a, clock.t); });
      for (let n = 0; n < 6; n++) at(420 + n * 70, () => { this.fx.ring(x + .5, y + .5, tint(n).rgb, .3, max, 820, .95); this.kick(.14); }); at(420, () => this.fx.flash(x + .5, y + .5, '255,255,255', max * .8, 520));
    },
    smash(e) { const [x, y] = this.xy(e.i); this.fx.flash(x + .5, y + .5, '255,236,190', 1.5, 280); this.fx.ring(x + .5, y + .5, '255,220,150', .2, 1.5, 340); this.kick(.07); this.push(x, y, 5, 2.4); Sound.play('smash'); buzz(35); },
    turn(e) { const a = this.actors.get(e.id), [x, y] = this.xy(e.i); if (a) this.release(a); const o = this.make({ id: e.nid, color: -1, sp: SP.PRISM }, x, y); this.actors.set(e.nid, o); o.f = 1; tween(500, k => { o.s = .4 + .6 * k; o.f = 1 - Math.min(1, k); }, ease.elastic); for (let n = 0; n < 6; n++) at(n * 40, () => this.fx.ring(x + .5, y + .5, tint(n).rgb, .2, 1.6, 420, .7)); this.fx.sparks(x + .5, y + .5, '255,255,255', 14, 6, .5, 640); Sound.play('make', { sp: SP.PRISM }); },
  },

  /* ---------- touch, mouse and keyboard ---------- */
  cellAt(ev) {
    const b = this.cv.getBoundingClientRect(), x = (ev.clientX - b.left) / this.cell - this.m / this.u, y = (ev.clientY - b.top) / this.cell - this.m / this.u; this.look.x = x; this.look.y = y;
    return { x, y, i: this.game ? this.game.at(Math.floor(y), Math.floor(x)) : -1 };
  },
  can(i) { return i >= 0 && this.game.canGrab(i); },
  ready() { return this.game && !this.locked && this.game.status === 'play'; },
  bindInput() {
    const cv = this.cv; let d = null;
    const drop = () => { if (d?.a) { const a = d.a, x = a.dx, y = a.dy; a.dx = a.dy = 0; a.ox += x; a.oy += y; a.z = 0; a.s = 1; } if (d?.b) { d.b.ox += d.b.dx; d.b.oy += d.b.dy; d.b.dx = d.b.dy = 0; } d = null; };
    cv.addEventListener('pointerdown', ev => {
      if (Flow.tapAnywhere()) return; const p = this.cellAt(ev); if (!this.ready() || p.i < 0 || (d && d.id !== ev.pointerId)) return;
      Flow.touched(); this.cursor = -1; try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
      if (this.tool) { Flow.useTool(p.i, null); d = this.tool === 'swap' ? { id: ev.pointerId, i: p.i, x: p.x, y: p.y, tool: 1 } : null; return; }
      const a = !this.busy && this.can(p.i) ? this.actorAt(p.i) : null; d = { id: ev.pointerId, i: p.i, x: p.x, y: p.y, a }; if (a) { a.z = 1; a.s = 1.08; Sound.play('pick'); }
    });
    cv.addEventListener('pointermove', ev => {
      const p = this.cellAt(ev); if (!d || d.id !== ev.pointerId) return; const dx = p.x - d.x, dy = p.y - d.y, h = Math.abs(dx) > Math.abs(dy), v = h ? dx : dy, j = this.neighbour(d.i, h ? Math.sign(dx) : 0, h ? 0 : Math.sign(dy));
      if (d.b) { d.b.dx = d.b.dy = 0; d.b = null; }
      if (d.a) { const w = clamp(v, -.5, .5) * (j >= 0 && this.can(j) ? 1 : .18); d.a.dx = h ? w : 0; d.a.dy = h ? 0 : w; if (j >= 0 && this.can(j) && !this.busy) { d.b = this.actorAt(j); if (d.b) { d.b.dx = h ? -w * .5 : 0; d.b.dy = h ? 0 : -w * .5; } } }
      if (Math.abs(v) > .40) { const i = d.i, a = d.a, t = d.tool; if (a) { a.z = 0; a.s = 1; } d = null; if (j >= 0) { this.sel = -1; if (t) Flow.useTool(i, j); else Flow.swap(i, j); } else drop(); }
    });
    const up = ev => {
      if (!d || d.id !== ev.pointerId) return; const p = this.cellAt(ev), { i, tool } = d, dx = p.x - d.x, dy = p.y - d.y, h = Math.abs(dx) > Math.abs(dy), v = h ? dx : dy, a = d.a;
      if (ev.type === 'pointerup' && Math.abs(v) > .2) { const j = this.neighbour(i, h ? Math.sign(dx) : 0, h ? 0 : Math.sign(dy)); if (j >= 0) { if (a) { a.z = 0; a.s = 1; } d = null; this.sel = -1; if (tool) Flow.useTool(i, j); else Flow.swap(i, j); return; } }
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
    const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y); tween(900, k => { const w = Math.sin(k * Math.PI * 4) * .10 * (1 - k); a.ox = dx * Math.abs(w); a.oy = dy * Math.abs(w); b.ox = -dx * Math.abs(w); b.oy = -dy * Math.abs(w); a.f = b.f = Math.abs(w) * 3; }, ease.lin).then(() => { a.f = b.f = 0; });
  },
};
function buzz(ms) { if (Save.set.buzz && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }
