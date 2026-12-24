// Finds calm random seeds for the scripted tutorials, so the lesson is not drowned by cascades.
import { SP, Game, LEVELS } from './load.mjs';
const kinds = { line: [SP.H, SP.V], boom: [SP.BOOM], prism: [SP.PRISM], comet: [SP.COMET] };
LEVELS.forEach((d, k) => {
  const t = d.tut; if (!t?.[0]?.swap) return;
  for (let seed = 1; seed < 60000; seed++) {
    const g = new Game({ moves: 25, ...d }, seed), [a, b, c, e] = t[0].swap, steps = g.move(g.at(a, b), g.at(c, e));
    if (!steps || g.status !== 'play') continue;
    const waves = steps.filter(s => s.k === 'wave').length;
    if (k !== 4 && waves !== 1) continue;
    if (t[1]?.use) {
      const mv = g.listMoves().filter(([x, y]) => [x, y].some(z => kinds[t[1].use].includes(g.gem[z].sp)));
      if (!mv.length) continue;
      const goalC = g.goals.filter(o => o.k.length === 2).map(o => +o.k[1]);
      if (t[1].use === 'prism' && !mv.some(([x, y]) => [x, y].some(z => goalC.includes(g.gem[z].color)))) continue;
    }
    console.log(`level ${k + 1}: seed ${seed} (was ${d.seed}), waves ${waves}`); break;
  }
});
