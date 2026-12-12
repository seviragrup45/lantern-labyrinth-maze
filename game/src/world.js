// The labyrinth itself: seeded maze carving, the lantern orb's smooth glide
// between cells, fog of war, gate crystals, ember traps, the hint path, and
// the timed-and-counted run (clock, steps, explored %, score).
//
// Maze model: a grid of cells, each with four walls [north, east, south, west].
// A recursive-backtracker carves a perfect maze, then a few extra walls are
// braided away so there are loops worth choosing between. The exit gate sits
// on the cell farthest (by path) from the start and stays locked until every
// gate crystal is collected, so the way out is marked but must be earned.

import { HINTS_PER_LEVEL, HINT_SECONDS, LEVELS, ORB, SCORE } from './config.js';
import { createRandom, pick, shuffle } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_CRYSTAL = 1;
export const EVENT_TRAP = 2;
export const EVENT_LOCKED = 4;
export const EVENT_FINISH = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2, name: 'north' },
  { dx: 1, dy: 0, wall: 1, opposite: 3, name: 'east' },
  { dx: 0, dy: 1, wall: 2, opposite: 0, name: 'south' },
  { dx: -1, dy: 0, wall: 3, opposite: 1, name: 'west' },
];

const key = (x, y) => `${x},${y}`;

/** Carve one maze. Returns cells with walls, plus start and farthest-cell exit. */
export function carveMaze(random, cols, rows, braid) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  // Recursive backtracker (iterative, so big stages cannot blow the stack).
  const stack = [at(0, rows - 1)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, next: at(current.x + dir.dx, current.y + dir.dy) }))
      .filter((option) => option.next && !option.next.visited);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, next } = pick(random, options);
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braid: knock through a share of remaining inner walls to create loops.
  const innerWalls = [];
  for (const cell of cells) {
    if (cell.x + 1 < cols && cell.walls[1]) innerWalls.push({ cell, dir: DIRS[1] });
    if (cell.y + 1 < rows && cell.walls[2]) innerWalls.push({ cell, dir: DIRS[2] });
  }
  shuffle(random, innerWalls);
  const knock = Math.floor(innerWalls.length * braid);
  for (let i = 0; i < knock; i += 1) {
    const { cell, dir } = innerWalls[i];
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
  }
  for (const cell of cells) delete cell.visited;
  return { cells, at };
}

/** Breadth-first distances and parents from one cell; the maze's source of truth. */
export function bfs(maze, cols, rows, from) {
  const startCell = maze.at(from.x, from.y);
  const dist = new Map([[key(startCell.x, startCell.y), 0]]);
  const parent = new Map();
  const queue = [startCell];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const dir of DIRS) {
      if (cell.walls[dir.wall]) continue;
      const next = maze.at(cell.x + dir.dx, cell.y + dir.dy);
      if (!next || dist.has(key(next.x, next.y))) continue;
      dist.set(key(next.x, next.y), dist.get(key(cell.x, cell.y)) + 1);
      parent.set(key(next.x, next.y), cell);
      queue.push(next);
    }
  }
  return { dist, parent, cols, rows };
}

/** The cell path from `from` to `to` (inclusive), or null when unreachable. */
export function findPath(maze, cols, rows, from, to) {
  const { dist, parent } = bfs(maze, cols, rows, from);
  if (!dist.has(key(to.x, to.y))) return null;
  const path = [to];
  let cursor = to;
  while (!(cursor.x === from.x && cursor.y === from.y)) {
    cursor = parent.get(key(cursor.x, cursor.y));
    path.push(cursor);
  }
  return path.reverse();
}

function deadEnds(maze) {
  return maze.cells.filter((cell) => cell.walls.filter(Boolean).length === 3);
}

/** Pick spread-out landmark cells: far apart, preferring dead ends worth detouring to. */
function pickLandmarks(random, maze, cols, rows, start, exit, count, minGap) {
  const { dist } = bfs(maze, cols, rows, start);
  const candidates = shuffle(random, [...deadEnds(maze), ...maze.cells])
    .filter((cell) => !(cell.x === start.x && cell.y === start.y))
    .filter((cell) => !(cell.x === exit.x && cell.y === exit.y))
    .sort((a, b) => (dist.get(key(b.x, b.y)) || 0) - (dist.get(key(a.x, a.y)) || 0));
  const picked = [];
  for (const cell of candidates) {
    if (picked.length >= count) break;
    const far = picked.every((other) => Math.abs(other.x - cell.x) + Math.abs(other.y - cell.y) >= minGap);
    if (far && !picked.includes(cell)) picked.push(cell);
  }
  return picked;
}

export function createWorld(seed) {
  const state = {
    seed,
    levelIndex: 0,
    level: LEVELS[0],
    maze: null,
    start: null,
    exit: null,
    crystals: [],       // {x, y, taken}
    traps: [],          // {x, y, sprung}
    explored: new Set(),// "x,y" cells the lantern light has revealed: the filling map
    orb: { x: 0, y: 0, cellX: 0, cellY: 0, fromX: 0, fromY: 0, toX: 0, toY: 0, glide: 1, facing: 1 },
    queue: [],          // queued cells from a mouse click (waypoint path)
    heldDir: null,
    time: 0,            // seconds on the run clock
    steps: 0,           // cells entered: the counted half of the run
    hintsLeft: HINTS_PER_LEVEL,
    hintPath: [],
    hintUntil: 0,
    crystalsTaken: 0,
    trapsSprung: 0,
    finished: false,
    finishTime: 0,
    message: '',
    messageUntil: 0,
    trail: [],          // recent orb positions, drawn as fading light
    parSeconds: 60,
    optimalSteps: 0,
  };

  function reveal(cx, cy) {
    const radius = ORB.lightRadius;
    const span = Math.ceil(radius);
    for (let y = cy - span; y <= cy + span; y += 1) {
      for (let x = cx - span; x <= cx + span; x += 1) {
        if (x < 0 || y < 0 || x >= state.level.cols || y >= state.level.rows) continue;
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= radius * radius) state.explored.add(key(x, y));
      }
    }
  }

  function loadLevel(levelIndex, levelSeed) {
    state.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
    state.level = LEVELS[state.levelIndex];
    state.seed = levelSeed;
    const random = createRandom(levelSeed + state.levelIndex * 7919);
    const { cols, rows } = state.level;
    state.maze = carveMaze(random, cols, rows, state.level.braid);
    state.start = state.maze.at(0, rows - 1);

    // The gate stands on the cell with the longest true path from the start.
    const { dist } = bfs(state.maze, cols, rows, state.start);
    let exit = state.start;
    for (const cell of state.maze.cells) {
      if ((dist.get(key(cell.x, cell.y)) || 0) > (dist.get(key(exit.x, exit.y)) || 0)) exit = cell;
    }
    state.exit = exit;
    state.optimalSteps = dist.get(key(exit.x, exit.y)) || 0;
    state.parSeconds = Math.max(35, state.optimalSteps * 1.15);

    const crystalCells = pickLandmarks(random, state.maze, cols, rows, state.start, exit, state.level.crystals, 5);
    state.crystals = crystalCells.map((cell) => ({ x: cell.x, y: cell.y, taken: false }));
    const takenCells = new Set(crystalCells.map((cell) => key(cell.x, cell.y)));
    const trapCells = pickLandmarks(random, state.maze, cols, rows, state.start, exit, state.level.traps + 4, 4)
      .filter((cell) => !takenCells.has(key(cell.x, cell.y)))
      .slice(0, state.level.traps);
    state.traps = trapCells.map((cell) => ({ x: cell.x, y: cell.y, sprung: false }));

    state.explored = new Set();
    state.orb = {
      x: state.start.x, y: state.start.y,
      cellX: state.start.x, cellY: state.start.y,
      fromX: state.start.x, fromY: state.start.y,
      toX: state.start.x, toY: state.start.y,
      glide: 1, facing: 1,
    };
    state.queue = [];
    state.heldDir = null;
    state.time = 0;
    state.steps = 0;
    state.hintsLeft = HINTS_PER_LEVEL;
    state.hintPath = [];
    state.hintUntil = 0;
    state.crystalsTaken = 0;
    state.trapsSprung = 0;
    state.finished = false;
    state.finishTime = 0;
    state.message = '';
    state.messageUntil = 0;
    state.trail = [];
    reveal(state.start.x, state.start.y);
  }

  function say(text, seconds = 2.6) {
    state.message = text;
    state.messageUntil = state.time + seconds;
  }

  function gateOpen() {
    return state.crystalsTaken >= state.crystals.length;
  }

  /** The current objective cell: nearest untaken crystal, else the gate. */
  function objective() {
    if (gateOpen()) return { x: state.exit.x, y: state.exit.y, kind: 'gate' };
    const from = { x: state.orb.cellX, y: state.orb.cellY };
    const { dist } = bfs(state.maze, state.level.cols, state.level.rows, from);
    let best = null;
    for (const crystal of state.crystals) {
      if (crystal.taken) continue;
      const d = dist.get(key(crystal.x, crystal.y));
      if (best === null || d < best.d) best = { x: crystal.x, y: crystal.y, kind: 'crystal', d };
    }
    return best;
  }

  function tryStep(dir) {
    const orb = state.orb;
    if (orb.glide < 1) return false;
    const cell = state.maze.at(orb.cellX, orb.cellY);
    if (!cell || cell.walls[dir.wall]) return false;
    orb.fromX = orb.cellX;
    orb.fromY = orb.cellY;
    orb.toX = orb.cellX + dir.dx;
    orb.toY = orb.cellY + dir.dy;
    orb.glide = 0;
    if (dir.dx !== 0) orb.facing = dir.dx;
    return true;
  }

  function arrive() {
    const orb = state.orb;
    orb.cellX = orb.toX;
    orb.cellY = orb.toY;
    orb.x = orb.cellX;
    orb.y = orb.cellY;
    state.steps += 1;
    reveal(orb.cellX, orb.cellY);
    let events = EVENT_NONE;

    for (const crystal of state.crystals) {
      if (!crystal.taken && crystal.x === orb.cellX && crystal.y === orb.cellY) {
        crystal.taken = true;
        state.crystalsTaken += 1;
        events |= EVENT_CRYSTAL;
        say(gateOpen()
          ? 'The last crystal! The golden gate is open — follow the beacon.'
          : `Gate crystal ${state.crystalsTaken} of ${state.crystals.length}. The gate still sleeps.`);
      }
    }
    for (const trap of state.traps) {
      if (!trap.sprung && trap.x === orb.cellX && trap.y === orb.cellY) {
        trap.sprung = true;
        state.trapsSprung += 1;
        state.time += SCORE.trapSeconds;
        events |= EVENT_TRAP;
        say(`Ember trap! +${SCORE.trapSeconds}s on the clock.`);
      }
    }
    if (orb.cellX === state.exit.x && orb.cellY === state.exit.y) {
      if (gateOpen()) {
        state.finished = true;
        state.finishTime = state.time;
        events |= EVENT_FINISH;
      } else {
        events |= EVENT_LOCKED;
        say(`The gate is sealed: ${state.crystals.length - state.crystalsTaken} crystal(s) still missing.`);
      }
    }
    return events;
  }

  /** Live score: crystals and exploration earn, steps, hints and traps cost. */
  function score() {
    let total = state.crystalsTaken * SCORE.crystal
      + state.explored.size * SCORE.exploredCell
      - state.steps * SCORE.perStep
      - (HINTS_PER_LEVEL - state.hintsLeft) * SCORE.hintCost
      - state.trapsSprung * SCORE.trapCost;
    if (state.finished) {
      total += SCORE.finish + Math.max(0, Math.round((state.parSeconds - state.finishTime) * SCORE.perSecondLeft));
    }
    return Math.max(0, Math.round(total));
  }

  /** Star rating for a finished run: speed against par, with a step-efficiency check. */
  function stars() {
    if (!state.finished) return 0;
    if (state.finishTime <= state.parSeconds * 0.75 && state.steps <= state.optimalSteps * 2.2) return 3;
    if (state.finishTime <= state.parSeconds * 1.25) return 2;
    return 1;
  }

  return {
    state,
    loadLevel,
    gateOpen,
    objective,
    score,
    stars,
    exploredPercent() {
      return Math.round((state.explored.size / (state.level.cols * state.level.rows)) * 100);
    },
    /** Hold a direction (keyboard). Passing null releases it. */
    setHeldDir(dir) {
      state.heldDir = dir;
      if (dir) state.queue = [];
    },
    /** Mouse waypoint: pathfind to a clicked cell and glide along the route. */
    walkTo(cellX, cellY) {
      const target = state.maze.at(cellX, cellY);
      if (!target || state.finished) return false;
      const from = { x: state.orb.toX, y: state.orb.toY };
      const path = findPath(state.maze, state.level.cols, state.level.rows, from, target);
      if (!path || path.length < 2) return false;
      state.queue = path.slice(1);
      state.heldDir = null;
      return true;
    },
    /** Spend a hint: light the true path to the objective for a few seconds. */
    useHint() {
      if (state.hintsLeft <= 0 || state.finished) {
        if (!state.finished) say('No hints left this stage.');
        return false;
      }
      const target = objective();
      const from = { x: state.orb.cellX, y: state.orb.cellY };
      const path = findPath(state.maze, state.level.cols, state.level.rows, from, target);
      if (!path) return false;
      state.hintsLeft -= 1;
      state.hintPath = path;
      state.hintUntil = state.time + HINT_SECONDS;
      say(`Hint lit (-${SCORE.hintCost} pts). ${state.hintsLeft} left.`);
      return true;
    },
    /** Advance the run by dt seconds. Returns EVENT_* flags for what happened. */
    step(dt) {
      if (state.finished) return EVENT_NONE;
      state.time += dt;
      let events = EVENT_NONE;
      const orb = state.orb;

      if (orb.glide < 1) {
        orb.glide = Math.min(1, orb.glide + dt * ORB.cellsPerSecond);
        const eased = orb.glide * orb.glide * (3 - 2 * orb.glide);
        orb.x = orb.fromX + (orb.toX - orb.fromX) * eased;
        orb.y = orb.fromY + (orb.toY - orb.fromY) * eased;
        if (orb.glide >= 1) events |= arrive();
      }
      if (orb.glide >= 1 && !state.finished) {
        if (state.queue.length > 0) {
          const next = state.queue[0];
          const dir = DIRS.find((d) => orb.cellX + d.dx === next.x && orb.cellY + d.dy === next.y);
          if (dir && tryStep(dir)) state.queue.shift();
          else state.queue = [];
        } else if (state.heldDir) {
          tryStep(state.heldDir);
        }
      }
      state.trail.push({ x: orb.x, y: orb.y });
      if (state.trail.length > ORB.trailLength) state.trail.shift();
      return events;
    },
  };
}
