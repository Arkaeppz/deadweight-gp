# DEADWEIGHT GP — 1 item held = +8 kg = −6 km/h: hold the rocket for the last lap or fire it now and finish empty · 12 racers · 12 crate items · 12 layouts (6 tracks × 2 directions) · 3 laps

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Arkaeppz/deadweight-gp/rank.svg)](https://make.fun/badge/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Arkaeppz/deadweight-gp/reward.svg)](https://make.fun/badge/best-kart-racer-game-20261222-1600)

**The law: 1 item held = +8 kg = −6 km/h.** In every other kart racer an
item is free power you hoard. In DEADWEIGHT GP items are cargo crates
strapped behind your seat, and cargo is heavy. An empty kart tops out at
118 km/h. One crate: 112. Two: 106. A full stack of three: 100 km/h and
the suspension visibly squats. Every pickup row is a decision — take the
weapon and drag it, skip it and stay light, or dump a crate mid-race
(Q) and buy your speed back. Final lap, P2: hold the rocket at 112 km/h
and MARA wins by 0.4 s, or fire now, spin her, and cross the line empty
at 118. The loser is named on the dilemma card in every frame.

## Systems

- Full 3D kart racing (Three.js, vendored, offline): wide asphalt spline
  tracks with red-white curbs, start grid with painted slots, FINISH
  gantry carrying the law, glowing item-box rows (? +8 KG), grandstand
  crowd, hot-air balloons, bunting, confetti and hill rings under a
  bright saturated sky
- 12 layouts: 6 tracks, each its own layout and palette, every one
  raceable in both directions (T reverses the circuit): Sunburst Circuit, Timber
  Hollow (bright forest), Cinder Caldera (volcano), Coral Harbor Coast,
  Alpine Balloon Pass, Neon Manifest Yard. Keys 1–6, T reverse
- 12 racers with named rivals (MARA, JUNO, PIKE, SOLA, BRIX, TESS, OTTO,
  NIA, RUE, KODA, VEX), spline AI with rubber-banding, their own crate
  stacks and item use — the law applies to them too. Live rival strip
  with gaps, minimap outline with 12 dots
- 12 crate items: rocket (spins the kart ahead), banana (slick peel),
  shield (6 s immunity), magnet (steals a crate from ahead), turbo
  (+25 km/h), oil (wide slick), horn (blast spins karts alongside),
  parachute (drags the kart ahead to 62 km/h), spring (hop + boost),
  anchor (+16 kg phantom weight on a rival, top −12), mirror (swap
  places with a near rival), feather (−8 kg for 6 s, one crate floats).
  Position-weighted drops: leaders get defence, trailers get rockets.
  Getting spun tears a crate loose
- The law applied literally: crates stack physically on the kart, the
  body squats per crate, HUD shows live kg and top speed, and every
  pickup/use/dump announces the new arithmetic
- Drift boost (Shift + steer, release to boost), slipstream (+7 km/h
  tucked behind a rival), gravel shoulder caps you at 56 km/h, lap
  timer and best lap, deadweight-ledger results for all 12 racers with
  grade S/A/B/C, peak load and dump count

## Controls

- **W / ↑** drive, **S / ↓** brake, **A/D / ←/→** steer (mouse lean too)
- **Space / E** use oldest crate, **Q** dump newest crate and run light
- **Shift** drift, **1–6** pick track, **T** reverse layout, **Enter** start, **R** restart
- Click left/right bottom corners to dump/use on touch

## Run

Open `game/index.html` in a browser, or `node serve.ts` and visit
http://localhost:8125. No network, no build step.

## License

MIT — see `LICENSE`. Three.js is vendored under its MIT license.
