// BEAMWRIGHT entry point: fixed-step loop, canvas renderer, mouse
// and keyboard input, HUD updates and the ?scene= preset loader.
// The sim itself lives in physics.js; tools and challenges live in
// sandbox.js; every sound is synthesised in audio.js.

import { engineCounts, stepEngine } from './physics.js';
import { MATERIALS, loadPercent, stressColor, stressLabel, isCritical } from './materials.js';
import { createSandbox, loadScene, buildBeamBetween, spawnPart, eraseNear, triggerQuake, triggerMeteor, triggerGust, undoBuild, updateChallenge, releaseHeroIfDue, findPointNear, snapCoord, medalsCount, medalsSummary, costLine, WORLD_W, WORLD_H, GROUND_Y } from './sandbox.js';
import { playThud, playSnap, playClick, playWhoosh, playChime, playBoom, playCreak, playThunder, startThrusterHum, stopThrusterHum, unlockAudio, setMuted, isMuted } from './audio.js';
import { drawScenery } from './scenery.js';
import { drawParticles as drawParticlesEffect } from './effects.js';
import { drawSiegeProps, siegeIntegrity } from './siege.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const sandbox = createSandbox();
const engine = sandbox.engine;

const hudStats = document.getElementById('hud-stats');
const hudLoad = document.getElementById('hud-load');
const hudScore = document.getElementById('hud-score');
const hudMedals = document.getElementById('hud-medals');
const hudCost = document.getElementById('hud-cost');
const messageBar = document.getElementById('message-bar');
const challengeName = document.getElementById('challenge-name');
const challengeStatus = document.getElementById('challenge-status');
const challengeGoal = document.getElementById('challenge-goal');

const params = new URLSearchParams(window.location.search);
const sceneParam = params.get('scene') || 'bridge';
const autostart = params.get('autostart') !== '0';

let fps = 0;
let frames = 0;
let fpsTimer = 0;
let lastTime = 0;
let accumulator = 0;
let lastBreaks = 0;
let lastImpacts = 0;
let lastExplosions = 0;
let lastCreakStep = 0;
let mouse = { x: 0, y: 0, down: false };
let dragBeamFrom = null;
let dragBeamTo = null;
let demoDrag = null;

function sceneTitle(name) {
  if (name === 'bridge') return '🌉 BRIDGE CHALLENGE';
  if (name === 'tower') return '🗼 TOWER CHALLENGE';
  if (name === 'vehicle') return '🚀 FLYER';
  if (name === 'collapse') return '💥 COLLAPSE DEMO';
  if (name === 'siege') return '🏰 SIEGE — DEFEND THE KEEP';
  if (name === 'storm') return '⛈ STORM — SURVIVE 30s';
  if (name === 'hero') return '🏗️ SKY CRANE — CHAIN REACTION';
  return 'FREE BUILD';
}

function sceneGoal(name) {
  if (name === 'bridge') return 'Goal: get the cart across the gorge. Add beams, then press Drive.';
  if (name === 'tower') return 'Goal: build a tower up to the flag (330px). Watch the red beams!';
  if (name === 'vehicle') return 'Goal: fly the cart to the high ledge. Thruster is already lit.';
  if (name === 'collapse') return 'Watch the tower fall — then rebuild it stronger.';
  if (name === 'siege') return 'Goal: keep the walls standing through 3 cannon waves. Barrels help — or hurt.';
  if (name === 'storm') return 'Goal: survive 30 seconds of rain, lightning and gusts. Reinforce the tower!';
  if (name === 'hero') return 'Watch the sky crane: the keg swings, the sling is cut at 4.5s, the powder row goes up!';
  return 'Drag to place beams. Press Quake to test it.';
}

function applyScene(name) {
  loadScene(sandbox, name);
  lastBreaks = 0;
  lastImpacts = 0;
  lastExplosions = 0;
  lastCreakStep = 0;
  document.getElementById('scene-select').value = name;
  challengeName.textContent = sceneTitle(name);
  challengeGoal.textContent = sceneGoal(name);
  updateToolButtons();
}

function updateToolButtons() {
  const tools = ['beam', 'part', 'grab', 'erase', 'anchor'];
  for (const t of tools) {
    const btn = document.getElementById('tool-' + t);
    if (btn) btn.classList.toggle('active', sandbox.tool === t);
  }
  document.getElementById('btn-pause').textContent = sandbox.paused ? '▶ Resume' : '⏸ Pause';
  document.getElementById('btn-drive').textContent = engine.drive ? '⏹ Stop cart' : '▶ Drive cart';
  document.getElementById('btn-sound').textContent = isMuted() ? '🔇 Muted' : '🔊 Sound';
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (WORLD_W / rect.width),
    y: (event.clientY - rect.top) * (WORLD_H / rect.height),
  };
}

function setTool(tool) {
  sandbox.tool = tool;
  dragBeamFrom = null;
  dragBeamTo = null;
  updateToolButtons();
  playClick();
}

function bindToolbar() {
  document.getElementById('tool-beam').addEventListener('click', () => setTool('beam'));
  document.getElementById('tool-part').addEventListener('click', () => setTool('part'));
  document.getElementById('tool-grab').addEventListener('click', () => setTool('grab'));
  document.getElementById('tool-erase').addEventListener('click', () => setTool('erase'));
  document.getElementById('tool-anchor').addEventListener('click', () => setTool('anchor'));
  document.getElementById('material-select').addEventListener('change', (e) => {
    sandbox.material = e.target.value;
    sandbox.message = MATERIALS[sandbox.material].label + ' selected — ' + MATERIALS[sandbox.material].blurb;
    playClick();
  });
  document.getElementById('part-select').addEventListener('change', (e) => {
    sandbox.part = e.target.value;
    playClick();
  });
  document.getElementById('btn-quake').addEventListener('click', () => {
    unlockAudio();
    triggerQuake(sandbox, 1);
    playWhoosh();
  });
  document.getElementById('btn-meteor').addEventListener('click', () => {
    unlockAudio();
    triggerMeteor(sandbox);
    playWhoosh();
  });
  document.getElementById('btn-gust').addEventListener('click', () => {
    unlockAudio();
    triggerGust(sandbox, 1);
    playWhoosh();
  });
  document.getElementById('btn-storm').addEventListener('click', () => {
    unlockAudio();
    applyScene('storm');
    playThunder();
  });
  document.getElementById('btn-drive').addEventListener('click', () => {
    engine.drive = !engine.drive;
    sandbox.message = engine.drive ? 'Cart driving! Watch the bridge beams turn red.' : 'Cart stopped.';
    updateToolButtons();
    playClick();
  });
  document.getElementById('btn-pause').addEventListener('click', () => {
    sandbox.paused = !sandbox.paused;
    updateToolButtons();
    playClick();
  });
  document.getElementById('btn-speed').addEventListener('click', () => {
    sandbox.speed = sandbox.speed >= 3 ? 0.5 : sandbox.speed + 0.5;
    document.getElementById('btn-speed').textContent = 'Speed ' + sandbox.speed + '×';
    playClick();
  });
  document.getElementById('btn-undo').addEventListener('click', () => {
    if (undoBuild(sandbox)) { sandbox.message = 'Undone.'; playClick(); }
  });
  document.getElementById('btn-reset').addEventListener('click', () => {
    applyScene(document.getElementById('scene-select').value);
    playClick();
  });
  document.getElementById('btn-sound').addEventListener('click', () => {
    setMuted(!isMuted());
    updateToolButtons();
  });
  document.getElementById('gravity-slider').addEventListener('input', (e) => {
    engine.gravity = Number(e.target.value);
    document.getElementById('gravity-label').textContent = String(engine.gravity);
  });
  document.getElementById('scene-select').addEventListener('change', (e) => applyScene(e.target.value));
}

function bindPointer() {
  canvas.addEventListener('pointerdown', (event) => {
    unlockAudio();
    const pos = canvasPos(event);
    mouse.x = pos.x; mouse.y = pos.y; mouse.down = true;
    canvas.setPointerCapture(event.pointerId);
    if (sandbox.tool === 'beam') {
      dragBeamFrom = { x: snapCoord(pos.x, sandbox), y: snapCoord(pos.y, sandbox) };
      dragBeamTo = dragBeamFrom;
    } else if (sandbox.tool === 'part') {
      spawnPart(sandbox, pos.x, pos.y);
      playThud(0.3);
    } else if (sandbox.tool === 'erase') {
      if (eraseNear(sandbox, pos.x, pos.y)) playSnap();
    } else if (sandbox.tool === 'grab') {
      const p = findPointNear(engine, pos.x, pos.y, 26);
      if (p) { sandbox.grabbed = p; }
      else {
        for (const b of engine.balls) {
          if (Math.hypot(b.x - pos.x, b.y - pos.y) < b.radius + 8) { sandbox.grabbed = b; break; }
        }
      }
    } else if (sandbox.tool === 'anchor') {
      const p = findPointNear(engine, pos.x, pos.y, 26);
      if (p) {
        p.pinned = !p.pinned;
        sandbox.message = p.pinned ? 'Point pinned to the sky.' : 'Point unpinned.';
        playClick();
      }
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    const pos = canvasPos(event);
    mouse.x = pos.x; mouse.y = pos.y;
    sandbox.hoverPoint = findPointNear(engine, pos.x, pos.y, 18);
    if (mouse.down && sandbox.tool === 'beam' && dragBeamFrom) {
      dragBeamTo = { x: snapCoord(pos.x, sandbox), y: snapCoord(pos.y, sandbox) };
    }
    if (mouse.down && sandbox.tool === 'grab' && sandbox.grabbed) {
      const g = sandbox.grabbed;
      g.px = g.x; g.py = g.y;
      g.x = pos.x; g.y = pos.y;
    }
  });
  canvas.addEventListener('pointerup', (event) => {
    const pos = canvasPos(event);
    mouse.down = false;
    if (sandbox.tool === 'beam' && dragBeamFrom) {
      const beam = buildBeamBetween(sandbox, dragBeamFrom.x, dragBeamFrom.y, pos.x, pos.y);
      if (beam) { playClick(); sandbox.message = MATERIALS[sandbox.material].label + ' placed — watch its stress colour.'; }
    }
    dragBeamFrom = null;
    dragBeamTo = null;
    sandbox.grabbed = null;
  });
}

function bindKeys() {
  window.addEventListener('keydown', (event) => {
    if (event.target && (event.target.tagName === 'SELECT' || event.target.tagName === 'INPUT')) return;
    const key = event.key.toLowerCase();
    if (key === '1') setTool('beam');
    else if (key === '2') setTool('part');
    else if (key === '3') setTool('grab');
    else if (key === '4') setTool('erase');
    else if (key === ' ') { event.preventDefault(); sandbox.paused = !sandbox.paused; updateToolButtons(); }
    else if (key === 'u') { undoBuild(sandbox); }
    else if (key === 'q') { triggerQuake(sandbox, 1); playWhoosh(); }
    else if (key === 'm') { triggerMeteor(sandbox); playWhoosh(); }
    else if (key === 'g') { triggerGust(sandbox, 1); playWhoosh(); }
    else if (key === 's') { applyScene('storm'); playThunder(); }
    else if (key === 'r') { applyScene(document.getElementById('scene-select').value); }
  });
}

function drawGrid() {
  if (!sandbox.showGrid) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= WORLD_W; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_H); ctx.stroke();
  }
  for (let y = 0; y <= WORLD_H; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); ctx.stroke();
  }
}

function drawBeams() {
  // Critical beams — one bad bounce from snapping — blink between
  // hot red and white-hot and tremble a pixel or two, so the eye
  // finds the failure point before the beam finds it. The blink is
  // driven by engine.time, so it replays identically every run.
  for (const beam of engine.beams) {
    if (beam.broken) continue;
    const spec = MATERIALS[beam.material] || MATERIALS.wood;
    let color = sandbox.showStress
      ? stressColor(beam.stress, spec.breakStrain)
      : spec.color;
    const critical = sandbox.showStress && isCritical(beam.stress, spec.breakStrain);
    if (critical && Math.sin(engine.time * 14 + beam.rest) > 0) {
      color = '#fff3b0';
    }
    const tremble = critical ? Math.sin(engine.time * 31 + beam.rest) * 1.6 : 0;
    // A critical beam draws thicker than its material's normal
    // width, so the blink reads at screenshot scale instead of
    // vanishing into a 7px line among dozens of calm green ones.
    const width = critical ? spec.width + 4 : spec.width;
    const ax = beam.a.x + tremble;
    const ay = beam.a.y + tremble;
    const bx = beam.b.x - tremble;
    const by = beam.b.y - tremble;
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const ux = (bx - ax) / len;
    const uy = (by - ay) / len;
    const px = -uy;
    const py = ux;
    if (beam.material === 'spring') {
      // A coil: a zigzag polyline that reads as a spring at a glance.
      const coils = Math.max(3, Math.round(len / 16));
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      for (let i = 1; i < coils; i++) {
        const t = i / coils;
        const off = (i % 2 === 0 ? 1 : -1) * 7;
        ctx.lineTo(ax + ux * len * t + px * off, ay + uy * len * t + py * off);
      }
      ctx.lineTo(bx, by);
      ctx.stroke();
      continue;
    }
    if (beam.material === 'rope') {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);
      continue;
    }
    // Solid beams: stress-coloured body, then a material texture pass.
    // A critical beam gets a hot halo underneath first, so it glows
    // against the deck instead of blending into it.
    if (critical) {
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = '#ff2e2e';
      ctx.lineWidth = width + 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    if (beam.material === 'glass') {
      // Translucent pane: pale edges over the stress tint.
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#eaf7fc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ax + px * 2, ay + py * 2);
      ctx.lineTo(bx + px * 2, by + py * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (beam.material === 'wood') {
      // Wood grain: a dark centre line plus short grain ticks.
      ctx.strokeStyle = 'rgba(90, 52, 18, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(90, 52, 18, 0.35)';
      ctx.lineWidth = 1;
      const ticks = Math.floor(len / 26);
      for (let i = 1; i <= ticks; i++) {
        const t = i / (ticks + 1);
        const cx = ax + ux * len * t;
        const cy = ay + uy * len * t;
        ctx.beginPath();
        ctx.moveTo(cx - ux * 5, cy - uy * 5);
        ctx.lineTo(cx + ux * 5, cy + uy * 5);
        ctx.stroke();
      }
    } else if (beam.material === 'steel') {
      // Steel: a bright highlight and rivets at both ends.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ax + px * 1.5, ay + py * 1.5);
      ctx.lineTo(bx + px * 1.5, by + py * 1.5);
      ctx.stroke();
      ctx.fillStyle = '#3a4450';
      ctx.beginPath();
      ctx.arc(ax, ay, 2.4, 0, Math.PI * 2);
      ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (beam.material === 'bamboo') {
      // Bamboo: segment joints drawn as bands across the beam.
      ctx.strokeStyle = 'rgba(61, 92, 32, 0.7)';
      ctx.lineWidth = 2;
      const joints = Math.floor(len / 22);
      for (let i = 1; i <= joints; i++) {
        const t = i / (joints + 1);
        const cx = ax + ux * len * t;
        const cy = ay + uy * len * t;
        ctx.beginPath();
        ctx.moveTo(cx - px * 3, cy - py * 3);
        ctx.lineTo(cx + px * 3, cy + py * 3);
        ctx.stroke();
      }
    }
  }
}

function drawPoints() {
  for (const p of engine.points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.pinned ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = p.pinned ? '#ffd166' : '#f2ede2';
    ctx.fill();
    ctx.strokeStyle = '#3a352c';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (p.pinned) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - 10, p.y - 10);
      ctx.lineTo(p.x + 10, p.y + 10);
      ctx.moveTo(p.x + 10, p.y - 10);
      ctx.lineTo(p.x - 10, p.y + 10);
      ctx.stroke();
    }
  }
}

function drawBalls() {
  for (const b of engine.balls) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.strokeStyle = '#241f18';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (b.kind === 'crate') {
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.moveTo(b.x - b.radius, b.y - b.radius);
      ctx.lineTo(b.x + b.radius, b.y + b.radius);
      ctx.moveTo(b.x + b.radius, b.y - b.radius);
      ctx.lineTo(b.x - b.radius, b.y + b.radius);
      ctx.stroke();
    }
    if (b.kind === 'barrel') {
      // A powder keg with a face: iron bands, a lit fuse — and two
      // googly eyes that stare at whatever is about to hit them.
      // The eyes are the charm detail; the fuse spark says "soon".
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x - 6, b.y - 3, 4.5, 0, Math.PI * 2);
      ctx.arc(b.x + 6, b.y - 3, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#241f18';
      ctx.beginPath();
      ctx.arc(b.x - 5, b.y - 2, 2, 0, Math.PI * 2);
      ctx.arc(b.x + 7, b.y - 2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5e1a12';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x - b.radius, b.y - b.radius * 0.45);
      ctx.lineTo(b.x + b.radius, b.y - b.radius * 0.45);
      ctx.moveTo(b.x - b.radius, b.y + b.radius * 0.45);
      ctx.lineTo(b.x + b.radius, b.y + b.radius * 0.45);
      ctx.stroke();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y - b.radius);
      ctx.quadraticCurveTo(b.x + 6, b.y - b.radius - 8, b.x + 10, b.y - b.radius - 6);
      ctx.stroke();
      const spark = 2 + Math.sin(engine.time * 22) * 1.2;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(b.x + 10, b.y - b.radius - 6, Math.max(1, spark), 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.kind === 'wheel') {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = '#d8d2c2';
      ctx.fill();
    }
    if (b.kind === 'balloon') {
      ctx.beginPath();
      ctx.moveTo(b.x, b.y + b.radius);
      ctx.lineTo(b.x - 4, b.y + b.radius + 14);
      ctx.lineTo(b.x + 4, b.y + b.radius + 14);
      ctx.closePath();
      ctx.fillStyle = '#e2574c';
      ctx.fill();
    }
    if (b.kind === 'thruster' && b.thrustOn) {
      const flicker = 14 + Math.sin(engine.time * 40) * 5;
      ctx.beginPath();
      ctx.moveTo(b.x - 8, b.y + b.radius - 2);
      ctx.lineTo(b.x, b.y + b.radius + flicker + 18);
      ctx.lineTo(b.x + 8, b.y + b.radius - 2);
      ctx.closePath();
      ctx.fillStyle = '#ffb347';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(b.x - 4, b.y + b.radius - 2);
      ctx.lineTo(b.x, b.y + b.radius + flicker);
      ctx.lineTo(b.x + 4, b.y + b.radius - 2);
      ctx.closePath();
      ctx.fillStyle = '#fff3b0';
      ctx.fill();
    }
  }
}

function drawParticles() {
  // All particle drawing lives in effects.js now: debris tumbles,
  // smoke swells, fireballs bloom, rain streaks. This wrapper keeps
  // the render pipeline reading top to bottom.
  drawParticlesEffect(ctx, engine);
}

function drawFlag() {
  if (!sandbox.flag) return;
  const f = sandbox.flag;
  // A waving flag: the cloth ripples with a sine of engine.time, so
  // the goal reads as alive instead of painted on.
  const flutter = Math.sin(engine.time * 3.1) * 3;
  ctx.strokeStyle = '#3a352c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(f.x, f.y + 110);
  ctx.lineTo(f.x, f.y);
  ctx.stroke();
  ctx.fillStyle = '#e5484d';
  ctx.beginPath();
  ctx.moveTo(f.x, f.y);
  ctx.quadraticCurveTo(f.x + 22, f.y + 6 + flutter, f.x + 44, f.y + 12);
  ctx.quadraticCurveTo(f.x + 22, f.y + 18 + flutter, f.x, f.y + 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#241f18';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('GOAL', f.x - 8, f.y - 8);
}

function drawHeroProps() {
  // Sky-crane dressing, drawn only in the hero scene: two balloons
  // bobbing over the yard on sine time, and a big canvas banner
  // that counts down to the cut — then cheers the chain reaction.
  if (sandbox.challenge !== 'hero' || !sandbox.hero) return;
  const bob1 = Math.sin(engine.time * 1.3) * 8;
  const bob2 = Math.sin(engine.time * 1.7 + 2) * 8;
  for (const [bx, by, bob, col] of [[1010, 150, bob1, '#e2574c'], [180, 110, bob2, '#ffd166']]) {
    ctx.beginPath();
    ctx.arc(bx, by + bob, 20, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = '#241f18';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx, by + bob + 20);
    ctx.lineTo(bx - 4, by + bob + 34);
    ctx.lineTo(bx + 4, by + bob + 34);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }
  const hero = sandbox.hero;
  ctx.font = '900 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(36, 31, 24, 0.9)';
  let line = '';
  if (!hero.released) {
    const left = Math.max(0, hero.releaseAt - sandbox.simSeconds);
    line = 'SKY CRANE — RELEASE IN ' + left.toFixed(1) + 's…';
  } else if (sandbox.challengeState === 'won') {
    line = '💥 CHAIN REACTION! ' + engine.stats.explosions + ' KEGS!';
  } else {
    line = 'RELEASE! 💥';
  }
  ctx.strokeText(line, 640, 66);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(line, 640, 66);
  ctx.textAlign = 'left';
}

function drawDragPreview() {
  if (!dragBeamFrom || !dragBeamTo) return;
  const len = Math.hypot(dragBeamTo.x - dragBeamFrom.x, dragBeamTo.y - dragBeamFrom.y);
  ctx.strokeStyle = len < 24 ? '#e5484d' : '#ffd166';
  ctx.lineWidth = 5;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(dragBeamFrom.x, dragBeamFrom.y);
  ctx.lineTo(dragBeamTo.x, dragBeamTo.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#241f18';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(Math.round(len) + 'px', (dragBeamFrom.x + dragBeamTo.x) / 2 + 8, (dragBeamFrom.y + dragBeamTo.y) / 2 - 8);
}

function drawWind() {
  if (engine.wind === 0) return;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 16px sans-serif';
  const dir = engine.wind > 0 ? '→' : '←';
  ctx.fillText('WIND ' + dir + ' ' + dir + ' ' + dir, 20, 40);
}

function render() {
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);
  // Screen shake: a deterministic wobble from engine.time and the
  // live shake level — no Math.random anywhere in the render path.
  const sh = engine.shake;
  const ox = sh > 0.2 ? Math.sin(engine.time * 47) * sh * 0.6 : 0;
  const oy = sh > 0.2 ? Math.cos(engine.time * 39) * sh * 0.5 : 0;
  ctx.save();
  ctx.translate(ox, oy);
  drawScenery(ctx, engine, WORLD_W, WORLD_H, GROUND_Y);
  drawGrid();
  drawSiegeProps(ctx, sandbox);
  drawHeroProps();
  drawFlag();
  drawBeams();
  drawPoints();
  drawBalls();
  drawParticles();
  drawDragPreview();
  drawWind();
  if (sandbox.hoverPoint && sandbox.tool === 'beam') {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sandbox.hoverPoint.x, sandbox.hoverPoint.y, 11, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // Explosion / lightning flash: a hot white overlay that fades with
  // engine.flash, drawn unshaken on top of everything. Kept light
  // (0.28 max) so the blast underneath still reads — a heavy wash
  // turns the whole frame to milk and hides the explosion itself.
  if (engine.flash > 0.01) {
    ctx.fillStyle = 'rgba(255, 240, 200, ' + (engine.flash * 0.28).toFixed(3) + ')';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }
}

function updateHud() {
  const counts = engineCounts(engine);
  hudStats.textContent = 'FPS ' + fps + ' · parts ' + (counts.points + counts.balls) + ' · beams ' + counts.beams + ' · dust ' + counts.particles;
  const load = loadPercent(engine);
  const cls = load < 35 ? 'load-good' : load < 70 ? 'load-warn' : 'load-bad';
  const label = load < 35 ? 'calm' : load < 70 ? 'loaded' : 'STRAINED';
  hudLoad.innerHTML = 'Load: <span class="' + cls + '">' + load + '% · ' + label + ' · peak ' + engine.stats.peakLoad + ' kg</span>';
  hudScore.innerHTML = 'Score: <span class="hud-score">' + sandbox.score + '</span> · breaks ' + engine.stats.breaks + ' · 💥 ' + engine.stats.explosions;
  if (hudCost) {
    // The live build cost against the challenge budget: the number
    // moves with every beam, so the budget is a real constraint.
    hudCost.textContent = '💰 ' + costLine(sandbox);
  }
  if (hudMedals) {
    const medals = medalsSummary(sandbox);
    const current = sandbox.challenge !== 'free' && sandbox.medals[sandbox.challenge] ? ' · this: ' + sandbox.medals[sandbox.challenge] : '';
    hudMedals.textContent = '🏅 Medals: 🥇' + medals.gold + ' 🥈' + medals.silver + ' 🥉' + medals.bronze + ' · ' + medals.total + '/5' + current;
  }
  messageBar.textContent = sandbox.message;
  if (sandbox.challengeState === 'won') {
    challengeStatus.innerHTML = '<span class="challenge-won">✓ CHALLENGE COMPLETE</span>';
  } else if (sandbox.challengeState === 'lost') {
    challengeStatus.innerHTML = '<span class="challenge-lost">✗ CHALLENGE FAILED — rebuild!</span>';
  } else if (sandbox.challenge === 'hero') {
    const left = sandbox.hero && !sandbox.hero.released
      ? ' — release in ' + Math.max(0, sandbox.hero.releaseAt - sandbox.simSeconds).toFixed(1) + 's'
      : ' — the keg is falling!';
    challengeStatus.textContent = 'Sky crane swinging… hold on tight' + left;
  } else if (sandbox.challenge === 'bridge') {
    challengeStatus.textContent = 'Cart crossing… hold the bridge together!';
  } else if (sandbox.challenge === 'tower') {
    challengeStatus.textContent = 'Tower height: ' + sandbox.bestHeight + 'px / 330px to the flag';
  } else if (sandbox.challenge === 'vehicle') {
    challengeStatus.textContent = 'Distance flown: ' + sandbox.score + 'px';
  } else if (sandbox.challenge === 'siege') {
    const waves = sandbox.siege ? sandbox.siege.firedWaves : 0;
    challengeStatus.textContent = 'Wave ' + waves + '/3 · keep integrity ' + Math.round(siegeIntegrity(sandbox) * 100) + '%';
  } else if (sandbox.challenge === 'storm') {
    challengeStatus.textContent = 'Storm clock: ' + Math.floor(sandbox.simSeconds) + 's / 30s — hold on!';
  } else {
    challengeStatus.textContent = 'No challenge — build anything.';
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!lastTime) lastTime = now;
  const elapsed = Math.min(100, now - lastTime);
  lastTime = now;
  frames += 1;
  fpsTimer += elapsed;
  if (fpsTimer >= 500) {
    fps = Math.round(frames * 1000 / fpsTimer);
    frames = 0;
    fpsTimer = 0;
  }
  if (!sandbox.paused && autostart) {
    // Hitstop: while a blast's slow-mo beat lasts, the sim runs at
    // 30% speed and the hitstop timer ticks down in real time — the
    // explosion hangs in the air instead of flashing past.
    const effectiveSpeed = engine.hitstop > 0 ? sandbox.speed * 0.3 : sandbox.speed;
    accumulator += (elapsed / 1000) * effectiveSpeed;
    const dt = 1 / 60;
    let steps = 0;
    while (accumulator >= dt && steps < 5) {
      stepEngine(engine, dt, MATERIALS);
      accumulator -= dt;
      steps += 1;
      sandbox.simSeconds += dt;
      // The hero sling is cut here, per step — see releaseHeroIfDue:
      // a frame-level check fires at a different swing phase on slow
      // machines and the chain sometimes loses a keg.
      releaseHeroIfDue(sandbox);
    }
    if (steps === 5) accumulator = 0;
  }
  if (engine.stats.breaks > lastBreaks) {
    lastBreaks = engine.stats.breaks;
    playSnap();
  }
  if (engine.stats.impacts > lastImpacts + 4) {
    lastImpacts = engine.stats.impacts;
    playThud(0.5);
  }
  if (engine.stats.explosions > lastExplosions) {
    lastExplosions = engine.stats.explosions;
    playBoom();
  }
  // Timber groans when the peak load stays high: at most one creak
  // every two and a half seconds of sim time, keyed off stepCount.
  if (engine.stats.maxStress > 0.02 && engine.stepCount - lastCreakStep > 150) {
    lastCreakStep = engine.stepCount;
    playCreak();
  }
  const anyThruster = engine.balls.some((b) => b.thruster && b.thrustOn);
  if (anyThruster) startThrusterHum();
  else stopThrusterHum();
  updateChallenge(sandbox);
  if (sandbox.challengeState === 'won' && !frame.wonChimed) {
    frame.wonChimed = true;
    playChime();
  }
  if (sandbox.challengeState !== 'won') frame.wonChimed = false;
  render();
  updateHud();
}

bindToolbar();
bindPointer();
bindKeys();
applyScene(sceneParam);
updateToolButtons();
window.__beamwright = { sandbox, engine };
requestAnimationFrame(frame);
