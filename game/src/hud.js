// hud.js — the top status bar: level, clock, steps, coins, score, hearts,
// lantern oil and held keys. The run is timed and counted, always visible.

import { roundRect } from './minimap.js';

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${String(rest).padStart(2, '0')}`;
}

export function drawHud(ctx, game, width, barH) {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, barH);
  grad.addColorStop(0, '#171c33');
  grad.addColorStop(1, '#10142a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, barH);
  ctx.fillStyle = 'rgba(140,160,220,0.35)';
  ctx.fillRect(0, barH - 1.5, width, 1.5);

  const midY = barH / 2;
  ctx.textBaseline = 'middle';

  // lantern mark + title
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('✦', 16, midY - 8);
  ctx.fillStyle = '#f2f4ff';
  ctx.fillText('LANTERN DEEP', 38, midY - 8);
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = '#93a3cf';
  ctx.fillText(`Level ${game.levelIndex + 1}/${game.levelCount} · ${game.spec.name}`, 38, midY + 13);

  // stat blocks, laid out from a fixed rhythm so nothing jumps around
  const stats = [
    { label: 'TIME', value: formatTime(game.elapsed), color: '#ffffff', sub: `par ${formatTime(game.parTime)}` },
    { label: 'STEPS', value: String(game.player.steps), color: '#ffffff', sub: `par ${game.maze.parSteps}` },
    { label: 'COINS', value: `${game.coinsCollected}/${game.coinsTotal}`, color: '#ffd166', sub: '' },
    { label: 'SCORE', value: String(game.score + game.levelScore), color: '#3fe0b0', sub: '' },
  ];
  let x = Math.min(width * 0.34, 430);
  for (const st of stats) {
    ctx.textAlign = 'left';
    ctx.font = '700 10.5px system-ui, sans-serif';
    ctx.fillStyle = '#7e8fc0';
    ctx.fillText(st.label, x, midY - 15);
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillStyle = st.color;
    ctx.fillText(st.value, x, midY + 6);
    if (st.sub) {
      const wVal = ctx.measureText(st.value).width; // measured in the value font
      ctx.font = '600 11.5px system-ui, sans-serif';
      ctx.fillStyle = '#66769f';
      ctx.fillText(st.sub, x + wVal + 7, midY + 11);
    }
    x += st.label === 'TIME' ? 138 : st.label === 'SCORE' ? 128 : 122;
  }

  // hearts
  const heartX = width - 252;
  for (let i = 0; i < 3; i++) {
    drawHeart(ctx, heartX + i * 30, midY - 12, 11, i < game.hearts ? '#ff5d7e' : 'rgba(255,93,126,0.18)');
  }
  ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.fillStyle = '#7e8fc0';
  ctx.textAlign = 'left';
  ctx.fillText('HEARTS', heartX - 2, midY + 14);

  // lantern oil bar — the cost of wandering
  const oilX = width - 150;
  const oilW = 118;
  ctx.fillStyle = '#7e8fc0';
  ctx.fillText('LANTERN OIL', oilX, midY - 22);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  roundRect(ctx, oilX, midY - 12, oilW, 13, 6);
  ctx.fill();
  const frac = Math.max(0, Math.min(1, game.oil / 100));
  const oilGrad = ctx.createLinearGradient(oilX, 0, oilX + oilW, 0);
  oilGrad.addColorStop(0, frac < 0.25 ? '#ff5d5d' : '#ff9a3c');
  oilGrad.addColorStop(1, '#ffd166');
  ctx.fillStyle = oilGrad;
  if (frac > 0.01) {
    roundRect(ctx, oilX + 1.5, midY - 10.5, (oilW - 3) * frac, 10, 5);
    ctx.fill();
  }
  // held keys under the oil bar
  let kx = oilX;
  if (game.heldKeys.length === 0) {
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = '#55648f';
    ctx.fillText('no key held', kx, midY + 16);
  }
  for (const color of game.heldKeys) {
    drawKeyIcon(ctx, kx + 8, midY + 15, 8, color.main);
    kx += 30;
  }

  ctx.restore();
}

export function drawHeart(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.85);
  ctx.bezierCurveTo(-r * 1.25, -r * 0.1, -r * 0.62, -r * 1.05, 0, -r * 0.38);
  ctx.bezierCurveTo(r * 0.62, -r * 1.05, r * 1.25, -r * 0.1, 0, r * 0.85);
  ctx.fill();
  ctx.restore();
}

export function drawKeyIcon(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.34);
  ctx.beginPath();
  ctx.arc(cx - r * 0.45, cy, r * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.05, cy);
  ctx.lineTo(cx + r * 1.05, cy);
  ctx.stroke();
  ctx.fillRect(cx + r * 0.62, cy, r * 0.28, r * 0.55);
  ctx.fillRect(cx + r * 0.98, cy, r * 0.28, r * 0.75);
  ctx.restore();
}
