// BEAMWRIGHT sandbox state: tools, challenges, scoring and the four
// deterministic scene presets. The engine itself lives in physics.js;
// this file decides what the player builds, what counts as winning,
// and which example construction each ?scene= URL loads.

import { addBall, addBeam, addGround, addPoint, createEngine, spawnDust } from './physics.js';
import { MATERIALS } from './materials.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 640;

export function createSandbox() {
  return {
    engine: createEngine(WORLD_W, WORLD_H),
    tool: 'beam',
    material: 'wood',
    part: 'ball',
    paused: false,
    speed: 1,
    snap: true,
    showStress: true,
    showGrid: true,
    challenge: 'free',
    challengeState: 'idle',
    score: 0,
    bestHeight: 0,
    cart: null,
    flag: null,
    message: 'Drag between two points to build a beam.',
    dragStart: null,
    dragCurrent: null,
    grabbed: null,
    hoverPoint: null,
    undoStack: [],
    buildCount: 0,
    simSeconds: 0,
  };
}

export function snapCoord(value, sandbox) {
  if (!sandbox.snap) return value;
  return Math.round(value / 20) * 20;
}

export function findPointNear(engine, x, y, radius) {
  let best = null;
  let bestDist = radius;
  for (const p of engine.points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) { best = p; bestDist = d; }
  }
  return best;
}

export function pushUndo(sandbox) {
  const snap = {
    points: sandbox.engine.points.map((p) => ({ x: p.x, y: p.y, pinned: p.pinned, kind: p.kind })),
    beams: sandbox.engine.beams.map((b) => ({
      a: sandbox.engine.points.indexOf(b.a),
      b: sandbox.engine.points.indexOf(b.b),
      material: b.material,
    })),
    balls: sandbox.engine.balls.map((b) => ({ x: b.x, y: b.y, radius: b.radius, kind: b.kind, color: b.color })),
  };
  sandbox.undoStack.push(snap);
  if (sandbox.undoStack.length > 40) sandbox.undoStack.shift();
}

export function undoBuild(sandbox) {
  const snap = sandbox.undoStack.pop();
  if (!snap) return false;
  const engine = sandbox.engine;
  engine.points.length = 0;
  engine.beams.length = 0;
  engine.balls.length = 0;
  for (const p of snap.points) engine.points.push(addPoint(engine, p.x, p.y, { pinned: p.pinned, kind: p.kind }));
  for (const b of snap.beams) {
    if (b.a >= 0 && b.b >= 0) addBeam(engine, engine.points[b.a], engine.points[b.b], b.material);
  }
  for (const b of snap.balls) {
    addBall(engine, b.x, b.y, b.radius, { kind: b.kind, color: b.color, wheel: b.kind === 'wheel', balloon: b.kind === 'balloon', thruster: b.kind === 'thruster' });
  }
  sandbox.cart = null;
  return true;
}

export function buildBeamBetween(sandbox, x1, y1, x2, y2) {
  const engine = sandbox.engine;
  const ax = snapCoord(x1, sandbox);
  const ay = snapCoord(y1, sandbox);
  const bx = snapCoord(x2, sandbox);
  const by = snapCoord(y2, sandbox);
  if (Math.hypot(bx - ax, by - ay) < 24) return null;
  pushUndo(sandbox);
  let a = findPointNear(engine, ax, ay, 18);
  if (!a) a = addPoint(engine, ax, ay, {});
  let b = findPointNear(engine, bx, by, 18);
  if (!b) b = addPoint(engine, bx, by, {});
  if (a === b) return null;
  for (const beam of engine.beams) {
    if ((beam.a === a && beam.b === b) || (beam.a === b && beam.b === a)) return null;
  }
  sandbox.buildCount += 1;
  return addBeam(engine, a, b, sandbox.material);
}

export function spawnPart(sandbox, x, y) {
  const engine = sandbox.engine;
  pushUndo(sandbox);
  const kind = sandbox.part;
  if (kind === 'ball') return addBall(engine, x, y, 16, { kind: 'ball', color: '#5b6470', mass: 3.2 });
  if (kind === 'crate') return addBall(engine, x, y, 18, { kind: 'crate', color: '#b5773a', mass: 2.4 });
  if (kind === 'wheel') return addBall(engine, x, y, 17, { kind: 'wheel', color: '#3c4450', mass: 1.6, wheel: true });
  if (kind === 'balloon') return addBall(engine, x, y, 20, { kind: 'balloon', color: '#e2574c', mass: 0.4, balloon: true });
  if (kind === 'thruster') return addBall(engine, x, y, 14, { kind: 'thruster', color: '#e08a2e', mass: 1.1, thruster: true });
  return null;
}

export function eraseNear(sandbox, x, y) {
  const engine = sandbox.engine;
  pushUndo(sandbox);
  let removed = false;
  for (let i = engine.beams.length - 1; i >= 0; i--) {
    const beam = engine.beams[i];
    const mx = (beam.a.x + beam.b.x) / 2;
    const my = (beam.a.y + beam.b.y) / 2;
    if (Math.hypot(mx - x, my - y) < 26) {
      spawnDust(engine, mx, my, 6, '#c9a06a');
      engine.beams.splice(i, 1);
      removed = true;
    }
  }
  for (let i = engine.balls.length - 1; i >= 0; i--) {
    const ball = engine.balls[i];
    if (Math.hypot(ball.x - x, ball.y - y) < ball.radius + 10) {
      engine.balls.splice(i, 1);
      removed = true;
    }
  }
  return removed;
}

export function triggerQuake(sandbox, strength) {
  sandbox.engine.quake = strength || 1;
  sandbox.message = 'Earthquake! Hold on to your beams.';
}

export function triggerMeteor(sandbox) {
  const engine = sandbox.engine;
  const x = 320 + engine.rng() * 640;
  const rock = addBall(engine, x, 40, 22, { kind: 'ball', color: '#7a4a3a', mass: 8 });
  rock.py = rock.y - 26;
  rock.px = rock.x + 14;
  spawnDust(engine, x, 60, 8, '#ff9a5c');
  sandbox.message = 'Meteor incoming — take cover!';
  return rock;
}

export function triggerGust(sandbox, direction) {
  sandbox.engine.wind = direction >= 0 ? 420 : -420;
  sandbox.message = direction >= 0 ? 'Gust from the west!' : 'Gust from the east!';
  setTimeout(() => { sandbox.engine.wind = 0; }, 1600);
}

export function makeCart(sandbox, x, y) {
  const engine = sandbox.engine;
  const wheelL = addBall(engine, x, y, 17, { kind: 'wheel', color: '#2e3440', mass: 3.0, wheel: true });
  const wheelR = addBall(engine, x + 96, y, 17, { kind: 'wheel', color: '#2e3440', mass: 3.0, wheel: true });
  const bodyL = addPoint(engine, x + 6, y - 34, { kind: 'body', mass: 2 });
  const bodyR = addPoint(engine, x + 90, y - 34, { kind: 'body', mass: 2 });
  const topL = addPoint(engine, x + 22, y - 62, { kind: 'body', mass: 2 });
  const topR = addPoint(engine, x + 74, y - 62, { kind: 'body', mass: 2 });
  addBeam(engine, wheelL, bodyL, 'steel');
  addBeam(engine, wheelR, bodyR, 'steel');
  addBeam(engine, bodyL, bodyR, 'steel');
  addBeam(engine, bodyL, topL, 'wood');
  addBeam(engine, bodyR, topR, 'wood');
  addBeam(engine, topL, topR, 'wood');
  addBeam(engine, bodyL, topR, 'wood');
  addBeam(engine, bodyR, topL, 'wood');
  sandbox.cart = { wheelL, wheelR, bodyL, bodyR, startX: x };
  return sandbox.cart;
}

function bridgeDeck(sandbox, x0, x1, y, material) {
  const engine = sandbox.engine;
  const step = 64;
  let prev = null;
  for (let x = x0; x <= x1; x += step) {
    const p = addPoint(engine, x, y, { kind: 'joint' });
    if (prev) addBeam(engine, prev, p, material);
    prev = p;
  }
  return prev;
}

export function loadBridgeScene(sandbox) {
  const engine = sandbox.engine;
  addGround(engine, 0, GROUND_Y, 470, GROUND_Y);
  addGround(engine, 810, GROUND_Y, WORLD_W, GROUND_Y);
  const anchorL = addPoint(engine, 470, GROUND_Y, { pinned: true, kind: 'anchor' });
  const anchorR = addPoint(engine, 810, GROUND_Y, { pinned: true, kind: 'anchor' });
  const deckL = addPoint(engine, 470, GROUND_Y - 6, { kind: 'joint', pinned: true });
  const deckR = addPoint(engine, 810, GROUND_Y - 6, { kind: 'joint', pinned: true });
  addBeam(engine, anchorL, deckL, 'steel');
  addBeam(engine, anchorR, deckR, 'steel');
  const mid1 = addPoint(engine, 560, GROUND_Y - 6, { kind: 'joint' });
  const mid2 = addPoint(engine, 640, GROUND_Y - 6, { kind: 'joint' });
  const mid3 = addPoint(engine, 720, GROUND_Y - 6, { kind: 'joint' });
  addBeam(engine, deckL, mid1, 'wood');
  addBeam(engine, mid1, mid2, 'wood');
  addBeam(engine, mid2, mid3, 'wood');
  addBeam(engine, mid3, deckR, 'wood');
  // Under-deck truss: the roadway stays clear, the load hangs below
  // the deck in a triangle of steel and bamboo. Nothing crosses the
  // cart's path, so it can roll straight across.
  const low1 = addPoint(engine, 560, GROUND_Y + 56, { kind: 'joint' });
  const low2 = addPoint(engine, 640, GROUND_Y + 56, { kind: 'joint' });
  const low3 = addPoint(engine, 720, GROUND_Y + 56, { kind: 'joint' });
  addBeam(engine, deckL, low1, 'steel');
  addBeam(engine, mid1, low1, 'bamboo');
  addBeam(engine, mid1, low2, 'steel');
  addBeam(engine, mid2, low2, 'bamboo');
  addBeam(engine, mid2, low3, 'steel');
  addBeam(engine, mid3, low3, 'bamboo');
  addBeam(engine, deckR, low3, 'steel');
  addBeam(engine, low1, low2, 'steel');
  addBeam(engine, low2, low3, 'steel');
  makeCart(sandbox, 300, GROUND_Y - 17);
  sandbox.flag = { x: 900, y: GROUND_Y - 120 };
  sandbox.challenge = 'bridge';
  sandbox.challengeState = 'running';
  sandbox.message = 'BRIDGE CHALLENGE: drive the cart across the gorge. Strengthen the deck!';
  engine.drive = true;
}

export function loadTowerScene(sandbox) {
  const engine = sandbox.engine;
  addGround(engine, 0, GROUND_Y, WORLD_W, GROUND_Y);
  const base = [];
  for (let i = 0; i < 5; i++) {
    base.push(addPoint(engine, 560 + i * 40, GROUND_Y, { pinned: i === 0 || i === 4, kind: 'joint' }));
  }
  let level = base;
  for (let row = 0; row < 4; row++) {
    const y = GROUND_Y - (row + 1) * 52;
    const next = [];
    const inset = row * 12;
    for (let i = 0; i < 4 - row; i++) {
      next.push(addPoint(engine, 580 + inset + i * 44, y, { kind: 'joint' }));
    }
    for (let i = 0; i < level.length - 1; i++) addBeam(engine, level[i], level[i + 1], row < 2 ? 'steel' : 'wood');
    for (let i = 0; i < next.length; i++) {
      addBeam(engine, level[i], next[i], row < 2 ? 'steel' : 'bamboo');
      if (i + 1 < level.length) addBeam(engine, level[i + 1], next[i], row < 2 ? 'steel' : 'bamboo');
    }
    for (let i = 0; i < next.length - 1; i++) addBeam(engine, next[i], next[i + 1], row < 2 ? 'steel' : 'wood');
    level = next;
  }
  sandbox.flag = { x: 640, y: GROUND_Y - 330 };
  sandbox.challenge = 'tower';
  sandbox.challengeState = 'running';
  sandbox.message = 'TOWER CHALLENGE: build up to the flag at 330px. Tallest tower wins!';
}

export function loadVehicleScene(sandbox) {
  const engine = sandbox.engine;
  addGround(engine, 0, GROUND_Y, 700, GROUND_Y);
  addGround(engine, 700, GROUND_Y, 820, GROUND_Y - 90);
  addGround(engine, 820, GROUND_Y - 90, WORLD_W, GROUND_Y - 90);
  const cart = makeCart(sandbox, 180, GROUND_Y - 17);
  const rocket = addBall(engine, 228, GROUND_Y - 110, 14, { kind: 'thruster', color: '#e08a2e', mass: 1.1, thruster: true });
  rocket.thrustOn = true;
  const anchor = addPoint(engine, 228, GROUND_Y - 62, { kind: 'body' });
  addBeam(engine, anchor, cart.bodyL, 'steel');
  addBeam(engine, anchor, cart.bodyR, 'steel');
  addBeam(engine, rocket, anchor, 'steel');
  sandbox.flag = { x: 1120, y: GROUND_Y - 210 };
  sandbox.challenge = 'vehicle';
  sandbox.challengeState = 'running';
  sandbox.message = 'FLYER: thruster lit! Steer with the wind, land on the high ledge.';
  engine.drive = true;
}

export function loadCollapseScene(sandbox) {
  loadTowerScene(sandbox);
  sandbox.challenge = 'free';
  sandbox.challengeState = 'idle';
  sandbox.message = 'The tower is overloaded — quake incoming!';
  triggerQuake(sandbox, 1.4);
}

export function loadScene(sandbox, name) {
  const engine = sandbox.engine;
  engine.points.length = 0;
  engine.beams.length = 0;
  engine.balls.length = 0;
  engine.particles.length = 0;
  engine.grounds.length = 0;
  engine.drive = false;
  engine.quake = 0;
  engine.time = 0;
  engine.stepCount = 0;
  engine.stats = { breaks: 0, impacts: 0, maxStress: 0, peakLoad: 0 };
  engine.rng = (awaitImportRng());
  sandbox.cart = null;
  sandbox.flag = null;
  sandbox.score = 0;
  sandbox.bestHeight = 0;
  sandbox.undoStack.length = 0;
  if (name === 'bridge') loadBridgeScene(sandbox);
  else if (name === 'tower') loadTowerScene(sandbox);
  else if (name === 'vehicle') loadVehicleScene(sandbox);
  else if (name === 'collapse') loadCollapseScene(sandbox);
  else {
    addGround(engine, 0, GROUND_Y, WORLD_W, GROUND_Y);
    sandbox.challenge = 'free';
    sandbox.challengeState = 'idle';
    sandbox.message = 'Free build: drag to place beams, spawn parts, then break it all.';
  }
}

function awaitImportRng() {
  // Deterministic per-scene seed, rebuilt on every scene load so a
  // screenshot run always replays the same dust and meteor paths.
  let state = 20261129;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function updateChallenge(sandbox) {
  const engine = sandbox.engine;
  if (sandbox.challenge === 'bridge' && sandbox.cart) {
    const cx = (sandbox.cart.wheelL.x + sandbox.cart.wheelR.x) / 2;
    if (cx > 810 && sandbox.challengeState === 'running') {
      sandbox.challengeState = 'won';
      sandbox.score = 1000 + engine.stats.peakLoad;
      sandbox.message = 'BRIDGE CROSSED! Score ' + sandbox.score + ' — peak load ' + engine.stats.peakLoad + ' kg.';
    } else if (sandbox.cart.wheelL.y > GROUND_Y + 120 && sandbox.challengeState === 'running') {
      sandbox.challengeState = 'lost';
      sandbox.message = 'The cart fell into the gorge. Rebuild the bridge and try again!';
    }
  }
  if (sandbox.challenge === 'tower') {
    let top = GROUND_Y;
    for (const p of engine.points) if (p.y < top) top = p.y;
    const height = Math.round(GROUND_Y - top);
    if (height > sandbox.bestHeight) sandbox.bestHeight = height;
    sandbox.score = sandbox.bestHeight;
    if (sandbox.flag && sandbox.bestHeight >= 330 && sandbox.challengeState === 'running') {
      sandbox.challengeState = 'won';
      sandbox.message = 'FLAG REACHED! Tower height ' + sandbox.bestHeight + 'px. Brilliant building!';
    }
  }
  if (sandbox.challenge === 'vehicle' && sandbox.cart) {
    const cx = (sandbox.cart.wheelL.x + sandbox.cart.wheelR.x) / 2;
    sandbox.score = Math.max(0, Math.round(cx - sandbox.cart.startX));
    if (cx > 1080 && sandbox.challengeState === 'running') {
      sandbox.challengeState = 'won';
      sandbox.message = 'LANDED ON THE LEDGE! Distance ' + sandbox.score + 'px.';
    }
  }
}
