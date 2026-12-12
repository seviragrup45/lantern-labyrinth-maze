[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/seviragrup45/lantern-labyrinth-maze/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/seviragrup45/lantern-labyrinth-maze/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Lantern Labyrinth

Entry for the make.fun bounty [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200): an original desktop browser maze game drawn entirely as canvas geometry. You are a lantern orb gliding through a fogged procedural labyrinth. The golden exit gate is always marked by a light beacon — but it stays sealed until you collect every cyan gate crystal hidden in the maze.

## How it plays

- **The maze you can see:** seeded recursive-backtracker mazes with braided loops, three stages (17x13, 21x15, 25x17), glowing stone walls, and fog of war that your lantern light pushes back.
- **A way out worth finding:** the exit gate stands on the cell with the longest true path from the start, marked with a beacon, lock pips, and a compass arrow — yet it only opens once all gate crystals are collected.
- **A map that fills as you go:** explored cells light up in the maze and draw themselves onto the side minimap, with a live explored percentage and progress bar.
- **A run timed and counted:** clock, steps, explored %, crystals, hints and score are always on the HUD. Ember traps add +3 seconds; hints light the true path for -100 points (3 per stage); finishing earns a par-time bonus and a 1–3 star rating.
- **Keyboard and mouse:** WASD / arrow keys glide cell to cell, clicking any cell sets a waypoint and walks the true path there, buttons are clickable, hover highlights cells. `H` hint, `R` restart, `N` new maze, `P`/`Esc` pause, `1`/`2`/`3` choose stage. `?seed=N` fixes the labyrinth.

No audio, no images, no network requests, no living creatures — only light, geometry and one golden gate. Original game by seviragrup45.

## The entry

- `game/` — the game as static files: `game/index.html` opens in desktop Chrome and plays offline (`game/src/` holds config, random, world, render, input, shots and main modules).
- `screenshots/` — 4 real renders of the game's own code in headless Chrome: title, mid-run with the map half filled, a well-explored stage with the hint lit, and the finished run with time, steps and score.
- `main.ts` — the hand-in program (Node 22, standard library only): copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library.

## How to run

```bash
node serve.ts            # serves game/ on http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```
