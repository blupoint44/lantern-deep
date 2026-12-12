// enemies.js — wraith patrollers. Each wraith drifts between far-apart
// waypoints along real maze paths; if the lantern-bearer comes within
// earshot it gives chase, and gives up after losing the scent. Touching
// one costs a heart (handled by main).

import { bfsPath, bfsDistances, idx } from './maze-gen.js';
import { clamp } from './rng.js';

const SIGHT = 5; // cells, Manhattan through corridors (BFS distance)
const LOSE_AFTER = 3.2; // seconds without sight before returning to patrol

export class Wraith {
  constructor(spawn, seedOffset) {
    this.home = { ...spawn };
    this.cellX = spawn.x;
    this.cellY = spawn.y;
    this.x = spawn.x + 0.5;
    this.y = spawn.y + 0.5;
    this.fromX = this.x;
    this.fromY = this.y;
    this.toX = this.x;
    this.toY = this.y;
    this.progress = 1;
    this.path = [];
    this.mode = 'patrol'; // 'patrol' | 'chase'
    this.loseTimer = 0;
    this.phase = seedOffset * 1.7;
    this.repath = 0;
  }

  get moving() {
    return this.progress < 1;
  }

  update(dt, world, playerCell, speed, rng) {
    const distToPlayer = bfsDistances(world.maze, this.cellX, this.cellY, world.openDoors)[
      idx(world.maze, playerCell.x, playerCell.y)
    ];
    const sees = distToPlayer >= 0 && distToPlayer <= SIGHT;
    if (sees) {
      this.mode = 'chase';
      this.loseTimer = 0;
    } else if (this.mode === 'chase') {
      this.loseTimer += dt;
      if (this.loseTimer > LOSE_AFTER) {
        this.mode = 'patrol';
        this.path = [];
      }
    }

    this.repath -= dt;
    if (!this.moving && (this.path.length === 0 || (this.mode === 'chase' && this.repath <= 0))) {
      this.repath = 0.45;
      if (this.mode === 'chase') {
        this.path = bfsPath(world.maze, this.cellX, this.cellY, playerCell.x, playerCell.y, world.openDoors) || [];
      } else {
        // Patrol: head for a random cell a good walk away.
        const dist = bfsDistances(world.maze, this.cellX, this.cellY, world.openDoors);
        const far = [];
        for (let y = 0; y < world.maze.h; y++) {
          for (let x = 0; x < world.maze.w; x++) {
            const d = dist[idx(world.maze, x, y)];
            if (d >= 7 && d <= 16) far.push({ x, y });
          }
        }
        if (far.length) {
          const target = far[Math.floor(rng() * far.length)];
          this.path = bfsPath(world.maze, this.cellX, this.cellY, target.x, target.y, world.openDoors) || [];
        }
      }
    }

    if (!this.moving && this.path.length) {
      const next = this.path.shift();
      // A door may have closed the route since planning; replan next tick.
      if (Math.abs(next.x - this.cellX) + Math.abs(next.y - this.cellY) === 1) {
        this.fromX = this.x;
        this.fromY = this.y;
        this.toX = next.x + 0.5;
        this.toY = next.y + 0.5;
        this.cellX = next.x;
        this.cellY = next.y;
        this.progress = 0;
      } else {
        this.path = [];
      }
    }

    if (this.moving) {
      const rate = this.mode === 'chase' ? speed * 1.18 : speed;
      this.progress = clamp(this.progress + dt * rate, 0, 1);
      const t = this.progress;
      this.x = this.fromX + (this.toX - this.fromX) * t;
      this.y = this.fromY + (this.toY - this.fromY) * t;
    }
  }

  draw(ctx, px, py, s, time) {
    const hover = Math.sin(time * 2.6 + this.phase) * s * 0.05;
    const chase = this.mode === 'chase';
    ctx.save();
    ctx.translate(px, py + hover);

    ctx.fillStyle = 'rgba(4,6,16,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.38 - hover, s * 0.26, s * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();

    // tattered violet shroud
    const body = ctx.createLinearGradient(0, -s * 0.42, 0, s * 0.4);
    body.addColorStop(0, chase ? '#a55eea' : '#7d5ba6');
    body.addColorStop(1, 'rgba(63,42,102,0.25)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.44);
    ctx.quadraticCurveTo(s * 0.32, -s * 0.36, s * 0.3, s * 0.1);
    const teeth = 5;
    for (let i = 0; i <= teeth; i++) {
      const tx = s * 0.3 - (i / teeth) * s * 0.6;
      const ty = s * (0.34 + (i % 2 === 0 ? 0.1 : -0.02) + Math.sin(time * 5 + this.phase + i) * 0.03);
      ctx.lineTo(tx, ty);
    }
    ctx.quadraticCurveTo(-s * 0.32, -s * 0.36, 0, -s * 0.44);
    ctx.fill();

    // hollow eyes; they flare when chasing
    const eye = chase ? '#ff5d7e' : '#cfd8ff';
    ctx.fillStyle = eye;
    if (chase) {
      ctx.shadowColor = '#ff5d7e';
      ctx.shadowBlur = s * 0.18;
    }
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * s * 0.11, -s * 0.2, s * 0.045, s * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    // mouth
    ctx.fillStyle = 'rgba(16,10,32,0.85)';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.02, s * 0.055, s * (chase ? 0.1 : 0.06), 0, 0, Math.PI * 2);
    ctx.fill();

    if (chase) {
      ctx.fillStyle = '#ff5d7e';
      ctx.font = `900 ${s * 0.4}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, -s * 0.52);
    }
    ctx.restore();
  }
}
