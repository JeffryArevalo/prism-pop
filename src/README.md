# Prism Pop: working notes

Notes for whoever changes the game. The code and artwork are made by Claude, under Jeffry's direction.

`index.html` in the folder above is the finished game: one file that needs nothing else. It is put together from this folder, so make changes here and never in `index.html`.

| What | Where |
| --- | --- |
| Rules: matches, specials, combos, goals | `js/engine.js` |
| The 50 levels, and the recipe for endless ones | `js/levels.js` |
| Moves and star scores per level (written by a test, not by hand) | `js/balance.js` |
| Drawing, effects, touch | `js/gfx.js`, `js/board.js` |
| Music, sounds, announcer | `js/audio.js`, `js/voice.js` |
| Goals, panels, Pip, map, game flow | `js/ui.js`, `js/map.js`, `js/main.js`, `page.html`, `style.css` |

Run these from the game folder:

- `node src/build.mjs` puts everything into `index.html`.
- `node src/test/engine.test.mjs` checks the rules. Run it after changing `engine.js` or `levels.js`.
- `node src/test/balance.mjs` plays 240 games on each of the 150 levels with a player of average skill and sets the moves and star scores. It takes about 7 minutes. Run it after changing levels or rules. Add `check` to only see win rates.

Artwork: `art/bake.mjs` draws the pictures (from inside `art/`), `art/pack.py` compresses them into `js/art.js`, `art/icon.py` makes `icon.png` and `share.jpg`. Voice: `audio/voice.py`.

Two things that are easy to break on iPhones:

- **Sharpness.** An iPhone has three screen dots per point, so check pictures at that density. Pictures need about twice the dots they cover, because WebP stores color at half resolution. The board only stays sharp when its cells, margin and position are whole screen dots (`layout()` in `js/board.js`).
- **Sound.** With the ring switch on silent, an iPhone mutes the game unless the page plays media. `unlock()` in `js/audio.js` does two things for that, and both are needed: one works on the game's own page, the other in a window on another website.

## Licences

- Fonts Fredoka and Titan One: SIL Open Font License, texts in `fonts/`.
- Announcer: spoken by the open Kokoro voice model, Apache License 2.0.
- Name, gems, characters, levels, music and sounds were made for this game.
