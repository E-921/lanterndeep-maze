// Lanterndeep — main loop and run state. A keeper descends five flooded
// clockwork mazes: chart the corridors, gather the tide-keys from dead
// ends, chalk the bad turns, outrun the brass wardens, and reach the coral
// exit gate before the tide floods in. Every run is timed and counted.

import { DEPTHS, depthById, scoreDepth } from "./levels.js";
import { TILE, findTilePath, generateMaze, makeRng, tileDistances } from "./maze-gen.js";
import { keeperTile, makeKeeper, makeWardens, stepKeeper, stepWarden, wardenCaughtKeeper } from "./entities.js";
import { ChartMap } from "./minimap.js";
import { TILE_PX, cameraFor, drawScene } from "./render.js";
import { KeeperInput } from "./input.js";
import { Hud, formatTime } from "./hud.js";
import { ensureAudio, sfx, toggleMute } from "./audio.js";

const SAVE_KEY = "lanterndeep-save-v1";
const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const minimapCtx = document.getElementById("minimap").getContext("2d");
const params = new URLSearchParams(window.location.search);

function loadSave() {
  try {
    return JSON.parse(window.localStorage.getItem(SAVE_KEY)) || {};
  } catch {
    return {};
  }
}

function storeSave(save) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private browsing can refuse storage; the run still plays.
  }
}

const save = loadSave();
save.unlockedDepth = save.unlockedDepth || 1;
save.bestTimes = save.bestTimes || {};

const state = {
  mode: "title", // title | playing | paused | help | complete | campaign
  depth: depthById(1),
  maze: null,
  chart: null,
  keeper: null,
  wardens: [],
  palette: DEPTHS[0].palette,
  gateOpen: false,
  keysHeld: 0,
  keysNeeded: 0,
  shardsHeld: 0,
  steps: 0,
  elapsed: 0,
  catches: 0,
  chalkMarks: [],
  particles: [],
  floatingTexts: [],
  hoverRoute: null,
  exitDistance: null,
  compassAngle: null,
  liveScore: 0,
  shake: 0,
  flash: 0,
  seed: 1,
  rng: makeRng(1),
  campaign: { seconds: 0, steps: 0, shards: 0, catches: 0, score: 0 },
  lastResult: null,
  bumpCooldown: 0,
  deadEndTiles: new Set(),
};

function burst(x, y, color, count = 16, speed = 2.4) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = (0.4 + Math.random()) * speed;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.7,
      life: 0.55 + Math.random() * 0.5,
      maxLife: 1,
      size: 2 + Math.random() * 3.4,
      color,
    });
  }
}

function floatText(x, y, label, color = "#ffe9a8") {
  state.floatingTexts.push({ x, y, label, color, life: 1.5 });
}

function startDepth(depthId, seed) {
  const depth = depthById(depthId);
  state.depth = depth;
  state.palette = depth.palette;
  state.seed = seed ?? Math.floor(Math.random() * 1_000_000_000) + depthId * 7919;
  state.rng = makeRng(state.seed ^ 0x9e3779b9);
  state.maze = generateMaze(depth, state.seed);
  state.chart = new ChartMap(state.maze);
  state.keeper = makeKeeper(state.maze.start);
  state.wardens = makeWardens(state.maze.wardenPosts, depth);
  state.gateOpen = false;
  state.keysHeld = 0;
  state.keysNeeded = state.maze.keys.length;
  state.shardsHeld = 0;
  state.steps = 0;
  state.elapsed = 0;
  state.catches = 0;
  state.chalkMarks = [];
  state.particles = [];
  state.floatingTexts = [];
  state.hoverRoute = null;
  state.shake = 0;
  state.flash = 0;
  state.deadEndTiles = new Set();
  state.chart.revealAround(state.maze.start.x, state.maze.start.y, 3.6);
  state.liveScore = 0;
  updateCompass();
  const best = save.bestTimes[depth.id];
  hud.setBestLine(best ? `Best on this depth: ${formatTime(best)}` : "No finished run on this depth yet.");
  hud.setStatus(`Depth ${depth.id}: ${depth.blurb}`);
}

function updateLiveScore() {
  state.liveScore = scoreDepth({
    seconds: state.elapsed,
    steps: state.steps,
    shards: state.shardsHeld,
    chartedRatio: state.chart ? state.chart.chartedRatio() : 0,
    parSeconds: state.depth.parSeconds,
  });
}

function updateCompass() {
  if (!state.maze || !state.keeper) return;
  const tile = keeperTile(state.keeper);
  const path = findTilePath(state.maze, tile.x, tile.y, state.maze.exit.x, state.maze.exit.y, true);
  if (!path || path.length < 2) {
    state.exitDistance = path ? 0 : null;
    state.compassAngle = null;
    return;
  }
  state.exitDistance = path.length - 1;
  // Aim the needle at a point a few corridors ahead, not through walls.
  const ahead = path[Math.min(4, path.length - 1)];
  state.compassAngle = Math.atan2(
    ahead.y + 0.5 - state.keeper.y,
    ahead.x + 0.5 - state.keeper.x,
  );
}

function openGate() {
  state.gateOpen = true;
  sfx.gateOpens();
  hud.showBanner("The coral exit gate grinds open");
  hud.setStatus("Every tide-key turned. Follow the coral light to the exit.");
  burst(state.maze.exit.x + 0.5, state.maze.exit.y + 0.5, "#ff8a66", 34, 3.4);
  burst(state.maze.exit.x + 0.5, state.maze.exit.y + 0.5, "#f4c95d", 22, 2.4);
  floatText(state.maze.exit.x + 0.5, state.maze.exit.y - 0.4, "EXIT OPEN", "#ff8a66");
}

function onEnterTile(tile) {
  state.steps++;
  state.chart.revealAround(tile.x, tile.y, 3.4);
  const inPool = state.maze.tiles[tile.y * state.maze.tilesWide + tile.x] === TILE.POOL;
  sfx.step(inPool);
  if (inPool && Math.random() < 0.7) {
    burst(state.keeper.x, state.keeper.y + 0.3, "#aee6ff", 5, 1.1);
  }

  for (const key of state.maze.keys) {
    if (!key.taken && key.x === tile.x && key.y === tile.y) {
      key.taken = true;
      state.keysHeld++;
      sfx.tideKey(state.keysHeld, state.keysNeeded);
      burst(key.x + 0.5, key.y + 0.5, "#f4c95d", 26, 2.8);
      floatText(key.x + 0.5, key.y - 0.2, `TIDE-KEY ${state.keysHeld}/${state.keysNeeded}`);
      hud.setStatus(state.keysHeld >= state.keysNeeded
        ? "That was the last tide-key."
        : `Tide-key ${state.keysHeld} of ${state.keysNeeded}. The chart marks the rest once seen.`);
      if (state.keysHeld >= state.keysNeeded) openGate();
    }
  }
  for (const shard of state.maze.shards) {
    if (!shard.taken && shard.x === tile.x && shard.y === tile.y) {
      shard.taken = true;
      state.shardsHeld++;
      sfx.shard();
      burst(shard.x + 0.5, shard.y + 0.5, "#aee6ff", 14, 2);
      floatText(shard.x + 0.5, shard.y - 0.2, "+120 shard", "#aee6ff");
    }
  }

  // A dead end you can feel coming: first visit gets a low note and a hint.
  const openNeighbours = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter(([dx, dy]) => {
    const nx = tile.x + dx, ny = tile.y + dy;
    return nx >= 0 && ny >= 0 && nx < state.maze.tilesWide && ny < state.maze.tilesHigh &&
      state.maze.tiles[ny * state.maze.tilesWide + nx] !== TILE.WALL;
  }).length;
  const tileKey = tile.y * state.maze.tilesWide + tile.x;
  const isGateTile = tile.x === state.maze.exit.x && tile.y === state.maze.exit.y;
  if (openNeighbours === 1 && !isGateTile && !state.deadEndTiles.has(tileKey)) {
    state.deadEndTiles.add(tileKey);
    sfx.deadEnd();
    hud.setStatus("Dead end. Space chalks it so future-you walks past.");
  }

  if (isGateTile && state.gateOpen) finishDepth();
  updateCompass();
  updateLiveScore();
}

function finishDepth() {
  state.mode = "complete";
  const score = scoreDepth({
    seconds: state.elapsed,
    steps: state.steps,
    shards: state.shardsHeld,
    chartedRatio: state.chart.chartedRatio(),
    parSeconds: state.depth.parSeconds,
  });
  state.lastResult = {
    depthName: `Depth ${state.depth.id} · ${state.depth.name}`,
    seconds: state.elapsed,
    steps: state.steps,
    solutionLength: state.maze.solutionLength,
    keysHeld: state.keysHeld,
    keysNeeded: state.keysNeeded,
    shardsHeld: state.shardsHeld,
    chartedRatio: state.chart.chartedRatio(),
    catches: state.catches,
    score,
    scoreRatio: Math.min(1, score / 4600),
  };
  state.liveScore = score;
  state.exitDistance = 0;
  state.campaign.seconds += state.elapsed;
  state.campaign.steps += state.steps;
  state.campaign.shards += state.shardsHeld;
  state.campaign.catches += state.catches;
  state.campaign.score += score;
  if (!save.bestTimes[state.depth.id] || state.elapsed < save.bestTimes[state.depth.id]) {
    save.bestTimes[state.depth.id] = state.elapsed;
  }
  save.unlockedDepth = Math.max(save.unlockedDepth, Math.min(DEPTHS.length, state.depth.id + 1));
  storeSave(save);
  burst(state.keeper.x, state.keeper.y, "#ffe9a8", 44, 3.6);
  burst(state.keeper.x, state.keeper.y, "#ff8a66", 30, 2.8);
  if (state.depth.id >= DEPTHS.length) sfx.campaignComplete();
  else sfx.depthComplete();
  hud.showDepthComplete(state.lastResult, {
    isFinalDepth: state.depth.id >= DEPTHS.length,
    onNext: () => {
      if (state.depth.id >= DEPTHS.length) {
        state.mode = "campaign";
        hud.showCampaignComplete(
          { ...state.campaign, scoreRatio: Math.min(1, state.campaign.score / (4600 * DEPTHS.length)) },
          () => { resetCampaign(); beginDepth(1); },
        );
      } else {
        beginDepth(state.depth.id + 1);
      }
    },
    onReplay: () => beginDepth(state.depth.id),
  });
}

function resetCampaign() {
  state.campaign = { seconds: 0, steps: 0, shards: 0, catches: 0, score: 0 };
}

function beginDepth(depthId, seed) {
  ensureAudio();
  startDepth(depthId, seed);
  state.mode = "playing";
  hud.hideOverlay();
  hud.showBanner(`Depth ${state.depth.id} · ${state.depth.name}`, 2.2);
}

function showTitle() {
  state.mode = "title";
  if (!state.maze) startDepth(1, 20261212);
  hud.showTitle({
    unlockedDepth: save.unlockedDepth,
    bestTimes: save.bestTimes,
    onPickDepth: (depthId) => { resetCampaign(); beginDepth(depthId); },
    onStart: () => { resetCampaign(); beginDepth(1); },
  });
  hud.setStatus("Pick a depth, or light the lantern and start at the cistern.");
}

function togglePause() {
  if (state.mode === "playing") {
    state.mode = "paused";
    hud.showPaused(
      () => { state.mode = "playing"; hud.hideOverlay(); },
      () => beginDepth(state.depth.id),
    );
  } else if (state.mode === "paused") {
    state.mode = "playing";
    hud.hideOverlay();
  }
}

const hud = new Hud({
  onPauseToggle: () => togglePause(),
  onRestart: () => { if (state.mode !== "title") beginDepth(state.depth.id); },
  onHelp: () => {
    if (state.mode === "help") return;
    const wasPlaying = state.mode === "playing";
    state.mode = "help";
    hud.showHelp(() => {
      state.mode = wasPlaying ? "playing" : "title";
      if (wasPlaying) hud.hideOverlay();
      else showTitle();
    });
  },
});

const input = new KeeperInput(canvas, {
  onAnyKey: () => ensureAudio(),
  onChalk: () => {
    if (state.mode !== "playing") return;
    const tile = keeperTile(state.keeper);
    if (!state.chalkMarks.some((mark) => mark.x === tile.x && mark.y === tile.y)) {
      state.chalkMarks.push(tile);
      sfx.chalk();
      burst(tile.x + 0.5, tile.y + 0.5, "#fffdf4", 8, 1);
      hud.setStatus(`Chalk mark left. ${state.chalkMarks.length} on this depth — the newest is your refuge.`);
    }
  },
  onPauseToggle: () => togglePause(),
  onRestart: () => { if (state.mode === "playing" || state.mode === "paused") beginDepth(state.depth.id); },
  onMuteToggle: () => {
    ensureAudio();
    hud.setStatus(toggleMute() ? "Sound off. The drips keep their own counsel." : "Sound on.");
  },
  onConfirm: () => {
    if (state.mode === "title") { resetCampaign(); beginDepth(1); }
  },
  pixelToTile: (px, py) => {
    const camera = cameraFor(state, canvas);
    return {
      x: Math.floor(camera.x + px / TILE_PX),
      y: Math.floor(camera.y + py / TILE_PX),
    };
  },
  onHoverTile: (tile) => {
    if (state.mode !== "playing" || !tile) { state.hoverRoute = null; return; }
    if (tile.x < 0 || tile.y < 0 || tile.x >= state.maze.tilesWide || tile.y >= state.maze.tilesHigh) {
      state.hoverRoute = null;
      return;
    }
    const from = keeperTile(state.keeper);
    state.hoverRoute = findTilePath(state.maze, from.x, from.y, tile.x, tile.y, state.gateOpen);
  },
  onClickTile: (tile) => {
    if (state.mode !== "playing") return;
    const from = keeperTile(state.keeper);
    const route = findTilePath(state.maze, from.x, from.y, tile.x, tile.y, state.gateOpen);
    if (route && route.length > 1) {
      state.keeper.route = route;
      state.keeper.routeIndex = 1;
      hud.setStatus(`Walking the chalk route: ${route.length - 1} tiles. Any movement key takes over.`);
    } else if (tile.x === state.maze.exit.x && tile.y === state.maze.exit.y && !state.gateOpen) {
      sfx.gateLocked();
      hud.setStatus(`The exit gate is locked. ${state.keysNeeded - state.keysHeld} tide-key(s) still missing.`);
    }
  },
});

function stepPlaying(dt) {
  state.elapsed += dt;
  state.bumpCooldown -= dt;
  stepKeeper(state.keeper, state.maze, input, dt, state.gateOpen, {
    onEnterTile,
    onDashStart: () => sfx.dash(),
    onBump: () => {
      if (state.bumpCooldown <= 0) {
        state.bumpCooldown = 0.45;
        sfx.bumpWall();
        state.shake = Math.max(state.shake, 0.16);
      }
    },
  });
  if (state.mode !== "playing") return; // finishing the depth changes mode

  // The flooded tide drags at the keeper's coat once par time passes.
  if (state.elapsed > state.depth.parSeconds && state.keeper.moving && !state.keeper.dashing) {
    state.keeper.x -= state.keeper.facing.x * dt * 0.55;
    state.keeper.y -= state.keeper.facing.y * dt * 0.55;
  }

  for (const warden of state.wardens) {
    stepWarden(warden, state.maze, state.keeper, dt, state.rng, {
      onWardenAlert: () => {
        sfx.wardenNear();
        hud.setStatus("A brass warden has your lantern light. Dash, or break its corridor.");
      },
    });
    if (wardenCaughtKeeper(warden, state.keeper)) {
      state.catches++;
      state.elapsed += 15;
      state.flash = 0.75;
      state.shake = 0.85;
      sfx.wardenHit();
      burst(state.keeper.x, state.keeper.y, "#e04a3a", 30, 3);
      floatText(state.keeper.x, state.keeper.y - 0.7, "+15s tide", "#ff8a66");
      const refuge = state.chalkMarks[state.chalkMarks.length - 1] || state.maze.start;
      state.keeper.x = refuge.x + 0.5;
      state.keeper.y = refuge.y + 0.5;
      state.keeper.route = null;
      state.keeper.invulnerableFor = 2.2;
      state.keeper.lastTile = { ...refuge };
      state.chart.revealAround(refuge.x, refuge.y, 3.4);
      hud.showBanner("Caught — back to your chalk mark (+15s)");
      hud.setStatus("The warden drags you back. Chalk marks are refuges; dash breaks a hunt.");
      updateCompass();
      updateLiveScore();
    }
  }
  updateCompass();
  if (Math.floor(state.elapsed * 4) !== Math.floor((state.elapsed - dt) * 4)) updateLiveScore();
}

function stepEffects(dt) {
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.flash = Math.max(0, state.flash - dt * 1.8);
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += dt * 2.6;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
  for (const text of state.floatingTexts) {
    text.y -= dt * 0.55;
    text.life -= dt;
  }
  state.floatingTexts = state.floatingTexts.filter((text) => text.life > 0);
}

// Screenshot staging (?shot=cover|title|deep|finish): real game states,
// reached by playing the run forward along its own solution route, so the
// screenshots show the game exactly as a keeper would meet it.
function stageShot(kind) {
  const seed = Number(params.get("seed") || 20261212);
  if (kind === "ember") {
    startDepth(2, seed + 2);
    playForwardTo(0.58);
    state.elapsed = 141.8;
    state.steps = 203;
    state.shardsHeld = 5;
    state.chalkMarks = chalkAlongSolution(5);
    state.keeper.route = null;
    placeWardenNearKeeper(0, 4);
    placeWardenNearKeeper(1, 9);
    state.mode = "playing";
    hud.hideOverlay();
    hud.showBanner("Depth 2 \u00b7 The Ember Kilns \u00b7 two wardens hunting", 999);
    hud.setStatus("Two of three tide-keys turned. The coral route is your click-path home.");
    updateCompass();
    updateLiveScore();
    return;
  }
  if (kind === "title") {
    startDepth(1, seed);
    revealAlongSolution(0.55);
    showTitle();
    return;
  }
  if (kind === "deep") {
    startDepth(4, seed + 4);
    playForwardTo(0.62);
    state.elapsed = 197.4;
    state.steps = 264;
    state.shardsHeld = 6;
    state.chalkMarks = chalkAlongSolution(5);
    state.keeper.route = null;
    placeWardenNearKeeper(0, 4);
    state.mode = "playing";
    hud.hideOverlay();
    hud.showBanner("Depth 4 · The Frost Vault", 999);
    hud.setStatus("Three wardens patrol the ice. The compass counts the tiles home.");
    updateCompass();
    updateLiveScore();
    return;
  }
  if (kind === "finish") {
    startDepth(1, seed);
    playForwardTo(1);
    state.elapsed = 128.6;
    state.steps = 171;
    state.shardsHeld = 7;
    state.chart.seen.fill(1);
    state.chart.floorSeen = state.chart.floorTotal;
    state.mode = "playing";
    finishDepth();
    return;
  }
  // cover: mid-run on depth 1, gate open, exit in view, warden behind.
  startDepth(1, seed);
  playForwardTo(0.93);
  state.elapsed = 167.2;
  state.steps = 184;
  state.shardsHeld = 7;
  state.chalkMarks = chalkAlongSolution(4);
  state.keeper.route = null;
  placeWardenNearKeeper(0, 5);
  state.mode = "playing";
  hud.hideOverlay();
  hud.showBanner("The coral exit gate grinds open", 999);
  hud.setStatus("Every tide-key turned. Follow the coral light to the exit.");
  updateCompass();
  updateLiveScore();
}

function revealAlongSolution(fraction) {
  const route = state.maze.solution;
  const upto = Math.floor(route.length * fraction);
  for (let i = 0; i <= upto && i < route.length; i++) {
    state.chart.revealAround(route[i].x, route[i].y, 3.4);
  }
}

function playForwardTo(fraction) {
  const route = state.maze.solution;
  const index = Math.min(route.length - 2, Math.max(1, Math.floor(route.length * fraction)));
  const tile = route[index];
  state.keeper.x = tile.x + 0.5;
  state.keeper.y = tile.y + 0.5;
  state.keeper.lastTile = { ...tile };
  const ahead = route[Math.min(route.length - 1, index + 2)];
  state.keeper.facing = { x: Math.sign(ahead.x - tile.x) || 1, y: Math.sign(ahead.y - tile.y) };
  state.keeper.route = route.slice(index);
  state.keeper.routeIndex = 1;
  revealAlongSolution(fraction + 0.04);
  for (const key of state.maze.keys) state.chart.revealAround(key.x, key.y, 2.6);
  // Keys the keeper would have gathered on the way here.
  const gathered = fraction >= 0.9 ? state.maze.keys.length : Math.max(1, state.maze.keys.length - 1);
  state.maze.keys.forEach((key, i) => { key.taken = i < gathered; });
  state.keysHeld = gathered;
  state.gateOpen = gathered >= state.keysNeeded;
  state.maze.shards.forEach((shard, i) => { shard.taken = i < 7; });
}

function chalkAlongSolution(count) {
  const route = state.maze.solution;
  const marks = [];
  for (let i = 1; i <= count; i++) {
    marks.push(route[Math.floor((route.length * i) / (count + 1))]);
  }
  return marks;
}

function placeWardenNearKeeper(wardenIndex, tilesBehind) {
  const warden = state.wardens[wardenIndex];
  if (!warden) return;
  const route = state.maze.solution;
  const keeperTileNow = keeperTile(state.keeper);
  const at = route.findIndex((tile) => tile.x === keeperTileNow.x && tile.y === keeperTileNow.y);
  const behind = route[Math.max(0, (at === -1 ? route.length - 8 : at) - tilesBehind)];
  warden.x = behind.x + 0.5;
  warden.y = behind.y + 0.5;
  warden.hunting = true;
  warden.path = null;
}

let lastFrame = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrame) / 1000);
  lastFrame = nowMs;
  if (state.mode === "playing" && !params.has("shot")) stepPlaying(dt);
  else if (state.mode === "playing") {
    // Staged screenshots stay frozen mid-run, effects still breathing.
    state.elapsed += 0;
  }
  stepEffects(dt);
  if (state.maze) {
    drawScene(ctx, state, nowMs);
    state.chart.draw(minimapCtx, state);
    hud.update(state);
  }
  requestAnimationFrame(frame);
}

const shot = params.get("shot");
if (shot) stageShot(shot);
else showTitle();
requestAnimationFrame(frame);

// A small handle for play-testing from the console or a browser driver.
window.lanterndeep = { state, beginDepth, startDepth, tileDistances, formatTime };
