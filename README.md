# lantern-deep

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/blupoint44/lantern-deep/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/blupoint44/lantern-deep/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Deep** is an original maze-descent game that runs in a desktop browser from static files — no build step, no network requests. You are a lantern-bearer working through eight mazes under the hill, each bigger than the last, racing a clock and a step counter to the coral EXIT portal. Coloured keys hide in dead ends and open matching doors on the route; spike plates on the obvious path add +3 seconds; violet wraiths patrol the halls and chase when they sense your light; and your lantern oil burns down as you wander, so every wrong turn literally costs you light and speed. The minimap only fills in where you have actually been — the exit star is always known, the way there is not.

## How to play

- **Move:** WASD or arrow keys (queued turns, so cornering is instant), click/tap any tile to pathfind-walk there, or swipe on touch
- **Goal:** reach the glowing EXIT portal in all 8 mazes
- **Keys & doors:** pick up a coloured key, then walk into the matching door
- **Lantern oil:** drains as you move; grab orange flasks to refill. An empty lantern means a dimmer, slower bearer
- **Danger:** spike plates add +3s to your clock; a wraith's touch costs a heart and sends you back to START (3 hearts per maze)
- **Score:** coins +50, gems +250, keys and doors, finishing under par time, hearts kept — three stars per maze
- **Pause:** P or Esc · **Restart maze:** R · **Mute:** M · **Start / next:** Enter

## Features

- Eight hand-tuned levels (11×9 up to 29×19) generated from seeds with a recursive-backtracker carve plus loop-braiding, so routes branch and wrong turns cost time instead of guaranteeing a dead end
- Fog-of-war minimap with explored percentage, seen doors/keys, player dot and a pulsing exit star
- Timed and counted runs: clock vs par, steps vs par, coins, score, hearts and oil all live in the HUD
- Wraith AI that patrols real maze paths, chases within earshot and gives up after losing the scent
- Smooth cell-to-cell movement with easing, click-to-walk BFS pathfinding, particles, floating score text, screen shake and a confetti finish with a star-rated results card
- Synthesised WebAudio sound (coins, keys, doors, traps, fanfare, ambient pad) — no audio files
- Source split into single-job modules under `game/src/`: `maze-gen.js`, `levels.js`, `player.js`, `enemies.js`, `render.js`, `minimap.js`, `hud.js`, `particles.js`, `audio.js`, `input.js`, `rng.js`, `main.js`

## Run it

Serve the `game/` folder with any static server and open `index.html`, e.g. `python3 -m http.server --directory game`. To produce the make.fun hand-in bundle: `MAKEFUN_OUTPUT_DIR=out node main.ts`.

Made for [make.fun](https://make.fun/?ref=cc9ads3n) — referral `cc9ads3n`.
