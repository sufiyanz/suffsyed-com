// Errands: what the agents make for one another, on its way between the houses by bicycle. Each piece goes wrapped in
// a furoshiki that picks up a cord in each house's colour as it goes. The ones they're proudest of stop at Suff's study
// and wait in the tray for his say-so (the visitor's, here) before they go on; small favours, like Monday's coffee,
// never come there.
// Every courier runs a little script, written as a generator that advances one frame at a time.
import { MESH, MAT } from "./render.js";
import { STUDY, STATIONS, stationById, crossing, vCentre, hCentre, LANE, LANE_HALF, laneDist, toLocal, outlineDist, rng } from "./land.js";
import { Parts, person, bike, parcel, studyLayout, stationLayout, walkStride, C } from "./models.js";

const { BALL, BOX, CYL } = MESH;
const PI = Math.PI, TAU = PI * 2, HALF = PI / 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const wrap = a => a - TAU * Math.round(a / TAU);
const ease = k => k * k * (3 - 2 * k);
const lower = s => s.replace(/^The /, "the ");
const KEY = "fleet-sayso";
// How many pieces of work the study has room for at once: one courier on the porch and one on the bench.
const SEATS = 2;
// Whether an hour of the day falls in a span that may run on past midnight, like [21, 6].
const open = (h, span) => !span || (span[0] <= span[1] ? h >= span[0] && h < span[1] : h >= span[0] || h < span[1]);

const WARM = C("#ffcf7a"), RED = C("#a8322c"), OAK = C("#6e4c30"), BOARD = C("#8a6340"), SLATE = C("#4f5862"), RIM = C("#f4efe2");
const CREAM = C("#f1e8d4"), IRON = C("#2f3236"), GLASS = C("#59605a"), BRASS = C("#b8913f");
// Where a shelf post's lantern hangs, out on its bracket (across, along; the side is the post's own).
const LANTERN = [0.46, -0.06];
const FACES = [["#e8b48f", "#4a3426"], ["#8d5a3b", "#1f1813"], ["#f0c8a8", "#b8863b"], ["#c58c64", "#2b211b"]];
const postie = k => ({
  jumper: C("#b5332e"), trousers: C("#2a3350"), hair: C(FACES[k % 4][1]), skin: C(FACES[k % 4][0]), hatCol: C("#2a3350"), hat: "cap",
  shoe: C("#2b2420"), satchel: C("#7a5a3a"), knit: false, phase: 1.7 + k * 2.3,
});
// A house's band: its pale paper colour, deepened until it reads on brown paper.
const band = hex => C(hex).map(v => clamp(1 - (1 - v) * 4, 0.06, 0.9));

export const dayKey = () => {
  const d = new Date(), z = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};
function readSigned() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; }
}

// ---- where things stand at a house: a parcel shelf by the gate, and the bike parked out on the flags -------------
const outside = (st, x, z) => {
  if (laneDist(x, z) < LANE_HALF + 0.6) return false;
  if (st.outline) return outlineDist(st, ...toLocal(st, x, z)) > 0.7;
  return Math.hypot(x - st.x, z - st.z) > stationLayout(st).gateR + 0.7;
};
function shelfOf(st) {
  if (st.shelf) return st.shelf;
  const L = stationLayout(st), a = L.gateA, ux = Math.sin(a), uz = Math.cos(a), vx = Math.cos(a), vz = -Math.sin(a), [gx, gz] = L.gate;
  const ex = gx + ux * 2.4, ez = gz + uz * 2.4;
  // The shelf post stands to one side of the flags, a step out from the gate, clear of the yard's edge.
  let px = gx + ux - vx * 1.1, pz = gz + uz - vz * 1.1;
  for (const [o, s] of [[1, 1.1], [1.4, 1.1], [1.8, 1.2], [1, 1.4], [2.2, 1.3]]) {
    const x = gx + ux * o - vx * s, z = gz + uz * o - vz * s;
    if (outside(st, x, z) && outside(st, x + vx * 0.55, z + vz * 0.55)) { px = x; pz = z; break; }
  }
  return (st.shelf = {
    park: [ex, ez, a + PI], post: [px, pz, a + HALF], stand: [px + vx * 0.55, pz + vz * 0.55, a - HALF], spot: [px + vx * 0.02, pz + vz * 0.02],
    junction: st.junction,
  });
}
const lanesOf = st => [Math.round(st.junction[0] / LANE), Math.round(st.junction[1] / LANE)];

// ---- routes: along the lanes, keeping left, with a speed that eases into bends and to a stop ---------------------
function chaikin(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1], [x1, z1] = pts[i];
    out.push([0.75 * x0 + 0.25 * x1, 0.75 * z0 + 0.25 * z1], [0.25 * x0 + 0.75 * x1, 0.25 * z0 + 0.75 * z1]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function measure(xs, zs) {
  const S = [0];
  for (let i = 1; i < xs.length; i++) S.push(S[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]));
  return S;
}
class Route {
  constructor(raw) {
    const q = [raw[0]];
    for (let i = 1; i < raw.length; i++) {
      const [x0, z0] = q[q.length - 1], [x1, z1] = raw[i], d = Math.hypot(x1 - x0, z1 - z0);
      if (d < 0.05) continue;
      const n = Math.ceil(d / 2);
      for (let k = 1; k <= n; k++) q.push([x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);
    }
    const r = chaikin(chaikin(q)), n = r.length;
    let xs = r.map(p => p[0]), zs = r.map(p => p[1]);
    // Keep to the left of the lane, easing out from the start and back in to the end.
    const S0 = measure(xs, zs), L0 = S0[n - 1], ox = [], oz = [];
    for (let i = 0; i < n; i++) {
      const a = r[Math.max(i - 1, 0)], b = r[Math.min(i + 1, n - 1)], fx = b[0] - a[0], fz = b[1] - a[1], l = Math.hypot(fx, fz) || 1;
      const w = 0.45 * ease(clamp(Math.min(S0[i], L0 - S0[i]) / 4, 0, 1));
      ox.push(xs[i] - (fz / l) * w); oz.push(zs[i] + (fx / l) * w);
    }
    xs = ox; zs = oz;
    const S = measure(xs, zs), H = [], V = new Array(n).fill(6);
    for (let i = 0; i < n - 1; i++) H.push(Math.atan2(xs[i + 1] - xs[i], zs[i + 1] - zs[i]));
    H.push(H[n - 2] ?? 0);
    const K = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) K[i] = Math.abs(wrap(H[i] - H[i - 1])) / Math.max(0.5 * (S[i + 1] - S[i - 1]), 0.05);
    for (let i = 1; i < n - 1; i++) {
      let k = 0;
      for (let j = Math.max(i - 3, 1); j <= Math.min(i + 3, n - 2); j++) k = Math.max(k, K[j]);
      V[i] = clamp(Math.sqrt(1.3 / Math.max(k, 1e-4)), 1.6, 6);
    }
    V[n - 1] = 0;
    for (let i = n - 2; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 3 * (S[i + 1] - S[i])));
    Object.assign(this, { xs, zs, S, H, V, n, len: S[n - 1], i: 0 });
  }
  seek(s) {
    const S = this.S;
    let i = clamp(this.i, 0, this.n - 2);
    while (i < this.n - 2 && S[i + 1] < s) i++;
    while (i > 0 && S[i] > s) i--;
    this.i = i;
    return i;
  }
  // [x, z, heading] at distance s along.
  at(s, out = [0, 0, 0]) {
    s = clamp(s, 0, this.len);
    const i = this.seek(s), d = this.S[i + 1] - this.S[i], k = d > 1e-6 ? (s - this.S[i]) / d : 0;
    out[0] = this.xs[i] + (this.xs[i + 1] - this.xs[i]) * k;
    out[1] = this.zs[i] + (this.zs[i + 1] - this.zs[i]) * k;
    out[2] = this.H[i];
    return out;
  }
  speed(s) {
    const i = this.seek(clamp(s, 0, this.len)), d = this.S[i + 1] - this.S[i], k = d > 1e-6 ? clamp((s - this.S[i]) / d, 0, 1) : 0;
    return this.V[i] + (this.V[i + 1] - this.V[i]) * k;
  }
  // The nearest point to (x, z) between s0 and s1 along: [distance along, how far to the side of it].
  near(x, z, s0, s1, out = [0, 0]) {
    let best = Infinity;
    out[0] = -1; out[1] = 0;
    for (let i = this.seek(s0); i < this.n - 1 && this.S[i] <= s1; i++) {
      const ax = this.xs[i], az = this.zs[i], ex = this.xs[i + 1] - ax, ez = this.zs[i + 1] - az, l2 = ex * ex + ez * ez;
      if (l2 < 1e-9) continue;
      const k = clamp(((x - ax) * ex + (z - az) * ez) / l2, 0, 1), px = ax + ex * k, pz = az + ez * k, d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < best) { best = d; const l = Math.sqrt(l2); out[0] = this.S[i] + k * l; out[1] = ((x - px) * ez - (z - pz) * ex) / l; }
    }
    return out;
  }
  project(x, z) {
    let best = Infinity, s = 0;
    for (let i = 0; i < this.n; i++) {
      const d = (this.xs[i] - x) ** 2 + (this.zs[i] - z) ** 2;
      if (d < best) { best = d; s = this.S[i]; }
    }
    return s;
  }
}
// The lanes from one crossroads to another: across on the east-west lane, then along the north-south one.
function lanes([i0, j0], [i1, j1]) {
  const A = crossing(i0, j0), M = crossing(i1, j0), B = crossing(i1, j1), pts = [A];
  if (i0 !== i1) {
    const n = Math.ceil(Math.abs(M[0] - A[0]) / 2);
    for (let k = 1; k <= n; k++) { const x = A[0] + ((M[0] - A[0]) * k) / n; pts.push([x, hCentre(j0, x)]); }
  }
  if (j0 !== j1) {
    const n = Math.ceil(Math.abs(B[1] - M[1]) / 2);
    for (let k = 1; k <= n; k++) { const z = M[1] + ((B[1] - M[1]) * k) / n; pts.push([vCentre(i1, z), z]); }
  }
  return pts;
}
const near = (pts, [x, z]) => {
  let best = Infinity, at = -1;
  pts.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < best) { best = d; at = i; } });
  return [at, best];
};
// The way from a house's gate to the study's door by the lanes, smoothed: the thread the map draws at dusk.
export function wayToStudy(st) {
  const L = studyLayout(STUDY);
  let mid = lanes(lanesOf(st), lanesOf(STUDY));
  // As a courier's leg does: leave the lane where the study's path meets it, short of the crossroads.
  const [m, d] = near(mid, L.gate);
  if (m >= 0 && m < mid.length - 1 && d < 3) mid = mid.slice(0, m + 1);
  return chaikin(chaikin([[st.x, st.z], shelfOf(st).park.slice(0, 2), st.junction, ...mid.slice(1), L.gate, ...[...L.path].reverse(), [STUDY.x, STUDY.z]]));
}

export class Errands {
  constructor(world, data = {}, { fresh = false } = {}) {
    this.w = world; this.fresh = fresh; this.intro = data.intro ?? "";
    this.signed = fresh ? {} : readSigned();
    this.today = dayKey();
    this.chains = []; this.couriers = []; this.bursts = []; this.trayIn = []; this.trayOut = [];
    this.t = 0; this.along = null; this.alongRoute = null; this.hold = 0; this.on = null;
    this.scratch = new Parts(1); this.v3 = [0, 0, 0]; this.r3 = [0, 0, 0];
    this.parkSlots = [null, null]; this.porch = null; this.bench = null; this.seats = new Set(); this.clock = 2;
    // What the day's rounds leave behind at each house: the morning's letters on the shelves, the evening's lanterns lit.
    this.marks = { letters: new Map(), lamps: new Map() };
    // The shelf's hood would hide a letter or a lantern from the eye up above, so each post wears them on the side it
    // shows the eye: the lantern on a bracket out past the hood, the letter clipped to the board's nearer edge.
    this.posts = STATIONS.map(st => {
      const shelf = shelfOf(st), [x, z, yaw] = shelf.post, side = Math.sin(yaw) <= 0 ? 1 : -1, face = Math.cos(yaw) >= 0 ? 1 : -1;
      const lx = side * LANTERN[0], lz = LANTERN[1];
      return {
        st, shelf, side, face, col: band(world.houses.get(st.id)?.paper ?? "#e9dcc1"),
        lamp: [x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, z - Math.sin(yaw) * lx + Math.cos(yaw) * lz, 4.5, 0],
      };
    });
    this.lamps = this.posts.map(p => p.lamp);
    this.hourNow = this.hour();
    (data.chains ?? []).forEach((d, k) => this.add(d, k));
  }
  hour() { try { return this.w.hour(); } catch { return 12; } }
  add(d, k) {
    const w = this.w, stops = [], kind = d.kind === "routine" || d.kind === "round" ? d.kind : "sayso";
    if (kind === "round") stops.push(...this.round(d.from));
    else for (const s of d.stops ?? []) {
      if (s.study) { stops.push({ study: true, st: STUDY, name: "your study", place: "your study" }); continue; }
      const a = w.who(s.agent), st = a && stationById(a.station);
      if (!st) return;
      stops.push({ agent: s.agent, name: a.name, house: a.house, place: a.house.place ?? a.house.name, st, makes: s.makes ?? "", col: band(a.house.paper ?? "#e9dcc1") });
    }
    const study = stops.findIndex(s => s.study), letters = kind === "round" && d.does !== "lamps";
    const ch = {
      id: d.id, title: d.title ?? "", kind, stops, study, end: d.end ?? null, courierName: d.courier ?? "the post",
      does: kind === "round" ? (letters ? "letters" : "lamps") : null, hours: d.hours ?? null, shows: d.shows ?? d.hours ?? null, when: d.when ?? "", done: d.done ?? "",
      boot: d.boot ?? { leg: 1, at: 0 }, courier: null,
      bands: [], revised: 0, verdict: null, state: "road", status: "", at: 0, passed: 0, work: null, R: rng(9100 + k * 31),
      parcel: { at: "gone", x: 0, y: 0, z: 0, yaw: 0, from: null, to: null, k: 0, arc: 0, look: { bands: null, signed: false, sack: kind === "routine", cloth: k } },
    };
    ch.parcel.look.bands = ch.bands;
    // The morning post is a bundle of letters in cream paper rather than a parcel.
    if (letters) Object.assign(ch.parcel.look, { w: 0.24, h: 0.07, d: 0.17, wrap: CREAM, label: true });
    this.chains.push(ch);
    if (kind === "sayso" && (study < 0 || this.signed[ch.id] === this.today)) {
      ch.state = "done"; ch.parcel.look.signed = true; ch.passed = stops.length;
      for (const s of stops) if (!s.study) ch.bands.push(s.col);
      ch.status = study < 0 ? "" : `Signed today and given to ${stops[stops.length - 1].name}`;
      return;
    }
    const h = this.hourNow;
    if (kind === "round") {
      if (open(h, ch.hours)) this.launch(ch, "round");
      else if (open(h, ch.shows)) this.finish(ch);
      else this.later(ch);
      return;
    }
    if (!open(h, ch.hours)) { this.later(ch); return; }
    this.launch(ch, ch.boot);
  }
  // A round goes to every house, each time to the nearest one it hasn't been to yet.
  round(from) {
    const left = STATIONS.slice(), out = [];
    let at = left.find(st => st.id === from) ?? left[0];
    while (at) {
      left.splice(left.indexOf(at), 1);
      const h = this.w.houses.get(at.id) ?? {}, place = h.place ?? h.name ?? at.id;
      out.push({ name: place, house: h, place, st: at, makes: "", col: band(h.paper ?? "#e9dcc1") });
      let next = null, best = Infinity;
      for (const st of left) {
        const d = Math.hypot(st.junction[0] - at.junction[0], st.junction[1] - at.junction[1]);
        if (d < best) { best = d; next = st; }
      }
      at = next;
    }
    return out;
  }
  // Not this work's hour yet: it waits for its time of day.
  later(ch) {
    if (ch.kind === "round") this.marks[ch.does].clear();
    ch.state = "later"; ch.status = ch.when ? `Goes out ${ch.when}` : "Not out yet";
  }
  // A round already gone by today: everything it leaves is there.
  finish(ch) {
    for (const s of ch.stops) this.marks[ch.does].set(s.st.id, -Infinity);
    ch.state = "done"; ch.passed = ch.stops.length; ch.status = ch.done;
  }
  launch(ch, boot) {
    Object.assign(ch, { bands: ch.kind === "sayso" ? [] : ch.bands, at: 0, passed: 0, verdict: null, work: null });
    ch.parcel.look.bands = ch.bands;
    ch.parcel.at = "gone";
    const c = {
      id: `errand-${ch.id}`, chain: ch, name: ch.courierName, look: postie(this.couriers.length), x: 0, y: 0, z: 0, yaw: 0, mode: "ride",
      bike: { x: 0, y: 0, z: 0, yaw: 0, wheel: 0, crank: 0, lean: 0 }, s: 0, v: 0, route: null, dodge: 0, gait: 0, amp: 0, moving: false,
      carry: null, hold: 1, gone: false, dt: 0, t: 0, head: 0,
    };
    ch.courier = c;
    this.couriers = this.couriers.filter(x => x.chain !== ch);
    this.couriers.push(c);
    c.task = this.life(c, boot);
  }

  // ---- the courier's day ------------------------------------------------------------------------------------------
  *life(c, boot) {
    const ch = c.chain, n = ch.stops.length;
    if (ch.kind === "routine") return yield* this.routine(c, boot);
    if (ch.kind === "round") return yield* this.rounds(c);
    let k;
    if (boot === "fresh") {
      // Its hour has come: the first house puts the work out on its shelf and the courier collects it.
      this.parkAt(c, shelfOf(ch.stops[0].st).park);
      yield* this.house(c, 0, "collect");
      ch.bands.push(ch.stops[0].col); ch.passed = 1;
      k = 0;
    } else if (boot === "waiting" && ch.study > 0) {
      k = ch.study;
      for (let i = 0; i < k; i++) ch.bands.push(ch.stops[i].col);
      this.seats.add(c);
      this.bootStudy(c);
      yield* this.atStudy(c, k, true);
    } else {
      k = clamp(boot.leg ?? 1, 1, n - 1);
      for (let i = 0; i < k; i++) if (!ch.stops[i].study) ch.bands.push(ch.stops[i].col);
      if (k > ch.study && ch.study >= 0) ch.parcel.look.signed = true;
      ch.parcel.at = "basket"; ch.passed = k;
      if (ch.stops[k].study) this.seats.add(c);
      const route = this.leg(c, k - 1, k);
      this.onRoad(c, k);
      yield* this.ride(c, route, (boot.at ?? 0) * route.len, true);
      yield* this.arrive(c, k);
    }
    for (k++; k < n; k++) {
      yield* this.go(c, k - 1, k);
      yield* this.arrive(c, k);
    }
    yield* this.away(c, n - 1);
  }
  *routine(c, boot) {
    const ch = c.chain;
    let k = clamp(boot.leg ?? 1, 0, 1);
    if (boot.leg) {
      ch.parcel.at = "basket";
      const route = this.leg(c, 0, 1);
      this.onRoad(c, 1);
      yield* this.ride(c, route, (boot.at ?? 0) * route.len, true);
    } else {
      const S = shelfOf(ch.stops[0].st);
      this.parkAt(c, S.park);
    }
    for (;;) {
      if (k === 1) {
        yield* this.house(c, 1, "leave");
        this.set(ch, "road", `Heading back to ${lower(ch.stops[0].place)}`);
        yield* this.go(c, 1, 0, true);
        k = 0;
      } else {
        yield* this.house(c, 0, "collect");
        yield* this.go(c, 0, 1);
        k = 1;
      }
    }
  }
  // The day's rounds: every house in turn, a letter left on each shelf in the morning and each lantern lit at dusk.
  *rounds(c) {
    const ch = c.chain, n = ch.stops.length, marks = this.marks[ch.does], letters = ch.does === "letters", pc = ch.parcel;
    marks.clear();
    this.parkAt(c, shelfOf(ch.stops[0].st).park);
    if (letters) pc.at = "basket";
    for (let k = 0; k < n; k++) {
      const stop = ch.stops[k], S = shelfOf(stop.st), w = this.w;
      if (k > 0) {
        this.set(ch, "road", `On the way to ${lower(stop.place)}`);
        yield* this.go(c, k - 1, k, true);
      }
      ch.at = k;
      this.set(ch, "working", letters ? `Leaving the overnight letter at ${lower(stop.place)}` : `Lighting the lantern at ${lower(stop.place)}`);
      yield* this.dismount(c);
      yield* this.walk(c, S.stand, S.stand[2]);
      const y = w.under(S.post[0], S.post[1]) + 1.0;
      if (letters) {
        // The bundle goes down on the shelf, one letter is drawn out and left, and the bundle comes back up.
        const spot = [S.spot[0], y, S.spot[1], S.post[2]];
        yield* this.give(c, spot);
        yield* this.wait(c, 0.45);
        marks.set(stop.st.id, this.t);
        this.emit(ch, "mark");
        this.burst(spot[0], y + 0.1, spot[2], stop.col);
        yield* this.take(c, spot);
      } else {
        yield* this.reach(c);
        marks.set(stop.st.id, this.t);
        this.emit(ch, "mark");
        const [lx, lz] = this.posts.find(p => p.st === stop.st).lamp;
        this.burst(lx, y + 0.29, lz, WARM);
        yield* this.tween(c, 0.35, e => { c.hold = 1 - ease(e); });
        c.carry = null; c.hold = 1;
      }
      ch.passed = k + 1;
    }
    this.set(ch, "done", ch.done);
    yield* this.away(c, n - 1);
    if (letters) pc.at = "gone";
  }
  // Reaches up to the lantern under the shelf's hood.
  *reach(c) {
    c.hold = 1; c.carry = 0;
    yield* this.tween(c, 0.45, e => { c.carry = ease(e); });
    yield* this.wait(c, 0.3);
  }
  onRoad(c, k) {
    const ch = c.chain, s = ch.stops[k];
    if (s.study) this.set(ch, "road", "Bringing it to your study for the say-so");
    else if (ch.parcel.look.signed && ch.kind === "sayso") this.set(ch, "road", `Signed. Taking it to ${s.name}`);
    else this.set(ch, "road", `On the way to ${lower(s.place)}`);
  }
  *go(c, a, b, quiet = false) {
    const ch = c.chain;
    // The study only has room for two at a time: anything more waits, ready, at the house that finished it.
    if (ch.stops[b].study && !this.seats.has(c)) {
      if (this.seats.size >= SEATS) {
        this.set(ch, "queued", `Ready at ${lower(ch.stops[a].place)}, waiting for room on your porch`);
        while (this.seats.size >= SEATS) yield;
      }
      this.seats.add(c);
    }
    const route = this.leg(c, a, b);
    if (!quiet) this.onRoad(c, b);
    yield* this.mount(c, route);
    if (a === ch.study) this.release(c);
    yield* this.ride(c, route);
  }
  *arrive(c, k) {
    if (c.chain.stops[k].study) yield* this.atStudy(c, k);
    else yield* this.house(c, k, k === c.chain.stops.length - 1 ? "final" : "work");
  }
  // At a house: off the bike, the parcel onto the shelf by the gate, a while for the house to work on it, and back.
  *house(c, k, how) {
    const ch = c.chain, stop = ch.stops[k], S = shelfOf(stop.st), pc = ch.parcel, w = this.w;
    ch.at = k;
    const y = w.under(S.post[0], S.post[1]) + 1.0, spot = [S.spot[0], y, S.spot[1], S.post[2]];
    if (how === "collect") this.set(ch, "working", `Collecting ${stop.makes ? lower(stop.makes) : "it"} from ${stop.name}`);
    else if (how === "leave") this.set(ch, "working", `Leaving it with ${stop.name}`);
    else this.set(ch, "working", `Waiting at ${lower(stop.place)} while ${stop.name} adds to it`);
    yield* this.dismount(c);
    yield* this.walk(c, S.stand, S.stand[2]);
    if (how === "collect") {
      yield* this.wait(c, 1.2 + ch.R());
      Object.assign(pc, { at: "set", x: spot[0], y, z: spot[2], yaw: spot[3] });
      this.burst(spot[0], y + 0.15, spot[2], stop.col);
      yield* this.wait(c, 0.8);
      yield* this.take(c, spot);
      return;
    }
    yield* this.give(c, spot);
    ch.work = { col: stop.col, x: spot[0], y, z: spot[2], t0: this.t };
    yield* this.wait(c, how === "work" ? 7 + 2 * ch.R() : 3);
    ch.work = null;
    this.burst(spot[0], y + 0.15, spot[2], stop.col);
    ch.passed = Math.max(ch.passed, k + 1);
    if (how === "leave" || how === "final") {
      pc.at = "gone";
      if (how === "final") {
        this.set(ch, "done", `Given to ${stop.name}`);
        this.emit(ch, "delivered");
      }
      yield* this.wait(c, 0.6);
      return;
    }
    ch.bands.push(stop.col);
    yield* this.take(c, spot);
  }
  // At the study: the parcel goes in the tray, and the courier waits on the porch until the visitor decides.
  *atStudy(c, k, booted = false) {
    const ch = c.chain, L = studyLayout(STUDY), Y = L.yaw, pc = ch.parcel;
    ch.at = k;
    for (;;) {
      if (!booted) {
        this.set(ch, "arriving", "Bringing it to your study for the say-so");
        yield* this.dismount(c);
        yield* this.walk(c, L.at(0.9, 2.95));
        yield* this.walk(c, L.at(0.95, 1.55));
        yield* this.walk(c, L.at(1.9, 1.78), Y + PI);
        this.trayIn.push(ch);
        yield* this.give(c, this.traySpot(ch, "in"), "tray");
        yield* this.walk(c, L.at(0.95, 1.55));
        yield* this.walk(c, L.at(0.9, 2.95));
        yield* this.toPorch(c);
      }
      booted = false;
      this.set(ch, "waiting", "On your porch, waiting for your say-so");
      this.emit(ch, "waiting");
      while (!ch.verdict) yield;
      const verdict = ch.verdict;
      ch.verdict = null;
      yield* this.offPorch(c);
      if (verdict === "sign") {
        ch.passed = k + 1;
        const next = ch.stops[k + 1];
        this.set(ch, "signed", next ? `Signed. Taking it to ${next.name}` : "Signed");
        // The parcel crosses from the in tray to the out tray with the wax on it.
        const from = this.traySpot(ch, "in");
        this.trayIn = this.trayIn.filter(x => x !== ch);
        this.trayOut.push(ch);
        const to = this.traySpot(ch, "out");
        pc.look.signed = true;
        Object.assign(pc, { at: "fly", from, to, k: 0, arc: 0.25 });
        yield* this.tween(c, 0.6, e => { pc.k = ease(e); });
        pc.at = "tray";
        yield* this.walk(c, L.at(0.9, 2.95));
        yield* this.walk(c, L.at(0.95, 1.55));
        yield* this.walk(c, L.at(2.3, 1.78), Y + PI);
        yield* this.take(c, this.traySpot(ch, "out"));
        this.trayOut = this.trayOut.filter(x => x !== ch);
        yield* this.walk(c, L.at(0.95, 1.55));
        yield* this.walk(c, L.at(0.9, 2.95));
        return;
      }
      // Sent back: to the last house for another go, then round to the study again.
      const prev = ch.stops[k - 1];
      this.set(ch, "back", `Taking it back to ${prev.name}`);
      yield* this.walk(c, L.at(0.9, 2.95));
      yield* this.walk(c, L.at(0.95, 1.55));
      yield* this.walk(c, L.at(1.9, 1.78), Y + PI);
      yield* this.take(c, this.traySpot(ch, "in"));
      this.trayIn = this.trayIn.filter(x => x !== ch);
      yield* this.walk(c, L.at(0.95, 1.55));
      yield* this.walk(c, L.at(0.9, 2.95));
      yield* this.go(c, k, k - 1, true);
      yield* this.house(c, k - 1, "work");
      ch.passed = k;
      yield* this.go(c, k - 1, k);
      ch.at = k;
    }
  }
  bootStudy(c) {
    const ch = c.chain;
    this.parkAt(c, this.claimPark(c));
    this.trayIn.push(ch);
    ch.parcel.at = "tray"; ch.passed = ch.study;
    const [x, z, yaw, seated] = this.porchFor(c);
    Object.assign(c, { x, z, yaw, mode: seated ? "read" : "walk", amp: 0 });
  }
  *toPorch(c) {
    const [x, z, yaw, seated] = this.porchFor(c);
    if (seated) {
      const L = studyLayout(STUDY), [bx, bz] = L.at(-1.3, 3.25);
      yield* this.walk(c, [bx, bz]);
      yield* this.walk(c, [x, z], yaw);
      c.mode = "read";
    } else yield* this.walk(c, [x, z], yaw);
  }
  *offPorch(c) {
    if (c.mode === "read") {
      c.mode = "walk";
      const L = studyLayout(STUDY), Y = L.yaw, [bx, bz] = L.at(-1.3, 3.25);
      c.x += Math.sin(Y) * 0.25; c.z += Math.cos(Y) * 0.25;
      yield* this.wait(c, 0.3);
      yield* this.walk(c, [bx, bz]);
    }
    if (this.porch === c) this.porch = null;
    if (this.bench === c) this.bench = null;
  }
  // The porch spot by the door, or the bench along the wall if someone is already there.
  porchFor(c) {
    const L = studyLayout(STUDY), Y = L.yaw;
    if (!this.porch || this.porch === c) { this.porch = c; c.seated = false; return [...L.wait, false]; }
    this.bench = c; c.seated = true;
    const [bx, bz] = L.at(-1.3, 2.73);
    return [bx - Math.cos(Y) * 0.32, bz + Math.sin(Y) * 0.32, Y, true];
  }
  claimPark(c) {
    let i = this.parkSlots.indexOf(c);
    if (i < 0) i = this.parkSlots.indexOf(null);
    if (i < 0) i = 1;
    this.parkSlots[i] = c;
    const L = studyLayout(STUDY);
    return [...L.at(3.0, 3.06 + 0.75 * i), L.yaw + HALF, i];
  }
  release(c) {
    this.seats.delete(c);
    this.parkSlots = this.parkSlots.map(x => (x === c ? null : x));
    if (this.porch === c) this.porch = null;
    if (this.bench === c) this.bench = null;
  }
  traySpot(ch, which) {
    const L = studyLayout(STUDY), list = which === "in" ? this.trayIn : this.trayOut, i = Math.max(list.indexOf(ch), 0);
    const [x, z] = which === "in" ? L.trayIn : L.trayOut, y = (STUDY.floor ?? this.w.under(x, z)) + 0.87 + 0.155 * i;
    return [x, y, z, L.yaw + 0.08 * (i % 2 ? -1 : 1)];
  }
  // Rides on past the last house and out of sight, then is gone.
  *away(c, k) {
    const ch = c.chain, st = ch.stops[k].st, S = shelfOf(st), j = lanesOf(st)[1], J = st.junction, sx = Math.sign(J[0]) || 1;
    const pts = [S.park.slice(0, 2), J];
    for (let n = 1; n <= 70; n++) { const x = J[0] + sx * n * 2; pts.push([x, hCentre(j, x)]); }
    const route = new Route(pts);
    this.set(ch, "done", ch.status);
    yield* this.mount(c, route);
    yield* this.ride(c, route);
    while (Math.hypot(c.x - this.w.P.x, c.z - this.w.P.z) < 60) yield;
    c.gone = true;
    if (this.along === c) this.along = null;
  }

  // ---- getting about ----------------------------------------------------------------------------------------------
  // A route from one stop's parking place to another's.
  leg(c, a, b) {
    const ch = c.chain, A = ch.stops[a], B = ch.stops[b];
    const out = this.ends(c, A, false), inn = this.ends(c, B, true).reverse();
    let mid = lanes(lanesOf(A.st), lanesOf(B.st));
    let head = out;
    // A study path meets the lane short of the crossroads: join the lane there rather than doubling back.
    if (A.study) {
      const [m, d] = near(mid, out[out.length - 2]);
      if (m > 0 && d < 3) { head = out.slice(0, -1); mid = mid.slice(m); }
    }
    let tail = inn;
    if (B.study) {
      const [m, d] = near(mid, inn[1]);
      if (m >= 0 && m < mid.length - 1 && d < 3) { mid = mid.slice(0, m + 1); tail = inn.slice(1); }
    }
    return new Route([...head, ...mid.slice(1), ...tail.slice(1)]);
  }
  // From a stop's parking place out to its crossroads.
  ends(c, stop, arriving) {
    if (!stop.study) { const S = shelfOf(stop.st); return [S.park.slice(0, 2), stop.st.junction]; }
    const L = studyLayout(STUDY), [px, pz, , i] = this.claimPark(c), lz = 3.06 + 0.75 * i;
    return [[px, pz], L.at(2.0, lz + (arriving ? 0.04 : 0.54)), ...L.path, L.gate, STUDY.junction];
  }
  parkAt(c, [x, z, yaw]) {
    Object.assign(c.bike, { x, z, yaw, lean: 0.12 });
    const [sx, sz] = this.side(c.bike);
    Object.assign(c, { x: sx, z: sz, yaw, mode: "walk", amp: 0 });
  }
  side(b) { return [b.x + Math.cos(b.yaw) * 0.45, b.z - Math.sin(b.yaw) * 0.45]; }
  basket(b) {
    this.scratch.frame(b.x, this.w.under(b.x, b.z), b.z, b.yaw).push(0, 0, 0, 0, 0, 0.12).world(0, 0.94, 0.5, this.v3);
    return [this.v3[0], this.v3[1], this.v3[2], b.yaw];
  }
  hand(c, r) {
    const d = 0.3 + 0.17 * r;
    return [c.x + Math.sin(c.yaw) * d, c.y + 0.94 + 0.06 * r, c.z + Math.cos(c.yaw) * d, c.yaw];
  }
  *mount(c, route) {
    const b = c.bike, pc = c.chain.parcel;
    yield* this.walk(c, this.side(b), b.yaw);
    if (pc.at === "hands") yield* this.give(c, this.basket(b), "basket");
    const [ax, az] = route.at(Math.min(1.5, route.len)), y0 = b.yaw, d = wrap(Math.atan2(ax - b.x, az - b.z) - y0);
    // Wheels the bike round to face the way out, walking with it.
    yield* this.tween(c, 0.35 + 0.6 * (Math.abs(d) / PI), e => {
      b.yaw = y0 + d * ease(e);
      const [sx, sz] = this.side(b), m = Math.hypot(sx - c.x, sz - c.z);
      c.x = sx; c.z = sz; c.yaw = b.yaw; c.moving = true;
      c.amp = damp(c.amp, Math.min(m / Math.max(c.dt, 1e-3) / 1.2, 0.6), 10, c.dt);
      c.gait += (m * TAU) / (walkStride(0) * Math.max(c.amp, 0.3));
    });
    c.mode = "ride"; c.carry = null; c.hold = 1;
  }
  *dismount(c) {
    const b = c.bike, pc = c.chain.parcel;
    const [sx, sz] = this.side(b);
    Object.assign(c, { x: sx, z: sz, yaw: b.yaw, mode: "walk", amp: 0, v: 0 });
    b.lean = 0.12;
    c.y = this.w.under(c.x, c.z);
    yield* this.wait(c, 0.25);
    if (pc.at === "basket") yield* this.take(c, this.basket(b));
  }
  *ride(c, route, s0 = 0, rolling = false) {
    const b = c.bike;
    c.mode = "ride"; c.route = route; c.s = s0; c.dodge = 0;
    const [x, z, h] = route.at(s0);
    if (rolling) { Object.assign(b, { x, z, yaw: h, lean: 0 }); c.v = Math.min(route.speed(s0), 6); }
    else c.v = 0;
    while (c.s < route.len - 0.02) {
      this.pedal(c);
      yield;
    }
    c.route = null; c.v = 0;
  }
  pedal(c) {
    const R = c.route, b = c.bike, dt = c.dt, P = this.w.P, p = this.r3;
    let vmax = Math.max(R.speed(c.s), 0.35), aim = 0, blocked = false;
    // The visitor in the road: swerve round them if there's room, and slow up if they're right in the way.
    // Measured along the route, so a visitor standing on a bend is seen where the bike will actually pass.
    // Kept waiting, the courier takes to the verge, and in the end squeezes by at a walk rather than wait for ever.
    if (this.along !== c && Math.abs(P.x - c.x) < 8 && Math.abs(P.z - c.z) < 8) {
      const [s, side] = R.near(P.x, P.z, c.s, c.s + 6, this.v3), ahead = s - c.s;
      if (ahead > 0 && Math.abs(side - c.dodge) < 1.3) {
        const room = c.stuck > 1.5 ? 2 : 1.2;
        aim = clamp(side > 0 ? side - 1.3 : side + 1.3, -room, room);
        if (ahead < 3.5 && Math.abs(side - c.dodge) < 0.8) { vmax = Math.min(vmax, Math.max(0, (ahead - 1.6) * 1.5)); blocked = true; }
      }
    }
    c.stuck = blocked && c.v < 0.5 ? (c.stuck ?? 0) + dt : Math.max(0, (c.stuck ?? 0) - dt);
    if (c.stuck > 4) vmax = Math.max(vmax, 0.6);
    c.v = c.v < vmax ? Math.min(c.v + 1.5 * dt, vmax) : Math.max(c.v - 4 * dt, vmax);
    c.s = Math.min(c.s + c.v * dt, R.len);
    c.dodge = damp(c.dodge, R.len - c.s < 3 ? 0 : aim, 3, dt);
    const [x, z, h] = R.at(c.s, p), nx = x + Math.cos(h) * c.dodge, nz = z - Math.sin(h) * c.dodge;
    const [ax, az] = R.at(Math.min(c.s + 1.5, R.len), this.v3), far = Math.hypot(ax - nx, az - nz);
    const want = far > 0.25 ? Math.atan2(ax - nx, az - nz) : h, old = b.yaw;
    b.yaw = old + wrap(want - old) * (1 - Math.exp(-8 * dt));
    const rate = dt > 0 ? wrap(b.yaw - old) / dt : 0, d = Math.hypot(nx - b.x, nz - b.z);
    b.wheel += d / 0.33; b.crank += d * 1.2;
    b.lean = damp(b.lean, clamp(-rate * c.v * 0.04, -0.3, 0.3), 6, dt);
    b.x = nx; b.z = nz;
    c.x = nx; c.z = nz; c.yaw = b.yaw;
  }
  *walk(c, [tx, tz], face = null) {
    c.mode = "walk";
    for (;;) {
      const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d < 0.03) break;
      const step = Math.min(d, 1.2 * clamp(d / 0.5, 0.35, 1) * c.dt);
      c.x += (dx / d) * step; c.z += (dz / d) * step;
      c.yaw += wrap(Math.atan2(dx, dz) - c.yaw) * (1 - Math.exp(-10 * c.dt));
      c.amp = damp(c.amp, 1, 6, c.dt); c.moving = true;
      c.gait += (step * TAU) / (walkStride(0) * Math.max(c.amp, 0.3));
      yield;
    }
    c.x = tx; c.z = tz;
    if (face != null) yield* this.face(c, face);
  }
  *face(c, yaw) {
    for (;;) {
      const d = wrap(yaw - c.yaw), st = 4.5 * c.dt;
      if (Math.abs(d) <= st) { c.yaw = yaw; return; }
      c.yaw += Math.sign(d) * st; c.moving = true;
      c.amp = damp(c.amp, 0.3, 8, c.dt); c.gait += st * 1.4;
      yield;
    }
  }
  *wait(c, secs) {
    for (let e = 0; e < secs; e += c.dt) yield;
  }
  *tween(c, secs, fn) {
    for (let e = 0; ;) {
      e += c.dt;
      const k = Math.min(e / secs, 1);
      fn(k);
      if (k >= 1) return;
      yield;
    }
  }
  // Holds the parcel out and lets it go onto a spot; `at` is where it ends up.
  *give(c, spot, at = "set") {
    const pc = c.chain.parcel;
    c.hold = 1; c.carry = c.carry ?? 0;
    const r0 = c.carry;
    yield* this.tween(c, 0.4, k => { c.carry = r0 + (1 - r0) * ease(k); });
    Object.assign(pc, { at: "fly", from: this.hand(c, 1), to: spot, k: 0, arc: 0.05 });
    yield* this.tween(c, 0.25, k => { pc.k = ease(k); });
    if (at === "basket") pc.at = "basket";
    else if (at === "tray") pc.at = "tray";
    else Object.assign(pc, { at: "set", x: spot[0], y: spot[1], z: spot[2], yaw: spot[3] });
    yield* this.tween(c, 0.3, k => { c.hold = 1 - ease(k); });
    c.carry = null; c.hold = 1;
  }
  // Reaches out, picks the parcel up from a spot and brings it in to the chest.
  *take(c, spot) {
    const pc = c.chain.parcel;
    c.carry = 1; c.hold = 0;
    yield* this.tween(c, 0.3, k => { c.hold = ease(k); });
    Object.assign(pc, { at: "fly", from: spot, to: this.hand(c, 1), k: 0, arc: 0.05 });
    yield* this.tween(c, 0.25, k => { pc.k = ease(k); });
    pc.at = "hands";
    yield* this.tween(c, 0.4, k => { c.carry = 1 - ease(k); });
  }
  set(ch, state, status) {
    if (ch.state === state && ch.status === status) return;
    ch.state = state; ch.status = status;
    this.emit(ch, "change");
  }
  emit(ch, kind) { this.on?.(kind, ch); }
  burst(x, y, z, col) { this.bursts.push({ x, y, z, col, t0: this.t }); }

  // ---- the visitor's say -------------------------------------------------------------------------------------------
  chain(id) { return this.chains.find(ch => ch.id === id) ?? null; }
  courier(id) { return this.couriers.find(c => c.id === id || c.chain.id === id) ?? null; }
  // The say-so takes at once: the wax goes on the parcel in the tray, and the courier gets up off the porch.
  sayso(id) {
    const ch = this.chain(id);
    if (!ch || ch.state !== "waiting") return false;
    const next = ch.stops[ch.at + 1];
    ch.verdict = "sign"; ch.passed = ch.at + 1; ch.parcel.look.signed = true;
    this.set(ch, "signed", next ? `Signed. Taking it to ${next.name}` : "Signed");
    this.signed[ch.id] = this.today;
    if (!this.fresh) try { localStorage.setItem(KEY, JSON.stringify(this.signed)); } catch {}
    return true;
  }
  sendBack(id) {
    const ch = this.chain(id);
    if (!ch || ch.state !== "waiting") return false;
    ch.verdict = "back"; ch.revised++;
    this.set(ch, "back", `Taking it back to ${ch.stops[ch.at - 1].name}`);
    return true;
  }
  waiting() { return this.chains.filter(ch => ch.state === "waiting"); }

  // ---- riding along behind a courier ------------------------------------------------------------------------------
  // Where to put the visitor's bike to start: a few metres back along the courier's way, or beside their bike.
  behind(c) {
    if (c.mode === "ride" && c.route) { const [x, z, h] = c.route.at(Math.max(c.s - 4.5, 0)); return [x, z, h]; }
    const b = c.bike;
    return [b.x - Math.sin(b.yaw) * 3 + Math.cos(b.yaw) * 1.2, b.z - Math.cos(b.yaw) * 3 - Math.sin(b.yaw) * 1.2, b.yaw];
  }
  // Steers the visitor's bike after the courier; false once there's no one to follow.
  escort(P, dt) {
    const c = this.along;
    if (!c || c.gone) { this.along = null; return false; }
    let tx = P.x, tz = P.z;
    if (c.mode === "ride" && c.route) {
      if (c.route !== this.alongRoute) { this.alongRoute = c.route; this.hold = Math.min(c.route.project(P.x, P.z), c.s); }
      const [x, z] = c.route.at(Math.max(c.s - 4.5, this.hold), this.v3);
      tx = x; tz = z;
    }
    const nx = damp(P.x, tx, 6, dt), nz = damp(P.z, tz, 6, dt), d = Math.hypot(nx - P.x, nz - P.z), old = P.yaw;
    if (d > 0.004) P.yaw = old + wrap(Math.atan2(nx - P.x, nz - P.z) - old) * (1 - Math.exp(-8 * dt));
    const rate = dt > 0 ? wrap(P.yaw - old) / dt : 0;
    P.speed = dt > 0 ? d / dt : 0; P.vx = nx - P.x; P.vz = nz - P.z; P.yawRate = rate;
    P.x = nx; P.z = nz;
    P.wheel += d / 0.33; P.crank += d * 1.2;
    P.lean = damp(P.lean, clamp(-rate * P.speed * 0.04, -0.3, 0.3), 6, dt);
    return true;
  }

  // ---- each frame -------------------------------------------------------------------------------------------------
  step(dt, t) {
    this.t = t;
    if (dt <= 0) return;
    dt = Math.min(dt, 0.1);
    for (const c of this.couriers) {
      if (c.gone) continue;
      c.dt = dt; c.t += dt; c.moving = false;
      c.task.next();
      if (!c.moving && c.mode !== "ride") c.amp = damp(c.amp, 0, 8, dt);
      c.y = c.mode === "ride" ? this.w.under(c.bike.x, c.bike.z) : this.w.under(c.x, c.z);
    }
    if (this.bursts.length) this.bursts = this.bursts.filter(b => t - b.t0 < 1.2);
    if ((this.clock -= dt) <= 0) { this.clock = 2; this.rhythm(); }
  }
  // The glen keeps the visitor's hours: work whose time of day has come goes out (somewhere out of the visitor's
  // sight, so no one appears from nowhere), and a round's letters or lanterns are taken in once their time is over.
  rhythm() {
    const h = (this.hourNow = this.hour()), P = this.w.P;
    const away = st => Math.hypot(st.x - P.x, st.z - P.z) > 36;
    for (const ch of this.chains) {
      if (ch.state === "later" && open(h, ch.hours) && away(ch.stops[0].st)) { this.launch(ch, ch.kind === "round" ? "round" : "fresh"); this.emit(ch, "change"); }
      else if (ch.kind === "round" && ch.state === "done" && (!ch.courier || ch.courier.gone) && !open(h, ch.shows)) { this.later(ch); this.emit(ch, "change"); }
    }
  }
  // Bodies the visitor bumps into, appended as [x, z, r].
  bodies(x, z, reach, out) {
    const add = (bx, bz, r) => { if (Math.abs(bx - x) < reach && Math.abs(bz - z) < reach) out.push([bx, bz, r]); };
    for (const { shelf } of this.posts) add(shelf.post[0], shelf.post[1], 0.2);
    for (const c of this.couriers) {
      if (c.gone || c === this.along) continue;
      if (c.mode === "ride") add(c.bike.x, c.bike.z, 0.45);
      else { add(c.x, c.z, c.mode === "read" ? 0.45 : 0.36); add(c.bike.x, c.bike.z, 0.4); }
    }
    return out;
  }
  // The courier nearest a point on the ground, within reach.
  hit(x, z, reach = 1.4) {
    let best = null, bd = reach;
    for (const c of this.couriers) {
      if (c.gone) continue;
      const d = Math.min(Math.hypot(c.x - x, c.z - z), Math.hypot(c.bike.x - x, c.bike.z - z) + 0.3);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  dots() { return this.couriers.filter(c => !c.gone).map(c => [c.x, c.z, c.chain.kind, c.id]); }
  state() {
    return this.chains.map(ch => ({
      id: ch.id, kind: ch.kind, state: ch.state, status: ch.status, at: ch.at, passed: ch.passed, bands: ch.bands.length, revised: ch.revised, signed: ch.parcel.look.signed,
      parcel: ch.parcel.at, courier: ch.courier && !ch.courier.gone ? { x: +ch.courier.x.toFixed(2), z: +ch.courier.z.toFixed(2), mode: ch.courier.mode, v: +ch.courier.v.toFixed(2) } : null,
    }));
  }

  // ---- drawing ----------------------------------------------------------------------------------------------------
  draw(p, t, night, [cx, cz]) {
    const seen = (x, z, m = 0) => Math.abs(x - cx) < 48 + m && z - cz > -48 - m && z - cz < 30 + m, w = this.w, lights = [];
    const { letters, lamps } = this.marks;
    for (const o of this.posts) {
      const [x, z, yaw] = o.shelf.post, id = o.st.id, t0 = lamps.get(id), lit = t0 == null ? 0 : clamp((t - t0) / 0.8, 0, 1);
      // A lantern lit on its post lights the lane round it, whether or not the post itself is in the frame.
      o.lamp[3] = 0.75 * lit;
      if (seen(x, z)) post(p, x, w.under(x, z), z, yaw, o.col, { letter: letters.has(id), lit, night, side: o.side, face: o.face });
    }
    for (const c of this.couriers) {
      if (c.gone) continue;
      const b = c.bike, pc = c.chain.parcel, load = pc.at === "basket" ? pc.look : null;
      if (!seen(b.x, b.z) && !seen(c.x, c.z)) continue;
      const by = w.under(b.x, b.z);
      if (c.mode === "ride") {
        bike(p, b.x, by, b.z, b.yaw, { col: RED, basket: "letters", load, crank: b.crank, wheel: b.wheel, lean: b.lean, rider: c.look, t, headYaw: 0 });
        p.blob(b.x, by, b.z, 0.24, 0.8, b.yaw, 0.5);
        if (night > 0.04) {
          p.add(CYL, 0, 0.84, 0.67, 0.09, 0.07, 0.09, WARM, MAT.GLOW, 0, 1, 0, HALF);
          p.glow(0, 0.84, 0.72, 0.9, WARM, 0.8 * night);
          lights.push([b.x + Math.sin(b.yaw) * 2.2, b.z + Math.cos(b.yaw) * 2.2, 6, 0.7 * night]);
        }
        continue;
      }
      bike(p, b.x, by, b.z, b.yaw, { col: RED, basket: "letters", load });
      p.blob(b.x, by, b.z, 0.2, 0.78, b.yaw, 0.45);
      if (night > 0.04) {
        p.add(CYL, 0, 0.84, 0.67, 0.09, 0.07, 0.09, WARM, MAT.GLOW, 0, 1, 0, HALF);
        p.glow(0, 0.84, 0.72, 0.6, WARM, 0.5 * night);
      }
      const read = c.mode === "read", pose = read ? "read" : c.amp > 0.02 ? "walk" : "stand";
      const head = pose === "stand" && c.chain.state === "waiting" ? 0.5 * Math.sin(t * 0.31 + c.look.phase) : 0;
      person(p, c.x, c.y, c.z, c.yaw, c.look, {
        t, pose, gait: c.gait, amp: c.amp, night, headYaw: head, carry: read ? undefined : c.carry ?? undefined, hold: c.hold,
        parcel: pc.at === "hands" && !read ? pc.look : null,
      });
      if (!read) p.blob(c.x, c.y, c.z, 0.34 + 0.06 * c.amp, 0.34 + 0.16 * c.amp, c.yaw, 0.55);
    }
    for (const ch of this.chains) {
      const pc = ch.parcel;
      if (pc.at === "set" && seen(pc.x, pc.z)) parcel(p, pc.x, pc.y, pc.z, pc.yaw, pc.look);
      else if (pc.at === "tray") {
        const which = this.trayOut.includes(ch) ? "out" : "in", [x, y, z, yaw] = this.traySpot(ch, which);
        if (seen(x, z)) parcel(p, x, y, z, yaw, pc.look);
      } else if (pc.at === "fly") {
        const a = pc.from, b = pc.to, k = pc.k, x = a[0] + (b[0] - a[0]) * k, z = a[2] + (b[2] - a[2]) * k;
        if (seen(x, z)) parcel(p, x, a[1] + (b[1] - a[1]) * k + pc.arc * Math.sin(PI * k), z, a[3] + wrap(b[3] - a[3]) * k, pc.look);
      }
      const wk = ch.work;
      if (wk && seen(wk.x, wk.z)) {
        const e = t - wk.t0, pulse = 0.5 + 0.5 * Math.sin(e * 3.2);
        p.frame(wk.x, wk.y, wk.z);
        p.glow(0, 0.3, 0, 0.55 + 0.25 * pulse, wk.col, (0.35 + 0.35 * pulse) * Math.min(e / 0.6, 1));
        for (let k = 0; k < 3; k++) {
          const a = e * 1.4 + (k * TAU) / 3, r = 0.28;
          p.add(BALL, Math.cos(a) * r, 0.22 + 0.08 * Math.sin(e * 2 + k), Math.sin(a) * r, 0.035, 0.035, 0.035, wk.col, MAT.GLOW, 0, 1);
        }
        if (night > 0.04) lights.push([wk.x, wk.z, 3.5, 0.55 * night]);
      }
    }
    for (const b of this.bursts) {
      if (!seen(b.x, b.z)) continue;
      const k = (t - b.t0) / 1.2;
      p.frame(b.x, b.y, b.z);
      p.glow(0, 0.1 + 0.4 * k, 0, 0.6 + 1.4 * k, b.col, 0.9 * (1 - k) * (1 - k));
    }
    return lights;
  }
}

// A parcel shelf by a house's gate: an oak post with a bracketed shelf, a slate hood to keep the rain off, and an
// enamel plate in the house's colour.
function post(p, x, y, z, yaw, col, o = {}) {
  p.frame(x, y, z, yaw, 1, 0.4);
  const side = o.side ?? 1, face = o.face ?? 1;
  // The morning's letter, clipped to the edge of the shelf with its seal up and half of it out from under the hood.
  if (o.letter) {
    const lx = -side * 0.17, lz = face * 0.26, ly = face > 0 ? 1.034 : 1.004;
    p.add(BOX, lx, ly, lz, 0.28, 0.014, 0.2, CREAM, MAT.MATTE, 0, 0, face * 0.12);
    p.add(CYL, lx, ly + 0.012, lz + face * 0.02, 0.08, 0.01, 0.08, RED);
    p.add(BOX, lx, ly + 0.006, face * 0.175, 0.06, 0.022, 0.035, BRASS);
  }
  // A lantern hangs from an iron bracket out past the hood; the evening round lights it.
  {
    const lit = o.lit ?? 0, lx = side * LANTERN[0], lz = LANTERN[1];
    p.seg(side * 0.04, 1.37, -0.13, lx, 1.37, lz, 0.022, IRON);
    p.seg(side * 0.04, 1.2, -0.13, side * 0.3, 1.36, -0.09, 0.016, IRON);
    p.seg(lx, 1.37, lz, lx, 1.33, lz, 0.012, IRON);
    p.add(CYL, lx, 1.31, lz, 0.15, 0.035, 0.15, IRON);
    p.add(CYL, lx, 1.21, lz, 0.12, 0.17, 0.12, lit > 0 ? WARM : GLASS, lit > 0 ? MAT.GLOW : MAT.MATTE, 0, lit);
    p.add(CYL, lx, 1.115, lz, 0.14, 0.03, 0.14, IRON);
    if (lit > 0 && o.night > 0.02) p.glow(lx, 1.22, lz, 1.1, WARM, 0.7 * o.night * lit);
  }
  p.add(BOX, 0, 0.72, -0.14, 0.09, 1.44, 0.09, OAK);
  p.add(BOX, 0, 0.975, 0, 0.5, 0.05, 0.36, BOARD);
  p.add(BOX, 0, 1.01, 0.165, 0.5, 0.03, 0.02, OAK);
  p.seg(0, 0.7, -0.11, 0, 0.95, 0.08, 0.04, OAK);
  p.add(BOX, 0, 1.49, -0.02, 0.6, 0.035, 0.5, SLATE, MAT.STONE, 0, 0, 0, 0.22);
  p.add(BOX, 0, 1.2, -0.091, 0.17, 0.13, 0.012, RIM);
  p.add(BOX, 0, 1.2, -0.085, 0.14, 0.1, 0.012, col);
  p.add(BOX, 0, 0.04, -0.14, 0.16, 0.08, 0.16, OAK);
}
