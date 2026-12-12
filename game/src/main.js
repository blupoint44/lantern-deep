// main.js — Lantern Deep game state and loop.
//
// You are a lantern-bearer descending eight mazes. Reach the coral EXIT
// portal in each: keys open coloured doors on the route, spike plates add
// time, wraiths patrol and chase, and your lantern oil burns down as you
// wander — so wrong turns cost light, speed and score. The map only fills
// in where you have actually been.

import { generateMaze, bfsPath, idx } from './maze-gen.js';
import { LEVELS, SCORE } from './levels.js';
import { Player } from './player.js';
import { Wraith } from './enemies.js';
import { Particles } from './particles.js';
import { revealAround, drawMinimap } from './minimap.js';
import { drawHud } from './hud.js';
import { drawWorld, drawToast, drawTitle, drawLevelCard, drawGameOver, drawPause } from './render.js';
import { Input } from './input.js';
import { ensureAudio, startPad, toggleMute, sfx } from './audio.js';
import { makeRng, clamp, lerp } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const BAR_H = 66;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // deterministic screenshot states

const game = {
  state: 'title', // title | play | clear | over | pause
  levelIndex: 0,
  levelCount: LEVELS.length,
  spec: LEVELS[0],
  maze: null,
  player: null,
  wraiths: [],
  particles: new Particles(),
  explored: new Set(),
  openDoors: new Set(),
  sprungTraps: new Set(),
  heldKeys: [],
  hearts: 3,
  oil: 100,
  elapsed: 0,
  parTime: 60,
  score: 0, // banked from finished levels
  levelScore: 0, // earned in the current level
  pickupScore: 0,
  coinsCollected: 0,
  coinsTotal: 0,
  toast: '',
  toastT: 0,
  toastDur: 0,
  doorRattle: null,
  walkTarget: null,
  shake: 0,
  lastResult: null,
  bestScore: Number(localStorage.getItem('lantern-deep-best') || 0),
  rng: makeRng(987654),
  camX: 0,
  camY: 0,
  time: 0,
};

let view = { cell: 48, originX: 0, originY: BAR_H, areaX: 0, areaY: BAR_H, areaW: 0, areaH: 0 };
let W = 0;
let H = 0;
let dpr = 1;

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
}
window.addEventListener('resize', resize);
resize();

function showToast(text, dur = 3.4) {
  game.toast = text;
  game.toastDur = dur;
  game.toastT = dur;
  statusEl.textContent = text;
}

function loadLevel(index, { keepScore = true } = {}) {
  game.levelIndex = index;
  game.spec = LEVELS[index];
  game.maze = generateMaze(game.spec);
  game.player = new Player(game.maze.start);
  game.wraiths = game.maze.patrolSpawns.map((s, i) => new Wraith(s, i + 1));
  game.explored = new Set();
  game.openDoors = new Set();
  game.sprungTraps = new Set();
  game.heldKeys = [];
  game.hearts = 3;
  game.oil = 100;
  game.elapsed = 0;
  game.levelScore = 0;
  game.pickupScore = 0;
  game.coinsCollected = 0;
  game.coinsTotal = game.maze.coins.size;
  game.walkTarget = null;
  game.doorRattle = null;
  game.shake = 0;
  game.particles.clear();
  if (!keepScore) game.score = 0;
  // Par: solution steps at a brisk walk plus key detours, with slack.
  game.parTime = Math.round(game.maze.parSteps / 3.4 + game.spec.doors * 14 + 12);
  revealAround(game.maze, game.explored, game.maze.start.x, game.maze.start.y, 3);
  snapCamera();
}

function computeView() {
  const areaW = W;
  const areaH = H - BAR_H;
  const { maze } = game;
  // Show roughly 16x11 cells; small mazes fit whole with room to breathe.
  const fit = Math.min(areaW / maze.w, areaH / maze.h);
  const cell = clamp(Math.min(areaW / 16.5, areaH / 11.5), 26, 64);
  const useCell = fit >= cell ? Math.min(fit, 64) : cell;
  view = {
    cell: useCell,
    areaX: 0,
    areaY: BAR_H,
    areaW,
    areaH,
    originX: 0,
    originY: BAR_H,
  };
  return view;
}

function snapCamera() {
  computeView();
  const { maze, player } = game;
  const s = view.cell;
  const mapW = maze.w * s;
  const mapH = maze.h * s;
  game.camX = mapW <= view.areaW
    ? (view.areaW - mapW) / 2
    : clamp(view.areaW / 2 - player.x * s, view.areaW - mapW - 8, 8);
  game.camY = mapH <= view.areaH
    ? BAR_H + (view.areaH - mapH) / 2
    : clamp(BAR_H + view.areaH / 2 - player.y * s, BAR_H + view.areaH - mapH - 8, BAR_H + 8);
}

function updateCamera(dt) {
  computeView();
  const { maze, player } = game;
  const s = view.cell;
  const mapW = maze.w * s;
  const mapH = maze.h * s;
  const targetX = mapW <= view.areaW
    ? (view.areaW - mapW) / 2
    : clamp(view.areaW / 2 - player.x * s, view.areaW - mapW - 8, 8);
  const targetY = mapH <= view.areaH
    ? BAR_H + (view.areaH - mapH) / 2
    : clamp(BAR_H + view.areaH / 2 - player.y * s, BAR_H + view.areaH - mapH - 8, BAR_H + 8);
  const k = 1 - Math.pow(0.0015, dt); // smooth follow, frame-rate independent
  game.camX = lerp(game.camX, targetX, k);
  game.camY = lerp(game.camY, targetY, k);
  let shakeX = 0;
  let shakeY = 0;
  if (game.shake > 0) {
    game.shake = Math.max(0, game.shake - dt * 2.4);
    const mag = game.shake * 9;
    shakeX = (Math.random() - 0.5) * mag;
    shakeY = (Math.random() - 0.5) * mag;
  }
  view.originX = game.camX + shakeX;
  view.originY = game.camY + shakeY;
}

function addScore(points, x, y, label) {
  game.levelScore += points;
  if (label) game.particles.floatText(x, y - 0.4, label);
}

function onArrive(x, y) {
  const { maze } = game;
  const ci = idx(maze, x, y);
  revealAround(maze, game.explored, x, y, 3);

  const kind = maze.coins.get(ci);
  if (kind) {
    maze.coins.delete(ci);
    game.coinsCollected++;
    if (kind === 'gem') {
      addScore(SCORE.gem, x + 0.5, y + 0.5, `+${SCORE.gem} GEM`);
      game.pickupScore += SCORE.gem;
      game.particles.burst(x + 0.5, y + 0.5, { color: ['#3fe0b0', '#b8ffe9', '#ffffff'], count: 20 });
      sfx.gem();
    } else {
      addScore(SCORE.coin, x + 0.5, y + 0.5, `+${SCORE.coin}`);
      game.pickupScore += SCORE.coin;
      game.particles.burst(x + 0.5, y + 0.5, { color: ['#ffd166', '#fff3cf'], count: 10, speed: 1.8 });
      sfx.coin();
    }
  }

  if (maze.oils.has(ci)) {
    maze.oils.delete(ci);
    game.oil = Math.min(100, game.oil + 45);
    game.particles.burst(x + 0.5, y + 0.5, { color: ['#ff9a3c', '#ffd166'], count: 14 });
    game.particles.floatText(x + 0.5, y + 0.1, '+OIL', '#ffb02e');
    sfx.oil();
  }

  for (const key of maze.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      game.heldKeys.push(key.color);
      addScore(SCORE.key, x + 0.5, y + 0.5, `${key.color.label} key!`);
      game.particles.burst(x + 0.5, y + 0.5, { color: [key.color.main, '#ffffff'], count: 22 });
      showToast(`${key.color.label} key in hand — find the ${key.color.label.toLowerCase()} door.`, 2.6);
      sfx.key();
    }
  }

  if (maze.traps.has(ci) && !game.sprungTraps.has(ci)) {
    game.sprungTraps.add(ci);
    game.elapsed += SCORE.trapTimePenalty;
    game.player.stun = 0.45;
    game.player.path.length = 0;
    game.walkTarget = null;
    game.shake = 0.7;
    game.particles.burst(x + 0.5, y + 0.5, { color: ['#ff5d7e', '#d7def5'], count: 18, speed: 3 });
    game.particles.floatText(x + 0.5, y + 0.1, `SPIKES +${SCORE.trapTimePenalty}s`, '#ff8fa8');
    sfx.trap();
  }

  if (x === maze.exit.x && y === maze.exit.y) finishLevel();
}

function onLockedDoor(x, y) {
  const ci = idx(game.maze, x, y);
  const door = game.maze.doors.get(ci);
  if (!door) return;
  const keyAt = game.heldKeys.findIndex((c) => c.id === door.color.id);
  if (keyAt >= 0) {
    game.heldKeys.splice(keyAt, 1);
    game.openDoors.add(ci);
    addScore(SCORE.door, x + 0.5, y + 0.5, `${door.color.label} door open!`);
    game.particles.burst(x + 0.5, y + 0.5, { color: [door.color.main, '#ffd166', '#ffffff'], count: 30, speed: 3.4 });
    game.shake = 0.35;
    showToast(`The ${door.color.label.toLowerCase()} door swings open.`, 2.2);
    sfx.door();
    // Walk through automatically — the player clearly meant to.
    const dx = x - game.player.cellX;
    const dy = y - game.player.cellY;
    game.player.queuedDir = dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0;
  } else {
    game.doorRattle = { cell: ci, strength: 1 };
    showToast(`Locked. You need the ${door.color.label.toLowerCase()} key.`, 2.4);
    sfx.locked();
  }
}

function hurtByWraith(wraith) {
  game.hearts--;
  game.shake = 1;
  game.particles.burst(game.player.x, game.player.y, { color: ['#a55eea', '#ff5d7e', '#ffffff'], count: 28, speed: 3.6 });
  sfx.hit();
  if (game.hearts <= 0) {
    game.state = 'over';
    sfx.lose();
    return;
  }
  showToast(`A wraith got you! ${game.hearts} ${game.hearts === 1 ? 'heart' : 'hearts'} left — back to the start.`, 3);
  // Back to the start rug; wraiths return home so the retry is fair.
  game.player.reset(game.maze.start);
  game.player.invuln = 2;
  game.walkTarget = null;
  for (const w of game.wraiths) {
    w.cellX = w.home.x;
    w.cellY = w.home.y;
    w.x = w.home.x + 0.5;
    w.y = w.home.y + 0.5;
    w.fromX = w.x; w.fromY = w.y; w.toX = w.x; w.toY = w.y;
    w.progress = 1;
    w.path = [];
    w.mode = 'patrol';
  }
  void wraith;
  snapCamera();
}

function finishLevel() {
  const timeBonus = Math.round(clamp((game.parTime - game.elapsed) / game.parTime, 0, 1) * SCORE.parBonusMax);
  const heartBonus = game.hearts * SCORE.perHeartLeft;
  const levelTotal = SCORE.finishBase + timeBonus + heartBonus + game.levelScore;
  game.score += levelTotal;
  game.levelScore = 0;
  const coinFrac = game.coinsTotal ? game.coinsCollected / game.coinsTotal : 1;
  const stars = 1 + (game.elapsed <= game.parTime ? 1 : 0) + (coinFrac >= 0.6 && game.hearts === 3 ? 1 : 0);
  const final = game.levelIndex === LEVELS.length - 1;
  game.lastResult = {
    final,
    levelName: game.spec.name,
    time: game.elapsed,
    parTime: game.parTime,
    steps: game.player.steps,
    parSteps: game.maze.parSteps,
    coins: game.coinsCollected,
    coinsTotal: game.coinsTotal,
    hearts: game.hearts,
    timeBonus,
    heartBonus,
    pickupScore: game.pickupScore + SCORE.finishBase,
    stars,
    totalScore: game.score,
  };
  game.state = 'clear';
  game.particles.confetti(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, 110);
  game.particles.burst(game.player.x, game.player.y, { color: ['#ffd166', '#ff5d7e', '#3fe0b0'], count: 36, speed: 4 });
  sfx.win();
  if (final && game.score > game.bestScore) {
    game.bestScore = game.score;
    localStorage.setItem('lantern-deep-best', String(game.bestScore));
  }
  statusEl.textContent = `Level clear. Score ${game.score}.`;
}

function update(dt) {
  game.time += dt;
  if (game.toastT > 0) game.toastT -= dt;
  if (game.doorRattle) {
    game.doorRattle.strength -= dt * 2.2;
    if (game.doorRattle.strength <= 0) game.doorRattle = null;
  }
  game.particles.update(dt);
  updateCamera(dt);
  if (game.state !== 'play') return;

  game.elapsed += dt;
  // Oil burns with time and distance; empty lantern = slower, dimmer.
  const speed = game.oil > 0 ? 4.6 : 3.1;
  game.oil = Math.max(0, game.oil - dt * (game.player.moving ? 1.55 : 0.55));

  const world = { maze: game.maze, openDoors: game.openDoors };
  const events = game.player.update(dt, world, speed);
  for (const e of events) {
    if (e.type === 'step') sfx.step();
    else if (e.type === 'bump') sfx.bump();
    else if (e.type === 'locked') onLockedDoor(e.x, e.y);
    else if (e.type === 'arrive') onArrive(e.x, e.y);
  }
  if (game.state !== 'play') return; // finished mid-events
  if (!game.player.path.length) game.walkTarget = null;

  const wraithSpeed = 2.5 + game.levelIndex * 0.14;
  for (const w of game.wraiths) {
    w.update(dt, world, game.player.cell, wraithSpeed, game.rng);
    const dx = w.x - game.player.x;
    const dy = w.y - game.player.y;
    if (game.player.invuln <= 0 && dx * dx + dy * dy < 0.34) {
      hurtByWraith(w);
      break;
    }
  }

  // Exit portal sparkles, so it draws the eye from across the hall.
  if (Math.random() < dt * 6) {
    game.particles.burst(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, {
      count: 1, color: ['#ff8fa8', '#ffd9e2'], speed: 0.7, size: 0.06, life: 0.9, gravity: -0.6,
    });
  }
  // Lantern embers.
  if (Math.random() < dt * 10) {
    game.particles.burst(game.player.x + 0.3, game.player.y, {
      count: 1, color: ['#ffcf5e', '#ff9a3c'], speed: 0.25, size: 0.045, life: 0.7, gravity: -1.1,
    });
  }
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0a0d1d';
  ctx.fillRect(0, 0, W, H);
  drawWorld(ctx, game, view, game.time);
  drawHud(ctx, game, W, BAR_H);

  // minimap panel, bottom-right — the EXIT portal lives top-right and
  // must never hide behind the map
  const mmW = clamp(W * 0.24, 210, 300);
  const mmH = clamp(mmW * (game.maze.h / game.maze.w) + 44, 150, 300);
  drawMinimap(ctx, game, { x: W - mmW - 14, y: H - mmH - 14, w: mmW, h: mmH }, game.time);

  // controls hint, bottom-left
  if (game.state === 'play') {
    ctx.save();
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(174,186,221,0.75)';
    ctx.textAlign = 'left';
    ctx.fillText('WASD / arrows · click a tile to walk · P pause · R restart · M mute', 14, H - 14);
    ctx.restore();
  }

  drawToast(ctx, game, W, BAR_H);
  if (game.state === 'title') drawTitle(ctx, game, W, H, game.time);
  else if (game.state === 'clear') {
    drawLevelCard(ctx, game, W, H, game.time);
    // confetti rains over the card, not under its dimmer
    ctx.save();
    ctx.translate(view.originX, view.originY);
    game.particles.draw(ctx, view.cell);
    ctx.restore();
  }
  else if (game.state === 'over') drawGameOver(ctx, game, W, H, game.time);
  else if (game.state === 'pause') drawPause(ctx, W, H);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------- input

function startRun() {
  ensureAudio();
  startPad();
  loadLevel(0, { keepScore: false });
  game.state = 'play';
  showToast(game.spec.intro, 4.2);
  sfx.ui();
}

function advance() {
  ensureAudio();
  if (game.state === 'title') startRun();
  else if (game.state === 'clear') {
    if (game.lastResult.final) startRun();
    else {
      loadLevel(game.levelIndex + 1);
      game.state = 'play';
      showToast(game.spec.intro, 4.2);
      sfx.ui();
    }
  } else if (game.state === 'over') {
    loadLevel(game.levelIndex);
    game.state = 'play';
    showToast(game.spec.intro, 3.4);
    sfx.ui();
  }
}

new Input(canvas, {
  onDir(dir, fresh) {
    ensureAudio();
    if (game.state !== 'play') return;
    if (fresh && dir >= 0) {
      game.player.queuedDir = dir;
      game.player.heldDir = dir;
      game.player.path.length = 0;
      game.walkTarget = null;
    } else {
      game.player.heldDir = dir;
    }
  },
  onTap(px, py) {
    ensureAudio();
    if (game.state !== 'play') {
      advance();
      return;
    }
    const cellX = Math.floor((px - view.originX) / view.cell);
    const cellY = Math.floor((py - view.originY) / view.cell);
    const { maze, player } = game;
    if (cellX < 0 || cellY < 0 || cellX >= maze.w || cellY >= maze.h) return;
    // Path to the tapped cell; if a locked door blocks, walk to the door.
    let path = bfsPath(maze, player.cellX, player.cellY, cellX, cellY, game.openDoors);
    if (!path) {
      const allOpen = new Set(maze.doors.keys());
      const hopeful = bfsPath(maze, player.cellX, player.cellY, cellX, cellY, allOpen);
      if (hopeful) {
        const doorAt = hopeful.findIndex((c) => maze.doors.has(idx(maze, c.x, c.y)) && !game.openDoors.has(idx(maze, c.x, c.y)));
        if (doorAt >= 0) path = hopeful.slice(0, doorAt + 1);
      }
    }
    if (path && path.length) {
      player.path = path;
      player.heldDir = -1;
      player.queuedDir = -1;
      game.walkTarget = { x: cellX, y: cellY };
    }
  },
  onKey(code) {
    ensureAudio();
    if (code === 'Enter' || code === 'Space') advance();
    else if (code === 'KeyM') showToast(toggleMute() ? 'Sound off' : 'Sound on', 1.4);
    else if ((code === 'KeyP' || code === 'Escape') && (game.state === 'play' || game.state === 'pause')) {
      game.state = game.state === 'play' ? 'pause' : 'play';
    } else if (code === 'KeyR' && (game.state === 'play' || game.state === 'pause' || game.state === 'over')) {
      loadLevel(game.levelIndex);
      game.state = 'play';
      showToast('Maze reset. Fresh lantern, fresh clock.', 2);
    }
  },
});

// ------------------------------------------------------- screenshot states
// ?shot=cover|start|hard|win pins a deterministic, photogenic moment:
// explored fog partly filled, a run mid-flight with time/steps counted.

function teleportAlong(path, upto) {
  const { maze, player } = game;
  for (let i = 0; i <= upto && i < path.length; i++) {
    revealAround(maze, game.explored, path[i].x, path[i].y, 3);
  }
  const cell = path[Math.min(upto, path.length - 1)];
  player.cellX = cell.x;
  player.cellY = cell.y;
  player.x = cell.x + 0.5;
  player.y = cell.y + 0.5;
  player.fromX = player.x; player.fromY = player.y;
  player.toX = player.x; player.toY = player.y;
  player.progress = 1;
  player.steps = upto + 9;
  snapCamera();
}

function setupShot(kind) {
  if (kind === 'start') {
    loadLevel(0, { keepScore: false });
    game.state = 'play';
    const path = bfsPath(game.maze, game.maze.start.x, game.maze.start.y, game.maze.exit.x, game.maze.exit.y, new Set());
    teleportAlong(path, 5);
    game.elapsed = 9;
    game.oil = 92;
    game.levelScore = 150;
    game.coinsCollected = 3;
    showToast(game.spec.intro, 30);
  } else if (kind === 'hard') {
    loadLevel(6, { keepScore: false });
    game.score = 12450;
    game.state = 'play';
    const allOpen = new Set(game.maze.doors.keys());
    const path = bfsPath(game.maze, game.maze.start.x, game.maze.start.y, game.maze.exit.x, game.maze.exit.y, allOpen);
    // Open the first door, hold the second key, stand deep in the maze.
    const doorList = [...game.maze.doors.keys()];
    if (doorList[0] !== undefined) game.openDoors.add(doorList[0]);
    if (game.maze.keys[1]) game.heldKeys.push(game.maze.keys[1].color);
    if (game.maze.keys[0]) game.maze.keys[0].taken = true;
    teleportAlong(path, Math.floor(path.length * 0.52));
    // Bring two wraiths into frame, one chasing.
    const p = game.player;
    const spots = [
      { x: p.cellX + 3, y: p.cellY - 2 },
      { x: p.cellX - 4, y: p.cellY + 2 },
      { x: p.cellX + 5, y: p.cellY + 3 },
    ];
    game.wraiths.forEach((w, i) => {
      const spot = spots[i % spots.length];
      const cx = clamp(spot.x, 0, game.maze.w - 1);
      const cy = clamp(spot.y, 0, game.maze.h - 1);
      w.cellX = cx; w.cellY = cy;
      w.x = cx + 0.5; w.y = cy + 0.5;
      w.fromX = w.x; w.fromY = w.y; w.toX = w.x; w.toY = w.y;
      w.progress = 1;
      if (i === 0) w.mode = 'chase';
    });
    game.elapsed = 96;
    game.oil = 57;
    game.hearts = 2;
    game.levelScore = 1150;
    game.coinsCollected = 13;
    showToast('Three seals and the court is awake. Keep the light lit.', 30);
  } else if (kind === 'win') {
    loadLevel(2, { keepScore: false });
    game.score = 0;
    game.state = 'play';
    const allOpen = new Set(game.maze.doors.keys());
    const path = bfsPath(game.maze, game.maze.start.x, game.maze.start.y, game.maze.exit.x, game.maze.exit.y, allOpen);
    teleportAlong(path, path.length - 1);
    for (const ci of game.maze.doors.keys()) game.openDoors.add(ci);
    game.elapsed = 41;
    game.player.steps = game.maze.parSteps + 14;
    game.coinsCollected = 11;
    game.levelScore = 900;
    game.pickupScore = 800;
    finishLevel();
    game.particles.confetti(game.maze.w / 2, game.maze.h * 0.32, 70);
    // Freeze confetti mid-air for the camera.
    for (let i = 0; i < 15; i++) game.particles.update(1 / 60);
  } else {
    // cover: mid-run in Wraith Hollow, door ahead, map half-filled
    loadLevel(2, { keepScore: false });
    game.score = 3200;
    game.state = 'play';
    const allOpen = new Set(game.maze.doors.keys());
    const path = bfsPath(game.maze, game.maze.start.x, game.maze.start.y, game.maze.exit.x, game.maze.exit.y, allOpen);
    if (game.maze.keys[0]) {
      game.maze.keys[0].taken = true;
      game.heldKeys.push(game.maze.keys[0].color);
      revealAround(game.maze, game.explored, game.maze.keys[0].x, game.maze.keys[0].y, 3);
    }
    teleportAlong(path, Math.floor(path.length * 0.55));
    const p = game.player;
    if (game.wraiths[0]) {
      const w = game.wraiths[0];
      const cx = clamp(p.cellX + 2, 0, game.maze.w - 1);
      const cy = clamp(p.cellY - 2, 0, game.maze.h - 1);
      w.cellX = cx; w.cellY = cy;
      w.x = cx + 0.5; w.y = cy + 0.5;
      w.fromX = w.x; w.fromY = w.y; w.toX = w.x; w.toY = w.y;
      w.progress = 1;
    }
    game.elapsed = 38;
    game.oil = 74;
    game.levelScore = 650;
    game.coinsCollected = 7;
    game.particles.burst(p.x + 1.5, p.y - 0.5, { color: ['#ffd166', '#fff3cf'], count: 12, speed: 1.6 });
    showToast('Amber key in hand — the door is close. Mind the wraith.', 30);
  }
  game.time = 12.34; // pleasant animation phase for every shot
}

loadLevel(0, { keepScore: false });
if (SHOT) setupShot(SHOT);
requestAnimationFrame(frame);
