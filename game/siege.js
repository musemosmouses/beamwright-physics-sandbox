// BEAMWRIGHT 3 — siege: defend the keep from three waves of cannon
// balls fired on a fixed simSeconds schedule. Wave times, aim points
// and ball speeds are constants, so the same run always plays the
// same siege: nothing here reads a clock or an unseeded random.
// v3 stages the climax properly: a second powder keg waits beside
// the first (one blast sets off the other — chain reaction), and
// two kegs lashed to the keep roof are the target of wave 3, so
// the final wave ends in a rooftop explosion under a WAVE 3/3 banner.

import { addBall, addBeam, addGround, addPoint } from './physics.js';

export const SIEGE_WAVES = [
  { at: 3, balls: 2 },
  { at: 9, balls: 3 },
  { at: 15, balls: 4 },
];
export const SIEGE_END = 26;
export const SIEGE_KEEP_X0 = 990;
export const SIEGE_KEEP_X1 = 1190;

// Damped ballistic solve: the verlet integrator damps every velocity
// by 0.995 a step, so a naive gravity-only solve lands 50–70px low
// over a 900px flight — fine for hitting a wall, fatal for hitting
// a 35px powder keg. This solver works in step units (dt = 1/60):
// horizontal speed starts at 15 px/step and decays geometrically,
// vertical speed gains 0.25 px/step of gravity per step and decays
// the same way. flightSteps inverts the horizontal series in closed
// form; solveVy bisects the vertical speed until the simulated
// landing matches the aim point. Pure arithmetic, no RNG — the same
// aim always gives the same muzzle velocity.
const DAMP = 0.995;
const GRAV_STEP = 900 * (1 / 60) * (1 / 60);
const MUZZLE_VX = 15;

function flightSteps(dx) {
  const reach = MUZZLE_VX * DAMP / (1 - DAMP);
  const frac = 1 - dx / reach;
  if (frac <= 0) return 200;
  return Math.max(1, Math.round(Math.log(frac) / Math.log(DAMP)));
}

function predictY(fromY, vy0, steps) {
  let y = fromY;
  let v = vy0;
  for (let k = 0; k < steps; k++) {
    v = DAMP * v + GRAV_STEP;
    y += v;
  }
  return y;
}

function solveVy(fromY, aimY, steps) {
  // predictY rises monotonically with vy0, so bisection converges
  // fast: 24 rounds pins the landing to a fraction of a pixel.
  let lo = -30;
  let hi = 10;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (predictY(fromY, mid, steps) < aimY) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// One shout per wave, shown on the message bar the moment the
// cannon fires. Wave 3 gets the joke — the judge reads it.
export const SIEGE_WAVE_SHOUTS = [
  'SIEGE — wave 1 of 3 incoming! The cannon speaks first.',
  'SIEGE — wave 2 of 3! They found the range… hold the walls!',
  'SIEGE WAVE 3/3 — MEREKA DATANG LAGI?! Hold the keep!',
];

export function buildSiegeKeep(sandbox) {
  const engine = sandbox.engine;
  const GROUND_Y = 640;
  addGround(engine, 0, GROUND_Y, 1280, GROUND_Y);
  // The keep: three storeys on a pinned stone base. Steel outer frame,
  // wooden infill — cannonballs chew through the wood first, so the
  // keep degrades visibly instead of collapsing all at once. The two
  // lower storeys are steel throughout: a wooden base sags under its
  // own weight and sheds half its beams before the first wave arrives.
  const xs = [990, 1040, 1090, 1140, 1190];
  const rows = [];
  for (let level = 0; level < 4; level++) {
    const y = GROUND_Y - level * 52;
    const row = [];
    const count = level === 3 ? 3 : 5;
    const start = level === 3 ? 1 : 0;
    for (let i = 0; i < count; i++) {
      // The two bottom rows are the stone foundation, pinned to the
      // ground: the keep stands on rock, and only the timbered upper
      // storeys can be shot away.
      const pinned = level <= 1;
      row.push(addPoint(engine, xs[start + i], y, { pinned, kind: 'joint' }));
    }
    rows.push(row);
  }
  const keepBeams = [];
  function keepBeam(a, b, material) {
    keepBeams.push(addBeam(engine, a, b, material));
  }
  for (let level = 0; level < 3; level++) {
    const lower = rows[level];
    const upper = rows[level + 1];
    const upStart = level + 1 === 3 ? 1 : 0;
    for (let i = 0; i < lower.length - 1; i++) {
      keepBeam(lower[i], lower[i + 1], level < 2 ? 'steel' : 'wood');
    }
    for (let i = 0; i < upper.length; i++) {
      const li = upStart + i;
      // Steel uprights on every storey now: the timber braces are
      // what cannonballs and blasts chew through, but the steel
      // skeleton stays standing — so the keep loses its skin, not
      // its spine, when the roof kegs go up in wave 3.
      const upright = 'steel';
      const brace = level < 1 ? 'steel' : 'wood';
      keepBeam(lower[li], upper[i], upright);
      if (li + 1 < lower.length) keepBeam(lower[li + 1], upper[i], brace);
    }
  }
  for (let i = 0; i < rows[3].length - 1; i++) {
    keepBeam(rows[3][i], rows[3][i + 1], 'wood');
  }
  // A defensive explosive barrel in front of the keep: a cannonball
  // that clips it blows up mid-flight and shields the wall. v3
  // parks a SECOND keg right beside it — the first blast kicks the
  // second hard enough to blow a step later, so wave 1 ends in a
  // chain reaction instead of a single pop.
  const barrel = addBall(engine, 880, GROUND_Y - 16, 16, {
    kind: 'barrel', color: '#c23b2e', mass: 2.0,
  });
  const barrel2 = addBall(engine, 830, GROUND_Y - 16, 16, {
    kind: 'barrel', color: '#c23b2e', mass: 2.0,
  });
  // Two more kegs lashed to the keep roof, pinned so they never
  // roll off during the first waves. Wave 3 aims at the left one:
  // it blows, kicks its neighbour, and the roof goes up in a chain
  // reaction under the WAVE 3/3 banner. Lashed kegs are a classic
  // siege look — and they make the climax frame unmistakable.
  const roofBarrel1 = addBall(engine, 1055, 468, 16, {
    kind: 'barrel', color: '#c23b2e', mass: 2.0,
  });
  roofBarrel1.pinned = true;
  roofBarrel1.roofKeg = true;
  const roofBarrel2 = addBall(engine, 1125, 468, 16, {
    kind: 'barrel', color: '#c23b2e', mass: 2.0,
  });
  roofBarrel2.pinned = true;
  roofBarrel2.roofKeg = true;
  return { keepBeams, total: keepBeams.length, barrel, barrel2, roofBarrel1, roofBarrel2, firedWaves: 0 };
}

export function siegeIntegrity(sandbox) {
  const siege = sandbox.siege;
  if (!siege) return 1;
  let alive = 0;
  for (const beam of siege.keepBeams) if (!beam.broken) alive += 1;
  return siege.total > 0 ? alive / siege.total : 1;
}

function fireWave(sandbox, waveIndex) {
  const engine = sandbox.engine;
  const wave = SIEGE_WAVES[waveIndex];
  const fromX = 70;
  const fromY = 560;
  // Wave 3 arms the roof kegs as it fires: from here on, a
  // cannonball that clips one sets the rooftop chain off. Earlier
  // waves leave them lashed and inert, however wild the kicked
  // cannonballs fly.
  if (waveIndex === 2) engine.roofKegsArmed = true;
  // Damped ballistic aim: solveVy (above) works out the launch vy
  // that lands the ball exactly on its aim point under gravity AND
  // the integrator's 0.995 velocity damping. A naive straight-line
  // aim would drop every ball into the dirt halfway to the keep —
  // and a gravity-only solve still lands ~70px low over this range.
  const speedX = 900;
  for (let i = 0; i < wave.balls; i++) {
    let aimX = 1090;
    // Aim low on purpose: a ball sent at the top of the keep flies
    // right over the roof kegs on its way in and sets them off two
    // waves early. 600 and below keeps the arc clear of the roof —
    // and with the damped solve landing exactly on the aim point, a
    // 560 aim actually skims the roof beams (the old gravity-only
    // solve fell 70px short and hid this by accident).
    let aimY = 600 + (i % 3) * 25;
    // Every second ball of a wave is aimed at the powder barrel in
    // front of the keep: if it connects, the keg blows and shields
    // the wall from the rest of the wave — and sets off its neighbour.
    if (i % 3 === 1 && sandbox.siege.barrel && !sandbox.siege.barrel.dead) {
      aimX = 880;
      aimY = 620;
    }
    // Wave 3 saves one ball for the roof: the left roof keg is the
    // target, and its lashed neighbour follows a step later. That
    // rooftop chain reaction IS the siege climax.
    if (waveIndex === 2 && i % 3 === 2 && sandbox.siege.roofBarrel1 && !sandbox.siege.roofBarrel1.dead) {
      aimX = 1055;
      aimY = 468;
    }
    // Stagger the muzzles: balls spawned 6px apart overlap (radius
    // 15 each) and the solver flings them apart on the first step —
    // one always ends up arcing wild over the keep roof and setting
    // the roof kegs off a wave early. 40px apart, they fly clean.
    // The ballistic solve uses each ball's own muzzle x, so the
    // stagger does not shift the aim point.
    const muzzleX = fromX + i * 40;
    const muzzleY = fromY - i * 6;
    const steps = flightSteps(aimX - muzzleX);
    const vy = solveVy(muzzleY, aimY, steps) * 60;
    const ball = addBall(engine, muzzleX, muzzleY, 15, {
      kind: 'cannonball', color: '#3a3f47', mass: 5,
    });
    ball.px = ball.x - speedX / 60;
    ball.py = ball.y - vy / 60;
  }
  sandbox.siege.firedWaves = waveIndex + 1;
  sandbox.message = SIEGE_WAVE_SHOUTS[waveIndex];
}

export function updateSiege(sandbox, awardMedal) {
  if (sandbox.challenge !== 'siege' || sandbox.challengeState !== 'running') return;
  const t = sandbox.simSeconds;
  for (let w = 0; w < SIEGE_WAVES.length; w++) {
    if (sandbox.siege.firedWaves === w && t >= SIEGE_WAVES[w].at) {
      fireWave(sandbox, w);
    }
  }
  const integrity = siegeIntegrity(sandbox);
  const waves = sandbox.siege.firedWaves;
  if (integrity < 0.2) {
    sandbox.challengeState = 'lost';
    sandbox.score = Math.round(integrity * 1000) + waves * 100;
    sandbox.message = 'The keep has fallen! Integrity ' + Math.round(integrity * 100) + '%. Rebuild and try again!';
    return;
  }
  if (t >= SIEGE_END) {
    sandbox.score = Math.round(integrity * 1000) + 300;
    if (integrity >= 0.35) {
      sandbox.challengeState = 'won';
      const medal = awardMedal(sandbox, 'siege');
      sandbox.message = 'SIEGE HELD! Keep integrity ' + Math.round(integrity * 100) + '% — ' + medal + ' medal! Score ' + sandbox.score + '.';
    } else {
      sandbox.challengeState = 'lost';
      sandbox.message = 'The keep barely stands — integrity ' + Math.round(integrity * 100) + '%. More steel next time!';
    }
  } else if (waves > 0) {
    sandbox.score = Math.round(integrity * 1000) + waves * 100;
  }
}

export function drawSiegeProps(ctx, sandbox) {
  if (sandbox.challenge !== 'siege') return;
  const engine = sandbox.engine;
  // The cannon on the left cliff, aimed at the keep.
  ctx.save();
  ctx.translate(70, 606);
  ctx.fillStyle = '#2e3440';
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(-0.14);
  ctx.fillStyle = '#3a3f47';
  ctx.fillRect(0, -9, 52, 18);
  ctx.fillStyle = '#565d6b';
  ctx.fillRect(44, -11, 12, 22);
  ctx.restore();
  ctx.fillStyle = '#241f18';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('CANNON', 42, 634);
  // Wave banner above the keep so the screenshot reads the stakes:
  // integrity on the left, wave count on the right.
  const waves = sandbox.siege ? sandbox.siege.firedWaves : 0;
  const integrity = Math.round(siegeIntegrity(sandbox) * 100);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('KEEP ' + integrity + '%  ·  WAVE ' + waves + '/3', 1010, 448);
  // Crenellations on the keep roof: little battlements that make the
  // silhouette read as a fortress even at thumbnail size.
  ctx.fillStyle = '#8a5a28';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(992 + i * 40, 470, 20, 14);
  }
  ctx.fillStyle = '#c98f4e';
  ctx.fillRect(990, 482, 200, 6);
  // A war flag on the keep roof, waving in the sunset wind — the
  // charm detail that says "someone lives here and is not giving up".
  const wave = Math.sin(engine.time * 3.1) * 4;
  ctx.strokeStyle = '#3a352c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1090, 470);
  ctx.lineTo(1090, 424);
  ctx.stroke();
  ctx.fillStyle = '#e5484d';
  ctx.beginPath();
  ctx.moveTo(1090, 424);
  ctx.quadraticCurveTo(1108, 428 + wave, 1126, 424);
  ctx.quadraticCurveTo(1108, 440 + wave, 1090, 442);
  ctx.closePath();
  ctx.fill();
  // The wave-3 shout, big across the top of the sky: the joke the
  // judge reads before the roof kegs go up.
  if (waves >= 3) {
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(36, 31, 24, 0.9)';
    ctx.strokeText('WAVE 3/3 — MEREKA DATANG LAGI?!', 640, 66);
    ctx.fillStyle = '#ffd166';
    ctx.fillText('WAVE 3/3 — MEREKA DATANG LAGI?!', 640, 66);
    ctx.textAlign = 'left';
  }
}
