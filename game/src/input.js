/* Kestrel — keyboard and mouse input: thrust keys, scan, actions, and the
   click-to-set-a-nav-beacon pointer. */
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    scanHeld: false,
    mouseWorld: null,
    onAction: null, // (name) => void — 'investigate' | 'fuel' | 'sell' | 'pause' | 'mute'
    onLaunch: null,
    onRestart: null,
  };

  const KEY_ACTIONS = {
    KeyE: 'investigate',
    KeyF: 'fuel',
    KeyC: 'sell',
    KeyP: 'pause',
    KeyM: 'mute',
  };

  function isTypingTarget(event) {
    return event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA');
  }

  window.addEventListener('keydown', (event) => {
    if (isTypingTarget(event)) return;
    if (event.code === 'Space') {
      input.scanHeld = true;
      event.preventDefault();
    }
    if (event.code === 'Enter' && input.onLaunch) input.onLaunch();
    if (event.code === 'KeyR' && input.onRestart) input.onRestart();
    const action = KEY_ACTIONS[event.code];
    if (action && input.onAction && !event.repeat) input.onAction(action);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') input.scanHeld = false;
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    input.scanHeld = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseWorld = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      clientX: event.clientX,
      clientY: event.clientY,
    };
  });

  return input;
}

/** Thrust vector from the held keys, -1..1 on each axis. */
export function thrustFromKeys(keys) {
  let ax = 0;
  let ay = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ax -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ax += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) ay -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) ay += 1;
  return { ax, ay, manual: ax !== 0 || ay !== 0 };
}
