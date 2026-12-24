/* ============================================================
   RULES ENGINE
   Pure game logic: no graphics, no timers. The game, the tests and
   the balance bot all run this same file.

   A turn returns a list of steps for the view to play back:
     swap | wave (matches, blasts) | fall | lantern | spread | shuffle
   Every event inside a wave carries `t`, its offset in milliseconds,
   so chain reactions ripple across the board instead of popping at once.
   ============================================================ */
const SP = { NONE: 0, H: 1, V: 2, BOOM: 3, COMET: 4, PRISM: 5, LANTERN: 6 };
const GLOOM = 9;                       // block value; 1..3 = geode layers
const COLOR_KEYS = 'roygbp';           // ruby, amber, citrine, emerald, sapphire, amethyst
const BEAM_STEP = 34;                  // ms a line blast needs to cross one cell

/* ---------- Level text -> topology ---------- */
function parseLevel(def) {
  const rows = def.map.trim().split('\n').map(s => s.trim());
  const R = rows.length, C = Math.max(...rows.map(s => s.length)), N = R * C;
  const T = {
    R, C, N,
    hole: new Uint8Array(N), exit: new Uint8Array(N),
    L: new Int16Array(N).fill(-1), Rt: new Int16Array(N).fill(-1),
    U: new Int16Array(N).fill(-1), D: new Int16Array(N).fill(-1),
    above: new Int16Array(N).fill(-1), below: new Int16Array(N).fill(-1),
    order: [], live: [],
  };
  const start = { glass: new Uint8Array(N), chain: new Uint8Array(N), block: new Uint8Array(N), lantern: [] };
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, ch = rows[r][c] || '-';
    if (ch === '-') { T.hole[i] = 1; continue; }
    T.live.push(i);
    if (ch === 'g' || 'abcX%'.includes(ch)) start.glass[i] = 1;
    if (ch === 'G' || ch === 'Y') start.glass[i] = 2;
    if ('123'.includes(ch)) start.block[i] = +ch;
    if ('abc'.includes(ch)) start.block[i] = 'abc'.indexOf(ch) + 1;
    if (ch === '*' || ch === '%') start.block[i] = GLOOM;
    if ('xXY'.includes(ch)) start.chain[i] = 1;
    if (ch === 'L') start.lantern.push(i);
  }
  for (let c = 0; c < C; c++) {
    let prev = -1;
    for (let r = 0; r < R; r++) {
      const i = r * C + c; if (T.hole[i]) continue;
      T.above[i] = prev; if (prev >= 0) T.below[prev] = i;
      prev = i;
      if (c > 0 && !T.hole[i - 1]) T.L[i] = i - 1;
      if (c < C - 1 && !T.hole[i + 1]) T.Rt[i] = i + 1;
      if (r > 0 && !T.hole[i - C]) T.U[i] = i - C;
      if (r < R - 1 && !T.hole[i + C]) T.D[i] = i + C;
    }
    if (prev >= 0 && (!def.exits || def.exits.includes(c))) T.exit[prev] = 1;
  }
  for (let i = N - 1; i >= 0; i--) if (!T.hole[i]) T.order.push(i);
  return { T, start };
}

function parseGoals(def, start) {
  const count = (a, f) => { let n = 0; for (const v of a) if (f(v)) n++; return n; };
  return def.goals.split(' ').map(tok => {
    const m = tok.match(/^([a-z]+)(\d*)$/), k = m[1], n = +m[2];
    if (k.length === 1) return { k: 'c' + COLOR_KEYS.indexOf(k), n };
    if (k === 'glass') return { k, n: count(start.glass, v => v > 0) };
    if (k === 'geode') return { k, n: count(start.block, v => v > 0 && v < GLOOM) };
    if (k === 'gloom') return { k, n: count(start.block, v => v === GLOOM), live: true };
    if (k === 'chain') return { k, n: count(start.chain, v => v > 0) };
    return { k, n };                   // score, lantern, line, boom, comet, prism
  }).map(g => ({ ...g, left: g.n }));
}

class Game {
  constructor(def, seed = 1) {
    const { T, start } = parseLevel(def);
    this.def = def; this.T = T;
    this.s = (seed * 2654435761) >>> 0;
    this.palette = [...def.colors].map(ch => COLOR_KEYS.indexOf(ch));
    this.comets = !!def.comets;        // 2x2 squares make a Comet once it has been introduced
    this.glass = start.glass; this.chain = start.chain; this.block = start.block;
    this.gem = new Array(T.N).fill(null);
    this.goals = parseGoals(def, start);
    this.moves = def.moves; this.score = 0; this.status = 'play';
    this.nextId = 1; this.chainN = 0; this.assist = 0;
    this.lanternsToSpawn = (this.goals.find(g => g.k === 'lantern')?.n || 0) - start.lantern.length;
    this.rec = true;                   // bots switch event recording off
    this.src = 1; this.gloomHit = false; this.usedMove = false;
    for (const i of start.lantern) this.gem[i] = this._gem(-1, SP.LANTERN);
    this._fill(def);
  }

  clone() {
    const g = Object.create(Game.prototype);
    Object.assign(g, this);
    g.glass = this.glass.slice(); g.chain = this.chain.slice(); g.block = this.block.slice();
    g.gem = this.gem.slice();          // gem objects are never mutated, only replaced
    g.goals = this.goals.map(o => ({ ...o }));
    g.aimed = null;
    return g;
  }

  /* ---------- small helpers ---------- */
  rand() {
    this.s = (this.s + 0x6D2B79F5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  rint(n) { return Math.floor(this.rand() * n); }
  _gem(color, sp = 0, extra) { return { id: this.nextId++, color, sp, ...extra }; }
  row(i) { return Math.floor(i / this.T.C); }
  col(i) { return i % this.T.C; }
  dist(a, b) { return Math.hypot(this.row(a) - this.row(b), this.col(a) - this.col(b)); }
  at(r, c) { const T = this.T; return r < 0 || c < 0 || r >= T.R || c >= T.C || T.hole[r * T.C + c] ? -1 : r * T.C + c; }
  goal(k) { return this.goals.find(g => g.k === k); }
  needs(k) { const g = this.goal(k); return !!g && g.left > 0; }
  _color(i) {                          // colour a cell can match with, or -1
    if (i < 0) return -1;
    const g = this.gem[i];
    return g && !this.block[i] && !g.primed ? g.color : -1;
  }

  /* ---------- setting up the board ---------- */
  _fill(def) {
    const T = this.T, fix = def.fix ? def.fix.trim().split('\n').map(s => s.trim()) : null, set = new Set();
    for (const [r, c, sp, ch] of def.pre || []) {
      this.gem[r * T.C + c] = this._gem(sp === 'PRISM' ? -1 : COLOR_KEYS.indexOf(ch), SP[sp]); set.add(r * T.C + c);
    }
    for (let tries = 0; ; tries++) {
      for (const i of T.live) {
        if (this.block[i] || set.has(i) || this.gem[i]?.sp === SP.LANTERN) continue;
        const ch = fix && fix[this.row(i)]?.[this.col(i)];
        if (ch && COLOR_KEYS.includes(ch)) { this.gem[i] = this._gem(COLOR_KEYS.indexOf(ch)); continue; }
        this.gem[i] = null;
        let color, guard = 0;
        do { color = this.palette[this.rint(this.palette.length)]; }
        while (guard++ < 40 && this._wouldMatch(i, color));
        this.gem[i] = this._gem(color);
      }
      if (tries > 200 || (!this._groups().length && this.hasMove())) break;
    }
  }
  _wouldMatch(i, color) {
    const keep = this.gem[i];
    this.gem[i] = { color, sp: 0 };
    const hit = this._matchAt(i);
    this.gem[i] = keep;
    return hit;
  }

  /* ---------- finding matches ---------- */
  _matchAt(i) {
    const T = this.T, k = this._color(i);
    if (k < 0) return false;
    let n = 1, j;
    for (j = T.L[i]; j >= 0 && this._color(j) === k; j = T.L[j]) n++;
    for (j = T.Rt[i]; j >= 0 && this._color(j) === k; j = T.Rt[j]) n++;
    if (n >= 3) return true;
    n = 1;
    for (j = T.U[i]; j >= 0 && this._color(j) === k; j = T.U[j]) n++;
    for (j = T.D[i]; j >= 0 && this._color(j) === k; j = T.D[j]) n++;
    if (n >= 3) return true;
    if (!this.comets) return false;
    for (const [h, v] of [[T.L, T.U], [T.L, T.D], [T.Rt, T.U], [T.Rt, T.D]]) {
      const a = h[i], b = v[i];
      if (a >= 0 && b >= 0 && v[a] >= 0 && this._color(a) === k && this._color(b) === k && this._color(v[a]) === k) return true;
    }
    return false;
  }

  // Joined shapes of one colour. `pref` = the swapped cells: the new special appears there.
  _groups(pref = []) {
    const T = this.T, runs = [];
    for (const i of T.live) {
      const k = this._color(i); if (k < 0) continue;
      for (const [back, fwd, dir] of [[T.L, T.Rt, 'h'], [T.U, T.D, 'v']]) {
        if (back[i] >= 0 && this._color(back[i]) === k) continue;
        const cells = [i];
        for (let j = fwd[i]; j >= 0 && this._color(j) === k; j = fwd[j]) cells.push(j);
        if (cells.length >= 3) runs.push({ cells, dir });
      }
      if (this.comets) {
        const a = T.Rt[i], b = T.D[i];
        if (a >= 0 && b >= 0 && T.D[a] >= 0 && this._color(a) === k && this._color(b) === k && this._color(T.D[a]) === k)
          runs.push({ cells: [i, a, b, T.D[a]], dir: 'q' });
      }
    }
    const owner = new Map(), groups = [];
    for (const run of runs) {
      let g = null;
      for (const i of run.cells) {
        const o = owner.get(i);
        if (!o || o === g) continue;
        if (!g) { g = o; continue; }
        for (const x of o.cells) { g.cells.add(x); owner.set(x, g); }   // merge two shapes
        g.runs.push(...o.runs); groups.splice(groups.indexOf(o), 1);
      }
      if (!g) { g = { cells: new Set(), runs: [] }; groups.push(g); }
      for (const i of run.cells) { g.cells.add(i); owner.set(i, g); }
      g.runs.push(run);
    }
    for (const g of groups) {
      const h = g.runs.filter(r => r.dir === 'h'), v = g.runs.filter(r => r.dir === 'v');
      const long = a => a.reduce((m, r) => (r.cells.length > (m?.cells.length || 0) ? r : m), null);
      const H = long(h), V = long(v), hn = H?.cells.length || 0, vn = V?.cells.length || 0;
      let from = g.runs[0], sp = 0, at = -1;
      if (hn >= 5 || vn >= 5) { sp = SP.PRISM; from = hn >= 5 ? H : V; }
      else if (hn && vn) { sp = SP.BOOM; at = H.cells.find(i => V.cells.includes(i)) ?? -1; }
      else if (hn === 4) { sp = SP.V; from = H; }
      else if (vn === 4) { sp = SP.H; from = V; }
      else if (g.runs.some(r => r.dir === 'q')) { sp = SP.COMET; from = g.runs.find(r => r.dir === 'q'); }
      g.color = this._color(from.cells[0]);
      g.sp = sp;
      const free = i => i >= 0 && !this.chain[i] && this.gem[i].sp !== SP.BOOM;
      const p = pref.find(i => g.cells.has(i) && free(i));
      g.at = p ?? (free(at) ? at : from.cells.find((i, n) => n >= (from.cells.length >> 1) && free(i)) ?? [...g.cells].find(free) ?? -1);
      if (g.at < 0) g.sp = 0;
    }
    return groups;
  }

  /* ---------- legal moves ---------- */
  canGrab(i) { return i >= 0 && !!this.gem[i] && !this.block[i] && !this.chain[i]; }
  adjacent(i, j) { const T = this.T; return T.L[i] === j || T.Rt[i] === j || T.U[i] === j || T.D[i] === j; }
  isCombo(a, b) {
    if (!a || !b || a.sp === SP.LANTERN || b.sp === SP.LANTERN) return false;
    if (a.sp === SP.PRISM || b.sp === SP.PRISM) return true;
    return a.sp > 0 && b.sp > 0;
  }
  isMove(i, j) {
    if (!this.canGrab(i) || !this.canGrab(j)) return false;
    const a = this.gem[i], b = this.gem[j];
    if (this.isCombo(a, b)) return true;
    if (a.color === b.color) return false;
    this.gem[i] = b; this.gem[j] = a;
    const ok = this._matchAt(i) || this._matchAt(j);
    this.gem[i] = a; this.gem[j] = b;
    return ok;
  }
  listMoves() {
    const T = this.T, out = [];
    for (const i of T.live) {
      if (T.Rt[i] >= 0 && this.isMove(i, T.Rt[i])) out.push([i, T.Rt[i]]);
      if (T.D[i] >= 0 && this.isMove(i, T.D[i])) out.push([i, T.D[i]]);
    }
    return out;
  }
  hasMove() {
    const T = this.T;
    for (const i of T.live)
      if ((T.Rt[i] >= 0 && this.isMove(i, T.Rt[i])) || (T.D[i] >= 0 && this.isMove(i, T.D[i]))) return true;
    return false;
  }

  /* ---------- a wave: everything that goes off together ---------- */
  _begin() { this.q = []; this.ev = []; this.seen = new Set(); this.tEnd = 0; }
  _at(t, op, i, a, b, c) {
    const q = this.q; let n = q.length;
    while (n > 0 && q[n - 1][0] > t) n--;
    q.splice(n, 0, [t, op, i, a, b, c]);
  }
  _emit(e, t, o) { if (t > this.tEnd) this.tEnd = t; if (this.rec) this.ev.push({ e, t, ...o }); }
  _pts(n, t, i, o) { this.score += n; if (this.rec) this._emit('pts', t, { n, i, ...o }); this._goalScore(); }
  _goalScore() { const g = this.goal('score'); if (g) g.left = Math.max(0, g.n - this.score); }
  _goal(k, i, t, id) {
    const g = this.goal(k);
    if (!g || g.left <= 0) return;
    g.left--;
    if (this.rec) this._emit('goal', t, { g: this.goals.indexOf(g), k, i, id });
  }
  _run() {
    while (this.q.length) {
      const [t, op, i, a, b, c] = this.q.shift();
      if (op === 'hit') this._hit(i, t, a, b);
      else if (op === 'line') this._line(i, t, a, b);
      else if (op === 'boom') this._boom(i, t, a, b);
      else if (op === 'comet') this._comet(i, t, a, b);
      else if (op === 'land') this._land(i, t, a, b);
      else if (op === 'arm') this._arm(i, t, a, b);
      else if (op === 'det') { if (this.gem[i]?.id === a) this._hit(i, t, this.src++, 1); }
      else if (op === 'around') this._around(i, t, a);
    }
    for (const i of this.T.live) {      // new specials were protected during the wave
      const g = this.gem[i];
      if (g?.fresh) this.gem[i] = { id: g.id, color: g.color, sp: g.sp };
    }
    const step = { k: 'wave', ev: this.ev, dur: this.tEnd, chain: this.chainN };
    this.ev = [];
    return step;
  }

  // how: 0 matched, 1 blasted, 2 next to a match, 3 zapped by a Prism Orb
  _hit(i, t, src, how, to = -1) {
    const T = this.T;
    if (i < 0 || T.hole[i]) return;
    const tag = src * 128 + i;
    if (this.seen.has(tag)) return;
    const b = this.block[i];
    if (how === 2 && !b) return;
    this.seen.add(tag);
    const mult = Math.max(1, this.chainN);
    if (b === GLOOM) {
      this.block[i] = 0; this.gloomHit = true;
      this._emit('gloom', t, { i }); this._pts(100, t, i, { small: 1 }); this._goal('gloom', i, t);
      return;
    }
    if (b) {
      this.block[i] = b - 1;
      this._emit('geode', t, { i, left: b - 1 }); this._pts(100, t, i, { small: 1 });
      if (b === 1) this._goal('geode', i, t);
      return;
    }
    const g = this.gem[i];
    if (g) {
      if (g.fresh || g.primed) return;
      if (this.chain[i]) {
        this.chain[i]--;
        this._emit('chain', t, { i, left: this.chain[i] }); this._pts(80, t, i, { small: 1 });
        if (!this.chain[i]) this._goal('chain', i, t);
        return;
      }
      if (g.sp === SP.LANTERN) { this._glassHit(i, t); return; }
      if (g.sp === SP.BOOM) {           // bang once now, once more when the board settles
        this.gem[i] = { id: g.id, color: g.color, sp: SP.BOOM, primed: g.rad || 1 };
        this._emit('prime', t, { i, id: g.id, color: g.color });
        this._at(t + 50, 'boom', i, 1, g.color);
        this._glassHit(i, t);
        return;
      }
      this.gem[i] = null;
      if (g.color >= 0) this._goal('c' + g.color, i, t, g.id);
      this._emit('pop', t, { i, id: g.id, color: g.color, sp: g.sp, how, to });
      if (how) this._pts(60 * mult, t, i, { small: 1, color: g.color });
      if (g.sp === SP.H || g.sp === SP.V) this._at(t + 20, 'line', i, g.sp, g.color);
      else if (g.sp === SP.COMET) this._at(t + 20, 'comet', i, 0, g.color);
      else if (g.sp === SP.PRISM) this._prism(i, t + 40, this._commonColor());
      if (how === 3) this._around(i, t, src);
    }
    this._glassHit(i, t);
  }
  _glassHit(i, t) {
    if (!this.glass[i]) return;
    this.glass[i]--;
    this._emit('glass', t, { i, left: this.glass[i] }); this._pts(100, t, i, { small: 1 });
    if (!this.glass[i]) this._goal('glass', i, t);
  }
  _around(i, t, src) {
    const T = this.T;
    for (const j of [T.L[i], T.Rt[i], T.U[i], T.D[i]]) if (j >= 0 && this.block[j]) this._hit(j, t, src, 2);
  }

  /* ---------- special effects ---------- */
  _line(i, t, sp, color, quiet) {
    const { R, C } = this.T, r = this.row(i), c = this.col(i), src = this.src++;
    if (!quiet) this._emit('beam', t, { i, dir: sp === SP.H ? 'h' : 'v', color });
    this._hit(i, t, src, 1);
    const n = sp === SP.H ? C : R;
    for (let d = 1; d < n; d++) for (const s of [-1, 1]) {
      const j = sp === SP.H ? this.at(r, c + s * d) : this.at(r + s * d, c);
      if (j >= 0) this._at(t + d * BEAM_STEP, 'hit', j, src, 1);
    }
  }
  _boom(i, t, rad, color) {
    const r = this.row(i), c = this.col(i), src = this.src++;
    this._emit('boom', t, { i, rad, color });
    for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
      const j = this.at(r + dr, c + dc);
      if (j >= 0) this._at(t + 14 + Math.hypot(dr, dc) * 26, 'hit', j, src, 1);
    }
  }
  _comet(i, t, carry, color) {
    const T = this.T, src = this.src++;
    this._emit('launch', t, { i, color });
    for (const j of [T.L[i], T.Rt[i], T.U[i], T.D[i]]) if (j >= 0) this._at(t + 30, 'hit', j, src, 1);
    const j = this._cometTarget(i);
    const dur = 420 + Math.min(320, this.dist(i, j) * 45);
    this._emit('comet', t + 60, { i, to: j, dur, color, carry });
    this._at(t + 60 + dur, 'land', j, carry, color);
  }
  _land(i, t, carry, color) {
    this.aimed?.delete(i);
    this._emit('impact', t, { i, color });
    if (carry === SP.BOOM) this._boom(i, t, 1, color);
    else if (carry) this._line(i, t, this._bestLine(i, carry), color);
    else { this._hit(i, t, this.src++, 1); this._around(i, t, this.src++); }
  }
  _cometTarget(from) {                  // a Comet always flies to something useful
    this.aimed = this.aimed || new Set();
    let best = [], top = -1;
    for (const i of this.T.live) {
      if (i === from || this.aimed.has(i)) continue;
      const g = this.gem[i], b = this.block[i];
      let w = 0;
      if (b === GLOOM) w = 9;
      else if (b) w = this.needs('geode') ? 8 : 4;
      else if (this.glass[i] && this.needs('glass')) w = 8;
      else if (this.chain[i]) w = this.needs('chain') ? 8 : 5;
      else if (g && !g.sp && this.needs('lantern') && this.gem[this.T.above[i]]?.sp === SP.LANTERN) w = 7;
      else if (g && !g.sp && g.color >= 0 && this.needs('c' + g.color)) w = 6;
      else if (g && !g.sp) w = 1;
      if (this.needs('lantern') && b && this._lanternAbove(i)) w += 3;
      if (w > top) { top = w; best = [i]; } else if (w === top) best.push(i);
    }
    const j = best.length ? best[this.rint(best.length)] : from;
    this.aimed.add(j);
    return j;
  }
  _lanternAbove(i) { for (let j = this.T.above[i]; j >= 0; j = this.T.above[j]) if (this.gem[j]?.sp === SP.LANTERN) return true; return false; }
  _bestLine(i, fallback) {
    const worth = j => (this.block[j] ? 3 : 0) + (this.glass[j] ? 3 : 0) + (this.chain[j] ? 2 : 0) +
      (this.gem[j]?.color >= 0 && this.needs('c' + this.gem[j].color) ? 1 : 0);
    let h = 0, v = 0;
    for (const j of this.T.live) {
      if (this.row(j) === this.row(i)) h += worth(j);
      if (this.col(j) === this.col(i)) v += worth(j);
    }
    return h > v ? SP.H : v > h ? SP.V : fallback;
  }
  _commonColor() {
    const n = {};
    for (const i of this.T.live) { const k = this._color(i); if (k >= 0) n[k] = (n[k] || 0) + (this.needs('c' + k) ? 1.6 : 1); }
    return +(Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? this.palette[0]);
  }
  _targets(i, color) {
    return this.T.live.filter(j => j !== i && this._color(j) === color)
      .map(j => [this.dist(i, j) + this.rand() * 2.5, j]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
  }
  _prism(i, t, color) {
    const src = this.src++, list = this._targets(i, color);
    this._emit('prism', t, { i, color, n: list.length });
    list.forEach((j, k) => {
      const tz = t + 170 + k * 44;
      this._emit('zap', tz, { i, to: j, color, id: this.gem[j].id, k });
      this._at(tz + 70, 'hit', j, src, 3);
    });
  }
  _prismMake(i, t, color, sp) {         // Prism Orb + special: the whole colour becomes that special
    const list = this._targets(i, color), t2 = t + 170 + list.length * 50 + 260;
    this._emit('prism', t, { i, color, n: list.length });
    list.forEach((j, k) => {
      this._emit('zap', t + 170 + k * 50, { i, to: j, color, id: this.gem[j].id, k });
      this._at(t + 230 + k * 50, 'arm', j, sp, k);
      this._at(t2 + k * 80, 'det', j, this.gem[j].id);
    });
  }
  _arm(i, t, sp, k) {
    const g = this.gem[i];
    if (!g || g.sp || this.chain[i]) return;
    if (sp === SP.H || sp === SP.V) sp = k % 2 ? SP.H : SP.V;
    this.gem[i] = { id: g.id, color: g.color, sp };
    this._emit('arm', t, { i, id: g.id, sp, color: g.color });
  }

  /* ---------- two specials swapped together ---------- */
  _combo(i, j) {                        // j = where the player swiped to
    const a = this.gem[j], b = this.gem[i];
    const isLine = g => g.sp === SP.H || g.sp === SP.V;
    const has = sp => a.sp === sp || b.sp === sp;
    const eat = (cell, t = 0) => {
      const g = this.gem[cell]; this.gem[cell] = null;
      if (g.color >= 0) this._goal('c' + g.color, cell, t, g.id);
      this._emit('pop', t, { i: cell, id: g.id, color: g.color, sp: g.sp, how: 4, to: j });
      this._glassHit(cell, t);
    };
    this._begin(); this.chainN = 1;
    if (a.sp === SP.PRISM && b.sp === SP.PRISM) {
      eat(i); eat(j);
      this._emit('nova', 0, { i: j }); this._pts(2000, 0, j, { big: 1 });
      const src = this.src++;
      for (const x of this.T.live) this._at(420 + this.dist(j, x) * 62, 'hit', x, src, 1);
    } else if (has(SP.PRISM)) {
      const orbAt = a.sp === SP.PRISM ? j : i, otherAt = orbAt === j ? i : j, o = this.gem[otherAt];
      eat(orbAt);
      if (!o.sp) this._prism(orbAt, 0, o.color);
      else { this._pts(1000, 0, j, { big: 1 }); this._prismMake(orbAt, 0, o.color, o.sp); }
    } else {
      const lineG = isLine(a) ? a : isLine(b) ? b : null, color = a.color;
      eat(i); eat(j);
      this._pts(500, 0, j, { big: 1 });
      if (isLine(a) && isLine(b)) {
        this._emit('fuse', 0, { i: j, kind: 'cross', color });
        this._at(160, 'line', j, SP.H, a.color); this._at(160, 'line', j, SP.V, b.color);
      } else if (lineG && has(SP.BOOM)) {
        this._emit('fuse', 0, { i: j, kind: 'mega', color: lineG.color });
        const r = this.row(j), c = this.col(j), { R, C } = this.T;
        for (const d of [-1, 0, 1]) {
          if (r + d >= 0 && r + d < R) this._megaLine(r + d, c, SP.H, 430, lineG.color);
          if (c + d >= 0 && c + d < C) this._megaLine(r, c + d, SP.V, 760, lineG.color);
        }
      } else if (a.sp === SP.BOOM && b.sp === SP.BOOM) {
        this._emit('fuse', 0, { i: j, kind: 'big', color });
        this.gem[j] = { id: this.nextId++, color, sp: SP.BOOM, primed: 2 };
        this._emit('make', 60, { i: j, id: this.gem[j].id, sp: SP.BOOM, color, primed: 2 });
        this._at(300, 'boom', j, 2, color);
      } else {                          // Comet + something
        this._emit('fuse', 0, { i: j, kind: 'comet', color });
        const other = a.sp === SP.COMET ? b : a;
        if (other.sp === SP.COMET) for (let n = 0; n < 3; n++) this._at(140 + n * 110, 'comet', j, 0, n % 2 ? b.color : a.color);
        else this._at(160, 'comet', j, other.sp, other.color);
      }
    }
    return this._run();
  }
  _megaLine(r, c, sp, t, color) {
    const { R, C } = this.T, src = this.src++;
    this._emit('beam', t, { r, c, dir: sp === SP.H ? 'h' : 'v', color, mega: 1 });
    const n = sp === SP.H ? C : R, p = sp === SP.H ? c : r;
    for (let x = 0; x < n; x++) {
      const j = sp === SP.H ? this.at(r, x) : this.at(x, c);
      if (j >= 0) this._at(t + Math.abs(x - p) * BEAM_STEP, 'hit', j, src, 1);
    }
  }

  /* ---------- matches ---------- */
  _matchWave(groups) {
    this._begin(); this.chainN++;
    const BONUS = { [SP.H]: 120, [SP.V]: 120, [SP.BOOM]: 200, [SP.COMET]: 100, [SP.PRISM]: 400 };
    const NAME = { [SP.H]: 'line', [SP.V]: 'line', [SP.BOOM]: 'boom', [SP.COMET]: 'comet', [SP.PRISM]: 'prism' };
    for (const g of groups) {
      const src = this.src++, cells = [...g.cells];
      const pts = (cells.length * 60 + (BONUS[g.sp] || 0)) * this.chainN;
      const mid = g.sp ? g.at : cells[cells.length >> 1];
      this._emit('match', 0, { cells, color: g.color, sp: g.sp, at: g.at, n: cells.length });
      this._pts(pts, 0, mid, { color: g.color, big: g.sp ? 1 : 0 });
      for (const i of cells) this._hit(i, 0, src, 0, g.sp ? g.at : -1);
      for (const i of cells) this._around(i, 0, src);
    }
    for (const g of groups) if (g.sp && !this.gem[g.at]) {
      const color = g.sp === SP.PRISM ? -1 : g.color;
      this.gem[g.at] = this._gem(color, g.sp, { fresh: 1 });
      this._emit('make', 0, { i: g.at, id: this.gem[g.at].id, sp: g.sp, color, from: g.color });
      this._goal(NAME[g.sp], g.at, 0);
    }
    return this._run();
  }

  /* ---------- gravity ---------- */
  _spawn(i) {
    const lan = this.lanternsToSpawn > 0 && this._canDrop(i);
    if (lan) {
      let on = 0; for (const x of this.T.live) if (this.gem[x]?.sp === SP.LANTERN) on++;
      if (on === 0 || (on < (this.def.lanternMax || 2) && this.rand() < 0.1)) { this.lanternsToSpawn--; return this._gem(-1, SP.LANTERN); }
    }
    if (this.assist && this.rand() < this.assist) {   // quiet kindness after a few lost tries
      const T = this.T, near = [T.D[i], T.L[i], T.Rt[i]].map(j => this._color(j)).filter(k => k >= 0);
      if (near.length) return this._gem(near[this.rint(near.length)]);
    }
    return this._gem(this.palette[this.rint(this.palette.length)]);
  }
  _canDrop(i) { let j = i; while (this.T.below[j] >= 0) j = this.T.below[j]; return !!this.T.exit[j]; }

  settle() {
    const T = this.T, { C } = T, gem = this.gem, block = this.block, chain = this.chain;
    const fed = new Uint8Array(T.N), stamp = new Int16Array(T.N), paths = new Map();
    const stuck = i => block[i] || chain[i];
    for (let n = T.order.length - 1; n >= 0; n--) {
      const i = T.order[n], a = T.above[i];
      fed[i] = stuck(i) ? 0 : a < 0 ? 1 : !stuck(a) && fed[a] ? 1 : 0;
    }
    const go = (from, to, tick) => {
      const g = gem[from]; gem[to] = g; gem[from] = null; stamp[to] = tick;
      if (this.rec) { let p = paths.get(g.id); if (!p) paths.set(g.id, p = { id: g.id, from, way: [] }); p.way.push(tick, to); }
    };
    let tick = 0;
    for (let moved = true; moved && tick < 240;) {
      moved = false; tick++;
      for (const i of T.order) {
        if (block[i] || gem[i]) continue;
        const a = T.above[i];
        if (a < 0) {
          const g = gem[i] = this._spawn(i); stamp[i] = tick; moved = true;
          if (this.rec) paths.set(g.id, { id: g.id, from: -1, color: g.color, sp: g.sp, way: [tick, i] });
          continue;
        }
        if (gem[a] && !chain[a]) { if (stamp[a] !== tick) { go(a, i, tick); moved = true; } continue; }
        if (fed[i]) continue;
        let wait = false;
        for (let u = a; u >= 0 && !stuck(u); u = T.above[u]) if (gem[u]) { wait = true; break; }
        if (wait) continue;
        const c = i % C, up = i - C, sides = this.rand() < 0.5 ? [-1, 1] : [1, -1];
        for (const s of sides) {
          const j = up + s;
          if (up < 0 || c + s < 0 || c + s >= C || T.hole[j] || !gem[j] || chain[j] || block[j] || stamp[j] === tick) continue;
          const b = T.below[j];
          if (b >= 0 && !gem[b] && !block[b]) continue;     // it would rather fall straight
          go(j, i, tick); moved = true; break;
        }
      }
    }
    return { k: 'fall', paths: [...paths.values()], ticks: tick - 1 };
  }

  /* ---------- a full turn ---------- */
  _resolve(steps) {
    for (let guard = 0; guard < 120; guard++) {
      const f = this.settle(); if (f.ticks > 0) steps.push(f);
      const home = this.T.live.filter(i => this.T.exit[i] && this.gem[i]?.sp === SP.LANTERN);
      if (home.length) {
        this._begin();
        home.forEach((i, n) => {
          const g = this.gem[i]; this.gem[i] = null;
          this._emit('home', n * 120, { i, id: g.id }); this._pts(1000, n * 120, i, { big: 1 }); this._goal('lantern', i, n * 120, g.id);
        });
        steps.push(this._run()); continue;
      }
      const hot = this.T.live.filter(i => this.gem[i]?.primed);
      if (hot.length) {                 // second bang of the Boom Gems
        this._begin(); this.chainN = Math.max(1, this.chainN);
        hot.forEach((i, n) => {
          const g = this.gem[i]; this.gem[i] = null;
          if (g.color >= 0) this._goal('c' + g.color, i, n * 90, g.id);
          this._emit('pop', n * 90, { i, id: g.id, color: g.color, sp: SP.BOOM, how: 5, to: -1 });
          this._at(n * 90, 'boom', i, g.primed, g.color);
        });
        steps.push(this._run()); continue;
      }
      const groups = this._groups(); if (!groups.length) break;
      steps.push(this._matchWave(groups));
    }
    this.aimed = null;
  }
  won() { return this.goals.every(g => g.left <= 0); }

  move(i, j, free = false) {
    if (this.status !== 'play' || !this.adjacent(i, j) || !this.isMove(i, j)) return null;
    const steps = [{ k: 'swap', i, j }], a = this.gem[i], b = this.gem[j];
    this.gem[i] = b; this.gem[j] = a;
    if (!free) this.moves--;
    this.chainN = 0; this.gloomHit = false;
    if (this.isCombo(a, b)) steps.push(this._combo(i, j));
    else steps.push(this._matchWave(this._groups([j, i])));
    this._resolve(steps);
    return this._endTurn(steps, !free);
  }
  _endTurn(steps, spread) {
    if (this.won()) { this.status = 'won'; return steps; }
    if (spread && !this.gloomHit) { const s = this._spreadGloom(); if (s) steps.push(s); }
    if (this.won()) { this.status = 'won'; return steps; }
    if (this.moves <= 0) this.status = 'lost';
    else if (!this.hasMove()) {
      steps.push(this.shuffle());
      if (!this.hasMove()) this.status = 'lost';     // board completely jammed
    }
    return steps;
  }
  _spreadGloom() {
    const T = this.T, opts = [];
    for (const i of T.live) if (this.block[i] === GLOOM)
      for (const j of [T.L[i], T.Rt[i], T.U[i], T.D[i]])
        if (j >= 0 && this.gem[j] && !this.gem[j].sp && !this.block[j] && !this.chain[j]) opts.push([i, j]);
    if (!opts.length) return null;
    const [i, j] = opts[this.rint(opts.length)], id = this.gem[j].id;
    this.gem[j] = null; this.block[j] = GLOOM;
    const g = this.goal('gloom'); if (g) { g.left++; }
    return { k: 'spread', i, j, id };
  }

  /* ---------- boosters: free, they never cost a move ---------- */
  hammer(i) {
    if (this.status !== 'play' || i < 0 || this.T.hole[i] || this.gem[i]?.sp === SP.LANTERN) return null;
    const steps = []; this._begin(); this.chainN = 1;
    this._emit('smash', 0, { i });
    this._hit(i, 0, this.src++, 1);
    steps.push(this._run()); this._resolve(steps);
    return this._endTurn(steps, false);
  }
  freeSwap(i, j) {
    if (this.status !== 'play' || !this.adjacent(i, j) || !this.canGrab(i) || !this.canGrab(j)) return null;
    if (this.isMove(i, j)) return this.move(i, j, true);
    const steps = [{ k: 'swap', i, j }], a = this.gem[i];
    this.gem[i] = this.gem[j]; this.gem[j] = a; this.chainN = 0;
    this._resolve(steps);
    return this._endTurn(steps, false);
  }
  makePrism(i) {
    const g = this.gem[i];
    if (this.status !== 'play' || !this.canGrab(i) || g.sp === SP.LANTERN || g.sp === SP.PRISM) return null;
    this.gem[i] = this._gem(-1, SP.PRISM);
    return [{ k: 'wave', dur: 0, chain: 0, ev: [{ e: 'turn', t: 0, i, id: g.id, nid: this.gem[i].id }] }];
  }
  addMoves(n) { this.moves += n; if (this.status === 'lost') { this.status = 'play'; if (!this.hasMove()) return [this.shuffle()]; } return []; }

  /* ---------- the finale: spare moves turn into fireworks ---------- */
  finale() {
    const steps = [], T = this.T;
    for (let round = 0; round < 9; round++) {
      const ready = T.live.filter(i => { const g = this.gem[i]; return g && g.sp && g.sp !== SP.LANTERN && !this.chain[i]; });
      if (!ready.length && this.moves <= 0) break;
      this._begin(); this.chainN = 1;
      let t = 0;
      if (ready.length && !(round && this.moves > 0)) for (const i of ready) { this._at(t, 'det', i, this.gem[i].id); t += 130; }
      else {
        const pool = T.live.filter(i => this.gem[i] && !this.gem[i].sp && !this.chain[i]);
        const n = Math.min(this.moves, 12, pool.length); if (!n) { this.moves = 0; break; }
        const each = this.moves / n; let paid = 0;
        for (let k = 0; k < n; k++) {
          const i = pool.splice(this.rint(pool.length), 1)[0], g = this.gem[i], x = this.rand();
          const sp = x < 0.42 ? SP.H : x < 0.84 ? SP.V : SP.BOOM;
          this.gem[i] = { id: g.id, color: g.color, sp };
          const use = Math.round(each * (k + 1)) - paid; paid += use;
          this._emit('spend', t, { i, id: g.id, sp, color: g.color, use });
          this._pts(300 * use, t, i, { big: 1 });
          this._at(n * 120 + 420 + k * 130, 'det', i, g.id);
          t += 120;
        }
        this.moves = 0;
      }
      steps.push(this._run()); this._resolve(steps);
    }
    this.moves = 0;
    return steps;
  }

  /* ---------- no moves left on the board ---------- */
  shuffle() {
    const cells = this.T.live.filter(i => this.gem[i] && !this.chain[i] && this.gem[i].sp !== SP.LANTERN);
    let ok = false;
    for (let n = 0; n < 140 && !ok; n++) {
      if (n >= 90) for (const i of cells) if (!this.gem[i].sp) this.gem[i] = { ...this.gem[i], color: this.palette[this.rint(this.palette.length)] };
      const pool = cells.map(i => this.gem[i]);
      for (let k = pool.length - 1; k > 0; k--) { const m = this.rint(k + 1); [pool[k], pool[m]] = [pool[m], pool[k]]; }
      cells.forEach((i, k) => { this.gem[i] = pool[k]; });
      ok = !this._groups().length && this.hasMove();
    }
    if (!ok && cells.length) { const i = cells[this.rint(cells.length)]; this.gem[i] = this._gem(-1, SP.PRISM); }
    return { k: 'shuffle', where: this.T.live.filter(i => this.gem[i]).map(i => ({ i, ...this.gem[i] })) };
  }

  /* ---------- how good a move looks (hints and bots) ---------- */
  rate(i, j) {
    const g = this.clone(); g.rec = false;
    g.s = (this.s ^ 0x5bd1e995 ^ (i * 7919 + j * 104729)) | 0;      // never peek at the real upcoming gems
    const before = this.goals.map(o => o.left), glass = this.glass.reduce((a, b) => a + b, 0),
      rock = this.block.reduce((a, b) => a + (b === GLOOM ? 1 : b), 0);
    if (!g.move(i, j)) return -1;
    let v = (g.score - this.score) / 900;
    g.goals.forEach((o, n) => {
      const d = before[n] - o.left;
      if (o.k === 'score') v += (d / o.n) * 12;
      else v += d * (o.k === 'lantern' ? 14 : o.k[0] === 'c' && o.k.length === 2 ? 1.1 : 2.6);
    });
    v += (glass - g.glass.reduce((a, b) => a + b, 0)) * 1.4 + (rock - g.block.reduce((a, b) => a + (b === GLOOM ? 1 : b), 0)) * 1.2;
    if (g.needs('lantern')) for (const x of g.T.live) if (g.gem[x]?.sp === SP.LANTERN) v += g.row(x) * 0.9;
    for (const x of g.T.live) { const s = g.gem[x]?.sp; if (s && s !== SP.LANTERN) v += s === SP.PRISM ? 5 : s === SP.BOOM ? 2.4 : 1.8; }
    if (g.status === 'won') v += 60;
    return v;
  }
}
