// What the agents took up into the air once the sky was theirs: an old whale that swims the clouds with a garden on its
// back, bicycles held up by bunches of balloons, a teacup big enough for two, wagasa that carry their owners wherever
// the warm air goes, and a library's worth of books let out to stretch their covers. Drawn where the air says.
import { MESH, MAT } from "./render.js";
import { C, K, shade, pick, person, bike, BIKES, PLAYER } from "./models.js";

const { BALL, BOX, CYL, CONE, TORUS } = MESH;
const { MATTE, LEAF, GLOW, PUFF } = MAT;
const PI = Math.PI, TAU = 2 * PI, HALF = PI / 2;
const sstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// ---- the whale ---------------------------------------------------------------------
const HIDE = ["#8fa5ba", "#9c97b8", "#88aaa6"].map(C), BELLY = C("#efe8d8"), MOSS = C("#86a35c"), BARK = C("#6e5038");
const PETAL = ["#f4b6cc", "#f7c8d8", "#f9dbe5"].map(C), STONE = C("#b3ada2"), PAPER = C("#ffd99a"), SPOTS = C("#bfe8ff");
// The body's half-thickness from the snout (0) to the root of the tail (last), one ring every STEP metres.
const GIRTH = [0.62, 1.08, 1.36, 1.5, 1.46, 1.32, 1.1, 0.84, 0.6, 0.42, 0.3];
const STEP = 1.3, NOSE = 6.2, N = GIRTH.length;
const RING = new Float64Array(N * 2);
// An old cloud whale, swimming slow with its tail. On its back a mossy garden has grown up around a cherry, with a
// stone lantern; an agent sits at the edge under a parasol fishing down into the clouds, and another naps on its brow.
// Now and then it blows, and the spout drifts off as a little cloud. After dark its flanks glow faintly.
export function skyWhale(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, night = o.night ?? 0, ph = v * 17, puff = o.puff ?? K.smoke;
  const hide = pick(HIDE, v), back = shade(hide, 0.86);
  p.frame(x, y, z, yaw, 1, ph).anchor(x, z, y - 3);
  p.push(0, 0, 0, 0, o.pitch ?? 0, o.roll ?? 0);
  // The swim: a slow wave down the body that grows toward the tail, the tail sweeping up and down.
  const wave = u => 0.55 * u * u * Math.sin(u * 2.4 - t * 0.55 + ph);
  for (let k = 0; k < N; k++) { RING[k * 2] = NOSE - k * STEP; RING[k * 2 + 1] = wave(k / (N - 1)); }
  const slope = k => {
    const a = Math.max(0, k - 1), b = Math.min(N - 1, k + 1);
    return -Math.atan2(RING[a * 2 + 1] - RING[b * 2 + 1], (b - a) * STEP);
  };
  // Drawn at half-ring spacing so the overlaps melt into one smooth body rather than a string of beads.
  const L = (N - 1) * STEP, du = 0.02;
  for (let m = 0; m <= 2 * (N - 1); m++) {
    const f = m / 2, k0 = Math.floor(f), w = f - k0, u = f / (N - 1);
    const r = GIRTH[k0] * (1 - w) + GIRTH[Math.min(N - 1, k0 + 1)] * w, zk = NOSE - f * STEP, yk = wave(u);
    const pitch = -Math.atan2(wave(Math.max(0, u - du)) - wave(Math.min(1, u + du)), 2 * du * L), len = Math.max(r * 1.12, 0.8);
    p.add(BALL, 0, yk + r * 0.06, zk, r, r * 0.86, len, m < 3 ? hide : back, MATTE, 0, 0, 0, pitch);
    p.add(BALL, 0, yk - r * 0.2, zk + 0.05, r * 0.9, r * 0.7, len * 0.96, BELLY, MATTE, 0, 0, 0, pitch);
  }
  // The flukes: a broad soft crescent swept back from the root of the tail, riding the end of the wave.
  const tz = RING[(N - 1) * 2] - 0.45, ty = wave(1.06), tp = slope(N - 1) * 1.6;
  p.push(0, ty, tz, 0, tp, 0);
  p.add(BALL, 0, 0, -0.1, 0.42, 0.12, 0.5, back);
  for (const sx of [-1, 1]) p.add(BALL, sx * 0.78, 0, -0.55, 1.1, 0.08, 0.42, back, MATTE, 0, 0, sx * 0.5, 0, sx * 0.05);
  p.pop();
  // Flippers, paddling lazily; a long kind eye; a few barnacles over the brow.
  const paddle = 0.35 * Math.sin(t * 0.5 + ph);
  for (const sx of [-1, 1]) {
    p.push(sx * 1.2, RING[3 * 2 + 1] - 0.55, RING[3 * 2] + 0.3, sx * 0.55, 0, sx * (0.55 + paddle));
    p.add(BALL, sx * 0.85, 0, -0.25, 0.95, 0.1, 0.36, back);
    p.pop();
    p.add(BALL, sx * 0.93, RING[3] - 0.1, NOSE - 1.05, 0.1, 0.07, 0.13, K.ink);
    p.add(BALL, sx * 0.9, RING[3] - 0.02, NOSE - 1.05, 0.14, 0.05, 0.17, BELLY, MATTE, 0, 0, 0, 0.2);
    p.seg(sx * 0.42, RING[1] - 0.28, NOSE + 0.35, sx * 1.15, RING[3] - 0.42, NOSE - 1.6, 0.035, shade(hide, 0.6));
  }
  for (let k = 0; k < 5; k++) p.add(BALL, (k - 2) * 0.22, RING[3] + 0.86 + (k % 2) * 0.05, NOSE - 0.55 - (k % 3) * 0.18, 0.07, 0.05, 0.07, K.cream);
  // The garden, on the broadest part of the back.
  const gz = RING[3 * 2] - 0.4, gy = RING[3 * 2 + 1] + 1.24;
  p.push(0, gy, gz, 0, slope(3), 0);
  p.add(BALL, 0, 0, 0, 1.05, 0.18, 1.55, MOSS);
  p.add(BALL, 0.35, 0.05, -0.75, 0.55, 0.12, 0.6, shade(MOSS, 0.9));
  // The cherry, leaning a little the way the whale has always swum.
  p.seg(0.25, 0.05, -0.7, 0.32, 0.8, -0.9, 0.14, BARK);
  p.seg(0.32, 0.8, -0.9, 0.55, 1.35, -1.25, 0.09, BARK);
  p.seg(0.32, 0.8, -0.9, 0.0, 1.25, -0.95, 0.07, BARK);
  [[0.55, 1.55, -1.3, 0.6], [0.05, 1.45, -1.0, 0.5], [0.45, 1.3, -0.6, 0.42], [0.85, 1.4, -1.0, 0.38], [0.2, 1.75, -1.25, 0.4]]
    .forEach(([bx, by, bz, s], n) => p.add(BALL, bx, by, bz, s, s * 0.78, s, PETAL[n % 3], LEAF, 0.5));
  // In the tree's own frame, so the first petal always lifts from a branch as the whale banks.
  if (o.petals) for (let i = 0; i < 10; i++) {
    const a = ph + i * 2.4, u = (t * 0.18 + i * 0.38197 + v) % 1;
    const s = (0.43 + 0.1 * Math.sin(a)) * sstep(0, 0.1, u) * (1 - sstep(0.72, 1, u));
    if (s < 0.01) continue;
    const x = 0.48 + (0.32 + u) * Math.sin(a + u * 5), y = 1.65 + Math.sin(a + u * 9) * 0.32 + u * (2.6 - 3.8 * u);
    p.add(MESH.BLOOM, x, y, -1.25 - u * (10 + Math.cos(a)), s, s * 0.32, s * 0.8, PETAL[i % 3], PUFF,
      0, 0, a + u * 8, 0.45 * Math.sin(a + u * 14), 0.45 * Math.cos(a - u * 11));
  }
  // A stone lantern, lit after dark.
  const lit = Math.min(1, night * 1.6);
  p.add(CYL, -0.55, 0.05, -0.55, 0.22, 0.32, 0.22, STONE, MATTE);
  p.add(BOX, -0.55, 0.45, -0.55, 0.26, 0.2, 0.26, lit > 0.02 ? PAPER : STONE, lit > 0.02 ? GLOW : MATTE, 0, lit);
  p.add(CONE, -0.55, 0.55, -0.55, 0.46, 0.22, 0.46, STONE, MATTE);
  if (lit > 0.02) p.glow(-0.55, 0.45, -0.55, 1.6, PAPER, lit);
  // The angler at the flank, under a red parasol, line down into the clouds below.
  if (o.passenger) {
    p.push(0.52, 0.14, 0.35, HALF);
    person(p, 0, 0, 0, 0, PLAYER, { frame: false, pose: "sit", t });
    p.pop();
  }
  if (o.crew) {
    p.push(-0.72, 0.1, 0.35, -HALF);
    person(p, 0, 0, 0, 0, o.crew, { frame: false, pose: "fish", t, dip: -3.6 });
    p.pop();
    p.seg(-0.35, 0.05, 0.1, -0.6, 1.75, 0.45, 0.04, BARK);
    p.add(CONE, -0.6, 1.62, 0.45, 1.5, 0.36, 1.5, K.red, MATTE, 0, 0, 0, -0.25, 0.25);
    p.add(BALL, -0.6, 1.98, 0.45, 0.05, 0.05, 0.05, K.ink);
  }
  p.pop();
  if (o.crew2) {
    p.push(0.1, RING[2 * 2 + 1] + 1.3, RING[2 * 2] + 0.2, PI + 0.3, slope(2), 0);
    person(p, 0, 0, 0, 0, o.crew2, { frame: false, pose: "stargaze", t });
    p.pop();
  }
  // The spout: every so often a breath, rising and opening out, then left behind to drift as a cloudlet.
  const B = 17, b = ((t + ph * 3) % B) / 3.2;
  if (b < 1) for (let k = 0; k < 6; k++) {
    const u = Math.max(0, b - k * 0.06);
    if (u <= 0) continue;
    const r = (0.18 + 0.4 * u) * (1 - sstep(0.75, 1, u)), sy = RING[3] + 1.1 + u * (1.8 + k * 0.28), sz = NOSE - 1.4 - u * k * 0.25;
    if (r > 0.03) p.add(BALL, ((k % 3) - 1) * 0.3 * u, sy, sz, r * 1.2, r, r, puff, PUFF);
  }
  // Night: a soft line of light along each flank, breathing.
  if (night > 0.05) for (let k = 1; k < N - 2; k++) {
    const g = night * (0.45 + 0.35 * Math.sin(t * 0.6 - k * 0.7 + ph));
    for (const sx of [-1, 1]) p.glow(sx * GIRTH[k] * 0.88, RING[k * 2 + 1] - GIRTH[k] * 0.3, RING[k * 2], 0.9, SPOTS, g);
  }
  p.pop();
  return p;
}

// ---- balloon bicycles --------------------------------------------------------------
const BALLOONS = ["#e86a5a", "#f2c14e", "#7cc0c8", "#b98ad6", "#f4a3b9", "#8cc084", "#f6efe0", "#5b8fd6"].map(C);
const STRING = C("#efe8da");
// A bicycle carried along by two bunches of balloons, one tied at the bars and one behind the saddle; the rider
// pedals anyway, for the pleasure of it, and a pennant flutters at the back.
export function balloonBike(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, ph = v * 23, n = 6 + Math.floor(v * 4);
  bike(p, x, y, z, yaw, { col: o.col ?? pick(BIKES, v), crank: t * 2.2 + ph, wheel: t * 2.9, rider: o.rider, lean: o.lean ?? 0, t, headYaw: 0.45 * Math.sin(t * 0.21 + ph), basket: o.basket });
  p.anchor(x, z, y - 2);
  const bunch = (sx, sy, sz, kx, ky, kz, m, s0) => {
    p.seg(sx, sy, sz, kx, ky, kz, 0.014, STRING);
    for (let k = 0; k < m; k++) {
      const a = k * 2.399 + ph, rr = 0.2 + 0.18 * ((k * 0.618) % 1), bob = 0.05 * Math.sin(t * 1.1 + k * 1.7 + ph);
      const bx = kx + Math.cos(a) * rr + 0.04 * Math.sin(t * 0.7 + k), by = ky + 0.45 + (k % 3) * 0.17 + bob, bz = kz + Math.sin(a) * rr;
      const s = s0 * (0.85 + 0.3 * ((k * 0.37 + v) % 1));
      p.seg(kx, ky, kz, bx, by - s * 1.1, bz, 0.01, STRING);
      p.add(BALL, bx, by, bz, s, s * 1.18, s, BALLOONS[(k + Math.floor(v * 8)) % BALLOONS.length], MATTE, 0, 0.06);
      p.add(BALL, bx, by - s * 1.18, bz, 0.035, 0.04, 0.035, BALLOONS[(k + Math.floor(v * 8)) % BALLOONS.length]);
    }
  };
  bunch(0, 0.9, 0.33, 0.05, 2.05, 0.5, n, 0.24);
  bunch(0, 0.62, -0.5, -0.05, 1.75, -0.78, n - 2, 0.2);
  // The pennant on its whip.
  p.seg(0, 0.4, -0.52, 0, 1.45, -0.66, 0.018, K.steel);
  for (let k = 0; k < 4; k++) {
    const z0 = -0.66 - k * 0.11, w = 0.06 * Math.sin(t * 6 - k * 0.9 + ph) * (k + 1) / 4;
    p.add(BOX, w, 1.4 - k * 0.012, z0 - 0.055, 0.012, 0.13 - k * 0.025, 0.12, k % 2 ? K.cream : K.red);
  }
  return p;
}

// ---- the flying teacup -------------------------------------------------------------
const CHINA = C("#f8f4ea"), WILLOW = C("#3f5f9a"), GILT = C("#c9a24a"), INSIDE = C("#ece4d2");
// A teacup the size of a rowing boat on its saucer, turning slowly as it drifts, two old friends sat inside with
// the tag of a giant teabag hung over the side and a spoon for a rudder. Steam lifts off it in the cool air.
export function flyingTeacup(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, ph = v * 13, puff = o.puff ?? K.smoke;
  p.frame(x, y, z, yaw, 1, ph).anchor(x, z, y - 2);
  p.push(0, 0, 0, 0, o.pitch ?? 0, o.roll ?? 0);
  p.add(CYL, 0, -0.16, 0, 3.4, 0.08, 3.4, CHINA);
  p.add(TORUS, 0, -0.07, 0, 3.36, 3.36, 0.7, CHINA, MATTE, 0, 0, 0, HALF);
  p.add(TORUS, 0, -0.06, 0, 2.75, 2.75, 0.35, GILT, MATTE, 0, 0, 0, HALF);
  p.push(0, 0, 0, o.spin ?? 0);
  p.add(BALL, 0, 0.42, 0, 1.08, 0.48, 1.08, CHINA);
  p.add(CYL, 0, 0.42, 0, 2.3, 0.62, 2.3, CHINA);
  p.add(CYL, 0, 0.66, 0, 2.33, 0.14, 2.33, WILLOW);
  p.add(CYL, 0, 0.84, 0, 2.32, 0.03, 2.32, GILT);
  p.add(TORUS, 0, 1.04, 0, 2.3, 2.3, 0.45, GILT, MATTE, 0, 0, 0, HALF);
  p.add(CYL, 0, 0.3, 0, 2.12, 0.02, 2.12, INSIDE);
  p.add(TORUS, 1.27, 0.62, 0, 0.78, 0.78, 0.9, CHINA);
  // Two friends, facing each other over the steam.
  if (o.crew) { p.push(-0.52, 0.3, 0, HALF); person(p, 0, 0, 0, 0, o.crew, { frame: false, pose: "tea", t }); p.pop(); }
  if (o.crew2) { p.push(0.52, 0.3, 0, -HALF); person(p, 0, 0, 0, 0, o.crew2, { frame: false, pose: "sit", t: t + 3 }); p.pop(); }
  // The teabag's tag hung over the rim on its string, swinging.
  const sw = 0.12 * Math.sin(t * 1.3 + ph);
  p.seg(-0.6, 0.5, 0.75, -0.82, 1.08, 0.82, 0.012, STRING);
  p.seg(-0.82, 1.08, 0.82, -1.3 + sw * 0.3, 0.55, 0.95 + sw, 0.012, STRING);
  p.add(BOX, -1.32 + sw * 0.3, 0.42, 0.97 + sw, 0.03, 0.28, 0.24, K.paper, MATTE, 0, 0, 0.3 + sw, 0, 0.12);
  p.add(BOX, -1.34 + sw * 0.3, 0.46, 0.97 + sw, 0.01, 0.06, 0.2, K.red, MATTE, 0, 0, 0.3 + sw, 0, 0.12);
  // The spoon, leant on the rim and trailing behind like an oar.
  p.seg(0.35, 0.35, -0.55, 1.35, 1.55, -1.45, 0.07, K.steel);
  p.add(BALL, 1.45, 1.66, -1.55, 0.2, 0.06, 0.3, K.steel, MATTE, 0, 0, 0.75, -0.8);
  p.pop();
  // Steam, a puff at a time.
  for (let k = 0; k < 4; k++) {
    const u = ((t * 0.32 + k / 4 + ph) % 1), r = 0.14 + 0.3 * u, a = 1 - sstep(0.6, 1, u);
    if (r * a > 0.04) p.add(BALL, 0.12 * Math.sin(t * 0.8 + k * 2), 1.25 + u * 1.9, 0.12 * Math.cos(t * 0.6 + k), r * a, r * a * 0.8, r * a, puff, PUFF);
  }
  p.pop();
  return p;
}

// ---- umbrella drifters -------------------------------------------------------------
// Wagasa over the glens (a few with the snake's-eye ring), and striped parasols over the Sands.
const WAGASA = ["#c8382e", "#2f4f7a", "#d9a441", "#5a7d4a", "#8a3b5e", "#c4622d", "#3f7f86"].map(C);
const PARASOL = [["#d8643a", "#f1e3c2"], ["#2f6f78", "#efe4cc"], ["#b5473a", "#e9c46a"], ["#6b4a8a", "#f1e3c2"]].map(s => s.map(C));
const RIB = C("#6e5038"), HANG = { hy: 0.66, hz: 0, lean: 0, feet: [0, 0, 0, 0, 0, 0], hands: [0, 0, 0, 0, 0, 0], knee: [0, 0.3, 1] };
const LAMP = C("#ffcf7a");
// Someone hanging from an open umbrella and going wherever the warm air takes them, legs swinging, turning slowly
// about. The canopy is the pivot; everything below it swings like a pendulum.
export function umbrellaDrifter(p, x, y, z, yaw, o = {}) {
  const t = o.t ?? 0, v = o.v ?? 0, ph = v * 29, sand = !!o.sand, night = o.night ?? 0;
  p.frame(x, y, z, yaw, 1, ph).anchor(x, z, y - 3);
  p.push(0, 0, 0, 0, 0.09 * Math.sin(t * 0.83 + ph) + (o.pitch ?? 0), 0.07 * Math.sin(t * 0.61 + ph * 1.3) + (o.roll ?? 0));
  // The canopy, from its top at the pivot: a shallow cone, its ring, the ribs beneath and the knob.
  const R = 1.05, H = 0.5, y0 = -0.42;
  if (sand) {
    const [a, b] = pick(PARASOL, v);
    // Banded from the rim in, each band a smaller cone of the same slope laid just over the last.
    [1, 0.78, 0.56, 0.32].forEach((k, n) => p.add(CONE, 0, y0 + H * (1 - k) + n * 0.012, 0, R * 2 * k, H * k, R * 2 * k, n % 2 ? b : a));
    for (let k = 0; k < 10; k++) p.add(BALL, Math.cos((k + 0.5) * PI / 5) * R, y0 - 0.05, Math.sin((k + 0.5) * PI / 5) * R, 0.07, 0.09, 0.07, b);
  } else {
    const col = pick(WAGASA, v), eye = v * 7 % 1 > 0.45;
    p.add(CONE, 0, y0, 0, R * 2, H, R * 2, col);
    if (eye) {
      const k1 = 0.64, k2 = 0.42;
      p.add(CONE, 0, y0 + H * (1 - k1) + 0.012, 0, R * 2 * k1, H * k1, R * 2 * k1, K.paper);
      p.add(CONE, 0, y0 + H * (1 - k2) + 0.024, 0, R * 2 * k2, H * k2, R * 2 * k2, col);
    }
    // The bamboo ribs show through the oiled paper as fine spokes, which is what makes it a wagasa from above.
    const spoke = shade(col, 0.62);
    for (let k = 0; k < 16; k++) {
      const a = k * PI / 8, cx = Math.cos(a), cz = Math.sin(a);
      p.seg(0, y0 - 0.32, 0, cx * R * 0.55, y0 + H * 0.45, cz * R * 0.55, 0.015, RIB);
      p.seg(0, y0 + H + 0.01, 0, cx * R * 0.97, y0 + 0.02, cz * R * 0.97, 0.022, spoke);
    }
    p.add(TORUS, 0, y0 - 0.005, 0, R * 2, R * 2, 0.18, shade(col, 0.6), MATTE, 0, 0, 0, HALF);
  }
  p.add(BALL, 0, y0 + H + 0.02, 0, 0.06, 0.08, 0.06, sand ? K.brass : K.ink);
  p.seg(0, y0 + H, 0, 0, y0 - 1.15, 0, 0.035, RIB);
  p.add(TORUS, 0.07, y0 - 1.17, 0, 0.16, 0.16, 0.3, RIB);
  // A paper lantern on a cord from the rim after dark.
  const lit = Math.min(1, night * 1.6);
  if (lit > 0.02) {
    p.seg(R * 0.9, y0, 0, R * 0.9, y0 - 0.7, 0, 0.01, STRING);
    p.add(BALL, R * 0.9, y0 - 0.85, 0, 0.12, 0.16, 0.12, LAMP, GLOW, 0, lit);
    p.glow(R * 0.9, y0 - 0.85, 0, 1.4, LAMP, lit);
  }
  // Below, the drifter: both hands on the shaft, the feet swinging out of time with each other.
  if (o.crew) {
    const s1 = Math.sin(t * 1.05 + ph), s2 = Math.sin(t * 0.93 + ph + 1.9), top = y0 - 0.95;
    const fy = top - (HANG.hy + 0.94);
    HANG.feet[0] = 0.1; HANG.feet[1] = 0.04 + 0.04 * Math.max(0, s1); HANG.feet[2] = 0.06 + 0.16 * s1;
    HANG.feet[3] = -0.1; HANG.feet[4] = 0.04 + 0.04 * Math.max(0, s2); HANG.feet[5] = 0.04 + 0.16 * s2;
    HANG.hands[0] = 0.05; HANG.hands[1] = HANG.hy + 0.94; HANG.hands[2] = 0.07;
    HANG.hands[3] = -0.05; HANG.hands[4] = HANG.hy + 0.85; HANG.hands[5] = 0.07;
    HANG.lean = -0.04 + 0.04 * s1;
    p.push(0, fy, -0.12);
    person(p, 0, 0, 0, 0, o.crew, { frame: false, rig: HANG, t, headYaw: 0.5 * Math.sin(t * 0.27 + ph), nod: -0.15 });
    p.pop();
  }
  p.pop();
  return p;
}

// ---- books -------------------------------------------------------------------------
const COVERS = ["#7a3b2e", "#2f4f6a", "#4c6b3a", "#b8913a", "#5b3a5e", "#8a5a2e", "#3a3a44", "#a8553e"].map(C);
const LEAVES = C("#f4eedc"), RIBBON = C("#b5473a");
// A book flying the way they do here: spine first, beating its covers like wings, pages riffling, ribbon behind.
export function flyingBook(p, x, y, z, yaw, o = {}) {
  const flap = o.flap ?? 0.6, col = o.col ?? COVERS[0], s = o.s ?? 1;
  p.frame(x, y, z, yaw, s, o.ph ?? 0).anchor(x, z, y - 2);
  p.push(0, 0, 0, 0, o.pitch ?? 0, o.roll ?? 0);
  p.add(BOX, 0, 0, 0, 0.07, 0.07, 0.44, col);
  for (const sx of [-1, 1]) {
    p.push(sx * 0.03, 0.01, 0, 0, 0, sx * flap);
    p.add(BOX, sx * 0.17, 0, 0, 0.34, 0.022, 0.44, col);
    p.add(BOX, sx * 0.15, 0.022, 0, 0.29, 0.03, 0.41, LEAVES);
    p.pop();
  }
  p.seg(0, 0.02, -0.2, 0.03 * Math.sin(flap * 3), -0.08, -0.5, 0.025, RIBBON);
  p.pop();
  return p;
}
export { COVERS };
