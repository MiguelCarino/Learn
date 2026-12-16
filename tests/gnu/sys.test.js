/* Unit tests for js/gnu/cmd-sys.js: date, expr, test, env, id, who,
   stty, timeout, nice, nohup, ps, kill, which, GNU time and friends.
   Run: scratchpad/jsnode /w/tests/gnu/sys.test.js */
"use strict";
const { GNUSH, shell, test, eq, ok, has, done } = require("./load.js");

const R = (line, opts) => shell(Object.assign({ interactive: false, env: { TZ: "UTC", LC_ALL: "C.UTF-8" } }, opts || {})).run(line);
const out = (line, opts) => R(line, opts).stdout;
const err = (line, opts) => R(line, opts).stderr;
const st = (line, opts) => R(line, opts).status;

const GROUP = ["test", "[", "expr", "stty", "printenv", "tty", "id", "logname", "whoami", "groups", "users", "who", "pinky", "date",
  "arch", "nproc", "uname", "hostname", "hostid", "uptime", "chcon", "runcon", "chroot", "env", "nice", "nohup", "stdbuf", "timeout",
  "sleep", "true", "false", "which", "time", "watch", "kill", "ps", "free"];

test("every command is registered with pkg, summary, usage and flags", () => {
  for (const n of GROUP) {
    const d = GNUSH.programs[n];
    ok(d, n + " is registered");
    ok(d.pkg && d.summary && d.usage && d.flags, n + " has pkg/summary/usage/flags");
    ok(GNUSH.manPage(n).indexOf("NAME") >= 0, n + " has a man page");
  }
});
test("every command answers --help and --version cleanly", () => {
  for (const n of GROUP) {
    const path = "/usr/bin/" + n;
    const line = n === "[" ? "/usr/bin/[ --help" : n === "test" ? "/usr/bin/[ --help" : path + " --help";
    const r = R(line);
    ok(!/sandbox (internal )?error/.test(r.stderr), n + " --help: " + r.stderr);
    ok(r.stdout.length > 20 || (n === "which" && r.stdout), n + " --help prints help");
    if (n === "false") eq(r.status, 1, "false --help exits 1");
    else eq(r.status, 0, n + " --help status");
    const v = R(n === "test" || n === "[" ? "/usr/bin/[ --version" : path + " --version");
    ok(v.stdout.length > 5 && !/error/.test(v.stderr), n + " --version");
  }
  eq(out("/usr/bin/test --help"), "", "test --help is silent (POSIX)");
});
test("explain and completion see the flag dictionaries", () => {
  const ex = GNUSH.explain("date -u +%F");
  ok(ex.some((t) => t.kind === "flag" && /UTC/.test(t.note || "")), "date -u explained");
  const sh = shell();
  const c = sh.complete("timeout --pre");
  ok(c.candidates.indexOf("--preserve-status") >= 0, "completes --preserve-status");
});

/* ---------------- date ---------------- */
test("date: default output and formats", () => {
  eq(out("date"), "Wed Dec 16 09:00:00 UTC 2026\n");
  eq(out("date +%F_%T"), "2026-12-16_09:00:00\n");
  eq(out("date -u -d @1700000000"), "Tue Nov 14 22:13:20 UTC 2023\n");
  eq(out("date -d @0 '+%Y %j %a %A %b %B %Z %z %u %V %s %N'"), "1970 001 Thu Thursday Jan January UTC +0000 4 01 0 000000000\n");
  eq(out("date -d '2024-02-29 13:05:09' '+%I %l %k %p %P %r %R %D %x %X %c %C %y'"), "01  1 13 PM pm 01:05:09 PM 13:05 02/29/24 02/29/24 13:05:09 Thu Feb 29 13:05:09 2024 20 24\n");
  eq(out("date -d 2021-01-03 '+%G-W%V-%u %U %W'"), "2020-W53-7 01 00\n");
  eq(out("date -d '2026-03-01 07:08:09' '+[%-d] [%_d] [%^a] [%#a] [%#Z] [%10A] [%3N]'"), "[1] [ 1] [SUN] [SUN] [utc] [    Sunday] [000]\n");
  eq(out("date -d @0 '+%:z %::z %%|%Q'"), "+00:00 +00:00:00 %|%Q\n");
  eq(out("date -d '@1700000000.5' +%s.%N"), "1700000000.500000000\n");
});
test("date: relative and absolute -d strings", () => {
  eq(out("date -d tomorrow +%F"), "2026-12-17\n");
  eq(out("date -d yesterday +%F"), "2026-12-15\n");
  eq(out("date -d '2 days ago' '+%F %T'"), "2026-12-14 09:00:00\n");
  eq(out("date -d 'next friday' '+%F %T'"), "2026-12-18 00:00:00\n");
  eq(out("date -d 'last wednesday' +%F"), "2026-12-09\n");
  eq(out("date -d wednesday +%F"), "2026-12-16\n");
  eq(out("date -d 'next wednesday' +%F"), "2026-12-23\n");
  eq(out("date -d '1 week' +%F"), "2026-12-23\n");
  eq(out("date -d '' '+%F %T'"), "2026-12-16 00:00:00\n");
  eq(out("date -d '2026-01-31 +1 month' +%F"), "2026-03-03\n");
  eq(out("date -d 'Dec 25 2026' +%F"), "2026-12-25\n");
  eq(out("date -d '25 Dec 2026' +%F"), "2026-12-25\n");
  eq(out("date -d '12/25/2026' +%F"), "2026-12-25\n");
  eq(out("date -d 20261225 +%F"), "2026-12-25\n");
  eq(out("date -d '2026-12-25T10:30:00Z' '+%F %T'"), "2026-12-25 10:30:00\n");
  eq(out("date -d '2026-12-25 10:30 +0530' '+%F %T'"), "2026-12-25 05:00:00\n");
  eq(out("date -d '2026-12-25 5pm' +%T"), "17:00:00\n");
  eq(out("date -d '2026-12-16 10:00 +1 hour' +%T"), "10:00:00\n", "GNU reads +1 as a zone, then 'hour'");
});
test("date: options and errors", () => {
  eq(out("date -d 2026-12-16 -I"), "2026-12-16\n");
  eq(out("date -d '2026-12-16 09:10:11' -Iseconds"), "2026-12-16T09:10:11+00:00\n");
  eq(out("date -d '2026-12-16 09:10:11' -R"), "Wed, 16 Dec 2026 09:10:11 +0000\n");
  eq(out("date -d '2026-12-16 09:10:11' --rfc-3339=ns"), "2026-12-16 09:10:11.000000000+00:00\n");
  eq(err("date -d foo"), "date: invalid date \u2018foo\u2019\n");
  eq(st("date -d 2026-02-30"), 1);
  eq(err("date -r nope"), "date: nope: No such file or directory\n");
  has(err("date 1 2"), "date: extra operand \u20182\u2019");
  const r = R("date 010100002020");
  eq(r.stdout, "Wed Jan  1 00:00:00 UTC 2020\n");
  eq(r.stderr, "date: cannot set date: Operation not permitted\n");
  eq(r.status, 1);
  eq(out("date --resolution"), "0.000000001\n");
  eq(out("printf '2026-01-01\\nbad\\n' > d.txt; date -f d.txt +%F; echo $?"), "2026-01-01\n1\n");
});
test("date: time zones", () => {
  eq(out("TZ=America/New_York date -d '2026-07-01 12:00 UTC' '+%T %Z %z'"), "08:00:00 EDT -0400\n");
  eq(out("TZ=America/New_York date -d '2026-01-15 12:00' '+%T %Z %s'"), "12:00:00 EST 1768496400\n");
  eq(out("TZ=Europe/Paris date -d @1700000000"), "Tue Nov 14 23:13:20 CET 2023\n");
  eq(out("TZ=Asia/Kolkata date -d @0 '+%T %z %:::z'"), "05:30:00 +0530 +05:30\n");
  eq(out("TZ=EST5 date -d @0"), "Wed Dec 31 19:00:00 EST 1969\n");
});

/* ---------------- expr ---------------- */
test("expr arithmetic, comparisons and strings", () => {
  eq(out("expr 1 + 2 \\* 3"), "7\n");
  eq(out("expr \\( 1 + 2 \\) \\* 3"), "9\n");
  eq(out("expr -7 / 2; expr -7 % 3"), "-3\n-1\n");
  eq(out("expr 99999999999999999999 + 1"), "100000000000000000000\n");
  eq(out("expr 10 \\< 9; expr a \\< b"), "0\n1\n");
  eq(out("expr 0 \\| 5; expr 3 \\& 0"), "5\n0\n");
  eq(out("expr length 'hello world'; expr substr hello 2 3; expr index hello l"), "11\nell\n3\n");
  eq(out("expr abc123 : '[a-z]*'; expr match abc123 'abc\\([0-9]*\\)'"), "3\n123\n");
  eq(out("expr + match"), "match\n");
});
test("expr exit statuses and errors", () => {
  eq(st("expr 1 = 1"), 0);
  eq(st("expr 1 = 2"), 1);
  eq(st("expr 00"), 1);
  eq(R("expr a + 1").stderr, "expr: non-integer argument\n");
  eq(st("expr a + 1"), 2);
  eq(R("expr 4 / 0").stderr, "expr: division by zero\n");
  eq(R("expr 1 +").stderr, "expr: syntax error: missing argument after \u2018+\u2019\n");
  eq(R("expr 1 2").stderr, "expr: syntax error: unexpected argument \u20182\u2019\n");
  eq(R("expr").stderr, "expr: missing operand\nTry 'expr --help' for more information.\n");
  eq(R("expr 5 : '\\('").stderr, "expr: Unmatched ( or \\(\n");
});

/* ---------------- test / [ ---------------- */
test("coreutils test and [", () => {
  eq(st("/usr/bin/test -f notes.txt"), 0);
  eq(st("/usr/bin/test -d notes.txt"), 1);
  eq(st("/usr/bin/test -k /tmp"), 0);
  eq(st("/usr/bin/test -c /dev/null"), 0);
  eq(st("/usr/bin/test ! a = b"), 0);
  eq(st("/usr/bin/test \\( a = a \\) -a \\( 1 -gt 2 \\)"), 1);
  eq(st("/usr/bin/test -l abc -eq 3"), 0);
  eq(st("/usr/bin/test"), 1);
  eq(R("/usr/bin/test x -eq 1").stderr, "test: invalid integer \u2018x\u2019\n");
  eq(R("/usr/bin/test a b c d").stderr, "test: extra argument \u2018b\u2019\n");
  eq(R("/usr/bin/test -q x").stderr, "test: \u2018-q\u2019: unary operator expected\n");
  eq(st("/usr/bin/[ 1 -lt 2 ]"), 0);
  eq(R("/usr/bin/[ 1 -lt 2").stderr, "[: missing \u2018]\u2019\n");
  eq(st("/usr/bin/[ 1 -lt 2"), 2);
  eq(out("test 1 -eq 1 && echo builtin"), "builtin\n", "bash's builtin still runs first");
});

/* ---------------- env, printenv ---------------- */
test("env and printenv", () => {
  eq(out("env -i A=1 B=2 env"), "A=1\nB=2\n");
  eq(out("env -i PATH=/usr/bin printenv"), "PATH=/usr/bin\n");
  eq(out("env A=1 printenv A"), "1\n");
  eq(out("env -C /tmp pwd"), "/tmp\n");
  eq(R("env nope").stderr, "env: \u2018nope\u2019: No such file or directory\n");
  eq(st("env nope"), 127);
  eq(out("env -u HOME printenv HOME; echo $?"), "1\n");
  eq(out("env -S'printenv HOME USER'"), "/home/learner\nlearner\n");
  has(out("printenv"), "HOME=/home/learner\n");
  ok(/_=\/usr\/bin\/printenv\n$/.test(out("printenv")), "bash passes _=path");
  eq(out("printenv HOME NOPE; echo $?"), "/home/learner\n1\n");
  eq(out("env cd /tmp; echo $?"), "127\n", "env runs programs, not builtins");
});

/* ---------------- users and terminals ---------------- */
test("id, whoami, groups, logname", () => {
  eq(out("id"), "uid=1000(learner) gid=1000(learner) groups=1000(learner),10(wheel)\n");
  eq(out("id -u; id -gn; id -Gn"), "1000\nlearner\nlearner wheel\n");
  eq(out("id root"), "uid=0(root) gid=0(root) groups=0(root)\n");
  eq(R("id nope").stderr, "id: \u2018nope\u2019: no such user\n");
  eq(R("id -Z").stderr, "id: --context (-Z) works only on an SELinux-enabled kernel\n");
  eq(R("id -n").stderr, "id: printing only names or real IDs requires -u, -g, or -G\n");
  eq(out("whoami; logname; groups; groups root"), "learner\nlearner\nlearner wheel\nroot : root\n");
});
test("who, users, pinky, tty", () => {
  eq(out("who"), "learner  pts/0        2026-12-13 04:59\n");
  eq(out("who -b"), "         system boot  2026-12-13 04:59\n");
  eq(out("who -q"), "learner\n# users=1\n");
  eq(out("users"), "learner\n");
  eq(out("pinky -l learner"), "Login name: learner                     In real life:  Learner\nDirectory: /home/learner                Shell:  /bin/bash\n\n");
  eq(out("tty"), "/dev/pts/0\n");
  eq(out("tty < /dev/null; echo $?"), "not a tty\n1\n");
  eq(out("echo | tty"), "not a tty\n");
});
test("stty", () => {
  const sh = shell();
  eq(sh.run("stty").stdout, "speed 38400 baud; line = 0;\n-brkint -imaxbel iutf8\n");
  eq(sh.run("stty size").stdout, "24 80\n");
  eq(sh.run("stty -echo; stty").stdout, "speed 38400 baud; line = 0;\n-brkint -imaxbel iutf8\n-echo\n");
  eq(sh.run("stty echo intr ^X; stty").stdout, "speed 38400 baud; line = 0;\nintr = ^X;\n-brkint -imaxbel iutf8\n");
  has(sh.run("stty -a").stdout, "intr = ^X; quit = ^\\;");
  eq(R("stty < /dev/null").stderr, "stty: 'standard input': Inappropriate ioctl for device\n");
  eq(R("stty bogus").stderr, "stty: invalid argument \u2018bogus\u2019\nTry 'stty --help' for more information.\n");
});

/* ---------------- system information ---------------- */
test("uname, arch, nproc, hostid, hostname, uptime, free", () => {
  const v = out("cat /proc/version 2>/dev/null || echo");
  eq(out("uname"), "Linux\n");
  const a = out("uname -a");
  ok(/^Linux gnu 6\.12\.0 #1 .* x86_64 GNU\/Linux\n$/.test(a), a);
  if (v.trim()) ok(v.indexOf(out("uname -v").trim()) >= 0, "uname -v matches /proc/version");
  eq(out("uname -p; uname -i; arch"), "unknown\nunknown\nx86_64\n");
  eq(out("nproc; nproc --ignore=1; OMP_NUM_THREADS=2 nproc"), "4\n3\n2\n");
  eq(out("hostid; hostname"), "007f0101\ngnu\n");
  eq(out("uptime"), " 09:00:00 up 3 days,  4:00,  1 user,  load average: 0.42, 0.37, 0.31\n");
  eq(out("uptime -p; uptime -s"), "up 3 days, 4 hours\n2026-12-13 04:59:48\n");
  eq(out("free"), "               total        used        free      shared  buff/cache   available\n" +
    "Mem:        8048576     2213260     3120484      102344     2714832     5967300\nSwap:       8388604           0     8388604\n");
  has(out("free -h"), "Mem:          7.7Gi");
});

/* ---------------- time, sleep, timeout ---------------- */
test("sleep moves the virtual clock; timeout stops it", () => {
  eq(out("sleep 2; echo $SECONDS"), "2\n");
  eq(out("sleep 1m 30s; date +%T"), "09:01:30\n");
  eq(out("timeout 1 sleep 5; echo $?; date +%T"), "124\n09:00:01\n");
  eq(out("timeout 5 sleep 1; echo $?"), "0\n");
  eq(out("timeout --preserve-status 1 sleep 5; echo $?"), "143\n");
  eq(R("timeout -v 1 sleep 5").stderr, "timeout: sending signal TERM to command \u2018sleep\u2019\n");
  eq(out("timeout 1 sh -c 'echo before; sleep 5; echo after'; echo $?"), "before\n124\n");
  eq(out("timeout 2 sleep 1; timeout 2 sleep 1; echo $?"), "0\n", "each timeout has its own deadline");
  if (GNUSH.programs.yes) eq(out("timeout 1 yes > /dev/null; echo $?"), "124\n", "a command writing forever times out");
  eq(R("timeout x sleep 1").status, 125);
  eq(R("timeout 1 nope").status, 127);
  eq(R("sleep x").stderr, "sleep: invalid time interval \u2018x\u2019\nTry 'sleep --help' for more information.\n");
});
test("GNU time and the bash keyword", () => {
  eq(R("/usr/bin/time -p sleep 1").stderr, "real 1.00\nuser 0.00\nsys 0.00\n");
  eq(R("/usr/bin/time -f '%e %C %x' sleep 0.5").stderr, "0.50 sleep 0.5 0\n");
  eq(R("/usr/bin/time -f %x false").stderr, "Command exited with non-zero status 1\n1\n");
  eq(R("/usr/bin/time -f %x nope").stderr, "/usr/bin/time: cannot run nope: No such file or directory\nCommand exited with non-zero status 127\n127\n");
  eq(out("/usr/bin/time -o t.txt -f '%C' echo hi; cat t.txt"), "hi\necho hi\n");
  has(R("time sleep 1").stderr, "real\t0m1.");
});

/* ---------------- nice, nohup, stdbuf, chroot, SELinux ---------------- */
test("nice, nohup, stdbuf", () => {
  eq(out("nice; nice -n 5 nice; nice -7 nice; nice nice"), "0\n5\n7\n10\n");
  eq(R("nice -n -5 nice").stderr, "nice: cannot set niceness: Permission denied\n");
  const sh = shell();
  const r = sh.run("nohup echo hi");
  eq(r.stderr, "nohup: ignoring input and appending output to 'nohup.out'\n");
  eq(sh.run("cat nohup.out").stdout, "hi\n");
  eq(sh.fs.stat("nohup.out").mode & 0o777, 0o600);
  eq(out("nohup echo x < /dev/null > o.txt 2>/dev/null; cat o.txt"), "x\n");
  eq(out("stdbuf -oL echo hi"), "hi\n");
  eq(R("stdbuf true").status, 125);
});
test("chroot, chcon, runcon behave like a system without SELinux", () => {
  eq(R("chroot /tmp").stderr, "chroot: cannot change root directory to '/tmp': Operation not permitted\n");
  eq(R("chroot /tmp").status, 125);
  eq(R("chcon -t foo notes.txt").stderr, "chcon: can't apply partial context to unlabeled file 'notes.txt'\n");
  eq(R("runcon -t foo true").stderr, "runcon: runcon may be used only on a SELinux kernel\n");
});

/* ---------------- processes ---------------- */
test("ps and kill", () => {
  const p = out("ps");
  ok(/^    PID TTY          TIME CMD\n   4242 pts\/0    00:00:00 bash\n +\d+ pts\/0    00:00:00 ps\n$/.test(p), p);
  has(out("ps -ef"), "UID          PID    PPID  C STIME TTY          TIME CMD\nroot           1       0  0 Dec13 ?        00:00:04 /usr/lib/systemd/systemd");
  has(out("ps aux"), "USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\n");
  eq(out("ps -p 1 -o comm="), "systemd\n");
  eq(out("ps -p 99999 >/dev/null; echo $?"), "1\n");
  eq(out("/usr/bin/kill -l 9; /usr/bin/kill -l KILL"), "KILL\nKILL\n");
  eq(R("/usr/bin/kill 1").stderr, "kill: sending signal to 1 failed: Operation not permitted\n");
  eq(R("/usr/bin/kill 99999").stderr, "kill: sending signal to 99999 failed: No such process\n");
  eq(R("/usr/bin/kill abc").stderr, "kill: cannot find process \"abc\"\n");
  eq(st("/usr/bin/kill 4242"), 0);
  eq(st("/usr/bin/kill 4242 1"), 64);
});
test("which and watch", () => {
  eq(out("which ls"), "/usr/bin/ls\n");
  eq(out("which ls nope foo 2>/dev/null; echo $?"), "/usr/bin/ls\n2\n");
  eq(R("which nope").stderr, "which: no nope in (/home/learner/.local/bin:/home/learner/bin:/usr/local/bin:/usr/bin)\n");
  const w = out("watch -n 5 echo hi");
  ok(/^Every 5\.0s: echo hi +gnu: Wed Dec 16 09:00:00 2026\n\nhi\n$/.test(w), w);
});

test("adversarial pass: fixes checked against real GNU", () => {
  // date: times past what a JavaScript Date holds
  const big = R("date -d @99999999999999999");
  eq(big.stdout, "\n"); eq(big.status, 1); eq(big.stderr, "date: time \u201899999999999999999\u2019 is out of range\n");
  // unknown TZ names: glibc keeps UTC and the leading letters
  eq(out("TZ=Nope/Zone date -d @0 +%Z%z"), "Nope+0000\n");
  eq(out("TZ=ab date -d @0 +%Z.%z"), ".+0000\n");
  // sleep suffixes are case-sensitive
  eq(st("sleep 1S"), 1); eq(st("sleep 1D"), 1); eq(st("sleep INF & true"), 0);
  // env -S: only ${VAR}; signal options accepted and checked
  eq(st("env -S'echo $HOME'"), 125);
  eq(out("env -S'echo ${HOME}x'"), "/home/learnerx\n");
  eq(st("env --block-signal --ignore-signal=INT,TERM --default-signal true"), 0);
  eq(st("env --ignore-signal=KILL true"), 125);
  ok(/'FOO': invalid signal/.test(err("env --ignore-signal=FOO true").replace(/[\u2018\u2019]/g, "'")));
  // printenv does not permute; which does
  eq(out("printenv HOME -0; echo $?"), "/home/learner\n1\n");
  eq(out("which ls -a"), "/usr/bin/ls\n");
  eq(R("/usr/bin/which nope").stderr.slice(0, 24), "/usr/bin/which: no nope ");
  // kill -l takes one argument
  eq(err("/usr/bin/kill -l 9 15"), "kill: too many arguments\n");
  // users/who FILE: no records, no error
  eq(R("users nope").stdout, ""); eq(st("who nope"), 0); eq(out("who -q nope"), "\n# users=0\n");
  // stty checks its settings before the device
  ok(/invalid argument/.test(err("stty foo </dev/null")));
  ok(/missing argument to/.test(err("stty rows </dev/null")));
  // GNU time outlives a SIGPIPE-killed command and reports it
  const t = R("/usr/bin/time -f %x yes | head -n 1");
  eq(t.stdout, "y\n"); eq(t.stderr, "Command terminated by signal 13\n0\n");
  // expr: POSIX longest match, and no exponential backtracking
  eq(out("expr abc : 'a\\|ab'"), "2\n");
  const t0 = Date.now();
  eq(out("expr aaaaaaaaaaaaaaaaaaaaaaaaaaaaab : '\\(a*\\)*c'"), "\n");
  ok(Date.now() - t0 < 2000, "expr (a*)*c is fast");
});

done("sys");
