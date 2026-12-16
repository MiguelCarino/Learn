/* Tests for js/gnu/atlas.js (the GNU Atlas UI), run in jsdom.
   Run: node tests/gnu/atlas.test.js   (needs jsdom; set JSDOM=/path/to/jsdom if it is not resolvable)
   Uses its own sample entries; if js/gnu/atlas-*.js data files exist, a second pass mounts the real data. */
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

let JSDOM;
try { ({ JSDOM } = require(process.env.JSDOM || "jsdom")); }
catch (e) { ({ JSDOM } = require("/s/nm/node_modules/jsdom")); }

const ROOT = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

const SAMPLE = [
  { id: "coreutils", name: "GNU Coreutils", cat: "core", tags: ["files", "shell"], summary: "The basic file, shell and text manipulation utilities of the GNU operating system.",
    about: "Coreutils provides `ls`, `cp`, `mv` and about a hundred more.", cmds: ["ls", "cat", "sort", "wc"], try: "ls -l", example: null, lang: ["C"], since: 2002,
    status: "active", fedora: "coreutils", brew: "coreutils", related: ["grep", "sed", "findutils"], stage: 1, url: "https://www.gnu.org/software/coreutils/" },
  { id: "grep", name: "GNU grep", cat: "text", tags: ["search", "regex"], summary: "Prints lines that match a pattern.", about: "Searches text.", cmds: ["grep"],
    try: "grep -n root /etc/passwd", example: null, lang: ["C"], since: null, status: "active", fedora: "grep", brew: "grep", related: ["sed", "coreutils"], stage: 5, url: "https://www.gnu.org/software/grep/" },
  { id: "sed", name: "GNU sed", cat: "text", tags: ["stream editor"], summary: "A stream editor that filters and transforms text.", about: "", cmds: ["sed"], try: "sed 's/a/b/' file",
    example: null, lang: ["C"], since: null, status: "active", fedora: "sed", brew: "gnu-sed", related: ["grep", "gawk"], stage: 8, url: "https://www.gnu.org/software/sed/" },
  { id: "gawk", name: "GNU Awk", cat: "lang", tags: ["awk", "text"], summary: "A pattern scanning and processing language.", about: "", cmds: ["gawk", "awk"], try: "awk '{print $1}' f",
    example: null, lang: ["C"], since: null, status: "active", fedora: "gawk", brew: "gawk", related: ["sed"], stage: 9, url: "https://www.gnu.org/software/gawk/" },
  { id: "findutils", name: "GNU Findutils", cat: "text", tags: ["find"], summary: "Finds files and runs commands on them.", about: "", cmds: ["find", "xargs", "locate"], try: "find . -name '*.txt'",
    example: null, lang: ["C"], since: null, status: "active", fedora: "findutils", brew: "findutils", related: ["coreutils"], stage: 4, url: "https://www.gnu.org/software/findutils/" },
  { id: "gcc", name: "GCC", cat: "dev", tags: ["compiler"], summary: "The GNU Compiler Collection, with front ends for C, C++ and more.", about: "", cmds: ["gcc", "g++"], try: "gcc --version",
    example: "int main(void) { return 0; }", lang: ["C", "C++"], since: 1987, status: "active", fedora: "gcc", brew: "gcc", related: ["binutils", "gdb"], stage: 16, url: "https://www.gnu.org/software/gcc/" },
  { id: "gdb", name: "GDB", cat: "dev", tags: ["debugger"], summary: "The GNU Project debugger.", about: "", cmds: ["gdb"], try: "gdb --version", example: null, lang: ["C"], since: null,
    status: "active", fedora: "gdb", brew: "gdb", related: ["gcc"], stage: 16, url: "https://www.gnu.org/software/gdb/" },
  { id: "binutils", name: "GNU Binutils", cat: "dev", tags: ["linker"], summary: "A linker, an assembler and tools for object files.", about: "", cmds: ["ld", "as", "objdump"], try: null, example: null,
    lang: ["C"], since: null, status: "active", fedora: "binutils", brew: "binutils", related: ["gcc"], stage: 16, url: "https://www.gnu.org/software/binutils/" },
  { id: "gmp", name: "GMP", cat: "lib", tags: ["bignum"], summary: "A library for arbitrary precision arithmetic.", about: "", cmds: [], try: null,
    example: "mpz_t x;\nmpz_init_set_ui(x, 42);", lang: ["C", "assembly"], since: null, status: "active", fedora: "gmp", brew: "gmp", related: [], stage: 26, url: "https://www.gnu.org/software/gmp/" },
  { id: "gnu-crypto", name: "GNU Crypto", cat: "sec", tags: ["java"], summary: "Cryptographic primitives for Java.", about: "", cmds: [], try: null, example: null, lang: ["Java"], since: null,
    status: "decommissioned", fedora: null, brew: null, related: ["classpathx"], stage: null, url: "javascript:alert(1)" },
  { id: "chess", name: "GNU Chess", cat: "games", tags: ["chess"], summary: "A chess program.", about: "", cmds: ["gnuchess"], try: "gnuchess", example: null, lang: ["C++"], since: null,
    status: "inactive", fedora: "gnuchess", brew: "gnu-chess", related: [], stage: null, url: "https://www.gnu.org/software/chess/" },
  { id: "emacs", name: "GNU Emacs", cat: "editor", tags: ["editor", "lisp"], summary: "An extensible, customizable text editor.", about: "", cmds: ["emacs"], try: null,
    example: "(global-set-key (kbd \"C-c l\") #'org-store-link)", lang: ["C", "Emacs Lisp"], since: 1985, status: "active", fedora: "emacs", brew: "emacs", related: [], stage: null, url: "https://www.gnu.org/software/emacs/" },
  { id: "bad<x>", name: "<img src=x onerror=alert(1)>", cat: "nope", status: "weird", summary: "<b>not bold</b>", tags: "notarray" },
  { id: "grep", name: "duplicate grep" },
];

const SHELL_CMDS = ["ls", "cat", "grep", "sed", "awk", "find", "sort", "wc"];

function makeDom() {
  const dom = new JSDOM(`<!doctype html><html><body><div id="host"></div></body></html>`,
    { runScripts: "outside-only", pretendToBeVisual: true, url: "https://learn.example/#gnu" });
  return dom;
}

let failures = 0, passes = 0;
function test(name, fn) {
  try { fn(); passes++; console.log("ok   " + name); }
  catch (e) { failures++; console.log("FAIL " + name + "\n     " + (e && e.stack || e)); }
}

/* ---------------- pass 1: sample data ---------------- */
const dom = makeDom();
const w = dom.window;
w.GNU_ATLAS = JSON.parse(JSON.stringify(SAMPLE));
w.GNUSH = { commands: new w.Set(SHELL_CMDS) };
w.COURSES = { gnu: { stages: [{ n: 1, title: "Where am I? ls, stat, du, df" }, { n: 5, title: "Searching inside files: grep" }] } };
w.eval(read("js/gnu/atlas.js"));
const tried = [];
const host = w.document.getElementById("host");
const api = w.GNUATLAS.mount(host, { onTry: (c) => tried.push(c) });
const $ = (s, r = host) => r.querySelector(s);
const $$ = (s, r = host) => Array.from(r.querySelectorAll(s));
const flush = () => api.search($('[data-r="q"]').value);   // update() synchronously

const T = w.GNUATLAS._t;

test("helpers: firstWord", () => {
  assert.strictEqual(T.firstWord("  grep -n x f"), "grep");
  assert.strictEqual(T.firstWord("echo 1+2 | bc"), "echo");
  assert.strictEqual(T.firstWord(""), "");
});
test("helpers: shellHas works with Set, array, object", () => {
  assert.ok(T.shellHas("grep")); assert.ok(!T.shellHas("gcc"));
  const keep = w.GNUSH;
  w.GNUSH = { commands: ["gcc"] }; assert.ok(T.shellHas("gcc"));
  w.GNUSH = { commands: { tac: {} } }; assert.ok(T.shellHas("tac")); assert.ok(!T.shellHas("toString"));
  w.GNUSH = undefined; assert.ok(!T.shellHas("ls"));
  w.GNUSH = keep;
});
test("helpers: highlight escapes and marks", () => {
  assert.strictEqual(T.highlight("a<b>grep", ["grep"]), 'a&lt;b&gt;<mark class="ga-hl">grep</mark>');
  assert.strictEqual(T.highlight("GrEp it", ["grep"]), '<mark class="ga-hl">GrEp</mark> it');
  assert.strictEqual(T.highlight("abc", ["ab", "bc"]), '<mark class="ga-hl">abc</mark>');
});
test("helpers: quiz summary hides the name and commands", () => {
  const e = T.normalise({ id: "grep", name: "GNU grep", summary: "GNU grep prints lines; grep is fast.", cmds: ["grep"] }, 0);
  const m = T.maskSummary(e);
  assert.ok(!/grep/i.test(m), m);
  assert.ok(/GNU/.test(m));
});
test("helpers: cluster layout has no overlapping clusters", () => {
  const groups = [5, 40, 12, 3, 30, 1].map((n, i) => ({ label: "Cat " + i, items: Array.from({ length: n }, (_, k) => ({ id: i + "-" + k })) }));
  [false, true].forEach((narrow) => {
    const L = T.layoutClusters(groups, narrow);
    assert.strictEqual(L.dots.length, 91);
    for (let a = 0; a < L.clusters.length; a++) for (let b = a + 1; b < L.clusters.length; b++) {
      const A = L.clusters[a], B = L.clusters[b];
      const d = Math.hypot(A.x - B.x, A.y - B.y);
      assert.ok(d >= A.r + B.r, `clusters ${a} and ${b} overlap`);
    }
    L.dots.forEach((d) => { assert.ok(d.x >= L.box.x && d.x <= L.box.x + L.box.w && d.y >= L.box.y && d.y <= L.box.y + L.box.h); });
  });
});

test("header counts: packages (deduplicated) and tryable", () => {
  assert.strictEqual($('[data-r="total"]').textContent, "13");
  // coreutils(ls) grep sed gawk(awk) findutils(find): 5; gcc/gdb/chess not in the shell
  assert.strictEqual($('[data-r="tryn"]').textContent, "5");
  assert.ok(/13 GNU packages · 5 you can try here/.test($(".ga-count").textContent.replace(/\s+/g, " ")));
});
test("grid renders every package once, A to Z by name without the GNU prefix", () => {
  const names = $$(".ga-tile-name").map((n) => n.textContent);
  assert.strictEqual(names.length, 13);
  assert.deepStrictEqual(names.slice(1, 4), ["GNU Awk", "GNU Binutils", "GNU Chess"]);
  assert.ok(names.indexOf("duplicate grep") < 0);
  assert.strictEqual($$('.ga-tile[tabindex="0"]').length, 1, "one roving tab stop");
});
test("hostile data is escaped and normalised", () => {
  assert.strictEqual($$("img", host).length, 0);
  assert.strictEqual(w.document.querySelectorAll("img").length, 0);
  assert.ok(host.innerHTML.indexOf("&lt;img") >= 0);
  assert.ok(host.innerHTML.indexOf("<b>not bold</b>") < 0);
});
test("search: matches cmds and highlights", () => {
  api.search("xargs");
  const names = $$(".ga-tile-name").map((n) => n.textContent);
  assert.deepStrictEqual(names, ["GNU Findutils"]);
  assert.ok($(".ga-tile-cmds mark.ga-hl"));
  api.search("grep");
  assert.strictEqual($$(".ga-tile-name")[0].textContent, "GNU grep", "exact id first");
  assert.ok($(".ga-tile-name mark"));
  api.search("gnu compiler collection");
  assert.deepStrictEqual($$(".ga-tile-name").map((n) => n.textContent), ["GCC"]);
  api.search("zzzz-nothing");
  assert.strictEqual($$(".ga-tile").length, 0);
  assert.ok(!$('[data-r="empty"]').hidden);
  api.search("");
  assert.strictEqual($$(".ga-tile").length, 13);
});
test("category chips: counts and filter", () => {
  const chip = $('.ga-chip[data-cat="dev"]');
  assert.ok(/3/.test($(".ga-n", chip).textContent));
  chip.click(); flush();
  assert.strictEqual($$(".ga-tile").length, 3);
  assert.strictEqual($('.ga-chip[data-cat="dev"]').getAttribute("aria-pressed"), "true");
  assert.ok(!$('.ga-bar [data-act="clear"]').hidden);
  $('.ga-chip[data-cat=""]').click(); flush();
  assert.strictEqual($$(".ga-tile").length, 13);
});
test("status filter", () => {
  $('[data-status="decommissioned"]').click(); flush();
  assert.deepStrictEqual($$(".ga-tile").map((t) => t.dataset.id), ["gnu-crypto"]);
  $('[data-status="inactive"]').click(); flush();
  assert.deepStrictEqual($$(".ga-tile").map((t) => t.dataset.id), ["chess"]);
  $('[data-status=""]').click(); flush();
});
test("try filter: only packages whose try command is in the shell", () => {
  const cb = $('[data-r="tryonly"]');
  cb.checked = true; cb.dispatchEvent(new w.Event("change", { bubbles: true }));
  const ids = $$(".ga-tile").map((t) => t.dataset.id).sort();
  assert.deepStrictEqual(ids, ["coreutils", "findutils", "gawk", "grep", "sed"]);
  cb.checked = false; cb.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.strictEqual($$(".ga-tile").length, 13);
});
test("grid keyboard: arrows move the roving focus", () => {
  const first = $('.ga-tile[tabindex="0"]');
  first.focus();
  first.dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  const now = w.document.activeElement;
  assert.ok(now.classList.contains("ga-tile"));
  assert.notStrictEqual(now, first);
  assert.strictEqual(now.getAttribute("tabindex"), "0");
  now.dispatchEvent(new w.KeyboardEvent("keydown", { key: "End", bubbles: true }));
  assert.strictEqual(w.document.activeElement, $$(".ga-tile").pop());
});

test("drawer: opens with details, try button, stage link, installs, related", () => {
  $('.ga-tile[data-id="grep"]').click();
  const d = w.document.querySelector(".ga-drawer");
  assert.ok(!d.hidden);
  assert.strictEqual(d.getAttribute("role"), "dialog");
  assert.strictEqual($(".ga-d-title", d).textContent, "GNU grep");
  const stage = $(".ga-stage", d);
  assert.strictEqual(stage.getAttribute("href"), "#gnu/stage-5");
  assert.ok(/Searching inside files/.test(stage.textContent));
  const lines = $$(".ga-cmdline code", d).map((c) => c.textContent);
  assert.ok(lines.indexOf("sudo dnf install grep") >= 0);
  assert.ok(lines.indexOf("brew install grep") >= 0);
  const out = $(".ga-d-out a", d);
  assert.strictEqual(out.getAttribute("rel"), "noopener");
  assert.strictEqual(out.getAttribute("target"), "_blank");
  // related → navigate inside the drawer, then back
  $('[data-rel="sed"]', d).click();
  assert.strictEqual($(".ga-d-title", d).textContent, "GNU sed");
  assert.ok(!$('[data-act="back"]', d).hidden);
  $('[data-act="back"]', d).click();
  assert.strictEqual($(".ga-d-title", d).textContent, "GNU grep");
  // try
  $('[data-act="try"]', d).click();
  assert.deepStrictEqual(tried, ["grep -n root /etc/passwd"]);
  assert.ok(d.hidden, "drawer closes after try");
});
test("drawer: command not in the shell shows a copy line instead", () => {
  api.open("gcc");
  const d = w.document.querySelector(".ga-drawer");
  assert.ok(!$('[data-act="try"]', d));
  assert.ok($$(".ga-cmdline code", d).some((c) => c.textContent === "gcc --version"));
  assert.ok($(".ga-code", d).textContent.indexOf("int main") === 0);
  // Escape closes
  w.document.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.ok(d.hidden);
});
test("drawer: unsafe url replaced, no installs, decommissioned flag", () => {
  api.open("gnu-crypto");
  const d = w.document.querySelector(".ga-drawer");
  assert.strictEqual($(".ga-d-out a", d).getAttribute("href"), "https://www.gnu.org/software/gnu-crypto/");
  assert.ok(/No Fedora or Homebrew/.test(d.textContent));
  assert.ok($(".ga-flag-decommissioned", d));
  assert.ok(!$(".ga-stage", d));
  api.close();
});
test("drawer: hash change closes it", () => {
  api.open("sed");
  w.location.hash = "#gnu/stage-8";
  w.dispatchEvent(new w.HashChangeEvent("hashchange"));
  assert.ok(w.document.querySelector(".ga-drawer").hidden);
});

test("constellation: one dot per package, related lines, dimming, keyboard", () => {
  $('[data-view="map"]').click();
  assert.ok($('[data-pane="map"]') && !$('[data-pane="map"]').hidden);
  assert.ok($('[data-pane="grid"]').hidden);
  const dots = $$(".ga-m-dot");
  assert.strictEqual(dots.length, 13);
  assert.ok($(".ga-m-links").getAttribute("d").length > 10);
  assert.strictEqual($$('.ga-m-dot[tabindex="0"]').length, 1);
  api.search("compiler");
  assert.strictEqual($$(".ga-m-dot.is-off").length, 12);
  api.search("");
  assert.strictEqual($$(".ga-m-dot.is-off").length, 0);
  const d0 = $('.ga-m-dot[tabindex="0"]');
  d0.focus();
  d0.dispatchEvent(new w.FocusEvent("focusin", { bubbles: true }));
  assert.strictEqual($(".ga-m-tip").getAttribute("visibility"), "visible");
  let moved = false;
  for (const k of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
    w.document.activeElement.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true }));
    if (w.document.activeElement !== d0) { moved = true; break; }
  }
  assert.ok(moved, "arrow keys move to another dot");
  w.document.activeElement.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  assert.ok(!w.document.querySelector(".ga-drawer").hidden);
  api.close();
});

test("quiz: four options, one right answer, score saved", () => {
  try { w.localStorage.removeItem("gnu-atlas-quiz"); } catch (e) { /* ignore */ }
  $('[data-view="quiz"]').click();
  const opts = $$(".ga-q-opt");
  assert.strictEqual(opts.length, 4);
  assert.strictEqual(new Set(opts.map((o) => o.dataset.id)).size, 4);
  const sum = $(".ga-q-sum").textContent;
  // find the answer: the option whose package summary masks to this text
  const right = opts.find((o) => {
    const e = SAMPLE.find((x) => x.id === o.dataset.id);
    return e && T.maskSummary(T.normalise(e, 0)) === sum;
  });
  assert.ok(right, "one option matches the summary");
  right.click();
  assert.ok(right.classList.contains("is-right"));
  let s = JSON.parse(w.localStorage.getItem("gnu-atlas-quiz"));
  assert.deepStrictEqual(s, { right: 1, total: 1, streak: 1, best: 1 });
  $('[data-q="next"]').click();
  const wrong = $$(".ga-q-opt").find((o) => {
    const e = SAMPLE.find((x) => x.id === o.dataset.id);
    return T.maskSummary(T.normalise(e, 0)) !== $(".ga-q-sum").textContent;
  });
  wrong.click();
  assert.ok($(".ga-q-opt.is-right"));
  s = JSON.parse(w.localStorage.getItem("gnu-atlas-quiz"));
  assert.deepStrictEqual(s, { right: 1, total: 2, streak: 0, best: 1 });
  assert.ok(/1<\/b> right of <b>2/.test($('[data-r="qscore"]').innerHTML));
  $('[data-q="reset"]').click();
  assert.deepStrictEqual(JSON.parse(w.localStorage.getItem("gnu-atlas-quiz")), { right: 0, total: 0, streak: 0, best: 0 });
});
test("quiz: corrupt stored score is ignored", () => {
  w.localStorage.setItem("gnu-atlas-quiz", "{not json");
  const h2 = w.document.createElement("div"); w.document.body.appendChild(h2);
  const a2 = w.GNUATLAS.mount(h2, {});
  a2.setView("quiz");
  assert.ok(/0<\/b> right of <b>0/.test(h2.querySelector('[data-r="qscore"]').innerHTML));
  a2.destroy();
});
test("random package opens the drawer", () => {
  const hostR = host; // the first mount's drawer was replaced by the second mount; remount
  const a3 = w.GNUATLAS.mount(hostR, { onTry() {} });
  hostR.querySelector('[data-act="random"]').click();
  assert.ok(!w.document.querySelector(".ga-drawer").hidden);
  assert.strictEqual(w.document.querySelectorAll(".ga-drawer").length, 1);
  a3.destroy();
  assert.strictEqual(w.document.querySelectorAll(".ga-drawer").length, 0);
});

/* ---------------- pass 2: the real data files, if any ---------------- */
const dataFiles = fs.existsSync(path.join(ROOT, "js/gnu"))
  ? fs.readdirSync(path.join(ROOT, "js/gnu")).filter((f) => /^atlas-\d+\.js$/.test(f)).sort((a, b) => parseInt(a.slice(6)) - parseInt(b.slice(6)))
  : [];
if (dataFiles.length) {
  test(`real data (${dataFiles.join(", ")}) mounts and every view renders`, () => {
    const d2 = makeDom(); const w2 = d2.window;
    if (fs.existsSync(path.join(ROOT, "js/gnu/sh.js"))) { try { w2.eval(read("js/gnu/sh.js")); } catch (e) { console.log("     (sh.js did not load in jsdom: " + e.message + ")"); } }
    dataFiles.forEach((f) => w2.eval(read("js/gnu/" + f)));
    w2.eval(read("js/gnu/atlas.js"));
    const h = w2.document.getElementById("host");
    const t0 = Date.now();
    const a = w2.GNUATLAS.mount(h, { onTry() {} });
    const n = w2.GNU_ATLAS.length;
    const tiles = h.querySelectorAll(".ga-tile").length;
    assert.ok(tiles > 0 && tiles <= n);
    a.setView("map");
    assert.strictEqual(h.querySelectorAll(".ga-m-dot").length, tiles);
    a.setView("quiz");
    assert.strictEqual(h.querySelectorAll(".ga-q-opt").length, Math.min(4, tiles));
    a.search("gnu");
    a.setView("grid");
    const ids = new Set(w2.GNU_ATLAS.map((e) => e.id));
    const dangling = [];
    w2.GNU_ATLAS.forEach((e) => (e.related || []).forEach((r) => { if (!ids.has(r)) dangling.push(e.id + "→" + r); }));
    console.log(`     ${n} entries, ${tiles} tiles, tryable ${h.querySelector('[data-r="tryn"]').textContent}, mount+views ${Date.now() - t0} ms` +
      (dangling.length ? `, related ids not (yet) in the data: ${dangling.length}` : ""));
    a.destroy();
  });
}

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
