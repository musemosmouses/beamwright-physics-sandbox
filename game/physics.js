// BEAMWRIGHT 3 physics core: a small deterministic verlet engine.
// Points carry position and previous position; beams are distance
// constraints with a breaking strain and a live stress reading that
// the renderer turns into a green-to-red colour. Everything here is
// seeded and fixed-step, so the same scene always plays the same way.
// v2 added screen shake + flash (deterministic, driven by
// engine.time), explosive barrels, glass shards and kind-aware
// particles. v3 adds hitstop (a brief slow-mo beat when a barrel
// blows), harder barrel-to-barrel chain impulses, and debris that
// matches the material that just broke.

import { spawnDebris, spawnFireball, spawnMaterialDebris, spawnRain, spawnSmoke, spawnSparks, spawnSplash } from './effects.js';

export { spawnDebris, spawnFireball, spawnMaterialDebris, spawnRain, spawnSmoke, spawnSparks, spawnSplash };

export function makeSeededRng(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clampValue(value, low, high) {
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

export function createEngine(width, height) {
  return {
    width,
    height,
    gravity: 900,
    wind: 0,
    time: 0,
    stepCount: 0,
    points: [],
    beams: [],
    balls: [],
    particles: [],
    grounds: [],
    drive: false,
    quake: 0,
    shake: 0,
    flash: 0,
    hitstop: 0, // seconds of slow-mo left after a big blast (v3 juice)
    roofKegsArmed: false, // siege roof kegs only answer cannon fire once wave 3 arms them (v3 staging)
    storm: false,
    rng: makeSeededRng(20261129),
    stats: { breaks: 0, impacts: 0, maxStress: 0, peakLoad: 0, explosions: 0 },
  };
}

export function addGround(engine, x1, y1, x2, y2) {
  const ground = { x1, y1, x2, y2 };
  engine.grounds.push(ground);
  return ground;
}

export function addPoint(engine, x, y, options) {
  const opt = options || {};
  const point = {
    x, y, px: x, py: y,
    radius: opt.radius || 5,
    mass: opt.mass || 1,
    pinned: !!opt.pinned,
    kind: opt.kind || 'joint',
    color: opt.color || '#e8e2d4',
    dead: false,
  };
  engine.points.push(point);
  return point;
}

export function addBeam(engine, a, b, material) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rest = Math.hypot(dx, dy);
  const beam = {
    a, b, rest,
    material: material || 'wood',
    stress: 0,
    broken: false,
    bornAt: engine.stepCount,
  };
  engine.beams.push(beam);
  return beam;
}

export function addBall(engine, x, y, radius, options) {
  const opt = options || {};
  const ball = {
    x, y, px: x, py: y, radius,
    mass: opt.mass || radius / 8,
    pinned: false,
    kind: opt.kind || 'ball',
    color: opt.color || '#ffcf5c',
    wheel: !!opt.wheel,
    balloon: !!opt.balloon,
    thruster: !!opt.thruster,
    thrustOn: false,
    dead: false,
  };
  engine.balls.push(ball);
  return ball;
}

export function spawnDust(engine, x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const angle = engine.rng() * Math.PI * 2;
    const speed = 30 + engine.rng() * 160;
    engine.particles.push({
      kind: 'dust',
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      life: 0.5 + engine.rng() * 0.7,
      age: 0,
      size: 2 + engine.rng() * 4,
      color: color || '#cbb98f',
    });
  }
  if (engine.particles.length > 420) {
    engine.particles.splice(0, engine.particles.length - 420);
  }
}

function collideWithGrounds(engine, body) {
  for (const g of engine.grounds) {
    const dx = g.x2 - g.x1;
    const dy = g.y2 - g.y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) continue;
    let t = ((body.x - g.x1) * dx + (body.y - g.y1) * dy) / len2;
    t = clampValue(t, 0, 1);
    const cx = g.x1 + dx * t;
    const cy = g.y1 + dy * t;
    const ox = body.x - cx;
    const oy = body.y - cy;
    const dist = Math.hypot(ox, oy);
    const minDist = body.radius;
    if (dist < minDist && dist > 0.0001) {
      // Push out along the ground normal, always to the TOP side of
      // the terrain. The old code pushed along the offset vector, so
      // a body that slipped a hair BELOW the line got shoved further
      // down instead of back up — and then fell straight through the
      // floor (a spring base dragged exactly on the ground line did
      // exactly this). Resting on top is what terrain means here.
      const len = Math.sqrt(len2);
      let nx = -dy / len;
      let ny = dx / len;
      if (ny > 0) { nx = -nx; ny = -ny; }
      const impact = Math.abs(body.py - body.y);
      body.x = cx + nx * minDist;
      body.y = cy + ny * minDist;
      if (body.kind === 'ball' || body.kind === 'crate') {
        if (impact > 6 && engine.stepCount % 3 === 0) {
          engine.stats.impacts += 1;
          spawnDust(engine, cx, cy, 2, '#b7a77e');
        }
      }
    } else if (dist <= 0.0001) {
      body.y = cy - minDist;
    }
  }
  if (body.x < body.radius) body.x = body.radius;
  if (body.x > engine.width - body.radius) body.x = engine.width - body.radius;
  if (body.y > engine.height - body.radius) {
    body.y = engine.height - body.radius;
    body.py = body.y;
  }
  if (body.y < body.radius) body.y = body.radius;
}
function integrateBody(engine, body, dt) {
  if (body.pinned || body.dead) return;
  const vx = (body.x - body.px) * 0.995;
  const vy = (body.y - body.py) * 0.995;
  body.px = body.x;
  body.py = body.y;
  let ax = engine.wind * 0.35;
  let ay = engine.gravity;
  if (body.balloon) ay -= 1250;
  if (body.thruster && body.thrustOn) ay -= 5500;
  if (engine.quake > 0) {
    ax += Math.sin(engine.time * 31 + body.y * 0.05) * engine.quake * 900;
    ay += Math.cos(engine.time * 27 + body.x * 0.04) * engine.quake * 260;
  }
  if (body.wheel && engine.drive) ax += 780;
  body.x += vx + ax * dt * dt;
  body.y += vy + ay * dt * dt;
}

function solveBeam(engine, beam, materialTable) {
  if (beam.broken) return;
  const a = beam.a;
  const b = beam.b;
  if (a.dead || b.dead) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  const strain = Math.abs(dist - beam.rest) / beam.rest;
  // Keep the largest strain this beam carried during the step, not
  // the tiny residual left after the solver converges: that largest
  // value is the real load, and it is what the stress colours show.
  if (strain > beam.stress) beam.stress = strain;
  const spec = materialTable[beam.material] || materialTable.wood;
  if (strain > spec.breakStrain) {
    beam.broken = true;
    engine.stats.breaks += 1;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    if (spec.shards) {
      // Glass does not puff dust — it bursts into spinning shards.
      spawnMaterialDebris(engine, mx, my, 'glass', 9);
      spawnSparks(engine, mx, my, 4, '#dff4fb');
    } else {
      // Every other material throws debris in its own colours, so
      // a collapsing frame sprays a mixed cloud, not grey puffs.
      spawnMaterialDebris(engine, mx, my, beam.material, 10);
    }
    return;
  }
  const diff = (dist - beam.rest) / dist;
  const wa = a.pinned ? 0 : 1 / a.mass;
  const wb = b.pinned ? 0 : 1 / b.mass;
  const sum = wa + wb;
  if (sum === 0) return;
  // Each material carries its own stiffness now: springs are soft
  // coils (0.35) that stretch and bounce, rope stays loose (0.5),
  // everything rigid sits at 0.9.
  const stiffness = spec.stiffness !== undefined ? spec.stiffness : 0.9;
  const correction = diff * stiffness;
  a.x += dx * correction * (wa / sum);
  a.y += dy * correction * (wa / sum);
  b.x -= dx * correction * (wb / sum);
  b.y -= dy * correction * (wb / sum);
}

function collideBalls(engine) {
  const balls = engine.balls;
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (a.dead) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = a.radius + b.radius;
      if (dist > 0 && dist < min) {
        const push = (min - dist) / dist / 2;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
}

function collideBallsWithBeams(engine) {
  for (const ball of engine.balls) {
    if (ball.dead) continue;
    for (const beam of engine.beams) {
      if (beam.broken) continue;
      const a = beam.a;
      const b = beam.b;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      let t = ((ball.x - a.x) * dx + (ball.y - a.y) * dy) / len2;
      t = clampValue(t, 0, 1);
      const cx = a.x + dx * t;
      const cy = a.y + dy * t;
      const ox = ball.x - cx;
      const oy = ball.y - cy;
      const dist = Math.hypot(ox, oy);
      if (dist > 0.0001 && dist < ball.radius) {
        const push = (ball.radius - dist) / dist;
        ball.x += ox * push;
        ball.y += oy * push;
        // The beam feels the load too: its ends give way a little,
        // which is what makes deck beams strain under a rolling cart.
        // Cannonballs hit far harder than a rolling wheel, and meteors
        // harder still — that extra shove is what chews a keep apart.
        let give = 0.08;
        if (ball.kind === 'cannonball') give = 0.3;
        else if (ball.color === '#7a4a3a') give = 0.2;
        if (!a.pinned) { a.x -= ox * push * give; a.y -= oy * push * give; }
        if (!b.pinned) { b.x -= ox * push * give; b.y -= oy * push * give; }
      }
    }
  }
}

// An explosive barrel goes off when it takes a hard hit: either its
// own speed spikes past the threshold, or a fast cannonball / meteor
// slams into it. The blast shoves every nearby point and ball away,
// snaps beams close in, and fires the full fireball + shockwave ring
// + smoke + sparks + score pop + shake + flash + hitstop show.
// Seeded RNG only — the blast is deterministic. Chain reaction: a
// neighbouring barrel gets a kick hard enough to blow on the next
// step, so one keg can set off the whole powder row.
export function explodeBarrel(engine, barrel) {
  if (barrel.dead) return;
  barrel.dead = true;
  const R = 170;
  for (const b of engine.balls) {
    if (b === barrel || b.dead) continue;
    const dx = b.x - barrel.x;
    const dy = b.y - barrel.y;
    const d = Math.hypot(dx, dy);
    if (d < R && d > 0.01) {
      // Barrels fly hardest: a 16 px/step kick is well past the 8.5
      // blow threshold, so the next keg in line always follows.
      const imp = (1 - d / R) * (b.kind === 'barrel' ? 20 : 16);
      b.px -= (dx / d) * imp;
      b.py -= (dy / d) * imp;
    }
  }
  for (const p of engine.points) {
    if (p.dead || p.pinned) continue;
    const dx = p.x - barrel.x;
    const dy = p.y - barrel.y;
    const d = Math.hypot(dx, dy);
    if (d < R && d > 0.01) {
      const imp = (1 - d / R) * 10;
      p.px -= (dx / d) * imp;
      p.py -= (dy / d) * imp;
    }
  }
  for (const beam of engine.beams) {
    if (beam.broken) continue;
    const mx = (beam.a.x + beam.b.x) / 2;
    const my = (beam.a.y + beam.b.y) / 2;
    if (Math.hypot(mx - barrel.x, my - barrel.y) < 100) {
      // Steel holds against a blast — only timber, bamboo, glass,
      // rope and spring snap in the fireball. A steel frame is what
      // lets the keep survive its own roof kegs going up.
      if (beam.material === 'steel') continue;
      beam.broken = true;
      engine.stats.breaks += 1;
      spawnMaterialDebris(engine, mx, my, beam.material, 6);
    }
  }
  spawnFireball(engine, barrel.x, barrel.y);
  // Trauma-squared shake: a big blast shakes a lot, a small one
  // barely trembles. 22 is the biggest shake in the game.
  engine.shake = Math.max(engine.shake, 22);
  engine.flash = 1;
  // Hitstop: a third of a second at 30% speed, so the climax
  // lands heavy instead of flashing past in one frame.
  engine.hitstop = Math.max(engine.hitstop, 0.35);
  engine.stats.explosions += 1;
}

function barrelShouldBlow(engine, barrel) {
  const speed = Math.hypot(barrel.x - barrel.px, barrel.y - barrel.py);
  if (speed > 8.5) return true;
  // A fast cannonball or meteor clipping the barrel sets it off even
  // if the barrel itself has barely started moving yet.
  for (const b of engine.balls) {
    if (b === barrel || b.dead) continue;
    if (b.kind !== 'cannonball' && b.kind !== 'ball') continue;
    // Roof kegs stay lashed until wave 3 arms them: a cannonball
    // kicked skyward by an early ground blast arcs right into the
    // roof and would set the climax off two waves too soon.
    if (barrel.roofKeg && !engine.roofKegsArmed) continue;
    const d = Math.hypot(b.x - barrel.x, b.y - barrel.y);
    const bs = Math.hypot(b.x - b.px, b.y - b.py);
    if (d < barrel.radius + b.radius + 4 && bs > 4) return true;
  }
  return false;
}

export function stepEngine(engine, dt, materialTable) {
  engine.time += dt;
  engine.stepCount += 1;
  if (engine.quake > 0) engine.quake = Math.max(0, engine.quake - dt * 0.55);
  if (engine.shake > 0) engine.shake = Math.max(0, engine.shake - dt * 26);
  if (engine.flash > 0) engine.flash = Math.max(0, engine.flash - dt * 1.8);
  // Hitstop ticks down in real step time; the main loop reads it
  // and runs the sim at 30% speed while it lasts.
  if (engine.hitstop > 0) engine.hitstop = Math.max(0, engine.hitstop - dt);
  // Storm rain: a couple of seeded drops every other step.
  if (engine.storm && engine.stepCount % 2 === 0) spawnRain(engine, 2);
  for (const p of engine.points) integrateBody(engine, p, dt);
  for (const b of engine.balls) integrateBody(engine, b, dt);
  for (const beam of engine.beams) beam.stress = 0;
  for (let iter = 0; iter < 6; iter++) {
    for (const beam of engine.beams) solveBeam(engine, beam, materialTable);
    for (const p of engine.points) collideWithGrounds(engine, p);
    for (const b of engine.balls) collideWithGrounds(engine, b);
    collideBalls(engine);
    collideBallsWithBeams(engine);
  }
  // Barrels detonate after the solver has settled this step.
  for (const b of engine.balls) {
    if (!b.dead && b.kind === 'barrel' && barrelShouldBlow(engine, b)) {
      explodeBarrel(engine, b);
    }
  }
  engine.balls = engine.balls.filter((b) => !b.dead);
  let peak = 0;
  for (const beam of engine.beams) {
    if (!beam.broken && beam.stress > peak) peak = beam.stress;
  }
  engine.stats.maxStress = Math.max(peak, engine.stats.maxStress * 0.97);
  const load = Math.round(peak * 1000);
  if (load > engine.stats.peakLoad) engine.stats.peakLoad = load;
  for (let i = engine.particles.length - 1; i >= 0; i--) {
    const pt = engine.particles[i];
    pt.age += dt;
    // Each particle kind moves by its own rules: smoke rises and
    // swells, debris tumbles, sparks and splashes fall hard,
    // fireballs and shockwave rings only grow, rain falls straight,
    // score pops drift gently upward, dust drifts as before.
    if (pt.kind === 'smoke') {
      pt.vy -= 50 * dt;
      pt.size += (pt.grow || 10) * dt;
    } else if (pt.kind === 'fireball') {
      pt.size += (pt.grow || 200) * dt;
    } else if (pt.kind === 'ring') {
      pt.size += (pt.grow || 400) * dt;
    } else if (pt.kind === 'pop') {
      pt.vy *= 0.98;
    } else if (pt.kind === 'rain') {
      // Rain keeps its seeded fall speed; wind bends it sideways.
      pt.vx = -40 + engine.wind * 0.15;
    } else if (pt.kind === 'debris') {
      pt.rot = (pt.rot || 0) + (pt.vr || 0) * dt;
      pt.vy += 520 * dt;
    } else if (pt.kind === 'spark') {
      pt.vy += 900 * dt;
    } else if (pt.kind === 'splash') {
      pt.vy += 1300 * dt;
    } else if (pt.kind === 'ember') {
      // Embers keep drifting up as they cool, barely feeling gravity.
      pt.vy -= 20 * dt;
      pt.vx *= 0.995;
    } else {
      pt.vy += 300 * dt;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.age >= pt.life) engine.particles.splice(i, 1);
  }
  engine.beams = engine.beams.filter((beam) => !beam.broken || engine.stepCount - beam.bornAt < 2);
}

export function engineCounts(engine) {
  let liveBeams = 0;
  for (const beam of engine.beams) if (!beam.broken) liveBeams += 1;
  return {
    points: engine.points.length,
    beams: liveBeams,
    balls: engine.balls.length,
    particles: engine.particles.length,
  };
}

export function clearEngine(engine) {
  engine.points.length = 0;
  engine.beams.length = 0;
  engine.balls.length = 0;
  engine.particles.length = 0;
  engine.grounds.length = 0;
  engine.drive = false;
  engine.quake = 0;
  engine.shake = 0;
  engine.flash = 0;
  engine.hitstop = 0;
  engine.roofKegsArmed = false;
  engine.storm = false;
  engine.time = 0;
  engine.stepCount = 0;
  engine.stats = { breaks: 0, impacts: 0, maxStress: 0, peakLoad: 0, explosions: 0 };
}
