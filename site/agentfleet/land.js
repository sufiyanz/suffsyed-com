// The endless glen. Every value is a pure function of position, so every visitor walks the same land.
export const CHUNK = 32;
export const LANE = 112;
export const LANE_HALF = 1.15;
export const WATER_Y = -0.12;
// The sea lies well below the burns and lochs, at the foot of the cliffs.
export const SEA_Y = -4.6;
export const CLIFF = 4.2;
export const FIELD_CELL = 22;
export const VERT_FLOATS = 17;
export const OFF = 1048576;
export const PALETTE = ["#9cc25a", "#a9c65c", "#86b054", "#95bb62", "#b4c95c", "#8db65e", "#cfc35a", "#d8c67c", "#a3c258"];

export function hash3(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1) ^ 0x5c07;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const unit = (a, b, c) => hash3(a, b, c) / 4294967296;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
export function vnoise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z), u = fade(x - ix), v = fade(z - iz);
  const a = unit(ix + OFF, iz + OFF, s), b = unit(ix + 1 + OFF, iz + OFF, s);
  const c = unit(ix + OFF, iz + 1 + OFF, s), d = unit(ix + 1 + OFF, iz + 1 + OFF, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, oct, s) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x, z, s + i * 17);
    norm += amp; amp *= 0.5;
    x = x * 2.03 + 7.1; z = z * 2.03 - 3.7;
  }
  return sum / norm;
}
function n1(x, s) {
  const i = Math.floor(x), f = x - i, a = unit(i + OFF, s, 3), b = unit(i + 1 + OFF, s, 3);
  return [(a + (b - a) * fade(f)) * 2 - 1, (b - a) * 60 * f * f * (f - 1) * (f - 1)];
}

// Lanes: a loose grid of sandy roads that wander, with some stretches never built.
const W_V = 101, W_H = 211;
function wiggle(i, t, base) {
  const [a, da] = n1(t / 80, i * 7 + base), [b, db] = n1(t / 36, i * 7 + base + 3);
  return [16 * a + 4 * b, (16 * da) / 80 + (4 * db) / 36];
}
export const vCentre = (i, z) => i * LANE + wiggle(i, z, W_V)[0];
export const hCentre = (j, x) => j * LANE + wiggle(j, x, W_H)[0];
export const vSlope = (i, z) => wiggle(i, z, W_V)[1];
export const hSlope = (j, x) => wiggle(j, x, W_H)[1];
const crossings = new Map();
export function crossing(i, j) {
  const key = (i + 4096) * 8192 + (j + 4096);
  let c = crossings.get(key);
  if (!c) {
    let x = i * LANE, z = j * LANE;
    for (let k = 0; k < 8; k++) { x = vCentre(i, z); z = hCentre(j, x); }
    c = [x, z];
    if (crossings.size > 40000) crossings.clear();
    crossings.set(key, c);
  }
  return c;
}
const parish = (i, j) => Math.abs(i) <= 2 && Math.abs(j) <= 2;
export const vOpen = (i, j) => parish(i, j) || unit(i + OFF, j + OFF, 700) < 0.8;
export const hOpen = (i, j) => parish(i, j) || unit(i + OFF, j + OFF, 701) < 0.8;
const vCross = (i, j) => crossing(i, j);
const hCross = (j, i) => { const c = crossing(i, j); return [c[1], c[0]]; };
const hOpenT = (j, i) => hOpen(i, j);

// Signed across an open lane so vertex interpolation finds the exact centreline; positive elsewhere.
// Where the nearest lane switches the value jumps, and the terrain shader ignores such steep jumps.
function laneSigned(u, t, base, open, crossAt) {
  const i0 = Math.round(u / LANE);
  let best = Infinity, sd = 0, bi = i0;
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    const [w, s] = wiggle(i, t, base);
    const d = (u - i * LANE - w) / Math.sqrt(1 + s * s);
    if (Math.abs(d) < best) { best = Math.abs(d); sd = d; bi = i; }
  }
  if (best > 40) return best;
  let j = Math.floor(t / LANE), a = crossAt(bi, j), b = crossAt(bi, j + 1);
  if (t < a[1]) { j--; b = a; a = crossAt(bi, j); } else if (t >= b[1]) { j++; a = b; b = crossAt(bi, j + 1); }
  if (open(bi, j)) return sd;
  return Math.max(best, Math.min(Math.hypot(u - a[0], t - a[1]), Math.hypot(u - b[0], t - b[1])));
}
export const vLane = (x, z) => laneSigned(x, z, W_V, vOpen, vCross);
export const hLane = (x, z) => laneSigned(z, x, W_H, hOpenT, hCross);
export const laneDist = (x, z) => Math.min(Math.abs(vLane(x, z)), Math.abs(hLane(x, z)));

const RIVER_SHIFT = [0.37, -0.71];
// Burns follow one contour of a warped noise field; lochs pool where a second field runs high.
// The field is stretched along a diagonal so burns cut across the lanes instead of shadowing them.
function riverF(x, z) {
  const wx = x + 60 * (fbm(x / 180 + 3.1, z / 180 - 8.4, 2, 31) - 0.5) + 22 * (vnoise(x / 55 + 1.7, z / 55 - 4.2, 33) - 0.5);
  const wz = z + 60 * (fbm(x / 180 - 5.2, z / 180 + 1.3, 2, 37) - 0.5) + 22 * (vnoise(x / 55 - 6.3, z / 55 + 2.9, 39) - 0.5);
  return fbm((wx + wz) / 700 + RIVER_SHIFT[0], (wx - wz) / 290 + RIVER_SHIFT[1], 3, 41);
}
const riverWidth = (x, z) => 0.75 + 2.2 * smoothstep(0.3, 0.72, vnoise(x / 240 + 9.1, z / 240 + 2.3, 43));
const lochL = (x, z) => fbm(x * 0.0068 + 11.3, z * 0.0068 - 4.1, 3, 53);

// Heights: rolling lowland with heathery hills where the highland mask rises.
export const highMask = (x, z) => smoothstep(0.55, 0.68, fbm(x / 300 + 5.3, z / 300 - 7.7, 2, 67));
function landHeight(x, z) {
  const roll = fbm(x / 95, z / 95, 3, 61);
  const hills = highMask(x, z) * 11 * Math.max(0, fbm(x / 38, z / 38, 3, 71) - 0.32);
  return 0.3 + roll * 2 + hills;
}
// West of the parish the glen gives out into the sands: open desert running on for ever, its edge wandering.
export function sandMask(x, z) {
  if (x > -140) return 0;
  const e = x + 34 * (fbm(z / 160 + 4.1, x / 160 - 2.7, 2, 921) - 0.5) + 8 * (vnoise(x / 23, z / 23, 922) - 0.5);
  return smoothstep(-172, -208, e);
}
// Dunes: long ridges laid across the wind, a gentle slope up the windward side and a steep slip face below the crest,
// the crests bending and breaking as they go. They lie down flat along the caravan tracks, and in the pans
// between them, where the camps pitch.
export const dunePan = (x, z) => smoothstep(0.5, 0.7, vnoise(x / 52 - 1.3, z / 52 + 2.9, 928));
function dunes(x, z, sand, lane) {
  if (sand <= 0) return 0;
  const pan = dunePan(x, z);
  const bend = 9 * (vnoise(x / 41, z / 41, 923) - 0.5) + 22 * (fbm(x / 130, z / 130, 2, 924) - 0.5);
  const u = (x * 0.96 - z * 0.28 + bend) / 27, t = u - Math.floor(u);
  const ridge = t < 0.76 ? smoothstep(0, 0.76, t) : 1 - smoothstep(0.76, 1, t);
  const A = (1.6 + 3.4 * vnoise(x / 63 + 3.3, z / 63 - 1.9, 925)) * (0.55 + 0.45 * smoothstep(0.25, 0.75, vnoise(z / 19, u * 0.6, 926)));
  const swell = 3.2 * fbm(x / 150 - 2.2, z / 150 + 5.4, 2, 927);
  return sand * (A * ridge * (1 - 0.9 * pan) + swell) * smoothstep(LANE_HALF + 2, LANE_HALF + 15, lane);
}

function riverDist(x, z) {
  const F = riverF(x, z), gx = (riverF(x + 1, z) - riverF(x - 1, z)) / 2, gz = (riverF(x, z + 1) - riverF(x, z - 1)) / 2;
  return Math.abs(F - 0.5) / Math.max(Math.hypot(gx, gz), 0.0025) - riverWidth(x, z);
}
function lochDist(x, z) {
  const L = lochL(x, z), gx = (lochL(x + 1, z) - lochL(x - 1, z)) / 2, gz = (lochL(x, z + 1) - lochL(x, z - 1)) / 2;
  return (0.7 - L) / Math.max(Math.hypot(gx, gz), 0.0015);
}

// The eleven houses sit beside crossroads in the parish around the origin; the last keeps the Sands.
const STATION_DEFS = [
  ["garden", 0, 0], ["manor", 1, 0], ["lighthouse", 1, -1], ["smithy", 0, 1], ["press", -1, 0], ["estate", -1, -1],
  ["observatory", 0, -1], ["tearoom", -1, 1], ["painter", 1, 1], ["curio", 2, 0], ["camp", -2, 0],
];
export const STATIONS = [];
export const FORCED_LOCHS = [];
// Straight-sided basins, as capsules: { x0, z0, x1, z1, r }.
export const CANALS = [];
// The observatory's sea fills the block below its crossroads: discs melted together, with a ragged shore.
export const SEA = { discs: [], box: null };
let headland = null;
function canalDist(c, x, z) {
  const dx = c.x1 - c.x0, dz = c.z1 - c.z0, t = clamp(((x - c.x0) * dx + (z - c.z0) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - c.x0 - dx * t, z - c.z0 - dz * t) - c.r;
}
// Signed distance to the sea's edge, positive on land; it never comes within 13 of a lane.
function seaDist(x, z, lane) {
  const b = SEA.box;
  if (!b || x < b[0] || x > b[2] || z < b[1] || z > b[3]) return 99;
  let d = Infinity;
  for (const c of SEA.discs) {
    const e = Math.hypot(x - c.x, z - c.z) - c.r, k = 12, m = Math.max(k - Math.abs(d - e), 0) / k;
    d = Math.min(d, e) - m * m * k * 0.25;
  }
  // A ragged shore, calming further out so no stray islets rise mid-bay.
  const n = (fbm(x / 17 + 2.3, z / 17 - 6.1, 3, 91) - 0.5) * 11 + (vnoise(x / 4.2, z / 4.2, 93) - 0.5) * 2.6;
  d += n * (1 - smoothstep(6, 18, -d));
  return Math.max(d, 13 - lane);
}
// The land rises toward the sea, and highest on the observatory's headland.
function coastLift(x, z, S) {
  if (S > 60) return 0;
  const o = SEA.home, near = o ? 1 - smoothstep(18, 52, Math.hypot(x - o[0], z - o[1])) : 0;
  return (2.3 + 1.5 * near) * (1 - smoothstep(8, 48, Math.max(S, 0)));
}
const coastHeath = S => 0.78 * (1 - smoothstep(12, 40, S));
for (const [id, i, j] of STATION_DEFS) {
  const c = crossing(i, j);
  const far = id === "lighthouse" ? 20 : 13;
  let bestQ = null, bestScore = -Infinity;
  // The observatory always takes the corner that opens onto the sea.
  for (const q of id === "observatory" ? [[1, 1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    let score = Infinity;
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI * 2, r = k ? 16 : 0, x = c[0] + q[0] * far + Math.cos(a) * r, z = c[1] + q[1] * far + Math.sin(a) * r;
      score = Math.min(score, riverDist(x, z), lochDist(x, z));
    }
    if (id === "lighthouse") score = Math.min(score, 24) + 6 * Math.min(laneDist(c[0] + q[0] * 42, c[1] + q[1] * 42), 40) / 40;
    if (score > bestScore) { bestScore = score; bestQ = q; }
  }
  let x = c[0] + bestQ[0] * far, z = c[1] + bestQ[1] * far;
  for (let k = 0; k < 12 && laneDist(x, z) < 12.5; k++) { x += bestQ[0]; z += bestQ[1]; }
  const st = { id, x, z, q: bestQ, junction: c, h: Math.max(landHeight(x, z), 0.5), yaw: Math.atan2(c[0] - x, c[1] - z), clear: bestScore };
  STATIONS.push(st);
  if (id === "lighthouse") {
    const lk = { x: c[0] + bestQ[0] * 42, z: c[1] + bestQ[1] * 42, r: 25 };
    FORCED_LOCHS.push(lk);
    const dx = lk.x - x, dz = lk.z - z, len = Math.hypot(dx, dz), along = len - lk.r + 2;
    st.tower = [x + (dx / len) * along, z + (dz / len) * along];
    // A blunt promontory runs from the compound out to the tower, so the light stands on solid rock.
    headland = { x: st.tower[0], z: st.tower[1], bx: x, bz: z, r: 4.9 };
  }
  // The manor library looks over a small loch; the painter's cottage sits above a larger, misty one.
  if (id === "manor" || id === "painter") {
    const off = id === "manor" ? 14.5 : 17, lk = { x: x + bestQ[0] * off, z: z + bestQ[1] * off, r: id === "manor" ? 8 : 11 };
    FORCED_LOCHS.push(lk);
    st.loch = lk;
  }
  // The coffee house backs onto a straight canal basin, across the yard from its crossroads.
  if (id === "press") {
    const bx = x - c[0], bz = z - c[1], bl = Math.hypot(bx, bz), ux = bx / bl, uz = bz / bl, mx = x + ux * 17, mz = z + uz * 17, half = 17;
    st.canal = { x0: mx - uz * half, z0: mz + ux * half, x1: mx + uz * half, z1: mz - ux * half, r: 2.6, ux, uz };
    CANALS.push(st.canal);
  }
  // The observatory stands on a headland, with the open sea below it to the south and east.
  if (id === "observatory") {
    SEA.discs.push(...[[56, 47, 44], [33, 33, 15], [46, 9, 15], [13, 21, 13], [22, 3, 10]].map(([dx, dz, r]) => ({ x: x + dx, z: z + dz, r })));
    SEA.box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const d of SEA.discs) SEA.box = [Math.min(SEA.box[0], d.x - d.r - 70), Math.min(SEA.box[1], d.z - d.r - 70), Math.max(SEA.box[2], d.x + d.r + 70), Math.max(SEA.box[3], d.z + d.r + 70)];
    SEA.home = [x, z];
    st.sea = [x + 22, z + 19];
  }
}
for (const st of STATIONS) st.h = Math.max(landHeight(st.x, st.z) + coastLift(st.x, st.z, seaDist(st.x, st.z, laneDist(st.x, st.z))), 0.5);
// The keepers' compound stands up on a shelf of basalt above the loch.
for (const st of STATIONS) if (st.id === "lighthouse") st.h += 1.5;
// Suff's study: a stone bothy across the lane from the walled garden, at the first crossroads, where the work the
// houses make comes in for his say-so. It isn't one of the houses, so it keeps out of STATIONS.
export const STUDY = (() => {
  const home = STATIONS.find(s => s.id === "garden"), c = home.junction, far = 12;
  let q = null, best = -Infinity;
  for (const k of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    if (k[0] === home.q[0] && k[1] === home.q[1]) continue;
    let score = Infinity, moor = 0;
    for (let n = 0; n < 9; n++) {
      const a = (n / 8) * Math.PI * 2, r = n ? 9 : 0, x = c[0] + k[0] * far + Math.cos(a) * r, z = c[1] + k[1] * far + Math.sin(a) * r;
      score = Math.min(score, riverDist(x, z), lochDist(x, z));
      moor = Math.max(moor, highMask(x, z));
    }
    // Dry ground off the moor, and north of the crossroads where it can, so the door looks down the glen at you.
    score = Math.min(score, 16) - 30 * moor + (k[1] < 0 ? 6 : 0);
    if (score > best) { best = score; q = k; }
  }
  let x = c[0] + q[0] * far, z = c[1] + q[1] * far;
  for (let k = 0; k < 12 && laneDist(x, z) < 12.5; k++) { x += q[0]; z += q[1]; }
  const h = Math.max(landHeight(x, z) + coastLift(x, z, seaDist(x, z, laneDist(x, z))), 0.5), yaw = Math.atan2(c[0] - x, c[1] - z);
  // The flagged path from the door to the lane, which the hedges and dykes open up for.
  const cy = Math.cos(yaw), sy = Math.sin(yaw), ax = x + cy * 0.9 + sy * 2.3, az = z - sy * 0.9 + cy * 2.3;
  let bx = ax, bz = az;
  for (let k = 0; k < 80 && laneDist(bx, bz) > LANE_HALF + 0.3; k++) { bx += sy * 0.5; bz += cy * 0.5; }
  return { id: "study", x, z, q, junction: c, h, yaw, walk: [ax, az, bx, bz] };
})();
const studyDist = (x, z) => Math.hypot(x - STUDY.x, z - STUDY.z);
// The gatherings: grounds the settlers keep for being together, each levelled into the land like a yard and kept clear of
// water, trees and anything else. `r` is how far its ground reaches; a green one is laid to lawn, the souk to flagstones.
export const FETES = [];
const feteDist = (x, z) => { let d = Infinity; for (const f of FETES) d = Math.min(d, Math.hypot(x - f.x, z - f.z) - f.r); return d; };
export const feteAt = (x, z, pad = 0) => FETES.find(f => Math.hypot(x - f.x, z - f.z) < f.r + pad) ?? null;
// Levelled to the lie of the ground across it, dunes and all.
function fete(k, x, z, r, yaw, extra = {}) {
  let h = 0;
  for (let n = 0; n < 9; n++) {
    const a = n * 0.785, d = n ? r * 0.6 : 0, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, lane = laneDist(px, pz);
    h += landHeight(px, pz) + coastLift(px, pz, seaDist(px, pz, lane)) + dunes(px, pz, sandMask(px, pz), lane);
  }
  const f = { k, id: k, x, z, r, yaw, h: Math.max(h / 9, 0.5), ...extra };
  FETES.push(f);
  return f;
}
// Souk al-Baqi, the market of what's left over, out on the open sand a lane south of the camp. It opens on the crossroads.
{
  const c = crossing(-2, 1), x = c[0] - 25, z = c[1] - 25;
  fete("souk", x, z, 14.5, Math.atan2(c[0] - x, c[1] - z), { name: "Souk al-Baqi" });
}
// The Love-All Lawn, a grass court in the fields below the walled garden, laid east to west so a rally crosses the eye
// and the bank on its far side faces it.
fete("tennis", -64, 28, 15, -84 * Math.PI / 180, { name: "The Love-All Lawn", lawn: true });
// The Slowstone Circuit, out on the flat pasture east of the moor road: a lap of every kind of bend, taken at a stroll.
fete("circuit", 184, -68, 31, 0, { name: "The Slowstone Circuit", lawn: true });
// The Halfway Hut, a tea kiosk on the southern lane where the Sunday Club stops once a lap, whether or not it is halfway.
fete("halfway", 65, -133.8, 5, 0, { name: "The Halfway Hut", lawn: true });
const walkDist = (x, z) => {
  const [ax, az, bx, bz] = STUDY.walk, ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1);
  return Math.hypot(x - ax - ux * t, z - az - uz * t);
};
// Each yard has its own outline, in its house's frame (x along the front, z out of the door): [x0, x1, z0, z1, corner].
// Where it meets the crossroads it stands back from the lanes, running alongside them.
const OUTLINE = {
  garden: [-11, 11, -12, 10.5, 0], manor: [-13, 10.5, -12.5, 12.5, 3], lighthouse: [-11, 11, -13, 12, 4], smithy: [-12, 12, -13, 12, 1],
  press: [-11, 11, -13.6, 12, 0], estate: [-13, 13, -13, 13, 0], tearoom: [-13, 13, -12, 12, 7], painter: [-12, 15, -11, 11, 5], curio: [-13, 13, -10, 11, 1],
  camp: [-14, 14, -13, 11, 4],
};
for (const st of STATIONS) {
  st.face = Math.atan2(Math.sin(st.yaw), Math.abs(Math.cos(st.yaw)));
  if (OUTLINE[st.id]) st.outline = OUTLINE[st.id];
}
export const toLocal = (st, x, z) => {
  const c = Math.cos(st.face), s = Math.sin(st.face), dx = x - st.x, dz = z - st.z;
  return [c * dx - s * dz, s * dx + c * dz];
};
// Signed distance to a yard's edge in its own frame, negative inside.
export function outlineDist(st, lx, lz) {
  const [x0, x1, z0, z1, r] = st.outline;
  const qx = Math.abs(lx - (x0 + x1) / 2) - (x1 - x0) / 2 + r, qz = Math.abs(lz - (z0 + z1) / 2) - (z1 - z0) / 2 + r;
  const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
  const c = Math.cos(st.face), s = Math.sin(st.face);
  return Math.max(d, LANE_HALF + 2.4 - laneDist(st.x + c * lx + s * lz, st.z - s * lx + c * lz));
}
// How far from the house the edge lies in a local direction.
export function outlineRay(st, dx, dz) {
  let a = 0, b = 40;
  for (let k = 0; k < 28; k++) { const m = (a + b) / 2; if (outlineDist(st, dx * m, dz * m) < 0) a = m; else b = m; }
  return a;
}
export const stationById = id => STATIONS.find(s => s.id === id);
// The smithy lies down in a wooded dell: banks rise round its yard, highest behind, where the lade comes in.
// Returns the bank's height and how far the moor gives way to woodland.
let SMITHY = null;
function dell(x, z) {
  const st = SMITHY ??= stationById("smithy"), dx = x - st.x, dz = z - st.z;
  if (dx * dx + dz * dz > 40 * 40) return [0, 0];
  const [lx, lz] = toLocal(st, x, z), od = outlineDist(st, lx, lz);
  const A = 0.6 + 2.3 * smoothstep(8, -12, lz) + 0.5 * smoothstep(0, 12, lx);
  // The tail race cuts a gully through the near bank on its way out.
  const gully = 1 - (1 - smoothstep(0.8, 2.2, Math.abs(lx + 8.3))) * smoothstep(9, 12.5, lz);
  return [gully * A * smoothstep(0.3, 3.5, od) * (1 - smoothstep(9, 19, od)) * smoothstep(LANE_HALF + 3, LANE_HALF + 9, laneDist(x, z)), 1 - smoothstep(14, 24, od)];
}
function nearestStation(x, z) {
  let best = null, bd = Infinity;
  for (const st of STATIONS) {
    const d = Math.hypot(x - st.x, z - st.z);
    if (d < bd) { bd = d; best = st; }
  }
  return [best, bd];
}

// Lochans: small ponds dotted about the fields, clear of lanes, burns, lochs, the hills and every station's yard and path.
const POND = 56;
const ponds = new Map();
function pondAt(i, j) {
  const key = (i + 4096) * 8192 + (j + 4096);
  if (ponds.has(key)) return ponds.get(key);
  let pd = null;
  const h = hash3(i + OFF, j + OFF, 801);
  if ((h & 0xff) < 190) {
    const x = (i + 0.15 + (((h >>> 8) & 0xff) / 255) * 0.7) * POND, z = (j + 0.15 + (((h >>> 16) & 0xff) / 255) * 0.7) * POND;
    const sand = sandMask(x, z), r = (3.4 + ((h >>> 24) / 255) * 2.4) * (1 + 0.7 * sand);
    let ok = (sand < 0.3 || ((h >>> 4) & 7) < 2) && laneDist(x, z) > r + LANE_HALF + 6 && highMask(x, z) < 0.3 && riverDist(x, z) > r + 7 && lochDist(x, z) > r + 7 && seaDist(x, z, laneDist(x, z)) > r + 30;
    for (const st of STATIONS) {
      const d = Math.hypot(x - st.x, z - st.z), off = Math.atan2(x - st.x, z - st.z) - st.yaw;
      if (d < r + 17 || (d < 48 && Math.cos(off) > 0.6)) ok = false;
    }
    if (studyDist(x, z) < r + 16 || feteDist(x, z) < r + 10) ok = false;
    for (const lk of FORCED_LOCHS) if (Math.hypot(x - lk.x, z - lk.z) < lk.r + r + 10) ok = false;
    for (const cn of CANALS) if (canalDist(cn, x, z) < r + 10) ok = false;
    if (ok) pd = { x, z, r };
  }
  if (ponds.size > 20000) ponds.clear();
  ponds.set(key, pd);
  return pd;
}
function pondDist(x, z) {
  const i = Math.floor(x / POND), j = Math.floor(z / POND);
  let best = Infinity;
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const p = pondAt(a, b);
    if (!p) continue;
    const d = Math.hypot(x - p.x, z - p.z) - p.r;
    if (d > 16) { best = Math.min(best, d); continue; }
    best = Math.min(best, d - (vnoise(x / 3.2 + p.x, z / 3.2 - p.z, 63) - 0.5) * p.r * 0.32);
  }
  return best;
}
// The ponds whose middles fall in a box, for the ducks that live on them.
function pondsIn(x0, z0, x1, z1) {
  const out = [];
  for (let j = Math.floor(z0 / POND); j <= Math.floor(z1 / POND); j++) for (let i = Math.floor(x0 / POND); i <= Math.floor(x1 / POND); i++) {
    const p = pondAt(i, j);
    if (p && p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1) out.push(p);
  }
  return out;
}

// rs is the signed distance to a burn's centreline, rw its half-width, wl the distance to a loch shore.
function water(x, z, F, gx, gz, L, lx, lz, sv, sh) {
  const gl = Math.max(Math.hypot(gx, gz), 0.0025), lane = Math.min(Math.abs(sv), Math.abs(sh));
  const fx = -gz / gl, fz = gx / gl;
  let rs = (F - 0.5) / gl, rw = riverWidth(x, z);
  // A burn that runs along a lane slips underground rather than flooding it.
  const along = smoothstep(0.8, 0.97, Math.abs(sv) < Math.abs(sh) ? Math.abs(fz) : Math.abs(fx));
  rw -= along * Math.max(0, LANE_HALF + rw + 4 - lane);
  // Near the sea a burn sinks into the turf well short of the cliffs.
  const S = seaDist(x, z, lane);
  if (S < 26) rw -= (1 - smoothstep(10, 26, S)) * (rw + 12);
  // In the sands the burns run dry, leaving only their wadis, and the lochs are gone; the oases are the ponds.
  const sand = sandMask(x, z);
  if (sand > 0) rw -= smoothstep(0.1, 0.6, sand) * (rw + 12);
  let wl = Math.max((0.7 - L) / Math.max(Math.hypot(lx, lz), 0.0015), LANE_HALF + 7 - lane) + smoothstep(0.1, 0.6, sand) * 90;
  for (const st of STATIONS) {
    const d = Math.hypot(x - st.x, z - st.z);
    if (d < 40) {
      wl = Math.max(wl, 21 - d);
      if (Math.abs(rs) - rw < 21 - d) rs = (rs < 0 ? -1 : 1) * (21 - d + rw);
    }
  }
  for (const f of FETES) {
    const d = Math.hypot(x - f.x, z - f.z) - f.r;
    if (d < 20) {
      wl = Math.max(wl, 8 - d);
      if (Math.abs(rs) - rw < 8 - d) rs = (rs < 0 ? -1 : 1) * (8 - d + rw);
    }
  }
  for (const lk of FORCED_LOCHS) {
    const d = Math.hypot(x - lk.x, z - lk.z);
    if (d < lk.r + 20) {
      const wob = (vnoise(x / 11 + lk.x, z / 11 - lk.z, 59) - 0.5) * lk.r * 0.3;
      wl = Math.min(wl, Math.max(d - lk.r - wob, LANE_HALF + 4 - lane));
    }
  }
  for (const cn of CANALS) wl = Math.min(wl, Math.max(canalDist(cn, x, z), LANE_HALF + 4 - lane));
  wl = Math.min(wl, Math.max(pondDist(x, z), LANE_HALF + 4 - lane));
  if (headland) {
    const ax = headland.bx - headland.x, az = headland.bz - headland.z;
    const u = clamp(((x - headland.x) * ax + (z - headland.z) * az) / (ax * ax + az * az), 0, 1);
    const reach = headland.r - Math.hypot(x - headland.x - ax * u, z - headland.z - az * u);
    // A soft union, so the promontory flows out of the shore without a seam.
    wl = reach > wl ? reach + Math.max(0, 1.2 - (reach - wl)) * 0.4 : wl + Math.max(0, 1.2 - (wl - reach)) * 0.4;
  }
  const W = Math.min(Math.abs(rs) - rw, wl);
  return { rs, rw, wl, W, fx, fz, lane, S, sand };
}
// W is the inland water's distance (burns, lochs, ponds); S the sea's, whose cliffs drop from the land to SEA_Y.
function heightAt(x, z, W, S, sand = 0, lane = 99) {
  let h = landHeight(x, z) + coastLift(x, z, S) + dunes(x, z, sand, lane);
  const [st, d] = nearestStation(x, z);
  if (d < 30) h = lerp(st.h, h, smoothstep(13, 26, d));
  const dS = studyDist(x, z);
  if (dS < 14) h = lerp(STUDY.h, h, smoothstep(6, 13, dS));
  for (const f of FETES) {
    const dF = Math.hypot(x - f.x, z - f.z);
    if (dF < f.r + 10) h = lerp(f.h, h, smoothstep(f.r - 0.5, f.r + 10, dF));
  }
  h += dell(x, z)[0];
  let shore = smoothstep(0, 12, W);
  // Round the lighthouse the shelf drops sheer into the loch instead of shelving down to a beach.
  if (st.id === "lighthouse" && d < 42) shore = lerp(shore, smoothstep(0.1, 1.7 + (vnoise(x / 1.4, z / 1.4, 98) - 0.5) * 0.6, W), 1 - smoothstep(26, 42, d));
  h = lerp(WATER_Y + 0.22 * smoothstep(-0.6, 0.6, W), h, shore);
  if (S >= 0) return h;
  if (S <= -CLIFF) return SEA_Y;
  // A shelf of fallen rock at the foot, then the face, rounding over at the turf.
  const t = (S + CLIFF) / CLIFF, rough = (vnoise(x / 1.6, z / 1.6, 95) - 0.5) * 1.4 * t * (1 - t) * 4;
  return lerp(SEA_Y, h, 0.1 * smoothstep(0, 0.3, t) + 0.9 * smoothstep(0.18, 0.97, t)) + rough;
}
function yardAt(x, z) {
  // The study's patch of worn grass, ragged at the edge.
  const dS = studyDist(x, z);
  let own = dS < 9 ? 1 - smoothstep(5.2, 7.2, dS + (vnoise(x / 2.5, z / 2.5, 96) - 0.5) * 1.6) : 0;
  // A green gathering's ground is kept to lawn, its edge let go a little raggedly into the field.
  for (const f of FETES) {
    if (!f.lawn) continue;
    const d = Math.hypot(x - f.x, z - f.z) - f.r;
    if (d < 4) own = Math.max(own, 1 - smoothstep(-2.5, 1.5, d + (vnoise(x / 3, z / 3, 193) - 0.5) * 2));
  }
  const [st, d] = nearestStation(x, z);
  // Out on the headland the worn ground has no neat edge.
  if (st.id === "observatory") return Math.max(own, 1 - smoothstep(8.8, 12.2, d + (vnoise(x / 4.5, z / 4.5, 97) - 0.5) * 5));
  if (d > 26) return own;
  const [lx, lz] = toLocal(st, x, z);
  return Math.max(own, 1 - smoothstep(-0.9, 0.9, outlineDist(st, lx, lz)));
}

// One point, from scratch. Chunks repeat this arithmetic on a grid.
export function sample(x, z) {
  const sv = vLane(x, z), sh = hLane(x, z), lane = Math.min(Math.abs(sv), Math.abs(sh));
  const F = riverF(x, z), gx = (riverF(x + 1, z) - riverF(x - 1, z)) / 2, gz = (riverF(x, z + 1) - riverF(x, z - 1)) / 2;
  const L = lochL(x, z), lx = (lochL(x + 1, z) - lochL(x - 1, z)) / 2, lz = (lochL(x, z + 1) - lochL(x, z - 1)) / 2;
  const w = water(x, z, F, gx, gz, L, lx, lz, sv, sh);
  return { h: heightAt(x, z, w.W, w.S, w.sand, lane), W: Math.min(w.W, w.S), Wr: Math.abs(w.rs) - w.rw, Wl: w.wl, lane, sv, sh, yard: yardAt(x, z), high: Math.max(highMask(x, z), coastHeath(w.S)) * (1 - dell(x, z)[1]) * (1 - w.sand), sea: w.S, sand: w.sand };
}
// The height of open water here: the sea or the inland level.
export const waterY = (x, z) => (seaDist(x, z, laneDist(x, z)) < 0 ? SEA_Y : WATER_Y);

// Fields: warped Voronoi patches. The terrain shader repeats this arithmetic exactly.
const warpX = (x, z) => x + 5 * Math.sin(z * 0.07 + 2 * Math.sin(x * 0.031));
const warpZ = (x, z) => z + 5 * Math.sin(x * 0.06 - 2 * Math.sin(z * 0.027));
export const FIELD = { NONE: 0, HEDGE: 1, WALL: 2 };
export function field(x, z) {
  const px = warpX(x, z) / FIELD_CELL, pz = warpZ(x, z) / FIELD_CELL;
  const ix = Math.floor(px), iz = Math.floor(pz);
  let best = 1e9, bx = 0, bz = 0, mx = 0, mz = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const h = hash3(ix + i + OFF, iz + j + OFF, 11);
    const dx = ix + i + ((h & 0xffff) / 65535) * 0.8 + 0.1 - px, dz = iz + j + ((h >>> 16) / 65535) * 0.8 + 0.1 - pz;
    const d = dx * dx + dz * dz;
    if (d < best) { best = d; bx = ix + i; bz = iz + j; mx = dx; mz = dz; }
  }
  let border = 1e9, ox = 0, oz = 0, ex = 0, ez = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    if (!i && !j) continue;
    const cx = bx + i, cz = bz + j, h = hash3(cx + OFF, cz + OFF, 11);
    const dx = cx + ((h & 0xffff) / 65535) * 0.8 + 0.1 - px, dz = cz + ((h >>> 16) / 65535) * 0.8 + 0.1 - pz;
    const vx = dx - mx, vz = dz - mz, len = Math.hypot(vx, vz);
    const d = ((mx + dx) * 0.5 * vx + (mz + dz) * 0.5 * vz) / len;
    if (d < border) { border = d; ox = cx; oz = cz; ex = vx / len; ez = vz / len; }
  }
  const id = hash3(bx + OFF, bz + OFF, 12);
  const u = (hash3(bx + ox + 2 * OFF, bz + oz + 2 * OFF, 14 + (bx - ox) * (bz - oz)) & 0xffff) / 65535;
  return { id, pal: id % 9, border: border * FIELD_CELL, type: u < 0.68 ? FIELD.HEDGE : u < 0.9 ? FIELD.WALL : FIELD.NONE, dirX: ex, dirZ: ez };
}

// Chunks: a 33 x 33 vertex grid, plus aprons for normals and river gradients.
const N = CHUNK + 1, M = N + 2, G = M + 2;
const KEYS = ["h", "W", "Wr", "Wl", "lane", "yard", "high", "sea", "sand"];
export class Grid {
  constructor(ox, oz) {
    this.ox = ox; this.oz = oz;
    for (const k of KEYS) this[k] = new Float32Array(N * N);
  }
  at(x, z, out = {}) {
    const u = x - this.ox, v = z - this.oz;
    if (!(u >= 0 && v >= 0 && u <= CHUNK && v <= CHUNK)) return null;
    const i = Math.min(Math.floor(u), CHUNK - 1), j = Math.min(Math.floor(v), CHUNK - 1), fu = u - i, fv = v - j;
    const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
    for (const k of KEYS) {
      const f = this[k];
      out[k] = (f[a] * (1 - fu) + f[b] * fu) * (1 - fv) + (f[c] * (1 - fu) + f[d] * fu) * fv;
    }
    return out;
  }
}

export function buildChunk(cx, cz) {
  const ox = cx * CHUNK, oz = cz * CHUNK;
  const F = new Float64Array(G * G), L = new Float64Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const x = ox + i - 2, z = oz + j - 2;
    F[j * G + i] = riverF(x, z); L[j * G + i] = lochL(x, z);
  }
  const H = new Float64Array(M * M), info = new Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = ox + i - 1, z = oz + j - 1, g = (j + 1) * G + (i + 1);
    const sv = vLane(x, z), sh = hLane(x, z);
    const w = water(x, z, F[g], (F[g + 1] - F[g - 1]) / 2, (F[g + G] - F[g - G]) / 2, L[g], (L[g + 1] - L[g - 1]) / 2, (L[g + G] - L[g - G]) / 2, sv, sh);
    H[j * M + i] = heightAt(x, z, w.W, w.S, w.sand, w.lane);
    w.sv = sv; w.sh = sh;
    info[j * M + i] = w;
  }
  const grid = new Grid(ox, oz);
  const verts = new Float32Array(N * N * VERT_FLOATS);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j + 1) * M + (i + 1), o = (j * N + i) * VERT_FLOATS, x = ox + i, z = oz + j, w = info[k];
    const nx = H[k - 1] - H[k + 1], nz = H[k - M] - H[k + M], nl = Math.hypot(nx, 2, nz);
    const high = Math.max(highMask(x, z), coastHeath(w.S)) * (1 - dell(x, z)[1]) * (1 - w.sand), yard = yardAt(x, z);
    verts[o] = i; verts[o + 1] = H[k]; verts[o + 2] = j;
    verts[o + 3] = nx / nl; verts[o + 4] = 2 / nl; verts[o + 5] = nz / nl;
    verts[o + 6] = clamp(w.rs, -60, 60); verts[o + 7] = clamp(w.sv, -60, 60); verts[o + 8] = clamp(w.sh, -60, 60); verts[o + 9] = high;
    verts[o + 10] = w.rw; verts[o + 11] = clamp(w.wl, -60, 60); verts[o + 12] = w.fx; verts[o + 13] = w.fz; verts[o + 14] = yard; verts[o + 15] = clamp(w.S, -60, 60); verts[o + 16] = w.sand;
    const g = j * N + i;
    grid.h[g] = H[k]; grid.W[g] = Math.min(w.W, w.S); grid.Wr[g] = Math.abs(w.rs) - w.rw; grid.Wl[g] = w.wl;
    grid.lane[g] = w.lane; grid.yard[g] = yard; grid.high[g] = high; grid.sea[g] = w.S; grid.sand[g] = w.sand;
  }
  return { cx, cz, ox, oz, verts, grid };
}

// Stone bridges wherever an open lane meets a burn.
function bridgesFor(out, ox, oz) {
  const inside = (x, z) => x >= ox && z >= oz && x < ox + CHUNK && z < oz + CHUNK;
  const scan = (lanes, centre, slope, along, toXZ, yawOf) => {
    for (const i of lanes) {
      let wet = null;
      for (let t = along - 14; t <= along + CHUNK + 14; t += 0.5) {
        const [x, z] = toXZ(centre(i, t), t);
        const dry = sample(x, z).Wr >= 0.3;
        if (!dry && wet === null) wet = t;
        if (dry && wet !== null) {
          const tc = (wet + t) / 2, [bx, bz] = toXZ(centre(i, tc), tc);
          if (inside(bx, bz) && t - wet < 16 && laneDist(bx, bz) < 0.6) {
            const s = slope(i, tc);
            out.push({ k: "bridge", x: bx, z: bz, yaw: yawOf(s), len: (t - wet) * Math.sqrt(1 + s * s) + 4.5 });
          }
          wet = null;
        }
      }
    }
  };
  const near = (from, centre, mid) => {
    const out = [];
    for (let i = Math.floor(from / LANE) - 1; i <= Math.ceil((from + CHUNK) / LANE) + 1; i++) {
      const c = centre(i, mid);
      if (c > from - 30 && c < from + CHUNK + 30) out.push(i);
    }
    return out;
  };
  scan(near(ox, vCentre, oz + CHUNK / 2), vCentre, vSlope, oz, (u, t) => [u, t], s => Math.atan2(s, 1));
  scan(near(oz, hCentre, ox + CHUNK / 2), hCentre, hSlope, ox, (u, t) => [t, u], s => Math.atan2(1, s));
}

// Each station keeps a herd or two where visitors arrive: one in sight of a wide window, one of a tall one.
const HERDS = {
  garden: [["sheep", 6], ["cow", 3]], manor: [["sheep", 5], ["cow", 2]], lighthouse: [["sheep", 5], ["pony", 2]],
  smithy: [["cow", 3], ["pony", 2]], press: [["cow", 3], ["sheep", 5]], estate: [["sheep", 7], ["sheep", 5]],
  observatory: [["sheep", 5], ["pony", 2]], tearoom: [["sheep", 5], ["cow", 2]], painter: [["sheep", 6], ["pony", 2]], curio: [["sheep", 5], ["cow", 2]],
  camp: [["camel", 3], ["oryx", 3]],
};
// How far a point lies from the flagstone path that runs from a station out to its crossroads.
function pathDist(st, x, z) {
  const dx = st.junction[0] - st.x, dz = st.junction[1] - st.z, t = clamp(((x - st.x) * dx + (z - st.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - st.x - dx * t, z - st.z - dz * t);
}
let herds = null;
function stationHerds() {
  if (herds) return herds;
  herds = [];
  STATIONS.forEach((st, si) => {
    const hill = st.id === "smithy" || st.id === "observatory" ? 1 : 0.5, spots = [];
    const fits = (x, z, id) => {
      const g = sample(x, z);
      return g.lane > 3.2 && g.W > 3.2 && g.yard < 0.01 && g.high < hill && pathDist(st, x, z) > 2.5 && studyDist(x, z) > 13 && field(x, z).id === id;
    };
    for (let ri = 0; ri < 5; ri++) for (let ai = 0; ai < 18; ai++) {
      const a = (ai / 18) * Math.PI * 2 + ri * 0.35, rad = 15 + ri * 3, x = st.x + Math.sin(a) * rad, z = st.z + Math.cos(a) * rad;
      if (pathDist(st, x, z) < 6 || studyDist(x, z) < 16) continue;
      const g = sample(x, z);
      if (g.lane > 6 && g.W > 6 && g.yard < 0.01 && g.high < hill) spots.push({ x, z, id: field(x, z).id });
    }
    const views = [[st.x - st.q[0] * 6, st.z, 24, 15], [st.x, st.z - st.q[1] * 6, 10, 25]], taken = [];
    HERDS[st.id].forEach(([k, n], hi) => {
      const [vx, vz, ex, ez] = views[hi], R = rng(hash3(si + OFF, hi + OFF, 950));
      const seen = c => 1 - ((c.x - vx) / ex) ** 2 - ((c.z - vz) / ez) ** 2;
      const ranked = spots.filter(c => taken.every(t => Math.hypot(c.x - t.x, c.z - t.z) > 10)).sort((a, b) => seen(b) - seen(a));
      let best = null, members = [];
      for (const c of ranked.slice(0, 6)) {
        const got = [];
        for (let m = 0; m < n * 4 && got.length < n; m++) {
          const a = R() * Math.PI * 2, d = 1.2 + R() * 4.6, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
          if (got.every(o => Math.hypot(o.x - x, o.z - z) > 1.4) && fits(x, z, c.id)) got.push({ x, z });
        }
        if (got.length > members.length) { best = c; members = got; }
        if (members.length >= n) break;
      }
      if (!best || members.length < 2) return;
      taken.push(best);
      members.forEach((m, i) => herds.push({ k, x: m.x, z: m.z, yaw: R() * 6.28, field: best.id, home: [best.x, best.z], v: R(), lamb: k === "sheep" && i > 1 && R() < 0.35 }));
    });
  });
  return herds;
}

// What grows, grazes and stands in a chunk, in world coordinates.
export function chunkContent(chunk) {
  const { cx, cz, ox, oz, grid } = chunk;
  const out = [], r = rng(hash3(cx + OFF, cz + OFF, 900)), s = {};
  const at = (x, z) => grid.at(x, z, s);
  const ok = (x, z, lane = LANE_HALF + 1.8, wet = 1.6) => {
    const g = at(x, z);
    return !!g && g.lane > lane && g.W > wet && g.yard < 0.01 && studyDist(x, z) > 11 && walkDist(x, z) > 2.2 && feteDist(x, z) > 2;
  };
  const inside = (x, z) => x >= ox && z >= oz && x < ox + CHUNK && z < oz + CHUNK;
  // Out west the glen gives way to the Sands: the green things below keep to the green, and the desert has its own.
  const dryHere = sandMask(ox + 16, oz + 16) > 0.4, dry = () => s.sand > 0.35;
  // Birch and oak hang over the smithy's dell, thinning out on the near bank so the yard stays in view.
  const sm = SMITHY ??= stationById("smithy");
  if (Math.abs(ox + CHUNK / 2 - sm.x) < CHUNK / 2 + 34 && Math.abs(oz + CHUNK / 2 - sm.z) < CHUNK / 2 + 34) {
    const rw = rng(hash3(cx + OFF, cz + OFF, 901));
    for (let k = 0; k < 90; k++) {
      const x = ox + rw() * CHUNK, z = oz + rw() * CHUNK, v = rw(), sc = rw();
      const [lx, lz] = toLocal(sm, x, z), od = outlineDist(sm, lx, lz);
      if (od < 1.4 || od > 12 + 9 * v || !ok(x, z, LANE_HALF + 2.5, 2.5)) continue;
      if (lz > 0 && lx < 4 && od < 11 - 6 * smoothstep(-4, 8, lx)) continue;
      if (Math.abs(lx + 8.2) < 1.6 && lz < -12) continue;
      out.push({ k: v < 0.72 ? "birch" : "tree", x, z, s: v < 0.72 ? 0.85 + sc * 0.45 : 0.9 + sc * 0.4, yaw: sc * 6.28, v });
    }
  }

  for (let gz = 0; gz < 16; gz++) for (let gx = 0; gx < 16; gx++) {
    const x = ox + gx * 2 + r() * 2, z = oz + gz * 2 + r() * 2, roll = r(), v = r();
    if (roll > 0.42 || !ok(x, z)) continue;
    if (s.high > 0.5 || s.sand > 0.2) continue;
    const f = field(x, z);
    if (f.type !== FIELD.HEDGE || f.border > 0.85) continue;
    out.push({ k: v < 0.085 ? "blossom" : "tree", x, z, s: 0.75 + r() * 0.45, yaw: r() * 6.28, v });
  }
  if (r() < 0.6) {
    const x = ox + 3 + r() * 26, z = oz + 3 + r() * 26, v = r(), sc = 1 + r() * 0.4;
    if (ok(x, z, 4, 3) && dry()) out.push({ k: "acacia", x, z, s: 0.8 + (sc - 1) * 0.8, yaw: v * 6.28, v });
    else if (s.high < 0.35 && s.sand < 0.2 && ok(x, z, 4, 3)) {
      const f = field(x, z);
      if (f.border > 4 && f.pal !== 7) out.push({ k: v < 0.1 ? "blossom" : "tree", x, z, s: sc, yaw: r() * 6.28, v });
    }
  }
  if (r() < 0.4) {
    const x0 = ox + 6 + r() * 20, z0 = oz + 6 + r() * 20, n = 4 + Math.floor(r() * 5);
    for (let k = 0; k < n; k++) {
      const a = r() * 6.28, d = 1.5 + r() * 5, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, v = r();
      if (inside(x, z) && ok(x, z) && s.sea > 34 && s.sand < 0.2) out.push({ k: v < 0.06 ? "blossom" : s.high > 0.4 ? "pine" : "tree", x, z, s: 0.8 + r() * 0.5, yaw: r() * 6.28, v });
    }
  }
  for (let k = 0; k < 14; k++) {
    const x = ox + r() * CHUNK, z = oz + r() * CHUNK, roll = r(), v = r();
    if (!ok(x, z)) continue;
    // The sand keeps to saltbush and wind-cut red rock.
    if (dry()) {
      if (roll < 0.3) out.push({ k: "scrub", x, z, s: 0.6 + v * 0.6, yaw: v * 6.28, v });
      else if (roll < 0.38) out.push({ k: "rock", x, z, s: 0.5 + v * 0.9, yaw: v * 6.28, v, red: true });
      continue;
    }
    // The sea wind keeps the cliff tops to gorse, heather and bare rock.
    if (s.sea < 34) {
      if (roll < 0.3) out.push({ k: "gorse", x, z, s: 0.6 + v * 0.5, yaw: v * 6.28, v });
      else if (roll < 0.62) out.push({ k: "heath", x, z, v });
      else if (roll < 0.74) out.push({ k: "rock", x, z, s: 0.5 + v * 0.8, yaw: v * 6.28, v });
    } else if (s.high > 0.45 && roll < 0.45) out.push({ k: "pine", x, z, s: 0.8 + v * 0.5, yaw: v * 6.28, v });
    else if ((s.high > 0.2 && roll < 0.6) || roll < 0.1) out.push({ k: "gorse", x, z, s: 0.7 + v * 0.6, yaw: v * 6.28, v });
    else if (s.high > 0.5 && roll < 0.75) out.push({ k: "rock", x, z, s: 0.6 + v, yaw: v * 6.28, v });
  }
  // The haven's wild garden, from its own stream so the rest of the glen keeps its places. Long grass gathers along
  // the field edges and in patches the wind combs; flowers come in drifts, one kind to a stretch of country; silver
  // grass on the moor's edge, red lilies and iris by the water, now and then a momiji or a stand of bamboo by a burn,
  // and hydrangeas along the lanes.
  {
    const rg = rng(hash3(cx + OFF, cz + OFF, 902));
    for (let k = 0; k < 38; k++) {
      const x = ox + rg() * CHUNK, z = oz + rg() * CHUNK, v = rg(), sc = rg();
      if (!ok(x, z, LANE_HALF + 0.8, 0.9)) continue;
      const f = field(x, z), wild = vnoise(x * 0.05, z * 0.05, 903), wet = s.W < 5;
      if (dry()) { if (v < 0.3 && s.sand < 0.9) out.push({ k: "dunegrass", x, z, s: 0.8 + sc * 0.4, v }); continue; }
      if (s.sea < 34) { if (v < 0.35) out.push({ k: "grass", x, z, s: 0.8 + sc * 0.3, v, pal: 4 }); continue; }
      if (s.high > 0.2 && s.high < 0.75 && v < 0.4) { out.push({ k: "susuki", x, z, s: 0.85 + sc * 0.35, v }); continue; }
      if (wet && v < 0.3) { out.push({ k: "drift", f: vnoise(x * 0.02, z * 0.02, 904) < 0.5 ? "higanbana" : "iris", x, z, s: 0.7 + sc * 0.5, v }); continue; }
      if (f.pal >= 6 && f.border > 1.6) continue;
      const bloom = vnoise(x * 0.03, z * 0.03, 907);
      if (f.pal < 6 && bloom > 0.6 && v < 0.6) {
        const tone = vnoise(x * 0.008 + 40, z * 0.008, 905);
        out.push({ k: "drift", f: tone < 0.4 ? "cosmos" : tone < 0.55 ? "buttercup" : tone < 0.72 ? "bluebell" : "cosmos", x, z, s: 0.9 + sc * 0.6, v });
      } else if (f.border < 1.8 || wild > 0.5 || v < 0.3) out.push({ k: "grass", x, z, s: 0.9 + sc * 0.4, v, pal: f.pal });
    }
    if (rg() < 0.22) {
      const x = ox + 4 + rg() * 24, z = oz + 4 + rg() * 24, v = rg();
      if (ok(x, z, 4, 3) && s.high < 0.4 && s.sea > 34 && s.sand < 0.2) out.push({ k: "maple", x, z, s: 0.85 + rg() * 0.4, yaw: rg() * 6.28, v });
    }
    if (vnoise(ox * 0.012, oz * 0.012, 906) > 0.58) for (let t = 0; t < 3; t++) {
      const x = ox + 4 + rg() * 24, z = oz + 4 + rg() * 24, v = rg();
      if (ok(x, z, 4, 2.5) && s.W < 14 && s.high < 0.45 && s.sand < 0.2) { out.push({ k: "bamboo", x, z, s: 0.9 + rg() * 0.3, yaw: rg() * 6.28, v }); break; }
    }
    for (let k = 0; k < 6; k++) {
      const x = ox + rg() * CHUNK, z = oz + rg() * CHUNK, v = rg(), g = at(x, z);
      if (g && g.lane > LANE_HALF + 1.2 && g.lane < LANE_HALF + 2.6 && v < 0.35 && ok(x, z, LANE_HALF + 1.2, 2) && s.sand < 0.2) out.push({ k: "hydrangea", x, z, s: 0.8 + rg() * 0.35, yaw: rg() * 6.28, v });
    }
  }
  for (let k = 0; k < 4; k++) {
    const x = ox + 4 + r() * 24, z = oz + 4 + r() * 24, yaw = r() * 3.14;
    if (!ok(x, z, 4, 4) || s.sand > 0.2) continue;
    const f = field(x, z);
    if (f.pal !== 7 || f.border < 3) continue;
    for (let b = 0; b < 3; b++) {
      const bx = x + Math.cos(yaw) * b * 3.2, bz = z + Math.sin(yaw) * b * 3.2;
      if (inside(bx, bz) && ok(bx, bz, 3, 3) && field(bx, bz).id === f.id) out.push({ k: "bale", x: bx, z: bz, yaw: yaw + r() * 0.6 });
    }
  }
  if (r() < 0.45) {
    const vertical = r() < 0.5, side = r() < 0.5 ? -1 : 1, t = 8 + r() * 16;
    const i = Math.round((vertical ? ox + 16 : oz + 16) / LANE);
    const u = vertical ? vCentre(i, oz + t) : hCentre(i, ox + t);
    const x = vertical ? u + side * 7.5 : ox + t, z = vertical ? oz + t : u + side * 7.5;
    if (inside(x, z) && ok(x, z, 5, 5) && laneDist(vertical ? u : x, vertical ? z : u) < 0.5) {
      const yaw = vertical ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : side > 0 ? Math.PI : 0;
      const tent = dry();
      out.push({ k: tent ? "tent" : "cottage", x, z, yaw, v: r() });
      if (r() < 0.6 && !tent) out.push({ k: "bike", x: x + Math.cos(yaw) * 3.75 + Math.sin(yaw) * 0.5, z: z - Math.sin(yaw) * 3.75 + Math.cos(yaw) * 0.5, yaw });
    }
  }
  if (r() < 0.035) {
    const x0 = ox + 8 + r() * 16, z0 = oz + 8 + r() * 16;
    if (ok(x0, z0, 9, 8) && s.sand < 0.2) for (let k = 0, n = 7 + Math.floor(r() * 3); k < n; k++) {
      const a = (k / n) * 6.28 + r() * 0.3;
      out.push({ k: "stone", x: x0 + Math.cos(a) * 4.2, z: z0 + Math.sin(a) * 4.2, s: 0.8 + r() * 0.5, yaw: a + r() });
    }
  }
  // Camels keep to the sand and everything else to the grass.
  const herd = (kind, n, spread) => {
    const ofSand = kind === "camel", suits = () => ofSand === s.sand > 0.3;
    for (let t = 0; t < 4; t++) {
      const x0 = ox + 5 + r() * 22, z0 = oz + 5 + r() * 22;
      if (!ok(x0, z0, 4, 4) || !suits()) continue;
      const f = field(x0, z0);
      for (let k = 0; k < n; k++) {
        const a = r() * 6.28, d = r() * spread, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, v = r(), lamb = (kind === "sheep" || kind === "camel") && k > 1 && r() < 0.25;
        if (inside(x, z) && ok(x, z, 3, 3) && suits() && field(x, z).id === f.id) out.push({ k: kind, x, z, yaw: r() * 6.28, field: f.id, home: [x0, z0], v, lamb });
      }
      return;
    }
  };
  if (r() < 0.58) herd("sheep", 4 + Math.floor(r() * 6), 7);
  if (r() < 0.18) herd("cow", 2 + Math.floor(r() * 3), 6);
  if (r() < 0.1) herd("pony", 1 + Math.floor(r() * 2), 5);
  if (dryHere && r() < 0.3) herd("camel", 2 + Math.floor(r() * 3), 8);
  for (const m of stationHerds()) if (inside(m.x, m.z)) out.push({ ...m, home: [...m.home] });
  // The painter's rowing boat lies tied off the end of the jetty.
  for (const st of STATIONS) if (st.id === "painter") {
    const c = Math.cos(st.face), s = Math.sin(st.face), x = st.x + c * 17.5 + s * 4.0, z = st.z - s * 17.5 + c * 4.0;
    if (inside(x, z)) out.push({ k: "boat", x, z, yaw: st.face + Math.PI / 2, fixed: true });
  }
  for (let k = 0; k < 12; k++) {
    const x = ox + r() * CHUNK, z = oz + r() * CHUNK, g = at(x, z);
    if (g && g.Wl < -3 && g.W < -3 && g.W > -9 && pondDist(x, z) > 3) {
      if (r() < 0.7) out.push({ k: "boat", x, z, yaw: r() * 6.28 });
      break;
    }
  }
  for (const pd of pondsIn(ox, oz, ox + CHUNK, oz + CHUNK)) {
    // An oasis keeps flamingos rather than ducks: they stand in the shallows round its rim.
    if (sandMask(pd.x, pd.z) > 0.4) {
      const rp = rng(hash3(cx + OFF, cz + OFF, 928));
      for (let d = 0, n = 2 + Math.floor(rp() * 4); d < n; d++) {
        const a = rp() * 6.28, rr = pd.r * (0.78 + rp() * 0.12);
        out.push({ k: "heron", x: pd.x + Math.cos(a) * rr, z: pd.z + Math.sin(a) * rr, yaw: a + Math.PI, v: rp(), flamingo: true });
      }
      continue;
    }
    if (r() < 0.65) for (let d = 0, n = 2 + Math.floor(r() * 2); d < n; d++) out.push({ k: "duck", x: pd.x + (r() - 0.5) * 2, z: pd.z + (r() - 0.5) * 2, yaw: r() * 6.28, home: [pd.x, pd.z], v: r() });
  }
  for (let k = 0; k < 10; k++) {
    const x = ox + r() * CHUNK, z = oz + r() * CHUNK, g = at(x, z);
    if (g && g.W < -0.8 && g.sea > 1 && pondDist(x, z) > 3) {
      if (r() < 0.45) for (let d = 0, n = 2 + Math.floor(r() * 3); d < n; d++) out.push({ k: "duck", x: x + (r() - 0.5) * 2, z: z + (r() - 0.5) * 2, yaw: r() * 6.28, home: [x, z], v: r() });
      break;
    }
  }
  // Sandstone fallen from the cliffs lies along the foot, half in the surf; only where a real face rises.
  const e = {}, seaAt = (x, z) => grid.at(x, z, e)?.sea ?? NaN;
  for (let k = 0; k < 90; k++) {
    const x = ox + r() * CHUNK, z = oz + r() * CHUNK, g = at(x, z), sc = 0.45 + r() * 0.8, yaw = r() * 6.28, v = r();
    if (!g || !(g.sea < 0.6 - CLIFF && g.sea > -1.4 - CLIFF)) continue;
    if (Math.hypot(seaAt(x + 1, z) - seaAt(x - 1, z), seaAt(x, z + 1) - seaAt(x, z - 1)) > 1.3) out.push({ k: "skerry", x, z, s: sc, yaw, v });
  }
  // Now and then a fishing coble rides at anchor off the cliffs.
  for (let k = 0; k < 6; k++) {
    const x = ox + 4 + r() * 24, z = oz + 4 + r() * 24, g = at(x, z);
    if (g && g.sea < -12 && g.sea > -40) {
      if (r() < 0.35) out.push({ k: "coble", x, z, yaw: r() * 6.28, v: r() });
      break;
    }
  }
  if (dryHere) sands(out, chunk, ok, inside, s);
  // The agents who keep no house are out at their pastimes: now and then one sits on a bank with a rod over the water,
  // more often they're out on the open grass. (Who it is, Life decides.)
  const rf = rng(hash3(cx + OFF, cz + OFF, 908));
  if (rf() < 0.6) {
    const bank = rf() < 0.35, TREES = new Set(["tree", "birch", "blossom", "pine", "maple", "bamboo", "palm", "acacia"]);
    // Out under the open sky, with no canopy between them and the view, which looks on from the south.
    const sky = (x, z) => !out.some(o => TREES.has(o.k) && (Math.hypot(o.x - x, o.z - z) < 4.5 || (o.z > z && o.z - z < 9 && Math.abs(o.x - x) < 4)));
    for (let k = 0; k < 16; k++) {
      const x = ox + 3 + rf() * 26, z = oz + 3 + rf() * 26, g = at(x, z);
      if (!g || g.yard > 0.01 || g.sea < 34 || studyDist(x, z) < 11 || walkDist(x, z) < 2.2) continue;
      if (bank ? g.W > 0.5 && g.W < 2.2 && g.lane > LANE_HALF + 1.5 && pondDist(x, z) > 2 : ok(x, z, 3, 2.5) && g.high < 0.75 && sky(x, z)) {
        out.push({ k: "wanderer", x, z, yaw: rf() * 6.28, v: rf(), bank, sand: g.sand > 0.5 });
        break;
      }
    }
  }
  // Now and then a picnic out on the green: a blanket spread on level grass, well off the lane, with the view to itself.
  const rp = rng(hash3(cx + OFF, cz + OFF, 935));
  if (!dryHere && rp() < 0.18) {
    const KEEP = new Set(["cottage", "station", "study", "bridge", "stone", "bale", "folly", "boat", "coble", "skerry", "tree", "pine", "maple", "birch", "blossom"]);
    for (let t = 0; t < 10; t++) {
      const x = ox + 6 + rp() * 20, z = oz + 6 + rp() * 20, g = at(x, z);
      if (!g || g.sand > 0.15 || g.sea < 30 || g.high > 0.55 || !ok(x, z, 6, 4) || feteDist(x, z) < 10) continue;
      let lo = g.h, hi = g.h, wet = false;
      for (let k = 0; k < 8; k++) {
        const gk = at(x + Math.cos(k * 0.785) * 3.2, z + Math.sin(k * 0.785) * 3.2);
        if (!gk || gk.W < 2.5 || gk.yard > 0.01) { wet = true; break; }
        lo = Math.min(lo, gk.h); hi = Math.max(hi, gk.h);
      }
      if (wet || hi - lo > 0.7 || out.some(o => (KEEP.has(o.k) || o.field) && Math.hypot(o.x - x, o.z - z) < 5)) continue;
      for (let k = out.length - 1; k >= 0; k--) if (Math.hypot(out[k].x - x, out[k].z - z) < 3.6) out.splice(k, 1);
      out.push({ k: "picnic", x, z, yaw: rp() * 6.28, v: rp() });
      break;
    }
  }
  // Wild things: hares on the fields, a fox about its business, red deer up on the hill, a heron in the shallows.
  const wild = (seed, chance, kind, n, test, spread = 4) => {
    const rw = rng(hash3(cx + OFF, cz + OFF, seed));
    if (rw() > chance) return;
    for (let t = 0; t < 8; t++) {
      const x0 = ox + 4 + rw() * 24, z0 = oz + 4 + rw() * 24, g = at(x0, z0);
      if (!g || !test(g, x0, z0)) continue;
      for (let k = 0; k < n; k++) {
        const a = rw() * 6.28, d = k ? 1 + rw() * spread : 0, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, gk = at(x, z);
        if (inside(x, z) && gk && test(gk, x, z)) out.push({ k: kind, x, z, yaw: rw() * 6.28, home: [x0, z0], v: rw(), wild: true });
      }
      return;
    }
  };
  const open = (g, x, z) => ok(x, z, 3, 3) && g.sea > 30 && g.sand < 0.3;
  wild(909, 0.32, "hare", 1 + Math.floor(hash3(cx + OFF, cz + OFF, 912) % 2), (g, x, z) => open(g, x, z) && g.high < 0.6);
  wild(910, 0.08, "fox", 1, open);
  wild(911, 0.3, "deer", 2 + (hash3(cx + OFF, cz + OFF, 913) % 3), (g, x, z) => open(g, x, z) && g.high > 0.2 && g.high < 0.75, 6);
  wild(917, 0.3, "heron", 1, (g, x, z) => g.W < -0.25 && g.W > -1.3 && g.sea > 34 && g.lane > LANE_HALF + 1 && pondDist(x, z) > 2);
  // And out on the sand: a fennec with ears like sails, and oryx walking the dune crests in file.
  if (dryHere) {
    const sandy = (g, x, z) => ok(x, z, 3, 2.5) && g.sand > 0.55;
    wild(929, 0.22, "fennec", 1 + (hash3(cx + OFF, cz + OFF, 930) % 2), sandy, 3);
    wild(931, 0.24, "oryx", 2 + (hash3(cx + OFF, cz + OFF, 932) % 3), sandy, 7);
  }
  // Now and then, out on open level ground well away from the lanes, something a settler built for the joy of it.
  const rq = rng(hash3(cx + OFF, cz + OFF, 918));
  if (rq() < 0.3) {
    // Whatever grows or wanders can make way; anything built, or anyone's flock, cannot.
    const BUILT = new Set(["cottage", "tent", "hearth", "hoodoo", "bike", "station", "study", "bridge", "stone", "bale", "boat", "coble", "skerry", "wanderer"]);
    for (let t = 0; t < 10; t++) {
      const x = ox + 7 + rq() * 18, z = oz + 7 + rq() * 18, g = at(x, z);
      if (!g || g.sea < 30 || g.high > 0.7 || !ok(x, z, LANE_HALF + 6, 2.5) || walkDist(x, z) < 7 || studyDist(x, z) < 16) continue;
      const fl = field(x, z), sandy = g.sand > 0.5;
      if (!sandy && (fl.pal === 6 || fl.pal === 7 || fl.border < 4)) continue;
      let lo = Infinity, hi = -Infinity, wet = false;
      for (let k = 0; k < 9; k++) {
        const gk = at(x + (k ? Math.cos(k * 0.785) * 6 : 0), z + (k ? Math.sin(k * 0.785) * 6 : 0));
        if (!gk || gk.W < 1.2 || gk.yard > 0.01) { wet = true; break; }
        lo = Math.min(lo, gk.h); hi = Math.max(hi, gk.h);
      }
      if (wet || hi - lo > (sandy ? 1.1 : 1.6) || out.some(o => (BUILT.has(o.k) || o.field) && Math.hypot(o.x - x, o.z - z) < 10)) continue;
      for (let k = out.length - 1; k >= 0; k--) if (Math.hypot(out[k].x - x, out[k].z - z) < 6.5) out.splice(k, 1);
      out.push({ k: "folly", x, z, yaw: (rq() - 0.5) * 1.2, v: rq(), form: hash3(cx + OFF, cz + OFF, 919) % 4, sand: sandy });
      break;
    }
  }
  // The gatherings keep their grounds clear; each is laid out by whichever chunk holds its middle.
  if (FETES.some(f => Math.abs(f.x - ox - CHUNK / 2) < f.r + CHUNK && Math.abs(f.z - oz - CHUNK / 2) < f.r + CHUNK)) {
    for (let k = out.length - 1; k >= 0; k--) if (feteDist(out[k].x, out[k].z) < 1.5) out.splice(k, 1);
  }
  bridgesFor(out, ox, oz);
  for (const st of STATIONS) if (inside(st.x, st.z)) out.push({ k: "station", id: st.id, x: st.x, z: st.z, yaw: st.yaw, st });
  if (inside(STUDY.x, STUDY.z)) out.push({ k: "study", x: STUDY.x, z: STUDY.z, yaw: STUDY.yaw, st: STUDY });
  for (const f of FETES) if (inside(f.x, f.z)) out.push({ k: f.k, x: f.x, z: f.z, yaw: f.yaw, v: 0.5, f });
  return out;
}

// The Sands: date palms ringing each oasis and following the dry wadis, a Bedouin camp now and then (black tents
// facing a hearth, rugs out, the coffee on the coals) and red rock the wind has carved into stacks and arches.
const CAMP_CLEARS = new Set(["scrub", "dunegrass", "rock", "acacia", "palm"]);
function sands(out, chunk, ok, inside, s) {
  const { cx, cz, ox, oz, grid } = chunk, rd = rng(hash3(cx + OFF, cz + OFF, 933)), lv = {};
  // Whether the ground within R of a spot stays within `tol` of level, so nothing built ends up half under a dune.
  const level = (x0, z0, R, tol) => {
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < 13; k++) {
      const d = k === 0 ? 0 : k < 7 ? R : R * 0.5, a = k * 1.047 + (k > 6 ? 0.52 : 0), g = grid.at(x0 + Math.cos(a) * d, z0 + Math.sin(a) * d, lv);
      if (!g) return false;
      lo = Math.min(lo, g.h); hi = Math.max(hi, g.h);
    }
    return hi - lo < tol;
  };
  // Each oasis plants its own ring, so the palms agree across a chunk edge.
  for (const pd of pondsIn(ox - 10, oz - 10, ox + CHUNK + 10, oz + CHUNK + 10)) {
    if (sandMask(pd.x, pd.z) < 0.4) continue;
    const rp = rng(hash3(Math.round(pd.x) + OFF, Math.round(pd.z) + OFF, 934)), n = 7 + Math.floor(pd.r * 1.2);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.28 + rp() * 0.6, d = pd.r + 1.4 + rp() * 3.6, x = pd.x + Math.cos(a) * d, z = pd.z + Math.sin(a) * d, v = rp(), sc = rp();
      if (inside(x, z) && ok(x, z, LANE_HALF + 2, 0.9)) out.push({ k: "palm", x, z, s: 0.8 + sc * 0.5, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), v, lean: 0.12 + v * 0.22 });
    }
  }
  for (let k = 0; k < 12; k++) {
    const x = ox + rd() * CHUNK, z = oz + rd() * CHUNK, v = rd(), sc = rd();
    if (!ok(x, z, LANE_HALF + 2, 1) || s.sand < 0.45) continue;
    if (s.Wr < 15.5 && v < 0.55) out.push({ k: v < 0.36 ? "palm" : "acacia", x, z, s: 0.8 + sc * 0.4, yaw: sc * 6.28, v, lean: 0.1 + sc * 0.2 });
  }
  if (rd() < 0.12) {
    const x = ox + 6 + rd() * 20, z = oz + 6 + rd() * 20, v = rd(), sc = rd(), yaw = rd() * 6.28;
    if (ok(x, z, LANE_HALF + 6, 2) && s.sand > 0.6 && walkDist(x, z) > 6 && studyDist(x, z) > 16 && level(x, z, 3, 1.4)) out.push({ k: "hoodoo", x, z, s: 0.8 + sc * 0.6, yaw, v });
  }
  if (rd() < 0.45) for (let t = 0; t < 10; t++) {
    const x0 = ox + 9 + rd() * 14, z0 = oz + 9 + rd() * 14;
    if (!ok(x0, z0, LANE_HALF + 8, 3) || s.sand < 0.55 || walkDist(x0, z0) < 9 || studyDist(x0, z0) < 18 || !level(x0, z0, 3.2, 0.6)) continue;
    if (out.some(o => (o.k === "hoodoo" || o.k === "station" || o.k === "tent") && Math.hypot(o.x - x0, o.z - z0) < 14)) continue;
    const n = 2 + Math.floor(rd() * 2), a0 = rd() * 6.28, camp = [{ k: "hearth", x: x0, z: z0, yaw: a0, v: rd() }];
    for (let k = 0; k < n; k++) {
      const a = a0 + ((k + 0.5) / n) * 6.28 + (rd() - 0.5) * 0.5, d = 5.6 + rd() * 1.4, x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d;
      if (ok(x, z, LANE_HALF + 5, 3) && level(x, z, 4.2, 0.8)) camp.push({ k: "tent", x, z, yaw: a + Math.PI, v: rd(), camp: true });
    }
    if (camp.length < 2) continue;
    for (let k = out.length - 1; k >= 0; k--) {
      const o = out[k];
      if (CAMP_CLEARS.has(o.k) && camp.some(c => Math.hypot(o.x - c.x, o.z - c.z) < (c.k === "tent" ? 4.2 : 3.4))) out.splice(k, 1);
    }
    out.push(...camp);
    break;
  }
}

// The haven's places are named the way its settlers talk: Scots hill-words and Japanese weather-words, either way round.
const FIRST = ["Whin", "Hoshi", "Gowan", "Komorebi", "Rowan", "Tsuki", "Birk", "Kaze", "Hazel", "Hotaru", "Bonnie", "Kasumi", "Mavis", "Momiji", "Linn", "Nagi", "Heather", "Yuki", "Bramble", "Sora", "Lintie", "Ame"];
const SECOND = ["Brae", "Burn", "Haugh", "Muir", "Moss", "Knowe", "Glen", "Howe", "Rig", "Shaw", "Lea", "Hara", "Sawa", "Tani"];
// Out on the Sands they talk the way the desert does, and the settlers there kept the habit of naming it twice.
const DUNE_FIRST = ["Wadi", "Ain", "Bir", "Qasr", "Ramlat", "Nakhl", "Jebel", "Tal", "Rimal", "Bab"];
const DUNE_SECOND = ["al-Nujum", "al-Hilal", "Zahra", "al-Qamar", "Layla", "al-Rih", "Sakina", "al-Fajr", "Yasmin", "al-Sahar", "Noor", "al-Baqa"];
export function regionName(x, z) {
  const f = feteAt(x, z, 8);
  if (f?.name) return f.name;
  const h = hash3(Math.round(x / LANE) + OFF, Math.round(z / LANE) + OFF, 77);
  if (sandMask(x, z) > 0.5) return `${DUNE_FIRST[h % DUNE_FIRST.length]} ${DUNE_SECOND[(h >>> 8) % DUNE_SECOND.length]}`;
  return `${FIRST[h % FIRST.length]} ${SECOND[(h >>> 8) % SECOND.length]}`;
}

// Where a visitor first stands depends on their local hour: the press at dawn, the lighthouse late at night.
const SPAWN_BY_HOUR = [[5, "press"], [7, "garden"], [9, "estate"], [11, "observatory"], [13, "smithy"], [15, "tearoom"], [17, "painter"], [19, "curio"], [21, "manor"], [23, "lighthouse"]];
export function spawnStation(hour) {
  let id = "lighthouse";
  for (const [from, station] of SPAWN_BY_HOUR) if (hour >= from) id = station;
  return stationById(id);
}
export function spawnPoint(station, random, tall = null) {
  const [jx, jz] = station.junction;
  for (let k = 0; k < 24; k++) {
    // Prefer the two arms that run past the station, so the visitor arrives within sight of it:
    // beside it in a wide window (the lane running north and south), below or above it in a tall one.
    const roll = random() < 0.5, vertical = tall == null || k >= 8 ? roll : !tall, side = k < 16 ? (vertical ? station.q[1] : station.q[0]) : random() < 0.5 ? -1 : 1;
    const d = side * (7 + random() * 9);
    const x = vertical ? vCentre(Math.round(jx / LANE), jz + d) : jx + d, z = vertical ? jz + d : hCentre(Math.round(jz / LANE), jx + d);
    const p = sample(x, z);
    if (p.W > 1 && p.lane < 1) return [x, z];
  }
  return [jx, jz];
}
