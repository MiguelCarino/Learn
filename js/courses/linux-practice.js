/* =====================================================================
   Carino Learn — Linux course: hands-on practice in the GNU terminal.
   One "Try it in the GNU terminal" mini-lab under the stages the
   in-browser sandbox can honestly practice (js/app.js mounts them from
   window.COURSE_MINILABS.linux). The sandbox is a GNU userland, not a
   full Fedora: there is no dnf, rpm, systemctl, journalctl, nmcli,
   firewall-cmd or SELinux tools, and you are an ordinary user. So the
   labs practice the files and text those tools read and write, with
   clearly labelled sample files where the real ones need a real system.
   Stage 8 (firewalld) has no lab: its state lives inside firewalld.
   Every check() looks at real results or sandbox state, never at the
   typed text. Verified by tests/gnu/linux-practice.test.js.
   ===================================================================== */
(function () {
  "use strict";
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS.linux = LABS.linux || []);
  const HOME = "/home/learner";

  /* ---------- small helpers for the checks ---------- */
  const out = (r) => (r && typeof r.stdout === "string" ? r.stdout : "");
  const errOut = (r) => (r && typeof r.stderr === "string" ? r.stderr : "");
  const ran = (r, name) => !!r && Array.isArray(r.trace) && r.trace.some((t) => t && t.cmd === name);
  const piped = (r) => !!r && Array.isArray(r.trace) && r.trace.some((t) => t && t.stageIndex > 0);
  const lines = (s) => { s = String(s || ""); return s === "" ? [] : s.replace(/\n$/, "").split("\n"); };
  const abs = (p) => (p[0] === "/" ? p : HOME + "/" + p);
  function rd(sh, p) { try { return sh.fs.read(abs(p)); } catch (e) { return null; } }
  function st(sh, p) { try { return sh.fs.stat(abs(p)); } catch (e) { return null; } }
  // the lines of file p that match re (empty when the file is missing)
  const grepF = (sh, p, re) => lines(rd(sh, p)).filter((l) => re.test(l));
  // the output is exactly these lines
  const isLines = (r, want) => want.length > 0 && out(r) === want.join("\n") + "\n";
  const sameSet = (a, b) => a.length > 0 && a.length === b.length && a.slice().sort().join("\n") === b.slice().sort().join("\n");
  // "  3 word" rows of uniq -c -> { word: 3 }, or null when a row does not fit
  function counts(s, clean) {
    const m = {};
    for (const l of lines(s)) {
      const x = /^\s*(\d+)\s+(.+?)\s*$/.exec(l);
      if (!x) return null;
      m[clean ? clean(x[2]) : x[2]] = +x[1];
    }
    return m;
  }
  const sameCounts = (a, b) => !!a && Object.keys(b).length > 0 &&
    Object.keys(a).length === Object.keys(b).length && Object.keys(b).every((k) => a[k] === b[k]);
  // the [section] a line of an ini-style file belongs to: { "Service": ["Restart=always", ...] }
  function sections(f) {
    const s = {};
    let cur = "";
    for (const l of lines(f)) {
      const m = /^\s*\[([^\]]+)\]\s*$/.exec(l);
      if (m) { cur = m[1]; s[cur] = s[cur] || []; } else if (l.trim()) (s[cur] = s[cur] || []).push(l.trim());
    }
    return s;
  }

  function add(at, blurb, intro, files, quests) {
    L.push({
      at,
      title: "Try it in the GNU terminal",
      blurb,
      intro,
      files,
      quests,
      mount(host) {
        return window.LearnTerminal.mount(host, { compact: true, rows: 14, storageKey: "linux-" + at, files, intro, quests });
      },
    });
  }
  const SAMPLES = HOME + "/samples/";

  /* =============================================================== 0 */
  add(0,
    "Find your way around the filesystem map from this stage: what the system says it is, the kernel, " +
    "/etc, /home, what a file really is, and how full the disk is.",
    "This sandbox is a generic GNU/Linux system, so /etc/os-release says ID=gnu. On your Fedora machine the same commands say ID=fedora, and `cat /etc/redhat-release` works too.",
    {},
    [
      {
        id: "osrel", title: "Which distribution?",
        goal: "Print only the `ID=` line of `/etc/os-release`, the reliable way to know which distribution you are on.",
        hint: "`grep '^ID=' /etc/os-release` (the `^` means \"at the start of the line\")",
        solution: "grep '^ID=' /etc/os-release",
        check: (r, sh) => isLines(r, grepF(sh, "/etc/os-release", /^ID=/)),
      },
      {
        id: "kernel", title: "The kernel version",
        goal: "Print the version of the running kernel. (On Fedora it ends in something like `.fc45`.)",
        hint: "`uname -r` (r for release)",
        solution: "uname -r",
        check: (r, sh) => { const m = /Linux version (\S+)/.exec(rd(sh, "/proc/version") || ""); return !!m && ran(r, "uname") && out(r) === m[1] + "\n"; },
      },
      {
        id: "etc", title: "How much configuration?",
        goal: "Count the entries in `/etc`, where the system keeps its configuration files.",
        hint: "`ls /etc | wc -l`",
        solution: "ls /etc | wc -l",
        check: (r, sh) => { let n = 0; try { n = sh.fs.readdir("/etc").filter((x) => x[0] !== ".").length; } catch (e) { return false; } return n > 0 && piped(r) && out(r).trim() === String(n); },
      },
      {
        id: "homes", title: "Every user's home",
        goal: "List the home folders under `/home` themselves (not what is inside them), in long format.",
        hint: "`ls -ld /home/*` (`-d` lists a folder itself instead of its contents)",
        solution: "ls -ld /home/*",
        check: (r) => ran(r, "ls") && /^d[rwxsStT-]{9}.*\s\/home\/learner$/m.test(out(r)) && !/^total/m.test(out(r)),
      },
      {
        id: "file", title: "What is this thing?",
        goal: "Ask `file` about `/usr/bin/bash` and `/etc/os-release` in one command: one is a program, the other plain text.",
        hint: "`file /usr/bin/bash /etc/os-release`",
        solution: "file /usr/bin/bash /etc/os-release",
        check: (r) => /^\/usr\/bin\/bash:\s+ELF/m.test(out(r)) && /^\/etc\/os-release:\s+.*text/m.test(out(r)),
      },
      {
        id: "df", title: "How full is the disk?",
        goal: "Show how full the root filesystem `/` is, with sizes in human units like `50G`.",
        hint: "`df -h /`",
        solution: "df -h /",
        check: (r) => ran(r, "df") && lines(out(r)).length === 2 && /^Filesystem/.test(out(r)) && /\d[KMGT]\s.*\s\/$/m.test(out(r)),
      },
    ]);

  /* =============================================================== 1 */
  add(1,
    "Get answers without leaving the terminal: the manual, `--help` searched with `grep`, where a program lives, " +
    "whether a command is built into the shell, and finding files by name.",
    "`dnf provides`, `rpm -qf` and `apropos` need a real Fedora machine: try them there. Here, practice the manual, --help, which, type and find.",
    {},
    [
      {
        id: "man", title: "Read the manual",
        goal: "Open the manual page of `ls`.",
        hint: "`man ls` (in a real terminal: Space to scroll, `/word` to search, `q` to quit)",
        solution: "man ls",
        check: (r) => /^NAME\s*$/m.test(out(r)) && /^\s+ls\s+-\s/m.test(out(r)),
      },
      {
        id: "grephelp", title: "Search the help",
        goal: "Which `ls` option sorts by file size? Send `ls --help` through `grep` and keep only the lines about size.",
        hint: "`ls --help | grep size`",
        solution: "ls --help | grep size",
        check: (r) => piped(r) && ran(r, "ls") && lines(out(r)).length > 0 && lines(out(r)).every((l) => /size/i.test(l)) && /(^|\s)-S\b/m.test(out(r)),
      },
      {
        id: "which", title: "Where does it live?",
        goal: "Print the full path of the `tar` program.",
        hint: "`which tar`",
        solution: "which tar",
        check: (r, sh) => { const p = out(r).trim(); return /^\/\S*\/tar$/.test(p) && lines(out(r)).length === 1 && !!st(sh, p); },
      },
      {
        id: "type", title: "Program or built in?",
        goal: "`cd` has no file in `/usr/bin`: it is part of the shell itself. Ask `type` what `cd` is.",
        hint: "`type cd`",
        solution: "type cd",
        check: (r) => /^cd is a shell builtin$/m.test(out(r)),
      },
      {
        id: "find", title: "Find files by name",
        goal: "Find every file under `/etc` whose name starts with `host`.",
        hint: "`find /etc -name 'host*'` (quote the pattern so the shell leaves the `*` alone)",
        solution: "find /etc -name 'host*'",
        check: (r, sh) => {
          let want = [];
          try { want = sh.fs.readdir("/etc").filter((n) => /^host/.test(n)).map((n) => "/etc/" + n); } catch (e) { return false; }
          return ran(r, "find") && sameSet(lines(out(r)), want);
        },
      },
    ]);

  /* =============================================================== 2 */
  add(2,
    "You are `learner` (an ordinary user in the `wheel` group). Read your account, set modes in octal, build a " +
    "shared team folder, see why `chown` is root's job, and tighten your `umask`.",
    "You are an ordinary user here, with no sudo, so useradd, usermod and passwd are for your Fedora machine. report.txt is ready, with mode rw-r--r--.",
    { "/home/learner/report.txt": "Q3 numbers: draft\n" },
    [
      {
        id: "id", title: "Who am I?",
        goal: "Print your user ID, your primary group and every group you belong to. Is `wheel` among them?",
        hint: "`id`",
        solution: "id",
        check: (r) => ran(r, "id") && /^uid=\d+\(\w+\) gid=\d+\(\w+\) groups=.*\(wheel\)/.test(out(r)),
      },
      {
        id: "passwd", title: "Your account line",
        goal: "Print your own line of `/etc/passwd`: name, x, UID, GID, comment, home and shell.",
        hint: "`grep '^learner:' /etc/passwd`",
        solution: "grep '^learner:' /etc/passwd",
        check: (r, sh) => isLines(r, grepF(sh, "/etc/passwd", /^learner:/)),
      },
      {
        id: "640", title: "Octal mode",
        goal: "Set `report.txt` to `640`: you read and write, your group reads, others get nothing.",
        hint: "`chmod 640 report.txt` then `ls -l report.txt` to read back `-rw-r-----`",
        solution: "chmod 640 report.txt",
        check: (r, sh) => { const s = st(sh, "report.txt"); return !!s && (s.mode & 0o7777) === 0o640; },
      },
      {
        id: "team", title: "A shared folder",
        goal: "Make a folder `team` that belongs to the group `wheel`, where the owner and the group can do everything, others nothing, " +
          "and the setgid bit is on (so on a real system new files inside get the group `wheel` too).",
        hint: "`mkdir team && chgrp wheel team && chmod 2770 team` (`2` is setgid; `chmod g+s` sets it too). Check with `ls -ld team`: `drwxrws---`",
        solution: "mkdir team && chgrp wheel team && chmod 2770 team",
        check: (r, sh) => {
          const s = st(sh, "team");
          let g = -1;
          try { g = sh.fs.gidOf("wheel"); } catch (e) { return false; }
          return !!s && s.type === "dir" && s.gid === g && (s.mode & 0o7777) === 0o2770;
        },
      },
      {
        id: "chown", title: "Only root gives files away",
        goal: "Try to make `root` the owner of `report.txt`. An ordinary user is not allowed to: that is what `sudo chown` is for.",
        hint: "`chown root report.txt`",
        solution: "chown root report.txt",
        check: (r, sh) => { const s = st(sh, "report.txt"); return /Operation not permitted/.test(errOut(r)) && ran(r, "chown") && !!s && s.uid === 1000; },
      },
      {
        id: "umask", title: "Private by default",
        goal: "Set your `umask` to `077`, then create `secret.txt`. It should be born `rw-------`.",
        hint: "`umask 077 && touch secret.txt && ls -l secret.txt`",
        solution: "umask 077 && touch secret.txt && ls -l secret.txt",
        check: (r, sh) => { const s = st(sh, "secret.txt"); return !!s && (s.mode & 0o777) === 0o600; },
      },
    ]);

  /* =============================================================== 3 */
  const REPO = [
    "[fedora]",
    "name=Fedora $releasever - $basearch",
    "metalink=https://mirrors.fedoraproject.org/metalink?repo=fedora-$releasever&arch=$basearch",
    "enabled=1",
    "gpgcheck=1",
    "gpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-fedora-$releasever-$basearch",
    "",
    "[fedora-debuginfo]",
    "name=Fedora $releasever - $basearch - Debug",
    "metalink=https://mirrors.fedoraproject.org/metalink?repo=fedora-debug-$releasever&arch=$basearch",
    "enabled=0",
    "gpgcheck=1",
    "",
    "[fedora-source]",
    "name=Fedora $releasever - Source",
    "metalink=https://mirrors.fedoraproject.org/metalink?repo=fedora-source-$releasever&arch=$basearch",
    "enabled=0",
    "gpgcheck=1",
  ].join("\n") + "\n";
  const PKGS = ["bash-5.3.0-2.fc45.x86_64", "chrony-4.6-3.fc45.x86_64", "coreutils-9.6-4.fc45.x86_64",
    "dnf5-5.2.10-1.fc45.x86_64", "firewalld-2.3.0-1.fc45.noarch", "glibc-2.42-5.fc45.x86_64",
    "htop-3.4.1-1.fc45.x86_64", "httpd-2.4.63-1.fc45.x86_64", "httpd-tools-2.4.63-1.fc45.x86_64",
    "kernel-6.17.4-300.fc45.x86_64", "kernel-6.17.9-300.fc45.x86_64", "kernel-core-6.17.4-300.fc45.x86_64",
    "kernel-core-6.17.9-300.fc45.x86_64", "mod_ssl-2.4.63-1.fc45.x86_64", "openssh-server-9.9p1-7.fc45.x86_64",
    "systemd-257.6-1.fc45.x86_64", "vim-enhanced-9.1.1000-1.fc45.x86_64"];
  const WEB02 = PKGS.filter((p) => !/^(htop|httpd|mod_ssl|kernel(-core)?-6\.17\.4)/.test(p));
  const HIST = [
    "ID     | Command line              | Date and time    | Action(s)      | Altered",
    "--------------------------------------------------------------------------------",
    "     7 | remove htop               | 2026-12-15 16:20 | Removed        |    1",
    "     6 | upgrade                   | 2026-12-15 09:12 | I, U           |   42",
    "     5 | install -y htop           | 2026-12-14 10:02 | Install        |    1",
    "     4 | install -y httpd mod_ssl  | 2026-12-12 11:30 | Install        |    6",
    "     3 | group install c-developme | 2026-12-10 08:45 | Install        |   31",
    "     2 | install -y vim-enhanced   | 2026-12-09 14:05 | Install        |    3",
    "     1 |                           | 2026-12-01 10:00 | Install        |  512 EE",
  ].join("\n") + "\n";
  add(3,
    "No `dnf` or `rpm` in this sandbox, but the files they read and print are text. Practice on samples saved from Fedora " +
    "servers: a `.repo` file, two `rpm -qa | sort` inventories and a `dnf history` listing.",
    "SAMPLES in ~/samples: fedora.repo (like the files in /etc/yum.repos.d/), rpm-qa-web01.txt and rpm-qa-web02.txt (saved with `rpm -qa | sort`) and dnf-history.txt. On Fedora try `dnf repolist`, `rpm -qa | wc -l` and `dnf history`.",
    {
      [SAMPLES + "fedora.repo"]: REPO,
      [SAMPLES + "rpm-qa-web01.txt"]: PKGS.join("\n") + "\n",
      [SAMPLES + "rpm-qa-web02.txt"]: WEB02.join("\n") + "\n",
      [SAMPLES + "dnf-history.txt"]: HIST,
    },
    [
      {
        id: "repos", title: "Which repositories?",
        goal: "Each `[name]` line in a `.repo` file starts one repository. Print just those lines from `samples/fedora.repo`.",
        hint: "`grep '^\\[' samples/fedora.repo` (the backslash makes `[` an ordinary character)",
        solution: "grep '^\\[' samples/fedora.repo",
        check: (r, sh) => isLines(r, grepF(sh, SAMPLES + "fedora.repo", /^\[/)),
      },
      {
        id: "enabled", title: "How many are on?",
        goal: "Count the repositories in `samples/fedora.repo` that are switched on (`enabled=1`).",
        hint: "`grep -c '^enabled=1' samples/fedora.repo`",
        solution: "grep -c '^enabled=1' samples/fedora.repo",
        check: (r, sh) => ran(r, "grep") && out(r).trim() === String(grepF(sh, SAMPLES + "fedora.repo", /^enabled\s*=\s*1/).length),
      },
      {
        id: "count", title: "How many packages?",
        goal: "`samples/rpm-qa-web01.txt` has one installed package per line. How many packages does web01 have?",
        hint: "`wc -l samples/rpm-qa-web01.txt` (on Fedora: `rpm -qa | wc -l`)",
        solution: "wc -l samples/rpm-qa-web01.txt",
        check: (r, sh) => { const n = lines(rd(sh, SAMPLES + "rpm-qa-web01.txt")).length; return n > 0 && ran(r, "wc") && lines(out(r)).length === 1 && parseInt(out(r), 10) === n; },
      },
      {
        id: "kernels", title: "Installed kernels",
        goal: "Fedora keeps a few kernels so you can boot an older one. List web01's kernel packages: the lines that start with `kernel`.",
        hint: "`grep '^kernel' samples/rpm-qa-web01.txt`",
        solution: "grep '^kernel' samples/rpm-qa-web01.txt",
        check: (r, sh) => isLines(r, grepF(sh, SAMPLES + "rpm-qa-web01.txt", /^kernel/)),
      },
      {
        id: "comm", title: "What is web02 missing?",
        goal: "Both lists are sorted. Print the packages that are on web01 but not on web02.",
        hint: "`comm -23 samples/rpm-qa-web01.txt samples/rpm-qa-web02.txt` (`-23` hides the lines only in file 2 and the lines in both)",
        solution: "comm -23 samples/rpm-qa-web01.txt samples/rpm-qa-web02.txt",
        check: (r, sh) => {
          const b = new Set(lines(rd(sh, SAMPLES + "rpm-qa-web02.txt")));
          return isLines(r, lines(rd(sh, SAMPLES + "rpm-qa-web01.txt")).filter((p) => !b.has(p)));
        },
      },
      {
        id: "history", title: "When did htop come and go?",
        goal: "Find every transaction in `samples/dnf-history.txt` that touched `htop`. Its ID is what `dnf history undo` takes.",
        hint: "`grep htop samples/dnf-history.txt`",
        solution: "grep htop samples/dnf-history.txt",
        check: (r, sh) => isLines(r, grepF(sh, SAMPLES + "dnf-history.txt", /htop/)),
      },
    ]);

  /* =============================================================== 4 */
  const SSHD_UNIT = [
    "[Unit]",
    "Description=OpenSSH server daemon",
    "Documentation=man:sshd(8) man:sshd_config(5)",
    "After=network.target sshd-keygen.target",
    "Wants=sshd-keygen.target",
    "",
    "[Service]",
    "Type=notify",
    "EnvironmentFile=-/etc/sysconfig/sshd",
    "ExecStart=/usr/sbin/sshd -D $OPTIONS",
    "ExecReload=/bin/kill -HUP $MAINPID",
    "KillMode=process",
    "Restart=on-failure",
    "RestartSec=42s",
    "",
    "[Install]",
    "WantedBy=multi-user.target",
  ].join("\n") + "\n";
  const UNITS = [
    "  UNIT                     LOAD   ACTIVE   SUB     DESCRIPTION",
    "  auditd.service           loaded active   running Security Audit Logging Service",
    "  chronyd.service          loaded active   running NTP client/server",
    "  crond.service            loaded active   running Command Scheduler",
    "  dnf-makecache.service    loaded inactive dead    dnf makecache",
    "● httpd.service            loaded failed   failed  The Apache HTTP Server",
    "  NetworkManager.service   loaded active   running Network Manager",
    "  sshd.service             loaded active   running OpenSSH server daemon",
    "  systemd-journald.service loaded active   running Journal Service",
    "  systemd-logind.service   loaded active   running User Login Management",
    "  systemd-tmpfiles-setup.service loaded active exited Create System Files and Directories",
  ].join("\n") + "\n";
  add(4,
    "systemd itself is not running here, but you can meet it: find PID 1, read a real unit file, " +
    "pick apart a saved `systemctl list-units` listing, and write the override file `systemctl edit` makes.",
    "SAMPLES in ~/samples: sshd.service (Fedora's unit file, from `systemctl cat sshd`) and list-units.txt (saved from `systemctl list-units --type=service --all`). On Fedora, run systemctl itself.",
    { [SAMPLES + "sshd.service"]: SSHD_UNIT, [SAMPLES + "list-units.txt"]: UNITS },
    [
      {
        id: "pid1", title: "Process number 1",
        goal: "The first process the kernel starts always has PID 1. Ask `ps` for the command name of PID 1 only.",
        hint: "`ps -p 1 -o comm=` (`-p` picks the PID, `-o comm=` prints only the name)",
        solution: "ps -p 1 -o comm=",
        check: (r) => ran(r, "ps") && /\bsystemd\b/.test(out(r)) && lines(out(r)).length <= 2,
      },
      {
        id: "exec", title: "What does it run?",
        goal: "Print the line of `samples/sshd.service` that says which command systemd starts.",
        hint: "`grep ExecStart samples/sshd.service`",
        solution: "grep ExecStart samples/sshd.service",
        check: (r, sh) => isLines(r, grepF(sh, SAMPLES + "sshd.service", /^ExecStart=/)),
      },
      {
        id: "wanted", title: "Started at boot by…",
        goal: "`systemctl enable` hooks a service into the target named on its `WantedBy=` line. Print only that target's name.",
        hint: "`grep WantedBy samples/sshd.service | cut -d= -f2`",
        solution: "grep WantedBy samples/sshd.service | cut -d= -f2",
        check: (r, sh) => { const w = grepF(sh, SAMPLES + "sshd.service", /^WantedBy=/).map((l) => l.split("=")[1]); return isLines(r, w); },
      },
      {
        id: "failed", title: "What failed?",
        goal: "Find the failed service in `samples/list-units.txt` (what `systemctl --failed` shows).",
        hint: "`grep failed samples/list-units.txt`",
        solution: "grep failed samples/list-units.txt",
        check: (r, sh) => isLines(r, grepF(sh, SAMPLES + "list-units.txt", /\sfailed\s/)),
      },
      {
        id: "running", title: "How many are running?",
        goal: "Count the services in `samples/list-units.txt` whose state is `running`.",
        hint: "`grep -c running samples/list-units.txt`",
        solution: "grep -c running samples/list-units.txt",
        check: (r, sh) => { const n = grepF(sh, SAMPLES + "list-units.txt", /\srunning\s/).length; return n > 0 && lines(out(r)).length === 1 && out(r).trim() === String(n); },
      },
      {
        id: "override", title: "Write an override",
        goal: "`systemctl edit sshd` saves a drop-in file `sshd.service.d/override.conf`. Make one in your home folder that sets " +
          "`Restart=always` in the `[Service]` section.",
        hint: "`mkdir -p sshd.service.d && printf '[Service]\\nRestart=always\\n' > sshd.service.d/override.conf`",
        solution: "mkdir -p sshd.service.d && printf '[Service]\\nRestart=always\\n' > sshd.service.d/override.conf",
        check: (r, sh) => { const f = rd(sh, "sshd.service.d/override.conf"); return f != null && (sections(f).Service || []).indexOf("Restart=always") >= 0; },
      },
    ]);

  /* =============================================================== 5 */
  const JOURNAL = [
    "Dec 16 07:55:10 web01 systemd[1]: Starting sshd.service - OpenSSH server daemon...",
    "Dec 16 07:55:10 web01 sshd[905]: Server listening on 0.0.0.0 port 22.",
    "Dec 16 07:55:10 web01 sshd[905]: Server listening on :: port 22.",
    "Dec 16 07:55:10 web01 systemd[1]: Started sshd.service - OpenSSH server daemon.",
    "Dec 16 07:56:02 web01 systemd[1]: Starting httpd.service - The Apache HTTP Server...",
    "Dec 16 07:56:03 web01 httpd[1022]: (98)Address already in use: AH00072: make_sock: could not bind to address 0.0.0.0:80",
    "Dec 16 07:56:03 web01 systemd[1]: httpd.service: Main process exited, code=exited, status=1/FAILURE",
    "Dec 16 07:56:03 web01 systemd[1]: httpd.service: Failed with result 'exit-code'.",
    "Dec 16 07:56:03 web01 systemd[1]: Failed to start httpd.service - The Apache HTTP Server.",
    "Dec 16 08:02:41 web01 sshd[1410]: Accepted publickey for alice from 192.0.2.10 port 52044 ssh2",
    "Dec 16 08:02:41 web01 sshd[1410]: pam_unix(sshd:session): session opened for user alice(uid=1001) by alice(uid=0)",
    "Dec 16 08:15:09 web01 kernel: XFS (dm-2): metadata I/O error in \"xfs_imap_to_bp\" at daddr 0x1a3 len 32 error 5",
    "Dec 16 08:40:00 web01 CROND[2301]: (root) CMD (/usr/local/bin/backup.sh)",
    "Dec 16 09:08:12 web01 sshd[2410]: Connection closed by 203.0.113.50 port 50122 [preauth]",
    "Dec 16 09:12:30 web01 systemd[1]: Started dnf-makecache.service - dnf makecache.",
  ].join("\n") + "\n";
  const J = SAMPLES + "journal.txt";
  add(5,
    "`journalctl` filters a journal; here you do the same filtering by hand on a sample of its output and on a classic " +
    "text log, with `tail`, `grep` and `awk`. The skill carries over to every log you will ever read.",
    "SAMPLE: ~/samples/journal.txt is saved `journalctl -b` output from a Fedora server. /var/log/auth.log is this sandbox's login log (on Fedora and RHEL it is /var/log/secure). On Fedora, try the journalctl commands from this stage.",
    { [J]: JOURNAL },
    [
      {
        id: "end", title: "The newest lines",
        goal: "Show the last 5 lines of `samples/journal.txt`, like `journalctl -n 5`.",
        hint: "`tail -n 5 samples/journal.txt`",
        solution: "tail -n 5 samples/journal.txt",
        check: (r, sh) => { const f = lines(rd(sh, J)); return f.length > 5 && isLines(r, f.slice(-5)); },
      },
      {
        id: "unit", title: "One service",
        goal: "Show only the lines about `sshd`, like `journalctl -u sshd`.",
        hint: "`grep sshd samples/journal.txt`",
        solution: "grep sshd samples/journal.txt",
        check: (r, sh) => isLines(r, grepF(sh, J, /sshd/)) || isLines(r, grepF(sh, J, /sshd\[/)),
      },
      {
        id: "errors", title: "Only the trouble",
        goal: "Show every line that mentions `error` or `fail`, in any mix of capitals, like `journalctl -p err`.",
        hint: "`grep -iE 'error|fail' samples/journal.txt` (`-i` ignores case, `-E` allows `|` for \"or\")",
        solution: "grep -iE 'error|fail' samples/journal.txt",
        check: (r, sh) => isLines(r, grepF(sh, J, /error|fail/i)),
      },
      {
        id: "since", title: "Since 8 o'clock",
        goal: "Show the lines from 08:00:00 on, like `journalctl --since 08:00`. The time is field 3, and times compare well as text.",
        hint: "`awk '$3 >= \"08:00:00\"' samples/journal.txt`",
        solution: "awk '$3 >= \"08:00:00\"' samples/journal.txt",
        check: (r, sh) => isLines(r, lines(rd(sh, J)).filter((l) => (l.split(/\s+/)[2] || "") >= "08:00:00")),
      },
      {
        id: "fails", title: "Failed logins",
        goal: "How many times did someone type a wrong SSH password? Count the `Failed password` lines in `/var/log/auth.log`.",
        hint: "`grep -c 'Failed password' /var/log/auth.log`",
        solution: "grep -c 'Failed password' /var/log/auth.log",
        check: (r, sh) => { const n = grepF(sh, "/var/log/auth.log", /Failed password/).length; return n > 0 && lines(out(r)).length === 1 && out(r).trim() === String(n); },
      },
      {
        id: "who", title: "Who is knocking?",
        goal: "Count the failed passwords per IP address. The address is the 4th field from the end (`$(NF-3)` in awk).",
        hint: "`grep 'Failed password' /var/log/auth.log | awk '{print $(NF-3)}' | sort | uniq -c`",
        solution: "grep 'Failed password' /var/log/auth.log | awk '{print $(NF-3)}' | sort | uniq -c",
        check: (r, sh) => {
          const want = {};
          grepF(sh, "/var/log/auth.log", /Failed password/).forEach((l) => { const m = /from (\S+) port/.exec(l); if (m) want[m[1]] = (want[m[1]] || 0) + 1; });
          return sameCounts(counts(out(r)), want);
        },
      },
    ]);

  /* =============================================================== 6 */
  const memOf = (l) => parseFloat(l.trim().split(/\s+/)[3]);
  add(6,
    "A quick health check: every process and its owner, the biggest memory users, one program by name, " +
    "the load average against your cores, memory in human units, and the signals `kill` can send.",
    "The process list here is a fixed snapshot of a Fedora machine. On your own Fedora, try `top`, `htop` and `kill` on a `sleep 300 &`.",
    {},
    [
      {
        id: "aux", title: "Every process",
        goal: "List every process on the system, from every user, with its owner, PID, CPU and memory use.",
        hint: "`ps aux`",
        solution: "ps aux",
        check: (r) => /^USER\s+PID\s+%CPU\s+%MEM/.test(out(r)) && /^root\s/m.test(out(r)) && /^learner\s/m.test(out(r)),
      },
      {
        id: "mem", title: "The memory hogs",
        goal: "Show the header and the 3 processes using the most memory.",
        hint: "`ps aux --sort=-%mem | head -n 4` (the `-` sorts biggest first; 4 lines = header + 3)",
        solution: "ps aux --sort=-%mem | head -n 4",
        check: (r) => {
          const ls = lines(out(r));
          if (ls.length !== 4 || !/^USER\s+PID\s+%CPU\s+%MEM/.test(ls[0])) return false;
          const v = ls.slice(1).map(memOf);
          return v.every((x, i) => !isNaN(x) && (i === 0 || x <= v[i - 1])) && v[0] > v[2];
        },
      },
      {
        id: "grep", title: "Find one program",
        goal: "Is the SSH server running? Filter the full process list down to the lines about `sshd`.",
        hint: "`ps aux | grep sshd`",
        solution: "ps aux | grep sshd",
        check: (r) => ran(r, "ps") && piped(r) && lines(out(r)).length > 0 && lines(out(r)).every((l) => /sshd/.test(l)),
      },
      {
        id: "load", title: "Busy or idle?",
        goal: "Print the load average and, after it, the number of CPU cores. A load below the core count means there is room to spare.",
        hint: "`uptime; nproc`",
        solution: "uptime; nproc",
        check: (r, sh) => {
          const n = grepF(sh, "/proc/cpuinfo", /^processor\s*:/).length;
          return /load average:/.test(out(r)) && n > 0 && lines(out(r)).some((l) => l.trim() === String(n));
        },
      },
      {
        id: "free", title: "Memory, readably",
        goal: "Show memory and swap in human units like `Gi`. Look at the `available` column, not `free`.",
        hint: "`free -h`",
        solution: "free -h",
        check: (r) => ran(r, "free") && /available/.test(out(r)) && /^Mem:.*\d[KMGT]i/m.test(out(r)),
      },
      {
        id: "signals", title: "The signals",
        goal: "List every signal `kill` can send. Find `SIGTERM` (the polite default) and `SIGKILL` (number 9).",
        hint: "`kill -l`",
        solution: "kill -l",
        check: (r) => /\b9\) SIGKILL/.test(out(r)) && /\b15\) SIGTERM/.test(out(r)),
      },
    ]);

  /* =============================================================== 7 */
  const IPADDR = [
    "1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000",
    "    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00",
    "    inet 127.0.0.1/8 scope host lo",
    "       valid_lft forever preferred_lft forever",
    "    inet6 ::1/128 scope host noprefixroute",
    "       valid_lft forever preferred_lft forever",
    "2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000",
    "    link/ether 52:54:00:12:34:56 brd ff:ff:ff:ff:ff:ff",
    "    altname enp0s18",
    "    inet 192.168.1.50/24 brd 192.168.1.255 scope global noprefixroute ens18",
    "       valid_lft forever preferred_lft forever",
    "    inet6 fe80::5054:ff:fe12:3456/64 scope link noprefixroute",
    "       valid_lft forever preferred_lft forever",
  ].join("\n") + "\n";
  const SS = [
    "Netid State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process",
    "udp   UNCONN 0      0          127.0.0.1:323        0.0.0.0:*     users:((\"chronyd\",pid=701,fd=5))",
    "tcp   LISTEN 0      128          0.0.0.0:22         0.0.0.0:*     users:((\"sshd\",pid=905,fd=3))",
    "tcp   LISTEN 0      511          0.0.0.0:80         0.0.0.0:*     users:((\"httpd\",pid=1022,fd=4))",
    "tcp   LISTEN 0      4096       127.0.0.1:5432       0.0.0.0:*     users:((\"postgres\",pid=1220,fd=6))",
    "tcp   LISTEN 0      128             [::]:22            [::]:*     users:((\"sshd\",pid=905,fd=4))",
  ].join("\n") + "\n";
  const NMCONN = [
    "[connection]",
    "id=ens18",
    "uuid=5fb06bd0-0bb0-7ffb-45f1-d6edd65f3e03",
    "type=ethernet",
    "interface-name=ens18",
    "",
    "[ipv4]",
    "address1=192.168.1.50/24,192.168.1.1",
    "dns=192.168.1.1;",
    "method=manual",
    "",
    "[ipv6]",
    "addr-gen-mode=eui64",
    "method=auto",
  ].join("\n") + "\n";
  add(7,
    "Read the network the way the tools see it: the host name, the DNS server, a local name added to a copy of " +
    "`/etc/hosts`, and saved output of `ip addr`, `ss -tulpn` and a NetworkManager profile.",
    "SAMPLES in ~/samples: ip-addr.txt and ss-tulpn.txt (saved output from a Fedora server) and ens18.nmconnection (a profile like those in /etc/NetworkManager/system-connections/). On Fedora, run ip, ss, nmcli and ping themselves.",
    { [SAMPLES + "ip-addr.txt"]: IPADDR, [SAMPLES + "ss-tulpn.txt"]: SS, [SAMPLES + "ens18.nmconnection"]: NMCONN },
    [
      {
        id: "hostname", title: "The machine's name",
        goal: "Print this machine's host name. It is also stored in `/etc/hostname`.",
        hint: "`hostname` (on Fedora, `hostnamectl` shows more)",
        solution: "hostname",
        check: (r, sh) => { const h = (rd(sh, "/etc/hostname") || "").trim(); return !!h && ran(r, "hostname") && out(r) === h + "\n"; },
      },
      {
        id: "dns", title: "Which DNS server?",
        goal: "Print the `nameserver` lines of `/etc/resolv.conf`: the DNS servers this machine asks.",
        hint: "`grep nameserver /etc/resolv.conf`",
        solution: "grep nameserver /etc/resolv.conf",
        check: (r, sh) => isLines(r, grepF(sh, "/etc/resolv.conf", /^nameserver\s/)),
      },
      {
        id: "hosts", title: "A local name",
        goal: "You can't edit `/etc/hosts` without sudo, so copy it to `hosts.new`, add the line `192.168.1.50 web01` to the copy, " +
          "and compare the two with `diff`.",
        hint: "`cp /etc/hosts hosts.new && echo '192.168.1.50 web01' >> hosts.new && diff /etc/hosts hosts.new`",
        solution: "cp /etc/hosts hosts.new && echo '192.168.1.50 web01' >> hosts.new && diff /etc/hosts hosts.new",
        check: (r, sh) => {
          const a = rd(sh, "/etc/hosts"), b = rd(sh, "hosts.new");
          if (!a || b == null || b.indexOf(a) !== 0) return false;
          const extra = lines(b.slice(a.length));
          return extra.length === 1 && /^192\.168\.1\.50\s+web01\b/.test(extra[0]) && /^> 192\.168\.1\.50\s+web01/m.test(out(r));
        },
      },
      {
        id: "inet", title: "My IPv4 addresses",
        goal: "Print the IPv4 address lines (`inet`, not `inet6`) from `samples/ip-addr.txt`.",
        hint: "`grep 'inet ' samples/ip-addr.txt` (the space after `inet` leaves out `inet6`)",
        solution: "grep 'inet ' samples/ip-addr.txt",
        check: (r, sh) => isLines(r, grepF(sh, SAMPLES + "ip-addr.txt", /\binet\s/)),
      },
      {
        id: "port22", title: "Who listens on port 22?",
        goal: "Print the lines of `samples/ss-tulpn.txt` for port 22 only. Careful: plain `22` also matches `pid=1022`.",
        hint: "`grep ':22 ' samples/ss-tulpn.txt`",
        solution: "grep ':22 ' samples/ss-tulpn.txt",
        check: (r, sh) => isLines(r, grepF(sh, SAMPLES + "ss-tulpn.txt", /:22\s/)),
      },
      {
        id: "method", title: "Static or DHCP?",
        goal: "Print the `method=` lines of `samples/ens18.nmconnection`. `manual` means a fixed address, `auto` means DHCP.",
        hint: "`grep method samples/ens18.nmconnection`",
        solution: "grep method samples/ens18.nmconnection",
        check: (r, sh) => isLines(r, grepF(sh, SAMPLES + "ens18.nmconnection", /^method=/)),
      },
    ]);

  /* =============================================================== 9 */
  const AU = (t, id) => "type=" + t + " msg=audit(1765872" + id + ".211:4" + id + "): ";
  const AUDIT = [
    AU("USER_AVC", "101") + "pid=1 uid=0 auid=4294967295 ses=4294967295 subj=system_u:system_r:init_t:s0 msg='avc:  received policyload notice (seqno=2)  exe=\"/usr/lib/systemd/systemd\"'",
    AU("AVC", "121") + "avc:  denied  { read } for  pid=2210 comm=\"httpd\" name=\"index.html\" dev=\"dm-0\" ino=1352 scontext=system_u:system_r:httpd_t:s0 tcontext=unconfined_u:object_r:user_home_t:s0 tclass=file permissive=0",
    AU("SYSCALL", "121") + "arch=c000003e syscall=257 success=no exit=-13 pid=2210 comm=\"httpd\" exe=\"/usr/sbin/httpd\" subj=system_u:system_r:httpd_t:s0",
    AU("AVC", "135") + "avc:  denied  { getattr } for  pid=2211 comm=\"httpd\" path=\"/var/www/html/about.html\" dev=\"dm-0\" ino=1360 scontext=system_u:system_r:httpd_t:s0 tcontext=unconfined_u:object_r:user_home_t:s0 tclass=file permissive=0",
    AU("SYSCALL", "135") + "arch=c000003e syscall=262 success=no exit=-13 pid=2211 comm=\"httpd\" exe=\"/usr/sbin/httpd\" subj=system_u:system_r:httpd_t:s0",
    AU("AVC", "160") + "avc:  denied  { name_connect } for  pid=2215 comm=\"httpd\" dest=5432 scontext=system_u:system_r:httpd_t:s0 tcontext=system_u:object_r:postgresql_port_t:s0 tclass=tcp_socket permissive=0",
    AU("AVC", "188") + "avc:  denied  { write } for  pid=3104 comm=\"rsync\" name=\"backup\" dev=\"dm-2\" ino=88 scontext=system_u:system_r:rsync_t:s0 tcontext=system_u:object_r:var_log_t:s0 tclass=dir permissive=0",
    AU("SERVICE_START", "190") + "pid=1 uid=0 auid=4294967295 ses=4294967295 subj=system_u:system_r:init_t:s0 msg='unit=httpd comm=\"systemd\" exe=\"/usr/lib/systemd/systemd\" res=success'",
  ].join("\n") + "\n";
  const SECONF = [
    "# This file controls the state of SELinux on the system.",
    "# SELINUX= can take one of these three values:",
    "#     enforcing - SELinux security policy is enforced.",
    "#     permissive - SELinux prints warnings instead of enforcing.",
    "#     disabled - No SELinux policy is loaded.",
    "SELINUX=enforcing",
    "# SELINUXTYPE= can take one of these three values:",
    "#     targeted - Targeted processes are protected,",
    "#     minimum - Modification of targeted policy. Only selected processes are protected.",
    "#     mls - Multi Level Security protection.",
    "SELINUXTYPE=targeted",
  ].join("\n") + "\n";
  const AUL = SAMPLES + "audit.log";
  const denied = (sh) => grepF(sh, AUL, /denied/);
  const field = (l, k) => { const m = new RegExp("\\b" + k + "=\"?([^\"\\s]+)").exec(l); return m ? m[1] : null; };
  add(9,
    "No SELinux in this sandbox, but its evidence is text. Read the boot-time mode from a config file and hunt AVC " +
    "denials in an audit log: which programs were blocked, and from what.",
    "SAMPLES in ~/samples: selinux-config (a copy of /etc/selinux/config) and audit.log (from /var/log/audit/audit.log on a Fedora web server). On Fedora try `getenforce`, `ls -Z` and `sudo ausearch -m AVC -ts today`.",
    { [SAMPLES + "selinux-config"]: SECONF, [AUL]: AUDIT },
    [
      {
        id: "mode", title: "The mode at boot",
        goal: "Print only the `SELINUX=` line of `samples/selinux-config`, not the comments and not `SELINUXTYPE=`.",
        hint: "`grep '^SELINUX=' samples/selinux-config`",
        solution: "grep '^SELINUX=' samples/selinux-config",
        check: (r, sh) => isLines(r, grepF(sh, SAMPLES + "selinux-config", /^SELINUX=/)),
      },
      {
        id: "denials", title: "The denials",
        goal: "Print every line of `samples/audit.log` where SELinux `denied` something.",
        hint: "`grep denied samples/audit.log`",
        solution: "grep denied samples/audit.log",
        check: (r, sh) => isLines(r, denied(sh)),
      },
      {
        id: "count", title: "How many?",
        goal: "Count the denials in `samples/audit.log`.",
        hint: "`grep -c denied samples/audit.log`",
        solution: "grep -c denied samples/audit.log",
        check: (r, sh) => { const n = denied(sh).length; return n > 0 && lines(out(r)).length === 1 && out(r).trim() === String(n); },
      },
      {
        id: "comm", title: "Which programs?",
        goal: "Count the denials per program: the `comm=\"...\"` part of each denied line.",
        hint: "`grep denied samples/audit.log | grep -o 'comm=\"[^\"]*\"' | sort | uniq -c`",
        solution: "grep denied samples/audit.log | grep -o 'comm=\"[^\"]*\"' | sort | uniq -c",
        check: (r, sh) => {
          const want = {};
          denied(sh).forEach((l) => { const c = field(l, "comm"); if (c) want[c] = (want[c] || 0) + 1; });
          return sameCounts(counts(out(r), (s) => s.replace(/^comm=/, "").replace(/"/g, "")), want);
        },
      },
      {
        id: "tcontext", title: "Blocked from what?",
        goal: "Print each different target label (`tcontext=...`) in the denied lines, once. A file labelled `user_home_t` " +
          "under /var/www is the classic mislabel that `restorecon` fixes.",
        hint: "`grep denied samples/audit.log | grep -o 'tcontext=[^ ]*' | sort -u`",
        solution: "grep denied samples/audit.log | grep -o 'tcontext=[^ ]*' | sort -u",
        check: (r, sh) => {
          const want = Array.from(new Set(denied(sh).map((l) => field(l, "tcontext")).filter(Boolean)));
          return sameSet(lines(out(r)).map((l) => l.trim().replace(/^tcontext=/, "")), want);
        },
      },
    ]);

  /* =============================================================== 10 */
  const HUMAN = { "": 1, K: 1024, M: 1048576, G: 1073741824, T: 1099511627776 };
  const bytes = (s) => { const m = /^([\d.,]+)([KMGT]?)$/.exec(s); return m ? parseFloat(m[1].replace(",", ".")) * HUMAN[m[2]] : NaN; };
  const fstabRows = (sh) => lines(rd(sh, "/etc/fstab")).filter((l) => !/^\s*(#|$)/.test(l));
  add(10,
    "Survey the storage: how full `/` is in bytes and in inodes, where the space went, what `/etc/fstab` mounts, " +
    "and a new fstab line written to a copy and checked with `diff` before it goes anywhere near the real file.",
    "Disks here are simulated and you are not root, so lsblk, mount, mkfs and LVM are for your Fedora machine (on a spare disk!). df, du and /etc/fstab are real here.",
    {},
    [
      {
        id: "dfh", title: "Space on /",
        goal: "Show the size, used and available space of the root filesystem `/`, in human units.",
        hint: "`df -h /`",
        solution: "df -h /",
        check: (r) => ran(r, "df") && lines(out(r)).length === 2 && /Use%/.test(out(r)) && /\d[KMGT]\s.*\s\/$/m.test(out(r)),
      },
      {
        id: "dfi", title: "Inodes",
        goal: "A disk can also run out of inodes (one per file). Show the inode use of `/`.",
        hint: "`df -i /`",
        solution: "df -i /",
        check: (r) => ran(r, "df") && lines(out(r)).length === 2 && /Inodes\s+IUsed/.test(out(r)) && /\s\/$/m.test(out(r)),
      },
      {
        id: "du", title: "Where did the space go?",
        goal: "Show the size of each item in your home folder in human units, sorted with the biggest last.",
        hint: "`du -sh ~/* | sort -h` (`sort -h` understands `4.0K`, `148K`, `2M`)",
        solution: "du -sh ~/* | sort -h",
        check: (r, sh) => {
          let n = 0;
          try { n = sh.fs.readdir(HOME).filter((x) => x[0] !== ".").length; } catch (e) { return false; }
          const v = lines(out(r)).map((l) => bytes(l.split(/\s+/)[0]));
          return v.length === n && n > 2 && v.every((x, i) => !isNaN(x) && (i === 0 || x >= v[i - 1])) && v[0] < v[n - 1];
        },
      },
      {
        id: "fstab", title: "What gets mounted",
        goal: "From `/etc/fstab`, skip the comment lines and print the first three fields of each row: device, mount point, filesystem type.",
        hint: "`grep -v '^#' /etc/fstab | awk '{print $1, $2, $3}'`",
        solution: "grep -v '^#' /etc/fstab | awk '{print $1, $2, $3}'",
        check: (r, sh) => isLines(r, fstabRows(sh).map((l) => l.trim().split(/\s+/).slice(0, 3).join(" "))),
      },
      {
        id: "newline", title: "A new mount, on paper",
        goal: "Copy `/etc/fstab` to `fstab.new` and append a line that mounts `UUID=1b2c3d4e` on `/mnt/data` as `xfs` with `defaults 0 0`.",
        hint: "`cp /etc/fstab fstab.new && echo 'UUID=1b2c3d4e /mnt/data xfs defaults 0 0' >> fstab.new`",
        solution: "cp /etc/fstab fstab.new && echo 'UUID=1b2c3d4e /mnt/data xfs defaults 0 0' >> fstab.new",
        check: (r, sh) => {
          const a = rd(sh, "/etc/fstab"), b = rd(sh, "fstab.new");
          if (!a || b == null || b.indexOf(a) !== 0) return false;
          const extra = lines(b.slice(a.length));
          const f = extra.length === 1 ? extra[0].trim().split(/\s+/) : [];
          return f.length === 6 && /^UUID=\S+$/.test(f[0]) && f[1] === "/mnt/data" && f[2] === "xfs";
        },
      },
      {
        id: "diff", title: "Check before you copy",
        goal: "Compare `/etc/fstab` with `fstab.new` so you see exactly the one line you added.",
        hint: "`diff /etc/fstab fstab.new` (no fstab.new after a reload? make it again first)",
        solution: "diff /etc/fstab fstab.new",
        check: (r) => ran(r, "diff") && lines(out(r)).filter((l) => /^[<>] /.test(l)).length === 1 && /^> \S+\s+\/mnt\/data\s+xfs/m.test(out(r)),
      },
    ]);

  /* =============================================================== 11 */
  const STAMP = "bin/stamp.sh";
  add(11,
    "Automate a tiny job: write a script, make it runnable, run it, then write the schedule for it both ways: " +
    "a cron line and a systemd service plus timer.",
    "There is no cron or systemd here, so you write the files and run the script by hand. On Fedora: `crontab mycron.txt` installs your cron line, and the .service and .timer go in /etc/systemd/system/.",
    {},
    [
      {
        id: "script", title: "Write the job",
        goal: "Create `~/bin/stamp.sh`: a script that starts with `#!/bin/sh` and appends the output of `date` to `~/stamp.log`.",
        hint: "`mkdir -p ~/bin && printf '#!/bin/sh\\ndate >> ~/stamp.log\\n' > ~/bin/stamp.sh`",
        solution: "mkdir -p ~/bin && printf '#!/bin/sh\\ndate >> ~/stamp.log\\n' > ~/bin/stamp.sh",
        check: (r, sh) => { const f = rd(sh, STAMP); return f != null && /^#!\s*\/\S*sh\b/.test(f) && /\bdate\b/.test(f) && /stamp\.log/.test(f); },
      },
      {
        id: "run", title: "Make it runnable, run it",
        goal: "Give `~/bin/stamp.sh` execute permission and run it, so `~/stamp.log` gets its first line.",
        hint: "`chmod +x ~/bin/stamp.sh && ~/bin/stamp.sh` then `cat ~/stamp.log`",
        solution: "chmod +x ~/bin/stamp.sh && ~/bin/stamp.sh",
        check: (r, sh) => { const s = st(sh, STAMP); return !!s && (s.mode & 0o100) !== 0 && lines(rd(sh, "stamp.log")).length >= 1; },
      },
      {
        id: "again", title: "It appends",
        goal: "Run the script once more and count the lines of `~/stamp.log`: it should say 2, because `>>` appends.",
        hint: "`~/bin/stamp.sh && wc -l ~/stamp.log`",
        solution: "~/bin/stamp.sh && wc -l ~/stamp.log",
        check: (r, sh) => { const n = lines(rd(sh, "stamp.log")).length; return n >= 2 && ran(r, "wc") && parseInt(out(r), 10) === n; },
      },
      {
        id: "cron", title: "A cron line",
        goal: "Write the cron line that runs `/home/learner/bin/stamp.sh` every day at 02:30 into `mycron.txt`. " +
          "The five time fields are: minute, hour, day of month, month, day of week.",
        hint: "`echo '30 2 * * * /home/learner/bin/stamp.sh' > mycron.txt` (single quotes keep the `*` away from the shell)",
        solution: "echo '30 2 * * * /home/learner/bin/stamp.sh' > mycron.txt",
        check: (r, sh) => lines(rd(sh, "mycron.txt")).some((l) => {
          const f = l.trim().split(/\s+/);
          return f.length >= 6 && +f[0] === 30 && /^\d+$/.test(f[1]) && +f[1] === 2 && f.slice(2, 5).join(" ") === "* * *" && /(^|\/)stamp\.sh$/.test(f[5]);
        }),
      },
      {
        id: "service", title: "The service unit",
        goal: "Write `stamp.service`: a `[Service]` section with `Type=oneshot` and `ExecStart=/home/learner/bin/stamp.sh`.",
        hint: "`printf '[Service]\\nType=oneshot\\nExecStart=/home/learner/bin/stamp.sh\\n' > stamp.service`",
        solution: "printf '[Service]\\nType=oneshot\\nExecStart=/home/learner/bin/stamp.sh\\n' > stamp.service",
        check: (r, sh) => {
          const s = sections(rd(sh, "stamp.service")).Service || [];
          return s.indexOf("Type=oneshot") >= 0 && s.some((l) => /^ExecStart=\/\S*stamp\.sh$/.test(l));
        },
      },
      {
        id: "timer", title: "The timer unit",
        goal: "Write `stamp.timer`: `[Timer]` with `OnCalendar=*-*-* 02:30:00`, and `[Install]` with `WantedBy=timers.target`.",
        hint: "`printf '[Timer]\\nOnCalendar=*-*-* 02:30:00\\n\\n[Install]\\nWantedBy=timers.target\\n' > stamp.timer`",
        solution: "printf '[Timer]\\nOnCalendar=*-*-* 02:30:00\\n\\n[Install]\\nWantedBy=timers.target\\n' > stamp.timer",
        check: (r, sh) => {
          const s = sections(rd(sh, "stamp.timer"));
          return (s.Timer || []).some((l) => /^OnCalendar=(\*-\*-\* )?0?2:30(:00)?$/.test(l)) && (s.Install || []).indexOf("WantedBy=timers.target") >= 0;
        },
      },
    ]);
})();
