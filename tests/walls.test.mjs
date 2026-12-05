// Rule tests: walls. Plain node script: prints PASS/FAIL per check, exits 1 on any failure.
import {
  create, step, hash, touchesWall, wallCount, W, H, PLAYER_R, SPARK_R, ENEMY_R, PLAYER_SPEED,
  MAX_WALLS, WALL_EDGE_GAP, WALL_GAP, WALL_CLEAR,
} from "../game/sim.js";
import { botInput } from "../bot.js";

let ok = true;
const check = (name, cond) => { console.log((cond ? "PASS " : "FAIL ") + name); ok &&= !!cond; };
const WAIT = { dx: 0, dy: 0 };

// Clear the level by hand (no fruit left) so the next step builds the next level. Returns each level's state copy.
function levels(seed, upTo) {
  const s = create(seed), out = [JSON.parse(JSON.stringify(s))];
  while (s.level < upTo) {
    s.sparks = []; s.enemies = []; s.player.inv = 1000;
    step(s, WAIT);
    out.push(JSON.parse(JSON.stringify(s)));
  }
  return out;
}

// A quiet arena: one far spark, no spiders, a safe player in the centre, and our own walls.
function quiet(walls) {
  const s = create(1);
  s.sparks = [{ x: 2000, y: 2000, vx: 0, vy: 0, turn: 10000 }];
  s.enemies = [];
  s.player.inv = 10000;
  s.walls = walls;
  return s;
}

{
  const a = levels(7, 6), b = levels(7, 6), c = levels(8, 6);
  check("level 1 has no walls, so the start stays easy", a[0].walls.length === 0 && wallCount(1) === 0);
  check("walls appear from level 2 and grow by one per level up to the cap",
    wallCount(2) === 1 && wallCount(3) === 2 && wallCount(9) === MAX_WALLS && a.slice(1).every((l) => l.walls.length >= 1 && l.walls.length <= wallCount(l.level)));
  check("the same seed always builds the same walls", JSON.stringify(a.map((l) => l.walls)) === JSON.stringify(b.map((l) => l.walls)));
  check("a different seed builds different walls", JSON.stringify(a.map((l) => l.walls)) !== JSON.stringify(c.map((l) => l.walls)));
}
{
  let ints = true, edges = true, apart = true, clear = true, fruitFree = true, total = 0;
  for (let seed = 1; seed <= 40; seed++) {
    for (const l of levels(seed, 6)) {
      total += l.walls.length;
      l.walls.forEach((w, i) => {
        if (![w.x, w.y, w.hw, w.hh].every(Number.isInteger)) ints = false;
        if (w.x - w.hw < WALL_EDGE_GAP || w.x + w.hw > W - WALL_EDGE_GAP || w.y - w.hh < WALL_EDGE_GAP || w.y + w.hh > H - WALL_EDGE_GAP) edges = false;
        if (touchesWall({ x: W / 2, y: H / 2 }, WALL_CLEAR, w) || touchesWall(l.player, PLAYER_R, w)) clear = false;
        l.walls.forEach((o, j) => {
          if (j > i && Math.abs(w.x - o.x) < w.hw + o.hw + WALL_GAP && Math.abs(w.y - o.y) < w.hh + o.hh + WALL_GAP) apart = false;
        });
        if (l.sparks.some((k) => touchesWall(k, SPARK_R, w))) fruitFree = false;
      });
    }
  }
  check("walls show up in play", total > 100);
  check("wall positions and sizes are integers", ints);
  check("walls keep a gap from the arena edge", edges);
  check("walls keep a gap from each other", apart);
  check("walls never cover the centre or the player", clear);
  check("no fruit starts inside a wall", fruitFree);
}
{
  // a path past the walls always exists: every free spot for the player is connected,
  // and every fruit can be touched from that connected area
  const STEP = 400, nx = Math.floor((W - 2 * PLAYER_R) / STEP) + 1, ny = Math.floor((H - 2 * PLAYER_R) / STEP) + 1;
  let connected = true, reachable = true;
  for (let seed = 1; seed <= 25; seed++) {
    for (const l of levels(seed, 6).slice(1)) {
      const at = (i, j) => ({ x: PLAYER_R + i * STEP, y: PLAYER_R + j * STEP });
      const free = (i, j) => !l.walls.some((w) => touchesWall(at(i, j), PLAYER_R, w));
      const seen = new Uint8Array(nx * ny);
      const si = Math.round((W / 2 - PLAYER_R) / STEP), sj = Math.round((H / 2 - PLAYER_R) / STEP);
      const queue = [[si, sj]]; seen[sj * nx + si] = 1;
      while (queue.length) {
        const [i, j] = queue.pop();
        for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
          if (a < 0 || b < 0 || a >= nx || b >= ny || seen[b * nx + a] || !free(a, b)) continue;
          seen[b * nx + a] = 1; queue.push([a, b]);
        }
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (free(i, j) && !seen[j * nx + i]) connected = false;
      const r = PLAYER_R + SPARK_R;
      for (const k of l.sparks) {
        let hit = false;
        for (let j = 0; j < ny && !hit; j++) for (let i = 0; i < nx && !hit; i++) {
          const c = at(i, j);
          if (seen[j * nx + i] && (c.x - k.x) ** 2 + (c.y - k.y) ** 2 <= r * r) hit = true;
        }
        if (!hit) reachable = false;
      }
    }
  }
  check("there is always a way around the walls (all open space is connected)", connected);
  check("every fruit can be reached past the walls", reachable);
}
{
  // a tall wall just right of the player
  const w = { x: 32000 + PLAYER_R + 600 + 2000, y: 18000, hw: 600, hh: 4000 };
  const s = quiet([w]);
  let inside = false;
  for (let i = 0; i < 30; i++) { step(s, { dx: 1, dy: 0 }); if (touchesWall(s.player, PLAYER_R, w)) inside = true; }
  check("the player cannot walk through a wall", !inside && s.player.x < w.x - w.hw);
  const x = s.player.x;
  step(s, { dx: 0, dy: 1 });
  check("blocked on one side, the player can still move along the wall", s.player.y === 18000 + PLAYER_SPEED && s.player.x === x);
  const y = s.player.y;
  step(s, { dx: 1, dy: 1 });
  check("pushing diagonally into a wall slides along it", s.player.x === x && s.player.y > y);
  s.player.x = 20000; s.player.y = 18000;
  step(s, { dx: 1, dy: 0 });
  check("away from walls the player moves at normal speed", s.player.x === 20000 + PLAYER_SPEED);
}
{
  const w = { x: 20000, y: 10000, hw: 600, hh: 3000 };
  const s = quiet([w]);
  s.player.x = 50000;
  s.enemies = [{ x: 12000, y: 10000, vx: 200, vy: 0 }];
  let inside = false;
  for (let i = 0; i < 100; i++) { step(s, WAIT); if (touchesWall(s.enemies[0], ENEMY_R, w)) inside = true; }
  check("a spider bounces off a wall and never gets inside", !inside && s.enemies[0].vx === -200);
  s.sparks = [{ x: 15000, y: 10000, vx: 100, vy: 0, turn: 10000 }];
  let sparkInside = false;
  for (let i = 0; i < 100; i++) { step(s, WAIT); if (s.sparks[0] && touchesWall(s.sparks[0], SPARK_R, w)) sparkInside = true; }
  check("a fruit bounces off a wall and never gets inside", !sparkInside);
}
{
  // the bot walks around a wall standing between it and the last fruit
  const w = { x: 40000, y: 18000, hw: 600, hh: 6000 };
  const s = quiet([w]);
  s.sparks = [{ x: 46000, y: 18000, vx: 0, vy: 0, turn: 100000 }];
  for (let i = 0; i < 900 && s.level === 1; i++) { s.sparks.forEach((k) => { k.vx = 0; k.vy = 0; k.turn = 100000; }); step(s, botInput(s)); }
  check("the bot finds its way around a wall to a fruit behind it", s.level === 2);
}
{
  const play = () => {
    const s = create(4);
    for (let i = 0; i < 1500; i++) {
      if (i % 300 === 0) s.sparks = []; // jump levels so walls are in play
      step(s, { dx: (i >> 4) % 3 - 1, dy: (i >> 5) % 3 - 1 });
    }
    return hash(s);
  };
  check("same seed and same inputs give the same game with walls", play() === play());
}
process.exit(ok ? 0 : 1);
