// The Veyl Reach: eight star systems, their planets, sites and hidden artefacts.
// Generation is seeded, so every expedition charts the same Reach. A system is charted
// when every planet in it has been scanned; three anomaly sites hide the artefacts that
// change what the expedition can do next.
import { PLANET_TYPES } from './config.js';
import { range } from './random.js';

export const SYSTEM_COUNT = 8;
export const ARTIFACT_COUNT = 3;

const SYSTEMS = [
  { name: 'Haven', star: 'Solace', hue: 42, x: 620, y: 3100, home: true, planets: [
    { name: 'Alder', type: 'terran', dx: 420, dy: -260, r: 64 },
    { name: 'Pebble', type: 'barren', dx: -380, dy: 300, r: 34 },
  ] },
  { name: 'Keth', star: 'Keth Minor', hue: 28, x: 1500, y: 2500, planets: [
    { name: 'Dune', type: 'desert', dx: 380, dy: -180, r: 58 },
    { name: 'Frost', type: 'ice', dx: -420, dy: 260, r: 46 },
  ] },
  { name: 'Marrow', star: 'Marrow', hue: 8, x: 2350, y: 3050, planets: [
    { name: 'Ember', type: 'volcanic', dx: 430, dy: 200, r: 60 },
    { name: 'Cinder', type: 'barren', dx: -360, dy: -280, r: 40 },
  ] },
  { name: 'Tidal', star: 'Tidecaller', hue: 200, x: 3100, y: 2100, planets: [
    { name: 'Pelagia', type: 'ocean', dx: 400, dy: -240, r: 62 },
    { name: 'Bountiful', type: 'gas', dx: -440, dy: 240, r: 88 },
  ] },
  { name: 'Shroud', star: 'Veil', hue: 280, x: 3950, y: 2950, anomaly: true, planets: [
    { name: 'The Whisper', type: 'ice', dx: 360, dy: -200, r: 48 },
  ] },
  { name: 'Veyl', star: 'Veyl Prime', hue: 320, x: 4400, y: 1700, anomaly: true, planets: [
    { name: 'Monolith', type: 'barren', dx: 380, dy: 220, r: 44 },
    { name: 'Hollow', type: 'desert', dx: -400, dy: -260, r: 52 },
  ] },
  { name: 'Ostrum', star: 'Ostrum', hue: 160, x: 3400, y: 900, anomaly: true, planets: [
    { name: 'The Choir', type: 'ocean', dx: 420, dy: 180, r: 56 },
    { name: 'Lantern', type: 'gas', dx: -420, dy: -200, r: 82 },
  ] },
  { name: 'The Heart', star: 'Heartfire', hue: 350, x: 1750, y: 800, planets: [
    { name: 'Crown', type: 'terran', dx: 400, dy: -220, r: 66 },
    { name: 'Ashen', type: 'volcanic', dx: -380, dy: 260, r: 50 },
  ] },
];

const ARTIFACTS = [
  { name: 'The Cartographer\'s Lens', system: 'Shroud', boon: 'Scanner range +80%' },
  { name: 'The Ember Coil', system: 'Veyl', boon: 'Fuel burn −40%' },
  { name: 'The Hollow Key', system: 'Ostrum', boon: 'The Heart revealed' },
];

/** Build the Reach: systems with absolute planet positions, asteroid belts and stars. */
export function createGalaxy(random) {
  const systems = SYSTEMS.map((def) => {
    const planets = def.planets.map((p) => {
      const kind = PLANET_TYPES[p.type];
      return {
        name: p.name,
        type: p.type,
        x: def.x + p.dx,
        y: def.y + p.dy,
        r: p.r,
        ore: kind.ore + Math.floor(random() * 10),
        data: kind.data + Math.floor(random() * 8),
        oreLeft: 0,
        dataLeft: 0,
        scanned: false,
        ring: p.type === 'gas' || random() < 0.25,
        seed: Math.floor(random() * 1e9),
      };
    });
    for (const p of planets) {
      p.oreLeft = p.ore;
      p.dataLeft = p.data;
    }
    return {
      name: def.name,
      star: def.star,
      hue: def.hue,
      x: def.x,
      y: def.y,
      home: !!def.home,
      anomaly: !!def.anomaly,
      planets,
      charted: false,
      flareTimer: range(random, 40, 90),
      flareWarn: 0,
      flareActive: 0,
    };
  });

  // The station orbits Haven's star; the three artefacts wait at anomaly systems.
  const station = { name: 'Haven Station', x: SYSTEMS[0].x + 150, y: SYSTEMS[0].y - 320, r: 46 };
  const artefacts = ARTIFACTS.map((a, i) => {
    const sys = systems.find((s) => s.name === a.system);
    const anchor = sys.planets[0];
    return {
      name: a.name,
      boon: a.boon,
      system: a.system,
      x: anchor.x + 190,
      y: anchor.y + 150,
      found: false,
      index: i,
    };
  });

  // Two drifting asteroid belts between the inner and outer systems.
  const belts = [
    { x: 2100, y: 1800, rx: 620, ry: 300 },
    { x: 3900, y: 1300, rx: 540, ry: 260 },
  ];
  const rocks = [];
  for (const belt of belts) {
    for (let i = 0; i < 21; i += 1) {
      const a = random() * Math.PI * 2;
      const d = Math.sqrt(random());
      rocks.push({
        x: belt.x + Math.cos(a) * d * belt.rx,
        y: belt.y + Math.sin(a) * d * belt.ry,
        r: 10 + random() * 22,
        vx: (random() - 0.5) * 14,
        vy: (random() - 0.5) * 14,
        spin: (random() - 0.5) * 0.6,
        angle: random() * Math.PI * 2,
        seed: Math.floor(random() * 1e9),
        x0: 0, y0: 0, a0: 0,
      });
      const rock = rocks[rocks.length - 1];
      rock.x0 = rock.x; rock.y0 = rock.y; rock.a0 = rock.angle;
    }
  }

  // Background stars and nebulae, fixed per seed so the sky never flickers.
  const skyStars = [];
  for (let i = 0; i < 520; i += 1) {
    skyStars.push({ x: random() * 5200, y: random() * 3800, r: 0.6 + random() * 1.8, tw: random() * Math.PI * 2 });
  }
  const nebulae = [];
  const nebulaHues = [222, 280, 170, 20, 320];
  for (let i = 0; i < 9; i += 1) {
    nebulae.push({
      x: random() * 5200, y: random() * 3800,
      r: 420 + random() * 520, hue: nebulaHues[i % nebulaHues.length],
    });
  }

  return { systems, station, artefacts, rocks, skyStars, nebulae };
}

/** The next uncharted system, or null when the Reach is fully charted. */
export function nextTarget(galaxy) {
  for (const s of galaxy.systems) if (!s.charted) return s;
  return null;
}
