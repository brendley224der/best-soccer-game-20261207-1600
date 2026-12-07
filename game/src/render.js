// Canvas rendering: stands and crowd, pitch markings, players, ball, HUD.
// One job: draw the match state; it never changes the state.
import {
  VIEW_W, VIEW_H, PITCH, GOAL_DEPTH, GOAL_MOUTH, HOME, AWAY,
  PLAYER_RADIUS, BALL_RADIUS, CROWD_COUNT, GOAL_BANNER_SECONDS,
} from './config.js';
import { formatClock, clamp, makeRng } from './random.js';

const GRASS_A = '#3f9e4d';
const GRASS_B = '#379146';
const LINE = 'rgba(255,255,255,0.92)';

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const crowd = makeCrowd(makeRng(seed || 777));
  return { ctx, crowd, draw };
}

function makeCrowd(rng) {
  const dots = [];
  const palette = ['#ffd23e', '#ff8a5c', '#7ec8ff', '#ffffff', '#ff5c8a', '#9dff6e', '#c9a0ff'];
  for (let i = 0; i < CROWD_COUNT; i++) {
    // Ring of stands around the pitch, denser on the long sides.
    const side = i % 4;
    let x;
    let y;
    if (side === 0) { x = PITCH.x + rng() * PITCH.w; y = 34 + rng() * 52; }
    else if (side === 1) { x = PITCH.x + rng() * PITCH.w; y = PITCH.y + PITCH.h + 14 + rng() * 40; }
    else if (side === 2) { x = 22 + rng() * 52; y = PITCH.y + rng() * PITCH.h; }
    else { x = PITCH.x + PITCH.w + 18 + rng() * 52; y = PITCH.y + rng() * PITCH.h; }
    dots.push({ x, y, color: palette[Math.floor(rng() * palette.length)], phase: rng() * Math.PI * 2, speed: 2 + rng() * 3 });
  }
  return dots;
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? GRASS_A : GRASS_B;
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = LINE;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and arcs, both ends.
  for (const left of [true, false]) {
    const bx = left ? PITCH.x : PITCH.x + PITCH.w;
    const dir = left ? 1 : -1;
    ctx.strokeRect(left ? PITCH.x : PITCH.x + PITCH.w - 168, PITCH.y + PITCH.h / 2 - 148, 168, 296);
    ctx.strokeRect(left ? PITCH.x : PITCH.x + PITCH.w - 68, PITCH.y + PITCH.h / 2 - 88, 68, 176);
    ctx.beginPath();
    ctx.arc(bx + dir * 118, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx + dir * 118, PITCH.y + PITCH.h / 2, 62, left ? -Math.PI / 3 : Math.PI - Math.PI / 3, left ? Math.PI / 3 : Math.PI + Math.PI / 3);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath();
      ctx.arc(bx, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const left of [true, false]) {
    const gx = left ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
    const top = PITCH.y + PITCH.h / 2 - GOAL_MOUTH / 2;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, top, GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (i * GOAL_DEPTH) / 5, top);
      ctx.lineTo(gx + (i * GOAL_DEPTH) / 5, top + GOAL_MOUTH);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, top + (i * GOAL_MOUTH) / 8);
      ctx.lineTo(gx + GOAL_DEPTH, top + (i * GOAL_MOUTH) / 8);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(left ? PITCH.x : PITCH.x + PITCH.w, top);
    ctx.lineTo(gx, top);
    ctx.lineTo(gx, top + GOAL_MOUTH);
    ctx.lineTo(left ? PITCH.x : PITCH.x + PITCH.w, top + GOAL_MOUTH);
    ctx.stroke();
  }
}

function drawCrowd(ctx, crowd, time, excite) {
  for (const dot of crowd) {
    const jump = excite > 0 ? Math.abs(Math.sin(time * dot.speed + dot.phase)) * 9 * excite : Math.sin(time * 1.4 + dot.phase) * 1.2;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, player, isControlled, time) {
  const team = player.team === 'home' ? HOME : AWAY;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 6 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: shirt circle with trim ring, head dot, number.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 0.5);
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS - 2), player.y + Math.sin(player.facing) * (PLAYER_RADIUS - 2));
  ctx.lineTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS + 5), player.y + Math.sin(player.facing) * (PLAYER_RADIUS + 5));
  ctx.stroke();
  // Stamina bar under sprinting players.
  if (player.sprinting || player.stamina < 99) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(player.x - 13, player.y + PLAYER_RADIUS + 4, 26, 4);
    ctx.fillStyle = player.stamina > 30 ? '#7dff8a' : '#ff5c5c';
    ctx.fillRect(player.x - 13, player.y + PLAYER_RADIUS + 4, 26 * (player.stamina / 100), 4);
  }
}

function drawBall(ctx, ball) {
  const lift = ball.z || 0;
  const scale = 1 + lift / 260;
  // Shadow stays on the grass; the ball rises above it.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + BALL_RADIUS, BALL_RADIUS * (1.1 - Math.min(0.4, lift / 600)), 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - lift * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_RADIUS * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Classic pentagon patches so the ball reads at speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_RADIUS * scale * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(ball.x - BALL_RADIUS * scale, by - 1, 3, 2);
  ctx.fillRect(ball.x + BALL_RADIUS * scale - 3, by - 1, 3, 2);
  ctx.fillRect(ball.x - 1, by - BALL_RADIUS * scale, 2, 3);
  ctx.fillRect(ball.x - 1, by + BALL_RADIUS * scale - 3, 2, 3);
}

function drawScoreboard(ctx, match) {
  const w = 460;
  const h = 54;
  const x = (VIEW_W - w) / 2;
  const y = 8;
  ctx.fillStyle = 'rgba(10,16,32,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Home side.
  ctx.fillStyle = HOME.shirt;
  ctx.fillRect(x + 10, y + 12, 16, 16);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('VAL', x + 32, y + 21);
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${match.scoreHome} - ${match.scoreAway}`, x + w / 2, y + 22);
  // Away side.
  ctx.fillStyle = AWAY.shirt;
  ctx.fillRect(x + w - 26, y + 12, 16, 16);
  ctx.textAlign = 'right';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('HAR', x + w - 32, y + 21);
  // Clock and half.
  const halfLabel = match.phase === 'fulltime' ? 'FT' : match.half === 1 ? '1st HALF' : '2nd HALF';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${formatClock(match.clock)}  ·  ${halfLabel}`, x + w / 2, y + 44);
  // Team names under the board.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Valley Strikers', x + 10, y + h - 4);
  ctx.textAlign = 'right';
  ctx.fillText('Harbor Rovers', x + w - 10, y + h - 4);
}

function drawHud(ctx, match, input) {
  // Bottom hint bar.
  ctx.fillStyle = 'rgba(10,16,32,0.8)';
  roundRect(ctx, 96, VIEW_H - 34, VIEW_W - 192, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const hint = match.phase === 'play'
    ? 'WASD / Arrows — move   ·   Click / X — pass   ·   Hold SPACE or right mouse — charge shot, release to shoot   ·   SHIFT — sprint   ·   M — mute'
    : match.phase === 'fulltime'
      ? 'Press R to play again   ·   Press T for the title screen'
      : match.phase === 'goal'
        ? 'GOAL! The crowd is on its feet — kick-off follows shortly'
        : 'Press ENTER or click to kick off';
  ctx.fillText(hint, VIEW_W / 2, VIEW_H - 21);
  // Shot charge meter above the controlled player.
  if (match.charging && match.controlled) {
    const p = match.controlled;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(p.x - 26, p.y - PLAYER_RADIUS - 18, 52, 7);
    const grad = match.shotCharge > 0.66 ? '#ff5c5c' : match.shotCharge > 0.33 ? '#ffd23e' : '#7dff8a';
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - 26, p.y - PLAYER_RADIUS - 18, 52 * match.shotCharge, 7);
  }
  // Match feed (last events) bottom-left, above the hint bar.
  ctx.textAlign = 'left';
  ctx.font = '12px sans-serif';
  match.events.slice(0, 3).forEach((ev, i) => {
    ctx.fillStyle = `rgba(10,16,32,${0.75 - i * 0.18})`;
    const text = `${formatClock(ev.time)}  ${ev.text}`;
    const w = ctx.measureText(text).width + 16;
    roundRect(ctx, 12, VIEW_H - 66 - i * 22, w, 18, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillText(text, 20, VIEW_H - 57 - i * 22);
  });
}

function drawGoalBanner(ctx, match) {
  const team = match.goalTeam === 'home' ? HOME : AWAY;
  const t = GOAL_BANNER_SECONDS - match.phaseTimer;
  const pop = t < 0.25 ? t / 0.25 : 1;
  ctx.save();
  ctx.translate(VIEW_W / 2, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(10,16,32,0.85)';
  roundRect(ctx, -260, -58, 520, 116, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -12);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`${team.name}  ${match.scoreHome} - ${match.scoreAway}`, 0, 34);
  ctx.restore();
}

function drawTitle(ctx, match, time) {
  ctx.fillStyle = 'rgba(8,12,26,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('STRIKER VALLEY', VIEW_W / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px sans-serif';
  ctx.fillText('Five-a-side football under the valley lights', VIEW_W / 2, 248);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#ff8a7a';
  ctx.fillText('VALLEY STRIKERS', VIEW_W / 2 - 130, 310);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('vs', VIEW_W / 2, 310);
  ctx.fillStyle = '#7ec8ff';
  ctx.fillText('HARBOR ROVERS', VIEW_W / 2 + 130, 310);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#dfe6ff';
  ctx.fillText('WASD / Arrows to move  ·  Click or X to pass  ·  Hold SPACE to charge a shot  ·  SHIFT to sprint', VIEW_W / 2, 380);
  ctx.fillText('You control the ringed Striker — the game switches to whoever is nearest the ball.', VIEW_W / 2, 408);
  ctx.fillText('First to the final whistle wins. 3-minute match, two halves.', VIEW_W / 2, 436);
  const blink = 0.55 + 0.45 * Math.sin(time * 4);
  ctx.fillStyle = `rgba(255,210,62,${blink})`;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('Press ENTER or click to kick off', VIEW_W / 2, 510);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '13px sans-serif';
  ctx.fillText('An original game — no real club, player or stadium is copied.', VIEW_W / 2, 560);
}

function drawHalfTime(ctx, match) {
  ctx.fillStyle = 'rgba(8,12,26,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('HALF-TIME', VIEW_W / 2, 300);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`Valley Strikers ${match.scoreHome} - ${match.scoreAway} Harbor Rovers`, VIEW_W / 2, 360);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#dfe6ff';
  ctx.fillText('Second half kicks off shortly — the Rovers start with the ball.', VIEW_W / 2, 410);
}

function drawFullTime(ctx, match) {
  ctx.fillStyle = 'rgba(8,12,26,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const winner = match.scoreHome > match.scoreAway ? 'home' : match.scoreAway > match.scoreHome ? 'away' : 'draw';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 60px sans-serif';
  ctx.fillText('FULL-TIME', VIEW_W / 2, 200);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`Valley Strikers ${match.scoreHome} - ${match.scoreAway} Harbor Rovers`, VIEW_W / 2, 270);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = winner === 'home' ? '#ff8a7a' : winner === 'away' ? '#7ec8ff' : '#ffffff';
  ctx.fillText(
    winner === 'home' ? 'The Valley Strikers take the derby!'
      : winner === 'away' ? 'The Harbor Rovers steal it at the death!'
      : 'Honours even — a derby draw!',
    VIEW_W / 2, 322,
  );
  ctx.fillStyle = '#dfe6ff';
  ctx.font = '17px sans-serif';
  ctx.fillText(`Shots: Valley ${match.stats.homeShots} - ${match.stats.awayShots} Harbor   ·   Passes: Valley ${match.stats.homePasses} - ${match.stats.awayPasses} Harbor`, VIEW_W / 2, 372);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Press R to play again  ·  Press T for the title screen', VIEW_W / 2, 440);
}

function drawConfetti(ctx, confetti) {
  for (const c of confetti) {
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - 3, c.y - 2, 6, 4);
  }
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function draw(renderer, match, input, time) {
  const ctx = renderer.ctx;
  // Stands background.
  ctx.fillStyle = '#232a3d';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Floodlight glow corners.
  const glow = ctx.createRadialGradient(140, 60, 10, 140, 60, 260);
  glow.addColorStop(0, 'rgba(255,244,200,0.20)');
  glow.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 400, 260);
  const glow2 = ctx.createRadialGradient(VIEW_W - 140, 60, 10, VIEW_W - 140, 60, 260);
  glow2.addColorStop(0, 'rgba(255,244,200,0.20)');
  glow2.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(VIEW_W - 400, 0, 400, 260);

  drawCrowd(ctx, renderer.crowd, time, match.crowdExcite);
  drawPitch(ctx);
  drawGoals(ctx);
  // Players, away first so the home side draws on top.
  for (const p of match.away) drawPlayer(ctx, p, false, time);
  for (const p of match.home) drawPlayer(ctx, p, p === match.controlled && match.phase === 'play', time);
  drawBall(ctx, match.ball);
  drawConfetti(ctx, match.confetti);
  drawScoreboard(ctx, match);
  drawHud(ctx, match, input);

  if (match.phase === 'goal') drawGoalBanner(ctx, match);
  else if (match.phase === 'title') drawTitle(ctx, match, time);
  else if (match.phase === 'halftime') drawHalfTime(ctx, match);
  else if (match.phase === 'fulltime') drawFullTime(ctx, match);
}
