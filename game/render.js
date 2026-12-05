// Draws the state on a canvas. Reads the state, never changes it.
import { W, H, PLAYER_R, SPARK_R, ENEMY_R, BOMB_RADIUS, BOMB_R, BLAST_TICKS, maxBombs, BARRIER_TICKS } from "./sim.js";

const K = 100; // milli-pixels per pixel

// A sphere-like fill: light near the top-left, dark at the edge.
// Falls back to the dark colour if the context cannot make gradients.
function sphere(ctx, x, y, r, light, mid, dark) {
  const g = ctx.createRadialGradient(x - 0.35 * r, y - 0.4 * r, 0.1 * r, x, y, r);
  if (!g) return dark;
  g.addColorStop(0, light); g.addColorStop(0.5, mid); g.addColorStop(1, dark);
  return g;
}

// A soft oval shadow on the floor under a character of radius r.
function shadow(ctx, x, y, r) {
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(x, y + 0.85 * r, 0.8 * r, 0.25 * r, 0, 0, Math.PI * 2); ctx.fill();
}

// The player: a glowing teal orb with big eyes and a little spark on top.
// Same radius as the hitbox; tick only makes the spark twinkle.
export function drawPlayer(ctx, x, y, r, tick = 0, faded = false) {
  ctx.save();
  if (faded) ctx.globalAlpha = 0.35;
  shadow(ctx, x, y, r);
  // soft teal aura so the player stands out
  ctx.fillStyle = "rgba(6,214,160,0.18)";
  ctx.beginPath(); ctx.arc(x, y, r * 1.35, 0, Math.PI * 2); ctx.fill();
  // shaded body and a shiny highlight
  ctx.fillStyle = sphere(ctx, x, y, r, "#b8ffe9", "#06d6a0", "#03664d");
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath(); ctx.ellipse(x - 0.38 * r, y - 0.45 * r, 0.22 * r, 0.13 * r, -0.6, 0, Math.PI * 2); ctx.fill();
  // eyes with pupils and a tiny shine
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(x + side * 0.3 * r, y - 0.05 * r, 0.22 * r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#101826";
    ctx.beginPath(); ctx.arc(x + side * 0.3 * r, y, 0.11 * r, 0, Math.PI * 2); ctx.fill();
  }
  // the spark: a small four-point star above the head that twinkles
  const s = r * (0.32 + 0.06 * Math.sin(tick * 0.4));
  const sx = x + 0.15 * r, sy = y - r * 1.05;
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.moveTo(sx, sy - s); ctx.lineTo(sx + 0.3 * s, sy - 0.3 * s);
  ctx.lineTo(sx + s, sy); ctx.lineTo(sx + 0.3 * s, sy + 0.3 * s);
  ctx.lineTo(sx, sy + s); ctx.lineTo(sx - 0.3 * s, sy + 0.3 * s);
  ctx.lineTo(sx - s, sy); ctx.lineTo(sx - 0.3 * s, sy - 0.3 * s);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// A friendly cartoon spider that fits inside a circle of radius r around (x, y).
// tick only makes the legs wiggle a little; it never changes the game.
export function drawSpider(ctx, x, y, r, tick = 0) {
  shadow(ctx, x, y, r);
  // eight legs: four per side, bent at the knee
  ctx.strokeStyle = "#ef476f";
  ctx.lineWidth = Math.max(1, r * 0.12);
  for (let i = 0; i < 4; i++) {
    const sy = y + (-0.25 + 0.2 * i) * r;
    const wiggle = Math.sin(tick * 0.3 + i * 1.5) * 0.05 * r;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + side * 0.3 * r, sy);
      ctx.lineTo(x + side * 0.65 * r, sy - 0.2 * r);
      ctx.lineTo(x + side * 0.75 * r, sy + 0.25 * r + wiggle * side);
      ctx.stroke();
    }
  }
  // round shaded body and a smaller head, with a shine on the body
  ctx.fillStyle = sphere(ctx, x, y + 0.15 * r, 0.45 * r, "#9a6fc0", "#5a3478", "#22122f");
  ctx.beginPath(); ctx.arc(x, y + 0.15 * r, 0.45 * r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = sphere(ctx, x, y - 0.4 * r, 0.3 * r, "#9a6fc0", "#5a3478", "#22122f");
  ctx.beginPath(); ctx.arc(x, y - 0.4 * r, 0.3 * r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath(); ctx.arc(x - 0.16 * r, y + 0.0 * r, 0.1 * r, 0, Math.PI * 2); ctx.fill();
  // two small white eyes with dark pupils
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(x + side * 0.12 * r, y - 0.45 * r, 0.11 * r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#101826";
    ctx.beginPath(); ctx.arc(x + side * 0.12 * r, y - 0.43 * r, 0.05 * r, 0, Math.PI * 2); ctx.fill();
  }
}

// Which fruit a spark shows. Each spark gets a fixed fruit when it is created, so it keeps
// the same fruit while it moves, and choosing never touches the game state.
// Older states without a fruit fall back to picking one from the position.
export const FRUITS = ["apple", "orange", "cherry"];
export function fruitFor(k) {
  if (Number.isInteger(k.fruit)) return FRUITS[Math.abs(k.fruit) % FRUITS.length];
  return FRUITS[Math.abs(Math.floor(k.x / 100) * 7 + Math.floor(k.y / 100) * 13) % FRUITS.length];
}

// A shiny fruit that fits inside a circle of radius r around (x, y), like the old spark.
export function drawFruit(ctx, x, y, r, kind) {
  shadow(ctx, x, y, r);
  const ball = (bx, by, br, light, mid, dark) => {
    ctx.fillStyle = sphere(ctx, bx, by, br, light, mid, dark);
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath(); ctx.ellipse(bx - 0.35 * br, by - 0.4 * br, 0.25 * br, 0.14 * br, -0.6, 0, Math.PI * 2); ctx.fill();
  };
  if (kind === "cherry") {
    // two small cherries hanging from green stems
    ctx.strokeStyle = "#3a7d2c"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 0.45 * r, y + 0.1 * r); ctx.quadraticCurveTo(x - 0.1 * r, y - 0.6 * r, x + 0.2 * r, y - r); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 0.45 * r, y + 0.2 * r); ctx.quadraticCurveTo(x + 0.3 * r, y - 0.5 * r, x + 0.2 * r, y - r); ctx.stroke();
    ball(x - 0.45 * r, y + 0.35 * r, 0.55 * r, "#ff9aa8", "#e0122f", "#6b0012");
    ball(x + 0.45 * r, y + 0.45 * r, 0.55 * r, "#ff9aa8", "#e0122f", "#6b0012");
    return;
  }
  if (kind === "orange") {
    ball(x, y, r, "#ffe0a3", "#ff9a1f", "#a54b00");
    ctx.fillStyle = "rgba(255,240,200,0.8)"; // the little dimple on top
    ctx.beginPath(); ctx.arc(x, y - 0.75 * r, 0.12 * r, 0, Math.PI * 2); ctx.fill();
    return;
  }
  // apple: red body, brown stem and a green leaf
  ball(x, y, r, "#ffb3a8", "#e63946", "#7a0f18");
  ctx.strokeStyle = "#6b4226"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x, y - 0.8 * r); ctx.lineTo(x + 0.1 * r, y - 1.25 * r); ctx.stroke();
  ctx.fillStyle = "#4caf50";
  ctx.beginPath(); ctx.ellipse(x + 0.35 * r, y - 1.05 * r, 0.3 * r, 0.14 * r, -0.5, 0, Math.PI * 2); ctx.fill();
}

export function draw(ctx, s) {
  ctx.fillStyle = "#101826";
  ctx.fillRect(0, 0, W / K, H / K);

  // faint grid
  ctx.strokeStyle = "rgba(255,255,255,0.04)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= W / K; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H / K); ctx.stroke(); }
  for (let y = 0; y <= H / K; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W / K, y); ctx.stroke(); }

  for (const w of s.walls || []) drawWall(ctx, w);
  for (const b of s.barriers || []) drawBarrier(ctx, b, s.tick);
  for (const k of s.sparks) drawFruit(ctx, k.x / K, k.y / K, SPARK_R / K, fruitFor(k));
  for (const e of s.enemies) drawSpider(ctx, e.x / K, e.y / K, ENEMY_R / K, s.tick);
  for (const b of s.bombs) drawBomb(ctx, b);
  for (const b of s.blasts) drawBlast(ctx, b);
  const p = s.player;
  if (p.boost > 0) {
    // spark combo: a golden glow and a short "COMBO!" pop above the player
    ctx.fillStyle = "rgba(255,209,102,0.35)";
    ctx.beginPath(); ctx.arc(p.x / K, p.y / K, (PLAYER_R / K) * 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("COMBO!", p.x / K, p.y / K - PLAYER_R / K - 6);
    ctx.textAlign = "left";
  }
  const pulse = 0.5 + 0.5 * Math.sin(s.tick * 0.6); // 0..1, look only
  if (s.danger) {
    // incoming danger: a pulsing red halo behind the player
    ctx.fillStyle = `rgba(255,40,60,${0.25 + 0.3 * pulse})`;
    ctx.beginPath(); ctx.arc(p.x / K, p.y / K, (PLAYER_R / K) * (1.6 + 0.5 * pulse), 0, Math.PI * 2); ctx.fill();
  }
  const blink = p.inv > 0 && Math.floor(p.inv / 5) % 2 === 0;
  drawPlayer(ctx, p.x / K, p.y / K, PLAYER_R / K, s.tick, blink);
  if (s.danger) drawSOS(ctx, p.x / K, p.y / K - PLAYER_R / K - 14);

  ctx.fillStyle = "#e6edf3";
  ctx.font = "14px system-ui, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText(`Level ${s.level}   Score ${s.score}   Lives ${"♥".repeat(Math.max(0, s.lives))}   Bombs ${s.bombs.length}/${maxBombs(s)}   Barriers ${s.barriersLeft ?? 0}`, 10, 8);

  if (s.lifeCue > 0) {
    // all spiders cleared: a short "+1 LIFE" pop in the middle of the arena
    ctx.fillStyle = "#06d6a0";
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("+1 LIFE", W / K / 2, 40);
    ctx.textAlign = "left";
  }

  if (s.over) {
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, 0, W / K, H / K);
    ctx.fillStyle = "#e6edf3";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Game over", W / K / 2, H / K / 2 - 24);
    ctx.font = "16px system-ui, sans-serif";
    ctx.fillText(`Level ${s.level} · Score ${s.score} · press Enter to play again`, W / K / 2, H / K / 2 + 14);
    ctx.textAlign = "left";
  }
}

// A small red "SOS" tag centred at (x, y), shown while a spider is about to hit the player.
function drawSOS(ctx, x, y) {
  ctx.fillStyle = "#e0122f";
  ctx.fillRect(x - 15, y - 7, 30, 14);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SOS", x, y + 1);
  ctx.textAlign = "left";
}

// A round cartoon bomb with a fuse; the fuse spark blinks faster as the countdown runs out.
// The body is drawn at BOMB_R, the same size spiders bounce off; the fuse scales with it.
function drawBomb(ctx, b) {
  const x = b.x / K, y = b.y / K, r = BOMB_R / K, u = r / 7; // u: 1 at the old 7 px size
  const period = b.t > 30 ? 8 : b.t > 15 ? 4 : 2;
  const lit = Math.floor(b.t / period) % 2 === 0;
  // danger zone: step outside this ring before the fuse runs out
  ctx.strokeStyle = lit ? "rgba(255,140,60,0.6)" : "rgba(255,140,60,0.25)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, BOMB_RADIUS / K, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = lit ? "#5a5a6e" : "#2b2b36";
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath(); ctx.arc(x - 2.5 * u, y - 2.5 * u, 2 * u, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#c9a26b"; ctx.lineWidth = 2 * u;
  ctx.beginPath(); ctx.moveTo(x + 4 * u, y - 5 * u); ctx.quadraticCurveTo(x + 8 * u, y - 11 * u, x + 11 * u, y - 9 * u); ctx.stroke();
  if (lit) {
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(x + 11 * u, y - 9 * u, 3 * u, 0, Math.PI * 2); ctx.fill();
  }
}

// A wall: a solid block of warm stone bricks with a dark outline, so it reads as "can't pass".
function drawWall(ctx, w) {
  const x = (w.x - w.hw) / K, y = (w.y - w.hh) / K, ww = (2 * w.hw) / K, h = (2 * w.hh) / K;
  ctx.fillStyle = "rgba(0,0,0,0.35)"; // drop shadow
  ctx.fillRect(x + 3, y + 3, ww, h);
  ctx.fillStyle = "#a0785a";
  ctx.fillRect(x, y, ww, h);
  // brick joints: a line across the wall every 8 px, and one down the middle
  ctx.strokeStyle = "#5c3d28"; ctx.lineWidth = 1;
  const upright = h > ww, long = upright ? h : ww, short = upright ? ww : h;
  ctx.beginPath();
  for (let a = 8; a < long; a += 8) {
    if (upright) { ctx.moveTo(x, y + a); ctx.lineTo(x + ww, y + a); }
    else { ctx.moveTo(x + a, y); ctx.lineTo(x + a, y + h); }
  }
  if (upright) { ctx.moveTo(x + short / 2, y); ctx.lineTo(x + short / 2, y + h); }
  else { ctx.moveTo(x, y + short / 2); ctx.lineTo(x + ww, y + short / 2); }
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.18)"; // light top edge
  ctx.fillRect(x, y, ww, 2);
  ctx.strokeStyle = "#2b1a10"; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, ww, h);
}

// An energy barrier: a glowing cyan-blue bar that fades out during its last two seconds.
function drawBarrier(ctx, b, tick) {
  const x = (b.x - b.hw) / K, y = (b.y - b.hh) / K, w = (2 * b.hw) / K, h = (2 * b.hh) / K;
  const fade = Math.min(1, b.t / (BARRIER_TICKS / 3));
  const shimmer = 0.85 + 0.15 * Math.sin(tick * 0.5); // look only
  ctx.save();
  ctx.globalAlpha = fade * shimmer;
  ctx.fillStyle = "rgba(76,201,255,0.25)"; // soft outer glow
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.shadowColor = "#4cc9ff"; ctx.shadowBlur = 12;
  ctx.fillStyle = "#38b6ff";
  ctx.fillRect(x, y, w, h);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(220,248,255,0.9)"; // bright core
  if (w < h) ctx.fillRect(x + w / 2 - 1, y + 2, 2, h - 4); else ctx.fillRect(x + 2, y + h / 2 - 1, w - 4, 2);
  ctx.restore();
}

// A quick cartoon flash: a bright disc that fades and a ring that grows to the blast radius.
function drawBlast(ctx, b) {
  const x = b.x / K, y = b.y / K, f = b.t / BLAST_TICKS, r = BOMB_RADIUS / K;
  ctx.fillStyle = `rgba(255,209,102,${0.5 * f})`;
  ctx.beginPath(); ctx.arc(x, y, r * (1 - 0.5 * f), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255,140,60,${f})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r * (1.1 - 0.6 * f), 0, Math.PI * 2); ctx.stroke();
}
