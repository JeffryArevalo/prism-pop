// Renders Pip, the letters and the lands into out/ as lossless PNG. The gems and everything around them come from Blender: stones.py, props.py.
//   node bake.mjs            everything      node bake.mjs pip,logo      node bake.mjs world2,word_shiny
import fs from 'fs'; import { rig } from './rig.mjs';
import { logoSrc, LOGO } from './gem.glsl.mjs'; import { pipSrc } from './pip.glsl.mjs'; import { worldSrc, ASPECT } from './world.glsl.mjs';
const want = (process.argv[2] || 'pip,logo,words,world0,world1,world2,world3,world4').split(','), r = await rig(), out = f => 'out/' + f + '.png', t0 = Date.now();
fs.mkdirSync('out', { recursive: true });
if (want.includes('pip')) for (const p of [0, 1, 2]) await r.render({ src: pipSrc, w: 880, h: 880, spp: 9, uniforms: { uZoom: 2.5, uPose: p } }, out('pip' + p));
if (want.includes('logo')) {
  await r.page.evaluate(([f, L]) => makeField('logo', { font: f, letters: L.letters, w: L.w, h: L.h }), [fs.readFileSync('../fonts/titanone-TitanOne-Regular.ttf').toString('base64'), LOGO]);
  await r.render({ src: logoSrc, w: 1760, h: 1280, spp: 9, field: 'logo' }, out('logo_letters'));
}
if (want.some(w => /^word/.test(w))) {           // the announcer's words in the same gem letters as the logo, on a gentle arch
  const src = logoSrc.replace('/uRes.y*2.;', '/400.;').replace('p*s.y*.5+s*.5', 'p*800.+s*.5'), font = fs.readFileSync('../fonts/titanone-TitanOne-Regular.ttf').toString('base64');
  for (const [name, text, id0] of [['shiny', 'Shiny!', 2], ['bright', 'Bright!', 0], ['brilliant', 'Brilliant!', 4], ['dazzling', 'Dazzling!', 5], ['radiant', 'Radiant!', 1], ['spectacular', 'Spectacular!', 0], ['prismpop', 'Prism Pop!', 0]]) {
    if (!want.includes('words') && !want.includes('word_' + name)) continue;
    const { w, h } = await r.page.evaluate(async ([font, name, text, id0]) => {
      if (!window.logoFont) { window.logoFont = 1; const ff = new FontFace('Logo', 'url(data:font/ttf;base64,' + font + ')'); await ff.load(); document.fonts.add(ff); }
      const size = .72, c = new OffscreenCanvas(8, 8).getContext('2d'); c.font = '1000px Logo'; const adv = [...text].map(ch => (c.measureText(ch).width / 1000 + .018) * size), W = adv.reduce((a, b) => a + b), bend = .10 / (W * W / 4), letters = []; let x = -W / 2, n = id0;
      [...text].forEach((ch, i) => { const m = c.measureText(ch), cx = x + adv[i] / 2, mid = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2000 * size; x += adv[i]; if (ch === ' ') return; letters.push({ ch, x: cx, y: mid - .22 - bend * cx * cx, size, rot: 2 * bend * cx, id: n++ % 7 }); });
      const w = Math.ceil((W + .5) * 400 / 2) * 2, h = 440; for (const l of letters) l.rot = -l.rot * -1; await makeField(name, { font, letters, w: w * 2, h: h * 2, px: 800 }); return { w, h };
    }, [font, name, text, id0]);
    await r.render({ src, w, h, spp: 9, field: name }, out('word_' + name)); console.log(name, w, h);
  }
}
for (let w = 0; w < 5; w++) if (want.includes('world' + w)) await r.render({ src: worldSrc(w), w: 1200, h: 1200 * ASPECT, spp: 4, tile: 80, alpha: false }, out('world' + w));
console.log(want.join(), ((Date.now() - t0) / 1000).toFixed(0) + 's'); await r.close();
