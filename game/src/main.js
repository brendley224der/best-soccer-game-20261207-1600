// Striker Valley — entry point: game loop, screens, screenshot scenes, self-test.
// One job: wire input, audio, match and renderer together and run the loop.
import { VIEW_W, VIEW_H, MATCH_SECONDS } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createMatch, startMatch, startKickoff, stepMatch } from './match.js';
import { createRenderer, draw } from './render.js';
import { makeRng } from './random.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const statusEl = document.getElementById('selftest');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '20261207');
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';

const errors = [];
window.addEventListener('error', (event) => {
  errors.push(String(event.message || event.error));
});
window.__gameErrors = errors;

const input = createInput(canvas);
const audio = createAudio();
const match = createMatch(seed);
// Match hooks its sound effects up to the audio engine here.
match.audioKick = (power) => audio.kick(power);
match.audioPass = () => audio.pass();
match.audioGoal = () => audio.goalCheer();
match.audioWhistle = (long) => audio.whistle(long);
match.audioBounce = () => audio.bounce();
const renderer = createRenderer(canvas, seed);

// Screenshot scenes: deterministic, frozen moments of a real match.
// ?shot=start  title screen over the pitch
// ?shot=play   mid-match, 1-0, ball in play at 01:12
// ?shot=goal   GOAL! banner, crowd cheering, 2-1 at 02:31
// ?shot=end    full-time screen, 3-2
function applyShotScene() {
  if (!shot) return;
  if (shot === 'start') {
    match.phase = 'title';
    return;
  }
  if (shot === 'play') {
    startMatch(match);
    match.phase = 'play';
    match.clock = 72;
    match.scoreHome = 1;
    match.scoreAway = 0;
    // A live midfield moment: home forward dribbling up the right wing.
    const fwd = match.home[4];
    fwd.x = 880; fwd.y = 300; fwd.hasBall = true;
    match.ball.owner = fwd;
    match.ball.x = fwd.x + 20; match.ball.y = fwd.y;
    match.controlled = fwd;
    match.away[2].x = 950; match.away[2].y = 330;
    match.away[3].x = 1010; match.away[3].y = 240;
    match.home[3].x = 760; match.home[3].y = 420;
    match.events = [
      { time: 72, text: 'The Strikers build down the right wing.' },
      { time: 41, text: 'GOAL! Valley lead 1-0, #4 finishes low.' },
    ];
    return;
  }
  if (shot === 'goal') {
    startMatch(match);
    match.phase = 'goal';
    match.phaseTimer = 2.2; // banner fully popped, still on screen
    match.clock = 151;
    match.half = 2;
    match.scoreHome = 2;
    match.scoreAway = 1;
    match.goalTeam = 'home';
    match.crowdExcite = 1;
    match.ball.x = 1180; match.ball.y = 360;
    match.ball.vx = 120; match.ball.vy = 0;
    const scorer = match.home[4];
    scorer.x = 1060; scorer.y = 330;
    match.events = [
      { time: 151, text: 'GOAL! Valley Strikers score — #5 finds the net!' },
      { time: 88, text: 'Harbor level it, 1-1.' },
      { time: 41, text: 'GOAL! Valley lead 1-0, #4 finishes low.' },
    ];
    return;
  }
  if (shot === 'end') {
    startMatch(match);
    match.phase = 'fulltime';
    match.clock = MATCH_SECONDS;
    match.scoreHome = 3;
    match.scoreAway = 2;
    match.stats = { homeShots: 11, awayShots: 8, homePasses: 64, awayPasses: 57 };
    match.events = [
      { time: 180, text: 'Full-time!' },
      { time: 171, text: 'GOAL! Valley win it late — 3-2!' },
    ];
  }
}

applyShotScene();

let lastTime = performance.now();
let time = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
  lastTime = now;
  time += dt;

  try {
    if (!shot) {
      handleScreens();
      stepMatch(match, input, dt);
    } else if (shot === 'play') {
      // Let the mid-match scene breathe: players drift, crowd sways.
      stepMatch(match, input, dt);
    }
    draw(renderer, match, input, time);
  } catch (err) {
    errors.push(String(err && err.message ? err.message : err));
  }
  if (!selftest) requestAnimationFrame(frame);
}

function handleScreens() {
  if (match.phase === 'title') {
    if (input.consume('anyKeyPressed') || input.mouseDown) {
      audio.unlock();
      audio.click();
      startMatch(match);
      audio.whistle(false);
    }
    return;
  }
  if (match.phase === 'fulltime') {
    if (input.consume('anyKeyPressed')) {
      const code = window.__lastKey;
      if (code === 'KeyR') { startMatch(match); audio.whistle(false); }
      if (code === 'KeyT') { match.phase = 'title'; }
    }
    return;
  }
  if (match.phase === 'play' || match.phase === 'kickoff') {
    if (input.consume('anyKeyPressed')) {
      const code = window.__lastKey;
      if (code === 'KeyM') audio.toggleMute();
      if (code === 'KeyR') { startMatch(match); audio.whistle(false); }
    }
  }
}

window.addEventListener('keydown', (event) => {
  window.__lastKey = event.code;
});

// Headless self-test: ?selftest=1 runs scripted play and reports into the DOM.
// The harness reads #selftest after loading the page.
function runSelfTest() {
  const report = { frames: 0, errors: [], goals: 0, phases: [], ballTouched: false };
  const rng = makeRng(99);
  const scripted = createInput(canvas);
  // Drive the match through its real paths: start, dribble, pass, shoot.
  startMatch(match);
  const t0 = performance.now();
  let steps = 0;
  const step = () => {
    try {
      const dt = 1 / 60;
      // Steer toward the away goal, pass once, then shoot.
      const p = match.controlled;
      if (match.phase === 'play' && p) {
        const goalX = 1184;
        const dx = goalX - p.x;
        const dy = 360 - p.y;
        const d = Math.hypot(dx, dy) || 1;
        scripted.testMove = { x: dx / d, y: dy / d };
        scripted.testAim = { x: goalX, y: 360 };
        if (steps === 240) scripted.passPressed = true;
        if (steps === 600) scripted.shootPressed = true;
        if (steps === 620) scripted.testMove = { x: 0, y: 0 };
      }
      stepMatch(match, scripted, 1 / 60);
      if (match.ball.owner) report.ballTouched = true;
      if (match.phase === 'goal') report.goals++;
      steps++;
      report.frames = steps;
      if (steps < 1200 && match.phase !== 'fulltime') {
        setTimeout(step, 0);
        return;
      }
      // Fast-forward the clock to full-time to prove the match can end.
      match.clock = MATCH_SECONDS - 0.05;
      match.half = 2;
      stepMatch(match, scripted, 0.1);
      stepMatch(match, scripted, 0.1);
      report.phases.push(match.phase);
      report.errors = errors.slice();
      report.ms = Math.round(performance.now() - t0);
      statusEl.textContent = 'SELFTEST ' + JSON.stringify(report);
      document.title = 'SELFTEST ' + JSON.stringify(report);
    } catch (err) {
      errors.push(String(err && err.message ? err.message : err));
      report.errors = errors.slice();
      statusEl.textContent = 'SELFTEST ' + JSON.stringify(report);
      document.title = 'SELFTEST ' + JSON.stringify(report);
    }
  };
  step();
}

if (selftest) {
  // One rendered frame first so a screenshot of the test still shows the game.
  draw(renderer, match, input, 0);
  runSelfTest();
} else {
  requestAnimationFrame(frame);
}
