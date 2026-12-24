/* ============================================================
   THE PAINTER
   A frame is one list of tiles: pictures, glows, rings, beams. The
   graphics chip draws the whole list in a single step.

   A tile is 18 numbers: x, y, half width, half height (screen dots),
   the piece of the picture sheet (u0 v0 u1 v1), color and strength
   (r g b a), angle, kind, two settings, light (1 = only adds light,
   0 = covers what is behind) and one more setting. Tile 0 is a header: canvas size, clip area.
   ============================================================ */
const TILE = 18, PIC = 0, GLOW = 1, RING = 2, STAR = 3, BEAM = 4, LINE = 5, BOX = 6, LAYER = 7;

// Must not use anything from outside: a copy of its text also runs in a worker, see Stage.
function Painter(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) return null;
  const VERT = `#version 300 es
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; layout(location=3) in vec4 a3; layout(location=4) in vec2 a4;
uniform vec2 uView; uniform vec4 uClipBox; out vec2 vUv, vQ, vClip; flat out vec4 vCol, vSet; flat out vec3 vDim;
void main() {
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)); vQ = q * 2. - 1.; vec2 p = vQ * a0.zw; float c = cos(a3.x), s = sin(a3.x);
  p = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + a0.xy; gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.);
  vUv = mix(a1.xy, a1.zw, q); vClip = (p - uClipBox.xy) / uClipBox.zw; vCol = a2; vSet = vec4(a3.yzw, a4.y); vDim = vec3(a0.zw, a4.x);
}`, FRAG = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uSheet, uLayer, uClip; uniform float uStep; in vec2 vUv, vQ, vClip; flat in vec4 vCol, vSet; flat in vec3 vDim; out vec4 o;
void main() {
  int kind = int(vSet.x + .5); vec3 col = vCol.rgb; vec4 c = vec4(0.);
  if (kind == 0) {                                  // picture: p = white flash, q = blend to the second lighting, extra: 1 = stays inside the board, 2 = colored but with white highlights
    c = texture(uSheet, vUv); if (vSet.z > .003) c = mix(c, texture(uSheet, vUv + vec2(uStep, 0.)), vSet.z);
    vec3 m = c.rgb * col; if (vSet.w > 1.5) m = mix(m, c.rgb, smoothstep(.78, 1., min(c.r, min(c.g, c.b)) / max(c.a, .01)) * .85); c.rgb = m + (c.a - m) * vSet.y;
    if (mod(vSet.w, 2.) > .5) c *= texture(uClip, vClip).a;
  } else if (kind == 1) {                           // glow: p = how white its heart is
    float d = min(length(vQ), 1.), f = 1. - d; float g = f * f; c = vec4(col * (g * .62 + g * g * .75) + g * g * g * vSet.y, 1.); c.a = clamp(g * 1.1, 0., 1.);
  } else if (kind == 2) {                           // ring: p = thickness
    float d = length(vQ), w = max(0., 1. - abs(d - (1. - vSet.y)) / vSet.y); w *= w; c = vec4(col * w + w * w * w * .8, w);
  } else if (kind == 3) {                           // four-point sparkle
    vec2 a = abs(vQ); vec2 r = max(vec2(0.), 1. - a); float f = r.x * r.x * (1. - smoothstep(0., .13 * r.x + .002, a.y)) + r.y * r.y * (1. - smoothstep(0., .13 * r.y + .002, a.x)), g = max(0., 1. - length(vQ) * 1.6); g *= g; f += g * g * .9; c = vec4(mix(col, vec3(1.), min(1., f)) * f + col * g * .35, min(1., f));
  } else if (kind == 4) {                           // energy beam: p = time, q = length in widths, extra = seed
    float x = vQ.x * vSet.z, w = 1. + .20 * sin(x * 2.1 - vSet.y * 19. + vSet.w) + .13 * sin(x * 4.7 + vSet.y * 27.), y = vQ.y * w, e = smoothstep(0., .9, vSet.z - abs(x)), g = exp(-y * y * 9.) * (1. - vQ.y * vQ.y), k = exp(-y * y * 95.);
    float s = pow(max(0., sin(x * 1.3 - vSet.y * 24.)), 6.) * .5; c = vec4((col * (g * (1.05 + s)) + k * 1.1 + g * g * s * .5) * e, g * e);
  } else if (kind == 5) {                           // glowing line: p = how white
    vec2 p = vQ * vDim.xy; float d = length(vec2(max(abs(p.x) - (vDim.x - vDim.y), 0.), p.y)) / vDim.y, f = max(0., 1. - d); f *= f; c = vec4(mix(col, vec3(1.), min(1., f * f * vSet.y)) * f * 1.3, f);
  } else if (kind == 6) {                           // rounded box: p = corner radius, q = line width (0 = filled), extra = softness
    vec2 p = abs(vQ * vDim.xy) - vDim.xy + vSet.y + vSet.w; float d = length(max(p, 0.)) + min(max(p.x, p.y), 0.) - vSet.y; if (vSet.z > 0.) d = abs(d + vSet.z * .5) - vSet.z * .5; float f = clamp(.5 - d / max(1., vSet.w), 0., 1.); c = vec4(col * f, f);
  } else {                                          // the board itself; p = 1: only its shape, filled with the color
    c = texture(uLayer, vUv); if (vSet.y > .5) c = vec4(col, 1.) * c.a;
  }
  c *= vCol.a; c.a *= 1. - vDim.z; o = c;
}`;
  let prog, buf, tex, at;
  const make = () => {
    prog = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(prog, h); }
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('painter', gl.getProgramInfoLog(prog), ...gl.getAttachedShaders(prog).map(s => gl.getShaderInfoLog(s))); return false; }
    gl.useProgram(prog); buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); [4, 4, 4, 4, 2].reduce((off, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 72, off); gl.vertexAttribDivisor(i, 1); return off + n * 4; }, 0);
    at = {}; for (const k of ['uView', 'uClipBox', 'uStep', 'uSheet', 'uLayer', 'uClip']) at[k] = gl.getUniformLocation(prog, k); gl.uniform1i(at.uSheet, 0); gl.uniform1i(at.uLayer, 1); gl.uniform1i(at.uClip, 2);
    tex = [0, 1, 2].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); return true;
  };
  if (!make()) return null;
  return {
    kind: 'gl', max: gl.getParameter(gl.MAX_TEXTURE_SIZE), make, lost: () => gl.isContextLost(),
    size(w, h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); },
    picture(i, levels) {                            // levels: the same picture at full, half and quarter size, so tiles stay clean at any scale
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      levels.forEach((c, k) => gl.texImage2D(gl.TEXTURE_2D, k, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, levels.length - 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels.length > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    },
    draw(f, n) {
      gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(at.uView, f[0], f[1]); gl.uniform4f(at.uClipBox, f[2], f[3], f[4], f[5]); gl.uniform1f(at.uStep, f[6]);
      gl.bufferData(gl.ARRAY_BUFFER, f, gl.STREAM_DRAW, 18, (n - 1) * 18); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n - 1);
    },
  };
}

/* The same list without a graphics chip: plainer light effects, for the few browsers that have WebGL switched off. */
function PlainPainter(canvas) {
  const g = canvas.getContext('2d'), pics = [], soft = new Map(), css = (r, v, b, a = 1) => `rgba(${r * 255 | 0},${v * 255 | 0},${b * 255 | 0},${a})`; let clip = null;
  const glow = (r, v, b) => {
    const k = (r * 9 | 0) * 100 + (v * 9 | 0) * 10 + (b * 9 | 0); let c = soft.get(k); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 96; const q = c.getContext('2d'), w = q.createRadialGradient(48, 48, 0, 48, 48, 48);
    w.addColorStop(0, '#fff'); w.addColorStop(.16, css(r, v, b, .8)); w.addColorStop(.45, css(r, v, b, .24)); w.addColorStop(1, css(r, v, b, 0)); q.fillStyle = w; q.fillRect(0, 0, 96, 96); soft.set(k, c); return c;
  };
  return {
    kind: '2d', max: 4096, make: () => true, lost: () => false, size(w, h) { canvas.width = w; canvas.height = h; }, picture(i, levels, path) { pics[i] = levels[0]; if (path) clip = path; },
    draw(f, n) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, canvas.width, canvas.height);
      for (let t = 1; t < n; t++) {
        const i = t * TILE, x = f[i], y = f[i + 1], w = f[i + 2], h = f[i + 3], r = f[i + 8], v = f[i + 9], b = f[i + 10], a = Math.min(1, f[i + 11]), turn = f[i + 12], kind = f[i + 13], p = f[i + 14], q = f[i + 15], add = f[i + 16], ex = f[i + 17]; if (a < .004) continue;
        g.save(); if (kind === PIC && ex % 2 && clip) { g.translate(f[2] + f[7], f[3] + f[7]); g.clip(clip); } g.setTransform(Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), x, y); g.globalAlpha = a; if (add) g.globalCompositeOperation = 'lighter';
        if (kind === PIC || kind === LAYER) {
          const s = pics[kind === PIC ? 0 : 1], W = s.width, H = s.height, u0 = Math.min(f[i + 4], f[i + 6]), pic = du => g.drawImage(s, (u0 + du) * W, f[i + 5] * H, Math.abs(f[i + 6] - f[i + 4]) * W, (f[i + 7] - f[i + 5]) * H, -w, -h, 2 * w, 2 * h); if (f[i + 6] < f[i + 4]) g.scale(-1, 1);
          if (kind === LAYER && p) { g.fillStyle = css(r, v, b); g.fillRect(-w * .84, -h * .84, w * 1.68, h * 1.68); } else { pic(0); if (q > .01) { g.globalAlpha = a * q; pic(f[6]); } if (p > .02) { g.globalAlpha = a * p; g.globalCompositeOperation = 'lighter'; pic(0); pic(0); } }
        } else if (kind === RING) { g.strokeStyle = css(r, v, b); g.lineWidth = w * p * .8; g.beginPath(); g.arc(0, 0, Math.max(0, w * (1 - p)), 0, 7); g.stroke(); }
        else if (kind === BEAM || kind === LINE) { g.fillStyle = css(r, v, b, .55); g.beginPath(); g.roundRect(-w, -h * .45, w * 2, h * .9, h * .45); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-w, -h * .16, w * 2, h * .32, h * .16); g.fill(); }
        else if (kind === BOX) { g.beginPath(); g.roundRect(-w, -h, 2 * w, 2 * h, Math.min(p, w, h)); if (q) { g.strokeStyle = css(r, v, b); g.lineWidth = q; g.stroke(); } else { g.fillStyle = css(r, v, b); g.fill(); } }
        else g.drawImage(glow(r, v, b), -w, -h, 2 * w, 2 * h);
        g.restore();
      }
    },
  };
}

/* ============================================================
   THE STAGE
   Decides who draws and when. Normally this page does, once per
   screen refresh. In Low Power Mode, Safari halves the refreshes a
   page gets; a worker is not slowed down and its canvas goes straight
   to the screen, so then the worker keeps the beat and draws.
   ============================================================ */
const Stage = {
  q: 1, period: 1000 / 60, mode: 'page', gaps: [], cost: 0, last: 0, pool: [], tried: 0,
  init() {
    this.a = $('#stage'); this.take(); document.addEventListener('visibilitychange', () => { if (this.mode === 'worker') document.hidden ? this.w.postMessage({ stop: 1 }) : this.enter(); });          // rest while nobody is looking
    const off = !!this.a.transferControlToOffscreen && typeof Worker === 'function' && this.painter.kind === 'gl'; this.force = /[?&]worker/.test(location.search); this.can = off && (this.force || /^Apple/.test(navigator.vendor || ''));
  },
  take() {                              // a painter for the canvas: with the graphics chip if there is one
    const fresh = () => { const c = this.a.cloneNode(); this.a.replaceWith(c); return this.a = c; }; if (this.painter) fresh(); this.dead = 0; this.painter = Painter(this.a) || PlainPainter(fresh());
    this.a.addEventListener('webglcontextlost', e => e.preventDefault()); this.a.addEventListener('webglcontextrestored', () => { if (this.painter.make()) { Board.sheet = ''; Board.layout(); } });
  },
  get slow() { return this.gaps.length > 24 && this.period > 21; },
  /* size: canvas dots; pics: [sheet at three sizes, board, clip], null = as before; place: where the canvas sits, in points */
  async setup(size, pics, place, path) {
    for (const c of [this.a, this.b]) if (c) Object.assign(c.style, { left: place[0] + 'px', top: place[1] + 'px', width: place[2] + 'px', height: place[3] + 'px' });
    if (this.mode === 'page') { this.painter.size(...size); pics.forEach((p, i) => p && this.painter.picture(i, p, i === 2 ? path : null)); if (this.painter.kind === 'gl') for (const p of pics) for (const c of p || []) c.width = 0; return; }
    const w = this.w, bits = await Promise.all(pics.map(p => p && Promise.all(p.map(c => createImageBitmap(c, { premultiplyAlpha: 'premultiply' }))))); for (const p of pics) for (const c of p || []) c.width = 0; if (w && w === this.w) w.postMessage({ size, pics: bits }, bits.flat().filter(Boolean));
  },
  show(f, n) {                          // a finished list goes to the screen; returns the buffer for the next one
    if (this.mode === 'page') {
      if (!this.painter.lost()) { this.dead = 0; this.painter.draw(f, n); }
      else if (++this.dead > 45) { this.take(); Board.sheet = ''; setTimeout(() => Board.layout()); }          // phones may drop the graphics of a page in the background and never bring them back: start again
      return f;
    }
    this.w.postMessage({ f, n }, [f.buffer]); this.owed = false; const g = this.pool.pop(); return g && g.length === f.length ? g : new Float32Array(TILE * 1600);
  },

  /* ---------- the beat ---------- */
  beat(t) {
    const d = t - this.last; this.last = t; if (d <= 0 || d > 400) { this.gaps.length = 0; return; }
    const g = this.gaps; g.push(d); if (g.length > 40) g.shift();
    if (g.length > 9) { const m = [...g].sort((a, b) => a - b)[g.length >> 1], near = [120, 90, 60, 30].map(h => 1000 / h).find(p => Math.abs(p - m) < p * .09); this.period = near || m; }
    if (this.mode === 'worker') { if (g.length === 40 && this.period < 20 && !this.force) this.toPage(); else if (g.length === 40 && !(++this.beats % 30)) this.w.postMessage({ sync: performance.timeOrigin + t + 2 }); return; }
    // Browsers round the time stamps. Whole steps of the refresh rate make every movement even.
    const k = Math.max(1, Math.round(d / this.period)), even = Math.abs(d - k * this.period) < this.period * .4 ? k * this.period : d, t0 = performance.now(); Flow.frame(even); this.cost += (performance.now() - t0 - this.cost) * .05;
    if (g.length === 40 && Board.game && !Board.busy) this.judge();
  },
  judge() {                             // too few pictures per second: find out why
    if (this.trial) { if (--this.trial.n) return; if (this.period > this.trial.period * .82) { this.q = this.trial.q; this.tried = 9; Board.layout(); } this.trial = null; this.gaps.length = 0; return; }       // coarser did not help: the phone is saving power, so give the sharpness back
    if (!this.slow && !this.force) return; if (this.can) { this.choose().then(ok => ok && Board.layout()); return; }
    if (this.tried < 2 && this.painter.kind === 'gl' && (window.devicePixelRatio || 1) > 1.4) { this.tried++; this.trial = { n: 60, q: this.q, period: this.period }; this.q *= .72; Board.layout(); this.gaps.length = 0; }
  },

  /* ---------- the worker ---------- */
  code() {
    return `const Painter=${Painter};let P,on=0,T=1000/60,phase=0,n=0,wait=0,late=0,next=0;
const beat=()=>{if(!on)return;const now=performance.now();n=Math.max(n+1,Math.round((now-phase)/T));if(!wait||now-late>250){wait=1;late=now;postMessage({n})}next=setTimeout(beat,Math.max(1,phase+(n+1)*T-performance.now()))};
onmessage=e=>{const m=e.data;if(m.f){if(P&&!P.lost())P.draw(m.f,m.n);wait=0;postMessage({back:m.f},[m.f.buffer])}else if(m.idle)wait=0;
else if(m.canvas){P=Painter(m.canvas);if(P)m.canvas.addEventListener('webglcontextlost',()=>postMessage({ready:0}));postMessage({ready:P?1:0})}
else if(m.size){P.size(...m.size);m.pics.forEach((p,i)=>{if(p){P.picture(i,p);p.forEach(b=>b.close())}})}
else if(m.sync){let d=(m.sync-performance.timeOrigin-phase)%T;if(d<0)d+=T;if(d>T/2)d-=T;phase+=d*.5}
else if(m.go){phase=m.go-performance.timeOrigin;n=0;wait=0;if(!on){on=1;beat()}}else if(m.stop){on=0;clearTimeout(next)}};`;
  },
  choose() {                            // before a level starts: is a worker needed? true once it draws
    if (this.mode === 'worker' || !this.can || !(this.slow || this.force)) return Promise.resolve(false); if (this.w) { this.enter(); return Promise.resolve(true); }
    return this.asking ||= new Promise(res => {
      const b = this.b = this.a.cloneNode(); b.id = 'stage2'; b.style.opacity = 0; this.a.after(b); let w, done = ok => { done = () => {}; this.asking = null; if (ok) { this.w = w; this.enter(); } else drop(); res(ok); };
      const drop = () => { const was = this.mode; this.can = false; this.w = null; w?.terminate(); b.remove(); this.b = null; if (was === 'worker') this.toPage(); };
      try {
        const off = b.transferControlToOffscreen(), url = URL.createObjectURL(new Blob([this.code()], { type: 'text/javascript' })); w = new Worker(url); URL.revokeObjectURL(url); w.onerror = () => { done(false); if (this.w) drop(); };
        w.onmessage = ({ data: m }) => {
          if (m.n !== undefined) { const d = clamp(m.n - this.n0, 1, 6); this.n0 = m.n; this.owed = true; if (this.mode === 'worker' && !Flow.manual) Flow.frame(d * 1000 / 60); if (this.owed) { this.owed = false; w.postMessage({ idle: 1 }); } }
          else if (m.back) { if (this.pool.length < 3) this.pool.push(m.back); if (this.mode === 'worker' && b.style.opacity !== '1') { b.style.opacity = 1; this.a.style.opacity = 0; } }
          else if (m.ready) done(true); else if (m.ready === 0) { done(false); if (this.w) drop(); }
        };
        w.postMessage({ canvas: off }, [off]); setTimeout(() => done(false), 2500);
      } catch (e) { done(false); }
    });
  },
  enter() { this.mode = 'worker'; this.gaps.length = 0; this.n0 = 0; this.beats = 0; this.painter.size(1, 1); this.w.postMessage({ go: performance.timeOrigin + this.last + 2 }); },
  toPage() { this.mode = 'page'; this.gaps.length = 0; this.w?.postMessage({ stop: 1 }); this.a.style.opacity = 1; if (this.b) this.b.style.opacity = 0; if (Board.game) Board.layout(); },
};
