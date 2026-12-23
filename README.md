# Gerobak GP — Grand Prix Kampung Hujan

An original pseudo-3D kart racer for the make.fun bounty
**best-kart-racer-game-20261222-1600** ("Make the best kart racer game").

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![Rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/tulankganteng/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![Reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/tulankganteng/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

## The game

Three laps on wet kampung roads at dusk: neon warungs and bakso carts line
the track, laundry hangs over the houses, the mosque dome sits on the
skyline, and the asphalt mirrors every lamp. You start eighth against
seven named AI rivals (Sari, Bimo, Rara, Dimas, Putri, Agus, Nina) and
have to cross the finish first.

- **Pseudo-3D road renderer** on canvas: curved, hilly segments, fog,
  drizzle, wet neon reflections, procedural roadside art. No assets, no
  libraries, no network.
- **Drift** through corners to charge a mini-boost (blue, then orange for
  the big one), exactly the risk/reward loop a kart racer needs.
- **Puddles** hydroplane your kart into a spin; wet dirt off the asphalt
  slows you hard; a marked **shortcut gang** on the left is faster but
  narrower.
- **Warung item boxes** give one of four local items: cabai rawit boost,
  payung shield, kulit pisang trap, and a telolet horn that shoves nearby
  rivals aside. AI rivals drop banana peels too, and can spin on yours.
- **Full race structure**: starting grid, 3-2-1-GO countdown, live
  position 1–8 with position-change callouts, lap counter, race timer,
  best lap, minimap, results screen with trophy and full standings.
- **Controls**: WASD/arrows to drive, Shift/Space to drift, E/Enter for
  items, P pause, M mute, plus on-screen touch buttons. Procedural
  WebAudio: engine that follows your speed, drift screech, splashes,
  crashes, telolet arpeggio, finish fanfare.

Open `game/index.html` in desktop Chrome, or run `node serve.ts`.
