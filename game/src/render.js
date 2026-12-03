// Canvas drawing: the star map, the ship, the HUD and every screen. Nothing here
// touches the network or the world rules — it paints the state the world hands it.

import { FONT, PALETTE, SCAN, STATION, VIEW, WORLD } from './config.js';
import { formatClock } from './world.js';
import { makeRandom, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_OVER = 'over';

const KIND_COLOUR = { ore: PALETTE.ore, ice: PALETTE.ice, crystal: PALETTE.crystal };
const KIND_LABEL = { ore: 'ORE', ice: 'ICE', crystal: 'CRYSTAL' };

/** A fixed starfield and nebula blobs, seeded once so every run paints the same sky. */
function buildSky() {
  const rand = makeRandom(20261204);
  const stars = [];
  for (let i = 0; i < 520; i += 1) {
    stars.push({ x: rand() * WORLD.width, y: rand() * WORLD.height, r: range(rand, 0.5, 1.9), tw: rand() * Math.PI * 2 });
  }
  const nebulae = [];
  for (let i = 0; i < 9; i += 1) {
    nebulae.push({
      x: rand() * WORLD.width, y: rand() * WORLD.height,
      r: range(rand, 260, 620), hue: i % 2 === 0 ? PALETTE.nebulaA : PALETTE.nebulaB,
    });
  }
  return { stars, nebulae };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const sky = buildSky();
  const particles = [];
  let camX = 0;
  let camY = 0;
  let time = 0;

  function cameraFor(ship) {
    camX = Math.max(0, Math.min(WORLD.width - VIEW.width, ship.x - VIEW.width / 2));
    camY = Math.max(0, Math.min(WORLD.height - VIEW.height, ship.y - VIEW.height / 2));
  }

  function worldFromScreen(sx, sy) {
    return { x: sx + camX, y: sy + camY };
  }

  function onScreen(x, y, margin) {
    return x > camX - margin && x < camX + VIEW.width + margin && y > camY - margin && y < camY + VIEW.height + margin;
  }

  function spawnParticles(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, max: 0.7, colour, size: 2 + Math.random() * 2 });
    }
  }

  function drawBackdrop() {
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const neb of sky.nebulae) {
      if (!onScreen(neb.x, neb.y, neb.r)) continue;
      const grad = ctx.createRadialGradient(neb.x - camX, neb.y - camY, 0, neb.x - camX, neb.y - camY, neb.r);
      grad.addColorStop(0, neb.hue);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = grad;
      ctx.fillRect(neb.x - camX - neb.r, neb.y - camY - neb.r, neb.r * 2, neb.r * 2);
    }
    ctx.globalAlpha = 1;
    for (const star of sky.stars) {
      if (!onScreen(star.x, star.y, 4)) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2 + star.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = PALETTE.star;
      ctx.beginPath();
      ctx.arc(star.x - camX, star.y - camY, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Faint world-edge frame so the map reads as a bounded chart.
    ctx.strokeStyle = 'rgba(140, 170, 220, 0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0 - camX, 0 - camY, WORLD.width, WORLD.height);
  }

  function drawSite(site, ship) {
    const sx = site.x - camX;
    const sy = site.y - camY;
    if (!onScreen(site.x, site.y, site.radius + 140)) return;
    const c = site.colours;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(sx, sy, site.radius * 0.85, sx, sy, site.radius * 1.35);
    glow.addColorStop(0, c.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, site.radius * 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Body.
    const body = ctx.createRadialGradient(sx - site.radius * 0.35, sy - site.radius * 0.4, site.radius * 0.1, sx, sy, site.radius);
    body.addColorStop(0, c.light);
    body.addColorStop(0.55, c.mid);
    body.addColorStop(1, c.deep);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, site.radius, 0, Math.PI * 2);
    ctx.fill();
    // Seeded surface detail.
    for (const spot of site.spots) {
      const px = sx + Math.cos(spot.angle) * spot.dist * site.radius;
      const py = sy + Math.sin(spot.angle) * spot.dist * site.radius;
      const r = spot.r * site.radius;
      ctx.globalAlpha = spot.shade > 0.5 ? 0.35 : 0.18;
      ctx.fillStyle = spot.shade > 0.5 ? c.light : c.deep;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (site.feature === 'ring') {
      ctx.strokeStyle = c.light;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, site.radius * 1.7, site.radius * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (site.feature === 'gate') {
      ctx.strokeStyle = c.glow;
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i += 1) {
        const a0 = time * 0.7 + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(sx, sy, site.radius * 0.55, a0, a0 + 1.1);
        ctx.stroke();
      }
      ctx.fillStyle = c.light;
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Scan ring while the beam holds.
    if (site.scanProgress > 0) {
      ctx.strokeStyle = PALETTE.scan;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, site.radius + 18, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
      ctx.stroke();
    }
    // Label: name, status, and distance from the ship.
    const km = Math.max(0, Math.round((Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius) / 10));
    ctx.textAlign = 'center';
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillStyle = PALETTE.bright;
    ctx.fillText(site.name.toUpperCase(), sx, sy - site.radius - 30);
    ctx.font = `13px ${FONT}`;
    if (site.scanned) {
      ctx.fillStyle = KIND_COLOUR[site.kind];
      ctx.fillText(`${site.resource} · ${Math.floor(site.remaining)} left`, sx, sy - site.radius - 10);
    } else {
      ctx.fillStyle = PALETTE.scan;
      ctx.fillText('◆ UNCHARTED — press E to scan', sx, sy - site.radius - 10);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText(`${km} km`, sx, sy + site.radius + 20);
  }

  function drawStation(ship) {
    const sx = STATION.x - camX;
    const sy = STATION.y - camY;
    if (!onScreen(STATION.x, STATION.y, 220)) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 0.15);
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, STATION.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-STATION.radius - 26, 0);
    ctx.lineTo(STATION.radius + 26, 0);
    ctx.moveTo(0, -STATION.radius - 26);
    ctx.lineTo(0, STATION.radius + 26);
    ctx.stroke();
    ctx.rotate(-time * 0.15);
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(STATION.name.toUpperCase(), sx, sy - STATION.radius - 42);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('HOME BASE — refuel in range', sx, sy - STATION.radius - 22);
    if (ship.fuel < 100) {
      ctx.fillStyle = PALETTE.ok;
      ctx.fillText('REFUEL ZONE', sx, sy + STATION.radius + 22);
    }
  }

  function drawAsteroids() {
    for (const rock of stateRef.asteroids) {
      if (!onScreen(rock.x, rock.y, rock.r + 10)) continue;
      const rx = rock.x - camX;
      const ry = rock.y - camY;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(rock.rot);
      ctx.fillStyle = '#5a5148';
      ctx.strokeStyle = '#8a7f72';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const wobble = (rock.seed % 7) / 7;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const rr = rock.r * (0.78 + 0.22 * Math.sin(a * 3 + wobble * 6));
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCaches() {
    for (const cache of stateRef.caches) {
      if (cache.taken || !onScreen(cache.x, cache.y, 60)) continue;
      const cx = cache.x - camX;
      const cy = cache.y - camY + Math.sin(time * 2 + cache.bob) * 4;
      ctx.fillStyle = PALETTE.fuel;
      ctx.strokeStyle = '#fff2cc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3a2404';
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('F', cx, cy + 5);
      ctx.fillStyle = PALETTE.fuel;
      ctx.font = `11px ${FONT}`;
      ctx.fillText('FUEL CACHE', cx, cy + 28);
    }
  }

  function drawShip(ship) {
    const sx = ship.x - camX;
    const sy = ship.y - camY;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle + Math.PI / 2);
    if (ship.thrusting) {
      const flick = 14 + Math.random() * 10;
      const flame = ctx.createLinearGradient(0, 12, 0, 12 + flick + 14);
      flame.addColorStop(0, '#ffe08a');
      flame.addColorStop(1, 'rgba(255, 90, 20, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-7, 12);
      ctx.lineTo(0, 12 + flick + 14);
      ctx.lineTo(7, 12);
      ctx.closePath();
      ctx.fill();
    }
    // Survey hull: a dart with swept wings and a gold stripe.
    ctx.fillStyle = '#cfe3ff';
    ctx.strokeStyle = '#5f7fb0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(13, 12);
    ctx.lineTo(6, 8);
    ctx.lineTo(0, 12);
    ctx.lineTo(-6, 8);
    ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(-2, -14, 4, 12);
    ctx.fillStyle = '#123a5c';
    ctx.beginPath();
    ctx.arc(0, -6, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (ship.invuln > 0 && Math.floor(time * 10) % 2 === 0) {
      ctx.strokeStyle = 'rgba(120, 200, 255, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBeams(state) {
    const ship = state.ship;
    if (state.scanningSite) {
      const site = state.scanningSite;
      ctx.strokeStyle = PALETTE.scan;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(ship.x - camX, ship.y - camY);
      ctx.lineTo(site.x - camX, site.y - camY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      spawnParticles(site.x, site.y, PALETTE.scan, 1, 30);
    }
    if (state.harvestingSite) {
      const site = state.harvestingSite;
      ctx.strokeStyle = KIND_COLOUR[site.kind];
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ship.x - camX, ship.y - camY);
      ctx.lineTo(site.x - camX, site.y - camY);
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 2; i += 1) {
        const t = Math.random();
        particles.push({
          x: site.x + (ship.x - site.x) * t,
          y: site.y + (ship.y - site.y) * t,
          vx: (ship.x - site.x) * 0.6, vy: (ship.y - site.y) * 0.6,
          life: 0.4, max: 0.4, colour: KIND_COLOUR[site.kind], size: 2.5,
        });
      }
    }
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = p.life / p.max;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x - camX, p.y - camY, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function bar(x, y, w, h, frac, colour, label, valueText) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, Math.max(0, frac))), h - 4);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.bright;
    ctx.fillText(label, x, y - 6);
    ctx.textAlign = 'right';
    ctx.fillText(valueText, x + w, y - 6);
  }

  function drawHud(state, screen) {
    const ship = state.ship;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, VIEW.width, 64);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.beginPath();
    ctx.moveTo(0, 64.5);
    ctx.lineTo(VIEW.width, 64.5);
    ctx.stroke();
    bar(16, 34, 170, 12, ship.fuel / 100, ship.fuel < FUEL_LOW ? PALETTE.danger : PALETTE.fuel, 'FUEL', `${Math.floor(ship.fuel)}`);
    bar(206, 34, 170, 12, ship.hull / 100, PALETTE.hull, 'HULL', `${Math.floor(ship.hull)}`);
    ctx.textAlign = 'center';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillStyle = PALETTE.bright;
    ctx.fillText(`SCORE ${Math.floor(state.score)}`, VIEW.width / 2, 30);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`SITES ${state.scannedCount}/7    ${formatClock(state.time)}`, VIEW.width / 2, 52);
    // Cargo, top right.
    const cargo = state.cargo;
    const cx = VIEW.width - 16;
    ctx.textAlign = 'right';
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillStyle = PALETTE.ore;
    ctx.fillText(`◆ ORE ${Math.floor(cargo.ore)}`, cx, 26);
    ctx.fillStyle = PALETTE.ice;
    ctx.fillText(`◆ ICE ${Math.floor(cargo.ice)}`, cx, 44);
    ctx.fillStyle = PALETTE.crystal;
    ctx.fillText(`◆ CRYSTAL ${Math.floor(cargo.crystal)}`, cx, 62);
    drawLogPanel(state);
    drawMinimap(state);
    // The context hint belongs to play, not to the end screens.
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_TITLE) drawHint(state);
  }

  function drawLogPanel(state) {
    const entries = state.log.slice(-5);
    const x = 16;
    const y = 78;
    const w = 460;
    const h = 30 + entries.length * 20;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x, y, w, h);
    ctx.textAlign = 'left';
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillStyle = PALETTE.scan;
    ctx.fillText('— DISCOVERY LOG —', x + 10, y + 20);
    ctx.font = `13px ${FONT}`;
    entries.forEach((entry, i) => {
      ctx.fillStyle = i === entries.length - 1 ? PALETTE.bright : PALETTE.muted;
      ctx.fillText(`${formatClock(entry.at)}  ${entry.text}`, x + 10, y + 42 + i * 20);
    });
  }

  function drawMinimap(state) {
    const w = 220;
    const h = 142;
    const x = VIEW.width - w - 16;
    const y = VIEW.height - h - 16;
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x, y, w, h);
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('STAR CHART', x + 8, y + 15);
    for (const site of state.sites) {
      ctx.fillStyle = site.scanned ? KIND_COLOUR[site.kind] : '#5a6a8a';
      ctx.beginPath();
      ctx.arc(x + site.x * sx, y + site.y * sy, site.scanned ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (!site.scanned) {
        ctx.strokeStyle = '#5a6a8a';
        ctx.beginPath();
        ctx.arc(x + site.x * sx, y + site.y * sy, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(x + STATION.x * sx - 3, y + STATION.y * sy - 3, 6, 6);
    const ship = state.ship;
    ctx.fillStyle = PALETTE.bright;
    ctx.beginPath();
    ctx.moveTo(x + ship.x * sx, y + ship.y * sy - 6);
    ctx.lineTo(x + ship.x * sx + 5, y + ship.y * sy + 5);
    ctx.lineTo(x + ship.x * sx - 5, y + ship.y * sy + 5);
    ctx.closePath();
    ctx.fill();
    // The camera window on the chart.
    ctx.strokeStyle = 'rgba(238, 241, 245, 0.5)';
    ctx.strokeRect(x + camX * sx, y + camY * sy, VIEW.width * sx, VIEW.height * sy);
  }

  function drawHint(state) {
    const ship = state.ship;
    let hint = 'W thrust · A/D turn · S brake · E scan · hold SPACE harvest · P pause';
    if (state.scanningSite) hint = `SCANNING ${state.scanningSite.name.toUpperCase()}… hold the beam steady`;
    else if (state.harvestingSite) hint = `HARVESTING ${state.harvestingSite.resource.toUpperCase()}…`;
    else if (state.refuelling) hint = 'REFUELLING at Lantern Station…';
    else if (ship.fuel < FUEL_LOW) hint = '⚠ FUEL LOW — return to Lantern Station (gold square on the chart)';
    else {
      const near = nearestUnscanned(state);
      if (near && near.edge < SCAN.range) hint = `Press E — SCAN ${near.site.name.toUpperCase()}`;
      else {
        const harv = nearestHarvestable(state);
        if (harv && harv.edge < 90) hint = `Hold SPACE — HARVEST ${harv.site.resource.toUpperCase()}`;
      }
    }
    ctx.font = `bold 14px ${FONT}`;
    ctx.textAlign = 'center';
    const w = ctx.measureText(hint).width + 28;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect((VIEW.width - w) / 2, VIEW.height - 34, w, 26);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect((VIEW.width - w) / 2, VIEW.height - 34, w, 26);
    ctx.fillStyle = state.scanningSite || state.harvestingSite ? PALETTE.scan : PALETTE.bright;
    ctx.fillText(hint, VIEW.width / 2, VIEW.height - 16);
  }

  function nearestUnscanned(state) {
    let best = null;
    let bestD = Infinity;
    for (const site of state.sites) {
      if (site.scanned) continue;
      const d = Math.hypot(state.ship.x - site.x, state.ship.y - site.y) - site.radius;
      if (d < bestD) {
        bestD = d;
        best = site;
      }
    }
    return best ? { site: best, edge: bestD } : null;
  }

  function nearestHarvestable(state) {
    let best = null;
    let bestD = Infinity;
    for (const site of state.sites) {
      if (!site.scanned || site.remaining <= 0) continue;
      const d = Math.hypot(state.ship.x - site.x, state.ship.y - site.y) - site.radius;
      if (d < bestD) {
        bestD = d;
        best = site;
      }
    }
    return best ? { site: best, edge: bestD } : null;
  }

  function panelBox(w, h) {
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.88)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    return { x, y };
  }

  function drawTitleScreen(state, best) {
    ctx.fillStyle = 'rgba(4, 6, 15, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const box = panelBox(760, 430);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.scan;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText('T H E   L A N T E R N   R E A C H', VIEW.width / 2, box.y + 52);
    ctx.fillStyle = PALETTE.bright;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('STARLIGHT', VIEW.width / 2, box.y + 128);
    ctx.fillText('SURVEY', VIEW.width / 2, box.y + 196);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Pilot the survey ship Lanternwing. Chart all 7 worlds,', VIEW.width / 2, box.y + 238);
    ctx.fillText('harvest what they hold, and mind your fuel — home is far.', VIEW.width / 2, box.y + 262);
    ctx.fillStyle = PALETTE.bright;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('W / ↑ thrust      A D / ← → turn      S / ↓ brake', VIEW.width / 2, box.y + 302);
    ctx.fillText('E scan a world      hold SPACE harvest      mouse: steer + thrust', VIEW.width / 2, box.y + 328);
    ctx.fillStyle = PALETTE.scan;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('— PRESS SPACE TO LAUNCH —', VIEW.width / 2, box.y + 372);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `14px ${FONT}`;
      ctx.fillText(`Best survey: ${best}`, VIEW.width / 2, box.y + 402);
    }
  }

  function drawCompleteScreen(state, best) {
    ctx.fillStyle = 'rgba(4, 6, 15, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const box = panelBox(680, 440);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.scan;
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('SURVEY COMPLETE', VIEW.width / 2, box.y + 76);
    ctx.fillStyle = PALETTE.bright;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('All 7 worlds of the Lantern Reach are charted.', VIEW.width / 2, box.y + 112);
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(`FINAL SCORE  ${Math.floor(state.score)}`, VIEW.width / 2, box.y + 168);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.bright;
    ctx.fillText(`Survey time  ${formatClock(state.time)}      Time bonus  +${state.timeBonus}`, VIEW.width / 2, box.y + 208);
    ctx.fillText(`ORE ${Math.floor(state.cargo.ore)}    ICE ${Math.floor(state.cargo.ice)}    CRYSTAL ${Math.floor(state.cargo.crystal)}`, VIEW.width / 2, box.y + 240);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Hull ${Math.floor(state.ship.hull)}%  ·  Fuel ${Math.floor(state.ship.fuel)}  ·  Best ${best}`, VIEW.width / 2, box.y + 272);
    ctx.fillStyle = PALETTE.scan;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('SPACE — keep exploring      R — new survey', VIEW.width / 2, box.y + 330);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText('The Reach is yours, surveyor.', VIEW.width / 2, box.y + 366);
  }

  function drawOverScreen(state, best) {
    ctx.fillStyle = 'rgba(10, 4, 8, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const box = panelBox(680, 420);
    ctx.textAlign = 'center';
    const lost = state.overReason === 'hull';
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `bold 48px ${FONT}`;
    ctx.fillText(lost ? 'SHIP LOST' : 'STRANDED', VIEW.width / 2, box.y + 80);
    ctx.fillStyle = PALETTE.bright;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(
      lost ? 'The Lanternwing broke apart in the belt.' : 'Out of fuel, adrift far from Lantern Station.',
      VIEW.width / 2, box.y + 118,
    );
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(`SCORE  ${Math.floor(state.score)}`, VIEW.width / 2, box.y + 172);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.bright;
    ctx.fillText(`Sites charted  ${state.scannedCount}/7      Survey time  ${formatClock(state.time)}`, VIEW.width / 2, box.y + 212);
    ctx.fillText(`ORE ${Math.floor(state.cargo.ore)}    ICE ${Math.floor(state.cargo.ice)}    CRYSTAL ${Math.floor(state.cargo.crystal)}`, VIEW.width / 2, box.y + 244);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Best survey: ${best}`, VIEW.width / 2, box.y + 276);
    ctx.fillStyle = PALETTE.scan;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('SPACE — survey again', VIEW.width / 2, box.y + 330);
  }

  function drawPausedScreen() {
    ctx.fillStyle = 'rgba(4, 6, 15, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.bright;
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('P or Space to resume', VIEW.width / 2, VIEW.height / 2 + 30);
  }

  let stateRef = null;

  function draw(state, screen, best, dt) {
    time += dt;
    stateRef = state;
    cameraFor(state.ship);
    drawBackdrop();
    for (const site of state.sites) drawSite(site, state.ship);
    drawStation(state.ship);
    drawCaches();
    drawAsteroids();
    drawBeams(state);
    drawShip(state.ship);
    drawParticles(dt);
    if (screen === SCREEN_TITLE) {
      drawHud(state, screen);
      drawTitleScreen(state, best);
    } else if (screen === SCREEN_PLAY) {
      drawHud(state, screen);
      if (state.ship.fuel <= 0) {
        ctx.textAlign = 'center';
        ctx.font = `bold 22px ${FONT}`;
        ctx.fillStyle = PALETTE.danger;
        ctx.fillText('⚠ OUT OF FUEL — DRIFTING ⚠', VIEW.width / 2, 96);
      }
    } else if (screen === SCREEN_PAUSED) {
      drawHud(state, screen);
      drawPausedScreen();
    } else if (screen === SCREEN_COMPLETE) {
      drawHud(state, screen);
      drawCompleteScreen(state, best);
    } else if (screen === SCREEN_OVER) {
      drawHud(state, screen);
      drawOverScreen(state, best);
    }
  }

  return {
    draw,
    worldFromScreen,
    spawnSparks(x, y, colour, count) { spawnParticles(x, y, colour, count, 260); },
  };
}

// Fuel level below which the HUD warns and the hint points home.
const FUEL_LOW = 30;
