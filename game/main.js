// Wires the rules, the drawing, the keyboard and the platform together. Fixed time step: TICK_RATE steps per second.
import { create, step, reachedMilestones, TICK_RATE } from "./sim.js";
import { draw } from "./render.js";
import { sessionStarted, milestoneReached, sessionEnded } from "./platform.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const keys = new Set();
let bombPressed = false; // one bomb per key press, used up by the next step
let dashPressed = false; // one dash per Shift press, used up by the next step
addEventListener("keydown", (e) => {
  keys.add(e.key);
  if (e.key.startsWith("Arrow") || e.key === " ") e.preventDefault();
  if ((e.key === " " || e.key === "b" || e.key === "B") && !e.repeat) bombPressed = true;
  if (e.key === "Shift" && !e.repeat) dashPressed = true;
  if (e.key === "Enter" && state.over) start();
});
addEventListener("keyup", (e) => keys.delete(e.key));
addEventListener("blur", () => keys.clear());

const input = () => {
  const bomb = bombPressed;
  bombPressed = false;
  const dash = dashPressed;
  dashPressed = false;
  return {
    dx: (keys.has("ArrowRight") || keys.has("d") ? 1 : 0) - (keys.has("ArrowLeft") || keys.has("a") ? 1 : 0),
    dy: (keys.has("ArrowDown") || keys.has("s") ? 1 : 0) - (keys.has("ArrowUp") || keys.has("w") ? 1 : 0),
    bomb,
    dash,
  };
};

let state, reported, ended, last, acc;
function start() {
  // The seed may come from outside the rules (the URL or the clock); the rules themselves stay deterministic.
  const seed = Number(new URLSearchParams(location.search).get("seed")) || (Date.now() % 2147483647);
  state = create(seed);
  reported = new Set(); ended = false; last = performance.now(); acc = 0;
  sessionStarted(seed);
}

const dt = 1000 / TICK_RATE;
function frame(now) {
  acc += Math.min(now - last, 250); last = now;
  while (acc >= dt) {
    step(state, input());
    acc -= dt;
    for (const id of reachedMilestones(state)) if (!reported.has(id)) { reported.add(id); milestoneReached(id, state.tick); }
    if (state.over && !ended) { ended = true; sessionEnded(state.score, state.tick); }
  }
  draw(ctx, state);
  requestAnimationFrame(frame);
}

start();
requestAnimationFrame(frame);
