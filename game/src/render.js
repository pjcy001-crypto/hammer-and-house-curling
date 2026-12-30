// render.js — draws the rink: pebbled ice, house, granite stones, brush
// trails and the aim preview. Canvas 2D only, no image assets.

import { SHEET, TEAMS, predictPath, clamp } from './physics.js';

const { ice } = SHEET;

// Deterministic speckle so the pebble looks identical every frame.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const pebbles = (() => {
  const rnd = seededRandom(20261230);
  const dots = [];
  for (let i = 0; i < 2600; i++) {
    dots.push({
      x: ice.x + rnd() * ice.w,
      y: ice.y + rnd() * ice.h,
      r: 0.6 + rnd() * 1.5,
      a: 0.05 + rnd() * 0.16,
    });
  }
  return dots;
})();

const crowd = (() => {
  const rnd = seededRandom(987654);
  const heads = [];
  const palette = ['#d9a05b', '#b5542d', '#4a6fa5', '#7a9e7e', '#c9c2b8', '#8e4a6b', '#39536e', '#e0d6c2'];
  for (let row = 0; row < 2; row++) {
    for (let x = 26; x < SHEET.width - 20; x += 17) {
      heads.push({ x: x + rnd() * 7, y: 9 + row * 13 + rnd() * 3, c: palette[Math.floor(rnd() * palette.length)], top: true });
      heads.push({ x: x + rnd() * 7, y: SHEET.height - 22 + row * 13 + rnd() * 3, c: palette[Math.floor(rnd() * palette.length)], top: false });
    }
  }
  return heads;
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSurround(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, SHEET.height);
  g.addColorStop(0, '#16283e');
  g.addColorStop(0.5, '#1d3550');
  g.addColorStop(1, '#122236');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SHEET.width, SHEET.height);

  // A hint of crowd colour in the dark beyond the boards.
  for (const head of crowd) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = head.c;
    ctx.beginPath();
    ctx.arc(head.x, head.top ? 7 : SHEET.height - 7, 4.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Advertising boards framing the sheet.
  ctx.fillStyle = '#f2f6fa';
  roundRect(ctx, ice.x - 14, ice.y - 14, ice.w + 28, ice.h + 28, 16);
  ctx.fill();
  ctx.fillStyle = '#123a5e';
  ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const boardText = 'HAMMER & HOUSE  ·  NORTHLIGHT RINK  ·  EST. 2026  ·  SWEEP HARD  ·  ';
  ctx.fillText(boardText.repeat(3), SHEET.width / 2, ice.y - 7.5);
  ctx.fillText(boardText.repeat(3), SHEET.width / 2, ice.y + ice.h + 7.5);
}

function drawIce(ctx) {
  const g = ctx.createLinearGradient(ice.x, 0, ice.x + ice.w, 0);
  g.addColorStop(0, '#dceef8');
  g.addColorStop(0.45, '#eef7fc');
  g.addColorStop(0.78, '#e3f1f9');
  g.addColorStop(1, '#d2e7f4');
  ctx.fillStyle = g;
  ctx.fillRect(ice.x, ice.y, ice.w, ice.h);

  // Soft sheen bands, like arena lights on fresh ice.
  for (const [x, w, a] of [[220, 210, 0.10], [560, 260, 0.08], [920, 300, 0.11]]) {
    const sheen = ctx.createLinearGradient(x, 0, x + w, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, `rgba(255,255,255,${a})`);
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, ice.y, w, ice.h);
  }

  ctx.fillStyle = '#ffffff';
  for (const p of pebbles) {
    ctx.globalAlpha = p.a;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Free-guard zone tint between the far hog line and the house, and a faint
  // rink name frozen into the ice down the empty left lane.
  ctx.fillStyle = 'rgba(46,111,176,0.07)';
  ctx.fillRect(SHEET.farHogX, ice.y, SHEET.houseX - SHEET.houseR - SHEET.farHogX, ice.h);
  ctx.save();
  ctx.translate(468, SHEET.centerY + 128);
  ctx.fillStyle = 'rgba(18,58,94,0.13)';
  ctx.font = 'italic 700 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Hammer & House', 0, 0);
  ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(18,58,94,0.20)';
  ctx.fillText('N O R T H L I G H T   R I N K', 0, 30);
  ctx.restore();

  // Side lines and centre line.
  ctx.strokeStyle = 'rgba(46,111,176,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(ice.x + 2, ice.y + 2, ice.w - 4, ice.h - 4);
  ctx.strokeStyle = 'rgba(46,111,176,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ice.x, SHEET.centerY);
  ctx.lineTo(ice.x + ice.w, SHEET.centerY);
  ctx.stroke();

  // Hog lines: the stone must cross the far one to stay in play.
  for (const x of [SHEET.nearHogX, SHEET.farHogX]) {
    ctx.fillStyle = 'rgba(193,39,63,0.78)';
    ctx.fillRect(x - 5, ice.y + 3, 10, ice.h - 6);
  }
  // Back line behind the house.
  ctx.fillStyle = 'rgba(46,111,176,0.6)';
  ctx.fillRect(SHEET.backLineX - 2, ice.y + 3, 4, ice.h - 6);
  // Tee line through the button.
  ctx.fillRect(SHEET.houseX - 1.5, ice.y + 3, 3, ice.h - 6);

  ctx.fillStyle = 'rgba(18,58,94,0.72)';
  ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', SHEET.farHogX, ice.y + 22);
  ctx.fillText('HOG LINE', SHEET.nearHogX, ice.y + ice.h - 16);

  drawHouse(ctx);
  drawHack(ctx);
}

function drawHouse(ctx) {
  const rings = [
    [SHEET.rings[0], '#2e6fb0'],
    [SHEET.rings[1], '#f7fbfd'],
    [SHEET.rings[2], '#c1273f'],
    [SHEET.rings[3], '#f7fbfd'],
  ];
  for (const [r, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(SHEET.houseX, SHEET.centerY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(18,58,94,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // The button.
  ctx.fillStyle = '#123a5e';
  ctx.beginPath();
  ctx.arc(SHEET.houseX, SHEET.centerY, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('12', SHEET.houseX, SHEET.centerY - SHEET.rings[0] + 20);
  ctx.fillStyle = 'rgba(18,58,94,0.8)';
  ctx.fillText('8', SHEET.houseX, SHEET.centerY - SHEET.rings[1] + 19);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillText('4', SHEET.houseX, SHEET.centerY - SHEET.rings[2] + 18);
}

function drawHack(ctx) {
  // The delivery footholds and a small "throw from here" chevron.
  ctx.fillStyle = '#5b7186';
  roundRect(ctx, SHEET.hackX - 34, SHEET.centerY - 26, 12, 16, 3); ctx.fill();
  roundRect(ctx, SHEET.hackX - 34, SHEET.centerY + 10, 12, 16, 3); ctx.fill();
  ctx.fillStyle = 'rgba(18,58,94,0.65)';
  ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HACK', SHEET.hackX - 28, SHEET.centerY + 52);
}

function drawFrostTrail(ctx, stone) {
  if (stone.trail.length < 3) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 1; i < stone.trail.length; i++) {
    const t = i / stone.trail.length;
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + t * 0.20})`;
    ctx.lineWidth = 4 + t * 11;
    ctx.beginPath();
    ctx.moveTo(stone.trail[i - 1].x, stone.trail[i - 1].y);
    ctx.lineTo(stone.trail[i].x, stone.trail[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStone(ctx, stone, options = {}) {
  const team = TEAMS[stone.team];
  const r = SHEET.stoneR;
  // Shadow.
  ctx.fillStyle = 'rgba(18,42,66,0.30)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 3, stone.y + 5, r * 0.98, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const g = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, r + 2);
  g.addColorStop(0, '#f4f7f9');
  g.addColorStop(0.55, '#c3ccd4');
  g.addColorStop(1, '#7e8b97');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,58,74,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Granite speckle, fixed per stone so it does not shimmer.
  const rnd = seededRandom(stone.id * 7919);
  ctx.fillStyle = 'rgba(70,86,100,0.5)';
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * (r - 3);
    ctx.fillRect(stone.x + Math.cos(a) * d, stone.y + Math.sin(a) * d, 1.6, 1.6);
  }
  // Coloured band and handle, rotating with the stone's spin.
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle);
  ctx.strokeStyle = team.mid;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
  ctx.stroke();
  // Handle: a short post and grip, not a cross — granite shows around it.
  ctx.fillStyle = team.dark;
  ctx.beginPath();
  ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
  ctx.fill();
  const hg = ctx.createLinearGradient(-9, 0, 9, 0);
  hg.addColorStop(0, team.dark);
  hg.addColorStop(0.5, team.light);
  hg.addColorStop(1, team.mid);
  ctx.fillStyle = hg;
  roundRect(ctx, -9, -2.9, 18, 5.8, 2.9);
  ctx.fill();
  ctx.restore();
  // Highlight.
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(stone.x - 6, stone.y - 8, 5.5, 3.4, -0.6, 0, Math.PI * 2);
  ctx.fill();

  if (options.shot) {
    const pulse = 1 + Math.sin(performance.now() / 280) * 0.07;
    ctx.strokeStyle = 'rgba(255,215,106,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, (r + 6) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '900 13px "Segoe UI", system-ui, sans-serif';
    const labelW = ctx.measureText('★ SHOT').width + 16;
    ctx.fillStyle = 'rgba(8,22,38,0.88)';
    roundRect(ctx, stone.x - labelW / 2, stone.y - r - 30, labelW, 19, 9);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ SHOT', stone.x, stone.y - r - 20);
  }
  if (options.counting) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// The broom: a wide brush head scrubbing just ahead of the stone, with
// motion streaks and kicked-up frost. This is the "brush trail" on screen.
export function drawBrush(ctx, brush) {
  if (!brush || brush.intensity <= 0.02) return;
  const { x, y, intensity, phase } = brush;
  ctx.save();
  ctx.translate(x, y);
  const scrub = Math.sin(phase) * 13;
  ctx.translate(scrub * 0.4, scrub);

  // Frost spray behind the head.
  for (let i = 0; i < 14; i++) {
    const a = Math.PI + (i / 14 - 0.5) * 1.5;
    const d = 16 + (i % 5) * 7 * intensity;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + intensity * 0.5})`;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d * 0.6, 1.8 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  // Motion streaks.
  ctx.strokeStyle = `rgba(255,255,255,${0.35 + intensity * 0.4})`;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const off of [-16, 0, 16]) {
    ctx.beginPath();
    ctx.moveTo(-34, off + Math.sin(phase + off) * 5);
    ctx.lineTo(-14, off);
    ctx.stroke();
  }
  // Brush head.
  const head = ctx.createLinearGradient(0, -24, 0, 24);
  head.addColorStop(0, '#3f7fbf');
  head.addColorStop(0.5, '#2e6fb0');
  head.addColorStop(1, '#1d4e7d');
  ctx.fillStyle = head;
  roundRect(ctx, -9, -25, 18, 50, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = -20; i <= 20; i += 5) ctx.fillRect(7, i, 5, 2.4);
  // Handle angling up-left toward the sweeper.
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(-58, -46);
  ctx.stroke();
  ctx.strokeStyle = '#c1273f';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-58, -46);
  ctx.lineTo(-72, -58);
  ctx.stroke();
  ctx.restore();
}

function drawAim(ctx, aim) {
  if (!aim || !aim.visible) return;
  const points = predictPath(aim.x, aim.y, aim.angle, aim.power, aim.spin);
  ctx.save();
  for (let i = 0; i < points.length; i++) {
    const t = i / Math.max(points.length - 1, 1);
    ctx.fillStyle = `rgba(18,58,94,${0.9 - t * 0.4})`;
    ctx.beginPath();
    ctx.arc(points[i].x, points[i].y, 5.6 - t * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,215,106,0.95)';
    ctx.beginPath();
    ctx.arc(points[i].x, points[i].y, 2.5 - t * 1.0, 0, Math.PI * 2);
    ctx.fill();
  }
  const end = points[points.length - 1];
  ctx.strokeStyle = 'rgba(193,39,63,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(end.x, end.y, SHEET.stoneR + 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(end.x - 9, end.y); ctx.lineTo(end.x + 9, end.y);
  ctx.moveTo(end.x, end.y - 9); ctx.lineTo(end.x, end.y + 9);
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.fillStyle = `rgba(255,255,255,${clamp(p.life, 0, 1) * 0.85})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// view: { stones, aim, brush, particles, shotId, countingIds, message }
export function drawScene(ctx, view) {
  drawSurround(ctx);
  drawIce(ctx);
  for (const stone of view.stones) {
    if (stone.live) drawFrostTrail(ctx, stone);
  }
  drawAim(ctx, view.aim);
  const sorted = [...view.stones].filter((s) => s.live).sort((a, b) => a.y - b.y);
  for (const stone of sorted) {
    drawStone(ctx, stone, {
      shot: stone.id === view.shotId,
      counting: view.countingIds && view.countingIds.includes(stone.id),
    });
  }
  drawBrush(ctx, view.brush);
  drawParticles(ctx, view.particles || []);
  if (view.message) {
    ctx.save();
    ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(view.message).width + 44;
    ctx.fillStyle = 'rgba(8,22,38,0.82)';
    roundRect(ctx, (SHEET.width - w) / 2, SHEET.height - 66, w, 36, 18);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(view.message, SHEET.width / 2, SHEET.height - 47);
    ctx.restore();
  }
}
