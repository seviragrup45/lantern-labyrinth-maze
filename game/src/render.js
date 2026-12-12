// All drawing: the fogged labyrinth with its lantern glow, the filling
// minimap, the HUD (clock, steps, explored %, crystals, score), and the
// title / pause / finish screens. Pure canvas geometry — no images, no audio.

import { BUTTONS, FIELD, FONT, formatTime, HINTS_PER_LEVEL, HUD, LEGEND, LEVELS, MAZE_BOX, ORB, PALETTE, PANEL } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

const key = (x, y) => `${x},${y}`;

/** Pixel geometry of the maze grid inside MAZE_BOX for the current stage. */
export function mazeGeometry(level) {
  const cell = Math.min(MAZE_BOX.width / level.cols, MAZE_BOX.height / level.rows);
  const width = cell * level.cols;
  const height = cell * level.rows;
  return {
    cell,
    x: MAZE_BOX.x + (MAZE_BOX.width - width) / 2,
    y: MAZE_BOX.y + (MAZE_BOX.height - height) / 2,
    width,
    height,
  };
}

/** Which maze cell a logical point falls in, or null outside the maze. */
export function cellAtPoint(level, px, py) {
  const geo = mazeGeometry(level);
  const cx = Math.floor((px - geo.x) / geo.cell);
  const cy = Math.floor((py - geo.y) / geo.cell);
  if (cx < 0 || cy < 0 || cx >= level.cols || cy >= level.rows) return null;
  return { x: cx, y: cy };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    offsetX = (canvas.width - FIELD.width * scale) / 2;
    offsetY = (canvas.height - FIELD.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  /** Convert a mouse event to logical 1280x720 coordinates. */
  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - offsetX) / scale, y: (py - offsetY) / scale };
  }

  function roundRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  function text(str, x, y, size, colour, align = 'left', weight = 600) {
    ctx.fillStyle = colour;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawBackdrop(state) {
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.backdrop);
    gradient.addColorStop(1, PALETTE.backdropDeep);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Deterministic star-dust: fixed points, twinkling with the run clock.
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 173) % FIELD.width;
      const y = (i * 97) % FIELD.height;
      const twinkle = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(state.time * 1.7 + i * 1.3));
      ctx.fillStyle = `rgba(170,185,255,${twinkle.toFixed(3)})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  function drawFloors(state, geo, revealAll) {
    const { cols, rows } = state.level;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const seen = revealAll || state.explored.has(key(x, y));
        const dx = x - state.orb.x;
        const dy = y - state.orb.y;
        const near = dx * dx + dy * dy <= ORB.lightRadius * ORB.lightRadius;
        ctx.fillStyle = near && seen ? PALETTE.floorNear
          : seen ? PALETTE.floorSeen
            : (x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt;
        ctx.fillRect(geo.x + x * geo.cell, geo.y + y * geo.cell, geo.cell + 0.5, geo.cell + 0.5);
        if (seen && !near && !revealAll) {
          ctx.fillStyle = 'rgba(10,14,30,0.35)';
          ctx.fillRect(geo.x + x * geo.cell, geo.y + y * geo.cell, geo.cell + 0.5, geo.cell + 0.5);
        }
      }
    }
    // Explored trail of footprints: small light motes where the orb has walked.
    ctx.fillStyle = 'rgba(246,196,83,0.20)';
    for (const cellKey of state.explored) {
      const [x, y] = cellKey.split(',').map(Number);
      ctx.beginPath();
      ctx.arc(geo.x + (x + 0.5) * geo.cell, geo.y + (y + 0.5) * geo.cell, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWalls(state, geo, revealAll) {
    const { cols, rows } = state.level;
    const thickness = Math.max(3, geo.cell * 0.14);
    ctx.lineCap = 'round';
    for (const pass of [0, 1]) {
      for (const cell of state.maze.cells) {
        const seen = revealAll || state.explored.has(key(cell.x, cell.y));
        if ((pass === 1) !== seen) continue;
        const px = geo.x + cell.x * geo.cell;
        const py = geo.y + cell.y * geo.cell;
        const segments = [
          [px, py, px + geo.cell, py],
          [px + geo.cell, py, px + geo.cell, py + geo.cell],
          [px, py + geo.cell, px + geo.cell, py + geo.cell],
          [px, py, px, py + geo.cell],
        ];
        for (let w = 0; w < 4; w += 1) {
          if (!cell.walls[w]) continue;
          const [x1, y1, x2, y2] = segments[w];
          if (seen) {
            ctx.strokeStyle = 'rgba(90,115,230,0.35)';
            ctx.lineWidth = thickness + 5;
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
            ctx.strokeStyle = PALETTE.wall;
            ctx.lineWidth = thickness;
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
            ctx.strokeStyle = PALETTE.wallTop;
            ctx.lineWidth = Math.max(1.2, thickness * 0.32);
            ctx.beginPath(); ctx.moveTo(x1, y1 - thickness * 0.22); ctx.lineTo(x2, y2 - thickness * 0.22); ctx.stroke();
          } else {
            ctx.strokeStyle = PALETTE.wallDim;
            ctx.lineWidth = thickness * 0.8;
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          }
        }
      }
    }
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(geo.x - 3, geo.y - 3, cols * geo.cell + 6, rows * geo.cell + 6);
  }

  function diamond(cx, cy, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.68, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.68, cy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  function drawLandmarks(state, geo, revealAll, gateOpen) {
    const centre = (x, y) => [geo.x + (x + 0.5) * geo.cell, geo.y + (y + 0.5) * geo.cell];
    const bob = Math.sin(state.time * 3) * geo.cell * 0.05;

    // Start marker: a small silver ring where the run began.
    const [sx, sy] = centre(state.start.x, state.start.y);
    ctx.strokeStyle = 'rgba(200,212,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, geo.cell * 0.26, 0, Math.PI * 2); ctx.stroke();
    text('START', Math.max(geo.x + 20, sx), sy + geo.cell * 0.42 > geo.y + geo.height - 6 ? sy - geo.cell * 0.42 : sy + geo.cell * 0.42, 9, PALETTE.muted, 'center', 700);

    // Ember traps: warning triangles, only once their cell has been explored.
    for (const trap of state.traps) {
      if (!revealAll && !state.explored.has(key(trap.x, trap.y))) continue;
      const [cx, cy] = centre(trap.x, trap.y);
      const r = geo.cell * 0.30;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy + r * 0.8);
      ctx.lineTo(cx - r, cy + r * 0.8);
      ctx.closePath();
      ctx.fillStyle = trap.sprung ? 'rgba(120,70,50,0.55)' : 'rgba(255,122,69,0.85)';
      ctx.fill();
      ctx.strokeStyle = trap.sprung ? '#6b4636' : '#ffc4a3';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (!trap.sprung) text('!', cx, cy + r * 0.18, Math.max(10, geo.cell * 0.34), '#2a1206', 'center', 800);
    }

    // Gate crystals: floating cyan diamonds with a halo.
    for (const crystal of state.crystals) {
      if (crystal.taken) continue;
      if (!revealAll && !state.explored.has(key(crystal.x, crystal.y))) continue;
      const [cx, cy] = centre(crystal.x, crystal.y);
      const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, geo.cell * 0.85);
      halo.addColorStop(0, 'rgba(94,231,224,0.5)');
      halo.addColorStop(1, 'rgba(94,231,224,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, geo.cell * 0.85, 0, Math.PI * 2); ctx.fill();
      diamond(cx, cy + bob, geo.cell * 0.34, PALETTE.crystal, '#d8fffc');
      diamond(cx, cy + bob, geo.cell * 0.17, '#eafffe', null);
    }

    // The exit gate: a golden arch, always marked, with a light beacon so the
    // way out is worth finding even through fog. Lock pips show crystals owed.
    const [gx, gy] = centre(state.exit.x, state.exit.y);
    const beam = ctx.createLinearGradient(gx, geo.y - 26, gx, gy);
    beam.addColorStop(0, 'rgba(246,196,83,0)');
    beam.addColorStop(1, gateOpen ? 'rgba(246,196,83,0.55)' : 'rgba(246,196,83,0.28)');
    ctx.fillStyle = beam;
    ctx.fillRect(gx - geo.cell * 0.30, geo.y - 26, geo.cell * 0.60, gy - geo.y + 26);
    const glow = ctx.createRadialGradient(gx, gy, 2, gx, gy, geo.cell * 1.15);
    glow.addColorStop(0, gateOpen ? 'rgba(255,226,154,0.85)' : 'rgba(246,196,83,0.45)');
    glow.addColorStop(1, 'rgba(246,196,83,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(gx, gy, geo.cell * 1.15, 0, Math.PI * 2); ctx.fill();
    const aw = geo.cell * 0.62;
    const ah = geo.cell * 0.78;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(3, geo.cell * 0.11);
    ctx.beginPath();
    ctx.moveTo(gx - aw / 2, gy + ah / 2);
    ctx.lineTo(gx - aw / 2, gy - ah * 0.12);
    ctx.arc(gx, gy - ah * 0.12, aw / 2, Math.PI, 0);
    ctx.lineTo(gx + aw / 2, gy + ah / 2);
    ctx.stroke();
    ctx.fillStyle = gateOpen ? PALETTE.goldBright : 'rgba(246,196,83,0.35)';
    ctx.beginPath();
    ctx.moveTo(gx - aw / 2 + 3, gy + ah / 2);
    ctx.lineTo(gx - aw / 2 + 3, gy - ah * 0.12);
    ctx.arc(gx, gy - ah * 0.12, aw / 2 - 3, Math.PI, 0);
    ctx.lineTo(gx + aw / 2 - 3, gy + ah / 2);
    ctx.closePath();
    ctx.fill();
    const labelX = Math.max(geo.x + 42, Math.min(geo.x + geo.width - 42, gx));
    const labelY = gy - ah * 0.72 < geo.y + 12 ? gy + geo.cell * 0.66 : gy - ah * 0.72;
    text(gateOpen ? 'EXIT OPEN' : 'EXIT GATE', labelX, labelY, 11, PALETTE.goldBright, 'center', 800);
    for (let i = 0; i < state.crystals.length; i += 1) {
      const px = gx + (i - (state.crystals.length - 1) / 2) * 13;
      diamond(px, gy + ah * 0.72, 5.5, i < state.crystalsTaken ? PALETTE.crystal : 'rgba(120,130,170,0.6)', null);
    }
  }

  function drawHintAndWaypoint(state, geo) {
    if (state.time < state.hintUntil && state.hintPath.length > 1) {
      ctx.fillStyle = PALETTE.crystal;
      state.hintPath.forEach((cell, index) => {
        if (index === 0) return;
        const cx = geo.x + (cell.x + 0.5) * geo.cell;
        const cy = geo.y + (cell.y + 0.5) * geo.cell;
        const pulse = 3.4 + Math.sin(state.time * 6 - index * 0.7) * 1.1;
        ctx.globalAlpha = 0.55 + 0.4 * Math.sin(state.time * 6 - index * 0.7);
        ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, pulse), 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    if (state.queue.length > 0) {
      const target = state.queue[state.queue.length - 1];
      const cx = geo.x + (target.x + 0.5) * geo.cell;
      const cy = geo.y + (target.y + 0.5) * geo.cell;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, geo.cell * 0.30 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy);
      ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6);
      ctx.stroke();
    }
  }

  function drawOrb(state, geo) {
    const cx = geo.x + (state.orb.x + 0.5) * geo.cell;
    const cy = geo.y + (state.orb.y + 0.5) * geo.cell;
    // Fading light trail behind the orb.
    state.trail.forEach((point, index) => {
      const alpha = (index / Math.max(1, state.trail.length)) * 0.20;
      ctx.fillStyle = `rgba(255,217,122,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(geo.x + (point.x + 0.5) * geo.cell, geo.y + (point.y + 0.5) * geo.cell, geo.cell * 0.20, 0, Math.PI * 2);
      ctx.fill();
    });
    // Lantern light: the glow that pushes the fog back.
    const light = ctx.createRadialGradient(cx, cy, 4, cx, cy, geo.cell * ORB.lightRadius);
    light.addColorStop(0, 'rgba(255,224,150,0.34)');
    light.addColorStop(0.55, 'rgba(255,205,110,0.13)');
    light.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = light;
    ctx.beginPath(); ctx.arc(cx, cy, geo.cell * ORB.lightRadius, 0, Math.PI * 2); ctx.fill();
    // The orb itself: a ringed geometric lantern, no creature, just light.
    const r = geo.cell * ORB.radius * (1 + Math.sin(state.time * 4) * 0.05);
    const body = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 1, cx, cy, r);
    body.addColorStop(0, PALETTE.orbCore);
    body.addColorStop(0.6, PALETTE.orb);
    body.addColorStop(1, '#e79b2e');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3cf';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r + 3.5, state.time * 1.4, state.time * 1.4 + Math.PI * 1.35); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,243,207,0.55)';
    ctx.beginPath(); ctx.arc(cx, cy, r + 7, -state.time * 1.1, -state.time * 1.1 + Math.PI * 0.9); ctx.stroke();
    diamond(cx, cy, r * 0.42, '#ffffff', null);
  }

  function drawObjectiveArrow(state, geo, objective) {
    if (!objective) return;
    const ox = geo.x + (state.orb.x + 0.5) * geo.cell;
    const oy = geo.y + (state.orb.y + 0.5) * geo.cell;
    const tx = geo.x + (objective.x + 0.5) * geo.cell;
    const ty = geo.y + (objective.y + 0.5) * geo.cell;
    const angle = Math.atan2(ty - oy, tx - ox);
    const dist = Math.hypot(tx - ox, ty - oy);
    if (dist < geo.cell * 1.6) return;
    const ax = ox + Math.cos(angle) * geo.cell * 0.95;
    const ay = oy + Math.sin(angle) * geo.cell * 0.95;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.fillStyle = objective.kind === 'gate' ? PALETTE.gold : PALETTE.crystal;
    ctx.beginPath();
    ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawHud(world, best) {
    const state = world.state;
    roundRect(HUD.x, HUD.y, HUD.width, HUD.height, 14);
    ctx.fillStyle = PALETTE.panel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    text('LANTERN LABYRINTH', HUD.x + 22, HUD.y + 30, 21, PALETTE.goldBright, 'left', 800);
    const items = [
      ['STAGE', `${state.levelIndex + 1} · ${state.level.name}`],
      ['TIME', formatTime(state.time)],
      ['STEPS', String(state.steps)],
      ['EXPLORED', `${world.exploredPercent()}%`],
      ['CRYSTALS', `${state.crystalsTaken}/${state.crystals.length}`],
      ['HINTS', `${state.hintsLeft}/${HINTS_PER_LEVEL}`],
      ['SCORE', String(world.score())],
      ['BEST', best > 0 ? formatTime(best) : '—'],
    ];
    let x = HUD.x + 330;
    for (const [label, value] of items) {
      text(label, x, HUD.y + 19, 11, PALETTE.muted, 'left', 700);
      text(value, x, HUD.y + 42, label === 'STAGE' ? 15 : 20, PALETTE.text, 'left', 800);
      x += label === 'STAGE' ? 188 : 96;
    }
    // Explored progress bar under the HUD labels.
    const barX = HUD.x + 330;
    const barW = HUD.width - 352;
    ctx.fillStyle = 'rgba(90,110,190,0.25)';
    roundRect(barX, HUD.y + HUD.height - 7, barW, 4, 2); ctx.fill();
    ctx.fillStyle = PALETTE.crystal;
    roundRect(barX, HUD.y + HUD.height - 7, barW * (world.exploredPercent() / 100), 4, 2); ctx.fill();
  }

  function drawMinimap(world) {
    const state = world.state;
    const { cols, rows } = state.level;
    const boxX = PANEL.x + 18;
    const boxY = PANEL.y + 46;
    const boxW = PANEL.width - 36;
    const boxH = 300;
    const cell = Math.min(boxW / cols, boxH / rows);
    const mapX = boxX + (boxW - cell * cols) / 2;
    const mapY = boxY + (boxH - cell * rows) / 2;

    text('MAP — fills as you explore', PANEL.x + 18, PANEL.y + 24, 14, PALETTE.goldBright, 'left', 800);
    text(`${world.exploredPercent()}%`, PANEL.x + PANEL.width - 18, PANEL.y + 24, 16, PALETTE.crystal, 'right', 800);
    roundRect(boxX - 6, boxY - 6, boxW + 12, boxH + 12, 10);
    ctx.fillStyle = '#0a0f24';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        if (!state.explored.has(key(x, y))) continue;
        ctx.fillStyle = '#2a3a6e';
        ctx.fillRect(mapX + x * cell, mapY + y * cell, cell + 0.5, cell + 0.5);
      }
    }
    ctx.strokeStyle = '#93a7ff';
    ctx.lineWidth = Math.max(1, cell * 0.16);
    ctx.lineCap = 'round';
    for (const cellDef of state.maze.cells) {
      if (!state.explored.has(key(cellDef.x, cellDef.y))) continue;
      const px = mapX + cellDef.x * cell;
      const py = mapY + cellDef.y * cell;
      const segments = [
        [px, py, px + cell, py],
        [px + cell, py, px + cell, py + cell],
        [px, py + cell, px + cell, py + cell],
        [px, py, px, py + cell],
      ];
      for (let w = 0; w < 4; w += 1) {
        if (!cellDef.walls[w]) continue;
        ctx.beginPath();
        ctx.moveTo(segments[w][0], segments[w][1]);
        ctx.lineTo(segments[w][2], segments[w][3]);
        ctx.stroke();
      }
    }
    const dot = (x, y, r, colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(mapX + (x + 0.5) * cell, mapY + (y + 0.5) * cell, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const crystal of state.crystals) {
      if (!crystal.taken && state.explored.has(key(crystal.x, crystal.y))) {
        diamond(mapX + (crystal.x + 0.5) * cell, mapY + (crystal.y + 0.5) * cell, Math.max(3.5, cell * 0.32), PALETTE.crystal, null);
      }
    }
    // The gate is always marked on the map, explored or not: worth finding.
    diamond(mapX + (state.exit.x + 0.5) * cell, mapY + (state.exit.y + 0.5) * cell, Math.max(5, cell * 0.42), PALETTE.gold, '#fff0c0');
    dot(state.start.x, state.start.y, 3, '#c8d4ff');
    dot(state.orb.x, state.orb.y, Math.max(4, cell * 0.34), PALETTE.orb);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(mapX + (state.orb.x + 0.5) * cell, mapY + (state.orb.y + 0.5) * cell, Math.max(5.5, cell * 0.46), 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawPanel(world, hoverCell) {
    const state = world.state;
    roundRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, 16);
    ctx.fillStyle = PALETTE.panel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawMinimap(world);

    // Legend row: the same shapes and colours as the maze and the minimap.
    let legendX = PANEL.x + 18;
    const legendY = PANEL.y + 364;
    for (const item of LEGEND) {
      if (item.shape === 'diamond') diamond(legendX + 6, legendY, 6, item.colour, null);
      else if (item.shape === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(legendX + 6, legendY - 6);
        ctx.lineTo(legendX + 12, legendY + 5);
        ctx.lineTo(legendX, legendY + 5);
        ctx.closePath();
        ctx.fillStyle = item.colour;
        ctx.fill();
      } else {
        ctx.fillStyle = item.colour;
        ctx.beginPath(); ctx.arc(legendX + 6, legendY, 6, 0, Math.PI * 2); ctx.fill();
      }
      text(item.label, legendX + 17, legendY, 12, PALETTE.text, 'left', 600);
      legendX += 22 + item.label.length * 6.4;
    }

    const objective = world.objective();
    let y = PANEL.y + 392;
    text('OBJECTIVE', PANEL.x + 18, y, 12, PALETTE.muted, 'left', 800);
    y += 22;
    const goal = world.gateOpen()
      ? 'Gate open — reach the golden EXIT.'
      : `Find ${state.crystals.length - state.crystalsTaken} more gate crystal(s).`;
    text(goal, PANEL.x + 18, y, 16, world.gateOpen() ? PALETTE.goldBright : PALETTE.crystal, 'left', 700);
    y += 20;
    if (objective) {
      const cellsAway = Math.abs(objective.x - state.orb.cellX) + Math.abs(objective.y - state.orb.cellY);
      text(`Beacon points ${objective.kind === 'gate' ? 'to the gate' : 'to the nearest crystal'} · ~${cellsAway} cells`, PANEL.x + 18, y, 13, PALETTE.muted);
    }
    y += 26;
    text('CONTROLS', PANEL.x + 18, y, 12, PALETTE.muted, 'left', 800);
    const controls = [
      'WASD / Arrow keys — glide',
      'Click a cell — walk there (waypoint)',
      'H — hint path (-100 pts)   R — restart',
      'N — new maze   P / Esc — pause   1/2/3 — stage',
    ];
    for (const line of controls) {
      y += 19;
      text(line, PANEL.x + 18, y, 13.5, PALETTE.text, 'left', 550);
    }
    if (hoverCell) {
      text(`Cell ${hoverCell.x + 1}, ${hoverCell.y + 1}`, PANEL.x + PANEL.width - 18, PANEL.y + PANEL.height - 16, 12, PALETTE.muted, 'right');
    }
    if (state.time < state.messageUntil && state.message) {
      roundRect(MAZE_BOX.x + 90, MAZE_BOX.y + MAZE_BOX.height - 52, MAZE_BOX.width - 180, 40, 10);
      ctx.fillStyle = 'rgba(10,14,34,0.88)';
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      text(state.message, MAZE_BOX.x + MAZE_BOX.width / 2, MAZE_BOX.y + MAZE_BOX.height - 32, 15, PALETTE.goldBright, 'center', 700);
    }
  }

  function drawButtons(buttons, hoverId) {
    for (const button of buttons) {
      const hovered = button.id === hoverId;
      roundRect(button.x, button.y, button.width, button.height, 12);
      ctx.fillStyle = hovered ? '#e8a93c' : PALETTE.gold;
      ctx.fill();
      ctx.strokeStyle = '#ffe9b0';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      text(button.label, button.x + button.width / 2, button.y + button.height / 2 + 1,
        button.height > 50 ? 20 : 16, '#241703', 'center', 800);
    }
  }

  function overlay(alpha) {
    ctx.fillStyle = `rgba(6,8,20,${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTitle(world, hoverId) {
    const state = world.state;
    overlay(0.58);
    roundRect(330, 88, 620, 400, 20);
    ctx.fillStyle = 'rgba(15,20,44,0.94)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.stroke();
    diamond(640, 142, 22, PALETTE.crystal, '#d8fffc');
    text('LANTERN LABYRINTH', 640, 196, 46, PALETTE.goldBright, 'center', 800);
    text('A timed maze of light, crystals and one golden gate', 640, 232, 17, PALETTE.muted, 'center', 600);
    const lines = [
      'You are a lantern orb. Glide through the fogged labyrinth,',
      'collect every cyan gate crystal, then escape through the',
      'golden EXIT gate before your pride runs out.',
      '',
      'Your map fills in as you explore. Ember traps add +3s.',
      'Every run is timed and counted: clock, steps, explored %.',
      '',
      'WASD / Arrows glide · Click a cell to walk there',
      'H hint · R restart · N new maze · P pause',
    ];
    let y = 272;
    for (const line of lines) {
      text(line, 640, y, 16, PALETTE.text, 'center', 550);
      y += 23;
    }
    text(`Stage ${state.levelIndex + 1}: ${state.level.name} · ${state.level.cols}x${state.level.rows} · ${state.level.crystals} crystals · seed ${state.seed}`,
      640, 474, 14, PALETTE.crystal, 'center', 700);
    drawButtons(BUTTONS.title, hoverId);
  }

  function drawPaused(hoverId) {
    overlay(0.62);
    roundRect(420, 238, 440, 318, 18);
    ctx.fillStyle = 'rgba(15,20,44,0.96)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    text('PAUSED', 640, 300, 40, PALETTE.text, 'center', 800);
    text('The lantern waits. The clock is stopped.', 640, 344, 16, PALETTE.muted, 'center', 600);
    text('P / Esc or click Resume to continue', 640, 376, 14, PALETTE.muted, 'center', 600);
    drawButtons(BUTTONS.paused, hoverId);
  }

  function star(cx, cy, r, filled) {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const radius = i % 2 === 0 ? r : r * 0.45;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = filled ? PALETTE.gold : 'rgba(120,130,170,0.35)';
    ctx.fill();
    ctx.strokeStyle = filled ? '#ffe9b0' : 'rgba(150,160,200,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  function drawFinish(world, best, hoverId) {
    const state = world.state;
    overlay(0.55);
    roundRect(360, 104, 560, 392, 20);
    ctx.fillStyle = 'rgba(15,20,44,0.95)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.stroke();
    text('GATE REACHED!', 640, 152, 40, PALETTE.goldBright, 'center', 800);
    text(`Stage ${state.levelIndex + 1} · ${state.level.name} cleared`, 640, 188, 16, PALETTE.muted, 'center', 600);
    const stars = world.stars();
    for (let i = 0; i < 3; i += 1) star(640 + (i - 1) * 64, 240, 27, i < stars);
    const rows = [
      ['Time', formatTime(state.finishTime), `par ${formatTime(state.parSeconds)}`],
      ['Steps', String(state.steps), `shortest route ${state.optimalSteps}`],
      ['Explored', `${world.exploredPercent()}%`, `${state.explored.size} cells mapped`],
      ['Crystals', `${state.crystalsTaken}/${state.crystals.length}`, state.trapsSprung ? `${state.trapsSprung} ember trap(s)` : 'no traps sprung'],
      ['Score', String(world.score()), best > 0 ? `best time ${formatTime(best)}` : 'first clear'],
    ];
    let y = 292;
    for (const [label, value, note] of rows) {
      text(label, 440, y, 16, PALETTE.muted, 'left', 700);
      text(value, 640, y, 20, PALETTE.text, 'center', 800);
      text(note, 840, y, 14, PALETTE.muted, 'right', 600);
      y += 34;
    }
    text(state.levelIndex + 1 < LEVELS.length ? 'A larger labyrinth waits.' : 'You cleared the deepest labyrinth. Play again for a faster time!',
      640, y + 6, 15, PALETTE.crystal, 'center', 700);
    drawButtons(BUTTONS.finish, hoverId);
  }

  return {
    toLogical,
    /** Paint one frame. `view` carries screen, best time and mouse hover state. */
    draw(world, view) {
      const state = world.state;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = PALETTE.backdropDeep;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);

      drawBackdrop(state);
      drawHud(world, view.best);
      const geo = mazeGeometry(state.level);
      roundRect(MAZE_BOX.x - 10, MAZE_BOX.y - 10, MAZE_BOX.width + 20, MAZE_BOX.height + 20, 16);
      ctx.fillStyle = '#0d1230';
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const revealAll = view.screen === SCREEN_TITLE;
      drawFloors(state, geo, revealAll);
      drawHintAndWaypoint(state, geo);
      drawWalls(state, geo, revealAll);
      drawLandmarks(state, geo, revealAll, world.gateOpen());
      if (view.hoverCell && view.screen === SCREEN_PLAY) {
        ctx.strokeStyle = 'rgba(255,226,154,0.9)';
        ctx.lineWidth = 2;
        ctx.strokeRect(geo.x + view.hoverCell.x * geo.cell + 2, geo.y + view.hoverCell.y * geo.cell + 2, geo.cell - 4, geo.cell - 4);
      }
      drawOrb(state, geo);
      if (view.screen === SCREEN_PLAY) drawObjectiveArrow(state, geo, world.objective());
      drawPanel(world, view.hoverCell);

      if (view.screen === SCREEN_TITLE) drawTitle(world, view.hoverButton);
      else if (view.screen === SCREEN_PAUSED) drawPaused(view.hoverButton);
      else if (view.screen === SCREEN_FINISH) drawFinish(world, view.best, view.hoverButton);
    },
  };
}
