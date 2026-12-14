// agent(fleet): a walkable glen. Streams the land around the visitor, moves them about and paints each frame.
import { Renderer, sky, makeClouds, GLOW_FLOATS } from "./render.js";
import { buildChunk, sample, CHUNK, WATER_Y, spawnStation, spawnPoint, stationById, regionName, rng, STUDY, FETES } from "./land.js";
import { buildStatic, Merged, Parts, bridgeDeck, stationLayout, studyLayout, BIKES, walkStride, furnish } from "./models.js";
import { Life, RIDES, WIND, local, slopeAt, strideFor } from "./life.js";
import { Trail, GlenMap } from "./map.js";
import { Errands } from "./errands.js";
import { Air } from "./air.js";
import { Sound } from "./sound.js";
import { buildInterior } from "./indoors.js";
import { Peloton } from "./peloton.js";
import { Moments, cliffStart } from "./moments.js";
import { Flight } from "./flight.js";

const PI = Math.PI, TAU = PI * 2;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const keyOf = (cx, cz) => `${cx},${cz}`;
const nextFrame = () => new Promise(r => requestAnimationFrame(r));
const NEAR = 2;
const ZOOM = [0.8, 1.4];
// Indoors the window draws in closer, so a room reads as a place to walk about in rather than a box seen from afar.
const IN_ZOOM = 1.75;
// How far in from the room's sides and ends the camera's aim stops, at a zoom of 1 (m).
const IN_EDGE = [14, 9];
// Top speed (m/s), acceleration, turning (rad/s) and body radius for each way of getting about; on foot, a run too.
const MODES = {
  walk: { top: 2.4, run: 6, acc: 14, turn: 9, r: 0.35 },
  bike: { top: 9.5, acc: 6, turn: 3.2, r: 0.5 },
  pony: { top: 6.5, acc: 5, turn: 3.4, r: 0.7 },
  boat: { top: 3.6, acc: 2.2, turn: 1.6, r: 1.1 },
};
const MOUNT = { bike: "Ride the bicycle", pony: "Ride the pony", boat: "Take the boat" };
const DISMOUNT = { bike: "Get off the bicycle", pony: "Climb down", boat: "Step ashore" };
// Screen right is +x and screen up is -z.
// Ways round an obstacle: the move itself, then glancing angles, then sliding along an axis.
const SLIDES = [[0, 1], [0.45, Math.cos(0.45)], [-0.45, Math.cos(0.45)], ["x", 1], ["z", 1], [0.9, Math.cos(0.9)], [-0.9, Math.cos(0.9)]];
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const STILL = [0, 0, 0, false];
// Finding a way on foot: the most cells a side of the grid, the finest cell (m; fine enough to find a door), the
// margin round the trip (m), and how many cells it may look at before settling for the nearest it reached.
const PLAN = { cells: 240, fine: 0.25, margin: 12, budget: 24000 };
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
// How hard someone on foot can brake (m/s²), so they pull up on the spot and round corners without overshooting.
const BRAKE = 9;
// A double click or tap within this long (ms) and this near (px) runs.
const TWICE = [380, 32];
const LIE = { gx: 0, gz: 0 };
// How far into a pond the visitor can wade, in metres of water past the bank; DRY is the pond hue indoors.
const WADE = -1.1, DRY = new Float32Array(4);
// The cheapest cells first, for the way-finder.
class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(k, v) {
    const K = this.k, V = this.v;
    let i = K.length;
    K.push(k); V.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0], k = K.pop(), v = V.pop(), n = K.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && K[c + 1] < K[c]) c++;
        if (K[c] >= k) break;
        K[i] = K[c]; V[i] = V[c]; i = c;
      }
      K[i] = k; V[i] = v;
    }
    return top;
  }
}

// Distance from a point to a solid's edge: circles are [x, z, r], blocks [x, z, half width, half depth, yaw].
function gap(s, x, z) {
  const dx = x - s[0], dz = z - s[1];
  if (s.length < 4) return Math.hypot(dx, dz) - s[2];
  const c = Math.cos(s[4]), sn = Math.sin(s[4]), qx = Math.abs(c * dx - sn * dz) - s[2], qz = Math.abs(sn * dx + c * dz) - s[3];
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}
const inRoom = (r, x, z, pad = 0) => {
  const dx = x - r.x, dz = z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
  return Math.abs(c * dx - s * dz) < r.hw + pad && Math.abs(s * dx + c * dz) < r.hd + pad;
};
const cell = (i, j) => (i + 32768) * 65536 + (j + 32768);
// Solids bucketed into 4 m cells.
class Solids {
  constructor() { this.cells = new Map(); this.out = []; }
  reset(lists) {
    this.cells.clear();
    for (const list of lists) for (const s of list) {
      const r = s.length < 4 ? s[2] : Math.hypot(s[2], s[3]);
      for (let i = Math.floor((s[0] - r) / 4); i <= Math.floor((s[0] + r) / 4); i++)
        for (let j = Math.floor((s[1] - r) / 4); j <= Math.floor((s[1] + r) / 4); j++) {
          const k = cell(i, j);
          let c = this.cells.get(k);
          if (!c) this.cells.set(k, (c = []));
          c.push(s);
        }
    }
  }
  near(x, z, r) {
    const out = this.out;
    out.length = 0;
    for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++)
      for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++) {
        const c = this.cells.get(cell(i, j));
        if (c) for (const s of c) if (!out.includes(s)) out.push(s);
      }
    return out;
  }
  hit(x, z, r) {
    for (const s of this.near(x, z, r)) if (gap(s, x, z) < r) return true;
    return false;
  }
}

// The houses ride along in the page as a little JSON island; the world reads them rather than fetching them again.
function readHouses(root) {
  try {
    const list = JSON.parse(root.querySelector("[data-fleet-houses]")?.textContent || "[]");
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
// So do the errands on their way between them.
function readErrands(root) {
  try {
    const e = JSON.parse(root.querySelector("[data-fleet-errands]")?.textContent || "{}");
    return e && typeof e === "object" ? e : {};
  } catch { return {}; }
}
// And the real work left lying about the houses, for the visitor to pick up and read.
function readWorks(root) {
  try {
    const list = JSON.parse(root.querySelector("[data-fleet-works]")?.textContent || "[]");
    return Array.isArray(list) ? list.filter(w => w && w.id && w.house) : [];
  } catch { return []; }
}
// And the agents who keep no house: they wander the glen at whatever they've taken up.
function readWanderers(root) {
  try {
    const list = JSON.parse(root.querySelector("[data-fleet-wanderers]")?.textContent || "[]");
    return Array.isArray(list) ? list.filter(w => w && w.id && w.name) : [];
  } catch { return []; }
}
// The gatherings: the souk's people, each with their place and the talk that goes round it, and the folk who go out for
// a picnic. Each is someone's card like any other agent's.
function readGatherings(root) {
  try {
    const g = JSON.parse(root.querySelector("[data-fleet-gatherings]")?.textContent || "{}");
    return g && typeof g === "object" ? g : {};
  } catch { return {}; }
}
// The study card, a courier's card and a piece of work's share the box an agent's card uses; their ids say which is up.
const STUDY_CARD = "study";
const isErrand = id => typeof id === "string" && id.startsWith("errand-");
const isWork = id => typeof id === "string" && id.startsWith("work-");
const workCard = id => `work-${id}`;
// How close to a piece of work E picks it up, and how far off its card is put down again.
const WORK_REACH = 1.9, WORK_KEEP = 6;
const VERB = { issue: "Read", report: "Read", app: "Look at", photos: "Look at" };
const seedOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const quiet = n => { n.setAttribute("aria-hidden", "true"); return n; };
// A dot to the eye, a pause to the ear.
const dot = () => [quiet(make("span", null, " · ")), make("span", "sr-only", ", ")];
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const upper = s => s.charAt(0).toUpperCase() + s.slice(1);
// The gentle notes on an agent's card, each a quiet label and a line, in the order they're read.
const NOTES = [["once", "Once"], ["memory", "Remembers"], ["dream", "Dreams of"]];

export class World {
  constructor(root, opts = {}) {
    const $ = s => root.querySelector(s);
    this.root = root;
    this.el = {
      stage: $("[data-fleet-stage]") ?? root, canvas: $("[data-fleet-canvas]"), window: $("[data-fleet-window]"), region: $("[data-fleet-region]"),
      time: $("[data-fleet-time]"), hint: $("[data-fleet-hint]"), tags: $("[data-fleet-tags]"), card: $("[data-fleet-card]"), status: $("[data-fleet-status]"),
      full: $("[data-fleet-full]"), fullLabel: $("[data-fleet-full-label]"), tools: $("[data-fleet-tools]"), zoom: $("[data-fleet-zoom-group]"), sound: $("[data-fleet-sound]"),
      arrival: $("[data-fleet-arrival]"), place: $("[data-fleet-place]"),
    };
    this.zooms = [...root.querySelectorAll("[data-fleet-zoom]")];
    // Every house's agents in one list, each knowing their house and their slot in its yard.
    this.houses = new Map(readHouses(root).map(h => [h.id, h]));
    this.roster = [...this.houses.values()].flatMap(h => (h.agents ?? []).map((a, slot) => ({ ...a, station: h.id, slot, house: h })));
    // The wanderers borrow a house's paper for their cards, and say where they came from in place of a house.
    const papers = [...this.houses.values()].map(h => h.paper).filter(Boolean);
    this.folk = readWanderers(root).map(w => ({ ...w, house: { name: w.haunt === "sands" ? "Wanders the sands" : "Wanders the glen", paper: papers[seedOf(w.id) % Math.max(papers.length, 1)] ?? "#efe3c8", sub: w.lived } }));
    const fete = readGatherings(root), souk = fete.souk ?? {}, picnic = fete.picnic ?? {}, tennis = fete.tennis ?? {}, circuit = fete.circuit ?? {}, peloton = fete.peloton ?? {}, ok = list => (Array.isArray(list) ? list : []).filter(c => c && c.id && c.name);
    this.gatherings = {
      souk: { ...souk, cast: ok(souk.cast).map(c => ({ ...c, house: { name: souk.name ?? "Souk al-Baqi", paper: "#f1e2c4", sub: c.lived } })) },
      picnic: { ...picnic, cast: ok(picnic.cast).map(c => ({ ...c, house: { name: "Out for a picnic", paper: papers[seedOf(c.id) % Math.max(papers.length, 1)] ?? "#efe3c8", sub: c.lived } })) },
      tennis: { ...tennis, cast: ok(tennis.cast).map(c => ({ ...c, house: { name: `At ${tennis.name ?? "the Love-All Lawn"}`.replace("At The", "At the"), paper: "#eef0d8", sub: c.lived } })) },
      circuit: { ...circuit, cast: ok(circuit.cast).map(c => ({ ...c, house: { name: `At ${circuit.name ?? "the Slowstone Circuit"}`.replace("At The", "At the"), paper: "#e8ecef", sub: c.lived } })) },
      peloton: { ...peloton, cast: ok(peloton.cast).map(c => ({ ...c, house: { name: `Out with ${peloton.name ?? "the Sunday Club"}`.replace("with The", "with the"), paper: "#efe6d2", sub: c.lived } })) },
    };
    // The work in the rooms: the houses lay it out as they're built, and each leaves a spot to find it by.
    this.works = new Map(readWorks(root).map(w => [w.id, w]));
    furnish([...this.works.values()]);
    this.spots = [];
    this.r = new Renderer(this.el.canvas);
    this.opts = opts;
    this.details = true;
    // Where the visitor has been, kept between visits: the storybook paints it in, and the map washes it in colour.
    this.trail = new Trail({ keep: !opts.fresh });
    this.r.setSeen(this.trail); this.r.setFound(this.trail.found);
    this.map = new GlenMap(this, root);
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this.clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
    this.built = new Map(); this.grids = new Map(); this.queue = [];
    this.cx = NaN; this.cz = NaN; this.ox = 0; this.oz = 0; this.near = NEAR; this.view = null;
    this.dirty = false; this.pending = 0; this.nearDirty = false;
    this.solids = new Solids(); this.bridges = []; this.rooms = []; this.room = null; this.cutK = 0; this.leanK = 0; this.leanAt = null; this.lamps = []; this.nearLamps = []; this.lampClock = 0;
    this.merged = new Merged(); this.dyn = new Parts(1024);
    this.moments = new Moments(this);
    this.air = new Air((x, z) => this.at(x, z), this.folk.filter(a => a !== this.moments.grep.data));
    this.flight = new Flight(this);
    // The room behind a house's door, while the visitor is in it; armed once they're clear of every doorway again.
    this.inside = null; this.armed = false; this.inMerged = new Merged();
    this.glowBuf = new Float32Array(GLOW_FLOATS * 64); this.lights = [];
    this.gs = {}; this.bodyList = []; this.pt = {};
    this.life = new Life(this.roster, { ground: (x, z) => this.deck(x, z) ?? this.ground(x, z), at: (x, z) => this.at(x, z), blocked: (x, z, r) => this.solids.hit(x, z, r), folk: this.folk,
      others: () => this.errands?.couriers ?? [], gatherings: this.gatherings, grep: this.moments.grep, preview: opts.preview });
    // The Sunday Club, out on the lanes all day and every day, whose stop is the Halfway Hut.
    this.life.addScene(new Peloton(this.life.env, this.life.out));
    this.P = { x: 0, y: 0, ty: 0, z: 0, yaw: 0, mode: "walk", ride: null, gait: 0, amp: 0, run: 0, gx: 0, gz: 0, crank: 0, wheel: 0, lean: 0, row: 0, rowing: false, headYaw: 0, speed: 0, vx: 0, vz: 0, yawRate: 0, wet: 0 };
    this.wade = new Float32Array(4);
    // The ground or floor underfoot, for the lie of the land beneath the visitor.
    this.under = (x, z) => this.deck(x, z) ?? this.ground(x, z);
    // The work on its way between the houses, and the study where the parts that matter wait for the visitor's say-so.
    this.errands = new Errands(this, readErrands(root), { fresh: opts.fresh });
    this.errands.on = (kind, ch) => this.onErrand(kind, ch);
    this.cam = { x: 0, y: 0, z: 0, bx: 0, bz: 0, bias: 0 };
    this.t = opts.t ?? 0; this.liftTo = 0; this.slideTo = 0; this.cardBox = null; this.toolsAway = false;
    this.useLook(opts.look);
    this.held = new Set(); this.target = null; this.pointer = null; this.started = false; this.frozen = false; this.shift = false;
    this.tap = null; this.mark = null;
    this.card = null; this.dismissed = new Set(); this.still = 0; this.stamps = new Map();
    this.arrival = this.el.arrival ? { el: this.el.arrival, t: 0 } : null;
    this.winScale = 1; this.fadeAnim = null; this.full = null; this.inerted = null;
    this.tagEls = new Map(); this.sayEls = new Map(); this.saying = []; this.hintText = null; this.hintRun = null; this.placeClock = 0; this.regionName = ""; this.placeSeen = new Map();
    this.raf = 0; this.last = undefined; this.inView = true; this.alive = true; this.ready = false; this.paused = false; this.busy = false;
    this.hourNow = 12; this.hintClock = 0; this.miniClock = 0; this.sayTimer = 0; this.offs = [];
    this.sound = new Sound(this, this.el.sound);
    this.tick = this.tick.bind(this);
  }

  // ---- the ground underfoot ----
  at(x, z) {
    const g = this.grids.get(keyOf(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
    return (g && g.at(x, z, this.gs)) || sample(x, z);
  }
  ground(x, z) { return this.inside ? this.inside.y : this.at(x, z).h; }
  deck(x, z) {
    for (const b of this.bridges) { const y = bridgeDeck(b, x, z); if (y != null) return y; }
    const r = this.roomAt(x, z);
    return r ? r.y : null;
  }
  // The room whose floor is under this point, if any; pad widens it a little. Indoors skips open floors.
  roomAt(x, z, pad = 0, indoors = false) {
    for (const r of this.rooms) if (!(indoors && r.open) && inRoom(r, x, z, pad)) return r;
    return null;
  }
  // The height at which someone travelling this way could be here, or null if they can't.
  footing(mode, x, z) {
    const deck = this.deck(x, z);
    if (this.inside) return mode === "boat" ? null : deck;
    if (mode === "boat") {
      const g = this.at(x, z);
      if (deck != null || g.W > -0.9 || g.sea < 1) return null;
      for (let k = 0; k < 4; k++) if (this.deck(x + Math.sin(k * PI / 2) * 1.1, z + Math.cos(k * PI / 2) * 1.1) != null) return null;
      return WATER_Y;
    }
    if (deck != null) return deck;
    const g = this.at(x, z);
    if (g.W >= 0.3) return g.h;
    // On foot the visitor can wade into the shallows of a pond or burn, sinking to the shins.
    return mode === "wade" && g.W > WADE && g.sea >= 1 ? g.h - 0.32 * clamp((0.3 - g.W) / (0.3 - WADE), 0, 1) : null;
  }
  // How far a body of radius r overlaps anything solid, in metres.
  depth(x, z, r) {
    let d = 0;
    for (const s of this.solids.near(x, z, r)) d = Math.max(d, r - gap(s, x, z));
    for (const b of this.bodyList) d = Math.max(d, r + b[2] - Math.hypot(x - b[0], z - b[1]));
    return d;
  }

  // ---- streaming the land ----
  // Queue what the visitor will need, nearest first, and let go of what they've left behind.
  recentre() {
    if (this.inside) return false;
    const cx = Math.floor(this.P.x / CHUNK), cz = Math.floor(this.P.z / CHUNK);
    if (cx === this.cx && cz === this.cz) return false;
    this.cx = cx; this.cz = cz;
    const want = [];
    const n = this.near;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++)
      if (!this.built.has(keyOf(cx + i, cz + j))) want.push([Math.max(Math.abs(i), Math.abs(j)) + Math.hypot(i, j) * 0.01, cx + i, cz + j]);
    this.queue = want.sort((a, b) => a[0] - b[0]).map(w => [w[1], w[2]]);
    for (const [k, c] of this.built) if (this.ring(c.chunk) > n + 1) this.drop(k);
    this.dirty = true;
    return true;
  }
  ring(c) { return Math.max(Math.abs(c.cx - this.cx), Math.abs(c.cz - this.cz)); }
  buildOne() {
    const next = this.queue.shift();
    if (!next) return false;
    const k = keyOf(next[0], next[1]);
    if (this.built.has(k)) return true;
    const chunk = buildChunk(next[0], next[1]), statics = buildStatic(chunk);
    this.built.set(k, { chunk, statics });
    this.grids.set(k, chunk.grid);
    this.r.addChunk(chunk);
    // Its rooms count straight away, so whoever works indoors stands on the floor rather than the hill beneath it.
    this.rooms.push(...statics.rooms);
    this.life.addChunk(statics);
    this.dirty = true; this.pending++;
    if (this.ring(chunk) <= 1) this.nearDirty = true;
    return true;
  }
  drop(k) {
    this.built.delete(k); this.grids.delete(k);
    this.r.dropChunk(k); this.life.dropChunk(k);
  }
  // Gather the dressed chunks around the visitor into one set, rebased on their chunk.
  merge() {
    const ox = this.cx * CHUNK, oz = this.cz * CHUNK, list = [], solids = [];
    this.bridges = []; this.lamps = []; this.rooms = []; this.spots = [];
    for (const { chunk, statics } of this.built.values()) {
      solids.push(statics.solids);
      for (const s of statics.spots) if (this.works.has(s.id)) this.spots.push(s);
      this.bridges.push(...statics.bridges);
      this.rooms.push(...statics.rooms);
      if (this.ring(chunk) > this.near) continue;
      list.push(statics);
      this.lamps.push(...statics.lamps);
    }
    this.solids.reset(solids);
    this.merged.build(list, ox, oz, 1);
    this.ox = ox; this.oz = oz;
    this.r.setOrigin(ox, oz);
    this.r.upload("static", this.merged);
    this.dirty = false; this.nearDirty = false; this.pending = 0; this.lampClock = 0;
  }
  // The chunks within reach of the visitor's eye are ready, and any the window is about to open onto.
  get settled() {
    const v = this.view;
    return !this.queue.some(([cx, cz]) => Math.max(Math.abs(cx - this.cx), Math.abs(cz - this.cz)) <= 1 || (v && cx >= v[0] && cx <= v[1] && cz >= v[2] && cz <= v[3]));
  }
  // The chunks under the window as the camera stands now, with room for a tree on the brink.
  sight() {
    const r = this.r, c = this.cam, w = r.win, m = 6;
    r.camera([c.x, c.y, c.z]);
    const pts = [[w.x, w.y], [w.x + w.w, w.y], [w.x, w.y + w.h], [w.x + w.w, w.y + w.h]].map(([x, y]) => r.unproject(x, y, (a, b) => this.ground(a, b)));
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), f = v => Math.floor(v / CHUNK);
    return [f(Math.min(...xs) - m), f(Math.max(...xs) + m), f(Math.min(...zs) - m), f(Math.max(...zs) + m)];
  }

  // ---- the visitor ----
  // Which way the visitor wants to go, as a unit direction, an eagerness from 0 to 1, and whether they're running.
  intent(dt) {
    const P = this.P;
    let ix = 0, iz = 0;
    for (const k of this.held) { const v = KEYS[k]; if (v) { ix += v[0]; iz += v[1]; } }
    if (ix || iz) { this.target = null; const l = Math.hypot(ix, iz); return [ix / l, iz / l, 1, this.shift]; }
    const T = this.target;
    if (!T) return STILL;
    if (T.ride) {
      if (P.mode !== "walk") { this.target = null; return STILL; }
      T.x = T.ride.x; T.z = T.ride.z;
    }
    const foot = P.mode === "walk";
    // On foot, find the way round whatever's in between before setting off (a drag steers by hand).
    if (foot && !T.drag && !T.path) this.plan(T, T.stop ?? 0.25, !!T.companion);
    const stop = T.stop ?? (foot ? 0.25 : 1.2);
    const d = Math.hypot(T.x - P.x, T.z - P.z);
    if (T.ride && d < RIDES[T.ride.k]) { this.target = null; this.mount(T.ride); return STILL; }
    if (d < stop) {
      this.target = null;
      if (T.companion) this.moments.sit(T.companion, T.visit);
      else if (T.agent) this.approach(T.agent, T.run);
      else if (T.study) this.openStudy();
      else if (T.work) this.openWork(T.work);
      return STILL;
    }
    // Make for the next corner of the way, and cut it once the one after is in sight.
    const W = T.path;
    if (W && T.k < W.length) {
      // Whether the corner after this one is in sight from here (with the people in, if the way was found round them).
      const sees = k => {
        const n = W[k + 1];
        return n ? this.line(P.x, P.z, n[0], n[1], 0, T.crowd) : this.line(P.x, P.z, T.x, T.z, Math.max(stop - 0.3, 0), T.crowd);
      };
      if ((T.look -= dt) <= 0) { T.look = 0.2; if (sees(T.k)) T.k++; }
      for (let c; T.k < W.length && ((c = Math.hypot(W[T.k][0] - P.x, W[T.k][1] - P.z)) < 0.15 || (c < (T.run ? 1 : 0.55) && sees(T.k))); ) T.k++;
    }
    const w = W && T.k < W.length ? W[T.k] : null, wx = w ? w[0] : T.x, wz = w ? w[1] : T.z;
    const dw = Math.hypot(wx - P.x, wz - P.z) || 1e-6;
    // How far is left to go, corner by corner, and whether that's still coming down.
    let rest = dw;
    if (w) {
      let ax = wx, az = wz;
      for (let k = T.k + 1; k <= W.length; k++) { const b = W[k] ?? [T.x, T.z]; rest += Math.hypot(b[0] - ax, b[1] - az); ax = b[0]; az = b[1]; }
    }
    if (rest < T.best - 0.05) { T.best = rest; T.since = 0; }
    else if ((T.since += dt) > (foot && !T.drag && T.tries < 2 ? 0.7 : 1.4)) {
      // Held up (a beast in the gateway, someone in the door) or out of way: look again from here, twice, before
      // giving up.
      if (foot && !T.drag && T.tries < 2) { T.tries++; this.plan(T, stop, true); T.best = Infinity; T.since = 0; return STILL; }
      // Stuck short of someone (a wall, a fence) but within earshot: they still come over to talk.
      const a = T.agent && this.agent(T.agent), sp = T.work && this.spot(T.work);
      this.target = null;
      if (T.companion) this.moments.tell("The path’s a little crowded. Try a step to the side.");
      else if (a && a.near < 6) this.openCard(a);
      else if (sp && Math.hypot(sp.x - P.x, sp.z - P.z) < WORK_KEEP - 2) this.openWork(T.work);
      return STILL;
    }
    if (!foot) return [(wx - P.x) / dw, (wz - P.z) / dw, clamp((d - stop) / 3 + 0.15, 0, 1), false];
    // Brake to pull up on the spot, and ease off for a sharp corner.
    const top = T.run ? MODES.walk.run : MODES.walk.top;
    let v = Math.sqrt(2 * BRAKE * Math.max(rest - stop, 0)) + 0.5;
    if (w) {
      const n = W[T.k + 1] ?? [T.x, T.z], nx = n[0] - wx, nz = n[1] - wz, nl = Math.hypot(nx, nz) || 1e-6;
      const turn = ((wx - P.x) * nx + (wz - P.z) * nz) / (dw * nl), vc = top * (0.4 + 0.6 * Math.max(turn, 0));
      v = Math.min(v, Math.sqrt(vc * vc + 2 * BRAKE * dw));
    }
    return [(wx - P.x) / dw, (wz - P.z) / dw, clamp(v / top, 0, 1), !!T.run];
  }
  // A way on foot to the target round walls, houses, fences and water: A* over a grid of the ground between, the
  // turns pulled taut into the corners to make for (none when the way is straight). If there's no way there, the way
  // to the nearest spot that can be reached, and the target is marked lost. `crowd` counts people and beasts too.
  plan(T, stop, crowd) {
    const P = this.P, r = MODES.walk.r;
    T.path = []; T.k = 0; T.look = 0; T.tries ??= 0; T.crowd = crowd;
    // Somewhere no one can stand (a roof, a hedge, a wall): the nearest spot beside it that someone could.
    if (!T.agent && !T.ride && !this.stand(T.x, T.z, r, crowd)) {
      const [x, z] = this.free(T.x, T.z);
      // Work on a table: step right up to its edge, not the usual distance short of it.
      if (T.work) T.stop = stop = Math.max(0.2, stop - Math.hypot(x - T.x, z - T.z));
      T.x = x; T.z = z;
    }
    const short = Math.max(stop - 0.3, 0);
    if (this.line(P.x, P.z, T.x, T.z, short, crowd)) return;
    const span = Math.max(Math.abs(T.x - P.x), Math.abs(T.z - P.z)) + 2 * PLAN.margin;
    const h = Math.max(PLAN.fine, span / PLAN.cells), n = Math.ceil(span / h) + 1, N = n * n;
    const x0 = (P.x + T.x) / 2 - (n * h) / 2, z0 = (P.z + T.z) / 2 - (n * h) / 2;
    const G = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), seen = new Int8Array(N), shut = new Uint8Array(N);
    const cx = c => x0 + ((c % n) + 0.5) * h, cz = c => z0 + (((c / n) | 0) + 0.5) * h;
    const pass = c => {
      if (!seen[c]) seen[c] = this.stand(cx(c), cz(c), r * 0.8, crowd) ? 1 : -1;
      return seen[c] > 0;
    };
    const s = clamp(Math.floor((P.z - z0) / h), 0, n - 1) * n + clamp(Math.floor((P.x - x0) / h), 0, n - 1);
    const reach = Math.max(stop, h * 0.75), heap = new Heap();
    seen[s] = 1; G[s] = 0; heap.push(0, s);
    let best = s, bh = Infinity, goal = -1, spent = 0;
    while (heap.size && spent < PLAN.budget) {
      const c = heap.pop();
      if (shut[c]) continue;
      shut[c] = 1; spent++;
      const dT = Math.hypot(cx(c) - T.x, cz(c) - T.z);
      if (dT < bh) { bh = dT; best = c; }
      if (dT <= reach) { goal = c; break; }
      const ci = c % n, cj = (c / n) | 0;
      for (const [di, dj] of STEPS) {
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const m = j * n + i;
        if (shut[m] || !pass(m)) continue;
        // No cutting a corner past the end of a wall.
        if (di && dj && (!pass(cj * n + i) || !pass(j * n + ci))) continue;
        const g = G[c] + (di && dj ? Math.SQRT2 : 1) * h;
        if (g < G[m]) { G[m] = g; from[m] = c; heap.push(g + 1.4 * Math.hypot(cx(m) - T.x, cz(m) - T.z), m); }
      }
    }
    T.lost = goal < 0;
    // Walk back from the end, keeping only the cells where the way turns.
    const turns = [];
    let c = goal >= 0 ? goal : best, pd = null;
    if (!T.lost) turns.push([T.x, T.z]);
    while (c !== s && c >= 0) {
      const p = from[c];
      if (p < 0) break;
      const d = (c % n) - (p % n) + 3 * (((c / n) | 0) - ((p / n) | 0));
      if (d !== pd) turns.push([cx(c), cz(c)]);
      pd = d; c = p;
    }
    turns.reverse();
    // Pull the way taut: from each corner, straight on to the furthest turn in sight.
    let ax = P.x, az = P.z, i = 0;
    while (i < turns.length) {
      let j = i;
      while (j + 1 < turns.length && this.line(ax, az, turns[j + 1][0], turns[j + 1][1], 0, crowd)) j++;
      if (j === turns.length - 1 && !T.lost) break;
      T.path.push(turns[j]);
      ax = turns[j][0]; az = turns[j][1]; i = j + 1;
    }
  }
  // Whether someone of radius r could stand at (x, z); `crowd` counts the people and beasts close by too.
  stand(x, z, r, crowd = false) {
    if (this.footing("wade", x, z) == null || this.solids.hit(x, z, r)) return false;
    if (crowd) for (const b of this.bodyList) if (Math.hypot(x - b[0], z - b[1]) < r + b[2]) return false;
    return true;
  }
  control(dt) {
    // The first frame after the map closes has no elapsed time. Keep the previous velocity.
    if (!dt) return;
    const P = this.P;
    const [ix, iz, mag, run] = this.frozen ? STILL : this.intent(dt);
    if (P.seat) return;
    const x0 = P.x, z0 = P.z;
    if (P.mode === "walk") this.walk(dt, ix, iz, mag, run);
    else this.steer(dt, ix, iz, mag);
    const dist = Math.hypot(P.x - x0, P.z - z0);
    P.speed = P.mode === "walk" ? dist / Math.max(dt, 1e-4) : P.speed;
    P.y = damp(P.y, P.ty, 18, dt);
    const g = P.mode === "walk" && !this.inside && this.deck(P.x, P.z) == null ? this.at(P.x, P.z) : null;
    P.wet = g ? clamp((0.3 - g.W) / (0.3 - WADE), 0, 1) : 0;
    // The ponds answer whoever wades in: colour blooms out from their feet, and lingers a while after they step out.
    const wd = this.wade;
    if (P.wet > 0.15) {
      if (wd[2] < 0.02) { wd[0] = P.x; wd[1] = P.z; wd[3] = 2; }
      wd[0] = damp(wd[0], P.x, 1.5, dt); wd[1] = damp(wd[1], P.z, 1.5, dt);
      wd[2] = Math.min(1, wd[2] + dt / 2.5); wd[3] = Math.min(15, wd[3] + dt * 1.6);
    } else if (wd[2] > 0) wd[2] = Math.max(0, wd[2] - dt / 10);
    // The feet keep to the ground: the stride turns over exactly as fast as the ground goes by (see walkStride), and
    // lengthens into a run as the pace picks up.
    if (P.mode === "walk") {
      P.amp = damp(P.amp, clamp(P.speed / 0.8, 0, 1), 10, dt);
      P.run = damp(P.run, clamp((P.speed - 1.6) / 3.4, 0, 1), 6, dt);
      P.gait += (dist * TAU) / (walkStride(P.run * P.amp) * Math.max(P.amp, 0.3));
    } else if (P.mode === "bike") {
      P.wheel += dist / 0.33; P.crank += dist * 1.2;
      P.lean = damp(P.lean, clamp(-P.yawRate * P.speed * 0.04, -0.3, 0.3), 6, dt);
    } else if (P.mode === "pony") {
      P.amp = damp(P.amp, clamp(P.speed / 0.6, 0, 1), 6, dt);
      P.run = damp(P.run, clamp((P.speed - 2.2) / 3, 0, 1), 4, dt);
      P.gait += (dist * TAU) / (strideFor("pony", P.run) * Math.max(P.amp, 0.3));
    } else {
      P.rowing = P.speed > 0.2 || Math.abs(P.yawRate) > 0.1 || mag > 0;
      if (P.rowing) P.row += dt * TAU * 0.9;
    }
    // Lean into a climb and set the feet to the lie of the land.
    if (P.mode === "walk" || P.mode === "pony") {
      slopeAt(this.under, P.x, P.z, P.yaw, LIE, P.mode === "pony" ? 0.8 : 0.35);
      P.gx = damp(P.gx, LIE.gx, 8, dt); P.gz = damp(P.gz, LIE.gz, 8, dt);
    }
    // Glance at whoever is close by.
    let look = 0, best = 6;
    for (const a of this.life.agents) {
      const d = Math.hypot(a.x - P.x, a.z - P.z), rel = wrap(Math.atan2(a.x - P.x, a.z - P.z) - P.yaw);
      if (d < best && Math.abs(rel) < 1.7) { best = d; look = clamp(rel, -0.9, 0.9); }
    }
    P.headYaw = damp(P.headYaw, look, 5, dt);
    return mag > 0;
  }
  // On foot: steer the velocity itself, so stops and turns are quick.
  walk(dt, ix, iz, mag, run = false) {
    const P = this.P, M = MODES.walk, top = (run ? M.run : M.top) * (1 - 0.4 * P.wet), wx = ix * mag * top, wz = iz * mag * top;
    const ax = wx - P.vx, az = wz - P.vz, al = Math.hypot(ax, az), lim = M.acc * dt;
    if (al > lim) { P.vx += (ax / al) * lim; P.vz += (az / al) * lim; } else { P.vx = wx; P.vz = wz; }
    const sp = Math.hypot(P.vx, P.vz);
    if (sp < 1e-3) { P.vx = P.vz = 0; return; }
    P.yaw = wrap(P.yaw + clamp(wrap(Math.atan2(P.vx, P.vz) - P.yaw), -M.turn * dt, M.turn * dt));
    const x0 = P.x, z0 = P.z;
    this.move(P.vx * dt, P.vz * dt);
    P.vx = (P.x - x0) / dt; P.vz = (P.z - z0) / dt;
  }
  // Bicycles, ponies and boats keep a heading and turn towards where the visitor points them.
  steer(dt, ix, iz, mag) {
    const P = this.P, M = MODES[P.mode];
    let want = 0;
    P.yawRate = 0;
    if (mag > 0.01) {
      const err = wrap(Math.atan2(ix, iz) - P.yaw);
      const rate = M.turn * (P.mode === "boat" ? clamp(0.45 + P.speed / 2, 0.45, 1) : clamp(P.speed / 2.2, 0.3, 1));
      const turn = clamp(err, -rate * dt, rate * dt);
      P.yaw = wrap(P.yaw + turn); P.yawRate = turn / dt;
      want = M.top * mag * clamp(Math.cos(err), 0.15, 1);
    }
    const acc = want < P.speed ? M.acc * 2 : M.acc;
    P.speed += clamp(want - P.speed, -acc * dt, acc * dt);
    const step = P.speed * dt;
    if (step < 1e-5) return;
    const f = this.move(Math.sin(P.yaw) * step, Math.cos(P.yaw) * step);
    if (f < 0.999) P.speed *= f > 0 ? 0.6 + 0.4 * f : 0.3;
  }
  // Move by (dx, dz), sliding round whatever is in the way. Returns how much of the move was made.
  move(dx, dz) {
    const P = this.P, r = MODES[P.mode].r, here = this.depth(P.x, P.z, r), full = Math.hypot(dx, dz) || 1;
    const mode = P.mode === "walk" ? "wade" : P.mode;
    const lost = this.footing(mode, P.x, P.z) == null, wet = lost ? this.at(P.x, P.z).W : 0;
    for (let k = 0; k < SLIDES.length; k++) {
      const [a, s] = SLIDES[k];
      let mx, mz;
      if (a === "x") { mx = dx; mz = 0; } else if (a === "z") { mx = 0; mz = dz; }
      else { const c = Math.cos(a), sn = Math.sin(a); mx = (dx * c + dz * sn) * s; mz = (dz * c - dx * sn) * s; }
      const x = P.x + mx, z = P.z + mz;
      let y = this.footing(mode, x, z);
      // Somewhere they shouldn't be (a teleport, a lost bridge): let them make for safer ground.
      if (y == null && lost) { const g = this.at(x, z), W = g.W; if (P.mode === "boat" ? W < wet && g.sea > 1 : W > wet) y = P.mode === "boat" ? WATER_Y : this.ground(x, z); }
      if (y == null) continue;
      const d = this.depth(x, z, r);
      if (d > 1e-3 && d > here - 1e-4) continue;
      P.x = x; P.z = z; P.ty = y;
      return Math.hypot(mx, mz) / full;
    }
    return 0;
  }

  // ---- borrowing things ----
  mount(m) {
    const P = this.P;
    this.life.take(m);
    Object.assign(P, { mode: m.k, ride: m, x: m.x, z: m.z, yaw: m.yaw, speed: 0, vx: 0, vz: 0, lean: 0, amp: 0, run: 0, yawRate: 0, rowing: false });
    P.ty = this.footing(m.k, m.x, m.z) ?? (m.k === "boat" ? WATER_Y : this.ground(m.x, m.z));
    P.y = P.ty;
    this.target = null;
    this.say(m.k === "boat" ? "You take the oars." : m.k === "pony" ? "You climb onto the pony." : "You borrow the bicycle.");
  }
  dismount(spot) {
    const P = this.P, m = P.ride;
    if (!m) return;
    if (!spot) spot = P.mode === "boat" ? this.shore() : this.aside();
    if (!spot) return;
    this.life.leave(m, P.x, P.z, P.yaw);
    Object.assign(P, { mode: "walk", ride: null, x: spot[0], z: spot[1], speed: 0, vx: 0, vz: 0, lean: 0, amp: 0, run: 0, yawRate: 0, rowing: false });
    P.ty = this.footing("walk", P.x, P.z) ?? this.ground(P.x, P.z);
    if (m.k === "boat") P.y = P.ty;
    this.say(m.k === "boat" ? "You step ashore." : "You're on foot again.");
  }
  // A clear spot beside the visitor to step off onto.
  aside(fallback) {
    const P = this.P;
    for (const [lx, lz] of [[-1.1, 0], [1.1, 0], [-1.1, -0.7], [1.1, -0.7], [0, -1.5], [-1.5, 0.6], [1.5, 0.6]]) {
      const [x, z] = local(P, lx, lz);
      if (this.footing("walk", x, z) != null && this.depth(x, z, MODES.walk.r) < 1e-3) return [x, z];
    }
    return fallback ?? local(P, -1, 0);
  }
  // Dry land within a stride of the boat, preferring the way it points.
  shore() {
    const P = this.P;
    for (const r of [1.3, 1.9, 2.5, 3.1, 3.7]) {
      let best = null, cost = Infinity;
      for (let k = 0; k < 16; k++) {
        const a = P.yaw + (k / 16) * TAU, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
        if (this.footing("walk", x, z) == null || this.solids.hit(x, z, MODES.walk.r)) continue;
        const c = Math.abs(wrap(a - P.yaw));
        if (c < cost) { cost = c; best = [x, z]; }
      }
      if (best) return best;
    }
    return null;
  }
  // What E (or the yellow action slip) would do just now.
  action() {
    const P = this.P, E = this.errands;
    if (this.flight.flying) return this.flight.action();
    if (P.seat) return this.moments.shared();
    if (this.card === "postcard" || this.target?.companion) return null;
    if (E.along) return [`Stop following ${E.along.name}`, () => this.endRide()];
    if (P.mode === "walk") {
      if (this.card && this.agent(this.card)) return this.moments.action(this.card);
      const I = this.inside;
      if (I && P.z > I.front - 2.4 && Math.abs(P.x - I.hx) < 2.4) return ["Step back outside", () => this.leaveInside()];
      if (this.flight.near) return ["Fly the carpet", () => this.flight.takeOff()];
      if ((this.moments.waiting || this.moments.inviting) && !this.card) return this.moments.action();
      const m = this.life.rideNear(P.x, P.z);
      if (m && !(this.moments.greeting && m.id === "visitor-bike")) return [MOUNT[m.k], () => this.mount(m)];
      if (this.byStudy()) return [E.waiting().length ? "Read what’s waiting for you" : "Look in at your study", () => this.openStudy()];
      const s = this.spotNear(P.x, P.z, WORK_REACH);
      if (s && this.card !== workCard(s.id)) { const w = this.works.get(s.id); return [`${VERB[w.kind] ?? "Look at"} ${w.title}`, () => this.openWork(s.id)]; }
      const door = this.doorNear(P.x, P.z);
      if (door) return [`Step inside ${this.houses.get(door)?.place ?? "the house"}`, () => this.enterInside(door)];
      const c = !I && E.hit(P.x, P.z, 2.6);
      return c && this.card !== c.id ? [`Ask ${c.name} what’s in the parcel`, () => this.openErrand(c)] : this.moments.action();
    }
    if (P.mode === "boat") {
      const spot = this.shore();
      return spot ? [DISMOUNT.boat, () => this.dismount(spot)] : ["Row closer to the shore", null];
    }
    return [DISMOUNT[P.mode], () => this.dismount()];
  }
  act() {
    if (this.frozen) return;
    const a = this.action();
    if (a && a[1]) { a[1](); this.started = true; }
  }

  // ---- meeting the agents ----
  agent(id) { return this.life.agents.find(a => a.id === id); }
  // Stop beside an agent for a moment and they tell you what they're up to.
  meet(dt) {
    const P = this.P;
    if (P.seat || this.target?.companion || this.flight.flying || this.card === "postcard") return;
    this.still = P.speed < 0.6 ? this.still + dt : 0;
    let near = null;
    for (const a of this.life.agents) {
      if (a.near > 6) this.dismissed.delete(a.id);
      // Someone going by at the wheel can't stop to chat; when they're held up, they can.
      if (a.busy) continue;
      if (!near || a.near < near.near) near = a;
    }
    if (this.card) {
      if (this.card === STUDY_CARD) { if (Math.hypot(P.x - STUDY.x, P.z - STUDY.z) > 14) this.closeCard(); }
      else if (isErrand(this.card)) {
        // A courier's card stays up while they're in sight, and at the end of their round while the visitor is there too.
        const c = this.errands.courier(this.card), end = c?.chain.state === "done" ? c.chain.stops[c.chain.stops.length - 1]?.st : null;
        const near = c && (this.errands.along === c || (!c.gone && Math.hypot(c.x - P.x, c.z - P.z) < 22) || (end && Math.hypot(end.x - P.x, end.z - P.z) < 24));
        if (!near) this.closeCard();
      } else if (isWork(this.card)) {
        const sp = this.spot(this.card.slice(5));
        if (!sp || Math.hypot(sp.x - P.x, sp.z - P.z) > WORK_KEEP) this.closeCard();
      } else {
        const a = this.agent(this.card);
        if (!a || (a.near > 6 && !(this.passing(a) && P.speed < 0.6))) this.closeCard();
      }
    } else if (near && near.near < (P.mode === "walk" ? 3.2 : 4.2) && this.still > 0.35 && !this.dismissed.has(near.id)) {
      // On the way over to someone, their neighbours let you pass; on the way to another house, no one stops you.
      // Nor on the way to pick up a piece of work.
      if (!this.frozen && !this.target?.work && !this.moments.greeting && !this.moments.inviting && (this.target?.agent ?? near.id) === near.id) this.openCard(near);
    } else if (!this.frozen && !this.target && P.mode === "walk" && this.still > 0.5 && !this.dismissed.has(STUDY_CARD) && this.byStudy()) {
      // Pause on the study's step and what's in the tray is laid out for you.
      this.openStudy();
    }
    if (Math.hypot(P.x - STUDY.x, P.z - STUDY.z) > 12) this.dismissed.delete(STUDY_CARD);
  }
  // Whether the visitor is on the study's step or inside it.
  byStudy() {
    const L = studyLayout(STUDY), P = this.P, door = L.path[0] ?? L.wait;
    return Math.hypot(P.x - door[0], P.z - door[1]) < 2.6 || Math.hypot(P.x - L.inside[0], P.z - L.inside[1]) < 2.4;
  }
  passing(a) { return a.pilot || a.car || a.cycling || a.act === "play"; }
  // Head over to an agent (from their name tag), or open their card if they're already close.
  approach(id, run = false) {
    const a = this.agent(id);
    if (!a || this.flight.flying) return;
    this.dismissed.delete(id);
    if (a === this.moments.grep && this.moments.inviting) { this.moments.joinGrep(run); return; }
    if (a.near < 3.6 || (this.passing(a) && a.near < 11)) { this.target = null; this.openCard(a); return; }
    this.target = { x: a.x, z: a.z, stop: 2.3, agent: id, run, best: Infinity, since: 0 };
    this.started = true;
  }
  // A house is met through whoever works nearest its gate, its first agent; anyone else is just themselves.
  who(id) {
    const house = this.houses.has(id);
    return this.roster.find(r => (house ? r.station === id && r.slot === 0 : r.id === id));
  }
  // From a name: walk over to someone in sight, or go to their place first and then up to them.
  // (Someone whose part of the glen hasn't been laid down yet is, by definition, a long way off; so is anyone behind a wall.)
  async visit(id) {
    if (!this.ready || this.frozen) return;
    const d = this.who(id);
    if (!d) return;
    if (this.P.seat) this.moments.stand();
    const a = this.agent(d.id);
    if (a && a.near <= 16 && this.line(this.P.x, this.P.z, a.x, a.z, 2.3)) { this.reveal(); this.approach(d.id); }
    else await this.travel(d.id);
  }
  // Whether someone could walk straight from one spot to within `short` of another, with no wall, house or water in
  // between; `crowd` counts the people and beasts close by too.
  line(ax, az, bx, bz, short = 0, crowd = false) {
    const d = Math.hypot(bx - ax, bz - az), r = MODES.walk.r;
    for (let s = 0.5; s < d - short; s += 0.5) if (!this.stand(ax + ((bx - ax) / d) * s, az + ((bz - az) / d) * s, r, crowd)) return false;
    return true;
  }
  // Bring the glen into view and the keys back to walking.
  reveal() {
    if (!this.full) this.el.stage.scrollIntoView({ behavior: this.reduced.matches ? "auto" : "smooth", block: "start" });
    this.el.canvas.focus({ preventScroll: true });
  }
  // The house the visitor is standing by, if any.
  hereId() {
    let best = null, bd = 30;
    for (const id of this.houses.keys()) {
      const st = stationById(id), d = st ? Math.hypot(st.x - this.P.x, st.z - this.P.z) : Infinity;
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  // Mark the ground underfoot as seen, and any house close by as found.
  explore() {
    if (this.inside) return;
    const found = this.trail.visit(this.P.x, this.P.z);
    if (found?.length) { this.r.setFound(this.trail.found); this.map.sync(true); }
  }

  // ---- the window's own controls ----
  // How the picture is finished (?look=). The diorama sets each house down as a small block, so it stands further
  // back to see the whole of one.
  useLook(name) {
    this.r.setLook(name);
    const block = this.r.lookName === "diorama";
    this.zoomRange = block ? [0.6, 1.4] : ZOOM;
    this.zoomTo = block ? 0.7 : 1;
  }
  // Zoomed all the way out, one step further pulls right back off the glen to the whole fleet at dusk (map.js). A key
  // held down stops at the end rather than running on into it (held).
  zoomBy(dir, held = false) {
    const lo = this.zoomRange[0], end = () => this.zoomTo <= lo * 1.001;
    if (dir < 0 && end()) { if (!held) this.pullBack(); return; }
    this.zoomTo = clamp(this.zoomTo * 1.12 ** dir, ...this.zoomRange);
    this.syncZoom();
    if (dir < 0 && end()) this.pullHint();
  }
  pullBack() {
    this.pull = 0;
    if (this.map.ok && this.ready && !this.frozen && !this.map.isOpen) this.map.open({ dusk: true });
  }
  // Reaching the end says what one more step will do: a slip over the zoom for a moment, and once in a while, aloud.
  pullHint() {
    const z = this.el.zoom, now = performance.now();
    if (!this.map.ok) return;
    if (z) {
      z.classList.remove("is-pulling"); void z.offsetWidth; z.classList.add("is-pulling");
      clearTimeout(this.pullCue);
      this.pullCue = setTimeout(() => z.classList.remove("is-pulling"), 3600);
    }
    if (now - (this.pullSaid ?? -1e9) > 20000) { this.pullSaid = now; this.say("Zoom out once more to see the whole fleet at dusk."); }
  }
  // At either end of the zoom its button stays focusable but says it can go no further; zoom out, at its end, offers
  // the fleet at dusk instead.
  syncZoom() {
    const [lo, hi] = this.zoomRange;
    for (const b of this.zooms) {
      const out = +b.dataset.fleetZoom < 0, end = out ? this.zoomTo <= lo * 1.001 : this.zoomTo >= hi * 0.999, pull = out && end && this.map.ok;
      b.toggleAttribute("data-pull", pull);
      if (out) { const label = pull ? "See the whole fleet at dusk" : "Zoom out"; b.setAttribute("aria-label", label); b.title = label; }
      if (end && !pull) b.setAttribute("aria-disabled", "true");
      else b.removeAttribute("aria-disabled");
    }
    if (!this.zooms.some(b => b.hasAttribute("data-pull"))) { clearTimeout(this.pullCue); this.el.zoom?.classList.remove("is-pulling"); }
  }
  fullElement() { return document.fullscreenElement ?? document.webkitFullscreenElement ?? null; }
  // The whole screen if the browser will give it, otherwise the stage laid over the page (an iPhone has no element full screen).
  async toggleFull() {
    if (this.fullElement()) {
      // A screen still settling into full screen can bounce straight back if it's asked to leave (some hosts do); leaving waits for it.
      const wait = (this.fullCalm ?? 0) - performance.now();
      clearTimeout(this.fullLater);
      if (wait > 0) { this.fullLater = setTimeout(() => { if (this.alive && this.fullElement()) this.toggleFull(); }, wait); return; }
      try { await (document.exitFullscreen ?? document.webkitExitFullscreen).call(document); } catch { this.syncFull(); }
      return;
    }
    if (this.full) { this.setFull(null); return; }
    const s = this.el.stage, ask = s.requestFullscreen ?? s.webkitRequestFullscreen;
    if (ask && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
      this.fullCalm = performance.now() + 1200;
      try { await ask.call(s, { navigationUI: "hide" }); return; } catch {}
    }
    this.setFull("css");
  }
  syncFull() {
    this.fullCalm = performance.now() + 1000;
    if (this.fullElement() === this.el.stage) this.setFull("api");
    else if (this.full === "api") this.setFull(null);
    // The screen goes on resizing for a moment after the change; measure again once it has.
    clearTimeout(this.fullSettle);
    this.fullSettle = setTimeout(() => { if (this.alive) { this.layout(); this.wake(); } }, 400);
  }
  setFull(mode) {
    if (mode === this.full) return;
    const was = this.full;
    this.full = mode;
    this.root.classList.toggle("is-immersive", !!mode);
    document.documentElement.classList.toggle("fleet-immersive", mode === "css");
    const label = mode ? "Exit full screen" : "Full screen";
    if (this.el.fullLabel) this.el.fullLabel.textContent = label;
    if (this.el.full) this.el.full.title = label;
    // Everything outside the stage sleeps while it fills the screen, so Tab can't wander off behind it.
    if (mode && !was) {
      this.inerted = [];
      for (let n = this.el.stage; n.parentElement && n !== document.body; n = n.parentElement)
        for (const sib of n.parentElement.children) if (sib !== n && !sib.inert) { sib.inert = true; this.inerted.push(sib); }
    } else if (!mode) {
      for (const n of this.inerted ?? []) n.inert = false;
      this.inerted = null;
    }
    this.layout();
    this.wake();
  }

  // ---- the margins ----
  say(text) {
    const s = this.el.status;
    if (!s) return;
    s.textContent = "";
    clearTimeout(this.sayTimer);
    this.sayTimer = setTimeout(() => { s.textContent = text; }, 60);
  }
  // The card you get when you meet someone: a small slip of their house's paper with who they are, what they do now, and
  // a few gentle notes on the life they had before and the one they're making here.
  openCard(a) {
    const box = this.el.card, d = a.data, h = d.house;
    if (!box || this.card === a.id) return;
    this.card = a.id;
    a.waveT = this.t;
    const paper = make("div", "fleet-card__paper fleet-card__paper--agent");
    paper.tabIndex = 0;
    const house = make("p", "fleet-card__house");
    house.append(make("span", "fleet-card__house-name", h.name), ...dot(), h.count != null ? `${h.count.toLocaleString()} live here` : h.sub ?? "");
    paper.append(this.closeButton(`Leave ${d.name} be`), house, make("h2", "fleet-card__name", d.name), make("p", "fleet-card__now", d.now));
    this.moments.addStory(paper, a);
    const notes = make("dl", "fleet-card__notes");
    NOTES.forEach(([key, label], i) => {
      if (!d[key]) return;
      const row = make("div", "fleet-card__note");
      row.style.setProperty("--i", i);
      row.append(make("dt", null, label), make("dd", null, d[key]));
      notes.append(row);
    });
    paper.append(notes);
    if (h.link) { const l = make("a", "fleet-card__link", h.link.label); l.href = h.link.href; paper.append(l); }
    // The action slip travels with the card, outside the scrolling story.
    box.replaceChildren(paper, this.el.hint);
    this.hint();
    box.style.setProperty("--paper", h.paper);
    box.style.setProperty("--tilt", `${((a.id.charCodeAt(0) * 7 + a.id.length * 13) % 9 - 4) * 0.4}deg`);
    box.hidden = false;
    paper.addEventListener("scroll", () => this.more(), { passive: true });
    this.more();
    this.say(`${d.name}. ${d.now}${this.hintText ? ` ${this.hintText}.` : ""}`);
  }
  // With more on the card than shows, its foot fades into the paper (fleet.css) until it's read to the end.
  more() {
    const box = this.el.card, p = box?.firstElementChild;
    if (!p || box.hidden) return;
    box.classList.toggle("is-more", p.scrollHeight - p.scrollTop - p.clientHeight > 4);
    box.style.setProperty("--gutter", `${p.offsetWidth - p.clientWidth}px`);
    this.clear();
  }
  // A card over the window would hide the meeting, so the view moves to keep it in the clear: up above a phone's
  // sheet, or left of a card that crowds it from the side (one that leaves room enough isn't followed).
  clear() {
    const box = this.el.card, win = this.el.window?.getBoundingClientRect();
    let up = 0, left = 0, cover = null;
    if (box && !box.hidden && win && win.height > 1) {
      const c = box.getBoundingClientRect(), x = win.left + win.width / 2, k = this.el.canvas.getBoundingClientRect();
      cover = [c.left - k.left, c.top - k.top, c.right - k.left, c.bottom - k.top];
      if (c.left < x && c.right > x) up = clamp(win.height / 2 - (c.top - win.top) * 0.6, 0, win.height * 0.3);
      else if (c.left >= x) left = clamp(x + Math.min((c.left - win.left) / 2, 10 * this.r.ppu) - c.left, 0, win.width * 0.3);
    }
    this.liftTo = up; this.slideTo = left; this.cardBox = cover;
    // A phone's tools step aside while its sheet is up (fleet.css), leaving their corner to the names it rose to.
    this.toolsAway = !!(cover && this.el.tools && getComputedStyle(this.el.tools).visibility === "hidden");
  }
  closeCard(dismiss = false) {
    if (dismiss && this.card) this.dismissed.add(this.card);
    this.card = null; this.liftTo = 0; this.slideTo = 0; this.cardBox = null; this.toolsAway = false;
    const box = this.el.card;
    if (box && this.el.hint?.parentElement === box) {
      box.before(this.el.hint);
      this.el.hint.hidden = true;
      this.hintText = null; this.hintClock = 0;
    }
    if (box && !box.hidden) { box.hidden = true; box.replaceChildren(); box.classList.remove("is-more"); }
  }
  // Lay a card that isn't an agent's into the same box. Drawn again as things change, it keeps its place in the reading.
  showCard(paper, col, tilt, fresh) {
    const box = this.el.card, top = fresh ? 0 : box.firstElementChild?.scrollTop ?? 0;
    box.replaceChildren(paper);
    box.style.setProperty("--paper", col);
    box.style.setProperty("--tilt", `${tilt}deg`);
    box.hidden = false;
    paper.scrollTop = top;
    paper.addEventListener("scroll", () => this.more(), { passive: true });
    this.more();
  }
  // Which of the card's buttons has the keys, so it can have them back once the card is drawn again.
  focusKey(box) {
    const a = document.activeElement;
    return a && box.contains(a) ? a.dataset?.key ?? "close" : null;
  }
  refocus(box, key) {
    if (key) (box.querySelector(`[data-key="${key}"]`) ?? box.querySelector(".fleet-card__close"))?.focus({ preventScroll: true });
  }
  closeButton(text) {
    const b = make("button", "fleet-card__close", text);
    b.type = "button"; b.dataset.key = "close";
    b.addEventListener("click", () => { this.closeCard(true); this.el.canvas.focus({ preventScroll: true }); });
    return b;
  }

  // ---- the work in the rooms ----
  spot(id) { return this.spots.find(s => s.id === id) ?? null; }
  // The nearest piece of work within reach of a point, on the same floor.
  spotNear(x, z, reach) {
    let best = null, bd = reach;
    for (const s of this.spots) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bd && Math.abs(s.y - this.P.y) < 2.2) { bd = d; best = s; }
    }
    return best;
  }
  // Walk over to a piece of work, or pick it up if it's already in reach.
  goWork(id, run = false) {
    const s = this.spot(id);
    if (!s) return;
    this.dismissed.delete(workCard(id));
    if (Math.hypot(s.x - this.P.x, s.z - this.P.z) < WORK_REACH && this.P.mode === "walk") { this.openWork(id); return; }
    this.endRide(true);
    this.target = { x: s.x, z: s.z, stop: 1.3, work: id, run, best: Infinity, since: 0 };
    this.started = true;
  }
  // A piece of work, picked up and read: where it lay, what it is, who in the house had a hand in it, and whose it is.
  openWork(id) {
    const w = this.works.get(id), h = w && this.houses.get(w.house), box = this.el.card;
    if (!w || !h || !box) return;
    const key = workCard(id);
    if (this.card !== key) { this.closeCard(); this.card = key; }
    this.dismissed.delete(key);
    this.leanAt = this.spot(id);
    const paper = make("div", `fleet-card__paper fleet-work fleet-work--${w.kind}`), house = make("p", "fleet-card__house");
    house.append(make("span", "fleet-card__house-name", h.name), ...dot(), w.where);
    paper.append(this.closeButton(w.kind === "photos" ? "Put them down" : "Put it down"), house, make("h2", "fleet-card__name", w.title));
    if (w.dek && w.kind !== "app") paper.append(make("p", "fleet-card__role", w.dek));
    paper.append(this.workBody(w));
    // Who in the house had a hand in it, each a short walk away.
    if (w.credits?.length) {
      const list = make("ul", "fleet-work__credits");
      for (const [aid, text] of w.credits) {
        const r = this.roster.find(o => o.id === aid);
        if (!r) continue;
        const li = make("li"), go = make("button", "fleet-card__mate", r.name);
        go.type = "button"; go.dataset.key = `mate-${aid}`;
        go.addEventListener("click", () => { this.approach(aid); this.el.canvas.focus({ preventScroll: true }); });
        li.append(go, make("span", "fleet-card__doing", text));
        list.append(li);
      }
      paper.append(make("p", "fleet-card__label", w.kind === "photos" ? "No agents" : "The agents’ part"), list);
    }
    paper.append(make("p", "fleet-work__by", w.by));
    // Some of it is on its way round the houses right now, in a courier's satchel.
    const ch = w.errand && this.errands.chain(w.errand);
    if (ch && ch.state !== "done") {
      const c = ch.courier, line = make("p", "fleet-work__post");
      line.append(c && !c.gone ? `${c.name} is carrying ${ch.title.charAt(0).toLowerCase() + ch.title.slice(1)} round the houses: ${ch.status || "on the way"}.` : `${ch.title}: ${ch.status || "on its way"}.`);
      if (ch.state === "waiting") {
        const go = make("button", "fleet-study__ride", "Go to your study");
        go.type = "button"; go.dataset.key = "study";
        go.addEventListener("click", () => { this.goStudy(); this.el.canvas.focus({ preventScroll: true }); });
        line.append(" ", go);
      }
      paper.append(line);
    }
    if (w.link?.href) { const l = make("a", "fleet-card__link", w.link.label ?? "Read it"); l.href = w.link.href; paper.append(l); }
    this.showCard(paper, h.paper, ((id.length * 7) % 5 - 2) * 0.5, true);
    this.say(`${w.title}, ${lower(w.where)}. ${w.by}`);
  }
  // What's on the page itself: a cover and a line for each memo, the report's chapters, the app at work, the prints.
  workBody(w) {
    const pic = (it, cls, size) => {
      const img = make("img", cls);
      img.src = it.img; img.alt = it.alt ?? ""; img.loading = "lazy"; img.decoding = "async"; img.width = size[0]; img.height = size[1];
      if (it.tones) img.style.background = `linear-gradient(${it.tones.join(", ")})`;
      return img;
    };
    if (w.kind === "app") {
      const box = make("div", "fleet-work__app");
      if (w.figure?.img) {
        const fig = make("figure", "fleet-work__figure");
        fig.append(pic(w.figure, "fleet-work__shot", [640, 400]));
        if (w.figure.caption) fig.append(make("figcaption", null, w.figure.caption));
        box.append(fig);
      }
      for (const t of w.lines ?? []) box.append(make("blockquote", "fleet-work__quote", t));
      if (w.dek) { const from = make("p", "fleet-work__from"); from.append("From ", make("cite", null, w.dek)); box.append(from); }
      return box;
    }
    if (w.kind === "photos") {
      const grid = make("ul", "fleet-work__prints");
      for (const it of w.items ?? []) { const li = make("li"); li.append(pic(it, null, [320, 240])); grid.append(li); }
      return grid;
    }
    const list = make(w.kind === "report" ? "ol" : "ul", `fleet-work__items fleet-work__items--${w.kind}`);
    for (const it of w.items ?? []) {
      const li = make("li"), a = make("a", "fleet-work__title", it.title);
      a.href = it.href;
      if (w.kind === "issue") li.append(pic({ ...it, alt: "" }, "fleet-work__cover", [320, 200]));
      const text = make("div", "fleet-work__text");
      text.append(a);
      if (it.line) text.append(make("p", "fleet-work__line", it.line));
      li.append(text);
      list.append(li);
    }
    return list;
  }

  // ---- the study and the errands ----
  // The study's card: what's in the tray waiting for the say-so, and how the rest of the day's work is getting on.
  openStudy(tell = true) {
    if (!this.el.card) return;
    if (this.card !== STUDY_CARD) { this.closeCard(); this.card = STUDY_CARD; }
    this.dismissed.delete(STUDY_CARD);
    this.drawStudy(true);
    const n = this.errands.waiting().length;
    if (tell) this.say(n ? `${n === 1 ? "One thing" : `${n} things`} waiting for your say-so.` : "Nothing waiting for your say-so just now.");
  }
  drawStudy(fresh = false) {
    const box = this.el.card, E = this.errands;
    if (!box || this.card !== STUDY_CARD) return;
    const keep = this.focusKey(box), paper = make("div", "fleet-card__paper fleet-study");
    const chains = E.chains.filter(ch => ch.kind === "sayso"), waiting = chains.filter(ch => ch.state === "waiting").length;
    const house = make("p", "fleet-card__house");
    house.append(make("span", "fleet-card__house-name", "Suff’s study"), ...dot(), waiting ? `${waiting} waiting` : "nothing waiting");
    paper.append(this.closeButton("Leave the tray"), house, make("h2", "fleet-card__name", "The say-so"));
    if (E.intro) paper.append(make("p", "fleet-card__role", E.intro));
    // What's waiting first, then what's on its way here, then what's already gone on. Something just signed keeps
    // its place at the top a while, so the signature is seen going on rather than the card reshuffling under the pen.
    const order = { waiting: 0, arriving: 1, queued: 1, back: 2, road: 3, working: 3, signed: 4, done: 5, later: 6 }, now = performance.now();
    const rank = ch => (now - (this.stamps.get(ch.id) ?? -Infinity) < 8000 ? -1 : order[ch.state] ?? 3);
    for (const ch of chains.slice().sort((a, b) => rank(a) - rank(b))) paper.append(this.chainBox(ch, true));
    const routine = E.chains.filter(ch => ch.kind !== "sayso");
    if (routine.length) {
      const list = make("ul", "fleet-study__routine");
      for (const ch of routine) {
        const li = make("li", ch.state === "later" ? "is-later" : null);
        li.append(make("span", "fleet-study__who", ch.title), ...dot(), ch.status || "on its rounds");
        list.append(li);
      }
      paper.append(make("p", "fleet-card__label", "Small favours, no say-so needed"), list);
    }
    this.showCard(paper, "#efe6d2", -0.6, fresh);
    this.refocus(box, keep);
  }
  // One piece of work: where it has been, where it is now and where it goes next. In the study, the say-so itself.
  chainBox(ch, study) {
    const E = this.errands, c = ch.courier, box = make("section", `fleet-study__chain is-${ch.state}`), routine = ch.kind === "routine", later = ch.state === "later";
    if (study) { box.setAttribute("aria-label", ch.title); box.append(make("h3", "fleet-study__title", ch.title)); }
    const prev = ch.stops[ch.at - 1], signed = ch.parcel.look.signed && ch.study >= 0;
    const status = make("p", "fleet-study__status", ch.status || upper(ch.state));
    if (ch.revised) status.append(...dot(), ch.revised === 1 ? "sent back once" : `sent back ${ch.revised} times`);
    box.append(status);
    // The decision (or the signature) comes straight under where the work stands, ahead of the record of who did what.
    if (study && ch.state === "waiting" && !ch.verdict) {
      const row = make("div", "fleet-study__sayso"), yes = make("button", "fleet-study__sign", "Give the say-so"), no = make("button", "fleet-study__back", `Send it back to ${prev?.name ?? "them"}`);
      yes.type = no.type = "button"; yes.dataset.key = `sign-${ch.id}`; no.dataset.key = `back-${ch.id}`;
      yes.addEventListener("click", () => this.giveSayso(ch.id));
      no.addEventListener("click", () => this.sendBack(ch.id));
      row.append(yes, no);
      box.append(row);
    }
    if (signed && !routine) box.append(this.stamp(ch));
    const steps = make("ol", "fleet-study__stops");
    ch.stops.forEach((s, i) => {
      const k = routine || later ? 2 : i < ch.passed ? 0 : i === ch.passed && ch.state !== "done" ? 1 : 2, li = make("li", ["is-done", "is-run", "is-next"][k]);
      li.append(quiet(make("span", "fleet-study__mark", ["✓", "›", "·"][k])), make("span", "sr-only", routine ? "" : ["Done: ", "Now: ", "Next: "][k]));
      li.append(make("span", "fleet-study__who", s.study ? "Your say-so" : s.name));
      if (s.makes) li.append(make("span", "fleet-study__makes", s.makes));
      steps.append(li);
    });
    box.append(steps);
    if (!study && ch.state === "waiting") {
      const go = make("button", "fleet-study__ride", "Go to your study");
      go.type = "button"; go.dataset.key = `study-${ch.id}`;
      go.addEventListener("click", () => { this.goStudy(); this.el.canvas.focus({ preventScroll: true }); });
      box.append(go);
    } else if (c && !c.gone && ch.state !== "waiting") {
      const b = make("button", "fleet-study__ride", E.along === c ? `Stop following ${c.name}` : `Ride along with ${c.name}`);
      b.type = "button"; b.dataset.key = `ride-${ch.id}`;
      b.addEventListener("click", () => { if (E.along === c) this.endRide(); else this.rideAlong(c.id); this.el.canvas.focus({ preventScroll: true }); });
      box.append(b);
    }
    if (ch.state === "done" && ch.end?.href) { const l = make("a", "fleet-card__link", ch.end.label ?? "Read it"); l.href = ch.end.href; box.append(l); }
    return box;
  }
  // The signature on the parcel, written out once as the say-so is given (held still for anyone who asks for less motion).
  stamp(ch) {
    const s = make("p", "fleet-study__stamp"), ink = quiet(make("span", "fleet-study__ink")), t0 = this.stamps.get(ch.id);
    s.append(ink, make("span", "fleet-study__signed", "Signed today"));
    if (t0 != null && !this.reduced.matches) {
      const gone = performance.now() - t0;
      if (gone < 1600) { ink.classList.add("is-signing"); ink.style.animationDelay = `${-Math.round(gone)}ms`; }
    }
    return s;
  }
  giveSayso(id) {
    const ch = this.errands.chain(id);
    if (!ch) return;
    this.stamps.set(id, performance.now());
    if (!this.errands.sayso(id)) { this.stamps.delete(id); return; }
    this.sound.cue("sayso");
    const next = ch.stops[ch.at + 1];
    this.say(next ? `Signed. ${ch.courierName} takes it on to ${next.name}.` : "Signed.");
    this.drawStudy();
  }
  sendBack(id) {
    const ch = this.errands.chain(id), prev = ch?.stops[ch.at - 1];
    if (!ch || !this.errands.sendBack(id)) return;
    this.sound.cue("back");
    this.say(`${ch.courierName} takes it back to ${prev?.name ?? "them"} for another go.`);
    this.drawStudy();
  }
  // A courier's card: who they are, what they're carrying, and how far along it is.
  openErrand(c) {
    if (!this.el.card || !c || c.gone) return;
    if (this.card !== c.id) { this.closeCard(); this.card = c.id; }
    this.dismissed.delete(c.id);
    this.drawErrand(true);
    this.say(`${c.name}, carrying “${c.chain.title}”. ${upper(c.chain.status || "on the way")}.`);
  }
  drawErrand(fresh = false) {
    const box = this.el.card, c = isErrand(this.card) && this.errands.courier(this.card);
    if (!box || !c) return;
    const ch = c.chain, keep = this.focusKey(box), paper = make("div", "fleet-card__paper fleet-study");
    const house = make("p", "fleet-card__house");
    house.append(make("span", "fleet-card__house-name", "The post"), ...dot(), { routine: "a small favour", round: "on the rounds" }[ch.kind] ?? "for the say-so");
    const role = ch.kind === "round" ? (ch.does === "lamps" ? "Lighting the lantern on every house’s shelf post" : "Leaving the overnight letter on every house’s shelf") : `Carrying “${ch.title}” between the houses`;
    paper.append(this.closeButton(`Let ${c.name} get on`), house, make("h2", "fleet-card__name", c.name), make("p", "fleet-card__role", role), this.chainBox(ch, false));
    this.showCard(paper, "#f2e2da", 0.8, fresh);
    this.refocus(box, keep);
  }
  // Walk up to the study's door, or open the tray if already there.
  goStudy(run = false) {
    if (this.inside) { this.travelStudy(); return; }
    if (this.byStudy()) { this.openStudy(); return; }
    const d = studyLayout(STUDY).stand;
    this.dismissed.delete(STUDY_CARD);
    this.endRide(true);
    this.target = { x: d[0], z: d[1], stop: this.P.mode === "walk" ? 0.5 : 1.6, study: true, run, best: Infinity, since: 0 };
    this.started = true;
  }
  // Something happened to a piece of work: redraw whatever card shows it, and see a ride-along through.
  onErrand(kind, ch) {
    const E = this.errands, c = ch.courier;
    this.sound.cue(kind, ch);
    if (c && E.along === c) {
      if (kind === "waiting") {
        this.endRide(true);
        this.openStudy(false);
        this.say(`${c.name} leaves it in your tray and waits on the porch for your say-so.`);
        return;
      }
      if (kind === "delivered") { this.endRide(true); this.say(`${c.name} hands it to ${ch.stops[ch.stops.length - 1].name}.`); }
    }
    if (this.card === STUDY_CARD) this.drawStudy();
    else if (c && this.card === c.id) this.drawErrand();
  }
  // Name tags float over the agents in view; each one is a way to go and say hello. Up to three people share a yard, so
  // a tag that would cover a nearer one's rises clear of it on a longer string, and one with nowhere to go waits its turn.
  tags(dt = 0) {
    const box = this.el.tags;
    if (!box) return;
    const w = this.r.win, pt = this.pt, seen = new Set(), f = w.soft / 2, mx = Math.max(24, f), up = [];
    for (const a of this.life.agents) {
      // A gathering's people are many and close together: only those the visitor is among get a name over them.
      if (a.scene && a.near > 11) continue;
      // A passing rider can be invited over without chasing them down the lane.
      if (a.busy && (!this.passing(a) || a.near > 7)) continue;
      let el = this.tagEls.get(a.id);
      if (!el) {
        el = make("button", "fleet-tag", a.data.name);
        el.type = "button"; el.hidden = true; el.lift = 0;
        el.style.setProperty("--paper", a.data.house.paper);
        el.setAttribute("aria-label", `Go over to ${a.data.name}, who ${lower(a.data.now)}`);
        const id = a.id;
        el.addEventListener("click", () => { this.approach(id); this.el.canvas.focus({ preventScroll: true }); });
        box.append(el);
        this.tagEls.set(a.id, el);
      }
      seen.add(a.id);
      this.r.project(a.x, a.y + a.head + 0.45, a.z, pt);
      // Only over someone standing clear of the window's fading edge.
      const show = this.winScale > 0.98 && this.card !== a.id && pt.w > 0 && pt.x > w.x + mx && pt.x < w.x + w.w - mx && pt.y > w.y + Math.max(30, f) && pt.y < w.y + w.h - f;
      if (show) up.push({ a, el, x: pt.x, y: pt.y });
      else if (!el.hidden) el.hidden = true;
    }
    // The work in the room the visitor is standing in (or right beside them) gets a tag of its own.
    const P = this.P, inside = this.inside ? this.inside.room : this.cutK > 0.5 ? this.room : null, far = this.inside ? 13 : 9;
    for (const s of this.spots) {
      const key = workCard(s.id), d = Math.hypot(s.x - P.x, s.z - P.z), wk = this.works.get(s.id);
      if (!(d < 3 || (inside && d < far && this.roomAt(s.x, s.z, 0.2) === inside)) || this.card === key || P.mode !== "walk") continue;
      let el = this.tagEls.get(key);
      if (!el) {
        el = make("button", "fleet-tag fleet-tag--work", wk.title);
        el.type = "button"; el.hidden = true; el.lift = 0;
        el.style.setProperty("--paper", this.houses.get(wk.house)?.paper ?? "#efe6d2");
        el.setAttribute("aria-label", `${VERB[wk.kind] ?? "Look at"} ${wk.title}, ${lower(wk.where)}`);
        el.addEventListener("click", () => { this.goWork(s.id); this.el.canvas.focus({ preventScroll: true }); });
        box.append(el);
        this.tagEls.set(key, el);
      }
      seen.add(key);
      this.r.project(s.x, s.y + 0.25, s.z, pt);
      const show = this.winScale > 0.98 && pt.w > 0 && pt.x > w.x + mx && pt.x < w.x + w.w - mx && pt.y > w.y + Math.max(30, f) && pt.y < w.y + w.h - f;
      if (show) up.push({ a: { near: d + 1 }, el, x: pt.x, y: pt.y });
      else if (!el.hidden) el.hidden = true;
    }
    // From the souk gate you can see both the way to the grill and the rug waiting outside.
    const rug = this.flight.rug, away = Math.hypot(P.x - rug.x, P.z - rug.z);
    if (!this.inside && P.mode === "walk" && away < 11 && !this.flight.near && !this.card) {
      this.r.project(rug.x, this.flight.floor(rug.x, rug.z) + 1.35, rug.z, pt);
      if (pt.x > w.x + 26 && pt.x < w.x + w.w - 26 && pt.y > w.y + 55 && pt.y < w.y + w.h - 36) {
        let el = this.tagEls.get("carpet");
        if (!el) {
          el = make("button", "fleet-tag", "Fly the carpet");
          el.type = "button"; el.lift = 0;
          el.style.setProperty("--paper", "#f1e2c4");
          el.addEventListener("click", () => { this.flight.approach(); this.el.canvas.focus({ preventScroll: true }); });
          box.append(el); this.tagEls.set("carpet", el);
        }
        seen.add("carpet");
        up.push({ a: { near: 0 }, el, x: clamp(pt.x, w.x + 56, w.x + w.w - 56), y: pt.y });
      }
    }
    // Nearest first: each tag keeps its own place unless a nearer one is there already.
    up.sort((p, q) => p.a.near - q.a.near);
    const placed = [], over = [this.toolsAway ? null : this.toolsBox, this.cardBox].filter(Boolean), heads = new Map();
    const focus = this.cam.souk ? P : this.moments.inviting ? this.moments.grep : null;
    if (focus) {
      this.r.project(focus.x, focus.y, focus.z, pt);
      over.push([pt.x - 12, pt.y - 1.45 * this.r.ppu, pt.x + 12, pt.y]);
    }
    for (const { a, el, x, y } of up) {
      if (el.hidden) { el.hidden = false; el.lift = -1; }
      const tw = (el.tw ||= el.offsetWidth), th = (el.th ||= el.offsetHeight);
      let foot = y - 7;
      for (let k = 0; k <= placed.length; k++) {
        const r = placed.find(r => x - tw / 2 < r[2] + 6 && x + tw / 2 > r[0] - 6 && foot > r[1] - 3 && foot - th < r[3] + 3);
        if (!r) break;
        foot = r[1] - 4;
      }
      const lift = y - 7 - foot;
      // Nor does one hang half under the window's tools or an open card; it waits its turn.
      const under = over.some(b => x - tw / 2 < b[2] + 6 && x + tw / 2 > b[0] - 6 && foot - th < b[3] + 4 && foot > b[1] - 4);
      if (lift > 84 || !(tw > 0) || under) { el.hidden = true; continue; }
      placed.push([x - tw / 2, foot - th, x + tw / 2, foot]);
      el.lift = el.lift < 0 ? lift : el.lift + (lift - el.lift) * Math.min(1, dt * 10);
      const l = el.lift.toFixed(1);
      if (l !== el.l) { el.l = l; el.style.setProperty("--lift", `${l}px`); }
      el.style.transform = `translate(${x.toFixed(1)}px, ${(y - el.lift).toFixed(1)}px)`;
      if (a.id) heads.set(a.id, [x, foot - th]);
    }
    for (const [id, el] of this.tagEls) if (!seen.has(id)) { el.remove(); this.tagEls.delete(id); }
    this.says(box, heads, over);
  }
  // What the people at a gathering are saying to each other, in a few words over whoever is speaking (over their name,
  // if it's up). Only for the eye: they're talking among themselves, and a card has the same people's words to read.
  says(box, heads, over) {
    const w = this.r.win, pt = this.pt, f = w.soft / 2, keep = new Set(), placed = [];
    const lines = this.winScale > 0.98 && !this.frozen ? this.life.says(this.P, this.saying) : [];
    for (const s of lines) {
      let el = this.sayEls.get(s.id);
      if (!el) {
        el = quiet(make("p", "fleet-say"));
        box.append(el);
        this.sayEls.set(s.id, el);
      }
      keep.add(s.id);
      if (el.key !== s.key) {
        el.key = s.key; el.textContent = s.text; el.hidden = false; el.style.width = "";
        el.classList.toggle("is-pa", !!s.pa);
        // Wrapped, the slip keeps its widest width; drawn in to its longest line, it fits the words.
        const range = document.createRange();
        range.selectNodeContents(el);
        const lines = [...range.getClientRects()], wide = Math.max(0, ...lines.map(r => r.width));
        if (lines.length > 1) el.style.width = `${Math.ceil(wide + 24.5)}px`;
        el.tw = el.offsetWidth; el.th = el.offsetHeight;
      }
      const head = heads.get(s.id);
      let x, foot;
      if (head) { [x, foot] = head; foot -= 6; }
      else {
        this.r.project(s.x, s.y + 0.35, s.z, pt);
        if (!(pt.w > 0) || pt.x < w.x + f || pt.x > w.x + w.w - f || pt.y > w.y + w.h - f) { el.hidden = true; continue; }
        x = pt.x; foot = pt.y - 6;
      }
      const tw = el.tw, th = el.th;
      x = clamp(x, w.x + f + tw / 2, w.x + w.w - f - tw / 2);
      for (let k = 0; k <= placed.length; k++) {
        const r = placed.find(r => x - tw / 2 < r[2] + 6 && x + tw / 2 > r[0] - 6 && foot > r[1] - 3 && foot - th < r[3] + 3);
        if (!r) break;
        foot = r[1] - 4;
      }
      const under = over.some(b => x - tw / 2 < b[2] + 6 && x + tw / 2 > b[0] - 6 && foot - th < b[3] + 4 && foot > b[1] - 4);
      if (foot - th < w.y + f || under) { el.hidden = true; continue; }
      placed.push([x - tw / 2, foot - th, x + tw / 2, foot]);
      // In over the first moments of the line, out over its last.
      el.style.opacity = Math.min(1, s.u / 0.06, (1 - s.u) / 0.1).toFixed(2);
      el.style.transform = `translate(${x.toFixed(1)}px, ${foot.toFixed(1)}px)`;
      el.hidden = false;
    }
    for (const [id, el] of this.sayEls) if (!keep.has(id)) { el.remove(); this.sayEls.delete(id); }
  }
  // One button for E, on the resident's card or in the bottom margin.
  hint() {
    const el = this.el.hint;
    if (!el) return;
    const a = this.frozen ? null : this.action(), text = a ? a[0] : null;
    if (text === this.hintText) return;
    this.hintText = text;
    el.hidden = !text;
    if (!text) return;
    const key = document.createElement("kbd");
    key.textContent = "E";
    key.setAttribute("aria-hidden", "true");
    el.replaceChildren(text, " ", key);
    el.disabled = !a[1];
  }
  hour() {
    if (this.opts.hour != null) return this.opts.hour;
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  }
  // Where the visitor is and what time it is for them.
  place() {
    this.hourNow = this.hour();
    const name = (this.inside && this.houses.get(this.inside.id)?.place) || regionName(this.P.x, this.P.z), now = performance.now();
    if (name !== this.regionName) { this.regionName = name; this.regionAt = now; }
    // A new part of the glen is named once the visitor has been in it a moment (so a border walked along doesn't flicker),
    // and not while the haven's own name is still over the window, nor for a breath after it goes.
    if (name !== this.placeName && now - this.regionAt > 600 && !this.arrival && now > (this.calmAt ?? 0)) this.announce(name, now);
    if (this.el.time) {
      const d = new Date(), h = this.hourNow;
      if (this.opts.hour != null) d.setHours(Math.floor(h), Math.round((h % 1) * 60) % 60, 0, 0);
      const text = this.clock.format(d);
      if (this.el.time.textContent !== text) this.el.time.textContent = text;
    }
  }

  // The place's name over the window for a few seconds; somewhere visited in the last minute only changes the heading.
  announce(name, now) {
    const el = this.el.region, box = this.el.place, seen = this.placeSeen.get(name), showing = box?.classList.contains("is-showing");
    this.placeName = name; this.placeSeen.set(name, now);
    if (el) {
      if (showing && !this.reduced.matches) el.animate([{ opacity: 0, translate: "0 6px" }, { opacity: 1, translate: "0 0" }], { duration: 700, easing: "cubic-bezier(.2, .7, .2, 1)" });
      el.textContent = name;
    }
    if (!box || (!showing && seen != null && now - seen < 60000)) return;
    box.classList.add("is-showing");
    clearTimeout(this.placeTimer);
    this.placeTimer = setTimeout(() => box.classList.remove("is-showing"), 4200);
  }

  // ---- input ----
  listen() {
    const c = this.el.canvas, on = (t, ev, f, o) => { t.addEventListener(ev, f, o); this.offs.push(() => t.removeEventListener(ev, f, o)); };
    on(c, "keydown", e => {
      this.shift = e.shiftKey;
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (KEYS[e.code]) { this.held.add(e.code); this.started = true; e.preventDefault(); }
      else if (e.code === "Enter" || e.code === "Space") { if (!e.repeat) this.act(); e.preventDefault(); }
      else if (e.key === "+" || e.key === "=") this.zoomBy(1);
      else if (e.key === "-" || e.key === "_") this.zoomBy(-1, e.repeat);
    });
    on(c, "keyup", e => { this.shift = e.shiftKey; this.held.delete(e.code); });
    on(c, "blur", () => { this.held.clear(); this.shift = false; });
    // Escape puts the map away first (the dialog does that itself), then the card, then a ride-along, then the full screen.
    on(this.root, "keydown", e => {
      if (e.key !== "Escape" || this.map.isOpen) return;
      if (this.card) { this.closeCard(true); c.focus({ preventScroll: true }); e.preventDefault(); }
      else if (this.P.seat) { this.moments.stand(); e.preventDefault(); }
      else if (this.target?.companion) { this.target = null; e.preventDefault(); }
      else if (this.errands.along) { this.endRide(); e.preventDefault(); }
    });
    const useAction = () => { this.act(); if (!this.card) c.focus({ preventScroll: true }); };
    // E also works while reading a resident's card, without taking Enter or Space from a focused link.
    on(this.el.stage, "keydown", e => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.target.matches("input, textarea, [contenteditable]")) return;
      if (e.code === "KeyE" && !this.map.isOpen && (e.target === c || this.el.card.contains(this.el.hint))) {
        if (!e.repeat) useAction();
        e.preventDefault();
        return;
      }
      if (e.repeat || e.shiftKey) return;
      if (e.code === "KeyM" && this.map.ok && (this.map.isOpen || (this.ready && !this.frozen))) { e.preventDefault(); this.map.toggle(); }
      else if (e.code === "KeyF" && !this.map.isOpen) { e.preventDefault(); this.toggleFull(); }
    });
    on(document, "keydown", e => { if (e.key === "Escape" && this.full === "css" && !e.defaultPrevented && !this.map.isOpen) this.setFull(null); });
    on(window, "pagehide", () => this.trail.save(true));
    // The window's ring marks focus only for someone who arrived by Tab; a click in, or a click back from the map, shows none.
    on(document, "keydown", e => { if (e.key === "Tab") this.root.classList.add("is-keyed"); }, true);
    on(document, "pointerdown", () => this.root.classList.remove("is-keyed"), true);
    on(document, "fullscreenchange", () => this.syncFull());
    on(document, "webkitfullscreenchange", () => this.syncFull());
    on(c, "pointerdown", e => {
      if (e.button !== 0) return;
      c.focus({ preventScroll: true });
      this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, mouse: e.pointerType === "mouse" };
      if (this.pointer.mouse || this.flight.flying) { c.setPointerCapture(e.pointerId); this.aim(e, false); }
    });
    on(c, "pointermove", e => {
      const p = this.pointer;
      if (p && (p.mouse || this.flight.flying) && p.id === e.pointerId && e.buttons & 1 && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6) this.aim(e, true);
    });
    on(c, "pointerup", e => {
      const p = this.pointer;
      this.pointer = null;
      if (p?.steering) this.target = null;
      else if (p && !p.mouse && !this.flight.flying && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 10) this.aim(e, false);
    });
    on(c, "pointercancel", () => { if (this.pointer?.steering) this.target = null; this.pointer = null; });
    // A pinch on a trackpad arrives as a wheel with ctrl held; an ordinary wheel scrolls the page.
    // Pinching out past the furthest zoom gathers into a pull; pull far enough and the glen gives way to the whole fleet.
    on(c, "wheel", e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const lo = this.zoomRange[0], was = this.zoomTo, now = performance.now();
      if (e.deltaY > 0 && was <= lo * 1.001 && this.map.ok) {
        if (now - (this.pullAt ?? -1e9) > 400) this.pull = 0;
        this.pullAt = now; this.pull = (this.pull ?? 0) + e.deltaY;
        if (this.pull > 120) this.pullBack();
        return;
      }
      this.pull = 0;
      this.zoomTo = clamp(was * Math.exp(-e.deltaY * 0.01), ...this.zoomRange);
      this.syncZoom();
      if (e.deltaY > 0 && was > lo * 1.001 && this.zoomTo <= lo * 1.001) this.pullHint();
    }, { passive: false });
    if (this.el.hint) on(this.el.hint, "click", useAction);
    // The window's own controls. After a click, the keys go back to walking; from the keyboard, focus stays put.
    const back = e => { if (e.detail) c.focus({ preventScroll: true }); };
    if (this.el.full) on(this.el.full, "click", e => { this.toggleFull(); back(e); });
    if (this.opts.compare && this.el.tools) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fleet-tool fleet-tool--compare";
      b.setAttribute("aria-keyshortcuts", "B");
      const label = () => {
        b.textContent = this.details ? "After" : "Before";
        b.title = this.details ? "Show original (B)" : "Show new details (B)";
        b.setAttribute("aria-label", `${b.textContent} — ${b.title}`);
      };
      label();
      this.el.tools.prepend(b);
      this.offs.push(() => b.remove());
      on(b, "click", e => {
        this.details = !this.details;
        label();
        if (this.paused) this.paint(performance.now());
        back(e);
      });
      on(c, "keydown", e => {
        if (e.code === "KeyB" && !e.repeat && !e.altKey && !e.metaKey && !e.ctrlKey) b.click();
      });
    }
    this.map.listen();
    for (const b of this.zooms) on(b, "click", e => { this.zoomBy(Math.sign(+b.dataset.fleetZoom)); if (!this.map.isOpen) back(e); });
    // Asking for less motion part-way through settles an open session where it stands.
    // Coming back to the tab, measure again: the window may have changed size while nothing was drawn.
    on(document, "visibilitychange", () => { if (document.visibilityState === "visible" && this.ready) this.layout(); this.wake(); });
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this.el.stage);
    // The small map folds away while a card is up, and opens out again after; the tags keep clear of it as it goes.
    if (this.el.tools) { this.toolsRo = new ResizeObserver(() => this.measureTools()); this.toolsRo.observe(this.el.tools); }
    this.io = new IntersectionObserver(([e]) => { this.inView = e.isIntersecting; this.wake(); });
    this.io.observe(this.el.stage);
  }
  // A click or tap: walk there, or go to whoever or whatever was under it. Twice in quick succession: run.
  aim(e, drag) {
    const rect = this.el.canvas.getBoundingClientRect(), sx = e.clientX - rect.left, sy = e.clientY - rect.top, w = this.r.win;
    if (this.frozen || (!drag && (sx < w.x || sx > w.x + w.w || sy < w.y || sy > w.y + w.h))) return;
    if (this.flight.flying) {
      if (this.pointer && drag) Object.assign(this.pointer, { sx, sy, steering: true });
      this.flight.aim(sx, sy);
      return;
    }
    if (this.card === "postcard") this.closeCard(true);
    if (this.P.seat) this.moments.stand();
    const hit = this.r.unproject(sx, sy, (x, z) => this.ground(x, z));
    if (!hit) return;
    const [x, z] = hit, tap = this.tap;
    const twice = !drag && tap && e.timeStamp - tap.t < TWICE[0] && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < TWICE[1];
    if (!drag) this.tap = twice ? null : { t: e.timeStamp, x: e.clientX, y: e.clientY };
    // Dragging on from a double click keeps running.
    const run = drag ? !!this.target?.run : !!twice;
    this.started = true;
    if (!drag) {
      let near = null, nd = 1.3;
      for (const a of this.life.agents) { const d = Math.hypot(a.x - x, a.z - z); if (d < nd && !a.busy) { nd = d; near = a; } }
      if (near) { this.approach(near.id, run); return; }
      // A courier tells you what they're carrying; the study opens its tray.
      const c = !this.inside && this.errands.hit(x, z, 1.6);
      if (c) { this.openErrand(c); return; }
      if (!this.inside && Math.hypot(x - STUDY.x, z - STUDY.z) < 4.5) { this.goStudy(run); return; }
      // A piece of work sits up on a table, so it's found where it shows on the screen rather than on the floor under it.
      let work = null, wd = Math.max(26, 0.45 * this.r.ppu);
      for (const s of this.spots) {
        if (Math.hypot(s.x - this.P.x, s.z - this.P.z) > 14) continue;
        this.r.project(s.x, s.y, s.z, this.pt);
        const d = this.pt.w > 0 ? Math.hypot(this.pt.x - sx, this.pt.y - sy) : Infinity;
        if (d < wd) { wd = d; work = s; }
      }
      if (work) { this.goWork(work.id, run); return; }
      if (this.P.mode === "walk") {
        if (!this.inside && Math.hypot(this.flight.rug.x - x, this.flight.rug.z - z) < 1.6) { this.flight.approach(); return; }
        let ride = null, rd = 1.4;
        for (const m of this.life.each()) if (RIDES[m.k]) { const d = Math.hypot(m.x - x, m.z - z); if (d < rd) { rd = d; ride = m; } }
        if (ride) { this.target = { x: ride.x, z: ride.z, ride, stop: 0, run, best: Infinity, since: 0 }; return; }
      }
    }
    this.target = { x, z, run, drag, best: Infinity, since: 0 };
  }

  // ---- moving the visitor by fiat ----
  // Leave whatever they're riding where it is.
  release() {
    const P = this.P, m = P.ride;
    if (P.seat) this.moments.stand();
    if (this.flight.flying) this.flight.release();
    if (!m) return;
    this.life.leave(m, P.x, P.z, P.yaw);
    Object.assign(P, { mode: "walk", ride: null, speed: 0, vx: 0, vz: 0, lean: 0, amp: 0, run: 0, yawRate: 0, rowing: false });
  }
  // The nearest spot around (x, z) where someone on foot can stand.
  free(x, z) {
    const ok = (px, pz) => this.footing("walk", px, pz) != null && this.depth(px, pz, MODES.walk.r) < 1e-3;
    if (ok(x, z)) return [x, z];
    for (let r = 0.6; r < 8; r += 0.6) for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU + r, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (ok(px, pz)) return [px, pz];
    }
    return [x, z];
  }
  // The spot nearest (tx, tz) that someone on foot could walk to from (x, z), searched over a grid out to R metres.
  // A café's tables and chairs or a stall and its fence can close off a pocket a visitor fits in but never walks out of.
  reach(x, z, tx, tz, R = 14) {
    const r = MODES.walk.r, h = 0.25, c = Math.ceil(R / h), n = 2 * c + 1;
    const at = k => [x + ((k % n) - c) * h, z + (((k / n) | 0) - c) * h];
    const seen = new Uint8Array(n * n), q = new Int32Array(n * n);
    const ok = (px, pz) => this.footing("walk", px, pz) != null && this.depth(px, pz, r) < 1e-3;
    let head = 0, tail = 0, best = null, bd = Infinity;
    seen[c * n + c] = 1; q[tail++] = c * n + c;
    while (head < tail) {
      const k = q[head++], [px, pz] = at(k), i = k % n, j = (k / n) | 0;
      const d = Math.hypot(px - tx, pz - tz);
      if (d < bd && ok(px, pz)) { bd = d; best = [px, pz]; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj, m = b * n + a;
        if (a < 0 || b < 0 || a >= n || b >= n || seen[m]) continue;
        seen[m] = 1;
        const [mx, mz] = at(m);
        if (this.stand(mx, mz, r)) q[tail++] = m;
      }
    }
    return best ?? [x, z];
  }
  teleport(x, z, yaw = this.P.yaw) {
    const P = this.P;
    this.release();
    this.cam.souk = false;
    this.moments.tell("");
    Object.assign(P, { x, z, yaw, speed: 0, vx: 0, vz: 0, yawRate: 0, amp: 0, run: 0 });
    P.ty = P.y = this.footing("walk", x, z) ?? this.ground(x, z);
    this.target = null; this.still = 0;
    this.closeCard();
    this.recentre();
  }

  // ---- the camera and the window ----
  follow(dt, snap = false) {
    const P = this.P, c = this.cam, walk = P.mode === "walk";
    let lx = (walk ? P.vx : Math.sin(P.yaw) * P.speed) * 0.35, lz = (walk ? P.vz : Math.cos(P.yaw) * P.speed) * 0.35;
    const l = Math.hypot(lx, lz);
    if (l > 3) { lx *= 3 / l; lz *= 3 / l; }
    if (this.started) c.bias = damp(c.bias, 0, 0.7, dt);
    let tx = P.x + lx + c.bx * c.bias, tz = P.z + lz + c.bz * c.bias;
    // Keep both ends of the gust in the first view from the gate, until the visitor sets off.
    if (c.souk && (P.speed || this.target || !walk)) c.souk = false;
    if (c.souk) { tx -= 2.5; tz -= 5.5; }
    const vista = this.flight.headlandView;
    if (vista) {
      const [x, z] = stationById("lighthouse").tower;
      tx += clamp((x - P.x) * 0.44, 0, 8.4) * vista;
      tz += (z - P.z) * 0.18 * vista;
    }
    const visit = this.moments.visit;
    if (visit) { tx = visit.x; tz = visit.z - (visit.tall ? 0.64 : 0.38); }
    else if (P.seat === this.moments.grep) { tx = (P.x + P.seat.x) / 2; tz = (P.z + P.seat.z) / 2 - 0.4; }
    else if (P.seat?.court) { tx += (P.seat.court.g.x - tx) * 0.7; tz += (P.seat.court.g.z - tz) * 0.7; }
    else if (P.seat) { tx += (P.seat.x - tx) * 0.5; tz += (P.seat.z - tz) * 0.5; }
    // The diorama keeps a house's block steady in the middle of the window while the visitor walks about on it.
    if (!P.seat && this.r.lookName === "diorama") {
      const [hx, hz, k] = this.r.hold(P.x, P.z);
      tx += (hx - tx) * 0.6 * k; tz += (hz - tz) * 0.6 * k;
    }
    if (this.leanAt) { const k = 0.75 * this.leanK; tx += (this.leanAt.x - tx) * k; tz += (this.leanAt.z - tz) * k; }
    // Indoors the window keeps to the room: the walls stay at its edges rather than sliding off into the blank page.
    if (this.inside && !visit) {
      const [x0, x1, z0, z1] = this.inside.bounds, mx = IN_EDGE[0] / this.r.zoom, mz = IN_EDGE[1] / this.r.zoom;
      tx = clamp(tx, Math.min(x0 + mx, (x0 + x1) / 2), Math.max(x1 - mx, (x0 + x1) / 2));
      tz = clamp(tz, Math.min(z0 + mz, (z0 + z1) / 2), Math.max(z1 - mz * 0.8, (z0 + z1) / 2));
    }
    if (snap) { c.x = tx; c.y = P.y; c.z = tz; return; }
    c.x = damp(c.x, tx, 3, dt); c.z = damp(c.z, tz, 3, dt); c.y = damp(c.y, P.y, 3, dt);
  }
  // The painted window closes to nothing and opens again, in seconds of world time.
  fade(to, secs) {
    if (this.fadeAnim) this.fadeAnim.done();
    return new Promise(done => {
      if (this.reduced.matches || secs <= 0) { this.winScale = to; done(); return; }
      this.fadeAnim = { from: this.winScale, to, t0: this.t, secs, done };
      this.wake();
    });
  }
  stepFade() {
    const f = this.fadeAnim;
    if (!f) return;
    const k = clamp((this.t - f.t0) / f.secs, 0, 1);
    this.winScale = f.from + (f.to - f.from) * k * k * (3 - 2 * k);
    if (k >= 1) { this.fadeAnim = null; f.done(); }
  }
  layout() {
    const c = this.el.canvas, box = c.getBoundingClientRect(), win = this.el.window?.getBoundingClientRect();
    // The window's edge fades into the page as deep as the postcard's mask does (--fleet-feather in fleet.css).
    const soft = parseFloat(getComputedStyle(c).getPropertyValue("--fleet-feather")) || 72;
    this.r.resize(box.width, box.height, devicePixelRatio);
    // Full screen is all glen: the window is the whole screen, and its painted edge is drawn well past every side of it.
    if (this.full) this.r.setWindow(0, 0, box.width, box.height, 0, 0.35);
    else if (win && win.width > 1 && win.height > 1) this.r.setWindow(win.left - box.left, win.top - box.top, win.width, win.height, soft);
    else {
      const mx = Math.max(box.width * 0.05, 18), my = Math.max(box.height * 0.09, 40);
      this.r.setWindow(mx, my, box.width - 2 * mx, box.height - 2 * my, soft);
    }
    // A big window, stepped right back, can see past the usual ring of land; stream a wider one for it.
    const near = clamp(Math.ceil((this.r.reach(ZOOM[0]) + 14) / CHUNK), NEAR, NEAR + 1);
    if (near !== this.near) { this.near = near; this.cx = NaN; this.recentre(); }
    this.measureTools(box);
    this.more();
    this.map.drawMini(true);
  }
  // A name tag doesn't slip under the window's tools and small map, or a card (tags()).
  measureTools(box = this.el.canvas.getBoundingClientRect()) {
    const t = this.el.tools?.getBoundingClientRect();
    this.toolsBox = t && t.width > 0 ? [t.left - box.left, t.top - box.top, t.right - box.left, t.bottom - box.top] : null;
  }
  // A ring on the ground where the visitor is headed on foot: drawn in tight as they set off, let go as they arrive.
  markTarget(dyn) {
    const T = this.target;
    if (T && !T.drag && !T.agent && !T.ride && this.P.mode === "walk") {
      if (this.mark?.T !== T) this.mark = { T, at: this.t, end: null };
    } else if (this.mark && this.mark.end == null) this.mark.end = this.t;
    const M = this.mark;
    if (!M) return;
    const age = this.t - M.at, k = M.end == null ? 1 : 1 - (this.t - M.end) / 0.35;
    if (k <= 0) { this.mark = null; return; }
    const x = M.T.x, z = M.T.z, y = this.footing("walk", x, z) ?? this.ground(x, z), still = this.reduced.matches;
    const rad = 0.34 + (M.T.run ? 0.08 : 0) + (still ? 0 : 0.4 * Math.exp(-age * 6)), pulse = still ? 1 : 0.85 + 0.15 * Math.cos(age * 5);
    dyn.blob(x, y, z, rad, rad, 0, 0.75 * k * Math.min(age * 6, 1) * pulse, 1);
  }

  // ---- painting ----
  paint(now, dt = 0) {
    const r = this.r, P = this.P, ox = this.ox, oz = this.oz, night = sky(this.hourNow).night;
    const still = this.reduced.matches, detailTime = this.details ? (still ? 0 : this.t) : null;
    const dyn = this.dyn.reset(ox, oz), own = this.life.draw(dyn, this.t, night, [this.cam.x, this.cam.z], P, detailTime), I = this.inside;
    // Indoors the couriers are out of sight on the lanes, and the room's own candles and lamps are lit whatever the hour.
    const lamps = I ? [] : this.errands.draw(dyn, this.t, night, [this.cam.x, this.cam.z]);
    if (!I) this.air.draw(dyn, this.t, this.hourNow, night, [this.cam.x, this.cam.z], still, this.details, !!this.moments.visit);
    this.moments.draw(dyn, this.t, night);
    this.flight.draw(dyn, this.t, night, detailTime);
    this.markTarget(dyn);
    r.upload("dynamic", dyn);
    r.uploadBlobs(dyn.blobData, dyn.blobs);
    // Lamps and windows in the land only glow after dark; the moving ones carry their own night.
    const set = I ? this.inMerged : this.merged, lit = I ? Math.max(night, 0.6) : night;
    const sg = lit > 0.01 ? set.glows : 0, dg = dyn.glows, n = (sg + dg) * GLOW_FLOATS;
    if (n > this.glowBuf.length) this.glowBuf = new Float32Array(Math.ceil((sg + dg) * 1.5) * GLOW_FLOATS);
    const g = this.glowBuf;
    g.set(set.glowData.subarray(0, sg * GLOW_FLOATS), 0);
    for (let k = 7; k < sg * GLOW_FLOATS; k += GLOW_FLOATS) g[k] *= lit;
    g.set(dyn.glowData.subarray(0, dg * GLOW_FLOATS), sg * GLOW_FLOATS);
    r.uploadGlows(g, sg + dg);
    // Pools of lamplight: the visitor's own first, then the lamps nearest the eye.
    const L = this.lights;
    L.length = 0;
    if (I) {
      if (own && night > 0.01) L.push([own[0] - ox, own[1] - oz, own[2], own[3]]);
      for (const l of I.lamps) if (L.length < 8) L.push([l[0] - ox, l[1] - oz, l[2], l[3]]);
    } else if (night > 0.01) {
      if (own) L.push([own[0] - ox, own[1] - oz, own[2], own[3]]);
      // The couriers' lamps on the lanes, a few at most, so the houses keep theirs.
      for (const l of lamps) if (L.length < 4) L.push([l[0] - ox, l[1] - oz, l[2], l[3]]);
      for (const l of this.life.lamps) if (L.length < 5 && Math.abs(l[0] - this.cam.x) < 50 && Math.abs(l[1] - this.cam.z) < 50) L.push([l[0] - ox, l[1] - oz, l[2], l[3]]);
      if ((this.lampClock -= dt) <= 0) {
        this.lampClock = 0.5;
        const cx = this.cam.x, cz = this.cam.z, d = l => (l[0] - cx) ** 2 + (l[1] - cz) ** 2;
        // The shelf-post lanterns join in once the evening round has lit them.
        this.nearLamps = this.lamps.concat(this.errands.lamps.filter(l => l[3] > 0.01)).sort((a, b) => d(a) - d(b)).slice(0, 8);
      }
      for (const l of this.nearLamps) if (L.length < 8) L.push([l[0] - ox, l[1] - oz, l[2], l[3]]);
    }
    r.setLights(L);
    r.setCut(this.room, this.cutK);
    r.reduced = still;
    r.wade = I ? DRY : this.wade;
    const lift = this.details && this.flight.flying ? Math.min(this.flight.lift, P.y - this.flight.floor(P.x, P.z)) : 0;
    r.frame({ target: [this.cam.x, this.cam.y, this.cam.z], hour: this.hourNow, time: this.t, now, winScale: this.winScale,
      wind: WIND, sway: still ? 0 : 1, busy: this.busy, lift, beacon: this.life.beacon, coals: this.life.coals });
  }
  hud(dt, wall = dt) {
    const visiting = !!(this.target?.companion || this.moments.visit);
    const sharing = visiting || !!this.P.seat || this.flight.flying || this.moments.greeting || this.card === "postcard";
    this.el.stage.classList.toggle("is-sharing", sharing);
    this.el.stage.classList.toggle("is-visiting", visiting);
    if (!sharing) this.tags(dt);
    this.flight.guide();
    if ((this.hintClock -= dt) <= 0) { this.hintClock = 0.2; this.hint(); }
    if ((this.placeClock -= dt) <= 0) { this.placeClock = 1; this.place(); }
    if ((this.miniClock -= dt) <= 0) { this.miniClock = 0.2; this.map.drawMini(); }
    this.sound.update(dt);
  }

  // ---- the loop ----
  step(dt, now, show = true, wall = dt) {
    this.t += dt;
    let busy = false;
    // Indoors the glen outside keeps as it was left, until the visitor steps back out into it.
    if (!this.inside) {
      this.recentre();
      if (this.queue.length) {
        busy = this.buildOne();
        // While the window is shut there's nothing to look at, so build faster.
        if (this.winScale < 0.05 && this.queue.length) this.buildOne();
      }
      if (this.dirty && (!this.queue.length || this.pending >= 4 || this.nearDirty)) { this.merge(); busy = true; }
    }
    this.busy = busy;
    // Picking up a piece of work, the window leans in over the visitor's shoulder to look at it too.
    const lean = this.leanAt && this.card === workCard(this.leanAt.id) ? 1 : 0;
    this.leanK = this.reduced.matches ? lean : damp(this.leanK, lean, 2.5, dt);
    if (!lean && this.leanK < 0.002) { this.leanK = 0; this.leanAt = null; }
    this.r.zoom = damp(this.r.zoom, this.zoomNow(), this.moments.visit ? 2.8 : 6, dt);
    this.r.lift = this.reduced.matches ? this.liftTo : damp(this.r.lift, this.liftTo, 4, dt);
    this.r.slide = this.reduced.matches ? this.slideTo : damp(this.r.slide, this.slideTo, 4, dt);
    this.bodyList = this.life.bodies(this.P.x, this.P.z, 8, this.bodyList);
    if (!this.inside) this.errands.bodies(this.P.x, this.P.z, 8, this.bodyList);
    // Riding along, any key or click of the visitor's own takes the handlebars back.
    if (this.errands.along && (this.held.size || this.target)) this.endRide();
    if (this.P.seat && (this.held.size || this.target)) this.moments.stand();
    if (this.flight.flying) { if (!this.frozen) this.flight.step(dt); }
    else if (this.errands.along && !this.frozen) this.rideOn(dt);
    else if (!this.P.seat) {
      this.flight.returnToGate();
      if (this.P.mode === "walk" && this.target?.carpet && this.flight.near) this.flight.takeOff();
      else this.control(dt);
    }
    this.meet(dt);
    // The glen's name, over the window as the visitor arrives, lets them be once they set off or have stood a while.
    if (this.arrival && this.ready && ((this.arrival.t += wall) > 7 || this.started || this.held.size || this.target || this.card || this.inside)) {
      this.arrival.el.classList.add("is-gone");
      this.arrival = null;
      this.calmAt = performance.now() + 1400;
    }
    this.life.step(this.reduced.matches && !this.started ? 0 : dt, this.t, this.P);
    this.moments.step(wall);
    this.errands.step(this.reduced.matches && !this.started ? 0 : dt, this.t);
    this.follow(dt);
    this.explore();
    this.stepFade();
    this.stepRoom(dt);
    this.stepInside();
    if (!show) return;
    this.paint(now, dt);
    this.hud(dt, wall);
  }
  // Step indoors and the room opens up around the visitor; step out and it closes again.
  stepRoom(dt) {
    const inside = !this.flight.flying && this.roomAt(this.P.x, this.P.z, 0.3, true);
    if (inside) this.room = inside;
    const to = inside ? 1 : 0;
    this.cutK = this.reduced.matches ? to : damp(this.cutK, to, 5, dt);
    if (this.cutK < 0.002 && !inside) { this.cutK = 0; this.room = null; }
  }
  zoomNow() {
    if (this.flight.flying) {
      const pull = clamp(0.82 - this.r.win.w / 600, 0, 0.28) * this.flight.headlandView;
      return Math.max(0.68 - pull, this.zoomTo * (this.air.passenger ? 1.15 : 0.82 - pull));
    }
    if (this.moments.visit) {
      const { w, h } = this.r.win, ppu = clamp(Math.sqrt(w * h) / 36, 18, 34);
      return Math.min(this.zoomTo * (this.moments.visit.tall ? 3.35 : 4.25), w / (3.8 * ppu), h / (4.5 * ppu));
    }
    if (this.P.seat === this.moments.grep) return this.zoomTo * 3.6;
    if (this.P.seat) return this.zoomTo * (this.P.seat.court ? 1 : 2.1);
    if (this.cam.souk) return this.zoomTo * Math.min(1, this.r.win.w / 396, this.r.win.h / 504);
    return this.zoomTo * (1 + 0.22 * this.cutK) * (1 + 0.85 * this.leanK) * (this.inside ? IN_ZOOM : 1);
  }

  // ---- bigger on the inside ----
  // Through a house's door into the room behind it, and out over the step at its front again.
  stepInside() {
    const P = this.P, I = this.inside;
    if (P.seat) return;
    if (I) { if (!this.frozen && P.mode === "walk" && P.z > I.front + 0.35) this.leaveInside(); return; }
    if (this.frozen || P.mode !== "walk" || !this.ready || this.errands.along) return;
    const r = this.rooms.find(r => r.st && inRoom(r, P.x, P.z, -0.15));
    if (!r) this.armed = true;
    else if (this.armed) this.enterInside(r.st);
  }
  // The house whose front door the visitor is standing at, if any.
  doorNear(x, z) {
    if (this.inside) return null;
    for (const id of this.houses.keys()) {
      const d = stationById(id)?.door;
      if (d && Math.hypot(d[0] - x, d[1] - z) < 1.9) return id;
    }
    return null;
  }
  async enterInside(id) {
    const st = stationById(id);
    if (!st || this.inside || this.frozen || !this.ready || this.P.mode !== "walk") return false;
    this.frozen = true;
    // Whoever or whatever they were on their way to is inside too: they carry on to it there.
    const T = this.target, then = T && (T.work ? ["work", T.work, T.run] : T.agent ? ["agent", T.agent, T.run] : null);
    this.closeCard(); this.endRide(true);
    await this.fade(0, 0.35);
    const [hx, hz] = stationLayout(st).house, y = this.rooms.find(r => r.st === id)?.y ?? this.at(hx, hz).h;
    const I = buildInterior(st, y, sky(this.hourNow).night);
    this.inside = I; this.armed = false;
    this.inMerged.build([I.parts], this.ox, this.oz, 1);
    this.r.upload("interior", this.inMerged);
    this.r.indoors = true;
    this.solids.reset([I.solids]);
    this.bridges = []; this.rooms = [I.room]; this.room = null; this.cutK = 0; this.lamps = I.lamps; this.nearLamps = [];
    this.spots = I.spots.filter(s => this.works.has(s.id));
    this.life.goIn(st, I.seats, I.y);
    this.teleport(I.entry[0], I.entry[1], PI);
    this.r.zoom = this.zoomNow();
    this.cam.bias = 0; this.follow(0, true);
    this.place();
    this.frozen = false; this.started = true;
    if (then?.[0] === "work" && this.spot(then[1])) this.goWork(then[1], then[2]);
    else if (then?.[0] === "agent" && this.agent(then[1])) this.approach(then[1], then[2]);
    this.wake();
    await this.fade(1, 0.6);
    this.say(`You step inside ${this.houses.get(id)?.place ?? "the house"}.`);
    return true;
  }
  // Put the room away and bring the glen back as it was; the caller puts the visitor somewhere in it.
  exitInside() {
    const I = this.inside;
    if (!I) return null;
    this.closeCard();
    this.life.comeOut();
    this.inside = null; this.r.indoors = false; this.armed = false;
    this.target = null; this.leanAt = null; this.leanK = 0;
    this.cx = NaN; this.recentre(); this.merge();
    return I;
  }
  async leaveInside() {
    const I = this.inside;
    if (!I || this.frozen) return false;
    this.frozen = true;
    await this.fade(0, 0.35);
    this.exitInside();
    const st = stationById(I.id), L = stationLayout(st), f = L.face, d = st.door ?? L.gate;
    const [x, z] = this.free(d[0] + Math.sin(f) * 1.3, d[1] + Math.cos(f) * 1.3);
    this.teleport(x, z, f);
    this.r.zoom = this.zoomNow();
    this.cam.bias = 0; this.follow(0, true);
    await this.settle();
    this.place();
    this.frozen = false;
    this.wake();
    await this.fade(1, 0.5);
    this.say(`You step back out into ${this.regionName}.`);
    return true;
  }
  tick(now) {
    this.raf = 0;
    if (!this.alive || this.paused || this.map.isOpen) return;
    const gap = (now - (this.last ?? now)) / 1000;
    this.last = now;
    // The world steps at most a twentieth of a second a frame; the card's session keeps to the clock on the wall.
    // One bad frame mustn't stop the glen for good: it's reported once and the next frame goes on.
    try { this.step(Math.min(gap, 0.05), now, true, Math.min(gap, 0.25)); }
    catch (err) { if (!this.stumbled) { this.stumbled = true; console.error(err); } }
    this.wake();
  }
  // Keep painting while the world is on screen; rest when it isn't.
  wake() {
    const run = this.alive && !this.paused && !this.map.isOpen && this.ready && this.inView && document.visibilityState === "visible";
    this.sound?.rest(run, this.alive && this.map.isOpen && document.visibilityState === "visible");
    if (run) { if (!this.raf) this.raf = requestAnimationFrame(this.tick); return; }
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    this.last = undefined;
  }

  // ---- arriving and travelling ----
  // Where a visitor first stands depends on their hour; the window opens once the land around them is built.
  async boot() {
    const o = this.opts;
    this.hourNow = this.hour();
    const house = o.preview && this.who(o.preview)?.station;
    const fete = o.preview && FETES.find(f => this.gatherings[f.k]?.cast.some(a => a.id === o.preview));
    const st = (house && stationById(house)) || (o.at && stationById(o.at)) || (o.preview ? stationById("lighthouse") : spawnStation(this.hourNow));
    const seed = o.seed ?? (Math.random() * 4294967296) >>> 0, R = rng(seed);
    this.r.clouds = makeClouds(rng(seed ^ 0x5bd1e995));
    this.r.groundAt = (x, z) => this.ground(x, z);
    const box = this.el.window?.getBoundingClientRect(), tall = box && box.width > 1 ? box.height > box.width * 1.1 : null;
    const cliff = !fete && st.id === "lighthouse";
    const [sx, sz] = fete ? [fete.x, fete.z] : cliff ? cliffStart() : spawnPoint(st, R, tall);
    this.P.x = sx; this.P.z = sz;
    this.recentre();
    await this.settle();
    const [x, z] = this.free(sx, sz);
    this.teleport(x, z, Math.atan2(st.x - x, st.z - z));
    await this.settle();
    if (!o.preview) this.parkBike(st, R);
    this.layout();
    if (cliff) {
      this.el.arrival?.classList.add("is-cliff");
      this.dismissed.add(this.moments.grep.id);
      const [x, z] = stationLayout(st).at(2, -13.5);
      this.lean(this.moments.hasClover ? this.moments.grep : { x, z });
    } else this.lean(st);
    await this.settleView();
    this.place();
    this.explore();
    this.ready = true;
    this.life.step(0, this.t, this.P);
    this.paint(performance.now());
    this.root.classList.add("is-live");
    this.listen();
    // Straight in: the keys walk from the first moment, unless the visitor has already put them somewhere else.
    if (!document.activeElement || document.activeElement === document.body) this.el.canvas.focus({ preventScroll: true });
    this.syncZoom();
    this.map.sync();
    this.map.drawMini(true);
    this.wake();
    // An isolated preview starts at the invitation, never after its reveal.
    if (o.preview) {
      if (house) await this.enterInside(house);
      const a = this.agent(o.preview);
      if (a) {
        this.bodyList = this.life.bodies(a.x, a.z, 8, this.bodyList);
        const [x, z] = this.free(a.x + 1.65, a.z + 0.65);
        this.teleport(x, z, Math.atan2(a.x - x, a.z - z));
        await this.settle();
        this.cam.bias = 0;
        this.life.step(0, this.t, this.P);
        this.follow(0, true);
        this.openCard(a);
      }
    }
    // The map's sheets are laid down once the glen has settled in, a few rows between frames.
    const later = window.requestIdleCallback ?? (f => setTimeout(f, 1200));
    later(() => this.alive && this.map.build(), { timeout: 4000 });
    return this;
  }
  // Build what's within sight a frame's worth at a time, so the page stays responsive while it does.
  async settle(budget = 24) {
    while (!this.settled) {
      const t0 = performance.now();
      while (!this.settled && performance.now() - t0 < budget) this.buildOne();
      if (!this.settled) await nextFrame();
    }
    if (this.dirty) this.merge();
  }
  // Finish whatever the window is about to open onto, so nothing arrives late at its edges.
  async settleView() {
    this.view = this.sight();
    await this.settle();
    this.view = null;
  }
  // Lean the first view towards the station, as far as the visitor can stay comfortably inside the window.
  lean(st) {
    const P = this.P, r = this.r, w = r.win, pt = {}, dx = st.x - P.x, dz = st.z - P.z;
    const fits = k => {
      Object.assign(this.cam, { bx: dx * k, bz: dz * k, bias: 1 });
      this.follow(0, true);
      r.camera([this.cam.x, this.cam.y, this.cam.z]);
      r.project(P.x, P.y + 1, P.z, pt);
      return Math.abs(pt.x - w.x - w.w / 2) < w.w * 0.32 && Math.abs(pt.y - w.y - w.h / 2) < w.h * 0.3;
    };
    let lo = 0, hi = 0.55;
    if (fits(hi)) lo = hi;
    else for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
    fits(lo);
  }
  // A bicycle of their own, leant by the lane where they arrive.
  parkBike(st, R) {
    const P = this.P, [jx, jz] = st.junction;
    for (let k = 0; k < 10; k++) {
      const a = P.yaw + (k % 2 ? -PI / 2 : PI / 2) + (R() - 0.5) * 0.6, d = 1.6 + R() * 0.6;
      const x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
      if (this.moments.hasClover && Math.hypot(x - this.moments.grep.x, z - this.moments.grep.z) < 2.8) continue;
      if (this.footing("walk", x, z) == null || this.depth(x, z, 0.6) > 1e-3) continue;
      const m = { k: "bike", id: "visitor-bike", col: BIKES[Math.floor(R() * BIKES.length)], basket: true, v: R() };
      this.life.leave(m, x, z, Math.atan2(jx - x, jz - z));
      return m;
    }
    return null;
  }
  // For someone far off: close the window, carry the visitor to a house's gate (or an agent's) and open it again there.
  async travel(id) {
    const a = this.who(id), st = a && stationById(a.station);
    if (!st || this.frozen || !this.ready) return false;
    this.frozen = true;
    this.closeCard();
    this.reveal();
    await this.fade(0, 0.45);
    this.exitInside();
    // Just outside the gate, wherever in the wall it is.
    const L = stationLayout(st), out = L.gateA ?? st.yaw;
    this.teleport(L.gate[0] + Math.sin(out) * 2.2, L.gate[1] + Math.cos(out) * 2.2);
    this.paused = true; this.wake();
    await this.settle();
    // Set down a few steps short of them, on the side the gate is, so the last of the way is a short walk up, and
    // always somewhere the gate can be walked to: never a nook between the tables they can't step out of.
    const near = this.agent(a.id), [gx, gz] = this.free(this.P.x, this.P.z);
    let x = gx, z = gz;
    if (near) { const d = Math.hypot(x - near.x, z - near.z) || 1; x = near.x + ((x - near.x) / d) * 4.4; z = near.z + ((z - near.z) / d) * 4.4; }
    [x, z] = this.reach(gx, gz, x, z);
    const who = near ?? st;
    this.teleport(x, z, Math.atan2(who.x - x, who.z - z));
    this.cam.bias = 0;
    this.follow(0, true);
    await this.settleView();
    this.place();
    // Already on the way up to them as the window opens, so no one else in the yard stops the visitor first.
    this.life.step(0, this.t, this.P);
    if (id === "lighthouse") this.moments.checkDay();
    if (id !== "lighthouse" || !this.moments.inviting) this.approach(a.id);
    this.paused = false; this.frozen = false; this.started = true;
    this.wake();
    await this.fade(1, 0.9);
    this.say(`You're by ${a.house.place}.`);
    return true;
  }
  // To the lane by the study's hedge, then up the path to its door.
  async travelStudy() {
    if (this.frozen || !this.ready) return false;
    this.frozen = true;
    this.closeCard();
    this.endRide(true);
    this.reveal();
    await this.fade(0, 0.45);
    this.exitInside();
    const L = studyLayout(STUDY), g = L.gate, door = L.path[0] ?? L.wait;
    this.teleport(g[0], g[1]);
    this.paused = true; this.wake();
    await this.settle();
    const [x, z] = this.free(g[0], g[1]);
    this.teleport(x, z, Math.atan2(door[0] - x, door[1] - z));
    this.cam.bias = 0;
    this.follow(0, true);
    await this.settleView();
    this.place();
    this.life.step(0, this.t, this.P);
    this.target = { x: L.stand[0], z: L.stand[1], stop: 0.4, study: true, best: Infinity, since: 0 };
    this.dismissed.delete(STUDY_CARD);
    this.paused = false; this.frozen = false; this.started = true;
    this.wake();
    await this.fade(1, 0.9);
    this.say("You’re by your study.");
    return true;
  }
  // To one of the gatherings (land.js's FETES), from the map: set down just outside its ground, facing in, on the side
  // the visitor comes from (the souk's on its open side, where the lane comes in from the crossroads; the circuit's by
  // the outside of its widest bend, where the racers come by close).
  async travelFete(f) {
    if (!f || this.frozen || !this.ready) return false;
    this.frozen = true;
    this.closeCard();
    this.endRide(true);
    this.reveal();
    await this.fade(0, 0.45);
    this.exitInside();
    const a = f.k === "souk" ? f.yaw : Math.atan2(this.P.x - f.x, this.P.z - f.z);
    const d = f.k === "circuit" ? 26 : f.k === "souk" ? f.r - 3.2 : f.r + 2.5;
    this.teleport(f.x + Math.sin(a) * d, f.z + Math.cos(a) * d - (f.k === "souk" ? 2.5 : 0));
    this.paused = true; this.wake();
    await this.settle();
    if (f.k === "tennis") {
      const d = this.agent("debounce");
      if (d) [this.P.x, this.P.z] = local(d, -2, 3.7);
    }
    const [x, z] = this.free(this.P.x, this.P.z);
    this.teleport(x, z, Math.atan2(f.x - x, f.z - z));
    this.cam.bias = 0;
    this.cam.souk = f.k === "souk";
    if (this.cam.souk) this.r.zoom = this.zoomNow();
    this.follow(0, true);
    await this.settleView();
    this.place();
    this.life.step(0, this.t, this.P);
    this.paused = false; this.frozen = false; this.started = true;
    this.wake();
    await this.fade(1, 0.9);
    this.say(`You're at ${f.name}.`);
    return true;
  }
  // Fall in a few lengths behind a courier on a bicycle (the visitor's own, if they're on it), and go where the work goes.
  async rideAlong(id) {
    const E = this.errands, c = E.courier(id);
    if (!c || c.gone || this.frozen || !this.ready) return false;
    this.frozen = true;
    this.closeCard();
    E.along = null;
    this.reveal();
    await this.fade(0, 0.35);
    this.exitInside();
    const P = this.P, own = P.mode === "bike" ? P.ride : null, [x, z, yaw] = E.behind(c);
    this.teleport(x, z, yaw);
    this.paused = true; this.wake();
    await this.settle();
    let m = own ?? [...this.life.each()].find(b => b.id === "ride-along");
    if (m) this.life.take(m);
    else m = { k: "bike", id: "ride-along", col: BIKES[2 % BIKES.length], basket: true, v: 0.4 };
    Object.assign(m, { x, z, yaw });
    this.mount(m);
    E.along = c; E.alongRoute = null;
    this.cam.bias = 0;
    this.follow(0, true);
    await this.settleView();
    this.place();
    this.paused = false; this.frozen = false; this.started = true;
    this.wake();
    this.openErrand(c);
    await this.fade(1, 0.8);
    this.say(`You fall in behind ${c.name}.`);
    return true;
  }
  // Riding along: the bicycle keeps a few lengths behind, on the lanes the courier takes.
  rideOn(dt) {
    const P = this.P;
    if (P.mode !== "bike" || !this.errands.escort(P, dt)) { this.endRide(true); this.control(dt); return; }
    P.ty = this.footing("bike", P.x, P.z) ?? this.ground(P.x, P.z);
    P.y = damp(P.y, P.ty, 18, dt);
    P.headYaw = damp(P.headYaw, 0, 5, dt);
  }
  endRide(quiet = false) {
    const E = this.errands, c = E.along;
    if (!c) return;
    E.along = null;
    if (!quiet) this.say(`You let ${c.name} ride on.`);
    if (this.card === c.id) this.drawErrand();
  }

  // ---- for tests ----
  state() {
    const P = this.P, r = this.r, num = v => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
    return {
      x: num(P.x), y: num(P.y), z: num(P.z), yaw: num(P.yaw), mode: P.mode, speed: num(P.speed), run: num(P.run),
      target: this.target ? { x: num(this.target.x), z: num(this.target.z), run: !!this.target.run, path: this.target.path?.length ?? null, lost: !!this.target.lost } : null,
      card: this.card, hint: this.hintText, region: this.regionName, chunks: this.built.size, queued: this.queue.length,
      winScale: num(this.winScale), tags: [...this.tagEls.values()].filter(e => !e.hidden).map(e => e.textContent),
      agents: this.life.agents.map(a => [a.id, num(a.near)]), parts: this.merged.counts.reduce((s, n) => s + n, 0),
      dyn: this.dyn.total, glows: r.glows.count, ppu: num(r.ppuNow), scale: num(r.scale), zoom: num(this.zoomTo), full: this.full,
      win: [num(r.win.x), num(r.win.y), num(r.win.w), num(r.win.h)], near: this.near,
      errands: this.errands.state(), along: this.errands.along?.id ?? null, inside: this.inside?.id ?? null,
    };
  }
  // Run the world on a fixed clock, as if someone were holding keys or had clicked somewhere.
  sim(secs, { keys = [], target = null, hold = false, run = false } = {}) {
    const dt = 1 / 30, now = performance.now();
    this.held = new Set(keys);
    this.shift = run;
    if (keys.length) this.started = true;
    if (typeof target === "string") this.approach(target, run);
    else if (target) { this.target = { x: target[0], z: target[1], run, best: Infinity, since: 0 }; this.started = true; }
    const n = Math.round(secs / dt);
    for (let k = 0; k < n; k++) this.step(dt, now + k * dt * 1000, false);
    if (!hold) { this.held.clear(); this.shift = false; }
    this.paint(now + n * dt * 1000, dt);
    this.hintClock = this.placeClock = this.miniClock = 0;
    this.hud(dt);
    return this.state();
  }
  // Put the visitor on the nearest bicycle, pony or boat.
  borrow(kind) {
    this.exitInside();
    let best = null, bd = Infinity;
    for (const m of this.life.each()) if (m.k === kind) { const d = Math.hypot(m.x - this.P.x, m.z - this.P.z); if (d < bd) { bd = d; best = m; } }
    if (!best) return false;
    this.teleport(best.x, best.z);
    this.mount(best);
    return true;
  }
  dispose() {
    this.alive = false;
    this.wake();
    if (this.full) this.setFull(null);
    for (const off of this.offs) off();
    this.offs = [];
    this.ro?.disconnect(); this.io?.disconnect(); this.toolsRo?.disconnect();
    clearTimeout(this.sayTimer); clearTimeout(this.fullLater); clearTimeout(this.fullSettle); clearTimeout(this.placeTimer);
    this.map.dispose();
    this.sound?.dispose();
    this.trail.save(true);
    this.r.dispose();
  }
}

// Bring a [data-fleet] section to life. If the browser can't, the poster stays as a postcard.
export async function start(root, opts = {}) {
  let world = null;
  try {
    world = new World(root, opts);
    return await world.boot();
  } catch (e) {
    world?.dispose();
    root.classList.add("is-flat");
    root.classList.remove("is-live");
    throw e;
  }
}

const root = document.querySelector("[data-fleet]");
if (root) {
  // Going back to the home page, the picture and its name settle into the doorway there; otherwise the glen just fades.
  // Only home and the world opt in to the step, so leaving for any other page lets it go here (catching the ready promise
  // that rejects), before Chromium begins it, finds no opt-in on arrival and reports it skipped.
  addEventListener("pageswap", e => {
    const t = e.viewTransition, a = e.activation, to = a?.entry?.url && new URL(a.entry.url).pathname;
    if (!t) return;
    if (to !== "/" && to !== location.pathname) {
      t.ready.catch(() => {});
      return t.skipTransition();
    }
    if (!(to === "/" && a.navigationType === "traverse")) root.classList.add("is-leaving");
  });
  addEventListener("pageshow", () => root.classList.remove("is-leaving"));
  const q = new URLSearchParams(location.search);
  const num = k => { const v = q.get(k); return v != null && v !== "" && Number.isFinite(+v) ? +v : undefined; };
  const hour = num("hour"), debug = q.has("debug");
  const opts = { hour: hour == null ? undefined : ((hour % 24) + 24) % 24, at: q.get("at") || undefined, seed: num("seed"), t: num("t"),
    look: q.get("look") || "storybook", fresh: q.has("fresh"), previewClover: q.get("fresh") === "clover",
    preview: ["ping", "hotfix", "heartbeat", "memory-keeper"].find(id => id === q.get("fresh")), compare: q.has("compare") };
  start(root, opts).then(w => {
    if (!debug) return;
    window.__fleet = {
      ready: true, world: w, state: () => w.state(), sim: (s, o) => w.sim(s, o), act: () => { w.act(); return w.state(); },
      teleport: async (x, z, yaw) => { w.teleport(x, z, yaw); await w.settle(); return w.state(); },
      travel: async id => { w.paused = false; w.wake(); await w.travel(id); return w.state(); }, borrow: k => w.borrow(k) && w.state(),
      visit: async id => { w.paused = false; w.wake(); await w.visit(id); return w.state(); },
      full: mode => { w.setFull(mode ?? null); return w.state(); }, zoom: dir => { w.zoomBy(dir); return w.state(); },
      look: name => { w.useLook(name); w.syncZoom(); w.wake(); return w.r.lookName; },
      pause: (on = true) => { w.paused = on; w.wake(); },
      map: (open = true, dusk) => { if (open) w.map.open(dusk == null ? {} : { dusk }); else w.map.close(); return w.map.isOpen; },
      dusk: (on = true) => { w.map.dusk(on); return { on: w.map.night.on, lanterns: w.map.fleet?.lights.length ?? 0, threads: w.map.fleet?.threads.length ?? 0 }; },
      mapReady: () => w.map.ready,
      trail: () => ({ found: [...w.trail.found], steps: w.trail.steps.length / 2, progress: w.trail.progress }),
      forget: () => { w.trail.forget(); w.r.setFound(w.trail.found); w.explore(); w.wake(); return w.trail.found.size; },
      errands: () => w.errands.state(),
      sayso: id => { w.giveSayso(id); return w.errands.chain(id)?.verdict ?? null; },
      sendBack: id => { w.sendBack(id); return w.errands.chain(id)?.verdict ?? null; },
      ride: async id => { w.paused = false; w.wake(); await w.rideAlong(id); return w.state(); },
      travelStudy: async () => { w.paused = false; w.wake(); await w.travelStudy(); return w.state(); },
      gathering: async k => { w.paused = false; w.wake(); await w.map.go(`fete:${k}`); return w.state(); },
      study: () => { w.openStudy(); return w.state(); },
      errand: id => { w.openErrand(w.errands.courier(id)); return w.state(); },
      spots: () => w.spots.map(s => ({ ...s })),
      work: id => { w.openWork(id); return w.card; },
      sound: on => { if (on != null) w.sound.toggle(!!on); return w.sound.state(); },
      enter: async id => { w.paused = false; w.wake(); await w.enterInside(id); return w.state(); },
      leave: async () => { w.paused = false; w.wake(); await w.leaveInside(); return w.state(); },
      goWork: (id, run) => { w.paused = false; w.wake(); w.goWork(id, run); return w.target && { ...w.target, path: undefined }; },
    };
  }, e => {
    if (debug) window.__fleet = { ready: true, error: String(e?.message ?? e) };
    console.warn("agent(fleet) could not start:", e);
  });
}
