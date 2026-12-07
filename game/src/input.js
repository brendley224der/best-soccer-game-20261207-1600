// Keyboard and mouse input: one shared state object the game reads each tick.
// One job: track keys, pointer position and clicks; nothing else reads the DOM.

export function createInput(canvas) {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    shootHeld: false,
    shootPressed: false, // consumed by the game on use
    passPressed: false, // consumed by the game on use
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    anyKeyPressed: false, // consumed by the title screen
    // Test hooks: the self-test drives these directly instead of real events.
    testMove: null,
    testAim: null,
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
    Space: 'shootHeld',
  };

  function onKeyDown(event) {
    const field = KEYMAP[event.code];
    if (field) {
      input[field] = true;
      if (event.code === 'Space') event.preventDefault();
    }
    input.anyKeyPressed = true;
    if (event.code === 'KeyJ' || event.code === 'KeyX') input.passPressed = true;
    if (event.code === 'KeyK') input.shootPressed = true;
  }

  function onKeyUp(event) {
    const field = KEYMAP[event.code];
    if (field) input[field] = false;
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  }

  function onPointerDown(event) {
    onPointerMove(event);
    input.mouseDown = true;
    // Left click passes; holding the right button charges a shot.
    if (event.button === 0) input.passPressed = true;
    if (event.button === 2) input.shootHeld = true;
  }

  function onPointerUp(event) {
    input.mouseDown = false;
    if (event.button === 2) input.shootHeld = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  // Movement vector for this tick, from keys or the self-test hook.
  input.moveVector = function moveVector() {
    if (input.testMove) return input.testMove;
    let x = 0;
    let y = 0;
    if (input.left) x -= 1;
    if (input.right) x += 1;
    if (input.up) y -= 1;
    if (input.down) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  };

  // Aim point for this tick: the mouse, or the self-test hook.
  input.aimPoint = function aimPoint() {
    if (input.testAim) return input.testAim;
    return { x: input.mouseX, y: input.mouseY };
  };

  input.consume = function consume(field) {
    const value = input[field];
    input[field] = false;
    return value;
  };

  return input;
}
