/* Carino Learn — tests for the GNU terminal UI (js/gnu/term.js) and the
   headline lab (js/gnu/headline.js), in jsdom.
   Run:  scratchpad/jsnode /w/tests/gnu/term.test.js
   Loads sh.js, every cmd-*.js, term.js and headline.js into a jsdom
   window, mounts terminals and drives them with key events. Commands that
   no command file has registered yet get a tiny stand-in, so the UI can be
   tested on its own. */
"use strict";
const fs = require("fs");
const path = require("path");
const { JSDOM } = (() => { try { return require(process.env.JSDOM || "jsdom"); } catch (e) { return require("/s/nm/node_modules/jsdom"); } })();

const root = path.resolve(__dirname, "../..");
let passed = 0;
const failures = [];
function eq(a, e, msg) { const A = JSON.stringify(a), E = JSON.stringify(e); if (A !== E) throw new Error((msg ? msg + ": " : "") + "expected " + E + " got " + A); }
function ok(c, msg) { if (!c) throw new Error(msg || "condition is false"); }
function has(s, sub, msg) { if (String(s).indexOf(sub) < 0) throw new Error((msg ? msg + ": " : "") + JSON.stringify(sub) + " not in " + JSON.stringify(String(s).slice(0, 400))); }
function test(name, fn) {
  try { fn(); passed++; } catch (e) { failures.push(name + "\n     " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join("\n     ") : e)); }
}

function makeWindow() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  const load = (rel) => w.eval(fs.readFileSync(path.join(root, rel), "utf8") + "\n//# sourceURL=" + rel);
  load("js/gnu/sh.js");
  for (const f of fs.readdirSync(path.join(root, "js/gnu")).filter((f) => /^cmd-.*\.js$/.test(f)).sort()) load("js/gnu/" + f);
  // stand-ins for commands not written yet (only in this test window)
  const G = w.GNUSH;
  const stub = (name, fn, flags) => { if (!G.commands[name]) G.register(name, { pkg: "coreutils", summary: name + " (test stand-in)", usage: name, flags: flags || {}, fn }); };
  stub("ls", (ctx) => {
    const ops = ctx.args.filter((a) => a[0] !== "-");
    const long = ctx.args.some((a) => /^-[a-zA-Z]*l/.test(a));
    const dir = ops[0] || ".";
    let names;
    try { names = ctx.fs.readdir(dir).filter((n) => n[0] !== "."); } catch (e) { ctx.err("ls: cannot access '" + dir + "': No such file or directory\n"); return 2; }
    if (long) ctx.out(names.map((n) => { const s = ctx.fs.lstat((dir === "." ? "" : dir + "/") + n); return (s.type === "dir" ? "d" : "-") + "rwxr-xr-x 1 learner learner 4096 Dec 16 09:00 " + n; }).join("\n") + "\n");
    else ctx.out(names.join("  ") + "\n");
    return 0;
  }, { "-l": "use a long listing format", "-a": "do not ignore entries starting with ." });
  stub("cat", (ctx) => { if (!ctx.args.length) { ctx.out(ctx.stdin); return 0; } for (const a of ctx.args) ctx.out(ctx.fs.read(a)); return 0; });
  stub("wc", (ctx) => { const s = ctx.args.length ? ctx.fs.read(ctx.args[ctx.args.length - 1]) : ctx.stdin; ctx.out((s.match(/\n/g) || []).length + "\n"); return 0; }, { "-l": "print the newline counts" });
  stub("grep", (ctx) => { const pat = ctx.args.filter((a) => a[0] !== "-")[0]; const lines = ctx.stdin.split("\n").filter((l) => l && l.indexOf(pat) >= 0); ctx.out(lines.map((l) => l + "\n").join("")); return lines.length ? 0 : 1; });
  stub("sort", (ctx) => { const l = ctx.stdin.split("\n").filter(Boolean).sort(); ctx.out(l.map((x) => x + "\n").join("")); return 0; });
  stub("head", (ctx) => { ctx.out(ctx.stdin.split("\n").slice(0, 2).join("\n") + "\n"); return 0; });
  load("js/gnu/term.js");
  w.COURSE_VIZ = { gnu: { title: "Forge a pipeline", blurb: "old blurb", mount(h) { h.textContent = "forge"; } } };
  w.COURSES = { gnu: { stages: [{ n: 3 }, { n: 0 }, { n: 12 }, { n: 1 }] } };
  load("js/gnu/headline.js");
  return w;
}

const w = makeWindow();
const d = w.document;
const G = w.GNUSH;

function mount(opts) {
  const host = d.createElement("div");
  d.body.appendChild(host);
  const t = G.mountTerminal(host, opts || {});
  return { host, t, input: host.querySelector(".gt-input"), log: host.querySelector(".gt-log") };
}
function key(input, k, extra) {
  const ev = new w.KeyboardEvent("keydown", Object.assign({ key: k, bubbles: true, cancelable: true }, extra || {}));
  input.dispatchEvent(ev);
  return ev;
}
function typeIn(input, s) {
  input.value = s;
  input.setSelectionRange(s.length, s.length);
  input.dispatchEvent(new w.Event("input", { bubbles: true }));
}
function enter(m, line) { typeIn(m.input, line); key(m.input, "Enter"); }
const text = (el) => (el ? el.textContent : "");

test("mounts a terminal with a prompt that follows cd", () => {
  const m = mount({ intro: "hello there" });
  has(text(m.host.querySelector(".gt-ps")), "learner@gnu:~$");
  has(text(m.log), "hello there");
  enter(m, "cd /tmp");
  has(text(m.host.querySelector(".gt-line .gt-ps")), "learner@gnu:/tmp$");
  has(text(m.host.querySelector(".gt-title")), "/tmp");
  m.t.destroy();
  eq(m.host.innerHTML, "");
});

test("Enter runs a line: echo, output, stderr colour", () => {
  const m = mount();
  enter(m, "echo hello world");
  has(text(m.log), "hello world");
  has(text(m.log.querySelector(".gt-echo")), "echo hello world");
  enter(m, "nosuchcommand");
  const e = m.log.querySelectorAll(".gt-e");
  ok(e.length > 0, "stderr span");
  has(text(e[e.length - 1]), "nosuchcommand: command not found");
  eq(m.input.value, "");
});

test("ANSI SGR colours become spans", () => {
  const m = mount();
  enter(m, "printf 'a\\033[1;31mRED\\033[0m b\\033[38;5;208mX\\033[0m\\n'");
  const red = Array.from(m.log.querySelectorAll("span")).find((s) => s.textContent === "RED");
  ok(red, "RED span");
  has(red.className, "gt-f1");
  has(red.className, "gt-bold");
  const x = Array.from(m.log.querySelectorAll("span")).find((s) => s.textContent === "X");
  ok(x && /rgb/.test(x.style.color), "256-colour inline");
  ok(text(m.log).indexOf("\x1b") < 0, "no raw escapes");
});

test("ls output is coloured from the file system", () => {
  const m = mount();
  enter(m, "ls");
  const spans = Array.from(m.log.querySelectorAll(".gt-out span span"));
  const src = spans.find((s) => s.textContent === "src");
  ok(src, "src coloured");
  has(src.className, "gt-f4");
  const jpg = mount();
  enter(jpg, "ls photos");
  ok(Array.from(jpg.log.querySelectorAll("span")).some((s) => s.textContent === "cat.jpg" && /gt-f5/.test(s.className)), "images magenta");
  enter(jpg, "ls -l");
  ok(Array.from(jpg.log.querySelectorAll("span")).some((s) => s.textContent === "data" && /gt-f4/.test(s.className)), "long format dir");
});

test("pipeline inspector shows one card per stage with counts", () => {
  const m = mount();
  enter(m, "printf 'b\\na\\nc\\n' | sort | head -n 2");
  const cards = m.host.querySelectorAll(".gt-insp .gt-stage");
  eq(cards.length, 3);
  has(text(cards[0].querySelector(".gt-stage-cmd")), "printf");
  has(text(cards[1].querySelector(".gt-stage-cmd")), "sort");
  has(text(cards[1].querySelector(".gt-io-in")), "3 lines");
  has(text(cards[2].querySelector(".gt-io-out")), "2 lines");
  eq(m.host.querySelectorAll(".gt-insp .gt-arrow").length, 2);
  has(text(cards[0].querySelector(".gt-exit")), "exit 0");
  // expand
  const btn = cards[1].querySelector(".gt-stage-h");
  btn.click();
  eq(btn.getAttribute("aria-expanded"), "true");
  ok(!cards[1].querySelector(".gt-stage-full").hidden, "full stdout visible");
  has(text(cards[1].querySelector(".gt-stage-full")), "a\nb\nc");
  // lists: one row per pipeline
  enter(m, "echo one; echo two && false || echo three");
  eq(m.host.querySelectorAll(".gt-insp .gt-pipe").length, 4);
  ok(m.host.querySelector(".gt-insp .gt-stage.is-fail"), "false is marked as failed");
});

test("explain pane annotates the typed line live", () => {
  const m = mount();
  const det = m.host.querySelector(".gt-explain");
  det.open = true;
  typeIn(m.input, "ls -l | grep x > out.txt");
  // explain renders after a short debounce; force it through the public path
  m.t.type("ls -l | grep x > out.txt");
  const toks = m.host.querySelectorAll(".gt-x .gt-tok");
  ok(toks.length >= 6, "tokens: " + toks.length);
  has(toks[0].className, "gt-k-cmd");
  has(toks[1].className, "gt-k-flag");
  ok(Array.from(toks).some((t) => /gt-k-op/.test(t.className) && t.textContent === "|"), "pipe op");
  ok(Array.from(toks).some((t) => /gt-k-redir/.test(t.className)), "redirection");
  const notes = m.host.querySelectorAll(".gt-x-note");
  has(text(notes[1]), "long listing");
  toks[1].dispatchEvent(new w.Event("focusin", { bubbles: true }));
  ok(notes[1].classList.contains("is-hot"), "focus highlights the note");
});

test("history: Up/Down, persisted per storageKey", () => {
  w.localStorage.clear();
  const m = mount({ storageKey: "h1" });
  enter(m, "echo first");
  enter(m, "echo second");
  key(m.input, "ArrowUp");
  eq(m.input.value, "echo second");
  key(m.input, "ArrowUp");
  eq(m.input.value, "echo first");
  key(m.input, "ArrowDown");
  eq(m.input.value, "echo second");
  key(m.input, "ArrowDown");
  eq(m.input.value, "");
  const m2 = mount({ storageKey: "h1" });
  key(m2.input, "ArrowUp");
  eq(m2.input.value, "echo second");
});

test("Tab completes a unique match and lists ambiguous ones", () => {
  const m = mount();
  typeIn(m.input, "cat not");
  key(m.input, "Tab");
  eq(m.input.value, "cat notes.txt ");
  typeIn(m.input, "cat n");
  key(m.input, "Tab");
  const lists = m.log.querySelectorAll(".gt-candlist");
  ok(lists.length === 1, "candidates listed");
  has(text(lists[0]), "notes.txt");
  has(text(lists[0]), "numbers.txt");
  typeIn(m.input, "cd sr");
  key(m.input, "Tab");
  eq(m.input.value, "cd src/");
  typeIn(m.input, "ech");
  const ev = key(m.input, "Tab");
  ok(ev.defaultPrevented, "Tab captured");
  eq(m.input.value, "echo ");
  key(m.input, "Escape");
  const ev2 = key(m.input, "Tab");
  ok(!ev2.defaultPrevented, "Esc then Tab lets focus leave");
});

test("Ctrl-C cancels, Ctrl-U/K/W edit, Ctrl-L clears", () => {
  const m = mount();
  typeIn(m.input, "echo nope");
  key(m.input, "c", { ctrlKey: true });
  eq(m.input.value, "");
  has(text(m.log), "^C");
  typeIn(m.input, "echo abc def");
  key(m.input, "w", { ctrlKey: true });
  eq(m.input.value, "echo abc ");
  m.input.setSelectionRange(5, 5);
  key(m.input, "u", { ctrlKey: true });
  eq(m.input.value, "abc ");
  m.input.setSelectionRange(1, 1);
  key(m.input, "k", { ctrlKey: true });
  eq(m.input.value, "a");
  key(m.input, "l", { ctrlKey: true });
  eq(m.log.childElementCount, 0);
  enter(m, "echo x; clear");
  eq(m.log.childElementCount, 0, "clear builtin clears the screen");
});

test("Ctrl-R finds an older command", () => {
  const m = mount();
  enter(m, "echo alpha");
  enter(m, "echo beta");
  key(m.input, "r", { ctrlKey: true });
  typeIn(m.input, "alp");
  has(text(m.host.querySelector(".gt-search-hit")), "echo alpha");
  key(m.input, "Escape");
  eq(m.input.value, "");
  key(m.input, "r", { ctrlKey: true });
  typeIn(m.input, "bet");
  key(m.input, "Enter");
  const outs = m.log.querySelectorAll(".gt-out");
  eq(text(outs[outs.length - 1]), "beta\n");
});

test("unfinished input continues with > and runs when complete", () => {
  const m = mount();
  enter(m, "for i in 1 2 3; do");
  eq(text(m.host.querySelector(".gt-line .gt-ps")), "> ");
  enter(m, "echo n$i");
  enter(m, "done");
  has(text(m.log), "n1\nn2\nn3");
  has(text(m.host.querySelector(".gt-line .gt-ps")), "learner@gnu");
  enter(m, "echo $((1<<3))");
  has(text(m.log), "8");
  enter(m, "cat <<EOF");
  enter(m, "heredoc body");
  enter(m, "EOF");
  has(text(m.log), "heredoc body");
});

test("multi-line paste runs each line; handle.run / type", () => {
  const m = mount();
  const ev = new w.Event("paste", { bubbles: true, cancelable: true });
  ev.clipboardData = { getData: () => "echo p1\necho p2\necho p3" };
  m.input.dispatchEvent(ev);
  has(text(m.log), "p1");
  has(text(m.log), "p2");
  eq(m.input.value, "echo p3", "last line waits");
  m.input.value = "";
  const r = m.t.run("echo ran");
  eq(r.status, 0);
  has(text(m.log), "ran");
  m.t.type("echo typed");
  eq(m.input.value, "echo typed");
});

test("quests tick in order, hint then solution types it, progress persists", () => {
  w.localStorage.clear();
  const quests = [
    { id: "a", title: "Say hi", goal: "Run `echo hi`", hint: "echo", solution: "echo hi", check: (r) => r.stdout === "hi\n" },
    { id: "b", title: "Go to tmp", goal: "cd /tmp", hint: "cd", solution: "cd /tmp", check: (r, sh) => sh.fs.cwd === "/tmp" },
  ];
  const m = mount({ quests, storageKey: "q1" });
  const q = m.host.querySelector(".gt-quests");
  has(text(q.querySelector(".gt-q-title")), "Say hi");
  has(q.querySelector(".gt-q-goal").innerHTML, "<code>echo hi</code>");
  q.querySelector('[data-q="hint"]').click();
  has(text(q), "Hint");
  q.querySelector('[data-q="solve"]').click();
  eq(m.input.value, "echo hi");
  key(m.input, "Enter");
  has(text(q.querySelector(".gt-q-count")), "1");
  has(text(q.querySelector(".gt-q-title")), "Go to tmp");
  ok(q.querySelector(".gt-q-list li.is-done"), "ticked");
  has(text(m.log), "Quest solved: Say hi");
  eq(JSON.parse(w.localStorage.getItem("gnu-quests:q1")), ["a"]);
  enter(m, "cd /tmp");
  has(text(q), "Every quest solved");
  const m2 = mount({ quests, storageKey: "q1" });
  has(text(m2.host.querySelector(".gt-q-count")), "2");
});

test("coverage records successful commands across terminals", () => {
  w.localStorage.clear();
  G.resetCoverage();
  const seen = [];
  const off = G.onCoverage((set, added) => seen.push(added.slice()));
  const a = mount(), b = mount();
  enter(a, "echo x | cat");
  enter(b, "nosuch; false");
  const cov = G.coverage();
  ok(cov.has("echo") && cov.has("cat"), "echo and cat");
  ok(!cov.has("false") && !cov.has("nosuch"), "failures not counted");
  ok(seen.some((x) => x.indexOf("echo") >= 0), "listener told");
  has(w.localStorage.getItem("gnu-coverage"), "echo");
  off();
});

test("file drawer lists the cwd and cats a file on click", () => {
  const m = mount();
  m.host.querySelector('[data-act="files"]').click();
  const f = m.host.querySelector(".gt-files");
  ok(!f.hidden, "drawer open");
  const btn = Array.from(f.querySelectorAll(".gt-f-file")).find((b) => /notes\.txt/.test(b.textContent));
  ok(btn, "notes.txt listed");
  btn.click();
  has(text(m.log), "cat notes.txt");
  ok(Array.from(f.querySelectorAll("summary")).some((s) => s.textContent === "src/"), "dirs listed");
  m.host.querySelector('[data-act="files"]').click();
});

test("many terminals are independent; reset restores files", () => {
  const a = mount(), b = mount();
  enter(a, "cd /tmp && echo made > mine.txt");
  ok(a.t.shell.fs.exists("/tmp/mine.txt"));
  ok(!b.t.shell.fs.exists("/tmp/mine.txt"), "b untouched");
  eq(b.t.shell.fs.cwd, "/home/learner");
  a.t.reset();
  ok(!a.t.shell.fs.exists("/tmp/mine.txt"), "reset");
});

test("opts.files accepts strings and {data, mode}", () => {
  const m = mount({ files: { "/home/learner/a.txt": "AAA\n", "/home/learner/run.sh": { data: "#!/bin/bash\necho from script\n", mode: 0o755 } } });
  enter(m, "cat a.txt; ./run.sh");
  has(text(m.log), "AAA");
  has(text(m.log), "from script");
});

test("headline: old lab moved to stage 2, tabs, coverage grid, both courses", () => {
  const mini = w.COURSE_MINILABS.gnu;
  ok(mini && mini.some((L) => L.at === 2 && L.title === "Forge a pipeline"), "forge moved");
  eq(w.COURSE_VIZ.gnu.title, "The GNU terminal");
  // stages are sorted by js/app.js after a course's files load, not here
  eq(w.COURSE_VIZ["gnu-system"].title, "The GNU terminal and the GNU Atlas");
  const host = d.createElement("div");
  d.body.appendChild(host);
  // GNU text tools: terminal and coverage; GNU system: terminal, atlas and coverage
  const h1 = d.createElement("div"); d.body.appendChild(h1);
  w.COURSE_VIZ.gnu.mount(h1);
  eq(h1.querySelectorAll('[role="tab"]').length, 2);
  ok(h1.querySelectorAll(".gt-quests .gt-q-list li").length >= 15, "15+ text-tool quests");
  h1.remove();
  w.COURSE_VIZ["gnu-system"].mount(host);
  const tabs = host.querySelectorAll('[role="tab"]');
  eq(tabs.length, 3);
  eq(tabs[0].getAttribute("aria-selected"), "true");
  ok(host.querySelectorAll(".gt-quests .gt-q-list li").length >= 7, "7+ system quests");
  // arrow keys move between tabs
  tabs[0].focus();
  tabs[0].dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  eq(tabs[1].getAttribute("aria-selected"), "true");
  tabs[1].dispatchEvent(new w.KeyboardEvent("keydown", { key: "End", bubbles: true }));
  eq(tabs[2].getAttribute("aria-selected"), "true");
  const cov = host.querySelector('[data-panel="cov"]');
  ok(!cov.hidden, "coverage panel shown");
  const groups = cov.querySelectorAll(".gt-cov-group");
  eq(groups.length, 9);
  ok(/coreutils\s*\d+\/\d+/.test(text(groups[0].querySelector("h4"))), "group count");
  const echoBtn = cov.querySelector('[data-cmd="cat"]');
  ok(echoBtn.classList.contains("is-lit"), "cat lit from the earlier test");
  echoBtn.click();
  eq(tabs[0].getAttribute("aria-selected"), "true");
  const input = host.querySelector('[data-panel="term"] .gt-input');
  ok(/^(man cat|cat --help)$/.test(input.value), "typed: " + input.value);
  // install() again must not duplicate the mini-lab
  const n = mini.length;
  d.dispatchEvent(new w.Event("DOMContentLoaded"));
  eq(w.COURSE_MINILABS.gnu.length, n);
  // labs.js loading after headline.js replaces the array: the forge comes back
  w.COURSE_MINILABS.gnu = [{ at: 5, title: "other", mount() {} }];
  d.dispatchEvent(new w.Event("DOMContentLoaded"));
  ok(w.COURSE_MINILABS.gnu.some((L) => L.title === "Forge a pipeline" && L.at === 2), "forge restored");
});

test("main quests: each solution solves its own quest (commands not written yet are skipped)", () => {
  const qs = G.mainQuests;
  ok(qs.length >= 15, "15+ quests");
  const ids = new Set();
  for (const q of qs) { ok(q.id && !ids.has(q.id), "unique id " + q.id); ids.add(q.id); ok(q.title && q.goal && q.solution && typeof q.check === "function", "complete quest " + q.id); }
  // one sandbox, solutions in order, as a learner would
  const sh = G.createShell({});
  const skipped = [];
  for (const q of qs) {
    const r = sh.run(q.solution);
    r.line = q.solution;
    if (/command not found|this sandbox does not include/.test(r.stderr) || (r.trace || []).some((t) => t.status === 127 || /test stand-in/.test((G.commands[t.cmd] || {}).summary || ""))) { skipped.push(q.id); continue; }
    ok(q.check(r, sh), "quest " + q.id + " fails with its own solution (status " + r.status + ", stderr " + JSON.stringify(r.stderr.slice(0, 200)) + ")");
  }
  if (skipped.length) console.log("  (main quests skipped, their commands are not registered yet: " + skipped.join(" ") + ")");
});

for (const f of failures) console.log("FAIL " + f + "\n");
console.log("term tests: " + passed + " passed, " + failures.length + " failed");
if (failures.length) process.exitCode = 1;
