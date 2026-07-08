// Drives the built game with Playwright/Chromium to (a) verify it loads with no
// console errors and (b) capture the required proof artifacts.
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdir, rename, rm } from "node:fs/promises";
import { serveDist } from "./serve.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DIST = join(ROOT, "dist");
const PROOF = join(ROOT, "proof");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Aim the ship at the nearest rock and let the held gun fire — a simple
// autopilot to earn a genuine score.
async function autopilot(page, ms) {
  const end = Date.now() + ms;
  await page.keyboard.down("Space");
  while (Date.now() < end) {
    const stop = await page.evaluate(() => {
      const g = window.__shatter.game;
      if (g.state !== "playing") return true;
      const s = g.ship;
      let ba = null,
        bd = 1e9;
      for (const r of g.rocks) {
        let dx = r.x - s.x,
          dy = r.y - s.y;
        if (dx > 640) dx -= 1280;
        else if (dx < -640) dx += 1280;
        if (dy > 360) dy -= 720;
        else if (dy < -360) dy += 720;
        const d = Math.hypot(dx, dy);
        if (d < bd) {
          bd = d;
          ba = Math.atan2(dy, dx);
        }
      }
      if (ba !== null) s.angle = ba;
      return false;
    });
    if (stop) break;
    await sleep(60);
  }
  await page.keyboard.up("Space");
}

async function main() {
  await mkdir(PROOF, { recursive: true });
  const { server, port } = await serveDist(DIST);
  const url = `http://localhost:${port}/`;
  console.log("serving", url);

  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const errors = [];

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await sleep(600);

  // ---- TITLE -----------------------------------------------------------
  await page.screenshot({ path: join(PROOF, "title.png") });
  console.log("captured title.png");

  // ---- GAMEPLAY --------------------------------------------------------
  await page.evaluate(() => window.__shatter.game.startGame());
  await autopilot(page, 4500); // earn a real score, split rocks across the field
  await page.evaluate(() => {
    const S = window.__shatter;
    const g = S.game;
    g.bannerTimer = 0;
    g.ship.invuln = 0;
    // compose the hero frame: ship mid-field, a bullet arcing over the star
    g.ship.x = 430;
    g.ship.y = 500;
    g.ship.vx = 120;
    g.ship.vy = -60;
    g.ship.angle = (-42 * Math.PI) / 180;
    S.spawnBullet(470, 470, 360, -330); // curves over the well
    S.spawnBullet(740, 250, -150, 260);
    g.saucerTimer = 0; // bring in a saucer for flavour
  });
  await page.keyboard.down("ArrowUp"); // show the thrust flame
  await sleep(160);
  await page.screenshot({ path: join(PROOF, "gameplay.png") });
  await page.keyboard.up("ArrowUp");
  console.log("captured gameplay.png");

  // ---- WARHEAD ---------------------------------------------------------
  await page.evaluate(() => window.__shatter.game.startGame());
  await autopilot(page, 3200);
  await page.evaluate(() => {
    const S = window.__shatter;
    const g = S.game;
    g.bannerTimer = 0;
    g.ship.invuln = 0;
    S.clearRocks();
    // an armored Large already showing damage (2 of 3 hits taken -> cracks)
    const dmg = S.spawnRock(770, 250, -20, 15, "large");
    dmg.health = 1;
    dmg.hitFlash = 0.06;
    // a full-health Large for contrast
    S.spawnRock(300, 250, 15, 20, "large");
    // a torpedo in flight, homing toward a rock in its forward cone
    S.spawnRock(470, 300, 0, 0, "medium");
    S.spawnTorpedo(365, 465, (-63 * Math.PI) / 180);
    // ship visible, weapon shown recharging
    g.ship.x = 330;
    g.ship.y = 560;
    g.ship.vx = 0;
    g.ship.vy = 0;
    g.ship.angle = (-62 * Math.PI) / 180;
    g.torpedoReady = false;
    g.torpedoTimer = 6.4;
  });
  await sleep(150); // build the torpedo's trail as it bends toward the target
  await page.screenshot({ path: join(PROOF, "warhead.png") });
  console.log("captured warhead.png");

  // ---- GAME OVER -------------------------------------------------------
  await page.evaluate(() => window.__shatter.game.startGame());
  await autopilot(page, 12000);
  // Force a clean final death: wait for a live, vulnerable ship, then drop a
  // rock on it while at one life, and let the respawn timer expire into GAME OVER.
  let over = false;
  for (let i = 0; i < 50 && !over; i++) {
    const st = await page.evaluate(() => {
      const g = window.__shatter.game;
      const S = window.__shatter;
      if (g.state === "gameover") return "gameover";
      if (g.state !== "playing") return "wait";
      if (g.ship.alive && g.ship.invuln <= 0 && g.respawnTimer <= 0) {
        g.ships = 1;
        S.spawnRock(g.ship.x, g.ship.y, 0, 0, "large");
        return "killing";
      }
      return "wait";
    });
    if (st === "gameover") over = true;
    else await sleep(200);
  }
  await sleep(400);
  const goState = await page.evaluate(() => window.__shatter.game.state);
  await page.screenshot({ path: join(PROOF, "game-over.png") });
  console.log("captured game-over.png (state:", goState + ")");

  await ctx.close();

  // ---- VIDEOS ----------------------------------------------------------
  const gravityPath = await recordClip(browser, url, async (page) => {
    await page.evaluate(() => {
      const S = window.__shatter;
      S.game.startGame();
      S.game.bannerTimer = 0;
      S.clearRocks();
      S.game.ship.invuln = 0;
      S.spawnRock(150, 170, 130, 40, "large"); // a rock also curving on its path
    });
    for (let i = 0; i < 7; i++) {
      await page.evaluate(() => window.__shatter.spawnBullet(748, 660, 0, -430));
      await sleep(430);
    }
    await sleep(500);
  });
  await moveVideo(gravityPath, join(PROOF, "gravity.webm"));
  console.log("captured gravity.webm");

  const torpedoPath = await recordClip(browser, url, async (page) => {
    await page.evaluate(() => {
      const S = window.__shatter;
      const g = S.game;
      g.startGame();
      g.bannerTimer = 0;
      S.clearRocks();
      S.spawnRock(440, 360, 0, 0, "large"); // clear of the core so it survives to be hit
      g.ship.x = 330;
      g.ship.y = 560;
      g.ship.vx = 0;
      g.ship.vy = 0;
      g.ship.angle = (-62 * Math.PI) / 180;
      g.ship.invuln = 0;
      g.torpedoReady = true;
      g.torpedoTimer = 0;
    });
    await sleep(500);
    await page.keyboard.press("KeyF"); // launch -> homes -> detonates, fragments blast out
    await sleep(2000);
  });
  await moveVideo(torpedoPath, join(PROOF, "torpedo.webm"));
  console.log("captured torpedo.webm");

  await browser.close();
  server.close();

  if (errors.length) {
    console.error("CONSOLE ERRORS:\n" + errors.join("\n"));
    process.exit(1);
  }
  console.log("OK — no console errors, all proof captured.");
}

async function recordClip(browser, url, actions) {
  const dir = join(ROOT, ".rec");
  await mkdir(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    recordVideo: { dir, size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await sleep(300);
  await actions(page);
  const video = page.video();
  await ctx.close();
  return video ? await video.path() : null;
}

async function moveVideo(src, dest) {
  if (!src) throw new Error("no video recorded for " + dest);
  await rm(dest, { force: true });
  await rename(src, dest);
  await rm(join(ROOT, ".rec"), { recursive: true, force: true });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
