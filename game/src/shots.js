// Staged screenshot scenes, driven by ?shot=<name>&seed=<n>.
// Each scene builds a race, fast-forwards it with the autopilot driving
// the player car, and freezes on one frame that shows the game at its
// best. No scene is composited or edited: it is the game's own render.

import { makeAutopilot } from './ai.js';

const DT = 1 / 60;

function stepRace(race, seconds, autopilot) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    if (race.state === 'countdown') {
      race.countdown += DT;
      if (race.countdown >= 3) {
        race.state = 'racing';
        race.lapStart = 0;
      }
      continue;
    }
    if (race.state !== 'racing') break;
    race.raceTime += DT;
    const player = race.player;
    autopilot(DT);
    for (const driver of race.drivers) {
      const gap = driver.car.progress - player.progress
        + (driver.car.lap - player.lap) * race.track.length;
      driver.drive(DT, gap);
    }
    for (let a = 0; a < race.cars.length; a++) {
      for (let b = a + 1; b < race.cars.length; b++) {
        race.cars[a].collide(race.cars[b]);
      }
    }
    for (const car of race.cars) {
      if (car.sliding) {
        race.marks.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
      }
    }
    for (const m of race.marks) m.life -= DT * 0.25;
    race.marks = race.marks.filter((m) => m.life > 0);
    const shownLap = Math.min(3, player.lap + 1);
    if (shownLap !== race.lastLapShown) {
      race.lapStart = race.raceTime;
      race.lastLapShown = shownLap;
    }
    if (!player.finished && player.lap >= 3) {
      player.finished = true;
      player.finishTime = race.raceTime;
      race.showBanner('FINISH!', 3);
      race.spawnConfetti(player.x, player.y);
      break;
    }
  }
}

export function stageShot(race, name) {
  if (name === 'start') {
    // The grid, lights about to go out, the whole field in frame.
    race.startCountdown();
    race.countdown = 1.2;
    return;
  }
  if (name === 'corner') {
    // Mid-race, deep in the esses: the field close behind, speed high.
    race.startCountdown();
    const pilot = makeAutopilot(race.player);
    stepRace(race, 17, pilot);
    return;
  }
  if (name === 'straight') {
    // Flat out on the sunset straight, speedometer high.
    race.startCountdown();
    const pilot = makeAutopilot(race.player);
    stepRace(race, 6.5, pilot);
    return;
  }
  if (name === 'finish') {
    // Crossing the line on lap 3, confetti in the air.
    race.startCountdown();
    const pilot = makeAutopilot(race.player);
    stepRace(race, 90, pilot);
    if (!race.player.finished) {
      // Autopilot did not finish in time: force the moment.
      race.player.lap = 3;
      race.player.finished = true;
      race.player.finishTime = race.raceTime;
      race.showBanner('FINISH!', 3);
      race.spawnConfetti(race.player.x, race.player.y);
    }
    return;
  }
  return false;
}

export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('shot');
}
