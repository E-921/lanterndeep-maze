// Seeded maze generation for Lanterndeep: a recursive-backtracker labyrinth
// on a cell grid, braided with extra loops, then dressed with tide-keys in
// dead ends, an exit gate at the farthest cell, tide-pools, shards and
// warden patrol posts. The tile map is the cell grid blown up by two, so a
// wall is always a full tile the keeper cannot cross.

export const TILE = { FLOOR: 0, WALL: 1, GATE: 2, POOL: 3 };

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export function hashTile(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974711) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const DIRS = [
  { dx: 0, dy: -1, wall: 1, opposite: 4 },
  { dx: 1, dy: 0, wall: 2, opposite: 8 },
  { dx: 0, dy: 1, wall: 4, opposite: 1 },
  { dx: -1, dy: 0, wall: 8, opposite: 2 },
];

function carveCells(cellsWide, cellsHigh, rng) {
  const walls = new Uint8Array(cellsWide * cellsHigh).fill(15);
  const visited = new Uint8Array(cellsWide * cellsHigh);
  const stack = [{ x: 0, y: cellsHigh - 1 }];
  visited[(cellsHigh - 1) * cellsWide] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cell.x + d.dx, ny = cell.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cellsWide && ny < cellsHigh && !visited[ny * cellsWide + nx];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    const nx = cell.x + dir.dx, ny = cell.y + dir.dy;
    walls[cell.y * cellsWide + cell.x] &= ~dir.wall;
    walls[ny * cellsWide + nx] &= ~dir.opposite;
    visited[ny * cellsWide + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  return walls;
}

function braidLoops(walls, cellsWide, cellsHigh, loopCount, rng) {
  let knocked = 0, guard = 0;
  while (knocked < loopCount && guard++ < loopCount * 40) {
    const x = Math.floor(rng() * cellsWide);
    const y = Math.floor(rng() * cellsHigh);
    const dir = DIRS[Math.floor(rng() * DIRS.length)];
    const nx = x + dir.dx, ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cellsWide || ny >= cellsHigh) continue;
    if ((walls[y * cellsWide + x] & dir.wall) === 0) continue;
    walls[y * cellsWide + x] &= ~dir.wall;
    walls[ny * cellsWide + nx] &= ~dir.opposite;
    knocked++;
  }
}

// Breadth-first distances over open tiles; -1 means unreachable. The gate
// tile counts as open here so routes to the exit can be measured.
export function tileDistances(maze, fromX, fromY) {
  const { tilesWide, tilesHigh, tiles } = maze;
  const dist = new Int32Array(tilesWide * tilesHigh).fill(-1);
  const queue = [fromY * tilesWide + fromX];
  dist[fromY * tilesWide + fromX] = 0;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const x = at % tilesWide, y = (at / tilesWide) | 0;
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= tilesWide || ny >= tilesHigh) continue;
      const nAt = ny * tilesWide + nx;
      if (dist[nAt] !== -1 || tiles[nAt] === TILE.WALL) continue;
      dist[nAt] = dist[at] + 1;
      queue.push(nAt);
    }
  }
  return dist;
}

export function findTilePath(maze, fromX, fromY, toX, toY, gateOpen) {
  const { tilesWide, tilesHigh, tiles } = maze;
  const cameFrom = new Int32Array(tilesWide * tilesHigh).fill(-2);
  const start = fromY * tilesWide + fromX;
  const goal = toY * tilesWide + toX;
  cameFrom[start] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    if (at === goal) break;
    const x = at % tilesWide, y = (at / tilesWide) | 0;
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= tilesWide || ny >= tilesHigh) continue;
      const nAt = ny * tilesWide + nx;
      if (cameFrom[nAt] !== -2) continue;
      if (tiles[nAt] === TILE.WALL) continue;
      if (tiles[nAt] === TILE.GATE && !gateOpen && nAt !== goal) continue;
      cameFrom[nAt] = at;
      queue.push(nAt);
    }
  }
  if (cameFrom[goal] === -2) return null;
  const path = [];
  for (let at = goal; at !== -1; at = cameFrom[at]) {
    path.push({ x: at % tilesWide, y: (at / tilesWide) | 0 });
  }
  return path.reverse();
}

function deadEndCells(walls, cellsWide, cellsHigh) {
  const ends = [];
  for (let y = 0; y < cellsHigh; y++) {
    for (let x = 0; x < cellsWide; x++) {
      const w = walls[y * cellsWide + x];
      const open = DIRS.filter((d) => (w & d.wall) === 0).length;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}

export function generateMaze(depth, seed) {
  const rng = makeRng(seed);
  const { cellsWide, cellsHigh } = depth;
  const walls = carveCells(cellsWide, cellsHigh, rng);
  braidLoops(walls, cellsWide, cellsHigh, depth.loops, rng);

  const tilesWide = cellsWide * 2 + 1;
  const tilesHigh = cellsHigh * 2 + 1;
  const tiles = new Uint8Array(tilesWide * tilesHigh).fill(TILE.WALL);
  const cellTile = (cx, cy) => ({ x: cx * 2 + 1, y: cy * 2 + 1 });
  for (let cy = 0; cy < cellsHigh; cy++) {
    for (let cx = 0; cx < cellsWide; cx++) {
      const t = cellTile(cx, cy);
      tiles[t.y * tilesWide + t.x] = TILE.FLOOR;
      const w = walls[cy * cellsWide + cx];
      for (const d of DIRS) {
        if ((w & d.wall) === 0) {
          tiles[(t.y + d.dy) * tilesWide + (t.x + d.dx)] = TILE.FLOOR;
        }
      }
    }
  }

  const maze = { tiles, tilesWide, tilesHigh, cellsWide, cellsHigh, seed };
  const start = cellTile(0, cellsHigh - 1);
  const fromStart = tileDistances(maze, start.x, start.y);

  // The exit gate sits in the cell farthest (by corridor) from the start.
  let exit = cellTile(cellsWide - 1, 0), bestDist = -1;
  for (let cy = 0; cy < cellsHigh; cy++) {
    for (let cx = 0; cx < cellsWide; cx++) {
      const t = cellTile(cx, cy);
      const d = fromStart[t.y * tilesWide + t.x];
      if (d > bestDist) { bestDist = d; exit = t; }
    }
  }
  tiles[exit.y * tilesWide + exit.x] = TILE.GATE;

  // Tide-keys hide in dead ends, spread apart so no two share a corridor.
  const ends = deadEndCells(walls, cellsWide, cellsHigh)
    .map((c) => cellTile(c.x, c.y))
    .filter((t) => !(t.x === start.x && t.y === start.y) && !(t.x === exit.x && t.y === exit.y))
    .sort((a, b) => fromStart[b.y * tilesWide + b.x] - fromStart[a.y * tilesWide + a.x]);
  const keys = [];
  for (const candidate of ends) {
    if (keys.length >= depth.tideKeys) break;
    const farEnough = keys.every((k) => Math.abs(k.x - candidate.x) + Math.abs(k.y - candidate.y) >= 9);
    if (farEnough || ends.length <= depth.tideKeys) keys.push({ x: candidate.x, y: candidate.y, taken: false });
  }
  while (keys.length < depth.tideKeys && ends.length > 0) {
    const next = ends.find((t) => !keys.some((k) => k.x === t.x && k.y === t.y));
    if (!next) break;
    keys.push({ x: next.x, y: next.y, taken: false });
  }

  // Shards and tide-pools scatter over plain floor, away from the start.
  const floorTiles = [];
  for (let y = 1; y < tilesHigh - 1; y++) {
    for (let x = 1; x < tilesWide - 1; x++) {
      if (tiles[y * tilesWide + x] === TILE.FLOOR && fromStart[y * tilesWide + x] > 6) {
        floorTiles.push({ x, y });
      }
    }
  }
  for (let i = floorTiles.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [floorTiles[i], floorTiles[j]] = [floorTiles[j], floorTiles[i]];
  }
  const keySet = new Set(keys.map((k) => k.y * tilesWide + k.x));
  const shards = [];
  for (const t of floorTiles) {
    if (shards.length >= depth.shards) break;
    if (keySet.has(t.y * tilesWide + t.x)) continue;
    if (shards.some((s) => Math.abs(s.x - t.x) + Math.abs(s.y - t.y) < 5)) continue;
    shards.push({ x: t.x, y: t.y, taken: false });
  }
  let poolsPlaced = 0;
  for (const t of floorTiles) {
    if (poolsPlaced >= depth.pools) break;
    if (keySet.has(t.y * tilesWide + t.x)) continue;
    if (shards.some((s) => s.x === t.x && s.y === t.y)) continue;
    tiles[t.y * tilesWide + t.x] = TILE.POOL;
    poolsPlaced++;
  }

  // Warden posts: far from the start, spread across the depth.
  const wardenPosts = [];
  const byDistance = [...floorTiles].sort(
    (a, b) => fromStart[b.y * tilesWide + b.x] - fromStart[a.y * tilesWide + a.x],
  );
  for (const t of byDistance) {
    if (wardenPosts.length >= depth.wardens) break;
    if (wardenPosts.some((p) => Math.abs(p.x - t.x) + Math.abs(p.y - t.y) < 14)) continue;
    wardenPosts.push({ x: t.x, y: t.y });
  }

  const solution = findTilePath(maze, start.x, start.y, exit.x, exit.y, true) || [];
  return { ...maze, start, exit, keys, shards, wardenPosts, solution, solutionLength: bestDist };
}

export function isSolid(maze, tileX, tileY, gateOpen) {
  if (tileX < 0 || tileY < 0 || tileX >= maze.tilesWide || tileY >= maze.tilesHigh) return true;
  const tile = maze.tiles[tileY * maze.tilesWide + tileX];
  if (tile === TILE.WALL) return true;
  if (tile === TILE.GATE && !gateOpen) return true;
  return false;
}

export function countFloorTiles(maze) {
  let count = 0;
  for (const tile of maze.tiles) if (tile !== TILE.WALL) count++;
  return count;
}
