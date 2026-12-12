// Bigger on the inside: behind each house's door lies a room far larger than the house, built where the house
// stands and drawn on its own, like a dollhouse opened on the table. Three bays across (left, centre, right) under
// a hall along the front; each house furnishes them in its own way and gives its three agents somewhere to work.
import { MESH, MAT } from "./render.js";
import { rng } from "./land.js";
import {
  C, Parts, stationLayout, useRooms, workOf, K, shade, wash, picture, SPINES, LEAVES, FLOWERS, bookcase, wingback, bistro,
  table, laptop, bench, chair, dress, anvil, forge, teaTable, chalkboard, bunting, lectern, salonChair, easel, desk,
  raisedBed, beanPoles, weekBoard, tripod, cartWheel, rocker, hen, noticeBoard, deckchair, brassLantern, dallah, kilim,
  cushion,
} from "./models.js";

const { BALL, LUMP, BOX, CYL, CONE, ROOF, TORUS, HEX } = MESH;
const { MATTE, LEAF, WOOL, STONE, GLOW, PUFF, GLASS } = MAT;
const PI = Math.PI, TAU = PI * 2, HALF = PI / 2;

// Half width and half depth of the floor, wall thickness and height, the window band and the front door.
export const HW = 15, HD = 9.5;
const T = 0.3, H = 3.6, SILL = 0.95, HEAD = 2.75, DOOR = 2.0;
const cc = v => (typeof v === "string" ? C(v) : v);
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hashOf = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
// The stretches of [a, b] left between holes given as [centre, width].
const spans = (a, b, holes) => {
  const out = [];
  let s = a;
  for (const [x, w] of [...holes].sort((m, n) => m[0] - n[0])) { if (x - w / 2 > s) out.push([s, x - w / 2]); s = Math.max(s, x + w / 2); }
  if (b > s) out.push([s, b]);
  return out;
};

// ---- The builder ------------------------------------------------------------------
function begin(st, y, night) {
  const [hx, hz] = stationLayout(st).house;
  const room = { x: hx, z: hz + 0.6, yaw: 0, hw: HW, hd: HD + 0.6, y, stub: 0.9, open: true };
  const p = new Parts(2048).reset(Math.round(hx), Math.round(hz));
  const B = { st, id: st.id, p, hx, hz, y, night, room, R: rng(hashOf(st.id)), seats: [] };
  B.F = (lx, lz, yaw = 0, ph = 0, ly = 0, s = 1) => p.frame(hx + lx, y + ly, hz + lz, yaw, s, ph);
  B.put = (fn, lx, lz, ...rest) => fn(p, hx + lx, hz + lz, ...rest);
  // Where an agent works: a local point, the way they face, whether they sit, and a dog or a bicycle beside them.
  B.seat = (slot, lx, lz, yaw, seated = false, o = {}) => {
    B.seats[slot] = { x: hx + lx, z: hz + lz, yaw, seated };
    if (o.dog) B.seats[slot].dog = [hx + o.dog[0], hz + o.dog[1], o.dog[2]];
    if (o.bike) B.seats[slot].bike = [hx + o.bike[0], hz + o.bike[1], o.bike[2]];
  };
  return B;
}
function finish(B) {
  const { p, hx, hz, y } = B;
  return {
    id: B.id, parts: p, room: B.room, solids: p.solids, spots: p.spots, lamps: p.lamps.slice(0, 7), seats: B.seats,
    bounds: [hx - HW, hx + HW, hz - HD, hz + HD + 1.2], entry: [hx, hz + HD - 1.3], front: hz + HD, door: [hx - DOOR / 2, hx + DOOR / 2], y, hx, hz,
  };
}

// ---- Walls --------------------------------------------------------------------------
// A straight wall along local x through (cx, cz), its inner face towards local +z. Windows and doorways are holes
// given as [x, w]; each face can carry a wainscot, a dado rail, paper in stretches, and a cornice.
function wallRun(B, cx, cz, yaw, len, o = {}) {
  const { p } = B, t = o.t ?? T, h = o.h ?? H, a = -len / 2, b = len / 2, sill = o.sill ?? SILL, head = o.head ?? HEAD;
  const wins = o.wins ?? [], gaps = o.gaps ?? [], gh = Math.min(o.gapH ?? 2.3, h);
  const wall = cc(o.wall ?? "#efe3c8"), dado = cc(o.dado ?? "#4a3424"), trim = cc(o.trim ?? "#3b2a1f");
  const holes = [...wins.map(([x, w]) => [x, w, sill, head]), ...gaps.map(([x, w]) => [x, w, 0, gh])];
  const cutAt = (y0, y1) => holes.filter(q => q[2] < y1 - 1e-3 && q[3] > y0 + 1e-3).map(q => [q[0], q[1]]);
  // The core, in bands between the edges of the holes.
  const band = (y0, y1, zc, d, col, mat = MATTE, range = [a, b]) => {
    const ys = [...new Set([y0, y1, ...holes.flatMap(q => [q[2], q[3]]).filter(v => v > y0 && v < y1)])].sort((m, n) => m - n);
    for (let i = 0; i + 1 < ys.length; i++) {
      for (const [s, e] of spans(range[0], range[1], cutAt(ys[i], ys[i + 1]))) {
        if (e - s > 0.01) p.add(BOX, (s + e) / 2, (ys[i] + ys[i + 1]) / 2, zc, e - s, ys[i + 1] - ys[i], d, col, mat);
      }
    }
  };
  B.F(cx, cz, yaw);
  band(0, h, 0, t, o.brick ? cc("#a85a3e") : wall, o.brick ? STONE : MATTE);
  p.add(BOX, 0, h + 0.03, 0, len + 0.04, 0.06, t + 0.06, trim);
  for (const [s, e] of spans(a, b, gaps)) p.block((s + e) / 2, 0, (e - s) / 2, t / 2 + 0.06);
  const faces = o.both ? [1, -1] : [1];
  for (const sg of faces) {
    const z = sg * (t / 2), papers = sg > 0 ? o.papers : o.papersN ?? o.papers;
    if (!o.brick) {
      // Wainscot with raised panels, then the dado rail and skirting.
      const top = Math.min(0.93, h);
      band(0, top, z + sg * 0.012, 0.024, dado);
      if (h > 1) {
        for (const [s, e] of spans(a, b, cutAt(0, top))) {
          const n = Math.max(1, Math.round((e - s) / 0.9)), w = (e - s) / n;
          for (let k = 0; k < n; k++) if (w > 0.35) p.add(BOX, s + (k + 0.5) * w, 0.5, z + sg * 0.03, w - 0.2, 0.5, 0.014, shade(dado, 1.1));
        }
        band(0.92, 0.96, z + sg * 0.028, 0.056, trim);
      }
    }
    band(0, 0.14, z + sg * 0.03, 0.05, trim);
    if (h > 1.2) {
      if (papers) for (const [pa, pb, col] of papers) band(0.965, h - 0.16, z + sg * 0.008, 0.016, cc(col), MATTE, [Math.max(a, pa), Math.min(b, pb)]);
      if (h > 2) band(h - 0.16, h, z + sg * 0.05, 0.1, o.cornice ? cc(o.cornice) : shade(wall, 1.04));
    }
    // Doorways get architraves.
    for (const [x, w] of gaps) if (h > gh + 0.1) {
      for (const s of [-1, 1]) p.add(BOX, x + s * (w / 2 + 0.05), gh / 2, z + sg * 0.03, 0.12, gh, 0.06, trim);
      p.add(BOX, x, gh + 0.06, z + sg * 0.03, w + 0.24, 0.12, 0.06, trim);
    }
  }
  // Windows: a view of the glen in the hole, glass, frame, glazing bars, sill and (if asked) curtains.
  const sky = mixc(C("#d6e7ee"), C("#2c3b5a"), B.night), hill = mixc(C("#a9c48f"), C("#1f2a33"), B.night);
  const far = mixc(C("#c3d6a6"), C("#26323e"), B.night), frame = cc(o.frame ?? "#f6f1e6");
  for (const [x, w] of wins) {
    const hh = head - sill, my = (sill + head) / 2;
    p.add(BOX, x, my, -t / 2 + 0.02, w, hh, 0.02, sky);
    p.add(LUMP, x - w * 0.15, sill + hh * 0.2, -t / 2 + 0.04, w * 0.9, hh * 0.32, 0.01, far);
    p.add(BOX, x, sill + hh * 0.12, -t / 2 + 0.05, w, hh * 0.24, 0.01, hill);
    p.add(BOX, x, my, t / 2 - 0.03, w, hh, 0.01, C("#ffffff"), GLASS);
    for (const s of [-1, 1]) p.add(BOX, x + s * (w / 2 + 0.03), my, t / 2 + 0.02, 0.08, hh + 0.12, 0.05, frame);
    p.add(BOX, x, head + 0.04, t / 2 + 0.02, w + 0.14, 0.08, 0.05, frame);
    p.add(BOX, x, my, t / 2 - 0.02, 0.04, hh, 0.04, frame);
    p.add(BOX, x, sill + hh * 0.62, t / 2 - 0.02, w, 0.04, 0.04, frame);
    p.add(BOX, x, sill - 0.03, t / 2 + 0.08, w + 0.24, 0.05, 0.2, frame);
    if (o.curtain) {
      const cu = cc(o.curtain);
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
        p.add(CYL, x + s * (w / 2 + 0.1 + k * 0.1), 0.05, t / 2 + 0.1 + (k % 2) * 0.03, 0.13, head + 0.15, 0.1, shade(cu, 0.92 + k * 0.06), WOOL, 0.05);
      }
      p.add(BOX, x, head + 0.24, t / 2 + 0.1, w + 0.9, 0.22, 0.08, shade(cu, 0.85), WOOL);
    }
  }
}

// ---- Floors -------------------------------------------------------------------------
// One bay's floor between x0 and x1 (and z0, z1): boards, a checker of tiles, or flags.
function floor(B, [x0, x1, kind, a, b, s = 0.6, z0 = -HD, z1 = HD]) {
  const { p, R } = B, ca = cc(a), cb = b && cc(b);
  B.F(0, 0);
  if (kind === "boards") {
    for (let z = z0; z < z1 - 0.01; z += 0.3) {
      let x = x0 - R() * 1.5;
      while (x < x1) {
        const l = 1.5 + R() * 1.6, s0 = Math.max(x, x0), s1 = Math.min(x + l, x1), d = Math.min(0.3, z1 - z);
        if (s1 - s0 > 0.05) p.add(BOX, (s0 + s1) / 2, -0.015, z + d / 2, s1 - s0 - 0.012, 0.04, d - 0.012, shade(ca, 0.88 + R() * 0.2));
        x += l;
      }
    }
    p.add(BOX, (x0 + x1) / 2, -0.03, (z0 + z1) / 2, x1 - x0, 0.03, z1 - z0, shade(ca, 0.55));
  } else if (kind === "tiles") {
    p.add(BOX, (x0 + x1) / 2, -0.015, (z0 + z1) / 2, x1 - x0, 0.04, z1 - z0, ca, STONE);
    const nx = Math.round((x1 - x0) / s), nz = Math.round((z1 - z0) / s), sx = (x1 - x0) / nx, sz = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if ((i + j) % 2) p.add(BOX, x0 + (i + 0.5) * sx, -0.013, z0 + (j + 0.5) * sz, sx, 0.04, sz, cb, STONE);
  } else {
    p.add(BOX, (x0 + x1) / 2, -0.03, (z0 + z1) / 2, x1 - x0, 0.03, z1 - z0, shade(ca, 0.6), STONE);
    for (let z = z0, r = 0; z < z1 - 0.01; z += 0.62, r++) {
      let x = x0 - (r % 2) * 0.45;
      while (x < x1) {
        const l = 0.7 + R() * 0.5, s0 = Math.max(x, x0), s1 = Math.min(x + l, x1), d = Math.min(0.62, z1 - z);
        if (s1 - s0 > 0.05) p.add(BOX, (s0 + s1) / 2, -0.015, z + d / 2, s1 - s0 - 0.03, 0.04, d - 0.03, shade(ca, 0.9 + R() * 0.16), STONE);
        x += l;
      }
    }
  }
}

// The plinth, floors, outer walls, front step and the two partitions between the bays.
// o: wall, dado, trim, papers [left, centre, right], floors, back/left/right windows, parts (x of partitions),
// curtain, frame, cornice, brick (left bay's walls in brick), sill/head.
function shell(B, o) {
  const { p } = B, pa = o.papers ?? [null, null, null], parts = o.parts ?? [-5, 5];
  const base = { wall: o.wall, dado: o.dado, trim: o.trim, curtain: o.curtain, frame: o.frame, cornice: o.cornice, sill: o.sill, head: o.head };
  B.F(0, 0);
  p.add(BOX, 0, -0.32, 0.4, 2 * HW + 1.1, 0.6, 2 * HD + 1.6, cc(o.plinth ?? "#cfc6b6"), STONE);
  p.add(BOX, 0, -0.07, 0, 2 * HW + 0.1, 0.06, 2 * HD + 0.1, C("#2a211b"));
  p.add(BOX, 0, -0.09, HD + T + 0.6, 4.4, 0.18, 1.2, cc(o.step ?? "#bdb4a4"), STONE);
  p.add(BOX, 0, -0.02, HD + T / 2, DOOR + 0.2, 0.04, T + 0.1, cc(o.trim ?? "#3b2a1f"));
  for (const f of o.floors) floor(B, f);
  // Paper per bay along the back wall, and on each side wall.
  const bays = [[-HW - T, parts[0] ?? -HW / 3, pa[0]], [parts[0] ?? -HW / 3, parts[1] ?? HW / 3, pa[1]], [parts[1] ?? HW / 3, HW + T, pa[2]]].filter(q => q[2]);
  wallRun(B, 0, -HD - T / 2, 0, 2 * (HW + T), { ...base, ...o.back, papers: bays });
  const sideLen = 2 * HD + T, cz = T / 2;
  const sw = (side, list) => (list ?? []).map(([zw, w]) => [side < 0 ? cz - zw : zw - cz, w]);
  wallRun(B, -HW - T / 2, cz, HALF, sideLen, { ...base, ...o.left, wins: sw(-1, o.left?.wins), papers: pa[0] && [[-99, 99, pa[0]]], brick: o.brick });
  wallRun(B, HW + T / 2, cz, -HALF, sideLen, { ...base, ...o.right, wins: sw(1, o.right?.wins), papers: pa[2] && [[-99, 99, pa[2]]] });
  // The front is kept low so the room can be seen into, with the door in the middle.
  wallRun(B, 0, HD + T / 2, PI, 2 * HW, { ...base, h: 0.9, gaps: [[0, DOOR]], gapH: 0.9 });
  B.F(0, HD + T / 2);
  for (const s of [-1, 1]) {
    p.add(BOX, s * (DOOR / 2 + 0.1), 1.2, 0, 0.2, 2.4, T + 0.08, cc(o.trim ?? "#3b2a1f"));
    p.solid(s * (DOOR / 2 + 0.1), 0, 0.16);
  }
  p.add(BOX, 0, 2.45, 0, DOOR + 0.5, 0.14, T + 0.12, cc(o.trim ?? "#3b2a1f"));
  // Partitions between the bays, each with a wide opening, finished on both faces.
  const ph = o.partH ?? 2.85, pz0 = o.partZ ?? 3.5, len = pz0 + HD, pc = (pz0 - HD) / 2, gz = o.gapZ ?? -2.4, gw = o.gapW ?? 2.4;
  parts.forEach((x, i) => {
    const left = i === 0, lx = left ? pc - gz : gz - pc;
    wallRun(B, x, pc, left ? HALF : -HALF, len, {
      ...base, t: 0.24, h: ph, both: true, gaps: [[lx, gw]], wins: [], curtain: null,
      papers: pa[1] && [[-99, 99, pa[1]]], papersN: (left ? pa[0] : pa[2]) && [[-99, 99, left ? pa[0] : pa[2]]],
    });
    B.F(x, pz0);
    p.add(BOX, 0, ph / 2 + 0.05, 0, 0.36, ph + 0.1, 0.36, cc(o.trim ?? "#3b2a1f"));
    p.add(BOX, 0, ph + 0.14, 0, 0.44, 0.08, 0.44, cc(o.trim ?? "#3b2a1f"));
    p.solid(0, 0, 0.24);
  });
}

// ---- Kits ---------------------------------------------------------------------------
function rug(B, lx, lz, w, d, field, border, yaw = 0) {
  const { p } = B, f = cc(field), b = cc(border);
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.008, 0, w, 0.016, d, b, WOOL);
  p.add(BOX, 0, 0.012, 0, w - 0.36, 0.016, d - 0.36, f, WOOL);
  p.add(CYL, 0, 0.012, 0, Math.min(w, d) * 0.5, 0.008, Math.min(w, d) * 0.34, shade(b, 1.15), WOOL);
  p.add(CYL, 0, 0.014, 0, Math.min(w, d) * 0.22, 0.008, Math.min(w, d) * 0.14, f, WOOL);
  for (const s of [-1, 1]) p.add(BOX, s * (w / 2 + 0.04), 0.006, 0, 0.08, 0.008, d - 0.1, C("#efe6cf"));
}
function candle(p, x, y, z) {
  p.add(CYL, x, y, z, 0.07, 0.03, 0.07, K.brass);
  p.add(CYL, x, y + 0.02, z, 0.035, 0.16, 0.035, K.cloth);
  p.add(BALL, x, y + 0.2, z, 0.022, 0.04, 0.022, K.warm, GLOW, 0, 1);
  p.glow(x, y + 0.21, z, 0.7, K.warm, 0.7);
}
// A picture in a frame on a wall facing +z; its tones run top to bottom.
function framed(p, x, y, z, w, h, tones, fcol = K.gold) {
  p.add(BOX, x, y, z, w + 0.12, h + 0.12, 0.04, cc(fcol));
  tones.forEach((t, j) => p.add(BOX, x, y + h / 3 - (j * h) / 3, z + 0.022, w, h / 3 + 0.002, 0.005, wash(t, 0.12)));
}
function art(B, lx, ly, lz, yaw, w, h, tones, fcol) { B.F(lx, lz, yaw); framed(B.p, 0, ly, 0.02, w, h, tones, fcol); }
// Pictures hung along the back wall (x given) or a side wall (z given, side -1 left, +1 right).
const TONES = [
  ["#bcd7e6", "#7a9a5a", "#5f7a4a"], ["#f2d9a6", "#d98f5a", "#6b4a32"], ["#cfd8e6", "#8fa6bf", "#3f5070"], ["#e9e0c8", "#a9c48f", "#4f7a32"],
  ["#f6e3c0", "#c9a24a", "#6b3a2a"], ["#2c3b5a", "#5a6f8f", "#e9e0c8"], ["#efd6d6", "#c98a8a", "#6b3a3a"], ["#dfe9d6", "#9cc25a", "#3f6b3a"],
];
const backArt = (B, x, y, w, h, k, f) => art(B, x, y, -HD, 0, w, h, TONES[k % TONES.length], f);
const sideArt = (B, side, z, y, w, h, k, f) => art(B, side * HW, y, z, side < 0 ? HALF : -HALF, w, h, TONES[k % TONES.length], f);
function standard(B, lx, lz, col = "#e9d6b0") {
  const { p } = B;
  B.F(lx, lz);
  p.add(CYL, 0, 0, 0, 0.32, 0.04, 0.32, K.brass);
  p.add(CYL, 0, 0, 0, 0.04, 1.5, 0.04, K.brass);
  p.add(CONE, 0, 1.36, 0, 0.5, 0.36, 0.5, cc(col), GLOW, 0, 0.55);
  p.add(BALL, 0, 1.42, 0, 0.12, 0.12, 0.12, K.warm, GLOW, 0, 1);
  p.glow(0, 1.45, 0, 2.2, K.warm, 0.55);
  p.lamp(0, 0, 4.5, 0.75);
  p.solid(0, 0, 0.22);
}
// A banker's lamp: brass foot, green glass shade (local to the current frame).
function banker(p, x, y, z, yaw = 0) {
  p.push(x, y, z, yaw);
  p.add(CYL, 0, 0, 0, 0.14, 0.03, 0.1, K.brass);
  p.add(CYL, 0, 0, 0, 0.025, 0.3, 0.025, K.brass);
  p.add(CYL, 0, 0.32, 0.02, 0.1, 0.34, 0.1, C("#2f6a45"), GLOW, 0, 0.45, 0, 0, HALF);
  p.glow(0, 0.24, 0.04, 0.9, K.warm, 0.6);
  p.pop();
}
// A candle sconce on a wall facing +z.
function sconce(B, lx, lz, yaw, y = 2.05) {
  const { p } = B;
  B.F(lx, lz, yaw);
  p.add(BOX, 0, y, 0.02, 0.12, 0.26, 0.03, K.brass);
  p.seg(0, y - 0.05, 0.03, 0, y - 0.02, 0.2, 0.025, K.brass);
  candle(p, 0, y - 0.03, 0.22);
  p.glow(0, y + 0.1, 0.12, 1.6, K.warm, 0.45);
}
function plant(B, lx, lz, kind = "fern", s = 1) {
  const { p, R } = B, pot = kind === "citrus" ? K.white : kind === "bay" ? C("#3f5a4a") : K.pot;
  B.F(lx, lz, R() * TAU, lx + lz, 0, s);
  if (kind === "citrus") { p.add(BOX, 0, 0.3, 0, 0.6, 0.6, 0.6, pot); for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BALL, sx * 0.3, 0.64, sz * 0.3, 0.06, 0.06, 0.06, pot); }
  else { p.add(CYL, 0, 0, 0, 0.42, 0.42, 0.42, pot); p.add(CYL, 0, 0.38, 0, 0.5, 0.06, 0.5, shade(pot, 1.08)); }
  p.add(CYL, 0, 0.4, 0, 0.38, 0.03, 0.38, K.soil);
  if (kind === "fern") {
    for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; p.add(LUMP, Math.sin(a) * 0.3, 0.6, Math.cos(a) * 0.3, 0.2, 0.12, 0.55, LEAVES[k % 4], LEAF, 0.6, 0, a, -0.5); }
    p.add(BALL, 0, 0.62, 0, 0.3, 0.26, 0.3, LEAVES[1], LEAF, 0.3);
  } else if (kind === "palm") {
    p.seg(0, 0.4, 0, 0.05, 1.5, 0, 0.08, K.trunk);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; p.add(LUMP, Math.sin(a) * 0.45, 1.45, Math.cos(a) * 0.45, 0.18, 0.06, 0.8, LEAVES[k % 4], LEAF, 0.7, 0, a, 0.4); }
  } else {
    const tall = kind === "bay" ? 1.4 : 1.1;
    p.seg(0, 0.4, 0, 0, tall, 0, 0.06, K.trunk);
    p.add(BALL, 0, tall + 0.2, 0, 0.56, 0.52, 0.56, LEAVES[2], LEAF, 0.35);
    if (kind === "bay") p.add(BALL, 0, tall - 0.28, 0, 0.4, 0.36, 0.4, LEAVES[0], LEAF, 0.35);
    else for (let k = 0; k < 7; k++) { const a = k * 2.4; p.add(BALL, Math.sin(a) * 0.5, tall + 0.04 + (k % 3) * 0.16, Math.cos(a) * 0.5, 0.07, 0.07, 0.07, C(k % 3 ? "#f29a2e" : "#f6d55c")); }
  }
  p.solid(0, 0, 0.32);
}
// A kitchen dresser: cupboards below, plate rack above. Faces local +z.
function dresser(B, lx, lz, yaw, col = "#4f6b5a", w = 1.8, plates = ["#3f6e9e", "#f3efe6", "#b24b4b"]) {
  const { p } = B, c = cc(col);
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.45, 0, w, 0.9, 0.5, c);
  p.add(BOX, 0, 0.92, 0.02, w + 0.06, 0.05, 0.56, shade(c, 0.85));
  for (let k = 0; k < 3; k++) p.add(BOX, -w / 3 + (k * w) / 3, 0.45, 0.255, w / 3 - 0.1, 0.7, 0.012, shade(c, 1.1));
  p.add(BOX, 0, 1.6, -0.12, w, 1.3, 0.04, shade(c, 0.8));
  for (const sx of [-1, 1]) p.add(BOX, sx * (w / 2 - 0.03), 1.6, -0.02, 0.06, 1.3, 0.24, c);
  p.add(BOX, 0, 2.28, 0, w + 0.1, 0.08, 0.3, c);
  for (let r = 0; r < 3; r++) {
    const y = 1.1 + r * 0.42;
    p.add(BOX, 0, y, -0.02, w - 0.08, 0.03, 0.24, c);
    for (let k = 0; k < Math.floor(w / 0.32); k++) p.add(CYL, -w / 2 + 0.22 + k * 0.32, y + 0.17, -0.06, 0.28, 0.02, 0.28, cc(plates[(k + r) % plates.length]), MATTE, 0, 0, 0, HALF - 0.25);
  }
  for (let k = 0; k < 3; k++) p.add(CYL, -w / 2 + 0.3 + k * 0.55, 0.95, 0.05, 0.16, 0.2, 0.16, cc(plates[k % plates.length]));
  p.block(0, 0, w / 2, 0.3);
}
// A counter whose top is at h; leaves the frame at the counter for whatever goes on it.
function counter(B, lx, lz, w, d, col = "#4a3424", top = "#e9e2d6", h = 0.88, yaw = 0) {
  const { p } = B, c = cc(col);
  B.F(lx, lz, yaw);
  p.add(BOX, 0, (h - 0.04) / 2, -0.03, w, h - 0.04, d - 0.06, c);
  const n = Math.max(1, Math.round(w / 0.8));
  for (let k = 0; k < n; k++) p.add(BOX, -w / 2 + (k + 0.5) * (w / n), h / 2, d / 2 - 0.05, w / n - 0.14, h - 0.3, 0.02, shade(c, 1.12));
  p.add(BOX, 0, 0.05, d / 2 - 0.05, w, 0.1, 0.04, shade(c, 0.7));
  p.add(BOX, 0, h - 0.02, 0, w + 0.06, 0.04, d + 0.04, cc(top));
  p.block(0, 0, w / 2 + 0.03, d / 2 + 0.03);
}
// Open shelving against a wall facing +z, filled with jars, tins, curios, bottles, pots or books.
function shelves(B, lx, lz, yaw, w, h, fill = "jars", col = "#5a3d28") {
  const { p, R } = B, c = cc(col), rows = Math.max(2, Math.round(h / 0.45)), s = h / rows;
  B.F(lx, lz, yaw);
  p.add(BOX, 0, h / 2, -0.15, w, h, 0.03, shade(c, 0.75));
  for (const sx of [-1, 1]) p.add(BOX, sx * w / 2, h / 2, 0, 0.05, h, 0.32, c);
  for (let r = 0; r <= rows; r++) p.add(BOX, 0, 0.05 + r * s, 0, w, 0.035, 0.32, c);
  const glass = ["#cfe0d8", "#e8d9b0", "#d9c8e0", "#f0e0c8"], tins = ["#b5473a", "#2f4a3a", "#c9a24a", "#3f6e9e", "#e9dcc0", "#7a2e2e"];
  for (let r = 0; r < rows; r++) {
    const y = 0.07 + r * s;
    let x = -w / 2 + 0.08;
    while (x < w / 2 - 0.14) {
      const k = fill === "mixed" ? ["jars", "tins", "curios", "books", "pots", "bottles"][(R() * 6) | 0] : fill;
      if (k === "books") { const t = 0.05 + R() * 0.05, ht = Math.min(s - 0.06, 0.22 + R() * 0.12); p.add(BOX, x + t / 2, y + ht / 2, 0.02, t, ht, 0.22, SPINES[(R() * SPINES.length) | 0]); x += t + 0.004; continue; }
      if (k === "jars") { const d = 0.1 + R() * 0.06, ht = 0.14 + R() * 0.1; p.add(CYL, x + d / 2, y, 0.02, d, ht, d, cc(glass[(R() * 4) | 0])); p.add(CYL, x + d / 2, y + ht, 0.02, d * 0.9, 0.03, d * 0.9, K.brass); x += d + 0.04; continue; }
      if (k === "tins") { const d = 0.12 + R() * 0.04, ht = 0.12 + R() * 0.12; p.add(CYL, x + d / 2, y, 0.02, d, ht, d, cc(tins[(R() * 6) | 0])); p.add(CYL, x + d / 2, y + ht * 0.4, 0.02, d * 1.01, ht * 0.25, d * 1.01, K.cream); x += d + 0.03; continue; }
      if (k === "bottles") { const d = 0.07 + R() * 0.03; p.add(CYL, x + d / 2, y, 0.02, d, 0.2, d, cc(["#3f5e3a", "#6b3a2a", "#2f3b4c", "#c9a24a"][(R() * 4) | 0]), GLASS); p.add(CYL, x + d / 2, y, 0.02, d, 0.2, d, cc(["#3f5e3a", "#6b3a2a", "#2f3b4c", "#8a6a44"][(R() * 4) | 0])); p.add(CYL, x + d / 2, y + 0.2, 0.02, 0.025, 0.08, 0.025, K.cork ?? K.wood); x += d + 0.05; continue; }
      if (k === "pots") { const d = 0.14 + R() * 0.08; p.add(CYL, x + d / 2, y, 0.02, d, d * 0.9, d, K.pot); p.add(BALL, x + d / 2, y + d, 0.02, d * 0.7, d * 0.5, d * 0.7, LEAVES[(R() * 4) | 0], LEAF, 0.2); x += d + 0.05; continue; }
      const d = 0.1 + R() * 0.1, m = [BALL, BOX, CYL, LUMP][(R() * 4) | 0];
      p.add(m, x + d / 2, y + (m === BALL || m === LUMP ? d / 2 : m === BOX ? d / 2 : 0), 0.02, d, d, d, cc([...tins, "#b8913a", "#7fa89a", "#efe3c8"][(R() * 9) | 0]), m === LUMP ? STONE : MATTE);
      x += d + 0.06;
    }
  }
  p.block(0, 0, w / 2, 0.18);
}
// A longcase clock facing local +z.
function clock(B, lx, lz, yaw, col = "#5a3424") {
  const { p } = B, c = cc(col);
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.25, 0, 0.56, 0.5, 0.34, c);
  p.add(BOX, 0, 1.0, 0, 0.42, 1.0, 0.28, c);
  p.add(BOX, 0, 0.95, 0.145, 0.16, 0.5, 0.01, shade(c, 1.2));
  p.add(BOX, 0, 1.8, 0, 0.56, 0.6, 0.34, c);
  p.add(ROOF, 0, 2.1, 0, 0.62, 0.18, 0.36, shade(c, 0.9));
  p.add(CYL, 0, 1.8, 0.17, 0.36, 0.01, 0.36, K.cream, MATTE, 0, 0, 0, HALF);
  p.add(BOX, 0, 1.86, 0.18, 0.016, 0.12, 0.01, K.ink, MATTE, 0, 0, 0, 0, 0.3);
  p.add(BOX, 0.03, 1.8, 0.18, 0.1, 0.014, 0.01, K.ink);
  p.add(CYL, 0, 0.75, 0.15, 0.1, 0.01, 0.1, K.brass, MATTE, 0, 0, 0, HALF);
  p.block(0, 0, 0.3, 0.2);
}
function globe(B, lx, lz, s = 1) {
  const { p } = B;
  B.F(lx, lz, 0.4, 0, 0, s);
  for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3; p.seg(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3, 0, 0.55, 0, 0.04, K.oak); }
  p.add(TORUS, 0, 0.92, 0, 0.7, 0.7, 0.4, K.brass, MATTE, 0, 0, 0, 0, 0.4);
  p.add(BALL, 0, 0.92, 0, 0.3, 0.3, 0.3, C("#c9b98a"));
  for (let k = 0; k < 6; k++) { const a = k * 1.15, e = Math.cos(k * 2.1) * 0.5, r = 0.27 * Math.cos(e); p.add(BALL, Math.sin(a) * r, 0.92 + Math.sin(e) * 0.27, Math.cos(a) * r, 0.09, 0.07, 0.06, C(k % 2 ? "#7a8f5a" : "#8e9b62"), MATTE, 0, 0, a); }
  p.add(CYL, 0, 0.55, 0, 0.36, 0.04, 0.36, K.oak);
  p.solid(0, 0, 0.38 * s);
}
// A chesterfield facing local +z.
function sofa(B, lx, lz, yaw, col = "#6b3a2a", w = 2.0) {
  const { p } = B, c = cc(col);
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.24, 0, w, 0.3, 0.86, shade(c, 0.9), WOOL);
  for (let k = 0; k < 2; k++) p.add(BOX, -w / 4 + (k * w) / 2, 0.44, 0.06, w / 2 - 0.16, 0.14, 0.66, c, WOOL);
  p.add(BOX, 0, 0.62, -0.34, w, 0.56, 0.2, c, WOOL);
  for (const s of [-1, 1]) p.add(CYL, s * (w / 2 - 0.05), 0.6, 0.38, 0.26, 0.86, 0.26, shade(c, 1.05), WOOL, 0, 0, 0, HALF);
  for (const s of [-1, 1]) p.add(BOX, s * (w / 2 - 0.05), 0.4, 0, 0.2, 0.42, 0.86, c, WOOL);
  for (let k = 0; k < 6; k++) p.add(BALL, -w / 2 + 0.3 + k * ((w - 0.6) / 5), 0.75, -0.235, 0.03, 0.03, 0.02, shade(c, 0.6));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(CYL, sx * (w / 2 - 0.1), 0, sz * 0.34, 0.07, 0.1, 0.07, K.oak);
  p.block(0, 0, w / 2 + 0.05, 0.45);
}
function grand(B, lx, lz, yaw) {
  const { p } = B, black = C("#1c1a1c");
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.82, -0.2, 1.5, 0.3, 1.0, black);
  p.add(LUMP, 0.2, 0.82, -0.9, 1.1, 0.3, 1.1, black);
  p.add(BOX, -0.05, 1.42, -0.6, 1.5, 0.03, 1.6, black, MATTE, 0, 0, 0, 0, -0.5);
  p.seg(0.6, 0.97, -0.4, 0.5, 1.6, -0.4, 0.03, black);
  p.add(BOX, 0, 0.8, 0.38, 1.4, 0.06, 0.18, K.white);
  for (let k = 0; k < 20; k++) p.add(BOX, -0.66 + k * 0.07, 0.84, 0.34, 0.03, 0.03, 0.1, K.ink);
  p.add(BOX, 0, 0.86, 0.32, 1.5, 0.16, 0.06, black);
  for (const [sx, sz] of [[-0.65, 0.2], [0.65, 0.2], [0.2, -1.5]]) p.add(CYL, sx, 0, sz, 0.1, 0.7, 0.1, black);
  p.add(BOX, 0, 0.48, 0.95, 0.8, 0.08, 0.38, black);
  for (const sx of [-0.33, 0.33]) p.add(BOX, sx, 0.22, 0.95, 0.06, 0.44, 0.3, black);
  p.add(BOX, 0, 0.53, 0.95, 0.74, 0.03, 0.32, C("#7a2e2e"), WOOL);
  p.block(0, -0.5, 0.85, 1.05);
}
function upright(B, lx, lz, yaw, col = "#3a2418") {
  const { p } = B, c = cc(col);
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.65, -0.1, 1.5, 1.3, 0.4, c);
  p.add(BOX, 0, 0.74, 0.18, 1.4, 0.05, 0.24, K.white);
  for (let k = 0; k < 18; k++) p.add(BOX, -0.62 + k * 0.073, 0.77, 0.14, 0.03, 0.03, 0.12, K.ink);
  p.add(BOX, 0, 1.08, 0.08, 1.2, 0.4, 0.02, shade(c, 1.2));
  p.add(BOX, 0, 1.31, 0.1, 0.5, 0.36, 0.02, K.paper, MATTE, 0, 0, 0, -0.2);
  for (const sx of [-0.62, 0.62]) candle(p, sx, 1.3, 0.02);
  p.add(BOX, 0, 0.47, 0.75, 0.7, 0.06, 0.34, c);
  for (const sx of [-0.3, 0.3]) p.add(BOX, sx, 0.22, 0.75, 0.06, 0.44, 0.28, c);
  p.block(0, 0, 0.78, 0.32);
}
function billiard(B, lx, lz, yaw) {
  const { p, R } = B, baize = C("#2f6a45");
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.72, 0, 2.8, 0.14, 1.5, K.oak);
  p.add(BOX, 0, 0.8, 0, 2.54, 0.02, 1.24, baize, WOOL);
  for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) if (sz || sx > 0 || true) p.add(BOX, sx * 1.2, 0.36, sz * 0.6, 0.16, 0.72, 0.16, K.oak);
  for (const [px, pz] of [[-1.27, -0.62], [1.27, -0.62], [-1.27, 0.62], [1.27, 0.62], [0, -0.64], [0, 0.64]]) p.add(CYL, px, 0.8, pz, 0.1, 0.03, 0.1, K.ink);
  const cols = ["#b5473a", "#f3efe6", "#f6d55c", "#b5473a", "#b5473a", "#2b2a2a"];
  cols.forEach((c, k) => p.add(BALL, 0.3 + (k % 3) * 0.07 + R() * 0.6, 0.84, -0.3 + ((k * 7) % 5) * 0.12, 0.06, 0.06, 0.06, C(c)));
  p.seg(-0.9, 0.85, -0.2, 0.4, 0.95, 0.45, 0.025, K.honey);
  p.block(0, 0, 1.45, 0.8);
}
// A joiner's bench facing local +z; its top is at 0.95.
function workbench(B, lx, lz, yaw, w = 2.4) {
  const { p } = B;
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.92, 0, w, 0.07, 0.8, C("#c9a46a"));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, sx * (w / 2 - 0.1), 0.45, sz * 0.32, 0.1, 0.9, 0.1, K.oak);
  p.add(BOX, 0, 0.22, 0, w - 0.2, 0.04, 0.66, K.oak);
  p.add(BOX, -w / 2 + 0.25, 0.9, 0.44, 0.3, 0.2, 0.1, K.iron);
  p.seg(-w / 2 + 0.25, 0.92, 0.5, -w / 2 + 0.25, 0.92, 0.7, 0.03, K.iron);
  p.add(BOX, w / 2 - 0.4, 0.97, 0.1, 0.36, 0.03, 0.1, K.steel, MATTE, 0, 0, 0.3);
  p.seg(w / 2 - 0.7, 0.97, -0.2, w / 2 - 0.95, 0.99, -0.05, 0.03, K.oak);
  p.add(BOX, w / 2 - 0.62, 0.97, -0.24, 0.1, 0.05, 0.05, K.iron);
  for (let k = 0; k < 6; k++) p.add(LUMP, -0.3 + k * 0.17, 0.0, 0.5 + (k % 2) * 0.2, 0.18, 0.05, 0.12, C("#e8d2a6"), PUFF);
  p.block(0, 0, w / 2, 0.42);
}
// A glass-topped display case; what is inside is drawn under the glass.
function vitrine(B, lx, lz, yaw, w = 1.2, fill = null) {
  const { p, R } = B;
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.4, 0, w, 0.8, 0.6, K.oak);
  p.add(BOX, 0, 0.81, 0, w - 0.08, 0.02, 0.52, C("#3a2a3a"), WOOL);
  const items = fill ?? ["#b8913a", "#c9c6c0", "#7fa89a", "#b87333", "#efe3c8"];
  for (let k = 0; k < 5; k++) p.add([BALL, CYL, BOX, LUMP][k % 4], -w / 2 + 0.2 + k * ((w - 0.4) / 4), 0.84, -0.1 + R() * 0.2, 0.1, 0.06, 0.1, cc(items[k % items.length]));
  p.add(BOX, 0, 1.0, 0, w - 0.04, 0.36, 0.56, C("#ffffff"), GLASS);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(BOX, sx * (w / 2 - 0.02), 1.0, sz * 0.28, 0.03, 0.38, 0.03, K.brass);
  p.add(BOX, 0, 1.19, 0, w, 0.025, 0.6, K.brass);
  p.block(0, 0, w / 2, 0.32);
}
function barrel(B, lx, lz, s = 1, col = K.wood) {
  const { p } = B;
  B.F(lx, lz, 0, lx, 0, s);
  p.add(CYL, 0, 0, 0, 0.62, 0.9, 0.62, cc(col));
  p.add(CYL, 0, 0.2, 0, 0.66, 0.5, 0.66, cc(col));
  for (const y of [0.1, 0.8]) p.add(TORUS, 0, y, 0, 0.64, 0.64, 0.05, K.iron, MATTE, 0, 0, 0, HALF);
  p.add(CYL, 0, 0.9, 0, 0.58, 0.01, 0.58, shade(cc(col), 0.8));
  p.solid(0, 0, 0.34 * s);
}
function crate(B, lx, lz, yaw = 0, s = 1) {
  const { p } = B;
  B.F(lx, lz, yaw, 0, 0, s);
  p.add(BOX, 0, 0.25, 0, 0.6, 0.5, 0.5, K.plank);
  for (const y of [0.1, 0.4]) p.add(BOX, 0, y, 0, 0.62, 0.06, 0.52, shade(K.plank, 0.85));
  p.block(0, 0, 0.32 * s, 0.27 * s);
}
function sack(B, lx, lz, col = "#cdb98f") {
  B.F(lx, lz, B.R() * TAU);
  B.p.add(LUMP, 0, 0, 0, 0.5, 0.7, 0.42, cc(col), WOOL);
  B.p.add(BALL, 0, 0.6, 0, 0.18, 0.14, 0.16, cc(col), WOOL);
  B.p.solid(0, 0, 0.26);
}
function hatstand(B, lx, lz) {
  const { p } = B;
  B.F(lx, lz);
  for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3; p.seg(0, 0.2, 0, Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28, 0.035, K.oak); }
  p.add(CYL, 0, 0, 0, 0.05, 1.85, 0.05, K.oak);
  p.add(CYL, 0.12, 1.72, 0, 0.3, 0.02, 0.3, K.ink, MATTE, 0, 0, 0, 0, 0.2);
  p.add(CYL, 0.12, 1.72, 0, 0.18, 0.14, 0.18, K.ink, MATTE, 0, 0, 0, 0, 0.2);
  p.add(LUMP, -0.12, 1.15, 0.05, 0.4, 0.95, 0.22, C("#3f4a3a"), WOOL, 0.05);
  p.add(CYL, 0, 1.9, 0, 0.09, 0.06, 0.09, K.oak);
  p.solid(0, 0, 0.25);
}
function stove(B, lx, lz, yaw) {
  const { p } = B;
  B.F(lx, lz, yaw);
  p.add(CYL, 0, 0, 0, 0.62, 0.12, 0.62, K.iron);
  p.add(CYL, 0, 0.12, 0, 0.56, 0.7, 0.56, K.iron);
  p.add(BALL, 0, 0.82, 0, 0.28, 0.12, 0.28, K.iron);
  p.add(BOX, 0, 0.42, 0.27, 0.26, 0.22, 0.04, K.coal, GLOW, 0, 1);
  p.add(CYL, 0, 0.9, 0, 0.16, H - 0.9, 0.16, K.iron);
  p.add(CYL, 0, 1.4, 0, 0.36, 0.04, 0.36, shade(K.iron, 1.3));
  p.add(CYL, 0.12, 0.93, 0.1, 0.2, 0.18, 0.2, K.copper);
  p.glow(0, 0.45, 0.32, 1.4, K.coal, 0.8);
  p.lamp(0, 0.6, 5, 0.7);
  p.solid(0, 0, 0.42);
}
function bed(B, lx, lz, yaw, col = "#3f6e9e") {
  const { p } = B, c = cc(col);
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.42, 0, 1.4, 0.24, 2.0, K.cloth, WOOL);
  p.add(BOX, 0, 0.55, 0.25, 1.44, 0.06, 1.5, c, WOOL);
  for (const sx of [-0.33, 0.33]) p.add(LUMP, sx, 0.6, -0.75, 0.5, 0.16, 0.3, K.white, WOOL);
  for (const [z, ht] of [[-1.0, 1.25], [1.0, 0.85]]) {
    for (const sx of [-0.7, 0.7]) p.add(CYL, sx, 0, z, 0.05, ht, 0.05, K.brass);
    for (let k = 0; k < 2; k++) p.seg(-0.7, ht - 0.05 - k * 0.3, z, 0.7, ht - 0.05 - k * 0.3, z, 0.03, K.brass);
    for (const sx of [-0.7, 0.7]) p.add(BALL, sx, ht, z, 0.08, 0.08, 0.08, K.brass);
  }
  p.add(BOX, 0, 0.24, 0, 1.4, 0.12, 2.0, K.iron);
  p.block(0, 0, 0.75, 1.05);
}
// A fireplace in the back wall at x: a chimney breast standing out from the wall, the firebox with its fire,
// mantel, hearthstone, candles, clock, and a picture over it. It lights the room.
function hearth(B, lx, w = 2.3, o = {}) {
  const { p } = B, br = cc(o.breast ?? "#efe3c8"), st = cc(o.stone ?? "#e6dfd2"), bw = w + 0.6, ow = w * 0.5, oh = 0.82, D = 0.6;
  B.F(lx, -HD);
  p.add(BOX, 0, (H + oh) / 2, D / 2, bw, H - oh, D, br);
  for (const s of [-1, 1]) p.add(BOX, s * (bw / 2 - (bw - ow) / 4), oh / 2, D / 2, (bw - ow) / 2, oh, D, br);
  p.add(BOX, 0, oh / 2, 0.06, ow, oh, 0.1, C("#1e1a18"));
  p.add(BOX, 0, 0.01, D / 2, ow, 0.02, D, C("#2a2422"));
  for (const s of [-1, 1]) p.add(BOX, s * (ow / 2 + (w - ow) / 4), 0.62, D + 0.04, (w - ow) / 2, 1.24, 0.08, st, STONE);
  p.add(BOX, 0, oh + 0.21, D + 0.04, ow, 0.42, 0.08, st, STONE);
  p.add(BOX, 0, 1.27, D + 0.08, w + 0.24, 0.07, 0.3, cc(o.mantel ?? st), o.mantel ? MATTE : STONE);
  p.add(BOX, 0, 0.02, D + 0.42, w + 0.3, 0.04, 0.7, shade(st, 0.92), STONE);
  p.add(BOX, 0, 0.12, D * 0.55, ow * 0.7, 0.04, 0.3, K.iron);
  for (const [a, b] of [[-0.25, 0.2], [0.2, -0.22], [-0.05, 0.02]]) p.seg(a, 0.16, D * 0.45, b, 0.2, D * 0.7, 0.1, C("#5a3a22"));
  for (const [x, h] of [[-0.12, 0.34], [0.06, 0.44], [0.18, 0.28]]) p.add(CONE, x, 0.18, D * 0.58, 0.16, h, 0.12, x > 0 ? K.coal : K.ember, GLOW, 0.3, 1);
  p.glow(0, 0.4, D * 0.7, 1.8, K.coal, 0.9);
  p.lamp(0, D + 1.4, 6.5, 0.85);
  for (const s of [-1, 1]) candle(p, s * (w / 2 - 0.05), 1.305, D + 0.1);
  p.add(BOX, 0, 1.43, D + 0.06, 0.26, 0.26, 0.12, K.oak);
  p.add(CYL, 0, 1.45, D + 0.125, 0.18, 0.01, 0.18, K.cream, MATTE, 0, 0, 0, HALF);
  framed(p, 0, 2.3, D + 0.02, w * 0.55, 0.8, o.tones ?? TONES[0], o.frame ?? K.gold);
  for (const s of [-1, 1]) p.seg(s * (w / 2 + 0.2), 0, D + 0.55, s * (w / 2 + 0.25), 0.7, D + 0.45, 0.025, K.brass);
  p.block(0, 0.45, bw / 2, 0.5);
}
// A table with chairs round it: n along each long side, with the table's own frame left for dressing.
function dining(B, lx, lz, w, d, yaw, n, top, h = 0.84) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  for (let k = 0; k < n; k++) {
    const ax = -w / 2 + (k + 0.5) * (w / n);
    for (const side of [-1, 1]) {
      const az = side * (d / 2 + 0.38);
      B.put(chair, lx + ax * c + az * s, lz - ax * s + az * c, yaw + (side < 0 ? 0 : PI));
    }
  }
  B.put(table, lx, lz, yaw, w, d, top, h);
}
function bistroSet(B, lx, lz, seed, yaw = 0) {
  B.put(bistro, lx, lz, yaw, seed);
  B.put(chair, lx - 0.62 * Math.cos(yaw), lz + 0.62 * Math.sin(yaw), yaw + HALF);
  B.put(chair, lx + 0.62 * Math.cos(yaw), lz - 0.62 * Math.sin(yaw), yaw - HALF);
}

// ---- The real work, laid out as each house keeps it ------------------------------------------
// Each wants the frame of the furniture it sits on.
function reportOn(B, x = 1.27, z = 0.27) {
  const { p } = B, w = workOf("manor");
  if (!w) return;
  const R = 0.885;
  p.push(x, R, z, -0.12, 0, 0, 1.2);
  p.add(BOX, 0, 0.024, 0, 0.25, 0.046, 0.33, K.cream);
  p.add(BOX, -0.112, 0.025, 0, 0.035, 0.05, 0.335, C("#7a2e2e"));
  for (let k = 0; k < 3; k++) p.add(BOX, 0.01, 0.048, -0.1 + k * 0.03, 0.16 - k * 0.04, 0.002, 0.012, K.ink);
  p.pop();
  w.items.forEach((it, k) => {
    p.push(-1.38 + k * 0.055, R + 0.003 + k * 0.004, 0.3 - Math.abs(k - 2) * 0.02, -0.3 + k * 0.15);
    p.add(BOX, 0, 0, 0, 0.17, 0.005, 0.24, K.paper);
    picture(p, 0, 0.004, -0.02, 0.15, 0.15, it.tones);
    p.add(BOX, 0, 0.004, 0.085, 0.12, 0.002, 0.012, K.ink);
    p.pop();
  });
  p.spot(w.id, x, R + 0.05, z);
}
function appOn(B, lx, lz) {
  const { p } = B, w = workOf("smithy");
  p.add(BOX, lx, 0.902, lz + 0.05, 0.66, 0.004, 0.5, C("#3c5f8f"));
  laptop(p, lx, 0.904, lz, 0.2, 1.45);
  p.glow(lx, 1.1, lz + 0.12, 0.7, C("#cfe0ff"), 0.3);
  if (w) p.spot(w.id, lx, 1.0, lz);
}
function issueOn(B) {
  const { p } = B, w = workOf("press");
  if (!w) return;
  w.items.forEach((it, k) => {
    p.push((k - 1) * 0.1, 0.772 + k * 0.004, -0.08 + Math.abs(k - 1) * 0.015, (k - 1) * 0.16);
    p.add(BOX, 0, 0, 0, 0.21, 0.004, 0.29, k % 2 ? K.paper : C("#f1e3c4"));
    p.add(BOX, 0, 0.003, -0.115, 0.17, 0.002, 0.03, K.ink);
    picture(p, 0, 0.003, -0.025, 0.17, 0.11, it.tones);
    for (let j = 0; j < 3; j++) p.add(BOX, 0, 0.003, 0.05 + j * 0.022, 0.16, 0.001, 0.006, C("#9a958c"));
    p.pop();
  });
  p.spot(w.id, 0, 0.8, -0.08);
}
function printsOn(B, x0, z) {
  const { p } = B, w = workOf("painter");
  if (!w) return;
  w.items.forEach((it, k) => {
    p.push(x0 + k * 0.22, 0.914 + k * 0.002, z + 0.06 * (k % 2 ? 1 : -1), k % 2 ? 0.08 : -0.06);
    p.add(BOX, 0, 0, 0, 0.25, 0.004, 0.2, K.cream);
    picture(p, 0, 0.003, 0, 0.21, 0.16, it.tones, 0.42);
    p.pop();
  });
  p.spot(w.id, x0 + (w.items.length - 1) * 0.11, 0.95, z);
}

// ---- The press: a coffee house that is also a library --------------------------------------
// Left, the library under green paper; centre, the café with its counter and marble tables; right, the reading
// room by the fire. The issue lies open on the bistro table by the counter.
function press(B) {
  const { p } = B, green = "#2f4a3a";
  shell(B, {
    wall: "#efe3c8", dado: "#4a3424", trim: "#3b2a1f", papers: [green, "#e9dcc0", "#7a2e2e"], curtain: green,
    floors: [[-HW, -5, "boards", "#6b4a30"], [-5, 5, "tiles", "#e9e2d0", "#2d2a28", 0.6], [5, HW, "boards", "#8a5a3a"]],
    back: { wins: [[-10, 1.6], [2.5, 1.6], [7, 1.4], [13, 1.4]] }, left: { wins: [[3.5, 1.6]] }, right: { wins: [[-2.5, 1.4], [4.6, 1.4]] },
  });
  // The library.
  B.put(bookcase, -12.95, -HD + 0.2, 0, 3.5, 2.9, 11);
  B.put(bookcase, -7.1, -HD + 0.2, 0, 3.6, 2.9, 12);
  B.F(-10, -HD + 0.35);
  p.add(BOX, 0, 0.3, 0, 1.7, 0.6, 0.5, C("#4a3424"));
  p.add(BOX, 0, 0.64, 0, 1.6, 0.12, 0.46, C(green), WOOL);
  for (const s of [-1, 1]) p.add(BOX, s * 0.5, 0.86, -0.12, 0.44, 0.34, 0.14, C("#c9a24a"), WOOL, 0, 0, 0, -0.2);
  p.block(0, 0, 0.85, 0.3);
  for (const z of [-6.4, -1.6]) B.put(bookcase, -HW + 0.2, z, HALF, 4.4, 2.9, 13 + z | 0);
  B.F(-14.55, -4.0, HALF);
  for (const s of [-1, 1]) p.seg(s * 0.22, 0, 0.35, s * 0.22, 2.9, 0.05, 0.05, K.oak);
  for (let k = 0; k < 9; k++) p.seg(-0.22, 0.3 + k * 0.3, 0.33 - k * 0.032, 0.22, 0.3 + k * 0.3, 0.33 - k * 0.032, 0.035, K.oak);
  rug(B, -10, -3.4, 5.2, 3.6, "#7a2e2e", "#2f3b4c");
  dining(B, -10, -3.4, 3.0, 1.2, 0, 2, C("#5a3d28"));
  p.add(BOX, 0, 0.885, 0, 2.6, 0.006, 0.8, C("#2f5a3f"));
  banker(p, -0.7, 0.88, -0.2); banker(p, 0.7, 0.88, 0.2, PI);
  for (let k = 0; k < 4; k++) p.add(BOX, -0.2 + k * 0.18, 0.9 + k * 0.03, 0.15 - (k % 2) * 0.2, 0.22, 0.05, 0.3, SPINES[k * 2], MATTE, 0, 0, k * 0.4);
  globe(B, -6.4, -6.8);
  B.put(wingback, -13.6, 2.2, PI * 0.75, C("#2f4a3a"));
  B.put(lectern, -7.0, 1.4, -0.6);
  standard(B, -12.6, 3.4);
  // The café.
  counter(B, -1.6, -6.7, 4.6, 0.7, "#3b2a1f", "#e9e2d6", 0.98);
  B.F(-1.6, -6.7);
  p.add(CYL, -1.6, 0.98, 0, 0.42, 0.62, 0.42, K.copper);
  p.add(BALL, -1.6, 1.6, 0, 0.21, 0.12, 0.21, K.copper);
  p.add(CYL, -1.6, 1.7, 0, 0.06, 0.12, 0.06, K.brass);
  p.seg(-1.38, 1.15, 0.12, -1.2, 1.12, 0.3, 0.03, K.brass);
  p.add(CYL, 0.1, 0.98, 0, 0.5, 0.06, 0.5, K.cloth);
  p.add(CYL, 0.1, 1.04, 0, 0.36, 0.16, 0.36, C("#e9b8bf"));
  p.add(CYL, 0.1, 1.2, 0, 0.36, 0.02, 0.36, K.cloth);
  p.add(BALL, 0.1, 1.0, 0, 0.25, 0.3, 0.25, C("#ffffff"), GLASS);
  for (let k = 0; k < 5; k++) { p.add(CYL, 0.8 + k * 0.2, 0.98, 0.1, 0.09, 0.08, 0.09, K.cloth); p.add(CYL, 0.8 + k * 0.2, 0.98, 0.1, 0.14, 0.01, 0.14, K.cloth); }
  for (let k = 0; k < 3; k++) p.add(BOX, 1.8, 1.0 + k * 0.05, -0.1, 0.32, 0.04, 0.24, C(["#d9a85f", "#a0612e", "#f1e3c4"][k]));
  shelves(B, -2.2, -HD + 0.17, 0, 3.6, 2.4, "tins", "#3b2a1f");
  B.F(0.9, -HD + 0.05);
  p.add(BOX, 0, 1.9, 0, 1.0, 1.2, 0.05, K.oak);
  p.add(BOX, 0, 1.9, 0.03, 0.88, 1.08, 0.01, C("#2e3a34"));
  for (let k = 0; k < 6; k++) p.add(BOX, -0.12 + (k % 2) * 0.1, 2.3 - k * 0.15, 0.04, 0.5 - (k % 3) * 0.1, 0.03, 0.005, K.cloth);
  B.seat(2, -1.6, -7.85, 0);
  B.put(bistro, 2.5, -8.45, 0, 4);
  issueOn(B);
  B.put(chair, 1.88, -8.45, HALF); B.put(chair, 3.12, -8.45, -HALF);
  B.put(table, -0.725, -2.893, 0.35, 1.8, 0.9, C("#5a3d28"));
  dress(p, "story");
  B.seat(1, -0.4, -2.0, PI + 0.35);
  for (const [x, z, k] of [[-3.2, 0.8, 1], [2.4, -0.4, 2], [-2.2, 4.6, 5], [1.8, 5.2, 7]]) bistroSet(B, x, z, k, k * 0.3);
  for (const s of [-1, 1]) B.put(bench, s * 3.2, 8.8, PI);
  hatstand(B, -4.3, 8.6);
  B.F(4.3, 8.9);
  p.add(CYL, 0, 0, 0, 0.3, 0.55, 0.3, C("#3f4a3a"));
  for (let k = 0; k < 3; k++) p.seg(-0.06 + k * 0.06, 0.1, 0, -0.1 + k * 0.1, 0.95, 0.02 * k, 0.03, [K.ink, C("#7a2e2e"), K.navy][k]);
  p.solid(0, 0, 0.2);
  B.F(0, 8.9);
  p.add(BOX, 0, 0.01, 0, 1.6, 0.02, 0.8, C("#9a7a4a"), WOOL);
  for (const s of [-1, 1]) plant(B, s * 1.7, 10.35, "bay", 0.9);
  // The reading room.
  hearth(B, 10, 2.3, { tones: TONES[2] });
  rug(B, 10, -6.2, 5, 3.4, "#2f3b4c", "#7a2e2e");
  B.put(wingback, 8.2, -6.6, HALF + 0.45, C("#2f4a3a"));
  B.seat(0, 8.2, -6.6, HALF + 0.45, true);
  B.put(wingback, 11.8, -6.6, -HALF - 0.45, C("#6b3a2a"));
  B.put(table, 10, -5.6, 0, 0.9, 0.6, K.oak, 0.42);
  p.add(BOX, 0.1, 0.47, 0, 0.26, 0.04, 0.2, C("#7a2e2e"), MATTE, 0, 0, 0.3);
  p.add(CYL, -0.2, 0.46, 0.05, 0.1, 0.09, 0.1, K.cloth);
  clock(B, 14.3, -HD + 0.3, 0);
  for (const z of [-5.6, 0.6]) B.put(bookcase, HW - 0.2, z, -HALF, 3.0, 2.9, 31 + z | 0);
  standard(B, 12.9, -7.6);
  B.put(table, 9.4, 1.6, 0.2, 1.0, 1.0, C("#2f4a3a"), 0.76);
  for (let k = 0; k < 6; k++) p.add(BOX, -0.25 + (k % 3) * 0.25, 0.81, -0.15 + ((k / 3) | 0) * 0.3, 0.12, 0.004, 0.17, K.paper, MATTE, 0, 0, k * 0.5);
  for (const [x, z, y] of [[8.6, 1.6, HALF], [10.2, 1.6, -HALF], [9.4, 0.8, 0]]) B.put(chair, x, z, y);
  sofa(B, 11.8, 4.4, PI, "#6b3a2a", 2.4);
  B.put(table, 11.8, 3.2, 0, 1.2, 0.6, K.oak, 0.42);
  plant(B, 6.2, -8.6, "palm");
  sideArt(B, 1, -8.4, 2.0, 0.8, 0.7, 4);
  for (const [x, z, y] of [[-5.14, 1, -HALF], [-4.86, 1, HALF], [4.86, 1, -HALF], [5.14, 1, HALF]]) sconce(B, x, z, y);
}

// A plain room for a house that has no plan of its own yet.
function plain(B) {
  shell(B, {
    papers: ["#e9dcc0", "#e9dcc0", "#e9dcc0"], floors: [[-HW, HW, "boards", "#8a6a48"]],
    back: { wins: [[-10, 1.6], [0, 1.6], [10, 1.6]] },
  });
  hearth(B, 0, 2.3);
  dining(B, -10, -4, 2.4, 1.0, 0, 2, K.oak);
  B.seat(0, -10, -2.8, PI);
  B.seat(1, 0, -6, PI);
  B.seat(2, 10, -4, PI);
}

const PLANS = { press, manor, smithy, tearoom, observatory, lighthouse, painter, camp };
// Builds a house's interior where the house stands, its floor at y. night tints the views from the windows.
export function buildInterior(st, y, night = 0) {
  const B = begin(st, y, night), old = useRooms([B.room]);
  try { (PLANS[st.id] ?? plain)(B); } finally { useRooms(old); }
  for (let k = 0; k < 3; k++) if (!B.seats[k]) B.seat(k, -2 + k * 2, 2, PI);
  return finish(B);
}

// ---- More kits ------------------------------------------------------------------------
// A shade hung from the ceiling on a cord; it lights the floor beneath.
function pendant(B, lx, lz, y = 2.4, col = "#2f4a3a", r = 4.5) {
  const { p } = B;
  B.F(lx, lz);
  p.seg(0, H, 0, 0, y + 0.3, 0, 0.015, K.ink);
  p.add(CONE, 0, y, 0, 0.6, 0.34, 0.6, cc(col));
  p.add(BALL, 0, y + 0.02, 0, 0.16, 0.12, 0.16, K.warm, GLOW, 0, 1);
  p.glow(0, y - 0.1, 0, 2.4, K.warm, 0.6);
  p.lamp(0, 0, r, 0.75);
}
function chandelier(B, lx, lz, y = 2.6, n = 6) {
  const { p } = B;
  B.F(lx, lz);
  p.seg(0, H, 0, 0, y + 0.25, 0, 0.02, K.brass);
  p.add(BALL, 0, y + 0.12, 0, 0.18, 0.26, 0.18, K.brass);
  p.add(TORUS, 0, y, 0, 1.0, 1.0, 0.04, K.brass, MATTE, 0, 0, 0, HALF);
  for (let k = 0; k < n; k++) { const a = (k * TAU) / n; candle(p, Math.sin(a) * 0.5, y, Math.cos(a) * 0.5); }
  p.glow(0, y, 0, 2.8, K.warm, 0.5);
  p.lamp(0, 0, 6, 0.85);
}
// A ship's lantern on a hook or a chain; a moth or two if asked.
function lantern(B, lx, lz, y = 2.2, moths = 0) {
  const { p } = B;
  B.F(lx, lz);
  p.seg(0, H, 0, 0, y + 0.36, 0, 0.012, K.iron);
  p.add(CYL, 0, y - 0.04, 0, 0.26, 0.05, 0.26, K.iron);
  p.add(CYL, 0, y, 0, 0.2, 0.3, 0.2, K.warm, GLOW, 0, 0.9);
  for (let k = 0; k < 4; k++) { const a = (k * TAU) / 4 + 0.4; p.seg(Math.sin(a) * 0.12, y, Math.cos(a) * 0.12, Math.sin(a) * 0.12, y + 0.3, Math.cos(a) * 0.12, 0.015, K.iron); }
  p.add(CONE, 0, y + 0.3, 0, 0.28, 0.1, 0.28, K.iron);
  for (let k = 0; k < moths; k++) { const a = k * 2.3; p.add(BALL, Math.sin(a) * 0.36, y + 0.1 + (k % 3) * 0.12, Math.cos(a) * 0.36, 0.05, 0.03, 0.05, K.bug, GLOW, 0.6, 0.8); }
  p.glow(0, y + 0.12, 0, 2.2, K.warm, 0.7);
  p.lamp(0, 0, 4, 0.7);
}
// A marble bust on a plinth.
function bust(B, lx, lz, yaw = 0) {
  const { p } = B, m = C("#ebe6da"), pl = C("#d6cfc2");
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.55, 0, 0.5, 1.1, 0.5, pl, STONE);
  p.add(BOX, 0, 1.12, 0, 0.62, 0.05, 0.62, pl, STONE);
  p.add(LUMP, 0, 1.14, 0, 0.52, 0.32, 0.3, m, STONE);
  p.add(CYL, 0, 1.38, 0, 0.12, 0.16, 0.12, m, STONE);
  p.add(BALL, 0, 1.64, 0.01, 0.25, 0.32, 0.28, m, STONE);
  p.add(BALL, 0, 1.72, -0.03, 0.28, 0.22, 0.28, shade(m, 0.94), STONE);
  p.solid(0, 0, 0.3);
}
// A vase of flowers in the current frame.
function posy(B, x, y, z, s = 1) {
  const { p, R } = B;
  p.add(CYL, x, y, z, 0.16 * s, 0.26 * s, 0.16 * s, C("#3f6e9e"));
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4, r = 0.06 + (k % 3) * 0.05;
    p.add(BALL, x + Math.sin(a) * r * s, y + (0.32 + (k % 4) * 0.05) * s, z + Math.cos(a) * r * s, 0.11 * s, 0.1 * s, 0.11 * s, k % 3 ? FLOWERS[(R() * FLOWERS.length) | 0] : LEAVES[k % 4], k % 3 ? MATTE : LEAF);
  }
}
// A round table with a cloth.
function roundTable(B, lx, lz, d = 1.1, cloth = "#f3ecdc", h = 0.78) {
  const { p } = B;
  B.F(lx, lz);
  p.add(CYL, 0, 0, 0, 0.4, 0.04, 0.4, K.oak);
  p.add(CYL, 0, 0, 0, 0.1, h, 0.1, K.oak);
  p.add(CYL, 0, h, 0, d, 0.04, d, K.oak);
  p.add(CYL, 0, h - 0.3, 0, d + 0.06, 0.34, d + 0.06, cc(cloth), WOOL);
  p.solid(0, 0, d / 2 + 0.05);
}
// Sheets pinned flat to a wall facing local +z (blueprints, charts, maps).
function pinned(B, lx, lz, yaw, y, list) {
  const { p } = B;
  B.F(lx, lz, yaw);
  for (const [x, dy, w, h, col, ink] of list) {
    p.add(BOX, x, y + dy, 0.02, w, h, 0.01, cc(col));
    for (let k = 0; k < 4; k++) p.add(BOX, x - w * 0.1 + (k % 2) * w * 0.15, y + dy + h * 0.3 - k * h * 0.18, 0.027, w * (0.6 - (k % 3) * 0.12), 0.012, 0.004, cc(ink));
    p.add(BOX, x + w * 0.2, y + dy - h * 0.1, 0.027, w * 0.3, h * 0.3, 0.004, cc(ink));
    p.add(BOX, x + w * 0.2, y + dy - h * 0.1, 0.029, w * 0.27, h * 0.27, 0.004, cc(col));
    for (const s of [-1, 1]) p.add(BALL, x + s * (w / 2 - 0.04), y + dy + h / 2 - 0.04, 0.03, 0.03, 0.03, 0.02, K.red);
  }
}
// A planked chest of wide drawers against a wall facing local +z.
function planChest(B, lx, lz, yaw, w = 1.8, col = "#5a3d28") {
  const { p } = B, c = cc(col);
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.45, 0, w, 0.9, 0.9, c);
  for (let k = 0; k < 5; k++) {
    p.add(BOX, 0, 0.13 + k * 0.16, 0.452, w - 0.1, 0.13, 0.01, shade(c, 1.12));
    p.add(BOX, 0, 0.13 + k * 0.16, 0.462, 0.22, 0.025, 0.02, K.brass);
  }
  p.add(BOX, 0, 0.91, 0, w + 0.04, 0.03, 0.94, shade(c, 0.85));
  p.block(0, 0, w / 2, 0.47);
}

// ---- The manor: a library house ---------------------------------------------------------
// Left, the billiard room walled in books; centre, the long table where the deck is laid out under the chandelier;
// right, the drawing room with the piano and the fire. A marble hall along the front.
function manor(B) {
  const { p } = B, navy = "#3b4a6b", ox = "#7a2e2e", sage = "#5f7a5a";
  shell(B, {
    wall: "#efe6d2", dado: "#3a2a20", trim: "#2a1f18", papers: [navy, ox, sage], curtain: ox, cornice: "#f4ecda",
    floors: [[-HW, -5, "boards", "#7a5236", null, 0.6, -HD, 3.5], [-5, 5, "boards", "#b98d5c", null, 0.6, -HD, 3.5], [5, HW, "boards", "#7a5236", null, 0.6, -HD, 3.5],
      [-HW, HW, "tiles", "#efe9dc", "#2d2a28", 0.75, 3.5, HD]],
    back: { wins: [[-2.6, 1.4], [2.6, 1.4], [13.2, 1.2]] }, left: { wins: [[0.8, 1.4], [6.4, 1.4]] }, right: { wins: [[-2.0, 1.4], [8.2, 1.2]] },
  });
  // The billiard room among the books.
  B.put(bookcase, -12.6, -HD + 0.2, 0, 4.2, 3.0, 21);
  B.put(bookcase, -7.4, -HD + 0.2, 0, 4.2, 3.0, 22);
  clock(B, -10.0, -HD + 0.25, 0, "#4a2e1e");
  B.put(bookcase, -HW + 0.2, -5.8, HALF, 5.0, 3.0, 23);
  B.F(-14.4, -5.0, HALF);
  for (const s of [-1, 1]) p.seg(s * 0.22, 0, 0.42, s * 0.22, 3.0, 0.05, 0.05, K.oak);
  for (let k = 0; k < 9; k++) p.seg(-0.22, 0.3 + k * 0.31, 0.4 - k * 0.035, 0.22, 0.3 + k * 0.31, 0.4 - k * 0.035, 0.035, K.oak);
  rug(B, -10, -5.0, 6.0, 3.8, "#2f3b4c", "#c9a24a");
  billiard(B, -10, -5.0, 0);
  pendant(B, -10, -5.0, 2.25, "#2f6a45", 5);
  B.F(-14.7, -1.6, HALF);
  p.add(BOX, 0, 1.4, 0.03, 1.2, 0.08, 0.06, K.oak);
  for (let k = 0; k < 5; k++) p.seg(-0.45 + k * 0.22, 0.2, 0.08, -0.45 + k * 0.22, 1.45, 0.08, 0.018, K.honey);
  globe(B, -6.6, -7.4);
  // The reading corner at the front of the library.
  B.put(wingback, -13.0, 1.6, PI * 0.72, C("#3b4a6b"));
  B.put(wingback, -11.0, 2.4, PI * 1.12, C(ox));
  B.put(table, -12.0, 1.4, 0, 0.7, 0.6, K.oak, 0.5);
  p.add(BOX, 0, 0.56, 0, 0.3, 0.05, 0.22, SPINES[3]);
  standard(B, -14.1, 3.0);
  B.put(table, -7.6, 1.6, HALF, 1.5, 0.75, C("#4a2e1e"), 0.74);
  p.add(BOX, 0, 0.785, 0, 1.36, 0.006, 0.62, C("#2f5a3f"));
  banker(p, 0.45, 0.78, -0.15, PI);
  for (let k = 0; k < 3; k++) p.add(BOX, -0.3 + k * 0.05, 0.8 + k * 0.012, 0.05, 0.24, 0.012, 0.32, K.paper, MATTE, 0, 0, k * 0.2);
  B.put(chair, -8.4, 1.6, HALF);
  // The long table: the deck laid out, the reviewer at the head.
  counter(B, 0, -HD + 0.35, 2.4, 0.55, "#4a2e1e", "#5a3d28", 0.9);
  for (let k = 0; k < 3; k++) {
    p.add(CYL, -0.7 + k * 0.7, 0.9, 0, 0.14, 0.22, 0.14, C(["#c9e0ea", "#e8d9b0", "#d9c8e0"][k]), GLASS);
    p.add(CYL, -0.7 + k * 0.7, 0.9, 0, 0.12, 0.12, 0.12, C(["#7a2e2e", "#c9a24a", "#6b3a2a"][k]));
    p.add(BALL, -0.7 + k * 0.7, 1.16, 0, 0.07, 0.07, 0.07, C("#e9f2f6"), GLASS);
  }
  backArt(B, 0, 2.15, 1.4, 1.1, 4);
  rug(B, 0, -4.2, 7.0, 3.6, ox, "#c9a24a");
  B.put(chair, -2.75, -4.2, HALF);
  dining(B, 0, -4.2, 4.6, 1.4, 0, 2, C("#5a3d28"));
  reportOn(B);
  candle(p, 0.2, 0.885, -0.3); candle(p, -0.5, 0.885, -0.35);
  B.seat(0, 0, -2.95, PI);
  B.seat(1, 2.95, -4.0, -HALF - 0.1);
  chandelier(B, 0, -4.2, 2.55);
  for (const s of [-1, 1]) art(B, s * 4.88, 2.0, -6.8, s < 0 ? HALF : -HALF, 0.9, 1.1, TONES[5 + s]);
  for (const s of [-1, 1]) plant(B, s * 4.2, -8.6, "bay", 1.0);
  // The drawing room.
  hearth(B, 10, 2.4, { tones: TONES[3], mantel: "#efe6d2" });
  rug(B, 10, -5.6, 5.4, 4.0, "#5f7a5a", "#efe3c8");
  B.put(wingback, 8.1, -6.4, HALF + 0.45, C("#2f4a3a"));
  B.seat(2, 8.1, -6.4, HALF + 0.45, true);
  B.put(wingback, 11.9, -6.4, -HALF - 0.45, C(ox));
  B.put(table, 10, -5.5, 0, 0.9, 0.6, K.oak, 0.42);
  p.add(CYL, 0.2, 0.46, 0, 0.1, 0.1, 0.1, K.cloth); p.add(CYL, -0.15, 0.46, 0.1, 0.16, 0.14, 0.16, K.steel);
  sofa(B, 10, -2.9, PI, "#c9b98a", 2.6);
  grand(B, 12.9, 1.0, -HALF);
  standard(B, 7.0, -8.4);
  B.put(bookcase, HW - 0.2, -6.2, -HALF, 3.4, 3.0, 24);
  clock(B, 14.3, -HD + 0.3, 0);
  plant(B, 6.2, 2.8, "palm");
  sideArt(B, 1, 2.4, 2.1, 0.8, 0.7, 6);
  // The hall: busts, benches either side of the door, flowers on the round table.
  roundTable(B, 0, 6.0, 1.3, "#efe3c8");
  posy(B, 0, 0.82, 0, 1.2);
  for (const s of [-1, 1]) {
    bust(B, s * 7.6, 4.6, s < 0 ? 0.3 : -0.3);
    B.put(bench, s * 3.6, 8.75, PI);
    plant(B, s * 1.7, 10.35, "bay", 0.9);
    plant(B, s * 13.8, 8.6, "fern");
  }
  hatstand(B, -5.6, 8.6);
  counter(B, 14.55, 6.4, 1.6, 0.45, "#4a2e1e", "#5a3d28", 0.82, -HALF);
  posy(B, -0.4, 0.82, 0); candle(p, 0.5, 0.82, 0);
  sideArt(B, 1, 6.4, 2.0, 1.0, 0.8, 0);
  sideArt(B, -1, 3.6, 2.0, 0.8, 1.0, 2);
  for (const [x, z, y] of [[-5.14, 1.2, -HALF], [-4.86, 1.2, HALF], [4.86, 1.2, -HALF], [5.14, 1.2, HALF]]) sconce(B, x, z, y);
}

// ---- The smithy: forge, joinery and drawing office --------------------------------------
// Left, the forge under its brick hood; centre, the joiner's bench with the tools on the wall; right, the drawing
// office where the prototype runs on the laptop and the bug hunter keeps the moth lantern.
function smithy(B) {
  const { p } = B, brick = C("#a85a3e"), leather = C("#6b4a32");
  shell(B, {
    wall: "#ece6d6", dado: "#5a4a3a", trim: "#3a2e24", brick: true, frame: "#3a4a3a", cornice: "#e2dccb",
    floors: [[-HW, -5, "flags", "#9a948a", null, 0.6, -HD, 3.5], [-5, 5, "boards", "#a07a52", null, 0.6, -HD, 3.5], [5, HW, "boards", "#8a6a48", null, 0.6, -HD, 3.5],
      [-HW, HW, "tiles", "#a4563a", "#7c3d2a", 0.5, 3.5, HD]],
    back: { wins: [[2.6, 1.6], [8.4, 1.6]] }, left: { wins: [[1.0, 1.4], [6.4, 1.4]] }, right: { wins: [[-6.6, 1.4], [6.4, 1.4]] },
  });
  // The forge.
  B.F(-10, -HD);
  p.add(BOX, 0, H / 2, 0.05, 3.4, H, 0.06, brick, STONE);
  B.put(forge, -10, -8.85, 0);
  B.F(-10, -8.85);
  p.add(BOX, 0, 1.86, -0.05, 1.8, 0.36, 1.2, brick, STONE);
  p.add(BOX, 0, 2.75, -0.3, 0.9, 1.7, 0.6, brick, STONE);
  p.add(BOX, 0, 2.06, -0.05, 1.86, 0.05, 1.26, C("#3a2e24"));
  B.F(-11.65, -8.85, 0.2);
  p.add(BOX, 0, 0.3, 0, 0.5, 0.6, 0.9, K.oak);
  p.add(LUMP, 0, 0.6, 0, 0.56, 0.24, 0.9, leather, WOOL);
  p.add(BOX, 0, 0.84, 0, 0.5, 0.04, 0.9, K.oak, MATTE, 0, 0, 0, 0.12);
  p.seg(0, 0.86, 0.45, 0, 1.0, 0.9, 0.03, K.oak);
  p.block(0, 0, 0.3, 0.5);
  B.put(anvil, -10, -6.6, 0.35);
  B.seat(0, -10.45, -5.95, PI - 0.6);
  B.F(-12.8, -6.9, 0.1);
  p.add(BOX, 0, 0.3, 0, 1.3, 0.6, 0.62, K.stone, STONE);
  p.add(BOX, 0, 0.58, 0, 1.18, 0.02, 0.5, C("#5a7a8a"), GLASS);
  p.block(0, 0, 0.66, 0.32);
  B.F(-13.6, -HD);
  p.add(BOX, 0, 1.7, 0.06, 1.7, 1.0, 0.04, K.oak);
  for (let k = 0; k < 6; k++) {
    const x = -0.65 + k * 0.26;
    p.seg(x, 1.25 + (k % 2) * 0.1, 0.1, x, 2.05, 0.1, 0.025, K.iron);
    p.add(BOX, x, 2.05, 0.1, k % 2 ? 0.16 : 0.08, 0.08, 0.08, K.iron);
  }
  B.F(-HW, -4.4, HALF);
  p.add(BOX, 0, 1.9, 0.04, 2.4, 0.08, 0.06, K.oak);
  for (let k = 0; k < 6; k++) p.add(TORUS, -1.0 + k * 0.4, 1.72, 0.1, 0.26, 0.3, 0.05, K.iron);
  B.F(-14.6, -1.9, HALF);
  cartWheel(p, 0, 0.66, 0.05, 1.32, 0, 0.12);
  p.block(0, 0, 0.68, 0.2);
  B.F(-7.2, -7.6, 0.4);
  for (const s of [-1, 1]) { p.seg(s * 0.35, 0, -0.3, s * 0.3, 0.8, 0, 0.05, K.oak); p.seg(s * 0.35, 0, 0.3, s * 0.3, 0.8, 0, 0.05, K.oak); }
  p.add(CYL, -0.08, 0.82, 0, 0.78, 0.16, 0.78, C("#b9b2a2"), STONE, 0, 0, 0, 0, HALF);
  p.seg(-0.3, 0.82, 0, 0.45, 0.82, 0, 0.04, K.iron);
  p.add(BOX, 0, 0.35, 0, 0.5, 0.2, 0.3, C("#5a7a8a"));
  p.block(0, 0, 0.45, 0.4);
  B.F(0, 0);
  for (let k = 0; k < 6; k++) p.seg(-5.7, 0, -7.0 + k * 0.14, -5.16, 1.9 + (k % 3) * 0.12, -7.0 + k * 0.14, 0.03, K.iron);
  B.F(-5.5, -6.65); p.block(0, 0, 0.3, 0.45);
  for (const [x, z] of [[-13.6, 1.6], [-12.9, 2.3], [-13.9, 2.6]]) sack(B, x, z, "#2b2a2a");
  barrel(B, -11.6, 2.6, 1, K.oak);
  crate(B, -7.2, 2.4, 0.2); crate(B, -6.6, 2.9, -0.3, 0.9);
  // The joiner's bench and the tool wall.
  workbench(B, 0, -5.05, 0, 2.6);
  B.seat(1, -0.3, -4.25, PI);
  pendant(B, 0, -5.05, 2.3, "#3a4a3a", 4.5);
  B.F(-2.2, -HD);
  p.add(BOX, 0, 1.75, 0.05, 3.0, 1.3, 0.04, C("#c9a46a"));
  for (let k = 0; k < 3; k++) {
    p.add(BOX, -1.1 + k * 0.42, 1.6, 0.09, 0.3, 0.7 - k * 0.12, 0.01, K.steel, MATTE, 0, 0, 0, 0, 0.1);
    p.add(BOX, -1.1 + k * 0.42, 2.02 - k * 0.06, 0.09, 0.14, 0.16, 0.04, K.oak);
  }
  for (let k = 0; k < 5; k++) { p.seg(0.2 + k * 0.17, 1.3, 0.09, 0.2 + k * 0.17, 1.62, 0.09, 0.02, K.steel); p.seg(0.2 + k * 0.17, 1.62, 0.09, 0.2 + k * 0.17, 1.8, 0.09, 0.035, K.oak); }
  for (let k = 0; k < 2; k++) { p.seg(1.15, 1.6 + k * 0.4, 0.09, 1.15, 1.95 + k * 0.4 - 0.2, 0.09, 0.03, K.oak); p.add(BOX, 1.15, 1.95 + k * 0.4 - 0.2, 0.1, 0.22, 0.07, 0.07, K.iron); }
  p.add(BOX, -0.15, 2.25, 0.09, 0.5, 0.04, 0.01, K.brass); p.add(BOX, -0.38, 2.1, 0.09, 0.04, 0.34, 0.01, K.brass);
  B.F(0, 0);
  for (const z of [-8.6, -6.4, -4.2]) { p.add(BOX, -4.8, 1.0, z, 0.1, 2.0, 0.1, K.oak); for (let k = 0; k < 4; k++) p.add(BOX, -4.62, 0.45 + k * 0.42, z, 0.36, 0.04, 0.06, K.oak); }
  for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) p.add(BOX, -4.55 + j * 0.08, 0.5 + k * 0.42, -6.4, 0.07, 0.05, 4.6 - j * 0.3, shade(K.plank, 0.9 + ((k + j) % 3) * 0.08));
  B.F(-4.6, -6.4); p.block(0, 0, 0.3, 2.3);
  B.F(2.4, -1.6, 0.3);
  for (const s of [-1, 1]) {
    p.add(BOX, s * 0.7, 0.62, 0, 0.1, 0.08, 0.6, K.oak);
    for (const t of [-1, 1]) p.seg(s * 0.7, 0.6, t * 0.22, s * 0.78, 0, t * 0.34, 0.035, K.oak);
  }
  p.add(BOX, 0, 0.69, 0, 2.2, 0.05, 0.3, K.plank);
  p.add(BOX, 0.5, 0.73, 0, 0.12, 0.05, 0.06, K.oak);
  p.block(0, 0, 1.1, 0.35);
  shelves(B, 4.7, -7.0, -HALF, 2.8, 2.0, "tins", "#5a3d28");
  stove(B, 2.8, 1.8, 0);
  for (const [x, z] of [[1.7, 2.2], [3.9, 2.4]]) { B.F(x, z); p.add(CYL, 0, 0, 0, 0.36, 0.46, 0.36, K.oak); p.add(CYL, 0, 0.46, 0, 0.4, 0.05, 0.4, K.plank); p.solid(0, 0, 0.2); }
  // The drawing office.
  B.put(table, 9, -6.4, 0, 1.8, 0.9, K.oak, 0.86);
  appOn(B, 0.1, 0);
  banker(p, -0.65, 0.9, -0.25);
  for (let k = 0; k < 3; k++) p.add(BOX, 0.62, 0.905 + k * 0.004, 0.1, 0.3, 0.004, 0.42, k % 2 ? K.paper : C("#cfe0f2"), MATTE, 0, 0, k * 0.2);
  B.put(chair, 9, -5.55, PI);
  B.F(12.4, -6.8, -0.3);
  for (const s of [-1, 1]) p.seg(s * 0.55, 0, 0.2, s * 0.5, 0.95, 0, 0.04, K.oak);
  p.add(BOX, 0, 1.0, 0, 1.3, 0.04, 0.9, C("#e9e2d0"), MATTE, 0, 0, 0, -0.5);
  p.add(BOX, 0, 1.025, 0, 1.0, 0.01, 0.66, C("#3c5f8f"), MATTE, 0, 0, 0, -0.5);
  for (let k = 0; k < 4; k++) p.add(BOX, -0.2 + (k % 2) * 0.3, 1.03 + k * 0.01, -0.1 + k * 0.05, 0.4, 0.004, 0.01, K.cloth, MATTE, 0, 0, 0, -0.5);
  p.add(CYL, 0, 0, 0.85, 0.36, 0.62, 0.36, K.oak);
  p.block(0, 0.2, 0.7, 0.65);
  pendant(B, 10.6, -6.6, 2.4, "#3c5f8f", 4.5);
  pinned(B, 12.6, -HD, 0, 2.0, [[-0.9, 0.0, 0.8, 0.6, "#3c5f8f", "#e9eef6"], [0, 0.1, 0.8, 0.6, "#3c5f8f", "#e9eef6"], [0.9, -0.05, 0.8, 0.6, "#efe6cf", "#3c5f8f"]]);
  planChest(B, HW - 0.47, -3.0, -HALF, 1.8);
  vitrine(B, 14.3, 1.4, -HALF, 1.4, ["#2f4a3a", "#6b3a2a", "#2f3b4c", "#c9a24a", "#7fa89a"]);
  B.seat(2, 11.2, 0.6, HALF - 0.2);
  lantern(B, 12.7, 0.6, 2.3, 6);
  art(B, HW, 2.1, -0.8, -HALF, 1.0, 0.7, ["#efe6cf", "#e9b44c", "#7fa89a"], K.oak);
  // The table of paper prototypes: card screens propped up, a cutting mat, a pot of pencils.
  rug(B, 8.4, -2.6, 3.2, 2.0, "#3c5f8f", "#e9e2d0");
  B.put(table, 8.4, -2.6, 0.08, 2.0, 1.0, K.plank, 0.8);
  p.add(BOX, -0.3, 0.845, 0, 1.1, 0.01, 0.7, C("#3f6e4a"));
  for (let k = 0; k < 5; k++) {
    const x = -0.75 + k * 0.36, h = 0.16 + (k % 3) * 0.05;
    p.add(BOX, x, 0.85 + h / 2, -0.12 + (k % 2) * 0.22, 0.2, h, 0.012, K.paper, MATTE, 0, 0.2 - k * 0.1, -0.2);
    p.add(BOX, x, 0.85 + h * 0.6, -0.11 + (k % 2) * 0.22, 0.14, h * 0.5, 0.004, C(TONES[k % TONES.length][1]), MATTE, 0, 0.2 - k * 0.1, -0.2);
  }
  p.add(CYL, 0.82, 0.84, 0.28, 0.1, 0.14, 0.1, K.iron);
  for (let k = 0; k < 4; k++) p.seg(0.82, 0.88, 0.28, 0.8 + (k - 1.5) * 0.03, 1.06, 0.26 + (k % 2) * 0.03, 0.008, C(["#e9b44c", "#b24b4b", "#3f6e9e", "#2b2a2a"][k]));
  B.put(chair, 7.4, -1.85, PI - 0.3);
  // The hall: aprons on their pegs, benches by the door.
  B.F(HW, 5.2, -HALF);
  p.add(BOX, 0, 1.7, 0.04, 2.6, 0.08, 0.05, K.oak);
  for (let k = 0; k < 4; k++) { p.add(CYL, -1.0 + k * 0.66, 1.66, 0.1, 0.04, 0.04, 0.1, K.iron, MATTE, 0, 0, 0, HALF); p.add(LUMP, -1.0 + k * 0.66, 0.85, 0.12, 0.46, 0.8, 0.08, k % 2 ? leather : C("#3f4a3a"), WOOL, 0.05); }
  for (const s of [-1, 1]) { B.put(bench, s * 3.6, 8.75, PI); plant(B, s * 1.7, 10.35, "bay", 0.9); }
  barrel(B, -13.9, 8.4, 0.9); barrel(B, -13.1, 8.8, 0.8, K.oak);
  crate(B, 13.6, 8.6, 0.4); crate(B, 13.7, 8.6, 0.1, 0.8);
  // A handcart waiting on a new wheel; one wheel on, the other leaning against it.
  B.F(-9.2, 6.0, 0.25);
  p.add(BOX, 0, 0.62, 0, 1.9, 0.06, 1.0, K.plank);
  for (const t of [-1, 1]) p.add(BOX, 0, 0.82, t * 0.48, 1.9, 0.34, 0.05, K.plank);
  p.add(BOX, -0.93, 0.82, 0, 0.05, 0.34, 1.0, K.plank);
  for (const t of [-1, 1]) p.seg(0.9, 0.62, t * 0.36, 2.1, 0.5, t * 0.3, 0.035, K.oak);
  cartWheel(p, -0.2, 0.46, 0.56, 0.92, 0, 0, 0);
  p.add(BOX, -0.2, 0.12, -0.42, 0.12, 0.24, 0.12, K.oak);
  cartWheel(p, -0.2, 0.46, -0.9, 0.92, 0, 0.18, 0);
  sack(B, -8.4, 5.4, "#cdb98f");
  B.F(-9.2, 6.0, 0.25); p.block(0.3, 0, 1.6, 0.75);
  rug(B, 0, 6.4, 4.2, 2.4, "#6b3a2a", "#e9c79a");
  lantern(B, 0, 6.4, 2.6, 0);
}

// ---- The tearoom: the portrait parlour, the tea counter and the snug --------------------------
// People & Org. Left, the parlour where the org chart is pinned up and argued over; centre, the counter with its
// cakes under glass and bunting overhead; right, the snug by the fire, set for a one-to-one.
function tearoom(B) {
  const { p, R } = B, rose = "#e7cdd0", mint = "#d3e4d8", butter = "#f0e2b6";
  shell(B, {
    wall: "#f8f1e4", dado: "#b9787c", trim: "#6b3a3a", papers: [rose, mint, butter], curtain: "#c98a8a", frame: "#f3efe6", cornice: "#fbf6ec",
    plinth: "#d9cfc0", step: "#cbbfae",
    floors: [[-HW, -5, "boards", "#c9a27a", null, 0.6, -HD, 3.5], [-5, 5, "tiles", "#f3ede0", "#6b8f7a", 0.6, -HD, 3.5], [5, HW, "boards", "#b98d5c", null, 0.6, -HD, 3.5],
      [-HW, HW, "tiles", "#f3ede0", "#c98a8a", 0.75, 3.5, HD]],
    back: { wins: [[-6.6, 1.2], [3.2, 1.2], [7.0, 1.4], [13.2, 1.4]] }, left: { wins: [[1.6, 1.6]] }, right: { wins: [[-6.4, 1.4], [1.6, 1.4]] },
  });
  // The parlour: the org chart on its cork board, portraits in their ovals, a sofa to argue from.
  B.F(-10.6, -HD);
  p.add(BOX, 0, 1.85, 0.05, 3.6, 1.7, 0.05, K.oak);
  p.add(BOX, 0, 1.85, 0.08, 3.4, 1.5, 0.02, C("#c9a46a"));
  const rows = [[0], [-1.1, 0, 1.1], [-1.4, -0.75, -0.1, 0.55, 1.2]], ys = [2.4, 1.85, 1.3], hue = ["#b24b4b", "#3f6e9e", "#4f7a32", "#c9a24a", "#6b3a6b"];
  rows.forEach((row, r) => row.forEach((x, k) => {
    p.add(BOX, x, ys[r], 0.1, 0.42, 0.3, 0.01, K.paper);
    p.add(BALL, x - 0.1, ys[r] + 0.02, 0.11, 0.13, 0.15, 0.02, wash(hue[(r + k) % 5], 0.3));
    for (let j = 0; j < 2; j++) p.add(BOX, x + 0.07, ys[r] + 0.06 - j * 0.07, 0.11, 0.16, 0.02, 0.004, K.ink);
    p.add(BALL, x, ys[r] + 0.16, 0.115, 0.04, 0.04, 0.03, K.red);
  }));
  for (const x of [-1.1, 0, 1.1]) p.seg(0, 2.25, 0.105, x, 2.0, 0.105, 0.012, K.red);
  for (const [a, b] of [[-1.1, -1.4], [-1.1, -0.75], [0, -0.1], [0, 0.55], [1.1, 1.2]]) p.seg(a, 1.7, 0.105, b, 1.45, 0.105, 0.012, K.red);
  p.add(BOX, -1.9, 1.15, 0.12, 0.2, 0.06, 0.06, C("#e9b44c")); p.add(BOX, -1.9, 1.15, 0.12, 0.05, 0.08, 0.3, K.cloth, MATTE, 0.1, 0, 0.6);
  B.seat(2, -10.4, -7.4, PI + 0.12);
  rug(B, -10, -4.2, 5.4, 3.6, "#7fa89a", "#f3efe6");
  sofa(B, -14.2, -4.0, HALF, "#c98a8a", 2.4);
  B.put(salonChair, -7.0, -4.4, -HALF - 0.3);
  roundTable(B, -11.4, -4.0, 0.9, "#f3efe6", 0.5);
  posy(B, 0.1, 0.54, 0.05, 0.8);
  p.add(CYL, -0.2, 0.54, -0.15, 0.14, 0.01, 0.14, K.cloth); p.add(CYL, -0.2, 0.55, -0.15, 0.08, 0.06, 0.08, C("#3f6e9e"));
  for (const [z, k] of [[-7.6, 6], [-2.6, 2]]) {
    B.F(-HW, z, HALF);
    p.add(CYL, 0, 1.6, 0.03, 0.66, 0.86, 0.04, K.gold, MATTE, 0, 0, 0, HALF);
    p.add(CYL, 0, 1.6, 0.06, 0.54, 0.74, 0.02, wash(TONES[k][0], 0.15), MATTE, 0, 0, 0, HALF);
    p.add(BALL, 0, 2.06, 0.07, 0.22, 0.28, 0.04, wash(TONES[k][2], 0.15));
    p.add(BALL, 0, 1.82, 0.07, 0.34, 0.2, 0.04, wash(TONES[k][1], 0.1));
  }
  B.put(desk, -6.2, -8.85, PI);
  B.put(chair, -6.2, -7.95, PI);
  standard(B, -14.1, -8.6, "#f3d9d9");
  plant(B, -14.0, 2.8, "fern");
  B.put(wingback, -8.0, 1.8, PI - 0.5, C("#6b8f7a"));
  B.put(table, -9.2, 2.4, 0.2, 0.7, 0.5, K.oak, 0.48);
  // The counter: cakes under glass, the urn, shelves of caddies, and bunting strung overhead.
  counter(B, 0, -7.0, 4.6, 0.72, "#6b8f7a", "#f3ede0", 0.98);
  for (const [x, n] of [[-1.5, 3], [0.4, 2]]) {
    for (let k = 0; k < n; k++) {
      const y = 0.98 + k * 0.24, d = 0.56 - k * 0.14;
      p.add(CYL, x, y, 0, 0.03, 0.24, 0.03, K.brass);
      p.add(CYL, x, y + 0.04, 0, d, 0.02, d, K.cloth);
      for (let j = 0; j < 4; j++) { const a = j * HALF + k; p.add(LUMP, x + Math.sin(a) * d * 0.3, y + 0.06, Math.cos(a) * d * 0.3, 0.09, 0.06, 0.09, C(["#e9b8bf", "#d9a85f", "#f3ede0", "#a0612e"][(j + k) % 4])); }
    }
  }
  p.add(CYL, 1.4, 0.98, 0, 0.5, 0.04, 0.5, K.cloth);
  p.add(CYL, 1.4, 1.02, 0, 0.4, 0.2, 0.4, C("#f3ede0")); p.add(CYL, 1.4, 1.22, 0, 0.4, 0.04, 0.4, C("#e9b8bf"));
  p.add(BALL, 1.4, 1.38, 0, 0.08, 0.06, 0.08, K.red);
  p.add(BALL, 1.4, 1.0, 0, 0.27, 0.42, 0.27, C("#ffffff"), GLASS);
  p.add(CYL, 2.0, 0.98, 0.1, 0.3, 0.46, 0.3, K.copper); p.add(BALL, 2.0, 1.43, 0.1, 0.15, 0.09, 0.15, K.copper);
  shelves(B, 0, -HD + 0.17, 0, 4.2, 2.3, "tins", "#6b8f7a");
  for (const z of [-5.2, -1.0]) { B.F(0, z); bunting(p, -4.85, 4.85, 3.0, 0, 0.4); }
  for (const [x, z, k] of [[-2.6, -3.4, 1], [2.6, -3.0, 6], [-2.4, 0.9, 3], [2.4, 1.4, 4]]) bistroSet(B, x, z, k, k * 0.25);
  pendant(B, 0, -2.0, 2.55, "#f3efe6", 4.5);
  plant(B, -4.2, -8.7, "citrus", 0.9); plant(B, 4.2, -8.7, "citrus", 0.9);
  // The snug: a fire, a tea table for two set for a one-to-one, a reading chair by the window.
  hearth(B, 10, 2.3, { tones: TONES[6], breast: "#f3ece0", frame: "#c9a24a" });
  rug(B, 10, -3.6, 6.2, 4.4, "#c98a8a", "#6b3a3a");
  B.put(chair, 7.25, -4.2, HALF);
  B.seat(0, 7.25, -4.2, HALF, true);
  B.put(teaTable, 8.1, -4.2, HALF);
  B.put(teaTable, 11.8, -2.33, 0);
  B.put(chair, 10.85, -2.33, HALF); B.put(chair, 12.75, -2.33, -HALF);
  B.seat(1, 12.0, -1.35, PI + 0.2);
  dresser(B, 14.45, -5.6, -HALF, "#7fa89a", 1.8, ["#3f6e9e", "#f3efe6", "#c98a8a"]);
  clock(B, 14.45, 2.6, -HALF, "#6b3a3a");
  standard(B, 13.8, -8.5, "#f3d9d9");
  plant(B, 6.0, -8.6, "palm");
  sofa(B, 9.6, 2.6, PI, "#7fa89a", 2.4);
  // The hall: a cake trolley, the hatstand, the visitors' book on its stand.
  B.F(-8.0, 6.0, 0.3);
  for (const [sx, sz] of [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]]) p.add(CYL, sx, 0, sz, 0.08, 0.08, 0.04, K.iron, MATTE, 0, 0, 0, HALF), p.seg(sx, 0.06, sz, sx, 0.95, sz, 0.03, K.brass);
  for (const y of [0.35, 0.75]) {
    p.add(BOX, 0, y, 0, 0.9, 0.03, 0.56, K.cloth);
    for (let k = 0; k < 4; k++) p.add(LUMP, -0.3 + k * 0.2, y + 0.03, (k % 2) * 0.12 - 0.06, 0.14, 0.09, 0.14, C(["#e9b8bf", "#d9a85f", "#a0612e", "#f3ede0"][k]));
  }
  p.seg(0.45, 0.95, -0.28, 0.45, 0.95, 0.28, 0.035, K.brass);
  p.block(0, 0, 0.5, 0.32);
  hatstand(B, -4.3, 8.6);
  for (const s of [-1, 1]) { B.put(bench, s * 3.4, 8.8, PI); plant(B, s * 1.7, 10.35, "bay", 0.9); }
  B.put(lectern, 8.2, 6.2, -0.4);
  vitrine(B, 14.4, 6.4, -HALF, 1.6, ["#f3efe6", "#3f6e9e", "#c98a8a", "#7fa89a", "#c9a24a"]);
  B.F(0, 5.6); bunting(p, -14.6, 14.6, 3.1, 0, 0.6);
  for (const [x, z, y] of [[-5.14, 1, -HALF], [-4.86, 1, HALF], [4.86, 1, -HALF], [5.14, 1, HALF]]) sconce(B, x, z, y);
}

// ---- The observatory: the telescope room, the map room and the correspondence room -----------------
// Strategy & Market Intel. Left, the watcher at the great window with the refractor and the orrery; centre, the
// market laid out on the map table with red pawns and blue; right, the pigeonholes and the telegraph that keep
// the partners' pulse.
function observatory(B) {
  const { p, R } = B, navy = "#2c3b5a", parch = "#e9e0c8";
  shell(B, {
    wall: "#e8e2d4", dado: "#1f2a3a", trim: "#1f2a3a", papers: [navy, "#d8cfb6", "#3f5a5a"], curtain: "#8a2e2e", frame: "#1f2a3a", cornice: "#e9e0c8",
    floors: [[-HW, -5, "boards", "#4a3424", null, 0.6, -HD, 3.5], [-5, 5, "tiles", "#e9e2d0", navy, 0.75, -HD, 3.5], [5, HW, "boards", "#7a5a3c", null, 0.6, -HD, 3.5],
      [-HW, HW, "boards", "#5a3d28", null, 0.6, 3.5, HD]],
    back: { wins: [[-10, 2.4], [-1.6, 1.0], [1.6, 1.0], [13.4, 1.2]] }, left: { wins: [[1.4, 1.4]] }, right: { wins: [[-0.4, 1.4], [5.6, 1.4]] },
  });
  // The telescope room.
  B.seat(0, -10, -7.7, PI);
  B.F(-7.0, -6.6, -0.35);
  p.add(CYL, 0, 0, 0, 0.56, 0.12, 0.56, K.stone, STONE);
  p.add(CYL, 0, 0.1, 0, 0.36, 1.1, 0.36, K.stone, STONE);
  p.add(BOX, 0, 1.28, 0, 0.3, 0.16, 0.3, K.iron);
  p.add(CYL, 0, 1.34, 0, 0.12, 0.2, 0.12, K.brass);
  p.seg(0.0, 1.0, 1.0, 0.0, 2.25, -1.1, 0.24, K.brass);
  p.seg(0.0, 2.25, -1.1, 0.0, 2.32, -1.22, 0.3, K.brass);
  p.seg(0.0, 1.0, 1.0, 0.0, 0.95, 1.1, 0.08, K.iron);
  p.add(CYL, 0, 1.55, 0.0, 0.08, 0.2, 0.08, K.brass, MATTE, 0, 0, 0, 0.6);
  p.seg(0.1, 1.7, 0.1, 0.3, 1.1, 0.5, 0.03, K.iron);
  p.block(0, 0, 0.45, 0.45);
  B.put(table, -12.6, -3.4, 0, 1.2, 1.2, K.oak, 0.8);
  p.add(CYL, 0, 0.84, 0, 0.32, 0.06, 0.32, K.oak);
  p.add(CYL, 0, 0.9, 0, 0.03, 0.42, 0.03, K.brass);
  p.add(BALL, 0, 1.32, 0, 0.22, 0.22, 0.22, K.gold, GLOW, 0, 0.5);
  for (let k = 0; k < 5; k++) {
    const r = 0.2 + k * 0.1, y = 1.24 - k * 0.04, a = k * 1.9 + 0.6;
    p.add(TORUS, 0, y, 0, r * 2, r * 2, 0.012, K.brass);
    p.seg(0, y, 0, Math.sin(a) * r, y, Math.cos(a) * r, 0.012, K.brass);
    p.add(BALL, Math.sin(a) * r, y + 0.02, Math.cos(a) * r, 0.05 + (k % 3) * 0.03, 0.05 + (k % 3) * 0.03, 0.05 + (k % 3) * 0.03, C(["#8fa6bf", "#c9a24a", "#3f6e9e", "#b5473a", "#e9e0c8"][k]));
  }
  for (const [x, z, y] of [[-13.5, -3.4, HALF], [-11.7, -3.4, -HALF]]) B.put(chair, x, z, y);
  B.F(-HW, -6.0, HALF);
  p.add(BOX, 0, 1.95, 0.04, 2.6, 1.5, 0.04, K.gold);
  p.add(BOX, 0, 1.95, 0.07, 2.46, 1.36, 0.02, C("#1e2a44"));
  const stars = [];
  for (let k = 0; k < 34; k++) { const x = (R() - 0.5) * 2.3, y = 1.95 + (R() - 0.5) * 1.2; stars.push([x, y]); p.add(BALL, x, y, 0.085, 0.03 + R() * 0.03, 0.03 + R() * 0.03, 0.01, K.cream, GLOW, 0, 0.4); }
  for (const [a, b] of [[0, 3], [3, 7], [7, 12], [12, 15], [20, 22], [22, 25], [25, 28]]) p.seg(stars[a][0], stars[a][1], 0.085, stars[b][0], stars[b][1], 0.085, 0.006, C("#8fa6bf"));
  B.put(bookcase, -HW + 0.2, 1.0, HALF, 3.2, 2.9, 17);
  globe(B, -6.6, 1.6, 1.2);
  standard(B, -14.1, -8.6, "#e9e0c8");
  rug(B, -10, -4.6, 4.8, 3.0, navy, "#8a2e2e");
  // The map room: the market laid out, red pawns against blue.
  B.put(table, 0, -4.4, 0, 3.4, 1.9, C("#3a2a22"), 0.84);
  p.add(BOX, 0, 0.885, 0, 3.0, 0.006, 1.6, C(parch));
  for (let k = 0; k < 7; k++) p.add(LUMP, -1.2 + k * 0.4 + (R() - 0.5) * 0.2, 0.888, (R() - 0.5) * 0.9, 0.3 + R() * 0.4, 0.006, 0.24 + R() * 0.3, C(["#b9c79a", "#d9c08a", "#a9c48f"][k % 3]), MATTE, 0, 0, R() * 3);
  for (let k = 0; k < 3; k++) p.seg(-1.4 + k * 0.9, 0.892, -0.7, -1.0 + k * 0.9, 0.892, 0.7, 0.012, C("#7fa3c4"));
  const pawns = [[-1.1, -0.3, 1], [-0.7, 0.4, 1], [-0.2, -0.5, 0], [0.3, 0.2, 0], [0.9, -0.2, 1], [1.2, 0.5, 0], [0.6, 0.6, 0]];
  for (const [x, z, red] of pawns) {
    const c = red ? K.check : C("#3f6e9e");
    p.add(CYL, x, 0.89, z, 0.09, 0.03, 0.09, c);
    p.add(CONE, x, 0.92, z, 0.07, 0.1, 0.07, c);
    p.add(BALL, x, 1.03, z, 0.06, 0.06, 0.06, c);
  }
  p.seg(-1.1, 0.9, -0.3, 0.3, 0.9, 0.2, 0.008, K.check);
  for (const [x, z] of [[0.3, 0.2], [-0.2, -0.5]]) { p.seg(x + 0.08, 0.89, z, x + 0.08, 1.2, z, 0.01, K.iron); p.add(BOX, x + 0.15, 1.15, z, 0.14, 0.09, 0.004, K.check); }
  p.add(BOX, -1.25, 0.9, 0.62, 0.36, 0.03, 0.26, K.oxblood, MATTE, 0, 0, 0.2);
  p.add(CYL, 1.3, 0.89, -0.62, 0.22, 0.02, 0.22, K.brass);
  B.seat(1, 0.2, -5.85, 0.1);
  for (const x of [-0.9, 0.9]) B.put(chair, x, -3.05, PI);
  for (const [x, y] of [[-2.15, HALF], [2.15, -HALF]]) B.put(chair, x, -4.4, y);
  pendant(B, 0, -4.4, 2.5, navy, 5);
  pinned(B, 0, -HD, 0, 2.15, [[-3.2, 0.1, 0.9, 0.62, parch, navy], [3.2, -0.05, 0.9, 0.62, parch, "#8a2e2e"]]);
  clock(B, 3.9, -HD + 0.3, 0, "#1f2a3a");
  shelves(B, -3.9, -HD + 0.17, 0, 1.6, 2.2, "books", "#3a2a22");
  B.put(wingback, -2.7, 1.6, HALF + 0.3, C(navy));
  B.put(wingback, 2.7, 1.6, -HALF - 0.3, C("#8a2e2e"));
  B.put(table, 0, 1.8, 0, 0.8, 0.55, K.oak, 0.48);
  p.add(CYL, -0.15, 0.52, 0, 0.12, 0.2, 0.12, C("#c9a24a"), GLASS); p.add(CYL, 0.18, 0.52, 0.05, 0.08, 0.1, 0.08, K.cloth);
  // The correspondence room: pigeonholes of letters, the telegraph, a desk by the window.
  B.F(10, -HD + 0.24);
  p.add(BOX, 0, 1.3, -0.04, 3.6, 2.4, 0.06, C("#3a2a22"));
  const cols = 9, rowsN = 7, cw = 3.4 / cols, ch = 2.1 / rowsN;
  for (let i = 0; i <= cols; i++) p.add(BOX, -1.7 + i * cw, 1.35, 0.12, 0.03, 2.1, 0.34, K.oak);
  for (let j = 0; j <= rowsN; j++) p.add(BOX, 0, 0.3 + j * ch, 0.12, 3.4, 0.03, 0.34, K.oak);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rowsN; j++) {
    if (R() < 0.25) continue;
    const x = -1.7 + (i + 0.5) * cw, y = 0.32 + j * ch, n = 1 + ((R() * 3) | 0);
    for (let k = 0; k < n; k++) p.add(BOX, x + (k - 1) * 0.03, y + 0.1, 0.12 + k * 0.02, cw - 0.08, 0.18, 0.008, k % 2 ? K.paper : C("#efe2c8"), MATTE, 0, 0, 0, 0.12 - k * 0.08);
    if (R() < 0.3) p.add(CYL, x, y + 0.12, 0.2, 0.05, 0.01, 0.05, K.check, MATTE, 0, 0, 0, HALF);
  }
  for (let i = 0; i < 4; i++) p.add(BOX, -1.3 + i * 0.86, 0.15, 0.24, 0.7, 0.26, 0.04, K.oak), p.add(BOX, -1.3 + i * 0.86, 0.17, 0.27, 0.1, 0.03, 0.02, K.brass);
  p.block(0, 0.1, 1.8, 0.25);
  B.seat(2, 9.4, -7.5, 0.4);
  B.put(table, 9.6, -2.6, 0, 2.2, 0.9, K.oak, 0.84);
  p.add(BOX, -0.6, 0.9, 0, 0.36, 0.04, 0.24, K.oak);
  p.add(BOX, -0.6, 0.93, 0, 0.26, 0.02, 0.04, K.brass);
  p.add(BALL, -0.48, 0.96, 0, 0.05, 0.03, 0.05, K.ink);
  p.add(CYL, -0.1, 0.88, -0.15, 0.2, 0.18, 0.2, K.brass); p.add(CYL, -0.1, 0.88, -0.15, 0.22, 0.04, 0.22, K.iron);
  for (let k = 0; k < 6; k++) p.add(BOX, 0.15 + k * 0.14, 0.885 + (k % 2) * 0.004, 0.02 + Math.sin(k) * 0.05, 0.15, 0.002, 0.04, K.paper, MATTE, 0, 0, Math.sin(k * 1.3) * 0.4);
  p.add(BOX, 0.75, 0.885, 0.2, 0.3, 0.02, 0.22, K.paper, MATTE, 0, 0, -0.2);
  B.put(chair, 9.0, -1.75, PI);
  pendant(B, 9.6, -2.6, 2.5, "#3f5a5a", 4.5);
  B.put(desk, 14.35, -5.4, HALF);
  B.put(chair, 13.45, -5.4, HALF);
  globe(B, 6.8, -6.6, 1.3);
  standard(B, 14.1, -8.6, "#e9e0c8");
  planChest(B, HW - 0.47, 1.4, -HALF, 1.8, "#3a2a22");
  B.F(HW, 1.4, -HALF); p.add(BOX, 0, 1.55, 0.02, 1.2, 0.8, 0.03, K.gold); p.add(BOX, 0, 1.55, 0.04, 1.08, 0.68, 0.01, C(parch));
  for (let k = 0; k < 4; k++) p.add(LUMP, -0.3 + k * 0.2, 1.55 + (k % 2 ? 0.1 : -0.12), 0.05, 0.2, 0.16, 0.004, C(["#a9c48f", "#d9c08a"][k % 2]));
  sofa(B, 9.6, 2.7, PI, "#3f5a5a", 2.4);
  // The hall: a compass rose let into the boards, a case of instruments, the barometer.
  B.F(0, 6.4);
  p.add(CYL, 0, -0.01, 0, 3.3, 0.03, 3.3, C(navy));
  p.add(CYL, 0, -0.005, 0, 3.1, 0.03, 3.1, C(parch));
  for (let k = 0; k < 8; k++) p.add(BOX, 0, 0.005 + (k % 2) * 0.002, 0, k % 2 ? 0.12 : 0.2, 0.012, k % 2 ? 2.0 : 3.0, k % 2 ? K.gold : C(navy), MATTE, 0, 0, (k * PI) / 4);
  p.add(CYL, 0, 0.004, 0, 0.36, 0.02, 0.36, K.check);
  vitrine(B, -14.4, 6.4, HALF, 1.6, ["#b8913a", "#c9c6c0", "#b87333", "#b8913a", "#2c3b5a"]);
  B.F(HW, 6.2, -HALF);
  p.add(CYL, 0, 1.75, 0.02, 0.5, 0.05, 0.5, K.oak, MATTE, 0, 0, 0, HALF);
  p.add(CYL, 0, 1.75, 0.05, 0.4, 0.01, 0.4, K.cream, MATTE, 0, 0, 0, HALF);
  p.seg(0, 1.75, 0.07, 0.12, 1.86, 0.07, 0.012, K.ink);
  p.add(BOX, 0, 1.25, 0.03, 0.12, 0.6, 0.04, K.oak);
  hatstand(B, -4.3, 8.6);
  for (const s of [-1, 1]) { B.put(bench, s * 3.4, 8.8, PI); plant(B, s * 1.7, 10.35, "bay", 0.9); }
  lantern(B, 0, 6.4, 2.75, 0);
  for (const [x, z, y] of [[-5.14, 1, -HALF], [-4.86, 1, HALF], [4.86, 1, -HALF], [5.14, 1, HALF]]) sconce(B, x, z, y);
}

// ---- The lighthouse: a keeper's watch house ---------------------------------------------------
// Left, the fog room, where the weather table sorts real ships from mirages; centre, the great lens under the iron
// stair with the watcher at the sea window; right, the keeper's cabin, where the papers are read by the stove.
function creel(B, lx, lz, yaw) {
  const { p } = B;
  B.F(lx, lz, yaw);
  p.add(BOX, 0, 0.03, 0, 0.82, 0.06, 0.52, K.plank);
  for (const x of [-0.3, 0, 0.3]) p.add(TORUS, x, 0.04, 0, 0.5, 0.62, 0.5, K.wood, MATTE, 0, 0, HALF);
  p.add(LUMP, 0, 0.04, 0, 0.4, 0.28, 0.24, C("#c9b88a"), PUFF);
  p.seg(-0.4, 0.32, 0, 0.4, 0.32, 0, 0.03, K.wood);
  p.block(0, 0, 0.42, 0.28);
}
function lighthouse(B) {
  const { p, R } = B, navy = "#2f3b4c", red = "#b5443a";
  shell(B, {
    wall: "#f3f1ea", dado: navy, trim: red, papers: ["#d7e1e4", "#f3f1ea", "#e8dcc4"], curtain: navy, frame: "#f6f3ec", cornice: "#f6f3ec",
    plinth: "#5d626a", step: "#8d8b85",
    floors: [[-HW, -5, "boards", "#b9b4a6", null, 0.6, -HD, 3.5], [-5, 5, "flags", "#9a9890", null, 0.6, -HD, 3.5], [5, HW, "boards", "#94704c", null, 0.6, -HD, 3.5],
      [-HW, HW, "flags", "#b9ab8e", null, 0.6, 3.5, HD]],
    back: { wins: [[-10.2, 1.4], [-0.6, 2.4], [10.6, 1.4]] }, left: { wins: [[-6.0, 1.4], [0.4, 1.4]] }, right: { wins: [[1.6, 1.4]] },
  });
  // The fog room: the weather table, the board where every sighting is filed as ship or fog, oilskins on their pegs.
  B.put(table, -9.4, -4.18, PI - 0.2, 1.4, 0.9, K.oak);
  dress(p, "weather");
  B.put(chair, -9.2, -5.3, 0.1);
  B.seat(2, -9.6, -3.2, PI - 0.2);
  lantern(B, -9.4, -4.2, 2.45, 2);
  B.F(-HW, -4.2, HALF);
  p.add(BOX, 0, 1.8, 0.05, 3.2, 1.7, 0.05, K.oak);
  p.add(BOX, 0, 1.8, 0.08, 3.0, 1.5, 0.01, C("#2e3a34"));
  p.add(BOX, 0, 1.8, 0.088, 0.012, 1.3, 0.004, K.cloth);
  for (const s of [-1, 1]) p.add(BOX, s * 0.75, 2.42, 0.088, 0.7, 0.05, 0.004, K.cloth);
  for (let k = 0; k < 4; k++) {
    const x = -1.15 + (k % 2) * 0.6, y = 2.05 - ((k / 2) | 0) * 0.55;
    p.add(BOX, x, y, 0.09, 0.44, 0.34, 0.01, K.paper);
    for (let j = 0; j < 3; j++) p.add(BOX, x - 0.04, y + 0.08 - j * 0.07, 0.096, 0.28, 0.018, 0.004, K.ink);
    p.add(BOX, x + 0.15, y - 0.1, 0.097, 0.1, 0.025, 0.004, C("#5f9a4a"), MATTE, 0, 0, 0, 0, 0.7);
  }
  for (let k = 0; k < 5; k++) p.add(BALL, 0.45 + (k % 3) * 0.32, 2.1 - ((k / 3) | 0) * 0.5 + (k % 2) * 0.1, 0.1, 0.2, 0.13, 0.02, C(["#c9cdd0", "#dfe2e3", "#b9bec2"][k % 3]), PUFF);
  B.F(-HW, 1.8, HALF);
  p.add(BOX, 0, 1.7, 0.06, 2.0, 0.1, 0.06, K.oak);
  for (const [x, c] of [[-0.65, "#e2b33a"], [0, "#e2b33a"], [0.65, "#2f3b4c"]]) {
    p.add(LUMP, x, 1.2, 0.18, 0.44, 0.95, 0.2, C(c), WOOL, 0.05);
    p.add(CONE, x, 1.62, 0.2, 0.34, 0.2, 0.3, C(c), WOOL);
  }
  for (let k = 0; k < 3; k++) p.add(CYL, -0.55 + k * 0.45, 0, 0.26, 0.2, 0.42, 0.24, C(k % 2 ? "#2f3b4c" : "#e2b33a"));
  B.F(-12.6, -HD);
  p.add(BOX, 0, 1.6, 0.05, 0.24, 1.1, 0.08, K.oak);
  p.add(CYL, 0, 1.9, 0.1, 0.34, 0.02, 0.34, K.cream, MATTE, 0, 0, 0, HALF);
  p.add(BOX, 0.03, 1.9, 0.115, 0.12, 0.012, 0.004, K.ink, MATTE, 0, 0, 0, 0, 0.6);
  p.add(CYL, 0, 1.25, 0.1, 0.06, 0.4, 0.06, C("#c9cdd0"), GLASS);
  shelves(B, -13.4, -HD + 0.17, 0, 2.2, 2.2, "bottles", "#3a4250");
  B.F(-10, -6.5); bunting(p, -4.7, 4.7, 3.05, 0, 0.5);
  B.F(-6.4, -8.7);
  p.add(BOX, 0, 0.28, 0, 1.0, 0.56, 0.56, C(navy));
  p.add(BOX, 0, 0.58, 0, 1.04, 0.06, 0.6, K.oak);
  for (const s of [-1, 1]) p.add(BOX, s * 0.3, 0.3, 0.285, 0.12, 0.2, 0.01, K.brass);
  p.block(0, 0, 0.52, 0.3);
  for (let k = 0; k < 4; k++) p.add(TORUS, -0.1, 0.62 + k * 0.05, 0.02, 0.5 - k * 0.06, 0.5 - k * 0.06, 0.8, K.rope, MATTE, 0, 0, 0, HALF);
  rug(B, -10, -0.4, 4.4, 2.6, "#8fa6bf", navy);
  B.put(rocker, -12.4, 0.4, 0.5);
  // The lens: a glass drum girt with prisms, the flame at its heart, a brass rail around it.
  B.F(0, -5.0);
  p.add(CYL, 0, 0, 0, 1.7, 0.12, 1.7, C("#3a4250"), STONE);
  p.add(CYL, 0, 0.12, 0, 1.1, 0.78, 1.1, C(navy));
  p.add(CYL, 0, 0.88, 0, 1.5, 0.08, 1.5, K.brass);
  p.add(CYL, 0, 0.96, 0, 1.18, 1.7, 1.18, C("#e6f2f0"), GLASS);
  p.add(BALL, 0, 1.8, 0, 0.18, 0.24, 0.18, K.warm, GLOW, 0, 1);
  for (let k = 0; k < 9; k++) {
    const y = 1.0 + k * 0.2, d = 1.24 + 0.2 * Math.sin((k / 8) * PI);
    p.add(TORUS, 0, y, 0, d, d, 0.6, k === 4 ? K.brass : C("#cfe6e3"), k === 4 ? MATTE : GLASS, 0, 0, 0, HALF);
  }
  for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8; p.seg(Math.sin(a) * 0.62, 0.96, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 2.68, Math.cos(a) * 0.62, 0.035, K.brass); }
  p.add(CONE, 0, 2.66, 0, 1.4, 0.5, 1.4, K.brass);
  p.add(BALL, 0, 3.2, 0, 0.09, 0.09, 0.09, K.brass);
  p.glow(0, 1.8, 0, 3.4, K.warm, 0.85);
  p.lamp(0, 0, 7, 0.9);
  for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; p.add(CYL, Math.sin(a) * 1.75, 0, Math.cos(a) * 1.75, 0.06, 0.95, 0.06, K.brass); }
  for (let k = 0; k < 24; k++) {
    const a = (k * TAU) / 24, b = ((k + 1) * TAU) / 24;
    p.seg(Math.sin(a) * 1.75, 0.95, Math.cos(a) * 1.75, Math.sin(b) * 1.75, 0.95, Math.cos(b) * 1.75, 0.05, K.brass);
    p.seg(Math.sin(a) * 1.75, 0.5, Math.cos(a) * 1.75, Math.sin(b) * 1.75, 0.5, Math.cos(b) * 1.75, 0.025, K.brass);
  }
  p.solid(0, 0, 1.8);
  B.seat(0, -0.6, -8.3, PI + 0.1);
  // The stair up to the lantern, and the capability table chalked on its board.
  B.F(3.7, -7.9);
  p.add(CYL, 0, 0, 0, 0.16, H, 0.16, K.iron);
  let prev = null;
  for (let k = 0; k < 15; k++) {
    const a = k * 0.42 + 1.4, y = 0.22 + k * 0.23, tx = Math.sin(a) * 0.95, tz = Math.cos(a) * 0.95;
    p.add(BOX, Math.sin(a) * 0.5, y, Math.cos(a) * 0.5, 0.34, 0.05, 1.0, K.iron, MATTE, 0, 0, a);
    p.seg(tx, y, tz, tx, y + 0.85, tz, 0.018, K.iron);
    if (prev) p.seg(prev[0], prev[1], prev[2], tx, y + 0.85, tz, 0.03, K.brass);
    prev = [tx, y + 0.85, tz];
  }
  p.solid(0, 0, 1.0);
  B.F(-3.7, -HD);
  p.add(BOX, 0, 1.75, 0.04, 1.9, 1.5, 0.05, K.oak);
  p.add(BOX, 0, 1.75, 0.07, 1.76, 1.36, 0.01, C("#2e3a34"));
  for (let r = 0; r < 6; r++) p.add(BOX, 0, 2.3 - r * 0.21, 0.078, 1.6, 0.008, 0.004, K.cloth);
  for (const x of [-0.45, 0.05, 0.55]) p.add(BOX, x, 1.75, 0.078, 0.008, 1.2, 0.004, K.cloth);
  for (let r = 0; r < 5; r++) {
    p.add(BOX, -0.66, 2.2 - r * 0.21, 0.08, 0.3, 0.04, 0.004, K.cloth);
    for (let c = 0; c < 3; c++) { const v = R(); p.add(BOX, -0.2 + c * 0.5, 2.2 - r * 0.21, 0.08, 0.08 + v * 0.3, 0.06, 0.004, C(v > 0.7 ? "#9cc25a" : v > 0.35 ? "#f6e08a" : "#efe8d8")); }
  }
  B.put(lectern, -3.2, 1.2, 0.5);
  B.put(bench, 0, 1.8, PI);
  // The cabin: a reading chair by the stove, ten papers and the four worth keeping, the bunk under the window.
  B.put(bookcase, 7.4, -HD + 0.2, 0, 2.6, 2.6, 41);
  stove(B, 13.4, -8.4, 0);
  rug(B, 9.4, -4.4, 4.2, 3.2, "#c9a46a", "#7a2e2e");
  B.put(wingback, 9, -4.8, 0.4, C("#7a2e2e"));
  B.seat(1, 9, -4.8, 0.4, true);
  B.put(table, 10.25, -5.3, 0.4, 0.66, 0.5, K.oak, 0.52);
  for (let k = 0; k < 4; k++) p.add(BOX, 0, 0.575 + k * 0.012, 0, 0.21, 0.01, 0.29, K.paper, MATTE, 0, 0, k * 0.08);
  p.add(BOX, 0, 0.6, 0, 0.022, 0.012, 0.3, K.red); p.add(BOX, 0, 0.6, 0, 0.22, 0.012, 0.022, K.red);
  B.F(10.7, -4.2);
  p.add(CYL, 0, 0, 0, 0.36, 0.38, 0.36, K.wicker);
  for (let k = 0; k < 6; k++) { const a = k * 1.9; p.add(LUMP, Math.sin(a) * (k < 3 ? 0.08 : 0.32), k < 3 ? 0.4 : 0.05, Math.cos(a) * (k < 3 ? 0.08 : 0.3), 0.08, 0.07, 0.08, K.paper, PUFF); }
  p.solid(0, 0, 0.2);
  standard(B, 7.6, -5.8, "#f3e6c8");
  pinned(B, HW, -6.4, -HALF, 1.75, [[-0.9, 0.3, 0.36, 0.48, K.paper, K.ink], [-0.45, 0.3, 0.36, 0.48, K.paper, K.ink], [0, 0.3, 0.36, 0.48, K.paper, K.ink],
    [0.45, 0.3, 0.36, 0.48, K.paper, K.ink], [0.9, 0.3, 0.36, 0.48, K.paper, K.ink], [-0.9, -0.3, 0.36, 0.48, "#f1e3c4", K.ink], [-0.45, -0.3, 0.36, 0.48, K.paper, K.ink],
    [0, -0.3, 0.36, 0.48, "#f1e3c4", K.ink], [0.45, -0.3, 0.36, 0.48, K.paper, K.ink], [0.9, -0.3, 0.36, 0.48, "#f1e3c4", K.ink]]);
  bed(B, 13.8, -1.6, -HALF, navy);
  B.F(12.25, -1.6, HALF);
  p.add(BOX, 0, 0.25, 0, 1.2, 0.5, 0.56, C("#7a2e2e"));
  p.add(BOX, 0, 0.52, 0, 1.24, 0.06, 0.6, K.oak);
  p.block(0, 0, 0.62, 0.3);
  B.put(table, 8.0, 1.6, 0, 1.6, 0.7, K.oak, 0.76);
  p.add(LUMP, 0, 0.82, 0, 0.9, 0.16, 0.22, C(navy));
  p.add(BOX, 0, 0.9, 0, 0.84, 0.03, 0.18, K.plank);
  for (const [x, h] of [[-0.25, 0.62], [0.1, 0.78], [0.38, 0.5]]) {
    p.seg(x, 0.9, 0, x, 0.9 + h, 0, 0.018, K.oak);
    p.add(BOX, x, 0.98 + h * 0.5, 0, 0.012, h * 0.7, 0.3, K.cloth, MATTE, 0.15);
  }
  B.put(chair, 8.0, 2.5, PI);
  // The hall: a life ring, creels, the ship in its bottle, a lantern by the door.
  B.F(-HW, 6.4, HALF);
  p.add(TORUS, 0, 1.75, 0.1, 0.8, 0.8, 1.6, K.red);
  for (let k = 0; k < 4; k++) { const a = (k * TAU) / 4 + PI / 4; p.add(BOX, Math.sin(a) * 0.34, 1.75 + Math.cos(a) * 0.34, 0.1, 0.16, 0.16, 0.15, K.cloth, MATTE, 0, 0, 0, 0, -a); }
  creel(B, -13.4, 8.5, 0.2); creel(B, -12.4, 8.7, -0.3);
  hatstand(B, -4.3, 8.6);
  for (const s of [-1, 1]) B.put(bench, s * 3.4, 8.8, PI);
  vitrine(B, 14.4, 6.4, -HALF, 1.6, ["#2f3b4c", "#e9e0c8", "#b5443a", "#c9a24a", "#8fa6bf"]);
  p.add(BALL, 0, 0.94, 0.05, 0.26, 0.09, 0.09, C("#cfe6e3"), GLASS);
  p.add(CYL, 0.27, 0.94, 0.05, 0.05, 0.1, 0.05, K.oak, MATTE, 0, 0, 0, 0, -HALF);
  p.add(LUMP, 0, 0.9, 0.05, 0.12, 0.025, 0.04, C(navy));
  p.seg(0, 0.91, 0.05, 0, 0.99, 0.05, 0.01, K.oak);
  p.add(BOX, 0, 0.96, 0.05, 0.006, 0.06, 0.1, K.cloth);
  B.F(12.4, 8.7);
  for (let k = 0; k < 5; k++) p.add(TORUS, 0, 0.03 + k * 0.06, 0, 0.7 - k * 0.06, 0.7 - k * 0.06, 0.9, K.rope, MATTE, 0, 0, 0, HALF);
  p.solid(0, 0, 0.36);
  lantern(B, 0, 6.2, 2.4);
  for (const [x, z, y] of [[-5.14, 1, -HALF], [-4.86, 1, HALF], [4.86, 1, -HALF], [5.14, 1, HALF]]) sconce(B, x, z, y);
}

// ---- The painter: a north-lit studio in a fell cottage -------------------------------------------
// One long room under the north windows, cut into bays only by its oak posts: the easel and the casts to the left,
// the light table and the washing line of prints in the middle, the paper sweep and the softboxes to the right.
// The darkroom is a red-lit booth in the corner of the hall.
function painter(B) {
  const { p, R } = B, slate = "#5b6168";
  shell(B, {
    wall: "#f4f0e6", dado: "#8a8f8a", trim: "#4a4f55", papers: ["#ece6d6", "#f4f0e6", "#e6e9e8"], frame: "#f4f1ea", cornice: "#f6f3ec",
    plinth: "#6e7378", step: "#7f858a", parts: [], head: 3.15, sill: 0.8,
    floors: [[-HW, HW, "boards", "#d8cdb8", null, 0.5, -HD, 3.5], [-HW, HW, "flags", "#6e7378", null, 0.7, 3.5, HD]],
    back: { wins: [[-10.6, 2.2], [-4.6, 2.2], [0.6, 2.6], [5.8, 2.2]] }, left: { wins: [[-6.4, 1.4]] }, right: { wins: [[2.4, 1.2]] },
  });
  // Oak posts and a tie beam where the bays would part.
  for (const x of [-5, 5]) {
    B.F(x, -2.4);
    p.add(BOX, 0, H / 2, 0, 0.28, H, 0.28, C("#6b4a32"));
    p.add(BOX, 0, 0.06, 0, 0.42, 0.12, 0.42, K.stone, STONE);
    for (const s of [-1, 1]) p.seg(0, 2.7, 0, 0, 3.4, s * 0.8, 0.14, C("#6b4a32"));
    p.solid(0, 0, 0.22);
    B.F(x, -3);
    p.add(BOX, 0, 3.45, 0, 0.26, 0.26, 2 * HD - 6, C("#6b4a32"));
  }
  // The easel bay: the brand at work on canvas, the swatch wall, casts on the shelf, a draped chaise for the sitter.
  B.put(easel, -10.72, -5.22, 0.6, q => {
    q.add(BOX, 0, 0.42, 0.018, 0.74, 0.4, 0.006, C("#e9dfc6"));
    q.add(BOX, -0.1, 0.36, 0.02, 0.3, 0.3, 0.006, C("#d9822b"));
    q.add(BOX, 0.16, 0.5, 0.021, 0.22, 0.12, 0.006, C("#2f4a3a"));
    q.add(BOX, 0.1, 0.2, 0.021, 0.44, 0.06, 0.006, C("#7a2e2e"));
  });
  B.seat(2, -10.3, -4.6, PI + 0.6);
  B.F(-9.8, -5.6);
  for (let k = 0; k < 26; k++) {
    const a = R() * TAU, r = 0.3 + R() * 1.4;
    p.add(BALL, Math.sin(a) * r, 0.004, Math.cos(a) * r, 0.04 + R() * 0.09, 0.004, 0.04 + R() * 0.07, C(["#d9822b", "#2f4a3a", "#7a2e2e", "#e9c46a", "#3f6e9e"][k % 5]));
  }
  // The taboret: tubes, jars of brushes, a rag.
  B.F(-11.7, -5.9, 0.6);
  p.add(BOX, 0, 0.38, 0, 0.6, 0.76, 0.45, C("#7a2e2e"));
  for (let k = 0; k < 3; k++) p.add(BOX, 0, 0.14 + k * 0.22, 0.228, 0.52, 0.18, 0.01, C("#8a3a35"));
  p.add(BOX, 0, 0.78, 0, 0.64, 0.04, 0.5, K.oak);
  for (let k = 0; k < 7; k++) p.add(CYL, -0.24 + k * 0.08, 0.8, 0.14, 0.04, 0.1, 0.04, C(["#d9822b", "#2f4a3a", "#e9c46a", "#7a2e2e", "#3f6e9e", "#efe6cf", "#1f1d1b"][k]), MATTE, 0, 0, 0, HALF);
  for (const [x, z] of [[-0.18, -0.1], [0.05, -0.12]]) {
    p.add(CYL, x, 0.8, z, 0.12, 0.16, 0.12, C("#cfe6e3"), GLASS);
    for (let j = 0; j < 5; j++) p.seg(x, 0.82, z, x + (j - 2) * 0.03, 1.12 + (j % 2) * 0.05, z + (j % 3 - 1) * 0.02, 0.012, K.oak);
  }
  p.add(LUMP, 0.2, 0.82, -0.08, 0.14, 0.04, 0.1, C("#efe6cf"), WOOL);
  p.block(0, 0, 0.34, 0.26);
  // The swatch wall on the left: the house colours in strips, each pinned with its name.
  B.F(-HW, -2.9, HALF);
  p.add(BOX, 0, 1.75, 0.03, 2.8, 1.5, 0.02, C("#efe9dc"));
  ["#d9822b", "#2f4a3a", "#7a2e2e", "#e9c46a", "#3f6e9e", "#efe6cf", "#1f1d1b"].forEach((c, k) => {
    for (let j = 0; j < 3; j++) p.add(BOX, -1.2 + k * 0.4, 2.2 - j * 0.36, 0.045, 0.32, 0.3, 0.01, wash(c, j * 0.25));
    p.add(BOX, -1.2 + k * 0.4, 1.12, 0.045, 0.24, 0.025, 0.006, K.ink);
  });
  shelves(B, -13.4, -HD + 0.17, 0, 2.6, 1.9, "pots", "#e9e2d6");
  bust(B, -8.4, -8.5, 0.3);
  bust(B, -6.9, -8.7, -0.4);
  B.F(-12.6, -1.4, 0.5);
  p.add(BOX, 0, 0.24, 0, 1.9, 0.48, 0.7, C("#6b4a32"));
  p.add(LUMP, 0, 0.5, 0, 0.94, 0.12, 0.38, C("#3f5a4a"), WOOL);
  p.add(LUMP, -0.75, 0.66, 0, 0.22, 0.3, 0.36, C("#3f5a4a"), WOOL);
  p.add(LUMP, 0.2, 0.58, 0.1, 0.8, 0.08, 0.36, C("#e9c46a"), WOOL, 0.05);
  p.add(BOX, 0.4, 0.25, 0.37, 0.9, 0.42, 0.02, C("#e9c46a"), WOOL, 0.05);
  p.block(0, 0, 1.0, 0.4);
  // Canvases turned to the wall, stacked in the corner.
  B.F(-14.6, 0.6, HALF);
  for (let k = 0; k < 5; k++) p.add(BOX, k * 0.26 - 0.5, 0.5 + k * 0.08, 0.12 + k * 0.03, 0.9 + k * 0.16, 1.0 + k * 0.16, 0.04, k % 2 ? K.cloth : C("#c9b38a"), MATTE, 0, 0, 0, -0.12);
  p.block(0, 0.1, 0.9, 0.25);
  standard(B, -7.4, -4.2, "#f3e6c8");
  // The light table and the prints on it; the line of pegged prints overhead.
  B.put(table, 0, -4, 0, 2.4, 1.2, C("#f4f1e6"), 0.874);
  printsOn(B, -0.22 * 2, 0);
  p.glow(0, 1.0, 0, 1.8, C("#fff8e6"), 0.45);
  B.seat(0, 1.3, -3.2, PI - 0.6);
  pendant(B, 0, -4, 2.6, "#2f3b4c", 5.5);
  B.F(0, -6.9);
  for (const s of [-1, 1]) p.add(CYL, s * 4.6, 0, 0, 0.06, 2.55, 0.06, K.iron);
  p.seg(-4.6, 2.5, 0, 0, 2.32, 0, 0.012, K.rope); p.seg(0, 2.32, 0, 4.6, 2.5, 0, 0.012, K.rope);
  for (let k = 0; k < 11; k++) {
    const x = -4.0 + k * 0.8, y = 2.5 - 0.18 * (1 - (x / 4.6) ** 2), w = 0.42 + (k % 3) * 0.06;
    p.push(x, y - 0.03, 0, 0, HALF + (k % 2 ? 0.05 : -0.05));
    p.add(BOX, 0, 0, w * 0.62, w, 0.004, w * 1.24, K.cream);
    picture(p, 0, 0.003, w * 0.6, w * 0.86, w * 1.0, TONES[(k * 3) % TONES.length], 0.35);
    p.pop();
    p.add(BOX, x, y + 0.02, 0.01, 0.03, 0.08, 0.03, K.oak);
  }
  p.solid(-4.6, 0, 0.1); p.solid(4.6, 0, 0.1);
  planChest(B, -2.3, -HD + 0.47, 0, 2.0, "#6b4a32");
  planChest(B, 3.0, -HD + 0.47, 0, 1.6, "#4a4f55");
  B.put(table, 2.2, 0.6, 0.15, 1.6, 0.8, K.oak, 0.76);
  for (let k = 0; k < 3; k++) p.add(BOX, -0.3 + k * 0.32, 0.81 + k * 0.01, 0, 0.28, 0.02, 0.38, k % 2 ? K.paper : C("#2f3b4c"), MATTE, 0, 0, (k - 1) * 0.2);
  B.put(chair, 2.2, 1.45, PI);
  B.put(chair, -2.4, 1.0, PI - 0.4);
  rug(B, 0, -1.4, 4.0, 2.4, "#e9dfc6", "#4a4f55");
  // The sweep: a paper backdrop rolling down onto the floor, a still life on its plinth, two softboxes and a reflector.
  B.F(10, -HD + 0.25);
  for (const s of [-1, 1]) {
    p.add(CYL, s * 1.85, 0, 0, 0.08, 3.1, 0.08, K.iron);
    p.add(CYL, s * 1.85, 0, 0, 0.5, 0.04, 0.5, K.iron);
  }
  p.add(CYL, -1.8, 3.02, 0.02, 0.22, 3.6, 0.22, C("#c9b9a0"), MATTE, 0, 0, 0, 0, -HALF);
  p.add(BOX, 0, 1.65, 0.12, 3.5, 2.7, 0.02, C("#c9b9a0"));
  for (let k = 0; k < 6; k++) {
    const a = (k / 5) * HALF;
    p.add(BOX, 0, 0.3 - Math.sin(a) * 0.3 + 0.01, 0.12 + (1 - Math.cos(a)) * 0.3, 3.5, 0.1, 0.02, C("#c9b9a0"), MATTE, 0, 0, 0, -a);
  }
  p.add(BOX, 0, 0.012, 1.4, 3.5, 0.02, 2.2, C("#c9b9a0"));
  B.F(10, -7.1);
  p.add(CYL, 0, 0, 0, 0.6, 0.72, 0.6, K.cream);
  p.add(CYL, -0.08, 0.72, 0, 0.18, 0.36, 0.18, C("#3f6e9e"));
  p.add(BALL, 0.13, 0.78, 0.06, 0.07, 0.07, 0.07, C("#d9822b"));
  p.add(BALL, 0.06, 0.77, 0.14, 0.06, 0.06, 0.06, C("#e9c46a"));
  p.add(LUMP, 0, 0.72, 0, 0.3, 0.03, 0.26, C("#efe6cf"), WOOL);
  p.solid(0, 0, 0.36);
  for (const [x, z, yaw] of [[8.3, -6.0, 2.2], [11.8, -6.2, -2.2]]) {
    B.F(x, z, yaw);
    for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3; p.seg(0, 1.0, 0, Math.sin(a) * 0.42, 0, Math.cos(a) * 0.42, 0.025, K.iron); }
    p.add(CYL, 0, 1.0, 0, 0.04, 0.9, 0.04, K.iron);
    p.add(BOX, 0, 1.95, -0.12, 0.6, 0.6, 0.32, C("#1f1d1b"), MATTE, 0, 0, 0, 0.25);
    p.add(BOX, 0, 1.95, 0.05, 0.62, 0.62, 0.02, C("#fffaf0"), GLOW, 0, 0.8, 0, 0.25);
    p.glow(0, 1.95, 0.4, 1.4, C("#fff6e6"), 0.6);
    p.solid(0, 0, 0.3);
  }
  p.lamp(10, -6.6, 6, 0.75);
  B.F(12.4, -4.2, -2.45);
  p.add(CYL, 0, 0, 0, 0.04, 1.0, 0.04, K.iron);
  p.add(CYL, 0, 1.0, 0, 0.9, 0.02, 0.9, C("#d9c26a"), MATTE, 0, 0, 0, HALF - 0.2);
  p.add(TORUS, 0, 1.0, 0.0, 0.92, 0.92, 0.3, K.iron, MATTE, 0, 0, 0, -0.2);
  B.put(tripod, 10, -5.25, PI);
  B.seat(1, 10, -4.5, PI);
  // Flight cases and a cart with the tethered laptop.
  B.F(13.6, -1.8, -0.3);
  p.add(BOX, 0, 0.3, 0, 0.9, 0.6, 0.5, C("#2a2a2e"));
  p.add(BOX, 0.1, 0.82, 0.02, 0.7, 0.44, 0.44, C("#3a3f45"));
  for (const y of [0.3, 0.82]) for (const s of [-1, 1]) p.add(BOX, s * 0.3, y, 0.26, 0.1, 0.06, 0.02, K.steel);
  p.block(0, 0, 0.48, 0.3);
  B.F(8.0, -2.6, 0.5);
  p.add(BOX, 0, 0.5, 0, 0.7, 0.04, 0.5, K.steel);
  p.add(BOX, 0, 0.12, 0, 0.7, 0.04, 0.5, K.steel);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(CYL, sx * 0.32, 0, sz * 0.22, 0.03, 0.92, 0.03, K.steel);
  p.add(BOX, 0, 0.94, 0, 0.76, 0.03, 0.54, K.steel);
  laptop(p, 0, 0.96, 0, 0.2, 1.3);
  p.block(0, 0, 0.38, 0.28);
  shelves(B, 13.3, -HD + 0.17, 0, 2.6, 2.0, "tins", "#2a2a2e");
  sideArt(B, 1, -2.2, 1.9, 1.6, 1.1, 2, "#1f1d1b");
  // The hall: the darkroom in the left corner, aprons on their pegs, a portfolio rack, the woodstove.
  const red = C("#d9372b");
  B.F(-12.4, 6.6);
  for (const [x, z, w, d] of [[0, -2.9, 5.2, 0.12], [2.55, -1.65, 0.12, 2.6], [2.55, 2.05, 0.12, 1.6]]) {
    p.add(BOX, x, 1.3, z, w, 2.6, d, C("#2a2a2e"));
    p.add(BOX, x, 2.64, z, w + 0.06, 0.08, d + 0.06, C("#4a4f55"));
  }
  p.block(0, -2.9, 2.6, 0.08); p.block(2.55, -1.65, 0.08, 1.3); p.block(2.55, 2.05, 0.08, 0.8);
  for (let k = 0; k < 6; k++) p.add(BOX, 2.62, 1.2, -0.3 + k * 0.1, 0.03, 2.2, 0.1, shade(C("#2a2a2e"), 0.9 + (k % 2) * 0.2), WOOL, 0.08);
  p.add(BOX, 2.65, 2.3, -1.65, 0.03, 0.24, 0.5, red, GLOW, 0, 0.9);
  p.add(BOX, -1.0, 0.45, -2.5, 2.6, 0.9, 0.6, C("#3a3f45"));
  for (let k = 0; k < 3; k++) p.add(BOX, -1.8 + k * 0.8, 0.92, -2.5, 0.62, 0.05, 0.46, C(["#e9e0c8", "#c9cdd0", "#dfe2e3"][k]));
  p.seg(-2.4, 2.1, -1.0, 1.8, 2.1, -1.0, 0.01, K.rope);
  for (let k = 0; k < 5; k++) {
    p.add(BOX, -2.0 + k * 0.85, 1.85, -1.0, 0.34, 0.44, 0.01, K.cream);
    p.add(BOX, -2.0 + k * 0.85, 1.85, -0.99, 0.28, 0.34, 0.004, C(["#4a4f55", "#2a2a2e", "#6e7378"][k % 3]));
  }
  p.add(BALL, -1.0, 2.5, 0, 0.12, 0.12, 0.12, red, GLOW, 0, 1);
  p.glow(-0.4, 1.4, -0.6, 2.8, red, 0.85);
  p.block(-1.0, -2.5, 1.3, 0.3);
  B.F(-4.0, HD, PI);
  for (let k = 0; k < 4; k++) {
    p.add(BALL, -0.9 + k * 0.6, 2.0, 0.08, 0.03, 0.03, 0.06, K.brass);
    p.add(LUMP, -0.9 + k * 0.6, 1.5, 0.12, 0.2, 0.46, 0.06, C(["#3f6e9e", "#e9c46a", "#7a2e2e", "#3f5a4a"][k]), WOOL, 0.05);
  }
  B.F(4.4, HD - 0.4, PI);
  p.add(BOX, 0, 0.4, 0, 1.4, 0.8, 0.5, K.oak);
  for (let k = 0; k < 6; k++) p.add(BOX, -0.55 + k * 0.22, 0.95, 0, 0.04, 0.3 + (k % 3) * 0.12, 0.44, C(["#1f1d1b", "#7a2e2e", "#2f3b4c"][k % 3]));
  p.block(0, 0, 0.72, 0.28);
  stove(B, 13.2, 7.6, -HALF + 0.3);
  B.put(rocker, 11.4, 6.2, -0.8);
  for (const s of [-1, 1]) B.put(bench, s * 8.0, 4.4, 0);
}

// The camp: behind the rock-cut door the mesa is hollow. A spring falls out of a cleft at the back and runs the
// width of the cave as a river that holds its own light, under a footbridge and over stepping stones, out under the
// right-hand wall. On the near bank: a majlis on kilims, coffee always on; a date palm somebody planted where the one
// shaft of sun comes down; a falcon's perch. In the left wall, the Memory Keeper's niches, a lamp lit in each for a
// conversation someone remembered. Across the water a pool ringed with crystal, and a wall of glow-worms the
// star-namer has joined into constellations of their own.
function camp(B) {
  const { p, R } = B;
  const sand = C("#c49a78"), dark = C("#2a1c17");
  const ROSE = ["#c98f72", "#b97a5e", "#d8a882", "#a86a52", "#e2bf98", "#c4846a"].map(C);
  const rock = (k, t = 1) => shade(ROSE[((k % ROSE.length) + ROSE.length) % ROSE.length], t);
  const teal = C("#3fc1b2"), pale = C("#c8fbf2"), deep = C("#1c5a58");
  const LAMPS = ["#ffb347", "#ff7a5c", "#5fd0c0", "#f7d26a"].map(C);
  B.F(0, 0);
  // The plinth and the sand floor, scuffed and drifted, with pebbles.
  p.add(BOX, 0, -0.32, 0.4, 2 * HW + 1.1, 0.6, 2 * HD + 1.6, C("#8a5d48"), STONE);
  p.add(BOX, 0, -0.03, 0, 2 * HW, 0.06, 2 * HD, sand);
  for (let k = 0; k < 54; k++) {
    const x = (R() * 2 - 1) * (HW - 0.6), z = (R() * 2 - 1) * (HD - 0.6);
    p.add(LUMP, x, 0, z, 0.8 + R() * 1.7, 0.02, 0.5 + R() * 1.1, shade(sand, 0.9 + R() * 0.16), MATTE, 0, 0, R() * TAU);
  }
  for (let k = 0; k < 110; k++) {
    const x = (R() * 2 - 1) * (HW - 0.5), z = (R() * 2 - 1) * (HD - 0.5), s = 0.04 + R() * 0.09;
    p.add(BALL, x, 0, z, s * 1.3, s * 0.7, s, rock(k, 0.8 + R() * 0.3), STONE, 0, 0, R() * TAU);
  }

  // ---- The walls: rock in courses, rose and ochre, higher at the back, low along the front so the cave is seen into.
  const crag = (ax, az, bx, bz, h0, h1, nx, nz, skip = () => false) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / 0.75));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, h = h0 + (h1 - h0) * t;
      for (let y = 0, j = 0; y < h; j++) {
        const th = 0.45 + R() * 0.4, out = (R() - 0.3) * 0.4, k = j + (R() < 0.25 ? 1 : 0);
        if (!skip(x, y + th / 2, z)) {
          p.add(LUMP, x + nx * out, y + th / 2, z + nz * out, 0.5 + R() * 0.3, th * 0.66, 0.5 + R() * 0.3, rock(k, 0.84 + R() * 0.22), STONE, 0, 0, R() * TAU);
        }
        y += th * 0.85;
      }
    }
  };
  const FALL = -10.6, STARS = [3.7, 13.3], NICHE = [-8.7, -1.3], OUTLET = 1.0;
  crag(-HW - 0.3, -HD - 0.25, HW + 0.3, -HD - 0.25, 4.8, 4.8, 0, 1,
    (x, y) => (Math.abs(x - FALL) < 0.8 && y < 3.7) || (x > STARS[0] && x < STARS[1] && y > 0.85));
  crag(-HW - 0.25, -HD, -HW - 0.25, HD - 0.3, 4.6, 1.0, 1, 0, (x, y, z) => z > NICHE[0] && z < NICHE[1] && y > 0.85 && y < 3.5);
  crag(HW + 0.25, -HD, HW + 0.25, HD - 0.3, 4.6, 1.0, -1, 0, (x, y, z) => Math.abs(z - OUTLET) < 1.25 && y < 1.3);
  for (const s of [-1, 1]) crag(s * HW, HD + 0.3, s * 1.55, HD + 0.3, 0.75, 0.6, 0, -1);
  p.add(BOX, 0, 2.4, -HD - 0.85, 2 * HW + 2.2, 4.8, 0.5, dark, STONE);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    const z0 = -HD + k * (2 * HD / 4), h = 4.6 - k * 0.95;
    p.add(BOX, s * (HW + 0.85), h / 2, z0 + HD / 4, 0.5, h, 2 * HD / 4 + 0.05, dark, STONE);
  }
  p.block(0, -HD - 0.3, HW + 1, 0.75);
  for (const s of [-1, 1]) {
    p.block(s * (HW + 0.3), 0, 0.75, HD + 1);
    p.block(s * (HW + 1.25) / 2, HD + 0.3, (HW - 1.25) / 2, 0.35);
  }
  // Overhangs along the top of the back wall and the far ends of the sides, hung with stalactites that drip.
  for (let x = -14.2; x < 14.5; x += 1.5 + R() * 0.4) {
    const z = -HD + 0.5 + R() * 0.4;
    p.add(LUMP, x, 4.62, z, 0.9 + R() * 0.4, 0.32, 0.75, rock(2, 0.8 + R() * 0.15), STONE, 0, 0, R());
    for (let k = 0, n = 1 + ((R() * 3) | 0); k < n; k++) {
      const sx = x + (R() - 0.5) * 1.2, sz = z + (R() - 0.3) * 0.7, l = 0.4 + R() * 1.2;
      p.add(CONE, sx, 4.4, sz, 0.16 + R() * 0.16, l, 0.16 + R() * 0.16, rock(3, 0.9 + R() * 0.2), STONE, 0, 0, 0, PI);
      if (R() < 0.35) p.add(BALL, sx, 4.4 - l - 0.04, sz, 0.025, 0.04, 0.025, pale, GLOW, 0, 0.8);
    }
  }
  for (const s of [-1, 1]) for (let z = -HD + 0.8; z < -2; z += 1.6 + R() * 0.5) {
    p.add(LUMP, s * (HW - 0.4), 4.0 - (z + HD) * 0.2, z, 0.7, 0.28, 0.85, rock(1, 0.85), STONE);
    p.add(CONE, s * (HW - 0.6 - R() * 0.4), 3.85 - (z + HD) * 0.2, z + (R() - 0.5) * 0.6, 0.2, 0.5 + R() * 0.8, 0.2, rock(4, 0.95), STONE, 0, 0, 0, PI);
  }
  // Stalagmites grown up to meet them, here and there along the walls.
  for (const [x, z, n] of [[-6.8, -8.4, 2], [1.2, -8.6, 3], [14.0, -7.8, 2], [13.8, 7.0, 2], [-13.9, -9.0, 1]]) {
    for (let k = 0; k < n; k++) {
      const ox = (R() - 0.5) * 0.9, oz = (R() - 0.5) * 0.7, l = 0.6 + R() * 1.6;
      p.add(CONE, x + ox, 0, z + oz, 0.3 + R() * 0.25, l, 0.3 + R() * 0.25, rock(k + 2, 0.9 + R() * 0.15), STONE);
    }
    p.solid(x, z, 0.7);
  }

  // ---- The door, cut in rose stone like the treasury outside, with a lantern under the lintel.
  B.F(0, HD + 0.3);
  for (const s of [-1, 1]) {
    p.add(BOX, s * 1.3, 1.3, 0, 0.42, 2.6, 0.5, rock(4, 1.02), STONE);
    p.add(BOX, s * 1.3, 2.66, 0, 0.56, 0.14, 0.6, rock(2, 1.05), STONE);
    p.solid(s * 1.3, 0, 0.26);
  }
  p.add(BOX, 0, 2.86, 0, 3.2, 0.3, 0.58, rock(4, 1.04), STONE);
  p.add(ROOF, 0, 3.01, 0, 2.2, 0.42, 0.5, rock(4, 1.0), STONE);
  p.add(BOX, 0, -0.09, 0.6, 3.0, 0.18, 1.1, rock(4, 0.95), STONE);
  brassLantern(p, 0, 2.7, -0.1, 0.9, LAMPS[0], 0.1);
  B.F(0, 0);

  // ---- The river: a ribbon of discs along a smooth line, its bed dark and wet, its water lit from below.
  const RIV = [[-10.6, -8.6], [-9.7, -6.4], [-6.8, -4.7], [-2.6, -4.6], [1.6, -3.6], [5.2, -1.7], [8.6, -0.5], [11.8, 0.5], [15.7, OUTLET]];
  const pts = [];
  for (let i = 0; i < RIV.length - 1; i++) {
    const a = RIV[Math.max(i - 1, 0)], b = RIV[i], c = RIV[i + 1], d = RIV[Math.min(i + 2, RIV.length - 1)];
    const n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.3);
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      const f = (u, v, w, q) => 0.5 * (2 * v + (w - u) * t + (2 * u - 5 * v + 4 * w - q) * t2 + (3 * v - u - 3 * w + q) * t3);
      pts.push([f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1])]);
    }
  }
  pts.push(RIV[RIV.length - 1]);
  const tan = i => {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const nearest = x => pts.reduce((m, q, i) => (Math.abs(q[0] - x) < Math.abs(pts[m][0] - x) ? i : m), 0);
  const bi = nearest(-4.6), si = nearest(8.6), boat = nearest(1.4);
  pts.forEach(([x, z], i) => {
    const w = 1.0 + 0.25 * Math.sin(i * 0.37) + (i < 6 ? 0.3 : 0);
    p.add(CYL, x, -0.03, z, 2 * w + 0.5, 0.035, 2 * w + 0.5, C("#8f7558"), MATTE);
    p.add(CYL, x, -0.03, z, 2 * w, 0.042, 2 * w, mixc(deep, teal, 0.55 + 0.25 * Math.sin(i * 0.21)), GLOW, 0, 0.42);
    const [tx, tz] = tan(i);
    if (i % 2 === 0) for (const s of [-1, 1]) {
      const o = w + 0.2 + R() * 0.25;
      p.add(LUMP, x - tz * s * o, 0, z + tx * s * o, 0.18 + R() * 0.2, 0.08 + R() * 0.1, 0.16 + R() * 0.18, rock(i + s, 0.7 + R() * 0.2), STONE, 0, 0, R() * TAU);
    }
    // Ribbons of current, brighter, drawn out along the flow.
    if (R() < 0.7) {
      const o = (R() - 0.5) * w * 1.3, l = 0.3 + R() * 0.7;
      p.add(BOX, x - tz * o, 0.014, z + tx * o, 0.04 + R() * 0.04, 0.01, l, pale, GLOW, 0, 0.55 + R() * 0.3, Math.atan2(tx, tz));
    }
    if (i % 7 === 3) p.glow(x, 0.25, z, 2.2, teal, 0.32);
    // Banks are kept, except where the bridge and the stones cross.
    const r = Math.min(w - 0.1, Math.hypot(x - pts[bi][0], z - pts[bi][1]) - 0.95, Math.hypot(x - pts[si][0], z - pts[si][1]) - 0.95);
    if (i % 2 === 0 && r > 0.25 && x < HW - 0.2) p.solid(x, z, r);
  });
  // The spring: a cleft at the back of the cave, the water coming down it in a lit sheet onto a round pool.
  p.add(BOX, FALL, 1.85, -HD - 0.2, 1.7, 3.7, 0.4, C("#1d1411"), STONE);
  p.add(BOX, FALL, 1.8, -HD + 0.12, 0.85, 3.6, 0.06, mixc(teal, pale, 0.45), GLOW, 0, 0.5);
  for (let k = 0; k < 9; k++) p.add(BOX, FALL - 0.36 + k * 0.09, 1.8 + (R() - 0.5) * 0.6, -HD + 0.16, 0.025, 2.4 + R() * 1.0, 0.02, pale, GLOW, 0, 0.8);
  p.add(CYL, -10.4, -0.03, -8.1, 3.2, 0.045, 2.8, mixc(deep, teal, 0.5), GLOW, 0, 0.42);
  for (let k = 0; k < 7; k++) p.add(BALL, FALL + (R() - 0.5) * 1.0, 0.06, -HD + 0.35 + R() * 0.5, 0.18 + R() * 0.12, 0.08, 0.14, pale, GLOW, 0.05, 0.5);
  p.glow(FALL, 1.6, -HD + 0.4, 2.6, teal, 0.5);
  p.glow(FALL, 0.3, -HD + 0.7, 1.8, pale, 0.45);
  p.solid(-10.4, -8.1, 1.45);
  // Maidenhair ferns in the spray.
  for (let k = 0; k < 9; k++) {
    const x = FALL + (k % 2 ? 1 : -1) * (1.0 + R() * 0.8), y = 0.4 + R() * 2.6;
    p.add(LUMP, x, y, -HD + 0.55, 0.22 + R() * 0.12, 0.12, 0.2, C(R() < 0.5 ? "#5f8a4a" : "#7aa05a"), LEAF, 0.2);
  }

  // ---- The footbridge: planks on two logs, rope rails on posts, a lantern at either end.
  {
    const [x, z] = pts[bi], [tx, tz] = tan(bi);
    p.push(x, 0, z, Math.atan2(-tz, tx));
    for (const s of [-1, 1]) p.seg(s * 0.48, 0.0, -1.6, s * 0.48, 0.0, 1.6, 0.16, K.wood);
    for (let k = 0; k < 12; k++) p.add(BOX, 0, 0.06, -1.43 + k * 0.26, 1.3, 0.05, 0.22, shade(K.plank, 0.85 + R() * 0.25));
    for (const e of [-1, 1]) for (const s of [-1, 1]) {
      p.add(CYL, s * 0.68, 0, e * 1.5, 0.09, e > 0 && s > 0 ? 2.1 : 0.95, 0.09, K.oak);
      p.solid(s * 0.68, e * 1.5, 0.12);
    }
    for (const s of [-1, 1]) {
      p.seg(s * 0.68, 0.9, -1.5, s * 0.68, 0.78, 0, 0.03, K.rope);
      p.seg(s * 0.68, 0.78, 0, s * 0.68, 0.9, 1.5, 0.03, K.rope);
      for (let k = -2; k <= 2; k++) p.solid(s * 0.74, k * 0.6, 0.1);
    }
    p.seg(0.68, 2.05, 1.5, 0.68, 2.05, 1.1, 0.04, K.oak);
    brassLantern(p, 0.68, 2.03, 1.12, 0.9, LAMPS[2]);
    p.pop();
  }
  // ---- The stepping stones, flat and pale, a stride apart.
  {
    const [x, z] = pts[si], [tx, tz] = tan(si);
    for (let k = 0; k < 4; k++) {
      const o = -1.05 + k * 0.7, j = (R() - 0.5) * 0.2;
      p.add(CYL, x - tz * o + tx * j, -0.03, z + tx * o + tz * j, 0.62 + R() * 0.12, 0.1, 0.56 + R() * 0.1, rock(4, 1.05 + R() * 0.1), STONE);
    }
  }
  // ---- A reed boat moored mid-stream, its prow and stern curled up, a lantern on a crook and a passenger's cushion.
  {
    const [x, z] = pts[boat], [tx, tz] = tan(boat);
    p.push(x, 0, z, Math.atan2(tx, tz));
    const reed = C("#c9a86a");
    for (let k = -8; k <= 8; k++) {
      const s = k / 8, a = Math.abs(s);
      p.add(LUMP, 0, 0.12 + 0.5 * a ** 4, s * 1.45, 0.42 * (1 - 0.65 * a * a), 0.13, 0.2, shade(reed, 0.9 + (k % 2) * 0.08), MATTE, 0.04);
    }
    for (const e of [-1, 1]) p.seg(0, 0.55, e * 1.4, 0, 0.88, e * 1.62, 0.12, reed, MATTE, 0.04);
    for (let k = -3; k <= 3; k++) {
      const a = Math.abs(k * 0.38 / 1.45);
      p.add(TORUS, 0, 0.13, k * 0.38, 0.92 * (1 - 0.65 * a * a), 0.34, 0.12, C("#8a6a3a"), MATTE, 0.04);
    }
    cushion(p, 0, -0.2, 0, 0.3, 0.28);
    kilim(p, 0, 0.35, 0, 0.5, 0.7, 0.6, 0.25);
    p.seg(0, 0.2, -1.1, 0.1, 1.5, -1.3, 0.04, K.oak);
    p.seg(0.1, 1.5, -1.3, 0.1, 1.5, -1.0, 0.03, K.oak);
    brassLantern(p, 0.1, 1.48, -1.0, 0.7, LAMPS[3], 0.15);
    p.pop();
    p.seg(x - tz * 1.0, 0.1, z + tx * 1.0, x - tz * 1.9, 0.3, z + tx * 1.9, 0.025, K.rope);
    p.add(CYL, x - tz * 1.95, 0, z + tx * 1.95, 0.12, 0.45, 0.12, K.oak);
  }

  // ---- The near bank, left: the majlis. Two kilims on the sand, cushions round three sides, bolsters on the wall,
  // a brass tray of coffee and dates, lanterns on tall stands.
  const mx = -9.6, mz = 3.7;
  kilim(p, mx, mz, 0, 5.0, 3.4, 0.15, 0.01);
  kilim(p, mx + 0.6, mz + 0.3, 0.05, 2.6, 1.8, 0.62, 0.05);
  for (let k = 0; k < 7; k++) cushion(p, mx - 2.2 + k * 0.72, mz - 1.5, 0, (k * 0.37) % 1, 0.12);
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) cushion(p, mx + s * 2.3, mz - 0.6 + k * 0.7, HALF, (k * 0.53 + (s > 0 ? 0.4 : 0)) % 1, 0.12);
  for (let k = 0; k < 3; k++) p.add(LUMP, mx - 1.8 + k * 1.8, 0.3, mz - 1.95, 0.85, 0.24, 0.24, shade(ROSE[k], 0.6), WOOL);
  p.add(CYL, mx + 0.2, 0, mz + 0.3, 0.5, 0.26, 0.5, K.oak);
  p.add(CYL, mx + 0.2, 0.26, mz + 0.3, 1.05, 0.04, 1.05, K.brass, STONE);
  dallah(p, mx + 0.45, 0.3, mz + 0.2, 0.6, 0.9);
  for (let k = 0; k < 5; k++) {
    const a = k * 1.25 + 0.4;
    p.add(CYL, mx + 0.2 + Math.sin(a) * 0.34, 0.3, mz + 0.3 + Math.cos(a) * 0.34, 0.07, 0.06, 0.07, K.cream, STONE);
  }
  p.add(BALL, mx - 0.05, 0.33, mz + 0.42, 0.16, 0.06, 0.16, C("#7a4a2a"));
  for (let k = 0; k < 9; k++) p.add(BALL, mx - 0.05 + (R() - 0.5) * 0.2, 0.37, mz + 0.42 + (R() - 0.5) * 0.2, 0.035, 0.025, 0.05, C("#5a2e1a"), MATTE, 0, 0, R() * TAU);
  p.solid(mx + 0.2, mz + 0.3, 0.55);
  for (const [x, z, c] of [[mx - 2.9, mz - 1.9, 0], [mx + 2.8, mz + 1.6, 1]]) {
    p.add(CYL, x, 0, z, 0.06, 2.3, 0.06, K.iron);
    p.add(CYL, x, 0, z, 0.36, 0.05, 0.36, K.iron);
    p.seg(x, 2.25, z, x + 0.38, 2.3, z, 0.03, K.iron);
    brassLantern(p, x + 0.38, 2.28, z, 1.1, LAMPS[c]);
    p.solid(x, z, 0.14);
  }
  // A carved chest against the wall, studded with brass.
  B.F(-HW + 1.2, 6.6, HALF);
  p.add(BOX, 0, 0.36, 0, 1.4, 0.72, 0.7, C("#6b3a24"));
  p.add(BOX, 0, 0.74, 0, 1.46, 0.06, 0.76, C("#5a2e1a"));
  for (let k = 0; k < 7; k++) for (const y of [0.18, 0.56]) p.add(BALL, -0.6 + k * 0.2, y, 0.36, 0.025, 0.025, 0.02, K.brass, STONE);
  p.block(0, 0, 0.72, 0.38);
  B.F(0, 0);

  // ---- The Memory Keeper's niches: a smooth face cut into the left wall, rows of little arched recesses, a clay lamp
  // burning in most of them.
  B.F(-HW + 0.15, (NICHE[0] + NICHE[1]) / 2, HALF);
  const nw = NICHE[1] - NICHE[0];
  p.add(BOX, 0, 2.15, -0.1, nw + 0.2, 2.7, 0.3, rock(4, 1.02), STONE);
  p.add(BOX, 0, 3.55, 0.02, nw + 0.5, 0.18, 0.4, rock(2, 1.05), STONE);
  p.add(BOX, 0, 0.82, 0.02, nw + 0.5, 0.12, 0.36, rock(2, 1.0), STONE);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 11; c++) {
    const x = -nw / 2 + 0.45 + c * ((nw - 0.9) / 10), y = 1.2 + r * 0.6;
    p.add(BOX, x, y, 0.06, 0.36, 0.42, 0.02, C("#3a241c"));
    p.add(CYL, x, y + 0.21, 0.06, 0.36, 0.02, 0.02, C("#3a241c"), MATTE, 0, 0, 0, HALF);
    p.add(BOX, x, y - 0.23, 0.1, 0.44, 0.04, 0.1, rock(1, 1.0), STONE);
    if (R() < 0.72) {
      p.add(BALL, x, y - 0.17, 0.11, 0.07, 0.03, 0.045, C("#b86a44"));
      const flame = LAMPS[R() < 0.8 ? 0 : 3];
      p.add(BALL, x + 0.03, y - 0.1, 0.11, 0.016, 0.04, 0.016, flame, GLOW, 0, 1);
      if (R() < 0.4) p.glow(x + 0.03, y - 0.1, 0.16, 0.42, flame, 0.5);
    }
  }
  B.F(0, 0);
  // Clay jars gathered under them, and more by the door.
  const jar = (x, z, s, c) => {
    p.add(BALL, x, 0.3 * s, z, 0.24 * s, 0.3 * s, 0.24 * s, C(c), STONE);
    p.add(CYL, x, 0.52 * s, z, 0.18 * s, 0.14 * s, 0.18 * s, C(c), STONE);
    p.add(TORUS, x, 0.66 * s, z, 0.22 * s, 0.22 * s, 0.22 * s, shade(C(c), 0.85), STONE, 0, 0, 0, HALF);
  };
  for (const [x, z, s, c] of [[-13.9, -0.6, 1.2, "#b86a44"], [-13.4, -0.1, 0.9, "#c98a5a"], [-14.0, 0.5, 1.0, "#a85a3a"], [-13.6, 8.4, 1.1, "#c98a5a"], [-12.9, 8.7, 0.8, "#b86a44"], [13.5, 8.6, 1.0, "#a85a3a"]]) {
    jar(x, z, s, c);
    p.solid(x, z, 0.3 * s);
  }

  // ---- The shaft of sun: a pale disc on the sand, motes turning in the column above it, and the date palm somebody
  // planted in the only place the light comes down.
  const sx = 2.6, sz = 2.6;
  p.add(CYL, sx, -0.01, sz, 2.6, 0.02, 2.3, C("#f8e6bd"), GLOW, 0, 0.22);
  for (let k = 0; k < 11; k++) p.glow(sx + k * 0.1, 0.3 + k * 0.48, sz - k * 0.14, 1.9 + k * 0.08, C("#fff1cf"), 0.13);
  for (let k = 0; k < 26; k++) {
    const h = 0.3 + R() * 4.6;
    p.add(BALL, sx + h * 0.2 + (R() - 0.5) * 1.2, h, sz - h * 0.28 + (R() - 0.5) * 1.0, 0.018, 0.018, 0.018, C("#fff6dc"), GLOW, 0.5, 1);
  }
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    p.add(LUMP, sx + Math.sin(a) * 0.62, 0.02, sz + Math.cos(a) * 0.62, 0.15, 0.08, 0.12, rock(k, 1.0), STONE, 0, 0, a);
  }
  p.seg(sx, 0, sz, sx + 0.06, 1.05, sz + 0.02, 0.13, C("#8a6a48"));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.3, l = 0.55 + (k % 3) * 0.12;
    const ex = sx + 0.06 + Math.sin(a) * l, ez = sz + 0.02 + Math.cos(a) * l;
    p.seg(sx + 0.06, 1.05, sz + 0.02, (sx + 0.06 + ex) / 2, 1.32, (sz + 0.02 + ez) / 2, 0.08, C("#6f9a4a"), LEAF, 0.35);
    p.seg((sx + 0.06 + ex) / 2, 1.32, (sz + 0.02 + ez) / 2, ex, 1.08, ez, 0.06, C("#7aa85a"), LEAF, 0.35);
  }
  p.solid(sx, sz, 0.75);
  B.F(sx + 0.9, sz + 0.5, -0.6);
  p.add(BALL, 0, 0.12, 0, 0.12, 0.12, 0.12, K.brass, STONE);
  p.seg(0, 0.14, 0.1, 0, 0.26, 0.24, 0.03, K.brass, STONE);
  B.F(0, 0);
  // A path of flags from the door to the bridge.
  for (const [x, z] of [[0, 8.4], [-0.4, 7.4], [-0.9, 6.4], [-1.5, 5.4], [-2.1, 4.4], [-2.7, 3.4], [-3.2, 2.4], [-3.6, 1.4], [-4.0, 0.3], [-4.3, -0.8], [-4.5, -1.9]]) {
    p.add(CYL, x + (R() - 0.5) * 0.2, -0.025, z, 0.7 + R() * 0.15, 0.04, 0.58 + R() * 0.12, rock(4, 1.0 + R() * 0.1), STONE);
  }

  // ---- The near bank, right: the falconer's corner. A padded perch with a hooded falcon, a water dish, the glove on a
  // stool, a saddle blanket over a rail.
  {
    const fx = 12.0, fz = 5.6;
    p.add(CYL, fx, 0, fz, 0.08, 1.15, 0.08, K.oak);
    p.add(CYL, fx, 0, fz, 0.5, 0.06, 0.5, K.oak);
    p.seg(fx - 0.4, 1.17, fz, fx + 0.4, 1.17, fz, 0.1, C("#7a2e2e"), WOOL);
    p.add(BALL, fx, 1.38, fz, 0.15, 0.2, 0.13, C("#8a6a4a"), WOOL);
    p.add(BALL, fx, 1.36, fz + 0.04, 0.11, 0.16, 0.1, C("#e9dcc0"), WOOL);
    p.add(BALL, fx, 1.6, fz + 0.02, 0.085, 0.08, 0.09, C("#7a2e2e"));
    p.add(CONE, fx, 1.66, fz + 0.02, 0.04, 0.1, 0.04, K.gold);
    p.add(BOX, fx, 1.25, fz - 0.16, 0.12, 0.04, 0.26, C("#6a4a32"), MATTE, 0, 0, 0, 0.6);
    p.solid(fx, fz, 0.3);
    p.add(CYL, fx + 0.7, 0, fz + 0.5, 0.5, 0.08, 0.5, K.brass, STONE);
    p.add(CYL, fx + 0.7, 0.02, fz + 0.5, 0.42, 0.07, 0.42, teal, GLOW, 0, 0.3);
    p.add(CYL, fx - 1.3, 0, fz + 1.4, 0.5, 0.5, 0.5, K.oak);
    p.add(BOX, fx - 1.3, 0.54, fz + 1.4, 0.2, 0.1, 0.3, C("#8a5a3a"), WOOL);
    p.solid(fx - 1.3, fz + 1.4, 0.3);
    for (const s of [-1, 1]) p.add(CYL, fx + 1.4 + s * 0.7, 0, fz - 1.6, 0.07, 1.0, 0.07, K.oak);
    p.seg(fx + 0.7, 1.0, fz - 1.6, fx + 2.1, 1.0, fz - 1.6, 0.07, K.oak);
    p.add(BOX, fx + 1.4, 0.78, fz - 1.6, 1.2, 0.5, 0.04, C("#a8322d"), WOOL, 0.05);
    p.block(fx + 1.4, fz - 1.6, 0.8, 0.15);
    kilim(p, fx - 0.9, fz - 0.6, 0.3, 1.6, 2.2, 0.8, 0.01);
  }

  // ---- Across the water, right: the crystal pool, still and deep, ringed in quartz that keeps the river's light.
  {
    const cx = 12.4, cz = -4.4;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU;
      p.add(LUMP, cx + Math.sin(a) * 1.75, 0.04, cz + Math.cos(a) * 1.55, 0.42, 0.16, 0.3, rock(k, 0.85 + R() * 0.15), STONE, 0, 0, a);
    }
    p.add(CYL, cx, -0.03, cz, 3.2, 0.045, 2.8, C("#5ec8d8"), GLOW, 0, 0.5);
    p.add(CYL, cx + 0.1, -0.02, cz - 0.1, 1.6, 0.045, 1.4, C("#2a7fb8"), GLOW, 0, 0.5);
    const QZ = ["#b8f0ff", "#d7b8ff", "#9ff5df", "#e8f6ff"].map(C);
    for (let g = 0; g < 7; g++) {
      const a = (g / 7) * TAU + 0.4, gx = cx + Math.sin(a) * 2.0, gz = cz + Math.cos(a) * 1.8;
      for (let k = 0, n = 3 + ((R() * 3) | 0); k < n; k++) {
        const c = QZ[(g + k) % QZ.length];
        p.add(CONE, gx + (R() - 0.5) * 0.4, 0, gz + (R() - 0.5) * 0.4, 0.12 + R() * 0.1, 0.45 + R() * 1.0, 0.12 + R() * 0.1, c, GLOW, 0, 0.55, R() * TAU, (R() - 0.5) * 0.7, (R() - 0.5) * 0.7);
      }
      p.glow(gx, 0.5, gz, 1.3, QZ[g % QZ.length], 0.45);
    }
    p.solid(cx, cz, 2.0);
  }

  // ---- The star wall: a dark face of the back wall alive with glow-worms, the brightest joined in gold thread into
  // the constellations the star-namer has given them.
  {
    const x0 = STARS[0] + 0.1, x1 = STARS[1] - 0.1, zf = -HD + 0.36;
    p.add(BOX, (x0 + x1) / 2, 2.85, zf - 0.2, x1 - x0 + 0.3, 4.1, 0.3, C("#1a1d2b"), STONE);
    for (let k = 0; k < 170; k++) {
      const y = 1.0 + Math.sqrt(R()) * 3.7, x = x0 + 0.1 + R() * (x1 - x0 - 0.2), s = 0.014 + R() * 0.024;
      p.add(BALL, x, y, zf, s, s, s * 0.5, R() < 0.8 ? C("#bff3ff") : C("#d8fff2"), GLOW, 0, 1);
    }
    const FIGURES = [
      [[4.6, 3.6], [5.2, 4.1], [5.9, 3.9], [6.4, 4.4], [6.1, 3.2]],
      [[7.4, 2.4], [7.9, 3.0], [8.6, 2.8], [8.9, 3.5], [8.3, 4.0], [7.7, 3.6]],
      [[9.8, 4.3], [10.4, 3.8], [11.0, 4.1], [11.5, 3.5], [12.2, 3.7]],
      [[10.2, 2.0], [10.9, 2.5], [11.6, 2.1], [11.2, 1.5]],
    ];
    for (const fig of FIGURES) {
      fig.forEach(([x, y], k) => {
        p.add(BALL, x, y, zf + 0.01, 0.05, 0.05, 0.03, C("#fff4c8"), GLOW, 0, 1);
        p.glow(x, y, zf + 0.06, 0.5, C("#fff1b8"), 0.6);
        if (k) {
          const [ax, ay] = fig[k - 1], l = Math.hypot(x - ax, y - ay);
          p.add(BOX, (x + ax) / 2, (y + ay) / 2, zf + 0.005, 0.012, l, 0.01, C("#f3d27a"), GLOW, 0, 0.6, 0, 0, -Math.atan2(x - ax, y - ay));
        }
      });
    }
    // The star-namer's place: a kilim facing the wall, charts weighted with stones, an astrolabe on a stand.
    kilim(p, 6.8, -6.4, 0.05, 2.0, 1.5, 0.45, 0.01);
    cushion(p, 6.5, -6.6, 0.2, 0.7, 0.1);
    for (let k = 0; k < 3; k++) {
      p.add(BOX, 5.4 + k * 0.5, 0.03, -7.1 + (k % 2) * 0.25, 0.44, 0.01, 0.34, K.paper, MATTE, 0, 0, (k - 1) * 0.3);
      for (let j = 0; j < 5; j++) p.add(BALL, 5.3 + k * 0.5 + R() * 0.25, 0.04, -7.15 + (k % 2) * 0.25 + R() * 0.2, 0.012, 0.004, 0.012, K.ink);
      p.add(BALL, 5.55 + k * 0.5, 0.05, -6.95 + (k % 2) * 0.25, 0.05, 0.04, 0.05, rock(k, 0.8), STONE);
    }
    p.add(CYL, 8.3, 0, -7.2, 0.05, 0.95, 0.05, K.brass, STONE);
    p.add(CYL, 8.3, 0, -7.2, 0.3, 0.04, 0.3, K.brass, STONE);
    p.add(TORUS, 8.3, 1.18, -7.2, 0.46, 0.46, 0.46, K.brass, STONE);
    p.add(TORUS, 8.3, 1.18, -7.2, 0.4, 0.4, 0.4, K.gold, STONE, 0, 0, 0.6);
    p.add(BOX, 8.3, 1.18, -7.2, 0.4, 0.02, 0.02, K.gold, STONE, 0, 0, 0, 0, 0.4);
    p.solid(8.3, -7.2, 0.2);
  }

  // Where the light pools: the majlis, the shaft, the spring, the bridge, the crystal pool, the falcon, the stars.
  p.lamp(mx, mz, 6, 0.85);
  p.lamp(sx, sz, 5, 0.7);
  p.lamp(FALL, -7.4, 5, 0.6);
  p.lamp(pts[bi][0], pts[bi][1], 4.5, 0.55);
  p.lamp(12.4, -4.4, 5, 0.7);
  p.lamp(11.4, 5.2, 4.5, 0.55);
  p.lamp(8.2, -6.4, 4.5, 0.5);
  // The Memory Keeper pours at the tray, the falconer stands by the perch, the star-namer looks up at the wall.
  B.seat(0, mx + 0.15, mz - 0.55, 0.15);
  B.seat(1, 11.0, 4.5, 0.55);
  B.seat(2, 7.0, -5.8, PI + 0.2);
}
