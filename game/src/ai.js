// Rival drivers: steer toward a point up the racing line, brake early
// for corners, and rubber-band gently so the field stays close all race.

import { makeRng } from './rng.js';

export class AiDriver {
  constructor(car, skill, seed) {
    this.car = car;
    this.skill = skill;
    this.rng = makeRng(seed);
    // Each driver holds their own line: a lateral offset that wanders.
    this.lineOffset = (this.rng() - 0.5) * 44;
    this.wobble = 0;
  }

  // Drive the car for one step. gapToPlayer is arc distance (positive
  // when this car is ahead of the player); rubber-banding keeps it small.
  drive(dt, gapToPlayer) {
    const car = this.car;
    const track = car.track;
    const s = car.progress;
    // Look ahead further the faster we go.
    const look = 90 + Math.abs(car.speed) * 0.55;
    const target = track.pointAt(s + look);
    const nx = Math.cos(target.angle + Math.PI / 2);
    const ny = Math.sin(target.angle + Math.PI / 2);
    this.wobble += (this.rng() - 0.5) * dt * 6;
    this.wobble = Math.max(-1, Math.min(1, this.wobble));
    const offset = this.lineOffset + this.wobble * 8;
    const tx = target.x + nx * offset;
    const ty = target.y + ny * offset;

    const dx = tx - car.x;
    const dy = ty - car.y;
    const wantAngle = Math.atan2(dy, dx);
    let diff = wantAngle - car.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const steer = Math.max(-1, Math.min(1, diff * 2.2));

    // Brake early for corners: the sharper the bend ahead, the slower.
    // Corner speed follows the bend's radius (faster out of a sweeper,
    // much slower into a hairpin), scaled by the driver's skill.
    const curve = Math.abs(track.curvatureAhead(s, 320));
    const radius = curve > 0.0002 ? 1 / curve : Infinity;
    const cornerSpeed = 13.5 * Math.sqrt(radius);
    let targetSpeed = Math.min(car.topSpeed, Math.max(150, cornerSpeed * (0.82 + this.skill * 0.22)));
    // Rubber-band: a car far ahead eases off, one far behind pushes.
    if (gapToPlayer > 500) targetSpeed *= 0.94;
    else if (gapToPlayer < -500) targetSpeed *= 1.05;

    const throttle = car.speed < targetSpeed ? 1 : 0;
    const brake = car.speed > targetSpeed + 25 ? 1 : 0;
    car.update(throttle, brake, steer, dt);
  }
}

// The autopilot used for staged screenshots: a persistent strong driver
// so the player car races cleanly on its own.
export function makeAutopilot(car) {
  const driver = new AiDriver(car, 0.95, 1234);
  return (dt) => driver.drive(dt, 0);
}
