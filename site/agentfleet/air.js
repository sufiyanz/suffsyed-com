// The air over the haven: blossom petals and butterflies by day, paper darts looping on the breeze, sky skiffs
// sailing their slow courses under the clouds, and fireflies over the grass after dusk. Over the Sands, carpets ride
// the warm air off the dunes, and from dusk the camps send up their lanterns. Higher still the agents have taken to
// the air in their own ways (see aloft.js): a cloud whale with a garden on its back, balloon bicycles, a flying
// teacup, wagasa riding the thermals and books let out to fly. None of it is kept anywhere:
// it is worked out afresh each frame about wherever the eye is, so it costs nothing to remember and is always there.
import { MESH, MAT } from "./render.js";
import { vnoise, hash3, OFF, WATER_Y, rng, stationById } from "./land.js";
import { WIND } from "./life.js";
import { C, butterfly, paperDart, skyBoat, flyingCarpet, skyLantern, lookOf } from "./models.js";
import { skyWhale, balloonBike, flyingTeacup, umbrellaDrifter, flyingBook, COVERS } from "./aloft.js";

const BOX = 48, HALF = BOX / 2;
const PETALS = ["#f6b8cf", "#f9cfdd", "#fbf3f0", "#f2a7c6", "#fbf3f0", "#f3dd8a"].map(C);
const FIREFLY = [0.86, 1, 0.5];
const WINGS = ["#f4c542", "#e8833a", "#5b8fd6", "#d9739c", "#f5ecd5", "#9b7fd1", "#c8553d", "#7cc0c8"].map(C);
const PENCIL = C("#6b625a");
const DARTS = ["#fbf8f0", "#e6eef8", "#f8e6ec", "#efe4cc", "#fbf8f0"].map(C);
const PAPER_LIGHT = ["#ffcf7a", "#ffb35c", "#ffd99a", "#ff9f6b", "#ffe3a8"].map(C);
const TURN = a => Math.atan2(Math.sin(a), Math.cos(a));
// Which way something is heading at time t along a course f(t) → [x, z], how fast its heading is swinging, and its speed.
function course(f, t, out) {
  const a = f(t - 0.15), b = f(t + 0.15), c = f(t + 0.45);
  const h0 = Math.atan2(b[0] - a[0], b[1] - a[1]), h1 = Math.atan2(c[0] - b[0], c[1] - b[1]);
  out[0] = h0; out[1] = TURN(h1 - h0) / 0.3; out[2] = Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3;
  return out;
}
const HEAD = [0, 0, 0];
const lim = (v, m) => Math.max(-m, Math.min(m, v));
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const wrap = (v, c) => c - HALF + ((((v - c + HALF) % BOX) + BOX) % BOX);

export class Air {
  // at(x, z) answers the ground there: its height, how far from water, how far from the sea.
  // folk are the wanderers, some of whom crew the sky skiffs.
  constructor(at, folk = []) {
    this.at = at; this.cells = new Map(); this.flies = new Map(); this.darts = new Map(); this.skiffs = new Map(); this.rugs = new Map(); this.wishes = new Map();
    this.pods = new Map(); this.rides = new Map(); this.cups = new Map(); this.brollies = new Map(); this.shelves = new Map();
    this.herd = [];
    const light = stationById("lighthouse");
    this.headland = { x: light.x - 13, z: light.z + 15, h: 1287881, ph: 0.6, y: null };
    // What flew in view last frame, for the debug hooks: [kind, x, y, z].
    this.seen = [];
    this.crews = folk.map(f => lookOf(f));
    const r = rng(4242);
    this.petals = Array.from({ length: 90 }, () => ({
      x: r() * BOX, z: r() * BOX, f: r(), fall: 0.025 + r() * 0.035, drift: 0.55 + r() * 0.4, spin: (r() - 0.5) * 3,
      ph: r() * 6.28, size: 0.07 + r() * 0.05, col: PETALS[Math.floor(r() * PETALS.length)], gx: 1e9, gz: 1e9, gy: 0, gs: 0,
    }));
  }
  floor(x, z) {
    const g = this.at(x, z);
    return g ? (g.W < 0 ? Math.max(g.h, WATER_Y) : g.h) : 0;
  }
  // Eases a flier's height toward a lift over the ground here and a little way ahead (along HEAD), so it rises before a
  // hill rather than into it.
  rise(c, x, z, ahead, lift, T, rate, still) {
    const hx = x + Math.sin(HEAD[0]) * ahead, hz = z + Math.cos(HEAD[0]) * ahead;
    const want = Math.max(this.floor(x, z), this.floor(hx, hz), WATER_Y) + lift;
    if (c.y === null || still) c.y = want;
    else c.y += (want - c.y) * Math.min(1, Math.max(0, T - (c.t ?? T)) * rate);
    c.t = T;
    return c.y;
  }
  crew(c, k) { return this.crews.length ? this.crews[(c.h >>> k) % this.crews.length] : null; }
  // A spot of open meadow in each lucky cell of a grid, found once and remembered; null where there's none.
  spot(map, i, j, S, seed, odds, ok) {
    const key = i * 131071 + j;
    let c = map.get(key);
    if (c === undefined) {
      const h = hash3(i + OFF, j + OFF, seed);
      c = null;
      if ((h & 1023) < odds * 1024) {
        const x = (i + 0.2 + (((h >>> 10) & 255) / 255) * 0.6) * S, z = (j + 0.2 + (((h >>> 18) & 255) / 255) * 0.6) * S, g = this.at(x, z);
        if (g && ok(g, x, z)) c = { x, z, h, ph: ((h >>> 4) & 1023) / 1023 * 6.28, y: null, t: null };
      }
      if (map.size > 3000) map.clear();
      map.set(key, c);
    }
    return c;
  }
  draw(p, t, hour, night, cam, still, details, close) {
    const day = 1 - night;
    this.seen.length = 0;
    // The close-up looks under passing sky traffic, but still catches petals and fireflies.
    if (!close) {
      this.wings(p, t, day, cam, still);
      this.paper(p, t, day, cam, still);
      this.sky(p, t, night, cam, still);
      this.carpets(p, t, night, cam, still);
      this.whales(p, t, night, cam, still, details);
      this.bikes(p, t, night, cam, still);
      this.teacups(p, t, night, cam, still);
      this.drifters(p, t, night, cam, still);
      this.books(p, t, day, cam, still);
      this.lanterns(p, t, hour, night, cam, still);
    }
    // Petals come in places, where the wind has passed through blossom; they rise again unseen once they've settled.
    if (!still && day > 0.05) for (const q of this.petals) {
      const x = wrap(q.x + WIND[0] * q.drift * t + Math.sin(t * 0.6 + q.ph) * 0.7, cam[0]);
      const z = wrap(q.z + WIND[1] * q.drift * t + Math.cos(t * 0.47 + q.ph) * 0.7, cam[1]);
      const m = ss(0.42, 0.62, vnoise(x * 0.025, z * 0.025, 910)), f = (q.f + t * q.fall) % 1, s = q.size * m * Math.sin(Math.PI * f) * day;
      if (s < 0.012) continue;
      if (Math.abs(x - q.gx) + Math.abs(z - q.gz) > 3) { q.gx = x; q.gz = z; q.gy = this.floor(x, z); q.gs = this.at(x, z)?.sand ?? 0; }
      if (q.gs > 0.5) continue;
      const y = q.gy + 0.15 + (1 - f) * 3.4 + 0.25 * Math.sin(t * 1.3 + q.ph);
      p.frame(x, y, z, 0, 1, 0);
      p.add(MESH.BLOOM, 0, 0, 0, s, s * 0.25, s * 0.6, q.col, MAT.PUFF, 0, 0, t * q.spin + q.ph, Math.sin(t * 2 + q.ph) * 1.2, Math.cos(t * 1.7 + q.ph) * 1.2);
    }
    // Hotaru: from late evening, over the grass and the water's edges, each wandering about its own spot and
    // blinking to its own slow time.
    const ff = Math.max(night, hour > 18.4 ? ss(18.4, 20, hour) : 0);
    if (ff < 0.02) return;
    if (this.cells.size > 4000) this.cells.clear();
    const S = 6, R = 5, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S);
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      const h = hash3(i + OFF, j + OFF, 912);
      if ((h & 255) > 200) continue;
      const key = i * 131071 + j;
      let c = this.cells.get(key);
      if (c === undefined) {
        const x0 = (i + ((h >>> 8) & 255) / 255) * S, z0 = (j + ((h >>> 16) & 255) / 255) * S, g = this.at(x0, z0);
        c = g && g.sea > 6 && (g.sand < 0.4 || g.W < 8) && vnoise(x0 * 0.04, z0 * 0.04, 913) > 0.18 ? [x0, z0] : null;
        this.cells.set(key, c);
      }
      if (!c) continue;
      // Looked up fresh: the land's grids may not have been laid when the spot was first found.
      const fy = this.floor(c[0], c[1]);
      // A little swarm to each spot, so they gather over the grass rather than dotting it evenly.
      for (let k = 0; k < 3; k++) {
        const ph = (h >>> 22) / 1023 * 6.28 + k * 2.1, sp = 0.7 + (h >>> 28) / 15 * 0.6 + k * 0.13, ox = (k - 1) * 1.4, oz = (k % 2) * 1.1 - 0.5;
        const x = c[0] + ox + (still ? 0 : Math.sin(t * 0.23 * sp + ph) * 1.3 + Math.sin(t * 0.61 + ph * 2) * 0.35);
        const z = c[1] + oz + (still ? 0 : Math.cos(t * 0.19 * sp + ph * 1.7) * 1.3 + Math.cos(t * 0.53 + ph) * 0.35);
        const y = fy + 1 + k * 0.3 + (still ? 0.3 : 0.5 * (0.5 + 0.5 * Math.sin(t * 0.4 * sp + ph * 3)));
        const blink = still ? 0.7 : 0.35 + 0.65 * Math.max(Math.sin(t * (0.9 + 0.5 * sp) + ph * 5), 0) ** 3;
        p.frame(x, y, z);
        p.glow(0, 0, 0, 0.95, FIREFLY, ff * blink);
      }
    }
  }
  // Butterflies by day over the flowery meadows, a pair now and then dancing about each other.
  wings(p, t, day, cam, still) {
    if (day < 0.3) return;
    const S = 7, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 0 : t;
    for (let j = cj - 7; j <= cj + 5; j++) for (let i = ci - 7; i <= ci + 7; i++) {
      const c = this.spot(this.flies, i, j, S, 914, 0.32, (g, x, z) => g.W > 2 && g.lane > 2.5 && g.sea > 8 && g.sand < 0.3 && vnoise(x * 0.03, z * 0.03, 917) > 0.4);
      if (!c) continue;
      if (c.y === null) c.y = this.floor(c.x, c.z);
      const pair = (c.h >>> 30) & 1, col = WINGS[(c.h >>> 26) % WINGS.length];
      for (let k = 0; k <= pair; k++) {
        const ph = c.ph + k * 0.9, sp = 0.8 + ((c.h >>> 14) & 15) / 40;
        const at = u => [
          c.x + 1.7 * Math.sin(0.5 * sp * u + ph) + 0.5 * Math.sin(2.1 * u + ph * 2) + k * 0.4 * Math.sin(3.1 * u),
          c.z + 1.3 * Math.cos(0.43 * sp * u + ph * 1.3) + 0.5 * Math.cos(1.9 * u + ph) + k * 0.4 * Math.cos(3.1 * u),
        ];
        const [x, z] = at(T), y = c.y + 0.75 + 0.35 * Math.sin(0.9 * T + ph) + 0.12 * Math.sin(5.3 * T + ph) + k * 0.15;
        course(at, T, HEAD);
        const glide = 0.5 + 0.5 * Math.sin(T * 0.7 + ph * 3), flap = still ? 0.9 : 0.35 + (0.25 + 0.65 * glide) * Math.sin(T * 17 + ph * 5);
        butterfly(p, x, y, z, HEAD[0], flap, col, 2.1);
        p.blob(x, c.y, z, 0.2, 0.16, HEAD[0], 0.1);
        if (k === 0) this.seen.push(["fly", x, y, z]);
      }
    }
  }
  // Paper darts someone let go of, looping wide and slow on the breeze, each with its faint shadow on the grass.
  paper(p, t, day, cam, still) {
    if (day < 0.15) return;
    const S = 52, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 0 : t;
    for (let j = cj - 2; j <= cj + 1; j++) for (let i = ci - 2; i <= ci + 2; i++) {
      const c = this.spot(this.darts, i, j, S, 915, 0.5, g => g.sea > 4);
      if (!c) continue;
      if (c.y === null) c.y = this.floor(c.x, c.z);
      const r = 5 + ((c.h >>> 12) & 15) / 4, dir = c.h & 2048 ? 1 : -1, w = (2.4 / r) * dir, ph = c.ph;
      const at = u => [
        c.x + r * Math.sin(w * u + ph) + 7 * Math.sin(0.043 * u + ph * 2),
        c.z + r * Math.cos(w * u + ph) * 0.8 + 6 * Math.cos(0.037 * u + ph),
      ];
      const [x, z] = at(T);
      if (Math.abs(x - cam[0]) > 60 || z - cam[1] < -70 || z - cam[1] > 40) continue;
      const fy = this.floor(x, z), lift = u => 4.4 + 1.2 * Math.sin(0.17 * u + ph) + 0.35 * Math.sin(0.9 * u + ph);
      const y = Math.max(c.y, fy) + lift(T), climb = (lift(T + 0.2) - lift(T - 0.2)) / 0.4;
      course(at, T, HEAD);
      const roll = -Math.max(-0.7, Math.min(0.7, HEAD[1] * 1.3)), pitch = -Math.atan2(climb, Math.max(HEAD[2], 0.5)) + 0.04 * Math.sin(T * 1.3 + ph);
      paperDart(p, x, y, z, HEAD[0], pitch, roll, DARTS[(c.h >>> 24) % DARTS.length], 1.05);
      this.seen.push(["dart", x, y, z]);
      // Its flight drawn behind it in pencil, a dashed loop as in a picture book, fading as it goes.
      if (!still) {
        const base = y - lift(T);
        p.frame(x, y, z, 0, 1, 0);
        for (let k = 0; k < 16; k++) {
          const u0 = T - 0.42 - k * 0.2, u1 = u0 - 0.1, a0 = at(u0), a1 = at(u1), fade = 1 - k / 16;
          p.seg(a0[0] - x, base + lift(u0) - y, a0[1] - z, a1[0] - x, base + lift(u1) - y, a1[1] - z, 0.012 + 0.03 * fade, PENCIL);
        }
      }
      p.blob(x, fy, z, 0.28, 0.4, HEAD[0], 0.16 * day);
    }
  }
  // Sky skiffs: a few lacquered boats sailing slow wandering courses under the clouds, each crewed by an agent,
  // a trail of cloud unspooling behind and lanterns lit at dusk. They keep a steady height over the land, rising
  // gently ahead of a hill.
  sky(p, t, night, cam, still) {
    const S = 120, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 0 : t, puff = PUFF_NOW, m = night * 0.65;
    for (let k = 0; k < 3; k++) puff[k] = PUFF_WHITE[k] + (PUFF_MOON[k] - PUFF_WHITE[k]) * m;
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const c = this.spot(this.skiffs, i, j, S, 916, i === 0 && j === 0 ? 1 : 0.7, g => g.sea > -40);
      if (!c) continue;
      const a = c.ph, b = ((c.h >>> 6) & 255) / 40, s = (c.h >>> 20) & 1 ? 1 : -1;
      const at = u => [
        c.x + 36 * Math.sin(0.029 * u + a) + 13 * Math.sin(0.071 * u + b),
        c.z + 28 * s * Math.sin(0.023 * u + b) + 11 * Math.cos(0.063 * u + a),
      ];
      const [x, z] = at(T);
      if (Math.abs(x - cam[0]) > 75 || z - cam[1] < -85 || z - cam[1] > 45) { c.y = null; continue; }
      course(at, T, HEAD);
      const hx = x + Math.sin(HEAD[0]) * 9, hz = z + Math.cos(HEAD[0]) * 9;
      const want = Math.max(this.floor(x, z), this.floor(hx, hz), WATER_Y) + 7.2;
      if (c.y === null || still) c.y = want;
      else c.y += (want - c.y) * Math.min(1, Math.max(0, T - (c.t ?? T)) * 0.35);
      c.t = T;
      const bob = 0.22 * Math.sin(0.55 * T + a) + 0.06 * Math.sin(1.7 * T + b), y = c.y + bob;
      const roll = -Math.max(-0.14, Math.min(0.14, HEAD[1] * 3)), pitch = 0.025 * Math.sin(0.55 * T + a + 1.2);
      const wind = Math.atan2(WIND[0], WIND[1]), sail = Math.max(-1, Math.min(1, TURN(wind + Math.PI - HEAD[0]) * 0.5));
      const crew = this.crews.length ? this.crews[(c.h >>> 3) % this.crews.length] : null;
      this.seen.push(["skiff", x, y, z]);
      skyBoat(p, x, y, z, HEAD[0], { t: T, v: ((c.h >>> 8) & 255) / 256, night, crew, sail, pitch, roll, puff });
      // Its wake: the cloud it rides sheds a puff every moment where it was, which billows out, drifts downwind and
      // thins away. Each puff keeps to its own spot along the course, so the trail lies still in the air behind it.
      const D = 0.55, n0 = Math.floor(T / D);
      for (let k = 0; k < 16; k++) {
        const n = n0 - k, age = T - n * D, u = age / (16 * D), [wx0, wz0] = at(n * D), q = hash3(n, c.h & 1023, 918);
        const r = 0.78 * Math.sin(Math.PI * Math.min(1, u ** 0.55)) * (0.75 + ((q & 255) / 255) * 0.5);
        if (r < 0.05) continue;
        const side = (((q >>> 8) & 255) / 255 - 0.5) * 0.9, wx = wx0 + Math.cos(HEAD[0]) * side + WIND[0] * age * 0.12;
        const wz = wz0 - Math.sin(HEAD[0]) * side + WIND[1] * age * 0.12, wy = c.y - 0.5 + age * 0.035;
        p.frame(wx, wy, wz, ((q >>> 16) & 255) / 40, 1, 0).anchor(wx, wz, wy - 2);
        p.add(MESH.BALL, 0, 0, 0, r * 1.25, r * 0.6, r, puff, MAT.PUFF);
        p.add(MESH.BALL, r * 0.7, r * 0.12, r * 0.3, r * 0.7, r * 0.45, r * 0.62, puff, MAT.PUFF);
      }
      p.blob(x, this.floor(x, z), z, 1.5, 2.8, HEAD[0], 0.13 * (1 - night * 0.6));
    }
  }
  // Flying carpets over the Sands: an agent apiece, drifting long lazy loops a few metres over the crests, lifting
  // ahead of a dune and banking into the turns.
  carpets(p, t, night, cam, still) {
    const S = 64, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 0 : t;
    for (let j = cj - 2; j <= cj + 1; j++) for (let i = ci - 2; i <= ci + 2; i++) {
      const c = this.spot(this.rugs, i, j, S, 919, 0.8, g => g.sand > 0.6);
      if (!c) continue;
      const a = c.ph, b = ((c.h >>> 6) & 255) / 40, s = (c.h >>> 21) & 1 ? 1 : -1;
      const at = u => [
        c.x + 22 * Math.sin(0.05 * u + a) + 8 * Math.sin(0.13 * u + b),
        c.z + 17 * s * Math.sin(0.041 * u + b) + 7 * Math.cos(0.11 * u + a),
      ];
      const [x, z] = at(T);
      if (Math.abs(x - cam[0]) > 65 || z - cam[1] < -75 || z - cam[1] > 40) { c.y = null; continue; }
      course(at, T, HEAD);
      const hx = x + Math.sin(HEAD[0]) * 6, hz = z + Math.cos(HEAD[0]) * 6;
      const want = Math.max(this.floor(x, z), this.floor(hx, hz)) + 4.2 + 0.8 * Math.sin(0.09 * T + b);
      if (c.y === null || still) c.y = want;
      else c.y += (want - c.y) * Math.min(1, Math.max(0, T - (c.t ?? T)) * 0.6);
      c.t = T;
      const y = c.y + 0.12 * Math.sin(0.9 * T + a), roll = -Math.max(-0.3, Math.min(0.3, HEAD[1] * 2.2));
      const crew = this.crews.length ? this.crews[(c.h >>> 5) % this.crews.length] : null;
      flyingCarpet(p, x, y, z, HEAD[0], { t: T, v: ((c.h >>> 9) & 255) / 256, night, crew, roll, pitch: 0.03 * Math.sin(0.7 * T + a) });
      this.seen.push(["carpet", x, y, z]);
      p.blob(x, this.floor(x, z), z, 1.1, 1.6, HEAD[0], 0.16 * (1 - night * 0.6));
    }
  }
  // Cloud whales: one in a long while, swimming great slow loops high over the green country among the clouds.
  // Both the rider and the picture need the same moving landing places, even between paints.
  swim(t, cam, still) {
    if (this.swamAt === t && this.swamStill === still) return this.herd;
    this.swamAt = t; this.swamStill = still;
    const S = 230, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 0 : t;
    this.herd.length = 0;
    const swim = (c, at) => {
      const [x, z] = at(T);
      if (Math.abs(x - cam[0]) > 95 || z - cam[1] < -110 || z - cam[1] > 60) { c.y = null; return; }
      course(at, T, HEAD);
      const y = this.rise(c, x, z, 16, 11.5, T, 0.1, still) + 0.45 * Math.sin(0.19 * T + c.ph);
      this.herd.push({ c, x, y, z, yaw: HEAD[0], roll: -lim(HEAD[1] * 5, 0.14), pitch: -0.05 * Math.cos(0.19 * T + c.ph) });
    };
    const h = this.headland;
    swim(h, u => [h.x + 10 * Math.sin(u * 0.055), h.z + 7 * Math.cos(u * 0.055)]);
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const c = this.spot(this.pods, i, j, S, 941, 0.8, g => g.sea > 12 && g.sand < 0.35);
      if (!c) continue;
      const a = c.ph, b = ((c.h >>> 6) & 255) / 40, s = (c.h >>> 20) & 1 ? 1 : -1;
      const at = u => [
        c.x + 58 * Math.sin(0.0105 * u + a) + 17 * Math.sin(0.027 * u + b),
        c.z + 44 * s * Math.sin(0.0085 * u + b) + 13 * Math.cos(0.023 * u + a),
      ];
      swim(c, at);
    }
    return this.herd;
  }
  whales(p, t, night, cam, still, details) {
    const T = still ? 0 : t;
    for (const { c, x, y, z, yaw, roll, pitch } of this.swim(t, cam, still)) {
      const crew = this.crew(c, 3), other = this.crew(c, 11);
      skyWhale(p, x, y, z, yaw, {
        t: T, v: ((c.h >>> 9) & 255) / 256, night, crew, crew2: other === crew ? null : other, puff: PUFF_NOW,
        roll, pitch, passenger: this.passenger === c, petals: details && !still,
      });
      this.seen.push(["whale", x, y, z]);
      p.blob(x, this.floor(x, z), z, 2.6, 7, yaw, 0.12 * (1 - night * 0.6));
    }
  }
  // Balloon bicycles, now and then two abreast, pedalling the air a few metres over the meadows.
  bikes(p, t, night, cam, still) {
    const S = 96, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 0 : t;
    for (let j = cj - 2; j <= cj + 1; j++) for (let i = ci - 2; i <= ci + 1; i++) {
      const c = this.spot(this.rides, i, j, S, 942, 0.6, g => g.sea > 6 && g.sand < 0.45);
      if (!c) continue;
      const a = c.ph, b = ((c.h >>> 6) & 255) / 40, s = (c.h >>> 21) & 1 ? 1 : -1;
      const at = u => [
        c.x + 26 * Math.sin(0.04 * u + a) + 9 * Math.sin(0.11 * u + b),
        c.z + 20 * s * Math.sin(0.033 * u + b) + 8 * Math.cos(0.09 * u + a),
      ];
      const [x0, z0] = at(T);
      if (Math.abs(x0 - cam[0]) > 70 || z0 - cam[1] < -80 || z0 - cam[1] > 42) { c.y = null; continue; }
      course(at, T, HEAD);
      const y0 = this.rise(c, x0, z0, 5, 5.6, T, 0.35, still), pair = (c.h >>> 29) & 1, h = HEAD[0], lean = -lim(HEAD[1] * 1.5, 0.25);
      for (let k = 0; k <= pair; k++) {
        const x = x0 + Math.cos(h) * 1.3 * k - Math.sin(h) * 0.5 * k, z = z0 - Math.sin(h) * 1.3 * k - Math.cos(h) * 0.5 * k;
        const y = y0 + 0.25 * Math.sin(0.5 * T + a + k * 1.9) + k * 0.4;
        balloonBike(p, x, y, z, h, { t: T + k * 1.7, v: ((c.h >>> (8 + k * 5)) & 255) / 256, rider: this.crew(c, 4 + k * 7), lean, basket: !k && (c.h & 64) > 0 });
        p.blob(x, this.floor(x, z), z, 0.5, 0.9, h, 0.14 * (1 - night * 0.6));
        if (!k) this.seen.push(["balloons", x, y, z]);
      }
    }
  }
  // A flying teacup or two, turning slowly on their saucers as they drift.
  teacups(p, t, night, cam, still) {
    const S = 128, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 0 : t;
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const c = this.spot(this.cups, i, j, S, 943, 0.6, g => g.sea > 6);
      if (!c) continue;
      const a = c.ph, b = ((c.h >>> 6) & 255) / 40, s = (c.h >>> 22) & 1 ? 1 : -1;
      const at = u => [
        c.x + 24 * Math.sin(0.03 * u + a) + 7 * Math.sin(0.08 * u + b),
        c.z + 18 * s * Math.sin(0.025 * u + b) + 6 * Math.cos(0.07 * u + a),
      ];
      const [x, z] = at(T);
      if (Math.abs(x - cam[0]) > 70 || z - cam[1] < -80 || z - cam[1] > 42) { c.y = null; continue; }
      course(at, T, HEAD);
      const y = this.rise(c, x, z, 6, 6.2, T, 0.3, still) + 0.3 * Math.sin(0.4 * T + a);
      const crew = this.crew(c, 5), other = this.crew(c, 13), dir = (c.h >>> 23) & 1 ? 1 : -1;
      flyingTeacup(p, x, y, z, 0, {
        t: T, v: ((c.h >>> 9) & 255) / 256, crew, crew2: other === crew ? null : other, spin: dir * T * 0.16 + a, puff: PUFF_NOW,
        roll: 0.04 * Math.sin(0.5 * T + a), pitch: 0.04 * Math.cos(0.43 * T + b),
      });
      this.seen.push(["teacup", x, y, z]);
      p.blob(x, this.floor(x, z), z, 1.6, 1.6, 0, 0.13 * (1 - night * 0.6));
    }
  }
  // Umbrella drifters, alone or a few together, hanging from wagasa (parasols over the Sands) and riding the warm air
  // up and down, turning slowly; they never seem to come down.
  drifters(p, t, night, cam, still) {
    const S = 74, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 0 : t;
    for (let j = cj - 2; j <= cj + 1; j++) for (let i = ci - 2; i <= ci + 2; i++) {
      const c = this.spot(this.brollies, i, j, S, 944, 0.55, g => g.sea > 4);
      if (!c) continue;
      if (c.sand === undefined) c.sand = (this.at(c.x, c.z)?.sand ?? 0) > 0.55;
      const a = c.ph, b = ((c.h >>> 6) & 255) / 40, s = (c.h >>> 21) & 1 ? 1 : -1, n = 1 + ((c.h >>> 27) % 3), turn = (c.h >>> 24) & 1 ? 1 : -1;
      const at = u => [
        c.x + 30 * Math.sin(0.021 * u + a) + 8 * Math.sin(0.07 * u + b),
        c.z + 24 * s * Math.sin(0.017 * u + b) + 7 * Math.cos(0.06 * u + a),
      ];
      const [x0, z0] = at(T);
      if (Math.abs(x0 - cam[0]) > 70 || z0 - cam[1] < -82 || z0 - cam[1] > 44) { c.y = null; continue; }
      course(at, T, HEAD);
      const base = this.rise(c, x0, z0, 6, 9.2, T, 0.25, still);
      for (let k = 0; k < n; k++) {
        const [x1, z1] = k ? at(T - k * 2.4) : [x0, z0], side = k ? (k % 2 ? 1.7 : -1.7) : 0;
        const x = x1 + Math.cos(HEAD[0]) * side, z = z1 - Math.sin(HEAD[0]) * side;
        const y = base + 2.2 * Math.sin(0.05 * T + a + k * 1.3) + 0.25 * Math.sin(0.4 * T + k) + k * 0.6;
        umbrellaDrifter(p, x, y, z, turn * T * 0.12 + a + k * 2.1, {
          t: T + k * 2.3, v: ((c.h >>> (7 + k * 4)) & 255) / 256, sand: c.sand, night, crew: this.crew(c, 2 + k * 6), roll: -lim(HEAD[1] * 0.8, 0.1),
        });
        p.blob(x, this.floor(x, z), z, 0.9, 0.9, 0, 0.1 * (1 - night * 0.6));
        if (!k) this.seen.push(["drifter", x, y, z]);
      }
    }
  }
  // Books let out for the afternoon: a loose flock of them, spines first, beating their covers like wings, swooping
  // after one another over the meadows and gliding now and then with their pages open to the sun.
  books(p, t, day, cam, still) {
    if (day < 0.2) return;
    const S = 84, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 0 : t;
    for (let j = cj - 2; j <= cj + 1; j++) for (let i = ci - 2; i <= ci + 2; i++) {
      const c = this.spot(this.shelves, i, j, S, 945, 0.5, g => g.sea > 6 && g.sand < 0.5);
      if (!c) continue;
      const a = c.ph, b = ((c.h >>> 6) & 255) / 40, s = (c.h >>> 21) & 1 ? 1 : -1, n = 6 + ((c.h >>> 25) % 5);
      const at = u => [
        c.x + 18 * Math.sin(0.06 * u + a) + 6 * Math.sin(0.15 * u + b),
        c.z + 14 * s * Math.sin(0.05 * u + b) + 5 * Math.cos(0.13 * u + a),
      ];
      const [lx, lz] = at(T);
      if (Math.abs(lx - cam[0]) > 65 || lz - cam[1] < -76 || lz - cam[1] > 40) { c.y = null; continue; }
      course(at, T, HEAD);
      const base = this.rise(c, lx, lz, 5, 4.6, T, 0.4, still);
      for (let k = 0; k < n; k++) {
        const u = T - k * 0.34 - ((c.h >>> k) & 3) * 0.05, [x1, z1] = at(u);
        course(at, u, HEAD);
        const side = (((k * 0.618 + a) % 1) - 0.5) * 2.4, x = x1 + Math.cos(HEAD[0]) * side, z = z1 - Math.sin(HEAD[0]) * side;
        const y = base + 0.5 * Math.sin(0.7 * u + k) + (k % 3) * 0.3, climb = 0.35 * Math.cos(0.7 * u + k);
        const beat = 0.5 + 0.5 * Math.sin(0.4 * T + k * 0.9 + a), flap = still ? 0.5 : 0.25 + (0.15 + 0.5 * beat) * (0.5 + 0.5 * Math.sin(T * 7.5 + k * 1.3 + a));
        flyingBook(p, x, y, z, HEAD[0], {
          flap, col: COVERS[((c.h >>> 3) + k * 3) % COVERS.length], s: 1.5, ph: a + k,
          pitch: -Math.atan2(climb, Math.max(HEAD[2], 0.5)), roll: -lim(HEAD[1] * 1.2, 0.5),
        });
        p.blob(x, this.floor(x, z), z, 0.3, 0.4, HEAD[0], 0.08 * day);
        if (!k) this.seen.push(["books", x, y, z]);
      }
    }
  }
  // Sky lanterns: from dusk the camps let them go a few at a time, each rising slow and swaying downwind until it is a
  // spark among the stars, and another is lit below.
  lanterns(p, t, hour, night, cam, still) {
    const on = Math.max(night, hour > 17.6 ? ss(17.6, 19.2, hour) : 0);
    if (on < 0.03) return;
    const S = 36, ci = Math.floor(cam[0] / S), cj = Math.floor(cam[1] / S), T = still ? 30 : t, LIFE = 70;
    for (let j = cj - 3; j <= cj + 2; j++) for (let i = ci - 3; i <= ci + 3; i++) {
      const c = this.spot(this.wishes, i, j, S, 921, 0.55, g => g.sand > 0.55);
      if (!c) continue;
      if (Math.abs(c.x - cam[0]) > 80 || c.z - cam[1] < -95 || c.z - cam[1] > 50) continue;
      if (c.y === null) c.y = this.floor(c.x, c.z);
      for (let k = 0; k < 5; k++) {
        const q = hash3(k, c.h & 4095, 922), age = (T + c.ph * 11 + k * (LIFE / 5) + ((q & 255) / 255) * 6) % LIFE, u = age / LIFE;
        const rise = age * (0.32 + ((q >>> 8) & 63) / 400), sway = 0.6 * Math.sin(age * 0.35 + k), dx = (q >>> 14 & 7) - 3.5, dz = (q >>> 17 & 7) - 3.5;
        const x = c.x + dx + WIND[0] * age * 0.06 + sway, z = c.z + dz + WIND[1] * age * 0.06 + 0.5 * Math.cos(age * 0.3 + k);
        const fade = ss(0, 0.05, u) * (1 - ss(0.75, 1, u)), flick = 0.85 + 0.15 * Math.sin(T * 7 + k * 3.1 + c.ph);
        if (fade < 0.02) continue;
        skyLantern(p, x, c.y + 1.2 + rise, z, 1.15 * (0.6 + 0.4 * fade), on * fade * flick, PAPER_LIGHT[(q >>> 20) % PAPER_LIGHT.length]);
        if (k === 0) this.seen.push(["lantern", x, c.y + 1.2 + rise, z]);
      }
    }
  }
}
// Cloud by day, and by night the dim blue of cloud under a moon.
const PUFF_WHITE = C("#f6f4ef"), PUFF_MOON = C("#7d8299"), PUFF_NOW = [0, 0, 0];
