// Canvas drawing: the star map, the ship and every screen. Nothing here touches the
// network or the world rules — it paints the state the world hands it. The HUD lives
// in hud.js now; this file owns the world itself. Particles are a small factory
// (spawn / update / draw) instead of a bare array with a coupled loop, and each
// site's special feature (ring, gate) draws through one drawSiteFeature helper.
import { FONT, PALETTE, SCAN, STATION, VIEW, WORLD } from './config.js';
import { formatClock } from './world.js';
import { makeRandom, range } from './random.js';
import { createHud } from './hud.js';

export { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './hud.js';
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './hud.js';

const KIND_COLOUR = { ore: PALETTE.ore, ice: PALETTE.ice, crystal: PALETTE.crystal };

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

/** Short-lived sparks and beam motes: spawn them, step their life, paint what's left. */
function createParticles(ctx, cam) {
  const list = [];
  function spawn(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, max: 0.7, colour, size: 2 + Math.random() * 2 });
    }
  }
  function push(p) {
    list.push(p);
  }
  function update(dt) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
  function draw() {
    for (const p of list) {
      ctx.globalAlpha = p.life / p.max;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  return { spawn, push, update, draw };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const sky = buildSky();
  const cam = { x: 0, y: 0 };
  const hud = createHud(canvas);
  const particles = createParticles(ctx, cam);
  let time = 0;

  function cameraFor(ship) {
    cam.x = Math.max(0, Math.min(WORLD.width - VIEW.width, ship.x - VIEW.width / 2));
    cam.y = Math.max(0, Math.min(WORLD.height - VIEW.height, ship.y - VIEW.height / 2));
  }

  function worldFromScreen(sx, sy) {
    return { x: sx + cam.x, y: sy + cam.y };
  }

  function onScreen(x, y, margin) {
    return x > cam.x - margin && x < cam.x + VIEW.width + margin && y > cam.y - margin && y < cam.y + VIEW.height + margin;
  }

  function drawBackdrop() {
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const neb of sky.nebulae) {
      if (!onScreen(neb.x, neb.y, neb.r)) continue;
      const grad = ctx.createRadialGradient(neb.x - cam.x, neb.y - cam.y, 0, neb.x - cam.x, neb.y - cam.y, neb.r);
      grad.addColorStop(0, neb.hue);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = grad;
      ctx.fillRect(neb.x - cam.x - neb.r, neb.y - cam.y - neb.r, neb.r * 2, neb.r * 2);
    }
    ctx.globalAlpha = 1;
    for (const star of sky.stars) {
      if (!onScreen(star.x, star.y, 4)) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2 + star.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = PALETTE.star;
      ctx.beginPath();
      ctx.arc(star.x - cam.x, star.y - cam.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Faint world-edge frame so the map reads as a bounded chart.
    ctx.strokeStyle = 'rgba(140, 170, 220, 0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0 - cam.x, 0 - cam.y, WORLD.width, WORLD.height);
  }

  /** The one thing that makes this world look different from the others. */
  function drawSiteFeature(site, sx, sy) {
    if (site.feature === 'ring') {
      ctx.strokeStyle = site.colours.light;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, site.radius * 1.7, site.radius * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (site.feature === 'gate') {
      ctx.strokeStyle = site.colours.glow;
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i += 1) {
        const a0 = time * 0.7 + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(sx, sy, site.radius * 0.55, a0, a0 + 1.1);
        ctx.stroke();
      }
      ctx.fillStyle = site.colours.light;
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSite(site, ship) {
    const sx = site.x - cam.x;
    const sy = site.y - cam.y;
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
    drawSiteFeature(site, sx, sy);
    // Scan ring while the beam holds, breathing gently so the lock reads as alive.
    if (site.scanProgress > 0) {
      const pulse = Math.sin(time * 6) * 3;
      ctx.strokeStyle = PALETTE.scan;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, site.radius + 18 + pulse, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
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
    const sx = STATION.x - cam.x;
    const sy = STATION.y - cam.y;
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

  function drawAsteroids(state) {
    for (const rock of state.asteroids) {
      if (!onScreen(rock.x, rock.y, rock.r + 10)) continue;
      const rx = rock.x - cam.x;
      const ry = rock.y - cam.y;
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

  function drawCaches(state) {
    for (const cache of state.caches) {
      if (cache.taken || !onScreen(cache.x, cache.y, 60)) continue;
      const cx = cache.x - cam.x;
      const cy = cache.y - cam.y + Math.sin(time * 2 + cache.bob) * 4;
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
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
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
    // Lock-on reticle around whatever the beam is working on.
    if (state.beam && state.beam.mode !== 'idle' && state.beam.site) {
      const target = state.beam.site;
      ctx.strokeStyle = state.beam.mode === 'scan' ? PALETTE.scan : KIND_COLOUR[target.kind];
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(target.x - cam.x, target.y - cam.y, target.radius + 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    if (state.scanningSite) {
      const site = state.scanningSite;
      ctx.strokeStyle = PALETTE.scan;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(ship.x - cam.x, ship.y - cam.y);
      ctx.lineTo(site.x - cam.x, site.y - cam.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      particles.spawn(site.x, site.y, PALETTE.scan, 1, 30);
    }
    if (state.harvestingSite) {
      const site = state.harvestingSite;
      ctx.strokeStyle = KIND_COLOUR[site.kind];
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ship.x - cam.x, ship.y - cam.y);
      ctx.lineTo(site.x - cam.x, site.y - cam.y);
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

  function draw(state, screen, best, dt) {
    time += dt;
    cameraFor(state.ship);
    drawBackdrop();
    for (const site of state.sites) drawSite(site, state.ship);
    drawStation(state.ship);
    drawCaches(state);
    drawAsteroids(state);
    drawBeams(state);
    drawShip(state.ship);
    particles.update(dt);
    particles.draw();
    hud.draw(state, screen, cam);
    if (screen === SCREEN_TITLE) {
      drawTitleScreen(state, best);
    } else if (screen === SCREEN_PLAY) {
      if (state.ship.fuel <= 0) {
        ctx.textAlign = 'center';
        ctx.font = `bold 22px ${FONT}`;
        ctx.fillStyle = PALETTE.danger;
        ctx.fillText('⚠ OUT OF FUEL — DRIFTING ⚠', VIEW.width / 2, 96);
      }
    } else if (screen === SCREEN_PAUSED) {
      drawPausedScreen();
    } else if (screen === SCREEN_COMPLETE) {
      drawCompleteScreen(state, best);
    } else if (screen === SCREEN_OVER) {
      drawOverScreen(state, best);
    }
  }

  return {
    draw,
    worldFromScreen,
    spawnSparks(x, y, colour, count) { particles.spawn(x, y, colour, count, 260); },
  };
}
