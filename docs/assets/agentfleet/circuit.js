// The Slowstone Circuit: a motor-racing circuit on the downs, its long straights and hairpins borrowed from a famous
// one, where seven agents who spent their lives racing to finish now go round and round at a walking pace in whatever
// they always wanted to drive (a snail, a bathtub, a grand piano), and nobody has ever overtaken anybody on purpose.
// The ducks have right of way. The sofa stops every lap for tea. Every name on the leaderboard is in first place.
// `EXTRA.circuit` lays it out with its chunk; the `Circuit` scene drives it.
import { MESH, MAT } from "./render.js";
import { EXTRA, person, puff, lookOf, C, K, shade, wheel, DRIVE, garland, bunting, cushion, duck, flyingCarpet } from "./models.js";
import { Scene, SCENES, stand, cross, hands, gesture, RIG, ease, wrap, clamp, sstep } from "./fete.js";

const { BALL, LUMP, BOX, CYL, CONE, TORUS } = MESH;
const { MATTE, WOOL, STONE, GLOW, PUFF } = MAT;
const PI = Math.PI, TAU = 2 * PI, HALF = PI / 2;

// ---------------------------------------------------------------------------------------------------------------------
// The track, in metres from the middle of the circuit (north is -z). Cars go clockwise seen from above: east along the
// pit straight, down the east side, west along the south straight past the grandstand and the duck crossing, round the
// west hairpin, through the infield loop, and back up to the start.
const CP = [
  [-13, -18.5], [0, -19], [12, -18], [18.5, -14.5], [20.5, -8], [18.5, -2.5], [19, 3], [17, 10.5], [9, 14], [-4, 16], [-13, 15.5],
  [-19, 13], [-21, 8], [-16.5, 4], [-9.5, 3.5], [-4.5, 1.5], [-4, -2.5], [-8, -5], [-14, -5.5], [-19.5, -8], [-21.5, -12.5], [-19, -17],
];
const HALF_W = 2, LANE_OFF = 0.95, ACCEL = 0.8, BRAKE = 1.6;
// A closed Catmull-Rom loop through the points, resampled every quarter metre, with its heading, its curvature (the
// inside of a bend is on the side of its sign, laterally) and the fastest anyone would sensibly take each bit of it.
const T = (() => {
  const n = CP.length, raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = CP[(i - 1 + n) % n], p1 = CP[i], p2 = CP[(i + 1) % n], p3 = CP[(i + 2) % n];
    for (let j = 0; j < 20; j++) {
      const t = j / 20, t2 = t * t, t3 = t2 * t, c = k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
      raw.push([c(0), c(1)]);
    }
  }
  const m = raw.length, cum = [0];
  for (let i = 1; i <= m; i++) { const a = raw[i - 1], b = raw[i % m]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[m], N = Math.round(L / 0.25), ds = L / N, X = new Float64Array(N), Z = new Float64Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    const s = i * ds;
    while (j < m - 1 && cum[j + 1] < s) j++;
    const u = (s - cum[j]) / (cum[j + 1] - cum[j]), a = raw[j], b = raw[(j + 1) % m];
    X[i] = a[0] + (b[0] - a[0]) * u; Z[i] = a[1] + (b[1] - a[1]) * u;
  }
  const Y = new Float64Array(N), K0 = new Float64Array(N), Kr = new Float64Array(N), R = new Float64Array(N), V = new Float64Array(N);
  for (let i = 0; i < N; i++) { const a = (i - 1 + N) % N, b = (i + 1) % N; Y[i] = Math.atan2(X[b] - X[a], Z[b] - Z[a]); }
  for (let i = 0; i < N; i++) K0[i] = wrap(Y[(i + 1) % N] - Y[(i - 1 + N) % N]) / (2 * ds);
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -4; k <= 4; k++) s += K0[(i + k + N) % N]; Kr[i] = s / 9; }
  for (let i = 0; i < N; i++) { R[i] = 1 / Math.max(Math.abs(Kr[i]), 1e-3); V[i] = Math.min(0.9 * Math.sqrt(R[i]) + 0.4, 6); }
  for (let pass = 0; pass < 2; pass++) for (let k = 2 * N; k > 0; k--) { const i = k % N, h = (k - 1) % N; V[h] = Math.min(V[h], Math.sqrt(V[i] * V[i] + 2 * BRAKE * ds)); }
  return { N, L, ds, X, Z, Y, K: Kr, R, V };
})();
const idx = s => { const u = (s / T.ds) % T.N; return u < 0 ? u + T.N : u; };
const fwd = (a, b) => (((b - a) % T.L) + T.L) % T.L;
const near = s => Math.round(idx(s)) % T.N;
const curv = s => T.K[near(s)], radius = s => T.R[near(s)], limit = s => T.V[near(s)];
// The point `off` metres to the side of the line at s (positive is the car's right, mostly the outside), and the heading.
function along(s, off, out) {
  const u = idx(s), i = u | 0, f = u - i, j = (i + 1) % T.N, y = T.Y[i] + wrap(T.Y[j] - T.Y[i]) * f;
  out[0] = T.X[i] + (T.X[j] - T.X[i]) * f + Math.cos(y) * off; out[1] = T.Z[i] + (T.Z[j] - T.Z[i]) * f - Math.sin(y) * off; out[2] = y;
  return out;
}
function sOf(x, z) {
  let b = 0, d = Infinity;
  for (let i = 0; i < T.N; i++) { const e = (T.X[i] - x) ** 2 + (T.Z[i] - z) ** 2; if (e < d) { d = e; b = i; } }
  return b * T.ds;
}
function clearOfTrack(x, z, r) {
  for (let i = 0; i < T.N; i += 2) if ((T.X[i] - x) ** 2 + (T.Z[i] - z) ** 2 < r * r) return false;
  return true;
}
// The places along it: the line, the pit lane in and out (it runs on the outside of the pit straight, under the Wing),
// the sofa's box, and the duck crossing on the south straight.
const S0 = sOf(-4, -19), SA = sOf(-12, -18.6), SB = sOf(13, -17.8), SBOX = sOf(3, -19), SX = sOf(-1.5, 15.6), PL = fwd(SA, SB), PIT = 4.3;
const pitOff = s => { const u = fwd(SA, s); return u > PL ? 0 : PIT * sstep(0, 6, u) * (1 - sstep(PL - 6, PL, u)); };
export function trackside(x, z) {
  if (!clearOfTrack(x, z, HALF_W + 0.75)) return false;
  if (z > -19 || x < -15 || x > 16) return true;
  const s = sOf(x, z), pit = along(s, pitOff(s), [0, 0, 0]);
  return Math.hypot(x - pit[0], z - pit[1]) > 1.8;
}
const POND = [-1, 21.5, 2.5], PUDDLE = [-3, 10.5, 1.2];
const HORNS = [[-8, 3.3, -11], [15, 3.3, -5], [-1, 3.3, 6], [-25.5, 3.3, -3], [8, 3.3, 19.5], [0, 5.5, -27.6]];
const KEEP = [[-10.6, -29.5, 11.8, -25.3], [0.4, 4.7, 13.6, 9.7], [-8.2, -14.2, -5.8, -11.8], [6.2, -12.8, 9.8, -11.2], [-3.8, 18.7, 1.8, 24.3], [-4.4, 9.1, -1.6, 11.9]];
const kept = (x, z) => KEEP.some(([a, b, c, d]) => x > a && x < c && z > b && z < d) || Math.hypot(x, z) > 30;
const SKY = C("#bfe3ef"), ROSE = C("#f2b8c6"), MINT = C("#bfe8cf"), BUTTER = C("#f6e2a0"), LILAC = C("#cdbbe8"), ORANGE = C("#f08a3c");
const ASPHALT = C("#8f8a82"), PITLANE = C("#a8a196"), KERB = C("#d2463a"), DUCKY = C("#e8c64a"), MALLOW = [ROSE, K.white, MINT, BUTTER];

// ---------------------------------------------------------------------------------------------------------------------
// The circuit laid out with its chunk.
// A band along the track from sa for len metres at the side off(s): straight boxes, a new one wherever it bends, with a
// round pad at each joint that turns so the outside of a bend doesn't open up.
function lay(p, sa, len, off, w, y, h, col, mat = STONE, step = 1.5, turn = 0.09, pads = false) {
  const A = along(sa, off(sa), [0, 0, 0]), B = [0, 0, 0];
  let u = 0, last = null;
  while (u < len - 1e-3) {
    let v = u;
    do { v = Math.min(len, v + 0.25); along(sa + v, off(sa + v), B); } while (v < len && v - u < step && Math.abs(wrap(B[2] - A[2])) < turn);
    const dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    p.pin((A[0] + B[0]) / 2, (A[1] + B[1]) / 2).add(BOX, (A[0] + B[0]) / 2, y, (A[1] + B[1]) / 2, w, h, l + 0.06, col, mat, 0, 0, yaw);
    if (pads && last !== null && Math.abs(wrap(yaw - last)) > 0.03) p.add(CYL, A[0], y - h / 2, A[1], w, h, w, col, mat);
    last = yaw; A[0] = B[0]; A[1] = B[1]; A[2] = B[2]; u = v;
  }
}
// A teapot in the current frame, spout to +z, its base at the origin.
function teapot(p, x, y, z, yaw, s, col, pitch = 0) {
  p.push(x, y, z, yaw, pitch, 0, s);
  p.add(BALL, 0, 0.15, 0, 0.32, 0.27, 0.32, col);
  p.add(CYL, 0, 0, 0, 0.2, 0.04, 0.2, shade(col, 0.85));
  p.add(BALL, 0, 0.29, 0, 0.17, 0.06, 0.17, shade(col, 0.9));
  p.add(BALL, 0, 0.33, 0, 0.05, 0.05, 0.05, shade(col, 0.75));
  p.seg(0, 0.1, 0.12, 0, 0.24, 0.27, 0.05, col);
  p.add(TORUS, 0, 0.17, -0.17, 0.17, 0.19, 0.45, col, MATTE, 0, 0, HALF);
  p.pop();
}
const CAR_COL = [C("#a9c47a"), C("#f3f1ea"), C("#e8e2d0"), C("#dfe9f2"), C("#7a2f2f"), C("#2b2733"), C("#f2c9d2")];

EXTRA.circuit = function circuit(p, it) {
  const f = it.f, seats = [], A = [0, 0, 0], B = [0, 0, 0];
  const home = () => p.frame(it.x, f.h, it.z, 0, 1, 0.3);
  const seat = (role, act, x, y, z, yaw) => seats.push({ role, act, x: it.x + x, y: f.h + y, z: it.z + z, yaw });
  const flat = (x0, z0, x1, z1, w, col, y = 0.047) => p.pin(x0, z0).add(BOX, (x0 + x1) / 2, y, (z0 + z1) / 2, w, 0.012, Math.hypot(x1 - x0, z1 - z0) + w, col, MATTE, 0, 0, Math.atan2(x1 - x0, z1 - z0));
  home();
  // The tarmac, a soft warm grey; its white edges; the pit lane peeling off under the Wing behind a low white wall.
  lay(p, SA, PL, pitOff, 2.4, 0.02, 0.04, PITLANE, STONE, 0.75, 0.09, true);
  lay(p, 0, T.L, () => 0, 2 * HALF_W, 0.025, 0.05, ASPHALT, STONE, 1.5, 0.09, true);
  for (const side of [-1, 1]) lay(p, 0, T.L, () => side * 1.9, 0.12, 0.056, 0.012, K.white, MATTE, 2, 0.12);
  lay(p, SA + 7, PL - 14, () => 2.55, 0.16, 0.2, 0.4, K.white, STONE, 2, 0.2);
  // The line, two rows of chequers; the grid behind it, staggered; and the yellow stripes of the duck crossing.
  for (let r = 0; r < 2; r++) for (let k = 0; k < 10; k++) {
    along(S0 + 0.2 + r * 0.4, -1.8 + k * 0.4, A);
    p.pin(A[0], A[1]).add(BOX, A[0], 0.058, A[1], 0.4, 0.012, 0.4, (r + k) % 2 ? K.ink : K.white, MATTE, 0, 0, A[2]);
  }
  for (let k = 0; k < 7; k++) {
    along(S0 - 2.2 - 2.1 * k, k % 2 ? LANE_OFF : -LANE_OFF, A);
    p.pin(A[0], A[1]).add(BOX, A[0], 0.058, A[1], 1.1, 0.012, 0.12, K.white, MATTE, 0, 0, A[2]);
  }
  for (let k = -2; k <= 2; k++) { along(SX, k * 0.8, A); p.pin(A[0], A[1]).add(BOX, A[0], 0.058, A[1], 0.4, 0.012, 1.6, DUCKY, MATTE, 0, 0, A[2]); }
  // Red and white kerbs on the inside of every bend worth the name; on the outside, something soft to run into.
  for (let s = 0, k = 0; s < T.L; s += 0.5, k++) {
    if (radius(s) > 10) continue;
    along(s + 0.25, Math.sign(curv(s)) * 2.15, A);
    p.pin(A[0], A[1]).add(BOX, A[0], 0.04, A[1], 0.5, 0.07, 0.52, k % 2 ? K.white : KERB, MATTE, 0, 0, A[2]);
  }
  for (let s = 0, k = 0; s < T.L; s += 1.2, k++) {
    const R = radius(s);
    if (R > 12) continue;
    along(s, -Math.sign(curv(s)) * 3.0, A);
    if (kept(A[0], A[1]) || !clearOfTrack(A[0], A[1], 2.75)) continue;
    p.pin(A[0], A[1]);
    if (R < 7) for (let j = 0; j < 3; j++) p.add(CYL, A[0], 0.02 + j * 0.3, A[1], 0.52, 0.29, 0.52, MALLOW[(k + j) % 4], WOOL, 0, 0, k);
    else {
      p.add(BOX, A[0], 0.26, A[1], 0.55, 0.5, 1.1, K.straw, WOOL, 0, 0, A[2]);
      for (const d of [-0.3, 0.3]) { along(s + d, -Math.sign(curv(s)) * 3.0, B); p.add(BOX, B[0], 0.26, B[1], 0.58, 0.52, 0.04, shade(K.straw, 0.7), MATTE, 0, 0, A[2]); }
    }
  }
  // The gantry over the line, five green lamps that have never once been red.
  along(S0, 0, A);
  p.push(A[0], 0, A[1], A[2]).pin();
  for (const x of [-2.7, 2.85]) p.add(BOX, x, 2.2, 0, 0.22, 4.4, 0.22, K.white, STONE);
  // Deep enough to read from above, chequered along its top, the lamps set in it like sweets in a tin.
  p.add(BOX, 0.07, 4.3, 0, 6.0, 0.5, 0.9, K.cream, STONE);
  for (let k = 0; k < 12; k++) for (const z of [-0.22, 0.22]) p.add(BOX, -2.68 + k * 0.5, 4.56, z, 0.5, 0.02, 0.44, (k + (z > 0)) % 2 ? K.oxblood : K.cream);
  for (const z of [-0.46, 0.46]) p.add(BOX, 0.07, 4.3, z, 6.04, 0.5, 0.02, K.oxblood);
  for (let k = 0; k < 5; k++) {
    p.add(BALL, -1.6 + 0.8 * k, 4.58, 0, 0.36, 0.24, 0.36, C("#8fe8b0"), GLOW, 0, 1);
    for (const z of [-0.47, 0.47]) p.add(BALL, -1.6 + 0.8 * k, 4.3, z, 0.24, 0.24, 0.06, C("#8fe8b0"), GLOW, 0, 1);
    p.glow(-1.6 + 0.8 * k, 4.7, 0, 0.6, C("#8fe8b0"), 0.45);
  }
  p.pop();
  // The starter's rostrum on the pit wall, just short of the line.
  along(S0 - 1.5, 2.6, A);
  p.pin(A[0], A[1]).add(BOX, A[0], 0.3, A[1], 0.8, 0.6, 0.8, K.white, STONE, 0, 0, A[2]);
  p.add(BOX, A[0], 0.62, A[1], 0.9, 0.04, 0.9, K.oak, MATTE, 0, 0, A[2]);
  // The sofa's box, outlined in the pit lane, and the tea trolley by it.
  const box = [[-1.2, -0.95], [1.2, -0.95], [1.2, 0.95], [-1.2, 0.95]].map(([ds, dl]) => along(SBOX + ds, PIT + dl, [0, 0, 0]));
  for (let k = 0; k < 4; k++) { const a = box[k], b = box[(k + 1) % 4]; flat(a[0], a[1], b[0], b[1], 0.08, K.white); }
  p.push(6.0, 0, -24.95, 0).pin();
  p.add(BOX, 0, 0.82, 0, 0.9, 0.05, 0.5, K.oak); p.add(BOX, 0, 0.3, 0, 0.9, 0.04, 0.5, K.oak);
  for (const sx of [-0.42, 0.42]) for (const sz of [-0.22, 0.22]) { p.seg(sx, 0.08, sz, sx, 0.82, sz, 0.035, K.brass); p.add(BALL, sx, 0.06, sz, 0.1, 0.1, 0.1, K.tyre); }
  teapot(p, -0.18, 0.85, 0, HALF, 1.1, K.brass);
  for (let k = 0; k < 4; k++) { p.add(CYL, 0.12 + 0.12 * (k % 2), 0.85, -0.12 + 0.2 * (k >> 1), 0.09, 0.07, 0.09, K.cream); }
  p.add(BOX, 0.2, 0.36, 0, 0.5, 0.08, 0.3, K.honey);
  p.pop();
  // The Wing: five garages open to the pit lane, each painted inside a different pastel; a terrace over them for the
  // commentators; and a roof that couldn't decide where to stop rolling.
  const WX = 10, WZ0 = -25.6, WZ1 = -29, WZ = (WZ0 + WZ1) / 2, WD = WZ0 - WZ1, BAYS = [SKY, ROSE, MINT, BUTTER, LILAC];
  p.pin(0, WZ).add(BOX, 0, 0.05, WZ, 2 * WX, 0.1, WD, K.stone, STONE);
  p.add(BOX, 0, 1.5, WZ1 + 0.1, 2 * WX, 3.0, 0.2, K.cream, STONE);
  for (let i = 0; i <= 5; i++) p.add(BOX, -WX + 4 * i, 1.5, WZ, 0.22, 3.0, WD, K.cream, STONE);
  for (let i = 0; i < 5; i++) {
    const x = -WX + 2 + 4 * i, c = BAYS[i];
    p.pin(x, WZ);
    p.add(BOX, x, 1.45, WZ1 + 0.22, 3.7, 2.7, 0.04, c);
    for (let j = 1; j < 7; j++) p.add(BOX, x, 0.38 * j, WZ1 + 0.25, 3.7, 0.03, 0.03, shade(c, 0.86));
    for (let j = 0; j < 3; j++) p.add(TORUS, x - 1.15, 0.14 + 0.2 * j, WZ1 + 0.85, 0.62, 0.62, 1.6, K.tyre, MATTE, 0, 0, 0, HALF);
    p.add(BOX, x + 1.05, 0.5, WZ1 + 0.6, 0.75, 0.9, 0.5, shade(BAYS[(i + 2) % 5], 0.9));
    p.add(BOX, x + 1.05, 0.98, WZ1 + 0.6, 0.78, 0.05, 0.53, K.steel);
    p.lamp(x, WZ0 + 0.5, 3.5, 0.35);
    p.add(BALL, x, 2.85, WZ + 0.4, 0.22, 0.12, 0.22, K.warm, GLOW, 0, 1);
  }
  p.pin(0, WZ).add(BOX, 0.1, 3.0, WZ - 0.1, 2 * WX + 0.4, 0.2, WD + 0.2, K.white, STONE);
  for (let i = 0; i < 10; i++) p.add(BOX, -WX + 1 + 2 * i, 2.72, WZ0 + 0.07, 2.0, 0.4, 0.05, i % 2 ? K.cream : K.oxblood);
  for (let x = -WX; x <= WX + 0.01; x += 1) p.seg(x, 3.1, WZ0 + 0.05, x, 3.95, WZ0 + 0.05, 0.04, K.white);
  p.seg(-WX, 3.95, WZ0 + 0.05, WX, 3.95, WZ0 + 0.05, 0.06, K.white);
  const roof = x => 4.6 + 0.35 * Math.sin(0.35 * x);
  for (const x of [-WX, -WX / 3, WX / 3, WX]) for (const z of [WZ0 + 0.1, WZ1 + 0.1]) p.seg(x, 3.1, z, x, roof(x) - 0.04, z, 0.1, K.white);
  for (let x = -WX - 0.5; x < WX + 0.5; x += 1) {
    const m = x + 0.5;
    p.pin(m, WZ).add(BOX, m, roof(m), WZ - 0.2, 1.06, 0.1, WD + 1.2, K.verdigris, STONE, 0, 0, 0, 0, Math.atan(0.1225 * Math.cos(0.35 * m)));
    p.add(BALL, m, roof(m) - 0.12, WZ0 + 0.35, 0.07, 0.07, 0.07, K.bulb, GLOW, 0, 1);
  }
  p.pin(10.85, -27.3);
  for (let i = 0; i < 10; i++) { const h = 0.3 * (i + 1); p.add(BOX, 10.85, h / 2, -25.9 - 0.31 * i, 1.1, h, 0.32, K.stone, STONE); }
  p.block(0, WZ, WX + 0.2, WD / 2 + 0.05).block(10.85, -27.3, 0.6, 1.7);
  // The commentary desk on the terrace: two microphones, a flask and a teapot, and binoculars nobody needs.
  p.pin(8.1, -25.95).add(BOX, 8.1, 3.55, -25.95, 2.4, 0.9, 0.5, K.oak);
  p.add(BOX, 8.1, 4.01, -25.95, 2.5, 0.04, 0.56, shade(K.oak, 0.8));
  for (const x of [7.4, 8.8]) { p.seg(x, 4.03, -25.85, x, 4.42, -25.85, 0.025, K.steel); p.add(BALL, x, 4.48, -25.85, 0.09, 0.14, 0.09, K.steel, STONE); }
  teapot(p, 8.1, 4.03, -25.9, 0.4, 0.7, K.cream);
  p.add(CYL, 7.0, 4.03, -25.9, 0.1, 0.26, 0.1, ORANGE);
  for (const dx of [-0.06, 0.06]) p.add(CYL, 9.2 + dx, 4.03, -25.95, 0.08, 0.14, 0.08, K.ink, MATTE, 0, 0, 0, HALF);
  // The leaderboard: seven names, every one of them in first place; infinity on top, for the number of laps.
  p.pin(-7, -13).add(BOX, -7, 2.6, -13, 0.3, 5.2, 0.3, K.white, STONE);
  p.add(BOX, -7, 3.35, -13, 1.6, 3.9, 0.16, K.ink);
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
    p.add(BOX, -6.92, 5.0 - 0.52 * k, -13 + s * 0.09, 1.15, 0.4, 0.03, CAR_COL[k]);
    p.add(BOX, -7.6, 5.0 - 0.52 * k, -13 + s * 0.09, 0.06, 0.3, 0.035, K.cream, GLOW, 0, 1);
    p.add(BOX, -7.63, 5.12 - 0.52 * k, -13 + s * 0.09, 0.08, 0.04, 0.035, K.cream, GLOW, 0, 1, 0, 0, 0.6);
  }
  for (const dx of [-0.24, 0.24]) p.add(TORUS, -7 + dx, 5.75, -13, 0.56, 0.5, 0.8, K.gold, MATTE, 0, 0.3);
  // The podium, three steps all the same height, and the trophy, a golden teapot.
  p.pin(8, -12);
  for (let k = -1; k <= 1; k++) p.add(BOX, 8 + k * 1.05, 0.3, -12, 1.0, 0.6, 1.0, K.white, STONE);
  teapot(p, 8, 0.6, -12, HALF, 1.6, K.gold);
  p.solid(8, -12, 1.6);
  // The grandstand on the infield, facing the south straight: three tiers of planks, cushions, a striped back.
  const ROWS = [[8.8, 0.45], [7.4, 1.05], [6.0, 1.65]], COLS = [2.5, 5.5, 8.5, 11.5], WHO = [[0, 1, 3], [0, 2, 3], [1, 2]];
  p.pin(7, 7.3);
  for (const [z, h] of ROWS) { p.add(BOX, 7, h / 2, z, 12, h, 1.4, K.plank, STONE); p.add(BOX, 7, h - 0.02, z + 0.64, 12.06, 0.05, 0.14, K.oak); }
  for (let i = 0; i < 12; i++) p.add(BOX, 1.5 + i, 1.6, 5.2, 1.0, 3.2, 0.1, [SKY, K.cream, ROSE, K.cream][i % 4]);
  ROWS.forEach(([z, h], r) => COLS.forEach((x, c) => cushion(p, x, z, 0, ((r * 4 + c) * 0.137) % 1, h + 0.06)));
  p.block(7, 7.3, 6.1, 2.2);
  // The marshal's post by the duck crossing, under a striped umbrella; a sign each way for the ducks.
  p.pin(2.5, 11.5).seg(2.5, 0, 11.5, 2.5, 2.3, 11.5, 0.05, K.oak);
  for (let k = 0; k < 8; k++) p.add(CONE, 2.5, 2.05, 11.5, 1.9, 0.5, 1.9, k % 2 ? K.cream : DUCKY, MATTE, 0, 0, (k * TAU) / 8 + 0.2);
  p.add(CYL, 1.4, 0, 11.5, 0.4, 0.45, 0.4, K.oak);
  for (const side of [-1, 1]) {
    along(SX - 5, side * 2.9, A);
    p.push(A[0], 0, A[1], A[2] + PI).pin();
    p.seg(0, 0, 0, 0, 1.4, 0, 0.06, K.white);
    p.add(BOX, 0, 1.65, 0.03, 0.5, 0.5, 0.04, DUCKY, MATTE, 0, 0, 0, 0, PI / 4);
    p.add(BALL, 0.02, 1.62, 0.06, 0.16, 0.1, 0.02, K.ink); p.add(BALL, -0.08, 1.7, 0.06, 0.07, 0.07, 0.02, K.ink);
    p.pop();
  }
  // The duck pond outside the south straight, a duck house floating on it; the puddle they visit on the infield.
  for (const [x, z, r] of [POND, PUDDLE]) {
    p.pin(x, z);
    p.add(CYL, x, 0, z, 2 * r, 0.05, 1.7 * r, K.water, GLOW, 0, 0.22);
    const n = r > 2 ? 14 : 8;
    for (let k = 0; k < n; k++) { const a = (k / n) * TAU; p.add(LUMP, x + Math.cos(a) * r * 1.02, 0.05, z + Math.sin(a) * r * 0.87, 0.34, 0.17, 0.26, K.stone, STONE, 0, 0, a); }
    for (let k = 0; k < (r > 2 ? 4 : 1); k++) p.add(BALL, x + Math.cos(k * 2.3) * r * 0.55, 0.055, z + Math.sin(k * 2.3) * r * 0.45, 0.42, 0.015, 0.4, K.leafDark);
  }
  p.pin(POND[0], POND[1]).add(CYL, POND[0] + 1.2, 0.03, POND[1] + 0.6, 0.55, 0.42, 0.55, BUTTER);
  p.add(CONE, POND[0] + 1.2, 0.45, POND[1] + 0.6, 0.75, 0.38, 0.75, KERB);
  p.add(BALL, POND[0] + 1.2, 0.2, POND[1] + 0.32, 0.16, 0.2, 0.06, K.ink);
  for (let k = 0; k < 6; k++) { const x = POND[0] - 2.4 + 0.15 * k, z = POND[1] + 1.4 + 0.1 * Math.sin(k); p.seg(x, 0, z, x + 0.06 * Math.sin(k * 3), 0.9 + 0.2 * (k % 3), z, 0.03, K.leafDark); }
  // The loudspeakers on their poles, three horns each, so the commentary carries all the way round.
  for (const [x, y, z] of HORNS) {
    p.pin(x, z);
    p.seg(x, y > 4 ? 4.6 : 0, z, x, y - 0.05, z, 0.08, K.iron);
    for (let k = 0; k < 3; k++) {
      p.push(x, y, z, (k * TAU) / 3 + 0.4);
      p.seg(0, 0, 0, 0, 0.05, 0.36, 0.08, K.cream);
      p.add(TORUS, 0, 0.06, 0.42, 0.36, 0.36, 0.5, K.cream, MATTE, 0, 0, 0, -0.15);
      p.add(BALL, 0, 0.06, 0.4, 0.3, 0.3, 0.05, shade(K.cream, 0.55), MATTE, 0, 0, 0, -0.15);
      p.pop();
    }
  }
  // Bunting: along the front of the Wing, over the grandstand, and across to the gantry.
  garland(p, [it.x - WX, it.z + WZ0 + 0.2], [it.x + WX, it.z + WZ0 + 0.2], f.h + 4.45, f.h + 4.45, 0.35);
  garland(p, [it.x + 1, it.z + 5.1], [it.x + 13, it.z + 5.1], f.h + 3.3, f.h + 3.3, 0.4);
  along(S0, -2.7, A);
  garland(p, [it.x + A[0], it.z + A[1]], [it.x - 8, it.z - 12], f.h + 4.4, f.h + 2.2, 0.5);
  home();
  p.lamp(7, 9, 6, 0.5).lamp(-1, 21, 5, 0.35).lamp(0, -23, 8, 0.5);
  // Its people: drivers on the grid (the scene takes them from there), the marshal by the duck crossing, the starter on
  // the pit wall, the commentators up on the terrace, the pit crew by the sofa's box, and a grandstand of the patient.
  for (let k = 0; k < 7; k++) { along(S0 - 2.2 - 2.1 * k, k % 2 ? LANE_OFF : -LANE_OFF, A); seat("driver", "drive", A[0], 0.05, A[1], A[2]); }
  seat("marshal", "flag", 1.6, 0.03, 12.0, 0);
  along(S0 - 1.5, 2.6, A);
  seat("starter", "start", A[0], 0.67, A[1], A[2] - HALF);
  seat("commentator", "commentate", 7.4, 3.13, -26.4, 0);
  seat("commentator", "commentate", 8.8, 3.13, -26.4, 0);
  seat("pourer", "pit-tea", 3.25, 0.03, -24.85, 0);
  seat("lollipop", "lollipop", 4.75, 0.03, -24.75, -0.35);
  ROWS.forEach(([z, h], r) => WHO[r].forEach(c => seat("spectator", "watch", COLS[c], h + 0.02, z, 0)));
  p.gathers.push({ kind: "circuit", id: "circuit", name: f.name, x: it.x, y: f.h + 0.03, z: it.z, yaw: 0, r: f.r, seats });
};

// ---------------------------------------------------------------------------------------------------------------------
// The cars, each drawn about the middle of its length on the ground, front to +z; `hs` is where its driver sits.
const FOOT = C("#b9c48a"), SHELL = C("#d9a45a"), COIL = C("#a8683a"), SLIME = C("#d6f0c8");
const ENAMEL = C("#f3f1ea"), BATHWATER = C("#9fd3e0"), RUBBER = C("#f3c623"), BUBBLE = C("#e9e2fb");
const PAPER = C("#e8e2d0"), FOLD = C("#c9bfa4"), LEATHER = C("#7a2f2f"), SHADE = C("#f1dcb0");
const LACQUER = C("#2b2733"), IVORY = C("#f4efe0"), CUP = C("#f2c9d2"), CHINA = C("#fbf7f0"), GILT = C("#d9b25a");
const BOW = [C("#e8706a"), C("#f3c55a"), C("#8cc6e8")];
const PLAY = { hy: 1.05, hz: -0.1, lean: 0.1, feet: DRIVE.feet, hands: DRIVE.hands.slice(), knee: DRIVE.knee };
function driver(p, c, hs, dz, t, rig = DRIVE) {
  if (!c.a) return;
  p.push(0, hs - 1.05, dz);
  person(p, 0, 0, 0, 0, c.a.look, { frame: false, rig, t, headYaw: c.headYaw });
  p.pop();
}
function body(p, c) { return p.frame(c.x, c.y, c.z, c.yaw, 1, c.ph).push(0, c.bob ?? 0, 0, 0, c.pitch, c.roll); }
// A snail the size of a pony, a saddle on its shell and reins to its eyes; it leaves a shining trail.
function snail(p, c, t) {
  const r = Math.sin(t * 5 + c.ph) * 0.04 * c.go;
  body(p, c);
  p.add(LUMP, 0, 0.17, 0.05, 0.92, 0.32, 2.5 + r, FOOT);
  p.add(BALL, 0, 0.45, 1.05, 0.56, 0.55, 0.62, FOOT);
  for (const sx of [-1, 1]) {
    const ex = sx * 0.3, ey = 1.17, ez = 1.46 + 0.04 * Math.sin(t * 2 + sx);
    p.seg(sx * 0.12, 0.62, 1.2, ex, ey, ez, 0.07, FOOT);
    p.add(BALL, ex, ey + 0.03, ez, 0.13, 0.13, 0.13, K.cream);
    p.add(BALL, ex, ey + 0.04, ez + 0.05, 0.06, 0.06, 0.05, K.ink);
    p.seg(sx * 0.16, 2.0, 0.1, ex, ey, ez, 0.012, K.saddle);
  }
  p.add(BALL, 0, 0.95, -0.35, 0.85, 1.15, 1.25, SHELL);
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) { const d = 1.0 - 0.22 * k; p.add(TORUS, sx * (0.37 + 0.025 * k), 0.95 + 0.05 * k, -0.35 - 0.04 * k, d, d, 0.7, COIL, MATTE, 0, 0, HALF); }
  p.add(BALL, 0, 1.5, -0.3, 0.5, 0.12, 0.62, K.saddle);
  driver(p, c, 1.55, -0.3, t);
  p.pop();
}
// A clawfoot bath on castors, still full, a rubber duck at the front and bubbles coming off the back.
function bath(p, c, t) {
  body(p, c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { p.add(BALL, sx * 0.36, 0.2, sz * 0.62, 0.16, 0.22, 0.2, K.gold); wheel(p, sx * 0.4, 0.1, sz * 0.62, 0.1, c.spin, K.brass); }
  p.add(BALL, 0, 0.62, 0, 1.0, 0.72, 1.85, ENAMEL);
  p.add(TORUS, 0, 0.95, 0, 1.02, 1.86, 0.5, ENAMEL, MATTE, 0, 0, 0, HALF);
  p.add(BALL, 0, 0.92, 0, 0.84, 0.04, 1.66, BATHWATER, GLOW, 0, 0.15);
  for (let k = 0; k < 7; k++) p.add(BALL, Math.sin(k * 2.1) * 0.32, 0.95, -0.7 + k * 0.21, 0.16, 0.08, 0.16, K.white, PUFF);
  const dy = 0.02 * Math.sin(t * 3 + c.ph);
  p.add(BALL, 0.15, 1.0 + dy, 0.58, 0.16, 0.12, 0.2, RUBBER); p.add(BALL, 0.15, 1.11 + dy, 0.66, 0.1, 0.1, 0.1, RUBBER); p.add(BALL, 0.15, 1.1 + dy, 0.72, 0.06, 0.03, 0.06, ORANGE);
  for (const sx of [-1, 1]) { p.seg(sx * 0.12, 0.95, -0.86, sx * 0.12, 1.2, -0.86, 0.05, K.brass); p.add(BALL, sx * 0.12, 1.22, -0.86, 0.09, 0.05, 0.09, K.brass); }
  p.seg(0, 0.95, 0.38, 0, 1.0, 0.24, 0.04, K.brass);
  p.add(TORUS, 0, 1.06, 0.22, 0.38, 0.38, 0.5, K.brass, MATTE, 0, 0, 0, -0.6);
  driver(p, c, 0.55, -0.32, t);
  for (let k = 0; k < 5; k++) {
    const u = (t * 0.35 + k / 5 + c.ph) % 1, s = 0.09 * (1 - 0.5 * u);
    p.add(BALL, Math.sin(k * 2.3 + u * 3) * 0.4, 1.05 + u * 1.7, -0.7 - u * 1.1, s, s, s, BUBBLE, GLOW, 0, 0.25);
  }
  p.pop();
}
// A paper boat on paper wheels, folded from a page of an old spec, the sail behind the driver.
function paper(p, c, t) {
  body(p, c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.add(TORUS, sx * 0.62, 0.26, sz * 0.75, 0.5, 0.5, 1.6, PAPER, MATTE, 0, 0, HALF);
    p.add(BOX, sx * 0.62, 0.26, sz * 0.75, 0.02, 0.42, 0.04, FOLD, MATTE, 0, 0, 0, c.spin);
  }
  p.add(BOX, 0, 0.36, 0, 1.0, 0.08, 2.0, PAPER);
  for (const sx of [-1, 1]) {
    p.add(BOX, sx * 0.56, 0.62, 0, 0.03, 0.56, 1.8, PAPER, MATTE, 0, 0, 0, 0, -sx * 0.32);
    p.seg(sx * 0.62, 0.86, -0.9, sx * 0.62, 0.86, 0.9, 0.015, FOLD);
    for (const sz of [-1, 1]) p.add(BOX, sx * 0.3, 0.62, sz * 1.08, 0.03, 0.5, 0.7, PAPER, MATTE, 0, 0, sz * sx * 0.9, 0, -sx * 0.25);
  }
  for (let k = 0; k < 4; k++) p.add(BOX, 0, 0.75 + 0.25 * k, -0.65, 0.025, 0.26, 1.3 - 0.3 * k, k % 2 ? FOLD : PAPER);
  driver(p, c, 0.6, 0.25, t);
  p.pop();
}
// A cloud that agreed to be driven, so long as it could rain a little; a small rainbow follows it about.
const PUFFS = [[0, 0.85, 0, 1.5], [0.36, 0.82, 0.5, 1.0], [-0.36, 0.82, 0.45, 1.0], [0.38, 0.88, -0.5, 1.1], [-0.38, 0.86, -0.55, 1.1], [0, 1.1, -0.75, 1.0], [0, 0.78, 0.95, 0.85], [0.25, 1.2, 0.25, 0.75], [-0.25, 1.15, -0.25, 0.85]];
function cloud(p, c, t, night) {
  c.bob = 0.3 + 0.08 * Math.sin(t * 1.3 + c.ph);
  body(p, c);
  for (const [x, y, z, s] of PUFFS) p.add(BALL, x, y, z, s, s * 0.8, s, K.white, PUFF);
  for (let k = 0; k < 9; k++) {
    const u = (t * 1.7 + k * 0.37) % 1, x = Math.sin(k * 2.7) * 0.45, z = Math.cos(k * 1.9) * 0.55;
    p.seg(x, 0.35 - u * 0.62, z, x, 0.47 - u * 0.62, z, 0.025, BATHWATER);
  }
  for (let k = 0; k < 3; k++) p.add(TORUS, 0, 0.2, -1.45, 1.4 - 0.2 * k, 1.4 - 0.2 * k, 0.35, BOW[k], GLOW, 0, 0.25 + 0.4 * night);
  driver(p, c, 1.5, 0, t);
  p.pop();
}
// A chesterfield on castors, a standard lamp at its shoulder; it stops for tea every lap.
function sofa(p, c, t, night) {
  body(p, c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(p, sx * 0.68, 0.11, sz * 0.34, 0.11, c.spin, K.brass);
  p.add(BOX, 0, 0.42, 0, 1.6, 0.34, 0.9, LEATHER);
  p.add(BOX, 0, 0.63, 0.06, 1.28, 0.12, 0.74, shade(LEATHER, 1.1));
  p.add(BOX, 0, 0.84, -0.36, 1.66, 0.62, 0.26, LEATHER);
  p.add(BALL, 0, 1.15, -0.36, 1.74, 0.2, 0.32, shade(LEATHER, 1.05));
  for (const sx of [-1, 1]) p.add(BALL, sx * 0.8, 0.74, 0, 0.3, 0.44, 1.0, shade(LEATHER, 1.05));
  for (const x of [-0.45, 0, 0.45]) for (const y of [0.74, 0.96]) p.add(BALL, x, y, -0.22, 0.04, 0.04, 0.03, shade(LEATHER, 0.6));
  p.seg(-0.78, 0.5, -0.5, -0.78, 1.95, -0.5, 0.04, K.brass);
  p.add(CONE, -0.78, 1.78, -0.5, 0.52, 0.36, 0.52, SHADE, GLOW, 0, 0.15 + 0.6 * night);
  if (night > 0.02) p.glow(-0.78, 1.82, -0.5, 1.6, K.warm, 0.6 * night);
  p.seg(0, 0.5, 0.47, 0, 1.0, 0.4, 0.05, K.brass);
  p.add(TORUS, 0, 1.06, 0.36, 0.32, 0.32, 0.5, K.oak, MATTE, 0, 0, 0, -0.5);
  p.add(CYL, 0.8, 0.96, 0.25, 0.12, 0.02, 0.12, CHINA); p.add(CYL, 0.8, 0.97, 0.25, 0.08, 0.08, 0.08, CHINA);
  driver(p, c, 0.72, -0.05, t);
  p.pop();
}
// A grand piano driven tail first by its pianist, who plays as they go; the notes hang in the air behind them.
function piano(p, c, t, night) {
  body(p, c);
  for (const [x, z] of [[-0.6, -0.55], [0.6, -0.55], [0, 1.25]]) { p.seg(x, 0.86, z, x, 0.24, z, 0.1, LACQUER); wheel(p, x, 0.13, z, 0.13, c.spin, K.brass); }
  p.add(BOX, 0, 1.0, 0.2, 1.45, 0.32, 1.5, LACQUER, STONE);
  p.add(BALL, 0, 1.0, 0.95, 1.45, 0.32, 1.25, LACQUER, STONE);
  p.add(BOX, 0, 0.92, -0.68, 1.5, 0.22, 0.36, LACQUER, STONE);
  p.add(BOX, 0, 1.04, -0.76, 1.32, 0.04, 0.2, IVORY);
  for (let k = 0; k < 9; k++) if (k % 7 !== 2 && k % 7 !== 6) p.add(BOX, -0.58 + k * 0.145, 1.07, -0.72, 0.05, 0.03, 0.11, K.ink);
  p.push(-0.72, 1.17, 0.45, 0, 0, 0.5);
  p.add(BOX, 0.7, 0, 0, 1.4, 0.03, 1.8, LACQUER, STONE);
  p.pop();
  p.seg(0.07, 1.17, 0.45, 0.07, 1.6, 0.45, 0.025, K.brass);
  p.add(BOX, 0, 0.56, -1.25, 0.8, 0.08, 0.4, LACQUER);
  for (const sx of [-1, 1]) p.seg(sx * 0.32, 0.52, -1.25, sx * 0.32, 0.25, -1.25, 0.05, LACQUER);
  const H = PLAY.hands, D = DRIVE.hands;
  for (let j = 0; j < 6; j++) H[j] = D[j];
  H[1] = 1.55 + 0.05 * Math.max(0, Math.sin(t * 9 + c.ph)); H[4] = 1.55 + 0.05 * Math.max(0, Math.sin(t * 7 + 1)); H[2] = H[5] = 0.5;
  H[0] = 0.15 + 0.12 * Math.sin(t * 0.9); H[3] = -0.15 + 0.1 * Math.sin(t * 1.1);
  driver(p, c, 0.62, -1.25, t, PLAY);
  for (let k = 0; k < 4; k++) {
    const u = (t * 0.45 + k / 4) % 1, x = Math.sin(k * 2.1 + u) * 0.5, y = 1.5 + u * 1.7, z = -0.9 - u * 1.4;
    p.add(BALL, x, y, z, 0.11, 0.08, 0.05, K.gold, GLOW, 0, 0.3 + 0.6 * night, 0, 0, 0.4);
    p.seg(x + 0.05, y, z, x + 0.05, y + 0.2, z, 0.015, K.gold, GLOW);
  }
  p.pop();
}
// A teacup on its saucer, turning slowly as it goes, its driver turning with it.
function teacup(p, c, t) {
  body(p, c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(p, sx * 0.5, 0.1, sz * 0.5, 0.1, c.spin, GILT);
  p.add(CYL, 0, 0.16, 0, 1.75, 0.1, 1.75, CHINA);
  p.add(TORUS, 0, 0.27, 0, 1.73, 1.73, 0.4, GILT, MATTE, 0, 0, 0, HALF);
  p.push(0, 0, 0, c.cup);
  p.add(BALL, 0, 0.45, 0, 1.3, 0.5, 1.3, CUP);
  p.add(CYL, 0, 0.45, 0, 1.3, 0.62, 1.3, CUP);
  p.add(TORUS, 0, 1.07, 0, 1.3, 1.3, 0.45, GILT, MATTE, 0, 0, 0, HALF);
  p.add(CYL, 0, 0.7, 0, 1.2, 0.02, 1.2, K.tea);
  p.add(TORUS, 0.7, 0.72, 0, 0.42, 0.52, 1.0, CHINA);
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + 0.4; p.add(BALL, Math.sin(a) * 0.66, 0.62, Math.cos(a) * 0.66, 0.13, 0.13, 0.13, k % 2 ? ROSE : K.white); }
  p.seg(0, 0.7, 0.22, 0, 1.25, 0.22, 0.05, GILT);
  p.add(TORUS, 0, 1.33, 0.2, 0.34, 0.34, 0.5, GILT, MATTE, 0, 0, 0, -0.6);
  driver(p, c, 0.95, -0.2, t);
  p.pop().pop();
}
const CARS = {
  snail: { len: 2.6, w: 0.5, vmax: 2.6, hs: 1.55, dz: -0.3, draw: snail },
  bath: { len: 2.0, w: 0.55, vmax: 3.6, hs: 0.55, dz: -0.32, draw: bath },
  paper: { len: 2.4, w: 0.85, vmax: 4.2, hs: 0.6, dz: 0.25, draw: paper },
  cloud: { len: 2.4, w: 0.85, vmax: 3.4, hs: 1.5, dz: 0, draw: cloud },
  sofa: { len: 1.4, w: 0.95, vmax: 3.0, hs: 0.72, dz: -0.05, draw: sofa, pits: true },
  piano: { len: 2.8, w: 0.75, vmax: 3.8, hs: 0.62, dz: -1.25, draw: piano },
  teacup: { len: 2.0, w: 0.88, vmax: 3.2, hs: 0.95, dz: -0.2, draw: teacup },
};
const ORDER = Object.keys(CARS);

// ---------------------------------------------------------------------------------------------------------------------
// The race, which has been going since the first of them arrived and has no last lap.
const RX = 0.42, RZ = 0.32, SIT = ["watch", "tea", "knit", "sitread"], FLAG_T = 2.5, STOP_T = 14, LAP_GAP = 30, CARPET_V = 1.5;
const DUCKLING = C("#f3d65a"), BILL = C("#e8a33a"), TEA_POUR = C("#a0612e");
const A1 = [0, 0, 0], A2 = [0, 0, 0], W1 = [0, 0, 0];
// Signed distance along the track from a to b, in (-L/2, L/2].
const sd = (a, b) => { const d = fwd(a, b); return d > T.L / 2 ? d - T.L : d; };
class Circuit extends Scene {
  constructor(g, env, used) {
    super(g);
    const S = env.gatherings?.circuit ?? {}, cast = (S.cast ?? []).filter(d => !used.has(d.id)), taken = new Set();
    const next = (role, car) => { const d = cast.find(c => c.role === role && !taken.has(c.id) && (!car || c.style?.car === car)); if (d) taken.add(d.id); return d; };
    this.cars = []; this.watchers = []; this.crew = {}; this.voices = [];
    for (const s of g.seats) {
      if (s.role === "driver") continue;
      const d = next(s.role);
      if (!d) continue;
      const work = d.style?.work, act = s.role === "spectator" ? (SIT.includes(work) ? work : "watch") : s.act;
      const a = this.member(d, { ...s, act });
      a.gaze = 0;
      if (s.role === "spectator") this.watchers.push(a);
      else if (s.role === "commentator") this.voices.push(a);
      else this.crew[s.role] = a;
    }
    // The seven cars, spread round the track so there is always one coming past.
    ORDER.forEach((kind, k) => {
      const d = next("driver", kind) ?? next("driver");
      if (!d) return;
      const K = CARS[kind], s = (((S0 - 3 - (k * T.L) / ORDER.length) % T.L) + T.L) % T.L, lane = k % 2 ? 1 : -1;
      const a = this.member(d, { x: g.x, y: g.y, z: g.z, yaw: 0, act: "drive" });
      const c = { kind, K, a, s, v: 0, lane, off: lane * LANE_OFF, eff: lane * LANE_OFF, pit: 0, wait: 0, laps: 0, d0: fwd(S0, s), ph: k * 1.7,
        x: 0, y: g.y + 0.02, z: 0, yaw: 0, slip: 0, pitch: 0, roll: 0, spin: 0, cup: 0, go: 0, hard: false, headYaw: 0, trail: [] };
      a.car = c;
      this.place(c, 0);
      this.cars.push(c);
    });
    // Talk among the spectators and the crew; the calls over the loudspeakers, some of them kept for a moment.
    this.calls = (S.calls ?? []).filter(c => Array.isArray(c) && this.find(c[0]) && c[1]);
    this.byTag = {};
    for (const c of this.calls) (this.byTag[c[2] ?? ""] ??= []).push(c);
    this.ci = {}; this.call = null; this.quiet = 5; this.n = 0; this.ev = [];
    (S.talk ?? []).forEach((c, i) => this.circle(c.lines ?? [], i));
    this.flagT = -99; this.clapT = -99; this.lapT = -99; this.lolly = 0; this.pour = 0; this.vis = null;
    this.carpet = (S0 + T.L / 2) % T.L; this.fy = 0;
    const pilot = cast.find(c => c.role === "carpet" && !taken.has(c.id));
    if (pilot) this.rider = { id: pilot.id, data: pilot, look: lookOf(pilot), x: g.x, y: g.y + 3.2, z: g.z, yaw: 0, head: 1.25 };
    // A mother duck and her three, between the pond and the puddle; and whether the cars are holding for them.
    this.duck = { home: 0, mode: "rest", timer: 12, x: POND[0] + 1, z: POND[1], yaw: 0, th: 0, trail: [], kids: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] };
    this.hold = false;
  }
  // A car's place in the world, from where it is along the track and to the side.
  place(c, dt) {
    const g = this.g, eff = c.off + (c.pit ? pitOff(c.s) : 0);
    if (dt > 0) c.slip = ease(c.slip, Math.atan2((eff - c.eff) / dt, Math.max(c.v, 0.4)), dt * 5);
    c.eff = eff;
    along(c.s, eff, A1);
    c.x = g.x + A1[0]; c.z = g.z + A1[1]; c.yaw = A1[2] + c.slip;
    const a = c.a, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
    a.x = c.x + sy * c.K.dz; a.z = c.z + cy * c.K.dz; a.y = g.y; a.yaw = c.yaw;
    a.head = c.K.hs + 1.37 + (c.bob ?? 0); a.busy = c.v > 0.3;
  }
  event(tag, t) { this.ev.push({ tag, t }); if (this.ev.length > 4) this.ev.shift(); }
  // How fast each car would like to go, then how fast it can: the bends, the car ahead, the ducks, the visitor, tea.
  drive(dt, t) {
    const cars = this.cars, L = T.L, V = this.vis, g = this.g;
    let vs = -1, vlat = 0;
    if (V && Math.hypot(V.x - g.x, V.z - g.z) < 34) {
      const x = V.x - g.x, z = V.z - g.z;
      vs = sOf(x, z); along(vs, 0, A2);
      vlat = (x - A2[0]) * Math.cos(A2[2]) - (z - A2[1]) * Math.sin(A2[2]);
      if (Math.abs(vlat) > 2.8 && Math.abs(vlat - pitOff(vs)) > 1.8) vs = -1;
    }
    for (const c of cars) {
      const K = c.K;
      let target = Math.min(K.vmax, limit(c.s)), ahead = null, gap = Infinity;
      c.hard = false;
      // Tea: the sofa turns into the pit lane each lap, stops in its box, and goes again when the cup is drunk.
      if (K.pits) {
        const into = fwd(SA, c.s);
        if (c.pit === 0 && fwd(c.s, SA) < 8) { c.pit = 1; c.tOff = 0; }
        if (c.pit && into < PL) {
          target = Math.min(target, 1.5);
          if (c.pit === 1) {
            const rem = fwd(c.s, SBOX);
            if (rem < PL) target = Math.min(target, Math.sqrt(2 * 1.2 * Math.max(0, rem - 0.05)));
            if (rem < 0.15 || rem > PL) { c.pit = 2; c.wait = STOP_T; c.v = 0; this.stopT = t; this.event("tea", t); }
          }
          if (c.pit === 2) { target = 0; if ((c.wait -= dt) <= 0) c.pit = 3; }
        } else if (c.pit >= 2 && into >= PL) { c.pit = 0; c.tOff = null; }
      }
      // The car ahead in the same lane, and whether there's room to go round it.
      for (const o of cars) {
        if (o === c || Math.abs(o.eff - c.eff) > 1.5) continue;
        const d = fwd(c.s, o.s);
        if (d > L / 2) continue;
        const gp = d - (K.len + o.K.len) / 2;
        if (gp < gap) { gap = gp; ahead = o; }
      }
      if (ahead) {
        const want = Math.min(K.vmax, limit(c.s));
        if (gap < 2.5 && want > ahead.v + 0.3 && radius(c.s) > 6 && !c.pit && !(this.hold && fwd(c.s, SX) < 25) && this.clear(c, -c.lane * LANE_OFF)) c.lane = -c.lane;
        else target = Math.min(target, Math.max(0, ahead.v + (gap - 1.2) * 0.8));
      }
      // The ducks: anyone who can still stop comfortably before the crossing does, and waits.
      if (this.hold) {
        const d = fwd(c.s, SX), rem = d - K.len / 2 - 2.2;
        if (d < 16 && rem > 0 && (c.yielding || rem > (c.v * c.v) / 5)) { target = Math.min(target, Math.sqrt(2 * 2 * rem)); c.hard = c.yielding = true; }
      } else c.yielding = false;
      // Someone standing in the road: stop short of them, and if they're right there, stop now.
      if (vs >= 0 && Math.abs(vlat - c.eff) < 1.8) {
        const d = fwd(c.s, vs);
        if (d < L / 2) { target = Math.min(target, Math.sqrt(2 * 3 * Math.max(0, d - K.len / 2 - 1.4))); c.hard = true; }
      }
      c.target = target;
    }
    for (const c of cars) {
      const v0 = c.v, s0 = c.s;
      c.v = c.v < c.target ? Math.min(c.target, c.v + ACCEL * dt) : Math.max(c.target, c.v - (c.hard ? 3 : BRAKE) * dt);
      c.s = (c.s + c.v * dt) % L;
      const tOff = c.tOff ?? c.lane * LANE_OFF;
      c.off += clamp(tOff - c.off, -0.6 * dt, 0.6 * dt);
      const acc = (c.v - v0) / dt;
      c.pitch = ease(c.pitch, clamp(-acc * 0.03, -0.04, 0.04), dt * 4);
      c.roll = ease(c.roll, clamp(curv(c.s) * c.v * c.v * 0.03, -0.06, 0.06), dt * 4);
      c.spin += (c.v * dt) / 0.11; c.cup += dt * (0.35 + 0.25 * c.v); c.go = c.v / c.K.vmax;
      this.place(c, dt);
      // Over the line: another lap, and the starter's flag; now and then the stand claps it.
      const d0 = fwd(S0, c.s);
      if (d0 < c.d0 && c.v > 0) {
        c.laps++; this.flagT = t;
        if (t - this.lapT > LAP_GAP) { this.lapT = this.clapT = t; this.event("lap", t); }
      }
      c.d0 = d0;
      if (c.kind === "snail" && c.v > 0.05) {
        const tr = c.trail, last = tr[tr.length - 1];
        if (!last || Math.hypot(last[0] - (c.x - g.x), last[1] - (c.z - g.z)) > 0.6) { tr.push([c.x - g.x, c.z - g.z, c.yaw, t]); if (tr.length > 22) tr.shift(); }
      }
      if (fwd(s0, c.s) > 5) c.trail.length = 0;
    }
  }
  // Nothing in the other lane from just behind to a little way past the car ahead.
  clear(c, off) {
    for (const o of this.cars) {
      if (o === c || Math.abs(o.eff - off) > 1.5) continue;
      const d = sd(c.s, o.s);
      if (d > -(c.K.len + o.K.len) / 2 - 2 && d < (c.K.len + o.K.len) / 2 + 5) return false;
    }
    return true;
  }
  // Nothing on the crossing, and nothing coming that couldn't stop for it.
  safe() {
    for (const c of this.cars) {
      const d = sd(c.s, SX), h = c.K.len / 2;
      if (d > -(h + 1.0) && d < h + 1.6) return false;
      if (d >= h + 1.6 && d < 16 && !c.yielding && d - h - 2.2 < (c.v * c.v) / 5 + 0.5) return false;
    }
    return true;
  }
  // The ducks' day: paddling round the pond, then off across the road to the puddle on the infield (and back), the
  // little ones in a line behind; the marshal holds the cars for them.
  ducks(dt, t) {
    const D = this.duck, home = D.home ? PUDDLE : POND, side = D.home ? -1 : 1;
    let tx = D.x, tz = D.z, sp = 0.45;
    if (D.mode === "rest") {
      D.th += dt * 0.22; sp = 0.25;
      tx = home[0] + Math.cos(D.th) * home[2] * RX; tz = home[1] + Math.sin(D.th) * home[2] * RZ;
      if ((D.timer -= dt) <= 0) { D.mode = "walk"; along(SX, side * 2.7, A2); D.tx = A2[0]; D.tz = A2[1]; }
    } else if (D.mode === "walk" || D.mode === "home") {
      tx = D.tx; tz = D.tz;
      if (Math.hypot(tx - D.x, tz - D.z) < 0.08) {
        if (D.mode === "walk") { D.mode = "wait"; D.timer = 0; }
        else { D.mode = "rest"; D.timer = 25 + 15 * ((t * 0.618) % 1); }
      }
    } else if (D.mode === "wait") {
      D.timer += dt; sp = 0;
      if (D.timer > 3 && this.safe()) { D.mode = "cross"; along(SX, -side * 2.7, A2); D.tx = A2[0]; D.tz = A2[1]; this.event("ducks", t); }
    } else if (D.mode === "cross") {
      tx = D.tx; tz = D.tz; sp = 0.5;
      if (Math.hypot(tx - D.x, tz - D.z) < 0.08) {
        D.home = 1 - D.home; D.clearT = t + 4;
        const h = D.home ? PUDDLE : POND;
        D.th = Math.atan2((D.z - h[1]) / RZ, (D.x - h[0]) / RX);
        D.tx = h[0] + Math.cos(D.th) * h[2] * RX; D.tz = h[1] + Math.sin(D.th) * h[2] * RZ; D.mode = "home";
      }
    }
    const dx = tx - D.x, dz = tz - D.z, d = Math.hypot(dx, dz), m = Math.min(d, sp * dt);
    if (d > 1e-4 && m > 0) { D.x += (dx / d) * m; D.z += (dz / d) * m; D.yaw += wrap(Math.atan2(dx, dz) - D.yaw) * Math.min(1, dt * 5); }
    const tr = D.trail, last = tr[0];
    if (!last || Math.hypot(last[0] - D.x, last[1] - D.z) > 0.06) { tr.unshift([D.x, D.z]); if (tr.length > 50) tr.pop(); }
    // Each little one a little further back along the way their mother went.
    let px = D.x, pz = D.z, acc = 0, i = 0;
    for (let k = 0; k < 3; k++) {
      const want = 0.42 * (k + 1), q = D.kids[k];
      while (i < tr.length && acc + Math.hypot(tr[i][0] - px, tr[i][1] - pz) < want) { acc += Math.hypot(tr[i][0] - px, tr[i][1] - pz); px = tr[i][0]; pz = tr[i][1]; i++; }
      let x = px, z = pz;
      if (i < tr.length) { const l = Math.hypot(tr[i][0] - px, tr[i][1] - pz) || 1, f = (want - acc) / l; x = px + (tr[i][0] - px) * f; z = pz + (tr[i][1] - pz) * f; }
      if (Math.hypot(x - q[0], z - q[1]) > 1e-3) q[2] += wrap(Math.atan2(q[0] - x, q[1] - z) + PI - q[2]) * Math.min(1, dt * 6);
      q[0] = x; q[1] = z;
    }
    this.hold = D.mode === "cross" || (D.mode === "wait" && D.timer > 1.5) || (D.clearT ?? 0) > t;
  }
  step(dt, t, P) {
    this.vis = P ?? null;
    if (dt > 0) { this.drive(dt, t); this.ducks(dt, t); this.carpet = (this.carpet + CARPET_V * dt) % T.L; this.fy = ease(this.fy, this.hold ? 1 : 0, dt * 3); }
    for (const a of this.agents) if (!a.car) a.listening = true;
    super.step(dt, t);
    // Eyes on the racing: the nearest car going by, the ducks for the marshal while they cross, the sofa for its crew.
    const busy = new Set(), g = this.g, D = this.duck, sofa = this.cars.find(c => c.K.pits);
    for (const c of this.circles) if (c.now) for (const id of c.members) busy.add(id);
    for (const a of this.agents) {
      if (a.car) continue;
      if (busy.has(a.id)) { a.gaze = ease(a.gaze, 0, dt * 3); continue; }
      let x = 0, y = g.y + 0.6, z = 0, best = Infinity;
      if (a === this.crew.marshal && this.hold) { x = g.x + D.x; z = g.z + D.z; y = g.y; best = 0; }
      else if ((a === this.crew.pourer || a === this.crew.lollipop) && sofa?.pit === 2) { x = sofa.x; z = sofa.z; best = 0; }
      else for (const c of this.cars) { const e = Math.hypot(c.x - a.x, c.z - a.z); if (e < best) { best = e; x = c.x; z = c.z; } }
      if (best === Infinity) continue;
      const dx = x - a.x, dz = z - a.z;
      a.talkYaw = clamp(wrap(Math.atan2(dx, dz) - a.yaw), -1.2, 1.2);
      a.gaze = ease(a.gaze, -0.55 * clamp(Math.atan2(y - a.y - (a.seated ? 1.0 : 1.6), Math.hypot(dx, dz)), -0.4, 1.1), dt * 3);
    }
    for (const c of this.cars) {
      const a = c.a;
      c.headYaw = a.attend > 0.05 && c.v < 0.6 ? a.attend * a.attendYaw : clamp(curv(c.s) * 2.5, -0.5, 0.5) + 0.2 * Math.sin(t * 0.23 + c.ph);
    }
    if (sofa) {
      const st = sofa.pit === 2 ? t - (this.stopT ?? t) : -1;
      this.pour = st < 0 ? 0 : sstep(1.0, 2.2, st) * (1 - sstep(STOP_T - 5, STOP_T - 3.8, st));
      this.lolly = ease(this.lolly, sofa.pit === 2 ? 1 : 0, dt * 3);
    }
  }
  // The commentary: a call for whatever just happened (a lap, the ducks, tea), else every so often something idle.
  next(tag) {
    const L = this.byTag[tag];
    if (!L?.length) return null;
    return L[(this.ci[tag] = ((this.ci[tag] ?? -1) + 1) % L.length)];
  }
  cue(t) {
    const c = this.call;
    if (c && t >= c.t0 && t < c.t1) { c.a.speaking = true; c.u = (t - c.t0) / (c.t1 - c.t0); return; }
    this.call = null;
    let pick = null;
    const e = this.ev[this.ev.length - 1];
    if (e && !e.done && t - e.t < 4) { e.done = true; pick = this.next(e.tag); }
    if (!pick && t >= this.quiet) pick = this.next("");
    if (!pick) return;
    const [id, text] = pick, a = this.find(id), d = 1.6 + 0.055 * text.length;
    this.call = { a, id, key: `${id}:call:${++this.n}`, text, t0: t, t1: t + d, u: 0 };
    a.speaking = true;
    this.quiet = t + d + 9 + 5 * ((this.n * 0.618) % 1);
  }
  // The Safety Carpet's pilot, sat at the front of it as it goes round.
  ride(t) {
    const r = this.rider, g = this.g;
    along(this.carpet, 0, A2);
    r.x = g.x + A2[0] + Math.sin(A2[2]) * 0.7; r.z = g.z + A2[1] + Math.cos(A2[2]) * 0.7; r.y = g.y + 3.2 + 0.15 * Math.sin(t * 0.7); r.yaw = A2[2];
  }
  // A commentator heard from far off comes out of the nearest loudspeaker instead.
  says(out) {
    const n = out.length, c = this.call, V = this.vis, g = this.g;
    super.says(out);
    if (!c) return;
    for (let i = out.length - 1; i >= n; i--) if (out[i].id === c.id) out.splice(i, 1);
    const a = c.a;
    if (a.act === "commentate" && V && Math.hypot(V.x - a.x, V.z - a.z) > 12) {
      let b = HORNS[0], d = Infinity;
      for (const h of HORNS) { const e = Math.hypot(g.x + h[0] - V.x, g.z + h[2] - V.z); if (e < d) { d = e; b = h; } }
      out.push({ id: "circuit:pa", pa: true, key: c.key, x: g.x + b[0], y: g.y + b[1] + 0.45, z: g.z + b[2], text: c.text, u: c.u });
    } else out.push({ id: c.id, key: c.key, x: a.x, y: a.y + a.head + 0.1, z: a.z, text: c.text, u: c.u });
  }
  // Each of the crew and the stand as the moment asks.
  pose(a, t, br, k) {
    const ph = a.ph;
    switch (a.act) {
      case "flag": {
        // Green held low and easy; yellow up and waving while the ducks have the road.
        const hy = stand(br), u = this.fy, w = Math.sin(t * 6 + ph) * u;
        hands(0.24 + 0.05 * w, 0.82 + 0.85 * u, 0.3 - 0.12 * u, -0.22, 0.86 + 0.1 * u, 0.32);
        gesture(t, ph, hy, k * (1 - u));
        return { nod: a.gaze, hold: "flag" };
      }
      case "start": {
        const hy = stand(br), f = t - this.flagT, u = f >= 0 && f < FLAG_T ? sstep(0, 0.25, f) * (1 - sstep(FLAG_T - 0.4, FLAG_T, f)) : 0;
        hands(0.22, 0.85 + 0.9 * u + 0.08 * u * Math.sin(t * 9), 0.3, -0.24, 0.9, 0.3);
        gesture(t, ph, hy, k * (1 - u));
        a.flagU = u;
        return { nod: a.gaze, hold: "chequer" };
      }
      case "commentate": {
        const hy = stand(br);
        hands(0.22, 0.97, 0.42, -0.22, 0.97, 0.42);
        gesture(t, ph, hy, k);
        return { nod: a.gaze };
      }
      case "pit-tea": {
        const hy = stand(br), u = this.pour;
        hands(0.2, 0.92 + 0.14 * u, 0.36 + 0.2 * u, -0.2, 0.9, 0.3);
        gesture(t, ph, hy, k * (1 - u));
        return { nod: a.gaze + 0.2 * u, hold: "teapot" };
      }
      case "lollipop": {
        const hy = stand(br), u = this.lolly;
        hands(0.2, 0.9 + 0.55 * u, 0.3 + 0.18 * u, -0.22, 0.88, 0.3);
        gesture(t, ph, hy, k * (1 - u));
        return { nod: a.gaze, hold: "lolly" };
      }
      case "watch": {
        // Clapping a lap, each a beat late after the one before.
        const hy = cross(), tau = t - this.clapT - ((ph * 0.37) % 0.6), clap = tau > 0 ? sstep(0.3, 0.6, tau) * (1 - sstep(2.3, 2.6, tau)) : 0;
        const rx = 0.2 + (0.03 + 0.09 * Math.abs(Math.sin(t * 9 + ph)) - 0.2) * clap, y = 0.42 + 0.36 * clap, z = 0.34 - 0.02 * clap;
        hands(rx, y, z, -rx, y, z);
        gesture(t, ph, hy, k * 0.7);
        return { nod: a.gaze };
      }
      default: return null;
    }
  }
  held(p, a, hold, t) {
    const H = this.H;
    p.frame(H[0], H[1], H[2], a.yaw, 1, 0);
    if (hold === "flag" || hold === "chequer") {
      const u = hold === "flag" ? this.fy : a.flagU ?? 0, f = Math.sin(t * (4 + 4 * u) + a.ph) * (0.15 + 0.35 * u);
      p.seg(0, -0.12, 0, 0, 0.62, 0.04, 0.022, K.oak);
      p.push(0, 0.5, 0.04, f);
      if (hold === "flag") p.add(BOX, 0, 0, 0.17, 0.012, 0.22, 0.32, u > 0.5 ? BUTTER : MINT, WOOL);
      else for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) p.add(BOX, 0, 0.075 - 0.075 * j, 0.05 + 0.08 * i, 0.012, 0.075, 0.08, (i + j) % 2 ? K.ink : K.white, WOOL);
      p.pop();
    } else if (hold === "teapot") {
      // The pit tea, poured into the cup on the sofa's arm while its driver waits.
      const u = this.pour, tip = 1.05 * u;
      p.push(0, -0.16, 0.12, 0, tip, 0, 0.8); const S = p.world(0, 0.25, 0.3, W1); p.pop();
      teapot(p, 0, -0.16, 0.12, 0, 0.8, ROSE, tip);
      const sofa = this.cars.find(c => c.K.pits);
      if (u > 0.6 && sofa?.pit === 2) {
        const sy = Math.sin(sofa.yaw), cy = Math.cos(sofa.yaw), cx = sofa.x + cy * 0.8 + sy * 0.25, cz = sofa.z - sy * 0.8 + cy * 0.25, top = sofa.y + 1.04;
        const near = Math.hypot(cx - S[0], cz - S[2]) < 0.8;
        p.frame(S[0], S[1], S[2], 0, 1, 0);
        p.seg(0, 0, 0, near ? cx - S[0] : 0, (near ? top : S[1] - 0.35) - S[1], near ? cz - S[2] : 0, 0.02, TEA_POUR, GLOW);
        if (near) puff(p, cx, top + 0.15 + 0.1 * Math.sin(t * 2), cz, 0.08);
      }
    } else if (hold === "lolly") {
      p.seg(0, -0.1, 0, 0, 0.95, 0.12, 0.025, K.white);
      p.add(CYL, 0, 1.1, 0.14, 0.4, 0.03, 0.4, ROSE, MATTE, 0, 0, 0, HALF);
      p.add(CYL, 0, 1.1, 0.16, 0.26, 0.032, 0.26, K.white, MATTE, 0, 0, 0, HALF);
    }
  }
  draw(p, t, night) {
    const g = this.g;
    for (const a of this.agents) if (!a.car) this.person(p, a, t, night);
    for (const c of this.cars) {
      if (c.a?.sharing) continue;
      c.K.draw(p, c, t, night);
      p.blob(c.x, c.y, c.z, c.K.w * 0.85, c.K.len / 2, c.yaw, 0.5);
      // The snail's way, shining a while behind it.
      for (const [x, z, yaw, t0] of c.trail) {
        const age = t - t0;
        if (age > 12) continue;
        const f = 1 - age / 12;
        p.frame(g.x + x, g.y + 0.035, g.z + z, yaw, 1, 0);
        p.add(BALL, 0, 0, 0, 0.34 * f, 0.012, 0.66, SLIME, GLOW, 0, (0.15 + 0.5 * night) * f);
      }
    }
    // The ducks, and the cup of tea waiting on the sofa's arm when it isn't moving.
    const D = this.duck;
    duck(p, g.x + D.x, g.z + D.z, D.yaw, { t, v: 0.8, y: g.y + 0.04 });
    D.kids.forEach((q, k) => {
      const hop = D.mode === "rest" ? 0 : 0.012 * Math.abs(Math.sin(t * 13 + k * 1.3));
      p.frame(g.x + q[0], g.y + 0.04 + hop + 0.008 * Math.sin(t * 2.3 + k), g.z + q[1], q[2], 1, k);
      p.add(BALL, 0, 0.055, 0, 0.11, 0.09, 0.14, DUCKLING);
      p.add(BALL, 0, 0.12, 0.06, 0.075, 0.075, 0.075, DUCKLING);
      p.add(BALL, 0, 0.115, 0.105, 0.035, 0.014, 0.045, BILL);
    });
    // The Safety Carpet, which has never once been needed and goes round anyway.
    along(this.carpet, 0, A1);
    const cx = g.x + A1[0], cz = g.z + A1[1], cy = g.y + 3.2 + 0.15 * Math.sin(t * 0.7), roll = clamp(curv(this.carpet) * 4, -0.2, 0.2);
    flyingCarpet(p, cx, cy, cz, A1[2], { t, v: 0.61, night, crew: this.rider?.sharing ? null : this.rider?.look, roll: -roll, pitch: 0.03 * Math.sin(t * 0.9) });
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    p.frame(cx, cy, cz, A1[2], 1, 0);
    p.add(CYL, 0, 0.03, -1.05, 0.12, 0.14, 0.12, ORANGE, GLOW, 0, 0.4 + 0.6 * pulse);
    p.glow(0, 0.12, -1.05, 0.7 + 0.3 * pulse, ORANGE, 0.25 + 0.35 * pulse);
  }
  // Each car a pair of circles along its length, so the visitor walks round it.
  bodies(add) {
    for (const c of this.cars) {
      if (c.a?.sharing) continue;
      const h = Math.max(0, c.K.len / 2 - 0.6), sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
      add(c.x + sy * h, c.z + cy * h, 0.75);
      add(c.x - sy * h, c.z - cy * h, 0.75);
    }
  }
}
SCENES.circuit = Circuit;
// The lap's points, for the map to draw it by.
export { CP as TRACK };
