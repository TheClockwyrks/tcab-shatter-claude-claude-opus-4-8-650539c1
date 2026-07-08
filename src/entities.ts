import { ROCK_SIZES, SHIP_SPAWN_X, SHIP_SPAWN_Y, SHIP_SPAWN_ANGLE, SHIP_R } from "./constants";
import { rand, randRange, TAU } from "./math";

export type RockSize = "large" | "medium" | "small";

export class Ship {
  x = SHIP_SPAWN_X;
  y = SHIP_SPAWN_Y;
  vx = 0;
  vy = 0;
  angle = SHIP_SPAWN_ANGLE;
  radius = SHIP_R;
  invuln = 0; // seconds of invulnerability remaining
  thrusting = false;
  alive = true;

  reset(): void {
    this.x = SHIP_SPAWN_X;
    this.y = SHIP_SPAWN_Y;
    this.vx = 0;
    this.vy = 0;
    this.angle = SHIP_SPAWN_ANGLE;
    this.thrusting = false;
    this.alive = true;
  }
}

export class Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  enemy: boolean;
  // Short trail for the curved-path visual.
  trail: number[] = []; // flattened x,y pairs
  prevX: number;
  prevY: number;

  constructor(x: number, y: number, vx: number, vy: number, radius: number, life: number, enemy: boolean) {
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.vx = vx;
    this.vy = vy;
    this.radius = radius;
    this.life = life;
    this.enemy = enemy;
  }
}

export class Rock {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: RockSize;
  radius: number;
  maxHealth: number;
  health: number;
  angle: number;
  spin: number;
  verts: number[]; // radius multipliers per vertex
  hitFlash = 0;

  constructor(x: number, y: number, vx: number, vy: number, size: RockSize) {
    const def = ROCK_SIZES[size];
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.size = size;
    this.radius = def.radius;
    this.maxHealth = def.health;
    this.health = def.health;
    this.angle = rand() * TAU;
    this.spin = randRange(-1.0, 1.0);
    const count = 8 + Math.floor(rand() * 4); // 8..11 vertices
    this.verts = [];
    for (let i = 0; i < count; i++) this.verts.push(randRange(0.72, 1.12));
  }
}

export class Saucer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  dir: number; // +1 moving right, -1 moving left
  fireTimer: number;
  weaveTimer: number;
  life = 0; // seconds alive
  dist = 0; // horizontal distance travelled

  constructor(x: number, y: number, dir: number, vx: number, vy: number, radius: number, fireTimer: number) {
    this.x = x;
    this.y = y;
    this.dir = dir;
    this.vx = vx;
    this.vy = vy;
    this.radius = radius;
    this.fireTimer = fireTimer;
    this.weaveTimer = randRange(0.6, 1.2);
  }
}

export class Torpedo {
  x: number;
  y: number;
  heading: number;
  radius: number;
  life: number;
  trail: number[] = [];

  constructor(x: number, y: number, heading: number, radius: number, life: number) {
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.radius = radius;
    this.life = life;
  }
}
