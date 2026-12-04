/* Kestrel — the game loop: screens, input wiring, sounds, toasts, and the
   staged screenshot mode (?shot=cover|scan|discovery|complete). */
import { WORLD, SHIP, PORT } from './config.js';
import { createWorld, stepWorld, logLine, buyFuel, sellData, investigate, expeditionSummary, nearPort, EVENT_SCANNED, EVENT_DISCOVERY, EVENT_HIT, EVENT_FLARE, EVENT_COMPLETE } from './world.js';
import { mulberry32, distance, formatClock } from './random.js';
import { createInput, thrustFromKeys } from './input.js';
import { createRenderer, renderFrame, syncHud } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const canvas = document.getElementById('sky');
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

const dom = {
  fuelText: document.getElementById('fuelText'),
  fuelBar: document.getElementById('fuelBar'),
  hullText: document.getElementById('hullText'),
  hullBar: document.getElementById('hullBar'),
  dataText: document.getElementById('dataText'),
  creditsText: document.getElementById('creditsText'),
  chartedText: document.getElementById('chartedText'),
  solText: document.getElementById('solText'),
  logList: document.getElementById('logList'),
  targetBox: document.getElementById('targetBox'),
  actionBox: document.getElementById('actionBox'),
  status: document.getElementById('status'),
  toast: document.getElementById('toast'),
  titleScreen: document.getElementById('titleScreen'),
  endScreen: document.getElementById('endScreen'),
  endKicker: document.getElementById('endKicker'),
  endTitle: document.getElementById('endTitle'),
  endStory: document.getElementById('endStory'),
  endStats: document.getElementById('endStats'),
};

let state = createWorld();
let rng = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
let screen = 'title'; // title | play | over | complete
let paused = false;
let scanTickTimer = 0;
let toastTimer = 0;

function showToast(text) {
  dom.toast.textContent = text;
  dom.toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => dom.toast.classList.remove('show'), 3200);
}

function showEnd(kind) {
  const summary = expeditionSummary(state);
  const stats = [
    ['Worlds charted', `${summary.charted} / ${summary.total}`],
    ['Survey data', String(summary.data)],
    ['Credits', String(summary.credits)],
    ['Anomalies investigated', String(summary.anomalies)],
    ['Fuel left', String(summary.fuel)],
    ['Hull left', String(summary.hull)],
    ['Mission time', formatClock(summary.time)],
  ];
  dom.endStats.replaceChildren(...stats.flatMap(([k, v]) => {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    return [dt, dd];
  }));
  if (kind === 'complete') {
    dom.endKicker.textContent = 'EXPEDITION COMPLETE';
    dom.endTitle.textContent = 'Sector Charted';
    dom.endStory.textContent = 'All six worlds of Sector LYRA-9 now carry the Kestrel’s name in their charts, and the ship is home at Port Meridian. The cartographers’ guild will be reading your log for years.';
  } else if (kind === 'stranded') {
    dom.endKicker.textContent = 'EXPEDITION LOST';
    dom.endTitle.textContent = 'Adrift';
    dom.endStory.textContent = 'The tanks ran dry between the stars. The Kestrel drifts on, a quiet footnote in someone else’s log. Next time, burn less — drift more.';
  } else {
    dom.endKicker.textContent = 'EXPEDITION LOST';
    dom.endTitle.textContent = 'Hull Failure';
    dom.endStory.textContent = 'The Kestrel came apart among the rocks. The charts you made survive — the ship does not. Next time, give the asteroid belt a wider berth.';
  }
  dom.endScreen.classList.remove('hidden');
}

function restart() {
  state = createWorld();
  rng = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
  paused = false;
  screen = 'play';
  dom.titleScreen.classList.add('hidden');
  dom.endScreen.classList.add('hidden');
  logLine(state, 'Launched from Port Meridian. The sector is ours to chart.');
  showToast('Launched. Chart all six worlds, then come home.');
  renderFrame(renderer, state, state.time);
  syncHud(state, dom);
}

function launch() {
  if (screen !== 'title') return;
  restart();
}

document.getElementById('launchButton').addEventListener('click', launch);
document.getElementById('againButton').addEventListener('click', restart);
input.onLaunch = launch;
input.onRestart = () => {
  if (screen === 'over' || screen === 'complete') restart();
};

input.onAction = (name) => {
  if (screen !== 'play' || paused) return;
  if (name === 'investigate') {
    const message = investigate(state, rng);
    showToast(message);
    if (state.anomalies.some((a) => a.investigated && a.outcome === 'cache')) audio.discovery();
  } else if (name === 'fuel') {
    showToast(buyFuel(state));
    audio.click();
  } else if (name === 'sell') {
    showToast(sellData(state));
    audio.click();
  } else if (name === 'pause') {
    paused = !paused;
    showToast(paused ? 'Paused. Press P to resume.' : 'Resumed.');
  } else if (name === 'mute') {
    showToast(audio.toggleMute() ? 'Sound muted.' : 'Sound on.');
  }
};

/* Click: set a nav beacon. Clicking a planet targets it; clicking the port
   sets a course home. The ship steers itself there, burning fuel as it goes. */
canvas.addEventListener('pointerdown', () => {
  if (screen !== 'play' || paused) return;
  const click = input.mouseWorld;
  if (!click) return;
  const cam = renderer.camera;
  const wx = click.x + cam.x;
  const wy = click.y + cam.y;
  audio.click();
  let best = null;
  let bestD = Infinity;
  for (const planet of state.planets) {
    const d = distance(wx, wy, planet.x, planet.y);
    if (d < planet.radius + 30 && d < bestD) {
      best = planet;
      bestD = d;
    }
  }
  if (best) {
    state.targetPlanet = best;
    const d = distance(state.ship.x, state.ship.y, best.x, best.y) || 1;
    const standOff = best.radius + SHIP.scanRange * 0.6;
    state.beacon = {
      x: best.x + ((state.ship.x - best.x) / d) * standOff,
      y: best.y + ((state.ship.y - best.y) / d) * standOff,
    };
    showToast(`Course set for ${best.name} — ${best.kind}.`);
    return;
  }
  if (distance(wx, wy, PORT.x, PORT.y) < PORT.radius + 40) {
    state.targetPlanet = null;
    state.beacon = { x: PORT.x + 110, y: PORT.y };
    showToast('Course set for Port Meridian.');
    return;
  }
  state.targetPlanet = null;
  state.beacon = { x: Math.max(20, Math.min(WORLD.width - 20, wx)), y: Math.max(20, Math.min(WORLD.height - 20, wy)) };
});

/* The live loop: fixed steps, then one render. */
let last = 0;
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (screen !== 'play') return;
  if (!last) last = now;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  if (paused) {
    renderFrame(renderer, state, state.time);
    return;
  }
  accumulator += dt;
  while (accumulator >= STEP) {
    accumulator -= STEP;
    const thrust = thrustFromKeys(input.keys);
    const events = stepWorld(state, { ax: thrust.ax, ay: thrust.ay, scan: input.scanHeld, manual: thrust.manual }, STEP, rng);
    if (events & EVENT_SCANNED) audio.scanned();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_FLARE) audio.flare();
    if (events & EVENT_COMPLETE) {
      audio.complete();
      screen = 'complete';
      showEnd('complete');
    } else if (state.over) {
      screen = 'over';
      showEnd(state.overKind);
    }
    if (state.scanning) {
      scanTickTimer += STEP;
      if (scanTickTimer > 0.5) {
        scanTickTimer = 0;
        audio.scanTick();
      }
    }
    if (screen !== 'play') break;
  }
  renderFrame(renderer, state, state.time);
  syncHud(state, dom);
}

/* Screenshot mode: stage a real scene once and hold the frame. */
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) {
  const shotRng = mulberry32(WORLD.seed);
  const staged = stageShot(shot, state, shotRng);
  screen = staged === 'complete' ? 'complete' : 'play';
  dom.titleScreen.classList.add('hidden');
  if (staged === 'complete') showEnd('complete');
  renderFrame(renderer, state, state.time);
  syncHud(state, dom);
  document.title = `Kestrel — ${shot}`;
} else {
  logLine(state, 'Launched from Port Meridian. The sector is ours to chart.');
  renderFrame(renderer, state, state.time);
  syncHud(state, dom);
  requestAnimationFrame(frame);
}
