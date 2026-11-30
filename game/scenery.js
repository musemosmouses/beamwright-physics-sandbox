// BEAMWRIGHT 2 — scenery: a layered sunset backdrop, drifting clouds,
// parallax hills, textured ground and gorge water. Every position comes
// from a fixed seed or from engine.time, never from Math.random, so a
// screenshot run replays the exact same frame every time.

function mulberry32(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seedRand = mulberry32(20261129);
const CLOUDS = [];
for (let i = 0; i < 8; i++) {
  CLOUDS.push({
    x: seedRand() * 1500,
    y: 36 + seedRand() * 170,
    s: 0.7 + seedRand() * 0.9,
    v: 5 + seedRand() * 9,
  });
}
const TUFTS = [];
for (let i = 0; i < 90; i++) {
  TUFTS.push({ x: seedRand() * 1280, h: 3 + seedRand() * 5, lean: seedRand() * 4 - 2 });
}
const STONES = [];
for (let i = 0; i < 40; i++) {
  STONES.push({ x: seedRand() * 1280, y: 10 + seedRand() * 46, r: 2 + seedRand() * 4 });
}
const BIRDS = [];
for (let i = 0; i < 5; i++) {
  BIRDS.push({ x: seedRand() * 1200, y: 90 + seedRand() * 140, v: 18 + seedRand() * 14, s: 0.8 + seedRand() * 0.5 });
}

// Wind streaks: fast pale lines that race across the sky when the
// wind is strong, so the player SEES the gust that is pushing the
// tower. Positions are seeded; the offset runs on engine.time and
// the wind speed, so the streaks replay the same every run.
const WIND_STREAKS = [];
for (let i = 0; i < 26; i++) {
  WIND_STREAKS.push({
    x: seedRand() * 1400,
    y: 60 + seedRand() * 420,
    len: 40 + seedRand() * 70,
    v: 0.9 + seedRand() * 0.7,
  });
}

function drawWindStreaks(ctx, engine, width) {
  const wind = engine.wind;
  if (Math.abs(wind) < 80) return;
  const dir = wind > 0 ? 1 : -1;
  const speed = Math.abs(wind);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 2;
  for (const s of WIND_STREAKS) {
    const sx = ((s.x + engine.time * speed * s.v * dir) % (width + 320)) - 160;
    const ex = sx + s.len * dir;
    ctx.beginPath();
    ctx.moveTo(sx, s.y);
    ctx.lineTo(ex, s.y);
    ctx.stroke();
  }
}

// A lightning bolt for storm flashes: a jagged polyline from the
// cloud band down toward the ground. Its x comes from stepCount,
// never from the render-time RNG, so the sim stays deterministic.
function drawLightningBolt(ctx, engine) {
  if (!engine.storm || engine.flash < 0.55) return;
  const lx = 200 + ((engine.stepCount * 7919) % 880);
  const points = [];
  let x = lx;
  let y = 40;
  points.push([x, y]);
  while (y < 480) {
    y += 44 + ((engine.stepCount + y) % 37);
    x += ((engine.stepCount + y * 3) % 61) - 30;
    points.push([x, y]);
  }
  ctx.strokeStyle = 'rgba(255, 243, 176, 0.95)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();
}

function drawCloud(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(255, 244, 224, 0.88)';
  ctx.beginPath();
  ctx.ellipse(x, y, 46 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 30 * s, y + 6 * s, 28 * s, 12 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 32 * s, y + 5 * s, 30 * s, 13 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawHillRidge(ctx, width, groundY, base, amp1, amp2, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  for (let x = 0; x <= width; x += 20) {
    const y = groundY - base + amp1 * Math.sin(x * 0.004 + 1.7) + amp2 * Math.sin(x * 0.011 + 4.2);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, groundY);
  ctx.closePath();
  ctx.fill();
}

function groundPointY(g, x) {
  if (g.x2 === g.x1) return g.y1;
  const t = (x - g.x1) / (g.x2 - g.x1);
  return g.y1 + (g.y2 - g.y1) * t;
}

function drawTexturedGround(ctx, engine, height) {
  for (const g of engine.grounds) {
    // Dirt body below the ground line, with darker strata bands.
    ctx.fillStyle = '#6e4a2c';
    ctx.beginPath();
    ctx.moveTo(g.x1, g.y1);
    ctx.lineTo(g.x2, g.y2);
    ctx.lineTo(g.x2, height);
    ctx.lineTo(g.x1, height);
    ctx.closePath();
    ctx.fill();
    const strata = ['#7d5a38', '#5d3d24', '#4a2f1c'];
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = strata[k];
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(g.x1, g.y1 + 16 + k * 18);
      ctx.lineTo(g.x2, g.y2 + 16 + k * 18);
      ctx.stroke();
    }
    // Grass cap: a dark green base with a lighter top edge.
    ctx.strokeStyle = '#4e7a33';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(g.x1, g.y1);
    ctx.lineTo(g.x2, g.y2);
    ctx.stroke();
    ctx.strokeStyle = '#7fae4e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(g.x1, g.y1 - 4);
    ctx.lineTo(g.x2, g.y2 - 4);
    ctx.stroke();
    // Grass tufts and buried stones at seeded spots along the line.
    // In a storm the tufts lean hard with the wind — one more cue
    // that the weather is a force, not a filter.
    ctx.strokeStyle = '#8fc25e';
    ctx.lineWidth = 2;
    for (const tuft of TUFTS) {
      if (tuft.x < g.x1 - 4 || tuft.x > g.x2 + 4) continue;
      const y = groundPointY(g, tuft.x);
      ctx.beginPath();
      ctx.moveTo(tuft.x, y - 4);
      ctx.lineTo(tuft.x + tuft.lean + engine.wind * 0.02, y - 4 - tuft.h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120, 120, 125, 0.8)';
    for (const stone of STONES) {
      if (stone.x < g.x1 - 4 || stone.x > g.x2 + 4) continue;
      const y = groundPointY(g, stone.x) + stone.y;
      ctx.beginPath();
      ctx.arc(stone.x, y, stone.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGorgeWater(ctx, engine, width, height, groundY) {
  const sorted = engine.grounds.slice().sort((a, b) => a.x1 - b.x1);
  for (let i = 0; i + 1 < sorted.length; i++) {
    const gapL = sorted[i].x2;
    const gapR = sorted[i + 1].x1;
    if (gapR - gapL < 30) continue;
    const top = groundY + 64;
    const water = ctx.createLinearGradient(0, top, 0, height);
    water.addColorStop(0, '#3a7d9e');
    water.addColorStop(1, '#17455e');
    ctx.fillStyle = water;
    ctx.fillRect(gapL, top, gapR - gapL, height - top);
    // Animated surface ripples, driven by engine.time only.
    ctx.strokeStyle = 'rgba(220, 240, 250, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = gapL; x <= gapR; x += 8) {
      const y = top + Math.sin(x * 0.05 + engine.time * 2.2) * 3;
      if (x === gapL) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    for (let x = gapL + 10; x <= gapR - 10; x += 26) {
      const y = top + 22 + Math.sin(x * 0.08 + engine.time * 1.4) * 2;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 12, y);
    }
    ctx.stroke();
    // Sunset glint: a shimmering column of light on the water under
    // the sun, swaying with engine.time.
    ctx.strokeStyle = 'rgba(255, 214, 130, 0.5)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      const gx = (gapL + gapR) / 2 + Math.sin(engine.time * 1.8 + k * 1.3) * 14;
      const gy = top + 8 + k * 12;
      ctx.beginPath();
      ctx.moveTo(gx - 18 - k * 4, gy);
      ctx.lineTo(gx + 18 + k * 4, gy);
      ctx.stroke();
    }
  }
}

// A lone windmill on the far hill, its sails turning slowly with
// engine.time — a quiet landmark that makes the yard feel inhabited.
function drawWindmill(ctx, engine, groundY) {
  const bx = 210;
  const by = groundY - 118;
  ctx.strokeStyle = '#3d3350';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(bx - 12, by + 52);
  ctx.lineTo(bx, by - 18);
  ctx.lineTo(bx + 12, by + 52);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#3d3350';
  ctx.beginPath();
  ctx.arc(bx, by - 18, 6, 0, Math.PI * 2);
  ctx.fill();
  const ang = engine.time * 0.5;
  ctx.strokeStyle = '#3d3350';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = ang + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(bx, by - 18);
    ctx.lineTo(bx + Math.cos(a) * 26, by - 18 + Math.sin(a) * 26);
    ctx.stroke();
  }
}

export function drawScenery(ctx, engine, width, height, groundY) {
  // Sunset sky: dusky blue melting into orange at the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#33497e');
  sky.addColorStop(0.45, '#a86a7e');
  sky.addColorStop(0.72, '#e89a5f');
  sky.addColorStop(1, '#f6cf8d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  // Low sun with a warm halo.
  ctx.fillStyle = 'rgba(255, 214, 130, 0.35)';
  ctx.beginPath();
  ctx.arc(1060, 128, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(1060, 128, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(1060, 128, 26, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds, wrapped around the screen edge.
  for (const c of CLOUDS) {
    const cx = ((c.x + engine.time * c.v) % (width + 360)) - 180;
    drawCloud(ctx, cx, c.y, c.s);
  }
  // Parallax hills: a dusky far ridge and a dark green near ridge.
  drawHillRidge(ctx, width, groundY, 120, 34, 20, '#5c5a7d');
  drawWindmill(ctx, engine, groundY);
  drawHillRidge(ctx, width, groundY, 58, 22, 12, '#46603f');
  drawTexturedGround(ctx, engine, height);
  drawGorgeWater(ctx, engine, width, height, groundY);
  // Wind streaks and the lightning bolt sit above the ground but
  // below the structures: weather you can see coming.
  drawWindStreaks(ctx, engine, width);
  drawLightningBolt(ctx, engine);
  // Birds crossing the sky on calm days; they hide when the storm hits.
  if (!engine.storm) {
    ctx.strokeStyle = 'rgba(40, 32, 48, 0.8)';
    ctx.lineWidth = 2;
    for (const b of BIRDS) {
      const bx = ((b.x + engine.time * b.v) % (width + 80)) - 40;
      const flap = Math.sin(engine.time * 6 + b.x) * 3 * b.s;
      ctx.beginPath();
      ctx.moveTo(bx - 8 * b.s, b.y);
      ctx.quadraticCurveTo(bx - 3 * b.s, b.y - 4 * b.s - flap, bx, b.y);
      ctx.quadraticCurveTo(bx + 3 * b.s, b.y - 4 * b.s - flap, bx + 8 * b.s, b.y);
      ctx.stroke();
    }
  } else {
    // Storm gloom: heavy cloud band on top of the sunset.
    ctx.fillStyle = 'rgba(52, 54, 78, 0.85)';
    ctx.beginPath();
    ctx.ellipse(320, 30, 420, 46, 0, 0, Math.PI * 2);
    ctx.ellipse(900, 18, 460, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(30, 32, 60, 0.22)';
    ctx.fillRect(0, 0, width, height);
  }
}
