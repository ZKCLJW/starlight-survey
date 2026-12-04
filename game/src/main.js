// Starlight Survey — bootstrap and game loop.
//
// One job: wire the pieces together. It creates the canvas, the game,
// the input and the sound, runs the frame loop, drains the game's
// event queue into sound effects, and exposes the public handles the
// test tools use: window.__survey (state, warp, forceEnd) and the
// screenshot flags window.__shotReady and window.__shotState.

import { SHOT_TIME } from './config.js';
import { createInput } from './input.js';
import { createSound } from './audio.js';
import { cameraFor, drawGame } from './render.js';
import { applyShotScene } from './shots.js';
import {
  createGame, endRun, snapshot, updateGame, warpShip,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = createGame();
const input = createInput(canvas);
input.attach();
const sound = createSound();

/** Sound starts on the first gesture, as browsers require. */
function unlockSound() {
  sound.unlock();
}
window.addEventListener('keydown', unlockSound);
window.addEventListener('pointerdown', unlockSound);

/** Fit the canvas to the window, honouring the display density. */
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  game.viewW = w;
  game.viewH = h;
}
window.addEventListener('resize', resize);
resize();

// A shot query parameter selects one of the fixed screenshot scenes.
const shotName = new URLSearchParams(window.location.search).get('shot');
let shotSummary = null;
let shotReported = false;
if (shotName !== null) {
  shotSummary = applyShotScene(game, shotName);
}

/** The public handle the smoke test drives. */
window.__survey = {
  /** The current game state as a plain object. */
  state() {
    return snapshot(game);
  },
  /** Move the ship to x, y at rest, without spending fuel. */
  warp(x, y) {
    warpShip(game, x, y);
  },
  /** End the run for a reason such as 'hull'. */
  forceEnd(reason) {
    endRun(game, reason);
  },
};
window.survey = window.__survey;

/** Turn one game event into its sound. */
function playEvent(event) {
  switch (event) {
    case 'click':
      sound.click();
      break;
    case 'charted':
      sound.charted();
      break;
    case 'harvestTick':
      sound.harvestTick();
      break;
    case 'pickup':
      sound.pickup();
      break;
    case 'hit':
      sound.hit();
      break;
    case 'complete':
      sound.complete();
      break;
    case 'gameOver':
      sound.gameOver();
      break;
    case 'scanTick':
      sound.scanTick(game.scan !== null ? game.scan.progress : 0);
      break;
    default:
      break;
  }
}

let last = performance.now();

/** One frame: step the world, sound it, draw it. */
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  const w = game.viewW;
  const h = game.viewH;
  const cam = cameraFor(game, w, h);
  input.mouse.worldX = input.mouse.x + cam.x;
  input.mouse.worldY = input.mouse.y + cam.y;

  if (input.wasPressed('KeyM')) sound.setMuted(!sound.isMuted());

  if (!game.frozen) {
    updateGame(game, input, dt);
    for (const event of game.events.splice(0)) playEvent(event);
    sound.setThrust(game.ship.thrusting && game.screen === 'play');
  }

  const t = game.frozen ? SHOT_TIME : now / 1000;
  drawGame(ctx, game, { w, h, t });
  input.endFrame();

  if (shotSummary !== null && !shotReported) {
    shotReported = true;
    window.__shotState = shotSummary;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
