/* =====================================================================
   Carino Learn — the headline labs of the two GNU courses.
   Loaded (lazily, by js/app.js) after the GNU stage files. It
     (a) moves the old "Forge a pipeline" headline lab (js/viz.js) into
         GNU text tools' inline mini-labs, after stage 2;
     (b) gives GNU text tools a terminal with a quest tour of the text
         tools, plus command coverage;
     (c) gives GNU system a terminal with its own quests, the GNU Atlas
         and command coverage.
   Pure DOM, no libraries. Classes are gt-hl-* (css/gnu-term.css).
   ===================================================================== */

(() => {
  "use strict";

  const G = window.GNUSH = window.GNUSH || {};
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // UI chrome goes through the site dictionary (i18n.js); quests stay English
  const tt = (s) => (typeof window.t === "function" ? window.t(s) : s);
  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
  const tf = (s, vars) => fill(tt(s), vars);

  /* ---------------------------------------------------------------- */
  /* every command the course covers, by package                        */
  /* ---------------------------------------------------------------- */
  const COMMANDS = [
    ["coreutils", "ls cat tac nl od base32 base64 basenc fmt pr fold head tail split csplit wc sum cksum md5sum b2sum sha1sum sha224sum sha256sum sha384sum sha512sum sort shuf uniq comm ptx tsort cut paste join tr expand unexpand dir vdir dircolors cp dd install mv rm shred link ln mkdir mkfifo mknod readlink rmdir unlink chown chgrp chmod touch df du stat test expr tee basename dirname pathchk mktemp realpath pwd stty printenv tty id logname whoami groups users who pinky date arch nproc uname hostname hostid uptime chcon runcon chroot env nice nohup stdbuf timeout factor numfmt seq sleep yes true false"],
    ["findutils", "find locate updatedb xargs"],
    ["diffutils", "diff diff3 sdiff cmp"],
    ["patch", "patch"],
    ["grep, sed, gawk", "grep sed gawk"],
    ["archives", "tar gzip gunzip zcat zless zgrep zdiff zcmp"],
    ["toolchain", "gcc g++ gdb make autoconf automake libtool bison flex m4 gettext msgfmt xgettext makeinfo"],
    ["gnupg", "gpg gpg2 gpg-agent gpgsm dirmngr gpgconf pinentry"],
    ["more", "stow bash wget aspell enscript gs gv groff less time which screen parallel parted ddrescue xorriso"],
  ].map(([label, list]) => ({ label, cmds: list.split(/\s+/) }));
  // names that also count for a command (ghostscript installs gs)
  const ALSO = { gs: ["ghostscript"], gawk: ["awk"], gpg: ["gpg2"], gpg2: ["gpg"] };
  G.courseCommands = COMMANDS;

  /* ---------------------------------------------------------------- */
  /* quest helpers: lenient checks on the trace and the file system     */
  /* ---------------------------------------------------------------- */
  const base = (p) => String(p || "").split("/").pop();
  // the trace entries that ran `name` (or one of names) and succeeded
  const ran = (r, names, pred) => {
    names = [].concat(names);
    return (r.trace || []).filter((t) => names.indexOf(base(t.cmd)) >= 0 && t.status === 0 && (!pred || pred(t.argv || [], t)));
  };
  // does argv carry an option: a short letter (bundled or alone) or a long name
  const opt = (argv, letter, long) => argv.slice(1).some((a) => {
    if (a === "--") return false;
    if (long && (a === long || a.indexOf(long + "=") === 0)) return true;
    return letter && /^-[^-]/.test(a) && a.indexOf(letter) > 0;
  });
  const exists = (sh, p) => { try { return sh.fs.exists(p); } catch (e) { return false; } };
  const outLines = (s) => String(s || "").split("\n").filter((l) => l.trim() !== "");

  const QUESTS = [
    { id: "ls", title: "Look around",
      goal: "You are in your home directory, `/home/learner`. List what is in it with `ls`.",
      hint: "Two letters, then Enter. Directories show in blue.",
      solution: "ls",
      check: (r) => ran(r, ["ls", "dir", "vdir"]).length > 0 },
    { id: "ls-la", title: "See everything, in detail",
      goal: "Files whose names start with a dot are hidden. Show **all** files in the **long** format: permissions, owner, size and date.",
      hint: "`ls` takes `-l` for the long format and `-a` for all files. Options can be bundled: `-la`.",
      solution: "ls -la",
      check: (r) => ran(r, "ls", (a) => opt(a, "l", "--format") && (opt(a, "a", "--all") || opt(a, "A", "--almost-all"))).length > 0 },
    { id: "cat", title: "Read a file",
      goal: "Print the contents of `notes.txt` to the screen.",
      hint: "`cat` (short for concatenate) prints files.",
      solution: "cat notes.txt",
      check: (r) => ran(r, ["cat", "less", "more", "head", "tail"], (a) => a.some((x) => /notes\.txt$/.test(x))).length > 0 },
    { id: "wc", title: "Count the lines",
      goal: "How many lines does `access.log` have? Each line is one request to a web server.",
      hint: "`wc` counts lines, words and bytes; `-l` asks for lines only.",
      solution: "wc -l access.log",
      check: (r) => ran(r, "wc", (a) => opt(a, "l", "--lines")).length > 0 },
    { id: "head", title: "Just the top",
      goal: "Show only the first 3 lines of `access.log`.",
      hint: "`head -n 3 FILE`",
      solution: "head -n 3 access.log",
      check: (r) => ran(r, "head").some((t) => outLines(t.stdout).length === 3) },
    { id: "grep", title: "Find the errors",
      goal: "Show only the requests in `access.log` that ended with status **404** (page not found).",
      hint: "`grep` prints the lines that match a pattern. Quote the pattern with spaces around it so it does not match a byte count: `' 404 '`.",
      solution: "grep ' 404 ' access.log",
      check: (r) => ran(r, ["grep", "egrep", "fgrep"]).some((t) => {
        const ls = outLines(t.stdout);
        return (ls.length > 0 && ls.every((l) => l.indexOf("404") >= 0)) || (opt(t.argv || [], "c", "--count") && /404/.test((t.argv || []).join(" ")));
      }) },
    { id: "pipe", title: "Your first pipeline",
      goal: "Which fruit appears most often in `fruit.txt`? Sort the lines, count the duplicates, and sort the counts from biggest to smallest. Then look at the pipeline inspector below the terminal.",
      hint: "`uniq -c` counts **adjacent** duplicates, so sort first. Chain three commands with `|`: `sort`, `uniq -c`, `sort -rn`.",
      solution: "sort fruit.txt | uniq -c | sort -rn",
      check: (r) => ran(r, "uniq", (a) => opt(a, "c", "--count")).length > 0 && /3 apple/.test(r.stdout) },
    { id: "cut", title: "One column",
      goal: "`people.csv` is comma-separated. Print just the third column, the city.",
      hint: "`cut -d, -f3` cuts at commas (`-d,`) and keeps field 3 (`-f3`).",
      solution: "cut -d, -f3 people.csv",
      check: (r) => ran(r, ["cut", "gawk", "awk"]).length > 0 && /Monterrey/.test(r.stdout) && !/Ana/.test(r.stdout) },
    { id: "sort-n", title: "Sort numbers like numbers",
      goal: "Plain `sort` puts `100` before `7`, because it compares text. Sort `numbers.txt` **numerically**.",
      hint: "`sort -n`",
      solution: "sort -n numbers.txt",
      check: (r) => { const l = outLines(r.stdout).map((x) => x.trim()); return ran(r, "sort").length > 0 && l[0] === "3" && l[l.length - 1] === "100"; } },
    { id: "tr", title: "Shout",
      goal: "Print `poem.txt` in capital letters. `tr` reads only standard input, so feed it the file with `<`.",
      hint: "`tr a-z A-Z` translates each lowercase letter to its uppercase partner.",
      solution: "tr a-z A-Z < poem.txt",
      check: (r) => ran(r, ["tr", "sed", "gawk", "awk"]).length > 0 && /[A-Z]{3}/.test(r.stdout) && r.stdout === r.stdout.toUpperCase() },
    { id: "sed", title: "Search and replace",
      goal: "Print `fruit.txt` with every `apple` changed to `pear`.",
      hint: "`sed 's/OLD/NEW/g'`: `s` substitutes, `g` means every match on the line.",
      solution: "sed 's/apple/pear/g' fruit.txt",
      check: (r) => ran(r, "sed").length > 0 && /pear/.test(r.stdout) && !/apple/.test(r.stdout) },
    { id: "find", title: "Find files by name",
      goal: "List every file under the `data` directory whose name ends in `.log`.",
      hint: "`find DIR -name PATTERN`. Quote the pattern so the shell does not expand the `*` first.",
      solution: "find ~/data -name '*.log'",
      check: (r) => ran(r, "find").length > 0 && ["app.log", "big.log", "old.log"].every((n) => r.stdout.indexOf(n) >= 0) },
    { id: "backup", title: "Make a backup",
      goal: "Create a directory `backup` in your home directory and copy `fruit.txt` and `people.csv` into it.",
      hint: "`mkdir -p` makes a directory (and is quiet if it exists); `cp FILE... DIR/` copies files into it. Join them with `&&`.",
      solution: "mkdir -p ~/backup && cp ~/fruit.txt ~/people.csv ~/backup/",
      check: (r, sh) => exists(sh, "/home/learner/backup/fruit.txt") && exists(sh, "/home/learner/backup/people.csv") },
    { id: "gawk", title: "A gawk report",
      goal: "Use `gawk` to print the **average age per department** from `people.csv`. Skip the header line, add up ages per department, and divide at the end.",
      hint: "`-F,` splits fields at commas. `NR>1` skips line 1. Arrays keyed by `$4` (the department) collect sums and counts; an `END` block prints them.",
      solution: "gawk -F, 'NR>1 { sum[$4] += $2; n[$4]++ } END { for (d in sum) printf \"%-12s %5.1f\\n\", d, sum[d]/n[d] }' people.csv",
      check: (r) => ran(r, ["gawk", "awk"]).length > 0 && /Engineering/.test(r.stdout) && /34\.4/.test(r.stdout) },
    { id: "tar-c", title: "Pack an archive",
      goal: "Pack the whole `src` directory into a compressed archive `~/src.tar.gz`.",
      hint: "`tar -czf ARCHIVE DIR`: `c` create, `z` gzip, `f` the archive file name. `-C ~` makes tar start from your home directory.",
      solution: "tar -czf ~/src.tar.gz -C ~ src",
      check: (r, sh) => ran(r, "tar", (a) => opt(a, "c", "--create")).length > 0 || exists(sh, "/home/learner/src.tar.gz") },
    { id: "tar-x", title: "Unpack it somewhere else",
      goal: "Extract `~/src.tar.gz` into a new directory `/tmp/restore`.",
      hint: "Make the directory first, then `tar -xzf ARCHIVE -C DIR` (`x` extracts).",
      solution: "mkdir -p /tmp/restore && tar -xzf ~/src.tar.gz -C /tmp/restore",
      check: (r, sh) => exists(sh, "/tmp/restore/src/hello.c") },
    { id: "diff", title: "Prove the round trip",
      goal: "Compare `~/src` with `/tmp/restore/src`. If `diff` prints nothing and exits with status 0, the archive kept every byte.",
      hint: "`diff -r` compares directories recursively. Add `&& echo identical` to see the success.",
      solution: "diff -r ~/src /tmp/restore/src && echo identical",
      check: (r) => ran(r, "diff", (a) => a.some((x) => /restore/.test(x))).length > 0 },
  ];
  const SYSTEM_QUESTS = [
    { id: "sum", title: "Check a checksum",
      goal: "A checksum is a fingerprint of a file's bytes: change one byte and it changes completely. Print the SHA-256 checksum of `fruit.txt`.",
      hint: "`sha256sum FILE` prints 64 hexadecimal digits, then the file name.",
      solution: "sha256sum fruit.txt",
      check: (r) => ran(r, "sha256sum").some((t) => /^[0-9a-f]{64}\s/.test(t.stdout)) },
    { id: "link", title: "Make a shortcut",
      goal: "Make a symbolic link `~/today.txt` that points to `~/notes.txt`. Reading the link reads the file it points to.",
      hint: "`ln -s TARGET LINKNAME`. `ls -l ~/today.txt` shows the arrow to the target.",
      solution: "ln -s ~/notes.txt ~/today.txt",
      check: (r, sh) => { try { return sh.fs.lstat("/home/learner/today.txt").type === "symlink"; } catch (e) { return false; } } },
    { id: "uname", title: "What system is this?",
      goal: "Print everything `uname` knows about this machine: the kernel, its version, the hardware and the operating system.",
      hint: "`uname -a` prints all of it on one line.",
      solution: "uname -a",
      check: (r) => ran(r, "uname", (a) => opt(a, "a", "--all")).length > 0 },
    { id: "udiff", title: "See a change as a patch",
      goal: "Copy `fruit.txt` to `fruit2.txt`, change `kiwi` to `mango` in the copy, and show the difference in unified format, the format `patch` reads.",
      hint: "`cp`, then `sed -i 's/kiwi/mango/' fruit2.txt` edits in place, then `diff -u OLD NEW`. Lines starting `+` were added, `-` removed.",
      solution: "cp fruit.txt fruit2.txt && sed -i 's/kiwi/mango/' fruit2.txt && diff -u fruit.txt fruit2.txt",
      // diff exits 1 when the files differ, so look at what it printed, not its status
      check: (r) => (r.trace || []).some((t) => base(t.cmd) === "diff" && opt(t.argv || [], "u", "--unified") && /^\+mango/m.test(t.stdout || "")) },
    { id: "make", title: "Build with make",
      goal: "`~/src` holds a small C program and a `Makefile` that says how to build it. Go there and build it with `make`.",
      hint: "`cd ~/src`, then `make`. It compiles each `.c` file to a `.o` file, then links them into `hello`.",
      solution: "cd ~/src && make",
      check: (r, sh) => ran(r, "make").length > 0 || exists(sh, "/home/learner/src/hello") },
    { id: "run", title: "Run your program",
      goal: "Run the program you just built. It is in the current directory, so give its path: `./hello`.",
      hint: "The shell only looks in `$PATH` for bare names; `./` means \"this directory\".",
      solution: "./hello",
      check: (r) => /Hello, GNU!/.test(r.stdout) },
    { id: "gpg", title: "Sign and verify",
      goal: "With GnuPG (GNU Privacy Guard), sign `notes.txt`, then verify the signature. A good signature proves who signed the file and that nobody changed it since.",
      hint: "`gpg --clearsign FILE` writes `FILE.asc`; `gpg --verify FILE.asc` checks it. If gpg says you have no secret key, make one first with `gpg --quick-generate-key learner@gnu`.",
      solution: "gpg --clearsign ~/notes.txt && gpg --verify ~/notes.txt.asc",
      check: (r) => ran(r, ["gpg", "gpg2"], (a) => a.indexOf("--verify") >= 0).length > 0 },
  ];
  G.mainQuests = QUESTS.concat(SYSTEM_QUESTS);

  /* ---------------------------------------------------------------- */
  /* the headline lab                                                   */
  /* ---------------------------------------------------------------- */
  let hlUid = 0;
  const ALL_TABS = [["term", "Terminal"], ["atlas", "Atlas"], ["cov", "Coverage"]];

  function mount(host, cfg) {
    const TABS = ALL_TABS.filter(([k]) => cfg.tabs.indexOf(k) >= 0);
    const me = "gthl" + (++hlUid);
    host.innerHTML = `
      <div class="gt-hl" id="${me}">
        <div class="gt-hl-tabs" role="tablist" aria-label="${esc(tt("GNU lab"))}">
          ${TABS.map(([k, label], i) => `<button type="button" role="tab" class="gt-hl-tab" id="${me}-t-${k}" data-tab="${k}"
            aria-controls="${me}-p-${k}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(tt(label))}${k === "cov" ? ' <span class="gt-hl-badge" data-r="covBadge"></span>' : ""}</button>`).join("")}
        </div>
        ${TABS.map(([k], i) => `<div class="gt-hl-panel" role="tabpanel" id="${me}-p-${k}" aria-labelledby="${me}-t-${k}" data-panel="${k}" tabindex="0"${i ? " hidden" : ""}></div>`).join("")}
      </div>`;
    const $ = (s) => host.querySelector(s);
    const tabs = Array.from(host.querySelectorAll('[role="tab"]'));
    const panel = (k) => $('[data-panel="' + k + '"]');
    let term = null, atlasDone = false;

    // Terminal
    if (typeof G.mountTerminal === "function") {
      try {
        term = G.mountTerminal(panel("term"), {
          storageKey: cfg.storageKey,
          rows: 18,
          quests: cfg.quests,
          intro: "Welcome to a GNU/Linux sandbox that runs in your browser. Nothing you type leaves this page.\n" +
            "Follow the quests, or explore on your own: try ls, man ls or help.",
        });
      } catch (e) {
        panel("term").innerHTML = '<p class="gt-hl-note">' + esc(tt("The terminal could not start:")) + " " + esc(e && e.message) + "</p>";
      }
    } else {
      panel("term").innerHTML = '<p class="gt-hl-note">' + esc(tt("The terminal did not load. Reload the page; if it keeps happening, a script was blocked.")) + "</p>";
    }

    function select(k, focusTab) {
      tabs.forEach((t) => {
        const on = t.dataset.tab === k;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        panel(t.dataset.tab).hidden = !on;
        if (on && focusTab) t.focus();
      });
      if (k === "atlas" && !atlasDone) {
        atlasDone = true;
        const p = panel("atlas");
        if (window.GNUATLAS && typeof window.GNUATLAS.mount === "function") {
          try {
            window.GNUATLAS.mount(p, { onTry(cmdline) { tryLine(cmdline); } });
          } catch (e) { p.innerHTML = '<p class="gt-hl-note">' + esc(tt("The Atlas could not start:")) + " " + esc(e && e.message) + "</p>"; }
        } else p.innerHTML = '<p class="gt-hl-note">' + esc(tt("The GNU Atlas did not load on this page.")) + "</p>";
      }
      if (k === "cov") paintCoverage();
    }
    function tryLine(line) {
      select("term", false);
      if (term) { term.type(line); term.focus(); }
    }
    tabs.forEach((t) => t.addEventListener("click", () => select(t.dataset.tab, false)));
    $('[role="tablist"]').addEventListener("keydown", (e) => {
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      let j = -1;
      if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = tabs.length - 1;
      if (j < 0) return;
      e.preventDefault();
      select(tabs[j].dataset.tab, true);
    });

    // Coverage
    const has = (cov, c) => cov.has(c) || (ALSO[c] || []).some((x) => cov.has(x));
    const allCmds = COMMANDS.reduce((n, g) => n + g.cmds.length, 0);
    function paintBadge(cov) {
      const n = COMMANDS.reduce((s, g) => s + g.cmds.filter((c) => has(cov, c)).length, 0);
      const b = $('[data-r="covBadge"]');
      if (b) b.textContent = n + "/" + allCmds;
      return n;
    }
    function paintCoverage() {
      const cov = typeof G.coverage === "function" ? G.coverage() : new Set();
      const n = paintBadge(cov);
      const p = panel("cov");
      if (p.hidden) return;
      const inSandbox = (c) => !!(G.commands && (G.commands[c] || (ALSO[c] || []).some((x) => G.commands[x])));
      const pct = Math.round((n / allCmds) * 100);
      p.innerHTML = `
        <div class="gt-cov">
          <div class="gt-cov-head">
            <p class="gt-cov-sum">${fill(esc(tt("{n} of {total} GNU commands run successfully in any terminal on this site")), { n: `<b class="num">${n}</b>`, total: `<span class="num">${allCmds}</span>` })}</p>
            <div class="gt-q-bar gt-cov-bar" role="progressbar" aria-label="${esc(tt("Commands run"))}" aria-valuemin="0" aria-valuemax="${allCmds}" aria-valuenow="${n}"><span style="width:${pct}%"></span></div>
            <p class="gt-cov-hint">${esc(tt("A command lights up the first time it exits with status 0. Click any command to read its manual in the terminal."))}</p>
          </div>
          ${COMMANDS.map((g) => {
            const lit = g.cmds.filter((c) => has(cov, c)).length;
            const gl = tt(g.label);
            return `<section class="gt-cov-group" aria-label="${esc(tf("{group}: {n} of {total} run", { group: gl, n: lit, total: g.cmds.length }))}">
              <h4><span>${esc(gl)}</span> <span class="gt-cov-n num">${lit}/${g.cmds.length}</span></h4>
              <ul class="gt-cov-grid">${g.cmds.map((c) => {
                const on = has(cov, c), here = inSandbox(c);
                const st = tt(on ? "run" : "not run yet"), missing = tt("not in this sandbox yet");
                return `<li><button type="button" class="gt-cov-cmd${on ? " is-lit" : ""}${here ? "" : " is-missing"}" data-cmd="${esc(c)}"
                  title="${esc(c)}: ${esc(st)}${here ? "" : " (" + esc(missing) + ")"}"
                  aria-label="${esc(c)}, ${esc(st)}${here ? "" : ", " + esc(missing)}. ${esc(tt("Open its manual"))}">${esc(c)}</button></li>`;
              }).join("")}</ul>
            </section>`;
          }).join("")}
          <button type="button" class="gt-link" data-act="covreset">${esc(tt("Clear my coverage"))}</button>
        </div>`;
    }
    let covArm = 0;
    panel("cov").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.cmd) {
        const c = b.dataset.cmd;
        const manOk = G.commands && G.commands.man && G.commands[c];
        tryLine(manOk ? "man " + c : c + " --help");
      } else if (b.dataset.act === "covreset") {
        if (!covArm) { b.textContent = tt("Clear it? Click again"); covArm = setTimeout(() => { covArm = 0; b.textContent = tt("Clear my coverage"); }, 3000); return; }
        clearTimeout(covArm); covArm = 0;
        if (typeof G.resetCoverage === "function") G.resetCoverage();
        paintCoverage();
      }
    });
    if (typeof G.onCoverage === "function") {
      const off = G.onCoverage(() => {
        if (!host.isConnected) { off(); return; }        // the course was re-rendered
        if (!panel("cov").hidden) paintCoverage(); else paintBadge(G.coverage());
      });
    }
    paintBadge(typeof G.coverage === "function" ? G.coverage() : new Set());
    return { term, select };
  }

  const HEADLINE = {
    gnuTerminal: true,
    title: "The GNU terminal",
    blurb:
      "A GNU/Linux shell that runs entirely in your browser, with real files to work on. Type commands, " +
      "follow the quests from `ls` to a `gawk` report and a `tar` round trip, and watch the **pipeline " +
      "inspector** show what every `|` passes along. The **Explain** pane describes each word of a command " +
      "before you run it. Nothing you type leaves this page.",
    mount: (host) => mount(host, { tabs: ["term", "cov"], quests: QUESTS, storageKey: "gnu-main" }),
  };
  const SYSTEM_HEADLINE = {
    gnuTerminal: true,
    title: "The GNU terminal and the GNU Atlas",
    blurb:
      "The same GNU terminal, with quests from checksums and links to a `make` build and a `gpg` signature. " +
      "The **Atlas** tab holds all 385 GNU packages: search them, see how they relate, and try the ones that " +
      "run here. **Coverage** shows which GNU commands you have run so far, in either GNU course.",
    mount: (host) => mount(host, { tabs: ["term", "atlas", "cov"], quests: SYSTEM_QUESTS, storageKey: "gnu-system-main" }),
  };

  /* ---------------------------------------------------------------- */
  /* wire it in (again at DOMContentLoaded, in case viz.js loads later) */
  /* ---------------------------------------------------------------- */
  let forge = null;
  function install() {
    const V = window.COURSE_VIZ = window.COURSE_VIZ || {};
    const M = window.COURSE_MINILABS = window.COURSE_MINILABS || {};
    const old = V.gnu;
    if (old && !old.gnuTerminal && typeof old.mount === "function") forge = { at: 2, title: old.title, blurb: old.blurb, mount: old.mount };
    // labs.js assigns COURSE_MINILABS.gnu outright, so put the forge back if it loaded after us
    if (forge) {
      const list = (M.gnu = M.gnu || []);
      if (!list.some((L) => L && L.mount === forge.mount)) list.push(forge);
    }
    V.gnu = HEADLINE;
    V["gnu-system"] = SYSTEM_HEADLINE;
  }
  install();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install);
})();
