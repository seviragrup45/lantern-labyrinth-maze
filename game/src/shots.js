// The screenshot scenes behind ?shot=start|play|map|end. Each one plays the
// real rules forward from a fresh world, steered by a pathfinding autopilot
// that walks the true route to each crystal and then to the gate, so every
// frame is what a real run looks like and the same seed gives the same frame.

import { STEP } from './config.js';
import { SCREEN_FINISH, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { findPath } from './world.js';

/** Walk the orb along the true path to `target`, stepping the real simulation. */
function walkTo(world, target, maxSteps) {
  const state = world.state;
  const path = findPath(state.maze, state.level.cols, state.level.rows,
    { x: state.orb.cellX, y: state.orb.cellY }, target);
  if (!path) return false;
  world.walkTo(target.x, target.y);
  let guard = 0;
  while (guard < maxSteps && !state.finished) {
    world.step(STEP);
    guard += 1;
    if (state.orb.glide >= 1 && state.queue.length === 0) break;
  }
  return state.orb.cellX === target.x && state.orb.cellY === target.y;
}

/** Walk a fraction of the route to the current objective, then stop mid-maze. */
function walkPartway(world, fraction) {
  const state = world.state;
  const objective = world.objective();
  const path = findPath(state.maze, state.level.cols, state.level.rows,
    { x: state.orb.cellX, y: state.orb.cellY }, objective);
  if (!path || path.length < 3) return;
  const stop = path[Math.max(1, Math.floor((path.length - 1) * fraction))];
  walkTo(world, stop, 60 * 120);
}

/** Collect every crystal in nearest-first order, exactly as a good run does. */
function collectAllCrystals(world) {
  let guard = 0;
  while (!world.gateOpen() && guard < 8) {
    const objective = world.objective();
    if (!walkTo(world, objective, 60 * 180)) break;
    guard += 1;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: title over the revealed maze. play: mid-run, map half filled,
 * crystals partly collected. map: nearly fully explored, gate open, hint lit.
 * end: the finished run with its time, steps and score.
 */
export function stageShot(name, world, seed) {
  if (name === 'play') {
    world.loadLevel(1, seed);
    walkPartway(world, 0.85);
    collectOneCrystal(world);
    walkPartway(world, 0.45);
    // Leave a mouse waypoint queued so the shot shows click-to-walk in action.
    const objective = world.objective();
    if (objective) world.walkTo(objective.x, objective.y);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'map') {
    world.loadLevel(2, seed);
    collectAllCrystals(world);
    // Detour through a few far corners so the map reads as well explored.
    const { cols, rows } = world.state.level;
    for (const corner of [{ x: cols - 1, y: rows - 1 }, { x: 0, y: 0 }]) {
      walkTo(world, corner, 60 * 240);
    }
    walkPartway(world, 0.35);
    world.useHint();
    // Keep the hint message on screen: it proves hints cost points in the shot.
    world.state.messageUntil = world.state.time + 30;
    world.state.hintUntil = world.state.time + 30;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    world.loadLevel(1, seed);
    collectAllCrystals(world);
    walkTo(world, world.state.exit, 60 * 240);
    return { screen: SCREEN_FINISH, best: world.state.finishTime };
  }
  world.loadLevel(0, seed);
  // Let the title backdrop breathe: a few seconds of orb glow and twinkle.
  for (let i = 0; i < 150; i += 1) world.step(STEP);
  world.state.time = 0;
  world.state.steps = 0;
  return { screen: SCREEN_TITLE, best: 0 };
}

function collectOneCrystal(world) {
  const objective = world.objective();
  if (objective && objective.kind === 'crystal') walkTo(world, objective, 60 * 180);
}
