/* Kestrel — the sector itself: generation, flight physics, scanning,
   anomalies, docking, solar flares and the ship's log. No DOM here. */
import { WORLD, SHIP, START, ECONOMY, PLANETS, PORT, ANOMALIES, ASTEROID_COUNT, STAR_COUNT, FLARE_EVERY_SECONDS } from './config.js';
import { mulberry32, range, clamp, distance } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_SCANNED = 1;
export const EVENT_DISCOVERY = 2;
export const EVENT_HIT = 4;
export const EVENT_FLARE = 8;
export const EVENT_STRANDED = 16;
export const EVENT_WRECKED = 32;
export const EVENT_COMPLETE = 64;

const SCAN_SLOW_SPEED = 60;
const ANOMALY_RANGE = 120;

/** Build a fresh sector from the fixed seed. */
export function createWorld() {
  const rng = mulberry32(WORLD.seed);
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i += 1) {
    stars.push({ x: rng() * WORLD.width, y: rng() * WORLD.height, r: range(rng, 0.6, 2.2), tw: range(rng, 0, Math.PI * 2) });
  }
  const nebulas = [];
  for (let i = 0; i < 9; i += 1) {
    nebulas.push({ x: rng() * WORLD.width, y: rng() * WORLD.height, r: range(rng, 260, 520), hue: i % 3 });
  }
  const asteroids = [];
  for (let i = 0; i < ASTEROID_COUNT; i += 1) {
    // A loose belt arcing between the middle worlds and the far ones.
    const t = rng();
    const x = 2300 + t * 1400 + range(rng, -160, 160);
    const y = 1200 + t * 900 + range(rng, -420, 420);
    asteroids.push({ x, y, r: range(rng, 10, 26), rot: range(rng, 0, Math.PI * 2), spin: range(rng, -0.4, 0.4) });
  }
  const planets = PLANETS.map((p) => ({ ...p, charted: false, scanProgress: 0 }));
  const anomalies = ANOMALIES.map((a) => ({ ...a, investigated: false, outcome: null }));
  return {
    time: 0,
    sol: 1,
    ship: { x: PORT.x + 110, y: PORT.y, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false },
    fuel: START.fuel,
    hull: START.hull,
    credits: START.credits,
    data: START.data,
    planets,
    anomalies,
    asteroids,
    stars,
    nebulas,
    beacon: null,
    targetPlanet: null,
    scanning: null,
    log: [],
    flareTimer: FLARE_EVERY_SECONDS,
    flareFlash: 0,
    invuln: 0,
    over: false,
    overKind: null,
    complete: false,
  };
}

/** Append a line to the ship's log, newest first, capped at 40. */
export function logLine(state, text) {
  state.log.unshift({ at: state.time, text });
  if (state.log.length > 40) state.log.length = 40;
}

function chartedCount(state) {
  return state.planets.filter((p) => p.charted).length;
}

export function nearPort(state) {
  return distance(state.ship.x, state.ship.y, PORT.x, PORT.y) < PORT.radius + SHIP.dockRange;
}

export function nearestPlanetInScanRange(state) {
  for (const planet of state.planets) {
    if (planet.charted) continue;
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
    if (d < planet.radius + SHIP.scanRange) return planet;
  }
  return null;
}

export function nearestAnomaly(state) {
  for (const a of state.anomalies) {
    if (a.investigated) continue;
    if (distance(state.ship.x, state.ship.y, a.x, a.y) < ANOMALY_RANGE) return a;
  }
  return null;
}

/** Buy fuel at Port Meridian: 1 credit buys 2 fuel, up to a full tank. */
export function buyFuel(state) {
  if (!nearPort(state)) return 'Too far from Port Meridian to refuel.';
  if (state.fuel >= 100) return 'Tanks already full.';
  const room = Math.floor(100 - state.fuel);
  const affordable = Math.min(state.credits * ECONOMY.fuelPerCredit, room);
  if (affordable <= 0) return 'No credits left for fuel. Sell survey data first (C).';
  const spent = Math.ceil(affordable / ECONOMY.fuelPerCredit);
  state.credits -= spent;
  state.fuel = Math.min(100, state.fuel + affordable);
  logLine(state, `Bought ${affordable} fuel at Port Meridian for ${spent} credits.`);
  return `Refuelled +${affordable}. Tanks at ${Math.floor(state.fuel)}.`;
}

/** Sell charted survey data at Port Meridian, 1 data = 1 credit. */
export function sellData(state) {
  if (!nearPort(state)) return 'Too far from Port Meridian to sell data.';
  if (state.data <= 0) return 'No survey data to sell. Scan a planet first.';
  const earned = state.data * ECONOMY.dataPricePerUnit;
  state.credits += earned;
  logLine(state, `Sold ${state.data} survey data at Port Meridian for ${earned} credits.`);
  state.data = 0;
  return `Sold survey data for +${earned} credits.`;
}

/** Investigate a nearby anomaly. Costs fuel; the outcome changes the next move. */
export function investigate(state, rng) {
  const a = nearestAnomaly(state);
  if (!a) return 'No anomaly in range. Fly closer to a strange signal.';
  if (state.fuel < ECONOMY.anomalyCostFuel) return 'Not enough fuel to run the investigation sweep.';
  state.fuel -= ECONOMY.anomalyCostFuel;
  a.investigated = true;
  const roll = rng();
  if (a.id === 'derelict') {
    a.outcome = 'cache';
    state.data += 14;
    state.credits += 8;
    logLine(state, 'Derelict Ark: found a sealed survey cache — +14 data, +8 credits.');
    return 'Derelict Ark: a sealed survey cache! +14 data, +8 credits.';
  }
  if (a.id === 'signal') {
    if (roll < 0.5) {
      a.outcome = 'cache';
      state.data += 20;
      logLine(state, 'The Choir Signal answered in numbers — a star chart worth +20 data.');
      return 'The Choir Signal answered in numbers. +20 data.';
    }
    a.outcome = 'flare';
    state.hull = Math.max(0, state.hull - 12);
    logLine(state, 'The Choir Signal screamed back — feedback surge, hull −12.');
    return 'The signal screamed back. Hull −12.';
  }
  if (roll < 0.6) {
    a.outcome = 'cache';
    state.credits += 18;
    logLine(state, 'Crystal Field: cut a shard loose — +18 credits of xenocrystal.');
    return 'Crystal Field: a xenocrystal shard. +18 credits.';
  }
  a.outcome = 'quiet';
  logLine(state, 'Crystal Field: beautiful, silent, empty. Nothing to take.');
  return 'Crystal Field: beautiful, silent, empty.';
}

/** One fixed simulation step. `input` is {ax, ay, scan, beacon}. Returns event flags. */
export function stepWorld(state, input, dt, rng) {
  if (state.over || state.complete) return EVENT_NONE;
  let events = EVENT_NONE;
  state.time += dt;
  state.sol = 1 + Math.floor(state.time / 120);
  if (state.flareFlash > 0) state.flareFlash = Math.max(0, state.flareFlash - dt);
  if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);

  const ship = state.ship;
  let ax = input.ax;
  let ay = input.ay;

  // Mouse beacon: steer toward it, braking as we arrive.
  if (state.beacon && !input.manual) {
    const dx = state.beacon.x - ship.x;
    const dy = state.beacon.y - ship.y;
    const d = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (d < 30 && speed < 25) {
      state.beacon = null;
    } else {
      // Cruise-and-coast: accelerate to the wanted cruise speed, then drift
      // for free (thrust burns fuel, drift does not), braking only when the
      // ship is badly overshooting. The autopilot steers around rocks too: a
      // nearby asteroid pushes the desired velocity away from itself.
      const want = Math.min(SHIP.maxSpeed, d * 0.9);
      let tx = (dx / (d || 1)) * want;
      let ty = (dy / (d || 1)) * want;
      for (const rock of state.asteroids) {
        const rd = distance(ship.x, ship.y, rock.x, rock.y);
        const avoid = rock.r + 160;
        if (rd < avoid && rd > 0.01) {
          const push = ((avoid - rd) / avoid) * 320;
          tx += ((ship.x - rock.x) / rd) * push;
          ty += ((ship.y - rock.y) / rd) * push;
        }
      }
      const wantSpeed = Math.hypot(tx, ty);
      const speedNow = Math.hypot(ship.vx, ship.vy);
      const ex = tx - ship.vx;
      const ey = ty - ship.vy;
      const errLen = Math.hypot(ex, ey);
      const dot = speedNow > 1 && wantSpeed > 1 ? (ship.vx * tx + ship.vy * ty) / (speedNow * wantSpeed) : 1;
      if (errLen > 1 && (speedNow < 0.8 * wantSpeed || dot < 0.64)) {
        ax = clamp(ex / SHIP.accel, -1, 1);
        ay = clamp(ey / SHIP.accel, -1, 1);
      } else if (speedNow > 1.3 * wantSpeed && wantSpeed > 1) {
        ax = clamp(-ship.vx / SHIP.accel, -1, 1);
        ay = clamp(-ship.vy / SHIP.accel, -1, 1);
      } else {
        ax = 0;
        ay = 0;
      }
    }
  }

  const thrusting = (ax !== 0 || ay !== 0) && state.fuel > 0;
  if (thrusting) {
    const len = Math.hypot(ax, ay) || 1;
    ship.vx += (ax / len) * SHIP.accel * dt;
    ship.vy += (ay / len) * SHIP.accel * dt;
    state.fuel = Math.max(0, state.fuel - SHIP.thrustFuelPerSecond * dt);
    ship.angle = Math.atan2(ship.vy, ship.vx);
  }
  // Drag and drift: velocity decays slowly, so the ship keeps gliding.
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x = clamp(ship.x + ship.vx * dt, 20, WORLD.width - 20);
  ship.y = clamp(ship.y + ship.vy * dt, 20, WORLD.height - 20);
  ship.thrusting = thrusting;

  // Scanning: hold Space, slow and close to an uncharted planet.
  const planet = nearestPlanetInScanRange(state);
  state.scanning = null;
  if (input.scan && planet && speed < SCAN_SLOW_SPEED && state.fuel > 0) {
    planet.scanProgress += dt / SHIP.scanSeconds;
    state.fuel = Math.max(0, state.fuel - SHIP.scanFuelPerSecond * dt);
    state.scanning = planet;
    if (planet.scanProgress >= 1) {
      planet.charted = true;
      planet.scanProgress = 0;
      state.data += planet.value;
      logLine(state, `Charted ${planet.name} (${planet.kind}) — +${planet.value} survey data. ${planet.blurb}`);
      events |= EVENT_SCANNED;
      if (chartedCount(state) === state.planets.length) {
        logLine(state, 'All six worlds charted. Bring the Kestrel home to Port Meridian.');
      }
    }
  } else if (planet) {
    planet.scanProgress = Math.max(0, planet.scanProgress - dt * 0.1);
  }

  // Asteroids: a bump costs hull and bounces the ship away. After a hit the
  // shields stay up briefly, so one rock cannot chew the hull in a second.
  for (const rock of state.asteroids) {
    rock.rot += rock.spin * dt;
    if (state.invuln > 0) continue;
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.r + SHIP.radius) {
      const push = (rock.r + SHIP.radius - d) || 1;
      const nx = (ship.x - rock.x) / (d || 1);
      const ny = (ship.y - rock.y) / (d || 1);
      ship.x += nx * push;
      ship.y += ny * push;
      ship.vx = nx * 120 + ship.vx * 0.3;
      ship.vy = ny * 120 + ship.vy * 0.3;
      state.hull = Math.max(0, state.hull - ECONOMY.asteroidHullDamage);
      state.invuln = 1.5;
      logLine(state, `Asteroid strike on the hull — hull ${Math.floor(state.hull)}.`);
      events |= EVENT_HIT;
      break;
    }
  }

  // Solar flares: a warning wave every 75 seconds, unless sheltered near a planet.
  state.flareTimer -= dt;
  if (state.flareTimer <= 0) {
    state.flareTimer = FLARE_EVERY_SECONDS;
    const sheltered = state.planets.some((p) => distance(ship.x, ship.y, p.x, p.y) < p.radius + 220) || nearPort(state);
    if (!sheltered) {
      state.fuel = Math.max(0, state.fuel - ECONOMY.flareFuelLoss);
      state.flareFlash = 1.2;
      ship.vx += range(rng, -40, 40);
      ship.vy += range(rng, -40, 40);
      logLine(state, 'Solar flare washed over the sector — shields held, fuel −3.');
      events |= EVENT_FLARE;
    } else {
      logLine(state, 'Solar flare passed. The planet’s shadow kept the Kestrel safe.');
    }
  }

  // Stranded: no fuel, barely moving, far from port.
  if (state.fuel <= 0 && speed < 8 && !nearPort(state)) {
    state.over = true;
    state.overKind = 'stranded';
    logLine(state, 'Tanks dry, adrift between the stars. The Kestrel will not be coming home.');
    events |= EVENT_STRANDED;
  }
  // Wrecked: hull gone.
  if (state.hull <= 0) {
    state.over = true;
    state.overKind = 'wrecked';
    logLine(state, 'Hull failure. The Kestrel breaks apart among the stars.');
    events |= EVENT_WRECKED;
  }
  // Complete: every world charted and the ship is home.
  if (chartedCount(state) === state.planets.length && nearPort(state) && speed < 60) {
    state.complete = true;
    logLine(state, 'Docked at Port Meridian. The sector is charted — expedition complete.');
    events |= EVENT_COMPLETE;
  }
  return events;
}

/** Summary numbers for the end screen. */
export function expeditionSummary(state) {
  return {
    charted: chartedCount(state),
    total: state.planets.length,
    data: state.data,
    credits: state.credits,
    fuel: Math.floor(state.fuel),
    hull: Math.floor(state.hull),
    time: state.time,
    anomalies: state.anomalies.filter((a) => a.investigated).length,
  };
}
