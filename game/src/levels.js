// The five flooded depths of Lanterndeep. Each depth is a bigger maze with
// more tide-keys to gather, faster brass wardens on patrol, and a tide that
// rises sooner, so a wrong turn costs more the deeper the keeper goes.

export const DEPTHS = [
  {
    id: 1,
    name: "The Verdigris Cistern",
    cellsWide: 15,
    cellsHigh: 11,
    tideKeys: 3,
    wardens: 1,
    wardenSpeed: 2.05, // tiles per second while hunting
    loops: 7, // extra corridors knocked through, so routes can change
    pools: 14, // shallow tide-pools that slow the keeper
    shards: 9,
    parSeconds: 150,
    palette: {
      floorA: "#173a2e", floorB: "#133126", floorLine: "#0d241b",
      wallTop: "#55a37f", wallFace: "#356b54", wallEdge: "#17382b",
      trim: "#d9a441", water: "#2e7f9e", glow: "#ffe9a8",
    },
    blurb: "One warden. Three keys. Learn the lantern's reach.",
  },
  {
    id: 2,
    name: "The Ember Kilns",
    cellsWide: 17,
    cellsHigh: 12,
    tideKeys: 3,
    wardens: 2,
    wardenSpeed: 2.25,
    loops: 9,
    pools: 10,
    shards: 11,
    parSeconds: 185,
    palette: {
      floorA: "#2e2018", floorB: "#281b13", floorLine: "#1c120b",
      wallTop: "#b57a47", wallFace: "#7d4f2c", wallEdge: "#3d2415",
      trim: "#f0a13c", water: "#7a4a2a", glow: "#ffd9a0",
    },
    blurb: "Kiln heat, ash drifts, and a second warden.",
  },
  {
    id: 3,
    name: "The Plum Vaults",
    cellsWide: 19,
    cellsHigh: 13,
    tideKeys: 4,
    wardens: 2,
    wardenSpeed: 2.45,
    loops: 11,
    pools: 18,
    shards: 13,
    parSeconds: 225,
    palette: {
      floorA: "#2b2030", floorB: "#251b29", floorLine: "#1a121e",
      wallTop: "#9678a3", wallFace: "#63496e", wallEdge: "#33253a",
      trim: "#e6c87a", water: "#4a5f9e", glow: "#ffeec4",
    },
    blurb: "Four keys in the wine-dark vaults. Chalk earns its keep.",
  },
  {
    id: 4,
    name: "The Frost Vault",
    cellsWide: 21,
    cellsHigh: 14,
    tideKeys: 4,
    wardens: 3,
    wardenSpeed: 2.6,
    loops: 13,
    pools: 22,
    shards: 15,
    parSeconds: 265,
    palette: {
      floorA: "#1f4254", floorB: "#1a3949", floorLine: "#122a36",
      wallTop: "#a5d2e2", wallFace: "#5f93a8", wallEdge: "#2b4c5e",
      trim: "#f2e7c9", water: "#57b7cf", glow: "#fff3d2",
    },
    blurb: "Ice-slick stone, three wardens, no warm corners.",
  },
  {
    id: 5,
    name: "The Sunken Observatory",
    cellsWide: 23,
    cellsHigh: 15,
    tideKeys: 5,
    wardens: 3,
    wardenSpeed: 2.8,
    loops: 16,
    pools: 26,
    shards: 18,
    parSeconds: 320,
    palette: {
      floorA: "#16263c", floorB: "#132033", floorLine: "#0d1726",
      wallTop: "#6d86ad", wallFace: "#41587a", wallEdge: "#1d2c44",
      trim: "#f4c95d", water: "#2e6f9e", glow: "#ffe9a8",
    },
    blurb: "Five keys under drowned stars. The last gate is coral.",
  },
];

export function depthById(id) {
  return DEPTHS[Math.min(Math.max(id, 1), DEPTHS.length) - 1];
}

// Score for a finished depth: a base purse, paid down by time over par and
// by every step walked, paid up by shards and by charting the whole map.
export function scoreDepth({ seconds, steps, shards, chartedRatio, parSeconds }) {
  const base = 4000;
  const timeCost = Math.max(0, Math.round((seconds - parSeconds * 0.55) * 6));
  const stepCost = Math.round(steps * 1.5);
  const shardPay = shards * 120;
  const chartPay = Math.round(chartedRatio * 600);
  return Math.max(150, base - timeCost - stepCost + shardPay + chartPay);
}

export function gradeForRatio(ratio) {
  if (ratio >= 0.92) return "S";
  if (ratio >= 0.78) return "A";
  if (ratio >= 0.6) return "B";
  if (ratio >= 0.42) return "C";
  return "D";
}
