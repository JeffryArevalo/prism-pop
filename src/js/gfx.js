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

/* ---------- colours used by effects (match the rendered gems) ---------- */
const TINT = [
  { a: '#ff2d46', b: '#ff9a94', rgb: '255,64,84' }, { a: '#ff7a12', b: '#ffc27a', rgb: '255,140,40' },
  { a: '#ffc80a', b: '#fff0a0', rgb: '255,214,60' }, { a: '#1fd05a', b: '#b6ff9a', rgb: '70,235,110' },
  { a: '#2a8cff', b: '#a0e4ff', rgb: '70,165,255' }, { a: '#a63cf5', b: '#ecb0ff', rgb: '190,95,255' },
];
const WHITE = { a: '#ffffff', b: '#fff6d8', rgb: '255,255,255' };
const tint = c => TINT[c] || WHITE;

/* ---------- easing ---------- */
const ease = {
  lin: t => t, in: t => t * t, in3: t => t * t * t, out: t => 1 - (1 - t) * (1 - t), out3: t => 1 - Math.pow(1 - t, 3),
  io: t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  back: t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  elastic: t => (t === 0 || t === 1 ? t : Math.pow(2, -9 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI / 3)) + 1),
};

/* ---------- the clock: everything on screen runs on it, so the game can pause, slow down or fast-forward ---------- */
const clock = { t: 0, scale: 1, hold: 0, paused: false, real: 0 };
let agenda = [], tweens = [];
function at(ms, fn) { const t = clock.t + ms; let i = agenda.length; while (i > 0 && agenda[i - 1].t > t) i--; agenda.splice(i, 0, { t, fn }); }
const wait = ms => new Promise(r => (ms <= 0 ? r() : at(ms, r)));
function tween(ms, fn, e = ease.out, delay = 0) {
  return new Promise(res => tweens.push({ t0: clock.t + delay, ms: Math.max(1, ms), fn, e, res }));
}
function stepClock(realDt) {
  clock.real += realDt;
  if (clock.paused) return 0;
  let dt = Math.min(realDt, 50) * clock.scale;
  if (clock.hold > 0) { clock.hold -= realDt; dt *= .06; }
  const end = clock.t + dt;
  while (agenda.length && agenda[0].t <= end) { const a = agenda.shift(); clock.t = Math.max(clock.t, a.t); a.fn(); }
  clock.t = end;
  for (let i = 0; i < tweens.length; i++) {
    const w = tweens[i]; if (clock.t < w.t0) continue;
    const k = Math.min(1, (clock.t - w.t0) / w.ms); w.fn(w.e(k), k);
    if (k >= 1) { tweens.splice(i--, 1); w.res(); }
  }
  return dt;
}
function clearClock() { agenda = []; tweens = []; clock.hold = 0; clock.scale = 1; }

/* ---------- sprites ---------- */
const IMG = {};                        // decoded artwork, by name
function loadArt() {
  return Promise.all(Object.entries(ART).filter(([k]) => !/^(world|bg)/.test(k)).map(([k, src]) => new Promise(res => {
    const im = new Image(); im.onload = im.onerror = () => res(); im.src = src; IMG[k] = im;
  })));
}
const sheet = new Map();               // artwork resized once to the exact size it is drawn at
function sprite(name, px) {
  px = Math.max(8, Math.round(px)); const key = name + '@' + px;
  let c = sheet.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  if (name[0] === 'l' && /^line[hv]\d$/.test(name)) {           // Line Blaster = gem + arrow
    g.drawImage(IMG['gem' + name[5]], 0, 0, px, px); g.translate(px / 2, px * .505); if (name[4] === 'v') g.rotate(Math.PI / 2);
    const w = px * (name[5] === '4' && name[4] === 'h' ? .60 : .70); g.drawImage(IMG.arrow, -w / 2, -w / 2, w, w);
  } else if (/^wingR/.test(name)) { g.translate(px, 0); g.scale(-1, 1); g.drawImage(IMG.wing, 0, 0, px, px); }
  else if (/^white/.test(name)) { g.drawImage(IMG[name.slice(5)], 0, 0, px, px); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, px, px); }
  else if (IMG[name]) g.drawImage(IMG[name], 0, 0, px, px);
  sheet.set(key, c); return c;
}
function gemArt(color, sp) {
  return sp === SP.PRISM ? 'orb' : sp === SP.LANTERN ? 'lantern' : sp === SP.H ? 'lineh' + color : sp === SP.V ? 'linev' + color : sp === SP.BOOM ? 'boom' + color : 'gem' + color;
}

/* ---------- soft light sprites ---------- */
const lights = {};
function light(rgb) {                  // round glow
  const k = 'g' + rgb; if (lights[k]) return lights[k];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, `rgba(255,255,255,1)`); r.addColorStop(.14, `rgba(${rgb},.85)`); r.addColorStop(.42, `rgba(${rgb},.26)`); r.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return lights[k] = c;
}
function ringLight(rgb) {              // shockwave
  const k = 'r' + rgb; if (lights[k]) return lights[k];
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  r.addColorStop(0, `rgba(${rgb},0)`); r.addColorStop(.52, `rgba(${rgb},.10)`); r.addColorStop(.80, `rgba(255,255,255,.95)`); r.addColorStop(.88, `rgba(${rgb},.55)`); r.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = r; g.fillRect(0, 0, 256, 256); return lights[k] = c;
}
function beamLight(rgb) {              // cross-section of a line blast, stretched along the row
  const k = 'b' + rgb; if (lights[k]) return lights[k];
  const c = document.createElement('canvas'); c.width = 8; c.height = 96; const g = c.getContext('2d'), r = g.createLinearGradient(0, 0, 0, 96);
  for (const [p, a, w] of [[0, 0, 0], [.22, .16, 0], [.38, .55, 0], [.45, .95, 1], [.55, .95, 1], [.62, .55, 0], [.78, .16, 0], [1, 0, 0]]) r.addColorStop(p, w ? 'rgba(255,255,255,.98)' : `rgba(${rgb},${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 8, 96); return lights[k] = c;
}
const starLight = (() => {             // four-point sparkle
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.translate(32, 32);
  for (const [w, l] of [[3.4, 31], [3.4, 31]]) { const r = g.createRadialGradient(0, 0, 0, 0, 0, l); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, 0, 0, -w * .6); g.quadraticCurveTo(0, 0, l, 0); g.quadraticCurveTo(0, 0, 0, w * .6); g.quadraticCurveTo(0, 0, -l, 0); g.fill(); g.rotate(Math.PI / 2); }
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 10); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-12, -12, 24, 24); return c;
})();
const puffLight = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.5, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return c; })();

/* real pieces cut out of a sprite, for things that shatter */
const chips = {};
function chipsOf(name) {
  if (chips[name]) return chips[name];
  const out = [], S = 72, src = sprite(name, 144);
  for (let k = 0; k < 5; k++) {
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), a0 = k * 1.2566 + .3, cx = 72 + Math.cos(a0) * 34, cy = 72 + Math.sin(a0) * 34;
    g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * 1.57 + rnd(.8), r = S * rnd(.26, .46); g.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); } g.closePath(); g.save(); g.clip(); g.drawImage(src, S / 2 - cx, S / 2 - cy); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 2; g.stroke(); out.push(c);
  }
  return chips[name] = out;
}

/* ---------- particles: one list per layer (board, and the layer above the panels) ---------- */
const MAXP = 420;
class Fx {
  constructor() { this.p = []; this.e = []; }          // p: particles, e: larger effects with their own draw()
  clear() { this.p.length = 0; this.e.length = 0; }
  get busy() { return this.p.length > 0 || this.e.length > 0; }
  add(o) { if (this.p.length < MAXP) this.p.push({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, r: 0, vr: 0, s: .2, s1: 0, life: 500, t: 0, a: 1, ...o }); }
  effect(ms, draw, delay = 0) { this.e.push({ t: -delay, ms, draw }); }
  sparks(x, y, rgb, n = 8, sp = 5, size = .34, life = 520) {
    for (let i = 0; i < n; i++) { const a = rnd(6.283), v = rnd(.3, 1) * sp; this.add({ im: starLight, add: 1, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 3.2, s: size * rnd(.5, 1.1), life: life * rnd(.6, 1.2), r: rnd(1.5) }); }
    this.add({ im: light(rgb), add: 1, x, y, s: size * 4.4, s1: size * 2, life: life * .45, a: .8 });
  }
  shatter(x, y, name, n = 5, sp = 5.5, size = .42) {
    const c = chipsOf(name);
    for (let i = 0; i < n; i++) { const a = rnd(6.283), v = rnd(.35, 1) * sp; this.add({ im: c[i % c.length], x: x + Math.cos(a) * .12, y: y + Math.sin(a) * .12, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2.2, g: 20, s: size * rnd(.6, 1.05), s1: size * .3, life: rnd(420, 700), r: rnd(6), vr: rnd(-11, 11), keep: 1 }); }
  }
  puff(x, y, color, n = 6, size = .7, sp = 1.8) { for (let i = 0; i < n; i++) { const a = rnd(6.283); this.add({ im: puffLight, fill: color, x, y, vx: Math.cos(a) * sp * rnd(.3, 1), vy: Math.sin(a) * sp * rnd(.3, 1) - .6, drag: 2.6, s: size * rnd(.5, .9), s1: size * 1.5, life: rnd(380, 720), a: .5 }); } }
  ring(x, y, rgb, r0, r1, ms = 380, a = .95) { this.effect(ms, (g, k, u) => { const r = lerp(r0, r1, ease.out3(k)) * u * 2; g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * (1 - k) * (1 - k); g.drawImage(ringLight(rgb), x * u - r / 2, y * u - r / 2, r, r); }); }
  flash(x, y, rgb, r, ms = 260, a = 1) { this.effect(ms, (g, k, u) => { const s = r * u * 2 * (1 + .25 * k); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * (1 - k); g.drawImage(light(rgb), x * u - s / 2, y * u - s / 2, s, s); }); }
  step(dt) {
    const h = dt / 1000;
    for (let i = this.p.length - 1; i >= 0; i--) {
      const p = this.p[i]; p.t += dt; if (p.t >= p.life) { this.p.splice(i, 1); continue; }
      if (p.t < 0) continue;
      if (p.drag) { const d = Math.exp(-p.drag * h); p.vx *= d; p.vy *= d; }
      p.vy += p.g * h; p.x += p.vx * h; p.y += p.vy * h; p.r += p.vr * h;
    }
    for (let i = this.e.length - 1; i >= 0; i--) { const e = this.e[i]; e.t += dt; if (e.t >= e.ms) this.e.splice(i, 1); }
  }
  draw(g, u) {                          // u = pixels per cell
    for (const e of this.e) if (e.t >= 0) { g.save(); e.draw(g, e.t / e.ms, u); g.restore(); }
    let mode = 'source-over'; g.globalCompositeOperation = mode;
    for (const p of this.p) {
      if (p.t < 0) continue;
      const k = p.t / p.life, s = lerp(p.s, p.s1, p.keep ? k : ease.in(k)) * u; if (s < .5) continue;
      const m = p.add ? 'lighter' : 'source-over'; if (m !== mode) g.globalCompositeOperation = mode = m;
      g.globalAlpha = p.a * (p.keep ? Math.min(1, (1 - k) * 3) : 1 - k * k);
      const im = p.fill ? tinted(p.im, p.fill) : p.im;
      if (p.r) { g.save(); g.translate(p.x * u, p.y * u); g.rotate(p.r); if (p.flat) g.scale(1, Math.cos(p.t * p.flat)); g.drawImage(im, -s / 2, -s / 2, s, s); g.restore(); }
      else g.drawImage(im, p.x * u - s / 2, p.y * u - s / 2, s, s);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}
const tintCache = new Map();
function tinted(im, color) {
  let c = tintCache.get(color); if (c) return c;
  c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d');
  g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); tintCache.set(color, c); return c;
}

/* ---------- bolts and beams ---------- */
function boltPath(x0, y0, x1, y1, rough) {
  const pts = [[x0, y0]], n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) * 2.2)), nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny) || 1;
  for (let i = 1; i < n; i++) { const t = i / n, o = (Math.random() - .5) * rough * Math.sin(t * Math.PI); pts.push([lerp(x0, x1, t) + nx / L * o, lerp(y0, y1, t) + ny / L * o]); }
  pts.push([x1, y1]); return pts;
}
function strokePts(g, pts, u) { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] * u, p[1] * u) : g.moveTo(p[0] * u, p[1] * u))); g.stroke(); }
Fx.prototype.bolt = function (x0, y0, x1, y1, rgb, ms = 230) {
  let pts = boltPath(x0, y0, x1, y1, .55), n = 0;
  this.effect(ms, (g, k, u) => {
    if (++n % 3 === 0) pts = boltPath(x0, y0, x1, y1, .6 * (1 - k * .5));
    g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; const a = 1 - k * k;
    g.strokeStyle = `rgba(${rgb},${.32 * a})`; g.lineWidth = u * .30; strokePts(g, pts, u);
    g.strokeStyle = `rgba(${rgb},${.85 * a})`; g.lineWidth = u * .11; strokePts(g, pts, u);
    g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = u * .045; strokePts(g, pts, u);
  });
};
Fx.prototype.beam = function (x, y, dir, x0, x1, rgb, mega) {     // x0..x1: how far it runs along its axis
  const reach = Math.max(x - x0, x1 - x, y - x0, x1 - y), run = reach * BEAM_STEP, ms = run + 300, im = beamLight(rgb), wide = mega ? 1.7 : 1.25, me = this; let last = 0;
  this.effect(ms, (g, k, u) => {
    const t = k * ms, d = Math.min(reach, t / BEAM_STEP + .35), fade = clamp((ms - t) / 280, 0, 1), c = dir === 'h' ? x : y, a = Math.max(x0, c - d), b = Math.min(x1, c + d);
    g.globalCompositeOperation = 'lighter';
    g.translate(dir === 'h' ? 0 : x * u, dir === 'h' ? y * u : 0); if (dir === 'v') g.rotate(Math.PI / 2), g.scale(1, -1);
    const h = u * wide * (.35 + .65 * fade) * (1 + .10 * Math.sin(t * .06)); g.globalAlpha = fade;
    g.drawImage(im, a * u, -h / 2, (b - a) * u, h);
    if (t < run + 60) for (const e of [a, b]) { const s = u * 1.5 * (mega ? 1.4 : 1); g.globalAlpha = 1; g.drawImage(light(rgb), e * u - s / 2, -s / 2, s, s); }
    if (t - last > 26 && t < run + 40) { last = t; for (const e of [a, b]) me.add({ im: starLight, add: 1, x: dir === 'h' ? e : x, y: dir === 'h' ? y : e, vx: rnd(-3, 3), vy: rnd(-3, 3), s: rnd(.2, .45), life: rnd(200, 460), drag: 3, r: rnd(1.5) }); }
  });
};
