// Wires the rules, the drawing, the keyboard and the platform together. Fixed time step: TICK_RATE steps per second.
import { create, step, reachedMilestones, TICK_RATE } from "./sim.js";
import { draw } from "./render.js";
import { readInput, pressPad, releasePad } from "./input.js";
import { sessionStarted, milestoneReached, sessionEnded } from "./platform.js";
import { addScore, placeFor } from "./leaderboard.js";

// Top 5 best runs, kept in memory for this visit. highlight: the last run's row, or -1.
const board = { scores: [], highlight: -1 };

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const keys = new Set();
let bombPressed = false; // one bomb per key press, used up by the next step
let barrierPressed = false; // same for energy barriers (E key or the on-screen button)
addEventListener("keydown", (e) => {
  keys.add(e.key);
  if (e.key.startsWith("Arrow") || e.key === " ") e.preventDefault();
  if ((e.key === " " || e.key === "b" || e.key === "B") && !e.repeat) bombPressed = true;
  if ((e.key === "e" || e.key === "E") && !e.repeat) barrierPressed = true;
  if (e.key === "Enter" && state.over) start();
});
addEventListener("keyup", (e) => keys.delete(e.key));
addEventListener("blur", () => { keys.clear(); pad.clear(); for (const b of padButtons) b.classList.remove("on"); });

// On-screen D-pad: holding a button works like holding its arrow key.
const pad = new Set();
const padButtons = document.querySelectorAll("#dpad button");
for (const b of padButtons) {
  const dir = b.dataset.dir;
  const down = (e) => {
    e.preventDefault();
    b.releasePointerCapture?.(e.pointerId); // so sliding off the button counts as letting go
    pressPad(pad, dir); b.classList.add("on");
  };
  const up = () => { releasePad(pad, dir); b.classList.remove("on"); };
  b.addEventListener("pointerdown", down);
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, up);
  b.addEventListener("contextmenu", (e) => e.preventDefault());
}

document.getElementById("barrierBtn")?.addEventListener("pointerdown", (e) => { e.preventDefault(); barrierPressed = true; });

// Movement from keys and pad; a bomb or barrier press is used up by the next step.
const input = () => {
  const bomb = bombPressed, barrier = barrierPressed;
  bombPressed = false; barrierPressed = false;
  return { ...readInput(keys, pad), bomb, barrier };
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
    if (state.over && !ended) {
      ended = true; sessionEnded(state.score, state.tick);
      board.highlight = placeFor(board.scores, state.score);
      board.scores = addScore(board.scores, state.score);
    }
  }
  draw(ctx, state, board);
  requestAnimationFrame(frame);
}

start();
requestAnimationFrame(frame);
