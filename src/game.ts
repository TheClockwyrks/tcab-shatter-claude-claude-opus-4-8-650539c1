import {
  WIDTH,
  HEIGHT,
  STAR_X,
  STAR_Y,
  CORE_R,
  MU,
  SOFTENING,
  SHIP_R,
  SHIP_TURN,
  SHIP_THRUST,
  SHIP_MAX_SPEED,
  SHIP_DRAG_HALFLIFE,
  INVULN_TIME,
  BULLET_R,
  BULLET_MUZZLE,
  BULLET_LIFE,
  BULLET_MAX,
  FIRE_INTERVAL,
  SPLIT_KICK,
  ROCK_SIZES,
  SAUCER_R,
  SAUCER_SPEED,
  SAUCER_FIRST,
  SAUCER_GAP_MIN,
  SAUCER_GAP_MAX,
  SAUCER_FIRE_INTERVAL,
  SAUCER_AIM_ERROR,
  SAUCER_BULLET_SPEED,
  SAUCER_BULLET_LIFE,
  SAUCER_MAX_DIST,
  SAUCER_MAX_TIME,
  SAUCER_SCORE,
  TORPEDO_R,
  TORPEDO_SPEED,
  TORPEDO_RECHARGE,
  TORPEDO_LIFE,
  TORPEDO_TURN,
  TORPEDO_CONE,
  TORPEDO_KICK,
  START_LIVES,
  EXTRA_LIFE_EVERY,
  WAVE_BANNER_TIME,
  WAVE_SPEED_STEP,
  WAVE_SPEED_CAP,
} from "./constants";
import {
  wrapX,
  wrapY,
  torusDelta,
  torusDist,
  wrappedDelta,
  angleDiff,
  clamp,
  rand,
  randRange,
  TAU,
  segPointDistSq,
} from "./math";
import { Ship, Bullet, Rock, Saucer, Torpedo, RockSize } from "./entities";
import { Input } from "./input";
import { AudioEngine } from "./audio";

export type GameState = "title" | "howto" | "playing" | "paused" | "gameover";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface Toast {
  text: string;
  life: number;
  maxLife: number;
}

const CHILD: Record<RockSize, RockSize | null> = {
  large: "medium",
  medium: "small",
  small: null,
};

export class Game {
  state: GameState = "title";
  input: Input;
  audio: AudioEngine;

  // Menu selections per state
  titleIndex = 0;
  pauseIndex = 0;
  gameoverIndex = 0;

  // Run stats
  score = 0;
  ships = START_LIVES; // total ships remaining, including the one in play
  wave = 0;
  nextExtraLife = EXTRA_LIFE_EVERY;
  finalWave = 0;

  ship = new Ship();
  rocks: Rock[] = [];
  bullets: Bullet[] = []; // player bullets
  enemyBullets: Bullet[] = [];
  torpedoes: Torpedo[] = [];
  saucer: Saucer | null = null;
  particles: Particle[] = [];
  toasts: Toast[] = [];

  // Timers
  fireCooldown = 0;
  saucerTimer = SAUCER_FIRST;
  respawnTimer = 0; // >0 while dead and waiting to respawn
  bannerTimer = 0;
  bannerWave = 1;
  private thrustSound = 0;

  // Torpedo weapon (persists across deaths within a game)
  torpedoReady = true;
  torpedoTimer = 0; // seconds until recharged (0 = ready)

  // Decorative background rocks for menu screens
  demoRocks: Rock[] = [];

  constructor(input: Input, audio: AudioEngine) {
    this.input = input;
    this.audio = audio;
    this.initDemo();
  }

  private initDemo(): void {
    this.demoRocks = [];
    const sizes: RockSize[] = ["large", "medium", "large", "medium", "small", "large"];
    for (let i = 0; i < sizes.length; i++) {
      // Keep them away from the very center so the menu title reads clearly.
      let x = 0,
        y = 0,
        ok = false;
      for (let tries = 0; tries < 30 && !ok; tries++) {
        x = randRange(80, WIDTH - 80);
        y = randRange(80, HEIGHT - 80);
        ok = Math.hypot(x - STAR_X, y - STAR_Y) > 260;
      }
      const ang = rand() * TAU;
      const spd = randRange(8, 22);
      this.demoRocks.push(new Rock(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, sizes[i]));
    }
  }

  // ---- Public per-frame entry -------------------------------------------

  update(dt: number, subStep: (dt: number) => void): void {
    // Discrete input handled once per rendered frame.
    this.handleDiscreteInput();
    subStep(dt);
  }

  stepSim(dt: number): void {
    switch (this.state) {
      case "playing":
        this.stepPlaying(dt);
        break;
      case "title":
      case "howto":
      case "gameover":
        this.stepDemo(dt);
        break;
      case "paused":
        // frozen field
        break;
    }
  }

  // ---- Discrete input / state transitions -------------------------------

  private handleDiscreteInput(): void {
    const i = this.input;
    if (i.justPressed("KeyM")) this.audio.toggleMute();

    switch (this.state) {
      case "title": {
        if (i.justPressed("ArrowUp", "KeyW")) this.titleIndex = (this.titleIndex + 1) % 2;
        if (i.justPressed("ArrowDown", "KeyS")) this.titleIndex = (this.titleIndex + 1) % 2;
        if (i.justPressed("Enter", "Space", "NumpadEnter")) {
          this.audio.resume();
          if (this.titleIndex === 0) this.startGame();
          else this.state = "howto";
        }
        break;
      }
      case "howto": {
        if (i.justPressed("Escape", "Enter", "Space", "Backspace")) this.state = "title";
        break;
      }
      case "playing": {
        if (i.justPressed("Escape", "KeyP")) {
          this.pauseIndex = 0;
          this.state = "paused";
          this.audio.saucerStop();
        }
        if (i.justPressed("KeyF")) this.fireTorpedo();
        break;
      }
      case "paused": {
        if (i.justPressed("ArrowUp", "KeyW")) this.pauseIndex = (this.pauseIndex + 2) % 3;
        if (i.justPressed("ArrowDown", "KeyS")) this.pauseIndex = (this.pauseIndex + 1) % 3;
        if (i.justPressed("Escape", "KeyP")) this.state = "playing";
        if (i.justPressed("Enter", "Space", "NumpadEnter")) {
          if (this.pauseIndex === 0) this.state = "playing";
          else if (this.pauseIndex === 1) this.startGame();
          else this.toTitle();
        }
        break;
      }
      case "gameover": {
        if (i.justPressed("ArrowUp", "KeyW")) this.gameoverIndex = (this.gameoverIndex + 1) % 2;
        if (i.justPressed("ArrowDown", "KeyS")) this.gameoverIndex = (this.gameoverIndex + 1) % 2;
        if (i.justPressed("Enter", "Space", "NumpadEnter")) {
          if (this.gameoverIndex === 0) this.startGame();
          else this.toTitle();
        }
        break;
      }
    }
  }

  private toTitle(): void {
    this.state = "title";
    this.titleIndex = 0;
    this.audio.saucerStop();
    this.initDemo();
  }

  // ---- Game setup -------------------------------------------------------

  startGame(): void {
    this.state = "playing";
    this.score = 0;
    this.ships = START_LIVES;
    this.wave = 0;
    this.nextExtraLife = EXTRA_LIFE_EVERY;
    this.rocks = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.torpedoes = [];
    this.particles = [];
    this.toasts = [];
    this.saucer = null;
    this.saucerTimer = SAUCER_FIRST;
    this.fireCooldown = 0.25;
    this.respawnTimer = 0;
    this.torpedoReady = true;
    this.torpedoTimer = 0;
    this.ship.reset();
    this.ship.invuln = INVULN_TIME;
    this.audio.saucerStop();
    this.nextWave();
  }

  private nextWave(): void {
    this.wave += 1;
    this.bannerWave = this.wave;
    this.bannerTimer = WAVE_BANNER_TIME;
    const count = 3 + this.wave;
    const speedScale = 1 + Math.min(WAVE_SPEED_CAP, WAVE_SPEED_STEP * (this.wave - 1));
    for (let n = 0; n < count; n++) {
      let x = 0,
        y = 0,
        ok = false;
      for (let tries = 0; tries < 80 && !ok; tries++) {
        x = rand() * WIDTH;
        y = rand() * HEIGHT;
        const dShip = torusDist({ x, y }, this.ship);
        const dStar = Math.hypot(x - STAR_X, y - STAR_Y);
        ok = dShip >= 300 && dStar >= 200;
      }
      const def = ROCK_SIZES.large;
      const spd = randRange(def.speedMin, def.speedMax) * speedScale;
      const ang = rand() * TAU;
      this.rocks.push(new Rock(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, "large"));
    }
  }

  // ---- Gravity ----------------------------------------------------------

  private gravity(x: number, y: number): [number, number] {
    const dx = STAR_X - x;
    const dy = STAR_Y - y;
    const d = Math.hypot(dx, dy);
    if (d === 0) return [0, 0];
    const dEff = Math.max(d, SOFTENING);
    const aMag = MU / (dEff * dEff);
    const inv = aMag / d;
    return [dx * inv, dy * inv];
  }

  // ---- Playing step -----------------------------------------------------

  private stepPlaying(dt: number): void {
    this.updateShip(dt);
    this.updateSaucer(dt);
    this.updateRocks(this.rocks, dt, true);
    this.updatePlayerBullets(dt);
    this.updateTorpedoes(dt);
    this.updateEnemyBullets(dt);
    if (this.ship.alive && this.respawnTimer <= 0) this.shipCollisions();
    this.updateParticles(dt);

    // Timers
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.bannerTimer > 0) this.bannerTimer -= dt;
    for (const t of this.toasts) t.life -= dt;
    this.toasts = this.toasts.filter((t) => t.life > 0);

    if (!this.torpedoReady) {
      this.torpedoTimer -= dt;
      if (this.torpedoTimer <= 0) {
        this.torpedoTimer = 0;
        this.torpedoReady = true;
      }
    }

    // Respawn handling
    if (this.respawnTimer > 0) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        if (this.ships > 0) {
          this.ship.reset();
          this.ship.invuln = INVULN_TIME;
        } else {
          this.gameOver();
          return;
        }
      }
    }

    // Wave clear
    if (this.rocks.length === 0 && this.bannerTimer <= 0 && this.respawnTimer <= 0) {
      this.nextWave();
    }

    // Saucer cadence
    if (this.ship.alive && this.respawnTimer <= 0) {
      this.saucerTimer -= dt;
      if (this.saucerTimer <= 0 && !this.saucer) this.spawnSaucer();
    }

    // Primary fire (held)
    if (this.ship.alive && this.respawnTimer <= 0 && this.input.isDown("Space") && this.fireCooldown <= 0) {
      this.firePrimary();
    }
  }

  private updateShip(dt: number): void {
    const s = this.ship;
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
    if (!s.alive || this.respawnTimer > 0) return;

    const i = this.input;
    if (i.isDown("ArrowLeft", "KeyA")) s.angle -= SHIP_TURN * dt;
    if (i.isDown("ArrowRight", "KeyD")) s.angle += SHIP_TURN * dt;

    s.thrusting = i.isDown("ArrowUp", "KeyW");
    if (s.thrusting) {
      s.vx += Math.cos(s.angle) * SHIP_THRUST * dt;
      s.vy += Math.sin(s.angle) * SHIP_THRUST * dt;
      this.thrustSound -= dt;
      if (this.thrustSound <= 0) {
        this.audio.thrustTick();
        this.thrustSound = 0.08;
      }
    }

    // Drag
    const drag = Math.pow(0.5, dt / SHIP_DRAG_HALFLIFE);
    s.vx *= drag;
    s.vy *= drag;

    // Speed cap
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > SHIP_MAX_SPEED) {
      const k = SHIP_MAX_SPEED / sp;
      s.vx *= k;
      s.vy *= k;
    }

    s.x = wrapX(s.x + s.vx * dt);
    s.y = wrapY(s.y + s.vy * dt);

    // Slide along the solid (but non-lethal) core.
    const dx = s.x - STAR_X;
    const dy = s.y - STAR_Y;
    const d = Math.hypot(dx, dy);
    const minD = CORE_R + SHIP_R;
    if (d < minD && d > 0) {
      const nx = dx / d;
      const ny = dy / d;
      s.x = STAR_X + nx * minD;
      s.y = STAR_Y + ny * minD;
      const into = s.vx * nx + s.vy * ny;
      if (into < 0) {
        s.vx -= into * nx;
        s.vy -= into * ny;
      }
    }
  }

  private updateRocks(list: Rock[], dt: number, recycle: boolean): void {
    for (let idx = 0; idx < list.length; idx++) {
      const r = list[idx];
      const [ax, ay] = this.gravity(r.x, r.y);
      r.vx += ax * dt;
      r.vy += ay * dt;
      r.x = wrapX(r.x + r.vx * dt);
      r.y = wrapY(r.y + r.vy * dt);
      r.angle += r.spin * dt;
      if (r.hitFlash > 0) r.hitFlash -= dt;

      const d = Math.hypot(r.x - STAR_X, r.y - STAR_Y);
      if (d <= CORE_R + r.radius) {
        if (recycle) {
          this.recycleRock(list, idx, r.size);
        } else {
          this.recycleRockDemo(r);
        }
      }
    }
  }

  private recycleRock(list: Rock[], idx: number, size: RockSize): void {
    // Same-size replacement re-entering from just outside a random edge.
    const nr = this.spawnEdgeRock(size);
    list[idx] = nr;
  }

  private recycleRockDemo(r: Rock): void {
    const nr = this.spawnEdgeRock(r.size);
    r.x = nr.x;
    r.y = nr.y;
    r.vx = nr.vx;
    r.vy = nr.vy;
  }

  private spawnEdgeRock(size: RockSize): Rock {
    const def = ROCK_SIZES[size];
    const spd = randRange(def.speedMin, def.speedMax);
    const edge = Math.floor(rand() * 4);
    let x = 0,
      y = 0,
      vx = 0,
      vy = 0;
    const margin = def.radius + 6;
    if (edge === 0) {
      // left, moving right
      x = -margin;
      y = rand() * HEIGHT;
      vx = spd;
      vy = randRange(-0.4, 0.4) * spd;
    } else if (edge === 1) {
      x = WIDTH + margin;
      y = rand() * HEIGHT;
      vx = -spd;
      vy = randRange(-0.4, 0.4) * spd;
    } else if (edge === 2) {
      x = rand() * WIDTH;
      y = -margin;
      vy = spd;
      vx = randRange(-0.4, 0.4) * spd;
    } else {
      x = rand() * WIDTH;
      y = HEIGHT + margin;
      vy = -spd;
      vx = randRange(-0.4, 0.4) * spd;
    }
    // renormalize to base speed
    const m = Math.hypot(vx, vy) || 1;
    vx = (vx / m) * spd;
    vy = (vy / m) * spd;
    return new Rock(wrapX(x), wrapY(y), vx, vy, size);
  }

  // ---- Bullets ----------------------------------------------------------

  private firePrimary(): void {
    if (this.bullets.length >= BULLET_MAX) return;
    const s = this.ship;
    const nx = Math.cos(s.angle);
    const ny = Math.sin(s.angle);
    const bx = s.x + nx * (SHIP_R + 4);
    const by = s.y + ny * (SHIP_R + 4);
    const vx = s.vx + nx * BULLET_MUZZLE;
    const vy = s.vy + ny * BULLET_MUZZLE;
    this.bullets.push(new Bullet(wrapX(bx), wrapY(by), vx, vy, BULLET_R, BULLET_LIFE, false));
    this.fireCooldown = FIRE_INTERVAL;
    this.audio.fire();
  }

  private updatePlayerBullets(dt: number): void {
    const keep: Bullet[] = [];
    for (const b of this.bullets) {
      const ox = b.x;
      const oy = b.y;
      const [ax, ay] = this.gravity(ox, oy);
      b.vx += ax * dt;
      b.vy += ay * dt;
      const nx = ox + b.vx * dt;
      const ny = oy + b.vy * dt;
      b.life -= dt;

      let consumed = false;

      // vs rocks (swept)
      const hitRock = this.sweptRockHit(ox, oy, nx, ny, b.radius);
      if (hitRock) {
        this.damageRock(hitRock, b.vx, b.vy, false);
        consumed = true;
      }

      // vs saucer
      if (!consumed && this.saucer && this.sweptCircleHit(ox, oy, nx, ny, this.saucer.x, this.saucer.y, b.radius + SAUCER_R)) {
        this.destroySaucer();
        consumed = true;
      }

      // vs star core
      if (!consumed && segPointDistSq(ox, oy, nx, ny, STAR_X, STAR_Y) <= CORE_R * CORE_R) {
        consumed = true;
      }

      if (consumed || b.life <= 0) continue;

      b.x = wrapX(nx);
      b.y = wrapY(ny);
      this.pushTrail(b.trail, b.x, b.y, 70);
      keep.push(b);
    }
    this.bullets = keep;
  }

  private updateEnemyBullets(dt: number): void {
    const keep: Bullet[] = [];
    for (const b of this.enemyBullets) {
      const ox = b.x;
      const oy = b.y;
      const [ax, ay] = this.gravity(ox, oy);
      b.vx += ax * dt;
      b.vy += ay * dt;
      const nx = ox + b.vx * dt;
      const ny = oy + b.vy * dt;
      b.life -= dt;

      let consumed = false;
      // core absorb
      if (segPointDistSq(ox, oy, nx, ny, STAR_X, STAR_Y) <= CORE_R * CORE_R) consumed = true;
      // vs ship
      if (
        !consumed &&
        this.ship.alive &&
        this.respawnTimer <= 0 &&
        this.ship.invuln <= 0 &&
        this.sweptCircleHit(ox, oy, nx, ny, this.ship.x, this.ship.y, b.radius + SHIP_R)
      ) {
        consumed = true;
        this.killShip();
      }
      if (consumed || b.life <= 0) continue;
      b.x = wrapX(nx);
      b.y = wrapY(ny);
      this.pushTrail(b.trail, b.x, b.y, 40);
      keep.push(b);
    }
    this.enemyBullets = keep;
  }

  // Returns the first rock hit by the swept segment, or null.
  private sweptRockHit(ox: number, oy: number, nx: number, ny: number, r: number): Rock | null {
    for (const rock of this.rocks) {
      const rr = r + rock.radius;
      // nearest image of the rock relative to the segment start
      const rx = ox + wrappedDelta(ox, rock.x, WIDTH);
      const ry = oy + wrappedDelta(oy, rock.y, HEIGHT);
      if (segPointDistSq(ox, oy, nx, ny, rx, ry) <= rr * rr) return rock;
    }
    return null;
  }

  private sweptCircleHit(
    ox: number,
    oy: number,
    nx: number,
    ny: number,
    cx: number,
    cy: number,
    rr: number
  ): boolean {
    const tx = ox + wrappedDelta(ox, cx, WIDTH);
    const ty = oy + wrappedDelta(oy, cy, HEIGHT);
    return segPointDistSq(ox, oy, nx, ny, tx, ty) <= rr * rr;
  }

  private pushTrail(trail: number[], x: number, y: number, max: number): void {
    // Avoid drawing a segment across a wrap seam by dropping the trail on a jump.
    if (trail.length >= 2) {
      const px = trail[trail.length - 2];
      const py = trail[trail.length - 1];
      if (Math.abs(px - x) > WIDTH / 2 || Math.abs(py - y) > HEIGHT / 2) {
        trail.length = 0;
      }
    }
    trail.push(x, y);
    if (trail.length > max * 2) trail.splice(0, trail.length - max * 2);
  }

  // ---- Rock damage / splitting ------------------------------------------

  // Bullet (armorAware=true, health matters) or torpedo (torpedo=true kills).
  private damageRock(rock: Rock, travelVx: number, travelVy: number, torpedo: boolean): void {
    const idx = this.rocks.indexOf(rock);
    if (idx < 0) return;

    if (!torpedo) {
      rock.health -= 1;
      rock.hitFlash = 0.1;
      if (rock.health > 0) {
        this.audio.shatter();
        return; // armored: survives, no split/score
      }
    }

    // Destroyed.
    this.rocks.splice(idx, 1);
    this.addScore(ROCK_SIZES[rock.size].score);
    if (rock.size === "large") this.audio.bigShatter();
    else this.audio.shatter();
    this.spawnShatterBurst(rock);

    const child = CHILD[rock.size];
    if (!child) return;

    if (torpedo) {
      // Two fragments blasted radially outward along a random axis.
      const base = rand() * TAU;
      this.spawnFragment(rock, child, base, TORPEDO_KICK);
      this.spawnFragment(rock, child, base + Math.PI, TORPEDO_KICK);
    } else {
      // Two fragments kicked perpendicular to the bullet's travel.
      const m = Math.hypot(travelVx, travelVy) || 1;
      const perpX = -travelVy / m;
      const perpY = travelVx / m;
      const a1 = Math.atan2(perpY, perpX);
      this.spawnFragment(rock, child, a1, SPLIT_KICK);
      this.spawnFragment(rock, child, a1 + Math.PI, SPLIT_KICK);
    }
  }

  private spawnFragment(parent: Rock, size: RockSize, dir: number, kick: number): void {
    const kx = Math.cos(dir);
    const ky = Math.sin(dir);
    const off = ROCK_SIZES[size].radius * 0.5;
    const nr = new Rock(
      wrapX(parent.x + kx * off),
      wrapY(parent.y + ky * off),
      parent.vx + kx * kick,
      parent.vy + ky * kick,
      size
    );
    this.rocks.push(nr);
  }

  // ---- Torpedo ----------------------------------------------------------

  private fireTorpedo(): void {
    if (!this.torpedoReady || !this.ship.alive || this.respawnTimer > 0) return;
    if (this.torpedoes.length > 0) return;
    const s = this.ship;
    const nx = Math.cos(s.angle);
    const ny = Math.sin(s.angle);
    const tx = s.x + nx * (SHIP_R + 6);
    const ty = s.y + ny * (SHIP_R + 6);
    this.torpedoes.push(new Torpedo(wrapX(tx), wrapY(ty), s.angle, TORPEDO_R, TORPEDO_LIFE));
    this.torpedoReady = false;
    this.torpedoTimer = TORPEDO_RECHARGE;
    this.audio.torpedo();
  }

  private updateTorpedoes(dt: number): void {
    const keep: Torpedo[] = [];
    for (const t of this.torpedoes) {
      // Homing: acquire nearest target within a forward cone.
      let best: { x: number; y: number } | null = null;
      let bestDist = Infinity;
      const consider = (cx: number, cy: number) => {
        const d = torusDelta(t, { x: cx, y: cy });
        const bearing = Math.atan2(d.y, d.x);
        if (Math.abs(angleDiff(t.heading, bearing)) <= TORPEDO_CONE) {
          const dist = Math.hypot(d.x, d.y);
          if (dist < bestDist) {
            bestDist = dist;
            best = { x: cx, y: cy };
          }
        }
      };
      for (const rock of this.rocks) consider(rock.x, rock.y);
      if (this.saucer) consider(this.saucer.x, this.saucer.y);

      if (best) {
        const b = best as { x: number; y: number };
        const d = torusDelta(t, b);
        const target = Math.atan2(d.y, d.x);
        const diff = angleDiff(t.heading, target);
        const step = clamp(diff, -TORPEDO_TURN * dt, TORPEDO_TURN * dt);
        t.heading += step;
      }

      const vx = Math.cos(t.heading) * TORPEDO_SPEED;
      const vy = Math.sin(t.heading) * TORPEDO_SPEED;
      const ox = t.x;
      const oy = t.y;
      const nx = ox + vx * dt;
      const ny = oy + vy * dt;
      t.life -= dt;

      let consumed = false;
      const hitRock = this.sweptRockHit(ox, oy, nx, ny, t.radius);
      if (hitRock) {
        this.damageRock(hitRock, vx, vy, true);
        this.spawnBurst(t.x, t.y, "#b8ff5c", 14, 260, 0.4);
        consumed = true;
      }
      if (!consumed && this.saucer && this.sweptCircleHit(ox, oy, nx, ny, this.saucer.x, this.saucer.y, t.radius + SAUCER_R)) {
        this.destroySaucer();
        consumed = true;
      }
      if (!consumed && segPointDistSq(ox, oy, nx, ny, STAR_X, STAR_Y) <= CORE_R * CORE_R) consumed = true;

      if (consumed || t.life <= 0) continue;
      t.x = wrapX(nx);
      t.y = wrapY(ny);
      this.pushTrail(t.trail, t.x, t.y, 55);
      keep.push(t);
    }
    this.torpedoes = keep;
  }

  // ---- Saucer -----------------------------------------------------------

  private spawnSaucer(): void {
    const fromLeft = rand() < 0.5;
    const dir = fromLeft ? 1 : -1;
    const x = fromLeft ? -SAUCER_R : WIDTH + SAUCER_R;
    const y = rand() * HEIGHT;
    this.saucer = new Saucer(wrapX(x), y, dir, dir * SAUCER_SPEED, 0, SAUCER_R, SAUCER_FIRE_INTERVAL);
    this.audio.saucerStart();
  }

  private updateSaucer(dt: number): void {
    const s = this.saucer;
    if (!s) return;

    // Weave: change vertical direction every second or so.
    s.weaveTimer -= dt;
    if (s.weaveTimer <= 0) {
      s.vy = randRange(-70, 70);
      s.weaveTimer = randRange(0.7, 1.3);
    }
    s.vx = s.dir * SAUCER_SPEED;

    // Steer to avoid the star core.
    const dxs = s.x - STAR_X;
    const dys = s.y - STAR_Y;
    const distStar = Math.hypot(dxs, dys);
    const avoidR = CORE_R + SAUCER_R + 70;
    if (distStar < avoidR) {
      // push vertically away from the star's line
      const away = dys === 0 ? (rand() < 0.5 ? -1 : 1) : Math.sign(dys);
      s.vy = away * 120;
    }

    s.x = wrapX(s.x + s.vx * dt);
    s.y = wrapY(s.y + s.vy * dt);

    // Hard safety: never overlap the core.
    const dx = s.x - STAR_X;
    const dy = s.y - STAR_Y;
    const d = Math.hypot(dx, dy);
    const minD = CORE_R + SAUCER_R;
    if (d < minD && d > 0) {
      s.x = STAR_X + (dx / d) * minD;
      s.y = STAR_Y + (dy / d) * minD;
    }

    s.dist += Math.abs(s.vx) * dt;
    s.life += dt;

    // Firing
    s.fireTimer -= dt;
    if (s.fireTimer <= 0 && this.ship.alive && this.respawnTimer <= 0) {
      this.saucerFire();
      s.fireTimer = SAUCER_FIRE_INTERVAL;
    }

    if (s.dist > SAUCER_MAX_DIST || s.life > SAUCER_MAX_TIME) {
      this.saucer = null;
      this.audio.saucerStop();
      this.saucerTimer = randRange(SAUCER_GAP_MIN, SAUCER_GAP_MAX);
    }
  }

  private saucerFire(): void {
    const s = this.saucer;
    if (!s) return;
    const d = torusDelta(s, this.ship);
    const aim = Math.atan2(d.y, d.x) + randRange(-SAUCER_AIM_ERROR, SAUCER_AIM_ERROR);
    const vx = s.vx + Math.cos(aim) * SAUCER_BULLET_SPEED;
    const vy = s.vy + Math.sin(aim) * SAUCER_BULLET_SPEED;
    this.enemyBullets.push(new Bullet(s.x, s.y, vx, vy, BULLET_R, SAUCER_BULLET_LIFE, true));
    this.audio.fire();
  }

  private destroySaucer(): void {
    const s = this.saucer;
    if (!s) return;
    this.addScore(SAUCER_SCORE);
    this.spawnBurst(s.x, s.y, "#ff5c8a", 20, 240, 0.5);
    this.saucer = null;
    this.audio.saucerStop();
    this.audio.bigShatter();
    this.saucerTimer = randRange(SAUCER_GAP_MIN, SAUCER_GAP_MAX);
  }

  // ---- Ship collisions / death -----------------------------------------

  private shipCollisions(): void {
    const s = this.ship;
    if (s.invuln > 0) return;
    for (const rock of this.rocks) {
      if (torusDist(s, rock) <= SHIP_R + rock.radius) {
        this.killShip();
        return;
      }
    }
    if (this.saucer && torusDist(s, this.saucer) <= SHIP_R + SAUCER_R) {
      this.killShip();
    }
  }

  private killShip(): void {
    if (!this.ship.alive || this.ship.invuln > 0) return;
    this.ship.alive = false;
    this.ships -= 1;
    this.respawnTimer = 1.4;
    this.spawnBurst(this.ship.x, this.ship.y, "#6cf0ff", 26, 240, 0.7);
    this.spawnBurst(this.ship.x, this.ship.y, "#ffd166", 12, 160, 0.6);
    this.audio.death();
    this.audio.saucerStop();
  }

  private gameOver(): void {
    this.state = "gameover";
    this.gameoverIndex = 0;
    this.finalWave = this.wave;
    this.saucer = null;
    this.audio.saucerStop();
  }

  // ---- Scoring ----------------------------------------------------------

  private addScore(pts: number): void {
    this.score += pts;
    while (this.score >= this.nextExtraLife) {
      this.ships += 1;
      this.nextExtraLife += EXTRA_LIFE_EVERY;
      this.toasts.push({ text: "EXTRA SHIP", life: 2.0, maxLife: 2.0 });
      this.audio.extraLife();
    }
  }

  // ---- Particles --------------------------------------------------------

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number, life: number): void {
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU;
      const sp = randRange(0.2, 1) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        maxLife: life,
        color,
        size: randRange(1, 2.6),
      });
    }
  }

  private spawnShatterBurst(rock: Rock): void {
    this.spawnBurst(rock.x, rock.y, "#c7d2e2", Math.round(rock.radius / 4), 140, 0.4);
  }

  private updateParticles(dt: number): void {
    const keep: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x = wrapX(p.x + p.vx * dt);
      p.y = wrapY(p.y + p.vy * dt);
      p.vx *= Math.pow(0.5, dt / 0.5);
      p.vy *= Math.pow(0.5, dt / 0.5);
      keep.push(p);
    }
    this.particles = keep;
  }

  // ---- Demo (menu backgrounds) ------------------------------------------

  private stepDemo(dt: number): void {
    this.updateRocks(this.demoRocks, dt, false);
    this.updateParticles(dt);
  }
}
