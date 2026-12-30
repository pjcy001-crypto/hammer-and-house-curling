// main.js — Hammer & House: match flow, input, sweeping and the game loop.
// You skip Ruby against the Gold AI over four ends, six stones each.
// Physics lives in physics.js, drawing in render.js, Gold's brain in ai.js.

import {
  SHEET, TEAMS, STONES_PER_END, ENDS_IN_MATCH, MIN_THROW_SPEED, MAX_THROW_SPEED,
  makeStone, stepAllStones, anyMoving, settleThrow, scoreEnd, shotStone,
  speedForDistance, clamp,
} from './physics.js';
import { drawScene } from './render.js';
import { planGoldShot, goldSweepEffort } from './ai.js';
import {
  setSoundEnabled, soundEnabled, playRelease, playClack, playSweep,
  playScore, playBlank, playWin, playLose, playClick,
} from './audio.js';
import { stageShot } from './scenes.js';

const canvas = document.getElementById('sheet');
const ctx = canvas.getContext('2d');
const els = {
  scoreRuby: document.getElementById('score-ruby'),
  scoreGold: document.getElementById('score-gold'),
  leftRuby: document.getElementById('left-ruby'),
  leftGold: document.getElementById('left-gold'),
  hammerRuby: document.getElementById('hammer-ruby'),
  hammerGold: document.getElementById('hammer-gold'),
  cardRuby: document.getElementById('card-ruby'),
  cardGold: document.getElementById('card-gold'),
  endLabel: document.getElementById('end-label'),
  turnLabel: document.getElementById('turn-label'),
  banner: document.getElementById('banner'),
  powerFill: document.getElementById('power-fill'),
  powerWord: document.getElementById('power-word'),
  spinFill: document.getElementById('spin-fill'),
  spinWord: document.getElementById('spin-word'),
  sweepFill: document.getElementById('sweep-fill'),
  sweepWord: document.getElementById('sweep-word'),
  status: document.getElementById('status'),
};

const DRAW_SPEED = speedForDistance(SHEET.houseX - SHEET.hackX);

const game = {
  phase: 'aim', // aim | sliding | ai-wait | end-banner | match-over | shot
  stones: [],
  score: { ruby: 0, gold: 0 },
  end: 1,
  hammer: 'ruby',
  turn: 'ruby',
  left: { ruby: STONES_PER_END, gold: STONES_PER_END },
  thrown: null,
  aim: { angle: -0.03, power: DRAW_SPEED, spin: 0.65 },
  dragging: null,
  sweep: 0,
  brush: null,
  particles: [],
  message: '',
  messageUntil: 0,
  bannerUntil: 0,
  aiAt: 0,
  countingIds: [],
  shotMode: false,
  lastClackAt: 0,
};

function other(team) {
  return team === 'ruby' ? 'gold' : 'ruby';
}

function say(message, seconds = 2.6) {
  game.message = message;
  game.messageUntil = performance.now() + seconds * 1000;
  els.status.textContent = message;
}

function showBanner(text, seconds = 2.8) {
  els.banner.textContent = text;
  els.banner.hidden = !text;
  game.bannerUntil = text ? performance.now() + seconds * 1000 : 0;
}

function newMatch() {
  game.score = { ruby: 0, gold: 0 };
  game.end = 1;
  game.hammer = 'ruby';
  startEnd();
  say('New match — you hold the hammer in end 1. Drag back and release!', 3.4);
}

function startEnd() {
  game.stones = [];
  game.left = { ruby: STONES_PER_END, gold: STONES_PER_END };
  game.countingIds = [];
  game.thrown = null;
  game.turn = other(game.hammer); // non-hammer throws first
  beginTurn();
}

function beginTurn() {
  game.sweep = 0;
  game.brush = null;
  if (game.turn === 'ruby') {
    game.phase = 'aim';
    game.aim = { angle: -0.03, power: DRAW_SPEED, spin: game.aim.spin || 0.65 };
  } else {
    game.phase = 'ai-wait';
    game.aiAt = performance.now() + 650;
  }
  syncHud();
}

function throwStone(team, angle, power, spin, call) {
  const stone = makeStone(team, SHEET.hackX, SHEET.centerY);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.moving = true;
  game.stones.push(stone);
  game.thrown = stone;
  game.left[team] -= 1;
  game.phase = 'sliding';
  game.sweep = 0;
  if (call) say(call, 2.2);
  playRelease();
  syncHud();
}

function finishThrow() {
  const removed = settleThrow(game.stones, game.thrown);
  const thrownGone = game.thrown && !game.thrown.live;
  if (thrownGone && removed.includes(game.thrown)) {
    say(game.thrown.touched
      ? 'Out of play — that stone is removed.'
      : 'Hogged! Short of the far hog line, so it comes off.', 2.6);
  } else if (removed.length > 0) {
    say('Stone removed from play.', 1.8);
  }
  game.thrown = null;
  game.brush = null;
  game.sweep = 0;

  if (game.left.ruby === 0 && game.left.gold === 0) {
    finishEnd();
    return;
  }
  game.turn = other(game.turn);
  beginTurn();
}

function finishEnd() {
  const result = scoreEnd(game.stones);
  game.countingIds = result.counting;
  if (result.team) {
    game.score[result.team] += result.points;
    showBanner(`${TEAMS[result.team].name} scores ${result.points} in end ${game.end}`);
    say(result.team === 'ruby'
      ? `You count ${result.points}. Hammer passes to Gold.`
      : `Gold counts ${result.points}. Hammer comes to you.`, 3.4);
    if (result.team === 'ruby') playScore(result.points); else playBlank();
    game.hammer = other(result.team);
  } else {
    showBanner(`Blank end — ${TEAMS[game.hammer].name} keeps the hammer`);
    say('No stones in the house. A blank end, hammer stays put.', 3.2);
    playBlank();
  }
  game.phase = 'end-banner';
  game.bannerUntil = performance.now() + 3400;
  syncHud();
}

function advanceAfterEnd() {
  showBanner('');
  const tied = game.score.ruby === game.score.gold;
  if (game.end >= ENDS_IN_MATCH && !tied) {
    game.phase = 'match-over';
    const rubyWon = game.score.ruby > game.score.gold;
    showBanner(rubyWon
      ? `🏆 Ruby wins ${game.score.ruby}–${game.score.gold}!`
      : `Gold wins ${game.score.gold}–${game.score.ruby}`);
    say(rubyWon
      ? 'Champions! Press New match to defend the title.'
      : 'Gold takes the match. Press New match for a rematch.', 6);
    if (rubyWon) playWin(); else playLose();
    syncHud();
    return;
  }
  game.end += 1;
  if (game.end > ENDS_IN_MATCH) say('Tied match — one extra end decides it!', 3.4);
  startEnd();
}

// ---------- HUD ----------

function stonesLeftHtml(team) {
  let html = '';
  for (let i = 0; i < STONES_PER_END; i++) {
    html += `<i class="${i < game.left[team] ? `full-${team}` : ''}"></i>`;
  }
  return html;
}

function powerWord(power) {
  if (power < DRAW_SPEED * 0.82) return 'guard';
  if (power < DRAW_SPEED * 1.08) return 'draw';
  if (power < DRAW_SPEED * 1.38) return 'hit';
  return 'take-out';
}

function spinWord(spin) {
  if (spin < -0.55) return 'curl left';
  if (spin < -0.15) return 'soft left';
  if (spin <= 0.15) return 'straight';
  if (spin <= 0.55) return 'soft right';
  return 'curl right';
}

function syncHud() {
  els.scoreRuby.textContent = game.score.ruby;
  els.scoreGold.textContent = game.score.gold;
  els.leftRuby.innerHTML = stonesLeftHtml('ruby');
  els.leftGold.innerHTML = stonesLeftHtml('gold');
  els.hammerRuby.classList.toggle('on', game.hammer === 'ruby');
  els.hammerGold.classList.toggle('on', game.hammer === 'gold');
  els.cardRuby.classList.toggle('active', game.turn === 'ruby' && game.phase !== 'match-over');
  els.cardGold.classList.toggle('active', game.turn === 'gold' && game.phase !== 'match-over');
  els.endLabel.textContent = game.end > ENDS_IN_MATCH
    ? 'EXTRA END'
    : `END ${game.end} / ${ENDS_IN_MATCH}`;
  els.turnLabel.textContent =
    game.phase === 'match-over' ? 'Match over'
    : game.phase === 'end-banner' ? 'End complete'
    : game.turn === 'ruby' ? 'Ruby to throw' : 'Gold to throw';
  syncMeters();
}

function syncMeters() {
  const powerT = clamp((game.aim.power - MIN_THROW_SPEED) / (MAX_THROW_SPEED - MIN_THROW_SPEED), 0, 1);
  els.powerFill.style.width = `${powerT * 100}%`;
  els.powerWord.textContent = powerWord(game.aim.power);
  const spin = game.aim.spin;
  els.spinFill.style.left = spin < 0 ? `${50 + spin * 50}%` : '50%';
  els.spinFill.style.width = `${Math.abs(spin) * 50}%`;
  els.spinWord.textContent = spinWord(spin);
  els.sweepFill.style.width = `${clamp(game.sweep, 0, 1) * 100}%`;
  els.sweepWord.textContent = game.sweep > 0.65 ? 'hard!' : game.sweep > 0.25 ? 'sweeping' : 'ready';
}

// ---------- input ----------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

let lastMouse = null;
let mouseSweepEnergy = 0;
let sweepKeyHeld = false;
let mouseHeld = false;

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  mouseHeld = true;
  const p = canvasPoint(event);
  lastMouse = p;
  if (game.phase === 'aim') {
    game.dragging = { startX: p.x, startY: p.y };
  }
});

canvas.addEventListener('pointermove', (event) => {
  const p = canvasPoint(event);
  if (lastMouse) {
    const moved = Math.hypot(p.x - lastMouse.x, p.y - lastMouse.y);
    mouseSweepEnergy = clamp(mouseSweepEnergy + moved / 260, 0, 1.2);
  }
  lastMouse = p;
  if (game.phase === 'aim' && game.dragging) {
    // Slingshot: pull back away from the target; release sends it forward.
    const dx = game.dragging.startX - p.x;
    const dy = game.dragging.startY - p.y;
    const pull = Math.hypot(dx, dy);
    if (pull > 6) {
      game.aim.angle = clamp(Math.atan2(dy, dx), -0.42, 0.42);
      game.aim.power = clamp(MIN_THROW_SPEED + pull * 2.6, MIN_THROW_SPEED, MAX_THROW_SPEED);
      syncMeters();
    }
  }
});

canvas.addEventListener('pointerup', (event) => {
  mouseHeld = false;
  if (game.phase === 'aim' && game.dragging) {
    const p = canvasPoint(event);
    const pull = Math.hypot(game.dragging.startX - p.x, game.dragging.startY - p.y);
    game.dragging = null;
    if (pull > 26) {
      throwStone('ruby', game.aim.angle, game.aim.power, game.aim.spin);
    } else {
      say('Pull back farther to set your weight, then release.', 1.8);
    }
  }
});

canvas.addEventListener('pointercancel', () => {
  mouseHeld = false;
  game.dragging = null;
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 's') sweepKeyHeld = true;
  if (game.phase !== 'aim') return;
  const step = event.shiftKey ? 0.002 : 0.008;
  if (key === 'arrowup') { game.aim.angle = clamp(game.aim.angle - step, -0.42, 0.42); event.preventDefault(); }
  if (key === 'arrowdown') { game.aim.angle = clamp(game.aim.angle + step, -0.42, 0.42); event.preventDefault(); }
  if (key === 'arrowleft') { game.aim.power = clamp(game.aim.power - 9, MIN_THROW_SPEED, MAX_THROW_SPEED); event.preventDefault(); }
  if (key === 'arrowright') { game.aim.power = clamp(game.aim.power + 9, MIN_THROW_SPEED, MAX_THROW_SPEED); event.preventDefault(); }
  if (key === 'a') game.aim.spin = clamp(game.aim.spin - 0.25, -1, 1);
  if (key === 'd') game.aim.spin = clamp(game.aim.spin + 0.25, -1, 1);
  if (key === ' ') {
    event.preventDefault();
    throwStone('ruby', game.aim.angle, game.aim.power, game.aim.spin);
  }
  syncMeters();
});

window.addEventListener('keyup', (event) => {
  if (event.key.toLowerCase() === 's') sweepKeyHeld = false;
});

document.getElementById('btn-new').addEventListener('click', () => {
  playClick();
  showBanner('');
  newMatch();
});

const soundBtn = document.getElementById('btn-sound');
soundBtn.addEventListener('click', () => {
  const on = setSoundEnabled(!soundEnabled());
  soundBtn.textContent = on ? 'Sound on' : 'Sound off';
  soundBtn.setAttribute('aria-pressed', String(on));
  if (on) playClick();
});

const help = document.getElementById('help');
document.getElementById('btn-help').addEventListener('click', () => { help.hidden = false; playClick(); });
document.getElementById('btn-close-help').addEventListener('click', () => { help.hidden = true; playClick(); });
help.addEventListener('click', (event) => { if (event.target === help) help.hidden = true; });

// ---------- sweeping & particles ----------

function currentSweep(stone) {
  if (!game.thrown || stone.id !== game.thrown.id) return 0;
  if (game.turn === 'gold') return goldSweepEffort(stone);
  let effort = mouseSweepEnergy;
  if (sweepKeyHeld || mouseHeld) effort = Math.max(effort, 0.85);
  return clamp(effort, 0, 1);
}

function spawnFrost(x, y, count, spread = 60) {
  for (let i = 0; i < count; i++) {
    game.particles.push({
      x, y,
      vx: -40 - Math.random() * spread,
      vy: (Math.random() - 0.5) * spread * 1.4,
      r: 1.4 + Math.random() * 2.6,
      life: 0.5 + Math.random() * 0.6,
    });
  }
  if (game.particles.length > 260) game.particles.splice(0, game.particles.length - 260);
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt * 1.4;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function updateBrush(now) {
  const stone = game.thrown;
  if (game.phase !== 'sliding' || !stone || !stone.moving) {
    game.brush = null;
    return;
  }
  game.sweep = currentSweep(stone);
  if (game.sweep > 0.12) {
    const speed = Math.hypot(stone.vx, stone.vy) || 1;
    game.brush = {
      x: stone.x + (stone.vx / speed) * 42,
      y: stone.y + (stone.vy / speed) * 42,
      intensity: game.sweep,
      phase: now / 46,
    };
    spawnFrost(game.brush.x, game.brush.y, 2, 70);
    playSweep(game.sweep);
  } else {
    game.brush = null;
  }
  syncMeters();
}

// ---------- staged screenshot scenes ----------

function enterShotMode(name) {
  const scene = stageShot(name);
  game.shotMode = true;
  game.phase = 'shot';
  game.score = scene.score;
  game.end = scene.end;
  game.hammer = scene.hammer;
  game.turn = scene.turn;
  game.left = scene.left;
  game.stones = scene.stones.map((spec) => {
    const stone = makeStone(spec.team, spec.x, spec.y);
    stone.angle = spec.angle || 0;
    stone.spin = spec.spin || 0;
    stone.trail = spec.trail || [];
    return stone;
  });
  game.brush = scene.brush;
  game.message = scene.message;
  game.messageUntil = Infinity;
  if (scene.banner) showBanner(scene.banner, 9999);
  if (scene.aim) {
    game.aim = { angle: scene.aim.angle, power: scene.aim.power, spin: scene.aim.spin };
    game.shotAim = scene.aim;
  }
  if (scene.counting) game.countingIds = scoreEnd(game.stones).counting;
  game.sweep = scene.sweepMeter || 0;
  if (scene.powerMeter) {
    game.aim.power = MIN_THROW_SPEED + scene.powerMeter * (MAX_THROW_SPEED - MIN_THROW_SPEED);
  }
  if (scene.spinMeter !== undefined) game.aim.spin = scene.spinMeter;
  syncHud();
}

// ---------- main loop ----------

let lastFrame = performance.now();

function frame(now) {
  const dt = clamp((now - lastFrame) / 1000, 0, 0.05);
  lastFrame = now;
  mouseSweepEnergy = Math.max(0, mouseSweepEnergy - dt * 2.6);

  if (game.phase === 'ai-wait' && now >= game.aiAt) {
    const plan = planGoldShot({
      stones: game.stones,
      goldLeft: game.left.gold,
      rubyLeft: game.left.ruby,
      end: game.end,
      score: game.score,
    });
    throwStone('gold', plan.angle, plan.power, plan.spin, plan.call);
  }

  if (game.phase === 'sliding') {
    const impact = stepAllStones(game.stones, dt, (stone) => currentSweep(stone));
    if (impact > 0.06 && now - game.lastClackAt > 90) {
      game.lastClackAt = now;
      playClack(impact);
      const hit = game.stones.find((s) => s.live && s.moving);
      if (hit) spawnFrost(hit.x, hit.y, Math.round(impact * 16), 90);
    }
    updateBrush(now);
    if (!anyMoving(game.stones)) finishThrow();
  }

  if (game.phase === 'end-banner' && now >= game.bannerUntil) advanceAfterEnd();
  if (game.bannerUntil && now >= game.bannerUntil && game.phase !== 'match-over' && !game.shotMode) {
    els.banner.hidden = true;
    game.bannerUntil = 0;
  }

  updateParticles(dt);

  const shot = shotStone(game.stones);
  drawScene(ctx, {
    stones: game.stones,
    aim: game.phase === 'aim'
      ? { visible: true, x: SHEET.hackX, y: SHEET.centerY, angle: game.aim.angle, power: game.aim.power, spin: game.aim.spin }
      : (game.shotAim || null),
    brush: game.shotMode && game.brush
      ? { ...game.brush, phase: now / 46 }
      : game.brush,
    particles: game.particles,
    shotId: shot ? shot.id : null,
    countingIds: game.countingIds,
    message: now < game.messageUntil ? game.message : '',
  });

  requestAnimationFrame(frame);
}

// Boot: a staged scene for screenshots, otherwise a fresh match.
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  enterShotMode(shotName);
} else {
  newMatch();
}
requestAnimationFrame(frame);
