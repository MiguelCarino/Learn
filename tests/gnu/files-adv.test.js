/* Adversarial tests for js/gnu/cmd-files.js: things tests/gnu/cases/files-adv.txt
   cannot compare with real GNU (file(1) is not in the difftest image), the file
   system state after a command, and attempts to hang or crash the sandbox.
   Run: scratchpad/jsnode /w/tests/gnu/files-adv.test.js
   The expected file(1) outputs below were taken from file 5.x on Fedora. */
"use strict";
const { run, test, eq, ok, has, done } = require("./load.js");

/* ---------- file(1), checked against the real program ---------- */
const FILE_CASES = [
  ["file data/empty.txt notes.txt data src", "data/empty.txt: empty\nnotes.txt:      ASCII text\ndata:           directory\nsrc:            directory\n"],
  ["file - < notes.txt", "/dev/stdin: ASCII text\n"],
  ["printf '' | file -", "/dev/stdin: empty\n"],
  ["printf '#!/bin/sh\\necho hi\\n' > s; file s", "s: POSIX shell script, ASCII text executable\n"],
  ["printf '#!/usr/bin/env bash\\necho hi\\n' > s; file s", "s: Bourne-Again shell script, ASCII text executable\n"],
  ["printf '#!/usr/bin/perl\\n' > s; file s", "s: Perl script text executable\n"],
  ["printf '\\x89PNG\\r\\n\\x1a\\n\\0\\0\\0\\rIHDR\\0\\0\\0\\x10\\0\\0\\0\\x08\\x08\\x06\\0\\0\\0' > i.png; file i.png", "i.png: PNG image data, 16 x 8, 8-bit/color RGBA, non-interlaced\n"],
  ["printf 'GIF89a\\x10\\0\\x08\\0\\x80\\0\\0' > i.gif; file i.gif", "i.gif: GIF image data, version 89a, 16 x 8\n"],
  ["printf 'PK\\x03\\x04' > z.zip; file z.zip", "z.zip: data\n"],
  ["printf 'a\\r\\nb\\r\\n' > crlf; file crlf", "crlf: ASCII text, with CRLF line terminators\n"],
  ["printf 'no newline' > nn; file nn", "nn: ASCII text, with no line terminators\n"],
  ["printf '\\0\\1\\2\\3' > b; file b", "b: data\n"],
  ["printf '\\xef\\xbb\\xbfhi\\n' > bom; file bom", "bom: Unicode text, UTF-8 (with BOM) text\n"],
  ["printf '{\"a\": 1}\\n' > j.json; file j.json", "j.json: JSON text data\n"],
  ["file -i notes.txt data/empty.txt data", "notes.txt:      text/plain; charset=us-ascii\ndata/empty.txt: inode/x-empty; charset=binary\ndata:           inode/directory; charset=binary\n"],
  ["file src/hello.c src/util.h src/Makefile", "src/hello.c:  C source, ASCII text\nsrc/util.h:   C source, ASCII text\nsrc/Makefile: makefile script, ASCII text\n"],
  ["file -0 notes.txt", "notes.txt\0: ASCII text\n"],
  ["ln -s nope dang; file dang", "dang: broken symbolic link to nope\n"],
  ["ln -s nope dang; file -L dang", "dang: cannot open `dang' (No such file or directory)\n"],
  ["file nope; echo $?", "nope: cannot open `nope' (No such file or directory)\n0\n"],
  ["file -E nope; echo $?", "nope: ERROR: cannot stat `nope' (No such file or directory)\n1\n"],
];
test("file(1) output matches the real program", () => {
  for (const [line, want] of FILE_CASES) eq(run(line).stdout, want, line);
});

/* ---------- state after a command ---------- */
test("rm -r link/ empties the target directory but keeps the link (like Linux)", () => {
  const r = run("ln -s data dl; rm -r dl/; echo $?; ls -A data | wc -l; ls -d dl");
  eq(r.stdout, "1\n0\ndl\n");
  eq(r.stderr, "rm: cannot remove 'dl/': Not a directory\n");
});
test("rmdir link/ does not remove the directory the link points to", () => {
  const r = run("mkdir e; ln -s e el; rmdir el/; ls -1d e el");
  eq(r.stderr, "rmdir: failed to remove 'el/': Symbolic link not followed\n");
  eq(r.stdout, "e\nel\n");
});
test("cp/mv/ln/install --backup keep the old file", () => {
  eq(run("cp -b notes.txt fruit.txt; head -1 fruit.txt~").stdout, run("head -1 fruit.txt").stdout);
  eq(run("cp --backup=t notes.txt fruit.txt; cp --backup=t poem.txt fruit.txt; ls -1 fruit*").stdout, "fruit.txt\nfruit.txt.~1~\nfruit.txt.~2~\n");
  eq(run("mv --suffix=.old notes.txt fruit.txt; ls -1 fruit* notes.txt 2>&1").stdout, "ls: cannot access 'notes.txt': No such file or directory\nfruit.txt\nfruit.txt.old\n");
  eq(run("ln -sb notes.txt fruit.txt; readlink fruit.txt; ls -1 fruit*").stdout, "notes.txt\nfruit.txt\nfruit.txt~\n");
});
test("dd of= the input file truncates it first", () => {
  eq(run("dd if=notes.txt of=notes.txt status=none; stat -c %s notes.txt").stdout, "0\n");
  eq(run("dd if=notes.txt of=notes.txt conv=notrunc status=none; stat -c %s notes.txt").stdout, "180\n");
});
test("mkdir -m follows GNU (umask applies to bits the mode leaves alone)", () => {
  eq(run("mkdir -m +t z; mkdir -m g+s y; mkdir -m u=rwx u; stat -c '%a %n' z y u").stdout, "1755 z\n2777 y\n777 u\n");
});

/* ---------- hangs and crashes ---------- */
const quick = (line, ms) => {
  const t = Date.now();
  const r = run(line);
  ok(Date.now() - t < (ms || 3000), line + " took " + (Date.now() - t) + " ms");
  ok(!/sandbox (internal )?error|too much recursion/.test(r.stderr), line + ": " + r.stderr);
  return r;
};
test("huge shred pass counts and sizes neither hang nor crash", () => {
  eq(quick("shred -n 999999999 notes.txt; echo $?").stdout, "0\n");
  const r = quick("shred -s 999999999999 notes.txt; echo $?");
  eq(r.stdout, "1\n");
  has(r.stderr, "No space left on device");
  quick("shred -v -n 999999999 notes.txt 2>&1 | tail -1");
});
test("symlink loops and deep trees terminate", () => {
  quick("ln -s loop1 loop2; ln -s loop2 loop1; readlink -f loop1; readlink -m loop1/x; realpath loop1; ls -L loop1; stat -L loop1; cp loop1 x; du -L loop1; file -L loop1");
  quick("ln -s . self; ls -R self | head -3; du -L -s . ; cp -rL self x");
  quick("mkdir -p $(printf 'd/%.0s' {1..200})x; ls -R d | wc -l; du d | wc -l; cp -r d e; rm -r d e");
});
test("large outputs stop at the pipe cap", () => {
  quick("dd if=/dev/zero bs=1M count=100 status=none | wc -c", 10000);
  quick("ls -w 99999999 -C photos; ls -T 99999 -C photos");
  quick("stat -c '%999999999s' notes.txt | wc -c");
  quick("mktemp -u $(printf 'X%.0s' {1..5000})");
});

done();
