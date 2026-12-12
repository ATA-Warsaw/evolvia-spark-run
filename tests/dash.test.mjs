// Rule tests for the dash. Plain node script: prints PASS/FAIL per check, exits 1 on any failure.
import { create, step, hash, START_LIVES, DASH_TICKS, DASH_SPEED, DASH_GRACE, DASH_COOLDOWN } from "../game/sim.js";

let ok = true;
const check = (name, cond) => { console.log((cond ? "PASS " : "FAIL ") + name); ok &&= !!cond; };
const DASH = { dx: 0, dy: 0, dash: true }, WAIT = { dx: 0, dy: 0 };

// A quiet arena: one far spark so the level does not change, no drifters, not invulnerable.
function quiet(seed = 1) {
  const s = create(seed);
  s.sparks = [{ x: 2000, y: 2000 }];
  s.enemies = [];
  s.player.inv = 0;
  return s;
}

{
  const s = quiet();
  const { x, y } = s.player;
  step(s, { dx: 0, dy: 1, dash: true });
  check("the dash is a burst over several ticks, not a teleport", s.player.dash === DASH_TICKS - 1 && s.player.y === y + DASH_SPEED);
  for (let i = 0; i < DASH_TICKS - 1; i++) step(s, WAIT);
  check("dash moves the player forward by the dash distance", s.player.y === y + DASH_TICKS * DASH_SPEED && s.player.x === x && s.player.dash === 0);
  check("dash keeps positions as integers", Number.isInteger(s.player.x) && Number.isInteger(s.player.y));
  step(s, WAIT);
  check("after the dash the player stops", s.player.y === y + DASH_TICKS * DASH_SPEED);
}
{
  const s = quiet();
  const x = s.player.x;
  step(s, { dx: -1, dy: 0 });
  for (let i = 0; i < DASH_TICKS; i++) step(s, i === 0 ? DASH : WAIT);
  check("standing still, the dash goes the way the player faces", s.player.x === x - 320 - DASH_TICKS * DASH_SPEED);
}
{
  const s = quiet();
  // keep a drifter sitting on the player every tick
  const stick = () => { s.enemies = [{ x: s.player.x, y: s.player.y, vx: 0, vy: 0 }]; };
  for (let i = 0; i < DASH_TICKS + DASH_GRACE; i++) { stick(); step(s, i === 0 ? DASH : WAIT); }
  check("no damage from a drifter during the dash and its short grace time", s.lives === START_LIVES);
  stick(); step(s, WAIT);
  check("a drifter hurts again once the safe window ends", s.lives === START_LIVES - 1);
}
{
  const s = quiet();
  s.bomb = { x: s.player.x, y: s.player.y, t: 3 };
  step(s, DASH); step(s, WAIT); step(s, WAIT);
  check("no damage from a bomb blast while dashing", s.bomb === null && s.blast !== null && s.lives === START_LIVES);
  for (let i = 0; i < DASH_TICKS + DASH_GRACE; i++) step(s, WAIT);
  s.bomb = { x: s.player.x, y: s.player.y, t: 1 };
  step(s, WAIT);
  check("a bomb blast hurts again after the safe window", s.lives === START_LIVES - 1);
}
{
  const s = quiet();
  const x = s.player.x;
  step(s, DASH);
  check("a dash starts the 3-second cooldown", s.player.dashCooldown === DASH_COOLDOWN && DASH_COOLDOWN === 90);
  for (let i = 0; i < DASH_COOLDOWN - 1; i++) step(s, DASH);
  check("pressing dash during the cooldown does nothing", s.player.x === x + DASH_TICKS * DASH_SPEED && s.player.dash === 0);
  step(s, DASH);
  check("after the cooldown the dash works again", s.player.dash === DASH_TICKS - 1 && s.player.x === x + (DASH_TICKS + 1) * DASH_SPEED);
}
{
  const play = () => {
    const s = create(7);
    for (let i = 0; i < 600; i++) step(s, { dx: (i >> 5) % 3 - 1, dy: (i >> 6) % 3 - 1, bomb: i % 37 === 0, dash: i % 23 === 0 });
    return hash(s);
  };
  check("same seed and same inputs (with dashes) give the same game", play() === play());
}
process.exit(ok ? 0 : 1);
