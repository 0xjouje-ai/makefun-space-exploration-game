/* Kestrel — drawing the sector on canvas and syncing the DOM HUD and log. */
import { WORLD, SHIP, PORT, PALETTE } from './config.js';
import { clamp, distance, formatClock } from './random.js';
import { nearPort, nearestPlanetInScanRange, nearestAnomaly } from './world.js';

function hashName(name) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function planetDetail(seed, index, radius) {
  // Deterministic surface marks: a few darker blotches placed by the name hash.
  const marks = [];
  const base = seed * 7.31 + index * 2.17;
  for (let i = 0; i < 5; i += 1) {
    const a = base + i * 1.7;
    marks.push({
      x: Math.cos(a) * radius * 0.45,
      y: Math.sin(a * 1.3) * radius * 0.45,
      r: radius * (0.14 + ((a * 13) % 0.16)),
    });
  }
  return marks;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { w: canvas.width, h: canvas.height };
  const camera = { x: 0, y: 0 };
  return { ctx, view, camera };
}

function cameraFor(state, view) {
  const ship = state.ship;
  const x = clamp(ship.x - view.w / 2, 0, Math.max(0, WORLD.width - view.w));
  const y = clamp(ship.y - view.h / 2, 0, Math.max(0, WORLD.height - view.h));
  return { x, y };
}

/** Draw one frame of the sector. */
export function renderFrame(renderer, state, time) {
  const { ctx, view } = renderer;
  const cam = cameraFor(state, view);
  renderer.camera = cam;

  const bg = ctx.createLinearGradient(0, 0, 0, view.h);
  bg.addColorStop(0, PALETTE.spaceEdge);
  bg.addColorStop(1, PALETTE.space);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, view.w, view.h);

  // Nebula washes, fixed in world space.
  for (const neb of state.nebulas) {
    const sx = neb.x - cam.x;
    const sy = neb.y - cam.y;
    if (sx < -neb.r || sx > view.w + neb.r || sy < -neb.r || sy > view.h + neb.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r);
    const color = neb.hue === 0 ? PALETTE.nebulaA : neb.hue === 1 ? PALETTE.nebulaB : PALETTE.nebulaC;
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - neb.r, sy - neb.r, neb.r * 2, neb.r * 2);
  }

  // Stars with a slow twinkle.
  for (const star of state.stars) {
    const sx = star.x - cam.x;
    const sy = star.y - cam.y;
    if (sx < 0 || sx > view.w || sy < 0 || sy > view.h) continue;
    const alpha = 0.45 + 0.4 * Math.sin(time * 1.4 + star.tw);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = PALETTE.star;
    ctx.beginPath();
    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Faint orbit guides from Port Meridian to each world.
  ctx.strokeStyle = 'rgba(140, 180, 255, 0.10)';
  ctx.lineWidth = 1;
  for (const planet of state.planets) {
    ctx.beginPath();
    ctx.moveTo(PORT.x - cam.x, PORT.y - cam.y);
    ctx.lineTo(planet.x - cam.x, planet.y - cam.y);
    ctx.stroke();
  }

  drawPort(ctx, cam, time);
  for (const planet of state.planets) drawPlanet(ctx, cam, planet, time, state);
  for (const a of state.anomalies) drawAnomaly(ctx, cam, a, time);
  for (const rock of state.asteroids) drawAsteroid(ctx, cam, rock);
  drawBeacon(ctx, cam, state);
  drawShip(ctx, cam, state.ship, time);
  drawMinimap(ctx, view, state);
  drawFlare(ctx, view, state);
}

function drawPort(ctx, cam, time) {
  const sx = PORT.x - cam.x;
  const sy = PORT.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  // Station ring, slowly turning.
  ctx.rotate(time * 0.15);
  ctx.strokeStyle = '#9fd8ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, PORT.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(159, 216, 255, 0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * PORT.radius, Math.sin(a) * PORT.radius);
    ctx.lineTo(Math.cos(a) * (PORT.radius + 12), Math.sin(a) * (PORT.radius + 12));
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#cfe9ff';
  ctx.beginPath();
  ctx.arc(sx, sy, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#123';
  ctx.beginPath();
  ctx.arc(sx, sy, 8, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, sx, sy - PORT.radius - 16, PORT.name, '#cfe9ff');
}

function drawPlanet(ctx, cam, planet, time, state) {
  const sx = planet.x - cam.x;
  const sy = planet.y - cam.y;
  if (sx < -planet.radius - 120 || sx > 1280 + 120 || sy < -planet.radius - 120 || sy > 800 + 120) return;
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(sx, sy, planet.radius * 0.7, sx, sy, planet.radius * 1.5);
  glow.addColorStop(0, planet.color + '44');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - planet.radius * 1.6, sy - planet.radius * 1.6, planet.radius * 3.2, planet.radius * 3.2);

  if (planet.ring) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(232, 200, 140, 0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, planet.radius * 1.7, planet.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = planet.color;
  ctx.beginPath();
  ctx.arc(sx, sy, planet.radius, 0, Math.PI * 2);
  ctx.fill();
  // Surface marks and terminator shading.
  const seed = hashName(planet.name);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (const m of planetDetail(seed, 0, planet.radius)) {
    ctx.beginPath();
    ctx.arc(sx + m.x, sy + m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  const shade = ctx.createLinearGradient(sx - planet.radius, sy - planet.radius, sx + planet.radius, sy + planet.radius);
  shade.addColorStop(0, 'rgba(255,255,255,0.16)');
  shade.addColorStop(0.55, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(sx, sy, planet.radius, 0, Math.PI * 2);
  ctx.fill();

  // Scan ring while scanning; charted tick when done.
  if (state.scanning === planet) {
    ctx.strokeStyle = PALETTE.scan;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius + 16, -Math.PI / 2, -Math.PI / 2 + planet.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
  if (planet.charted) {
    ctx.fillStyle = PALETTE.scan;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓', sx + planet.radius * 0.75, sy - planet.radius * 0.7);
  }
  label(ctx, sx, sy - planet.radius - 16, planet.name, planet.charted ? PALETTE.scan : '#ffffff');
  if (!planet.charted) {
    ctx.fillStyle = 'rgba(223, 232, 255, 0.75)';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`uncharted · +${planet.value} data`, sx, sy + planet.radius + 20);
  }
}

function drawAnomaly(ctx, cam, a, time) {
  if (a.investigated) return;
  const sx = a.x - cam.x;
  const sy = a.y - cam.y;
  const pulse = 1 + 0.18 * Math.sin(time * 3);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#c9a7ff';
  ctx.lineWidth = 2;
  const r = a.radius * pulse;
  ctx.strokeRect(-r / 2, -r / 2, r, r);
  ctx.restore();
  ctx.fillStyle = '#e6d9ff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('?', sx, sy + 6);
  label(ctx, sx, sy - a.radius - 14, a.name, '#d9c8ff');
}

function drawAsteroid(ctx, cam, rock) {
  const sx = rock.x - cam.x;
  const sy = rock.y - cam.y;
  if (sx < -40 || sx > 1320 || sy < -40 || sy > 840) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rock.rot);
  ctx.fillStyle = '#6d7488';
  ctx.beginPath();
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    const r = rock.r * (0.8 + 0.2 * Math.sin(i * 2.7 + rock.r));
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.arc(-rock.r * 0.25, -rock.r * 0.2, rock.r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBeacon(ctx, cam, state) {
  if (!state.beacon) return;
  const ship = state.ship;
  const bx = state.beacon.x - cam.x;
  const by = state.beacon.y - cam.y;
  ctx.strokeStyle = PALETTE.beacon;
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ship.x - cam.x, ship.y - cam.y);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(bx, by, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx - 16, by);
  ctx.lineTo(bx + 16, by);
  ctx.moveTo(bx, by - 16);
  ctx.lineTo(bx, by + 16);
  ctx.stroke();
}

function drawShip(ctx, cam, ship, time) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  // Engine flame while thrusting.
  if (ship.thrusting) {
    const flick = 14 + 6 * Math.sin(time * 40);
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath();
    ctx.moveTo(-6, 10);
    ctx.lineTo(0, 10 + flick);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fill();
  }
  // The Kestrel's silhouette: a swept dart with twin pods.
  ctx.fillStyle = PALETTE.ship;
  ctx.strokeStyle = PALETTE.shipLine;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(9, 10);
  ctx.lineTo(4, 6);
  ctx.lineTo(0, 10);
  ctx.lineTo(-4, 6);
  ctx.lineTo(-9, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7fe3ff';
  ctx.beginPath();
  ctx.arc(0, -4, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMinimap(ctx, view, state) {
  const mw = 190;
  const mh = Math.round((mw * WORLD.height) / WORLD.width);
  const mx = 14;
  const my = view.h - mh - 44;
  const kx = mw / WORLD.width;
  const ky = mh / WORLD.height;
  ctx.fillStyle = 'rgba(8, 14, 34, 0.78)';
  ctx.fillRect(mx - 6, my - 6, mw + 12, mh + 26);
  ctx.strokeStyle = PALETTE.panelLine;
  ctx.strokeRect(mx - 6, my - 6, mw + 12, mh + 26);
  ctx.fillStyle = '#9fd8ff';
  ctx.fillRect(mx + PORT.x * kx - 2, my + PORT.y * ky - 2, 4, 4);
  for (const planet of state.planets) {
    ctx.fillStyle = planet.charted ? PALETTE.scan : planet.color;
    ctx.beginPath();
    ctx.arc(mx + planet.x * kx, my + planet.y * ky, planet.charted ? 3.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const a of state.anomalies) {
    if (a.investigated) continue;
    ctx.fillStyle = '#c9a7ff';
    ctx.fillRect(mx + a.x * kx - 2, my + a.y * ky - 2, 4, 4);
  }
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 2;
  ctx.strokeRect(mx + state.ship.x * kx - 4, my + state.ship.y * ky - 4, 8, 8);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR MAP', mx, my + mh + 12);
}

function drawFlare(ctx, view, state) {
  if (state.flareFlash <= 0) return;
  ctx.fillStyle = `rgba(255, 120, 60, ${0.14 * state.flareFlash})`;
  ctx.fillRect(0, 0, view.w, view.h);
}

function label(ctx, x, y, text, color) {
  ctx.fillStyle = color;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 3;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

/** Sync the DOM HUD: meters, log list, target and action prompts. */
export function syncHud(state, dom) {
  dom.fuelText.textContent = String(Math.floor(state.fuel));
  dom.fuelBar.style.width = `${clamp(state.fuel, 0, 100)}%`;
  dom.fuelBar.style.background = state.fuel < 25 ? '#ff6b5e' : '#7fe3ff';
  dom.hullText.textContent = String(Math.floor(state.hull));
  dom.hullBar.style.width = `${clamp(state.hull, 0, 100)}%`;
  dom.hullBar.style.background = state.hull < 30 ? '#ff6b5e' : '#8dff9e';
  dom.dataText.textContent = String(state.data);
  dom.creditsText.textContent = String(state.credits);
  const charted = state.planets.filter((p) => p.charted).length;
  dom.chartedText.textContent = `${charted} / ${state.planets.length}`;
  dom.solText.textContent = String(state.sol);

  const items = state.log.slice(0, 8).map((entry) => {
    const li = document.createElement('li');
    li.textContent = `[${formatClock(entry.at)}] ${entry.text}`;
    return li;
  });
  dom.logList.replaceChildren(...items);

  const planet = nearestPlanetInScanRange(state);
  const anomaly = nearestAnomaly(state);
  const speed = Math.hypot(state.ship.vx, state.ship.vy);
  let target = 'No target — click a planet to set a course.';
  if (state.targetPlanet) target = `Target: ${state.targetPlanet.name} — ${state.targetPlanet.kind}.`;
  else if (state.beacon) target = 'Beacon set — the Kestrel is steering to it.';
  dom.targetBox.textContent = target;

  let action = '';
  if (state.complete) action = 'Expedition complete — welcome home, Cartographer.';
  else if (state.over) action = state.overKind === 'stranded' ? 'Stranded. Press R to fly again.' : 'The Kestrel is lost. Press R to fly again.';
  else if (planet && speed < 60) action = `Hold SPACE to scan ${planet.name} (${Math.round(planet.scanProgress * 100)}%).`;
  else if (planet) action = `Near ${planet.name} — slow below 60 to scan (now ${Math.round(speed)}).`;
  else if (anomaly) action = `Strange signal: ${anomaly.name}. Press E to investigate (−6 fuel).`;
  else if (nearPort(state)) action = 'Docked at Port Meridian — F: buy fuel · C: sell data.';
  else if (state.fuel < 25) action = '⚠ Fuel low — head for Port Meridian.';
  dom.actionBox.textContent = action;
  dom.status.textContent = `Fuel ${Math.floor(state.fuel)}, hull ${Math.floor(state.hull)}, ${charted} of ${state.planets.length} worlds charted.`;
}
