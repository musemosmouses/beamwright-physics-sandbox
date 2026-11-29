// BEAMWRIGHT materials: every build material with its strength,
// weight, colour and cost. Rope only pulls, never pushes; steel is
// strong and heavy; wood is cheap and snaps first. The stress colour
// scale is shared by the renderer and the HUD load meter.

export const MATERIALS = {
  wood: {
    label: 'Pine beam',
    color: '#c98f4e',
    dark: '#8a5a28',
    width: 7,
    stiffness: 0.9,
    breakStrain: 0.03, // pine snaps first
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
    breakStrain: 0.08, // steel holds a cart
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
    breakStrain: 0.12, // rope stretches far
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
    breakStrain: 0.045, // bamboo bends far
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

export function stressColor(stress, breakStrain) {
  // Colours reach red well before the breaking strain: the display
  // scale is calibrated to the strains this engine actually carries
  // (a few thousandths under load), so a loaded beam reads yellow
  // or orange long before it snaps.
  const ratio = breakStrain > 0 ? stress / (breakStrain * 0.35) : 0;
  if (ratio < 0.35) return '#58b368';
  if (ratio < 0.65) return '#e3c14a';
  if (ratio < 0.9) return '#ef8f2e';
  return '#e5484d';
}

export function stressLabel(stress, breakStrain) {
  const ratio = breakStrain > 0 ? stress / (breakStrain * 0.35) : 0;
  if (ratio < 0.35) return 'calm';
  if (ratio < 0.65) return 'loaded';
  if (ratio < 0.9) return 'strained';
  return 'ABOUT TO SNAP';
}

export function loadPercent(engine) {
  return Math.min(100, Math.round(engine.stats.maxStress * 1000 / 10));
}
