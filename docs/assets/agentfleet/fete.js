// The gatherings of Eternia: the souk in the Sands and the picnics out on the green, where agents who once worked for
// a living now do the thing they always meant to do once the work was done. Each is laid out with its chunk (an `EXTRA`
// builder run by buildStatic), leaving behind where its people sit; `makeScene` then brings those people to life, each at
// their own small business, talking among themselves in little circles that turn to look at whoever is speaking.
import { MESH, MAT } from "./render.js";
import {
  EXTRA, person, puff, lookOf, C, flyingCarpet, K, shade, pick, brassLantern, dallah, kilim, cushion, palm, ground, KILIM, LANTERN_GLASS,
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

// A striped cloth from the back of a stall (z0, high) down to the front (z1, lower), its front edge cut in points.
function awning(p, w, yBack, yFront, z0, z1, cols) {
  const n = Math.max(4, Math.round(w / 0.45)), sw = w / n, zm = (z0 + z1) / 2, ym = (yBack + yFront) / 2;
  const pitch = Math.atan2(yBack - yFront, z1 - z0), len = Math.hypot(z1 - z0, yBack - yFront);
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + (k + 0.5) * sw;
    p.add(BOX, x, ym, zm, sw + 0.005, 0.035, len, cols[k % 2], WOOL, 0, 0, 0, pitch);
    p.add(BOX, x, yFront - 0.1, z1 + 0.01, sw * 0.62, sw * 0.62, 0.02, cols[k % 2], WOOL, 0.12, 0, 0, 0, PI / 4);
  }
}
// A market stall facing local +z: four poles, an awning, a cloth hung at the back and (most of them) a counter.
function booth(p, v, o = {}) {
  const st = pick(STRIPES, v), W = o.w ?? 3.2;
  for (const sx of [-1, 1]) {
    p.add(CYL, sx * W / 2, 0, 1.05, 0.09, 2.36, 0.09, K.wood);
    p.add(CYL, sx * W / 2, 0, -1.3, 0.09, 2.78, 0.09, K.wood);
    p.solid(sx * W / 2, 1.05, 0.12);
  }
  awning(p, W + 0.3, 2.78, 2.34, -1.4, 1.16, st);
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
  const g = { kind: "souk", id: "souk", name: f.name, x: it.x, y: h + 0.03, z: it.z, yaw: it.yaw, r: f.r, seats, hover };
  const at = (lx, ly, lz) => { const w = p.world(lx, ly, lz); return { x: w[0], y: w[1], z: w[2] }; };
  const seat = (role, act, lx, lz, lyaw, ly = 0.03) => seats.push({ role, act, ...at(lx, ly, lz), yaw: fwdOf(p) + lyaw });
  const stall = (deg, fn) => { const a = deg * D; p.push(R * Math.sin(a), 0, R * Math.cos(a), a + PI); fn(((deg + 360) % 97) / 97); p.pop(); };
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
    p.add(BOX, x, 1.1, z, 1.5, 2.2, 0.6, c, STONE, 0, 0, a);
    p.add(BOX, x * 0.978, 1.62, z * 0.978, 1.5, 0.12, 0.02, ZELLIGE[0], STONE, 0, 0, a);
    p.add(BOX, x, 2.34, z, 0.55, 0.32, 0.6, c, STONE, 0, 0, a);
    p.add(BOX, x, 2.56, z, 0.28, 0.14, 0.6, c, STONE, 0, 0, a);
    p.block(x, z, 0.78, 0.32, a);
  }
  // The gate: two round piers and a pointed arch with a lantern hung at its crown.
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
    p.add(CYL, x, 0, z, 0.72, 2.8, 0.72, MUD, STONE);
    p.add(CONE, x, 2.8, z, 0.72, 0.5, 0.72, MUD, STONE);
    p.solid(x, z, 0.4);
  }

  // Lantern strings from four poles, along the sides and corner to corner over the fountain.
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
    awning(p, 5.0, 3.0, 2.78, -1.95, 1.55, STRIPES[0]);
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
    booth(p, v, { counter: false });
    for (const sx of [-0.85, 0.85]) for (const sz of [0.05, 0.4]) p.seg(sx, 0, sz, sx, 0.68, sz, 0.05, K.iron);
    p.add(BOX, 0, 0.78, 0.22, 1.9, 0.22, 0.42, K.iron, STONE);
    for (let k = 0; k < 9; k++) p.add(BALL, -0.8 + k * 0.2, 0.89, 0.22 + 0.06 * Math.sin(k * 2.1), 0.075, 0.045, 0.075, K.ember, GLOW, 0, 1);
    for (let k = 0; k < 6; k++) {
      const x = -0.65 + k * 0.26;
      p.add(BOX, x, 0.97, 0.22, 0.015, 0.015, 0.8, K.iron);
      for (let j = 0; j < 5; j++) p.add(BALL, x, 0.97, 0.05 + j * 0.085, 0.045, 0.038, 0.038, [LAMB, ONION, LAMB, PEPPER, LAMB][(j + k) % 5]);
    }
    p.chimney(0, 1.0, 0.22);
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
    booth(p, v);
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
    booth(p, v);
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
    booth(p, v);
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
    booth(p, v, { counter: false });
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
    booth(p, v);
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
    booth(p, v, { counter: false });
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

// ---------------------------------------------------------------------------------------------------------------------
// The people. A rigged agent's hands are placed by the act it's at; the rest use the poses everyone else has.
const SEATED = new Set(["hookah", "listen", "dice", "tea", "sitread", "music", "knit", "sit"]);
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
    const ph = a.ph, k = a.talk, br = Math.sin(t * 1.9 + ph) * 0.005;
    let pose = null, nod = 0, headYaw = 0, hold = null, c = 0, hy = 0;
    switch (a.act) {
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
        nod = 0.1 - 0.3 * draw; hold = "hose";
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
    const w = Math.max(a.attend, a.talkW), ay = a.attend >= a.talkW ? a.attendYaw : a.talkYaw;
    person(p, a.x, a.y, a.z, a.yaw, a.look, { t, night, pose: pose ?? undefined, rig: pose ? undefined : RIG, nod, headYaw, attend: w, attendYaw: ay, wave: a.wave, hand: this.H });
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
    }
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
  draw(p, t, night) {
    super.draw(p, t, night);
    const g = this.g;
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
      flyingCarpet(p, r.x, r.y, r.z, r.yaw, { t, v: 0.37, night, crew: r.look, roll: 0.08, pitch: 0.03 * Math.sin(t * 0.9) });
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

// People a gathering laid out in a chunk; `used` holds the ids already out somewhere else.
export function makeScene(g, env, used) {
  const sc = g.kind === "souk" ? new Souk(g, env, used) : g.kind === "picnic" ? new Picnic(g, env, used) : null;
  return sc && (sc.agents.length || sc.rider) ? sc : null;
}
