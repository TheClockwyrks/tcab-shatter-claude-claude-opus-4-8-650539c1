import {
  WIDTH,
  HEIGHT,
  STAR_X,
  STAR_Y,
  CORE_R,
  HALO_R,
  COL,
  MONO,
  TORPEDO_RECHARGE,
} from "./constants";
import { Game, Particle } from "./game";
import { Ship, Rock, Bullet, Saucer, Torpedo } from "./entities";
import { TAU, lerp } from "./math";

// A few faint background stars, generated once with a fixed pattern so the
// field has texture without any runtime randomness.
const STARS: { x: number; y: number; a: number }[] = (() => {
  const out: { x: number; y: number; a: number }[] = [];
  let s = 1234567;
  const r = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 110; i++) out.push({ x: r() * WIDTH, y: r() * HEIGHT, a: 0.04 + r() * 0.12 });
  return out;
})();

interface TextOpts {
  size: number;
  color: string;
  weight?: number;
  spacing?: number;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  glow?: number;
  glowColor?: string;
  alpha?: number;
}

export class Renderer {
  ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  private text(t: string, x: number, y: number, o: TextOpts): void {
    const c = this.ctx;
    c.save();
    c.globalAlpha = o.alpha ?? 1;
    c.font = `${o.weight ?? 400} ${o.size}px ${MONO}`;
    c.textAlign = o.align ?? "center";
    c.textBaseline = o.baseline ?? "alphabetic";
    (c as unknown as { letterSpacing: string }).letterSpacing = `${o.spacing ?? 0}px`;
    c.fillStyle = o.color;
    if (o.glow) {
      c.shadowColor = o.glowColor ?? o.color;
      c.shadowBlur = o.glow;
    }
    c.fillText(t, x, y);
    c.restore();
  }

  // For each on-screen image of a body near a wrap seam, call fn(cx, cy).
  private eachWrap(x: number, y: number, r: number, fn: (cx: number, cy: number) => void): void {
    const xs = [x];
    if (x < r) xs.push(x + WIDTH);
    if (x > WIDTH - r) xs.push(x - WIDTH);
    const ys = [y];
    if (y < r) ys.push(y + HEIGHT);
    if (y > HEIGHT - r) ys.push(y - HEIGHT);
    for (const cx of xs) for (const cy of ys) fn(cx, cy);
  }

  render(g: Game): void {
    const c = this.ctx;
    c.fillStyle = COL.bg;
    c.fillRect(0, 0, WIDTH, HEIGHT);
    this.drawStars();

    if (g.state === "playing" || g.state === "paused") {
      this.drawStar(1);
      for (const r of g.rocks) this.drawRock(r, 1);
      for (const b of g.bullets) this.drawBullet(b, false);
      for (const b of g.enemyBullets) this.drawBullet(b, true);
      for (const t of g.torpedoes) this.drawTorpedo(t);
      if (g.saucer) this.drawSaucer(g.saucer);
      this.drawParticles(g.particles);
      if (g.ship.alive && g.respawnTimer <= 0) this.drawShip(g.ship);
      this.drawHud(g);
      this.drawBanner(g);
      this.drawToasts(g);
      if (g.state === "paused") this.drawPause(g);
    } else {
      // Menu backgrounds share a dimmed field.
      this.drawStar(0.5);
      for (const r of g.demoRocks) this.drawRock(r, 0.35);
      this.drawParticles(g.particles);
      if (g.state === "title") this.drawTitle(g);
      else if (g.state === "howto") this.drawHowTo();
      else if (g.state === "gameover") this.drawGameOver(g);
    }

    if (g.audio.muted) {
      this.text("MUTED (M)", WIDTH - 24, HEIGHT - 20, {
        size: 16,
        color: COL.textFaint,
        align: "right",
        spacing: 2,
      });
    }
  }

  private drawStars(): void {
    const c = this.ctx;
    for (const s of STARS) {
      c.globalAlpha = s.a;
      c.fillStyle = "#aab6cc";
      c.fillRect(s.x, s.y, 1.4, 1.4);
    }
    c.globalAlpha = 1;
  }

  private drawStar(intensity: number): void {
    const c = this.ctx;
    c.save();
    // Halo — soft radial glow fading out by ~HALO_R.
    const grad = c.createRadialGradient(STAR_X, STAR_Y, CORE_R * 0.3, STAR_X, STAR_Y, HALO_R);
    grad.addColorStop(0, `rgba(255,190,110,${0.85 * intensity})`);
    grad.addColorStop(0.35, `rgba(255,123,61,${0.38 * intensity})`);
    grad.addColorStop(1, "rgba(255,123,61,0)");
    c.fillStyle = grad;
    c.beginPath();
    c.arc(STAR_X, STAR_Y, HALO_R, 0, TAU);
    c.fill();

    // Core
    c.shadowColor = COL.starHalo;
    c.shadowBlur = 40 * intensity;
    const cg = c.createRadialGradient(STAR_X, STAR_Y, 2, STAR_X, STAR_Y, CORE_R);
    cg.addColorStop(0, "#fff2cf");
    cg.addColorStop(0.6, COL.starCore);
    cg.addColorStop(1, "#f0a94a");
    c.fillStyle = cg;
    c.globalAlpha = intensity;
    c.beginPath();
    c.arc(STAR_X, STAR_Y, CORE_R, 0, TAU);
    c.fill();
    c.restore();
  }

  private rockPath(r: Rock, cx: number, cy: number): void {
    const c = this.ctx;
    c.beginPath();
    const n = r.verts.length;
    for (let i = 0; i < n; i++) {
      const a = r.angle + (i / n) * TAU;
      const rad = r.radius * r.verts[i];
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  }

  private drawRock(r: Rock, alpha: number): void {
    const c = this.ctx;
    const damage = 1 - r.health / r.maxHealth;
    const flash = r.hitFlash > 0;
    this.eachWrap(r.x, r.y, r.radius + 4, (cx, cy) => {
      c.save();
      c.globalAlpha = alpha;
      // stroke lightens as the rock takes damage
      let stroke: string = COL.rock;
      if (flash) stroke = "#ffffff";
      else if (damage > 0) {
        const t = damage;
        stroke = `rgb(${Math.round(lerp(154, 236, t))},${Math.round(lerp(167, 240, t))},${Math.round(
          lerp(189, 245, t)
        )})`;
      }
      c.strokeStyle = stroke;
      c.lineWidth = 2 + damage * 1.5 + (flash ? 1.5 : 0);
      c.lineJoin = "round";
      c.shadowColor = flash ? "#ffffff" : COL.rock;
      c.shadowBlur = flash ? 22 : 10;
      this.rockPath(r, cx, cy);
      c.stroke();

      // internal crack lines as damage grows
      if (damage > 0) {
        c.globalAlpha = alpha * (0.35 + damage * 0.5);
        c.lineWidth = 1;
        c.shadowBlur = 0;
        const n = r.verts.length;
        const cracks = Math.min(n, Math.round(damage * n));
        c.beginPath();
        for (let i = 0; i < cracks; i++) {
          const a1 = r.angle + (i / n) * TAU;
          const a2 = r.angle + ((i + Math.floor(n / 2)) / n) * TAU;
          c.moveTo(cx + Math.cos(a1) * r.radius * r.verts[i] * 0.7, cy + Math.sin(a1) * r.radius * r.verts[i] * 0.7);
          c.lineTo(cx + Math.cos(a2) * r.radius * 0.35, cy + Math.sin(a2) * r.radius * 0.35);
        }
        c.stroke();
      }
      c.restore();
    });
  }

  private drawTrail(trail: number[], color: string, width: number, maxAlpha: number): void {
    if (trail.length < 4) return;
    const c = this.ctx;
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = color;
    const pts = trail.length / 2;
    for (let i = 1; i < pts; i++) {
      const t = i / pts;
      c.globalAlpha = maxAlpha * t;
      c.lineWidth = width * t;
      c.beginPath();
      c.moveTo(trail[(i - 1) * 2], trail[(i - 1) * 2 + 1]);
      c.lineTo(trail[i * 2], trail[i * 2 + 1]);
      c.stroke();
    }
    c.restore();
  }

  private drawBullet(b: Bullet, enemy: boolean): void {
    const c = this.ctx;
    const col = enemy ? COL.saucer : COL.bullet;
    this.drawTrail(b.trail, col, enemy ? 2 : 2.4, enemy ? 0.5 : 0.7);
    this.eachWrap(b.x, b.y, 6, (cx, cy) => {
      c.save();
      c.fillStyle = col;
      c.shadowColor = col;
      c.shadowBlur = 12;
      c.beginPath();
      c.arc(cx, cy, b.radius, 0, TAU);
      c.fill();
      c.restore();
    });
  }

  private drawTorpedo(t: Torpedo): void {
    const c = this.ctx;
    this.drawTrail(t.trail, COL.torpedo, 3, 0.55);
    this.eachWrap(t.x, t.y, 12, (cx, cy) => {
      c.save();
      c.translate(cx, cy);
      c.rotate(t.heading);
      c.shadowColor = COL.torpedo;
      c.shadowBlur = 14;
      // exhaust
      c.fillStyle = "rgba(184,255,92,0.5)";
      c.beginPath();
      c.moveTo(-6, 0);
      c.lineTo(-16, 3);
      c.lineTo(-16, -3);
      c.closePath();
      c.fill();
      // body: elongated munition
      c.fillStyle = COL.torpedo;
      c.strokeStyle = "#e7ffce";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(10, 0);
      c.lineTo(2, 4);
      c.lineTo(-6, 3);
      c.lineTo(-6, -3);
      c.lineTo(2, -4);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    });
  }

  private shipPath(c: CanvasRenderingContext2D): void {
    c.beginPath();
    c.moveTo(18, 0); // nose
    c.lineTo(-14, 12); // right wing
    c.lineTo(-8, 0); // back notch
    c.lineTo(-14, -12); // left wing
    c.closePath();
  }

  private drawShipGlyph(x: number, y: number, angle: number, scale: number, color: string, glow: number): void {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    c.strokeStyle = color;
    c.lineWidth = 2 / scale;
    c.lineJoin = "round";
    if (glow) {
      c.shadowColor = color;
      c.shadowBlur = glow;
    }
    this.shipPath(c);
    c.stroke();
    c.restore();
  }

  private drawShip(s: Ship): void {
    // invuln blink
    if (s.invuln > 0) {
      const blink = Math.floor(s.invuln * 10) % 2 === 0;
      if (!blink) return;
    }
    const c = this.ctx;
    this.eachWrap(s.x, s.y, 24, (cx, cy) => {
      // Thrust flame
      if (s.thrusting) {
        c.save();
        c.translate(cx, cy);
        c.rotate(s.angle);
        const flick = 6 + Math.random() * 8;
        c.fillStyle = COL.flame;
        c.shadowColor = COL.flame;
        c.shadowBlur = 16;
        c.beginPath();
        c.moveTo(-8, 5);
        c.lineTo(-8 - flick, 0);
        c.lineTo(-8, -5);
        c.closePath();
        c.fill();
        c.restore();
      }
      this.drawShipGlyph(cx, cy, s.angle, 1, COL.ship, 14);
    });
  }

  private drawSaucer(s: Saucer): void {
    const c = this.ctx;
    this.eachWrap(s.x, s.y, 24, (cx, cy) => {
      c.save();
      c.translate(cx, cy);
      c.strokeStyle = COL.saucer;
      c.lineWidth = 2;
      c.lineJoin = "round";
      c.shadowColor = COL.saucer;
      c.shadowBlur = 14;
      const w = 18;
      // lens body
      c.beginPath();
      c.moveTo(-w, 0);
      c.quadraticCurveTo(-w * 0.4, 8, w * 0.4, 8);
      c.quadraticCurveTo(w, 4, w, 0);
      c.quadraticCurveTo(w * 0.4, -5, 0, -5);
      c.quadraticCurveTo(-w * 0.4, -5, -w, 0);
      c.closePath();
      c.stroke();
      // dome
      c.beginPath();
      c.moveTo(-7, -3);
      c.quadraticCurveTo(0, -12, 7, -3);
      c.stroke();
      c.restore();
    });
  }

  private drawParticles(ps: Particle[]): void {
    const c = this.ctx;
    for (const p of ps) {
      const a = Math.max(0, p.life / p.maxLife);
      c.globalAlpha = a;
      c.fillStyle = p.color;
      c.shadowColor = p.color;
      c.shadowBlur = 8;
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    c.globalAlpha = 1;
    c.shadowBlur = 0;
  }

  // ---- HUD --------------------------------------------------------------

  private drawHud(g: Game): void {
    // Score
    this.text(String(g.score), 40, 28, {
      size: 44,
      weight: 700,
      color: COL.textPrimary,
      align: "left",
      baseline: "top",
      spacing: 2,
      glow: 12,
      glowColor: "rgba(108,240,255,0.4)",
    });

    // Lives (reserve ships)
    const reserve = Math.max(0, g.ships - 1);
    for (let i = 0; i < reserve; i++) {
      this.drawShipGlyph(56 + i * 30, 108, -Math.PI / 2, 0.85, COL.ship, 8);
    }

    // Torpedo charge indicator near (44, 140)
    const c = this.ctx;
    const bx = 44;
    const by = 140;
    const ready = g.torpedoReady;
    c.save();
    c.translate(bx + 10, by);
    c.rotate(0);
    c.globalAlpha = ready ? 1 : 0.4;
    c.fillStyle = COL.torpedo;
    c.shadowColor = COL.torpedo;
    c.shadowBlur = ready ? 12 : 0;
    c.beginPath();
    c.moveTo(12, 0);
    c.lineTo(4, 4);
    c.lineTo(-10, 3);
    c.lineTo(-10, -3);
    c.lineTo(4, -4);
    c.closePath();
    c.fill();
    c.restore();

    const frac = ready ? 1 : 1 - g.torpedoTimer / TORPEDO_RECHARGE;
    const barX = bx;
    const barY = by + 10;
    const barW = 110;
    c.save();
    c.globalAlpha = 0.35;
    c.strokeStyle = COL.torpedo;
    c.lineWidth = 1;
    c.strokeRect(barX, barY, barW, 6);
    c.restore();
    c.save();
    c.fillStyle = COL.torpedo;
    c.globalAlpha = ready ? 0.9 : 0.7;
    if (ready) {
      c.shadowColor = COL.torpedo;
      c.shadowBlur = 8;
    }
    c.fillRect(barX + 1, barY + 1, (barW - 2) * frac, 4);
    c.restore();
  }

  private drawBanner(g: Game): void {
    if (g.bannerTimer <= 0) return;
    const a = Math.min(1, g.bannerTimer / 0.4) * Math.min(1, (1.5 - g.bannerTimer) / 0.2 + 1);
    this.text(`WAVE ${g.bannerWave}`, WIDTH / 2, HEIGHT / 2, {
      size: 72,
      weight: 700,
      color: COL.ship,
      spacing: 14,
      baseline: "middle",
      glow: 24,
      alpha: Math.max(0, Math.min(1, a)),
    });
  }

  private drawToasts(g: Game): void {
    let y = 200;
    for (const t of g.toasts) {
      const a = Math.min(1, t.life / 0.5);
      this.text(t.text, WIDTH / 2, y, {
        size: 28,
        weight: 700,
        color: COL.starCore,
        spacing: 8,
        glow: 16,
        alpha: a,
      });
      y += 40;
    }
  }

  // ---- Menus ------------------------------------------------------------

  private drawMenuItem(text: string, x: number, y: number, selected: boolean, size: number): void {
    if (selected) {
      this.text(text, x, y, {
        size,
        weight: 700,
        color: COL.textPrimary,
        spacing: 10,
        baseline: "middle",
        glow: 12,
        glowColor: "rgba(108,240,255,0.5)",
      });
      const c = this.ctx;
      c.save();
      c.font = `700 ${size}px ${MONO}`;
      (c as unknown as { letterSpacing: string }).letterSpacing = "10px";
      const w = c.measureText(text).width;
      c.restore();
      this.text("▶", x - w / 2 - 34, y, {
        size: size * 0.7,
        color: COL.ship,
        baseline: "middle",
        glow: 10,
      });
      this.text("◀", x + w / 2 + 34, y, {
        size: size * 0.7,
        color: COL.ship,
        baseline: "middle",
        glow: 10,
      });
    } else {
      this.text(text, x, y, {
        size,
        weight: 500,
        color: COL.textSecondary,
        spacing: 10,
        baseline: "middle",
      });
    }
  }

  private drawTitle(g: Game): void {
    // soft glow behind title center
    const c = this.ctx;
    c.save();
    const grad = c.createRadialGradient(WIDTH / 2, 370, 10, WIDTH / 2, 370, 140);
    grad.addColorStop(0, "rgba(255,140,70,0.25)");
    grad.addColorStop(1, "rgba(255,140,70,0)");
    c.fillStyle = grad;
    c.fillRect(WIDTH / 2 - 160, 250, 320, 240);
    c.restore();

    this.text("SHATTER", WIDTH / 2, 260, {
      size: 128,
      weight: 700,
      color: COL.ship,
      spacing: 16,
      baseline: "middle",
      glow: 34,
      glowColor: "rgba(108,240,255,0.7)",
    });
    this.text("GRAVITY WELL SHOOTER", WIDTH / 2, 372, {
      size: 30,
      weight: 500,
      color: COL.textSecondary,
      spacing: 14,
      baseline: "middle",
    });

    this.drawMenuItem("PLAY", WIDTH / 2, 468, g.titleIndex === 0, 40);
    this.drawMenuItem("HOW TO PLAY", WIDTH / 2, 524, g.titleIndex === 1, 40);

    this.text("▲ ▼ MOVE    ENTER SELECT", WIDTH / 2, 676, {
      size: 18,
      color: COL.textFaint,
      spacing: 6,
    });
  }

  private panel(x: number, y: number, w: number, h: number): void {
    const c = this.ctx;
    c.save();
    c.shadowColor = "rgba(0,0,0,0.6)";
    c.shadowBlur = 40;
    c.shadowOffsetY = 20;
    c.fillStyle = "rgba(14,20,34,0.94)";
    c.beginPath();
    (c as unknown as { roundRect: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect(
      x,
      y,
      w,
      h,
      22
    );
    c.fill();
    c.restore();
    c.save();
    c.strokeStyle = "rgba(108,240,255,0.15)";
    c.lineWidth = 1.5;
    c.beginPath();
    (c as unknown as { roundRect: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect(
      x,
      y,
      w,
      h,
      22
    );
    c.stroke();
    c.restore();
  }

  private drawHowTo(): void {
    const w = 900;
    const h = 560;
    const x = (WIDTH - w) / 2;
    const y = (HEIGHT - h) / 2;
    this.panel(x, y, w, h);
    this.text("HOW TO PLAY", WIDTH / 2, y + 60, {
      size: 44,
      weight: 700,
      color: COL.ship,
      spacing: 10,
      baseline: "middle",
      glow: 16,
    });

    const lines: [string, string][] = [
      ["ROTATE", "LEFT / RIGHT  or  A / D"],
      ["THRUST", "UP  or  W   (momentum — you coast)"],
      ["FIRE", "SPACE   (primary gun)"],
      ["TORPEDO", "F   (guided, 10s recharge, homes & one-shots)"],
      ["PAUSE", "ESC  or  P        MUTE  M"],
    ];
    let ly = y + 130;
    for (const [k, v] of lines) {
      this.text(k, x + 90, ly, { size: 22, weight: 700, color: COL.textPrimary, align: "left", spacing: 3 });
      this.text(v, x + 320, ly, { size: 22, color: COL.textSecondary, align: "left", spacing: 2 });
      ly += 46;
    }

    const notes = [
      "The STAR at center is a gravity well: it bends every bullet and rock.",
      "Curve shots around it; rocks travel on curved, wrapping paths.",
      "Shoot rocks to split them — LARGE into two MEDIUM, MEDIUM into two SMALL.",
      "Rocks are ARMORED: larger ones take several hits (watch them crack).",
      "The TORPEDO flies true through gravity and destroys any rock outright.",
      "Fly into the star core and you slide along it — it never kills you.",
      "Clear every rock to reach the next, denser wave. Beware the saucer.",
    ];
    ly += 6;
    for (const n of notes) {
      this.text(n, WIDTH / 2, ly, { size: 18, color: COL.textSecondary, spacing: 1 });
      ly += 30;
    }

    this.text("ESC / ENTER  —  BACK", WIDTH / 2, y + h - 34, {
      size: 18,
      color: COL.textFaint,
      spacing: 4,
    });
  }

  private drawPause(g: Game): void {
    const c = this.ctx;
    c.save();
    c.fillStyle = "rgba(6,9,16,0.6)";
    c.fillRect(0, 0, WIDTH, HEIGHT);
    c.restore();
    const w = 520;
    const h = 400;
    const x = (WIDTH - w) / 2;
    const y = (HEIGHT - h) / 2;
    this.panel(x, y, w, h);
    this.text("PAUSED", WIDTH / 2, y + 80, {
      size: 52,
      weight: 700,
      color: COL.ship,
      spacing: 12,
      baseline: "middle",
      glow: 18,
    });
    const items = ["RESUME", "RESTART", "QUIT TO MENU"];
    for (let i = 0; i < items.length; i++) {
      this.drawMenuItem(items[i], WIDTH / 2, y + 180 + i * 64, g.pauseIndex === i, 32);
    }
  }

  private drawGameOver(g: Game): void {
    const w = 580;
    const h = 430;
    const x = (WIDTH - w) / 2;
    const y = (HEIGHT - h) / 2;
    this.panel(x, y, w, h);

    this.text("SHATTER", WIDTH / 2, y + 56, {
      size: 22,
      weight: 500,
      color: COL.textSecondary,
      spacing: 12,
      baseline: "middle",
    });
    this.text("GAME OVER", WIDTH / 2, y + 118, {
      size: 68,
      weight: 700,
      color: COL.ship,
      spacing: 12,
      baseline: "middle",
      glow: 22,
      glowColor: "rgba(108,240,255,0.6)",
    });
    this.text(`SCORE ${g.score}`, WIDTH / 2, y + 188, {
      size: 40,
      weight: 700,
      color: COL.textPrimary,
      spacing: 8,
      baseline: "middle",
    });
    this.text(`WAVE ${g.finalWave}`, WIDTH / 2, y + 232, {
      size: 24,
      weight: 500,
      color: COL.textSecondary,
      spacing: 8,
      baseline: "middle",
    });

    this.drawMenuItem("PLAY AGAIN", WIDTH / 2, y + 312, g.gameoverIndex === 0, 34);
    this.drawMenuItem("MENU", WIDTH / 2, y + 372, g.gameoverIndex === 1, 34);
  }
}
