// Everything drawn: the camera that chases the player, the world
// (track, tyre marks, cars, particles), the HUD (lap, speed, position,
// minimap) and the menu / pause / results screens. The HUD stays off
// the road: corners and edges only.

import { VIEW_W, VIEW_H, LAPS, CARS, SPEED_SCALE } from './config.js';
import { Race } from './race.js';

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cam = { x: 0, y: 0, zoom: 1 };
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = VIEW_W * dpr;
    this.canvas.height = VIEW_H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Camera: follow the player with a look-ahead down the road.
  updateCamera(race, dt) {
    const p = race.player;
    if (!p) return;
    const look = 90;
    const tx = p.x + Math.cos(p.angle) * look - VIEW_W / 2;
    const ty = p.y + Math.sin(p.angle) * look - VIEW_H / 2;
    const k = Math.min(1, dt * 4);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
  }

  snapCamera(race) {
    const p = race.player;
    if (!p) return;
    this.cam.x = p.x + Math.cos(p.angle) * 90 - VIEW_W / 2;
    this.cam.y = p.y + Math.sin(p.angle) * 90 - VIEW_H / 2;
  }

  draw(race, input, muted) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (race.state === 'menu') {
      this.drawMenu(race, input);
      return;
    }
    this.drawWorld(race);
    this.drawHud(race, input, muted);
    if (race.state === 'countdown') this.drawCountdown(race);
    if (race.state === 'finished') this.drawResults(race, input);
  }

  drawWorld(race) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(-this.cam.x, -this.cam.y);
    race.track.draw(ctx, this.cam);
    // Tyre marks.
    ctx.save();
    for (const m of race.marks) {
      ctx.globalAlpha = Math.min(0.4, m.life * 0.4);
      ctx.fillStyle = '#17171a';
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.fillRect(-7, -6, 14, 2.5);
      ctx.fillRect(-7, 4, 14, 2.5);
      ctx.restore();
    }
    ctx.restore();
    // Cars, furthest first is unnecessary — draw in grid order.
    for (const car of race.cars) car.draw(ctx);
    // Particles.
    for (const p of race.particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') {
        ctx.globalAlpha = a * 0.45;
        ctx.fillStyle = '#d8d8d8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffd76a';
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.6);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  drawHud(race, input, muted) {
    const ctx = this.ctx;
    const player = race.player;
    const pos = race.playerPosition();
    const lap = Math.min(LAPS, player.lap + 1);

    // Top-left: LAP counter + race time.
    this.panel(ctx, 16, 14, 190, 86);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('LAP', 30, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(`${lap}/${LAPS}`, 30, 42);
    ctx.fillStyle = '#c9c9c9';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(Race.formatTime(race.raceTime), 118, 30);
    if (race.bestLap) {
      ctx.fillStyle = '#8fd694';
      ctx.fillText(`BEST ${Race.formatTime(race.bestLap)}`, 118, 52);
    }
    if (race.lastLapTime) {
      ctx.fillStyle = '#c9c9c9';
      ctx.fillText(`LAST ${Race.formatTime(race.lastLapTime)}`, 118, 72);
    }

    // Top-centre: position.
    this.panel(ctx, VIEW_W / 2 - 70, 14, 140, 64);
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? '#ffd76a' : '#ffffff';
    ctx.font = 'bold 36px system-ui, sans-serif';
    ctx.fillText(ORDINAL[pos - 1], VIEW_W / 2, 28);
    ctx.fillStyle = '#c9c9c9';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`of 6 racers`, VIEW_W / 2, 62);
    const gap = race.gapToAhead();
    if (gap != null && race.state === 'racing') {
      ctx.fillStyle = '#ffd76a';
      ctx.fillText(`+${gap.toFixed(1)}s ahead`, VIEW_W / 2, 84);
    }

    // Top-right: minimap.
    race.track.drawMinimap(ctx, VIEW_W - 196, 22, 170, 128, race.cars);

    // Bottom-right: speedometer.
    const kmh = race.playerSpeedKmh();
    this.panel(ctx, VIEW_W - 216, VIEW_H - 96, 200, 82);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText(`${kmh}`, VIEW_W - 66, VIEW_H - 84);
    ctx.fillStyle = '#c9c9c9';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('km/h', VIEW_W - 30, VIEW_H - 52);
    // Throttle bar.
    const ratio = Math.min(1, Math.abs(player.speed) / player.topSpeed);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(VIEW_W - 200, VIEW_H - 30, 168, 8);
    ctx.fillStyle = player.offTrack ? '#e23b3b' : '#7bd747';
    ctx.fillRect(VIEW_W - 200, VIEW_H - 30, 168 * ratio, 8);

    // Bottom-left: hints + warnings.
    ctx.textAlign = 'left';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('↑ accelerate · ↓ brake · ← → steer · R restart · P pause', 18, VIEW_H - 22);
    if (player.offTrack && race.state === 'racing') {
      ctx.fillStyle = '#ff6b5e';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('OFF TRACK — SLOWING', 18, VIEW_H - 52);
    }
    if (player.scraping && race.state === 'racing') {
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('WALL SCRAPE!', 18, VIEW_H - 52);
    }
    if (muted) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText('muted (M)', 18, VIEW_H - 96);
    }

    // Centre banner.
    if (race.banner && race.raceTime < race.bannerUntil) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 54px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const w = ctx.measureText(race.banner).width + 60;
      ctx.fillRect(VIEW_W / 2 - w / 2, 150, w, 76);
      ctx.fillStyle = '#ffd76a';
      ctx.fillText(race.banner, VIEW_W / 2, 168);
    }
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(12,12,14,0.62)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  drawCountdown(race) {
    const ctx = this.ctx;
    const step = Math.floor(race.countdown);
    const lights = step >= 3 ? 0 : 3 - step;
    ctx.save();
    ctx.translate(VIEW_W / 2, 190);
    for (let i = 0; i < 3; i++) {
      const lit = i < lights;
      ctx.beginPath();
      ctx.arc(-70 + i * 70, 0, 26, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ff2e2e' : 'rgba(255,255,255,0.15)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (lit) {
        ctx.beginPath();
        ctx.arc(-70 + i * 70, 0, 32, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,46,46,0.5)';
        ctx.stroke();
      }
    }
    if (step >= 3) {
      ctx.fillStyle = '#7bd747';
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GO!', 0, 90);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GET READY…', 0, 70);
    }
    ctx.restore();
  }

  drawMenu(race, input) {
    const ctx = this.ctx;
    // Sunset backdrop.
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, '#2b1a2e');
    g.addColorStop(0.55, '#7a2f2b');
    g.addColorStop(0.8, '#e0703c');
    g.addColorStop(1, '#f7b733');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Sun.
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(VIEW_W - 120, 92, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,233,168,0.25)';
    ctx.beginPath();
    ctx.arc(VIEW_W - 120, 92, 84, 0, Math.PI * 2);
    ctx.fill();
    // Road ribbon at the bottom.
    ctx.fillStyle = '#3a3a40';
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.quadraticCurveTo(VIEW_W / 2, 500, VIEW_W, 580);
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.lineTo(0, VIEW_H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,228,218,0.7)';
    ctx.setLineDash([30, 30]);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 640);
    ctx.quadraticCurveTo(VIEW_W / 2, 580, VIEW_W, 660);
    ctx.stroke();
    ctx.setLineDash([]);

    // Title.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 74px system-ui, sans-serif';
    ctx.fillText('SUNSET COAST GP', VIEW_W / 2, 118);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('3 LAPS · 6 RACERS · ONE COAST ROAD', VIEW_W / 2, 158);

    // Car select cards.
    const cardW = 250, cardH = 190, gap = 30;
    const total = cardW * 3 + gap * 2;
    const x0 = (VIEW_W - total) / 2;
    CARS.forEach((car, i) => {
      const x = x0 + i * (cardW + gap);
      const y = 210;
      const selected = race.carIndex === i;
      const hover = input.hoverButton(`car-${i}`);
      ctx.fillStyle = selected ? 'rgba(255,215,106,0.92)' : hover ? 'rgba(255,255,255,0.85)' : 'rgba(16,16,20,0.78)';
      ctx.fillRect(x, y, cardW, cardH);
      ctx.strokeStyle = selected ? '#ffd76a' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = selected ? 4 : 2;
      ctx.strokeRect(x + 1, y + 1, cardW - 2, cardH - 2);
      input.registerButton(x, y, cardW, cardH, `car-${i}`);
      const fg = selected ? '#1a1a1a' : '#ffffff';
      const sub = selected ? '#4a3a10' : '#c9c9c9';
      ctx.fillStyle = fg;
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillText(car.name, x + cardW / 2, y + 44);
      // Car silhouette, drawn large.
      ctx.save();
      ctx.translate(x + cardW / 2, y + 105);
      ctx.rotate(0);
      ctx.scale(2.4, 2.4);
      this.drawCarShape(ctx, car);
      ctx.restore();
      ctx.fillStyle = sub;
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(car.blurb, x + cardW / 2, y + 160);
      ctx.fillStyle = fg;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(`TOP ${Math.round(car.topSpeed * SPEED_SCALE)} km/h`, x + cardW / 2, y + 182);
    });

    // Start button.
    const bw = 320, bh = 64;
    const bx = VIEW_W / 2 - bw / 2, by = 450;
    const hover = input.hoverButton('start');
    ctx.fillStyle = hover ? '#ffcf4d' : '#ffd76a';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#1a1a1a';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('START RACE', VIEW_W / 2, by + 42);
    input.registerButton(bx, by, bw, bh, 'start');
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD to drive · click a car to pick it · press 1, 2 or 3', VIEW_W / 2, 556);
    ctx.fillText('Brake early for the hairpin — the field stays close all race.', VIEW_W / 2, 584);
  }

  drawCarShape(ctx, car) {
    ctx.fillStyle = car.color;
    ctx.strokeStyle = car.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (car.body === 'dart') {
      ctx.moveTo(21, 0); ctx.lineTo(10, -9); ctx.lineTo(-14, -10); ctx.lineTo(-19, -6);
      ctx.lineTo(-19, 6); ctx.lineTo(-14, 10); ctx.lineTo(10, 9);
    } else if (car.body === 'round') {
      ctx.moveTo(19, 0);
      ctx.quadraticCurveTo(14, -11, 0, -11);
      ctx.lineTo(-14, -10); ctx.quadraticCurveTo(-20, 0, -14, 10);
      ctx.lineTo(0, 11); ctx.quadraticCurveTo(14, 11, 19, 0);
    } else {
      ctx.moveTo(20, -9); ctx.lineTo(20, 9); ctx.lineTo(-18, 10);
      ctx.lineTo(-20, 7); ctx.lineTo(-20, -7); ctx.lineTo(-18, -10);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(18,20,28,0.9)';
    if (car.body === 'dart') {
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(2, -6); ctx.lineTo(-8, -6); ctx.lineTo(-8, 6); ctx.lineTo(2, 6); ctx.closePath(); ctx.fill();
    } else if (car.body === 'round') {
      ctx.beginPath(); ctx.ellipse(-1, 0, 9, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillRect(-10, -7, 13, 14);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(14, -2, 5, 4);
  }

  drawResults(race, input) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10,10,12,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const w = 560, h = 420;
    const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
    ctx.fillStyle = '#141419';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('RACE RESULTS', VIEW_W / 2, y + 52);
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px system-ui, sans-serif';
    race.results.forEach((r, i) => {
      const ry = y + 96 + i * 40;
      ctx.fillStyle = r.isPlayer ? '#ffd76a' : '#ffffff';
      ctx.fillText(`${r.pos}.`, x + 40, ry);
      ctx.fillStyle = r.color;
      ctx.fillRect(x + 78, ry - 14, 22, 14);
      ctx.fillStyle = r.isPlayer ? '#ffd76a' : '#e8e8e8';
      ctx.fillText(r.name, x + 112, ry);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c9c9c9';
      ctx.fillText(Race.formatTime(r.time), x + w - 40, ry);
      ctx.textAlign = 'left';
    });
    if (race.bestLap) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#8fd694';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`Your best lap: ${Race.formatTime(race.bestLap)}`, VIEW_W / 2, y + 96 + 6 * 40 + 8);
    }
    // Buttons.
    const bw = 200, bh = 52;
    const bx1 = VIEW_W / 2 - bw - 12, bx2 = VIEW_W / 2 + 12;
    const by = y + h - 72;
    const h1 = input.hoverButton('again');
    ctx.fillStyle = h1 ? '#ffcf4d' : '#ffd76a';
    ctx.fillRect(bx1, by, bw, bh);
    ctx.fillStyle = '#1a1a1a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RACE AGAIN (R)', bx1 + bw / 2, by + 35);
    input.registerButton(bx1, by, bw, bh, 'again');
    const h2 = input.hoverButton('menu');
    ctx.fillStyle = h2 ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.12)';
    ctx.fillRect(bx2, by, bw, bh);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('CHANGE CAR (Esc)', bx2 + bw / 2, by + 35);
    input.registerButton(bx2, by, bw, bh, 'menu');
  }

  drawPaused() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10,10,12,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.fillStyle = '#c9c9c9';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart · M to mute', VIEW_W / 2, VIEW_H / 2 + 34);
  }
}
