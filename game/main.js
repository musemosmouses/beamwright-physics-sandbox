// BEAMWRIGHT entry point: fixed-step loop, canvas renderer, mouse
// and keyboard input, HUD updates and the ?scene= preset loader.
// The sim itself lives in physics.js; tools and challenges live in
// sandbox.js; every sound is synthesised in audio.js.

import { engineCounts, stepEngine } from './physics.js';
import { MATERIALS, loadPercent, stressColor, stressLabel } from './materials.js';
import { createSandbox, loadScene, buildBeamBetween, spawnPart, eraseNear, triggerQuake, triggerMeteor, triggerGust, undoBuild, updateChallenge, findPointNear, snapCoord, WORLD_W, WORLD_H, GROUND_Y } from './sandbox.js';
import { playThud, playSnap, playClick, playWhoosh, playChime, startThrusterHum, stopThrusterHum, unlockAudio, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const sandbox = createSandbox();
const engine = sandbox.engine;

const hudStats = document.getElementById('hud-stats');
const hudLoad = document.getElementById('hud-load');
const hudScore = document.getElementById('hud-score');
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
let mouse = { x: 0, y: 0, down: false };
let dragBeamFrom = null;
let dragBeamTo = null;
let demoDrag = null;

function sceneTitle(name) {
  if (name === 'bridge') return '🌉 BRIDGE CHALLENGE';
  if (name === 'tower') return '🗼 TOWER CHALLENGE';
  if (name === 'vehicle') return '🚀 FLYER';
  if (name === 'collapse') return '💥 COLLAPSE DEMO';
  return 'FREE BUILD';
}

function sceneGoal(name) {
  if (name === 'bridge') return 'Goal: get the cart across the gorge. Add beams, then press Drive.';
  if (name === 'tower') return 'Goal: build a tower up to the flag (330px). Watch the red beams!';
  if (name === 'vehicle') return 'Goal: fly the cart to the high ledge. Thruster is already lit.';
  if (name === 'collapse') return 'Watch the tower fall — then rebuild it stronger.';
  return 'Drag to place beams. Press Quake to test it.';
}

function applyScene(name) {
  loadScene(sandbox, name);
  lastBreaks = 0;
  lastImpacts = 0;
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
    else if (key === 'r') { applyScene(document.getElementById('scene-select').value); }
  });
}

function drawGround() {
  ctx.fillStyle = '#6b7c4a';
  for (const g of engine.grounds) {
    ctx.strokeStyle = '#5a6b3e';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(g.x1, g.y1);
    ctx.lineTo(g.x2, g.y2);
    ctx.stroke();
    ctx.strokeStyle = '#7d9159';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(g.x1, g.y1 - 4);
    ctx.lineTo(g.x2, g.y2 - 4);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(90, 107, 62, 0.25)';
  ctx.fillRect(0, GROUND_Y + 5, WORLD_W, WORLD_H - GROUND_Y - 5);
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
  for (const beam of engine.beams) {
    if (beam.broken) continue;
    const spec = MATERIALS[beam.material] || MATERIALS.wood;
    const color = sandbox.showStress
      ? stressColor(beam.stress, spec.breakStrain)
      : spec.color;
    ctx.strokeStyle = color;
    ctx.lineWidth = spec.width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(beam.a.x, beam.a.y);
    ctx.lineTo(beam.b.x, beam.b.y);
    ctx.stroke();
    if (beam.material === 'rope') {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(beam.a.x, beam.a.y - 1);
      ctx.lineTo(beam.b.x, beam.b.y - 1);
      ctx.stroke();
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
  for (const pt of engine.particles) {
    ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFlag() {
  if (!sandbox.flag) return;
  const f = sandbox.flag;
  ctx.strokeStyle = '#3a352c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(f.x, f.y + 110);
  ctx.lineTo(f.x, f.y);
  ctx.stroke();
  ctx.fillStyle = '#e5484d';
  ctx.beginPath();
  ctx.moveTo(f.x, f.y);
  ctx.lineTo(f.x + 44, f.y + 12);
  ctx.lineTo(f.x, f.y + 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#241f18';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('GOAL', f.x - 8, f.y - 8);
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
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#8ec9e8');
  sky.addColorStop(0.55, '#cfe8f2');
  sky.addColorStop(1, '#e8d9a8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.arc(1120, 90, 34, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(1150, 100, 24, 0, Math.PI * 2); ctx.fill();
  drawGrid();
  drawGround();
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
}

function updateHud() {
  const counts = engineCounts(engine);
  hudStats.textContent = 'FPS ' + fps + ' · parts ' + (counts.points + counts.balls) + ' · beams ' + counts.beams + ' · dust ' + counts.particles;
  const load = loadPercent(engine);
  const cls = load < 35 ? 'load-good' : load < 70 ? 'load-warn' : 'load-bad';
  const label = load < 35 ? 'calm' : load < 70 ? 'loaded' : 'STRAINED';
  hudLoad.innerHTML = 'Load: <span class="' + cls + '">' + load + '% · ' + label + ' · peak ' + engine.stats.peakLoad + ' kg</span>';
  hudScore.innerHTML = 'Score: <span class="hud-score">' + sandbox.score + '</span> · breaks ' + engine.stats.breaks;
  messageBar.textContent = sandbox.message;
  if (sandbox.challengeState === 'won') {
    challengeStatus.innerHTML = '<span class="challenge-won">✓ CHALLENGE COMPLETE</span>';
  } else if (sandbox.challengeState === 'lost') {
    challengeStatus.innerHTML = '<span class="challenge-lost">✗ CHALLENGE FAILED — rebuild!</span>';
  } else if (sandbox.challenge === 'bridge') {
    challengeStatus.textContent = 'Cart crossing… hold the bridge together!';
  } else if (sandbox.challenge === 'tower') {
    challengeStatus.textContent = 'Tower height: ' + sandbox.bestHeight + 'px / 330px to the flag';
  } else if (sandbox.challenge === 'vehicle') {
    challengeStatus.textContent = 'Distance flown: ' + sandbox.score + 'px';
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
    accumulator += (elapsed / 1000) * sandbox.speed;
    const dt = 1 / 60;
    let steps = 0;
    while (accumulator >= dt && steps < 5) {
      stepEngine(engine, dt, MATERIALS);
      accumulator -= dt;
      steps += 1;
      sandbox.simSeconds += dt;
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
