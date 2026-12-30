// physics.js — sheet geometry, stone motion, collisions and scoring.
// Pure functions only: no DOM, no rendering, so the rules can be unit-checked
// under Node exactly as the browser runs them.

export const SHEET = {
  width: 1248,
  height: 512,
  ice: { x: 30, y: 34, w: 1188, h: 444 },
  hackX: 150,          // delivery point
  centerY: 256,
  houseX: 1018,        // button (centre of the house)
  houseR: 148,         // 12-foot ring
  rings: [148, 104, 60, 22],
  nearHogX: 330,
  farHogX: 792,
  backLineX: 1196,
  stoneR: 17,
};

export const TEAMS = {
  ruby: { id: 'ruby', name: 'Ruby', dark: '#7d1224', mid: '#c1273f', light: '#ff7d8f' },
  gold: { id: 'gold', name: 'Gold', dark: '#9a6503', mid: '#e8a81c', light: '#ffe08a' },
};

export const STONES_PER_END = 6;
export const ENDS_IN_MATCH = 4;

// Ice friction as a constant deceleration (px/s^2). A draw from the hack to
// the button is ~868px, so draw weight is about sqrt(2 * 95 * 868) = 406px/s
// and the stone slides for a little over four seconds — brisk, not sluggish.
export const ICE_FRICTION = 95;
export const MIN_THROW_SPEED = 210;
export const MAX_THROW_SPEED = 790;
export const STOP_SPEED = 9;

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x, y,
    vx: 0, vy: 0,
    spin: 0,           // -1 (curls left/up) .. 1 (curls right/down)
    angle: 0,          // handle rotation, radians
    moving: false,
    live: true,        // still in play on the sheet
    touched: false,    // has contacted another stone this throw
    trail: [],         // recent positions, for the frost trail
  };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.houseX, stone.y - SHEET.centerY);
}

export function isInHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseR + SHEET.stoneR * 0.35;
}

// One integration step for a single stone. `sweep` is 0..1: hard sweeping
// cuts friction (stone travels farther) and straightens the curl.
export function stepStone(stone, dt, sweep = 0) {
  if (!stone.moving) return;
  const speed = speedOf(stone);
  if (speed <= STOP_SPEED) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
    return;
  }
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;

  // Curl: a rotating stone bends sideways, most visibly as it slows.
  // Lateral acceleration grows as speed drops, like real curling ice.
  const curlAccel = stone.spin * 17 * (185 / Math.max(speed, 75)) * (1 - 0.55 * sweep);
  const px = -uy;
  const py = ux;

  // Hard sweeping the whole way buys roughly a stone-length or two of carry,
  // enough to save a light draw without sailing through the house.
  const friction = ICE_FRICTION * (1 - 0.11 * sweep);
  let nvx = stone.vx + (px * curlAccel - ux * friction) * dt;
  let nvy = stone.vy + (py * curlAccel - uy * friction) * dt;

  // Friction must never reverse the stone.
  if (nvx * stone.vx + nvy * stone.vy <= 0 || Math.hypot(nvx, nvy) <= STOP_SPEED) {
    nvx = 0; nvy = 0; stone.moving = false;
  }
  stone.vx = nvx;
  stone.vy = nvy;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * 1.6;

  stone.trail.push({ x: stone.x, y: stone.y });
  if (stone.trail.length > 90) stone.trail.shift();
}

// Equal-mass elastic collision with a little energy loss (granite on granite
// is lively but not perfect). Returns impact strength 0..1 for sound/shake.
export function collideStones(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = SHEET.stoneR * 2;
  if (dist === 0 || dist >= minDist) return 0;
  const nx = dx / dist;
  const ny = dy / dist;

  // Separate overlapping stones first so they never stick together.
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;

  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const along = rvx * nx + rvy * ny;
  if (along >= 0) return 0; // already separating

  const restitution = 0.92;
  const impulse = -(1 + restitution) * along / 2;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  a.moving = speedOf(a) > STOP_SPEED;
  b.moving = speedOf(b) > STOP_SPEED;
  if (!a.moving) { a.vx = 0; a.vy = 0; }
  if (!b.moving) { b.vx = 0; b.vy = 0; }
  a.touched = true;
  b.touched = true;
  // A struck stone picks up a whisper of rotation from the contact.
  b.spin = clamp(b.spin + (a.spin * 0.25) + (Math.random() - 0.5) * 0.08, -1, 1);
  return clamp(Math.abs(along) / 420, 0, 1);
}

// Advance every live stone, resolving collisions. Returns strongest impact.
export function stepAllStones(stones, dt, sweepFor) {
  let strongest = 0;
  const sub = 3; // substeps keep fast take-outs from tunnelling
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const stone of stones) {
      if (stone.live && stone.moving) stepStone(stone, h, sweepFor(stone));
    }
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i];
        const b = stones[j];
        if (a.live && b.live && (a.moving || b.moving)) {
          strongest = Math.max(strongest, collideStones(a, b));
        }
      }
    }
  }
  return strongest;
}

export function anyMoving(stones) {
  return stones.some((s) => s.live && s.moving);
}

// Rules applied when everything stops after a throw. The thrown stone must
// fully cross the far hog line unless it touched another stone; stones that
// leave the sheet sideways or past the back line are removed.
export function settleThrow(stones, thrown) {
  const removed = [];
  for (const stone of stones) {
    if (!stone.live) continue;
    const outSide = stone.y < SHEET.ice.y - 4 || stone.y > SHEET.ice.y + SHEET.ice.h + 4;
    const outBack = stone.x - SHEET.stoneR > SHEET.backLineX;
    const outFront = stone.x + SHEET.stoneR < SHEET.ice.x;
    if (outSide || outBack || outFront) {
      stone.live = false;
      removed.push(stone);
    }
  }
  if (thrown && thrown.live && !thrown.touched) {
    if (thrown.x - SHEET.stoneR < SHEET.farHogX) {
      thrown.live = false;
      removed.push(thrown);
    }
  }
  return removed;
}

// End scoring: only the team with the stone closest to the button scores,
// one point for each of its stones inside the house that beats the other
// team's best. Returns { team: 'ruby'|'gold'|null, points, counting: [ids] }.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => s.live && isInHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (inHouse.length === 0) return { team: null, points: 0, counting: [] };
  const winner = inHouse[0].team;
  const counting = [];
  for (const stone of inHouse) {
    if (stone.team !== winner) break;
    counting.push(stone.id);
  }
  return { team: winner, points: counting.length, counting };
}

// Who holds shot rock right now (for the live "shot" marker), or null.
export function shotStone(stones) {
  let best = null;
  let bestDist = Infinity;
  for (const stone of stones) {
    if (!stone.live || !isInHouse(stone)) continue;
    const d = distanceToButton(stone);
    if (d < bestDist) { bestDist = d; best = stone; }
  }
  return best;
}

// Predict a throw's path (for the dotted aim preview), ignoring collisions.
// Mirrors stepStone so the preview bends the way the real stone will.
export function predictPath(x, y, angle, power, spin) {
  const ghost = makeStone('ruby', x, y);
  ghost.vx = Math.cos(angle) * power;
  ghost.vy = Math.sin(angle) * power;
  ghost.spin = spin;
  ghost.moving = true;
  const points = [{ x, y }];
  for (let i = 0; i < 420 && ghost.moving; i++) {
    stepStone(ghost, 1 / 60, 0);
    if (i % 7 === 0) points.push({ x: ghost.x, y: ghost.y });
    if (ghost.x > SHEET.ice.x + SHEET.ice.w || ghost.y < SHEET.ice.y || ghost.y > SHEET.ice.y + SHEET.ice.h) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return points;
}

// Speed that carries a stone from the hack to a target x on this ice,
// before curl and sweeping. Used by the AI and the power meter's sweet spot.
export function speedForDistance(distance) {
  return Math.sqrt(2 * ICE_FRICTION * Math.max(distance, 0));
}

export function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
