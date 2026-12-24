/* ============================================================
   INTERFACE
   Pip, the panel above the board, dialogs, messages and the coach.
   ============================================================ */
const svg = (p, o = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${o}>${p}</svg>`;
const ICON = {
  full: svg('<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>'),
  pause: svg('<path d="M8.5 6v12M15.5 6v12" stroke-width="4"/>'), close: svg('<path d="M7 7l10 10M17 7L7 17" stroke-width="3.6"/>'), again: svg('<path d="M5 12a7 7 0 1 0 2.2-5.1M5 4.5V8h3.6"/>'),
  gear: svg('<path d="M5 7h7M17.5 7H19M5 12h1.5M12 12h7M5 17h8M18.5 17h.5"/><circle cx="14.7" cy="7" r="2.3" class="f"/><circle cx="9.3" cy="12" r="2.3" class="f"/><circle cx="15.7" cy="17" r="2.3" class="f"/>'),
  music: svg('<path d="M9 17V6l10-2v11"/><circle cx="6.6" cy="17" r="2.6" class="f"/><circle cx="16.6" cy="15" r="2.6" class="f"/>'), sfx: svg('<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" class="f"/><path d="M15.5 9a4 4 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>'),
  voice: svg('<path d="M4 10v4l10 4.5v-13z" class="f"/><path d="M17.5 9.5a3.4 3.4 0 0 1 0 5M7 15.5l1.2 4.5h2.4"/>'), buzz: svg('<rect x="8" y="4.5" width="8" height="15" rx="2"/><path d="M4.5 9v6M19.5 9v6"/>'),
  lock: svg('<rect x="6" y="11" width="12" height="9" rx="2.4" class="f"/><path d="M8.6 11V8.4a3.4 3.4 0 0 1 6.8 0V11"/>'), hand: svg('<path d="M9 11.5V4.8a1.7 1.7 0 0 1 3.4 0v5.4l5.1 1.1a2.6 2.6 0 0 1 2 2.9l-.7 4.6a3.6 3.6 0 0 1-3.6 3.1h-3a4.6 4.6 0 0 1-3.8-2l-3.6-5.2a1.6 1.6 0 0 1 2.5-2z"/>', 'style="fill:#ffe6cf"'),
};
const nf = n => Math.round(n).toLocaleString('en-US');
const GOAL_ART = { glass: 'glass1', geode: 'geode1', gloom: 'gloom', lantern: 'lantern', chain: 'chain', line: 'lineh4', boom: 'boom0', comet: 'firefly2', prism: 'orb' };
const goalArt = k => (k[0] === 'c' && k.length === 2 ? 'gem' + k[1] : GOAL_ART[k]);
const TOOLS = {
  hammer: { art: 'hammer', name: 'Hammer', say: 'Tap anything on the board to <b>smash it</b>.' },
  swap: { art: 'swap', name: 'Free Swap', say: 'Swipe <b>any two neighbors</b>. They swap even without a match.' },
  orb: { art: 'orb', name: 'Prism Orb', say: 'Tap a gem to turn it into a <b>Prism Orb</b>.' },
  plus: { art: null, name: '+5 Moves', say: '' },
};
const NEWS = {
  glass: ['glass1', 'Glass', 'Pop gems on top of it to break it.'], comet: ['firefly2', 'Fireflies', 'Line up a 2 x 2 square to make one.'], geode: ['geode1', 'Geodes', 'Match right beside them to crack them open.'],
  lantern: ['lantern', 'Lanterns', 'Clear the gems below to bring them down.'], chain: ['chain', 'Chains', 'A chained gem can\'t move. Match it to free it.'], gloom: ['gloom', 'Gloom', 'It grows when you ignore it. Match beside it.'],
};

/* ---------- Pip the chameleon: looks at what you do and takes the color of your last match ---------- */
const HUE = [-118, -78, -52, 0, 108, 165];
class Pip {
  constructor(host, base = 0) {
    host.innerHTML = `<div class="pip" data-p="${base}">${[0, 1, 2].map(k => `<img src="${ART['pip' + k]}" alt="">`).join('')}<span class="eye a"><b></b></span><span class="eye b"><b></b></span></div>`;
    this.el = host.firstChild; this.pupils = $$('.eye b', this.el); this.base = base; Pip.all.push(this);
  }
  pose(p, ms) { this.el.dataset.p = p; clearTimeout(this.t); if (ms) this.t = setTimeout(() => { this.el.dataset.p = this.base; }, ms); else this.base = p; }
  hop() { this.el.classList.remove('hop'); void this.el.offsetWidth; this.el.classList.add('hop'); }
  hue(c) { this.el.style.filter = c === null || HUE[c] === undefined ? '' : `hue-rotate(${HUE[c]}deg)`; }
  look(x, y) { const d = Math.hypot(x, y) || 1, k = Math.min(1, d) / d; const t = `translate(${(x * k * 32).toFixed(0)}%, ${(y * k * 32).toFixed(0)}%)`; if (t !== this.at) { this.at = t; for (const p of this.pupils) p.style.transform = t; } }
  blink() { this.el.classList.add('blink'); setTimeout(() => this.el.classList.remove('blink'), 120); }
}
Pip.all = [];
setInterval(() => { const p = pick(Pip.all.filter(q => q.el.isConnected)); if (p && Math.random() < .75) { p.blink(); if (Math.random() < .25) setTimeout(() => p.blink(), 240); } }, 1700);

/* ---------- the panel above the board ---------- */
const Hud = {
  init() {
    this.pip = new Pip($('#hudPip')); this.mv = $('#moves'); this.bar = $('#score .bar i'); this.num = $('#score > b'); this.st = $$('.st'); for (const s of this.st) s.style.backgroundImage = `url(${ART.star})`;
    $('#tools').innerHTML = `<button class="round" data-a="pause" aria-label="Pause">${ICON.pause}</button>` + ['hammer', 'swap', 'orb'].map(k => `<button class="tool" data-t="${k}" aria-label="${TOOLS[k].name}"><img src="${ART[TOOLS[k].art]}" alt=""><b></b></button>`).join('');
    $('#tools').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a) Flow.pause(); else Flow.pickTool(b.dataset.t); });
  },
  load(game, def) {
    this.game = game; this.stars = def.stars; this.left = game.goals.map(g => g.n); this.shown = 0; this.target = 0; this.lit = 0; this.await_ = game.goals.map(() => 0);
    $('#goals').innerHTML = game.goals.map(g => (g.k === 'score' ? `<div class="goal word"><em>Score</em><span></span></div>` : `<div class="goal"><img src="${Ui.pic(goalArt(g.k))}" alt="${g.k}"><span></span></div>`)).join('');
    this.g = $$('.goal'); this.g.forEach((_, i) => this.paint(i)); this.mv.classList.remove('low'); this.moves(game.moves, true); this.pip.pose(0); this.pip.hue(null); this.st.forEach((s, i) => { s.classList.remove('on'); }); this.bar.style.width = '0'; this.num.textContent = '0'; this.tools(); this.measure();
  },
  measure() { const a = $('#app').getBoundingClientRect(), mid = el => { const b = el.getBoundingClientRect(); return [b.left - a.left + b.width / 2, b.top - a.top + b.height / 2]; }; this.spots = this.g?.map(e => mid($('img', e) || e)); this.mvSpot = mid($('b', this.mv)); const w = $('#score .bar').offsetWidth; [.36, .68, 1].forEach((p, i) => { this.st[i].style.left = 8 + (w - 10) * p + 'px'; }); },
  goalSpot(i) { return this.spots?.[i]; }, movesSpot() { return this.mvSpot; }, goalIndex(k) { return this.game.goals.findIndex(g => g.k === k); },
  paint(i) { const n = this.left[i], el = this.g[i]; $('span', el).textContent = this.game.goals[i].k === 'score' ? nf(n) : n; el.classList.toggle('done', n <= 0); },
  bump(i) { const el = this.g[i]; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); },
  expect(i) { this.await_[i]++; },
  collect(i) {
    if (!this.g?.[i]) return; this.await_[i] = Math.max(0, this.await_[i] - 1); if (this.left[i] <= 0) return; this.left[i]--; this.paint(i); this.bump(i); const n = this.game.goals[i].n;
    if (this.left[i] <= 0) { Sound.play('goal'); this.pip.pose(1, 1100); this.pip.hop(); } else Sound.play('collect', { p: 1 - this.left[i] / n });
  },
  unGoal(k) { const i = this.goalIndex(k); if (i >= 0) { this.left[i]++; this.paint(i); this.bump(i); } },
  settle() {                            // after a turn: whatever the picture says, the rules have the last word
    this.game.goals.forEach((g, i) => { if (!this.await_[i] && this.left[i] !== g.left) { this.left[i] = g.left; this.paint(i); } }); this.target = this.game.score;
  },
  score(n) { this.target += n; },
  moves(n, quiet) { this.n = n; $('b', this.mv).textContent = n; if (!quiet) { this.mv.classList.remove('tick'); void this.mv.offsetWidth; this.mv.classList.add('tick'); } this.mv.classList.toggle('low', n <= 5 && this.game.status === 'play'); },
  spend(k) { this.moves(Math.max(0, this.n - k)); this.mv.classList.remove('low'); },
  part(v) { const [b, c] = this.stars, a = b * .5; return v < a ? .36 * v / a : v < b ? .36 + .32 * (v - a) / (b - a) : Math.min(1, .68 + .32 * (v - b) / (c - b)); },
  frame(dt) {
    if (this.shown < this.target) {
      this.shown = Math.min(this.target, this.shown + Math.max(10, (this.target - this.shown) * Math.min(1, dt / 160))); this.num.textContent = nf(this.shown); const p = this.part(this.shown); this.bar.style.width = `calc((100% - 4px) * ${p.toFixed(4)})`;
      const lit = p >= 1 ? 3 : p >= .68 ? 2 : p >= .36 ? 1 : 0; while (this.lit < lit) { this.st[this.lit].classList.add('on'); Sound.play('collect', { p: .6 + this.lit * .3 }); this.lit++; }
      const s = this.goalIndex('score'); if (s >= 0) { const n = Math.max(0, this.game.goals[s].n - Math.round(this.shown)); if (n !== this.left[s]) { this.left[s] = n; this.paint(s); if (!n) Sound.play('goal'); } }
    }
    const { C, R } = this.game.T; this.pip.look((Board.look.x - C / 2) / (C * .55), clamp((Board.look.y + 1.5) / R, -.3, 1));
  },
  tools() { const on = Flow.toolsOn(); $$('.tool').forEach(b => { const k = b.dataset.t, n = Save.tools[k]; b.hidden = !on; $('b', b).textContent = n || '+'; $('b', b).hidden = !n; b.classList.toggle('none', !n); b.classList.toggle('on', Board.tool === k); }); },
};

/* ---------- dialogs and messages ---------- */
const Ui = {
  pics: {},
  pic(name) {                           // artwork as an image source; combined pieces are drawn once
    if (ART[name]) return ART[name]; if (this.pics[name]) return this.pics[name];
    const c = document.createElement('canvas'), S = 280; c.width = c.height = S; const g = c.getContext('2d');
    if (/^firefly/.test(name)) { const w = S * .62; g.save(); g.translate(S / 2, S * .52); for (const s of [1, -1]) { g.save(); g.scale(s, 1); g.rotate(.16); g.shadowColor = 'rgba(96,64,200,.95)'; g.shadowBlur = S * .054; g.drawImage(IMG.wing, S * .02, -w * .80, w, w); g.shadowBlur = S * .018; g.drawImage(IMG.wing, S * .02, -w * .80, w, w); g.restore(); } const q = S * .74; g.drawImage(IMG['gem' + name.slice(7)], -q / 2, -q / 2 + S * .06, q, q); g.restore(); } else g.drawImage(sprite(name, S), 0, 0);
    return this.pics[name] = c.toDataURL();
  },
  show(id) { $('#app').dataset.screen = id; },
  backdrop(w) { $('#bg').style.backgroundImage = `url(${ART['bg' + w]})`; },
  replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); },
  toast(text) { const t = $('#toast'); t.innerHTML = text; this.replay(t, 'go'); },
  cheer(word) { const c = $('#cheer'); c.innerHTML = `<img class="${/shiny|bright/.test(word) ? 'short' : ''}" src="${ART['word_' + word]}" alt="${word}">`; c.style.top = Board.topY + Board.cell * Board.game.T.R * .46 + 'px'; c.style.left = Board.left - 20 + 'px'; c.style.right = 'auto'; c.style.width = Board.cell * Board.game.T.C + 40 + 'px'; this.replay(c, 'go'); },
  goalsHtml(goals) { return `<div class="gs">${goals.map(g => (g.k === 'score' ? `<div><span class="num">${nf(g.left ?? g.n)}</span><small>points</small></div>` : `<div><img src="${this.pic(goalArt(g.k))}" alt="${g.k}">${g.left ?? g.n}</div>`)).join('')}</div>`; },
  banner(n, goals) { const b = $('#banner'); b.style.top = Board.topY + Board.cell * Board.game.T.R * .45 + 'px'; b.innerHTML = `<div class="ban"><h2>Level ${n}</h2>${this.goalsHtml(goals)}</div>`; setTimeout(() => { b.innerHTML = ''; }, 1720); },
  async wipe(mid) { const w = $('#wipe'); w.className = 'in'; Sound.play('whoosh', { rate: .8 }); await new Promise(r => setTimeout(r, 480)); await mid(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); w.className = 'out'; setTimeout(() => { if (w.className === 'out') w.className = ''; }, 560); },

  /* a dialog resolves with the button that was pressed */
  panel({ title, body = '', acts = [], cls = '', x = false, ready }) {
    const P = $('#panels'); this.closePanel?.('replaced');
    return new Promise(res => {
      P.innerHTML = `<div class="panel ${cls}" role="dialog" aria-modal="true" aria-label="${title.replace(/<[^>]+>/g, '')}"><h2>${title}</h2>${x ? `<button class="round x" data-a="x" aria-label="Close">${ICON.close}</button>` : ''}<div class="body">${body}</div>${acts.length ? `<div class="acts">${acts.map(([a, t, c = '', off]) => `<button class="btn ${c}" data-a="${a}" ${off ? 'disabled' : ''}><span>${t}</span></button>`).join('')}</div>` : ''}</div>`;
      P.classList.add('on'); Sound.play('whoosh'); const el = P.firstChild;
      const done = this.closePanel = a => { this.closePanel = null; P.classList.remove('on'); P.innerHTML = ''; P.onclick = null; res(a); };
      P.onclick = e => {
        const t = e.target.closest('[data-set]'); if (t) { const k = t.dataset.set; Save.set[k] = !Save.set[k]; Save.write(); t.classList.toggle('off', !Save.set[k]); t.setAttribute('aria-pressed', Save.set[k]); Sound.changed(); Sound.play('click'); if (k === 'voice' && Save.set.voice) Sound.say('shiny'); if (k === 'buzz') buzz(40); return; }
        const b = e.target.closest('[data-a]'); if (b) { Sound.play('click'); done(b.dataset.a); } else if (e.target === P && x) done('x');
      };
      ready?.(el, done); if (this.keys) ($('.btn.main', el) || $('.btn', el))?.focus({ preventScroll: true });
    });
  },
  toggles() { return `<div class="togs">${[['music', 'Music'], ['sfx', 'Sounds'], ['voice', 'Announcer'], ...(navigator.vibrate ? [['buzz', 'Vibration']] : [])].map(([k, t]) => `<button class="tog ${Save.set[k] ? '' : 'off'}" data-set="${k}" aria-pressed="${Save.set[k]}"><i>${ICON[k]}</i>${t}</button>`).join('')}</div>`; },
  full() { return FRAMED ? `<a class="btn violet" href="${Save.link()}" target="_blank" rel="noopener">${ICON.full}<span>Full screen</span></a>` : ''; },
  stars(n, cls = '') { return `<div class="trio ${cls}">${[1, 2, 3].map(k => `<img src="${ART.star}" class="${n >= k ? '' : 'off'}" alt="">`).join('')}</div>`; },
  guide() {
    const row = (pics, t) => `<div><span class="pics">${pics.map(p => `<img src="${this.pic(p)}" alt="">`).join('')}</span><span>${t}</span></div>`;
    return `<div class="guide">${[row(['gem0', 'gem0'], 'Swipe a gem to line up <b>3 or more</b> of a color.'), row(['lineh0', 'linev4'], '<b>4 in a line</b> makes a Line Blaster that clears a whole row or column.'), row(['boom5'], 'An <b>L or T shape</b> makes a Boom Gem. It explodes twice.'), row(['firefly2'], 'A <b>2 x 2 square</b> makes a Firefly that flies to your goals.'), row(['orb'], '<b>5 in a line</b> makes a Prism Orb. Swap it with any gem to pop that color.')].join('')}<h3>Swap two special gems together!</h3>${[row(['lineh1', 'linev3'], 'A cross that clears a row and a column.'), row(['linev0', 'boom4'], 'Three rows and three columns at once.'), row(['orb', 'boom2'], 'Every gem of that color becomes a Boom Gem.'), row(['orb', 'orb'], 'Clears the whole board.')].join('')}<h3>In your way</h3>${Object.values(NEWS).filter(n => n[1] !== 'Fireflies').map(([p, t, s]) => row([p], `<b>${t}.</b> ${s}`)).join('')}</div>`;
  },

  /* the coach: Pip explains, a hand shows the move */
  coach({ text, cells = [], move, spot }) {
    const c = $('#coach'), G = Board, C = G.game.T.C, u = G.cell, rows = cells.map(i => Math.floor(i / C)), app = $('#app').getBoundingClientRect(); c.innerHTML = `<div class="say"><div class="who"></div><p>${text}</p></div>${move || spot ? `<div class="hand">${ICON.hand}</div>` : ''}`;
    const say = $('.say', c); this.coachPip = new Pip($('.who', c), 1); this.coachPip.hue(Hud.pip.last ?? null); const h = say.offsetHeight, top = rows.length ? G.topY + Math.min(...rows) * u : app.height * .5, bot = rows.length ? G.topY + (Math.max(...rows) + 1) * u : top;
    let y = bot + 16; if (y + h > app.height - 8) y = top - h - 18; if (y < 70 && spot) y = app.height * .45; say.style.top = clamp(y, 8, app.height - h - 8) + 'px'; const box = $('#boardBox').getBoundingClientRect(); say.style.left = box.left - app.left + box.width / 2 + 'px';
    const hand = $('.hand', c); if (!hand) return; const pt = i => [G.left + (i % C + .5) * u, G.topY + (Math.floor(i / C) + .55) * u];
    if (move) { const [a, b] = move.map(pt), k = (p, s, o) => ({ transform: `translate(${p[0]}px,${p[1]}px) scale(${s})`, opacity: o }); hand.animate([{ ...k(a, 1.25, 0), offset: 0 }, { ...k(a, 1, 1), offset: .18 }, { ...k(a, .92, 1), offset: .30 }, { ...k(b, .92, 1), offset: .62 }, { ...k(b, 1.1, 1), offset: .78 }, { ...k(b, 1.25, 0), offset: 1 }], { duration: 1700, iterations: Infinity, easing: 'ease-in-out' }); }
    else { const [x, yy] = spot; hand.animate([{ transform: `translate(${x}px,${yy + 16}px)` }, { transform: `translate(${x}px,${yy + 30}px)` }, { transform: `translate(${x}px,${yy + 16}px)` }], { duration: 900, iterations: Infinity, easing: 'ease-in-out' }); }
  },
  coachOff() { $('#coach').innerHTML = ''; Board.spot = null; Board.dimTo = 0; Board.allow = null; },
};
