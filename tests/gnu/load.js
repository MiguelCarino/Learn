/* Carino Learn — GNU terminal test kit (node).
   Loads js/gnu/sh.js and every js/gnu/cmd-*.js (sorted) into this node
   process the way index.html loads them into a page, then exports:

     const { GNUSH, run, shell, test, eq, ok, has, done } = require("/w/tests/gnu/load.js");
     run("ls -l | head -n 2")     -> { status, stdout, stderr, trace, ... } in a FRESH sandbox
     run(line, { files: {"a.txt": "x\n"}, cwd: "/tmp", interactive: false })
     shell(opts)                  -> a fresh sandbox shell to run several lines in
     test("name", () => { eq(actual, expected); ok(cond, msg); has(str, sub); })
     done()                       -> prints a summary, exits 1 when a test failed

   Set GNUSH_ENGINE_ONLY=1 before requiring to load sh.js alone.
   Run tests with:  scratchpad/jsnode /w/tests/gnu/<file>.test.js */
"use strict";
globalThis.window = globalThis;
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "../..");
function load(rel) {
  vm.runInThisContext(fs.readFileSync(path.join(root, rel), "utf8"), { filename: rel });
}
const loaded = [];
if (!globalThis.GNUSH || !globalThis.GNUSH.createShell) {
  load("js/gnu/sh.js");
  loaded.push("js/gnu/sh.js");
  if (!process.env.GNUSH_ENGINE_ONLY) {
    const dir = path.join(root, "js/gnu");
    for (const f of fs.readdirSync(dir).filter((f) => /^cmd-.*\.js$/.test(f)).sort()) {
      load("js/gnu/" + f);
      loaded.push("js/gnu/" + f);
    }
  }
}
const GNUSH = globalThis.GNUSH;

function shell(opts) { return GNUSH.createShell(opts); }
function run(line, opts) {
  opts = opts || {};
  const sh = GNUSH.createShell(opts);
  return sh.run(line, opts.stdin != null ? { stdin: opts.stdin } : undefined);
}

/* ---- a tiny test harness ---- */
let passed = 0;
const failures = [];
let current = null;
function show(v) { return typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v, null, 0); }
class Fail extends Error {}
function eq(actual, expected, msg) {
  const a = show(actual), e = show(expected);
  if (a !== e) throw new Fail((msg ? msg + ": " : "") + "expected " + e + "\n         got      " + a);
}
function ok(cond, msg) { if (!cond) throw new Fail(msg || "condition is false"); }
function has(str, sub, msg) {
  if (String(str).indexOf(sub) < 0) throw new Fail((msg ? msg + ": " : "") + show(sub) + " not found in " + show(str));
}
function test(name, fn) {
  current = name;
  try {
    fn();
    passed++;
  } catch (e) {
    failures.push({ name, msg: e instanceof Fail ? e.message : (e && e.stack) || String(e) });
  }
  current = null;
}
function done(label) {
  for (const f of failures) console.log("FAIL " + f.name + "\n     " + f.msg + "\n");
  console.log((label || "tests") + ": " + passed + " passed, " + failures.length + " failed");
  if (failures.length) process.exitCode = 1;
  return failures.length === 0;
}

module.exports = { GNUSH, run, shell, test, eq, ok, has, done, root, loaded };
