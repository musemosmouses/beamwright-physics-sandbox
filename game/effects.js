// BEAMWRIGHT 2 — effects: debris shards, smoke, sparks, fireballs,
// splashes and rain. Every particle lives in engine.particles and is
// spawned only through engine.rng, so an explosion replays exactly
// the same way in every deterministic run.

export function capParticles(engine) {
  if (engine.particles.length > 520) {
    engine.particles.splice(0, engine.particles.length - 520);
  }
}

function pushParticle(engine, kind, x, y, opt) {
  const p = {
    kind, x, y,
    vx: 0, vy: 0,
    life: 1, age: 0,
    size: 3, color: '#ffffff',
    rot: 0, vr: 0, grow: 0,
  };
  if (opt) {
    for (const key of Object.keys(opt)) p[key] = opt[key];
  }
  engine.particles.push(p);
  return p;
}

export function spawnDebris(engine, x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const angle = engine.rng() * Math.PI * 2;
    const speed = 60 + engine.rng() * 260;
    pushParticle(engine, 'debris', x, y, {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 80,
      life: 0.7 + engine.rng() * 0.8,
      size: 2 + engine.rng() * 5,
      color: color || '#c9a06a',
      rot: engine.rng() * Math.PI * 2,
      vr: (engine.rng() - 0.5) * 14,
    });
  }
  capParticles(engine);
}

export function spawnSmoke(engine, x, y, count) {
  const shades = ['#8a8a8a', '#6f6f6f', '#a8a8a8', '#7d7d7d'];
  for (let i = 0; i < count; i++) {
    pushParticle(engine, 'smoke', x + (engine.rng() - 0.5) * 20, y + (engine.rng() - 0.5) * 12, {
      vx: (engine.rng() - 0.5) * 40,
      vy: -30 - engine.rng() * 40,
      life: 1.2 + engine.rng() * 1.0,
      size: 6 + engine.rng() * 8,
      grow: 14 + engine.rng() * 10,
      color: shades[Math.floor(engine.rng() * shades.length)],
    });
  }
  capParticles(engine);
}

export function spawnSparks(engine, x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const angle = engine.rng() * Math.PI * 2;
    const speed = 120 + engine.rng() * 380;
    pushParticle(engine, 'spark', x, y, {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: 0.3 + engine.rng() * 0.4,
      size: 1.5 + engine.rng() * 2,
      color: color || '#ffd166',
    });
  }
  capParticles(engine);
}

export function spawnFireball(engine, x, y) {
  // One expanding fireball plus its smoke, sparks, embers and debris halo.
  pushParticle(engine, 'fireball', x, y, {
    life: 0.55, size: 10, grow: 260, color: '#ff7a1a',
  });
  spawnSmoke(engine, x, y, 7);
  spawnSparks(engine, x, y, 12, '#ffb347');
  spawnEmbers(engine, x, y, 10);
  spawnDebris(engine, x, y, 6, '#3a3f47');
}

// Embers: tiny glowing dots that drift upward out of a blast and
// fade as they cool — the last thing a fireball leaves behind.
export function spawnEmbers(engine, x, y, count) {
  for (let i = 0; i < count; i++) {
    pushParticle(engine, 'ember', x + (engine.rng() - 0.5) * 36, y + (engine.rng() - 0.5) * 20, {
      vx: (engine.rng() - 0.5) * 30,
      vy: -50 - engine.rng() * 70,
      life: 0.9 + engine.rng() * 0.9,
      size: 1.5 + engine.rng() * 2,
      color: '#ffcf5c',
    });
  }
  capParticles(engine);
}

export function spawnSplash(engine, x, y, count) {
  for (let i = 0; i < count; i++) {
    pushParticle(engine, 'splash', x + (engine.rng() - 0.5) * 24, y, {
      vx: (engine.rng() - 0.5) * 240,
      vy: -120 - engine.rng() * 220,
      life: 0.5 + engine.rng() * 0.4,
      size: 2 + engine.rng() * 3,
      color: '#7fc4e8',
    });
  }
  capParticles(engine);
}

export function spawnRain(engine, count) {
  for (let i = 0; i < count; i++) {
    pushParticle(engine, 'rain', engine.rng() * engine.width, -8 - engine.rng() * 20, {
      vx: -40 + engine.wind * 0.15,
      vy: 820 + engine.rng() * 180,
      life: 0.9,
      size: 9 + engine.rng() * 6,
      color: '#b4d2eb',
    });
  }
  capParticles(engine);
}

export function drawParticles(ctx, engine) {
  for (const pt of engine.particles) {
    const remain = Math.max(0, 1 - pt.age / pt.life);
    if (pt.kind === 'debris') {
      ctx.save();
      ctx.globalAlpha = remain;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot || 0);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
      ctx.restore();
    } else if (pt.kind === 'smoke') {
      ctx.globalAlpha = remain * 0.55;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'spark') {
      ctx.globalAlpha = remain;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = pt.size;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.03, pt.y - pt.vy * 0.03);
      ctx.stroke();
    } else if (pt.kind === 'fireball') {
      ctx.globalAlpha = remain * 0.9;
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = remain;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'splash') {
      ctx.globalAlpha = remain;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'ember') {
      // Embers glow: a hot core with a soft halo, shrinking as they cool.
      ctx.globalAlpha = remain * 0.9;
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = remain;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'rain') {
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.02, pt.y - pt.size);
      ctx.stroke();
    } else {
      // Plain dust: the original soft round mote.
      ctx.globalAlpha = remain;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
