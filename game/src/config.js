// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// The galaxy itself is a much larger chart (WORLD) that the camera pans across.

export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 5200, height: 3800 };
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  thrust: 260,
  turnRate: 3.4,
  drag: 0.35,
  maxSpeed: 340,
  fuelMax: 100,
  thrustBurn: 2.4,
  scanCost: 2,
  hullMax: 100,
  cargoOreMax: 80,
  cargoDataMax: 60,
  scanRange: 260,
  harvestRange: 150,
  dockRange: 170,
};

export const ECONOMY = {
  startCredits: 40,
  orePrice: 3,
  dataPrice: 5,
  fuelPrice: 0.5,
  repairPrice: 0.5,
  upgradeEngine: 400,
  upgradeScanner: 350,
  upgradeCargo: 300,
};

export const HAZARD = {
  asteroidHit: 12,
  flareWarnSeconds: 3,
  flareRadius: 720,
  flareDamage: 9,
  rockCount: 42,
};

export const PLANET_TYPES = {
  terran: { ore: 26, data: 14, label: 'Terran world' },
  desert: { ore: 34, data: 8, label: 'Desert world' },
  ice: { ore: 12, data: 22, label: 'Ice world' },
  gas: { ore: 8, data: 18, label: 'Gas giant', scoop: true },
  volcanic: { ore: 44, data: 10, label: 'Volcanic world' },
  ocean: { ore: 18, data: 26, label: 'Ocean world' },
  barren: { ore: 30, data: 6, label: 'Barren rock' },
};

export const PALETTE = {
  space: '#05070f',
  nebulaA: '#1b2a52',
  nebulaB: '#3a1c4d',
  nebulaC: '#0d3a3a',
  star: '#ffffff',
  ship: '#e8f4ff',
  shipAccent: '#ffb454',
  thrust: '#ff9a3c',
  ui: '#cfe8ff',
  uiDim: '#7d94b0',
  panel: 'rgba(8, 16, 32, 0.82)',
  panelEdge: '#2a4a6b',
  fuel: '#3ddc97',
  hull: '#4fc3f7',
  ore: '#f2c94c',
  data: '#b388ff',
  credit: '#7ef0c1',
  danger: '#ff5d5d',
  scan: '#59e6ff',
  artifact: '#ff7ad9',
  log: '#9fd8ff',
  title: '#eaf6ff',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
export const MONO = '"Cascadia Mono", "SF Mono", Consolas, monospace';

export const BEST_KEY = 'astralis.best';
export const LOG_KEY = 'astralis.log';
