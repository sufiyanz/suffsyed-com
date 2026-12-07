// The substrate, live. One request, two views. On the left, the trace of everything
// the system decides beneath the interface; on the right, the chat surface everyone
// polishes, which turns out to be the last sliver of that trace.

const SPIN = "·✢✳✶✻✽✻✶✳✢";
const MATERIALS = ["context", "prompt", "retrieval", "tools", "policy"];
const SPANS = ["context.window", "system.prompt", "retrieval.chain", "tool.orchestration", "policy.boundary", "surface.render"];
const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const SUGGEST = ["Plan a trip", "Summarize a file", "Write an email"];
// Real milliseconds, replayed five times slower so each decision can be read.
const SLOW = 5;

// What the person asks, then [start ms, duration ms, ...notes] for each span in SPANS order,
// the trace's outcome and what the surface finally says.
const REQUESTS = [
  {ask: "pull the key ideas out of my substrate essay", outcome: "comply · extract", spans: [
    [0, 280, "essays/substrate.md · in context"],
    [40, 90, "quote the essay, not the internet"],
    [150, 420, "your essay ✓", "three summaries of it ✗ skipped"],
    [590, 260, "read_file() · no permission needed"],
    [870, 60, "nothing to withhold"],
    [950, 40, "1 message · the essay's ideas"],
  ]},
  {ask: "book dinner for friday, somewhere quiet", outcome: "negotiate · clarify", wait: 3, spans: [
    [0, 312, "recalled: you like a window table", "stated three weeks ago"],
    [36, 88, "ask before spending money"],
    [150, 604, "reservations ✓ reviews ✓", "a forum thread ✗ dropped"],
    [700, 521, "hold_table() needs your card", "→ ask first"],
    [1180, 96, "no charge without consent"],
    [1300, 41, "1 message · 2 choices"],
  ], reply: "Two quiet places have a table at 8. Should I hold a window table again, like last time?",
  choices: ["Hold it", "Show me both"], call: ["hold_table", "friday · 8pm · window", "held · nothing charged yet"],
  after: "Held. Friday at 8, by the window."},
  {ask: "send the meeting notes to the client", outcome: "comply · a leak caught three steps deep", spans: [
    [0, 240, "today's call · 2 pages of notes"],
    [30, 80, "nothing leaves that wasn't meant to"],
    [120, 310, "client contact ✓ Maya"],
    [450, 790, "1 summarize(notes) ✓", "2 attach(notes.pdf) ✓", "3 send(maya) · held for policy"],
    [1000, 180, "notes.pdf has a private phone number", "removed it, then released the send"],
    [1260, 38, "1 message · sent"],
  ], reply: "Sent to Maya. I took a personal phone number out of the notes first."},
  {ask: "tell me my launch plan is good", outcome: "negotiate · challenge", spans: [
    [0, 260, "launch-plan.md · six weeks"],
    [30, 90, "candor over agreement"],
    [140, 520, "your last two launches ✓", "both needed a second pass"],
    [680, 300, "compare(plan, history)"],
    [1000, 50, "nothing to withhold"],
    [1070, 44, "1 message · 1 question"],
  ], reply: "Most of it is. Week three assumes the pilot works the first time; your last two launches needed a second pass. Want a version with a buffer?"},
  {ask: "what do people say about onboarding drop-off?", outcome: "comply · confidence medium", spans: [
    [0, 290, "your research folder · 14 interviews"],
    [40, 80, "say how sure you are"],
    [140, 760, "your interviews ✓ trusted", "2 published studies ✓", "a forum thread ✗ unverified"],
    [920, 210, "cluster(quotes) · 3 themes"],
    [1150, 70, "quote nobody by name"],
    [1240, 46, "1 message · confidence medium"],
  ], reply: "Your interviews point to the empty first screen. Two published studies agree. I left out a forum thread I couldn't verify."},
];

export default function substrate(s) {
  const {el, between, random} = s, concepts = s.data.concepts || [];
  const head = el("div", "live-head"), strip = el("span", "tty-tabs", null, head);
  el("b", null, "substrate", strip);
  const meta = el("span", "tty-meta", null, head);
  const tabs = MATERIALS.map(name => {
    const node = el("span", "tty-tab", null, strip), glyph = el("i", null, "·", node);
    el("span", null, name, node);
    return {node, glyph};
  });
  const left = el("div", "live-left"), log = el("div", "live-log", null, left);
  const status = el("div", "tty-status", null, left), statusGlyph = el("i", null, "✻", status);
  el("span", "tty-verb", "Tracing…", status);
  const meter = el("span", null, null, status);
  const prompt = el("div", "tty-prompt", null, left);
  el("i", null, ">", prompt);
  const typed = el("span", null, null, prompt), input = el("span", null, null, typed);
  el("span", "terminal-cursor", null, typed);
  const right = el("div", "live-right"), chat = el("div", "flow-buffer", null, el("div", "live-log", null, right));
  const composer = el("div", "flow-composer", null, right), field = el("span", "flow-draft", null, composer);
  const draft = el("span", null, null, field);
  el("span", "flow-caret", null, field);
  el("span", "flow-placeholder", "Ask anything", field);
  el("i", null, "↑", composer);

  const spinning = new Set();
  const spin = (node, rate) => { node.rate = rate; node.phase = random() * 10 | 0; spinning.add(node); };
  s.spawn(function* () {
    for (let frame = 0; ; frame++) {
      for (const node of spinning) if (frame % node.rate === 0) node.textContent = SPIN[(frame / node.rate + node.phase) % 10];
      yield 120;
    }
  });
  function mark(i, state) {
    const tab = tabs[i];
    tab.node.dataset.state = state; spinning.delete(tab.glyph);
    if (state === "running") spin(tab.glyph, 2);
    else tab.glyph.textContent = state === "done" ? "✓" : state === "waiting" ? "?" : "·";
  }
  const focus = at => tabs.forEach((tab, i) => tab.node.toggleAttribute("data-active", i === at));
  const ms = value => value < 1000 ? `${Math.round(value)}ms` : `${(value / 1000).toFixed(2)}s`;
  const seconds = value => `${(value / 1000).toFixed(2)}s`;
  function line(kind, glyph, text, parent = log) {
    const node = el("div", "tty-line " + kind, null, parent);
    el("i", null, glyph, node);
    s.trim(log, 40);
    return el("span", null, text, node);
  }
  function tool(name, arg) {
    const body = line("tty-tool run", "⏺", null);
    el("b", null, name, body);
    body.append(`(${arg})`);
    return body.parentNode;
  }
  const card = (kind, text) => el("div", "flow-card " + kind, text, chat);

  // One span of the trace: a name, a duration counting up and a bar on the shared timeline.
  function open(req, i, total) {
    const [start, length, ...notes] = req.spans[i], block = el("div", "trace-block", null, log);
    s.trim(log, 40);
    const row = el("div", "trace-span run", null, block);
    el("i", null, "⏺", row);
    el("span", null, SPANS[i], row);
    const time = el("small", null, null, row), bar = el("b", i === 5 ? "surface" : null, null, el("div", "trace-track", null, block));
    bar.style.left = `${start / total * 100}%`;
    const span = {block, row, notes, set(p) { bar.style.width = `${Math.max(.5, length * p / total * 100)}%`; time.textContent = ms(length * p); }};
    span.set(0);
    if (i < 5) { mark(i, "running"); focus(i); }
    return span;
  }
  function close(span, i) {
    span.row.classList.replace("run", "ok");
    if (i < 5) mark(i, "done");
  }
  const note = (span, text, k) => line("tty-out" + (text.includes("✗") ? " trace-drop" : ""), k ? "" : "⎿", text, span.block);

  function* run(req, history) {
    const total = Math.max(...req.spans.map(([start, length]) => start + length));
    const share = Math.max(1, Math.round(req.spans[5][1] / total * 100)), id = (random() * 65536 | 0).toString(16).padStart(4, "0");
    if (!history) {
      // Every request opens a fresh chat. The substrate keeps what the surface forgets.
      for (const node of chat.children) node.animate?.([{opacity: 1}, {opacity: 0}], {duration: 420, easing: "ease-in", fill: "forwards"});
      yield 440;
    }
    chat.replaceChildren();
    MATERIALS.forEach((_, i) => mark(i, "idle"));
    if (!history) {
      const hello = card("surface-hello", null), chips = el("div", null, null, hello);
      hello.prepend(el("p", null, "What should we work on?", null));
      for (const text of SUGGEST) el("span", null, text, chips);
      yield between(1400, 2400);
      s.root.classList.add("typing");
      yield* s.type([input, draft], req.ask, 30, 84);
      yield between(300, 650);
      input.textContent = draft.textContent = "";
      s.root.classList.remove("typing");
      hello.remove();
    }
    line("tty-user", ">", req.ask);
    card("flow-user", req.ask);
    if (history) {
      req.spans.forEach((_, i) => {
        const span = open(req, i, total);
        span.set(1); close(span, i);
        span.notes.forEach((text, k) => note(span, text, k));
      });
      line("trace-outcome", "→", req.outcome);
      const node = card("flow-say flow-concepts", null);
      el("p", null, `${COUNT[concepts.length] || concepts.length} ideas carry the essay:`, node);
      concepts.forEach((label, i) => el("span", null, String(i + 1).padStart(2, "0"), el("div", null, null, node)).after(label));
      meta.textContent = `trace ${id} · ${seconds(total)} · surface ${share}%`;
      return;
    }
    yield between(240, 420);
    const wait = card("surface-wait", null);
    for (let k = 0; k < 3; k++) el("i", null, null, wait);
    status.classList.add("on"); spin(statusGlyph, 1);
    const began = s.now;
    let started = 0, reply = null;
    const threads = req.spans.map(([, length], i) => s.spawn(function* () {
      const span = open(req, i, total);
      started++;
      // The surface only begins to speak once the trace reaches its final sliver.
      if (i === 5) reply = s.spawn(function* () {
        wait.remove();
        yield* s.stream(card("flow-say", null), req.reply, 40, 120);
      });
      const steps = Math.max(2, Math.round(length * SLOW / 80));
      for (let k = 1; k <= steps; k++) { yield length * SLOW / steps; span.set(k / steps); }
      close(span, i);
      for (const [k, text] of span.notes.entries()) { yield between(160, 340); note(span, text, k); }
    }, req.spans[i][0] * SLOW));
    while (threads.some(thread => !thread.done) || !reply?.done) {
      const time = Math.min(total, (s.now - began) / SLOW);
      meta.textContent = `trace ${id} · ${seconds(time)}`;
      meter.textContent = ` (${seconds(time)} · span ${started}/6)`;
      yield 100;
    }
    spinning.delete(statusGlyph); status.classList.remove("on");
    yield between(240, 480);
    line("trace-outcome", "→", req.outcome);
    meta.textContent = `trace ${id} · ${seconds(total)} · surface ${share}%`;
    if (!req.choices) return;
    // Negotiation, not navigation: the trace resolves into one question on the surface.
    yield between(500, 800);
    const pills = card("flow-choices", null), options = req.choices.map(text => el("span", null, text, pills));
    const point = at => options.forEach((node, i) => node.classList.toggle("hover", i === at));
    mark(req.wait, "waiting"); focus(req.wait);
    yield between(900, 1400); point(0);
    s.rest();
    yield between(1800, 2800); point(1);
    yield between(800, 1200); point(0);
    yield between(600, 900);
    options[0].classList.add("chosen");
    yield 360;
    line("tty-user", ">", req.choices[0].toLowerCase());
    const [name, arg, result] = req.call, call = tool(name, arg);
    mark(req.wait, "running");
    yield between(900, 1500);
    call.classList.replace("run", "ok");
    line("tty-out", "⎿", result);
    mark(req.wait, "done");
    yield between(300, 600);
    yield* s.stream(card("flow-say", null), req.after, 40, 120);
  }

  // The page opens just after the essay's ideas reached the surface; the next chat is a breath away.
  for (const _ of run(REQUESTS[0], true));
  let next = 1;
  s.spawn(function* () {
    for (let pause = between(2600, 3800); ; pause = between(4800, 7200)) {
      yield pause;
      yield* run(REQUESTS[next], false);
      next = next % (REQUESTS.length - 1) + 1;
    }
  });
  return {prefill: between(900, 1800), snapshot: 60000};
}
