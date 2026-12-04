// Starlight Survey — the interface.
//
// One job: everything drawn in screen space. The flight HUD (score,
// charted worlds, fuel and hull, cargo, discovery log, star chart),
// the title screen and the two end screens. It reads the game state
// and draws; it never changes it.

import { MAP_HEIGHT, MAP_WIDTH, RESOURCES } from './config.js';

/** A translucent panel with a thin border. */
function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#060a18';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = 'rgba(140,180,220,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** A labelled horizontal bar, 0..1 filled. */
function bar(ctx, x, y, w, h, label, value, color, lowColor) {
  ctx.save();
  ctx.fillStyle = 'rgba(220,235,255,0.85)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  const fill = value < 0.25 && lowColor ? lowColor : color;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w * Math.max(0, Math.min(1, value))), h, 4);
  ctx.fill();
  ctx.fillStyle = '#eaf2ff';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(value * 100)}`, x + w + 30, y + h - 2);
  ctx.restore();
}

/** A clock reading, mm:ss, for log stamps. */
function clock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Shorten text with an ellipsis until it fits maxWidth. */
function ellipsize(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text.length;
  while (cut > 0 && ctx.measureText(`${text.slice(0, cut)}…`).width > maxWidth) cut--;
  return `${text.slice(0, cut)}…`;
}

/** The flight HUD: score, sites, tanks, cargo, log and star chart. */
export function drawHud(ctx, g, view) {
  const { w, h, t } = view;

  // Top-left: score and the seven sites.
  panel(ctx, 14, 12, 250, 64);
  ctx.save();
  ctx.fillStyle = 'rgba(210,228,255,0.75)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SCORE', 26, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText(String(Math.round(g.score)), 26, 62);
  ctx.fillStyle = 'rgba(210,228,255,0.75)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(`SITES  ${g.chartedCount}/7`, 150, 34);
  for (let i = 0; i < g.worlds.length; i++) {
    const world = g.worlds[i];
    ctx.fillStyle = world.charted ? '#7fe08a' : 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(156 + i * 15, 54, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Top-right: fuel and hull.
  panel(ctx, w - 264, 12, 250, 64);
  bar(ctx, w - 250, 30, 170, 10, 'FUEL', g.fuel / 100, '#7fd4ff', '#ff6a4d');
  bar(ctx, w - 250, 56, 170, 10, 'HULL', g.hull / 100, '#7fe08a', '#ff6a4d');

  // Cargo line, under the score.
  const cargo = g.cargo;
  panel(ctx, 14, 84, 250, 30);
  ctx.save();
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  let cx = 26;
  for (const key of ['ore', 'ice', 'crystal']) {
    const res = RESOURCES[key];
    ctx.fillStyle = res.color;
    ctx.fillText(`${res.short} ${Math.floor(cargo[key])}`, cx, 104);
    cx += key === 'crystal' ? 92 : 74;
  }
  ctx.restore();

  // Low fuel warning, flashing at the top centre.
  if (g.screen === 'play' && g.fuel < 20 && Math.floor(t * 2) % 2 === 0) {
    ctx.save();
    ctx.fillStyle = '#ff8a6a';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL — RETURN TO LANTERN STATION', w / 2, 34);
    ctx.restore();
  }

  // Discovery log, bottom-left: the last five finds.
  const entries = g.log.slice(-5);
  const logH = 26 + entries.length * 18;
  panel(ctx, 14, h - 14 - logH, 420, logH);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(210,228,255,0.8)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('DISCOVERY LOG', 26, h - 14 - logH + 18);
  ctx.font = '12px system-ui, sans-serif';
  entries.forEach((entry, i) => {
    const y = h - 14 - logH + 38 + i * 18;
    ctx.fillStyle = '#7fd4ff';
    ctx.fillText(clock(entry.t), 26, y);
    ctx.fillStyle = '#e8f2ff';
    ctx.fillText(ellipsize(ctx, entry.text, 352), 72, y);
  });
  ctx.restore();

  // Star chart, bottom-right: the whole Reach at a glance.
  const mapW = 200;
  const mapH = Math.round((mapW * MAP_HEIGHT) / MAP_WIDTH);
  const mapX = w - 14 - mapW;
  const mapY = h - 14 - mapH - 18;
  panel(ctx, mapX - 8, mapY - 8, mapW + 16, mapH + 34);
  ctx.save();
  ctx.fillStyle = 'rgba(210,228,255,0.8)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STAR CHART', mapX, mapY - 12 + 8);
  const sx = (x) => mapX + (x / MAP_WIDTH) * mapW;
  const sy = (y) => mapY + 8 + (y / MAP_HEIGHT) * mapH;
  ctx.strokeStyle = 'rgba(140,180,220,0.25)';
  ctx.strokeRect(mapX, mapY + 8, mapW, mapH);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(sx(g.station.x) - 3, sy(g.station.y) - 3, 6, 6);
  for (const world of g.worlds) {
    ctx.fillStyle = world.charted ? '#7fe08a' : '#e8f2ff';
    ctx.beginPath();
    ctx.arc(sx(world.x), sy(world.y), world.charted ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (!world.charted) {
      ctx.strokeStyle = 'rgba(232,242,255,0.6)';
      ctx.beginPath();
      ctx.arc(sx(world.x), sy(world.y), 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(sx(g.ship.x), sy(g.ship.y));
  ctx.rotate(g.ship.angle);
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // Scan progress, bottom-centre.
  if (g.scan !== null) {
    const world = g.worlds.find((x) => x.id === g.scan.worldId);
    if (world !== undefined) {
      const bw = 260;
      const bx = w / 2 - bw / 2;
      const by = h - 44;
      panel(ctx, bx - 12, by - 24, bw + 24, 52);
      ctx.save();
      ctx.fillStyle = '#bfe6ff';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`SCANNING ${world.name.toUpperCase()} — ${Math.round(g.scan.progress * 100)}%`, w / 2, by - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 8, 4);
      ctx.fill();
      ctx.fillStyle = '#7fd4ff';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw * g.scan.progress, 8, 4);
      ctx.fill();
      ctx.restore();
    }
  } else if (g.harvest !== null) {
    const world = g.worlds.find((x) => x.id === g.harvest.worldId);
    if (world !== undefined) {
      ctx.save();
      ctx.fillStyle = '#ffcf8a';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`TRACTOR BEAM — HAULING ${RESOURCES[world.resource].name.toUpperCase()}`, w / 2, h - 24);
      ctx.restore();
    }
  }

  // Controls hint, early in a run.
  if (g.screen === 'play' && g.elapsed < 25) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (25 - g.elapsed) / 5));
    ctx.fillStyle = 'rgba(210,228,255,0.85)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('W A S D fly · Mouse steers · Hold E to scan · Hold Space to harvest · M mutes sound', w / 2, h - 170);
    ctx.restore();
  }
}

/** The title screen: name, promise, controls, launch prompt. */
export function drawTitle(ctx, g, view) {
  const { w, h, t } = view;
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,12,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';

  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('T H E   L A N T E R N   R E A C H', w / 2, 128);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('STARLIGHT SURVEY', w / 2, 196);

  ctx.fillStyle = '#bfe6ff';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Pilot the survey ship Lanternwing across seven worlds —', w / 2, 232);
  ctx.fillText('chart them all, haul their riches home, and mind your fuel.', w / 2, 256);

  // The seven worlds, as a row of chips.
  const chips = g.worlds.map((world) => `${world.name} · ${RESOURCES[world.resource].short}`);
  ctx.font = '600 13px system-ui, sans-serif';
  const widths = chips.map((c) => ctx.measureText(c).width + 24);
  const total = widths.reduce((a, b) => a + b + 10, -10);
  let cx = w / 2 - total / 2;
  chips.forEach((chip, i) => {
    panel(ctx, cx, 292, widths[i], 30, 0.55);
    ctx.fillStyle = '#e8f2ff';
    ctx.fillText(chip, cx + widths[i] / 2, 312);
    cx += widths[i] + 10;
  });

  // Controls.
  const rows = [
    ['W A S D', 'thrust, turn and brake'],
    ['MOUSE', 'hold to steer and thrust toward the cursor'],
    ['E (hold)', 'run the scan beam — chart a nearby world'],
    ['SPACE (hold)', 'run the tractor beam — harvest its resource'],
    ['M', 'mute the sound'],
  ];
  ctx.textAlign = 'left';
  const colX = w / 2 - 250;
  rows.forEach((row, i) => {
    const y = 380 + i * 28;
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(row[0], colX, y);
    ctx.fillStyle = '#dfeaff';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(row[1], colX + 150, y);
  });

  if (Math.floor(t * 1.6) % 2 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRESS SPACE TO LAUNCH', w / 2, 566);
  }
  ctx.fillStyle = 'rgba(210,228,255,0.7)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Fuel burns when you thrust. Lantern Station refills your tanks; fuel caches drift in the dark. Rocks cost hull.', w / 2, 606);
  ctx.restore();
}

/** An end screen: survey complete, or the ship lost. */
export function drawEnd(ctx, g, view) {
  const { w, h, t } = view;
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,12,0.62)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';

  if (g.screen === 'complete') {
    ctx.fillStyle = '#7fe08a';
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.fillText('SURVEY COMPLETE', w / 2, 190);
    ctx.fillStyle = '#e8f2ff';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('All seven worlds of the Lantern Reach are charted. The Reach is yours.', w / 2, 226);

    ctx.fillStyle = 'rgba(210,228,255,0.8)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('FINAL SCORE', w / 2, 292);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText(String(g.finalScore), w / 2, 352);

    ctx.fillStyle = '#dfeaff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Survey points  ${Math.round(g.score)}      Time bonus  +${g.timeBonus}`, w / 2, 392);
    const cargo = g.cargo;
    ctx.fillText(
      `Cargo hauled — ${RESOURCES.ore.short} ${Math.floor(cargo.ore)}  ·  ${RESOURCES.ice.short} ${Math.floor(cargo.ice)}  ·  ${RESOURCES.crystal.short} ${Math.floor(cargo.crystal)}`,
      w / 2, 420,
    );
    ctx.fillText(`Survey time  ${clock(g.elapsed)}      Hull remaining  ${Math.round(g.hull)}%`, w / 2, 448);
  } else {
    ctx.fillStyle = '#ff8a6a';
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.fillText('MISSION LOST', w / 2, 190);
    ctx.fillStyle = '#e8f2ff';
    ctx.font = '17px system-ui, sans-serif';
    const reason = g.endReason === 'hull'
      ? 'The Lanternwing broke apart on the rocks — hull at zero.'
      : 'The survey ended before its time.';
    ctx.fillText(reason, w / 2, 226);
    ctx.fillStyle = 'rgba(210,228,255,0.8)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('SCORE', w / 2, 292);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText(String(Math.round(g.score)), w / 2, 352);
    ctx.fillStyle = '#dfeaff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Worlds charted  ${g.chartedCount}/7      Survey time  ${clock(g.elapsed)}`, w / 2, 392);
  }

  if (Math.floor(t * 1.6) % 2 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE TO FLY AGAIN', w / 2, 520);
  }
  ctx.restore();
}
