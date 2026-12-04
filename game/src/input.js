// Keyboard and mouse: arrows or WASD thrust, E scans, hold Space to harvest, F
// refuels, R repairs, G sells cargo, 1/2/3 buy upgrades, P pauses, Enter confirms.
// Clicking space sets a navigation target the ship steers toward on its own.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_SELL = 16;
export const ACTION_REFUEL = 32;
export const ACTION_REPAIR = 64;

export function createInput(canvas, toWorld) {
  const keys = new Set();
  let actions = 0;
  let upgrade = null;
  let navTarget = null;

  /** The thrust direction the held movement keys ask for, or null when none. */
  function keyAngle() {
    let x = 0;
    let y = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
    if (x === 0 && y === 0) return null;
    return Math.atan2(y, x);
  }

  function harvestHeld() {
    return keys.has('Space');
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyE') actions |= ACTION_SCAN;
    if (event.code === 'KeyG') actions |= ACTION_SELL;
    if (event.code === 'KeyF') actions |= ACTION_REFUEL;
    if (event.code === 'KeyR') actions |= ACTION_REPAIR;
    if (event.code === 'Digit1') upgrade = 'Engine';
    if (event.code === 'Digit2') upgrade = 'Scanner';
    if (event.code === 'Digit3') upgrade = 'Cargo';
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    const world = toWorld(px, py);
    if (world) navTarget = world;
    actions |= ACTION_CONFIRM;
  });

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  function takeUpgrade() {
    const taken = upgrade;
    upgrade = null;
    return taken;
  }

  function clearNav() {
    navTarget = null;
  }

  return {
    keys, keyAngle, harvestHeld, takeActions, takeUpgrade, clearNav,
    get navTarget() { return navTarget; },
  };
}
