// All game rules live here. This file is the contract between the game and the Evolvia platform:
//   create(seed) -> state, step(state, input) -> state, hash(state) -> string, milestones, reachedMilestones(state)
// Rules (see constitution.md): deterministic only. Use the seeded random generator below (next(s)),
// integers for positions and speeds, no Math.random(), no Date, no timers, no network, no DOM.
//
// Sample game "Spark Run": move with the arrow keys, collect every (wandering) spark to clear a level, avoid the drifters.

export const TICK_RATE = 30; // steps per second
export const W = 64000;      // arena width in milli-pixels (640 px)
export const H = 36000;      // arena height in milli-pixels (360 px)

export const PLAYER_R = 1200;
export const PLAYER_SPEED = 320; // per tick
export const SPARK_R = 700;
export const ENEMY_R = 1400;
export const START_LIVES = 3;
export const INVULNERABLE_TICKS = 60;
// Spark combo: three pickups, each within COMBO_WINDOW_TICKS of the one before, give a short speed boost.
export const COMBO_SIZE = 3;
export const COMBO_WINDOW_TICKS = 45; // 1.5 seconds
export const BOOST_TICKS = 60;        // 2 seconds
export const BOOST_SPEED = 160;       // extra speed per tick while boosted (+50%)
export const BOMB_TICKS = 45;     // fuse: 1.5 seconds
export const BOMB_RADIUS = 9000;  // drifters whose centre is this close are cleared (1.5x the old 6000)
export const BOMB_COOLDOWN = 30;  // ticks after a blast before the next bomb
export const BLAST_TICKS = 10;    // how long the explosion flash is shown
export const BOMB_R = 1050;       // size of the bomb itself: spiders bounce off it (1.5x the old 700)
export const LIFE_CUE_TICKS = 60; // how long the "+1 LIFE" message is shown (2 seconds)
export const DANGER_TICKS = 15;   // incoming-danger look-ahead: half a second
export const DANGER_R = PLAYER_R + ENEMY_R + 400; // a projected spider this close counts as a hit
// Energy barriers: a short glowing bar placed in front of the player that spiders bounce off.
export const BARRIER_TICKS = 180;     // lifetime: 6 seconds
export const MAX_BARRIERS = 2;        // at most this many standing at once
export const BARRIERS_PER_LEVEL = 3;  // placements per level
export const BARRIER_LEN = 3000;      // half the bar's length
export const BARRIER_THICK = 400;     // half the bar's thickness
export const BARRIER_GAP = 4000;      // distance from the player's centre to the bar's centre
// Walls: solid blocks nobody can pass. None on level 1, then one more per level, up to MAX_WALLS.
// They keep WALL_EDGE_GAP from the arena edge and WALL_GAP from each other (both wider than the
// player), so there is always a way around every wall.
export const MAX_WALLS = 4;
export const WALL_THICK = 600;        // half the wall's thickness
export const WALL_MIN_LEN = 3000;     // half the wall's length: from this...
export const WALL_MAX_LEN = 6000;     // ...to this
export const WALL_EDGE_GAP = 4000;
export const WALL_GAP = 4000;
export const WALL_CLEAR = PLAYER_R + 3000; // free space kept around the player and the arena centre
export const wallCount = (level) => Math.max(0, Math.min(level - 1, MAX_WALLS));

// Goals the platform knows about. Reaching one unlocks "What if…?" suggestions for this version.
// minSeconds: the platform rejects a milestone reached faster than this after the session starts.
// Keep it at about half of the bot's fastest time (the gates check this), so a fast human is never rejected.
export const milestones = [
  { id: "level3", name: "Reach level 3", minSeconds: 5 },
  { id: "level5", name: "Reach level 5", minSeconds: 15 },
];

export function reachedMilestones(s) {
  const ids = [];
  if (s.level >= 3) ids.push("level3");
  if (s.level >= 5) ids.push("level5");
  return ids;
}

// Seeded random generator (mulberry32). Its whole state is s.rand, so a state copy replays exactly.
export function next(s) {
  s.rand = (s.rand + 0x6d2b79f5) >>> 0;
  let t = s.rand;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randInt = (s, lo, hi) => lo + Math.floor(next(s) * (hi - lo + 1));

export function create(seed = 1) {
  const s = {
    tick: 0, rand: seed >>> 0, level: 0, score: 0, lives: START_LIVES, over: false,
    player: { x: W / 2, y: H / 2, inv: INVULNERABLE_TICKS, combo: 0, lastPick: 0, boost: 0, fx: 1, fy: 0 },
    sparks: [], enemies: [],
    bombs: [], bombCooldown: 0, blasts: [],
    barriers: [], barriersLeft: BARRIERS_PER_LEVEL, walls: [],
    spiderBonus: false, lifeCue: 0, danger: false,
  };
  startLevel(s, 1);
  return s;
}

function startLevel(s, level) {
  s.level = level;
  makeWalls(s);
  s.sparks = [];
  for (let i = 0; i < 4 + 2 * level; i++) {
    // fruit: which fruit picture this spark shows (fixed for its whole life, look only)
    const k = { x: randInt(s, 3000, W - 3000), y: randInt(s, 3000, H - 3000), vx: 0, vy: 0, turn: 0, fruit: i % 3 };
    // never inside a wall: pick again (a few tries are plenty, walls cover little of the arena)
    for (let t = 0; t < 30 && hitsWall(s, k, SPARK_R + 500); t++) {
      k.x = randInt(s, 3000, W - 3000); k.y = randInt(s, 3000, H - 3000);
    }
    newHeading(s, k);
    s.sparks.push(k);
  }
  s.enemies = [];
  const speed = 140 + 25 * level;
  for (let i = 0; i < level; i++) {
    // start on the edges, away from the player
    const onSide = next(s) < 0.5;
    const x = onSide ? (next(s) < 0.5 ? 2000 : W - 2000) : randInt(s, 2000, W - 2000);
    const y = onSide ? randInt(s, 2000, H - 2000) : (next(s) < 0.5 ? 2000 : H - 2000);
    s.enemies.push({ x, y, vx: next(s) < 0.5 ? speed : -speed, vy: next(s) < 0.5 ? speed : -speed });
  }
  s.player.inv = INVULNERABLE_TICKS;
  s.spiderBonus = false; // each level can give the clear-all-spiders life once
  s.barriers = [];       // a new level starts with no barriers and a fresh supply
  s.barriersLeft = BARRIERS_PER_LEVEL;
}

const touching = (a, ar, b, br) => {
  const dx = a.x - b.x, dy = a.y - b.y, r = ar + br;
  return dx * dx + dy * dy <= r * r;
};
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// The player loses a life and goes back to the centre, briefly safe.
function hitPlayer(s) {
  const p = s.player;
  s.lives--;
  p.x = W / 2; p.y = H / 2; p.inv = INVULNERABLE_TICKS;
  if (s.lives <= 0) s.over = true;
}

// Bombs never run out, but only as many can be ticking at once as the level number.
// Each fuse counts down; at zero it clears nearby drifters, hits the player too if they
// are still inside the blast, and frees its slot.
export const maxBombs = (s) => s.level;

function updateBomb(s, wantsBomb) {
  if (s.bombCooldown > 0) s.bombCooldown--;
  if (s.lifeCue > 0) s.lifeCue--;
  for (const bl of s.blasts) bl.t--;
  s.blasts = s.blasts.filter((bl) => bl.t > 0);
  for (const b of s.bombs) {
    b.t--;
    if (b.t <= 0) {
      const had = s.enemies.length;
      s.enemies = s.enemies.filter((e) => !touching(b, BOMB_RADIUS, e, 0));
      // blowing up the last spider of the level gives one extra life, once per level
      if (had > 0 && s.enemies.length === 0 && !s.spiderBonus) {
        s.spiderBonus = true;
        s.lives++;
        s.lifeCue = LIFE_CUE_TICKS;
      }
      if (s.player.inv === 0 && touching(b, BOMB_RADIUS, s.player, PLAYER_R)) hitPlayer(s);
      s.blasts.push({ x: b.x, y: b.y, t: BLAST_TICKS });
      s.bombCooldown = BOMB_COOLDOWN;
    }
  }
  s.bombs = s.bombs.filter((b) => b.t > 0);
  if (wantsBomb && s.bombCooldown === 0 && s.bombs.length < maxBombs(s)) {
    s.bombs.push({ x: s.player.x, y: s.player.y, t: BOMB_TICKS });
  }
}

// A spider that walks into a ticking bomb steps back and bounces, like off a wall:
// it flips the part of its speed along the side it hit. A spider a bomb was dropped
// on top of just walks off it.
// (ox, oy) is where the spider stood before this step.
function bounceOffBombs(s, e, ox, oy) {
  for (const b of s.bombs) {
    if (!touching(e, ENEMY_R, b, BOMB_R)) continue;
    if (touching({ x: ox, y: oy }, ENEMY_R, b, BOMB_R)) continue;
    e.x = ox; e.y = oy;
    if (Math.abs(b.x - ox) >= Math.abs(b.y - oy)) e.vx = -e.vx; else e.vy = -e.vy;
  }
}

// Does a circle (c, r) touch the rectangle of barrier b?
export function touchesBarrier(c, r, b) {
  const dx = c.x - clamp(c.x, b.x - b.hw, b.x + b.hw), dy = c.y - clamp(c.y, b.y - b.hh, b.y + b.hh);
  return dx * dx + dy * dy <= r * r;
}

// Walls are rectangles like barriers: { x, y, hw, hh } (centre and half sizes).
export const touchesWall = touchesBarrier;
export const hitsWall = (s, c, r) => (s.walls || []).some((w) => touchesWall(c, r, w));

// New walls for the level, from the seeded generator only. A wall that would sit too close to
// the edge, another wall, the player or the centre (where the player comes back after a hit)
// is rolled again; after a few failed tries that wall is simply left out.
function makeWalls(s) {
  s.walls = [];
  const centre = { x: W / 2, y: H / 2 };
  for (let i = 0; i < wallCount(s.level); i++) {
    for (let t = 0; t < 20; t++) {
      const upright = next(s) < 0.5, len = randInt(s, WALL_MIN_LEN, WALL_MAX_LEN);
      const hw = upright ? WALL_THICK : len, hh = upright ? len : WALL_THICK;
      const w = { x: randInt(s, WALL_EDGE_GAP + hw, W - WALL_EDGE_GAP - hw), y: randInt(s, WALL_EDGE_GAP + hh, H - WALL_EDGE_GAP - hh), hw, hh };
      if (touchesWall(centre, WALL_CLEAR, w) || touchesWall(s.player, WALL_CLEAR, w)) continue;
      const crowded = s.walls.some((o) => Math.abs(w.x - o.x) < w.hw + o.hw + WALL_GAP && Math.abs(w.y - o.y) < w.hh + o.hh + WALL_GAP);
      if (crowded) continue;
      s.walls.push(w);
      break;
    }
  }
}

// Spiders and sparks bounce off walls the same way they bounce off barriers.
function bounceOffWalls(s, o, r, ox, oy) {
  for (const w of s.walls || []) {
    if (!touchesWall(o, r, w) || touchesWall({ x: ox, y: oy }, r, w)) continue;
    o.x = ox; o.y = oy;
    if (Math.abs(ox - w.x) - w.hw >= Math.abs(oy - w.y) - w.hh) o.vx = -o.vx; else o.vy = -o.vy;
  }
}

// Barriers count down and vanish. A new one stands BARRIER_GAP in front of the player, across the
// direction they last moved (or behind them if that spot is off the arena). It is never placed
// over a fruit: if both spots touch one, the press is ignored and nothing is used up.
function updateBarriers(s, wants) {
  for (const b of s.barriers) b.t--;
  s.barriers = s.barriers.filter((b) => b.t > 0);
  if (!wants || s.barriersLeft <= 0 || s.barriers.length >= MAX_BARRIERS) return;
  const p = s.player, across = p.fx !== 0; // moving sideways -> an upright bar
  const hw = across ? BARRIER_THICK : BARRIER_LEN, hh = across ? BARRIER_LEN : BARRIER_THICK;
  for (const side of [1, -1]) {
    const x = across ? p.x + side * p.fx * BARRIER_GAP : clamp(p.x, hw, W - hw);
    const y = across ? clamp(p.y, hh, H - hh) : p.y + side * p.fy * BARRIER_GAP;
    const b = { x, y, hw, hh, t: BARRIER_TICKS };
    if (x - hw < 0 || x + hw > W || y - hh < 0 || y + hh > H) continue;
    if (s.sparks.some((k) => touchesBarrier(k, SPARK_R, b))) continue;
    s.barriers.push(b);
    s.barriersLeft--;
    return;
  }
}

// A spider that walks into a barrier steps back and bounces like off a wall: it flips the part
// of its speed along the side it hit. A spider a barrier appeared on just walks off it.
function bounceOffBarriers(s, e, ox, oy) {
  for (const b of s.barriers) {
    if (!touchesBarrier(e, ENEMY_R, b)) continue;
    if (touchesBarrier({ x: ox, y: oy }, ENEMY_R, b)) continue;
    e.x = ox; e.y = oy;
    if (Math.abs(ox - b.x) - b.hw >= Math.abs(oy - b.y) - b.hh) e.vx = -e.vx; else e.vy = -e.vy;
  }
}

// Incoming danger (information only, changes nothing else): a spider is getting closer and,
// walking straight on for up to DANGER_TICKS, would come within DANGER_R of the player.
const dist2 = (ax, ay, b) => (ax - b.x) * (ax - b.x) + (ay - b.y) * (ay - b.y);
export function inDanger(s) {
  const p = s.player;
  for (const e of s.enemies) {
    const now = dist2(e.x, e.y, p);
    if (dist2(e.x + e.vx, e.y + e.vy, p) >= now) continue; // not getting closer
    for (let t = 1; t <= DANGER_TICKS; t++) {
      if (dist2(e.x + e.vx * t, e.y + e.vy * t, p) <= DANGER_R * DANGER_R) return true;
    }
  }
  return false;
}

// Moving sparks. They wander, turn now and then, and steer away from a nearby player.
// Each speed component is capped at SPARK_MAX_AXIS, so even diagonally (about 141) a spark
// is slower than the player's slowest (diagonal) step (about 226).
export const SPARK_MAX_AXIS = 100;
export const sparkSpeed = (level) => Math.min(40 + 12 * level, SPARK_MAX_AXIS);
export const sparkTurnTicks = (level) => Math.max(15, 100 - 15 * level); // shortest time between turns
const sparkFleeRange = (level) => Math.min(6000 + 500 * level, 10000);
const sparkSteer = (level) => Math.min(3 + 2 * level, 15); // how hard a spark swerves per tick
const DIRS = [[10, 0], [7, 7], [0, 10], [-7, 7], [-10, 0], [-7, -7], [0, -10], [7, -7]]; // tenths

function newHeading(s, k) {
  const [dx, dy] = DIRS[randInt(s, 0, 7)], sp = sparkSpeed(s.level), t = sparkTurnTicks(s.level);
  k.vx = Math.trunc((dx * sp) / 10);
  k.vy = Math.trunc((dy * sp) / 10);
  k.turn = randInt(s, t, 2 * t);
}

function moveSpark(s, k, p) {
  if (k.vx === undefined) { k.vx = 0; k.vy = 0; k.turn = 0; }
  if (--k.turn <= 0) newHeading(s, k);
  const ax = k.x - p.x, ay = k.y - p.y, range = sparkFleeRange(s.level);
  if (ax * ax + ay * ay < range * range) {
    const d = Math.round(Math.sqrt(ax * ax + ay * ay)) || 1, sp = sparkSpeed(s.level), st = sparkSteer(s.level);
    const tx = Math.trunc((ax * sp) / d), ty = Math.trunc((ay * sp) / d);
    k.vx += clamp(tx - k.vx, -st, st);
    k.vy += clamp(ty - k.vy, -st, st);
  }
  k.vx = clamp(k.vx, -SPARK_MAX_AXIS, SPARK_MAX_AXIS);
  k.vy = clamp(k.vy, -SPARK_MAX_AXIS, SPARK_MAX_AXIS);
  const ox = k.x, oy = k.y;
  k.x += k.vx; k.y += k.vy;
  if (k.x < SPARK_R || k.x > W - SPARK_R) { k.vx = -k.vx; k.x = clamp(k.x, SPARK_R, W - SPARK_R); }
  if (k.y < SPARK_R || k.y > H - SPARK_R) { k.vy = -k.vy; k.y = clamp(k.y, SPARK_R, H - SPARK_R); }
  bounceOffWalls(s, k, SPARK_R, ox, oy);
}

// input: { dx: -1|0|1, dy: -1|0|1, bomb: true|false, barrier: true|false }
export function step(s, input = { dx: 0, dy: 0 }) {
  if (s.over) return s;
  const p = s.player;
  const dx = clamp(input.dx | 0, -1, 1), dy = clamp(input.dy | 0, -1, 1);
  const diag = dx !== 0 && dy !== 0;
  const base = p.boost > 0 ? PLAYER_SPEED + BOOST_SPEED : PLAYER_SPEED;
  const sp = diag ? Math.round(base * 0.7071) : base;
  // walls block each direction on its own, so the player slides along a wall instead of sticking
  const nx = clamp(p.x + dx * sp, PLAYER_R, W - PLAYER_R);
  if (!hitsWall(s, { x: nx, y: p.y }, PLAYER_R)) p.x = nx;
  const ny = clamp(p.y + dy * sp, PLAYER_R, H - PLAYER_R);
  if (!hitsWall(s, { x: p.x, y: ny }, PLAYER_R)) p.y = ny;
  if (p.inv > 0) p.inv--;
  if (p.boost > 0) p.boost--;
  if (dx !== 0 || dy !== 0) { p.fx = dx; p.fy = dy; } // facing: where a barrier goes
  updateBomb(s, !!input.bomb);
  updateBarriers(s, !!input.barrier);

  for (const e of s.enemies) {
    const ox = e.x, oy = e.y;
    e.x += e.vx; e.y += e.vy;
    if (e.x < ENEMY_R || e.x > W - ENEMY_R) { e.vx = -e.vx; e.x = clamp(e.x, ENEMY_R, W - ENEMY_R); }
    if (e.y < ENEMY_R || e.y > H - ENEMY_R) { e.vy = -e.vy; e.y = clamp(e.y, ENEMY_R, H - ENEMY_R); }
    bounceOffBombs(s, e, ox, oy);
    bounceOffBarriers(s, e, ox, oy);
    bounceOffWalls(s, e, ENEMY_R, ox, oy);
    if (p.inv === 0 && touching(p, PLAYER_R, e, ENEMY_R)) {
      hitPlayer(s);
      if (s.over) break;
    }
  }

  for (const k of s.sparks) moveSpark(s, k, p);
  const before = s.sparks.length;
  s.sparks = s.sparks.filter((k) => !touching(p, PLAYER_R, k, SPARK_R));
  const picked = before - s.sparks.length;
  s.score += picked * 10 * s.level;

  // spark combo: the chain breaks if the window passes without a pickup
  if (p.combo > 0 && s.tick - p.lastPick > COMBO_WINDOW_TICKS) p.combo = 0;
  for (let i = 0; i < picked; i++) {
    p.combo++;
    p.lastPick = s.tick;
    if (p.combo >= COMBO_SIZE) { p.boost = BOOST_TICKS; p.combo = 0; } // refreshes, never stacks
  }
  if (!s.over && s.sparks.length === 0) startLevel(s, s.level + 1);
  s.danger = !s.over && inDanger(s);

  s.tick++;
  return s;
}

// Fingerprint of the whole state (FNV-1a over its JSON). Same seed + same inputs => same hash.
export function hash(s) {
  const str = JSON.stringify(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
