// Ball and player physics: movement, friction, walls, posts and goals.
// One job: step the ball and the players; it knows nothing about score or AI.
import {
  PITCH, GOAL_DEPTH, GOAL_MOUTH, PLAYER_RADIUS, PLAYER_ACCEL,
  PLAYER_MAX_SPEED, PLAYER_SPRINT_MULT, PLAYER_FRICTION,
  BALL_RADIUS, BALL_FRICTION, BALL_MAX_SPEED, BALL_MIN_SPEED,
  STAMINA_MAX, STAMINA_DRAIN, STAMINA_REGEN,
} from './config.js';
import { clamp } from './random.js';

export function createBall() {
  return { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null };
}

export function createPlayer(team, role, homeX, homeY) {
  return {
    team, role, // 'GK' | 'DEF' | 'FWD'
    x: homeX, y: homeY, homeX, homeY,
    vx: 0, vy: 0,
    stamina: STAMINA_MAX,
    sprinting: false,
    hasBall: false,
    facing: team === 'home' ? 0 : Math.PI,
    number: 0,
  };
}

// Formation anchors for a 5-a-side team. attackRight flips the shape.
export function formationAnchors(attackRight) {
  const dir = attackRight ? 1 : -1;
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  return {
    GK: { x: cx - dir * (PITCH.w / 2 - 26), y: cy },
    DEF: [
      { x: cx - dir * PITCH.w * 0.30, y: cy - 110 },
      { x: cx - dir * PITCH.w * 0.30, y: cy + 110 },
    ],
    FWD: [
      { x: cx - dir * PITCH.w * 0.08, y: cy - 150 },
      { x: cx + dir * PITCH.w * 0.12, y: cy + 130 },
    ],
  };
}

export function stepPlayer(player, move, dt, sprint) {
  const wantSprint = sprint && player.stamina > 1 && (move.x !== 0 || move.y !== 0);
  player.sprinting = wantSprint;
  if (wantSprint) player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN * dt);
  else player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN * dt);

  const speed = PLAYER_MAX_SPEED * (wantSprint ? PLAYER_SPRINT_MULT : 1);
  player.vx += move.x * PLAYER_ACCEL * dt;
  player.vy += move.y * PLAYER_ACCEL * dt;
  const damp = Math.exp(-PLAYER_FRICTION * dt);
  player.vx *= damp;
  player.vy *= damp;
  const v = Math.hypot(player.vx, player.vy);
  if (v > speed) {
    player.vx = (player.vx / v) * speed;
    player.vy = (player.vy / v) * speed;
  }
  player.x = clamp(player.x + player.vx * dt, PITCH.x - GOAL_DEPTH + PLAYER_RADIUS, PITCH.x + PITCH.w + GOAL_DEPTH - PLAYER_RADIUS);
  player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.h - PLAYER_RADIUS);
  if (move.x !== 0 || move.y !== 0) player.facing = Math.atan2(move.y, move.x);
}

// Ball step. Returns 'home-goal' | 'away-goal' | 'post' | null.
export function stepBall(ball, dt) {
  const damp = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_MAX_SPEED) {
    ball.vx = (ball.vx / speed) * BALL_MAX_SPEED;
    ball.vy = (ball.vy / speed) * BALL_MAX_SPEED;
  }
  if (speed < BALL_MIN_SPEED && ball.owner === null) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // Height arc for shots: rises then falls back to the grass.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 520 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  const top = PITCH.y + PITCH.h / 2 - GOAL_MOUTH / 2;
  const bottom = PITCH.y + PITCH.h / 2 + GOAL_MOUTH / 2;
  const inMouth = ball.y > top && ball.y < bottom;

  // Goal lines: inside the mouth the ball flies in and it is a goal as soon
  // as its centre crosses the line; elsewhere it bounces off the wall.
  if (ball.x < PITCH.x + BALL_RADIUS) {
    if (inMouth) {
      if (ball.x < PITCH.x) return 'away-goal';
    } else {
      ball.x = PITCH.x + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.55;
      return postHit(ball, top, bottom);
    }
  }
  if (ball.x > PITCH.x + PITCH.w - BALL_RADIUS) {
    if (inMouth) {
      if (ball.x > PITCH.x + PITCH.w) return 'home-goal';
    } else {
      ball.x = PITCH.x + PITCH.w - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.55;
      return postHit(ball, top, bottom);
    }
  }
  // Touchlines always bounce (arcade football: play never stops for a throw-in).
  if (ball.y < PITCH.y + BALL_RADIUS) {
    ball.y = PITCH.y + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.y + PITCH.h - BALL_RADIUS) {
    ball.y = PITCH.y + PITCH.h - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

function postHit(ball, top, bottom) {
  const nearPost = Math.min(Math.abs(ball.y - top), Math.abs(ball.y - bottom));
  if (nearPost < BALL_RADIUS + 4) return 'post';
  return null;
}

// Soft body collision between two players: push them apart.
export function separatePlayers(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = PLAYER_RADIUS * 2;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
}

// A loose ball is picked up by the nearest player inside kick range.
export function nearestToBall(players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { player: best, dist: bestD };
}
