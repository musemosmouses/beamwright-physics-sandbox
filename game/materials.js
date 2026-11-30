// BEAMWRIGHT 3 — materials: every build material with its strength,
// weight, colour, cost and debris. Rope only pulls, never pushes;
// steel is strong and heavy; wood is cheap and snaps first; glass
// shatters; springs bounce. The stress colour scale is shared by the
// renderer, the HUD load meter and the legend under the canvas —
// v3 makes it punchier (vivid green → hot red) so a loaded beam
// reads at thumbnail size, and adds a per-beam dollar cost so every
// challenge can show COST $ against its budget.

export const MATERIALS = {
  wood: {
    label: 'Pine beam',
    color: '#c98f4e',
    dark: '#8a5a28',
    width: 7,
    stiffness: 0.9,
    breakStrain: 0.03, // pine snaps first — the classic failure
    dust: '#c9a06a',
    cost: 1,
    blurb: 'Cheap, light, snaps under load',
  },
  steel: {
    label: 'Steel beam',
    color: '#9fb4c7',
    dark: '#5d7186',
    width: 6,
    stiffness: 0.9,
    breakStrain: 0.08, // steel holds a cart — the load-bearer
    dust: '#8d9aa8',
    cost: 3,
    blurb: 'Heavy, strong, holds a cart',
  },
  rope: {
    label: 'Rope',
    color: '#d8c690',
    dark: '#a08c52',
    width: 3,
    stiffness: 0.5,
    breakStrain: 0.12, // rope stretches a long way before it parts
    dust: '#d8c690',
    cost: 1,
    blurb: 'Pulls only, sways in the wind',
  },
  bamboo: {
    label: 'Bamboo',
    color: '#7fae4e',
    dark: '#4d7a2e',
    width: 6,
    stiffness: 0.9,
    breakStrain: 0.045, // bamboo bends a long way before it breaks
    dust: '#9dbb6a',
    cost: 2,
    blurb: 'Springy, light, bends far',
  },
  glass: {
    label: 'Glass pane',
    color: '#a8d8e8',
    dark: '#6fa8bc',
    width: 5,
    stiffness: 0.9,
    breakStrain: 0.012, // glass is brittle: pretty, shatters early
    dust: '#bfe6f2',
    shards: true,
    cost: 2,
    blurb: 'Beautiful and brittle — shatters into shards',
  },
  spring: {
    label: 'Spring coil',
    color: '#e8b13c',
    dark: '#a87c1e',
    width: 5,
    stiffness: 0.35, // soft coil: stretches and bounces back
    breakStrain: 0.06, // springs stretch far before snapping
    dust: '#e8b13c',
    cost: 2,
    blurb: 'Bouncy coil — launchers and suspension love it',
  },
};

export const PART_TYPES = {
  ball: { label: 'Iron ball', color: '#5b6470', radius: 16, mass: 3.2 },
  crate: { label: 'Crate', color: '#b5773a', radius: 18, mass: 2.4 },
  wheel: { label: 'Wheel', color: '#3c4450', radius: 17, mass: 1.6 },
  balloon: { label: 'Balloon', color: '#e2574c', radius: 20, mass: 0.4 },
  thruster: { label: 'Thruster', color: '#e08a2e', radius: 14, mass: 1.1 },
  barrel: { label: 'Explosive barrel', color: '#c23b2e', radius: 16, mass: 2.0 },
  cannonball: { label: 'Cannonball', color: '#3a3f47', radius: 15, mass: 5 },
};

export function stressRatio(stress, breakStrain) {
  // How close this beam is to snapping, on the display scale: the
  // colours turn red well before the real breaking strain, because
  // the strains this engine actually carries are only a few
  // thousandths under load. Ratio 1.0 means "about to snap".
  return breakStrain > 0 ? stress / (breakStrain * 0.35) : 0;
}

export function stressColor(stress, breakStrain) {
  // v3 palette: brighter, more separated steps than v2, so the
  // difference between "loaded" and "about to snap" survives a
  // 230px thumbnail. Green means safe, yellow means working,
  // orange means worried, hot red means get out of the way.
  const ratio = stressRatio(stress, breakStrain);
  if (ratio < 0.3) return '#3ecf6e';
  if (ratio < 0.55) return '#ffd23e';
  if (ratio < 0.75) return '#ff9f1c';
  if (ratio < 0.95) return '#ff5a1f';
  return '#ff2e2e';
}

export function isCritical(stress, breakStrain) {
  // A critical beam is one bad bounce from snapping: the renderer
  // makes it blink and tremble so the eye finds it instantly.
  return stressRatio(stress, breakStrain) >= 0.95;
}

export function stressLabel(stress, breakStrain) {
  const ratio = stressRatio(stress, breakStrain);
  if (ratio < 0.3) return 'calm';
  if (ratio < 0.55) return 'loaded';
  if (ratio < 0.75) return 'strained';
  if (ratio < 0.95) return 'critical';
  return 'ABOUT TO SNAP';
}

export function loadPercent(engine) {
  // Peak stress so far, mapped to 0–100: the engine's maxStress is
  // a small decimal, so scaling by 100 puts a hard-working bridge
  // in the 40–80 band and a collapsing tower at 100.
  return Math.min(100, Math.round(engine.stats.maxStress * 100));
}

// Dollar cost of one beam: priced per 40px of length, times the
// material's cost factor, times $5 a unit. A wooden deck span runs
// about $10, a steel truss span about $30 — so a real bridge costs
// a few hundred dollars and the budget actually bites.
export function beamDollars(beam) {
  const spec = MATERIALS[beam.material] || MATERIALS.wood;
  const len = Math.hypot(beam.b.x - beam.a.x, beam.b.y - beam.a.y);
  return Math.ceil(len / 40) * spec.cost * 5;
}

export function structureCost(engine) {
  let total = 0;
  for (const beam of engine.beams) {
    if (!beam.broken) total += beamDollars(beam);
  }
  return total;
}

// Budget per challenge, in the same dollars as structureCost.
// Free build has no budget — the player is just playing. Budgets
// sit above each preset's own build cost (bridge $490, tower $775,
// siege $510) with room for a few reinforcements on top — the
// budget should bite when the player overbuilds, not before they
// have placed a single beam.
export function budgetFor(challenge) {
  if (challenge === 'bridge') return 550;
  if (challenge === 'tower') return 900;
  if (challenge === 'vehicle') return 450;
  if (challenge === 'siege') return 900;
  if (challenge === 'storm') return 900;
  return 0;
}
