// Drawing Lanterndeep: pseudo-3D stone walls with brass trim, flooded
// floors, a lantern-lit keeper, crab-legged brass wardens, tide-keys that
// bob and glint, and a coral exit gate with a light shaft. Everything is
// canvas vector work in the depth's palette, so corridors read at a glance
// and the exit stays findable from across the maze.

import { TILE, hashTile } from "./maze-gen.js";

export const TILE_PX = 46;

export function cameraFor(state, canvas) {
  const viewTilesX = canvas.width / TILE_PX;
  const viewTilesY = canvas.height / TILE_PX;
  const maxX = Math.max(0, state.maze.tilesWide - viewTilesX);
  const maxY = Math.max(0, state.maze.tilesHigh - viewTilesY);
  const camX = Math.min(Math.max(state.keeper.x - viewTilesX / 2, 0), maxX);
  const camY = Math.min(Math.max(state.keeper.y - viewTilesY / 2, 0), maxY);
  return { x: camX, y: camY, viewTilesX, viewTilesY };
}

export function drawScene(ctx, state, nowMs) {
  const { maze, palette } = state;
  const camera = cameraFor(state, ctx.canvas);
  const shake = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 10 : 0;
  const toPx = (tileX) => (tileX - camera.x) * TILE_PX + shake;
  const toPy = (tileY) => (tileY - camera.y) * TILE_PX + shakeY;

  ctx.fillStyle = "#08110d";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  const firstX = Math.max(0, Math.floor(camera.x) - 1);
  const firstY = Math.max(0, Math.floor(camera.y) - 1);
  const lastX = Math.min(maze.tilesWide - 1, Math.ceil(camera.x + camera.viewTilesX) + 1);
  const lastY = Math.min(maze.tilesHigh - 1, Math.ceil(camera.y + camera.viewTilesY) + 1);

  for (let y = firstY; y <= lastY; y++) {
    for (let x = firstX; x <= lastX; x++) {
      const tile = maze.tiles[y * maze.tilesWide + x];
      if (tile !== TILE.WALL) drawFloorTile(ctx, state, x, y, toPx(x), toPy(y), nowMs);
    }
  }

  drawRoutePreview(ctx, state, toPx, toPy);
  drawChalkMarks(ctx, state, toPx, toPy);
  for (const shard of maze.shards) {
    if (!shard.taken) drawShard(ctx, state, shard, toPx(shard.x + 0.5), toPy(shard.y + 0.5), nowMs);
  }
  for (const key of maze.keys) {
    if (!key.taken) drawTideKey(ctx, state, key, toPx(key.x + 0.5), toPy(key.y + 0.5), nowMs);
  }
  // Walls draw after floors, sorted by row, so south faces overlap the
  // corridor below and the maze gains its carved-stone depth.
  for (let y = firstY; y <= lastY; y++) {
    for (let x = firstX; x <= lastX; x++) {
      if (maze.tiles[y * maze.tilesWide + x] === TILE.WALL) {
        drawWallTile(ctx, state, x, y, toPx(x), toPy(y));
      }
    }
  }

  drawExitGate(ctx, state, toPx(maze.exit.x), toPy(maze.exit.y), nowMs);

  const actors = [
    ...state.wardens.map((warden) => ({ kind: "warden", body: warden, sortY: warden.y })),
    { kind: "keeper", body: state.keeper, sortY: state.keeper.y },
  ].sort((a, b) => a.sortY - b.sortY);
  for (const actor of actors) {
    if (actor.kind === "warden") {
      drawWarden(ctx, state, actor.body, toPx(actor.body.x), toPy(actor.body.y), nowMs);
    } else {
      drawKeeper(ctx, state, toPx(state.keeper.x), toPy(state.keeper.y), nowMs);
    }
  }

  drawParticles(ctx, state, toPx, toPy);
  drawLanternLight(ctx, state, toPx(state.keeper.x), toPy(state.keeper.y), nowMs);
  drawFloatingTexts(ctx, state, toPx, toPy);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(224, 74, 58, ${Math.min(0.4, state.flash * 0.55)})`;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  return camera;
}

function drawFloorTile(ctx, state, tileX, tileY, px, py, nowMs) {
  const { palette, maze } = state;
  const tile = maze.tiles[tileY * maze.tilesWide + tileX];
  const checker = (tileX + tileY) % 2 === 0;
  ctx.fillStyle = checker ? palette.floorA : palette.floorB;
  ctx.fillRect(px, py, TILE_PX + 1, TILE_PX + 1);
  ctx.strokeStyle = palette.floorLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1);

  const detail = hashTile(tileX, tileY, maze.seed);
  if (detail > 0.86) {
    // A brass drain grate set into the stone.
    ctx.strokeStyle = "rgba(217, 164, 65, 0.5)";
    ctx.lineWidth = 2;
    const gx = px + TILE_PX * 0.32, gy = py + TILE_PX * 0.32, gs = TILE_PX * 0.36;
    ctx.strokeRect(gx, gy, gs, gs);
    ctx.beginPath();
    ctx.moveTo(gx + gs / 3, gy); ctx.lineTo(gx + gs / 3, gy + gs);
    ctx.moveTo(gx + (gs * 2) / 3, gy); ctx.lineTo(gx + (gs * 2) / 3, gy + gs);
    ctx.stroke();
  } else if (detail < 0.12) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
    ctx.beginPath();
    ctx.ellipse(px + TILE_PX * (0.3 + detail), py + TILE_PX * 0.62, TILE_PX * 0.2, TILE_PX * 0.1, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (tile === TILE.POOL) {
    const ripple = Math.sin(nowMs / 480 + tileX * 1.3 + tileY * 2.1) * 2;
    ctx.fillStyle = palette.water;
    ctx.globalAlpha = 0.62;
    ctx.beginPath();
    ctx.ellipse(px + TILE_PX / 2, py + TILE_PX / 2, TILE_PX * 0.5, TILE_PX * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = "#cfeef7";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(px + TILE_PX / 2, py + TILE_PX / 2, TILE_PX * 0.3 + ripple, TILE_PX * 0.2 + ripple * 0.5, 0, 0.3, Math.PI * 1.25);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawWallTile(ctx, state, tileX, tileY, px, py) {
  const { palette, maze } = state;
  const southOpen = tileY + 1 < maze.tilesHigh &&
    maze.tiles[(tileY + 1) * maze.tilesWide + tileX] !== TILE.WALL;
  const faceHeight = southOpen ? 13 : 5;
  const topY = py - 7;

  // South face first, then the lit top slab.
  ctx.fillStyle = palette.wallFace;
  ctx.fillRect(px, py + TILE_PX - faceHeight, TILE_PX + 1, faceHeight + 7);
  ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
  ctx.fillRect(px, py + TILE_PX + 3, TILE_PX + 1, 4);

  ctx.fillStyle = palette.wallTop;
  ctx.fillRect(px, topY, TILE_PX + 1, TILE_PX - faceHeight + 8);
  ctx.strokeStyle = palette.wallEdge;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(px + 0.7, topY + 0.7, TILE_PX - 1.4, TILE_PX - faceHeight + 6.6);

  const detail = hashTile(tileX * 3 + 1, tileY * 5 + 2, maze.seed);
  if (detail > 0.72) {
    // Brass rivets where the clockwork plates meet.
    ctx.fillStyle = palette.trim;
    for (const [rx, ry] of [[0.16, 0.2], [0.84, 0.2], [0.16, 0.72], [0.84, 0.72]]) {
      ctx.beginPath();
      ctx.arc(px + TILE_PX * rx, topY + (TILE_PX - faceHeight) * ry, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (detail < 0.07) {
    ctx.strokeStyle = "rgba(0, 0, 0, 0.3)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(px + TILE_PX * 0.25, topY + 6);
    ctx.lineTo(px + TILE_PX * 0.45, topY + TILE_PX * 0.34);
    ctx.lineTo(px + TILE_PX * 0.36, topY + TILE_PX * 0.58);
    ctx.stroke();
  }
  if (detail > 0.45 && detail < 0.56) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
    ctx.fillRect(px + 3, topY + 3, TILE_PX - 6, 5);
  }
}

function drawRoutePreview(ctx, state, toPx, toPy) {
  const route = state.hoverRoute || (state.keeper.route
    ? state.keeper.route.slice(state.keeper.routeIndex)
    : null);
  if (!route || route.length < 2) return;
  ctx.fillStyle = "rgba(255, 253, 244, 0.85)";
  route.forEach((tile, index) => {
    if (index % 2 === 1 && index !== route.length - 1) return;
    ctx.beginPath();
    ctx.arc(toPx(tile.x + 0.5), toPy(tile.y + 0.5), index === route.length - 1 ? 5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawChalkMarks(ctx, state, toPx, toPy) {
  ctx.strokeStyle = "rgba(255, 253, 244, 0.92)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (const mark of state.chalkMarks) {
    const px = toPx(mark.x + 0.5), py = toPy(mark.y + 0.5);
    const s = TILE_PX * 0.2;
    ctx.beginPath();
    ctx.moveTo(px - s, py - s); ctx.lineTo(px + s, py + s);
    ctx.moveTo(px + s, py - s); ctx.lineTo(px - s, py + s);
    ctx.stroke();
  }
}

function drawShard(ctx, state, shard, px, py, nowMs) {
  const bob = Math.sin(nowMs / 420 + shard.x * 2 + shard.y) * 3;
  const glow = ctx.createRadialGradient(px, py + bob, 0, px, py + bob, 20);
  glow.addColorStop(0, "rgba(140, 220, 255, 0.5)");
  glow.addColorStop(1, "rgba(140, 220, 255, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py + bob, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#aee6ff";
  ctx.strokeStyle = "#2e7f9e";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px, py - 11 + bob);
  ctx.lineTo(px + 7, py + bob);
  ctx.lineTo(px, py + 11 + bob);
  ctx.lineTo(px - 7, py + bob);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(px - 2, py - 3 + bob, 2, 0, Math.PI * 2); ctx.fill();
}

function drawTideKey(ctx, state, key, px, py, nowMs) {
  const bob = Math.sin(nowMs / 380 + key.x + key.y * 1.7) * 3.5;
  const pulse = 26 + Math.sin(nowMs / 300) * 5;
  const glow = ctx.createRadialGradient(px, py + bob, 0, px, py + bob, pulse);
  glow.addColorStop(0, "rgba(244, 201, 93, 0.65)");
  glow.addColorStop(1, "rgba(244, 201, 93, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py + bob, pulse, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(px, py + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = "#f4c95d";
  ctx.fillStyle = "#f4c95d";
  ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.arc(-8, 0, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(15, 0); ctx.stroke();
  ctx.fillRect(8, 0, 4, 8);
  ctx.fillRect(14, 0, 4, 6);
  ctx.restore();

  ctx.font = "700 10px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(8, 17, 13, 0.75)";
  const label = "TIDE-KEY";
  const labelWidth = ctx.measureText(label).width + 10;
  ctx.fillRect(px - labelWidth / 2, py + 15, labelWidth, 14);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText(label, px, py + 25.5);
}

function drawExitGate(ctx, state, px, py, nowMs) {
  const { gateOpen, keysHeld, keysNeeded } = state;
  const cx = px + TILE_PX / 2;
  const pulse = 0.72 + Math.sin(nowMs / 340) * 0.16;

  // Coral light shaft so the way out reads from down the corridor.
  const shaft = ctx.createLinearGradient(cx, py - TILE_PX * 1.7, cx, py + TILE_PX);
  shaft.addColorStop(0, "rgba(255, 90, 60, 0)");
  shaft.addColorStop(1, `rgba(255, 90, 60, ${gateOpen ? 0.5 : 0.3})`);
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(cx - 9, py - TILE_PX * 1.7);
  ctx.lineTo(cx + 9, py - TILE_PX * 1.7);
  ctx.lineTo(cx + TILE_PX * 0.52, py + TILE_PX);
  ctx.lineTo(cx - TILE_PX * 0.52, py + TILE_PX);
  ctx.closePath();
  ctx.fill();

  // Stone arch with brass banding.
  ctx.fillStyle = "#5e4632";
  ctx.fillRect(px - 3, py - 12, TILE_PX + 6, TILE_PX + 12);
  ctx.fillStyle = "#7a5c40";
  ctx.fillRect(px - 3, py - 12, TILE_PX + 6, 10);
  ctx.fillStyle = "#d9a441";
  ctx.fillRect(px - 3, py - 3, TILE_PX + 6, 3.5);

  // The door itself: barred coral iron while locked, open light beyond.
  if (gateOpen) {
    const doorGlow = ctx.createRadialGradient(cx, py + TILE_PX / 2, 2, cx, py + TILE_PX / 2, TILE_PX * 0.85);
    doorGlow.addColorStop(0, "#fff3d2");
    doorGlow.addColorStop(0.55, "#ffab7a");
    doorGlow.addColorStop(1, "#ff5a3c");
    ctx.fillStyle = doorGlow;
    ctx.fillRect(px + 5, py - 1, TILE_PX - 10, TILE_PX + 1);
    ctx.fillStyle = "rgba(120, 40, 20, 0.85)";
    ctx.fillRect(px + 1, py - 1, 6, TILE_PX + 1);
    ctx.fillRect(px + TILE_PX - 7, py - 1, 6, TILE_PX + 1);
  } else {
    ctx.fillStyle = "#8f2f1e";
    ctx.fillRect(px + 5, py - 1, TILE_PX - 10, TILE_PX + 1);
    ctx.fillStyle = `rgba(255, 122, 82, ${pulse})`;
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(px + 9 + i * 8.5, py + 2, 4, TILE_PX - 5);
    }
    ctx.fillStyle = "#3d1409";
    ctx.beginPath(); ctx.arc(cx, py + TILE_PX * 0.52, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#f4c95d";
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(cx, py + TILE_PX * 0.52, 7.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#f4c95d";
    ctx.beginPath(); ctx.arc(cx, py + TILE_PX * 0.48, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 1.6, py + TILE_PX * 0.5, 3.2, 7);
  }

  // EXIT sign and key pips above the arch.
  ctx.font = "800 15px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center";
  const sign = gateOpen ? "EXIT — OPEN" : "EXIT";
  const signWidth = ctx.measureText(sign).width + 18;
  ctx.fillStyle = "#ff5a3c";
  roundRect(ctx, cx - signWidth / 2, py - 40, signWidth, 23, 6);
  ctx.fill();
  ctx.strokeStyle = "#ffd9c9";
  ctx.lineWidth = 1.6;
  roundRect(ctx, cx - signWidth / 2, py - 40, signWidth, 23, 6);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(sign, cx, py - 24);

  for (let i = 0; i < keysNeeded; i++) {
    const pipX = cx + (i - (keysNeeded - 1) / 2) * 17;
    ctx.beginPath();
    ctx.arc(pipX, py - 10, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = i < keysHeld ? "#f4c95d" : "rgba(20, 14, 8, 0.8)";
    ctx.fill();
    ctx.strokeStyle = "#ffe9a8";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function drawKeeper(ctx, state, px, py, nowMs) {
  const keeper = state.keeper;
  const bob = keeper.moving ? Math.abs(Math.sin(keeper.walkCycle)) * 3.4 : Math.sin(nowMs / 600) * 1.1;
  const blink = keeper.invulnerableFor > 0 && Math.floor(nowMs / 110) % 2 === 0;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(1.22, 1.22);
  ctx.translate(-px, -py);
  if (blink) ctx.globalAlpha = 0.45;

  // Shadow and lantern pool.
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  ctx.beginPath(); ctx.ellipse(px, py + 17, 15, 6, 0, 0, Math.PI * 2); ctx.fill();

  const faceX = keeper.facing.x;
  const lean = keeper.dashing ? faceX * 4 : faceX * 1.6;

  // Coat: a deep teal bell with brass buttons and a coral scarf.
  ctx.fillStyle = "#175263";
  ctx.beginPath();
  ctx.moveTo(px - 12 + lean, py + 16 - bob);
  ctx.quadraticCurveTo(px - 13 + lean, py - 6 - bob, px - 6 + lean, py - 13 - bob);
  ctx.lineTo(px + 6 + lean, py - 13 - bob);
  ctx.quadraticCurveTo(px + 13 + lean, py - 6 - bob, px + 12 + lean, py + 16 - bob);
  ctx.quadraticCurveTo(px + lean, py + 20 - bob, px - 12 + lean, py + 16 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#0b303c";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = "#f4c95d";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(px + lean, py - 4 + i * 7 - bob, 1.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#ff5a3c";
  ctx.fillRect(px - 7 + lean, py - 15 - bob, 14, 5.5);
  ctx.beginPath();
  ctx.moveTo(px + 4 + lean, py - 10 - bob);
  ctx.lineTo(px + 11 + lean - faceX * 4, py + 1 - bob + Math.sin(nowMs / 240) * 2);
  ctx.lineTo(px + 4 + lean, py + 2 - bob);
  ctx.closePath();
  ctx.fill();

  // Head, hood and eyes looking the way the keeper walks.
  ctx.fillStyle = "#f0c297";
  ctx.beginPath(); ctx.arc(px + lean, py - 21 - bob, 8.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#175263";
  ctx.lineWidth = 4.4;
  ctx.beginPath(); ctx.arc(px + lean, py - 22 - bob, 9.4, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  ctx.fillStyle = "#20302a";
  const eyeShift = faceX * 2.6;
  ctx.beginPath(); ctx.arc(px - 3.2 + lean + eyeShift, py - 20.5 - bob, 1.55, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 3.2 + lean + eyeShift, py - 20.5 - bob, 1.55, 0, Math.PI * 2); ctx.fill();

  // The lantern, swung ahead of the keeper.
  const lanternX = px + lean + faceX * 15 + (keeper.facing.y !== 0 ? 11 : 0);
  const lanternY = py + 2 - bob + Math.sin(keeper.walkCycle * 0.9) * (keeper.moving ? 2.6 : 0.8);
  const flame = 13 + Math.sin(nowMs / 130) * 2.2 + (keeper.dashing ? 7 : 0);
  const lanternGlow = ctx.createRadialGradient(lanternX, lanternY, 0, lanternX, lanternY, flame * 2.6);
  lanternGlow.addColorStop(0, "rgba(255, 233, 168, 0.8)");
  lanternGlow.addColorStop(1, "rgba(255, 233, 168, 0)");
  ctx.fillStyle = lanternGlow;
  ctx.beginPath(); ctx.arc(lanternX, lanternY, flame * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#8a6420";
  ctx.lineWidth = 2.4;
  ctx.strokeRect(lanternX - 6, lanternY - 8, 12, 15);
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath();
  ctx.ellipse(lanternX, lanternY, 3.6, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d9a441";
  ctx.fillRect(lanternX - 7, lanternY - 11, 14, 3.4);

  ctx.restore();
}

function drawWarden(ctx, state, warden, px, py, nowMs) {
  const hunting = warden.hunting;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(1.16, 1.16);
  ctx.translate(-px, -py);
  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  ctx.beginPath(); ctx.ellipse(px, py + 15, 17, 6.5, 0, 0, Math.PI * 2); ctx.fill();

  // Six brass legs, scuttling.
  ctx.strokeStyle = "#8a6420";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  for (let side = -1; side <= 1; side += 2) {
    for (let leg = 0; leg < 3; leg++) {
      const swing = Math.sin(warden.legCycle + leg * 2.1 + (side > 0 ? Math.PI : 0)) * 5;
      const hipX = px + side * 11;
      const hipY = py - 2 + leg * 5;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(px + side * 21, hipY + 3 + swing * 0.4);
      ctx.lineTo(px + side * 24, py + 14 + swing);
      ctx.stroke();
    }
  }

  // Riveted dome body.
  const dome = ctx.createRadialGradient(px - 5, py - 14, 3, px, py - 4, 24);
  dome.addColorStop(0, hunting ? "#e8b45a" : "#c99a44");
  dome.addColorStop(1, "#7c5a1e");
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.ellipse(px, py - 3, 17, 14.5, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(px + 17, py + 8);
  ctx.quadraticCurveTo(px, py + 14, px - 17, py + 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#543d12";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#543d12";
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.arc(px + i * 6.4, py + 6.5, 1.7, 0, Math.PI * 2); ctx.fill();
  }

  // The red eye: calm amber on patrol, glaring red on the hunt.
  const eyePulse = hunting ? 1 + Math.sin(nowMs / 120) * 0.22 : 1;
  if (hunting) {
    const glare = ctx.createRadialGradient(px, py - 9, 0, px, py - 9, 26);
    glare.addColorStop(0, "rgba(224, 74, 58, 0.55)");
    glare.addColorStop(1, "rgba(224, 74, 58, 0)");
    ctx.fillStyle = glare;
    ctx.beginPath(); ctx.arc(px, py - 9, 26, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = hunting ? "#e04a3a" : "#d98a2b";
  ctx.beginPath(); ctx.arc(px, py - 9, 6.4 * eyePulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#3d1409";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#1c0d08";
  ctx.beginPath(); ctx.arc(px, py - 9, 2.7 * eyePulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(px - 2, py - 11.4, 1.5, 0, Math.PI * 2); ctx.fill();

  if (hunting) {
    ctx.font = "800 13px 'Trebuchet MS', Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff5a3c";
    ctx.strokeStyle = "rgba(8, 17, 13, 0.85)";
    ctx.lineWidth = 3.4;
    ctx.strokeText("!", px, py - 30);
    ctx.fillText("!", px, py - 30);
  }
  ctx.restore();
}

function drawParticles(ctx, state, toPx, toPy) {
  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(toPx(particle.x), toPy(particle.y), particle.size * (0.5 + alpha * 0.7), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloatingTexts(ctx, state, toPx, toPy) {
  ctx.font = "800 16px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = "center";
  for (const text of state.floatingTexts) {
    const alpha = Math.max(0, Math.min(1, text.life / 0.5));
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "rgba(8, 17, 13, 0.9)";
    ctx.lineWidth = 4;
    const px = toPx(text.x), py = toPy(text.y);
    ctx.strokeText(text.label, px, py);
    ctx.fillStyle = text.color;
    ctx.fillText(text.label, px, py);
  }
  ctx.globalAlpha = 1;
}

function drawLanternLight(ctx, state, keeperPx, keeperPy, nowMs) {
  const flicker = Math.sin(nowMs / 170) * 9 + Math.sin(nowMs / 61) * 5;
  const radius = 385 + flicker + (state.keeper.dashing ? 55 : 0);
  const darkness = ctx.createRadialGradient(keeperPx, keeperPy, radius * 0.34, keeperPx, keeperPy, radius * 1.55);
  darkness.addColorStop(0, "rgba(4, 10, 8, 0)");
  darkness.addColorStop(0.62, "rgba(4, 10, 8, 0.2)");
  darkness.addColorStop(1, "rgba(3, 8, 7, 0.52)");
  ctx.fillStyle = darkness;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  const warm = ctx.createRadialGradient(keeperPx, keeperPy, 0, keeperPx, keeperPy, radius * 0.72);
  warm.addColorStop(0, "rgba(255, 214, 130, 0.20)");
  warm.addColorStop(1, "rgba(255, 214, 130, 0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

export function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
