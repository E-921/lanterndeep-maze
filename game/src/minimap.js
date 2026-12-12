// The chart of the depth: a parchment map that fills in tile by tile as
// the lantern passes. Explored corridors are inked, walls the keeper has
// seen are hatched stone, and everything else stays dark and uncharted.
// The exit, unclaimed tide-keys and hunting wardens are marked once seen.

import { TILE } from "./maze-gen.js";

export class ChartMap {
  constructor(maze) {
    this.maze = maze;
    this.seen = new Uint8Array(maze.tilesWide * maze.tilesHigh);
    this.floorSeen = 0;
    this.floorTotal = 0;
    for (const tile of maze.tiles) if (tile !== TILE.WALL) this.floorTotal++;
  }

  // The lantern reveals a disc of tiles, a little farther down corridors.
  revealAround(tileX, tileY, radius = 3.4) {
    const { tilesWide, tilesHigh, tiles } = this.maze;
    const r = Math.ceil(radius);
    for (let y = tileY - r; y <= tileY + r; y++) {
      for (let x = tileX - r; x <= tileX + r; x++) {
        if (x < 0 || y < 0 || x >= tilesWide || y >= tilesHigh) continue;
        const dx = x - tileX, dy = y - tileY;
        if (dx * dx + dy * dy > radius * radius + 1.5) continue;
        const at = y * tilesWide + x;
        if (!this.seen[at]) {
          this.seen[at] = 1;
          if (tiles[at] !== TILE.WALL) this.floorSeen++;
        }
      }
    }
  }

  chartedRatio() {
    return this.floorTotal === 0 ? 0 : this.floorSeen / this.floorTotal;
  }

  hasSeen(tileX, tileY) {
    if (tileX < 0 || tileY < 0 || tileX >= this.maze.tilesWide || tileY >= this.maze.tilesHigh) return false;
    return this.seen[tileY * this.maze.tilesWide + tileX] === 1;
  }

  draw(ctx, state) {
    const { maze } = this;
    const width = ctx.canvas.width;
    const height = ctx.canvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#0a1510";
    ctx.fillRect(0, 0, width, height);

    const cell = Math.min(width / maze.tilesWide, height / maze.tilesHigh);
    const offsetX = (width - cell * maze.tilesWide) / 2;
    const offsetY = (height - cell * maze.tilesHigh) / 2;
    const palette = state.palette;

    for (let y = 0; y < maze.tilesHigh; y++) {
      for (let x = 0; x < maze.tilesWide; x++) {
        const at = y * maze.tilesWide + x;
        if (!this.seen[at]) continue;
        const tile = maze.tiles[at];
        const px = offsetX + x * cell;
        const py = offsetY + y * cell;
        if (tile === TILE.WALL) {
          ctx.fillStyle = palette.wallFace;
          ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
        } else if (tile === TILE.POOL) {
          ctx.fillStyle = palette.water;
          ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
        } else if (tile === TILE.GATE) {
          ctx.fillStyle = state.gateOpen ? "#ff8a66" : "#c93a24";
          ctx.fillRect(px - 1, py - 1, cell + 2, cell + 2);
        } else {
          ctx.fillStyle = "#e8d9ae";
          ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
        }
      }
    }

    // Chalk marks the keeper left behind.
    ctx.fillStyle = "#fffdf4";
    for (const mark of state.chalkMarks) {
      const px = offsetX + (mark.x + 0.5) * cell;
      const py = offsetY + (mark.y + 0.5) * cell;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.6, cell * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }

    // Unclaimed tide-keys, once charted.
    for (const key of maze.keys) {
      if (key.taken || !this.hasSeen(key.x, key.y)) continue;
      const px = offsetX + (key.x + 0.5) * cell;
      const py = offsetY + (key.y + 0.5) * cell;
      ctx.fillStyle = "#f4c95d";
      ctx.strokeStyle = "#8a6420";
      ctx.lineWidth = 1;
      const s = Math.max(3, cell * 0.42);
      ctx.beginPath();
      ctx.moveTo(px, py - s);
      ctx.lineTo(px + s * 0.8, py);
      ctx.lineTo(px, py + s);
      ctx.lineTo(px - s * 0.8, py);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // The exit star is always charted: the keeper knows where the gate is,
    // just not the way through. That is the whole game.
    const exitPx = offsetX + (maze.exit.x + 0.5) * cell;
    const exitPy = offsetY + (maze.exit.y + 0.5) * cell;
    drawStar(ctx, exitPx, exitPy, Math.max(6, cell * 0.85), "#ff5a3c", "#ffd9c9");

    // Hunting wardens show as red eyes on the chart.
    for (const warden of state.wardens) {
      if (!warden.hunting && !this.hasSeen(Math.floor(warden.x), Math.floor(warden.y))) continue;
      const px = offsetX + warden.x * cell;
      const py = offsetY + warden.y * cell;
      ctx.fillStyle = "#e04a3a";
      ctx.strokeStyle = "#5e1710";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(3, cell * 0.36), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // The keeper, with a lantern halo.
    const keeperPx = offsetX + state.keeper.x * cell;
    const keeperPy = offsetY + state.keeper.y * cell;
    const halo = ctx.createRadialGradient(keeperPx, keeperPy, 0, keeperPx, keeperPy, cell * 2.4);
    halo.addColorStop(0, "rgba(255, 233, 168, 0.55)");
    halo.addColorStop(1, "rgba(255, 233, 168, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(keeperPx, keeperPy, cell * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff6dc";
    ctx.strokeStyle = "#8a6420";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(keeperPx, keeperPy, Math.max(3.4, cell * 0.4), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawStar(ctx, cx, cy, radius, fill, stroke) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}
