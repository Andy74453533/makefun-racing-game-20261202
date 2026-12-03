// Sunset Coast GP — tuning, cars, drivers and the track layout.
// One job: every number the rest of the game reads, in one place.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LAPS = 3;
export const TRACK_HALF_WIDTH = 52;
export const CAR_HALF = 15;

// The circuit: a closed loop of control points (world units) through a
// Catmull-Rom spline. A long sunset straight, a cliff hairpin, a fast
// sweeper, then a tight ess-section back onto the straight.
export const TRACK_POINTS = [
  [2000, 2140], [2700, 2050], [3300, 1980], [3680, 1800], [3760, 1450],
  [3520, 1120], [3050, 950], [2500, 900], [1980, 1000], [1650, 1250],
  [1450, 1580], [1620, 1850], [1150, 1920], [650, 2000], [700, 2200],
  [1200, 2240],
];

// Cars the player can pick. Same physics family, different trade-offs,
// and a different silhouette each so rivals are told apart at a glance.
export const CARS = [
  {
    id: 'kestrel', name: 'KESTREL', color: '#e23b3b', dark: '#8f1d1d',
    topSpeed: 465, accel: 305, grip: 2.45, body: 'dart',
    blurb: 'Top speed, late braking.',
  },
  {
    id: 'comet', name: 'COMET', color: '#3b7de2', dark: '#1d4a8f',
    topSpeed: 432, accel: 348, grip: 2.55, body: 'round',
    blurb: 'Quick off the line.',
  },
  {
    id: 'badger', name: 'BADGER', color: '#e8b13c', dark: '#8f6a17',
    topSpeed: 412, accel: 322, grip: 2.85, body: 'boxy',
    blurb: 'Grips like glue.',
  },
];

// Rival drivers: name, colour, car shape and a skill number (0..1).
// Skill sets their corner speed and how cleanly they hold a line.
export const RIVALS = [
  { name: 'MIRA',  color: '#2ec4b6', dark: '#14685f', body: 'dart',  skill: 0.93 },
  { name: 'JUNO',  color: '#9b5de5', dark: '#5a2d8f', body: 'round', skill: 0.88 },
  { name: 'PIP',   color: '#f15bb5', dark: '#8f2a6b', body: 'boxy',  skill: 0.84 },
  { name: 'ROOK',  color: '#7bd747', dark: '#3f7a1e', body: 'dart',  skill: 0.79 },
  { name: 'SABLE', color: '#f4842c', dark: '#8f4a12', body: 'round', skill: 0.74 },
];

export const PLAYER_COLORS = ['#e23b3b', '#3b7de2', '#e8b13c'];

// Speed shown on the HUD: world units per second -> km/h.
export const SPEED_SCALE = 0.62;
