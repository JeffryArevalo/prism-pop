// Plays every level with a bot of average skill, then sets move limits and star scores from the results.
//   node test/balance.mjs            tune everything and write js/balance.js
//   node test/balance.mjs check      only report win rates for the current settings
//   node test/balance.mjs only=3,17  look at some levels without writing
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import fs from 'fs'; import os from 'os';
import { Game, LEVELS, levelDef } from './load.mjs';
const TOTAL = LEVELS.length + 100;

// A casual player: notices a handful of the possible moves, usually takes the best of those, sometimes just taps.
function pickMove(g, rnd) {
  let list = g.listMoves(); if (!list.length) return null;
  if (rnd() < 0.18) return list[Math.floor(rnd() * list.length)];
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  let best = null, top = -Infinity;
  for (const m of list.slice(0, 6)) { const v = g.rate(...m) + rnd() * 1.5; if (v > top) { top = v; best = m; } }
  return best;
}
function play(def, seed) {
  const g = new Game(def, seed); g.rec = false;
  let r = seed * 48271 % 2147483647; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  let used = 0;
  while (g.status === 'play' && used < 200) { const m = pickMove(g, rnd); if (!m) break; g.move(...m); used++; }
  const won = g.status === 'won'; if (won) g.finale();
  return { won, used, score: g.score };
}
const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
function target(n, def) {                // share of games the average bot should win
  if (n <= 5) return 0.98;
  const w = Math.floor((n - 1) / 10);
  const base = [0.92, 0.85, 0.80, 0.76, 0.72, 0.74][Math.min(5, w)];
  return def.hard ? base - 0.22 : base - ((n * 7) % 5) * 0.012;
}
if (!isMainThread) {
  parentPort.on('message', ({ n, mode, games }) => {
    const def = levelDef(n); let moves = def.moves, out = { n };
    if (mode === 'tune') {
      const need = []; for (let s = 1; s <= games; s++) { const x = play({ ...def, moves: 70 }, s * 101 + n); need.push(x.won ? x.used : 999); }
      need.sort((a, b) => a - b); moves = Math.max(10, q(need, target(n, def)));
      out.p25 = q(need, .25); out.p50 = q(need, .5); out.p90 = q(need, .9);
      if (n <= 5) moves += 3;
    }
    const res = []; for (let s = 1; s <= games; s++) res.push(play({ ...def, moves }, s * 211 + n * 7));
    const wins = res.filter(x => x.won).map(x => x.score).sort((a, b) => a - b), nice = v => Math.round(v / 500) * 500;
    out.moves = moves; out.win = wins.length / res.length; out.s2 = nice(q(wins, .4) || 20000); out.s3 = nice(q(wins, .78) || 32000); out.hard = !!def.hard; out.goals = def.goals;
    if (def.goals.startsWith('score')) { const g = +def.goals.slice(5); out.s2 = Math.max(out.s2, g + 3000); out.s3 = Math.max(out.s3, g + 7000); }
    if (mode !== 'tune') { out.s2 = def.stars[0]; out.s3 = def.stars[1]; const st = [0, 0, 0]; for (const s of wins) st[s >= out.s3 ? 2 : s >= out.s2 ? 1 : 0]++; out.stars = st.map(x => Math.round(100 * x / (wins.length || 1))).join('/'); }
    parentPort.postMessage(out);
  });
} else {
  const arg = process.argv.slice(2), only = arg.find(a => a.startsWith('only='))?.slice(5).split(',').map(Number);
  const mode = arg.includes('check') ? 'check' : 'tune', games = +(arg.find(a => a.startsWith('games='))?.slice(6) || 240);
  const todo = only || Array.from({ length: arg.includes('main') ? LEVELS.length : TOTAL }, (_, i) => i + 1), rows = [], t0 = Date.now();
  const count = todo.length; let next = 0;
  await new Promise(done => {
    for (let k = 0; k < Math.min(os.cpus().length - 1, count); k++) {
      const w = new Worker(new URL(import.meta.url));
      const give = () => next < count ? w.postMessage({ n: todo[next++], mode, games }) : w.terminate();
      w.on('message', r => { rows.push(r); if (rows.length === count) done(); give(); });
      w.on('error', e => { console.error(e); process.exit(1); });
      give();
    }
  });
  rows.sort((a, b) => a.n - b.n);
  for (const r of rows) if (r.n <= LEVELS.length || only || r.win < 0.35 || r.moves > 45 || r.moves < 13)
    console.log(`${String(r.n).padStart(3)}${r.hard ? '!' : ' '} moves ${String(r.moves).padStart(2)}  win ${(r.win * 100).toFixed(0).padStart(3)}%  stars ${r.s2}/${r.s3} ${r.stars ? '(' + r.stars + ')' : ''} ${r.p50 ? `need ${r.p25}/${r.p50}/${r.p90}` : ''}  ${r.goals}`);
  if (mode === 'tune' && !only && !arg.includes('dry') && count === TOTAL) {
    const lines = []; for (let i = 0; i < rows.length; i += 10) lines.push('  ' + rows.slice(i, i + 10).map(r => `[${r.moves},${r.s2},${r.s3}]`).join(', ') + ',');
    fs.writeFileSync(new URL('../js/balance.js', import.meta.url), `/* Written by test/balance.mjs: [moves, score for 2 stars, score for 3 stars] per level. */\nconst TUNING = [\n${lines.join('\n')}\n];\n`);
    console.log('js/balance.js written');
  }
  console.log(`${count} levels x ${games} games in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
