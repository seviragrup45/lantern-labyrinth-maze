// Lantern Labyrinth — every tuning number, layout box and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule depends on the screen size. No audio, no images, no fonts
// are loaded: everything on screen is drawn geometry on one canvas.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Where the maze itself is drawn (left) and where the side panel sits (right). */
export const MAZE_BOX = { x: 30, y: 92, width: 812, height: 552 };
export const PANEL = { x: 866, y: 92, width: 384, height: 552 };
export const HUD = { x: 30, y: 18, width: 1220, height: 60 };

/** Three stages: each labyrinth is larger, holds more gate crystals and more ember traps. */
export const LEVELS = [
  { name: 'Ember Court', cols: 17, rows: 13, crystals: 2, traps: 3, braid: 0.10 },
  { name: 'Glass Warren', cols: 21, rows: 15, crystals: 3, traps: 5, braid: 0.12 },
  { name: 'The Deep Lantern', cols: 25, rows: 17, crystals: 4, traps: 7, braid: 0.14 },
];

/** The lantern orb: how fast it glides between cells, and how far its light reaches. */
export const ORB = { cellsPerSecond: 5.2, lightRadius: 3.6, radius: 0.30, trailLength: 26 };

/** Map legend shown under the minimap: shape and colour mean the same everywhere. */
export const LEGEND = [
  { shape: 'orb', label: 'You', colour: '#ffd97a' },
  { shape: 'diamond', label: 'Crystal', colour: '#5ee7e0' },
  { shape: 'diamond', label: 'Exit gate', colour: '#f6c453' },
  { shape: 'triangle', label: 'Ember trap +3s', colour: '#ff7a45' },
];

/** Scoring: a run is timed and counted, and every choice has a visible price or prize. */
export const SCORE = {
  crystal: 250,
  exploredCell: 4,
  finish: 1000,
  perSecondLeft: 6,   // par time bonus, see parSeconds in world.js
  perStep: 2,
  hintCost: 100,
  trapCost: 75,
  trapSeconds: 3,     // an ember trap also adds seconds to the clock
};

export const HINTS_PER_LEVEL = 3;
export const HINT_SECONDS = 4.5;

export const PALETTE = {
  backdrop: '#0b0e1d',
  backdropDeep: '#070912',
  floor: '#161c33',
  floorAlt: '#131830',
  floorSeen: '#1d2a47',
  floorNear: '#27395e',
  fog: 'rgba(5,7,16,0.72)',
  wall: '#4a5aa8',
  wallTop: '#8fa3ff',
  wallDim: '#232a4a',
  gold: '#f6c453',
  goldBright: '#ffe29a',
  crystal: '#5ee7e0',
  crystalDeep: '#1b8f9e',
  ember: '#ff7a45',
  orb: '#ffd97a',
  orbCore: '#fff6dd',
  panel: '#121830',
  panelEdge: '#2c3766',
  text: '#eef1ff',
  muted: '#9aa6cf',
  good: '#7be495',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where best times are kept between visits (this browser only, never required). */
export const BEST_KEY = 'lantern-labyrinth.best';

/** Clickable buttons per screen, in logical coordinates. render.js paints them,
 *  main.js hit-tests them, so what you see is exactly what you can click. */
export const BUTTONS = {
  title: [
    { id: 'start', x: 470, y: 512, width: 340, height: 58, label: 'Enter the Labyrinth' },
    { id: 'level1', x: 470, y: 586, width: 104, height: 44, label: 'Stage 1' },
    { id: 'level2', x: 588, y: 586, width: 104, height: 44, label: 'Stage 2' },
    { id: 'level3', x: 706, y: 586, width: 104, height: 44, label: 'Stage 3' },
  ],
  finish: [
    { id: 'next', x: 470, y: 520, width: 340, height: 58, label: 'Next Stage' },
    { id: 'again', x: 470, y: 592, width: 164, height: 44, label: 'Play Again' },
    { id: 'title', x: 646, y: 592, width: 164, height: 44, label: 'Title' },
  ],
  paused: [
    { id: 'resume', x: 470, y: 420, width: 340, height: 54, label: 'Resume' },
    { id: 'restart', x: 470, y: 486, width: 340, height: 44, label: 'Restart Stage' },
  ],
};

/** Format seconds as m:ss.t — the clock the whole run is judged by. */
export function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
}
