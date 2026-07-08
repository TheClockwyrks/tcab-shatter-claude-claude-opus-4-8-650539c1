import { WIDTH, HEIGHT, FIXED_DT, COL } from "./constants";
import { Input } from "./input";
import { AudioEngine } from "./audio";
import { Game } from "./game";
import { Bullet, Rock, Torpedo, RockSize } from "./entities";
import { Renderer } from "./render";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d", { alpha: false }) as CanvasRenderingContext2D;

const input = new Input();
const audio = new AudioEngine();
const game = new Game(input, audio);
const renderer = new Renderer(ctx);

// Resume audio on first interaction (browsers block autoplay).
const kickAudio = () => audio.resume();
window.addEventListener("keydown", kickAudio, { once: true });
window.addEventListener("pointerdown", kickAudio, { once: true });

// Layout: fit the 1280x720 field into the window, centered, letterboxed.
let scale = 1;
let offsetX = 0;
let offsetY = 0;
let dpr = 1;

function resize(): void {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  scale = Math.min(w / WIDTH, h / HEIGHT);
  offsetX = (w - WIDTH * scale) / 2;
  offsetY = (h - HEIGHT * scale) / 2;
}
window.addEventListener("resize", resize);
resize();

let acc = 0;
let last = 0;
const MAX_STEPS = 8; // avoid spiral of death after a long stall

function frame(now: number): void {
  if (last === 0) last = now;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;

  acc += dt;
  let steps = 0;
  game.update(dt, () => {
    while (acc >= FIXED_DT && steps < MAX_STEPS) {
      game.stepSim(FIXED_DT);
      acc -= FIXED_DT;
      steps++;
    }
    if (steps >= MAX_STEPS) acc = 0;
  });
  input.endFrame();

  // Draw: clear whole backing store to background, then draw field fitted.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = COL.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, offsetX * dpr, offsetY * dpr);
  // Clip to the field so nothing spills into the letterbox.
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, HEIGHT);
  ctx.save();
  ctx.clip();
  renderer.render(game);
  ctx.restore();

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Expose a small hook for automated verification / proof capture. Harmless in
// production; it only reads and arranges the already-public simulation state so
// the real game renders the scene.
(window as unknown as { __shatter: unknown }).__shatter = {
  game,
  spawnBullet(x: number, y: number, vx: number, vy: number): void {
    game.bullets.push(new Bullet(x, y, vx, vy, 3, 1.5, false));
  },
  spawnRock(x: number, y: number, vx: number, vy: number, size: RockSize): Rock {
    const r = new Rock(x, y, vx, vy, size);
    game.rocks.push(r);
    return r;
  },
  spawnTorpedo(x: number, y: number, heading: number): void {
    game.torpedoes.push(new Torpedo(x, y, heading, 6, 3.5));
  },
  clearRocks(): void {
    game.rocks.length = 0;
  },
};
