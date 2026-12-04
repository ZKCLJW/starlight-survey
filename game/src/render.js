// Starlight Survey — canvas rendering.
//
// One job: turn the game state into a picture. World-space drawing
// (stars, nebulae, station, caches, worlds, rocks, ship, beams,
// particles) runs under the camera transform; the interface is drawn
// in screen space by hud.js. All art is drawn in code; nothing is
// loaded from anywhere.

import { MAP_HEIGHT, MAP_WIDTH, RESOURCES, SHIP } from './config.js';
import { hash2 } from './random.js';
import { drawEnd, drawHud, drawTitle } from './hud.js';

/** The camera's top-left corner in world units, clamped to the chart. */
export function cameraFor(g, w, h) {
  let x = g.ship.x - w / 2;
  let y = g.ship.y - h / 2;
  if (w >= MAP_WIDTH) x = (MAP_WIDTH - w) / 2;
  else x = Math.max(0, Math.min(MAP_WIDTH - w, x));
  if (h >= MAP_HEIGHT) y = (MAP_HEIGHT - h) / 2;
  else y = Math.max(0, Math.min(MAP_HEIGHT - h, y));
  return { x, y };
}

/** Whether a world-space circle is visible in the current view. */
function onScreen(cam, w, h, x, y, r) {
  return x + r >= cam.x && x - r <= cam.x + w && y + r >= cam.y && y - r <= cam.y + h;
}

/** A soft radial glow centred on a point. */
function glow(ctx, x, y, r, color, alpha) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** The deep-space backdrop: gradient, nebulae, two star layers. */
function drawBackground(ctx, g, cam, w, h, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#04060f');
  grad.addColorStop(0.55, '#070b1d');
  grad.addColorStop(1, '#0a1030');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const blob of g.nebulae) {
    if (!onScreen(cam, w, h, blob.x, blob.y, blob.r)) continue;
    glow(ctx, blob.x, blob.y, blob.r, blob.color, blob.alpha);
  }
  ctx.restore();

  // Far stars drift slower than the camera: a parallax layer.
  for (const s of g.stars.far) {
    const sx = (((s.x - cam.x * 0.3) % w) + w) % w;
    const sy = (((s.y - cam.y * 0.3) % h) + h) % h;
    ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 1.4 + s.tw);
    ctx.fillStyle = s.warm ? '#ffd9a0' : '#cfe4ff';
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const s of g.stars.near) {
    if (!onScreen(cam, w, h, s.x, s.y, 4)) continue;
    ctx.globalAlpha = 0.5 + 0.45 * Math.sin(t * 2 + s.tw);
    ctx.fillStyle = s.warm ? '#ffe2b0' : '#dfeaff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** The Lantern Station: hub, docking arms, beacon, refill ring. */
function drawStation(ctx, g, cam, w, h, t) {
  const s = g.station;
  if (!onScreen(cam, w, h, s.x, s.y, 260)) return;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.strokeStyle = 'rgba(127,212,255,0.16)';
  ctx.setLineDash([8, 10]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 235, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#8fb8cc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1c3448';
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    ctx.strokeStyle = '#7fa8bc';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
    ctx.lineTo(Math.cos(a) * 78, Math.sin(a) * 78);
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 80, Math.sin(a) * 80, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const blink = 0.5 + 0.5 * Math.sin(t * 3);
  glow(ctx, 0, 0, 60 + blink * 20, '#7fd4ff', 0.10 + blink * 0.08);
  ctx.fillStyle = '#eaf6ff';
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bfe6ff';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LANTERN STATION', 0, -58);
  ctx.restore();
}

/** A drifting fuel cache: a glowing canister with a pulsing ring. */
function drawCaches(ctx, g, cam, w, h, t) {
  for (const c of g.caches) {
    if (c.taken || !onScreen(cam, w, h, c.x, c.y, 60)) continue;
    const bob = Math.sin(t * 1.6 + c.phase) * 4;
    const y = c.y + bob;
    glow(ctx, c.x, y, 44, '#7fd4ff', 0.16 + 0.08 * Math.sin(t * 2 + c.phase));
    ctx.save();
    ctx.translate(c.x, y);
    ctx.fillStyle = '#12303f';
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -15, 22, 30, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(-11, -4, 22, 8);
    ctx.fillStyle = '#bfe6ff';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FUEL', 0, 30);
    ctx.restore();
  }
}

/** Surface markings, seeded per world so they never move. */
function drawSurface(ctx, world, t) {
  const { radius: r } = world;
  const p = world.palette;
  for (let i = 0; i < 14; i++) {
    const hx = hash2(world.x, i * 13 + 1);
    const hy = hash2(world.y, i * 29 + 5);
    const a = hx * Math.PI * 2;
    const dist = hy * r * 0.82;
    const mx = Math.cos(a) * dist;
    const my = Math.sin(a) * dist;
    const size = 4 + hash2(i, world.x) * r * 0.16;
    if (world.kind === 'lava') {
      ctx.strokeStyle = p.light;
      ctx.globalAlpha = 0.55 + hash2(i, 3) * 0.4;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(mx, my, size, hash2(i, 7) * 3, hash2(i, 11) * 3 + 2.4);
      ctx.stroke();
    } else if (world.kind === 'ocean') {
      ctx.strokeStyle = p.light;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(mx, my, size * 1.4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (world.kind === 'dune') {
      ctx.strokeStyle = p.land;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(mx - size, my);
      ctx.quadraticCurveTo(mx, my - size * 0.5, mx + size, my);
      ctx.stroke();
    } else if (world.kind === 'jungle') {
      ctx.fillStyle = hash2(i, 17) > 0.5 ? p.land : p.light;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(mx, my, size * 0.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (world.kind === 'ice') {
      ctx.strokeStyle = '#5f7d95';
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx - size, my - size * 0.4);
      ctx.lineTo(mx + size * 0.6, my + size * 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (world.kind === 'anomaly') {
    for (let i = 0; i < 3; i++) {
      const a0 = t * 0.7 + (i * Math.PI * 2) / 3;
      ctx.strokeStyle = p.light;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.45 + i * 0.2), a0, a0 + 2.1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

/** One world: glow, body, surface, ring, label and chart mark. */
function drawWorld(ctx, world, cam, w, h, t) {
  if (!onScreen(cam, w, h, world.x, world.y, world.radius + 90)) return;
  const { radius: r } = world;
  const p = world.palette;
  glow(ctx, world.x, world.y, r * 2.1, p.glow, world.kind === 'anomaly' ? 0.22 + 0.06 * Math.sin(t * 2) : 0.14);

  ctx.save();
  ctx.translate(world.x, world.y);
  if (world.kind === 'ringed') {
    ctx.strokeStyle = 'rgba(232,184,120,0.55)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.7, r * 0.42, -0.35, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
  grad.addColorStop(0, p.light);
  grad.addColorStop(0.45, p.base);
  grad.addColorStop(1, p.deep);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  drawSurface(ctx, world, t);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  if (world.kind === 'ringed') {
    ctx.strokeStyle = 'rgba(232,184,120,0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.7, r * 0.42, -0.35, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,230,180,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.45, r * 0.36, -0.35, 0, Math.PI);
    ctx.stroke();
  }
  if (world.charted) {
    ctx.strokeStyle = '#7fe08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (world.scanProgress > 0 && !world.charted) {
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, -Math.PI / 2, -Math.PI / 2 + world.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Name and resource tags only when the world's centre is on screen,
  // so a world peeking in at the frame edge never leaves clipped text.
  const labelY = world.y - r - 14;
  const labelOnScreen = world.x >= cam.x - 10 && world.x <= cam.x + w + 10
    && labelY >= cam.y && labelY <= cam.y + h;
  if (labelOnScreen) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillStyle = world.charted ? '#9fe8a8' : '#e8f2ff';
    ctx.fillText(world.name.toUpperCase(), world.x, labelY);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(210,228,255,0.75)';
    const resource = RESOURCES[world.resource];
    ctx.fillText(
      world.charted ? `CHARTED · ${resource.name.toUpperCase()}` : resource.name.toUpperCase(),
      world.x, world.y - r - 30,
    );
    ctx.restore();
  }
}

/** The drifting rocks of the belt. */
function drawAsteroids(ctx, g, cam, w, h) {
  for (const rock of g.asteroids) {
    if (!onScreen(cam, w, h, rock.x, rock.y, rock.r + 10)) continue;
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.rot);
    ctx.beginPath();
    for (let i = 0; i < rock.verts.length; i++) {
      const a = (i / rock.verts.length) * Math.PI * 2;
      const rr = rock.r * rock.verts[i];
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#5d6068';
    ctx.fill();
    ctx.strokeStyle = '#3a3d44';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(-rock.r * 0.25, -rock.r * 0.2, rock.r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** The Lanternwing: a dart hull, canopy, fins and engine flame. */
function drawShip(ctx, g, t) {
  const ship = g.ship;
  ctx.save();
  ctx.translate(ship.x, ship.y);
  glow(ctx, 0, 0, 64, '#ffd98a', 0.10);
  ctx.rotate(ship.angle);
  if (g.invuln > 0 && Math.floor(t * 12) % 2 === 0) ctx.globalAlpha = 0.45;
  if (ship.thrusting) {
    const flick = 14 + Math.sin(t * 42) * 5 + Math.random() * 4;
    const flame = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    flame.addColorStop(0, 'rgba(255,200,90,0.95)');
    flame.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.lineTo(-14 - flick, 0);
    ctx.lineTo(-13, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#dfe8f2';
  ctx.strokeStyle = '#7d92a8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-16, -4);
  ctx.lineTo(-16, 4);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#9fb8cc';
  ctx.beginPath();
  ctx.moveTo(-6, -11);
  ctx.lineTo(-18, -17);
  ctx.lineTo(-16, -6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-6, 11);
  ctx.lineTo(-18, 17);
  ctx.lineTo(-16, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7fd4ff';
  ctx.beginPath();
  ctx.ellipse(7, 0, 6, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(18, 0, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The scan beam or the tractor beam, ship to world. */
function drawBeam(ctx, g, t) {
  const beam = g.beam;
  if (beam === null) return;
  const ship = g.ship;
  const sx = ship.x + Math.cos(ship.angle) * 20;
  const sy = ship.y + Math.sin(ship.angle) * 20;
  const mx = (sx + beam.x) / 2 + Math.sin(t * 9) * 5;
  const my = (sy + beam.y) / 2 + Math.cos(t * 9) * 5;
  const color = beam.kind === 'scan' ? '#7fd4ff' : '#ffb347';
  ctx.save();
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = color;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(mx, my, beam.x, beam.y);
  ctx.stroke();
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(mx, my, beam.x, beam.y);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(beam.x, beam.y, 5 + Math.sin(t * 10) * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Sparks, exhaust and harvest motes. */
function drawParticles(ctx, g) {
  for (const p of g.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Draw one frame: the world under the camera, then the interface in
 * screen space. view carries the canvas size and the render moment;
 * frozen scenes pass a fixed moment so they never drift.
 */
export function drawGame(ctx, g, view) {
  const { w, h, t } = view;
  const cam = cameraFor(g, w, h);
  g.camX = cam.x;
  g.camY = cam.y;
  const shakeX = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
  const shakeY = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;

  drawBackground(ctx, g, cam, w, h, t);
  ctx.save();
  ctx.translate(-cam.x + shakeX, -cam.y + shakeY);
  drawStation(ctx, g, cam, w, h, t);
  drawCaches(ctx, g, cam, w, h, t);
  for (const world of g.worlds) drawWorld(ctx, world, cam, w, h, t);
  drawAsteroids(ctx, g, cam, w, h);
  drawShip(ctx, g, t);
  drawBeam(ctx, g, t);
  drawParticles(ctx, g);
  ctx.restore();

  if (g.screen === 'title') drawTitle(ctx, g, view);
  else if (g.screen === 'over' || g.screen === 'complete') {
    drawHud(ctx, g, view);
    drawEnd(ctx, g, view);
  } else {
    drawHud(ctx, g, view);
  }
}
