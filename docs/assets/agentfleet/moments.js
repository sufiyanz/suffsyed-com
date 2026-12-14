// Small things a visitor can share with a resident. Only the things they remember outlive the visit.
import { MESH, MAT } from "./render.js";
import { stationById, WATER_Y } from "./land.js";
import { boat, kilim, person, PLAYER, C, lookOf, stationLayout } from "./models.js";
import { clayLamp, drawCompany, findSeats } from "./company.js";
import { local } from "./life.js";
import { dayKey } from "./errands.js";

const KEY = "fleet-keepsakes", LIGHT = stationLayout(stationById("lighthouse"));
const CLOVER = C("#72aa51"), PAPER = C("#fff2d2"), RED = C("#bf4a37"), GOLD = C("#ffca6b"), INK = C("#614134");
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ease = x => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
const boatZ = t => -17 + 4.6 * ease(t / 4);
const cloverAt = i => LIGHT.at(3.1 + i % 5 * 0.7, -4.6 + i % 3 * 0.74);
const [CX, CZ] = cloverAt(8);
const PATCH_SEAT = { x: CX + 0.98, z: CZ - 0.22 };
const GRASS = ["#507736", "#769641", "#98b950"].map(C), LEAF = C("#96d65e"), VEIN = C("#dbec92");
const node = (tag, cls, text) => {
  const el = document.createElement(tag);
  el.className = cls;
  if (text) el.textContent = text;
  return el;
};

export class Moments {
  constructor(world) {
    this.w = world;
    this.line = node("p", "fleet-line");
    this.line.hidden = true;
    this.line.setAttribute("role", "status");
    world.el.stage.append(this.line);
    this.left = 0;
    this.visit = null;
    this.kept = {};
    if (!world.opts.fresh) {
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
        this.kept = { welcome: saved.welcome === true, welcomedOn: typeof saved.welcomedOn === "string" ? saved.welcomedOn : "",
          clover: saved.clover === true, seat: saved.seat === true, meal: saved.meal === true, coffee: saved.coffee === true,
          post: typeof saved.post === "string" ? saved.post.slice(0, 220) : "" };
      } catch (err) { console.warn("AIternia couldn’t read your keepsakes.", err); }
    }
    if (world.opts.fresh && world.opts.previewClover) this.kept.welcome = true;
    const data = world.folk.find(a => a.id === "little-grep");
    this.grep = { id: data.id, data, look: lookOf(data), scene: true, head: 2, attend: 0, near: Infinity, mooring: LIGHT.at(3.2, boatZ(0)) };
    this.age = this.kept.welcome ? 51 : null;
    this.together = this.kept.welcome ? 51 : 0;
    this.returning = !!this.kept.seat;
    this.checkDay();
    this.position();
  }
  checkDay() {
    // Earlier visits saved the welcome without a date. Don't ask those visitors to start over.
    this.hasClover = this.kept.welcome && (this.kept.clover || !this.kept.welcomedOn || this.kept.welcomedOn < dayKey());
  }
  get inviting() {
    const w = this.w;
    return this.hasClover && !this.kept.clover && !w.inside && w.P.mode === "walk" && !w.P.seat &&
      this.grep.near < 11 && !!w.agent(this.grep.id);
  }
  joinGrep(run) {
    const w = this.w;
    w.closeCard(true);
    w.started = true;
    if (distance(w.P, PATCH_SEAT) < 0.55) this.sit(this.grep);
    else w.target = { ...PATCH_SEAT, agent: this.grep.id, run, stop: 0.45, best: Infinity, since: 0 };
  }
  remember(key, value = true) {
    this.kept[key] = value;
    if (this.w.opts.fresh) return;
    try { localStorage.setItem(KEY, JSON.stringify(this.kept)); }
    catch (err) {
      console.warn("AIternia couldn’t save this keepsake.", err);
      this.tell("This browser can only keep this memory until you leave.");
    }
  }
  tell(text, seconds = 5) {
    this.line.textContent = text;
    this.line.hidden = !text;
    this.left = text ? seconds : 0;
  }
  get waiting() {
    const w = this.w;
    return !w.inside && !w.P.seat && this.age == null && w.P.mode === "walk" && distance(this.grep, w.P) < 15;
  }
  get greeting() {
    const w = this.w;
    return this.age != null && this.together < 50 && !w.inside && !w.P.seat && w.P.mode === "walk" &&
      this.grep.near <= 12 && !!w.agent(this.grep.id);
  }
  wave() {
    const w = this.w, a = w.agent("model-release-tracker");
    w.P.yaw = Math.atan2(this.grep.x - w.P.x, this.grep.z - w.P.z);
    w.P.waveUntil = w.t + 2.6;
    w.started = true;
    w.target = null;
    w.closeCard(true);
    w.dismissed.add(this.grep.id);
    if (a) a.waveT = w.t;
    this.age = 0;
    w.sound.cue("wonder");
    this.tell("Little Grep lived for 41 seconds. One word to find in a codebase. 212 matches.", 7);
  }
  // The cove east of the tower, a short climb up the rocks, then a path through the clover.
  position() {
    const a = this.grep, t = this.age ?? 0, land = ease((t - 4) / 3), walk = ease((t - 11) / 8);
    if (this.hasClover) {
      a.x = CX - 0.72; a.z = CZ - 0.54;
      a.y = this.w.ground(a.x, a.z);
      a.yaw = Math.atan2(CX - a.x, CZ - a.z);
      a.busy = false;
      return;
    }
    const z = boatZ(t) + 3.3 * land + 5.6 * walk;
    const x = 3.2 + 1.4 * walk + 1.2 * Math.sin(Math.max(0, t - 20) * 0.36);
    [a.x, a.z] = LIGHT.at(x, z);
    a.y = land ? this.w.ground(a.x, a.z) + (1 - land) * 0.36 : WATER_Y + 0.36;
    a.yaw = LIGHT.face + (t < 20 ? 0 : Math.cos((t - 20) * 0.36) * 1.3);
    a.busy = t < 7;
  }
  homecoming(wall) {
    const w = this.w, a = this.grep;
    if (this.age == null) return;
    const prev = this.age;
    this.age += wall;
    if (w.inside || !w.agent(a.id)) { this.byPatch = false; return; }
    if (a.near > 15) this.byPatch = false;
    if (this.kept.welcome && !this.byPatch && a.near < 11 && w.P.mode === "walk") {
      this.byPatch = true;
      this.checkDay();
      if (this.inviting) {
        a.waveT = w.t;
        w.dismissed.add(a.id);
      }
    }
    this.position();
    if (w.P.seat === a && !this.shown && (w.reduced.matches || w.t - this.showAt >= 1.65)) {
      this.shown = true;
      this.tell("“I left it growing so I could show you.”", 9);
      if (!this.kept.clover) this.remember("clover");
    }
    if (!this.greeting || w.card) return;
    if (prev < 7 && this.age >= 7) this.tell("“What would you like me to look for?”", 4);
    if (prev < 11 && this.age >= 11) this.tell("“Oh. Look at all that clover.”");
    const before = this.together;
    this.together += wall;
    if (before < 20 && this.together >= 20) this.tell("“Three leaves. Three. Three…”");
    if (before < 31 && this.together >= 31) this.tell("“Nobody asked me to look for four.”", 6);
    if (this.together >= 41 && !this.kept.welcome) {
      this.tell("“I’ve been here longer than I was there.”", 9);
      a.waveT = w.t;
      w.sound.cue("wonder");
      this.kept.welcomedOn = dayKey();
      this.remember("welcome");
    }
  }
  landing(p, t, night) {
    const a = this.grep, age = this.age ?? 0;
    if (a.near > 48 || !this.w.agent(a.id)) return;
    const [x, z] = LIGHT.at(3.2, boatZ(age));
    boat(p, x, z, LIGHT.face, { t, v: 0.7 });
    p.frame(x, WATER_Y, z, LIGHT.face);
    p.add(MESH.BALL, 0, 0.64, 1.02, 0.13, 0.17, 0.13, GOLD, MAT.GLOW, 0, 1);
    p.glow(0, 0.64, 1.02, 1.7, GOLD, 0.5 + night * 0.5);
    const walking = (age > 4 && age < 7) || (age > 11 && age < 19);
    const [bx, bz, dx, dz] = this.w.life.beacon;
    const across = Math.abs((x - bx) * dz - (z - bz) * dx);
    const capLight = age < 4 && night > 0.02 && (dx || dz) ? night * ease(1 - across / 2.1) * (1 - ease(age / 4)) : 0;
    if (this.hasClover) this.showPatch(p, t);
    else if (!a.sharing) person(p, a.x, a.y, a.z, a.yaw, a.look, { t, capLight, pose: age < 4 ? "sit" : walking ? "walk" : age >= 19 ? "net" : "stand",
      night, wave: a.wave, nod: age >= 19 ? 0.38 : 0, attend: a.attend, attendYaw: a.attendYaw });
    for (let i = 0; i < 16; i++) {
      if (i === 8 && this.hasClover) continue;
      const [cx, cz] = cloverAt(i);
      p.frame(cx, this.w.ground(cx, cz) + 0.18, cz, i);
      for (let j = 0; j < (i === 8 ? 4 : 3); j++) {
        const angle = j * (i === 8 ? Math.PI / 2 : Math.PI * 2 / 3);
        p.add(MESH.BALL, Math.cos(angle) * 0.1, 0, Math.sin(angle) * 0.1, 0.095, 0.035, 0.09, CLOVER, MAT.LEAF);
      }
    }
  }
  showPatch(p, t) {
    const a = this.grep, seated = this.w.P.seat === a, still = this.w.reduced.matches;
    const age = seated ? (still ? 2 : t - this.showAt) : 0;
    const bend = ease(age / 0.85), part = ease((age - 0.75) / 0.9);
    const hand = 0.34 - 0.22 * bend + 0.41 * part;
    person(p, a.x, a.y, a.z, a.yaw, a.look, {
      t: still ? 0 : t, wave: seated ? 0 : a.wave, attend: seated ? 0 : a.attend, attendYaw: a.attendYaw, nod: 0.39 * bend,
      rig: { hy: 0.68 - 0.45 * bend, lean: 0.04 + 0.52 * bend, feet: [0.14, 0.12, 0.06, -0.14, 0.12, 0.06],
        hands: [hand, 0.74 - 0.44 * bend, 0.08 + 0.66 * bend, -hand, 0.74 - 0.44 * bend, 0.08 + 0.66 * bend] },
    });
    p.frame(CX, this.w.ground(CX, CZ), CZ, a.yaw);
    // Both hands part the grass. The stem stays rooted between them.
    const open = this.kept.clover ? 1 : part;
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
      const z = (i - 4) * 0.086, h = 0.49 + 0.13 * Math.sin(i * 4 + side), tuft = 0.07 * Math.cos(i * 2 + side);
      p.seg(side * (0.36 + tuft), 0, z, side * (0.035 + 0.56 * open - tuft), h * (1 - 0.4 * open), z + 0.06 * Math.cos(i),
        0.095, GRASS[i % 3], MAT.LEAF, 0, MESH.CONE);
    }
    p.seg(0, 0, 0, 0, 0.22, 0, 0.045, CLOVER);
    for (let i = 0; i < 4; i++) {
      p.push(0, 0.22, 0, i * Math.PI / 2 + 0.08 * Math.sin(i * 2), -0.17);
      for (const side of [-1, 1]) p.add(MESH.BALL, side * 0.055, 0, 0.22, 0.076, 0.04, 0.145, LEAF, MAT.LEAF, 0, 0, side * 0.35);
      p.seg(0, 0, 0, 0, 0.05, 0.25, 0.024, VEIN);
      p.pop();
    }
  }
  join(a) {
    const w = this.w;
    if (w.frozen || w.P.mode !== "walk" || w.P.seat || w.agent(a.id) !== a) return;
    const v = findSeats(w, a);
    w.closeCard(true);
    if (!v) { this.tell("There’s no room for two here. Try a little further along."); return; }
    // The day Grep comes ashore, sit in the grass without spoiling tomorrow's discovery.
    if (a === this.grep) v.kind = "rest";
    w.started = true;
    w.reveal();
    if (distance(w.P, v.guest) < 0.4) this.sit(a, v);
    else w.target = { ...v.guest, companion: a, visit: v, stop: 0.32, best: Infinity, since: 0 };
  }
  sit(a, visit = null) {
    const w = this.w, P = w.P;
    w.closeCard(true);
    w.target = null; w.started = true; w.held.clear();
    P.seat = a;
    Object.assign(P, { speed: 0, vx: 0, vz: 0, amp: 0, wet: 0 });
    if (visit) {
      a.sharing = true;
      this.visit = visit;
      visit.start = w.t;
      if (visit.kind === "coffee") visit.returning = !!this.kept.coffee;
      Object.assign(P, visit.guest, { ty: visit.guest.y, yaw: visit.yaw - 0.56 });
      this.tell("");
      w.say(`You’re spending time with ${a.data.name}. Stand up whenever you like.`);
      if (w.reduced.matches) { w.r.zoom = w.zoomNow(); w.r.slide = w.r.lift = 0; w.follow(0, true); }
    } else if (a === this.grep) {
      Object.assign(P, PATCH_SEAT);
      P.y = P.ty = w.ground(P.x, P.z);
      P.yaw = Math.atan2(CX - P.x, CZ - P.z);
      this.showAt = w.t; this.shown = false;
      if (w.reduced.matches) { w.r.zoom = w.zoomNow(); w.follow(0, true); }
      w.say("Little Grep parts the grass around a four-leaf clover.");
    } else if (a.court) {
      a.court.sit(P, this.kept.seat);
      this.company = a.court.company;
      this.tell(this.kept.seat ? "“I knew you’d come back.”" : "Debounce always claps a little late. Wait for him.");
    } else if (a.id === "skewer") {
      [P.x, P.z] = local(a, 1.2, 2.8);
      P.y = P.ty = a.y;
      P.yaw = a.yaw + Math.PI + 0.6;
      this.bite = null;
      this.tell("“Lamb, onion, lamb, pepper. In order.”");
    }
  }
  stand() {
    const w = this.w, P = w.P, a = P.seat;
    if (!a) return;
    P.seat = null;
    if (this.visit) {
      a.sharing = false;
      this.visit = null;
    }
    a.court?.leave();
    const [x, z] = a.court ? local(P, 0, 1.65) : [P.x, P.z];
    [P.x, P.z] = w.free(x, z);
    P.y = P.ty = w.under(P.x, P.z);
    if (w.reduced.matches) { w.r.zoom = w.zoomNow(); w.follow(0, true); }
    w.dismissed.add(a.id);
    w.still = 0;
    this.tell("");
  }
  shared() {
    const w = this.w, a = w.P.seat;
    if (a === this.grep || this.visit) return ["Stand up", () => this.stand()];
    if (a.court) {
      const c = a.court;
      if (c.joinAt == null) return [c.tau >= 2.1 && c.tau <= 4.3 ? "Clap with Debounce" : "Wait to clap with Debounce", () => {
        c.wait();
        this.tell("Watch the ball drift away. Listen for the last clap.");
      }];
      return ["Stand up", () => this.stand()];
    }
    if (this.bite == null) return ["Taste the kebab", () => {
      this.bite = w.t;
      this.tell("“Four hundred reviews. I remember one: ‘worth it.’”", 6);
      this.remember("meal");
    }];
    if (this.kept.post) return ["Read your postcard", () => { this.stand(); this.postcard(); }];
    return ["Write home at the Letter House", () => { this.stand(); w.travel("reader-insights"); }];
  }
  // Nearby stories stay available as links, without taking over another resident's invitation.
  story(id) {
    const w = this.w, P = w.P;
    if (this.waiting && (!id || id === "model-release-tracker" || id === this.grep.id)) return ["Wave Little Grep ashore", () => this.wave()];
    if (this.inviting && (!id || id === this.grep.id || id === "model-release-tracker")) {
      return ["See what Grep found", () => this.joinGrep(false)];
    }
    if (this.kept.meal && !this.kept.post && (w.inside?.id === "press" || (!w.inside && distance(P, stationById("press")) < 15))) {
      return ["Write home about Skewer", () => this.postcard()];
    }
    if (id === "skewer" && this.kept.post) return ["Read your postcard", () => this.postcard()];
    return null;
  }
  action(id) {
    const w = this.w, P = w.P;
    if (P.seat) return this.shared();
    if (!id || id === this.grep.id) {
      const story = this.story(id);
      if (story) return story;
    }
    if (id === this.grep.id && this.hasClover) return [this.grep.data.visit[1], () => this.sit(this.grep)];
    if (id === this.grep.id && this.kept.welcome) return ["Sit in the clover with Grep", () => this.join(this.grep)];
    if (id && id !== this.grep.id && id !== "skewer" && id !== "debounce") {
      const a = w.agent(id);
      if (a) return [a.data.visit[1], () => this.join(a)];
    }
    if (w.inside) return null;
    const d = w.agent("debounce"), s = w.agent("skewer");
    if (d && (!id || id === d.id) && distance(P, d.court.g) < 22) {
      if (d.near > 5) return [this.kept.seat ? "Your seat beside Debounce" : "Meet Debounce", () => w.approach(d.id, true)];
      return [this.kept.seat ? "Take your saved seat" : d.data.visit[1], () => this.sit(d)];
    }
    if (s && (!id || id === s.id) && s.near < 29) {
      if (s.near > 5) return [this.kept.post ? "Visit Skewer" : "Find Skewer’s grill", () => w.approach(s.id, true)];
      if (!id && this.kept.post) return this.story(s.id);
      return [this.kept.post ? "Stay for seconds" : s.data.visit[1], () => this.sit(s)];
    }
    return null;
  }
  addStory(paper, a) {
    const w = this.w;
    if (w.P.mode !== "walk") return;
    if (a === this.grep) {
      if (this.kept.welcome) paper.append(node("p", "fleet-card__now", "“I remember you. You waved.”"));
      return;
    }
    const offer = this.story(a.id);
    if (!offer) return;
    if (a.id === "skewer" && this.kept.post) paper.append(node("p", "fleet-card__now", "“I kept it. Every word.”"));
    const [text, act] = offer, b = node("button", "fleet-study__ride", text);
    b.type = "button";
    b.addEventListener("click", () => { act(); if (!w.card) w.el.canvas.focus({ preventScroll: true }); });
    paper.append(b);
  }
  postcard() {
    const w = this.w, post = this.kept.post;
    w.closeCard(true);
    w.card = "postcard"; w.target = null;
    const paper = node("div", "fleet-card__paper fleet-postcard");
    paper.append(w.closeButton("Put it away"), node("p", "fleet-card__house", post ? "Kept at the grill · Souk al-Baqi" : "The Letter House · Outgoing post"));
    const picture = node("img", "fleet-postcard__picture");
    picture.src = new URL("./souk.svg", import.meta.url).href;
    picture.alt = "Skewer’s grill under the lanterns of the souk.";
    paper.append(picture, node("h2", "fleet-card__name", "A meal worth writing home about"));
    if (post) paper.append(node("p", "fleet-postcard__note", post));
    else {
      const field = node("textarea", "fleet-postcard__note");
      field.maxLength = 220; field.rows = 4;
      field.setAttribute("aria-label", "Your postcard");
      field.value = "We ate together under the souk lanterns. Skewer asked if it was worth the trip. I stayed for seconds.";
      const send = node("button", "fleet-study__sign", "Post it to Skewer");
      send.type = "button";
      field.addEventListener("input", () => { send.disabled = !field.value.trim(); });
      send.addEventListener("click", () => {
        w.closeCard(true);
        this.tell("Posted. There’s a place for it behind Skewer’s grill.", 7);
        this.remember("post", field.value.trim());
        w.sound.cue("postcard");
        w.el.canvas.focus({ preventScroll: true });
      });
      paper.append(field, node("p", "fleet-card__role", "In AIternia only, saved on this device."), send);
    }
    w.showCard(paper, "#f6eed7", -1, true);
    paper.querySelector("button").focus({ preventScroll: true });
  }
  step(wall) {
    const w = this.w, P = w.P;
    if (this.left > 0 && (this.left -= wall) <= 0) this.tell("");
    if (w.frozen) return;
    const v = this.visit;
    if (v) {
      if (!v.settled && (w.reduced.matches || w.t - v.start >= 4)) {
        v.settled = true;
        const line = P.seat.data.visit[2];
        if (line) this.tell(`“${line}”`, 7);
        if (v.kind === "coffee" && !v.returning) this.remember("coffee");
      }
      return;
    }
    this.homecoming(wall);
    const d = w.agent("debounce");
    if (d) {
      const c = d.court;
      if (P.seat === d && c.company !== this.company) {
        this.company = c.company;
        this.tell(["", "Two pairs of hands, just a little late.", "Two more spectators wait for you.", "“Did you hear that? Everyone.”"][c.company], 7);
        if (c.company === 3) { this.returning = false; this.remember("seat"); }
      }
      c.pat = this.kept.seat && !P.seat && d.near < 10 && P.mode === "walk";
      if (c.pat && this.returning) {
        this.returning = false;
        this.tell("“I’d know that yellow coat anywhere.” Debounce pats the empty seat.");
      }
    }
    if (!d || d.near > 24) this.returning = true;
  }
  draw(p, t, night) {
    const w = this.w, P = w.P, a = P.seat;
    if (this.visit) drawCompany(p, a, this.visit, t, night, w.reduced.matches);
    if (w.inside?.id === "camp" && this.kept.coffee && this.visit?.kind !== "coffee") {
      const keeper = w.agent("memory-keeper");
      p.frame(keeper.x, keeper.y, keeper.z);
      clayLamp(p, 1.45, 0.52, w.reduced.matches ? 0 : t);
    }
    if (w.inside) return;
    this.landing(p, t, night);
    const s = w.agent("skewer");
    if (s && this.kept.post && s.near < 36) {
      p.frame(s.x, s.y, s.z, s.yaw);
      p.push(1.59, 1.64, 1.58, -0.24, -0.46, 0.09);
      p.add(MESH.BOX, 0, 0, 0, 1.05, 0.68, 0.04, PAPER);
      p.add(MESH.BOX, -0.19, 0, 0.025, 0.34, 0.45, 0.02, RED);
      p.add(MESH.BALL, -0.19, 0.06, 0.05, 0.11, 0.11, 0.02, GOLD, MAT.GLOW, 0, 0.7);
      for (let j = 0; j < 3; j++) p.add(MESH.BOX, 0.2, -j * 0.09, 0.04, 0.28, 0.022, 0.014, INK);
      p.add(MESH.BALL, 0, 0.22, 0.04, 0.05, 0.05, 0.05, GOLD);
      p.pop();
    }
    if (!a || this.visit) return;
    if (a.court) { a.court.guest(p, P, t); return; }
    if (a === this.grep) {
      person(p, P.x, P.y, P.z, P.yaw, PLAYER, { t, pose: "sit", attend: 1, attendYaw: 0 });
      return;
    }
    person(p, P.x, P.y + 0.06, P.z, P.yaw, PLAYER, { t, pose: "sit", nod: 0.25 });
    const u = this.bite == null ? 0 : Math.min(1, (t - this.bite) / 2);
    p.frame(P.x, P.y, P.z, P.yaw);
    kilim(p, 0, 0.34, 0, 1.48, 2.05, 0.32, 0.04);
    p.add(MESH.CYL, 0, 0.11, 0.78, 0.73, 0.08, 0.73, PAPER);
    p.push(0, 0.19 + 0.66 * Math.sin(u * Math.PI), 0.77 - 0.46 * Math.sin(u * Math.PI));
    p.add(MESH.BOX, 0, 0, 0, 0.75, 0.025, 0.025, INK);
    if (u < 0.55) [INK, PAPER, INK, RED].forEach((c, i) => p.add(MESH.BALL, i * 0.13 - 0.2, 0, 0, 0.08, 0.07, 0.08, c));
    p.pop();
  }
}

export function cliffStart() { return LIGHT.at(4.6, -6.2); }
