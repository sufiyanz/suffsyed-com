import {Paper, createPaperRenderer} from "./paper.js";
import {createPrint} from "./paper-prints.js";
import {mountLive} from "./live-environment.js";

const FLAT = "Flat paper preview — 3D rendering is unavailable. All three sheets can still be moved and read.";

for (const study of document.querySelectorAll("[data-paper-study]")) {
  initializeStudy(study).catch(error => unavailable(study, error));
}

// The home masthead stays in view. Over the study it wears the room's colours; once the study has passed beneath it,
// it takes the page's, turning quickly so the change reads as crossing an edge rather than as the room changing.
const masthead = document.querySelector(".gallery-masthead"), mastheadStudy = document.querySelector("[data-paper-study]");
if (masthead && mastheadStudy) {
  let past = null, turning = 0;
  const mast = () => {
    const now = mastheadStudy.getBoundingClientRect().bottom <= masthead.offsetHeight + 1;
    if (now === past) return;
    // A page restored below the study simply opens with the page's colours.
    if (past !== null || now) {
      masthead.dataset.turning = past === null ? "instant" : "";
      clearTimeout(turning);
      turning = setTimeout(() => masthead.removeAttribute("data-turning"), 400);
    }
    past = now;
    masthead.toggleAttribute("data-past-study", now);
  };
  addEventListener("scroll", mast, {passive: true});
  addEventListener("resize", mast);
  mast();
}

// Without the papers, the study returns to one ordinary screen of native sheets.
function unavailable(study, error) {
  study.removeAttribute("data-paper-segments");
  study.dataset.paperFailed = "";
  const notice = study.querySelector("[data-paper-notice]");
  notice.dataset.noticeKind = "error";
  notice.textContent = "The interactive papers could not be opened. The original sheets and reading links remain available.";
  console.warn("Research papers unavailable", error);
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (start, end, p) => { const t = clamp((p - start) / (end - start), 0, 1); return t * t * (3 - 2 * t); };
// Progress of [x and angle, y, lift, bend]. A dealt sheet arrives high and curved and lays itself down as it slows;
// a swept sheet peels up first and then leaves at speed; a gathered sheet arcs home.
const curves = {
  in: p => [1 - (1 - p) ** 3, 1 - (1 - p) ** 4, smooth(.15, 1, p), smooth(.1, .85, p)],
  out: p => [p * p, p ** 3, 1 - (1 - p) ** 3, 1 - (1 - p) ** 3],
  home: p => Array(4).fill(p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
};
// Each sheet keeps its own sideways line, so the three never travel as one block.
const drift = {cover: 36, diagram: -26, notes: 14};
// An environment that hands the sheets in: one every gap ms, each rising for rise ms and then flying to rest.
const FEED = {gap: 700, rise: 520, fly: 860};

async function initializeStudy(study) {
  if (study.hasAttribute("data-paper-ready")) return;
  study.dataset.paperSegments = "";
  // The page keeps the reader's place itself. Before this script runs the study is a single screen, so a browser
  // restoring Back or reload would clamp the place, and Safari's scroll anchoring would then carry it off the essay.
  // Safari can return to a page without its history state, so the place is kept in session storage, under the
  // history entry where the browser names one and under the address otherwise.
  history.scrollRestoration = "manual";
  const placeKeys = () => [window.navigation?.currentEntry?.key, location.href].filter(Boolean).map(key => `paper-place:${key}`);
  const returning = ["back_forward", "reload"].includes(performance.getEntriesByType("navigation")[0]?.type);
  let place = null;
  try {
    const kept = Number(placeKeys().map(key => sessionStorage.getItem(key)).find(value => value !== null));
    if (returning && kept > 0) place = kept;
  } catch {}
  if (place !== null) scrollTo({top: place, behavior: "instant"});
  addEventListener("pagehide", () => {
    try { for (const key of placeKeys()) sessionStorage.setItem(key, String(scrollY)); } catch {}
  });
  const notes = JSON.parse(study.querySelector("#research-notes").textContent);
  const stage = study.querySelector("[data-note-stage]");
  const field = study.querySelector(".note-field");
  const layer = study.querySelector("[data-paper-layer]");
  const canvas = study.querySelector("[data-paper-canvas]");
  const read = study.querySelector("[data-note-read]");
  const next = study.querySelector("[data-note-next]");
  const title = study.querySelector("[data-note-title]");
  const notice = study.querySelector("[data-paper-notice]");
  const live = study.querySelector("[data-note-announcement]");
  const coverElement = study.querySelector(".note-cover img");
  const diagramElement = study.querySelector("[data-environment-diagram]");
  const liveHost = study.querySelector("[data-live-environment]");
  const fallback = liveHost.querySelector("[data-live-concepts]");
  // A room may light its desk: a soft pool beneath the environment's own text, placed round the resting fan.
  const lamp = document.createElement("div");
  lamp.className = "paper-lamp"; lamp.setAttribute("aria-hidden", "true");
  liveHost.before(lamp);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const forced = matchMedia("(forced-colors: active)");
  await Promise.all([document.fonts.ready, diagramElement.decode(), coverElement.decode()]);
  const fonts = {
    display: getComputedStyle(title).fontFamily,
    body: getComputedStyle(study.querySelector(".note-abstract")).fontFamily,
    reading: getComputedStyle(study.querySelector(".paper-quotation")).fontFamily,
    technical: getComputedStyle(study.querySelector(".note-paper-top")).fontFamily,
    headingWeight: getComputedStyle(study.querySelector(".note-paper--diagram .study-heading")).fontWeight,
  };
  const sheets = ["cover", "diagram", "notes"].map(kind => ({
    kind, native: study.querySelector(`[data-paper-native][data-sheet="${kind}"]`),
    grip: study.querySelector(`[data-paper-grip="${kind}"]`),
    shadow: study.querySelector(`[data-paper-shadow="${kind}"]`),
    model: null, print: null, quiet: 0, awake: true, rest: null, restPrint: null, clip: null, feed: null, layer: 0,
  }));
  const byKind = new Map(sheets.map(sheet => [sheet.kind, sheet]));
  let order = ["notes", "diagram", "cover"].map(kind => byKind.get(kind));
  let active = byKind.get("cover"), renderer = null, initialized = false;
  let selected = 0, requested = 0, frame = 0, previousTime = 0, accumulator = 0;
  // Flights keep the rooms' time: it stands still while the page is out of sight, so a sheet still in the air
  // resumes where it was, in step with the environment that handed it in.
  let unseen = 0, hiddenAt = document.hidden ? performance.now() : null;
  const clock = (time = performance.now()) => (hiddenAt ?? time) - unseen;
  let pointer = null, keyboardLift = false;
  let liveEnvironment = null, environmentProgram = null;
  // The conductor's phases: away (no sheets on the desk) → wait (the new room is up, its sheets held off)
  // → in (dealing) → rest → out (sweeping) → away. Scrolling only ever changes which essay is requested.
  let phase = "away", heading = 1, lastBand = 0, cue = 0, slow = 0, waiting = null, interacted = false, drawn = NaN;
  let travel = 0, pinTop = 0, studyTop = 0, segment = 1;
  const flights = new Map(), cache = new Map();
  const reduced = () => reduce.matches || forced.matches;
  const still = () => phase === "rest" && !flights.size;
  const enter = value => { phase = study.dataset.paperPhase = value; };
  const poseOf = model => ({x: model.pose.x, y: model.pose.y, angle: model.pose.angle, lift: model.lift, bend: model.bend});
  // While the stage is pinned the sheets stay put on screen, so they measure the page as if it had stopped scrolling.
  const paperScroll = () => scrollY - clamp(scrollY - studyTop - pinTop, 0, travel);
  const band = (y = scrollY) => clamp(Math.floor((y - studyTop - pinTop) / segment), 0, notes.length - 1);
  const anchor = index => travel && index ? studyTop + pinTop + (index + .5) * segment : studyTop;
  const viewport = () => ({width: document.documentElement.clientWidth, height: innerHeight, scroll: paperScroll()});
  const sceneLayout = () => notes[selected].environment.layout[innerWidth <= 700 ? "mobile" : "desktop"];

  function measure() {
    const style = getComputedStyle(stage), sticky = style.position === "sticky";
    pinTop = sticky ? -parseFloat(style.top) || 0 : 0;
    studyTop = study.getBoundingClientRect().top + scrollY;
    travel = sticky ? Math.max(0, study.offsetHeight - stage.offsetHeight) : 0;
    segment = travel / notes.length || 1;
  }
  function home() {
    const box = field.getBoundingClientRect(), layout = sceneLayout();
    return {x: box.x + box.width * layout.anchorX, y: box.y + paperScroll() + box.height * layout.anchorY};
  }
  // Where resting sheets may lie: inside the window's edges, below the environment's own heading and clear of the toolbar.
  // A room whose heading keeps to its own column lets the sheets rise to the top of the field, or above it toward the
  // masthead; a room may also let them down past the field's foot, over the toolbar's row.
  function room() {
    const box = field.getBoundingClientRect(), layout = sceneLayout();
    return {left: 14, right: document.documentElement.clientWidth - 14,
      top: box.top + (layout.roomTop ?? 60), bottom: box.bottom - (layout.roomBottom ?? 12)};
  }
  function fitPaper(width, x, y, options, keepVisible) {
    const view = viewport(), {left, right, top, bottom} = room();
    let model = new Paper(width, width * 1.4142857, x, y, options);
    model.view = view;
    function bounds() {
      const points = model.outline();
      return {left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
        top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y))};
    }
    let b = bounds();
    const scale = Math.min(1, (right - left) / (b.right - b.left), Math.max(180, bottom - top) / (b.bottom - b.top));
    if (scale < 1) {
      model = new Paper(width * scale, width * scale * 1.4142857, x, y, options);
      model.view = view; b = bounds();
    }
    if (keepVisible) {
      const dx = b.left < left ? left - b.left : b.right > right ? right - b.right : 0;
      const dy = b.top < top ? top - b.top : b.bottom > bottom ? bottom - b.bottom : 0;
      const correction = 1 - (options.baseZ + 10) / 1000;
      model.reset(x + dx * correction, y + dy * correction);
    }
    return model;
  }
  function restack() {
    const at = home(), narrow = innerWidth <= 700, layout = sceneLayout();
    order = ["notes", "diagram", "cover"].map(kind => byKind.get(kind));
    active = byKind.get("cover");
    // Sheets let down over the toolbar's row keep clear of the read link: the fan slides left rather than shrinking.
    const link = read.getBoundingClientRect(), clear = layout.roomBottom < 0 && link.width > 0;
    const place = (sheet, width, slide) => {
      const pose = layout[sheet.kind], w = width * pose.scale;
      return [w, at.x + slide + pose.x * width, at.y + pose.y * width, {baseZ: 12 + order.indexOf(sheet) * 20, angle: pose.angle * Math.PI / 180}];
    };
    // The three sheets are sized together: the whole fan grows until one of its edges meets the room.
    let width = Math.min(560, innerWidth * (narrow ? .8 : .42)) * layout.paperScale, slide = 0;
    for (let pass = 0; pass < 3; pass++) {
      const view = viewport(), limit = room();
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (const sheet of sheets) {
        const [w, x, y, options] = place(sheet, width, 0);
        const model = new Paper(w, w * 1.4142857, x, y, options);
        model.view = view;
        for (const point of model.outline()) {
          left = Math.min(left, point.x); right = Math.max(right, point.x);
          top = Math.min(top, point.y); bottom = Math.max(bottom, point.y);
        }
      }
      slide = clear && bottom > link.top - 8 ? Math.min(0, link.left - 24 - right) : 0;
      left += slide; right += slide;
      const centre = {x: at.x + slide, y: at.y - view.scroll};
      const fit = Math.min(1,
        (centre.x - limit.left) / Math.max(1, centre.x - left), (limit.right - centre.x) / Math.max(1, right - centre.x),
        (centre.y - limit.top) / Math.max(1, centre.y - top), (limit.bottom - centre.y) / Math.max(1, bottom - centre.y));
      if (fit > .998) break;
      width = Math.max(120, width * fit * .998);
    }
    for (const sheet of sheets) {
      const [w, x, y, options] = place(sheet, width, slide);
      sheet.model = fitPaper(w, x, y, options, sheet.kind === "cover");
      sheet.native.style.width = `${sheet.model.width}px`; sheet.native.style.height = `${sheet.model.height}px`;
      sheet.quiet = 0; sheet.awake = true; sheet.clip = sheet.feed = null; sheet.layer = 0;
    }
    updateActiveSheet(); frameLive();
    for (const sheet of sheets) { sheet.rest = {...sheet.model.pose}; sheet.restPrint = footprint(sheet); }
  }
  // The environment's columns live in the margins the resting papers leave free.
  function frameLive() {
    const box = liveHost.getBoundingClientRect();
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const sheet of sheets) for (const point of sheet.model.outline()) {
      left = Math.min(left, point.x); right = Math.max(right, point.x); top = Math.min(top, point.y); bottom = Math.max(bottom, point.y);
    }
    const room = {left: Math.round(left - box.left), right: Math.round(box.right - right)};
    liveHost.style.setProperty("--fan-left", `${room.left}px`);
    liveHost.style.setProperty("--fan-right", `${room.right}px`);
    liveHost.dataset.liveColumns = [room.left >= 240 && "left", room.right >= 260 && "right"].filter(Boolean).join(" ");
    // The lamp's pool leans toward the light and has faded out by the masthead; its box never reaches past the window.
    const desk = field.getBoundingClientRect(), toward = notes[selected].environment.lighting.direction;
    const rx = (right - left) * 1.05, cx = (left + right) / 2 + toward[0] * rx * .1, cy = (top + bottom) / 2;
    const ry = Math.min((bottom - top) * .7, (cy - desk.top + 20) / .96);
    const x0 = Math.max(0, cx - rx), x1 = Math.min(document.documentElement.clientWidth, cx + rx);
    Object.assign(lamp.style, {left: `${x0 - desk.left}px`, top: `${cy - ry - desk.top}px`, width: `${x1 - x0}px`, height: `${2 * ry}px`});
    for (const [key, value] of Object.entries({x: cx - x0, y: ry, rx, ry})) lamp.style.setProperty(`--lamp-${key}`, `${value.toFixed(1)}px`);
  }
  // Where each sheet lies on the environment: an oriented rectangle in the host's own pixels.
  function footprint(sheet, box = liveHost.getBoundingClientRect()) {
    const angle = sheet.model.pose.angle, cos = Math.cos(angle), sin = Math.sin(angle);
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const point of sheet.model.outline()) {
      const u = point.x * cos + point.y * sin, v = point.y * cos - point.x * sin;
      minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const u = (minU + maxU) / 2, v = (minV + maxV) / 2;
    return {x: u * cos - v * sin - box.left, y: u * sin + v * cos - box.top, width: maxU - minU, height: maxV - minV, angle};
  }
  // Until the sheets settle, an environment composes around where they will rest rather than chasing them in flight.
  function environmentGeometry() {
    const box = liveHost.getBoundingClientRect(), view = viewport();
    for (const sheet of sheets) sheet.model.view = view;
    return {width: box.width, height: box.height, sheets: sheets.map(sheet => phase === "rest"
      ? {kind: sheet.kind, resting: !sheet.awake && !sheet.model.grab, ...footprint(sheet, box)}
      : {kind: sheet.kind, resting: false, ...sheet.restPrint})};
  }
  function updateActiveSheet() {
    for (const sheet of sheets) sheet.grip.toggleAttribute("data-active", sheet === active);
    study.dataset.activeSheet = active.kind;
  }
  measure();
  restack();
  function useFlat(error) {
    renderer = null; canvas.hidden = true; study.dataset.paperMode = "flat";
    notice.dataset.noticeKind = "paper";
    notice.textContent = FLAT;
    console.warn("Paper renderer unavailable", error);
  }
  try { renderer = createPaperRenderer(canvas, active.model); }
  catch (error) { useFlat(error); }

  function mountEnvironment(program, note = notes[selected]) {
    liveEnvironment?.dispose(); liveEnvironment = null;
    environmentProgram = program;
    if (program && !forced.matches) {
      try {
        liveEnvironment = mountLive(liveHost, program, {
          reduced: reduce.matches, geometry: environmentGeometry,
          data: {title: note.title, concepts: note.concepts.map(concept => concept.label)},
        });
        study.dataset.environmentRenderer = "live";
        return;
      } catch (error) { console.warn("Live environment stopped; its key concepts remain", error); }
    }
    liveHost.replaceChildren(fallback);
    study.dataset.environmentRenderer = "static";
  }
  function draw() {
    if (!initialized) return;
    const view = viewport();
    drawn = view.scroll;
    for (const sheet of sheets) sheet.model.view = view;
    const flat = !renderer || forced.matches;
    study.dataset.paperMode = flat ? "flat" : "webgl";
    canvas.hidden = flat;
    const lighting = notes[selected].environment.lighting, shade = lighting.shadow?.strength ?? 1;
    if (!flat) renderer.draw(order, lighting);
    for (const [rank, sheet] of order.entries()) {
      const model = sheet.model, outline = model.outline();
      const left = Math.min(...outline.map(p => p.x)), top = Math.min(...outline.map(p => p.y));
      const right = Math.max(...outline.map(p => p.x)), bottom = Math.max(...outline.map(p => p.y));
      Object.assign(sheet.grip.style, {left: `${left}px`, top: `${top}px`, width: `${Math.max(1, right - left)}px`, height: `${Math.max(1, bottom - top)}px`, zIndex: 40 + rank});
      sheet.grip.style.setProperty("--paper-hit", `polygon(${outline.map(p => `${(p.x - left).toFixed(1)}px ${(p.y - top).toFixed(1)}px`).join(",")})`);
      const angle = model.pose.angle * 180 / Math.PI;
      // Visible pieces move by transform alone, so dealing and sweeping never register as layout shifts.
      if (flat) {
        // Keep the HTML fallback in the same print coordinates as the canvas texture.
        sheet.native.style.width = "420px"; sheet.native.style.height = `${420 * 1.4142857}px`;
        Object.assign(sheet.native.style, {left: "0", top: "0", zIndex: 31 + rank,
          transform: `translate(${model.pose.x}px,${model.pose.y - view.scroll}px) translate(-50%,-50%) rotate(${angle}deg) scale(${model.width / 420})`});
      }
      // A sheet being fed in carries its shadow under it, faint until it nears the desk, where the shadow lies at rest.
      const z = Math.max(0, model.pose.z), feed = sheet.feed ?? 0, scale = mix(1, 1 / (1 - model.pose.z / 1000), feed);
      const fall = (15 + z * .2) / lighting.direction[2];
      Object.assign(sheet.shadow.style, {
        width: `${model.width}px`, height: `${model.height}px`,
        transform: `translate(${view.width / 2 + (model.pose.x - view.width / 2) * scale - model.width / 2 - lighting.direction[0] * fall}px,${view.height / 2 + (model.pose.y - view.scroll - view.height / 2) * scale - model.height / 2 - lighting.direction[1] * fall}px) rotate(${angle}deg) scale(${.98 * scale})`,
        filter: `blur(${12 + z * .2}px)`, opacity: `${Math.max(.06, .15 - z * .0008) * shade * (1 - feed)}`,
      });
    }
  }
  // Scripted flights move each sheet rigidly; the cloth simulation only answers the changing bend and height.
  function fly(time) {
    let landed = false;
    for (const [sheet, flight] of flights) {
      const {from, to} = flight, model = sheet.model;
      let p = clamp((time - flight.start) / flight.duration, 0, 1);
      if (flight.kind === "feed") {
        // A fed sheet rises out of the environment's slot until its foot clears the line, lifts off towards the reader
        // and lays itself down at rest. Positions are planned on screen; its depth sets the scale it is seen at.
        const view = model.view, t = time - flight.start, cx = view.width / 2, cy = view.height / 2, half = model.height / 2;
        const s0 = 1 / (1 - (model.baseZ + from.lift) / 1000), s1 = 1 / (1 - model.baseZ / 1000);
        if (t < flight.rise) {
          model.place(from.x, mix(from.y, view.scroll + cy + (flight.line - view.scroll - cy) / s0 - half, smooth(0, flight.rise, t)), from.angle, from.lift);
          continue;
        }
        p = clamp((t - flight.rise) / FEED.fly, 0, 1);
        const e = curves.home(p)[0], arc = Math.sin(Math.PI * p), s = Math.exp(mix(Math.log(s0), Math.log(s1), e) + .08 * arc);
        // It lifts off in an arc, though never so high that its head slips beneath the masthead.
        const y = mix(flight.line - view.scroll - half * s0 - cy, (to.y - view.scroll - cy) * s1, e);
        const up = Math.min(40 * arc, Math.max(0, cy + y - half * s - flight.ceiling));
        sheet.clip = null; sheet.feed = 1 - smooth(.2, 1, p);
        model.bend = 10 * arc;
        model.place(cx + mix((from.x - cx) * s0, (to.x - cx) * s1, e) / s, view.scroll + cy + (y - up) / s,
          mix(from.angle, to.angle, e), 1000 * (1 - 1 / s) - model.baseZ);
      } else {
        const [along, down, rise, curl] = curves[flight.kind](p);
        model.bend = mix(from.bend, to.bend, curl);
        model.place(mix(from.x, to.x, along), mix(from.y, to.y, down), mix(from.angle, to.angle, along),
          mix(from.lift, to.lift, rise) + (flight.kind === "home" ? 30 * Math.sin(Math.PI * p) : 0));
      }
      if (p === 1) {
        flights.delete(sheet); sheet.quiet = 0; sheet.awake = true; landed = true;
        if (flight.kind !== "out") { sheet.feed = null; sheet.layer = 0; }
      }
    }
    if (!landed || flights.size) return;
    if (phase === "out") { enter("away"); conduct(); return; }
    if (phase === "in") enter("rest");
    study.removeAttribute("data-paper-flight");
  }
  function animate(time) {
    frame = 0;
    if (document.hidden || !initialized) return;
    const elapsed = previousTime ? Math.min((time - previousTime) / 1000, .05) : 1 / 60;
    previousTime = time;
    const view = viewport();
    for (const sheet of sheets) sheet.model.view = view;
    fly(clock(time));
    accumulator += elapsed;
    const motions = new Map(sheets.map(sheet => [sheet, 0]));
    const calm = reduced();
    while (accumulator >= 1 / 120) {
      for (const sheet of sheets) {
        if (sheet.awake || sheet.model.grab || flights.has(sheet)) motions.set(sheet, Math.max(motions.get(sheet), sheet.model.step(1 / 120, calm)));
      }
      accumulator -= 1 / 120;
    }
    for (const sheet of sheets) {
      sheet.quiet = motions.get(sheet) < .012 ? sheet.quiet + 1 : 0;
      sheet.awake = !calm && (flights.has(sheet) || !!sheet.model.grab || sheet.quiet < 10);
    }
    draw();
    const held = sheets.some(sheet => sheet.model.grab), moving = flights.size > 0 || sheets.some(sheet => sheet.awake);
    study.dataset.paperState = held ? "held" : moving ? "settling" : "resting";
    if (!moving) previousTime = 0;
    else if (!frame) frame = requestAnimationFrame(animate);
  }
  function wake(sheet = null) {
    if (sheet) { sheet.quiet = 0; sheet.awake = true; }
    if (!frame && !document.hidden && initialized) {
      study.dataset.paperState = sheets.some(s => s.model.grab) ? "held" : "settling";
      frame = requestAnimationFrame(animate);
    }
  }
  function finish(cancel = false) {
    const captured = pointer;
    pointer = null; keyboardLift = false;
    for (const sheet of sheets) {
      if (sheet.model.grab || cancel && phase === "rest") { sheet.model.release(performance.now(), cancel || reduced()); keep(sheet); wake(sheet); }
      sheet.grip.setAttribute("aria-pressed", "false");
    }
    if (captured && captured.sheet.grip.hasPointerCapture(captured.id)) captured.sheet.grip.releasePointerCapture(captured.id);
  }
  // A thrown sheet glides to rest where it can still be picked up (its glide decays at 3.8/s).
  function keep(sheet) {
    const pose = sheet.model.pose, edge = 16, view = viewport();
    const x = clamp(pose.x + pose.vx / 3.8, edge, view.width - edge);
    const y = clamp(pose.y + pose.vy / 3.8, view.scroll + edge, view.scroll + view.height - edge);
    if (reduced()) { pose.x = x; pose.y = y; }
    else { pose.vx = (x - pose.x) * 3.8; pose.vy = (y - pose.y) * 3.8; }
  }
  function focusSheet(sheet, center = false) {
    if (active !== sheet) finish(true);
    active = sheet;
    order = [...order.filter(item => item !== sheet), sheet];
    for (const [rank, item] of order.entries()) { item.model.baseZ = 12 + rank * 20; wake(item); }
    if (center) {
      const box = field.getBoundingClientRect();
      const at = box.top >= 0 && box.top < innerHeight / 2 ? home() : {x: innerWidth / 2, y: paperScroll() + innerHeight / 2};
      sheet.model.pose.x = at.x; sheet.model.pose.y = at.y;
    }
    updateActiveSheet(); draw(); wake(sheet);
  }
  // Escape: the sheets arc back to where this essay laid them.
  function gather() {
    if (!still()) return;
    finish(true);
    if (!travel || scrollY - studyTop - pinTop > travel || band() !== selected) scrollTo({top: anchor(selected), behavior: "instant"});
    const before = new Map(sheets.map(sheet => [sheet, {...poseOf(sheet.model), z: sheet.model.pose.z}]));
    restack();
    live.textContent = "The three research sheets are back on the desk.";
    if (reduced()) { draw(); return; }
    const now = clock();
    for (const sheet of sheets) {
      const from = before.get(sheet);
      from.lift = from.z - sheet.model.baseZ; from.bend = 0;
      sheet.model.reset(from.x, from.y, from.angle, from.lift);
      flights.set(sheet, {kind: "home", start: now, duration: 800, from, to: {...sheet.rest, lift: 0, bend: 0}});
    }
    study.dataset.paperFlight = "";
    draw(); wake();
  }
  // An environment that hands the sheets in names its slot: a line in the page, and how wide a sheet is seen there.
  // It may also set its own pace: how long each sheet takes to rise, and how long the next waits behind it.
  function feedSource() {
    const source = renderer && !reduced() ? liveEnvironment?.source() : null, box = liveHost.getBoundingClientRect();
    return source?.width > 1 ? {x: box.left + source.x, y: box.top + source.y + paperScroll(), width: source.width,
      rise: source.rise > 0 ? source.rise : FEED.rise, gap: source.gap > 0 ? source.gap : FEED.gap} : null;
  }
  // Hold every sheet just past the edge it will be dealt from, raised and curved, ready to be laid down;
  // or, where the environment hands them in, upright inside its slot, seen at the slot's depth and hidden below its line.
  function offstage(source = feedSource()) {
    const view = viewport(), cx = view.width / 2, cy = view.scroll + view.height / 2;
    study.dataset.paperFlight = "";
    // Where the resting stack covers the slot, each sheet rises in front of those handed in before it, as it will land
    // on them; elsewhere sheets in hand keep their depth order, so one lifting away passes in front of the next.
    const crowded = source && sheets.some(({model, rest}) => {
      const k = 1 / (1 - model.baseZ / 1000), x = cx + (rest.x - cx) * k, y = cy + (rest.y - cy) * k;
      return Math.abs(x - source.x) < (model.width * k + source.width) / 2 + 24
        && y + model.height * k / 2 > source.y - source.width * model.height / model.width - 24 && y - model.height * k / 2 < source.y + 24;
    });
    for (const sheet of sheets) {
      const {model, rest, kind} = sheet, reach = .5 * Math.hypot(model.width, model.height) + 90, s = source && source.width / model.width;
      model.bend = source ? 0 : 12;
      if (source) model.reset(view.width / 2 + (source.x - view.width / 2) / s,
        view.scroll + view.height / 2 + (source.y - view.scroll - view.height / 2) / s + model.height / 2 + 8, 0, 1000 * (1 - 1 / s) - model.baseZ);
      else model.reset(rest.x - heading * drift[kind] * 1.4, heading > 0 ? view.scroll + view.height + reach : view.scroll - reach,
        rest.angle - heading * drift[kind] / 400, 140);
      sheet.clip = source ? source.y : null; sheet.feed = source ? 1 : null;
      sheet.layer = source ? crowded ? 1 + order.indexOf(sheet) : 1 : 0;
    }
  }
  // The bottom sheet lands first and the cover last, each laying itself down onto the room. Sheets held inside an
  // environment are fed out of it one at a time, and the environment is told when each will rise.
  function deal() {
    clearTimeout(cue); cue = 0;
    // Nothing is dealt to a page no one can see: a room opened out of sight holds its sheets until it is looked at.
    if (document.hidden) { if (phase !== "wait") enter("wait"); return; }
    settle();
    study.removeAttribute("data-environment-leaving");
    study.setAttribute("aria-busy", "false");
    enter("in");
    study.dataset.paperFlight = "";
    const source = feedSource(), feeds = [], ceiling = (masthead?.offsetHeight || 0) + 12;
    if (source && !flights.size && sheets.every(sheet => sheet.clip != null)) offstage(source);
    const now = clock();
    ["notes", "diagram", "cover"].forEach((kind, i) => {
      const sheet = byKind.get(kind), from = poseOf(sheet.model), to = {...sheet.rest, lift: 0, bend: 0};
      if (sheet.clip == null) flights.set(sheet, {kind: "in", start: now + i * 120, duration: 1000, from, to});
      else {
        const delay = feeds.length * (source?.gap ?? FEED.gap), rise = source?.rise ?? FEED.rise;
        feeds.push({delay, rise, ratio: sheet.model.height / sheet.model.width});
        flights.set(sheet, {kind: "feed", start: now + delay, line: sheet.clip, rise, ceiling, from, to});
      }
    });
    liveEnvironment?.signal("deal", {feeds});
    if (reduced()) fly(Infinity);
    draw(); wake();
  }
  // The top sheet goes first. They leave the way the page is travelling, while the room behind them dims;
  // a sheet still rising out of an environment sinks back into it.
  function sweep() {
    for (const sheet of sheets) lift(sheet);
    finish(true);
    clearTimeout(cue); cue = 0;
    enter("out");
    study.dataset.paperFlight = study.dataset.environmentLeaving = "";
    study.setAttribute("aria-busy", "true");
    const now = clock(), view = viewport();
    let rank = 0;
    for (const kind of ["cover", "diagram", "notes"]) {
      const sheet = byKind.get(kind);
      if (flights.get(sheet)?.start > now) { flights.delete(sheet); continue; }
      const from = poseOf(sheet.model), reach = .5 * Math.hypot(sheet.model.width, sheet.model.height) + 90;
      flights.set(sheet, {kind: "out", start: now + rank++ * 65, duration: 560, from, to: sheet.clip != null ? {...from, y: from.y + sheet.model.height + 8} : {
        x: from.x + heading * drift[kind], y: heading > 0 ? view.scroll - reach : view.scroll + view.height + reach,
        angle: from.angle + heading * drift[kind] / 500, lift: 90, bend: 8,
      }});
    }
    if (!flights.size) { enter("away"); conduct(); }
    else wake();
  }
  function conceptNodes(concepts) {
    return concepts.map((concept, index) => {
      const item = document.createElement("li"), link = document.createElement("a");
      const number = document.createElement("span"), label = document.createElement("span"), source = document.createElement("span");
      number.className = "concept-number"; number.setAttribute("aria-hidden", "true"); number.textContent = String(index + 1).padStart(2, "0");
      label.textContent = concept.label;
      source.className = "concept-source"; source.setAttribute("aria-hidden", "true"); source.textContent = "↗";
      link.href = concept.sources[0].url; link.append(number, label, source);
      const summary = document.createElement("p"); summary.textContent = concept.summary;
      item.append(link, summary);
      return item;
    });
  }
  // The toolbar follows the scroll at once, even while the previous sheets are still leaving.
  function position(index) {
    const note = notes[index];
    study.querySelector("[data-note-position]").textContent = `${index + 1} of ${notes.length}`;
    next.setAttribute("aria-label", `Essay ${index + 1} of ${notes.length}. Show the next essay`);
    read.href = note.url;
    read.setAttribute("aria-label", `Read ${note.title}`);
  }
  function updateNative(note, index, cover) {
    title.textContent = note.title; title.href = read.href = note.url;
    study.querySelector("[data-note-heading]").textContent = note.title;
    study.querySelector("[data-note-summary]").textContent = note.description;
    study.querySelector("[data-note-quote]").textContent = study.querySelector("[data-paper-quote]").textContent = note.passage.text;
    for (const link of study.querySelectorAll("[data-note-source], [data-paper-source]")) link.href = note.passage.url;
    study.querySelector("[data-passage-label]").textContent = `Passage ${String(note.passage.no).padStart(2, "0")} / ${note.passage.sectionTitle}`;
    study.querySelector("[data-passage-count]").textContent = `${note.passage.words} words / unabridged`;
    read.setAttribute("aria-label", `Read ${note.title}`);
    study.querySelector("[data-note-number]").textContent = String(index + 1).padStart(2, "0");
    study.querySelector("[data-note-time]").textContent = `${note.minutes} min read`;
    study.querySelector("[data-note-description]").textContent = note.description;
    if (coverElement.getAttribute("src") !== note.cover) {
      coverElement.removeAttribute("srcset");
      coverElement.src = note.cover; coverElement.width = cover.naturalWidth; coverElement.height = cover.naturalHeight;
    }
    coverElement.alt = note.coverAlt;
    const environment = note.environment;
    for (const kind of ["cover", "diagram", "notes"]) study.style.setProperty(`--paper-${kind}`, environment.palette[kind + "Paper"]);
    document.documentElement.dataset.essayEnvironment = environment.id;
    document.documentElement.dataset.environmentKind = environment.kind;
    const colors = {background: "background", ink: "ink", muted: "muted", rule: "rule", dock: "dock", pencil: "pencil"};
    for (const [key, property] of Object.entries(colors)) {
      document.documentElement.style.setProperty(`--environment-${property}`, environment.palette[key]);
    }
    liveHost.dataset.liveKind = environment.kind;
    const {lamp: light, shadow} = environment.lighting;
    study.toggleAttribute("data-lamp", !!light);
    if (light) { lamp.style.setProperty("--lamp-color", light.color); lamp.style.setProperty("--lamp-strength", light.strength); }
    for (const sheet of sheets) sheet.shadow.style.background = shadow?.color ?? "";
    fallback.replaceChildren(...note.concepts.map((concept, i) => {
      const item = document.createElement("li"), number = document.createElement("span");
      number.textContent = String(i + 1).padStart(2, "0"); item.append(number, concept.label);
      return item;
    }));
    study.querySelector("[data-key-concepts]").replaceChildren(...conceptNodes(note.concepts));
    diagramElement.src = environment.diagram; diagramElement.alt = environment.diagramCaption;
    const heading = study.querySelector("[data-diagram-title]");
    heading.replaceChildren();
    environment.diagramTitle.forEach((line, i) => {
      if (i) heading.append(document.createElement("br"));
      heading.append(document.createTextNode(line));
    });
    study.querySelector("[data-diagram-caption]").textContent = environment.diagramCaption;
    study.querySelector("[data-diagram-accessible-title]").textContent = environment.diagramTitle.join(" ");
    study.querySelector("[data-diagram-accessible-caption]").textContent = environment.diagramCaption;
    study.querySelector("[data-diagram-source]").href = environment.sources[0].url;
    const sources = study.querySelector("[data-diagram-sources]");
    sources.replaceChildren(...environment.sources.map(source => {
      const item = document.createElement("li"), link = document.createElement("a");
      link.href = source.url; link.textContent = source.label; item.append(link);
      return item;
    }));
    const list = study.querySelector("[data-note-words]");
    list.replaceChildren();
    note.terms.forEach(term => {
      const item = document.createElement("li"), link = document.createElement("a");
      link.href = term.url; link.textContent = term.term;
      item.append(link, ` — ${term.count} occurrences`); list.append(item);
    });
    for (const sheet of sheets) sheet.grip.setAttribute("aria-label", `Lift and move the ${sheet.kind} sheet for ${note.title}`);
  }
  function imageAt(url) {
    const image = new Image(); image.src = url;
    return image.decode().then(() => image);
  }
  // One request per essay: its cover, its diagram and its environment program, kept once loaded.
  function load(index) {
    let entry = cache.get(index);
    if (entry) return entry;
    const note = notes[index], inline = !initialized && index === 0;
    entry = {value: null, inline};
    entry.promise = Promise.all([
      inline ? coverElement : imageAt(note.cover),
      inline ? diagramElement : imageAt(note.environment.diagram),
      import(note.environment.program).catch(error => {
        console.warn("Live environment unavailable; its key concepts remain", error);
        return null;
      }),
    ]).then(([cover, diagram, module]) => (entry.value = {cover, diagram, program: module?.default}));
    entry.promise.catch(() => { if (cache.get(index) === entry) cache.delete(index); });
    cache.set(index, entry);
    return entry;
  }
  // Only once the reader is moving: the requested essay, which loads while its predecessor is swept away, and its
  // neighbours, so the next room is ready before it is reached.
  function prefetch(center) {
    if (!interacted) return;
    for (const index of [center, center + 1, center - 1]) if (index >= 0 && index < notes.length) load(index);
  }
  function settle() {
    clearTimeout(slow); slow = 0;
    if (notice.dataset.noticeKind === "loading") { notice.dataset.noticeKind = "paper"; notice.textContent = renderer ? "" : FLAT; }
  }
  // Moves the desk one step towards the requested essay. Called again whenever a step completes or the request changes.
  function conduct() {
    if (requested === selected && initialized) {
      if (phase === "out" || phase === "away") deal();
      return;
    }
    if (phase === "rest" || phase === "in") {
      if (!reduced()) { sweep(); return; }
      finish(true); enter("away");
    }
    if (phase === "out") return;
    if (phase === "wait") {
      clearTimeout(cue); cue = 0;
      if (!reduced()) {
        study.dataset.environmentLeaving = "";
        study.setAttribute("aria-busy", "true");
        enter("out");
        cue = setTimeout(() => { if (phase === "out") { enter("away"); conduct(); } }, 560);
        return;
      }
      enter("away");
    }
    const entry = load(requested);
    if (!entry.value) {
      if (waiting !== entry) {
        waiting = entry;
        entry.promise.then(() => { if (waiting === entry) { waiting = null; conduct(); } },
          error => { if (waiting === entry) { waiting = null; throw error; } }).catch(fail);
      }
      if (initialized && !slow) slow = setTimeout(() => { notice.dataset.noticeKind = "loading"; notice.textContent = "Opening the essay…"; }, 180);
      return;
    }
    waiting = null;
    const first = !initialized;
    try { swap(requested, entry.value); }
    catch (error) { cache.delete(requested); fail(error); return; }
    if (reduced()) { enter("rest"); wake(); return; }
    // The room arrives on its own first; the sheets follow once it has begun to breathe.
    enter("wait");
    cue = setTimeout(() => { if (phase === "wait") deal(); }, first ? 650 : 300);
  }
  function swap(index, value) {
    const note = notes[index];
    const prints = sheets.map(sheet => createPrint(note, index, sheet.kind, fonts, {cover: value.cover, diagram: value.diagram}));
    settle();
    for (const [i, sheet] of sheets.entries()) {
      sheet.print = prints[i];
      renderer?.texture(sheet.kind, sheet.print.canvas, sheet.print.paperColor);
    }
    selected = index;
    updateNative(note, index, value.cover);
    const first = !initialized;
    if (first) {
      layer.prepend(...sheets.map(sheet => sheet.native));
      for (const sheet of sheets) { sheet.native.inert = true; sheet.grip.hidden = sheet.shadow.hidden = false; }
      study.querySelector("[data-note-accessible]").hidden = false;
      study.querySelector("#paper-help").hidden = false;
      next.hidden = false;
      study.dataset.paperReady = "";
      initialized = true;
    }
    notice.dataset.noticeKind = "paper";
    notice.textContent = renderer ? "" : FLAT;
    restack();
    // The room mounts first: one that hands the sheets in says where they wait.
    mountEnvironment(value.program, note);
    if (!reduced()) offstage();
    study.removeAttribute("data-environment-leaving");
    study.setAttribute("aria-busy", "false");
    if (!first) live.textContent = `Featured essay ${index + 1} of ${notes.length}. ${note.title}. ${note.environment.name}. Three sheets: cover, diagram and reading notes.`;
    const url = new URL(location.href);
    if (index) url.searchParams.set("essay", note.slug);
    else url.searchParams.delete("essay");
    if (url.href !== location.href) history.replaceState(null, "", url);
    // The page's own cover and diagram images now show this essay, so the first essay reloads its own next time.
    if (cache.get(0)?.inline) cache.delete(0);
    draw();
  }
  function fail(error) {
    settle();
    if (!initialized) { unavailable(study, error); measure(); return; }
    console.warn("Essay environment unavailable", error);
    requested = selected; position(selected);
    notice.dataset.noticeKind = "error";
    notice.textContent = "That environment could not be loaded. The current sheets and reading links remain available; try another essay or reload.";
    study.setAttribute("aria-busy", "false");
    conduct();
  }
  function go(index) {
    const target = (index + notes.length) % notes.length;
    interacted = true;
    heading = target >= requested ? 1 : -1;
    requested = lastBand = target;
    if (travel) scrollTo({top: anchor(target), behavior: "instant"});
    position(target); prefetch(target); conduct();
  }

  for (const sheet of sheets) {
    const grip = sheet.grip;
    grip.addEventListener("focus", () => {
      if (!still() || !grip.matches(":focus-visible")) return;
      const box = grip.getBoundingClientRect();
      const outside = box.right < 0 || box.left > innerWidth || box.bottom < 0 || box.top > innerHeight;
      focusSheet(sheet, outside);
    });
    grip.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || !still()) return;
      lift(sheet);
      event.preventDefault(); finish(true); focusSheet(sheet);
      pointer = {sheet, id: event.pointerId};
      grip.setPointerCapture(event.pointerId);
      sheet.model.view = viewport(); sheet.model.pick(event.clientX, event.clientY, performance.now());
      grip.setAttribute("aria-pressed", "true"); wake(sheet);
    });
    grip.addEventListener("pointermove", event => {
      if (!pointer || pointer.sheet !== sheet || event.pointerId !== pointer.id) return;
      sheet.model.move(event.clientX, event.clientY, performance.now()); wake(sheet);
    });
    grip.addEventListener("pointerup", event => { if (pointer?.sheet === sheet && event.pointerId === pointer.id) finish(); });
    for (const name of ["pointercancel", "lostpointercapture"]) {
      grip.addEventListener(name, event => { if (pointer?.sheet === sheet && event.pointerId === pointer.id) finish(true); });
    }
    grip.addEventListener("click", event => event.preventDefault());
    grip.addEventListener("keydown", event => {
      if (event.metaKey || event.altKey || event.ctrlKey) return;
      const distance = event.shiftKey ? 64 : 24;
      const move = {ArrowLeft: [-distance, 0], ArrowRight: [distance, 0], ArrowUp: [0, -distance], ArrowDown: [0, distance]}[event.key];
      const press = event.key === " " || event.key === "Enter";
      if (event.key === "Escape") gather();
      else if (!move && !press) return;
      else if (still() && move) {
        if (sheet.model.grab) sheet.model.move(sheet.model.grab.x + move[0], sheet.model.grab.y + move[1], performance.now());
        else { sheet.model.pose.x += move[0]; sheet.model.pose.y += move[1]; }
        wake(sheet);
      } else if (still()) {
        if (keyboardLift) finish(true);
        else {
          lift(sheet);
          const corner = sheet.model.project(sheet.model.count - 1);
          sheet.model.pick(corner.x, corner.y, performance.now()); keyboardLift = true;
          grip.setAttribute("aria-pressed", "true");
        }
        wake(sheet);
      }
      event.preventDefault();
    });
  }
  // A sheet that has settled on the environment tells it when it is taken up again.
  function lift(sheet) {
    if (phase === "rest" && !sheet.awake && !sheet.model.grab) liveEnvironment?.signal?.("lift", {kind: sheet.kind, ...footprint(sheet)});
  }
  next.addEventListener("click", () => go(requested + 1));
  // While the papers are in view, ← and → turn between essays and Escape gathers the sheets. Safari leaves a clicked
  // button unfocused and focuses its landmark instead, so focus on anything that holds the study still counts.
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    const focus = document.activeElement, box = field.getBoundingClientRect();
    if (focus && !focus.contains(study) && !focus.closest("[data-note-toolbar], [data-paper-grip]")) return;
    if (!initialized || box.bottom <= 0 || box.top >= innerHeight) return;
    const turn = {ArrowLeft: -1, ArrowRight: 1}[event.key];
    if (turn) go(requested + turn);
    else if (event.key === "Escape") gather();
    else return;
    event.preventDefault();
  });
  // Each essay owns one stretch of the pinned scroll; crossing into the next stretch asks for that essay.
  addEventListener("scroll", () => {
    interacted = true;
    if (paperScroll() !== drawn) draw();
    if (travel) {
      const current = band();
      if (current !== lastBand) {
        heading = current > lastBand ? 1 : -1;
        requested = lastBand = current;
        position(current); conduct();
      }
    }
    prefetch(lastBand);
  }, {passive: true});
  let laidOut = `${innerWidth} ${field.offsetHeight}`;
  addEventListener("resize", () => {
    measure();
    // A phone's collapsing toolbar changes the visible height but not the stage's layout.
    const size = `${innerWidth} ${field.offsetHeight}`;
    if (size === laidOut) { draw(); return; }
    laidOut = size;
    finish(true);
    if (phase === "in") enter("rest");
    if (phase === "out") { clearTimeout(cue); cue = 0; enter("away"); }
    flights.clear();
    restack();
    if (phase === "rest") study.removeAttribute("data-paper-flight");
    else if (!reduced()) offstage();
    if (travel && band() !== lastBand) {
      heading = band() > lastBand ? 1 : -1;
      requested = lastBand = band();
      position(requested);
    }
    conduct(); draw(); wake();
  });
  addEventListener("blur", () => finish(true));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      finish(true); cancelAnimationFrame(frame); frame = 0; previousTime = 0; accumulator = 0;
      if (hiddenAt == null) hiddenAt = performance.now();
      return;
    }
    if (hiddenAt != null) unseen += performance.now() - hiddenAt;
    hiddenAt = null;
    // A room first seen now breathes, as it does on arrival, before the sheets it held are dealt.
    if (phase === "wait" && !cue) cue = setTimeout(() => { if (phase === "wait") deal(); }, 650);
    wake();
  });
  addEventListener("pagehide", () => {
    finish(true); cancelAnimationFrame(frame); frame = 0; previousTime = 0; liveEnvironment?.pause("page");
  });
  addEventListener("pageshow", () => { liveEnvironment?.resume("page"); wake(); });
  addEventListener("beforeprint", () => liveEnvironment?.pause("print"));
  addEventListener("afterprint", () => { liveEnvironment?.resume("print"); wake(); });
  for (const media of [reduce, forced]) media.addEventListener("change", () => {
    finish(true); flights.clear(); clearTimeout(cue); cue = 0;
    if (phase === "rest" || phase === "in") {
      enter("rest"); restack();
      study.removeAttribute("data-paper-flight"); study.removeAttribute("data-environment-leaving");
    } else enter("away");
    if (initialized) mountEnvironment(environmentProgram);
    conduct(); draw(); wake();
  });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault(); useFlat(new Error("The WebGL context was lost.")); draw();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    try {
      renderer = createPaperRenderer(canvas, active.model);
      for (const sheet of sheets) renderer.texture(sheet.kind, sheet.print.canvas, sheet.print.paperColor);
      notice.textContent = ""; draw();
    } catch (error) { useFlat(error); draw(); }
  });
  const initial = Math.max(0, notes.findIndex(note => note.slug === new URLSearchParams(location.search).get("essay")));
  // A returning reader resumes their own place; a link to an essay, or a window resized since, opens at its segment.
  if (travel && (place === null ? initial && scrollY < 10 : band(place) !== initial)) scrollTo({top: anchor(initial), behavior: "instant"});
  requested = lastBand = travel ? band() : initial;
  position(requested);
  enter("away");
  conduct();
}
