// The screenshot scenes behind ?shot=title|survey|discovery|complete. Each one plays
// the real rules forward from a fresh chart for a fixed number of steps, steered by an
// autopilot (fly to the nearest unscanned planet, scan, harvest, refuel when low, chase
// the next artefact), so the frame is what a real expedition looks like and the same
// seed always gives the same frame.
import { HAZARD, STEP } from './config.js';
import { EVENT_CHARTED, EVENT_OVER, EVENT_WIN } from './world.js';
import { steerToward, shipStats } from './ship.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;
const TITLE_SECONDS = 6;
const SURVEY_SECONDS = 150;
const DISCOVERY_SECONDS = 300;
const COMPLETE_LIMIT_SECONDS = 900;

// The refuel latch: once the autopilot goes for fuel it stays until the tanks are
// nearly full, instead of leaving after the first sip and coming straight back.
let refuelling = false;

/** Whether the ship can still take anything from this planet into its hold. */
function canTake(world, planet) {
  const ship = world.state.ship;
  const stats = shipStats(ship);
  const oreRoom = planet.oreLeft > 0 && ship.ore < stats.oreMax;
  const dataRoom = planet.dataLeft > 0 && ship.data < stats.dataMax;
  return oreRoom || dataRoom;
}

/** The autopilot's next goal: refuel, scan, harvest or chase an artefact. */
function pickGoal(world) {
  const { state } = world;
  const ship = state.ship;
  const stats = shipStats(ship);
  if (refuelling) {
    if (ship.fuel >= 92) refuelling = false;
    else return refuelGoal(world);
  }
  if (ship.fuel < 35) {
    refuelling = true;
    return refuelGoal(world);
  }
  if (ship.ore >= stats.oreMax - 2 && ship.data >= stats.dataMax - 2) {
    return { kind: 'home', x: state.galaxy.station.x, y: state.galaxy.station.y };
  }
  const artefact = state.galaxy.artefacts.find((a) => !a.found);
  if (artefact && state.systemsCharted >= 4) return { kind: 'artefact', x: artefact.x, y: artefact.y };
  // Harvest a surveyed planet while still beside it, before flying on.
  for (const sys of state.galaxy.systems) {
    for (const p of sys.planets) {
      if (!p.scanned || !canTake(world, p)) continue;
      const d = Math.hypot(p.x - ship.x, p.y - ship.y);
      if (d < 700) return { kind: 'harvest', x: p.x, y: p.y, planet: p };
    }
  }
  for (const sys of state.galaxy.systems) {
    for (const p of sys.planets) {
      if (!p.scanned) return { kind: 'scan', x: p.x, y: p.y, planet: p };
    }
  }
  for (const sys of state.galaxy.systems) {
    for (const p of sys.planets) {
      if (canTake(world, p)) return { kind: 'harvest', x: p.x, y: p.y, planet: p };
    }
  }
  if (artefact) return { kind: 'artefact', x: artefact.x, y: artefact.y };
  return { kind: 'home', x: state.galaxy.station.x, y: state.galaxy.station.y };
}

/** The nearest place that sells fuel: Haven Station, or a gas giant to scoop from. */
function refuelGoal(world) {
  const { state } = world;
  const ship = state.ship;
  let best = { x: state.galaxy.station.x, y: state.galaxy.station.y, d: Infinity };
  for (const sys of state.galaxy.systems) {
    for (const p of sys.planets) {
      if (p.type !== 'gas') continue;
      const d = Math.hypot(p.x - ship.x, p.y - ship.y);
      if (d < best.d) best = { x: p.x, y: p.y, d };
    }
  }
  const ds = Math.hypot(state.galaxy.station.x - ship.x, state.galaxy.station.y - ship.y);
  if (ds < best.d) best = { x: state.galaxy.station.x, y: state.galaxy.station.y, d: ds };
  return { kind: 'refuel', x: best.x, y: best.y };
}

/** Nudge a steering target sideways when a rock sits on the way to it. */
function avoidRocks(world, tx, ty) {
  const ship = world.state.ship;
  let ax = tx;
  let ay = ty;
  const tdx = tx - ship.x;
  const tdy = ty - ship.y;
  const tl = Math.hypot(tdx, tdy) || 1;
  for (const rock of world.state.galaxy.rocks) {
    const dx = rock.x - ship.x;
    const dy = rock.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d > 280 || d < 1) continue;
    const along = (dx * tdx + dy * tdy) / tl;
    if (along < 0 || along > tl) continue;
    const perp = Math.abs(dx * tdy - dy * tdx) / tl;
    if (perp < rock.r + 70) {
      const px = -tdy / tl;
      const py = tdx / tl;
      const side = (dx * px + dy * py) > 0 ? -1 : 1;
      ax = tx + px * side * 200;
      ay = ty + py * side * 200;
    }
  }
  return { x: ax, y: ay };
}

/** One autopilot step: steer (thrust is applied by steerToward), scan in range, harvest when close, trade when docked. */
function autopilotStep(world) {
  const { state } = world;
  const ship = state.ship;
  const stats = shipStats(ship);
  const cmd = { scan: false, harvest: false, sell: false, refuel: false, repair: false, upgrade: null };

  // Flee a flaring star: a warning or an active flare within reach means get out.
  for (const sys of state.galaxy.systems) {
    if (sys.flareWarn <= 0 && sys.flareActive <= 0) continue;
    const d = Math.hypot(sys.x - ship.x, sys.y - ship.y);
    if (d < HAZARD.flareRadius + 250) {
      const a = Math.atan2(ship.y - sys.y, ship.x - sys.x);
      steerToward(ship, ship.x + Math.cos(a) * 500, ship.y + Math.sin(a) * 500, SAMPLE, stats);
      return cmd;
    }
  }

  const goal = pickGoal(world);
  const d = Math.hypot(goal.x - ship.x, goal.y - ship.y);
  if (goal.kind === 'scan' && d < stats.scanRange + 100) {
    cmd.scan = true;
  } else if (goal.kind === 'harvest' && d < 170) {
    cmd.harvest = true;
    const dest = avoidRocks(world, goal.x, goal.y);
    steerToward(ship, dest.x, dest.y, SAMPLE, stats);
    return cmd;
  } else if (goal.kind === 'refuel' && d < 190) {
    const nearStation = Math.hypot(state.galaxy.station.x - ship.x, state.galaxy.station.y - ship.y) < 190;
    if (nearStation) {
      if (ship.ore > 5 || ship.data > 5) cmd.sell = true;
      if (ship.fuel < 95) cmd.refuel = true;
      if (ship.hull < 95) cmd.repair = true;
      if (ship.credits >= 400 && !ship.engineMk2) cmd.upgrade = 'Engine';
      else if (ship.credits >= 350 && !ship.scannerMk2) cmd.upgrade = 'Scanner';
    }
    // Near a gas giant the scoop runs on its own inside step(); just hold station.
    if (d > 90) steerToward(ship, goal.x, goal.y, SAMPLE, stats);
    else {
      ship.vx *= 0.98;
      ship.vy *= 0.98;
      ship.thrusting = false;
    }
    return cmd;
  } else if (goal.kind === 'home' && d < 190) {
    if (ship.ore > 5 || ship.data > 5) cmd.sell = true;
    if (ship.fuel < 95) cmd.refuel = true;
    if (ship.hull < 95) cmd.repair = true;
    if (d > 90) steerToward(ship, goal.x, goal.y, SAMPLE, stats);
    else {
      ship.vx *= 0.98;
      ship.vy *= 0.98;
      ship.thrusting = false;
    }
    return cmd;
  }
  if (d > 60) {
    const dest = avoidRocks(world, goal.x, goal.y);
    steerToward(ship, dest.x, dest.y, SAMPLE, stats);
  } else {
    ship.vx *= 0.94;
    ship.vy *= 0.94;
    ship.thrusting = false;
  }
  return cmd;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. The complete scene plays a whole expedition to the end.
 */
export function stageShot(name, world) {
  world.reset();
  refuelling = false;
  const { state } = world;
  if (name !== 'survey' && name !== 'discovery' && name !== 'complete') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) world.step(STEP, {});
    // Frame the title over open space between Haven and Keth: Alder and Frost
    // below, Keth Minor above, so no station ring crosses the title.
    const ship = world.state.ship;
    ship.x = 1350;
    ship.y = 2550;
    ship.vx = 0;
    ship.vy = 0;
    world.state.docked = false;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'complete' ? COMPLETE_LIMIT_SECONDS : name === 'discovery' ? DISCOVERY_SECONDS : SURVEY_SECONDS;
  let events = 0;
  for (let i = 0; i < limit / STEP; i += 1) {
    const cmd = autopilotStep(world);
    events = world.step(STEP, cmd);
    if (events & EVENT_WIN) break;
    if (events & EVENT_OVER) break;
    if (name === 'discovery' && state.artefactsFound >= 1 && state.systemsCharted >= 4) break;
    // The survey frame should show a worked expedition, not the first two scans:
    // two systems charted and some ore in the hold.
    if (name === 'survey' && state.systemsCharted >= 2 && state.oreMined > 5) break;
  }
  const over = state.over;
  return {
    screen: over ? (state.won ? SCREEN_WIN : SCREEN_OVER) : SCREEN_PLAY,
    best: state.score,
  };
}
