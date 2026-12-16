/* Carino Learn — tests for js/courses/gnu-practice.js (the GNU stage 0–11 mini-labs).
   For every lab, in a sandbox built with the lab's own files:
     - each quest's solution, run after the solutions of the quests before it, passes its check;
     - the quest is not already passed by the previous step's result (no auto-solve);
     - a few plausible wrong attempts do NOT pass it;
     - checks never throw on an empty result.
   Also: the labs register at stages 0..11, mount through GNUSH.mountTerminal with the right
   options, and show a fallback note when the terminal is missing.
   Run:  scratchpad/jsnode /w/tests/gnu/practice.test.js */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const K = require("./load.js");
const { GNUSH, test, eq, ok, done, root } = K;

vm.runInThisContext(fs.readFileSync(path.join(root, "js/courses/gnu-practice.js"), "utf8"), { filename: "js/courses/gnu-practice.js" });
const LABS = (globalThis.COURSE_MINILABS || {}).gnu || [];
const HOME = "/home/learner";

// Wrong attempts: "stage/questId" -> command lines that must NOT pass that quest
// (run in the state reached just before that quest's solution).
const WRONG = {
  "0/cat": ["head -n 2 fruit.txt", "cat notes.txt"],
  "0/head": ["head -n 2 fruit.txt", "cat fruit.txt"],
  "0/tail": ["tail -n 2 fruit.txt", "head -n 1 fruit.txt"],
  "0/wc": ["echo 5", "wc -l notes.txt", "wc -c fruit.txt"],
  "0/syslog": ["tail -n 2 /var/log/syslog", "head -n 3 /var/log/syslog"],
  "0/help": ["wc fruit.txt", "ls --help"],
  "1/hidden": ["ls", "ls -l"],
  "1/lh": ["ls -l photos", "ls photos"],
  "1/stat": ["ls -l notes.txt", "stat fruit.txt"],
  "1/file": ["file notes.txt", "ls -l photos/cat.jpg"],
  "1/du": ["du -ah photos", "ls -lh photos"],
  "1/df": ["du -sh .", "echo Filesystem"],
  "2/pipe": ["wc -l fruit.txt", "cat fruit.txt | wc -c"],
  "2/log": ["wc -l notes.txt", "echo 40", "wc -w access.log"],
  "2/usrbin": ["ls /usr/bin | head -n 5", "ls /etc | wc -l"],
  "2/words": ["cat poem.txt | wc -l", "wc -w poem.txt"],
  "2/three": ["cat /etc/passwd | head -n 3 | wc -l", "cat /etc/passwd | head -n 2 | wc -c"],
  "2/ips": ["cut -d' ' -f1 access.log | wc -l", "cut -d' ' -f1 access.log | sort -u"],
  "3/numeric": ["sort nums.txt", "sort -rn nums.txt"],
  "3/biggest": ["sort -r numbers.txt", "sort -n numbers.txt"],
  "3/freq": ["sort items.txt | uniq -c", "uniq -c items.txt | sort -rn", "sort items.txt | uniq"],
  "3/top": ["sort fruit.txt | uniq -c | sort -n | head -n 1", "sort fruit.txt | uniq -c | sort -rn"],
  "3/distinct": ["uniq words.txt | wc -l", "wc -l words.txt"],
  "3/byage": ["sort people.csv", "sort -t, -k2 -rn people.csv", "cat people.csv"],
  "4/files": ["find demo", "find demo -type d"],
  "4/name": ["find demo -name '*.log'", "find demo -type f"],
  "4/logs": ["find data -name '*.txt'", "find data -type f"],
  "4/big": ["find photos -type f", "find photos -type f -size -100k"],
  "4/recent": ["find . -type f", "find . -type f -mtime +1"],
  "4/exec": ["find data -name '*.log'", "find data -name '*.txt' -exec wc -l {} \\;"],
  "5/i": ["grep error log.txt", "grep ERROR log.txt"],
  "5/c": ["grep -c error log.txt", "echo 2", "grep -i error log.txt"],
  "5/v": ["grep ok log.txt", "grep -v error log.txt"],
  "5/anchor": ["grep -i error log.txt", "grep -i '^error' log.txt"],
  "5/rn": ["grep -r TODO .", "grep -n TODO poem.txt"],
  "5/404": ["grep -c 404 notes.txt", "grep -c '\" 200 ' access.log", "echo 3"],
  "6/naive": ["find box -name '*.txt' -print0 | xargs -0 wc -c", "ls box"],
  "6/zero": ["find box -name '*.txt' | xargs wc -c", "wc -c box/one.txt"],
  "6/bak": ["cp box/one.txt box/one.txt.bak", "find box -name '*.txt' | xargs -I{} echo {}"],
  "6/n1": ["echo 'x y z' | xargs echo got:", "printf 'got: x\\ngot: y\\ngot: z\\n'"],
  "6/total": ["find data -name '*.log' -exec wc -l {} \\;", "wc -l data/app.log data/big.log"],
  "7/f1": ["cut -d: -f2 users.txt", "cat users.txt"],
  "7/f16": ["cut -d: -f1-6 users.txt", "cut -d: -f1 users.txt"],
  "7/upper": ["cut -d: -f1 users.txt", "tr 'a-z' 'A-Z' < users.txt"],
  "7/split": ["echo 'a,b,c'", "printf 'a\\nb\\nc\\n'", "echo 'a,b,c' | tr ',' ' '"],
  "7/cities": ["cut -d, -f3 people.csv", "cut -d, -f3 people.csv | sort -u", "cut -d, -f3 people.csv | tail -n +2"],
  "8/first": ["sed 's/cat/dog/g' text.txt", "cat text.txt"],
  "8/global": ["sed 's/cat/dog/' text.txt", "sed 's/cat/bird/g' text.txt"],
  "8/delete": ["sed '/cat/d' text.txt", "grep dog text.txt"],
  "8/range": ["sed -n '1,2p' notes.txt", "sed '2,3p' notes.txt"],
  "8/inplace": ["sed 's/cat/dog/g' text.txt", "sed -i 's/cat/dog/' text.txt"],
  "8/csv": ["sed 's/,/ | /' people.csv", "cat people.csv"],
  "9/names": ["awk '{print $2}' scores.txt", "awk '{print}' scores.txt"],
  "9/filter": ["awk '$2 > 70 {print $1}' scores.txt", "awk '$2 < 80 {print $1}' scores.txt"],
  "9/sum": ["awk '{print $2}' scores.txt", "echo 253"],
  "9/avg": ["awk '{sum += $2} END {print sum}' scores.txt", "awk '{sum += $2} END {print sum/2}' scores.txt"],
  "9/dept": ["awk -F, '{print $4}' people.csv", "awk -F, 'NR > 1 {sum[$4] += $2} END {for (d in sum) print d, sum[d]}' people.csv"],
  "9/F": ["awk -F: '{print $1}' /etc/passwd", "awk -F: '$3 > 1000 {print $1}' /etc/passwd"],
  "10/ls": ["ls -l notes.txt", "ls script.sh"],
  "10/denied": ["cat /etc/passwd", "cat /etc/nope"],
  "10/run": ["chmod u+x script.sh", "sh script.sh"],
  "10/private": ["chmod 600 script.sh", "chmod 755 script.sh"],
  "10/755": ["chmod 755 script.sh", "stat -c '%A %a %U' script.sh", "chmod 775 script.sh && stat -c '%A %a %U' script.sh"],
  "10/umask": ["echo 0022", "umask -S"],
  "11/create": ["tar -cf project.tgz project/", "touch project.tgz"],
  "11/list": ["tar -tzf project.tgz project/nope", "ls project"],
  "11/extract": ["tar -xzf project.tgz", "mkdir restore"],
  "11/gzip": ["gzip -k access.log", "gzip -c access.log > access.log.gz"],
  "11/gunzip": ["gunzip -c access.log.gz", "ls"],
  "11/capstone": [
    "find . -name '*.txt' -print0 | xargs -0 cat | tr 'A-Z' 'a-z' | tr -s ' ' '\\n' | sort | uniq -c | sort -n | head -n 5",
    "find . -name '*.txt' -print0 | xargs -0 cat | tr -s ' ' '\\n' | sort | uniq -c | sort -rn | head -n 3",
  ],
};

const missingSeen = new Set();
// the same options js/gnu/term.js uses for its sandbox
function newShell(lab) { return GNUSH.createShell({ files: Object.keys(lab.files).map((p) => ({ path: p, data: lab.files[p] })), interactive: true }); }
function runLine(sh, line) {
  const r = sh.run(line);
  r.line = line;
  for (const t of r.trace || []) if (t.status === 127 || /command not found|does not include/.test(t.stderr || "")) missingSeen.add(t.cmd);
  return r;
}
function describe(r) {
  return "status " + r.status + "\n     stdout " + JSON.stringify(String(r.stdout).slice(0, 400)) +
    "\n     stderr " + JSON.stringify(String(r.stderr).slice(0, 300));
}
function passes(q, r, sh) {
  try { return !!q.check(r, sh); } catch (e) { return "threw: " + (e && e.stack || e); }
}

test("labs: one per stage 0..11, each with 4-6 well-formed quests", () => {
  eq(LABS.map((l) => l.at), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  for (const lab of LABS) {
    eq(lab.title, "Try it in the GNU terminal", "title of " + lab.at);
    ok(typeof lab.blurb === "string" && lab.blurb.length > 20, "blurb of " + lab.at);
    ok(typeof lab.mount === "function", "mount of " + lab.at);
    ok(lab.quests.length >= 4 && lab.quests.length <= 6, "stage " + lab.at + " has " + lab.quests.length + " quests");
    const ids = new Set();
    for (const q of lab.quests) {
      ok(q.id && !ids.has(q.id), "unique id " + q.id + " in stage " + lab.at);
      ids.add(q.id);
      for (const k of ["title", "goal", "hint", "solution"]) ok(typeof q[k] === "string" && q[k], lab.at + "/" + q.id + " " + k);
      ok(typeof q.check === "function", lab.at + "/" + q.id + " check");
      ok(WRONG[lab.at + "/" + q.id], "wrong attempts listed for " + lab.at + "/" + q.id);
    }
  }
});

for (const lab of LABS) {
  test("stage " + lab.at + ": nothing passes on an empty result in a fresh sandbox", () => {
    const sh = newShell(lab);
    const empty = { line: "", status: 0, stdout: "", stderr: "", trace: [] };
    for (const q of lab.quests) {
      const v = passes(q, empty, sh);
      ok(v === false, lab.at + "/" + q.id + " on empty result gave " + v);
      ok(passes(q, null, sh) === false, lab.at + "/" + q.id + " on null result");
    }
  });

  lab.quests.forEach((q, i) => {
    test("stage " + lab.at + " quest " + q.id + ": solution passes, wrong attempts fail", () => {
      // replay the earlier solutions to reach the state this quest starts from
      const replay = () => {
        const sh = newShell(lab);
        let last = { line: "", status: 0, stdout: "", stderr: "", trace: [] };
        for (let j = 0; j < i; j++) {
          last = runLine(sh, lab.quests[j].solution);
          ok(passes(lab.quests[j], last, sh) === true, "earlier quest " + lab.quests[j].id + " failed while replaying: " + describe(last));
        }
        return { sh, last };
      };
      for (const w of WRONG[lab.at + "/" + q.id] || []) {
        const { sh } = replay();
        const r = runLine(sh, w);
        const v = passes(q, r, sh);
        ok(v === false, "wrong attempt passed (" + v + "): " + w + "\n     " + describe(r));
      }
      const { sh, last } = replay();
      ok(passes(q, last, sh) === false, "already solved by the previous step's result: " + JSON.stringify(last.line));
      const r = runLine(sh, q.solution);
      const v = passes(q, r, sh);
      ok(v === true, "solution did not pass (" + v + "): " + q.solution + "\n     " + describe(r));
    });
  });
}

test("mount: passes the lab's files, quests and options to GNUSH.mountTerminal", () => {
  const saved = GNUSH.mountTerminal;
  const calls = [];
  GNUSH.mountTerminal = (host, opts) => { calls.push({ host, opts }); return { destroy() {} }; };
  try {
    for (const lab of LABS) {
      const host = { tag: "host" + lab.at };
      lab.mount(host);
      const c = calls[calls.length - 1];
      ok(c && c.host === host, "host passed for " + lab.at);
      eq(c.opts.storageKey, "gnu-" + lab.at);
      eq(c.opts.compact, true);
      ok(c.opts.quests === lab.quests && c.opts.files === lab.files, "quests and files for " + lab.at);
      ok(typeof c.opts.intro === "string" && c.opts.intro, "intro for " + lab.at);
    }
  } finally {
    if (saved) GNUSH.mountTerminal = saved; else delete GNUSH.mountTerminal;
  }
});

test("mount: a readable note when the terminal is missing", () => {
  const { JSDOM } = (() => { try { return require(process.env.JSDOM || "jsdom"); } catch (e) { return require("/s/nm/node_modules/jsdom"); } })();
  const dom = new JSDOM("<!doctype html><div id=h></div>");
  const savedDoc = globalThis.document, saved = GNUSH.mountTerminal;
  globalThis.document = dom.window.document;
  delete GNUSH.mountTerminal;
  try {
    const host = dom.window.document.getElementById("h");
    const res = LABS[0].mount(host);
    eq(res, null);
    ok(/could not load/.test(host.textContent), "fallback text shown: " + host.textContent);
  } finally {
    globalThis.document = savedDoc;
    if (saved) GNUSH.mountTerminal = saved;
  }
});

if (missingSeen.size) console.log("commands not available in the sandbox: " + Array.from(missingSeen).sort().join(", "));
done("gnu practice");
