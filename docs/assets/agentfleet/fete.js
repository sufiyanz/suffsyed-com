// The gatherings of AIternia: the souk in the Sands and the picnics out on the green, where agents who once worked for
// a living now do the thing they always meant to do once the work was done. Each is laid out with its chunk (an `EXTRA`
// builder run by buildStatic), leaving behind where its people sit; `makeScene` then brings those people to life, each at
// their own small business, talking among themselves in little circles that turn to look at whoever is speaking.
import { MESH, MAT } from "./render.js";
import {
  EXTRA, person, puff, lookOf, C, flyingCarpet, K, shade, pick, brassLantern, dallah, kilim, cushion, palm, ground, KILIM, LANTERN_GLASS,
  bunting, table, PLAYER,
} from "./models.js";

const { BALL, LUMP, BOX, CYL, CONE, ROOF, TORUS } = MESH;
const { MATTE, LEAF, WOOL, STONE, GLOW } = MAT;
const PI = Math.PI, TAU = 2 * PI, HALF = PI / 2, D = PI / 180;
const ease = (a, b, k) => a + (b - a) * Math.min(1, k);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const hashOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const fwdOf = p => 2 * Math.atan2(p.q[1], p.q[3]);

const LIME = C("#ecdfc4"), TERRA = C("#c47a52"), MUD = C("#d6ad7c"), BURLAP = C("#b8956a");
const ZELLIGE = [C("#2f7f86"), C("#f1e6cc"), C("#d4a23c"), C("#36589e")];
const STRIPES = [
  [C("#c8553d"), C("#f1e2c4")], [C("#2f7f86"), C("#efe3c8")], [C("#d9a33a"), C("#8a3b2e")], [C("#4d63a6"), C("#f1e2c4")],
  [C("#7a4a7a"), C("#e8c87a")],
];
const SPICE = [C("#e0a526"), C("#b8382a"), C("#7a2436"), C("#6f8a3a"), C("#8a5a32"), C("#d97a2a"), C("#3a3430")];
const JAR = [C("#9fd8e8"), C("#f6c56b"), C("#c7a6f0"), C("#a8e6b0"), C("#f4a3b4")];
const LAMB = C("#7a4a32"), ONION = C("#efe1c4"), PEPPER = C("#c8402e"), CHILI = C("#5c8a3a");
const BAKLAVA = C("#d8a44a"), PISTACHIO = C("#8bb04a"), DATE = C("#5a2e1c"), KUNAFA = C("#e08a2a");
const FOAM = C("#e4f3f2"), WATERBALL = C("#8ccbd6"), POOL = C("#5fa3ad"), HOSE = C("#3a5a7a");
const CHECK = [[C("#c8553d"), C("#f3ead8")], [C("#3f6e9e"), C("#f3ead8")], [C("#5c8a4a"), C("#f3ead8")], [C("#d9a33a"), C("#f3ead8")]];
const POT = [C("#f1e6cc"), C("#9cc3c9"), C("#e8b4a0"), C("#c9d6a3")];
const FRUIT = [C("#c8402e"), C("#e98a2a"), C("#8bb04a"), C("#e2c23c")];

// One breath of wind, from the western stalls past the grill to the gate. Time stands at zero under reduced motion.
export function soukGust(t, delay) {
  if (!t) return 0;
  const u = t % 12 - 1 - delay;
  return sstep(0, 0.64, u) * (1 - sstep(0.64, 1.95, u));
}

// The poles stay in the chunk. Leave the cloth and its pointed fringe for the moving scene.
function canopy(p, g, w, yBack, yFront, z0, z1, cols) {
  g.awnings.push({ origin: p.world(0, 0, 0), yaw: fwdOf(p), w, yBack, yFront, z0, z1, cols });
}
function awning(p, { origin, yaw, w, yBack, yFront, z0, z1, cols }, gust) {
  p.frame(...origin, yaw, 1, 0.4);
  yFront += gust * Math.min(0.53, (z1 - z0) * 0.36);
  const n = Math.max(4, Math.round(w / 0.45)), sw = w / n, zm = (z0 + z1) / 2, ym = (yBack + yFront) / 2;
  const pitch = Math.atan2(yBack - yFront, z1 - z0), len = Math.hypot(z1 - z0, yBack - yFront);
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + (k + 0.5) * sw, flip = gust * (1.04 + 0.17 * Math.sin(k * 1.6));
    p.add(BOX, x, ym, zm, sw + 0.005, 0.035, len, cols[k % 2], WOOL, 0, 0, 0, pitch);
    p.add(BOX, x, yFront - 0.1 * Math.cos(flip), z1 + 0.01 + 0.1 * Math.sin(flip), sw * 0.62, sw * 0.62, 0.02, cols[k % 2], WOOL, 0.12, 0, 0, -flip, PI / 4);
  }
}
// A market stall facing local +z: four poles, an awning, a cloth hung at the back and (most of them) a counter.
function booth(p, g, v, o = {}) {
  const st = pick(STRIPES, v), W = o.w ?? 3.2;
  for (const sx of [-1, 1]) {
    p.add(CYL, sx * W / 2, 0, 1.05, 0.09, 2.36, 0.09, K.wood);
    p.add(CYL, sx * W / 2, 0, -1.3, 0.09, 2.78, 0.09, K.wood);
    p.solid(sx * W / 2, 1.05, 0.12);
  }
  canopy(p, g, W + 0.3, 2.78, 2.34, -1.4, o.rolled ? -0.48 : 1.16, st);
  if (o.rolled) for (const sx of [-1, 1]) p.seg(sx * W / 2, 2.34, -0.48, sx * W / 2, 2.34, 1.05, 0.05, K.wood);
  if (o.back !== false) p.add(BOX, 0, 1.32, -1.32, W - 0.1, 2.3, 0.04, pick(KILIM, v), WOOL);
  if (o.counter !== false) {
    p.add(BOX, 0, 0.45, 0.72, W - 0.5, 0.9, 0.5, K.wood);
    p.add(BOX, 0, 0.92, 0.72, W - 0.3, 0.06, 0.62, K.plank);
    p.add(BOX, 0, 0.5, 0.98, W - 0.7, 0.66, 0.02, pick(KILIM, (v * 5.1) % 1), WOOL);
    p.block(0, -0.25, W / 2 + 0.1, 1.15);
  } else p.block(0, -1.15, W / 2 + 0.1, 0.32);
}
function hookah(p, x, y, z, col) {
  p.add(BALL, x, y + 0.16, z, 0.15, 0.16, 0.15, col, STONE);
  p.add(CYL, x, y + 0.28, z, 0.07, 0.36, 0.07, K.brass, STONE);
  p.add(BALL, x, y + 0.47, z, 0.06, 0.05, 0.06, K.brass, STONE);
  p.add(CYL, x, y + 0.6, z, 0.26, 0.02, 0.26, K.brass, STONE);
  p.add(CYL, x, y + 0.62, z, 0.1, 0.07, 0.1, TERRA);
  p.add(BALL, x, y + 0.7, z, 0.045, 0.025, 0.045, K.ember, GLOW, 0, 1);
  p.glow(x, y + 0.72, z, 0.3, K.ember, 0.6);
  const w = p.world(x, y + 0.3, z);
  return { x: w[0], y: w[1], z: w[2] };
}
function jar(p, x, y, z, h, col, s = 1) {
  p.add(CYL, x, y, z, 0.2 * s, h, 0.2 * s, col, GLOW, 0, 1);
  p.add(BALL, x, y + h * 0.5, z, 0.05 * s, 0.05 * s, 0.05 * s, K.cream, GLOW, 0, 1);
  p.add(CYL, x, y + h, z, 0.15 * s, 0.04, 0.15 * s, K.wood);
  p.glow(x, y + h * 0.5, z, 0.45 * s, col, 0.5);
}

// Souk al-Baqi: a round walled market at the edge of the Sands, open to the crossing by a pointed gate. A fountain in
// the middle holds a ball of water up in the air; lantern strings cross over it; the stalls stand around the wall.
EXTRA.souk = function souk(p, it) {
  const f = it.f, h = f.h, R = 11.2, seats = [], palms = [], hover = [];
  const g = { kind: "souk", id: "souk", name: f.name, x: it.x, y: h + 0.03, z: it.z, yaw: it.yaw, r: f.r, seats, hover, awnings: [] };
  const at = (lx, ly, lz) => { const w = p.world(lx, ly, lz); return { x: w[0], y: w[1], z: w[2] }; };
  const seat = (role, act, lx, lz, lyaw, ly = 0.03) => seats.push({ role, act, ...at(lx, ly, lz), yaw: fwdOf(p) + lyaw });
  // At the grill the fountain can be outside the painted window. Each stall needs its own anchor.
  const stall = (deg, fn) => {
    const a = deg * D;
    p.push(R * Math.sin(a), 0, R * Math.cos(a), a + PI).pin();
    fn(((deg + 360) % 97) / 97);
    p.pop().pin();
  };
  let r = 9031;
  const rnd = () => ((r = Math.imul(r ^ (r >>> 15), 2246822507) >>> 0), (r % 1000) / 1000);
  p.frame(it.x, h, it.z, it.yaw, 1, 0.4);

  // The floor: lime plaster, a terracotta round about the fountain and a ring of zellige stars.
  p.add(CYL, 0, -0.27, 0, 28.6, 0.3, 28.6, LIME, STONE);
  p.add(CYL, 0, -0.25, 0, 9.6, 0.3, 9.6, TERRA, STONE);
  for (let k = 0; k < 48; k++) {
    const a = ((k + 0.5) / 48) * TAU;
    p.add(BOX, 4.45 * Math.sin(a), 0.055, 4.45 * Math.cos(a), 0.42, 0.02, 0.42, ZELLIGE[k % 4], STONE, 0, 0, a + PI / 4);
  }
  // The fountain: an octagon of tiled walls round a pool, a pillar and a basin. The water it lifts is the living world's.
  for (let k = 0; k < 8; k++) {
    const a = (k * PI) / 4, x = 1.8 * Math.sin(a), z = 1.8 * Math.cos(a);
    p.add(BOX, x, 0.3, z, 1.52, 0.55, 0.26, ZELLIGE[k % 2 ? 0 : 3], STONE, 0, 0, a);
    p.add(BOX, x, 0.6, z, 1.58, 0.06, 0.36, LIME, STONE, 0, 0, a);
  }
  p.add(CYL, 0, 0.05, 0, 3.4, 0.42, 3.4, POOL);
  p.add(CYL, 0, 0, 0, 0.45, 1.22, 0.45, LIME, STONE);
  p.add(CYL, 0, 1.18, 0, 1.3, 0.12, 1.3, ZELLIGE[0], STONE);
  p.add(CYL, 0, 1.24, 0, 1.1, 0.07, 1.1, WATERBALL);
  p.solid(0, 0, 2.15);
  g.fountain = at(0, 1.3, 0);

  // The wall, crenellated, a band of blue along its inside; open at the gate (+z) and at a gap on either side.
  for (let k = 0; k < 60; k++) {
    const deg = (k + 0.5) * 6 - 180, a = deg * D;
    if (Math.abs(deg) < 10 || Math.abs(Math.abs(deg) - 90) < 4) continue;
    const x = 14 * Math.sin(a), z = 14 * Math.cos(a), c = shade(MUD, 0.95 + 0.1 * rnd());
    p.pin(x, z).add(BOX, x, 1.1, z, 1.5, 2.2, 0.6, c, STONE, 0, 0, a);
    p.add(BOX, x * 0.978, 1.62, z * 0.978, 1.5, 0.12, 0.02, ZELLIGE[0], STONE, 0, 0, a);
    p.add(BOX, x, 2.34, z, 0.55, 0.32, 0.6, c, STONE, 0, 0, a);
    p.add(BOX, x, 2.56, z, 0.28, 0.14, 0.6, c, STONE, 0, 0, a);
    p.block(x, z, 0.78, 0.32, a);
  }
  // The gate: two round piers and a pointed arch with a lantern hung at its crown.
  p.pin(0, 14);
  const w = 14 * Math.sin(12 * D);
  for (const s of [-1, 1]) {
    const x = s * w, z = Math.sqrt(196 - x * x);
    p.add(CYL, x, 0, z, 0.8, 3.3, 0.8, MUD, STONE);
    p.add(BOX, x, 3.35, z, 0.95, 0.12, 0.95, LIME, STONE, 0, 0, s * 12 * D);
    p.solid(x, z, 0.45);
    const rr = w * 1.2, xc = -s * w * 0.2, top = Math.acos(0.2 / 1.2);
    let px = x, py = 3.3;
    for (let i = 1; i <= 8; i++) {
      const phi = (top * i) / 8, nx = xc + s * rr * Math.cos(phi), ny = 3.3 + 0.45 * rr * Math.sin(phi);
      p.seg(px, py, Math.sqrt(196 - px * px), nx, ny, Math.sqrt(196 - nx * nx), 0.36, MUD, STONE);
      px = nx; py = ny;
    }
  }
  brassLantern(p, 0, 4.75, 14, 1.3, LANTERN_GLASS[0], 0.25);
  p.lamp(0, 12.5, 7, 0.8);
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const a = (s * 90 + e * 6) * D, x = 14 * Math.sin(a), z = 14 * Math.cos(a);
    p.pin(x, z);
    p.add(CYL, x, 0, z, 0.72, 2.8, 0.72, MUD, STONE);
    p.add(CONE, x, 2.8, z, 0.72, 0.5, 0.72, MUD, STONE);
    p.solid(x, z, 0.4);
  }

  // Lantern strings from four poles, along the sides and corner to corner over the fountain.
  p.pin();
  const poles = [[2.77, 6.86], [-2.77, 6.86], [-2.77, -6.86], [2.77, -6.86]];
  for (const [x, z] of poles) {
    p.add(CYL, x, 0, z, 0.12, 4.3, 0.12, K.wood);
    p.add(BALL, x, 4.32, z, 0.07, 0.07, 0.07, K.brass, STONE);
    p.solid(x, z, 0.15);
  }
  let li = 0;
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]]) {
    const [x0, z0] = poles[i], [x1, z1] = poles[j], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(4, Math.round(L / 1.1)), sag = 0.05 * L;
    let px = x0, py = 4.2, pz = z0;
    for (let k = 1; k <= n; k++) {
      const u = k / n, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u, y = 4.2 - sag * 4 * u * (1 - u);
      p.seg(px, py, pz, x, y, z, 0.015, K.dark);
      if (k < n && k % 2 === 1) brassLantern(p, x, y, z, 0.62, pick(LANTERN_GLASS, (li++ * 0.37) % 1), 0.35);
      px = x; py = y; pz = z;
    }
  }
  // Two date palms by the side gaps (drawn last, each in its own frame) and four potted orange trees.
  for (const s of [-1, 1]) { const q = at(s * 6, 0, 0); palms.push({ x: q.x, z: q.z, yaw: s * 1.3, v: s > 0 ? 0.71 : 0.33, s: 0.9, lean: 0.08 }); }
  for (const deg of [40, -40, 140, -140]) {
    const a = deg * D, x = 6 * Math.sin(a), z = 6 * Math.cos(a);
    p.add(CYL, x, 0, z, 0.7, 0.55, 0.7, TERRA);
    p.add(CYL, x, 0.5, z, 0.78, 0.08, 0.78, ZELLIGE[3]);
    p.add(CYL, x, 0.55, z, 0.08, 0.6, 0.08, K.wood);
    p.add(BALL, x, 1.42, z, 0.55, 0.5, 0.55, C("#3f6b3a"), LEAF, 0.15);
    for (let k = 0; k < 7; k++) {
      const b = k * 2.4 + deg, yy = 1.2 + 0.45 * Math.sin(k * 1.9);
      p.add(BALL, x + 0.5 * Math.sin(b), yy, z + 0.5 * Math.cos(b), 0.07, 0.07, 0.07, FRUIT[1], MATTE, 0.15);
    }
    p.solid(x, z, 0.45);
  }

  // The stalls, each turned to face the fountain.
  stall(180, v => {
    // The majlis: a raised floor of rugs under a canopy, bolsters at the back, a brass tray and two hookahs.
    p.add(BOX, 0, 0.08, -0.2, 4.8, 0.16, 3.4, K.wood);
    kilim(p, 0, -0.2, 0, 4.4, 3.0, 0.31, 0.17);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(CYL, sx * 2.3, 0.16, -0.2 + sz * 1.6, 0.1, 2.8, 0.1, K.wood);
    canopy(p, g, 5.0, 3.0, 2.78, -1.95, 1.55, STRIPES[0]);
    p.add(BOX, 0, 1.5, -1.86, 4.6, 2.6, 0.04, pick(KILIM, v), WOOL);
    for (let k = 0; k < 5; k++) p.add(BALL, -1.8 + k * 0.9, 0.38, -1.58, 0.42, 0.2, 0.18, pick(KILIM, k * 0.23 + 0.1), WOOL);
    p.add(CYL, 0, 0.16, 0.15, 0.08, 0.22, 0.08, K.brass);
    p.add(CYL, 0, 0.38, 0.15, 0.95, 0.03, 0.95, K.brass, STONE);
    for (let k = 0; k < 5; k++) p.add(CYL, 0.28 * Math.sin(k * 1.26), 0.41, 0.15 + 0.28 * Math.cos(k * 1.26), 0.06, 0.08, 0.06, K.tea);
    dallah(p, 0, 0.41, 0.15, 0.6, 0.75);
    g.hookahs = [hookah(p, -0.78, 0.16, 0.5, ZELLIGE[0]), hookah(p, 0.78, 0.16, 0.5, C("#8a3b5a"))];
    for (const [x, z] of [[-1.3, -0.35], [1.3, -0.35], [0, -0.95]]) cushion(p, x, z, 0, (x + 2) * 0.23, 0.24);
    seat("hookah-1", "hookah", -1.3, -0.35, 1.2, 0.2);
    seat("hookah-2", "hookah", 1.3, -0.35, -1.2, 0.2);
    seat("kahwa", "listen", 0, -0.95, 0, 0.2);
    seat("pour", "pour", 0.55, 1.15, PI + 0.35, 0.19);
    p.block(0, -0.2, 2.45, 1.75);
  });
  stall(145, v => {
    // The grill: a long mangal of coals with the skewers across it, bread stacked on a table beside.
    booth(p, g, v, { counter: false, rolled: true });
    for (const sx of [-0.85, 0.85]) for (const sz of [0.05, 0.4]) p.seg(sx, 0, sz, sx, 0.68, sz, 0.05, K.iron);
    p.add(BOX, 0, 0.78, 0.22, 1.9, 0.22, 0.42, K.iron, STONE);
    for (let k = 0; k < 9; k++) p.add(BALL, -0.8 + k * 0.2, 0.89, 0.22 + 0.06 * Math.sin(k * 2.1), 0.075, 0.045, 0.075, K.ember, GLOW, 0, 1);
    for (let k = 0; k < 6; k++) {
      const x = -0.65 + k * 0.26;
      p.add(BOX, x, 0.97, 0.22, 0.015, 0.015, 0.8, K.iron);
      for (let j = 0; j < 5; j++) p.add(BALL, x, 0.97, 0.05 + j * 0.085, 0.045, 0.038, 0.038, [LAMB, ONION, LAMB, PEPPER, LAMB][(j + k) % 5]);
    }
    g.grillSmoke = p.world(0.68, 1.0, 0.22);
    p.glow(0, 0.95, 0.22, 1.3, K.ember, 0.7);
    p.lamp(0, 0.6, 5, 0.6);
    p.add(BOX, 1.3, 0.38, -0.55, 0.7, 0.76, 0.6, K.wood);
    for (let k = 0; k < 5; k++) p.add(CYL, 1.3, 0.77 + k * 0.025, -0.55, 0.42, 0.022, 0.42, shade(K.straw, 1 - k * 0.03));
    p.add(CYL, 1.3, 0.9, -0.3, 0.12, 0.2, 0.12, CHILI);
    g.grill = at(0, 0.95, 0.22);
    seat("grill", "grill", 0, -0.45, 0);
    seat("fan", "fan", -1.35, 0.3, HALF);
  });
  stall(120, v => {
    // Spices heaped in bowls on the counter and in open sacks before it.
    booth(p, g, v);
    for (let k = 0; k < 7; k++) {
      const x = -1.2 + k * 0.4;
      p.add(CYL, x, 0.95, 0.72, 0.34, 0.06, 0.34, K.wicker);
      p.add(CONE, x, 0.99, 0.72, 0.3, 0.22 + 0.06 * ((k * 7) % 3), 0.3, SPICE[k]);
    }
    for (let k = 0; k < 4; k++) {
      const x = -1.1 + k * 0.73;
      p.add(CYL, x, 0, 1.38, 0.44, 0.5, 0.44, BURLAP, WOOL);
      p.add(TORUS, x, 0.5, 1.38, 0.44, 0.44, 0.35, BURLAP, WOOL, 0, 0, 0, HALF);
      p.add(CONE, x, 0.5, 1.38, 0.38, 0.16, 0.38, SPICE[(k * 3 + 1) % 7]);
      p.solid(x, 1.38, 0.24);
    }
    for (const y of [1.35, 1.8]) {
      p.add(BOX, 0, y, -1.18, 2.8, 0.04, 0.22, K.plank);
      for (let k = 0; k < 7; k++) jar(p, -1.2 + k * 0.4, y + 0.02, -1.18, 0.18, SPICE[(k + (y > 1.5 ? 3 : 0)) % 7], 0.7);
    }
    seat("spice", "vendor", 0, -0.35, 0);
  });
  stall(64, v => {
    // Jars of tokens no one ever spent, glowing softly, a few to a shelf.
    booth(p, g, v);
    for (let k = 0; k < 6; k++) jar(p, -1.1 + k * 0.44, 0.95, 0.72, 0.26 + 0.08 * (k % 3), JAR[k % 5]);
    for (const y of [1.3, 1.75]) {
      p.add(BOX, 0, y, -1.18, 2.8, 0.04, 0.22, K.plank);
      for (let k = 0; k < 7; k++) jar(p, -1.2 + k * 0.4, y + 0.02, -1.18, 0.2, JAR[(k + 2) % 5], 0.7);
    }
    seat("tokens", "vendor", 0, -0.35, 0);
    seat("haggle", "haggle", 0.2, 1.9, PI);
  });
  stall(38, v => {
    // Sweets: baklava in diamonds, a round of kunafa, dates piled high, little ribboned boxes.
    booth(p, g, v);
    p.add(CYL, -0.8, 0.95, 0.72, 0.72, 0.03, 0.72, K.brass, STONE);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const x = -0.8 + (i - 1) * 0.16, z = 0.72 + (j - 1) * 0.16;
      p.add(BOX, x, 1.0, z, 0.13, 0.05, 0.13, BAKLAVA, MATTE, 0, 0, PI / 4);
      p.add(BOX, x, 1.03, z, 0.04, 0.02, 0.04, PISTACHIO, MATTE, 0, 0, PI / 4);
    }
    p.add(CYL, 0.1, 0.95, 0.72, 0.62, 0.03, 0.62, K.brass, STONE);
    p.add(CYL, 0.1, 0.98, 0.72, 0.54, 0.06, 0.54, KUNAFA);
    p.add(CYL, 0.1, 1.04, 0.72, 0.4, 0.01, 0.4, PISTACHIO);
    for (let l = 0; l < 3; l++) for (let k = 0; k < 6 - l * 2; k++) {
      const a = (k / (6 - l * 2)) * TAU, rr = 0.18 - l * 0.07;
      p.add(LUMP, 0.9 + rr * Math.sin(a), 1.0 + l * 0.06, 0.72 + rr * Math.cos(a), 0.05, 0.035, 0.035, DATE, MATTE, 0, 0, a);
    }
    for (let k = 0; k < 4; k++) {
      const x = -1.0 + k * 0.6;
      p.add(BOX, x, 1.4, -1.18, 0.3, 0.2, 0.22, pick(STRIPES, k * 0.21)[0]);
      p.add(BOX, x, 1.4, -1.18, 0.04, 0.21, 0.23, K.gold);
    }
    p.add(BOX, 0, 1.28, -1.18, 2.8, 0.04, 0.24, K.plank);
    seat("sweets", "vendor", 0, -0.35, 0);
  });
  stall(-145, v => {
    // Rugs on a rail and in rolls, and three small ones hovering out front, as if trying themselves out.
    booth(p, g, v, { counter: false });
    p.seg(-1.5, 2.2, -0.9, 1.5, 2.2, -0.9, 0.05, K.wood);
    for (let k = 0; k < 3; k++) {
      const x = -1.0 + k, c = pick(KILIM, 0.17 + k * 0.29);
      p.add(BOX, x, 1.32, -0.9, 0.9, 1.72, 0.03, c, WOOL);
      p.add(BOX, x, 1.32, -0.88, 0.62, 1.4, 0.03, pick(KILIM, 0.6 + k * 0.13), WOOL);
      p.add(BOX, x, 1.32, -0.86, 0.3, 0.3, 0.03, c, WOOL, 0, 0, 0, 0, PI / 4);
    }
    for (const [y, z] of [[0.16, 0.4], [0.16, 0.74], [0.44, 0.57]]) p.add(CYL, -0.7, y, z, 0.3, 1.4, 0.3, pick(KILIM, y + z), WOOL, 0, 0, 0, 0, -HALF);
    p.solid(0, 0.57, 0.8);
    for (let k = 0; k < 3; k++) hover.push({ ...at(-1.05 + k * 1.05, 1.95 + 0.28 * k, 2.05), yaw: fwdOf(p) + (k - 1) * 0.3, v: 0.12 + k * 0.31 });
    seat("rugs", "host", 0.9, -0.2, -0.25);
  });
  stall(-120, v => {
    // Lanterns of every glass, hung along a rail and stood on the counter.
    booth(p, g, v);
    p.seg(-1.5, 2.1, 0.3, 1.5, 2.1, 0.3, 0.04, K.brass, STONE);
    for (let k = 0; k < 7; k++) brassLantern(p, -1.35 + k * 0.45, 2.1, 0.3, 0.7 + 0.25 * ((k * 5) % 3) / 2, pick(LANTERN_GLASS, (k * 0.29) % 1), 0.3);
    for (let k = 0; k < 3; k++) {
      const x = -0.9 + k * 0.9;
      p.add(CYL, x, 0.95, 0.72, 0.16, 0.06, 0.16, K.brass, STONE);
      p.add(BALL, x, 1.12, 0.72, 0.1, 0.13, 0.1, pick(LANTERN_GLASS, 0.5 + k * 0.2), GLOW, 0, 1);
      p.add(CONE, x, 1.24, 0.72, 0.16, 0.12, 0.16, K.brass, STONE);
      p.glow(x, 1.12, 0.72, 0.6, pick(LANTERN_GLASS, 0.5 + k * 0.2), 0.6);
    }
    seat("lamps", "vendor", 0, -0.35, 0);
  });
  stall(-64, v => {
    // The storyteller's dais under a parasol, with a rug and cushions for whoever stops to listen.
    p.add(CYL, 0, 0, -0.6, 2.0, 0.3, 2.0, LIME, STONE);
    p.add(CYL, 0, 0.3, -0.6, 1.9, 0.02, 1.9, ZELLIGE[3], STONE);
    p.add(CYL, 0.78, 0.3, -1.05, 0.06, 2.5, 0.06, K.wood);
    const st = pick(STRIPES, v);
    p.add(CONE, 0.78, 2.6, -1.05, 2.6, 0.5, 2.6, st[0], WOOL, 0.08);
    p.add(TORUS, 0.78, 2.6, -1.05, 2.6, 2.6, 0.12, st[1], WOOL, 0.08, 0, 0, HALF);
    kilim(p, 0, 1.25, 0.2, 2.8, 1.8, v, 0.04);
    cushion(p, -0.8, 1.3, 0.4, 0.2, 0.14);
    cushion(p, 0.8, 1.3, -0.4, 0.7, 0.14);
    seat("story", "story", 0, -0.6, 0, 0.32);
    seat("listen-1", "listen", -0.8, 1.3, 2.74, 0.12);
    seat("listen-2", "listen", 0.8, 1.3, -2.74, 0.12);
    p.solid(0, -0.6, 1.05);
  });
  stall(-38, v => {
    // Backgammon on a low table, played cross-legged on a rug in the shade.
    booth(p, g, v, { counter: false });
    kilim(p, 0, 0.6, 0, 2.6, 1.7, v, 0.04);
    p.add(BOX, 0, 0.13, 0.6, 0.62, 0.22, 0.86, K.wood);
    p.add(BOX, 0, 0.26, 0.6, 0.52, 0.04, 0.74, K.oak);
    p.add(BOX, 0, 0.285, 0.6, 0.46, 0.01, 0.68, K.cream);
    p.add(BOX, 0, 0.29, 0.6, 0.47, 0.02, 0.03, K.oak);
    for (let k = 0; k < 12; k++) for (const e of [-1, 1]) {
      const z = 0.6 + (k < 6 ? -0.31 + k * 0.05 : 0.06 + (k - 6) * 0.05);
      p.add(BOX, e * 0.13, 0.292, z, 0.18, 0.004, 0.03, k % 2 ? K.oxblood : K.ink);
    }
    for (let k = 0; k < 10; k++) {
      const e = k % 2 ? 1 : -1, z = 0.6 + (((k * 7) % 12) - 6) * 0.05 + 0.025;
      p.add(CYL, e * (0.18 - (k % 3) * 0.045), 0.292, z, 0.045, 0.018, 0.045, k % 4 < 2 ? K.cream : K.coal);
    }
    p.solid(0, 0.6, 0.45);
    g.board = at(0, 0.3, 0.6); g.boardYaw = fwdOf(p);
    seat("dice-1", "dice", -0.72, 0.6, HALF, 0.06);
    seat("dice-2", "dice", 0.72, 0.6, -HALF, 0.06);
  });
  g.carpet = { x: it.x, z: it.z, y: h + 5.4, r: 10 };
  p.gathers.push(g);
  for (const q of palms) palm(p, q);
};

// A picnic on the green: a checked blanket that follows the ground, a basket, fruit and sandwiches, a cake whose candle
// never goes out, a cup for each of them; the teapot pours by itself.
const PICNIC_POSES = ["tea", "sitread", "music", "knit", "sit"];
EXTRA.picnic = function picnic(p, it) {
  const y0 = ground(it.x, it.z), v = it.v, ck = pick(CHECK, v), seats = [], cups = [];
  p.frame(it.x, y0, it.z, it.yaw, 1, v * 9);
  const gy = (lx, lz) => { const w = p.world(lx, 0, lz); return ground(w[0], w[2]) - y0; };
  const NX = 6, NZ = 5, BW = 2.6, BD = 2.1, cw = BW / NX, cd = BD / NZ;
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const lx = -BW / 2 + (i + 0.5) * cw, lz = -BD / 2 + (j + 0.5) * cd;
    p.add(BOX, lx, gy(lx, lz) + 0.015, lz, cw + 0.01, 0.025, cd + 0.01, ck[(i + j) % 2], WOOL);
  }
  // The basket, its lid thrown back, a napkin spilling out.
  let x = -0.85, z = -0.5, y = gy(x, z);
  p.add(BOX, x, y + 0.17, z, 0.5, 0.3, 0.34, K.wicker, WOOL);
  p.add(BOX, x, y + 0.42, z - 0.25, 0.5, 0.3, 0.03, K.wicker, WOOL, 0, 0, 0, -0.45);
  p.add(TORUS, x, y + 0.32, z, 0.42, 0.42, 0.25, K.wicker, WOOL);
  p.add(BOX, x + 0.12, y + 0.33, z + 0.12, 0.22, 0.04, 0.22, ck[0], WOOL, 0, 0, 0.5, 0.3);
  // Fruit in a bowl, sandwiches on a plate.
  x = 0.65; z = -0.45; y = gy(x, z);
  p.add(CYL, x, y + 0.03, z, 0.38, 0.08, 0.38, POT[Math.floor(v * 4)]);
  for (let k = 0; k < 6; k++) p.add(BALL, x + 0.1 * Math.sin(k * 2.1), y + 0.13 + 0.03 * (k % 2), z + 0.1 * Math.cos(k * 2.1), 0.06, 0.06, 0.06, FRUIT[k % 4]);
  x = -0.7; z = 0.45; y = gy(x, z);
  p.add(CYL, x, y + 0.03, z, 0.42, 0.02, 0.42, K.cream);
  for (let k = 0; k < 3; k++) p.add(ROOF, x - 0.1 + k * 0.1, y + 0.05, z, 0.16, 0.12, 0.05, k % 2 ? K.straw : C("#e9d7a8"), MATTE, 0, 0, k * 0.4);
  // The cake, with one candle.
  x = 0.05; z = 0.45; y = gy(x, z);
  p.add(CYL, x, y + 0.03, z, 0.42, 0.02, 0.42, K.cream);
  p.add(CYL, x, y + 0.05, z, 0.3, 0.13, 0.3, C("#f3d6e0"));
  p.add(CYL, x, y + 0.18, z, 0.31, 0.03, 0.31, C("#fbf6ec"));
  for (let k = 0; k < 6; k++) p.add(BALL, x + 0.11 * Math.sin(k * 1.05), y + 0.22, z + 0.11 * Math.cos(k * 1.05), 0.022, 0.022, 0.022, FRUIT[0]);
  p.add(CYL, x, y + 0.21, z, 0.022, 0.1, 0.022, C("#a8d0e6"));
  p.add(BALL, x, y + 0.35, z, 0.018, 0.035, 0.018, C("#ffd27a"), GLOW, 0, 1);
  p.glow(x, y + 0.35, z, 0.35, K.warm, 0.9);
  // Places to sit round the edge, each with a cup set before it.
  const n = v > 0.4 ? 4 : 3, at = [[0, -1.3, 0], [0, 1.3, PI], [-1.55, 0.1, HALF], [1.55, -0.1, -HALF]];
  for (let i = 0; i < n; i++) {
    const [lx, lz, lyaw] = at[i], yy = gy(lx, lz), w = p.world(lx, yy, lz);
    seats.push({ role: `p${i}`, act: PICNIC_POSES[(i + Math.floor(v * 5)) % 5], x: w[0], y: w[1], z: w[2], yaw: fwdOf(p) + lyaw });
    const cx = lx * 0.62 + (i % 2 ? 0.25 : -0.25), cz = lz * 0.62, cy = gy(cx, cz);
    p.add(CYL, cx, cy + 0.03, cz, 0.13, 0.012, 0.13, K.cream);
    p.add(CYL, cx, cy + 0.04, cz, 0.08, 0.08, 0.08, POT[(i + 1) % 4]);
    const c = p.world(cx, cy + 0.12, cz);
    cups.push({ x: c[0], y: c[1], z: c[2] });
  }
  p.gathers.push({ kind: "picnic", id: `picnic:${Math.round(it.x)},${Math.round(it.z)}`, x: it.x, y: y0, z: it.z, yaw: it.yaw, r: 3, v, seats, cups, pot: POT[Math.floor(v * 7) % 4] });
};

// The Love-All Lawn: a grass court mown in stripes and chalked by hand (one line wanders), a daisy chain along the net
// tape. An umpire's pulpit under a parasol, a grass bank to watch from with a scoreboard over it that has only ever read
// love-all, the ball kid's basket at the net, strawberries, and a rug on the near side for whoever brought tea. Overhead
// hangs every ball that ever floated off, each under its own dandelion clock (the game draws those).
const MOWN = [C("#9cbb62"), C("#8cae56")], WORN = C("#b5b07a"), NETC = C("#33402f"), GREEN = C("#2f5a3a"), BOARD = C("#2c4634");
const FUZZ = C("#f3e49a"), FLUFF = C("#fbf7ec"), BERRY = C("#d23a3a"), LOVE = C("#d0473f"), BARLEY = C("#f0d488"), DAISY = C("#f2c230");
const PARASOL = [[C("#2f6a4a"), C("#f1e6cc")], [C("#7a3a6a"), C("#f1e6cc")], [C("#d9a33a"), C("#f3ead8")]];
// A garden parasol on its pole, its rim cut in scallops of two colours.
function parasol(p, x, y, z, H, R, col) {
  p.seg(x, y, z, x, y + H, z, 0.05, K.wood);
  p.add(CONE, x, y + H - 0.42, z, 2 * R, 0.5, 2 * R, col[0], MATTE, 0.08);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    p.add(CONE, x + R * 0.97 * Math.sin(a), y + H - 0.42, z + R * 0.97 * Math.cos(a), 0.55 * R, 0.16, 0.05, col[k % 2], MATTE, 0.08, 0, a, PI);
  }
  p.add(BALL, x, y + H + 0.1, z, 0.08, 0.08, 0.08, col[0]);
}
// A chalk line from one court point to another, put down by hand in short strokes; `wob` is how far it wanders.
function chalk(p, x0, z0, x1, z1, wob, seed) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 0.8)), nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
  let px = x0, pz = z0;
  for (let i = 1; i <= n; i++) {
    const u = i / n, o = i < n ? wob * (Math.sin(u * 9 + seed) + 0.5 * Math.sin(u * 23 + seed * 2)) : 0;
    const x = x0 + (x1 - x0) * u + nx * o, z = z0 + (z1 - z0) * u + nz * o, dx = x - px, dz = z - pz;
    p.add(BOX, (px + x) / 2, 0.045, (pz + z) / 2, 0.07, 0.012, Math.hypot(dx, dz) + 0.06, K.white, MATTE, 0, 0, Math.atan2(dx, dz));
    px = x; pz = z;
  }
}
// The court's lines, in court metres: the baselines, the singles and doubles sidelines, the service lines.
const COURT = { base: 8, single: 2.7, double: 3.4, service: 4.4, post: 3.8 };
// Where the ball kid crouches, by the far net post.
const KID = [-4.1, -1.05];
EXTRA.tennis = function tennis(p, it) {
  const f = it.f, seats = [], lost = [], { base, single, double, service, post } = COURT;
  const home = () => p.frame(it.x, f.h, it.z, it.yaw, 1, 0.3);
  home();
  const yaw0 = fwdOf(p);
  const seat = (role, act, lx, ly, lz, lyaw) => { const w = p.world(lx, ly, lz); seats.push({ role, act, x: w[0], y: w[1], z: w[2], yaw: yaw0 + lyaw }); };
  // Mown in stripes across the court, worn to earth where the players stand to serve.
  p.add(BOX, 0, 0.01, 0, 10.4, 0.02, 21, MOWN[0]);
  for (let i = 1; i < 21; i += 2) p.add(BOX, 0, 0.022, -10 + i, 10.4, 0.006, 1.0, MOWN[1]);
  for (const s of [-1, 1]) for (const x of [-0.9, 0.9]) p.add(BALL, x * 1.1, 0.03, s * 8.7, 1.5, 0.01, 0.8, WORN);
  for (const s of [-1, 1]) {
    chalk(p, -double, s * base, double, s * base, 0.015, s);
    chalk(p, s * double, -base, s * double, base, 0.015, 3 + s);
    chalk(p, -single, s * service, single, s * service, 0.015, 5 + s);
    chalk(p, 0, s * base, 0, s * (base - 0.25), 0, 0);
  }
  chalk(p, -single, -base, -single, base, 0.015, 7);
  chalk(p, single, -base, single, base, 0.08, 2.3);
  chalk(p, 0, -service, 0, service, 0.015, 9);
  // The net, sagging to the middle, its tape threaded with daisies.
  const ty = x => 0.92 - 0.1 * (1 - (x / post) ** 2);
  for (const s of [-1, 1]) {
    p.add(CYL, s * post, 0, 0, 0.09, 1.0, 0.09, GREEN);
    p.add(BALL, s * post, 1.0, 0, 0.11, 0.06, 0.11, GREEN);
  }
  for (let i = 0; i <= 30; i++) { const x = -3.75 + i * 0.25; p.seg(x, 0.04, 0, x, ty(x), 0, 0.012, NETC); }
  for (let j = 1; j <= 6; j++) for (let k = 0; k < 4; k++) {
    const xa = -post + k * 1.9, xb = xa + 1.9, u = j / 7;
    p.seg(xa, 0.04 + (ty(xa) - 0.04) * u, 0, xb, 0.04 + (ty(xb) - 0.04) * u, 0, 0.012, NETC);
  }
  for (let k = 0; k < 8; k++) { const xa = -post + k * 0.95, xb = xa + 0.95; p.seg(xa, ty(xa), 0, xb, ty(xb), 0, 0.06, K.white); }
  for (let k = 0; k < 13; k++) {
    const x = -3.3 + k * 0.55, y = ty(x) + 0.03;
    for (const s of [-1, 1]) {
      p.add(BALL, x, y, s * 0.034, 0.11, 0.11, 0.02, K.white);
      p.add(BALL, x, y, s * 0.044, 0.04, 0.04, 0.02, DAISY);
    }
  }
  p.block(0, 0, post + 0.1, 0.1);
  // The umpire's pulpit, a ladder up its back and a parasol over it.
  const ux = -4.6, PY = 1.5;
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) p.seg(ux + a * 0.5, 0, b * 0.5, ux + a * 0.34, PY, b * 0.34, 0.07, K.white);
  for (const s of [-1, 1]) p.seg(ux - 0.42, 0.7, s * 0.42, ux + 0.42, 0.7, s * 0.42, 0.04, K.white);
  p.add(BOX, ux, PY, 0, 0.84, 0.07, 0.84, K.plank);
  p.add(BOX, ux + 0.4, PY + 0.46, 0, 0.05, 0.9, 0.84, GREEN);
  for (const s of [-1, 1]) p.add(BOX, ux, PY + 0.46, s * 0.4, 0.84, 0.9, 0.05, GREEN);
  p.add(BOX, ux + 0.4, PY + 0.92, 0, 0.1, 0.04, 0.88, K.white);
  for (const s of [-1, 1]) p.add(BOX, ux, PY + 0.92, s * 0.4, 0.88, 0.04, 0.1, K.white);
  for (const s of [-1, 1]) p.add(BALL, ux + 0.43, PY + 0.5, s * 0.09, 0.03, 0.14, 0.14, LOVE);
  p.add(BOX, ux + 0.43, PY + 0.43, 0, 0.03, 0.14, 0.14, LOVE, MATTE, 0, 0, 0, PI / 4);
  for (const s of [-1, 1]) p.seg(ux - 0.95, 0, s * 0.2, ux - 0.42, PY, s * 0.2, 0.05, K.wood);
  for (let k = 1; k < 5; k++) { const u = k / 5, x = ux - 0.95 + 0.53 * u; p.seg(x, PY * u, -0.2, x, PY * u, 0.2, 0.035, K.wood); }
  parasol(p, ux - 0.32, PY, -0.32, 2.75, 0.9, PARASOL[0]);
  p.block(ux, 0, 0.55, 0.55);
  p.solid(ux - 0.8, 0, 0.3);
  seat("umpire", "umpire", ux, PY + 0.035, 0, HALF);
  // The players' benches either side of the pulpit: a towel each and a jug of barley water.
  for (const s of [-1, 1]) {
    const bz = s * 2.3;
    p.add(BOX, -5.0, 0.42, bz, 0.42, 0.05, 1.3, K.plank);
    p.add(BOX, -5.2, 0.7, bz, 0.05, 0.4, 1.3, K.plank, MATTE, 0, 0, 0, 0, 0.12);
    for (const dz of [-0.55, 0.55]) p.add(BOX, -5.0, 0.2, bz + dz, 0.38, 0.4, 0.05, K.wood);
    p.add(BOX, -5.12, 0.62, bz - 0.25 * s, 0.32, 0.5, 0.36, K.cream, WOOL, 0, 0, 0, 0, 0.15);
    p.add(CYL, -4.92, 0.445, bz + 0.38 * s, 0.13, 0.22, 0.13, BARLEY);
    p.add(CYL, -4.92, 0.665, bz + 0.38 * s, 0.07, 0.04, 0.07, K.cream);
    p.block(-5.0, bz, 0.28, 0.68);
  }
  // The ball kid's basket by the net post, full of new balls.
  p.add(CYL, -4.25, 0, -1.95, 0.46, 0.34, 0.46, K.wicker, WOOL);
  p.add(TORUS, -4.25, 0.34, -1.95, 0.42, 0.42, 0.25, K.wicker, WOOL, 0, 0, 0, HALF);
  for (let k = 0; k < 7; k++) p.add(BALL, -4.25 + 0.12 * Math.sin(k * 2.4), 0.38 + 0.02 * (k % 2), -1.95 + 0.12 * Math.cos(k * 2.4), 0.12, 0.12, 0.12, FUZZ);
  p.solid(-4.25, -1.95, 0.26);
  seat("ballkid", "ballkid", KID[0], 0, KID[1], HALF);
  // The bank: three grass steps along the far side, the watchers sitting along them, bunting over the top.
  for (let i = 0; i < 3; i++) {
    const x = -6.8 - 1.2 * i, top = 0.35 * (i + 1);
    p.add(BOX, x, top / 2 - 0.02, 0, 1.22, top + 0.04, 12.4, K.turf);
    p.add(BOX, x, top, 0, 1.2, 0.03, 12.3, MOWN[i % 2]);
  }
  p.block(-8, 0, 1.85, 6.2);
  const BANK = [[0, -4.4], [0, -2.1], [0, 2.3], [0, 4.5], [1, -3.2], [1, 0.2], [1, 3.4], [2, -1.2]];
  for (const [i, z] of BANK) seat("spectator", "watch", -6.8 - 1.2 * i, 0.35 * (i + 1) + 0.015, z, HALF);
  for (const s of [-1, 1]) { p.add(CYL, -10.0, 0, s * 6.3, 0.07, 3.4, 0.07, K.wood); p.solid(-10.0, s * 6.3, 0.1); }
  p.push(-10.0, 0, -6.3, -HALF);
  bunting(p, 0, 12.6, 3.2, 0, 0.35);
  p.pop();
  parasol(p, -8.0, 0.7, 5.25, 2.3, 0.85, PARASOL[1]);
  // The scoreboard over the bank, facing the court: nought, a heart, nought. Love-all. Its clock has no hands.
  p.push(-10.6, 0, 0, HALF);
  for (const s of [-1, 1]) { p.add(BOX, s * 1.25, 2.8, -0.05, 0.14, 5.6, 0.14, GREEN); p.solid(s * 1.25, -0.05, 0.12); }
  p.add(BOX, 0, 5.45, -0.05, 2.64, 0.12, 0.14, GREEN);
  p.add(BOX, 0, 4.0, 0, 2.9, 1.4, 0.12, BOARD);
  for (const [y, h] of [[3.28, 0.06], [4.72, 0.06]]) p.add(BOX, 0, y, 0.01, 2.96, h, 0.15, K.white);
  for (const s of [-1, 1]) p.add(BOX, s * 1.47, 4.0, 0.01, 0.06, 1.44, 0.15, K.white);
  for (const s of [-1, 1]) p.add(TORUS, s * 0.85, 4.0, 0.07, 0.5, 0.75, 0.3, K.white);
  p.add(BALL, -0.09, 4.08, 0.08, 0.2, 0.2, 0.06, LOVE);
  p.add(BALL, 0.09, 4.08, 0.08, 0.2, 0.2, 0.06, LOVE);
  p.add(BOX, 0, 3.97, 0.08, 0.19, 0.19, 0.05, LOVE, MATTE, 0, 0, 0, 0, PI / 4);
  p.add(CYL, 0, 5.0, -0.02, 0.62, 0.1, 0.62, K.cream, MATTE, 0, 0, 0, HALF);
  p.add(TORUS, 0, 5.0, 0.08, 0.56, 0.56, 0.5, K.brass, STONE);
  p.add(BALL, 0, 5.0, 0.09, 0.05, 0.05, 0.02, K.brass, STONE);
  p.add(ROOF, 0, 5.5, -0.05, 0.75, 0.45, 3.3, GREEN, MATTE, 0, 0, HALF);
  p.pop();
  // The near side, for whoever comes by: strawberries on a table under a parasol, and a rug laid out for tea.
  let w = p.world(6.8, 0, -6.4);
  table(p, w[0], w[2], yaw0, 1.2, 0.7, K.check, 0.8);
  p.add(CYL, 0.1, 0.84, 0, 0.52, 0.14, 0.52, K.cream);
  for (let k = 0; k < 16; k++) {
    const a = k * 2.39, r = 0.2 * Math.sqrt((k + 0.5) / 16);
    p.add(BALL, 0.1 + r * Math.sin(a), 0.99 + 0.05 * (1 - r / 0.2), r * Math.cos(a), 0.07, 0.08, 0.07, BERRY);
  }
  p.add(CYL, 0.45, 0.84, 0.18, 0.12, 0.16, 0.12, K.cream);
  p.seg(0.45, 0.98, 0.18, 0.52, 1.02, 0.18, 0.03, K.cream);
  parasol(p, -0.4, 0, 0, 2.4, 1.0, PARASOL[2]);
  home();
  const ck = CHECK[0], RX = 7.0, RZ = -3.4;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) p.add(BOX, RX - 1.05 + (i + 0.5) * 0.35, 0.04, RZ - 0.9 + (j + 0.5) * 0.45, 0.36, 0.02, 0.46, ck[(i + j) % 2], WOOL);
  p.add(CYL, RX + 0.35, 0.05, RZ, 0.36, 0.02, 0.36, K.cream);
  for (let k = 0; k < 3; k++) p.add(ROOF, RX + 0.25 + k * 0.1, 0.07, RZ, 0.15, 0.11, 0.05, k % 2 ? K.straw : C("#e9d7a8"), MATTE, 0, 0, k * 0.4);
  p.add(BALL, RX - 0.4, 0.14, RZ + 0.1, 0.22, 0.18, 0.22, POT[1]);
  p.seg(RX - 0.4, 0.14, RZ + 0.2, RX - 0.4, 0.2, RZ + 0.32, 0.04, POT[1]);
  seat("rug", "tea", RX, 0.05, RZ - 0.65, 0);
  seat("rug", "tea", RX, 0.05, RZ + 0.65, PI);
  // The players' places to begin from, either end; the game moves them.
  seat("player-a", "play", 0.9, 0, -8.8, 0);
  seat("player-b", "play", -0.9, 0, 8.8, PI);
  // Where the balls that floated away hang now, high over the court.
  for (let k = 0; k < 12; k++) {
    const a = k * 2.39996, r = 3 + 7 * Math.sqrt((k + 0.5) / 12), l = p.world(r * 0.7 * Math.sin(a), 9 + 3 * (((k * 0.618) % 1)), r * Math.cos(a));
    lost.push(l);
  }
  p.gathers.push({ kind: "tennis", id: "tennis", name: f.name, x: it.x, y: f.h + 0.03, z: it.z, yaw: yaw0, r: f.r, seats, lost });
};

// ---------------------------------------------------------------------------------------------------------------------
// The people. A rigged agent's hands are placed by the act it's at; the rest use the poses everyone else has.
const SEATED = new Set(["hookah", "listen", "dice", "tea", "sitread", "music", "knit", "sit", "watch", "berries"]);
const FEET_STAND = [0.12, 0.12, 0.02, -0.12, 0.12, 0.02], FEET_CROSS = [-0.12, 0.07, 0.3, 0.12, 0.07, 0.34], KNEE_CROSS = [0.9, 0.45, 0.5];
const SPEAK = [[0.36, 0.37, 0.3], [0.3, 0.62, 0.38], [0.42, 0.52, 0.2]];
const RIG = { hy: 0.68, hz: 0, lean: 0.05, feet: FEET_STAND, hands: [0, 0, 0, 0, 0, 0], knee: null };
const G = [0, 0, 0];
function stand(br) { RIG.hy = 0.68 + br; RIG.hz = 0; RIG.lean = 0.05; RIG.feet = FEET_STAND; RIG.knee = null; return RIG.hy; }
function cross() { RIG.hy = 0.17; RIG.hz = -0.06; RIG.lean = 0.08; RIG.feet = FEET_CROSS; RIG.knee = KNEE_CROSS; return 0.17; }
function hands(ax, ay, az, bx, by, bz) { const H = RIG.hands; H[0] = ax; H[1] = ay; H[2] = az; H[3] = bx; H[4] = by; H[5] = bz; }
// A talking hand, moving between a few open gestures; k mixes it in over wherever the hand was.
function gesture(t, ph, hy, k) {
  if (k < 0.01) return;
  const c = (t * 0.55 + ph) % 3, i = c | 0, f = c - i, e = f < 0.35 ? 0.5 - 0.5 * Math.cos((f / 0.35) * PI) : 1, A = SPEAK[i], B = SPEAK[(i + 1) % 3];
  G[0] = A[0] + (B[0] - A[0]) * e; G[1] = hy + A[1] + (B[1] - A[1]) * e; G[2] = A[2] + (B[2] - A[2]) * e;
  const H = RIG.hands;
  for (let j = 0; j < 3; j++) H[j] += (G[j] - H[j]) * k;
}

class Scene {
  constructor(g) {
    this.g = g; this.agents = []; this.circles = []; this.rider = null; this.H = [0, 0, 0]; this.P = [0, 0, 0];
  }
  member(data, s) {
    const look = lookOf(data), seated = SEATED.has(s.act);
    const a = {
      id: data.id, data, look, x: s.x, y: s.y, z: s.z, yaw: s.yaw, act: s.act, seated, head: (seated ? 1.45 : 2.05) + (s.act === "story" ? 0.3 : 0),
      attend: 0, attendYaw: 0, near: Infinity, scene: true, talk: 0, talkW: 0, talkYaw: 0, ph: look.phase ?? 0, speaking: false, listening: false,
    };
    this.agents.push(a);
    return a;
  }
  find(id) { return this.agents.find(a => a.id === id) ?? (this.rider && this.rider.id === id ? this.rider : null); }
  // Each circle's lines, one after another, a breath between them and a longer quiet before they go round again.
  circle(lines, i) {
    let T = 0;
    const out = [];
    for (const [id, text] of lines) {
      if (!this.find(id)) continue;
      const d = 1.6 + 0.055 * text.length;
      out.push({ id, text, t0: T, t1: T + d });
      T += d + 1.2;
    }
    if (out.length) this.circles.push({ lines: out, T: T + 6, off: i * 7.3, members: [...new Set(out.map(l => l.id))], now: null, last: null, u: 0 });
  }
  step(dt, t) {
    for (const a of this.agents) a.speaking = false;
    for (const c of this.circles) {
      const u = (t + c.off) % c.T;
      c.now = null;
      for (const l of c.lines) if (u >= l.t0 && u < l.t1) { c.now = l; c.u = (u - l.t0) / (l.t1 - l.t0); break; }
      if (c.now) c.last = c.now;
      const who = c.last && this.find(c.last.id);
      if (!who) continue;
      if (c.now) who.speaking = true;
      for (const id of c.members) {
        const a = this.agents.find(b => b.id === id);
        if (!a || a === who) continue;
        a.talkYaw = clamp(wrap(Math.atan2(who.x - a.x, who.z - a.z) - a.yaw), -1.2, 1.2);
        a.listening = true;
      }
    }
    this.cue?.(t);
    for (const a of this.agents) {
      a.talk = ease(a.talk, a.speaking ? 1 : 0, dt * 3);
      a.talkW = ease(a.talkW, a.listening ? 0.85 : 0, dt * 2);
      a.listening = false;
    }
    if (this.rider) this.ride(t);
  }
  says(out) {
    for (const c of this.circles) {
      const l = c.now, a = l && this.find(l.id);
      if (a) out.push({ id: a.id, key: `${a.id}:${l.t0}`, x: a.x, y: a.y + a.head + 0.1, z: a.z, text: l.text, u: c.u });
    }
  }
  draw(p, t, night) {
    for (const a of this.agents) this.person(p, a, t, night);
  }
  person(p, a, t, night) {
    if (a.sharing) return;
    const ph = a.ph, k = a.talk, br = Math.sin(t * 1.9 + ph) * 0.005;
    let pose = null, nod = 0, headYaw = 0, hold = null, c = 0, hy = 0;
    // A gathering may pose its own people (a player mid-swing); it hands back where they look and what they hold.
    const own = this.pose?.(a, t, br, k);
    if (own) ({ nod, hold } = own);
    else switch (a.act) {
      case "grill": {
        hy = stand(br); nod = 0.4 - 0.3 * k;
        const s = Math.sin(t * 2.3 + ph);
        hands(0.22 + 0.04 * s, 0.98, 0.46, -0.25, 0.98, 0.42 + 0.03 * s);
        gesture(t, ph, hy, k * 0.8);
        break;
      }
      case "fan":
        hy = stand(br); nod = 0.3;
        hands(0.3, 0.95 + 0.07 * Math.sin(t * 7 + ph), 0.42, -0.3, 0.75, 0.1);
        gesture(t, ph, hy, k * 0.6); hold = "fan";
        break;
      case "hookah": {
        hy = cross();
        c = (t * 0.08 + ph) % 1;
        const draw = c < 0.08 ? sstep(0, 0.08, c) : c < 0.22 ? 1 : c < 0.3 ? 1 - sstep(0.22, 0.3, c) : 0;
        hands(0.2 + (0.07 - 0.2) * draw, 0.45 + (0.95 - 0.45) * draw, 0.36 + (0.3 - 0.36) * draw, -0.2, 0.42, 0.3);
        gesture(t, ph, hy, k * 0.7 * (1 - draw));
        nod = 0.1 - 0.3 * draw; hold = "hose"; a.drag = draw;
        break;
      }
      case "pour": {
        hy = stand(br);
        c = (t * 0.13 + ph) % 1;
        const tip = c > 0.55 && c < 0.8 ? Math.sin(((c - 0.55) / 0.25) * PI) : 0;
        hands(0.24, 1.08 + 0.12 * tip, 0.4 + 0.05 * tip, -0.18, 0.98, 0.42);
        nod = 0.1 + 0.3 * tip; hold = "dallah"; a.tip = tip;
        break;
      }
      case "story":
        hy = stand(br);
        hands(0.34, hy + 0.06, 0.06, -0.3, hy + 0.35 + 0.15 * k * Math.sin(t * 1.3 + ph), 0.25);
        gesture(t, ph, hy, 0.35 + 0.65 * k);
        headYaw = 0.5 * Math.sin(t * 0.3 + ph);
        break;
      case "dice": {
        hy = cross(); nod = 0.4;
        const d = this.dice, throwing = d && d.who === a ? d.c : 1;
        const lift = throwing < 0.1 ? Math.sin((throwing / 0.1) * PI) : 0;
        hands(0.2, 0.45 + 0.25 * lift, 0.38 + 0.1 * lift, -0.2, 0.42, 0.32);
        gesture(t, ph, hy, k * 0.7);
        if (throwing < 0.1) hold = "dice";
        break;
      }
      case "vendor":
        hy = stand(br); nod = 0.08;
        hands(0.3, 0.97, 0.42, -0.3, 0.97, 0.42);
        gesture(t, ph, hy, k);
        break;
      case "host":
        hy = stand(br);
        hands(0.12, 0.9, 0.2, -0.12, 0.9, 0.2);
        gesture(t, ph, hy, k);
        break;
      case "haggle":
        hy = stand(br);
        hands(0.22, 1.0, 0.3, -0.34, 0.74, 0.06);
        gesture(t, ph, hy, k);
        if (k < 0.5) hold = "jar";
        break;
      case "listen": pose = "tea"; break;
      default: pose = a.act;
    }
    // Someone intent on something (a ball in play) keeps their eyes on it, visitor or no.
    const w = a.focus ? a.talkW : Math.max(a.attend, a.talkW), ay = a.focus || a.attend < a.talkW ? a.talkYaw : a.attendYaw;
    person(p, a.x, a.y + (own?.lift ?? 0), a.z, a.yaw, a.look, { t, night, pose: pose ?? undefined, rig: pose ? undefined : RIG, nod, headYaw, attend: w, attendYaw: ay, wave: a.wave, hand: this.H });
    p.blob(a.x, a.y, a.z, a.seated ? 0.46 : 0.36, a.seated ? 0.5 : 0.36, a.yaw, 0.5);
    const H = this.H;
    if (hold === "fan") {
      p.frame(H[0], H[1], H[2], a.yaw, 1, 0);
      p.seg(0, -0.04, 0, 0, 0.06, 0.02, 0.025, K.wood);
      p.add(BOX, 0, 0.17, 0.03, 0.26, 0.24, 0.012, K.straw, MATTE, 0, 0, 0, 0.5 * Math.sin(t * 7 + ph));
    } else if (hold === "hose" && a.port) {
      const P = a.port;
      p.frame(P.x, 0, P.z, 0, 1, 0);
      let px = 0, py = P.y, pz = 0;
      for (let i = 1; i <= 6; i++) {
        const u = i / 6, x = (H[0] - P.x) * u, z = (H[2] - P.z) * u, y = P.y + (H[1] - P.y) * u - 0.3 * 4 * u * (1 - u);
        p.seg(px, py, pz, x, y, z, 0.03, HOSE, WOOL);
        px = x; py = y; pz = z;
      }
      p.add(CYL, H[0] - P.x, H[1] - 0.02, H[2] - P.z, 0.035, 0.1, 0.035, K.brass, STONE);
      // The long slow breath out, a little after the draw.
      if (c > 0.28 && c < 0.7) {
        const sx = Math.sin(a.yaw), sz = Math.cos(a.yaw), mx = a.x + sx * 0.28, my = a.y + 1.12, mz = a.z + sz * 0.28;
        for (let j = 0; j < 4; j++) {
          const u = (c - 0.28) / 0.42 - j * 0.09;
          if (u <= 0 || u >= 1) continue;
          puff(p, mx + sx * u * 0.7, my + u * 1.1 + 0.1 * Math.sin(u * 5 + j), mz + sz * u * 0.7, (0.05 + 0.22 * u) * (1 - u * u));
        }
      }
    } else if (hold === "dallah") {
      p.frame(H[0], H[1], H[2], a.yaw, 1, 0);
      p.push(0, -0.04, 0.04, 0, 0.95 * a.tip);
      dallah(p, 0, -0.2, 0, 0, 0.9);
      const sp = p.world(0, 0.1, 0.25, this.P);
      p.pop();
      if (a.tip > 0.6) { p.frame(sp[0], sp[1], sp[2], a.yaw, 1, 0); p.seg(0, 0, 0, 0, -0.38, 0.02, 0.018, K.coffee); }
    } else if (hold === "jar") {
      p.frame(H[0], H[1], H[2], a.yaw, 1, 0);
      p.add(CYL, 0, -0.06, 0.04, 0.12, 0.17, 0.12, JAR[1], GLOW, 0, 1);
      p.add(CYL, 0, 0.11, 0.04, 0.09, 0.03, 0.09, K.wood);
    } else if (hold === "dice") {
      p.frame(H[0], H[1], H[2], a.yaw, 1, 0);
      p.add(BOX, 0.02, 0.02, 0.04, 0.045, 0.045, 0.045, K.cream);
      p.add(BOX, -0.03, 0.03, 0.05, 0.045, 0.045, 0.045, K.cream);
    } else if (hold) this.held?.(p, a, hold, t, night);
  }
}

// The souk's people, each in their place; the dice on the backgammon board; the water held up over the fountain; the
// rugs that hover to be looked at; and Idle Loop, who took a carpet out on its test ride one spring and never came down.
class Souk extends Scene {
  constructor(g, env, used) {
    super(g);
    const S = env.gatherings?.souk ?? {}, cast = S.cast ?? [];
    for (const s of g.seats) {
      const d = cast.find(c => c.role === s.role);
      if (!d || used.has(d.id)) continue;
      const a = this.member(d, s);
      if (s.act === "hookah") a.port = g.hookahs?.[s.role === "hookah-1" ? 0 : 1];
    }
    const rider = cast.find(c => c.role === "carpet");
    if (rider) this.rider = { id: rider.id, data: rider, look: lookOf(rider), x: g.x, y: g.carpet.y, z: g.z, yaw: 0, head: 1.25 };
    this.players = this.agents.filter(a => a.act === "dice");
    (S.talk ?? []).forEach((c, i) => this.circle(c.lines ?? [], i));
  }
  ride(t) {
    const r = this.rider, C0 = this.g.carpet, a = t * 0.1;
    r.x = C0.x + C0.r * Math.sin(a); r.z = C0.z + C0.r * Math.cos(a); r.y = C0.y + 0.25 * Math.sin(t * 0.7);
    r.yaw = Math.atan2(Math.cos(a), -Math.sin(a));
  }
  step(dt, t) {
    super.step(dt, t);
    const n = this.players.length;
    if (n) {
      const T = t / 8 + 0.3, turn = Math.floor(T);
      this.dice = { who: this.players[turn % n], c: T - turn };
    }
  }
  draw(p, t, night, detailTime) {
    super.draw(p, t, night);
    const g = this.g;
    for (const cloth of g.awnings) {
      const delay = 0.68 + (cloth.origin[0] - g.x) * 0.055;
      awning(p, cloth, soukGust(detailTime, delay));
    }
    // The ball of water, the thread that feeds it, droplets circling and a few falling back to the basin.
    const f = g.fountain;
    if (f) {
      const b = 0.08 * Math.sin(t * 0.9), yb = 1.1 + b;
      p.frame(f.x, f.y, f.z, t * 0.3, 1, 0);
      p.seg(0, 0, 0, 0, yb - 0.35, 0, 0.05, FOAM);
      p.add(BALL, 0, yb, 0, 0.42 + 0.02 * Math.sin(t * 2.1), 0.4 + 0.02 * Math.cos(t * 1.7), 0.42, WATERBALL);
      p.add(BALL, 0.13, yb + 0.16, 0.2, 0.1, 0.06, 0.1, FOAM);
      for (let k = 0; k < 7; k++) {
        const a = t * 0.8 + (k * TAU) / 7, rr = 0.75 + 0.1 * Math.sin(t + k);
        p.add(BALL, rr * Math.sin(a), yb + 0.25 * Math.sin(t * 1.3 + k * 2), rr * Math.cos(a), 0.05, 0.05, 0.05, WATERBALL);
      }
      for (let k = 0; k < 4; k++) {
        const u = (t * 0.7 + k / 4) % 1, a = k * 1.7;
        p.add(BALL, (0.3 + 0.2 * u) * Math.sin(a), yb - 0.4 - u * (yb - 0.45), (0.3 + 0.2 * u) * Math.cos(a), 0.03, 0.045, 0.03, FOAM);
      }
    }
    for (let i = 0; i < g.hover.length; i++) {
      const h = g.hover[i], y = h.y + 0.12 * Math.sin(t * 0.8 + i * 2);
      p.frame(h.x, y, h.z, h.yaw + 0.15 * Math.sin(t * 0.3 + i), 1, i);
      p.push(0, 0, 0, 0, 0.08 * Math.sin(t * 1.1 + i), 0.1 * Math.sin(t * 0.9 + i * 1.7));
      kilim(p, 0, 0, 0, 0.8, 1.3, h.v, 0);
      p.pop();
      p.blob(h.x, g.y, h.z, 0.4, 0.65, h.yaw, 0.22);
    }
    // Dice: in the thrower's hand, then out across the board, tumbling, to lie there until the next throw.
    const d = this.dice, B = g.board;
    if (d && B && d.c >= 0.1) {
      const u = clamp((d.c - 0.1) / 0.18, 0, 1), side = d.who.x - B.x, sideZ = d.who.z - B.z, l = Math.hypot(side, sideZ) || 1;
      for (let j = 0; j < 2; j++) {
        const ox = (side / l) * 0.2 * (1 - u) + (j ? 0.05 : -0.04), oz = (sideZ / l) * 0.2 * (1 - u) + (j ? 0.06 : -0.05);
        const hop = Math.abs(Math.sin(u * PI * 2.5)) * 0.12 * (1 - u), spin = (1 - u) * 14 + j;
        p.frame(B.x + ox, B.y + 0.025 + hop, B.z + oz, g.boardYaw + spin, 1, 0);
        p.add(BOX, 0, 0, 0, 0.045, 0.045, 0.045, K.cream, MATTE, 0, 0, 0, spin * 0.7, spin * 0.4);
      }
    }
    const r = this.rider;
    if (r) {
      flyingCarpet(p, r.x, r.y, r.z, r.yaw, { t, v: 0.37, night, crew: r.sharing ? null : r.look, roll: 0.08, pitch: 0.03 * Math.sin(t * 0.9) });
      p.blob(r.x, g.y, r.z, 0.9, 1.5, r.yaw, 0.16);
    }
  }
}

// A picnic's people come from a pool kept for picnics, so that each blanket has its own company.
class Picnic extends Scene {
  constructor(g, env, used) {
    super(g);
    const pool = env.gatherings?.picnic?.cast ?? [], n = pool.length, s0 = hashOf(g.id);
    let i = 0;
    for (let k = 0; k < n && i < g.seats.length; k++) {
      const d = pool[(s0 + k) % n];
      if (used.has(d.id) || this.agents.some(a => a.id === d.id)) continue;
      const s = g.seats[i++], work = d.style?.work;
      this.member(d, { ...s, act: PICNIC_POSES.includes(work) ? work : s.act });
    }
    const lines = [];
    for (let r = 0; r < 2; r++) for (const a of this.agents) {
      const says = a.data.says ?? [];
      if (says.length) lines.push([a.id, says[(r + s0) % says.length]]);
    }
    this.circle(lines, s0 % 5);
  }
  draw(p, t, night) {
    super.draw(p, t, night);
    // The teapot goes from cup to cup on its own, tips, pours, and goes on to the next.
    const cups = this.g.cups;
    if (!cups.length) return;
    const T = t / 4.5 + this.g.v * 10, k = Math.floor(T), u = T - k, A = cups[(k + cups.length - 1) % cups.length], B = cups[k % cups.length];
    const m = sstep(0, 0.35, u), tip = u > 0.42 && u < 0.85 ? Math.sin(((u - 0.42) / 0.43) * PI) : 0;
    const x = A.x + (B.x - A.x) * m, z = A.z + (B.z - A.z) * m, y = A.y + (B.y - A.y) * m + 0.38 + 0.12 * Math.sin(m * PI) + 0.03 * Math.sin(t * 2);
    const yaw = Math.atan2(B.x - this.g.x, B.z - this.g.z) + PI;
    p.frame(x, y, z, yaw, 1, 0);
    p.push(0, 0, -0.12, 0, 0.8 * tip);
    p.add(BALL, 0, 0, 0, 0.13, 0.11, 0.13, this.g.pot);
    p.add(BALL, 0, 0.11, 0, 0.06, 0.03, 0.06, this.g.pot);
    p.add(BALL, 0, 0.15, 0, 0.02, 0.02, 0.02, K.brass);
    p.seg(0, 0, 0.1, 0, 0.07, 0.21, 0.03, this.g.pot);
    p.add(TORUS, 0, 0.02, -0.13, 0.12, 0.12, 0.3, this.g.pot, MATTE, 0, 0, HALF);
    const sp = p.world(0, 0.07, 0.22, this.P);
    p.pop();
    if (tip > 0.5) { p.frame(sp[0], sp[1], sp[2], 0, 1, 0); p.seg(0, 0, 0, B.x - sp[0], B.y - sp[1] + 0.02, B.z - sp[2], 0.015, K.tea); }
    p.blob(x, this.g.y, z, 0.14, 0.14, 0, 0.2);
  }
}

// The Love-All Lawn's game. Two players who have never kept score play long slow rallies, the ball a pale gold moon that
// hangs at the top of each arc; and every rally ends the same way, the last ball rising off a racket on its own dandelion
// clock to join the others overhead. The umpire calls it, the ball kid fetches another, the bank claps. Everything here
// is in court metres (x across, z along, the net at z 0) until it's drawn.
const T_PREP = 2.4, T_SHOT = 2.6, T_FLOAT = 5, RALLY = [7, 5, 9, 6], S_BOUNCE = 0.72, S_LEAVE = 0.45, HIT = 0.96, BR = 0.075;
const POINT = RALLY.map(n => T_PREP + (n - 1 + S_LEAVE) * T_SHOT + T_FLOAT), CYCLE = POINT.reduce((a, b) => a + b, 0);
// A forehand: [time from contact, right hand x, y, z, the racket's turn from straight ahead]. At contact its sweet spot
// is SWEET to the player's right and ahead of their feet.
const SWING = [[-0.9, 0.2, 0.88, 0.28, -0.1], [-0.35, 0.5, 0.92, -0.18, 2.5], [0, 0.42, 0.96, 0.32, 1.5], [0.3, -0.1, 1.18, 0.32, -0.7], [1.0, 0.2, 0.88, 0.28, -0.1]];
const SWEET = [0.834, 0.35], REST = SWING[0].slice(1);
// The ball kid's throw to the server, [time into the point, hand x, y, z], from a crouch by the net post.
const THROW = [[0, 0.2, 0.62, 0.3], [0.3, 0.3, 1.25, -0.12], [0.5, 0.22, 1.4, 0.38], [0.85, 0.25, 1.0, 0.35], [1.4, 0.18, 0.55, 0.26]];
const T_THROW = 0.5, T_BOUNCE = 1.45, T_CATCH = 1.85, T_TOSS = 2.05;
const TENNIS_SIT = ["watch", "berries", "sitread", "tea"], RACKET = C("#9a6a3e"), GRIP = C("#efe6cf"), STRING = C("#f6f0dc");
const FEET_PLAY = [0, 0, 0, 0, 0, 0], SW = [0, 0, 0, 0], TH = [0, 0, 0], W2 = [0, 0], F1 = [0, 0, 0], F2 = [0, 0, 0], GB = [0, 0, 0];
const rnd = (P, k) => { const x = Math.sin(P * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
// Through a list of keys [time, ...values] at time u, eased at each key unless `lin`.
function keyed(K, u, out, lin = false) {
  let i = 0;
  while (i < K.length - 2 && u >= K[i + 1][0]) i++;
  const A = K[i], B = K[i + 1], f = lin ? clamp((u - A[0]) / (B[0] - A[0]), 0, 1) : sstep(A[0], B[0], u);
  for (let j = 1; j < A.length; j++) out[j - 1] = A[j] + (B[j] - A[j]) * f;
  return out;
}
// A dandelion clock over a ball: a stalk and a crown of fine hairs, `g` grown.
function clock(p, x, y, z, g, t, ph, night) {
  if (g < 0.02) return;
  p.frame(x, y, z, t * 0.4 + ph, 1, 0);
  p.push(0, 0, 0, 0, 0.12 * Math.sin(t * 0.9 + ph), 0.12 * Math.cos(t * 0.7 + ph));
  const L = 0.3 * g, R = 0.2 * g, y1 = L + 0.08 * g;
  p.seg(0, 0.05, 0, 0, L, 0, 0.008, FLUFF);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU, x1 = R * Math.sin(a), z1 = R * Math.cos(a);
    p.seg(0, L, 0, x1, y1, z1, 0.006, FLUFF);
    p.add(BALL, x1, y1, z1, 0.035 * g, 0.035 * g, 0.035 * g, FLUFF, GLOW, 0, 0.3 + 0.5 * night);
  }
  p.pop();
}

class Tennis extends Scene {
  constructor(g, env, used) {
    super(g);
    const S = env.gatherings?.tennis ?? {}, cast = (S.cast ?? []).filter(d => !used.has(d.id)), taken = new Set();
    const next = role => { const d = cast.find(c => c.role === role && !taken.has(c.id)); if (d) taken.add(d.id); return d; };
    this.players = []; this.watchers = []; this.kid = null;
    for (const s of g.seats) {
      const d = next(s.role);
      if (!d) continue;
      const work = d.style?.work, act = s.role === "spectator" || s.role === "rug" ? (TENNIS_SIT.includes(work) ? work : s.act) : s.act;
      const a = this.member(d, { ...s, act });
      a.gaze = 0; a.late = !!d.style?.late;
      if (act === "play") Object.assign(a, { side: s.role === "player-a" ? 0 : 1, gait: 0, mv: 0, th: 0, placed: false });
      if (act === "play" || act === "umpire" || act === "ballkid") a.focus = true;
      if (act === "play") this.players.push(a);
      if (s.role === "spectator") this.watchers.push(a);
      if (act === "ballkid") this.kid = a;
    }
    this.cos = Math.cos(g.yaw); this.sin = Math.sin(g.yaw);
    this.cache = new Map(); this.Pn = 0; this.u = 0; this.d = this.point(0); this.tau = -1;
    this.ball = [0, 1, 0]; this.bw = [g.x, g.y + 1, g.z]; this.bs = 0; this.fluff = 0;
    this.tw = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
    this.calls = (S.calls ?? []).filter(c => Array.isArray(c) && this.find(c[0]) && c[1]);
    this.call = null;
    this.debounce = this.find("debounce");
    if (this.debounce) this.debounce.court = this;
    this.neighbours = this.watchers.filter(a => !a.late && a.act === "watch").slice(0, 2);
    this.company = 0;
    (S.talk ?? []).forEach((c, i) => this.circle(c.lines ?? [], i));
  }
  sit(P, saved) {
    const a = this.debounce;
    const [x, y, z] = this.toW(-6.8, 0.365, 1.05, []);
    Object.assign(P, { x, y, ty: y, z, yaw: a.yaw });
    this.company = saved ? 3 : 0;
    this.joinAt = null;
    this.pat = false;
  }
  leave() {
    this.joinAt = null;
    if (this.company < 3) this.company = 0;
  }
  // A tap during the rally means "wait with him", not a missed beat.
  wait() {
    if (this.joinAt == null) this.joinAt = this.Pn + (this.tau > 4.3 ? 1 : 0);
  }
  // Keep the same group through the end of a point, even after their applause has been heard.
  waits(a) {
    const joined = this.company === 3 || this.joinAt == null ? this.company : this.Pn - this.joinAt;
    return joined >= 2 || a.late || (joined === 1 && this.neighbours.includes(a));
  }
  clap(tau, t, ph) {
    cross();
    const k = sstep(0.3, 0.6, tau) * (1 - sstep(2.3, 2.6, tau));
    const x = 0.2 + (0.03 + 0.09 * Math.abs(Math.sin(t * 9 + ph)) - 0.2) * k;
    hands(x, 0.42 + 0.36 * k, 0.34, -x, 0.42 + 0.36 * k, 0.34);
  }
  guest(p, P, t) {
    this.clap(this.joinAt != null && this.Pn >= this.joinAt ? this.tau - 2.1 : -1, t, 0);
    person(p, P.x, P.y, P.z, P.yaw, PLAYER, { t, rig: RIG, headYaw: this.debounce.talkYaw });
  }
  // Court metres to the world.
  toW(lx, ly, lz, out) {
    out[0] = this.g.x + lx * this.cos + lz * this.sin; out[1] = this.g.y + ly; out[2] = this.g.z - lx * this.sin + lz * this.cos;
    return out;
  }
  // Which point it is (they're numbered from the first) and how far into it.
  at(t) {
    const T = t + 11, k = Math.floor(T / CYCLE);
    let u = T - k * CYCLE, j = 0;
    while (j < 3 && u >= POINT[j]) u -= POINT[j++];
    this.Pn = k * 4 + j; this.u = u; this.d = this.point(this.Pn);
  }
  // A point's rally: who serves, and where each shot is struck from (the last never arrives), and how high each goes.
  point(P) {
    let d = this.cache.get(P);
    if (d) return d;
    if (this.cache.size > 6) this.cache.clear();
    const j = ((P % 4) + 4) % 4, n = RALLY[j], sv = ((P % 2) + 2) % 2, side = Math.floor(P / 2) % 2 ? -1 : 1, C = [], h = [];
    for (let i = 0; i <= n; i++) {
      const zs = (sv + i) % 2 ? 1 : -1, r1 = rnd(P, i), r2 = rnd(P, i + 40);
      const x = i === 0 ? side * 0.9 : i === 1 ? -side * (0.8 + 1.2 * r1) : (r1 * 2 - 1) * 2.1;
      C.push([x, zs * (i === 0 ? 8.5 : 7.2 + 1.1 * r2)]);
      h.push(2.4 + 1.1 * rnd(P, i + 80));
    }
    d = { n, sv, C, h, L: POINT[j], tl: T_PREP + (n - 1 + S_LEAVE) * T_SHOT, keys: [null, null] };
    this.cache.set(P, d);
    return d;
  }
  // Where a player stands to meet a ball struck at c.
  stand(s, c) { return s ? [c[0] + SWEET[0], c[1] + SWEET[1]] : [c[0] - SWEET[0], c[1] - SWEET[1]]; }
  // A player's places through a point: ready, then each ball they go to, then ready for the next point.
  keys(P, s) {
    const d = this.point(P);
    if (d.keys[s]) return d.keys[s];
    const K = [[0, ...this.stand(s, d.C[d.sv === s ? 0 : 1])]];
    for (let i = 0; i <= d.n; i++) if ((d.sv + i) % 2 === s) K.push([T_PREP + i * T_SHOT, ...this.stand(s, d.C[i])]);
    const e = this.point(P + 1);
    K.push([d.L, ...this.stand(s, e.C[e.sv === s ? 0 : 1])]);
    return (d.keys[s] = K);
  }
  where(s, out) {
    const K = this.keys(this.Pn, s), u = this.u;
    let i = 0;
    while (i < K.length - 2 && u >= K[i + 1][0]) i++;
    const A = K[i], B = K[i + 1], a = Math.min(A[0] + 0.35, (A[0] + B[0]) / 2), b = Math.max(B[0] - 0.5, a + 0.05), m = sstep(a, b, u);
    out[0] = A[1] + (B[1] - A[1]) * m; out[1] = A[2] + (B[2] - A[2]) * m;
    return out;
  }
  // Shot i, f of the way along: a slow lob to the bounce (lingering at the top), then up to meet the next racket.
  arc(d, i, f, out) {
    const A = d.C[i], B = d.C[i + 1], bx = A[0] + (B[0] - A[0]) * S_BOUNCE, bz = A[1] + (B[1] - A[1]) * S_BOUNCE;
    if (f < S_BOUNCE) {
      const q = f / S_BOUNCE, w = q + (0.5 / TAU) * Math.sin(TAU * q);
      out[0] = A[0] + (bx - A[0]) * w; out[2] = A[1] + (bz - A[1]) * w;
      out[1] = HIT + (BR - HIT) * w + 4 * (d.h[i] - (HIT + BR) / 2) * w * (1 - w);
    } else {
      const q = (f - S_BOUNCE) / (1 - S_BOUNCE);
      out[0] = bx + (B[0] - bx) * q; out[2] = bz + (B[1] - bz) * q;
      out[1] = BR + (HIT - BR) * q + 3.36 * q * (1 - q);
    }
    return out;
  }
  // The ball kid's hand, from their crouch by the post (they face across the court), in court metres.
  kidHand(u, out) {
    keyed(THROW, u, TH);
    out[0] = KID[0] + TH[2]; out[1] = TH[1] + 0.05; out[2] = KID[1] - TH[0];
    return out;
  }
  // Before the serve: the new ball thrown from the kid, one bounce up into the server's hand, then the toss.
  prep(d, u, out) {
    if (u < T_THROW) return this.kidHand(u, out);
    const s = d.sv, f = s ? -1 : 1, S = this.stand(s, d.C[0]), hx = S[0] - 0.1 * f, hz = S[1] + 0.42 * f, hy = 1.04;
    const R = this.kidHand(T_THROW, F1), dx = R[0] - hx, dz = R[2] - hz, l = Math.hypot(dx, dz) || 1, px = hx + (dx / l) * 1.5, pz = hz + (dz / l) * 1.5;
    let q;
    if (u < T_BOUNCE) {
      q = (u - T_THROW) / (T_BOUNCE - T_THROW);
      out[0] = R[0] + (px - R[0]) * q; out[2] = R[2] + (pz - R[2]) * q; out[1] = R[1] + (BR - R[1]) * q + 6.4 * q * (1 - q);
    } else if (u < T_CATCH) {
      q = (u - T_BOUNCE) / (T_CATCH - T_BOUNCE);
      out[0] = px + (hx - px) * q; out[2] = pz + (hz - pz) * q; out[1] = BR + (hy - BR) * q + 1.4 * q * (1 - q);
    } else if (u < T_TOSS) {
      out[0] = hx; out[1] = hy; out[2] = hz;
    } else {
      q = (u - T_TOSS) / (T_PREP - T_TOSS);
      const C0 = d.C[0];
      out[0] = hx + (C0[0] - hx) * q; out[2] = hz + (C0[1] - hz) * q; out[1] = hy + (HIT - hy) * q + 1.4 * q * (1 - q);
    }
    return out;
  }
  // The last shot of a rally, lifting off on the air: it dips a little, slows, and rises away, swaying.
  float(d, tau, out) {
    this.arc(d, d.n - 1, S_LEAVE, F1); this.arc(d, d.n - 1, S_LEAVE - 0.01, F2);
    const k = 1 / (0.01 * T_SHOT), vx = (F1[0] - F2[0]) * k, vy = (F1[1] - F2[1]) * k, vz = (F1[2] - F2[2]) * k, l = Math.hypot(vx, vz) || 1;
    const e = (1 - Math.exp(-0.8 * tau)) / 0.8, sw = 0.35 * Math.sin(tau * 1.3) * sstep(0.5, 2.5, tau);
    out[0] = F1[0] + vx * e - (vz / l) * sw; out[2] = F1[2] + vz * e + (vx / l) * sw;
    out[1] = F1[1] + (vy * (1 - Math.exp(-2 * tau))) / 2 + 0.4 * tau * tau;
    return out;
  }
  // The ball at u into the current point; gives how long it's been floating, or -1.
  ballAt(u, out) {
    const d = this.d;
    if (u < T_PREP) { this.prep(d, u, out); return -1; }
    if (u < d.tl) { const s = (u - T_PREP) / T_SHOT, i = Math.floor(s); this.arc(d, i, s - i, out); return -1; }
    this.float(d, u - d.tl, out);
    return u - d.tl;
  }
  step(dt, t, visitor) {
    if (this.players.some(a => a.sharing)) { this.bs = 0; return; }
    this.at(t);
    for (const a of this.watchers) a.listening = true;
    super.step(dt, t);
    const g = this.g;
    for (const a of this.players) {
      this.where(a.side, W2);
      const x = g.x + W2[0] * this.cos + W2[1] * this.sin, z = g.z - W2[0] * this.sin + W2[1] * this.cos, m = a.placed ? Math.hypot(x - a.x, z - a.z) : 0;
      a.x = x; a.z = z; a.placed = true;
      a.gait += m * 9; a.mv = ease(a.mv, clamp(m / Math.max(dt, 1e-3) / 1.1, 0, 1), dt * 6);
    }
    this.tau = this.ballAt(this.u, this.ball);
    this.toW(this.ball[0], this.ball[1], this.ball[2], this.bw);
    // For the ear: a count that ticks on every strike (even) and bounce (odd) of the rally, and which point last ended.
    if (this.u >= T_PREP && this.u < this.d.tl) { const s = (this.u - T_PREP) / T_SHOT, i = Math.floor(s); this.knock = this.Pn * 40 + i * 2 + (s - i >= S_BOUNCE ? 1 : 0); }
    if (this.tau >= 0) this.over = this.Pn;
    if (visitor?.seat?.court === this && this.joinAt != null && this.Pn >= this.joinAt) {
      this.company = Math.max(this.company, Math.min(3, this.Pn - this.joinAt + (this.tau >= 2.4 ? 1 : 0)));
    }
    this.bs = this.tau < 0 ? 1 : 1 - sstep(3.5, T_FLOAT, this.tau);
    this.fluff = this.tau < 0 ? 0 : sstep(0.3, 1.5, this.tau);
    for (let k = 0; k < 4; k++) {
      const q = this.tw[k], uk = this.u - 0.06 * (k + 1);
      q[3] = uk >= T_THROW && (uk < T_CATCH || uk > T_TOSS) ? 1 : 0;
      if (q[3]) { this.ballAt(uk, GB); this.toW(GB[0], GB[1], GB[2], q); }
    }
    // Eyes on the ball: the players, the umpire and the kid always; the bank whenever it isn't talking.
    const busy = new Set(), [bx, by, bz] = this.bw;
    for (const c of this.circles) if (c.now) for (const id of c.members) busy.add(id);
    for (const a of this.agents) {
      const watching = a.focus || (this.watchers.includes(a) && !busy.has(a.id));
      if (!watching) { a.gaze = ease(a.gaze, 0, dt * 3); continue; }
      const dx = bx - a.x, dz = bz - a.z;
      a.talkYaw = clamp(wrap(Math.atan2(dx, dz) - a.yaw), -1.2, 1.2);
      if (a.focus) a.talkW = 0.95;
      a.gaze = -0.55 * clamp(Math.atan2(by - a.y - (a.seated ? 1.0 : 1.6), Math.hypot(dx, dz)), -0.4, 1.1);
    }
  }
  // The umpire's call, or the kid's, a moment after the ball has gone up; each point has the next one.
  cue() {
    this.call = null;
    const n = this.calls.length, d = this.d;
    if (!n || !d) return;
    const t0 = d.tl + 0.8, [id, text] = this.calls[((this.Pn % n) + n) % n], dur = 1.6 + 0.055 * text.length, a = this.find(id);
    if (!a || this.u < t0 || this.u > t0 + dur) return;
    a.speaking = true;
    this.call = { a, id, key: `${id}:call:${this.Pn}`, text, u: (this.u - t0) / dur };
  }
  says(out) {
    const n = out.length;
    super.says(out);
    const c = this.call;
    if (!c) return;
    for (let i = out.length - 1; i >= n; i--) if (out[i].id === c.id) out.splice(i, 1);
    out.push({ id: c.id, key: c.key, x: c.a.x, y: c.a.y + c.a.head + 0.1, z: c.a.z, text: c.text, u: c.u });
  }
  pose(a, t, br, k) {
    const u = this.u, d = this.d;
    if (this.watchers.includes(a)) {
      const waits = this.waits(a);
      if (a.late && this.pat && this.tau < 0) {
        cross();
        hands(0.49, 0.16 + 0.12 * Math.sin(t * 6), 0.12, -0.2, 0.42, 0.34);
        return { nod: 0.18 };
      }
      if (a.act === "watch" || (waits && this.tau >= 2.1)) {
        this.clap(this.tau - (waits ? 2.1 : 0), t, waits ? 0 : a.ph);
        return { nod: a.gaze };
      }
    }
    switch (a.act) {
      case "play": return this.play(a, t, u, d);
      case "umpire": {
        const hy = stand(br);
        hands(0.22, 0.95, 0.32, -0.22, 0.95, 0.32);
        gesture(t, a.ph, hy, k);
        return { nod: a.gaze };
      }
      case "ballkid": return this.fetch(a, t, u, d, br);
      case "berries": {
        const hy = cross(), c = (t / 6 + a.ph) % 1, m = c < 0.15 ? 0 : c < 0.32 ? sstep(0.15, 0.32, c) : c < 0.5 ? 1 : 1 - sstep(0.5, 0.68, c);
        const dip = c < 0.15 ? Math.sin((c / 0.15) * PI) : 0;
        hands(0.12 - 0.08 * m - 0.14 * dip, 0.46 + 0.4 * m - 0.03 * dip, 0.32 - 0.14 * m, -0.1, 0.44, 0.32);
        gesture(t, a.ph, hy, k * 0.6 * (1 - m));
        a.berry = c > 0.1 && c < 0.45;
        return { nod: m > 0.5 ? 0.12 : a.gaze, hold: "bowl" };
      }
      default: return null;
    }
  }
  // A player's body: knees bent and on their toes, shuffling as they go; the racket hand through its forehand at each
  // ball of theirs, the other out for balance (and for the serve, holding the ball the kid sent).
  play(a, t, u, d) {
    const g = a.gait, mv = a.mv, F = FEET_PLAY, sp = 0.2 + 0.06 * mv * Math.sin(g);
    RIG.hy = 0.64 - 0.03 * mv * Math.abs(Math.sin(g)) + 0.008 * Math.sin(t * 4 + a.ph) * (1 - mv); RIG.hz = 0; RIG.lean = 0.18; RIG.knee = null;
    F[0] = sp; F[1] = 0.12 + 0.07 * mv * Math.max(0, Math.cos(g)); F[2] = 0.05;
    F[3] = -sp; F[4] = 0.12 + 0.07 * mv * Math.max(0, -Math.cos(g)); F[5] = -0.03;
    RIG.feet = F;
    let ds = 9;
    for (let i = a.side === d.sv ? 0 : 1; i < d.n; i += 2) { const e = u - (T_PREP + i * T_SHOT); if (Math.abs(e) < Math.abs(ds)) ds = e; }
    const S = ds > -0.9 && ds < 1.0 ? keyed(SWING, ds, SW, true) : REST, H = RIG.hands;
    H[0] = S[0]; H[1] = S[1]; H[2] = S[2]; a.th = S[3];
    let lx = -0.04, ly = 0.9, lz = 0.38;
    const bal = ds > -0.5 && ds < 0.6 ? Math.sin(((ds + 0.5) / 1.1) * PI) : 0;
    lx += (-0.32 - lx) * bal; ly += (1.0 - ly) * bal; lz += (0.28 - lz) * bal;
    if (a.side === d.sv && u < T_PREP + 0.2) {
      const m = sstep(1.1, 1.5, u) * (1 - sstep(2.15, 2.4, u)), up = sstep(T_TOSS - 0.05, T_TOSS + 0.1, u);
      lx += (-0.1 - lx) * m; ly += (1.0 + 0.14 * up - ly) * m; lz += (0.42 - lz) * m;
    }
    H[3] = lx; H[4] = ly; H[5] = lz;
    return { nod: a.gaze, hold: "racket" };
  }
  // The ball kid: crouched by the post, up to throw the next ball in, and up on their toes reaching after one that floats.
  fetch(a, t, u, d, br) {
    const tau = u - d.tl, thr = u < 1.7 ? 1 - sstep(1.3, 1.7, u) : 0;
    const reach = tau > 0 ? sstep(0.4, 1.0, tau) * (1 - sstep(3.0, 3.8, tau)) : 0, rise = tau > 0 ? sstep(T_FLOAT - 0.6, T_FLOAT, tau) : 0;
    const up = Math.max(thr, reach, rise), low = 1 - up;
    stand(br);
    RIG.hy = 0.68 - 0.15 * low; RIG.lean = 0.05 + 0.3 * low;
    keyed(THROW, u, TH);
    const H = RIG.hands, rh = thr > 0 ? TH : null;
    H[0] = 0.17; H[1] = 0.46; H[2] = 0.3; H[3] = -0.17; H[4] = 0.46; H[5] = 0.3;
    if (rh) for (let j = 0; j < 3; j++) { H[j] += (rh[j] - H[j]) * thr; H[3 + j] += ([-0.2, 0.85, 0.25][j] - H[3 + j]) * thr; }
    for (let j = 0; j < 3; j++) { const R = [0.16, 1.66, 0.2][j]; H[j] += (R - H[j]) * reach; H[3 + j] += ((j ? R : -R) - H[3 + j]) * reach; }
    return { nod: a.gaze, lift: 0.08 * reach * Math.abs(Math.sin(tau * 6)) };
  }
  held(p, a, hold, t) {
    const H = this.H;
    if (hold === "racket") {
      // A wooden racket, its face across the line of the handle.
      p.frame(H[0], H[1], H[2], a.yaw + a.th, 1, 0);
      p.seg(0, 0, -0.06, 0, 0, 0.23, 0.036, GRIP);
      for (const s of [-1, 1]) p.seg(0, 0, 0.2, 0, s * 0.07, 0.28, 0.018, RACKET);
      p.add(TORUS, 0, 0, 0.415, 0.3, 0.24, 0.25, RACKET, MATTE, 0, 0, HALF);
      for (const dz of [-0.06, 0, 0.06]) { const hh = 0.1 * Math.sqrt(1 - (dz / 0.126) ** 2); p.seg(0, -hh, 0.415 + dz, 0, hh, 0.415 + dz, 0.006, STRING); }
      for (const dy of [-0.045, 0, 0.045]) { const hl = 0.126 * Math.sqrt(1 - (dy / 0.1) ** 2); p.seg(0, dy, 0.415 - hl, 0, dy, 0.415 + hl, 0.006, STRING); }
    } else if (hold === "bowl") {
      p.frame(a.x, a.y, a.z, a.yaw, 1, 0);
      p.add(CYL, -0.1, 0.37, 0.32, 0.2, 0.06, 0.2, K.cream);
      for (let j = 0; j < 5; j++) p.add(BALL, -0.1 + 0.05 * Math.sin(j * 2.5), 0.44, 0.32 + 0.05 * Math.cos(j * 2.5), 0.05, 0.06, 0.05, BERRY);
      if (a.berry) {
        p.frame(H[0], H[1], H[2], a.yaw, 1, 0);
        p.add(BALL, 0, 0.03, 0.04, 0.05, 0.065, 0.05, BERRY);
        p.add(CONE, 0, 0.06, 0.04, 0.045, 0.02, 0.045, K.leafDark);
      }
    }
  }
  draw(p, t, night) {
    super.draw(p, t, night);
    const g = this.g, b = this.bw, s = this.bs;
    if (s > 0.01) {
      const z = 0.15 * s;
      p.frame(b[0], b[1], b[2], t * 2, 1, 0);
      p.add(BALL, 0, 0, 0, z, z, z, FUZZ, GLOW, 0, 0.35 + 0.5 * night);
      p.glow(0, 0, 0, 0.32 * s, FUZZ, 0.35 + 0.45 * night);
      for (let k = 0; k < 4; k++) {
        const q = this.tw[k];
        if (!q[3]) continue;
        p.frame(q[0], q[1], q[2], 0, 1, 0);
        p.glow(0, 0, 0, 0.17 * s * (1 - 0.18 * k), FUZZ, 0.3 - 0.06 * k);
      }
      clock(p, b[0], b[1], b[2], this.fluff * s, t, 0, night);
      p.blob(b[0], g.y, b[2], 0.08, 0.08, 0, 0.4 * clamp(1 - (b[1] - g.y) / 5, 0, 1));
    }
    // Every ball that ever floated off, still up there.
    for (let i = 0; i < g.lost.length; i++) {
      const L = g.lost[i], x = L[0] + 0.25 * Math.sin(t * 0.21 + i), y = L[1] + 0.35 * Math.sin(t * 0.37 + i * 1.7), z = L[2] + 0.25 * Math.cos(t * 0.17 + i * 2.3);
      p.frame(x, y, z, 0, 1, 0);
      p.add(BALL, 0, 0, 0, 0.12, 0.12, 0.12, FUZZ, GLOW, 0, 0.4 + 0.5 * night);
      p.glow(0, 0, 0, 0.45, FUZZ, 0.2 + 0.5 * night);
      clock(p, x, y, z, 1, t, i, night);
    }
  }
}

// Gatherings kept in modules of their own (the circuit) register their scene here.
export const SCENES = {};
// People a gathering laid out in a chunk; `used` holds the ids already out somewhere else.
export function makeScene(g, env, used) {
  const sc = g.kind === "souk" ? new Souk(g, env, used) : g.kind === "picnic" ? new Picnic(g, env, used) : g.kind === "tennis" ? new Tennis(g, env, used)
    : SCENES[g.kind] ? new SCENES[g.kind](g, env, used) : null;
  return sc && (sc.agents.length || sc.rider) ? sc : null;
}
export { Scene, SEATED, RIG, stand, cross, hands, gesture, ease, wrap, clamp, sstep, hashOf, fwdOf };
