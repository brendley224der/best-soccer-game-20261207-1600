// Striker Valley — pitch, team and match constants.
// One job: every number the rest of the game agrees on lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch rectangle inside the stands.
export const PITCH = { x: 96, y: 104, w: 1088, h: 512 };
export const GOAL_DEPTH = 26;
export const GOAL_MOUTH = 150; // goal mouth height in px

// Match length in seconds (two 90-second halves).
export const MATCH_SECONDS = 180;
export const HALF_SECONDS = 90;

// Teams. Original names, kits and towns — no commercial club is copied.
export const HOME = {
  name: 'Valley Strikers',
  short: 'VAL',
  town: 'Striker Valley',
  shirt: '#e23b3b',
  shorts: '#ffffff',
  trim: '#7a1010',
};
export const AWAY = {
  name: 'Harbor Rovers',
  short: 'HAR',
  town: 'Port Harbor',
  shirt: '#2f6fe0',
  shorts: '#101c3a',
  trim: '#bcd4ff',
};

// Player physics.
export const PLAYER_RADIUS = 13;
export const PLAYER_ACCEL = 1500;
export const PLAYER_MAX_SPEED = 235;
export const PLAYER_SPRINT_MULT = 1.45;
export const PLAYER_FRICTION = 6.5;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 34; // per second while sprinting
export const STAMINA_REGEN = 20; // per second while not sprinting

// Ball physics.
export const BALL_RADIUS = 8;
export const BALL_FRICTION = 1.15; // exponential damping per second
export const BALL_MAX_SPEED = 900;
export const BALL_MIN_SPEED = 4;

// Kicking.
export const PASS_SPEED = 430;
export const PASS_LEAD = 0.35; // seconds of target motion led by a pass
export const SHOT_BASE_SPEED = 520;
export const SHOT_CHARGE_SPEED = 420; // added at full charge
export const SHOT_CHARGE_TIME = 0.9; // seconds to full charge
export const KICK_RANGE = 34; // how close the ball must be to kick it
export const DRIBBLE_OFFSET = 20; // ball rests this far ahead of its owner

// Goal celebration and restarts.
export const GOAL_BANNER_SECONDS = 2.6;
export const KICKOFF_FREEZE_SECONDS = 0.8;
export const HALFTIME_SECONDS = 3.0;

// Crowd.
export const CROWD_COUNT = 420;
