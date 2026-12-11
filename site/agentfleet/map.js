// The glen's map, and the record of where the visitor has been that the storybook paints in from.
import { sample, field, STATIONS, PALETTE, LANE_HALF } from "./land.js";

// The stretch of land the trail and the map cover: all ten houses and the country between them, two units a cell.
// Beyond it the glen runs on, unmapped.
export const BOX = { x0: -176, z0: -200, cell: 2, w: 224, h: 192 };
// The visitor marks the ground once per four-unit step; each mark paints solid out to CORE and fades out to REACH.
const STEP = 4, CORE = 14, REACH = 46, FIND = 26, MAX_STEPS = 12000, KEY = "fleet-trail";
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

export class Trail {
  constructor({ keep = true } = {}) {
    Object.assign(this, BOX);
    this.data = new Uint8Array(BOX.w * BOX.h);
    this.steps = []; this.stamped = new Set(); this.found = new Set();
    this.keep = keep; this.dirty = true; this.saveTimer = 0;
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
      changed = true;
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
    this.dirty = true;
    return true;
  }
  // How much of the ground at (x, z) has been seen, 0 to 1.
  at(x, z) {
    const a = Math.floor((x - this.x0) / this.cell), b = Math.floor((z - this.z0) / this.cell);
    return a < 0 || b < 0 || a >= this.w || b >= this.h ? 0 : this.data[b * this.w + a] / 255;
  }
  forget() {
    this.data.fill(0); this.steps = []; this.stamped.clear(); this.found.clear(); this.dirty = true;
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
const SEA_DEEP = rgb(0.24, 0.36, 0.48), SHORE = rgb(0.88, 0.81, 0.58);

// The map lays out the glen as two sheets at twice the trail's grain: the land in its own colours, and the same land in
// pencil. Opening it shows the pencil, washed over in colour wherever the visitor has been.
const UP = 2, MW = BOX.w * UP, MH = BOX.h * UP, MCELL = BOX.cell / UP;
export class GlenMap {
  constructor(world, root) {
    const $ = s => root.querySelector(s);
    this.world = world;
    this.el = {
      dialog: $("[data-fleet-map]"), canvas: $("[data-fleet-map-canvas]"), count: $("[data-fleet-map-count]"),
      close: $("[data-fleet-map-close]"), open: $("[data-fleet-map-open]"), caption: $("[data-fleet-map-caption]"),
    };
    this.places = [...root.querySelectorAll("[data-fleet-go]")];
    this.ok = !!(this.el.dialog && this.el.canvas && typeof this.el.dialog.showModal === "function");
    this.row = 0; this.building = 0; this.offs = [];
    if (!this.ok) { this.el.open?.setAttribute("hidden", ""); return; }
    const sheet = (w = MW, h = MH) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    this.colour = sheet(); this.pencil = sheet(); this.wash = sheet(); this.mask = sheet(BOX.w, BOX.h);
    this.colourPx = this.colour.getContext("2d").createImageData(MW, MH);
    this.pencilPx = this.pencil.getContext("2d").createImageData(MW, MH);
    this.heights = new Float32Array(MW * MH);
    for (const b of this.places) {
      const st = STATIONS.find(s => s.id === b.dataset.fleetGo);
      if (!st) continue;
      b.style.left = `${((st.x - BOX.x0) / (BOX.w * BOX.cell)) * 100}%`;
      b.style.top = `${((st.z - BOX.z0) / (BOX.h * BOX.cell)) * 100}%`;
    }
  }
  get isOpen() { return !!this.el.dialog?.open; }
  get ready() { return this.row >= MH; }
  listen() {
    if (!this.ok) return;
    const d = this.el.dialog, on = (t, ev, f) => { t.addEventListener(ev, f); this.offs.push(() => t.removeEventListener(ev, f)); };
    on(this.el.open, "click", () => this.open());
    on(this.el.close, "click", () => d.close());
    on(d, "close", () => this.closed());
    // A click on the backdrop, outside the sheet, puts the map away.
    on(d, "click", e => { if (e.target === d) d.close(); });
    for (const b of this.places) {
      on(b, "click", () => this.go(b.dataset.fleetGo));
      const show = () => this.caption(b.dataset.fleetGo);
      on(b, "pointerenter", show); on(b, "focus", show);
      on(b, "pointerleave", () => this.caption(null)); on(b, "blur", () => this.caption(null));
    }
    this.ro = new ResizeObserver(() => { if (this.isOpen) this.draw(); });
    this.ro.observe(this.el.canvas);
  }
  // Lay the two sheets down a few rows at a time, between frames, so the glen never stalls for them.
  build() {
    if (!this.ok || this.building || this.ready) return;
    const run = () => {
      this.building = 0;
      const t0 = performance.now();
      while (this.row < MH && performance.now() - t0 < 6) this.raster(this.row++);
      if (this.isOpen) this.draw();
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
        if (s.lane < LANE_HALF + 0.3) { c = SAND; p = mix(PAPER, [222, 208, 180], 0.85); line = Math.max(line, 0.16 * ss(LANE_HALF + 0.3, LANE_HALF - 0.4, s.lane)); }
        c = c.map(v => v * shade);
        p = p.map(v => v * (1 + (shade - 1) * 0.55));
      }
      if (line) p = mix(p, GRAPHITE, line);
      C.set([c[0], c[1], c[2], 255], k * 4);
      P.set([p[0], p[1], p[2], 255], k * 4);
    }
  }
  // The glen holds still while the map is out (World.wake heeds it).
  open() {
    const w = this.world;
    if (!this.ok || this.isOpen || w.frozen || !w.ready) return;
    this.build();
    this.sync();
    this.caption(null);
    this.el.dialog.showModal();
    // Start from where the visitor stands, when they stand somewhere named.
    this.places.find(b => b.hasAttribute("aria-current"))?.focus({ preventScroll: true });
    w.held.clear(); w.target = null; w.wake();
    this.draw();
    this.el.open?.setAttribute("aria-expanded", "true");
  }
  close() { if (this.isOpen) this.el.dialog.close(); }
  toggle() { if (this.isOpen) this.close(); else this.open(); }
  closed() {
    this.el.open?.setAttribute("aria-expanded", "false");
    this.world.wake();
  }
  // From the map straight to a house: put the map away and carry the visitor there, unless they're already by it.
  async go(id) {
    const w = this.world, h = w.houses.get(id), st = STATIONS.find(s => s.id === id);
    if (!h || !st) return;
    this.close();
    if (Math.hypot(w.P.x - st.x, w.P.z - st.z) < 30) { w.reveal(); w.say(`You're already by ${h.place}.`); return; }
    await w.travel(id);
  }
  // Which places are found and which one the visitor is at, in the words of the list and the count.
  sync() {
    const w = this.world, T = w.trail, here = w.hereId?.();
    for (const b of this.places) {
      const id = b.dataset.fleetGo, found = T.found.has(id);
      b.classList.toggle("is-found", found);
      if (id === here) b.setAttribute("aria-current", "location");
      else b.removeAttribute("aria-current");
      const state = b.querySelector("[data-fleet-go-state]");
      if (state) state.textContent = id === here ? ", you're here" : found ? "" : ", not visited yet";
    }
    if (this.el.count) this.el.count.textContent = `${T.found.size} of ${STATIONS.length} places found`;
  }
  caption(id) {
    const c = this.el.caption, h = id && this.world.houses.get(id);
    if (!c) return;
    c.textContent = h ? `${h.place} · ${h.name}` : "Choose a place to go there.";
  }
  draw() {
    const cv = this.el.canvas, box = cv.getBoundingClientRect();
    if (box.width < 2) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(box.width * dpr), H = Math.round(box.height * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext("2d"), T = this.world.trail, n = BOX.w * BOX.h;
    this.pencil.getContext("2d").putImageData(this.pencilPx, 0, 0);
    this.colour.getContext("2d").putImageData(this.colourPx, 0, 0);
    // The colour shows through only where the trail has reached: the trail, as a soft mask, cut from the colour sheet.
    const m = this.mask.getContext("2d"), img = m.createImageData(BOX.w, BOX.h), out = img.data;
    for (let k = 0; k < n; k++) {
      const v = T.data[k];
      if (v) { out[k * 4 + 3] = ss(0.5, 0.85, v / 255) * 255; }
    }
    m.putImageData(img, 0, 0);
    const wash = this.wash.getContext("2d");
    wash.save();
    wash.clearRect(0, 0, MW, MH);
    wash.imageSmoothingEnabled = true; wash.imageSmoothingQuality = "high";
    wash.drawImage(this.mask, 0, 0, MW, MH);
    wash.globalCompositeOperation = "source-in";
    wash.drawImage(this.colour, 0, 0);
    wash.restore();
    g.save();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.fillStyle = `rgb(${PAPER})`; g.fillRect(0, 0, W, H);
    g.drawImage(this.pencil, 0, 0, W, H);
    // Pencil hatching over the country not yet walked; the wash covers it where it has been.
    g.strokeStyle = "rgba(92, 92, 102, .08)"; g.lineWidth = Math.max(dpr * 0.8, 1);
    g.beginPath();
    for (let d = -H; d < W; d += 7 * dpr) { g.moveTo(d, H); g.lineTo(d + H, 0); }
    g.stroke();
    g.drawImage(this.wash, 0, 0, W, H);
    // The way the visitor has come, dotted in ink from step to step (a jump, by map or by name, lifts the pen).
    const sx = W / (BOX.w * BOX.cell), sz = H / (BOX.h * BOX.cell), st = T.steps;
    g.strokeStyle = "rgba(40, 36, 44, .45)"; g.lineWidth = 1.4 * dpr; g.lineCap = "round"; g.setLineDash([0.1, 5 * dpr]);
    g.beginPath();
    for (let k = 0; k + 1 < st.length; k += 2) {
      const X = ((st[k] + 0.5) * 4 - BOX.x0) * sx, Z = ((st[k + 1] + 0.5) * 4 - BOX.z0) * sz;
      const near = k >= 2 && Math.abs(st[k] - st[k - 2]) <= 1 && Math.abs(st[k + 1] - st[k - 1]) <= 1;
      if (near) g.lineTo(X, Z); else g.moveTo(X, Z);
    }
    g.stroke();
    g.setLineDash([]);
    // The visitor, as an ink dot with a ring round it.
    const P = this.world.P, px = ((P.x - BOX.x0) / (BOX.w * BOX.cell)) * W, pz = ((P.z - BOX.z0) / (BOX.h * BOX.cell)) * H;
    if (px > 0 && px < W && pz > 0 && pz < H) {
      g.fillStyle = "rgba(255, 252, 244, .9)";
      g.beginPath(); g.arc(px, pz, 7 * dpr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(40, 36, 44, .85)"; g.lineWidth = 1.5 * dpr;
      g.beginPath(); g.arc(px, pz, 7 * dpr, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "rgb(40, 36, 44)";
      g.beginPath(); g.arc(px, pz, 3 * dpr, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  dispose() {
    clearTimeout(this.building);
    for (const off of this.offs) off();
    this.ro?.disconnect();
  }
}
