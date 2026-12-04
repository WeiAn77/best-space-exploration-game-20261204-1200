// The game's rules and state, with no drawing and no browser in it: the ship, the Reach,
// scanning, harvesting, docking, trade, upgrades, flares, asteroids and the artefacts.
// step() advances one fixed step and returns what happened as bit flags, so the caller
// can react without the world knowing about screens or sound.
import { ECONOMY, HAZARD, SHIP, WORLD } from './config.js';
import { ARTIFACT_COUNT, createGalaxy, nextTarget } from './galaxy.js';
import { createLogbook, logEntry } from './logbook.js';
import { createShip, integrateShip, shipStats } from './ship.js';

export const EVENT_SCAN = 1;
export const EVENT_HARVEST = 2;
export const EVENT_HIT = 4;
export const EVENT_ARTIFACT = 8;
export const EVENT_CHARTED = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_DOCK = 128;
export const EVENT_FLARE = 256;

const HARVEST_RATE = 6;
const SCOOP_RATE = 9;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const galaxy = createGalaxy(random);
  const ship = createShip(galaxy.station.x, galaxy.station.y + 120);
  const logbook = createLogbook();
  const state = {
    galaxy, ship, logbook,
    elapsed: 0,
    score: 0,
    systemsCharted: 0,
    artefactsFound: 0,
    oreMined: 0,
    dataMined: 0,
    scans: 0,
    over: false,
    won: false,
    overReason: '',
    scanPulse: 0,
    scanTarget: null,
    banner: '',
    bannerTimer: 0,
    flareWarned: false,
    docked: false,
    message: '',
    messageTimer: 0,
  };

  /** Back to launch conditions on the same charted Reach: ship, planets, artefacts. */
  function reset() {
    ship.x = galaxy.station.x;
    ship.y = galaxy.station.y + 120;
    ship.vx = 0; ship.vy = 0; ship.angle = -Math.PI / 2;
    ship.fuel = SHIP.fuelMax; ship.hull = SHIP.hullMax;
    ship.ore = 0; ship.data = 0; ship.credits = ECONOMY.startCredits;
    ship.engineMk2 = false; ship.scannerMk2 = false; ship.cargoMk2 = false; ship.coil = false;
    ship.invulnerable = 0; ship.thrusting = false;
    for (const sys of galaxy.systems) {
      sys.charted = false;
      sys.flareTimer = 40 + random() * 50;
      sys.flareWarn = 0; sys.flareActive = 0;
      for (const p of sys.planets) {
        p.scanned = false;
        p.oreLeft = p.ore;
        p.dataLeft = p.data;
      }
    }
    for (const a of galaxy.artefacts) a.found = false;
    for (const rock of galaxy.rocks) {
      rock.x = rock.x0; rock.y = rock.y0;
      rock.angle = rock.a0;
    }
    logbook.entries.length = 0;
    logbook.count = 0;
    state.elapsed = 0;
    state.score = 0;
    state.systemsCharted = 0;
    state.artefactsFound = 0;
    state.oreMined = 0;
    state.dataMined = 0;
    state.scans = 0;
    state.over = false;
    state.won = false;
    state.overReason = '';
    state.scanPulse = 0;
    state.scanTarget = null;
    state.banner = '';
    state.bannerTimer = 0;
    state.flareWarned = false;
    state.docked = false;
    state.message = '';
    state.messageTimer = 0;
    logEntry(logbook, 0, 'Expedition launched from Haven Station.', 'info');
    logEntry(logbook, 0, 'Orders: chart all 8 systems, recover 3 artefacts, come home.', 'info');
  }

  function showBanner(text, seconds) {
    state.banner = text;
    state.bannerTimer = seconds || 3;
  }

  function showMessage(text, seconds) {
    state.message = text;
    state.messageTimer = seconds || 2.5;
  }

  function nearestPlanet(maxRange) {
    let best = null;
    let bestD = maxRange;
    for (const sys of galaxy.systems) {
      for (const p of sys.planets) {
        const d = dist(ship.x, ship.y, p.x, p.y) - p.r;
        if (d < bestD) { bestD = d; best = { planet: p, system: sys, d }; }
      }
    }
    return best;
  }

  function nearestArtefact() {
    let best = null;
    let bestD = 200;
    for (const a of galaxy.artefacts) {
      if (a.found) continue;
      const d = dist(ship.x, ship.y, a.x, a.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  function scan() {
    if (ship.fuel < SHIP.scanCost) { showMessage('Not enough fuel to scan.'); return 0; }
    const stats = shipStats(ship);
    // Prefer an unscanned planet in range; a re-scan only when nothing new is near.
    let near = null;
    for (const sys of galaxy.systems) {
      for (const p of sys.planets) {
        if (p.scanned) continue;
        const d = dist(ship.x, ship.y, p.x, p.y) - p.r;
        if (d < stats.scanRange + 120 && (!near || d < near.d)) near = { planet: p, system: sys, d };
      }
    }
    if (!near) near = nearestPlanet(stats.scanRange + 120);
    if (!near) { showMessage('Nothing in scan range. Fly closer.'); return 0; }
    const { planet, system } = near;
    ship.fuel = Math.max(0, ship.fuel - SHIP.scanCost);
    state.scans += 1;
    state.scanPulse = 1;
    state.scanTarget = planet;
    if (!planet.scanned) {
      planet.scanned = true;
      const found = `${planet.name} surveyed: ${planet.oreLeft} ore, ${planet.dataLeft} data.`;
      logEntry(logbook, state.elapsed, found, 'scan');
      showBanner(`SURVEYED ${planet.name.toUpperCase()}`, 2.5);
      if (system.planets.every((p) => p.scanned)) {
        system.charted = true;
        state.systemsCharted += 1;
        logEntry(logbook, state.elapsed, `${system.name} system charted (${state.systemsCharted}/8).`, 'chart');
        showBanner(`${system.name.toUpperCase()} SYSTEM CHARTED`, 3);
        return EVENT_SCAN | EVENT_CHARTED;
      }
      return EVENT_SCAN;
    }
    logEntry(logbook, state.elapsed, `${planet.name} re-scanned: ${planet.oreLeft} ore, ${planet.dataLeft} data left.`, 'scan');
    return EVENT_SCAN;
  }

  function harvest(dt) {
    const near = nearestPlanet(SHIP.harvestRange);
    if (!near) return 0;
    const { planet } = near;
    if (!planet.scanned) { showMessage('Scan the planet first (E).'); return 0; }
    const stats = shipStats(ship);
    let got = 0;
    if (planet.oreLeft > 0 && ship.ore < stats.oreMax) {
      const take = Math.min(HARVEST_RATE * dt, planet.oreLeft, stats.oreMax - ship.ore);
      planet.oreLeft -= take;
      ship.ore += take;
      state.oreMined += take;
      got = 1;
    }
    if (planet.dataLeft > 0 && ship.data < stats.dataMax) {
      const take = Math.min(HARVEST_RATE * 0.7 * dt, planet.dataLeft, stats.dataMax - ship.data);
      planet.dataLeft -= take;
      ship.data += take;
      state.dataMined += take;
      got = 1;
    }
    if (got) {
      if (planet.oreLeft <= 0 && planet.dataLeft <= 0) {
        logEntry(logbook, state.elapsed, `${planet.name} depleted — holds nothing more.`, 'info');
        showMessage(`${planet.name} depleted.`);
      }
      return EVENT_HARVEST;
    }
    if (ship.ore >= stats.oreMax && ship.data >= stats.dataMax) showMessage('Cargo full — sell at Haven Station.');
    return 0;
  }

  function scoop(dt) {
    let near = null;
    for (const sys of galaxy.systems) {
      for (const p of sys.planets) {
        if (p.type !== 'gas') continue;
        if (dist(ship.x, ship.y, p.x, p.y) < p.r + 130) near = p;
      }
    }
    if (!near || ship.fuel >= SHIP.fuelMax) return 0;
    ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SCOOP_RATE * dt);
    return EVENT_HARVEST;
  }

  function dockedAtStation() {
    return dist(ship.x, ship.y, galaxy.station.x, galaxy.station.y) < SHIP.dockRange;
  }

  function sellCargo() {
    const ore = Math.floor(ship.ore);
    const data = Math.floor(ship.data);
    const earned = ore * ECONOMY.orePrice + data * ECONOMY.dataPrice;
    if (earned <= 0) { showMessage('Cargo hold is empty — nothing to sell.'); return 0; }
    ship.ore -= ore;
    ship.data -= data;
    ship.credits += earned;
    logEntry(logbook, state.elapsed, `Sold ${ore} ore + ${data} data at Haven Station: +${earned} credits.`, 'trade');
    showBanner(`SOLD CARGO  +${earned} CREDITS`, 2.5);
    return EVENT_DOCK;
  }

  function buyFuel() {
    const missing = SHIP.fuelMax - ship.fuel;
    if (missing < 1) { showMessage('Fuel tanks already full.'); return false; }
    const cost = Math.ceil(missing * ECONOMY.fuelPrice);
    if (ship.credits < cost) { showMessage(`Need ${cost} credits for a full tank.`); return false; }
    ship.credits -= cost;
    ship.fuel = SHIP.fuelMax;
    logEntry(logbook, state.elapsed, `Refuelled at Haven Station: −${cost} credits.`, 'trade');
    return true;
  }

  function repair() {
    const missing = SHIP.hullMax - ship.hull;
    if (missing < 1) { showMessage('Hull already at full integrity.'); return false; }
    const cost = Math.ceil(missing * ECONOMY.repairPrice);
    if (ship.credits < cost) { showMessage(`Need ${cost} credits for full repairs.`); return false; }
    ship.credits -= cost;
    ship.hull = SHIP.hullMax;
    logEntry(logbook, state.elapsed, `Hull repaired at Haven Station: −${cost} credits.`, 'trade');
    return true;
  }

  function buyUpgrade(kind) {
    const price = ECONOMY[`upgrade${kind}`];
    if (price === undefined) return false;
    if (ship.credits < price) { showMessage(`Need ${price} credits for the ${kind} upgrade.`); return false; }
    if (kind === 'Engine' && ship.engineMk2) { showMessage('Engine Mk II already fitted.'); return false; }
    if (kind === 'Scanner' && ship.scannerMk2) { showMessage('Wide Scanner already fitted.'); return false; }
    if (kind === 'Cargo' && ship.cargoMk2) { showMessage('Cargo Hold already fitted.'); return false; }
    ship.credits -= price;
    if (kind === 'Engine') ship.engineMk2 = true;
    if (kind === 'Scanner') ship.scannerMk2 = true;
    if (kind === 'Cargo') ship.cargoMk2 = true;
    logEntry(logbook, state.elapsed, `${kind} upgrade fitted at Haven Station: −${price} credits.`, 'trade');
    showBanner(`${kind.toUpperCase()} UPGRADE FITTED`, 3);
    return true;
  }

  function collectArtefact(a) {
    a.found = true;
    state.artefactsFound += 1;
    if (a.index === 0) ship.scannerMk2 = true;
    if (a.index === 1) ship.coil = true;
    logEntry(logbook, state.elapsed, `Artefact recovered: ${a.name} — ${a.boon}.`, 'artefact');
    showBanner(`ARTEFACT RECOVERED — ${a.name.toUpperCase()}`, 4);
    if (state.artefactsFound === ARTIFACT_COUNT) {
      logEntry(logbook, state.elapsed, 'All three artefacts recovered. The Heart system is open — finish the chart and come home.', 'artefact');
    }
    return EVENT_ARTIFACT;
  }

  function computeScore() {
    return Math.floor(
      ship.credits + ship.ore * ECONOMY.orePrice + ship.data * ECONOMY.dataPrice
      + state.systemsCharted * 250 + state.artefactsFound * 500
      + Math.max(0, 1500 - Math.floor(state.elapsed)),
    );
  }

  function endGame(won, reason) {
    state.over = true;
    state.won = won;
    state.overReason = reason;
    state.score = computeScore();
    return won ? EVENT_WIN : EVENT_OVER;
  }

  /** One fixed step. `cmd` carries the player's intent for this step. */
  function step(dt, cmd) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.scanPulse > 0) state.scanPulse = Math.max(0, state.scanPulse - dt * 0.9);

    // Movement is applied by the caller (keyboard thrust or autopilot steering)
    // before this step; here the ship only coasts, drags and stays on the chart.
    ship.thrusting = ship.thrusting && ship.fuel > 0;
    integrateShip(ship, dt, WORLD);

    // Scan and harvest are momentary or held actions.
    if (cmd.scan) events |= scan();
    if (cmd.harvest) events |= harvest(dt);
    events |= scoop(dt);

    // Docking: slow near the station and the crew handles trade.
    state.docked = dockedAtStation() && Math.hypot(ship.vx, ship.vy) < 60;
    if (cmd.sell && state.docked) events |= sellCargo();
    if (cmd.refuel && state.docked) { if (buyFuel()) events |= EVENT_DOCK; }
    if (cmd.repair && state.docked) { if (repair()) events |= EVENT_DOCK; }
    if (cmd.upgrade && state.docked) { if (buyUpgrade(cmd.upgrade)) events |= EVENT_DOCK; }

    // Artefacts: fly close to one after its system is known and it is yours.
    const artefact = nearestArtefact();
    if (artefact) events |= collectArtefact(artefact);

    // Asteroids drift and bruise the hull on impact.
    for (const rock of galaxy.rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < 0 || rock.x > WORLD.width) rock.vx *= -1;
      if (rock.y < 0 || rock.y > WORLD.height) rock.vy *= -1;
      if (ship.invulnerable <= 0 && dist(ship.x, ship.y, rock.x, rock.y) < rock.r + SHIP.radius - 4) {
        ship.hull -= HAZARD.asteroidHit;
        ship.invulnerable = 1.2;
        ship.vx += (ship.x - rock.x) * 0.4;
        ship.vy += (ship.y - rock.y) * 0.4;
        logEntry(logbook, state.elapsed, `Asteroid strike! Hull −${HAZARD.asteroidHit}.`, 'danger');
        events |= EVENT_HIT;
      }
    }

    // Solar flares: each star warns, then burns anything too close.
    for (const sys of galaxy.systems) {
      if (sys.flareActive > 0) {
        sys.flareActive -= dt;
        if (dist(ship.x, ship.y, sys.x, sys.y) < HAZARD.flareRadius && ship.invulnerable <= 0) {
          ship.hull -= HAZARD.flareDamage * dt;
          ship.invulnerable = 0.4;
          events |= EVENT_FLARE;
        }
      } else if (sys.flareWarn > 0) {
        sys.flareWarn -= dt;
        if (sys.flareWarn <= 0) {
          sys.flareActive = 4;
          sys.flareTimer = 55 + random() * 40;
          if (dist(ship.x, ship.y, sys.x, sys.y) < HAZARD.flareRadius + 500) {
            logEntry(logbook, state.elapsed, `Solar flare from ${sys.star}!`, 'danger');
          }
        }
      } else {
        sys.flareTimer -= dt;
        if (sys.flareTimer <= 0) {
          sys.flareWarn = HAZARD.flareWarnSeconds;
          state.flareWarned = true;
        }
      }
    }

    // Losing: hull gone, or adrift with no fuel far from any help.
    if (ship.hull <= 0) {
      ship.hull = 0;
      logEntry(logbook, state.elapsed, 'Hull breach — the Wayfarer is lost.', 'danger');
      return events | endGame(false, 'Hull destroyed');
    }
    let nearScoop = false;
    for (const sys of galaxy.systems) {
      for (const p of sys.planets) {
        if (p.type === 'gas' && dist(ship.x, ship.y, p.x, p.y) < p.r + 130) nearScoop = true;
      }
    }
    const nearHelp = dockedAtStation() || nearScoop;
    if (ship.fuel <= 0 && Math.hypot(ship.vx, ship.vy) < 8 && !nearHelp) {
      logEntry(logbook, state.elapsed, 'Out of fuel, adrift in the dark.', 'danger');
      return events | endGame(false, 'Stranded without fuel');
    }

    // Winning: the whole Reach charted, all artefacts home, docked at Haven.
    if (state.systemsCharted >= 8 && state.artefactsFound >= ARTIFACT_COUNT && state.docked) {
      logEntry(logbook, state.elapsed, 'Expedition complete — the Reach is charted and the Wayfarer is home.', 'win');
      return events | endGame(true, 'Expedition complete');
    }
    return events;
  }

  // First log lines: the expedition's standing orders.
  logEntry(logbook, 0, 'Expedition launched from Haven Station.', 'info');
  logEntry(logbook, 0, 'Orders: chart all 8 systems, recover 3 artefacts, come home.', 'info');

  return {
    state, reset, step, scan, harvest, sellCargo, buyFuel, repair, buyUpgrade,
    dockedAtStation, nearestPlanet, computeScore, nextTarget: () => nextTarget(galaxy),
  };
}
