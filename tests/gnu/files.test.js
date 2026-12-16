/* Unit tests for js/gnu/cmd-files.js (ls, cp, mv, rm, dd, stat, chmod, file...).
   Run: scratchpad/jsnode /w/tests/gnu/files.test.js
   The byte-for-byte comparison with real GNU tools is tests/gnu/cases/files.txt
   (tests/gnu/difftest.sh); these tests cover what that cannot: the sandbox
   terminal (a tty), the file system state after a command, and the helpers. */
"use strict";
const { GNUSH, run, shell, test, eq, ok, has, done } = require("./load.js");

const CMDS = ["ls", "dir", "vdir", "dircolors", "cp", "dd", "install", "mv", "rm", "shred", "link", "ln", "mkdir", "mkfifo", "mknod",
  "readlink", "rmdir", "unlink", "chown", "chgrp", "chmod", "touch", "df", "du", "stat", "basename", "dirname", "pathchk", "mktemp",
  "realpath", "pwd", "file"];
const piped = (line) => run(line + " | { while IFS= read -r l; do printf '%s\\n' \"$l\"; done; }");

/* ---------- registry, --help, --version, man ---------- */
test("every command is registered with pkg, summary, usage and flags", () => {
  for (const c of CMDS) {
    const d = GNUSH.programs[c];
    ok(d, c + " registered");
    ok(d.pkg && d.summary && d.usage && d.flags, c + " has pkg/summary/usage/flags");
    ok(typeof d.fn === "function", c + " has fn");
  }
});
test("every command runs cleanly with --help and --version", () => {
  for (const c of CMDS) {
    const h = run("/usr/bin/" + c + " --help");
    eq(h.status, 0, c + " --help status");
    has(h.stdout, "Usage: " + c, c + " --help");
    eq(h.stderr, "", c + " --help stderr");
    const v = run("/usr/bin/" + c + " --version");
    eq(v.status, 0, c + " --version status");
    ok(/^\S+ \(|^file-/.test(v.stdout), c + " --version text: " + v.stdout.split("\n")[0]);
  }
});
test("--version matches coreutils 9.11 as Fedora ships it", () => {
  eq(run("cp --version").stdout.split("\n")[0], "cp (GNU coreutils) 9.11");
  eq(run("dd --version").stdout.split("\n")[0], "dd (coreutils) 9.11");
  has(run("rm --version").stdout, "Written by Paul Rubin, David MacKenzie, Richard M. Stallman,\nand Jim Meyering.\n");
  eq(run("file --version").stdout, "file-5.48\nmagic file from /etc/magic:/usr/share/misc/magic\n");
});
test("man pages are built from the definitions", () => {
  const m = GNUSH.manPage("ls");
  has(m, "NAME\n       ls - list directory contents");
  has(m, "use a long listing format");
  has(GNUSH.manPage("chmod"), "[ugoa]");
});
test("explain and completion see the flags", () => {
  const ex = GNUSH.explain("ls -lh /tmp");
  const flag = ex.find((t) => t.text === "-lh" || t.text === "-l");
  ok(flag && /long listing/.test(flag.note || ""), "ls -l explained: " + JSON.stringify(ex));
  const sh = shell();
  const c = sh.complete("ls --group-dir");
  ok(c.candidates.indexOf("--group-directories-first") >= 0, "completion: " + JSON.stringify(c));
});
test("no command of this group is listed as missing", () => {
  for (const c of CMDS) ok(!GNUSH.knownButMissing.has(c), c);
});

/* ---------- ls ---------- */
test("ls on the terminal lays names out in columns with tabs", () => {
  const r = run("ls");
  eq(r.stdout, "access.log  fruit.txt  numbers.txt  photos    src\ndata\t    notes.txt  people.csv   poem.txt  words.txt\n");
});
test("ls in a pipe prints one name per line", () => {
  eq(piped("ls photos").stdout, "beach.jpg\ncat.jpg\nmountain.jpg\nparty.jpg\nsunset.jpg\n");
});
test("ls on the terminal quotes names that need it and aligns the others", () => {
  const r = run("touch 'my file' \"it's\"; ls");
  eq(r.stdout, " access.log   fruit.txt  'my file'    numbers.txt   photos     src\n data\t     \"it's\"\t  notes.txt   people.csv    poem.txt   words.txt\n");
  eq(piped("touch 'my file'; ls -1").stdout.indexOf("my file\n") >= 0, true);
});
test("ls -l: modes, links, owners, sizes, dates", () => {
  const r = run("ls -l photos");
  eq(r.stdout,
    "total 752\n" +
    "-rw-r--r-- 1 learner learner 184320 Jul 14 16:03 beach.jpg\n" +
    "-rw-r--r-- 1 learner learner  92160 Sep  2 09:31 cat.jpg\n" +
    "-rw-r--r-- 1 learner learner 307200 Aug 21 07:12 mountain.jpg\n" +
    "-rw-r--r-- 1 learner learner  51200 Nov 21 09:00 party.jpg\n" +
    "-rw-r--r-- 1 learner learner 131072 Nov 30  2025 sunset.jpg\n");
});
test("ls -l on an ext4-like disk: directories are 4096 bytes and count their links", () => {
  const line = run("ls -ld data").stdout;
  eq(line, "drwxr-xr-x 3 learner learner 4096 Dec 15 09:00 data\n");
});
test("ls -lh, -s, totals", () => {
  has(run("ls -lh data/big.log").stdout, " 116K Dec  1 09:00 data/big.log");
  eq(run("ls -sh photos/cat.jpg").stdout, "92K photos/cat.jpg\n");
  has(run("ls -l data").stdout, "total 136\n");
});
test("ls -l shows device numbers and symlink targets", () => {
  has(run("ls -l /dev/null").stdout, "crw-rw-rw- 1 root root 1, 3 ");
  has(run("ls -l /bin").stdout, "/bin -> usr/bin\n");
  has(run("ls -lF /bin").stdout, "/bin -> usr/bin/\n");
});
test("ls sorting: -t, -S, -r, -X, --group-directories-first", () => {
  eq(piped("ls -t photos").stdout.split("\n")[0], "party.jpg");
  eq(piped("ls -S photos").stdout.split("\n")[0], "mountain.jpg");
  eq(piped("ls -r photos").stdout.split("\n")[0], "sunset.jpg");
  eq(piped("ls --group-directories-first data").stdout.split("\n")[0], "archive");
});
test("ls -a, -A, -d, -F, -p, -R", () => {
  eq(piped("ls -a data/archive").stdout, ".\n..\n2025-q4.csv\nnotes-2025.txt\n");
  eq(piped("ls -A data/archive").stdout, "2025-q4.csv\nnotes-2025.txt\n");
  eq(piped("ls -d data").stdout, "data\n");
  eq(piped("ls -F data").stdout.split("\n")[1], "archive/");
  eq(piped("ls -R data").stdout.split("\n\n")[1], "data/archive:\n2025-q4.csv\nnotes-2025.txt\n");
});
test("ls errors: GNU messages and exit status 2", () => {
  const r = run("ls nope");
  eq(r.stderr, "ls: cannot access 'nope': No such file or directory\n");
  eq(r.status, 2);
  const z = run("ls -z");
  eq(z.stderr, "ls: invalid option -- 'z'\nTry 'ls --help' for more information.\n");
  eq(z.status, 2);
});
test("ls --color=always colours by type; --color=auto leaves colour to the terminal UI", () => {
  const r = run("ls --color=always -d data notes.txt /bin");
  has(r.stdout, "\x1b[0m\x1b[01;36m/bin\x1b[0m");
  has(r.stdout, "\x1b[01;34mdata\x1b[0m");
  ok(!/\x1b/.test(run("ls --color=auto").stdout), "no escapes for auto");
  ok(!/\x1b/.test(run("ls").stdout), "no escapes by default");
});
test("GNUSH.lsColor classifies names for the terminal UI", () => {
  const sh = shell();
  sh.run("touch x; chmod +x x; ln -s nowhere bad");
  eq(GNUSH.lsColor.classify(sh.fs, "/home/learner/data"), "di");
  eq(GNUSH.lsColor.classify(sh.fs, "/home/learner/x"), "ex");
  eq(GNUSH.lsColor.classify(sh.fs, "/home/learner/bad"), "or");
  eq(GNUSH.lsColor.classify(sh.fs, "/tmp"), "tw");
  eq(GNUSH.lsColor.kind(sh.fs, "/bin"), "link");
  eq(GNUSH.lsColor.sgr(sh.fs, "/home/learner/data"), "01;34");
  eq(GNUSH.lsColor.sgr(sh.fs, "/home/learner/photos/cat.jpg", GNUSH.lsColor.dircolors), "01;35");
});
test("dir and vdir", () => {
  eq(piped("dir photos").stdout, "beach.jpg  cat.jpg  mountain.jpg  party.jpg  sunset.jpg\n");
  has(run("vdir photos").stdout, "-rw-r--r-- 1 learner learner 184320 Jul 14 16:03 beach.jpg\n");
});
test("dircolors -b prints the shell code for LS_COLORS", () => {
  const r = run("dircolors -b");
  ok(r.stdout.startsWith("LS_COLORS='rs=0:di=01;34:ln=01;36:"), r.stdout.slice(0, 40));
  ok(r.stdout.endsWith("';\nexport LS_COLORS\n"));
  eq(run("eval \"$(dircolors -b)\"; echo ${LS_COLORS:0:9}").stdout, "rs=0:di=0\n");
});

/* ---------- cp, mv, rm ---------- */
test("cp copies data; the new file gets a fresh time", () => {
  const sh = shell();
  eq(sh.run("cp notes.txt n2").status, 0);
  eq(sh.fs.read("n2"), sh.fs.read("notes.txt"));
  eq(sh.fs.stat("n2").mtime, GNUSH.NOW);
});
test("cp -r copies a tree, -p and -a keep times and modes", () => {
  const sh = shell();
  sh.run("chmod 600 src/README; cp -r src s2; cp -a src s3");
  eq(sh.fs.readdir("s2"), ["Makefile", "README", "hello.c", "util.c", "util.h"]);
  eq(sh.fs.stat("s2/README").mode, 0o600);
  ok(sh.fs.stat("s2/README").mtime === GNUSH.NOW);
  eq(sh.fs.stat("s3/README").mtime, sh.fs.stat("src/README").mtime);
});
test("cp refuses directories without -r and copies into itself", () => {
  eq(run("cp data x").stderr, "cp: -r not specified; omitting directory 'data'\n");
  eq(run("cp -r data data/sub").stderr, "cp: cannot copy a directory, 'data', into itself, 'data/sub'\n");
  eq(run("cp a b c").stderr, "cp: target 'c': No such file or directory\n");
});
test("cp -i asks on stderr and reads the answer", () => {
  const r = run("echo y | cp -iv notes.txt fruit.txt");
  eq(r.stderr, "cp: overwrite 'fruit.txt'? ");
  eq(r.stdout, "'notes.txt' -> 'fruit.txt'\n");
  eq(run("echo n | cp -i notes.txt fruit.txt").status, 1);
});
test("mv renames and moves into directories", () => {
  const sh = shell();
  eq(sh.run("mv -v notes.txt data").stdout, "renamed 'notes.txt' -> 'data/notes.txt'\n");
  ok(sh.fs.exists("data/notes.txt") && !sh.fs.exists("notes.txt"));
  eq(sh.run("mv data data/x").stderr, "mv: cannot move 'data' to a subdirectory of itself, 'data/x'\n");
});
test("rm: files, -r trees, refusals", () => {
  const sh = shell();
  eq(sh.run("rm -rv data/archive").stdout, "removed 'data/archive/2025-q4.csv'\nremoved 'data/archive/notes-2025.txt'\nremoved directory 'data/archive'\n");
  eq(sh.run("rm data").stderr, "rm: cannot remove 'data': Is a directory\n");
  eq(sh.run("rm -r .").stderr, "rm: refusing to remove '.' or '..' directory: skipping '.'\n");
  eq(sh.run("rm -rf /").stderr, "rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n");
  ok(sh.fs.exists("/etc/passwd"));
});
test("rm on the terminal asks before removing a write-protected file", () => {
  const sh = shell();
  sh.run("chmod 444 notes.txt");
  const r = sh.run("rm notes.txt");
  eq(r.stderr, "rm: remove write-protected regular file 'notes.txt'? ");
  ok(sh.fs.exists("notes.txt"), "kept when nothing was answered");
  eq(sh.run("rm -f notes.txt").status, 0);
  ok(!sh.fs.exists("notes.txt"));
});
test("shred overwrites, -u renames and removes", () => {
  const sh = shell();
  const r = sh.run("shred -v -n 1 notes.txt");
  eq(r.stderr, "shred: notes.txt: pass 1/1 (random)...\n");
  eq(sh.fs.stat("notes.txt").size, 4096);
  const u = sh.run("shred -u -v -n 0 fruit.txt");
  eq(u.stderr.split("\n")[1], "shred: fruit.txt: renamed to 000000000");
  ok(!sh.fs.exists("fruit.txt") && !sh.fs.exists("0"));
});

/* ---------- dd ---------- */
test("dd copies blocks and reports records", () => {
  const sh = shell();
  const r = sh.run("dd if=/dev/zero of=z bs=1k count=2");
  ok(r.stderr.startsWith("2+0 records in\n2+0 records out\n2048 bytes (2.0 kB, 2.0 KiB) copied, "), r.stderr);
  ok(/ s, [\d.]+ [kMG]B\/s\n$/.test(r.stderr), r.stderr);
  eq(sh.fs.stat("z").size, 2048);
  eq(run("echo hello | dd conv=ucase status=none").stdout, "HELLO\n");
  eq(run("dd if=notes.txt bs=10 skip=1 count=1 status=none").stdout, "milk, eggs");
});

/* ---------- links, directories ---------- */
test("ln, ln -s, readlink, realpath", () => {
  const sh = shell();
  sh.run("ln notes.txt hard; ln -s notes.txt soft; ln -sr notes.txt data/rel");
  eq(sh.fs.stat("hard").nlink, 2);
  eq(sh.run("readlink soft data/rel").stdout, "notes.txt\n../notes.txt\n");
  eq(sh.run("readlink -f data/rel").stdout, "/home/learner/notes.txt\n");
  eq(sh.run("realpath --relative-to=data src/hello.c").stdout, "../src/hello.c\n");
  eq(sh.run("ln data dl").stderr, "ln: data: hard link not allowed for directory\n");
});
test("mkdir -p -v, -m; rmdir -p", () => {
  const sh = shell();
  eq(sh.run("mkdir -pv a/b/c").stdout, "mkdir: created directory 'a'\nmkdir: created directory 'a/b'\nmkdir: created directory 'a/b/c'\n");
  sh.run("mkdir -m 700 p");
  eq(sh.fs.stat("p").mode, 0o700);
  eq(sh.run("mkdir data").stderr, "mkdir: cannot create directory ‘data’: File exists\n");
  eq(sh.run("rmdir -p a/b/c").status, 0);
  ok(!sh.fs.exists("a"));
});
test("mkfifo and mknod", () => {
  const sh = shell();
  sh.run("mkfifo f; mknod n p");
  eq(sh.fs.stat("f").type, "fifo");
  eq(sh.fs.stat("n").type, "fifo");
  eq(sh.run("mknod x c 1 3").stderr, "mknod: x: Operation not permitted\n");
});

/* ---------- modes, owners, times ---------- */
test("chmod modes (GNU modechange)", () => {
  const { compileMode, adjustMode } = GNUSH.fileutil;
  const m = (spec, old, dir, umask) => adjustMode(old, !!dir, umask == null ? 0o022 : umask, compileMode(spec)).toString(8);
  eq(m("755", 0o644), "755");
  eq(m("u+x", 0o644), "744");
  eq(m("+x", 0o644), "755");
  eq(m("go-w", 0o666), "644");
  eq(m("a=r", 0o777), "444");
  eq(m("g=u", 0o640), "660");
  eq(m("a+X", 0o644), "644");
  eq(m("a+X", 0o644, true), "755");
  eq(m("u+s,o+t", 0o755), "5755");
  eq(m("755", 0o2755, true), "2755");
  eq(m("00755", 0o2755, true), "755");
  eq(m("=", 0o644), "0");
  eq(compileMode("abc"), null);
  eq(compileMode("u+z"), null);
  eq(compileMode("8"), null);
});
test("chmod -v and the umask warning", () => {
  eq(run("chmod -v 600 notes.txt").stdout, "mode of 'notes.txt' changed from 0644 (rw-r--r--) to 0600 (rw-------)\n");
  const r = run("chmod 666 notes.txt; chmod -w notes.txt");
  eq(r.stderr, "chmod: notes.txt: new permissions are r--rw-rw-, not r--r--r--\n");
  eq(r.status, 1);
  eq(run("chmod 644 /etc/passwd").stderr, "chmod: changing permissions of '/etc/passwd': Operation not permitted\n");
});
test("chown and chgrp as a normal user", () => {
  eq(run("chown root notes.txt").stderr, "chown: changing ownership of 'notes.txt': Operation not permitted\n");
  eq(run("chown -v :wheel notes.txt").stdout, "changed ownership of 'notes.txt' from learner:learner to :wheel\n");
  eq(run("chgrp -v wheel notes.txt").stdout, "changed group of 'notes.txt' from learner to wheel\n");
  eq(run("chgrp root notes.txt").stderr, "chgrp: changing group of 'notes.txt': Operation not permitted\n");
});
test("touch creates files and sets times", () => {
  const sh = shell();
  sh.run("touch new; touch -d '2026-01-02 03:04:05' notes.txt; touch -t 202501020304.05 fruit.txt; touch -r notes.txt words.txt");
  ok(sh.fs.exists("new"));
  eq(sh.fs.stat("notes.txt").mtime, Date.UTC(2026, 0, 2, 3, 4, 5));
  eq(sh.fs.stat("fruit.txt").mtime, Date.UTC(2025, 0, 2, 3, 4, 5));
  eq(sh.fs.stat("words.txt").mtime, sh.fs.stat("notes.txt").mtime);
  eq(sh.run("touch -d garbage x").stderr, "touch: invalid date format ‘garbage’\n");
});
test("date parsing for touch -d", () => {
  const P = (s) => GNUSH.fileutil.parseDate(s, GNUSH.NOW);
  eq(P("yesterday"), GNUSH.NOW - 86400000);
  eq(P("2 days ago"), GNUSH.NOW - 2 * 86400000);
  eq(P("@0"), 0);
  eq(P("2026-12-01 10:00 +0200"), Date.UTC(2026, 11, 1, 8, 0));
  eq(P("Dec 25 2025"), Date.UTC(2025, 11, 25));
  eq(P("2026-01-31 1 month"), Date.UTC(2026, 2, 3));
  eq(P("2026-02-30"), null);
  eq(P("nonsense"), null);
});

/* ---------- sizes: df, du, stat ---------- */
test("human-readable sizes round up like GNU", () => {
  const h = GNUSH.fileutil.human;
  eq(h(0), "0");
  eq(h(1023), "1023");
  eq(h(1024), "1.0K");
  eq(h(5800), "5.7K");
  eq(h(118100), "116K");
  eq(h(10239), "10K");
  eq(h(1048575), "1.0M");
  eq(h(184320, { si: true }), "185k");
  eq(h(1048576, { si: true, round: "round", space: true, unitB: true }), "1.0 MB");
});
test("df lists the sandbox mounts", () => {
  const r = run("df -hT");
  has(r.stdout, "Filesystem     Type      Size  Used Avail Use% Mounted on\n");
  has(r.stdout, "/dev/sda2      ext4       50G");
  has(r.stdout, " /tmp\n");
  eq(run("df nope").stderr, "df: nope: No such file or directory\n");
});
test("du counts 4 KiB blocks", () => {
  eq(run("du data/big.log notes.txt").stdout, "116\tdata/big.log\n4\tnotes.txt\n");
  eq(run("du -s photos").stdout, "756\tphotos\n");
  eq(run("du -ch photos/cat.jpg photos/party.jpg").stdout, "92K\tphotos/cat.jpg\n52K\tphotos/party.jpg\n144K\ttotal\n");
  eq(run("du --max-depth=1 data").stdout, "12\tdata/archive\n148\tdata\n");
});
test("stat default and -c formats", () => {
  const r = run("stat notes.txt");
  eq(r.stdout,
    "  File: notes.txt\n  Size: 180       \tBlocks: 8          IO Block: 4096   regular file\n" +
    "Device: 8,2\tInode: " + String(GNUSH.fs.stat("/home/learner/notes.txt").ino).padEnd(11) + " Links: 1\n" +
    "Access: (0644/-rw-r--r--)  Uid: ( 1000/ learner)   Gid: ( 1000/ learner)\n" +
    "Access: 2026-12-14 12:00:00.000000000 +0000\nModify: 2026-12-14 12:00:00.000000000 +0000\n" +
    "Change: 2026-12-14 12:00:00.000000000 +0000\n Birth: -\n");
  eq(run("stat -c '%n %s %a %A %U %F' notes.txt data /bin").stdout,
    "notes.txt 180 644 -rw-r--r-- learner regular file\ndata 4096 755 drwxr-xr-x learner directory\n/bin 7 777 lrwxrwxrwx root symbolic link\n");
  has(run("stat /dev/null").stdout, "Device type: 1,3\n");
  eq(run("stat --printf='%n\\t%s\\n' notes.txt").stdout, "notes.txt\t180\n");
});

/* ---------- names: basename, dirname, pathchk, mktemp, pwd ---------- */
test("basename and dirname", () => {
  eq(run("basename /usr/bin/sort; basename include/stdio.h .h; basename -s .h a/b.h c/d.h").stdout, "sort\nstdio\nb\nd\n");
  eq(run("dirname /usr/bin/sort a //y /").stdout, "/usr/bin\n.\n/\n/\n");
});
test("pathchk", () => {
  eq(run("pathchk -p 'a b'").stderr, "pathchk: non-portable character ‘ ’ in file name 'a b'\n");
  eq(run("pathchk -P -- -x").stderr, "pathchk: leading '-' in a component of file name '-x'\n");
  eq(run("pathchk data/new.txt").status, 0);
});
test("mktemp creates unique private files and directories", () => {
  const sh = shell();
  const a = sh.run("mktemp").stdout.trim(), b = sh.run("mktemp").stdout.trim();
  ok(/^\/tmp\/tmp\.[A-Za-z0-9]{10}$/.test(a), a);
  ok(a !== b, "unique");
  eq(sh.fs.stat(a).mode, 0o600);
  const d = sh.run("mktemp -d").stdout.trim();
  eq(sh.fs.stat(d).type, "dir");
  eq(sh.fs.stat(d).mode, 0o700);
  eq(sh.run("mktemp foo").stderr, "mktemp: too few X's in template ‘foo’\n");
});
test("/bin/pwd resolves symbolic links; -L uses $PWD", () => {
  eq(run("ln -s data dl; cd dl; /bin/pwd; /bin/pwd -L; pwd").stdout, "/home/learner/data\n/home/learner/dl\n/home/learner/dl\n");
});
test("install sets modes and creates directories", () => {
  const sh = shell();
  eq(sh.run("install -D -v notes.txt deep/dir/n").stdout, "install: creating directory 'deep'\ninstall: creating directory 'deep/dir'\n'notes.txt' -> 'deep/dir/n'\n");
  eq(sh.fs.stat("deep/dir/n").mode, 0o755);
  sh.run("install -m 640 notes.txt m");
  eq(sh.fs.stat("m").mode, 0o640);
});

/* ---------- file ---------- */
test("file recognises the seed's files", () => {
  const r = run("file notes.txt people.csv data src/hello.c src/Makefile photos/cat.jpg data/empty.txt /bin /dev/null /tmp /usr/bin/ls");
  eq(r.stdout,
    "notes.txt:      ASCII text\n" +
    "people.csv:     CSV ASCII text\n" +
    "data:           directory\n" +
    "src/hello.c:    C source, ASCII text\n" +
    "src/Makefile:   makefile script, ASCII text\n" +
    "photos/cat.jpg: JPEG image data, JFIF standard 1.01, aspect ratio, density 1x1, segment length 16\n" +
    "data/empty.txt: empty\n" +
    "/bin:           symbolic link to usr/bin\n" +
    "/dev/null:      character special (1/3)\n" +
    "/tmp:           sticky, directory\n" +
    "/usr/bin/ls:    ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2, for GNU/Linux 3.2.0, stripped\n");
});
test("file: scripts, PNG, Unicode, -b, -i, -L, missing files", () => {
  eq(run("printf '#!/bin/bash\\necho hi\\n' > s; file -b s").stdout, "Bourne-Again shell script, ASCII text executable\n");
  eq(run("printf '\\x89PNG\\r\\n\\x1a\\n\\0\\0\\0\\rIHDR\\0\\0\\0\\x10\\0\\0\\0\\x20\\x08\\x06\\0\\0\\0' > p; file -b p").stdout, "PNG image data, 16 x 32, 8-bit/color RGBA, non-interlaced\n");
  eq(run("echo 'héllo' > u; file -b u").stdout, "Unicode text, UTF-8 text\n");
  eq(run("file -i notes.txt").stdout, "notes.txt: text/plain; charset=us-ascii\n");
  eq(run("file -L /bin").stdout, "/bin: directory\n");
  eq(run("file nope").stdout, "nope: cannot open `nope' (No such file or directory)\n");
  eq(run("file").status, 1);
});

done("files");
