# kestrel

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/0xjouje-ai/makefun-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/0xjouje-ai/makefun-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Kestrel is an original space exploration game: pilot the survey ship Kestrel across Sector LYRA-9, chart six unmapped worlds, investigate strange signals between them, and mind your fuel — every burn is a decision, and the far worlds pay the most. It runs offline in any desktop browser — no build step, no network requests, all sound synthesized in code.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 and press Enter (or click LAUNCH) to play.

## How to play

- **W A S D / arrows** — thrust (burns fuel; drifting is free)
- **Click** — set a nav beacon; the ship steers itself there
- **Space (hold)** — scan a nearby planet, slow and steady
- **E** — investigate a strange signal (costs 6 fuel, always changes the next move)
- **F** — buy fuel at Port Meridian · **C** — sell survey data there
- **P** — pause · **M** — mute · **R** — fly again after the run ends

Chart all six worlds, then bring the Kestrel home to Port Meridian to complete the expedition. Asteroids hurt, solar flares drain fuel in the open, and empty tanks strand you.

## Layout

- `game/index.html` — the page, HUD and overlays
- `game/src/config.js` — sector constants, worlds, economy
- `game/src/random.js` — seeded random source
- `game/src/world.js` — sector generation, flight physics, scanning, anomalies, docking, flares, log
- `game/src/input.js` — keyboard and mouse input
- `game/src/render.js` — canvas drawing and HUD sync
- `game/src/audio.js` — synthesized Web Audio sounds
- `game/src/shots.js` — staged screenshot scenes (real simulation, autopilot)
- `game/src/main.js` — game loop and screens
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`

---

<sub>Entered on [make.fun](https://make.fun/?ref=z1zw2h6p&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
