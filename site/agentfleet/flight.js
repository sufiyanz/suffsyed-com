import { FETES, STATIONS, SEA_Y, WATER_Y } from "./land.js";
import { MESH, MAT } from "./render.js";
import { C, flyingCarpet, PLAYER } from "./models.js";
import { soukGust } from "./fete.js";

const SOUK = FETES.find(f => f.k === "souk");
const GATE = { x: SOUK.x + 12.4, z: SOUK.z + 10.5, yaw: 2.1 };
const GOLD = C("#ffd98e"), SILK = C("#fff3b4"), PETAL = C("#ffd0dc");
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ease = (a, b, k) => a + (b - a) * k;
const dir = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"];

export class Flight {
  constructor(world) {
    this.w = world;
    this.rug = GATE;
    this.wind = document.createElement("button");
    this.wind.className = "fleet-wind";
    this.wind.type = "button";
    this.wind.hidden = true;
    this.wind.addEventListener("click", () => {
      const w = this.w;
      const dest = this.lift > 9 && this.whale ? this.whale : this.draft;
      w.target = { x: dest.x, z: dest.z, best: Infinity, since: 0, stop: 0.6 };
      w.el.canvas.focus({ preventScroll: true });
    });
    world.el.stage.append(this.wind);
  }
  get flying() { return this.w.P.mode === "carpet"; }
  // On a phone, share the frame with the tower just while riding the headland updraft.
  get headlandView() {
    const w = this.w;
    if (!w.details || !this.flying || w.air.passenger || w.r.win.w >= 560) return 0;
    const ramp = n => Math.min(1, Math.max(0, n));
    return ramp((560 - w.r.win.w) / 180) * ramp((this.lift - 5) / 10) * ramp((12 - distance(w.P, w.air.headland)) / 8);
  }
  get near() {
    const P = this.w.P;
    return !this.w.inside && P.mode === "walk" && !P.seat && distance(P, this.rug) < 3;
  }
  returnToGate() {
    const w = this.w;
    if (this.rug !== GATE && !w.inside && distance(w.P, GATE) < 8 && distance(w.P, this.rug) > 8) this.rug = GATE;
  }
  approach() {
    const w = this.w;
    if (w.frozen || w.P.mode !== "walk" || w.inside) return;
    if (this.near) { this.takeOff(); return; }
    w.started = true;
    w.target = { x: this.rug.x, z: this.rug.z, carpet: true, stop: 1, best: Infinity, since: 0 };
  }
  takeOff() {
    const w = this.w, P = w.P;
    w.closeCard(true); w.target = null; w.started = true; w.pointer = null;
    Object.assign(P, this.rug, { mode: "carpet", speed: 0, amp: 0, wet: 0, lean: 0, vx: 0, vz: 0 });
    this.lift = 0; this.whale = null; this.draft = w.air.headland; this.departed = -Infinity;
    w.el.stage.classList.add("is-flying");
    w.moments.tell("Drag to steer, or use the arrow keys. Follow the golden leaves up.", 7);
    w.sound.cue("wonder");
  }
  release() {
    const w = this.w;
    w.air.passenger = null;
    this.landing = null; w.pointer = null;
    this.wind.hidden = true;
    w.el.stage.classList.remove("is-flying");
    Object.assign(w.P, { mode: "walk", speed: 0, vx: 0, vz: 0, lean: 0 });
    w.target = null;
  }
  canLand() {
    const w = this.w, { x, z } = w.P;
    return w.footing("walk", x, z) != null && w.depth(x, z, 0.55) < 0.001 && !w.roomAt(x, z, 0.75);
  }
  get inReach() {
    const a = this.whale, P = this.w.P;
    return a && this.w.t - this.departed > 4 && this.lift > 8 && distance(P, a) < 6 && P.y > a.y - 3;
  }
  action() {
    const w = this.w, P = w.P;
    if (w.air.passenger) return ["Back to the carpet", () => {
      w.air.passenger = null;
      this.lift = 15;
      this.departed = w.t;
      P.x += Math.cos(P.yaw) * 5;
      P.z -= Math.sin(P.yaw) * 5;
      w.moments.tell(w.reduced.matches ? "The glen is yours again." : "The cherry blossoms come with you.");
    }];
    if (this.landing != null) return ["Coming down…", null];
    if (this.inReach) return ["Land in the whale’s garden", () => {
      w.air.passenger = this.whale.c;
      w.target = null;
      w.held.clear();
      w.sound.cue("wonder");
      w.moments.tell("A seat under the cherry tree. The whole glen below.", 7);
    }];
    if (!this.canLand()) return ["Find open ground to land", null];
    return ["Land the carpet", () => {
      this.landing = 0; this.from = P.y;
      w.target = null; P.vx = P.vz = P.speed = P.lean = 0;
    }];
  }
  floor(x, z) {
    const g = this.w.at(x, z);
    return Math.max(g.h, g.sea < 0 ? SEA_Y : WATER_Y, this.w.deck(x, z) ?? -Infinity);
  }
  // Skim open ground. Look ahead so a crest, a wall or a tree raises the leading edge before we reach it.
  clearance(x, z) {
    const w = this.w;
    let h = 0.62;
    for (const st of STATIONS) if (Math.hypot(st.x - x, st.z - z) < 17) h = st.id === "lighthouse" ? 16 : 10;
    for (const f of FETES) if (Math.hypot(f.x - x, f.z - z) < f.r + 1) h = Math.max(h, 6);
    if (w.solids.hit(x, z, 2.6)) h = Math.max(h, 6.5);
    return this.floor(x, z) + h;
  }
  step(dt) {
    const w = this.w, P = w.P, air = w.air;
    if (this.landing != null) {
      this.landing = Math.min(1, this.landing + dt);
      const v = this.landing;
      if (!this.canLand()) { this.landing = null; w.moments.tell("Someone’s just taken that spot."); return; }
      P.y = ease(this.from, w.footing("walk", P.x, P.z), v * v * (3 - 2 * v));
      if (v === 1) {
        this.rug = { x: P.x, z: P.z, yaw: P.yaw };
        this.release(); P.ty = P.y;
        [P.x, P.z] = w.aside([P.x, P.z]);
        P.y = P.ty = w.footing("walk", P.x, P.z);
        w.moments.tell("");
      }
      return;
    }
    const herd = air.swim(w.t, [P.x, P.z], w.reduced.matches);
    if (air.passenger) {
      const a = herd.find(a => a.c === air.passenger);
      if (a) {
        Object.assign(P, { x: a.x, y: a.y + 1.5, z: a.z, yaw: a.yaw, speed: 0, vx: 0, vz: 0 });
        return;
      }
      air.passenger = null;
    }
    if (w.pointer?.steering) this.aim(w.pointer.sx, w.pointer.sy);
    const [ix, iz, mag] = w.intent(dt);
    const k = 1 - Math.exp(-dt * (mag ? 4.3 : 7)), speed = 15 * mag;
    P.vx = ease(P.vx, ix * speed, k); P.vz = ease(P.vz, iz * speed, k);
    P.speed = Math.hypot(P.vx, P.vz);
    const turn = P.speed < 0.3 ? 0 : Math.atan2(P.vx, P.vz) - P.yaw;
    const rate = Math.atan2(Math.sin(turn), Math.cos(turn));
    P.yaw += rate * k;
    P.lean = ease(P.lean, Math.max(-0.38, Math.min(0.38, -rate * 0.52)), k);
    P.x += P.vx * dt; P.z += P.vz * dt;
    // Keep the fixed updraft and its whale paired through the whole lighthouse orbit, even as another pod passes.
    const a = distance(P, air.headland) < 12
      ? herd.find(a => a.c === air.headland)
      : herd.reduce((best, a) => !best || distance(a, P) < distance(best, P) ? a : best, null);
    this.whale = a;
    this.draft = a && a.c !== air.headland && distance(P, a) < 35
      ? { x: a.x - Math.sin(a.yaw) * 6, z: a.z - Math.cos(a.yaw) * 6 } : air.headland;
    const rising = distance(P, this.draft) < 7;
    if (rising && this.lift === 0 && dt > 0) { w.moments.tell("Let the wind lift you. Then steer towards the whale."); w.sound.cue("wonder"); }
    this.lift = rising ? Math.min(15, this.lift + dt * 8) : Math.max(0, this.lift - dt * 1.25);
    const floor = this.floor(P.x, P.z);
    P.ty = Math.max(floor + this.lift, this.clearance(P.x, P.z), this.clearance(P.x + P.vx * 0.32, P.z + P.vz * 0.32));
    P.y = Math.max(floor + 0.55, ease(P.y, P.ty, 1 - Math.exp(-dt * (P.ty > P.y ? 9 : 2.4))));
  }
  aim(sx, sy) {
    const w = this.w;
    if (w.air.passenger || this.landing != null) return;
    const hit = w.r.unproject(sx, sy, () => w.P.y);
    if (!hit) return;
    const [x, z] = hit;
    w.target = { x, z, best: Infinity, since: 0, stop: 0.65 };
  }
  guide() {
    const w = this.w;
    this.wind.hidden = !this.flying || !!w.air.passenger || this.landing != null || !!this.inReach || w.t - this.departed < 4 || w.frozen;
    if (this.wind.hidden) return;
    const high = this.lift > 9 && this.whale, a = high || this.draft;
    const arrow = dir[(Math.round(Math.atan2(a.z - w.P.z, a.x - w.P.x) * 4 / Math.PI) + 8) % 8];
    const text = `${high ? "Cloud whale" : "Rising air"} ${arrow}`;
    if (this.wind.textContent !== text) this.wind.textContent = text;
  }
  draw(p, t, night, detailTime) {
    const w = this.w, P = w.P, still = w.reduced.matches;
    if (w.inside) return;
    if (!this.flying) {
      const a = this.rug;
      if (distance(P, a) < 40) flyingCarpet(p, a.x, this.floor(a.x, a.z) + 0.28, a.z, a.yaw, {
        t: still ? 0 : t, v: 0.36, night, corner: a === GATE ? soukGust(detailTime, 2.85) : 0,
      });
      return;
    }
    if (!w.air.passenger) {
      const floor = this.floor(P.x, P.z);
      flyingCarpet(p, P.x, P.y, P.z, P.yaw, { t: still ? 0 : t, night, v: 0.36, crew: PLAYER,
        roll: still ? 0 : P.lean, pitch: still ? 0 : Math.min(0.15, Math.max(-0.15, (P.y - P.ty) * 0.1)), trail: P.y - floor < 1.1 });
      p.blob(P.x, floor, P.z, 0.95, 1.45, P.yaw, 0.32);
      const since = t - this.departed;
      if (since < 6 && !still) {
        p.frame(P.x, P.y, P.z, P.yaw);
        for (let i = 0; i < 15; i++) {
          const u = (since + i / 5) / 3;
          if (u < 1 || u > 2) continue;
          p.add(MESH.BLOOM, Math.sin(i * 24 + u * 4), 1 - u, -1 - (u - 1) * 4, 0.14, 0.06, 0.12, PETAL, MAT.LEAF, 0, 0, i + u * 4);
        }
      }
      const d = this.draft;
      if (distance(d, P) < 48) {
        p.frame(d.x, this.floor(d.x, d.z), d.z);
        for (let i = 0; i < 42; i++) {
          const f = (i / 42 + (still ? 0 : t * 0.17)) % 1, theta = f * 12 + (i % 3) * 2.09;
          const r = 3 + f * 1.8, x = Math.cos(theta) * r, z = Math.sin(theta) * r;
          p.add(MESH.BLOOM, x, f * 15, z, 0.29, 0.09, 0.17, SILK, MAT.GLOW, 0, 0.7, theta);
          p.glow(x, f * 15, z, 0.76, GOLD, 0.7);
        }
      }
    }
    const light = Math.max(night, w.hourNow >= 18 ? Math.min(1, (w.hourNow - 18) * 1.2) : 0);
    if (light > 0.02) {
      for (const l of w.map.lanterns().lights) {
        if (Math.abs(P.x - l.x) > 66 || Math.abs(P.z - l.z) > 70) continue;
        const k = still ? 1 : 0.8 + 0.2 * Math.sin(l.phase + t * l.rate);
        p.frame(l.x, this.floor(l.x, l.z) + 1.8, l.z);
        p.glow(0, 0, 0, 0.35 * l.size, SILK, light);
        p.glow(0, 0, 0, 1.35 * l.size, GOLD, 0.72 * k * light);
      }
    }
  }
}
