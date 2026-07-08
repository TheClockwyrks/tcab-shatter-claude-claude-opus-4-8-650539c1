# Shatter — Gravity Well Shooter

**Shatter** is a neon, top-down space-rock shooter that runs entirely in the
browser. You pilot a small ship adrift in a single square of deep space, turning
and thrusting under pure momentum while jagged rocks drift and tumble around you.
Firing splits a large rock into smaller ones, and the smaller ones into smaller
ones still, until the last fragments wink out. Clear the field and a denser wave
arrives; an enemy saucer wanders in to hunt you.

Shatter's defining feature is the **gravity well**: a star fixed at the centre of
the field pulls on everything that flies ballistically — every bullet and every
rock. Your ship and the saucer are powered craft that fly free of the pull, so the
star never wrests the ship out of your hands; instead it **shapes the board**.
Shots bend as they cross the centre, so you can curve a bullet around the star to
strike a rock on its far side, and rocks travel on curved, wrapping paths that keep
the whole field churning. The core is solid — the ship slides along it rather than
through it — and any rock the star swallows reappears from the edge of the field,
so the well stirs the board without ever emptying it.

This build runs the **Warhead** ruleset: rocks are **armored** (larger rocks take
several hits and visibly crack as they take damage), and the ship carries a
**guided torpedo** secondary weapon on a slow recharge that flies true through the
gravity well and destroys any rock outright, blasting its fragments apart.

## Controls

| Action | Keys |
| --- | --- |
| Rotate | `←` / `→`  or  `A` / `D` |
| Thrust | `↑`  or  `W`  (momentum — you coast) |
| Fire (primary gun) | `Space` |
| Fire torpedo (secondary) | `F`  (single charge, 10s recharge, homing) |
| Pause | `Esc`  or  `P` |
| Mute audio | `M` |
| Menus / pause / game-over | `↑` / `↓` (or `W` / `S`) to move, `Enter` / `Space` to confirm, `Esc` to go back |

**How to play:** shoot rocks to split them (Large → two Medium → two Small →
gone). Armored rocks take several hits — watch them crack. The star at the centre
bends every bullet and rock, so curve your shots and lead the drifting rocks. The
torpedo ignores gravity and armor and homes onto the nearest target in a narrow
forward cone. Flying into the star core does not kill you — the ship slides along
it. Clear every rock to advance to the next, denser wave. You start with 3 ships
and earn an extra one every 10,000 points.

## Tech

- Plain **TypeScript** with **Canvas 2D**, bundled by **Vite**. No runtime
  dependencies, no network calls, no backend, no asset files — every graphic is
  drawn in code and all audio is synthesized with the Web Audio API.
- A fixed **120 Hz** physics timestep decoupled from rendering keeps the
  simulation reproducible; the field is a seamless wrapping torus, and the star's
  gravity acts on every bullet and rock each step.
- The `1280 × 720` play area scales uniformly to fit any window, letterboxed and
  centred, so the whole field is always visible.

## Getting started

Requires Node.js (18+) and npm. Nothing else — no separate language toolchain.

```bash
npm ci          # install exact dependencies from package-lock.json
npm run dev     # start the Vite dev server (prints a localhost URL)
```

Open the printed URL in a browser and play.

## Production build

```bash
npm ci
npm run build   # type-checks, then bundles the static site into dist/
```

The build is written to **`dist/`** with `index.html` at its root. It is fully
static: serve that directory as-is at the root of any static file server and the
game runs — for example:

```bash
npm run preview        # serves the built dist/ locally
# or any static server, e.g.  npx serve dist
```

## Verification & proof

`scripts/proof.mjs` drives the built game with the project's own Playwright /
headless Chromium to confirm it loads with no console errors and to capture the
proof artifacts under `proof/` (title, gameplay, warhead, and game-over
screenshots, plus short gravity and torpedo clips):

```bash
npm run build
npm run proof   # serves dist/, drives the game, writes proof/*
```
