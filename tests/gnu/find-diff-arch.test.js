/* Unit tests for js/gnu/cmd-find-diff-arch.js (find, xargs, locate,
   updatedb, diff, diff3, sdiff, cmp, patch, wdiff, tar, gzip family, cpio).
   Run: scratchpad/jsnode /w/tests/gnu/find-diff-arch.test.js
   The byte-exact expectations below were taken from GNU tools on Fedora. */
"use strict";
const { GNUSH, run, shell, test, eq, ok, has, done } = require("./load.js");

const hex = (s) => Array.from(s, (c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
const sh = (opts) => shell(Object.assign({ interactive: false }, opts || {}));

/* ---------------- codecs ---------------- */
test("crc32 check value", () => {
  eq(GNUSH.crc32("123456789").toString(16), "cbf43926");
  eq(GNUSH.crc32(""), 0);
});
test("gzip of a pipe matches GNU gzip byte for byte", () => {
  eq(hex(GNUSH.gzip("hello\n")), "1f8b0800000000000003cb48cdc9c9e7020020303a3606000000");
});
test("gzip with a stored name and time matches GNU gzip", () => {
  eq(hex(GNUSH.gzip("hello\n", { name: "h", mtime: 1700000000 })), "1f8b080800f1536500036800cb48cdc9c9e7020020303a3606000000");
});
test("gzip trailer holds CRC-32 and size", () => {
  const z = GNUSH.gzip("123456789");
  eq(hex(z.slice(-8)), "2639f4cb09000000");
});
test("deflate/inflate round trip at every level, text and binary", () => {
  let bin = "";
  for (let i = 0; i < 70000; i++) bin += String.fromCharCode((i * 7919 + (i >> 3)) & 255);
  const text = Array.from({ length: 3000 }, (_, i) => "line " + i + " the quick brown fox " + (i % 17)).join("\n");
  for (const data of [text, bin, "", "a", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]) {
    for (const level of [1, 3, 4, 6, 9]) {
      const z = GNUSH.deflate(data, { level });
      eq(GNUSH.inflate(z).data === data, true, "level " + level + " len " + data.length);
    }
  }
});
test("deflate trace shows LZ77 tokens and block types", () => {
  const t = GNUSH.deflate("abcabcabcabcabc", { trace: true });
  ok(t.tokens.some((x) => Array.isArray(x) && x[1] === 3), "a back-reference of distance 3");
  ok(["fixed", "dynamic", "stored"].indexOf(t.blocks[0].type) >= 0);
  eq(GNUSH.inflate(t.data).data, "abcabcabcabcabc");
});
test("inflate rejects corrupt data", () => {
  let threw = false;
  try { GNUSH.inflate("\xff\xff\xff"); } catch (e) { threw = true; }
  ok(threw);
});
test("gunzip reads concatenated members", () => {
  const r = GNUSH.gunzip(GNUSH.gzip("one\n") + GNUSH.gzip("two\n"));
  eq(r.data, "one\ntwo\n");
  eq(r.members.length, 2);
});

/* ---------------- gzip commands ---------------- */
test("gzip replaces the file and keeps its mtime and mode", () => {
  const s = sh();
  const before = s.fs.stat("notes.txt");
  eq(s.run("gzip notes.txt").status, 0);
  ok(!s.fs.exists("notes.txt"));
  const gz = s.fs.stat("notes.txt.gz");
  eq(gz.mtime, before.mtime);
  eq(gz.mode, before.mode);
  eq(s.run("gunzip notes.txt.gz; cat notes.txt | head -1").stdout, "Shopping: milk, eggs, bread\n");
});
test("gzip -l lists sizes and ratio", () => {
  const r = run("gzip -k notes.txt && gzip -l notes.txt.gz");
  eq(r.stdout, "         compressed        uncompressed  ratio uncompressed_name\n                165                 180  23.9% notes.txt\n");
});
test("gzip -v and existing output", () => {
  const s = sh();
  eq(s.run("gzip -v poem.txt").stderr, "poem.txt:\t 39.4% -- replaced with poem.txt.gz\n");
  const r = s.run("gzip -k fruit.txt; gzip fruit.txt");
  eq(r.stderr, "gzip: fruit.txt.gz already exists;\tnot overwritten\n");
  eq(r.status, 2);
});
test("gzip errors", () => {
  eq(run("gunzip notes.txt").stderr, "gzip: notes.txt: unknown suffix -- ignored\n");
  eq(run("zcat fruit.txt").stderr, "\ngzip: fruit.txt: not in gzip format\n");
  eq(run("gzip -d nope.gz").stderr, "gzip: nope.gz: No such file or directory\n");
  eq(run("gzip data").stderr, "gzip: data is a directory -- ignored\n");
});
test("zcat, zgrep, zdiff, zcmp", () => {
  const s = sh();
  s.run("gzip -k notes.txt");
  eq(s.run("zcat notes.txt.gz | head -1").stdout, "Shopping: milk, eggs, bread\n");
  eq(s.run("zgrep -c TODO notes.txt.gz").stdout, "2\n");
  eq(s.run("zdiff notes.txt.gz").status, 0);
  eq(s.run("zcmp notes.txt.gz notes.txt").status, 0);
});

/* ---------------- tar ---------------- */
test("tar writes GNU-format headers with a valid checksum, padded to 10240 bytes", () => {
  const s = sh();
  s.run("tar -cf a.tar notes.txt");
  const t = s.fs.read("a.tar");
  eq(t.length, 10240);
  eq(t.slice(257, 265), "ustar  \0");
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : t.charCodeAt(i);
  eq(parseInt(t.slice(148, 154), 8), sum);
  eq(t.slice(100, 108), "0000644\0");
  const list = GNUSH.tarList(t);
  eq(list.length, 1);
  eq(list[0].name, "notes.txt");
  eq(list[0].uname, "learner");
});
test("tar -tvf listing format", () => {
  eq(run("tar -cf a.tar notes.txt fruit.txt && tar -tvf a.tar").stdout,
    "-rw-r--r-- learner/learner 180 2026-12-14 12:00 notes.txt\n-rw-r--r-- learner/learner  77 2026-12-11 09:00 fruit.txt\n");
});
test("tar round trip with gzip, directories and symlinks", () => {
  const s = sh();
  s.run("ln -s util.h src/link.h");
  eq(s.run("tar -czf src.tgz src && rm -r src && tar -xzf src.tgz").status, 0);
  eq(s.fs.readlink("src/link.h"), "util.h");
  has(s.fs.read("src/util.c"), "return a + b;");
  eq(s.fs.stat("src/util.c").mtime, GNUSH.NOW - 4 * 86400000);
});
test("tar long names use GNU ././@LongLink records", () => {
  const s = sh();
  const dir = "d/" + "x".repeat(60) + "/" + "y".repeat(60);
  s.run("mkdir -p " + dir + " && touch " + dir + "/f.txt && tar -cf a.tar " + dir + "/f.txt");
  has(s.fs.read("a.tar"), "././@LongLink");
  eq(s.run("tar -tf a.tar").stdout, dir + "/f.txt\n");
});
test("tar errors and messages", () => {
  const r = run("tar -cf a.tar notes.txt nope");
  eq(r.stderr, "tar: nope: Cannot stat: No such file or directory\ntar: Exiting with failure status due to previous errors\n");
  eq(r.status, 2);
  eq(run("tar").stderr, "tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options\nTry 'tar --help' or 'tar --usage' for more information.\n");
  eq(run("tar -c").stderr, "tar: Cowardly refusing to create an empty archive\nTry 'tar --help' or 'tar --usage' for more information.\n");
  eq(run("tar -tf fruit.txt").stderr, "tar: This does not look like a tar archive\ntar: Exiting with failure status due to previous errors\n");
  eq(run("tar -cf a.tar /etc/hostname").stderr, "tar: Removing leading `/' from member names\n");
  eq(run("tar cvf a.tar notes.txt").stdout, "notes.txt\n");
});
test("tar -r appends and -u adds only newer files", () => {
  const s = sh();
  s.run("tar -cf a.tar notes.txt && tar -rf a.tar fruit.txt");
  eq(s.run("tar -tf a.tar").stdout, "notes.txt\nfruit.txt\n");
  eq(s.run("tar -uvf a.tar notes.txt").stdout, "");
});

/* ---------------- cpio ---------------- */
test("cpio newc round trip", () => {
  const s = sh();
  const r = s.run("find src -type f | cpio -o -H newc > s.cpio");
  eq(r.stderr, "3 blocks\n");
  eq(s.fs.read("s.cpio").slice(0, 6), "070701");
  eq(s.run("cpio -it < s.cpio").stdout, "src/Makefile\nsrc/README\nsrc/hello.c\nsrc/util.c\nsrc/util.h\n");
  eq(s.run("mkdir x && cd x && cpio -id < ../s.cpio && cat src/util.h | head -1").stdout, "#ifndef UTIL_H\n");
});

/* ---------------- diff family ---------------- */
test("diffLines follows GNU's edit script", () => {
  eq(GNUSH.diffLines("a\nb\nc\n", "a\nx\nc\nd\n"), [{ line0: 1, line1: 1, deleted: 1, inserted: 1 }, { line0: 3, line1: 3, deleted: 0, inserted: 1 }]);
});
test("diff normal, unified and context formats", () => {
  const files = { "/tmp/x": "a\nb\nc\nd\n", "/tmp/y": "a\nB\nc\nd\ne\n" };
  eq(run("diff x y", { files, cwd: "/tmp" }).stdout, "2c2\n< b\n---\n> B\n4a5\n> e\n");
  eq(run("diff -u --label x --label y x y", { files, cwd: "/tmp" }).stdout, "--- x\n+++ y\n@@ -1,4 +1,5 @@\n a\n-b\n+B\n c\n d\n+e\n");
  eq(run("diff -c --label x --label y x y", { files, cwd: "/tmp" }).stdout,
    "*** x\n--- y\n***************\n*** 1,4 ****\n  a\n! b\n  c\n  d\n--- 1,5 ----\n  a\n! B\n  c\n  d\n+ e\n");
  const u = run("diff -u x y", { files, cwd: "/tmp" }).stdout;
  has(u, "--- x\t2026-12-16 09:00:00.000000000 +0000\n");
});
test("diff exit status and errors", () => {
  eq(run("diff fruit.txt fruit.txt").status, 0);
  eq(run("diff fruit.txt words.txt").status, 1);
  const r = run("diff fruit.txt nope");
  eq(r.stderr, "diff: nope: No such file or directory\n");
  eq(r.status, 2);
  eq(run("diff -q fruit.txt words.txt").stdout, "Files fruit.txt and words.txt differ\n");
  eq(run("diff fruit.txt").stderr, "diff: missing operand after ‘fruit.txt’\ndiff: Try 'diff --help' for more information.\n");
});
test("diff ignore options and no-newline marker", () => {
  const files = { "/tmp/x": "a  b\n", "/tmp/y": "a b\n", "/tmp/n": "a\nb" };
  eq(run("diff -b x y", { files, cwd: "/tmp" }).status, 0);
  eq(run("diff x y", { files, cwd: "/tmp" }).status, 1);
  eq(run("diff x n", { files, cwd: "/tmp" }).stdout, "1c1,2\n< a  b\n---\n> a\n> b\n\\ No newline at end of file\n");
});
test("diff -r reports Only in and file diffs", () => {
  const out = run("mkdir -p d1 d2 && printf 'a\\n' > d1/f && printf 'b\\n' > d2/f && touch d1/only && diff -r d1 d2").stdout;
  eq(out, "diff -r d1/f d2/f\n1c1\n< a\n---\n> b\nOnly in d1: only\n");
});
test("diff -y side by side", () => {
  const files = { "/tmp/x": "1\n2\n3\n", "/tmp/y": "1\nthree\n3\n4\n" };
  eq(run("diff -y -W 30 x y", { files, cwd: "/tmp" }).stdout, "1\t\t1\n2\t      |\tthree\n3\t\t3\n\t      >\t4\n");
});
test("cmp messages", () => {
  eq(run("cmp fruit.txt words.txt").stdout, "fruit.txt words.txt differ: byte 1, line 1\n");
  const r = run("printf 'ab\\n' > x; printf 'ab\\ncd\\n' > y; cmp x y");
  eq(r.stderr, "cmp: EOF on ‘x’ after byte 3, line 1\n");
  eq(r.status, 1);
  eq(run("cmp -s fruit.txt fruit.txt").status, 0);
});
test("diff3 shows and merges three versions", () => {
  const files = { "/tmp/old": "a\nb\nc\n", "/tmp/mine": "a\nX\nc\n", "/tmp/yours": "a\nY\nc\n" };
  eq(run("diff3 mine old yours", { files, cwd: "/tmp" }).stdout, "====\n1:2c\n  X\n2:2c\n  b\n3:2c\n  Y\n");
  const m = run("diff3 -m mine old yours", { files, cwd: "/tmp" });
  eq(m.stdout, "a\n<<<<<<< mine\nX\n||||||| old\nb\n=======\nY\n>>>>>>> yours\nc\n");
  eq(m.status, 1);
  const f2 = { "/tmp/old": "a\nb\nc\nd\n", "/tmp/mine": "a\nB\nc\nd\n", "/tmp/yours": "a\nb\nc\nD\n" };
  eq(run("diff3 -m mine old yours", { files: f2, cwd: "/tmp" }).stdout, "a\nB\nc\nD\n");
});
test("wdiff marks words", () => {
  const files = { "/tmp/x": "the quick brown fox\n", "/tmp/y": "the slow brown dog\n" };
  eq(run("wdiff x y", { files, cwd: "/tmp" }).stdout, "the [-quick-] {+slow+} brown [-fox-] {+dog+}\n");
});

/* ---------------- patch ---------------- */
test("patch applies a unified diff, with offset reporting", () => {
  const s = sh({ cwd: "/tmp" });
  s.run("seq 1 20 > f; seq 1 20 | sed 's/^10$/ten/' > g; diff -u f g > p.diff; (echo top1; echo top2; seq 1 20) > f");
  const r = s.run("patch < p.diff");
  eq(r.stdout, "patching file f\nHunk #1 succeeded at 9 (offset 2 lines).\n");
  eq(r.status, 0);
  ok(s.fs.exists("f.orig"), "backup when the patch did not apply exactly");
  has(s.fs.read("f"), "\nten\n");
});
test("patch reverse, dry run and rejects", () => {
  const s = sh({ cwd: "/tmp" });
  s.run("printf 'a\\nb\\nc\\n' > f; printf 'a\\nB\\nc\\n' > g; diff -u --label f --label g f g > p.diff");
  eq(s.run("patch --dry-run < p.diff").stdout, "checking file f\n");
  eq(s.fs.read("f"), "a\nb\nc\n");
  s.run("patch < p.diff");
  eq(s.fs.read("f"), "a\nB\nc\n");
  s.run("patch -R < p.diff");
  eq(s.fs.read("f"), "a\nb\nc\n");
  s.run("printf 'x\\ny\\nz\\n' > f");
  const r = s.run("patch < p.diff");
  eq(r.status, 1);
  eq(r.stdout, "patching file f\nHunk #1 FAILED at 1.\n1 out of 1 hunk FAILED -- saving rejects to file f.rej\n");
  eq(s.fs.read("f.rej"), "--- f\n+++ g\n@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n");
});

/* ---------------- find ---------------- */
test("find names, types and operators", () => {
  eq(run("find data -name '*.log'").stdout, "data/app.log\ndata/big.log\ndata/old.log\n");
  eq(run("find src -type f -name '*.c' -o -name '*.h'").stdout, "src/hello.c\nsrc/util.c\nsrc/util.h\n");
  eq(run("find data \\( -name '*.csv' -o -name '*.txt' \\) -size -1").stdout, "data/empty.txt\n");
  eq(run("find data -name archive -prune -o -type f -name '*.csv' -print").stdout, "data/sales.csv\n");
  eq(run("find data -maxdepth 0").stdout, "data\n");
  eq(run("find . -maxdepth 1 -name 'p*' ! -type d").stdout, "./people.csv\n./poem.txt\n");
});
test("find sizes and times", () => {
  eq(run("find photos -size +200k").stdout, "photos/mountain.jpg\n");
  eq(run("find data -mtime +300").stdout, "data/archive/2025-q4.csv\ndata/archive/notes-2025.txt\ndata/old.log\n");
  eq(run("find data -empty").stdout, "data/empty.txt\n");
});
test("find -printf directives", () => {
  eq(run("find data -name old.log -printf '%f %s %m %u %y %TY-%Tm-%Td %d\\n'").stdout, "old.log 103 644 learner f 2025-09-03 1\n");
  eq(run("find data -name old.log -printf '%t\\n'").stdout, "Wed Sep  3 14:20:00.0000000000 2025\n");
});
test("find -exec ; and +, -delete, -quit", () => {
  eq(run("find src -name '*.h' -exec echo '<{}>' \\;").stdout, "<src/util.h>\n");
  eq(run("find src -name '*.c' -exec echo found {} +").stdout, "found src/hello.c src/util.c\n");
  const s = sh();
  s.run("mkdir -p t/a && touch t/a/x t/y && find t -name x -delete");
  ok(!s.fs.exists("t/a/x") && s.fs.exists("t/y"));
  eq(run("find data -name '*.log' -quit").stdout, "");
  eq(run("find data -name '*.log' -print -quit").stdout, "data/app.log\n");
});
test("find errors", () => {
  const r = run("find nope");
  eq(r.stderr, "find: ‘nope’: No such file or directory\n");
  eq(r.status, 1);
  eq(run("find . -name").stderr, "find: missing argument to `-name'\n");
  eq(run("find . -frob").stderr, "find: unknown predicate `-frob'\n");
  eq(run("find . -type q").stderr, "find: Unknown argument to -type: q\n");
});

/* ---------------- xargs ---------------- */
test("xargs batching, -I, -0, -t", () => {
  eq(run("printf '%s\\n' a b c d e | xargs -n 2").stdout, "a b\nc d\ne\n");
  eq(run("printf 'one\\ntwo\\n' | xargs -I {} echo 'x{}'").stdout, "xone\nxtwo\n");
  eq(run("printf 'a b\\0c\\0' | xargs -0 -n 1 echo").stdout, "a b\nc\n");
  const r = run("printf 'x y\\n' | xargs -t echo");
  eq(r.stderr, "echo x y\n");
  eq(r.stdout, "x y\n");
  eq(run("printf '' | xargs -r echo hi").stdout, "");
  eq(run("printf 'a\\n' | xargs false").status, 123);
  eq(run("printf \"it's\\n\" | xargs echo").stderr, "xargs: unmatched single quote; by default quotes are special to xargs unless you use the -0 option\n");
});

/* ---------------- locate ---------------- */
test("locate searches a database that updatedb refreshes", () => {
  const s = sh();
  eq(s.run("locate fruit.txt").stdout, "/home/learner/fruit.txt\n");
  s.run("touch brand-new.txt");
  eq(s.run("locate brand-new").status, 1, "stale until updatedb runs");
  s.run("updatedb");
  eq(s.run("locate brand-new").stdout, "/home/learner/brand-new.txt\n");
  eq(s.run("locate -c '*.csv'").stdout, "3\n");
  has(s.fs.read("/var/lib/locate/mlocate.db"), "LOCATE02");
});

/* ---------------- every command: --help, --version, registry ---------------- */
const CMDS = ["find", "locate", "updatedb", "xargs", "diff", "diff3", "sdiff", "cmp", "patch", "wdiff", "tar", "gzip", "gunzip", "zcat",
  "zless", "zgrep", "zdiff", "zcmp", "cpio"];
test("every command is registered with pkg, summary, usage and flags", () => {
  for (const c of CMDS) {
    const d = GNUSH.commands[c];
    ok(d, c + " registered");
    ok(d.pkg && d.summary && d.usage, c + " has pkg/summary/usage");
    ok(Object.keys(d.flags).length > 0, c + " has flags");
  }
});
test("every command answers --help and --version cleanly", () => {
  for (const c of CMDS) {
    const h = run(c + " --help");
    eq(h.status, 0, c + " --help status");
    has(h.stdout, "Usage:", c + " --help");
    ok(!/sandbox error|internal error/.test(h.stderr), c + " --help stderr");
    const v = run(c + " --version");
    eq(v.status, 0, c + " --version status");
    ok(/\d+\.\d+/.test(v.stdout.split("\n")[0]), c + " --version");
  }
});
test("version lines match Fedora's tools", () => {
  eq(run("find --version").stdout.split("\n")[0], "find (GNU findutils) 4.11.0");
  eq(run("diff --version").stdout.split("\n")[0], "diff (GNU diffutils) 3.12");
  eq(run("tar --version").stdout.split("\n")[0], "tar (GNU tar) 1.35");
  eq(run("gzip --version").stdout.split("\n")[0], "gzip 1.14");
  eq(run("patch --version").stdout.split("\n")[0], "GNU patch 2.8.1");
  eq(run("cpio --version").stdout.split("\n")[0], "cpio (GNU cpio) 2.15");
});
test("explain and completion use the flag dictionaries", () => {
  const ex = GNUSH.explain("tar -czf a.tgz src");
  ok(ex.some((t) => t.kind === "cmd" && t.text === "tar"));
  const c = GNUSH.createShell({}).complete("gzip --kee");
  ok(c.candidates.some((x) => /--keep/.test(x)), "completes --keep");
});
test("programs left out are known", () => {
  ok(GNUSH.knownButMissing.has("bzip2"));
  ok(GNUSH.knownButMissing.has("xz"));
});

/* ---------------- regressions found by tests/gnu/cases/find-diff-arch-adv.txt ---------------- */
test("find -quit stops before the rest of the expression", () => {
  eq(run("find src -type f -name '*.c' -o -name '*.h' -quit -print").stdout, "");
});
test("find -execdir runs in the file's directory; a missing command is reported like GNU", () => {
  eq(run("find src -name hello.c -execdir pwd \\;").stdout, "/home/learner/src\n");
  eq(run("find src -name hello.c -exec nosuchcmd {} \\;").stderr, "find: ‘nosuchcmd’: No such file or directory\n");
});
test("find -fprintf, printf flags and format errors", () => {
  eq(run("find src -name util.h -fprintf out.txt '%f\\n' && cat out.txt").stdout, "util.h\n");
  eq(run("find data -name sales.csv -printf '%08s|%+d\\n'").stdout, "     208|+1\n");
  const r = run("find src -name util.h -printf '%'");
  eq(r.status, 1); eq(r.stderr, "find: error: % at end of format string\n");
  eq(run("find src -name util.h -printf '%z\\n'").stderr, "find: warning: unrecognized format directive `%z'\n");
});
test("find in a readable directory without search permission, and symlink loops", () => {
  eq(run("mkdir -p d/nox && touch d/nox/f && chmod 600 d/nox && find d -name f").stdout, "d/nox/f\n");
  const r = run("ln -s . loop && find -L loop -maxdepth 1 -name loop");
  eq(r.stdout, "loop\n");
  has(r.stderr, "File system loop detected");
});
test("xargs: runs what it read before an unmatched quote, -I keeps trailing blanks, -t quotes", () => {
  const r = run("printf \"a 'b\\n\" | xargs echo");
  eq(r.stdout, "a\n"); eq(r.status, 1);
  eq(run("printf '  lead\\ttab  \\n' | xargs -I{} echo '[{}]'").stdout, "[lead\ttab  ]\n");
  eq(run("printf '1 2 3\\n' | xargs -t -I{} echo {}").stderr, "echo '1 2 3'\n");
  eq(run("printf 'a\\n' | xargs -s 5 echo").stderr, "xargs: argument line too long\n");
  eq(run("printf 'a\\n' | xargs ./nope").status, 127);
});
test("diff -D, line and group formats, ed scripts with '.' lines", () => {
  eq(run("printf 'a\\nb\\n' > x; printf 'a\\nB\\n' > y; diff -D V x y").stdout, "a\n#ifndef V\nb\n#else /* V */\nB\n#endif /* V */\n");
  eq(run("printf 'a\\nb\\n' > x; printf 'a\\nB\\n' > y; diff --old-line-format='-%L' --new-line-format='+%L' --unchanged-line-format=' %L' x y").stdout, " a\n-b\n+B\n");
  eq(run("printf '1\\n' > x; printf '1\\n.\\n2\\n' > y; diff -e x y").stdout, "1a\n..\n.\ns/.//\na\n2\n.\n");
  eq(run("printf 'a\\n' > x; diff -I '\\(' x x").stderr, "diff: '\\(': Unmatched ( or \\(\n");
});
test("diff3 -e writes an ed script", () => {
  eq(run("printf 'a\\n' > o; printf 'b\\n' > m; printf 'c\\n' > y; diff3 -e m o y").stdout, "1c\nc\n.\n");
});
test("cmp: same file, bad skip operands", () => {
  eq(run("cmp src src").status, 0);
  eq(run("cmp notes.txt poem.txt 0 x").stderr, "cmp: invalid --ignore-initial value ‘x’\ncmp: Try 'cmp --help' for more information.\n");
});
test("patch: malformed hunks, read-only files, -o -", () => {
  const r = run("printf -- '--- f\\n+++ f\\n@@ -1,2 +1,2 @@\\n a\\nxyz\\n' > p; printf 'a\\nb\\n' > f; patch < p");
  eq(r.status, 2); eq(r.stderr, "patch: **** malformed patch at line 5: xyz\n\n");
  eq(run("printf -- '--- f\\n+++ f\\n@@ -1,3 +1,3 @@\\n a\\n-b\\n+c\\n' > p; printf 'a\\nb\\n' > f; patch < p; cat f").stdout, "patching file f\nHunk #1 succeeded at 1 with fuzz 1.\na\nc\n");
  eq(run("printf 'a\\n' > f; printf 'b\\n' > g; diff -u f g > p; chmod 444 f; patch < p; cat f").stdout, "File f is read-only; trying to patch anyway\npatching file f\nb\n");
  const o = run("printf 'a\\n' > f; printf 'b\\n' > g; diff -u f g > p; patch -o - f < p");
  eq(o.stdout, "b\n"); eq(o.stderr, "patching file - (read from f)\n");
});
test("gzip: an empty .gz is an error; -r skips names without a suffix quietly", () => {
  const r = run(": > a.gz; gzip -d a.gz");
  eq(r.status, 1); eq(r.stderr, "\ngzip: a.gz: unexpected end of file\n");
  eq(run("gzip -rd src").status, 0);
});
test("tar: empty and truncated archives, ../ prefixes, the archive itself", () => {
  eq(run(": > e.tar; tar -tf e.tar").stderr, "tar: This does not look like a tar archive\ntar: Exiting with failure status due to previous errors\n");
  const t = run("tar -cf a.tar notes.txt && head -c 600 a.tar > t.tar && tar -tf t.tar");
  eq(t.stdout, "notes.txt\n"); eq(t.status, 2);
  eq(t.stderr, "tar: Unexpected EOF in archive\ntar: Error is not recoverable: exiting now\n");
  eq(run("head -c 512 /dev/zero > z.tar; tar -tf z.tar").stderr, "");
  eq(run("tar -cf a.tar ../learner/notes.txt && tar -tf a.tar").stdout, "learner/notes.txt\n");
  has(run("tar -cf a.tar a.tar notes.txt").stderr, "archive cannot contain itself; not dumped");
});
test("cpio: blank lines, ./ prefixes, --to-stdout, truncated input", () => {
  eq(run("printf 'notes.txt\\n\\nfruit.txt\\n' | cpio -o -H newc > a.cpio").stderr, "cpio: blank line ignored\n2 blocks\n");
  eq(run("printf './notes.txt\\n' | cpio -o -H newc 2>/dev/null | cpio -it 2>/dev/null").stdout, "notes.txt\n");
  eq(run("printf 'notes.txt\\n' | cpio -o -H newc 2>/dev/null | cpio -i --to-stdout 2>/dev/null | head -1").stdout, "Shopping: milk, eggs, bread\n");
  eq(run("printf 'notes.txt\\n' | cpio -o -H newc 2>/dev/null | head -c 200 | cpio -it").stderr, "cpio: premature end of file\n");
});
test("hostile inputs stay fast and contained", () => {
  for (const line of ["find src -printf '%99999999s\\n' | wc -c", "diff -W 999999999 -y notes.txt notes.txt | wc -c",
    "diff --line-format='%999999999dn' notes.txt poem.txt | wc -c", "updatedb; locate -r '['", "updatedb; locate -r '('"]) {
    const t0 = Date.now();
    const r = run(line);
    ok(Date.now() - t0 < 3000, "fast: " + line);
    ok(!/internal error|sandbox error/.test(r.stderr), "no internal error: " + line);
  }
});

done("find-diff-arch");
