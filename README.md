# BEAMWRIGHT — build it, break it, fly it

A 2D physics sandbox game. Build structures and vehicles from pine,
steel, rope and bamboo beams, then test them with earthquakes, meteors
and gusts of wind. Beams glow green → yellow → red as stress rises,
so you can see exactly where a build will fail before it snaps.

## Challenges
- **Bridge** — build a bridge across the gorge and drive the cart over it.
- **Tower** — build a tower up to the flag, 330px high.
- **Flyer** — launch the thruster cart onto the high ledge.

## Play
Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). Drag to place beams, spawn balls, crates, wheels,
balloons and thrusters. Keys: 1 beam, 2 spawn, 3 grab, 4 erase,
Space pause, U undo, Q quake, M meteor, G gust, R reset.

Scenes: `?scene=bridge|tower|vehicle|collapse|build`. The simulation
is deterministic: fixed timestep, seeded RNG, no network.

## Hand in
`MAKEFUN_OUTPUT_DIR=out node main.ts` writes `out/` with `game/`,
`screenshots/` and `dossier.json`.

License: MIT (SPDX-License-Identifier: MIT).
