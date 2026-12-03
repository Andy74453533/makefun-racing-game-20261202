// Sunset Coast GP — bootstrap and game loop.
// One job: own the frame, wire input to the race, and hand drawing to
// the renderer. The race, track, cars and sound live in their own files.

import { VIEW_W, VIEW_H, CARS } from './config.js';
import { Track } from './track.js';
import { Race } from './race.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot, shotFromUrl } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = new Track();
const sound = new SoundBank();
const race = new Race(track, sound);
const renderer = new Renderer(canvas);
const input = new Input(canvas);

let paused = false;
let muted = false;
let lastStatus = '';
let shotMode = false;

function announce(text) {
  if (text !== lastStatus) {
    status.textContent = text;
    lastStatus = text;
  }
}

function handleMenuInput() {
  if (input.wasPressed('1')) race.carIndex = 0;
  if (input.wasPressed('2')) race.carIndex = 1;
  if (input.wasPressed('3')) race.carIndex = 2;
  if (input.wasPressed('arrowleft')) race.carIndex = (race.carIndex + 2) % CARS.length;
  if (input.wasPressed('arrowright')) race.carIndex = (race.carIndex + 1) % CARS.length;
  for (let i = 0; i < CARS.length; i++) {
    if (input.clickedButton(`car-${i}`)) {
      race.carIndex = i;
      sound.ensure();
    }
  }
  if (input.clickedButton('start') || input.wasPressed('enter') || input.wasPressed(' ')) {
    sound.ensure();
    race.startCountdown();
  }
}

function handleRaceInput() {
  if (input.wasPressed('p') || input.wasPressed('escape')) {
    if (race.state === 'finished') {
      race.state = 'menu';
      sound.engineOff();
    } else {
      paused = !paused;
      if (paused) sound.engineOff();
    }
  }
  if (input.wasPressed('m')) {
    muted = sound.toggleMute();
  }
  if (input.wasPressed('r')) {
    paused = false;
    race.startCountdown();
  }
  if (race.state === 'finished') {
    if (input.clickedButton('again') || input.wasPressed('r')) {
      race.startCountdown();
    }
    if (input.clickedButton('menu') || input.wasPressed('escape')) {
      race.state = 'menu';
      sound.engineOff();
    }
  }
}

function tick(dt) {
  if (race.state === 'menu') {
    handleMenuInput();
  } else {
    handleRaceInput();
    if (!paused) {
      if (race.state === 'racing' || race.state === 'countdown') {
        race.update(dt, input);
      }
      renderer.updateCamera(race, dt);
    }
  }
  renderer.draw(race, input, muted);
  if (paused) renderer.drawPaused();
  input.endFrame();

  // Screen-reader status line.
  if (race.state === 'menu') announce('Sunset Coast GP menu. Pick a car, then start the race.');
  else if (race.state === 'countdown') announce('Race starting. Lights counting down.');
  else if (race.state === 'racing') {
    announce(`Lap ${Math.min(3, race.player.lap + 1)} of 3. Position ${race.playerPosition()} of 6. ${race.playerSpeedKmh()} kilometres per hour.`);
  } else if (race.state === 'finished') {
    announce(`Race finished. You placed ${race.playerPosition()} of 6.`);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000 || 0.016);
  lastNow = now;
  tick(dt);
  requestAnimationFrame(frame);
}

let lastNow = performance.now();

// Staged screenshot mode: build the scene, render one frame, stop.
const shot = shotFromUrl();
if (shot) {
  shotMode = true;
  renderer.resize();
  race.buildGrid();
  stageShot(race, shot);
  renderer.snapCamera(race);
  renderer.draw(race, input, muted);
} else {
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  race.buildGrid();
  requestAnimationFrame(frame);
}
