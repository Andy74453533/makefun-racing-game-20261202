[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Andy74453533/makefun-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Andy74453533/makefun-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Sunset Coast GP — a top-down racing game

A 2D top-down racing game built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Six racers, three laps around a coastal circuit: a long sunset straight, a cliff hairpin, a fast sweeper and a tight ess-section. Brake early for the corners, keep it on the asphalt, and beat five rivals who rubber-band to keep the field close all race.

## How to play

- **Accelerate / brake** — Up / W and Down / S (arrow keys or WASD)
- **Steer** — Left / Right or A / D
- **Pick a car** — click a car card on the menu, or press 1, 2, 3
- **Restart** — R · **Pause** — P · **Mute** — M

## The cars

- **KESTREL** — top-speed king, late braking, wide lines
- **COMET** — quick off the line, forgiving in the esses
- **BADGER** — grips like glue, slowest on the straight

Each has its own silhouette and handling, and the five rivals (Mira, Juno, Pip, Rook, Sable) each drive their own line at their own pace.

## The race

- **3 laps, 6 racers**, grid start under three red lights
- **Lap counter, live position, speedometer and minimap** on the HUD
- **Off-track grass** drags you down; **wall scrapes** spark and cost speed; hard cornering leaves **tyre marks and smoke**
- **Best-lap and last-lap times** tracked; results table at the finish

## Run it

No build step, no network requests — every file the game loads sits under `game/`.

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots in `screenshots/` are real renders of the game (see `shots.json` for the staged scenes). `main.ts` hands the entry in: it copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.

## Originality

All art is drawn in code on canvas, all sound is synthesised live with WebAudio, and every name is invented for this game. Nothing is copied from any commercial game.
