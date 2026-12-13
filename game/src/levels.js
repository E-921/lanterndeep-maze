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
      floorA: "#e8dcc0", floorB: "#dfcfa8", floorLine: "#b8a67e",
      wallTop: "#173a2e", wallFace: "#0d241b", wallEdge: "#55a37f",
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
      floorA: "#f0d9b5", floorB: "#e6c793", floorLine: "#c09a63",
      wallTop: "#3a2113", wallFace: "#241207", wallEdge: "#b57a47",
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
      floorA: "#e6d7ea", floorB: "#d8c2e0", floorLine: "#ac8fba",
      wallTop: "#2b2030", wallFace: "#180f1e", wallEdge: "#9678a3",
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
      floorA: "#eaf6fb", floorB: "#d6ecf5", floorLine: "#9fc6d8",
      wallTop: "#1f4254", wallFace: "#102a38", wallEdge: "#5f93a8",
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
      floorA: "#dbe6f5", floorB: "#c6d5ec", floorLine: "#93a9c9",
      wallTop: "#16263c", wallFace: "#0a1626", wallEdge: "#6d86ad",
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
