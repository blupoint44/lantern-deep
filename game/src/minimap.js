// minimap.js — the explorer's map. Corridors only appear once you have
// walked near them (fog of war), so the map visibly fills in as you go.
// The exit star and your own dot are always shown: you know where the
// way out is, just not how to get there.

import { DIRS, idx } from './maze-gen.js';

/** Mark cells within `radius` (through open passages) as explored. */
export function revealAround(maze, explored, cx, cy, radius) {
  // Flood a few steps through corridors so the map shows connected halls,
  // plus a small square so wall shapes around you read clearly.
  const queue = [{ x: cx, y: cy, d: 0 }];
  const seen = new Set([idx(maze, cx, cy)]);
  while (queue.length) {
    const cur = queue.shift();
    explored.add(idx(maze, cur.x, cur.y));
    if (cur.d >= radius) continue;
    for (const d of DIRS) {
      if (maze.walls[idx(maze, cur.x, cur.y)] & d.bit) continue;
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) continue;
      const ni = idx(maze, nx, ny);
      if (seen.has(ni)) continue;
      seen.add(ni);
      queue.push({ x: nx, y: ny, d: cur.d + 1 });
    }
  }
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x >= 0 && y >= 0 && x < maze.w && y < maze.h) explored.add(idx(maze, x, y));
    }
  }
}

export function drawMinimap(ctx, game, rect, time) {
  const { maze, explored, openDoors } = game;
  const pad = 10;
  const headerH = 22;
  const innerW = rect.w - pad * 2;
  const innerH = rect.h - pad * 2 - headerH;
  const cell = Math.min(innerW / maze.w, innerH / maze.h);
  const mapW = cell * maze.w;
  const mapH = cell * maze.h;
  const ox = rect.x + (rect.w - mapW) / 2;
  const oy = rect.y + pad + headerH + (innerH - mapH) / 2;

  // panel
  ctx.save();
  ctx.fillStyle = 'rgba(13,16,32,0.88)';
  ctx.strokeStyle = 'rgba(140,160,220,0.45)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#aebadd';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MAP · explored', rect.x + pad, rect.y + pad + 11);
  const pct = Math.round((explored.size / (maze.w * maze.h)) * 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`${pct}%`, rect.x + rect.w - pad, rect.y + pad + 11);

  // unexplored void
  ctx.fillStyle = '#070912';
  ctx.fillRect(ox, oy, mapW, mapH);

  // explored corridors
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (!explored.has(idx(maze, x, y))) continue;
      ctx.fillStyle = '#2c3a5e';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
    }
  }
  // walls between explored cells
  ctx.strokeStyle = '#8fa3d9';
  ctx.lineWidth = Math.max(1, cell * 0.16);
  ctx.beginPath();
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (!explored.has(idx(maze, x, y))) continue;
      const walls = maze.walls[idx(maze, x, y)];
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (walls & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (walls & 2 && x === maze.w - 1) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (walls & 4 && y === maze.h - 1) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  // doors (once seen) and keys (once seen, until taken)
  for (const [ci, door] of maze.doors) {
    if (!explored.has(ci) || openDoors.has(ci)) continue;
    ctx.fillStyle = door.color.main;
    ctx.fillRect(ox + door.x * cell + cell * 0.18, oy + door.y * cell + cell * 0.18, cell * 0.64, cell * 0.64);
  }
  for (const key of maze.keys) {
    if (key.taken || !explored.has(idx(maze, key.x, key.y))) continue;
    ctx.fillStyle = key.color.main;
    ctx.beginPath();
    ctx.arc(ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, Math.max(2, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }

  // exit star, always known, gently pulsing
  const ex = ox + (maze.exit.x + 0.5) * cell;
  const ey = oy + (maze.exit.y + 0.5) * cell;
  const pulse = 1 + Math.sin(time * 4) * 0.18;
  ctx.fillStyle = '#ff5d7e';
  ctx.shadowColor = '#ff5d7e';
  ctx.shadowBlur = 8;
  star(ctx, ex, ey, Math.max(4.5, cell * 0.62) * pulse);
  ctx.shadowBlur = 0;

  // player dot with white ring
  const p = game.player;
  const px = ox + p.x * cell;
  const py = oy + p.y * cell;
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function star(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}
