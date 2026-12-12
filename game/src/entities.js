// The keeper and the brass wardens. The keeper walks smoothly with tile
// collision, a lantern dash, and click-to-walk routes. Wardens patrol
// between posts, then hunt along real corridor paths when the lantern
// comes near — a wrong turn into one costs tide and position.

import { TILE, findTilePath, isSolid } from "./maze-gen.js";

export const KEEPER_RADIUS = 0.3;
export const KEEPER_SPEED = 4.6; // tiles per second
export const DASH_SPEED = 8.4;
export const WARDEN_SIGHT = 7.5; // tiles, by corridor distance

export function makeKeeper(start) {
  return {
    x: start.x + 0.5,
    y: start.y + 0.5,
    facing: { x: 1, y: 0 },
    moving: false,
    walkCycle: 0,
    dashCharge: 1,
    dashing: false,
    invulnerableFor: 0,
    route: null,
    routeIndex: 0,
    lastTile: { x: start.x, y: start.y },
  };
}

export function makeWardens(posts, depth) {
  return posts.map((post, index) => ({
    x: post.x + 0.5,
    y: post.y + 0.5,
    post,
    patrolTarget: null,
    path: null,
    pathIndex: 0,
    repathIn: index * 0.23,
    speed: depth.wardenSpeed * (1 + index * 0.06),
    hunting: false,
    legCycle: index * 1.7,
    alertCooldown: 0,
  }));
}

function collides(maze, x, y, gateOpen) {
  const r = KEEPER_RADIUS;
  const corners = [
    [x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r],
  ];
  return corners.some(([cx, cy]) => isSolid(maze, Math.floor(cx), Math.floor(cy), gateOpen));
}

// Moves the keeper by a velocity for dt seconds, sliding along walls.
// Returns true when a wall stopped part of the move (for the bump sound).
export function moveKeeper(keeper, maze, velocityX, velocityY, dt, gateOpen) {
  let bumped = false;
  const nextX = keeper.x + velocityX * dt;
  if (!collides(maze, nextX, keeper.y, gateOpen)) keeper.x = nextX;
  else if (Math.abs(velocityX) > 0.1) bumped = true;
  const nextY = keeper.y + velocityY * dt;
  if (!collides(maze, keeper.x, nextY, gateOpen)) keeper.y = nextY;
  else if (Math.abs(velocityY) > 0.1) bumped = true;
  return bumped;
}

export function keeperTile(keeper) {
  return { x: Math.floor(keeper.x), y: Math.floor(keeper.y) };
}

export function keeperInPool(keeper, maze) {
  const tile = keeperTile(keeper);
  return maze.tiles[tile.y * maze.tilesWide + tile.x] === TILE.POOL;
}

// One frame of keeper movement from either held keys or a clicked route.
export function stepKeeper(keeper, maze, input, dt, gateOpen, events) {
  let vx = 0, vy = 0;
  const keyVector = input.moveVector();
  if (keyVector.x !== 0 || keyVector.y !== 0) {
    keeper.route = null;
    const length = Math.hypot(keyVector.x, keyVector.y);
    vx = keyVector.x / length;
    vy = keyVector.y / length;
  } else if (keeper.route && keeper.routeIndex < keeper.route.length) {
    const waypoint = keeper.route[keeper.routeIndex];
    const dx = waypoint.x + 0.5 - keeper.x;
    const dy = waypoint.y + 0.5 - keeper.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.09) {
      keeper.routeIndex++;
    } else {
      vx = dx / distance;
      vy = dy / distance;
    }
    if (keeper.routeIndex >= keeper.route.length) keeper.route = null;
  }

  keeper.moving = vx !== 0 || vy !== 0;
  const wantsDash = input.dashHeld() && keeper.moving && keeper.dashCharge > 0.02;
  keeper.dashing = wantsDash;
  if (wantsDash) {
    if (keeper.dashCharge > 0.97) events.onDashStart?.();
    keeper.dashCharge = Math.max(0, keeper.dashCharge - dt * 0.85);
  } else {
    keeper.dashCharge = Math.min(1, keeper.dashCharge + dt * 0.34);
  }

  if (keeper.moving) {
    keeper.facing = { x: vx, y: vy };
    const poolDrag = keeperInPool(keeper, maze) && !keeper.dashing ? 0.58 : 1;
    const speed = (keeper.dashing ? DASH_SPEED : KEEPER_SPEED) * poolDrag;
    const bumped = moveKeeper(keeper, maze, vx * speed, vy * speed, dt, gateOpen);
    if (bumped) events.onBump?.();
    keeper.walkCycle += dt * (keeper.dashing ? 15 : 10);
  }

  if (keeper.invulnerableFor > 0) keeper.invulnerableFor -= dt;

  const tile = keeperTile(keeper);
  if (tile.x !== keeper.lastTile.x || tile.y !== keeper.lastTile.y) {
    keeper.lastTile = tile;
    events.onEnterTile?.(tile);
  }
}

function randomPatrolTile(maze, rng) {
  for (let tries = 0; tries < 40; tries++) {
    const x = 1 + Math.floor(rng() * (maze.tilesWide - 2));
    const y = 1 + Math.floor(rng() * (maze.tilesHigh - 2));
    if (maze.tiles[y * maze.tilesWide + x] !== TILE.WALL && maze.tiles[y * maze.tilesWide + x] !== TILE.GATE) {
      return { x, y };
    }
  }
  return null;
}

// Wardens repath a few times a second: toward the keeper when it is close
// by corridor, otherwise between patrol posts. They walk tile centres.
export function stepWarden(warden, maze, keeper, dt, rng, events) {
  warden.repathIn -= dt;
  warden.alertCooldown -= dt;
  const wardenTile = { x: Math.floor(warden.x), y: Math.floor(warden.y) };
  const target = keeperTile(keeper);

  if (warden.repathIn <= 0) {
    warden.repathIn = 0.42;
    const huntPath = findTilePath(maze, wardenTile.x, wardenTile.y, target.x, target.y, false);
    const corridorDistance = huntPath ? huntPath.length - 1 : Infinity;
    const wasHunting = warden.hunting;
    warden.hunting = corridorDistance <= WARDEN_SIGHT;
    if (warden.hunting) {
      warden.path = huntPath;
      warden.pathIndex = 1;
      if (!wasHunting && warden.alertCooldown <= 0) {
        warden.alertCooldown = 4;
        events.onWardenAlert?.(warden);
      }
    } else if (!warden.path || warden.pathIndex >= warden.path.length) {
      const patrol = randomPatrolTile(maze, rng);
      if (patrol) {
        warden.path = findTilePath(maze, wardenTile.x, wardenTile.y, patrol.x, patrol.y, false);
        warden.pathIndex = 1;
      }
    }
  }

  if (!warden.path || warden.pathIndex >= warden.path.length) return;
  const waypoint = warden.path[warden.pathIndex];
  const dx = waypoint.x + 0.5 - warden.x;
  const dy = waypoint.y + 0.5 - warden.y;
  const distance = Math.hypot(dx, dy);
  const speed = warden.speed * (warden.hunting ? 1 : 0.62);
  if (distance < 0.08) {
    warden.pathIndex++;
    return;
  }
  const step = Math.min(distance, speed * dt);
  warden.x += (dx / distance) * step;
  warden.y += (dy / distance) * step;
  warden.legCycle += dt * (warden.hunting ? 17 : 10);
}

export function wardenCaughtKeeper(warden, keeper) {
  if (keeper.invulnerableFor > 0) return false;
  return Math.hypot(warden.x - keeper.x, warden.y - keeper.y) < 0.52;
}
