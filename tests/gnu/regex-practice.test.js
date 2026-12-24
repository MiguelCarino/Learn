/* Carino Learn — tests for js/courses/regex-practice.js (the Regex course mini-labs).
   For every lab, in ONE fresh sandbox built with the lab's own files:
     - each quest's solution, run after the solutions of the quests before it, passes its check;
     - the quest is not already passed by the previous step's result (no auto-solve);
     - a few plausible wrong attempts do NOT pass it;
     - checks never throw on an empty result.
   Also: the labs register at stages 0..12 and mount through window.LearnTerminal with the
   right options (here a stub that calls GNUSH.mountTerminal directly).
   Run:  podman run --rm --security-opt label=disable -v "$PWD":/w:ro -w /w \
           docker.io/library/node:22-alpine node tests/gnu/regex-practice.test.js */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const K = require("./load.js");
const { GNUSH, test, eq, ok, done, root } = K;

// js/app.js defines window.LearnTerminal (it fetches the terminal, then calls GNUSH.mountTerminal)
const mounts = [];
globalThis.LearnTerminal = { mount(host, opts) { mounts.push({ host, opts }); return GNUSH.mountTerminal(host, opts); } };
vm.runInThisContext(fs.readFileSync(path.join(root, "js/courses/regex-practice.js"), "utf8"), { filename: "js/courses/regex-practice.js" });
const LABS = (globalThis.COURSE_MINILABS || {}).regex || [];

// Wrong attempts: "stage/questId" -> command lines that must NOT pass that quest
// (run in the state reached just before that quest's solution).
const WRONG = {
  "0/lit": ["grep -i 'cat' pets.txt", "cat pets.txt", "printf 'the cat sat\\ncategory five\\nscatter the seeds\\n'"],
  "0/icase": ["grep 'cat' pets.txt", "grep -i 'the' pets.txt"],
  "0/count": ["echo 2", "grep -c 'cat' pets.txt", "grep 'dog' pets.txt"],
  "0/num": ["grep 'dog' pets.txt", "grep -n 'cat' pets.txt"],
  "0/invert": ["grep -v 'cat' pets.txt", "grep -vi 'dog' pets.txt"],
  "1/dot": ["grep -E '3\\.14' nums.txt", "grep -E '3' nums.txt"],
  "1/escape": ["grep -E '3.14' nums.txt", "grep -E '1.4' nums.txt"],
  "1/domain": ["grep -E 'example.com' urls.txt", "grep -oE 'example.com' urls.txt"],
  "1/question": ["grep -E '.' faq.txt", "grep -E 'it' faq.txt"],
  "1/backslash": ["grep -o 'C:\\Users' faq.txt", "grep 'C:' faq.txt"],
  "2/set": ["grep -E 'gr.y' colors.txt", "grep -E 'gr[aeo]y' colors.txt"],
  "2/more": ["grep -E 'gr[ae]y' colors.txt", "grep -E 'gr.y' colors.txt"],
  "2/digit": ["grep '[0-9]' mixed.txt", "grep -oE '[0-9]+' mixed.txt"],
  "2/negate": ["grep -o '[^a-z ]' mixed.txt", "grep -o '[a-zA-Z0-9 ]' mixed.txt"],
  "2/posix": ["grep -o '[[:alpha:]]' mixed.txt", "grep -o '[A-Z]+' mixed.txt"],
  "3/digits": ["grep -oP '\\d' order.txt", "grep -oE '\\d+' order.txt"],
  "3/time": ["grep -oP '\\d+:\\d+' times.txt", "grep -oP '\\d:\\d\\d' times.txt"],
  "3/word": ["grep -oP '[a-z]+' words.txt", "grep -oP '\\S+' words.txt"],
  "3/notdigit": ["grep -oP '\\d+' code.txt", "grep -oP '\\w+' code.txt"],
  "3/nonspace": ["grep -oP '\\s+' spaced.txt", "grep -oP '\\w' spaced.txt"],
  "4/start": ["grep 'Error' log.txt", "grep 'Error$' log.txt"],
  "4/end": ["grep 'done' log.txt", "grep '^done' log.txt"],
  "4/blank": ["grep -c '^$' log.txt", "grep -n '^' log.txt", "grep -n 'done' log.txt"],
  "4/exact": ["grep '^ok' answers.txt", "grep 'ok$' answers.txt", "grep -i '^ok$' answers.txt"],
  "4/word": ["grep 'cat' pets.txt", "grep -P '\\bcat' pets.txt"],
  "4/inside": ["grep -P '\\Bcat' pets.txt", "grep -P 'cat\\B' pets.txt"],
  "5/optional": ["grep -E 'colou*r' spell.txt", "grep -E 'col' spell.txt"],
  "5/plus": ["grep -E 'go*gle' google.txt", "grep -E 'goo+gle' google.txt"],
  "5/range": ["grep -E 'go{2,}gle' google.txt", "grep -E 'go+gle' google.txt"],
  "5/phone": ["grep -E '[0-9]{3}-[0-9]{4}' phones.txt", "grep -E '^[0-9]{3}-[0-9]{4}' phones.txt"],
  "5/year": ["grep -oE '[0-9]{4}' years.txt", "grep -oE '[0-9]+' years.txt"],
  "6/greedy": ["grep '<' tags.html", "cat tags.html", "grep -oP '<.*?>' tags.html"],
  "6/lazy": ["grep -oE '<.*>' tags.html", "grep -oP '<.+>' tags.html"],
  "6/quotes": ["grep -oE '\".*\"' quotes.txt", "grep -oE '[a-z]+' quotes.txt"],
  "6/words": ["grep -oP 'start.*end' blocks.txt", "grep -oE 'start.*end' blocks.txt"],
  "6/strip": ["sed -E 's/<.*>//g' tags.html", "sed -E 's/<[^>]*>//' tags.html"],
  "7/or": ["grep -E 'cat' animals.txt", "grep -E '^cat|dog$' animals.txt"],
  "7/exact": ["grep -E '^cat|dog$' animals.txt", "grep -E 'cat|dog' animals.txt"],
  "7/repeat": ["grep -E '(ha)+' laughs.txt", "grep -E '^ha+$' laughs.txt"],
  "7/scheme": ["grep -oE 'https?://' urls.txt", "grep -oE '[a-z]+:' urls.txt"],
  "7/ext": ["grep -E '.(jpg|png|gif)$' files.txt", "grep -E '\\.(jpg|png|gif)' files.txt"],
  "8/swap": ["sed -E 's/(\\w+) (\\w+)/\\1 \\2/' names.txt", "sed -E 's/(\\w+) (\\w+)/\\2/' names.txt"],
  "8/date": ["sed -E 's/-/\\//g' dates.txt", "sed -E 's|([0-9]{4})-([0-9]{2})-([0-9]{2})|\\1/\\2/\\3|' dates.txt"],
  "8/double": ["grep -E '(.)(.)' words.txt", "grep -E 'oo|ee' words.txt"],
  "8/repeat": ["grep -E '(\\w+) \\1' dup.txt", "grep -E 'is is' dup.txt"],
  "8/dedupe": ["sed -E 's/(\\w+) \\1/\\1/g' dup.txt", "sed -E 's/\\b(\\w+) \\1\\b//g' dup.txt"],
  "9/ahead": ["grep -oP '\\d+px' css.txt", "grep -oP '\\d+' css.txt"],
  "9/notahead": ["grep -P 'foo(?=bar)' foo.txt", "grep 'foo' foo.txt"],
  "9/behind": ["grep -oP '\\$\\d+' prices.txt", "grep -oP '\\d+' prices.txt"],
  "9/notbehind": ["grep -oP '\\bword\\b' tags.txt", "grep -oP 'word' tags.txt"],
  "9/password": ["grep -P '^.{8,}$' passwords.txt", "grep -P '[0-9]' passwords.txt"],
  "10/brelit": ["grep -E 'a{2,3}' aa.txt", "grep 'a' aa.txt"],
  "10/brecount": ["grep 'a{2,}' aa.txt", "grep 'a\\{3,\\}' aa.txt"],
  "10/stray": ["grep -P '\\d' nums.txt", "grep -E '[0-9]' nums.txt", "echo 'grep: warning: stray \\ before d' >&2"],
  "10/pcre": ["grep -P '\\d{2,3}' nums.txt", "grep -oP '\\d{2,3}' nums.txt"],
  "10/icase": ["grep 'hello' hello.txt", "grep -i 'hel' hello.txt"],
  "11/ip": ["grep -oE '[0-9.]+' web.log", "grep -oE '^[0-9.]+' web.log | sort -u"],
  "11/dates": ["grep -oE '[0-9]+-[0-9]+-[0-9]+' notes.txt", "grep -E '[0-9]{4}-[0-9]{2}-[0-9]{2}' notes.txt"],
  "11/domain": ["sed -E 's/@.*//' emails.txt", "sed -E 's/.*\\.//' emails.txt"],
  "11/get": ["awk '{print $7}' web.log", "awk '/GET/ {print $6}' web.log"],
  "11/errors": ["awk '$9 ~ /5/ {print $1, $9}' web.log", "awk '$9 ~ /^[45]/ {print $1}' web.log"],
  "12/extract": [
    "sed -E 's/^([0-9.]+).*\"[A-Z]+ (.*)\".* ([0-9]{3}).*/\\1 | \\2 | \\3/' access.log",
    "sed -E 's/^([0-9.]+).*\"([^\"]+)\".* ([0-9]{3}) .*/\\1 | \\2 | \\3/' access.log",
  ],
  "12/bytes": [
    "sed -E 's/^([0-9.]+).*\"[A-Z]+ ([^\"]+)\".* ([0-9]{3}) .*/\\1 | \\2 | \\3/' access.log",
    "sed -E 's/^([0-9.]+).*\"[A-Z]+ ([^\"]+)\".* ([0-9]{3}) ([0-9])$/\\1 | \\2 | \\3 | \\4/' access.log",
  ],
  "12/valid": ["grep -P '[\\w.+-]+@[\\w-]+\\.[\\w.-]+' addresses.txt", "grep '@' addresses.txt"],
  "12/invalid": ["grep -vP '[\\w.+-]+@[\\w-]+\\.[\\w.-]+' addresses.txt", "grep -v '@' addresses.txt"],
  "12/top": [
    "grep -oE '^[0-9.]+' access.log | uniq -c | sort -rn | head -n 1",
    "grep -oE '^[0-9.]+' access.log | sort | uniq -c | sort -n | head -n 1",
    "echo '      3 10.0.0.7'",
  ],
};

const missingSeen = new Set();
// the same options js/gnu/term.js uses for its sandbox
function newShell(files) { return GNUSH.createShell({ files: Object.keys(files).map((p) => ({ path: p, data: files[p] })), interactive: true }); }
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

// mount every lab once through the stub to get its options (files, quests...)
const saved = GNUSH.mountTerminal;
GNUSH.mountTerminal = (host, opts) => ({ host, opts, destroy() {} });
const OPTS = {};
for (const lab of LABS) OPTS[lab.at] = lab.mount({ tag: "host" + lab.at }).opts;
if (saved) GNUSH.mountTerminal = saved; else delete GNUSH.mountTerminal;

test("labs: one per stage 0..12, each with 4-6 well-formed quests", () => {
  eq(LABS.map((l) => l.at), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const lab of LABS) {
    eq(lab.title, "Try it in the GNU terminal", "title of " + lab.at);
    ok(typeof lab.blurb === "string" && lab.blurb.length > 20, "blurb of " + lab.at);
    const o = OPTS[lab.at];
    ok(o && o.files && Object.keys(o.files).length, "files of " + lab.at);
    ok(Object.keys(o.files).every((p) => p.indexOf("/home/learner/") === 0), "files live in the home folder, " + lab.at);
    const quests = o.quests;
    ok(quests.length >= 4 && quests.length <= 6, "stage " + lab.at + " has " + quests.length + " quests");
    const ids = new Set();
    for (const q of quests) {
      ok(q.id && !ids.has(q.id), "unique id " + q.id + " in stage " + lab.at);
      ids.add(q.id);
      for (const k of ["title", "goal", "hint", "solution"]) ok(typeof q[k] === "string" && q[k], lab.at + "/" + q.id + " " + k);
      ok(typeof q.check === "function", lab.at + "/" + q.id + " check");
      ok(WRONG[lab.at + "/" + q.id], "wrong attempts listed for " + lab.at + "/" + q.id);
    }
  }
});

test("mount: goes through window.LearnTerminal with compact, rows 14, storageKey regex-N and an intro", () => {
  eq(mounts.length, LABS.length);
  LABS.forEach((lab, i) => {
    const m = mounts[i];
    eq(m.host.tag, "host" + lab.at);
    eq(m.opts.storageKey, "regex-" + lab.at);
    eq(m.opts.compact, true);
    eq(m.opts.rows, 14);
    ok(typeof m.opts.intro === "string" && m.opts.intro, "intro for " + lab.at);
  });
});

test("load: the file does not touch GNUSH at load time", () => {
  const src = fs.readFileSync(path.join(root, "js/courses/regex-practice.js"), "utf8");
  ok(!/GNUSH/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), "regex-practice.js mentions GNUSH in code");
});

for (const lab of LABS) {
  const { files, quests } = OPTS[lab.at];
  test("stage " + lab.at + ": nothing passes on an empty or null result", () => {
    const sh = newShell(files);
    const empty = { line: "", status: 0, stdout: "", stderr: "", trace: [] };
    for (const q of quests) {
      const v = passes(q, empty, sh);
      ok(v === false, lab.at + "/" + q.id + " on empty result gave " + v);
      ok(passes(q, null, sh) === false, lab.at + "/" + q.id + " on null result");
    }
  });

  test("stage " + lab.at + ": every solution passes in order, in one shell", () => {
    const sh = newShell(files);
    let last = { line: "", status: 0, stdout: "", stderr: "", trace: [] };
    for (const q of quests) {
      ok(passes(q, last, sh) === false, q.id + " already solved by the previous step's result: " + JSON.stringify(last.line));
      last = runLine(sh, q.solution);
      const v = passes(q, last, sh);
      ok(v === true, "solution of " + q.id + " did not pass (" + v + "): " + q.solution + "\n     " + describe(last));
    }
  });

  quests.forEach((q, i) => {
    test("stage " + lab.at + " quest " + q.id + ": wrong attempts fail", () => {
      for (const w of WRONG[lab.at + "/" + q.id] || []) {
        const sh = newShell(files);
        for (let j = 0; j < i; j++) runLine(sh, quests[j].solution);
        const r = runLine(sh, w);
        const v = passes(q, r, sh);
        ok(v === false, "wrong attempt passed (" + v + "): " + w + "\n     " + describe(r));
      }
    });
  });
}

if (missingSeen.size) console.log("commands not available in the sandbox: " + Array.from(missingSeen).sort().join(", "));
done("regex practice");
