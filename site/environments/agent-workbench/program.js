// Cowork, live. Every tab is its own Claude Code session in its own PTY.
// The terminal on the left stays the source of truth; Flow's cards on the
// right are the same stream, translated a beat later.

const SPIN = "·✢✳✶✻✽✻✶✳✢";
// Four errands the essay runs between the first coffee and lunch, and the tab where Flow builds itself.
const TABS = ["tokyo", "substack", "deck", "camera", "ship"];
const SHIP = 4;
const VERBS = ["Pondering", "Percolating", "Noodling", "Simmering", "Musing", "Marinating"];

// [tab, steps already in its scrollback when the tab is opened, script]
// U prompt · ~ think · R read · W search · F fetch · A write · B run · T todos · x tick · E edit · ? ask · . say · C concepts
const TURNS = [
  [SHIP, 0, `U|pull the key concepts out of my cowork essay
R|essays/cowork.md|186
~|Synthesizing|3
C|Six ideas carry the essay:`],
  [SHIP, 0, `U|let the skills dropdown double as the model picker
~|Pondering|4
R|src/composer.js|214
R|src/models.js|58
?|Should each tab remember its own model?|Yes, per tab|No, one for all
T|List models under skills|Remember the model per tab|Run the app
E|src/composer.js|12|2|41|menu.append(...skills);|menu.append(...skills, divider(), ...models);
x
E|src/tabs.js|6|0|18||tab.model ??= settings.model;
x
B|npm run tauri dev|VITE ready in 412 ms|Started the app|ready in 412 ms
x
.|The dropdown now lists models under your skills. Each tab keeps its own choice, so every agent runs on the model you picked for it.`],
  [0, 0, `U|find the best flights to tokyo for the last week of march
~|Moseying|3
W|nonstop flights to Tokyo, last week of March
F|google.com/travel/flights|Received 212.4KB (200 OK)
T|Compare nonstop fares|Check arrival times|Shortlist three
x
x
A|notes/tokyo-flights.md|24
x
.|Three nonstop options stand out. The best balance of price and timing lands at Haneda mid-afternoon. The comparison is in tokyo-flights.md.`],
  [1, 2, `U|read my substack and find the thread for my next article
F|substack.com/@suffsyed|Received 96.1KB (200 OK)
~|Ruminating|4
R|notes/ideas.md|41
.|Your essays keep returning to one question: what does it mean when anyone can ship quickly? The thread you have not pulled yet is the software license, and what happens to it when tools dissolve into models.`],
  [SHIP, 0, `U|turn claude's thinking states into cards, with a small animation
~|Percolating|4
R|src/translate.js|96
T|Match thinking states in the stream|Render them as cards|Animate the spinner
E|src/translate.js|9|1|12|const THINKING = /^Thinking/;|const THINKING = /^[·✢✳✶✻✽] (\\w+)…/u;
x
E|src/cards.js|24|0|88||cards.thinking = verb => card("thinking", verb);
x
B|npm test|Tests: 14 passed, 14 total|Ran the tests|14 passed
x
.|Thinking states now arrive as their own cards. The verb comes straight from the stream, so the card says exactly what the terminal says.`],
  [2, 2, `U|build a presentation from my cowork essay
R|essays/cowork.md|186
?|Who is the deck for?|Design leaders|Engineers|Everyone
T|Outline the argument|Write the slides|Add speaker notes
x
A|deck/cowork.md|212|# Access, not capability|# One source. Two views.|# Models, not tools|# Outcomes, not artifacts|# Vision, not execution
x
x
.|Ten slides for design leaders, from the blinking cursor in a black rectangle to the question underneath: what does it mean when anyone can ship quickly?`],
  [3, 1, `U|research a compact camera for street photography
~|Mulling|4
W|compact camera for street photography, reviews
F|dpreview.com/reviews|Received 148.0KB (200 OK)
.|Two directions fit: a fixed 28mm compact for discretion, or a small body with a fast prime if you want room to grow. For the street, I would start with the 28mm.`],
  [SHIP, 0, `U|i don't know rust. why do tabs lose their history on reconnect?
~|Cogitating|5
R|src-tauri/src/pty.rs|162
.|Each tab owns a terminal process. When the window reconnects, it asks that process for its history, but nothing was keeping any. Like a notebook nobody was writing in.
E|src-tauri/src/pty.rs|14|3|27|let output = String::new();|const SCROLLBACK: usize = 32 * 1024;
B|cargo build|Finished \`dev\` profile in 6.21s|Built the Rust side|6.2 s
.|Each tab now keeps its last 32 KB of output, so reconnecting brings the whole conversation back.`],
];

export default function cowork(s) {
  const {el, between, random} = s, concepts = s.data.concepts || [];
  const head = el("div", "live-head"), strip = el("span", "tty-tabs", null, head);
  el("b", null, "flow", strip);
  const clock = el("span", "tty-meta", null, head);
  // Left: the raw PTY. Right: Flow's cards, read from the same buffer.
  const left = el("div", "live-left"), log = el("div", "live-log", null, left);
  const status = el("div", "tty-status", null, left);
  const statusGlyph = el("i", null, "✻", status), verb = el("span", "tty-verb", null, status), meter = el("span", null, null, status);
  const prompt = el("div", "tty-prompt", null, left);
  el("i", null, ">", prompt);
  const typed = el("span", null, null, prompt), input = el("span", null, null, typed);
  el("span", "terminal-cursor", null, typed);
  const right = el("div", "live-right"), cards = el("div", "live-log", null, right);
  const composer = el("div", "flow-composer", null, right);
  el("span", "flow-placeholder", "Message Claude Code", composer);
  const draft = el("span", "flow-draft", null, composer);
  el("i", null, "↑", composer);

  const spinning = new Set();
  const spin = (node, rate) => { node.rate = rate; node.phase = random() * 10 | 0; spinning.add(node); };
  s.spawn(function* () {
    for (let frame = 0; ; frame++) {
      for (const node of spinning) if (frame % node.rate === 0) node.textContent = SPIN[(frame / node.rate + node.phase) % 10];
      yield 120;
    }
  });
  s.spawn(function* () {
    for (;;) {
      const now = new Date(), text = `5 ptys · ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      if (clock.textContent !== text) clock.textContent = text;
      yield 1000;
    }
  });

  const tabs = TABS.map((name, index) => {
    const node = el("span", "tty-tab", null, strip), glyph = el("i", null, null, node);
    el("span", null, name, node);
    const [, resume, script] = TURNS.find(turn => turn[0] === index);
    const pre = !resume ? "idle" : script.split("\n")[resume][0] === "?" ? "waiting" : "running";
    return {node, glyph, pre, stream: el("div", "tty-buffer", null, null), cards: el("div", "flow-buffer", null, null)};
  });
  function mark(tab, state) {
    tab.node.dataset.state = state;
    spinning.delete(tab.glyph);
    if (state === "running") spin(tab.glyph, 2);
    else tab.glyph.textContent = state === "done" ? "✓" : state === "waiting" ? "?" : "·";
  }
  tabs.forEach(tab => mark(tab, tab.pre));

  let tab = null, meterThread = null, elapsed = 0, tokens = 0;
  function work(on) {
    meterThread?.stop(); meterThread = null;
    spinning.delete(statusGlyph);
    status.classList.toggle("on", on);
    if (!on) return;
    spin(statusGlyph, 1);
    meterThread = s.spawn(function* () {
      for (;; elapsed += 250, tokens += between(3, 42)) {
        meter.textContent = ` (${elapsed / 1000 | 0}s · ↑ ${tokens < 1000 ? tokens | 0 : (tokens / 1000).toFixed(1) + "k"} tokens)`;
        yield 250;
      }
    });
  }
  const lag = () => between(140, 320);
  const base = path => path.split("/").pop();
  function line(kind, glyph, text) {
    const node = el("div", "tty-line " + kind, null, tab.stream);
    el("i", null, glyph, node);
    s.trim(tab.stream, 48);
    return el("span", null, text, node);
  }
  function tool(name, arg) {
    const body = line("tty-tool run", "⏺", null);
    el("b", null, name, body);
    if (arg) body.append(`(${arg})`);
    return body.parentNode;
  }
  function card(kind, text) {
    const node = el("div", "flow-card " + kind, text, tab.cards);
    s.trim(tab.cards, 12);
    return node;
  }
  function chip(kind, action, name) {
    const node = card("flow-chip " + kind, null);
    el("span", null, action, node);
    el("b", null, name, node);
    return el("small", null, null, node);
  }

  function* step(code, restored) {
    const parts = code.split("|"), [op, a, b, c, d, e, f] = parts;
    if (op === "U") {
      s.root.classList.add("typing");
      yield* s.type([input, draft], a, 30, 84);
      yield between(300, 650);
      input.textContent = draft.textContent = "";
      s.root.classList.remove("typing");
      line("tty-user", ">", a);
      elapsed = restored ? between(20, 70) * 1000 | 0 : 0; tokens = between(200, 700);
      verb.textContent = s.pick(VERBS) + "…";
      mark(tab, "running"); work(true);
      yield lag();
      card("flow-user", a);
      yield between(600, 1000);
    } else if (op === "~") {
      verb.textContent = a + "…";
      const node = card("flow-think", null), glyph = el("i", null, "✻", node), label = el("span", "tty-verb", a + "…", node);
      spin(glyph, 1);
      yield b * between(850, 1150);
      spinning.delete(glyph); glyph.textContent = "✻";
      label.className = ""; label.textContent = `Thought for ${b}s`;
    } else if ("RWFAB".includes(op)) {
      const [name, arg, action, label, detail, result] = {
        R: ["Read", a, "Read", base(a), `${b} lines`, `Read ${b} lines`],
        W: ["Web Search", `"${a}"`, "Searched", a, "", `Did 1 search in ${between(2, 5) | 0}s`],
        F: ["Fetch", "https://" + a, "Fetched", a, "", b],
        A: ["Write", a, "Created", base(a), `${b} lines`, `Wrote ${b} lines to ${a}`],
        B: ["Bash", a, "", c, d, b],
      }[op];
      const node = tool(name, arg);
      yield lag();
      const small = chip(op === "B" ? "flow-run" : "", action, label);
      yield between(700, 1700) + (op === "B" ? 900 : 0);
      node.classList.replace("run", "ok");
      line("tty-out", "⎿", result);
      // Claude Code previews the head of a new file; here, the essay's own argument.
      if (op === "A" && c) { parts.slice(3).forEach((text, i) => line("tty-diff", "", `${i + 1} ${text}`)); line("tty-diff tty-more", "", `… +${b - parts.length + 3} lines`); }
      small.textContent = detail;
      yield between(500, 1000);
    } else if (op === "T") {
      const items = parts.slice(1);
      tool("Update Todos").classList.replace("run", "ok");
      items.forEach((item, i) => line("tty-out", i ? "" : "⎿", "☐ " + item));
      yield lag();
      const node = card("flow-tasks", null), top = el("header", null, "Tasks", node);
      tab.todo = {items, done: 0, count: el("small", null, `0/${items.length}`, top), rows: items.map(item => el("div", null, item, node))};
      yield between(700, 1100);
    } else if (op === "x") {
      const todo = tab.todo, i = todo.done++;
      tool("Update Todos").classList.replace("run", "ok");
      line("tty-out tty-done", "⎿", "☒ " + todo.items[i]);
      yield lag();
      todo.rows[i].className = "done";
      todo.count.textContent = `${todo.done}/${todo.items.length}`;
      yield between(500, 900);
    } else if (op === "E") {
      const node = tool("Update", a);
      yield lag();
      const small = chip("flow-edit", "Edited", base(a));
      yield between(900, 1800);
      node.classList.replace("run", "ok");
      line("tty-out", "⎿", `Updated ${a} with ${b} addition${b === "1" ? "" : "s"} and ${c} removal${c === "1" ? "" : "s"}`);
      if (e) line("tty-diff tty-del", "", `${d} - ${e}`);
      if (f) line("tty-diff tty-add", "", `${d} + ${f}`);
      el("ins", null, "+" + b, small);
      if (c !== "0") el("del", null, "−" + c, small);
      yield between(600, 1000);
    } else if (op === "?") {
      const options = parts.slice(2);
      work(false); mark(tab, "waiting");
      const ask = line("tty-ask", "?", a), rows = options.map((option, i) => line("tty-option", "", `${i + 1}. ${option}`));
      yield lag();
      const node = card("flow-ask", a), pills = el("div", null, null, node), choices = options.map(option => el("span", null, option, pills));
      const point = at => rows.forEach((row, i) => {
        row.previousSibling.textContent = i === at ? "❯" : "";
        row.parentNode.classList.toggle("pointed", i === at);
        choices[i].classList.toggle("hover", i === at);
      });
      point(0);
      // A reader who prefers stillness sees the moment Flow turns a terminal menu into a click.
      if (!restored) s.rest();
      yield between(1600, 2600); point(1);
      yield between(700, 1100); point(0);
      yield between(600, 900);
      choices[0].classList.add("chosen");
      yield 320;
      for (const row of [ask, ...rows]) row.parentNode.remove();
      tool("User answered").classList.replace("run", "ok");
      line("tty-out", "⎿", `${a} → ${options[0]}`);
      mark(tab, "running"); work(true);
      yield between(700, 1100);
    } else if (op === ".") {
      const body = line("tty-say", "⏺", null);
      yield lag();
      yield* s.stream([body, card("flow-say", null)], a, 40, 120);
      yield between(500, 900);
    } else if (op === "C") {
      // The same ideas the essay's reading notes carry, extracted live.
      const body = line("tty-say", "⏺", null);
      yield lag();
      const node = card("flow-say flow-concepts", null);
      yield* s.stream([body, el("p", null, null, node)], a, 40, 120);
      for (const [i, label] of concepts.entries()) {
        yield between(220, 460);
        const number = String(i + 1).padStart(2, "0");
        line("tty-concept", "", `${number}  ${label}`);
        el("span", null, number, el("div", null, null, node)).after(label);
      }
      yield between(500, 900);
    }
  }

  function* play([index, resume, script], history) {
    const next = tabs[index];
    if (tab !== next) {
      if (tab) delete tab.node.dataset.active;
      tab = next; tab.node.dataset.active = "";
      // Errands open as fresh sessions; the feature tab keeps its whole history.
      if (index !== SHIP) { tab.stream.replaceChildren(); tab.cards.replaceChildren(); }
      log.replaceChildren(tab.stream); cards.replaceChildren(tab.cards);
      if (!s.reduced) for (const column of [log, cards]) column.animate?.([{opacity: 0}, {opacity: 1}], {duration: 360, easing: "ease-out"});
    }
    for (const [i, code] of script.split("\n").entries()) {
      // Opening a busy tab replays its 32 KB scrollback at once, then the session carries on live.
      if (history || i < resume) for (const _ of step(code, true));
      else yield* step(code);
    }
    work(false); mark(next, "done");
    if (index !== SHIP) s.spawn(function* () { yield between(24000, 48000); if (tab !== next) mark(next, next.pre); });
  }

  // The session opens just after Flow has pulled the essay's ideas into view; the next turn is already being typed.
  for (const _ of play(TURNS[0], true));
  let current = 1;
  s.spawn(function* () {
    for (;;) {
      yield* play(TURNS[current]);
      yield between(2400, 4200);
      current = (current + 1) % TURNS.length;
    }
  });
  return {prefill: between(900, 1800), snapshot: 60000};
}
