// One racing car: arcade physics (throttle, brake, steering, drift,
// off-track drag, wall scrape, car-to-car bumps) and its canvas art.
// A car is drawn as a top-down silhouette, so each body shape reads
// apart: dart (sleek), round (soft), boxy (square).

import { TRACK_HALF_WIDTH, CAR_HALF } from './config.js';

export class Car {
  constructor(def, track) {
    this.def = def;
    this.track = track;
    this.name = def.name;
    this.color = def.color;
    this.dark = def.dark;
    this.body = def.body;
    this.topSpeed = def.topSpeed;
    this.accel = def.accel;
    this.grip = def.grip;
    this.x = 0; this.y = 0; this.angle = 0;
    this.speed = 0;          // forward speed, px/s
    this.drift = 0;          // lateral slide velocity, px/s
    this.steer = 0;          // -1..1, smoothed
    this.lap = 0;
    this.progress = 0;       // arc distance along the track
    this.checkpoints = 0;    // 0..3, must pass 1,2,3 in order to lap
    this.finished = false;
    this.finishTime = 0;
    this.offTrack = false;
    this.scraping = false;
    this.sliding = false;
    this.isPlayer = false;
    this.nearIdx = -1;
    this.scrapeCooldown = 0;
  }

  placeOnGrid(s, lateral) {
    const p = this.track.pointAt(s);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    this.x = p.x + nx * lateral;
    this.y = p.y + ny * lateral;
    this.angle = p.angle;
    this.speed = 0;
    this.drift = 0;
    this.progress = s;
    this.lap = 0;
    this.checkpoints = 0;
    this.finished = false;
    this.nearIdx = this.track.nearest(this.x, this.y).index;
  }

  // throttle 0..1, brake 0..1, steer -1..1, dt seconds.
  update(throttle, brake, steerTarget, dt) {
    this.steer += (steerTarget - this.steer) * Math.min(1, dt * 10);
    const near = this.track.nearest(this.x, this.y, this.nearIdx);
    this.nearIdx = near.index;
    this.progress = near.s;
    this.offTrack = Math.abs(near.lateral) > TRACK_HALF_WIDTH - 4;

    const top = this.offTrack ? this.topSpeed * 0.52 : this.topSpeed;
    const acc = this.offTrack ? this.accel * 0.42 : this.accel;

    if (throttle > 0) this.speed += acc * throttle * dt;
    if (brake > 0) {
      if (this.speed > 5) this.speed -= 620 * brake * dt;
      else this.speed -= 170 * brake * dt; // reverse
    }
    // Drag and rolling resistance.
    this.speed -= this.speed * (this.offTrack ? 0.55 : 0.16) * dt;
    if (this.speed > top) this.speed = Math.max(top, this.speed - 500 * dt);
    if (this.speed < -130) this.speed = -130;

    // Steering bites harder as speed rises, then washes out at the top.
    const spd = Math.abs(this.speed);
    const steerAuthority = Math.min(1, spd / 120) * (1 - Math.min(0.45, spd / (this.topSpeed * 2.4)));
    this.angle += this.steer * this.grip * steerAuthority * dt * (this.speed < 0 ? -1 : 1);

    // Drift: only hard steering at real speed throws the tail out, and
    // only a little — a slide should read, not throw the car wide.
    // A slide also scrubs speed, so drifting costs time.
    const wantDrift = Math.abs(this.steer) > 0.7 && spd > 240
      ? this.steer * (spd - 240) * 0.22 : 0;
    this.drift += (wantDrift - this.drift) * Math.min(1, dt * 3);
    this.sliding = Math.abs(this.drift) > 26 && spd > 220;
    if (this.sliding) this.speed -= this.speed * 0.3 * dt;

    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const px = -fy;
    const py = fx;
    this.x += (fx * this.speed + px * this.drift) * dt;
    this.y += (fy * this.speed + py * this.drift) * dt;

    // Wall scrape: the track edge is a hard wall with a speed cost,
    // charged at most once per 0.15 s so a graze does not stop the car.
    const after = this.track.nearest(this.x, this.y, this.nearIdx);
    this.nearIdx = after.index;
    const limit = TRACK_HALF_WIDTH - CAR_HALF + 2;
    this.scraping = false;
    this.scrapeCooldown = Math.max(0, this.scrapeCooldown - dt);
    if (Math.abs(after.lateral) > limit) {
      const sign = after.lateral > 0 ? 1 : -1;
      const push = Math.abs(after.lateral) - limit;
      const p = this.track.pointAt(after.s);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      this.x -= nx * sign * push;
      this.y -= ny * sign * push;
      if (this.speed > 60 && this.scrapeCooldown <= 0) {
        this.speed *= 0.93;
        this.scrapeCooldown = 0.15;
        this.scraping = true;
      }
    }

    // Lap counting: checkpoints at 1/4, 1/2, 3/4, then the line.
    const L = this.track.length;
    const frac = this.progress / L;
    const want = (this.checkpoints + 1) / 4;
    if (this.checkpoints < 3 && frac >= want - 0.06 && frac < want + 0.25) {
      // Only count when crossing forward (frac close to the checkpoint).
      if (Math.abs(frac - want) < 0.09) this.checkpoints++;
    }
    if (this.checkpoints === 3 && frac < 0.06) {
      this.lap++;
      this.checkpoints = 0;
    }
  }

  // Soft circle bump against another car.
  collide(other) {
    const dx = other.x - this.x;
    const dy = other.y - this.y;
    const d = Math.hypot(dx, dy);
    const min = CAR_HALF * 2 - 2;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      this.x -= ux * push; this.y -= uy * push;
      other.x += ux * push; other.y += uy * push;
      const avg = (this.speed + other.speed) / 2;
      this.speed = this.speed * 0.85 + avg * 0.15;
      other.speed = other.speed * 0.85 + avg * 0.15;
      return true;
    }
    return false;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 3, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body by silhouette.
    ctx.fillStyle = this.color;
    ctx.strokeStyle = this.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (this.body === 'dart') {
      ctx.moveTo(21, 0);
      ctx.lineTo(10, -9); ctx.lineTo(-14, -10); ctx.lineTo(-19, -6);
      ctx.lineTo(-19, 6); ctx.lineTo(-14, 10); ctx.lineTo(10, 9);
    } else if (this.body === 'round') {
      ctx.moveTo(19, 0);
      ctx.quadraticCurveTo(14, -11, 0, -11);
      ctx.lineTo(-14, -10); ctx.quadraticCurveTo(-20, 0, -14, 10);
      ctx.lineTo(0, 11); ctx.quadraticCurveTo(14, 11, 19, 0);
    } else { // boxy
      ctx.moveTo(20, -9); ctx.lineTo(20, 9); ctx.lineTo(-18, 10);
      ctx.lineTo(-20, 7); ctx.lineTo(-20, -7); ctx.lineTo(-18, -10);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cabin + windscreen.
    ctx.fillStyle = 'rgba(18,20,28,0.9)';
    if (this.body === 'dart') {
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(2, -6); ctx.lineTo(-8, -6); ctx.lineTo(-8, 6); ctx.lineTo(2, 6); ctx.closePath(); ctx.fill();
    } else if (this.body === 'round') {
      ctx.beginPath(); ctx.ellipse(-1, 0, 9, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillRect(-10, -7, 13, 14);
    }
    // Nose stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(14, -2, 5, 4);
    // Rear wing for the dart, roof stripe for the rest.
    if (this.body === 'dart') {
      ctx.fillStyle = this.dark;
      ctx.fillRect(-21, -11, 4, 22);
    }
    ctx.restore();
  }
}
