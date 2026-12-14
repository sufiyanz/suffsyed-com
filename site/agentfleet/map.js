// The glen's map, and the record of where the visitor has been that the storybook paints in from.
import { sample, field, STATIONS, FETES, PALETTE, LANE_HALF, STUDY, rng } from "./land.js";
import { TRACK } from "./circuit.js";
import { wayToStudy } from "./errands.js";

// The stretch of land the trail and the map cover: every house, the country between them and the near sands, two
// units a cell.
// Beyond it the glen runs on, unmapped.
export const BOX = { x0: -304, z0: -200, cell: 2, w: 280, h: 192 };
// The visitor marks the ground once per four-unit step; each mark paints solid out to CORE and fades out to REACH.
const STEP = 4, CORE = 14, REACH = 46, FIND = 26, MAX_STEPS = 12000, KEY = "fleet-trail";
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

export class Trail {
  constructor({ keep = true } = {}) {
    Object.assign(this, BOX);
    this.data = new Uint8Array(BOX.w * BOX.h);
    this.steps = []; this.stamped = new Set(); this.found = new Set();
    // dirty is the renderer's to clear; rev only ever counts up, for the map to tell when its wash is out of date.
    this.keep = keep; this.dirty = true; this.rev = 0; this.saveTimer = 0;
    if (keep) this.load();
  }
  get progress() { return this.found.size / STATIONS.length; }
  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (saved?.v !== 1) return;
    const s = Array.isArray(saved.steps) ? saved.steps : [];
    for (let k = 0; k + 1 < s.length; k += 2) this.mark(s[k] | 0, s[k + 1] | 0);
    for (const id of saved.found ?? []) if (STATIONS.some(st => st.id === id)) this.found.add(id);
  }
  save(now = false) {
    if (!this.keep) return;
    clearTimeout(this.saveTimer);
    const write = () => {
      try { localStorage.setItem(KEY, JSON.stringify({ v: 1, steps: this.steps, found: [...this.found] })); } catch {}
    };
    if (now) write();
    else this.saveTimer = setTimeout(write, 1500);
  }
  // Note where the visitor stands. Returns the houses newly found there, or null if nothing changed.
  visit(x, z) {
    let changed = this.mark(Math.floor(x / STEP), Math.floor(z / STEP)), found = null;
    for (const st of STATIONS) {
      if (this.found.has(st.id) || Math.hypot(st.x - x, st.z - z) > FIND) continue;
      this.found.add(st.id);
      (found ??= []).push(st.id);
      changed = true; this.rev++;
    }
    if (changed) this.save();
    return changed ? found ?? [] : null;
  }
  mark(i, j) {
    const key = `${i},${j}`;
    if (this.stamped.has(key)) return false;
    this.stamped.add(key);
    const cx = (i + 0.5) * STEP, cz = (j + 0.5) * STEP, { x0, z0, cell, w, h } = this;
    const a0 = Math.max(Math.floor((cx - REACH - x0) / cell), 0), a1 = Math.min(Math.ceil((cx + REACH - x0) / cell), w - 1);
    const b0 = Math.max(Math.floor((cz - REACH - z0) / cell), 0), b1 = Math.min(Math.ceil((cz + REACH - z0) / cell), h - 1);
    if (a0 > a1 || b0 > b1) return false;
    if (this.steps.length < MAX_STEPS * 2) this.steps.push(i, j);
    for (let b = b0; b <= b1; b++) {
      const dz = z0 + (b + 0.5) * cell - cz;
      for (let a = a0; a <= a1; a++) {
        const d = Math.hypot(x0 + (a + 0.5) * cell - cx, dz);
        if (d >= REACH) continue;
        const v = Math.round(ss(REACH, CORE, d) * 255), k = b * w + a;
        if (v > this.data[k]) this.data[k] = v;
      }
    }
    this.dirty = true; this.rev++;
    return true;
  }
  // How much of the ground at (x, z) has been seen, 0 to 1.
  at(x, z) {
    const a = Math.floor((x - this.x0) / this.cell), b = Math.floor((z - this.z0) / this.cell);
    return a < 0 || b < 0 || a >= this.w || b >= this.h ? 0 : this.data[b * this.w + a] / 255;
  }
  forget() {
    this.data.fill(0); this.steps = []; this.stamped.clear(); this.found.clear(); this.dirty = true; this.rev++;
    this.save(true);
  }
}

// ---- the map ---------------------------------------------------------------------
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const FIELDS = PALETTE.map(hex);
const PAPER = [246, 241, 229], GRAPHITE = [92, 92, 102];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (r, g, b) => [r * 255, g * 255, b * 255];
const SAND = rgb(0.87, 0.79, 0.54), LAWN = rgb(0.7, 0.78, 0.38), HEDGE = rgb(0.35, 0.53, 0.24), WALL = rgb(0.72, 0.7, 0.64);
const MOOR = rgb(0.71, 0.67, 0.43), HEATHER = rgb(0.63, 0.51, 0.6), SHALLOW = rgb(0.52, 0.76, 0.9), DEEP = rgb(0.22, 0.5, 0.78);
const SEA_DEEP = rgb(0.24, 0.36, 0.48), SHORE = rgb(0.88, 0.81, 0.58), DUNE = rgb(0.95, 0.8, 0.55), DUNE_PAPER = [240, 226, 200];

// The map lays out the glen as two sheets at twice the trail's grain: the land in its own colours, and the same land in
// pencil. Both maps show the pencil, washed over in colour wherever the visitor has been: the big one, opened from the
// small one in the window's corner (or M), and the small one itself, kept up as the visitor goes.
const UP = 2, MW = BOX.w * UP, MH = BOX.h * UP, MCELL = BOX.cell / UP, SPAN_X = BOX.w * BOX.cell, SPAN_Z = BOX.h * BOX.cell;
// The trail's soft edge as the wash's alpha, worked out once for every shade the trail can hold.
const ALPHA = Uint8ClampedArray.from({ length: 256 }, (_, v) => (v ? ss(0.5, 0.85, v / 255) * 255 : 0));
const INK = "40, 36, 44";
// The gatherings on the map ("fete:souk" and so on), and what's going on at each, for the line under it.
const feteOf = id => (id?.startsWith("fete:") ? FETES.find(f => f.k === id.slice(5)) ?? null : null);
// How far south of a gathering's middle its pin goes (metres): to the foot of its drawing, so its name never hides it.
const BELOW = { souk: 13.3, tennis: 7, circuit: 20 };
const DOING = {
  souk: "share a kebab with Skewer or borrow a flying carpet",
  tennis: "a seat beside Debounce, who always claps late",
  circuit: "seven racers at a stroll, and the ducks have right of way",
  halfway: "tea for the Sunday Club, once a lap",
};

// ---- the fleet at dusk ------------------------------------------------------------
// Pulled right back at nightfall, the glen is its agents: a lantern for each of the thousand, gathered about its house
// as thickly as the house keeps them, and the lanes from every house threaded in gold to the one study where the say-so
// is given. Evening blue is laid over the paper by multiplying, so the land still shows through it.
const DUSK = [58, 70, 112], TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5));
const clamp01 = x => Math.min(Math.max(x, 0), 1), ease = x => x * x * (3 - 2 * x);
// Seconds: the blue coming down, and when the houses start to light (nearest the study first) and how far apart.
const FALL = 0.9, LIFT = 0.35, FIRST = 0.45, APART = 0.17, ROAD = 0.05;
const plural = (n, one) => `${n.toLocaleString("en-GB")} ${one}${n === 1 ? "" : "s"}`;
// A lantern seen from above: a hot core in a warm halo, drawn once and stamped a thousand times, added together. The
// cool one is the say-so on its way back.
function lanternSprite(size, cool = false) {
  const c = document.createElement("canvas"), g = c.getContext("2d"), r = size / 2;
  c.width = c.height = size;
  if (!g) return c;
  const halo = g.createRadialGradient(r, r, 0, r, r, r);
  const stops = cool
    ? [[0, "255, 253, 246, 1"], [0.14, "246, 240, 222, .9"], [0.3, "220, 224, 230, .32"], [0.62, "200, 210, 230, .07"], [1, "200, 210, 230, 0"]]
    : [[0, "255, 249, 228, 1"], [0.14, "255, 228, 160, .95"], [0.3, "255, 186, 96, .42"], [0.62, "255, 150, 60, .1"], [1, "255, 140, 50, 0"]];
  for (const [at, rgba] of stops) halo.addColorStop(at, `rgba(${rgba})`);
  g.fillStyle = halo; g.fillRect(0, 0, size, size);
  return c;
}
// A thread as a measured polyline, to find points along it.
function thread(pts) {
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, S, len: S[S.length - 1] };
}
function along(T, s) {
  const { pts, S } = T;
  s = Math.min(Math.max(s, 0), T.len);
  let i = 0;
  while (i < S.length - 2 && S[i + 1] < s) i++;
  const d = S[i + 1] - S[i], k = d > 1e-6 ? (s - S[i]) / d : 0;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
}
const dry = (x, z) => { const s = sample(x, z); return Math.min(s.W, s.sea) > 0.5; };
export class GlenMap {
  constructor(world, root) {
    const $ = s => root.querySelector(s);
    this.world = world;
    this.el = {
      dialog: $("[data-fleet-map]"), canvas: $("[data-fleet-map-canvas]"), count: $("[data-fleet-map-count]"),
      close: $("[data-fleet-map-close]"), open: $("[data-fleet-map-open]"), caption: $("[data-fleet-map-caption]"),
      you: $("[data-fleet-map-you]"), dusk: $("[data-fleet-map-dusk]"), status: $("[data-fleet-map-status]"),
    };
    // The small map: its canvas, its size in css px (kept by the resize observer), and what it last drew.
    this.small = { canvas: $("[data-fleet-mini]"), count: $("[data-fleet-mini-count]"), found: $("[data-fleet-mini-found]"), w: 0, h: 0, key: "", shown: -1, at: 0 };
    this.places = [...root.querySelectorAll("[data-fleet-go]")];
    this.ok = !!(this.el.dialog && this.el.canvas && typeof this.el.dialog.showModal === "function");
    this.row = 0; this.building = 0; this.offs = []; this.fresh = false; this.washRev = -1; this.flash = 0;
    // The fleet at dusk: whether it's showing and since when (night), the lanterns once laid out (fleet), the frame
    // that keeps them flickering (raf), and the visitor's own choice this visit, if they've made one (choice).
    this.night = { on: false, at: -1e9, from: 0 }; this.fleet = null; this.raf = 0; this.choice = null; this.last = 0;
    if (!this.ok) { this.el.open?.setAttribute("hidden", ""); return; }
    const sheet = (w = MW, h = MH) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    this.colour = sheet(); this.pencil = sheet(); this.wash = sheet(); this.mask = sheet(BOX.w, BOX.h);
    this.colourPx = this.colour.getContext("2d").createImageData(MW, MH);
    this.pencilPx = this.pencil.getContext("2d").createImageData(MW, MH);
    this.maskPx = this.mask.getContext("2d").createImageData(BOX.w, BOX.h);
    this.heights = new Float32Array(MW * MH);
    for (const b of this.places) {
      const id = b.dataset.fleetGo, f = feteOf(id), st = id === "study" ? STUDY : f ? { x: f.x, z: f.z + (BELOW[f.k] ?? 0) } : STATIONS.find(s => s.id === id);
      if (!st) continue;
      b.point = st;
    }
  }
  get isOpen() { return !!this.el.dialog?.open; }
  get ready() { return this.row >= MH; }
  listen() {
    if (!this.ok) return;
    const d = this.el.dialog, on = (t, ev, f) => { t.addEventListener(ev, f); this.offs.push(() => t.removeEventListener(ev, f)); };
    on(this.el.open, "click", () => this.open());
    on(this.el.close, "click", () => d.close());
    if (this.el.dusk) on(this.el.dusk, "click", () => { this.choice = !this.night.on; this.dusk(this.choice); });
    on(d, "close", () => this.closed());
    // A click on the backdrop, outside the sheet, puts the map away.
    on(d, "click", e => { if (e.target === d) d.close(); });
    for (const b of this.places) {
      on(b, "click", () => this.go(b.dataset.fleetGo));
      const show = () => this.caption(b.dataset.fleetGo);
      on(b, "pointerenter", show); on(b, "focus", show);
      on(b, "pointerleave", () => this.caption(null)); on(b, "blur", () => this.caption(null));
    }
    const mini = this.small.canvas;
    this.ro = new ResizeObserver(entries => {
      for (const e of entries) {
        if (e.target === mini) { this.small.w = e.contentRect.width; this.small.h = e.contentRect.height; this.drawMini(true); }
        else if (this.isOpen) { this.labels(); this.draw(); }
      }
    });
    this.ro.observe(this.el.canvas);
    if (mini) this.ro.observe(mini);
  }
  // Keep the pins at their coordinates. Move the slips, not the destinations, when two names would share a tap.
  labels() {
    const W = this.el.canvas.clientWidth, H = this.el.canvas.clientHeight;
    const pins = this.places.map(b => {
      const [x, y] = this.at(b.point.x, b.point.z, W, H);
      return { b, x, y, w: b.offsetWidth, h: b.offsetHeight };
    });
    const boxes = pins.map(({ x, y }) => [x - 9, y - 9, x + 9, y + 9]);
    const P = this.world.P, [u, v] = this.at(P.x, P.z, W, H);
    boxes.push([u - 21, v - 35, u + 21, v + 5]);
    for (const { b, x, y, w, h } of pins.sort((a, b) => b.w - a.w)) {
      const left = Math.max(0, Math.min(W - w, x - w / 2));
      let best = Infinity, bx, by;
      for (let dy = 0; dy < H; dy += 4) {
        if (dy > best) break;
        for (const top of [y + 14 + dy, y - h - 14 - dy]) {
          if (top < 0 || top + h > H) continue;
          for (let dx = 0; dx <= W && dx < best; dx += 4) {
            for (const l of [left - dx, left + dx]) {
              if (l < 0 || l + w > W || boxes.some(([a, c, d, e]) => l < d + 2 && l + w > a - 2 && top < e + 2 && top + h > c - 2)) continue;
              const score = Math.hypot(dx, dy) + (top < y ? 6 : 0);
              if (score < best) { best = score; bx = l; by = top; }
            }
          }
        }
      }
      if (!Number.isFinite(best)) { bx = left; by = Math.max(0, Math.min(H - h, y + 14)); }
      boxes.push([bx, by, bx + w, by + h]);
      b.style.left = `${bx}px`; b.style.top = `${by}px`;
      const pin = b.querySelector(".fleet-map__pin");
      pin.style.left = `${x - bx}px`; pin.style.top = `${y - by}px`;
      const dx = x - bx - w / 2, dy = y - by - h / 2;
      b.style.setProperty("--thread", `${Math.hypot(dx, dy) - 5}px`);
      b.style.setProperty("--angle", `${Math.atan2(dy, dx)}rad`);
    }
  }
  // Lay the two sheets down a few rows at a time, between frames, so the glen never stalls for them. The small map
  // draws itself in as they come.
  build() {
    if (!this.ok || this.building || this.ready) return;
    const run = () => {
      this.building = 0;
      const t0 = performance.now();
      while (this.row < MH && performance.now() - t0 < 6) this.raster(this.row++);
      this.fresh = true;
      if (this.isOpen) this.draw();
      if (this.ready || t0 - this.small.at > 120) this.drawMini(true);
      if (this.row < MH) this.building = setTimeout(run, 16);
    };
    this.building = setTimeout(run, 0);
  }
  raster(b) {
    const C = this.colourPx.data, P = this.pencilPx.data, H = this.heights;
    const z = BOX.z0 + (b + 0.5) * MCELL;
    for (let a = 0; a < MW; a++) {
      const x = BOX.x0 + (a + 0.5) * MCELL, s = sample(x, z), k = b * MW + a;
      H[k] = s.h;
      // Light from the top left: the slope down to the right and towards the viewer darkens.
      const hl = a > 0 ? H[k - 1] : s.h, hu = b > 0 ? H[k - MW] : s.h;
      const shade = Math.min(Math.max(1 + ((hl - s.h) + (hu - s.h)) * 0.18, 0.72), 1.14);
      let c, p = PAPER, line = 0;
      const wet = Math.min(s.W, s.sea);
      if (wet < 0) {
        const depth = Math.min(-wet / 4, 1);
        c = s.sea < 0 ? mix(SHALLOW, SEA_DEEP, Math.sqrt(depth)) : mix(SHALLOW, DEEP, depth);
        // Even unwalked, the water is known: a pale wash, ruled in along the shore.
        p = mix(PAPER, [208, 222, 230], 0.75 + 0.25 * depth);
        line = 0.5 * (1 - ss(0.4, 1.6, -wet));
      } else {
        const f = field(x, z);
        c = FIELDS[f.pal];
        // Hedges and walls drawn as they stand: a green or grey band in colour, a light pencil line on the plan.
        if (f.type && f.border < 0.9) { c = mix(c, f.type === 1 ? HEDGE : WALL, 0.75); line = f.type === 1 ? 0.09 : 0.13; }
        c = mix(c, mix(MOOR, HEATHER, Math.min(Math.max((Math.sin(x * 0.05) * Math.cos(z * 0.043) + 0.2) * 1.4, 0), 1)), ss(0.3, 0.7, s.high));
        c = mix(c, LAWN, ss(0.4, 0.6, s.yard));
        if (wet < 1.2) { c = mix(c, SHORE, 0.7); line = Math.max(line, 0.5 * (1 - ss(0, 1.2, wet))); }
        // The sands: apricot in colour, and on the plan a warmer paper with the dunes drawn in as contours.
        if (s.sand > 0.02) {
          c = mix(c, DUNE, ss(0, 0.6, s.sand)); p = mix(p, DUNE_PAPER, ss(0, 0.6, s.sand));
          const f = s.h / 1.3 - Math.floor(s.h / 1.3);
          line = Math.max(line * (1 - s.sand), 0.14 * ss(0.3, 0.8, s.sand) * (1 - ss(0.04, 0.12, Math.min(f, 1 - f))));
        }
        if (s.lane < LANE_HALF + 0.3) { c = SAND; p = mix(PAPER, [222, 208, 180], 0.85); line = Math.max(line, 0.16 * ss(LANE_HALF + 0.3, LANE_HALF - 0.4, s.lane)); }
        c = c.map(v => v * shade);
        p = p.map(v => v * (1 + (shade - 1) * 0.55));
      }
      if (line) p = mix(p, GRAPHITE, line);
      C.set([c[0], c[1], c[2], 255], k * 4);
      P.set([p[0], p[1], p[2], 255], k * 4);
    }
  }
  // The glen holds still while the map is out (World.wake heeds it). It opens on the fleet at dusk when asked to (the
  // pull-back), when the visitor last chose it, or else when it's evening where they are.
  open({ dusk } = {}) {
    const w = this.world;
    if (!this.ok || this.isOpen || w.frozen || !w.ready) return;
    this.build();
    this.sync();
    const h = w.hourNow ?? 12;
    this.dusk(dusk ?? this.choice ?? (h >= 18 || h < 6), { quiet: true, delay: 0.25 });
    this.el.dialog.showModal();
    this.labels();
    // Start from where the visitor stands, when they stand somewhere named; at dusk, from the fleet's own toggle, so the
    // line under the map is the count of it.
    (this.night.on ? this.el.dusk : this.places.find(b => b.hasAttribute("aria-current")))?.focus({ preventScroll: true });
    w.held.clear(); w.target = null; w.wake();
    this.el.open?.setAttribute("aria-expanded", "true");
    this.draw();
    this.spin();
  }
  close() { if (this.isOpen) this.el.dialog.close(); }
  toggle() { if (this.isOpen) this.close(); else this.open(); }
  closed() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.el.open?.setAttribute("aria-expanded", "false");
    // Safari doesn't focus a clicked button, so a map opened from one gives focus back to the page and the glen's
    // keys go deaf; bring it home.
    const { stage, canvas } = this.world.el, a = document.activeElement;
    if (stage && !stage.contains(a)) canvas?.focus({ preventScroll: true });
    this.world.wake();
    this.drawMini(true);
  }
  get still() { return !!this.world.reduced?.matches; }
  // Nightfall over the map, or daylight back. The blue comes down and the houses light one by one, nearest the study
  // first; with reduced motion it's simply so.
  dusk(on, { quiet = false, delay = 0 } = {}) {
    const N = this.night, now = performance.now(), c = this.el.caption;
    if (on) this.lanterns();
    if (on !== N.on || delay) { N.from = N.on === on ? 0 : this.fall(now); N.on = on; N.at = now + delay * 1000; }
    this.el.dialog.classList.toggle("is-dusk", on);
    this.el.dusk?.setAttribute("aria-pressed", String(on));
    this.caption(null);
    // The count comes up under the map once the houses are mostly lit, the once.
    clearTimeout(this.lit);
    c?.classList.toggle("is-lighting", on && !this.still);
    if (on && !this.still) this.lit = setTimeout(() => c?.classList.remove("is-lighting"), 3400);
    if (this.el.status) this.el.status.textContent = quiet ? "" : on ? `The fleet at dusk: ${this.tally().join(", ")}. A lantern for every agent, and the lanes from each house threaded to your study.` : "The map by day.";
    if (this.isOpen) { this.draw(); this.spin(); }
  }
  // How far night has come down, 0 to 1.
  fall(now) {
    const N = this.night;
    if (this.still) return N.on ? 1 : 0;
    const t = (now - N.at) / 1000;
    return N.on ? N.from + (1 - N.from) * ease(clamp01(t / FALL)) : N.from * (1 - ease(clamp01(t / LIFT)));
  }
  // One person, the agents, the houses: counted from the houses themselves.
  tally() {
    const hs = [...this.world.houses.values()], n = hs.reduce((a, h) => a + (h.count | 0), 0);
    return ["1 person", plural(n, "agent"), plural(hs.length, "house")];
  }
  // Keep drawing while the lanterns flicker, the blue is coming or going, or the threads carry sparks.
  spin() {
    if (this.raf || !this.isOpen) return;
    const run = now => {
      this.raf = 0;
      if (!this.isOpen) return;
      this.draw(now);
      const N = this.night, settling = N.on ? now < N.at + 1000 * (FALL + 0.2) : now < N.at + 1000 * (LIFT + 0.1);
      if (!this.still && (settling || N.on)) this.raf = requestAnimationFrame(run);
    };
    this.raf = requestAnimationFrame(run);
  }
  // From the map straight to a house: put the map away and carry the visitor there, unless they're already by it.
  async go(id) {
    const w = this.world, f = feteOf(id);
    if (f) {
      this.close();
      if (!w.flight.flying && Math.hypot(w.P.x - f.x, w.P.z - f.z) < f.r + 8) { w.reveal(); w.say(`You're already at ${f.name}.`); return; }
      await w.travelFete(f);
      return;
    }
    if (id === "study") {
      this.close();
      if (!w.flight.flying && Math.hypot(w.P.x - STUDY.x, w.P.z - STUDY.z) < 30) { w.reveal(); w.goStudy(); w.say("You’re already by your study."); return; }
      await w.travelStudy();
      return;
    }
    const h = w.houses.get(id), st = STATIONS.find(s => s.id === id);
    if (!h || !st) return;
    this.close();
    if (!w.flight.flying && Math.hypot(w.P.x - st.x, w.P.z - st.z) < 30) { w.reveal(); w.say(`You're already by ${h.place}.`); return; }
    await w.travel(id);
  }
  // Which places are found and which one the visitor is at, in the words of the list and the counts. A newly found
  // place makes the small map's count jump (flash).
  sync(flash = false) {
    const w = this.world, T = w.trail, here = w.hereId?.(), n = T.found.size, all = STATIONS.length, S = this.small;
    const waiting = w.errands?.waiting().length ?? 0, byStudy = Math.hypot(w.P.x - STUDY.x, w.P.z - STUDY.z) < 16;
    for (const b of this.places) {
      const id = b.dataset.fleetGo, state = b.querySelector("[data-fleet-go-state]");
      // The study is always known, and says how much is waiting in its tray.
      if (id === "study") {
        b.classList.add("is-found");
        b.classList.toggle("is-waiting", waiting > 0);
        if (byStudy) b.setAttribute("aria-current", "location"); else b.removeAttribute("aria-current");
        if (state) state.textContent = `${byStudy ? ", you're here" : ""}${waiting ? `, ${waiting} waiting` : ""}`;
        continue;
      }
      const f = feteOf(id);
      if (f) {
        const at = Math.hypot(w.P.x - f.x, w.P.z - f.z) < f.r + 8;
        if (at) b.setAttribute("aria-current", "location"); else b.removeAttribute("aria-current");
        if (state) state.textContent = at ? ", you're here" : "";
        continue;
      }
      const found = T.found.has(id);
      b.classList.toggle("is-found", found);
      if (id === here) b.setAttribute("aria-current", "location");
      else b.removeAttribute("aria-current");
      if (state) state.textContent = id === here ? ", you're here" : found ? "" : ", not visited yet";
    }
    if (this.el.count) this.el.count.textContent = `${n} of ${all} places found`;
    if (S.count) S.count.textContent = `${n}/${all}`;
    if (S.found) S.found.textContent = `, ${n} of ${all} places found`;
    const btn = this.el.open;
    if (flash && btn && S.shown >= 0 && n > S.shown) {
      btn.classList.remove("is-new"); void btn.offsetWidth; btn.classList.add("is-new");
      clearTimeout(this.flash);
      this.flash = setTimeout(() => btn.classList.remove("is-new"), 1800);
    }
    S.shown = n;
  }
  // The line under the map: the place under the pointer and how it stands with the visitor, or else where they are.
  // At dusk it's the count of the fleet instead, and a house says how many agents it keeps.
  caption(id) {
    const c = this.el.caption, w = this.world, h = id && w.houses.get(id), dusk = this.night.on, f = feteOf(id);
    if (!c) return;
    const here = w.hereId?.(), part = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
    if (f) {
      const at = Math.hypot(w.P.x - f.x, w.P.z - f.z) < f.r + 8;
      c.replaceChildren(part("b", f.name), ` · ${DOING[f.k] ?? "a gathering"} `, part("i", at ? "You're here" : "All welcome"));
    } else if (id === "study") {
      const n = w.errands?.waiting().length ?? 0;
      c.replaceChildren(part("b", "Your study"), dusk ? " · one person, the say-so for all of them " : " · where their best things wait for your say-so ", part("i", n ? `${n} waiting` : "Nothing waiting"));
    } else if (h) {
      const state = id === here ? "You're here" : w.trail.found.has(id) ? "Visited" : "Not visited yet";
      c.replaceChildren(part("b", h.place), dusk ? ` · ${plural(h.count | 0, "agent")} ` : ` · ${h.name} `, part("i", state));
    } else if (dusk) {
      const t = part("span", "", "fleet-map__tally");
      this.tally().forEach((s, k) => {
        const at = s.indexOf(" ");
        if (k) t.append(part("span", "·", "fleet-map__dot"));
        t.append(part("b", s.slice(0, at)), s.slice(at));
      });
      c.replaceChildren(t);
    } else {
      const study = Math.hypot(w.P.x - STUDY.x, w.P.z - STUDY.z) < 16, at = here && w.houses.get(here);
      const where = study ? "You’re by your study. " : at ? `You're by ${at.place}. ` : w.regionName ? `You're near ${w.regionName}. ` : "";
      c.replaceChildren(where, "Choose a place to go there.");
    }
  }
  // Where the thousand lanterns hang, worked out once. Each house keeps its agents' lanterns about it in a sunflower
  // whose size goes with how many there are, kept off the water, with a few out along its thread to the study, on their
  // way. The houses light in turn, nearest the study first, and each lantern a beat apart from its neighbours.
  lanterns() {
    if (this.fleet) return this.fleet;
    const w = this.world, lights = [], threads = [], pools = [];
    const sts = STATIONS.filter(st => (w.houses.get(st.id)?.count | 0) > 0)
      .sort((a, b) => Math.hypot(a.x - STUDY.x, a.z - STUDY.z) - Math.hypot(b.x - STUDY.x, b.z - STUDY.z));
    sts.forEach((st, k) => {
      const n = w.houses.get(st.id).count | 0, R = rng(4200 + k * 97), T = thread(wayToStudy(st)), lit = FIRST + k * APART;
      const road = T.len > 12 ? Math.round(n * ROAD) : 0, m = n - road, rad = 4 + 2.1 * Math.sqrt(n);
      threads.push({ T, lit, R: rng(5100 + k * 61) });
      pools.push({ x: st.x, z: st.z, r: rad * 1.7, lit });
      for (let i = 0; i < n; i++) {
        let x = st.x, z = st.z;
        if (i < road) {
          const [px, pz] = along(T, T.len * (0.12 + 0.76 * R())), a = R() * TAU, j = R() * 1.2;
          x = px + Math.cos(a) * j; z = pz + Math.sin(a) * j;
        } else {
          const j = i - road;
          for (let t = 0; t < 8; t++) {
            const r = rad * Math.sqrt((j + 0.5) / m) * (0.8 + 0.4 * R()) + t * 0.8, a = j * GOLDEN + (R() - 0.5) * 0.4 + t * 0.7;
            const cx = st.x + Math.cos(a) * r, cz = st.z + Math.sin(a) * r;
            if (dry(cx, cz)) { x = cx; z = cz; break; }
          }
        }
        lights.push({ x, z, on: lit + R() * 0.5 + (i < road ? 0.4 : 0), phase: R() * TAU, rate: 1.2 + R() * 2.4, size: 0.75 + R() * 0.5 });
      }
    });
    // Along every thread, a few sparks: work going up to the study (amber) and the say-so coming back (cream).
    const sparks = [];
    threads.forEach((th, j) => {
      if (th.T.len < 12) return;
      for (let i = 0; i < 2; i++) sparks.push({ th, off: th.R(), v: 26 + th.R() * 14, home: i === 1 && j % 2 === 0 });
    });
    return (this.fleet = { lights, threads, sparks, pools, warm: null, cool: null, size: 0 });
  }
  // Nightfall laid over the day's map at k (0 to 1): the blue, then the threads, the sparks on them, the lanterns.
  nightfall(g, W, H, dpr, k, now) {
    const F = this.lanterns(), still = this.still, t = still ? 1e6 : (now - this.night.at) / 1000;
    g.save();
    // The evening blue, multiplied, so the pencil and the wash still read through it; darker at the edges.
    g.globalCompositeOperation = "multiply";
    g.fillStyle = `rgb(${DUSK.map(c => Math.round(255 - (255 - c) * k))})`;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over";
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.56);
    vg.addColorStop(0, "rgba(14, 18, 40, 0)"); vg.addColorStop(1, `rgba(14, 18, 40, ${0.5 * k})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    // Each house's thread runs out to the study once the house is lit: a glow, and a fine gold line along it.
    const sx = W / SPAN_X, sz = H / SPAN_Z, ppm = W / dpr / SPAN_X;
    const trace = (T, upto) => {
      const { pts, S } = T;
      g.moveTo((pts[0][0] - BOX.x0) * sx, (pts[0][1] - BOX.z0) * sz);
      for (let i = 1; i < pts.length; i++) {
        if (S[i] > upto) { const [x, z] = along(T, upto); g.lineTo((x - BOX.x0) * sx, (z - BOX.z0) * sz); break; }
        g.lineTo((pts[i][0] - BOX.x0) * sx, (pts[i][1] - BOX.z0) * sz);
      }
    };
    g.lineCap = "round"; g.lineJoin = "round";
    for (const [width, colour] of [[4.5, `rgba(255, 176, 90, ${0.12 * k})`], [1.1, `rgba(255, 214, 150, ${0.55 * k})`]]) {
      g.lineWidth = width * dpr; g.strokeStyle = colour;
      g.beginPath();
      for (const th of F.threads) {
        const e = ease(clamp01((t - th.lit - 0.25) / 1.1));
        if (e > 0) trace(th.T, th.T.len * e);
      }
      g.stroke();
    }
    // Light adds up: lanterns and sparks are stamped on with "lighter", so thick clusters burn brighter.
    const base = Math.min(Math.max(8 * ppm, 6), 12) * dpr, size = Math.ceil(base * 1.7);
    if (F.size !== size) { F.size = size; F.warm = lanternSprite(size); F.cool = lanternSprite(size, true); }
    g.globalCompositeOperation = "lighter";
    // The study first: one warm light for the one person.
    const [ux, uz] = this.at(STUDY.x, STUDY.z, W, H), us = ease(clamp01((t - 0.1) / 0.7)), ur = Math.max(26 * ppm, 16) * dpr;
    if (us > 0) {
      const sg = g.createRadialGradient(ux, uz, 0, ux, uz, ur);
      sg.addColorStop(0, `rgba(255, 226, 160, ${0.75 * us * k})`); sg.addColorStop(0.35, `rgba(255, 170, 80, ${0.22 * us * k})`); sg.addColorStop(1, "rgba(255, 150, 60, 0)");
      g.fillStyle = sg; g.fillRect(ux - ur, uz - ur, 2 * ur, 2 * ur);
    }
    // Each house's own pool of light, as big as its lanterns are many, coming up as they're lit.
    for (const P of F.pools) {
      const e = ease(clamp01((t - P.lit) / 1.2));
      if (e <= 0) continue;
      const [x, y] = this.at(P.x, P.z, W, H), r = P.r * sx, pg = g.createRadialGradient(x, y, 0, x, y, r);
      pg.addColorStop(0, `rgba(255, 170, 80, ${0.26 * e * k})`); pg.addColorStop(0.5, `rgba(255, 140, 60, ${0.1 * e * k})`); pg.addColorStop(1, "rgba(255, 130, 50, 0)");
      g.fillStyle = pg; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const secs = now / 1000;
    for (const L of F.lights) {
      const e = (t - L.on) / 0.35;
      if (e <= 0) continue;
      const fl = still ? 1 : 0.8 + 0.2 * Math.sin(secs * L.rate + L.phase), pop = 1 + 0.6 * (1 - ease(clamp01((t - L.on) / 0.9)));
      const s = base * L.size * pop, [x, y] = this.at(L.x, L.z, W, H);
      g.globalAlpha = ease(clamp01(e)) * fl * k * 0.85;
      g.drawImage(F.warm, x - s / 2, y - s / 2, s, s);
    }
    if (!still) {
      for (const sp of F.sparks) {
        const e = clamp01((t - sp.th.lit - 1.5) / 0.6);
        if (e <= 0) continue;
        const T = sp.th.T, run = (sp.off * T.len + sp.v * t) % T.len, [x, z] = along(T, sp.home ? T.len - run : run);
        const [px, py] = this.at(x, z, W, H), s = base * 1.25, edge = Math.min(run, T.len - run);
        g.globalAlpha = e * k * Math.min(edge / 6, 1);
        g.drawImage(sp.home ? F.cool : F.warm, px - s / 2, py - s / 2, s, s);
      }
    }
    g.restore();
  }
  // Bring the pencil and colour sheets and the wash up to date: the sheets as they're laid, the wash as the trail grows.
  washed() {
    const T = this.world.trail;
    if (this.fresh) {
      this.pencil.getContext("2d").putImageData(this.pencilPx, 0, 0);
      this.colour.getContext("2d").putImageData(this.colourPx, 0, 0);
      this.fresh = false; this.washRev = -1;
    }
    if (this.washRev === T.rev) return;
    this.washRev = T.rev;
    // The colour shows through only where the trail has reached: the trail, as a soft mask, cut from the colour sheet.
    const out = this.maskPx.data, data = T.data;
    for (let k = 0, n = data.length; k < n; k++) out[k * 4 + 3] = ALPHA[data[k]];
    this.mask.getContext("2d").putImageData(this.maskPx, 0, 0);
    const wash = this.wash.getContext("2d");
    wash.save();
    wash.clearRect(0, 0, MW, MH);
    wash.imageSmoothingEnabled = true; wash.imageSmoothingQuality = "high";
    wash.drawImage(this.mask, 0, 0, MW, MH);
    wash.globalCompositeOperation = "source-in";
    wash.drawImage(this.colour, 0, 0);
    wash.restore();
  }
  // The glen on paper, either size: the pencil, hatched over where it hasn't been walked, washed where it has.
  paint(g, W, H, dpr, hatch) {
    this.washed();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.fillStyle = `rgb(${PAPER})`; g.fillRect(0, 0, W, H);
    g.drawImage(this.pencil, 0, 0, W, H);
    g.strokeStyle = "rgba(92, 92, 102, .08)"; g.lineWidth = Math.max(dpr * 0.8, 1);
    g.beginPath();
    for (let d = -H; d < W; d += hatch * dpr) { g.moveTo(d, H); g.lineTo(d + H, 0); }
    g.stroke();
    g.drawImage(this.wash, 0, 0, W, H);
  }
  // A world point on a W × H drawing of the glen.
  at(x, z, W, H) { return [((x - BOX.x0) / SPAN_X) * W, ((z - BOX.z0) / SPAN_Z) * H]; }
  // The visitor: an ink dot in a paper ring, with a pale wedge for the way they face. Returns where it went, if on the map.
  visitor(g, W, H, dpr, r) {
    const P = this.world.P, [px, pz] = this.at(P.x, P.z, W, H);
    if (!(px > 0 && px < W && pz > 0 && pz < H)) return null;
    const R = r * dpr, face = Math.atan2(Math.cos(P.yaw), Math.sin(P.yaw)), TAU = Math.PI * 2;
    const cone = g.createRadialGradient(px, pz, R * 0.6, px, pz, R * 3.4);
    cone.addColorStop(0, `rgba(${INK}, .34)`); cone.addColorStop(1, `rgba(${INK}, 0)`);
    g.fillStyle = cone;
    g.beginPath(); g.moveTo(px, pz); g.arc(px, pz, R * 3.4, face - 0.48, face + 0.48); g.closePath(); g.fill();
    g.fillStyle = "rgba(255, 252, 244, .92)";
    g.beginPath(); g.arc(px, pz, R, 0, TAU); g.fill();
    g.strokeStyle = `rgba(${INK}, .85)`; g.lineWidth = 1.5 * dpr;
    g.beginPath(); g.arc(px, pz, R, 0, TAU); g.stroke();
    g.fillStyle = `rgb(${INK})`;
    g.beginPath(); g.arc(px, pz, R * 0.43, 0, TAU); g.fill();
    return [px, pz];
  }
  // The gatherings, drawn to scale in ink over the land: the circuit's lap in tarmac with its centre line, the court on
  // its lawn with the net across, the souk's ring of striped stalls about its fountain (open on the crossroads side), and
  // the hut on the lane in tea-rose.
  gatherings(g, W, H, dpr) {
    const m = W / SPAN_X, TAU = Math.PI * 2, ink = `rgba(${INK}, .78)`, hair = Math.max(0.8 * dpr, 0.7);
    for (const f of FETES) {
      const [x, y] = this.at(f.x, f.z, W, H);
      if (!(x > -40 * dpr && x < W + 40 * dpr && y > -40 * dpr && y < H + 40 * dpr)) continue;
      g.save(); g.translate(x, y); g.lineJoin = "round"; g.lineCap = "round";
      if (f.k === "circuit") {
        // Through the midpoints, bending at each point: near enough the lap's own curve at this size.
        const n = TRACK.length, p = k => TRACK[(k + n) % n], mid = k => [((p(k)[0] + p(k + 1)[0]) / 2) * m, ((p(k)[1] + p(k + 1)[1]) / 2) * m];
        g.beginPath(); g.moveTo(...mid(n - 1));
        for (let k = 0; k < n; k++) g.quadraticCurveTo(p(k)[0] * m, p(k)[1] * m, ...mid(k));
        g.closePath();
        g.strokeStyle = ink; g.lineWidth = Math.max(4 * m, 1.8 * dpr) + 2 * hair; g.stroke();
        g.strokeStyle = "rgb(150, 144, 136)"; g.lineWidth = Math.max(4 * m, 1.8 * dpr); g.stroke();
        g.strokeStyle = "rgba(255, 252, 244, .9)"; g.lineWidth = hair * 0.8; g.setLineDash([2 * dpr, 2.2 * dpr]); g.stroke(); g.setLineDash([]);
      } else if (f.k === "tennis") {
        g.rotate(-f.yaw);
        const a = Math.max(5.5 * m, 2 * dpr), b = Math.max(11.9 * m, 4.4 * dpr);
        g.fillStyle = "rgba(134, 178, 96, .75)"; g.fillRect(-a, -b, 2 * a, 2 * b);
        g.strokeStyle = ink; g.lineWidth = hair; g.strokeRect(-a, -b, 2 * a, 2 * b);
        g.beginPath(); g.moveTo(-a * 1.25, 0); g.lineTo(a * 1.25, 0); g.stroke();
      } else if (f.k === "souk") {
        const R = f.r * 0.68 * m, s = Math.max(2.2 * m, 1.6 * dpr);
        g.fillStyle = "rgba(236, 212, 166, .8)"; g.beginPath(); g.arc(0, 0, f.r * 0.92 * m, 0, TAU); g.fill();
        g.strokeStyle = ink; g.lineWidth = hair; g.setLineDash([1.6 * dpr, 1.8 * dpr]); g.stroke(); g.setLineDash([]);
        for (let k = 0; k < 8; k++) {
          const t = f.yaw + 0.7 + (k * (TAU - 1.4)) / 7, sx = Math.sin(t) * R, sz = Math.cos(t) * R;
          g.save(); g.translate(sx, sz); g.rotate(-t);
          g.fillStyle = k % 2 ? "#f6ecd6" : "#b5543c"; g.fillRect(-s, -s * 0.7, 2 * s, 1.4 * s);
          g.strokeStyle = ink; g.lineWidth = hair * 0.8; g.strokeRect(-s, -s * 0.7, 2 * s, 1.4 * s);
          g.restore();
        }
        g.fillStyle = "rgb(120, 170, 200)"; g.beginPath(); g.arc(0, 0, Math.max(1.4 * m, 1.3 * dpr), 0, TAU); g.fill();
        g.strokeStyle = ink; g.lineWidth = hair * 0.8; g.stroke();
      } else {
        const s = Math.max(1.8 * m, 1.6 * dpr);
        g.fillStyle = "#f2c9d2"; g.fillRect(-s, -s, 2 * s, 2 * s);
        g.strokeStyle = ink; g.lineWidth = hair; g.strokeRect(-s, -s, 2 * s, 2 * s);
      }
      g.restore();
    }
  }
  // The study, a square of ink with the tray's count on it when something waits; and the couriers on their rounds, small
  // red dots (the post's colour) for the say-so and grey for the routine errands and the rounds.
  errands(g, W, H, dpr, s) {
    const w = this.world, E = w.errands, TAU = Math.PI * 2;
    const [x, y] = this.at(STUDY.x, STUDY.z, W, H), r = 4.2 * s * dpr, n = E?.waiting().length ?? 0;
    g.fillStyle = "#fbf6ea"; g.strokeStyle = `rgba(${INK}, .9)`; g.lineWidth = 1.2 * dpr;
    g.fillRect(x - r, y - r, 2 * r, 2 * r); g.strokeRect(x - r, y - r, 2 * r, 2 * r);
    g.fillStyle = n ? "#a8322c" : `rgba(${INK}, .7)`;
    g.fillRect(x - r * 0.45, y - r * 0.45, r * 0.9, r * 0.9);
    if (!E) return;
    for (const [cx, cz, kind] of E.dots()) {
      const [px, pz] = this.at(cx, cz, W, H);
      if (!(px > 0 && px < W && pz > 0 && pz < H)) continue;
      g.beginPath(); g.arc(px, pz, 2.4 * s * dpr, 0, TAU);
      g.fillStyle = kind !== "sayso" ? "rgba(92, 92, 102, .85)" : "#b5332e"; g.fill();
      g.strokeStyle = "rgba(255, 252, 244, .95)"; g.lineWidth = dpr; g.stroke();
    }
  }
  draw(now = performance.now()) {
    const cv = this.el.canvas, bw = cv.clientWidth, bh = cv.clientHeight;
    clearTimeout(this.redraw);
    if (bw < 2) return;
    // The layout size, not the box on screen, which the dialog's opening scale shrinks for a moment.
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(bw * dpr), H = Math.round(bh * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    // WebKit hands back no context while its canvas memory is short (just after a reload, say, before the last
    // page's canvases are let go); try again in a moment. The places list works without the drawing.
    const g = cv.getContext("2d"), T = this.world.trail;
    if (!g) { if (this.isOpen) this.redraw = setTimeout(() => this.isOpen && this.draw(), 400); return; }
    g.save();
    this.paint(g, W, H, dpr, 7);
    // The way the visitor has come, dotted in ink from step to step (a jump, by map or by name, lifts the pen).
    const sx = W / SPAN_X, sz = H / SPAN_Z, st = T.steps;
    g.strokeStyle = `rgba(${INK}, .45)`; g.lineWidth = 1.4 * dpr; g.lineCap = "round"; g.setLineDash([0.1, 5 * dpr]);
    g.beginPath();
    for (let k = 0; k + 1 < st.length; k += 2) {
      const X = ((st[k] + 0.5) * 4 - BOX.x0) * sx, Z = ((st[k + 1] + 0.5) * 4 - BOX.z0) * sz;
      const near = k >= 2 && Math.abs(st[k] - st[k - 2]) <= 1 && Math.abs(st[k + 1] - st[k - 1]) <= 1;
      if (near) g.lineTo(X, Z); else g.moveTo(X, Z);
    }
    g.stroke();
    g.setLineDash([]);
    this.gatherings(g, W, H, dpr);
    const k = this.fall(now);
    if (k > 0.002) this.nightfall(g, W, H, dpr, k, now);
    this.errands(g, W, H, dpr, 1.4);
    const v = this.visitor(g, W, H, dpr, 7);
    g.restore();
    const you = this.el.you;
    if (you) {
      you.hidden = !v;
      if (v) { you.style.left = `${(v[0] / W) * 100}%`; you.style.top = `${(v[1] / H) * 100}%`; }
    }
  }
  // The small map in the window's corner. It's cheap, but it only draws when something on it would change: the trail,
  // the visitor moving a pixel or turning, the house they're by, the sheets coming in, or its size.
  drawMini(force = false) {
    const S = this.small, cv = S.canvas, w = this.world;
    if (!this.ok || !cv || S.w < 2 || this.isOpen) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(S.w * dpr), H = Math.round(S.h * dpr), P = w.P;
    const [px, pz] = this.at(P.x, P.z, W, H), here = w.ready ? w.hereId?.() ?? "" : "";
    // The couriers move the small map too, a pixel at a time.
    const post = (w.errands?.dots() ?? []).map(([x, z]) => this.at(x, z, W, H).map(Math.round).join(",")).join(";") + `|${w.errands?.waiting().length ?? 0}`;
    const key = `${W}x${H}|${w.trail.rev}|${Math.round(px)},${Math.round(pz)}|${Math.round(P.yaw * 10)}|${here}|${this.row}|${post}`;
    if (!force && key === S.key) return;
    S.key = key; S.at = performance.now();
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext("2d"), TAU = Math.PI * 2;
    // No context yet (see draw): forget the key, so the next tick tries again.
    if (!g) { S.key = ""; return; }
    g.save();
    this.paint(g, W, H, dpr, 5);
    // What the window is looking at, as a faint pencilled patch: where its corners fall on the ground.
    const r = w.r, win = r?.win;
    if (w.ready && win?.w) {
      const pts = [[win.x, win.y], [win.x + win.w, win.y], [win.x + win.w, win.y + win.h], [win.x, win.y + win.h]]
        .map(([x, y]) => r.unproject(x, y, (a, b) => w.ground(a, b)));
      if (pts.every(q => q && Math.hypot(q[0] - P.x, q[1] - P.z) < 400)) {
        g.beginPath();
        pts.forEach((q, k) => { const [x, y] = this.at(q[0], q[1], W, H); if (k) g.lineTo(x, y); else g.moveTo(x, y); });
        g.closePath();
        g.fillStyle = `rgba(${INK}, .05)`; g.fill();
        g.strokeStyle = `rgba(${INK}, .32)`; g.lineWidth = dpr; g.setLineDash([3 * dpr, 2.5 * dpr]); g.stroke(); g.setLineDash([]);
      }
    }
    this.gatherings(g, W, H, dpr);
    // The houses: found ones as a dot in their own paper, the rest only a dashed ring in pencil; the one the visitor
    // is by gets a ring of its own.
    for (const st of STATIONS) {
      const [x, y] = this.at(st.x, st.z, W, H), found = w.trail.found.has(st.id), paper = w.houses.get(st.id)?.paper;
      if (st.id === here) {
        g.strokeStyle = `rgba(${INK}, .5)`; g.lineWidth = dpr;
        g.beginPath(); g.arc(x, y, 8.5 * dpr, 0, TAU); g.stroke();
      }
      g.beginPath(); g.arc(x, y, (found ? 4.2 : 3.6) * dpr, 0, TAU);
      if (found) {
        g.fillStyle = paper || "#fff"; g.fill();
        g.strokeStyle = `rgba(${INK}, .9)`; g.lineWidth = 1.2 * dpr; g.stroke();
      } else {
        g.fillStyle = "rgba(246, 241, 229, .7)"; g.fill();
        g.strokeStyle = "rgba(92, 92, 102, .6)"; g.lineWidth = dpr; g.setLineDash([1.6 * dpr, 1.6 * dpr]); g.stroke(); g.setLineDash([]);
      }
    }
    if (w.ready) { this.errands(g, W, H, dpr, 0.9); this.visitor(g, W, H, dpr, 4.5); }
    g.restore();
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.building); clearTimeout(this.flash); clearTimeout(this.redraw); clearTimeout(this.lit);
    for (const off of this.offs) off();
    this.ro?.disconnect();
  }
}
