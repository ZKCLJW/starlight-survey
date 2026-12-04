// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there.
//
// The screens are a small state machine, not an if-chain: each screen declares what
// confirm / pause / restart do (ACTIONS), what happens on entry (ENTER), and go()
// is the only place the screen changes — it runs the exit side effect (cut the engine
// hum when leaving play) and the entry side effect. World events likewise route
// through a dispatch table (EVENT_HANDLERS) instead of a chain of ifs, so adding a
// sound or an announcement is one table row.
//
// ?seed=N fixes the star map. ?shot=start|play|scan|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot. window.__survey exposes the live state for smoke tests.
import { BEST_KEY, STEP } from './config.js';
import { makeRandom } from './random.js';
import {
  EVENT_CACHE, EVENT_COMPLETE, EVENT_DAMAGE, EVENT_DISCOVER, EVENT_HARVEST,
  EVENT_OVER, EVENT_REFUEL, EVENT_SCAN_TICK, createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const s = world.state;
  window.__shotState = {
    screen: scene.screen,
    score: Math.floor(s.score),
    scanned: s.scannedCount,
    cargo: {
      ore: Math.floor(s.cargo.ore),
      ice: Math.floor(s.cargo.ice),
      crystal: Math.floor(s.cargo.crystal),
    },
    fuel: Math.round(s.ship.fuel),
    hull: Math.round(s.ship.hull),
    time: Math.round(s.time),
    complete: s.complete,
    over: s.over,
    log: s.log.length,
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let restartKey = false;
  let lastScanTick = 0;
  let lastHarvestTick = 0;
  let lastRefuelTick = 0;

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR' && !event.repeat) restartKey = true;
  });

  // Screen readers (and anyone watching the page's text) hear the screen changes and each discovery.
  function announce(message) {
    status.textContent = message;
  }

  // --- screen transitions: go() is the only way the screen changes. ---
  function bankBest() {
    if (world.state.score > best) {
      best = Math.floor(world.state.score);
      saveBest(best);
    }
  }

  /** What entering each screen does: sound, and the announcement for it. */
  const ENTER = {
    [SCREEN_PLAY]: (prev) => {
      if (prev === SCREEN_TITLE || prev === SCREEN_OVER) announce('Playing. Chart all 7 worlds. Watch your fuel.');
      else if (prev === SCREEN_COMPLETE) announce('Keep exploring the Reach.');
      else announce('Playing.');
    },
    [SCREEN_PAUSED]: () => announce('Paused.'),
    [SCREEN_COMPLETE]: () => {
      audio.complete();
      announce(`Survey complete. Score ${Math.floor(world.state.score)}. Best ${best}.`);
    },
    [SCREEN_OVER]: () => {
      audio.gameOver();
      const reason = world.state.overReason === 'hull' ? 'Ship lost.' : 'Stranded out of fuel.';
      announce(`Game over. ${reason} Score ${Math.floor(world.state.score)}. Best ${best}.`);
    },
  };

  function go(next) {
    if (next === screen) return;
    const prev = screen;
    screen = next;
    if (prev === SCREEN_PLAY) audio.thrust(0);
    const enter = ENTER[next];
    if (enter) enter(prev);
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    // A fresh run gets fresh tick throttles, so the first beam hum is not swallowed.
    lastScanTick = 0;
    lastHarvestTick = 0;
    lastRefuelTick = 0;
    go(SCREEN_PLAY);
  }

  function endGame() {
    if (screen === SCREEN_OVER) return;
    bankBest();
    go(SCREEN_OVER);
  }

  function completeGame() {
    bankBest();
    go(SCREEN_COMPLETE);
  }

  /** What confirm / pause / restart do on each screen. A missing row means "ignore". */
  const ACTIONS = {
    [SCREEN_TITLE]: { confirm: startGame },
    [SCREEN_PLAY]: { pause: () => go(SCREEN_PAUSED) },
    [SCREEN_PAUSED]: { confirm: () => go(SCREEN_PLAY), pause: () => go(SCREEN_PLAY) },
    [SCREEN_COMPLETE]: { confirm: () => go(SCREEN_PLAY), restart: startGame },
    [SCREEN_OVER]: { confirm: startGame, restart: startGame },
  };

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    const table = ACTIONS[screen] ?? {};
    if (restartKey) {
      restartKey = false;
      if (table.restart) table.restart();
      return;
    }
    if ((actions & ACTION_CONFIRM) && table.confirm) {
      table.confirm();
      return;
    }
    if ((actions & ACTION_PAUSE) && table.pause) table.pause();
  }

  // --- world events: one table row per event bit. ---
  /** Tick sounds are throttled in game time so a held beam hums instead of buzzing. */
  function throttled(lastAt, minGap, fn) {
    const now = world.state.time;
    if (now - lastAt < minGap) return lastAt;
    fn();
    return now;
  }

  const EVENT_HANDLERS = [
    [EVENT_DISCOVER, (state) => {
      audio.discover();
      announce(state.log[state.log.length - 1].text);
    }],
    [EVENT_COMPLETE, () => completeGame()],
    [EVENT_DAMAGE, (state) => {
      audio.damage();
      renderer.spawnSparks(state.ship.x, state.ship.y, '#ffb02e', 18);
      announce(`Hull strike. Hull ${Math.floor(state.ship.hull)}.`);
    }],
    [EVENT_CACHE, () => {
      audio.cache();
      announce('Fuel cache recovered.');
    }],
  ];

  function playEvents(events) {
    const state = world.state;
    for (const [bit, handler] of EVENT_HANDLERS) {
      if (events & bit) handler(state);
    }
    if (events & EVENT_SCAN_TICK) {
      lastScanTick = throttled(lastScanTick, 0.15, () => audio.scanTick());
    }
    if (events & EVENT_HARVEST) {
      lastHarvestTick = throttled(lastHarvestTick, 0.12, () => audio.harvestTick());
    }
    if (events & EVENT_REFUEL) {
      lastRefuelTick = throttled(lastRefuelTick, 0.4, () => audio.refuel());
    }
  }

  /** One fixed step of the running game: read input, advance the world, play its events. */
  function stepPlay() {
    const frameInput = input.read();
    frameInput.mouseWorld = renderer.worldFromScreen(frameInput.mouse.x, frameInput.mouse.y);
    const events = world.step(STEP, frameInput, false);
    audio.thrust(world.state.ship.thrusting ? 1 : 0);
    playEvents(events);
    if (events & EVENT_OVER || world.state.over) endGame();
  }

  /** Which screens advance the simulation on a fixed step, and how. */
  const STEPPERS = {
    [SCREEN_TITLE]: () => world.step(STEP, null, true),
    [SCREEN_PLAY]: stepPlay,
  };

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    const stepper = STEPPERS[screen];
    if (stepper) {
      while (accumulator >= STEP && STEPPERS[screen] === stepper) {
        stepper();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, 1 / 60);
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) go(SCREEN_PAUSED);
  });

  // First gesture unlocks the audio context.
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  // Test hooks: the smoke test drives the real game through these.
  window.__survey = {
    state() {
      const s = world.state;
      return {
        screen,
        score: Math.floor(s.score),
        fuel: Math.round(s.ship.fuel),
        hull: Math.round(s.ship.hull),
        scanned: s.scannedCount,
        cargo: {
          ore: Math.floor(s.cargo.ore),
          ice: Math.floor(s.cargo.ice),
          crystal: Math.floor(s.cargo.crystal),
        },
        x: Math.round(s.ship.x),
        y: Math.round(s.ship.y),
        time: Math.round(s.time),
        over: s.over,
        complete: s.complete,
        log: s.log.length,
      };
    },
    warp(x, y) {
      world.warp(x, y);
    },
    forceEnd(reason) {
      world.forceEnd(reason);
    },
  };

  announce('Starlight Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
