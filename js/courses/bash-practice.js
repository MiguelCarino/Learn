/* =====================================================================
   Carino Learn — Bash course: hands-on practice for stages 0–11.
   One "Try it in the GNU terminal" mini-lab per stage, mounted right
   under that stage by js/app.js (window.COURSE_MINILABS.bash).
   Each lab opens the in-browser terminal through window.LearnTerminal,
   which fetches the terminal code the first time a lab mounts: never
   touch window.GNUSH while this file loads.
   Every quest's check() looks at what really happened (the output of
   the last command line, its trace, or the files and variables in the
   sandbox), never at the text the learner typed.
   Solutions are one line (the terminal's "show me" button types them),
   so scripts are written with printf '%s\n' 'line' ... > file.
   Verified by tests/gnu/bash-practice.test.js.
   ===================================================================== */
(function () {
  "use strict";
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS.bash = LABS.bash || []);
  const HOME = "/home/learner";

  /* ---------- small helpers for the checks ---------- */
  const out = (r) => (r && typeof r.stdout === "string" ? r.stdout : "");
  const errOut = (r) => (r && typeof r.stderr === "string" ? r.stderr : "");
  const trace = (r) => (r && Array.isArray(r.trace) ? r.trace : []);
  const ran = (r, name) => trace(r).some((t) => t && t.cmd === name);
  const runs = (r, name) => trace(r).filter((t) => t && t.cmd === name);
  const piped = (r) => trace(r).some((t) => t && t.stageIndex > 0);
  const lines = (s) => { s = String(s || ""); if (s === "") return []; return s.replace(/\n$/, "").split("\n"); };
  const words = (s) => String(s || "").split(/\s+/).filter(Boolean);
  const sameSet = (a, b) => a.length === b.length && a.slice().sort().join("\n") === b.slice().sort().join("\n");
  const base = (p) => String(p || "").replace(/\/+$/, "").split("/").pop();
  const abs = (p) => (p[0] === "/" ? p : HOME + "/" + p);
  function rd(sh, p) { try { return sh.fs.read(abs(p)); } catch (e) { return null; } }
  function st(sh, p) { try { return sh.fs.stat(abs(p)); } catch (e) { return null; } }
  function ls(sh, p) { try { return sh.fs.readdir(abs(p)); } catch (e) { return null; } }
  const isDir = (sh, p) => { const s = st(sh, p); return !!s && s.type === "dir"; };
  const cwd = (sh) => (sh && sh.fs ? sh.fs.cwd : "");
  const v = (sh, n) => { try { const x = sh.getVar(n); return x == null ? "" : String(x); } catch (e) { return ""; } };
  const arr = (sh, n) => { const x = sh && sh.vars ? sh.vars[n] : null; return Array.isArray(x) ? x : null; };
  // the trace entries of a script run, as `bash NAME ...`, `sh NAME` or `./NAME`
  const scriptRuns = (r, name) => trace(r).filter((t) => t && (
    ((t.cmd === "bash" || t.cmd === "sh") && Array.isArray(t.argv) && base(t.argv[1]) === name) ||
    (t.cmd !== name && base(t.cmd) === name && /\//.test(t.cmd))));
  const ranScript = (r, name) => scriptRuns(r, name).length > 0;

  // one line that writes a script: printf '%s\n' 'line 1' 'line 2' > file
  const q = (s) => "'" + s.replace(/'/g, "'\\''") + "'";
  const script = (file, body) => "printf '%s\\n' " + body.map(q).join(" ") + " > " + file;

  function add(at, blurb, intro, files, quests) {
    L.push({
      at,
      title: "Try it in the GNU terminal",
      blurb,
      intro,
      files,
      quests,
      mount(host) {
        return window.LearnTerminal.mount(host, { compact: true, rows: 14, storageKey: "bash-" + at, files, intro, quests });
      },
    });
  }

  const WRITE_SCRIPTS = "There is no full-screen editor here: write a script with `printf '%s\\n' 'line 1' 'line 2' > file.sh`, " +
    "or type `cat > file.sh <<'EOF'`, then the lines, then `EOF`.";

  /* =============================================================== 0 */
  add(0,
    "A terminal that runs in your browser (a simulation of bash and the GNU tools). Print text, find out where you are, " +
    "list what's there, move around and ask bash for help, exactly as in the code above.",
    "Type a command and press Enter. `ls` lists your home folder.",
    {},
    [
      {
        id: "echo", title: "Say something",
        goal: "Print the text `my first command`.",
        hint: "`echo \"my first command\"`",
        solution: "echo \"my first command\"",
        check: (r) => out(r) === "my first command\n",
      },
      {
        id: "pwd", title: "Where am I?",
        goal: "Ask the shell which folder you are in right now.",
        hint: "`pwd`: print working directory.",
        solution: "pwd",
        check: (r, sh) => ran(r, "pwd") && out(r) === cwd(sh) + "\n",
      },
      {
        id: "la", title: "Everything, in detail",
        goal: "Show a long listing of your home folder that includes the hidden files, like `.bashrc`.",
        hint: "`ls -la`: `-l` for long, `-a` for all.",
        solution: "ls -la",
        check: (r) => /^-[rwx-]{9}.*\s\.bashrc$/m.test(out(r)) && /^d[rwx-]{9}.*\sdata$/m.test(out(r)),
      },
      {
        id: "cdtmp", title: "Move somewhere else",
        goal: "Move into `/tmp`, then confirm it with `pwd` on the same line.",
        hint: "`cd /tmp; pwd`: `;` runs one command after the other.",
        solution: "cd /tmp; pwd",
        check: (r, sh) => cwd(sh) === "/tmp" && ran(r, "pwd") && out(r) === "/tmp\n",
      },
      {
        id: "home", title: "Back home",
        goal: "Go back to your home folder with a bare `cd`, then print where you are.",
        hint: "`cd` with nothing after it goes home. Then `pwd`.",
        solution: "cd; pwd",
        check: (r, sh) => cwd(sh) === HOME && ran(r, "pwd") && out(r) === HOME + "\n",
      },
      {
        id: "help", title: "Ask for help",
        goal: "`cd` is built into bash itself, so it has no manual page of its own. Ask bash's own `help` about it.",
        hint: "`help cd`",
        solution: "help cd",
        check: (r) => /^cd: cd \[/.test(out(r)),
      },
    ]);

  /* =============================================================== 1 */
  add(1,
    "Store values in variables and see quoting at work: double quotes expand `$var`, single quotes don't, " +
    "and braces show where a name ends. `my notes.txt` has a space in its name, to show why quotes matter.",
    "Variables live in this shell until you reset it. `echo \"$name\"` shows one.",
    { "/home/learner/my notes.txt": "Wrap every \"$var\" in double quotes.\n" },
    [
      {
        id: "who", title: "Your first variable",
        goal: "Store `world` in a variable named `who`, then print `hello world` using it.",
        hint: "`who=\"world\"` (no spaces around `=`), then `echo \"hello $who\"`.",
        solution: "who=\"world\"; echo \"hello $who\"",
        check: (r, sh) => v(sh, "who") === "world" && out(r) === "hello world\n",
      },
      {
        id: "single", title: "Single quotes keep it literal",
        goal: "Print `hello $who` exactly, dollar sign included.",
        hint: "Single quotes stop expansion: `echo 'hello $who'`.",
        solution: "echo 'hello $who'",
        check: (r) => out(r) === "hello $who\n",
      },
      {
        id: "braces", title: "Where does the name end?",
        goal: "Set `fruit=apple`, then print `I ate three apples` through the variable.",
        hint: "`$fruits` would look for a variable named `fruits`. Write `${fruit}s`.",
        solution: "fruit=apple; echo \"I ate three ${fruit}s\"",
        check: (r, sh) => v(sh, "fruit") === "apple" && out(r) === "I ate three apples\n",
      },
      {
        id: "subst", title: "Capture a command's output",
        goal: "Put the number of lines in `fruit.txt` into a variable `n` with `$( )`, then print `fruit.txt has N lines`.",
        hint: "`n=$(wc -l < fruit.txt)` gives just the number (with a file name argument, `wc` adds the name too).",
        solution: "n=$(wc -l < fruit.txt); echo \"fruit.txt has $n lines\"",
        check: (r, sh) => {
          const f = rd(sh, "fruit.txt");
          if (f == null || !ran(r, "wc")) return false;
          const c = String(lines(f).length);
          return v(sh, "n").trim() === c && out(r) === "fruit.txt has " + c + " lines\n";
        },
      },
      {
        id: "spaces", title: "A name with a space",
        goal: "Put the file name `my notes.txt` in a variable `f`, then show the file with `cat` through the variable.",
        hint: "`f=\"my notes.txt\"; cat \"$f\"`. Try it without the quotes around `$f` too.",
        solution: "f=\"my notes.txt\"; cat \"$f\"",
        check: (r, sh) => { const f = rd(sh, "my notes.txt"); return f != null && v(sh, "f") === "my notes.txt" && out(r) === f; },
      },
      {
        id: "eq", title: "The classic mistake",
        goal: "Type `x = 3`, with spaces around `=`, and read the error so you recognize it next time.",
        hint: "With spaces, bash thinks `x` is a command and `=` and `3` are its arguments.",
        solution: "x = 3",
        check: (r) => r && r.status === 127 && /\bx: command not found/.test(errOut(r)),
      },
    ]);

  /* =============================================================== 2 */
  add(2,
    "Watch the shell rewrite your command before it runs: globs match file names in `logs/` and `sheets/`, " +
    "braces generate text, and `${VAR:-default}` fills in a fallback.",
    "Tip: `echo` a pattern to see exactly what the shell turns it into.",
    {
      "/home/learner/logs/report1.log": "ok\n",
      "/home/learner/logs/reportA.log": "ok\n",
      "/home/learner/logs/report10.log": "ok\n",
      "/home/learner/logs/summary.txt": "all good\n",
      "/home/learner/sheets/apple.csv": "a,1\n",
      "/home/learner/sheets/berry.csv": "b,2\n",
      "/home/learner/sheets/cherry.csv": "c,3\n",
      "/home/learner/sheets/date.csv": "d,4\n",
      "/home/learner/sheets/notes.txt": "csv files\n",
    },
    [
      {
        id: "star", title: "Every .log file",
        goal: "Use a `*` pattern to show every `.log` file in `logs` (and nothing else).",
        hint: "`echo logs/*.log` (or `ls logs/*.log`).",
        solution: "echo logs/*.log",
        check: (r) => sameSet(words(out(r)), ["logs/report1.log", "logs/report10.log", "logs/reportA.log"]),
      },
      {
        id: "qmark", title: "Exactly one character",
        goal: "Match `report1.log` and `reportA.log` in `logs`, but not `report10.log`.",
        hint: "`?` stands for exactly one character: `echo logs/report?.log`.",
        solution: "echo logs/report?.log",
        check: (r) => sameSet(words(out(r)), ["logs/report1.log", "logs/reportA.log"]),
      },
      {
        id: "class", title: "A set of characters",
        goal: "Show the `.csv` files in `sheets` whose names start with a, b or c.",
        hint: "`[abc]` matches one of those letters: `echo sheets/[abc]*.csv`.",
        solution: "echo sheets/[abc]*.csv",
        check: (r) => sameSet(words(out(r)), ["sheets/apple.csv", "sheets/berry.csv", "sheets/cherry.csv"]),
      },
      {
        id: "mkdir", title: "Three folders at once",
        goal: "Make `project/src`, `project/test` and `project/docs` with one command.",
        hint: "`mkdir -p project/{src,test,docs}`: braces make three words.",
        solution: "mkdir -p project/{src,test,docs}",
        check: (r, sh) => ["src", "test", "docs"].every((d) => isDir(sh, "project/" + d)),
      },
      {
        id: "range", title: "A padded range",
        goal: "Print the numbers `01` to `10`, zero-padded, on one line, with a brace range.",
        hint: "`echo {01..10}`",
        solution: "echo {01..10}",
        check: (r) => out(r) === "01 02 03 04 05 06 07 08 09 10\n",
      },
      {
        id: "default", title: "A fallback value",
        goal: "Set `NAME=Ada` and print `Hi ${NAME:-stranger}`; then `unset NAME` and print the very same thing again, on one line. You should see `Hi Ada`, then `Hi stranger`.",
        hint: "`NAME=Ada; echo \"Hi ${NAME:-stranger}\"; unset NAME; echo \"Hi ${NAME:-stranger}\"`",
        solution: "NAME=Ada; echo \"Hi ${NAME:-stranger}\"; unset NAME; echo \"Hi ${NAME:-stranger}\"",
        check: (r, sh) => out(r) === "Hi Ada\nHi stranger\n" && v(sh, "NAME") === "" && ran(r, "unset"),
      },
    ]);

  /* =============================================================== 3 */
  add(3,
    "Plumb the three channels: write a file with `>`, add to it with `>>`, feed it to commands with `|` and `<`, " +
    "and send error messages into a file or into `/dev/null`.",
    "Every quest is one command line. `cat basket.txt` shows the file once you have made it.",
    {},
    [
      {
        id: "create", title: "Fill a basket",
        goal: "Create `basket.txt` holding `banana`, `apple`, `cherry`, `apple`, one per line.",
        hint: "`printf 'banana\\napple\\ncherry\\napple\\n' > basket.txt` (`echo -e` works too).",
        solution: "printf 'banana\\napple\\ncherry\\napple\\n' > basket.txt",
        check: (r, sh) => rd(sh, "basket.txt") === "banana\napple\ncherry\napple\n",
      },
      {
        id: "append", title: "Add, don't replace",
        goal: "Add `date` as a fifth line at the end of `basket.txt`.",
        hint: "`>>` appends: `echo date >> basket.txt`. A single `>` would wipe the file first.",
        solution: "echo date >> basket.txt",
        check: (r, sh) => rd(sh, "basket.txt") === "banana\napple\ncherry\napple\ndate\n",
      },
      {
        id: "count", title: "Count each fruit",
        goal: "Pipe the sorted basket into `uniq -c` to count how many of each fruit there are.",
        hint: "`sort basket.txt | uniq -c` (`uniq` only merges lines that are next to each other).",
        solution: "sort basket.txt | uniq -c",
        check: (r, sh) => {
          const f = rd(sh, "basket.txt");
          if (f == null || !piped(r)) return false;
          const c = {};
          lines(f).forEach((x) => { c[x] = (c[x] || 0) + 1; });
          const want = Object.keys(c).sort().map((k) => c[k] + " " + k);
          return lines(out(r)).map((x) => x.trim().replace(/\s+/, " ")).join("\n") === want.join("\n");
        },
      },
      {
        id: "stdin", title: "Feed a file in",
        goal: "Count the lines of `basket.txt` with `wc -l`, reading the file through `<` so only the number prints.",
        hint: "`wc -l < basket.txt`",
        solution: "wc -l < basket.txt",
        check: (r, sh) => { const f = rd(sh, "basket.txt"); return f != null && ran(r, "wc") && out(r).trim() === String(lines(f).length); },
      },
      {
        id: "both", title: "Output and errors together",
        goal: "Run `ls /etc/hostname /missing` and send both its normal output and its error into `all.txt`.",
        hint: "`ls /etc/hostname /missing > all.txt 2>&1`: first stdout to the file, then stderr to where stdout goes.",
        solution: "ls /etc/hostname /missing > all.txt 2>&1",
        check: (r, sh) => { const f = rd(sh, "all.txt"); return f != null && /^\/etc\/hostname$/m.test(f) && /cannot access '\/missing'/.test(f); },
      },
      {
        id: "null", title: "Throw errors away",
        goal: "Run `ls /nope` with its error message thrown away, then print `(error was hidden)`.",
        hint: "`ls /nope 2> /dev/null; echo \"(error was hidden)\"`",
        solution: "ls /nope 2> /dev/null; echo \"(error was hidden)\"",
        check: (r) => trace(r).some((t) => t.cmd === "ls" && t.status !== 0) && errOut(r) === "" && out(r) === "(error was hidden)\n",
      },
    ]);

  /* =============================================================== 4 */
  const OOPS = ["#!/usr/bin/env bash", "echo before", "dat", "echo after"];
  const GREET = ["#!/usr/bin/env bash", "echo \"This script is called: $0\"", "echo \"You are in: $(pwd)\""];
  add(4,
    "Write `greet.sh`, run it with `bash`, make it executable with `chmod +x` and run it as a program with `./`. " +
    "Then see what a script does when one of its lines fails.",
    WRITE_SCRIPTS,
    {},
    [
      {
        id: "write", title: "Write the script",
        goal: "Create `greet.sh`: line 1 is the shebang `#!/usr/bin/env bash`, then `echo \"This script is called: $0\"` and `echo \"You are in: $(pwd)\"`.",
        hint: "One line does it: `" + script("greet.sh", GREET) + "`. Check it with `cat greet.sh`.",
        solution: script("greet.sh", GREET),
        check: (r, sh) => {
          const f = rd(sh, "greet.sh");
          return f != null && /^#!\s*(\/usr\/bin\/env\s+bash|\/bin\/bash)\s*\n/.test(f) && lines(f).length >= 2;
        },
      },
      {
        id: "bash", title: "Run it the easy way",
        goal: "Run `greet.sh` by handing it to `bash`. Its first line shows the name it got through `$0`.",
        hint: "`bash greet.sh`",
        solution: "bash greet.sh",
        check: (r) => scriptRuns(r, "greet.sh").some((t) => t.status === 0) && /greet\.sh/.test(out(r)),
      },
      {
        id: "denied", title: "Not a program yet",
        goal: "Try to run it as a program with `./greet.sh` and read the error. (`ls -l greet.sh` shows why: no `x`.)",
        hint: "`./greet.sh`",
        solution: "./greet.sh",
        check: (r) => r && r.status === 126 && /greet\.sh: Permission denied/.test(errOut(r)),
      },
      {
        id: "chmod", title: "Make it executable",
        goal: "Give `greet.sh` execute permission, then show its long listing to spot the new `x`.",
        hint: "`chmod +x greet.sh && ls -l greet.sh`",
        solution: "chmod +x greet.sh && ls -l greet.sh",
        check: (r, sh) => { const s = st(sh, "greet.sh"); return !!s && (s.mode & 0o100) !== 0 && /^-rwx.*greet\.sh$/m.test(out(r)); },
      },
      {
        id: "dot", title: "Run it as a program",
        goal: "Now run it as a program, with `./`. What does `$0` say this time?",
        hint: "`./greet.sh` (plain `greet.sh` is not found: the shell does not look in the current folder).",
        solution: "./greet.sh",
        check: (r) => trace(r).some((t) => base(t.cmd) === "greet.sh" && /\//.test(t.cmd) && t.status === 0) && /\.\/greet\.sh/.test(out(r)),
      },
      {
        id: "oops", title: "A typo in a script",
        goal: "Write `oops.sh` with `echo before`, then a typo line `dat`, then `echo after`, and run it. Does it stop at the error?",
        hint: "`" + script("oops.sh", OOPS) + " && bash oops.sh`",
        solution: script("oops.sh", OOPS) + " && bash oops.sh",
        check: (r) => r && r.status === 0 && /line \d+: \S+: command not found/.test(errOut(r)) && lines(out(r)).length >= 2,
      },
    ]);

  /* =============================================================== 5 */
  const CHECK = ["#!/usr/bin/env bash", "target=\"$1\"", "if [[ -e \"$target\" ]]; then", "    echo \"$target exists\"", "else", "    echo \"$target is missing\"", "fi"];
  add(5,
    "Read exit statuses and make decisions with `if`, `[[ ]]`, `&&` and `||`, then write the stage's `check.sh` and run it " +
    "on a file that exists and one that doesn't.",
    "`echo $?` shows the exit status of the command before it: 0 means success. " + WRITE_SCRIPTS,
    {},
    [
      {
        id: "status", title: "A failure's exit status",
        goal: "Run `ls /nope` with its error hidden, then print its exit status. It is not 0.",
        hint: "`ls /nope 2>/dev/null; echo $?`",
        solution: "ls /nope 2>/dev/null; echo $?",
        check: (r) => { const t = runs(r, "ls"); return t.length > 0 && t[0].status !== 0 && out(r) === t[0].status + "\n"; },
      },
      {
        id: "numbers", title: "Compare numbers",
        goal: "Set `a=3 b=10`, then print `smaller` if `$a` is numerically less than `$b`, else `bigger`.",
        hint: "`a=3 b=10; if [[ \"$a\" -lt \"$b\" ]]; then echo smaller; else echo bigger; fi`. Try `<` instead of `-lt`: it compares as text.",
        solution: "a=3 b=10; if [[ \"$a\" -lt \"$b\" ]]; then echo smaller; else echo bigger; fi",
        check: (r, sh) => v(sh, "a") === "3" && v(sh, "b") === "10" && out(r) === "smaller\n",
      },
      {
        id: "kind", title: "File, folder or nothing",
        goal: "Set `f=data`, then use `if`, `elif` and `else` to print `file` for a regular file, `directory` for a folder, `missing` otherwise.",
        hint: "`f=data; if [[ -f \"$f\" ]]; then echo file; elif [[ -d \"$f\" ]]; then echo directory; else echo missing; fi`",
        solution: "f=data; if [[ -f \"$f\" ]]; then echo file; elif [[ -d \"$f\" ]]; then echo directory; else echo missing; fi",
        check: (r, sh) => {
          const f = v(sh, "f");
          if (!f) return false;
          const s = st(sh, f);
          const want = !s ? "missing" : s.type === "dir" ? "directory" : "file";
          return out(r) === want + "\n";
        },
      },
      {
        id: "and", title: "Decide with &&",
        goal: "Print `found` only if `/etc/passwd` mentions `root`, with `grep -q` (quiet: it prints nothing) and `&&`.",
        hint: "`grep -q root /etc/passwd && echo found`",
        solution: "grep -q root /etc/passwd && echo found",
        check: (r) => runs(r, "grep").some((t) => t.status === 0 && t.stdout === "") && out(r) === "found\n",
      },
      {
        id: "script", title: "check.sh: a file that exists",
        goal: "Write the exercise's `check.sh` (it reports whether `$1` exists) and run it with `bash check.sh /etc/hostname`.",
        hint: "`" + script("check.sh", CHECK) + " && bash check.sh /etc/hostname`",
        solution: script("check.sh", CHECK) + " && bash check.sh /etc/hostname",
        check: (r) => ranScript(r, "check.sh") && out(r) === "/etc/hostname exists\n",
      },
      {
        id: "missing", title: "check.sh: a file that doesn't",
        goal: "Run `check.sh` again on a path that does not exist, such as `/no/such/file`.",
        hint: "`bash check.sh /no/such/file`",
        solution: "bash check.sh /no/such/file",
        check: (r, sh) => { const m = /^(\S+) is missing\n$/.exec(out(r)); return !!m && ranScript(r, "check.sh") && !st(sh, m[1]); },
      },
    ]);

  /* =============================================================== 6 */
  add(6,
    "Repeat work with `for`, `while` and `while read`: loop over words, over files in `docs/`, count down, " +
    "number the lines of `todo.txt`, and steer a loop with `continue` and `break`.",
    "A loop fits on one line: `for x in a b; do echo \"$x\"; done`. Typing it over several lines works too.",
    {
      "/home/learner/docs/intro.txt": "Welcome.\n",
      "/home/learner/docs/setup.txt": "Install it.\n",
      "/home/learner/docs/logo.png": "PNG\n",
      "/home/learner/todo.txt": "buy milk\ncall mom\nfix bike\n",
    },
    [
      {
        id: "colors", title: "Loop over words",
        goal: "Loop over `red green blue` and print `color: red`, `color: green`, `color: blue`.",
        hint: "`for color in red green blue; do echo \"color: $color\"; done`",
        solution: "for color in red green blue; do echo \"color: $color\"; done",
        check: (r) => out(r) === "color: red\ncolor: green\ncolor: blue\n" && trace(r).length >= 3,
      },
      {
        id: "squares", title: "Arithmetic in a loop",
        goal: "For `i` from 1 to 5, print `square: N` where N is `i` times `i`.",
        hint: "`for i in 1 2 3 4 5; do echo \"square: $((i * i))\"; done`",
        solution: "for i in 1 2 3 4 5; do echo \"square: $((i * i))\"; done",
        check: (r) => out(r) === "square: 1\nsquare: 4\nsquare: 9\nsquare: 16\nsquare: 25\n" && trace(r).length >= 5,
      },
      {
        id: "files", title: "Loop over files",
        goal: "Loop over the `.txt` files in `docs` and print `found file: NAME` for each.",
        hint: "`for f in docs/*.txt; do echo \"found file: $f\"; done`",
        solution: "for f in docs/*.txt; do echo \"found file: $f\"; done",
        check: (r, sh) => {
          const names = (ls(sh, "docs") || []).filter((n) => /\.txt$/.test(n)).sort();
          return names.length > 0 && out(r) === names.map((n) => "found file: docs/" + n + "\n").join("");
        },
      },
      {
        id: "countdown", title: "Count down with while",
        goal: "Start with `n=5` and use a `while` loop and `n=$((n - 1))` to print 5, 4, 3, 2, 1.",
        hint: "`n=5; while [[ \"$n\" -ge 1 ]]; do echo \"$n\"; n=$((n - 1)); done`",
        solution: "n=5; while [[ \"$n\" -ge 1 ]]; do echo \"$n\"; n=$((n - 1)); done",
        check: (r, sh) => out(r) === "5\n4\n3\n2\n1\n" && v(sh, "n") === "0",
      },
      {
        id: "read", title: "Line by line",
        goal: "Number the lines of `todo.txt` as `1: buy milk` and so on, with `while IFS= read -r line`.",
        hint: "`i=1; while IFS= read -r line; do echo \"$i: $line\"; i=$((i + 1)); done < todo.txt`. Compare `for line in $(cat todo.txt)`.",
        solution: "i=1; while IFS= read -r line; do echo \"$i: $line\"; i=$((i + 1)); done < todo.txt",
        check: (r, sh) => {
          const f = rd(sh, "todo.txt");
          return f != null && ran(r, "read") && out(r) === lines(f).map((x, k) => (k + 1) + ": " + x + "\n").join("");
        },
      },
      {
        id: "control", title: "continue and break",
        goal: "Loop `for ((i = 1; i <= 20; i++))`, skip even numbers with `continue` and stop with `break` once `i` passes 10. It prints 1 3 5 7 9.",
        hint: "`for ((i = 1; i <= 20; i++)); do (( i % 2 == 0 )) && continue; (( i > 10 )) && break; echo \"$i\"; done`",
        solution: "for ((i = 1; i <= 20; i++)); do (( i % 2 == 0 )) && continue; (( i > 10 )) && break; echo \"$i\"; done",
        check: (r) => out(r) === "1\n3\n5\n7\n9\n" && ran(r, "continue") && ran(r, "break"),
      },
    ]);

  /* =============================================================== 7 */
  const HI = ["#!/usr/bin/env bash", "greet() { echo \"Hi there, $1!\"; }",
    "if [[ \"$#\" -eq 0 ]]; then echo \"give me some names\"; exit 1; fi", "for name in \"$@\"; do greet \"$name\"; done"];
  add(7,
    "Name blocks of code with functions, pass them arguments (`$1`, `$#`, `\"$@\"`), keep variables `local`, " +
    "hand data back with `echo` and success or failure back with the exit status.",
    "A function fits on one line: `hi() { echo \"hi $1\"; }`. Then call it: `hi Ada`. " + WRITE_SCRIPTS,
    {},
    [
      {
        id: "greet", title: "Your first function",
        goal: "Define `greet` so that it prints `Hello, NAME!` for its first argument, then call `greet Ada`.",
        hint: "`greet() { local who=\"$1\"; echo \"Hello, $who!\"; }; greet Ada`",
        solution: "greet() { local who=\"$1\"; echo \"Hello, $who!\"; }; greet Ada",
        check: (r) => ran(r, "greet") && out(r) === "Hello, Ada!\n",
      },
      {
        id: "local", title: "local stays inside",
        goal: "Define `setit` that sets `local tmp=\"inside\"` and prints `in: $tmp`; call it, then print `out: [$tmp]`. The brackets should be empty.",
        hint: "`setit() { local tmp=\"inside\"; echo \"in: $tmp\"; }; setit; echo \"out: [$tmp]\"`",
        solution: "setit() { local tmp=\"inside\"; echo \"in: $tmp\"; }; setit; echo \"out: [$tmp]\"",
        check: (r) => ran(r, "setit") && ran(r, "local") && out(r) === "in: inside\nout: []\n",
      },
      {
        id: "args", title: "$# and \"$@\"",
        goal: "Define `show_args` to print `got N arguments`, then each argument on its own line after `- `. Call it with `one two \"three four\"`.",
        hint: "`show_args() { echo \"got $# arguments\"; for a in \"$@\"; do echo \"- $a\"; done; }; show_args one two \"three four\"`",
        solution: "show_args() { echo \"got $# arguments\"; for a in \"$@\"; do echo \"- $a\"; done; }; show_args one two \"three four\"",
        check: (r) => {
          const x = lines(out(r));
          return ran(r, "show_args") && x[0] === "got 3 arguments" &&
            x.slice(1).map((s) => s.trim()).join("|") === "- one|- two|- three four";
        },
      },
      {
        id: "square", title: "Return data with echo",
        goal: "Define `square` to echo `$1` times `$1`, capture `square 6` into `r` with `$( )`, and print `$r`.",
        hint: "`square() { echo $(( $1 * $1 )); }; r=$(square 6); echo \"$r\"`",
        solution: "square() { echo $(( $1 * $1 )); }; r=$(square 6); echo \"$r\"",
        check: (r, sh) => ran(r, "square") && v(sh, "r") === "36" && out(r) === "36\n",
      },
      {
        id: "status", title: "Return a status",
        goal: "Define `is_even` so its exit status says whether `$1` is even. Then `is_even 10 && echo \"10 is even\"; is_even 7 || echo \"7 is odd\"`.",
        hint: "`is_even() { (( $1 % 2 == 0 )); }` (the status of `(( ))` becomes the function's), then the two tests.",
        solution: "is_even() { (( $1 % 2 == 0 )); }; is_even 10 && echo \"10 is even\"; is_even 7 || echo \"7 is odd\"",
        check: (r) => {
          const t = runs(r, "is_even");
          return t.some((x) => x.status === 0) && t.some((x) => x.status !== 0) && out(r) === "10 is even\n7 is odd\n";
        },
      },
      {
        id: "hi", title: "A script that takes arguments",
        goal: "Write the exercise's `hi.sh`, which greets every name it is given, and run `bash hi.sh Ada Lin \"Grace Hopper\"`.",
        hint: "`" + script("hi.sh", HI) + " && bash hi.sh Ada Lin \"Grace Hopper\"`",
        solution: script("hi.sh", HI) + " && bash hi.sh Ada Lin \"Grace Hopper\"",
        check: (r) => ranScript(r, "hi.sh") && out(r) === "Hi there, Ada!\nHi there, Lin!\nHi there, Grace Hopper!\n",
      },
    ]);

  /* =============================================================== 8 */
  add(8,
    "Keep lists in arrays (`${#a[@]}`, `\"${a[@]}\"`, `+=`) and cut strings up with parameter expansion: " +
    "strip an extension with `${f%.*}`, keep it with `${f##*.}`, rename files in `pics/` without any extra tool.",
    "`declare -p NAME` shows what a variable or array holds.",
    {
      "/home/learner/pics/beach.jpeg": "JPEG\n",
      "/home/learner/pics/old town.jpeg": "JPEG\n",
      "/home/learner/pics/logo.png": "PNG\n",
    },
    [
      {
        id: "count", title: "An array and its size",
        goal: "Make `fruits=(\"apple\" \"ripe banana\" \"cherry\")` and print how many items it has.",
        hint: "`fruits=(\"apple\" \"ripe banana\" \"cherry\"); echo \"${#fruits[@]}\"`",
        solution: "fruits=(\"apple\" \"ripe banana\" \"cherry\"); echo \"${#fruits[@]}\"",
        check: (r, sh) => { const a = arr(sh, "fruits"); return !!a && a.length === 3 && out(r) === "3\n"; },
      },
      {
        id: "each", title: "Every item, safely",
        goal: "Loop over `\"${fruits[@]}\"` and print each item after `- `. `ripe banana` must stay one item.",
        hint: "`for f in \"${fruits[@]}\"; do echo \"- $f\"; done`. Try it without the quotes too.",
        solution: "for f in \"${fruits[@]}\"; do echo \"- $f\"; done",
        check: (r, sh) => {
          const a = arr(sh, "fruits");
          return !!a && a.length > 0 && lines(out(r)).map((s) => s.trim()).join("|") === a.map((x) => "- " + x).join("|") && /\s/.test(a.join(""));
        },
      },
      {
        id: "change", title: "Append and replace",
        goal: "Append `date` to `fruits`, set item 1 to `banana`, then print the whole array: `apple banana cherry date`.",
        hint: "`fruits+=(\"date\"); fruits[1]=\"banana\"; echo \"${fruits[@]}\"`",
        solution: "fruits+=(\"date\"); fruits[1]=\"banana\"; echo \"${fruits[@]}\"",
        check: (r, sh) => { const a = arr(sh, "fruits"); return !!a && a.join("|") === "apple|banana|cherry|date" && out(r) === "apple banana cherry date\n"; },
      },
      {
        id: "strip", title: "Name and extension",
        goal: "Set `name=\"report-2026.txt\"`, then print it without its extension and then the extension alone: `report-2026 txt`.",
        hint: "`${name%.*}` strips the shortest `.something` from the end; `${name##*.}` strips everything up to the last dot.",
        solution: "name=\"report-2026.txt\"; echo \"${name%.*} ${name##*.}\"",
        check: (r, sh) => v(sh, "name") === "report-2026.txt" && out(r) === "report-2026 txt\n",
      },
      {
        id: "rename", title: "Rename with string surgery",
        goal: "Rename every `.jpeg` file in `pics` to `.jpg`, keeping the rest of the name. Mind `old town.jpeg`.",
        hint: "`for f in pics/*.jpeg; do mv \"$f\" \"${f%.jpeg}.jpg\"; done` (quote both, because of the space).",
        solution: "for f in pics/*.jpeg; do mv \"$f\" \"${f%.jpeg}.jpg\"; done",
        check: (r, sh) => sameSet(ls(sh, "pics") || [], ["beach.jpg", "old town.jpg", "logo.png"]) && ran(r, "mv"),
      },
      {
        id: "dashes", title: "Replace them all",
        goal: "Set `t=\"a b c\"` and print it with every space turned into a dash: `a-b-c`.",
        hint: "`${t// /-}`: two slashes replace every match, one slash only the first.",
        solution: "t=\"a b c\"; echo \"${t// /-}\"",
        check: (r, sh) => v(sh, "t") === "a b c" && out(r) === "a-b-c\n",
      },
    ]);

  /* =============================================================== 9 */
  const STRICT = "set -euo pipefail";
  const TYPO = ["#!/usr/bin/env bash", "set -u", "name=\"Ada\"", "echo \"hello $nmae\""];
  const STOP = ["#!/usr/bin/env bash", "set -e", "echo start", "ls /nope", "echo \"should not print\""];
  const PIPE = ["#!/usr/bin/env bash", "set -o pipefail", "grep zebra animals.txt | sort", "echo \"pipeline status: $?\""];
  const TOLERATE = ["#!/usr/bin/env bash", STRICT, "rm old.tmp 2>/dev/null || true", "echo \"still running\""];
  const HELLO = ["#!/usr/bin/env bash", "set -u", "name=\"${1:-world}\"", "echo \"hello, $name\""];
  add(9,
    "Watch each safety switch catch a real mistake: `-u` a misspelled variable, `-e` a failed command, " +
    "`pipefail` a failure hidden inside a pipeline. Then tolerate one failure on purpose, quote a path with a space, and give an argument a default.",
    WRITE_SCRIPTS + " " +
    "`shellcheck` is not in the sandbox: on your computer, `sudo dnf install ShellCheck` or `brew install shellcheck`.",
    { "/home/learner/animals.txt": "cat\ndog\nhorse\n" },
    [
      {
        id: "nounset", title: "-u catches a typo",
        goal: "Write `typo.sh` with `set -u`, then `name=\"Ada\"`, then `echo \"hello $nmae\"` (misspelled on purpose), and run it.",
        hint: "`" + script("typo.sh", TYPO) + " && bash typo.sh`",
        solution: script("typo.sh", TYPO) + " && bash typo.sh",
        check: (r) => trace(r).some((t) => (t.cmd === "bash" || t.cmd === "sh" || /\//.test(t.cmd)) && t.status !== 0) &&
          /line \d+: \w+: unbound variable/.test(errOut(r)) && !/hello/.test(out(r)),
      },
      {
        id: "errexit", title: "-e stops at a failure",
        goal: "Write `stop.sh` with `set -e`, `echo start`, `ls /nope`, `echo \"should not print\"`, and run it.",
        hint: "`" + script("stop.sh", STOP) + " && bash stop.sh`",
        solution: script("stop.sh", STOP) + " && bash stop.sh",
        check: (r) => scriptRuns(r, "stop.sh").some((t) => t.status !== 0) && runs(r, "ls").some((t) => t.status !== 0) && out(r) === "start\n",
      },
      {
        id: "pipefail", title: "pipefail sees inside pipes",
        goal: "Write `pipe.sh` with `set -o pipefail`, then `grep zebra animals.txt | sort`, then `echo \"pipeline status: $?\"`, and run it. Without pipefail the status would be 0.",
        hint: "`" + script("pipe.sh", PIPE) + " && bash pipe.sh`",
        solution: script("pipe.sh", PIPE) + " && bash pipe.sh",
        check: (r) => { const m = /pipeline status: (\d+)/.exec(out(r)); return !!m && m[1] !== "0" && piped(r) && runs(r, "grep").some((t) => t.status === +m[1]); },
      },
      {
        id: "ortrue", title: "Allowed to fail",
        goal: "Write `tolerate.sh` with the strict header `" + STRICT + "`, then `rm old.tmp 2>/dev/null || true`, then `echo \"still running\"`, and run it.",
        hint: "`|| true` says failure is fine here. `" + script("tolerate.sh", TOLERATE) + " && bash tolerate.sh`",
        solution: script("tolerate.sh", TOLERATE) + " && bash tolerate.sh",
        check: (r) => r && r.status === 0 && out(r) === "still running\n" && runs(r, "rm").some((t) => t.status !== 0) &&
          runs(r, "set").some((t) => (t.argv || []).slice(1).some((a) => /^-[a-z]*e/.test(a) || a === "errexit")),
      },
      {
        id: "quote", title: "One folder, not two",
        goal: "Set `dir=\"my project\"` and make one folder with that name through the variable.",
        hint: "`dir=\"my project\"; mkdir -p \"$dir\"`. Without the quotes you get `my` and `project`.",
        solution: "dir=\"my project\"; mkdir -p \"$dir\"",
        check: (r, sh) => isDir(sh, "my project") && !st(sh, "my") && !st(sh, "project"),
      },
      {
        id: "default", title: "A default for -u",
        goal: "Write `hello.sh` with `set -u` and `name=\"${1:-world}\"`, printing `hello, $name`. Run it with no argument, then with `Ada`.",
        hint: "`" + script("hello.sh", HELLO) + " && bash hello.sh && bash hello.sh Ada`",
        solution: script("hello.sh", HELLO) + " && bash hello.sh && bash hello.sh Ada",
        check: (r) => scriptRuns(r, "hello.sh").length >= 2 && errOut(r) === "" && out(r) === "hello, world\nhello, Ada\n",
      },
    ]);

  /* =============================================================== 10 */
  const CLEAN = ["#!/usr/bin/env bash", "tmp=$(mktemp)", "cleanup() { rm -f \"$tmp\"; echo \"removed $tmp\"; }", "trap cleanup EXIT",
    "echo \"some data\" > \"$tmp\"", "wc -l \"$tmp\""];
  const FAIL = ["#!/usr/bin/env bash", "set -e", "tmp=$(mktemp)", "cleanup() { rm -f \"$tmp\"; echo \"removed $tmp\"; }", "trap cleanup EXIT",
    "false", "echo \"never printed\""];
  const REPORT = ["#!/usr/bin/env bash", "report() { echo \"exiting with status $?\"; }", "trap report EXIT", "echo working", "exit 3"];
  // the temp file a script said it removed is really gone
  const removedGone = (r, sh) => { const m = /removed (\/tmp\/\S+)/.exec(out(r)); return !!m && !st(sh, m[1]); };
  add(10,
    "Make temp files with `mktemp` and let a `trap ... EXIT` clean them up, whether the script ends well or aborts. " +
    "Collect a background job's status with `wait`, and set a trap for Ctrl-C.",
    "This sandbox runs each command line to the end at once: a background job has already finished when you get the prompt back, " +
    "and there is no running script to press Ctrl-C on or to `kill`. Practice EXIT traps, `mktemp` and `wait` here; " +
    "try the Ctrl-C and `kill` exercises in a terminal on your computer. " + WRITE_SCRIPTS,
    {},
    [
      {
        id: "mktemp", title: "A safe temp file",
        goal: "Create a temp file with `mktemp`, keep its name in `tmp`, and show it with `ls -l`.",
        hint: "`tmp=$(mktemp); ls -l \"$tmp\"`",
        solution: "tmp=$(mktemp); ls -l \"$tmp\"",
        check: (r, sh) => { const t = v(sh, "tmp"); return /^\/tmp\/tmp\.\w+$/.test(t) && !!st(sh, t) && out(r).indexOf(t) >= 0; },
      },
      {
        id: "exit", title: "Clean up on the way out",
        goal: "Write `clean.sh`: it makes a temp file, sets `trap cleanup EXIT` (cleanup removes the file and says `removed FILE`), writes to the file, and ends. Run it.",
        hint: "`" + script("clean.sh", CLEAN) + " && bash clean.sh`",
        solution: script("clean.sh", CLEAN) + " && bash clean.sh",
        check: (r, sh) => scriptRuns(r, "clean.sh").some((t) => t.status === 0) && removedGone(r, sh),
      },
      {
        id: "abort", title: "Even when it fails",
        goal: "Write `fail.sh`: like `clean.sh`, but with `set -e` and a `false` before the end, so it aborts. Run it: the trap still cleans up.",
        hint: "`" + script("fail.sh", FAIL) + "; bash fail.sh`",
        solution: script("fail.sh", FAIL) + "; bash fail.sh",
        check: (r, sh) => scriptRuns(r, "fail.sh").some((t) => t.status !== 0) && removedGone(r, sh),
      },
      {
        id: "status", title: "The trap sees $?",
        goal: "Write `report.sh` whose EXIT trap prints `exiting with status $?`, and which ends with `exit 3`. Run it.",
        hint: "`" + script("report.sh", REPORT) + "; bash report.sh`",
        solution: script("report.sh", REPORT) + "; bash report.sh",
        check: (r) => {
          const m = /exiting with status (\d+)/.exec(out(r));
          return !!m && m[1] !== "0" && trace(r).some((t) => (t.cmd === "bash" || t.cmd === "sh" || /\//.test(t.cmd)) && t.status === +m[1]);
        },
      },
      {
        id: "wait", title: "wait for a job's status",
        goal: "Start `ls /nope 2>/dev/null` in the background with `&`, `wait` for it with `$!`, then print its status: `job status N`.",
        hint: "`ls /nope 2>/dev/null & wait $!; echo \"job status $?\"`",
        solution: "ls /nope 2>/dev/null & wait $!; echo \"job status $?\"",
        check: (r) => {
          const l = runs(r, "ls"), w = runs(r, "wait");
          return l.length > 0 && w.length > 0 && l[0].status !== 0 && w[0].status === l[0].status && out(r) === "job status " + l[0].status + "\n";
        },
      },
      {
        id: "int", title: "A trap for Ctrl-C",
        goal: "Set a trap on `INT` (the signal Ctrl-C sends) that prints `caught Ctrl-C`, then list it with `trap -p INT`.",
        hint: "`trap 'echo \"caught Ctrl-C\"' INT; trap -p INT`. `trap - INT` removes it again.",
        solution: "trap 'echo \"caught Ctrl-C\"' INT; trap -p INT",
        check: (r) => /^trap -- '.+' (SIG)?INT$/m.test(out(r)),
      },
    ]);

  /* =============================================================== 11 */
  // the stage's capstone script (header written the way this sandbox reads it; see stage 9)
  const LOGSUM = [
    "#!/usr/bin/env bash", STRICT, "",
    "usage() {", "    echo \"usage: $0 LOGFILE\"", "    echo \"  prints total lines, error count, and the busiest line prefixes\"", "    exit 1", "}", "",
    "[[ \"$#\" -eq 1 ]] || usage", "logfile=\"$1\"", "[[ -r \"$logfile\" ]] || { echo \"cannot read: $logfile\" >&2; exit 1; }", "",
    "tmp=$(mktemp)", "trap 'rm -f \"$tmp\"' EXIT", "",
    "total=0", "errors=0", "while IFS= read -r line; do", "    total=$((total + 1))",
    "    if [[ \"$line\" == *ERROR* || \"$line\" == *\" 500 \"* ]]; then", "        errors=$((errors + 1))", "        echo \"$line\" >> \"$tmp\"", "    fi",
    "done < \"$logfile\"", "",
    "echo \"===== summary of $logfile =====\"", "echo \"total lines : $total\"", "echo \"error lines : $errors\"",
    "if (( total > 0 )); then", "    echo \"error rate  : $(( errors * 100 / total ))%\"", "fi", "",
    "if [[ -s \"$tmp\" ]]; then", "    echo \"top error sources:\"", "    awk '{print $1}' \"$tmp\" | sort | uniq -c | sort -rn | head -3", "fi",
  ].join("\n") + "\n";
  const TESTLOG = "web INFO ok\nweb ERROR boom\napi 500 fail\nweb INFO ok\n";
  // what logsum.sh should report for a file, worked out here
  function summary(sh, file) {
    const f = rd(sh, file);
    if (f == null) return null;
    const all = lines(f);
    const errs = all.filter((x) => /ERROR/.test(x) || x.indexOf(" 500 ") >= 0).length;
    return { total: all.length, errs, rate: all.length ? Math.floor((errs * 100) / all.length) : 0 };
  }
  function reports(r, sh, file) {
    const s = summary(sh, file);
    const o = out(r);
    return !!s && ranScript(r, "logsum.sh") && o.indexOf("===== summary of " + file + " =====\n") >= 0 &&
      o.indexOf("total lines : " + s.total + "\n") >= 0 && o.indexOf("error lines : " + s.errs + "\n") >= 0 &&
      (!s.total || o.indexOf("error rate  : " + s.rate + "%\n") >= 0) && (!s.errs || /top error sources:\n\s+\d+ \S+/.test(o));
  }
  add(11,
    "The capstone is already in `logsum.sh`: the stage's script from above, without its comments. Make test data, make the script executable, run it " +
    "the right way and the wrong ways, then point it at a real web-server log.",
    "`cat logsum.sh` shows the script.",
    { "/home/learner/logsum.sh": LOGSUM },
    [
      {
        id: "data", title: "Make test data",
        goal: "Create `test.log` with four lines: `web INFO ok`, `web ERROR boom`, `api 500 fail`, `web INFO ok`.",
        hint: "`printf 'web INFO ok\\nweb ERROR boom\\napi 500 fail\\nweb INFO ok\\n' > test.log`",
        solution: "printf 'web INFO ok\\nweb ERROR boom\\napi 500 fail\\nweb INFO ok\\n' > test.log",
        check: (r, sh) => rd(sh, "test.log") === TESTLOG,
      },
      {
        id: "chmod", title: "Make it a program",
        goal: "Make `logsum.sh` executable.",
        hint: "`chmod +x logsum.sh`",
        solution: "chmod +x logsum.sh",
        check: (r, sh) => { const s = st(sh, "logsum.sh"); return !!s && (s.mode & 0o100) !== 0; },
      },
      {
        id: "run", title: "Run it",
        goal: "Run `./logsum.sh test.log` and check the totals, the error rate and the top sources.",
        hint: "`./logsum.sh test.log`",
        solution: "./logsum.sh test.log",
        check: (r, sh) => r && r.status === 0 && reports(r, sh, "test.log"),
      },
      {
        id: "usage", title: "Run it wrong",
        goal: "Run it with no file at all and read the usage message it prints.",
        hint: "`./logsum.sh`",
        solution: "./logsum.sh",
        check: (r) => r && r.status !== 0 && ranScript(r, "logsum.sh") && /^usage: \S*logsum\.sh LOGFILE$/m.test(out(r)),
      },
      {
        id: "unreadable", title: "A file that isn't there",
        goal: "Run it on a file that does not exist, like `nope.log`. The complaint goes to stderr and the status is not 0.",
        hint: "`./logsum.sh nope.log`",
        solution: "./logsum.sh nope.log",
        check: (r) => r && r.status !== 0 && ranScript(r, "logsum.sh") && /^cannot read: \S+$/m.test(errOut(r)) && out(r) === "",
      },
      {
        id: "real", title: "A real log",
        goal: "Summarize `access.log`, the web-server log in your home folder.",
        hint: "`./logsum.sh access.log`",
        solution: "./logsum.sh access.log",
        check: (r, sh) => r && r.status === 0 && reports(r, sh, "access.log"),
      },
    ]);
})();
