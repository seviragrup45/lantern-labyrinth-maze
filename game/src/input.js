// Keyboard and mouse input. Held keys give a glide direction; one-shot
// presses (confirm, pause, restart, new maze, hint, stage choice) are queued
// as bit flags and taken once by the loop. Mouse clicks and hover are reported
// in logical coordinates so main.js can hit-test buttons and maze cells.

import { DIRS } from './world.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_NEW = 8;
export const ACTION_HINT = 16;
export const ACTION_STAGE1 = 32;
export const ACTION_STAGE2 = 64;
export const ACTION_STAGE3 = 128;

const DIRECTION_KEYS = new Map([
  ['ArrowUp', DIRS[0]], ['KeyW', DIRS[0]],
  ['ArrowRight', DIRS[1]], ['KeyD', DIRS[1]],
  ['ArrowDown', DIRS[2]], ['KeyS', DIRS[2]],
  ['ArrowLeft', DIRS[3]], ['KeyA', DIRS[3]],
  ['Numpad8', DIRS[0]], ['Numpad6', DIRS[1]], ['Numpad2', DIRS[2]], ['Numpad4', DIRS[3]],
]);

const ACTION_KEYS = new Map([
  ['Space', ACTION_CONFIRM],
  ['Enter', ACTION_CONFIRM],
  ['KeyP', ACTION_PAUSE],
  ['Escape', ACTION_PAUSE],
  ['KeyR', ACTION_RESTART],
  ['KeyN', ACTION_NEW],
  ['KeyH', ACTION_HINT],
  ['Digit1', ACTION_STAGE1],
  ['Digit2', ACTION_STAGE2],
  ['Digit3', ACTION_STAGE3],
]);

export function createInput(canvas, toLogical) {
  const held = [];
  let actions = 0;
  let click = null;
  let hover = null;

  window.addEventListener('keydown', (event) => {
    const dir = DIRECTION_KEYS.get(event.code);
    if (dir) {
      if (!held.includes(dir)) held.push(dir);
    } else if (ACTION_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_KEYS.get(event.code);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const dir = DIRECTION_KEYS.get(event.code);
    if (!dir) return;
    const index = held.indexOf(dir);
    if (index >= 0) held.splice(index, 1);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    held.length = 0;
  });
  canvas.addEventListener('pointerdown', (event) => {
    click = toLogical(event);
  });
  canvas.addEventListener('pointermove', (event) => {
    hover = toLogical(event);
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
  });

  return {
    /** The most recently pressed held direction, or null. */
    direction() {
      return held.length > 0 ? held[held.length - 1] : null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click in logical coordinates, taken once. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    /** Current hover point in logical coordinates, or null. */
    hoverPoint() {
      return hover;
    },
  };
}
