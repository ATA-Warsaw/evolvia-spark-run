// Draws the state on a canvas. Reads the state, never changes it.
import { W, H, PLAYER_R, SPARK_R, ENEMY_R, BOMB_RADIUS, BLAST_TICKS, DASH_COOLDOWN } from "./sim.js";

const K = 100; // milli-pixels per pixel

export function draw(ctx, s) {
  ctx.fillStyle = "#101826";
  ctx.fillRect(0, 0, W / K, H / K);

  // faint grid
  ctx.strokeStyle = "rgba(255,255,255,0.04)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= W / K; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H / K); ctx.stroke(); }
  for (let y = 0; y <= H / K; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W / K, y); ctx.stroke(); }

  for (const k of s.sparks) {
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(k.x / K, k.y / K, SPARK_R / K, 0, Math.PI * 2); ctx.fill();
  }
  for (const e of s.enemies) {
    ctx.fillStyle = "#ef476f";
    ctx.beginPath(); ctx.arc(e.x / K, e.y / K, ENEMY_R / K, 0, Math.PI * 2); ctx.fill();
  }
  if (s.bomb) drawBomb(ctx, s.bomb);
  if (s.blast) drawBlast(ctx, s.blast);
  const p = s.player;
  const blink = p.inv > 0 && Math.floor(p.inv / 5) % 2 === 0;
  ctx.fillStyle = blink ? "rgba(6,214,160,0.35)" : "#06d6a0";
  ctx.beginPath(); ctx.arc(p.x / K, p.y / K, PLAYER_R / K, 0, Math.PI * 2); ctx.fill();
  drawDash(ctx, p);

  ctx.fillStyle = "#e6edf3";
  ctx.font = "14px system-ui, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText(`Level ${s.level}   Score ${s.score}   Lives ${"♥".repeat(Math.max(0, s.lives))}`, 10, 8);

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

// A round cartoon bomb with a fuse; the fuse spark blinks faster as the countdown runs out.
function drawBomb(ctx, b) {
  const x = b.x / K, y = b.y / K;
  const period = b.t > 30 ? 8 : b.t > 15 ? 4 : 2;
  const lit = Math.floor(b.t / period) % 2 === 0;
  // danger zone: step outside this ring before the fuse runs out
  ctx.strokeStyle = lit ? "rgba(255,140,60,0.6)" : "rgba(255,140,60,0.25)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, BOMB_RADIUS / K, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = lit ? "#5a5a6e" : "#2b2b36";
  ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath(); ctx.arc(x - 2.5, y - 2.5, 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#c9a26b"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 4, y - 5); ctx.quadraticCurveTo(x + 8, y - 11, x + 11, y - 9); ctx.stroke();
  if (lit) {
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(x + 11, y - 9, 3, 0, Math.PI * 2); ctx.fill();
  }
}

// Dash: fading ghost circles behind the player while dashing, and a small bar under the player
// that refills as the dash cooldown recovers.
function drawDash(ctx, p) {
  const x = p.x / K, y = p.y / K, r = PLAYER_R / K;
  if (p.dash > 0) {
    for (let i = 1; i <= 3; i++) {
      ctx.fillStyle = `rgba(6,214,160,${0.3 - i * 0.08})`;
      ctx.beginPath(); ctx.arc(x - (p.dvx / K) * i, y - (p.dvy / K) * i, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  const w = 24, fill = 1 - p.dashCooldown / DASH_COOLDOWN;
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.fillRect(x - w / 2, y + r + 4, w, 3);
  ctx.fillStyle = fill >= 1 ? "#7fdbff" : "rgba(127,219,255,0.6)";
  ctx.fillRect(x - w / 2, y + r + 4, w * fill, 3);
}

// A quick cartoon flash: a bright disc that fades and a ring that grows to the blast radius.
function drawBlast(ctx, b) {
  const x = b.x / K, y = b.y / K, f = b.t / BLAST_TICKS, r = BOMB_RADIUS / K;
  ctx.fillStyle = `rgba(255,209,102,${0.5 * f})`;
  ctx.beginPath(); ctx.arc(x, y, r * (1 - 0.5 * f), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255,140,60,${f})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r * (1.1 - 0.6 * f), 0, Math.PI * 2); ctx.stroke();
}
