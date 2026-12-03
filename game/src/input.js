// Keyboard and mouse intent, read once a frame. The world never sees keys directly:
// every frame it gets one plain input object { thrust, turn, brake, scan, harvest,
// mouse } so the screenshot autopilot can drive the same world with the same shape.
//
// Keys: W / Up thrust, A D / Left Right turn, S / Down retro-brake, E scan,
// hold Space harvest beam, P pause, M mute. Mouse: hold the left button to steer
// and thrust toward the cursor.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

/** Fresh input state for one canvas. */
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false };
  let actions = 0;

  function keyOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(keyOf(event));
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(keyOf(event)));
  window.addEventListener('blur', () => keys.clear());

  function track(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }
  canvas.addEventListener('mousemove', track);
  canvas.addEventListener('mousedown', (event) => {
    track(event);
    if (event.button === 0) mouse.down = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function held(...codes) {
    return codes.some((code) => keys.has(code));
  }

  /** The input object for this frame; mouse is in canvas pixels. */
  function read() {
    const turn = (held('KeyA', 'ArrowLeft') ? -1 : 0) + (held('KeyD', 'ArrowRight') ? 1 : 0);
    return {
      thrust: held('KeyW', 'ArrowUp') || mouse.down,
      turn,
      brake: held('KeyS', 'ArrowDown'),
      scan: held('KeyE'),
      harvest: held('Space'),
      mouse: { x: mouse.x, y: mouse.y, down: mouse.down },
    };
  }

  /** One-shot actions (confirm / pause / mute) since the last call; clears them. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { read, takeActions };
}
