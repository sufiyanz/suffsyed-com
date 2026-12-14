// Everything that stands on the glen, built from seven instanced shapes.
import { MESH, MAT, MESHES, PART_FLOATS, GLOW_FLOATS } from "./render.js";
import { PALETTE, sample, laneDist, outlineRay, chunkContent, STATIONS, FORCED_LOCHS, LANE_HALF, WATER_Y, SEA_Y, CLIFF, CHUNK, rng, hash3, outlineDist } from "./land.js";

const { BALL, LUMP, BOX, CYL, CONE, ROOF, TORUS, HEX } = MESH;
const { MATTE, LEAF, WOOL, STONE, GLOW, PUFF, GLASS } = MAT;
const PI = Math.PI, TAU = PI * 2, HALF = PI / 2;

const colours = new Map();
export function C(hex) {
  let c = colours.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    colours.set(hex, c);
  }
  return c;
}
const shade = (c, k) => [Math.min(c[0] * k, 1), Math.min(c[1] * k, 1), Math.min(c[2] * k, 1)];
const pick = (list, v) => list[Math.min(Math.floor(v * list.length), list.length - 1)];

const K = {
  white: C("#f3efe6"), lime: C("#e9e3d6"), slate: C("#7d828a"), pot: C("#c8643c"), pane: C("#4a5866"), sill: C("#fbf9f3"),
  plinth: C("#a39d93"), trunk: C("#7a5a3c"), stone: C("#a19d95"), dyke: C("#9b9792"), flag: C("#c2bbad"), rock: C("#9a978f"),
  wood: C("#8f6440"), plank: C("#b98d5c"), oak: C("#6e4a2e"), straw: C("#dcbc68"), dark: C("#2b2a2a"), ink: C("#232026"),
  wool: C("#f6f3ec"), ginger: C("#b8663a"), horn: C("#efe3c8"), hoof: C("#4a3a30"),
  tyre: C("#2a2a2e"), steel: C("#c9c6c0"), red: C("#c8382e"), saddle: C("#4a3426"), wicker: C("#b8874a"),
  warm: C("#ffcf7a"), bulb: C("#ffe066"), smoke: C("#f4f2ee"), paper: C("#f7f3e8"), leafDark: C("#4f7a32"), gorse: C("#f2cc3a"),
  brass: C("#b8913a"), copper: C("#b87333"), honey: C("#d9b77a"), thatch: C("#cfae6a"), verdigris: C("#7fa89a"),
  oxblood: C("#6b3a2a"), navy: C("#2f3b4c"), soil: C("#6b4a32"), gold: C("#c9a24a"), iron: C("#3d3b3a"),
  coal: C("#ff8a3d"), ember: C("#ff6a2a"), cloth: C("#f3ecdc"), check: C("#b24b4b"), tea: C("#a0612e"), coffee: C("#5a3a22"),
  water: C("#bcd7e6"), bug: C("#e8f58a"), sage: C("#7a8f6a"), cream: C("#efe6cf"), rope: C("#cdb98f"), sandstone: C("#b9997c"), turf: C("#8fae5c"),
};
// The real work left about the houses (content/agentfleet.json), by house: set once by the world before it builds.
let WORKS = new Map();
export function furnish(works = []) { WORKS = new Map(works.map(w => [w.house, w])); }
// A picture's top, middle and bottom, a little washed towards the paper so it sits in the painting.
const wash = (hex, k = 0.2) => { const c = C(hex), q = K.paper; return [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k, c[2] + (q[2] - c[2]) * k]; };
// Three bands of a picture laid flat, its top towards -z.
function picture(p, x, y, z, w, d, tones, k = 0.2) {
  tones.forEach((t, j) => p.add(BOX, x, y, z - d / 3 + (j * d) / 3, w, 0.002, d / 3 + 0.001, wash(t, k)));
}

const HEATHER = ["#9c6b9e", "#b07aa8", "#8a5c8c"].map(C);
const LEAVES = ["#5f9e3a", "#6aa646", "#58933a", "#73ad4c"].map(C);
const BLOSSOM = ["#f2a7c6", "#f5b3cf", "#ec9cbf"].map(C);
const PINES = ["#3f6b3a", "#456f3c", "#3a6236"].map(C);
const DOORS = ["#3a6db0", "#b5473a", "#4c7a4a", "#d8b440"].map(C);
const FLOWERS = ["#f2a7c6", "#f6d55c", "#fbf7ef", "#b98ad6", "#e9785d"].map(C);

// Quaternions are [x, y, z, w]. Euler order is yaw (y), then pitch (x), then roll (z).
function euler(out, yaw, pitch, roll) {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2);
  const cz = Math.cos(roll / 2), sz = Math.sin(roll / 2);
  const mx = cy * sx, my = sy * cx, mz = -sy * sx, mw = cy * cx;
  out[0] = mx * cz + my * sz; out[1] = my * cz - mx * sz; out[2] = mw * sz + mz * cz; out[3] = mw * cz - mz * sz;
  return out;
}
function qmul(out, a, b) {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
  out[0] = aw * bx + ax * bw + ay * bz - az * by;
  out[1] = aw * by - ax * bz + ay * bw + az * bx;
  out[2] = aw * bz + ax * by - ay * bx + az * bw;
  out[3] = aw * bw - ax * bx - ay * by - az * bz;
  return out;
}
function qrot(out, q, x, y, z) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const tx = qy * z - qz * y + qw * x, ty = qz * x - qx * z + qw * y, tz = qx * y - qy * x + qw * z;
  out[0] = x + 2 * (qy * tz - qz * ty); out[1] = y + 2 * (qz * tx - qx * tz); out[2] = z + 2 * (qx * ty - qy * tx);
  return out;
}
const V = [0, 0, 0], E = [0, 0, 0, 1], Q = [0, 0, 0, 1];

// A growable bag of instances in "parts space": world minus (ox, oz).
export class Parts {
  constructor(cap = 32) {
    this.arrays = []; this.counts = [];
    for (let m = 0; m < MESHES; m++) { this.arrays.push(new Float32Array(cap * PART_FLOATS)); this.counts.push(0); }
    this.glowData = new Float32Array(8 * GLOW_FLOATS); this.glows = 0;
    this.blobData = new Float32Array(8 * 16); this.blobs = 0;
    this.lamps = []; this.smoke = []; this.solids = []; this.rooms = []; this.wheels = []; this.sweeps = []; this.spots = [];
    this.ox = 0; this.oz = 0; this.tg = 0;
    this.stack = []; this.sp = 0;
    this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.s = 1; this.A = [0, 0, 0, 0];
  }
  reset(ox = 0, oz = 0) {
    this.counts.fill(0); this.glows = 0; this.blobs = 0;
    this.lamps.length = 0; this.smoke.length = 0; this.solids.length = 0; this.rooms.length = 0; this.wheels.length = 0; this.sweeps.length = 0; this.spots.length = 0;
    this.ox = ox; this.oz = oz;
    return this.frame(ox, 0, oz);
  }
  get total() { return this.counts.reduce((a, b) => a + b, 0); }
  // A fresh root frame at a world point. The anchor (sway, grow, shade) follows it.
  frame(x, y, z, yaw = 0, s = 1, phase = 0) {
    this.sp = 0; this.tg = 0;
    this.p[0] = x - this.ox; this.p[1] = y; this.p[2] = z - this.oz;
    euler(this.q, yaw, 0, 0); this.s = s;
    this.A[0] = this.p[0]; this.A[1] = this.p[2]; this.A[2] = phase; this.A[3] = y;
    return this;
  }
  anchor(x, z, y, phase = this.A[2]) {
    this.A[0] = x - this.ox; this.A[1] = z - this.oz; this.A[2] = phase; this.A[3] = y;
    return this;
  }
  // Anchors what follows at a local point of the current frame, at its level: a build too big for one window grows out
  // of the paper piece by piece as the window reaches each, rather than all at once from a middle that may be off it.
  pin(lx = 0, lz = 0) {
    qrot(V, this.q, lx, 0, lz);
    this.A[0] = this.p[0] + V[0] * this.s; this.A[1] = this.p[2] + V[2] * this.s; this.A[3] = this.p[1] + V[1] * this.s;
    return this;
  }
  // Marks what follows as part of a room's shell, so it can open when someone is inside: 1 lid, 2 wall.
  tag(t = 0) { this.tg = t; return this; }
  push(lx = 0, ly = 0, lz = 0, yaw = 0, pitch = 0, roll = 0, s = 1) {
    let f = this.stack[this.sp];
    if (!f) f = this.stack[this.sp] = new Float64Array(8);
    const p = this.p, q = this.q;
    f[0] = p[0]; f[1] = p[1]; f[2] = p[2]; f[3] = q[0]; f[4] = q[1]; f[5] = q[2]; f[6] = q[3]; f[7] = this.s;
    this.sp++;
    qrot(V, q, lx, ly, lz);
    p[0] += V[0] * this.s; p[1] += V[1] * this.s; p[2] += V[2] * this.s;
    if (yaw || pitch || roll) qmul(q, q, euler(E, yaw, pitch, roll));
    this.s *= s;
    return this;
  }
  pop() {
    const f = this.stack[--this.sp], p = this.p, q = this.q;
    p[0] = f[0]; p[1] = f[1]; p[2] = f[2]; q[0] = f[3]; q[1] = f[4]; q[2] = f[5]; q[3] = f[6]; this.s = f[7];
    return this;
  }
  // Where a local point lands, in world coordinates.
  world(lx, ly, lz, out = [0, 0, 0]) {
    qrot(V, this.q, lx, ly, lz);
    out[0] = this.p[0] + V[0] * this.s + this.ox; out[1] = this.p[1] + V[1] * this.s; out[2] = this.p[2] + V[2] * this.s + this.oz;
    return out;
  }
  add(mesh, lx, ly, lz, sx, sy, sz, col, mat = MATTE, sway = 0, emi = 0, yaw = 0, pitch = 0, roll = 0) {
    qrot(V, this.q, lx, ly, lz);
    const s = this.s, q = yaw || pitch || roll ? qmul(Q, this.q, euler(E, yaw, pitch, roll)) : this.q;
    return this.put(mesh, this.p[0] + V[0] * s, this.p[1] + V[1] * s, this.p[2] + V[2] * s, sx * s, sy * s, sz * s, q, col, mat, sway, emi);
  }
  // A cylinder (or a cone, base first) of diameter d from one local point to another.
  seg(x0, y0, z0, x1, y1, z1, d, col, mat = MATTE, sway = 0, mesh = CYL) {
    let dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return this;
    dx /= len; dy /= len; dz /= len;
    if (dy < -0.9999) { E[0] = 1; E[1] = 0; E[2] = 0; E[3] = 0; }
    else { const n = Math.hypot(dz, dx, 1 + dy); E[0] = dz / n; E[1] = 0; E[2] = -dx / n; E[3] = (1 + dy) / n; }
    qmul(Q, this.q, E);
    qrot(V, this.q, x0, y0, z0);
    const s = this.s;
    return this.put(mesh, this.p[0] + V[0] * s, this.p[1] + V[1] * s, this.p[2] + V[2] * s, d * s, len * s, d * s, Q, col, mat, sway, 0);
  }
  put(mesh, x, y, z, sx, sy, sz, q, col, mat, sway, emi) {
    let a = this.arrays[mesh];
    const n = this.counts[mesh];
    if ((n + 1) * PART_FLOATS > a.length) { const b = new Float32Array(a.length * 2); b.set(a); a = this.arrays[mesh] = b; }
    const o = n * PART_FLOATS, A = this.A;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = mat + this.tg * 8;
    a[o + 4] = sx; a[o + 5] = sy; a[o + 6] = sz; a[o + 7] = sway;
    a[o + 8] = q[0]; a[o + 9] = q[1]; a[o + 10] = q[2]; a[o + 11] = q[3];
    a[o + 12] = col[0]; a[o + 13] = col[1]; a[o + 14] = col[2]; a[o + 15] = emi;
    a[o + 16] = A[0]; a[o + 17] = A[1]; a[o + 18] = A[2]; a[o + 19] = A[3];
    this.counts[mesh] = n + 1;
    return this;
  }
  glow(lx, ly, lz, size, col, alpha = 1) {
    qrot(V, this.q, lx, ly, lz);
    let g = this.glowData;
    if ((this.glows + 1) * GLOW_FLOATS > g.length) { const b = new Float32Array(g.length * 2); b.set(g); g = this.glowData = b; }
    const o = this.glows++ * GLOW_FLOATS, s = this.s;
    g[o] = this.p[0] + V[0] * s; g[o + 1] = this.p[1] + V[1] * s; g[o + 2] = this.p[2] + V[2] * s; g[o + 3] = size * s;
    g[o + 4] = col[0]; g[o + 5] = col[1]; g[o + 6] = col[2]; g[o + 7] = alpha;
    return this;
  }
  // The soft dark on the ground under something standing at a world point: its half width and length, heading and
  // strength. A ring (kind 1) marks a spot instead.
  blob(x, y, z, rx, rz, yaw = 0, k = 0.7, kind = 0) {
    let b = this.blobData;
    if ((this.blobs + 1) * 8 > b.length) { const n = new Float32Array(b.length * 2); n.set(b); b = this.blobData = n; }
    const o = this.blobs++ * 8;
    b[o] = x - this.ox; b[o + 1] = y; b[o + 2] = z - this.oz; b[o + 3] = k;
    b[o + 4] = rx; b[o + 5] = rz; b[o + 6] = yaw; b[o + 7] = kind;
    return this;
  }
  // Lamps, smoke and solids live in world coordinates; they never reach the GPU as parts.
  lamp(lx, lz, radius, strength) { const w = this.world(lx, 0, lz); this.lamps.push([w[0], w[2], radius, strength]); return this; }
  chimney(lx, ly, lz) { this.smoke.push(this.world(lx, ly, lz)); return this; }
  // A mill wheel on an axle along local x, turned by the living world: centre, heading, radius and width.
  wheel(lx, ly, lz, r, w) {
    const P = this.world(lx, ly, lz), q = this.q;
    this.wheels.push([P[0], P[1], P[2], 2 * Math.atan2(q[1], q[3]), r * this.s, w * this.s]);
    return this;
  }
  solid(lx, lz, r) { const w = this.world(lx, 0, lz); this.solids.push([w[0], w[2], r * this.s]); return this; }
  // Where a piece of real work lies, so the visitor can be shown it.
  spot(id, lx, ly, lz) { const w = this.world(lx, ly, lz); this.spots.push({ id, x: w[0], y: w[1], z: w[2] }); return this; }
  block(lx, lz, hw, hd, yaw = 0) {
    const w = this.world(lx, 0, lz), q = this.q, fwd = 2 * Math.atan2(q[1], q[3]);
    this.solids.push([w[0], w[2], hw * this.s, hd * this.s, fwd + yaw]);
    return this;
  }
  // A room someone can walk into: its floor, its half size and how high its near walls stay when it opens.
  // An open one (a jetty, a landing) is only a floor: nothing opens around whoever stands on it.
  room(lx, lz, hw, hd, ly, stub = 0.9, open = false) {
    const w = this.world(lx, ly, lz), q = this.q;
    this.rooms.push({ x: w[0], z: w[2], yaw: 2 * Math.atan2(q[1], q[3]), hw: hw * this.s, hd: hd * this.s, y: w[1], stub, open });
    return this;
  }
}

// Gather per-chunk bags into one render-space set around an origin.
export class Merged {
  constructor() {
    this.arrays = []; this.counts = new Array(MESHES).fill(0);
    for (let m = 0; m < MESHES; m++) this.arrays.push(new Float32Array(PART_FLOATS * 64));
    this.glowData = new Float32Array(GLOW_FLOATS * 16); this.glows = 0;
  }
  build(list, ox, oz, nightAlpha = 1) {
    for (let m = 0; m < MESHES; m++) {
      let total = 0;
      for (const p of list) total += p.counts[m];
      if (total * PART_FLOATS > this.arrays[m].length) this.arrays[m] = new Float32Array(Math.ceil(total * 1.3 + 16) * PART_FLOATS);
      const a = this.arrays[m];
      let o = 0;
      for (const p of list) {
        const n = p.counts[m] * PART_FLOATS, dx = p.ox - ox, dz = p.oz - oz;
        a.set(p.arrays[m].subarray(0, n), o);
        for (let k = o; k < o + n; k += PART_FLOATS) { a[k] += dx; a[k + 2] += dz; a[k + 16] += dx; a[k + 17] += dz; }
        o += n;
      }
      this.counts[m] = total;
    }
    let g = 0;
    for (const p of list) g += p.glows;
    if (g * GLOW_FLOATS > this.glowData.length) this.glowData = new Float32Array(Math.ceil(g * 1.3 + 8) * GLOW_FLOATS);
    const d = this.glowData;
    let o = 0;
    for (const p of list) {
      const n = p.glows * GLOW_FLOATS, dx = p.ox - ox, dz = p.oz - oz;
      d.set(p.glowData.subarray(0, n), o);
      for (let k = o; k < o + n; k += GLOW_FLOATS) { d[k] += dx; d[k + 2] += dz; d[k + 7] *= nightAlpha; }
      o += n;
    }
    this.glows = g;
    return this;
  }
}

// Ground and water under a point, from the chunk being dressed when possible.
let GRID = null, ROOMS = null;
const GS = {};
const at = (x, z) => (GRID && GRID.at(x, z, GS)) || sample(x, z);
// Indoors, things stand on the room's floor rather than the hill under it.
function floorAt(x, z) {
  if (ROOMS) for (const r of ROOMS) {
    const dx = x - r.x, dz = z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
    if (Math.abs(c * dx - s * dz) < r.hw && Math.abs(s * dx + c * dz) < r.hd) return r.y;
  }
  return null;
}
const ground = (x, z) => floorAt(x, z) ?? at(x, z).h;
// Lets the rooms behind a door (indoors.js) stand their furniture on their own floors.
export function useRooms(list) { const o = ROOMS; ROOMS = list; return o; }
export const workOf = h => WORKS.get(h);
const wetness = (x, z) => at(x, z).W;
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ---- what grows -------------------------------------------------------------
function crown(p, y, r, g, v, n = 5) {
  p.add(BALL, 0, y, 0, r * 1.25, r * 1.12, r * 1.25, g, LEAF, 1);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + v * 5, d = r * (0.9 + ((k * 37) % 5) * 0.04);
    p.add(BALL, Math.cos(a) * d, y - r * (0.18 + ((k * 13) % 3) * 0.1), Math.sin(a) * d, r * 0.8, r * 0.74, r * 0.8, k % 2 ? shade(g, 0.93) : g, LEAF, 1);
  }
  p.add(BALL, r * 0.12, y + r * 0.72, -r * 0.08, r * 0.82, r * 0.72, r * 0.82, shade(g, 1.05), LEAF, 1);
}
function tree(p, it, pink = false) {
  const s = it.s, y = ground(it.x, it.z);
  p.frame(it.x, y - 0.06, it.z, it.yaw, s, it.v * 9);
  p.add(CONE, 0, 0, 0, 0.62, 2.4, 0.62, K.trunk, MATTE, 1);
  p.seg(0, 1.25, 0, 0.62, 2.0, 0.12, 0.2, K.trunk, MATTE, 1);
  p.seg(0, 1.15, 0, -0.55, 1.9, -0.18, 0.18, K.trunk, MATTE, 1);
  crown(p, 2.6, 1, pink ? pick(BLOSSOM, it.v * 7 % 1) : pick(LEAVES, it.v), it.v, pink ? 6 : 5);
  p.solid(0, 0, 0.45);
}
function pine(p, it) {
  const s = it.s, y = ground(it.x, it.z), g = pick(PINES, it.v);
  p.frame(it.x, y - 0.06, it.z, it.yaw, s, it.v * 9);
  p.add(CONE, 0, 0, 0, 0.5, 3.6, 0.5, K.trunk, MATTE, 1);
  p.seg(0, 2.2, 0, 0.75, 2.75, 0.1, 0.14, K.trunk, MATTE, 1);
  p.add(BALL, 0, 3.35, 0, 1.15, 0.62, 1.1, g, LEAF, 1);
  p.add(BALL, 0.25, 3.85, -0.1, 0.78, 0.48, 0.74, shade(g, 1.06), LEAF, 1);
  p.add(BALL, 0.95, 2.75, 0.15, 0.68, 0.42, 0.64, shade(g, 0.94), LEAF, 1);
  p.solid(0, 0, 0.35);
}
function gorse(p, it) {
  const y = ground(it.x, it.z);
  p.frame(it.x, y - 0.12, it.z, it.yaw, it.s, it.v * 7);
  p.add(LUMP, 0, 0.42, 0, 0.75, 0.55, 0.7, K.leafDark, LEAF, 0.5);
  p.add(LUMP, 0.62, 0.32, 0.28, 0.5, 0.42, 0.48, shade(K.leafDark, 1.08), LEAF, 0.5);
  p.add(LUMP, -0.55, 0.3, -0.2, 0.46, 0.4, 0.5, K.leafDark, LEAF, 0.5);
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4 + it.v * 5, r = 0.15 + (k % 3) * 0.22;
    p.add(BALL, Math.cos(a) * r, 0.42 + 0.53 * Math.sqrt(Math.max(1 - (r / 0.75) ** 2, 0)), Math.sin(a) * r, 0.075, 0.075, 0.075, K.gorse, PUFF, 0.5);
  }
  p.solid(0, 0, 0.7);
}
function rock(p, it) {
  const y = ground(it.x, it.z);
  p.frame(it.x, y - 0.18 * it.s, it.z, it.yaw, it.s, it.v * 3);
  const col = it.red ? pick(REDROCK, it.v) : K.rock;
  p.add(LUMP, 0, 0.32, 0, 0.9, 0.6, 0.75, col, STONE);
  if (it.v > 0.45) p.add(LUMP, 0.85, 0.12, 0.35, 0.45, 0.32, 0.4, shade(col, 1.05), STONE);
  p.solid(0, 0, 0.8);
}
function bale(p, it) {
  p.frame(it.x, ground(it.x, it.z) - 0.05, it.z, it.yaw, 1, it.x);
  p.add(CYL, -0.62, 0.72, 0, 1.44, 1.24, 1.44, K.straw, WOOL, 0, 0, 0, 0, -HALF);
  p.solid(0, 0, 0.8);
}
function standingStone(p, it) {
  p.frame(it.x, ground(it.x, it.z) - 0.25, it.z, it.yaw, it.s, it.yaw);
  p.add(BOX, 0, 1.05, 0, 0.78, 2.2, 0.5, C("#a7a39b"), STONE, 0, 0, 0, 0.05, 0.04);
  p.solid(0, 0, 0.5);
}
function flowers(p, x0, x1, z, seed) {
  const r = rng(seed);
  for (let x = x0; x < x1; x += 0.5) {
    p.add(LUMP, x, 0.12, z + (r() - 0.5) * 0.15, 0.3, 0.26, 0.28, C("#5b8f3a"), LEAF, 0.4);
    for (let k = 0; k < 2; k++) p.add(BALL, x + (r() - 0.5) * 0.4, 0.33 + r() * 0.06, z + (r() - 0.5) * 0.3, 0.075, 0.075, 0.075, pick(FLOWERS, r()), PUFF, 0.4);
  }
}

// ---- the long grass and the wild flowers of the haven -----------------------------
// Each tuft stands on its own root, so the wind's waves pass through a patch rather than rocking it whole.
const GRASS = ["#86b552", "#93bd58", "#7aa94c", "#a3c35e", "#9bb85a"].map(C);
const SUSUKI = ["#efe4cb", "#e6d8b8", "#f4ecdc"].map(C);
const BLOOMS = {
  cosmos: ["#f4a9c8", "#fbf1f2", "#d9518f", "#f7c6da", "#e57fae"].map(C),
  higanbana: ["#d8352f", "#e0413a", "#c92e2e"].map(C),
  iris: ["#6f63c9", "#7f74d8", "#5d73c9"].map(C),
  bluebell: ["#6f7fd8", "#8a78d0", "#7f95e6"].map(C),
  buttercup: ["#f6d047", "#f9dc63", "#fbe9a2"].map(C),
};
const MAPLE = ["#ec5a36", "#f27e34", "#e04b45", "#f7a046", "#d6453f"].map(C);
const BAMBOO = ["#8fb35a", "#7fa64e", "#a0bf68"].map(C);
const HYDRANGEA = ["#7d9ee6", "#9a8ce0", "#b9a4e8", "#6fb0d8", "#c7b8ef"].map(C);
const { TUFT, BLOOM } = MESH;
function tuftAt(p, x, z, w, h, col, sway, emi = 0.35, yaw = 0, phase = 0) {
  p.frame(x, ground(x, z) - 0.03, z, yaw, 1, phase);
  p.add(TUFT, 0, 0, 0, w, h, w, col, LEAF, sway, emi);
}
// Long grass grows out of the field it stands in, a shade deeper, its tips catching the light.
function grass(p, it) {
  const r = rng(Math.floor(it.v * 1e6) + 7), n = 9 + Math.floor(it.v * 9), base = C(PALETTE[it.pal ?? 0]);
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 1.7 * it.s, x = it.x + Math.cos(a) * d, z = it.z + Math.sin(a) * d, h = (0.42 + r() * 0.36) * it.s * (1 - 0.3 * d / (1.7 * it.s));
    const g = pick(GRASS, r()), t = 0.35 + r() * 0.25, col = base.map((b, i) => b * 0.72 + (g[i] - b * 0.72) * t);
    tuftAt(p, x, z, h * (1.1 + r() * 0.5), h, col, 26, 0.6 + r() * 0.25, r() * TAU, r() * 6);
  }
}
// Silver grass: tall tussocks with pale feathered plumes nodding downwind, the moor's edge in autumn.
function susuki(p, it) {
  const r = rng(Math.floor(it.v * 1e6) + 11), n = 2 + Math.floor(it.v * 3);
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 1.1, x = it.x + Math.cos(a) * d, z = it.z + Math.sin(a) * d, h = (0.85 + r() * 0.45) * it.s;
    tuftAt(p, x, z, h * 0.62, h, shade(pick(GRASS, r()), 1.06), 9, 0.5, r() * TAU, r() * 6);
    for (let j = 0, m = 2 + Math.floor(r() * 3); j < m; j++) {
      const b = r() * TAU, o = 0.08 + r() * 0.16;
      p.add(TUFT, Math.cos(b) * o, h * (0.88 + r() * 0.2), Math.sin(b) * o, 0.2, 0.42 + r() * 0.16, 0.2, pick(SUSUKI, r()), PUFF, 9, 0, b, 0.25, 0);
    }
  }
}
// A drift of one kind of flower, thick in the middle and thinning out, each stem with its own head or two.
function drift(p, it) {
  const kind = it.f, cols = BLOOMS[kind], r = rng(Math.floor(it.v * 1e6) + 13), n = 16 + Math.floor(it.v * 14);
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 2.4 * it.s, x = it.x + Math.cos(a) * d, z = it.z + Math.sin(a) * d, col = pick(cols, r());
    const yaw = r() * TAU, ph = r() * 6;
    if (kind === "higanbana") {
      // Red spider lilies come up bare, a lone stem crowned with curling petals and long whiskers.
      const h = 0.42 + r() * 0.18;
      tuftAt(p, x, z, 0.06, h, C("#5f8a3a"), 30, 0.2, yaw, ph);
      p.add(BLOOM, 0, h, 0, 0.3, 0.55, 0.3, col, PUFF, 30, 0, 0, 0.1, 0);
      p.add(BLOOM, 0, h + 0.03, 0, 0.36, 0.9, 0.36, shade(col, 1.12), PUFF, 30, 0, 0.5, 0, 0.1);
    } else if (kind === "iris") {
      const h = 0.55 + r() * 0.25;
      tuftAt(p, x, z, 0.22, h, C("#5d9442"), 22, 0.25, yaw, ph);
      p.add(BLOOM, 0, h * 0.95, 0, 0.26, 0.6, 0.26, col, PUFF, 22, 0, 0, 0.25, 0);
      p.add(BLOOM, 0.02, h * 0.95 + 0.03, 0, 0.12, 0.5, 0.12, C("#f2d36a"), PUFF, 22, 0, 0.5, 0, 0);
    } else if (kind === "bluebell") {
      const h = 0.26 + r() * 0.12;
      tuftAt(p, x, z, 0.24, h, C("#4f8a3a"), 30, 0.2, yaw, ph);
      for (let j = 0; j < 3; j++) p.add(BLOOM, 0.05 + j * 0.03, h * (1 - j * 0.18), 0, 0.12, 0.22, 0.12, col, PUFF, 30, 0, 0, PI * 0.85, 0);
    } else {
      // Cosmos and buttercups: fine stems, flat open faces turned to the sky.
      const h = (kind === "cosmos" ? 0.5 : 0.3) + r() * 0.2, w = kind === "cosmos" ? 0.3 : 0.17;
      tuftAt(p, x, z, kind === "cosmos" ? 0.16 : 0.2, h, C("#6a9c45"), 30, 0.25, yaw, ph);
      p.add(BLOOM, 0, h, 0, w, w * 0.7, w, col, PUFF, 30, 0, r() * TAU, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
      if (r() < 0.45) p.add(BLOOM, 0.1, h * 0.82, 0.04, w * 0.85, w * 0.6, w * 0.85, pick(cols, r()), PUFF, 30, 0, r() * TAU, 0.3, 0);
    }
  }
}
// A momiji: a short leaning trunk and flat layered crowns in reds and orange, its fallen leaves a carpet beneath.
function maple(p, it) {
  const s = it.s, y = ground(it.x, it.z), r = rng(Math.floor(it.v * 1e6) + 17);
  p.frame(it.x, y - 0.06, it.z, it.yaw, s, it.v * 9);
  momiji(p, 0, 0.3, 0, 1.15, it.v);
  for (let k = 0; k < 14; k++) {
    const a = r() * TAU, d = 0.5 + Math.sqrt(r()) * 2.2;
    p.add(BLOOM, Math.cos(a) * d, 0.08, Math.sin(a) * d, 0.32, 0.03, 0.32, pick(MAPLE, r()), PUFF, 0, 0, r() * TAU);
  }
  p.solid(0, 0, 0.4);
}
// A stand of bamboo: tall culms leaning out from one root, swaying long and slow, leaves feathered about their heads.
function bamboo(p, it) {
  const y = ground(it.x, it.z), r = rng(Math.floor(it.v * 1e6) + 19), n = 7 + Math.floor(it.v * 7);
  p.frame(it.x, y - 0.1, it.z, it.yaw, it.s, it.v * 9);
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 1.3, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 4.2 + r() * 2.4, lean = 0.3 + r() * 0.6;
    const tx = x + Math.cos(a) * lean, tz = z + Math.sin(a) * lean, col = pick(BAMBOO, r());
    p.seg(x, 0, z, tx, h, tz, 0.12 + r() * 0.05, col, MATTE, 0.5);
    for (let j = 0; j < 3; j++) {
      const t = 0.62 + j * 0.15, b = r() * TAU;
      p.add(TUFT, x + (tx - x) * t, h * t, z + (tz - z) * t, 0.9 + r() * 0.5, 0.75 + r() * 0.3, 0.9 + r() * 0.5, pick(LEAVES, r()), LEAF, 0.5, 0.1, b, (r() - 0.5) * 0.4, PI);
      p.add(TUFT, x + (tx - x) * t, h * t, z + (tz - z) * t, 0.7, 0.6, 0.7, shade(pick(LEAVES, r()), 1.08), LEAF, 0.5, 0.1, b + 1, 0, 0);
    }
  }
  p.solid(0, 0, 1.2);
}
// Hydrangeas: rounded bushes heavy with blue and violet mopheads, by the lanes and doors.
function hydrangea(p, it) {
  const y = ground(it.x, it.z), r = rng(Math.floor(it.v * 1e6) + 23);
  p.frame(it.x, y - 0.1, it.z, it.yaw, it.s, it.v * 7);
  p.add(LUMP, 0, 0.42, 0, 0.82, 0.62, 0.78, C("#4f8238"), LEAF, 0.5);
  p.add(LUMP, 0.55, 0.32, 0.3, 0.52, 0.44, 0.5, C("#5a8c3f"), LEAF, 0.5);
  const base = (it.v * 5) % 1;
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4 + it.v * 5, d = 0.18 + (k % 3) * 0.2;
    const hy = 0.42 + 0.5 * Math.sqrt(Math.max(1 - (d / 0.82) ** 2, 0));
    p.add(BALL, Math.cos(a) * d, hy, Math.sin(a) * d, 0.24, 0.2, 0.24, pick(HYDRANGEA, (base + r() * 0.35) % 1), PUFF, 0.5);
  }
  p.solid(0, 0, 0.7);
}

// ---- the Sands ------------------------------------------------------------------------------------------------
// Out past the moor the ground dries to dunes, and the settlers who wanted heat and a long quiet went there.
const PALMS = ["#5f8a3a", "#6b9442", "#567f36"].map(C), PALM_BARK = C("#8a6a48"), PALM_DRY = C("#a6884f");
const DATE_FRUIT = ["#b5562a", "#d08a2e", "#8a3a22"].map(C);
const ACACIAS = ["#7d8f45", "#8a9a4e", "#6f8440"].map(C), SCRUBS = ["#8f8f5a", "#9c9a62", "#7f8752"].map(C);
const DUNEGRASS = ["#d8c58a", "#c9b27a", "#e2d39e"].map(C), REDROCK = ["#b8735a", "#c4845f", "#a9654f"].map(C);
// A date palm: a ringed trunk bowing towards the water (its +z), a fountain of fronds, the dates hung in amber.
function palm(p, it) {
  const y = ground(it.x, it.z), r = rng(Math.floor(it.v * 1e6) + 51), H = 5.2 + it.v * 2.4, L = (it.lean ?? 0.15) * H;
  const g = pick(PALMS, (it.v * 3.7) % 1), SW = 0.22;
  p.frame(it.x, y - 0.12, it.z, it.yaw, it.s, it.v * 9);
  p.add(BALL, 0, 0.12, 0, 0.36, 0.3, 0.36, PALM_BARK, MATTE, SW);
  let py = 0, pz = 0;
  for (let k = 1; k <= 8; k++) {
    const t = k / 8, ny = H * t, nz = L * t * t, d = 0.44 - 0.16 * t;
    p.seg(0, py, pz, 0, ny, nz, d, shade(PALM_BARK, k & 1 ? 0.9 : 1.04), MATTE, SW);
    p.add(BALL, 0, ny, nz, d * 0.56, 0.05, d * 0.56, shade(PALM_BARK, 0.78), MATTE, SW);
    py = ny; pz = nz;
  }
  p.add(BALL, 0, H + 0.08, L, 0.34, 0.3, 0.34, shade(PALM_BARK, 0.82), MATTE, SW);
  // Three tiers of fronds, the high ones arching, the low ones bowed right over; two dead ones hang brown below.
  const n = 10 + Math.floor(it.v * 4);
  for (let j = 0; j < n + 2; j++) {
    const dead = j >= n, a = (j / n) * TAU + r() * 0.35, tier = j % 3;
    const lift = dead ? -1.15 : 0.95 - tier * 0.42 + r() * 0.15, droop = dead ? 0.05 : 0.5 + r() * 0.35, len = dead ? 1.9 : 2.5 + r() * 0.9;
    const col = dead ? PALM_DRY : shade(g, 0.86 + tier * 0.08 + r() * 0.06);
    p.push(0, H + (dead ? -0.25 : 0.05), L, a);
    let y0 = 0, z0 = 0;
    for (let k = 1; k <= 3; k++) {
      const u = k / 3, z1 = len * u * Math.cos(lift), y1 = len * (Math.sin(lift) * u - droop * u * u);
      const dz = z1 - z0, dy = y1 - y0, sl = Math.hypot(dz, dy), pitch = -Math.atan2(dy, dz), w = 0.46 * (1.1 - 0.6 * (k - 0.5) / 3);
      p.seg(0, y0, z0, 0, y1, z1, 0.05, shade(col, 0.8), LEAF, SW);
      for (const sx of [-1, 1]) p.add(BALL, sx * w * 0.85, (y0 + y1) / 2 + w * 0.2, (z0 + z1) / 2, w, 0.025, sl * 0.58, col, LEAF, SW, 0, 0, pitch, sx * 0.4);
      y0 = y1; z0 = z1;
    }
    p.pop();
  }
  for (let k = 0; k < 3; k++) if (r() < 0.75) {
    const b = r() * TAU, dx = Math.cos(b) * 0.36, dz = L + Math.sin(b) * 0.36;
    p.seg(0, H - 0.05, L, dx, H - 0.42, dz, 0.04, K.straw, MATTE, SW);
    p.add(LUMP, dx, H - 0.6, dz, 0.2, 0.28, 0.2, pick(DATE_FRUIT, r()), MATTE, SW);
  }
  p.solid(0, 0, 0.32);
}
// An umbrella thorn: a few crooked limbs holding one flat crown up to the sun, weavers' nests hung under it.
function acacia(p, it) {
  const y = ground(it.x, it.z), r = rng(Math.floor(it.v * 1e6) + 53), g = pick(ACACIAS, it.v), bark = C("#6e5640"), T = 3.2 + it.v * 0.9, SW = 0.6;
  p.frame(it.x, y - 0.08, it.z, it.yaw, it.s, it.v * 9);
  p.seg(0, 0, 0, 0.12, 1.4, 0.04, 0.3, bark, MATTE, SW);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + r() * 0.6, d = 1.0 + r() * 0.9, ex = 0.12 + Math.cos(a) * d, ez = 0.04 + Math.sin(a) * d, ey = T - 0.3 - r() * 0.3;
    p.seg(0.12, 1.35, 0.04, ex, ey, ez, 0.15, bark, MATTE, SW);
    p.seg(ex, ey, ez, ex + Math.cos(a) * 0.7, T - 0.05, ez + Math.sin(a) * 0.7, 0.08, bark, MATTE, SW);
  }
  p.add(BALL, 0.1, T - 0.06, 0.04, 2.55, 0.14, 2.35, shade(g, 0.66), LEAF, SW);
  p.add(LUMP, 0.1, T + 0.12, 0.04, 2.7, 0.38, 2.5, g, LEAF, SW);
  p.add(LUMP, 0.3, T + 0.42, -0.1, 1.7, 0.28, 1.6, shade(g, 1.08), LEAF, SW);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + r() * 0.5, d = 2.0 + r() * 0.6;
    p.add(LUMP, 0.1 + Math.cos(a) * d, T + 0.05 + r() * 0.1, 0.04 + Math.sin(a) * d, 0.8 + r() * 0.3, 0.26, 0.75 + r() * 0.3, shade(g, 0.92 + r() * 0.14), LEAF, SW);
  }
  for (let k = 0; k < 14; k++) {
    const a = r() * TAU, d = 1.9 + r() * 0.6, top = T + 0.12 + 0.38 * Math.sqrt(Math.max(0, 1 - (d / 2.7) ** 2));
    p.add(BALL, 0.1 + Math.cos(a) * d, top + 0.05, 0.04 + Math.sin(a) * d, 0.08, 0.08, 0.08, K.gorse, PUFF, SW);
  }
  for (let k = 0, m = 2 + Math.floor(it.v * 3); k < m; k++) {
    const a = r() * TAU, d = 1.1 + r() * 1.0, nx = 0.1 + Math.cos(a) * d, nz = 0.04 + Math.sin(a) * d;
    p.seg(nx, T - 0.1, nz, nx, T - 0.4, nz, 0.02, K.straw, MATTE, SW);
    p.add(BALL, nx, T - 0.55, nz, 0.15, 0.19, 0.15, K.straw, WOOL, SW);
  }
  p.solid(0.08, 0.02, 0.3);
}
// Saltbush: low grey-green mounds, a few with tiny pink flowers after the rare rain.
function scrub(p, it) {
  const y = ground(it.x, it.z), g = pick(SCRUBS, it.v), r = rng(Math.floor(it.v * 1e6) + 57);
  p.frame(it.x, y - 0.1, it.z, it.yaw, it.s, it.v * 7);
  p.add(LUMP, 0, 0.32, 0, 0.62, 0.4, 0.55, g, LEAF, 0.5);
  p.add(LUMP, 0.5, 0.22, 0.25, 0.4, 0.3, 0.38, shade(g, 1.08), LEAF, 0.5);
  p.add(LUMP, -0.45, 0.2, -0.18, 0.38, 0.28, 0.4, shade(g, 0.92), LEAF, 0.5);
  if (it.v > 0.6) for (let k = 0; k < 7; k++) {
    const a = r() * TAU, d = r() * 0.45;
    p.add(BALL, Math.cos(a) * d, 0.62 + r() * 0.08, Math.sin(a) * d, 0.055, 0.055, 0.055, C("#e7a0b8"), PUFF, 0.5);
  }
  p.solid(0, 0, 0.5);
}
// Pale marram on the dune shoulders, combed one way by the wind.
function dunegrass(p, it) {
  const r = rng(Math.floor(it.v * 1e6) + 59), n = 3 + Math.floor(it.v * 4);
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 0.9 * it.s, x = it.x + Math.cos(a) * d, z = it.z + Math.sin(a) * d, h = (0.5 + r() * 0.4) * it.s;
    tuftAt(p, x, z, h * 0.9, h, pick(DUNEGRASS, r()), 28, 0.55, r() * TAU, r() * 6);
  }
}

// ---- dwellings ----------------------------------------------------------------
const W3 = [0, 0, 0];
// A white Highland cottage: door on local +z, long axis on local x.
function house(p, x, z, yaw, v, o = {}) {
  const L = o.len ?? 6.5, D = o.depth ?? 4, H = o.wall ?? 2.6, walls = o.walls ?? K.white, roofC = o.roof ?? K.slate;
  const rise = o.rise ?? 1.95, front = D / 2, quirk = o.quirk ?? hash3(x | 0, z | 0, 11) % 6;
  p.frame(x, 0, z, yaw);
  let lo = Infinity, sum = 0;
  for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    p.world((a * L) / 2, 0, (b * D) / 2, W3);
    const h = ground(W3[0], W3[2]);
    lo = Math.min(lo, h); sum += h;
  }
  const y = sum / 5;
  p.frame(x, y, z, yaw, 1, v * 7);
  const drop = y - lo + 0.25;
  p.add(BOX, 0, (0.22 - drop) / 2, 0, L + 0.24, 0.22 + drop, D + 0.24, o.plinth ?? K.plinth, STONE);
  p.add(BOX, 0, H / 2, 0, L, H, D, walls, o.wallMat ?? MATTE);
  p.add(ROOF, 0, H - 0.05, 0, D, rise, L, o.gable ?? walls, o.wallMat ?? MATTE, 0, 0, HALF);
  p.add(ROOF, 0, H - 0.1, 0, D + 0.6, rise + 0.1, L - (o.skew ?? 0.4), roofC, o.roofMat ?? STONE, 0, 0, HALF);
  const ridge = H - 0.1 + rise + 0.1;
  for (const cx of o.chimneys ?? (quirk === 2 ? [L / 2 - 0.3] : [-(L / 2 - 0.3), L / 2 - 0.3])) {
    p.add(BOX, cx, ridge - 0.3, 0, 0.75, 1.5, 1, o.stack ?? walls, o.wallMat ?? MATTE);
    p.add(BOX, cx, ridge + 0.47, 0, 0.86, 0.12, 1.1, shade(o.stack ?? walls, 0.96), o.wallMat ?? MATTE);
    const pots = v > 0.55 ? [-0.2, 0.2] : [0];
    for (const pz of pots) p.add(CYL, cx, ridge + 0.5, pz, 0.28, 0.42, 0.28, K.pot);
    if (o.smoke !== false && (o.smoke || cx > 0 || v > 0.7)) p.chimney(cx, ridge + 1.05, 0);
  }
  const dx = o.doorX ?? 0, dw = o.doorW ?? 1, dh = o.doorH ?? 1.85;
  if (o.door !== null) {
    p.add(BOX, dx, dh / 2, front + 0.02, dw, dh, 0.16, o.door ?? pick(DOORS, (v * 13) % 1));
    p.add(BOX, dx, 0.02, front + 0.32, dw + 0.3, 0.2, 0.56, K.stone, STONE);
  }
  const ww = o.winW ?? 0.9, wh = o.winH ?? 0.85, wy = o.winY ?? 1.5;
  for (const wx of o.windows ?? [dx - 1.85, dx + 1.85]) {
    if (Math.abs(wx) + ww / 2 > L / 2 - 0.2) continue;
    for (const side of [1, -1]) {
      const fz = side * (front + 0.02);
      p.add(BOX, wx, wy, fz, ww, wh, 0.12, K.pane, GLOW, 0, 1);
      p.add(BOX, wx, wy - wh / 2 - 0.05, side * (front + 0.08), ww + 0.18, 0.1, 0.24, K.sill);
      p.add(BOX, wx, wy, side * (front + 0.05), 0.07, wh, 0.14, K.sill);
      p.add(BOX, wx, wy + 0.04, side * (front + 0.05), ww, 0.07, 0.14, K.sill);
    }
    p.glow(wx, wy, front + 0.45, 1.25, K.warm, 0.5);
  }
  if (o.path !== false) {
    const beds = (o.flowers ?? v > 0.25);
    if (beds) {
      flowers(p, -L / 2 + 0.35, dx - dw / 2 - 0.45, front + 0.42, hash3(x | 0, z | 0, 5));
      flowers(p, dx + dw / 2 + 0.45, L / 2 - 0.35, front + 0.42, hash3(x | 0, z | 0, 6));
    }
  }
  if (o.settled !== false) homely(p, { L, D, H, rise, dx, dw, dh, front, v, roofC, quirk, yaw, skew: o.skew ?? 0.4, seed: hash3(x | 0, z | 0, 12) });
  p.lamp(dx, front + 1.6, 5.5, 0.55);
  p.block(0, 0, L / 2 + 0.15, D / 2 + 0.15);
  const porch = o.porch ?? 0;
  return { y, front, dx, door: p.world(dx, 0, front + porch + 0.75, [0, 0, 0]).filter((_, i) => i !== 1), keep: footprint(x, z, yaw, L / 2 + 0.4, D / 2 + porch + 0.4) };
}
// ---- made their own ---------------------------------------------------------------
// The settlers took the white Highland cottages and made them over the way it's done in rural Japan: a cedar porch
// over the door with a noren hung under it and paper lanterns either side, the eaves flicked up at the corners and,
// on some, a ridge of turf with irises growing out of it. Then each added one thing nobody asked for (the quirk):
// a round moon window, a lantern balloon on a tether, a chimney of books, a maple let grow up through the roof,
// carp streamers on a pole, or a deck on the ridge for watching the stars.
const CEDAR = C("#4d3a2d"), SHINGLE = C("#57514d"), TILE = C("#5a6672"), WASHI = C("#f3e6c4");
const NOREN = ["#2f4a7a", "#a8463c", "#3f5f4a", "#b9733a", "#5a4a78"].map(C);
// The tip of an eave turned up: from a local corner, heading `yaw`, `len` long.
function flick(p, x, y, z, yaw, col, len, w = 0.45) {
  p.push(x, y, z, yaw, -0.6);
  p.add(BOX, 0, 0.02, len * 0.3, len * w, 0.08, len * 0.8, col, STONE);
  p.add(BALL, 0, 0.02, len * 0.7, len * w * 0.5, 0.06, len * 0.2, shade(col, 1.15), STONE);
  p.pop();
}
// A chochin hung from a point: lit from inside after dark.
function paperLamp(p, x, y, z, col = CHOCHIN, s = 1) {
  p.seg(x, y, z, x, y - 0.12 * s, z, 0.03, K.dark);
  p.add(CYL, x, y - 0.17 * s, z, 0.22 * s, 0.05 * s, 0.22 * s, K.dark);
  p.add(BALL, x, y - 0.37 * s, z, 0.17 * s, 0.21 * s, 0.17 * s, col, GLOW, 0.15, 0.9);
  p.add(CYL, x, y - 0.6 * s, z, 0.2 * s, 0.05 * s, 0.2 * s, K.dark);
  p.glow(x, y - 0.37 * s, z, 1.3 * s, K.warm, 0.65);
}
// A noren across a doorway facing +z: split panels from a rod, a pale crest where they part.
function noren(p, x, y, z, w, drop, col) {
  const n = Math.max(2, Math.round(w / 0.36)), pw = w / n;
  p.seg(x - w / 2 - 0.1, y + 0.03, z, x + w / 2 + 0.1, y + 0.03, z, 0.05, CEDAR);
  for (let k = 0; k < n; k++) p.add(BOX, x - w / 2 + pw * (k + 0.5), y - drop / 2, z, pw - 0.035, drop, 0.03, col, MATTE, 0.5);
  p.add(BALL, x, y - drop * 0.42, z + 0.02, 0.11, 0.11, 0.02, K.cream);
}
// A small momiji standing at a local point of whatever is being built, swaying from its own foot rather than the
// ground's, so one on a roof or an island moves like a tree and not like a flag.
function momiji(p, x, y, z, s, v) {
  const A = p.A.slice();
  p.anchor(A[0] + p.ox, A[1] + p.oz, p.p[1] + y * p.s, A[2] + v * 9);
  p.push(x, y, z, v * TAU, 0, 0, s);
  p.add(CONE, 0, -0.3, 0, 0.42, 2.2, 0.42, C("#5a3f30"), MATTE, 1, 0, 0, 0.12, 0);
  p.seg(0, 0.9, 0.05, 0.85, 1.7, 0.2, 0.13, C("#5a3f30"), MATTE, 1);
  p.seg(0, 1.0, 0.05, -0.75, 1.9, -0.25, 0.12, C("#5a3f30"), MATTE, 1);
  p.seg(0, 1.2, 0, 0.3, 2.2, -0.7, 0.1, C("#5a3f30"), MATTE, 1);
  // Clumps of leaf on the ends of the branches rather than one parasol, so it has a ragged edge seen from above.
  [[0.95, 1.95, 0.3, 0.8], [-0.85, 2.1, -0.3, 0.8], [0.3, 2.45, -0.8, 0.7], [-0.2, 2.65, 0.25, 0.85], [-0.4, 1.75, 0.95, 0.6], [1.05, 2.5, -0.45, 0.5], [-1.15, 2.6, 0.4, 0.5]].forEach(([tx, ty, tz, tr], k) => {
    const g = pick(MAPLE, (v * 7 + k * 0.37) % 1);
    p.add(BALL, tx, ty, tz, tr * 1.1, tr * 0.5, tr * 1.0, g, LEAF, 1, 0, k);
    p.add(BALL, tx + tr * 0.3, ty + tr * 0.2, tz - tr * 0.25, tr * 0.6, tr * 0.32, tr * 0.55, shade(g, 1.12), LEAF, 1);
  });
  p.pop();
  for (let k = 0; k < 4; k++) p.A[k] = A[k];
}
function homely(p, h) {
  const { L, D, H, rise, dx, dw, dh, front, v, roofC, quirk, yaw, skew, seed } = h, r = rng(seed), ridge = H + rise;
  // The porch: two cedar posts on stones, a beam, and a little gable of shingles over the step, tucked under the eave.
  const pw = dw + 1.1, pz = front + 0.95, py = dh + 0.2, rl = pz - front + 0.45, pr = pw + 0.7;
  for (const s of [-1, 1]) {
    p.add(BOX, dx + s * pw / 2, py / 2, pz, 0.15, py, 0.15, CEDAR);
    p.add(BOX, dx + s * pw / 2, 0.05, pz, 0.3, 0.12, 0.3, K.stone, STONE);
    p.add(BOX, dx + s * pw / 2, py - 0.03, (front + pz) / 2, 0.1, 0.12, pz - front, CEDAR);
    flick(p, dx + s * pr / 2, py + 0.06, front + rl - 0.12, Math.atan2(s, 0.8), SHINGLE, 0.42);
    paperLamp(p, dx + s * (pw / 2 + 0.12), py - 0.05, pz);
  }
  p.add(BOX, dx, py, pz, pw + 0.3, 0.14, 0.16, CEDAR);
  p.add(ROOF, dx, py + 0.06, front - 0.05 + rl / 2, pr, 0.45, rl, SHINGLE, STONE);
  noren(p, dx, dh + 0.04, front + 0.11, dw + 0.2, 0.62, pick(NOREN, (seed % 997) / 997));
  // The main eaves turned up at their four corners.
  const ex = (L - skew) / 2, ez = (D + 0.6) / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) flick(p, sx * ex, H - 0.12, sz * ez, Math.atan2(sx, sz), roofC, 0.7);
  // A shibamune: turf along the ridge between the stacks, irises growing out of it.
  if (v > 0.5 && quirk !== 3 && quirk !== 5) {
    const x0 = -(L / 2 - 0.75), n = Math.max(2, Math.round((L - 1.5) / 0.7));
    for (let k = 0; k <= n; k++) {
      const tx = x0 + (k * (L - 1.5)) / n;
      p.add(LUMP, tx, ridge - 0.02, 0, 0.42, 0.16, 0.3, shade(K.turf, 0.85 + r() * 0.2), LEAF);
      if (k % 2 === 0) {
        p.add(TUFT, tx, ridge + 0.08, 0, 0.32, 0.42, 0.32, C("#5d9442"), LEAF, 0.4, 0.2, r() * TAU);
        p.add(BLOOM, tx, ridge + 0.46, 0, 0.26, 0.55, 0.26, pick(BLOOMS.iris, r()), PUFF, 0.4, 0, r() * TAU, 0.25, 0);
      }
    }
  }
  if (quirk === 0) {
    // A round moon window in each gable, a cedar cross in it, lamplit after dark.
    for (const s of [-1, 1]) {
      const gx = s * (L / 2 + 0.03);
      p.add(CYL, gx + 0.025, 1.5, 0, 1.1, 0.05, 1.1, K.pane, GLOW, 0, 1, 0, 0, HALF);
      p.add(TORUS, gx, 1.5, 0, 1.22, 1.22, 1.6, CEDAR, MATTE, 0, 0, HALF);
      p.add(BOX, gx + s * 0.03, 1.5, 0, 0.05, 1.05, 0.06, CEDAR);
      p.add(BOX, gx + s * 0.03, 1.5, 0, 0.05, 0.06, 1.05, CEDAR);
      p.glow(gx + s * 0.45, 1.5, 0, 1.3, K.warm, 0.5);
    }
  } else if (quirk === 1) {
    // A paper balloon on a long tether from the chimney, its lamp lit at dusk.
    const cx = L / 2 - 0.3, bx = cx + 2.3, by = ridge + 4.6, bz = 0.9;
    p.seg(cx, ridge + 0.9, 0, cx + 0.9, ridge + 2.6, 0.3, 0.035, K.rope, MATTE, 0.25);
    p.seg(cx + 0.9, ridge + 2.6, 0.3, bx, by - 0.95, bz, 0.035, K.rope, MATTE, 0.25);
    p.add(BOX, bx, by - 1.0, bz, 0.32, 0.18, 0.32, K.wicker, MATTE, 0.25);
    p.add(BALL, bx, by, bz, 0.62, 0.86, 0.62, WASHI, GLOW, 0.25, 0.85);
    for (const t of [-0.55, 0, 0.55]) p.add(TORUS, bx, by + t, bz, 1.24 * Math.sqrt(1 - (t / 0.86) ** 2) + 0.04, 1.24 * Math.sqrt(1 - (t / 0.86) ** 2) + 0.04, 0.6, CHOCHIN, MATTE, 0.25, 0, 0, HALF);
    p.add(CYL, bx, by + 0.78, bz, 0.4, 0.1, 0.4, K.dark, MATTE, 0.25);
    p.glow(bx, by, bz, 2.6, K.warm, 0.8);
  } else if (quirk === 2) {
    // The west chimney is a stack of books, read and kept, an open one tented on top.
    const cx = -(L / 2 - 0.3);
    let y = ridge - 1.2;
    for (let k = 0; k < 10; k++) {
      const bh = 0.2 + r() * 0.08, w = 0.88 - k * 0.02, d = 0.74 - r() * 0.1, a = (r() - 0.5) * 0.35, sd = k % 2 ? 1 : -1;
      p.push(cx, y + bh / 2, 0, a);
      p.add(BOX, 0, 0, 0, w, bh, d, pick(SPINES, r()));
      p.add(BOX, 0, 0, -sd * 0.03, w - 0.07, bh - 0.07, d, K.paper);
      p.pop();
      y += bh;
    }
    const jacket = pick(SPINES, r());
    for (const s of [-1, 1]) {
      p.add(BOX, cx + s * 0.23, y + 0.13, 0, 0.5, 0.04, 0.66, jacket, MATTE, 0.15, 0, 0, 0, -s * 0.5);
      p.add(BOX, cx + s * 0.22, y + 0.1, 0, 0.46, 0.04, 0.6, K.paper, MATTE, 0.15, 0, 0, 0, -s * 0.5);
    }
  } else if (quirk === 3) {
    // A momiji the settler wouldn't fell: the roof was built round it, a collar of moss where it comes through.
    const mx = 0.9, mz = -0.8, my = ridge - Math.abs(mz) * (rise + 0.1) / ez;
    p.add(CYL, mx, H - 0.3, mz, 0.4, my - H + 0.4, 0.4, C("#5a3f30"));
    p.add(LUMP, mx, my, mz, 0.6, 0.18, 0.55, C("#6d8f45"), LEAF);
    for (const [ox, oz] of [[0.35, 0.1], [-0.3, -0.15]]) p.add(LUMP, mx + ox, my - oz * 0.6, mz + oz, 0.28, 0.12, 0.26, C("#7d9f50"), LEAF);
    momiji(p, mx, my, mz, 0.85, v);
  } else if (quirk === 4) {
    // Koinobori: carp streamers on a white pole by the gable, swimming downwind under a gilt wheel.
    const px = L / 2 + 1.4, pz = front - 0.6, top = 6.6;
    p.seg(px, -0.2, pz, px, top, pz, 0.13, K.cream, MATTE, 0.6);
    p.add(BALL, px, top + 0.08, pz, 0.12, 0.12, 0.12, K.gold, MATTE, 0.6);
    p.add(TORUS, px, top - 0.25, pz, 0.6, 0.6, 1.2, K.gold, MATTE, 0.6, 0, 0, HALF);
    const wy = Math.atan2(1, 0.35) - yaw;
    [[top - 0.65, 2.0, K.ink], [top - 1.6, 1.6, K.red], [top - 2.45, 1.3, C("#3a6db0")]].forEach(([cy, len, col]) => {
      const rad = len * 0.2;
      p.push(px, cy, pz, wy, 0.1);
      p.add(BALL, 0, 0, len * 0.5, rad, rad, len * 0.5, col, MATTE, 0.6);
      p.add(TORUS, 0, 0, 0.06, rad * 2.1, rad * 2.1, 0.9, K.cream, MATTE, 0.6);
      for (const t of [0.35, 0.62]) { const rr = rad * Math.sqrt(1 - ((t - 0.5) / 0.5) ** 2) * 2.05; p.add(TORUS, 0, 0, len * t, rr, rr, 0.8, shade(col, 1.6), MATTE, 0.6); }
      for (const s of [-1, 1]) {
        p.add(BALL, s * rad * 0.72, rad * 0.25, len * 0.12, 0.1, 0.1, 0.06, K.cream, MATTE, 0.6);
        p.add(BALL, s * rad * 0.78, rad * 0.25, len * 0.12, 0.05, 0.05, 0.04, K.ink, MATTE, 0.6);
        p.add(BOX, 0, s * rad * 0.35, len * 1.02, 0.04, rad * 0.9, len * 0.24, col, MATTE, 0.7, 0, 0, s * 0.5);
      }
      p.pop();
    });
    p.solid(px, pz, 0.22);
  } else {
    // A deck on the ridge for the stars: a ladder up the front slope, a rail, a cushion, a brass telescope, a lantern.
    const sx = -0.5, dy = ridge + 0.45, slope = (rise + 0.1) / ez;
    for (const a of [-0.8, 0.8]) for (const b of [-0.65, 0.65]) p.add(BOX, sx + a, (ridge - Math.abs(b) * slope + dy) / 2 - 0.05, b, 0.1, dy - ridge + Math.abs(b) * slope + 0.1, 0.1, CEDAR);
    p.add(BOX, sx, dy, 0, 1.9, 0.1, 1.6, K.plank);
    for (const a of [-0.9, 0.9]) for (const b of [-0.75, 0.75]) p.add(BOX, sx + a, dy + 0.32, b, 0.07, 0.6, 0.07, CEDAR);
    for (const b of [-0.75, 0.75]) p.add(BOX, sx, dy + 0.6, b, 1.88, 0.06, 0.06, CEDAR);
    for (const a of [-0.9, 0.9]) p.add(BOX, sx + a, dy + 0.6, 0, 0.06, 0.06, 1.55, CEDAR);
    p.add(BOX, sx - 0.35, dy + 0.09, 0.15, 0.55, 0.09, 0.55, NOREN[0]);
    const tx = sx + 0.35, ty = dy + 0.85, tz = -0.2;
    for (const [lx, lz] of [[-0.3, 0.2], [0.3, 0.2], [0, -0.3]]) p.seg(tx + lx, dy + 0.05, tz + lz, tx, ty, tz, 0.035, K.dark);
    p.seg(tx - 0.35, ty - 0.12, tz + 0.25, tx + 0.45, ty + 0.5, tz - 0.4, 0.14, K.brass);
    p.seg(tx + 0.45, ty + 0.5, tz - 0.4, tx + 0.55, ty + 0.58, tz - 0.48, 0.18, K.brass);
    paperLamp(p, sx - 0.9, dy + 0.6, 0.75);
    ladder(p, sx, 0, -ez - 0.75, H + 0.15, -ez + 0.02, 7);
    ladder(p, sx, H + 0.02, -ez + 0.05, dy + 0.05, -0.78, 7);
  }
}
// Two rails and their rungs, from (y0, z0) to (y1, z1) at local x.
function ladder(p, x, y0, z0, y1, z1, n) {
  for (const s of [-1, 1]) p.seg(x + s * 0.24, y0, z0, x + s * 0.24, y1, z1, 0.06, K.wood);
  for (let k = 1; k < n; k++) { const t = k / n; p.add(BOX, x, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, 0.5, 0.05, 0.07, K.wood); }
}
// A stone lantern: a footed post, a fire box whose windows are lit after dark, a broad cap and a jewel on top.
function ishidoro(p, x, z, yaw, s = 1) {
  const st = C("#aaa69e"), dk = shade(st, 0.82);
  p.frame(x, ground(x, z) - 0.05, z, yaw, s, x * 0.3);
  p.add(BOX, 0, 0.08, 0, 0.64, 0.18, 0.64, dk, STONE);
  p.add(CYL, 0, 0.16, 0, 0.28, 0.64, 0.28, st, STONE);
  p.add(BOX, 0, 0.84, 0, 0.52, 0.1, 0.52, st, STONE);
  p.add(BOX, 0, 1.05, 0, 0.4, 0.34, 0.4, st, STONE);
  p.add(BOX, 0, 1.05, 0, 0.42, 0.17, 0.2, C("#3a3632"), GLOW, 0, 1);
  p.add(BOX, 0, 1.05, 0, 0.2, 0.17, 0.42, C("#3a3632"), GLOW, 0, 1);
  p.add(HEX, 0, 1.22, 0, 1.0, 0.12, 1.0, dk, STONE);
  p.add(CONE, 0, 1.33, 0, 0.8, 0.26, 0.8, dk, STONE);
  p.add(BALL, 0, 1.62, 0, 0.09, 0.12, 0.09, st, STONE);
  p.glow(0, 1.05, 0, 1.5, K.warm, 0.7);
  p.lamp(0, 0, 4, 0.4);
  p.solid(0, 0, 0.38);
}
// ---- follies ----------------------------------------------------------------------
// What the settlers built for no reason but that they wanted to: out in the open country, away from the lanes.
const VERM = C("#b8432f"), WISTERIA = ["#a58bd6", "#b9a0e2", "#8f78c8", "#cbb7ec"].map(C);
// The lowest of the ground at the centre and eight points round it, and how far it rises above that.
function footing8(x, z, r) {
  let lo = ground(x, z), hi = lo;
  for (let k = 0; k < 8; k++) { const h = ground(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  return [lo, hi - lo];
}
// Local x, z in a folly's frame to a world point.
const fAt = (it, lx, lz) => [it.x + Math.cos(it.yaw) * lx + Math.sin(it.yaw) * lz, it.z - Math.sin(it.yaw) * lx + Math.cos(it.yaw) * lz];
// A drystone broch, the kind the Picts left on the headlands, with a pagoda of three storeys grown out of its top.
function pagodaBroch(p, it) {
  const [lo] = footing8(it.x, it.z, 3), r = rng(Math.floor(it.v * 1e6) + 31), R = 2.7;
  p.frame(it.x, lo - 0.1, it.z, it.yaw, 1, it.v * 5);
  for (let k = 0; k < 7; k++) {
    const y = k * 0.42, rk = R - 0.06 * k + 0.012 * k * k, n = 15;
    p.add(CYL, 0, y, 0, rk * 2, 0.43, rk * 2, shade(K.dyke, 0.92 + r() * 0.12), STONE);
    for (let j = 0; j < n; j++) {
      const a = ((j + (k % 2) * 0.5) / n) * TAU, cx = Math.sin(a) * rk, cz = Math.cos(a) * rk;
      if (cz > 0 && Math.abs(cx) < 0.7 && y < 2) continue;
      p.add(LUMP, cx, y + 0.21, cz, 0.62 + r() * 0.2, 0.2, 0.3, shade(K.dyke, 0.82 + r() * 0.3), STONE, 0, 0, a + HALF);
    }
  }
  // Its one low door, a lintel slab over it, and a noren so it's plainly lived in.
  p.add(BOX, 0, 0.9, R - 0.05, 1.0, 1.8, 0.3, K.dark);
  p.add(BOX, 0, 1.9, R + 0.05, 1.5, 0.22, 0.42, shade(K.dyke, 0.85), STONE);
  noren(p, 0, 1.75, R + 0.12, 1.0, 0.7, NOREN[1]);
  paperLamp(p, 0.95, 1.95, R + 0.3);
  // A cedar gallery round the top of the wall.
  const top = 2.94;
  p.add(HEX, 0, top, 0, (R + 0.4) * 2.1, 0.16, (R + 0.4) * 2.1, CEDAR);
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * TAU, a1 = ((k + 1) / 6) * TAU, rr = R + 0.25;
    const [x0, z0, x1, z1] = [Math.cos(a0) * rr, Math.sin(a0) * rr, Math.cos(a1) * rr, Math.sin(a1) * rr];
    p.add(BOX, x0, top + 0.45, z0, 0.1, 0.6, 0.1, CEDAR);
    p.seg(x0, top + 0.72, z0, x1, top + 0.72, z1, 0.07, CEDAR);
    p.seg(x0, top + 0.42, z0, x1, top + 0.42, z1, 0.04, CEDAR);
  }
  // Three storeys, each smaller, white walls on vermilion posts, paper in the windows, roofs flicked up at the corners.
  let y = top + 0.16;
  for (let t = 0; t < 3; t++) {
    const rw = 1.75 - 0.38 * t, hw = 1.3 - 0.15 * t, ro = rw + 0.95 - 0.1 * t;
    p.add(HEX, 0, y, 0, rw * 2, hw, rw * 2, K.white);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU, m = ((k + 0.5) / 6) * TAU, ap = rw * 0.866 + 0.02;
      p.add(CYL, Math.cos(a) * rw, y, Math.sin(a) * rw, 0.17, hw, 0.17, VERM);
      p.add(BOX, Math.cos(m) * ap, y + hw * 0.55, Math.sin(m) * ap, rw * 0.62, hw * 0.5, 0.05, WASHI, GLOW, 0, 0.8, Math.atan2(Math.cos(m), Math.sin(m)));
      p.add(BOX, Math.cos(m) * (ap + 0.02), y + hw - 0.1, Math.sin(m) * (ap + 0.02), rw + 0.05, 0.12, 0.06, VERM, MATTE, 0, 0, Math.atan2(Math.cos(m), Math.sin(m)));
    }
    p.add(HEX, 0, y + hw, 0, ro * 2, 0.12, ro * 2, TILE, STONE);
    p.add(CONE, 0, y + hw + 0.1, 0, ro * 2, 0.75, ro * 2, TILE, STONE);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU, cx = Math.cos(a) * ro, cz = Math.sin(a) * ro;
      flick(p, cx * 0.94, y + hw + 0.04, cz * 0.94, Math.atan2(cx, cz), TILE, 0.5 - t * 0.06, 0.8);
      if (t === 0 && k % 2 === 0) paperLamp(p, cx * 0.92, y + hw - 0.02, cz * 0.92, CHOCHIN, 0.8);
    }
    p.glow(0, y + hw * 0.55, 0, rw * 1.6, K.warm, 0.45);
    y += hw + 0.44;
  }
  // The sorin: a spire of nine rings and a gilt flame.
  const sb = y - 0.1;
  p.add(CYL, 0, sb, 0, 0.16, 2.4, 0.16, K.dark, MATTE, 0.15);
  for (let k = 0; k < 6; k++) p.add(TORUS, 0, sb + 0.5 + k * 0.24, 0, 0.62 - k * 0.04, 0.62 - k * 0.04, 0.9, K.gold, MATTE, 0.15, 0, 0, HALF);
  p.add(BALL, 0, sb + 2.15, 0, 0.16, 0.16, 0.16, K.gold, MATTE, 0.15);
  p.add(CONE, 0, sb + 2.25, 0, 0.22, 0.45, 0.22, K.gold, MATTE, 0.15);
  p.glow(0, 0.9, R + 0.6, 1.6, K.warm, 0.6);
  p.lamp(0, R + 1.6, 7, 0.65);
  p.solid(0, 0, R + 0.3);
}
// An island with a teahouse on it, hung in the air over a field: its own maple, its own stream pouring off the edge
// and coming apart into mist long before the ground, and a rope ladder down for visitors.
function skyIsle(p, it) {
  const [lo] = footing8(it.x, it.z, 3.5), r = rng(Math.floor(it.v * 1e6) + 37), Y = 5.4, rock = C("#8c8a84");
  p.frame(it.x, lo, it.z, it.yaw, 1, it.v * 5);
  p.add(CONE, 0, Y - 0.1, 0, 6.6, 4.2, 6.2, rock, STONE, 0, 0, 0, PI);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + 0.5 + r() * 0.35, d = 1.4 + r() * 1.3, dy = 0.5 + (3.2 - d) * 0.9;
    p.add(LUMP, Math.cos(a) * d, Y - dy, Math.sin(a) * d, 1.0 + r() * 0.5, 0.9 + r() * 0.5, 1.0 + r() * 0.5, shade(rock, 0.85 + r() * 0.25), STONE);
  }
  for (let k = 0; k < 5; k++) {
    const a = r() * TAU, d = 1.2 + r() * 1.2;
    p.seg(Math.cos(a) * d, Y - 0.4, Math.sin(a) * d, Math.cos(a) * d * 0.8, Y - 1.4 - r(), Math.sin(a) * d * 0.8, 0.06, C("#6b5a44"), MATTE, 0.05);
  }
  p.add(CYL, 0, Y - 0.25, 0, 6.9, 0.32, 6.5, K.turf, LEAF);
  p.add(LUMP, 0, Y + 0.02, 0, 3.3, 0.2, 3.1, shade(K.turf, 1.06), LEAF);
  // The teahouse: shoji walls lit from inside, a cedar frame, a roof flicked up at all four corners.
  const tx = -0.7, tz = -0.5, hw = 1.15, h = 1.6;
  p.add(BOX, tx, Y + 0.12, tz, hw * 2 + 0.4, 0.24, hw * 2 + 0.4, CEDAR);
  p.add(BOX, tx, Y + 0.24 + h / 2, tz, hw * 2, h, hw * 2, WASHI, GLOW, 0, 0.85);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, tx + sx * hw, Y + 0.24 + h / 2, tz + sz * hw, 0.13, h, 0.13, CEDAR);
  for (const k of [-0.4, 0.4]) for (const sd of [-1, 1]) {
    p.add(BOX, tx + k * hw * 2 * 0.5, Y + 0.24 + h / 2, tz + sd * (hw + 0.01), 0.05, h, 0.03, CEDAR);
    p.add(BOX, tx + sd * (hw + 0.01), Y + 0.24 + h / 2, tz + k * hw * 2 * 0.5, 0.03, h, 0.05, CEDAR);
  }
  p.add(BOX, tx, Y + 0.24 + h * 0.62, tz, hw * 2 + 0.04, 0.05, hw * 2 + 0.04, CEDAR);
  p.add(BOX, tx, Y + 0.24 + h, tz, hw * 2 + 0.25, 0.12, hw * 2 + 0.25, CEDAR);
  p.add(ROOF, tx, Y + 0.3 + h, tz, hw * 2 + 1.1, 1.2, hw * 2 + 0.6, SHINGLE, STONE);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) flick(p, tx + sx * (hw + 0.55), Y + 0.28 + h, tz + sz * (hw + 0.3), Math.atan2(sx, sz), SHINGLE, 0.6);
  p.glow(tx, Y + 1.1, tz + hw + 0.4, 1.8, K.warm, 0.6);
  paperLamp(p, tx + hw + 0.3, Y + h + 0.2, tz + hw + 0.1);
  // The stream off the east lip, thinning to spray, then to mist.
  const wx = 3.45, wz = 0.5;
  p.add(BOX, 2.4, Y + 0.1, wz, 2.2, 0.06, 0.45, shade(K.water, 1.05), GLOW, 0, 0.2);
  for (let k = 0; k < 4; k++) p.add(BALL, wx + 0.05 + k * 0.05, Y - 0.25 - k * 0.6, wz, 0.2 + k * 0.03, 0.42, 0.1, shade(K.water, 1.12 - k * 0.04), GLOW, 0.05, 0.25);
  for (let k = 0; k < 8; k++) {
    const d = 2.6 + k * 0.3, sp = 0.2 + k * 0.12;
    p.add(BALL, wx + 0.25 + (r() - 0.5) * sp, Y - d, wz + (r() - 0.5) * sp, 0.24 + k * 0.05, 0.2 + k * 0.035, 0.24 + k * 0.05, K.smoke, PUFF, 0.1);
  }
  // The rope ladder down the west side, a stone lantern lit at its foot.
  const lx = -2.7, lz = 1.6, [fx, fz] = fAt(it, lx - 0.9, lz + 0.9), fy = ground(fx, fz) - lo;
  for (const s of [-1, 1]) p.seg(lx + s * 0.25, Y + 0.1, lz, lx - 0.9 + s * 0.25, fy, lz + 0.9, 0.04, K.rope, MATTE, 0.04);
  for (let k = 1; k < 14; k++) {
    const t = k / 14;
    p.add(BOX, lx - 0.9 * t, Y + 0.1 + (fy - Y - 0.1) * t, lz + 0.9 * t, 0.5, 0.05, 0.08, K.wood, MATTE, 0.04);
  }
  p.solid(lx - 0.9, lz + 0.9, 0.35);
  p.lamp(0, 0, 6, 0.4);
  momiji(p, 1.3, Y + 0.1, -1.4, 0.8, (it.v * 3.1) % 1);
  const [ix, iz] = fAt(it, lx - 1.9, lz + 1.4);
  ishidoro(p, ix, iz, it.yaw, 0.85);
}
// A round moon gate in a harled wall that encloses nothing: wisteria hanging off its coping, stepping stones
// through it, a lantern and a maple on the far side.
function moonGate(p, it) {
  const [lo] = footing8(it.x, it.z, 4), R = 1.55, cy = R + 0.02, W = 4.2, top = 3.15, harl = K.white;
  p.frame(it.x, lo - 0.05, it.z, it.yaw, 1, it.v * 5);
  p.add(BOX, 0, 0.12, 0, W * 2 + 0.1, 0.34, 0.62, C("#3c3a38"), STONE);
  for (let y = 0.29; y < top - 0.01; y += 0.18) {
    const ym = y + 0.09, d = ym - cy, hw = Math.abs(d) < R ? Math.sqrt(R * R - d * d) : 0;
    if (hw <= 0) { p.add(BOX, 0, ym, 0, W * 2, 0.185, 0.5, harl); continue; }
    for (const s of [-1, 1]) p.add(BOX, s * (W + hw) / 2, ym, 0, W - hw, 0.185, 0.5, harl);
  }
  p.add(TORUS, 0, cy, 0, R * 2 + 0.18, R * 2 + 0.18, 4, C("#b2ada3"), STONE);
  // The coping: a little tiled roof the length of the wall, its ends turned up.
  p.add(ROOF, 0, top, 0, 0.95, 0.42, W * 2 + 0.5, TILE, STONE, 0, 0, HALF);
  p.add(BOX, 0, top + 0.43, 0, W * 2 + 0.6, 0.08, 0.12, TILE, STONE);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) flick(p, sx * (W + 0.2), top + 0.02, sz * 0.42, Math.atan2(sx, sz * 0.6), TILE, 0.5);
  // Wisteria, falling either side.
  const rw = rng(Math.floor(it.v * 1e6) + 41);
  for (let k = 0; k < 26; k++) {
    const x = (rw() * 2 - 1) * (W - 0.2), sz = rw() < 0.5 ? -1 : 1, l = 0.35 + rw() * 0.45;
    if (Math.abs(x) < 0.4 && rw() < 0.7) continue;
    p.add(LUMP, x, top + 0.05, sz * 0.42, 0.5, 0.2, 0.3, C("#6a8f43"), LEAF, 0.2);
    p.add(BALL, x, top - 0.05 - l, sz * 0.5, 0.15, l, 0.15, pick(WISTERIA, rw()), PUFF, 0.35, 0.12);
  }
  // Stones stepped through the gate and on.
  for (let k = -4; k <= 4; k++) {
    const sz = k * 0.78, sx = Math.sin(k * 1.7) * 0.18, [gx, gz] = fAt(it, sx, sz);
    p.add(CYL, sx, ground(gx, gz) - lo + 0.02, sz, 0.62, 0.08, 0.5, shade(K.flag, 0.95 + (k & 1) * 0.06), STONE, 0, 0, k * 0.7);
  }
  p.lamp(0, 1.5, 5, 0.4);
  for (const s of [-1, 1]) p.block(s * (W + R + 0.15) / 2, 0, (W - R - 0.15) / 2, 0.32);
  const [mx, mz] = fAt(it, -2.6, -2.7);
  maple(p, { x: mx, z: mz, s: 0.95, yaw: it.yaw + 1, v: (it.v * 5.3) % 1 });
  const [ix, iz] = fAt(it, 1.6, 1.4);
  ishidoro(p, ix, iz, it.yaw + 0.4, 0.9);
}
// A raised cedar platform for tea in the open, three great janome umbrellas leaning over it on bamboo poles.
function wagasa(p, it) {
  const [lo] = footing8(it.x, it.z, 3), r = rng(Math.floor(it.v * 1e6) + 43), PY = 0.5, tat = C("#cdbf86");
  p.frame(it.x, lo - 0.05, it.z, it.yaw, 1, it.v * 5);
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) p.add(CYL, sx * 2.05, -0.3, sz * 1.55, 0.18, PY + 0.25, 0.18, CEDAR);
  p.add(BOX, 0, PY, 0, 4.4, 0.14, 3.4, CEDAR);
  for (const sx of [-1, 1]) {
    p.add(BOX, sx * 1.0, PY + 0.09, 0, 1.92, 0.05, 2.95, tat);
    p.add(BOX, sx * 1.0, PY + 0.1, 1.46, 1.92, 0.05, 0.07, K.ink);
    p.add(BOX, sx * 1.0, PY + 0.1, -1.46, 1.92, 0.05, 0.07, K.ink);
  }
  p.add(BOX, 0, PY - 0.1, 2.05, 1.2, 0.2, 0.5, K.stone, STONE);
  // A low table with the pot and cups out, cushions round it.
  p.add(BOX, 0, PY + 0.42, 0, 1.1, 0.07, 0.65, C("#3f2c22"));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, sx * 0.48, PY + 0.25, sz * 0.26, 0.06, 0.32, 0.06, C("#3f2c22"));
  p.add(BALL, 0.15, PY + 0.55, 0, 0.13, 0.11, 0.13, K.iron);
  p.seg(0.27, PY + 0.55, 0, 0.38, PY + 0.62, 0, 0.04, K.iron);
  for (const cx of [-0.3, -0.12]) p.add(CYL, cx, PY + 0.46, 0.12, 0.09, 0.07, 0.09, K.cream);
  [[0, 0.85], [-0.95, 0], [0.95, 0], [0, -0.85]].forEach(([cx, cz], k) => p.add(BOX, cx, PY + 0.17, cz, 0.55, 0.1, 0.55, NOREN[(k + Math.floor(it.v * 5)) % 5]));
  // The umbrellas: red, indigo and ochre, each with its pale ring, tilted the way the poles were set.
  [[-1.6, -1.9, 0.2, C("#b8352e")], [1.5, -1.7, -0.35, C("#2f4a7a")], [2.6, 1.0, 0.5, C("#c58a3a")]].forEach(([ux, uz, lean, col], k) => {
    const yaw = Math.atan2(-ux, -uz), tilt = 0.18 + r() * 0.12, rad = 1.9 - k * 0.15;
    p.push(ux, -0.1, uz, yaw, tilt, lean * 0.3);
    p.add(CYL, 0, 0, 0, 0.12, 3.9, 0.12, C("#b9a15a"), MATTE, 0.08);
    for (const by of [1.2, 2.3]) p.add(CYL, 0, by, 0, 0.14, 0.04, 0.14, shade(C("#b9a15a"), 0.8), MATTE, 0.08);
    p.add(CONE, 0, 3.55, 0, rad * 2, 0.75, rad * 2, col, MATTE, 0.08);
    const ry = 3.55 + 0.75 * (1 - 0.62), rr = rad * 0.62;
    p.add(TORUS, 0, ry, 0, rr * 2, rr * 2, 0.5, WASHI, MATTE, 0.08, 0, 0, HALF);
    p.add(CONE, 0, 3.5, 0, rad * 1.96, 0.05, rad * 1.96, shade(col, 0.7), MATTE, 0.08);
    p.add(BALL, 0, 4.32, 0, 0.1, 0.09, 0.1, K.ink, MATTE, 0.08);
    p.pop();
    p.solid(ux, uz, 0.2);
  });
  for (const [lx, lz] of [[-2.05, 1.55], [2.05, -1.55]]) {
    p.seg(lx, PY, lz, lx, PY + 1.6, lz, 0.07, CEDAR);
    p.seg(lx, PY + 1.55, lz, lx + Math.sign(lx) * 0.4, PY + 1.55, lz, 0.05, CEDAR);
    paperLamp(p, lx + Math.sign(lx) * 0.38, PY + 1.53, lz);
  }
  p.lamp(0, 0, 6, 0.5);
  p.block(0, 0, 2.25, 1.75);
}
// ---- the Sands: camps and wonders ------------------------------------------------------------------------------
const KILIM = ["#a8322d", "#2f3f6e", "#c98a2b", "#7a2335", "#e2c78f", "#3d6b5e"].map(C);
const LANTERN_GLASS = ["#ffb347", "#ff7a5c", "#5fd0c0", "#f7d26a", "#d58cff"].map(C);
const TENT_CLOTH = [C("#3e322b"), C("#4c3e34")], TENT_STRIPE = C("#ead9b4");
// A pierced brass lantern hung on a thread: a domed cap, coloured glass that holds the light, a little drop below.
function brassLantern(p, x, y, z, s = 1, col = LANTERN_GLASS[0], sway = 0.3) {
  p.seg(x, y, z, x, y - 0.2 * s, z, 0.015, K.dark, MATTE, sway);
  p.add(CONE, x, y - 0.32 * s, z, 0.24 * s, 0.13 * s, 0.24 * s, K.brass, MATTE, sway);
  p.add(BALL, x, y - 0.42 * s, z, 0.13 * s, 0.15 * s, 0.13 * s, col, GLOW, sway, 1);
  p.add(CONE, x, y - 0.52 * s, z, 0.22 * s, 0.12 * s, 0.22 * s, K.brass, MATTE, sway, 0, 0, PI);
  p.add(BALL, x, y - 0.67 * s, z, 0.03 * s, 0.05 * s, 0.03 * s, K.brass, MATTE, sway);
  p.glow(x, y - 0.42 * s, z, 1.1 * s, col, 0.6);
}
// A dallah, the beaked coffee pot that sits at every hearth in the Sands.
function dallah(p, x, y, z, yaw = 0, s = 1) {
  p.push(x, y, z, yaw, 0, 0, s);
  p.add(BALL, 0, 0.11, 0, 0.12, 0.11, 0.12, K.brass, STONE);
  p.add(CYL, 0, 0.18, 0, 0.11, 0.12, 0.11, K.brass, STONE);
  p.add(CONE, 0, 0.29, 0, 0.18, 0.1, 0.18, K.brass, STONE);
  p.add(BALL, 0, 0.4, 0, 0.025, 0.035, 0.025, K.gold, STONE);
  p.seg(0, 0.12, 0.09, 0, 0.3, 0.2, 0.04, K.brass, STONE);
  p.seg(0, 0.3, 0.2, 0, 0.33, 0.27, 0.025, K.brass, STONE);
  p.add(TORUS, 0, 0.2, -0.12, 0.16, 0.16, 0.25, K.brass, STONE, 0, 0, HALF);
  p.pop();
}
// A woven rug laid on the sand: a field, a border, a medallion, fringes at the ends.
function kilim(p, x, z, yaw, w, l, v, y = 0.02) {
  const a = pick(KILIM, v), b = pick(KILIM, (v * 7.3) % 1), c = pick(KILIM, (v * 3.1 + 0.5) % 1);
  p.push(x, y, z, yaw);
  p.add(BOX, 0, 0, 0, w, 0.03, l, a);
  p.add(BOX, 0, 0.008, 0, w * 0.78, 0.03, l * 0.84, b);
  p.add(BOX, 0, 0.016, 0, w * 0.5, 0.03, l * 0.5, a, MATTE, 0, 0, HALF / 2);
  p.add(BOX, 0, 0.024, 0, w * 0.22, 0.03, l * 0.22, c, MATTE, 0, 0, HALF / 2);
  for (const e of [-1, 1]) for (let k = 0, n = Math.round(w / 0.12); k < n; k++) p.add(BOX, -w / 2 + (k + 0.5) * (w / n), 0, e * (l / 2 + 0.05), 0.025, 0.01, 0.1, K.cream);
  p.pop();
}
function cushion(p, x, z, yaw, v, y = 0.1) {
  p.add(BALL, x, y, z, 0.32, 0.12, 0.22, pick(KILIM, v), WOOL, 0, 0, yaw);
  p.add(BALL, x, y + 0.03, z, 0.06, 0.13, 0.06, K.gold, MATTE, 0, 0, yaw);
}
// A long low tent of black goat hair, the beit al-sha'ar, open at the front (+z) to the lane or the fire, its roof
// stitched with gold thread that keeps the starlight after dark. Each household has added something of its own.
function tent(p, it) {
  const [lo] = footing8(it.x, it.z, 3.4), r = rng(Math.floor(it.v * 1e6) + 61);
  p.frame(it.x, lo - 0.05, it.z, it.yaw, 1, it.v * 5);
  const W = 7.4, strips = 6, sw = W / strips;
  // The roof: two slopes off a ridge at z 0, the long front one held open on poles, the short back one pulled down.
  for (const [cy, cz, len, pitch] of [[2.025, 1.0, 2.08, 0.268], [1.825, -1.0, 2.22, -0.444]]) {
    for (let k = 0; k < strips; k++) p.add(BOX, -W / 2 + sw * (k + 0.5), cy, cz, sw + 0.01, 0.06, len, TENT_CLOTH[k & 1], MATTE, 0.02, 0, 0, pitch);
    for (let k = 1; k < strips; k++) p.add(BOX, -W / 2 + sw * k, cy, cz, 0.16, 0.075, len, TENT_STRIPE, MATTE, 0.02, 0, 0, pitch);
  }
  // The woven band along the ridge, and the cloth lifting into a peak over each pole.
  for (let k = 0; k < 12; k++) p.add(BOX, -W / 2 + (k + 0.5) * (W / 12), 2.33, 0, W / 12 + 0.01, 0.05, 0.42, pick(KILIM, (it.v * 5 + k * 0.37) % 1), MATTE, 0.02);
  for (const x of [-2.4, 0, 2.4]) p.add(LUMP, x, 2.3, 0, 0.55, 0.2, 0.7, TENT_CLOTH[1], MATTE, 0.02);
  // A valance along the open front, tasselled red and cream.
  p.add(BOX, 0, 1.66, 2.05, W, 0.2, 0.04, K.oxblood, MATTE, 0.02);
  for (let k = 0; k < 15; k++) {
    const x = -W / 2 + 0.25 + k * ((W - 0.5) / 14);
    p.seg(x, 1.56, 2.06, x, 1.42, 2.06, 0.02, K.cream, MATTE, 0.02);
    p.add(BALL, x, 1.4, 2.06, 0.035, 0.05, 0.035, k & 1 ? K.gold : K.red, MATTE, 0.02);
  }
  // Stitched stars on the front slope.
  for (let k = 0; k < 12; k++) {
    const x = -W / 2 + 0.3 + r() * (W - 0.6), z = 0.4 + r() * 1.5;
    p.add(BALL, x, 2.3 - 0.275 * z + 0.05, z, 0.06, 0.02, 0.06, K.gold, GLOW, 0.02, 0.6);
  }
  // The back wall and the closed back half of each end.
  p.add(BOX, 0, 0.68, -2.12, W, 1.36, 0.06, TENT_CLOTH[0], MATTE, 0.02, 0, 0, 0.18);
  for (const e of [-1, 1]) {
    p.add(BOX, e * W / 2, 0.68, -1.05, 0.06, 1.36, 2.1, TENT_CLOTH[1], MATTE, 0.02);
    p.add(BOX, e * W / 2, 1.58, -0.5, 0.06, 0.46, 1.0, TENT_CLOTH[1], MATTE, 0.02);
    p.add(BOX, e * W / 2, 1.96, -0.2, 0.06, 0.3, 0.4, TENT_CLOTH[1], MATTE, 0.02);
  }
  // Poles.
  for (const x of [-2.4, 0, 2.4]) p.seg(x, 0, 0, x, 2.3, 0, 0.09, K.wood);
  for (const x of [-3.5, -1.2, 1.2, 3.5]) p.seg(x, 0, 2.0, x, 1.75, 2.0, 0.08, K.wood);
  // The qata, the woven curtain that parts the tent, and the sitting room on its left.
  p.add(BOX, 0.9, 0.9, -0.7, 0.05, 1.8, 2.7, K.oxblood);
  for (let k = 0; k < 5; k++) p.add(BOX, 0.88, 0.3 + k * 0.32, -0.7, 0.05, 0.08, 2.7, pick(KILIM, (it.v + k * 0.21) % 1));
  for (let k = 0; k < 6; k++) p.add(BOX, 0.875, 0.46 + (k % 3) * 0.32, -1.7 + k * 0.38, 0.05, 0.12, 0.12, K.cream, MATTE, 0, 0, 0, HALF / 2);
  kilim(p, -1.4, -0.4, 0, 3.6, 2.8, it.v);
  for (let k = 0; k < 4; k++) cushion(p, -3.0 + k * 0.95, -1.6, 0, (it.v + k * 0.17) % 1);
  cushion(p, -3.3, -0.4, HALF, (it.v + 0.6) % 1);
  // Out front in the open, a second rug with the coffee things on it, for whoever passes.
  kilim(p, -0.6, 2.2, 0, 2.6, 1.6, (it.v + 0.5) % 1);
  for (const e of [-1, 1]) cushion(p, -0.6 + e * 1.0, 2.25, HALF, (it.v + 0.3 + e * 0.1 + 1) % 1);
  p.add(CYL, -0.6, 0.04, 2.2, 0.75, 0.03, 0.75, K.brass, STONE);
  dallah(p, -0.75, 0.07, 2.15, it.v * 6);
  for (let k = 0; k < 4; k++) p.add(CYL, -0.4 + Math.cos(k * 1.6) * 0.18, 0.07, 2.25 + Math.sin(k * 1.6) * 0.18, 0.06, 0.06, 0.06, K.cream);
  brassLantern(p, -1.2, 2.25, 0.0, 1.1, pick(LANTERN_GLASS, it.v), 0.02);
  // On the right, the working half: saddlebags, a water skin, rolled bedding.
  p.add(BOX, 2.2, 0.25, -1.5, 1.1, 0.5, 0.5, pick(KILIM, (it.v + 0.4) % 1));
  p.add(BALL, 3.0, 0.3, -1.4, 0.3, 0.3, 0.25, K.saddle);
  p.add(CYL, 2.3, 0.22, -0.6, 0.44, 1.2, 0.44, K.cream, WOOL, 0, 0, 0, 0, -HALF);
  // Guy ropes out to stakes on the real sand.
  const peg = (x0, y0, z0, lx, lz) => {
    const [wx, wz] = fAt(it, lx, lz), gy = ground(wx, wz) - lo + 0.05;
    p.seg(x0, y0, z0, lx, gy + 0.18, lz, 0.025, K.rope);
    p.add(CYL, lx, gy - 0.05, lz, 0.06, 0.28, 0.06, K.wood);
  };
  for (const e of [-1, 1]) { peg(e * W / 2, 2.3, 0, e * 5.8, 0); peg(e * W / 2, 1.75, 2.0, e * 5.2, 3.6); peg(e * W / 2, 1.35, -2.05, e * 5.0, -3.5); }
  for (const x of [-2.4, 2.4]) peg(x, 1.4, -2.1, x, -3.9);
  // What this household loves.
  const q = Math.floor(it.v * 4);
  if (q === 0) {
    // Bells on the poles, and a sky lantern tethered high above the roof.
    for (const x of [-3.5, 3.5]) { p.add(BALL, x, 1.55, 2.1, 0.06, 0.07, 0.06, K.brass, STONE, 0.1); }
    const [sx, sz] = fAt(it, 3.4, 4.6), sy = ground(sx, sz) - lo;
    p.add(CYL, 3.4, sy, 4.6, 0.08, 0.3, 0.08, K.wood);
    p.seg(3.4, sy + 0.3, 4.6, 2.4, 8.6, 3.2, 0.012, K.cream, MATTE, 0.08);
    p.add(CYL, 2.4, 8.6, 3.2, 0.48, 0.75, 0.48, pick(LANTERN_GLASS, (it.v * 5) % 1), GLOW, 0.08, 1);
    p.add(CYL, 2.4, 8.55, 3.2, 0.5, 0.05, 0.5, K.dark, MATTE, 0.08);
    p.glow(2.4, 8.95, 3.2, 2.0, K.warm, 0.7);
  } else if (q === 1) {
    // A brass telescope on a tripod, aimed at whatever star they are naming this week.
    for (let k = 0; k < 3; k++) p.seg(2.6, 1.0, 3.5, 2.6 + Math.cos(k * 2.09) * 0.45, 0, 3.5 + Math.sin(k * 2.09) * 0.45, 0.04, K.wood);
    p.push(2.6, 1.05, 3.5, it.v * 9, -0.75);
    p.add(CYL, 0, 0, -0.6, 0.12, 1.5, 0.12, K.brass, STONE, 0, 0, 0, HALF);
    p.add(CYL, 0, 0, 0.75, 0.17, 0.2, 0.17, K.brass, STONE, 0, 0, 0, HALF);
    p.pop();
    p.solid(2.6, 3.5, 0.45);
  } else if (q === 2) {
    // A ground loom pegged out in front, a kilim half woven on it.
    p.seg(-3.4, 0.08, 3.0, -1.4, 0.08, 3.0, 0.07, K.wood);
    p.seg(-3.4, 0.08, 5.0, -1.4, 0.08, 5.0, 0.07, K.wood);
    for (let k = 0; k < 14; k++) { const x = -3.3 + k * 0.14; p.seg(x, 0.08, 3.0, x, 0.08, 5.0, 0.008, K.cream); }
    for (let k = 0; k < 5; k++) p.add(BOX, -2.4, 0.06, 3.15 + k * 0.17, 1.9, 0.02, 0.17, pick(KILIM, (it.v * 3 + k * 0.23) % 1));
    p.add(BALL, -1.1, 0.12, 3.6, 0.14, 0.12, 0.14, K.red, WOOL);
  } else {
    // Herb pots and a perch, the household falcon hooded and dozing.
    for (let k = 0; k < 5; k++) {
      const x = -3.3 + k * 0.4, h = 0.25 + (k % 2) * 0.1;
      p.add(CYL, x, 0, 2.6, 0.26, h, 0.26, K.pot);
      p.add(LUMP, x, h + 0.08, 2.6, 0.16, 0.13, 0.16, k & 1 ? C("#6e9a4a") : C("#8aa65a"), LEAF, 0.4);
    }
    p.seg(2.8, 0, 3.4, 2.8, 1.2, 3.4, 0.06, K.wood);
    p.seg(2.55, 1.2, 3.4, 3.05, 1.2, 3.4, 0.07, K.wood);
    p.add(BALL, 2.8, 1.42, 3.4, 0.15, 0.22, 0.13, C("#8a6a4a"));
    p.add(BALL, 2.8, 1.36, 3.5, 0.11, 0.15, 0.06, C("#efe2c8"));
    p.add(BALL, 2.8, 1.68, 3.42, 0.09, 0.09, 0.09, K.oxblood);
    p.add(CONE, 2.8, 1.66, 3.5, 0.05, 0.07, 0.05, K.dark, MATTE, 0, 0, 0, HALF);
    p.add(BOX, 2.8, 1.25, 3.27, 0.12, 0.2, 0.06, C("#6b5038"), MATTE, 0, 0, 0, 0.4);
    p.solid(2.8, 3.4, 0.3);
  }
  if (!it.camp) {
    // A brazier at the threshold for the evening.
    p.seg(0, 0, 3.4, 0, 0.45, 3.4, 0.08, K.iron);
    p.add(BALL, 0, 0.55, 3.4, 0.3, 0.14, 0.3, K.iron, STONE);
    p.add(BALL, 0, 0.62, 3.4, 0.22, 0.06, 0.22, K.ember, GLOW, 0, 1);
    p.glow(0, 0.8, 3.4, 1.6, K.warm, 0.7);
    p.solid(0, 3.4, 0.35);
  }
  p.lamp(-1.2, 0.6, 7, 0.75);
  p.block(0, -1.2, 3.8, 1.05);
  p.block(0.9, 0.3, 0.1, 0.36);
  for (const x of [-3.5, -1.2, 1.2, 3.5]) p.solid(x, 2.0, 0.14);
}
// The fire the camp sits round: a ring of sandstone, embers, a dallah on the coals and rugs laid for whoever comes.
function hearth(p, it) {
  const [lo] = footing8(it.x, it.z, 2.6), r = rng(Math.floor(it.v * 1e6) + 63);
  p.frame(it.x, lo - 0.04, it.z, it.yaw, 1, it.v * 5);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + r() * 0.2;
    p.add(LUMP, Math.cos(a) * 0.78, 0.1, Math.sin(a) * 0.78, 0.24, 0.18, 0.2, shade(K.sandstone, 0.85 + r() * 0.2), STONE, 0, 0, a);
  }
  p.add(BALL, 0, 0.0, 0, 0.62, 0.06, 0.62, K.coal);
  for (let k = 0; k < 9; k++) { const a = r() * TAU, d = r() * 0.45; p.add(BALL, Math.cos(a) * d, 0.06, Math.sin(a) * d, 0.08, 0.04, 0.08, K.ember, GLOW, 0, 1); }
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.3; p.seg(Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5, -Math.cos(a) * 0.12, 0.3, -Math.sin(a) * 0.12, 0.11, K.trunk); }
  p.add(CONE, 0, 0.05, 0, 0.5, 0.85, 0.5, K.ember, GLOW, 0.5, 1);
  p.add(CONE, 0.06, 0.1, 0.04, 0.3, 0.6, 0.3, K.bulb, GLOW, 0.5, 1);
  p.glow(0, 0.55, 0, 3.4, K.warm, 0.9);
  dallah(p, 0.42, 0.1, 0.3, it.v * 4, 0.9);
  p.add(CYL, 1.25, 0.02, -0.35, 0.7, 0.03, 0.7, K.brass, STONE);
  for (let k = 0; k < 5; k++) p.add(CYL, 1.25 + Math.cos(k * 1.26) * 0.2, 0.05, -0.35 + Math.sin(k * 1.26) * 0.2, 0.06, 0.06, 0.06, K.cream);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.7 + r() * 0.3, x = Math.cos(a) * 2.2, z = Math.sin(a) * 2.2, yaw = Math.atan2(x, z);
    kilim(p, x, z, yaw, 1.6, 1.2, (it.v + k * 0.31) % 1);
    cushion(p, x * 1.22, z * 1.22, yaw + HALF, (it.v + k * 0.47) % 1, 0.12);
  }
  p.lamp(0, 0, 8, 0.8);
  p.chimney(0, 0.7, 0);
  p.solid(0, 0, 0.9);
}
// Wind-carved red sandstone: either an arch someone hung a swing from, or a pillar whose capstone has
// quietly decided to float a hand's breadth above the rest, a seam of light where it let go.
function hoodoo(p, it) {
  const [lo] = footing8(it.x, it.z, 3), r = rng(Math.floor(it.v * 1e6) + 67), base = pick(REDROCK, it.v);
  const band = y => shade(base, 0.86 + 0.14 * Math.sin(y * 2.6) + r() * 0.05);
  p.frame(it.x, lo - 0.2, it.z, it.yaw, it.s, it.v * 3);
  if (it.v < 0.5) {
    const W = 2.6 + it.v * 2.4, Hh = 4.2 + it.v * 2.8;
    for (const e of [-1, 1]) {
      for (let y = 0.3; y < Hh; y += 0.75) {
        const w = 0.95 - 0.12 * Math.sin((y / Hh) * PI) + r() * 0.12;
        p.add(LUMP, e * W + (r() - 0.5) * 0.15, y, (r() - 0.5) * 0.15, w, 0.5, w * 0.85, band(y), STONE, 0, 0, r() * TAU);
      }
      p.solid(e * W, 0, 1.0);
    }
    for (let k = 0; k <= 10; k++) {
      const t = (k / 10) * PI, x = -Math.cos(t) * W, y = Hh + Math.sin(t) * W * 0.55;
      p.add(LUMP, x, y, 0, 0.8 - 0.1 * Math.sin(t), 0.62, 0.78, band(y), STONE, 0, 0, t);
    }
    p.add(LUMP, 0, Hh + W * 0.55 + 0.5, 0, 0.9, 0.35, 0.7, band(Hh + 2), STONE);
    // A rope swing under the span.
    const sy = Hh + W * 0.55 - 0.6;
    for (const e of [-0.4, 0.4]) p.seg(e, sy, 0, e, 0.75, 0, 0.03, K.rope);
    p.add(BOX, 0, 0.72, 0, 1.0, 0.06, 0.3, K.plank);
  } else {
    const n = 4 + Math.floor(it.v * 2);
    let y = 0.2;
    for (let k = 0; k < n; k++) {
      const w = 1.25 - k * 0.12 + (k === n - 1 ? 0.25 : 0) + r() * 0.1, h = 0.75 + r() * 0.15;
      p.add(LUMP, (r() - 0.5) * 0.2, y + h * 0.5, (r() - 0.5) * 0.2, w, h * 0.75, w * 0.9, band(y), STONE, 0, 0, r() * TAU);
      y += h;
    }
    // The capstone, and the light coming out of the gap under it.
    const cy = y + 0.75;
    p.add(LUMP, 0, cy + 0.2, 0, 1.45, 0.5, 1.3, band(cy), STONE, 0, 0, it.v * 7);
    p.add(BALL, 0, cy - 0.38, 0, 1.0, 0.04, 0.9, K.bulb, GLOW, 0, 1);
    p.glow(0, cy - 0.38, 0, 3.4, K.warm, 0.7);
    for (let k = 0; k < 5; k++) { const a = r() * TAU; p.add(BALL, Math.cos(a) * 1.4, cy - 0.6 - r() * 1.2, Math.sin(a) * 1.4, 0.06, 0.06, 0.06, K.bulb, GLOW, 0, 1); }
    p.lamp(0, 0, 6, 0.5);
    p.solid(0, 0, 1.2);
  }
}

// The Sands' own follies. A pavilion on a carpet that never came down; an organ of pipes the wind plays at dusk;
// an hourglass whose sand falls up; a dead tree that the settlers hung with every lantern they ever made.
function skyTent(p, it) {
  const [lo] = footing8(it.x, it.z, 3.6), r = rng(Math.floor(it.v * 1e6) + 71), Y = 3.4, SW = 0.04;
  const a = pick(KILIM, it.v), b = pick(KILIM, (it.v * 5.1) % 1), c = pick(KILIM, (it.v * 2.3 + 0.4) % 1);
  p.frame(it.x, lo - 0.05, it.z, it.yaw, 1, it.v * 5);
  // The carpet, its border, its medallion, both ends curled up as if it had just landed.
  p.add(BOX, 0, Y, 0, 3.6, 0.06, 5.2, a, MATTE, SW);
  p.add(BOX, 0, Y + 0.012, 0, 3.1, 0.06, 4.6, b, MATTE, SW);
  p.add(BOX, 0, Y + 0.024, 1.1, 1.6, 0.06, 1.6, a, MATTE, SW, 0, HALF / 2);
  p.add(BOX, 0, Y + 0.036, 1.1, 0.7, 0.06, 0.7, c, MATTE, SW, 0, HALF / 2);
  for (const e of [-1, 1]) {
    p.add(CYL, -1.8, Y + 0.13, e * 2.66, 0.28, 3.6, 0.28, a, MATTE, SW, 0, 0, 0, -HALF);
    for (let k = 0; k < 16; k++) { const x = -1.7 + k * 0.227; p.seg(x, Y + 0.02, e * 2.78, x, Y - 0.24, e * 2.8, 0.018, K.cream, MATTE, SW); }
  }
  p.glow(0, Y - 0.35, 0, 4.2, K.warm, 0.3);
  for (let k = 0; k < 7; k++) p.add(BALL, (r() - 0.5) * 3, Y - 0.4 - r() * 2.4, (r() - 0.5) * 4.4, 0.04, 0.04, 0.04, K.bulb, GLOW, SW, 1);
  // A round pavilion of twelve striped panels, its door lit.
  const R = 1.1, cz = -0.9;
  for (let k = 0; k < 12; k++) {
    const t = (k / 12) * TAU, door = k === 0;
    p.add(BOX, Math.sin(t) * R, Y + 0.78, cz + Math.cos(t) * R, 0.6, 1.5, 0.04, door ? K.bulb : k & 1 ? c : K.cream, door ? GLOW : MATTE, SW, door ? 1 : 0, t);
  }
  p.add(CONE, 0, Y + 1.52, cz, 2.9, 1.25, 2.9, c, MATTE, SW);
  p.add(CONE, 0, Y + 1.5, cz, 3.0, 0.22, 3.0, K.gold, MATTE, SW);
  p.seg(0, Y + 2.7, cz, 0, Y + 3.5, cz, 0.04, K.brass, MATTE, SW);
  p.add(BALL, 0, Y + 2.8, cz, 0.12, 0.12, 0.12, K.gold, STONE, SW);
  p.add(BOX, 0.32, Y + 3.36, cz, 0.6, 0.2, 0.02, K.red, MATTE, SW);
  p.glow(0, Y + 0.8, cz + R + 0.1, 1.8, K.warm, 0.6);
  for (let k = 0; k < 3; k++) cushion(p, -0.9 + k * 0.9, 1.6, 0, (it.v + k * 0.29) % 1, Y + 0.1);
  dallah(p, 0.55, Y + 0.04, 0.55, it.v * 5, 0.9);
  // Tethered at the corners, in case it ever remembers how to fly.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = sx * 3.3, lz = sz * 4.0, [wx, wz] = fAt(it, lx, lz), gy = ground(wx, wz) - lo + 0.05;
    p.seg(sx * 1.75, Y, sz * 2.5, lx, gy + 0.25, lz, 0.025, K.rope);
    p.add(CYL, lx, gy - 0.05, lz, 0.09, 0.35, 0.09, K.wood);
  }
  // Floating stepping stones, spiralling up to the carpet's edge.
  for (let k = 0; k < 6; k++) {
    const f = -2.2 + k * 0.42, sy = 0.45 + k * 0.52;
    p.add(CYL, Math.sin(f) * 3.0, sy, Math.cos(f) * 3.0, 0.95, 0.16, 0.8, shade(K.sandstone, 0.9 + r() * 0.2), STONE, SW, 0, f);
    p.add(BALL, Math.sin(f) * 3.0, sy - 0.03, Math.cos(f) * 3.0, 0.12, 0.03, 0.12, K.bulb, GLOW, SW, 1);
  }
  p.lamp(0, 0, 8, 0.6);
}
function windOrgan(p, it) {
  const [lo] = footing8(it.x, it.z, 2.4), r = rng(Math.floor(it.v * 1e6) + 73), SW = 0.05, metals = [K.brass, K.pot, K.copper];
  p.frame(it.x, lo - 0.12, it.z, it.yaw, 1, it.v * 5);
  p.add(CYL, 0, 0, 0, 4.4, 0.6, 4.4, K.sandstone, STONE);
  p.add(CYL, 0, 0.55, 0, 3.9, 0.12, 3.9, shade(K.sandstone, 1.1), STONE);
  const tops = [];
  for (let k = 0; k < 11; k++) {
    const a = k * 2.39996 + it.v * 3, d = 0.2 + Math.sqrt(k / 11) * 1.45, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const h = 6.6 - k * 0.44 + r() * 0.3, w = 0.42 - k * 0.017, col = metals[k % 3], ma = Math.atan2(x, z);
    p.add(CYL, x, 0.62, z, w, h, w, col, STONE, SW);
    p.add(TORUS, x, 0.62 + h, z, w * 1.08, w * 1.08, 1.4, shade(col, 1.15), STONE, SW, 0, 0, HALF);
    p.add(CYL, x, 0.6 + h, z, w * 0.78, 0.04, w * 0.78, K.dark, MATTE, SW);
    p.add(BOX, x + Math.sin(ma) * w * 0.48, 1.4 + (k % 3) * 0.3, z + Math.cos(ma) * w * 0.48, w * 0.55, 0.2, 0.03, K.dark, MATTE, SW, 0, ma);
    p.add(CYL, x, 0.62 + h * 0.3, z, w * 1.04, 0.08, w * 1.04, shade(col, 0.8), STONE, SW);
    if (k < 3) tops.push([x, 0.62 + h - 0.15, z]);
  }
  for (let k = 0; k < 6; k++) { const a = r() * TAU, d = 1.2 + r() * 1.5; p.add(BALL, Math.cos(a) * d, 3 + r() * 4, Math.sin(a) * d, 0.045, 0.045, 0.045, K.bulb, GLOW, SW, 1); }
  p.lamp(0, 0, 6, 0.35);
  p.solid(0, 0, 2.2);
  // Ribbons tied below the tallest mouths, streaming downwind; each hangs from its own knot so it flutters there.
  for (const [k, [x, y, z]] of tops.entries()) {
    const W = p.world(x, y, z), col = pick(KILIM, (it.v + k * 0.37) % 1);
    p.frame(W[0], W[1], W[2], Math.atan2(1, -0.3) + (k - 1) * 0.3, 1, it.v * 5 + k);
    for (let j = 0; j < 6; j++) p.add(BOX, 0, -0.06 * j * j * 0.4 - 0.02, 0.18 + j * 0.34, 0.1, 0.012, 0.36, j & 1 ? col : shade(col, 1.2), MATTE, 40, 0, 0, 0.1 + j * 0.05);
  }
}
function hourglass(p, it) {
  const [lo] = footing8(it.x, it.z, 2), r = rng(Math.floor(it.v * 1e6) + 77), H = 5.2, sand = C("#ecca86");
  p.frame(it.x, lo - 0.08, it.z, it.yaw, 1, it.v * 5);
  p.add(HEX, 0, 0, 0, 3.0, 0.52, 3.0, K.sandstone, STONE);
  p.add(CYL, 0, 0.5, 0, 2.4, 0.12, 2.4, K.brass, STONE);
  p.add(CYL, 0, H - 0.12, 0, 2.4, 0.14, 2.4, K.brass, STONE);
  p.add(CONE, 0, H + 0.02, 0, 1.0, 0.4, 1.0, K.brass, STONE);
  p.add(BALL, 0, H + 0.5, 0, 0.13, 0.13, 0.13, K.gold, STONE);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094 + 0.5, x = Math.cos(a) * 1.04, z = Math.sin(a) * 1.04;
    p.seg(x, 0.6, z, x, H - 0.12, z, 0.13, K.wood);
    for (const y of [0.66, H - 0.2, H * 0.5]) p.add(CYL, x, y - 0.05, z, 0.17, 0.1, 0.17, K.brass, STONE);
  }
  // The glass. Below, the last grains; above, the pile hanging from the dome, and the thin bright stream rising into it.
  p.add(BALL, 0, 1.62, 0, 0.92, 0.92, 0.92, K.pane, GLASS);
  p.add(BALL, 0, H - 1.28, 0, 0.92, 0.92, 0.92, K.pane, GLASS);
  p.add(CYL, 0, 2.42, 0, 0.2, 0.6, 0.2, K.pane, GLASS);
  p.add(BALL, 0, 0.9, 0, 0.52, 0.1, 0.52, sand);
  p.add(BALL, 0, H - 0.88, 0, 0.74, 0.42, 0.74, sand);
  p.add(CONE, 0, H - 1.06, 0, 1.0, 0.32, 1.0, sand, MATTE, 0, 0, 0, PI);
  p.add(CYL, 0, 2.2, 0, 0.035, 1.75, 0.035, sand, GLOW, 0, 0.9);
  for (let k = 0; k < 8; k++) { const a = r() * TAU, d = r() * 0.4; p.add(BALL, Math.cos(a) * d, 1.2 + r() * 2.6, Math.sin(a) * d, 0.025, 0.025, 0.025, sand, GLOW, 0, 1); }
  p.glow(0, 2.7, 0, 2.4, K.warm, 0.55);
  // A bench to watch it from.
  p.push(2.7, 0, 0.3, -HALF);
  p.add(BOX, 0, 0.44, 0, 1.6, 0.08, 0.45, K.plank);
  for (const e of [-0.65, 0.65]) p.add(BOX, e, 0.2, 0, 0.08, 0.4, 0.36, K.wood);
  p.pop();
  p.lamp(0, 0, 6, 0.5);
  p.solid(0, 0, 1.6);
  p.solid(2.7, 0.3, 0.6);
}
function lanternTree(p, it) {
  const [lo] = footing8(it.x, it.z, 2), r = rng(Math.floor(it.v * 1e6) + 79), bark = C("#d8cbb4"), SW = 0.3;
  p.frame(it.x, lo - 0.1, it.z, it.yaw, 1, it.v * 5);
  p.add(BALL, 0, 0.1, 0, 0.62, 0.35, 0.62, shade(bark, 0.88), MATTE, SW);
  p.seg(0, 0, 0, 0.15, 2.6, 0.1, 0.55, bark, MATTE, SW);
  const tips = [];
  for (let k = 0; k < 5; k++) {
    const a = k * 1.256 + r() * 0.4, d = 1.5 + r() * 0.8, ex = 0.15 + Math.cos(a) * d, ez = 0.1 + Math.sin(a) * d, ey = 3.5 + r() * 1.0;
    p.seg(0.15, 2.5, 0.1, ex, ey, ez, 0.26, bark, MATTE, SW);
    for (let j = 0; j < 2; j++) {
      const b = a + (j ? 0.65 : -0.65) + (r() - 0.5) * 0.3, dd = 0.9 + r() * 0.6, tx = ex + Math.cos(b) * dd, tz = ez + Math.sin(b) * dd, ty = ey + 0.4 + r() * 0.7;
      p.seg(ex, ey, ez, tx, ty, tz, 0.12, bark, MATTE, SW);
      tips.push([tx, ty, tz], [(ex + tx) / 2, (ey + ty) / 2, (ez + tz) / 2]);
    }
  }
  for (const [k, [tx, ty, tz]] of tips.entries()) {
    if (k % 2 && r() < 0.6) continue;
    const drop = 0.4 + r() * 1.1;
    p.seg(tx, ty, tz, tx, ty - drop, tz, 0.012, K.dark, MATTE, SW);
    brassLantern(p, tx, ty - drop, tz, 0.9 + r() * 0.35, pick(LANTERN_GLASS, r()), SW);
  }
  // Paper wishes knotted to the lower limbs.
  for (let k = 0; k < 10; k++) {
    const [tx, ty, tz] = tips[Math.floor(r() * tips.length)], u = 0.3 + r() * 0.5;
    p.add(BOX, 0.15 + (tx - 0.15) * u, 2.5 + (ty - 2.5) * u - 0.12, 0.1 + (tz - 0.1) * u, 0.07, 0.2, 0.01, K.cream, MATTE, SW, 0, r() * TAU);
  }
  kilim(p, 0.2, 2.3, 0.2, 2.6, 1.7, it.v);
  for (let k = 0; k < 3; k++) cushion(p, -0.6 + k * 0.8, 3.0, 0.2, (it.v + k * 0.33) % 1);
  p.lamp(0, 0, 9, 0.7);
  p.solid(0.08, 0.05, 0.45);
}
const DUNE_FOLLY = [skyTent, windOrgan, hourglass, lanternTree];

const FOLLY = [pagodaBroch, skyIsle, moonGate, wagasa];
function folly(p, it) { const F = it.sand ? DUNE_FOLLY : FOLLY; F[it.form % F.length](p, it); }
// The stretches of [a, b] left between holes, each hole [x, w].
const spans = (a, b, holes) => {
  const out = [];
  let s = a;
  for (const [x, w] of [...holes].sort((m, n) => m[0] - n[0])) { if (x - w / 2 > s) out.push([s, x - w / 2]); s = Math.max(s, x + w / 2); }
  if (b > s) out.push([s, b]);
  return out;
};
// An old English timber-framed hall the visitor can walk into: brick sills, an oak frame with limewashed infill,
// a jettied upper floor and a peg-tiled roof. Door on local +z. Step inside and the upper floor, the roof and
// everything above the near sills melt away; the back wall and the far gable stay, with whatever hangs on them.
// o.door = [x, w]; o.front = windows [x, w, y0, y1]; o.side = windows on the near gable, by local z.
function hall(p, x, z, yaw, o = {}) {
  const hw = o.hw ?? 4.6, hd = o.hd ?? 3.2, H = o.wall ?? 2.6, U = o.upper ?? 1.7, J = 0.35, rise = o.rise ?? 2.3, T = 0.18;
  const brick = o.brick ?? C("#9c5440"), oak = C("#3b2a1f"), daub = o.daub ?? C("#f1e8d4"), tile = o.roof ?? C("#8e4a36");
  const gone = Math.sin(yaw) > 0 ? -1 : 1, keep = -gone, [dx, dw] = o.door ?? [-1, 1.3], dh = 2.1;
  p.frame(x, 0, z, yaw);
  let lo = Infinity, hi = -Infinity;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    p.world(a * hw, 0, b * hd, W3);
    const h = ground(W3[0], W3[2]);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  const y = hi + 0.08, drop = y - lo + 0.25;
  p.frame(x, y, z, yaw, 1, 3);
  p.add(BOX, 0, -drop / 2, 0, 2 * hw + 0.3, drop, 2 * hd + 0.3, shade(brick, 0.82), STONE);
  const boards = C("#9a6e46");
  p.add(BOX, 0, -0.03, 0, 2 * hw - 0.1, 0.07, 2 * hd - 0.1, boards);
  for (let k = 1; k < Math.round((2 * hd) / 0.32); k++) p.add(BOX, 0, 0.007, -hd + k * 0.32, 2 * hw - 0.2, 0.004, 0.014, shade(boards, 0.74));
  p.add(BOX, dx, -0.06 - (y - lo) / 2, hd + 0.3, dw + 0.3, y - lo + 0.1, 0.5, K.stone, STONE);
  // One wall, in a frame whose +z looks out. Doors cut the sill; windows sit in the frame above it.
  const wall = (len, holes, melt) => {
    const doors = holes.filter(h => h[2] < 0.1), open = x => holes.some(([hx, w]) => Math.abs(x - hx) < w / 2 + 0.1);
    for (const [a, b] of spans(-len / 2 - 0.09, len / 2 + 0.09, doors)) {
      p.add(BOX, (a + b) / 2, 0.31, 0, b - a, 0.62, T + 0.04, brick, STONE);
      p.add(BOX, (a + b) / 2, 0.71, 0, b - a, 0.18, T + 0.08, oak);
    }
    for (const [hx, w] of doors) for (const s of [-1, 1]) p.add(BOX, hx + s * (w / 2 + 0.09), 0.4, 0, 0.18, 0.8, T + 0.06, oak);
    p.tag(melt ? 1 : 0);
    for (const [a, b] of spans(-len / 2, len / 2, doors)) p.add(BOX, (a + b) / 2, (0.8 + H) / 2, 0, b - a, H - 0.8, T, daub);
    for (const [hx, w] of doors) {
      p.add(BOX, hx, (dh + H) / 2, 0, w, H - dh, T, daub);
      p.add(BOX, hx, dh + 0.08, 0, w + 0.36, 0.16, T + 0.06, oak);
    }
    const edges = [-len / 2 + 0.1, len / 2 - 0.1];
    for (const [hx, w] of holes) edges.push(hx - w / 2 - 0.09, hx + w / 2 + 0.09);
    edges.sort((a, b) => a - b);
    const posts = [];
    for (let i = 0; i < edges.length; i++) {
      posts.push(edges[i]);
      const nx = edges[i + 1];
      if (nx === undefined || open((edges[i] + nx) / 2)) continue;
      const n = Math.floor((nx - edges[i]) / 1.25);
      for (let k = 1; k <= n; k++) posts.push(edges[i] + (k * (nx - edges[i])) / (n + 1));
    }
    for (const px of posts) p.add(BOX, px, (0.8 + H) / 2, 0, 0.18, H - 0.8, T + 0.06, oak);
    p.add(BOX, 0, H - 0.09, 0, len + 0.04, 0.18, T + 0.08, oak);
    for (let i = 0; i + 1 < posts.length; i++) {
      const a = posts[i] + 0.09, b = posts[i + 1] - 0.09, m = (a + b) / 2;
      if (b - a < 0.2 || open(m)) continue;
      p.add(BOX, m, 1.7, 0, b - a, 0.14, T + 0.05, oak);
      if (b - a > 0.5) {
        const [x0, x1] = i % 2 ? [a, b] : [b, a], ex = x1 - x0;
        p.add(BOX, m, 1.25, 0, 0.12, Math.hypot(ex, 0.8), T + 0.04, oak, MATTE, 0, 0, 0, 0, Math.atan2(-ex, 0.8));
      }
    }
    for (const [hx, w, y0, y1] of holes) {
      if (y0 < 0.1) continue;
      const hh = y1 - y0, n = Math.max(2, Math.round(w / 0.42));
      p.add(BOX, hx, (y0 + y1) / 2, 0, w, hh, T + 0.03, K.pane, GLOW, 0, 1);
      for (let k = 1; k < n; k++) p.add(BOX, hx - w / 2 + (k * w) / n, (y0 + y1) / 2, 0, 0.05, hh, T + 0.05, oak);
      p.add(BOX, hx, y0 + hh * 0.66, 0, w, 0.045, T + 0.05, oak);
      p.add(BOX, hx, y0 - 0.05, 0, w + 0.3, 0.1, T + 0.18, oak);
      p.add(BOX, hx, y1 + 0.05, 0, w + 0.2, 0.1, T + 0.08, oak);
    }
    p.tag(0);
  };
  const front = o.front ?? [];
  p.push(0, 0, hd, 0); wall(2 * hw, [[dx, dw, 0, dh], ...front], true); p.pop();
  p.push(0, 0, -hd, PI); wall(2 * hw, [], false); p.pop();
  p.push(gone * hw, 0, 0, gone * HALF); wall(2 * hd, (o.side ?? []).map(([sz, ...r]) => [-gone * sz, ...r]), true); p.pop();
  p.push(keep * hw, 0, 0, keep * HALF); wall(2 * hd, [], false); p.pop();
  // Window boxes stay with the sills; the door leaves stand open into the room.
  for (const [wx, w] of front) {
    p.add(BOX, wx, 0.84, hd + 0.26, w + 0.1, 0.2, 0.24, oak);
    for (let k = 0; k < Math.round(w / 0.16); k++) p.add(BALL, wx - w / 2 + 0.08 + k * 0.16, 0.98, hd + 0.26 + ((k % 2) - 0.5) * 0.08, 0.14, 0.12, 0.14, k % 3 ? LEAVES[k % 4] : FLOWERS[k % 5], LEAF, 0.3);
  }
  p.tag(1);
  const green = o.paint ?? C("#2f4a3a");
  for (const s of [-1, 1]) {
    p.push(dx + s * (dw / 2), 0, hd - 0.1, -s * 1.35);
    p.add(BOX, -s * (dw / 4), dh / 2, 0, dw / 2 - 0.02, dh - 0.02, 0.06, green);
    p.add(BOX, -s * (dw / 4), 1.5, 0, dw / 2 - 0.22, 0.75, 0.075, K.pane, GLOW, 0, 1);
    p.add(BALL, -s * (dw / 2 - 0.1), 1.0, 0.05, 0.05, 0.05, 0.05, K.brass);
    p.pop();
  }
  // Lanterns either side of the door.
  for (const s of [-1, 1]) {
    const lx = dx + s * (dw / 2 + 0.35);
    p.seg(lx, 2.0, hd + 0.1, lx, 2.0, hd + 0.3, 0.035, K.iron);
    p.add(BOX, lx, 1.88, hd + 0.32, 0.16, 0.22, 0.16, K.warm, GLOW, 0, 1);
    p.add(CONE, lx, 2.0, hd + 0.32, 0.24, 0.12, 0.24, K.iron);
    p.glow(lx, 1.88, hd + 0.4, 0.8, K.warm, 0.7);
  }
  // The jettied upper floor: close-studded, with casements, its joists showing under the overhang.
  const Du = 2 * hd + J, zc = J / 2, top = H + U;
  p.add(BOX, 0, H + U / 2, zc, 2 * hw + 0.1, U, Du, daub);
  p.add(BOX, 0, H + 0.08, hd + J - 0.04, 2 * hw + 0.14, 0.16, 0.14, oak);
  p.add(BOX, 0, top - 0.06, zc, 2 * hw + 0.14, 0.12, Du + 0.04, oak);
  for (let k = 0; k <= 20; k++) p.add(BOX, -hw + (k * 2 * hw) / 20, H - 0.02, hd + J / 2, 0.09, 0.09, J, oak);
  for (const s of [-1, 1]) p.add(BOX, s * hw, H - 0.22, hd + 0.17, 0.14, 0.14, 0.62, oak, MATTE, 0, 0, 0, -0.75);
  const cas = o.casements ?? [-2.9, 0, 2.9];
  for (let k = 0; k <= 26; k++) {
    const sx = -hw + 0.12 + (k * (2 * hw - 0.24)) / 26;
    if (cas.some(c => Math.abs(sx - c) < 0.66)) continue;
    p.add(BOX, sx, H + U / 2, hd + J + 0.01, 0.1, U - 0.2, 0.04, oak);
  }
  for (let k = 0; k <= 18; k++) {
    const sz = -hd + 0.12 + (k * (Du - 0.24)) / 18;
    p.add(BOX, gone * (hw + 0.06), H + U / 2, sz, 0.04, U - 0.2, 0.1, oak);
  }
  for (const c of cas) {
    p.add(BOX, c, H + 0.85, hd + J + 0.01, 1.1, 0.72, 0.05, K.pane, GLOW, 0, 1);
    for (const k of [-0.37, 0, 0.37]) p.add(BOX, c + k, H + 0.85, hd + J + 0.03, 0.05, 0.72, 0.03, oak);
    p.add(BOX, c, H + 0.45, hd + J + 0.04, 1.24, 0.08, 0.1, oak);
    p.add(BOX, c, H + 1.25, hd + J + 0.03, 1.24, 0.08, 0.06, oak);
    p.glow(c, H + 0.85, hd + J + 0.4, 1.1, K.warm, 0.45);
  }
  // The peg-tiled roof, its courses and moss on the slope the glen sees, and a dormer.
  const hb = (Du + 0.7) / 2, slope = Math.atan2(rise, hb), ridge = top - 0.05 + rise;
  p.add(ROOF, 0, top - 0.05, zc, Du + 0.7, rise, 2 * hw + 0.5, tile, STONE, 0, 0, HALF);
  p.add(ROOF, 0, top, zc, Du, rise * (Du / (Du + 0.7)) - 0.04, 2 * hw + 0.1, daub, MATTE, 0, 0, HALF);
  p.seg(-hw - 0.25, ridge, zc, hw + 0.25, ridge, zc, 0.16, shade(tile, 0.8));
  const cs = Math.cos(slope), sn = Math.sin(slope);
  for (let s = 0.3; s < hb / cs - 0.25; s += 0.3) p.add(BOX, 0, top - 0.05 + s * sn + 0.012 * cs, zc + hb - s * cs + 0.012 * sn, 2 * hw + 0.48, 0.025, 0.035, shade(tile, 0.78));
  for (const [mx, ms] of [[-3.1, 0.7], [2.6, 2.1], [3.6, 0.5]]) p.add(LUMP, mx, top - 0.05 + ms * sn, zc + hb - ms * cs, 0.5, 0.08, 0.32, K.sage, LEAF, 0, 0, 0, -slope);
  const dX = o.dormer ?? 1.75, ds = 1.4, dz = zc + hb - ds * cs, dy = top - 0.05 + ds * sn;
  p.add(BOX, dX, dy + 0.3, dz - 0.45, 1.3, 1.0, 1.5, daub);
  p.add(BOX, dX, dy + 0.32, dz + 0.31, 0.8, 0.6, 0.04, K.pane, GLOW, 0, 1);
  p.add(BOX, dX, dy + 0.32, dz + 0.33, 0.05, 0.6, 0.04, oak);
  for (const s of [-1, 1]) p.add(BOX, dX + s * 0.62, dy + 0.3, dz + 0.3, 0.08, 1.0, 0.06, oak);
  p.add(ROOF, dX, dy + 0.78, dz - 0.45, 1.6, 0.6, 1.7, tile, STONE);
  p.glow(dX, dy + 0.32, dz + 0.6, 0.9, K.warm, 0.4);
  // The chimney stack on the far gable: it stays to the ceiling, then goes with the roof.
  const cx = keep * (hw + 0.32), cz = o.hearth ?? -0.12;
  p.tag(0);
  p.add(BOX, cx, (H - drop) / 2, cz, 0.62, H + drop, 1.0, brick, STONE);
  p.tag(1);
  p.add(BOX, cx, (H + ridge + 1.0) / 2, cz, 0.62, ridge + 1.0 - H, 1.0, brick, STONE);
  p.add(BOX, cx, ridge + 1.02, cz, 0.72, 0.1, 1.1, shade(brick, 0.9), STONE);
  for (const pz of [-0.22, 0.22]) p.add(CYL, cx, ridge + 1.05, cz + pz, 0.26, 0.4, 0.26, K.pot);
  p.chimney(cx, ridge + 1.6, cz);
  p.tag(0);
  for (const [wx, w, y0, y1] of front) p.glow(wx, (y0 + y1) / 2, hd + 0.45, 1.3, K.warm, 0.5);
  p.lamp(dx, hd + 1.4, 5.5, 0.6);
  // Walls to walk into, with the door left clear.
  p.block(0, -hd, hw + 0.1, 0.12);
  p.block(gone * hw, 0, 0.12, hd + 0.1);
  p.block(keep * hw, 0, 0.12, hd + 0.1);
  p.block(cx, cz, 0.35, 0.55);
  for (const [a, b] of spans(-hw - 0.1, hw + 0.1, [[dx, dw]])) p.block((a + b) / 2, hd, (b - a) / 2, 0.12);
  p.room(0, 0, hw - 0.1, hd - 0.1, 0, 0.9);
  const ca = Math.cos(yaw), sa = Math.sin(yaw), at = (lx, lz) => [x + ca * lx + sa * lz, z - sa * lx + ca * lz];
  return { y, hw, hd, front: hd, dx, at, door: at(dx, hd + 0.75), keep: footprint(x, z, yaw, hw + 0.4, hd + 0.8), paved: true };
}
// A Georgian house the visitor can walk into: pale ashlar over a rusticated base, white six-over-six sashes, a
// pedimented portico, a balustrade and a slate roof. Door on local +z. Step inside and the upper floor, the roof,
// the front wall and the near gable melt down to their dado; the back wall and the far gable keep their panelling.
// o.back = windows on the back wall, by local x.
function georgian(p, x, z, yaw, o = {}) {
  const hw = 5.6, hd = 3.5, H = 3.4, U = 2.6, T = 0.24, B = 0.9, dw = 1.3, dh = 3.0, top = H + U;
  const ash = C("#ddd2bc"), rust = C("#c9bda4"), trim = C("#f3eee3"), dado = C("#5a3d28"), plaster = C("#556b55");
  const slate = C("#5d636b"), boards = C("#6a4a32"), coping = shade(ash, 1.04);
  const gone = Math.sin(yaw) > 0 ? -1 : 1, keep = -gone;
  p.frame(x, 0, z, yaw);
  let lo = Infinity, hi = -Infinity;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    p.world(a * hw, 0, b * hd, W3);
    const h = ground(W3[0], W3[2]);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  const y = hi + 0.08, drop = y - lo + 0.25;
  p.frame(x, y, z, yaw, 1, 3);
  p.add(BOX, 0, -drop / 2, 0, 2 * hw + T + 0.3, drop, 2 * hd + T + 0.3, shade(rust, 0.84), STONE);
  p.add(BOX, 0, -0.03, 0, 2 * hw - 0.1, 0.07, 2 * hd - 0.1, boards);
  for (let k = 1; k < Math.round((2 * hd) / 0.3); k++) p.add(BOX, 0, 0.007, -hd + k * 0.3, 2 * hw - 0.2, 0.004, 0.014, shade(boards, 0.72));
  // One wall, in a frame whose +z looks out; `outer` is the half length to its outside corners.
  const wall = (len, outer, holes, melt) => {
    const doors = holes.filter(h => h[2] < 0.1), wins = holes.filter(h => h[2] >= 0.1), inner = outer - T;
    for (const [a, b] of spans(-len / 2, len / 2, doors)) {
      p.add(BOX, (a + b) / 2, B / 2, 0, b - a, B, T + 0.06, rust, STONE);
      for (const ly of [0.3, 0.6]) p.add(BOX, (a + b) / 2, ly, T / 2 + 0.035, b - a, 0.035, 0.012, shade(rust, 0.76));
    }
    for (const [a, b] of spans(-inner, inner, doors)) {
      p.add(BOX, (a + b) / 2, B / 2, -T / 2 - 0.04, b - a, B, 0.04, dado);
      for (let px = a + 0.45; px < b - 0.3; px += 0.9) p.add(BOX, px + 0.0, 0.45, -T / 2 - 0.065, 0.62, 0.5, 0.012, shade(dado, 1.15));
      p.add(BOX, (a + b) / 2, B, -T / 2 - 0.06, b - a, 0.06, 0.08, shade(dado, 1.3));
      p.add(BOX, (a + b) / 2, 0.06, -T / 2 - 0.07, b - a, 0.12, 0.04, shade(dado, 0.8));
    }
    p.tag(melt ? 1 : 0);
    for (const [a, b] of spans(-len / 2, len / 2, holes)) p.add(BOX, (a + b) / 2, (B + H) / 2, 0, b - a, H - B, T, ash, STONE);
    for (const [hx, w, y0, y1] of holes) {
      if (y0 > B) p.add(BOX, hx, (B + y0) / 2, 0, w, y0 - B, T, ash, STONE);
      p.add(BOX, hx, (y1 + H) / 2, 0, w, H - y1, T, ash, STONE);
    }
    for (let cy = B + 0.42; cy < H - 0.1; cy += 0.42) {
      const cut = holes.filter(([, , y0, y1]) => cy > y0 - 0.12 && cy < y1 + 0.3);
      for (const [a, b] of spans(-outer, outer, cut)) p.add(BOX, (a + b) / 2, cy, T / 2 + 0.004, b - a, 0.022, 0.012, shade(ash, 0.85));
    }
    for (let k = 0, cy = B; cy < H - 0.1; k++, cy += 0.34) for (const s of [-1, 1]) {
      const qw = k % 2 ? 0.34 : 0.56;
      p.add(BOX, s * (outer - qw / 2), cy + 0.16, T / 2 + 0.02, qw, 0.3, 0.04, coping, STONE);
    }
    for (const [hx, w, y0, y1] of wins) {
      const hh = y1 - y0, mid = (y0 + y1) / 2;
      p.add(BOX, hx, mid, 0, w, hh, T + 0.02, K.pane, GLOW, 0, 1);
      for (const k of [-1, 1]) p.add(BOX, hx + (k * w) / 6, mid, 0, 0.035, hh, T + 0.05, trim);
      for (const k of [0.25, 0.75]) p.add(BOX, hx, y0 + hh * k, 0, w, 0.03, T + 0.05, trim);
      p.add(BOX, hx, mid, 0, w, 0.07, T + 0.07, trim);
      for (const s of [-1, 1]) p.add(BOX, hx + s * (w / 2 + 0.05), mid, T / 2 + 0.02, 0.1, hh + 0.2, 0.04, trim);
      p.add(BOX, hx, y1 + 0.05, T / 2 + 0.02, w + 0.2, 0.1, 0.04, trim);
      p.add(BOX, hx, y0 - 0.05, T / 2 + 0.06, w + 0.24, 0.08, 0.14, coping, STONE);
      p.add(BOX, hx, y1 + 0.2, T / 2 + 0.015, w + 0.42, 0.2, 0.03, shade(ash, 0.95), STONE);
      p.add(BOX, hx, y1 + 0.22, T / 2 + 0.035, 0.18, 0.28, 0.05, coping, STONE);
    }
    for (const [hx, w] of doors) {
      p.add(BOX, hx, 2.54, 0, w, 0.08, T + 0.05, trim);
      p.add(BOX, hx, 2.79, 0, w, 0.42, T + 0.02, K.pane, GLOW, 0, 1);
      for (let k = 0; k < 5; k++) { const a = (k / 4 - 0.5) * 2.2; p.seg(hx, 2.58, T / 2 + 0.015, hx + Math.sin(a) * 0.55, 2.58 + Math.min(Math.cos(a) * 0.55, 0.4), T / 2 + 0.015, 0.025, trim); }
      for (const s of [-1, 1]) p.add(BOX, hx + s * (w / 2 + 0.08), dh / 2, T / 2 + 0.03, 0.16, dh, 0.06, trim);
      p.add(BOX, hx, dh + 0.08, T / 2 + 0.05, w + 0.44, 0.16, 0.1, trim);
    }
    if (!melt) {
      for (const [a, b] of spans(-inner, inner, wins.map(([hx, w]) => [hx, w + 0.2]))) p.add(BOX, (a + b) / 2, (B + H) / 2, -T / 2 - 0.015, b - a, H - B, 0.02, plaster);
      for (const [hx, w, y0, y1] of wins) {
        for (const s of [-1, 1]) p.add(BOX, hx + s * (w / 2 + 0.06), (y0 + y1) / 2, -T / 2 - 0.03, 0.1, y1 - y0 + 0.16, 0.05, K.cream);
        p.add(BOX, hx, y1 + 0.05, -T / 2 - 0.03, w + 0.22, 0.1, 0.05, K.cream);
        p.add(BOX, hx, y0 - 0.02, -T / 2 - 0.06, w + 0.22, 0.05, 0.12, K.cream);
      }
      p.add(BOX, 0, H - 0.1, -T / 2 - 0.07, 2 * inner, 0.2, 0.14, K.cream);
      p.add(BOX, 0, H - 0.24, -T / 2 - 0.03, 2 * inner, 0.06, 0.06, K.cream);
    }
    p.tag(0);
  };
  const front = o.front ?? [-3.8, -1.9, 1.9, 3.8], wins = front.map(wx => [wx, 0.95, 0.95, 2.85]);
  p.push(0, 0, hd, 0); wall(2 * hw + T, hw + T / 2, [[0, dw, 0, dh], ...wins], true); p.pop();
  p.push(0, 0, -hd, PI); wall(2 * hw + T, hw + T / 2, (o.back ?? []).map(bx => [-bx, 0.95, 0.95, 2.85]), false); p.pop();
  p.push(gone * hw, 0, 0, gone * HALF); wall(2 * hd - T, hd + T / 2, [-1.5, 1.5].map(sz => [sz, 0.95, 0.95, 2.85]), true); p.pop();
  p.push(keep * hw, 0, 0, keep * HALF); wall(2 * hd - T, hd + T / 2, [], false); p.pop();
  // The portico: steps, four columns, an entablature and a pediment; the doors stand open into the hall.
  p.add(BOX, 0, -0.01 - (y - lo + 0.1) / 2, hd + 0.62, 3.6, y - lo + 0.1, 1.0, K.flag, STONE);
  p.add(BOX, 0, -0.17 - (y - lo) / 2, hd + 1.3, 3.2, y - lo + 0.1, 0.4, shade(K.flag, 0.94), STONE);
  p.tag(1);
  for (const s of [-1, 1]) {
    p.push(s * (dw / 2), 0, hd - 0.1, -s * 1.35);
    p.add(BOX, -s * (dw / 4), 1.25, 0, dw / 2 - 0.02, 2.5, 0.07, C("#1f2a26"));
    for (const py of [0.55, 1.35, 2.05]) p.add(BOX, -s * (dw / 4), py, 0.04, dw / 2 - 0.18, py > 2 ? 0.45 : 0.6, 0.02, C("#28362f"));
    p.add(BALL, -s * (dw / 2 - 0.1), 1.1, 0.06, 0.05, 0.05, 0.05, K.brass);
    p.pop();
  }
  const pz = hd + 0.62;
  for (const cx of [-1.45, -0.7, 0.7, 1.45]) {
    p.add(BOX, cx, 0.04, pz, 0.36, 0.08, 0.36, coping, STONE);
    p.add(CYL, cx, 0.08, pz, 0.27, 2.74, 0.27, trim, STONE);
    p.add(BOX, cx, 2.86, pz, 0.36, 0.1, 0.36, trim, STONE);
  }
  p.add(BOX, 0, 3.08, pz - 0.1, 3.4, 0.36, 1.2, trim, STONE);
  p.add(BOX, 0, 3.29, pz - 0.08, 3.56, 0.08, 1.3, coping, STONE);
  p.add(ROOF, 0, 3.33, pz - 0.1, 3.5, 0.62, 1.24, trim, STONE);
  p.add(ROOF, 0, 3.36, pz - 0.08, 3.66, 0.66, 1.1, slate, STONE);
  p.seg(0, 2.9, pz + 0.1, 0, 2.66, pz + 0.1, 0.02, K.iron);
  p.add(BOX, 0, 2.54, pz + 0.1, 0.16, 0.24, 0.16, K.warm, GLOW, 0, 1);
  p.add(CONE, 0, 2.66, pz + 0.1, 0.24, 0.1, 0.24, K.iron);
  // The upper floor, the band course, the cornice and the balustrade, and a slate roof between stone skews.
  p.add(BOX, 0, (H + top) / 2, 0, 2 * hw + T, U, 2 * hd + T, ash, STONE);
  p.add(BOX, 0, H, 0, 2 * hw + T + 0.1, 0.14, 2 * hd + T + 0.1, coping, STONE);
  p.add(BOX, 0, top, 0, 2 * hw + T + 0.3, 0.2, 2 * hd + T + 0.3, coping, STONE);
  const ups = [0, ...front], ex = hw + T / 2, ez = hd + T / 2;
  for (let cy = H + 0.46; cy < top - 0.1; cy += 0.42) {
    const band = cy > H + 0.4 && cy < H + 2.3;
    for (const [a, b] of spans(-ex, ex, band ? ups.map(wx => [wx, 1.3]) : [])) p.add(BOX, (a + b) / 2, cy, ez + 0.004, b - a, 0.022, 0.012, shade(ash, 0.85));
    for (const [a, b] of spans(-ez, ez, band ? [[-1.5, 1.3], [1.5, 1.3]] : [])) p.add(BOX, gone * (ex + 0.004), cy, (a + b) / 2, 0.012, 0.022, b - a, shade(ash, 0.85));
  }
  for (let k = 0, cy = H + 0.07; cy < top - 0.2; k++, cy += 0.34) {
    const qw = k % 2 ? 0.34 : 0.56;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      p.add(BOX, sx * (ex - qw / 2), cy + 0.16, sz * (ez + 0.02), qw, 0.3, 0.04, coping, STONE);
      p.add(BOX, sx * (ex + 0.02), cy + 0.16, sz * (ez - qw / 2), 0.04, 0.3, qw, coping, STONE);
    }
  }
  // An upper sash, in a frame whose +z looks out from the wall face.
  const upper = () => {
    p.add(BOX, 0, H + 1.3, 0, 0.95, 1.5, 0.08, K.pane, GLOW, 0, 1);
    for (const k of [-1, 1]) p.add(BOX, (k * 0.95) / 6, H + 1.3, 0.03, 0.035, 1.5, 0.04, trim);
    for (const k of [0.92, 1.3, 1.68]) p.add(BOX, 0, H + k, 0.03, 0.95, k === 1.3 ? 0.07 : 0.03, 0.04, trim);
    for (const s of [-1, 1]) p.add(BOX, s * 0.52, H + 1.3, 0.03, 0.1, 1.7, 0.05, trim);
    p.add(BOX, 0, H + 2.1, 0.03, 1.15, 0.1, 0.05, trim);
    p.add(BOX, 0, H + 2.24, 0.03, 1.3, 0.06, 0.09, coping, STONE);
    p.add(BOX, 0, H + 0.5, 0.06, 1.19, 0.08, 0.12, coping, STONE);
  };
  for (const wx of ups) { p.push(wx, 0, ez + 0.01, 0); upper(); p.pop(); }
  for (const sz of [-1.5, 1.5]) { p.push(gone * (ex + 0.01), 0, sz, gone * HALF); upper(); p.pop(); }
  for (let k = 0; k <= 48; k++) {
    const bx = -hw + (k * 2 * hw) / 48;
    p.add(CYL, bx, top + 0.1, hd + T / 2, 0.1, 0.4, 0.1, trim, STONE);
  }
  p.add(BOX, 0, top + 0.53, hd + T / 2, 2 * hw + 0.2, 0.08, 0.22, coping, STONE);
  for (const s of [-1, 1]) p.add(BOX, s * (hw + 0.05), top + 0.32, hd + T / 2, 0.3, 0.5, 0.3, coping, STONE);
  const rise = 1.35, ridge = top + 0.1 + rise;
  p.add(ROOF, 0, top + 0.1, 0, 2 * hd + T, rise, 2 * hw + T + 0.1, coping, STONE, 0, 0, HALF);
  p.add(ROOF, 0, top + 0.14, 0, 2 * hd + T + 0.2, rise + 0.06, 2 * hw + T - 0.3, slate, STONE, 0, 0, HALF);
  p.seg(-hw + 0.05, ridge + 0.04, 0, hw - 0.05, ridge + 0.04, 0, 0.14, shade(slate, 0.8));
  for (const s of [-1, 1]) {
    const cx = s * (hw - 0.3);
    p.add(BOX, cx, (top + ridge + 1.0) / 2, 0, 0.7, ridge + 1.0 - top, 1.7, ash, STONE);
    p.add(BOX, cx, ridge + 1.02, 0, 0.82, 0.12, 1.82, coping, STONE);
    for (const cz of [-0.5, 0, 0.5]) p.add(CYL, cx, ridge + 1.08, cz, 0.24, 0.42, 0.24, K.pot);
    if (s === keep) p.chimney(cx, ridge + 1.6, 0);
  }
  p.tag(0);
  for (const wx of front) p.glow(wx, 1.9, hd + 0.45, 1.3, K.warm, 0.45);
  p.glow(0, 2.5, pz + 0.1, 1.2, K.warm, 0.6);
  p.lamp(0, hd + 1.6, 6, 0.6);
  // Walls to walk into, with the door and the columns left clear.
  p.block(0, -hd, hw + 0.15, 0.15);
  p.block(gone * hw, 0, 0.15, hd + 0.15);
  p.block(keep * hw, 0, 0.15, hd + 0.15);
  for (const [a, b] of spans(-hw - 0.15, hw + 0.15, [[0, dw]])) p.block((a + b) / 2, hd, (b - a) / 2, 0.15);
  for (const cx of [-1.45, -0.7, 0.7, 1.45]) p.solid(cx, pz, 0.16);
  p.room(0, 0, hw - 0.1, hd - 0.1, 0, B);
  const ca = Math.cos(yaw), sa = Math.sin(yaw), at = (lx, lz) => [x + ca * lx + sa * lz, z - sa * lx + ca * lz];
  return { y, hw, hd, front: hd, dx: 0, at, door: at(0, hd + 1.6), keep: footprint(x, z, yaw, hw + 0.4, hd + 1.6), paved: true };
}
// A cob-and-thatch cottage the visitor can walk into: limewashed cob on a rubble plinth, small-paned casements
// under a deep wheat thatch with a block-cut ridge, an eyebrow dormer and a stack on the far gable. Door on
// local +z. Step inside and the thatch, the front wall and the near gable melt to the plinth; the back wall and
// the far gable stay, with whatever hangs on them.
// o.front / o.back = windows [x, w, y0, y1] by local x; o.side = windows on the near gable, by local z.
function thatched(p, x, z, yaw, o = {}) {
  const hw = o.hw ?? 4.6, hd = o.hd ?? 2.9, H = 2.5, T = 0.34, B = 0.55, a = 0.8, t = 0.45;
  const cob = o.walls ?? K.cream, rubble = C("#9a948a"), oak = C("#4a3526"), straw = o.thatch ?? K.thatch, fresh = shade(straw, 1.12);
  const gone = Math.sin(yaw) > 0 ? -1 : 1, keep = -gone, dx = o.dx ?? -0.5, dw = 1.0, dh = 1.95, e = hd + T / 2;
  p.frame(x, 0, z, yaw);
  let lo = Infinity, hi = -Infinity;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    p.world(i * hw, 0, j * hd, W3);
    const h = ground(W3[0], W3[2]);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  const y = hi + 0.08, drop = y - lo + 0.25;
  p.frame(x, y, z, yaw, 1, 3);
  p.add(BOX, 0, -drop / 2, 0, 2 * hw + T + 0.12, drop, 2 * e + 0.12, shade(rubble, 0.85), STONE);
  // A flagged floor, laid in courses.
  const flag = C("#b9b2a4"), R = rng(hash3(x | 0, z | 0, 5)), ix = hw - T / 2, iz = hd - T / 2;
  p.add(BOX, 0, -0.03, 0, 2 * ix, 0.07, 2 * iz, shade(flag, 0.6), STONE);
  for (let r = 0, fz = -iz; fz < iz - 0.05; r++, fz += 0.55) {
    const d = Math.min(0.55, iz - fz);
    for (let fx = -ix - (r % 2) * 0.35; fx < ix;) {
      const w = 0.55 + R() * 0.45, a0 = Math.max(fx, -ix), a1 = Math.min(fx + w, ix);
      if (a1 - a0 > 0.08) p.add(BOX, (a0 + a1) / 2, 0.005, fz + d / 2, a1 - a0 - 0.035, 0.02, d - 0.035, shade(flag, 0.9 + R() * 0.16), STONE);
      fx += w;
    }
  }
  p.add(BOX, dx, -0.06 - (y - lo) / 2, e + 0.25, dw + 0.4, y - lo + 0.1, 0.5, K.stone, STONE);
  // One wall, in a frame whose +z looks out. The rubble plinth stays; the cob above it melts with the lid.
  const wall = (len, holes, melt) => {
    const doors = holes.filter(h => h[2] < 0.1);
    for (const [a0, a1] of spans(-len / 2 - T / 2, len / 2 + T / 2, doors)) p.add(BOX, (a0 + a1) / 2, B / 2, 0, a1 - a0, B, T + 0.08, rubble, STONE);
    p.tag(melt ? 1 : 0);
    for (const [a0, a1] of spans(-len / 2, len / 2, holes)) p.add(BOX, (a0 + a1) / 2, (B + H) / 2, 0, a1 - a0, H - B, T, cob);
    for (const [hx, w, y0, y1] of holes) {
      if (y0 > B) p.add(BOX, hx, (B + y0) / 2, 0, w, y0 - B, T, cob);
      p.add(BOX, hx, (y1 + H) / 2, 0, w, H - y1, T, cob);
      p.add(BOX, hx, y1 + 0.07, 0.02, w + 0.4, 0.14, T + 0.04, oak);
      if (y0 < 0.1) {
        for (const s of [-1, 1]) p.add(BOX, hx + s * (w / 2 + 0.03), y1 / 2, 0, 0.08, y1, T + 0.03, oak);
        continue;
      }
      const hh = y1 - y0, n = Math.max(2, Math.round(w / 0.3)), fz = T / 2 - 0.08;
      p.add(BOX, hx, (y0 + y1) / 2, fz - 0.02, w, hh, 0.04, K.pane, GLOW, 0, 1);
      for (let k = 1; k < n; k++) p.add(BOX, hx - w / 2 + (k * w) / n, (y0 + y1) / 2, fz, 0.035, hh, 0.03, K.white);
      for (const k of [1 / 3, 2 / 3]) p.add(BOX, hx, y0 + hh * k, fz, w, 0.035, 0.03, K.white);
      for (const s of [-1, 1]) p.add(BOX, hx + s * (w / 2 - 0.03), (y0 + y1) / 2, fz, 0.06, hh, 0.04, K.white);
      p.add(BOX, hx, y1 - 0.03, fz, w, 0.06, 0.04, K.white);
      p.add(BOX, hx, y0 - 0.04, T / 2 + 0.04, w + 0.24, 0.08, 0.2, K.white);
      p.add(BOX, hx, y0 + 0.012, -0.04, w, 0.025, T - 0.1, K.white);
    }
    p.tag(0);
  };
  const front = o.front ?? [], back = o.back ?? [], side = o.side ?? [];
  p.push(0, 0, hd, 0); wall(2 * hw, [[dx, dw, 0, dh], ...front], true); p.pop();
  p.push(0, 0, -hd, PI); wall(2 * hw, back.map(([bx, ...r]) => [-bx, ...r]), false); p.pop();
  p.push(gone * hw, 0, 0, gone * HALF); wall(2 * hd, side.map(([sz, ...r]) => [-gone * sz, ...r]), true); p.pop();
  p.push(keep * hw, 0, 0, keep * HALF); wall(2 * hd, [], false); p.pop();
  // Cob has no sharp corners.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { p.tag(sz > 0 ? 1 : 0); p.add(CYL, sx * hw, B, sz * hd, 0.52, H - B, 0.52, cob); }
  // The plank door stands open into the room under the sweep of the thatch, a climbing rose round it.
  p.tag(1);
  const paint = o.door ?? K.sage;
  p.push(dx + dw / 2 - 0.02, 0, hd - T / 2 + 0.05, -1.3);
  p.add(BOX, -dw / 2, dh / 2, 0, dw - 0.04, dh - 0.03, 0.06, paint);
  for (let k = 1; k < 5; k++) p.add(BOX, -dw / 2 + (k - 2.5) * 0.19, dh / 2, 0.032, 0.012, dh - 0.06, 0.006, shade(paint, 0.8));
  for (const ly of [0.35, dh - 0.35]) p.add(BOX, -dw / 2, ly, -0.045, dw - 0.12, 0.12, 0.03, shade(paint, 0.9));
  p.add(TORUS, -dw + 0.14, 1.0, 0.05, 0.1, 0.1, 0.2, K.iron);
  p.pop();
  const roses = [C("#d9607a"), C("#f2a7c6"), C("#c8384e")];
  [[-0.78, 0.3], [-0.82, 0.8], [-0.78, 1.3], [-0.72, 1.8], [-0.5, 2.3], [0.5, 2.3], [0.74, 1.9], [0.8, 1.45]].forEach(([rx, ry], k) => {
    p.add(LUMP, dx + rx, ry, e + 0.07, 0.27, 0.26, 0.11, LEAVES[k % 4], LEAF, 0.1);
    for (let j = 0; j < 2; j++) p.add(BALL, dx + rx + (j - 0.5) * 0.2, ry + 0.08 - j * 0.12, e + 0.15, 0.055, 0.055, 0.045, roses[(k + j) % 3], PUFF, 0.1);
  });
  // The thatch: two thick slabs over cob gables, rolled at the eaves and verges, a lighter ridge cut in
  // scallops and pinned with hazel liggers, an eyebrow over the dormer and a straw pheasant on top.
  const cs = Math.cos(a), sn = Math.sin(a), ta = sn / cs, hb = e + 0.32, y0 = H + e * ta, top = y0 + t / cs;
  const Lx = 2 * hw + T + 0.7, at2 = (s, u, n) => [y0 - u * sn + n * cs, s * (u * cs + n * sn)];
  p.add(ROOF, 0, H, 0, 2 * e, e * ta, 2 * hw + T, cob, MATTE, 0, 0, HALF);
  for (const s of [-1, 1]) {
    const u1 = hb / cs, [cy, cz] = at2(s, (u1 - t) / 2, t / 2);
    p.add(BOX, 0, cy, cz, Lx, t, u1 + t, straw, WOOL, 0, 0, 0, s * a);
    // Older straw weathers darker towards the eaves.
    const [wy, wz] = at2(s, u1 - 0.7, t + 0.012);
    p.add(BOX, 0, wy, wz, Lx - 0.04, 0.02, 1.4, shade(straw, 0.86), WOOL, 0, 0, 0, s * a);
    const [ey, ez] = at2(s, u1, t / 2), [ry, rz] = at2(s, 0, t / 2);
    for (const d of [-1, 1]) {
      p.seg(0, ey, ez, d * Lx / 2, ey, ez, t + 0.06, straw, WOOL);
      p.seg(d * (Lx / 2 - 0.1), ry, rz, d * (Lx / 2 - 0.1), ey, ez, t + 0.04, straw, WOOL);
    }
    const r1 = 1.05, [by, bz] = at2(s, (r1 - t) / 2, t + 0.05);
    p.add(BOX, 0, by, bz, Lx - 0.5, 0.14, r1 + t, fresh, WOOL, 0, 0, 0, s * a);
    const n = Math.floor((Lx - 0.8) / 0.6);
    for (let k = 0; k <= n; k++) {
      const sx = -(Lx - 0.8) / 2 + (k * (Lx - 0.8)) / n, [qy, qz] = at2(s, r1 - 0.12, t + 0.03), [wy, wz] = at2(s, r1 + 0.32, t + 0.03);
      p.seg(sx, qy, qz, sx, wy, wz, 0.56, fresh, WOOL, 0, CONE);
    }
    const lig = shade(straw, 0.55), [ly0, lz0] = at2(s, 0.2, t + 0.13), [ly1, lz1] = at2(s, 0.8, t + 0.13);
    for (const d of [-1, 1]) for (const [ly, lz] of [[ly0, lz0], [ly1, lz1]]) p.seg(0, ly, lz, d * (Lx / 2 - 0.3), ly, lz, 0.035, lig);
    for (let k = 0, sx = -(Lx / 2 - 0.3); sx < Lx / 2 - 0.6; k++, sx += 0.3) {
      const [ay, az] = k % 2 ? [ly1, lz1] : [ly0, lz0], [cy2, cz2] = k % 2 ? [ly0, lz0] : [ly1, lz1];
      p.seg(sx, ay, az, sx + 0.3, cy2, cz2, 0.03, lig);
    }
  }
  for (const d of [-1, 1]) p.seg(0, top - 0.1, 0, d * (Lx / 2 - 0.05), top - 0.1, 0, 0.62, fresh, WOOL);
  p.push(gone * (hw - 1.3), top + 0.18, 0, 0);
  p.add(BALL, 0, 0.12, 0, 0.3, 0.16, 0.14, fresh, WOOL);
  p.seg(0.2, 0.16, 0, 0.3, 0.36, 0, 0.09, fresh, WOOL);
  p.add(BALL, 0.32, 0.4, 0, 0.08, 0.075, 0.07, fresh, WOOL);
  p.seg(0.38, 0.41, 0, 0.47, 0.38, 0, 0.035, fresh, MATTE, 0, CONE);
  p.seg(-0.22, 0.14, 0, -0.85, 0.34, 0, 0.11, fresh, WOOL, 0, CONE);
  p.pop();
  const dX = o.dormer ?? 2.0, ys = H + 1.2, zs = (top - ys) / ta;
  p.add(BOX, dX, ys + 0.24, zs - 0.24, 0.84, 0.54, 0.48, shade(straw, 0.45));
  p.add(BOX, dX, ys + 0.24, zs + 0.02, 0.74, 0.46, 0.04, K.pane, GLOW, 0, 1);
  p.add(BOX, dX, ys + 0.24, zs + 0.045, 0.035, 0.46, 0.02, K.white);
  p.add(BOX, dX, ys + 0.24, zs + 0.045, 0.74, 0.035, 0.02, K.white);
  p.add(BALL, dX, ys + 0.62, zs - 0.36, 0.72, 0.36, 0.42, straw, WOOL);
  for (const s of [-1, 1]) p.add(LUMP, dX + s * 0.5, ys + 0.18, zs - 0.16, 0.28, 0.27, 0.3, straw, WOOL);
  // The chimney on the far gable: it stays to the eaves, then goes with the thatch.
  const cx = keep * (hw + T / 2 + 0.12), cz = o.hearth ?? 0, ch = top + 0.85;
  p.tag(0);
  p.add(BOX, cx, (H - drop) / 2, cz, 0.72, H + drop, 1.25, rubble, STONE);
  p.tag(1);
  p.add(BOX, cx, (H + ch) / 2, cz, 0.62, ch - H, 0.95, rubble, STONE);
  p.add(BOX, cx, ch + 0.04, cz, 0.74, 0.1, 1.07, shade(rubble, 0.9), STONE);
  for (const pz of [-0.22, 0.22]) p.add(CYL, cx, ch + 0.08, cz + pz, 0.24, 0.42, 0.24, K.pot);
  p.chimney(cx, ch + 0.7, cz);
  p.tag(0);
  // A lantern by the door and lamplight in the casements.
  const lx = dx - dw / 2 - 0.45;
  p.seg(lx, 1.95, e, lx, 1.95, e + 0.22, 0.035, K.iron);
  p.add(BOX, lx, 1.83, e + 0.24, 0.15, 0.2, 0.15, K.warm, GLOW, 0, 1);
  p.add(CONE, lx, 1.94, e + 0.24, 0.22, 0.1, 0.22, K.iron);
  p.glow(lx, 1.83, e + 0.32, 0.8, K.warm, 0.7);
  for (const [wx, w, y0w, y1w] of front) p.glow(wx, (y0w + y1w) / 2, e + 0.35, 1.2, K.warm, 0.5);
  for (const [sz, w, y0w, y1w] of side) p.glow(gone * (hw + T / 2 + 0.35), (y0w + y1w) / 2, sz, 1.1, K.warm, 0.45);
  p.glow(dX, ys + 0.24, zs + 0.35, 0.8, K.warm, 0.4);
  p.lamp(dx, e + 1.2, 5.5, 0.6);
  // Walls to walk into, with the door left clear.
  const th = T / 2 + 0.02;
  p.block(0, -hd, hw + 0.2, th);
  p.block(gone * hw, 0, th, hd + 0.2);
  p.block(keep * hw, 0, th, hd + 0.2);
  p.block(cx, cz, 0.38, 0.65);
  for (const [a0, a1] of spans(-hw - 0.2, hw + 0.2, [[dx, dw]])) p.block((a0 + a1) / 2, hd, (a1 - a0) / 2, th);
  p.room(0, 0, hw - 0.1, hd - 0.02, 0, B);
  const ca = Math.cos(yaw), sa = Math.sin(yaw), at = (lx2, lz) => [x + ca * lx2 + sa * lz, z - sa * lx2 + ca * lz];
  return { y, hw, hd, H, top, front: e, dx, at, door: at(dx, hd + 0.9), keep: footprint(x, z, yaw, hw + 0.9, hd + 1.0), paved: o.paved ?? false };
}
// A Lakeland cottage made over as a studio: grey-green rubble with white margins round small-paned sashes, a roof of
// Honister slate with a north light let into it, round chimneys capped with leaning slates and a porch of slate slabs.
// Door on local +z. Inside it is limewashed and boarded; step in and the walls nearer the eye go with the roof.
function lakeland(p, x, z, yaw, o = {}) {
  const hw = o.hw ?? 4.8, hd = o.hd ?? 3.0, H = 2.7, T = 0.42, B = 0.55, a = o.pitch ?? 0.68, t = 0.16;
  const rubble = o.walls ?? C("#8a8d82"), roofC = o.roof ?? C("#56635f"), slab = o.slab ?? C("#5d6660"), lime = o.inner ?? C("#f1ede2"), R = rng(hash3(x | 0, z | 0, 7));
  const quoin = o.quoin ?? shade(rubble, 1.16), hood = o.porch === "hood", arch = o.porch === "arch";
  const gone = Math.sin(yaw) > 0 ? -1 : 1, keep = -gone, dx = o.dx ?? -0.6, dw = o.dw ?? 1.0, dh = o.dh ?? 1.95, e = hd + T / 2;
  p.frame(x, 0, z, yaw);
  let lo = Infinity, hi = -Infinity;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1.5; j += j < 1 ? 1 : 0.5) {
    p.world(i * hw, 0, j * hd, W3);
    const h = ground(W3[0], W3[2]);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  const y = hi + 0.08, drop = y - lo + 0.25;
  p.frame(x, y, z, yaw, 1, 3);
  p.add(BOX, 0, -drop / 2, 0, 2 * hw + T + 0.12, drop, 2 * e + 0.12, shade(rubble, 0.8), STONE);
  // Oak boards, end to end along the room; or red quarry tiles, for a kitchen.
  const board = C("#b48c5e"), ix = hw - T / 2, iz = hd - T / 2;
  if (o.floor === "quarry") {
    const red = C("#a4503a");
    p.add(BOX, 0, -0.03, 0, 2 * ix, 0.07, 2 * iz, red);
    for (let fx = -ix + 0.3; fx < ix - 0.05; fx += 0.3) p.add(BOX, fx, 0.007, 0, 0.014, 0.004, 2 * iz, C("#7e5a48"));
    for (let fz = -iz + 0.3; fz < iz - 0.05; fz += 0.3) p.add(BOX, 0, 0.007, fz, 2 * ix, 0.004, 0.014, C("#7e5a48"));
    for (let k = 0; k < 40; k++) p.add(BOX, -ix + 0.15 + ((R() * (2 * ix / 0.3)) | 0) * 0.3, 0.006, -iz + 0.15 + ((R() * (2 * iz / 0.3)) | 0) * 0.3, 0.28, 0.004, 0.28, shade(red, R() < 0.5 ? 0.86 : 1.1));
  } else if (o.floor === "flag") {
    // Big worn Caithness flags, laid in rows of uneven lengths over a dark bed.
    const flag = C("#8d8f8a");
    p.add(BOX, 0, -0.03, 0, 2 * ix, 0.07, 2 * iz, shade(flag, 0.55), STONE);
    for (let fz = -iz; fz < iz - 0.05;) {
      const d = Math.min(0.55 + R() * 0.3, iz - fz);
      for (let fx = -ix; fx < ix - 0.05;) {
        const w = Math.min(0.6 + R() * 0.55, ix - fx);
        p.add(BOX, fx + w / 2, 0.006, fz + d / 2, w - 0.035, 0.02, d - 0.035, shade(flag, 0.82 + R() * 0.26), STONE);
        fx += w;
      }
      fz += d;
    }
  } else {
  p.add(BOX, 0, -0.03, 0, 2 * ix, 0.07, 2 * iz, shade(board, 0.5));
  for (let r = 0, fz = -iz; fz < iz - 0.04; r++, fz += 0.26) {
    const d = Math.min(0.26, iz - fz);
    for (let fx = -ix - (r % 3) * 0.7; fx < ix;) {
      const w = 1.5 + R() * 1.3, a0 = Math.max(fx, -ix), a1 = Math.min(fx + w, ix);
      if (a1 - a0 > 0.1) p.add(BOX, (a0 + a1) / 2, 0.005, fz + d / 2, a1 - a0 - 0.02, 0.02, d - 0.022, shade(board, 0.86 + R() * 0.2));
      fx += w;
    }
  }
  }
  // The porch floor is one great slab, a step down to the path.
  p.add(BOX, dx, -drop / 2, e + 0.6, dw + 0.9, drop, 1.2, shade(slab, 0.9), STONE);
  p.add(BOX, dx, -0.2 - (y - lo) / 2, e + 1.35, dw + 0.5, y - lo + 0.1, 0.5, slab, STONE);
  // One wall, in a frame whose +z looks out: stone outside, limewash within. The plinth stays; above it the wall melts with the lid.
  const wall = (len, holes, melt) => {
    const doors = holes.filter(h => h[2] < 0.1);
    for (const [a0, a1] of spans(-len / 2 - T / 2, len / 2 + T / 2, doors)) p.add(BOX, (a0 + a1) / 2, B / 2, 0, a1 - a0, B, T + 0.08, shade(rubble, 0.82), STONE);
    p.tag(melt ? 1 : 0);
    const part = (cx, cy, w, h) => {
      p.add(BOX, cx, cy, 0, w, h, T, rubble, STONE);
      p.add(BOX, cx, cy, -T / 2 - 0.012, w, h, 0.024, lime);
    };
    for (const [a0, a1] of spans(-len / 2, len / 2, holes)) part((a0 + a1) / 2, (B + H) / 2, a1 - a0, H - B);
    for (const [hx, w, y0, y1] of holes) {
      if (y0 > B) part(hx, (B + y0) / 2, w, y0 - B);
      part(hx, (y1 + H) / 2, w, H - y1);
    }
    // Rubble laid in rough courses, a few stones standing proud, lighter or darker than the rest. Brick goes in
    // tighter courses of even bricks, a scatter of them a shade off.
    const cH = o.brick ? 0.15 : 0.24;
    if (!o.harl) {
      for (let cy = B + 0.03, k = 0; cy < H - 0.2; cy += cH, k++) {
        const over = holes.filter(([, , y0, y1]) => cy + cH - 0.02 > y0 - 0.1 && cy < y1 + 0.2).map(([hx, w]) => [hx, w + (o.brick ? 0.32 : 0.42)]);
        for (const [a0, a1] of spans(-len / 2 + 0.12, len / 2 - 0.12, over)) {
          for (let sx = a0 + (k % 2) * (o.brick ? 0.12 : 0.2); sx < a1 - 0.24;) {
            const sw = o.brick ? 0.245 : 0.26 + R() * 0.3;
            if (o.brick) { if (R() < 0.22) p.add(BOX, sx + sw / 2, cy + 0.07, T / 2 + 0.008, 0.23, 0.065, 0.03, shade(rubble, 0.8 + R() * 0.35), STONE); }
            else if (R() < 0.34 && sx + sw < a1) p.add(BOX, sx + sw / 2, cy + 0.1, T / 2 + 0.012, sw - 0.05, 0.16 + R() * 0.05, 0.05, shade(rubble, R() < 0.5 ? 0.78 + R() * 0.08 : 1.1 + R() * 0.12), STONE);
            sx += sw;
          }
        }
      }
    }
    for (const [hx, w, y0, y1] of holes) {
      // An arched doorway has its own dressings.
      if (arch && y0 < 0.1) continue;
      // Painted margins round every opening, as the dales do it; or a plain dressed lintel over brick.
      if (o.margin) {
        p.add(BOX, hx, y1 + 0.1, T / 2 + 0.02, w + 0.3, 0.2, 0.05, o.margin, STONE);
        if (o.harl) for (const s of [-1, 1]) p.add(BOX, hx + s * (w / 2 + 0.08), (Math.max(y0, B) + y1) / 2, T / 2 + 0.02, 0.16, y1 - Math.max(y0, B), 0.05, o.margin, STONE);
      }
      else {
        p.add(BOX, hx, y1 + 0.09, T / 2 + 0.014, w + 0.36, 0.18, 0.03, K.white);
        for (const s of [-1, 1]) p.add(BOX, hx + s * (w / 2 + 0.09), (Math.max(y0, B) + y1) / 2, T / 2 + 0.014, 0.18, y1 - Math.max(y0, B), 0.03, K.white);
      }
      if (y0 < 0.1) continue;
      const hh = y1 - y0, n = Math.max(2, Math.round(w / 0.34)), fz = T / 2 - 0.1;
      p.add(BOX, hx, y0 - 0.05, T / 2 + 0.06, w + 0.4, 0.09, 0.18, o.margin ?? slab, STONE);
      p.add(BOX, hx, (y0 + y1) / 2, fz - 0.02, w, hh, 0.04, K.pane, GLOW, 0, 1);
      for (let k = 1; k < n; k++) p.add(BOX, hx - w / 2 + (k * w) / n, (y0 + y1) / 2, fz, 0.03, hh, 0.03, K.white);
      for (const k of [1 / 4, 3 / 4]) p.add(BOX, hx, y0 + hh * k, fz, w, 0.03, 0.03, K.white);
      p.add(BOX, hx, y0 + hh / 2, fz + 0.01, w, 0.06, 0.05, K.white);
      for (const s of [-1, 1]) p.add(BOX, hx + s * (w / 2 - 0.03), (y0 + y1) / 2, fz, 0.06, hh, 0.04, K.white);
      p.add(BOX, hx, y1 - 0.03, fz, w, 0.06, 0.04, K.white);
      p.add(BOX, hx, y0 + 0.012, -0.04, w, 0.025, T - 0.1, K.white);
    }
    p.tag(0);
  };
  const front = o.front ?? [], back = o.back ?? [], side = o.side ?? [];
  p.push(0, 0, hd, 0); wall(2 * hw, [[dx, dw, 0, dh], ...front], true); p.pop();
  p.push(0, 0, -hd, PI); wall(2 * hw, back.map(([bx, ...r]) => [-bx, ...r]), false); p.pop();
  p.push(gone * hw, 0, 0, gone * HALF); wall(2 * hd, side.map(([sz, ...r]) => [-gone * sz, ...r]), true); p.pop();
  p.push(keep * hw, 0, 0, keep * HALF); wall(2 * hd, [], false); p.pop();
  // Quoins: big dressed stones at the corners, long and short in turn.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.tag(sz > 0 || sx === gone ? 1 : 0);
    p.add(BOX, sx * hw, (B + H) / 2, sz * hd, T, H - B, T, rubble, STONE);
    for (let k = 0, qy = B; qy < H - 0.1; k++, qy += 0.3) {
      const lx = k % 2 ? 0.26 : 0.48, lz = k % 2 ? 0.48 : 0.26;
      p.add(BOX, sx * (hw + T / 2 - lx / 2 + 0.02), qy + 0.14, sz * (hd + T / 2 - lz / 2 + 0.02), lx, 0.26, lz, quoin, STONE);
    }
  }
  // The plank door stands open into the room; a wide arched doorway has two leaves folded back.
  p.tag(1);
  const paint = o.door ?? K.sage;
  for (const side of arch ? [1, -1] : [1]) {
    const lw = arch ? dw / 2 : dw;
    p.push(dx + side * (dw / 2 - 0.02), 0, hd - T / 2 + 0.05, -1.3 * side);
    p.add(BOX, -side * lw / 2, dh / 2, 0, lw - 0.04, dh - 0.03, 0.06, paint);
    for (let k = 1; k < (arch ? 4 : 5); k++) p.add(BOX, -side * (lw / 2 + (k - (arch ? 2 : 2.5)) * 0.19), dh / 2, 0.032, 0.012, dh - 0.06, 0.006, shade(paint, 0.8));
    for (const ly of [0.35, dh - 0.35]) p.add(BOX, -side * lw / 2, ly, -0.045, lw - 0.12, 0.12, 0.03, arch ? K.iron : shade(paint, 0.9));
    p.add(TORUS, -side * (lw - 0.14), 1.0, 0.05, 0.1, 0.1, 0.2, K.iron);
    p.pop();
  }
  // The porch: two upright slabs and a little pitched slate roof, ivy climbing it. Or, on brick, a painted
  // hood over the door on two brackets, and a lantern beside it.
  if (hood) {
    p.tag(1);
    p.push(dx, 2.22, e + 0.32, 0, 0.32);
    p.add(BOX, 0, 0, 0, dw + 0.55, 0.06, 0.7, roofC, STONE);
    p.add(BOX, 0, -0.06, 0.33, dw + 0.6, 0.08, 0.05, K.white);
    p.pop();
    for (const s of [-1, 1]) {
      p.seg(dx + s * (dw / 2 + 0.16), 1.82, e + 0.04, dx + s * (dw / 2 + 0.16), 2.2, e + 0.6, 0.06, K.white);
      p.add(BOX, dx + s * (dw / 2 + 0.16), 2.06, e + 0.1, 0.06, 0.32, 0.08, K.white);
    }
    p.add(BOX, dx, 2.0, e + 0.03, dw + 0.12, 0.08, 0.06, o.door ?? K.sage);
    p.tag(2);
    p.add(BOX, dx + dw / 2 + 0.36, 1.68, e + 0.12, 0.13, 0.18, 0.13, K.warm, GLOW, 0, 1);
    p.add(CONE, dx + dw / 2 + 0.36, 1.77, e + 0.12, 0.2, 0.08, 0.2, K.iron);
    p.add(BOX, dx + dw / 2 + 0.36, 1.6, e + 0.04, 0.04, 0.04, 0.12, K.iron);
  } else if (arch) {
    // Dressed jambs, long and short, under a segmental arch of voussoirs round an iron fanlight.
    const a2 = dw / 2, rise = o.rise ?? 0.4, Rr = (a2 * a2 + rise * rise) / (2 * rise), cy = dh + rise - Rr, ph0 = Math.atan2(Rr - rise, a2), mg = o.margin ?? quoin, fz = e + 0.025;
    p.tag(1);
    for (let k = 0, jy = 0; jy < dh - 0.05; k++, jy += 0.33) for (const s of [-1, 1]) {
      const jw = k % 2 ? 0.2 : 0.34, jh = Math.min(0.31, dh - jy);
      p.add(BOX, dx + s * (a2 + jw / 2), jy + jh / 2, fz, jw, jh, 0.07, shade(mg, 0.94 + ((k * 3 + s) & 3) * 0.04), STONE);
    }
    for (let k = 0; k < 4; k++) {
      const y0 = dh + (k * rise) / 4, y1 = dh + ((k + 1) * rise) / 4, ym = (y0 + y1) / 2, hwid = Math.sqrt(Math.max(Rr * Rr - (ym - cy) ** 2, 0));
      p.add(BOX, dx, ym, fz - 0.01, 2 * hwid, y1 - y0 + 0.01, 0.03, K.pane, GLOW, 0, 1);
    }
    const b = Rr - rise;
    for (let k = 1; k < 6; k++) {
      const ph = (k * PI) / 6, sp = Math.sin(ph), len = -b * sp + Math.sqrt(b * b * sp * sp + Rr * Rr - b * b);
      p.add(BOX, dx + Math.cos(ph) * len / 2, dh + sp * len / 2, fz + 0.01, 0.03, len, 0.03, K.iron, MATTE, 0, 0, 0, 0, ph - HALF);
    }
    p.add(BOX, dx, dh + 0.02, fz + 0.01, dw, 0.06, 0.04, K.iron);
    const nv = 9, span = PI - 2 * ph0 + 0.16;
    for (let k = 0; k < nv; k++) {
      const ph = ph0 - 0.08 + ((k + 0.5) * span) / nv, key = k === (nv - 1) / 2, rl = key ? 0.36 : 0.26, rm = Rr + rl / 2 + 0.01;
      p.add(BOX, dx + Math.cos(ph) * rm, cy + Math.sin(ph) * rm, fz + (key ? 0.02 : 0), (span * (Rr + 0.13)) / nv - 0.025, rl, key ? 0.11 : 0.08, shade(mg, 0.92 + (k % 3) * 0.06), STONE, 0, 0, 0, 0, ph - HALF);
    }
    // A lantern on an iron bracket beside the door.
    p.tag(2);
    const lx = dx + a2 + 0.55;
    p.seg(lx, 1.95, e, lx, 1.95, e + 0.32, 0.04, K.iron);
    p.add(BOX, lx, 1.7, e + 0.32, 0.14, 0.2, 0.14, K.warm, GLOW, 0, 1);
    p.add(CONE, lx, 1.8, e + 0.32, 0.22, 0.1, 0.22, K.iron);
    p.seg(lx, 1.85, e + 0.32, lx, 1.95, e + 0.32, 0.025, K.iron);
  } else {
    p.tag(2);
    for (const s of [-1, 1]) p.add(BOX, dx + s * (dw / 2 + 0.34), 1.05, e + 0.55, 0.13, 2.1, 1.1, shade(slab, s > 0 ? 1.04 : 0.94), STONE);
    p.tag(1);
    p.add(ROOF, dx, 2.1, e + 0.6, dw + 1.05, 0.55, 1.3, roofC, STONE);
    p.add(BOX, dx, 2.62, e + 0.6, 0.12, 0.12, 1.34, shade(roofC, 0.7), STONE, 0, 0, 0, PI / 4);
    p.add(BOX, dx, 1.98, e + 0.95, 0.13, 0.18, 0.13, K.warm, GLOW, 0, 1);
    p.add(CONE, dx, 2.07, e + 0.95, 0.2, 0.08, 0.2, K.iron);
    p.seg(dx, 2.12, e + 0.95, dx, 2.3, e + 0.95, 0.025, K.iron);
  }
  const ivy = [C("#3f6b3a"), C("#4f7a32"), C("#466f36"), C("#355e33")];
  if (o.ivy !== false) [[-4.55, 0.5], [-4.62, 1.05], [-4.5, 1.6], [-4.58, 2.15], [-4.25, 2.55], [-3.6, 2.62], [-2.9, 2.64], [-2.2, 2.56], [-4.2, 0.85], [-1.62, 2.4], [-1.66, 1.75]].forEach(([vx, vy], k) =>
    p.add(LUMP, vx, vy, e + 0.07, 0.36, 0.36, 0.13, ivy[k % 4], LEAF, 0.08));
  if (o.ivy !== false) [[0.84, 0.5, 1.16], [0.86, 1.1, 1.16], [0.82, 1.7, 1.16], [0.72, 2.2, 1.18], [-0.84, 1.85, 1.16], [-0.72, 2.22, 1.18], [0.3, 2.36, 1.3]].forEach(([vx, vy, vz], k) =>
    p.add(LUMP, dx + vx, vy, e + vz, 0.24, 0.26, 0.11, ivy[(k + 1) % 4], LEAF, 0.08));
  p.tag(0);
  if (o.ivy !== false) for (const [vz, vy] of [[-2.5, 0.6], [-2.6, 1.3], [-2.2, 2.0], [-1.6, 2.6], [-0.9, 3.1], [-2.7, 2.4], [-1.9, 1.0]]) p.add(LUMP, keep * (hw + T / 2 + 0.07), vy, vz, 0.13, 0.38, 0.4, ivy[(vy * 7 | 0) % 4], LEAF, 0.08);
  // The roof: slate slabs over stone gables, laid in courses that narrow towards a dark ridge.
  const cs = Math.cos(a), sn = Math.sin(a), ta = sn / cs, hb = e + 0.3, y0 = H + e * ta, top = y0 + t / cs;
  const Lx = 2 * hw + T + 0.36, at2 = (s, u, n) => [y0 - u * sn + n * cs, s * (u * cs + n * sn)];
  p.tag(1);
  p.add(ROOF, 0, H, 0, 2 * e, e * ta, 2 * hw + T, rubble, STONE, 0, 0, HALF);
  const u1 = hb / cs;
  for (const s of [-1, 1]) {
    const [cy, cz] = at2(s, (u1 - t) / 2, t / 2);
    p.add(BOX, 0, cy, cz, Lx, t, u1 + t, roofC, STONE, 0, 0, 0, s * a);
    for (let u = 0.28; u < u1 - 0.06; u += 0.17 + 0.13 * (u / u1)) {
      const [ly, lz] = at2(s, u, t + 0.004);
      p.add(BOX, 0, ly, lz, Lx - 0.02, 0.012, 0.03, shade(roofC, 0.74), STONE, 0, 0, 0, s * a);
    }
    for (let k = 0; k < 28; k++) {
      const u = 0.3 + R() * (u1 - 0.5), [ly, lz] = at2(s, u, t + 0.006);
      p.add(BOX, (R() - 0.5) * (Lx - 0.6), ly, lz, 0.28 + R() * 0.3, 0.012, 0.16, shade(roofC, R() < 0.5 ? 0.86 : 1.13), STONE, 0, 0, 0, s * a);
    }
    const [ey, ez] = at2(s, u1, t / 2), [ry, rz] = at2(s, 0, t / 2), [gy, gz] = at2(s, u1 - 0.02, -0.06);
    for (const d of [-1, 1]) p.seg(d * (Lx / 2), ry, rz, d * (Lx / 2), ey, ez, t + 0.05, shade(roofC, 0.82), STONE);
    p.seg(-Lx / 2, gy, gz + s * 0.06, Lx / 2, gy, gz + s * 0.06, 0.12, K.iron);
  }
  p.add(BOX, 0, top - 0.03, 0, Lx + 0.04, 0.2, 0.2, C("#3f4744"), STONE, 0, 0, 0, PI / 4);
  // A north light let into the slates over the studio end: it lights the easels by day and glows by night.
  const nx = gone * 2.2, nw = 2.3, n0 = 0.5, n1 = 2.15, nl = n1 - n0, [ny, nz] = at2(1, (n0 + n1) / 2, t + 0.02), [gy2, gz2] = at2(1, (n0 + n1) / 2, t + 0.055);
  if (o.northLight !== false) {
  p.add(BOX, nx, ny, nz, nw + 0.2, 0.06, nl + 0.2, K.white, MATTE, 0, 0, 0, a);
  p.add(BOX, nx, gy2, gz2, nw, 0.02, nl, K.pane, GLOW, 0, 1, 0, a);
  const [by, bz] = at2(1, (n0 + n1) / 2, t + 0.075);
  for (let k = 1; k < 5; k++) p.add(BOX, nx - nw / 2 + (k * nw) / 5, by, bz, 0.035, 0.03, nl, K.white, MATTE, 0, 0, 0, a);
  for (const k of [1 / 3, 2 / 3]) { const [qy, qz] = at2(1, n0 + nl * k, t + 0.075); p.add(BOX, nx, qy, qz, nw, 0.03, 0.035, K.white, MATTE, 0, 0, 0, a); }
  p.glow(nx, ny + 0.3, nz + 0.2, 1.4, K.warm, 0.4);
  }
  // Round chimneys on both gables, each capped with two slates leaning together against the rain. Brick ones
  // are square stacks with an oversailing course and a row of terracotta pots, three on the kitchen end.
  const render = C("#a3a59b");
  // A forge wants one great square stack on its hearth gable, coped in dressed stone; a ridge vent lets the heat out.
  if (o.stacks === "forge") {
    const cx = keep * (hw - 0.25), b0 = top - 0.9, sh = top + 1.35;
    p.add(BOX, cx, (b0 + sh) / 2, 0, 1.05, sh - b0, 1.25, shade(rubble, 0.94), STONE);
    for (let k = 0; k < 7; k++) p.add(BOX, cx + keep * 0.535, b0 + 0.6 + k * 0.3, (R() - 0.5) * 0.7, 0.04, 0.2, 0.28 + R() * 0.2, shade(rubble, R() < 0.5 ? 0.78 : 1.14), STONE);
    p.add(BOX, cx, sh + 0.06, 0, 1.2, 0.12, 1.4, quoin, STONE);
    p.add(BOX, cx, sh + 0.2, 0, 0.7, 0.16, 0.8, shade(quoin, 0.86), STONE);
    p.add(BOX, cx, sh + 0.29, 0, 0.5, 0.03, 0.6, K.ink);
  }
  if (o.vent) {
    const vx = keep * 1.2;
    p.add(BOX, vx, top + 0.18, 0, 1.3, 0.44, 0.62, shade(roofC, 0.7));
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) p.add(BOX, vx, top + 0.04 + k * 0.13, s * 0.32, 1.2, 0.035, 0.12, K.ink, MATTE, 0, 0, s * 0.6);
    p.add(ROOF, vx, top + 0.4, 0, 0.95, 0.28, 1.5, roofC, STONE, 0, 0, HALF);
  }
  if (o.stacks === "brick") for (const sx of [-1, 1]) {
    const cx = sx * (hw - 0.15), b0 = top - 0.6, n = sx === keep ? 3 : 2, cw = n * 0.36 + 0.1;
    p.add(BOX, cx, (b0 + top + 0.55) / 2, 0, 0.62, top + 0.55 - b0, cw, rubble, STONE);
    p.add(BOX, cx, top + 0.5, 0, 0.72, 0.08, cw + 0.1, shade(rubble, 0.85), STONE);
    p.add(BOX, cx, top + 0.6, 0, 0.66, 0.06, cw + 0.04, quoin, STONE);
    for (let k = 0; k < n; k++) {
      const pz = (k - (n - 1) / 2) * 0.36;
      p.add(CYL, cx, top + 0.62, pz, 0.24, 0.42 + (k % 2) * 0.08, 0.24, K.pot, STONE);
      p.add(CYL, cx, top + 1.02 + (k % 2) * 0.08, pz, 0.3, 0.05, 0.3, shade(K.pot, 0.88), STONE);
    }
  }
  else if (o.stacks !== "forge") for (const sx of [-1, 1]) {
    const cx = sx * (hw - 0.1), b0 = top - 0.6;
    p.add(BOX, cx, (b0 + top + 0.3) / 2, 0, 0.66, top + 0.3 - b0, 0.78, rubble, STONE);
    p.add(BOX, cx, top + 0.33, 0, 0.78, 0.06, 0.9, slab, STONE);
    p.add(CYL, cx, top + 0.36, 0, 0.5, 0.72, 0.5, render, STONE);
    p.add(CYL, cx, top + 1.06, 0, 0.6, 0.05, 0.6, slab, STONE);
    p.add(ROOF, cx, top + 1.11, 0, 0.62, 0.22, 0.34, shade(slab, 0.9), STONE);
  }
  p.chimney(keep * (hw - (o.stacks === "forge" ? 0.25 : 0.1)), top + (o.stacks === "forge" ? 1.75 : 1.4), 0);
  p.tag(0);
  // Lamplight in the sashes.
  for (const [wx, , y0w, y1w] of front) p.glow(wx, (y0w + y1w) / 2, e + 0.35, 1.2, K.warm, 0.5);
  for (const [sz, , y0w, y1w] of side) p.glow(gone * (hw + T / 2 + 0.35), (y0w + y1w) / 2, sz, 1.3, K.warm, 0.5);
  if (arch) p.glow(dx + dw / 2 + 0.55, 1.7, e + 0.4, 0.8, K.warm, 0.7);
  else p.glow(dx, 1.98, e + 1.05, 0.8, K.warm, 0.7);
  p.lamp(dx, e + 1.4, 5.5, 0.6);
  // Walls to walk into, with the door left clear.
  const th = T / 2 + 0.02;
  p.block(0, -hd, hw + 0.2, th);
  p.block(gone * hw, 0, th, hd + 0.2);
  p.block(keep * hw, 0, th, hd + 0.2);
  for (const [a0, a1] of spans(-hw - 0.2, hw + 0.2, [[dx, dw]])) p.block((a0 + a1) / 2, hd, (a1 - a0) / 2, th);
  if (!hood && !arch) for (const s of [-1, 1]) p.block(dx + s * (dw / 2 + 0.34), e + 0.55, 0.08, 0.56);
  p.room(0, 0, hw - 0.1, hd - 0.02, 0, B);
  const ca = Math.cos(yaw), sa = Math.sin(yaw), at = (lx2, lz) => [x + ca * lx2 + sa * lz, z - sa * lx2 + ca * lz];
  return { y, hw, hd, H, top, front: e, dx, at, door: at(dx, hd + 1.7), keep: footprint(x, z, yaw, hw + 0.9, hd + 1.8), paved: o.paved ?? false };
}
// A squared stone laid from one point to another: seg sets a box's centre on its first point, so start it midway.
function beam(p, x0, y0, z0, x1, y1, z1, d, col, mat = STONE) {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2;
  p.seg(mx, my, mz, mx + x1 - x0, my + y1 - y0, mz + z1 - z0, d, col, mat, 0, BOX);
}
// Capitals on a three-by-five grid, for brass plates and letting boards; runs of a row are laid as one bar.
const GLYPHS = {
  A: [".#.", "#.#", "###", "#.#", "#.#"], C: ["###", "#..", "#..", "#..", "###"], E: ["###", "#..", "##.", "#..", "###"],
  F: ["###", "#..", "##.", "#..", "#.."], I: ["###", ".#.", ".#.", ".#.", "###"], L: ["#..", "#..", "#..", "#..", "###"],
  O: ["###", "#.#", "#.#", "#.#", "###"], S: ["###", "#..", "###", "..#", "###"], T: ["###", ".#.", ".#.", ".#.", ".#."],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."], N: ["#.#", "###", "###", "#.#", "#.#"], K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"], G: ["###", "#..", "#.#", "#.#", "###"],
  U: ["#.#", "#.#", "#.#", "#.#", "###"], D: ["##.", "#.#", "#.#", "#.#", "##."],
};
function letters(p, text, cx, cy, z, px, col) {
  const w = 4 * text.length - 1;
  for (let i = 0; i < text.length; i++) {
    const g = GLYPHS[text[i]];
    if (!g) continue;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3;) {
      if (g[r][c] !== "#") { c++; continue; }
      let e = c;
      while (e < 3 && g[r][e] === "#") e++;
      p.add(BOX, cx + (i * 4 + (c + e) / 2 - w / 2) * px, cy + (2 - r) * px, z, (e - c) * px, px, px * 0.5, col);
      c = e;
    }
  }
}
// A row of three tenant cottages under one slate roof: harled white over a tarred base, each door its own colour,
// black margins round doors and sashes, stacks on the gables and the party walls. Front on local +z.
function terrace(p, x, z, yaw) {
  const Ln = 9, D = 3.2, Hw = 2.3, a = 0.66, t = 0.14, harl = C("#eee8da"), base = C("#4a4744"), slate = C("#5a6266"), R = rng(hash3(x | 0, z | 0, 51));
  p.frame(x, 0, z, yaw);
  let lo = Infinity, hi = -Infinity;
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1, 1.5]) {
    p.world((i * Ln) / 2, 0, (j * D) / 2, W3);
    const h = ground(W3[0], W3[2]);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  const y = hi + 0.06, drop = y - lo + 0.3, fz = D / 2;
  p.frame(x, y, z, yaw, 1, 5);
  p.add(BOX, 0, -drop / 2, 0, Ln + 0.2, drop, D + 0.2, shade(base, 1.25), STONE);
  p.add(BOX, 0, Hw / 2, 0, Ln, Hw, D, harl, STONE);
  p.add(BOX, 0, 0.17, 0, Ln + 0.04, 0.34, D + 0.04, base, STONE);
  for (const [dx, col] of [[-3.6, C("#a8443a")], [-0.6, C("#3c5f8f")], [2.4, C("#4c7a4a")]]) {
    p.add(BOX, dx, 1.03, fz + 0.01, 1.14, 2.06, 0.04, K.ink);
    p.add(BOX, dx, 0.98, fz + 0.03, 0.9, 1.9, 0.04, col);
    for (const [py, ph] of [[0.48, 0.56], [1.36, 0.7]]) for (const s of [-1, 1]) p.add(BOX, dx + s * 0.2, py, fz + 0.054, 0.3, ph, 0.012, shade(col, 0.8));
    p.add(BALL, dx + 0.33, 1.0, fz + 0.07, 0.06, 0.06, 0.06, K.brass);
    p.add(BOX, dx, 0.9, fz + 0.056, 0.26, 0.05, 0.014, K.brass);
    p.add(BOX, dx, -drop / 2, fz + 0.3, 1.12, drop, 0.52, K.flag, STONE);
  }
  for (const wx of [-2.4, 0.6, 3.6]) {
    p.add(BOX, wx, 1.35, fz + 0.01, 1.12, 1.24, 0.04, K.ink);
    p.add(BOX, wx, 1.35, fz + 0.025, 0.86, 1.0, 0.04, K.pane, GLOW, 0, 1);
    for (const s of [-1, 0, 1]) p.add(BOX, wx + s * 0.41, 1.35, fz + 0.05, s ? 0.05 : 0.03, 1.0, 0.02, K.white);
    for (const k of [-0.48, -0.25, 0, 0.25, 0.48]) p.add(BOX, wx, 1.35 + k, fz + 0.05, 0.86, k ? 0.03 : 0.06, 0.02, K.white);
    p.add(BOX, wx, 0.82, fz + 0.08, 1.02, 0.07, 0.17, K.sill, STONE);
    p.glow(wx, 1.35, fz + 0.3, 1.1, K.warm, 0.45);
  }
  for (const s of [-1, 1]) p.add(CYL, s * 1.5, 0, fz + 0.07, 0.07, 2.08, 0.07, K.iron);
  // A bench under the middle window, a pot of geraniums at one end and the milk churn at a door.
  p.add(BOX, 0.6, 0.42, fz + 0.32, 1.2, 0.05, 0.36, K.plank);
  for (const s of [-1, 1]) p.add(BOX, 0.6 + s * 0.5, 0.2, fz + 0.32, 0.06, 0.4, 0.3, K.oak);
  p.add(BOX, 0.6, 0.66, fz + 0.14, 1.2, 0.26, 0.04, K.plank);
  p.add(CYL, -4.15, 0, fz + 0.32, 0.36, 0.32, 0.36, K.pot, STONE);
  p.add(LUMP, -4.15, 0.42, fz + 0.32, 0.44, 0.3, 0.42, C("#4f7a32"), LEAF, 0.3);
  for (let k = 0; k < 5; k++) p.add(BALL, -4.15 + (R() - 0.5) * 0.34, 0.55 + R() * 0.06, fz + 0.32 + (R() - 0.5) * 0.3, 0.09, 0.09, 0.09, C("#d8423a"), PUFF, 0.3);
  p.add(CYL, 3.15, 0, fz + 0.3, 0.3, 0.48, 0.3, K.steel);
  p.add(CONE, 3.15, 0.48, fz + 0.3, 0.3, 0.1, 0.3, K.steel);
  p.add(CYL, 3.15, 0.55, fz + 0.3, 0.17, 0.08, 0.17, K.steel);
  p.add(CYL, 3.15, 0.63, fz + 0.3, 0.2, 0.03, 0.2, shade(K.steel, 0.85));
  // One long roof, coursed slate with a dark ridge, and an iron gutter along each eave.
  const cs = Math.cos(a), sn = Math.sin(a), ta = sn / cs, e = D / 2, hb = e + 0.28, y0 = Hw + e * ta, top = y0 + t / cs;
  const Lx = Ln + 0.3, at2 = (s, u, n) => [y0 - u * sn + n * cs, s * (u * cs + n * sn)], u1 = hb / cs;
  p.add(ROOF, 0, Hw, 0, 2 * e, e * ta, Ln, harl, STONE, 0, 0, HALF);
  for (const s of [-1, 1]) {
    const [cy, cz] = at2(s, (u1 - t) / 2, t / 2);
    p.add(BOX, 0, cy, cz, Lx, t, u1 + t, slate, STONE, 0, 0, 0, s * a);
    for (let u = 0.26; u < u1 - 0.06; u += 0.16 + 0.12 * (u / u1)) {
      const [ly, lz] = at2(s, u, t + 0.004);
      p.add(BOX, 0, ly, lz, Lx - 0.02, 0.012, 0.03, shade(slate, 0.74), STONE, 0, 0, 0, s * a);
    }
    for (let k = 0; k < 26; k++) {
      const u = 0.3 + R() * (u1 - 0.5), [ly, lz] = at2(s, u, t + 0.006);
      p.add(BOX, (R() - 0.5) * (Lx - 0.6), ly, lz, 0.26 + R() * 0.3, 0.012, 0.15, shade(slate, R() < 0.5 ? 0.86 : 1.13), STONE, 0, 0, 0, s * a);
    }
    const [gy, gz] = at2(s, u1 - 0.02, -0.06);
    p.seg(-Lx / 2, gy, gz + s * 0.06, Lx / 2, gy, gz + s * 0.06, 0.12, K.iron);
  }
  p.add(BOX, 0, top - 0.03, 0, Lx + 0.04, 0.18, 0.18, C("#3f4744"), STONE, 0, 0, 0, PI / 4);
  for (const [cx, n] of [[-4.25, 2], [-1.5, 3], [1.5, 3], [4.25, 2]]) {
    const cl = n * 0.34 + 0.14, b0 = top - 0.5;
    p.add(BOX, cx, (b0 + top + 0.5) / 2, 0, 0.5, top + 0.5 - b0, cl, harl, STONE);
    p.add(BOX, cx, top + 0.47, 0, 0.6, 0.07, cl + 0.1, shade(harl, 0.82), STONE);
    for (let k = 0; k < n; k++) {
      const pz = (k - (n - 1) / 2) * 0.34;
      p.add(CYL, cx, top + 0.5, pz, 0.2, 0.34 + (k % 2) * 0.08, 0.2, K.pot, STONE);
      p.add(CYL, cx, top + 0.84 + (k % 2) * 0.08, pz, 0.25, 0.04, 0.25, shade(K.pot, 0.88), STONE);
    }
  }
  p.chimney(-1.5, top + 1.1, 0);
  p.chimney(4.25, top + 1.1, 0);
  p.block(0, 0, Ln / 2, D / 2);
}
// A Dutch barn: a curved roof of rusting tin on steel stanchions, open on every side, stacked with round bales.
function dutchBarn(p, x, z, yaw) {
  const Lz = 6, Rr = 3.3816, yc = 0.668, tm = 0.768, n = 12, rust = C("#9a4a2e"), steel = C("#6f7a72"), R = rng(hash3(x | 0, z | 0, 52));
  p.frame(x, ground(x, z) - 0.05, z, yaw, 1, 6);
  const arc = (r, tc) => [r * Math.sin(tc), yc + r * Math.cos(tc)];
  for (let k = 0; k < n; k++) {
    const tc = -tm + ((k + 0.5) * 2 * tm) / n, [ax, ay] = arc(Rr, tc), [bx, by] = arc(Rr + 0.035, tc);
    p.add(BOX, ax, ay, 0, 0.445, 0.05, Lz + 0.3, shade(rust, 0.94 + R() * 0.12), STONE, 0, 0, 0, 0, -tc);
    for (let r = 0; r < 14; r++) p.add(BOX, bx, by, -Lz / 2 - 0.1 + ((r + 0.5) * (Lz + 0.2)) / 14, 0.445, 0.022, 0.04, shade(rust, 0.78), STONE, 0, 0, 0, 0, -tc);
    for (let j = 0; j < 2; j++) if (R() < 0.6) p.add(BOX, bx, by + 0.004, (R() - 0.5) * Lz, 0.43, 0.012, 0.5 + R() * 1.2, R() < 0.5 ? C("#b8653a") : C("#6e3a28"), STONE, 0, 0, 0, 0, -tc);
  }
  for (const zz of [-2.7, -0.9, 0.9, 2.7]) {
    for (const sx of [-1, 1]) p.add(BOX, sx * 2.1, 1.66, zz, 0.15, 3.32, 0.15, steel);
    for (let k = 0; k < 8; k++) {
      const [ax, ay] = arc(Rr - 0.12, -0.67 + (k * 1.34) / 8), [bx, by] = arc(Rr - 0.12, -0.67 + ((k + 1) * 1.34) / 8);
      p.seg(ax, ay, zz, bx, by, zz, 0.07, steel);
    }
    p.seg(-2.1, 3.05, zz, 2.1, 3.05, zz, 0.05, steel);
  }
  for (const sx of [-1, 1]) p.seg(sx * 2.1, 3.25, -Lz / 2, sx * 2.1, 3.25, Lz / 2, 0.09, steel);
  const bale = (bx, by, bz) => p.add(CYL, bx, by, bz, 1.44, 1.24, 1.44, shade(K.straw, 0.92 + R() * 0.14), WOOL, 0, 0, 0, 0, -HALF);
  for (const bx of [-1.86, -0.62, 0.62]) for (const bz of [-2.16, -0.72, 0.72, 2.16]) {
    if (!(bx === 0.62 && bz === 2.16)) bale(bx, 0.72, bz);
    if (bz < 0 || (bz === 0.72 && bx === -1.86)) bale(bx, 2.16, bz);
  }
  p.block(0, 0, 2.0, 2.95);
}
// A little grey Fergie, facing local +z: big ribbed back wheels under round mudguards, a pan seat on its spring.
function tractor(p, x, z, yaw) {
  const grey = C("#8f9493"), dg = shade(grey, 0.72);
  p.frame(x, ground(x, z) - 0.02, z, yaw, 1, 8);
  for (const s of [-1, 1]) {
    const b = s > 0 ? 0.48 : -0.8, o = s * 0.8;
    p.add(CYL, b, 0.55, -0.35, 1.1, 0.32, 1.1, K.tyre, MATTE, 0, 0, 0, 0, -HALF);
    p.add(CYL, s > 0 ? 0.79 : -0.82, 0.55, -0.35, 0.66, 0.03, 0.66, grey, MATTE, 0, 0, 0, 0, -HALF);
    p.add(CYL, s > 0 ? 0.8 : -0.86, 0.55, -0.35, 0.2, 0.06, 0.2, dg, MATTE, 0, 0, 0, 0, -HALF);
    for (let k = 0; k < 14; k++) {
      const th = (k / 14) * TAU;
      p.add(BOX, o - s * 0.16, 0.55 + 0.55 * Math.cos(th), -0.35 + 0.55 * Math.sin(th), 0.3, 0.06, 0.08, K.tyre, MATTE, 0, 0, 0, th);
    }
    for (const ph of [-0.75, 0, 0.75]) p.add(BOX, o - s * 0.16, 0.55 + 0.64 * Math.cos(ph), -0.35 + 0.64 * Math.sin(ph), 0.38, 0.03, 0.5, grey, MATTE, 0, 0, 0, ph);
    p.add(CYL, s > 0 ? 0.42 : -0.58, 0.3, 0.95, 0.6, 0.16, 0.6, K.tyre, MATTE, 0, 0, 0, 0, -HALF);
    p.add(CYL, s > 0 ? 0.57 : -0.6, 0.3, 0.95, 0.34, 0.03, 0.34, grey, MATTE, 0, 0, 0, 0, -HALF);
    p.add(BOX, s * 0.36, 0.45, 0.05, 0.2, 0.03, 0.5, dg);
  }
  p.add(BOX, 0, 0.3, 0.95, 1.0, 0.08, 0.1, dg);
  p.add(BOX, 0, 0.6, -0.35, 0.5, 0.5, 0.8, grey);
  p.add(CYL, -0.48, 0.55, -0.35, 0.22, 0.96, 0.22, grey, MATTE, 0, 0, 0, 0, -HALF);
  p.add(BOX, 0, 0.62, 0.65, 0.48, 0.42, 1.1, dg);
  p.add(BOX, 0, 0.84, 0.55, 0.54, 0.28, 1.32, grey);
  p.add(CYL, 0, 0.98, -0.11, 0.54, 1.32, 0.2, grey, MATTE, 0, 0, 0, HALF);
  p.add(BOX, 0, 0.74, 1.22, 0.46, 0.42, 0.02, K.dark);
  for (let k = 0; k < 6; k++) p.add(BOX, -0.19 + k * 0.076, 0.74, 1.235, 0.02, 0.38, 0.015, grey);
  p.add(BALL, 0, 0.99, 1.22, 0.08, 0.08, 0.04, K.gold);
  for (const s of [-1, 1]) {
    p.add(CYL, s * 0.33, 0.95, 0.92, 0.15, 0.1, 0.15, grey, MATTE, 0, 0, 0, HALF);
    p.add(BALL, s * 0.33, 0.95, 1.03, 0.12, 0.12, 0.04, K.cream);
  }
  p.add(CYL, 0.18, 0.95, 0.95, 0.06, 0.55, 0.06, K.iron);
  p.seg(0, 0.85, -0.45, 0, 1.08, -0.78, 0.06, K.iron);
  p.add(BOX, 0, 1.12, -0.82, 0.42, 0.05, 0.36, K.iron);
  p.add(BOX, 0, 1.2, -0.99, 0.42, 0.14, 0.04, K.iron);
  p.seg(0, 0.95, 0.15, 0, 1.3, -0.18, 0.05, K.dark);
  p.add(TORUS, 0, 1.32, -0.22, 0.42, 0.42, 0.42, K.dark, MATTE, 0, 0, 0, -(HALF + 0.35));
  for (const s of [-1, 1]) p.seg(s * 0.2, 0.38, -0.6, s * 0.32, 0.34, -1.25, 0.05, K.iron);
  p.seg(0, 0.86, -0.72, 0, 0.74, -1.25, 0.05, K.iron);
  p.seg(-0.34, 0.34, -1.25, 0.34, 0.34, -1.25, 0.04, K.iron);
  p.block(0, -0.1, 0.85, 1.4);
}
// A straight dry-stone dyke between two station-local points, coped with stones on edge, a gate in each gap.
function dykeRun(p, st, L, x0, z0, x1, z1, gaps, seed) {
  const R = rng(seed), len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, yaw = L.face + Math.atan2(ux, uz);
  for (let s = 0.39; s < len; s += 0.78) {
    const lx = x0 + ux * s, lz = z0 + uz * s;
    if (gaps.some(([a, b]) => s > a - 0.35 && s < b + 0.35) || outlineDist(st, lx, lz) > -0.7) continue;
    const [x, z] = L.at(lx, lz);
    p.frame(x, ground(x, z) - 0.06, z, yaw, 1, x);
    for (let c = 0; c < 2; c++) {
      const j = R(), j2 = R();
      p.add(LUMP, 0, 0.21 + c * 0.36, c * 0.39 - 0.2, 0.62 + j * 0.08, 0.25 - c * 0.02, 0.46 + j2 * 0.06, shade(K.dyke, 0.9 + j2 * 0.18), STONE, 0, 0, HALF);
    }
    for (const k of [-0.26, 0, 0.26]) p.add(BOX, 0, 0.92, k, 0.42, 0.3 + R() * 0.08, 0.16, shade(K.dyke, 0.86 + R() * 0.16), STONE, 0, 0, (R() - 0.5) * 0.3);
    p.block(0, 0, 0.32, 0.42);
  }
  for (const [a, b] of gaps) {
    const e0 = L.at(x0 + ux * a, z0 + uz * a), e1 = L.at(x0 + ux * b, z0 + uz * b);
    gatePost(p, ...e0, yaw);
    gatePost(p, ...e1, yaw);
    gateLeaf(p, ...e0, yaw - HALF, 0.9, b - a - 0.15);
  }
}
// A silver birch: a slim white trunk barred with black, and a light, airy crown that moves in the wind.
const BIRCH = ["#a9c163", "#b8c86e", "#9cb65a", "#c2cf7a"].map(C);
function birch(p, x, z, s, v) {
  const y = ground(x, z), bark = C("#ece8dd"), mark = C("#2f2b27"), R = rng(hash3((x * 7) | 0, (z * 7) | 0, 41));
  p.frame(x, y - 0.05, z, v * 9, s, v * 11);
  const h = 3.7 + R() * 0.9, tx = (R() - 0.5) * 0.5, tz = (R() - 0.5) * 0.5, mx = tx * 0.45, mz = tz * 0.45;
  p.seg(0, 0, 0, mx, h * 0.5, mz, 0.17, bark, MATTE, 0.2);
  p.seg(mx, h * 0.5, mz, tx, h, tz, 0.13, bark, MATTE, 0.6, CONE);
  for (let k = 0; k < 9; k++) {
    const u = 0.08 + k * 0.1 + R() * 0.04, px = u < 0.5 ? mx * (u / 0.5) : mx + (tx - mx) * ((u - 0.5) / 0.5), pz = u < 0.5 ? mz * (u / 0.5) : mz + (tz - mz) * ((u - 0.5) / 0.5);
    p.add(BOX, px, u * h, pz, u < 0.5 ? 0.18 : 0.14, 0.03 + R() * 0.03, 0.09, mark, MATTE, u * 0.6, 0, R() * TAU);
  }
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + v * 5, by = h * (0.55 + k * 0.08), ex = Math.cos(a) * 0.9, ez = Math.sin(a) * 0.9;
    p.seg(mx + (tx - mx) * (k * 0.2 + 0.1), by, mz + (tz - mz) * (k * 0.2 + 0.1), ex, by + 0.35, ez, 0.04, shade(bark, 0.7), MATTE, 0.7);
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + v * 3, d = 0.45 + (k % 3) * 0.22, cy = h * (0.66 + (k % 4) * 0.09);
    p.add(BALL, tx * 0.7 + Math.cos(a) * d, cy, tz * 0.7 + Math.sin(a) * d, 0.62 - (k % 3) * 0.08, 0.5, 0.62 - (k % 3) * 0.08, BIRCH[(k + Math.floor(v * 4)) % 4], LEAF, 1);
  }
  p.add(BALL, tx, h * 0.98, tz, 0.48, 0.5, 0.48, BIRCH[3], LEAF, 1);
  p.solid(0, 0, 0.22);
}
// A wall of books, w wide and h high, its back to local -z.
const SPINES = ["#6b3a2a", "#2f3b4c", "#3f5e3a", "#a5763a", "#7a2e2e", "#e6dcc4", "#45506b", "#8a6a44", "#b08a3e"].map(C);
function bookcase(p, x, z, yaw, w, h, seed) {
  p.frame(x, ground(x, z), z, yaw, 1, seed);
  const R = rng(seed), wood = C("#5a3d28"), D = 0.36, bays = Math.max(1, Math.round(w / 1.1)), bw = w / bays;
  const rows = Math.max(1, Math.round((h - 0.15) / 0.44)), s = (h - 0.12) / rows;
  p.add(BOX, 0, h / 2, -D / 2 + 0.02, w, h, 0.04, shade(wood, 0.7));
  for (let i = 0; i <= bays; i++) p.add(BOX, -w / 2 + i * bw, h / 2, 0, 0.06, h, D, wood);
  p.add(BOX, 0, 0.06, 0, w, 0.12, D, wood);
  p.add(BOX, 0, h + 0.04, 0.02, w + 0.16, 0.08, D + 0.06, wood);
  for (let r = 1; r < rows; r++) p.add(BOX, 0, 0.12 + r * s, 0, w, 0.035, D, wood);
  for (let i = 0; i < bays; i++) for (let r = 0; r < rows; r++) {
    const y0 = 0.12 + r * s + 0.018, x1 = -w / 2 + (i + 1) * bw - 0.05;
    let bx = -w / 2 + i * bw + 0.05;
    while (bx < x1 - 0.07) {
      const t = 0.06 + R() * 0.06, ht = Math.min(s - 0.07, 0.24 + R() * 0.15), c = SPINES[(R() * SPINES.length) | 0];
      if (R() < 0.06) { bx += 0.12; continue; }
      if (R() < 0.05 && x1 - bx > 0.4) {
        for (let k = 0; k < 3; k++) p.add(BOX, bx + 0.15, y0 + 0.028 + k * 0.056, 0.02, 0.28 - k * 0.02, 0.052, 0.22, SPINES[(R() * SPINES.length) | 0], MATTE, 0, 0, (R() - 0.5) * 0.2);
        bx += 0.32; continue;
      }
      p.add(BOX, bx + t / 2, y0 + ht / 2, 0.02 + R() * 0.03, t, ht, 0.24, c);
      bx += t + 0.004;
    }
  }
  p.block(0, 0, w / 2, D / 2);
}
// A buttoned wingback by the fire; whoever sits in it sits where it stands.
function wingback(p, x, z, yaw, col = C("#2f4a3a")) {
  p.frame(x, ground(x, z), z, yaw, 1, x);
  for (const [lx, lz] of [[-0.3, -0.24], [0.3, -0.24], [-0.3, 0.26], [0.3, 0.26]]) p.add(CYL, lx, 0, lz, 0.06, 0.15, 0.06, K.oak);
  p.add(BOX, 0, 0.28, 0, 0.8, 0.27, 0.66, col, WOOL);
  p.add(BOX, 0, 0.45, 0.05, 0.56, 0.08, 0.56, shade(col, 1.1), WOOL);
  p.add(BOX, 0, 0.86, -0.27, 0.8, 0.86, 0.18, col, WOOL, 0, 0, 0, -0.08);
  for (const s of [-1, 1]) {
    p.add(BOX, s * 0.33, 0.56, 0.04, 0.14, 0.26, 0.56, col, WOOL);
    p.add(CYL, s * 0.33, 0.69, 0.34, 0.17, 0.62, 0.17, shade(col, 1.05), WOOL, 0, 0, 0, -HALF);
    p.add(BOX, s * 0.36, 0.96, -0.12, 0.12, 0.44, 0.34, col, WOOL, 0, 0, s * 0.25);
  }
  p.block(0, 0, 0.42, 0.38);
}
const SEATS = { bench, chair, wing: wingback };
// A round marble café table on an iron foot, with something on it.
function bistro(p, x, z, yaw, seed = 0) {
  p.frame(x, ground(x, z), z, yaw, 1, seed);
  const iron = C("#27302c"), marble = C("#ece6dc");
  p.add(CYL, 0, 0, 0, 0.44, 0.04, 0.44, iron);
  p.add(CYL, 0, 0, 0, 0.07, 0.74, 0.07, iron);
  p.add(CYL, 0, 0.73, 0, 0.72, 0.04, 0.72, marble);
  for (const [cx, cz] of seed % 2 ? [[-0.14, 0.1], [0.15, -0.08]] : [[0.05, 0.14]]) {
    p.add(CYL, cx, 0.77, cz, 0.15, 0.01, 0.15, K.cloth);
    p.add(CYL, cx, 0.78, cz, 0.08, 0.07, 0.08, K.cloth);
    p.add(CYL, cx, 0.846, cz, 0.065, 0.004, 0.065, K.coffee);
  }
  if (seed % 3 === 0) p.add(BOX, -0.1, 0.775, -0.12, 0.3, 0.01, 0.22, K.paper, MATTE, 0, 0, 0.4);
  p.solid(0, 0, 0.38);
}
function flagstone(p, x, z, yaw, s = 1, seed = 0) {
  const y = ground(x, z);
  p.frame(x, y + 0.01, z, yaw, s, seed);
  p.add(BOX, 0, 0, 0, 0.66, 0.12, 0.52, shade(K.flag, 0.94 + ((seed * 7) % 5) * 0.03), STONE);
}
// Stepping stones along a polyline of world points.
function flags(p, pts, seed = 1, keep = null) {
  let carry = 0, k = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-3) continue;
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len, yaw = Math.atan2(ux, uz);
    let d = carry;
    for (; d < len; d += 0.74, k++) {
      const side = (k % 2 ? 1 : -1) * 0.17, j = ((hash3(k, seed, 3) & 255) / 255 - 0.5) * 0.3;
      const fx = x0 + ux * d + uz * side, fz = z0 + uz * d - ux * side;
      if (!keep || keep(fx, fz)) flagstone(p, fx, fz, yaw + j, 0.92 + ((k * 5) % 3) * 0.06, k + seed);
    }
    carry = d - len;
  }
}
function footprint(cx, cz, yaw, hw, hd) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return (x, z) => { const dx = x - cx, dz = z - cz; return Math.abs(dx * c - dz * s) > hw || Math.abs(dx * s + dz * c) > hd; };
}
function cottage(p, it) {
  const { front, dx } = house(p, it.x, it.z, it.yaw, it.v);
  const pts = [];
  for (let d = front + 0.75; d < 7.5 - LANE_HALF - 0.1; d += 0.74) pts.push(p.world(dx, 0, d, [0, 0, 0]));
  flags(p, pts.map(w => [w[0], w[2]]), hash3(it.x | 0, it.z | 0, 9) & 1023);
}

// ---- stone ---------------------------------------------------------------------
// Dry-stone dyke on a circle; gaps are [yaw, half width in world units].
function ringDyke(p, cx, cz, r, gaps, seed, courses = 2) {
  const n = Math.round((TAU * r) / 0.8), R = rng(seed);
  for (let c = 0; c < courses; c++) for (let k = 0; k < n; k++) {
    const a = ((k + c * 0.5) / n) * TAU, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
    const j = R(), j2 = R();
    if (gaps.some(([g, w]) => Math.abs(angleDiff(a, g)) * r < w)) continue;
    const g = at(x, z);
    if (g.W < 1.5) continue;
    p.frame(x, g.h - 0.06, z, a + (j - 0.5) * 0.2, 1, a);
    p.add(LUMP, 0, 0.21 + c * 0.36, 0, 0.45 + j * 0.06, 0.24 - c * 0.02, 0.31 + j2 * 0.04, shade(K.dyke, 0.9 + j2 * 0.18), STONE);
    if (c === 0) p.solid(0, 0, 0.45);
  }
}
function gatePost(p, x, z, yaw) {
  p.frame(x, ground(x, z) - 0.1, z, yaw, 1, x);
  p.add(BOX, 0, 0.6, 0, 0.32, 1.25, 0.32, C("#8c7d68"), MATTE);
  p.add(BALL, 0, 1.24, 0, 0.17, 0.08, 0.17, C("#8c7d68"));
}
// A five-bar gate hinged at a post, swung open by `open` radians.
function gateLeaf(p, x, z, yaw, open, len = 1.6) {
  const c = C("#9a8a70");
  p.frame(x, ground(x, z) - 0.05, z, yaw + open, 1, z);
  for (const y of [0.32, 0.56, 0.8, 1.02]) p.add(BOX, len / 2, y, 0, len, 0.08, 0.07, c);
  p.add(BOX, 0.06, 0.66, 0, 0.09, 0.84, 0.09, c);
  p.add(BOX, len - 0.06, 0.66, 0, 0.09, 0.84, 0.09, c);
  p.seg(0.1, 0.3, 0, len - 0.1, 1.0, 0, 0.07, c);
}

// ---- yard edges -----------------------------------------------------------------
// The yard's edge as runs of evenly spaced points [x, z, lx, lz, h], leaving `gap` either side of the gate
// and breaking off at water or wherever `skip(lx, lz)` says.
function edgeRuns(st, L, ds, gap, skip = null) {
  if (!st.edgeLoop) {
    const ga = L.gateA - L.face, N = 540, loop = [];
    for (let k = 0; k <= N; k++) { const a = ga + (k / N) * TAU, dx = Math.sin(a), dz = Math.cos(a), r = outlineRay(st, dx, dz); loop.push([dx * r, dz * r]); }
    let total = 0;
    for (let i = 0; i < N; i++) total += Math.hypot(loop[i + 1][0] - loop[i][0], loop[i + 1][1] - loop[i][1]);
    st.edgeLoop = { loop, total };
  }
  const { loop, total } = st.edgeLoop, runs = [];
  let run = [], s = 0, next = gap;
  for (let i = 0; i + 1 < loop.length; i++) {
    const [ax, az] = loop[i], [bx, bz] = loop[i + 1], len = Math.hypot(bx - ax, bz - az);
    for (; next <= s + len && next <= total - gap + 1e-6; next += ds) {
      const t = (next - s) / len, lx = ax + (bx - ax) * t, lz = az + (bz - az) * t, [x, z] = L.at(lx, lz), g = at(x, z);
      if (g.W < 1.5 || g.lane < LANE_HALF + 0.8 || (skip && skip(lx, lz))) { if (run.length > 1) runs.push(run); run = []; }
      else run.push([x, z, lx, lz, g.h]);
    }
    s += len;
  }
  if (run.length > 1) runs.push(run);
  return runs;
}
// Each stretch between neighbours: its middle, the lower ground under it, its heading and its length.
function stretches(run, step, fn) {
  for (let i = 0; i + step < run.length; i += step) {
    const a = run[i], b = run[i + step];
    fn((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.min(a[4], b[4]), Math.atan2(b[0] - a[0], b[1] - a[1]), Math.hypot(b[0] - a[0], b[1] - a[1]), i);
  }
}
// The two points either side of the gate, and the way out through it.
const gateEnds = runs => runs.length ? [runs[0][0], runs[runs.length - 1][runs[runs.length - 1].length - 1]] : [];
function pier(p, x, z, yaw, w, h, col, top = null) {
  p.frame(x, ground(x, z) - 0.1, z, yaw, 1, x);
  p.add(BOX, 0, h / 2, 0, w, h, w, col, STONE);
  p.add(BOX, 0, h + 0.05, 0, w + 0.1, 0.1, w + 0.1, shade(col, 1.06), STONE);
  if (top) p.add(BALL, 0, h + 0.27, 0, 0.36 * w / 0.5, 0.36 * w / 0.5, 0.36 * w / 0.5, top, STONE);
  p.solid(0, 0, w * 0.6);
}
const EDGE = {
  // The kitchen garden's tall brick wall, coped in stone, with an arched door left ajar.
  garden(p, st, L, seed) {
    const brick = C("#b0614a"), runs = edgeRuns(st, L, 0.6, 0.85);
    for (const run of runs) stretches(run, 1, (x, z, y, yaw, len, i) => {
      p.frame(x, y - 0.12, z, yaw, 1, i);
      p.add(BOX, 0, 1.08, 0, 0.36, 2.16, len + 0.03, shade(brick, 0.93 + ((hash3(i, seed, 41) & 255) / 255) * 0.12), STONE);
      p.add(BOX, 0, 2.2, 0, 0.48, 0.1, len + 0.03, K.flag, STONE);
      p.block(0, 0, 0.2, len / 2 + 0.02);
    });
    for (const e of gateEnds(runs)) pier(p, e[0], e[1], L.face, 0.56, 2.35, shade(brick, 0.92), K.flag);
    if (runs.length) {
      const [a] = gateEnds(runs);
      p.frame(a[0], ground(a[0], a[1]), a[1], L.gateA + HALF + 1.2, 1, 3);
      p.add(BOX, 0.8, 0.95, 0, 1.45, 1.9, 0.07, C("#4c6b5a"));
      for (const y of [0.4, 1.5]) p.add(BOX, 0.8, y, 0.05, 1.3, 0.1, 0.03, shade(C("#4c6b5a"), 0.8));
    }
  },
  // Clipped yew all round, opening onto the loch as a ha-ha; stone piers with urns at the gate.
  manor(p, st, L, seed) {
    const yew = C("#3e5f36"), runs = edgeRuns(st, L, 0.7, 1.4, (lx) => lx > 6.5);
    for (const run of runs) stretches(run, 1, (x, z, y, yaw, len, i) => {
      p.frame(x, y - 0.1, z, yaw, 1, i);
      p.add(BOX, 0, 0.82, 0, 1.0, 1.64, len + 0.05, shade(yew, 0.95 + ((hash3(i, seed, 43) & 255) / 255) * 0.08), LEAF);
      p.block(0, 0, 0.5, len / 2);
    });
    for (const e of gateEnds(runs)) {
      pier(p, e[0], e[1], L.face, 0.62, 1.9, C("#c9bfa8"));
      p.add(CYL, 0, 2.06, 0, 0.36, 0.18, 0.36, C("#b8ae98"), STONE);
      p.add(BALL, 0, 2.3, 0, 0.42, 0.34, 0.42, C("#b8ae98"), STONE);
      p.add(BALL, 0, 2.5, 0, 0.5, 0.32, 0.5, C("#4f7a3a"), LEAF, 0.1);
    }
  },
  // The keepers' compound: a whitewashed wall with an ochre cope, as the lighthouse board paints them.
  lighthouse(p, st, L, seed) {
    const runs = edgeRuns(st, L, 0.6, 0.9);
    for (const run of runs) stretches(run, 1, (x, z, y, yaw, len, i) => {
      p.frame(x, y - 0.1, z, yaw, 1, i);
      p.add(BOX, 0, 0.62, 0, 0.42, 1.24, len + 0.03, K.white);
      p.add(BOX, 0, 1.28, 0, 0.5, 0.12, len + 0.03, C("#d9b45e"));
      p.block(0, 0, 0.22, len / 2 + 0.02);
    });
    for (const e of gateEnds(runs)) pier(p, e[0], e[1], L.face, 0.55, 1.5, K.white, C("#d9b45e"));
  },
  // A mossy whinstone dyke round the dell, the tail race let out under it through a little arched culvert,
  // and red sandstone piers at the gate, one with the smith's board hung from it.
  smithy(p, st, L, seed) {
    const whin = C("#6d706a"), moss = C("#6f8a46"), red = C("#a5583f");
    const runs = edgeRuns(st, L, 0.6, 1.1, (lx, lz) => lz > 8 && Math.abs(lx + 8.3) < 0.75);
    for (const run of runs) stretches(run, 1, (x, z, y, yaw, len, i) => {
      const hh = hash3(i, seed, 47) & 255;
      p.frame(x, y - 0.1, z, yaw, 1, i);
      p.add(BOX, 0, 0.42, 0, 0.5, 0.84, len + 0.03, shade(whin, 0.9 + (hh / 255) * 0.16), STONE);
      if (hh % 3 === 0) p.add(BOX, 0.04, 0.26 + (hh % 5) * 0.09, ((hh % 7) / 7 - 0.5) * len * 0.6, 0.56, 0.2, 0.3, shade(whin, 1.1), STONE);
      p.add(BOX, 0, 0.91, 0, 0.42, 0.14, len + 0.03, shade(whin, 0.84), STONE, 0, 0, 0, 0, ((hh % 5) - 2) * 0.03);
      if (hh < 64) p.add(LUMP, 0, 0.96, ((hh % 9) / 9 - 0.5) * len * 0.5, 0.36, 0.06, 0.44, shade(moss, 0.88 + (hh % 5) * 0.04), LEAF);
      p.block(0, 0, 0.3, len / 2 + 0.02);
    });
    {
      const [cx, cz] = L.at(-8.3, 12.0);
      p.frame(cx, ground(cx, cz) - 0.12, cz, L.face, 1, 9);
      for (const s of [-1, 1]) {
        p.add(BOX, s * 1.0, 0.5, 0, 0.6, 1.0, 0.5, whin, STONE);
        p.add(BOX, s * 0.6, 0.55, 0, 0.3, 0.3, 0.5, whin, STONE);
      }
      p.add(BOX, 0, 0.8, 0, 1.4, 0.28, 0.5, whin, STONE);
      p.add(BOX, 0, 1.0, 0, 2.6, 0.14, 0.56, shade(whin, 0.84), STONE);
      for (let k = 0; k < 7; k++) { const a = (k / 6) * PI; p.add(BOX, Math.cos(a) * 0.62, 0.12 + Math.sin(a) * 0.56, 0, 0.2, 0.14, 0.54, k === 3 ? shade(red, 1.1) : red, STONE, 0, 0, 0, 0, a - HALF); }
      for (const s of [-1, 1]) p.block(s * 1.0, 0, 0.32, 0.3);
    }
    const ends = gateEnds(runs);
    for (const e of ends) pier(p, e[0], e[1], L.face, 0.55, 1.25, red);
    if (ends.length) {
      const e = ends[0], out = e[2] < 0 ? -1 : 1;
      p.frame(e[0], ground(e[0], e[1]) - 0.1, e[1], L.face, 1, 5);
      p.seg(0, 1.3, 0, 0, 1.95, 0, 0.05, K.iron);
      p.seg(0, 1.9, 0, out * 0.75, 1.9, 0, 0.04, K.iron);
      p.seg(0, 1.62, 0, out * 0.42, 1.9, 0, 0.025, K.iron);
      for (const x of [0.3, 0.66]) p.seg(out * x, 1.9, 0, out * x, 1.76, 0, 0.012, K.iron);
      p.add(BOX, out * 0.48, 1.6, 0, 0.5, 0.34, 0.04, K.oak);
      p.add(TORUS, out * 0.48, 1.6, 0.03, 0.2, 0.22, 0.4, K.iron);
    }
  },
  // Black iron railings along the café's terrace, open at the back onto the wharf.
  press(p, st, L, seed) {
    const iron = C("#27302c"), runs = edgeRuns(st, L, 0.5, 1.0, (lx, lz) => lz < -11);
    for (const run of runs) stretches(run, 1, (x, z, y, yaw, len, i) => {
      p.frame(x, y - 0.05, z, yaw, 1, i);
      for (const ry of [0.16, 0.98]) p.add(BOX, 0, ry, 0, 0.05, 0.05, len + 0.02, iron);
      for (const k of [-0.25, 0, 0.25]) {
        p.add(CYL, 0, 0.55, k * len, 0.035, 1.0, 0.035, iron);
        p.add(CONE, 0, 1.06, k * len, 0.07, 0.12, 0.07, iron);
      }
      p.block(0, 0, 0.06, len / 2 + 0.02);
    });
    for (const e of gateEnds(runs)) {
      pier(p, e[0], e[1], L.face, 0.5, 1.6, C("#9c5440"));
      p.add(BOX, 0, 1.86, 0, 0.22, 0.3, 0.22, K.warm, GLOW, 0, 1);
      p.add(CONE, 0, 2.05, 0, 0.3, 0.14, 0.3, iron);
      p.glow(0, 1.86, 0, 0.9, K.warm, 0.7);
    }
  },
  // Long straight dry-stone dykes, coped with stones on edge.
  estate(p, st, L, seed) {
    const R = rng(seed), runs = edgeRuns(st, L, 0.78, 1.2);
    for (const run of runs) for (let i = 0; i < run.length; i++) {
      const [x, z, , , h] = run[i], b = run[Math.min(i + 1, run.length - 1)], a = run[Math.max(i - 1, 0)], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      p.frame(x, h - 0.06, z, yaw, 1, x);
      for (let c = 0; c < 2; c++) {
        const j = R(), j2 = R();
        p.add(LUMP, 0, 0.21 + c * 0.36, c * 0.39 - 0.2, 0.62 + j * 0.08, 0.25 - c * 0.02, 0.46 + j2 * 0.06, shade(K.dyke, 0.9 + j2 * 0.18), STONE, 0, 0, HALF);
      }
      for (const k of [-0.26, 0, 0.26]) p.add(BOX, 0, 0.92, k, 0.42, 0.3 + R() * 0.08, 0.16, shade(K.dyke, 0.86 + R() * 0.16), STONE, 0, 0, (R() - 0.5) * 0.3);
      p.block(0, 0, 0.32, 0.42);
    }
    const ends = gateEnds(runs);
    for (const e of ends) gatePost(p, e[0], e[1], L.face);
    if (ends.length) gateLeaf(p, ends[0][0], ends[0][1], Math.atan2(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]) - HALF, 0.9, 2.2);
  },
  // A white picket fence round the village green.
  tearoom(p, st, L, seed) {
    const runs = edgeRuns(st, L, 0.24, 1.0);
    for (const run of runs) {
      for (let i = 0; i < run.length; i++) {
        const [x, z, , , h] = run[i], b = run[Math.min(i + 1, run.length - 1)], a = run[Math.max(i - 1, 0)];
        p.frame(x, h - 0.05, z, Math.atan2(b[0] - a[0], b[1] - a[1]), 1, x);
        const post = i % 8 === 0;
        p.add(BOX, 0, post ? 0.5 : 0.45, 0, post ? 0.11 : 0.07, post ? 1.0 : 0.9, post ? 0.11 : 0.05, K.white);
        p.add(CONE, 0, post ? 1.05 : 0.94, 0, post ? 0.16 : 0.1, 0.12, post ? 0.16 : 0.07, K.white);
      }
      stretches(run, 4, (x, z, y, yaw, len) => {
        p.frame(x, y - 0.05, z, yaw, 1, x);
        for (const ry of [0.28, 0.7]) p.add(BOX, -0.04, ry, 0, 0.03, 0.07, len + 0.02, K.lime);
        p.block(0, 0, 0.06, len / 2 + 0.02);
      });
    }
  },
  // Upright slabs of Lakeland slate, wired together.
  painter(p, st, L, seed) {
    const R = rng(seed), slate = C("#6f7782"), runs = edgeRuns(st, L, 0.42, 1.0);
    for (const run of runs) {
      for (let i = 0; i < run.length; i++) {
        const [x, z, , , h] = run[i], b = run[Math.min(i + 1, run.length - 1)], a = run[Math.max(i - 1, 0)];
        p.frame(x, h - 0.1, z, Math.atan2(b[0] - a[0], b[1] - a[1]), 1, x);
        const tall = 0.9 + R() * 0.32;
        p.add(BOX, 0, tall / 2, 0, 0.07, tall, 0.38, shade(slate, 0.86 + R() * 0.24), STONE, 0, 0, 0, (R() - 0.5) * 0.12);
      }
      stretches(run, 1, (x, z, y, yaw, len) => {
        p.frame(x, y, z, yaw, 1, x);
        p.add(BOX, 0, 0.72, 0, 0.012, 0.012, len, K.iron);
        p.block(0, 0, 0.06, len / 2 + 0.02);
      });
    }
  },
  // A dry-stone wall of honey Cotswold stone, cock-and-hen along its top; the stream runs out under it through an
  // arched culvert on either side.
  curio(p, st, L, seed) {
    const R = rng(seed), runs = edgeRuns(st, L, 0.6, 1.1, (lx, lz) => Math.abs(lz - 5.5) < 1.6);
    for (const run of runs) stretches(run, 1, (x, z, y, yaw, len, i) => {
      p.frame(x, y - 0.1, z, yaw, 1, i);
      p.add(BOX, 0, 0.42, 0, 0.44, 0.84, len + 0.03, shade(K.honey, 0.9 + R() * 0.1), STONE);
      p.add(BOX, 0, 0.86, 0, 0.48, 0.05, len + 0.03, shade(K.honey, 0.84), STONE);
      const n = Math.max(2, Math.round(len / 0.2));
      for (let k = 0; k < n; k++) {
        const hh = (k + i) % 2 ? 0.15 : 0.22;
        p.add(BOX, 0, 0.88 + hh / 2, -len / 2 + (k + 0.5) * (len / n), 0.4, hh, len / n - 0.04, shade(K.honey, 0.9 + R() * 0.18), STONE, 0, 0, 0, (R() - 0.5) * 0.14);
      }
      p.block(0, 0, 0.24, len / 2 + 0.02);
    });
    for (const e of gateEnds(runs)) pier(p, e[0], e[1], L.face, 0.5, 1.15, K.honey, K.honey);
    for (const sd of [-1, 1]) {
      const n = Math.hypot(13, 5.5), dx = (sd * 13) / n, dz = 5.5 / n, r = outlineRay(st, dx, dz), [x, z] = L.at(dx * r, dz * r);
      p.frame(x, ground(x, z) - 0.1, z, L.face, 1, sd);
      p.add(BOX, 0, 0.68, 0, 0.56, 1.36, 3.3, shade(K.honey, 0.95), STONE);
      p.add(BOX, 0, 1.4, 0, 0.66, 0.1, 3.4, shade(K.honey, 1.08), STONE);
      p.push(0, 0.1, 0, HALF);
      p.add(CYL, 0, 0, -0.3, 1.8, 0.6, 1.8, C("#3b3a33"), MATTE, 0, 0, 0, HALF);
      p.pop();
      for (const sx of [-0.29, 0.29]) for (let k = 0; k <= 8; k++) {
        const th = (k * PI) / 8, c = Math.cos(th), s = Math.sin(th);
        beam(p, sx, 0.1 + 0.9 * s, 0.9 * c, sx, 0.1 + 1.16 * s, 1.16 * c, 0.15, shade(K.honey, k % 2 ? 1.12 : 1.02));
      }
      p.block(0, 0, 0.3, 1.65);
    }
  },
  // A mud-brick wall washed in lime along its top, saw-toothed with the triangular crenellations of the Najd; the
  // mesa itself closes the back, and a brass lantern burns on each gate pier.
  camp(p, st, L, seed) {
    const R = rng(seed), mud = C("#c8976a"), wash = C("#efe3c8");
    const runs = edgeRuns(st, L, 0.6, 1.2, (lx, lz) => lz < -11.0 && Math.abs(lx) < 10.2);
    for (const run of runs) stretches(run, 1, (x, z, y, yaw, len, i) => {
      const c = shade(mud, 0.9 + R() * 0.14);
      p.frame(x, y - 0.1, z, yaw, 1, i);
      p.add(BOX, 0, 0.55, 0, 0.42, 1.1, len + 0.03, c);
      p.add(BOX, 0, 0.88, 0, 0.45, 0.09, len + 0.03, wash);
      const n = Math.max(1, Math.round(len / 0.36));
      for (let k = 0; k < n; k++) p.add(ROOF, 0, 1.1, -len / 2 + (k + 0.5) * (len / n), len / n - 0.04, 0.3, 0.38, c, MATTE, 0, 0, HALF);
      p.block(0, 0, 0.22, len / 2 + 0.02);
    });
    for (const [k, e] of gateEnds(runs).entries()) {
      pier(p, e[0], e[1], L.face, 0.6, 1.7, shade(mud, 0.86));
      p.add(BOX, 0, 1.82, 0, 0.66, 0.08, 0.66, wash);
      for (const a of [0, HALF]) p.add(ROOF, 0, 1.86, 0, 0.6, 0.34, 0.6, shade(mud, 0.86), MATTE, 0, 0, a);
      p.seg(0, 2.1, 0, 0, 2.62, 0, 0.035, K.dark);
      p.seg(0, 2.58, 0, 0.32, 2.62, 0, 0.03, K.dark);
      brassLantern(p, 0.32, 2.6, 0, 0.85, LANTERN_GLASS[k ? 3 : 0], 0.2);
    }
  },
};

// ---- the bridge -----------------------------------------------------------------
function bridgeEnds(b) {
  if (b.h0 === undefined) {
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), h = b.len / 2;
    b.h0 = sample(b.x - fx * h, b.z - fz * h).h; b.h1 = sample(b.x + fx * h, b.z + fz * h).h;
  }
  return b;
}
const deckY = (b, t) => { const k = (2 * t) / b.len; return b.h0 + (b.h1 - b.h0) * (t / b.len + 0.5) + (b.rise ?? 0.9) * (1 - k * k); };
// Walking height on a bridge, or null off it.
export function bridgeDeck(b, x, z) {
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), dx = x - b.x, dz = z - b.z;
  const t = dx * fx + dz * fz, u = dx * fz - dz * fx;
  if (Math.abs(t) > b.len / 2 || Math.abs(u) > (b.hw ?? 1.45)) return null;
  return deckY(bridgeEnds(b), t);
}
function bridge(p, b) {
  bridgeEnds(b);
  const n = Math.max(5, Math.ceil(b.len / 0.8)), step = b.len / n, col = C("#a19d95");
  for (let i = 0; i < n; i++) {
    const t0 = -b.len / 2 + i * step, t1 = t0 + step, tc = (t0 + t1) / 2, y = deckY(b, tc);
    const pitch = -Math.atan2(deckY(b, t1) - deckY(b, t0), step);
    p.frame(b.x + Math.sin(b.yaw) * tc, y, b.z + Math.cos(b.yaw) * tc, b.yaw, 1, tc);
    p.anchor(b.x, b.z, Math.min(b.h0, b.h1) - 0.5);
    p.add(BOX, 0, -0.38, 0, 2.8, 0.76, step + 0.1, shade(col, 0.97 + (i % 2) * 0.05), STONE, 0, 0, 0, pitch);
    for (const sx of [-1.46, 1.46]) {
      p.add(BOX, sx, 0.26, 0, 0.38, 0.56, step + 0.08, shade(col, 0.95 + ((i + (sx > 0)) % 3) * 0.04), STONE, 0, 0, 0, pitch);
      p.add(LUMP, sx, 0.56, 0, 0.22, 0.1, step * 0.55, shade(col, 1.04), STONE, 0, 0, 0, pitch);
    }
  }
}

// ---- furniture ------------------------------------------------------------------
function table(p, x, z, yaw, w, d, top = K.plank, h = 0.84) {
  p.frame(x, ground(x, z), z, yaw, 1, x + z);
  p.add(BOX, 0, h, 0, w, 0.08, d, top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, sx * (w / 2 - 0.12), h / 2, sz * (d / 2 - 0.1), 0.08, h, 0.08, K.wood);
  p.block(0, 0, w / 2, d / 2);
}
// A platinum laptop open on Flow (Mac OS 9.2 manners): its orientation pane, the terminal at the centre, cards to
// the right. The screen faces local +z; push yaw turns it to the room.
function laptop(p, x, y, z, yaw, s = 1) {
  const shell = C("#cfcac0"), glow = (lx, ly, w, h, col) => p.add(BOX, lx, ly, 0.0075, w, h, 0.003, col, GLOW, 0, 1);
  p.push(x, y, z, yaw, 0, 0, s);
  p.add(BOX, 0, 0.009, 0, 0.36, 0.018, 0.25, shell);
  p.add(BOX, 0, 0.0185, -0.03, 0.31, 0.002, 0.11, C("#3b3b3d"));
  p.add(BOX, 0, 0.0185, 0.075, 0.09, 0.002, 0.06, shade(shell, 0.85));
  p.push(0, 0.018, -0.12, 0, -0.32);
  p.add(BOX, 0, 0.125, 0, 0.36, 0.25, 0.012, shell);
  glow(0, 0.236, 0.33, 0.014, C("#f4f2ee"));
  glow(-0.118, 0.118, 0.085, 0.215, C("#e9e1cf"));
  glow(0.005, 0.118, 0.155, 0.215, C("#1f2622"));
  glow(0.122, 0.118, 0.082, 0.215, C("#f3ecd6"));
  for (let k = 0; k < 6; k++) glow(-0.118 - 0.012 + ((k * 3) % 4) * 0.004, 0.2 - k * 0.028, 0.05 - (k % 3) * 0.008, 0.008, k === 1 ? C("#3c6bd0") : C("#8c8577"));
  for (let k = 0; k < 9; k++) glow(-0.04 + ((k * 5) % 4) * 0.012, 0.205 - k * 0.021, 0.07 - ((k * 7) % 5) * 0.01, 0.007, k % 3 ? C("#9fd39a") : C("#e9dfc4"));
  for (const [ly, h, col] of [[0.18, 0.06, C("#ffffff")], [0.105, 0.05, C("#ffffff")], [0.045, 0.035, C("#3c6bd0")]]) glow(0.122, ly, 0.066, h, col);
  p.pop();
  p.pop();
}
function bench(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw, 1, x);
  p.add(BOX, 0, 0.45, 0, 1.6, 0.07, 0.44, K.plank);
  for (const sx of [-0.68, 0.68]) for (const sz of [-0.16, 0.16]) p.add(BOX, sx, 0.22, sz, 0.07, 0.45, 0.07, K.wood);
  for (const sx of [-0.68, 0.68]) p.seg(sx, 0.45, -0.19, sx, 0.9, -0.27, 0.06, K.wood);
  p.add(BOX, 0, 0.78, -0.25, 1.6, 0.28, 0.06, K.plank, MATTE, 0, 0, 0, -0.15);
  const books = [["#b5473a", 0.3, 0.06], ["#3f6e9e", 0.27, 0.05], ["#4c7a4a", 0.24, 0.07]];
  let y = 0.485;
  for (const [c, w, t] of books) { p.add(BOX, 0.5, y + t / 2, 0.02, w, t, w * 0.72, C(c), MATTE, 0, 0, 0.2 * (t - 0.06) * 30); y += t; }
  p.block(0, 0, 0.8, 0.25);
}
function lampPost(p, x, z) {
  const iron = C("#2f4a3a");
  p.frame(x, ground(x, z), z, 0, 1, x);
  p.add(CYL, 0, 0, 0, 0.2, 0.25, 0.2, iron);
  p.add(CYL, 0, 0, 0, 0.11, 2.55, 0.11, iron);
  p.add(BOX, 0, 2.72, 0, 0.32, 0.36, 0.32, K.warm, GLOW, 0, 1);
  p.add(CONE, 0, 2.9, 0, 0.46, 0.26, 0.46, iron);
  p.glow(0, 2.72, 0, 2.2, K.warm, 0.85);
  p.lamp(0, 0, 7, 0.8);
  p.solid(0, 0, 0.2);
}
function pillarBox(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw, 1, z);
  p.add(CYL, 0, 0, 0, 0.72, 0.1, 0.72, K.dark);
  p.add(CYL, 0, 0.08, 0, 0.6, 1.1, 0.6, K.red);
  p.add(CYL, 0, 1.12, 0, 0.68, 0.08, 0.68, K.red);
  p.add(BALL, 0, 1.2, 0, 0.32, 0.17, 0.32, K.red);
  p.add(BOX, 0, 0.95, 0.29, 0.26, 0.045, 0.04, K.dark);
  p.add(BOX, 0, 0.7, 0.3, 0.16, 0.12, 0.02, C("#f1e3c4"));
  p.solid(0, 0, 0.35);
}
function tripod(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw, 1, 2);
  for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3 + 0.5; p.seg(0, 1.2, 0, Math.sin(a) * 0.38, 0, Math.cos(a) * 0.38 - 0.05, 0.045, K.oak); }
  p.add(BOX, 0, 1.33, 0, 0.32, 0.24, 0.2, K.dark);
  p.add(CYL, 0, 1.33, 0.08, 0.17, 0.16, 0.17, C("#3a3a3e"), MATTE, 0, 0, 0, HALF);
  p.add(BALL, 0, 1.33, 0.24, 0.06, 0.06, 0.02, C("#8fb4d8"));
  p.add(BOX, 0.1, 1.47, 0, 0.06, 0.05, 0.06, C("#c9a46a"));
  p.solid(0, 0, 0.4);
}
// A Stevenson tower: white harl banded red on a basalt plinth, an ochre corbel under the black gallery, the lantern
// with its astragals, a red dome and ventilator. The door faces local +z; its beam is handed to the living world.
function tower(p, x, z, f) {
  const red = C("#b5443a"), black = C("#26292c"), ochre = C("#d9b45e"), y = ground(x, z);
  p.frame(x, y, z, f, 1, 0);
  p.add(HEX, 0, -1.0, 0, 3.9, 1.45, 3.9, C("#3d424a"), STONE, 0, 0, PI / 6);
  p.add(CYL, 0, 0.42, 0, 3.0, 0.14, 3.0, C("#8d8b85"), STONE);
  for (let i = 0; i < 7; i++) {
    const d = 2.8 - 0.075 * i;
    p.add(CYL, 0, 0.56 + i, 0, d, 1.0, d, i === 2 || i === 5 ? red : K.white);
  }
  p.add(CYL, 0, 7.28, 0, 2.62, 0.3, 2.62, ochre, STONE);
  p.add(CYL, 0, 7.56, 0, 3.3, 0.16, 3.3, black);
  for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; p.add(CYL, Math.sin(a) * 1.56, 7.72, Math.cos(a) * 1.56, 0.04, 0.48, 0.04, black); }
  for (const ry of [7.95, 8.2]) p.add(TORUS, 0, ry, 0, 3.14, 3.14, 0.5, black, MATTE, 0, 0, 0, HALF);
  p.add(CYL, 0, 7.72, 0, 1.95, 0.5, 1.95, black);
  p.add(CYL, 0, 8.22, 0, 1.8, 1.1, 1.8, C("#ffe7a3"), GLOW, 0, 1);
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; p.add(BOX, Math.sin(a) * 0.9, 8.77, Math.cos(a) * 0.9, 0.05, 1.1, 0.05, black, MATTE, 0, 0, a); }
  p.add(TORUS, 0, 8.77, 0, 1.84, 1.84, 0.4, black, MATTE, 0, 0, 0, HALF);
  p.add(CYL, 0, 9.32, 0, 2.08, 0.12, 2.08, black);
  p.add(BALL, 0, 9.44, 0, 1.86, 0.98, 1.86, C("#ad3f35"));
  p.add(CYL, 0, 9.95, 0, 0.12, 0.3, 0.12, black);
  p.add(BALL, 0, 10.36, 0, 0.36, 0.34, 0.36, black);
  p.add(CONE, 0, 10.5, 0, 0.2, 0.18, 0.2, black);
  p.seg(0, 10.6, 0, 0, 11.4, 0, 0.03, black);
  p.add(BOX, 0.06, 11.1, 0, 0.5, 0.025, 0.02, black);
  p.add(BOX, 0.3, 11.1, 0, 0.08, 0.08, 0.02, black, MATTE, 0, 0, 0, 0, PI / 4);
  p.add(BOX, -0.17, 11.12, 0, 0.14, 0.12, 0.02, black);
  // The door under its ochre surround, a step, and small deep windows climbing the stair.
  p.add(BOX, 0, 1.36, 1.33, 0.96, 1.66, 0.12, ochre, STONE);
  p.add(BOX, 0, 1.28, 1.39, 0.7, 1.42, 0.06, K.navy);
  p.add(BOX, 0, 0.5, 1.62, 1.1, 0.12, 0.5, C("#8d8b85"), STONE);
  for (const [wy, a, r] of [[2.4, 0.35, 1.34], [3.9, -0.5, 1.29], [5.3, 0.45, 1.24], [6.6, -0.3, 1.2]]) {
    p.push(0, 0, 0, a);
    p.add(BOX, 0, wy, r, 0.36, 0.56, 0.08, ochre, STONE);
    p.add(BOX, 0, wy, r + 0.03, 0.24, 0.42, 0.04, K.pane, GLOW, 0, 1);
    p.pop();
  }
  p.glow(0, 8.77, 0, 6.5, K.warm, 0.95);
  p.lamp(0, 0, 18, 1);
  p.sweeps.push(p.world(0, 8.77, 0));
  p.solid(0, 0, 1.95);
}
// Basalt columns: the cliff under the headland is built of them, and they step down into the loch as a broken
// causeway. They stand on the same world-aligned hexagonal lattice the ground shader cuts into the rock.
function causeway(p, st, L, skip) {
  const D = 0.62, R3 = Math.sqrt(3), [tx, tz] = st.tower, R = rng(hash3(st.x | 0, st.z | 0, 91));
  const cols = ["#3a3f46", "#454a52", "#33373d", "#4d5158", "#41464c"].map(C), c = Math.cos(L.face), s = Math.sin(L.face);
  const top = (x, z) => {
    let m = ground(x, z);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, gx = x + Math.cos(a) * 2, gz = z + Math.sin(a) * 2; if (at(gx, gz).W > 0) m = Math.max(m, ground(gx, gz)); }
    return m;
  };
  p.frame(st.x, 0, st.z, 0, 1, 0);
  const foot = WATER_Y - 0.6;
  let n = 0;
  for (const [ox, oz] of [[0.5, 0.5], [1, 1]]) {
    for (let i = Math.floor((tx - 28) / D); i <= (tx + 28) / D; i++) for (let j = Math.floor((tz - 28) / (R3 * D)); j <= (tz + 28) / (R3 * D); j++) {
      const x = (i + ox) * D, z = (j + oz) * R3 * D, dx = x - st.x, dz = z - st.z;
      const lx = c * dx - s * dz, lz = s * dx + c * dz;
      if (lz > -3.5 || Math.hypot(x - tx, z - tz) > 26 || skip(lx, lz)) continue;
      const a = at(x, z), W = a.W, r = R();
      if (W > 1.7 || W < -2.6) continue;
      const g = ground(x, z), t = top(x, z);
      if (t < 1.4) continue;
      let y;
      if (W >= 0) {
        if (t - g > 0.3) y = Math.min(t - 0.05 - r * 0.3, g + 0.35 + 1.5 * R());
        else if (r < 0.1 && W < 0.8) y = g + 0.05 + R() * 0.12;
        else continue;
        if (y < g + 0.04) continue;
      } else {
        const k = 1 + W / 2.6;
        if (r < 0.3 + 0.45 * (1 - k)) continue;
        y = WATER_Y + 0.08 + Math.min(t - WATER_Y, 1.8) * k * (0.25 + 0.5 * R());
      }
      n++;
      p.add(HEX, dx, foot, dz, 0.69, y - foot, 0.69, cols[(r * 97) % cols.length | 0], STONE, 0, 0, PI / 6);
    }
  }
  return n;
}
// A low black skerry awash at its edges, weed round it and guano on its crown.
function basaltSkerry(p, x, z, yaw, v) {
  p.frame(x, WATER_Y, z, yaw, 1, v * 5);
  p.add(LUMP, 0, -0.04, 0, 3.3, 0.24, 2.4, C("#4b4a30"));
  p.add(LUMP, 0, 0.06, 0, 2.7, 0.62, 1.8, C("#3a3e44"), STONE);
  p.add(LUMP, 0.9, 0.04, 0.4, 1.3, 0.48, 1.0, C("#444950"), STONE);
  p.add(LUMP, 0.95, 0.24, 0.45, 0.5, 0.08, 0.4, C("#d9d6cc"), STONE);
}
// A grey seal hauled out, its head up to watch or laid down.
function seal(p, x, y, z, yaw, up, v) {
  const coat = shade(C("#5f5d5a"), 0.85 + 0.3 * v), pale = C("#9d978c"), dark = K.ink;
  p.frame(x, y, z, yaw, 1.15, v * 9);
  p.add(LUMP, 0, 0.18, 0, 0.52, 0.38, 1.3, coat);
  p.add(LUMP, 0, 0.1, 0.06, 0.46, 0.17, 1.05, pale);
  p.add(LUMP, 0, 0.13, -0.66, 0.26, 0.18, 0.5, coat);
  for (const sx of [-1, 1]) {
    p.add(LUMP, sx * 0.1, 0.07, -0.95, 0.16, 0.05, 0.26, coat, MATTE, 0, 0, sx * 0.4);
    p.add(LUMP, sx * 0.29, 0.07, 0.26, 0.24, 0.06, 0.13, coat, MATTE, 0, 0, sx * 0.5);
  }
  const [hy, hz] = up ? [0.62, 0.62] : [0.22, 0.72];
  if (up) p.add(LUMP, 0, 0.38, 0.5, 0.32, 0.42, 0.34, coat);
  p.add(BALL, 0, hy, hz, 0.27, 0.25, 0.32, coat);
  p.add(BALL, 0, hy - 0.03, hz + 0.15, 0.15, 0.12, 0.14, pale);
  p.add(BALL, 0, hy - 0.01, hz + 0.23, 0.05, 0.04, 0.03, dark);
  for (const sx of [-1, 1]) p.add(BALL, sx * 0.075, hy + 0.05, hz + 0.1, 0.05, 0.05, 0.04, dark);
}
// A puffin on the cliff top: black back, white front and cheeks, the bright beak and orange feet.
function puffin(p, x, z, yaw) {
  const orange = C("#e8662a");
  p.frame(x, ground(x, z), z, yaw, 1.2, x);
  p.add(BALL, 0, 0.16, -0.01, 0.15, 0.24, 0.15, K.ink);
  p.add(BALL, 0, 0.15, 0.03, 0.11, 0.18, 0.11, K.white);
  p.add(BALL, 0, 0.31, 0.01, 0.12, 0.11, 0.12, K.ink);
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.045, 0.31, 0.04, 0.035, 0.06, 0.05, C("#e9e6df"));
    p.add(BOX, sx * 0.03, 0.02, 0.03, 0.04, 0.02, 0.07, orange);
  }
  p.seg(0, 0.3, 0.055, 0, 0.29, 0.13, 0.06, orange, MATTE, 0, CONE);
  p.add(BOX, 0, 0.3, 0.075, 0.03, 0.045, 0.01, C("#3d4f6a"));
}

// ---- stations -------------------------------------------------------------------
const RING = 11.3;
// Houses turn their faces to the glen's eye (+z); the gate always opens towards the crossroads.
const faceOf = st => Math.atan2(Math.sin(st.yaw), Math.abs(Math.cos(st.yaw)));
// Where each of a house's three agents works: [lx, lz, turn, seat?], in the order the house lists them.
const SPOTS = {
  observatory: { house: [0, -3.5], agents: [[3.2, 1.6, HALF + 0.35], [-3.4, 2.2, 0.2], [-5.6, 0.6, 0.5]] },
  manor: { house: [0, -3.4], mirror: true, agents: [[-2.0, -4.0, 0], [4.95, -3.4, -HALF], [-3.75, -5.7, HALF - 0.35, "wing"]] },
  smithy: { house: [-2.5, -7.5], agents: [[6.0, -1.2, -HALF + 0.35], [-5.1, -6.3, 0], [-6.6, 2.5, -1.0]] },
  tearoom: { house: [0, -3.2], mirror: true, agents: [[-3.0, -2.7, 0, "chair"], [6.4, 4.7, 0], [1.7, -5.25, 0]] },
  press: { house: [0, -3.4], agents: [[3.4, -4.95, 0.15, "wing"], [0.3, -5.15, 0], [3.6, 2.6, -0.4]] },
  lighthouse: { house: [-5.0, -1.2], agents: [[1.6, -10.0, PI + 0.3], [-5.5, -1.75, 0, "chair"], [6.1, 0.9, -2.03]] },
  painter: { house: [0, -3], agents: [[-2.7, -4.85, PI - 0.6], [9.5, 5.5, 1.0], [18.4, 2.0, HALF + 1.2]] },
  estate: { house: [-3.5, -6.0], agents: [[-2.6, -7.25, 0], [6.0, -5.1, 1.55], [5.3, 5.2, 0.88]] },
  garden: { house: [-4.6, -8.0], agents: [[-6.0, -8.3, 0], [5.69, -4.26, 2.356], [-0.6, -3.8, PI - 0.55]] },
  curio: { house: [-1.2, -5.7], agents: [[-2.2, -5.1, 0], [4.9, -3.6, 0], [2.6, 3.2, -0.4]] },
  camp: { house: [0, -5.5], mirror: true, agents: [[-4.6, 5.0, -1.08], [6.8, -3.4, -0.3], [2.2, 3.6, -0.5]] },
};
// Where things stand around a station, shared by the statics and the living world.
// agents[slot] = [x, z, yaw, seated]; seats = [kind, x, z, yaw].
export function stationLayout(st) {
  if (st.layout) return st.layout;
  const f = faceOf(st), S = SPOTS[st.id], c = Math.cos(f), s = Math.sin(f);
  const at = (lx, lz) => [st.x + c * lx + s * lz, st.z - s * lx + c * lz];
  const gr = st.outline ? outlineRay(st, Math.sin(st.yaw - f), Math.cos(st.yaw - f)) : RING;
  const L = { face: f, at, house: at(...S.house), gateA: st.yaw, gateR: gr, gate: [st.x + Math.sin(st.yaw) * gr, st.z + Math.cos(st.yaw) * gr], seats: [], agents: [] };
  const sit = (x, z, yaw) => L.agents.push([x - Math.cos(yaw) * 0.32, z + Math.sin(yaw) * 0.32, yaw, true]);
  // A mirrored spot flips x so its rooms sit the same way round however the house faces.
  const mm = S.mirror ? (Math.sin(f) > 0 ? 1 : -1) : 1;
  for (const [lx, lz, turn, seat] of S.agents) {
    const [x, z] = at(mm * lx, lz), yaw = f + mm * turn;
    if (seat) L.seats.push([seat, x, z, yaw]);
    if (seat === "bench") sit(x, z, yaw);
    else L.agents.push([x, z, yaw, !!seat]);
  }
  L.agent = L.agents[0];
  if (st.id === "estate") { L.pen = [...at(8.2, 7.6), 3.2]; L.dog = [...at(4.5, 5.9), f + 1.2, 2]; }
  if (st.id === "curio") L.bike = [...at(3.6, 3.2), f + HALF, 2, C("#2f4a3a"), true];
  st.layout = L;
  return L;
}
const place = (p, L, lx, lz, yaw = 0, phase = 0) => { const [x, z] = L.at(lx, lz); return p.frame(x, ground(x, z), z, L.face + yaw, 1, phase); };
// A point `d` ahead of (and `side` to the right of) an agent.
const ahead = (L, i, d, side = 0) => {
  const [x, z, yaw] = L.agents[i];
  return [x + Math.sin(yaw) * d + Math.cos(yaw) * side, z + Math.cos(yaw) * d - Math.sin(yaw) * side];
};
const facing = (L, i) => L.agents[i][2];

// ---- house furniture ------------------------------------------------------------
function chair(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw);
  p.add(BOX, 0, 0.46, 0, 0.46, 0.05, 0.44, K.plank);
  for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) p.add(BOX, lx, 0.22, lz, 0.045, 0.45, 0.045, K.oak);
  for (const lx of [-0.19, 0.19]) p.add(BOX, lx, 0.72, -0.2, 0.045, 0.52, 0.045, K.oak);
  p.add(BOX, 0, 0.92, -0.2, 0.44, 0.1, 0.035, K.oak);
  p.add(BOX, 0, 0.7, -0.2, 0.42, 0.05, 0.03, K.oak);
  p.add(BOX, 0, 0.49, 0.01, 0.4, 0.012, 0.36, K.check);
  p.block(0, 0, 0.3, 0.3);
}
// Props laid out on a table (the frame is the table's own; its top is at 0.88).
function dress(p, kind) {
  const T = 0.885;
  if (kind === "chart") {
    p.add(BOX, 0, T, 0, 1.1, 0.01, 0.7, C("#e8dcbc"));
    for (let k = 0; k < 5; k++) p.add(BOX, -0.25 + k * 0.12, T + 0.007, -0.08 + (k % 2) * 0.14, 0.46 - k * 0.06, 0.004, 0.012, C("#5a86b5"), MATTE, 0, 0, 0.5 + k * 0.35);
    p.add(LUMP, 0.18, T + 0.008, 0.05, 0.16, 0.004, 0.1, C("#c9d8a8"));
    p.add(CYL, 0.38, T, 0.2, 0.17, 0.035, 0.17, K.brass);
    p.add(CYL, 0.38, T + 0.035, 0.2, 0.13, 0.004, 0.13, K.cloth);
    p.seg(-0.35, T + 0.01, 0.22, -0.22, T + 0.13, 0.12, 0.012, K.steel);
    p.seg(-0.08, T + 0.01, 0.22, -0.22, T + 0.13, 0.12, 0.012, K.steel);
    p.add(CYL, -0.52, T + 0.04, -0.26, 0.08, 0.72, 0.08, K.paper, MATTE, 0, 0, 0, 0, -HALF);
  } else if (kind === "weather") {
    p.add(BOX, -0.1, T, 0, 0.9, 0.01, 0.6, C("#eef0e6"));
    for (let k = 0; k < 3; k++) p.add(TORUS, -0.22 + k * 0.05, T + 0.008, 0.02, 0.16 + k * 0.14, 0.16 + k * 0.14, 0.04, C("#5a86b5"), MATTE, 0, 0, 0, HALF);
    p.add(BOX, 0.12, T + 0.009, -0.16, 0.18, 0.004, 0.012, K.red, MATTE, 0, 0, -0.5);
    p.add(CYL, 0.46, T, 0.12, 0.08, 0.16, 0.08, K.oak);
    p.add(CYL, 0.46, T + 0.24, 0.08, 0.3, 0.04, 0.3, K.brass, MATTE, 0, 0, 0, HALF);
    p.add(CYL, 0.46, T + 0.24, 0.115, 0.24, 0.01, 0.24, K.cloth, MATTE, 0, 0, 0, HALF);
    p.add(BOX, 0.47, T + 0.27, 0.13, 0.012, 0.1, 0.006, K.ink, MATTE, 0, 0, 0, 0, -0.6);
  } else if (kind === "story") {
    const cards = [C("#f7f3e8"), C("#f1e3c4"), C("#e8d0cc"), C("#d8e4ec"), C("#f7f3e8"), C("#e3ecd6")];
    for (let k = 0; k < 6; k++) {
      const x = -0.5 + (k % 3) * 0.5, z = -0.17 + ((k / 3) | 0) * 0.34, r = k % 2 ? 0.05 : -0.04;
      p.add(BOX, x, T + 0.005, z, 0.36, 0.008, 0.24, cards[k], MATTE, 0, 0, r);
      for (let j = 0; j < 3; j++) p.add(BOX, x - 0.03, T + 0.01, z - 0.06 + j * 0.055, 0.24 - j * 0.05, 0.003, 0.014, K.ink, MATTE, 0, 0, r);
    }
    for (const sx of [-0.78, 0.78]) {
      p.add(CYL, sx, T, 0.3, 0.12, 0.02, 0.12, K.brass);
      p.add(CYL, sx, T, 0.3, 0.035, 0.16, 0.035, K.brass);
      p.add(CYL, sx, T + 0.16, 0.3, 0.045, 0.17, 0.045, K.cloth);
      p.add(BALL, sx, T + 0.36, 0.3, 0.018, 0.034, 0.018, K.warm, GLOW, 0, 1);
      p.glow(sx, T + 0.37, 0.3, 0.9, K.warm, 0.7);
    }
  } else if (kind === "org") {
    p.add(BOX, 0, T, 0, 1.0, 0.008, 0.62, K.paper);
    const nodes = [[0, -0.18], [-0.3, 0.02], [0, 0.02], [0.3, 0.02], [-0.4, 0.2], [-0.2, 0.2], [0.2, 0.2], [0.4, 0.2]];
    const cols = [K.check, C("#3f6e9e"), C("#7a8f6a"), C("#d8b440")];
    for (const [a, b] of [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [3, 6], [3, 7]]) p.seg(nodes[a][0], T + 0.008, nodes[a][1], nodes[b][0], T + 0.008, nodes[b][1], 0.008, K.ink);
    nodes.forEach(([x, z], k) => p.add(BOX, x, T + 0.012, z, 0.13, 0.008, 0.085, cols[k < 1 ? 0 : k < 4 ? 1 : 2 + (k % 2)]));
    p.add(CYL, 0.4, T, -0.22, 0.15, 0.01, 0.15, K.cloth);
    p.add(CYL, 0.4, T + 0.01, -0.22, 0.085, 0.065, 0.085, K.cloth);
    p.add(CYL, 0.4, T + 0.071, -0.22, 0.07, 0.003, 0.07, K.tea);
  } else if (kind === "plan") {
    p.add(BOX, 0, T, 0, 1.15, 0.008, 0.78, C("#efe6cf"));
    for (const [x, z, w, d, c] of [[-0.29, -0.17, 0.42, 0.3, "#b9cf8f"], [0.17, -0.19, 0.4, 0.26, "#d9c77a"], [-0.27, 0.18, 0.38, 0.3, "#9fbf7a"], [0.2, 0.16, 0.44, 0.32, "#c8d9a0"]])
      p.add(BOX, x, T + 0.006, z, w, 0.005, d, C(c));
    p.seg(-0.53, T + 0.012, -0.01, 0.53, T + 0.012, 0.01, 0.014, K.oak);
    p.seg(-0.04, T + 0.012, -0.36, -0.02, T + 0.012, 0.36, 0.014, K.oak);
    p.add(BOX, -0.3, T + 0.035, -0.15, 0.08, 0.05, 0.06, K.lime);
    p.add(BOX, 0.22, T + 0.035, 0.15, 0.08, 0.05, 0.06, K.lime);
    p.add(BOX, 0.46, T + 0.012, 0.33, 0.5, 0.012, 0.05, K.plank, MATTE, 0, 0, 0.3);
  } else if (kind === "watches") {
    p.add(BOX, -0.15, T + 0.02, 0, 0.62, 0.04, 0.4, K.navy);
    p.add(BOX, -0.15, T + 0.042, 0, 0.56, 0.004, 0.34, C("#5b2f3a"));
    for (let k = 0; k < 6; k++) {
      const x = -0.35 + (k % 3) * 0.2, z = -0.08 + ((k / 3) | 0) * 0.16;
      p.add(CYL, x, T + 0.044, z, 0.095, 0.018, 0.095, k % 2 ? K.gold : K.steel);
      p.add(CYL, x, T + 0.05, z, 0.075, 0.016, 0.075, k % 3 ? K.cloth : K.ink);
    }
    p.add(CYL, 0.34, T, 0.12, 0.075, 0.07, 0.075, K.ink);
    p.add(BOX, 0.36, T + 0.05, -0.15, 0.22, 0.1, 0.15, K.oak);
    p.add(BOX, 0.36, T + 0.12, -0.23, 0.22, 0.14, 0.012, K.oak, MATTE, 0, 0, 0, -0.3);
  } else if (kind === "pourover") {
    p.add(BOX, -0.36, T + 0.09, 0, 0.14, 0.18, 0.14, K.oak);
    p.add(CYL, -0.36, T + 0.18, 0, 0.1, 0.07, 0.1, K.brass);
    p.seg(-0.36, T + 0.25, 0, -0.24, T + 0.28, 0.06, 0.015, K.iron);
    p.add(BOX, 0.05, T + 0.01, 0, 0.2, 0.02, 0.2, K.iron);
    p.add(CYL, 0.05, T + 0.02, 0, 0.15, 0.15, 0.15, C("#d8e4ec"));
    p.add(CYL, 0.05, T + 0.025, 0, 0.13, 0.06, 0.13, K.coffee);
    p.add(CONE, 0.05, T + 0.28, 0, 0.18, 0.11, 0.18, K.cloth, MATTE, 0, 0, 0, 0, PI);
    p.add(LUMP, 0.38, T + 0.11, -0.06, 0.09, 0.12, 0.065, C("#b98d5c"));
    for (let k = 0; k < 5; k++) p.add(BALL, 0.3 + (k % 3) * 0.05, T + 0.012, 0.12 + (k % 2) * 0.04, 0.016, 0.012, 0.012, K.coffee);
  }
}
function noticeBoard(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw);
  for (const sx of [-0.58, 0.58]) p.add(BOX, sx, 0.78, 0, 0.08, 1.56, 0.08, K.oak);
  p.add(BOX, 0, 1.18, 0, 1.2, 0.8, 0.05, K.plank);
  p.add(ROOF, 0, 1.58, 0, 0.32, 0.2, 1.42, K.slate, MATTE, 0, 0, HALF);
  const sheets = [[-0.32, 1.24, C("#eef0e6")], [0.05, 1.3, C("#f6e9a8")], [0.36, 1.1, C("#d8e4ec")], [-0.12, 0.96, K.paper]];
  sheets.forEach(([sx, sy, c], k) => {
    p.add(BOX, sx, sy, 0.035, 0.32, 0.34, 0.008, c, MATTE, 0, 0, 0, 0, (k % 2 ? 0.06 : -0.05));
    p.add(BALL, sx, sy + 0.14, 0.045, 0.02, 0.02, 0.02, K.red);
  });
  for (let k = 0; k < 3; k++) p.add(TORUS, -0.32, 1.24, 0.042, 0.08 + k * 0.08, 0.08 + k * 0.08, 0.03, C("#5a86b5"));
  p.block(0, 0, 0.62, 0.12);
}
function heather(p, x, z, seed) {
  p.frame(x, ground(x, z), z, seed);
  for (let k = 0; k < 6; k++) {
    const a = k * 2.4 + seed, r = 0.12 + (k % 3) * 0.2;
    p.add(LUMP, Math.cos(a) * r, 0.14, Math.sin(a) * r, 0.3, 0.2, 0.27, HEATHER[(k + seed) % 3], LEAF, 0.2);
  }
}
// A cart wheel in its own plane (local xy): elm felloes shod with an iron tyre, a dozen spokes into the hub.
function cartWheel(p, lx, ly, lz, d, yaw = 0, pitch = 0, roll = 0) {
  const r = d / 2, n = 14, dA = TAU / n, wood = C("#9a7650"), len = 2 * r * Math.sin(dA / 2) + 0.01;
  p.push(lx, ly, lz, yaw, pitch, roll);
  for (let k = 0; k < n; k++) {
    const th = k * dA + dA / 2, c = Math.cos(th), sn = Math.sin(th);
    p.add(BOX, (r - 0.075) * c, (r - 0.075) * sn, 0, len, 0.11, 0.09, k % 2 ? wood : shade(wood, 0.92), MATTE, 0, 0, 0, 0, th - HALF);
    p.add(BOX, (r - 0.005) * c, (r - 0.005) * sn, 0, len + 0.01, 0.025, 0.1, K.iron, MATTE, 0, 0, 0, 0, th - HALF);
  }
  for (let k = 0; k < 12; k++) { const th = (k * TAU) / 12; p.seg(Math.cos(th) * 0.07, Math.sin(th) * 0.07, 0, Math.cos(th) * (r - 0.11), Math.sin(th) * (r - 0.11), 0, 0.04, wood); }
  p.seg(0, 0, -0.13, 0, 0, 0.13, 0.17, shade(wood, 0.85));
  for (const z of [-0.14, 0.11]) p.seg(0, 0, z, 0, 0, z + 0.03, 0.18, K.iron);
  p.pop();
}
function anvil(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw);
  p.add(CYL, 0, 0, 0, 0.46, 0.56, 0.46, K.oak);
  p.add(CYL, 0, 0.555, 0, 0.42, 0.012, 0.42, C("#c9a77a"));
  p.add(BOX, 0, 0.62, 0, 0.16, 0.12, 0.2, K.iron);
  p.add(BOX, -0.04, 0.73, 0, 0.42, 0.11, 0.22, K.iron);
  p.add(CONE, 0.17, 0.73, 0, 0.2, 0.26, 0.12, K.iron, MATTE, 0, 0, 0, 0, -HALF);
  p.solid(0, 0, 0.3);
}
function forge(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw);
  p.add(BOX, 0, 0.45, 0, 1.3, 0.9, 1.0, K.stone, STONE);
  p.add(BOX, 0, 0.92, 0.08, 0.9, 0.06, 0.6, K.iron);
  p.add(LUMP, 0, 0.98, 0.08, 0.3, 0.09, 0.2, K.coal, GLOW, 0, 1);
  p.add(BOX, 0, 1.6, -0.34, 0.86, 1.4, 0.32, K.stone, STONE);
  p.add(ROOF, 0, 1.55, -0.05, 0.75, 0.55, 1.1, K.stone, STONE, 0, 0, HALF);
  p.add(BOX, 0, 2.7, -0.34, 0.5, 0.9, 0.32, K.stone, STONE);
  p.chimney(0, 3.2, -0.34);
  p.add(LUMP, 0.95, 0.72, 0.1, 0.2, 0.07, 0.3, K.saddle);
  p.seg(0.95, 0.74, -0.22, 0.78, 0.86, -0.4, 0.05, K.oak);
  p.seg(0.5, 0.95, 0.25, 0.95, 0.72, 0.38, 0.04, K.iron);
  p.add(CYL, -0.95, 0, 0.2, 0.44, 0.42, 0.44, K.oak);
  p.add(CYL, -0.95, 0.4, 0.2, 0.38, 0.02, 0.38, C("#5a7a8a"));
  p.glow(0, 1.15, 0.35, 2.6, K.coal, 0.85);
  p.lamp(0, 0.6, 6, 0.7);
  p.block(0, 0, 0.7, 0.55);
}
function teaTable(p, x, z, yaw) {
  table(p, x, z, yaw, 1.0, 0.8);
  const blue = C("#3f6e9e");
  p.add(BOX, 0, 0.886, 0, 1.06, 0.012, 0.86, K.check);
  p.add(BOX, 0, 0.893, 0, 0.66, 0.008, 0.52, K.cloth);
  p.add(BALL, 0.2, 0.99, 0.05, 0.11, 0.1, 0.11, blue);
  p.add(BALL, 0.2, 1.1, 0.05, 0.04, 0.03, 0.04, blue);
  p.seg(0.29, 0.98, 0.05, 0.38, 1.05, 0.05, 0.03, blue);
  p.add(TORUS, 0.09, 1.0, 0.05, 0.12, 0.12, 0.2, blue, MATTE, 0, 0, HALF);
  for (const [cx, cz] of [[-0.25, -0.2], [-0.05, 0.25]]) {
    p.add(CYL, cx, 0.895, cz, 0.16, 0.012, 0.16, K.cloth);
    p.add(CYL, cx, 0.905, cz, 0.09, 0.07, 0.09, K.cloth);
    p.add(CYL, cx, 0.97, cz, 0.075, 0.004, 0.075, K.tea);
  }
  p.add(CYL, -0.3, 0.895, 0.12, 0.3, 0.012, 0.3, K.cloth);
  for (const [sx, sz] of [[-0.36, 0.09], [-0.25, 0.17]]) {
    p.add(LUMP, sx, 0.935, sz, 0.06, 0.04, 0.06, C("#d9a85f"));
    p.add(BALL, sx, 0.97, sz, 0.035, 0.012, 0.035, K.red);
  }
}
function chalkboard(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw);
  for (const back of [0, 1]) {
    p.push(0, 0, back ? -0.17 : 0.17, back ? PI : 0, -0.17, 0, 1);
    p.add(BOX, 0, 0.5, 0, 0.62, 1.0, 0.04, K.oak);
    p.add(BOX, 0, 0.55, 0.022, 0.52, 0.8, 0.01, C("#2e3a34"));
    if (!back) for (let k = 0; k < 4; k++) p.add(BOX, -0.04 + (k % 2) * 0.05, 0.82 - k * 0.15, 0.03, 0.34 - (k % 3) * 0.07, 0.026, 0.006, K.cloth);
    p.pop();
  }
  p.block(0, 0, 0.35, 0.25);
}
function bunting(p, x0, x1, y, z, sag, y1 = y) {
  const cols = [K.check, K.cloth, K.sage, C("#e9b44c"), C("#3f6e9e")], n = Math.round((x1 - x0) / 0.5), Y = t => y + (y1 - y) * t - sag * Math.sin(PI * t);
  for (let k = 0; k < n; k++) {
    const a = x0 + (k / n) * (x1 - x0), b = x0 + ((k + 1) / n) * (x1 - x0);
    p.seg(a, Y(k / n), z, b, Y((k + 1) / n), z, 0.014, K.oak);
    p.add(CONE, (a + b) / 2, Y((k + 0.5) / n) - 0.01, z, 0.22, 0.26, 0.02, cols[k % 5], MATTE, 0.15, 0, 0, 0, PI);
  }
}
// Bunting strung between two world points at two heights.
function garland(p, a, b, ya, yb, sag) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  p.frame(a[0], 0, a[1], Math.atan2(-dz, dx)).anchor(a[0] + dx / 2, a[1] + dz / 2, 0);
  bunting(p, 0, Math.hypot(dx, dz), ya, 0, sag, yb);
}
// A spindle-backed rocking chair with a plaid over its back, facing local +z.
function rocker(p, x, z, yaw) {
  const plaid = C("#9a3b34");
  p.frame(x, ground(x, z), z, yaw, 1, x);
  for (const s of [-1, 1]) {
    const rx = s * 0.22;
    p.seg(rx, 0.07, 0.46, rx, 0.02, 0.12, 0.04, K.oak);
    p.seg(rx, 0.02, 0.12, rx, 0.02, -0.26, 0.04, K.oak);
    p.seg(rx, 0.02, -0.26, rx, 0.09, -0.52, 0.04, K.oak);
    for (const lz of [0.2, -0.2]) p.seg(s * 0.2, 0.02, lz, s * 0.2, 0.46, lz, 0.04, K.oak);
    p.seg(s * 0.2, 0.46, -0.2, s * 0.21, 1.22, -0.36, 0.045, K.oak);
    p.seg(s * 0.22, 0.46, 0.2, s * 0.23, 0.66, 0.22, 0.035, K.oak);
    p.seg(s * 0.23, 0.67, 0.24, s * 0.21, 0.69, -0.27, 0.045, K.oak);
  }
  p.add(BOX, 0, 0.47, 0, 0.46, 0.05, 0.46, K.oak);
  p.add(BOX, 0, 0.51, 0.01, 0.4, 0.05, 0.4, K.check, WOOL);
  for (let k = -2; k <= 2; k++) p.seg(k * 0.075, 0.5, -0.22, k * 0.075, 1.12, -0.34, 0.022, K.oak);
  p.seg(-0.23, 1.16, -0.35, 0.23, 1.16, -0.35, 0.06, K.oak);
  p.add(BOX, 0.04, 0.9, -0.38, 0.4, 0.52, 0.04, plaid, WOOL, 0, 0, 0, -0.19);
  for (const ly of [0.78, 1.0]) p.add(BOX, 0.04, ly, -0.405, 0.41, 0.03, 0.01, K.cream, MATTE, 0, 0, 0, -0.19);
  p.add(BOX, -0.06, 0.9, -0.405, 0.03, 0.52, 0.01, K.navy, MATTE, 0, 0, 0, -0.19);
  p.block(0, 0, 0.3, 0.42);
}
// Hollyhocks: a tall stem of cup flowers, opening from the bottom up.
const HOLLY = [C("#e58fb0"), C("#f3e3c8"), C("#7a2a3a"), C("#d9607a"), C("#f0c75a")];
function hollyhock(p, x, z, v) {
  const R = rng(((v * 1e4) | 0) + 7), ht = 1.5 + R() * 0.8, col = HOLLY[(R() * HOLLY.length) | 0];
  p.frame(x, ground(x, z), z, R() * TAU, 1, v * 9);
  p.add(LUMP, 0, 0.14, 0, 0.32, 0.2, 0.3, LEAVES[1], LEAF, 0.2);
  p.add(CYL, 0, 0, 0, 0.04, ht, 0.04, K.leafDark, LEAF, 0.6);
  for (let k = 0; k < 10; k++) {
    const u = k / 10, a = k * 2.4, r = 1 - 0.55 * u, y = 0.55 + u * (ht - 0.6);
    p.add(BALL, Math.cos(a) * 0.07, y, Math.sin(a) * 0.07, 0.085 * r, 0.06 * r, 0.085 * r, u > 0.75 ? LEAVES[2] : col, PUFF, 0.6);
  }
}
// A red K6 telephone box, glazed all round, its sign lit at night.
function phoneBox(p, x, z, yaw) {
  const red = C("#b8262b");
  p.frame(x, ground(x, z), z, yaw, 1, x);
  p.add(BOX, 0, 0.05, 0, 1.04, 0.1, 1.04, K.stone, STONE);
  p.add(BOX, 0, 0.27, 0, 0.9, 0.34, 0.9, red);
  p.add(BOX, 0, 1.3, 0, 0.74, 1.6, 0.74, C("#3a302c"));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, sx * 0.43, 1.25, sz * 0.43, 0.14, 2.3, 0.14, red);
  p.add(BOX, 0, 2.22, 0, 0.92, 0.22, 0.92, red);
  p.add(BOX, 0, 2.36, 0, 0.98, 0.07, 0.98, red);
  p.add(BALL, 0, 2.38, 0, 0.5, 0.2, 0.5, red);
  p.add(BALL, 0, 2.6, 0, 0.06, 0.05, 0.06, red);
  for (let r = 0; r < 4; r++) {
    p.push(0, 0, 0, r * HALF);
    p.add(BOX, 0, 1.3, 0.4, 0.72, 1.6, 0.02, K.pane, GLOW, 0, 0.6);
    for (const bx of [-0.12, 0.12]) p.add(BOX, bx, 1.3, 0.415, 0.035, 1.6, 0.02, red);
    for (let k = 1; k < 8; k++) p.add(BOX, 0, 0.5 + k * 0.2, 0.415, 0.72, 0.035, 0.02, red);
    p.add(BOX, 0, 2.22, 0.465, 0.6, 0.12, 0.01, K.cloth, GLOW, 0, 1);
    p.add(BOX, 0, 2.22, 0.472, 0.42, 0.025, 0.005, K.ink);
    p.pop();
  }
  p.add(BOX, 0.3, 1.2, 0.47, 0.03, 0.2, 0.04, K.brass);
  p.glow(0, 1.5, 0, 1.0, K.warm, 0.3);
  p.block(0, 0, 0.52, 0.52);
}
// A plank picnic table with its benches on A-frames.
function picnic(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw, 1, x + z);
  p.add(BOX, 0, 0.74, 0, 1.8, 0.05, 0.72, K.plank);
  for (const s of [-1, 1]) p.add(BOX, 0, 0.44, s * 0.62, 1.8, 0.05, 0.26, K.plank);
  for (const sx of [-0.62, 0.62]) {
    for (const s of [-1, 1]) p.seg(sx, 0, s * 0.74, sx, 0.74, s * 0.08, 0.06, K.wood);
    p.add(BOX, sx, 0.4, 0, 0.06, 0.06, 1.5, K.wood);
  }
  p.block(0, 0, 0.9, 0.76);
}
// A striped deckchair, its sitter facing local +z.
function deckchair(p, x, z, yaw, col) {
  p.frame(x, ground(x, z), z, yaw, 1, x);
  for (const s of [-1, 1]) {
    p.seg(s * 0.29, 0, 0.42, s * 0.29, 0.92, -0.42, 0.035, K.wood);
    p.seg(s * 0.31, 0, -0.5, s * 0.31, 0.46, 0.22, 0.035, K.wood);
  }
  p.seg(-0.3, 0.92, -0.42, 0.3, 0.92, -0.42, 0.03, K.wood);
  p.seg(-0.32, 0.44, 0.2, 0.32, 0.44, 0.2, 0.03, K.wood);
  for (const [y0, z0, y1, z1] of [[0.9, -0.4, 0.3, 0.06], [0.3, 0.06, 0.43, 0.2]]) {
    const len = Math.hypot(y1 - y0, z1 - z0), P = -Math.atan2(y1 - y0, z1 - z0);
    for (let k = 0; k < 5; k++) p.add(BOX, -0.22 + k * 0.11, (y0 + y1) / 2, (z0 + z1) / 2, 0.11, 0.015, len, k % 2 ? K.cream : col, MATTE, 0.05, 0, 0, P);
  }
  p.block(0, 0, 0.32, 0.45);
}
// A slatted seat built round a tree trunk, backs to the bark.
function treeSeat(p, x, z, r) {
  p.frame(x, ground(x, z), z, 0, 1, x);
  const w = 2 * r * Math.tan(PI / 8);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) * TAU) / 8;
    p.push(Math.sin(a) * r, 0, Math.cos(a) * r, a);
    for (const lz of [-0.12, 0, 0.12]) p.add(BOX, 0, 0.44, lz, w + 0.12, 0.04, 0.1, K.plank);
    p.add(BOX, 0, 0.22, 0.12, 0.06, 0.44, 0.06, K.wood);
    p.add(BOX, 0, 0.7, -0.2, w, 0.22, 0.04, K.plank, MATTE, 0, 0, 0, -0.1);
    p.pop();
  }
  p.solid(0, 0, r + 0.25);
}
function narrowboat(p, x, z, yaw) {
  p.frame(x, WATER_Y, z, yaw);
  const hull = C("#2a2f2c"), cabin = C("#2f5a3a"), top = C("#a8643a"), line = C("#e9c04a");
  p.add(BOX, 0, 0.15, -0.2, 1.8, 0.6, 8.0, hull);
  p.add(CONE, 0, 0.15, 3.8, 1.8, 0.95, 0.6, hull, MATTE, 0, 0, 0, HALF);
  p.add(BALL, 0, 0.15, -4.2, 0.9, 0.3, 0.45, hull);
  p.add(BOX, 0, 0.47, -0.2, 1.84, 0.05, 8.0, line);
  p.add(BOX, 0, 0.92, -0.7, 1.5, 0.9, 6.0, cabin);
  p.add(BOX, 0, 1.2, -0.7, 1.52, 0.06, 6.02, line);
  p.add(BOX, 0, 1.39, -0.7, 1.58, 0.06, 6.12, top);
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
    const zz = -3.1 + k * 1.15;
    p.add(BALL, s * 0.755, 0.9, zz, 0.02, 0.12, 0.12, K.brass);
    p.add(BALL, s * 0.765, 0.9, zz, 0.015, 0.085, 0.085, K.warm, GLOW, 0, 1);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) p.add(BALL, s * 0.76, 0.72 + (k % 2) * 0.1, 1.85 + k * 0.12, 0.02, 0.06, 0.06, [K.red, C("#f2a7c6"), C("#f6d55c"), K.red][k]);
  p.add(CYL, 0, 1.42, -2.3, 0.13, 0.55, 0.13, K.iron);
  p.add(CYL, 0, 1.75, -2.3, 0.15, 0.05, 0.15, K.brass);
  p.chimney(0, 2.0, -2.3);
  p.add(BOX, 0.2, 1.53, 0.6, 0.34, 0.22, 0.3, C("#c49a64"));
  p.add(BOX, -0.25, 1.5, 0.95, 0.3, 0.16, 0.26, C("#d9b98a"), MATTE, 0, 0, 0.3);
  p.add(CYL, -0.3, 1.42, -0.4, 0.22, 0.18, 0.22, K.pot);
  p.add(LUMP, -0.3, 1.64, -0.4, 0.14, 0.1, 0.14, LEAVES[1], LEAF, 0.2);
  p.seg(0, 0.55, -4.45, 0, 1.15, -5.0, 0.05, K.oak);
  p.add(BALL, 0, 1.15, -5.0, 0.05, 0.05, 0.05, K.brass);
  p.glow(0, 1.0, -0.7, 4.5, K.warm, 0.5);
  p.block(0, 0, 1.0, 4.6);
}
function lectern(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw + PI);
  p.add(BOX, 0, 0.03, 0, 0.5, 0.06, 0.4, K.oak);
  p.add(BOX, 0, 0.48, 0, 0.16, 0.9, 0.16, K.oak);
  p.add(BOX, 0, 0.97, 0, 0.56, 0.05, 0.42, K.oak, MATTE, 0, 0, 0, 0.3);
  p.add(BOX, 0, 0.997, 0.005, 0.42, 0.01, 0.3, K.paper, MATTE, 0, 0, 0, 0.3);
  p.add(CYL, 0.22, 0.96, -0.14, 0.05, 0.2, 0.05, K.cloth);
  p.add(BALL, 0.22, 1.19, -0.14, 0.02, 0.036, 0.02, K.warm, GLOW, 0, 1);
  p.glow(0.22, 1.2, -0.14, 0.8, K.warm, 0.7);
  p.solid(0, 0, 0.3);
}
// A gilt salon chair with a velvet seat and an oval back, facing +z.
function salonChair(p, x, z, yaw) {
  const velvet = C("#8a2a2e");
  p.frame(x, ground(x, z), z, yaw, 1, x + z);
  for (const [lx, lz] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) p.add(CYL, lx, 0, lz, 0.045, 0.44, 0.045, K.gold);
  p.add(BOX, 0, 0.45, 0, 0.44, 0.05, 0.42, K.gold);
  p.add(BALL, 0, 0.49, 0.01, 0.2, 0.05, 0.19, velvet, WOOL);
  for (const s of [-1, 1]) p.add(CYL, s * 0.17, 0.46, -0.19, 0.04, 0.34, 0.04, K.gold);
  p.add(CYL, 0, 0.88, -0.2, 0.4, 0.05, 0.5, K.gold, MATTE, 0, 0, 0, HALF);
  p.add(CYL, 0, 0.88, -0.18, 0.32, 0.04, 0.42, velvet, WOOL, 0, 0, 0, HALF);
  p.block(0, 0, 0.24, 0.24);
}
// A red deer standing still: a stag with his antlers up, or a hind grazing.
function standingDeer(p, x, z, yaw, stag) {
  const s = stag ? 1 : 0.88, coat = C(stag ? "#80513a" : "#8f6446"), dark = shade(coat, 0.7);
  p.frame(x, ground(x, z), z, yaw, s, x);
  for (const [lx, lz] of [[-0.13, 0.42], [0.13, 0.46], [-0.13, -0.42], [0.13, -0.46]]) {
    p.seg(lx, 0.98, lz, lx * 0.9, 0.42, lz + (lz > 0 ? 0.02 : -0.05), 0.09, coat);
    p.seg(lx * 0.9, 0.42, lz + (lz > 0 ? 0.02 : -0.05), lx * 0.9, 0.04, lz, 0.05, dark);
    p.add(BOX, lx * 0.9, 0.025, lz + 0.02, 0.06, 0.05, 0.08, K.hoof);
  }
  p.add(BALL, 0, 1.0, 0, 0.27, 0.3, 0.6, coat, WOOL);
  p.add(BALL, 0, 1.04, -0.52, 0.2, 0.22, 0.12, K.cream, WOOL);
  p.add(BALL, 0, 1.12, -0.6, 0.05, 0.08, 0.05, dark, WOOL);
  if (stag) {
    p.seg(0, 1.1, 0.45, 0, 1.52, 0.68, 0.24, coat, WOOL);
    p.seg(0, 1.04, 0.42, 0, 1.38, 0.62, 0.26, shade(coat, 0.62), WOOL);
    p.push(0, 1.6, 0.74, 0, 0.5);
  } else {
    p.seg(0, 1.08, 0.48, 0, 0.6, 0.84, 0.18, coat, WOOL);
    p.push(0, 0.46, 0.9, 0, 1.4);
  }
  p.add(BALL, 0, 0, 0, 0.12, 0.13, 0.16, coat, WOOL);
  p.add(BALL, 0, -0.03, 0.18, 0.07, 0.08, 0.12, shade(coat, 0.9), WOOL);
  p.add(BALL, 0, -0.03, 0.29, 0.04, 0.035, 0.03, K.ink);
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.08, 0.04, 0.08, 0.016, 0.016, 0.016, K.ink);
    p.add(BALL, sx * 0.13, 0.11, -0.04, 0.035, 0.07, 0.02, coat, WOOL, 0, 0, sx * 0.4, 0, sx * 0.9);
  }
  if (stag) {
    const horn = C("#b8a079");
    for (const sx of [-1, 1]) {
      p.seg(sx * 0.06, 0.1, -0.02, sx * 0.2, 0.42, -0.1, 0.035, horn);
      p.seg(sx * 0.2, 0.42, -0.1, sx * 0.32, 0.75, -0.04, 0.03, horn);
      p.seg(sx * 0.1, 0.18, -0.04, sx * 0.14, 0.26, 0.14, 0.022, horn);
      p.seg(sx * 0.2, 0.42, -0.1, sx * 0.26, 0.52, 0.08, 0.02, horn);
      p.seg(sx * 0.29, 0.66, -0.06, sx * 0.42, 0.8, -0.12, 0.018, horn);
      p.seg(sx * 0.31, 0.72, -0.05, sx * 0.3, 0.86, 0.04, 0.018, horn);
    }
  }
  p.pop();
  p.solid(0, 0, 0.5);
}
function signalMast(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw);
  p.add(CYL, 0, 0, 0, 0.6, 0.22, 0.6, K.stone, STONE);
  p.add(CYL, 0, 0, 0, 0.13, 5.6, 0.13, K.white);
  p.add(BALL, 0, 5.66, 0, 0.09, 0.09, 0.09, K.gold);
  p.add(BOX, 0, 4.6, 0, 2.1, 0.07, 0.07, K.white);
  p.seg(1.0, 4.58, 0, 1.0, 2.0, 0, 0.012, K.ink);
  const pairs = [[K.red, C("#f6d55c")], [C("#3a6db0"), K.white], [C("#f6d55c"), K.red], [K.white, C("#3a6db0")], [K.red, K.white]];
  pairs.forEach(([a, b], k) => {
    const y = 4.32 - k * 0.48;
    p.add(BOX, 1.22, y, 0, 0.42, 0.34, 0.02, a, MATTE, 0.15);
    p.add(BOX, 1.22 + (k % 2 ? 0 : 0.1), y, 0.012, k % 2 ? 0.42 : 0.2, k % 2 ? 0.12 : 0.34, 0.02, b, MATTE, 0.15);
  });
  p.solid(0, 0, 0.3);
}
// The canvas faces local +z; `pic` paints over it in the canvas's own frame (x ±0.37, y 0–0.62).
function easel(p, x, z, yaw, pic) {
  p.frame(x, ground(x, z), z, yaw);
  p.seg(-0.32, 0, 0.12, -0.04, 1.75, 0, 0.045, K.wood);
  p.seg(0.32, 0, 0.12, 0.04, 1.75, 0, 0.045, K.wood);
  p.seg(0, 0, -0.5, 0, 1.6, -0.03, 0.04, K.wood);
  p.add(BOX, 0, 0.88, 0.1, 0.72, 0.04, 0.1, K.wood);
  p.push(0, 0.9, 0.1, 0, -0.1, 0, 1);
  p.add(BOX, 0, 0.32, 0, 0.8, 0.62, 0.03, K.cloth);
  if (pic) pic(p);
  else {
    p.add(BOX, 0, 0.5, 0.018, 0.74, 0.22, 0.006, C("#bcd7e6"));
    p.add(BOX, -0.12, 0.37, 0.019, 0.5, 0.1, 0.006, C("#7a9a5a"));
    p.add(BOX, 0.18, 0.35, 0.02, 0.36, 0.08, 0.006, C("#5f8a4a"));
    p.add(BOX, 0, 0.22, 0.019, 0.74, 0.18, 0.006, C("#6f9fbf"));
    p.add(BOX, 0.1, 0.32, 0.024, 0.06, 0.05, 0.006, K.white);
  }
  p.pop();
  p.solid(0, 0, 0.3);
}
function desk(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw);
  for (const sx of [-0.5, 0.5]) p.add(BOX, sx, 0.42, 0.05, 0.36, 0.84, 0.56, K.oak);
  p.add(BOX, 0, 0.88, 0, 1.36, 0.06, 0.66, K.oak, MATTE, 0, 0, 0, -0.16);
  p.add(BOX, 0, 0.915, -0.01, 1.2, 0.01, 0.5, C("#3a5a3a"), MATTE, 0, 0, 0, -0.16);
  p.add(BOX, 0, 1.0, 0.28, 1.36, 0.05, 0.16, K.oak);
  p.add(BOX, -0.12, 0.95, -0.02, 0.38, 0.05, 0.28, K.oxblood, MATTE, 0, 0, 0.08, -0.16);
  p.add(BOX, 0.28, 0.95, -0.04, 0.32, 0.04, 0.24, K.navy, MATTE, 0, 0, -0.2, -0.16);
  p.add(CYL, -0.4, 1.025, 0.28, 0.08, 0.06, 0.08, K.ink);
  p.seg(-0.4, 1.06, 0.28, -0.32, 1.3, 0.22, 0.012, K.cloth);
  p.add(CYL, 0.48, 1.025, 0.28, 0.12, 0.03, 0.12, K.brass);
  p.add(CYL, 0.48, 1.05, 0.28, 0.04, 0.1, 0.04, K.brass);
  p.add(BALL, 0.48, 1.2, 0.28, 0.07, 0.08, 0.07, K.warm, GLOW, 0, 1);
  p.glow(0.48, 1.22, 0.28, 1.2, K.warm, 0.7);
  p.block(0, 0, 0.7, 0.36);
}
function raisedBed(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw);
  p.add(BOX, 0, 0.17, 0, 2.5, 0.34, 0.8, K.wood);
  p.add(BOX, 0, 0.35, 0, 2.38, 0.02, 0.68, K.soil);
  for (let k = 0; k < 6; k++) {
    const lx = -1.0 + k * 0.4;
    p.add(LUMP, lx, 0.42, -0.15, 0.14, 0.1, 0.13, LEAVES[k % 4], LEAF, 0.3);
    p.add(BALL, lx + 0.2, 0.44, 0.16, 0.12, 0.1, 0.12, k % 2 ? C("#9fc07a") : C("#6a9a4a"), LEAF, 0.2);
  }
  for (let k = 0; k < 4; k++) p.add(CONE, -0.95 + k * 0.6, 0.36, 0.02, 0.1, 0.22, 0.1, C("#7aa65a"), LEAF, 0.4);
  p.block(0, 0, 1.3, 0.45);
}
function beanPoles(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw);
  for (const sx of [-0.55, 0.55]) for (const sz of [-0.32, 0.32]) p.seg(sx, 0, sz, sx, 1.95, 0, 0.04, K.wood);
  p.seg(-0.7, 1.88, 0, 0.7, 1.88, 0, 0.04, K.wood);
  for (let k = 0; k < 10; k++) {
    const sx = k < 5 ? -0.55 : 0.55, y = 0.35 + (k % 5) * 0.32;
    p.add(LUMP, sx + (k % 2 ? 0.08 : -0.08), y, 0.02, 0.17, 0.15, 0.15, LEAVES[k % 4], LEAF, 0.4);
  }
  for (let k = 0; k < 6; k++) p.add(BALL, (k < 3 ? -0.55 : 0.55) + 0.14, 0.6 + (k % 3) * 0.42, 0.13, 0.04, 0.04, 0.04, C("#e9785d"));
  p.block(0, 0, 0.75, 0.4);
}
// A hen: a round body, a cocked tail, a red comb and yellow legs.
function hen(p, x, z, yaw, col) {
  p.frame(x, ground(x, z), z, yaw, 0.85, x * 3 + z);
  p.add(BALL, 0, 0.24, 0, 0.2, 0.17, 0.27, col, WOOL);
  p.add(BALL, 0, 0.36, -0.21, 0.09, 0.15, 0.08, shade(col, 0.82), WOOL, 0.2, 0, 0, -0.55);
  p.add(BALL, 0, 0.42, 0.17, 0.09, 0.1, 0.09, col, WOOL);
  p.add(BOX, 0, 0.53, 0.17, 0.025, 0.07, 0.11, K.red);
  p.add(BALL, 0, 0.36, 0.24, 0.022, 0.04, 0.02, K.red);
  p.add(CONE, 0, 0.42, 0.24, 0.05, 0.08, 0.05, K.gold, MATTE, 0, 0, 0, HALF);
  for (const sx of [-1, 1]) p.add(BALL, sx * 0.085, 0.45, 0.2, 0.015, 0.015, 0.015, K.dark);
  for (const sx of [-0.06, 0.06]) p.seg(sx, 0.11, 0.02, sx, 0, 0.05, 0.025, K.gorse);
}
// A WBC hive: white lifts that flare over each other, under a gabled roof.
function hive(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw, 1, x + z);
  const w = K.white;
  for (const sx of [-0.21, 0.21]) for (const sz of [-0.21, 0.21]) p.add(BOX, sx, 0.16, sz, 0.06, 0.32, 0.06, w);
  p.add(BOX, 0, 0.33, 0, 0.58, 0.05, 0.58, w);
  p.add(BOX, 0, 0.3, 0.42, 0.5, 0.03, 0.26, w, MATTE, 0, 0, 0, 0.35);
  p.add(BOX, 0, 0.42, 0.3, 0.32, 0.035, 0.01, K.dark);
  for (let k = 0; k < 4; k++) {
    const y0 = 0.36 + k * 0.17;
    p.add(BOX, 0, y0 + 0.09, 0, 0.56, 0.17, 0.56, shade(w, 0.97 + (k % 2) * 0.03));
    p.add(BOX, 0, y0 + 0.03, 0, 0.66, 0.05, 0.66, shade(w, 0.92));
  }
  p.add(BOX, 0, 1.08, 0, 0.62, 0.06, 0.62, w);
  p.add(ROOF, 0, 1.11, 0, 0.74, 0.22, 0.74, shade(w, 0.95));
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4, r = 0.12 + (k % 3) * 0.1;
    p.add(BALL, Math.cos(a) * r, 0.5 + (k % 4) * 0.12, 0.42 + Math.sin(a) * r * 0.5, 0.016, 0.012, 0.016, C("#3a2f1a"), MATTE, 1.2);
  }
  p.solid(0, 0, 0.4);
}
// An A-frame chalkboard of the family's week: seven columns, the clashes ringed in red, Saturday kept clear.
function weekBoard(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw, 1, x - z);
  const slate = C("#2e3a34"), chalk = [C("#f2a7c6"), C("#9cc7e8"), C("#f6e08a"), C("#b5dca0"), C("#efe8d8")];
  for (const back of [false, true]) {
    p.push(0, 0, back ? -0.24 : 0.24, back ? PI : 0, -0.14);
    for (const sx of [-0.66, 0.66]) p.add(BOX, sx, 0.85, 0, 0.05, 1.7, 0.05, K.oak);
    p.add(BOX, 0, 1.2, 0, 1.38, 1.0, 0.04, K.oak);
    p.add(BOX, 0, 1.2, 0.022, 1.26, 0.88, 0.01, slate);
    p.add(BOX, 0, 0.69, 0.05, 1.3, 0.03, 0.09, K.oak);
    if (!back) {
      for (const [k, c] of [[-0.3, 4], [0.1, 1], [0.35, 0]]) p.add(BOX, k, 0.715, 0.06, 0.07, 0.018, 0.018, chalk[c]);
      p.add(BOX, -0.18, 1.585, 0.03, 0.62, 0.035, 0.004, chalk[4]);
      p.add(BOX, 0, 1.53, 0.03, 1.12, 0.008, 0.004, chalk[4]);
      for (let d = 0; d < 7; d++) {
        const cx = -0.54 + d * 0.18;
        p.add(BOX, cx, 1.49, 0.03, 0.07, 0.022, 0.004, chalk[4]);
        if (d < 6) p.add(BOX, cx + 0.09, 1.12, 0.03, 0.005, 0.72, 0.004, shade(chalk[4], 0.7));
        if (d === 5) {
          p.add(CYL, cx, 1.22, 0.028, 0.07, 0.006, 0.07, chalk[2], MATTE, 0, 0, 0, HALF);
          for (let r = 0; r < 8; r++) p.add(BOX, cx + Math.cos((r * PI) / 4) * 0.06, 1.22 + Math.sin((r * PI) / 4) * 0.06, 0.03, 0.028, 0.006, 0.004, chalk[2], MATTE, 0, 0, 0, 0, (r * PI) / 4);
          continue;
        }
        const n = 1 + ((d * 7 + 3) % 3);
        for (let e = 0; e < n; e++) p.add(BOX, cx, 1.4 - e * 0.15 - ((d * 5) % 3) * 0.04, 0.03, 0.13, 0.045, 0.004, chalk[(d + e * 2) % 4]);
        if (d === 1 || d === 3) p.add(TORUS, cx, 1.4 - ((d * 5) % 3) * 0.04, 0.034, 0.2, 0.12, 0.1, K.red);
      }
    }
    p.pop();
  }
  p.block(0, 0, 0.72, 0.32);
}
// A scarecrow in an old tweed coat, straw at the cuffs; the crow on his arm isn't fooled.
function scarecrow(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw, 1, x - z);
  const coat = C("#5d6a4c"), crow = C("#1e1d1f");
  p.add(CYL, 0, 0, 0, 0.07, 1.75, 0.07, K.wood);
  p.add(BOX, 0, 1.3, 0, 1.3, 0.06, 0.06, K.wood);
  p.add(BOX, 0, 1.1, 0, 0.42, 0.56, 0.24, coat, WOOL, 0.3);
  p.add(BOX, 0, 1.31, 0, 1.08, 0.17, 0.2, coat, WOOL, 0.3);
  p.add(BOX, 0.1, 1.02, 0.125, 0.11, 0.11, 0.01, C("#b5473a"));
  p.add(BOX, -0.12, 1.2, 0.125, 0.012, 0.3, 0.01, K.dark);
  for (const sx of [-1, 1]) p.add(LUMP, sx * 0.6, 1.28, 0, 0.08, 0.11, 0.1, K.straw, WOOL, 0.6);
  p.add(LUMP, 0, 0.8, 0, 0.21, 0.1, 0.13, K.straw, WOOL, 0.5);
  p.add(BALL, 0, 1.58, 0, 0.15, 0.17, 0.15, C("#d9c48a"), WOOL);
  p.add(CYL, 0, 1.44, 0, 0.2, 0.04, 0.2, K.rope);
  for (const sx of [-0.05, 0.05]) p.add(BALL, sx, 1.62, 0.14, 0.022, 0.022, 0.01, K.dark);
  p.add(BOX, 0, 1.53, 0.145, 0.08, 0.012, 0.01, K.dark);
  p.add(CYL, 0, 1.69, 0, 0.5, 0.025, 0.5, K.straw);
  p.add(CYL, 0, 1.7, 0, 0.26, 0.16, 0.26, K.straw);
  p.add(CYL, 0, 1.72, 0, 0.27, 0.04, 0.27, K.red);
  p.push(0.46, 1.39, 0, -0.6);
  p.add(BALL, 0, 0.08, 0, 0.07, 0.07, 0.12, crow, WOOL);
  p.add(BALL, 0, 0.15, 0.09, 0.05, 0.05, 0.05, crow, WOOL);
  p.add(CONE, 0, 0.15, 0.13, 0.03, 0.07, 0.03, C("#3a3a3e"), MATTE, 0, 0, 0, HALF);
  p.add(BOX, 0, 0.07, -0.15, 0.06, 0.015, 0.1, crow, MATTE, 0, 0, 0, -0.3);
  p.pop();
  p.solid(0, 0, 0.3);
}
// A pear trained flat against the warm wall, three tiers of arms on wires.
function espalier(p, x, z, yaw, seed) {
  p.frame(x, ground(x, z), z, yaw, 1, seed);
  const pear = C("#c9c45a");
  p.add(CYL, 0, 0, 0, 0.12, 1.7, 0.12, K.trunk);
  for (const [t, y] of [0.55, 1.05, 1.55].entries()) {
    p.add(BOX, 0, y, -0.06, 2.9, 0.008, 0.008, K.steel);
    for (const s of [-1, 1]) {
      p.seg(0, y - 0.1, 0, s * 0.22, y, 0, 0.07, K.trunk);
      p.seg(s * 0.22, y, 0, s * 1.3, y + 0.02, 0, 0.055, K.trunk);
      for (let k = 0; k < 4; k++) {
        p.add(LUMP, s * (0.34 + k * 0.28), y + 0.09, 0.05, 0.19, 0.15, 0.11, LEAVES[(k + t + seed) % 4], LEAF, 0.15);
        if ((k + t + (s > 0 ? seed : 0)) % 2 === 0) p.add(BALL, s * (0.42 + k * 0.28), y - 0.09, 0.12, 0.055, 0.075, 0.055, pear, MATTE, 0.2);
      }
    }
  }
  p.add(LUMP, 0, 1.78, 0.04, 0.2, 0.16, 0.12, LEAVES[seed % 4], LEAF, 0.2);
  p.block(0, 0, 1.35, 0.2);
}
// An apple tree in the orchard grass, reddening apples on the outside of the crown, a few windfalls.
function appleTree(p, x, z, s, v) {
  tree(p, { x, z, s, yaw: v * 7, v });
  const red = [C("#c23a2a"), C("#d8562e"), C("#a8322a")];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + v * 5, d = 0.9 + ((k * 37) % 5) * 0.04, y = 2.6 - (0.18 + ((k * 13) % 3) * 0.1);
    for (const [da, dy] of [[-0.32, -0.28], [0.3, 0.05], [0.05, -0.5]]) {
      const b = a + da;
      p.add(BALL, Math.cos(a) * d + Math.cos(b) * 0.78, y + dy, Math.sin(a) * d + Math.sin(b) * 0.78, 0.1, 0.095, 0.1, red[(k + (dy > 0)) % 3], MATTE, 1);
    }
  }
  for (const [lx, lz] of [[1.2, 0.4], [-0.6, 1.3], [0.4, -1.4]]) p.add(BALL, lx, 0.12, lz, 0.1, 0.09, 0.1, red[(lx * 10 | 0) & 1]);
}
// A sage-painted hen house up on legs, with a ramp from the pop hole and a nest box on the end.
function henHouse(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw, 1, x);
  const sage = C("#8fa58a");
  for (const sx of [-0.55, 0.55]) for (const sz of [-0.38, 0.38]) p.add(BOX, sx, 0.2, sz, 0.08, 0.42, 0.08, K.wood);
  p.add(BOX, 0, 0.71, 0, 1.3, 0.62, 0.92, sage);
  for (let k = 0; k < 4; k++) p.add(BOX, 0, 0.47 + k * 0.15, 0.465, 1.31, 0.012, 0.01, shade(sage, 0.84));
  p.add(ROOF, 0, 1.02, 0, 1.18, 0.42, 1.6, C("#5a4a3e"), MATTE, 0, 0, HALF);
  p.add(BOX, -0.3, 0.56, 0.466, 0.22, 0.26, 0.01, K.dark);
  p.add(BOX, -0.3, 0.21, 0.82, 0.26, 0.025, 0.84, K.plank, MATTE, 0, 0, 0, 0.53);
  for (let k = 0; k < 4; k++) p.add(BOX, -0.3, 0.36 - k * 0.1, 0.6 + k * 0.17, 0.26, 0.02, 0.025, K.wood);
  p.add(BOX, 0.3, 0.8, 0.466, 0.3, 0.2, 0.01, K.dark);
  for (const k of [-0.07, 0, 0.07]) p.add(BOX, 0.3 + k, 0.8, 0.47, 0.008, 0.2, 0.008, K.cream);
  p.add(BOX, 0.79, 0.72, 0, 0.3, 0.36, 0.72, sage);
  p.add(BOX, 0.81, 0.92, 0, 0.36, 0.035, 0.78, C("#5a4a3e"));
  p.block(0, 0, 0.95, 0.55);
}
function shopWindow(p, x, y, z, w, h, col) {
  p.add(BOX, x, y, z, w, h, 0.05, K.pane, GLOW, 0, 1);
  for (const s of [-1, 1]) {
    p.add(BOX, x + (s * w) / 2, y, z + 0.03, 0.07, h + 0.07, 0.05, col);
    p.add(BOX, x, y + (s * h) / 2, z + 0.03, w + 0.07, 0.07, 0.05, col);
  }
  p.add(BOX, x, y, z + 0.03, 0.04, h, 0.04, col);
  p.add(BOX, x, y + h * 0.15, z + 0.03, w, 0.04, 0.04, col);
}
// A two-storey Cotswold shop on the high street, its front on local +z about (cx, cz) in the yard's frame: coursed
// honey stone, a painted shopfront (pilasters, a fascia lettered in gold, a cornice, and a display window over a lit
// recess), mullioned windows under drip moulds above, and a steep stone-slate roof between coped gables. Its eaves
// run along the street, or (`gable`) its gable faces it, warehouse fashion.
function cotswoldShop(p, L, f, cx, cz, o) {
  const w = o.w, d = o.d, H = o.H ?? 4.4, hw = w / 2, hd = d / 2, paint = o.paint, R = rng(o.seed ?? 1);
  const stone = o.stone ?? K.honey, dressC = shade(stone, 1.1), slates = o.roof ?? C("#9b9282"), [x, z] = L.at(cx, cz);
  p.frame(x, 0, z, f);
  let lo = Infinity, hi = -Infinity;
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1, 1.3]) {
    p.world(sx * hw, 0, sz * hd, W3);
    const g = ground(W3[0], W3[2]);
    lo = Math.min(lo, g); hi = Math.max(hi, g);
  }
  const y = hi + 0.06, drop = y - lo + 0.3, fz = hd, band = 0.45, SH = 2.95;
  p.frame(x, y, z, f, 1, cx);
  p.add(BOX, 0, -drop / 2, 0, w + 0.1, drop, d + 0.1, shade(stone, 0.78), STONE);
  // The upper storey runs the full depth; below it the shop stands back behind its front.
  p.add(BOX, 0, (SH + H) / 2, 0, w, H - SH, d, stone, STONE);
  p.add(BOX, 0, SH / 2, -band / 2, w, SH, d - band, stone, STONE);
  for (const s of [-1, 1]) p.add(BOX, s * (hw - 0.11), SH / 2, fz - band / 2, 0.22, SH, band, stone, STONE);
  // Coursed stone above the shop, a few stones standing proud; dressed quoins up the corners.
  for (let cy = SH + 0.12, k = 0; cy < H - 0.1; cy += 0.24, k++) {
    p.add(BOX, 0, cy, fz + 0.004, w - 0.02, 0.018, 0.01, shade(stone, 0.8), STONE);
    for (let sx = -hw + 0.2 + (k % 2) * 0.25; sx < hw - 0.4; sx += 0.35 + R() * 0.3)
      if (R() < 0.3) p.add(BOX, sx, cy + 0.12, fz + 0.012, 0.3 + R() * 0.2, 0.2, 0.03, shade(stone, R() < 0.5 ? 0.86 : 1.1), STONE);
  }
  for (const sx of [-1, 1]) for (let k = 0, qy = SH; qy < H - 0.1; k++, qy += 0.28) {
    const lx = k % 2 ? 0.22 : 0.4;
    p.add(BOX, sx * (hw - lx / 2 + 0.015), qy + 0.13, fz - 0.1, lx, 0.25, 0.24, dressC, STONE);
  }
  // The shopfront.
  const dx = o.door ?? 0, dw = 0.95, wins = spans(-hw + 0.28, hw - 0.28, [[dx, dw + 0.3]]).filter(([a, b]) => b - a > 0.4);
  for (const s of [-1, 1]) {
    p.add(BOX, s * (hw - 0.12), 0.15, fz + 0.06, 0.3, 0.3, 0.14, shade(paint, 0.8));
    p.add(BOX, s * (hw - 0.12), 1.3, fz + 0.04, 0.24, 2.3, 0.1, paint);
    p.add(BOX, s * (hw - 0.12), 2.66, fz + 0.1, 0.3, 0.44, 0.22, shade(paint, 0.88));
  }
  p.add(BOX, 0, 2.68, fz - band / 2 + 0.03, w - 0.2, 0.46, band + 0.06, paint);
  for (const gy of [2.5, 2.86]) p.add(BOX, 0, gy, fz + 0.065, w - 0.9, 0.018, 0.01, K.gold);
  letters(p, o.name, 0, 2.68, fz + 0.075, 0.055, K.gold);
  p.add(BOX, 0, 2.95, fz + 0.04, w + 0.04, 0.1, 0.3, shade(paint, 0.8));
  p.add(BOX, 0, 3.01, fz + 0.05, w + 0.06, 0.03, 0.34, C("#6b6f73"));
  for (const [a0, a1] of wins) {
    const wx = (a0 + a1) / 2, ww = a1 - a0, gy = 1.53, gh = 1.82;
    p.add(BOX, wx, 0.31, fz - 0.06, ww, 0.62, 0.12, paint);
    for (let k = 1; k < Math.round(ww / 0.5); k++) p.add(BOX, a0 + (k * ww) / Math.round(ww / 0.5), 0.31, fz + 0.005, 0.025, 0.5, 0.01, shade(paint, 0.82));
    // Behind the glass, a shallow recess lit from within: a pale back, two shelves and the floor of the display.
    p.add(BOX, wx, gy, fz - band + 0.015, ww, gh, 0.02, o.lit ?? C("#f3dcae"), GLOW, 0, 1);
    p.add(BOX, wx, 0.63, fz - band / 2, ww, 0.04, band, C("#5a4634"));
    for (const sy of [1.1, 1.72]) p.add(BOX, wx, sy, fz - band + 0.13, ww - 0.04, 0.03, 0.22, K.wood);
    if (o.bow) {
      // A bow window: curved glass on a painted base, lead over it, glazing bars round the curve.
      p.add(CYL, wx, 0, fz, ww + 0.04, 0.62, 0.9, paint);
      p.add(CYL, wx, 0.62, fz, ww - 0.02, gh, 0.84, K.pane, GLASS);
      p.add(CYL, wx, gy + gh / 2, fz, ww + 0.08, 0.1, 0.96, shade(paint, 0.85));
      p.add(BALL, wx, gy + gh / 2 + 0.1, fz, ww + 0.06, 0.26, 0.94, C("#7d8287"));
      for (let k = 1; k < 7; k++) {
        const th = -HALF + (k * PI) / 7;
        p.add(BOX, wx + Math.sin(th) * (ww / 2 - 0.01), gy, fz + Math.cos(th) * 0.42, 0.03, gh, 0.03, paint, MATTE, 0, 0, th);
      }
      p.add(BOX, wx, 0.63, fz + 0.16, ww - 0.2, 0.04, 0.5, C("#5a4634"));
    } else {
      p.add(BOX, wx, gy, fz - 0.06, ww, gh, 0.03, K.pane, GLASS);
      const n = Math.max(2, Math.round(ww / 0.55));
      for (let k = 1; k < n; k++) p.add(BOX, a0 + (k * ww) / n, gy, fz - 0.04, 0.035, gh, 0.04, paint);
      p.add(BOX, wx, 2.12, fz - 0.04, ww, 0.04, 0.04, paint);
      p.add(BOX, wx, 0.64, fz - 0.03, ww + 0.04, 0.05, 0.16, shade(paint, 0.85));
    }
    o.wares?.(p, wx, ww, fz, band, R);
    p.glow(wx, gy, fz + 0.5, 1.3, K.warm, 0.5);
  }
  // A half-glazed door at the back of its own recess, a fanlight over it, a step down to the pavement.
  const dz = fz - band + 0.04;
  p.add(BOX, dx, 1.07, dz, dw, 2.14, 0.06, paint);
  p.add(BOX, dx, 1.55, dz + 0.035, dw - 0.3, 0.8, 0.02, K.pane, GLOW, 0, 1);
  p.add(BOX, dx, 0.55, dz + 0.04, dw - 0.3, 0.6, 0.02, shade(paint, 0.85));
  p.add(BALL, dx + dw / 2 - 0.14, 1.05, dz + 0.07, 0.06, 0.06, 0.06, K.brass);
  p.add(BOX, dx, 2.29, dz, dw, 0.24, 0.03, K.pane, GLOW, 0, 1);
  for (let k = 1; k < 4; k++) p.add(BOX, dx - dw / 2 + (k * dw) / 4, 2.29, dz + 0.02, 0.02, 0.24, 0.02, paint);
  for (const s of [-1, 1]) p.add(BOX, dx + s * (dw / 2 + 0.07), 1.22, fz - band / 2 + 0.02, 0.14, 2.44, band + 0.04, paint);
  p.add(BOX, dx, -drop / 2 + 0.02, fz + 0.2, dw + 0.25, drop, 0.42, shade(stone, 0.92), STONE);
  p.glow(dx, 1.5, fz + 0.4, 0.9, K.warm, 0.5);
  // Mullioned windows above, each under its drip mould, a box of geraniums on the sill.
  for (const ux of o.upper ?? []) {
    const uw = o.uw ?? 1.0, uy = H - 0.82, uh = 0.66;
    p.add(BOX, ux, uy, fz + 0.004, uw, uh, 0.02, K.pane, GLOW, 0, 1);
    for (const s of [-1, 1]) p.add(BOX, ux + s * (uw / 2 + 0.05), uy, fz + 0.02, 0.1, uh + 0.1, 0.05, dressC, STONE);
    p.add(BOX, ux, uy, fz + 0.025, 0.09, uh, 0.06, dressC, STONE);
    p.add(BOX, ux, uy - uh / 2 - 0.06, fz + 0.05, uw + 0.26, 0.09, 0.14, dressC, STONE);
    p.add(BOX, ux, uy + uh / 2 + 0.12, fz + 0.05, uw + 0.34, 0.08, 0.12, dressC, STONE);
    for (const s of [-1, 1]) p.add(BOX, ux + s * (uw / 2 + 0.13), uy + uh / 2 + 0.03, fz + 0.05, 0.08, 0.18, 0.12, dressC, STONE);
    p.add(BOX, ux, uy - uh / 2 - 0.01, fz + 0.2, uw, 0.16, 0.2, K.wood);
    for (let k = 0; k < 5; k++) p.add(BALL, ux - uw / 2 + 0.12 + k * ((uw - 0.24) / 4), uy - uh / 2 + 0.12, fz + 0.2 + ((k % 2) - 0.5) * 0.06, 0.14, 0.12, 0.14, k % 2 ? LEAVES[k % 4] : o.bloom ?? K.red, k % 2 ? LEAF : PUFF, 0.3);
    p.glow(ux, uy, fz + 0.3, 0.9, K.warm, 0.35);
  }
  // The roof, laid in a frame whose ridge runs along its x.
  const a = o.pitch ?? 0.86, gable = !!o.gable, rl = gable ? d : w, re = gable ? hw : hd;
  if (gable) p.push(0, 0, 0, HALF);
  const top = slateRoof(p, rl, re, H, a, slates, stone, dressC, R);
  if (gable) p.pop();
  // A dormer on the front slope.
  if (o.dormer != null) {
    const mx = o.dormer, zf = fz - 0.02;
    p.add(BOX, mx, H + 0.75, zf - 0.6, 1.3, 1.5, 1.2, stone, STONE);
    p.add(BOX, mx, H + 0.95, zf + 0.004, 0.8, 0.7, 0.02, K.pane, GLOW, 0, 1);
    p.add(BOX, mx, H + 0.95, zf + 0.02, 0.06, 0.7, 0.04, dressC, STONE);
    p.add(BOX, mx, H + 0.55, zf + 0.05, 0.96, 0.08, 0.12, dressC, STONE);
    p.add(ROOF, mx, H + 1.5, zf - 0.7, 1.6, 0.62, 1.5, slates, STONE);
    for (const s of [-1, 1]) beam(p, mx + s * 0.02, H + 2.14, zf + 0.04, mx + s * 0.72, H + 1.5, zf + 0.04, 0.16, dressC);
    p.add(BALL, mx, H + 2.2, zf + 0.04, 0.16, 0.16, 0.16, dressC, STONE);
    p.glow(mx, H + 0.95, zf + 0.3, 0.8, K.warm, 0.35);
  }
  // A stack with its pots, on the gable or at the back of the ridge.
  const [sx, sz] = gable ? [0, -hd + 0.45] : [o.stack ?? hw - 0.35, 0];
  p.add(BOX, sx, top - 0.1, sz, 0.62, 1.6, 0.86, stone, STONE);
  p.add(BOX, sx, top + 0.72, sz, 0.72, 0.08, 0.96, dressC, STONE);
  for (const k of [-1, 1]) {
    p.add(CYL, sx, top + 0.74, sz + k * 0.2, 0.24, 0.4, 0.24, K.pot, STONE);
    p.add(CYL, sx, top + 1.12, sz + k * 0.2, 0.3, 0.05, 0.3, shade(K.pot, 0.88), STONE);
  }
  if (o.smoke) p.chimney(sx, top + 1.3, sz);
  o.more?.(p, fz, R);
  p.lamp(0, fz + 1.4, 5.5, 0.55);
  p.block(0, 0, hw + 0.05, hd + 0.12);
  return { y, top, front: fz };
}
// Stone slates over coped gables, laid in courses that narrow to the ridge, a little lichen on them. The ridge runs
// along local x, `len` long; the eaves fall to z = ±e from wall height H at pitch a.
function slateRoof(p, len, e, H, a, slates, walls, dressC, R) {
  const t = 0.16, cs = Math.cos(a), sn = Math.sin(a), ta = sn / cs, hb = e + 0.28, y0 = H + e * ta, top = y0 + t / cs, u1 = hb / cs;
  const at2 = (s, u, n) => [y0 - u * sn + n * cs, s * (u * cs + n * sn)];
  p.add(ROOF, 0, H, 0, 2 * e, e * ta, len, walls, STONE, 0, 0, HALF);
  for (const s of [-1, 1]) {
    const [cy, cz] = at2(s, (u1 - t) / 2, t / 2);
    p.add(BOX, 0, cy, cz, len - 0.1, t, u1 + t, slates, STONE, 0, 0, 0, s * a);
    for (let u = 0.26; u < u1 - 0.06; u += 0.15 + 0.13 * (u / u1)) {
      const [ly, lz] = at2(s, u, t + 0.004);
      p.add(BOX, 0, ly, lz, len - 0.12, 0.012, 0.03, shade(slates, 0.74), STONE, 0, 0, 0, s * a);
    }
    for (let k = 0; k < 16; k++) {
      const u = 0.3 + R() * (u1 - 0.5), [ly, lz] = at2(s, u, t + 0.006);
      p.add(BOX, (R() - 0.5) * (len - 0.6), ly, lz, 0.24 + R() * 0.26, 0.012, 0.15, shade(slates, R() < 0.5 ? 0.86 : 1.13), STONE, 0, 0, 0, s * a);
    }
    for (let k = 0; k < 5; k++) {
      const u = 0.6 + R() * (u1 - 0.9), [ly, lz] = at2(s, u, t + 0.008);
      p.add(BOX, (R() - 0.5) * (len - 0.8), ly, lz, 0.1 + R() * 0.12, 0.012, 0.08 + R() * 0.08, C("#c8b866"), STONE, 0, 0, 0, s * a);
    }
    const [gy, gz] = at2(s, u1 - 0.02, -0.06);
    p.seg(-len / 2, gy, gz + s * 0.06, len / 2, gy, gz + s * 0.06, 0.1, K.iron);
    // The gable copings, a kneeler at each foot.
    for (const g of [-1, 1]) {
      const [ry, rz] = at2(s, 0, t + 0.06), [ey, ez] = at2(s, u1 - 0.16, t + 0.06);
      beam(p, g * (len / 2 - 0.1), ry, rz, g * (len / 2 - 0.1), ey, ez, 0.26, dressC);
      p.add(BOX, g * (len / 2 - 0.12), H + 0.06, s * (e + 0.05), 0.36, 0.3, 0.5, dressC, STONE);
    }
  }
  p.add(BOX, 0, top - 0.03, 0, len - 0.1, 0.18, 0.18, shade(slates, 0.72), STONE, 0, 0, 0, PI / 4);
  for (const g of [-1, 1]) {
    p.add(BOX, g * (len / 2 - 0.1), top + 0.12, 0, 0.26, 0.2, 0.26, dressC, STONE);
    p.add(BALL, g * (len / 2 - 0.1), top + 0.34, 0, 0.24, 0.24, 0.24, dressC, STONE);
  }
  return top;
}
// A little humped footbridge of honey stone over the stream, packhorse fashion: one low arch, coped parapets. It
// spans the frame's z, `len` long, and is walked as one of the world's bridges.
function packhorse(p, x, z, yaw, len = 4.4, span = 1.2) {
  const b = { x, z, yaw, len, hw: 0.85, rise: 0.7 };
  bridgeEnds(b);
  p.bridges.push(b);
  const base = Math.min(b.h0, b.h1), fx = Math.sin(yaw), fz = Math.cos(yaw), stone = K.honey, deck = C("#bfae8a");
  const gy = t => at(x + fx * t, z + fz * t).h - base, top = t => deckY(b, t) - base, crownY = gy(0) + 0.45;
  p.frame(x, base, z, yaw, 1, x);
  p.anchor(x, z, base - 0.4);
  const n = 22, step = len / n;
  for (let i = 0; i < n; i++) {
    const t = -len / 2 + (i + 0.5) * step, k = t / span, yt = top(t) - 0.08;
    const yb = Math.abs(k) < 1 ? gy(0) + 0.45 * Math.sqrt(1 - k * k) : gy(t) - 0.3;
    if (yt - yb > 0.04) p.add(BOX, 0, (yb + yt) / 2, t, 1.9, yt - yb, step + 0.02, shade(stone, 0.9 + ((i * 7) % 5) * 0.03), STONE);
  }
  const m = 8, s2 = len / m;
  for (let i = 0; i < m; i++) {
    const t0 = -len / 2 + i * s2, t1 = t0 + s2, tc = (t0 + t1) / 2, yc = top(tc), pitch = -Math.atan2(top(t1) - top(t0), s2);
    p.add(BOX, 0, yc - 0.06, tc, 1.6, 0.12, s2 + 0.04, shade(deck, 0.95 + (i % 2) * 0.06), STONE, 0, 0, 0, pitch);
    for (const sx of [-0.86, 0.86]) {
      p.add(BOX, sx, yc + 0.22, tc, 0.2, 0.62, s2 + 0.06, shade(stone, 0.94 + ((i + (sx > 0)) % 3) * 0.04), STONE, 0, 0, 0, pitch);
      p.add(BOX, sx, yc + 0.56, tc, 0.28, 0.08, s2 + 0.08, shade(stone, 1.1), STONE, 0, 0, 0, pitch);
    }
  }
  for (const sx of [-0.96, 0.96]) {
    for (let k = 0; k <= 8; k++) {
      const th = (k * PI) / 8, c = Math.cos(th), s = Math.sin(th);
      beam(p, sx, gy(0) + 0.45 * s, span * c, sx, gy(0) + 0.66 * s + 0.02, (span + 0.2) * c, 0.15, shade(stone, k % 2 ? 1.12 : 1.04));
    }
    p.add(BOX, sx, crownY - 0.2, 0, 0.02, 0.36, 2 * span - 0.3, C("#5f5a4c"));
  }
  for (const t of [-len / 2 + 0.12, len / 2 - 0.12]) for (const sx of [-0.86, 0.86]) {
    p.add(BOX, sx, gy(t) + 0.4, t, 0.3, 0.8, 0.3, shade(stone, 1.04), STONE);
    p.add(BALL, sx, gy(t) + 0.86, t, 0.22, 0.2, 0.22, shade(stone, 1.1), STONE);
  }
}
// A market cross on its round steps: a socket stone, a slender shaft and a little gabled head with a cross on it.
function marketCross(p, x, z, yaw) {
  const st = C("#cdb98f");
  p.frame(x, ground(x, z) - 0.06, z, yaw, 1, x);
  [2.3, 1.76, 1.22].forEach((dd, k) => p.add(CYL, 0, k * 0.22, 0, dd, 0.26, dd, shade(st, 0.9 + k * 0.06), STONE));
  p.add(BOX, 0, 0.86, 0, 0.62, 0.36, 0.62, st, STONE);
  p.add(BOX, 0, 1.07, 0, 0.5, 0.08, 0.5, shade(st, 1.06), STONE);
  p.add(BOX, 0, 2.3, 0, 0.2, 2.4, 0.2, shade(st, 1.04), STONE, 0, 0, PI / 4);
  p.add(BOX, 0, 3.66, 0, 0.36, 0.42, 0.28, st, STONE);
  for (const s of [-1, 1]) p.add(BOX, 0, 3.64, s * 0.145, 0.16, 0.24, 0.01, C("#5f5a4c"));
  p.add(ROOF, 0, 3.87, 0, 0.5, 0.22, 0.36, shade(st, 0.9), STONE);
  p.add(BOX, 0, 4.24, 0, 0.06, 0.34, 0.06, shade(st, 1.08), STONE);
  p.add(BOX, 0, 4.28, 0, 0.22, 0.06, 0.06, shade(st, 1.08), STONE);
  for (let k = 0; k < 6; k++) { const th = k * 1.9 + 0.4, r = 1.0 + (k % 2) * 0.24; p.add(LUMP, Math.cos(th) * r, 0.24 + (k % 2) * 0.02 - (k % 2) * 0.22, Math.sin(th) * r, 0.22, 0.06, 0.16, k % 3 ? C("#7d8f4c") : C("#c8b866"), STONE); }
  p.solid(0, 0, 1.15);
}
// A cycle stand: an iron hoop set in the ground.
function sheffield(p, x, z, yaw) {
  p.frame(x, ground(x, z), z, yaw, 1, x);
  p.add(TORUS, 0, 0, 0, 0.82, 1.5, 0.5, C("#2f4a3a"));
  p.solid(0, 0, 0.3);
}
// A café table outside: an iron pedestal, a marble top, a cup on its saucer.
function cafeTable(p, x, z, v) {
  p.frame(x, ground(x, z), z, v * 3, 1, x);
  p.add(CYL, 0, 0, 0, 0.42, 0.05, 0.42, K.iron);
  p.add(CYL, 0, 0, 0, 0.06, 0.72, 0.06, K.iron);
  p.add(CYL, 0, 0.72, 0, 0.72, 0.04, 0.72, C("#ece6d8"));
  p.add(CYL, 0.12, 0.76, 0.06, 0.16, 0.012, 0.16, K.white);
  p.add(CYL, 0.12, 0.77, 0.06, 0.08, 0.07, 0.08, K.white);
  p.add(CYL, -0.16, 0.76, -0.1, 0.08, 0.1, 0.08, C("#3f6b52"));
  p.solid(0, 0, 0.42);
}


// The observatory's cliff top: where the edge lies in each direction from the tower, out to `far`.
function cliffEdge(x0, z0, far = 26) {
  const out = [];
  for (let k = 0; k < 120; k++) {
    const a = (k / 120) * TAU, sx = Math.sin(a), sz = Math.cos(a);
    let r = null;
    for (let d = 3; d < far; d += 0.25) if (at(x0 + sx * d, z0 + sz * d).sea < 1.2) { r = d; break; }
    out.push(r == null ? null : { a, r, x: x0 + sx * r, z: z0 + sz * r });
  }
  return out;
}
// A sandstone sea stack: courses of rock narrowing upward, a cap of turf, a gull or two.
function seaStack(p, x, z, h, r0, seed) {
  const R = rng(seed), n = Math.max(3, Math.round(h / 0.85));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), r = r0 * (1 - 0.32 * t) * (0.9 + R() * 0.2), y = SEA_Y - 0.4 + i * (h / n);
    p.frame(x + (R() - 0.5) * 0.3 * t, y, z + (R() - 0.5) * 0.3 * t, R() * TAU, 1, seed + i);
    p.add(LUMP, 0, 0.45, 0, r, h / n * 0.75, r * (0.8 + R() * 0.2), shade(K.sandstone, 0.86 + (i % 3) * 0.07 + R() * 0.05), STONE);
  }
  const top = SEA_Y - 0.4 + h, rt = r0 * 0.7;
  p.frame(x, top, z, R() * TAU, 1, seed);
  p.add(LUMP, 0, 0.1, 0, rt * 0.95, 0.28, rt * 0.85, K.turf, LEAF);
  for (let k = 0; k < 2; k++) if (R() < 0.7) {
    const a = R() * TAU, d = rt * 0.4;
    p.add(BALL, Math.cos(a) * d, 0.42, Math.sin(a) * d, 0.13, 0.12, 0.22, K.wool, MATTE, 0, 0, a);
    p.add(BOX, Math.cos(a) * d, 0.46, Math.sin(a) * d, 0.5, 0.025, 0.1, C("#8a8f96"), MATTE, 0, 0, a);
  }
}
// The cliff walk: a post-and-rope fence along the edge near the tower, a bench, stacks offshore and a coble at anchor.
function headland(p, st, hx, hz) {
  const edge = cliffEdge(hx, hz), R = rng(hash3(st.x | 0, st.z | 0, 61));
  let last = null;
  const posts = [];
  for (const e of edge) {
    if (!e || e.r > 17) { last = null; continue; }
    const g = at(e.x, e.z);
    if (g.lane < LANE_HALF + 2) { last = null; continue; }
    if (last && Math.hypot(e.x - last.x, e.z - last.z) < 1.9) continue;
    const ok = last && Math.hypot(e.x - last.x, e.z - last.z) < 3.4;
    const x = e.x - Math.sin(e.a) * 0.9, z = e.z - Math.cos(e.a) * 0.9, y = ground(x, z), lean = (R() - 0.5) * 0.12;
    p.frame(x, y - 0.1, z, e.a, 1, x);
    p.add(BOX, 0, 0.5, 0, 0.13, 1.05, 0.13, shade(K.wood, 0.85 + R() * 0.2), MATTE, 0, 0, 0, lean, lean * 0.6);
    p.solid(0, 0, 0.15);
    const pt = { x, z, y };
    if (ok) {
      // Two ropes, each sagging a little between posts.
      const q = posts[posts.length - 1], dx = x - q.x, dz = z - q.z;
      p.frame(q.x, 0, q.z, 0, 1, q.x);
      for (const hy of [0.8, 0.45]) {
        const my = (q.y + y) / 2 + hy - 0.12;
        p.seg(0, q.y + hy, 0, dx / 2, my, dz / 2, 0.035, K.rope);
        p.seg(dx / 2, my, dz / 2, dx, y + hy, dz, 0.035, K.rope);
      }
    }
    posts.push(pt); last = pt;
  }
  // The bench sits back from where the edge comes nearest, looking straight out to sea.
  let near = null;
  for (const e of edge) if (e && (!near || e.r < near.r)) near = e;
  if (near) {
    const d = Math.max(near.r - 3.4, 3.2), bx = hx + Math.sin(near.a) * d, bz = hz + Math.cos(near.a) * d;
    if (at(bx, bz).sea > 2) bench(p, bx, bz, near.a);
  }
  // Stacks stand off the headland a little either side of the bench's view, each clear of the cliff foot.
  if (!near) return;
  const offshore = (a, extra, need) => {
    const sx = Math.sin(a), sz = Math.cos(a);
    for (let d = near.r; d < 50; d += 0.5) if (at(hx + sx * d, hz + sz * d).sea < -CLIFF - 1) {
      const x = hx + sx * (d + extra), z = hz + sz * (d + extra);
      return at(x, z).sea < need ? [x, z] : null;
    }
    return null;
  };
  for (const [da, extra, h, r] of [[-0.5, 2.5, 7.2, 1.7], [0.05, 4, 5.6, 1.35], [-0.85, 5, 4.4, 1.1]]) {
    const q = offshore(near.a + da, extra + r, -CLIFF - r - 0.8);
    if (q) seaStack(p, q[0], q[1], h, r, hash3(q[0] | 0, q[1] | 0, 63));
  }
  const a = near.a - 0.3, q = offshore(a, 8, -CLIFF - 3);
  if (q) coble(p, { x: q[0], z: q[1], yaw: a + 1.9, v: 0.3 });
}
const BUILD = {
  // The walled kitchen garden: a brick cottage whose kitchen is the house's warm heart, a lean-to glasshouse on the
  // hot wall, a dipping pond where the walks cross, the vegetable beds, an orchard where the hens are let out, and a
  // chalk week-board on the terrace that the whole household lives by.
  garden(p, st, L, f) {
    const h = lakeland(p, ...L.house, f, {
      hw: 4.0, hd: 2.5, dx: 1.0,
      front: [[-2.2, 1.3, 0.9, 1.95], [3.0, 1.0, 0.9, 1.95]], back: [[-1.8, 1.1, 1.15, 1.95]], side: [[0, 1.2, 0.9, 1.95]],
      walls: C("#a9583f"), roof: C("#4a5052"), slab: C("#b9b2a3"), margin: C("#d6cdb9"), quoin: C("#c9c0ae"),
      brick: true, porch: "hood", ivy: false, northLight: false, stacks: "brick", floor: "quarry", door: C("#3f5f4a"),
    });
    const [hx, hz] = L.house, H = h.at, I = (ph = 0) => p.frame(hx, h.y, hz, f, 1, ph), Hh = h.H;
    const cream = C("#eee3c8"), brick = C("#9c5440"), duck = C("#a9c2bd"), lime = C("#f1ede2"), glass = C("#dfeae4");
    const Rk = rng(hash3(hx | 0, hz | 0, 67));
    // The range in the old hearth: a cream Aga between brick piers, under an oak bressumer.
    I(1);
    for (const z of [-1.08, 0.28]) p.add(BOX, 3.5, 0.8, z, 0.62, 1.6, 0.3, brick, STONE);
    p.add(BOX, 3.45, 1.65, -0.4, 0.72, 0.1, 1.72, K.oak);
    p.add(BOX, 3.56, 2.18, -0.4, 0.48, 0.96, 1.7, lime);
    p.add(BOX, 3.47, 0.04, -0.4, 0.66, 0.08, 1.0, K.dark);
    p.add(BOX, 3.47, 0.47, -0.4, 0.64, 0.8, 1.0, cream);
    p.add(BOX, 3.46, 0.885, -0.4, 0.68, 0.03, 1.02, shade(cream, 0.92));
    for (const y of [0.27, 0.63]) for (const z of [-0.65, -0.15]) {
      p.add(BOX, 3.14, y, z, 0.02, 0.3, 0.42, shade(cream, 1.05));
      p.add(BOX, 3.12, y + 0.1, z, 0.03, 0.03, 0.24, K.steel);
    }
    p.seg(3.07, 0.8, -0.9, 3.07, 0.8, 0.1, 0.03, K.steel);
    p.add(BOX, 3.06, 0.67, -0.3, 0.015, 0.26, 0.28, K.check);
    p.add(BOX, 3.06, 0.69, 0.0, 0.015, 0.22, 0.2, C("#e8dfcc"));
    p.add(CYL, 3.4, 0.9, -0.65, 0.38, 0.02, 0.38, K.steel);
    p.add(BALL, 3.4, 0.91, -0.65, 0.18, 0.07, 0.18, K.steel);
    p.add(BALL, 3.4, 0.99, -0.65, 0.03, 0.02, 0.03, K.dark);
    p.add(BALL, 3.42, 0.99, -0.15, 0.14, 0.11, 0.14, C("#2f5a3a"));
    p.seg(3.3, 0.98, -0.15, 3.22, 1.06, -0.15, 0.03, C("#2f5a3a"));
    p.add(TORUS, 3.42, 1.1, -0.15, 0.13, 0.12, 0.25, K.dark, MATTE, 0, 0, HALF);
    p.add(CYL, 3.62, 0.9, -0.4, 0.14, 0.76, 0.14, K.iron);
    // Along the bressumer: jars, candlesticks and a clock; copper pans on the piers.
    for (const [z, c, ht] of [[-1.05, C("#c9b27a"), 0.16], [-0.86, C("#e8e0cc"), 0.12], [0.02, C("#a7c2b8"), 0.14], [0.22, K.copper, 0.1]]) p.add(CYL, 3.2, 1.7, z, 0.1, ht, 0.1, c);
    for (const z of [-0.6, -0.2]) { p.add(CYL, 3.2, 1.7, z, 0.06, 0.1, 0.06, K.brass); p.add(CYL, 3.2, 1.8, z, 0.025, 0.14, 0.025, K.cream); }
    p.add(BOX, 3.24, 1.82, -0.4, 0.08, 0.24, 0.2, K.oak);
    p.add(CYL, 3.2, 1.86, -0.4, 0.15, 0.01, 0.15, K.paper, MATTE, 0, 0, 0, 0, HALF);
    for (const z of [-1.08, 0.28]) {
      p.add(CYL, 3.18, 1.18, z, 0.24, 0.03, 0.24, K.copper, MATTE, 0, 0, 0, 0, HALF);
      p.seg(3.17, 1.3, z, 3.17, 1.5, z, 0.025, K.copper);
    }
    // A rag rug before the range, and the cat on it.
    [[1.3, 1.0, "#7a4a3a"], [1.1, 0.82, "#c9a24a"], [0.86, 0.62, "#4f6b5a"], [0.6, 0.4, "#b5473a"], [0.3, 0.18, "#e8dcc0"]].forEach(([a, b, c], k) =>
      p.add(CYL, 2.45, 0.004 + k * 0.003, -0.4, a, 0.006, b, C(c)));
    p.push(2.55, 0.02, -0.35, 2.4);
    p.add(LUMP, -0.02, 0.1, 0.04, 0.2, 0.1, 0.15, C("#2e2a28"), WOOL, 0, 0, 0.5);
    p.add(BALL, 0.1, 0.1, 0.14, 0.085, 0.075, 0.08, C("#2e2a28"), WOOL);
    p.add(BALL, 0.13, 0.07, 0.17, 0.05, 0.04, 0.05, K.white, WOOL);
    for (const k of [-0.04, 0.04]) p.add(CONE, 0.1 + k, 0.15, 0.13, 0.05, 0.06, 0.035, C("#2e2a28"));
    for (let k = 0; k < 5; k++) {
      const a = 2.5 + k * 0.45;
      p.add(BALL, -0.02 + Math.cos(a) * 0.17, 0.04, 0.04 - Math.sin(a) * 0.13, 0.042, 0.036, 0.042, k === 4 ? K.white : C("#2e2a28"), WOOL);
    }
    p.pop();
    p.block(3.47, -0.4, 0.4, 0.85);
    // The dresser: willow-pattern plates on the rack, jugs on the top, cups on their hooks.
    I(2);
    p.add(BOX, 1.2, 0.45, -2.04, 1.4, 0.9, 0.5, duck);
    p.add(BOX, 1.2, 0.92, -2.03, 1.48, 0.04, 0.54, K.oak);
    for (const sx of [-0.35, 0.35]) {
      p.add(BOX, 1.2 + sx, 0.4, -1.785, 0.6, 0.62, 0.02, shade(duck, 0.93));
      p.add(BALL, 1.2 + sx * 0.25, 0.48, -1.77, 0.03, 0.03, 0.03, K.brass);
      p.add(BOX, 1.2 + sx, 0.8, -1.785, 0.62, 0.13, 0.02, shade(duck, 0.96));
      p.add(BALL, 1.2 + sx, 0.8, -1.77, 0.025, 0.025, 0.025, K.brass);
    }
    p.add(BOX, 1.2, 1.51, -2.26, 1.4, 1.14, 0.04, shade(duck, 0.88));
    for (const sx of [-0.68, 0.68]) p.add(BOX, 1.2 + sx, 1.51, -2.15, 0.04, 1.14, 0.26, duck);
    for (const y of [1.25, 1.62]) p.add(BOX, 1.2, y, -2.15, 1.36, 0.03, 0.24, duck);
    p.add(BOX, 1.2, 2.1, -2.12, 1.52, 0.08, 0.32, shade(duck, 0.95));
    for (const y of [1.265, 1.635]) for (const k of [-0.45, -0.15, 0.15, 0.45]) {
      p.add(CYL, 1.2 + k, y + 0.13, -2.23, 0.25, 0.012, 0.25, K.white, MATTE, 0, 0, 0, HALF - 0.12);
      p.add(CYL, 1.2 + k, y + 0.13, -2.215, 0.17, 0.006, 0.17, C("#4b6c9e"), MATTE, 0, 0, 0, HALF - 0.12);
    }
    for (let k = 0; k < 5; k++) {
      const x = 0.68 + k * 0.26;
      p.add(CYL, x, 1.06, -2.08, 0.08, 0.08, 0.08, [K.white, C("#4b6c9e"), K.cream, C("#b5473a"), K.white][k]);
      p.add(BOX, x, 1.17, -2.12, 0.015, 0.06, 0.015, K.brass);
    }
    p.add(CYL, 0.72, 0.94, -1.98, 0.15, 0.2, 0.15, K.white);
    p.add(CYL, 1.0, 0.94, -2.1, 0.12, 0.14, 0.12, C("#c9b27a"));
    p.add(CYL, 1.66, 0.94, -1.96, 0.13, 0.16, 0.13, C("#4b6c9e"));
    p.add(BOX, 1.38, 0.95, -1.95, 0.3, 0.02, 0.22, K.oak);
    p.add(LUMP, 1.38, 1.0, -1.95, 0.12, 0.07, 0.08, C("#d9a95c"), WOOL);
    p.block(1.2, -2.04, 0.72, 0.27);
    // The Belfast sink under the back window, a gingham skirt below, the drainer and its plate rack beside.
    for (const x of [-2.18, -1.42]) p.add(BOX, x, 0.37, -2.05, 0.14, 0.74, 0.48, brick, STONE);
    p.add(BOX, -1.8, 0.36, -1.84, 0.62, 0.68, 0.02, K.check, WOOL, 0.05);
    p.add(BOX, -1.8, 0.86, -2.04, 0.78, 0.24, 0.5, K.white);
    p.add(BOX, -1.8, 0.981, -2.04, 0.64, 0.004, 0.36, shade(K.white, 0.75));
    p.add(BOX, -1.06, 0.46, -2.05, 0.68, 0.92, 0.46, duck);
    p.add(BOX, -1.06, 0.95, -2.05, 0.72, 0.04, 0.5, K.oak);
    for (let k = 0; k < 6; k++) p.add(CYL, -1.26 + k * 0.06, 1.1, -2.05, 0.24, 0.012, 0.24, k % 3 ? K.white : C("#4b6c9e"), MATTE, 0, 0, 0, 0, HALF);
    p.seg(-1.32, 0.98, -2.05, -0.92, 0.98, -2.05, 0.02, K.oak);
    for (const x of [-1.94, -1.66]) {
      p.seg(x, 1.08, -2.29, x, 1.08, -2.14, 0.035, K.brass);
      p.seg(x, 1.08, -2.14, x, 1.0, -2.14, 0.03, K.brass);
      p.add(BOX, x, 1.12, -2.22, 0.08, 0.02, 0.02, K.brass);
    }
    for (const x of [-2.12, -1.8, -1.48]) {
      p.add(CYL, x, 1.15, -2.42, 0.13, 0.11, 0.13, K.pot);
      p.add(LUMP, x, 1.3, -2.42, 0.1, 0.09, 0.09, LEAVES[(x * 7 | 0) & 3], LEAF, 0.1);
    }
    p.block(-1.45, -2.05, 0.75, 0.26);
    // The pine table where the trip is planned: the map pinned out, the globe, the guidebooks.
    table(p, ...H(-1.4, 0.65), f, 1.6, 0.9, C("#d8b98a"));
    p.add(BOX, 0, 0.885, 0.02, 1.1, 0.015, 0.6, C("#efe1bf"), MATTE, 0, 0, 0.06);
    p.add(BOX, -0.2, 0.893, -0.05, 0.3, 0.002, 0.22, C("#bfd6c9"), MATTE, 0, 0, 0.06);
    p.add(BOX, 0.25, 0.893, 0.1, 0.36, 0.002, 0.26, C("#d9ccab"), MATTE, 0, 0, 0.06);
    const pins = [[-0.38, 0.12], [0.02, -0.14], [0.36, 0.14]];
    pins.forEach(([a, b], k) => {
      p.add(BALL, a, 0.93, b, 0.045, 0.045, 0.045, K.red);
      if (k) p.seg(pins[k - 1][0], 0.9, pins[k - 1][1], a, 0.9, b, 0.022, C("#8a5a3a"));
    });
    p.add(CYL, 0.6, 0.88, -0.28, 0.17, 0.05, 0.17, K.oak);
    p.seg(0.6, 0.9, -0.28, 0.6, 1.0, -0.28, 0.035, K.oak);
    p.add(BALL, 0.6, 1.14, -0.28, 0.17, 0.17, 0.17, C("#5a86b5"));
    p.add(BALL, 0.67, 1.2, -0.16, 0.09, 0.07, 0.06, C("#7aa65a"));
    p.add(BALL, 0.52, 1.08, -0.14, 0.07, 0.06, 0.07, C("#7aa65a"));
    [["#b5473a", 0.04], ["#e9c46a", 0.035], ["#3f6e9e", 0.045]].reduce((y, [c, t], k) => {
      p.add(BOX, -0.62, y + t / 2, 0.28, 0.2, t, 0.27, C(c), MATTE, 0, 0, 0.25 - k * 0.2);
      return y + t;
    }, 0.88);
    p.add(CYL, 0.66, 0.88, 0.3, 0.1, 0.11, 0.1, K.cream);
    p.add(CYL, 0.66, 0.985, 0.3, 0.08, 0.005, 0.08, C("#6b4a32"));
    // A basket of the morning's eggs.
    p.add(CYL, -0.5, 0.88, -0.25, 0.26, 0.1, 0.26, K.wicker);
    p.add(TORUS, -0.5, 0.98, -0.25, 0.24, 0.24, 0.3, K.wicker, MATTE, 0, 0, HALF);
    for (let k = 0; k < 6; k++) p.add(BALL, -0.5 + Math.cos(k * 1.1) * 0.07, 0.99, -0.25 + Math.sin(k * 1.1) * 0.07, 0.03, 0.038, 0.03, k % 3 ? C("#e9d2b0") : K.white);
    chair(p, ...H(-2.35, 0.65), f + HALF);
    chair(p, ...H(-0.45, 0.65), f - HALF);
    // The suitcase, half packed, by the front window; wellingtons and a mac by the door.
    {
      const [sx, sz] = H(-3.0, 1.5);
      p.frame(sx, h.y, sz, f + 0.3, 1, 5);
      p.add(BOX, 0, 0.27, 0, 0.74, 0.52, 0.26, C("#a8643a"));
      for (const k of [-0.2, 0.2]) p.add(BOX, k, 0.27, 0, 0.06, 0.53, 0.27, C("#d9b98a"));
      p.add(TORUS, 0, 0.55, 0, 0.32, 0.22, 0.5, C("#6e4a2e"));
      p.add(BOX, 0.12, 0.36, 0.135, 0.15, 0.1, 0.01, C("#e9785d"));
      p.add(BOX, -0.14, 0.2, 0.135, 0.12, 0.12, 0.01, C("#f6d55c"));
      p.block(0, 0, 0.4, 0.16);
    }
    I(3);
    for (const [x, c, s] of [[1.78, C("#2f4a3a"), 1], [1.98, C("#2f4a3a"), 1], [2.2, C("#c8443a"), 0.7], [2.32, C("#c8443a"), 0.7]]) {
      p.add(BOX, x, 0.025 * s, 2.0, 0.1 * s, 0.05 * s, 0.24 * s, c);
      p.add(CYL, x, 0, 1.96, 0.11 * s, 0.38 * s, 0.12 * s, c);
    }
    p.add(BOX, 2.05, 1.75, 2.27, 0.6, 0.06, 0.04, K.oak);
    p.add(BOX, 1.92, 1.3, 2.2, 0.34, 0.86, 0.1, C("#3f5a4a"), WOOL, 0.05);
    p.add(BOX, 2.24, 1.45, 2.22, 0.16, 0.5, 0.05, C("#c9a24a"), WOOL, 0.05);
    // A clothes airer hauled up under the ceiling: tea towels, and herbs hung to dry.
    for (let k = 0; k < 4; k++) p.seg(2.6 + k * 0.2, 2.3, -1.0, 2.6 + k * 0.2, 2.3, 0.6, 0.035, K.plank);
    for (const z of [-1.0, 0.6]) {
      p.add(BOX, 2.9, 2.32, z, 0.72, 0.08, 0.03, K.iron);
      p.seg(2.9, 2.36, z, 2.9, Hh, z, 0.012, K.rope);
    }
    [[2.6, -0.6, K.check], [2.8, 0.1, C("#f1ece2")], [3.0, -0.3, C("#c8443a")]].forEach(([x, z, c]) => p.add(BOX, x, 2.12, z, 0.012, 0.34, 0.36, c, WOOL, 0.1));
    for (const [x, z] of [[3.2, -0.75], [3.2, -0.45], [3.2, 0.25], [2.6, 0.35]]) {
      p.seg(x, 2.3, z, x, 2.18, z, 0.012, K.rope);
      p.add(CONE, x, 2.18, z, 0.14, 0.24, 0.14, LEAVES[(z * 10 | 0) & 3], LEAF, 0.2, 0, 0, PI);
    }
    // Two enamel pendants over the table, lit after dark.
    for (const x of [-1.85, -0.95]) {
      p.seg(x, Hh, 0.65, x, 1.86, 0.65, 0.012, K.dark);
      p.add(CONE, x, 1.68, 0.65, 0.38, 0.2, 0.38, C("#2f4a3a"));
      p.add(CYL, x, 1.675, 0.65, 0.32, 0.01, 0.32, K.cream);
      p.add(BALL, x, 1.65, 0.65, 0.05, 0.05, 0.05, K.warm, GLOW, 0, 1);
      p.glow(x, 1.55, 0.65, 0.9, K.warm, 0.6);
    }
    p.lamp(-1.4, 0.65, 3.6, 0.55);
    // Climbing roses either side of the door; they go with the lid rather than fold down with the wall.
    I(6).tag(1);
    for (const [rx, rc] of [[-0.1, C("#e7a0a8")], [2.1, C("#f3e3c4")]]) {
      p.seg(rx, -0.15, 2.8, rx + 0.05, 2.3, 2.78, 0.05, K.trunk);
      for (let k = 0; k < 9; k++) {
        const y = 0.3 + k * 0.26, ox = (Rk() - 0.5) * 0.7 * Math.min(1, y / 1.6);
        p.add(LUMP, rx + ox, y, 2.82, 0.24, 0.2, 0.1, LEAVES[k % 3], LEAF, 0.1);
        for (let j = 0; j < 2; j++) p.add(BALL, rx + ox + (Rk() - 0.5) * 0.3, y + (Rk() - 0.5) * 0.2, 2.89, 0.05, 0.045, 0.04, rc, PUFF, 0.1);
      }
    }
    p.tag(0);

    // The lean-to glasshouse on the hot wall, its door open to the garden.
    const G = (ph = 0) => place(p, L, 4.7, -5.25, -PI / 4, ph);
    G(8);
    p.add(BOX, 0, 1.55, -1.5, 7.5, 3.9, 0.24, C("#b0614a"), STONE);
    p.add(BOX, 0, 3.54, -1.5, 7.7, 0.08, 0.36, K.flag, STONE);
    p.add(BOX, 0, 1.7, -1.37, 7.2, 3.4, 0.02, lime);
    for (const [a0, a1] of [[-3.6, -0.45], [0.45, 3.6]]) p.add(BOX, (a0 + a1) / 2, 0.1, 1.5, a1 - a0 + 0.24, 1.0, 0.24, C("#b0614a"), STONE);
    for (const sx of [-3.6, 3.6]) p.add(BOX, sx, 0.1, 0.0, 0.24, 1.0, 3.0, C("#b0614a"), STONE);
    for (const [a0, a1] of [[-3.72, -0.45], [0.45, 3.72]]) p.add(BOX, (a0 + a1) / 2, 0.62, 1.5, a1 - a0, 0.05, 0.32, K.flag, STONE);
    for (const sx of [-3.6, 3.6]) p.add(BOX, sx, 0.62, 0.0, 0.32, 0.05, 3.0, K.flag, STONE);
    // Front glazing: tall panes in white bars, the wall plate over them. It drops to the dwarf wall when you step in.
    p.tag(2);
    for (const [a0, a1] of [[-3.6, -0.45], [0.45, 3.6]]) {
      p.add(BOX, (a0 + a1) / 2, 1.36, 1.5, a1 - a0, 1.48, 0.02, glass, GLASS);
      for (let x = a0; x <= a1 + 0.01; x += (a1 - a0) / 5) p.add(BOX, x, 1.36, 1.5, 0.045, 1.5, 0.05, K.white);
      p.add(BOX, (a0 + a1) / 2, 1.0, 1.51, a1 - a0, 0.04, 0.05, K.white);
    }
    for (const sx of [-0.45, 0.45]) p.add(BOX, sx, 1.05, 1.5, 0.07, 2.1, 0.08, K.white);
    // Wall plate, roof and end glazing, rafters and vents all go with the lid.
    p.tag(1);
    p.add(BOX, 0, 2.12, 1.5, 7.3, 0.08, 0.1, K.white);
    p.add(BOX, 0, 2.75, 0.06, 7.2, 0.02, 3.16, glass, GLASS, 0, 0, 0, 0.424);
    for (let k = 0; k <= 12; k++) p.seg(-3.6 + k * 0.6, 2.12, 1.5, -3.6 + k * 0.6, 3.42, -1.38, 0.05, K.white);
    p.add(BOX, 0, 3.43, -1.36, 7.3, 0.08, 0.08, K.white);
    for (const sx of [-3.6, 3.6]) for (let k = 0; k < 6; k++) {
      const zc = -1.14 + k * 0.48, top = 2.1 + (1.5 - zc) * 0.4514;
      p.add(BOX, sx, (0.64 + top) / 2, zc, 0.02, top - 0.64, 0.48, glass, GLASS);
      p.add(BOX, sx, (0.64 + top) / 2, zc - 0.24, 0.05, top - 0.64, 0.045, K.white);
    }
    for (const sx of [-2.1, 2.1]) {
      p.push(sx, 3.12, -0.75, 0, 0.424 - 0.32);
      p.add(BOX, 0, 0.0, 0.32, 0.6, 0.02, 0.64, glass, GLASS);
      for (const k of [-0.3, 0.3]) p.add(BOX, k, 0, 0.32, 0.04, 0.04, 0.66, K.white);
      p.add(BOX, 0, 0, 0.64, 0.62, 0.04, 0.04, K.white);
      p.pop();
      p.seg(sx + 0.2, 2.83, -0.1, sx + 0.2, 3.04, -0.13, 0.02, K.iron);
    }
    // The door stands open on the garden, cut or not.
    p.tag(0);
    p.push(0.45, 0, 1.5, 1.15);
    p.add(BOX, -0.44, 1.1, 0, 0.84, 1.9, 0.02, glass, GLASS);
    for (const [x, y, w, t] of [[-0.03, 1.05, 0.06, 2.1], [-0.85, 1.05, 0.06, 2.1], [-0.44, 2.07, 0.88, 0.06], [-0.44, 0.05, 0.88, 0.1], [-0.44, 0.6, 0.88, 0.05]]) p.add(BOX, x, y, 0, w, t, 0.05, K.white);
    p.add(BOX, -0.44, 0.32, 0, 0.8, 0.5, 0.03, K.white);
    p.pop();
    // The vine, trained up the roof from the back corner, its bunches hanging under the glass.
    p.tag(1);
    p.seg(-3.25, 0, -1.2, -3.25, 2.6, -1.0, 0.09, K.trunk);
    p.seg(-3.25, 2.55, -1.0, -3.25, 3.1, -1.0, 0.07, K.trunk);
    for (const [y, z] of [[3.08, -1.0], [2.55, 0.2]]) {
      p.seg(-3.25, y, z, 3.3, y, z, 0.05, K.trunk);
      for (let x = -3.0; x < 3.3; x += 0.42) {
        p.add(LUMP, x, y - 0.06, z + (Rk() - 0.5) * 0.3, 0.28, 0.08, 0.24, LEAVES[(x * 3 | 0) & 3], LEAF, 0.15);
        if (Rk() < 0.45) p.add(CONE, x + 0.1, y - 0.12, z + 0.1, 0.13, 0.22, 0.13, C("#5b3a5e"), PUFF, 0.15, 0, 0, PI);
      }
    }
    p.seg(-3.25, 2.55, 0.2, -3.25, 3.08, -1.0, 0.05, K.trunk);
    p.tag(0);
    p.room(0, 0, 3.45, 1.35, 0, 0.6);
    p.block(0, -1.5, 3.75, 0.15);
    for (const s of [-1, 1]) { p.block(s * 2.03, 1.5, 1.58, 0.13); p.block(s * 3.6, 0.0, 0.13, 1.5); }
    // The staging: seed trays and pricked-out seedlings on two tiers.
    for (const [y, z, d] of [[0.8, -0.8, 0.5], [1.25, -1.17, 0.3]]) {
      p.add(BOX, -2.0, y, z, 2.8, 0.04, d, K.plank);
      for (const x of [-3.35, -2.0, -0.65]) p.add(BOX, x, y / 2, z, 0.05, y, 0.05, K.wood);
      for (let x = -3.25; x < -0.7; x += 0.2) {
        const g = Rk();
        if (y < 1 && x > -2.4 && x < -1.5) continue;
        p.add(CYL, x, y + 0.02, z + (Rk() - 0.5) * 0.12, 0.13, 0.12, 0.13, K.pot);
        p.add(LUMP, x, y + 0.17, z, 0.06 + g * 0.04, 0.04 + g * 0.05, 0.06 + g * 0.04, LEAVES[(g * 4) | 0], LEAF, 0.2);
      }
    }
    p.add(BOX, -1.95, 0.85, -0.8, 0.8, 0.06, 0.4, C("#3a3532"));
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) p.add(BALL, -2.25 + i * 0.12, 0.9, -0.92 + j * 0.12, 0.035, 0.03, 0.035, C("#7ab35a"), LEAF, 0.1);
    p.block(-2.0, -0.95, 1.4, 0.35);
    // The potting bench: three builders' quotes for the kitchen roof laid side by side, one ticked in red.
    p.add(BOX, 1.4, 0.84, -0.95, 1.6, 0.04, 0.7, K.plank);
    p.add(BOX, 1.4, 1.02, -1.28, 1.6, 0.32, 0.03, K.plank);
    for (const sx of [-0.74, 0.74]) for (const sz of [-0.3, 0.3]) p.add(BOX, 1.4 + sx, 0.42, -0.95 + sz, 0.06, 0.84, 0.06, K.wood);
    [[0.95, 0.04], [1.32, -0.06], [1.69, 0.08]].forEach(([x, r], k) => {
      p.add(BOX, x, 0.865, -0.82, 0.28, 0.004, 0.38, K.paper, MATTE, 0, 0, r);
      for (let j = 0; j < 5; j++) p.add(BOX, x - 0.02, 0.868, -0.94 + j * 0.06, 0.18 - (j % 2) * 0.05, 0.002, 0.012, K.ink, MATTE, 0, 0, r);
      p.add(BOX, x + 0.05, 0.868, -0.67, 0.1, 0.002, 0.018, k === 1 ? K.red : K.ink, MATTE, 0, 0, r);
    });
    p.add(BOX, 1.26, 0.871, -0.66, 0.05, 0.002, 0.018, K.red, MATTE, 0, 0, -0.9);
    p.add(BOX, 1.31, 0.871, -0.68, 0.11, 0.002, 0.018, K.red, MATTE, 0, 0, 0.8);
    p.add(CYL, 2.0, 0.86, -1.1, 0.1, 0.03, 0.1, K.brass);
    p.add(BALL, 2.0, 0.98, -1.1, 0.1, 0.14, 0.1, C("#fff2cf"), GLOW, 0, 0.9);
    p.add(CYL, 2.0, 1.06, -1.1, 0.06, 0.1, 0.06, K.dark);
    p.glow(2.0, 1.0, -1.1, 1.0, K.warm, 0.7);
    p.lamp(1.4, -0.6, 2.8, 0.45);
    for (const [x, z, s] of [[0.78, -1.15, 1], [0.9, -1.1, 0.8], [0.72, -1.0, 0.7]]) p.add(CYL, x, 0.86, z, 0.16 * s, 0.14 * s, 0.16 * s, K.pot);
    p.seg(1.75, 0.87, -0.6, 1.95, 0.87, -0.72, 0.03, K.oak);
    p.add(BOX, 2.02, 0.87, -0.77, 0.08, 0.01, 0.12, K.steel, MATTE, 0, 0.6);
    p.add(BOX, 1.4, 0.04, -0.95, 1.4, 0.08, 0.5, C("#6b5a48"));
    p.block(1.4, -0.95, 0.8, 0.35);
    // The water barrel, and tomatoes up their canes along the glass.
    p.add(CYL, 3.05, 0, -0.95, 0.62, 0.82, 0.62, K.oak);
    for (const y of [0.12, 0.7]) p.add(CYL, 3.05, y, -0.95, 0.64, 0.04, 0.64, K.iron);
    p.add(CYL, 3.05, 0.8, -0.95, 0.54, 0.01, 0.54, K.water, GLOW, 0, 0.2);
    p.solid(3.05, -0.95, 0.35);
    for (const [a0, a1] of [[-3.2, -0.8], [0.9, 3.2]]) {
      p.add(BOX, (a0 + a1) / 2, 0.06, 1.1, a1 - a0 + 0.2, 0.12, 0.34, C("#6b7d4a"));
      for (let x = a0; x <= a1 + 0.01; x += (a1 - a0) / 3) {
        p.seg(x, 0.1, 1.1, x, 1.85, 1.12, 0.025, K.straw);
        for (let k = 0; k < 4; k++) p.add(LUMP, x + (Rk() - 0.5) * 0.2, 0.45 + k * 0.38, 1.1, 0.2, 0.18, 0.16, LEAVES[k & 3], LEAF, 0.25);
        for (let k = 0; k < 3; k++) p.add(BALL, x + (Rk() - 0.5) * 0.24, 0.5 + Rk() * 1.1, 1.18, 0.045, 0.045, 0.045, Rk() < 0.75 ? C("#d9442e") : C("#e98a2e"), MATTE, 0.25);
      }
      p.block((a0 + a1) / 2, 1.1, (a1 - a0) / 2 + 0.1, 0.17);
    }
    // A cold frame on the gravel outside, lettuces under its lids.
    G(9);
    const cf = C("#b0614a");
    p.add(BOX, 2.2, 0.15, 1.8, 2.4, 0.9, 0.1, cf, STONE);
    p.add(BOX, 2.2, 0.075, 2.5, 2.4, 0.75, 0.1, cf, STONE);
    for (const x of [1.05, 3.35]) p.add(BOX, x, 0.12, 2.15, 0.1, 0.84, 0.8, cf, STONE);
    p.add(BOX, 2.2, 0.2, 2.15, 2.2, 0.04, 0.6, K.soil);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) p.add(LUMP, 1.35 + i * 0.29, 0.29, 1.98 + j * 0.32, 0.12, 0.08, 0.12, i % 3 ? C("#8fc25a") : C("#a2433f"), LEAF, 0.1);
    for (const [x, lift] of [[1.62, 0], [2.78, 0.55]]) {
      p.push(x, 0.6, 1.76, 0, 0.185 - lift);
      p.add(BOX, 0, 0, 0.4, 1.18, 0.02, 0.8, glass, GLASS);
      for (const k of [-0.58, 0, 0.58]) p.add(BOX, k, 0.01, 0.4, 0.04, 0.04, 0.82, K.white);
      p.pop();
    }
    p.block(2.2, 2.15, 1.25, 0.42);

    // The dipping pond where the walks cross: a stone kerb, lilies, a clump of flag iris.
    place(p, L, 0, 0, 0, 10);
    p.add(CYL, 0, -0.02, 0, 2.7, 0.06, 2.7, K.water, GLOW, 0, 0.25);
    for (let k = 0; k < 18; k++) {
      const a = k * TAU / 18;
      p.add(BOX, Math.cos(a) * 1.42, 0.05, Math.sin(a) * 1.42, 0.26, 0.12, 0.52, K.flag, STONE, 0, 0, -a);
    }
    for (const [x, z, s] of [[0.5, 0.3, 1], [-0.4, 0.55, 0.8], [0.1, -0.6, 0.9], [-0.7, -0.2, 0.7]]) {
      p.add(CYL, x, 0.045, z, 0.32 * s, 0.01, 0.3 * s, C("#5b8f3a"));
      if (s > 0.75) p.add(BALL, x + 0.05, 0.08, z, 0.07, 0.05, 0.07, s === 1 ? C("#f4d7e0") : K.white, PUFF);
    }
    for (const [x, z] of [[-1.05, -0.75], [1.0, -0.85]]) for (let k = 0; k < 7; k++) {
      const a = k * 0.9;
      p.add(CONE, x + Math.cos(a) * 0.05, 0.05, z + Math.sin(a) * 0.05, 0.05, 0.6 + (k % 3) * 0.12, 0.02, K.leafDark, LEAF, 0.4, 0, a, Math.cos(a) * 0.2, Math.sin(a) * 0.2);
      if (k % 3 === 0) p.add(BALL, x + Math.cos(a) * 0.12, 0.62, z + Math.sin(a) * 0.12, 0.07, 0.06, 0.07, C("#f2c94c"), PUFF, 0.4);
    }
    p.solid(0, 0, 1.55);

    // Box hedging round the herb and cutting beds; boards round the vegetable beds.
    const run = (x0, z0, x1, z1, ht, w, col, mat = LEAF) => {
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
      place(p, L, (x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(dx, dz), x0);
      p.add(BOX, 0, ht / 2 - 0.04, 0, w, ht, len + w, col, mat, mat === LEAF ? 0.05 : 0);
    };
    const boxC = C("#3f5f36");
    for (const [a, b] of [[[2.0, -2.9], [3.0, -2.9]], [[3.0, -2.9], [4.6, -1.3]], [[4.6, -1.3], [2.0, -1.3]], [[2.0, -1.3], [2.0, -2.9]]]) run(...a, ...b, 0.3, 0.24, boxC);
    for (const [cx, cz, hw, hd] of [[-7.95, -2.15, 2.25, 0.85]]) for (const s of [-1, 1]) {
      run(cx - hw, cz + s * hd, cx + hw, cz + s * hd, 0.3, 0.24, boxC);
      run(cx + s * hw, cz - hd, cx + s * hw, cz + hd, 0.3, 0.24, boxC);
    }
    for (const [cx, cz, hw, hd] of [[-6.1, 3.05, 4.1, 1.85], [-5.7, 7.75, 4.5, 2.05]]) for (const s of [-1, 1]) {
      run(cx - hw, cz + s * hd, cx + hw, cz + s * hd, 0.16, 0.06, K.plank, MATTE);
      run(cx + s * hw, cz - hd, cx + s * hw, cz + hd, 0.16, 0.06, K.plank, MATTE);
    }
    // The herb bed: sage, thyme, rosemary, chives and a lavender or two.
    const herbs = [C("#8fa58a"), C("#6f8f4a"), C("#4f6f4a"), C("#7aa65a"), C("#9a8fc0")];
    for (let x = 2.3; x < 4.6; x += 0.42) for (let z = -2.65; z < -1.5; z += 0.42) {
      if (x - z > 5.55) continue;
      const k = (Rk() * herbs.length) | 0, s = 0.7 + Rk() * 0.5;
      place(p, L, x + (Rk() - 0.5) * 0.12, z + (Rk() - 0.5) * 0.12, Rk() * TAU, x * z);
      p.add(LUMP, 0, 0.1 * s, 0, 0.2 * s, 0.15 * s, 0.19 * s, herbs[k], LEAF, 0.3);
      if (k === 4) for (let j = 0; j < 5; j++) p.add(CONE, Math.cos(j * 1.3) * 0.08, 0.2, Math.sin(j * 1.3) * 0.08, 0.04, 0.24, 0.04, C("#8a7cc0"), PUFF, 0.5);
    }
    // The cutting bed: sweet peas up two wigwams, dahlias along the front.
    for (const wx of [-9.3, -6.6]) {
      place(p, L, wx, -1.9, 0, wx);
      for (let k = 0; k < 5; k++) {
        const a = k * TAU / 5;
        p.seg(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38, 0, 1.9, 0, 0.025, K.straw);
        for (let j = 0; j < 4; j++) {
          const u = 0.15 + j * 0.2, r = 0.38 * (1 - u);
          p.add(LUMP, Math.cos(a) * r, u * 1.9, Math.sin(a) * r, 0.12, 0.14, 0.12, LEAVES[j & 3], LEAF, 0.3);
          p.add(BALL, Math.cos(a + 0.3) * (r + 0.06), u * 1.9 + 0.08, Math.sin(a + 0.3) * (r + 0.06), 0.04, 0.036, 0.04, [C("#e7a0c8"), C("#b58ad8"), K.white, C("#e86a8a")][(k + j) & 3], PUFF, 0.3);
        }
      }
      p.solid(0, 0, 0.45);
    }
    for (let k = 0; k < 9; k++) {
      const x = -9.8 + k * 0.4, c = [C("#a02838"), C("#e8763a"), C("#e7a0c8"), C("#f2c94c")][k & 3];
      place(p, L, x, -2.6 + (k % 2) * 0.12, k, k);
      p.add(LUMP, 0, 0.3, 0, 0.18, 0.3, 0.18, LEAVES[k & 3], LEAF, 0.3);
      p.add(BALL, 0.05, 0.72 + (k % 3) * 0.08, 0.04, 0.09, 0.06, 0.09, c, PUFF, 0.4);
      if (k % 2) p.add(BALL, -0.08, 0.6, -0.03, 0.07, 0.05, 0.07, c, PUFF, 0.4);
    }
    // The vegetable beds: cabbages, leeks and onions in their rows; beans, rhubarb under its forcers, potatoes earthed up.
    const crop = (x0, x1, z0, z1, dx, dz, fn) => {
      for (let z = z0; z <= z1 + 0.01; z += dz) for (let x = x0; x <= x1 + 0.01; x += dx) { place(p, L, x + (Rk() - 0.5) * 0.06, z, Rk() * TAU, x + z); fn(); }
    };
    crop(-9.9, -7.6, 1.62, 4.5, 0.46, 0.72, () => {
      p.add(LUMP, 0, 0.1, 0, 0.22, 0.13, 0.22, C("#7fa88a"), LEAF, 0.1);
      p.add(BALL, 0, 0.16, 0, 0.11, 0.1, 0.11, C("#b8d0a6"), LEAF);
    });
    crop(-7.1, -5.3, 1.62, 4.5, 0.3, 0.72, () => {
      p.add(CYL, 0, 0, 0, 0.07, 0.35, 0.07, C("#e8efd8"));
      for (let k = 0; k < 4; k++) p.add(CONE, 0, 0.3, 0, 0.05, 0.4, 0.03, C("#5d8a5a"), LEAF, 0.3, 0, k * 0.8, 0.35 * (k % 2 ? 1 : -1));
    });
    crop(-5.0, -3.7, 1.62, 4.5, 0.24, 0.36, () => {
      p.add(BALL, 0, 0.05, 0, 0.06, 0.05, 0.06, C("#c99a5a"));
      p.add(CONE, 0, 0.08, 0, 0.03, 0.26, 0.03, C("#7aa65a"), LEAF, 0.2);
    });
    crop(-3.25, -2.45, 1.9, 4.3, 0.8, 0.8, () => {
      for (let k = 0; k < 4; k++) {
        const a = k * 1.6;
        p.seg(0, 0, 0, Math.cos(a) * 0.28, 0.42, Math.sin(a) * 0.28, 0.04, C("#c0405a"));
        p.add(LUMP, Math.cos(a) * 0.32, 0.46, Math.sin(a) * 0.32, 0.26, 0.05, 0.22, LEAVES[k & 3], LEAF, 0.3);
      }
    });
    for (const [x, z] of [[-2.45, 2.3], [-3.25, 3.9]]) {
      place(p, L, x, z, 0, x);
      p.add(CYL, 0.0, 0, 0.0, 0.42, 0.55, 0.42, K.pot);
      p.add(BALL, 0.0, 0.55, 0.0, 0.21, 0.12, 0.21, K.pot);
      p.add(BALL, 0.0, 0.7, 0.0, 0.06, 0.06, 0.06, K.pot);
    }
    beanPoles(p, ...L.at(-8.4, 7.2), f);
    beanPoles(p, ...L.at(-8.4, 8.6), f);
    crop(-6.6, -4.6, 6.1, 9.4, 0.5, 0.55, () => {
      p.add(LUMP, 0, 0.04, 0, 0.24, 0.12, 0.2, K.soil);
      p.add(LUMP, 0, 0.2, 0, 0.2, 0.15, 0.18, LEAVES[1], LEAF, 0.2);
    });
    crop(-3.9, -1.6, 6.1, 9.4, 0.36, 0.42, () => {
      for (let k = 0; k < 5; k++) p.add(CONE, 0, 0.02, 0, 0.04, 0.3, 0.02, C("#6fa04a"), LEAF, 0.4, 0, k * 1.2, 0.3);
    });
    scarecrow(p, ...L.at(-4.2, 7.75), f + 0.35);
    // Pears trained flat along the west wall, a bench in the rose arch at the end of the walk, another at the north seat.
    espalier(p, ...L.at(-10.55, 3.0), f + HALF, 1);
    espalier(p, ...L.at(-10.55, 7.6), f + HALF, 2);
    bench(p, ...L.at(-10.2, 0), f + HALF);
    place(p, L, -9.6, 0, 0, 11);
    for (const s of [-1, 1]) {
      p.seg(0, 0, s * 0.82, 0, 2.05, s * 0.82, 0.05, K.iron);
      for (let k = 0; k < 6; k++) p.add(LUMP, (Rk() - 0.5) * 0.15, 0.35 + k * 0.32, s * 0.85, 0.16, 0.2, 0.16, LEAVES[k & 3], LEAF, 0.2);
    }
    for (let k = 0; k <= 8; k++) {
      const a = PI * k / 8, a2 = PI * (k + 1) / 8, y = 2.05 + Math.sin(a) * 0.55, z = Math.cos(a) * 0.82;
      if (k < 8) p.seg(0, y, z, 0, 2.05 + Math.sin(a2) * 0.55, Math.cos(a2) * 0.82, 0.05, K.iron);
      p.add(LUMP, (Rk() - 0.5) * 0.2, y + 0.04, z, 0.2, 0.16, 0.2, LEAVES[k & 3], LEAF, 0.2);
      p.add(BALL, 0.14 * (k % 2 ? 1 : -1), y - 0.05, z, 0.05, 0.045, 0.05, C("#e7a0a8"), PUFF, 0.2);
    }
    bench(p, ...L.at(0, 9.75), f + PI);
    // The orchard in long grass: apples, the hen house and its hens, two hives against the wall.
    for (const [x, z, v] of [[2.8, 2.9, 0.21], [6.6, 2.3, 0.47], [3.0, 7.0, 0.63], [6.2, 5.6, 0.85]]) appleTree(p, ...L.at(x, z), 0.85, v);
    henHouse(p, ...L.at(4.6, 4.3), f - 0.4);
    [[3.6, 3.4, 0.4, "#8a4a2a"], [5.4, 3.15, -1.2, "#efe8d8"], [4.0, 5.5, 2.4, "#2e2a26"], [5.7, 5.0, 1.0, "#b8743a"], [3.25, 4.7, -2.2, "#8a4a2a"]].forEach(([x, z, t, c]) => hen(p, ...L.at(x, z), f + t, C(c)));
    hive(p, ...L.at(9.4, 2.4), f - 3 * PI / 4);
    hive(p, ...L.at(8.6, 3.6), f - 3 * PI / 4);
    // The drying green: sheets, shirts and a small boy's dungarees on the line.
    place(p, L, -3.1, -2.2, 0, 12);
    for (const s of [-1, 1]) {
      p.seg(s * 1.9, 0, 0, s * 1.9, 1.95, 0, 0.07, K.wood);
      p.seg(s * 1.9, 1.85, -0.2, s * 1.9, 1.85, 0.2, 0.05, K.wood);
    }
    const sag = x => 1.85 - 0.18 * (1 - (x / 1.9) ** 2);
    for (let k = 0; k < 8; k++) p.seg(-1.9 + k * 0.475, sag(-1.9 + k * 0.475), 0, -1.9 + (k + 1) * 0.475, sag(-1.9 + (k + 1) * 0.475), 0, 0.012, K.white);
    [[-1.3, 0.9, 0.85, K.white], [-0.25, 0.5, 0.55, C("#8fb4d8")], [0.35, 0.36, 0.42, C("#f2c94c")], [0.85, 0.34, 0.44, C("#3f6e9e")], [1.35, 0.5, 0.36, K.check]].forEach(([x, w, ht, c]) => {
      p.add(BOX, x, sag(x) - ht / 2, 0, w, ht, 0.015, c, WOOL, 0.6);
      for (const k of [-0.4, 0.4]) p.add(BOX, x + k * w, sag(x) + 0.01, 0, 0.025, 0.06, 0.03, K.wood);
    });
    p.add(CYL, 1.4, 0, 0.6, 0.5, 0.2, 0.36, K.wicker);
    p.add(LUMP, 1.4, 0.2, 0.6, 0.2, 0.07, 0.15, K.white, WOOL);
    for (const s of [-1, 1]) p.solid(s * 1.9, 0, 0.15);
    // Round the cottage: hollyhocks against the front, bay trees by the door, the water butt, the compost and the logs.
    for (const [x, z] of [[-8.25, -5.0], [-7.85, -4.95], [-0.95, -5.05], [-0.65, -4.95]]) hollyhock(p, ...L.at(x, z), (x * 7.3) % 1 + 0.5);
    for (const x of [-4.35, -2.85]) {
      place(p, L, x, -4.85, 0, x);
      p.add(CYL, 0, 0, 0, 0.42, 0.36, 0.42, C("#b0614a"));
      p.add(CYL, 0, 0.34, 0, 0.46, 0.05, 0.46, shade(C("#b0614a"), 0.9));
      p.seg(0, 0.36, 0, 0, 1.1, 0, 0.05, K.trunk);
      p.add(BALL, 0, 1.22, 0, 0.28, 0.28, 0.28, C("#3f5f36"), LEAF, 0.1);
      p.solid(0, 0, 0.25);
    }
    place(p, L, 0.25, -6.0, 0, 13);
    p.add(BOX, 0, 0.18, 0, 0.7, 0.36, 0.7, brick, STONE);
    p.add(CYL, 0, 0.36, 0, 0.66, 0.92, 0.66, C("#3f4f40"));
    p.add(CYL, 0, 1.28, 0, 0.7, 0.04, 0.7, shade(C("#3f4f40"), 0.85));
    p.seg(0, 0.5, 0.33, 0, 0.5, 0.42, 0.04, K.brass);
    p.add(CYL, 0.55, 0, 0.3, 0.3, 0.3, 0.3, C("#5f7f6a"));
    p.seg(0.68, 0.24, 0.3, 0.98, 0.42, 0.3, 0.04, C("#5f7f6a"));
    p.add(TORUS, 0.55, 0.32, 0.3, 0.2, 0.2, 0.3, C("#5f7f6a"));
    p.solid(0.15, 0, 0.5);
    place(p, L, 0.6, -9.6, 0, 14);
    for (let k = 0; k < 6; k++) for (const [x, z, w, d] of [[0, -0.55, 1.2, 0.05], [0, 0.55, 1.2, 0.05], [-0.6, 0, 0.05, 1.1], [0.6, 0, 0.05, 1.1]]) p.add(BOX, x, 0.08 + k * 0.17, z, w, 0.12, d, shade(K.plank, 0.85 + (k % 2) * 0.1));
    p.add(LUMP, 0, 0.9, 0, 0.55, 0.18, 0.5, C("#6b5a3a"));
    p.add(LUMP, 0.2, 1.0, 0.1, 0.22, 0.08, 0.16, LEAVES[2], LEAF);
    p.block(0, 0, 0.62, 0.6);
    place(p, L, -10.3, -8.5, 0, 15);
    for (let r = 0; r < 6; r++) for (let k = 0; k < 12; k++) p.add(CYL, -0.4, 0.11 + r * 0.19, -1.3 + k * 0.22 + (r % 2) * 0.1, 0.2, 0.8, 0.2, shade(K.trunk, 0.85 + ((r * 5 + k * 3) % 7) * 0.05), MATTE, 0, 0, 0, 0, -HALF);
    p.add(BOX, 0, 1.5, 0, 1.15, 0.05, 3.0, C("#4a5052"), STONE, 0, 0, 0, 0, -0.25);
    for (const z of [-1.4, 1.4]) p.add(BOX, 0.45, 0.68, z, 0.08, 1.36, 0.08, K.wood);
    p.block(0, 0, 0.5, 1.5);
    // The week-board by the terrace, read by everyone passing.
    weekBoard(p, ...ahead(L, 2, 0.62), facing(L, 2) + PI);
    return { ...h, paved: true };
  },
  // The manor: a Georgian house on the loch. Inside, a library round the fire on one side and a speaking hall on the other.
  manor(p, st, L, f) {
    const m = Math.sin(f) > 0 ? 1 : -1, marble = C("#ece6dc"), dark = C("#3a2a1e"), crimson = C("#8a2a2e"), T = 0.24;
    const h = georgian(p, ...L.house, f, { back: [2.6 * m, 4.4 * m] });
    const [hx, hz] = L.house, H = (x, z) => h.at(m * x, z), I = (ph = 0) => p.frame(hx, h.y, hz, f, 1, ph), hd = h.hd, hw = h.hw;
    // The library fireplace: a marble surround, the fire, a clock and candles, and an ancestor above.
    I(1);
    p.push(m * -2.4, 0, -hd + T / 2, 0);
    // The chimney breast is built round a sooty firebox, so the fire sits back inside the marble.
    const breast = C("#556b55"), soot = C("#1d1714");
    for (const s of [-1, 1]) {
      p.add(BOX, s * 0.67, 1.7, 0.225, 0.46, 3.4, 0.45, breast);
      p.add(BOX, s * 0.43, 0.5, 0.3, 0.02, 1.0, 0.36, soot);
    }
    p.add(BOX, 0, 2.2, 0.225, 0.88, 2.4, 0.45, breast);
    p.add(BOX, 0, 0.5, 0.12, 0.88, 1.0, 0.04, soot);
    p.add(BOX, 0, 0.99, 0.3, 0.86, 0.02, 0.36, soot);
    p.add(BOX, 0, 3.28, 0.3, 1.9, 0.24, 0.6, K.cream);
    for (const s of [-1, 1]) p.add(BOX, s * 0.55, 0.6, 0.48, 0.22, 1.2, 0.07, marble, STONE);
    p.add(BOX, 0, 1.13, 0.48, 1.32, 0.2, 0.07, marble, STONE);
    p.add(BOX, 0, 1.27, 0.52, 1.56, 0.06, 0.2, marble, STONE);
    for (const k of [-0.26, 0.26]) p.add(BOX, k, 0.1, 0.32, 0.05, 0.2, 0.24, K.iron);
    p.add(BOX, 0, 0.2, 0.32, 0.58, 0.04, 0.24, K.iron);
    for (const [k, z] of [[0.2, 0.27], [0.22, 0.36]]) p.add(CYL, k, 0.24, z, 0.09, 0.42, 0.09, K.trunk, MATTE, 0, 0, 0, 0, HALF);
    p.add(BALL, 0, 0.26, 0.32, 0.26, 0.09, 0.12, K.ember, GLOW, 0.4, 1);
    p.add(BALL, 0.02, 0.38, 0.32, 0.12, 0.22, 0.08, K.coal, GLOW, 0.6, 1);
    p.add(BALL, -0.1, 0.33, 0.3, 0.07, 0.14, 0.06, K.coal, GLOW, 0.7, 1);
    p.add(BOX, 0, 0.02, 0.78, 1.9, 0.04, 0.62, marble, STONE);
    p.add(BOX, 0, 0.08, 1.06, 1.36, 0.08, 0.03, K.brass);
    for (const s of [-1, 1]) p.add(BALL, s * 0.68, 0.12, 1.06, 0.04, 0.04, 0.04, K.brass);
    p.add(BOX, 0, 1.44, 0.5, 0.24, 0.3, 0.13, dark);
    p.add(CYL, 0, 1.5, 0.565, 0.16, 0.01, 0.16, K.cream, MATTE, 0, 0, 0, HALF);
    for (const k of [-0.62, 0.62]) {
      p.add(CYL, k, 1.3, 0.52, 0.07, 0.22, 0.07, K.brass);
      p.add(CYL, k, 1.52, 0.52, 0.035, 0.14, 0.035, K.cream);
      p.glow(k, 1.7, 0.55, 0.35, K.warm, 0.8);
    }
    p.add(BOX, 0, 2.3, 0.47, 0.92, 1.12, 0.05, K.gold);
    p.add(BOX, 0, 2.3, 0.5, 0.78, 0.98, 0.02, C("#3d3a2a"));
    p.add(BOX, 0, 2.12, 0.512, 0.4, 0.4, 0.01, C("#2f3b4c"));
    p.add(BOX, 0, 2.27, 0.514, 0.1, 0.08, 0.01, K.cloth);
    p.add(BALL, 0, 2.42, 0.512, 0.1, 0.12, 0.01, C("#e0b896"));
    p.add(BALL, 0, 2.5, 0.512, 0.11, 0.07, 0.012, C("#e9e4da"));
    p.glow(0, 0.4, 0.8, 1.6, K.coal, 0.9);
    p.lamp(0, 1.2, 5, 0.75);
    p.block(0, 0.45, 0.95, 0.5);
    p.pop();
    // Books to the ceiling either side of the fire, a brass rail and a library ladder.
    bookcase(p, ...H(-4.375, -3.2), f, 1.95, 2.95, 51);
    bookcase(p, ...H(0.15, -3.2), f, 2.9, 2.95, 53);
    I(2);
    for (const [a, b] of [[-5.35, -3.3], [-1.5, 1.6]]) p.seg(m * a, 2.62, -2.96, m * b, 2.62, -2.96, 0.035, K.brass);
    for (const s of [-0.22, 0.22]) p.seg(m * (0.9 + s), 0, -2.42, m * (0.9 + s), 2.66, -2.94, 0.05, K.oak);
    for (let k = 1; k < 8; k++) p.seg(m * 0.68, k * 0.33, -2.42 - k * 0.064, m * 1.12, k * 0.33, -2.42 - k * 0.064, 0.035, K.oak);
    // The hearth rug, and the deerhound asleep on it.
    p.add(BOX, m * -2.4, 0.006, -1.85, 1.7, 0.008, 0.9, C("#d9c9a8"), WOOL);
    p.push(m * -2.5, 0.012, -1.85, m * (HALF + 0.25));
    const hound = C("#8a8580");
    p.add(BALL, 0, 0.15, 0, 0.16, 0.14, 0.4, hound, WOOL);
    p.add(BALL, 0.03, 0.13, -0.34, 0.15, 0.12, 0.15, shade(hound, 0.95), WOOL);
    for (const sx of [-1, 1]) p.seg(sx * 0.06, 0.05, 0.22, sx * 0.05, 0.04, 0.6, 0.055, hound);
    p.seg(0, 0.18, 0.3, 0, 0.13, 0.5, 0.12, hound, WOOL);
    p.add(BALL, 0, 0.11, 0.56, 0.075, 0.075, 0.12, hound, WOOL);
    p.add(BALL, 0, 0.09, 0.69, 0.045, 0.045, 0.08, shade(hound, 0.75));
    p.add(BALL, 0, 0.1, 0.77, 0.022, 0.02, 0.02, K.ink);
    for (const sx of [-1, 1]) p.add(BALL, sx * 0.06, 0.15, 0.5, 0.025, 0.04, 0.06, shade(hound, 0.7), WOOL, 0, 0, 0, 0.6);
    p.seg(0.02, 0.1, -0.44, 0.14, 0.05, -0.56, 0.05, hound, WOOL);
    p.seg(0.14, 0.05, -0.56, 0.2, 0.04, -0.34, 0.045, hound, WOOL);
    p.seg(0.26, 0.03, -0.66, 0.4, 0.03, -0.5, 0.035, hound, WOOL);
    p.pop();
    // A Persian rug under the long table where the decks are laid out.
    for (const [w, d, c] of [[3.8, 2.2, C("#2f3b4c")], [3.6, 2.0, C("#7a2e2e")], [3.2, 1.6, C("#c9a24a")], [3.06, 1.46, C("#7a2e2e")]]) p.add(BOX, m * -2.2, 0.004 + w * 0.0012, 0.2, w, 0.006, d, c, WOOL);
    for (let k = 0; k < 7; k++) p.add(BOX, m * (-3.5 + k * 0.43), 0.012, 0.2, 0.16, 0.006, 0.16, C("#2f3b4c"), WOOL, 0, 0, PI / 4);
    // A globe on its stand by the window.
    p.push(m * -4.7, 0, 1.2, 0.5);
    for (let k = 0; k < 3; k++) { const a = k * 2.094; p.seg(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24, 0, 0.56, 0, 0.04, K.oak); }
    p.add(CYL, 0, 0.5, 0, 0.12, 0.1, 0.12, K.oak);
    p.add(TORUS, 0, 0.72, 0, 0.84, 0.84, 0.4, K.oak, MATTE, 0, 0, 0, HALF);
    p.add(BALL, 0, 0.88, 0, 0.3, 0.3, 0.3, C("#7b9aa6"));
    for (const [a, b, s] of [[0.3, 0.4, 0.13], [1.6, -0.2, 0.1], [2.6, 0.5, 0.12], [4.2, -0.4, 0.09], [5.3, 0.1, 0.11]]) {
      p.add(LUMP, Math.sin(a) * Math.cos(b) * 0.27, 0.88 + Math.sin(b) * 0.27, Math.cos(a) * Math.cos(b) * 0.27, s, s * 0.8, s * 0.7, C("#cdbf92"), MATTE, 0, 0, a);
    }
    p.add(TORUS, 0, 0.88, 0, 0.74, 0.74, 0.3, K.brass, MATTE, 0, 0, 0.35);
    p.solid(0, 0, 0.36);
    p.pop();
    wingback(p, ...H(-1.05, -2.3), f - m * (HALF - 0.35), C("#6b2e2a"));
    table(p, ...H(-2.2, 0.2), f, 3.0, 1.0, dark);
    dress(p, "story");
    const report = WORKS.get("manor");
    if (report) {
      // The End of Design, bound, at one end of the long table; its chapters fanned out at the other.
      const R = 0.885;
      p.push(1.27, R, 0.27, -0.12, 0, 0, 1.2);
      p.add(BOX, 0, 0.024, 0, 0.25, 0.046, 0.33, K.cream);
      p.add(BOX, -0.112, 0.025, 0, 0.035, 0.05, 0.335, crimson);
      p.add(BOX, 0.015, 0.048, -0.08, 0.15, 0.003, 0.045, K.ink);
      for (const [z, w] of [[-0.02, 0.12], [0.005, 0.09]]) p.add(BOX, 0.015 - (0.15 - w) / 2, 0.048, z, w, 0.002, 0.008, shade(K.ink, 2.2));
      p.add(BOX, 0.06, 0.004, 0.19, 0.012, 0.004, 0.08, crimson, MATTE, 0, 0, 0.15);
      p.pop();
      report.items.forEach((it, k) => {
        p.push(-1.38 + k * 0.055, R + 0.003 + k * 0.004, 0.3 - Math.abs(k - 2) * 0.02, -0.3 + k * 0.15);
        p.add(BOX, 0, 0, 0, 0.17, 0.005, 0.24, K.paper);
        picture(p, 0, 0.004, -0.02, 0.15, 0.15, it.tones);
        p.add(BOX, 0, 0.004, 0.085, 0.12, 0.002, 0.012, K.ink);
        p.pop();
      });
      p.spot(report.id, 1.27, R + 0.05, 0.27);
    }
    for (const x of [-3.0, -1.4]) chair(p, ...H(x, 1.15), f + PI);
    I(3);
    for (const x of [-3.2, -1.2]) {
      p.add(CYL, m * x, 0.885, 0.42, 0.16, 0.03, 0.16, K.brass);
      p.add(CYL, m * x, 0.885, 0.42, 0.03, 0.34, 0.03, K.brass);
      p.add(CONE, m * x, 1.12, 0.42, 0.3, 0.14, 0.3, C("#2f6b4a"));
      p.glow(m * x, 1.12, 0.42, 0.9, K.warm, 0.7);
    }
    // The speaking hall: a crimson runner between gilt chairs, the lectern and the deck on its easel between drapes.
    p.add(BOX, m * 2.65, 0.006, 0, 3.1, 0.008, 0.66, K.gold, WOOL);
    p.add(BOX, m * 2.65, 0.01, 0, 3.0, 0.008, 0.54, crimson, WOOL);
    for (const x of [2.3, 3.15]) for (const z of [-1.35, -0.6, 0.6, 1.35]) salonChair(p, ...H(x, z), f + m * HALF);
    lectern(p, ...ahead(L, 1, 0.5), facing(L, 1));
    I(4);
    p.push(m * (hw - T / 2), 0, 0, -m * HALF);
    for (const s of [-1, 1]) {
      p.add(BOX, s * 1.12, 1.62, 0.1, 0.5, 3.04, 0.12, crimson, WOOL);
      for (const k of [-0.13, 0.13]) p.add(BOX, s * 1.12 + k, 1.62, 0.165, 0.06, 3.0, 0.02, shade(crimson, 0.78), WOOL);
      p.add(BOX, s * 1.08, 1.1, 0.17, 0.56, 0.07, 0.04, K.gold);
    }
    p.add(BOX, 0, 3.2, 0.14, 2.9, 0.3, 0.14, crimson, WOOL);
    p.add(BOX, 0, 3.05, 0.21, 2.9, 0.04, 0.02, K.gold);
    p.add(BOX, 0, 1.9, 0.06, 1.6, 1.06, 0.05, K.gold);
    p.add(BOX, 0, 1.9, 0.09, 1.46, 0.92, 0.02, K.cloth);
    p.add(BOX, -0.22, 2.22, 0.1, 0.8, 0.08, 0.01, K.ink);
    for (let k = 0; k < 3; k++) p.add(BOX, -0.36 + k * 0.03, 2.02 - k * 0.12, 0.1, 0.56 - k * 0.12, 0.03, 0.01, C("#6b6458"));
    for (let k = 0; k < 4; k++) { const bh = 0.12 + k * 0.08; p.add(BOX, 0.2 + k * 0.13, 1.56 + bh / 2, 0.1, 0.08, bh, 0.01, k === 3 ? crimson : C("#2f3b4c")); }
    p.add(BOX, -0.38, 1.66, 0.1, 0.4, 0.24, 0.01, C("#c9a24a"));
    p.pop();
    // A brass chandelier over the chairs, its candles lit after dark.
    p.tag(1);
    p.seg(m * 2.75, 3.4, 0, m * 2.75, 2.12, 0, 0.025, K.brass);
    p.tag(0);
    p.add(TORUS, m * 2.75, 2.02, 0, 1.0, 1.0, 0.5, K.brass, MATTE, 0, 0, 0, HALF);
    p.add(BALL, m * 2.75, 2.0, 0, 0.12, 0.16, 0.12, K.brass);
    for (let k = 0; k < 6; k++) {
      const a = (k * PI) / 3, cx = m * 2.75 + Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5;
      p.add(CYL, cx, 2.04, cz, 0.05, 0.12, 0.05, K.cream);
      p.add(BALL, cx, 2.2, cz, 0.025, 0.045, 0.025, K.warm, GLOW, 0, 1);
      p.glow(cx, 2.2, cz, 0.4, K.warm, 0.7);
      const b = a + PI / 6;
      p.add(BALL, m * 2.75 + Math.cos(b) * 0.47, 1.94, Math.sin(b) * 0.47, 0.025, 0.04, 0.025, C("#e6eef2"));
    }
    p.lamp(m * 2.75, 0, 6, 0.7);
    p.lamp(m * -2.2, 0.3, 5, 0.6);
    // Outside: a lamp at the gate, a fountain on the forecourt, urns by the steps, lime walks and a box parterre.
    const a = st.yaw + 1.9 / L.gateR;
    lampPost(p, st.x + Math.sin(a) * (L.gateR - 0.8), st.z + Math.cos(a) * (L.gateR - 0.8));
    place(p, L, 0, 4.4, 0, 6);
    p.add(CYL, 0, -0.1, 0, 2.5, 0.52, 2.5, K.flag, STONE);
    p.add(TORUS, 0, 0.42, 0, 2.44, 2.44, 1.6, shade(K.flag, 1.06), STONE, 0, 0, 0, HALF);
    p.add(CYL, 0, 0.36, 0, 2.3, 0.02, 2.3, K.water, GLOW, 0, 0.25);
    p.add(CYL, 0, 0.3, 0, 0.36, 0.95, 0.36, K.flag, STONE);
    p.add(CONE, 0, 1.36, 0, 1.0, 0.2, 1.0, K.flag, STONE, 0, 0, 0, PI);
    p.add(CYL, 0, 1.34, 0, 0.92, 0.02, 0.92, K.water, GLOW, 0, 0.25);
    p.add(CYL, 0, 1.34, 0, 0.14, 0.4, 0.14, K.flag, STONE);
    p.add(BALL, 0, 1.8, 0, 0.11, 0.14, 0.11, K.flag, STONE);
    for (let k = 0; k < 8; k++) { const t = (k * PI) / 4; p.add(BALL, Math.cos(t) * 0.5, 1.0 - (k % 3) * 0.18, Math.sin(t) * 0.5, 0.04, 0.09, 0.04, K.water, PUFF, 0.3); }
    p.solid(0, 0, 1.3);
    for (const s of [-1, 1]) {
      place(p, L, s * 2.35, 1.1, 0, 7 + s);
      p.add(BOX, 0, 0.4, 0, 0.42, 0.8, 0.42, K.flag, STONE);
      p.add(BOX, 0, 0.82, 0, 0.5, 0.06, 0.5, shade(K.flag, 1.05), STONE);
      p.add(CYL, 0, 0.85, 0, 0.18, 0.12, 0.18, K.flag, STONE);
      p.add(BALL, 0, 1.12, 0, 0.26, 0.2, 0.26, K.flag, STONE);
      p.add(CYL, 0, 1.2, 0, 0.5, 0.06, 0.5, shade(K.flag, 1.05), STONE);
      p.add(BALL, 0, 1.36, 0, 0.3, 0.2, 0.3, K.leafDark, LEAF, 0.2);
      for (let k = 0; k < 4; k++) p.add(BALL, Math.cos(k * 1.6) * 0.18, 1.4, Math.sin(k * 1.6) * 0.18, 0.06, 0.05, 0.06, C("#f2f0ea"), LEAF, 0.3);
      p.solid(0, 0, 0.3);
    }
    for (const x of [-7.3, -9.6, -11.9]) for (const z of [-0.9, 3.1]) {
      place(p, L, x, z, 0, x * z);
      p.add(CYL, 0, 0, 0, 0.2, 1.9, 0.2, K.trunk);
      p.add(BOX, 0, 2.35, 0, 2.15, 1.0, 0.7, C("#5e8a3e"), LEAF, 0.2);
      for (const k of [-0.7, 0, 0.7]) p.add(LUMP, k, 2.55 + (k ? 0 : 0.12), 0, 0.5, 0.42, 0.42, shade(C("#5e8a3e"), k ? 0.94 : 1.06), LEAF, 0.3);
      p.solid(0, 0, 0.2);
    }
    // Each bed of the parterre is raised in a stone kerb, level with the highest ground under it.
    const raised = (lx, lz, w, d, ph) => {
      let hi = -Infinity, lo = Infinity;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
        const g = ground(...L.at(lx + (a * w) / 2, lz + (b * d) / 2));
        hi = Math.max(hi, g); lo = Math.min(lo, g);
      }
      const [x, z] = L.at(lx, lz), dk = hi - lo + 0.26;
      p.frame(x, hi + 0.06, z, f, 1, ph);
      p.add(BOX, 0, -dk / 2, 0, w + 0.12, dk, d + 0.12, K.flag, STONE);
    };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const box = C("#3e5f36");
      raised(8.6 + sx * 0.75, -3.6 + sz * 1.45, 1.2, 2.4, 8 + sx + 2 * sz);
      p.add(BOX, 0, 0.03, 0, 1.2, 0.06, 2.4, C("#6b4a32"));
      for (const s of [-1, 1]) {
        p.add(BOX, s * 0.49, 0.15, 0, 0.22, 0.3, 2.4, box, LEAF);
        p.add(BOX, 0, 0.15, s * 1.09, 0.76, 0.3, 0.22, box, LEAF);
      }
      p.add(CONE, 0, 0.05, 0, 0.42, 1.1, 0.42, shade(box, 1.08), LEAF, 0.1);
      for (let k = 0; k < 8; k++) p.add(BALL, ((k % 2) - 0.5) * 0.44, 0.12, (((k / 2) | 0) - 1.5) * 0.5, 0.09, 0.08, 0.09, [C("#e8a0b4"), C("#f2f0ea"), C("#9a7ec8")][(k + sx + sz + 3) % 3], LEAF, 0.3);
      p.block(0, 0, 0.6, 1.2);
    }
    place(p, L, 8.6, -3.6, 0, 8);
    p.add(CYL, 0, 0, 0, 0.3, 0.9, 0.3, K.flag, STONE);
    p.add(CYL, 0, 0.9, 0, 0.44, 0.05, 0.44, shade(K.flag, 1.05), STONE);
    p.add(BOX, 0, 1.0, 0.04, 0.02, 0.16, 0.18, K.brass, MATTE, 0, 0, 0, 0, 0.6);
    p.solid(0, 0, 0.25);
    bench(p, ...L.at(9.6, 2.4), f + 1.79);
    standingDeer(p, ...L.at(6.4, 7.6), f + 2.4, true);
    standingDeer(p, ...L.at(8.1, 8.3), f + 1.2, false);
    const tr = (lx, lz, s, v) => { const [x, z] = L.at(lx, lz); tree(p, { x, z, s, yaw: v * 7, v }); };
    tr(-8.6, -8.4, 1.35, 0.55); tr(9.0, -10.0, 1.2, 0.81);
    return h;
  },
  // The lighthouse on its basalt headland: a white Stevenson tower banded red, the keepers' harled cottage with the
  // watch room inside, the fog-horn house and the bell at the point, steps down to a landing in the west cove where
  // the tender lies, seals hauled out on the skerries and puffins along the cliff top.
  lighthouse(p, st, L, f) {
    const ochre = C("#d9b45e"), red = C("#b5443a"), black = C("#26292c"), navy = K.navy, oak = C("#7a5234");
    const h = lakeland(p, ...L.house, f, { hw: 3.0, hd: 2.1, dx: 0.9, front: [[-1.6, 1.0, 0.9, 2.0], [2.25, 0.7, 0.9, 2.0]], side: [[0, 0.8, 0.9, 2.0]],
      walls: K.white, quoin: ochre, margin: ochre, roof: C("#4f575a"), slab: C("#a7aba5"), door: navy, inner: C("#e9e4d2"),
      harl: true, porch: "hood", ivy: false, northLight: false, floor: "flag", paved: true });
    const [hx, hz] = L.house, I = (ph = 0) => p.frame(hx, h.y, hz, f, 1, ph);
    // The watch room. Varnished boarding to the dado on the two walls that stay.
    I(1);
    p.add(BOX, 0, 0.5, -1.865, 5.6, 1.0, 0.05, oak);
    p.add(BOX, -2.765, 0.5, 0, 0.05, 1.0, 3.8, oak);
    p.add(BOX, 0, 1.02, -1.83, 5.6, 0.05, 0.06, shade(oak, 0.78));
    p.add(BOX, -2.73, 1.02, 0, 0.06, 0.05, 3.8, shade(oak, 0.78));
    for (let x = -2.5; x < 2.8; x += 0.3) p.add(BOX, x, 0.5, -1.838, 0.02, 0.92, 0.01, shade(oak, 0.8));
    for (let z = -1.6; z < 1.8; z += 0.3) p.add(BOX, -2.738, 0.5, z, 0.01, 0.92, 0.02, shade(oak, 0.8));
    // The wireless desk: the set glowing, the log open in front of it, the ship's clock above.
    p.add(BOX, 1.4, 0.76, -1.5, 1.6, 0.05, 0.62, oak);
    for (const sx of [-0.72, 0.72]) p.add(BOX, 1.4 + sx, 0.37, -1.5, 0.06, 0.74, 0.56, shade(oak, 0.86));
    p.add(BOX, 1.15, 1.02, -1.64, 0.7, 0.46, 0.32, C("#4a3a2c"));
    p.add(BOX, 1.15, 1.06, -1.475, 0.5, 0.2, 0.01, C("#1f1d1b"));
    p.add(BOX, 1.15, 1.09, -1.468, 0.36, 0.06, 0.01, C("#f0a640"), GLOW, 0, 1);
    for (const kx of [0.92, 1.15, 1.38]) p.add(BALL, kx, 0.88, -1.47, 0.06, 0.06, 0.04, K.brass);
    p.add(TORUS, 1.62, 0.84, -1.58, 0.2, 0.2, 0.14, K.ink, MATTE, 0, 0, 0, HALF);
    p.add(BOX, 1.65, 0.79, -1.34, 0.42, 0.02, 0.3, K.paper, MATTE, 0, 0, 0.1);
    for (let k = 0; k < 5; k++) p.add(BOX, 1.65 - 0.06 + k * 0.004, 0.802, -1.43 + k * 0.045, 0.3, 0.003, 0.008, K.ink, MATTE, 0, 0, 0.1);
    p.add(CYL, 1.4, 1.85, -1.85, 0.38, 0.06, 0.38, K.brass, MATTE, 0, 0, 0, HALF);
    p.add(CYL, 1.4, 1.85, -1.8, 0.3, 0.02, 0.3, K.white, MATTE, 0, 0, 0, HALF);
    p.glow(1.15, 1.1, -1.35, 0.7, K.warm, 0.4);
    p.block(1.4, -1.5, 0.82, 0.34);
    // The banjo barometer and the coast chart, the passage pencilled in red.
    p.add(BOX, -0.25, 1.58, -1.85, 0.22, 0.86, 0.04, oak);
    p.add(CYL, -0.25, 1.4, -1.83, 0.26, 0.02, 0.26, K.white, MATTE, 0, 0, 0, HALF);
    p.add(TORUS, -0.25, 1.4, -1.815, 0.27, 0.27, 0.1, K.brass);
    p.add(BOX, -0.25, 1.44, -1.81, 0.012, 0.09, 0.006, K.ink, MATTE, 0, 0, 0, 0, 0.6);
    p.add(BOX, -1.6, 1.62, -1.855, 1.1, 0.74, 0.02, K.cream);
    p.add(BOX, -1.6, 1.62, -1.845, 1.0, 0.64, 0.005, C("#bcd3db"));
    for (const [cx, cy, cw, ch] of [[-1.92, 1.76, 0.36, 0.3], [-1.66, 1.82, 0.24, 0.16], [-1.24, 1.5, 0.34, 0.24], [-1.95, 1.45, 0.2, 0.16]]) p.add(BOX, cx, cy, -1.842, cw, ch, 0.005, C("#d9c99a"));
    for (const [x0, y0, x1, y1] of [[-2.0, 1.36, -1.6, 1.6], [-1.6, 1.6, -1.35, 1.8]]) p.seg(x0, y0, -1.838, x1, y1, -1.838, 0.012, red);
    // The stove on the side wall, its flue up through the ceiling and the kettle on.
    p.add(BOX, -2.42, 0.34, 0.75, 0.5, 0.62, 0.56, K.iron);
    p.add(BOX, -2.42, 0.67, 0.75, 0.56, 0.04, 0.62, black);
    p.add(BOX, -2.165, 0.3, 0.75, 0.01, 0.2, 0.28, K.coal, GLOW, 0, 1);
    p.seg(-2.5, 0.69, 0.75, -2.5, 2.7, 0.75, 0.13, black);
    p.add(BALL, -2.36, 0.78, 0.66, 0.2, 0.18, 0.2, K.copper);
    p.seg(-2.26, 0.8, 0.66, -2.16, 0.86, 0.66, 0.035, K.copper);
    p.glow(-2.05, 0.4, 0.75, 1.3, K.warm, 0.6);
    p.lamp(-1.9, 0.75, 3.2, 0.6);
    p.block(-2.42, 0.75, 0.3, 0.32);
    // Logbooks on open shelves in the corner, a year to a spine.
    for (const sz of [-1, 1]) p.add(BOX, -2.55, 1.1, -1.2 + sz * 0.5, 0.36, 2.2, 0.04, oak);
    const RB = rng(hash3(hx | 0, hz | 0, 63)), spines = [navy, C("#6b2f2a"), C("#3f5a44"), C("#8a7a5a"), black];
    for (const sy of [0.06, 0.6, 1.14, 1.68]) {
      p.add(BOX, -2.55, sy, -1.2, 0.34, 0.04, 1.0, oak);
      for (let k = 0, bz = -1.66; k < 12 && bz < -0.78; k++) {
        const bw = 0.05 + RB() * 0.04, bh = 0.3 + RB() * 0.12;
        p.add(BOX, -2.58, sy + 0.02 + bh / 2, bz + bw / 2, 0.24, bh, bw - 0.006, spines[(RB() * 5) | 0]);
        bz += bw;
      }
    }
    p.block(-2.55, -1.2, 0.2, 0.52);
    // Oilskins and a sou'wester on pegs by the door.
    for (const [oz, c] of [[1.35, C("#e0b23a")], [1.7, C("#d9a72f")]]) {
      p.add(BOX, -2.72, 1.62, oz, 0.04, 0.04, 0.04, oak);
      p.add(LUMP, -2.64, 1.22, oz, 0.16, 0.82, 0.34, c);
    }
    p.add(CYL, -2.62, 1.6, 1.35, 0.36, 0.02, 0.36, C("#e0b23a"));
    p.add(CONE, -2.62, 1.61, 1.35, 0.24, 0.16, 0.24, C("#e0b23a"));
    // The reading table under the hanging lamp: papers in stacks, one open under the green lamp.
    p.add(BOX, -0.5, 0.022, 0.15, 1.9, 0.012, 1.3, C("#2f3b4c"), WOOL);
    p.add(BOX, -0.5, 0.026, 0.15, 1.7, 0.012, 1.1, C("#8f3f33"), WOOL);
    for (const bx of [-0.82, -0.18]) p.add(BOX, -0.5 + bx + 0.5, 0.03, 0.15, 0.06, 0.012, 0.9, C("#c9a24a"), WOOL);
    table(p, ...L.at(-5.5, -0.95), f, 1.25, 0.72);
    const RP = rng(hash3(hx | 0, hz | 0, 64));
    for (const [sx, sz, n] of [[-0.44, -0.12, 7], [-0.3, 0.16, 4], [0.42, 0.18, 9]]) for (let k = 0; k < n; k++) p.add(BOX, sx + (RP() - 0.5) * 0.02, 0.89 + k * 0.012, sz, 0.21, 0.01, 0.3, k % 3 ? K.paper : K.cream, MATTE, 0, 0, (RP() - 0.5) * 0.12);
    p.add(BOX, 0.02, 0.885, -0.1, 0.42, 0.006, 0.3, K.paper, MATTE, 0, 0, -0.05);
    for (let k = 0; k < 6; k++) p.add(BOX, -0.07 + (k % 2) * 0.2, 0.889, -0.2 + ((k / 2) | 0) * 0.07, 0.15, 0.002, 0.008, C("#8a8580"), MATTE, 0, 0, -0.05);
    p.add(BOX, 0.4, 0.88, -0.18, 0.12, 0.02, 0.12, K.brass);
    p.seg(0.4, 0.89, -0.18, 0.4, 1.18, -0.2, 0.02, K.brass);
    p.add(CYL, 0.4, 1.12, -0.2, 0.32, 0.12, 0.18, C("#2f6a4a"), GLASS);
    p.add(BOX, 0.4, 1.11, -0.2, 0.22, 0.02, 0.1, K.warm, GLOW, 0, 1);
    p.glow(0.4, 1.0, -0.2, 1.0, K.warm, 0.55);
    I(2);
    p.seg(-0.5, 2.7, 0.15, -0.5, 2.1, 0.15, 0.015, black);
    p.add(CONE, -0.5, 1.95, 0.15, 0.4, 0.16, 0.4, C("#3f5a44"));
    p.add(BALL, -0.5, 1.93, 0.15, 0.17, 0.17, 0.17, K.warm, GLOW, 0, 1);
    p.glow(-0.5, 1.9, 0.15, 1.6, K.warm, 0.6);
    p.lamp(-0.5, 0.15, 3.6, 0.7);

    tower(p, ...st.tower, f);
    // Hexagonal basalt columns under the headland and stepping out into the loch, clear of the landing.
    const [sx0, sz0] = [-6.1, -9.6], SA = [-5.0, -6.6], SB = [sx0, sz0 - 1.0], LD = [sx0 - 0.4, sz0 - 1.9], BT = [-8.4, -12.0];
    const offPath = (lx, lz) => {
      const ux = SB[0] - SA[0], uz = SB[1] - SA[1], t = Math.max(0, Math.min(1, ((lx - SA[0]) * ux + (lz - SA[1]) * uz) / (ux * ux + uz * uz)));
      return Math.hypot(lx - SA[0] - ux * t, lz - SA[1] - uz * t);
    };
    causeway(p, st, L, (lx, lz) => offPath(lx, lz) < 1.25 || Math.hypot(lx - LD[0], lz - LD[1]) < 1.9 || Math.hypot(lx - BT[0], lz - BT[1]) < 1.9);

    // The fog-horn house on the east shoulder, its two red trumpets turned to the sea.
    { const [x, z] = L.at(8.8, -6.8);
      p.frame(x, ground(x, z), z, f, 1, 2);
      p.add(BOX, 0, 0.12, 0, 2.72, 0.5, 2.32, ochre, STONE);
      p.add(BOX, 0, 1.1, 0, 2.6, 2.0, 2.2, K.white, STONE);
      p.add(BOX, 0, 2.15, 0, 2.86, 0.14, 2.46, black);
      p.add(BOX, 0.4, 0.95, 1.11, 0.74, 1.4, 0.04, ochre);
      p.add(BOX, 0.4, 0.92, 1.13, 0.58, 1.3, 0.04, navy);
      p.add(BOX, -0.75, 1.3, 1.11, 0.5, 0.6, 0.05, K.pane, GLOW, 0, 1);
      // The compressor's air receiver lying along the back wall, its pipe climbing to the horns.
      const tank = C("#3f4f47");
      p.seg(1.62, 0.4, 0.55, 1.62, 0.4, -0.55, 0.42, tank);
      for (const ez of [0.55, -0.55]) p.add(BALL, 1.62, 0.4, ez, 0.42, 0.42, 0.42, tank);
      for (const cz of [0.35, -0.35]) p.add(BOX, 1.62, 0.12, cz, 0.36, 0.24, 0.08, black);
      p.seg(1.62, 0.6, -0.2, 1.62, 2.3, -0.2, 0.06, black);
      p.seg(1.66, 2.3, -0.2, -0.6, 2.3, -0.2, 0.06, black);
      for (const tx of [-0.6, 0.15]) {
        p.seg(tx, 2.22, -0.2, tx, 2.62, -0.35, 0.16, black);
        p.seg(tx, 2.62, -2.05, tx, 2.62, -0.35, 0.86, red, MATTE, 0, CONE);
        p.seg(tx, 2.62, -2.1, tx, 2.62, -2.03, 0.9, shade(red, 0.8));
        p.seg(tx, 2.62, -2.11, tx, 2.62, -2.07, 0.7, K.ink);
        p.seg(tx, 2.62, -0.62, tx, 2.62, -0.3, 0.2, black);
        p.add(BOX, tx, 2.4, -0.9, 0.08, 0.36, 0.08, black);
      }
      p.solid(0, 0, 1.6); }
    // The fog bell on its gallows at the point.
    { const [x, z] = L.at(-2.4, -10.4);
      p.frame(x, ground(x, z), z, f + 0.5, 1, 3);
      p.add(BOX, 0, 0.1, 0, 1.6, 0.2, 0.6, C("#8d8b85"), STONE);
      for (const sx of [-0.62, 0.62]) p.add(BOX, sx, 1.15, 0, 0.14, 2.1, 0.14, black);
      p.add(BOX, 0, 2.22, 0, 1.5, 0.14, 0.16, black);
      p.seg(0, 2.15, 0, 0, 1.9, 0, 0.05, black);
      p.add(CONE, 0, 1.3, 0, 0.62, 0.62, 0.62, C("#a9823e"));
      p.add(BALL, 0, 1.86, 0, 0.32, 0.18, 0.32, C("#a9823e"));
      p.add(CYL, 0, 1.28, 0, 0.66, 0.06, 0.66, C("#8e6c32"));
      p.add(BALL, 0, 1.22, 0, 0.09, 0.09, 0.09, black);
      p.seg(0, 1.2, 0, 0.12, 0.55, 0.05, 0.02, K.rope);
      p.solid(0, 0, 0.8); }
    // Stone steps down the cove side to a landing, a bollard on it and the tender lying alongside.
    { const A = SA, B = SB, n = 9;
      const yaw = f + Math.atan2(B[0] - A[0], B[1] - A[1]);
      for (let k = 0; k <= n; k++) {
        const [x, z] = L.at(A[0] + ((B[0] - A[0]) * k) / n, A[1] + ((B[1] - A[1]) * k) / n), g = Math.max(ground(x, z), WATER_Y);
        p.frame(x, g, z, yaw, 1, k);
        p.add(BOX, 0, -0.25, 0, 1.15, 0.5 + 0.16, 0.48, shade(C("#8d8b85"), 0.9 + 0.12 * (k % 3) / 2), STONE);
      }
      const [x, z] = L.at(...LD);
      p.frame(x, WATER_Y, z, yaw, 1, 4);
      p.add(BOX, 0, -0.3, 0, 1.8, 0.95, 1.8, C("#85837d"), STONE);
      p.add(BOX, 0, 0.13, 0, 1.9, 0.08, 1.9, C("#9b9890"), STONE);
      p.add(CYL, -0.6, 0.17, -0.6, 0.18, 0.3, 0.18, black);
      p.add(BALL, -0.6, 0.47, -0.6, 0.22, 0.1, 0.22, black);
      p.seg(-0.6, 0.38, -0.6, -1.4, 0.3, -0.9, 0.025, K.rope);
      boat(p, ...L.at(...BT), f + 2.6, { v: 0.31, cols: BOATS[3] }); }
    // Skerries off the point, with grey seals hauled out on them.
    [[-9.6, -15.2, 0.4, 0.2], [5.4, -16.6, 1.6, 0.7], [12.6, -14.6, -0.7, 0.45]].forEach(([lx, lz, yw, v], k) => {
      const [x, z] = L.at(lx, lz);
      if (at(x, z).W > -1) return;
      basaltSkerry(p, x, z, f + yw, v);
      const [sx, sz] = L.at(lx - 0.3, lz + 0.1);
      seal(p, sx, WATER_Y + 0.3, sz, f + yw + 0.5, k !== 1, v);
    });
    // Puffins along the cliff top either side of the point.
    for (const [lx, lz, yw] of [[-10.2, -11.4, PI], [-9.7, -11.1, 2.6], [-10.6, -10.9, -2.8], [10.4, -11.6, PI + 0.3], [10.9, -11.2, 2.4], [3.4, -9.8, -2.2]]) {
      const [x, z] = L.at(lx, lz);
      if (at(x, z).W > 0.3) puffin(p, x, z, f + yw);
    }
    // The debunker's board: what was real, and what was only fog.
    { const [x, z] = L.at(4.9, 0.3);
      p.frame(x, ground(x, z), z, f + 0.5, 1, 5);
      for (const sx of [-0.82, 0.82]) p.add(BOX, sx, 0.8, 0, 0.09, 1.6, 0.09, K.oak);
      p.add(BOX, 0, 1.2, 0, 1.7, 0.9, 0.05, C("#2e3b36"));
      p.add(ROOF, 0, 1.66, 0, 0.32, 0.2, 1.9, K.slate, MATTE, 0, 0, HALF);
      p.add(BOX, 0, 1.2, 0.03, 0.015, 0.82, 0.01, C("#e9e4d6"));
      letters(p, "REAL", -0.42, 1.54, 0.035, 0.028, C("#e9e4d6"));
      letters(p, "FOG", 0.42, 1.54, 0.035, 0.028, C("#9aa4a6"));
      const RC = rng(hash3(x | 0, z | 0, 66));
      for (let k = 0; k < 5; k++) {
        const cx = -0.62 + (k % 3) * 0.2 + RC() * 0.03, cy = 1.32 - ((k / 3) | 0) * 0.26;
        p.add(BOX, cx, cy, 0.035, 0.16, 0.2, 0.008, K.paper, MATTE, 0, 0, 0, 0, (RC() - 0.5) * 0.12);
        p.add(BALL, cx, cy + 0.08, 0.045, 0.022, 0.022, 0.022, red);
      }
      for (let k = 0; k < 6; k++) {
        const cx = 0.2 + (k % 3) * 0.2 + RC() * 0.03, cy = 1.32 - ((k / 3) | 0) * 0.26;
        p.add(BOX, cx, cy, 0.035, 0.16, 0.2, 0.008, C("#c9cccb"), MATTE, 0, 0, 0, 0, (RC() - 0.5) * 0.2);
        p.seg(cx - 0.06, cy - 0.07, 0.042, cx + 0.06, cy + 0.07, 0.042, 0.012, C("#7d8587"));
      }
      p.block(0, 0, 0.9, 0.12); }
    signalMast(p, ...L.at(-8.6, 5.6), f);
    return h;
  },
  // The smithy in its wooded dell: a long whinstone forge and wheelwright's shop, its machines driven off a
  // line shaft by the overshot wheel on the gable, the fire kept in at the far end under one great stack.
  smithy(p, st, L, f) {
    const brick = C("#a5583f"), soot = C("#2a2624"), green = C("#4c5a52"), belt = C("#5a3a28"), steel = C("#c9c6c0"), oak = C("#8a6a48"), tar = C("#2e2b29");
    const h = lakeland(p, ...L.house, f, {
      hw: 5.0, hd: 2.6, walls: C("#62665f"), roof: C("#4a504e"), slab: C("#5a5f5b"), inner: C("#d6d0c3"), quoin: brick, margin: brick,
      door: C("#26292a"), dx: 1.4, dw: 1.5, dh: 1.9, rise: 0.3, porch: "arch", front: [[-1.6, 1.1, 1.0, 2.0], [-3.7, 1.1, 1.0, 2.0]],
      floor: "flag", ivy: false, northLight: false, stacks: "forge", vent: true,
    });
    const [hx, hz] = L.house, I = (ph = 0) => p.frame(hx, h.y, hz, f, 1, ph);
    // The hearth on the far gable: a brick bed with the fire on it, a hood gathering the smoke into the stack.
    I(1);
    p.add(BOX, 4.35, 0.36, -0.3, 0.88, 0.72, 1.7, brick, STONE);
    p.add(BOX, 4.3, 0.73, -0.3, 0.8, 0.03, 1.5, soot, STONE);
    for (let k = 0; k < 7; k++) { const a = k * 0.9; p.add(LUMP, 4.25 + Math.cos(a) * 0.3, 0.76, -0.3 + Math.sin(a) * 0.5, 0.2, 0.08, 0.2, K.dark, STONE); }
    p.add(LUMP, 4.22, 0.77, -0.3, 0.4, 0.1, 0.5, K.coal, GLOW, 0, 1);
    p.add(LUMP, 4.22, 0.82, -0.28, 0.2, 0.06, 0.26, K.ember, GLOW, 0, 1);
    p.add(BOX, 4.45, 2.05, -0.3, 0.68, 0.32, 1.75, brick, STONE);
    p.add(BOX, 4.1, 1.88, -0.3, 0.06, 0.06, 1.75, K.iron);
    p.add(BOX, 4.55, 2.45, -0.3, 0.48, 0.5, 1.2, brick, STONE);
    for (let k = 0; k < 4; k++) p.seg(4.3, 0.02, 0.66 + k * 0.09, 4.68, 1.0, 0.63 + k * 0.09, 0.03, K.iron);
    p.glow(3.95, 1.0, -0.3, 2.4, K.coal, 0.85);
    p.lamp(3.6, -0.3, 5.5, 0.8);
    p.block(4.35, -0.3, 0.46, 0.86);
    // The great bellows, worked from a rocking lever, its nozzle let into the side of the hearth.
    p.push(3.25, 0, -1.75, 0.69);
    for (const sx of [-0.38, 0.38]) p.add(BOX, sx, 0.36, -0.15, 0.08, 0.72, 0.08, K.oak);
    p.add(BOX, 0, 0.72, 0, 0.72, 0.05, 1.1, K.oak);
    p.add(LUMP, 0, 0.84, -0.06, 0.66, 0.2, 0.96, belt);
    p.add(BOX, 0, 0.97, 0, 0.72, 0.05, 1.1, K.oak, MATTE, 0, 0, 0, 0.08);
    p.seg(0, 0.82, 0.5, 0, 0.8, 0.95, 0.1, K.brass);
    p.seg(0, 0, -0.42, 0, 1.75, -0.42, 0.09, K.oak);
    p.seg(0, 1.62, -0.62, 0, 1.84, 0.42, 0.07, K.oak);
    p.seg(0, 1.62, -0.62, 0, 1.45, -0.72, 0.05, K.iron);
    p.seg(0, 1.82, 0.3, 0, 0.99, 0.3, 0.02, K.iron);
    p.pop();
    p.seg(3.88, 0.8, -1.0, 4.02, 0.74, -0.78, 0.08, K.iron);
    p.block(3.25, -1.75, 0.42, 0.62, 0.69);
    // Quench trough and a second anvil by the fire; tongs and shoes on the back wall.
    p.add(BOX, 3.4, 0.3, 1.7, 1.1, 0.6, 0.55, C("#7d7f79"), STONE);
    p.add(BOX, 3.4, 0.585, 1.7, 0.95, 0.02, 0.4, C("#3d4f57"));
    p.seg(3.0, 0.62, 1.6, 3.75, 0.64, 1.78, 0.03, K.iron);
    p.block(3.4, 1.7, 0.57, 0.3);
    p.add(BOX, 1.8, 1.55, -2.33, 2.0, 0.06, 0.05, K.oak);
    for (let k = 0; k < 6; k++) {
      const x = 0.95 + k * 0.3;
      p.seg(x, 1.55, -2.3, x - 0.04, 0.85, -2.27, 0.03, K.iron);
      p.seg(x + 0.05, 1.55, -2.3, x + 0.09, 0.85, -2.27, 0.03, K.iron);
    }
    for (let k = 0; k < 8; k++) p.add(TORUS, 0.9 + k * 0.24, 1.95, -2.34, 0.16, 0.18, 0.3, K.iron);
    anvil(p, ...h.at(2.75, -0.2), f + HALF);
    // The machine shop: lathe and drill under a line shaft, driven by belt from the pit wheel off the water.
    I(2);
    for (const x of [-4.0, -2.0]) p.add(BOX, x, 0.45, -1.9, 0.12, 0.9, 0.5, K.iron);
    p.add(BOX, -3.0, 0.95, -1.9, 2.2, 0.12, 0.28, shade(K.iron, 1.25));
    p.add(BOX, -3.82, 1.16, -1.9, 0.36, 0.3, 0.3, green);
    p.seg(-4.06, 1.24, -1.9, -4.0, 1.24, -1.9, 0.34, K.iron);
    p.seg(-4.16, 1.24, -1.9, -4.06, 1.24, -1.9, 0.26, K.iron);
    p.add(BOX, -2.3, 1.12, -1.9, 0.22, 0.24, 0.24, green);
    p.seg(-3.64, 1.2, -1.9, -2.42, 1.2, -1.9, 0.13, K.brass);
    p.add(BOX, -3.0, 1.07, -1.76, 0.1, 0.12, 0.14, K.iron);
    p.block(-3.0, -1.9, 1.15, 0.3);
    p.add(BOX, -0.2, 0.05, -1.95, 0.5, 0.1, 0.5, K.iron);
    p.seg(-0.2, 0.1, -2.12, -0.2, 2.0, -2.12, 0.11, K.iron);
    p.add(BOX, -0.2, 0.85, -1.85, 0.42, 0.05, 0.42, green);
    p.add(BOX, -0.2, 1.65, -1.97, 0.3, 0.3, 0.42, green);
    p.seg(-0.2, 1.5, -1.8, -0.2, 1.08, -1.8, 0.04, steel);
    p.add(TORUS, -0.03, 1.6, -1.85, 0.26, 0.26, 0.3, K.iron, MATTE, 0, 0, HALF);
    p.seg(-0.2, 1.82, -1.97, -0.2, 1.9, -1.97, 0.3, K.iron);
    p.block(-0.2, -1.95, 0.3, 0.3);
    p.seg(-4.7, 2.45, -1.5, 1.9, 2.45, -1.5, 0.07, K.iron);
    for (const x of [-3.6, -1.6, 0.6]) { p.seg(x, 2.45, -1.5, x, 2.72, -1.5, 0.05, K.iron); p.add(BOX, x, 2.45, -1.5, 0.1, 0.14, 0.14, green); }
    for (const [x, d] of [[-4.3, 0.36], [-4.1, 0.42], [-0.2, 0.36]]) p.seg(x - 0.05, 2.45, -1.5, x + 0.05, 2.45, -1.5, d, K.oak);
    p.seg(-4.1, 1.42, -1.9, -4.1, 2.66, -1.5, 0.05, belt);
    p.seg(-4.1, 1.06, -1.9, -4.1, 2.24, -1.5, 0.05, belt);
    p.seg(-0.2, 2.02, -2.0, -0.2, 2.66, -1.5, 0.05, belt);
    p.seg(-0.2, 1.86, -1.84, -0.2, 2.26, -1.5, 0.05, belt);
    // The pit wheel, cogged in oak, on the end of the axle that comes through the gable from the water.
    p.add(BOX, -4.45, 0.004, 0.5, 0.36, 0.008, 1.25, K.ink);
    p.seg(-4.79, 0.77, 0.5, -4.15, 0.77, 0.5, 0.16, K.iron);
    p.add(TORUS, -4.45, 0.77, 0.5, 1.0, 1.0, 0.9, K.oak, MATTE, 0, 0, HALF);
    for (let k = 0; k < 4; k++) p.add(BOX, -4.45, 0.77, 0.5, 0.07, 0.9, 0.07, K.oak, MATTE, 0, 0, 0, (k * PI) / 4);
    for (let k = 0; k < 20; k++) { const a = (k * TAU) / 20; p.add(BOX, -4.45, 0.77 + Math.cos(a) * 0.6, 0.5 + Math.sin(a) * 0.6, 0.1, 0.1, 0.07, shade(K.oak, 1.15), MATTE, 0, 0, 0, a); }
    p.seg(-4.33, 0.77, 0.5, -4.25, 0.77, 0.5, 0.36, K.oak);
    p.seg(-4.3, 0.95, 0.5, -4.3, 2.63, -1.5, 0.05, belt);
    p.seg(-4.3, 0.59, 0.5, -4.3, 2.27, -1.5, 0.05, belt);
    p.block(-4.45, 0.5, 0.25, 0.56);
    // Tools on a board over the lathe.
    p.add(BOX, -3.0, 1.78, -2.37, 1.8, 0.62, 0.025, oak);
    for (let k = 0; k < 9; k++) {
      const x = -3.75 + k * 0.19, l = 0.22 + ((k * 7) % 5) * 0.05;
      p.add(BOX, x, 1.82 - (0.27 - l / 2), -2.35, 0.03, l, 0.02, k % 3 ? K.iron : K.oak);
      if (k % 3 === 0) p.add(BOX, x, 1.82 + l / 2 - 0.27 + 0.02, -2.35, 0.12, 0.05, 0.025, K.iron);
    }
    // The fitter's bench under the window: brass wheels being cut, an orrery half assembled, drawings, a vice.
    I(3);
    p.add(BOX, -2.6, 0.86, 1.95, 4.0, 0.07, 0.75, K.plank);
    for (const x of [-4.5, -0.7]) for (const z of [1.65, 2.25]) p.add(BOX, x, 0.41, z, 0.08, 0.82, 0.08, K.oak);
    p.add(BOX, -2.6, 0.2, 1.95, 3.9, 0.05, 0.6, K.oak);
    for (let k = 0; k < 5; k++) p.add(CYL, -4.2 + k * 0.55, 0.225, 1.95 + ((k * 3) % 4 - 1.5) * 0.08, 0.3, 0.16, 0.3, k % 2 ? K.wood : shade(K.iron, 1.2));
    for (const [x, z, d] of [[-4.25, 1.8, 0.3], [-3.92, 2.1, 0.2], [-3.98, 1.72, 0.14], [-4.42, 2.15, 0.12]]) {
      p.add(CYL, x, 0.895, z, d, 0.02, d, K.brass);
      for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; p.add(BOX, x + Math.cos(a) * d * 0.52, 0.905, z + Math.sin(a) * d * 0.52, 0.02, 0.018, 0.02, K.brass, MATTE, 0, 0, -a); }
    }
    p.add(CYL, -1.55, 0.895, 2.0, 0.26, 0.05, 0.26, K.brass);
    p.seg(-1.55, 0.94, 2.0, -1.55, 1.2, 2.0, 0.025, K.brass);
    p.add(BALL, -1.55, 1.22, 2.0, 0.1, 0.1, 0.1, K.gold, MATTE, 0, 0.4);
    for (const [r, a, y, col] of [[0.16, 0.8, 1.16, C("#3f6e9e")], [0.26, 2.6, 1.12, K.red], [0.36, 4.4, 1.08, C("#d9b45e")]]) {
      p.add(BOX, -1.55 + (Math.sin(a) * r) / 2, y, 2.0 + (Math.cos(a) * r) / 2, 0.012, 0.012, r, K.brass, MATTE, 0, 0, a);
      p.add(BALL, -1.55 + Math.sin(a) * r, y + 0.02, 2.0 + Math.cos(a) * r, 0.05, 0.05, 0.05, col);
    }
    p.add(BOX, -3.3, 0.9, 1.95, 0.66, 0.004, 0.5, C("#3c5f8f"), MATTE, 0, 0, 0.06);
    for (let k = 0; k < 4; k++) p.add(BOX, -3.3 + (k - 1.5) * 0.13, 0.903, 1.95 + ((k * 5) % 3 - 1) * 0.08, 0.1 + (k % 2) * 0.08, 0.002, 0.008, K.paper, MATTE, 0, 0, 0.06);
    const app = WORKS.get("smithy");
    if (app) {
      // Flow, open on a laptop on top of the drawing it was built from: the spec under the prototype.
      laptop(p, -3.25, 0.904, 1.98, 0.2, 1.45);
      p.glow(-3.25, 1.1, 2.1, 0.7, C("#cfe0ff"), 0.3);
      p.spot(app.id, -3.25, 1.0, 1.98);
    }
    p.seg(-2.2, 0.93, 2.22, -1.9, 0.93, 2.25, 0.06, C("#3c5f8f"));
    p.add(BOX, -2.6, 0.915, 1.95, 0.2, 0.04, 0.72, C("#c9a77a"));
    for (let k = 0; k < 4; k++) p.add(TORUS, -2.45 + (k % 2) * 0.32, 0.925, 1.7 + k * 0.16, 0.07, 0.07, 0.4, C("#e8cf9e"), MATTE, 0, 0, k, HALF);
    p.add(BOX, -0.8, 0.95, 1.7, 0.1, 0.12, 0.22, K.iron);
    p.add(BOX, -0.8, 0.95, 1.6, 0.18, 0.1, 0.06, K.iron);
    p.seg(-0.8, 0.95, 1.52, -0.8, 0.95, 1.4, 0.03, K.iron);
    p.seg(-0.88, 0.95, 1.42, -0.72, 0.95, 1.42, 0.02, K.iron);
    for (let k = 0; k < 7; k++) p.add(BALL, -2.9 + ((k * 7) % 5) * 0.15, 0.02, 1.35 + ((k * 3) % 4) * 0.07, 0.08, 0.03, 0.05, C("#e8cf9e"), PUFF);
    p.block(-2.6, 1.95, 2.0, 0.4);
    p.seg(-2.6, 2.7, 1.95, -2.6, 2.2, 1.95, 0.012, K.dark);
    p.add(CONE, -2.6, 2.05, 1.95, 0.38, 0.2, 0.38, green);
    p.add(CYL, -2.6, 2.045, 1.95, 0.32, 0.01, 0.32, K.cream);
    p.add(BALL, -2.6, 2.02, 1.95, 0.05, 0.05, 0.05, K.warm, GLOW, 0, 1);
    p.glow(-2.6, 1.92, 1.95, 0.9, K.warm, 0.6);
    p.lamp(-2.6, 1.6, 4.2, 0.5);
    // The wheel on the gable: its pit and coping, and the timber launder bringing the lade over from the bank.
    const [wx, wz] = L.at(-8.3, -7.0), gy = ground(wx, wz);
    p.frame(wx, 0, wz, f).wheel(0, gy + 0.85, 0, 1.55, 0.66);
    const cope = C("#7f817b");
    place(p, L, -8.3, -7.0, 0, 6);
    p.add(BOX, -0.55, 0.1, 0, 0.26, 0.28, 3.7, cope, STONE);
    for (const s of [-1, 1]) p.add(BOX, 0.08, 0.1, s * 1.82, 1.0, 0.28, 0.26, cope, STONE);
    p.block(0, 0, 0.62, 1.95);
    const lb = gy + 2.45;
    for (let k = 0; k < 5; k++) {
      const lz = -7.9 - k * 2.0, [tx, tz] = L.at(-8.3, lz);
      p.frame(tx, 0, tz, f, 1, k);
      for (const s of [-1, 1]) {
        const ly = ground(...L.at(-8.3 + s * 0.55, lz)) - 0.05;
        if (ly < lb - 0.2) p.seg(s * 0.55, ly, 0, s * 0.2, lb, 0, 0.1, K.oak);
      }
      if (lb - ground(tx, tz) > 0.8) p.add(BOX, 0, lb - 0.35, 0, 1.0, 0.07, 0.07, K.oak);
    }
    const [l0x, l0z] = L.at(-8.3, -11.4);
    p.frame(l0x, 0, l0z, f, 1, 2);
    p.add(BOX, 0, lb + 0.02, 0, 0.62, 0.05, 8.8, K.oak);
    for (const s of [-1, 1]) p.add(BOX, s * 0.29, lb + 0.17, 0, 0.05, 0.3, 8.8, shade(K.oak, 0.9));
    p.add(BOX, 0, lb + 0.23, 0, 0.52, 0.02, 8.8, C("#9dc3d6"), MATTE, 0, 0.15);
    for (let k = 0; k < 9; k++) for (const s of [-1, 1]) p.add(BOX, s * 0.33, lb + 0.17, -4.2 + k * 1.05, 0.04, 0.36, 0.06, K.iron);
    const [sx0, sz0] = L.at(-8.3, -16.2), sy = ground(sx0, sz0);
    p.frame(sx0, sy - 0.2, sz0, f, 1, 4);
    p.add(BOX, 0, Math.max(lb - sy + 0.2, 0.5) / 2, 0, 1.3, Math.max(lb - sy + 0.2, 0.5) + 0.3, 1.0, C("#6d706a"), STONE);
    p.add(BOX, 0, Math.max(lb - sy + 0.2, 0.5) + 0.36, 0.1, 0.5, 0.5, 0.06, K.oak);
    p.seg(0, Math.max(lb - sy + 0.2, 0.5) + 0.6, 0.1, 0, Math.max(lb - sy + 0.2, 0.5) + 1.0, 0.1, 0.04, K.iron);
    p.add(TORUS, 0, Math.max(lb - sy + 0.2, 0.5) + 1.02, 0.1, 0.24, 0.24, 0.3, K.iron);
    p.solid(0, 0, 0.7);
    // The open forge under a tarred lean-to, the smith at the anvil before it.
    forge(p, ...L.at(7.8, -1.5), f - HALF);
    anvil(p, ...ahead(L, 0, 0.78), facing(L, 0));
    place(p, L, 8.85, -1.5, 0, 7);
    for (const z of [-1.8, 1.8]) p.add(BOX, -0.8, 1.2, z, 0.14, 2.4, 0.14, tar);
    p.add(BOX, 0.85, 1.4, 0, 0.08, 2.8, 3.9, tar);
    for (let k = 0; k < 13; k++) p.add(BOX, 0.8, 1.4, -1.8 + k * 0.3, 0.02, 2.75, 0.025, shade(tar, 0.6));
    p.add(BOX, 0.05, 2.62, 0, 2.05, 0.07, 4.1, C("#4a504e"), STONE, 0, 0, 0, 0, 0.25);
    p.add(BOX, -0.8, 2.36, 0, 0.12, 0.12, 3.9, tar);
    for (let k = 0; k < 7; k++) p.seg(0.55 - (k % 2) * 0.05, 0, -1.6 + k * 0.1, 0.78, 1.9 + (k % 3) * 0.12, -1.6 + k * 0.1, 0.04, k % 3 ? K.iron : shade(K.iron, 1.4));
    p.block(0.85, 0, 0.08, 1.95);
    for (const z of [-1.8, 1.8]) p.solid(-0.8, z, 0.12);
    // A grindstone in its trough, and a pony tied up waiting on her shoes.
    place(p, L, 5.2, -4.2, 0.3, 11);
    p.add(BOX, 0, 0.32, 0, 0.42, 0.28, 0.95, K.oak);
    for (const sz of [-0.38, 0.38]) for (const sx of [-0.16, 0.16]) p.add(BOX, sx, 0.15, sz, 0.07, 0.3, 0.07, K.oak);
    p.seg(-0.08, 0.82, 0, 0.08, 0.82, 0, 0.86, C("#b8ad98"), STONE);
    p.seg(-0.4, 0.82, 0, 0.4, 0.82, 0, 0.05, K.iron);
    p.seg(0.4, 0.82, 0, 0.4, 0.6, 0.12, 0.04, K.iron);
    p.seg(0.4, 0.6, 0.12, 0.55, 0.6, 0.12, 0.04, K.oak);
    p.solid(0, 0, 0.5);
    {
      const [px, pz] = L.at(3.8, 1.8);
      pony(p, px, ground(px, pz), pz, f - HALF - 0.4, { v: 0.4 });
      place(p, L, 3.8, 1.8, 0, 12).solid(0, 0, 0.7);
      place(p, L, 2.4, 1.6, 0, 13);
      p.add(BOX, 0, 0.6, 0, 0.16, 1.2, 0.16, K.oak);
      p.add(TORUS, 0, 1.0, 0.1, 0.12, 0.12, 0.3, K.iron);
      p.seg(0.05, 1.0, 0.06, 0.5, 1.12, -0.12, 0.02, K.rope);
      p.solid(0, 0, 0.14);
    }
    // The wheelwright's corner: the iron tyring plate, a wheel laid out on it, a cart half built, wheels by the wall.
    place(p, L, -3.2, 6.6, 0.2, 14);
    cartWheel(p, 0, 0.09, 0, 1.3, 0, HALF);
    for (let k = 0; k < 3; k++) p.add(BOX, 1.55 + k * 0.1, 0.03, -0.3 + k * 0.25, 0.08, 0.06, 0.9, C("#9a7650"), MATTE, 0, 0, 0.4 + k * 0.3);
    p.solid(0, 0, 0.7);
    place(p, L, -4.6, 9.4, PI - 0.5, 15);
    for (const s of [-1, 1]) {
      p.add(BOX, s * 0.55, 0.78, 0, 0.1, 0.12, 2.0, oak);
      p.seg(s * 0.42, 0.75, 0.95, s * 0.32, 0.08, 2.9, 0.08, oak);
    }
    for (let k = 0; k < 4; k++) p.add(BOX, 0, 0.75, -0.85 + k * 0.56, 1.1, 0.08, 0.1, shade(oak, 0.92));
    for (let k = 0; k < 3; k++) p.add(BOX, 0, 0.86, -0.85 + k * 0.32, 1.12, 0.03, 0.28, shade(K.plank, 0.94 + k * 0.04));
    p.seg(-0.75, 0.62, 0, 0.75, 0.62, 0, 0.09, K.iron);
    cartWheel(p, 0.68, 0.62, 0, 1.24, HALF);
    p.add(BOX, -0.62, 0.3, 0, 0.36, 0.6, 0.34, C("#7a7c76"), STONE);
    p.block(0, 0.5, 0.75, 1.6);
    // Finished wheels leaning on the front wall, and cord stacked for the forge.
    const lw = (x, d, r) => {
      const [wx2, wz2] = h.at(x, h.front + 0.16);
      p.frame(wx2, ground(wx2, wz2), wz2, f, 1, 21);
      cartWheel(p, 0, d / 2 - 0.02, 0, d, 0, -0.15, r);
      p.solid(0, 0.1, 0.5);
    };
    lw(3.0, 1.3, 0.02);
    lw(3.75, 1.2, -0.03);
    place(p, L, -10.4, -2.0, HALF, 5);
    const logs = [[-0.4, 0.2], [0, 0.2], [0.4, 0.2], [-0.2, 0.54], [0.2, 0.54], [0, 0.88]];
    for (const [x, y] of logs) {
      p.add(CYL, x, y, -0.65, 0.4, 1.3, 0.4, C("#9a7048"), MATTE, 0, 0, 0, HALF);
      p.add(CYL, x, y, 0.64, 0.3, 0.02, 0.3, C("#e2c48e"), MATTE, 0, 0, 0, HALF);
    }
    p.block(0, 0, 0.7, 0.7);
    // A plank bridge over the tail race, and the race kept to its channel elsewhere.
    place(p, L, -8.3, 4.0, 0, 16);
    for (let k = 0; k < 4; k++) p.add(BOX, 0, 0.06, -0.36 + k * 0.24, 1.7, 0.06, 0.22, shade(K.plank, 0.85 + (k % 2) * 0.1));
    for (const s of [-1, 1]) p.add(BOX, s * 0.75, 0.03, 0, 0.12, 0.08, 1.0, K.oak);
    for (const [z0, z1] of [[-4.6, 3.4], [4.6, 11.6]]) { place(p, L, -8.3, (z0 + z1) / 2, 0, 17); p.block(0, 0, 0.45, (z1 - z0) / 2); }
    // Mossy boulders and ferns at the back and the far side, where the wood comes down to the yard.
    const Rr = rng(hash3(hx | 0, hz | 0, 77)), fern = C("#5f8a3e");
    for (const [lx, lz, s] of [[-10.6, -11.6, 1.1], [-5.2, -12.0, 0.8], [5.4, -11.8, 1.2], [10.8, -9.2, 0.9], [11.0, -3.5, 1.0], [10.9, 4.8, 0.8], [8.4, -11.5, 0.7]]) {
      const [rx, rz] = L.at(lx, lz);
      rock(p, { x: rx, z: rz, s, yaw: Rr() * TAU, v: 0.3 + Rr() * 0.6 });
      p.add(LUMP, 0, 0.55, 0, 0.7, 0.14, 0.6, C("#6f8a46"), LEAF);
    }
    for (let k = 0; k < 16; k++) {
      const t = Rr(), lx = k < 8 ? -11 + t * 22 : 10.6 + Rr() * 0.8, lz = k < 8 ? -11.8 + Rr() * 0.9 : -11 + t * 20;
      if (Math.abs(lx + 8.3) < 1.2) continue;
      place(p, L, lx, lz, Rr() * TAU, 30 + k);
      for (let j = 0; j < 5; j++) { const a = (j * TAU) / 5; p.add(LUMP, Math.sin(a) * 0.22, 0.18, Math.cos(a) * 0.22, 0.14, 0.12, 0.5, shade(fern, 0.9 + Rr() * 0.2), LEAF, 0.4, 0, a, -0.5); }
    }
    { const [x, z] = L.at(9.5, -10); tree(p, { x, z, s: 1.1, yaw: 0.3, v: 0.4 }); }
    return h;
  },
  // The coffee house by the canal: a timber-framed hall that is half café, half reading room.
  press(p, st, L, f) {
    const m = Math.sin(f) > 0 ? 1 : -1, green = C("#2f4a3a"), marble = C("#ece6dc"), dark = C("#4a3424");
    const h = hall(p, ...L.house, f, { door: [-1.0 * m, 1.3], front: [[-3.25 * m, 1.6, 1.0, 2.2], [1.9 * m, 3.4, 1.0, 2.2]], side: [[1.2, 1.4, 1.0, 2.2]], hearth: -0.1, paint: green });
    const [hx, hz] = L.house, H = (x, z) => h.at(m * x, z), I = (ph = 0) => p.frame(hx, h.y, hz, f, 1, ph);
    // The library wall, its ladder and rail, and a short case by the fire.
    bookcase(p, ...H(1.2, -2.9), f, 5.6, 2.4, 41);
    bookcase(p, ...H(4.27, -2.0), f - m * HALF, 1.2, 2.0, 43);
    I(1);
    for (const s of [-0.22, 0.22]) p.seg(m * (1.5 + s), 0, -2.3, m * (1.5 + s), 2.35, -2.66, 0.05, K.oak);
    for (let k = 1; k < 7; k++) p.seg(m * 1.28, k * 0.33, -2.3 - k * 0.052, m * 1.72, k * 0.33, -2.3 - k * 0.052, 0.035, K.oak);
    p.seg(m * -1.5, 2.0, -2.64, m * 3.95, 2.0, -2.64, 0.035, K.brass);
    // The counter: green panels, a marble top, an urn, a grinder and a cake under glass.
    p.add(BOX, m * -3.35, 0.5, -1.5, 2.2, 1.0, 0.62, green);
    for (let k = 0; k < 4; k++) p.add(BOX, m * (-4.2 + k * 0.55), 0.5, -1.18, 0.4, 0.66, 0.02, shade(green, 1.12));
    p.add(BOX, m * -3.35, 1.03, -1.48, 2.3, 0.06, 0.72, marble, STONE);
    p.add(CYL, m * -4.05, 1.06, -1.5, 0.34, 0.5, 0.34, K.copper);
    p.add(BALL, m * -4.05, 1.56, -1.5, 0.17, 0.12, 0.17, K.copper);
    p.add(BALL, m * -4.05, 1.7, -1.5, 0.05, 0.05, 0.05, K.brass);
    p.seg(m * -4.05, 1.2, -1.34, m * -4.05, 1.18, -1.22, 0.04, K.brass);
    p.add(BOX, m * -3.35, 1.06, -1.55, 0.2, 0.26, 0.2, K.iron);
    p.add(CONE, m * -3.35, 1.52, -1.55, 0.24, 0.2, 0.24, K.brass, MATTE, 0, 0, 0, PI);
    p.add(CYL, m * -2.75, 1.06, -1.5, 0.08, 0.12, 0.08, K.brass);
    p.add(CYL, m * -2.75, 1.18, -1.5, 0.4, 0.02, 0.4, K.cloth);
    p.add(CYL, m * -2.75, 1.2, -1.5, 0.3, 0.14, 0.3, C("#c98a5a"));
    p.add(CYL, m * -2.75, 1.34, -1.5, 0.3, 0.03, 0.3, C("#f4ead8"));
    for (let k = 0; k < 4; k++) p.add(CYL, m * (-3.75 + (k % 2) * 0.12), 1.06 + Math.floor(k / 2) * 0.09, -1.28, 0.1, 0.085, 0.1, K.cloth);
    p.tag(1);
    for (const x of [-3.6, -2.7]) {
      p.seg(m * x, 2.6, -1.5, m * x, 2.12, -1.5, 0.015, K.dark);
      p.add(CONE, m * x, 1.98, -1.5, 0.34, 0.18, 0.34, K.brass);
    }
    p.tag(0);
    for (const x of [-3.6, -2.7]) p.glow(m * x, 1.96, -1.5, 1.1, K.warm, 0.6);
    // The dresser of willow-pattern plates and the chalked menu.
    p.add(BOX, m * -3.4, 0.45, -2.85, 1.3, 0.9, 0.46, dark);
    for (const k of [-0.32, 0.32]) p.add(BOX, m * (-3.4 + k), 0.45, -2.61, 0.56, 0.7, 0.02, shade(dark, 1.25));
    p.add(BOX, m * -3.4, 0.92, -2.85, 1.38, 0.05, 0.5, dark);
    p.add(BOX, m * -3.4, 1.55, -3.0, 1.3, 1.3, 0.2, shade(dark, 0.85));
    for (const y of [1.25, 1.65, 2.05]) p.add(BOX, m * -3.4, y - 0.04, -2.92, 1.3, 0.04, 0.24, dark);
    for (const y of [1.25, 1.65]) for (let k = 0; k < 4; k++) {
      p.add(CYL, m * (-3.86 + k * 0.3), y + 0.13, -2.92, 0.26, 0.02, 0.26, K.white, MATTE, 0, 0, 0, HALF - 0.12);
      p.add(CYL, m * (-3.86 + k * 0.3), y + 0.13, -2.905, 0.16, 0.02, 0.16, C("#4b6c9e"), MATTE, 0, 0, 0, HALF - 0.12);
    }
    p.add(BOX, m * -2.05, 1.5, -3.06, 0.86, 1.06, 0.05, K.oak);
    p.add(BOX, m * -2.05, 1.5, -3.03, 0.74, 0.94, 0.02, C("#2e3a34"));
    for (let k = 0; k < 6; k++) p.add(BOX, m * (-2.1 + (k % 2) * 0.06), 1.86 - k * 0.13, -3.015, 0.48 - (k % 3) * 0.1, 0.03, 0.006, K.cloth);
    // The fireplace on the far gable: brick breast, oak mantel, a clock, candles and a painting of the canal.
    p.push(m * 4.51, 0, -0.1, -m * HALF);
    p.add(BOX, 0, 1.3, 0.23, 1.5, 2.6, 0.46, C("#9c5440"), STONE);
    p.add(BOX, 0, 0.45, 0.45, 0.86, 0.72, 0.04, C("#1d1714"));
    p.add(BOX, 0, 0.02, 0.62, 1.7, 0.04, 0.44, K.stone, STONE);
    for (const k of [-0.32, 0.32]) p.add(BOX, k, 0.12, 0.6, 0.05, 0.2, 0.26, K.iron);
    for (const [k, z] of [[0.25, 0.56], [0.27, 0.64]]) p.add(CYL, k, 0.1, z, 0.1, 0.52, 0.1, K.trunk, MATTE, 0, 0, 0, 0, HALF);
    p.add(BALL, 0, 0.16, 0.6, 0.46, 0.16, 0.2, K.ember, GLOW, 0.4, 1);
    p.add(BALL, 0.04, 0.27, 0.6, 0.18, 0.26, 0.12, K.coal, GLOW, 0.6, 1);
    p.add(BOX, 0, 0.08, 0.86, 1.3, 0.08, 0.03, K.brass);
    p.add(BOX, 0, 1.2, 0.55, 1.8, 0.08, 0.26, K.oak);
    p.add(BOX, 0, 1.1, 0.5, 1.6, 0.12, 0.08, K.oak);
    p.add(BOX, 0, 1.36, 0.5, 0.22, 0.26, 0.12, dark);
    p.add(CYL, 0, 1.4, 0.56, 0.15, 0.01, 0.15, K.cream, MATTE, 0, 0, 0, HALF);
    for (const k of [-0.6, 0.6]) {
      p.add(CYL, k, 1.24, 0.52, 0.07, 0.2, 0.07, K.brass);
      p.add(CYL, k, 1.44, 0.52, 0.035, 0.14, 0.035, K.cream);
      p.glow(k, 1.62, 0.55, 0.35, K.warm, 0.8);
    }
    p.add(BOX, 0, 1.85, 0.48, 0.95, 0.62, 0.04, K.gold);
    p.add(BOX, 0, 1.85, 0.5, 0.83, 0.5, 0.02, C("#9fb7c2"));
    p.add(BOX, 0, 1.74, 0.515, 0.83, 0.2, 0.01, C("#7d9a6a"));
    p.add(BOX, 0.12, 1.69, 0.52, 0.3, 0.05, 0.01, C("#6b3a2a"));
    p.glow(0, 0.45, 0.8, 1.5, K.coal, 0.9);
    p.lamp(0, 1.0, 4.5, 0.75);
    p.pop();
    // The rug between the two wingbacks.
    p.add(BOX, m * 2.95, 0.006, -0.12, 1.5, 0.008, 2.1, C("#c9a24a"));
    p.add(BOX, m * 2.95, 0.01, -0.12, 1.3, 0.008, 1.9, K.oxblood);
    p.add(BOX, m * 2.95, 0.014, -0.12, 0.9, 0.008, 1.5, C("#7a2e2e"));
    wingback(p, ...H(3.4, 1.3), f + PI - 0.15 * m, C("#7a2e2e"));
    // The cat has the warmest spot, curled nose to tail on the hearth rug.
    I(4);
    p.push(m * 3.45, 0.02, 0.15, 0.4 * m);
    p.add(LUMP, -0.02, 0.1, 0.04, 0.2, 0.1, 0.15, K.ginger, WOOL, 0, 0, 0.5);
    p.add(BALL, 0.1, 0.1, 0.14, 0.085, 0.075, 0.08, K.ginger, WOOL);
    for (const k of [-0.04, 0.04]) p.add(CONE, 0.1 + k, 0.15, 0.13, 0.05, 0.06, 0.035, K.ginger);
    for (let k = 0; k < 5; k++) {
      const a = 2.5 + k * 0.45;
      p.add(BALL, -0.02 + Math.cos(a) * 0.17, 0.04, 0.04 - Math.sin(a) * 0.13, 0.042, 0.036, 0.042, shade(K.ginger, k === 4 ? 1.15 : 0.92), WOOL);
    }
    p.pop();
    // The long reading table under green banker's lamps, open books and the morning's drafts.
    table(p, ...H(0.3, -0.95), f, 2.6, 0.9, dark);
    I(2);
    for (const x of [-0.6, 1.2]) {
      p.add(CYL, m * x, 0.885, -1.18, 0.18, 0.03, 0.12, K.brass);
      p.add(CYL, m * x, 0.885, -1.18, 0.03, 0.3, 0.03, K.brass);
      p.add(BALL, m * x, 1.2, -1.12, 0.36, 0.11, 0.17, C("#2f6b4a"), MATTE, 0, 0, 0, 0.25);
      p.glow(m * x, 1.12, -1.0, 0.9, K.warm, 0.7);
    }
    for (const [x, z, r] of [[-0.05, -0.85, 0.2], [0.75, -0.7, -0.3]]) {
      p.push(m * x, 0.9, z, r);
      for (const s of [-1, 1]) p.add(BOX, s * 0.13, 0, 0, 0.25, 0.015, 0.34, K.paper, MATTE, 0, 0, 0, 0, -s * 0.08);
      p.add(BOX, 0, -0.012, 0, 0.56, 0.02, 0.37, SPINES[(x * 7 + 9) & 7]);
      p.pop();
    }
    for (let k = 0; k < 5; k++) p.add(BOX, m * 1.95, 0.9 + k * 0.05, -1.0, 0.34 - k * 0.02, 0.048, 0.24, SPINES[(k * 3) % SPINES.length], MATTE, 0, 0, k * 0.15);
    for (let k = 0; k < 6; k++) p.add(BOX, m * (-0.75 + k * 0.11), 0.893 + k * 0.004, -0.62, 0.22, 0.006, 0.3, k % 2 ? K.paper : C("#f1e3c4"), MATTE, 0, 0, k * 0.2 - 0.5);
    p.add(CYL, m * 0.35, 0.885, -0.72, 0.09, 0.09, 0.09, K.cloth);
    p.add(CYL, m * 0.35, 0.97, -0.72, 0.07, 0.006, 0.07, K.coffee);
    for (const x of [-0.35, 0.95]) chair(p, ...H(x, -0.12), f + PI);
    // Two marble café tables by the windows, and the day's papers by the door.
    const issue = WORKS.get("press");
    for (const [x, z, s] of [[-3.0, 1.6, 1], [0.9, 1.9, 2]]) {
      bistro(p, ...H(x, z), f, issue && s === 1 ? 4 : s);
      if (issue && s === 1) {
        // The day's future(memo), left open on the window table beside a coffee for whoever sits down next.
        issue.items.forEach((it, k) => {
          p.push((k - 1) * 0.1, 0.772 + k * 0.004, -0.08 + Math.abs(k - 1) * 0.015, (k - 1) * 0.16);
          p.add(BOX, 0, 0, 0, 0.21, 0.004, 0.29, k % 2 ? K.paper : C("#f1e3c4"));
          p.add(BOX, 0, 0.003, -0.115, 0.17, 0.002, 0.03, K.ink);
          picture(p, 0, 0.003, -0.025, 0.17, 0.11, it.tones);
          for (const [z, w] of [[0.06, 0.17], [0.08, 0.17], [0.1, 0.12]]) p.add(BOX, (w - 0.17) / 2, 0.003, z, w, 0.002, 0.008, shade(K.ink, 2.4));
          p.pop();
        });
        p.spot(issue.id, 0, 0.8, -0.08);
      }
      chair(p, ...H(x - 0.62, z), f + m * HALF);
      chair(p, ...H(x + 0.62, z), f - m * HALF);
    }
    I(3);
    p.add(BOX, m * -2.3, 0.3, 2.85, 0.5, 0.6, 0.3, K.oak);
    for (let k = 0; k < 3; k++) p.add(BOX, m * (-2.42 + k * 0.12), 0.68, 2.85 + (k - 1) * 0.06, 0.04, 0.3, 0.26, k % 2 ? K.paper : C("#f1e3c4"), MATTE, 0, 0, 0, 0, 0.1);
    p.block(m * -3.35, -1.5, 1.12, 0.32);
    p.block(m * -3.4, -2.85, 0.66, 0.25);
    p.block(m * 4.28, -0.1, 0.25, 0.78);
    p.block(m * -2.3, 2.85, 0.26, 0.16);
    p.lamp(m * -1.0, 0.2, 6, 0.75);
    p.lamp(m * 2.6, -1.4, 5, 0.6);
    // Outside: clipped bays by the door, a painted board, a hanging cup and the menu on the terrace.
    for (const x of [-2.05, 0.05]) {
      p.add(CYL, m * x, 0, 3.85, 0.46, 0.5, 0.46, K.iron);
      p.add(CYL, m * x, 0.5, 3.85, 0.5, 0.05, 0.5, shade(K.iron, 1.2));
      p.seg(m * x, 0.5, 3.85, m * x, 1.0, 3.85, 0.06, K.trunk);
      p.add(BALL, m * x, 1.26, 3.85, 0.52, 0.56, 0.52, K.leafDark, LEAF, 0.2);
      p.solid(m * x, 3.85, 0.3);
    }
    p.tag(1);
    p.add(BOX, m * -1.0, 2.34, 3.32, 1.5, 0.15, 0.03, green);
    for (let k = 0; k < 9; k++) p.add(BOX, m * (-1.56 + k * 0.14), 2.34, 3.34, 0.09, 0.07, 0.005, K.gold);
    const sx = m * -4.3;
    p.add(BOX, sx, 2.4, 3.55, 0.05, 0.05, 0.72, K.iron);
    p.seg(sx, 2.05, 3.22, sx, 2.4, 3.6, 0.03, K.iron);
    for (const k of [3.62, 3.82]) p.seg(sx, 2.38, k, sx, 2.2, k, 0.012, K.iron);
    p.add(BOX, sx, 1.95, 3.72, 0.05, 0.52, 0.5, green);
    p.add(BOX, sx, 1.95, 3.72, 0.07, 0.42, 0.4, K.cream);
    p.add(CYL, sx, 1.84, 3.72, 0.08, 0.16, 0.2, K.coffee);
    p.add(TORUS, sx, 1.92, 3.84, 0.08, 0.12, 0.12, K.coffee, MATTE, 0, 0, 0, 0, HALF);
    p.tag(0);
    chalkboard(p, ...L.at(-2.6, 1.2), f - 0.3);
    for (const [x, z, s] of [[-3.8, 2.4, 3], [1.6, 3.4, 4]]) {
      const [bx, bz] = L.at(x, z);
      bistro(p, bx, bz, f, s);
      chair(p, ...L.at(x - 0.62, z), f + HALF);
      chair(p, ...L.at(x + 0.62, z), f - HALF);
    }
    pillarBox(p, ...L.at(2.5, 9.4), f);
    // The terrace: lamps for the evening, a barrow of secondhand books, the roaster's sacks, tubs of lavender.
    for (const [x, z] of [[-7.4, 4.8], [7.0, 6.4]]) lampPost(p, ...L.at(x, z));
    place(p, L, 5.6, 3.9, -0.45, 11);
    for (const s of [-1, 1]) {
      p.add(CYL, 0.5, 0.31, s * 0.4, 0.62, 0.05, 0.62, K.wood, MATTE, 0, 0, 0, HALF);
      p.add(CYL, 0.5, 0.31, s * 0.4, 0.12, 0.08, 0.12, K.iron, MATTE, 0, 0, 0, HALF);
      p.add(CYL, -0.55, 0, s * 0.27, 0.06, 0.56, 0.06, K.wood);
      p.seg(-0.62, 0.62, s * 0.3, -1.05, 0.78, s * 0.3, 0.035, K.wood);
    }
    p.add(BOX, 0, 0.6, 0, 1.3, 0.07, 0.72, shade(green, 0.9));
    for (const s of [-1, 1]) p.add(BOX, 0, 0.7, s * 0.36, 1.3, 0.16, 0.04, green);
    for (const s of [-1, 1]) p.add(BOX, s * 0.65, 0.7, 0, 0.04, 0.16, 0.72, green);
    {
      const R = rng(11);
      for (const z of [-0.17, 0.17]) for (let bx = -0.58; bx < 0.56; bx += 0.075) {
        const ht = 0.2 + R() * 0.1;
        p.add(BOX, bx, 0.64 + ht / 2, z, 0.06, ht, 0.24, SPINES[(R() * SPINES.length) | 0], MATTE, 0, 0, 0, 0, (R() - 0.5) * 0.12);
      }
    }
    p.add(BOX, 0.72, 0.92, 0, 0.03, 0.26, 0.36, K.cream, MATTE, 0, 0, 0, 0, 0.12);
    p.solid(0, 0, 0.62);
    place(p, L, -6.1, -1.4, 0.3, 12);
    const burlap = C("#b39a6e");
    for (const [x, z, y, r] of [[-0.36, 0, 0, 0.2], [0.36, 0.05, 0, -0.15], [0, -0.04, 0.38, 0.1]]) {
      p.add(LUMP, x, y + 0.2, z, 0.36, 0.21, 0.24, burlap, WOOL, 0, 0, r);
      p.add(BOX, x + Math.sin(r) * 0.225, y + 0.23, z + Math.cos(r) * 0.225, 0.3, 0.12, 0.01, shade(burlap, 0.62), MATTE, 0, 0, r);
    }
    p.add(BOX, 0.95, 0.22, 0.1, 0.5, 0.44, 0.5, K.plank);
    p.add(BOX, 0.95, 0.24, 0.355, 0.36, 0.1, 0.01, K.coffee);
    p.solid(0.2, 0, 0.75);
    for (const [x, z, s] of [[-9.2, 9.6, 21], [-0.9, 10.2, 22], [-9.4, -0.6, 23]]) {
      place(p, L, x, z, 0, s);
      p.add(CYL, 0, 0, 0, 0.8, 0.46, 0.8, K.oak);
      for (const y of [0.08, 0.34]) p.add(CYL, 0, y, 0, 0.82, 0.04, 0.82, K.iron);
      p.add(LUMP, 0, 0.46, 0, 0.36, 0.13, 0.36, C("#6f8a5a"), LEAF, 0.3);
      const R = rng(s);
      for (let k = 0; k < 16; k++) {
        const a = k * 2.4, r = 0.06 + R() * 0.24, ht = 0.26 + R() * 0.14, lx = Math.cos(a) * r, lz = Math.sin(a) * r;
        p.add(CYL, lx, 0.5, lz, 0.025, ht, 0.025, C("#7d8f6a"), LEAF, 0.5);
        p.add(BALL, lx, 0.5 + ht, lz, 0.03, 0.075, 0.03, C("#8a7bb8"), PUFF, 0.5);
      }
      p.solid(0, 0, 0.42);
    }
    narrowboat(p, ...L.at(8, -16.2), f + HALF);
    for (const sx of [-1, 1]) {
      const [mx, mz] = L.at(8 + sx * 3.6, -14.1), gy = ground(mx, mz), ey = WATER_Y + 0.5 - gy, my = (0.36 + ey) / 2 - 0.12;
      p.frame(mx, gy, mz, f);
      p.add(CYL, 0, 0, 0, 0.14, 0.42, 0.14, K.iron);
      p.seg(0, 0.36, 0, -sx * 0.36, my, -0.58, 0.03, C("#d9c49a"));
      p.seg(-sx * 0.36, my, -0.58, -sx * 0.72, ey, -1.15, 0.03, C("#d9c49a"));
    }
    return h;
  },
  estate(p, st, L, f) {
    // The estate office: buff harl with red sandstone dressings, a clock tower on the ridge, a brass plate by the door.
    const red = C("#b06a52"), harlC = C("#d8c9a3");
    const h = lakeland(p, ...L.house, f, { hw: 3.8, hd: 2.5, dx: 0, front: [[-2.2, 1.0, 0.9, 2.2], [2.2, 1.0, 0.9, 2.2]], side: [[0, 1.0, 0.9, 2.1]],
      walls: harlC, quoin: red, margin: red, roof: C("#4f575a"), slab: C("#b9b2a3"), door: C("#2f4a3a"), inner: C("#c3c7a8"),
      harl: true, porch: "hood", ivy: false, northLight: false, stacks: "brick", paved: true });
    const [hx, hz] = L.house, H = h.at, I = (ph = 0) => p.frame(hx, h.y, hz, f, 1, ph), e = h.front, oak = C("#7a5234");
    I(1);
    p.tag(1);
    p.add(BOX, -0.95, 1.25, e + 0.02, 0.52, 0.32, 0.03, K.brass, STONE);
    letters(p, "ESTATE", -0.95, 1.31, e + 0.04, 0.018, K.ink);
    letters(p, "OFFICE", -0.95, 1.19, e + 0.04, 0.018, K.ink);
    p.add(BOX, 0, 5.35, 0, 1.1, 1.8, 1.1, harlC, STONE);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, sx * 0.51, 5.4, sz * 0.51, 0.13, 1.7, 0.13, red, STONE);
    p.add(BOX, 0, 6.3, 0, 1.26, 0.1, 1.26, red, STONE);
    for (const yw of [0, HALF]) {
      p.push(0, 5.62, 0, yw);
      p.add(CYL, 0, 0, 0.55, 0.78, 0.03, 0.78, K.white, MATTE, 0, 0, 0, HALF);
      p.add(TORUS, 0, 0, 0.585, 0.8, 0.8, 0.8, K.gold);
      for (let k = 0; k < 12; k++) {
        const th = (k / 12) * TAU;
        p.add(BOX, Math.sin(th) * 0.31, Math.cos(th) * 0.31, 0.59, 0.025, k % 3 ? 0.05 : 0.09, 0.01, K.ink, MATTE, 0, 0, 0, 0, -th);
      }
      for (const [th, len, w] of [[-0.96, 0.2, 0.035], [1.047, 0.3, 0.025]]) p.add(BOX, (Math.sin(th) * len) / 2, (Math.cos(th) * len) / 2, 0.6, w, len, 0.012, K.ink, MATTE, 0, 0, 0, 0, -th);
      p.add(BALL, 0, 0, 0.606, 0.045, 0.045, 0.02, K.ink);
      p.glow(0, 0, 0.75, 0.9, K.warm, 0.25);
      p.pop();
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, sx * 0.4, 6.68, sz * 0.4, 0.1, 0.66, 0.1, K.white);
    p.add(CONE, 0, 6.48, 0, 0.36, 0.34, 0.36, K.brass);
    p.add(BOX, 0, 7.0, 0, 1.02, 0.08, 1.02, red, STONE);
    p.add(CONE, 0, 7.04, 0, 1.12, 0.66, 1.12, C("#5b6366"), STONE);
    p.add(BALL, 0, 7.74, 0, 0.1, 0.1, 0.1, K.gold);
    p.seg(0, 7.7, 0, 0, 8.5, 0, 0.03, K.iron);
    p.add(BOX, 0.04, 8.28, 0, 0.62, 0.025, 0.02, K.iron);
    p.add(BOX, 0.34, 8.28, 0, 0.09, 0.09, 0.02, K.iron, MATTE, 0, 0, 0, 0, PI / 4);
    p.add(BOX, -0.23, 8.3, 0, 0.16, 0.14, 0.02, K.gold);
    for (const [dx, dz] of [[0.16, 0], [0, 0.16]]) p.seg(-dx, 8.08, -dz, dx, 8.08, dz, 0.02, K.iron);
    // Oak panelling to the dado on the two walls that stay.
    I(4);
    p.add(BOX, 0, 0.5, -2.225, 7.1, 1.0, 0.05, oak);
    p.add(BOX, -3.525, 0.5, 0, 0.05, 1.0, 4.5, oak);
    p.add(BOX, 0, 1.02, -2.19, 7.1, 0.05, 0.06, shade(oak, 0.78));
    p.add(BOX, -3.49, 1.02, 0, 0.06, 0.05, 4.5, shade(oak, 0.78));
    for (let x = -3.2; x < 3.5; x += 0.6) p.add(BOX, x, 0.5, -2.198, 0.04, 0.9, 0.01, shade(oak, 0.8));
    for (let z = -1.9; z < 2.2; z += 0.6) p.add(BOX, -3.498, 0.5, z, 0.01, 0.9, 0.04, shade(oak, 0.8));
    // The fire, banked and glowing; a clock and candlesticks on the mantel, the stag over it.
    p.push(-3.55, 0, -0.2, HALF);
    p.add(BOX, 0, 1.35, 0.2, 1.7, 2.7, 0.4, C("#c3c7a8"), STONE);
    p.add(BOX, 0, 0.62, 0.42, 1.34, 1.24, 0.06, K.sandstone, STONE);
    p.add(BOX, 0, 0.45, 0.455, 0.78, 0.88, 0.02, K.dark);
    p.add(BOX, 0, 1.27, 0.5, 1.62, 0.07, 0.26, shade(K.sandstone, 0.9), STONE);
    p.add(BOX, 0, 0.16, 0.56, 0.52, 0.2, 0.18, K.iron);
    for (let k = 0; k < 5; k++) p.add(BOX, -0.2 + k * 0.1, 0.33, 0.64, 0.025, 0.14, 0.025, K.iron);
    p.add(LUMP, 0, 0.3, 0.56, 0.44, 0.1, 0.14, K.ember, GLOW, 0, 1);
    for (let k = 0; k < 6; k++) p.add(BALL, -0.18 + k * 0.072, 0.33 + (k % 2) * 0.03, 0.55 + (k % 3) * 0.02, 0.08, 0.06, 0.08, k % 2 ? K.coal : K.iron, k % 2 ? GLOW : MATTE, 0, k % 2);
    p.add(BOX, 0, 0.015, 0.78, 1.5, 0.03, 0.6, C("#4f5753"), STONE);
    p.add(BOX, 0, 0.07, 1.05, 1.4, 0.06, 0.02, K.brass);
    for (const s of [-1, 1]) p.add(BOX, s * 0.7, 0.07, 0.78, 0.02, 0.06, 0.56, K.brass);
    p.glow(0, 0.4, 0.85, 1.2, K.warm, 0.7);
    p.add(BOX, 0, 1.44, 0.5, 0.26, 0.28, 0.12, K.oak);
    p.add(CONE, 0, 1.58, 0.5, 0.26, 0.08, 0.12, K.oak);
    p.add(CYL, 0, 1.45, 0.56, 0.16, 0.01, 0.16, K.cream, MATTE, 0, 0, 0, HALF);
    for (const s of [-1, 1]) {
      p.add(CYL, s * 0.58, 1.305, 0.5, 0.06, 0.22, 0.06, K.brass);
      p.add(CYL, s * 0.58, 1.525, 0.5, 0.035, 0.13, 0.035, K.cream);
      p.add(BALL, s * 0.58, 1.68, 0.5, 0.03, 0.05, 0.03, K.warm, GLOW, 0, 1);
    }
    p.add(BOX, 0, 2.05, 0.43, 0.42, 0.5, 0.05, K.oak);
    p.add(LUMP, 0, 2.0, 0.55, 0.18, 0.26, 0.2, C("#8a6a4a"));
    p.add(LUMP, 0, 1.9, 0.67, 0.1, 0.12, 0.14, C("#6e5238"));
    for (const s of [-1, 1]) {
      p.seg(s * 0.06, 2.14, 0.56, s * 0.24, 2.42, 0.52, 0.03, K.horn);
      p.seg(s * 0.16, 2.28, 0.54, s * 0.3, 2.32, 0.56, 0.022, K.horn);
      p.seg(s * 0.22, 2.38, 0.52, s * 0.22, 2.54, 0.5, 0.022, K.horn);
      p.add(LUMP, s * 0.08, 2.1, 0.6, 0.05, 0.08, 0.04, C("#6e5238"));
    }
    p.pop();
    p.lamp(-2.9, -0.2, 3.2, 0.6);
    p.block(-3.25, -0.2, 0.35, 0.86);
    // Deed boxes, black japanned tin lettered in white, on open shelves in the corner.
    p.add(BOX, -2.9, 1.15, -2.08, 1.04, 2.3, 0.04, shade(oak, 0.8));
    for (const sx of [-1, 1]) p.add(BOX, -2.9 + sx * 0.5, 1.15, -1.95, 0.04, 2.3, 0.3, oak);
    for (const sy of [0.05, 0.72, 1.39, 2.06]) p.add(BOX, -2.9, sy, -1.95, 1.0, 0.04, 0.3, oak);
    const RB = rng(hash3(hx | 0, hz | 0, 61));
    for (const sy of [0.07, 0.74, 1.41]) for (let k = 0; k < 3; k++) {
      const bx = -3.2 + k * 0.3, bh = 0.24 + RB() * 0.1;
      p.add(BOX, bx, sy + 0.02 + bh / 2, -1.93, 0.26, bh, 0.26, K.ink);
      p.add(BOX, bx, sy + 0.02 + bh * 0.62, -1.795, 0.16, 0.03, 0.006, K.cream);
      p.add(BOX, bx, sy + 0.02 + bh * 0.85, -1.795, 0.08, 0.02, 0.01, K.brass);
    }
    p.block(-2.9, -1.95, 0.55, 0.2);
    // A pigeonhole cupboard, its holes stuffed with leases tied in red tape.
    p.add(BOX, -1.8, 0.45, -2.0, 0.9, 0.9, 0.4, oak);
    for (const s of [-1, 1]) p.add(BOX, -1.8 + s * 0.22, 0.45, -1.795, 0.4, 0.8, 0.01, shade(oak, 0.86));
    p.add(BOX, -1.8, 0.92, -2.0, 0.96, 0.04, 0.44, shade(oak, 0.8));
    p.add(BOX, -1.8, 1.45, -2.08, 0.9, 1.0, 0.26, shade(oak, 0.86));
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const cx = -2.13 + c * 0.22, cy = 1.08 + r * 0.24;
      p.add(BOX, cx, cy, -1.94, 0.19, 0.2, 0.01, K.dark);
      if ((r * 3 + c) % 5 !== 2) {
        p.add(BOX, cx, cy - 0.04, -1.935, 0.16, 0.1, 0.02, (r + c) % 3 ? K.paper : K.cream);
        p.add(BOX, cx, cy - 0.04, -1.92, 0.02, 0.1, 0.01, K.red);
      }
    }
    p.block(-1.8, -2.0, 0.5, 0.25);
    // A banjo barometer and the estate map, every field in its colour.
    const mah = C("#5a2f22");
    p.add(BOX, -0.68, 1.62, -2.255, 0.2, 0.72, 0.04, mah);
    p.add(CYL, -0.68, 1.38, -2.27, 0.36, 0.04, 0.36, mah, MATTE, 0, 0, 0, HALF);
    p.add(CYL, -0.68, 1.38, -2.23, 0.28, 0.01, 0.28, K.cream, MATTE, 0, 0, 0, HALF);
    p.add(BOX, -0.68, 1.4, -2.215, 0.012, 0.12, 0.006, K.ink, MATTE, 0, 0, 0, 0, 0.6);
    p.add(CYL, -0.68, 1.76, -2.25, 0.12, 0.02, 0.12, K.cream, MATTE, 0, 0, 0, HALF);
    p.add(CONE, -0.68, 1.98, -2.25, 0.14, 0.12, 0.04, mah);
    p.add(BOX, 0.6, 1.72, -2.255, 1.34, 0.94, 0.04, K.gold);
    p.add(BOX, 0.6, 1.72, -2.23, 1.2, 0.8, 0.01, C("#efe4c6"));
    const RM = rng(hash3(hx | 0, hz | 0, 62)), fields = ["#b8c98a", "#d9cf7a", "#a7bd7e", "#c9b27a", "#9fb873", "#e2d48e"].map(C);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) p.add(BOX, 0.12 + c * 0.32 + (RM() - 0.5) * 0.04, 1.47 + r * 0.25 + (RM() - 0.5) * 0.03, -2.222, 0.26 + RM() * 0.04, 0.19 + RM() * 0.03, 0.004, fields[(r * 4 + c) % 6]);
    p.seg(0.1, 1.38, -2.218, 1.1, 2.06, -2.218, 0.03, C("#7ea6c4"));
    // The safe, green and gold, with its brass dial.
    const green = C("#3f5a44");
    p.add(BOX, 2.9, 0.46, -1.9, 0.72, 0.92, 0.6, green);
    p.add(BOX, 2.9, 0.48, -1.595, 0.58, 0.76, 0.01, shade(green, 0.85));
    p.add(BOX, 2.9, 0.48, -1.59, 0.54, 0.72, 0.004, K.gold);
    p.add(BOX, 2.9, 0.48, -1.588, 0.5, 0.68, 0.004, shade(green, 0.85));
    p.add(CYL, 2.95, 0.6, -1.59, 0.14, 0.03, 0.14, K.brass, MATTE, 0, 0, 0, HALF);
    p.add(BOX, 2.95, 0.36, -1.57, 0.03, 0.14, 0.03, K.brass);
    p.add(BOX, 2.9, 0.93, -1.9, 0.76, 0.02, 0.64, shade(green, 0.8));
    p.add(BOX, 2.8, 1.0, -1.95, 0.3, 0.12, 0.2, K.ink);
    p.block(2.9, -1.9, 0.4, 0.35);
    // The drum rent table: a drawer for every quarter day, green leather, the ledger open at Martinmas.
    p.add(BOX, 0.9, 0.016, 0.1, 2.6, 0.012, 2.4, K.oxblood);
    p.add(BOX, 0.9, 0.017, 0.1, 2.36, 0.012, 2.16, shade(K.oxblood, 1.2));
    p.add(BOX, 0.9, 0.018, 0.1, 2.24, 0.012, 2.04, K.oxblood);
    p.add(CYL, 0.9, 0.0, -0.3, 0.7, 0.06, 0.7, shade(oak, 0.8));
    p.add(CYL, 0.9, 0.06, -0.3, 0.2, 0.56, 0.2, oak);
    p.add(CYL, 0.9, 0.6, -0.3, 1.24, 0.175, 1.24, shade(oak, 0.9));
    p.add(CYL, 0.9, 0.775, -0.3, 1.12, 0.006, 1.12, C("#3f5a3a"));
    for (let k = 0; k < 8; k++) {
      const th = (k / 8) * TAU + 0.2;
      p.add(BALL, 0.9 + Math.sin(th) * 0.625, 0.69, -0.3 + Math.cos(th) * 0.625, 0.04, 0.04, 0.04, K.brass);
    }
    for (const s of [-1, 1]) p.add(BOX, 0.9 + s * 0.13, 0.79, -0.6, 0.25, 0.012, 0.34, K.paper, MATTE, 0, 0, 0, 0, -s * 0.06);
    p.add(BOX, 0.9, 0.786, -0.6, 0.53, 0.008, 0.37, C("#6e2a24"));
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) p.add(BOX, 0.9 + s * 0.13, 0.797, -0.73 + k * 0.05, 0.21, 0.002, 0.006, k % 3 ? C("#9ab0c8") : C("#c87a6a"));
    p.add(BOX, 0.55, 0.79, -0.42, 0.26, 0.025, 0.16, K.brass);
    for (const s of [-1, 1]) p.add(CYL, 0.55 + s * 0.07, 0.8, -0.42, 0.06, 0.06, 0.06, C("#2a3a5a"), GLASS);
    p.seg(0.48, 0.86, -0.42, 0.36, 1.06, -0.48, 0.015, K.white);
    for (let k = 0; k < 3; k++) p.add(BOX, 1.27, 0.792 + k * 0.03, -0.12, 0.22, 0.028, 0.3, [C("#6e2a24"), K.navy, C("#3f5a3a")][k], MATTE, 0, 0, 0.1 * k);
    p.add(CYL, 1.28, 0.78, -0.55, 0.14, 0.02, 0.14, K.brass);
    p.add(CYL, 1.28, 0.8, -0.55, 0.025, 0.32, 0.025, K.brass);
    p.add(BOX, 1.28, 1.13, -0.5, 0.34, 0.08, 0.14, C("#2f6a4a"), GLASS, 0, 0, 0, -0.3);
    p.add(BOX, 1.28, 1.09, -0.5, 0.3, 0.01, 0.1, K.warm, GLOW, 0, 1);
    p.glow(1.28, 0.95, -0.45, 0.9, K.warm, 0.5);
    p.lamp(0.9, -0.3, 2.4, 0.4);
    p.solid(0.9, -0.3, 0.64);
    chair(p, ...H(0.9, 0.65), f + PI);
    // The clerk's sloping desk under the window, his stool, and the ticker under its dome running tape into a basket.
    I(5);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, 2.2 + sx * 0.45, 0.5, 1.9 + sz * 0.25, 0.05, 1.0, 0.05, oak);
    p.add(BOX, 2.2, 0.98, 1.9, 1.0, 0.1, 0.58, oak);
    p.add(BOX, 2.2, 1.08, 1.88, 1.02, 0.04, 0.64, shade(oak, 1.1), MATTE, 0, 0, 0, -0.22);
    p.add(BOX, 2.2, 1.14, 2.18, 1.02, 0.05, 0.12, shade(oak, 0.9));
    p.add(BOX, 2.05, 1.115, 1.85, 0.4, 0.01, 0.3, K.paper, MATTE, 0, 0, 0, -0.22);
    p.add(BOX, 2.5, 1.11, 1.86, 0.3, 0.04, 0.38, C("#6e2a24"), MATTE, 0, 0, 0, -0.22);
    p.add(BOX, 2.2, 0.2, 1.9, 0.9, 0.04, 0.04, oak);
    p.add(CYL, 2.2, 0.0, 1.25, 0.06, 0.74, 0.06, K.iron);
    for (let k = 0; k < 3; k++) { const th = (k / 3) * TAU; p.seg(2.2, 0.45, 1.25, 2.2 + Math.sin(th) * 0.2, 0.0, 1.25 + Math.cos(th) * 0.2, 0.035, K.iron); }
    p.add(CYL, 2.2, 0.74, 1.25, 0.34, 0.05, 0.34, oak);
    p.block(2.2, 1.9, 0.55, 0.35);
    p.solid(2.2, 1.25, 0.2);
    p.add(CYL, -2.2, 0.0, 1.65, 0.36, 0.06, 0.36, mah);
    p.add(CYL, -2.2, 0.06, 1.65, 0.1, 0.78, 0.1, mah);
    p.add(CYL, -2.2, 0.84, 1.65, 0.42, 0.06, 0.42, mah);
    p.add(BOX, -2.2, 0.97, 1.65, 0.2, 0.14, 0.16, K.brass);
    p.add(CYL, -2.2, 1.04, 1.65, 0.12, 0.04, 0.12, K.brass, MATTE, 0, 0, 0, HALF);
    p.add(CYL, -2.2, 0.9, 1.65, 0.36, 0.38, 0.36, C("#dfe9ee"), GLASS);
    p.add(BALL, -2.2, 1.28, 1.65, 0.36, 0.2, 0.36, C("#dfe9ee"), GLASS);
    p.seg(-2.03, 0.96, 1.62, -1.92, 0.7, 1.48, 0.02, K.paper);
    p.seg(-1.92, 0.7, 1.48, -1.8, 0.42, 1.32, 0.02, K.paper);
    p.add(CYL, -1.75, 0.0, 1.28, 0.42, 0.34, 0.42, K.wicker);
    for (let k = 0; k < 4; k++) p.add(TORUS, -1.75 + (k - 1.5) * 0.06, 0.36, 1.28 + (k % 2) * 0.06, 0.12, 0.12, 0.12, K.paper, MATTE, 0, 0, k * 0.8, HALF);
    p.solid(-2.2, 1.65, 0.25);
    p.solid(-1.75, 1.28, 0.22);
    // The tenants' terrace, one cottage of it to let; the Dutch barn, the silage, and the Fergie on the track.
    terrace(p, ...L.at(7.0, -8.5), f);
    place(p, L, 9.6, -4.9, 0.64, 11);
    p.add(BOX, 0, 0.95, 0, 0.08, 1.9, 0.08, K.white);
    p.add(BOX, 0, 1.62, 0.06, 1.04, 0.56, 0.03, K.white);
    p.add(BOX, 0, 1.38, 0.08, 1.04, 0.08, 0.01, K.red);
    letters(p, "TO LET", 0, 1.66, 0.084, 0.034, K.red);
    p.solid(0, 0, 0.12);
    dutchBarn(p, ...L.at(-10.4, -4.8), f);
    [[-11.6, C("#24262a")], [-10.3, C("#3f5e3a")], [-9.0, C("#24262a")]].forEach(([lx, col], k) => {
      place(p, L, lx, 2.9, k, 12 + k);
      p.add(CYL, 0, 0, 0, 1.3, 1.18, 1.3, col, MATTE);
      p.add(CYL, 0, 1.16, 0, 1.18, 0.04, 1.18, shade(col, 1.25), MATTE);
      p.add(BOX, 0.2, 0.6, 0.64, 0.3, 0.2, 0.02, shade(col, 1.4), MATTE, 0, 0, 0.3);
      p.solid(0, 0, 0.68);
    });
    tractor(p, ...L.at(-0.6, 0.6), f + HALF - 0.15);
    // The fields between their dykes: plough to the north, the rapeseed through its gate, the pasture and the fank.
    const sd = hash3(st.x | 0, st.z | 0, 33);
    dykeRun(p, st, L, 3.4, -4.2, 3.4, 13, [[4.0, 5.6]], sd);
    dykeRun(p, st, L, -13, 4.6, 3.4, 4.6, [[10.8, 12.4]], sd + 1);
    dykeRun(p, st, L, 3.4, 2.6, 13, 2.6, [[2.0, 3.4]], sd + 2);
    dykeRun(p, st, L, 3.4, -3.8, 13, -3.8, [], sd + 3);
    const [px, pz, pr] = L.pen, ga = f - HALF, g = 0.75 / pr;
    ringDyke(p, px, pz, pr, [[ga, 0.95]], hash3(px | 0, pz | 0, 31));
    for (const s of [-1, 1]) { const a = ga + s * g; gatePost(p, px + Math.sin(a) * pr, pz + Math.cos(a) * pr, a); }
    { const a = ga - g; gateLeaf(p, px + Math.sin(a) * pr, pz + Math.cos(a) * pr, ga, 0.1, 1.42); }
    place(p, L, 8.2, 7.6, 0, 7);
    p.add(BOX, 0, 0.32, -1.2, 1.4, 0.36, 0.5, K.wood);
    p.add(BOX, 0, 0.48, -1.2, 1.25, 0.06, 0.36, C("#9fc0d6"), MATTE);
    p.block(0, -1.2, 0.75, 0.3);
    const tr = (lx, lz, s, v) => { const [x, z] = L.at(lx, lz); tree(p, { x, z, s, yaw: v * 7, v }); };
    tr(-11.2, 10.4, 1.3, 0.66);
    tr(0.8, -11.0, 1.2, 0.18);
    return h;
  },
  observatory(p, st, L, f) {
    const [hx, hz] = L.house, stone = C("#a8a196");
    p.frame(hx, ground(hx, hz) - 0.2, hz, f, 1, 2);
    p.add(CYL, 0, 0, 0, 4.9, 0.42, 4.9, K.plinth, STONE);
    p.add(CYL, 0, 0.2, 0, 4.4, 4.25, 4.4, stone, STONE);
    p.add(CYL, 0, 2.3, 0, 4.48, 0.1, 4.48, K.lime, STONE);
    p.add(CYL, 0, 4.36, 0, 4.62, 0.16, 4.62, K.lime, STONE);
    p.add(BALL, 0, 4.45, 0, 2.15, 1.45, 2.15, K.verdigris);
    for (const th of [0.2, 0.62, 1.04]) {
      const z = 2.15 * Math.sin(th), y = 4.45 + 1.45 * Math.cos(th);
      p.add(BOX, 0, y, z, 0.55, 0.1, 0.95, K.dark, MATTE, 0, 0, 0, Math.atan2(1.45 * Math.sin(th), 2.15 * Math.cos(th)));
    }
    p.seg(0, 5.0, 0.9, 0, 5.75, 2.2, 0.32, K.brass);
    p.add(BALL, 0, 5.75, 2.2, 0.19, 0.19, 0.12, K.brass);
    p.add(BALL, 0, 5.76, 2.27, 0.12, 0.12, 0.04, K.pane, GLOW, 0, 0.6);
    for (const a of [-0.8, 0.8]) for (const wy of [1.6, 3.3]) {
      p.add(BOX, Math.sin(a) * 2.18, wy, Math.cos(a) * 2.18, 0.26, 0.66, 0.06, K.pane, GLOW, 0, 1, a);
      p.add(BOX, Math.sin(a) * 2.2, wy + 0.38, Math.cos(a) * 2.2, 0.36, 0.1, 0.08, K.lime, STONE, 0, 0, a);
    }
    p.add(BOX, 0, 1.15, 2.18, 0.95, 1.9, 0.12, K.oxblood);
    p.add(BOX, 0, 2.18, 2.2, 1.25, 0.16, 0.16, K.lime, STONE);
    p.add(BOX, 0, 0.11, 2.42, 1.3, 0.22, 0.55, K.stone, STONE);
    p.add(BALL, 0.3, 1.15, 2.25, 0.035, 0.035, 0.035, K.brass);
    p.add(BOX, 0.78, 1.95, 2.2, 0.16, 0.24, 0.16, K.warm, GLOW, 0, 1);
    p.glow(0.78, 1.95, 2.45, 1.1, K.warm, 0.6);
    p.seg(0, 5.85, 0, 0, 6.7, 0, 0.05, K.iron);
    p.add(BOX, 0, 6.28, 0, 0.6, 0.025, 0.025, K.iron);
    p.add(BOX, 0, 6.28, 0, 0.025, 0.025, 0.6, K.iron);
    p.add(BOX, 0, 6.5, 0.05, 0.03, 0.03, 0.72, K.iron);
    p.add(BOX, 0, 6.5, -0.28, 0.02, 0.18, 0.16, K.iron);
    p.add(LUMP, 0, 6.64, 0.08, 0.06, 0.1, 0.12, K.iron);
    p.lamp(0, 2.6, 10, 0.9);
    p.solid(0, 0, 2.35);
    // No room to walk into under the dome itself: its doorstep is the way in.
    p.room(0, 2.75, 0.75, 0.4, 0.2, 0.9);
    noticeBoard(p, ...L.at(-3.6, -0.9), f + 0.3);
    { const [x, z] = ahead(L, 1, 0.75); table(p, x, z, facing(L, 1), 1.2, 0.8); dress(p, "weather"); }
    const dry = (x, z, d = 1.8) => at(x, z).sea > d;
    [[7.6, 4.8], [-8.4, 3.4], [-6.4, 6.6], [5.8, -6.6], [-7.2, -5.6], [8.6, -1.6]].forEach(([x, z], k) => { const [hx2, hz2] = L.at(x, z); if (dry(hx2, hz2)) heather(p, hx2, hz2, k + 1); });
    for (const [x, z, s, v] of [[-8.6, -1.2, 0.9, 0.3], [7.9, 1.6, 1.0, 0.7]]) { const [gx, gz] = L.at(x, z); if (dry(gx, gz)) gorse(p, { x: gx, z: gz, s, yaw: v * 7, v }); }
    headland(p, st, hx, hz);
    return { door: L.at(0, -0.55), keep: footprint(hx, hz, f, 2.7, 2.7) };
  },
  tearoom(p, st, L, f) {
    const m = Math.sin(f) > 0 ? 1 : -1, X = x => m * x, oak = C("#4a3526"), soot = C("#1d1714"), rubble = C("#9a948a");
    const brown = C("#5a2e1e"), duckEgg = C("#9fc3bd"), sponge = C("#e3b96a"), jam = C("#b3283a");
    const h = thatched(p, ...L.house, f, { dx: X(-0.5), front: [[X(-3.0), 1.2, 0.95, 1.75], [X(2.0), 1.2, 0.95, 1.75]], back: [[X(-0.05), 0.8, 1.2, 1.8]], side: [[0, 1.0, 0.95, 1.75]], dormer: X(2.0) });
    const [hx, hz] = L.house, H = (x, z) => h.at(m * x, z), I = (ph = 0) => p.frame(hx, h.y, hz, f, 1, ph), Hh = h.H;
    // The inglenook: a deep stone hearth under an oak bressumer hung with hops, the kettle on its crane.
    I(1);
    for (const s of [-1, 1]) p.add(BOX, X(4.04), 1.15, s * 1.25, 0.78, 2.3, 0.5, rubble, STONE);
    p.add(BOX, X(4.04), (1.69 + Hh) / 2, 0, 0.78, Hh - 1.69, 3.0, K.lime);
    p.add(BOX, X(4.38), 0.85, 0, 0.1, 1.7, 2.0, soot);
    p.add(BOX, X(4.04), 0.02, 0, 0.8, 0.04, 2.0, shade(rubble, 0.6), STONE);
    p.add(BOX, X(3.38), 0.025, 0, 0.56, 0.035, 2.6, shade(rubble, 0.95), STONE);
    p.add(BOX, X(3.7), 1.57, 0, 0.24, 0.26, 3.1, oak);
    for (let k = 0; k < 9; k++) {
      const z = -1.3 + k * 0.325;
      p.add(LUMP, X(3.56), 1.42 - (k % 2) * 0.05, z, 0.16, 0.13, 0.14, C("#7f9a4e"), LEAF, 0.1);
      for (let j = 0; j < 3; j++) p.add(BALL, X(3.55), 1.36 - j * 0.07 - (k % 2) * 0.05, z + (j - 1) * 0.06, 0.035, 0.05, 0.035, C("#c5cf8a"), PUFF, 0.1);
    }
    [[-1.0, 0.36], [-0.42, 0.28], [0.18, 0.4], [0.78, 0.3]].forEach(([z, d]) => {
      p.add(CYL, X(3.58), 2.02, z, d, 0.05, d, K.copper, MATTE, 0, 0, 0, 0, -m * HALF);
      p.seg(X(3.63), 2.02 + d / 2 - 0.02, z, X(3.64), 2.32, z, 0.03, K.copper);
    });
    for (const s of [-1, 1]) {
      p.add(BOX, X(4.05), 0.12, s * 0.3, 0.5, 0.05, 0.05, K.iron);
      p.add(BOX, X(3.8), 0.2, s * 0.3, 0.05, 0.3, 0.05, K.iron);
      p.add(BALL, X(3.8), 0.37, s * 0.3, 0.04, 0.04, 0.04, K.brass);
    }
    p.seg(X(4.05), 0.2, -0.45, X(4.0), 0.21, 0.45, 0.16, K.trunk);
    p.seg(X(4.15), 0.31, -0.38, X(4.1), 0.29, 0.36, 0.13, K.trunk);
    p.add(BALL, X(4.05), 0.2, 0, 0.3, 0.08, 0.55, K.ember, GLOW, 0.4, 1);
    p.add(BALL, X(4.08), 0.4, 0.05, 0.12, 0.24, 0.16, K.coal, GLOW, 0.6, 1);
    p.add(BALL, X(4.06), 0.36, -0.18, 0.08, 0.16, 0.1, K.coal, GLOW, 0.7, 1);
    p.glow(X(3.9), 0.45, 0, 1.3, K.warm, 0.85);
    p.lamp(X(3.2), 0, 3.6, 0.75);
    p.seg(X(4.3), 0.15, 0.85, X(4.3), 1.35, 0.85, 0.04, K.iron);
    p.seg(X(4.3), 1.25, 0.85, X(4.05), 1.25, 0.08, 0.035, K.iron);
    p.seg(X(4.3), 0.85, 0.85, X(4.12), 1.25, 0.3, 0.025, K.iron);
    p.seg(X(4.05), 1.25, 0.08, X(4.05), 0.86, 0.08, 0.015, K.iron);
    p.add(BALL, X(4.05), 0.72, 0.08, 0.15, 0.13, 0.15, K.iron);
    p.seg(X(3.92), 0.7, 0.08, X(3.8), 0.82, 0.08, 0.035, K.iron);
    p.add(TORUS, X(4.05), 0.88, 0.08, 0.16, 0.16, 0.2, K.iron, MATTE, 0, 0, HALF);
    p.add(BOX, X(3.5), 0.48, 1.25, 0.32, 0.08, 0.46, rubble, STONE);
    p.add(BALL, X(3.5), 0.64, 1.25, 0.12, 0.1, 0.12, brown);
    p.add(LUMP, X(3.5), 0.66, 1.25, 0.15, 0.13, 0.15, C("#c75b4a"), WOOL);
    for (const y of [0.62, 0.7]) p.add(CYL, X(3.5), y, 1.25, 0.31, 0.02, 0.31, K.cream, WOOL);
    p.add(BALL, X(3.5), 0.8, 1.25, 0.05, 0.05, 0.05, K.cream, WOOL);
    // By the fire: a rag rug, the rocker and the knitting.
    [[1.6, 1.1, C("#8a3b34")], [1.3, 0.86, C("#d9b46a")], [1.0, 0.64, C("#3f6e9e")], [0.66, 0.42, C("#c98a5a")]].forEach(([w, d, c], k) => p.add(CYL, X(2.85), 0.012 + k * 0.003, 0.85, w, 0.01, d, c, WOOL));
    rocker(p, ...H(2.55, 1.15), f + m * (HALF + 0.55));
    I(2);
    p.add(CYL, X(2.0), 0, 1.65, 0.36, 0.24, 0.36, K.wicker);
    [[0.06, 0, C("#c75b4a")], [-0.07, 0.04, K.cream], [0, -0.07, C("#3f6e9e")]].forEach(([a, b, c]) => p.add(BALL, X(2.0 + a), 0.26, 1.65 + b, 0.07, 0.07, 0.07, c, WOOL));
    for (const s of [-1, 1]) p.seg(X(2.0 + s * 0.03), 0.2, 1.62, X(2.0 + s * 0.12), 0.55, 1.55, 0.012, K.steel);
    // The back wall: the counter with its urn and cakes, cups on hooks, the duck-egg dresser, a geranium in the sill.
    p.add(BOX, X(-3.4), 0.475, -2.43, 1.8, 0.95, 0.6, K.sage);
    for (let k = 0; k < 3; k++) p.add(BOX, X(-4.0 + k * 0.6), 0.47, -2.125, 0.46, 0.66, 0.02, shade(K.sage, 1.1));
    p.add(BOX, X(-3.4), 0.975, -2.42, 1.9, 0.05, 0.66, oak);
    p.add(CYL, X(-4.0), 1.0, -2.5, 0.34, 0.46, 0.34, K.copper);
    p.add(BALL, X(-4.0), 1.46, -2.5, 0.17, 0.1, 0.17, K.copper);
    p.add(BALL, X(-4.0), 1.58, -2.5, 0.05, 0.05, 0.05, K.brass);
    p.seg(X(-4.0), 1.12, -2.33, X(-4.0), 1.1, -2.22, 0.04, K.brass);
    p.add(BALL, X(-3.5), 1.11, -2.4, 0.12, 0.1, 0.12, brown);
    p.seg(X(-3.4), 1.1, -2.4, X(-3.31), 1.18, -2.4, 0.03, brown);
    p.add(TORUS, X(-3.6), 1.12, -2.4, 0.13, 0.13, 0.2, brown, MATTE, 0, 0, HALF);
    p.add(CYL, X(-2.98), 1.0, -2.4, 0.07, 0.12, 0.07, K.cloth);
    p.add(CYL, X(-2.98), 1.12, -2.4, 0.36, 0.012, 0.36, K.cloth);
    p.add(CYL, X(-2.98), 1.13, -2.4, 0.28, 0.06, 0.28, sponge);
    p.add(CYL, X(-2.98), 1.19, -2.4, 0.272, 0.018, 0.272, jam);
    p.add(CYL, X(-2.98), 1.208, -2.4, 0.28, 0.055, 0.28, sponge);
    p.add(CYL, X(-2.98), 1.263, -2.4, 0.25, 0.006, 0.25, K.white);
    p.seg(X(-2.62), 1.0, -2.45, X(-2.62), 1.5, -2.45, 0.02, K.brass);
    [[1.06, 0.3], [1.22, 0.24], [1.38, 0.18]].forEach(([y, d], k) => {
      p.add(CYL, X(-2.62), y, -2.45, d, 0.01, d, K.cloth);
      for (let j = 0; j < 3 - k; j++) p.add(LUMP, X(-2.62) + Math.cos(j * 2.1 + k) * d * 0.26, y + 0.03, -2.45 + Math.sin(j * 2.1 + k) * d * 0.26, 0.05, 0.035, 0.05, sponge);
    });
    p.add(BOX, X(-3.4), 1.75, -2.62, 1.8, 0.04, 0.22, oak);
    for (let k = 0; k < 6; k++) {
      const cx = X(-4.1 + k * 0.28), col = k % 2 ? K.cloth : C("#4b6c9e");
      p.seg(cx, 1.73, -2.62, cx, 1.66, -2.6, 0.01, K.brass);
      p.add(CYL, cx, 1.54, -2.6, 0.08, 0.09, 0.08, col);
      p.add(CYL, cx + (k % 3 - 1) * 0.06, 1.77, -2.64, 0.12, 0.16, 0.12, k % 2 ? C("#c9a36a") : K.cream);
    }
    p.add(BOX, X(-1.3), 0.425, -2.49, 1.3, 0.85, 0.48, duckEgg);
    for (const k of [-0.32, 0.32]) p.add(BOX, X(-1.3 + k), 0.45, -2.245, 0.56, 0.6, 0.02, shade(duckEgg, 1.08));
    p.add(BOX, X(-1.3), 0.87, -2.49, 1.38, 0.05, 0.52, shade(duckEgg, 0.92));
    p.add(BOX, X(-1.3), 1.5, -2.66, 1.3, 1.2, 0.12, shade(duckEgg, 0.9));
    for (const y of [1.15, 1.5, 1.85]) p.add(BOX, X(-1.3), y, -2.6, 1.3, 0.035, 0.2, duckEgg);
    p.add(BOX, X(-1.3), 2.13, -2.6, 1.42, 0.08, 0.26, duckEgg);
    for (const s of [-1, 1]) p.add(BOX, X(-1.3 + s * 0.63), 1.5, -2.6, 0.04, 1.2, 0.22, duckEgg);
    for (const y of [1.15, 1.5]) for (let k = 0; k < 4; k++) {
      p.add(CYL, X(-1.75 + k * 0.3), y + 0.14, -2.62, 0.26, 0.02, 0.26, K.white, MATTE, 0, 0, 0, HALF - 0.12);
      p.add(CYL, X(-1.75 + k * 0.3), y + 0.14, -2.605, 0.16, 0.02, 0.16, C("#4b6c9e"), MATTE, 0, 0, 0, HALF - 0.12);
    }
    for (let k = 0; k < 4; k++) p.add(BALL, X(-1.72 + k * 0.28), 1.94, -2.6, 0.07, 0.08, 0.07, k % 2 ? K.cloth : C("#4b6c9e"));
    p.add(CYL, X(-0.05), 1.21, -2.79, 0.18, 0.15, 0.18, K.pot);
    p.add(LUMP, X(-0.05), 1.4, -2.79, 0.2, 0.13, 0.16, LEAVES[2], LEAF, 0.2);
    for (let k = 0; k < 5; k++) p.add(BALL, X(-0.05 + (k - 2) * 0.06), 1.5 + (k % 2) * 0.04, -2.76, 0.05, 0.05, 0.05, K.red, PUFF, 0.2);
    // The org wall: who reports to whom, pinned in cards and red string.
    p.add(BOX, X(1.7), 1.55, -2.715, 1.2, 0.84, 0.03, oak);
    p.add(BOX, X(1.7), 1.55, -2.7, 1.1, 0.74, 0.02, C("#b08a5a"));
    const cards = [[0, 0.24], [-0.3, 0.02], [0.3, 0.02], [-0.42, -0.22], [-0.18, -0.22], [0.18, -0.22], [0.42, -0.22]];
    [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]].forEach(([i, j]) => p.seg(X(1.7 + cards[i][0]), 1.55 + cards[i][1], -2.685, X(1.7 + cards[j][0]), 1.55 + cards[j][1], -2.685, 0.008, K.red));
    cards.forEach(([cx, cy], k) => {
      p.add(BOX, X(1.7 + cx), 1.55 + cy, -2.683, 0.16, 0.11, 0.006, k ? (k < 3 ? C("#f6d55c") : K.cloth) : C("#e9785d"));
      p.add(BALL, X(1.7 + cx), 1.55 + cy + 0.04, -2.676, 0.018, 0.018, 0.018, K.red);
    });
    // Tables: the review by the window, a cake table for two, and the org table under the corkboard.
    teaTable(p, ...H(-3.0, 1.3), f);
    table(p, ...H(-1.2, -0.6), f, 0.9, 0.9);
    p.add(BOX, 0, 0.886, 0, 0.96, 0.012, 0.96, K.check);
    p.add(CYL, 0, 0.893, 0, 0.08, 0.1, 0.08, K.cloth);
    p.add(CYL, 0, 0.99, 0, 0.32, 0.012, 0.32, K.cloth);
    p.add(CYL, 0, 1.0, 0, 0.24, 0.12, 0.24, C("#6b3a2a"));
    p.add(CYL, 0, 1.12, 0, 0.245, 0.012, 0.245, K.cream);
    p.add(BALL, 0.06, 1.14, 0.03, 0.03, 0.03, 0.03, K.red);
    for (const s of [-1, 1]) p.add(CYL, s * 0.28, 0.893, s * 0.12, 0.16, 0.012, 0.16, K.cloth);
    chair(p, ...H(-1.82, -0.6), f + m * HALF);
    chair(p, ...H(-0.58, -0.6), f - m * HALF);
    table(p, ...H(1.7, -1.3), f, 1.6, 0.8, C("#3a2a1e"));
    dress(p, "org");
    // Lamplight: oil lamps on long cords over each table.
    I(3);
    for (const [x, z] of [[-3.0, 1.3], [1.7, -1.3], [-1.2, -0.6]]) {
      p.seg(X(x), Hh - 0.05, z, X(x), 2.02, z, 0.012, K.iron);
      p.add(BALL, X(x), 1.92, z, 0.09, 0.12, 0.09, K.warm, GLOW, 0, 1);
      p.add(CONE, X(x), 2.0, z, 0.14, 0.06, 0.14, K.brass);
    }
    for (const [x, z] of [[-3.0, 1.3], [1.7, -1.3], [-1.2, -0.6]]) {
      p.glow(X(x), 1.92, z, 0.9, K.warm, 0.6);
      p.lamp(X(x), z, 2.6, 0.45);
    }
    // Cottage-garden planting along the front, hollyhocks at the corners.
    const fl = (a, b, z, sd) => flowers(p, Math.min(X(a), X(b)), Math.max(X(a), X(b)), z, sd);
    fl(-4.4, -1.3, h.front + 0.32, 51);
    fl(0.3, 4.4, h.front + 0.32, 52);
    [[-4.25, 3.42], [-3.8, 3.6], [3.55, 3.5], [4.2, 3.42]].forEach(([x, z], k) => hollyhock(p, ...H(x, z), 0.13 + k * 0.21));
    // The green: a great oak with a seat round it, and the 1:1 laid at a table in its shade.
    const tr = (lx, lz, s, v, pink) => { const [x, z] = L.at(lx, lz); tree(p, { x, z, s, yaw: v * 7, v }, pink); };
    tr(9.0, 7.4, 1.8, 0.31);
    treeSeat(p, ...L.at(9.0, 7.4), 1.15);
    tr(-8.0, -6.8, 1.3, 0.42, true); tr(8.4, -6.6, 1.25, 0.77);
    {
      const [x, z] = ahead(L, 1, 0.65), y = facing(L, 1);
      table(p, x, z, y, 1.0, 0.8);
      p.add(BOX, 0, 0.886, 0, 1.04, 0.012, 0.84, K.cloth);
      p.add(CYL, 0.12, 0.893, 0.22, 0.16, 0.012, 0.16, K.cloth);
      p.add(CYL, 0.12, 0.905, 0.22, 0.09, 0.07, 0.09, K.cloth);
      p.add(CYL, 0.12, 0.97, 0.22, 0.075, 0.004, 0.075, K.tea);
      p.add(CYL, 0.3, 0.893, -0.05, 0.26, 0.012, 0.26, C("#4b6c9e"));
      for (const [sx, sz] of [[0.25, -0.08], [0.34, -0.02], [0.29, 0.04]]) p.add(BOX, sx, 0.91, sz, 0.12, 0.02, 0.05, C("#e8c27a"), MATTE, 0, 0, sx * 4);
      p.add(BOX, -0.3, 0.9, 0.1, 0.22, 0.012, 0.3, K.paper);
      chair(p, ...ahead(L, 1, 1.35), y + PI);
      chair(p, ...ahead(L, 1, 0.65, 0.78), y - HALF);
      garland(p, L.at(4.9, 0.2), L.at(8.3, 6.7), ground(...L.at(4.9, 0.2)) + 2.0, ground(...L.at(8.3, 6.7)) + 3.0, 0.35);
    }
    // The duck pond, with its reeds, lilies and a duck house on a post.
    place(p, L, -8.5, -2.5, 0, 31);
    p.add(CYL, 0, -0.01, 0, 5.1, 0.03, 4.6, C("#6b5a42"));
    p.add(CYL, 0, 0.0, 0, 4.6, 0.03, 4.1, K.water, GLOW, 0, 0.25);
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU, r = 2.45 + (k % 3) * 0.06;
      p.add(LUMP, Math.cos(a) * r, 0.04, Math.sin(a) * r * 0.9, 0.22 + (k % 4) * 0.04, 0.1, 0.18, shade(K.stone, 0.9 + (k % 3) * 0.06), STONE);
    }
    for (let k = 0; k < 16; k++) {
      const a = 2.3 + k * 0.12, r = 2.0 + (k % 3) * 0.12, lx = Math.cos(a) * r, lz = Math.sin(a) * r * 0.9, ht = 0.8 + (k % 4) * 0.18;
      p.add(CYL, lx, 0, lz, 0.03, ht, 0.03, K.leafDark, LEAF, 0.8);
      if (k % 3 === 0) p.add(BALL, lx, ht - 0.1, lz, 0.045, 0.13, 0.045, C("#6b4a2a"), MATTE, 0.8);
    }
    for (const [lx, lz, fl2] of [[0.6, 0.9, 1], [-0.5, 0.4, 0], [0.9, -0.3, 0], [-1.1, 1.0, 1], [0.1, 1.4, 0]]) {
      p.add(CYL, lx, 0.035, lz, 0.42, 0.01, 0.42, LEAVES[0]);
      if (fl2) p.add(BALL, lx + 0.05, 0.08, lz, 0.07, 0.05, 0.07, C("#f2a7c6"), PUFF);
    }
    p.add(CYL, 1.3, 0, -0.9, 0.1, 0.75, 0.1, K.wood);
    p.add(BOX, 1.3, 0.92, -0.9, 0.55, 0.36, 0.45, K.plank);
    p.add(ROOF, 1.3, 1.1, -0.9, 0.66, 0.26, 0.56, K.thatch, WOOL);
    p.add(BOX, 1.3, 0.87, -0.67, 0.18, 0.2, 0.01, K.dark);
    p.seg(1.3, 0.75, -0.62, 1.1, 0.02, 0.1, 0.12, K.plank);
    p.solid(0, 0, 2.35);
    [[-7.7, -2.0, 1.3, 0.2], [-9.2, -2.9, -0.6, 0.7], [-8.4, -1.3, 2.6, 0.35]].forEach(([lx, lz, yw, v]) => {
      const [x, z] = L.at(lx, lz);
      duck(p, x, z, L.face + yw, { v, y: ground(x, z) + 0.03 });
    });
    // Cricket on the strip: stumps and bails at both ends, a bat against them, deckchairs on the boundary.
    for (const sx of [-8.5, 3.5]) {
      place(p, L, sx, 8, 0, sx);
      for (const k of [-0.11, 0, 0.11]) p.add(CYL, 0, 0, k, 0.035, 0.71, 0.035, K.cream);
      for (const k of [-0.055, 0.055]) p.add(BOX, 0, 0.72, k, 0.02, 0.02, 0.11, K.cream);
    }
    place(p, L, -8.2, 8.3, 0.4, 7);
    p.add(BOX, 0, 0.3, 0, 0.1, 0.56, 0.03, C("#d8c08a"), MATTE, 0, 0, 0, 0, 0.2);
    p.seg(0.06, 0.56, 0, 0.12, 0.84, 0, 0.03, K.ink);
    p.add(BALL, -0.4, 0.04, 0.3, 0.04, 0.04, 0.04, K.oxblood);
    [[-6.0, C("#3f6e9e")], [-4.9, C("#c8384e")], [-3.8, K.sage]].forEach(([x, c], k) => deckchair(p, ...L.at(x, 5.4), f + (k - 1) * 0.15, c));
    picnic(p, ...L.at(8.8, -3.0), f + 0.3);
    picnic(p, ...L.at(-5.2, 3.4), f - 0.2);
    phoneBox(p, ...L.at(11.0, 3.4), f - HALF);
    chalkboard(p, ...L.at(1.4, 1.0), f - 0.3);
    [[12.3, -2.6], [12.2, -3.4], [12.35, -4.3], [12.1, -5.2], [12.3, -6.0], [11.7, 4.3], [10.4, 4.4]].forEach(([x, z], k) => hollyhock(p, ...L.at(x, z), 0.57 + k * 0.11));
    return h;
  },
  painter(p, st, L, f) {
    const slate = C("#4f5753"), birchPly = C("#cdb68e"), chest = C("#5d6b62"), red = C("#ff3a2a");
    const h = lakeland(p, ...L.house, f, { dx: -0.6, front: [[-3.1, 1.2, 0.9, 1.95], [2.4, 1.4, 0.9, 1.95]], side: [[0, 1.5, 0.5, 2.3]], door: C("#2f5a3a") });
    const [hx, hz] = L.house, H = h.at, I = (ph = 0) => p.frame(hx, h.y, hz, f, 1, ph), Hh = h.H;
    // The stove against the gable end, its glass full of embers, the kettle kept warm on top.
    I(1);
    p.add(BOX, -4.1, 0.015, -0.2, 0.95, 0.03, 1.25, slate, STONE);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, -4.1 + sx * 0.22, 0.09, -0.2 + sz * 0.19, 0.05, 0.16, 0.05, K.iron);
    p.add(BOX, -4.1, 0.47, -0.2, 0.55, 0.62, 0.5, K.iron);
    p.add(BOX, -4.1, 0.8, -0.2, 0.62, 0.04, 0.56, shade(K.iron, 0.75));
    p.add(BOX, -3.815, 0.46, -0.2, 0.03, 0.42, 0.4, shade(K.iron, 0.7));
    p.add(BOX, -3.8, 0.46, -0.2, 0.012, 0.3, 0.3, K.coal, GLOW, 0.5, 1);
    for (const k of [-0.07, 0.07]) p.add(BOX, -3.795, 0.46, -0.2 + k, 0.012, 0.3, 0.02, K.iron);
    p.add(BALL, -3.79, 0.46, 0.0, 0.03, 0.03, 0.03, K.brass);
    p.add(CYL, -4.1, 0.82, -0.32, 0.2, Hh - 0.82, 0.2, K.iron);
    p.add(CYL, -4.1, 1.5, -0.32, 0.24, 0.04, 0.24, shade(K.iron, 0.8));
    p.add(BALL, -3.98, 0.93, -0.08, 0.14, 0.11, 0.14, K.copper);
    p.seg(-3.86, 0.93, -0.08, -3.78, 1.0, -0.08, 0.025, K.copper);
    p.add(TORUS, -3.98, 1.04, -0.08, 0.12, 0.12, 0.25, K.iron, MATTE, 0, 0, HALF);
    p.add(CYL, -4.1, 0, 0.78, 0.5, 0.38, 0.4, K.wicker);
    for (let k = 0; k < 4; k++) p.seg(-4.32 + (k % 2) * 0.06, 0.4 + (k >> 1) * 0.09, 0.62 + k * 0.08, -3.88 + (k % 2) * 0.04, 0.4 + (k >> 1) * 0.09, 0.66 + k * 0.07, 0.11, K.trunk);
    p.glow(-3.62, 0.46, -0.2, 1.2, K.warm, 0.75);
    p.lamp(-3.4, -0.2, 3.2, 0.6);
    // The camera shelf over the log basket: a box camera, a cine camera with its reels, lenses and film tins.
    p.add(BOX, -4.45, 1.6, 1.7, 0.26, 0.04, 1.3, K.oak);
    for (const z of [1.2, 2.2]) p.add(BOX, -4.52, 1.5, z, 0.1, 0.16, 0.04, K.iron);
    p.add(BOX, -4.46, 1.73, 1.25, 0.15, 0.22, 0.2, K.dark);
    p.add(CYL, -4.39, 1.72, 1.25, 0.11, 0.09, 0.11, C("#3a3a3e"), MATTE, 0, 0, 0, 0, -HALF);
    p.add(BALL, -4.3, 1.72, 1.25, 0.04, 0.04, 0.04, C("#8fb4d8"));
    p.add(BOX, -4.45, 1.69, 1.68, 0.16, 0.14, 0.3, C("#3a3a3e"));
    for (const z of [1.6, 1.78]) p.add(CYL, -4.45, 1.87, z, 0.16, 0.025, 0.16, K.dark, MATTE, 0, 0, 0, HALF);
    p.add(CYL, -4.36, 1.69, 1.82, 0.08, 0.08, 0.08, K.dark, MATTE, 0, 0, 0, 0, -HALF);
    for (const [z, hgt] of [[2.02, 0.12], [2.14, 0.08]]) p.add(CYL, -4.45, 1.62, z, 0.08, hgt, 0.08, K.dark);
    for (let k = 0; k < 3; k++) p.add(CYL, -4.45, 1.62 + k * 0.03, 2.3, 0.13, 0.028, 0.13, k % 2 ? C("#c9a24a") : C("#9aa0a6"));
    // The storyboard: a dozen frames pinned out on cork, and prints drying on a line above.
    I(2);
    p.add(BOX, -2.2, 1.45, -2.765, 1.98, 1.12, 0.03, K.oak);
    p.add(BOX, -2.2, 1.45, -2.745, 1.86, 1.0, 0.02, C("#b08a5a"));
    const Rb = rng(hash3(hx | 0, hz | 0, 61));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const cx = -2.2 + (i - 1.5) * 0.44, cy = 1.45 + (1 - j) * 0.31, r = (Rb() - 0.5) * 0.06;
      p.add(BOX, cx, cy, -2.732, 0.36, 0.25, 0.006, K.paper, MATTE, 0, 0, 0, 0, r);
      p.add(BOX, cx, cy - 0.02 + (Rb() - 0.5) * 0.08, -2.727, 0.3, 0.008, 0.004, K.ink, MATTE, 0, 0, 0, 0, r + (Rb() - 0.5) * 0.3);
      p.add(BOX, cx + (Rb() - 0.5) * 0.2, cy - 0.04, -2.726, 0.05, 0.1, 0.004, shade(K.ink, 1.4), MATTE, 0, 0, 0, 0, r);
      if (Rb() < 0.5) p.add(BOX, cx + (Rb() - 0.5) * 0.12, cy + 0.06, -2.727, 0.14, 0.05, 0.004, C("#bcd0d8"), MATTE, 0, 0, 0, 0, r);
      p.add(BALL, cx, cy + 0.1, -2.722, 0.018, 0.018, 0.018, Rb() < 0.5 ? K.red : C("#f6d55c"));
    }
    p.seg(-4.3, 2.4, -2.72, -2.3, 2.34, -2.72, 0.01, K.dark);
    p.seg(-2.3, 2.34, -2.72, -0.3, 2.4, -2.72, 0.01, K.dark);
    for (const x of [-4.3, -0.3]) p.add(BALL, x, 2.4, -2.74, 0.03, 0.03, 0.03, K.brass);
    const tints = ["#d8c3a0", "#9fb0bf", "#c7b8d8", "#b7c2a3", "#e3b9a4", "#a9bcc4", "#d6c9a8"].map(C);
    tints.forEach((c, k) => {
      const x = -4.0 + k * 0.55, y = 2.37 - 0.05 * (1 - Math.abs(x + 2.3) / 2), r = ((k * 5) % 3 - 1) * 0.05;
      p.add(BOX, x, y - 0.13, -2.71, 0.26, 0.22, 0.006, K.paper, MATTE, 0.3, 0, 0, 0, r);
      p.add(BOX, x, y - 0.12, -2.705, 0.2, 0.15, 0.004, c, MATTE, 0.3, 0, 0, 0, r);
      p.add(BOX, x, y - 0.01, -2.7, 0.03, 0.07, 0.03, K.plank);
    });
    // The brand wall: a type specimen and the palette in chips, over a plan chest of drawn-up identities.
    p.add(BOX, 0.1, 1.55, -2.77, 0.62, 0.82, 0.01, K.paper);
    [[0.42, 0.16, 0.3], [0.32, 0.09, 0.16], [0.46, 0.035, 0.02], [0.46, 0.035, -0.04], [0.46, 0.035, -0.1], [0.3, 0.035, -0.16], [0.2, 0.06, -0.28]].forEach(([w, t, dy]) =>
      p.add(BOX, 0.1 - (0.48 - w) / 2, 1.55 + dy, -2.762, w, t, 0.004, K.ink));
    const chips = ["#2f3b4c", "#c8643c", "#e9c46a", "#7a8f6a", "#b24b4b", "#f3ecdc", "#4b6c9e", "#d9b77a", "#6b3a2a", "#9fc3bd", "#232026", "#c9a24a"].map(C);
    chips.forEach((c, k) => {
      const x = 0.68 + (k % 3) * 0.16, y = 1.86 - Math.floor(k / 3) * 0.2;
      p.add(BOX, x, y - 0.03, -2.772, 0.13, 0.17, 0.006, K.white);
      p.add(BOX, x, y, -2.767, 0.11, 0.1, 0.004, c);
    });
    p.add(BOX, 0.5, 0.41, -2.39, 1.6, 0.82, 0.78, chest);
    for (let k = 0; k < 5; k++) {
      p.add(BOX, 0.5, 0.1 + k * 0.155, -1.998, 1.52, 0.012, 0.01, shade(chest, 0.7));
      for (const sx of [-0.45, 0.45]) p.add(BOX, 0.5 + sx, 0.17 + k * 0.155, -1.99, 0.16, 0.03, 0.02, K.brass);
    }
    p.add(BOX, 0.5, 0.83, -2.39, 1.64, 0.03, 0.82, shade(chest, 0.85));
    p.add(BOX, 0.3, 0.85, -2.3, 0.9, 0.01, 0.6, C("#4f7a5a"));
    p.add(BOX, 0.25, 0.86, -2.25, 0.6, 0.004, 0.42, K.paper, MATTE, 0, 0, 0.1);
    p.add(BOX, 0.3, 0.865, -2.06, 0.8, 0.006, 0.03, K.steel, MATTE, 0, 0, 0.05);
    for (const [z, c] of [[-2.62, K.paper], [-2.52, C("#d8c7a6")], [-2.57, C("#bcd0d8")]]) p.add(CYL, 1.2, 0.9 + (z === -2.57 ? 0.07 : 0), z, 0.09, 0.62, 0.09, c, MATTE, 0, 0, 0, 0, HALF);
    p.block(0.5, -2.39, 0.82, 0.42);
    // The edit desk: two screens, one cutting the film, one holding the lake.
    p.add(BOX, 2.9, 0.74, -2.42, 1.8, 0.05, 0.72, birchPly);
    for (const sx of [-0.82, 0.82]) {
      p.add(BOX, 2.9 + sx, 0.36, -2.42, 0.05, 0.72, 0.62, birchPly);
      p.add(BOX, 2.9 + sx, 0.04, -2.42, 0.08, 0.06, 0.7, shade(birchPly, 0.8));
    }
    p.add(BOX, 2.9, 0.55, -2.72, 1.6, 0.3, 0.03, shade(birchPly, 0.9));
    const screen = (x, yaw, paint) => {
      p.push(x, 0.765, -2.58, yaw);
      p.add(BOX, 0, 0.01, 0, 0.22, 0.02, 0.16, K.dark);
      p.add(BOX, 0, 0.17, -0.02, 0.05, 0.32, 0.03, K.dark);
      p.add(BOX, 0, 0.42, 0, 0.66, 0.4, 0.035, K.dark);
      paint();
      p.pop();
    };
    screen(2.5, 0.16, () => {
      p.add(BOX, 0, 0.42, 0.019, 0.62, 0.36, 0.004, C("#2a2f36"), GLOW, 0, 1);
      p.add(BOX, 0, 0.53, 0.022, 0.34, 0.12, 0.004, C("#b9ccd4"), GLOW, 0, 1);
      [[0.31, C("#6fa8c8")], [0.27, C("#e0a458")], [0.23, C("#8fbf7a")]].forEach(([y, c], k) => {
        for (let j = 0; j < 4; j++) p.add(BOX, -0.24 + j * 0.13 + k * 0.03, y, 0.022, 0.1 - ((j + k) % 3) * 0.02, 0.025, 0.004, c, GLOW, 0, 1);
      });
      p.add(BOX, 0.05, 0.29, 0.024, 0.008, 0.12, 0.004, C("#e85a4a"), GLOW, 0, 1);
    });
    screen(3.3, -0.16, () => {
      p.add(BOX, 0, 0.5, 0.019, 0.62, 0.2, 0.004, C("#d7e3e7"), GLOW, 0, 1);
      p.add(BOX, -0.08, 0.43, 0.021, 0.4, 0.1, 0.004, C("#7d8c96"), GLOW, 0, 1, 0, 0, 0.18);
      p.add(BOX, 0.16, 0.42, 0.022, 0.3, 0.08, 0.004, C("#93a1aa"), GLOW, 0, 1, 0, 0, -0.16);
      p.add(BOX, 0, 0.33, 0.024, 0.62, 0.1, 0.004, C("#a9c3cc"), GLOW, 0, 1);
      p.add(BOX, 0, 0.255, 0.024, 0.62, 0.05, 0.004, C("#a65a2e"), GLOW, 0, 1);
    });
    p.add(BOX, 2.9, 0.775, -2.2, 0.46, 0.02, 0.15, C("#d8d4cc"));
    p.add(BOX, 3.28, 0.772, -2.18, 0.1, 0.015, 0.14, C("#d8d4cc"));
    p.add(CYL, 3.62, 0.765, -2.22, 0.09, 0.1, 0.09, K.cream);
    p.add(TORUS, 3.67, 0.82, -2.22, 0.06, 0.06, 0.2, K.cream, MATTE, 0, 0, HALF);
    p.add(TORUS, 2.18, 0.88, -2.3, 0.2, 0.2, 0.3, K.dark);
    for (const s of [-1, 1]) p.add(BALL, 2.18 + s * 0.1, 0.8, -2.3, 0.05, 0.06, 0.04, K.dark);
    p.glow(2.9, 1.15, -2.3, 1.1, C("#cfe0ff"), 0.35);
    p.block(2.9, -2.42, 0.92, 0.37);
    chair(p, ...H(2.9, -1.72), f + PI);
    // The light table, cold-lit, strewn with negatives and a loupe.
    I(3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, -2.5 + sx * 0.58, 0.41, 0.75 + sz * 0.34, 0.06, 0.82, 0.06, C("#d9d4c8"));
    p.add(BOX, -2.5, 0.86, 0.75, 1.3, 0.08, 0.8, C("#d9d4c8"));
    p.add(BOX, -2.5, 0.905, 0.75, 1.18, 0.012, 0.68, C("#eef4f6"), GLOW, 0, 1);
    const prints = WORKS.get("painter"), negatives = [[-2.75, 0.62, 0.2], [-2.3, 0.88, -0.15], [-2.6, 1.0, 0.05], [-2.15, 0.6, 0.4]];
    if (prints) {
      // light(works): four prints laid out on the glass, nothing to do with any of the agents here.
      prints.items.forEach((it, k) => {
        p.push(-2.9 + k * 0.22, 0.914 + k * 0.002, 0.88 + (k % 2) * 0.06, k % 2 ? 0.08 : -0.06);
        p.add(BOX, 0, 0, 0, 0.25, 0.004, 0.2, K.cream);
        // Lit from beneath, the dark frames open up.
        picture(p, 0, 0.003, 0, 0.21, 0.16, it.tones, 0.42);
        p.pop();
      });
      p.spot(prints.id, -2.6, 0.95, 0.9);
    }
    (prints ? [negatives[0], negatives[3]] : negatives).forEach(([x, z, r]) => {
      p.add(BOX, x, 0.914, z, 0.46, 0.004, 0.07, C("#3a2e28"), MATTE, 0, 0, r);
      for (let k = -2; k <= 2; k++) p.add(BOX, x + Math.cos(r) * k * 0.085, 0.917, z - Math.sin(r) * k * 0.085, 0.06, 0.003, 0.045, C("#8a7a68"), MATTE, 0, 0, r);
    });
    p.add(CYL, -2.05, 0.91, 0.95, 0.07, 0.07, 0.07, K.dark);
    p.add(CYL, -2.05, 0.98, 0.95, 0.075, 0.008, 0.075, C("#8fb4d8"));
    p.add(CYL, -2.5, 0, 1.45, 0.06, 0.6, 0.06, K.iron);
    p.add(CYL, -2.5, 0, 1.45, 0.34, 0.03, 0.34, K.iron);
    p.add(CYL, -2.5, 0.6, 1.45, 0.38, 0.06, 0.38, C("#4a3a2e"));
    p.glow(-2.5, 1.05, 0.75, 1.2, C("#e8f2ff"), 0.4);
    p.block(-2.5, 0.75, 0.66, 0.42);
    // A worn kilim between the storyboard and the light table.
    p.add(CYL, -0.7, 0.012, -0.85, 2.0, 0.01, 1.2, C("#9a4a36"), WOOL);
    p.add(CYL, -0.7, 0.015, -0.85, 1.6, 0.01, 0.9, C("#d9b46a"), WOOL);
    p.add(CYL, -0.7, 0.018, -0.85, 1.0, 0.01, 0.55, C("#3f5f7a"), WOOL);
    // The darkroom is down a ladder in the cellar: the hatch stands open on a red glow.
    p.add(BOX, 1.3, 0.016, 0.6, 0.86, 0.01, 0.86, C("#120c0c"));
    p.add(BOX, 1.3, 0.02, 0.6, 0.5, 0.004, 0.5, C("#6a1a14"), GLOW, 0, 1);
    for (const s of [-1, 1]) {
      p.add(BOX, 1.3 + s * 0.46, 0.02, 0.6, 0.07, 0.04, 1.0, K.oak);
      p.add(BOX, 1.3, 0.02, 0.6 + s * 0.46, 0.86, 0.04, 0.07, K.oak);
      p.seg(1.3 + s * 0.2, -0.2, 0.95, 1.3 + s * 0.2, 0.5, 0.86, 0.04, K.wood);
    }
    p.seg(1.1, 0.5, 0.86, 1.1, 0.56, 0.8, 0.04, K.wood);
    p.seg(1.5, 0.5, 0.86, 1.5, 0.56, 0.8, 0.04, K.wood);
    p.push(1.3, 0.04, 0.15, 0, -(HALF + 0.26));
    p.add(BOX, 0, 0.0, 0.44, 0.86, 0.05, 0.88, K.oak);
    for (const k of [0.15, 0.73]) p.add(BOX, 0, 0.03, k, 0.8, 0.02, 0.08, shade(K.oak, 0.8));
    p.add(BOX, 0, -0.03, 0.56, 0.42, 0.01, 0.13, K.red);
    p.add(BOX, 0, -0.037, 0.56, 0.32, 0.004, 0.03, K.white);
    p.pop();
    p.glow(1.3, 0.2, 0.6, 1.0, red, 0.5);
    p.block(1.3, 0.5, 0.5, 0.58);
    // Enamel pendants on long flexes.
    for (const [x, z] of [[2.9, -2.0], [-2.3, -1.6], [0.3, 0.3]]) {
      p.seg(x, Hh, z, x, 2.12, z, 0.012, K.iron);
      p.add(CONE, x, 2.0, z, 0.36, 0.16, 0.36, C("#3f5a4a"));
      p.add(BALL, x, 1.99, z, 0.07, 0.06, 0.07, K.warm, GLOW, 0, 1);
    }
    for (const [x, z] of [[2.9, -2.0], [-2.3, -1.6], [0.3, 0.3]]) { p.glow(x, 1.95, z, 1.0, K.warm, 0.55); p.lamp(x, z, 2.6, 0.45); }
    // The studio easel turned to the light, the lake on it half done, the paint trolley beside it.
    const lake = q => {
      q.add(BOX, 0, 0.47, 0.018, 0.74, 0.3, 0.006, C("#e3e9ea"));
      q.add(BOX, -0.13, 0.36, 0.024, 0.44, 0.16, 0.006, C("#6f7f8c"), MATTE, 0, 0, 0, 0, 0.22);
      q.add(BOX, 0.17, 0.35, 0.028, 0.36, 0.13, 0.006, C("#82909a"), MATTE, 0, 0, 0, 0, -0.18);
      q.add(BOX, 0, 0.2, 0.034, 0.74, 0.16, 0.006, C("#c9d5d8"));
      q.add(BOX, 0, 0.06, 0.034, 0.74, 0.12, 0.006, C("#a65a2e"));
      q.add(BOX, 0.08, 0.23, 0.04, 0.2, 0.012, 0.004, K.white);
    };
    easel(p, ...H(3.6, 0.9), f + PI / 4, lake);
    I(4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(CYL, 4.1 + sx * 0.22, 0, -0.1 + sz * 0.17, 0.035, 0.74, 0.035, K.steel);
    for (const y of [0.34, 0.72]) p.add(BOX, 4.1, y, -0.1, 0.5, 0.025, 0.4, C("#b8bab6"));
    [C("#c8382e"), C("#e9c46a"), C("#3f6e9e"), K.white, C("#7a8f6a")].forEach((c, k) => p.add(CYL, 3.95 + k * 0.07, 0.755, -0.2 + (k % 2) * 0.05, 0.035, 0.12, 0.035, c, MATTE, 0, 0, 0, HALF));
    p.add(CYL, 4.22, 0.735, 0.02, 0.1, 0.14, 0.1, C("#cfe0e4"));
    for (let k = 0; k < 5; k++) p.seg(4.22, 0.78, 0.02, 4.22 + (k - 2) * 0.025, 1.0, 0.02 + ((k % 2) - 0.5) * 0.04, 0.012, k % 2 ? K.wood : K.oak);
    p.add(CYL, 4.0, 0.365, -0.1, 0.3, 0.012, 0.22, birchPly);
    p.block(4.1, -0.1, 0.3, 0.25);
    // Out of the porch, slate stepping stones go down through the bracken to the jetty.
    for (let k = 0; k < 13; k++) {
      const lx = 1.0 + k * 0.78, lz = 1.55 + 0.45 * Math.sin(lx * 0.42);
      place(p, L, lx, lz, (k * 0.7) % 1 - 0.5, k);
      p.add(BOX, 0, 0.01, 0, 0.56 - (k % 3) * 0.06, 0.07, 0.4 + (k % 2) * 0.06, shade(slate, 1.1 + (k % 3) * 0.06), STONE);
    }
    // The jetty: oak planks on piles, a floor to stand on over the water.
    {
      const [jx, jz] = L.at(15, 1.5), Rj = rng(hash3(jx | 0, jz | 0, 63)), oak = C("#8a6a48");
      p.frame(jx, 0, jz, f, 1, 9);
      for (let x = -4.5; x < 4.49; x += 0.21) p.add(BOX, x + 0.1, 0.325, (Rj() - 0.5) * 0.04, 0.19, 0.05, 1.6, shade(oak, 0.86 + Rj() * 0.26));
      for (const z of [-0.6, 0.6]) p.add(BOX, 0, 0.24, z, 9.0, 0.12, 0.1, shade(oak, 0.7));
      for (const x of [-4.3, -2.15, 0, 2.15, 4.3]) for (const z of [-0.8, 0.8]) {
        const top = x === 4.3 || (x === 0 && z > 0) ? 0.85 : 0.3;
        p.add(CYL, x, -1.6, z, 0.18, top + 1.6, 0.18, shade(oak, 0.62));
        if (top > 0.5) p.add(TORUS, x, 0.62, z, 0.13, 0.13, 0.3, K.rope, MATTE, 0, 0, 0, HALF);
      }
      p.seg(0, 0.62, 0.86, 1.0, 0.05, 1.8, 0.03, K.rope);
      p.seg(1.0, 0.05, 1.8, 1.6, 0.16, 2.3, 0.03, K.rope);
      // A post lantern at the lake end, so the jetty is found after dark.
      p.add(CYL, 4.3, 0.85, -0.8, 0.1, 1.0, 0.1, shade(oak, 0.62));
      p.seg(4.3, 1.8, -0.8, 4.3, 1.8, -0.45, 0.04, K.iron);
      p.seg(4.3, 1.8, -0.45, 4.3, 1.68, -0.45, 0.012, K.iron);
      p.add(CONE, 4.3, 1.62, -0.45, 0.16, 0.08, 0.16, K.iron);
      p.add(CYL, 4.3, 1.42, -0.45, 0.13, 0.2, 0.13, K.warm, GLOW, 0, 1);
      p.add(CYL, 4.3, 1.4, -0.45, 0.16, 0.03, 0.16, K.iron);
      p.glow(4.3, 1.52, -0.45, 1.1, K.warm, 0.7);
      p.lamp(4.3, -0.45, 4.5, 0.55);
      p.room(0, 0, 4.5, 0.8, 0.35, 0.9, true);
    }
    // At the end of it the brand keeper paints the lake under a white umbrella; up the shore the producer has a camera on sticks.
    easel(p, ...ahead(L, 2, 0.75), facing(L, 2) + PI, lake);
    {
      const [x, z] = ahead(L, 2, -0.2, 0.75);
      p.frame(x, ground(x, z), z, facing(L, 2), 1, 4);
      p.seg(0, 0, 0, 0.18, 2.05, 0, 0.035, K.white);
      p.push(0.18, 2.02, 0, 0, 0.1, -0.12);
      p.add(CONE, 0, 0, 0, 2.0, 0.36, 2.0, K.cloth, MATTE, 0.15);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; p.seg(0, 0.35, 0, Math.sin(a) * 0.98, 0.02, Math.cos(a) * 0.98, 0.012, K.steel, MATTE, 0.15); }
      p.add(BALL, 0, 0.38, 0, 0.04, 0.04, 0.04, K.wood);
      p.pop();
      p.add(BOX, 0.35, 0.22, 0.25, 0.4, 0.26, 0.26, C("#5a4630"));
      p.add(BOX, 0.35, 0.36, 0.25, 0.42, 0.03, 0.28, shade(C("#5a4630"), 0.8));
    }
    tripod(p, ...ahead(L, 1, 0.72), facing(L, 1));
    // Birches down to the water, bracken gone rust in the clearings, an old oak behind the house.
    [[11.0, -3.5, 1.0, 0.13], [11.9, -5.0, 0.85, 0.47], [12.2, 6.2, 1.05, 0.71], [11.0, 7.6, 0.9, 0.29], [6.5, -8.5, 1.1, 0.88], [9.5, 9.6, 0.95, 0.52], [7.8, -9.4, 0.8, 0.36]].forEach(([lx, lz, s, v]) => birch(p, ...L.at(lx, lz), s, v));
    const bracken = [C("#a3582b"), C("#b86a32"), C("#8f4c26"), C("#c07a3c")];
    [[6.0, 7.4, 1.3], [-7.5, 7.0, 1.1], [7.0, -6.8, 1.2], [-9.0, -8.0, 1.0], [3.2, 6.0, 0.8]].forEach(([lx, lz, r], i) => {
      place(p, L, lx, lz, 0, 20 + i);
      for (let k = 0; k < 11; k++) {
        const a = k * 2.4 + i, d = r * (0.2 + ((k * 0.37) % 1) * 0.8);
        p.add(LUMP, Math.cos(a) * d, 0.08, Math.sin(a) * d, 0.42 + (k % 3) * 0.08, 0.3 + (k % 4) * 0.06, 0.4, bracken[(k + i) % 4], LEAF, 0.5);
      }
    });
    const tr = (lx, lz, s, v) => { const [x, z] = L.at(lx, lz); tree(p, { x, z, s, yaw: v * 7, v }); };
    tr(-8.6, -5.2, 1.3, 0.44);
    return h;
  },
  curio(p, st, L, f) {
    // A Cotswold high street on a chalk stream. Along the north side: the cycle shop, the perfumer's bow window, the
    // watchmaker (whose door is open), and a gable-fronted coffee roaster. A road comes in from the gate, bends round
    // the green and its market cross, and goes down into the ford; two packhorse bridges cross the stream, and
    // beyond it a cycle lane runs past lavender and a meadow.
    const green = C("#35523f"), lav = C("#6f6488"), stoneC = C("#c9b48a"), copper = C("#7a3e3a");
    const h = lakeland(p, ...L.house, f, { hw: 3.0, hd: 2.3, dx: 1.6, front: [[-1.0, 1.8, 0.5, 2.1]], walls: K.honey, quoin: shade(K.honey, 1.08),
      roof: C("#9b9282"), slab: stoneC, inner: C("#efe4cc"), door: K.navy, porch: "hood", ivy: false, northLight: false, stacks: "brick", paved: true, pitch: 0.84 });
    const [hx, hz] = L.house, I = (ph = 0) => p.frame(hx, h.y, hz, f, 1, ph), e = h.front;
    const face = (x, y, z, d, rim = K.gold) => {
      p.add(CYL, x, y, z, d, 0.03, d, K.cream, MATTE, 0, 0, 0, HALF);
      p.add(TORUS, x, y, z + 0.035, d * 1.02, d * 1.02, d * 0.9, rim);
      for (let k = 0; k < 12; k++) {
        const th = (k / 12) * TAU, r = d * 0.4;
        p.add(BOX, x + Math.sin(th) * r, y + Math.cos(th) * r, z + 0.035, d * 0.03, d * (k % 3 ? 0.06 : 0.11), 0.01, K.ink, MATTE, 0, 0, 0, 0, -th);
      }
      for (const [th, len] of [[-0.9 + x, d * 0.26], [2.1 + y, d * 0.38]]) p.add(BOX, x + (Math.sin(th) * len) / 2, y + (Math.cos(th) * len) / 2, z + 0.04, d * 0.035, len, 0.01, K.ink, MATTE, 0, 0, 0, 0, -th);
    };
    I(1);
    p.tag(1);
    // A navy fascia over the window, and a clock on a bracket where the street can see it.
    p.add(BOX, -1.0, 2.44, e + 0.03, 1.95, 0.32, 0.06, K.navy);
    for (const gy of [2.31, 2.57]) p.add(BOX, -1.0, gy, e + 0.065, 1.75, 0.014, 0.01, K.gold);
    letters(p, "CLOCKS", -1.0, 2.44, e + 0.07, 0.042, K.gold);
    p.seg(0.35, 2.6, e, 0.35, 2.6, e + 0.42, 0.06, K.iron);
    p.seg(0.35, 2.2, e, 0.35, 2.56, e + 0.3, 0.04, K.iron);
    p.add(CYL, 0.35, 2.28, e + 0.2, 0.52, 0.12, 0.52, K.navy, MATTE, 0, 0, 0, HALF);
    face(0.35, 2.28, e + 0.32, 0.42);
    p.add(BALL, 0.35, 2.58, e + 0.26, 0.1, 0.1, 0.1, K.gold);
    p.glow(0.35, 2.28, e + 0.6, 0.8, K.warm, 0.3);
    // Indoors: long-case clocks and a wall of clocks on the back wall, a glass counter down the side.
    I(4);
    const oak = C("#6e4a2e"), bz = -2.09, sx = 2.79;
    for (const cx of [-2.45, 0.55]) {
      p.push(cx, 0, bz + 0.17);
      p.add(BOX, 0, 0.22, 0, 0.52, 0.44, 0.34, oak);
      p.add(BOX, 0, 1.0, 0, 0.4, 1.14, 0.26, shade(oak, 1.08));
      p.add(BOX, 0, 0.95, 0.135, 0.18, 0.6, 0.01, K.pane, GLOW, 0, 0.6);
      p.seg(0, 1.22, 0.14, 0, 0.78, 0.14, 0.012, K.brass);
      p.add(CYL, 0, 0.78, 0.14, 0.1, 0.02, 0.1, K.brass, MATTE, 0, 0, 0, HALF);
      p.add(BOX, 0, 1.82, 0, 0.52, 0.5, 0.34, oak);
      face(0, 1.82, 0.17, 0.34);
      p.add(ROOF, 0, 2.07, 0, 0.56, 0.18, 0.36, oak);
      p.add(BALL, 0, 2.28, 0.0, 0.07, 0.07, 0.07, K.gold);
      p.pop();
    }
    [[-1.55, 1.95, 0.46], [-0.75, 2.2, 0.32], [-0.95, 1.55, 0.26], [-1.35, 1.38, 0.2], [1.35, 1.9, 0.5], [2.15, 2.15, 0.3], [2.1, 1.55, 0.34], [1.45, 1.4, 0.22]]
      .forEach(([cx, cy, d], k) => {
        p.add(CYL, cx, cy, bz, d + 0.06, 0.05, d + 0.06, k % 3 ? oak : K.navy, MATTE, 0, 0, 0, HALF);
        face(cx, cy, bz + 0.05, d, k % 2 ? K.brass : K.gold);
      });
    p.add(BOX, 0, 2.55, bz + 0.1, 5.2, 0.04, 0.2, oak);
    for (let k = 0; k < 9; k++) p.add(BOX, -2.3 + k * 0.58, 2.64, bz + 0.1, 0.16, 0.14 + (k % 3) * 0.04, 0.12, k % 2 ? oak : K.navy);
    // The counter: an oak base, a glass case on it, watches laid out on velvet under the glass.
    p.add(BOX, sx - 0.32, 0.42, -0.35, 0.56, 0.84, 2.5, oak);
    p.add(BOX, sx - 0.32, 0.86, -0.35, 0.6, 0.04, 2.56, shade(oak, 0.8));
    p.add(BOX, sx - 0.32, 0.9, -0.35, 0.5, 0.02, 2.4, C("#5b2f3a"));
    for (let k = 0; k < 10; k++) {
      const z = -1.45 + (k >> 1) * 0.5, x = sx - 0.45 + (k % 2) * 0.24;
      p.add(CYL, x, 0.91, z, 0.1, 0.02, 0.1, k % 3 ? K.gold : K.steel);
      p.add(CYL, x, 0.93, z, 0.08, 0.01, 0.08, k % 4 ? K.cream : K.ink);
    }
    p.add(BOX, sx - 0.32, 1.06, -0.35, 0.5, 0.3, 2.4, K.pane, GLASS);
    p.add(BOX, sx - 0.32, 1.22, -0.35, 0.54, 0.03, 2.44, K.brass);
    p.add(BOX, sx - 0.06, 1.5, -0.35, 0.12, 1.9, 2.5, shade(oak, 0.9));
    for (const sy of [1.2, 1.6, 2.0]) {
      p.add(BOX, sx - 0.16, sy, -0.35, 0.22, 0.03, 2.4, oak);
      for (let k = 0; k < 6; k++) p.add(BOX, sx - 0.17, sy + 0.08, -1.4 + k * 0.42, 0.12, 0.13, 0.16, k % 2 ? K.navy : C("#5b2f3a"));
    }
    p.lamp(1.8, -0.4, 3.2, 0.6);
    p.block(sx - 0.32, -0.35, 0.34, 1.3);
    p.block(-2.45, bz + 0.17, 0.3, 0.2);
    p.block(0.55, bz + 0.17, 0.3, 0.2);
    { const [x, z] = ahead(L, 0, 0.75); table(p, x, z, facing(L, 0), 1.3, 0.6, K.oak); dress(p, "watches"); p.add(CYL, 0.56, 0.885, 0.18, 0.1, 0.03, 0.1, K.brass); p.add(CYL, 0.56, 0.9, 0.18, 0.035, 0.42, 0.035, K.brass); p.seg(0.56, 1.3, 0.18, 0.15, 1.42, 0.02, 0.03, K.brass); p.add(CONE, 0.15, 1.42, 0.02, 0.18, 0.13, 0.18, K.brass, MATTE, 0, 0, 0, PI); p.glow(0.15, 1.2, 0.02, 0.6, K.warm, 0.4); }

    const bottle = (x, y, z, k) => {
      const c = [C("#c9a24a"), C("#8c78b8"), C("#c97a8a"), C("#7fa89a"), C("#e3c7a0")][k % 5];
      p.add(CYL, x, y, z, 0.1, 0.14 + (k % 3) * 0.04, 0.1, c, GLOW, 0, 0.35);
      p.add(CYL, x, y + 0.14 + (k % 3) * 0.04, z, 0.04, 0.04, 0.04, K.gold);
      if (k % 2) p.add(BALL, x, y + 0.2 + (k % 3) * 0.04, z, 0.06, 0.06, 0.06, K.gold);
    };
    // The cycle shop, deep green, with a dormer in its roof; wheels hang in its window and bicycles lean outside.
    cotswoldShop(p, L, f, -10.4, -5.4, { w: 3.6, d: 4.0, paint: green, name: "CYCLES", door: 1.1, dormer: 0, upper: [-0.9, 0.9], uw: 0.8, seed: 11,
      wares: (p, wx, ww, fz, band) => {
        for (const k of [-1, 1]) p.add(TORUS, wx + k * ww * 0.22, 2.08, fz - band + 0.2, 0.62, 0.62, 0.5, K.tyre);
        for (const k of [-1, 1]) p.add(TORUS, wx + k * ww * 0.22, 2.08, fz - band + 0.2, 0.5, 0.5, 0.2, K.steel);
        p.add(BOX, wx, 1.12, fz - band + 0.14, 0.2, 0.14, 0.12, K.brass);
        for (let k = 0; k < 3; k++) p.add(CYL, wx - ww * 0.3 + k * 0.22, 1.13, fz - band + 0.14, 0.12, 0.2, 0.12, [K.red, K.navy, K.cream][k]);
      } });
    // The perfumer: dusky lavender paint, a bow window full of bottles, lavender in tubs by the door.
    cotswoldShop(p, L, f, -6.5, -5.4, { w: 3.8, d: 4.0, paint: lav, name: "SCENT", door: -1.1, gable: true, bow: true, upper: [0], uw: 1.1, bloom: C("#9b86c4"), seed: 12, lit: C("#f6e2c8"),
      wares: (p, wx, ww, fz, band) => {
        for (let k = 0; k < 9; k++) bottle(wx - ww * 0.38 + k * (ww * 0.76 / 8), 0.65, fz + 0.1 + (k % 2) * 0.12, k);
        for (const sy of [1.13, 1.75]) for (let k = 0; k < 7; k++) bottle(wx - ww * 0.4 + k * (ww * 0.8 / 6), sy, fz - band + 0.14, k + (sy > 1.5 ? 2 : 0));
      },
      more: (p, fz) => {
        for (const x of [-1.85, 1.95]) {
          p.add(CYL, x, 0, fz + 0.32, 0.46, 0.4, 0.46, K.pot, STONE);
          p.add(LUMP, x, 0.46, fz + 0.32, 0.46, 0.3, 0.46, C("#8d9c7c"), LEAF, 0.1);
          p.add(BALL, x, 0.66, fz + 0.32, 0.42, 0.26, 0.42, C("#9b86c4"), WOOL, 0.15);
        }
      } });
    // The coffee roaster, an old warehouse end-on to the street: a loading door and hoist up in the gable, a striped
    // awning over the window, the roaster's chimney smoking at the back.
    cotswoldShop(p, L, f, 4.9, -6.4, { w: 5.0, d: 4.0, paint: K.oxblood, name: "COFFEE", door: -1.5, gable: true, upper: [-1.65, 1.65], uw: 0.7, smoke: true, seed: 13, lit: C("#f3d2a0"),
      wares: (p, wx, ww, fz, band) => {
        for (const sy of [1.13, 1.75]) for (let k = 0; k < 8; k++) p.add(CYL, wx - ww * 0.42 + k * (ww * 0.84 / 7), sy, fz - band + 0.14, 0.14, 0.2, 0.14, k % 3 ? C("#3d2a1e") : K.brass);
        for (let k = 0; k < 4; k++) p.add(LUMP, wx - ww * 0.3 + k * ww * 0.2, 0.8, fz - 0.2, 0.36, 0.32, 0.28, C("#b59a6a"), WOOL, 0, 0, k * 0.4);
      },
      more: (p, fz) => {
        const red = C("#a6453a");
        for (let k = 0; k < 10; k++) p.add(BOX, -0.88 + 0.16 + k * 0.31, 2.22, fz + 0.45, 0.31, 0.02, 1.0, k % 2 ? K.cream : red, MATTE, 0, 0, 0, 0.45);
        for (let k = 0; k < 10; k++) p.add(BOX, -0.88 + 0.16 + k * 0.31, 1.94, fz + 0.89, 0.31, 0.16, 0.02, k % 2 ? K.cream : red);
        p.add(BOX, 0, 3.72, fz + 0.02, 0.95, 1.25, 0.06, K.oxblood);
        for (let k = 0; k < 5; k++) p.add(BOX, -0.38 + k * 0.19, 3.72, fz + 0.055, 0.012, 1.2, 0.01, shade(K.oxblood, 0.8));
        p.add(BOX, 0, 3.05, fz + 0.12, 1.15, 0.08, 0.24, shade(K.honey, 1.1), STONE);
        p.add(BOX, 0, 6.25, fz + 0.45, 0.2, 0.2, 1.1, K.oak);
        p.add(ROOF, 0, 6.35, fz + 0.4, 0.5, 0.22, 1.2, C("#9b9282"), STONE);
        p.seg(0, 6.15, fz + 0.95, 0, 4.65, fz + 0.95, 0.025, K.rope);
        p.add(TORUS, 0, 4.6, fz + 0.95, 0.12, 0.12, 0.4, K.iron, MATTE, 0, 0, HALF);
        p.add(LUMP, 0, 4.4, fz + 0.95, 0.3, 0.36, 0.26, C("#b59a6a"), WOOL);
        p.add(CYL, 0, 5.4, fz + 0.005, 0.5, 0.03, 0.5, K.pane, GLOW, 0, 1, 0, HALF);
        p.add(TORUS, 0, 5.4, fz + 0.04, 0.56, 0.56, 1.2, shade(K.honey, 1.1));
      } });
    // Sacks of green beans on the forecourt, café tables out on the pavement, and the cart.
    for (const [sx, sz, r] of [[6.55, -4.1, 0.1], [6.95, -4.05, -0.2], [6.75, -3.85, 0.3], [6.75, -4.0, 0.0]]) {
      const [x, z] = L.at(sx, sz);
      p.frame(x, ground(x, z) + (r === 0 ? 0.3 : 0), z, f + r, 1, sx);
      p.add(LUMP, 0, 0.24, 0, 0.42, 0.5, 0.34, C("#b59a6a"), WOOL);
      p.add(BOX, 0, 0.3, 0.16, 0.18, 0.14, 0.01, K.oxblood);
    }
    { const [x, z] = L.at(6.75, -4.0); p.frame(x, ground(x, z), z, f); p.block(0, 0, 0.4, 0.3); }
    for (const tx of [2.9, 6.9]) {
      const [x, z] = L.at(tx, -2.5);
      cafeTable(p, x, z, tx);
      chair(p, ...L.at(tx - 0.58, -2.5), f + HALF);
      chair(p, ...L.at(tx + 0.58, -2.5), f - HALF);
    }
    {
      const [x, z] = ahead(L, 1, 0.75);
      table(p, x, z, facing(L, 1), 1.3, 0.6, K.oak);
      for (const s of [-1, 1]) {
        p.add(TORUS, -0.3, 0.34, s * 0.34, 0.66, 0.66, 0.6, K.oak);
        p.add(CYL, -0.3, 0.34, s * 0.32, 0.08, 0.06, 0.08, K.iron, MATTE, 0, 0, 0, HALF);
      }
      for (const sx2 of [-0.6, 0.6]) for (const sz of [-0.26, 0.26]) p.add(BOX, sx2, 1.4, sz, 0.05, 1.1, 0.05, K.oak);
      for (let k = 0; k < 7; k++) p.add(BOX, -0.6 + 0.09 + k * 0.17, 1.98, 0, 0.17, 0.03, 0.78, k % 2 ? K.cream : C("#a6453a"));
      p.add(BOX, 0, 1.86, 0.37, 1.28, 0.2, 0.02, C("#a6453a"));
      letters(p, "COFFEE", 0, 1.86, 0.385, 0.022, K.cream);
      dress(p, "pourover");
    }
    // The street furniture: a telephone kiosk, a pillar box, the lamps, a stand of bicycles by the cycle shop.
    phoneBox(p, ...L.at(8.8, -2.6), f);
    pillarBox(p, ...L.at(-4.0, -2.5), f);
    lampPost(p, ...L.at(-8.9, -2.0));
    lampPost(p, ...L.at(0.8, 1.6));
    lampPost(p, ...L.at(9.6, 1.6));
    for (const [bx, col] of [[-11.7, BIKES[1]], [-9.2, BIKES[3]]]) { const [x, z] = L.at(bx, -3.0); bike(p, x, ground(x, z), z, f + HALF, { col }); p.block(0, 0, 0.15, 0.8); }
    for (const bx of [-12.3, -11.6, -10.9]) sheffield(p, ...L.at(bx, 2.4), f + HALF);
    { const [x, z] = L.at(-11.38, 2.4); bike(p, x, ground(x, z), z, f, { col: BIKES[4] }); p.block(0, 0, 0.15, 0.8); }
    // The green: its market cross, a bench by the water.
    marketCross(p, ...L.at(-2.6, 2.7), f);
    bench(p, ...L.at(8.6, 2.8), f);
    // The stream: honey kerbs on its banks, two packhorse bridges, and ducks.
    for (const bx of [0, 6.5]) packhorse(p, ...L.at(bx, 5.5), f);
    const runs = [[-12.7, -10.6], [-7.4, -0.95], [0.95, 5.55], [7.45, 12.7]];
    for (const [a, b] of runs) {
      const n = Math.ceil((b - a) / 1.6), step = (b - a) / n;
      for (let k = 0; k < n; k++) for (const kz of [4.2, 6.8]) {
        const cx = a + (k + 0.5) * step, [x, z] = L.at(cx, kz);
        p.frame(x, ground(x, z) - 0.06, z, f, 1, cx);
        p.add(BOX, 0, 0.1, 0, step + 0.02, 0.2, 0.3, shade(K.honey, 0.92 + ((k * 7) % 5) * 0.03), STONE);
      }
      p.frame(st.x, 0, st.z, f);
      p.block((a + b) / 2, 5.5, (b - a) / 2, 1.2);
    }
    for (const [dx, dz, yw, v] of [[-5.4, 5.1, 1.2, 0.2], [-4.7, 5.8, 1.6, 0.8], [3.2, 5.2, -1.9, 0.3], [10.4, 5.7, 2.4, 0.7]]) {
      const [x, z] = L.at(dx, dz);
      duck(p, x, z, f + yw, { y: ground(x, z) + 0.02, v });
    }
    // Beyond the stream: lavender in rows, beehives in the meadow, and the trees round the back of the street.
    const R = rng(hash3(st.x | 0, st.z | 0, 33));
    for (const rz of [8.6, 9.55, 10.5]) for (let lx = -12; lx <= 5.01; lx += 0.62) {
      const [x, z] = L.at(lx + (R() - 0.5) * 0.08, rz);
      p.frame(x, ground(x, z), z, R() * TAU, 0.82 + R() * 0.22, lx);
      p.add(LUMP, 0, 0.18, 0, 0.6, 0.36, 0.6, C("#8d9c7c"), LEAF, 0.1);
      p.add(BALL, 0, 0.38, 0, 0.54, 0.26, 0.54, pick([C("#9b86c4"), C("#8c78b8"), C("#a592cc")], R()), WOOL, 0.15);
    }
    for (const [bx, bz] of [[8.6, 9.7], [9.8, 9.9], [11.0, 9.6]]) {
      const [x, z] = L.at(bx, bz);
      p.frame(x, ground(x, z), z, f + (R() - 0.5) * 0.3, 1, bx);
      for (const sx2 of [-0.22, 0.22]) for (const sz of [-0.22, 0.22]) p.add(BOX, sx2, 0.12, sz, 0.06, 0.24, 0.06, K.wood);
      [[0.36, 0.62], [0.62, 0.56], [0.86, 0.58]].forEach(([y, w2], k) => p.add(BOX, 0, y, 0, w2, 0.24, w2, k === 0 ? shade(K.white, 0.95) : K.white));
      p.add(BOX, 0, 0.27, 0.3, 0.22, 0.03, 0.04, K.dark);
      p.add(ROOF, 0, 1.0, 0, 0.78, 0.3, 0.78, K.white);
      p.solid(0, 0, 0.42);
    }
    {
      const [x, z] = L.at(10.6, -6.8), cu = C("#7a3e3a");
      p.frame(x, ground(x, z) - 0.06, z, 0.7, 1.25, 3);
      p.add(CONE, 0, 0, 0, 0.66, 2.6, 0.66, C("#8a8580"), MATTE, 1);
      p.seg(0, 1.3, 0, 0.7, 2.2, 0.1, 0.22, C("#8a8580"), MATTE, 1);
      p.seg(0, 1.2, 0, -0.6, 2.0, -0.2, 0.2, C("#8a8580"), MATTE, 1);
      crown(p, 2.8, 1.12, cu, 0.3, 6);
      p.add(BALL, -0.5, 2.2, 0.7, 1.0, 0.8, 1.0, shade(cu, 0.9), LEAF, 1);
      p.solid(0, 0, 0.45);
    }
    tree(p, { x: L.at(-11.6, -9.0)[0], z: L.at(-11.6, -9.0)[1], s: 1.1, yaw: 0.4, v: 0.55 });
    tree(p, { x: L.at(12.0, 8.6)[0], z: L.at(12.0, 8.6)[1], s: 1.15, yaw: 2.1, v: 0.2 });
    return h;
  },  camp(p, st, L, f) {
    // The Sands' one house is not built but cut: a treasury carved into the face of a red mesa, a Nabataean front of
    // columns and pediments with a round tholos on top, and on the tholos an hourglass whose sand runs up, not down,
    // in a thread of light to a star that hangs over the camp. Two smaller crow-stepped tombs either side are homes
    // now, their doors lit. A falaj comes out of the rock in a stone channel to a tiled pool under palms; a goat-hair
    // tent and its fire keep the other side, and lanterns are strung between them all.
    const R = rng(hash3(st.x | 0, st.z | 0, 71)), m = Math.sin(f) > 0 ? 1 : -1;
    const [hx, hz] = L.house, hy = ground(hx, hz), I = (ph = 0) => p.frame(hx, hy, hz, f, 1, ph);
    const S = (lx, lz) => L.at(m * lx, lz), H = (lx, lz) => S(lx, lz - 5.5);
    const c = Math.cos(f), sn = Math.sin(f), loc = (x, z) => { const dx = x - hx, dz = z - hz; return [m * (c * dx - sn * dz), sn * dx + c * dz]; };
    const rose = C("#d8957a"), roseHi = C("#e8ac8c"), cave = C("#1f1a1c"), teal = C("#58d6c4"), terra = C("#b4643f");
    const pool = [5.2, 8.5], ch0 = [4.3, -0.5], ch1 = [5.12, 6.25];
    // The mesa: strata of red and rose sandstone stepping back as they rise, a raised crest behind the treasury.
    I(0);
    const TH = [1.0, 0.9, 1.1, 0.85, 1.05, 1.0, 1.0, 0.9];
    let y0 = 0;
    for (let j = 0; j < TH.length; j++) {
      const hgt = TH[j], W = j < 6 ? 10.4 - 0.25 * j : 5.6 - (j - 6) * 0.8, base = j % 3 === 1 ? rose : pick(REDROCK, (j * 0.37) % 1);
      const cuts = [-W];
      for (let x = -W + 1.6 + R() * 1.0; x < W - 1.2; x += 1.6 + R() * 1.0) cuts.push(x);
      for (const e of [-3.7, 3.7]) if (Math.abs(e) < W - 0.3) cuts.push(e);
      cuts.push(W);
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k++) {
        const a = cuts[k], b = cuts[k + 1], mid = (a + b) / 2, w = b - a;
        if (w < 0.2) continue;
        const front = j >= 6 || Math.abs(mid) < 3.7 ? -1.35 : -0.7 - j * 0.12 + (R() - 0.5) * 0.18, back = -7.4 + R() * 0.2;
        p.add(BOX, mid, y0 + hgt / 2, (front + back) / 2, w + 0.02, hgt * (0.97 + R() * 0.05), front - back, shade(base, 0.9 + R() * 0.16), STONE, 0, 0, (R() - 0.5) * 0.03);
      }
      for (const e of [-1, 1]) p.add(LUMP, e * W, y0 + hgt / 2, -4.05, 0.55, hgt * 0.52, 3.3, shade(base, 0.94), STONE);
      y0 += hgt;
    }
    // The flat top of the crest, and boulders fallen at the foot.
    p.add(BOX, 0, y0 + 0.08, -4.5, 11.0, 0.16, 5.8, shade(REDROCK[1], 1.04), STONE);
    for (let k = 0; k < 14; k++) {
      const x = (R() < 0.5 ? -1 : 1) * (4.4 + R() * 6.0), z = -0.4 + R() * 0.7, r = 0.25 + R() * 0.45;
      p.add(LUMP, x, r * 0.6, z, r * 1.2, r * 0.8, r, pick(REDROCK, R()), STONE, 0, 0, R() * TAU);
    }
    for (let k = 0; k < 26; k++) {
      const x = (R() < 0.5 ? -1 : 1) * (4.2 + R() * 5.6), y = 0.6 + R() * 4.6, r = 0.08 + R() * 0.18;
      p.add(BALL, x, y, -0.62 - Math.floor(y) * 0.12 + 0.02, r * 1.3, r, 0.05, shade(REDROCK[2], 0.55), STONE);
    }
    p.block(5.65, -4.0, 4.9, 3.45);
    p.block(-5.65, -4.0, 4.9, 3.45);
    p.block(0, -5.7, 0.8, 1.75);
    // The treasury: a rose slab carved proud of the rock, a doorway into the dark.
    I(1);
    for (const e of [-1, 1]) p.add(BOX, e * 2.2, 2.65, -0.9, 2.9, 5.3, 0.6, rose, STONE);
    p.add(BOX, 0, 4.05, -0.9, 1.5, 2.5, 0.6, rose, STONE);
    p.add(BOX, 0, 6.5, -1.0, 7.3, 2.4, 0.6, rose, STONE);
    for (const e of [-1, 1]) p.add(BOX, e * 0.88, 1.5, -0.55, 0.2, 3.0, 0.15, roseHi, STONE);
    p.add(BOX, 0, 3.08, -0.52, 2.05, 0.2, 0.2, roseHi, STONE);
    p.add(ROOF, 0, 3.18, -0.55, 2.15, 0.42, 0.16, roseHi, STONE);
    // Four columns, an entablature set with gold rosettes that keep a little of the day, and the great pediment.
    for (const x of [-3.05, -1.35, 1.35, 3.05]) {
      p.add(BOX, x, 0.15, -0.3, 0.6, 0.3, 0.6, roseHi, STONE);
      p.add(CYL, x, 0.3, -0.3, 0.42, 3.45, 0.42, roseHi, STONE);
      p.add(TORUS, x, 3.72, -0.3, 0.5, 0.5, 0.3, roseHi, STONE, 0, 0, 0, HALF);
      p.add(BOX, x, 3.84, -0.3, 0.6, 0.18, 0.6, roseHi, STONE);
      p.solid(x, -0.3, 0.3);
    }
    p.add(BOX, 0, 4.2, -0.45, 7.6, 0.55, 0.7, rose, STONE);
    for (let x = -3.2; x <= 3.21; x += 0.8) p.add(BALL, x, 4.2, -0.08, 0.09, 0.09, 0.04, K.gold, GLOW, 0, 0.4);
    p.add(BOX, 0, 4.52, -0.45, 8.0, 0.1, 0.78, roseHi, STONE);
    p.add(ROOF, 0, 4.56, -0.55, 7.8, 0.78, 0.55, rose, STONE);
    // The upper storey: two half-pavilions and the tholos between them.
    p.add(BOX, 0, 5.45, -0.65, 7.4, 0.3, 0.6, roseHi, STONE);
    for (const e of [-1, 1]) {
      for (const x of [2.25, 3.25]) p.add(CYL, e * x, 5.6, -0.45, 0.28, 1.3, 0.28, roseHi, STONE);
      p.add(BOX, e * 2.75, 7.0, -0.5, 1.5, 0.28, 0.5, rose, STONE);
      p.add(ROOF, e * 2.75, 7.14, -0.55, 1.55, 0.38, 0.42, roseHi, STONE);
    }
    p.add(CYL, 0, 5.6, -0.75, 1.5, 1.45, 1.5, rose, STONE);
    for (let k = 0; k < 5; k++) { const a = -1.1 + k * 0.55; p.add(CYL, Math.sin(a) * 0.86, 5.6, -0.75 + Math.cos(a) * 0.86, 0.17, 1.45, 0.17, roseHi, STONE); }
    p.add(CYL, 0, 7.05, -0.75, 1.95, 0.2, 1.95, roseHi, STONE);
    p.add(CONE, 0, 7.25, -0.75, 1.85, 0.45, 1.85, rose, STONE);
    // The hourglass on the tholos: its sand gathers in the top bulb and keeps going, up a thread of light, to a star.
    I(2);
    const ux = 0, uz = -0.75, u0 = 7.7;
    p.add(CYL, ux, u0, uz, 0.42, 0.12, 0.42, K.gold, STONE);
    p.add(CONE, ux, u0 + 0.12, uz, 0.44, 0.36, 0.44, C("#f3e6c4"), GLASS);
    p.add(CONE, ux, u0 + 0.84, uz, 0.44, 0.36, 0.44, C("#f3e6c4"), GLASS, 0, 0, 0, PI);
    p.add(CONE, ux, u0 + 0.8, uz, 0.32, 0.22, 0.32, K.gold, GLOW, 0, 0.9, 0, PI);
    p.add(CYL, ux, u0 + 0.84, uz, 0.42, 0.06, 0.42, K.gold, STONE);
    for (let k = 0; k < 3; k++) { const a = k * 2.09; p.seg(ux + Math.sin(a) * 0.22, u0 + 0.12, uz + Math.cos(a) * 0.22, ux + Math.sin(a) * 0.22, u0 + 0.84, uz + Math.cos(a) * 0.22, 0.025, K.gold); }
    const top = 12.9;
    let px = ux, py = u0 + 0.9, pz = uz;
    for (let k = 1; k <= 14; k++) {
      const t = k / 14, nx = ux + Math.sin(t * 5.1) * 0.16 * t, ny = u0 + 0.9 + (top - u0 - 1.1) * t, nz = uz + Math.cos(t * 4.3) * 0.1 * t;
      p.seg(px, py, pz, nx, ny, nz, 0.022, K.bulb, GLOW, 0.05);
      if (k % 2) p.add(BALL, nx + (R() - 0.5) * 0.12, ny - 0.1, nz, 0.035, 0.035, 0.035, K.gold, GLOW, 0.05, 1);
      px = nx; py = ny; pz = nz;
    }
    p.add(BALL, px, top + 0.2, pz, 0.2, 0.2, 0.2, K.bulb, GLOW, 0.05, 1);
    for (let k = 0; k < 6; k++) {
      const a = k * (TAU / 6);
      p.add(CONE, px + Math.sin(a) * 0.12, top + 0.2 + Math.cos(a) * 0.12, pz, 0.14, 0.42, 0.06, K.gold, GLOW, 0.05, 0.9, 0, 0, -a);
    }
    p.glow(px, top + 0.2, pz, 3.2, K.warm, 0.85);
    p.glow(ux, u0 + 0.5, uz, 1.6, K.warm, 0.6);
    // Behind the door, a short passage of dark rock, a lantern, and at its end a blue-green light: the river.
    I(3);
    for (const e of [-1, 1]) p.add(BOX, e * 0.875, 1.4, -2.3, 0.25, 2.8, 3.4, cave, STONE);
    p.add(BOX, 0, 2.92, -2.3, 1.75, 0.25, 3.4, cave, STONE);
    p.add(BOX, 0, 0.01, -2.3, 1.5, 0.02, 3.4, C("#d9b98a"));
    p.add(BOX, 0, 1.4, -4.0, 1.5, 2.8, 0.2, C("#16403e"), STONE);
    p.add(BOX, 0, 1.05, -3.89, 0.9, 2.0, 0.02, teal, GLOW, 0, 0.7);
    p.glow(0, 1.2, -3.4, 2.4, teal, 0.6);
    brassLantern(p, 0, 2.78, -2.0, 0.8, LANTERN_GLASS[2], 0.05);
    p.room(0, -2.25, 0.8, 1.6, 0);
    p.lamp(0, 1.0, 6, 0.7);
    // Jars of water and of dates either side of the door.
    for (const [x, z, sc] of [[-2.05, 0.35, 1], [-2.45, 0.6, 0.75], [2.1, 0.4, 0.9]]) {
      p.add(BALL, x, 0.3 * sc, z, 0.24 * sc, 0.3 * sc, 0.24 * sc, terra);
      p.add(CYL, x, 0.55 * sc, z, 0.16 * sc, 0.14 * sc, 0.16 * sc, shade(terra, 0.9));
      p.solid(x, z, 0.26 * sc);
    }
    // Two smaller tombs cut in the rock either side, crow-stepped, homes now, their doors lit.
    I(4);
    for (const e of [-1, 1]) {
      const x = e * 7.2;
      p.add(BOX, x, 1.75, -0.58, 2.3, 3.5, 0.25, roseHi, STONE);
      p.add(BOX, x, 0.8, -0.44, 0.85, 1.6, 0.04, K.warm, GLOW, 0, 0.55);
      for (const s2 of [-1, 1]) p.add(BOX, x + s2 * 0.6, 1.15, -0.42, 0.16, 2.3, 0.1, rose, STONE);
      p.add(BOX, x, 2.38, -0.42, 1.5, 0.16, 0.12, rose, STONE);
      for (const s2 of [-1, 1]) for (let k = 0; k < 4; k++) p.add(BOX, x + s2 * (0.95 - k * 0.2), 3.58 + k * 0.17, -0.55, 0.3, 0.17, 0.3, roseHi, STONE);
      p.glow(x, 0.9, -0.2, 1.8, K.warm, 0.5);
      brassLantern(p, x + 0.75, 2.2, -0.25, 0.6, LANTERN_GLASS[e > 0 ? 4 : 1], 0.05);
    }
    // A rope ladder from the shoulder of the mesa, where somebody has laid a rug and set up a telescope.
    I(5);
    const sh = 5.92;
    for (const x of [6.25, 6.75]) p.seg(x, sh, -0.62, x, 0.05, -0.5, 0.03, K.rope, MATTE, 0.06);
    for (let y = 0.35; y < sh; y += 0.36) p.add(BOX, 6.5, y, -0.56, 0.55, 0.04, 0.06, K.plank, MATTE, 0.06);
    kilim(p, 7.4, -3.4, 0.3, 1.7, 1.2, 0.41, sh + 0.02);
    for (const [x, z, a] of [[6.9, -2.7, 0.4], [7.9, -2.9, -0.3]]) cushion(p, x, z, a, (x * 0.13) % 1, sh + 0.12);
    p.push(7.6, sh, -3.9, -0.3);
    for (let k = 0; k < 3; k++) { const a = k * 2.09; p.seg(0, 0.9, 0, Math.sin(a) * 0.32, 0.02, Math.cos(a) * 0.32, 0.03, K.oak); }
    p.add(CYL, 0, 1.0, 0, 0.12, 0.9, 0.12, K.brass, STONE, 0, 0, 0, -0.8);
    p.pop();
    // A wind tower on the other shoulder, lime-washed, slotted to catch the breeze and send it down into the rock.
    p.push(-7.4, sh, -3.6, 0);
    p.add(BOX, 0, 0.95, 0, 1.1, 1.9, 1.1, C("#efe3c8"));
    for (const a of [0, HALF, PI, -HALF]) for (const ox of [-0.25, 0, 0.25]) p.add(BOX, Math.sin(a) * 0.56 + Math.cos(a) * ox, 1.45, Math.cos(a) * 0.56 - Math.sin(a) * ox, 0.12, 0.7, 0.12, K.dark, MATTE, 0, 0, a);
    for (const a of [0, HALF, PI, -HALF]) for (const ox of [-0.36, 0, 0.36]) p.add(ROOF, Math.sin(a) * 0.5 + Math.cos(a) * ox, 1.9, Math.cos(a) * 0.5 - Math.sin(a) * ox, 0.3, 0.24, 0.12, C("#efe3c8"), MATTE, 0, 0, a);
    p.pop();
    // The falaj: water out of a low arch at the foot of the rock, down a stone channel, under slabs, into the pool.
    I(6);
    p.add(BOX, m * ch0[0], 0.35, -0.6, 0.9, 0.7, 0.12, roseHi, STONE);
    p.add(BOX, m * ch0[0], 0.22, -0.53, 0.42, 0.42, 0.04, cave);
    p.add(BOX, m * ch0[0], 0.06, -0.52, 0.34, 0.06, 0.04, C("#3fb6b0"), GLOW, 0, 0.3);
    {
      const ax = m * ch0[0], az = ch0[1], bx = m * ch1[0], bz = ch1[1], len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
      p.push((ax + bx) / 2, 0, (az + bz) / 2, yaw);
      for (const e of [-1, 1]) p.add(BOX, e * 0.24, 0.07, 0, 0.12, 0.14, len, shade(K.sandstone, 0.95), STONE);
      p.add(BOX, 0, 0.04, 0, 0.36, 0.04, len, C("#3fb6b0"), GLOW, 0, 0.25);
      for (let z = -len / 2 + 0.9; z < len / 2 - 0.5; z += 1.5) p.add(BOX, 0, 0.15, z, 0.66, 0.06, 0.42, shade(K.sandstone, 0.88), STONE);
      p.pop();
    }
    // The pool: a sandstone rim set with a ring of zellige, turquoise water, lotus, koi that glow, a brass fountain.
    const [qx, qz] = [m * pool[0], pool[1]], ZEL = ["#2f5fa8", "#3fb6b0", "#f3ead6", "#3d7a4f"].map(C);
    p.add(CYL, qx, -0.08, qz, 4.6, 0.3, 4.6, K.sandstone, STONE);
    p.add(CYL, qx, -0.04, qz, 4.15, 0.27, 4.15, C("#3fb6b0"), GLOW, 0, 0.25);
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * TAU;
      p.add(BOX, qx + Math.sin(a) * 2.19, 0.222, qz + Math.cos(a) * 2.19, 0.42, 0.012, 0.16, ZEL[k % 4], MATTE, 0, 0, a);
    }
    for (let k = 0; k < 7; k++) {
      const a = R() * TAU, d = 0.9 + R() * 0.9, x = qx + Math.sin(a) * d, z = qz + Math.cos(a) * d;
      p.add(CYL, x, 0.232, z, 0.42, 0.015, 0.42, C("#4f7f3a"));
      if (k % 2 === 0) for (let q = 0; q < 5; q++) p.add(CONE, x, 0.24, z, 0.08, 0.14, 0.05, C("#f2b8c6"), MATTE, 0, 0, (q / 5) * TAU, 0.5);
    }
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + R() * 0.4, d = 0.7 + R() * 1.1;
      p.add(BALL, qx + Math.sin(a) * d, 0.235, qz + Math.cos(a) * d, 0.2, 0.03, 0.07, k % 2 ? K.ember : K.bulb, GLOW, 0, 0.8, a + HALF);
    }
    p.add(CYL, qx, 0.2, qz, 0.14, 0.75, 0.14, K.brass, STONE);
    p.add(CYL, qx, 0.92, qz, 0.8, 0.08, 0.8, K.brass, STONE);
    p.add(BALL, qx, 1.05, qz, 0.18, 0.12, 0.18, K.brass, STONE);
    p.seg(qx, 1.1, qz, qx, 1.55, qz, 0.05, C("#bff3ea"), GLOW, 0.02);
    p.add(BALL, qx, 1.55, qz, 0.1, 0.07, 0.1, C("#bff3ea"), GLOW, 0.02, 0.6);
    p.glow(qx, 0.6, qz, 3.6, C("#5fd0c0"), 0.45);
    p.solid(qx, qz, 2.35);
    p.lamp(qx, qz, 5, 0.5);
    // A falcon's perch for the falconer, a padded T on a post.
    p.push(m * 7.9, 0, 2.7, 0);
    p.seg(0, 0, 0, 0, 1.25, 0, 0.07, K.oak);
    p.add(BOX, 0, 1.28, 0, 0.5, 0.07, 0.09, KILIM[0]);
    p.pop();
    p.solid(m * 7.9, 2.7, 0.15);
    // Palms round the pool and behind the tent.
    for (const [x, z, v] of [[9.4, -3.6, 0.13], [8.2, 5.0, 0.42], [6.6, 6.4, 0.71], [10.4, 2.6, 0.27], [-12.2, -2.6, 0.58], [-11.6, -5.0, 0.86]]) {
      const [wx, wz] = S(x, z);
      palm(p, { x: wx, z: wz, yaw: v * 6.28, s: 0.9 + v * 0.25, v, lean: 0.1 + v * 0.1 });
    }
    // The majlis: the goat-hair tent and its fire, where the coffee is.
    { const [x, z] = S(-7.6, 0.6); tent(p, { x, z, yaw: f, v: 0.37 }); }
    { const [x, z] = S(-7.2, 6.4); hearth(p, { x, z, yaw: f, v: 0.53 }); }
    // Lanterns strung on catenaries from the treasury's corners to two poles, and on to the tent.
    const poleA = S(-3.2, -1.6), poleB = S(4.6, -3.4), cornA = H(-3.4, -0.5), cornB = H(3.4, -0.5), tentC = S(-3.9, 2.65);
    for (const q of [poleA, poleB]) {
      p.frame(q[0], ground(q[0], q[1]), q[1], f, 1, q[0]);
      p.seg(0, 0, 0, 0, 3.35, 0, 0.09, K.trunk);
      p.add(BALL, 0, 3.4, 0, 0.08, 0.08, 0.08, K.brass);
      p.solid(0, 0, 0.14);
    }
    const string = (a, b, ya, yb, n, v) => {
      const g = ground(a[0], a[1]), dx = b[0] - a[0], dz = b[1] - a[1], sag = 0.25 + Math.hypot(dx, dz) * 0.05;
      const yb2 = yb + ground(b[0], b[1]) - g;
      p.frame(a[0], g, a[1], 0, 1, v * 9);
      let lx = 0, ly = ya, lz = 0;
      for (let k = 1; k <= n * 2; k++) {
        const t = k / (n * 2), x = dx * t, z = dz * t, y = ya + (yb2 - ya) * t - sag * 4 * t * (1 - t);
        p.seg(lx, ly, lz, x, y, z, 0.012, K.dark, MATTE, 0.1);
        if (k % 2 && k < n * 2) brassLantern(p, x, y, z, 0.62, pick(LANTERN_GLASS, (v + k * 0.23) % 1), 0.3);
        lx = x; ly = y; lz = z;
      }
    };
    string(cornA, poleA, 3.9, 3.3, 3, 0.1);
    string(cornB, poleB, 3.9, 3.3, 3, 0.3);
    string(poleA, poleB, 3.3, 3.3, 4, 0.5);
    string(poleA, tentC, 3.3, 1.75, 3, 0.7);
    const keep = (x, z) => {
      const [lx, lz] = loc(x, z);
      if (Math.abs(lx) < 11 && lz < -0.2) return false;
      if (Math.hypot(lx - pool[0], lz - pool[1]) < 2.8) return false;
      const vx = ch1[0] - ch0[0], vz = ch1[1] - ch0[1], t = Math.min(Math.max(((lx - ch0[0]) * vx + (lz - ch0[1]) * vz) / (vx * vx + vz * vz), 0), 1);
      return Math.hypot(lx - ch0[0] - vx * t, lz - ch0[1] - vz * t) > 0.5;
    };
    return { door: S(0, -5.1), keep };
  },
};

function station(p, it) {
  const st = it.st, L = stationLayout(st), f = L.face, seed = hash3(st.x | 0, st.z | 0, 21);
  // The observatory's headland is open to the wind; every other yard has an edge of its own.
  if (EDGE[st.id]) EDGE[st.id](p, st, L, seed);
  const [jx, jz] = st.junction, out = [];
  let [x, z] = L.gate;
  const dd = Math.hypot(jx - x, jz - z), ux = (jx - x) / dd, uz = (jz - z) / dd;
  for (let k = 0; k < 40 && laneDist(x, z) > LANE_HALF + 0.3; k++) { out.push([x, z]); x += ux * 0.74; z += uz * 0.74; }
  if (out.length > 1) flags(p, out, seed & 1023);
  const n0 = p.rooms.length, b = BUILD[st.id](p, st, L, f);
  // Each of the house's own rooms is a way in to the much larger one behind its door (indoors.js).
  for (let k = n0; k < p.rooms.length; k++) if (!p.rooms[k].open) p.rooms[k].st = st.id;
  st.door = b.door;
  for (const [k, sx, sz, sy] of L.seats) SEATS[k](p, sx, sz, sy);
  // A stone lantern either side of the gate, lit at dusk like the rest of the glen.
  const [gx0, gz0] = L.gate;
  for (const s of [-1, 1]) {
    const lx = gx0 + ux * 0.9 + uz * s * 1.35, lz = gz0 + uz * 0.9 - ux * s * 1.35;
    if (laneDist(lx, lz) > LANE_HALF + 0.6) ishidoro(p, lx, lz, Math.atan2(ux, uz), 0.9);
  }
  if (b.paved) return;
  const gx = st.x + Math.sin(st.yaw) * (L.gateR - 0.6), gz = st.z + Math.cos(st.yaw) * (L.gateR - 0.6);
  const [dx, dz] = b.door, cx = dx + Math.sin(f) * 3.5, cz = dz + Math.cos(f) * 3.5, pts = [];
  for (let k = 0; k <= 24; k++) {
    const t = k / 24, a = (1 - t) * (1 - t), m = 2 * t * (1 - t), c = t * t;
    pts.push([a * gx + m * cx + c * dx, a * gz + m * cz + c * dz]);
  }
  flags(p, pts, (seed >> 10) & 1023, b.keep);
}

// ---- Suff's study ---------------------------------------------------------------
// Where things stand at the study, shared by the building and the couriers. Local +z looks at the crossroads. The
// door is right of centre, the in and out trays stand just inside it, and a flagged path runs out to the lane.
const SD = { hw: 2.8, hd: 2.1, dx: 0.9, e: 2.31 };
export function studyLayout(st) {
  if (st.layout) return st.layout;
  const c = Math.cos(st.yaw), s = Math.sin(st.yaw), at = (lx, lz) => [st.x + c * lx + s * lz, st.z - s * lx + c * lz];
  const path = [];
  let [x, z] = at(SD.dx, SD.e + 1.75);
  for (let k = 0; k < 60 && laneDist(x, z) > LANE_HALF + 0.3; k++) { path.push([x, z]); x += s * 0.74; z += c * 0.74; }
  const L = {
    at, path, gate: [x, z], yaw: st.yaw,
    // The courier props the bike by the wall, then waits at the porch with his back to it.
    park: [...at(SD.dx + 2.1, SD.e + 0.75), st.yaw + HALF], wait: [...at(SD.dx + 0.75, SD.e + 1.45), st.yaw],
    // The visitor stops beside the step, not on it, so the path stays clear for the bikes.
    stand: at(SD.dx - 1.1, SD.e + 1.0),
    trayIn: at(1.85, 1.35), trayOut: at(2.27, 1.35), desk: at(-0.7, -0.75), inside: at(0.2, 0.4),
  };
  st.layout = L;
  return L;
}
function study(p, it) {
  const st = it.st, yaw = st.yaw, L = studyLayout(st), seed = hash3(st.x | 0, st.z | 0, 33);
  const h = lakeland(p, st.x, st.z, yaw, {
    hw: SD.hw, hd: SD.hd, dx: SD.dx, front: [[-1.3, 1.1, 0.9, 1.95]], back: [[-0.7, 1.2, 1.15, 1.95]], side: [[0, 0.9, 0.9, 1.95]],
    walls: C("#8f8c84"), roof: C("#4f575c"), door: K.red, inner: C("#f1ece0"), floor: "flag", ivy: false, northLight: false,
  });
  st.floor = h.y;
  const I = (ph = 0) => p.frame(st.x, h.y, st.z, yaw, 1, ph), gone = Math.sin(yaw) > 0 ? -1 : 1, keep = -gone, ix = SD.hw - 0.21, iz = SD.hd - 0.21;
  // A worn rug under the desk, his chair pushed back from it, and the pen left lying on the blotter.
  I(1);
  p.add(BOX, -0.7, 0.024, -0.95, 2.1, 0.012, 1.55, shade(K.oxblood, 1.15));
  p.add(BOX, -0.7, 0.026, -0.95, 1.9, 0.012, 1.35, K.oxblood);
  desk(p, ...L.desk, yaw);
  chair(p, ...L.at(-0.5, -1.45), yaw - 0.35);
  I(2);
  p.add(CYL, -0.58, 0.955, -0.72, 0.022, 0.16, 0.022, K.ink, MATTE, 0, 0, 0.6, HALF);
  p.add(BOX, -0.95, 0.94, -0.78, 0.21, 0.004, 0.29, K.paper, MATTE, 0, 0, 0.1, -0.16);
  // The post table inside the door: a wire tray for what comes in, another for what goes back out with his say-so.
  table(p, ...L.at(2.06, 1.35), yaw, 0.84, 0.5, K.plank, 0.8);
  I(3);
  for (const tx of [1.85, 2.27]) {
    p.add(BOX, tx, 0.86, 1.35, 0.36, 0.012, 0.28, K.iron);
    for (const s of [-1, 1]) {
      p.add(BOX, tx + s * 0.18, 0.9, 1.35, 0.012, 0.08, 0.28, K.iron);
      p.add(BOX, tx, 0.9, 1.35 + s * 0.14, 0.36, 0.08, 0.012, K.iron);
    }
  }
  p.add(BOX, 1.85, 0.945, 1.51, 0.1, 0.03, 0.006, K.paper);
  p.add(BOX, 2.27, 0.945, 1.51, 0.1, 0.03, 0.006, K.cream);
  // His books along the wall that stays.
  bookcase(p, ...L.at(keep * (ix - 0.19), -0.6), yaw - keep * HALF, 2.0, 1.85, seed);
  // The glen pinned up over the desk: a pin in every house, and a thread from each back to here.
  I(4);
  const bx = 1.05, by = 1.5, bz = -iz + 0.02, bw = 1.2, bh = 0.8;
  p.add(BOX, bx, by, bz, bw + 0.14, bh + 0.14, 0.03, C("#a7825a"));
  p.add(BOX, bx, by, bz + 0.02, bw, bh, 0.008, K.paper);
  const pts = [...STATIONS, st];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
  const sc = Math.min((bw - 0.16) / (x1 - x0), (bh - 0.14) / (z1 - z0)), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  const pin = q => [bx - (q.x - mx) * sc, by - (q.z - mz) * sc, bz + 0.03];
  const home = pin(st), thread = C("#b5443a");
  for (const q of STATIONS) {
    const [px, py, pz] = pin(q);
    p.seg(px, py, pz, home[0], home[1], home[2], 0.004, thread);
    p.add(BALL, px, py, pz + 0.008, 0.024, 0.024, 0.024, K.red);
  }
  p.add(BALL, home[0], home[1], home[2] + 0.01, 0.034, 0.034, 0.034, K.brass);
  // A peg rail by the window: his cap is here, so he can't have gone far.
  p.add(BOX, -2.0, 1.62, -iz + 0.03, 0.8, 0.07, 0.03, K.oak);
  for (const px of [-2.25, -1.95, -1.65]) p.seg(px, 1.62, -iz + 0.04, px, 1.66, -iz + 0.14, 0.025, K.oak);
  p.push(-1.95, 1.62, -iz + 0.12, 0, 0.5);
  hat(p, "flat", C("#6b5a44"));
  p.pop();
  p.lamp(-0.7, -0.4, 4.2, 0.5);
  // Outside: a bench under the window, a brass plate by the door, a lamp and a pillar box down the path.
  bench(p, ...L.at(-1.3, SD.e + 0.42), yaw);
  I(5);
  p.add(BOX, SD.dx + 1.35, 1.55, SD.e + 0.012, 0.52, 0.17, 0.02, K.brass);
  letters(p, "STUDY", SD.dx + 1.35, 1.55, SD.e + 0.026, 0.022, K.ink);
  lampPost(p, ...L.at(SD.dx - 1.45, SD.e + 2.1));
  if (L.path.length > 1) flags(p, L.path, seed & 1023);
  const g = L.path[Math.max(L.path.length - 3, 0)] ?? L.gate, c = Math.cos(yaw), s = Math.sin(yaw);
  pillarBox(p, g[0] + c * 1.3, g[1] - s * 1.3, yaw);
}

// ---- people ---------------------------------------------------------------------
// Two bones from a toward t; the middle joint bends toward `hint`.
const JNT = [0, 0, 0];
function ik(ax, ay, az, tx, ty, tz, l1, l2, hx, hy, hz) {
  let dx = tx - ax, dy = ty - ay, dz = tz - az;
  const d = Math.hypot(dx, dy, dz) || 1e-6;
  dx /= d; dy /= d; dz /= d;
  const r = Math.min(d, l1 + l2), a = (l1 * l1 - l2 * l2 + r * r) / (2 * r), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const k = hx * dx + hy * dy + hz * dz;
  const px = hx - dx * k, py = hy - dy * k, pz = hz - dz * k, n = Math.hypot(px, py, pz) || 1;
  JNT[0] = ax + dx * a + (px / n) * h; JNT[1] = ay + dy * a + (py / n) * h; JNT[2] = az + dz * a + (pz / n) * h;
  return JNT;
}
function limb(p, ax, ay, az, tx, ty, tz, l1, l2, hx, hy, hz, d, col, mat = MATTE, d2 = d, col2 = col) {
  const [jx, jy, jz] = ik(ax, ay, az, tx, ty, tz, l1, l2, hx, hy, hz);
  p.seg(ax, ay, az, jx, jy, jz, d, col, mat);
  p.add(BALL, jx, jy, jz, d / 2, d / 2, d / 2, col, mat);
  p.seg(jx, jy, jz, tx, ty, tz, d2, col2, col2 === col ? mat : MATTE);
}
function hat(p, kind, c) {
  if (kind === "cap") {
    p.add(CYL, 0, 0.14, 0, 0.58, 0.16, 0.58, c);
    p.add(BALL, 0, 0.3, 0, 0.29, 0.06, 0.29, c);
    p.add(BOX, 0, 0.15, 0.3, 0.34, 0.03, 0.2, shade(c, 0.8));
  } else if (kind === "flat") {
    p.add(BALL, 0, 0.2, 0.03, 0.31, 0.12, 0.34, c, WOOL);
    p.add(BOX, 0, 0.17, 0.29, 0.3, 0.03, 0.14, shade(c, 0.9), WOOL);
  } else if (kind === "bucket") {
    p.add(CYL, 0, 0.13, 0, 0.54, 0.2, 0.54, c);
    p.add(CYL, 0, 0.12, 0, 0.8, 0.025, 0.8, shade(c, 0.92));
    p.add(BALL, 0, 0.33, 0, 0.27, 0.05, 0.27, c);
  } else if (kind === "beanie") {
    p.add(BALL, 0, 0.1, -0.01, 0.3, 0.22, 0.3, c, WOOL);
    p.add(TORUS, 0, 0.08, 0, 0.6, 0.6, 0.8, shade(c, 0.82), WOOL, 0, 0, 0, HALF);
    p.add(BALL, 0, 0.36, 0, 0.085, 0.085, 0.085, shade(c, 1.35), WOOL);
  } else if (kind === "hood") {
    p.add(BALL, 0, 0.05, -0.08, 0.31, 0.3, 0.31, c);
  } else if (kind === "wrap") {
    // A desert head-wrap, wound round and its loose end left down the back of the neck.
    p.add(BALL, 0, 0.1, -0.02, 0.31, 0.24, 0.31, c);
    p.add(TORUS, 0, 0.1, 0, 0.6, 0.6, 1.1, shade(c, 0.86), MATTE, 0, 0, 0, HALF);
    p.add(BOX, 0.07, -0.13, -0.27, 0.19, 0.38, 0.04, c, MATTE, 0, 0, 0.12, -0.22);
  } else if (kind === "straw") {
    // A wide sugegasa of woven straw, its crown a shallow cone.
    p.add(CONE, 0, 0.12, 0, 1.0, 0.3, 1.0, c);
    p.add(CYL, 0, 0.13, 0, 0.58, 0.05, 0.58, shade(c, 0.82));
  }
}

const strHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// What an agent wears and does comes from its house's content entry (look + style).
export function lookOf(agent) {
  const l = agent.look ?? {}, s = agent.style ?? {}, hex = v => (v ? C(v) : null);
  return {
    jumper: C(l.jumper ?? "#c8553d"), trousers: C(l.trousers ?? "#4a4a52"), hair: C(l.hair ?? "#5a3d2b"), skin: C(l.skin ?? "#e8b48f"),
    hatCol: hex(l.hat), hat: s.hat ?? null, shoe: C("#3a2e26"), knit: !l.robe, robe: !!l.robe, instr: s.instr ?? null, work: s.work ?? "stand",
    book: hex(s.book), apron: hex(s.apron), satchel: hex(s.satchel), kettle: agent.station === "curio",
    phase: (strHash(agent.id ?? "") % 1000) / 100,
  };
}
// The visitor: a yellow raincoat, a hood and green wellies.
export const PLAYER = {
  jumper: C("#f2c230"), trousers: C("#2d3550"), hair: C("#5a3d2b"), skin: C("#e8b48f"), shoe: C("#3f6a3a"), welly: C("#3f6a3a"),
  hat: "hood", hatCol: C("#f2c230"), coat: true, knit: false, phase: 4.2,
};

const FOOT = [0, 0, 0, 0, 0, 0], HAND = [0, 0, 0, 0, 0, 0], KNEE = [0, 0.1, 1];
const SPEAK = [[0.36, 1.05, 0.3], [0.3, 1.3, 0.38], [0.42, 1.2, 0.2]];
const ROD = C("#c9b37a"), KITES = ["#c8382e", "#f2cc3a", "#3f6e9e", "#7fa89a", "#d97aa0"].map(C), BUBBLES = ["#bfe3f5", "#f2c9e4", "#d3efc0", "#f6e3a8"].map(C);
const set6 = (a, x0, y0, z0, x1, y1, z1) => { a[0] = x0; a[1] = y0; a[2] = z0; a[3] = x1; a[4] = y1; a[5] = z1; };
// A person's stride, walking then running: the share of it each foot spends planted, and how far a foot reaches
// either side of the hip. The legs are short, so a stride is about a metre walking and two running.
const BETA = [0.55, 0.32], SWEEP = [0.3, 0.36];
// Metres of ground covered per stride (one step with each foot) at a given run blend, so feet never skate.
export function walkStride(run = 0) {
  return (2 * (SWEEP[0] + (SWEEP[1] - SWEEP[0]) * run)) / (BETA[0] + (BETA[1] - BETA[0]) * run);
}
const sstep = (a, b, x) => { const u = Math.min(Math.max((x - a) / (b - a), 0), 1); return u * u * (3 - 2 * u); };
const JUGGLE = ["#c8382e", "#f2cc3a", "#3f6e9e"].map(C), FALCON = C("#7a5a40"), BREAST = C("#eadfc8"), LENSES = C("#8fb3c9");
const OUD = C("#9a5a30"), TRAY = C("#c9a24a"), GLASS_TEA = C("#b5562a"), DATES = C("#5a2e1e"), PEBBLE = C("#8a8780");
// The falcon's fist, and where the bird is over a long cycle: out from the fist and up into two wide circles, then back
// down to it to rest a while. The fourth number is how far into the flight it is (0 on the fist).
const FIST = [-0.42, 1.25, 0.42], FAL = [0, 0, 0, 0], FAL2 = [0, 0, 0, 0];
function falconAt(t, ph, out) {
  const c = (t * 0.045 + ph) % 1, f = c / 0.72, fly = c < 0.72 ? sstep(0, 0.1, f) * (1 - sstep(0.88, 1, f)) : 0;
  const a = f * TAU * 2 + ph * 3, R = 5.5, H = 4.6 + 0.8 * Math.sin(a * 1.5);
  out[0] = FIST[0] + (R * Math.sin(a) - FIST[0]) * fly;
  out[1] = FIST[1] + 0.1 + (H - FIST[1]) * fly;
  out[2] = FIST[2] + (3 + R * Math.cos(a) - FIST[2]) * fly;
  out[3] = c < 0.72 ? fly : 0;
  return out;
}
// A cairn of five stones in the frame, the top one `lift` above where it rests and turned by `spin`; `held` leaves it out.
const CAIRN = [[0.08, 0.2, 0.1, 0.18], [0.24, 0.16, 0.08, 0.15], [0.38, 0.13, 0.065, 0.12], [0.5, 0.1, 0.055, 0.09], [0.6, 0.08, 0.05, 0.07]];
export function cairnStack(p, lx, lz, seed = 0, lift = 0, spin = 0, held = false) {
  CAIRN.forEach(([y, rx, ry, rz], i) => {
    if (held && i === 4) return;
    const top = i === 4, c = shade(i % 2 ? K.rock : PEBBLE, 0.92 + 0.12 * (((seed * 7 + i * 3) % 5) / 5));
    p.add(LUMP, lx, y + (top ? lift : 0), lz, rx, ry, rz, c, STONE, 0, 0, (seed + i * 1.7) % TAU + (top ? spin : 0));
  });
  for (let k = 0; k < 3; k++) p.add(LUMP, lx + 0.4 * Math.cos(seed + k * 2.1), 0.03, lz + 0.3 * Math.sin(seed + k * 2.1), 0.06, 0.035, 0.05, PEBBLE, STONE);
  return p;
}
// A person facing local +z with their feet at the frame origin. A vehicle seats them through `o.rig`.
export function person(p, x, y, z, yaw, look, o = {}) {
  const L = look, t = o.t ?? 0, ph = L.phase ?? 0, br = Math.sin(t * 1.9 + ph);
  if (o.frame !== false) p.frame(x, y, z, yaw, 1, ph);
  let hy = 0.68 + br * 0.005, hz = 0, lean = 0.04, nod = o.nod ?? 0, turn = o.headYaw ?? 0, prop = null, pz = 0, q = 0;
  KNEE[0] = 0; KNEE[1] = 0.1; KNEE[2] = 1;
  set6(FOOT, 0.12, 0.12, 0.02, -0.12, 0.12, 0.02);
  set6(HAND, 0.34, hy + 0.06, 0.06 + br * 0.01, -0.34, hy + 0.06, 0.06 + br * 0.01);
  const pose = o.pose ?? "stand";
  if (o.rig) {
    const r = o.rig;
    hy = r.hy; hz = r.hz ?? 0; lean = r.lean ?? 0;
    for (let i = 0; i < 6; i++) { FOOT[i] = r.feet[i]; HAND[i] = r.hands[i]; }
    if (r.knee) { KNEE[0] = r.knee[0]; KNEE[1] = r.knee[1]; KNEE[2] = r.knee[2]; }
  } else if (pose === "walk") {
    // Each foot is planted for part of the stride and slides back under the body exactly as fast as the body goes on
    // (see `walkStride`), then lifts and swings through; running shortens the plant, bends the arms and leans in.
    const g = o.gait ?? t * 7, m = o.amp ?? 1, run = (o.run ?? 0) * m, gx = o.gx ?? 0, gz = o.gz ?? 0;
    const beta = BETA[0] + (BETA[1] - BETA[0]) * run, A = (SWEEP[0] + (SWEEP[1] - SWEEP[0]) * run) * m, lift = (0.1 + 0.14 * run) * m;
    const bob = m * Math.cos(2 * g - TAU * beta) * (0.025 - 0.07 * run);
    hy = 0.68 - m * (0.03 + 0.05 * run) - 0.5 * A * Math.abs(gz) + bob; hz = 0.03 * run;
    lean = 0.04 + 0.06 * m + 0.22 * run;
    for (let s = 0; s < 2; s++) {
      const u = (((g / TAU + s * 0.5) % 1) + 1) % 1, fx = (s ? -1 : 1) * (0.12 - 0.02 * run);
      let fz, fy = 0.12;
      if (u < beta) fz = A * (1 - (2 * u) / beta);
      else { const v = (u - beta) / (1 - beta); fz = A * (2 * v * v * (3 - 2 * v) - 1); fy += lift * Math.sin(PI * v); }
      FOOT[s * 3] = fx; FOOT[s * 3 + 1] = fy + gx * fx + gz * fz; FOOT[s * 3 + 2] = 0.02 + fz;
    }
    // Each arm swings with the opposite leg.
    for (let s = 0; s < 2; s++) {
      const fwd = A > 1e-4 ? -(FOOT[s * 3 + 2] - 0.02) / A : 0, sx = s ? -1 : 1;
      HAND[s * 3] = sx * (0.335 - 0.04 * run);
      HAND[s * 3 + 1] = hy + 0.06 + 0.04 * m + run * (0.22 + 0.08 * Math.max(0, fwd));
      HAND[s * 3 + 2] = 0.06 + 0.12 * run + fwd * m * (0.18 + 0.08 * run);
    }
  } else if (pose === "read") {
    const sw = Math.sin(t * 1.3 + ph) * 0.05;
    hy = 0.565; hz = -0.02; lean = 0.12; nod = 0.25; KNEE[1] = 0.6;
    set6(FOOT, 0.13, 0.275, 0.31 + sw, -0.13, 0.275, 0.31 - sw);
    set6(HAND, 0.13, hy + 0.3, 0.3, -0.13, hy + 0.3, 0.3);
    prop = "book";
  } else if (pose === "plane") {
    const k = Math.sin(t * 2.2 + ph);
    pz = 0.5 + 0.15 * k; lean = 0.33 + 0.06 * k; hz = 0.02; nod = 0.25;
    set6(FOOT, 0.14, 0.12, 0.12, -0.12, 0.12, -0.14);
    set6(HAND, 0.1, 1.03, pz - 0.06, -0.1, 1.03, pz + 0.04);
    prop = "plane";
  } else if (pose === "point") {
    const k = t * 0.7 + ph;
    lean = 0.4; hz = 0.05; nod = 0.35; turn = 0.15 * Math.sin(k);
    set6(HAND, 0.15 + 0.25 * Math.sin(k), 0.93, 0.62 + 0.08 * Math.cos(k * 1.3), -0.26, 0.9, 0.42);
  } else if (pose === "sort") {
    const u = 0.5 - 0.5 * Math.cos(((t * 0.45 + ph) % 1) * TAU);
    lean = 0.32; hz = 0.04; nod = 0.3; turn = -0.3 + u * 0.6;
    set6(HAND, -0.1 + 0.5 * u, 0.93 + 0.18 * u + 0.08 * Math.sin(PI * u), 0.6 + 0.04 * u, -0.35, 0.9, 0.42);
    prop = "letter";
  } else if (pose === "camera") {
    hy = 0.64; lean = 0.4; nod = 0.12; turn = 0.05 * Math.sin(t * 0.5);
    set6(FOOT, 0.15, 0.12, 0.05, -0.15, 0.12, -0.1);
    set6(HAND, 0.18, 1.3, 0.6, -0.18, 1.3, 0.6);
  } else if (pose === "crook") {
    turn = 0.5 * Math.sin(t * 0.23 + ph);
    HAND[3] = -0.3; HAND[4] = 1.02; HAND[5] = 0.23;
    prop = "crook";
  } else if (pose === "telescope") {
    pz = 0.12 * Math.sin(t * 0.31 + ph);
    hy = 0.64; lean = 0.55; nod = -0.1; turn = pz;
    set6(FOOT, 0.15, 0.12, 0.1, -0.15, 0.12, -0.12);
    set6(HAND, 0.13, 1.25, 0.73, -0.04, 1.23, 0.71);
    prop = "telescope";
  } else if (pose === "hammer") {
    const s = (t / 1.4 + ph) % 1, u = s < 0.7 ? s / 0.7 : s < 0.85 ? 1 - ((s - 0.7) / 0.15) ** 2 : 0;
    hy = 0.66; lean = 0.25; nod = 0.35;
    set6(FOOT, 0.16, 0.12, 0.1, -0.14, 0.12, -0.1);
    set6(HAND, 0.12 + 0.12 * u, 1.0 + 0.48 * u, 0.5 - 0.28 * u, -0.16, 0.95, 0.52);
    pz = -0.43 + 2.4 * u; q = ((s + 0.15) % 1) * 1.4;
    prop = "hammer";
  } else if (pose === "pour") {
    pz = 0.475 + 0.175 * Math.sin(t * 0.8 + ph);
    lean = 0.15; nod = 0.35;
    set6(HAND, 0.2, 1.24, 0.4, -0.1, 0.88, 0.42);
    prop = "pour";
  } else if (pose === "water") {
    pz = 0.65 + 0.12 * Math.sin(t * 0.9 + ph);
    lean = 0.2; nod = 0.45;
    set6(HAND, 0.32, 0.8, 0.38, -0.3, 0.72, 0.1);
    prop = "can";
  } else if (pose === "paint") {
    const k = t * 0.8 + ph;
    lean = 0.1; nod = 0.05; turn = 0.1 * Math.sin(k * 0.3);
    set6(FOOT, 0.14, 0.12, 0.05, -0.14, 0.12, -0.08);
    set6(HAND, 0.1 + 0.06 * Math.sin(k), 1.25 + 0.05 * Math.sin(1.7 * k), 0.5, -0.3, 1.0, 0.25);
    prop = "paint";
  } else if (pose === "chalk") {
    const k = t * 0.9 + ph, c = (t * 0.17 + ph) % 1, up = c > 0.78 ? Math.sin(((c - 0.78) / 0.22) * PI) : 0;
    lean = 0.08; nod = 0.12 - 0.3 * up;
    set6(HAND, 0.08 + 0.12 * Math.sin(k), 1.28 + 0.1 * Math.sin(1.3 * k), 0.46, -0.22, 1.02, 0.3);
    prop = "chalk";
  } else if (pose === "ledger") {
    const k = (t * 0.21 + ph) % 1, up = k > 0.82 ? Math.sin(((k - 0.82) / 0.18) * PI) : 0;
    lean = 0.12; nod = 0.4 - 0.55 * up;
    set6(HAND, 0.06 + 0.04 * Math.sin(t * 3.1 + ph), 1.1, 0.4, -0.14, 1.02, 0.34);
    prop = "ledger";
  } else if (pose === "speak") {
    const c = (t * 0.4 + ph) % 3, i = c | 0, f = c - i, e = f < 0.35 ? 0.5 - 0.5 * Math.cos((f / 0.35) * PI) : 1;
    const A = SPEAK[i], B = SPEAK[(i + 1) % 3];
    lean = 0.06; nod = -0.05; turn = 0.3 * Math.sin(t * 0.37 + ph);
    set6(HAND, A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e, A[2] + (B[2] - A[2]) * e, -0.14, 0.99, 0.42);
    prop = "notes";
  } else if (pose === "net") {
    pz = 0.7 * Math.sin(t * 0.9 + ph); q = Math.cos(t * 0.9 + ph);
    lean = 0.2; nod = 0.1; turn = pz * 0.5;
    const ce = Math.cos(0.35), dx = Math.sin(pz) * ce, dy = Math.sin(0.35), dz = Math.cos(pz) * ce;
    set6(HAND, 0.12 + 0.32 * dx, 0.95 + 0.32 * dy, 0.15 + 0.32 * dz, 0.12 + 0.05 * dx, 0.95 + 0.05 * dy, 0.15 + 0.05 * dz);
    prop = "net";
  } else if (pose === "sit" || pose === "fish" || pose === "sitread") {
    // Sat on the grass with the knees up: looking about, a rod over the water, or a book on the knees.
    const k = t * 0.19 + ph;
    hy = 0.17; hz = -0.04; lean = pose === "sitread" ? 0.3 : 0.12;
    nod = pose === "sitread" ? 0.45 : pose === "fish" ? 0.15 : 0.06 * Math.sin(k * 1.7);
    turn = pose === "sit" ? 0.55 * Math.sin(k) : 0.08 * Math.sin(k);
    KNEE[0] = 0.15; KNEE[1] = 1; KNEE[2] = 0.25;
    set6(FOOT, 0.14, 0.1, 0.46, -0.14, 0.1, 0.46);
    if (pose === "fish") { set6(HAND, 0.07, 0.6, 0.42, -0.05, 0.5, 0.26); prop = "rod"; }
    else if (pose === "sitread") { set6(HAND, 0.15, 0.53, 0.36, -0.15, 0.53, 0.36); prop = "lapbook"; }
    else set6(HAND, 0.16, 0.43, 0.24, -0.16, 0.43, 0.24);
  } else if (pose === "stargaze") {
    // Flat on the back with the knees up, hands folded, face to the sky.
    hy = 0.13; hz = 0.2; lean = -1.38; nod = 0.1; turn = 0.3 * Math.sin(t * 0.13 + ph);
    KNEE[0] = 0.1; KNEE[1] = 1; KNEE[2] = 0.2;
    set6(FOOT, 0.16, 0.1, 0.62, -0.12, 0.1, 0.56);
    set6(HAND, 0.1, 0.43, -0.1, -0.1, 0.43, -0.08);
  } else if (pose === "kite") {
    const k = t * 0.6 + ph;
    lean = -0.06; nod = -0.55; turn = 0.12 * Math.sin(k * 0.7);
    set6(FOOT, 0.14, 0.12, 0.1, -0.13, 0.12, -0.12);
    set6(HAND, 0.12 + 0.04 * Math.sin(k), 1.28 + 0.05 * Math.sin(k * 1.3), 0.36, -0.08, 1.2, 0.3);
    prop = "kite";
  } else if (pose === "bubbles") {
    const k = (t * 0.3 + ph) % 1, blow = k < 0.35 ? Math.sin((k / 0.35) * PI) : 0;
    lean = 0.02; nod = -0.1; turn = 0.15 * Math.sin(t * 0.4 + ph);
    set6(HAND, 0.1, 1.38 + 0.04 * blow, 0.36 - 0.03 * blow, -0.2, 1.0, 0.3);
    prop = "bubbles";
  } else if (pose === "music") {
    // Cross-legged with an instrument across the lap (a lute, unless it's a flute or a shamisen), swaying with the tune.
    const k = t * 0.5 + ph, strum = Math.sin(t * 5.2 + ph) * (0.5 + 0.5 * Math.sin(t * 0.7 + ph));
    hy = 0.17; hz = -0.04; lean = 0.12 + 0.05 * Math.sin(k); nod = 0.22; turn = 0.15 * Math.sin(k * 0.6);
    KNEE[0] = 0.9; KNEE[1] = 0.45; KNEE[2] = 0.5;
    set6(FOOT, -0.12, 0.07, 0.3, 0.12, 0.07, 0.34);
    if (L.instr === "flute") { lean = 0.2; nod = 0.04; turn = 0.1; set6(HAND, 0.3, 0.98 + 0.01 * strum, 0.36, 0.08, 0.99, 0.33); }
    else set6(HAND, 0.1 + 0.03 * strum, 0.5 + 0.025 * strum, 0.36, -0.36, 0.64, 0.34);
    prop = "music";
  } else if (pose === "falcon") {
    // A gloved fist held up for a falcon that circles high and wide most of the while, then glides home to it.
    const fly = falconAt(t, ph, FAL)[3];
    lean = 0.02; nod = -0.05 - 0.45 * fly; turn = Math.max(-1.1, Math.min(1.1, Math.atan2(FAL[0], FAL[2] + 0.5))) * fly;
    set6(FOOT, 0.14, 0.12, 0.06, -0.14, 0.12, -0.06);
    set6(HAND, 0.32, hy + 0.04, 0.1, FIST[0], FIST[1] - 0.03 * fly, FIST[2]);
    prop = "falcon";
  } else if (pose === "rake") {
    // Drawing a rake through a patch of pale gravel, one long stroke and then the next, in no hurry at all.
    const k = t * 0.45 + ph, sx = 0.55 * Math.sin(k), pull = 0.12 * Math.cos(k * 2);
    lean = 0.28; nod = 0.45; hz = -0.02; turn = sx * 0.25;
    set6(FOOT, 0.16, 0.12, 0.02, -0.14, 0.12, -0.12);
    const hx = sx, hz0 = 1.25 + pull, tx = 0.1, ty = 1.25, tz = 0.05, at = u => [hx + (tx - hx) * u, 0.04 + (ty - 0.04) * u, hz0 + (tz - hz0) * u];
    const a = at(0.7), b = at(0.9);
    set6(HAND, a[0], a[1], a[2], b[0], b[1], b[2]);
    pz = hx; q = hz0; prop = "rake";
  } else if (pose === "cairn") {
    // Crouched by a cairn of their own making, settling the top stone this way and that until it stays.
    const c = (t * 0.07 + ph) % 1, hold = c < 0.55 ? 1 : c < 0.62 ? 1 - (c - 0.55) / 0.07 : c > 0.92 ? (c - 0.92) / 0.08 : 0;
    const lift = c < 0.5 ? 0.07 + 0.04 * Math.sin(c * TAU * 3) : c < 0.58 ? 0.07 * (1 - (c - 0.5) / 0.08) : 0;
    hy = 0.34; hz = -0.12; lean = 0.42 - 0.22 * (1 - hold); nod = 0.5 - 0.15 * (1 - hold);
    KNEE[0] = 0.3; KNEE[1] = 0.5; KNEE[2] = 1;
    set6(FOOT, 0.17, 0.1, 0.12, -0.17, 0.1, 0.08);
    const ty = 0.6 + lift, mix = (r, v) => r + (v - r) * hold;
    set6(HAND, mix(0.22, 0.2), mix(0.44, ty), mix(0.36, 0.6), mix(-0.2, 0.04), mix(0.44, ty), mix(0.34, 0.6));
    pz = lift; q = c < 0.5 ? 0.5 * Math.sin(c * TAU * 2) : 0; prop = "cairn";
  } else if (pose === "tea") {
    // Cross-legged at a brass tray with a pot and two small glasses, one of them always poured for whoever comes by.
    const c = (t * 0.09 + ph) % 1, sip = c < 0.12 ? sstep(0, 0.12, c) : c < 0.3 ? 1 : c < 0.42 ? 1 - sstep(0.3, 0.42, c) : 0;
    hy = 0.17; hz = -0.06; lean = 0.08; nod = 0.25 - 0.4 * sip; turn = 0.2 * Math.sin(t * 0.17 + ph) * (1 - sip);
    KNEE[0] = 0.9; KNEE[1] = 0.45; KNEE[2] = 0.5;
    set6(FOOT, -0.12, 0.07, 0.3, 0.12, 0.07, 0.34);
    set6(HAND, 0.18 - 0.12 * sip, 0.44 + 0.52 * sip, 0.38 - 0.08 * sip, -0.2, 0.42, 0.3);
    prop = "tea";
  } else if (pose === "knit") {
    // Sat in the grass knitting, the scarf already long enough to trail over the knees and away across the ground.
    const k = t * 3.2 + ph, n = Math.sin(k), m = Math.cos(k);
    hy = 0.17; hz = -0.04; lean = 0.22; nod = 0.5; turn = 0.06 * Math.sin(t * 0.2 + ph);
    KNEE[0] = 0.15; KNEE[1] = 1; KNEE[2] = 0.25;
    set6(FOOT, 0.14, 0.1, 0.46, -0.14, 0.1, 0.46);
    set6(HAND, 0.09 + 0.02 * n, 0.62 + 0.02 * m, 0.36, -0.09 - 0.01 * n, 0.62 - 0.015 * m, 0.36);
    prop = "knit";
  } else if (pose === "dance") {
    // Turning slowly on the spot with the arms out, to music only they can hear. (The turning itself is the yaw.)
    const k = t * 1.8 + ph, s = Math.sin(k);
    hy = 0.67 + 0.02 * Math.cos(2 * k); lean = 0.02; nod = -0.2; turn = 0.15 * s;
    set6(FOOT, 0.13, 0.12 + 0.07 * Math.max(0, s), 0.04 + 0.04 * s, -0.13, 0.12 + 0.07 * Math.max(0, -s), 0.04 - 0.04 * s);
    set6(HAND, 0.72, 1.22 + 0.12 * s, 0.1, -0.72, 1.22 - 0.12 * s, 0.1);
  } else if (pose === "birds") {
    // Binoculars up, sweeping slowly along the skyline and stopping on whatever is worth a second look.
    const k = t * 0.16 + ph;
    lean = 0; nod = -0.22 + 0.08 * Math.sin(k * 1.7); turn = 0.7 * Math.sin(k + 0.4 * Math.sin(2 * k));
    set6(FOOT, 0.15, 0.12, 0.04, -0.15, 0.12, -0.06);
    prop = "binos";
  } else if (pose === "juggle") {
    // Three balls in a cascade, each hand throwing from inside and catching outside.
    const F = (t * 0.6 + ph) % 1, a0 = TAU * 3 * F, a1 = a0 - PI;
    lean = 0.02; nod = -0.25; turn = 0.05 * Math.sin(t * 0.5 + ph);
    set6(FOOT, 0.15, 0.12, 0.04, -0.15, 0.12, -0.04);
    set6(HAND, 0.21 - 0.07 * Math.cos(a0), 1.0 + 0.04 * Math.sin(a0), 0.42, -(0.21 - 0.07 * Math.cos(a1)), 1.0 + 0.04 * Math.sin(a1), 0.42);
    q = F; prop = "juggle";
  } else if (pose === "skim") {
    // At the water's edge: stooping for a flat stone, winding back, and sending it skipping out across the water.
    const c = (t * 0.14 + ph) % 1, bend = c < 0.24 ? Math.sin((c / 0.24) * PI) : 0;
    const wind = c > 0.26 && c < 0.42 ? Math.sin(((c - 0.26) / 0.16) * HALF) : 0, fling = c >= 0.42 && c < 0.5 ? (c - 0.42) / 0.08 : 0;
    hy = 0.68 - 0.1 * bend; lean = 0.08 + 0.6 * bend + 0.15 * wind; nod = c > 0.45 ? -0.08 : 0.4 * bend - 0.1; turn = 0.25 * wind - 0.15 * fling;
    set6(FOOT, 0.15, 0.12, 0.12, -0.15, 0.12, -0.14);
    const R0 = [0.32, hy + 0.06, 0.08], PK = [0.22, 0.42, 0.6], BK = [0.5, 0.95, -0.25], OUT = [0.15, 0.9, 0.7];
    const mixv = (A, B, u) => { HAND[0] = A[0] + (B[0] - A[0]) * u; HAND[1] = A[1] + (B[1] - A[1]) * u; HAND[2] = A[2] + (B[2] - A[2]) * u; };
    if (c < 0.24) mixv(R0, PK, bend);
    else if (c < 0.26) mixv(R0, R0, 0);
    else if (c < 0.42) mixv(R0, BK, wind);
    else if (c < 0.5) mixv(BK, OUT, fling);
    else if (c < 0.65) mixv(OUT, R0, sstep(0.5, 0.65, c));
    else mixv(R0, R0, 0);
    HAND[3] = -0.3; HAND[4] = hy + 0.1 + 0.2 * fling; HAND[5] = 0.2 + 0.15 * fling;
    q = c; prop = "skim";
  }
  if (o.trail) set6(HAND, 0.79, -0.2, 0.18, -0.3, hy, 0.24);
  // A hand raised to say hello, over whatever the pose was doing (not flat on one's back).
  if (o.wave > 0 && pose !== "stargaze") {
    const w = o.wave, s = Math.sin(t * 8);
    HAND[0] += (0.42 + 0.1 * s - HAND[0]) * w; HAND[1] += (hy + 0.95 + 0.03 * s - HAND[1]) * w; HAND[2] += (0.12 - HAND[2]) * w;
  }
  // A parcel in both hands at the chest; `carry` from 0 to 1 holds it out to hand over, and `hold` eases the arms
  // between that and whatever the pose had them doing. Without `parcel` the hands are empty.
  if (o.carry != null) {
    const r = o.carry, w = o.hold ?? 1, cy = hy + 0.3 + 0.06 * r, cz = 0.27 + 0.17 * r;
    const mix = (i, v) => { HAND[i] += (v - HAND[i]) * w; };
    mix(0, 0.15); mix(1, cy); mix(2, cz); mix(3, -0.15); mix(4, cy); mix(5, cz);
    if (o.parcel) prop = "parcel";
  }
  if (o.attend) { turn += ((o.attendYaw ?? 0) - turn) * o.attend; nod *= 1 - 0.8 * o.attend; }
  if (o.chin) nod -= o.chin;
  if (prop === "binos") {
    // The hands go where the binoculars are, wherever the head has turned them.
    const cn = Math.cos(nod), sn = Math.sin(nod), ct = Math.cos(turn), st = Math.sin(turn);
    for (let s = 0; s < 2; s++) {
      const lx = s ? -0.08 : 0.08, ly = -0.03, lz = 0.33, y1 = ly * cn - lz * sn, z1 = ly * sn + lz * cn;
      HAND[s * 3] = lx * ct + z1 * st; HAND[s * 3 + 1] = hy + 0.92 + y1; HAND[s * 3 + 2] = hz - lx * st + z1 * ct;
    }
  }
  const mat = L.knit ? WOOL : MATTE, J = L.jumper, T = L.trousers;
  for (let s = 0; s < 2; s++) {
    const sx = s ? -1 : 1, f = s * 3;
    limb(p, sx * 0.11, hy - 0.02, hz, FOOT[f], FOOT[f + 1], FOOT[f + 2], 0.3, 0.3, KNEE[0] * sx, KNEE[1], KNEE[2], 0.19, T, MATTE, L.welly ? 0.21 : 0.19, L.welly ?? T);
    p.add(BALL, FOOT[f], FOOT[f + 1] - 0.045, FOOT[f + 2] + 0.04, 0.1, 0.075, 0.15, L.shoe);
  }
  p.add(BALL, 0, hy, hz, 0.22, 0.16, 0.19, T);
  p.push(0, hy, hz, 0, lean);
  p.add(BALL, 0, 0.32, 0, 0.3, 0.4, 0.25, J, mat);
  if (L.coat) p.add(CONE, 0, -0.12, 0, 0.62, 0.5, 0.54, J);
  // A long robe to the ankle when standing; a dancer's flares out as they turn.
  if (L.robe && hy > 0.5) {
    const fl = pose === "dance" ? 0.36 : 0, lo = 0.08 - hy;
    p.add(CYL, 0, lo, 0, 0.53, 0.2 - lo, 0.47, J);
    p.add(CONE, 0, lo, 0, 0.76 + fl, 0.9, 0.68 + fl, J);
  }
  for (const sx of [-0.27, 0.27]) p.add(BALL, sx, 0.54, 0, 0.085, 0.085, 0.085, J, mat);
  if (L.apron) {
    p.add(BOX, 0, 0.14, 0.25, 0.44, 0.52, 0.04, L.apron, MATTE, 0, 0, 0, -0.12);
    p.add(BOX, 0, 0.5, 0.235, 0.28, 0.2, 0.04, L.apron);
  }
  if (L.satchel) {
    p.add(BOX, -0.3, -0.04, 0.05, 0.1, 0.24, 0.3, L.satchel, MATTE, 0, 0, 0.15);
    p.seg(-0.27, 0.06, 0.12, 0.04, 0.4, 0.255, 0.035, shade(L.satchel, 0.85));
    p.seg(0.04, 0.4, 0.255, 0.23, 0.6, 0.06, 0.035, shade(L.satchel, 0.85));
  }
  p.push(0, 0.92, 0, turn, nod);
  p.add(BALL, 0, 0, 0, 0.27, 0.27, 0.27, L.skin);
  p.add(BALL, 0, 0.08, -0.03, 0.29, 0.21, 0.29, L.hair);
  p.add(BALL, 0, -0.02, -0.1, 0.275, 0.24, 0.2, L.hair);
  const blink = (t * 0.23 + ph) % 1 < 0.025 ? 0.2 : 1;
  for (const sx of [-0.095, 0.095]) {
    if (o.asleep) p.add(BALL, sx, 0, 0.263, 0.047, 0.014, 0.026, K.ink);
    else p.add(BALL, sx, 0.01, 0.255, 0.035, 0.045 * blink, 0.03, K.ink);
  }
  p.add(BALL, 0, -0.02, 0.27, 0.04, 0.04, 0.04, shade(L.skin, 0.94));
  if (o.smile) for (const d of [-1, 1]) p.seg(0, -0.09, 0.263, d * 0.067 * o.smile, -0.066, 0.261, 0.014, K.ink);
  if (L.hat && L.hatCol) {
    hat(p, L.hat, L.hatCol);
    if (o.capLight) p.glow(0, 0.43, 0, 0.47, K.coal, 0.42 * o.capLight);
  }
  if (prop === "binos") {
    for (const sx of [-0.065, 0.065]) {
      p.add(CYL, sx, -0.02, 0.2, 0.1, 0.17, 0.1, K.ink, MATTE, 0, 0, 0, HALF);
      p.add(BALL, sx, -0.02, 0.37, 0.04, 0.04, 0.008, LENSES, GLASS);
    }
    p.add(BOX, 0, -0.02, 0.27, 0.08, 0.04, 0.06, K.ink);
  }
  p.pop(); p.pop();
  const cl = Math.cos(lean), sl = Math.sin(lean);
  for (let s = 0; s < 2; s++) {
    const sx = s ? -1 : 1, f = s * 3;
    limb(p, sx * 0.27, hy + 0.54 * cl, hz + 0.54 * sl, HAND[f], HAND[f + 1], HAND[f + 2], 0.26, 0.26, sx * 0.35, -0.15, -1, 0.14, J, mat);
    p.add(BALL, HAND[f], HAND[f + 1], HAND[f + 2], 0.075, 0.075, 0.075, L.skin);
  }
  if (prop === "book") {
    p.push(0, hy + 0.33, 0.32, 0, -0.7);
    p.add(BOX, 0, 0, 0, 0.36, 0.03, 0.26, L.book ?? K.red);
    p.add(BOX, 0, 0.022, 0, 0.33, 0.02, 0.23, K.paper);
    p.pop();
  } else if (prop === "plane") {
    p.add(BOX, 0, 0.985, pz, 0.1, 0.07, 0.28, K.oak);
    p.add(BALL, 0, 1.04, pz - 0.08, 0.035, 0.05, 0.05, C("#5b3a28"));
    p.add(BALL, 0, 1.03, pz + 0.1, 0.03, 0.03, 0.03, C("#5b3a28"));
  } else if (prop === "letter") {
    p.add(BOX, HAND[0], HAND[1] + 0.05, HAND[2] + 0.03, 0.16, 0.012, 0.11, K.paper, MATTE, 0, 0, 0, -0.5);
  } else if (prop === "crook") {
    p.seg(-0.33, 0, 0.28, -0.28, 1.86, 0.18, 0.05, K.oak);
    p.add(TORUS, -0.28, 1.86, 0.33, 0.3, 0.3, 0.6, K.oak, MATTE, 0, 0, HALF);
  } else if (prop === "telescope") {
    for (const [lx, lz] of [[0.4, 1.3], [-0.3, 1.34], [0.06, 0.84]]) p.seg(0.05, 1.33, 1.1, lx, 0, lz, 0.035, K.oak);
    p.add(BALL, 0.05, 1.34, 1.1, 0.05, 0.04, 0.05, K.brass);
    p.push(0.04, 1.26, 0.72, pz, -0.32);
    p.seg(0, 0, -0.06, 0, 0, 0.62, 0.1, K.brass);
    p.seg(0, 0, 0.55, 0, 0, 0.95, 0.14, K.brass);
    p.add(BALL, 0, 0, 0.95, 0.055, 0.055, 0.01, K.ink);
    p.seg(0, 0, -0.1, 0, 0, -0.04, 0.05, K.iron);
    p.pop();
  } else if (prop === "hammer") {
    p.push(HAND[0], HAND[1], HAND[2], 0, -pz);
    p.seg(0, 0, -0.05, 0, 0, 0.38, 0.035, K.oak);
    p.add(BOX, 0, 0, 0.34, 0.065, 0.15, 0.065, K.iron);
    p.pop();
    p.seg(HAND[3], HAND[4], HAND[5], 0.08, 0.83, 0.79, 0.022, K.iron);
    p.seg(HAND[3] + 0.02, HAND[4] - 0.03, HAND[5], 0.09, 0.81, 0.8, 0.022, K.iron);
    p.add(BALL, 0.1, 0.815, 0.8, 0.07, 0.035, 0.05, K.coal, GLOW, 0, 1);
    if (q < 0.4) for (let k = 0; k < 6; k++) {
      const a = k * 1.9 + ph, v = 0.9 + 0.35 * (k % 3);
      p.add(BALL, 0.1 + Math.cos(a) * v * q, 0.84 + 1.5 * q - 4.9 * q * q, 0.8 + Math.sin(a) * v * q * 0.7, 0.014, 0.014, 0.014, K.ember, GLOW, 0, 1);
    }
  } else if (prop === "pour") {
    const pot = L.kettle ? K.copper : K.oxblood, c = Math.cos(pz), s = Math.sin(pz);
    p.push(HAND[0], HAND[1], HAND[2], 0, 0, pz);
    p.add(BALL, -0.15, -0.05, 0, 0.12, 0.1, 0.12, pot);
    p.add(BALL, -0.15, 0.05, 0, 0.035, 0.025, 0.035, shade(pot, 0.8));
    p.seg(-0.25, -0.06, 0, -0.35, 0.03, 0, 0.03, pot);
    p.add(TORUS, -0.02, -0.05, 0, 0.14, 0.14, 0.16, shade(pot, 0.85));
    p.pop();
    p.add(CYL, -0.1, 0.882, 0.42, 0.16, 0.012, 0.16, K.cloth);
    p.add(CYL, -0.1, 0.894, 0.42, 0.09, 0.075, 0.09, K.cloth);
    p.add(CYL, -0.1, 0.962, 0.42, 0.075, 0.008, 0.075, L.kettle ? K.coffee : K.tea);
    if (pz > 0.42) p.seg(HAND[0] - 0.35 * c - 0.03 * s, HAND[1] - 0.35 * s + 0.03 * c, HAND[2], -0.1, 0.965, 0.42, 0.012, L.kettle ? K.coffee : K.tea);
  } else if (prop === "can") {
    const c = Math.cos(pz), s = Math.sin(pz), tx = HAND[0], ty = HAND[1] - 0.1 * c - 0.36 * s, tz = HAND[2] - 0.1 * s + 0.36 * c;
    p.push(HAND[0], HAND[1], HAND[2], 0, pz);
    p.add(CYL, 0, -0.33, -0.03, 0.24, 0.25, 0.22, K.verdigris);
    p.add(TORUS, 0, -0.06, -0.03, 0.2, 0.2, 0.2, shade(K.verdigris, 0.8), MATTE, 0, 0, HALF);
    p.seg(0, -0.28, 0.07, 0, -0.1, 0.36, 0.035, K.verdigris);
    p.add(BALL, 0, -0.1, 0.36, 0.045, 0.045, 0.03, shade(K.verdigris, 0.8));
    p.pop();
    for (let k = 0; k < 4; k++) {
      const u = (t * 1.6 + k / 4 + ph) % 1;
      p.add(BALL, tx + 0.03 * Math.sin(k * 2.1), ty - 0.5 * u, tz + 0.04 + 0.08 * u, 0.014, 0.026, 0.014, K.water);
    }
  } else if (prop === "paint") {
    p.seg(HAND[0], HAND[1] - 0.04, HAND[2] - 0.06, HAND[0] + 0.02, HAND[1] + 0.05, HAND[2] + 0.2, 0.02, K.oak);
    p.add(BALL, HAND[0] + 0.02, HAND[1] + 0.05, HAND[2] + 0.21, 0.018, 0.018, 0.03, K.check);
    p.add(BALL, -0.34, 1.0, 0.27, 0.17, 0.02, 0.13, K.honey);
    for (let k = 0; k < 4; k++) p.add(BALL, -0.42 + k * 0.05, 1.02, 0.22 + (k % 2) * 0.07, 0.025, 0.012, 0.025, [K.check, K.gorse, K.sage, K.navy][k]);
  } else if (prop === "chalk") {
    p.seg(HAND[0], HAND[1], HAND[2], HAND[0] + 0.01, HAND[1] + 0.02, HAND[2] + 0.07, 0.02, K.cream);
    p.push(HAND[3] + 0.04, HAND[4] + 0.03, HAND[5] + 0.04, 0.2, -0.75);
    p.add(BOX, 0, 0, 0, 0.3, 0.03, 0.2, C("#3f6e9e"));
    p.add(BOX, 0, 0.02, 0, 0.27, 0.015, 0.18, K.paper);
    for (let k = 0; k < 3; k++) p.add(BOX, 0.06 * (k - 1), 0.029, 0.02, 0.05, 0.004, 0.1, [K.check, C("#3f6e9e"), K.sage][k]);
    p.pop();
  } else if (prop === "ledger") {
    p.push(0, 1.05, 0.36, 0, -0.6);
    p.add(BOX, 0, 0, 0, 0.36, 0.03, 0.26, L.book ?? K.oxblood);
    p.add(BOX, 0, 0.022, 0, 0.33, 0.02, 0.23, K.paper);
    for (let k = 0; k < 4; k++) p.add(BOX, -0.02, 0.034, -0.08 + k * 0.05, 0.24, 0.004, 0.008, K.ink);
    p.pop();
    p.seg(HAND[0], HAND[1] - 0.03, HAND[2] + 0.02, HAND[0] + 0.05, HAND[1] + 0.09, HAND[2] - 0.04, 0.016, K.gorse);
  } else if (prop === "parcel") {
    parcelAt(p, 0, HAND[1] - 0.04, HAND[2] + 0.03, 0, o.parcel);
  } else if (prop === "notes") {
    p.add(BOX, HAND[3], HAND[4] + 0.05, HAND[5] + 0.02, 0.15, 0.012, 0.11, K.cream, MATTE, 0, 0, 0, -0.9);
  } else if (prop === "net") {
    const ce = Math.cos(0.35), dx = Math.sin(pz) * ce, dy = Math.sin(0.35), dz = Math.cos(pz) * ce;
    const hx = 0.12 + 1.35 * dx, hy2 = 0.95 + 1.35 * dy, hz2 = 0.15 + 1.35 * dz;
    p.seg(0.12, 0.95, 0.15, 0.12 + 1.15 * dx, 0.95 + 1.15 * dy, 0.15 + 1.15 * dz, 0.03, K.oak);
    p.add(TORUS, hx, hy2, hz2, 0.42, 0.42, 0.3, K.oak, MATTE, 0, 0, HALF + pz);
    p.add(CONE, hx, hy2, hz2, 0.4, 0.12 + 0.3 * Math.abs(q), 0.4, K.cloth, MATTE, 0, 0, pz + (q > 0 ? PI : 0), 0, -HALF);
    for (let k = 0; k < 3; k++) p.add(BALL, hx + 0.32 * Math.sin(t * 2.3 + k * 2.1), hy2 + 0.15 * Math.sin(t * 3.1 + k * 4), hz2 + 0.3 * Math.cos(t * 1.9 + k * 1.3), 0.02, 0.02, 0.02, K.bug, GLOW, 0, 1);
  } else if (prop === "rod") {
    // A bamboo rod out over the water; `o.dip` is the water's height below the angler. Now and then the float bobs under.
    const bx = HAND[3] - 0.03, by = HAND[4] - 0.08, bz = HAND[5] - 0.12, tx = 0.28, ty = 1.85, tz = 2.7;
    p.seg(bx, by, bz, (bx + tx) / 2, (by + ty) / 2, (bz + tz) / 2, 0.032, ROD);
    p.seg((bx + tx) / 2, (by + ty) / 2, (bz + tz) / 2, tx, ty, tz, 0.016, ROD);
    const u = (t * 0.11 + ph) % 1, dunk = u > 0.93 ? Math.sin(((u - 0.93) / 0.07) * PI) * 0.07 : 0;
    const fx = tx + 0.08 * Math.sin(t * 0.37 + ph), fy = (o.dip ?? -0.3) + 0.015 * Math.sin(t * 2.3 + ph) - dunk, fz = tz + 0.35;
    p.seg(tx, ty, tz, fx, fy + 0.04, fz, 0.008, K.cream);
    p.add(BALL, fx, fy + 0.03, fz, 0.035, 0.03, 0.035, K.red);
    p.add(BALL, fx, fy + 0.065, fz, 0.025, 0.02, 0.025, K.white);
  } else if (prop === "lapbook") {
    p.push(0, 0.57, 0.38, 0, -0.85);
    p.add(BOX, 0, 0, 0, 0.36, 0.03, 0.26, L.book ?? K.red);
    p.add(BOX, 0, 0.022, 0, 0.33, 0.02, 0.23, K.paper);
    p.pop();
  } else if (prop === "kite") {
    // A paper diamond on a sagging line, well up and off downwind, its tail of bows snaking under it.
    const k = t * 0.6 + ph, kx = 1 * Math.sin(k * 0.5), ky = 4.3 + 0.5 * Math.sin(k * 0.8), kz = 4.4 + 0.4 * Math.cos(k * 0.6);
    const hx = HAND[0], hy2 = HAND[1], hz2 = HAND[2] + 0.04, col = pick(KITES, (ph * 0.37) % 1);
    let lx = hx, ly = hy2, lz = hz2;
    for (let i = 1; i <= 6; i++) {
      const u = i / 6, nx = hx + (kx - hx) * u, ny = hy2 + (ky - hy2) * u - 0.9 * u * (1 - u), nz = hz2 + (kz - hz2) * u;
      p.seg(lx, ly, lz, nx, ny, nz, 0.008, K.cream);
      lx = nx; ly = ny; lz = nz;
    }
    // Laid well back on the wind, so it shows its face to a view from above as well as to the one holding it.
    p.push(kx, ky, kz, 0.3 * Math.sin(k * 0.5), -1.05, 0.25 * Math.sin(k * 0.9));
    p.add(BOX, 0, 0, 0, 0.85, 0.85, 0.015, col, MATTE, 0, 0, 0, 0, PI / 4);
    p.add(BOX, 0, 0, 0.012, 0.4, 0.4, 0.012, K.paper, MATTE, 0, 0, 0, 0, PI / 4);
    p.add(BOX, 0, 0, -0.012, 0.03, 1.2, 0.02, K.oak);
    p.add(BOX, 0, 0.14, -0.012, 1.1, 0.03, 0.02, K.oak);
    for (let i = 1; i <= 6; i++) {
      const sx = Math.sin(k * 2.2 - i * 0.9) * 0.12 * i;
      p.add(BOX, sx, -0.6 - i * 0.28, -0.05 * i, 0.16, 0.06, 0.02, i % 2 ? K.paper : col, MATTE, 0, 0, 0, 0, sx);
    }
    p.pop();
  } else if (prop === "bubbles") {
    // A wire wand at the lips and a little pot of soap; the bubbles drift up and away on the wind and burst.
    const wx = HAND[0] - 0.02, wy = HAND[1] + 0.18, wz = HAND[2] + 0.13;
    p.seg(HAND[0], HAND[1], HAND[2], wx, wy - 0.06, wz, 0.012, K.brass);
    p.add(TORUS, wx, wy, wz, 0.14, 0.14, 0.14, K.brass);
    p.add(CYL, HAND[3], HAND[4] - 0.02, HAND[5] + 0.03, 0.1, 0.12, 0.1, K.verdigris);
    for (let k = 0; k < 8; k++) {
      const u = (t * 0.16 + k / 8 + ph) % 1;
      if (u > 0.93) continue;
      const s = (0.05 + 0.12 * Math.min(1, u * 4)) * (0.7 + 0.15 * ((k * 5) % 3));
      p.add(BALL, wx + 1.3 * u + 0.25 * Math.sin(t * 1.1 + k), wy + 2.6 * u + 0.12 * Math.sin(t * 1.7 + k * 3), wz + 1.4 * u, s, s, s, BUBBLES[k % 4], PUFF);
    }
  } else if (prop === "music") {
    if (L.instr === "flute") {
      p.seg(-0.04, 1.0, 0.31, 0.56, 0.97, 0.42, 0.035, K.straw);
      for (let k = 0; k < 4; k++) p.add(BALL, 0.18 + k * 0.08, 0.99 - k * 0.004, 0.36 + k * 0.015, 0.009, 0.009, 0.009, K.ink);
    } else if (L.instr === "shamisen") {
      p.push(0.06, 0.46, 0.36, 0, 0, 0.85);
      p.add(BOX, 0, 0, 0, 0.24, 0.24, 0.08, K.oak);
      p.add(BOX, 0, 0, 0.042, 0.2, 0.2, 0.01, K.cream);
      p.seg(0, 0.1, 0.02, 0, 0.78, 0.02, 0.032, K.oak);
      p.add(BOX, 0, 0.82, 0.0, 0.05, 0.12, 0.04, K.ink, MATTE, 0, 0, 0, -0.3);
      for (const sx of [-0.012, 0, 0.012]) p.seg(sx, -0.06, 0.05, sx, 0.76, 0.04, 0.005, K.cream);
      p.pop();
    } else {
      // An oud, its round back against the player and its short neck bent back at the pegs.
      p.push(0.04, 0.48, 0.34, 0, 0, 1.15);
      p.add(BALL, 0, -0.02, 0, 0.2, 0.22, 0.11, OUD);
      p.add(BALL, 0, 0.14, 0, 0.12, 0.13, 0.08, OUD);
      p.add(BALL, 0, 0.0, 0.1, 0.05, 0.05, 0.01, shade(OUD, 0.6));
      p.seg(0, 0.2, 0.03, 0, 0.5, 0.03, 0.05, K.oak);
      p.seg(0, 0.5, 0.03, 0, 0.6, -0.08, 0.05, K.oak);
      for (const sx of [-0.015, 0.015]) p.seg(sx, -0.14, 0.1, sx, 0.5, 0.06, 0.005, K.cream);
      p.pop();
    }
    // A few notes drift up from the tune and are gone.
    for (let k = 0; k < 3; k++) {
      const u = (t * 0.22 + k / 3 + ph) % 1;
      if (u > 0.85) continue;
      const nx = 0.25 + 0.5 * u + 0.12 * Math.sin(t * 1.3 + k * 2), ny = 1.05 + 1.5 * u, nz = 0.4 + 0.3 * u, sc = 1 - 0.5 * u;
      p.add(BALL, nx, ny, nz, 0.05 * sc, 0.038 * sc, 0.025 * sc, K.ink, MATTE, 0, 0, 0, 0, 0.4);
      p.seg(nx + 0.045 * sc, ny, nz, nx + 0.045 * sc, ny + 0.17 * sc, nz, 0.014 * sc, K.ink);
      if (k === 1) p.seg(nx + 0.045 * sc, ny + 0.17 * sc, nz, nx + 0.11 * sc, ny + 0.12 * sc, nz, 0.014 * sc, K.ink);
    }
  } else if (prop === "falcon") {
    // A leather gauntlet, and the bird: wings folded on the fist, beating on the way up and down, held out to glide.
    p.add(BALL, HAND[3], HAND[4] - 0.01, HAND[5] - 0.03, 0.09, 0.09, 0.13, K.saddle);
    const [fx, fy, fz, fly] = FAL;
    falconAt(t + 0.08, ph, FAL2);
    const dx = FAL2[0] - fx, dy = FAL2[1] - fy, dz = FAL2[2] - fz;
    let fyaw = 0.3, fpitch = 0, froll = 0;
    if (fly > 0.02) {
      fyaw = Math.atan2(dx, dz); fpitch = -0.7 * Math.atan2(dy, Math.hypot(dx, dz));
      falconAt(t + 0.16, ph, FAL2);
      const y2 = Math.atan2(FAL2[0] - fx - dx, FAL2[2] - fz - dz);
      froll = Math.max(-0.6, Math.min(0.6, -((y2 - fyaw + 3 * PI) % TAU - PI) * 4));
    }
    p.push(fx, fy + (fly > 0.02 ? 0 : 0.06), fz, fyaw, fpitch, froll, 1.25);
    p.add(BALL, 0, 0, 0, 0.085, 0.08, 0.19, FALCON);
    p.add(BALL, 0, -0.02, 0.06, 0.07, 0.065, 0.1, BREAST);
    p.add(BALL, 0, 0.06, 0.16, 0.062, 0.06, 0.065, shade(FALCON, 0.6));
    p.add(CONE, 0, 0.05, 0.21, 0.035, 0.06, 0.035, K.gold, MATTE, 0, 0, 0, HALF);
    p.add(BOX, 0, 0.0, -0.22, 0.1, 0.02, 0.17, FALCON);
    if (fly > 0.02) {
      const beat = fly < 0.85 ? 1 : 0.12 + 0.88 * Math.max(0, Math.sin(t * 0.7 + ph) - 0.7) / 0.3;
      const flap = 0.12 + 0.55 * Math.sin(t * 13 + ph) * beat;
      for (const sx of [-1, 1]) {
        p.push(sx * 0.07, 0.02, 0.02, 0, 0, sx * flap);
        p.add(BOX, sx * 0.25, 0, 0, 0.5, 0.025, 0.17, FALCON);
        p.add(BOX, sx * 0.55, 0, -0.04, 0.22, 0.02, 0.11, shade(FALCON, 0.7), MATTE, 0, 0, sx * 0.25);
        p.pop();
      }
    } else for (const sx of [-0.07, 0.07]) p.add(BALL, sx, 0.01, -0.03, 0.05, 0.07, 0.18, shade(FALCON, 0.85));
    p.pop();
  } else if (prop === "rake") {
    p.seg(pz, 0.04, q, 0.12, 1.32, 0.0, 0.035, K.straw);
    p.add(BOX, pz, 0.06, q, 0.56, 0.04, 0.05, K.oak);
    for (let k = 0; k < 6; k++) p.seg(pz - 0.24 + k * 0.096, 0.06, q, pz - 0.24 + k * 0.096, 0.0, q + 0.02, 0.018, K.oak);
  } else if (prop === "cairn") {
    cairnStack(p, 0.12, 0.6, (ph * 10) | 0, pz, q);
  } else if (prop === "tea") {
    // The tray: a dallah of coffee or tea, a dish of dates, and the guest's glass poured and waiting.
    p.add(CYL, 0, 0, 0.8, 0.72, 0.03, 0.72, TRAY);
    p.add(TORUS, 0, 0.03, 0.8, 0.72, 0.72, 0.5, shade(TRAY, 0.85), MATTE, 0, 0, 0, HALF);
    p.add(BALL, -0.16, 0.13, 0.78, 0.09, 0.1, 0.09, K.brass);
    p.add(CYL, -0.16, 0.2, 0.78, 0.07, 0.08, 0.07, K.brass);
    p.add(CONE, -0.16, 0.28, 0.78, 0.09, 0.1, 0.09, K.brass);
    p.seg(-0.08, 0.14, 0.78, 0.02, 0.3, 0.78, 0.025, K.brass);
    p.add(TORUS, -0.26, 0.17, 0.78, 0.14, 0.18, 0.18, shade(K.brass, 0.8));
    p.add(BALL, 0.16, 0.04, 0.66, 0.1, 0.03, 0.1, K.cream);
    for (let k = 0; k < 4; k++) p.add(BALL, 0.13 + 0.05 * (k % 2), 0.07, 0.63 + 0.04 * (k >> 1), 0.028, 0.02, 0.022, DATES);
    p.add(CYL, 0.14, 0.03, 0.92, 0.075, 0.11, 0.075, GLASS_TEA);
    p.add(CYL, 0.14, 0.13, 0.92, 0.08, 0.014, 0.08, K.gold);
    for (let k = 0; k < 2; k++) {
      const u = (t * 0.3 + k / 2 + ph) % 1;
      p.add(BALL, 0.14 + 0.06 * Math.sin(t + k * 3), 0.2 + 0.45 * u, 0.92 + 0.05 * u, 0.03 + 0.04 * u, 0.03 + 0.04 * u, 0.03 + 0.04 * u, K.smoke, PUFF);
    }
    p.add(CYL, HAND[0], HAND[1] - 0.04, HAND[2] + 0.04, 0.075, 0.11, 0.075, GLASS_TEA);
    p.add(CYL, HAND[0], HAND[1] + 0.06, HAND[2] + 0.04, 0.08, 0.014, 0.08, K.gold);
  } else if (prop === "knit") {
    // Two needles crossing at the work, the ball of wool by the hip, and the scarf trailing off over the knees.
    const s1 = L.hatCol ?? K.gorse, s2 = shade(L.jumper, 1.15);
    p.seg(HAND[0] - 0.03, HAND[1] - 0.02, HAND[2] - 0.05, HAND[0] - 0.2, HAND[1] + 0.1, HAND[2] + 0.14, 0.014, K.steel);
    p.seg(HAND[3] + 0.03, HAND[4] - 0.02, HAND[5] - 0.05, HAND[3] + 0.2, HAND[4] + 0.1, HAND[5] + 0.14, 0.014, K.steel);
    p.add(BALL, 0.38, 0.1, 0.18, 0.1, 0.1, 0.1, s1, WOOL);
    p.seg(0.38, 0.12, 0.2, HAND[0], HAND[1], HAND[2], 0.008, s1);
    const path = [[0, 0.58, 0.38], [0, 0.5, 0.5], [0.02, 0.34, 0.62], [0.05, 0.14, 0.72], [0.1, 0.04, 0.9], [0.2, 0.03, 1.15], [0.34, 0.03, 1.4]];
    for (let i = 0; i + 1 < path.length; i++) {
      const [ax, ay, az] = path[i], [bx, by, bz] = path[i + 1], dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz);
      p.add(BOX, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, 0.2, 0.025, len + 0.01, i % 2 ? s1 : s2, WOOL, 0, 0, Math.atan2(dx, dz), Math.atan2(-dy, Math.hypot(dx, dz)));
    }
  } else if (prop === "juggle") {
    for (let i = 0; i < 3; i++) {
      const v = ((q + i / 3) % 1) * 2, side = v < 1 ? 1 : -1, w = v % 1;
      let bx, by;
      if (w < 0.7) { const u = w / 0.7; bx = side * (0.14 - 0.42 * u); by = 1.06 + 2.8 * u * (1 - u); }
      else { const u = (w - 0.7) / 0.3; bx = -side * (0.28 - 0.14 * u); by = 1.06 - 0.05 * Math.sin(PI * u); }
      p.add(BALL, bx, by, 0.44, 0.065, 0.065, 0.065, JUGGLE[i]);
    }
  } else if (prop === "skim") {
    // The stone in the hand, then out over the water in seven skips, each leaving a ring to spread and fade.
    const c = q, dip = o.dip ?? -0.3, w = (c - 0.47) / 0.3, N = 7.5, reach = (u) => 0.8 + 8 * (1 - (1 - u) ** 2);
    if (c > 0.12 && c < 0.47) p.add(LUMP, HAND[0], HAND[1] - 0.02, HAND[2] + 0.03, 0.05, 0.018, 0.045, K.slate, STONE);
    if (w > 0 && w < 1) {
      const k = Math.floor(w * N), u = w * N - k;
      let sy = dip + 0.03 + 0.5 * 0.62 ** k * 4 * u * (1 - u);
      if (k === 0) sy += (0.9 - dip) * (1 - u);
      p.add(LUMP, 0.15 + 0.5 * w, sy, reach(w), 0.05, 0.018, 0.045, K.slate, STONE, 0, 0, t * 9);
    }
    for (let k = 0; k < 7; k++) {
      const wk = (k + 1) / N, age = (w - wk) * (0.3 / 0.14);
      if (age <= 0 || age > 1.8) continue;
      const r = 0.12 + 0.55 * age, f = 1 - age / 1.8;
      p.add(TORUS, 0.15 + 0.5 * wk, dip + 0.02, reach(wk), 2 * r, 2 * r, 0.3 * f + 0.05, shade(K.water, 1.12), MATTE, 0, 0, 0, HALF);
    }
  }
  if (o.hand) p.world(HAND[0], HAND[1], HAND[2], o.hand);
  return p;
}

// Something on its way between houses: a band in the colour of each house it has been through, and the red wax of
// Suff's say-so once it has it. Letters go in brown paper and string; a sack of beans is just a sack. Base sits at ly.
const KRAFT = C("#c49a6c"), TWINE = C("#efe2c4"), SACK = C("#b99a6a");
// Furoshiki the gifts go round in: indigo, madder, persimmon and matcha.
const FUROSHIKI = ["#3a5488", "#9b3b36", "#c9773a", "#7d8a4a"].map(C);
function parcelAt(p, lx, ly, lz, yaw, o = {}) {
  p.push(lx, ly, lz, yaw);
  if (o.sack) {
    p.add(BALL, 0, 0.12, 0, 0.3, 0.26, 0.24, SACK, WOOL);
    p.add(BALL, 0, 0.25, 0, 0.13, 0.08, 0.11, shade(SACK, 0.9), WOOL);
    p.add(BOX, 0, 0.21, 0, 0.18, 0.03, 0.15, TWINE);
    p.pop();
    return p;
  }
  const w = o.w ?? 0.3, h = o.h ?? 0.15, d = o.d ?? 0.22, bands = o.bands ?? [];
  if (!o.wrap) {
    // A gift wrapped in cloth: soft corners, the ends tied in a knot on top, a mizuhiki cord from every house it has
    // passed and, once Suff has seen it, his red seal.
    const cloth = FUROSHIKI[(o.cloth ?? 0) % FUROSHIKI.length], fold = shade(cloth, 1.18);
    p.add(BOX, 0, h / 2, 0, w * 0.9, h, d * 0.9, cloth);
    p.add(BALL, 0, h * 0.52, 0, w * 1.04, h * 1.08, d * 1.04, cloth);
    for (let k = 0; k < bands.length; k++) p.add(BOX, -w / 2 + 0.06 + k * 0.04, h / 2, 0, 0.018, h + 0.02, d + 0.03, bands[k]);
    p.add(BALL, 0, h + 0.025, 0, 0.1, 0.07, 0.085, fold);
    for (const sx of [-1, 1]) p.add(BALL, sx * 0.07, h + 0.065, 0, 0.11, 0.04, 0.07, fold, MATTE, 0.4, 0, 0, 0, -sx * 0.8);
    if (o.signed) p.add(CYL, w * 0.26, h + 0.01, d * 0.22, 0.06, 0.016, 0.06, K.red);
    p.pop();
    return p;
  }
  p.add(BOX, 0, h / 2, 0, w, h, d, o.wrap);
  for (let k = 0; k < bands.length; k++) p.add(BOX, -w / 2 + 0.05 + k * 0.045, h / 2, 0, 0.03, h + 0.006, d + 0.006, bands[k]);
  p.add(BOX, 0.06, h / 2, 0, 0.012, h + 0.01, d + 0.01, TWINE);
  p.add(BOX, 0.06, h / 2, 0, w * 0.4, h + 0.01, 0.012, TWINE);
  if (o.signed) p.add(CYL, 0.06, h + 0.008, 0, 0.07, 0.016, 0.07, K.red);
  else if (o.label) p.add(BOX, -0.04, h + 0.004, 0.04, 0.1, 0.004, 0.07, K.paper);
  p.pop();
  return p;
}
export function parcel(p, x, y, z, yaw, o) {
  p.frame(x, y, z, yaw, 1, 0.7);
  return parcelAt(p, 0, 0, 0, 0, o);
}

// ---- vehicles and animals --------------------------------------------------------------
const RIG = { hy: 0, hz: 0, lean: 0, feet: [0, 0, 0, 0, 0, 0], hands: [0, 0, 0, 0, 0, 0], knee: [0, 0.3, 1] };
const PED = [0, 0, 0, 0, 0, 0];
export const BIKES = ["#3f6b8a", "#b5473a", "#4c7a4a", "#e2d6b8", "#2f3b4c"].map(C);
// A step-through bicycle facing +z; its tyres touch the ground at z = ±0.5.
export function bike(p, x, y, z, yaw, o = {}) {
  const col = o.col ?? BIKES[0], a = o.crank ?? 0, w = o.wheel ?? 0, rider = o.rider;
  p.frame(x, y, z, yaw, 1, rider?.phase ?? 1.3);
  p.push(0, 0, 0, 0, 0, rider ? o.lean ?? 0 : 0.12);
  for (const wz of [-0.5, 0.5]) {
    p.add(TORUS, 0, 0.33, wz, 0.66, 0.66, 0.5, K.tyre, MATTE, 0, 0, HALF);
    p.add(TORUS, 0, 0.33, wz, 0.56, 0.56, 0.3, K.steel, MATTE, 0, 0, HALF);
    p.add(BALL, 0, 0.33, wz, 0.035, 0.035, 0.035, K.steel);
    for (let k = 0; k < 3; k++) {
      const th = w + (k * PI) / 3, c = Math.cos(th) * 0.27, s = Math.sin(th) * 0.27;
      p.seg(0, 0.33 + c, wz + s, 0, 0.33 - c, wz - s, 0.012, K.steel);
    }
  }
  p.seg(0, 0.31, -0.04, 0, 0.68, -0.2, 0.045, col);
  p.seg(0, 0.31, -0.04, 0, 0.6, 0.37, 0.045, col);
  p.seg(0, 0.45, -0.1, 0, 0.72, 0.35, 0.04, col);
  p.seg(0, 0.31, -0.04, 0, 0.33, -0.5, 0.03, col);
  p.seg(0, 0.68, -0.2, 0, 0.33, -0.5, 0.03, col);
  p.seg(0, 0.6, 0.37, 0, 0.8, 0.33, 0.055, col);
  p.seg(0, 0.6, 0.37, 0, 0.33, 0.5, 0.035, col);
  p.add(BALL, 0, 0.66, -0.5, 0.06, 0.06, 0.3, col, MATTE, 0, 0, 0, 0.5);
  p.seg(0, 0.8, 0.33, 0, 0.88, 0.3, 0.035, K.steel);
  for (const sx of [-1, 1]) {
    p.seg(0, 0.88, 0.3, sx * 0.24, 0.89, 0.2, 0.03, K.steel);
    p.add(BALL, sx * 0.25, 0.89, 0.19, 0.035, 0.035, 0.07, K.saddle);
  }
  p.seg(0, 0.68, -0.2, 0, 0.73, -0.22, 0.03, K.steel);
  p.add(BALL, 0, 0.74, -0.24, 0.1, 0.045, 0.15, K.saddle);
  p.add(TORUS, 0.05, 0.31, -0.04, 0.3, 0.3, 0.4, K.dark, MATTE, 0, 0, HALF);
  const ca = Math.cos(a) * 0.15, sa = Math.sin(a) * 0.15;
  set6(PED, 0.12, 0.31 - ca, -0.04 + sa, -0.12, 0.31 + ca, -0.04 - sa);
  for (let k = 0; k < 2; k++) {
    const f = k * 3, sx = k ? -1 : 1;
    p.seg(sx * 0.07, 0.31, -0.04, PED[f], PED[f + 1], PED[f + 2], 0.025, K.steel);
    p.add(BOX, PED[f] + sx * 0.03, PED[f + 1], PED[f + 2], 0.1, 0.025, 0.06, K.dark);
  }
  if (o.basket) {
    p.add(BOX, 0, 0.86, 0.5, 0.36, 0.22, 0.28, K.wicker);
    p.add(BOX, 0, 0.966, 0.5, 0.31, 0.02, 0.23, shade(K.wicker, 0.62));
    if (o.load) parcelAt(p, 0, 0.94, 0.5, 0, o.load);
    else if (o.basket === "letters") {
      p.add(BOX, -0.05, 0.99, 0.47, 0.2, 0.05, 0.14, K.paper, MATTE, 0, 0, 0.3);
      p.add(BOX, 0.06, 1.01, 0.53, 0.18, 0.04, 0.12, C("#e9dcc0"), MATTE, 0, 0, -0.4);
    } else for (let k = 0; k < 4; k++) p.add(BALL, -0.1 + k * 0.07, 1.0 + (k % 2) * 0.03, 0.46 + (k % 2) * 0.07, 0.07, 0.07, 0.07, FLOWERS[k]);
  }
  if (!rider) p.seg(-0.04, 0.3, -0.12, -0.21, 0.02, -0.2, 0.02, K.steel);
  else {
    RIG.hy = 0.8; RIG.hz = -0.26; RIG.lean = 0.55;
    set6(RIG.feet, PED[0] + 0.01, PED[1] + 0.06, PED[2], PED[3] - 0.01, PED[4] + 0.06, PED[5]);
    set6(RIG.hands, 0.25, 0.9, 0.19, -0.25, 0.9, 0.19);
    RIG.knee[0] = 0; RIG.knee[1] = 0.3; RIG.knee[2] = 1;
    person(p, 0, 0, 0, 0, rider, { frame: false, rig: RIG, t: o.t, headYaw: o.headYaw });
  }
  p.pop();
  return p;
}

// How a beast stands on its bit of hillside: the ground's rise per metre to its right (gx) and ahead (gz), and the
// pitch and roll its body takes from them. Set by each beast before its legs are drawn.
const TILT = { gx: 0, gz: 0, pitch: 0, roll: 0 };
function lean4(o) {
  const gx = o.gx ?? 0, gz = o.gz ?? 0;
  TILT.gx = gx; TILT.gz = gz;
  TILT.pitch = Math.max(-0.35, Math.min(0.35, -Math.atan(gz) * 0.9));
  TILT.roll = Math.max(-0.2, Math.min(0.2, Math.atan(gx) * 0.45));
}
// Tip what follows about a point `top` above the frame's origin, to lie along the slope. Undo with two pops.
const tilt = (p, top) => p.push(0, top, 0, 0, TILT.pitch, TILT.roll).push(0, -top, 0);
// Four legs that plant and push. Each foot rests where it lands through its stance, gliding back under the body exactly
// as far as the body goes forward, then lifts and swings through. Walking, they go in the four-beat order (left hind,
// left fore, right hind, right fore); running, the diagonals pair up into a trot. `reach` is the length of a whole
// stride in the beast's own units; feet find the slope under them and hips ride with the tilted body.
function legs4(p, xf, xb, zf, zb, top, gait, reach, run, lift, d, col, hoof) {
  const beta = 0.65 - 0.25 * run, sweep = beta * reach, { gx, gz, pitch, roll } = TILT;
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  for (let k = 0; k < 4; k++) {
    const sx = k & 1 ? -1 : 1, front = k < 2, zc = front ? zf : zb, x0 = (front ? xf : xb) * sx;
    const off = front ? (sx > 0 ? 0.25 : 0.75) + 0.25 * run : sx > 0 ? 0 : 0.5;
    const u = (((gait / TAU + off) % 1) + 1) % 1;
    const hx = x0 * cr, hy = top + x0 * sr * cp - zc * sp, hz = x0 * sr * sp + zc * cp;
    let fz, fy = 0;
    if (u < beta) fz = hz + sweep * (0.5 - u / beta);
    else { const v = (u - beta) / (1 - beta); fz = hz + sweep * (v * v * (3 - 2 * v) - 0.5); fy = lift * Math.sin(PI * v); }
    fy += gx * x0 + gz * fz;
    p.seg(hx, hy, hz, x0, fy, fz, d, col, col === K.wool ? WOOL : MATTE);
    if (hoof) p.add(BALL, x0, fy + d * 0.3, fz + d * 0.1, d * 0.58, d * 0.32, d * 0.68, hoof);
  }
}
export function sheep(p, x, y, z, yaw, o = {}) {
  const v = o.v ?? 0, t = o.t ?? 0, g = o.graze ?? 0, w = o.walk ?? 0, run = o.run ?? 0, gait = o.gait ?? 0;
  const wool = shade(K.wool, 0.93 + v * 0.07), face = v < 0.72 ? K.ink : C("#efe6d8"), s = (o.lamb ? 0.5 : 0.8) * (0.94 + v * 0.12);
  const bob = w * (0.012 + 0.04 * run) * Math.cos(2 * gait);
  p.frame(x, y, z, yaw, s, v * 9);
  lean4(o);
  legs4(p, 0.16, 0.16, 0.3, -0.3, 0.55 + bob, gait, ((o.stride ?? 0.57) / s) * w, run, (0.08 + 0.05 * run) * w, 0.075, K.ink, null);
  tilt(p, 0.55).push(0, bob, 0);
  p.add(BALL, 0, 0.74, 0, 0.44, 0.38, 0.6, wool, WOOL);
  p.add(BALL, 0, 0.94, -0.12, 0.3, 0.24, 0.36, wool, WOOL);
  p.add(BALL, 0, 0.74, -0.6, 0.09, 0.12, 0.08, wool, WOOL);
  const hy = 0.98 - 0.66 * g, hz = 0.66 + 0.12 * g, look = (1 - g) * 0.35 * Math.sin(t * 0.37 + v * 11);
  p.seg(0, 0.82, 0.38, 0, hy - 0.04, hz - 0.12, 0.26, wool, WOOL);
  p.push(0, hy, hz, look, -0.15 + 1.2 * g + Math.sin(t * 3 + v * 7) * 0.06 * g);
  p.add(BALL, 0, 0, 0.04, 0.15, 0.16, 0.24, face);
  p.add(BALL, 0, 0.1, -0.06, 0.14, 0.1, 0.13, wool, WOOL);
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.16, 0.04, -0.06, 0.11, 0.035, 0.055, face, MATTE, 0, 0, 0, 0, -sx * 0.3);
    if (face !== K.ink) p.add(BALL, sx * 0.1, 0.05, 0.13, 0.025, 0.03, 0.02, K.ink);
  }
  p.pop().pop().pop().pop();
  return p;
}
// A Highland cow: shaggy, low and horned.
export function cow(p, x, y, z, yaw, o = {}) {
  const v = o.v ?? 0, t = o.t ?? 0, g = o.graze ?? 0, w = o.walk ?? 0, run = o.run ?? 0, gait = o.gait ?? 0;
  const coat = v < 0.6 ? K.ginger : v < 0.85 ? C("#d39a5a") : C("#3e332e"), dark = shade(coat, 0.82), sw = Math.sin(t * 0.9 + v * 7) * 0.08;
  const bob = w * (0.015 + 0.04 * run) * Math.cos(2 * gait);
  p.frame(x, y, z, yaw, 0.85, v * 9);
  lean4(o);
  legs4(p, 0.27, 0.27, 0.52, -0.55, 0.85 + bob, gait, ((o.stride ?? 0.84) / 0.85) * w, run, (0.09 + 0.05 * run) * w, 0.17, dark, K.hoof);
  tilt(p, 0.85).push(0, bob, 0);
  p.add(BALL, 0, 1.08, 0, 0.58, 0.52, 0.94, coat, WOOL);
  p.add(BALL, 0, 0.84, 0.02, 0.5, 0.3, 0.74, dark, WOOL);
  p.seg(0, 1.3, -0.86, sw, 0.62, -0.98, 0.07, coat, WOOL);
  p.add(BALL, sw, 0.56, -0.98, 0.08, 0.13, 0.08, dark, WOOL);
  const hy = 1.2 - 0.76 * g, hz = 1.0 + 0.12 * g, look = (1 - g) * 0.3 * Math.sin(t * 0.29 + v * 13);
  p.seg(0, 1.18, 0.66, 0, hy, hz - 0.18, 0.56, coat, WOOL);
  p.push(0, hy, hz, look, 0.2 + g + Math.sin(t * 2.6 + v * 5) * 0.05 * g);
  p.add(BALL, 0, 0, 0, 0.28, 0.27, 0.36, coat, WOOL);
  p.add(BALL, 0, 0.12, 0.13, 0.3, 0.17, 0.23, shade(coat, 1.12), WOOL);
  p.add(BALL, 0, -0.12, 0.29, 0.19, 0.15, 0.15, C("#3a2a24"));
  for (const sx of [-1, 1]) {
    p.seg(sx * 0.2, 0.14, 0.02, sx * 0.5, 0.2, 0.07, 0.085, K.horn);
    p.seg(sx * 0.5, 0.2, 0.07, sx * 0.6, 0.42, -0.02, 0.06, K.horn);
    p.add(BALL, sx * 0.3, 0.02, -0.07, 0.13, 0.05, 0.08, coat, WOOL, 0, 0, 0, 0, -sx * 0.3);
  }
  p.pop().pop().pop().pop();
  return p;
}
const PONIES = ["#8a6a4a", "#c8b49a", "#d9d4cc", "#5a3d2b"].map(C);
// A Highland pony in a tartan blanket. `o.rider` sits in the saddle.
export function pony(p, x, y, z, yaw, o = {}) {
  const v = o.v ?? 0, t = o.t ?? 0, g = o.rider ? 0 : o.graze ?? 0, w = o.walk ?? 0, gait = o.gait ?? 0, rider = o.rider, run = o.run ?? 0;
  const coat = pick(PONIES, v), mane = coat === PONIES[2] ? C("#f1ede4") : C("#2b2420"), bob = w * (0.015 + 0.05 * run) * Math.cos(2 * gait);
  p.frame(x, y, z, yaw, 1, v * 9);
  lean4(o);
  legs4(p, 0.18, 0.18, 0.46, -0.48, 0.8 + bob, gait, (o.stride ?? 1.14) * w, run, (0.1 + 0.06 * run) * w, 0.13, coat, K.hoof);
  tilt(p, 0.8).push(0, bob, 0);
  p.add(BALL, 0, 1.0, 0, 0.4, 0.4, 0.74, coat);
  const sw = Math.sin(t * 1.3 + v * 5) * 0.1;
  p.seg(0, 1.2, -0.66, sw * 0.4, 0.88, -0.86, 0.15, mane, WOOL);
  p.seg(sw * 0.4, 0.88, -0.86, sw, 0.5, -0.9, 0.12, mane, WOOL);
  p.add(BALL, 0, 1.16, -0.04, 0.44, 0.16, 0.44, C("#2f5d3a"));
  p.add(BALL, 0, 1.22, -0.04, 0.43, 0.22, 0.42, C("#a8322d"), WOOL);
  p.add(BALL, 0, 1.43, -0.04, 0.2, 0.08, 0.26, K.saddle);
  for (const sx of [-1, 1]) {
    p.seg(sx * 0.24, 1.38, 0.02, sx * 0.42, 1.1, 0.08, 0.02, K.saddle);
    p.add(BOX, sx * 0.42, 1.08, 0.08, 0.1, 0.025, 0.07, K.steel);
  }
  const hy = 1.66 - 1.12 * g, hz = 0.9 + 0.22 * g, pitch = 0.9 + 0.6 * g + Math.sin(gait * 2) * 0.05 * w;
  const look = (1 - g) * (rider ? 0 : 0.25 * Math.sin(t * 0.33 + v * 9));
  p.seg(0, 1.1, 0.5, 0, hy - 0.06, hz - 0.08, 0.34, coat);
  p.seg(0, 1.2, 0.38, 0, hy + 0.08, hz - 0.18, 0.13, mane, WOOL);
  p.push(0, hy, hz, look, pitch);
  p.add(BALL, 0, 0, 0.04, 0.16, 0.18, 0.33, coat);
  p.add(BALL, 0, -0.03, 0.3, 0.13, 0.12, 0.12, shade(coat, 0.72));
  p.add(BALL, 0, 0.16, -0.1, 0.1, 0.06, 0.11, mane, WOOL);
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.08, 0.2, -0.16, 0.04, 0.1, 0.045, coat, MATTE, 0, 0, 0, -0.7, -sx * 0.25);
    p.add(BALL, sx * 0.15, 0.07, -0.02, 0.03, 0.035, 0.03, K.ink);
  }
  p.pop();
  if (rider) {
    RIG.hy = 1.62; RIG.hz = -0.08; RIG.lean = 0.12;
    set6(RIG.feet, 0.42, 1.14, 0.1, -0.42, 1.14, 0.1);
    set6(RIG.hands, 0.12, 1.82, 0.32, -0.12, 1.82, 0.32);
    RIG.knee[0] = 1; RIG.knee[1] = 0.2; RIG.knee[2] = 0.6;
    person(p, 0, 0, 0, 0, rider, { frame: false, rig: RIG, t, headYaw: o.headYaw });
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (const sx of [-1, 1]) p.seg(sx * 0.12, 1.82, 0.36, sx * 0.11, hy - 0.06 * cp - 0.26 * sp, hz - 0.06 * sp + 0.26 * cp, 0.018, K.saddle);
  }
  p.pop().pop().pop();
  return p;
}
// Mallards: green-headed drakes and brown hens that bob and sometimes dabble.
export function duck(p, x, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, ph = v * 40, drake = v < 0.5, dab = Math.max(0, Math.sin(t * 0.35 + ph) - 0.9) * 10;
  p.frame(x, (o.y ?? WATER_Y) + Math.sin(t * 2.1 + ph) * 0.012, z, yaw, 1, ph);
  p.push(0, 0.04, 0, 0, dab * 1.3 + Math.sin(t * 1.7 + ph) * 0.05);
  const body = drake ? C("#d4cdbd") : C("#8a6a4a"), head = drake ? C("#2f6b3a") : C("#7a5c40");
  p.add(BALL, 0, 0.03, 0, 0.13, 0.1, 0.21, body);
  p.add(CONE, 0, 0.05, -0.14, 0.12, 0.13, 0.1, drake ? K.ink : body, MATTE, 0, 0, 0, -1.3);
  if (drake) p.add(BALL, 0, 0.06, 0.12, 0.1, 0.09, 0.1, C("#7a4a3a"));
  p.add(BALL, 0, 0.17, 0.13, 0.075, 0.075, 0.085, head);
  p.add(BALL, 0, 0.155, 0.22, 0.045, 0.018, 0.07, C("#e8a33a"));
  p.pop();
  return p;
}
// A border collie lying, sitting or trotting.
export function collie(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, pose = o.pose ?? "lie", w = o.walk ?? 1, B = C("#29262c"), Wt = C("#f4f1ea");
  const wag = Math.sin(t * (o.happy ? 9 : 1.4)) * (o.happy ? 0.3 : 0.1), look = o.headYaw ?? 0.35 * Math.sin(t * 0.31);
  p.frame(x, y, z, yaw, 1, 2.7);
  let by, bp = 0, n0, hy, hz, hp = 0, tail;
  if (pose === "trot") {
    by = 0.44; n0 = [0.5, 0.22]; hy = 0.62; hz = 0.42; hp = 0.15; tail = 0.06;
    lean4(o);
    legs4(p, 0.08, 0.09, 0.26, -0.26, 0.42, o.gait ?? 0, (o.stride ?? 0.9) * w, 1, 0.08 * w, 0.06, Wt, null);
  } else {
    const sit = pose === "sit";
    by = sit ? 0.32 : 0.17; bp = sit ? -0.6 : 0; n0 = sit ? [0.5, 0.18] : [0.22, 0.22]; hy = sit ? 0.78 : 0.32; hz = sit ? 0.24 : 0.42; hp = sit ? -0.1 : 0; tail = -0.12;
    for (const sx of [-1, 1]) {
      if (sit) p.seg(sx * 0.08, 0.42, 0.16, sx * 0.08, 0.03, 0.2, 0.06, Wt);
      else p.seg(sx * 0.08, 0.12, 0.28, sx * 0.08, 0.04, 0.58, 0.06, Wt);
      p.add(BALL, sx * 0.12, sit ? 0.13 : 0.12, sit ? -0.12 : -0.24, 0.09, 0.1, 0.15, B);
      p.add(BALL, sx * 0.12, 0.03, sit ? -0.02 : -0.1, 0.04, 0.03, 0.07, Wt);
    }
  }
  p.push(0, by, 0, 0, bp);
  p.add(BALL, 0, 0, 0, 0.16, 0.15, 0.34, B);
  p.add(BALL, 0, -0.01, 0.24, 0.13, 0.14, 0.13, Wt);
  p.seg(0, 0.03, -0.3, wag, tail, -0.6, 0.07, B, WOOL);
  p.add(BALL, wag, tail, -0.62, 0.05, 0.05, 0.05, Wt, WOOL);
  p.pop();
  p.seg(0, n0[0], n0[1], 0, hy - 0.05, hz - 0.07, 0.15, B);
  p.push(0, hy, hz, look, hp);
  p.add(BALL, 0, 0, 0, 0.12, 0.11, 0.13, B);
  p.add(BALL, 0, -0.035, 0.12, 0.06, 0.055, 0.1, Wt);
  p.add(BALL, 0, 0.05, 0.07, 0.03, 0.06, 0.07, Wt);
  p.add(BALL, 0, -0.02, 0.21, 0.025, 0.022, 0.02, K.ink);
  for (const sx of [-1, 1]) p.add(BALL, sx * 0.07, 0.11, -0.03, 0.035, 0.065, 0.03, B, MATTE, 0, 0, 0, -0.2, -sx * 0.3);
  p.pop();
  return p;
}
// A red fox: low, quick and brush-tailed; `graze` is its nose down after a scent.
const FOX = C("#cf6f34"), FOXLEG = C("#3a2a24");
export function fox(p, x, y, z, yaw, o = {}) {
  const v = o.v ?? 0, t = o.t ?? 0, g = o.graze ?? 0, w = o.walk ?? 0, run = o.run ?? 0, gait = o.gait ?? 0, s = 0.72;
  const bob = w * (0.012 + 0.04 * run) * Math.cos(2 * gait), sw = Math.sin(t * 1.1 + v * 7) * (0.18 - 0.12 * run);
  p.frame(x, y, z, yaw, s, v * 9);
  lean4(o);
  legs4(p, 0.09, 0.1, 0.3, -0.3, 0.42 + bob, gait, ((o.stride ?? 0.62) / s) * w, run, (0.08 + 0.06 * run) * w, 0.07, FOXLEG, null);
  tilt(p, 0.42).push(0, bob, 0);
  p.add(BALL, 0, 0.55, 0, 0.17, 0.17, 0.42, FOX);
  p.add(BALL, 0, 0.49, 0.2, 0.12, 0.12, 0.17, K.wool);
  p.seg(0, 0.58, -0.36, sw, 0.5 + 0.08 * run, -0.78, 0.24, FOX, WOOL);
  p.add(BALL, sw * 1.15, 0.48 + 0.1 * run, -0.92, 0.1, 0.1, 0.13, K.wool, WOOL);
  const hy = 0.78 - 0.5 * g, hz = 0.46 + 0.12 * g, look = (1 - g) * 0.45 * Math.sin(t * 0.43 + v * 11);
  p.seg(0, 0.6, 0.3, 0, hy - 0.04, hz - 0.08, 0.2, FOX);
  p.push(0, hy, hz, look, 0.1 + 0.9 * g);
  p.add(BALL, 0, 0, 0, 0.15, 0.13, 0.15, FOX);
  p.add(BALL, 0, -0.05, 0.05, 0.13, 0.07, 0.12, K.wool);
  p.add(CONE, 0, -0.02, 0.1, 0.13, 0.22, 0.1, FOX, MATTE, 0, 0, 0, HALF);
  p.add(BALL, 0, -0.01, 0.32, 0.025, 0.025, 0.025, K.ink);
  for (const sx of [-1, 1]) {
    p.add(CONE, sx * 0.08, 0.09, -0.02, 0.11, 0.17, 0.06, FOX, MATTE, 0, 0, 0, -0.15, -sx * 0.28);
    p.add(BALL, sx * 0.1, 0.24, -0.04, 0.02, 0.03, 0.015, K.ink);
    p.add(BALL, sx * 0.07, 0.04, 0.12, 0.022, 0.018, 0.015, K.ink);
  }
  p.pop().pop().pop().pop();
  return p;
}
// A brown hare: it lollops in hops, sits up tall with its long ears, and nibbles.
export function hare(p, x, y, z, yaw, o = {}) {
  const v = o.v ?? 0, t = o.t ?? 0, g = o.graze ?? 0, w = o.walk ?? 0, run = o.run ?? 0, gait = o.gait ?? 0;
  const coat = v < 0.7 ? C("#a07a52") : C("#8a6c4e"), s = 0.62, u = (((gait / TAU) % 1) + 1) % 1;
  const air = w > 0.05 ? Math.sin(PI * u) : 0, hop = w * air * (0.16 + 0.12 * run), reach = w * air;
  p.frame(x, y + hop, z, yaw, s, v * 9);
  lean4(o);
  tilt(p, 0.3).push(0, 0, 0, 0, -0.15 * reach);
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.12, 0.2, -0.16, 0.1, 0.16, 0.2, coat);
    p.add(BALL, sx * 0.1, 0.03, -0.06 - 0.25 * reach, 0.05, 0.03, 0.16, coat);
    p.seg(sx * 0.07, 0.3, 0.2, sx * 0.07, 0.02 + 0.06 * reach, 0.26 + 0.2 * reach, 0.05, coat);
  }
  p.add(BALL, 0, 0.3, 0, 0.17, 0.2, 0.3, coat, MATTE, 0, 0, 0, -0.3);
  p.add(BALL, 0, 0.24, 0.06, 0.13, 0.14, 0.22, C("#e9dcc4"));
  p.add(BALL, 0, 0.34, -0.3, 0.06, 0.06, 0.06, K.wool);
  const hy = 0.55 - 0.25 * g, hz = 0.3 + 0.06 * g, look = (1 - g) * 0.4 * Math.sin(t * 0.5 + v * 9);
  p.push(0, hy, hz, look, 0.25 + 0.7 * g + Math.sin(t * 7 + v * 5) * 0.04 * g);
  p.add(BALL, 0, 0, 0, 0.1, 0.1, 0.14, coat);
  p.add(BALL, 0, -0.03, 0.12, 0.025, 0.02, 0.02, C("#5a3d2b"));
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.07, 0.02, 0.04, 0.025, 0.03, 0.025, K.ink);
    p.add(BALL, sx * 0.045, 0.22, -0.06, 0.035, 0.19, 0.055, coat, MATTE, 0, 0, 0, -0.35 - 0.4 * reach, -sx * 0.14);
    p.add(BALL, sx * 0.06, 0.38, -0.13 - 0.06 * reach, 0.03, 0.05, 0.04, K.ink, MATTE, 0, 0, 0, -0.35 - 0.4 * reach, -sx * 0.14);
  }
  p.pop().pop().pop().pop();
  return p;
}
// A red deer of the hill: hinds, and now and then a stag with a crown of antlers and a dark ruff.
const DEER = C("#9a6440"), RUMP = C("#e8d6b4");
export function deer(p, x, y, z, yaw, o = {}) {
  const v = o.v ?? 0, t = o.t ?? 0, g = o.graze ?? 0, w = o.walk ?? 0, run = o.run ?? 0, gait = o.gait ?? 0, stag = v < 0.3, s = stag ? 1 : 0.88;
  const dark = shade(DEER, 0.7), bob = w * (0.015 + 0.05 * run) * Math.cos(2 * gait);
  p.frame(x, y, z, yaw, s, v * 9);
  lean4(o);
  legs4(p, 0.14, 0.14, 0.42, -0.42, 0.95 + bob, gait, ((o.stride ?? 1.2) / s) * w, run, (0.12 + 0.08 * run) * w, 0.075, dark, K.hoof);
  tilt(p, 0.95).push(0, bob, 0);
  p.add(BALL, 0, 1.12, 0, 0.3, 0.3, 0.66, DEER);
  p.add(BALL, 0, 1.0, 0.05, 0.24, 0.2, 0.5, shade(DEER, 1.12));
  p.add(BALL, 0, 1.16, -0.56, 0.2, 0.22, 0.14, RUMP);
  p.add(BALL, 0, 1.24, -0.66, 0.05, 0.1, 0.05, dark);
  const hy = 1.85 - 1.25 * g, hz = 0.78 + 0.22 * g, look = (1 - g) * 0.35 * Math.sin(t * 0.31 + v * 13);
  p.seg(0, 1.22, 0.48, 0, hy - 0.08, hz - 0.1, 0.24, DEER);
  if (stag) p.add(BALL, 0, 1.38 - 0.3 * g, 0.62 + 0.1 * g, 0.17, 0.24, 0.17, dark, WOOL);
  p.push(0, hy, hz, look, 0.95 + 0.55 * g + Math.sin(t * 2.4 + v * 5) * 0.05 * g);
  p.add(BALL, 0, 0, 0.04, 0.12, 0.14, 0.26, DEER);
  p.add(BALL, 0, -0.03, 0.27, 0.08, 0.08, 0.07, dark);
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.13, 0.12, -0.12, 0.04, 0.11, 0.06, DEER, MATTE, 0, 0, 0, -1.2, -sx * 0.7);
    p.add(BALL, sx * 0.1, 0.06, 0.06, 0.025, 0.03, 0.025, K.ink);
  }
  p.pop();
  if (stag) {
    p.push(0, hy, hz, look, 0.55 * g);
    for (const sx of [-1, 1]) {
      const A = (a, b, c, d, e, f, r = 0.03) => p.seg(sx * a, b, c, sx * d, e, f, r, K.horn);
      A(0.07, 0.12, -0.08, 0.3, 0.58, -0.22, 0.04); A(0.3, 0.58, -0.22, 0.4, 0.95, -0.12, 0.035);
      A(0.14, 0.26, -0.12, 0.2, 0.34, 0.14); A(0.27, 0.52, -0.2, 0.34, 0.62, 0.04);
      A(0.4, 0.95, -0.12, 0.52, 1.06, -0.22, 0.025); A(0.4, 0.95, -0.12, 0.34, 1.1, 0.02, 0.025);
    }
    p.pop();
  }
  p.pop().pop().pop();
  return p;
}
// A grey heron stock-still at the burn's edge, neck folded, until it strikes: `strike` from 0 to 1 is the stab.
const HERON = C("#a7adb2"), HERON_LEG = C("#9a8a5a");
// At the oases of the Sands the herons are flamingos.
const FLAMINGO = C("#f19bab"), FLAMINGO_NECK = C("#f4b0bc"), FLAMINGO_LEG = C("#e07a8c"), FLAMINGO_BEAK = C("#f3e6d8");
export function heron(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, k = o.strike ?? 0, w = o.walk ?? 0, gait = o.gait ?? 0, dark = C("#3b3f45"), pink = !!o.pink;
  const body = pink ? FLAMINGO : HERON, neck = pink ? FLAMINGO_NECK : K.wool, leg = pink ? FLAMINGO_LEG : HERON_LEG;
  p.frame(x, y, z, yaw, 1, v * 9);
  for (let s = 0; s < 2; s++) {
    const sx = s ? -1 : 1, a = gait + s * PI, fz = w * 0.16 * Math.sin(a), fy = w * 0.08 * Math.max(0, Math.cos(a));
    p.seg(sx * 0.05, 0.7, 0, sx * 0.05, 0.36 + fy, fz * 0.5 - 0.04, 0.03, leg);
    p.seg(sx * 0.05, 0.36 + fy, fz * 0.5 - 0.04, sx * 0.05, 0.02 + fy, fz, 0.025, leg);
    p.add(BALL, sx * 0.05, 0.01 + fy, fz + 0.05, 0.035, 0.01, 0.09, leg);
  }
  p.push(0, 0, 0, 0, 0.35 * k);
  p.add(BALL, 0, 0.88, 0, 0.17, 0.17, 0.36, body, MATTE, 0, 0, 0, -0.45);
  p.add(BALL, 0, 0.93, -0.04, 0.18, 0.13, 0.34, shade(body, 0.82), MATTE, 0, 0, 0, -0.45);
  p.add(BALL, 0, 0.78, -0.33, 0.1, 0.05, 0.13, dark);
  const mx = 0, my = 1.28 - 0.42 * k, mz = 0.16 + 0.32 * k, hx = 0, hy = 1.44 - 0.92 * k, hz = 0.3 + 0.6 * k;
  const look = (1 - k) * 0.5 * Math.sin(t * 0.27 + v * 11);
  p.seg(0, 1.0, 0.2, mx, my, mz, 0.1, neck);
  p.seg(mx, my, mz, hx, hy - 0.03, hz - 0.05, 0.08, neck);
  p.push(hx, hy, hz, look, -0.1 + 1.25 * k);
  p.add(BALL, 0, 0, 0, 0.07, 0.07, 0.1, neck);
  if (pink) {
    // The flamingo's beak, pale and bent sharply down, dipped in black.
    p.seg(0, -0.01, 0.06, 0, -0.03, 0.17, 0.05, FLAMINGO_BEAK);
    p.seg(0, -0.03, 0.17, 0, -0.12, 0.22, 0.035, K.ink);
  } else {
    p.add(CONE, 0, -0.01, 0.07, 0.07, 0.3, 0.05, C("#e3b23c"), MATTE, 0, 0, 0, HALF);
    p.seg(0, 0.04, -0.03, 0, 0.02, -0.22, 0.02, dark);
  }
  for (const sx of [-1, 1]) p.add(BALL, sx * 0.05, 0.02, 0.0, 0.02, 0.025, 0.06, dark);
  p.pop().pop();
  return p;
}
// A dromedary of the caravans, in a kilim saddle-cloth with a brass bell under its chin; the long S of its neck
// dips right down to browse.
const CAMELS = ["#c9a26b", "#b8895a", "#e0c9a0", "#8a6440"].map(C);
export function camel(p, x, y, z, yaw, o = {}) {
  const v = o.v ?? 0, t = o.t ?? 0, g = o.graze ?? 0, w = o.walk ?? 0, run = o.run ?? 0, gait = o.gait ?? 0, s = (o.lamb ? 0.6 : 1) * (0.94 + v * 0.12);
  const coat = pick(CAMELS, v), dark = shade(coat, 0.78), bob = w * (0.02 + 0.05 * run) * Math.cos(2 * gait), sw = Math.sin(t * 0.8 + v * 7) * 0.1;
  const k1 = pick(KILIM, (v * 3.3) % 1), k2 = pick(KILIM, (v * 7.7) % 1);
  p.frame(x, y, z, yaw, s, v * 9);
  lean4(o);
  legs4(p, 0.2, 0.2, 0.55, -0.55, 1.3 + bob, gait, ((o.stride ?? 1.3) / s) * w, run, (0.12 + 0.06 * run) * w, 0.13, coat, C("#6b5a48"));
  tilt(p, 1.3).push(0, bob, 0);
  p.add(BALL, 0, 1.55, 0, 0.42, 0.42, 0.85, coat);
  p.add(BALL, 0, 1.38, 0.1, 0.36, 0.3, 0.62, shade(coat, 0.92));
  p.add(BALL, 0, 1.95, -0.05, 0.36, 0.42, 0.45, coat);
  if (!o.lamb) {
    p.add(BALL, 0, 2.2, -0.05, 0.42, 0.2, 0.5, k1);
    for (const sx of [-1, 1]) {
      p.add(BOX, sx * 0.42, 1.72, -0.05, 0.03, 0.5, 0.78, k1, MATTE, 0, 0, 0, 0, sx * 0.22);
      p.add(BOX, sx * 0.475, 1.48, -0.05, 0.035, 0.08, 0.8, k2, MATTE, 0, 0, 0, 0, sx * 0.22);
      for (let k = 0; k < 4; k++) p.add(BALL, sx * 0.49, 1.38, -0.38 + k * 0.22, 0.03, 0.06, 0.03, K.gold);
    }
  }
  p.seg(0, 1.7, -0.8, sw, 1.05, -0.92, 0.06, dark);
  p.add(BALL, sw, 1.0, -0.92, 0.06, 0.12, 0.06, dark, WOOL);
  const hy = 2.05 - 1.75 * g, hz = 1.35 + 0.25 * g, my = 1.45 - 0.35 * g, mz = 1.05, look = (1 - g) * 0.35 * Math.sin(t * 0.29 + v * 13);
  p.seg(0, 1.68, 0.66, 0, my, mz, 0.32, coat);
  p.seg(0, my, mz, 0, hy - 0.1, hz - 0.08, 0.22, coat);
  if (!o.lamb) {
    p.seg(0, my - 0.12, mz + 0.05, 0, my - 0.32, mz + 0.05, 0.015, K.rope);
    p.add(CONE, 0, my - 0.48, mz + 0.05, 0.14, 0.17, 0.14, K.brass, STONE);
  }
  p.push(0, hy, hz, look, 0.2 + 1.0 * g + Math.sin(t * 2.1 + v * 5) * 0.05 * g);
  p.add(BALL, 0, 0, 0.06, 0.13, 0.14, 0.28, coat);
  p.add(BALL, 0, -0.04, 0.3, 0.11, 0.1, 0.13, shade(coat, 1.08));
  p.add(BALL, 0, -0.11, 0.32, 0.08, 0.04, 0.1, dark);
  if (!o.lamb) p.add(TORUS, 0, -0.03, 0.22, 0.26, 0.25, 0.6, k2);
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.09, 0.13, -0.14, 0.03, 0.06, 0.03, dark, MATTE, 0, 0, 0, 0, -sx * 0.4);
    p.add(BALL, sx * 0.115, 0.06, 0.06, 0.025, 0.03, 0.03, K.ink);
    p.add(BALL, sx * 0.05, -0.02, 0.42, 0.018, 0.012, 0.012, K.ink);
  }
  p.pop().pop().pop().pop();
  return p;
}
// A fennec: a fox the size of a cat, sand-pale, with ears like sails and a black-tipped brush.
const FENNEC = C("#e6c89a"), FENNEC_EAR = C("#f0b9a8");
export function fennec(p, x, y, z, yaw, o = {}) {
  const v = o.v ?? 0, t = o.t ?? 0, g = o.graze ?? 0, w = o.walk ?? 0, run = o.run ?? 0, gait = o.gait ?? 0, s = 0.42;
  const bob = w * (0.012 + 0.04 * run) * Math.cos(2 * gait), sw = Math.sin(t * 1.3 + v * 7) * (0.2 - 0.12 * run), leg = shade(FENNEC, 0.88);
  p.frame(x, y, z, yaw, s, v * 9);
  lean4(o);
  legs4(p, 0.09, 0.1, 0.3, -0.3, 0.42 + bob, gait, ((o.stride ?? 0.45) / s) * w, run, (0.08 + 0.06 * run) * w, 0.07, leg, null);
  tilt(p, 0.42).push(0, bob, 0);
  p.add(BALL, 0, 0.55, 0, 0.17, 0.17, 0.4, FENNEC);
  p.add(BALL, 0, 0.49, 0.2, 0.12, 0.12, 0.17, K.wool);
  p.seg(0, 0.58, -0.36, sw, 0.5 + 0.08 * run, -0.8, 0.26, FENNEC, WOOL);
  p.add(BALL, sw * 1.15, 0.48 + 0.1 * run, -0.94, 0.1, 0.1, 0.13, K.ink, WOOL);
  const hy = 0.78 - 0.5 * g, hz = 0.44 + 0.12 * g, look = (1 - g) * 0.5 * Math.sin(t * 0.47 + v * 11);
  p.seg(0, 0.6, 0.3, 0, hy - 0.04, hz - 0.08, 0.2, FENNEC);
  p.push(0, hy, hz, look, 0.1 + 0.9 * g);
  p.add(BALL, 0, 0, 0, 0.16, 0.14, 0.15, FENNEC);
  p.add(BALL, 0, -0.05, 0.05, 0.13, 0.07, 0.12, K.wool);
  p.add(CONE, 0, -0.02, 0.1, 0.12, 0.2, 0.09, FENNEC, MATTE, 0, 0, 0, HALF);
  p.add(BALL, 0, -0.01, 0.3, 0.025, 0.025, 0.025, K.ink);
  for (const sx of [-1, 1]) {
    p.add(CONE, sx * 0.1, 0.08, -0.03, 0.22, 0.44, 0.07, FENNEC, MATTE, 0, 0, 0, -0.1, -sx * 0.42);
    p.add(CONE, sx * 0.1, 0.1, -0.005, 0.14, 0.32, 0.03, FENNEC_EAR, MATTE, 0, 0, 0, -0.1, -sx * 0.42);
    p.add(BALL, sx * 0.075, 0.04, 0.12, 0.026, 0.024, 0.016, K.ink);
  }
  p.pop().pop().pop().pop();
  return p;
}
// An Arabian oryx: white as the noon sand, legs and face masked dark, horns long and straight as reeds.
const ORYX = C("#f1ece2"), ORYX_DARK = C("#4e4136"), ORYX_HORN = C("#3a332e");
export function oryx(p, x, y, z, yaw, o = {}) {
  const v = o.v ?? 0, t = o.t ?? 0, g = o.graze ?? 0, w = o.walk ?? 0, run = o.run ?? 0, gait = o.gait ?? 0, s = 0.86 + v * 0.1;
  const bob = w * (0.015 + 0.05 * run) * Math.cos(2 * gait);
  p.frame(x, y, z, yaw, s, v * 9);
  lean4(o);
  legs4(p, 0.14, 0.14, 0.42, -0.42, 0.95 + bob, gait, ((o.stride ?? 1.2) / s) * w, run, (0.12 + 0.08 * run) * w, 0.075, ORYX_DARK, K.hoof);
  tilt(p, 0.95).push(0, bob, 0);
  p.add(BALL, 0, 1.12, 0, 0.3, 0.3, 0.64, ORYX);
  p.add(BALL, 0, 1.0, 0.05, 0.25, 0.2, 0.5, shade(ORYX, 0.94));
  p.add(BALL, 0, 1.3, 0.38, 0.12, 0.1, 0.2, shade(ORYX, 0.9));
  p.seg(0, 1.2, -0.6, 0, 0.82, -0.7, 0.05, ORYX);
  p.add(BALL, 0, 0.76, -0.7, 0.05, 0.12, 0.05, ORYX_DARK);
  const hy = 1.82 - 1.22 * g, hz = 0.76 + 0.22 * g, look = (1 - g) * 0.35 * Math.sin(t * 0.33 + v * 13);
  p.seg(0, 1.22, 0.48, 0, hy - 0.08, hz - 0.1, 0.24, ORYX);
  p.push(0, hy, hz, look, 0.95 + 0.55 * g + Math.sin(t * 2.4 + v * 5) * 0.05 * g);
  p.add(BALL, 0, 0, 0.04, 0.12, 0.14, 0.26, ORYX);
  p.add(BALL, 0, 0.06, 0.1, 0.07, 0.05, 0.2, ORYX_DARK);
  p.add(BALL, 0, -0.03, 0.27, 0.08, 0.08, 0.07, ORYX_DARK);
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.1, 0.0, 0.04, 0.03, 0.09, 0.14, ORYX_DARK);
    p.add(BALL, sx * 0.13, 0.1, -0.12, 0.04, 0.1, 0.06, ORYX, MATTE, 0, 0, 0, -1.1, -sx * 0.8);
    p.add(BALL, sx * 0.105, 0.06, 0.06, 0.025, 0.03, 0.025, K.ink);
    p.seg(sx * 0.05, 0.12, -0.04, sx * 0.1, 0.3, -0.86, 0.04, ORYX_HORN);
    p.seg(sx * 0.1, 0.3, -0.86, sx * 0.11, 0.32, -0.98, 0.022, ORYX_HORN);
  }
  p.pop().pop().pop().pop();
  return p;
}

// A wheel turning about the local x axis: a tyre, a rim and spokes, so it can be seen to roll.
function wheel(p, x, y, z, r, spin, rim) {
  p.add(TORUS, x, y, z, r * 1.9, r * 1.9, 1.1, K.tyre, MATTE, 0, 0, HALF);
  p.add(TORUS, x, y, z, r * 1.5, r * 1.5, 0.6, rim, MATTE, 0, 0, HALF);
  p.add(BOX, x, y, z, 0.04, r * 1.5, 0.035, rim, MATTE, 0, 0, 0, spin);
  p.add(BOX, x, y, z, 0.04, 0.035, r * 1.5, rim, MATTE, 0, 0, 0, spin);
  p.add(BALL, x, y, z, 0.07, 0.07, 0.07, shade(rim, 0.8));
}
const DRIVE = { hy: 1.05, hz: -0.1, lean: 0.06, feet: [0.16, 0.7, 0.42, -0.16, 0.7, 0.42], hands: [0.15, 1.5, 0.38, -0.15, 1.5, 0.38], knee: [0, 0.3, 1] };
const STEAM = [0, 0, 0], WIND_X = 1, WIND_Z = -0.3;
// A copper kettle on four spoked wheels, driven from the lid hole by an agent in a cap; it puffs steam as it goes.
export function kettleCar(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, spin = o.wheel ?? 0, night = o.night ?? 0, ph = v * 13;
  const body = v < 0.55 ? K.copper : C("#6f9a8c"), go = o.go ?? 0, rock = Math.sin(t * 9 + ph) * 0.008 * go;
  p.frame(x, y, z, yaw, 1, ph).push(0, 0, 0, 0, o.pitch ?? 0, o.roll ?? 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(p, sx * 0.64, 0.3, sz * 0.62, 0.3, spin, K.brass);
  p.push(0, rock, 0, 0, -0.02 * go);
  p.add(BALL, 0, 0.92, 0, 0.66, 0.56, 0.92, body);
  p.add(BALL, 0, 0.44, 0, 0.6, 0.1, 0.84, shade(body, 0.78));
  p.seg(0, 0.92, 0.7, 0, 1.36, 1.2, 0.22, body);
  p.seg(0, 1.36, 1.2, 0, 1.5, 1.38, 0.13, body);
  p.add(CYL, 0, 1.38, -0.08, 0.66, 0.07, 0.66, shade(body, 0.82));
  p.add(BALL, 0, 1.5, -0.52, 0.32, 0.07, 0.32, body, MATTE, 0, 0, 0, -0.85);
  p.add(BALL, 0, 1.62, -0.62, 0.06, 0.06, 0.06, K.oak);
  p.add(TORUS, 0, 1.3, -0.08, 1.5, 1.8, 0.6, K.oak);
  for (const sx of [-1, 1]) p.add(BALL, sx * 0.33, 0.95, 0.84, 0.09, 0.09, 0.05, K.warm, GLOW, 0, night);
  p.add(TORUS, 0, 1.47, 0.44, 0.34, 0.34, 0.4, K.iron, MATTE, 0, 0, 0, -0.6);
  if (o.driver) person(p, 0, 0, 0, 0, o.driver, { frame: false, rig: DRIVE, t, headYaw: o.headYaw });
  if (night > 0.02) for (const sx of [-1, 1]) p.glow(sx * 0.33, 0.95, 1.0, 1.1, K.warm, 0.7 * night);
  p.world(0, 1.55, 1.42, STEAM);
  p.pop().pop();
  for (let k = 0; k < 4; k++) {
    const u = (t * (0.5 + 0.4 * go) + k / 4 + ph) % 1, s = (0.07 + 0.22 * u) * (1 - u * u);
    puff(p, STEAM[0] + WIND_X * u * 0.8, STEAM[1] + u * 1.1, STEAM[2] + WIND_Z * u * 0.8, s);
  }
  return p;
}
// An open charabanc with a roof of moss on four posts and a rowan growing out of the back; its passengers ride
// three to a bench, nodding along. Front toward +z.
const BUS = C("#6f8f4a"), MOSS = C("#5d7f3a"), BERRY = C("#c8382e"), FOLK = ["#c8553d", "#3f6e9e", "#e2b33c", "#7a8f6a", "#d97aa0", "#efe6cf"].map(C), HAIR = ["#5a3d2b", "#2b2420", "#b8663a", "#d9c7a0"].map(C);
export function mossBus(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, spin = o.wheel ?? 0, night = o.night ?? 0, ph = v * 13, go = o.go ?? 0;
  const rock = Math.sin(t * 7 + ph) * 0.01 * go;
  p.frame(x, y, z, yaw, 1, ph).push(0, 0, 0, 0, o.pitch ?? 0, o.roll ?? 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(p, sx * 0.86, 0.42, sz * 1.4, 0.42, spin, K.cream);
  p.push(0, rock, 0);
  p.add(BOX, 0, 0.95, -0.1, 1.62, 0.7, 3.7, BUS);
  p.add(BALL, 0, 0.95, 1.75, 0.81, 0.42, 0.6, BUS);
  p.add(BOX, 0, 1.32, -0.1, 1.7, 0.06, 3.76, K.cream);
  for (const sx of [-1, 1]) {
    p.add(BALL, sx * 0.86, 0.86, 1.4, 0.13, 0.22, 0.52, shade(BUS, 0.85));
    p.add(BALL, sx * 0.86, 0.86, -1.4, 0.13, 0.22, 0.52, shade(BUS, 0.85));
    for (const pz of [1.25, -1.85]) p.seg(sx * 0.76, 1.32, pz, sx * 0.76, 2.36, pz, 0.06, K.oak);
    p.add(BALL, sx * 0.4, 1.05, 2.25, 0.11, 0.11, 0.06, K.warm, GLOW, 0, night);
  }
  p.add(BOX, 0, 2.4, -0.3, 1.78, 0.07, 3.5, K.oak);
  p.add(BALL, 0, 2.5, -0.3, 0.92, 0.16, 1.85, MOSS, LEAF, 0.2);
  for (let k = 0; k < 7; k++) p.add(BALL, Math.sin(k * 2.7) * 0.6, 2.6, -1.6 + k * 0.42, 0.05, 0.05, 0.05, k % 2 ? K.gorse : K.white);
  p.seg(0.2, 2.5, -1.5, 0.25, 3.3, -1.6, 0.08, K.trunk);
  p.add(BALL, 0.25, 3.55, -1.6, 0.55, 0.45, 0.55, LEAVES[2], LEAF, 0.6);
  for (let k = 0; k < 6; k++) p.add(BALL, 0.25 + Math.sin(k * 2.1) * 0.45, 3.35 + (k % 3) * 0.15, -1.6 + Math.cos(k * 2.1) * 0.45, 0.06, 0.06, 0.06, BERRY);
  p.add(TORUS, 0.42, 1.65, 1.24, 0.36, 0.36, 0.4, K.iron, MATTE, 0, 0, 0, -0.6);
  if (o.driver) { p.push(0.42, 0.15, 0.86); person(p, 0, 0, 0, 0, o.driver, { frame: false, rig: DRIVE, t, headYaw: o.headYaw }); p.pop(); }
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const n = r * 3 + c, q = (v * 7 + n * 0.37) % 1;
    if (q < 0.25 || (r === 0 && c === 2)) continue;
    const px = (c - 1) * 0.48, pz = 0.25 - r * 0.72, nod = Math.sin(t * 2.2 + n * 1.7 + ph) * 0.03 * (0.4 + go);
    p.add(BALL, px, 1.58, pz, 0.2, 0.26, 0.17, pick(FOLK, q));
    p.add(BALL, px, 1.98 + nod, pz + 0.02, 0.17, 0.17, 0.17, K.cream);
    p.add(BALL, px, 2.04 + nod, pz - 0.02, 0.18, 0.13, 0.18, pick(HAIR, (q * 3.1) % 1));
  }
  if (night > 0.02) for (const sx of [-1, 1]) p.glow(sx * 0.4, 1.05, 2.4, 1.3, K.warm, 0.7 * night);
  p.pop().pop();
  return p;
}
const BOATS = [["#f1ede4", "#3a6db0"], ["#3a6db0", "#f1ede4"], ["#4c7a4a", "#efe3c8"], ["#c8553d", "#f1ede4"], ["#f1ede4", "#2f3b4c"]].map(([a, b]) => [C(a), C(b)]);
const LOCK_Y = WATER_Y + 0.44, LOCK_Z = -0.3, INB = 0.62, OUTB = 1.6;
// A clinker rowing boat, bow toward +z. `o.row` is the stroke angle; a rower faces the stern.
export function boat(p, x, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, ph = v * 17, [hull, trim] = o.cols ?? pick(BOATS, v), rower = o.rower, row = o.row;
  const wy = o.y ?? WATER_Y, yg = wy + 0.3, lockY = LOCK_Y - WATER_Y + wy;
  p.frame(x, 0, z, yaw, 1, ph);
  p.push(0, Math.sin(t * 1.3 + ph) * 0.02, 0, 0, Math.sin(t * 0.9 + ph) * 0.015, Math.sin(t * 1.1 + ph) * 0.03);
  p.add(TORUS, 0, yg, 0, 1.44, 2.9, 1, trim, MATTE, 0, 0, 0, HALF);
  p.add(TORUS, 0, yg - 0.14, 0, 1.2, 2.5, 1, hull, MATTE, 0, 0, 0, HALF);
  p.add(TORUS, 0, yg - 0.26, 0, 0.85, 1.9, 1, hull, MATTE, 0, 0, 0, HALF);
  p.add(BALL, 0, yg - 0.22, 0, 0.5, 0.05, 1.2, K.plank);
  for (const [tz, tw] of [[-0.85, 1.0], [0.1, 1.25], [0.85, 0.95]]) p.add(BOX, 0, yg - 0.05, tz, tw, 0.05, 0.22, K.plank);
  p.seg(0, yg - 0.3, 1.38, 0, yg + 0.1, 1.5, 0.08, trim);
  for (const sx of [-1, 1]) p.seg(sx * 0.7, yg, LOCK_Z, sx * 0.7, lockY, LOCK_Z, 0.03, K.steel);
  const hands = RIG.hands;
  if (row == null) {
    for (const sx of [-1, 1]) {
      p.seg(sx * 0.42, yg + 0.03, -1.05, sx * 0.36, yg + 0.03, 0.72, 0.045, K.plank);
      p.add(BALL, sx * 0.35, yg + 0.04, 0.92, 0.1, 0.025, 0.24, K.plank);
    }
    set6(hands, 0.15, yg + 0.27, 0.3, -0.15, yg + 0.27, 0.3);
  } else {
    const sw = 0.4 * Math.cos(row), s0 = Math.sin(row), yb = WATER_Y - 0.03 + (s0 < 0 ? -0.25 * s0 : 0);
    const c = Math.cos(sw), s = Math.sin(sw), hy = LOCK_Y + (LOCK_Y - yb) * (INB / OUTB), tilt = Math.atan((LOCK_Y - yb) / OUTB);
    for (const sx of [-1, 1]) {
      const hx = sx * (0.7 - INB * c), hz = LOCK_Z - INB * s, k = 0.75;
      const kx = sx * (0.7 + OUTB * k * c), ky = LOCK_Y + (yb - LOCK_Y) * k, kz = LOCK_Z + OUTB * k * s;
      p.seg(hx, hy, hz, kx, ky, kz, 0.045, K.plank);
      p.add(BALL, sx * (0.7 + OUTB * 0.88 * c), LOCK_Y + (yb - LOCK_Y) * 0.88, LOCK_Z + OUTB * 0.88 * s, 0.1, 0.025, 0.24, K.plank, MATTE, 0, 0, Math.atan2(sx * c, s), tilt);
      const f = sx < 0 ? 0 : 3;
      hands[f] = -hx; hands[f + 1] = hy; hands[f + 2] = 0.1 - hz;
    }
  }
  if (rower) {
    RIG.hy = yg + 0.105; RIG.hz = 0; RIG.lean = row == null ? 0.1 : 0.15 + 0.3 * Math.cos(row);
    set6(RIG.feet, 0.15, 0.13, 0.5, -0.15, 0.13, 0.5);
    RIG.knee[0] = 0; RIG.knee[1] = 1; RIG.knee[2] = 0.25;
    p.push(0, 0, 0.1, PI);
    person(p, 0, 0, 0, 0, rower, { frame: false, rig: RIG, t, headYaw: o.headYaw });
    p.pop();
  }
  p.pop();
  return p;
}
// An overshot mill wheel turning on its axle (local x): oak shrouds and soles, buckets filling as they come over
// the top and spilling on the way down, the tail water churning white where it dips into the pit `sink` below.
export function millWheel(p, x, y, z, yaw, r, w, t, sink = 0.85) {
  const a = t * 0.55, n = 16, dA = TAU / n, oak = C("#6a4e34"), wet = C("#43352a"), ri = r - 0.32;
  p.frame(x, y, z, yaw, 1, 0);
  p.seg(-w / 2 - 0.4, 0, 0, w / 2 + 0.7, 0, 0, 0.18, K.iron);
  p.seg(-w / 2 - 0.06, 0, 0, w / 2 + 0.06, 0, 0, 0.44, wet);
  for (let k = 0; k < n; k++) {
    const th = a + k * dA, tm = th + dA / 2, c = Math.cos(tm), sn = Math.sin(tm);
    for (const sx of [-1, 1]) p.add(BOX, sx * w / 2, (r - 0.16) * c, (r - 0.16) * sn, 0.07, 0.32, 2 * r * Math.sin(dA / 2) + 0.02, k % 2 ? oak : shade(oak, 0.88), MATTE, 0, 0, 0, tm);
    p.add(BOX, 0, ri * c, ri * sn, w, 0.05, 2 * ri * Math.sin(dA / 2) + 0.02, wet, MATTE, 0, 0, 0, tm);
    p.add(BOX, 0, (r - 0.17) * Math.cos(th), (r - 0.17) * Math.sin(th), w - 0.08, 0.34, 0.035, shade(oak, 0.8), MATTE, 0, 0, 0, th + 0.4);
    if (k % 2 === 0) for (const sx of [-1, 1]) p.add(BOX, sx * (w / 2 - 0.02), (ri / 2) * Math.cos(th), (ri / 2) * Math.sin(th), 0.08, ri, 0.1, oak, MATTE, 0, 0, 0, th);
  }
  // The water: a sheet over the top, a scatter spilling from the buckets, foam at the foot.
  const wc = C("#cfe6f2");
  p.add(BOX, 0, r + 0.06, 0.12, w * 0.78, 0.05, 0.5, wc, MATTE, 0, 0.35, 0, 0.25);
  for (let i = 0; i < 7; i++) {
    const u = (t * 1.3 + i / 7) % 1, th = 0.5 + i * 0.32, rr = r - 0.05;
    p.add(BALL, ((i % 3) - 1) * w * 0.3, rr * Math.cos(th) - u * u * 1.1, rr * Math.sin(th) + u * 0.12, 0.09 * (1 - u * 0.5), 0.14, 0.09, wc, MATTE, 0, 0.3);
  }
  for (let i = 0; i < 6; i++) {
    const u = (t * 0.7 + i / 6) % 1, fz = -0.5 + i * 0.32 + u * 0.4;
    p.add(BALL, ((i * 5) % 3 - 1) * w * 0.3, -sink + 0.03, fz, 0.32 * Math.sin(u * PI), 0.1 * Math.sin(u * PI), 0.3 * Math.sin(u * PI), K.white, PUFF);
  }
}
// Chimney smoke: soft opaque puffs that the world lifts and grows.
export function puff(p, x, y, z, s) {
  p.frame(x, y, z, 0, 1, 0).anchor(x, z, y - 2);
  p.add(BALL, 0, 0, 0, s, s * 0.9, s, K.smoke, PUFF);
  return p;
}
// The visitor's lantern after dark, hung from a hand at (x, y, z).
export function lantern(p, x, y, z, yaw, night) {
  p.frame(x, y, z, yaw, 1, 0).anchor(x, z, y - 2);
  p.seg(0, 0, 0, 0, -0.1, 0, 0.012, K.dark);
  p.add(CONE, 0, -0.16, 0, 0.17, 0.07, 0.17, K.dark);
  p.add(CYL, 0, -0.36, 0, 0.14, 0.2, 0.14, K.warm, GLOW, 0, 1);
  p.add(CYL, 0, -0.39, 0, 0.17, 0.04, 0.17, K.dark);
  p.glow(0, -0.26, 0, 1.3, K.warm, 0.75 * night);
  return p;
}
// A festoon bulb that warms the dusk.
export function bulb(p, x, y, z, night) {
  p.frame(x, y, z, 0, 1, 0).anchor(x, z, y - 2);
  p.add(BALL, 0, 0, 0, 0.11, 0.11, 0.11, K.bulb, PUFF);
  if (night > 0.02) p.glow(0, 0, 0, 0.55, K.bulb, 0.55 * night);
  return p;
}

// ---- the air -----------------------------------------------------------------------
// A butterfly, nose toward +z: two pairs of wings hinged at the body, `flap` lifting both sides together.
export function butterfly(p, x, y, z, yaw, flap, col, s = 1) {
  p.frame(x, y, z, yaw, s, 0).anchor(x, z, y - 1);
  p.add(BALL, 0, 0, 0, 0.016, 0.016, 0.085, K.dark);
  p.add(BALL, 0, 0.004, 0.085, 0.02, 0.02, 0.02, K.dark);
  const hind = shade(col, 0.82);
  for (const sx of [-1, 1]) {
    p.push(0, 0, 0, 0, 0, sx * flap);
    p.add(BALL, sx * 0.08, 0, 0.035, 0.08, 0.005, 0.058, col, MATTE, 0, 0.12, sx * 0.55);
    p.add(BALL, sx * 0.055, 0, -0.045, 0.055, 0.005, 0.045, hind, MATTE, 0, 0.12, -sx * 0.45);
    p.add(BALL, sx * 0.115, 0.003, 0.055, 0.016, 0.004, 0.016, K.dark);
    p.pop();
  }
  return p;
}
// A paper dart, nose toward +z: a folded delta with its keel beneath and a crease along the spine.
export function paperDart(p, x, y, z, yaw, pitch, roll, col, s = 1) {
  p.frame(x, y, z, yaw, s, 0).anchor(x, z, y - 2);
  p.push(0, 0, 0, 0, pitch, roll);
  // Two folded wings lifted in a shallow V, so one catches the sun and one doesn't, over a keel folded under.
  for (const sx of [-1, 1]) {
    p.push(0, 0, 0, 0, 0, sx * 0.42).push(sx * 0.17, 0, -0.5, Math.atan2(-sx * 0.17, 1));
    p.add(CONE, 0, 0, 0, 0.34, 1.014, 0.014, sx > 0 ? col : shade(col, 0.86), MATTE, 0, 0.04, 0, HALF);
    p.seg(sx * 0.1, 0.008, 0.02, 0, 0.008, 1, 0.008, shade(col, 0.84));
    p.pop().pop();
  }
  p.add(CONE, 0, -0.05, -0.5, 0.016, 0.92, 0.1, shade(col, 0.82), MATTE, 0, 0.04, 0, HALF);
  p.seg(0, 0.004, -0.5, 0, 0.004, 0.48, 0.014, shade(col, 0.7));
  p.pop();
  return p;
}
const SKIFFS = [["#3e5a7a", "#efe6cf", "#efe6cf"], ["#b5473a", "#2b2a2a", "#f3ecdc"], ["#b98d5c", "#3e5a7a", "#d98c5f"], ["#efe6cf", "#6b3a2a", "#3e5a7a"]]
  .map(cs => cs.map(C));
const CANE = C("#c9b37a"), CHOCHIN = C("#d2553f"), SAIL_INK = C("#2b2a2a");
const HELM = { hy: 0.36, hz: 0, lean: 0.08, feet: [0.15, 0.06, 0.46, -0.15, 0.06, 0.46], hands: [0.3, 0.52, 0.02, -0.18, 0.42, 0.3], knee: [0, 1, 0.25] };
// A paper chochin on a cord: red by day, a warm moon after dark.
function chochin(p, x, y, z, night, sway) {
  p.push(x, y, z, 0, Math.sin(sway) * 0.12, Math.cos(sway * 0.8) * 0.1);
  p.seg(0, 0, 0, 0, -0.16, 0, 0.012, K.dark);
  p.add(CYL, 0, -0.2, 0, 0.16, 0.04, 0.16, K.dark);
  const lit = Math.min(night * 1.4, 1), col = [CHOCHIN[0] + (K.warm[0] - CHOCHIN[0]) * lit, CHOCHIN[1] + (K.warm[1] - CHOCHIN[1]) * lit, CHOCHIN[2] + (K.warm[2] - CHOCHIN[2]) * lit];
  p.add(BALL, 0, -0.36, 0, 0.13, 0.15, 0.13, col, lit > 0.05 ? GLOW : MATTE, 0, lit);
  p.add(CYL, 0, -0.54, 0, 0.14, 0.04, 0.14, K.dark);
  if (lit > 0.02) p.glow(0, -0.36, 0, 1.6, K.warm, 0.7 * lit);
  p.pop();
}
// A sky skiff, bow toward +z: a lacquered hull riding its own small cloud, a battened junk sail brushed with an ensō,
// paper lanterns fore and aft, and an agent at the tiller. `o.sail` swings the sail about the mast; pitch and roll bank it.
export function skyBoat(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, night = o.night ?? 0, [hull, trim, sail] = pick(SKIFFS, v), ph = v * 23;
  p.frame(x, y, z, yaw, 1, ph).anchor(x, z, y - 1);
  // The cloud it rides: billowing under the keel and spilling a little over the sides.
  for (let i = 0; i < 9; i++) {
    const u = i / 8, bz = -2 + u * 4, bx = Math.sin(i * 2.3) * 0.45, b = Math.sin(t * 0.8 + i * 1.7) * 0.06, r = 0.55 + 0.3 * Math.sin(u * PI);
    p.add(BALL, bx, -0.52 + b, bz, r * 1.25, r * 0.5, r, o.puff ?? K.white, PUFF);
  }
  p.push(0, 0, 0, 0, o.pitch ?? 0, o.roll ?? 0);
  p.add(TORUS, 0, 0.44, 0, 1.75, 4.3, 1.5, trim, MATTE, 0, 0, 0, HALF);
  p.add(TORUS, 0, 0.28, 0, 1.56, 3.9, 1.4, hull, MATTE, 0, 0, 0, HALF);
  p.add(TORUS, 0, 0.12, 0, 1.2, 3.2, 1.3, hull, MATTE, 0, 0, 0, HALF);
  p.add(TORUS, 0, -0.03, 0, 0.74, 2.3, 1.2, hull, MATTE, 0, 0, 0, HALF);
  p.add(BALL, 0, 0.06, 0, 0.46, 0.2, 1.4, hull);
  p.add(BALL, 0, 0.12, 0, 0.55, 0.04, 1.55, K.plank);
  for (const [tz, tw] of [[-1.1, 1.1], [0.9, 1.15]]) p.add(BOX, 0, 0.32, tz, tw, 0.05, 0.24, K.plank);
  // An upswept prow and stern, the bow pole carrying a lantern out ahead.
  p.seg(0, 0.3, 2.05, 0, 0.78, 2.3, 0.11, trim);
  p.add(BALL, 0, 0.82, 2.32, 0.08, 0.08, 0.08, trim);
  p.seg(0, 0.78, 2.3, 0, 1.25, 2.72, 0.035, CANE);
  chochin(p, 0, 1.25, 2.74, night, t * 1.1 + ph);
  p.seg(0, 0.3, -2.05, 0, 0.7, -2.22, 0.1, trim);
  p.add(BOX, 0, -0.05, -2.2, 0.05, 0.55, 0.42, K.oak);
  const tiller = Math.sin(t * 0.21 + ph) * 0.12;
  p.seg(0, 0.62, -2.15, 0.3 + tiller * 0.4, 0.56, -1.25, 0.04, K.oak);
  p.seg(0, 0.7, -2.22, 0, 1.6, -2.3, 0.03, CANE);
  chochin(p, 0, 1.6, -2.32, night, t * 0.9 + ph + 2);
  // The mast and a junk sail of five battened panels, swollen a little where the air fills it.
  const mz = 0.6;
  p.seg(0, 0.1, mz, 0, 3.7, mz, 0.08, CANE);
  p.add(BALL, 0, 3.74, mz, 0.05, 0.05, 0.05, K.brass);
  p.push(0, 0, mz, o.sail ?? 0);
  const fill = 0.1 + 0.03 * Math.sin(t * 0.7 + ph);
  for (let k = 0; k < 5; k++) {
    const y0 = 1.0 + k * 0.5, w = 1.85 - k * 0.12, belly = fill * Math.sin(((k + 0.5) / 5) * PI);
    p.add(BOX, belly, y0 + 0.25, -w / 2 + 0.15, 0.025, 0.5, w, sail);
    p.seg(0, y0, 0.25, 0, y0, -w + 0.05, 0.03, K.oak);
  }
  p.seg(0, 3.5, 0.25, 0, 3.5, -1.2, 0.03, K.oak);
  // An ensō brushed on both faces: heavy where the brush lands, drying to a broken tail short of closing.
  for (let i = 0; i < 40; i++) {
    const u = i / 39, th = 1.9 + u * 5.3, ey = 2.25 + 0.6 * Math.sin(th), ez = -0.74 + 0.6 * Math.cos(th);
    const k = Math.min(4, Math.max(0, Math.floor((ey - 1) / 0.5))), bx = fill * Math.sin(((k + 0.5) / 5) * PI);
    const w = 0.16 * (0.75 + 0.25 * Math.sin(PI * Math.min(1, u * 4))) * (1 - 0.45 * u) * (u > 0.86 && i % 2 ? 0.45 : 1);
    for (const sx of [-1, 1]) p.add(BALL, bx + sx * 0.022, ey, ez, 0.01, w, w, SAIL_INK);
  }
  p.pop();
  // The agent at the helm, one hand on the tiller.
  if (o.crew) {
    RIG.hy = HELM.hy; RIG.hz = 0; RIG.lean = HELM.lean + Math.sin(t * 0.5 + ph) * 0.03;
    for (let i = 0; i < 6; i++) { RIG.feet[i] = HELM.feet[i]; RIG.hands[i] = HELM.hands[i]; }
    RIG.hands[0] += tiller * 0.4;
    RIG.knee[0] = HELM.knee[0]; RIG.knee[1] = HELM.knee[1]; RIG.knee[2] = HELM.knee[2];
    p.push(0, 0, -1.55);
    person(p, 0, 0, 0, 0, o.crew, { frame: false, rig: RIG, t, headYaw: Math.sin(t * 0.13 + ph) * 0.5 });
    p.pop();
  }
  p.pop();
  return p;
}

// A flying carpet, front toward +z: a kilim riding the warm air off the dunes with a ripple running down it to the
// tasselled tail, an agent sat near the front with a dallah and a cup beside them, and a brass lantern lit after dark.
export function flyingCarpet(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, night = o.night ?? 0, ph = v * 31;
  const a = pick(KILIM, v), b = pick(KILIM, (v * 7.3) % 1), c = pick(KILIM, (v * 3.1 + 0.5) % 1);
  const W = 1.5, L = 2.6, N = 12, cuts = o.corner ? 3 : 1, dz = L / (N * cuts);
  p.frame(x, y, z, yaw, 1, ph).anchor(x, z, y - 1);
  p.push(0, 0, 0, 0, o.pitch ?? 0, o.roll ?? 0);
  // u runs from the front edge (0) to the tail (1): still under the rider, swelling and flapping toward the back.
  const wave = u => 0.16 * u * u * Math.sin(u * 5.2 - t * 3.1 + ph) + 0.04 * u * Math.sin(t * 1.3 + ph);
  // Finer strips where the gust twists the tail around its left seam, keeping the woven layers together.
  const twist = u => o.corner ? 0.56 * o.corner * sstep(0.5, 1, u) : 0;
  for (let i = 0; i < N * cuts; i++) {
    const k = Math.floor(i / cuts), u0 = i / (N * cuts), u1 = (i + 1) / (N * cuts);
    const r0 = twist(u0), r1 = twist(u1), roll = (r0 + r1) / 2;
    const y0 = wave(u0) + W / 2 * Math.sin(r0), y1 = wave(u1) + W / 2 * Math.sin(r1);
    let zm = L / 2 - (u0 + u1) / 2 * L, ym = (y0 + y1) / 2;
    const pitch = -Math.atan2(y0 - y1, dz), len = Math.hypot(dz, y0 - y1) + 0.02;
    if (roll) { p.push(W / 2 * (Math.cos(roll) - 1), ym, zm, 0, 0, roll); ym = zm = 0; }
    // Border, field and a stepped medallion woven through the middle third.
    p.add(BOX, 0, ym, zm, W, 0.035, len, a, WOOL, 0, 0, 0, pitch);
    if (k > 0 && k < N - 1) p.add(BOX, 0, ym + 0.012, zm, W * 0.76, 0.035, len, b, WOOL, 0, 0, 0, pitch);
    const m = 1 - Math.abs(k + 0.5 - N / 2) / (N * 0.3);
    if (m > 0) p.add(BOX, 0, ym + 0.022, zm, W * 0.5 * m, 0.035, len, c, WOOL, 0, 0, 0, pitch);
    if (roll) p.pop();
  }
  // Tassels: forward ones hang still; the tail's stream out behind.
  const yt = wave(1), tail = twist(1);
  for (let k = 0; k < 6; k++) {
    const tx = -W / 2 + 0.1 + k * (W - 0.2) / 5, f = Math.sin(t * 5 + k * 1.3 + ph) * 0.06;
    p.seg(tx, 0, L / 2, tx, -0.08, L / 2 + 0.12, 0.025, K.cream, WOOL);
    const x = (tx + W / 2) * Math.cos(tail) - W / 2, y = yt + (tx + W / 2) * Math.sin(tail);
    p.seg(x, y, -L / 2, x, y + f - 0.03, -L / 2 - 0.22, 0.025, K.cream, WOOL);
  }
  // The rider, cross-legged and looking about, with the coffee at their knee.
  dallah(p, 0.48, 0.02, 0.55, 0.6, 0.8);
  p.add(CYL, 0.38, 0.05, 0.82, 0.05, 0.05, 0.05, K.cream);
  if (o.crew) {
    p.push(0, 0.03, 0.25);
    person(p, 0, 0, 0, 0, o.crew, { frame: false, pose: "sit", t, trail: o.trail });
    p.pop();
  }
  const lit = Math.min(night * 1.5, 1);
  if (lit > 0.02) brassLantern(p, -0.55, 0.55, 0.95, 0.75, LANTERN_GLASS[0], 0);
  if (lit > 0.02) p.add(CYL, -0.55, 0.28, 0.95, 0.02, 0.56, 0.02, K.brass);
  p.pop();
  return p;
}
// A sky lantern: a paper bag drawn tight over a wire hoop, a small flame inside lifting it.
export function skyLantern(p, x, y, z, s, lit, col = K.warm) {
  p.frame(x, y, z, 0, s);
  p.add(CYL, 0, 0.36, 0, 0.44, 0.62, 0.44, col, GLOW, 0, Math.min(1, lit * 1.3));
  p.add(BALL, 0, 0.67, 0, 0.22, 0.1, 0.22, col, GLOW, 0, Math.min(1, lit * 1.3));
  p.add(TORUS, 0, 0.06, 0, 0.42, 0.42, 0.3, K.dark, MATTE, 0, 0, 0, HALF);
  p.add(BALL, 0, 0.16, 0, 0.07, 0.1, 0.07, K.bulb, GLOW, 0, lit);
  p.glow(0, 0.36, 0, 3.4 * s, col, Math.min(1, lit * 1.15));
}

// ---- dressing a chunk -------------------------------------------------------------
// The fold keeps a few ewes and a lamb in its pen.
const PEN = [[-1.4, 0.4, 0.6], [1.3, 0.7, -2.2], [-0.2, 1.6, 2.6], [0.6, -0.1, 1.1, true]];
function penned(p, st) {
  const L = stationLayout(st);
  if (!L.pen) return;
  const [px, pz, pr] = L.pen, c = Math.cos(L.face), s = Math.sin(L.face);
  PEN.forEach(([lx, lz, turn, lamb], n) => {
    const x = px + c * lx + s * lz, z = pz - s * lx + c * lz;
    p.movers.push({ k: "sheep", id: `${p.key}:pen${n}`, x, z, yaw: L.face + turn, home: [px, pz], pen: [px, pz, pr], lamb: !!lamb, v: (n * 0.37 + 0.11) % 1 });
  });
}
// A fallen block of sandstone at the cliff foot, dark where the sea wets it.
function skerry(p, it) {
  const R = rng(hash3((it.x * 7) | 0, (it.z * 7) | 0, 65)), y = Math.min(ground(it.x, it.z), SEA_Y + 0.7);
  p.frame(it.x, y, it.z, it.yaw, it.s, it.v * 5);
  p.add(LUMP, 0, 0.1, 0, 1, 0.55 + R() * 0.4, 0.8, shade(K.sandstone, 0.72 + R() * 0.16), STONE);
  if (R() < 0.55) p.add(LUMP, 0.85, -0.05, 0.35, 0.55, 0.42, 0.5, shade(K.sandstone, 0.66 + R() * 0.16), STONE, 0, 0, R() * 3);
}
// A fishing coble at anchor, creels stacked aft and a marker buoy off the bow.
function coble(p, it) {
  const v = it.v ?? 0;
  boat(p, it.x, it.z, it.yaw, { v, y: SEA_Y });
  p.frame(it.x, SEA_Y + 0.12, it.z, it.yaw, 1, v * 9);
  for (const [cx, cz, cy] of [[-0.25, -0.95, 0.08], [0.25, -0.95, 0.08], [0, -0.95, 0.38]]) {
    p.add(BOX, cx, cy, cz, 0.44, 0.28, 0.52, C("#6d5a44"));
    p.add(BOX, cx, cy + 0.15, cz, 0.38, 0.03, 0.46, C("#c8b27e"));
  }
  p.seg(0, 0.2, 1.5, 0.4, -0.1, 3.4, 0.02, K.rope);
  p.add(BALL, 0.45, -0.1, 3.5, 0.2, 0.17, 0.2, K.red);
  p.seg(0.45, 0, 3.5, 0.45, 0.7, 3.5, 0.025, K.dark);
  p.add(BOX, 0.58, 0.6, 3.5, 0.24, 0.16, 0.02, K.red);
}
const STILL = { tree, pine, gorse, rock, bale, cottage, coble, skerry, stone: standingStone, heath: (p, it) => heather(p, it.x, it.z, 1 + Math.floor(it.v * 9)), birch: (p, it) => birch(p, it.x, it.z, it.s, it.v),
  grass, susuki, drift, maple, bamboo, hydrangea, folly, palm, acacia, scrub, dunegrass, hoodoo, tent, hearth };
const MOVERS = new Set(["bike", "sheep", "cow", "pony", "boat", "duck", "wanderer", "fox", "hare", "deer", "heron", "camel", "fennec", "oryx"]);
// Builders lent by other modules (fete.js lays out the gatherings), keyed like STILL. Each may leave a gathering in
// p.gathers for the living world to people.
export const EXTRA = {};
// Everything that stands still in a chunk, plus what the living world needs from it.
export function buildStatic(chunk, items = chunkContent(chunk)) {
  const p = new Parts(256).reset(chunk.ox, chunk.oz);
  p.key = `${chunk.cx},${chunk.cz}`; p.movers = []; p.bridges = []; p.stations = []; p.studies = []; p.marks = []; p.gathers = [];
  GRID = chunk.grid; ROOMS = p.rooms;
  try {
    items.forEach((it, i) => {
      if (it.k === "folly" || it.k === "cottage" || it.k === "tent") p.marks.push(it);
      if (it.k === "blossom") tree(p, it, true);
      else if (STILL[it.k]) STILL[it.k](p, it);
      else if (it.k === "bridge") { bridge(p, it); p.bridges.push(it); }
      else if (it.k === "station") { station(p, it); p.stations.push(it.st); penned(p, it.st); }
      else if (it.k === "study") { study(p, it); p.studies.push(it.st); }
      else if (EXTRA[it.k]) EXTRA[it.k](p, it);
      else if (MOVERS.has(it.k)) p.movers.push({ ...it, id: `${p.key}:${i}` });
    });
  } finally {
    GRID = null; ROOMS = null;
  }
  return p;
}

// The furniture of the glen, lent to the rooms behind the doors (indoors.js).
export {
  K, shade, pick, wash, picture, SPINES, LEAVES, FLOWERS, ground, bookcase, wingback, bistro, table, laptop, bench, lampPost,
  chair, dress, noticeBoard, anvil, forge, teaTable, chalkboard, bunting, garland, rocker, deckchair, lectern, salonChair, easel,
  desk, raisedBed, beanPoles, hen, hive, weekBoard, cafeTable, tripod, cartWheel, brassLantern, dallah, kilim, cushion,
  palm, footing8, KILIM, LANTERN_GLASS, wheel, DRIVE,
};
