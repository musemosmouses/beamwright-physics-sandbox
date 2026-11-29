# BEAMWRIGHT 2 — 6 materials, 5 challenges, siege waves &amp; storms

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/musemosmouses/beamwright-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/musemosmouses/beamwright-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Built for the [make.fun Best Physics Sandbox Game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

A 2D physics sandbox game at sunset. Build structures and vehicles from six materials — pine,
steel, rope, bamboo, glass and spring coils — then test them with earthquakes, meteors,
gusts of wind, full storms and explosive barrels. Beams glow green → yellow → red as stress
rises, so you can see exactly where a build will fail before it snaps. The world is alive
now: a layered sunset sky, drifting clouds, parallax hills, textured ground and gorge water,
plus debris, smoke, sparks, fireballs and splashes, screen shake and lightning flashes.

## What's new in v2
- **Visual overhaul** — sunset sky, drifting seeded clouds, parallax hills, textured
  ground (grass, dirt strata, stones), gorge water, and textured beams (wood grain,
  steel highlight + rivets, bamboo joints, dashed rope, translucent glass, zigzag springs).
- **Particles** — tumbling debris, rising smoke, sparks, expanding fireballs, splashes, rain.
- **New materials** — glass (brittle, shatters into shards) and spring coils (soft, bouncy).
- **Explosive barrels** — blow up on a hard impact or a cannonball hit, with a radial blast,
  fireball, screen shake and flash.
- **Siege challenge** — defend the keep from 3 waves of cannonballs; score = keep integrity.
- **Storm** — rain, lightning flashes and swinging gusts; survive 30 seconds.
- **Medals** — bronze / silver / gold per challenge, with a total in the HUD.
- **New sounds** — explosion booms, creaking timber and rolling thunder (WebAudio synth).

## Challenges
- **Bridge** — build a bridge across the gorge and drive the cart over it.
- **Tower** — build a tower up to the flag, 330px high.
- **Flyer** — launch the thruster cart onto the high ledge.
- **Siege** — hold the keep through 3 waves of cannonballs.
- **Storm** — survive 30 seconds of rain, lightning and gusts.

## Play
Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). Drag to place beams, spawn balls, crates, wheels,
balloons, thrusters and explosive barrels. Keys: 1 beam, 2 spawn, 3 grab, 4 erase,
Space pause, U undo, Q quake, M meteor, G gust, S storm, R reset.

Scenes: `?scene=bridge|tower|vehicle|collapse|siege|storm|build`. The simulation
is deterministic: fixed timestep, seeded RNG, no network. Medals are awarded
per challenge (bronze / silver / gold) and counted in the HUD.

## Hand in
`MAKEFUN_OUTPUT_DIR=out node main.ts` writes `out/` with `game/`,
`screenshots/` and `dossier.json`.

License: MIT (SPDX-License-Identifier: MIT).
