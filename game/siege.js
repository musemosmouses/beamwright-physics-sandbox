// BEAMWRIGHT 2 — siege: defend the keep from three waves of cannon
// balls fired on a fixed simSeconds schedule. Wave times, aim points
// and ball speeds are constants, so the same run always plays the
// same siege: nothing here reads a clock or an unseeded random.

import { addBall, addBeam, addGround, addPoint } from './physics.js';

export const SIEGE_WAVES = [
  { at: 3, balls: 2 },
  { at: 9, balls: 3 },
  { at: 15, balls: 4 },
];
export const SIEGE_END = 26;
export const SIEGE_KEEP_X0 = 990;
export const SIEGE_KEEP_X1 = 1190;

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
      // Lower storeys: steel uprights and braces. Top storey: bamboo
      // uprights and wooden braces — the part cannonballs can chew.
      const upright = level < 2 ? 'steel' : 'bamboo';
      const brace = level < 1 ? 'steel' : 'wood';
      keepBeam(lower[li], upper[i], upright);
      if (li + 1 < lower.length) keepBeam(lower[li + 1], upper[i], brace);
    }
  }
  for (let i = 0; i < rows[3].length - 1; i++) {
    keepBeam(rows[3][i], rows[3][i + 1], 'wood');
  }
  // A defensive explosive barrel in front of the keep: a cannonball
  // that clips it blows up mid-flight and shields the wall.
  const barrel = addBall(engine, 880, GROUND_Y - 16, 16, {
    kind: 'barrel', color: '#c23b2e', mass: 2.0,
  });
  return { keepBeams, total: keepBeams.length, barrel, firedWaves: 0 };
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
  // Ballistic aim: pick a flat-ish muzzle speed, then solve the
  // launch vy so the ball arrives exactly at its aim point under
  // gravity (900 px/s^2). A naive straight-line aim would drop every
  // ball into the dirt halfway to the keep.
  const speedX = 900;
  for (let i = 0; i < wave.balls; i++) {
    let aimX = 1090;
    let aimY = 500 + (i % 3) * 55;
    // Every second ball of a wave is aimed at the powder barrel in
    // front of the keep: if it connects, the keg blows and shields
    // the wall from the rest of the wave.
    if (i % 3 === 1 && sandbox.siege.barrel && !sandbox.siege.barrel.dead) {
      aimX = 880;
      aimY = 620;
    }
    const dx = aimX - fromX;
    const flight = dx / speedX;
    const vy = (aimY - fromY - 0.5 * engine.gravity * flight * flight) / flight;
    const ball = addBall(engine, fromX, fromY - i * 6, 15, {
      kind: 'cannonball', color: '#3a3f47', mass: 5,
    });
    ball.px = ball.x - speedX / 60;
    ball.py = ball.y - vy / 60;
  }
  sandbox.siege.firedWaves = waveIndex + 1;
  sandbox.message = 'SIEGE — wave ' + (waveIndex + 1) + ' of 3 incoming! Defend the keep!';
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
  // Wave banner above the keep so the screenshot reads the stakes.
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
}
