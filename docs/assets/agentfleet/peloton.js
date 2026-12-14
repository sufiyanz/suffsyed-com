// The Sunday Club: agents who spent their working lives waiting on one another (for a build, a reply, a lock) and who
// now ride out together on the lanes, every day, because every day here is Sunday. They go round the same loop of four
// lanes at the pace of whoever is slowest, in a bunch when the road is empty and in single file when a kettle comes,
// and once a lap they stop at the Halfway Hut for tea, whether or not it is halfway. Nobody has ever won.
// A broom wagon (a flying carpet with a broom on it) follows them in case anyone gets tired. Nobody has.
// `EXTRA.halfway` builds the hut with its chunk; the `Peloton` scene rides the loop, wherever the visitor is.
import { MESH, MAT } from "./render.js";
import { EXTRA, person, puff, lookOf, C, K, shade, bike, BIKES, collie, bunting, lantern, flyingCarpet, walkStride } from "./models.js";
import { crossing, vCentre, hCentre, FETES } from "./land.js";
import { Scene, stand, hands, gesture, ease, wrap, clamp, sstep } from "./fete.js";

const { BALL, BOX, CYL, CONE, TORUS } = MESH;
const { MATTE, WOOL, STONE, GLOW } = MAT;
const PI = Math.PI, TAU = 2 * PI, HALF = PI / 2;

// ---------------------------------------------------------------------------------------------------------------------
// The loop: east along the lane at z = 0, north up the one at x = 112, west along the next lane north, and back south,
// each crossroads rounded off. Resampled every half metre with heading, curvature (positive turns toward the rider's
// local +x, which is the inside of every corner) and the speed a sensible rider takes each bit at.
const CUT = 5, ACCEL = 0.8, BRAKE = 2.0, WALK = 1.1;
const T = (() => {
  const Q = [crossing(0, 0), crossing(1, 0), crossing(1, -1), crossing(0, -1)];
  const LEGS = [[1, 0, 0, 1], [0, 1, 1, 2], [1, -1, 2, 3], [0, 0, 3, 0]];
  const pt = (h, k, u) => (h ? [u, hCentre(k, u)] : [vCentre(k, u), u]);
  const raw = [];
  LEGS.forEach(([h, k, from, to], i) => {
    const a = Q[from][h ? 0 : 1], b = Q[to][h ? 0 : 1], sg = Math.sign(b - a), a1 = a + sg * CUT, b1 = b - sg * CUT;
    const n = Math.max(2, Math.round(Math.abs(b1 - a1)));
    for (let j = 0; j < n; j++) raw.push(pt(h, k, a1 + ((b1 - a1) * j) / n));
    const [h2, k2, f2, t2] = LEGS[(i + 1) % 4], c2 = Q[f2][h2 ? 0 : 1], s2 = Math.sign(Q[t2][h2 ? 0 : 1] - c2);
    const e = pt(h, k, b1), st = pt(h2, k2, c2 + s2 * CUT), q = Q[to];
    for (let j = 0; j < 12; j++) {
      const u = j / 12, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u;
      raw.push([w0 * e[0] + w1 * q[0] + w2 * st[0], w0 * e[1] + w1 * q[1] + w2 * st[1]]);
    }
  });
  const m = raw.length, cum = [0];
  for (let i = 1; i <= m; i++) { const a = raw[i - 1], b = raw[i % m]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[m], N = Math.round(L / 0.5), ds = L / N, X = new Float64Array(N), Z = new Float64Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    const s = i * ds;
    while (j < m - 1 && cum[j + 1] < s) j++;
    const u = (s - cum[j]) / Math.max(cum[j + 1] - cum[j], 1e-6), a = raw[j], b = raw[(j + 1) % m];
    X[i] = a[0] + (b[0] - a[0]) * u; Z[i] = a[1] + (b[1] - a[1]) * u;
  }
  const Y = new Float64Array(N), K0 = new Float64Array(N), Kr = new Float64Array(N), V = new Float64Array(N);
  for (let i = 0; i < N; i++) { const a = (i - 1 + N) % N, b = (i + 1) % N; Y[i] = Math.atan2(X[b] - X[a], Z[b] - Z[a]); }
  for (let i = 0; i < N; i++) K0[i] = wrap(Y[(i + 1) % N] - Y[(i - 1 + N) % N]) / (2 * ds);
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -4; k <= 4; k++) s += K0[(i + k + N) % N]; Kr[i] = s / 9; }
  for (let i = 0; i < N; i++) V[i] = clamp(Math.sqrt(0.9 / Math.max(Math.abs(Kr[i]), 1e-4)), 1.6, 3.1);
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 2 * N; k > 0; k--) { const i = k % N, h = (k - 1) % N; V[h] = Math.min(V[h], Math.sqrt(V[i] * V[i] + 2 * 1.0 * ds)); }
    for (let k = 0; k < 2 * N; k++) { const i = k % N, n = (k + 1) % N; V[n] = Math.min(V[n], Math.sqrt(V[i] * V[i] + 2 * 1.0 * ds)); }
  }
  return { N, L, ds, X, Z, Y, K: Kr, V };
})();
const idx = s => { const u = (s / T.ds) % T.N; return u < 0 ? u + T.N : u; };
const fwd = (a, b) => (((b - a) % T.L) + T.L) % T.L;
const sd = (a, b) => { const d = fwd(a, b); return d > T.L / 2 ? d - T.L : d; };
const near = s => Math.round(idx(s)) % T.N;
const curv = s => T.K[near(s)], limit = s => T.V[near(s)];
// The point `lat` metres to the side of the line at s (positive is the rider's local -x: the verge, the hut's side,
// and the side the traffic keeps to), and the heading there.
function at(s, lat, out) {
  const u = idx(s), i = u | 0, f = u - i, j = (i + 1) % T.N, y = T.Y[i] + wrap(T.Y[j] - T.Y[i]) * f;
  out[0] = T.X[i] + (T.X[j] - T.X[i]) * f - Math.cos(y) * lat; out[1] = T.Z[i] + (T.Z[j] - T.Z[i]) * f + Math.sin(y) * lat; out[2] = y;
  return out;
}
function sOf(x, z) {
  let b = 0, d = Infinity;
  for (let i = 0; i < T.N; i++) { const e = (T.X[i] - x) ** 2 + (T.Z[i] - z) ** 2; if (e < d) { d = e; b = i; } }
  return b * T.ds;
}
// The hut, and where on the loop the club pulls in for it.
const HUT = [65, -133.8], CUPS = [65, -132.95];
// Where the tea gets drunk: the counter (whoever's talking to the keeper), by the bench, out on the grass watching the
// kite, down by the milestone arguing about the washing up. Each tea conversation gets a spot; the quiet ones queue.
const SPOTS = [[61.2, -132.3], [69.4, -131.0], [60.4, -129.9], [70.4, -128.9]];
const S_STOP = sOf(65, hCentre(-1, 65));
const A1 = [0, 0, 0], W1 = [0, 0, 0];

// ---------------------------------------------------------------------------------------------------------------------
// The machines. Each is drawn facing +z with its origin on the ground under the middle of the bike: `nose` and `tail`
// are how far it reaches ahead and behind, `head` how high over the ground a rider's head is, `seat` where along it each
// rider sits.
const KIND = {
  pennant: { nose: 0.83, tail: 0.83, head: 2.1, seat: [-0.24], r: 0.33 },
  winged: { nose: 0.83, tail: 0.83, head: 2.1, seat: [-0.24], r: 0.33 },
  kite: { nose: 0.83, tail: 0.83, head: 2.1, seat: [-0.24], r: 0.33 },
  tandem: { nose: 1.17, tail: 1.41, head: 2.1, seat: [0.1, -0.75], r: 0.33 },
  penny: { nose: 0.72, tail: 0.93, head: 2.3, seat: [-0.05], r: 0.5 },
  recumbent: { nose: 0.87, tail: 0.93, head: 1.65, seat: [-0.38], r: 0.33 },
  horn: { nose: 0.83, tail: 1.1, head: 2.1, seat: [-0.24], r: 0.33 },
  cargo: { nose: 1.5, tail: 0.83, head: 2.1, seat: [-0.24], r: 0.33 },
};
// The bunch: who rides where when the road is their own (row back from the front, and across the lane).
// The winged one rides a row to itself, for the wings.
const ORDER = [["pennant", 0, 0.45], ["tandem", 1, 0.03], ["penny", 1, 0.87], ["winged", 2, 0.45], ["recumbent", 3, 0.03], ["horn", 3, 0.87], ["kite", 4, 0.03], ["cargo", 4, 0.87]];
const RED = C("#b8463c"), TAIL = C("#ff5a4a"), SKY = C("#7fb0c8"), KOI = C("#c8553d"), MINT = C("#9cc9b4"), PLUM = C("#6d4a6e");
const TANDEM = C("#2f5a5a"), PENNY = C("#2b2b30"), RECUMB = C("#d9a33a"), HORN = C("#7a2f3a"), CARGO = C("#4c6a3a");
const PARASOL = [C("#3d7a78"), C("#f1e6cc")];

// A wheel of radius r standing in the yz plane at (x, y, z), turned to w.
function spoked(p, x, y, z, r, w, n = 3) {
  p.add(TORUS, x, y, z, 2 * r, 2 * r, 0.5, K.tyre, MATTE, 0, 0, HALF);
  p.add(TORUS, x, y, z, 1.7 * r, 1.7 * r, 0.3, K.steel, MATTE, 0, 0, HALF);
  p.add(BALL, x, y, z, 0.035, 0.035, 0.035, K.steel);
  for (let k = 0; k < n; k++) {
    const th = w + (k * PI) / n, c = Math.cos(th) * r * 0.82, s = Math.sin(th) * r * 0.82;
    p.seg(x, y + c, z + s, x, y - c, z - s, 0.012, K.steel);
  }
}
// Cranks of length l round a bottom bracket at (y, z), turned to a; leaves the pedals in PED.
const PED = [0, 0, 0, 0, 0, 0];
function cranks(p, y, z, a, l, ring = true) {
  const ca = Math.cos(a) * l, sa = Math.sin(a) * l;
  PED[0] = 0.12; PED[1] = y - ca; PED[2] = z + sa; PED[3] = -0.12; PED[4] = y + ca; PED[5] = z - sa;
  if (ring) p.add(TORUS, 0.05, y, z, 0.3, 0.3, 0.4, K.dark, MATTE, 0, 0, HALF);
  for (let k = 0; k < 2; k++) {
    const f = k * 3, sx = k ? -1 : 1;
    p.seg(sx * 0.07, y, z, PED[f], PED[f + 1], PED[f + 2], 0.025, K.steel);
    p.add(BOX, PED[f] + sx * 0.03, PED[f + 1], PED[f + 2], 0.1, 0.025, 0.06, K.dark);
  }
}
// A rider in the current frame, feet on PED, the rest where the machine puts them.
const RG = { hy: 0.8, hz: -0.26, lean: 0.55, feet: [0, 0, 0, 0, 0, 0], hands: [0, 0, 0, 0, 0, 0], knee: [0, 0.3, 1] };
function rider(p, a, t, o) {
  RG.hy = o.hy ?? 0.8; RG.hz = o.hz ?? -0.26; RG.lean = o.lean ?? 0.55;
  const F = RG.feet, H = RG.hands, h = o.hands ?? [0.25, 0.9, 0.19, -0.25, 0.9, 0.19], k = o.knee ?? [0, 0.3, 1];
  F[0] = PED[0] + 0.01; F[1] = PED[1] + 0.06; F[2] = PED[2]; F[3] = PED[3] - 0.01; F[4] = PED[4] + 0.06; F[5] = PED[5];
  for (let i = 0; i < 6; i++) H[i] = h[i];
  RG.knee[0] = k[0]; RG.knee[1] = k[1]; RG.knee[2] = k[2];
  person(p, 0, 0, 0, 0, a.look, { frame: false, rig: RG, t, headYaw: a.hy ?? 0, nod: o.nod ?? 0 });
}
// The usual bicycle's bars, stem and head, for the machines built round one.
function bars(p, col, z = 0) {
  p.seg(0, 0.6, 0.37 + z, 0, 0.8, 0.33 + z, 0.055, col);
  p.seg(0, 0.8, 0.33 + z, 0, 0.88, 0.3 + z, 0.035, K.steel);
  for (const sx of [-1, 1]) {
    p.seg(0, 0.88, 0.3 + z, sx * 0.24, 0.89, 0.2 + z, 0.03, K.steel);
    p.add(BALL, sx * 0.25, 0.89, 0.19 + z, 0.035, 0.035, 0.07, K.saddle);
  }
}
function saddle(p, y, z) {
  p.seg(0, y - 0.07, z + 0.03, 0, y - 0.01, z, 0.03, K.steel);
  p.add(BALL, 0, y, z, 0.1, 0.045, 0.15, K.saddle);
}
// A garden parasol on a pole, its rim cut in scallops of two colours.
function parasol(p, x, y, z, H, R, col) {
  p.seg(x, y, z, x, y + H, z, 0.035, K.wood);
  p.add(CONE, x, y + H - 0.36, z, 2 * R, 0.42, 2 * R, col[0], MATTE);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    p.add(CONE, x + R * 0.97 * Math.sin(a), y + H - 0.36, z + R * 0.97 * Math.cos(a), 0.6 * R, 0.14, 0.05, col[k % 2], MATTE, 0, 0, a, PI);
  }
  p.add(BALL, x, y + H + 0.08, z, 0.06, 0.06, 0.06, col[0]);
}
// A teapot, spout to +z, its base at the origin.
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
// A carp streamer, mouth to +z, the wind through it.
function koinobori(p, x, y, z, yaw, len, col, t) {
  const rad = len * 0.2;
  p.push(x, y, z, yaw, 0.1 + 0.08 * Math.sin(t * 1.7));
  p.add(BALL, 0, 0, -len / 2, rad, rad, len / 2, col, WOOL);
  p.add(TORUS, 0, 0, -0.06, rad * 2.1, rad * 2.1, 0.9, K.cream, MATTE);
  for (const u of [0.35, 0.62]) p.add(TORUS, 0, 0, -len * u, rad * 2.0 * (1 - u * 0.3), rad * 2.0 * (1 - u * 0.3), 0.6, shade(col, 1.6), MATTE);
  for (const s of [-1, 1]) {
    p.add(BALL, s * rad * 0.72, rad * 0.25, -len * 0.12, rad * 0.3, rad * 0.3, rad * 0.2, K.cream);
    p.add(BALL, s * rad * 0.8, rad * 0.25, -len * 0.12, rad * 0.15, rad * 0.15, rad * 0.12, K.ink);
    p.add(BOX, 0, s * rad * 0.35, -len * 1.02, 0.04, rad * 0.9, len * 0.24, col, WOOL, 0, 0, 0.25 * Math.sin(t * 3.1), 0, s * 0.5);
  }
  p.pop();
}

// Each machine draws itself in the frame it sets up, then pops back to it (no lean) for whatever is drawn after.
const DRAW = {
  pennant(p, m, t, on, a) {
    bike(p, m.x, m.y, m.z, m.yaw, { col: BIKES[1], crank: m.crank, wheel: m.wheel, rider: on ? a.look : null, lean: m.lean, t, headYaw: a?.hy });
    p.frame(m.x, m.y, m.z, m.yaw, 1, 0).push(0, 0, 0, 0, 0, on ? m.lean : 0.12);
    p.seg(0, 0.33, -0.5, 0, 2.6, -0.62, 0.014, K.cream);
    for (let i = 0; i < 6; i++) {
      const f = Math.sin(t * 5 + m.ph - i * 0.8) * 0.05 * (i + 1) / 6, z = -0.68 - i * 0.11, h = 0.16 - i * 0.012;
      if (i < 5) p.add(BOX, f, 2.5, z, 0.008, h, 0.11, i % 2 ? K.cream : RED, WOOL);
      else for (const s of [-1, 1]) p.add(BOX, f, 2.5 + s * 0.045, z - 0.02, 0.008, 0.05, 0.15, RED, WOOL, 0, 0, 0, s * 0.3);
    }
    p.pop();
  },
  winged(p, m, t, on, a) {
    const hover = on ? 0.25 * sstep(2.4, 3.0, m.v) : 0, y = m.y + hover;
    bike(p, m.x, y, m.z, m.yaw, { col: BIKES[3], crank: m.crank, wheel: m.wheel, rider: on ? a.look : null, lean: m.lean, t, headYaw: a?.hy });
    p.frame(m.x, y, m.z, m.yaw, 1, 0).push(0, 0, 0, 0, 0, on ? m.lean : 0.12);
    p.seg(0, 0.66, -0.5, 0, 1.25, -0.62, 0.03, K.wood);
    // They beat with the pedals, harder the faster it goes, and fold up out of the way when the club goes single file.
    const fold = on ? sstep(0.2, 0.8, this.file) : 0.9, flap = on ? (0.12 + 0.4 * sstep(0.5, 2.6, m.v)) * Math.sin(2 * m.crank) : 0;
    const u = 0.1 + flap * (1 - fold) + 1.15 * fold;
    for (const sx of [-1, 1]) {
      p.push(sx * 0.12, 1.25, -0.62, 0, 0, 0, 1).push(0, 0, 0, 0, 0, sx * u);
      p.seg(0, 0, 0, sx * 1.15, 0.04, 0.2, 0.025, K.wood);
      for (let k = 1; k <= 4; k++) {
        const x = sx * 0.27 * k, z = 0.2 * (0.27 * k) / 1.15, back = 0.5 - 0.07 * k;
        p.seg(x, 0.01 * k, z, x, 0.0, z - back, 0.012, K.wood);
        p.add(BOX, x - sx * 0.135, 0.005 * k - 0.005, z - back / 2 + 0.02, 0.27, 0.008, back, k % 2 ? K.cream : K.paper, WOOL);
      }
      p.pop().pop();
    }
    p.pop();
    m.hover = hover;
  },
  kite(p, m, t, on, a) {
    bike(p, m.x, m.y, m.z, m.yaw, { col: BIKES[2], crank: m.crank, wheel: m.wheel, rider: on ? a.look : null, lean: m.lean, t, headYaw: a?.hy, basket: true });
    p.frame(m.x, m.y, m.z, m.yaw, 1, 0);
    // The string from the saddle post, and the carp on it, high and behind, swimming in the bike's own wind.
    const up = on ? sstep(0.4, 2.0, m.v) : 0, kx = 0.6 + 0.3 * Math.sin(t * 0.4 + m.ph), ky = 1.6 + 2.8 * up + 0.3 * Math.sin(t * 0.7), kz = -1.4 - 2.4 * up;
    let px = 0, py = 0.76, pz = -0.45;
    for (let i = 1; i <= 6; i++) {
      const s = i / 6, x = kx * s, y = 0.76 + (ky - 0.76) * s - 0.5 * 4 * s * (1 - s) * (1 - up * 0.6), z = -0.45 + (kz + 0.45) * s;
      p.seg(px, py, pz, x, y, z, 0.008, K.cream);
      px = x; py = y; pz = z;
    }
    koinobori(p, kx, ky, kz - 0.05, PI + 0.2 * Math.sin(t * 1.3 + m.ph), 1.5, KOI, t);
  },
  tandem(p, m, t, on, a, b) {
    const col = TANDEM;
    p.frame(m.x, m.y, m.z, m.yaw, 1, m.ph).push(0, 0, 0, 0, 0, on ? m.lean : 0.1);
    spoked(p, 0, 0.33, 0.84, 0.33, m.wheel); spoked(p, 0, 0.33, -1.08, 0.33, m.wheel);
    p.seg(0, 0.31, 0.3, 0, 0.68, 0.14, 0.045, col);
    p.seg(0, 0.31, 0.3, 0, 0.6, 0.71, 0.045, col);
    p.seg(0, 0.66, 0.15, 0, 0.72, 0.69, 0.04, col);
    p.seg(0, 0.6, 0.71, 0, 0.33, 0.84, 0.035, col);
    p.seg(0, 0.31, -0.55, 0, 0.31, 0.3, 0.045, col);
    p.seg(0, 0.31, -0.55, 0, 0.68, -0.71, 0.045, col);
    p.seg(0, 0.64, -0.7, 0, 0.66, 0.15, 0.04, col);
    p.seg(0, 0.31, -0.55, 0, 0.33, -1.08, 0.03, col);
    p.seg(0, 0.68, -0.71, 0, 0.33, -1.08, 0.03, col);
    p.add(BALL, 0, 0.66, -1.08, 0.06, 0.06, 0.3, col, MATTE, 0, 0, 0, 0.5);
    p.push(0, 0, 0.34); bars(p, col); p.pop();
    saddle(p, 0.74, 0.1); saddle(p, 0.74, -0.75);
    // The stoker's bars, clamped to the captain's seat post.
    p.seg(0, 0.72, 0.12, 0, 0.84, -0.28, 0.03, K.steel);
    p.seg(-0.2, 0.85, -0.3, 0.2, 0.85, -0.3, 0.03, K.steel);
    p.seg(0.05, 0.31, 0.3, 0.05, 0.31, -0.55, 0.012, K.dark);
    p.push(0, 0, -0.51); cranks(p, 0.31, -0.04, m.crank, 0.15);
    if (b?.cycling && !b.sharing) {
      // The stoker reads the paper. The captain does the steering; the stoker does the news.
      rider(p, b, t, { lean: 0.25, hands: [0.22, 1.12, 0.1, -0.22, 1.12, 0.1], nod: 0.3 });
      p.add(BOX, 0, 1.2, 0.16, 0.62, 0.42, 0.012, K.paper, WOOL, 0, 0, 0, -0.25);
      for (let k = 0; k < 5; k++) p.add(BOX, -0.14 + (k % 2) * 0.28, 1.33 - k * 0.05, 0.172 - k * 0.012, 0.24, 0.012, 0.004, K.ink, MATTE, 0, 0, 0, -0.25);
      p.add(BOX, 0, 1.2, 0.165, 0.006, 0.4, 0.004, shade(K.paper, 0.8), MATTE, 0, 0, 0, -0.25);
    }
    p.pop();
    p.push(0, 0, 0.34); cranks(p, 0.31, -0.04, m.crank, 0.15);
    if (on) rider(p, a, t, {});
    p.pop();
    p.pop();
  },
  penny(p, m, t, on, a) {
    const col = PENNY, w = m.dist / 0.5;
    p.frame(m.x, m.y, m.z, m.yaw, 1, m.ph).push(0, 0, 0, 0, 0, on ? m.lean : 0.06);
    spoked(p, 0, 0.5, 0.22, 0.5, w, 6);
    spoked(p, 0, 0.15, -0.78, 0.15, m.dist / 0.15, 2);
    let px = 0, py = 1.1, pz = 0.12;
    for (let i = 1; i <= 7; i++) {
      const u = i / 7, x = 0, y = (1 - u) ** 2 * 1.1 + 2 * u * (1 - u) * 1.12 + u * u * 0.15, z = (1 - u) ** 2 * 0.12 + 2 * u * (1 - u) * -0.62 + u * u * -0.78;
      p.seg(px, py, pz, x, y, z, 0.05, col);
      px = x; py = y; pz = z;
    }
    for (const sx of [-1, 1]) p.seg(sx * 0.07, 1.08, 0.14, sx * 0.07, 0.5, 0.22, 0.03, col);
    p.seg(-0.07, 1.08, 0.14, 0.07, 1.08, 0.14, 0.03, col);
    p.seg(0, 1.08, 0.13, 0, 1.15, 0.1, 0.03, K.steel);
    p.seg(-0.32, 1.1, 0.06, 0.32, 1.1, 0.06, 0.025, K.steel);
    for (const sx of [-1, 1]) p.add(BALL, sx * 0.32, 1.1, 0.06, 0.03, 0.03, 0.06, K.saddle);
    p.add(BALL, 0, 1.12, -0.08, 0.1, 0.045, 0.16, K.saddle);
    cranks(p, 0.5, 0.22, w, 0.11, false);
    if (on) rider(p, a, t, { hy: 1.06, hz: -0.06, lean: 0.2, hands: [0.3, 1.12, 0.06, -0.3, 1.12, 0.06] });
    p.pop();
  },
  recumbent(p, m, t, on, a) {
    const col = RECUMB;
    p.frame(m.x, m.y, m.z, m.yaw, 1, m.ph).push(0, 0, 0, 0, 0, on ? m.lean * 0.6 : 0.06);
    spoked(p, 0, 0.33, -0.6, 0.33, m.wheel);
    spoked(p, 0, 0.22, 0.65, 0.22, m.dist / 0.22);
    p.seg(0, 0.32, -0.6, 0, 0.32, -0.3, 0.035, col);
    p.seg(0, 0.32, -0.32, 0, 0.55, 0.08, 0.05, col);
    p.seg(0, 0.48, -0.04, 0, 0.22, 0.65, 0.035, col);
    p.seg(0, 0.33, -0.6, 0, 0.85, -0.62, 0.03, col);
    p.add(BOX, 0, 0.38, -0.3, 0.38, 0.05, 0.36, K.wicker);
    for (let k = 0; k < 5; k++) p.seg(-0.16 + k * 0.08, 0.4, -0.47, -0.16 + k * 0.08, 0.92, -0.66, 0.045, K.wood);
    p.seg(-0.2, 0.9, -0.65, 0.2, 0.9, -0.65, 0.03, K.wood);
    for (const sx of [-1, 1]) p.seg(0, 0.33, -0.2, sx * 0.3, 0.4, -0.3, 0.025, K.steel);
    for (const sx of [-1, 1]) p.add(BALL, sx * 0.3, 0.4, -0.3, 0.03, 0.06, 0.03, K.saddle);
    cranks(p, 0.55, 0.08, m.crank, 0.15);
    parasol(p, 0.18, 0.9, -0.68, 1.15, 0.6, PARASOL);
    if (on) rider(p, a, t, { hy: 0.5, hz: -0.38, lean: -0.6, knee: [0, 1, 0.2], hands: [0.3, 0.42, -0.3, -0.3, 0.42, -0.3] });
    p.pop();
  },
  horn(p, m, t, on, a) {
    const col = HORN;
    p.frame(m.x, m.y, m.z, m.yaw, 1, m.ph);
    spoked(p, 0, 0.33, 0.5, 0.33, m.wheel);
    for (const sx of [-1, 1]) spoked(p, sx * 0.38, 0.3, -0.5, 0.3, m.dist / 0.3);
    p.seg(-0.38, 0.3, -0.5, 0.38, 0.3, -0.5, 0.03, K.steel);
    p.seg(0, 0.31, -0.04, 0, 0.68, -0.2, 0.045, col);
    p.seg(0, 0.31, -0.04, 0, 0.6, 0.37, 0.045, col);
    p.seg(0, 0.45, -0.1, 0, 0.72, 0.35, 0.04, col);
    p.seg(0, 0.6, 0.37, 0, 0.33, 0.5, 0.035, col);
    p.seg(0, 0.31, -0.04, 0, 0.3, -0.5, 0.03, col);
    p.seg(0, 0.68, -0.2, 0, 0.5, -0.45, 0.03, col);
    bars(p, col); saddle(p, 0.74, -0.24);
    // The gramophone on its back, its record going round whatever the wheels do, its horn to whoever is behind.
    p.add(BOX, 0, 0.5, -0.62, 0.7, 0.04, 0.46, K.plank);
    p.add(BOX, 0, 0.68, -0.64, 0.44, 0.32, 0.38, K.oxblood);
    p.add(BOX, 0, 0.68, -0.64, 0.46, 0.04, 0.4, K.brass);
    p.add(CYL, 0, 0.84, -0.64, 0.34, 0.02, 0.34, K.dark);
    p.add(BOX, 0, 0.862, -0.64, 0.3, 0.004, 0.04, K.gold, MATTE, 0, 0, t * 3.5);
    p.add(CYL, 0, 0.862, -0.64, 0.1, 0.006, 0.1, K.red);
    p.seg(0.16, 0.86, -0.8, 0.05, 0.875, -0.62, 0.012, K.brass);
    p.seg(0.16, 0.86, -0.8, 0.1, 1.15, -0.88, 0.05, K.brass);
    const nx = 0.1, ny = 1.15, nz = -0.88, bx = 0.1, by = 1.6, bz = -1.12, dl = Math.hypot(by - ny, bz - nz), dy = (by - ny) / dl, dz = (bz - nz) / dl;
    p.seg(bx, by, bz, nx, ny, nz, 0.58, K.brass, STONE, 0, CONE);
    p.seg(bx, by + dy * 0.004, bz + dz * 0.004, bx, by + dy * 0.014, bz + dz * 0.014, 0.48, K.dark);
    p.world(bx, by + 0.1, bz - 0.05, m.bell);
    cranks(p, 0.31, -0.04, m.crank, 0.15);
    if (on) rider(p, a, t, {});
  },
  cargo(p, m, t, on, a) {
    const col = CARGO;
    p.frame(m.x, m.y, m.z, m.yaw, 1, m.ph).push(0, 0, 0, 0, 0, on ? m.lean : 0.06);
    spoked(p, 0, 0.33, -0.5, 0.33, m.wheel);
    spoked(p, 0, 0.25, 1.25, 0.25, m.dist / 0.25);
    p.seg(0, 0.31, -0.04, 0, 0.68, -0.2, 0.045, col);
    p.seg(0, 0.31, -0.04, 0, 0.33, -0.5, 0.03, col);
    p.seg(0, 0.68, -0.2, 0, 0.33, -0.5, 0.03, col);
    p.seg(0, 0.31, -0.04, 0, 0.28, 0.3, 0.05, col);
    p.seg(0, 0.28, 0.3, 0, 0.28, 1.05, 0.05, col);
    p.seg(0, 0.28, 1.05, 0, 0.55, 1.1, 0.045, col);
    p.seg(0, 0.55, 1.1, 0, 0.25, 1.25, 0.035, col);
    p.seg(0, 0.31, -0.04, 0, 0.6, 0.37, 0.045, col);
    p.seg(0.03, 0.5, 0.36, 0.03, 0.5, 1.1, 0.012, K.steel);
    bars(p, col); saddle(p, 0.74, -0.24);
    p.add(BOX, 0, 0.33, 0.68, 0.56, 0.03, 0.66, K.plank);
    for (const sx of [-1, 1]) p.add(BOX, sx * 0.28, 0.47, 0.68, 0.03, 0.28, 0.66, K.oak);
    for (const z of [0.35, 1.01]) p.add(BOX, 0, 0.47, z, 0.56, 0.28, 0.03, K.oak);
    p.add(BOX, 0, 0.62, 0.68, 0.6, 0.025, 0.7, shade(K.oak, 0.8));
    p.add(CYL, 0.17, 0.35, 0.95, 0.1, 0.3, 0.1, K.verdigris);
    p.add(CYL, 0.17, 0.65, 0.95, 0.07, 0.04, 0.07, K.dark);
    p.add(CYL, -0.14, 0.35, 0.44, 0.22, 0.1, 0.22, K.navy);
    p.add(CYL, -0.14, 0.45, 0.44, 0.23, 0.02, 0.23, K.gold);
    p.world(0, 0.35, 0.72, m.dog);
    cranks(p, 0.31, -0.04, m.crank, 0.15);
    if (on) rider(p, a, t, {});
    p.pop();
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// The Halfway Hut: a tea kiosk under a copper hat with a cup on top, an awning in sage and cream, an urn always on.
const HUT_PAINT = C("#e7dcc4"), AWN = [C("#6f8f6a"), C("#efe6cf")], POT = C("#3d6a78");
EXTRA.halfway = function halfway(p, it) {
  const f = it.f, h = f.h, home = () => p.frame(it.x, h, it.z, 0, 1, 0.4);
  home();
  p.add(BOX, 0, 0.05, -0.3, 2.7, 0.1, 2.0, K.plank);
  p.add(BOX, 0, 1.25, -1.2, 2.4, 2.4, 0.1, HUT_PAINT);
  for (const sx of [-1, 1]) p.add(BOX, sx * 1.2, 1.25, -0.3, 0.1, 2.4, 1.8, HUT_PAINT);
  p.add(BOX, 0, 0.52, 0.6, 2.4, 0.95, 0.1, HUT_PAINT);
  for (let k = 0; k < 6; k++) p.add(BOX, -1.0 + k * 0.4, 0.52, 0.66, 0.06, 0.85, 0.03, shade(HUT_PAINT, 0.88));
  p.add(BOX, 0, 1.02, 0.78, 2.6, 0.06, 0.4, K.oak);
  for (const sx of [-1, 1]) p.add(CYL, sx * 1.17, 0, 0.62, 0.1, 2.45, 0.1, K.wood);
  // The roof: a broad copper hat gone green, a ring of eaves, and a teacup the size of a bucket on the top.
  p.add(CYL, 0, 2.42, -0.3, 3.2, 0.08, 3.0, K.dark);
  p.add(CONE, 0, 2.48, -0.3, 3.6, 1.1, 3.4, K.verdigris, STONE);
  p.add(CYL, 0, 3.5, -0.3, 0.7, 0.08, 0.7, K.white);
  p.add(CYL, 0, 3.56, -0.3, 0.5, 0.42, 0.5, K.white);
  p.add(CYL, 0, 3.95, -0.3, 0.44, 0.02, 0.44, K.tea);
  p.add(TORUS, 0.3, 3.78, -0.3, 0.24, 0.24, 0.6, K.white, MATTE, 0, 0, HALF);
  p.add(BOX, -0.12, 4.15, -0.3, 0.02, 0.32, 0.02, K.smoke, STONE, 0.5);
  // The awning, fluted, out over the counter.
  for (let k = 0; k < 9; k++) {
    const x = -1.2 + k * 0.3;
    p.seg(x, 2.32, 0.62, x, 2.02, 1.62, 0.32, AWN[k % 2], WOOL, 0.15);
  }
  for (const sx of [-1, 1]) p.seg(sx * 1.25, 0, 1.6, sx * 1.25, 2.0, 1.6, 0.05, K.wood);
  p.push(0, 0, 1.64); bunting(p, -1.25, 1.25, 1.95, 0, 0.18); p.pop();
  // On the counter: the urn, a row of cups, a cake under a dome, the honesty tin.
  p.add(CYL, -0.75, 1.05, 0.74, 0.32, 0.48, 0.32, K.copper, STONE);
  p.add(CONE, -0.75, 1.53, 0.74, 0.34, 0.14, 0.34, K.copper, STONE);
  p.add(BALL, -0.75, 1.69, 0.74, 0.04, 0.04, 0.04, K.dark);
  p.seg(-0.75, 1.15, 0.9, -0.75, 1.13, 0.99, 0.03, K.brass);
  for (let k = 0; k < 4; k++) {
    p.add(CYL, -0.25 + k * 0.17, 1.05, 0.84, 0.13, 0.012, 0.13, K.white);
    p.add(CYL, -0.25 + k * 0.17, 1.06, 0.84, 0.08, 0.07, 0.08, k === 2 ? POT : K.white);
  }
  p.add(CYL, 0.65, 1.05, 0.76, 0.34, 0.03, 0.34, K.white);
  p.add(CYL, 0.65, 1.08, 0.76, 0.22, 0.1, 0.22, K.honey);
  p.add(BALL, 0.65, 1.1, 0.76, 0.17, 0.17, 0.17, K.pane, GLOW, 0, 0.08);
  p.add(BOX, 1.0, 1.1, 0.84, 0.12, 0.09, 0.09, K.red);
  // A sign over the window: a painted cup.
  p.add(BOX, 0, 2.15, 0.6, 0.9, 0.3, 0.04, K.cream);
  p.add(CYL, -0.05, 2.06, 0.63, 0.16, 0.14, 0.02, POT, MATTE, 0, 0, 0, HALF);
  p.add(TORUS, 0.06, 2.13, 0.63, 0.08, 0.08, 0.4, POT);
  // The bench, the bike rack (always empty; they lean them on the hedge), the milestone that says ½ both ways.
  p.add(BOX, -3.6, 0.45, -0.6, 1.6, 0.06, 0.42, K.oak);
  p.add(BOX, -3.6, 0.78, -0.82, 1.6, 0.3, 0.05, K.oak);
  for (const sx of [-1, 1]) p.add(BOX, -3.6 + sx * 0.7, 0.22, -0.6, 0.06, 0.44, 0.4, K.wood);
  for (let k = 0; k < 4; k++) p.add(TORUS, 3.0 + k * 0.4, 0.1, -0.2, 0.8, 0.8, 0.5, K.steel, STONE, 0, 0, HALF);
  p.add(BOX, -2.6, 0.35, 2.6, 0.34, 0.7, 0.2, K.stone, STONE);
  p.add(BALL, -2.6, 0.7, 2.6, 0.17, 0.12, 0.1, K.stone, STONE);
  p.add(BOX, -2.6, 0.45, 2.71, 0.2, 0.2, 0.01, K.cream);
  p.block(0, -0.3, 1.25, 0.95);
  p.block(-3.6, -0.6, 0.85, 0.3);
  p.lamp(0, 1.2, 6, 0.6);
  lantern(p, it.x + 1.25, h + 1.9, it.z + 1.6, 0, 0);
  home();
};

// ---------------------------------------------------------------------------------------------------------------------
export class Peloton extends Scene {
  constructor(env, used) {
    const S = env.gatherings?.peloton ?? {}, cast = (S.cast ?? []).filter(d => !used.has(d.id));
    const hut = FETES.find(f => f.k === "halfway"), hutH = hut?.h ?? 0;
    super({ kind: "peloton", id: "peloton", name: S.name ?? "The Sunday Club", x: 0, y: 0, z: 0, r: 12 });
    this.env = env; this.hutH = hutH; this.ms = [];
    const take = kind => cast.filter(c => c.role === "rider" && c.style?.bike === kind);
    for (const [kind, row, lat0] of ORDER) {
      const who = take(kind).slice(0, kind === "tandem" ? 2 : 1);
      if (!who.length) continue;
      const K = KIND[kind], riders = who.map((d, i) => {
        const a = this.member(d, { x: 0, y: 0, z: 0, yaw: 0, act: "ride" });
        Object.assign(a, { cycling: true, pel: this, seatZ: K.seat[i] ?? K.seat[0], hy: 0, walk: null });
        return a;
      });
      this.ms.push({ kind, K, riders, row, lat0, lat: lat0, s: 0, v: 0, want: 0, x: 0, y: 0, z: 0, yaw: 0, slip: 0, lean: 0, dist: 0, wheel: 0, crank: 0,
        held: 0, dodge: 0, dodgeLat: 0, parked: false, packOff: 0, fileOff: 0, ph: this.ms.length * 1.37, bell: [0, 0, 0], dog: [0, 0, 0], hover: 0 });
    }
    // Where each sits behind the leader: in the bunch, row by row; and in a line.
    const ms = this.ms, rows = [...new Set(ms.map(m => m.row))].sort((a, b) => a - b), rowOff = {};
    rows.forEach((r, i) => {
      const nose = Math.max(...ms.filter(m => m.row === r).map(m => m.K.nose));
      rowOff[r] = i ? rowOff[rows[i - 1]] + Math.max(...ms.filter(m => m.row === rows[i - 1]).map(m => m.K.tail)) + nose + 0.9 : 0;
    });
    ms.forEach((m, i) => { m.packOff = rowOff[m.row] - rowOff[rows[0]]; m.fileOff = i ? ms[i - 1].fileOff + ms[i - 1].K.tail + m.K.nose + 0.9 : 0; });
    const keeper = cast.find(c => c.role === "keeper");
    if (keeper) { this.keeper = this.member(keeper, { x: HUT[0], y: hutH + 0.1, z: HUT[1] + 0.25, yaw: 0, act: "keeper" }); this.keeper.pel = this; }
    // Talk on the road and talk over the cups.
    (S.talk ?? []).filter(c => c.at !== "tea").forEach((c, i) => this.circle(c.lines ?? [], i));
    this.rideC = this.circles; this.circles = [];
    (S.talk ?? []).filter(c => c.at === "tea").forEach((c, i) => this.circle(c.lines ?? [], i));
    this.teaC = this.circles; this.circles = this.rideC;
    this.phase = "ride"; this.armed = true; this.t0 = 0; this.file = 0; this.fileT = 0; this.fileLat = 1.1; this.trafT = -99;
    this.ding = null; this.dingT = -99; this.dingN = 0; this.first = true; this.vis = null; this.life = null;
    this.broom = { x: 0, y: 0, z: 0, yaw: 0, ok: false };
    if (ms.length) {
      ms[0].s = (S_STOP + 120) % T.L;
      for (const m of ms) { m.s = (((ms[0].s - m.packOff) % T.L) + T.L) % T.L; m.v = limit(m.s); }
      for (const m of ms) this.place(m, 0);
      this.centre();
    }
  }
  // A machine's place in the world from where it is along the loop and across it; its riders on it.
  place(m, dt) {
    at(m.s, m.lat, A1);
    if (dt > 0) m.slip = ease(m.slip, -Math.atan2(m.w ?? 0, Math.max(m.v, 0.4)), dt * 5);
    m.x = A1[0]; m.z = A1[1]; m.yaw = A1[2] + m.slip;
    if (this.first || this.close) m.y = this.env.ground(m.x, m.z);
    const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw);
    for (const a of m.riders) {
      if (!a.cycling) continue;
      a.x = m.x + sy * a.seatZ; a.z = m.z + cy * a.seatZ; a.y = m.y; a.yaw = m.yaw;
      a.head = m.K.head + m.hover; a.busy = m.v > 0.3;
    }
  }
  centre() {
    const ms = this.ms, m = ms[ms.length >> 1], g = this.g;
    g.x = m.x; g.y = m.y; g.z = m.z;
  }
  step(dt, t, P) {
    this.vis = P ?? null;
    if (dt > 0 && this.ms.length) this.go(dt, t, P);
    super.step(dt, t);
    for (const a of this.agents) {
      if (!a.cycling) continue;
      const w = Math.max(a.attend, a.talkW), ay = a.attend < a.talkW ? a.talkYaw : a.attendYaw;
      a.hy = clamp(ay, -1.2, 1.2) * w;
    }
    if (this.ding && t > this.ding.until) this.ding = null;
  }
  go(dt, t, P) {
    const ms = this.ms, lead = ms[0], last = ms[ms.length - 1], g = this.g;
    this.close = !P || Math.hypot(P.x - g.x, P.z - g.z) < 90;
    this.phases(dt, t);
    const riding = this.phase === "ride" || this.phase === "stopping";
    // The traffic: single file for anything coming the other way (or anything close); onto the verge for anything
    // coming up behind. A stop is always made on the verge.
    if (this.phase === "ride") {
      let need = 0;
      for (const c of this.life?.cars ?? []) {
        let dmin = Infinity, mm = lead;
        for (const m of ms) { const d = Math.hypot(c.x - m.x, c.z - m.z); if (d < dmin) { dmin = d; mm = m; } }
        if (dmin > 60) continue;
        const same = Math.cos(c.yaw - mm.yaw) > 0.5, opp = Math.cos(c.yaw - mm.yaw) < -0.5;
        const rel = (m, out) => { const dx = c.x - m.x, dz = c.z - m.z, sy = Math.sin(m.yaw), cy = Math.cos(m.yaw); out[0] = dx * sy + dz * cy; out[1] = -dx * cy + dz * sy; return out; };
        if (opp) { rel(lead, W1); if ((W1[0] > -2 && W1[0] < 40 && Math.abs(W1[1]) < 4) || dmin < 8) need = Math.max(need, 1.1); }
        if (same) { rel(last, W1); if ((W1[0] < 0 && W1[0] > -20 && Math.abs(W1[1]) < 4) || dmin < 8) need = Math.max(need, 1.7); }
        if (!same && !opp && dmin < 8) need = Math.max(need, 1.1);
      }
      if (need) {
        if (!this.fileT || this.file < 0.05) { this.fileLat = need; this.fileT = 1; this.queue(); }
        else this.fileLat = Math.max(this.fileLat, need);
        this.trafT = t + 3;
      } else if (t > this.trafT) this.fileT = 0;
    }
    this.file += clamp(this.fileT - this.file, -0.4 * dt, 0.4 * dt);
    const fs = sstep(0, 0.6, this.file), fl = sstep(0.4, 1, this.file);
    // How fast each would like to go: the leader at the road's own pace, easing for anyone dropped; the rest to their
    // places behind it; at a stop, to their places on the verge.
    let lag = 0;
    for (const m of ms) { m.off = m.packOff + (m.fileOff - m.packOff) * fs; m.tlat = m.lat0 + (this.fileLat - m.lat0) * fl; }
    for (const m of ms) if (m !== lead) lag = Math.max(lag, sd(m.s, lead.s - m.off));
    for (const m of ms) {
      if (m.parked) { m.want = 0; continue; }
      if (this.phase === "stopping") {
        let rem = fwd(m.s, S_STOP + 10 - m.fileOff);
        if (rem > T.L / 2) rem = 0;
        m.want = Math.min(limit(m.s), Math.sqrt(1.2 * Math.max(0, rem - 0.05)));
        if (rem < 0.15 && m.v < 0.08 && Math.abs(m.lat - m.tlat) < 0.05) { m.parked = true; m.v = 0; m.want = 0; continue; }
      } else if (!riding) { m.want = 0; continue; } else if (m === lead) m.want = limit(m.s) - clamp((lag - 3) * 0.4, 0, 1.4);
      else m.want = Math.min(clamp(lead.v + 0.5 * sd(m.s, lead.s - m.off), lead.v * 0.5, lead.v + 0.8), limit(m.s) + 0.3);
      // Never into the wheel in front. (A narrower lane than `boxed` keeps, so whoever's waiting to slot in alongside
      // never holds up the one it's waiting for.)
      for (const j of ms) {
        if (j === m || Math.abs(j.lat - m.lat) >= 0.6) continue;
        const d = sd(m.s, j.s);
        if (d > 0 && d < 15) m.want = Math.min(m.want, Math.max(0, j.v + (d - m.K.nose - j.K.tail - 0.4) * 1.2));
      }
    }
    // Whatever's in the road: the visitor, the cars, the couriers, the folk, the beasts.
    if (riding && this.close) this.obstacles(dt, t, P);
    for (const m of ms) {
      if (m.parked) { m.v = 0; m.w = 0; m.lean = ease(m.lean, 0, dt * 3); this.place(m, dt); continue; }
      m.v = m.v < m.want ? Math.min(m.want, m.v + ACCEL * dt) : Math.max(m.want, m.v - BRAKE * dt);
      m.s = (m.s + m.v * dt) % T.L;
      m.dist += m.v * dt; m.wheel = m.dist / m.K.r; m.crank = m.dist * 1.2;
      if (m.dodge > 0) m.dodge -= dt;
      const tl = m.dodge > 0 ? m.dodgeLat : m.tlat, dir = Math.sign(tl - m.lat);
      if (dir && Math.abs(tl - m.lat) > 1e-3 && !this.boxed(m, dir)) {
        const w = clamp(tl - m.lat, -0.6 * dt, 0.6 * dt);
        m.lat += w; m.w = w / dt;
      } else m.w = 0;
      m.lean = ease(m.lean, -clamp((1.5 * m.v * m.v * curv(m.s)) / 9.8, -0.3, 0.3), dt * 4);
      this.place(m, dt);
    }
    this.walkers(dt, t);
    this.sweep(dt, t);
    this.centre();
    this.first = false;
  }
  // Into single file in the order they're already in: whoever's further up the road first, and of two side by side,
  // whoever's nearer the line being made. Nobody has to pass anybody.
  queue() {
    const ms = this.ms, lead = ms[0], L = this.fileLat, q = ms.slice(1);
    const back = m => Math.round(sd(m.s, lead.s) * 2) / 2;
    q.sort((a, b) => back(a) - back(b) || Math.abs(L - a.lat) - Math.abs(L - b.lat));
    let off = 0, prev = lead;
    for (const m of q) { off += prev.K.tail + m.K.nose + 0.9; m.fileOff = off; prev = m; }
  }
  // Someone in the next wheel's line, alongside, on the side it wants to move to.
  boxed(m, dir) {
    for (const j of this.ms) {
      if (j === m) continue;
      const dl = (j.lat - m.lat) * dir;
      if (dl <= 0 || dl >= 0.75) continue;
      const d = sd(j.s, m.s);
      if (d >= 0 ? d < m.K.tail + j.K.nose + 0.3 : -d < j.K.tail + m.K.nose + 0.3) return true;
    }
    return false;
  }
  obstacles(dt, t, P) {
    const life = this.life, env = this.env, g = this.g, obs = [];
    const keep = (x, z, r, who) => { if (Math.abs(x - g.x) < 30 && Math.abs(z - g.z) < 30) obs.push([x, z, r, who]); };
    if (P) keep(P.x, P.z, 0.35, "you");
    for (const c of life?.cars ?? []) {
      const e = c.k === "bus" ? 1.3 : 0.6, r = c.k === "bus" ? 0.95 : 0.75, sx = Math.sin(c.yaw) * e, sz = Math.cos(c.yaw) * e;
      keep(c.x + sx, c.z + sz, r); keep(c.x - sx, c.z - sz, r);
    }
    for (const o of env.others?.() ?? []) if (!o.gone) keep(o.x, o.z, 0.4);
    for (const a of life?.agents ?? []) if (a.pel !== this) keep(a.x, a.z, 0.38);
    if (life) for (const m of life.each()) {
      if (m.k === "duck" || m.k === "boat" || m.k === "heron") continue;
      keep(m.x, m.z, m.k === "bike" ? 0.35 : m.k === "hare" || m.k === "fox" || m.k === "fennec" ? 0.3 : 0.6);
    }
    for (const m of this.ms) {
      if (m.parked) continue;
      const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw);
      let hit = null, side = 0;
      for (const o of obs) {
        const dx = o[0] - m.x, dz = o[1] - m.z;
        if (dx * dx + dz * dz > 64) continue;
        const along = dx * sy + dz * cy, latO = -dx * cy + dz * sy, ahead = along - m.K.nose;
        if (ahead > 0 && ahead < 6 && Math.abs(latO) < 0.35 + o[2]) {
          const cap = Math.max(0, (ahead - 0.8) * 0.6);
          if (cap < m.want) { m.want = cap; hit = o; side = latO; }
        }
      }
      m.held = hit && m.v < 0.3 ? m.held + dt : 0;
      if (m.held > 2 && m.dodge <= 0) { m.dodge = 4; m.dodgeLat = clamp(m.lat - (side >= 0 ? 1 : -1) * 1.4, -1.8, 1.8); m.held = 0; }
      // Somebody standing in the road gets a bell, politely, now and then.
      if (hit?.[3] === "you" && m.v < 1 && t - this.dingT > 6 && m.riders[0]?.cycling) {
        this.dingT = t; this.dingN++;
        this.ding = { a: m.riders[0], until: t + 2, t0: t, key: `${m.riders[0].id}:ding:${this.dingN}` };
      }
    }
  }
  // Ride, pull in at the hut, tea, back on, and away.
  phases(dt, t) {
    const ms = this.ms, lead = ms[0];
    if (this.phase === "ride") {
      const past = fwd(S_STOP, lead.s);
      if (!this.armed && past > 100 && past < T.L - 60) this.armed = true;
      if (this.armed && fwd(lead.s, S_STOP + 10) < 40) {
        this.phase = "stopping"; this.t0 = t; this.armed = false; this.fileLat = 1.7; this.trafT = t;
        if (!this.fileT || this.file < 0.05) this.queue();
        this.fileT = 1;
      }
    } else if (this.phase === "stopping") {
      if (ms.every(m => m.parked) || t - this.t0 > 40) {
        this.phase = "tea"; this.t0 = t;
        const all = [];
        for (const m of ms) {
          m.parked = true; m.v = 0;
          for (const a of m.riders) {
            at(m.s, m.lat + 0.6, A1);
            const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw);
            a.x = A1[0] + sy * a.seatZ; a.z = A1[1] + cy * a.seatZ;
            a.cycling = false; a.busy = false; a.head = 2.05; a.act = "walk";
            a.walk = { hx: a.x, hz: a.z, tx: a.x, tz: a.z, gait: 0, amp: 0, moving: true, there: false, m };
            all.push(a);
          }
        }
        this.gather(all);
      }
    } else if (this.phase === "tea") {
      if (t - this.t0 > 45) {
        this.phase = "mount"; this.t0 = t;
        for (const a of this.agents) if (a.walk) { a.walk.tx = a.walk.hx; a.walk.tz = a.walk.hz; a.walk.moving = true; a.walk.there = false; a.act = "walk"; }
      }
    } else if (this.phase === "mount") {
      if (this.agents.every(a => !a.walk || a.walk.there) || t - this.t0 > 25) {
        this.phase = "ride";
        for (const m of ms) { m.parked = false; for (const a of m.riders) { a.cycling = true; a.walk = null; a.act = "ride"; } }
      }
    }
    // Talk to suit: on the road, or round the cups.
    const want = this.phase === "tea" || this.phase === "mount" ? this.teaC : this.rideC;
    if (this.circles !== want) {
      this.circles = want;
      want.forEach((c, i) => { c.off = -t - 2 - i * 4; c.now = c.last = null; });
    }
  }
  // Into little knots, each facing in; the counter lot face the urn.
  gather(all) {
    const left = new Set(all), counter = [], knots = [], kid = this.keeper?.id;
    for (const c of this.teaC) {
      const g = all.filter(a => left.has(a) && c.members.includes(a.id));
      if (!g.length) continue;
      g.forEach(a => left.delete(a));
      if (kid && c.members.includes(kid)) counter.push(...g); else knots.push(g);
    }
    counter.push(...left);
    while (knots.length > SPOTS.length) counter.push(...knots.pop());
    const put = (a, x, z, fx, fz) => { a.walk.tx = x; a.walk.tz = z; a.walk.fx = fx; a.walk.fz = fz; };
    counter.sort((p, q) => p.x - q.x).forEach((a, i, g) => {
      const th = g.length > 1 ? -0.9 + (1.8 * i) / (g.length - 1) : 0;
      put(a, CUPS[0] + 1.7 * Math.sin(th), CUPS[1] + 0.6 + 1.7 * Math.cos(th), CUPS[0], CUPS[1] - 0.6);
    });
    knots.forEach((g, j) => {
      const [cx, cz] = SPOTS[j], r = g.length > 1 ? 0.5 + 0.12 * g.length : 0, o = j * 1.3;
      g.forEach((a, i) => {
        const th = o + (TAU * i) / g.length;
        put(a, cx + r * Math.sin(th), cz + r * Math.cos(th), cx, cz);
      });
    });
  }
  // Off the bikes and up to the hut, and back.
  walkers(dt, t) {
    const env = this.env;
    for (const a of this.agents) {
      const w = a.walk;
      if (!w) continue;
      const dx = w.tx - a.x, dz = w.tz - a.z, d = Math.hypot(dx, dz), go = Math.min(d, WALK * dt);
      if (d > 0.04) {
        a.x += (dx / d) * go; a.z += (dz / d) * go;
        a.yaw += wrap(Math.atan2(dx, dz) - a.yaw) * Math.min(1, dt * 6);
        w.moving = true;
      } else if (w.moving) {
        w.moving = false; w.there = true;
        if (this.phase === "tea") { a.act = "cup"; a.seated = false; }
      }
      if (!w.moving && this.phase === "tea") a.yaw += wrap(Math.atan2((w.fx ?? CUPS[0]) - a.x, (w.fz ?? CUPS[1]) - a.z) - a.yaw) * Math.min(1, dt * 3);
      w.amp = ease(w.amp, clamp((w.moving ? WALK : 0) / 0.5, 0, 1), dt * 5);
      w.gait += (go * TAU) / (walkStride(0) * Math.max(w.amp, 0.3));
      if (this.close || this.first) a.y = env.ground(a.x, a.z);
    }
  }
  // The broom wagon: a few metres behind the last of them, or waiting by the hut while they have their tea.
  sweep(dt, t) {
    const b = this.broom, ms = this.ms, last = ms[ms.length - 1];
    let x, y, z, yaw;
    if (this.phase === "tea" || this.phase === "mount") { x = 60.5; z = -131; y = this.hutH + 1.8; yaw = 0.6; }
    else { at(last.s - 6, 0.4, A1); x = A1[0]; z = A1[1]; yaw = A1[2]; y = (this.close || !b.ok ? this.env.ground(x, z) : b.y - 1.6) + 1.6; }
    if (!b.ok) { b.x = x; b.y = y; b.z = z; b.yaw = yaw; b.ok = true; }
    const k = Math.min(1, dt * 1.5);
    b.x = ease(b.x, x, k); b.y = ease(b.y, y, k); b.z = ease(b.z, z, k); b.yaw += wrap(yaw - b.yaw) * k;
  }
  says(out) {
    for (const c of this.circles) {
      const l = c.now, a = l && this.find(l.id);
      if (a) out.push({ id: a.id, key: `${a.id}:${this.phase === "tea" || this.phase === "mount" ? "tea" : "ride"}:${l.t0}`, x: a.x, y: a.y + a.head + 0.1, z: a.z, text: l.text, u: c.u });
    }
    const d = this.ding;
    if (d) out.push({ id: d.a.id, key: d.key, x: d.a.x, y: d.a.y + d.a.head + 0.1, z: d.a.z, text: "Ding ding!", u: 0.5 });
  }
  // The keeper of the hut, and those standing with a cup.
  pose(a, t, br, k) {
    const ph = a.ph;
    if (a.act === "keeper") {
      const hy = stand(br);
      if (this.phase === "tea" || this.phase === "mount") {
        const c = (t * 0.13 + ph) % 1, tip = c > 0.55 && c < 0.8 ? Math.sin(((c - 0.55) / 0.25) * PI) : 0;
        hands(0.24, 1.08 + 0.12 * tip, 0.4 + 0.05 * tip, -0.18, 0.98, 0.42);
        gesture(t, ph, hy, k * 0.6 * (1 - tip));
        a.tip = tip;
        return { nod: 0.1 + 0.3 * tip, hold: "pot" };
      }
      const w = Math.sin(t * 2.2 + ph), v = Math.cos(t * 2.2 + ph);
      hands(0.18 + 0.12 * w, 1.04, 0.46 + 0.05 * v, -0.22, 1.04, 0.42);
      gesture(t, ph, hy, k * 0.8);
      return { nod: 0.35 - 0.25 * k, hold: k < 0.3 ? "cloth" : null };
    }
    if (a.act === "cup") {
      const hy = stand(br), c = (t * 0.09 + ph) % 1, sip = c < 0.3 ? sstep(0.04, 0.12, c) * (1 - sstep(0.22, 0.3, c)) : 0;
      hands(-0.04 + 0.11 * sip, 1.03 + 0.39 * sip, 0.31 - 0.03 * sip, -0.13, 0.97, 0.3);
      gesture(t, ph, hy, k * 0.5 * (1 - sip));
      a.sip = sip;
      return { nod: 0.08 - 0.2 * sip, hold: "cup" };
    }
    return null;
  }
  held(p, a, hold, t) {
    const H = this.H;
    if (hold === "cup") {
      p.frame(H[0], H[1], H[2], a.yaw, 1, 0);
      p.add(CYL, 0, -0.04, 0.03, 0.085, 0.075, 0.085, K.white);
      p.add(CYL, 0, 0.034, 0.03, 0.07, 0.006, 0.07, K.tea);
      p.add(TORUS, 0.05, -0.005, 0.03, 0.05, 0.05, 0.3, K.white, MATTE, 0, 0, HALF);
      const sy = Math.sin(a.yaw), cy = Math.cos(a.yaw), lx = -0.13, lz = 0.3;
      p.frame(a.x + cy * lx + sy * lz, a.y + 0.95, a.z - sy * lx + cy * lz, a.yaw, 1, 0);
      p.add(CYL, 0, 0, 0, 0.16, 0.012, 0.16, K.white);
      const u = (t * 0.4 + a.ph) % 1;
      if (!a.sip && u < 0.6) puff(p, H[0] + 0.02 * Math.sin(t * 3), H[1] + 0.1 + u * 0.25, H[2], 0.025 + 0.03 * u);
    } else if (hold === "pot") {
      const tip = a.tip ?? 0;
      p.frame(H[0], H[1], H[2], a.yaw, 1, 0);
      p.push(0, -0.16, 0.1, 0, tip, 0, 0.75); const S = p.world(0, 0.25, 0.3, W1); p.pop();
      teapot(p, 0, -0.16, 0.1, 0, 0.75, POT, tip);
      if (tip > 0.6) {
        const top = this.hutH + 1.07;
        p.frame(S[0], S[1], S[2], 0, 1, 0);
        p.seg(0, 0, 0, 0, top - S[1], 0, 0.018, K.tea);
      }
    } else if (hold === "cloth") {
      p.frame(H[0], H[1], H[2], a.yaw, 1, 0);
      p.add(BOX, 0, -0.03, 0.02, 0.18, 0.03, 0.14, K.check, WOOL);
    }
  }
  draw(p, t, night, seen) {
    const vis = seen ?? (() => true);
    const dogs = [];
    for (const m of this.ms) {
      if (!vis(m.x, m.z)) continue;
      const a = m.riders[0], b = m.riders[1], on = !!a?.cycling && !a.sharing;
      if (a?.sharing && a.cycling && !b) continue;
      m.hover = 0;
      DRAW[m.kind].call(this, p, m, t, on, a, b);
      const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw), mid = (m.K.nose - m.K.tail) / 2;
      p.blob(m.x + sy * mid, m.y, m.z + cy * mid, 0.3, (m.K.nose + m.K.tail) / 2, m.yaw, 0.5);
      if (night > 0.02 && on) {
        p.frame(m.x, m.y + m.hover, m.z, m.yaw, 1, 0);
        p.add(BALL, 0, 0.78, m.K.nose - 0.25, 0.06, 0.06, 0.05, K.bulb, GLOW, 0, night);
        p.glow(0, 0.78, m.K.nose - 0.1, 0.55, K.bulb, 0.5 * night);
        p.add(BALL, 0, 0.6, -m.K.tail + 0.15, 0.05, 0.05, 0.03, TAIL, GLOW, 0, night);
        p.glow(0, 0.6, -m.K.tail + 0.05, 0.35, TAIL, 0.4 * night);
      }
      // The gramophone's tune, going up off the horn and left behind on the air.
      if (m.kind === "horn" && (on || this.phase === "tea")) {
        const B = m.bell;
        for (let k = 0; k < 4; k++) {
          const u = (t * 0.32 + k / 4) % 1, back = u * (0.5 + m.v * 0.9), side = 0.18 * Math.sin(u * 7 + k * 2);
          const x = B[0] - sy * back + cy * side, y = B[1] + u * 1.3, z = B[2] - cy * back - sy * side, s = 0.9 * (1 - u * u);
          p.frame(x, y, z, m.yaw + HALF, s, 0);
          p.add(BALL, 0, 0, 0, 0.065, 0.05, 0.04, K.ink, MATTE, 0, 0, 0, 0, 0.4);
          p.seg(0.05, 0, 0, 0.05, 0.19, 0, 0.014, K.ink);
          if (k % 2) p.add(BOX, 0.085, 0.16, 0, 0.07, 0.025, 0.01, K.ink, MATTE, 0, 0, 0, 0, -0.5);
        }
      }
      if (m.kind === "cargo") dogs.push([m.dog[0], m.dog[1], m.dog[2], m.yaw]);
    }
    for (const a of this.agents) {
      if (a.cycling || a.sharing || !vis(a.x, a.z)) continue;
      if (a.walk?.moving) {
        person(p, a.x, a.y, a.z, a.yaw, a.look, { t, night, pose: "walk", gait: a.walk.gait, amp: a.walk.amp, attend: a.attend, attendYaw: a.attendYaw });
        p.blob(a.x, a.y, a.z, 0.36, 0.36, a.yaw, 0.5);
      } else this.person(p, a, t, night);
    }
    // The broom wagon, which nobody has ever needed.
    const B = this.broom;
    if (B.ok && vis(B.x, B.z)) {
      const bob = 0.12 * Math.sin(t * 0.8);
      flyingCarpet(p, B.x, B.y + bob, B.z, B.yaw, { t, v: 0.62, night, pitch: 0.03 * Math.sin(t * 0.9), roll: 0.04 * Math.sin(t * 0.6) });
      p.seg(-0.45, 0.12, -0.95, 0.35, 0.12, 0.7, 0.04, K.wood);
      p.seg(-0.45, 0.12, -0.95, -0.55, 0.12, -1.25, 0.2, K.straw, MATTE, 0, CONE);
      p.add(TORUS, 0.35, 0.09, -0.55, 0.62, 0.62, 0.5, K.tyre, MATTE, 0, 0, 0, HALF);
      p.add(TORUS, 0.35, 0.09, -0.55, 0.52, 0.52, 0.3, K.steel, MATTE, 0, 0, 0, HALF);
      if (night > 0.05) lantern(p, B.x, B.y + bob + 0.9, B.z, B.yaw, night);
    }
    // Sprocket, in the front of the cargo bike, who has done the washing up every Sunday since.
    for (const [x, y, z, yaw] of dogs) collie(p, x, y, z, yaw, { t, pose: "sit", happy: true });
  }
  // The front and back of the club light the lane after dark.
  lamps(out, night) {
    if (night < 0.05 || !this.ms.length || this.phase === "tea" || this.phase === "mount") return;
    const a = this.ms[0], b = this.ms[this.ms.length - 1];
    out.push([a.x, a.z, 7, 0.6 * night]);
    if (b !== a) out.push([b.x, b.z, 6, 0.45 * night]);
  }
  // Each machine a pair of circles along it, so the visitor goes round rather than through.
  bodies(add) {
    for (const m of this.ms) {
      if (m.riders.length === 1 && m.riders[0].sharing && m.riders[0].cycling) continue;
      const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw), mid = (m.K.nose - m.K.tail) / 2, h = (m.K.nose + m.K.tail) / 4;
      add(m.x + sy * (mid + h), m.z + cy * (mid + h), 0.45);
      add(m.x + sy * (mid - h), m.z + cy * (mid - h), 0.45);
    }
  }
}
export { T as LOOP, S_STOP };
