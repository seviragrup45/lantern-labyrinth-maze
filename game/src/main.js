// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens: title,
// play, paused, finish. Keyboard glides the orb; clicking a maze cell sets a
// waypoint path; clicking a button presses it.
//
// ?seed=N fixes the labyrinth. ?shot=start|play|map|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, BUTTONS, STEP } from './config.js';
import { freshSeed } from './random.js';
import { createWorld, EVENT_CRYSTAL, EVENT_FINISH, EVENT_LOCKED, EVENT_TRAP } from './world.js';
import {
  ACTION_CONFIRM, ACTION_HINT, ACTION_NEW, ACTION_PAUSE, ACTION_RESTART,
  ACTION_STAGE1, ACTION_STAGE2, ACTION_STAGE3, createInput,
} from './input.js';
import { cellAtPoint, createRenderer, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : freshSeed();

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
world.loadLevel(0, seed);
const renderer = createRenderer(canvas);

function readBest(levelIndex) {
  try {
    const all = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
    return Number(all[levelIndex]) || 0;
  } catch {
    return 0;
  }
}

function saveBest(levelIndex, seconds) {
  try {
    const all = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
    if (!all[levelIndex] || seconds < all[levelIndex]) {
      all[levelIndex] = seconds;
      window.localStorage.setItem(BEST_KEY, JSON.stringify(all));
    }
  } catch {
    // Storage can be off (private windows): best times then last this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, seed);
  let painted = 0;
  function paint() {
    renderer.draw(world, { screen: scene.screen, best: scene.best, hoverCell: null, hoverButton: null });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toLogical);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startStage(levelIndex, stageSeed) {
    world.loadLevel(levelIndex, stageSeed);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Stage ${levelIndex + 1}, ${world.state.level.name}. Find ${world.state.crystals.length} gate crystals, then reach the golden exit gate.`);
  }

  function finishStage() {
    screen = SCREEN_FINISH;
    saveBest(world.state.levelIndex, world.state.finishTime);
    announce(`Gate reached in ${world.state.finishTime.toFixed(1)} seconds, ${world.state.steps} steps, score ${world.score()}.`);
  }

  function buttonAt(point) {
    const buttons = BUTTONS[screen] || [];
    return buttons.find((b) => point.x >= b.x && point.x <= b.x + b.width
      && point.y >= b.y && point.y <= b.y + b.height) || null;
  }

  function pressButton(id) {
    const levelIndex = world.state.levelIndex;
    if (id === 'start') startStage(levelIndex, world.state.seed);
    else if (id === 'level1') startStage(0, seed);
    else if (id === 'level2') startStage(1, seed);
    else if (id === 'level3') startStage(2, seed);
    else if (id === 'next') startStage(Math.min(2, levelIndex + 1), freshSeed());
    else if (id === 'again') startStage(levelIndex, freshSeed());
    else if (id === 'title') {
      world.loadLevel(levelIndex, freshSeed());
      screen = SCREEN_TITLE;
    } else if (id === 'resume') screen = SCREEN_PLAY;
    else if (id === 'restart') startStage(levelIndex, world.state.seed);
  }

  function handleClick(point) {
    if (!point) return;
    const button = buttonAt(point);
    if (button) {
      pressButton(button.id);
      return;
    }
    if (screen === SCREEN_PLAY) {
      const cell = cellAtPoint(world.state.level, point.x, point.y);
      if (cell) world.walkTo(cell.x, cell.y);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (!actions) return;
    const levelIndex = world.state.levelIndex;
    if (actions & ACTION_STAGE1) startStage(0, seed);
    else if (actions & ACTION_STAGE2) startStage(1, seed);
    else if (actions & ACTION_STAGE3) startStage(2, seed);
    else if (actions & ACTION_NEW && screen !== SCREEN_TITLE) startStage(levelIndex, freshSeed());
    else if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_FINISH)) {
      startStage(levelIndex, world.state.seed);
    } else if (actions & ACTION_HINT && screen === SCREEN_PLAY) {
      world.useHint();
      announce(world.state.message);
    }
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startStage(levelIndex, world.state.seed);
    else if (actions & ACTION_CONFIRM && screen === SCREEN_FINISH) pressButton('next');
  }

  function step() {
    world.setHeldDir(screen === SCREEN_PLAY ? input.direction() : null);
    const events = world.step(STEP);
    if (events & EVENT_FINISH) finishStage();
    else if (events & EVENT_CRYSTAL) announce(world.state.message);
    else if (events & EVENT_TRAP) announce(world.state.message);
    else if (events & EVENT_LOCKED) announce(world.state.message);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick(input.takeClick());
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // Title, pause and finish still breathe: glow and twinkle advance,
      // but the run clock does not.
      if (screen === SCREEN_TITLE) world.state.time += STEP;
    }
    const hover = input.hoverPoint();
    const hoverButton = hover ? buttonAt(hover) : null;
    renderer.draw(world, {
      screen,
      best: readBest(world.state.levelIndex),
      hoverCell: hover && screen === SCREEN_PLAY ? cellAtPoint(world.state.level, hover.x, hover.y) : null,
      hoverButton: hoverButton ? hoverButton.id : null,
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lantern Labyrinth. Press Enter or click Enter the Labyrinth to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
