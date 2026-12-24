// Rules tests. Run: node test/engine.test.mjs
import { SP, GLOOM, Game, LEVELS, levelDef, COLOR_KEYS } from './load.mjs';
let fails = 0; const fail = (...a) => { if (fails++ < 25) console.log('FAIL', ...a); };
const def = n => levelDef(n);

// 1. every level is well formed and opens on a clean, playable board
for (let n = 1; n <= LEVELS.length; n++) {
  const d = def(n), rows = d.map.trim().split('\n').map(s => s.trim());
  if (new Set(rows.map(r => r.length)).size > 1) fail('level', n, 'uneven rows', rows.map(r => r.length).join());
  if (rows.length > 9 || rows[0].length > 9) fail('level', n, 'too big');
  if (d.fix) { const f = d.fix.trim().split('\n').map(s => s.trim()); if (f.length !== rows.length || f.some((r, i) => r.length !== rows[i].length)) fail('level', n, 'fix size'); }
  for (let s = 1; s <= 20; s++) {
    const g = new Game(d, d.seed && s === 1 ? d.seed : s * 31);
    if (g._groups().length) fail('level', n, 'seed', s, 'opens with a match');
    if (!g.hasMove()) fail('level', n, 'seed', s, 'opens without a move');
    if (g.goals.reduce((a, o) => a + o.n, 0) === 0) fail('level', n, 'no goals');
    for (const o of g.goals) if (!(o.n > 0)) fail('level', n, 'empty goal', o.k);
  }
}

// 2. the scripted tutorial moves really make the promised special
const want = { 2: 'line', 3: 'boom', 4: 'prism', 9: 'comet' };
LEVELS.forEach((d, k) => {
  const n = k + 1, first = d.tut?.[0]; if (!first?.swap) return;
  const g = new Game(def(n), d.seed), [r1, c1, r2, c2] = first.swap, i = g.at(r1, c1), j = g.at(r2, c2);
  const steps = g.move(i, j);
  if (!steps) return fail('tutorial', n, 'move is not legal');
  const made = steps[1].ev.filter(e => e.e === 'make').map(e => e.sp);
  const ok = { line: [SP.H, SP.V], boom: [SP.BOOM], prism: [SP.PRISM], comet: [SP.COMET] }[want[n]];
  if (ok && !made.some(s => ok.includes(s))) fail('tutorial', n, 'expected', want[n], 'got', made);
  const use = d.tut[1]?.use;
  if (use) {
    const kinds = { line: [SP.H, SP.V], boom: [SP.BOOM], prism: [SP.PRISM], comet: [SP.COMET] }[use];
    const next = g.listMoves().filter(([a, b]) => [a, b].some(x => kinds.includes(g.gem[x].sp)));
    const alive = g.T.live.filter(x => kinds.includes(g.gem[x]?.sp));
    console.log(`tutorial ${n}: made ${want[n]}, then ${next.length} moves use it (${alive.length} on board), waves ${steps.filter(s => s.k === 'wave').length}`);
    if (!next.length) fail('tutorial', n, 'cannot use the special next move');
  }
});

// 3. a mirror board fed only by events must always equal the real board
function mirror(g) {
  const m = { gem: g.gem.map(x => x && { id: x.id, color: x.color, sp: x.sp }), glass: [...g.glass], chain: [...g.chain], block: [...g.block], pts: 0, goal: g.goals.map(o => o.left) };
  m.play = (steps, tag) => {
    for (const s of steps) {
      if (s.k === 'swap') { [m.gem[s.i], m.gem[s.j]] = [m.gem[s.j], m.gem[s.i]]; continue; }
      if (s.k === 'spread') { if (m.gem[s.j]?.id !== s.id) fail(tag, 'spread id'); m.gem[s.j] = null; m.block[s.j] = GLOOM; const q = g.goals.findIndex(o => o.k === 'gloom'); if (q >= 0) m.goal[q]++; continue; }
      if (s.k === 'shuffle') { m.gem = m.gem.map((x, i) => { const w = s.where.find(o => o.i === i); return w ? { id: w.id, color: w.color, sp: w.sp } : null; }); continue; }
      if (s.k === 'fall') {
        const where = new Map(); m.gem.forEach((x, i) => x && where.set(x.id, i));
        const lifted = [];
        for (const p of s.paths) {
          const to = p.way[p.way.length - 1];
          if (p.from < 0) lifted.push([to, { id: p.id, color: p.color, sp: p.sp }]);
          else { if (where.get(p.id) !== p.from) fail(tag, 'fall start', p); lifted.push([to, m.gem[p.from]]); m.gem[p.from] = null; }
          for (let q = 2; q < p.way.length; q += 2) if (p.way[q] <= p.way[q - 2]) fail(tag, 'ticks not rising');
        }
        for (const [to, x] of lifted) { if (m.gem[to]) fail(tag, 'fall lands on a gem', to); m.gem[to] = x; }
        continue;
      }
      let last = 0;
      for (const e of [...s.ev].sort((a, b) => a.t - b.t)) {
        if (e.t < last) fail(tag, 'time goes back'); last = e.t;
        if (e.t > s.dur) fail(tag, 'event after the wave ends');
        if (e.e === 'pop' || e.e === 'home') { if (m.gem[e.i]?.id !== e.id) fail(tag, e.e, 'wrong gem at', e.i, m.gem[e.i], e); m.gem[e.i] = null; }
        else if (e.e === 'make') { if (m.gem[e.i]) fail(tag, 'make on a gem'); m.gem[e.i] = { id: e.id, color: e.color, sp: e.sp }; }
        else if (e.e === 'arm' || e.e === 'spend') { if (m.gem[e.i]?.id !== e.id) fail(tag, e.e, 'wrong gem'); else m.gem[e.i] = { id: e.id, color: e.color, sp: e.sp }; }
        else if (e.e === 'turn') m.gem[e.i] = { id: e.nid, color: -1, sp: SP.PRISM };
        else if (e.e === 'glass') { if (--m.glass[e.i] !== e.left) fail(tag, 'glass'); }
        else if (e.e === 'geode') { if (--m.block[e.i] !== e.left) fail(tag, 'geode'); }
        else if (e.e === 'gloom') m.block[e.i] = 0;
        else if (e.e === 'chain') { if (--m.chain[e.i] !== e.left) fail(tag, 'chain'); }
        else if (e.e === 'pts') m.pts += e.n;
        else if (e.e === 'goal') m.goal[e.g]--;
      }
    }
    // compare
    for (const i of g.T.live) {
      const a = m.gem[i], b = g.gem[i];
      if (!!a !== !!b || (a && (a.id !== b.id || a.color !== b.color || a.sp !== b.sp))) fail(tag, 'cell', i, 'mirror', a, 'engine', b);
      if (m.glass[i] !== g.glass[i] || m.block[i] !== g.block[i] || m.chain[i] !== g.chain[i]) fail(tag, 'tile', i);
    }
    if (m.pts !== g.score) fail(tag, 'score', m.pts, g.score);
    g.goals.forEach((o, q) => { if (o.k !== 'score' && o.left !== m.goal[q]) fail(tag, 'goal', o.k, m.goal[q], o.left); });
  };
  return m;
}
const seenEv = {}, combos = new Set(); let turns = 0, maxWave = 0, maxSteps = 0, shuffles = 0, holes = 0;
const t0 = Date.now();
for (let n = 1; n <= LEVELS.length + 40; n++) for (let s = 0; s < 14; s++) {
  const g = new Game({ ...def(n), moves: 40 }, 1000 + s * 17 + n), m = mirror(g);
  let r = s * 99 + n; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 40 && g.status === 'play'; k++) {
    const list = g.listMoves(); if (!list.length) { fail('level', n, 'no moves mid game'); break; }
    let mv = list[Math.floor(rnd() * list.length)];
    const fancy = list.filter(([a, b]) => g.isCombo(g.gem[a], g.gem[b])); if (fancy.length && rnd() < 0.8) mv = fancy[0];
    if (rnd() < 0.5) mv = [mv[1], mv[0]];
    const a = g.gem[mv[0]].sp, b = g.gem[mv[1]].sp; if (fancy.length) combos.add([a, b].sort().join('+'));
    let steps, tag = `L${n} s${s} k${k}`, x = rnd();
    if (x < 0.05) { const i = g.T.live[Math.floor(rnd() * g.T.live.length)]; steps = g.hammer(i); tag += ' hammer'; }
    else if (x < 0.10) { steps = g.freeSwap(...mv); tag += ' free'; }
    else if (x < 0.13) { const i = g.T.live[Math.floor(rnd() * g.T.live.length)]; steps = g.makePrism(i); tag += ' orb'; }
    else steps = g.move(...mv);
    if (!steps) continue;
    turns++; m.play(steps, tag); maxSteps = Math.max(maxSteps, steps.length);
    for (const st of steps) { if (st.k === 'shuffle') shuffles++; if (st.k === 'wave') { maxWave = Math.max(maxWave, st.dur); for (const e of st.ev) seenEv[e.e] = (seenEv[e.e] || 0) + 1; } }
    if (g._groups().length) fail(tag, 'left a match on the board');
    if (g.T.live.some(i => g.gem[i]?.primed || g.gem[i]?.fresh)) fail(tag, 'temporary flag left');
    const ids = g.T.live.filter(i => g.gem[i]).map(i => g.gem[i].id); if (new Set(ids).size !== ids.length) fail(tag, 'duplicate ids');
    for (const i of g.T.live) if (!g.gem[i] && !g.block[i]) holes++;
    if (g.status === 'play' && !g.hasMove()) fail(tag, 'stuck');
  }
  if (g.status === 'won' || s < 3) { g.status = 'won'; m.play(g.finale(), `L${n} s${s} finale`); if (g.moves !== 0) fail('finale moves', g.moves); }
}
// 4. every pair of specials, in both directions, on an open board
for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) for (let s = 1; s <= 12; s++) {
  const g = new Game({ ...def(20 + s), moves: 9 }, s * 5 + a * 7 + b); let i = g.T.live.find(x => g.canGrab(x) && g.canGrab(g.T.Rt[x]) && x % 9 > 1 && x > 18 && g.gem[x].sp !== SP.LANTERN && g.gem[g.T.Rt[x]].sp !== SP.LANTERN);
  if (i === undefined) continue; const j = g.T.Rt[i], mk = (x, sp) => { g.gem[x] = g._gem(sp === 5 ? -1 : g.gem[x].color, sp); };
  mk(i, a); mk(j, b); const m = mirror(g), before = g.moves, steps = g.move(i, j); if (!steps) { fail('combo', a, b, 'refused'); continue; }
  combos.add('pair ' + a + b); m.play(steps, `combo ${a}+${b} s${s}`); if (g.moves !== before - 1) fail('combo move count');
}
console.log({ turns, ms: Date.now() - t0, maxWaveMs: Math.round(maxWave), maxSteps, shuffles, emptyCellsBelowBlocks: holes });
console.log('events', seenEv); console.log('combos tested', [...combos].sort().join(' '));
console.log(fails ? `${fails} FAILURES` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
