// particles.js — pooled-feeling particle bursts, floating score text and
// the finish confetti. Positions are in cell coordinates; render.js scales.

export class Particles {
  constructor() {
    this.bits = [];
    this.texts = [];
  }

  burst(x, y, { count = 14, color = '#ffd166', speed = 2.6, size = 0.07, life = 0.55, gravity = 3.2 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.85);
      this.bits.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 1.2,
        life: life * (0.6 + Math.random() * 0.7),
        age: 0,
        size: size * (0.6 + Math.random() * 0.9),
        color: Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color,
        gravity,
        spin: (Math.random() - 0.5) * 12,
        rot: Math.random() * Math.PI,
        rect: false,
      });
    }
  }

  confetti(x, y, count = 90) {
    const colors = ['#ffd166', '#ff5d7e', '#3fe0b0', '#6ec3ff', '#c39bff', '#ffb02e'];
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.7;
      const v = 3.2 + Math.random() * 4.2;
      this.bits.push({
        x: x + (Math.random() - 0.5) * 1.6,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 1.4 + Math.random() * 1.1,
        age: 0,
        size: 0.09 + Math.random() * 0.08,
        color: colors[(Math.random() * colors.length) | 0],
        gravity: 3.6,
        spin: (Math.random() - 0.5) * 16,
        rot: Math.random() * Math.PI,
        rect: true,
      });
    }
  }

  floatText(x, y, text, color = '#ffe9b0') {
    this.texts.push({ x, y, text, color, age: 0, life: 1.05 });
  }

  update(dt) {
    for (const p of this.bits) {
      p.age += dt;
      p.vy += p.gravity * dt;
      p.vx *= 1 - 1.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    this.bits = this.bits.filter((p) => p.age < p.life);
    for (const t of this.texts) {
      t.age += dt;
      t.y -= dt * 0.85;
    }
    this.texts = this.texts.filter((t) => t.age < t.life);
  }

  draw(ctx, cellPx) {
    for (const p of this.bits) {
      const fade = 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade);
      ctx.translate(p.x * cellPx, p.y * cellPx);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      const s = p.size * cellPx;
      if (p.rect) ctx.fillRect(-s / 2, -s / 4, s, s / 2);
      else {
        ctx.beginPath();
        ctx.arc(0, 0, s / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.max(13, cellPx * 0.42)}px system-ui, sans-serif`;
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, 1 - t.age / t.life);
      ctx.fillStyle = '#10131f';
      ctx.fillText(t.text, t.x * cellPx + 1.5, t.y * cellPx + 1.5);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x * cellPx, t.y * cellPx);
    }
    ctx.restore();
  }

  clear() {
    this.bits.length = 0;
    this.texts.length = 0;
  }
}
