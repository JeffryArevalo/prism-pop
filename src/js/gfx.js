/* ============================================================
   GRAPHICS CORE
   Sprites, the game clock, particles and light effects.
   Positions on the board are in cells (x = column, y = row).
   ============================================================ */
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = a => a[Math.floor(Math.random() * a.length)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;   // less shaking and flashing

if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = Path2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(typeof r === 'number' ? r : r[0], w / 2, h / 2);
    this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
  };
}

/* ---------- colours used by effects (match the rendered gems): b for numbers, c for light, s for splinters ---------- */
const hue = (r, g, b) => [r / 255, g / 255, b / 255];
const TINT = [
  { b: hue(255, 154, 148), c: hue(255, 54, 76), s: hue(255, 40, 62) }, { b: hue(255, 194, 122), c: hue(255, 130, 30), s: hue(255, 126, 24) },
  { b: hue(255, 240, 160), c: hue(255, 206, 50), s: hue(255, 204, 32) }, { b: hue(182, 255, 154), c: hue(60, 235, 100), s: hue(54, 220, 84) },
  { b: hue(160, 228, 255), c: hue(60, 160, 255), s: hue(52, 146, 255) }, { b: hue(236, 176, 255), c: hue(190, 90, 255), s: hue(186, 84, 255) },
];
const WHITE = { b: hue(255, 246, 216), c: [1, 1, 1], s: [1, 1, 1] }, tint = c => TINT[c] || WHITE;
const SUN = hue(255, 226, 140), CREAM = hue(255, 244, 214), ICE = hue(170, 225, 255), NIGHT = hue(190, 130, 255), STONE = hue(176, 168, 214), STEEL = hue(214, 222, 255);

/* ---------- easing ---------- */
const ease = {
  lin: t => t, in: t => t * t, in3: t => t * t * t, out: t => 1 - (1 - t) * (1 - t), out3: t => 1 - Math.pow(1 - t, 3),
  io: t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), sine: t => .5 - .5 * Math.cos(Math.PI * t),
  back: t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  elastic: t => (t === 0 || t === 1 ? t : Math.pow(2, -9 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI / 3)) + 1),
};

/* ---------- the clock: everything on screen runs on it, so the game can pause, slow down or fast-forward ---------- */
const clock = { t: 0, scale: 1, paused: false, real: 0 };
let agenda = [], tweens = [];
function at(ms, fn) { const t = clock.t + ms; let i = agenda.length; while (i > 0 && agenda[i - 1].t > t) i--; agenda.splice(i, 0, { t, fn }); }
const wait = ms => new Promise(r => (ms <= 0 ? r() : at(ms, r)));
function tween(ms, fn, e = ease.out, delay = 0) {
  return new Promise(res => tweens.push({ t0: clock.t + delay, ms: Math.max(1, ms), fn, e, res }));
}
function stepClock(realDt) {
  clock.real += realDt;
  if (clock.paused) return 0;
  const dt = Math.min(realDt, 50) * clock.scale, end = clock.t + dt;
  while (agenda.length && agenda[0].t <= end) { const a = agenda.shift(); clock.t = Math.max(clock.t, a.t); a.fn(); }
  clock.t = end;
  for (let i = 0; i < tweens.length; i++) {
    const w = tweens[i]; if (clock.t < w.t0) continue;
    const k = Math.min(1, (clock.t - w.t0) / w.ms); w.fn(w.e(k), k);
    if (k >= 1) { tweens.splice(i--, 1); w.res(); }
  }
  return dt;
}
function clearClock() { agenda = []; tweens = []; clock.scale = 1; }

/* ---------- artwork ---------- */
const IMG = {};                        // decoded artwork, by name
function loadArt() {
  return Promise.all(Object.entries(ART).filter(([k]) => !/^(world|word|logo)/.test(k)).map(([k, src]) => new Promise(res => {
    const im = new Image(); im.onload = im.onerror = () => res(); im.src = src; IMG[k] = im;
  })));
}
const DEEP = ['#5a0010', '#7a2600', '#7a4300', '#00401a', '#001a70', '#2c0060'];         // behind the arrow of a Line Blaster
function put(g, name, x, y, s) {       // draws a piece, or a piece made of several, into any canvas; s: size of the square
  const k = name[5];
  if (/^line[hv]\d$/.test(name)) {
    const a = IMG['arrow' + name[4]], w = s * .885, o = x + (s - w) / 2, p = y + (s - w) / 2; g.drawImage(IMG['gem' + k], x, y, s, s);
    g.save(); g.shadowColor = DEEP[k]; g.shadowBlur = s * .05; g.drawImage(a, o, p, w, w); g.drawImage(a, o, p, w, w); g.shadowBlur = s * .012; g.drawImage(a, o, p, w, w); g.restore();
  } else if (/^shade/.test(name)) { g.save(); g.shadowColor = '#0a0226'; g.shadowBlur = s * .085; g.shadowOffsetX = 9999; g.drawImage(IMG[name.slice(5)], x - 9999, y, s, s); g.restore(); }
  else if (name === 'gloom') { g.drawImage(IMG.gloom, x, y, s, s); g.strokeStyle = '#c9a8ff'; g.lineWidth = s * .025; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + s * .4375, y + s * .638); g.quadraticCurveTo(x + s * .5, y + s * .607, x + s * .5625, y + s * .638); g.stroke(); }
  else if (name === 'aim') { g.strokeStyle = '#fff'; g.lineWidth = s * .055; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x + s / 2, y + s / 2, s * .44, i * .698, i * .698 + .40); g.stroke(); } }
  else if (IMG[name]) g.drawImage(IMG[name], x, y, s, s);
}
const ARTS = []; for (let c = 0; c < 6; c++) ARTS.push({ 0: 'gem' + c, h: 'lineh' + c, v: 'linev' + c, b: 'boom' + c });
const gemArt = (c, sp) => (sp === SP.PRISM ? 'orb' : sp === SP.LANTERN ? 'lantern' : ARTS[c][sp === SP.H ? 'h' : sp === SP.V ? 'v' : sp === SP.BOOM ? 'b' : 0]);

/* ---------- the picture sheet: everything the board needs, at double, exact and half size ----------
   In rest a gem uses the exact size, dot for dot. Enlarged or moving it blends into the double size, so it never turns soft. */
const SIZE = { glass1: 1, glass2: 1, chain: 1.02, geode1: 1.06, geode2: 1.06, geode3: 1.06, gloom: 1.12, wing: .92, hammer: 2.3, aim: 1, star: .8 };          // in cells; gems and everything else: GEM
const Sheet = {
  at: {}, glyph: {},
  build(u, extra, max) {
    const list = [], pairs = []; for (let c = 0; c < 6; c++) pairs.push('gem' + c); for (let c = 0; c < 6; c++) list.push('lineh' + c, 'linev' + c, 'boom' + c); list.push('orb', 'wing', 'aim', ...extra); const small = [...pairs.map(n => 'shade' + n), 'shadeorb', ...[0, 1, 2, 3, 4].map(k => 'shard' + k)];
    const dots = n => { const s = (SIZE[n] || GEM) * u; return u + 2 * Math.round((s - u) / 2); }, S = (n, k) => Math.min(384, Math.ceil(dots(n) * k / 4) * 4); let W, H, spots, k = 2.25;
    do { k -= .25; W = Math.min(max, 2048); let x = 4, y = 4, row = 0; spots = new Map(); const seat = (key, w, h) => { if (x + w + 8 > W) { x = 4; y += row + 8; row = 0; } spots.set(key, [x, y, w, h]); x += w + 8; row = Math.max(row, h); };
      for (const n of pairs) seat(n, S(n, k) * 2 + 8, S(n, k)); for (const n of list) seat(n, S(n, k), S(n, k)); for (const n of small) seat(n, Math.ceil(u * k / 8) * 4 + 8, Math.ceil(u * k / 8) * 4 + 8);
      const px = this.px = Math.round(u * .62), m = document.createElement('canvas').getContext('2d'); m.font = `700 ${100}px Fredoka, sans-serif`; for (const ch of '0123456789+,') { const w = m.measureText(ch).width / 100; this.glyph[ch] = w; seat('#' + ch, Math.ceil((w + .34) * px * k / 4) * 4, Math.ceil(px * 1.36 * k / 4) * 4); }
      H = Math.ceil((y + row + 4) / 4) * 4;
    } while (H > max && k > 1);
    const levels = [1, .5, .25].map(q => {
      const c = document.createElement('canvas'); c.width = W * q; c.height = H * q; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      for (const [n, [x, y, w, h]] of spots) {
        if (n[0] === '#') { const px = this.px * k * q; g.font = `700 ${px}px Fredoka, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#26085a'; g.lineWidth = px * .25; const cx = (x + w / 2) * q, cy = (y + h / 2) * q; g.strokeText(n[1], cx, cy); g.fillStyle = '#fff'; g.fillText(n[1], cx, cy); }
        else if (n[0] === 's' && n !== 'star') { const p = n[2] === 'a' && n[3] === 'd' ? w * .12 : 0; put(g, n, (x + p) * q, (y + p) * q, (w - 2 * p) * q); }
        else { put(g, n, x * q, y * q, h * q); if (/^gem/.test(n)) put(g, n + 'b', (x + h + 8) * q, y * q, h * q); }
      }
      return c;
    });
    this.at = {}; for (const [n, [x, y, w, h]] of spots) { const s = n[0] === '#' ? h / k : n[0] === 's' && n !== 'star' ? (n[3] === 'd' ? GEM * u / .76 : u * .62) : dots(n); this.at[n] = { u0: x / W, v0: y / H, u1: (x + (/^gem/.test(n) ? h : w)) / W, v1: (y + h) / H, w: (n[0] === '#' ? w / k : s) / 2, h: s / 2 }; }
    this.step = (S('gem0', k) + 8) / W; return levels;
  },
};

/* ---------- the list of tiles for this frame; positions in cells, seen from the top left corner of the board ---------- */
const L = {
  f: new Float32Array(TILE * 1600), n: 1, u: 1, ox: 0, oy: 0,
  begin(head) { this.n = 1; this.f.set(head); },
  tile(x, y, hw, hh, u0, v0, u1, v1, c, a, turn, kind, p, q, add, ex) {
    let f = this.f; if ((this.n + 1) * TILE > f.length) { f = new Float32Array(this.f.length * 2); f.set(this.f); this.f = f; } let i = this.n++ * TILE;
    f[i++] = x; f[i++] = y; f[i++] = hw; f[i++] = hh; f[i++] = u0; f[i++] = v0; f[i++] = u1; f[i++] = v1; f[i++] = c[0]; f[i++] = c[1]; f[i++] = c[2]; f[i++] = a; f[i++] = turn; f[i++] = kind; f[i++] = p; f[i++] = q; f[i++] = add; f[i] = ex;
  },
  pic(name, x, y, sx = 1, sy = sx, turn = 0, a = 1, flash = 0, other = 0, c = WHITE.c, ex = 0, add = 0) {
    const s = Sheet.at[name]; if (!s || a < .004) return; const flip = sx < 0; this.tile(this.ox + x * this.u, this.oy + y * this.u, s.w * Math.abs(sx), s.h * sy, flip ? s.u1 : s.u0, s.v0, flip ? s.u0 : s.u1, s.v1, c, a, turn, PIC, flash, other, add, ex);
  },
  /* add: 1 = pure light (many of them end up white), towards 0 it also covers what is behind and keeps its color */
  light(kind, x, y, r, c, a, p = 1, turn = 0, add = 1) { if (a < .004) return; r *= this.u; this.tile(this.ox + x * this.u, this.oy + y * this.u, r, r, 0, 0, 0, 0, c, a, turn, kind, p, 0, add, 0); },
  glow(x, y, r, c, a = 1, heart = 1, add = 1) { this.light(GLOW, x, y, r, c, a, heart, 0, add); },
  puff(x, y, r, c, a) { r *= this.u; this.tile(this.ox + x * this.u, this.oy + y * this.u, r, r, 0, 0, 0, 0, c, a, 0, GLOW, 0, 0, 0, 0); },
  ring(x, y, r, c, a = 1, thick = .3) { this.light(RING, x, y, r, c, a, thick, 0, .6); },
  star(x, y, r, c, a = 1, turn = 0) { this.light(STAR, x, y, r, c, a, 0, turn); },
  line(x0, y0, x1, y1, w, c, a = 1, heart = 1) { const u = this.u, dx = (x1 - x0) * u, dy = (y1 - y0) * u; this.tile(this.ox + (x0 + x1) / 2 * u, this.oy + (y0 + y1) / 2 * u, Math.hypot(dx, dy) / 2 + w * u, w * u, 0, 0, 0, 0, c, a, Math.atan2(dy, dx), LINE, heart, 0, 1, 0); },
  beam(x, y, len, w, c, a, turn, time, seed) { const u = this.u; this.tile(this.ox + x * u, this.oy + y * u, len * u, w * u, 0, 0, 0, 0, c, a, turn, BEAM, time, len / w, .45, seed); },
  box(x, y, w, h, r, c, a = 1, line = 0, soft = 1, add = 0) { const u = this.u; this.tile(this.ox + x * u, this.oy + y * u, w * u / 2, h * u / 2, 0, 0, 0, 0, c, a, 0, BOX, r * u, line * u, add, soft); },
  text(str, x, y, size, c, a, pop) {
    const k = size / .62 * pop, w = [...str].map(ch => (Sheet.glyph[ch] || 0) * size * pop * .96); let at = x - w.reduce((p, q) => p + q, 0) / 2; [...str].forEach((ch, i) => { this.pic('#' + ch, at + w[i] / 2, y, k, k, 0, a, 0, 0, c); at += w[i]; });
  },
};

/* ---------- particles: one list per layer ---------- */
const MAXP = calm ? 160 : 460;
class Fx {
  constructor() { this.p = []; this.e = []; }          // p: particles, e: larger effects with their own draw()
  clear() { this.p.length = 0; this.e.length = 0; }
  get busy() { return this.p.length > 0 || this.e.length > 0; }
  add(o) { if (this.p.length < MAXP) this.p.push({ k: 'star', x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, r: 0, vr: 0, s: .2, s1: 0, life: 500, t: 0, a: 1, c: WHITE.c, n: 0, ...o }); }
  effect(ms, draw, delay = 0) { this.e.push({ t: -delay, ms, draw }); }
  sparks(x, y, c, n = 8, sp = 5, size = .34, life = 520) {
    for (let i = 0; i < n; i++) { const a = rnd(6.283), v = rnd(.35, 1) * sp; this.add({ k: i % 3 ? 'star' : 'streak', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 3, drag: 3.4, s: size * rnd(.5, 1.05), life: life * rnd(.65, 1.25), r: rnd(1.5), vr: rnd(-2, 2), c }); }
  }
  shatter(x, y, c, n = 5, sp = 5.5, size = .42) {       // crystal splinters
    for (let i = 0; i < n; i++) { const a = (i + rnd(.8)) / n * 6.283, v = rnd(.5, 1) * sp; this.add({ k: 'shard', n: Math.floor(rnd(5)), x: x + Math.cos(a) * .16, y: y + Math.sin(a) * .16, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2.4, g: 17, drag: .6, s: size * rnd(.55, 1.05), s1: size * .3, life: rnd(520, 860), r: rnd(6), vr: rnd(-9, 9), c }); }
  }
  puff(x, y, c, n = 6, size = .7, sp = 1.8) { for (let i = 0; i < n; i++) { const a = rnd(6.283); this.add({ k: 'puff', c, x, y, vx: Math.cos(a) * sp * rnd(.3, 1), vy: Math.sin(a) * sp * rnd(.3, 1) - .6, drag: 2.6, s: size * rnd(.5, .9), s1: size * 1.5, life: rnd(420, 800), a: .55 }); } }
  ring(x, y, c, r0, r1, ms = 420, a = .95, thick = .34) { this.effect(ms, k => { const q = 1 - k; L.ring(x, y, lerp(r0, r1, ease.out3(k)), c, a * q * q, lerp(thick, thick * .45, k)); }); }
  flash(x, y, c, r, ms = 280, a = 1) { this.effect(ms, k => { const q = 1 - k; L.glow(x, y, r * (1 + .3 * ease.out(k)), c, a * q * q, .55, .45); }); }
  step(dt) {
    const h = dt / 1000;
    for (let i = this.p.length - 1; i >= 0; i--) {
      const p = this.p[i]; p.t += dt; if (p.t >= p.life) { const z = this.p.pop(); if (i < this.p.length) this.p[i] = z; continue; }
      if (p.t < 0) continue;
      if (p.drag) { const d = Math.exp(-p.drag * h); p.vx *= d; p.vy *= d; }
      p.vy += p.g * h; p.x += p.vx * h; p.y += p.vy * h; p.r += p.vr * h;
    }
    for (let i = this.e.length - 1; i >= 0; i--) { const e = this.e[i]; e.t += dt; if (e.t >= e.ms) this.e.splice(i, 1); }
  }
  draw() {
    for (const p of this.p) if (p.k === 'puff' && p.t >= 0) { const k = p.t / p.life; L.puff(p.x, p.y, lerp(p.s, p.s1, ease.out(k)) / 2, p.c, p.a * (1 - k) * Math.min(1, k * 8)); }
    for (const e of this.e) if (e.t >= 0) e.draw(e.t / e.ms);
    for (const p of this.p) {
      if (p.t < 0 || p.k === 'puff') continue; const k = p.t / p.life, a = p.a * Math.min(1, (1 - k) * 2.6);
      if (p.k === 'shard') { const s = lerp(p.s, p.s1, k * k) / .62; L.pic('shard' + p.n, p.x, p.y, s * Math.cos(p.t * .007 + p.n), s, p.r, a, Math.max(0, .5 - k * 2), 0, p.c, 2); }
      else if (p.k === 'streak') { const v = .055; L.line(p.x, p.y, p.x - p.vx * v, p.y - p.vy * v, p.s * .19 * (1 - k * .6), p.c, a, 1); }
      else if (p.k === 'glint') { const w = Math.sin(k * Math.PI); L.star(p.x, p.y, .15 + .33 * w, WHITE.c, w, .3 + k * .6); }
      else if (p.k === 'glow') L.glow(p.x, p.y, lerp(p.s, p.s1, k) / 2, p.c, a, .7); else L.star(p.x, p.y, lerp(p.s, p.s1, ease.in(k)) * .85, p.c, a, p.r);
    }
  }
}

/* ---------- bolts and beams ---------- */
function boltPath(x0, y0, x1, y1, rough) {
  const pts = [[x0, y0]], n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) * 2)), nx = -(y1 - y0), ny = x1 - x0, len = Math.hypot(nx, ny) || 1;
  for (let i = 1; i < n; i++) { const t = i / n, o = (Math.random() - .5) * rough * Math.sin(t * Math.PI); pts.push([lerp(x0, x1, t) + nx / len * o, lerp(y0, y1, t) + ny / len * o]); }
  pts.push([x1, y1]); return pts;
}
Fx.prototype.bolt = function (x0, y0, x1, y1, c, ms = 260) {
  let pts = boltPath(x0, y0, x1, y1, .6), next = .2;
  this.effect(ms, k => {
    if (k > next) { next += .2; pts = boltPath(x0, y0, x1, y1, .6 * (1 - k * .5)); } const a = 1 - k * k;
    for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]]; L.line(...p, ...q, .20, c, .55 * a, 0); L.line(...p, ...q, .07, c, a, 1.6); }
  });
};
Fx.prototype.beam = function (x, y, dir, x0, x1, c, mega) {     // x0..x1: how far it runs along its axis
  const from = dir === 'h' ? x : y, reach = Math.max(from - x0, x1 - from), run = reach * BEAM_STEP, ms = run + 340, wide = mega ? .78 : .56, me = this, seed = rnd(9), turn = dir === 'h' ? 0 : Math.PI / 2; let last = 0;
  this.effect(ms, k => {
    const t = k * ms, d = Math.min(reach, t / BEAM_STEP + .35), fade = ease.io(clamp((ms - t) / 320, 0, 1)), a = Math.max(x0, from - d), b = Math.min(x1, from + d), m = (a + b) / 2, len = (b - a) / 2 + .35, X = v => (dir === 'h' ? v : x), Y = v => (dir === 'h' ? y : v);
    L.beam(X(m), Y(m), len, wide * (.30 + .70 * fade), c, fade, turn, clock.t / 1000, seed);
    if (t < run + 70) for (const e of [a, b]) { L.glow(X(e), Y(e), mega ? .95 : .75, c, 1, 1, .5); L.star(X(e), Y(e), mega ? 1.1 : .85, c, .9, t * .004); }
    if (t - last > 24 && t < run + 40) { last = t; for (const e of [a, b]) for (let i = 0; i < (mega ? 2 : 1); i++) me.add({ x: X(e), y: Y(e), vx: rnd(-3, 3), vy: rnd(-3, 3), s: rnd(.22, .5), life: rnd(240, 520), drag: 3, r: rnd(1.5), c }); }
  });
};
