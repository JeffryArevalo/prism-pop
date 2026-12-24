/* ============================================================
   SOUND
   Every instrument and effect is calculated here when the game
   starts; only the announcer is a recording. Effects play notes of
   the tune's own scale, so a long combo sounds like part of the music.
   ============================================================ */
const SR = 32000, TAU = Math.PI * 2;

/* ---------- the tunes: melody notes are name + octave : length in sixteenths ---------- */
const SONGS = {
  map: { bpm: 104, key: 0, lead: ['flute', 'mar'], comp: 'uke', compPat: '0.2.1.2.0.3.1.2.', bassPat: '0...5...0...5.8.', kick: 'x.......x.......', snap: '....x.......x...', shk: 'x.x.x.x.x.x.x.xx', pad: .5,
    A: ['C Am F G C Am Dm/G C', 'e5:2 g5:2 -:2 g5:2 a5:2 g5:2 e5:4 | c5:2 e5:2 -:2 e5:2 g5:2 e5:2 c5:4 | a4:2 c5:2 -:2 c5:2 d5:2 c5:2 a4:4 | b4:2 d5:2 g5:4 f5:2 e5:2 d5:4 | e5:2 g5:2 -:2 g5:2 a5:2 g5:2 e5:4 | c5:2 e5:2 -:2 a5:2 g5:2 e5:2 c5:4 | d5:2 f5:2 a5:4 g5:2 f5:2 d5:2 b4:2 | c5:6 -:2 g5:2 -:2 c6:2 -:2'],
    B: ['F G Em Am F G C G', 'a5:3 g5:3 f5:2 a5:4 c6:4 | b5:3 a5:3 g5:2 b5:4 d6:4 | g5:3 e5:3 b4:2 e5:4 g5:4 | a5:8 -:4 e5:2 g5:2 | a5:3 g5:3 f5:2 c5:4 f5:4 | g5:3 f5:3 e5:2 d5:4 g5:4 | e5:4 g5:4 c6:8 | b5:2 a5:2 g5:2 f5:2 e5:2 d5:2 b4:2 g4:2'] },
  w0: { bpm: 108, key: 7, lead: ['kal', 'flute'], comp: 'pizz', compPat: '0.1.2.1.0.1.3.1.', bassPat: '0.....0.5.......', kick: 'x.........x.....', snap: '....x.......x...', shk: '..x...x...x...x.', pad: .6,
    A: ['G D Em C G D C/D G', 'd5:2 g5:2 b5:4 a5:2 g5:2 d5:4 | f#5:2 a5:2 d6:4 a5:2 f#5:2 d5:4 | g5:2 b5:2 e6:4 d6:2 b5:2 g5:4 | a5:2 g5:2 e5:4 g5:8 | d5:2 g5:2 b5:4 a5:2 g5:2 d5:4 | f#5:2 a5:2 d6:4 e6:2 d6:2 a5:4 | c6:2 b5:2 a5:2 g5:2 f#5:2 g5:2 a5:4 | g5:12 -:4'],
    B: ['C D Bm Em C D C D', 'e5:4 g5:4 c6:6 b5:2 | a5:4 f#5:4 d5:8 | d5:4 f#5:4 b5:6 a5:2 | g5:4 e5:4 b4:8 | e5:2 f#5:2 g5:2 a5:2 b5:4 c6:4 | d6:4 c6:4 a5:8 | b5:2 a5:2 g5:4 e5:4 g5:4 | a5:12 -:4'] },
  w1: { bpm: 98, key: 5, lead: ['pan', 'flute'], comp: 'uke', compPat: '..x...x...x...xx', bassPat: '0.....5.8.....5.', kick: 'x.......x..x....', snap: '......x.......x.', shk: 'x.xxx.xxx.xxx.xx', pad: .4,
    A: ['F Bb C F Dm Bb C F', 'c5:3 f5:3 a5:2 c6:3 a5:3 f5:2 | d6:3 bb5:3 f5:2 d5:4 -:4 | c5:3 e5:3 g5:2 bb5:3 g5:3 e5:2 | a5:6 g5:2 f5:4 -:4 | a5:3 f5:3 d5:2 a5:3 f5:3 d5:2 | bb5:3 a5:3 g5:2 f5:4 d5:4 | e5:3 f5:3 g5:2 a5:2 g5:2 e5:4 | f5:8 c5:2 f5:2 a5:4'],
    B: ['Bb C Am Dm Bb C F C', 'd6:4 -:2 c6:2 bb5:4 a5:4 | g5:4 -:2 a5:2 bb5:4 g5:4 | c6:4 -:2 bb5:2 a5:4 g5:4 | f5:8 a5:8 | d5:2 f5:2 bb5:4 a5:2 g5:2 f5:4 | e5:2 g5:2 c6:4 bb5:2 a5:2 g5:4 | a5:4 c6:4 f6:8 | e6:3 d6:3 c6:2 bb5:4 g5:4'] },
  w2: { bpm: 96, key: 5, lead: ['gtr', 'flute'], comp: 'gtr', compPat: '0..2..1.0..2..3.', bassPat: '0.....0.5...8...', kick: 'x.....x...x.....', snap: '....x.......x...', shk: '..x...x...x...x.', tom: '..............xx', pad: .5,
    A: ['Dm Dm C Dm F C G Dm', 'd5:3 f5:3 a5:2 -:2 g5:2 f5:2 d5:2 | a5:6 g5:2 f5:4 d5:4 | e5:3 g5:3 c6:2 -:2 b5:2 g5:2 e5:2 | d5:12 -:4 | f5:3 a5:3 c6:2 d6:4 c6:2 a5:2 | g5:6 a5:2 g5:4 e5:4 | b5:4 a5:2 g5:2 d5:4 e5:2 g5:2 | d5:12 -:4'],
    B: ['Bb F Gm Dm Bb F C A', 'd6:6 c6:2 bb5:4 f5:4 | c6:6 bb5:2 a5:4 f5:4 | bb5:6 a5:2 g5:4 d5:4 | a5:12 d5:2 f5:2 | d6:6 c6:2 bb5:4 d6:4 | c6:6 d6:2 c6:4 a5:4 | g5:4 a5:4 c6:4 e5:4 | e5:4 g5:4 a5:8'] },
  w3: { vol: 1.32, bpm: 90, key: 7, lead: ['box', 'bell'], comp: 'kal', compPat: '0..1..2..3..2.1.', bassPat: '0.......5.......', kick: 'x...............', snap: '........x.......', shk: '....x.......x...', pad: 1,
    A: ['Em C G D Em C Am B', 'e5:4 b5:4 g5:4 f#5:4 | e5:4 c6:4 g5:8 | d5:4 b5:4 a5:4 g5:4 | f#5:4 a5:4 d5:8 | e5:4 b5:4 e6:4 d6:4 | c6:4 b5:2 a5:2 g5:8 | a5:4 c6:4 b5:4 a5:4 | b5:12 -:4'],
    B: ['C D Em Em C D G B', 'g5:2 e5:2 c6:4 b5:4 g5:4 | a5:2 f#5:2 d6:4 c6:4 a5:4 | b5:2 g5:2 e6:4 d6:4 b5:4 | g5:8 b5:8 | g5:2 e5:2 c6:4 b5:4 g5:4 | a5:2 f#5:2 d6:4 e6:4 f#6:4 | g6:4 d6:4 b5:8 | d#6:4 b5:4 f#5:8'] },
  w4: { bpm: 112, key: 2, lead: ['box', 'flute'], comp: 'pizz', compPat: '0.2.1.2.0.2.1.3.', bassPat: '0...0...5...5...', kick: 'x.......x.......', snap: '....x.......x...', bells: 'x.x.x.x.x.x.x.x.', shk: '................', pad: .9,
    A: ['D A Bm G D A G/A D', 'a5:2 f#5:2 d5:4 f#5:2 a5:2 d6:4 | c#6:2 a5:2 e5:4 a5:8 | d6:2 b5:2 f#5:4 b5:2 d6:2 f#6:4 | e6:2 d6:2 b5:4 g5:8 | a5:2 f#5:2 d5:4 f#5:2 a5:2 d6:4 | e6:2 c#6:2 a5:4 c#6:4 e6:4 | d6:4 b5:4 c#6:4 a5:4 | d6:12 -:4'],
    B: ['G A F#m Bm G D Em A', 'b5:4 d6:4 g6:6 f#6:2 | e6:4 c#6:4 a5:8 | a5:4 c#6:4 f#6:6 e6:2 | d6:4 b5:4 f#5:8 | b5:2 c#6:2 d6:4 g5:2 a5:2 b5:4 | a5:2 b5:2 d6:4 f#6:8 | g6:4 e6:4 b5:4 e6:4 | c#6:8 e6:8'] },
};
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const midi = s => { const m = s.match(/^([a-g])(#|b)?(\d)$/); return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

const Sound = {
  ac: null, ready: false, song: null, buf: {}, inst: {}, voices: {}, live: 0, last: {}, later: [], wets: new Map(), popN: 0, tense: false,

  /* ---------- switching on (phones only allow sound after a touch) ---------- */
  start() {
    if (this.ac) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try { this.ac = new A({ latencyHint: 'interactive' }); } catch (e) { try { this.ac = new A(); } catch (e2) { return; } }
    this.wire(this.ac); this.build();
  },
  wire(ac) {
    const gain = v => { const g = ac.createGain(); g.gain.value = v; return g; };
    this.out = ac.createDynamicsCompressor(); this.out.threshold.value = -12; this.out.knee.value = 10; this.out.ratio.value = 5; this.out.attack.value = .003; this.out.release.value = .16;
    const lid = ac.createWaveShaper(), half = gain(.5), curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i - 1024) / 512, a = Math.abs(x); curve[i] = Math.sign(x) * (a < .6 ? a : .6 + .39 * Math.tanh((a - .6) / .39)); }
    lid.curve = curve; this.out.connect(half); half.connect(lid); lid.connect(ac.destination);              // a soft ceiling: the biggest blasts never crackle
    this.sfx = gain(1); this.mus = gain(0); this.duckG = gain(1); this.say_ = gain(1); this.mute = ac.createBiquadFilter(); this.mute.type = 'lowpass'; this.mute.frequency.value = 15000;
    this.sfx.connect(this.out); this.mus.connect(this.mute); this.mute.connect(this.duckG); this.duckG.connect(this.out); this.say_.connect(this.out);
    const rate = ac.sampleRate, n = Math.round(1.5 * rate), ir = ac.createBuffer(2, n, rate);      // a soft room shared by everything
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / rate; y += (.55 - .3 * t) * ((Math.random() * 2 - 1) - y); d[i] = t < .012 ? 0 : y * Math.exp(-t * 4.4); } }
    this.room = ac.createConvolver(); this.room.buffer = ir; this.roomIn = gain(1); this.roomIn.connect(this.room); const r = gain(.9); this.room.connect(r); r.connect(this.sfx);
    this.roomM = ac.createConvolver(); this.roomM.buffer = ir; this.roomMIn = gain(1); this.roomMIn.connect(this.roomM); const q = gain(.9); this.roomM.connect(q); q.connect(this.mus);
    this.apply();
  },
  wanted() { const s = Save.set; return s.music || s.sfx || s.voice; },
  changed() { this.apply(); if (this.wanted()) this.unlock(); else this.sleep(); },
  unlock() {                            // runs on every touch: wakes sound up and keeps it awake
    if (!this.wanted()) return; this.start(); const ac = this.ac; if (!ac) return;
    // iPhones mute web games when the ring switch is on silent, unless the page plays media. It takes both of these: Safari ignores
    // the first one in a window inside another website, and only there does the silent looping clip make the difference.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (/^Apple/.test(navigator.vendor || '')) {
      if (!this.el) { const el = this.el = document.createElement('audio'); el.setAttribute('playsinline', ''); el.loop = true; el.src = this.silence(); }
      if (this.el.paused) this.el.play().catch(() => {});
    }
    if (ac.state !== 'running') ac.resume().catch(() => {}); else this.nudge(ac);
  },
  nudge(ac) {                           // after a call or a change of app an iPhone can claim to play while its clock stands still: restart it
    const now = performance.now(), c = this.clock; if (c && c.ac === ac && now - c.at < 700) return;
    if (c && c.ac === ac && c.t === ac.currentTime) ac.suspend().then(() => ac.resume()).catch(() => {}); this.clock = { ac, at: now, t: ac.currentTime };
  },
  silence() {
    const n = 4000, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  },
  sleep() { if (this.ac?.state === 'running') this.ac.suspend().catch(() => {}); this.el?.pause(); },
  wake() { if (!this.wanted()) return; if (this.ac && this.ac.state !== 'running') this.ac.resume().catch(() => {}); if (this.el?.paused) this.el.play().catch(() => {}); },
  apply() {                             // settings -> volumes
    if (!this.ac) return; const t = this.ac.currentTime, s = Save.set, go = (p, v, k = .08) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, k); };
    go(this.sfx.gain, s.sfx ? .95 : 0); go(this.say_.gain, s.voice ? .92 : 0); go(this.mus.gain, s.music ? .38 * (this.song?.vol || 1) : 0, .3); go(this.mute.frequency, this.hushed ? 700 : 15000, .12);
  },
  hush(on) { this.hushed = on; this.apply(); },
  duck(depth = .45, ms = 420) { if (!this.ac) return; const t = this.ac.currentTime, g = this.duckG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, .02); g.setTargetAtTime(1, t + ms / 1000, .22); },

  /* ---------- calculating the instruments, a few per frame so nothing stutters ---------- */
  syn(sec, f, amp = 1) {
    const n = Math.round(sec * SR), b = this.ac.createBuffer(1, n, SR), d = b.getChannelData(0); let m = 1e-6;
    for (let i = 0; i < n; i++) { const v = d[i] = f(i / SR, i); if (v > m) m = v; else if (-v > m) m = -v; }
    const k = amp / m, fade = Math.min(n, 320); for (let i = 0; i < n; i++) d[i] *= k; for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade; return b;
  },
  build() {
    const s = Math.sin, e = Math.exp, noise = () => Math.random() * 2 - 1, lp = () => { let y = 0; return (x, f) => (y += (1 - e(-TAU * f / SR)) * (x - y)); };
    const bp = q => { let l = 0, b = 0; return (x, f) => { const k = 2 * s(Math.PI * Math.min(f, 6400) / SR); l += k * b; b += k * (x - l - q * b); return b; }; };
    const glide = (f0, f1, tau) => t => TAU * (f1 * t + (f0 - f1) * tau * (1 - e(-t / tau)));       // phase of a tone that slides from f0 to f1
    const parts = (f, list) => t => { let v = 0; for (const [r, a, d] of list) v += a * s(TAU * f * r * t) * e(-t * d); return v; };
    const M = 72, F = hz(M), I = (name, sec, f, amp, m = M) => () => { this.inst[name] = { b: this.syn(sec, f(), amp), m }; }, S = (name, sec, f, amp) => () => { this.buf[name] = this.syn(sec, f(), amp); };
    const jobs = [
      /* instruments, all played back at other pitches from one note */
      I('mar', .9, () => { const p = parts(F, [[1, 1, 6.5], [3.93, .28, 22], [9.4, .10, 60]]), l = lp(); return t => p(t) * Math.min(1, t * 900) + l(noise(), 1400) * e(-t * 160) * .5; }, .9),
      I('bell', 1.7, () => { const p = parts(F, [[1, 1, 3], [2.76, .42, 5.5], [5.40, .22, 11], [8.93, .10, 24]]); return t => p(t) * Math.min(1, t * 1500); }, .8),
      I('kal', 1.3, () => { const p = parts(F, [[1, 1, 3.8], [2.0, .16, 7], [5.42, .16, 26], [3.01, .07, 9]]), l = lp(); return t => p(t) * Math.min(1, t * 1200) + l(noise(), 2200) * e(-t * 220) * .4; }, .9),
      I('box', 1.8, () => { const p = parts(F, [[1, 1, 2.6], [2.0, .34, 4.6], [3.01, .22, 8], [6.27, .13, 26]]); return t => p(t) * Math.min(1, t * 2000); }, .8),
      I('pan', 1.1, () => { const a = [[1, 1, 4.2], [2.003, .62, 5.6], [3.01, .26, 9], [4.03, .20, 13]]; return t => { let v = 0; for (const [r, k, d] of a) v += k * s(TAU * F * r * t + .5 * s(TAU * F * t) * e(-t * 24)) * e(-t * d); return v * Math.min(1, t * 420); }; }, .8),
      I('uke', 1.1, () => this.string(262, .9935, .55), .9, 60),
      I('gtr', 1.7, () => this.string(262, .9968, .72), .9, 60),
      I('pizz', .5, () => { const l = lp(); return t => { let v = 0; for (let h = 1; h < 9; h++) v += s(TAU * F * h * t) / h * e(-t * (9 + h * 6)); return l(v, 5200) * Math.min(1, t * 700); }; }, .85),
      I('flute', 2.4, () => { const l = bp(.5); let ph = 0; return t => { ph += TAU * F * (1 + .0055 * s(TAU * 5.2 * t) * Math.min(1, Math.max(0, t - .22) * 4)) / SR; return (s(ph) + .26 * s(2 * ph) + .10 * s(3 * ph) + .03 * s(4 * ph) + l(noise(), 2400) * .05) * Math.min(1, t * 26); }; }, .7),
      I('pad', 2, () => t => { let v = 0; for (const [d, w] of [[0, 1], [1, .8], [-1.5, .7]]) for (let h = 1; h < 6; h++) v += w * s(TAU * (262 * h + d * h) * t + d * 9 + h) / (h * h * .8); return v; }, .6, 60),
      I('bass', .85, () => t => (s(TAU * 65.41 * t) + .38 * s(TAU * 130.8 * t) * e(-t * 5) + .16 * s(TAU * 196.2 * t) * e(-t * 12)) * e(-t * 3.4) * Math.min(1, t * 260), .95, 36),
      S('kick', .28, () => { const p = glide(150, 48, .028); return t => s(p(t)) * e(-t * 15); }, .95),
      S('snap', .16, () => { const b = bp(.35); return t => b(noise(), 1900) * (e(-t * 46) + .55 * e(-Math.abs(t - .012) * 420)); }, .55),
      S('shk', .07, () => { let o = 0; return t => { const n = noise(), h = n - o; o = n; return h * Math.min(1, t * 160) * e(-t * 60); }; }, .30),
      S('tom', .4, () => { const p = glide(170, 88, .05); return t => s(p(t)) * e(-t * 9); }, .8),
      S('bells', .22, () => { const p = parts(1, [[5200, 1, 22], [6330, .8, 26], [7420, .7, 30], [8870, .5, 34]]); return t => p(t) * (.6 + .4 * s(TAU * 31 * t)); }, .22),
      /* effects */
      S('pick', .07, () => { const p = glide(760, 1250, .012); return t => s(p(t)) * e(-t * 75) * Math.min(1, t * 900); }, .30),
      S('swap', .19, () => { const b = bp(.55), p = glide(420, 820, .05); return t => b(noise(), 900 + 9000 * t) * s(Math.PI * Math.min(1, t / .19)) * .9 + s(p(t)) * e(-t * 24) * .30; }, .42),
      S('bad', .3, () => { const a = glide(250, 170, .03), b = glide(210, 130, .03); return t => s(a(t)) * e(-t * 34) + (t > .105 ? s(b(t - .105)) * e(-(t - .105) * 26) * 1.1 : 0); }, .60),
      S('land', .06, () => { const p = parts(1, [[1480, 1, 85], [2340, .55, 110], [3600, .22, 150]]); return t => p(t) * Math.min(1, t * 2500); }, .30),
      S('pop', .12, () => { const p = glide(300, 980, .022); return t => s(p(t)) * e(-t * 42) * Math.min(1, t * 700); }, .5),
      S('line', .55, () => { const b = bp(.35), l = lp(), p = glide(1900, 210, .10), q = glide(120, 46, .06); return t => { const w = p(t) / TAU % 1; return b(noise(), 700 + 5200 * e(-t * 9)) * e(-t * 7) * 1.0 + l(w * 2 - 1, 3400) * e(-t * 10) * .36 + s(q(t)) * e(-t * 11) * .75; }; }, .80),
      S('mega', 1.0, () => { const b = bp(.35), l = lp(), p = glide(2600, 110, .20), q = glide(130, 36, .10); return t => { const w = p(t) / TAU % 1; return b(noise(), 380 + 5600 * e(-t * 5)) * e(-t * 4) * 1.1 + l(w * 2 - 1, 2800) * e(-t * 5) * .42 + s(q(t)) * e(-t * 5) * .95; }; }, .95),
      S('boom', .95, () => { const l = lp(), h = lp(), q = glide(190, 38, .075); let k = 0; return t => { if (Math.random() < .012) k = noise(); k *= .9; const v = s(q(t)) * e(-t * 5.2) * 1.25 + l(noise(), 260 + 5200 * e(-t * 15)) * e(-t * 6.5) * 1.7 + h(k, 3000) * e(-t * 5) * .6; return Math.tanh(v * 1.7); }; }, .92),
      S('big', 1.5, () => { const l = lp(), h = lp(), q = glide(165, 30, .12); let k = 0; return t => { if (Math.random() < .014) k = noise(); k *= .9; const v = s(q(t)) * e(-t * 3.0) * 1.5 + l(noise(), 200 + 4800 * e(-t * 9)) * e(-t * 3.9) * 1.9 + h(k, 2600) * e(-t * 3) * .7; return Math.tanh(v * 1.8); }; }, 1),
      S('rise', 1, () => { const b = bp(.28), p = [0, 7, 12, 16].map(m => [0, hz(60 + m)]); return t => { let v = 0; for (const o of p) { o[0] += TAU * o[1] * (1 + t * 1.0) / SR; v += s(o[0]); } return (v * .22 + b(noise(), 500 + 5200 * t * t) * .5) * (t * .85 + .15) * Math.min(1, (1 - t) * 24); }; }, .55),
      S('fuse', .3, () => { const b = bp(.3), p = glide(180, 900, .16); return t => { const g = Math.pow(t / .3, 1.6) * Math.min(1, (.3 - t) * 40); return (b(noise(), 400 + 14000 * t) * .9 + s(p(t)) * .55) * g; }; }, .60),
      S('fly', .62, () => { let ph = 0; return t => { ph += TAU * (520 + 620 * t + 40 * s(TAU * 9 * t)) / SR; return (s(ph) + .35 * s(2 * ph)) * (.45 + .55 * (s(TAU * 27 * t) > 0 ? 1 : .15)) * s(Math.PI * Math.min(1, t / .62)); }; }, .30),
      S('impact', .25, () => { const p = glide(520, 130, .03), l = lp(); return t => s(p(t)) * e(-t * 22) + l(noise(), 2600) * e(-t * 38) * .8; }, .62),
      S('glass', .75, () => this.shards(16, 2500, 9000, .07, 22), .52), S('crack', .28, () => this.shards(8, 3000, 8000, .025, 46), .40),
      S('rock', .42, () => { const l = lp(), p = glide(170, 80, .03); let k = 0; return t => { if (Math.random() < .03 * e(-t * 9)) k = noise(); k *= .78; return l(noise(), 1500) * e(-t * 26) * 1.4 + k * .8 * e(-t * 8) + s(p(t)) * e(-t * 20) * .9; }; }, .70),
      S('chain', .5, () => { const p = parts(1, [[2137, 1, 14], [3415, .8, 18], [4733, .6, 24], [6120, .4, 30], [7333, .3, 36]]), l = lp(); return t => p(t) + (t > .065 ? p(t - .065) * .7 : 0) + l(noise(), 5000) * e(-t * 90) * 2; }, .46),
      S('gloom', .42, () => { const a = glide(640, 110, .05), b = glide(150, 720, .10), l = lp(); return t => s(a(t)) * e(-t * 18) + (t > .10 ? s(b(t - .10)) * e(-(t - .10) * 15) * .9 : 0) + l(noise(), 800) * e(-t * 22) * .8; }, .60),
      S('spread', .55, () => { let ph = 0; const l = lp(); return t => { ph += TAU * (92 + 26 * s(TAU * 5 * t)) / SR; return l(Math.sign(s(ph)) * .8 + noise() * .3, 520) * s(Math.PI * Math.min(1, t / .55)); }; }, .55),
      S('smash', .5, () => { const l = lp(), p = glide(260, 70, .03), g = this.shards(9, 2200, 6400, .03, 26); return t => s(p(t)) * e(-t * 17) * 1.2 + l(noise(), 3200) * e(-t * 34) * 1.4 + g(t) * .25; }, .85),
      S('whoosh', .36, () => { const b = bp(.6); return t => b(noise(), 500 + 2600 * s(Math.PI * t / .36)) * Math.pow(s(Math.PI * t / .36), 2); }, .30),
      S('beat', .5, () => { const a = glide(95, 46, .04); return t => s(a(t)) * e(-t * 13) + (t > .17 ? s(a(t - .17)) * e(-(t - .17) * 15) * .75 : 0); }, .8),
      S('click', .06, () => { const p = glide(640, 420, .01); return t => s(p(t)) * e(-t * 70) * Math.min(1, t * 1200); }, .36),
    ];
    const run = () => { const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 9) jobs.shift()(); if (jobs.length) setTimeout(run, 4); else { this.ready = true; this.decode(); this.onReady?.(); } };
    run();
  },
  string(f, keep, bright) {             // a plucked string: a noise burst circulating through a short, slightly dull loop
    const n = Math.round(SR / f), d = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { y += bright * ((Math.random() * 2 - 1) - y); d[i] = y; }
    let i = 0, body = 0; return t => { const j = (i + 1) % n, v = d[i]; d[i] = keep * (.5 * d[i] + .5 * d[j]); i = j; body += .22 * (v - body); return (v * .8 + body * .6) * Math.min(1, t * 1600); };
  },
  shards(n, lo, hi, spread, dec) {
    const p = []; for (let i = 0; i < n; i++) p.push([lo + (hi - lo) * Math.random(), Math.random() * spread, .3 + Math.random() * .7, dec * (.6 + Math.random())]); let o = 0;
    return t => { let v = 0; for (const [f, t0, a, d] of p) if (t > t0) v += a * Math.sin(TAU * f * (t - t0)) * Math.exp(-(t - t0) * d); const x = Math.random() * 2 - 1, h = x - o; o = x; return v * .4 + h * Math.exp(-t * 34) * .9; };
  },
  decode() {
    if (typeof VOICE === 'undefined') return;
    for (const [k, uri] of Object.entries(VOICE)) { const s = atob(uri.split(',')[1]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); this.ac.decodeAudioData(b.buffer, r => { this.voices[k] = r; }, () => {})?.catch(() => {}); }
  },

  /* ---------- playing ---------- */
  shot(b, o = {}) {
    const ac = this.ac, { v = 1, rate = 1, when = 0, wet = 0, pan = 0, bus, len = 0 } = o; if (!b || !ac || this.live > 56) return;
    if (!bus && when > ac.currentTime + .10 && this.later.length < 160) { this.later.push([b, o]); return; }          // built when its time comes, see pump()
    const t = Math.max(ac.currentTime, when || 0), n = ac.createBufferSource(), g = ac.createGain(); n.buffer = b; n.playbackRate.value = rate; g.gain.value = v; n.connect(g); let o2 = g;
    if (len) { g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + len); g.gain.setTargetAtTime(0, t + len, .045); }
    if (pan && ac.createStereoPanner) { o2 = ac.createStereoPanner(); o2.pan.value = clamp(pan, -.8, .8); g.connect(o2); }
    o2.connect(bus || this.sfx); if (wet) o2.connect(this.wetBus(wet, bus === this.mus));
    this.live++; n.onended = () => { this.live--; n.disconnect(); g.disconnect(); if (o2 !== g) o2.disconnect(); }; n.start(t); if (len) n.stop(t + len + .3); return n;
  },
  wetBus(wet, music) {                  // one road into the room for each strength, shared by all sounds
    const k = (music ? 'm' : 's') + wet.toFixed(2); let g = this.wets.get(k); if (!g) { g = this.ac.createGain(); g.gain.value = wet; g.connect(music ? this.roomMIn : this.roomIn); this.wets.set(k, g); } return g;
  },
  pump() {                              // every frame: a big moment plays dozens of notes, and building them all at once would make the picture stutter
    if (!this.later.length || !this.ac) return; const due = this.ac.currentTime + .10; for (let i = 0; i < this.later.length;) { if (this.later[i][1].when <= due) this.shot(...this.later.splice(i, 1)[0]); else i++; }
  },
  note(inst, m, o = {}) { const i = this.inst[inst]; if (i) return this.shot(i.b, { ...o, rate: Math.pow(2, (m - i.m) / 12) }); },
  deg(d, oct = 72) {                    // step d of the current tune's five-note scale
    const key = (this.song?.key ?? 0), P = [0, 2, 4, 7, 9], q = ((d % 5) + 5) % 5; return oct + (key > 6 ? key - 12 : key) + P[q] + 12 * Math.floor(d / 5);
  },
  now() { return this.ac ? this.ac.currentTime : 0; },
  often(k, ms) { const t = performance.now(); if (t - (this.last[k] || 0) < ms) return true; this.last[k] = t; return false; },
  play(name, o = {}) {
    if (!this.ready || !Save.set.sfx) return; const f = this.fx[name]; if (f) f.call(this, o); else this.shot(this.buf[name], o);
  },
  fx: {
    match({ chain = 1, n = 3 }) {
      if (this.often('match' + chain, 50)) { this.shot(this.buf.pop, { v: .4, rate: 1.2 }); return; }          // several at once play the same notes: one is enough
      const t = this.now(), d = Math.min(chain - 1, 11), k = Math.min(n, 6), v = .62 + Math.min(.2, chain * .03); this.shot(this.buf.pop, { v: .75, rate: 1 + d * .05 });
      for (let i = 0; i < k; i++) { this.note('mar', this.deg(d + i), { v: v * (1 - i * .06), when: t + i * .042, wet: .16 }); this.note('bell', this.deg(d + i, 84), { v: .13 + chain * .012, when: t + i * .042, wet: .25 }); }
    },
    pop({ k = 0 }) { if (this.often('pop', 26)) return; const t = performance.now(); this.popN = t - (this.popT || 0) < 260 ? this.popN + 1 : 0; this.popT = t; this.note('kal', this.deg(Math.min(this.popN, 14)), { v: .34, wet: .12, pan: rnd(-.4, .4) }); this.shot(this.buf.pop, { v: .24, rate: rnd(.9, 1.3) }); },
    land({ n = 4 }) { if (!this.often('land', 34)) this.shot(this.buf.land, { v: rnd(.35, .6), rate: rnd(.86, 1.18), pan: (n - 4) * .12 }); },
    make({ sp }) {
      const t = this.now(), run = { [SP.PRISM]: [0, 2, 4, 5, 7, 9, 10], [SP.BOOM]: [0, 2, 4, 5], [SP.COMET]: [4, 5, 7] }[sp] || [2, 4, 5]; run.forEach((d, i) => this.note(sp === SP.COMET ? 'kal' : 'bell', this.deg(d, 79), { v: .34, when: t + i * .05, wet: .5 }));
      if (sp === SP.PRISM) { this.shot(this.buf.rise, { v: .5, rate: 1.7, wet: .3 }); this.duck(.55, 500); } else if (sp === SP.BOOM) this.shot(this.buf.tom, { v: .5 }); else this.shot(this.buf.fuse, { v: .35, rate: 1.4 });
    },
    line({ mega }) { if (this.often('line', 40)) return; this.shot(this.buf[mega ? 'mega' : 'line'], { v: mega ? .85 : .78, rate: rnd(.95, 1.07), wet: .22 }); if (mega) this.duck(.4, 500); },
    boom({ big }) { if (this.often('boom', 45)) return; this.shot(this.buf[big ? 'big' : 'boom'], { v: big ? 1 : .88, rate: rnd(.93, 1.06), wet: .28 }); this.shot(this.buf.glass, { v: .25, rate: rnd(.8, 1), wet: .3 }); this.duck(big ? .3 : .45, big ? 700 : 380); },
    prism({ n = 8 }) { this.shot(this.buf.rise, { v: .62, rate: clamp(1000 / (240 + n * 46), .6, 2.4), wet: .35 }); this.duck(.45, 500 + n * 40); },
    zap({ k = 0 }) { if (this.often('zap', 24)) return; this.note('box', this.deg(k, 72), { v: .42, wet: .3, pan: rnd(-.5, .5) }); this.shot(this.buf.crack, { v: .22, rate: rnd(1.1, 1.5) }); },
    nova() { const t = this.now(); this.shot(this.buf.rise, { v: .8, rate: 2.35 }); this.shot(this.buf.big, { v: 1, when: t + .42, rate: .85, wet: .5 }); for (let i = 0; i < 12; i++) this.note('bell', this.deg(i, 72), { v: .3, when: t + .46 + i * .055, wet: .6 }); this.duck(.2, 1300); },
    fuse({ kind }) { this.shot(this.buf.fuse, { v: .9, rate: kind === 'mega' ? .72 : 1.5, wet: .2 }); this.duck(.5, 500); },
    fly() { if (!this.often('fly', 60)) this.shot(this.buf.fly, { v: .55, rate: rnd(.92, 1.1), wet: .15 }); },
    impact() { if (!this.often('impact', 40)) this.shot(this.buf.impact, { v: .8, rate: rnd(.92, 1.1) }); },
    glass() { if (!this.often('glass', 34)) this.shot(this.buf.glass, { v: rnd(.55, .75), rate: rnd(.88, 1.15), wet: .18, pan: rnd(-.4, .4) }); },
    crack() { if (!this.often('crack', 34)) this.shot(this.buf.crack, { v: .7, rate: rnd(.85, 1.1) }); },
    rock({ left }) { if (!this.often('rock', 40)) this.shot(this.buf.rock, { v: left ? .65 : .9, rate: left ? rnd(1.1, 1.3) : rnd(.85, 1), wet: .1 }); },
    chain() { if (!this.often('chain', 40)) this.shot(this.buf.chain, { v: .75, rate: rnd(.92, 1.1), wet: .15 }); },
    gloom() { if (!this.often('gloom', 40)) this.shot(this.buf.gloom, { v: .8, rate: rnd(.85, 1.15) }); },
    lantern() { const t = this.now(); [0, 2, 3, 5, 7].forEach((d, i) => this.note('box', this.deg(d, 72), { v: .5, when: t + i * .075, wet: .5 })); this.duck(.55, 600); },
    collect({ p = 0 }) { if (!this.often('collect', 30)) this.note('bell', this.deg(Math.round(p * 9), 84), { v: .17, wet: .2 }); },
    goal() { const t = this.now(); [0, 2, 4, 5].forEach((d, i) => this.note('box', this.deg(d, 84), { v: .4, when: t + i * .06, wet: .5 })); },
    spend({ k = 0 }) { this.spendN = this.often('spendRun', 600) ? (this.spendN || 0) + 1 : 0; this.last.spendRun = performance.now(); this.note('mar', this.deg(this.spendN, 72), { v: .5, wet: .2 }); this.shot(this.buf.swap, { v: .4, rate: 1.3 }); },
    shuffle() { const t = this.now(); for (let i = 0; i < 9; i++) this.shot(this.buf.land, { v: .7, when: t + i * .045, rate: .7 + i * .07 }); this.shot(this.buf.whoosh, { v: .9, rate: .7 }); },
    star({ n = 0 }) { const t = this.now(), r = [0, 2, 4][n] ?? 4; [0, 2, 4].forEach((d, i) => this.note('bell', this.deg(r + d, 72), { v: .42, when: t + i * .012, wet: .6 })); this.shot(this.buf.impact, { v: .6, rate: 1 + n * .12 }); this.shot(this.buf.glass, { v: .3, rate: 1.2, wet: .3 }); },
    win() { const t = this.now(), q = .125; [[0, 0], [1, 0], [2, 2], [3, 4], [5, 2], [6, 4], [8, 5], [8, 7], [8, 9]].forEach(([s, d]) => { this.note('mar', this.deg(d, 72), { v: .55, when: t + s * q, wet: .25 }); this.note('bell', this.deg(d, 84), { v: .2, when: t + s * q, wet: .5 }); }); [0, 3, 6, 8].forEach(s => { this.note('bass', this.deg(0, 36), { v: .55, when: t + s * q }); this.shot(this.buf.kick, { v: .5, when: t + s * q }); }); this.duck(.12, 1900); },
    lose() { const t = this.now(); [[0, 4], [2, 3], [4, 2], [7, 0]].forEach(([s, d]) => this.note('kal', this.deg(d, 60), { v: .6, when: t + s * .13, wet: .4 })); this.duck(.2, 1500); },
    pick() { this.shot(this.buf.pick, { v: .7 }); },
    spread() { this.shot(this.buf.spread, { v: .5, wet: .2 }); },
    pip() { const t = this.now(); [0, 1].forEach(i => this.note('pan', this.deg(5 + i * 2, 72), { v: .12, when: t + i * .07 })); },
  },
  say(word) { const b = this.voices[word]; if (!b || !Save.set.voice) return false; this.shot(b, { bus: this.say_ }); this.duck(.38, b.duration * 620); return true; },

  /* ---------- the band ---------- */
  chord(name) {
    const m = name.match(/^([A-G][#b]?)(m?)/), r = midi(m[1].toLowerCase() + '3') , q = m[2] ? 3 : 4; return { r, n: [r, r + q, r + 7, r + 12].map(x => (x > 57 ? x - 12 : x)).sort((a, b) => a - b), root: r };
  },
  music(name) {
    if (this.songName === name) return; this.songName = name; const S = SONGS[name]; this.stop(); if (!S) { this.song = null; return; }
    if (!S.parts) S.parts = ['A', 'B'].map(k => { const [ch, mel] = S[k], bars = ch.split(' ').map(b => { const c = b.split('/').map(x => this.chord(x)); return [c[0], c[1] || c[0]]; }), lead = mel.split('|').map(b => { let at = 0; return b.trim().split(' ').map(x => { const [n, l] = x.split(':'), o = { at, len: +l, m: n === '-' ? 0 : midi(n) }; at += +l; return o; }).filter(o => o.m); }); return { bars, lead }; });
    this.song = S; this.pos = 0; this.next = 0; this.apply();
  },
  stop() { for (const n of this.held || []) try { n.stop(this.ac.currentTime + .25); } catch (e) {} this.held = []; },
  tension(on) { this.tense = on; },
  // the arrangement: which part, which lead instrument, and how full the band is in each eight bars
  form: [{ p: 0, l: 0, mel: 1, drum: 0, pad: 1 }, { p: 0, l: 1, mel: 1, drum: 1, pad: 1 }, { p: 1, l: 0, mel: 1, drum: 1, pad: 1 }, { p: 0, l: 0, mel: 0, drum: 1, pad: 1 }, { p: 1, l: 1, mel: 1, drum: 0, pad: 1 }, { p: 0, l: 0, mel: 1, drum: 1, pad: 1, both: 1 }],
  tick() {                              // called often; writes notes a moment ahead of time
    const S = this.song, ac = this.ac; if (!S || !this.ready || !ac || ac.state !== 'running' || !Save.set.music) { this.next = 0; return; }
    if (!this.next || this.next < ac.currentTime - .2) this.next = ac.currentTime + .08;
    while (this.next < ac.currentTime + .30) { this.step(S, this.next); this.next += 60 / (S.bpm * (this.tense ? 1.10 : 1)) / 4; this.pos++; }
  },
  step(S, t) {
    const bar = Math.floor(this.pos / 16), st = this.pos % 16, f = this.form[Math.floor(bar / 8) % this.form.length], P = S.parts[f.p], b = bar % 8, ch = P.bars[b][st < 8 ? 0 : 1], sx = 60 / S.bpm / 4, bus = this.mus, swing = st % 2 ? sx * .10 : 0; t += swing;
    const on = (p, k = st) => p && p[k] !== '.' && p[k] !== undefined;
    if (f.mel) for (const n of P.lead[b]) if (n.at === st) {
      const inst = S.lead[f.l], long = inst === 'flute'; this.note(inst, n.m, { v: { flute: .20, mar: .42, kal: .44, box: .34, bell: .28, pan: .36, gtr: .46 }[inst], when: t, wet: .28, bus, len: long ? n.len * sx * .92 : 0 }); if (f.both && S.lead[1 - f.l]) this.note(S.lead[1 - f.l], n.m + (n.m > 80 ? -12 : 0), { v: .13, when: t, wet: .3, bus, len: n.len * sx * .9 });
    }
    if (on(S.compPat)) { const c = S.compPat[st], v = { uke: .24, gtr: .26, pizz: .22, kal: .24 }[S.comp], up = f.mel ? 12 : 24; if (c === 'x') ch.n.forEach((m, i) => this.note(S.comp, m + 12, { v: v * .72, when: t + i * .011, bus, wet: .1, pan: -.22 })); else this.note(S.comp, ch.n[+c % ch.n.length] + (up === 24 && st % 4 === 0 ? 24 : 12), { v, when: t, bus, wet: .18, pan: st % 4 ? .28 : -.28 }); }
    if (on(S.bassPat)) { const c = S.bassPat[st], r = ch.root > 53 ? ch.root - 24 : ch.root - 12; this.note('bass', r + { 0: 0, 5: 7, 8: 12 }[c] - (r + 7 > 48 && c === '5' ? 12 : 0), { v: .52, when: t, bus }); }
    if (f.pad && st % 8 === 0 && (st === 0 || P.bars[b][0] !== P.bars[b][1])) this.padOn(ch, t, sx * (P.bars[b][0] !== P.bars[b][1] ? 8 : 16), .055 * S.pad);
    const dr = f.drum || this.tense; if (dr) { if (on(S.kick)) this.shot(this.buf.kick, { v: .50, when: t, bus }); if (on(S.snap)) this.shot(this.buf.snap, { v: .40, when: t, bus, wet: .15 }); if (on(S.tom) && b % 2) this.shot(this.buf.tom, { v: .34, when: t, bus }); }
    if (on(S.shk)) this.shot(this.buf.shk, { v: (st % 4 ? .34 : .5) * (dr ? 1 : .55), when: t, bus, pan: .3 }); if (on(S.bells)) this.shot(this.buf.bells, { v: st % 4 ? .3 : .5, when: t, bus, pan: -.3 });
    if (this.tense && st % 4 === 0) this.shot(this.buf.beat, { v: st % 8 ? .28 : .42, when: t, bus });
  },
  padOn(ch, t, len, v) {
    const ac = this.ac, i = this.inst.pad; if (!i) return;
    for (const m of ch.n.slice(0, 3)) { const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = i.b; n.loop = true; n.playbackRate.value = Math.pow(2, (m + 12 - i.m) / 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(.5, len * .3)); g.gain.setValueAtTime(v, t + len * .8); g.gain.linearRampToValueAtTime(0, t + len + .35); n.connect(g); g.connect(this.mus); n.start(t); n.stop(t + len + .4); (this.held = this.held || []).push(n); n.onended = () => { this.held = this.held.filter(x => x !== n); g.disconnect(); }; }
  },
};
if (typeof document !== 'undefined') {
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, () => Sound.unlock(), true);
  document.addEventListener('visibilitychange', () => (document.hidden ? Sound.sleep() : Sound.wake()));
  for (const ev of ['pageshow', 'focus']) window.addEventListener(ev, () => Sound.wake());
  setInterval(() => { Sound.tick(); Sound.pump(); }, 70);
}
