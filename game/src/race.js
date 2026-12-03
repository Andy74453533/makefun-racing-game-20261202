// The race itself: grid, countdown lights, lap counting, positions,
// particles (tyre marks, smoke, sparks, confetti) and the results table.
// States: menu -> countdown -> racing -> finished (results overlay).

import { LAPS, CARS, RIVALS, SPEED_SCALE } from './config.js';
import { Car } from './car.js';
import { AiDriver } from './ai.js';

export class Race {
  constructor(track, sound) {
    this.track = track;
    this.sound = sound;
    this.state = 'menu';
    this.carIndex = 0;
    this.cars = [];
    this.drivers = [];
    this.player = null;
    this.countdown = 0;
    this.countdownShown = 0;
    this.raceTime = 0;
    this.finishShownAt = 0;
    this.marks = [];      // tyre marks: {x,y,angle,life}
    this.particles = [];  // smoke / sparks / confetti
    this.banner = '';     // centre message
    this.bannerUntil = 0;
    this.results = [];
    this.lastLapShown = 0;
    this.bestLap = 0;
    this.lapStart = 0;
    this.lastLapTime = 0;
    this.resultsReady = false;
  }

  buildGrid() {
    this.cars = [];
    this.drivers = [];
    const def = CARS[this.carIndex];
    const player = new Car(def, this.track);
    player.isPlayer = true;
    this.player = player;
    this.cars.push(player);
    RIVALS.forEach((rival, i) => {
      const rivalDef = {
        name: rival.name, color: rival.color, dark: rival.dark, body: rival.body,
        topSpeed: 405 + rival.skill * 55, accel: 300 + rival.skill * 40, grip: 2.35 + rival.skill * 0.4,
      };
      const car = new Car(rivalDef, this.track);
      this.cars.push(car);
      this.drivers.push(new AiDriver(car, rival.skill, 1000 + i * 77));
    });
    // Grid: two columns, player last on the grid (P6) for a comeback race.
    const L = this.track.length;
    const order = [1, 2, 3, 4, 5, 0]; // rivals first, player last
    order.forEach((carIdx, slot) => {
      const row = Math.floor(slot / 2);
      const col = slot % 2;
      // The player starts last: nudge them a car length further back.
      const s = L - 70 - row * 62 - (carIdx === 0 ? 10 : 0);
      const lateral = col === 0 ? -26 : 26;
      this.cars[carIdx].placeOnGrid(s, lateral);
    });
    this.marks = [];
    this.particles = [];
    this.raceTime = 0;
    this.results = [];
    this.resultsReady = false;
    this.bestLap = 0;
    this.lastLapTime = 0;
    this.lastLapShown = 0;
    this.lapStart = 0;
    this.banner = '';
  }

  startCountdown() {
    this.buildGrid();
    this.state = 'countdown';
    this.countdown = 0;
    this.countdownShown = 0;
    this.sound.ensure();
  }

  update(dt, input) {
    if (this.state === 'countdown') {
      this.countdown += dt;
      const step = Math.floor(this.countdown);
      if (step !== this.countdownShown) {
        this.countdownShown = step;
        this.sound.countdownTick(step === 3);
      }
      if (this.countdown >= 3) {
        this.state = 'racing';
        this.lapStart = 0;
        this.sound.countdownTick(true);
      }
      return;
    }
    if (this.state !== 'racing') return;

    this.raceTime += dt;
    const player = this.player;

    // Player controls.
    const throttle = input.up ? 1 : 0;
    const brake = input.down ? 1 : 0;
    const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    player.update(throttle, brake, steer, dt);

    // Rivals, rubber-banded to the player.
    for (const driver of this.drivers) {
      const gap = driver.car.progress - player.progress
        + (driver.car.lap - player.lap) * this.track.length;
      driver.drive(dt, gap);
    }

    // Car-to-car bumps.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        if (this.cars[i].collide(this.cars[j])) this.sound.bump();
      }
    }

    // Tyre marks and smoke while sliding; sparks while scraping.
    for (const car of this.cars) {
      if (car.sliding) {
        this.marks.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
        if (Math.random() < 0.5) this.spawnSmoke(car.x, car.y);
      }
      if (car.scraping && Math.random() < 0.6) this.spawnSpark(car.x, car.y);
      if (this.marks.length > 600) this.marks.splice(0, this.marks.length - 600);
    }
    for (const m of this.marks) m.life -= dt * 0.25;
    this.marks = this.marks.filter((m) => m.life > 0);
    this.updateParticles(dt);

    // Lap banners and lap times.
    const shownLap = Math.min(LAPS, player.lap + 1);
    if (shownLap !== this.lastLapShown) {
      if (this.lastLapShown > 0 && player.lap > 0) {
        this.lastLapTime = this.raceTime - this.lapStart;
        if (!this.bestLap || this.lastLapTime < this.bestLap) this.bestLap = this.lastLapTime;
      }
      this.lapStart = this.raceTime;
      this.lastLapShown = shownLap;
      if (player.lap === LAPS - 1 && shownLap === LAPS) this.showBanner('FINAL LAP!', 2.2);
      else if (shownLap > 1) this.showBanner(`LAP ${shownLap}`, 1.4);
    }

    // Finish: the player crossing the line on the last lap.
    if (!player.finished && player.lap >= LAPS) {
      player.finished = true;
      player.finishTime = this.raceTime;
      this.showBanner('FINISH!', 3);
      this.sound.fanfare();
      this.spawnConfetti(player.x, player.y);
    }
    // Rivals finish when they cross too.
    for (const car of this.cars) {
      if (!car.finished && car.lap >= LAPS) {
        car.finished = true;
        car.finishTime = this.raceTime;
      }
    }
    // Results once the player is done and the field has settled.
    if (player.finished && !this.resultsReady) {
      const unfinished = this.cars.filter((c) => !c.finished).length;
      if (unfinished === 0 || this.raceTime - player.finishTime > 12) {
        this.finishRace();
      }
    }

    // Engine + skid audio from the player's state.
    this.sound.engine(
      Math.abs(player.speed) / player.topSpeed,
      player.sliding, player.offTrack,
    );
  }

  finishRace() {
    this.resultsReady = true;
    this.state = 'finished';
    this.sound.engineOff();
    const ranked = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      const pa = a.lap * this.track.length + a.progress;
      const pb = b.lap * this.track.length + b.progress;
      return pb - pa;
    });
    this.results = ranked.map((car, i) => ({
      pos: i + 1,
      name: car.isPlayer ? 'YOU' : car.name,
      color: car.color,
      time: car.finished ? car.finishTime : null,
      isPlayer: car.isPlayer,
    }));
  }

  // Position of the player right now, 1..6.
  playerPosition() {
    const ranked = [...this.cars].sort((a, b) => {
      const pa = a.lap * this.track.length + a.progress;
      const pb = b.lap * this.track.length + b.progress;
      return pb - pa;
    });
    return ranked.indexOf(this.player) + 1;
  }

  playerSpeedKmh() {
    return Math.max(0, Math.round(Math.abs(this.player.speed) * SPEED_SCALE));
  }

  gapToAhead() {
    const ranked = [...this.cars].sort((a, b) => {
      const pa = a.lap * this.track.length + a.progress;
      const pb = b.lap * this.track.length + b.progress;
      return pb - pa;
    });
    const idx = ranked.indexOf(this.player);
    if (idx === 0) return null;
    const ahead = ranked[idx - 1];
    const gap = (ahead.lap * this.track.length + ahead.progress)
      - (this.player.lap * this.track.length + this.player.progress);
    return gap / this.player.topSpeed;
  }

  showBanner(text, seconds) {
    this.banner = text;
    this.bannerUntil = this.raceTime + seconds;
  }

  spawnSmoke(x, y) {
    this.particles.push({
      kind: 'smoke', x, y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
      life: 0.8, max: 0.8, size: 8 + Math.random() * 8,
    });
  }

  spawnSpark(x, y) {
    this.particles.push({
      kind: 'spark', x, y, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220,
      life: 0.35, max: 0.35, size: 2.5,
    });
  }

  spawnConfetti(x, y) {
    const colors = ['#ffd76a', '#e23b3b', '#3b7de2', '#7bd747', '#f15bb5'];
    for (let i = 0; i < 90; i++) {
      this.particles.push({
        kind: 'confetti', x, y,
        vx: (Math.random() - 0.5) * 420, vy: (Math.random() - 0.5) * 420 - 80,
        life: 1.6, max: 1.6, size: 3 + Math.random() * 4,
        color: colors[i % colors.length],
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= (1 - dt * 1.5);
      p.vy *= (1 - dt * 1.5);
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  static formatTime(t) {
    if (t == null) return '--:--.---';
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${m}:${s.toFixed(3).padStart(6, '0')}`;
  }
}
