// The air over the haven: blossom petals and seeds riding the wind by day, fireflies over the grass after dusk.
// Neither is kept anywhere: both are worked out afresh each frame about wherever the eye is, so they cost nothing
// to remember and are always there to be seen.
import { MESH, MAT } from "./render.js";
import { vnoise, hash3, OFF, WATER_Y, rng } from "./land.js";
import { WIND } from "./life.js";
import { C } from "./models.js";

const BOX = 48, HALF = BOX / 2;
const PETALS = ["#f6b8cf", "#f9cfdd", "#fbf3f0", "#f2a7c6", "#fbf3f0", "#f3dd8a"].map(C);
const FIREFLY = [0.86, 1, 0.5];
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const wrap = (v, c) => c - HALF + ((((v - c + HALF) % BOX) + BOX) % BOX);

export class Air {
  // at(x, z) answers the ground there: its height, how far from water, how far from the sea.
  constructor(at) {
    this.at = at; this.cells = new Map();
    const r = rng(4242);
    this.petals = Array.from({ length: 90 }, () => ({
      x: r() * BOX, z: r() * BOX, f: r(), fall: 0.025 + r() * 0.035, drift: 0.55 + r() * 0.4, spin: (r() - 0.5) * 3,
      ph: r() * 6.28, size: 0.07 + r() * 0.05, col: PETALS[Math.floor(r() * PETALS.length)], gx: 1e9, gz: 1e9, gy: 0,
    }));
  }
  floor(x, z) {
    const g = this.at(x, z);
    return g ? (g.W < 0 ? Math.max(g.h, WATER_Y) : g.h) : 0;
  }
  draw(p, t, hour, night, cam, still) {
    const day = 1 - night;
    // Petals come in places, where the wind has passed through blossom; they rise again unseen once they've settled.
    if (!still && day > 0.05) for (const q of this.petals) {
      const x = wrap(q.x + WIND[0] * q.drift * t + Math.sin(t * 0.6 + q.ph) * 0.7, cam[0]);
      const z = wrap(q.z + WIND[1] * q.drift * t + Math.cos(t * 0.47 + q.ph) * 0.7, cam[1]);
      const m = ss(0.42, 0.62, vnoise(x * 0.025, z * 0.025, 910)), f = (q.f + t * q.fall) % 1, s = q.size * m * Math.sin(Math.PI * f) * day;
      if (s < 0.012) continue;
      if (Math.abs(x - q.gx) + Math.abs(z - q.gz) > 3) { q.gx = x; q.gz = z; q.gy = this.floor(x, z); }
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
        c = g && g.sea > 6 && vnoise(x0 * 0.04, z0 * 0.04, 913) > 0.18 ? [x0, z0] : null;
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
}
