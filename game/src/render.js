// render.js — drawing the maze world: stone walls with lit top edges,
// chequered flagstone floors, the coral EXIT portal, coloured doors and
// keys, coins, spike traps, oil flasks, and the lantern's warm glow over
// a cool night palette. Camera maths lives in main.js; this file only
// paints given a view transform.

import { idx } from './maze-gen.js';
import { drawKeyIcon, drawHeart, formatTime } from './hud.js';
import { roundRect, star } from './minimap.js';

const PALETTE = {
  void: '#0a0d1d',
  floorA: '#232c4a',
  floorB: '#1d2542',
  floorSeenA: '#2b3760',
  floorSeenB: '#253157',
  wallBody: '#4a5b8f',
  wallTop: '#8496c9',
  wallShade: '#2e3a63',
  exit: '#ff5d7e',
  exitCore: '#ffd9e2',
  gold: '#ffd166',
};

export function drawWorld(ctx, game, view, time) {
  const { maze } = game;
  const s = view.cell;
  ctx.save();
  ctx.fillStyle = PALETTE.void;
  ctx.fillRect(view.areaX, view.areaY, view.areaW, view.areaH);

  ctx.beginPath();
  ctx.rect(view.areaX, view.areaY, view.areaW, view.areaH);
  ctx.clip();
  ctx.translate(view.originX, view.originY);

  const x0 = Math.max(0, Math.floor(-view.originX / s) - 1);
  const y0 = Math.max(0, Math.floor(-view.originY / s) - 1);
  const x1 = Math.min(maze.w - 1, Math.ceil((view.areaX + view.areaW - view.originX) / s) + 1);
  const y1 = Math.min(maze.h - 1, Math.ceil((view.areaY + view.areaH - view.originY) / s) + 1);

  drawFloors(ctx, game, s, x0, y0, x1, y1);
  drawExit(ctx, game, s, time);
  drawPickups(ctx, game, s, time, x0, y0, x1, y1);
  drawTraps(ctx, game, s, time, x0, y0, x1, y1);
  drawDoors(ctx, game, s, time);
  drawWalls(ctx, game, s, x0, y0, x1, y1);

  // click-to-walk destination marker
  if (game.walkTarget) {
    const t = game.walkTarget;
    ctx.strokeStyle = 'rgba(255,209,102,0.9)';
    ctx.lineWidth = 2.5;
    const r = s * (0.3 + Math.sin(time * 6) * 0.05);
    ctx.beginPath();
    ctx.arc((t.x + 0.5) * s, (t.y + 0.5) * s, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc((t.x + 0.5) * s, (t.y + 0.5) * s, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
  }

  for (const wraith of game.wraiths) wraith.draw(ctx, wraith.x * s, wraith.y * s, s, time);
  game.player.draw(ctx, game.player.x * s, game.player.y * s, s, time);
  game.particles.draw(ctx, s);

  drawLanternLight(ctx, game, view, s, time);
  ctx.restore();
}

function drawFloors(ctx, game, s, x0, y0, x1, y1) {
  const { maze, explored } = game;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const seen = explored.has(idx(maze, x, y));
      const even = (x + y) % 2 === 0;
      ctx.fillStyle = seen
        ? (even ? PALETTE.floorSeenA : PALETTE.floorSeenB)
        : (even ? PALETTE.floorA : PALETTE.floorB);
      ctx.fillRect(x * s, y * s, s + 0.5, s + 0.5);
      // a flagstone seam dot pattern, deterministic per cell
      if (s > 26) {
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        ctx.beginPath();
        ctx.arc(x * s + s * (0.25 + (h % 50) / 100), y * s + s * (0.25 + ((h >> 6) % 50) / 100), s * 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // start rug
  const st = maze.start;
  ctx.fillStyle = 'rgba(63,224,176,0.16)';
  roundRect(ctx, st.x * s + s * 0.12, st.y * s + s * 0.12, s * 0.76, s * 0.76, s * 0.14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(63,224,176,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(160,255,225,0.85)';
  ctx.font = `800 ${Math.max(9, s * 0.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('START', (st.x + 0.5) * s, (st.y + 0.92) * s);
}

function drawWalls(ctx, game, s, x0, y0, x1, y1) {
  const { maze } = game;
  const t = Math.max(5, s * 0.2); // wall thickness
  // body pass
  ctx.fillStyle = PALETTE.wallBody;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const walls = maze.walls[idx(maze, x, y)];
      if (walls & 1) ctx.fillRect(x * s - t / 2, y * s - t / 2, s + t, t);
      if (walls & 8) ctx.fillRect(x * s - t / 2, y * s - t / 2, t, s + t);
      if ((walls & 2) && x === maze.w - 1) ctx.fillRect((x + 1) * s - t / 2, y * s - t / 2, t, s + t);
      if ((walls & 4) && y === maze.h - 1) ctx.fillRect(x * s - t / 2, (y + 1) * s - t / 2, s + t, t);
    }
  }
  // lit top edge + shaded foot, gives the walls height
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const walls = maze.walls[idx(maze, x, y)];
      if (walls & 1) {
        ctx.fillStyle = PALETTE.wallTop;
        ctx.fillRect(x * s - t / 2, y * s - t / 2, s + t, Math.max(2, t * 0.34));
        ctx.fillStyle = PALETTE.wallShade;
        ctx.fillRect(x * s - t / 2, y * s + t / 2 - Math.max(2, t * 0.3), s + t, Math.max(2, t * 0.3));
      }
      if (walls & 8) {
        ctx.fillStyle = PALETTE.wallTop;
        ctx.fillRect(x * s - t / 2, y * s - t / 2, Math.max(2, t * 0.34), s + t);
        ctx.fillStyle = PALETTE.wallShade;
        ctx.fillRect(x * s + t / 2 - Math.max(2, t * 0.3), y * s - t / 2, Math.max(2, t * 0.3), s + t);
      }
    }
  }
  // corner studs where walls meet
  ctx.fillStyle = PALETTE.wallTop;
  for (let y = y0; y <= y1 + 1; y++) {
    for (let x = x0; x <= x1 + 1; x++) {
      const near = [
        [x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y],
      ].some(([cx, cy]) => cx >= 0 && cy >= 0 && cx < maze.w && cy < maze.h && maze.walls[idx(maze, cx, cy)] !== 0);
      if (!near) continue;
      ctx.beginPath();
      ctx.arc(x * s, y * s, t * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawExit(ctx, game, s, time) {
  const { exit } = game.maze;
  const cx = (exit.x + 0.5) * s;
  const cy = (exit.y + 0.5) * s;
  const pulse = 1 + Math.sin(time * 3.4) * 0.06;

  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 1.5 * pulse);
  glow.addColorStop(0, 'rgba(255,93,126,0.5)');
  glow.addColorStop(1, 'rgba(255,93,126,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 1.5 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // portal ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(time * 1.4) * 0.08);
  ctx.strokeStyle = PALETTE.exit;
  ctx.lineWidth = s * 0.11;
  ctx.shadowColor = PALETTE.exit;
  ctx.shadowBlur = s * 0.3;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.34 * pulse, s * 0.44 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.4);
  core.addColorStop(0, PALETTE.exitCore);
  core.addColorStop(0.6, 'rgba(255,140,170,0.75)');
  core.addColorStop(1, 'rgba(255,93,126,0.15)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.3, s * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // EXIT sign above the portal
  const signW = s * 0.92;
  const signH = Math.max(15, s * 0.34);
  const sx = cx - signW / 2;
  const sy = exit.y * s + s * 0.02;
  ctx.fillStyle = '#ff5d7e';
  roundRect(ctx, sx, sy, signW, signH, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${signH * 0.72}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', cx, sy + signH / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawDoors(ctx, game, s, time) {
  const { maze, openDoors } = game;
  for (const [ci, door] of maze.doors) {
    const px = door.x * s;
    const py = door.y * s;
    if (openDoors.has(ci)) {
      // opened: two slabs slid aside, colour trim remains as a memory
      ctx.fillStyle = door.color.dark;
      ctx.fillRect(px + s * 0.04, py + s * 0.08, s * 0.14, s * 0.84);
      ctx.fillRect(px + s * 0.82, py + s * 0.08, s * 0.14, s * 0.84);
      continue;
    }
    const rattle = game.doorRattle && game.doorRattle.cell === ci
      ? Math.sin(time * 55) * s * 0.02 * game.doorRattle.strength
      : 0;
    ctx.save();
    ctx.translate(rattle, 0);
    // slab
    const slab = ctx.createLinearGradient(px, py, px, py + s);
    slab.addColorStop(0, door.color.main);
    slab.addColorStop(1, door.color.dark);
    ctx.fillStyle = slab;
    roundRect(ctx, px + s * 0.07, py + s * 0.05, s * 0.86, s * 0.9, s * 0.1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,10,24,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // planks
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = Math.max(1.5, s * 0.03);
    for (const fx of [0.3, 0.5, 0.7]) {
      ctx.beginPath();
      ctx.moveTo(px + s * fx, py + s * 0.09);
      ctx.lineTo(px + s * fx, py + s * 0.91);
      ctx.stroke();
    }
    // lock plate + keyhole
    ctx.fillStyle = '#1c2138';
    ctx.beginPath();
    ctx.arc(px + s * 0.5, py + s * 0.5, s * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = Math.max(1.5, s * 0.035);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(px + s * 0.5, py + s * 0.46, s * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(px + s * 0.478, py + s * 0.48, s * 0.045, s * 0.11);
    ctx.restore();
  }
}

function drawPickups(ctx, game, s, time, x0, y0, x1, y1) {
  const { maze } = game;
  for (const [ci, kind] of maze.coins) {
    const x = ci % maze.w;
    const y = (ci / maze.w) | 0;
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const cx = (x + 0.5) * s;
    const bobY = Math.sin(time * 3 + (x * 7 + y * 13)) * s * 0.04;
    const cy = (y + 0.5) * s + bobY;
    if (kind === 'coin') {
      const squash = Math.abs(Math.cos(time * 3.2 + x + y));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(0.35 + squash * 0.65, 1);
      ctx.fillStyle = PALETTE.gold;
      ctx.strokeStyle = '#b97a12';
      ctx.lineWidth = Math.max(1.5, s * 0.035);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath();
      ctx.arc(-s * 0.05, -s * 0.06, s * 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // gem: mint diamond with sparkle
      ctx.save();
      ctx.translate(cx, cy);
      ctx.shadowColor = '#3fe0b0';
      ctx.shadowBlur = s * 0.25;
      ctx.fillStyle = '#3fe0b0';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.26);
      ctx.lineTo(s * 0.2, -s * 0.02);
      ctx.lineTo(0, s * 0.3);
      ctx.lineTo(-s * 0.2, -s * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.26);
      ctx.lineTo(s * 0.2, -s * 0.02);
      ctx.lineTo(-s * 0.2, -s * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  for (const ci of maze.oils) {
    const x = ci % maze.w;
    const y = (ci / maze.w) | 0;
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const cx = (x + 0.5) * s;
    const cy = (y + 0.55) * s + Math.sin(time * 2.4 + x * 3 + y) * s * 0.03;
    // oil flask
    ctx.fillStyle = '#ff9a3c';
    roundRect(ctx, cx - s * 0.13, cy - s * 0.16, s * 0.26, s * 0.36, s * 0.09);
    ctx.fill();
    ctx.fillStyle = '#c25e10';
    ctx.fillRect(cx - s * 0.06, cy - s * 0.28, s * 0.12, s * 0.14);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(cx - s * 0.08, cy - s * 0.1, s * 0.055, s * 0.22);
    ctx.fillStyle = '#fff3cf';
    ctx.font = `900 ${s * 0.2}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('✦', cx, cy + s * 0.12);
  }

  for (const key of maze.keys) {
    if (key.taken) continue;
    const cx = (key.x + 0.5) * s;
    const cy = (key.y + 0.5) * s + Math.sin(time * 3.4) * s * 0.05;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.62);
    glow.addColorStop(0, key.color.main + '66');
    glow.addColorStop(1, key.color.main + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.5 + Math.sin(time * 2) * 0.12);
    ctx.shadowColor = key.color.main;
    ctx.shadowBlur = s * 0.2;
    drawKeyIcon(ctx, 0, 0, s * 0.3, key.color.main);
    ctx.restore();
  }
}

function drawTraps(ctx, game, s, time, x0, y0, x1, y1) {
  const { maze } = game;
  for (const ci of maze.traps) {
    const x = ci % maze.w;
    const y = (ci / maze.w) | 0;
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const px = x * s;
    const py = y * s;
    const sprung = game.sprungTraps.has(ci);
    // pressure plate
    ctx.fillStyle = sprung ? '#3a2b3f' : '#4a3049';
    roundRect(ctx, px + s * 0.14, py + s * 0.14, s * 0.72, s * 0.72, s * 0.1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,93,126,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // spikes: raised when sprung or when the player is near (a warning)
    const near = Math.abs(game.player.cellX - x) + Math.abs(game.player.cellY - y) <= 2;
    const raise = sprung ? 1 : near ? 0.45 + Math.sin(time * 6) * 0.12 : 0.22;
    ctx.fillStyle = '#d7deF5';
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const bx = px + s * (0.3 + c * 0.2);
        const by = py + s * (0.78 - r * 0.06);
        const hgt = s * 0.34 * raise;
        ctx.beginPath();
        ctx.moveTo(bx - s * 0.07, by);
        ctx.lineTo(bx, by - hgt);
        ctx.lineTo(bx + s * 0.07, by);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawLanternLight(ctx, game, view, s, time) {
  const p = game.player;
  const px = p.x * s;
  const py = p.y * s;
  const oilFrac = Math.max(0, Math.min(1, game.oil / 100));
  const radius = s * (2.1 + oilFrac * 3.4) * (1 + Math.sin(time * 9) * 0.015);
  // warm pool of light
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const warm = ctx.createRadialGradient(px, py, 0, px, py, radius);
  warm.addColorStop(0, 'rgba(255,190,90,0.34)');
  warm.addColorStop(0.55, 'rgba(255,150,60,0.13)');
  warm.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // gentle night vignette at the edges of the play area
  const vx = view.areaX - view.originX;
  const vy = view.areaY - view.originY;
  const vg = ctx.createRadialGradient(
    vx + view.areaW / 2, vy + view.areaH / 2, Math.min(view.areaW, view.areaH) * 0.42,
    vx + view.areaW / 2, vy + view.areaH / 2, Math.max(view.areaW, view.areaH) * 0.78,
  );
  vg.addColorStop(0, 'rgba(4,6,18,0)');
  vg.addColorStop(1, 'rgba(4,6,18,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(vx, vy, view.areaW, view.areaH);
}

// ---------------------------------------------------------------- overlays

export function drawToast(ctx, game, width, barH) {
  if (!game.toast || game.toastT <= 0) return;
  const alpha = Math.min(1, game.toastT / 0.4, (game.toastDur - game.toastT) / 0.3 + 1);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = '600 16px system-ui, sans-serif';
  const w = Math.min(width - 40, ctx.measureText(game.toast).width + 44);
  const x = (width - w) / 2;
  const y = barH + 14;
  ctx.fillStyle = 'rgba(13,16,32,0.9)';
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, 40, 20);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(game.toast, width / 2, y + 21);
  ctx.restore();
}

export function drawTitle(ctx, game, width, height, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,8,20,0.72)';
  ctx.fillRect(0, 0, width, height);
  const cx = width / 2;
  let y = height * 0.2;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('✦', cx, y);
  y += 58;
  ctx.fillStyle = '#f2f4ff';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255,170,60,0.65)';
  ctx.shadowBlur = 26;
  ctx.fillText('LANTERN DEEP', cx, y);
  ctx.shadowBlur = 0;
  y += 40;
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = '#aebadd';
  ctx.fillText('Eight mazes under the hill. One lantern. Mind the wraiths.', cx, y);
  y += 52;

  const lines = [
    ['Move', 'WASD / arrow keys — or click / tap a tile to walk there'],
    ['Goal', 'Reach the coral EXIT portal in every maze'],
    ['Keys & doors', 'Coloured keys open matching doors on the way'],
    ['Lantern oil', 'Burns as you wander — wrong turns cost light. Grab flasks'],
    ['Danger', 'Spike plates add +3s. Wraiths cost a heart'],
    ['Score', 'Coins, gems, speed under par, hearts kept'],
  ];
  ctx.font = '600 16.5px system-ui, sans-serif';
  for (const [k, v] of lines) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(k, cx - 16, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dfe6ff';
    ctx.fillText(v, cx + 16, y);
    y += 30;
  }

  y += 26;
  const pulse = 1 + Math.sin(time * 4) * 0.03;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff8a5c';
  roundRect(ctx, -170, -27, 340, 54, 27);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('▶  PRESS ENTER TO DESCEND', 0, 2);
  ctx.restore();

  if (game.bestScore > 0) {
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = '#93a3cf';
    ctx.textAlign = 'center';
    ctx.fillText(`Best campaign score: ${game.bestScore}`, cx, y + 58);
  }
  ctx.restore();
}

export function drawLevelCard(ctx, game, width, height, time) {
  const r = game.lastResult;
  if (!r) return;
  ctx.save();
  ctx.fillStyle = 'rgba(6,8,20,0.55)';
  ctx.fillRect(0, 0, width, height);
  const cardW = Math.min(520, width - 48);
  const cardH = 430;
  const x = (width - cardW) / 2;
  const y = (height - cardH) / 2;
  ctx.fillStyle = 'rgba(17,21,42,0.97)';
  ctx.strokeStyle = 'rgba(255,209,102,0.6)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, cardW, cardH, 22);
  ctx.fill();
  ctx.stroke();

  const cx = width / 2;
  let cy = y + 58;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#3fe0b0';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(r.final ? '🏆 THE DEEP IS LIT!' : '✦ LEVEL CLEAR!', cx, cy);
  cy += 34;
  ctx.fillStyle = '#aebadd';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(`${r.levelName} — escaped in ${formatTime(r.time)} (par ${formatTime(r.parTime)})`, cx, cy);

  // stars
  cy += 52;
  for (let i = 0; i < 3; i++) {
    const earned = i < r.stars;
    ctx.fillStyle = earned ? '#ffd166' : 'rgba(255,209,102,0.18)';
    ctx.shadowColor = earned ? '#ffd166' : 'transparent';
    ctx.shadowBlur = earned ? 16 : 0;
    star(ctx, cx + (i - 1) * 64, cy, 26);
  }
  ctx.shadowBlur = 0;

  cy += 58;
  const rows = [
    ['Time', `${formatTime(r.time)}`, `+${r.timeBonus}`],
    ['Steps', `${r.steps} (par ${r.parSteps})`, ''],
    ['Coins & gems', `${r.coins}/${r.coinsTotal}`, `+${r.pickupScore}`],
    ['Hearts kept', `${r.hearts}/3`, `+${r.heartBonus}`],
  ];
  ctx.font = '600 16.5px system-ui, sans-serif';
  for (const [k, v, bonus] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#93a3cf';
    ctx.fillText(k, x + 52, cy);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f4ff';
    ctx.fillText(v, cx + 30, cy);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#3fe0b0';
    ctx.fillText(bonus, x + cardW - 52, cy);
    cy += 32;
  }

  cy += 8;
  ctx.strokeStyle = 'rgba(140,160,220,0.35)';
  ctx.beginPath();
  ctx.moveTo(x + 52, cy);
  ctx.lineTo(x + cardW - 52, cy);
  ctx.stroke();
  cy += 38;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2f4ff';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText(r.final ? 'Campaign score' : 'Total score', x + 52, cy);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText(String(r.totalScore), x + cardW - 52, cy);

  cy += 52;
  const pulse = 1 + Math.sin(time * 4) * 0.03;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff8a5c';
  roundRect(ctx, -180, -25, 360, 50, 25);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(r.final ? '▶  ENTER — PLAY AGAIN' : '▶  ENTER — NEXT MAZE', 0, 2);
  ctx.restore();
  ctx.restore();
}

export function drawGameOver(ctx, game, width, height, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,4,14,0.72)';
  ctx.fillRect(0, 0, width, height);
  const cx = width / 2;
  let y = height * 0.36;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5d7e';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255,93,126,0.6)';
  ctx.shadowBlur = 22;
  ctx.fillText('THE LANTERN GOES OUT', cx, y);
  ctx.shadowBlur = 0;
  y += 44;
  ctx.fillStyle = '#dfe6ff';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(`The wraiths caught you in ${game.spec.name}. Score so far: ${game.score + game.levelScore}`, cx, y);
  y += 64;
  const pulse = 1 + Math.sin(time * 4) * 0.03;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff8a5c';
  roundRect(ctx, -190, -26, 380, 52, 26);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('▶  ENTER — TRY THE MAZE AGAIN', 0, 2);
  ctx.restore();
  ctx.restore();
}

export function drawPause(ctx, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,8,20,0.6)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f4ff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', width / 2, height / 2 - 10);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#aebadd';
  ctx.fillText('P / Esc to resume · R restart maze · M mute', width / 2, height / 2 + 34);
  ctx.restore();
}

export { drawHeart };
