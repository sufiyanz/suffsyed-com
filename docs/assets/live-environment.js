// Live essay environments: small generator programs on a seeded, pausable clock.
// A program yields millisecond delays. Virtual time only advances while the page
// and the environment are visible, so a returning reader never meets a burst of catch-up.
// Painted programs register frame functions; the clock then follows animation frames.

function seeded(seed) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, seed | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function mountLive(host, program, {reduced = false, seed = reduced ? 7 : Date.now(), data = {}, geometry = null} = {}) {
  const random = seeded(seed), threads = [], paused = new Set(), frames = new Set(), handlers = new Map();
  const root = document.createElement("div");
  let now = 0, order = 0, timer = 0, raf = 0, last = 0, stepping = false, live = false, disposed = false, resting = false;
  let box = {width: host.clientWidth, height: host.clientHeight}, resizer = null;
  root.className = "live-root";

  function queue(thread, delay) { thread.due = now + Math.max(0, +delay || 0); thread.order = order++; }
  function spawn(source, delay = 0) {
    const thread = {it: typeof source === "function" ? source() : source, done: false};
    queue(thread, delay); threads.push(thread); plan();
    return {
      get done() { return thread.done; },
      stop() { if (!thread.done) { thread.done = true; try { thread.it.return(); } catch {} } },
    };
  }
  function advance(ms) {
    const end = now + ms;
    stepping = true;
    for (let steps = 0; steps < 20000; steps++) {
      let next = null;
      for (const t of threads) if (!t.done && (!next || t.due < next.due || t.due === next.due && t.order < next.order)) next = t;
      if (resting || !next || next.due > end) break;
      now = next.due;
      try {
        const step = next.it.next();
        if (step.done) next.done = true; else queue(next, step.value);
      } catch (error) { next.done = true; console.warn("Live environment thread stopped", error); }
    }
    stepping = false; now = Math.max(now, end);
    for (let i = threads.length; i--;) if (threads[i].done) threads.splice(i, 1);
  }
  function plan() {
    if (stepping) return;
    clearTimeout(timer); timer = 0; cancelAnimationFrame(raf); raf = 0;
    if (!live || paused.size) return;
    if (frames.size) { raf = requestAnimationFrame(render); return; }
    let due = Infinity;
    for (const t of threads) if (!t.done && t.due < due) due = t.due;
    if (due < Infinity) timer = setTimeout(tick, Math.max(24, due - now));
  }
  function tick() {
    const time = performance.now();
    advance(Math.min(1000, time - last)); last = time; plan();
  }
  function render(time) {
    raf = 0;
    advance(Math.max(0, Math.min(100, time - last))); last = time; paint(); plan();
  }
  function paint() {
    for (const frame of frames) {
      try { frame(now); } catch (error) { frames.delete(frame); console.warn("Live environment frame stopped", error); }
    }
  }
  function emit(name, detail) {
    for (const handler of handlers.get(name) || []) {
      try { handler(detail); } catch (error) { console.warn(`Live environment ${name} handler stopped`, error); }
    }
  }
  function pause(reason) {
    if (disposed || paused.has(reason)) return;
    paused.add(reason); host.dataset.livePaused = ""; plan();
  }
  function resume(reason) {
    if (disposed || !paused.delete(reason) || paused.size) return;
    delete host.dataset.livePaused; last = performance.now(); plan();
  }
  const visibility = () => document.hidden ? pause("hidden") : resume("hidden");
  const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
    for (const entry of entries) entry.isIntersecting ? resume("offscreen") : pause("offscreen");
  }) : null;

  const stage = {
    root, random, reduced, spawn, data,
    get now() { return now; },
    // Reduced motion holds the composition at the first moment a program marks as telling.
    rest() { if (reduced) resting = true; },
    pick: list => list[Math.floor(random() * list.length)],
    between: (min, max) => min + random() * (max - min),
    el(tag, className, text, parent = root) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      parent?.append(node);
      return node;
    },
    trim(parent, max) { while (parent.childElementCount > max) parent.firstElementChild.remove(); },
    // Painted programs: draw on animation frames at the host's size, aware of the papers above.
    frame(fn) { frames.add(fn); plan(); return () => { frames.delete(fn); plan(); }; },
    size(cap = 1.5) { return {width: box.width, height: box.height, ratio: Math.min(devicePixelRatio || 1, cap)}; },
    geometry() { return geometry?.() ?? null; },
    on(name, fn) { if (!handlers.has(name)) handlers.set(name, new Set()); handlers.get(name).add(fn); },
    // Typed by a person: uneven keys, a breath after punctuation.
    *type(nodes, text, min = 28, max = 76) {
      const outs = [].concat(nodes).map(node => node.appendChild(document.createTextNode("")));
      for (const character of text) {
        for (const out of outs) out.data += character;
        yield stage.between(min, max) + (/[,.;:?!]/.test(character) ? stage.between(90, 240) : character === " " ? stage.between(0, 50) : 0);
      }
    },
    // Streamed by a model: a word or three at a time.
    *stream(nodes, text, min = 34, max = 110) {
      const outs = [].concat(nodes).map(node => node.appendChild(document.createTextNode(""))), words = text.match(/\S+\s*/g) || [];
      for (let i = 0; i < words.length;) {
        const chunk = words.slice(i, i += 1 + Math.floor(random() * 3)).join("");
        for (const out of outs) out.data += chunk;
        yield stage.between(min, max);
      }
    },
  };

  let timing;
  try { timing = program(stage) || {}; }
  catch (error) { observer?.disconnect(); throw error; }
  advance(reduced ? timing.snapshot ?? 30000 : timing.prefill ?? 0);
  host.replaceChildren(root);
  if (frames.size && typeof ResizeObserver === "function") {
    resizer = new ResizeObserver(() => {
      const width = host.clientWidth, height = host.clientHeight;
      if (width === box.width && height === box.height) return;
      box = {width, height}; emit("resize", box);
      if (reduced) paint();
    });
    resizer.observe(host);
  }
  if (reduced) {
    for (const t of threads) try { t.it.return(); } catch {}
    threads.length = 0; host.dataset.liveReduced = "";
    paint();
  } else {
    live = true; last = performance.now();
    document.addEventListener("visibilitychange", visibility);
    observer?.observe(host);
    if (document.hidden) pause("hidden"); else plan();
    root.animate?.([{opacity: 0}, {opacity: 1}], {duration: 480, easing: "ease-out"});
  }
  return {
    pause, resume,
    signal(name, detail) { if (!disposed) emit(name, detail); },
    // An environment that hands the papers in names the point, in host pixels, where a sheet leaves it.
    source() { return disposed ? null : timing.source?.() ?? null; },
    dispose() {
      if (disposed) return;
      disposed = true; live = false; clearTimeout(timer); cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", visibility); observer?.disconnect(); resizer?.disconnect();
      for (const t of threads) try { t.it.return(); } catch {}
      threads.length = 0; frames.clear(); handlers.clear();
      try { timing.dispose?.(); } catch (error) { console.warn("Live environment could not be released", error); }
      delete host.dataset.livePaused; delete host.dataset.liveReduced;
    },
  };
}
