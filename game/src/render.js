// All drawing: the Reach, the ship, the HUD, the expedition log, the minimap and the
// title / pause / end screens. The playfield is a fixed 1280x720 logical area; the
// renderer scales it to the canvas, so the game looks the same at any window size.
import { FIELD, PALETTE, FONT, MONO, WORLD } from './config.js';
import { createRandom } from './random.js';
import { logTime } from './logbook.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_WIN = 4;

const PLANET_COLORS = {
  terran: ['#3f9e5f', '#1d5c38', '#7fc8ff'],
  desert: ['#d9a05b', '#8a5a24', '#f2d492'],
  ice: ['#bfe3f2', '#6fa8c8', '#ffffff'],
  gas: ['#d8b06a', '#9a6a2e', '#f0d9a0'],
  volcanic: ['#c94f2e', '#5e1d0e', '#ffb347'],
  ocean: ['#2e7fc9', '#123f6e', '#7fd4ff'],
  barren: ['#9a938a', '#5b564f', '#cfc8bd'],
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const scale = { x: 1, y: 1 };
  const cam = { x: 0, y: 0 };

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    scale.x = canvas.width / FIELD.width;
    scale.y = canvas.height / FIELD.height;
  }

  function cameraFor(ship) {
    cam.x = Math.max(0, Math.min(WORLD.width - FIELD.width, ship.x - FIELD.width / 2));
    cam.y = Math.max(0, Math.min(WORLD.height - FIELD.height, ship.y - FIELD.height / 2));
  }

  function worldToScreen(x, y) {
    return { x: x - cam.x, y: y - cam.y };
  }

  function screenToWorld(x, y) {
    return { x: x + cam.x, y: y + cam.y };
  }

  function drawBackground(state, time) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, '#070b1a');
    g.addColorStop(0.55, PALETTE.space);
    g.addColorStop(1, '#0a0618');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const gal = state.galaxy;
    for (const n of gal.nebulae) {
      const p = worldToScreen(n.x, n.y);
      if (p.x < -n.r || p.x > FIELD.width + n.r || p.y < -n.r || p.y > FIELD.height + n.r) continue;
      const rg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, n.r);
      rg.addColorStop(0, `hsla(${n.hue}, 60%, 32%, 0.20)`);
      rg.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(p.x - n.r, p.y - n.r, n.r * 2, n.r * 2);
    }
    for (const s of gal.skyStars) {
      const p = worldToScreen(s.x, s.y);
      if (p.x < 0 || p.x >= FIELD.width || p.y < 0 || p.y >= FIELD.height) continue;
      const tw = 0.45 + 0.35 * Math.sin(time * 1.7 + s.tw);
      ctx.globalAlpha = tw;
      ctx.fillStyle = '#dfeaff';
      ctx.fillRect(p.x, p.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(sys, time) {
    const p = worldToScreen(sys.x, sys.y);
    if (p.x < -260 || p.x > FIELD.width + 260 || p.y < -260 || p.y > FIELD.height + 260) return;
    const flaring = sys.flareActive > 0;
    const warning = sys.flareWarn > 0;
    const glowR = flaring ? 260 : 150;
    const rg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
    const hue = flaring ? 18 : sys.hue;
    rg.addColorStop(0, `hsla(${hue}, 95%, 68%, 0.95)`);
    rg.addColorStop(0.25, `hsla(${hue}, 90%, 55%, 0.45)`);
    rg.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8e0';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26 + (flaring ? 6 * Math.sin(time * 9) : 0), 0, Math.PI * 2);
    ctx.fill();
    if (warning) {
      ctx.strokeStyle = 'rgba(255, 93, 93, 0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 90 + 14 * Math.sin(time * 6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = PALETTE.uiDim;
    ctx.font = `11px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(sys.star.toUpperCase(), p.x, p.y + 52);
    ctx.textAlign = 'left';
  }

  function drawPlanet(planet, time) {
    const p = worldToScreen(planet.x, planet.y);
    const r = planet.r;
    if (p.x < -r - 80 || p.x > FIELD.width + r + 80 || p.y < -r - 80 || p.y > FIELD.height + r + 80) return;
    const [base, dark, light] = PLANET_COLORS[planet.type] || PLANET_COLORS.barren;
    if (planet.ring) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-0.42);
      ctx.strokeStyle = 'rgba(220, 205, 170, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220, 205, 170, 0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.95, r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, light);
    g.addColorStop(0.45, base);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    // Craters and seas, fixed per planet seed.
    const rnd = createRandom(planet.seed);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let i = 0; i < 7; i += 1) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() * r * 0.55;
      const cr = 3 + rnd() * r * 0.16;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, cr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Terminator: the night side.
    ctx.fillStyle = 'rgba(2, 4, 12, 0.42)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, -0.6, Math.PI * 0.85);
    ctx.fill();
    ctx.strokeStyle = planet.scanned ? 'rgba(89, 230, 255, 0.85)' : 'rgba(207, 232, 255, 0.35)';
    ctx.lineWidth = planet.scanned ? 2 : 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2);
    ctx.stroke();
    // Name and survey state.
    ctx.font = `bold 13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = planet.scanned ? '#aee9ff' : PALETTE.ui;
    ctx.fillText(planet.name.toUpperCase(), p.x, p.y - r - 12);
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = PALETTE.uiDim;
    const status = planet.scanned
      ? (planet.oreLeft <= 0 && planet.dataLeft <= 0 ? 'DEPLETED' : `ORE ${Math.floor(planet.oreLeft)} · DATA ${Math.floor(planet.dataLeft)}`)
      : 'UNSURVEYED — press E to scan';
    ctx.fillText(status, p.x, p.y + r + 20);
    ctx.textAlign = 'left';
  }

  function drawStation(station, time) {
    const p = worldToScreen(station.x, station.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = '#8fb8dd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, station.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#16273e';
    ctx.beginPath();
    ctx.arc(0, 0, station.r - 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#cfe8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-station.r - 14, 0);
    ctx.lineTo(station.r + 14, 0);
    ctx.moveTo(0, -station.r - 14);
    ctx.lineTo(0, station.r + 14);
    ctx.stroke();
    const blink = Math.sin(time * 3) > 0;
    ctx.fillStyle = blink ? '#ff5d5d' : '#7a2a2a';
    ctx.beginPath();
    ctx.arc(station.r, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.font = `bold 13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cfe8ff';
    ctx.fillText('HAVEN STATION', p.x, p.y - station.r - 12);
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = PALETTE.uiDim;
    ctx.fillText('DOCK · TRADE · REFUEL', p.x, p.y + station.r + 20);
    ctx.textAlign = 'left';
  }

  function drawArtefact(a, time) {
    const p = worldToScreen(a.x, a.y);
    if (p.x < -60 || p.x > FIELD.width + 60 || p.y < -60 || p.y > FIELD.height + 60) return;
    const pulse = 1 + 0.18 * Math.sin(time * 3);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALETTE.artifact;
    ctx.shadowColor = PALETTE.artifact;
    ctx.shadowBlur = 18;
    const s = 13 * pulse;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.restore();
    ctx.shadowBlur = 0;
    ctx.font = `bold 12px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.artifact;
    ctx.fillText('◆ ANOMALY', p.x, p.y - 30);
    ctx.textAlign = 'left';
  }

  function drawRock(rock) {
    const p = worldToScreen(rock.x, rock.y);
    if (p.x < -60 || p.x > FIELD.width + 60 || p.y < -60 || p.y > FIELD.height + 60) return;
    const rnd = createRandom(rock.seed);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(rock.angle);
    ctx.fillStyle = '#6d6a63';
    ctx.strokeStyle = '#3d3a35';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const n = 7;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const rr = rock.r * (0.72 + rnd() * 0.4);
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawShip(ship, time) {
    const p = worldToScreen(ship.x, ship.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle + Math.PI / 2);
    if (ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    if (ship.thrusting) {
      const flick = 16 + Math.random() * 14;
      const g = ctx.createLinearGradient(0, 10, 0, 10 + flick + 18);
      g.addColorStop(0, 'rgba(255, 220, 130, 0.95)');
      g.addColorStop(0.5, 'rgba(255, 154, 60, 0.8)');
      g.addColorStop(1, 'rgba(255, 90, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-6, 10);
      ctx.lineTo(0, 10 + flick + 18);
      ctx.lineTo(6, 10);
      ctx.closePath();
      ctx.fill();
    }
    // A dart hull with swept wings: one silhouette the eye knows at a glance.
    ctx.fillStyle = PALETTE.ship;
    ctx.strokeStyle = '#5a7ea6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(7, 4);
    ctx.lineTo(16, 12);
    ctx.lineTo(7, 9);
    ctx.lineTo(4, 12);
    ctx.lineTo(-4, 12);
    ctx.lineTo(-7, 9);
    ctx.lineTo(-16, 12);
    ctx.lineTo(-7, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#59e6ff';
    ctx.beginPath();
    ctx.arc(0, -7, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.shipAccent;
    ctx.fillRect(-2, 6, 4, 5);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawScanPulse(state) {
    if (state.scanPulse <= 0 || !state.scanTarget) return;
    const t = 1 - state.scanPulse;
    const p = worldToScreen(state.ship.x, state.ship.y);
    const maxR = 320;
    ctx.strokeStyle = `rgba(89, 230, 255, ${0.9 * (1 - t)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20 + t * maxR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(89, 230, 255, ${0.45 * (1 - t)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10 + t * maxR * 0.7, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawNavTarget(navTarget) {
    if (!navTarget) return;
    const p = worldToScreen(navTarget.x, navTarget.y);
    ctx.strokeStyle = 'rgba(126, 240, 193, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(p.x - 26, p.y);
    ctx.lineTo(p.x + 26, p.y);
    ctx.moveTo(p.x, p.y - 26);
    ctx.lineTo(p.x, p.y + 26);
    ctx.stroke();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  function drawTopBar(state) {
    const ship = state.ship;
    panel(8, 8, FIELD.width - 16, 44);
    ctx.font = `bold 15px ${MONO}`;
    ctx.fillStyle = PALETTE.title;
    ctx.textAlign = 'left';
    ctx.fillText('ASTRALIS', 22, 36);
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = PALETTE.uiDim;
    ctx.fillText('DEEP SPACE EXPEDITION', 118, 36);
    // Fuel and hull bars.
    bar(300, 20, 150, 10, ship.fuel / 100, PALETTE.fuel, 'FUEL');
    bar(300, 38, 150, 10, ship.hull / 100, PALETTE.hull, 'HULL');
    ctx.font = `bold 14px ${MONO}`;
    ctx.fillStyle = PALETTE.credit;
    ctx.fillText(`◆ ${Math.floor(ship.credits)} CR`, 480, 36);
    ctx.fillStyle = PALETTE.ore;
    ctx.fillText(`⬢ ${Math.floor(ship.ore)} ORE`, 620, 36);
    ctx.fillStyle = PALETTE.data;
    ctx.fillText(`⬡ ${Math.floor(ship.data)} DATA`, 750, 36);
    ctx.fillStyle = PALETTE.ui;
    ctx.fillText(`◈ ${state.systemsCharted}/8 SYSTEMS`, 900, 36);
    ctx.fillStyle = PALETTE.artifact;
    ctx.fillText(`◆ ${state.artefactsFound}/3 ARTEFACTS`, 1060, 24);
    ctx.fillStyle = PALETTE.uiDim;
    ctx.font = `11px ${MONO}`;
    ctx.fillText(logTime(state.elapsed), 1060, 40);
    ctx.textAlign = 'left';
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    ctx.font = `bold 10px ${MONO}`;
    ctx.fillStyle = '#dfeaff';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + w + 8, y + h - 1);
  }

  function drawLog(state) {
    const x = 972;
    const y = 60;
    const w = 300;
    const h = 252;
    panel(x, y, w, h);
    ctx.font = `bold 12px ${MONO}`;
    ctx.fillStyle = PALETTE.title;
    ctx.fillText('EXPEDITION LOG', x + 12, y + 22);
    ctx.fillStyle = PALETTE.uiDim;
    ctx.font = `10px ${MONO}`;
    ctx.fillText(`${state.logbook.count} ENTRIES`, x + w - 82, y + 22);
    ctx.font = `11px ${MONO}`;
    let ly = y + 44;
    for (const e of state.logbook.entries) {
      const color = e.kind === 'danger' ? PALETTE.danger
        : e.kind === 'artefact' ? PALETTE.artifact
        : e.kind === 'chart' || e.kind === 'win' ? PALETTE.credit
        : e.kind === 'trade' ? PALETTE.ore : PALETTE.log;
      ctx.fillStyle = color;
      ctx.fillText(`[${e.time}]`, x + 12, ly);
      const words = wrapText(e.text, w - 24, `11px ${MONO}`);
      let wy = ly + 14;
      for (const line of words) {
        ctx.fillStyle = '#d7e6f5';
        ctx.fillText(line, x + 12, wy);
        wy += 13;
      }
      ly = wy + 8;
      if (ly > y + h - 8) break;
    }
  }

  function wrapText(text, maxWidth, font) {
    ctx.font = font;
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawMinimap(state) {
    const x = 972;
    const y = 560;
    const w = 300;
    const h = 148;
    panel(x, y, w, h);
    ctx.font = `bold 11px ${MONO}`;
    ctx.fillStyle = PALETTE.title;
    ctx.fillText('STAR CHART — THE VEYL REACH', x + 12, y + 18);
    const sx = (wx) => x + 12 + (wx / WORLD.width) * (w - 24);
    const sy = (wy) => y + 26 + (wy / WORLD.height) * (h - 38);
    for (const sys of state.galaxy.systems) {
      ctx.fillStyle = sys.charted ? '#7ef0c1' : '#cfe8ff';
      ctx.beginPath();
      ctx.arc(sx(sys.x), sy(sys.y), sys.charted ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `9px ${MONO}`;
      ctx.fillStyle = PALETTE.uiDim;
      ctx.fillText(sys.name.toUpperCase(), sx(sys.x) + 6, sy(sys.y) + 3);
    }
    ctx.fillStyle = '#ffb454';
    ctx.fillRect(sx(state.galaxy.station.x) - 3, sy(state.galaxy.station.y) - 3, 6, 6);
    for (const a of state.galaxy.artefacts) {
      if (!a.found) continue;
      ctx.fillStyle = PALETTE.artifact;
      ctx.beginPath();
      ctx.arc(sx(a.x), sy(a.y), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Viewport and ship.
    ctx.strokeStyle = 'rgba(207, 232, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx(cam.x), sy(cam.y), (FIELD.width / WORLD.width) * (w - 24), (FIELD.height / WORLD.height) * (h - 38));
    const sp = { x: sx(state.ship.x), y: sy(state.ship.y) };
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y - 5);
    ctx.lineTo(sp.x + 4, sp.y + 4);
    ctx.lineTo(sp.x - 4, sp.y + 4);
    ctx.closePath();
    ctx.fill();
  }

  function drawHints(state) {
    const x = 16;
    const y = FIELD.height - 58;
    if (state.docked) {
      // The docked panel carries the keys; the generic hints would crowd it.
      panel(16, FIELD.height - 158, 460, 82);
      const ship = state.ship;
      ctx.font = `bold 12px ${MONO}`;
      ctx.fillStyle = PALETTE.title;
      ctx.fillText('HAVEN STATION — DOCKED', 28, FIELD.height - 134);
      ctx.font = `11px ${MONO}`;
      ctx.fillStyle = PALETTE.uiDim;
      ctx.fillText(`G sell cargo (${Math.floor(ship.ore)} ore · ${Math.floor(ship.data)} data)`, 28, FIELD.height - 114);
      ctx.fillText(`F refuel ${Math.ceil((100 - ship.fuel) * 0.5)} cr · R repair ${Math.ceil((100 - ship.hull) * 0.5)} cr`, 28, FIELD.height - 98);
      ctx.fillText(
        `1 Engine 400 cr${ship.engineMk2 ? ' ✓' : ''} · 2 Scanner 350 cr${ship.scannerMk2 ? ' ✓' : ''} · 3 Cargo 300 cr${ship.cargoMk2 ? ' ✓' : ''}`,
        28, FIELD.height - 82,
      );
      return;
    }
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = 'rgba(207, 232, 255, 0.75)';
    ctx.fillText('WASD / ARROWS thrust · E scan · hold SPACE harvest · CLICK set course', x, y);
    ctx.fillText('Dock at Haven Station: G sell · F refuel · R repair · 1/2/3 upgrades · P pause', x, y + 16);
  }

  function drawBanner(state) {
    if (state.bannerTimer <= 0 || !state.banner) return;
    const alpha = Math.min(1, state.bannerTimer);
    ctx.globalAlpha = alpha;
    ctx.font = `bold 26px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#06101f';
    ctx.fillText(state.banner, FIELD.width / 2 + 2, 122);
    ctx.fillStyle = '#eaf6ff';
    ctx.fillText(state.banner, FIELD.width / 2, 120);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  function drawMessage(state) {
    if (state.messageTimer <= 0 || !state.message) return;
    ctx.globalAlpha = Math.min(1, state.messageTimer);
    ctx.font = `13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(state.message, FIELD.width / 2, FIELD.height - 92);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = `bold 64px ${MONO}`;
    ctx.fillStyle = PALETTE.title;
    ctx.fillText('ASTRALIS', FIELD.width / 2, 240);
    ctx.font = `20px ${MONO}`;
    ctx.fillStyle = '#8fd0ff';
    ctx.fillText('— DEEP SPACE EXPEDITION —', FIELD.width / 2, 278);
    ctx.font = `15px ${MONO}`;
    ctx.fillStyle = PALETTE.ui;
    ctx.fillText('Chart all 8 systems of the Veyl Reach. Recover 3 ancient artefacts.', FIELD.width / 2, 330);
    ctx.fillText('Mind your fuel — the dark between stars forgives nothing.', FIELD.width / 2, 356);
    ctx.font = `bold 18px ${MONO}`;
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', FIELD.width / 2, 420);
    ctx.font = `13px ${MONO}`;
    ctx.fillStyle = PALETTE.uiDim;
    ctx.fillText('WASD / arrows thrust · E scan · SPACE harvest · click to set a course · P pause', FIELD.width / 2, 470);
    if (best > 0) {
      ctx.fillStyle = PALETTE.credit;
      ctx.font = `bold 14px ${MONO}`;
      ctx.fillText(`BEST EXPEDITION SCORE: ${best}`, FIELD.width / 2, 510);
    }
    ctx.textAlign = 'left';
  }

  function drawEnd(state, best, won) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = `bold 44px ${MONO}`;
    ctx.fillStyle = won ? PALETTE.credit : PALETTE.danger;
    ctx.fillText(won ? 'EXPEDITION COMPLETE' : 'SIGNAL LOST', FIELD.width / 2, 220);
    ctx.font = `18px ${MONO}`;
    ctx.fillStyle = PALETTE.ui;
    ctx.fillText(state.overReason, FIELD.width / 2, 258);
    ctx.font = `15px ${MONO}`;
    ctx.fillStyle = '#d7e6f5';
    const lines = [
      `SCORE  ${state.score}   (best ${Math.max(best, state.score)})`,
      `SYSTEMS CHARTED  ${state.systemsCharted}/8    ARTEFACTS  ${state.artefactsFound}/3`,
      `ORE MINED  ${Math.floor(state.oreMined)}    DATA MINED  ${Math.floor(state.dataMined)}    SCANS  ${state.scans}`,
      `MISSION TIME  ${logTime(state.elapsed)}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 310 + i * 28));
    ctx.font = `bold 17px ${MONO}`;
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('PRESS ENTER TO FLY AGAIN', FIELD.width / 2, 470);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = `bold 40px ${MONO}`;
    ctx.fillStyle = PALETTE.title;
    ctx.fillText('PAUSED', FIELD.width / 2, 340);
    ctx.font = `15px ${MONO}`;
    ctx.fillStyle = PALETTE.uiDim;
    ctx.fillText('Press P or Enter to resume', FIELD.width / 2, 380);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, time) {
    resize();
    ctx.setTransform(scale.x, 0, 0, scale.y, 0, 0);
    cameraFor(state.ship);
    drawBackground(state, time);
    for (const sys of state.galaxy.systems) drawStar(sys, time);
    for (const sys of state.galaxy.systems) {
      for (const p of sys.planets) drawPlanet(p, time);
    }
    drawStation(state.galaxy.station, time);
    for (const a of state.galaxy.artefacts) if (!a.found) drawArtefact(a, time);
    for (const rock of state.galaxy.rocks) drawRock(rock);
    drawNavTarget(state.navTarget);
    drawShip(state.ship, time);
    drawScanPulse(state);
    drawTopBar(state);
    drawLog(state);
    drawMinimap(state);
    drawHints(state);
    if (screen !== SCREEN_OVER && screen !== SCREEN_WIN) {
      drawBanner(state);
      drawMessage(state);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawEnd(state, best, false);
    else if (screen === SCREEN_WIN) drawEnd(state, best, true);
  }

  return { draw, worldToScreen, screenToWorld, cameraFor };
}
