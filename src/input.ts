/** Keyboard + mouse state. Mouse coordinates are in CSS pixels relative to the canvas. */
export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  mouseDown = false;
  /** Mouse movement accumulated since the last `consumeLook()` (for 3D mouse-look). */
  private lookDX = 0;
  private lookDY = 0;
  /** Called on the first user gesture (used to unlock audio). */
  onGesture: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      this.onGesture?.();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
    });
    window.addEventListener('mousemove', (e) => {
      // Browsers can report one huge jump when pointer lock engages or the page re-lays out under
      // the cursor; real look movement never moves that far in one event, so drop it.
      const mx = e.movementX || 0;
      const my = e.movementY || 0;
      if (Math.abs(mx) < 250 && Math.abs(my) < 250) {
        this.lookDX += mx;
        this.lookDY += my;
      }
      const r = canvas.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.onGesture?.();
      if (e.button === 0) this.mouseDown = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  down(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  wasPressed(...codes: string[]): boolean {
    return codes.some((c) => this.pressed.has(c));
  }

  consumeLook(): { dx: number; dy: number } {
    const look = { dx: this.lookDX, dy: this.lookDY };
    this.lookDX = 0;
    this.lookDY = 0;
    return look;
  }

  /** Forget held buttons, e.g. after a menu click so it doesn't fire a shot. */
  releaseAll(): void {
    this.mouseDown = false;
    this.pressed.clear();
  }

  endFrame(): void {
    this.pressed.clear();
  }
}
