/* Kestrel — sector constants, world names and the fiction's palette. */
export const WORLD = {
  width: 4200,
  height: 3000,
  seed: 20261204,
};

export const SHIP = {
  accel: 260,
  maxSpeed: 340,
  drag: 0.35,
  radius: 14,
  thrustFuelPerSecond: 7,
  scanFuelPerSecond: 1.5,
  scanRange: 150,
  scanSeconds: 4,
  dockRange: 130,
};

export const START = {
  fuel: 100,
  hull: 100,
  credits: 40,
  data: 0,
};

export const ECONOMY = {
  fuelPricePerUnit: 1, // 1 credit buys 2 fuel
  fuelPerCredit: 2,
  dataPricePerUnit: 1, // 1 data sells for 1 credit
  anomalyCostFuel: 6,
  asteroidHullDamage: 10,
  flareFuelLoss: 3,
};

/* The six worlds, near to far from Port Meridian. Value grows with distance:
   the map rewards going further. */
export const PLANETS = [
  { id: 'tallow', name: 'Tallow', kind: 'Rocky ember world', x: 1150, y: 1050, radius: 46, color: '#c96f3f', ring: false, value: 12, blurb: 'Basalt plains under a thin orange haze.' },
  { id: 'brine', name: 'Brine', kind: 'Ocean world', x: 1750, y: 1750, radius: 58, color: '#3f8fd2', ring: false, value: 18, blurb: 'One endless sea, no land at all.' },
  { id: 'vesper', name: 'Vesper', kind: 'Dune world', x: 2350, y: 800, radius: 52, color: '#d8b25e', ring: false, value: 24, blurb: 'Glass dunes sing when the wind rises.' },
  { id: 'ilya', name: 'Ilya', kind: 'Ice world', x: 2900, y: 1900, radius: 62, color: '#bfe3ea', ring: true, value: 32, blurb: 'Frozen methane seas, blue as a held breath.' },
  { id: 'embermaw', name: 'Embermaw', kind: 'Volcanic world', x: 3450, y: 1000, radius: 56, color: '#d94f2b', ring: false, value: 40, blurb: 'Rivers of lava draw the map as they cool.' },
  { id: 'halo', name: 'Halo', kind: 'Ringed gas giant', x: 3750, y: 2200, radius: 96, color: '#e8a34c', ring: true, value: 55, blurb: 'A giant wearing a crown of ice and stone.' },
];

export const PORT = { name: 'Port Meridian', x: 620, y: 1500, radius: 60 };

/* Three strange signals between the worlds. Investigating one costs fuel and
   always changes the next move: a cache, a flare, or a quiet dead end. */
export const ANOMALIES = [
  { id: 'derelict', name: 'Derelict Ark', x: 2050, y: 1350, radius: 26 },
  { id: 'signal', name: 'The Choir Signal', x: 3100, y: 1450, radius: 26 },
  { id: 'crystals', name: 'Crystal Field', x: 2650, y: 2350, radius: 26 },
];

export const ASTEROID_COUNT = 46;
export const STAR_COUNT = 420;
export const FLARE_EVERY_SECONDS = 75;

export const PALETTE = {
  space: '#070b1a',
  spaceEdge: '#0d1530',
  star: '#e8ecff',
  nebulaA: 'rgba(88, 60, 160, 0.16)',
  nebulaB: 'rgba(30, 120, 140, 0.14)',
  nebulaC: 'rgba(190, 90, 60, 0.10)',
  ship: '#ffd76a',
  shipLine: '#fff3c4',
  beacon: '#7fe3ff',
  scan: '#8dff9e',
  danger: '#ff6b5e',
  panel: 'rgba(8, 14, 34, 0.82)',
  panelLine: 'rgba(140, 180, 255, 0.35)',
  text: '#dfe8ff',
  dim: '#93a5cf',
};
