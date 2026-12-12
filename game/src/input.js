// Keyboard and mouse for Lanterndeep. Held keys walk; a click on a corridor
// sets a route the keeper walks, and hovering previews that route in chalk
// dots, so the mouse is a real second way to play, not a decoration.

const KEY_DIRECTIONS = {
  KeyW: { x: 0, y: -1 }, ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 }, ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 }, ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};

export class KeeperInput {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.held = new Set();
    this.hoverTile = null;
    this.bindKeyboard();
    this.bindMouse();
  }

  bindKeyboard() {
    window.addEventListener("keydown", (event) => {
      if (KEY_DIRECTIONS[event.code] || event.code === "Space") event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      if (event.code === "Space") this.handlers.onChalk?.();
      if (event.code === "KeyP" || event.code === "Escape") this.handlers.onPauseToggle?.();
      if (event.code === "KeyR") this.handlers.onRestart?.();
      if (event.code === "KeyM") this.handlers.onMuteToggle?.();
      if (event.code === "Enter") this.handlers.onConfirm?.();
      this.handlers.onAnyKey?.();
    });
    window.addEventListener("keyup", (event) => this.held.delete(event.code));
    window.addEventListener("blur", () => this.held.clear());
  }

  bindMouse() {
    const tileFromEvent = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = (event.clientX - rect.left) * (this.canvas.width / rect.width);
      const py = (event.clientY - rect.top) * (this.canvas.height / rect.height);
      return this.handlers.pixelToTile?.(px, py) || null;
    };
    this.canvas.addEventListener("mousemove", (event) => {
      this.hoverTile = tileFromEvent(event);
      this.handlers.onHoverTile?.(this.hoverTile);
    });
    this.canvas.addEventListener("mouseleave", () => {
      this.hoverTile = null;
      this.handlers.onHoverTile?.(null);
    });
    this.canvas.addEventListener("click", (event) => {
      const tile = tileFromEvent(event);
      if (tile) this.handlers.onClickTile?.(tile);
      this.handlers.onAnyKey?.();
    });
  }

  moveVector() {
    let x = 0, y = 0;
    for (const code of this.held) {
      const dir = KEY_DIRECTIONS[code];
      if (dir) { x += dir.x; y += dir.y; }
    }
    return { x, y };
  }

  dashHeld() {
    return this.held.has("ShiftLeft") || this.held.has("ShiftRight");
  }
}
