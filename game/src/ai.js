// ai.js — the Gold skip. Reads the house, picks a shot a human skip would
// call (draw, guard, freeze or take-out), and throws it with believable error.

import {
  SHEET, distanceToButton, isInHouse, scoreEnd, speedForDistance, clamp,
} from './physics.js';

// Roughly how far a stone curls sideways over a full draw at |spin| = 1.
// The AI aims off by this much so its line accounts for the bend.
const CURL_OFFSET = 58;

function gauss() {
  // Cheap normal-ish noise in about [-1, 1].
  return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
}

function aimAt(targetX, targetY, spin, extraSpeed = 0) {
  const dx = targetX - SHEET.hackX;
  const dy = targetY - SHEET.centerY;
  const dist = Math.hypot(dx, dy);
  // Aim against the curl: a stone spinning +1 bends toward +y as it slows.
  const aimY = targetY - spin * CURL_OFFSET * clamp(dist / 900, 0.3, 1);
  const angle = Math.atan2(aimY - SHEET.centerY, dx);
  const power = speedForDistance(dist) + extraSpeed;
  return { angle, power, spin };
}

// Decide Gold's shot. `context` carries the match state the skip can see:
// stones on the sheet, stones left for each team, end number and score.
export function planGoldShot(context) {
  const { stones, goldLeft, rubyLeft, end, score } = context;
  const live = stones.filter((s) => s.live);
  const rubyInHouse = live
    .filter((s) => s.team === 'ruby' && isInHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const goldInHouse = live
    .filter((s) => s.team === 'gold' && isInHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const current = scoreEnd(stones);
  const lastStone = goldLeft === 1;
  const spin = Math.random() < 0.5 ? -0.75 : 0.75;

  let plan;
  let call;

  if (rubyInHouse.length > 0 && (current.team === 'ruby' || lastStone)) {
    // Ruby sits shot: hit it. Heavier weight when it is buried near the
    // button, a gentler tap when a roll behind cover is on.
    const target = rubyInHouse[0];
    const buried = distanceToButton(target) < 46;
    const guardInWay = live.some((s) =>
      s.team === 'ruby' && !isInHouse(s) &&
      Math.abs(s.y - target.y) < 30 && s.x < target.x - 60 && s.x > SHEET.farHogX - 190);
    if (guardInWay && !lastStone && Math.random() < 0.45) {
      // Can't reach it cleanly: draw around the guard instead.
      const side = target.y > SHEET.centerY ? -1 : 1;
      plan = aimAt(SHEET.houseX - 18, SHEET.centerY + side * 52, -side * 0.85);
      call = 'Gold draws around the guard…';
    } else {
      plan = aimAt(target.x, target.y, spin * 0.35, buried ? 265 : 195);
      call = buried ? 'Gold calls the take-out…' : 'Gold taps at shot rock…';
    }
  } else if (goldInHouse.length > 0 && rubyLeft > 0 && !lastStone && Math.random() < 0.5) {
    // Gold already counts: throw a guard in front of the house.
    const guardY = SHEET.centerY + (goldInHouse[0].y > SHEET.centerY ? 26 : -26);
    plan = aimAt(SHEET.farHogX + 92, guardY, spin);
    call = 'Gold guards the house…';
  } else if (goldInHouse.length > 0 && lastStone && current.team === 'gold') {
    // Already scoring with the last stone: add one more counter.
    const side = goldInHouse[0].y > SHEET.centerY ? -1 : 1;
    plan = aimAt(SHEET.houseX + 8, SHEET.centerY + side * 44, spin);
    call = 'Gold draws for another…';
  } else {
    // Open house or nothing counting: draw to the button, varying the spot
    // so ends do not all look the same. Behind late in the match, be bolder.
    const behind = score.gold < score.ruby && end >= 3;
    const spots = [
      [SHEET.houseX, SHEET.centerY],
      [SHEET.houseX - 34, SHEET.centerY - 30],
      [SHEET.houseX - 26, SHEET.centerY + 38],
      [SHEET.houseX + 30, SHEET.centerY + 16],
    ];
    const spot = spots[Math.floor(Math.random() * spots.length)];
    plan = aimAt(spot[0], spot[1], spin, behind ? 6 : 0);
    call = 'Gold draws to the house…';
  }

  // Human error: line and weight wander a little, less on the last stone
  // when the skip bears down.
  const focus = lastStone ? 0.55 : 1;
  plan.angle += gauss() * 0.011 * focus;
  plan.power *= 1 + gauss() * 0.028 * focus;
  plan.power = clamp(plan.power, 230, 780);
  plan.call = call;
  return plan;
}

// How hard Gold sweeps its own stone: keen early, easing as it nears the
// house so it does not sail through.
export function goldSweepEffort(stone) {
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 60) return 0;
  if (stone.x > SHEET.houseX - 60) return 0.15;
  return 0.55 + 0.3 * Math.sin(performance.now() / 130);
}
