// Starlight Survey — keyboard and mouse input.
//
// One job: watch the keyboard and the pointer and answer two questions
// each frame — what is held down right now, and what was just pressed.
// The game loop clears the just-pressed set at the end of every frame.

/** Keys the game treats as its own, so the page never scrolls on them. */
const GAME_KEYS = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyM',
]);

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, worldX: 0, worldY: 0 };
  let attached = false;

  function onKeyDown(event) {
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    down.add(event.code);
  }

  function onKeyUp(event) {
    down.delete(event.code);
  }

  function onBlur() {
    down.clear();
    mouse.down = false;
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    mouse.down = true;
  }

  function onMouseUp() {
    mouse.down = false;
  }

  function attach() {
    if (attached) return;
    attached = true;
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
  }

  return {
    mouse,
    attach,
    /** True while the physical key is held. */
    held(code) {
      return down.has(code);
    },
    /** True only on the frame the key went down; consumed by endFrame. */
    wasPressed(code) {
      return pressed.has(code);
    },
    /** True while any of the codes is held. */
    anyHeld(codes) {
      return codes.some((code) => down.has(code));
    },
    /** Clear the just-pressed set; call once per frame, after the update. */
    endFrame() {
      pressed.clear();
    },
  };
}
