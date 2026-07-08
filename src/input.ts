// Keyboard input. Tracks held keys plus a per-frame "just pressed" set for
// discrete actions (menu navigation, pause, torpedo).

export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();

  constructor(target: Window | HTMLElement = window) {
    target.addEventListener("keydown", (e) => this.onKeyDown(e as KeyboardEvent));
    target.addEventListener("keyup", (e) => this.onKeyUp(e as KeyboardEvent));
    window.addEventListener("blur", () => this.down.clear());
  }

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    // Prevent the page from scrolling on arrows/space.
    if (
      code === "ArrowUp" ||
      code === "ArrowDown" ||
      code === "ArrowLeft" ||
      code === "ArrowRight" ||
      code === "Space"
    ) {
      e.preventDefault();
    }
    if (!this.down.has(code)) this.pressed.add(code);
    this.down.add(code);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.down.delete(e.code);
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  justPressed(...codes: string[]): boolean {
    return codes.some((c) => this.pressed.has(c));
  }

  // Call once per rendered frame after the game has read discrete input.
  endFrame(): void {
    this.pressed.clear();
  }
}
