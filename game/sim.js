// All game rules live here. This file is the contract between the game and the Evolvia platform:
//   create(seed) -> state, step(state, input) -> state, hash(state) -> string, milestones, reachedMilestones(state)
// Rules (see constitution.md): deterministic only. Use the seeded random generator below (next(s)),
// integers for positions and speeds, no Math.random(), no Date, no timers, no network, no DOM.
//
// Sample game "Spark Run": move with the arrow keys, collect every spark to clear a level, avoid the drifters.

export const TICK_RATE = 30; // steps per second
export const W = 64000;      // arena width in milli-pixels (640 px)
export const H = 36000;      // arena height in milli-pixels (360 px)

export const PLAYER_R = 1200;
export const PLAYER_SPEED = 320; // per tick
export const SPARK_R = 700;
export const ENEMY_R = 1400;
export const START_LIVES = 3;
export const INVULNERABLE_TICKS = 60;
export const BOMB_TICKS = 45;     // fuse: 1.5 seconds
export const BOMB_RADIUS = 6000;  // drifters whose centre is this close are cleared
export const BOMB_COOLDOWN = 30;  // ticks after a blast before the next bomb
export const BLAST_TICKS = 10;    // how long the explosion flash is shown
export const DASH_TICKS = 5;      // a dash is a quick burst over this many ticks
export const DASH_SPEED = 1200;   // per tick while dashing (dash distance = DASH_TICKS * DASH_SPEED)
export const DASH_GRACE = 6;      // extra safe ticks after the dash ends
export const DASH_COOLDOWN = 90;  // 3 seconds before the next dash

// Goals the platform knows about. Reaching one unlocks "What if…?" suggestions for this version.
// minSeconds: the platform rejects a milestone reached faster than this after the session starts.
// Keep it at about half of the bot's fastest time (the gates check this), so a fast human is never rejected.
export const milestones = [
  { id: "level3", name: "Reach level 3", minSeconds: 6 },
  { id: "level5", name: "Reach level 5", minSeconds: 18 },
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
    // fx, fy: facing direction; dash: dash ticks left; dvx, dvy: dash velocity; dashCooldown: ticks until next dash
    player: { x: W / 2, y: H / 2, inv: INVULNERABLE_TICKS, fx: 1, fy: 0, dash: 0, dvx: 0, dvy: 0, dashCooldown: 0 },
    sparks: [], enemies: [],
    bomb: null, bombCooldown: 0, blast: null,
  };
  startLevel(s, 1);
  return s;
}

function startLevel(s, level) {
  s.level = level;
  s.sparks = [];
  for (let i = 0; i < 4 + 2 * level; i++) s.sparks.push({ x: randInt(s, 3000, W - 3000), y: randInt(s, 3000, H - 3000) });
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

// Bombs: one at a time. The fuse counts down; at zero it clears nearby drifters
// and hits the player too if they are still inside the blast.
function updateBomb(s, wantsBomb) {
  if (s.bombCooldown > 0) s.bombCooldown--;
  if (s.blast) { s.blast.t--; if (s.blast.t <= 0) s.blast = null; }
  const b = s.bomb;
  if (b) {
    b.t--;
    if (b.t <= 0) {
      s.enemies = s.enemies.filter((e) => !touching(b, BOMB_RADIUS, e, 0));
      if (s.player.inv === 0 && touching(b, BOMB_RADIUS, s.player, PLAYER_R)) hitPlayer(s);
      s.blast = { x: b.x, y: b.y, t: BLAST_TICKS };
      s.bomb = null;
      s.bombCooldown = BOMB_COOLDOWN;
    }
  }
  if (wantsBomb && !s.bomb && s.bombCooldown === 0) s.bomb = { x: s.player.x, y: s.player.y, t: BOMB_TICKS };
}

// Dash: a short burst in the moving (or facing) direction, safe during it and a few ticks after.
function startDash(p) {
  const sp = p.fx !== 0 && p.fy !== 0 ? Math.round(DASH_SPEED * 0.7071) : DASH_SPEED;
  p.dvx = p.fx * sp; p.dvy = p.fy * sp;
  p.dash = DASH_TICKS;
  p.dashCooldown = DASH_COOLDOWN;
  p.inv = Math.max(p.inv, DASH_TICKS + DASH_GRACE + 1); // +1: inv goes down once in this same step
}

// input: { dx: -1|0|1, dy: -1|0|1, bomb: true|false, dash: true|false }
export function step(s, input = { dx: 0, dy: 0 }) {
  if (s.over) return s;
  const p = s.player;
  const dx = clamp(input.dx | 0, -1, 1), dy = clamp(input.dy | 0, -1, 1);
  if (dx !== 0 || dy !== 0) { p.fx = dx; p.fy = dy; }
  if (p.dashCooldown > 0) p.dashCooldown--;
  if (input.dash && p.dashCooldown === 0 && p.dash === 0) startDash(p);
  if (p.dash > 0) {
    p.x = clamp(p.x + p.dvx, PLAYER_R, W - PLAYER_R);
    p.y = clamp(p.y + p.dvy, PLAYER_R, H - PLAYER_R);
    p.dash--;
  } else {
    const diag = dx !== 0 && dy !== 0;
    const sp = diag ? Math.round(PLAYER_SPEED * 0.7071) : PLAYER_SPEED;
    p.x = clamp(p.x + dx * sp, PLAYER_R, W - PLAYER_R);
    p.y = clamp(p.y + dy * sp, PLAYER_R, H - PLAYER_R);
  }
  if (p.inv > 0) p.inv--;
  updateBomb(s, !!input.bomb);

  for (const e of s.enemies) {
    e.x += e.vx; e.y += e.vy;
    if (e.x < ENEMY_R || e.x > W - ENEMY_R) { e.vx = -e.vx; e.x = clamp(e.x, ENEMY_R, W - ENEMY_R); }
    if (e.y < ENEMY_R || e.y > H - ENEMY_R) { e.vy = -e.vy; e.y = clamp(e.y, ENEMY_R, H - ENEMY_R); }
    if (p.inv === 0 && touching(p, PLAYER_R, e, ENEMY_R)) {
      hitPlayer(s);
      if (s.over) break;
    }
  }

  const before = s.sparks.length;
  s.sparks = s.sparks.filter((k) => !touching(p, PLAYER_R, k, SPARK_R));
  s.score += (before - s.sparks.length) * 10 * s.level;
  if (!s.over && s.sparks.length === 0) startLevel(s, s.level + 1);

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
