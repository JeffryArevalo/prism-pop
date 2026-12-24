// Puts the whole game into one file: node src/build.mjs  ->  ../index.html
import fs from 'fs';
const here = new URL('./', import.meta.url), read = f => fs.readFileSync(new URL(f, here), 'utf8');
const js = ['engine', 'balance', 'levels', 'art', 'voice', 'paint', 'gfx', 'audio', 'board', 'ui', 'map', 'main'].map(f => read(`js/${f}.js`)).join('\n');
const css = read('style.css').replace('{{FONT}}', () => read('fonts/fredoka.b64').trim()), icon = fs.existsSync(new URL('art/icon.b64', here)) ? read('art/icon.b64').trim() : 'data:,';
const html = read('page.html').replaceAll('{{ICON}}', () => icon).replace('{{CSS}}', () => css).replace('{{JS}}', () => `(() => {\n'use strict';\n${js.replaceAll('</script', '<\\/script')}\nif (/[?&]test/.test(location.search)) window.PP = { Flow, Board, Hud, Ui, Save, Sound, MapView, Game, LEVELS, SP, clock, levelDef, Stage, L, Sheet };\n})();`);
const out = process.argv[2] || new URL('../index.html', here); fs.writeFileSync(out, html); console.log((html.length / 1024).toFixed(0) + ' KB', String(out));
