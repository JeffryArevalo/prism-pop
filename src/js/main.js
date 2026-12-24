/* ============================================================
   GAME FLOW
   Saving, moving between screens, turns, tutorials, helpers,
   winning and losing.
   ============================================================ */
const Save = {
  key: 'prismpop_v2', stars: {}, best: {}, fails: {}, seen: {}, chests: {}, tools: { hammer: 0, swap: 0, orb: 0, plus: 1 }, set: { music: true, sfx: true, voice: true, buzz: true },
  read() {
    try { const d = JSON.parse(localStorage.getItem(this.key) || '{}'); for (const k of ['stars', 'best', 'fails', 'seen', 'chests', 'tools', 'set']) if (d[k] && typeof d[k] === 'object') Object.assign(this[k], d[k]); } catch (e) {}
    const m = /^#p=([1-3]{1,999})~([0-9a-z.]*)~(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(location.hash); if (!m) return; const best = m[2].split('.');       // progress that came along, see link()
    [...m[1]].forEach((s, i) => { const n = i + 1; this.stars[n] = Math.max(this.stars[n] || 0, +s); this.best[n] = Math.max(this.best[n] || 0, parseInt(best[i], 36) || 0); if (n % 10 === 0 && n <= LEVELS.length) this.chests[n] = 1; });
    KIT.forEach((k, i) => { this.tools[k] = Math.max(this.tools[k], Math.min(99, +m[3 + i])); }); if (m[1].length >= HELPERS_FROM || +m[3] + +m[4] + +m[5]) this.seen.kit = 1;
    this.write(); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  },
  link() {                              // the address of the game's own page, with the progress attached
    const n = Array.from({ length: this.open() - 1 }, (_, i) => i + 1), url = location.href.split('#')[0]; return n.length ? `${url}#p=${n.map(i => this.stars[i]).join('')}~${n.map(i => (this.best[i] || 0).toString(36)).join('.')}~${KIT.map(k => this.tools[k]).join('.')}` : url;
  },
  write() { try { const { stars, best, fails, seen, chests, tools, set } = this; localStorage.setItem(this.key, JSON.stringify({ stars, best, fails, seen, chests, tools, set })); } catch (e) {} },
  open() { let n = 1; while (this.stars[n]) n++; return n; },        // the newest level that can be played
  give(k, n = 1) { this.tools[k] = Math.min(99, (this.tools[k] || 0) + n); },
};
const HELPERS_FROM = 6, KIT = ['hammer', 'swap', 'orb', 'plus'];             // helpers appear once the basics are learned
const FRAMED = (() => { try { return self !== top && !top.location.href; } catch (e) { return true; } })();                   // shown in a window inside another website
const FORGETS = FRAMED && /^Apple/.test(navigator.vendor || '');             // where Safari drops saved data as soon as it is closed
const nap = ms => new Promise(r => setTimeout(r, ms));
const CHEERS = [[16, 'spectacular'], [12, 'radiant'], [10, 'dazzling'], [8, 'brilliant'], [7, 'bright'], [6, 'shiny']];   // about one move in six earns one

const Flow = {
  n: 0, def: null, game: null, idle: 0, lesson: 0, skip: false, run: 0,

  /* ---------- screens ---------- */
  boot() {
    Save.read(); $('#logo').src = ART.logo; $('#titleSet').innerHTML = ICON.gear; $('#titleSet').onclick = () => this.settings(); $('#playBtn').onclick = () => { Sound.play('click'); this.toMap(); };
    this.titlePip = new Pip($('#titlePip'), 1); $('.drift').innerHTML = Array.from({ length: 11 }, (_, k) => `<img src="${ART['gem' + k % 6]}" alt="" style="left:${(k * 37 + 4) % 96}%;width:${34 + (k * 13) % 34}px;--r:${k % 2 ? 300 : -260}deg;animation-duration:${13 + (k * 5) % 11}s;animation-delay:${-k * 2.3}s">`).join('');
    Ui.lands(); Ui.backdrop(0); Hud.init(); Board.init(); MapView.init(); document.title = 'Prism Pop'; Ui.show('title'); Sound.music('map');
    document.addEventListener('pointermove', e => { const a = $('#app').dataset.screen; if (a === 'title' || a === 'map') for (const p of Pip.all) if (p.el.isConnected && p !== Hud.pip) { const b = p.el.getBoundingClientRect(); p.look((e.clientX - b.left - b.width / 2) / 160, (e.clientY - b.top - b.height * .3) / 160); } });
  },
  async toMap(from) {
    this.run++; await Ui.wipe(() => { clearClock(); clock.paused = false; Sound.hush(false); Sound.tension(false); Board.locked = true; Board.game = null; Ui.coachOff(); Ui.show('map'); MapView.enter(from); Sound.music('map'); }); await MapView.celebrate(from);
  },
  world(n) { return n <= LEVELS.length ? Math.floor((n - 1) / PER_WORLD) : Math.floor((n - 1) / 10) % 5; },

  /* ---------- the card before a level ---------- */
  async card(n) {
    const def = levelDef(n), g = new Game(def, 1), s = Save.stars[n] || 0, news = def.intro && !s && NEWS[def.intro]; let extra = '';
    if (news) extra += `<div class="new"><img src="${Ui.pic(news[0])}" alt=""><span><b>New: ${news[1]}.</b> ${news[2]}</span></div>`;
    if (n === HELPERS_FROM && !Save.seen.kit) { Save.seen.kit = 1; for (const k of ['hammer', 'swap', 'orb']) Save.give(k, 2); Save.write(); extra += `<div class="gift"><img src="${ART.hammer}" alt=""><span>A gift from Pip: 6 helpers for tough moments. Get 3 stars to earn more.</span></div>`; MapView.refresh(); }
    const f = Save.fails[n] || 0; if (f >= 3 && f % 3 === 0 && !Save.seen['g' + n + '.' + f] && this.toolsOn()) { const k = pick(['hammer', 'swap', 'orb']); Save.seen['g' + n + '.' + f] = 1; Save.give(k); Save.write(); extra += `<div class="gift"><img src="${ART[TOOLS[k].art]}" alt=""><span>This one is tricky. Pip found a ${TOOLS[k].name} for you!</span></div>`; }
    const a = await Ui.panel({ title: `Level ${n}`, cls: def.hard ? 'hard' : '', x: true, body: `${def.hard ? '<p style="margin-top:-4px"><span class="tag">Hard level</span></p>' : ''}${s ? Ui.stars(s) : ''}${Ui.goalsHtml(g.goals)}<p class="dim">${def.moves} moves${Save.best[n] ? ` · Best score ${nf(Save.best[n])}` : ''}</p>${extra}`, acts: [['play', 'Play', 'main']] });
    if (a === 'play') this.level(n);
  },
  async level(n, def = levelDef(n)) {
    const run = ++this.run, w = this.world(n); this.n = n; this.def = def; this.lesson = 0; this.skip = false;
    const game = this.game = new Game(def, def.seed && !Save.stars[n] ? def.seed : 1 + Math.floor(Math.random() * 1e6)), f = Save.fails[n] || 0; game.assist = Math.min(.24, Math.max(0, f - 1) * .06);
    await Ui.wipe(async () => { clearClock(); clock.paused = false; Sound.hush(false); Sound.tension(false); Ui.coachOff(); Ui.backdrop(w); Ui.show('game'); Hud.load(game, def); Board.locked = true; await Stage.choose(); Ui.ready(); Board.load(game); Hud.measure(); Sound.music('w' + w); });
    if (run !== this.run) return; Ui.banner(n, game.goals); at(420, () => { if (run === this.run) Hud.pip.pose(1, 1200); }); await wait(650); await Board.dropIn(); await wait(260); if (run !== this.run) return;
    Board.locked = false; this.next();
  },

  /* ---------- turns ---------- */
  touched() { this.idle = 0; Board.hint = null; this.list = null; },
  tapAnywhere() { if (this.skip) { clock.scale = 4; return true; } return false; },
  async swap(i, j) {
    const g = this.game; if (!Board.ready()) return; this.touched();
    if (Board.busy) { const seen = c => { const m = g.gem[c], a = m && Board.actors.get(m.id); return a && !a.fall && Math.abs(a.x - g.col(c)) + Math.abs(a.y - g.row(c)) < .02; }; if (seen(i) && seen(j) && g.isMove(i, j)) Board.queued = [i, j]; return; }
    if (Board.allow && !Board.allow(i, j)) { Sound.play('bad'); $('#coach .say')?.animate([{ transform: 'translateX(-50%) scale(1)' }, { transform: 'translateX(-50%) scale(1.06)' }, { transform: 'translateX(-50%) scale(1)' }], 260); return; }
    if (!g.canGrab(i) || !g.canGrab(j)) { Sound.play('bad'); const a = Board.actorAt(g.canGrab(i) ? j : i); if (a) a.vx = 9; return; }
    Board.busy = true; const steps = g.move(i, j); if (!steps) { await Board.playBad(i, j); Board.busy = false; return; }
    this.lessonDone(); Hud.moves(g.moves); await this.turn(steps);
  },
  async turn(steps) {
    const g = this.game, run = this.run; Board.busy = true; let popped = 0, color = null, chain = 0;
    for (const s of steps) if (s.k === 'wave') { chain = Math.max(chain, s.chain); for (const e of s.ev) { if (e.e === 'pop') popped++; if (e.e === 'match' && color === null) color = e.color; } }
    if (color !== null) { Hud.pip.hue(color); Hud.pip.last = color; }
    await Board.play(steps); if (run !== this.run) return; this.drift = (this.drift || 0) + Board.sync(); Hud.settle(); if (g.status !== 'won') Hud.moves(g.moves, true);
    const power = chain + Math.min(7, Math.floor(popped / 12)), word = CHEERS.find(c => power >= c[0])?.[1]; if (word && g.status !== 'won') { Ui.cheer(word); Sound.say(word); Hud.pip.pose(1, 1400); Hud.pip.hop(); }
    Board.busy = false; at(900, () => run === this.run && !Board.busy && Hud.settle());
    if (g.status === 'won') return this.win(); if (g.status === 'lost') return this.lose();
    if (g.moves <= 5) { Sound.tension(true); if (!word) Hud.pip.pose(2); if (g.moves === 5 && this.warned !== run) { this.warned = run; Ui.toast('5 moves left!'); } } else { Sound.tension(false); Hud.pip.base = 0; }
    this.next();
  },
  next() {
    const q = Board.queued; Board.queued = null; if (q && this.game.isMove(...q) && !Board.allow) { this.swap(...q); return; }
    this.idle = 0; this.list = null; this.teach();
  },

  /* ---------- lessons ---------- */
  teach() {
    const g = this.game, step = this.def.tut?.[this.lesson]; if (!step || Save.stars[this.n]) return; const KIND = { line: [SP.H, SP.V], boom: [SP.BOOM], prism: [SP.PRISM], comet: [SP.COMET] }; let move, strict = true;
    if (step.swap) { const [a, b, c, d] = step.swap; move = [g.at(a, b), g.at(c, d)]; if (!g.isMove(...move)) { this.lesson++; return; } }
    else if (step.use) { const list = g.listMoves().filter(m => m.some(c => KIND[step.use].includes(g.gem[c].sp))); if (!list.length) { if (!g.T.live.some(c => KIND[step.use].includes(g.gem[c]?.sp))) this.lesson++; return; } move = this.bestOf(list); const s = move.find(c => KIND[step.use].includes(g.gem[c].sp)); if (move[0] !== s) move = [move[1], move[0]]; }
    else { move = this.bestOf(g.listMoves()); strict = false; } if (!move) return;
    const cells = new Set(move), c = g.clone(); c.rec = true; if (!g.isCombo(g.gem[move[0]], g.gem[move[1]])) { const [i, j] = move, a = c.gem[i]; c.gem[i] = c.gem[j]; c.gem[j] = a; for (const q of c._groups([j, i])) for (const x of q.cells) cells.add(x === i ? j : x === j ? i : x); cells.add(i); cells.add(j); }
    Board.spot = [...cells]; Board.dimTo = .56; if (strict) Board.allow = (i, j) => (i === move[0] && j === move[1]) || (i === move[1] && j === move[0]);
    const top = /up here/.test(step.say); Ui.coach({ text: step.say, cells: [...cells], move: top ? null : move, spot: top ? [Hud.goalSpot(0)[0], Hud.goalSpot(0)[1] + 12] : null }); if (top) { Board.spot = null; Board.dimTo = 0; }
  },
  lessonDone() { if (this.def.tut?.[this.lesson] && !Save.stars[this.n] && $('#coach').firstChild) this.lesson++; Ui.coachOff(); },
  bestOf(list) { const g = this.game; let best = null, top = -1e9; for (const m of list) { const v = g.rate(...m); if (v > top) { top = v; best = m; } } return best; },

  /* ---------- helpers ---------- */
  toolsOn() { return !!Save.seen.kit; },
  pickTool(k) {
    if (!Board.ready() || Board.busy || Board.allow) return; this.touched(); if (Board.tool === k) { this.dropTool(); return; }
    if (!Save.tools[k]) { Sound.play('bad'); Ui.toast(`Get 3 stars to earn a ${TOOLS[k].name}`); return; }
    Sound.play('click'); Board.tool = k; Board.sel = -1; Hud.tools(); Ui.coach({ text: `<b>${TOOLS[k].name}.</b> ${TOOLS[k].say}` }); const s = $('#coach .say'), top = Board.topY - 6; s.style.top = Math.max(6, top - s.offsetHeight) + 'px';
  },
  dropTool() { Board.tool = null; Board.sel = -1; Hud.tools(); Ui.coachOff(); },
  async useTool(i, j) {
    const k = Board.tool, g = this.game; if (!k || Board.busy || i < 0) return;
    if (k === 'swap' && j === null) { const s = Board.sel; if (s < 0 || !g.adjacent(s, i)) { Board.sel = Board.can(i) ? i : -1; return; } j = i; i = s; }   // tap one gem, then its neighbor
    if (!Board.toolFits(i) || (k === 'swap' && !Board.toolFits(j))) { Sound.play('bad'); return; }
    const steps = k === 'hammer' ? g.hammer(i) : k === 'swap' ? g.freeSwap(i, j) : g.makePrism(i); if (!steps) { Sound.play('bad'); return; }
    Save.tools[k]--; Save.write(); this.dropTool(); if (k === 'hammer') await this.hammerFx(i); await this.turn(steps);
  },
  hammerFx(i) {
    Board.busy = true; const [x, y] = Board.mid(i); Board.top.effect(380, k => { const r = k < .5 ? lerp(.2, .9, ease.out(k / .5)) : lerp(.9, -.75, ease.in(clamp((k - .5) / .25, 0, 1))), s = .7 + .3 * ease.out(Math.min(1, k * 4)); L.pic('hammer', x + .55 + .644 * s * Math.sin(r), y + .35 - .644 * s * Math.cos(r), s, s, r, k > .88 ? (1 - k) / .12 : Math.min(1, k * 9)); }); return wait(285);
  },

  /* ---------- the end of a level ---------- */
  async win() {
    const g = this.game, run = this.run, n = this.n; Board.locked = true; Ui.coachOff(); Sound.tension(false); Hud.mv.classList.remove('low'); Hud.pip.pose(1); await wait(420); if (run !== this.run) return;
    const steps = g.finale();
    if (steps.length) { Ui.cheer('prismpop'); Sound.say('prismpop'); Hud.pip.hop(); await wait(1150); if (run !== this.run) return; this.skip = true; await Board.play(steps); this.skip = false; if (run !== this.run) return; Board.sync(); clock.scale = 1; }
    Hud.settle(); Hud.moves(0, true); await wait(620); if (run !== this.run) return;
    const [two, three] = this.def.stars, s = g.score >= three ? 3 : g.score >= two ? 2 : 1, was = Save.stars[n] || 0, before = Save.open(), record = g.score > (Save.best[n] || 0), gifts = [];
    if (s > was) Save.stars[n] = s; if (record) Save.best[n] = g.score; delete Save.fails[n];
    if (s === 3 && was < 3 && this.toolsOn()) { const k = pick(KIT); Save.give(k); gifts.push([k, `3 stars! You earned a ${k === 'plus' ? '<b>+5 Moves</b> bonus' : `<b>${TOOLS[k].name}</b>`}.`]); }
    const land = n % 10 === 0 && n <= LEVELS.length && !Save.chests[n]; if (land) { Save.chests[n] = 1; for (const k of KIT) Save.give(k); }
    Save.write(); Sound.play('win');
    const a = await Ui.panel({
      title: pick(['Well done!', 'Beautiful!', 'You did it!', 'Sparkling!']), cls: 'win', body: `${Ui.stars(0)}<p class="dim" style="margin:0">Level ${n} score</p><div class="bigScore">0</div>${record && was ? '<span class="tag">New best!</span>' : ''}${gifts.map(([k, t]) => `<div class="gift">${ART[TOOLS[k].art] ? `<img src="${ART[TOOLS[k].art]}" alt="">` : '<span class="btn pink" style="min-height:44px;padding:4px 12px 8px;font-size:18px"><span>+5</span></span>'}<span>${t}</span></div>`).join('')}`,
      acts: [['next', n >= before ? 'Next level' : 'Continue', 'main'], ['again', 'Play again', 'quiet']],
      ready: el => { const im = $$('.trio img', el), b = $('.bigScore', el), t0 = performance.now(); for (let k = 0; k < s; k++) setTimeout(() => { if (!el.isConnected) return; im[k].className = 'hit'; Sound.play('star', { n: k }); buzz(20); }, 480 + k * 420); const up = t => { if (!el.isConnected) return; const k = clamp((t - t0) / 1300, 0, 1); b.textContent = nf(g.score * ease.out(k)); if (k < 1) requestAnimationFrame(up); }; requestAnimationFrame(up); this.confetti(el); },
    });
    if (land) await this.landDone(n); if (a === 'again') return this.level(n); await this.toMap(before < Save.open() ? before : 0);
    if (FORGETS && n === 3 && !Save.seen.full) { Save.seen.full = 1; Save.write(); await Ui.panel({ title: 'Keep your stars', body: `<div style="width:120px;margin:-4px auto 0" class="lp"></div><p>This small window can't remember your stars after you close the browser. Continue on the game's own page: your stars come along and stay.</p>${Ui.full()}`, acts: [['no', 'Not now', 'quiet']], ready: el => { new Pip($('.lp', el), 0); } }); }
    if (before < Save.open() && !land) this.card(Save.open());
  },
  confetti(el) {
    if (calm) return; const p = $('#panels'), box = document.createElement('div'); box.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none'; p.appendChild(box);
    for (let k = 0; k < 34; k++) { const i = new Image(), s = rnd(16, 34), x = rnd(4, 96), t = rnd(1500, 2900); i.src = ART['gem' + k % 6]; i.style.cssText = `position:absolute;left:${x}%;top:-40px;width:${s}px`; box.appendChild(i); i.animate([{ transform: 'translateY(0) rotate(0)', opacity: 1 }, { transform: `translate(${rnd(-60, 60)}px, ${innerHeight * .8}px) rotate(${rnd(-500, 500)}deg)`, opacity: 1, offset: .85 }, { transform: `translate(${rnd(-80, 80)}px, ${innerHeight}px) rotate(${rnd(-600, 600)}deg)`, opacity: 0 }], { duration: t, delay: rnd(700), easing: 'cubic-bezier(.3,.2,.7,1)', fill: 'both' }); }
    setTimeout(() => box.remove(), 3800);
  },
  async landDone(n) {
    const w = n / 10 - 1, last = w === WORLDS.length - 1; Sound.play('win');
    await Ui.panel({ title: last ? 'Every land is saved!' : 'Land saved!', cls: 'win', body: `<div style="width:170px;margin:0 auto -8px" class="lp"></div><p>${last ? 'All five lands are full of color again. The Endless Sky is open: new levels, forever.' : `<b>${WORLDS[w].name}</b> is full of color again. Next stop: <b>${WORLDS[w + 1].name}</b>!`}</p><div class="gs">${['hammer', 'swap', 'orb'].map(k => `<div><img src="${ART[TOOLS[k].art]}" alt="${TOOLS[k].name}">+1</div>`).join('')}<div><span class="num">+5</span><small>moves</small></div></div>`, acts: [['ok', 'Onward!', 'main']], ready: el => { new Pip($('.lp', el), 1).hop(); this.confetti(el); } });
  },
  async lose() {
    const g = this.game, run = this.run, n = this.n; Board.locked = true; Ui.coachOff(); Sound.tension(false); Hud.pip.pose(2); await wait(700); if (run !== this.run) return; Sound.play('lose'); const left = g.goals.filter(o => o.left > 0), plus = Save.tools.plus;
    const a = await Ui.panel({ title: 'Out of moves', body: `<div style="width:120px;margin:-4px auto 0" class="lp"></div><p>${left.length === 1 && left[0].k !== 'score' && left[0].left <= 5 ? 'So close! Only this was left:' : 'Still to go:'}</p>${Ui.goalsHtml(left)}`, acts: [...(plus ? [['plus', `+5 moves (${plus})`, 'main pink']] : []), ['again', 'Try again', plus ? '' : 'main'], ['map', 'Map', 'quiet']], ready: el => { new Pip($('.lp', el), 2).hue(Hud.pip.last ?? null); } });
    if (a === 'plus') { Save.tools.plus--; Save.write(); const steps = g.addMoves(5); Hud.moves(g.moves); Hud.pip.pose(0); Board.locked = false; Sound.play('make', { sp: SP.BOOM }); Ui.toast('+5 moves!'); if (steps.length) { Board.busy = true; await Board.play(steps); Board.sync(); Board.busy = false; } this.next(); return; }
    Save.fails[n] = (Save.fails[n] || 0) + 1; Save.write(); if (a === 'again') this.level(n); else this.toMap();
  },

  /* ---------- pausing ---------- */
  async pause() {
    if (!this.game || clock.paused || $('#app').dataset.screen !== 'game' || $('#panels').classList.contains('on')) return; clock.paused = true; Sound.hush(true); if (Board.tool) this.dropTool();
    const a = await Ui.panel({ title: 'Paused', body: Ui.toggles() + Ui.full(), acts: [['go', 'Continue', 'main'], ['help', 'How to play', 'violet'], ['again', 'Restart', 'quiet'], ['map', 'Leave level', 'quiet']] });
    if (a === 'replaced') return; if (a === 'help') { await this.help(); clock.paused = false; return this.pause(); }
    clock.paused = false; Sound.hush(false); this.idle = 0; if (a === 'again') this.level(this.n); else if (a === 'map') this.toMap();
  },
  help() { return Ui.panel({ title: 'How to play', x: true, body: Ui.guide(), acts: [['ok', 'Got it', 'main']] }); },
  async settings() {
    const a = await Ui.panel({ title: 'Settings', x: true, body: Ui.toggles() + Ui.full(), acts: [['ok', 'Done', 'main'], ['help', 'How to play', 'violet'], ...(Object.keys(Save.stars).length ? [['wipe', 'Start over', 'quiet']] : [])] });
    if (a === 'help') { await this.help(); return this.settings(); }
    if (a === 'wipe') { const b = await Ui.panel({ title: 'Start over?', body: '<p>This erases your stars, scores and helpers. It can\'t be undone.</p>', acts: [['no', 'Keep playing', 'main'], ['yes', 'Erase everything', 'quiet']] }); if (b === 'yes') { Object.assign(Save, { stars: {}, best: {}, fails: {}, seen: {}, chests: {}, tools: { hammer: 0, swap: 0, orb: 0, plus: 1 } }); Save.write(); if ($('#app').dataset.screen === 'map') MapView.enter(); } }
  },
  key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const s = $('#app').dataset.screen, open = $('#panels').classList.contains('on');
    if (e.key === 'm' || e.key === 'M') { const on = !(Save.set.music || Save.set.sfx); Save.set.music = Save.set.sfx = Save.set.voice = on; Save.write(); Sound.changed(); Ui.toast(on ? 'Sound on' : 'Sound off'); return; }
    if (open) { if (e.key === 'Escape') { const x = $('#panels [data-a=x], #panels [data-a=go]'); x?.click(); } return; }
    if (s === 'title' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#playBtn').click(); } else if (s === 'map' && e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') $('#mapPlay').click();
    else if (s === 'game') { if (e.key === 'Escape' || e.key === 'p') { if (Board.tool) this.dropTool(); else this.pause(); } else if (Board.key(e.key)) { e.preventDefault(); this.touched(); } }
  },

  /* ---------- the heartbeat ---------- */
  frame(real) {
    Sound.pump(); const dt = stepClock(real); if ($('#app').dataset.screen !== 'game' || !Board.game || clock.paused) return; Board.draw(dt); Hud.frame(dt);
    if (Board.ready() && !Board.busy && !Board.tool && !$('#coach').firstChild && !$('#panels').classList.contains('on')) {
      this.idle += real; if (this.idle > 1500 && !Board.hint) this.think(); if (this.idle > 7000 && Board.hint) { this.idle = 4200; Board.nudge(); }
    }
  },
  think() {                             // looks for a good move to show, one per frame, so nobody notices
    if (!this.list) { const l = this.game.listMoves(); for (let k = l.length - 1; k > 0; k--) { const n = Math.floor(rnd(k + 1)); [l[k], l[n]] = [l[n], l[k]]; } this.list = l.slice(0, 7); this.top = -1e9; return; }
    const m = this.list.pop(); if (!m) { Board.hint = this.pick; return; } const v = this.game.rate(...m); if (v > this.top) { this.top = v; this.pick = m; }
  },
};

/* ---------- start ---------- */
(async () => {
  await Promise.all([loadArt(), document.fonts ? Promise.race([document.fonts.load('700 20px Fredoka'), nap(1200)]) : 0]); Flow.boot();
  const loop = t => { requestAnimationFrame(loop); if (!Flow.manual) Stage.beat(t); }; requestAnimationFrame(loop);
  let rt; const fit = () => { clearTimeout(rt); rt = setTimeout(() => { if (Board.game) { Board.layout(); Hud.measure(); if (Flow.lesson !== undefined && $('#coach').firstChild && !Board.tool) Flow.teach(); } if ($('#app').dataset.screen === 'map') { MapView.refresh(); MapView.stand(MapView.at || Save.open()); } }, 90); };
  addEventListener('resize', fit); addEventListener('orientationchange', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe($('#app'));
  addEventListener('keydown', e => { Ui.keys = true; Flow.key(e); }); addEventListener('pointerdown', () => { Ui.keys = false; }, true); document.addEventListener('visibilitychange', () => { if (document.hidden && Board.game && Flow.game?.status === 'play' && !Board.busy) Flow.pause(); });
  for (const ev of ['gesturestart', 'dblclick']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
})();
