# DEADWEIGHT GP — 1 item held = +8 kg = −6 km/h: hold the rocket for the last lap or fire it now and finish empty · 8 racers · 6 crate items · 3 tracks · 3 laps

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Arkaeppz/deadweight-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Arkaeppz/deadweight-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

**The law: 1 item held = +8 kg = −6 km/h.** In every other kart racer an
item is free power you hoard. In DEADWEIGHT GP items are cargo crates
strapped behind your seat, and cargo is heavy. An empty kart tops out at
118 km/h. One crate: 112. Two: 106. A full stack of three: 100 km/h and
the suspension visibly squats. Every pickup row is a decision — take the
weapon and drag it, skip it and stay light, or dump a crate mid-race
(Q) and buy your speed back. Hold the rocket for the final lap at
112 km/h while MARA pulls away, or fire it now, spin her, and cross the
line empty. The loser is named on the dilemma card in every frame.

## Systems

- Full 3D kart racing (Three.js, vendored, offline): spline tracks,
  start grid with painted slots, finish gantry with the law on its
  banner, item-box rows, carved wooden signs naming the world
  ("DUMP IT OR DRAG IT"), lantern posts, log fences
- 3 tracks, each its own layout and world: Timber Hollow (dark forest,
  plank road, giant root arches, autumn foliage, mushrooms, fireflies),
  Cinder Caldera (volcano, lava lake), Neon Manifest Yard (glowing
  pillars). Keys 1/2/3 or click
- 8 racers with named rivals (MARA, JUNO, PIKE, SOLA, BRIX, TESS, OTTO),
  spline AI with rubber-banding, their own crate stacks and item use —
  the law applies to them too
- 6 crate items: rocket (spins the kart ahead), banana (slick peel),
  shield (6 s immunity), magnet (steals a crate from ahead), turbo
  (+25 km/h), oil (wide slick). Position-weighted drops: leaders get
  defence, trailers get rockets. Getting spun tears a crate loose
- The law applied literally: crates stack physically on the kart, the
  body squats 0.07 m per crate, HUD shows live kg and top speed, and
  every pickup/use/dump announces the new arithmetic
- Drift boost (Shift + steer, release to boost), slipstream (+7 km/h
  tucked behind a rival), gravel shoulder caps you at 56 km/h,
  tall white-outline minimap with live dots, lap timer and best lap, timber-ledger results
  with grade S/A/B/C, peak load and dump count

## Controls

- **W / ↑** drive, **S / ↓** brake, **A/D / ←/→** steer (mouse lean too)
- **Space / E** use oldest crate, **Q** dump newest crate and run light
- **Shift** drift, **1/2/3** pick track, **Enter** start, **R** restart
- Click left/right bottom corners to dump/use on touch

## Run

Open `game/index.html` in a browser, or `node serve.ts` and visit
http://localhost:8125. No network, no build step.

## License

MIT — see `LICENSE`. Three.js is vendored under its MIT license.
