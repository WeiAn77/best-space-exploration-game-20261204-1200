// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the galaxy. ?shot=title|survey|discovery|complete (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ARTIFACT, EVENT_CHARTED, EVENT_HARVEST, EVENT_HIT, EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_REFUEL, ACTION_REPAIR, ACTION_SCAN, ACTION_SELL, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { applyThrust, shipStats, steerToward } from './ship.js';
import { createAudio } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (px, py) => renderer.screenToWorld(px, py));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCoinAt = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Expedition launched. Chart all 8 systems, recover 3 artefacts, come home.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) audio.win();
    announce(won
      ? `Expedition complete. Score ${world.state.score}. Best ${best}.`
      : `Signal lost: ${world.state.overReason}. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const upgrade = input.takeUpgrade();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Expedition resumed.');
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_SCAN) pending.scan = true;
      if (actions & ACTION_SELL) pending.sell = true;
      if (actions & ACTION_REFUEL) pending.refuel = true;
      if (actions & ACTION_REPAIR) pending.repair = true;
      if (upgrade) pending.upgrade = upgrade;
    }
  }

  const pending = { scan: false, sell: false, refuel: false, repair: false, upgrade: null };

  function step() {
    const ship = world.state.ship;
    const stats = shipStats(ship);
    if (screen === SCREEN_TITLE) {
      world.step(STEP, {});
      return;
    }
    // Flight: keyboard thrust wins over a clicked course; the ship coasts otherwise.
    ship.thrusting = false;
    const angle = input.keyAngle();
    if (angle !== null) {
      applyThrust(ship, angle, STEP, stats);
      input.clearNav();
    } else if (input.navTarget) {
      const t = input.navTarget;
      steerToward(ship, t.x, t.y, STEP, stats);
      const d = Math.hypot(t.x - ship.x, t.y - ship.y);
      if (d < 50 && Math.hypot(ship.vx, ship.vy) < 40) input.clearNav();
    }
    const cmd = {
      scan: pending.scan,
      harvest: input.harvestHeld(),
      sell: pending.sell,
      refuel: pending.refuel,
      repair: pending.repair,
      upgrade: pending.upgrade,
    };
    pending.scan = false;
    pending.sell = false;
    pending.refuel = false;
    pending.repair = false;
    pending.upgrade = null;
    const events = world.step(STEP, cmd);
    audio.setThrust(ship.thrusting);
    if (events & EVENT_SCAN) audio.scanPing();
    if (events & EVENT_ARTIFACT) audio.discovery();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Asteroid strike. Hull ${Math.floor(ship.hull)}.`);
    }
    if (events & EVENT_CHARTED) announce(`${world.state.systemsCharted} of 8 systems charted.`);
    if ((events & EVENT_HARVEST) && performance.now() - lastCoinAt > 600) {
      audio.coin();
      lastCoinAt = performance.now();
    }
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    }
  });

  announce('Astralis: Deep Space Expedition. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
