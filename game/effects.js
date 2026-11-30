// BEAMWRIGHT 3 — effects: debris shards, smoke, sparks, fireballs,
// blast rings, floating score pops, splashes and rain. Every
// particle lives in engine.particles and is spawned only through
// engine.rng, so an explosion replays exactly the same way in every
// deterministic run. v3 adds the missing juice: a white-hot flash
// core, an expanding shockwave ring, per-material debris (wood
// splinters, glass shards, steel sparks) and a "+250 BOOM!" score
// pop — so a blast reads as a blast even in a still screenshot.

export function capParticles(engine) {
  if (engine.particles.length > 520) {
    engine.particles.splice(0, engine.particles.length - 520);
  }
}

function pushParticle(engine, kind, x, y, opt) {
  // Every particle starts life with the same shape; the caller
  // overrides what it needs (velocity, life, size, colour, text).
  // `grow` fattens smoke and fireballs over time; `vr` spins debris.
  const p = {
    kind, x, y,
    vx: 0, vy: 0,
    life: 1, age: 0,
    size: 3, color: '#ffffff',
    rot: 0, vr: 0, grow: 0,
    text: '',
  };
  if (opt) {
    for (const key of Object.keys(opt)) p[key] = opt[key];
  }
  engine.particles.push(p);
  return p;
}

export function spawnDebris(engine, x, y, count, color) {
  // Tumbling shards flung in every direction: the cheapest, most
  // visible sign that something just broke. Each shard spins as it
  // flies and falls back under gravity in the step loop.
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

// Debris that knows what it used to be: pine throws brown
// splinters, steel throws bright sparks, glass throws pale shards,
// bamboo throws green slivers, rope throws tan threads. A blast
// that shatters a mixed structure sprays a mixed cloud.
export function spawnMaterialDebris(engine, x, y, material, count) {
  const palette = {
    wood: ['#c9a06a', '#8a5a28', '#a5713a'],
    steel: ['#ffd166', '#fff3b0', '#9fb4c7'],
    glass: ['#dff4fb', '#bfe6f2', '#ffffff'],
    bamboo: ['#9dbb6a', '#7fae4e', '#4d7a2e'],
    rope: ['#d8c690', '#a08c52'],
    spring: ['#e8b13c', '#ffd166'],
  };
  const colors = palette[material] || palette.wood;
  for (let i = 0; i < count; i++) {
    const angle = engine.rng() * Math.PI * 2;
    const speed = 90 + engine.rng() * 320;
    pushParticle(engine, 'debris', x, y, {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 110,
      life: 0.6 + engine.rng() * 0.9,
      size: 2 + engine.rng() * 6,
      color: colors[Math.floor(engine.rng() * colors.length)],
      rot: engine.rng() * Math.PI * 2,
      vr: (engine.rng() - 0.5) * 18,
    });
  }
  capParticles(engine);
}

// The shockwave: a thin ring that races outward from the blast
// centre and fades as it grows. In a still frame it is the circle
// that says "this exploded a split second ago".
export function spawnBlastRing(engine, x, y) {
  pushParticle(engine, 'ring', x, y, {
    life: 0.45, size: 8, grow: 620, color: '#fff3b0',
  });
  pushParticle(engine, 'ring', x, y, {
    life: 0.6, size: 4, grow: 420, color: '#ffb347',
  });
  capParticles(engine);
}

// A floating score shout: "+250 BOOM!" drifts up from the blast
// and fades. Juice you can read, not just feel.
export function spawnScorePop(engine, x, y, text) {
  pushParticle(engine, 'pop', x, y - 24, {
    vx: 0, vy: -46, life: 1.1, size: 20, color: '#ffd166', text: text || '+250 BOOM!',
  });
  capParticles(engine);
}

export function spawnSmoke(engine, x, y, count) {
  // A dirty grey plume that billows upward and swells as it rises:
  // the part of the explosion that is still hanging in the air a
  // second later, when the fireball is already gone.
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
  // Fast bright streaks: the first thing the eye catches, gone in
  // half a second. Sparks fly further and faster than debris.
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
  // v3 blast, the full show: a big expanding fireball with a
  // white-hot core, a shockwave ring, a thick smoke plume, a spray
  // of sparks and embers, tumbling dark debris — and a score pop
  // on top. One call, one unmistakable explosion.
  pushParticle(engine, 'fireball', x, y, {
    life: 0.55, size: 14, grow: 300, color: '#ff7a1a',
  });
  pushParticle(engine, 'fireball', x, y, {
    life: 0.4, size: 8, grow: 200, color: '#fff3b0',
  });
  spawnBlastRing(engine, x, y);
  spawnSmoke(engine, x, y, 10);
  spawnSparks(engine, x, y, 16, '#ffb347');
  spawnEmbers(engine, x, y, 12);
  spawnDebris(engine, x, y, 10, '#3a3f47');
  // The score pop lands a little off-centre (seeded jitter) so a
  // chain reaction's pops fan out instead of printing on top of
  // each other in one unreadable blob.
  spawnScorePop(engine, x + (engine.rng() - 0.5) * 70, y + (engine.rng() - 0.5) * 30, '+250 BOOM!');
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
  // Storm rain: seeded drops that start just above the sky and fall
  // fast, leaning sideways with the wind. Spawned a few per step so
  // the storm builds up instead of arriving all at once.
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
  // One pass over the particle list, one branch per kind. Alpha
  // always follows remaining life, so nothing pops out of existence.
  for (const pt of engine.particles) {
    const remain = Math.max(0, 1 - pt.age / pt.life);
    if (pt.kind === 'debris') {
      // A spinning shard: a small rectangle, tumbling as it falls.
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
      // A bright streak along its velocity: short line, hot colour.
      ctx.globalAlpha = remain;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = pt.size;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.03, pt.y - pt.vy * 0.03);
      ctx.stroke();
    } else if (pt.kind === 'ring') {
      // Shockwave ring: a thin bright circle, widening and fading.
      ctx.globalAlpha = remain * 0.85;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 4 * remain + 1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1, pt.size), 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'pop') {
      // Floating score text: bold, dark-outlined, drifting upward.
      ctx.globalAlpha = remain;
      ctx.font = '900 ' + (pt.size || 20) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(36, 31, 24, 0.9)';
      ctx.strokeText(pt.text || '+250', pt.x, pt.y);
      ctx.fillStyle = pt.color;
      ctx.fillText(pt.text || '+250', pt.x, pt.y);
      ctx.textAlign = 'left';
    } else if (pt.kind === 'fireball') {
      // Three nested circles: orange shell, amber middle, white-hot
      // heart — the fireball reads as glowing even at small sizes.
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
