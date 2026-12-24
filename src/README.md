# Prism Pop: working notes

Notes for whoever changes the game. The code and artwork are made by Claude, under Jeffry's direction.

`index.html` in the folder above is the finished game: one file that needs nothing else. It is put together from this folder, so make changes here and never in `index.html`.

| What | Where |
| --- | --- |
| Rules: matches, specials, combos, goals | `js/engine.js` |
| The 50 levels, and the recipe for endless ones | `js/levels.js` |
| Moves and star scores per level (written by a test, not by hand) | `js/balance.js` |
| Drawing: the graphics chip, the picture sheet, light and sparks | `js/paint.js`, `js/gfx.js` |
| The board: movement, effects, touch | `js/board.js` |
| Music, sounds, announcer | `js/audio.js`, `js/voice.js` |
| Goals, panels, Pip, map, game flow | `js/ui.js`, `js/map.js`, `js/main.js`, `page.html`, `style.css` |

Run these from the game folder:

- `node src/build.mjs` puts everything into `index.html`.
- `node src/test/engine.test.mjs` checks the rules. Run it after changing `engine.js` or `levels.js`.
- `node src/test/balance.mjs` plays 240 games on each of the 150 levels with a player of average skill and sets the moves and star scores. It takes about 7 minutes. Run it after changing levels or rules. Add `check` to only see win rates.

## Artwork

Run these from inside `art/`. The pictures land in `art/out/`, which is not saved in git.

1. Gems, orb, rocks, chains and helpers are modelled in [Blender](https://www.blender.org) 4.5 (free): `blender -b --factory-startup -P stones.py -- out/raw 384 64 gem0,gem0b,boom0`, the same with `props.py`, and `props.py -- out/raw 760 64 logo_orb` for the logo. Each script lists its jobs at the top. Light and materials are in `studio.py`.
2. `python stones_finish.py` adds the darker rim and the glow.
3. `node bake.mjs` draws Pip, the letters and the lands.
4. `python pack.py` colors Pip for each gem, compresses everything and writes `js/art.js`.
5. `python icon.py` makes `icon.png` and `share.jpg`.

Voice: `audio/voice.py`.

## Easy to break on phones

- **Sharpness.** An iPhone has three screen dots per point, so check pictures at that density. Pictures need about twice the dots they cover, because WebP stores color at half resolution. The board only stays sharp when its cells and its position are whole screen dots (`layout()` in `js/board.js`).
- **Smoothness.** A frame is one list of tiles that the graphics chip draws in a single step. Keep it that way: no canvas shadows or filters, no new objects per gem, and nothing that makes the browser measure the page during a turn (`offsetWidth`, `getBoundingClientRect`). Pictures and texts that a turn needs are prepared before it starts.
- **Low Power Mode.** Safari then gives a page only 30 frames per second. `Stage` in `js/paint.js` notices this and lets a worker draw, which keeps 60. Add `?worker` to the address to force it.
- **Lost graphics.** Phones can drop the graphics memory of a page in the background. `Stage` rebuilds everything when that happens.
- **Sound.** With the ring switch on silent, an iPhone mutes the game unless the page plays media. `unlock()` in `js/audio.js` does two things for that, and both are needed: one works on the game's own page, the other in a window on another website.

## Licences

- Fonts Fredoka and Titan One: SIL Open Font License, texts in `fonts/`.
- Announcer: spoken by the open Kokoro voice model, Apache License 2.0.
- Name, gems, characters, levels, music and sounds were made for this game.
