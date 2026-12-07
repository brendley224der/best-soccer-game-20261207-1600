// Match state machine: title, kickoff, play, goal, half-time, full-time.
// One job: own the clock, the score, ball possession and restarts.
import {
  PITCH, MATCH_SECONDS, HALF_SECONDS, GOAL_BANNER_SECONDS,
  KICKOFF_FREEZE_SECONDS, HALFTIME_SECONDS, HOME, AWAY,
  PASS_SPEED, PASS_LEAD, SHOT_BASE_SPEED, SHOT_CHARGE_SPEED,
  SHOT_CHARGE_TIME, KICK_RANGE, DRIBBLE_OFFSET, BALL_RADIUS,
} from './config.js';
import { createBall, createPlayer, formationAnchors, stepBall, stepPlayer, separatePlayers, nearestToBall } from './physics.js';
import {
  holdingSpot, steerToward, closestToBall, pickPassTarget,
  shouldShoot, shootTarget, dribbleDirection,
} from './ai.js';
import { clamp, dist, angleTo, makeRng } from './random.js';

export const PHASES = ['title', 'kickoff', 'play', 'goal', 'halftime', 'fulltime'];

export function createMatch(seed) {
  const rng = makeRng(seed || 20261207);
  const homeAnchors = formationAnchors(true);
  const awayAnchors = formationAnchors(false);
  const home = [];
  const away = [];
  home.push(createPlayer('home', 'GK', homeAnchors.GK.x, homeAnchors.GK.y));
  for (const a of homeAnchors.DEF) home.push(createPlayer('home', 'DEF', a.x, a.y));
  for (const a of homeAnchors.FWD) home.push(createPlayer('home', 'FWD', a.x, a.y));
  away.push(createPlayer('away', 'GK', awayAnchors.GK.x, awayAnchors.GK.y));
  for (const a of awayAnchors.DEF) away.push(createPlayer('away', 'DEF', a.x, a.y));
  for (const a of awayAnchors.FWD) away.push(createPlayer('away', 'FWD', a.x, a.y));
  // Shirt numbers: 1 is the keeper, then 2..5 outfield in formation order.
  [...home, ...away].forEach((p, i) => { p.number = (i % 5) + 1; });

  const match = {
    phase: 'title',
    rng,
    home, away,
    ball: createBall(),
    scoreHome: 0,
    scoreAway: 0,
    clock: 0,
    half: 1,
    phaseTimer: 0,
    goalScorer: null,
    goalTeam: null,
    controlled: home[3],
    shotCharge: 0,
    charging: false,
    events: [], // {time, text} — the match feed shown under the scoreboard
    passCooldown: 0,
    aiCooldown: 0,
    crowdExcite: 0,
    confetti: [],
    lastGoalMinute: null,
    kickoffTeam: 'home',
    stats: { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0 },
  };
  resetPositions(match);
  return match;
}

export function allPlayers(match) {
  return [...match.home, ...match.away];
}

function resetPositions(match) {
  const homeAnchors = formationAnchors(true);
  const awayAnchors = formationAnchors(false);
  const place = (list, anchors) => {
    list[0].x = anchors.GK.x; list[0].y = anchors.GK.y;
    list[1].x = anchors.DEF[0].x; list[1].y = anchors.DEF[0].y;
    list[2].x = anchors.DEF[1].x; list[2].y = anchors.DEF[1].y;
    list[3].x = anchors.FWD[0].x; list[3].y = anchors.FWD[0].y;
    list[4].x = anchors.FWD[1].x; list[4].y = anchors.FWD[1].y;
    for (const p of list) { p.vx = 0; p.vy = 0; p.hasBall = false; }
  };
  place(match.home, homeAnchors);
  place(match.away, awayAnchors);
  match.ball.x = PITCH.x + PITCH.w / 2;
  match.ball.y = PITCH.y + PITCH.h / 2;
  match.ball.vx = 0; match.ball.vy = 0; match.ball.z = 0; match.ball.vz = 0;
  match.ball.owner = null;
  match.ball.lastTouch = null;
}

export function startKickoff(match, team) {
  resetPositions(match);
  match.kickoffTeam = team;
  const kickers = team === 'home' ? match.home : match.away;
  const kicker = kickers[3];
  kicker.x = PITCH.x + PITCH.w / 2 - (team === 'home' ? 26 : -26);
  kicker.y = PITCH.y + PITCH.h / 2;
  kicker.hasBall = true;
  match.ball.owner = kicker;
  match.ball.x = kicker.x;
  match.ball.y = kicker.y;
  match.phase = 'kickoff';
  match.phaseTimer = KICKOFF_FREEZE_SECONDS;
  if (team === 'home') match.controlled = kicker;
}

export function startMatch(match) {
  match.scoreHome = 0;
  match.scoreAway = 0;
  match.clock = 0;
  match.half = 1;
  match.events = [{ time: 0, text: 'Kick-off! Valley Strikers get us going.' }];
  match.stats = { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0 };
  match.lastGoalMinute = null;
  match.confetti = [];
  startKickoff(match, 'home');
}

export function logEvent(match, text) {
  match.events.unshift({ time: match.clock, text });
  if (match.events.length > 5) match.events.length = 5;
}

// Kick the ball from a player toward a point, with speed and optional lift.
export function kickBall(match, player, tx, ty, speed, lift) {
  const ball = match.ball;
  const angle = angleTo(player.x, player.y, tx, ty);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = 0;
  ball.vz = lift ? 260 + 160 * lift : 0;
  ball.owner = null;
  player.hasBall = false;
  ball.lastTouch = player;
  if (player.team === 'home') match.stats.homeShots += speed > SHOT_BASE_SPEED ? 1 : 0;
  else match.stats.awayShots += speed > SHOT_BASE_SPEED ? 1 : 0;
}

export function passBall(match, player) {
  const teammates = player.team === 'home' ? match.home : match.away;
  const opponents = player.team === 'home' ? match.away : match.home;
  const target = pickPassTarget(player, teammates, opponents);
  if (!target) return false;
  const tx = target.x + target.vx * PASS_LEAD;
  const ty = target.y + target.vy * PASS_LEAD;
  kickBall(match, player, tx, ty, PASS_SPEED, 0);
  if (player.team === 'home') match.stats.homePasses++;
  else match.stats.awayPasses++;
  return true;
}

// The human's controlled player: move, pass, charge and release a shot.
export function stepControlled(match, input, dt) {
  const p = match.controlled;
  if (!p || match.phase !== 'play') return;
  const move = input.moveVector();
  stepPlayer(p, move, dt, input.sprint);
  if (!p.hasBall) return;
  // Dribble: the ball rides just ahead of its owner.
  const ball = match.ball;
  ball.x = p.x + Math.cos(p.facing) * DRIBBLE_OFFSET;
  ball.y = p.y + Math.sin(p.facing) * DRIBBLE_OFFSET;
  ball.vx = 0; ball.vy = 0;
  if (input.consume('passPressed')) {
    passBall(match, p);
    match.audioPass();
    return;
  }
  // K (or a tap) shoots at half power toward the mouse; holding Space or the
  // right mouse button charges the shot instead.
  if (input.consume('shootPressed')) {
    const aim = input.aimPoint();
    kickBall(match, p, aim.x, aim.y, SHOT_BASE_SPEED + SHOT_CHARGE_SPEED * 0.5, 0.5);
    match.audioKick(0.5);
    return;
  }
  if (input.shootHeld) {
    match.charging = true;
    match.shotCharge = Math.min(1, match.shotCharge + dt / SHOT_CHARGE_TIME);
  } else if (match.charging) {
    match.charging = false;
    const aim = input.aimPoint();
    const power = match.shotCharge;
    match.shotCharge = 0;
    kickBall(match, p, aim.x, aim.y, SHOT_BASE_SPEED + SHOT_CHARGE_SPEED * power, power);
    match.audioKick(power);
  }
}

// One AI player: chase, hold shape, dribble, pass or shoot.
export function stepAIPlayer(match, player, dt) {
  const ball = match.ball;
  const teammates = player.team === 'home' ? match.home : match.away;
  const opponents = player.team === 'home' ? match.away : match.home;
  const attackRight = player.team === 'home';
  const goalX = attackRight ? PITCH.x + PITCH.w : PITCH.x;

  if (player.hasBall) {
    // With the ball: shoot if close, pass if pressed, else dribble upfield.
    const keeper = opponents[0];
    if (shouldShoot(player, ball)) {
      const target = shootTarget(player, keeper, match.rng);
      kickBall(match, player, target.x, target.y, SHOT_BASE_SPEED + 260, 0.8);
      match.audioKick(0.9);
      return;
    }
    const nearestFoe = closestToBall(opponents, ball);
    if (nearestFoe.dist < 46 && match.rng() < 0.5) {
      if (passBall(match, player)) { match.audioPass(); return; }
    }
    const dir = dribbleDirection(player, opponents);
    stepPlayer(player, dir, dt, false);
    ball.x = player.x + Math.cos(player.facing) * DRIBBLE_OFFSET;
    ball.y = player.y + Math.sin(player.facing) * DRIBBLE_OFFSET;
    ball.vx = 0; ball.vy = 0;
    return;
  }

  // Without the ball: the closest teammate chases; the rest hold shape.
  const chase = closestToBall(teammates, ball);
  const ballLoose = ball.owner === null;
  if (ballLoose && chase.player === player) {
    const move = steerToward(player, ball.x, ball.y, 1);
    stepPlayer(player, move, dt, dist(player.x, player.y, ball.x, ball.y) > 180);
    return;
  }
  if (!ballLoose && ball.owner && ball.owner.team !== player.team && chase.player === player) {
    // Press the ball carrier.
    const move = steerToward(player, ball.owner.x, ball.owner.y, 1);
    stepPlayer(player, move, dt, true);
    return;
  }
  const spot = holdingSpot(player, ball, attackRight);
  const move = steerToward(player, spot.x, spot.y, 0.7);
  stepPlayer(player, move, dt, false);
}

function claimLooseBall(match) {
  const ball = match.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) return; // too hot to trap; let it run
  const { player, dist: d } = nearestToBall(allPlayers(match), ball);
  if (player && d < KICK_RANGE) {
    player.hasBall = true;
    ball.owner = player;
    ball.vx = 0; ball.vy = 0;
    ball.x = player.x + Math.cos(player.facing) * DRIBBLE_OFFSET;
    ball.y = player.y + Math.sin(player.facing) * DRIBBLE_OFFSET;
    if (player.team === 'home' && player !== match.controlled) {
      // Hand control to the player who just won the ball back.
      match.controlled = player;
    }
  }
}

function onGoal(match, team) {
  if (team === 'home') match.scoreHome++;
  else match.scoreAway++;
  match.goalTeam = team;
  match.goalScorer = match.ball.lastTouch;
  match.phase = 'goal';
  match.phaseTimer = GOAL_BANNER_SECONDS;
  match.crowdExcite = 1;
  match.lastGoalMinute = match.clock;
  const scorer = match.ball.lastTouch;
  const name = scorer ? `#${scorer.number}` : 'a Striker';
  logEvent(match, `GOAL! ${team === 'home' ? 'Valley Strikers' : 'Harbor Rovers'} score — ${name} finds the net!`);
  // Confetti burst over the scoring end.
  const gx = team === 'home' ? PITCH.x + PITCH.w - 60 : PITCH.x + 60;
  for (let i = 0; i < 90; i++) {
    match.confetti.push({
      x: gx + (match.rng() - 0.5) * 160,
      y: PITCH.y + PITCH.h / 2 + (match.rng() - 0.5) * 200,
      vx: (match.rng() - 0.5) * 160,
      vy: -40 - match.rng() * 160,
      color: ['#ffd23e', '#e23b3b', '#2f6fe0', '#ffffff', '#37c978'][Math.floor(match.rng() * 5)],
      life: 1.6 + match.rng(),
    });
  }
  match.audioGoal();
}

function endHalfOrMatch(match) {
  if (match.half === 1) {
    match.half = 2;
    match.phase = 'halftime';
    match.phaseTimer = HALFTIME_SECONDS;
    logEvent(match, 'Half-time. The teams swap ends.');
    match.audioWhistle(true);
  } else {
    match.phase = 'fulltime';
    logEvent(match, 'Full-time!');
    match.audioWhistle(true);
  }
}

export function stepMatch(match, input, dt) {
  // Crowd excitement and confetti decay in every phase.
  match.crowdExcite = Math.max(0, match.crowdExcite - dt * 0.35);
  for (const c of match.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 260 * dt;
    c.life -= dt;
  }
  match.confetti = match.confetti.filter((c) => c.life > 0);

  if (match.phase === 'title') return;
  if (match.phase === 'fulltime') return;

  if (match.phase === 'kickoff') {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) match.phase = 'play';
    return;
  }

  if (match.phase === 'goal') {
    match.phaseTimer -= dt;
    stepBall(match.ball, dt);
    if (match.phaseTimer <= 0) {
      startKickoff(match, match.goalTeam === 'home' ? 'away' : 'home');
    }
    return;
  }

  if (match.phase === 'halftime') {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) startKickoff(match, 'away');
    return;
  }

  // phase === 'play'
  match.clock += dt;
  if (match.clock >= MATCH_SECONDS) {
    match.clock = MATCH_SECONDS;
    endHalfOrMatch(match);
    return;
  }
  if (match.half === 1 && match.clock >= HALF_SECONDS) {
    endHalfOrMatch(match);
    return;
  }

  stepControlled(match, input, dt);
  for (const p of allPlayers(match)) {
    if (p === match.controlled) continue;
    stepAIPlayer(match, p, dt);
  }
  // Separate overlapping players.
  const players = allPlayers(match);
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) separatePlayers(players[i], players[j]);
  }
  // Ball: owned balls ride with their owner; loose balls roll and can be trapped.
  if (match.ball.owner) {
    const o = match.ball.owner;
    match.ball.x = o.x + Math.cos(o.facing) * DRIBBLE_OFFSET;
    match.ball.y = o.y + Math.sin(o.facing) * DRIBBLE_OFFSET;
  } else {
    const result = stepBall(match.ball, dt);
    if (result === 'home-goal') onGoal(match, 'home');
    else if (result === 'away-goal') onGoal(match, 'away');
    else if (result === 'post') match.audioBounce();
    claimLooseBall(match);
  }
  // Control switches to the home player nearest the ball when it is loose.
  if (!match.ball.owner || match.ball.owner.team !== 'home') {
    const { player } = closestToBall(match.home, match.ball);
    if (player && player !== match.controlled) match.controlled = player;
  }
  match.passCooldown = Math.max(0, match.passCooldown - dt);
}
