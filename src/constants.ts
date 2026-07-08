// All values in logical pixels on a fixed 1280x720 field. Angles in radians
// internally (clockwise from +x, since y grows downward); "up" is -PI/2.

export const WIDTH = 1280;
export const HEIGHT = 720;

export const STAR_X = 640;
export const STAR_Y = 360;
export const CORE_R = 30;
export const HALO_R = 120;

// Gravity well
export const MU = 4_500_000; // px^3 / s^2
export const SOFTENING = 90; // never divide by less than this distance

// Ship
export const SHIP_R = 14;
export const SHIP_TURN = (300 * Math.PI) / 180; // rad/s
export const SHIP_THRUST = 480; // px/s^2
export const SHIP_MAX_SPEED = 680; // px/s
export const SHIP_DRAG_HALFLIFE = 3.0; // seconds to lose half speed
export const SHIP_SPAWN_X = 640;
export const SHIP_SPAWN_Y = 560;
export const SHIP_SPAWN_ANGLE = -Math.PI / 2; // facing up
export const INVULN_TIME = 2.5; // seconds

// Bullets (primary gun)
export const BULLET_R = 3;
export const BULLET_MUZZLE = 520; // px/s along facing, added to ship velocity
export const BULLET_LIFE = 1.5; // seconds
export const BULLET_MAX = 4; // live player bullets at once
export const FIRE_INTERVAL = 0.18; // seconds between shots
export const SPLIT_KICK = 90; // px/s perpendicular split kick (bullet)

// Rocks
export interface RockSizeDef {
  size: "large" | "medium" | "small";
  radius: number;
  speedMin: number;
  speedMax: number;
  score: number;
  health: number; // Warhead armor
}

export const ROCK_SIZES: Record<string, RockSizeDef> = {
  large: { size: "large", radius: 46, speedMin: 60, speedMax: 110, score: 20, health: 3 },
  medium: { size: "medium", radius: 26, speedMin: 90, speedMax: 150, score: 50, health: 2 },
  small: { size: "small", radius: 14, speedMin: 130, speedMax: 210, score: 100, health: 1 },
};

// Saucer
export const SAUCER_R = 18;
export const SAUCER_SPEED = 140; // px/s horizontal crossing
export const SAUCER_FIRST = 18; // seconds until first saucer
export const SAUCER_GAP_MIN = 25;
export const SAUCER_GAP_MAX = 35;
export const SAUCER_FIRE_INTERVAL = 1.6;
export const SAUCER_AIM_ERROR = (10 * Math.PI) / 180;
export const SAUCER_BULLET_SPEED = 300;
export const SAUCER_BULLET_LIFE = 1.4;
export const SAUCER_MAX_DIST = WIDTH * 1.5;
export const SAUCER_MAX_TIME = 12;
export const SAUCER_SCORE = 200;

// Torpedo (Warhead secondary)
export const TORPEDO_R = 6;
export const TORPEDO_SPEED = 420; // constant
export const TORPEDO_RECHARGE = 10; // seconds
export const TORPEDO_LIFE = 3.5;
export const TORPEDO_TURN = (160 * Math.PI) / 180; // rad/s homing rate
export const TORPEDO_CONE = (15 * Math.PI) / 180; // half-angle of forward cone
export const TORPEDO_KICK = 240; // px/s radial split kick

// Lives / scoring
export const START_LIVES = 3;
export const EXTRA_LIFE_EVERY = 10000;

// Waves
export const WAVE_BANNER_TIME = 1.5;
export const WAVE_SPEED_STEP = 0.04;
export const WAVE_SPEED_CAP = 0.4;

// Simulation
export const FIXED_DT = 1 / 120; // 120 Hz physics

// Palette
export const COL = {
  bg: "#060910",
  ship: "#6cf0ff",
  flame: "#ffd166",
  bullet: "#f2f5f7",
  rock: "#9aa7bd",
  starCore: "#ffd27a",
  starHalo: "#ff7b3d",
  saucer: "#ff5c8a",
  textPrimary: "#e6edf3",
  textSecondary: "#8a94a6",
  textFaint: "#4a5567",
  torpedo: "#b8ff5c",
} as const;

export const MONO =
  '"SFMono-Regular", "SF Mono", Menlo, Consolas, "Liberation Mono", "Courier New", monospace';
