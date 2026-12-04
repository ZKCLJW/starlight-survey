// The HUD: top bar (fuel/hull bars, score, cargo), the discovery log, the star-chart
// minimap and the context hint. Pure canvas painting over the world state — it never
// touches the rules. Extracted from render.js so the world painter and the HUD evolve
// separately. Two additions over the old in-render HUD: the minimap marks the drifting
// fuel caches (gold diamonds) and draws a dashed guide line from the ship to the
// nearest uncharted world, and the log panel carries a survey-progress line so the
// player can see sites charted and cargo hauled at a glance.
//
// The screen names live here because the HUD needs them for the hint and the guide
// line; render.js re-exports them so main.js and shots.js keep importing from there.
import { FONT, FUEL, HARVEST, MINIMAP, PALETTE, SCAN, STATION, VIEW, WORLD } from './config.js';
import { formatClock } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_OVER = 'over';

const KIND_COLOUR = { ore: PALETTE.ore, ice: PALETTE.ice, crystal: PALETTE.crystal };

/** Nearest site passing `predicate`, with its edge distance from the ship. */
function nearestSite(state, predicate) {
  let best = null;
  let bestD = Infinity;
  for (const site of state.sites) {
    if (!predicate(site)) continue;
    const d = Math.hypot(state.ship.x - site.x, state.ship.y - site.y) - site.radius;
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best ? { site: best, edge: bestD } : null;
}

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');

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

  function drawTopBar(state) {
    const ship = state.ship;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, VIEW.width, 64);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.beginPath();
    ctx.moveTo(0, 64.5);
    ctx.lineTo(VIEW.width, 64.5);
    ctx.stroke();
    bar(16, 34, 170, 12, ship.fuel / FUEL.max, ship.fuel < FUEL.lowWarn ? PALETTE.danger : PALETTE.fuel, 'FUEL', `${Math.floor(ship.fuel)}`);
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
  }

  function drawLogPanel(state) {
    const entries = state.log.slice(-5);
    const x = 16;
    const y = 78;
    const w = 460;
    const h = 52 + entries.length * 20;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x, y, w, h);
    ctx.textAlign = 'left';
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillStyle = PALETTE.scan;
    ctx.fillText('— DISCOVERY LOG —', x + 10, y + 20);
    // Survey progress: sites charted and total cargo hauled, always visible.
    const hauled = Math.floor(state.cargo.ore + state.cargo.ice + state.cargo.crystal);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`SURVEY ${state.scannedCount}/7  ·  CARGO ${hauled} units`, x + 10, y + 40);
    entries.forEach((entry, i) => {
      ctx.fillStyle = i === entries.length - 1 ? PALETTE.bright : PALETTE.muted;
      ctx.fillText(`${formatClock(entry.at)}  ${entry.text}`, x + 10, y + 62 + i * 20);
    });
  }

  function drawMinimap(state, screen, camera) {
    const w = MINIMAP.width;
    const h = MINIMAP.height;
    const x = VIEW.width - w - MINIMAP.margin;
    const y = VIEW.height - h - MINIMAP.margin;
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
    // Guide line to the nearest uncharted world, while playing.
    if (screen === SCREEN_PLAY) {
      const target = nearestSite(state, (site) => !site.scanned);
      if (target) {
        ctx.strokeStyle = PALETTE.scan;
        ctx.globalAlpha = 0.55;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + state.ship.x * sx, y + state.ship.y * sy);
        ctx.lineTo(x + target.site.x * sx, y + target.site.y * sy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }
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
    // Drifting fuel caches, gold diamonds so they read as pickups, not worlds.
    for (const cache of state.caches) {
      if (cache.taken) continue;
      const cx = x + cache.x * sx;
      const cy = y + cache.y * sy;
      ctx.fillStyle = PALETTE.fuel;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4);
      ctx.lineTo(cx + 4, cy);
      ctx.lineTo(cx, cy + 4);
      ctx.lineTo(cx - 4, cy);
      ctx.closePath();
      ctx.fill();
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
    ctx.strokeRect(x + camera.x * sx, y + camera.y * sy, VIEW.width * sx, VIEW.height * sy);
  }

  function drawHint(state, screen) {
    const ship = state.ship;
    let hint = 'W thrust · A/D turn · S brake · E scan · hold SPACE harvest · P pause';
    if (state.scanningSite) hint = `SCANNING ${state.scanningSite.name.toUpperCase()}… hold the beam steady`;
    else if (state.harvestingSite) hint = `HARVESTING ${state.harvestingSite.resource.toUpperCase()}…`;
    else if (state.refuelling) hint = 'REFUELLING at Lantern Station…';
    else if (ship.fuel < FUEL.lowWarn) hint = '⚠ FUEL LOW — return to Lantern Station (gold square on the chart)';
    else {
      const near = nearestSite(state, (site) => !site.scanned);
      if (near && near.edge < SCAN.range) hint = `Press E — SCAN ${near.site.name.toUpperCase()}`;
      else {
        const harv = nearestSite(state, (site) => site.scanned && site.remaining > 0);
        if (harv && harv.edge < HARVEST.range) hint = `Hold SPACE — HARVEST ${harv.site.resource.toUpperCase()}`;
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

  /** Beam meter above the hint: scan-lock percent, or resource left while harvesting. */
  function drawBeamMeter(state) {
    const beam = state.beam;
    if (!beam || beam.mode === 'idle' || !beam.site) return;
    const w = 260;
    const x = (VIEW.width - w) / 2;
    const y = VIEW.height - 68;
    const frac = Math.min(1, Math.max(0, beam.progress));
    const colour = beam.mode === 'scan' ? PALETTE.scan : KIND_COLOUR[beam.site.kind];
    const label = beam.mode === 'scan'
      ? `SCAN LOCK ${Math.floor(frac * 100)}% — ${beam.site.name.toUpperCase()}`
      : `${beam.site.resource.toUpperCase()} — ${Math.floor(beam.site.remaining)} LEFT`;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, w, 10);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 1, y + 1, (w - 2) * frac, 8);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, 10);
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.bright;
    ctx.fillText(label, VIEW.width / 2, y - 6);
  }

  function draw(state, screen, camera) {
    drawTopBar(state);
    drawLogPanel(state);
    drawMinimap(state, screen, camera);
    // The context hint belongs to play, not to the end screens.
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_TITLE) {
      drawBeamMeter(state);
      drawHint(state, screen);
    }
  }

  return { draw };
}
