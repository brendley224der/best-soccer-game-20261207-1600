// Team AI: formation holding, pressing, dribbling and goalkeeping.
// One job: decide where each non-controlled player runs and when it kicks.
import { PITCH, GOAL_MOUTH, PASS_SPEED, SHOT_BASE_SPEED, KICK_RANGE } from './config.js';
import { clamp, dist, angleTo } from './random.js';

// Where a player should stand when its team does not have the ball: its
// formation anchor, shifted toward the ball so the shape stays compact.
export function holdingSpot(player, ball, attackRight) {
  const shiftX = (ball.x - (PITCH.x + PITCH.w / 2)) * 0.28;
  const shiftY = (ball.y - (PITCH.y + PITCH.h / 2)) * 0.22;
  let x = player.homeX + shiftX;
  let y = player.homeY + shiftY;
  if (player.role === 'GK') {
    // Goalkeepers stay on their line and track the ball's height.
    const lineX = attackRight ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
    x = lineX;
    y = clamp(PITCH.y + PITCH.h / 2 + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.45, PITCH.y + PITCH.h / 2 - 70, PITCH.y + PITCH.h / 2 + 70);
  }
  return { x, y };
}

// Steer toward a point; returns a unit-ish move vector.
export function steerToward(player, tx, ty, urgency) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return { x: 0, y: 0 };
  const s = Math.min(1, urgency || 1);
  return { x: (dx / d) * s, y: (dy / d) * s };
}

// The closest player of a team to the ball.
export function closestToBall(players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { player: best, dist: bestD };
}

// Pick the best pass target: a teammate ahead of the passer, in space.
export function pickPassTarget(passer, teammates, opponents) {
  let best = null;
  let bestScore = -Infinity;
  const attackX = passer.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  for (const mate of teammates) {
    if (mate === passer) continue;
    const forward = passer.team === 'home'
      ? mate.x - passer.x
      : passer.x - mate.x;
    const d = dist(passer.x, passer.y, mate.x, mate.y);
    if (d < 40 || d > 520) continue;
    let nearestFoe = Infinity;
    for (const foe of opponents) nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
    const score = forward * 0.6 + nearestFoe * 1.4 - d * 0.25;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

// Should this player shoot? Close to goal, with a lane.
export function shouldShoot(player, ball) {
  const goalX = player.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;
  const d = dist(player.x, player.y, goalX, goalY);
  if (d > 300) return false;
  // A lane counts when no opponent stands between player and goal.
  const aim = angleTo(player.x, player.y, goalX, goalY);
  return true;
}

// Shoot at the far corner from the goalkeeper.
export function shootTarget(player, keeper, rng) {
  const goalX = player.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  const farSide = keeper.y < cy ? 1 : -1;
  const spread = GOAL_MOUTH / 2 - 14;
  return {
    x: goalX,
    y: cy + farSide * spread * (0.55 + (rng ? rng() * 0.4 : 0.2)),
  };
}

// Dribble direction: toward the goal, steering around the nearest opponent.
export function dribbleDirection(player, opponents) {
  const goalX = player.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;
  let ax = goalX - player.x;
  let ay = goalY - player.y;
  const len = Math.hypot(ax, ay) || 1;
  ax /= len;
  ay /= len;
  for (const foe of opponents) {
    const d = dist(player.x, player.y, foe.x, foe.y);
    if (d < 70) {
      // Veer away from the nearest presser.
      const push = (70 - d) / 70;
      ax += ((player.x - foe.x) / (d || 1)) * push * 1.2;
      ay += ((player.y - foe.y) / (d || 1)) * push * 1.2;
    }
  }
  const n = Math.hypot(ax, ay) || 1;
  return { x: ax / n, y: ay / n };
}

export { PASS_SPEED, SHOT_BASE_SPEED, KICK_RANGE };
