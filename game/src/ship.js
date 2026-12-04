// The survey ship: Newtonian thrust and drift. Thrust points where the nose points;
// the ship keeps its velocity when the engines cut, so every burn is a decision about
// fuel. Steering helpers below are shared by the player controls and the autopilot.
import { SHIP } from './config.js';

export function createShip(x, y) {
  return {
    x, y, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: SHIP.fuelMax, hull: SHIP.hullMax,
    ore: 0, data: 0, credits: 40,
    thrusting: false, turning: 0,
    engineMk2: false, scannerMk2: false, cargoMk2: false, coil: false,
    invulnerable: 0,
  };
}

export function shipStats(ship) {
  return {
    thrust: SHIP.thrust * (ship.engineMk2 ? 1.4 : 1),
    burn: SHIP.thrustBurn * (ship.coil ? 0.6 : 1),
    scanRange: SHIP.scanRange * (ship.scannerMk2 ? 1.8 : 1),
    oreMax: SHIP.cargoOreMax + (ship.cargoMk2 ? 100 : 0),
    dataMax: SHIP.cargoDataMax + (ship.cargoMk2 ? 60 : 0),
  };
}

/** Apply one step of manual thrust along `angle` (keyboard flight). */
export function applyThrust(ship, angle, dt, stats) {
  if (ship.fuel <= 0) { ship.thrusting = false; return; }
  ship.angle = angle;
  ship.vx += Math.cos(angle) * stats.thrust * dt;
  ship.vy += Math.sin(angle) * stats.thrust * dt;
  ship.fuel = Math.max(0, ship.fuel - stats.burn * dt);
  ship.thrusting = true;
}

/** Turn toward `targetAngle` and thrust when roughly aligned; returns thrust applied. */
export function steerToward(ship, tx, ty, dt, stats) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.atan2(dy, dx);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = Math.max(-SHIP.turnRate * dt, Math.min(SHIP.turnRate * dt, diff));
  ship.angle += turn;
  ship.turning = turn;
  const aligned = Math.abs(diff) < 0.5;
  const speed = Math.hypot(ship.vx, ship.vy);
  const braking = dist < 220 && speed > 60;
  if (aligned && !braking && ship.fuel > 0) {
    const accel = stats.thrust * (dist < 120 ? 0.35 : 1);
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    ship.fuel = Math.max(0, ship.fuel - stats.burn * dt);
    ship.thrusting = true;
    return true;
  }
  if (braking) {
    // Kill velocity toward the target so the ship settles instead of overshooting.
    const toward = (ship.vx * dx + ship.vy * dy) / Math.max(1, dist);
    if (toward > 40) {
      ship.vx -= (dx / dist) * stats.thrust * 0.6 * dt;
      ship.vy -= (dy / dist) * stats.thrust * 0.6 * dt;
      ship.fuel = Math.max(0, ship.fuel - stats.burn * 0.6 * dt);
      ship.thrusting = true;
      return true;
    }
  }
  ship.thrusting = false;
  return false;
}

/** Integrate velocity with drag and clamp to the chart's edges. */
export function integrateShip(ship, dt, world) {
  ship.vx *= Math.max(0, 1 - SHIP.drag * dt);
  ship.vy *= Math.max(0, 1 - SHIP.drag * dt);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(40, Math.min(world.width - 40, ship.x));
  ship.y = Math.max(40, Math.min(world.height - 40, ship.y));
  if (ship.invulnerable > 0) ship.invulnerable -= dt;
}
