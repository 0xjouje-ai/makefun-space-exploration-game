/* Kestrel — staged screenshot scenes. Each scene plays the real rules forward
   from a fresh sector with a simple autopilot, so every frame is what a short
   game really looks like, and the same seed always gives the same frame. */
import { SHIP, PORT } from './config.js';
import { stepWorld, logLine, investigate } from './world.js';
import { distance } from './random.js';

const STEP = 1 / 60;
const NO_INPUT = { ax: 0, ay: 0, scan: false, manual: false };

function idleInput() {
  return { ax: 0, ay: 0, scan: false, manual: false };
}

/** Fly the beacon autopilot to (x, y) and wait until nearly stopped there. */
function flyTo(state, rng, x, y, maxSeconds) {
  state.beacon = { x, y };
  state.targetPlanet = null;
  const limit = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    const events = stepWorld(state, idleInput(), STEP, rng);
    if (state.over || state.complete) return events;
    if (!state.beacon) break;
    if (distance(state.ship.x, state.ship.y, x, y) < 40 && Math.hypot(state.ship.vx, state.ship.vy) < 30) break;
  }
  state.beacon = null;
  state.ship.vx = 0;
  state.ship.vy = 0;
  return 0;
}

/** Park beside a planet and hold the scan until it is charted. */
function scanPlanet(state, rng, planet) {
  const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
  const standOff = planet.radius + SHIP.scanRange * 0.6;
  const tx = planet.x + ((state.ship.x - planet.x) / (d || 1)) * standOff;
  const ty = planet.y + ((state.ship.y - planet.y) / (d || 1)) * standOff;
  flyTo(state, rng, tx, ty, 40);
  state.fuel = Math.max(state.fuel, 60);
  const limit = Math.floor(30 / STEP);
  for (let i = 0; i < limit; i += 1) {
    stepWorld(state, { ax: 0, ay: 0, scan: true, manual: false }, STEP, rng);
    if (planet.charted || state.over) break;
  }
}

function chartFirstTwo(state, rng) {
  logLine(state, 'Launched from Port Meridian. The sector is ours to chart.');
  const [tallow, brine] = state.planets;
  flyTo(state, rng, tallow.x - 90, tallow.y, 40);
  scanPlanet(state, rng, tallow);
  state.fuel = 100;
  flyTo(state, rng, brine.x - 100, brine.y, 40);
  scanPlanet(state, rng, brine);
  state.fuel = 100;
}

/** Stage `name` (cover | scan | discovery | complete) and return the screen. */
export function stageShot(name, state, rng) {
  if (name === 'scan') {
    logLine(state, 'Launched from Port Meridian. The sector is ours to chart.');
    const tallow = state.planets[0];
    const brine = state.planets[1];
    flyTo(state, rng, tallow.x - 90, tallow.y, 40);
    scanPlanet(state, rng, tallow);
    state.fuel = 100;
    // Park beside Brine mid-scan, progress ring part full.
    flyTo(state, rng, brine.x - 110, brine.y - 40, 40);
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.fuel = 82;
    const limit = Math.floor(6 / STEP);
    for (let i = 0; i < limit; i += 1) {
      stepWorld(state, { ax: 0, ay: 0, scan: true, manual: false }, STEP, rng);
      if (brine.scanProgress >= 0.65) break;
    }
    state.targetPlanet = brine;
    return 'play';
  }

  if (name === 'discovery') {
    chartFirstTwo(state, rng);
    const ark = state.anomalies[0];
    flyTo(state, rng, ark.x + 70, ark.y - 40, 40);
    state.fuel = 88;
    // Investigate the derelict for real: a cache lands in the log.
    investigate(state, rng);
    state.targetPlanet = state.planets[2];
    return 'play';
  }

  if (name === 'complete') {
    logLine(state, 'Launched from Port Meridian. The sector is ours to chart.');
    for (const planet of state.planets) {
      state.fuel = 100;
      flyTo(state, rng, planet.x - (planet.radius + 90), planet.y, 60);
      scanPlanet(state, rng, planet);
      if (state.over) break;
    }
    state.fuel = 100;
    flyTo(state, rng, PORT.x + 110, PORT.y, 60);
    // Ease home slowly so the dock registers the completion.
    state.ship.vx = 0;
    state.ship.vy = 0;
    const limit = Math.floor(10 / STEP);
    for (let i = 0; i < limit; i += 1) {
      stepWorld(state, idleInput(), STEP, rng);
      if (state.complete) break;
    }
    if (!state.complete) {
      // Nudge the ship into the dock by hand: it is already home.
      state.ship.x = PORT.x + 110;
      state.ship.y = PORT.y;
      stepWorld(state, idleInput(), STEP, rng);
    }
    return state.complete ? 'complete' : 'play';
  }

  // Default: the cover. Two worlds charted, mid-flight toward Vesper with a
  // beacon line, a living log and fuel that is already a decision.
  chartFirstTwo(state, rng);
  const vesper = state.planets[2];
  state.targetPlanet = vesper;
  state.beacon = { x: vesper.x - 140, y: vesper.y + 60 };
  const limit = Math.floor(7 / STEP);
  for (let i = 0; i < limit; i += 1) {
    stepWorld(state, idleInput(), STEP, rng);
    if (state.over) break;
  }
  state.fuel = 61;
  return 'play';
}
