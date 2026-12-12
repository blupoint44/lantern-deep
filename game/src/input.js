// input.js — keyboard (WASD/arrows with a held-key stack so the most
// recent direction wins), click/tap-to-walk, and swipe steering.

const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export class Input {
  constructor(canvas, hooks) {
    this.hooks = hooks; // {onDir(dirIndex, fresh), onTap(px,py), onKey(code)}
    this.held = []; // stack of direction indexes, last = most recent
    this.touchStart = null;

    window.addEventListener('keydown', (e) => {
      if (e.code in KEY_DIRS) {
        e.preventDefault();
        const dir = KEY_DIRS[e.code];
        if (!e.repeat) {
          this.held = this.held.filter((d) => d !== dir);
          this.held.push(dir);
          this.hooks.onDir(dir, true);
        }
      } else if (!e.repeat) {
        this.hooks.onKey(e.code);
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code in KEY_DIRS) {
        const dir = KEY_DIRS[e.code];
        this.held = this.held.filter((d) => d !== dir);
        this.hooks.onDir(this.current(), false);
      }
    });
    window.addEventListener('blur', () => {
      this.held = [];
      this.hooks.onDir(-1, false);
    });

    canvas.addEventListener('pointerdown', (e) => {
      this.touchStart = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!this.touchStart) return;
      const dx = e.clientX - this.touchStart.x;
      const dy = e.clientY - this.touchStart.y;
      const dist = Math.hypot(dx, dy);
      this.touchStart = null;
      if (dist > 36) {
        // swipe: steer in the dominant direction
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
        this.hooks.onDir(dir, true);
        setTimeout(() => this.hooks.onDir(this.current(), false), 260);
      } else {
        this.hooks.onTap(e.clientX, e.clientY);
      }
    });
  }

  current() {
    return this.held.length ? this.held[this.held.length - 1] : -1;
  }
}
