// Studio of one. One designer walks all three paths to sovereignty without a handoff:
// the terminal on the left is the work, the ledger on the right records what shipped.

const SPIN = "·✢✳✶✻✽✻✶✳✢";
const PATHS = ["brand", "product", "intelligence"];
const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven"];
const VERBS = ["Considering", "Composing", "Weighing", "Shaping"];
// The three environments the designer keeps from the contact sheet.
const KEEP = [6, 17, 33];

// [path, script, ledger entry: what shipped, how it was once done, how it is done now]
// U prompt · ~ think · R read · A write · B run · E edit · T todos · x tick · G generate · K keep · . say · C concepts
const WORK = [
  [-1, `U|pull the key ideas out of my future designers essay
R|essays/future-designers.md|124
C`],
  [0, `U|show my mark in forty environments
~|Imagining|3
G|mark × 40 environments|signage · packaging · motion · app icons, from the studio library
.|Forty environments from one mark and the studio library.
U|keep the embossed one, the night sign and the favicon. cut the rest.
K|embossed · night sign · favicon
A|brand/kit|Wrote 3 files to brand/kit`,
  ["One mark, forty environments. Three kept, thirty-seven cut.", "8–12 designers · 4–6 weeks", "one designer · a few minutes"]],
  [1, `U|if project management were invented today, what would it be?
~|Reimagining|4
.|Not Gantt charts and standups. An agent that attends the meetings, updates the tasks and writes the status without being asked.
U|build it
T|Attend the meetings|Update the tasks|Write the status|Deploy
A|agent/attend.ts|Wrote 48 lines to agent/attend.ts
x
E|agent/tasks.ts|12|board.move(ticket, column);|tasks.update(meeting.decisions);
x
A|agent/status.ts|Wrote 36 lines to agent/status.ts
x
B|npm test|Tests: 21 passed, 21 total
B|vercel deploy --prod|Ready · production in 41s
x`,
  ["Project management, invented today.", "Gantt charts and standups", "an agent that attends, updates and reports"]],
  [2, `U|rewrite this error for developers who aren't hardware experts
R|logs/train.log|1|torch.OutOfMemoryError: CUDA out of memory. Tried to allocate 2.00 GiB
~|Translating|3
E|runtime/errors.py|88|"CUDA out of memory. Tried to allocate {size}"|"This GPU is full. It needed {size} more."|"Try a smaller batch, or free memory first."
B|gh pr create --reviewer runtime|Opened a pull request for the runtime team
.|Same facts, in words a developer can act on. The runtime team reviews it like any other change.`,
  ["A GPU memory error in plain words, opened for the runtime team.", "CUDA out of memory", "This GPU is full. Try a smaller batch."]],
];

export default function studio(s) {
  const {el, between, random} = s, concepts = s.data.concepts || [];
  const head = el("div", "live-head"), strip = el("span", "tty-tabs", null, head);
  el("b", null, "studio", strip);
  const meta = el("span", "tty-meta", null, head);
  const tabs = PATHS.map(name => {
    const node = el("span", "tty-tab", null, strip), glyph = el("i", null, "·", node);
    el("span", null, name, node);
    return {node, glyph};
  });
  const left = el("div", "live-left"), log = el("div", "live-log", null, left);
  const status = el("div", "tty-status", null, left);
  const statusGlyph = el("i", null, "✻", status), verb = el("span", "tty-verb", null, status), meter = el("span", null, null, status);
  const prompt = el("div", "tty-prompt", null, left);
  el("i", null, ">", prompt);
  const typed = el("span", null, null, prompt), input = el("span", null, null, typed);
  el("span", "terminal-cursor", null, typed);
  const right = el("div", "live-right"), ledger = el("div", "ledger", null, el("div", "live-log", null, right));
  const foot = el("div", "ledger-foot", null, right);

  const spinning = new Set();
  const spin = (node, rate) => { node.rate = rate; node.phase = random() * 10 | 0; spinning.add(node); };
  s.spawn(function* () {
    for (let frame = 0; ; frame++) {
      for (const node of spinning) if (frame % node.rate === 0) node.textContent = SPIN[(frame / node.rate + node.phase) % 10];
      yield 120;
    }
  });
  const clock = () => { const now = new Date(); return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`; };
  s.spawn(function* () {
    for (;;) {
      const text = `1 designer · 0 handoffs · ${clock()}`;
      if (meta.textContent !== text) meta.textContent = text;
      yield 1000;
    }
  });
  let shipped = 0;
  const tally = () => { foot.textContent = `${shipped} shipped · 0 approvals`; };
  tally();
  function mark(i, state) {
    const tab = tabs[i];
    tab.node.dataset.state = state; spinning.delete(tab.glyph);
    if (state === "running") spin(tab.glyph, 2); else tab.glyph.textContent = state === "done" ? "✓" : "·";
  }

  let meterThread = null, elapsed = 0, tokens = 0;
  function work(on, restored) {
    meterThread?.stop(); meterThread = null;
    spinning.delete(statusGlyph);
    status.classList.toggle("on", on);
    if (!on) return;
    elapsed = restored ? between(20, 60) * 1000 | 0 : 0; tokens = between(200, 700);
    verb.textContent = s.pick(VERBS) + "…";
    spin(statusGlyph, 1);
    meterThread = s.spawn(function* () {
      for (;; elapsed += 250, tokens += between(3, 42)) {
        meter.textContent = ` (${elapsed / 1000 | 0}s · ↑ ${tokens < 1000 ? tokens | 0 : (tokens / 1000).toFixed(1) + "k"} tokens)`;
        yield 250;
      }
    });
  }
  function line(kind, glyph, text) {
    const node = el("div", "tty-line " + kind, null, log);
    el("i", null, glyph, node);
    s.trim(log, 44);
    return el("span", null, text, node);
  }
  function tool(name, arg) {
    const body = line("tty-tool run", "⏺", null);
    el("b", null, name, body);
    if (arg) body.append(`(${arg})`);
    return body.parentNode;
  }
  const ok = node => node.classList.replace("run", "ok");

  // The ledger: one row per path, opened when the work starts and settled when it ships.
  function open(name) {
    const row = el("div", "ledger-row", null, ledger), top = el("header", null, null, row), glyph = el("i", null, null, top);
    el("span", null, name, top);
    const time = el("small", null, null, top);
    spin(glyph, 2);
    s.trim(ledger, 4);
    return {row, glyph, time};
  }
  function settle(entry) { spinning.delete(entry.glyph); entry.glyph.textContent = "✓"; entry.time.textContent = clock(); }
  function* close(entry, [say, once, now]) {
    settle(entry);
    shipped++; tally();
    yield* s.stream(el("p", null, null, entry.row), say, 40, 110);
    yield between(300, 520);
    const before = el("div", "ledger-once", null, entry.row);
    el("i", null, "once", before);
    const was = el("span", null, once, before);
    yield between(600, 900);
    was.classList.add("struck");
    yield between(500, 800);
    const after = el("div", "ledger-now", null, entry.row);
    el("i", null, "now", after);
    yield* s.type(el("span", null, null, after), now, 24, 56);
  }

  let cells = [], todo = null;
  function* step(code, restored) {
    const parts = code.split("|"), [op, a, b, c] = parts;
    if (op === "U") {
      if (!restored) {
        s.root.classList.add("typing");
        yield* s.type(input, a, 30, 84);
        yield between(300, 650);
        input.textContent = "";
        s.root.classList.remove("typing");
      }
      line("tty-user", ">", a);
      work(true, restored);
      yield between(600, 1000);
    } else if (op === "~") {
      verb.textContent = a + "…";
      yield b * between(850, 1150);
    } else if ("RAB".includes(op)) {
      const node = tool({R: "Read", A: "Write", B: "Bash"}[op], a);
      yield between(800, 1700) + (op === "B" ? 900 : 0);
      ok(node);
      line("tty-out", "⎿", op === "R" ? `Read ${b} line${b === "1" ? "" : "s"}` : b);
      if (c) line("tty-diff", "", `1 ${c}`);
      yield between(500, 900);
    } else if (op === "E") {
      const [, path, at, old, ...add] = parts, node = tool("Update", path);
      yield between(900, 1800);
      ok(node);
      line("tty-out", "⎿", `Updated ${path} with ${add.length} addition${add.length === 1 ? "" : "s"} and 1 removal`);
      line("tty-diff tty-del", "", `${at} - ${old}`);
      add.forEach((text, i) => line("tty-diff tty-add", "", `${+at + i} + ${text}`));
      yield between(600, 1000);
    } else if (op === "T") {
      const items = parts.slice(1);
      ok(tool("Update Todos"));
      items.forEach((item, i) => line("tty-out", i ? "" : "⎿", "☐ " + item));
      todo = {items, done: 0};
      yield between(700, 1100);
    } else if (op === "x") {
      ok(tool("Update Todos"));
      line("tty-out tty-done", "⎿", "☒ " + todo.items[todo.done++]);
      yield between(500, 900);
    } else if (op === "G") {
      // A contact sheet: the same mark, placed in forty different environments.
      const node = tool("Generate", a), grid = el("div", "ledger-grid", null, log);
      s.trim(log, 44);
      cells = [];
      for (let i = 0; i < 40; i++) {
        const cell = el("i", null, null, grid);
        cell.dataset.tone = random() * 4 | 0;
        cell.style.setProperty("--x", `${random() * 10 | 0}px`);
        cell.style.setProperty("--y", `${random() * 6 | 0}px`);
        cells.push(cell);
        yield between(40, 120);
      }
      ok(node);
      line("tty-out", "⎿", b);
      yield between(500, 900);
    } else if (op === "K") {
      const cut = cells.map((_, i) => i).filter(i => !KEEP.includes(i)), node = tool("Keep", "3 of 40");
      for (let i = cut.length; i > 1; i--) { const j = random() * i | 0; [cut[i - 1], cut[j]] = [cut[j], cut[i - 1]]; }
      for (const i of cut) { cells[i].classList.add("cut"); yield between(16, 44); }
      for (const i of KEEP) cells[i].classList.add("kept");
      ok(node);
      line("tty-out", "⎿", a);
      // A reader who prefers stillness sees the judgment: three kept out of forty.
      if (!restored) s.rest();
      yield between(900, 1400);
    } else if (op === ".") {
      const body = line("tty-say", "⏺", null);
      yield between(140, 320);
      yield* s.stream(body, a, 40, 120);
      yield between(500, 900);
    } else if (op === "C") {
      // The essay's own ideas become the studio's charter.
      const body = line("tty-say", "⏺", null), charter = open("charter");
      charter.row.classList.add("flow-concepts");
      yield* s.stream(body, `${COUNT[concepts.length] || concepts.length} ideas carry the essay:`, 40, 120);
      for (const [i, label] of concepts.entries()) {
        yield between(220, 460);
        const number = String(i + 1).padStart(2, "0");
        line("tty-concept", "", `${number}  ${label}`);
        el("span", null, number, el("div", null, null, charter.row)).after(label);
      }
      settle(charter);
      yield between(500, 900);
    }
  }

  function* play([path, script, entry], history) {
    if (path >= 0) {
      tabs.forEach((tab, i) => tab.node.toggleAttribute("data-active", i === path));
      mark(path, "running");
    }
    const row = path >= 0 ? open(PATHS[path]) : null;
    for (const code of script.split("\n")) {
      if (history) for (const _ of step(code, true)); else yield* step(code);
    }
    work(false);
    if (row) { yield* close(row, entry); mark(path, "done"); }
  }

  // The studio opens on its charter; the first path is already being typed.
  for (const _ of play(WORK[0], true));
  let current = 1;
  s.spawn(function* () {
    for (;;) {
      yield* play(WORK[current]);
      yield between(2400, 4200);
      current = current % (WORK.length - 1) + 1;
    }
  });
  return {prefill: between(900, 1800), snapshot: 60000};
}
