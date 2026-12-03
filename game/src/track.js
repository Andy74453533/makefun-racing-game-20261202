// The circuit geometry: a Catmull-Rom spline through the control points,
// sampled densely so the game can ask "where is the track at distance s"
// and "how far along am I" in constant-ish time.

import { TRACK_POINTS, TRACK_HALF_WIDTH } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    const pts = TRACK_POINTS;
    const n = pts.length;
    this.samples = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
        const [x, y] = catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT);
        this.samples.push({ x, y, angle: 0, s: 0 });
      }
    }
    // Cumulative distance and heading per sample.
    let total = 0;
    for (let i = 0; i < this.samples.length; i++) {
      const a = this.samples[i];
      const b = this.samples[(i + 1) % this.samples.length];
      a.angle = Math.atan2(b.y - a.y, b.x - a.x);
      a.s = total;
      total += Math.hypot(b.x - a.x, b.y - a.y);
    }
    this.length = total;
    this.count = this.samples.length;
    // World bounds, for the grass backdrop and the minimap.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of this.samples) {
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
    }
    this.bounds = { minX: minX - 260, minY: minY - 260, maxX: maxX + 260, maxY: maxY + 260 };
  }

  wrap(s) {
    s %= this.length;
    return s < 0 ? s + this.length : s;
  }

  // Centreline point at arc distance s (0..length). Samples are not
  // evenly spaced in arc length (each spline segment gets the same
  // count), so find the segment by binary search over the samples'
  // cumulative distances instead of assuming a uniform index.
  pointAt(s) {
    s = this.wrap(s);
    let lo = 0;
    let hi = this.count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.samples[mid].s <= s) lo = mid;
      else hi = mid - 1;
    }
    const a = this.samples[lo];
    const b = this.samples[(lo + 1) % this.count];
    const span = b.s >= a.s ? b.s - a.s : (this.length - a.s) + b.s;
    const t = span > 0 ? Math.min(1, Math.max(0, (s - a.s + (s < a.s ? this.length : 0)) / span)) : 0;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    return { x, y, angle };
  }

  // Nearest centreline distance for a world point, plus lateral offset.
  // Returns { s, dist, lateral, index } where lateral is signed (left
  // negative). `hint` is the sample index found last frame: the track
  // doubles back on itself near the hairpins, so a car must keep its
  // nearest point continuous instead of snapping to the other arm.
  nearest(x, y, hint = -1) {
    let best = -1;
    let bestD = Infinity;
    const scan = (i) => {
      const s = this.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    };
    if (hint >= 0) {
      for (let k = -30; k <= 30; k++) scan((hint + k + this.count) % this.count);
      // The car went somewhere unexpected: fall back to a global search.
      if (bestD > 200 * 200) {
        best = -1; bestD = Infinity;
        for (let i = 0; i < this.count; i += 6) scan(i);
        for (let k = -8; k <= 8; k++) scan((best + k + this.count) % this.count);
      }
    } else {
      for (let i = 0; i < this.count; i += 6) scan(i);
      for (let k = -8; k <= 8; k++) scan((best + k + this.count) % this.count);
    }
    const c = this.samples[best];
    const dx = x - c.x;
    const dy = y - c.y;
    const nx = Math.cos(c.angle + Math.PI / 2);
    const ny = Math.sin(c.angle + Math.PI / 2);
    const lateral = dx * nx + dy * ny;
    return { s: c.s, dist: Math.sqrt(bestD), lateral, index: best };
  }

  // Curvature ahead of distance s: average signed turn over the next span.
  curvatureAhead(s, span = 260) {
    const a = this.pointAt(s).angle;
    const b = this.pointAt(s + span).angle;
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d / span;
  }

  // Draw the whole circuit: grass, asphalt ribbon, kerbs, start line.
  draw(ctx, cam) {
    const { minX, minY, maxX, maxY } = this.bounds;
    // Grass base.
    const g = ctx.createLinearGradient(minX, minY, maxX, maxY);
    g.addColorStop(0, '#4a7a3a');
    g.addColorStop(0.5, '#3f6d33');
    g.addColorStop(1, '#557f3d');
    ctx.fillStyle = g;
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

    // Mown stripes across the grass, fixed in world space.
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    const stripe = 260;
    for (let x = minX - ((minX % stripe) + stripe) % stripe; x < maxX; x += stripe * 2) {
      ctx.fillRect(x, minY, stripe, maxY - minY);
    }
    ctx.restore();

    this.drawRibbon(ctx, TRACK_HALF_WIDTH + 14, '#c8352e'); // red/white kerb base
    this.drawRibbon(ctx, TRACK_HALF_WIDTH + 6, '#e8e4da');  // kerb edge
    this.drawRibbon(ctx, TRACK_HALF_WIDTH, '#3a3a40');      // asphalt
    this.drawRibbon(ctx, TRACK_HALF_WIDTH - 10, '#41414a'); // inner asphalt tint
    // Centre dashes.
    ctx.save();
    ctx.strokeStyle = 'rgba(232,228,218,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    this.traceCentre(ctx);
    ctx.stroke();
    ctx.restore();

    this.drawStartLine(ctx);
    this.drawCornerMarkers(ctx);
  }

  drawRibbon(ctx, half, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(this.samples[0].x, this.samples[0].y);
    for (let i = 1; i <= this.count; i++) {
      const s = this.samples[i % this.count];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      ctx.lineTo(s.x + nx * half, s.y + ny * half);
    }
    for (let i = this.count; i >= 0; i--) {
      const s = this.samples[i % this.count];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      ctx.lineTo(s.x - nx * half, s.y - ny * half);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  traceCentre(ctx) {
    ctx.moveTo(this.samples[0].x, this.samples[0].y);
    for (let i = 1; i <= this.count; i++) {
      const s = this.samples[i % this.count];
      ctx.lineTo(s.x, s.y);
    }
  }

  drawStartLine(ctx) {
    const p = this.pointAt(0);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const half = TRACK_HALF_WIDTH;
    ctx.save();
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 8; col++) {
        const t = -half + (col + 0.5) * (half * 2 / 8);
        const along = row * 9 - 9;
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f5f2ea' : '#16161a';
        ctx.fillRect(p.x + nx * t + Math.cos(p.angle) * along - 4, p.y + ny * t + Math.sin(p.angle) * along - 4, 9, 9);
      }
    }
    ctx.restore();
  }

  // Numbered corner boards at the sharpest bends, so the track reads.
  drawCornerMarkers(ctx) {
    const spots = [
      { s: 0.10, label: 'T1' }, { s: 0.28, label: 'HAIRPIN' },
      { s: 0.62, label: 'ESSES' }, { s: 0.85, label: 'LAST TURN' },
    ];
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 20px system-ui, sans-serif';
    for (const spot of spots) {
      const p = this.pointAt(this.length * spot.s);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      const bx = p.x + nx * (TRACK_HALF_WIDTH + 42);
      const by = p.y + ny * (TRACK_HALF_WIDTH + 42);
      ctx.fillStyle = 'rgba(20,18,16,0.75)';
      const w = ctx.measureText(spot.label).width + 18;
      ctx.fillRect(bx - w / 2, by - 15, w, 30);
      ctx.fillStyle = '#ffd76a';
      ctx.fillText(spot.label, bx, by + 1);
    }
    ctx.restore();
  }

  // Minimap: track outline into a box, returning the scale used.
  drawMinimap(ctx, x, y, w, h, cars) {
    const { minX, minY, maxX, maxY } = this.bounds;
    const sx = w / (maxX - minX);
    const sy = h / (maxY - minY);
    const scale = Math.min(sx, sy);
    const ox = x + (w - (maxX - minX) * scale) / 2;
    const oy = y + (h - (maxY - minY) * scale) / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(12,12,14,0.72)';
    ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
    ctx.strokeStyle = '#e8e4da';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= this.count; i += 4) {
      const s = this.samples[i % this.count];
      const px = ox + (s.x - minX) * scale;
      const py = oy + (s.y - minY) * scale;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    for (const car of cars) {
      const px = ox + (car.x - minX) * scale;
      const py = oy + (car.y - minY) * scale;
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
      ctx.beginPath();
      ctx.arc(px, py, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
