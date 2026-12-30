// scenes.js — staged moments for screenshots (?shot=cover|aim|takeout|score).
// Each scene is a real game state rendered by the normal renderer: stones at
// rest in the house, one in flight with its frost trail and the brush working
// ahead of it, scoreboard set to a believable mid-match score.

import { SHEET } from './physics.js';

function trailAlong(points, count = 46) {
  // Sample a smooth frost trail through a few control points.
  const trail = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const seg = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
    const local = t * (points.length - 1) - seg;
    const a = points[seg];
    const b = points[seg + 1];
    trail.push({ x: a.x + (b.x - a.x) * local, y: a.y + (b.y - a.y) * local });
  }
  return trail;
}

const houseStones = [
  // team, x, y, handle angle — a contested house: gold shot, ruby close,
  // counters and guards where a real end would leave them.
  ['gold', SHEET.houseX - 12, SHEET.centerY - 20, 0.7],
  ['ruby', SHEET.houseX + 34, SHEET.centerY + 30, -0.5],
  ['ruby', SHEET.houseX - 58, SHEET.centerY + 44, 1.9],
  ['gold', SHEET.houseX + 72, SHEET.centerY - 52, 2.6],
  ['gold', SHEET.houseX - 118, SHEET.centerY - 66, 0.2],
  ['ruby', SHEET.farHogX + 96, SHEET.centerY - 34, 1.1], // guard
];

function baseScene() {
  return {
    stones: houseStones.map(([team, x, y, angle]) => ({ team, x, y, angle })),
    score: { ruby: 3, gold: 2 },
    end: 3,
    hammer: 'ruby',
    left: { ruby: 2, gold: 1 },
    turn: 'ruby',
    banner: '',
    message: '',
    aim: null,
    brush: null,
    counting: false,
  };
}

export function stageShot(name) {
  const scene = baseScene();
  if (name === 'cover' || name === 'sweep') {
    // Ruby's draw in flight, brush working hard ahead of it.
    const thrown = { team: 'ruby', x: 700, y: SHEET.centerY + 58, angle: 0.9, spin: 0.7 };
    thrown.trail = trailAlong([
      { x: SHEET.hackX, y: SHEET.centerY },
      { x: 340, y: SHEET.centerY + 16 },
      { x: 520, y: SHEET.centerY + 38 },
      { x: 700, y: SHEET.centerY + 58 },
    ]);
    scene.stones.push(thrown);
    scene.brush = { x: 742, y: SHEET.centerY + 58, intensity: 0.95, phase: 1.2 };
    scene.left = { ruby: 1, gold: 1 };
    scene.message = 'SWEEP! Ruby draws around the guard for shot…';
    scene.sweepMeter = 0.92;
    scene.powerMeter = 0.34;
    scene.spinMeter = 0.7;
  } else if (name === 'aim') {
    scene.end = 2;
    scene.score = { ruby: 1, gold: 2 };
    scene.hammer = 'gold';
    scene.left = { ruby: 3, gold: 3 };
    scene.stones.push({ team: 'ruby', x: SHEET.hackX, y: SHEET.centerY, angle: 0 });
    scene.aim = {
      visible: true,
      x: SHEET.hackX, y: SHEET.centerY,
      angle: Math.atan2(-34, 868),
      power: 408,
      spin: 0.75,
    };
    scene.message = 'Drag back and release — the dots preview the curl';
    scene.powerMeter = 0.5;
    scene.spinMeter = 0.75;
  } else if (name === 'takeout') {
    // Gold's take-out a heartbeat after contact: ruby shot rock rolling out.
    scene.stones = scene.stones.filter((s) => !(s.team === 'gold' && s.x === SHEET.houseX - 12));
    const hitter = { team: 'gold', x: SHEET.houseX - 40, y: SHEET.centerY - 34, angle: 2.2, spin: 0.3 };
    hitter.trail = trailAlong([
      { x: SHEET.hackX, y: SHEET.centerY },
      { x: 430, y: SHEET.centerY - 8 },
      { x: 720, y: SHEET.centerY - 20 },
      { x: SHEET.houseX - 40, y: SHEET.centerY - 34 },
    ]);
    const struck = { team: 'ruby', x: SHEET.houseX + 6, y: SHEET.centerY - 6, angle: -1.4, spin: -0.4 };
    scene.stones.push(hitter, struck);
    scene.turn = 'gold';
    scene.left = { ruby: 1, gold: 0 };
    scene.brush = { x: SHEET.houseX - 16, y: SHEET.centerY - 56, intensity: 0.6, phase: 2.4 };
    scene.message = 'Take-out! Gold removes shot rock…';
    scene.sweepMeter = 0.55;
    scene.powerMeter = 0.86;
    scene.spinMeter = 0.3;
  } else if (name === 'score') {
    // Ruby holds the two closest stones, Gold third: Ruby counts two.
    scene.stones = [
      { team: 'ruby', x: SHEET.houseX - 10, y: SHEET.centerY - 14, angle: 0.6 },
      { team: 'ruby', x: SHEET.houseX + 38, y: SHEET.centerY + 26, angle: -0.8 },
      { team: 'gold', x: SHEET.houseX - 64, y: SHEET.centerY + 52, angle: 2.1 },
      { team: 'gold', x: SHEET.houseX + 78, y: SHEET.centerY - 58, angle: 1.3 },
      { team: 'ruby', x: SHEET.houseX - 122, y: SHEET.centerY - 70, angle: 0.1 },
      { team: 'gold', x: SHEET.farHogX + 96, y: SHEET.centerY - 34, angle: 1.1 },
    ];
    scene.end = 4;
    scene.score = { ruby: 5, gold: 3 };
    scene.left = { ruby: 0, gold: 0 };
    scene.banner = 'Ruby scores 2 — hammer to Gold';
    scene.message = 'Only the closest team scores: two Ruby counters';
    scene.counting = true;
  }
  return scene;
}

export const SHOT_NAMES = ['cover', 'aim', 'takeout', 'score'];
