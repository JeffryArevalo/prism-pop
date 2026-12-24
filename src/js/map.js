/* ============================================================
   THE MAP
   Five painted lands stacked on top of each other, plus an endless
   sky above them. Everything you have not reached yet is still grey.
   ============================================================ */
const GAP = 84, TOP = 150;              // the bank of clouds between two lands, where the name sign stands; room above the sky
const MapView = {
  // the same curve the lands were painted with (see art/world.glsl.mjs)
  path(w, v) { const s = w === 1 || w === 3 ? -1 : 1; return .56 * s * Math.sin(2 * Math.PI * 1.5 * v) + .06 * Math.sin(2 * Math.PI * 3 * v); },
  init() {
    this.el = $('#scroll'); this.lands = $('#lands'); $('#mapSet').innerHTML = ICON.gear; $('[data-art=star]').src = ART.star;
    this.lands.addEventListener('click', e => { const b = e.target.closest('.node'); if (!b) return; const n = +b.dataset.n; if (n > Save.open()) { Sound.play('bad'); b.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 90, iterations: 2 }); Ui.toast(`Finish level ${Save.open()} first`); return; } Sound.play('click'); Flow.card(n); });
    $('#mapSet').onclick = () => Flow.settings(); $('#mapPlay').onclick = () => { Sound.play('click'); Flow.card(Save.open()); };
  },
  decade() { return Math.max(0, Math.floor((Save.open() - LEVELS.length - 1) / 10)); },       // which ten endless levels the sky shows
  build() {
    const open = Save.open(), sky0 = LEVELS.length + this.decade() * 10, stars = Array.from({ length: 60 }, () => `<i style="left:${rnd(100).toFixed(1)}%;top:${rnd(78).toFixed(1)}%;opacity:${rnd(.25, .95).toFixed(2)};transform:scale(${rnd(.5, 1.2).toFixed(2)})"></i>`).join('');
    const dots = Array.from({ length: 64 }, (_, k) => { const v = (k + .5) / 64 * .97; return `<circle cx="${((this.path(0, v) + 1) * 50).toFixed(2)}" cy="${(240 * (1 - v)).toFixed(2)}" r=".9"/>`; }).join('');
    const nodes = (from, w) => Array.from({ length: 10 }, (_, j) => this.node(from + j + 1, w, (j + .5) / 10, open)).join('');
    this.lands.innerHTML = `<div class="land sky" data-w="5">${stars}<div class="note"><b>Endless Sky</b><br>${open > LEVELS.length ? 'New levels, forever' : 'Finish all five lands to come up here'}</div><div class="strip"><svg viewBox="0 0 100 240" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;stroke:none;fill:rgba(255,255,255,.55)">${dots}</svg>${nodes(sky0, 0)}</div></div>` +
      [4, 3, 2, 1, 0].map(w => `<div class="land" data-w="${w}"><div class="strip"><div class="pic w${w}"></div><div class="fog"><div class="pic grey w${w}"></div></div>${nodes(w * 10, w)}</div></div><div class="foot" data-f="${w}"><div class="strip w${w}"></div><div class="ribbon" data-r="${w}"></div></div>`).join('') + '<div id="mapPip"></div>';
    this.pip = new Pip($('#mapPip')); this.at = 0; this.refresh();
  },
  node(n, w, v, open) {
    const s = Save.stars[n] || 0, hard = levelDef(n).hard, x = (this.path(w, v) + 1) * 50; return `<button class="node ${n > open ? 'lock' : n === open ? 'now' : ''} ${hard ? 'hard' : ''}" data-n="${n}" style="left:${x.toFixed(2)}%;top:${((1 - v) * 100).toFixed(2)}%" aria-label="Level ${n}${n > open ? ', locked' : s ? `, ${s} stars` : ''}">${n > open ? ICON.lock : n}${s ? `<span class="stars">${[1, 2, 3].map(k => `<img src="${ART.star}" class="${s >= k ? '' : 'off'}" alt="">`).join('')}</span>` : ''}</button>`;
  },
  size() { const w = Math.min($('#app').clientWidth, 720); return { w, h: w * 2.4 }; },
  spot(n) {                             // where level n sits, in pixels inside the scrolling area
    const { w, h } = this.size(), W = $('#app').clientWidth, L = LEVELS.length, sky = n > L, k = sky ? 0 : Math.floor((n - 1) / 10), v = (((n - 1) % 10) + .5) / 10;
    return { x: W / 2 + this.path(sky ? 0 : k, v) * w / 2, y: TOP + (sky ? 0 : h + (4 - k) * (h + GAP)) + (1 - v) * h };
  },
  refresh(shown = Save.open()) {        // shown: up to where color has returned
    const done = shown - 1;
    $$('.land', this.lands).forEach(l => { const w = +l.dataset.w, f = $('.fog', l); if (!f) return; const part = done < w * 10 ? 0 : clamp((done + 1.2 - w * 10) / 10, 0, 1); f.style.height = part >= 1 ? '0' : `${((1 - part) * 100).toFixed(1)}%`; f.classList.toggle('all', !part); });
    $$('.foot', this.lands).forEach(f => f.classList.toggle('dull', done < +f.dataset.f * 10));
    $$('.ribbon', this.lands).forEach(r => { const w = +r.dataset.r, got = Array.from({ length: 10 }, (_, j) => Save.stars[w * 10 + j + 1] || 0).reduce((a, b) => a + b, 0); r.innerHTML = `${WORLDS[w].name}<small><img src="${ART.star}" alt="">${got} / 30</small>`; });
    $('#mapStars').textContent = Object.values(Save.stars).reduce((a, b) => a + b, 0); const n = Save.open(); $('#mapPlay span').textContent = n === 1 ? 'Start' : 'Level ' + n;
    $('#mapKit').innerHTML = Flow.toolsOn() ? ['hammer', 'swap', 'orb'].map(k => `<img src="${ART[TOOLS[k].art]}" alt="${TOOLS[k].name}"><b>${Save.tools[k]}</b>`).join('') : '';
  },
  stand(n, move) {                      // on top of the level, or beside it when the next level or the next land's sign is right above
    const p = this.spot(n), el = $('#mapPip'), W = $('#app').clientWidth, big = W > 720 ? 1.26 : 1, up = n % 10 ? this.spot(n + 1).x - p.x : 0; let side = 0;
    if (Math.abs(up) < 80 * big) { side = (up ? up < 0 : p.x > W / 2) ? big : -big; if (Math.abs(p.x + side * 72 - W / 2) > W / 2 - 46 * big) side = -side; }
    el.style.transition = move ? '' : 'none'; el.style.left = p.x + side * 72 + 'px'; el.style.top = p.y + Math.abs(side) * 52 + 'px'; this.at = n; if (move) this.pip.hop(); },
  scrollTo(n, smooth) { const y = this.spot(n).y - $('#app').clientHeight * .56; this.el.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' }); },
  enter(from) {                         // from: the level that was the newest one before this visit
    const n = Save.open(); this.build(); if (from && from < n) { this.refresh(from); this.stand(from); this.scrollTo(from); } else { this.stand(n); this.scrollTo(n); }
  },
  async celebrate(from) {               // color flows back, Pip hops on
    const n = Save.open(); if (!from || from >= n) return; await new Promise(r => setTimeout(r, 350)); this.refresh(n); this.scrollTo(n, true); this.stand(n, true); this.pip.pose(1, 1300); Sound.play('make', { sp: SP.BOOM }); await new Promise(r => setTimeout(r, 950));
  },
};
