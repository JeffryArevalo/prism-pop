// Loads the rules engine and the levels (plain browser scripts) into Node.
import fs from 'fs';
const dir = new URL('../js/', import.meta.url);
const code = ['engine.js', 'balance.js', 'levels.js'].map(f => fs.readFileSync(new URL(f, dir), 'utf8')).join('\n');
export const { SP, GLOOM, Game, LEVELS, WORLDS, levelDef, COLOR_KEYS } =
  new Function(code + '\nreturn { SP, GLOOM, Game, LEVELS, WORLDS, levelDef, COLOR_KEYS };')();
