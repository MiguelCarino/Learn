/* Carino Learn — tests for js/courses/bash-practice.js (the Bash stage 0–11 mini-labs).
   For every lab, in ONE fresh sandbox built with the lab's own files (as the terminal builds it):
     - each quest's solution, run after the solutions of the quests before it, passes its check;
     - the quest is not already passed by the previous step's result (no auto-solve);
     - a few plausible wrong attempts do NOT pass it (each in a sandbox replayed to that point);
     - checks never throw on an empty or missing result.
   Also: the file does not touch window.GNUSH while it loads, the labs register at stages
   0..11, and mount() hands the lab's files, quests and options to window.LearnTerminal.
   Run:  podman run --rm --security-opt label=disable -v "$PWD":/w:ro -w /w \
           docker.io/library/node:22-alpine node tests/gnu/bash-practice.test.js */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const K = require("./load.js");
const { GNUSH, test, eq, ok, done, root } = K;

// js/app.js's LearnTerminal fetches the terminal, then calls GNUSH.mountTerminal: here it is already loaded
globalThis.LearnTerminal = { mount(host, opts) { return GNUSH.mountTerminal(host, opts); } };

// the file must not reach for the terminal engine while it loads
const realGNUSH = globalThis.GNUSH;
let touched = false;
globalThis.GNUSH = new Proxy({}, { get() { touched = true; return undefined; }, has() { touched = true; return false; } });
try {
  vm.runInThisContext(fs.readFileSync(path.join(root, "js/courses/bash-practice.js"), "utf8"), { filename: "js/courses/bash-practice.js" });
} finally {
  globalThis.GNUSH = realGNUSH;
}
const LABS = (globalThis.COURSE_MINILABS || {}).bash || [];

// a script written the way the solutions write them
const q = (s) => "'" + s.replace(/'/g, "'\\''") + "'";
const script = (file, body) => "printf '%s\\n' " + body.map(q).join(" ") + " > " + file;
const STRICT = "set -euo pipefail";

// Wrong attempts: "stage/questId" -> command lines that must NOT pass that quest
// (each run in the state reached just before that quest's solution).
const WRONG = {
  "0/echo": ["echo my first", "echo 'My First Command'"],
  "0/pwd": ["echo /home/learner", "ls"],
  "0/la": ["ls -a", "ls -l"],
  "0/cdtmp": ["cd /tmp", "echo /tmp"],
  "0/home": ["pwd", "cd /; pwd"],
  "0/help": ["ls --help", "cd"],
  "1/who": ["echo \"hello world\"", "who=world; echo 'hello $who'"],
  "1/single": ["echo \"hello $who\"", "echo hello who"],
  "1/braces": ["fruit=apple; echo \"I ate three $fruits\"", "echo \"I ate three apples\""],
  "1/subst": ["echo \"fruit.txt has 12 lines\"", "n=$(wc -l fruit.txt); echo \"fruit.txt has $n lines\""],
  "1/spaces": ["f=\"my notes.txt\"; cat $f", "f=\"my notes.txt\"; echo \"$f\""],
  "1/eq": ["x=3", "echo x = 3"],
  "2/star": ["echo logs/*", "ls logs"],
  "2/qmark": ["echo logs/report*.log", "echo logs/report??.log"],
  "2/class": ["echo sheets/*.csv", "echo sheets/[a-d]*.csv"],
  "2/mkdir": ["mkdir -p project/src", "mkdir -p project/{src,test}"],
  "2/range": ["echo {1..10}", "echo {01..09}"],
  "2/default": ["echo \"Hi ${NAME:-stranger}\"", "NAME=Ada; echo \"Hi ${NAME:-stranger}\"; echo \"Hi ${NAME:-stranger}\""],
  "3/create": ["echo banana > basket.txt", "printf 'banana apple cherry apple\\n' > basket.txt"],
  "3/append": ["echo date > basket.txt", "echo date"],
  "3/count": ["uniq -c basket.txt", "sort basket.txt", "sort basket.txt | uniq"],
  "3/stdin": ["wc -l basket.txt", "cat basket.txt | wc -c"],
  "3/both": ["ls /etc/hostname /missing > all.txt", "ls /etc/hostname /missing 2>&1 > all.txt"],
  "3/null": ["ls /nope; echo \"(error was hidden)\"", "echo \"(error was hidden)\""],
  "4/write": ["printf 'echo hi\\n' > greet.sh", "touch greet.sh"],
  "4/bash": ["cat greet.sh", "./greet.sh"],
  "4/denied": ["bash greet.sh", "greet.sh"],
  "4/chmod": ["chmod +r greet.sh && ls -l greet.sh", "ls -l greet.sh"],
  "4/dot": ["bash greet.sh", "greet.sh"],
  "4/oops": ["dat", script("oops.sh", ["#!/usr/bin/env bash", "echo before", "echo after", "dat"]) + " && bash oops.sh"],
  "5/status": ["ls /etc > /dev/null; echo $?", "echo 2"],
  "5/numbers": ["a=3 b=10; if [[ \"$a\" -gt \"$b\" ]]; then echo smaller; else echo bigger; fi", "a=3 b=10; if [[ \"$a\" < \"$b\" ]]; then echo smaller; else echo bigger; fi"],
  "5/kind": ["f=data; if [[ -f \"$f\" ]]; then echo directory; fi", "f=data; [[ -d \"$f\" ]] && echo file"],
  "5/and": ["grep root /etc/passwd && echo found", "echo found", "grep -q nobody123 /etc/passwd && echo found"],
  "5/script": ["echo \"/etc/hostname exists\"",
    script("check.sh", ["#!/usr/bin/env bash", "if [[ -e \"$target\" ]]; then echo \"$target exists\"; else echo \"$target is missing\"; fi"]) + " && bash check.sh /etc/hostname"],
  "5/missing": ["bash check.sh /etc/hostname", "echo \"/no/such/file is missing\""],
  "6/colors": ["printf 'color: %s\\n' red green blue", "echo \"color: red\""],
  "6/squares": ["for i in 1 2 3 4 5; do echo \"square: $((i + i))\"; done", "for i in 1 2 3 4 5; do echo \"square: $i\"; done"],
  "6/files": ["for f in docs/*; do echo \"found file: $f\"; done", "ls docs/*.txt"],
  "6/countdown": ["for n in 5 4 3 2 1; do echo \"$n\"; done", "seq 5 -1 1"],
  "6/read": ["i=1; for line in $(cat todo.txt); do echo \"$i: $line\"; i=$((i + 1)); done", "cat -n todo.txt"],
  "6/control": ["for i in 1 3 5 7 9; do echo \"$i\"; done", "seq 1 2 9"],
  "7/greet": ["echo \"Hello, Ada!\"", "greet() { echo \"Hello, $1!\"; }; greet"],
  "7/local": ["setit() { tmp=\"inside\"; echo \"in: $tmp\"; }; setit; echo \"out: [$tmp]\"", "echo \"in: inside\"; echo \"out: []\""],
  "7/args": ["show_args() { echo \"got $# arguments\"; for a in $@; do echo \"- $a\"; done; }; show_args one two \"three four\"",
    "show_args() { echo \"got $# arguments\"; for a in \"$@\"; do echo \"- $a\"; done; }; show_args one two three four"],
  "7/square": ["square() { echo $(( $1 * $1 )); }; square 6", "r=36; echo \"$r\""],
  "7/status": ["echo \"10 is even\"; echo \"7 is odd\"", "is_even() { echo $(( $1 % 2 )); }; is_even 10 && echo \"10 is even\"; is_even 7 || echo \"7 is odd\""],
  "7/hi": [script("hi.sh", ["greet() { echo \"Hi there, $1!\"; }", "for name in $@; do greet \"$name\"; done"]) + " && bash hi.sh Ada Lin \"Grace Hopper\"",
    "greet() { echo \"Hi there, $1!\"; }; for name in Ada Lin \"Grace Hopper\"; do greet \"$name\"; done"],
  "8/count": ["echo 3", "fruits=(apple ripe banana cherry); echo \"${#fruits[@]}\""],
  "8/each": ["for f in ${fruits[@]}; do echo \"- $f\"; done", "echo \"- ${fruits[@]}\""],
  "8/change": ["fruits+=(\"date\"); echo \"${fruits[@]}\"", "fruits[1]=\"banana\"; fruits[3]=\"date\"; echo \"${fruits[*]:0:2}\""],
  "8/strip": ["name=\"report-2026.txt\"; echo \"${name#*.} ${name%.*}\"", "echo \"report-2026 txt\""],
  "8/rename": ["for f in pics/*.jpeg; do mv $f ${f%.jpeg}.jpg; done", "for f in pics/*.jpeg; do mv \"$f\" \"$f.jpg\"; done"],
  "8/dashes": ["t=\"a b c\"; echo \"${t/ /-}\"", "echo a-b-c"],
  "9/nounset": [script("typo.sh", ["#!/usr/bin/env bash", "name=\"Ada\"", "echo \"hello $nmae\""]) + " && bash typo.sh", "echo \"hello $nmae\""],
  "9/errexit": [script("stop.sh", ["#!/usr/bin/env bash", "echo start", "ls /nope", "echo \"should not print\""]) + " && bash stop.sh", "echo start; ls /nope", "bash stop.sh"],
  "9/pipefail": [script("pipe.sh", ["#!/usr/bin/env bash", "grep zebra animals.txt | sort", "echo \"pipeline status: $?\""]) + " && bash pipe.sh",
    "grep zebra animals.txt | sort; echo \"pipeline status: $?\""],
  "9/ortrue": [script("tolerate.sh", ["#!/usr/bin/env bash", STRICT, "rm old.tmp 2>/dev/null", "echo \"still running\""]) + "; bash tolerate.sh",
    script("tolerate.sh", ["#!/usr/bin/env bash", "rm old.tmp 2>/dev/null", "echo \"still running\""]) + " && bash tolerate.sh"],
  "9/quote": ["dir=\"my project\"; mkdir -p $dir", "mkdir my_project"],
  "9/default": [script("hello.sh", ["#!/usr/bin/env bash", "set -u", "name=\"$1\"", "echo \"hello, $name\""]) + " && bash hello.sh && bash hello.sh Ada",
    "echo \"hello, world\"; echo \"hello, Ada\""],
  "10/mktemp": ["mktemp", "tmp=/tmp/mine; touch \"$tmp\"; ls -l \"$tmp\""],
  "10/exit": [script("clean.sh", ["#!/usr/bin/env bash", "tmp=$(mktemp)", "echo \"some data\" > \"$tmp\"", "wc -l \"$tmp\""]) + " && bash clean.sh",
    "rm -f \"$tmp\"; echo \"removed $tmp\""],
  "10/abort": ["bash clean.sh",
    script("fail.sh", ["#!/usr/bin/env bash", "set -e", "tmp=$(mktemp)", "false", "rm -f \"$tmp\"; echo \"removed $tmp\""]) + "; bash fail.sh"],
  "10/status": [script("report.sh", ["#!/usr/bin/env bash", "echo working", "exit 3"]) + "; bash report.sh", "echo \"exiting with status 3\""],
  "10/wait": ["ls /nope 2>/dev/null; echo \"job status $?\"", "ls /nope 2>/dev/null & echo \"job status $?\""],
  "10/int": ["trap -p INT", "trap 'echo hi' TERM; trap -p TERM"],
  "11/data": ["printf 'web INFO ok\\n' > test.log", "touch test.log"],
  "11/chmod": ["chmod +x test.log", "ls -l logsum.sh"],
  "11/run": ["./logsum.sh", "bash logsum.sh access.log", "cat test.log"],
  "11/usage": ["./logsum.sh test.log", "cat logsum.sh"],
  "11/unreadable": ["./logsum.sh", "./logsum.sh test.log"],
  "11/real": ["./logsum.sh test.log", "wc -l access.log"],
};

// the same files term.js gives its sandbox (normFiles), and the same createShell options
function newShell(lab) {
  const files = Object.keys(lab.files).map((p) => {
    const v = lab.files[p];
    return v && typeof v === "object" ? Object.assign({ path: p }, v) : { path: p, data: v };
  });
  return GNUSH.createShell({ files, interactive: true });
}
function runLine(sh, line) {
  const r = sh.run(line);
  r.line = line;
  return r;
}
function describe(r) {
  return "status " + r.status + "\n     stdout " + JSON.stringify(String(r.stdout).slice(0, 400)) +
    "\n     stderr " + JSON.stringify(String(r.stderr).slice(0, 300));
}
function passes(qq, r, sh) {
  try { return !!qq.check(r, sh); } catch (e) { return "threw: " + (e && e.stack || e); }
}

test("loading the file does not touch window.GNUSH", () => ok(!touched, "bash-practice.js read window.GNUSH at load time"));

test("labs: one per stage 0..11, each with 4-6 well-formed, one-line quests", () => {
  eq(LABS.map((l) => l.at), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  for (const lab of LABS) {
    eq(lab.title, "Try it in the GNU terminal", "title of " + lab.at);
    ok(typeof lab.blurb === "string" && lab.blurb.length > 20, "blurb of " + lab.at);
    ok(typeof lab.intro === "string" && lab.intro.length > 10, "intro of " + lab.at);
    ok(typeof lab.mount === "function", "mount of " + lab.at);
    ok(lab.quests.length >= 4 && lab.quests.length <= 6, "stage " + lab.at + " has " + lab.quests.length + " quests");
    const ids = new Set();
    for (const qq of lab.quests) {
      ok(qq.id && !ids.has(qq.id), "unique id " + qq.id + " in stage " + lab.at);
      ids.add(qq.id);
      for (const k of ["title", "goal", "hint", "solution"]) ok(typeof qq[k] === "string" && qq[k], lab.at + "/" + qq.id + " " + k);
      // the terminal's "show me" button types the solution on one line
      ok(qq.solution.indexOf("\n") < 0, lab.at + "/" + qq.id + " solution is one line");
      ok(typeof qq.check === "function", lab.at + "/" + qq.id + " check");
      ok(WRONG[lab.at + "/" + qq.id], "wrong attempts listed for " + lab.at + "/" + qq.id);
    }
  }
});

for (const lab of LABS) {
  test("stage " + lab.at + ": nothing passes on an empty result in a fresh sandbox", () => {
    const sh = newShell(lab);
    const empty = { line: "", status: 0, stdout: "", stderr: "", trace: [] };
    for (const qq of lab.quests) {
      const v = passes(qq, empty, sh);
      ok(v === false, lab.at + "/" + qq.id + " on empty result gave " + v);
      ok(passes(qq, null, sh) === false, lab.at + "/" + qq.id + " on null result");
    }
  });

  test("stage " + lab.at + ": every solution in order, in one sandbox, passes its quest", () => {
    const sh = newShell(lab);
    let last = { line: "", status: 0, stdout: "", stderr: "", trace: [] };
    for (const qq of lab.quests) {
      ok(passes(qq, last, sh) === false, qq.id + " already solved by the previous step's result: " + JSON.stringify(last.line));
      last = runLine(sh, qq.solution);
      const v = passes(qq, last, sh);
      ok(v === true, qq.id + ": solution did not pass (" + v + "): " + qq.solution + "\n     " + describe(last));
    }
  });

  lab.quests.forEach((qq, i) => {
    test("stage " + lab.at + " quest " + qq.id + ": wrong attempts fail", () => {
      for (const w of WRONG[lab.at + "/" + qq.id] || []) {
        const sh = newShell(lab);
        for (let j = 0; j < i; j++) runLine(sh, lab.quests[j].solution);
        const r = runLine(sh, w);
        const v = passes(qq, r, sh);
        ok(v === false, "wrong attempt passed (" + v + "): " + w + "\n     " + describe(r));
      }
    });
  });
}

test("mount: hands the lab's files, quests and options to window.LearnTerminal", () => {
  const saved = GNUSH.mountTerminal;
  const calls = [];
  GNUSH.mountTerminal = (host, opts) => { calls.push({ host, opts }); return { destroy() {} }; };
  try {
    for (const lab of LABS) {
      const host = { tag: "host" + lab.at };
      lab.mount(host);
      const c = calls[calls.length - 1];
      ok(c && c.host === host, "host passed for " + lab.at);
      eq(c.opts.storageKey, "bash-" + lab.at);
      eq(c.opts.compact, true);
      eq(c.opts.rows, 14);
      ok(c.opts.quests === lab.quests && c.opts.files === lab.files, "quests and files for " + lab.at);
      ok(c.opts.intro === lab.intro, "intro for " + lab.at);
    }
  } finally {
    if (saved) GNUSH.mountTerminal = saved; else delete GNUSH.mountTerminal;
  }
});

done("bash practice");
