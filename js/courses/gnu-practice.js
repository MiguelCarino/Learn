/* =====================================================================
   Carino Learn — GNU course: hands-on practice for stages 0–11.
   One "Try it in the GNU terminal" mini-lab per stage, mounted right
   under that stage by js/app.js (window.COURSE_MINILABS.gnu).
   Each lab opens the in-browser GNU terminal (GNUSH.mountTerminal from
   js/gnu/term.js) with the stage's practice files and 4–6 quests.
   Every quest's check() looks at what really happened (the output of
   the last command, or the files in the sandbox), never at the text
   the learner typed. Verified by tests/gnu/practice.test.js.
   ===================================================================== */
(function () {
  "use strict";
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS.gnu = LABS.gnu || []);
  const HOME = "/home/learner";

  /* ---------- small helpers for the checks ---------- */
  const out = (r) => (r && typeof r.stdout === "string" ? r.stdout : "");
  const errOut = (r) => (r && typeof r.stderr === "string" ? r.stderr : "");
  const trace = (r) => (r && Array.isArray(r.trace) ? r.trace : []);
  // did a command of this name run (at the top level of the line)?
  const ran = (r, name) => trace(r).some((t) => t && t.cmd === name);
  // did the line use a pipe (a second stage in some pipeline)?
  const piped = (r) => trace(r).some((t) => t && t.stageIndex > 0);
  const lines = (s) => { s = String(s || ""); if (s === "") return []; return s.replace(/\n$/, "").split("\n"); };
  const firstInt = (s) => { const m = /^\s*(\d+)/.exec(String(s || "")); return m ? +m[1] : NaN; };
  const abs = (p) => (p[0] === "/" ? p : HOME + "/" + p);
  function rd(sh, p) { try { return sh.fs.read(abs(p)); } catch (e) { return null; } }
  function st(sh, p) { try { return sh.fs.stat(abs(p)); } catch (e) { return null; } }
  function exists(sh, p) { try { return !!sh.fs.lstat(abs(p)); } catch (e) { return false; } }
  const sameSet = (a, b) => a.length === b.length && a.slice().sort().join("\n") === b.slice().sort().join("\n");
  const stripDot = (p) => p.replace(/^\.\//, "");
  // every regular file under dir (absolute paths), depth first
  function walk(sh, dir, acc) {
    acc = acc || [];
    let names = [];
    try { names = sh.fs.readdir(dir); } catch (e) { return acc; }
    for (const n of names) {
      const p = dir.replace(/\/$/, "") + "/" + n;
      let s = null;
      try { s = sh.fs.lstat(p); } catch (e) { continue; }
      if (s.type === "dir") walk(sh, p, acc);
      else if (s.type === "file") acc.push(p);
    }
    return acc;
  }

  function mountWith(host, key, lab) {
    const G = window.GNUSH;
    if (!G || typeof G.mountTerminal !== "function") {
      const p = document.createElement("p");
      p.className = "lab-fallback";
      p.style.cssText = "margin:0;padding:14px 16px;border:1px dashed var(--border);border-radius:10px;" +
        "color:var(--text-muted);font-size:var(--fs-sm);";
      p.textContent = "The GNU terminal could not load in this browser, so this practice lab is not available. " +
        "You can still type the commands from this stage into a terminal on any GNU/Linux computer.";
      host.appendChild(p);
      return null;
    }
    return G.mountTerminal(host, {
      compact: true,
      rows: 14,
      storageKey: key,
      files: lab.files,
      intro: lab.intro,
      quests: lab.quests,
    });
  }

  function add(at, blurb, intro, files, quests) {
    const lab = {
      at,
      title: "Try it in the GNU terminal",
      blurb,
      intro,
      files,
      quests,
      mount(host) { return mountWith(host, "gnu-" + at, lab); },
    };
    L.push(lab);
  }

  /* =============================================================== 0 */
  const FRUIT5 = "apple\nbanana\ncherry\ndate\nelderberry\n";
  add(0,
    "A GNU terminal that runs in your browser (a simulation of the real tools). `fruit.txt` already holds the five fruits from the code above. " +
    "Look at it whole, look at just the top or the bottom, count it, and ask a tool for help.",
    "fruit.txt holds the five fruits from the code above. Type a command and press Enter.",
    { "/home/learner/fruit.txt": FRUIT5 },
    [
      {
        id: "cat", title: "See the whole file",
        goal: "Print all of `fruit.txt` to the screen.",
        hint: "`cat` followed by the file name.",
        solution: "cat fruit.txt",
        check: (r, sh) => { const f = rd(sh, "fruit.txt"); return !!f && out(r) === f; },
      },
      {
        id: "head", title: "Just the top",
        goal: "Show only the first 3 lines of `fruit.txt`.",
        hint: "`head -n 3` and the file name.",
        solution: "head -n 3 fruit.txt",
        check: (r, sh) => { const f = rd(sh, "fruit.txt"); return !!f && lines(f).length > 3 && out(r) === lines(f).slice(0, 3).join("\n") + "\n"; },
      },
      {
        id: "tail", title: "Just the bottom",
        goal: "Show only the last line of `fruit.txt`.",
        hint: "`tail -n 1` and the file name.",
        solution: "tail -n 1 fruit.txt",
        check: (r, sh) => { const f = rd(sh, "fruit.txt"); return !!f && lines(f).length > 1 && out(r) === lines(f).slice(-1)[0] + "\n"; },
      },
      {
        id: "wc", title: "Count the lines",
        goal: "Ask `wc` how many lines `fruit.txt` has. It should say 5.",
        hint: "`wc -l` counts lines only.",
        solution: "wc -l fruit.txt",
        check: (r, sh) => { const f = rd(sh, "fruit.txt"); return !!f && ran(r, "wc") && lines(out(r)).length === 1 && firstInt(out(r)) === lines(f).length; },
      },
      {
        id: "syslog", title: "Recent log entries",
        goal: "Logs put the newest lines at the bottom. Show the last 3 lines of `/var/log/syslog`.",
        hint: "`tail -n 3` works on any file, with its full path.",
        solution: "tail -n 3 /var/log/syslog",
        check: (r, sh) => { const f = rd(sh, "/var/log/syslog"); return !!f && out(r) === lines(f).slice(-3).join("\n") + "\n"; },
      },
      {
        id: "help", title: "Ask for help",
        goal: "Which `wc` option counts characters? Print the quick help for `wc` and find it.",
        hint: "Almost every GNU tool answers `--help`. (`man wc` works too.)",
        solution: "wc --help",
        check: (r) => /--chars/.test(out(r)) && /\bwc\b/.test(out(r)),
      },
    ]);

  /* =============================================================== 1 */
  add(1,
    "Read the long listing for real: hidden files, owners, sizes in human units, what a file *is*, " +
    "and how much disk it all takes. Your home folder has `photos/`, `data/`, `src/` and more to inspect.",
    "Your home folder is full of things to inspect. Try `ls` to start.",
    {},
    [
      {
        id: "hidden", title: "Hidden files",
        goal: "List everything in your home folder, including the hidden files whose names start with a dot.",
        hint: "`ls -a` (add `-l` if you like).",
        solution: "ls -a",
        check: (r) => ran(r, "ls") && /(^|\s)\.bashrc(\s|$)/.test(out(r)) && /(^|\s)\.profile(\s|$)/.test(out(r)),
      },
      {
        id: "lh", title: "Long listing, human sizes",
        goal: "Show a long listing of the `photos` folder with sizes like `300K` instead of raw bytes.",
        hint: "`ls -lh photos`",
        solution: "ls -lh photos",
        check: (r) => /^-[rwx-]{9}.*\b300K\b.*mountain\.jpg$/m.test(out(r)),
      },
      {
        id: "stat", title: "Everything about one file",
        goal: "Print everything the filesystem records about `notes.txt`: size, permissions, the three timestamps.",
        hint: "`stat notes.txt`",
        solution: "stat notes.txt",
        check: (r) => /File: .*notes\.txt/.test(out(r)) && /Size:\s*\d+/.test(out(r)) && /Modify:/.test(out(r)),
      },
      {
        id: "file", title: "What kind of file?",
        goal: "Ask `file` what `photos/cat.jpg` really is.",
        hint: "`file photos/cat.jpg`",
        solution: "file photos/cat.jpg",
        check: (r) => /cat\.jpg:\s*JPEG image data/.test(out(r)),
      },
      {
        id: "du", title: "How big is a folder?",
        goal: "Print one grand total of the disk space used by the `photos` folder, in human units.",
        hint: "`du -sh photos` (`-s` for one summary line, `-h` for human units).",
        solution: "du -sh photos",
        check: (r) => ran(r, "du") && /^\s*[\d.,]+[KMG]\s+photos\/?\s*$/.test(out(r)),
      },
      {
        id: "df", title: "Free space",
        goal: "Show how much space is left on every mounted disk, in human units.",
        hint: "`df -h`",
        solution: "df -h",
        check: (r) => ran(r, "df") && /Filesystem/.test(out(r)) && /\s\/\s*$/m.test(out(r)) && /\d(\.\d)?[KMGT]\s/.test(out(r)),
      },
    ]);

  /* =============================================================== 2 */
  add(2,
    "Snap small tools together with `|`. Every answer here is a one-line pipeline over real files: " +
    "`access.log` is a small web-server log, `poem.txt` a short poem.",
    "Answer each quest with a pipeline: command | command.",
    {},
    [
      {
        id: "pipe", title: "Your first pipe",
        goal: "Send `fruit.txt` through a pipe into `wc -l` to count its lines.",
        hint: "`cat fruit.txt | wc -l`",
        solution: "cat fruit.txt | wc -l",
        check: (r, sh) => { const f = rd(sh, "fruit.txt"); return !!f && piped(r) && out(r).trim() === String(lines(f).length); },
      },
      {
        id: "log", title: "How many requests?",
        goal: "Each line of `access.log` is one request to the web server. How many requests are there?",
        hint: "Count lines: `wc -l access.log`, or `cat access.log | wc -l`.",
        solution: "cat access.log | wc -l",
        check: (r, sh) => { const f = rd(sh, "access.log"); return !!f && ran(r, "wc") && lines(out(r)).length === 1 && firstInt(out(r)) === lines(f).length; },
      },
      {
        id: "usrbin", title: "How many programs?",
        goal: "How many programs are installed in `/usr/bin`? List the folder and count the names.",
        hint: "`ls /usr/bin | wc -l`",
        solution: "ls /usr/bin | wc -l",
        check: (r, sh) => { let n = -1; try { n = sh.fs.readdir("/usr/bin").length; } catch (e) { return false; } return n > 0 && piped(r) && out(r).trim() === String(n); },
      },
      {
        id: "words", title: "Words in a poem",
        goal: "How many words are in `poem.txt`? Pipe it into `wc`.",
        hint: "`wc -w` counts words: `cat poem.txt | wc -w`",
        solution: "cat poem.txt | wc -w",
        check: (r, sh) => { const f = rd(sh, "poem.txt"); return !!f && piped(r) && out(r).trim() === String(f.split(/\s+/).filter(Boolean).length); },
      },
      {
        id: "three", title: "Three stages",
        goal: "How many bytes are in the first 3 lines of `/etc/passwd`? Use three stages: get the file, keep 3 lines, count bytes.",
        hint: "`cat /etc/passwd | head -n 3 | wc -c`",
        solution: "cat /etc/passwd | head -n 3 | wc -c",
        check: (r, sh) => { const f = rd(sh, "/etc/passwd"); return !!f && piped(r) && out(r).trim() === String(lines(f).slice(0, 3).join("\n").length + 1); },
      },
      {
        id: "ips", title: "How many visitors?",
        goal: "The first field of each `access.log` line is the visitor's IP (Internet Protocol) address. " +
          "How many *different* addresses are there? A preview of tools from the next stages: " +
          "`cut -d' ' -f1` keeps the first field, `sort -u` keeps one copy of each line.",
        hint: "`cut -d' ' -f1 access.log | sort -u | wc -l`",
        solution: "cut -d' ' -f1 access.log | sort -u | wc -l",
        check: (r, sh) => {
          const f = rd(sh, "access.log");
          if (!f) return false;
          const n = new Set(lines(f).map((l) => l.split(" ")[0])).size;
          return piped(r) && out(r).trim() === String(n);
        },
      },
    ]);

  /* =============================================================== 3 */
  const ITEMS = "pear\napple\npear\nfig\napple\napple\n";
  const NUMS = "10\n2\n33\n4\n";
  add(3,
    "Put lines in order, numbers the right way, and build the frequency count you'll use forever: " +
    "`sort | uniq -c | sort -rn`. `items.txt` and `nums.txt` from the code above are ready.",
    "items.txt and nums.txt from the code above are here. So are fruit.txt, words.txt, numbers.txt and people.csv.",
    { "/home/learner/items.txt": ITEMS, "/home/learner/nums.txt": NUMS },
    [
      {
        id: "numeric", title: "Numbers, sorted as numbers",
        goal: "Sort `nums.txt` so it reads 2, 4, 10, 33 (plain `sort` puts 10 before 2).",
        hint: "`sort -n nums.txt`",
        solution: "sort -n nums.txt",
        check: (r, sh) => { const f = rd(sh, "nums.txt"); if (!f) return false; const want = lines(f).map(Number).sort((a, b) => a - b).join("\n") + "\n"; return out(r) === want && lines(f).length > 1; },
      },
      {
        id: "biggest", title: "Biggest first",
        goal: "Sort `numbers.txt` numerically with the largest number on top.",
        hint: "Stack `-r` and `-n`: `sort -rn numbers.txt`",
        solution: "sort -rn numbers.txt",
        check: (r, sh) => { const f = rd(sh, "numbers.txt"); if (!f) return false; const want = lines(f).map(Number).sort((a, b) => b - a).join("\n") + "\n"; return out(r) === want; },
      },
      {
        id: "freq", title: "The frequency count",
        goal: "Count how often each item appears in `items.txt`, most common first.",
        hint: "`sort items.txt | uniq -c | sort -rn`",
        solution: "sort items.txt | uniq -c | sort -rn",
        check: (r, sh) => {
          const f = rd(sh, "items.txt");
          if (!f) return false;
          const cnt = {};
          lines(f).forEach((w) => { cnt[w] = (cnt[w] || 0) + 1; });
          const got = lines(out(r)).map((l) => /^\s*(\d+)\s(.*)$/.exec(l));
          if (got.length !== Object.keys(cnt).length || got.some((m) => !m)) return false;
          for (let i = 0; i < got.length; i++) {
            if (cnt[got[i][2]] !== +got[i][1]) return false;
            if (i && +got[i][1] > +got[i - 1][1]) return false;
          }
          return true;
        },
      },
      {
        id: "top", title: "The single most common",
        goal: "Which fruit appears most often in `fruit.txt`? Print just that one line, with its count.",
        hint: "Add `| head -n 1` to the frequency pipeline: `sort fruit.txt | uniq -c | sort -rn | head -n 1`",
        solution: "sort fruit.txt | uniq -c | sort -rn | head -n 1",
        check: (r, sh) => {
          const f = rd(sh, "fruit.txt");
          if (!f) return false;
          const cnt = {};
          lines(f).forEach((w) => { cnt[w] = (cnt[w] || 0) + 1; });
          const max = Math.max.apply(null, Object.values(cnt));
          const m = /^\s*(\d+)\s(.*)\n$/.exec(out(r));
          return !!m && +m[1] === max && cnt[m[2]] === max;
        },
      },
      {
        id: "distinct", title: "How many different words?",
        goal: "`words.txt` has one word per line, with repeats. How many *different* lines does it have?",
        hint: "`sort -u words.txt | wc -l` (or `sort words.txt | uniq | wc -l`)",
        solution: "sort -u words.txt | wc -l",
        check: (r, sh) => { const f = rd(sh, "words.txt"); return !!f && piped(r) && out(r).trim() === String(new Set(lines(f)).size); },
      },
      {
        id: "byage", title: "Sort a table by one column",
        goal: "List `people.csv` with the youngest person first. The columns are separated by commas and age is column 2.",
        hint: "`-t,` tells sort the separator is a comma, `-k2` picks column 2, `-n` compares numbers: `sort -t, -k2 -n people.csv`",
        solution: "sort -t, -k2 -n people.csv",
        check: (r, sh) => {
          const f = rd(sh, "people.csv");
          if (!f) return false;
          const rows = lines(f).filter((l) => /^[^,]+,\d+,/.test(l));
          const got = lines(out(r)).filter((l) => /^[^,]+,\d+,/.test(l));
          if (!rows.length || !sameSet(rows, got)) return false;
          const ages = got.map((l) => +l.split(",")[1]);
          return ages.every((a, i) => !i || a >= ages[i - 1]);
        },
      },
    ]);

  /* =============================================================== 4 */
  add(4,
    "Hunt through a directory tree with `find`: by type, by name, by size, by age, and run a command on every match. " +
    "The `demo/` tree from the code above is already built.",
    "The demo/ tree from the code above is ready: demo/a.txt, demo/sub/b.log, demo/sub/c.txt.",
    { "/home/learner/demo/a.txt": "hi", "/home/learner/demo/sub/b.log": "log", "/home/learner/demo/sub/c.txt": "x" },
    [
      {
        id: "files", title: "Only the files",
        goal: "List every regular file under `demo`, but none of the folders.",
        hint: "`find demo -type f`",
        solution: "find demo -type f",
        check: (r, sh) => sameSet(lines(out(r)).map(stripDot), walk(sh, HOME + "/demo").map((p) => p.slice(HOME.length + 1))) && lines(out(r)).length > 0,
      },
      {
        id: "name", title: "By name",
        goal: "Find every `.txt` file under `demo`. Quote the pattern so the shell leaves the `*` alone.",
        hint: "`find demo -name '*.txt'`",
        solution: "find demo -name '*.txt'",
        check: (r, sh) => {
          const want = walk(sh, HOME + "/demo").filter((p) => /\.txt$/.test(p)).map((p) => p.slice(HOME.length + 1));
          return want.length > 0 && sameSet(lines(out(r)).map(stripDot), want);
        },
      },
      {
        id: "logs", title: "Every log",
        goal: "Find every file ending in `.log` anywhere under the `data` folder.",
        hint: "`find data -name '*.log'`",
        solution: "find data -name '*.log'",
        check: (r, sh) => {
          const want = walk(sh, HOME + "/data").filter((p) => /\.log$/.test(p)).map((p) => p.slice(HOME.length + 1));
          return want.length > 0 && sameSet(lines(out(r)).map(stripDot), want);
        },
      },
      {
        id: "big", title: "By size",
        goal: "Which files in `photos` are bigger than 100 kilobytes?",
        hint: "`find photos -type f -size +100k` (`+` means more than, `k` means kilobytes)",
        solution: "find photos -type f -size +100k",
        check: (r, sh) => {
          const want = walk(sh, HOME + "/photos").filter((p) => { const s = st(sh, p); return s && Math.ceil(s.size / 1024) > 100; })
            .map((p) => p.slice(HOME.length + 1));
          return want.length > 0 && sameSet(lines(out(r)).map(stripDot), want);
        },
      },
      {
        id: "recent", title: "By age",
        goal: "Find the files anywhere under your home folder (`.`) that were modified in the last day.",
        hint: "`find . -type f -mtime -1`",
        solution: "find . -type f -mtime -1",
        check: (r, sh) => {
          const got = lines(out(r)).map(stripDot);
          if (!got.length) return false;
          if (!got.every((p) => { const s = st(sh, p); return s && s.type === "file"; })) return false;
          return ["demo/a.txt", "demo/sub/b.log", "data/app.log"].every((p) => got.indexOf(p) >= 0) &&
            ["notes.txt", "poem.txt", "fruit.txt"].every((p) => got.indexOf(p) < 0);
        },
      },
      {
        id: "exec", title: "Act on every match",
        goal: "Find the `.log` files under `data` and count the lines of each one with `-exec wc -l {} \\;`.",
        hint: "`find data -name '*.log' -exec wc -l {} \\;`",
        solution: "find data -name '*.log' -exec wc -l {} \\;",
        check: (r, sh) => {
          const want = walk(sh, HOME + "/data").filter((p) => /\.log$/.test(p));
          const got = lines(out(r)).filter((l) => !/\btotal$/.test(l)).map((l) => /^\s*(\d+)\s+(.+)$/.exec(l));
          if (!want.length || got.length !== want.length || got.some((m) => !m)) return false;
          return got.every((m) => {
            const p = HOME + "/" + stripDot(m[2]);
            const f = rd(sh, p);
            return want.indexOf(p) >= 0 && f != null && (f.match(/\n/g) || []).length === +m[1];
          });
        },
      },
    ]);

  /* =============================================================== 5 */
  const LOGTXT = "Error: disk full\nwarning: low memory\nERROR: timeout\nok: all good\n";
  add(5,
    "Find the needle: case-insensitive search, counting, inverting, searching a whole folder, and anchors. " +
    "`log.txt` from the code above is ready, and `access.log` is a real web log to search.",
    "log.txt from the code above is ready. notes.txt and access.log are here too.",
    { "/home/learner/log.txt": LOGTXT },
    [
      {
        id: "i", title: "Ignore case",
        goal: "Show every line of `log.txt` that mentions an error, whether it is written `error`, `Error` or `ERROR`.",
        hint: "`grep -i error log.txt`",
        solution: "grep -i error log.txt",
        check: (r, sh) => { const f = rd(sh, "log.txt"); if (!f) return false; const want = lines(f).filter((l) => /error/i.test(l)); return want.length > 1 && out(r) === want.join("\n") + "\n"; },
      },
      {
        id: "c", title: "Just the count",
        goal: "Don't print the error lines this time: print only *how many* there are, ignoring case.",
        hint: "`grep -ci error log.txt`",
        solution: "grep -ci error log.txt",
        check: (r, sh) => { const f = rd(sh, "log.txt"); return !!f && ran(r, "grep") && out(r) === lines(f).filter((l) => /error/i.test(l)).length + "\n"; },
      },
      {
        id: "v", title: "Everything that is not fine",
        goal: "Show the lines of `log.txt` that do **not** contain `ok`.",
        hint: "`grep -v ok log.txt`",
        solution: "grep -v ok log.txt",
        check: (r, sh) => { const f = rd(sh, "log.txt"); if (!f) return false; const want = lines(f).filter((l) => l.indexOf("ok") < 0); return want.length > 0 && out(r) === want.join("\n") + "\n"; },
      },
      {
        id: "anchor", title: "Anchored to the start",
        goal: "Show only the lines that **begin** with `Error` (capital E).",
        hint: "`^` means start of line: `grep '^Error' log.txt`",
        solution: "grep '^Error' log.txt",
        check: (r, sh) => { const f = rd(sh, "log.txt"); if (!f) return false; const want = lines(f).filter((l) => /^Error/.test(l)); return want.length > 0 && out(r) === want.join("\n") + "\n"; },
      },
      {
        id: "rn", title: "Every TODO, with line numbers",
        goal: "Search every file under your home folder for `TODO` and show the file name and line number of each hit.",
        hint: "`grep -rn TODO .`",
        solution: "grep -rn TODO .",
        check: (r, sh) => {
          const f = rd(sh, "notes.txt");
          if (!f) return false;
          const want = [];
          lines(f).forEach((l, i) => { if (l.indexOf("TODO") >= 0) want.push("notes.txt:" + (i + 1) + ":" + l); });
          const got = lines(out(r)).map(stripDot);
          return want.length > 0 && want.every((w) => got.indexOf(w) >= 0);
        },
      },
      {
        id: "404", title: "Missing pages",
        goal: "In `access.log` the number after the quoted request is the status code; `404` means the page was not found. " +
          "How many requests got a 404?",
        hint: "Count lines with `\" 404 `: `grep -c '\" 404 ' access.log`",
        solution: "grep -c '\" 404 ' access.log",
        check: (r, sh) => { const f = rd(sh, "access.log"); return !!f && ran(r, "grep") && out(r).trim() === String(lines(f).filter((l) => /" 404 /.test(l)).length); },
      },
    ]);

  /* =============================================================== 6 */
  add(6,
    "Turn a list into actions. Watch the naive `find | xargs` trip over a file name with a space, fix it with " +
    "`-print0` and `-0`, then copy, batch and total. The `box/` folder from the code above is ready.",
    "box/ from the code above is ready: one.txt, two.txt and 'a file.txt' (with a space).",
    { "/home/learner/box/one.txt": "a", "/home/learner/box/two.txt": "bb", "/home/learner/box/a file.txt": "ccc" },
    [
      {
        id: "naive", title: "See it break",
        goal: "Run the simple form `find box -name '*.txt' | xargs wc -c` and read the error: `xargs` split `a file.txt` into two names.",
        hint: "`find box -name '*.txt' | xargs wc -c`",
        solution: "find box -name '*.txt' | xargs wc -c",
        check: (r) => ran(r, "xargs") && /No such file or directory/.test(errOut(r)),
      },
      {
        id: "zero", title: "The safe form",
        goal: "Count the bytes of every `.txt` file in `box` without tripping over the space: separate names with a zero byte.",
        hint: "`find box -name '*.txt' -print0 | xargs -0 wc -c`",
        solution: "find box -name '*.txt' -print0 | xargs -0 wc -c",
        check: (r, sh) => {
          const want = walk(sh, HOME + "/box").filter((p) => /\.txt$/.test(p));
          const o = out(r);
          if (!want.length || !/^\s*\d+ total$/m.test(o)) return false;
          // (a name with a space may come out quoted: 'box/a file.txt')
          return want.every((p) => {
            const f = rd(sh, p), name = p.slice(HOME.length + 1).replace(/[.]/g, "\\.");
            return new RegExp("^\\s*" + f.length + " ('" + name + "'|" + name + ")$", "m").test(o);
          });
        },
      },
      {
        id: "bak", title: "A backup of each",
        goal: "Make a `.bak` copy next to every original `.txt` file in `box` (so `box/a file.txt.bak` exists too).",
        hint: "`find box -name '*.txt' -print0 | xargs -0 -I{} cp {} {}.bak`",
        solution: "find box -name '*.txt' -print0 | xargs -0 -I{} cp {} {}.bak",
        check: (r, sh) => ["one.txt", "two.txt", "a file.txt"].every((n) => {
          const a = rd(sh, "box/" + n), b = rd(sh, "box/" + n + ".bak");
          return a != null && b != null && a === b;
        }),
      },
      {
        id: "n1", title: "One at a time",
        goal: "Feed `x y z` to xargs so that `echo got:` runs three separate times, once per item.",
        hint: "`echo 'x y z' | xargs -n 1 echo got:`",
        solution: "echo 'x y z' | xargs -n 1 echo got:",
        check: (r) => ran(r, "xargs") && out(r) === "got: x\ngot: y\ngot: z\n",
      },
      {
        id: "total", title: "Lines in every log",
        goal: "Find every `.log` file under `data` and count their lines with a single `wc -l`, so you also get a total.",
        hint: "`find data -name '*.log' -print0 | xargs -0 wc -l`",
        solution: "find data -name '*.log' -print0 | xargs -0 wc -l",
        check: (r, sh) => {
          const logs = walk(sh, HOME + "/data").filter((p) => /\.log$/.test(p));
          const sum = logs.reduce((s, p) => s + ((rd(sh, p) || "").match(/\n/g) || []).length, 0);
          const m = /^\s*(\d+) total\s*$/m.exec(out(r));
          return logs.length > 1 && !!m && +m[1] === sum && lines(out(r)).length === logs.length + 1;
        },
      },
    ]);

  /* =============================================================== 7 */
  const USERS = "root:x:0:0:root:/root\nmiguel:x:1000:1000:Miguel:/home/miguel\n";
  add(7,
    "Carve columns out of text with `cut` and rewrite characters with `tr`. `users.txt` from the code above is " +
    "ready, and `people.csv` is a real comma-separated table.",
    "users.txt from the code above is ready, and people.csv (name,age,city,dept) is here too.",
    { "/home/learner/users.txt": USERS },
    [
      {
        id: "f1", title: "The first field",
        goal: "Print just the user names (field 1) from the colon-separated `users.txt`.",
        hint: "`cut -d: -f1 users.txt`",
        solution: "cut -d: -f1 users.txt",
        check: (r, sh) => { const f = rd(sh, "users.txt"); return !!f && out(r) === lines(f).map((l) => l.split(":")[0]).join("\n") + "\n"; },
      },
      {
        id: "f16", title: "Two fields",
        goal: "Print each user name together with its home folder (fields 1 and 6).",
        hint: "`cut -d: -f1,6 users.txt`",
        solution: "cut -d: -f1,6 users.txt",
        check: (r, sh) => { const f = rd(sh, "users.txt"); return !!f && out(r) === lines(f).map((l) => { const a = l.split(":"); return a[0] + ":" + a[5]; }).join("\n") + "\n"; },
      },
      {
        id: "upper", title: "Shout the names",
        goal: "Print the user names from `users.txt` in UPPERCASE.",
        hint: "Pipe `cut` into `tr`: `cut -d: -f1 users.txt | tr 'a-z' 'A-Z'`",
        solution: "cut -d: -f1 users.txt | tr 'a-z' 'A-Z'",
        check: (r, sh) => { const f = rd(sh, "users.txt"); return !!f && out(r) === lines(f).map((l) => l.split(":")[0].toUpperCase()).join("\n") + "\n"; },
      },
      {
        id: "split", title: "One item per line",
        goal: "Turn `a,b,c` into three lines by replacing each comma with a newline.",
        hint: "`echo 'a,b,c' | tr ',' '\\n'`",
        solution: "echo 'a,b,c' | tr ',' '\\n'",
        check: (r) => ran(r, "tr") && out(r) === "a\nb\nc\n",
      },
      {
        id: "cities", title: "Every city, once",
        goal: "List each city in `people.csv` (column 3) exactly once, without the `city` header line.",
        hint: "`tail -n +2` skips the header: `cut -d, -f3 people.csv | tail -n +2 | sort -u`",
        solution: "cut -d, -f3 people.csv | tail -n +2 | sort -u",
        check: (r, sh) => {
          const f = rd(sh, "people.csv");
          if (!f) return false;
          const want = Array.from(new Set(lines(f).slice(1).map((l) => l.split(",")[2])));
          return want.length > 1 && sameSet(lines(out(r)), want);
        },
      },
    ]);

  /* =============================================================== 8 */
  const TEXT = "cat sat on a mat\ncat and cat\na dog barks\n";
  add(8,
    "Edit text as it streams past: replace the first match or every match, delete lines, print a range, " +
    "and finally edit a file in place with a backup. `text.txt` from the code above is ready.",
    "text.txt from the code above is ready. Test each sed command on the screen before you use -i.",
    { "/home/learner/text.txt": TEXT },
    [
      {
        id: "first", title: "The first match",
        goal: "Replace the **first** `cat` on each line of `text.txt` with `dog`, printing the result.",
        hint: "`sed 's/cat/dog/' text.txt`",
        solution: "sed 's/cat/dog/' text.txt",
        check: (r, sh) => { const f = rd(sh, "text.txt"); return !!f && /cat/.test(f) && out(r) === f.split("\n").map((l) => l.replace("cat", "dog")).join("\n"); },
      },
      {
        id: "global", title: "Every match",
        goal: "Now replace **every** `cat` on every line.",
        hint: "Add the `g` flag: `sed 's/cat/dog/g' text.txt`",
        solution: "sed 's/cat/dog/g' text.txt",
        check: (r, sh) => { const f = rd(sh, "text.txt"); return !!f && /cat.*cat/.test(f) && out(r) === f.replace(/cat/g, "dog"); },
      },
      {
        id: "delete", title: "Delete matching lines",
        goal: "Print `text.txt` without the lines that contain `dog`.",
        hint: "`sed '/dog/d' text.txt`",
        solution: "sed '/dog/d' text.txt",
        check: (r, sh) => {
          const f = rd(sh, "text.txt");
          if (!f || !/dog/.test(f)) return false;
          const keep = lines(f).filter((l) => l.indexOf("dog") < 0);
          return ran(r, "sed") && keep.length > 0 && out(r) === keep.join("\n") + "\n";
        },
      },
      {
        id: "range", title: "Print a range",
        goal: "Print only lines 2 and 3 of `notes.txt`, using `sed -n` and the `p` command.",
        hint: "`sed -n '2,3p' notes.txt`",
        solution: "sed -n '2,3p' notes.txt",
        check: (r, sh) => { const f = rd(sh, "notes.txt"); return !!f && ran(r, "sed") && out(r) === lines(f).slice(1, 3).join("\n") + "\n"; },
      },
      {
        id: "inplace", title: "Edit the file itself",
        goal: "Change every `cat` to `dog` **inside** `text.txt`, keeping the original as `text.txt.bak`.",
        hint: "`sed -i.bak 's/cat/dog/g' text.txt`",
        solution: "sed -i.bak 's/cat/dog/g' text.txt",
        check: (r, sh) => {
          const f = rd(sh, "text.txt"), b = rd(sh, "text.txt.bak");
          return f != null && b != null && /cat/.test(b) && f === b.replace(/cat/g, "dog");
        },
      },
      {
        id: "csv", title: "Reformat a table",
        goal: "Print `people.csv` with every comma replaced by ` | ` (space, bar, space).",
        hint: "`sed 's/,/ | /g' people.csv`",
        solution: "sed 's/,/ | /g' people.csv",
        check: (r, sh) => { const f = rd(sh, "people.csv"); return !!f && out(r) === f.replace(/,/g, " | "); },
      },
    ]);

  /* =============================================================== 9 */
  const SCORES = "alice 90 math\nbob 75 art\ncarol 88 math\n";
  add(9,
    "Fields, patterns and running totals: awk's tiny language turns a table into answers. `scores.txt` from " +
    "the code above is ready, and `people.csv` waits for a real report: the average age in each department.",
    "scores.txt from the code above is ready. people.csv has the columns name,age,city,dept.",
    { "/home/learner/scores.txt": SCORES },
    [
      {
        id: "names", title: "One column",
        goal: "Print just the names (the first field) from `scores.txt`.",
        hint: "`awk '{print $1}' scores.txt`",
        solution: "awk '{print $1}' scores.txt",
        check: (r, sh) => { const f = rd(sh, "scores.txt"); return !!f && out(r) === lines(f).map((l) => l.trim().split(/\s+/)[0]).join("\n") + "\n"; },
      },
      {
        id: "filter", title: "A condition",
        goal: "Print the names of the students who scored above 80.",
        hint: "`awk '$2 > 80 {print $1}' scores.txt`",
        solution: "awk '$2 > 80 {print $1}' scores.txt",
        check: (r, sh) => {
          const f = rd(sh, "scores.txt");
          if (!f) return false;
          const want = lines(f).map((l) => l.trim().split(/\s+/)).filter((a) => +a[1] > 80).map((a) => a[0]);
          return want.length > 0 && out(r) === want.join("\n") + "\n";
        },
      },
      {
        id: "sum", title: "A total",
        goal: "Add up all the scores in column 2.",
        hint: "`awk '{sum += $2} END {print sum}' scores.txt`",
        solution: "awk '{sum += $2} END {print sum}' scores.txt",
        check: (r, sh) => { const f = rd(sh, "scores.txt"); return !!f && ran(r, "awk") && out(r).trim() === String(lines(f).reduce((s, l) => s + (+l.trim().split(/\s+/)[1] || 0), 0)); },
      },
      {
        id: "avg", title: "An average",
        goal: "Print the average score: the sum divided by the number of lines, `NR`, in the `END` block.",
        hint: "`awk '{sum += $2} END {print sum/NR}' scores.txt`",
        solution: "awk '{sum += $2} END {print sum/NR}' scores.txt",
        check: (r, sh) => {
          const f = rd(sh, "scores.txt");
          if (!f) return false;
          const v = lines(f).map((l) => +l.trim().split(/\s+/)[1] || 0);
          const avg = v.reduce((s, x) => s + x, 0) / v.length;
          const got = parseFloat(out(r).trim());
          return ran(r, "awk") && lines(out(r)).length === 1 && Math.abs(got - avg) < 0.01;
        },
      },
      {
        id: "dept", title: "A real report",
        goal: "From `people.csv`, print each department with the average age of its people. Skip the header line " +
          "(`NR > 1`), keep a sum and a count per department in arrays, and print them in `END`.",
        hint: "`awk -F, 'NR > 1 {sum[$4] += $2; n[$4]++} END {for (d in sum) print d, sum[d]/n[d]}' people.csv`",
        solution: "awk -F, 'NR > 1 {sum[$4] += $2; n[$4]++} END {for (d in sum) print d, sum[d]/n[d]}' people.csv",
        check: (r, sh) => {
          const f = rd(sh, "people.csv");
          if (!f) return false;
          const sum = {}, n = {};
          lines(f).slice(1).forEach((l) => { const a = l.split(","); sum[a[3]] = (sum[a[3]] || 0) + (+a[1]); n[a[3]] = (n[a[3]] || 0) + 1; });
          const depts = Object.keys(sum);
          const got = lines(out(r));
          if (got.length !== depts.length) return false;
          return depts.every((d) => got.some((l) => {
            if (l.indexOf(d) < 0) return false;
            const m = /(-?\d+(?:\.\d+)?)\s*$/.exec(l);
            return !!m && Math.abs(+m[1] - sum[d] / n[d]) < 0.01;
          }));
        },
      },
      {
        id: "F", title: "Another separator",
        goal: "`/etc/passwd` separates its fields with colons. Print the user name (field 1) of every account " +
          "whose user ID (field 3) is 1000 or more.",
        hint: "`awk -F: '$3 >= 1000 {print $1}' /etc/passwd`",
        solution: "awk -F: '$3 >= 1000 {print $1}' /etc/passwd",
        check: (r, sh) => {
          const f = rd(sh, "/etc/passwd");
          if (!f) return false;
          const want = lines(f).map((l) => l.split(":")).filter((a) => +a[2] >= 1000).map((a) => a[0]);
          return want.length > 0 && out(r) === want.join("\n") + "\n";
        },
      },
    ]);

  /* =============================================================== 10 */
  add(10,
    "Read the `rwx` bits, meet `Permission denied`, make a script runnable and set exact modes in octal. " +
    "`script.sh` from the code above is ready, with the usual `rw-r--r--` mode.",
    "script.sh from the code above is ready. It is not executable yet.",
    { "/home/learner/script.sh": "#!/bin/sh\necho hi\n" },
    [
      {
        id: "ls", title: "Read the bits",
        goal: "Show the long listing of `script.sh` and read its permissions: owner, group, others.",
        hint: "`ls -l script.sh`",
        solution: "ls -l script.sh",
        check: (r) => ran(r, "ls") && /^-[rwxsStT-]{9}\.?\s+\d+\s+learner\s+learner\s.*script\.sh$/m.test(out(r)),
      },
      {
        id: "denied", title: "Permission denied",
        goal: "Try to read `/etc/shadow`, the file of password hashes. As an ordinary user you are not allowed to.",
        hint: "`cat /etc/shadow`",
        solution: "cat /etc/shadow",
        check: (r) => /shadow.*Permission denied/.test(errOut(r)) && r.status !== 0,
      },
      {
        id: "run", title: "Make it runnable",
        goal: "Give the owner execute permission on `script.sh`, then run it with `./script.sh` so it prints `hi`.",
        hint: "`chmod u+x script.sh` then `./script.sh`",
        solution: "chmod u+x script.sh && ./script.sh",
        check: (r, sh) => { const s = st(sh, "script.sh"); return !!s && (s.mode & 0o100) !== 0 && out(r) === "hi\n"; },
      },
      {
        id: "private", title: "Only you",
        goal: "Set the mode of `script.sh` so that you can read, write and run it, and nobody else can do anything (`rwx------`).",
        hint: "In octal that's 7 for you, 0 for the group, 0 for others: `chmod 700 script.sh`",
        solution: "chmod 700 script.sh",
        check: (r, sh) => { const s = st(sh, "script.sh"); return !!s && (s.mode & 0o7777) === 0o700; },
      },
      {
        id: "755", title: "The classic script mode",
        goal: "Set `script.sh` to `rwxr-xr-x`, then confirm it with `stat -c '%A %a %U' script.sh`.",
        hint: "`chmod 755 script.sh` then `stat -c '%A %a %U' script.sh`",
        solution: "chmod 755 script.sh && stat -c '%A %a %U' script.sh",
        check: (r, sh) => { const s = st(sh, "script.sh"); return !!s && (s.mode & 0o7777) === 0o755 && /^-rwxr-xr-x 755 learner$/m.test(out(r)); },
      },
      {
        id: "umask", title: "The default mask",
        goal: "Print your `umask`, the bits taken away from every new file. With `022`, new files are born `rw-r--r--`.",
        hint: "`umask`",
        solution: "umask",
        check: (r, sh) => { const m = /^\s*([0-7]{3,4})\s*$/.exec(out(r)); return ran(r, "umask") && !!m && parseInt(m[1], 8) === (sh.fs.umask == null ? 0o022 : sh.fs.umask); },
      },
    ]);

  /* =============================================================== 11 */
  const isGzip = (s) => s != null && s.charCodeAt(0) === 0x1f && s.charCodeAt(1) === 0x8b;
  add(11,
    "Bundle a folder with `tar`, look inside without unpacking, unpack it somewhere else, squeeze a single file with " +
    "`gzip`, and finish with the capstone pipeline that ranks the most common words in every `.txt` file.",
    "project/ from the code above is ready: project/a.txt and project/b.txt.",
    { "/home/learner/project/a.txt": "a\n", "/home/learner/project/b.txt": "b\n" },
    [
      {
        id: "create", title: "Create an archive",
        goal: "Bundle the `project/` folder into a gzip-compressed archive called `project.tgz`.",
        hint: "`tar -czf project.tgz project/` (c create, z gzip, f file name)",
        solution: "tar -czf project.tgz project/",
        check: (r, sh) => isGzip(rd(sh, "project.tgz")),
      },
      {
        id: "list", title: "Look before you unpack",
        goal: "List what is inside `project.tgz` without extracting anything.",
        hint: "`tar -tzf project.tgz` (after a page reload the sandbox starts fresh: create the archive again first)",
        solution: "tar -tzf project.tgz",
        check: (r) => ran(r, "tar") && lines(out(r)).map(stripDot).indexOf("project/a.txt") >= 0 && lines(out(r)).map(stripDot).indexOf("project/b.txt") >= 0,
      },
      {
        id: "extract", title: "Unpack somewhere else",
        goal: "Make a folder `restore` and extract the archive into it, so `restore/project/a.txt` appears.",
        hint: "`-C` picks the folder to extract into: `mkdir restore && tar -xzf project.tgz -C restore` (no `project.tgz`? create it again first)",
        solution: "mkdir restore && tar -xzf project.tgz -C restore",
        check: (r, sh) => {
          const a = rd(sh, "restore/project/a.txt"), b = rd(sh, "restore/project/b.txt");
          return a != null && b != null && a === rd(sh, "project/a.txt") && b === rd(sh, "project/b.txt");
        },
      },
      {
        id: "gzip", title: "Compress one file",
        goal: "Compress `access.log` with `gzip`. It becomes `access.log.gz` and the original goes away.",
        hint: "`gzip access.log` then `ls -l access.log.gz`",
        solution: "gzip access.log",
        check: (r, sh) => isGzip(rd(sh, "access.log.gz")) && !exists(sh, "access.log"),
      },
      {
        id: "gunzip", title: "And back again",
        goal: "Restore `access.log` from `access.log.gz`.",
        hint: "`gunzip access.log.gz` (after a page reload, run `gzip access.log` again first)",
        solution: "gunzip access.log.gz",
        check: (r, sh) => {
          const f = rd(sh, "access.log");
          // the file must have come back just now, through gunzip (or gzip -d)
          const back = trace(r).some((t) => t && (t.cmd === "gunzip" || t.cmd === "gzip") && t.status === 0);
          return back && f != null && !exists(sh, "access.log.gz") && lines(f).length > 10 && /HTTP\/1\.1/.test(f);
        },
      },
      {
        id: "capstone", title: "The capstone",
        goal: "Rank the 5 most common words in every `.txt` file under your home folder: find them, " +
          "`cat` them, lowercase, one word per line, then the frequency count from stage 3.",
        hint: "`find . -name '*.txt' -print0 | xargs -0 cat | tr 'A-Z' 'a-z' | tr -s ' ' '\\n' | sort | uniq -c | sort -rn | head -n 5`",
        solution: "find . -name '*.txt' -print0 | xargs -0 cat | tr 'A-Z' 'a-z' | tr -s ' ' '\\n' | sort | uniq -c | sort -rn | head -n 5",
        check: (r, sh) => {
          // count words the same way (split on spaces and newlines, lowercase), file by file;
          // a file without a final newline can glue two words together, so allow that small gap
          const files = walk(sh, HOME).filter((p) => /\.txt$/.test(p));
          const cnt = {};
          files.forEach((p) => {
            (rd(sh, p) || "").toLowerCase().split(/[ \n]+/).filter(Boolean).forEach((w) => { cnt[w] = (cnt[w] || 0) + 1; });
          });
          const rows = lines(out(r)).map((l) => /^\s*(\d+) (\S+)$/.exec(l));
          if (rows.length !== 5 || rows.some((m) => !m)) return false;
          const max = Math.max.apply(null, Object.values(cnt));
          for (let i = 0; i < rows.length; i++) {
            const c = +rows[i][1], w = rows[i][2];
            if (i && c > +rows[i - 1][1]) return false;
            if (!cnt[w] || c > cnt[w] || c < cnt[w] - files.length) return false;
          }
          return +rows[0][1] >= max - files.length;
        },
      },
    ]);
})();
