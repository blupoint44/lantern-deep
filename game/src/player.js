// player.js — the lantern-bearer: smooth cell-to-cell movement with a
// queued direction (so turns feel instant), click-to-walk path following,
// and the little hooded figure drawn with canvas shapes.

import { DIRS, canStep, idx } from './maze-gen.js';
import { clamp } from './rng.js';

export class Player {
  constructor(start) {
    this.reset(start);
  }

  reset(start) {
    this.cellX = start.x;
    this.cellY = start.y;
    this.x = start.x + 0.5; // continuous position, cell units
    this.y = start.y + 0.5;
    this.fromX = this.x;
    this.fromY = this.y;
    this.toX = this.x;
    this.toY = this.y;
    this.progress = 1; // 1 = standing on a cell centre
    this.facing = 1; // index into DIRS (east)
    this.heldDir = -1;
    this.queuedDir = -1;
    this.path = []; // click-to-walk waypoints {x,y}
    this.steps = 0;
    this.walkPhase = 0;
    this.invuln = 0;
    this.stun = 0;
    this.bumpFlash = 0;
  }

  get moving() {
    return this.progress < 1;
  }

  /** Current logical cell (the one being entered counts once halfway). */
  get cell() {
    return { x: Math.floor(this.x), y: Math.floor(this.y) };
  }

  /**
   * Advance movement. `world` provides maze + openDoors + tryEnter(x,y,dir)
   * which returns false when a locked door refuses (so main can rattle it).
   * Returns events: array of {type:'step'|'bump'|'locked', x, y}.
   */
  update(dt, world, speed) {
    const events = [];
    if (this.invuln > 0) this.invuln -= dt;
    if (this.bumpFlash > 0) this.bumpFlash -= dt;
    if (this.stun > 0) {
      this.stun -= dt;
      return events;
    }

    if (!this.moving) {
      const dirIndex = this.pickDirection(world);
      if (dirIndex >= 0) {
        const d = DIRS[dirIndex];
        this.facing = dirIndex;
        const nx = this.cellX + d.dx;
        const ny = this.cellY + d.dy;
        if (canStep(world.maze, this.cellX, this.cellY, d, world.openDoors)) {
          this.fromX = this.x;
          this.fromY = this.y;
          this.toX = nx + 0.5;
          this.toY = ny + 0.5;
          this.cellX = nx;
          this.cellY = ny;
          this.progress = 0;
          this.steps++;
          events.push({ type: 'step', x: nx, y: ny });
        } else if (world.maze.doors.has(idx(world.maze, nx, ny)) && !world.openDoors.has(idx(world.maze, nx, ny))) {
          events.push({ type: 'locked', x: nx, y: ny });
          this.path.length = 0;
          this.queuedDir = -1;
          this.heldDir = -1; // require a fresh press, no rattle spam
        } else {
          this.bumpFlash = 0.12;
          events.push({ type: 'bump', x: nx, y: ny });
          this.path.length = 0;
        }
      }
    }

    if (this.moving) {
      this.progress = clamp(this.progress + dt * speed, 0, 1);
      // Slight ease so arrivals feel soft but starts stay snappy.
      const t = this.progress;
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const eased = t * 0.65 + e * 0.35;
      this.x = this.fromX + (this.toX - this.fromX) * eased;
      this.y = this.fromY + (this.toY - this.fromY) * eased;
      this.walkPhase += dt * speed * 2.4;
      if (this.progress >= 1) {
        this.x = this.toX;
        this.y = this.toY;
        events.push({ type: 'arrive', x: this.cellX, y: this.cellY });
      }
    }
    return events;
  }

  pickDirection(world) {
    // A queued turn wins over holding straight — cornering feels instant.
    if (this.queuedDir >= 0) {
      const d = DIRS[this.queuedDir];
      if (canStep(world.maze, this.cellX, this.cellY, d, world.openDoors) ||
          world.maze.doors.has(idx(world.maze, this.cellX + d.dx, this.cellY + d.dy))) {
        const chosen = this.queuedDir;
        this.queuedDir = -1;
        this.path.length = 0;
        return chosen;
      }
      this.queuedDir = -1;
    }
    if (this.path.length) {
      const next = this.path[0];
      const dx = next.x - this.cellX;
      const dy = next.y - this.cellY;
      if (dx === 0 && dy === 0) {
        this.path.shift();
        return this.pickDirection(world);
      }
      const di = DIRS.findIndex((d) => d.dx === dx && d.dy === dy);
      if (di >= 0) {
        this.path.shift();
        return di;
      }
      this.path.length = 0; // stale path (knocked back etc.)
    }
    return this.heldDir;
  }

  /** Draw the hooded lantern-bearer centred at (px,py), cell size `s`. */
  draw(ctx, px, py, s, time) {
    const bob = this.moving ? Math.abs(Math.sin(this.walkPhase * Math.PI)) * s * 0.05 : Math.sin(time * 2.2) * s * 0.015;
    const blink = this.invuln > 0 && Math.floor(time * 14) % 2 === 0;
    ctx.save();
    ctx.translate(px, py - bob);
    if (blink) ctx.globalAlpha = 0.35;

    // soft shadow
    ctx.fillStyle = 'rgba(4,6,16,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.34 + bob, s * 0.3, s * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    const lean = this.moving ? Math.sin(this.walkPhase * Math.PI) * 0.06 : 0;
    ctx.rotate(lean);

    // cloak
    const cloak = ctx.createLinearGradient(0, -s * 0.42, 0, s * 0.36);
    cloak.addColorStop(0, '#ff8a5c');
    cloak.addColorStop(1, '#d94f30');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.44);
    ctx.quadraticCurveTo(s * 0.34, -s * 0.3, s * 0.3, s * 0.34);
    ctx.quadraticCurveTo(0, s * 0.44, -s * 0.3, s * 0.34);
    ctx.quadraticCurveTo(-s * 0.34, -s * 0.3, 0, -s * 0.44);
    ctx.fill();

    // hood + face shadow
    ctx.fillStyle = '#b83a20';
    ctx.beginPath();
    ctx.arc(0, -s * 0.3, s * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1a2e';
    ctx.beginPath();
    ctx.arc(0, -s * 0.28, s * 0.145, 0, Math.PI * 2);
    ctx.fill();
    // eyes look toward facing
    const look = DIRS[this.facing];
    ctx.fillStyle = '#ffe9b0';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * s * 0.055 + look.dx * s * 0.04, -s * 0.29 + look.dy * s * 0.03, s * 0.028, 0, Math.PI * 2);
      ctx.fill();
    }

    // scarf stripe
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(-s * 0.17, -s * 0.13, s * 0.34, s * 0.07);

    // lantern arm, swung toward facing side
    const armSide = look.dx < 0 ? -1 : 1;
    const swing = this.moving ? Math.sin(this.walkPhase * Math.PI) * s * 0.05 : Math.sin(time * 2.2) * s * 0.02;
    const lx = armSide * s * 0.36;
    const ly = s * 0.02 + swing;
    ctx.strokeStyle = '#8a2c16';
    ctx.lineWidth = s * 0.07;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(armSide * s * 0.16, -s * 0.05);
    ctx.lineTo(lx, ly - s * 0.12);
    ctx.stroke();
    // lantern cage + flame
    ctx.fillStyle = '#3a2c14';
    ctx.fillRect(lx - s * 0.085, ly - s * 0.13, s * 0.17, s * 0.24);
    const flicker = 0.85 + Math.sin(time * 11) * 0.08 + Math.sin(time * 23.7) * 0.07;
    const flame = ctx.createRadialGradient(lx, ly, 0, lx, ly, s * 0.16 * flicker);
    flame.addColorStop(0, '#fff6d8');
    flame.addColorStop(0.45, '#ffcf5e');
    flame.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(lx, ly, s * 0.16 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#241a08';
    ctx.lineWidth = Math.max(1, s * 0.02);
    ctx.strokeRect(lx - s * 0.085, ly - s * 0.13, s * 0.17, s * 0.24);

    ctx.restore();
  }
}
