// Keyboard and mouse intent, read once a frame. The world never sees keys directly:
// every frame it gets one plain input object { thrust, turn, brake, scan, harvest,
// mouse } so the screenshot autopilot can drive the same world with the same shape.
//
// Keys: W / Up thrust, A D / Left Right turn, S / Down retro-brake, E scan,
// hold Space harvest beam, P pause, M mute. Mouse: hold the left button to steer
// and thrust toward the cursor.
//
// Shape of the module: raw DOM events are translated at the edge into held logical
// actions plus a queue of one-shot action flags. `read()` samples the held set;
// `takeActions()` drains the queue. Nothing else in the game touches the DOM.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

/** Logical actions, each driven by one or more physical key codes. */
const BINDINGS = {
  thrust: ['KeyW', 'ArrowUp'],
  turnLeft: ['KeyA', 'ArrowLeft'],
  turnRight: ['KeyD', 'ArrowRight'],
  brake: ['KeyS', 'ArrowDown'],
  scan: ['KeyE'],
  harvest: ['Space'],
};

/** One-shot actions fired by a key press (not a hold), with the codes that fire them. */
const PRESS_ACTIONS = [
  { codes: ['Space', 'Enter'], flag: ACTION_CONFIRM },
  { codes: ['KeyP', 'Escape'], flag: ACTION_PAUSE },
  { codes: ['KeyM'], flag: ACTION_MUTE },
];

/** Keys whose browser default (page scroll) would fight the game. */
const SWALLOWED = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/** Fresh input state for one canvas. */
export function createInput(canvas) {
  const heldCodes = new Set();
  const pointer = { x: 0, y: 0, down: false };
  const queued = [];

  function press(event) {
    if (event.repeat) return;
    heldCodes.add(event.code);
    for (const action of PRESS_ACTIONS) {
      if (action.codes.includes(event.code)) queued.push(action.flag);
    }
    if (SWALLOWED.includes(event.code)) event.preventDefault();
  }

  function release(event) {
    heldCodes.delete(event.code);
  }

  function trackPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  }

  /** Wire the DOM edge: keys feed the held set and the action queue, the pointer feeds the mouse. */
  function attach() {
    window.addEventListener('keydown', press);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', () => heldCodes.clear());

    canvas.addEventListener('mousemove', trackPointer);
    canvas.addEventListener('mousedown', (event) => {
      trackPointer(event);
      if (event.button === 0) pointer.down = true;
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) pointer.down = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  attach();

  function isHeld(action) {
    return BINDINGS[action].some((code) => heldCodes.has(code));
  }

  /** A -1 / 0 / +1 axis from a pair of opposing held actions. */
  function axis(negative, positive) {
    return (isHeld(negative) ? -1 : 0) + (isHeld(positive) ? 1 : 0);
  }

  /** The input object for this frame; mouse is in canvas pixels. */
  function read() {
    return {
      thrust: isHeld('thrust') || pointer.down,
      turn: axis('turnLeft', 'turnRight'),
      brake: isHeld('brake'),
      scan: isHeld('scan'),
      harvest: isHeld('harvest'),
      mouse: { x: pointer.x, y: pointer.y, down: pointer.down },
    };
  }

  /** One-shot actions (confirm / pause / mute) since the last call; clears them. */
  function takeActions() {
    let taken = 0;
    while (queued.length > 0) taken |= queued.shift();
    return taken;
  }

  return { read, takeActions };
}
