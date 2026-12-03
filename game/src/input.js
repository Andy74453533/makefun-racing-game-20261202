// Keyboard and mouse input: arrows/WASD to drive, R to restart,
// P to pause, M to mute, Enter/click to confirm menu buttons.
// Buttons are rectangles the game registers each frame; clicks are
// matched against the last frame's list.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false };
    this.buttons = [];
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key.toLowerCase());
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
      this.mouse.clicked = true;
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  get up() { return this.keys.has('arrowup') || this.keys.has('w'); }
  get down() { return this.keys.has('arrowdown') || this.keys.has('s'); }
  get left() { return this.keys.has('arrowleft') || this.keys.has('a'); }
  get right() { return this.keys.has('arrowright') || this.keys.has('d'); }

  wasPressed(key) {
    return this.pressed.has(key.toLowerCase());
  }

  // Call once per frame after the game has read input.
  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
    this.buttons = [];
  }

  registerButton(x, y, w, h, id) {
    this.buttons.push({ x, y, w, h, id });
  }

  clickedButton(id) {
    if (!this.mouse.clicked) return false;
    const b = this.buttons.find((btn) => btn.id === id);
    return !!b && this.mouse.x >= b.x && this.mouse.x <= b.x + b.w
      && this.mouse.y >= b.y && this.mouse.y <= b.y + b.h;
  }

  hoverButton(id) {
    const b = this.buttons.find((btn) => btn.id === id);
    return !!b && this.mouse.x >= b.x && this.mouse.x <= b.x + b.w
      && this.mouse.y >= b.y && this.mouse.y <= b.y + b.h;
  }
}
