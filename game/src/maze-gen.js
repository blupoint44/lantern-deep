// maze-gen.js — maze generation and grid queries.
//
// A maze is a grid of cells; each cell stores a wall bitmask (N=1, E=2, S=4,
// W=8). Generation is an iterative recursive-backtracker carve, then a
// "braid" pass knocks out extra walls so the maze has loops — a wrong turn
// should cost time and lantern oil, not be a guaranteed dead end every time.
// Doors sit ON the solution path; their keys hide in dead ends reachable
// before the door, so a level is always solvable in order.

import { makeRng, shuffle, randInt } from './rng.js';

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'north' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'east' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'south' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'west' },
];

export const KEY_COLORS = [
  { id: 'amber', main: '#ffb02e', dark: '#b97a12', label: 'Amber' },
  { id: 'rose', main: '#ff5d7e', dark: '#b02a47', label: 'Rose' },
  { id: 'mint', main: '#3fe0b0', dark: '#189a72', label: 'Mint' },
];

export function idx(maze, x, y) {
  return y * maze.w + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.w && y < maze.h;
}

/** Can you step from (x,y) in direction d? Doors block unless opened. */
export function canStep(maze, x, y, d, openDoors) {
  const cell = maze.walls[idx(maze, x, y)];
  if (cell & d.bit) return false;
  const nx = x + d.dx;
  const ny = y + d.dy;
  if (!inBounds(maze, nx, ny)) return false;
  const door = maze.doors.get(idx(maze, nx, ny));
  if (door && !(openDoors && openDoors.has(idx(maze, nx, ny)))) return false;
  return true;
}

/** Breadth-first distances from (sx,sy); -1 = unreachable. Doors per openDoors. */
export function bfsDistances(maze, sx, sy, openDoors) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = [idx(maze, sx, sy)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % maze.w;
    const cy = (cur / maze.w) | 0;
    for (const d of DIRS) {
      if (!canStep(maze, cx, cy, d, openDoors)) continue;
      const ni = idx(maze, cx + d.dx, cy + d.dy);
      if (dist[ni] === -1) {
        dist[ni] = dist[cur] + 1;
        queue.push(ni);
      }
    }
  }
  return dist;
}

/** Shortest path (list of {x,y}, start excluded) or null. */
export function bfsPath(maze, sx, sy, tx, ty, openDoors) {
  if (sx === tx && sy === ty) return [];
  const prev = new Int32Array(maze.w * maze.h).fill(-2);
  const start = idx(maze, sx, sy);
  const goal = idx(maze, tx, ty);
  prev[start] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === goal) break;
    const cx = cur % maze.w;
    const cy = (cur / maze.w) | 0;
    for (const d of DIRS) {
      if (!canStep(maze, cx, cy, d, openDoors)) continue;
      const ni = idx(maze, cx + d.dx, cy + d.dy);
      if (prev[ni] === -2) {
        prev[ni] = cur;
        queue.push(ni);
      }
    }
  }
  if (prev[goal] === -2) return null;
  const path = [];
  for (let cur = goal; cur !== start; cur = prev[cur]) {
    path.push({ x: cur % maze.w, y: (cur / maze.w) | 0 });
  }
  return path.reverse();
}

function carve(w, h, rng) {
  const walls = new Uint8Array(w * h).fill(15);
  const seen = new Uint8Array(w * h);
  const stack = [{ x: 0, y: 0 }];
  seen[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny * w + nx];
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const d = options[Math.floor(rng() * options.length)];
    const nx = cur.x + d.dx;
    const ny = cur.y + d.dy;
    walls[cur.y * w + cur.x] &= ~d.bit;
    walls[ny * w + nx] &= ~d.opp;
    seen[ny * w + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  return walls;
}

function braid(w, h, walls, rng, loops) {
  // Knock out `loops` interior walls to create alternate routes.
  let knocked = 0;
  let guard = loops * 30;
  while (knocked < loops && guard-- > 0) {
    const x = randInt(rng, 0, w - 1);
    const y = randInt(rng, 0, h - 1);
    const d = DIRS[randInt(rng, 0, 3)];
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    if (!(walls[y * w + x] & d.bit)) continue;
    walls[y * w + x] &= ~d.bit;
    walls[ny * w + nx] &= ~d.opp;
    knocked++;
  }
}

/**
 * Build one level's maze from its spec (see levels.js).
 * Returns walls, start/exit, doors+keys, coins, traps, oil, patrol spawns,
 * and the solution path length (for par time / scoring).
 */
export function generateMaze(spec) {
  const rng = makeRng(spec.seed);
  const { w, h } = spec;
  const walls = carve(w, h, rng);
  braid(w, h, walls, rng, spec.loops);

  const maze = {
    w, h, walls,
    start: { x: 0, y: h - 1 },
    exit: { x: w - 1, y: 0 },
    doors: new Map(), // cellIndex -> {color, x, y}
    keys: [],         // {color, x, y, taken}
    coins: new Map(), // cellIndex -> 'coin' | 'gem'
    traps: new Set(), // cellIndex
    oils: new Set(),  // cellIndex
    patrolSpawns: [],
    solution: [],
    parSteps: 0,
  };

  const openAll = new Set();
  const solution = bfsPath(maze, maze.start.x, maze.start.y, maze.exit.x, maze.exit.y, openAll) || [];
  maze.solution = solution;
  maze.parSteps = solution.length;
  const onSolution = new Set(solution.map((c) => idx(maze, c.x, c.y)));
  onSolution.add(idx(maze, maze.start.x, maze.start.y));

  // --- doors on the solution path, keys in reachable dead ends before them.
  const doorCells = [];
  for (let i = 0; i < spec.doors; i++) {
    const frac = (i + 1) / (spec.doors + 1);
    let at = Math.floor(solution.length * frac);
    // Nudge to a cell that is not adjacent to another door / start / exit.
    while (at < solution.length - 2) {
      const c = solution[at];
      const ci = idx(maze, c.x, c.y);
      const nearDoor = doorCells.some((d) => Math.abs(d.x - c.x) + Math.abs(d.y - c.y) < 4);
      if (!nearDoor && at > 3) break;
      at++;
    }
    if (at >= solution.length - 1) break;
    const cell = solution[at];
    const color = KEY_COLORS[i % KEY_COLORS.length];
    maze.doors.set(idx(maze, cell.x, cell.y), { color, x: cell.x, y: cell.y });
    doorCells.push(cell);
  }

  // Keys: for door i, the reachable region is "all earlier doors open, this
  // and later doors shut". Prefer a dead end off the solution path.
  const doorList = [...maze.doors.entries()];
  doorList.forEach(([doorIdx, door], i) => {
    const open = new Set(doorList.slice(0, i).map(([di]) => di));
    const dist = bfsDistances(maze, maze.start.x, maze.start.y, open);
    const candidates = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ci = idx(maze, x, y);
        if (dist[ci] < 4) continue;
        if (maze.doors.has(ci)) continue;
        if (x === maze.exit.x && y === maze.exit.y) continue;
        if (maze.keys.some((k) => k.x === x && k.y === y)) continue;
        const degree = DIRS.filter((d) => !(walls[ci] & d.bit)).length;
        const score = (degree === 1 ? 100 : 0) + (onSolution.has(ci) ? 0 : 40) + dist[ci];
        candidates.push({ x, y, score });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    const top = candidates.slice(0, 6);
    const chosen = top.length ? top[Math.floor(rng() * top.length)] : { x: 1, y: h - 1 };
    maze.keys.push({ color: door.color, x: chosen.x, y: chosen.y, taken: false });
  });

  // --- scatter pickups / hazards on free cells.
  const distAll = bfsDistances(maze, maze.start.x, maze.start.y, new Set(maze.doors.keys()));
  const free = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ci = idx(maze, x, y);
      if (distAll[ci] < 3) continue;
      if (maze.doors.has(ci)) continue;
      if (x === maze.exit.x && y === maze.exit.y) continue;
      if (maze.keys.some((k) => k.x === x && k.y === y)) continue;
      free.push({ x, y, ci, dist: distAll[ci] });
    }
  }
  const shuffled = shuffle(rng, free);
  const used = new Set();
  const take = (n, filter) => {
    const out = [];
    for (const c of shuffled) {
      if (out.length >= n) break;
      if (used.has(c.ci)) continue;
      if (filter && !filter(c)) continue;
      used.add(c.ci);
      out.push(c);
    }
    return out;
  };

  for (const c of take(spec.coins)) maze.coins.set(c.ci, 'coin');
  // Gems reward the far corners: the most distant free cells.
  const far = free.filter((c) => !used.has(c.ci)).sort((a, b) => b.dist - a.dist);
  for (const c of far.slice(0, spec.gems)) {
    used.add(c.ci);
    maze.coins.set(c.ci, 'gem');
  }
  // Traps sit on or near the solution path — greed and haste get punished,
  // but never on the very first steps.
  for (const c of take(spec.traps, (c) => onSolution.has(c.ci) && c.dist > 6)) maze.traps.add(c.ci);
  for (const c of take(spec.oils)) maze.oils.add(c.ci);

  // Patrol spawns: far from start, spread apart.
  const spawnPool = shuffle(rng, free.filter((c) => c.dist > Math.max(8, maze.parSteps * 0.35)));
  for (const c of spawnPool) {
    if (maze.patrolSpawns.length >= spec.patrols) break;
    if (maze.patrolSpawns.some((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) < 6)) continue;
    maze.patrolSpawns.push({ x: c.x, y: c.y });
  }

  return maze;
}
