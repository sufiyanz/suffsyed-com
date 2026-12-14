// The living glen: agents at work, beasts that graze and wander, boats and bikes to borrow, chimney smoke.
import { MESH, MAT } from "./render.js";
import { field, rng, WATER_Y, LANE, vCentre, hCentre, vSlope, hSlope, crossing, vOpen, hOpen } from "./land.js";
import {
  person, bike, sheep, cow, pony, duck, collie, fox, hare, deer, heron, camel, fennec, oryx, kettleCar, mossBus, boat, puff, lantern, millWheel, lookOf,
  stationLayout, walkStride, cairnStack, PLAYER, BIKES, C, K,
} from "./models.js";
import { makeScene, soukGust } from "./fete.js";
import "./circuit.js";

const PI = Math.PI, TAU = PI * 2, HALF = PI / 2;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (a, b, k) => a + (b - a) * Math.min(k, 1);
const seedOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const WARM = C("#ffcf7a"), TRIPOD = C("#3a3530"), CAMERA = C("#2b2a2e"), LENS = C("#8fb3c9"), EASEL = C("#a77b4f"), CANVAS = C("#f4ecd8");
const WASHES = ["#7fa89a", "#e2b33c", "#d97aa0", "#3f6e9e", "#c8553d", "#a9c27a"].map(C);
const GRAVEL = C("#e8e1d2"), GROOVE = C("#cfc6b3"), ROCK = C("#8d8a83");
// The ground beside someone, unless it's lower than where they are (a bank), when their own height will do.
const besideY = (env, x, z, y) => Math.max(env.ground(x, z), y - 0.25);
export const WIND = [1, -0.3];

// Walking pace and fleeing pace (m/s), the ground a walking stride covers (m), body radius, how far each beast wanders,
// whether it shies from people, and the soft shadow it stands in (half width, half length, darkness).
const BEAST = {
  sheep: { pace: 0.55, flee: 1.8, step: 0.57, r: 0.5, reach: 4.5, shy: true, draw: sheep, foot: [0.36, 0.56, 0.62] },
  cow: { pace: 0.42, flee: 1.0, step: 0.84, r: 0.85, reach: 4, shy: true, draw: cow, foot: [0.6, 1.1, 0.66] },
  pony: { pace: 0.75, flee: 1.7, step: 1.14, r: 0.75, reach: 4.5, draw: pony, foot: [0.5, 1.0, 0.62] },
  // The wild ones keep no field and no pen: they range about where they were first seen, and keep their distance.
  fox: { pace: 0.9, flee: 3.2, step: 0.62, r: 0.3, reach: 9, shy: true, wild: true, wary: 6, draw: fox, foot: [0.2, 0.45, 0.5] },
  hare: { pace: 0.8, flee: 4.5, step: 0.8, r: 0.25, reach: 6, shy: true, wild: true, wary: 5, draw: hare, foot: [0.16, 0.3, 0.5] },
  deer: { pace: 0.7, flee: 3.5, step: 1.2, r: 0.6, reach: 8, shy: true, wild: true, wary: 9, draw: deer, foot: [0.4, 0.9, 0.55] },
  // Out on the Sands: camels in their saddle-cloths, unhurried and unbothered, and the shy ones of the dunes.
  camel: { pace: 0.5, flee: 1.4, step: 1.3, r: 0.9, reach: 4.5, draw: camel, foot: [0.6, 1.2, 0.6] },
  fennec: { pace: 0.9, flee: 4, step: 0.45, r: 0.2, reach: 8, shy: true, wild: true, wary: 5, draw: fennec, foot: [0.14, 0.3, 0.5] },
  oryx: { pace: 0.7, flee: 3.5, step: 1.2, r: 0.6, reach: 9, shy: true, wild: true, wary: 9, draw: oryx, foot: [0.4, 0.9, 0.55] },
};
// A stride lengthens as a beast breaks into a run.
const strideOf = (B, run) => B.step * (1 + 0.6 * run);
export const strideFor = (k, run = 0) => strideOf(BEAST[k], run);
// The lie of the land under something facing `yaw`: its rise per metre to the local right (gx) and ahead (gz).
export function slopeAt(ground, x, z, yaw, out, e = 0.6) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  out.gz = clamp((ground(x + s * e, z + c * e) - ground(x - s * e, z - c * e)) / (2 * e), -0.6, 0.6);
  out.gx = clamp((ground(x + c * e, z - s * e) - ground(x - c * e, z + s * e)) / (2 * e), -0.6, 0.6);
  return out;
}
const LIE = { gx: 0, gz: 0 };
// Settle a beast onto the ground where it stands; `k` eases the slope in rather than snapping to it.
function settle(m, env, k = 1) {
  m.y = env.ground(m.x, m.z);
  slopeAt(env.ground, m.x, m.z, m.yaw, LIE);
  m.gx = ease(m.gx ?? LIE.gx, LIE.gx, k); m.gz = ease(m.gz ?? LIE.gz, LIE.gz, k);
}
// What the visitor can borrow, and how close they must be.
export const RIDES = { bike: 1.7, pony: 1.9, boat: 3.4 };

// Where a point sits relative to something facing `yaw`.
export const local = (o, lx, lz) => [o.x + Math.cos(o.yaw) * lx + Math.sin(o.yaw) * lz, o.z - Math.sin(o.yaw) * lx + Math.cos(o.yaw) * lz];

function grazeable(m, x, z, env) {
  if (m.pen) return Math.hypot(x - m.pen[0], z - m.pen[1]) < m.pen[2] - 1 && !env.blocked(x, z, BEAST[m.k].r);
  const g = env.at(x, z), B = BEAST[m.k];
  if (B.wild) return g.lane > 2 && g.W > 1.5 && g.yard < 0.01 && g.sea > 20 && Math.hypot(x - m.home[0], z - m.home[1]) < 14 && !env.blocked(x, z, B.r);
  return g.lane > 2.6 && g.W > 2.2 && g.yard < 0.01 && Math.hypot(x - m.home[0], z - m.home[1]) < 8 && field(x, z).id === m.field && !env.blocked(x, z, BEAST[m.k].r);
}

// Ducks paddle a loop as wide as their water allows.
function paddle(m, env) {
  const [hx, hz] = m.home;
  let r = 0;
  for (const want of [2.4, 1.8, 1.3, 0.9, 0.6]) {
    let ok = true;
    for (let k = 0; k < 8 && ok; k++) {
      const a = (k / 8) * TAU;
      ok = env.at(hx + Math.cos(a) * (want + 0.5), hz + Math.sin(a) * (want + 0.5)).W < -0.35;
    }
    if (ok) { r = want; break; }
  }
  m.r = r * (0.65 + 0.35 * m.v); m.dir = m.v < 0.5 ? 1 : -1;
  m.ang = Math.atan2(m.z - hz, m.x - hx); m.w = (0.2 + 0.12 * m.v) / Math.max(m.r, 0.6);
}
// Boats drift in to the shore and lie along it.
function moor(m, env) {
  const W = (x, z) => env.at(x, z).W;
  let gx = 0, gz = 1;
  for (let k = 0; k < 30; k++) {
    const a = W(m.x + 1, m.z) - W(m.x - 1, m.z), b = W(m.x, m.z + 1) - W(m.x, m.z - 1), l = Math.hypot(a, b);
    if (l > 1e-4) { gx = a / l; gz = b / l; }
    if (W(m.x, m.z) > -1.7 || l <= 1e-4) break;
    m.x += gx * 0.4; m.z += gz * 0.4;
  }
  m.yaw = Math.atan2(gx, gz) + (m.v < 0.5 ? HALF : -HALF);
}

function wake(m, env) {
  const R = (m.R = rng(seedOf(m.id)));
  m.v ??= R();
  m.y = env.ground(m.x, m.z);
  if (BEAST[m.k]) {
    Object.assign(m, { state: "graze", timer: 1 + R() * 9, walk: 0, spd: 0, run: 0, graze: R() < 0.7 ? 1 : 0, gait: R() * TAU, tx: m.x, tz: m.z });
    m.home ??= [m.x, m.z];
    m.field ??= field(m.x, m.z).id;
    settle(m, env);
  } else if (m.k === "duck") paddle(m, env);
  else if (m.k === "heron") {
    // It stands in the shallows facing out over the deeper water, and waits.
    const W = (x, z) => env.at(x, z).W, gx = W(m.x + 1, m.z) - W(m.x - 1, m.z), gz = W(m.x, m.z + 1) - W(m.x, m.z - 1);
    if (gx || gz) m.yaw = Math.atan2(-gx, -gz);
    m.y = Math.max(m.y, WATER_Y - 0.3);
    Object.assign(m, { strike: 0, stab: -1, timer: 3 + R() * 10 });
  } else if (m.k === "boat" && !m.fixed) moor(m, env);
  else if (m.k === "bike") { m.col ??= BIKES[(seedOf(m.id) >>> 5) % BIKES.length]; m.basket ??= R() < 0.4; }
  return m;
}

// Each agent keeps their own spot in the yard; the estate's collie and the curio shop's bike belong to whoever's slot they name.
function agentAt(data, st, env) {
  const L = stationLayout(st), slot = data.slot ?? 0, spot = L.agents?.[slot] ?? (slot === 0 ? L.agent : null);
  if (!spot) return null;
  const look = lookOf(data), [x, z, yaw, seated = false] = spot, mine = o => o && (o[3] ?? 0) === slot;
  const a = { id: data.id, data, st, L, look, x, z, yaw, seated: !!seated, y: env.ground(x, z), pose: look.work, attend: 0, attendYaw: 0, near: Infinity };
  a.head = a.seated ? 1.55 : 2.05;
  if (mine(L.dog)) a.dog = { x: L.dog[0], z: L.dog[1], yaw: L.dog[2], y: env.ground(L.dog[0], L.dog[1]), sit: false, look: 0 };
  if (mine(L.bike)) {
    const [bx, bz, byaw, , col, basket] = L.bike;
    a.bike = { x: bx, z: bz, yaw: byaw, y: env.ground(bx, bz), col: typeof col === "string" ? C(col) : col ?? BIKES[seedOf(data.id) % BIKES.length], basket: basket ?? true };
  }
  return a;
}

// A beast grazes, looks up, wanders a few steps within its field, and the shy ones move off from a visitor who comes too close.
function roam(m, dt, t, P, env) {
  const B = BEAST[m.k], R = m.R;
  m.timer -= dt;
  if (P && B.shy) {
    const dx = m.x - P.x, dz = m.z - P.z, d = Math.hypot(dx, dz);
    // The wild ones start at a walker's approach from further off, and further still from a runner or a rider.
    const near = B.wary ? B.wary * (P.mode === "walk" ? 0.7 + 0.5 * (P.run ?? 0) : 1.3) : P.mode === "walk" ? 2.3 : 3.6;
    if (d < near && (m.state !== "flee" || m.timer < 1.5)) {
      const away = Math.atan2(dx, dz);
      for (let k = 0; k < 7; k++) {
        const a = away + (R() - 0.5) * (0.5 + k * 0.4), s = B.wild ? 5 + R() * 4 : 2.5 + R() * 2.5, x = m.x + Math.sin(a) * s, z = m.z + Math.cos(a) * s;
        if (grazeable(m, x, z, env)) { m.tx = x; m.tz = z; m.state = "flee"; m.timer = 4; break; }
      }
    }
  }
  if (m.state === "graze" && m.timer <= 0) {
    m.timer = 3 + R() * 7;
    if (R() < 0.75) for (let k = 0; k < 6; k++) {
      const a = R() * TAU, s = 1 + R() * B.reach, x = m.x + Math.sin(a) * s, z = m.z + Math.cos(a) * s;
      if (grazeable(m, x, z, env)) { m.tx = x; m.tz = z; m.state = "walk"; m.timer = 14; break; }
    }
  }
  // Speed eases up and down rather than switching: a beast leans into a walk, bolts when it flees, and slows to a stop
  // just as it reaches where it was going.
  let want = 0;
  if (m.state !== "graze") {
    const dx = m.tx - m.x, dz = m.tz - m.z, d = Math.hypot(dx, dz);
    if (d < 0.2 || m.timer <= 0) { m.state = "graze"; m.timer = 3 + R() * 9; }
    else {
      const turn = wrap(Math.atan2(dx, dz) - m.yaw), pace = m.state === "flee" ? B.flee : B.pace;
      m.yaw += clamp(turn, -2.6 * dt, 2.6 * dt);
      want = Math.min(pace * clamp(1 - Math.abs(turn) / 1.8, 0.2, 1), Math.sqrt(2 * 1.2 * Math.max(d - 0.12, 0)));
    }
  }
  const flee = m.state === "flee", acc = flee ? 3 : 1.2;
  m.spd += clamp(want - m.spd, -1.6 * acc * dt, acc * dt);
  m.run = ease(m.run, flee ? 1 : 0, dt * (flee ? 4 : 1.5));
  if (m.spd > 1e-3) {
    const go = m.spd * dt, x = m.x + Math.sin(m.yaw) * go, z = m.z + Math.cos(m.yaw) * go;
    if (env.blocked(x, z, B.r * 0.6)) m.spd = 0;
    else {
      m.x = x; m.z = z;
      // Feet stay planted: the legs cycle once for every stride's worth of ground covered.
      m.gait += (go * TAU) / strideOf(B, m.run);
      settle(m, env, dt * 6);
    }
  } else m.spd = Math.max(m.spd, 0);
  m.walk = clamp(m.spd / (0.35 * B.pace), 0, 1);
  const moving = m.state !== "graze" || m.walk > 0.05;
  const lookUp = Math.sin(t * 0.21 + m.v * 17) > 0.55 || (P && Math.hypot(m.x - P.x, m.z - P.z) < (B.wary ? B.wary * 1.6 : 6));
  m.graze = ease(m.graze, moving || lookUp ? (m.k === "sheep" ? 0 : 0.15) : 1, dt * 1.6);
}
// Herd mates keep a polite distance, and stay on the ground when they shuffle apart.
function jostle(herd, env) {
  for (let i = 0; i < herd.length; i++) for (let j = i + 1; j < herd.length; j++) {
    const a = herd[i], b = herd[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = BEAST[a.k].r + BEAST[b.k].r;
    if (d > 1e-4 && d < min) {
      const k = (min - d) / d / 2;
      a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
      settle(a, env, 0.3); settle(b, env, 0.3);
    }
  }
}
function swim(m, dt) {
  if (!m.r) return;
  m.ang += m.dir * m.w * dt;
  const [hx, hz] = m.home, wob = 1 + 0.12 * Math.sin(m.ang * 3 + m.v * 9);
  const x = hx + Math.cos(m.ang) * m.r * wob, z = hz + Math.sin(m.ang) * m.r * wob;
  if (Math.hypot(x - m.x, z - m.z) > 1e-5) m.yaw = Math.atan2(x - m.x, z - m.z);
  m.x = x; m.z = z;
}
// A heron waits a long while, then stabs: quick down, slow back up.
function stalk(m, dt) {
  if (m.stab < 0) { m.timer -= dt; if (m.timer <= 0) m.stab = 0; return; }
  m.stab += dt / 1.1;
  const u = Math.min(m.stab, 1);
  m.strike = u < 0.2 ? Math.sin((u / 0.2) * HALF) : 0.5 + 0.5 * Math.cos(((u - 0.2) / 0.8) * PI);
  if (m.stab >= 1) Object.assign(m, { stab: -1, strike: 0, timer: 8 + m.R() * 10 });
}

// The agents who keep no house: what each is at by day, what they sit down to after dark, and how high their head is.
const AFTER_DARK = {
  kite: "sit", bubbles: "sit", net: "sit", camera: "sit", paint: "sit", read: "sitread",
  falcon: "sit", rake: "sit", cairn: "sit", juggle: "sit", skim: "sit", birds: "stargaze",
};
const SEATED = new Set(["sit", "fish", "sitread", "music", "tea", "knit", "cairn"]);
// Who goes down to the water's edge (BANK), and who is as happy on a bank as anywhere (BANK_OK).
const BANK = new Set(["fish", "skim"]), BANK_OK = new Set(["sit", "read", "music", "paint", "knit", "tea", "camera", "birds"]);
const STROLL = new Set(["net", "bubbles"]);
// Now and then one of them puts down what they're doing and wanders a few steps, never far from where they started.
function stroll(a, dt, P, env, dark) {
  const w = a.wander, R = w.R, near = a.near < 4.5;
  if (a.pose === "dance" && w.state === "stay") {
    // Turning slowly round on the spot, and round to face whoever has stopped to watch.
    if (near) a.yaw += clamp(wrap(Math.atan2(P.x - a.x, P.z - a.z) - a.yaw), -1.5 * dt, 1.5 * dt);
    else a.yaw += a.spin * dt;
    a.attendYaw = 0;
  }
  if (w.state === "stay") {
    w.timer -= dt;
    if (w.timer <= 0 && !near && !dark && STROLL.has(a.pose)) {
      w.timer = 20 + R() * 20;
      if (R() < 0.45) for (let k = 0; k < 6; k++) {
        const ang = R() * TAU, s = 2 + R() * 4, x = a.x + Math.sin(ang) * s, z = a.z + Math.cos(ang) * s;
        if (Math.hypot(x - w.home[0], z - w.home[1]) > 6) continue;
        const g = env.at(x, z);
        if (g.lane > 2 && g.W > 1.5 && g.yard < 0.01 && !env.blocked(x, z, 0.4)) { w.tx = x; w.tz = z; w.state = "go"; break; }
      }
    }
  }
  let want = 0;
  if (w.state === "go") {
    const dx = w.tx - a.x, dz = w.tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.15) w.state = "stay";
    else if (!near) {
      const turn = wrap(Math.atan2(dx, dz) - a.yaw);
      a.yaw += clamp(turn, -2.2 * dt, 2.2 * dt);
      want = Math.min(0.85 * clamp(1 - Math.abs(turn) / 1.6, 0.15, 1), Math.sqrt(2 * 0.8 * Math.max(d - 0.1, 0)));
    }
  }
  w.spd += clamp(want - w.spd, -1.6 * dt, dt);
  if (w.spd > 1e-3) {
    const go = w.spd * dt, x = a.x + Math.sin(a.yaw) * go, z = a.z + Math.cos(a.yaw) * go;
    if (env.blocked(x, z, 0.3)) { w.spd = 0; w.state = "stay"; }
    else { a.x = x; a.z = z; a.y = env.ground(x, z); w.gait += (go * TAU) / (walkStride(0) * Math.max(w.amp, 0.3)); }
  } else w.spd = 0;
  w.amp = ease(w.amp, clamp(w.spd / 0.5, 0, 1), dt * 5);
}

// Traffic on the lanes: kettles on wheels and the moss bus, keeping to the left and taking whichever way they fancy
// at each crossroads. A lane is followed by its centreline: `u` runs along z for a north-south lane, x for an east-west.
const CARS = { kettle: { top: 4.2, wheel: 0.3, r: 0.75, ends: 0.6, draw: kettleCar }, bus: { top: 3.2, wheel: 0.42, r: 0.95, ends: 1.3, draw: mossBus } };
const KEEP = 0.35, CAR_MAX = 2;
function onLane(c) {
  let tx, tz;
  if (c.dir === "v") { c.rx = vCentre(c.a, c.u); c.rz = c.u; tx = vSlope(c.a, c.u); tz = 1; }
  else { c.rx = c.u; c.rz = hCentre(c.a, c.u); tx = 1; tz = hSlope(c.a, c.u); }
  const l = Math.hypot(tx, tz);
  c.k1 = 1 / l; c.tx = (tx * c.sgn) / l; c.tz = (tz * c.sgn) / l;
  c.px = c.rx - c.tz * KEEP; c.pz = c.rz + c.tx * KEEP;
  return c;
}
// Where the stretch the car is on begins and ends, in the direction it's going.
function stretch(c) {
  const a = c.dir === "v" ? crossing(c.a, c.seg)[1] : crossing(c.seg, c.a)[0];
  const b = c.dir === "v" ? crossing(c.a, c.seg + 1)[1] : crossing(c.seg + 1, c.a)[0];
  return c.sgn > 0 ? [a, b] : [b, a];
}
// At the crossroads: straight on as often as not, otherwise any open way but back, unless back is all there is.
function turnAt(c, R) {
  const end = c.sgn > 0 ? 1 : 0, [ci, cj] = c.dir === "v" ? [c.a, c.seg + end] : [c.seg + end, c.a];
  const ways = [];
  if (vOpen(ci, cj)) ways.push(["v", ci, cj, 1]);
  if (vOpen(ci, cj - 1)) ways.push(["v", ci, cj - 1, -1]);
  if (hOpen(ci, cj)) ways.push(["h", cj, ci, 1]);
  if (hOpen(ci - 1, cj)) ways.push(["h", cj, ci - 1, -1]);
  const on = ways.filter(o => !(o[0] === c.dir && o[1] === c.a && o[2] === c.seg));
  const ahead = on.find(o => o[0] === c.dir && o[3] === c.sgn);
  const o = ahead && R() < 0.5 ? ahead : on.length ? on[Math.floor(R() * on.length)] : [c.dir, c.a, c.seg, -c.sgn];
  [c.dir, c.a, c.seg, c.sgn] = o;
  const at = crossing(ci, cj);
  c.u = c.dir === "v" ? at[1] : at[0];
}
const DRIVERS = ["#c8553d", "#3f6e9e", "#e2b33c", "#4c7a4a", "#7a5a8a", "#d97aa0"];

// Agents look up from their work when someone comes by; the estate's collie sits up to say hello. One who's just been
// met raises a hand.
function attend(a, dt, P, t) {
  a.wave = ease(a.wave ?? 0, a.waveT != null && t - a.waveT < 2.5 ? 1 : 0, dt * 4);
  a.near = P ? Math.hypot(P.x - a.x, P.z - a.z) : Infinity;
  if (a.near < 5.5) a.attendYaw = clamp(wrap(Math.atan2(P.x - a.x, P.z - a.z) - a.yaw), -1.1, 1.1);
  a.attend = ease(a.attend, a.near < 5.5 ? 1 : 0, dt * 3);
  const g = a.dog;
  if (g && P) {
    const d = Math.hypot(P.x - g.x, P.z - g.z);
    g.sit = d < (g.sit ? 6 : 4.5);
    g.look = clamp(wrap(Math.atan2(P.x - g.x, P.z - g.z) - g.yaw), -1, 1);
  }
}

function smoke(p, c, t) {
  const seed = (((c[0] * 0.731 + c[2] * 0.317) % 1) + 1) % 1;
  for (let k = 0; k < 5; k++) {
    const u = (t * 0.16 + k / 5 + seed) % 1, drift = u * u * 1.8 + u * 0.4;
    const s = (0.16 + 0.42 * u) * (1 - Math.max(0, (u - 0.7) / 0.3) ** 2) * Math.min(1, u * 8);
    puff(p, c[0] + WIND[0] * drift, c[1] + 0.1 + u * 3, c[2] + WIND[1] * drift, s);
  }
}

// Fine overlapping washes curl away from the hot end of the grill, thinning as they rise.
function wisps(p, source, t) {
  p.frame(...source);
  const gust = soukGust(t, 1.55);
  for (let i = 0; i < 2; i++) for (let k = 1; k < 48; k++) {
    const u = k / 48, a = u * 11 - t * 1.3 + i * 3.4;
    const drift = u * (0.22 + (1.08 + gust * 2.1) * u) + (0.04 + 0.22 * u) * Math.sin(a) - i * 0.34;
    const ink = Math.sin(PI * u) * (0.084 + 0.03 * Math.cos(1.7 * a)) * (1 + gust * 0.7);
    p.glow(WIND[0] * drift, u * (2.6 - i * 0.56 - gust * 0.8 * u), WIND[1] * drift, 0.1 + 0.17 * u, K.smoke, ink);
  }
}

// The lighthouse slows as it passes the mooring. The cap and the water read this same sweep.
const BEAM = C("#fff1c4");
function sweep(p, b, t, night, detailTime, mooring, beacon) {
  p.frame(b[0], b[1], b[2], 0, 1, 0);
  let angle = t * 0.45, reach = 0;
  if (detailTime != null) {
    const dx = mooring[0] - b[0], dz = mooring[1] - b[2], phase = detailTime * 0.45;
    angle = Math.atan2(dx, dz) + phase - 0.37 * Math.sin(2 * phase);
    reach = Math.hypot(dx, dz);
    beacon.set([b[0], b[2], Math.sin(angle), Math.cos(angle)]);
  }
  for (const a0 of [0, PI]) {
    const a = angle + a0, sx = Math.sin(a), sz = Math.cos(a);
    const alignment = reach ? ((mooring[0] - b[0]) * sx + (mooring[1] - b[2]) * sz) / reach : 0;
    const dip = clamp((alignment - 0.35) / 0.5, 0, 1);
    if (reach) {
      for (let i = 0; i < 30; i++) {
        const u = i / 29, d = 1 + ease(22, reach + 0.4, dip) * u;
        const y = ease(-d * 0.035, (WATER_Y - b[1]) * u, dip);
        p.glow(sx * d, y, sz * d, 0.94 + 1.9 * u, BEAM, night * (0.16 - 0.15 * u));
      }
    } else for (let i = 1; i < 15; i++) {
      const d = i * 1.6;
      p.glow(sx * d, -d * 0.035, sz * d, 0.6 + 0.12 * d, BEAM, 0.5 * night * (1 - i / 15));
    }
  }
  p.glow(0, 0, 0, 2.6, BEAM, 0.7 * night);
}

// Everything that moves. The world owns the visitor; this owns everyone else, and draws them all.
export class Life {
  // env: { ground(x, z), at(x, z) -> { h, W, lane, yard, sea }, blocked(x, z, r), folk: [agents with no house],
  //       others() -> [{ x, z }] (the couriers, whom the traffic waits for), gatherings: { souk, picnic } (fete.js) }
  constructor(roster, env) {
    this.roster = roster; this.env = env;
    this.chunks = new Map(); this.loose = []; this.moved = new Set(); this.agents = [];
    this.hand = [0, 0, 0];
    this.beacon = new Float32Array(4);
    this.coals = new Float32Array(4);
    this.inside = null;
    this.out = new Set(); this.night = 0;
    this.out.add(env.grep.id);
    this.cars = []; this.carT = 1; this.carN = 0; this.cam = [0, 0]; this.R = rng(7041);
    // Scenes that go about the whole glen rather than staying in one chunk (the Sunday Club), and the lamps they carry.
    this.roam = []; this.lamps = [];
  }
  addScene(sc) {
    sc.life = this; this.roam.push(sc);
    for (const a of sc.agents) this.out.add(a.id);
    (this.inside ? this.inside.keep : this.agents).push(...sc.agents);
  }
  // Through a door: the glen's folk wait where they are, and this house's own are found at their places inside.
  // seats[slot] = { x, z, yaw, seated, dog: [x, z, yaw], bike: [x, z, yaw] }.
  goIn(st, seats, y) {
    if (!this.inside) this.inside = { keep: this.agents };
    const list = [];
    for (const data of this.roster) {
      if (data.station !== st.id) continue;
      const a = agentAt(data, st, this.env), s = a && seats[data.slot ?? 0];
      if (!a || !s) continue;
      Object.assign(a, { x: s.x, z: s.z, yaw: s.yaw, seated: !!s.seated, y });
      a.head = a.seated ? 1.55 : 2.05;
      if (a.dog && s.dog) Object.assign(a.dog, { x: s.dog[0], z: s.dog[1], yaw: s.dog[2], y });
      else delete a.dog;
      if (a.bike && s.bike) Object.assign(a.bike, { x: s.bike[0], z: s.bike[1], yaw: s.bike[2], y });
      else delete a.bike;
      list.push(a);
    }
    this.agents = list;
  }
  comeOut() {
    if (!this.inside) return;
    this.agents = this.inside.keep;
    this.inside = null;
  }
  addChunk(s) {
    if (this.chunks.has(s.key)) return;
    const movers = [], herds = new Map(), agents = [];
    for (const src of s.movers) {
      if (src.k === "wanderer") { const a = this.wanderer(src); if (a) agents.push(a); continue; }
      if (this.moved.has(src.id)) continue;
      const m = wake({ ...src }, this.env);
      movers.push(m);
      if (BEAST[m.k]) { const k = m.home.join(); if (!herds.has(k)) herds.set(k, []); herds.get(k).push(m); }
    }
    for (const st of s.stations) for (const data of this.roster) {
      const a = data.station === st.id && agentAt(data, st, this.env);
      if (a) agents.push(a);
      if (a?.id === "model-release-tracker") agents.push(this.env.grep);
    }
    // The gatherings the chunk laid out: a souk, a picnic. Their people are only ever at one of them at a time.
    const scenes = [];
    for (const g of s.gathers ?? []) {
      const sc = makeScene(g, this.env, this.out);
      if (!sc) continue;
      for (const a of sc.agents) this.out.add(a.id);
      agents.push(...sc.agents);
      if (sc.rider) {
        Object.assign(sc.rider, { scene: true, pilot: true, busy: true, near: Infinity, attend: 0, attendYaw: 0 });
        this.out.add(sc.rider.id);
        agents.push(sc.rider);
      }
      scenes.push(sc);
    }
    (this.inside ? this.inside.keep : this.agents).push(...agents);
    this.chunks.set(s.key, { movers, herds: [...herds.values()].filter(h => h.length > 1), agents, scenes, smoke: s.smoke, wheels: s.wheels ? s.wheels.slice() : [], sweeps: s.sweeps ? s.sweeps.map(b => b.slice()) : [] });
  }
  dropChunk(key) {
    const c = this.chunks.get(key);
    if (!c) return;
    if (c.agents.length) {
      for (const a of c.agents) if (a.wander || (a.scene && a !== this.env.grep)) this.out.delete(a.id);
      const out = list => list.filter(a => !c.agents.includes(a));
      if (this.inside) this.inside.keep = out(this.inside.keep); else this.agents = out(this.agents);
    }
    this.chunks.delete(key);
  }
  // Someone with no house, out at their pastime on the spot a chunk left for one: a bank for whoever fishes, open
  // grass for anyone else. Each is only in one place at a time.
  // Each part of the land has its own folk (the glen's and the sands'), and each spot its own one of them: who is where is
  // laid out over the chunks so that neighbours differ, and whoever is out on one spot is skipped for the next.
  pool(sand, bank) {
    const P = (this.pools ??= new Map()), key = `${sand ? "s" : "g"}${bank ? "b" : "o"}`;
    if (P.has(key)) return P.get(key);
    const folk = this.env.folk ?? [], fits = d => {
      if (d.id === "ping") return bank;
      if (d.id === "hotfix") return !bank;
      const work = d.style?.work ?? "sit";
      return bank ? BANK.has(work) || BANK_OK.has(work) : !BANK.has(work);
    };
    const here = folk.filter(d => (d.haunt === "sands") === sand), list = here.filter(fits);
    const pick = list.length ? list : folk.filter(fits).length ? folk.filter(fits) : folk;
    const out = pick.slice().sort((a, b) => seedOf(a.id) - seedOf(b.id));
    P.set(key, out);
    return out;
  }
  wanderer(src) {
    const env = this.env, folk = this.pool(!!src.sand, !!src.bank), n = folk.length, s = seedOf(src.id);
    const ci = Math.floor(src.x / 32), cj = Math.floor(src.z / 32), w = Math.max(1, Math.floor(Math.sqrt(n)));
    const preview = env.preview && !this.out.has(env.preview) ? folk.findIndex(d => d.id === env.preview) : -1;
    const start = preview >= 0 ? preview : (((ci + w * cj) % n) + n) % n;
    for (let k = 0; k < n; k++) {
      const data = folk[(start + k) % n];
      if (this.out.has(data.id)) continue;
      this.out.add(data.id);
      const work = data.id === "ping" ? "sit" : data.style.work;
      const R = rng(s ^ seedOf(data.id)), look = lookOf(data), pose = work === "read" ? "sitread" : work;
      const a = { id: data.id, data, look, x: src.x, z: src.z, yaw: src.yaw, pose, attend: 0, attendYaw: 0, near: Infinity, wanders: true };
      if (src.bank && !BANK.has(pose) && data.id !== "ping") {
        // Sat by the water, looking out over it.
        const W = (x, z) => env.at(x, z).W, gx = W(a.x + 0.5, a.z) - W(a.x - 0.5, a.z), gz = W(a.x, a.z + 0.5) - W(a.x, a.z - 0.5);
        if (Math.hypot(gx, gz) > 1e-4) a.yaw = Math.atan2(-gx, -gz);
      } else if (BANK.has(pose) || data.id === "ping") {
        // Down to the water's edge, facing out over it.
        const W = (x, z) => env.at(x, z).W;
        for (let i = 0; i < 12; i++) {
          const gx = W(a.x + 0.5, a.z) - W(a.x - 0.5, a.z), gz = W(a.x, a.z + 0.5) - W(a.x, a.z - 0.5), l = Math.hypot(gx, gz);
          if (l < 1e-4) break;
          a.yaw = Math.atan2(-gx, -gz);
          if (W(a.x, a.z) < 0.8) break;
          a.x -= (gx / l) * 0.2; a.z -= (gz / l) * 0.2;
        }
      } else if (pose === "kite") a.yaw = Math.atan2(WIND[0], WIND[1]);
      a.y = env.ground(a.x, a.z);
      a.dip = WATER_Y - a.y;
      a.wander = { R, home: [a.x, a.z], tx: a.x, tz: a.z, state: "stay", timer: 5 + R() * 25, spd: 0, amp: 0, gait: R() * TAU };
      a.yaw0 = a.yaw;
      a.spin = (0.45 + 0.25 * R()) * (R() < 0.5 ? -1 : 1);
      this.shape(a, pose);
      return a;
    }
    return null;
  }
  shape(a, pose) {
    a.seated = SEATED.has(pose);
    a.head = a.seated ? 1.45 : pose === "stargaze" ? 0.75 : 2.05;
  }
  // What one of the houseless agents is doing just now.
  doing(a) {
    if (a.wander.amp > 0.03) return "walk";
    return this.night > 0.5 ? AFTER_DARK[a.pose] ?? a.pose : a.pose;
  }
  *each() {
    if (this.inside) return;
    for (const c of this.chunks.values()) yield* c.movers;
    yield* this.loose;
  }
  // The nearest thing the visitor could borrow.
  rideNear(x, z) {
    let best = null, bd = Infinity;
    for (const m of this.each()) {
      const reach = RIDES[m.k], d = reach && Math.hypot(m.x - x, m.z - z);
      if (reach && d < reach && d < bd) { bd = d; best = m; }
    }
    return best;
  }
  take(m) {
    this.moved.add(m.id);
    for (const c of this.chunks.values()) {
      const i = c.movers.indexOf(m);
      if (i < 0) continue;
      c.movers.splice(i, 1);
      for (const h of c.herds) { const j = h.indexOf(m); if (j >= 0) h.splice(j, 1); }
    }
    const i = this.loose.indexOf(m);
    if (i >= 0) this.loose.splice(i, 1);
    return m;
  }
  leave(m, x, z, yaw) {
    Object.assign(m, { x, z, yaw, y: this.env.ground(x, z) });
    if (BEAST[m.k]) {
      Object.assign(m, { home: [x, z], field: field(x, z).id, state: "graze", timer: 2 + m.R() * 4, walk: 0, spd: 0, run: 0, tx: x, tz: z });
      settle(m, this.env);
    }
    this.loose.push(m);
  }
  // Bodies the visitor bumps into, as [x, z, r].
  bodies(x, z, reach, out = []) {
    out.length = 0;
    const add = (bx, bz, r) => { if (Math.abs(bx - x) < reach && Math.abs(bz - z) < reach) out.push([bx, bz, r]); };
    for (const m of this.each()) if (BEAST[m.k]) add(m.x, m.z, BEAST[m.k].r * 0.8); else if (m.k === "bike") add(m.x, m.z, 0.35); else if (m.k === "heron") add(m.x, m.z, 0.3);
    if (!this.inside) for (const c of this.cars) {
      const e = CARS[c.k].ends, sx = Math.sin(c.yaw) * e, sz = Math.cos(c.yaw) * e;
      add(c.x + sx, c.z + sz, CARS[c.k].r); add(c.x - sx, c.z - sz, CARS[c.k].r);
    }
    for (const a of this.agents) {
      if (!a.pilot && !a.sharing) add(a.x, a.z, a.seated ? 0.5 : 0.38);
      if (a.dog) add(a.dog.x, a.dog.z, 0.35);
      if (a.bike) add(a.bike.x, a.bike.z, 0.4);
    }
    if (!this.inside) for (const c of this.chunks.values()) for (const sc of c.scenes) sc.bodies?.(add);
    if (!this.inside) for (const sc of this.roam) sc.bodies?.(add);
    return out;
  }
  step(dt, t, P) {
    if (dt > 0 && !this.inside) {
      for (const c of this.chunks.values()) {
        for (const m of c.movers) if (BEAST[m.k]) roam(m, dt, t, P, this.env); else if (m.k === "duck") swim(m, dt); else if (m.k === "heron") stalk(m, dt);
        for (const h of c.herds) jostle(h, this.env);
      }
      for (const m of this.loose) if (BEAST[m.k]) roam(m, dt, t, P, this.env);
      for (const a of this.agents) if (a.wander && !a.sharing) stroll(a, dt, P, this.env, this.night > 0.5);
      for (const c of this.chunks.values()) for (const sc of c.scenes) sc.step(dt, t, P);
      for (const sc of this.roam) sc.step(dt, t, P);
      if (P) this.traffic(dt, P);
    }
    for (const a of this.agents) attend(a, Math.max(dt, 1 / 60), P, t);
  }
  seen(x, z) {
    const [cx, cz] = this.cam;
    return Math.abs(x - cx) < 48 && z - cz > -48 && z - cz < 30;
  }
  // What's being said near the visitor, nearest first: [{ id, key, x, y, z, text, u }].
  says(P, out = []) {
    out.length = 0;
    if (this.inside || !P) return out;
    for (const c of this.chunks.values()) for (const sc of c.scenes) if (Math.hypot(sc.g.x - P.x, sc.g.z - P.z) < 18 + sc.g.r) sc.says(out);
    for (const sc of this.roam) sc.says(out);
    for (const s of out) s.d = Math.hypot(s.x - P.x, s.z - P.z);
    const near = out.filter(s => s.d < 18).sort((a, b) => a.d - b.d).slice(0, 3);
    out.length = 0; out.push(...near);
    return out;
  }
  // Keep a car or two about the lanes near the visitor: they come in out of sight and go again once well behind.
  traffic(dt, P) {
    const R = this.R;
    this.cars = this.cars.filter(c => Math.hypot(c.x - P.x, c.z - P.z) < 110 || this.seen(c.x, c.z));
    if ((this.carT -= dt) <= 0) {
      this.carT = 3;
      for (let k = 0; k < 4 && this.cars.length < CAR_MAX; k++) this.spawn(P, R);
    }
    for (const c of this.cars) this.drive(c, dt, P);
  }
  spawn(P, R) {
    const dir = R() < 0.5 ? "v" : "h", a = Math.round((dir === "v" ? P.x : P.z) / LANE) + Math.floor(R() * 3) - 1;
    const u = (dir === "v" ? P.z : P.x) + (R() * 2 - 1) * 90, at = s => (dir === "v" ? crossing(a, s)[1] : crossing(s, a)[0]);
    let s = Math.floor(u / LANE);
    if (u < at(s)) s--; else if (u >= at(s + 1)) s++;
    if (!(dir === "v" ? vOpen(a, s) : hOpen(s, a))) return;
    const c = onLane({ dir, a, seg: s, sgn: R() < 0.5 ? 1 : -1, u });
    const d = Math.hypot(c.px - P.x, c.pz - P.z), env = this.env;
    if (d < 45 || d > 90 || this.seen(c.px, c.pz) || env.at(c.px, c.pz).sea < 8 || env.ground(c.px, c.pz) < WATER_Y) return;
    if (this.cars.some(o => Math.hypot(o.x - c.px, o.z - c.pz) < 14)) return;
    const k = R() < 0.4 ? "bus" : "kettle", folk = env.folk ?? [], who = folk.length ? folk[Math.floor(R() * folk.length)] : null;
    const driver = who && !this.out.has(who.id) ? lookOf(who) : lookOf({ id: `driver-${this.carN}`, look: { jumper: DRIVERS[this.carN % DRIVERS.length], hat: "#4a4a52" }, style: { hat: "cap" } });
    Object.assign(c, { k, id: `car-${this.carN++}`, v: R(), spd: CARS[k].top * 0.7, x: c.px, z: c.pz, yaw: Math.atan2(c.tx, c.tz), wheel: 0, go: 0, pitch: 0, roll: 0, look: 0, driver });
    c.y = env.ground(c.x, c.z);
    this.cars.push(c);
  }
  drive(c, dt, P) {
    const env = this.env, K = CARS[c.k], [u0, u1] = stretch(c);
    // Ease off for the crossroads at either end of a stretch.
    const fromEnd = Math.min(Math.abs(u1 - c.u), Math.abs(c.u - u0)) / c.k1;
    let want = K.top * Math.min(1, 0.4 + fromEnd / 12);
    // Wait for anyone (or anything) in the road ahead.
    const hx = Math.sin(c.yaw), hz = Math.cos(c.yaw);
    const wait = (x, z, lat = 1.6) => {
      const dx = x - c.x, dz = z - c.z, along = dx * hx + dz * hz;
      if (along > 0 && along < 6.5 + K.ends && Math.abs(dx * hz - dz * hx) < lat) want = Math.min(want, Math.max(0, (along - K.ends - 2.2) / 3));
    };
    wait(P.x, P.z);
    // Cyclists pull over onto the verge for a car, so it only waits for one still in its way.
    for (const a of this.agents) if (!a.pilot && !a.sharing) wait(a.x, a.z, a.cycling ? 1.05 : 1.6);
    for (const o of this.cars) if (o !== c) wait(o.x, o.z);
    for (const o of env.others?.() ?? []) if (!o.gone) wait(o.x, o.z);
    for (const m of this.each()) if (m.k !== "duck" && m.k !== "boat" && m.k !== "heron") wait(m.x, m.z);
    // Held up too long (a cow that won't shift), it turns about and goes another way.
    c.held = want < 0.2 && fromEnd > 0.5 ? (c.held ?? 0) + dt : 0;
    if (c.held > 8) { c.held = 0; c.sgn = -c.sgn; onLane(c); want = 0; }
    // Turn back where the lane runs into water or off the edge of the land.
    if ((c.look -= dt) <= 0) {
      c.look = 0.4;
      const ax = c.px + c.tx * 3, az = c.pz + c.tz * 3;
      if (env.ground(ax, az) < WATER_Y - 0.05 || env.at(ax, az).sea < 6) { c.sgn = -c.sgn; onLane(c); want = 0; }
    }
    c.spd += clamp(want - c.spd, -4 * dt, 1.4 * dt);
    if (c.spd > 1e-3) {
      c.u += c.sgn * c.spd * dt * c.k1;
      if ((c.u - u1) * c.sgn >= 0) turnAt(c, this.R);
    }
    onLane(c);
    const ox = c.x, oz = c.z, k = Math.min(1, dt * 4);
    c.x = ease(c.x, c.px, k); c.z = ease(c.z, c.pz, k);
    const moved = Math.hypot(c.x - ox, c.z - oz);
    if (moved > 1e-4) c.yaw += wrap(Math.atan2(c.x - ox, c.z - oz) - c.yaw) * Math.min(1, dt * 6);
    c.wheel += moved / K.wheel;
    c.go = clamp(c.spd / K.top, 0, 1);
    c.y = env.ground(c.x, c.z);
    slopeAt(env.ground, c.x, c.z, c.yaw, LIE, 1.2);
    c.pitch = ease(c.pitch, -Math.atan(LIE.gz), dt * 5); c.roll = ease(c.roll, Math.atan(LIE.gx) * 0.8, dt * 5);
  }
  // Draw the living world into a dynamic Parts already reset at the render origin. Returns the visitor's own light, if any.
  draw(p, t, night, [cx, cz], P, detailTime) {
    this.cam[0] = cx; this.cam[1] = cz; this.night = night;
    this.beacon.fill(0);
    this.coals.fill(0);
    const seen = (x, z) => Math.abs(x - cx) < 48 && z - cz > -48 && z - cz < 30;
    if (!this.inside) for (const c of this.chunks.values()) {
      for (const s of c.smoke) if (seen(s[0], s[2])) smoke(p, s, t);
      for (const w of c.wheels) if (seen(w[0], w[2])) millWheel(p, w[0], w[1], w[2], w[3], w[4], w[5], t);
      if (night > 0.02) for (const b of c.sweeps) if (Math.abs(b[0] - cx) < 110 && Math.abs(b[2] - cz) < 110)
        sweep(p, b, t, night, detailTime, this.env.grep.mooring, this.beacon);
      for (const m of c.movers) if (seen(m.x, m.z)) this.mover(p, m, t);
      for (const sc of c.scenes) {
        const grill = sc.g.grill;
        if (grill && seen(grill.x, grill.z)) {
          if (detailTime == null) smoke(p, sc.g.grillSmoke, t);
          else {
            wisps(p, sc.g.grillSmoke, detailTime);
            const heat = 0.88 + 0.08 * Math.sin(detailTime * 3.1) + 0.04 * Math.sin(detailTime * 7.3);
            this.coals.set([grill.x - p.ox, grill.y - 0.06, grill.z - p.oz, heat * (0.52 + 0.48 * night)]);
          }
        }
        const r = sc.g.r;
        if (Math.abs(sc.g.x - cx) < 48 + r && sc.g.z - cz > -48 - r && sc.g.z - cz < 30 + r) sc.draw(p, t, night, detailTime);
      }
    }
    this.lamps.length = 0;
    if (!this.inside) for (const sc of this.roam) { sc.draw(p, t, night, seen); sc.lamps?.(this.lamps, night); }
    if (!this.inside) {
      for (const m of this.loose) if (seen(m.x, m.z)) this.mover(p, m, t);
      for (const c of this.cars) if (seen(c.x, c.z)) this.car(p, c, t, night);
    }
    for (const a of this.agents) {
      if (a.scene || !seen(a.x, a.z)) continue;
      if (a.wander) { if (!a.sharing) this.pastime(p, a, t, night); continue; }
      if (!a.sharing) {
        person(p, a.x, a.y, a.z, a.yaw, a.look, { t, pose: a.pose, night, attend: a.attend, attendYaw: a.attendYaw, wave: a.wave });
        p.blob(a.x, a.y, a.z, a.seated ? 0.46 : 0.36, a.seated ? 0.5 : 0.36, a.yaw, 0.5);
      }
      const g = a.dog;
      if (g) {
        collie(p, g.x, g.y, g.z, g.yaw, { t, pose: g.sit ? "sit" : "lie", happy: g.sit, headYaw: g.sit ? g.look : undefined });
        p.blob(g.x, g.y, g.z, 0.26, g.sit ? 0.34 : 0.55, g.yaw, 0.55);
      }
      if (a.bike) {
        bike(p, a.bike.x, a.bike.y, a.bike.z, a.bike.yaw, { col: a.bike.col, basket: a.bike.basket });
        p.blob(a.bike.x, a.bike.y, a.bike.z, 0.2, 0.78, a.bike.yaw, 0.45);
      }
    }
    return P && !P.seat && P.mode !== "carpet" ? this.visitor(p, t, night, P) : null;
  }
  // One of the houseless at their pastime, with what it needs set out: a tripod, an easel; a lantern after dark.
  pastime(p, a, t, night) {
    const pose = this.doing(a), w = a.wander;
    this.shape(a, pose);
    person(p, a.x, a.y, a.z, a.yaw, a.look, {
      t, pose, night, attend: pose === "walk" ? 0 : a.attend, attendYaw: a.attendYaw, wave: a.wave, dip: a.dip, gait: w.gait, amp: w.amp,
    });
    const lie = pose === "stargaze";
    p.blob(a.x, a.y, a.z, a.seated || lie ? 0.46 : 0.36, lie ? 0.9 : a.seated ? 0.5 : 0.36, a.yaw, 0.5);
    if (a.pose === "rake") {
      // Their garden of raked gravel, its furrows running across, with one stone set in it, left as it is after dark.
      p.frame(a.x, a.y, a.z, a.yaw0, 1, 0);
      p.add(MESH.CYL, 0, -0.06, 1.35, 3.4, 0.08, 3.0, GRAVEL);
      for (let k = 0; k < 8; k++) p.add(MESH.BOX, 0, 0.02, 0.1 + k * 0.33, 2.9 - Math.abs(k - 3.5) * 0.22, 0.012, 0.05, GROOVE);
      p.add(MESH.LUMP, 0.9, 0.12, 2.2, 0.34, 0.24, 0.28, ROCK, MAT.STONE);
      p.add(MESH.LUMP, 1.18, 0.06, 2.0, 0.14, 0.1, 0.12, ROCK, MAT.STONE);
    }
    if (a.pose === "cairn" && pose !== "cairn") { p.frame(a.x, a.y, a.z, a.yaw0, 1, 0); cairnStack(p, 0.12, 0.6, (a.look.phase * 10) | 0); }
    if (pose === "camera" || pose === "paint") {
      p.frame(a.x, a.y, a.z, a.yaw, 1, 0);
      if (pose === "camera") {
        for (const [fx, fz] of [[0.24, 0.6], [-0.24, 0.6], [0, 0.98]]) p.seg(0, 1.22, 0.72, fx, 0, fz, 0.03, TRIPOD);
        p.add(MESH.BOX, 0, 1.33, 0.72, 0.22, 0.15, 0.13, CAMERA);
        p.add(MESH.CYL, 0, 1.33, 0.78, 0.1, 0.14, 0.1, CAMERA, MAT.MATTE, 0, 0, 0, HALF);
        p.add(MESH.BALL, 0, 1.33, 0.93, 0.04, 0.04, 0.01, LENS, MAT.GLASS);
      } else {
        for (const sx of [-1, 1]) p.seg(sx * 0.3, 0, 0.74, sx * 0.05, 1.62, 0.88, 0.035, EASEL);
        p.seg(0, 0, 1.24, 0, 1.5, 0.92, 0.035, EASEL);
        p.add(MESH.BOX, 0, 0.98, 0.78, 0.7, 0.04, 0.09, EASEL);
        p.push(0, 1.27, 0.84, 0, 0.12);
        p.add(MESH.BOX, 0, 0, 0, 0.62, 0.52, 0.03, CANVAS);
        const hue = (a.look.phase * 7) | 0;
        for (let i = 0; i < 3; i++) p.add(MESH.BOX, 0, -0.16 + i * 0.15, -0.02, 0.56, 0.1 + 0.03 * i, 0.01, WASHES[(hue + i) % WASHES.length]);
        p.pop();
      }
    }
    if (night > 0.04) {
      const o = a.pose === "dance" ? { x: a.x, z: a.z, yaw: a.yaw0 } : a, [x, z] = local(o, a.seated || lie ? 0.55 : a.pose === "dance" ? 1.4 : 0.5, lie ? -0.6 : 0.2);
      lantern(p, x, besideY(this.env, x, z, a.y) + 0.36, z, o.yaw, night);
    }
  }
  car(p, c, t, night) {
    CARS[c.k].draw(p, c.x, c.y, c.z, c.yaw, { t, v: c.v, wheel: c.wheel, night, go: c.go, driver: c.driver, pitch: c.pitch, roll: c.roll });
    const e = CARS[c.k].ends;
    p.blob(c.x, c.y, c.z, c.k === "bus" ? 1.0 : 0.75, e + 0.55, c.yaw, 0.55);
  }
  mover(p, m, t) {
    const B = BEAST[m.k];
    if (B) {
      B.draw(p, m.x, m.y, m.z, m.yaw, { v: m.v, t, graze: m.graze, walk: m.walk, run: m.run, gait: m.gait, stride: strideOf(B, m.run), gx: m.gx, gz: m.gz, lamb: m.lamb });
      const [rx, rz, k] = B.foot, s = m.lamb ? (m.k === "camel" ? 0.6 : 0.62) : 1;
      p.blob(m.x, m.y, m.z, rx * s, rz * s, m.yaw, k);
    } else if (m.k === "duck") duck(p, m.x, m.z, m.yaw, { t, v: m.v });
    else if (m.k === "heron") heron(p, m.x, m.y, m.z, m.yaw, { t, v: m.v, strike: m.strike, pink: m.flamingo });
    else if (m.k === "boat") boat(p, m.x, m.z, m.yaw, { t, v: m.v });
    else if (m.k === "bike") {
      bike(p, m.x, m.y, m.z, m.yaw, { col: m.col, basket: m.basket });
      p.blob(m.x, m.y, m.z, 0.2, 0.78, m.yaw, 0.45);
    }
  }
  visitor(p, t, night, P) {
    const m = P.ride, lit = night > 0.04, hand = this.hand;
    if (P.mode === "walk") {
      person(p, P.x, P.y, P.z, P.yaw, PLAYER, { t, pose: "walk", gait: P.gait, amp: P.amp, run: P.run, gx: P.gx, gz: P.gz, hand, headYaw: P.headYaw, wave: P.waveUntil > t ? 1 : 0 });
      p.blob(P.x, P.y, P.z, 0.34 + 0.06 * P.amp, 0.34 + 0.16 * P.amp, P.yaw, 0.55);
      if (!lit) return null;
      lantern(p, hand[0], hand[1] - 0.02, hand[2], P.yaw, night);
      return [hand[0], hand[2], 5.5, 0.75 * night];
    }
    if (P.mode === "bike") {
      bike(p, P.x, P.y, P.z, P.yaw, { col: m.col, basket: m.basket, crank: P.crank, wheel: P.wheel, lean: P.lean, rider: PLAYER, t, headYaw: P.headYaw });
      p.blob(P.x, P.y, P.z, 0.24, 0.8, P.yaw, 0.5);
      if (!lit) return null;
      const [lz, ly] = m.basket ? [0.67, 0.84] : [0.44, 0.74];
      p.add(MESH.CYL, 0, ly, lz, 0.09, 0.07, 0.09, WARM, MAT.GLOW, 0, 1, 0, PI / 2);
      p.glow(0, ly, lz + 0.05, 0.9, WARM, 0.8 * night);
      const [x, z] = local(P, 0, 2.2);
      return [x, z, 6, 0.75 * night];
    }
    if (P.mode === "pony") {
      pony(p, P.x, P.y, P.z, P.yaw, { v: m.v, t, walk: P.amp, run: P.run, gait: P.gait, stride: strideOf(BEAST.pony, P.run), gx: P.gx, gz: P.gz, rider: PLAYER, headYaw: P.headYaw });
      p.blob(P.x, P.y, P.z, ...BEAST.pony.foot.slice(0, 2), P.yaw, 0.62);
      if (!lit) return null;
      const [x, z] = local(P, 0.48, 0.25);
      lantern(p, x, P.y + 1.42, z, P.yaw, night);
      return [x, z, 6, 0.72 * night];
    }
    boat(p, P.x, P.z, P.yaw, { t, v: m.v, rower: PLAYER, row: P.rowing ? P.row : undefined, headYaw: P.headYaw });
    if (!lit) return null;
    const [x, z] = local(P, 0, 0.85);
    lantern(p, x, WATER_Y + 0.72, z, P.yaw, night);
    return [x, z, 5, 0.7 * night];
  }
}
