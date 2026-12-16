/* Unit tests for js/gnu/cmd-text-a.js (cat tac nl od base32 base64 basenc
   fmt pr fold head tail split csplit wc sum cksum md5sum b2sum sha*sum echo yes).
   Run: scratchpad/jsnode /w/tests/gnu/text-a.test.js
   The differential cases against real GNU tools are in cases/text-a.txt. */
"use strict";
const { GNUSH, run, shell, test, eq, ok, has, done } = require("./load.js");

const COMMANDS = ["cat", "tac", "nl", "od", "base32", "base64", "basenc", "fmt", "pr", "fold", "head", "tail", "split", "csplit",
  "wc", "sum", "cksum", "md5sum", "b2sum", "sha1sum", "sha224sum", "sha256sum", "sha384sum", "sha512sum", "echo", "yes"];
const H = GNUSH.hash;
const hx = (fn, s, ...a) => H.hex(fn(H.bytes(s), ...a));
const out = (line, opts) => run(line, opts).stdout;

/* ---- registry, help, version ---- */
test("every command is registered as a coreutils program with usage and flags", () => {
  for (const c of COMMANDS) {
    const d = GNUSH.programs[c];
    ok(d, c + " missing");
    eq(d.pkg, "coreutils", c);
    ok(d.usage && d.usage.indexOf(c) >= 0, c + " usage");
    ok(d.summary, c + " summary");
    ok(d.flags && typeof d.flags === "object", c + " flags");
  }
});
test("every command runs cleanly with --help and --version", () => {
  for (const c of COMMANDS) {
    const name = c === "echo" ? "/usr/bin/echo" : c;
    const r = run(name + " --help");
    eq(r.status, 0, c + " --help status");
    has(r.stdout, "Usage: ", c);
    eq(r.stderr, "", c + " --help stderr");
    const v = run(name + " --version");
    eq(v.status, 0, c + " --version status");
    eq(v.stdout.split("\n")[0], c + " (GNU coreutils) " + GNUSH.pkgVersions.coreutils);
  }
});
test("man pages render from the registry", () => {
  for (const c of ["od", "cksum", "pr", "split"]) {
    const m = GNUSH.manPage(c);
    has(m, "SYNOPSIS");
    has(m, "OPTIONS");
  }
});
test("flags feed explain and completion", () => {
  const ex = GNUSH.explain("wc -l fruit.txt");
  const flag = ex.find((t) => t.text === "-l");
  ok(flag && /newline counts/.test(flag.note), JSON.stringify(flag));
  const sh = shell();
  const c = sh.complete("wc --to");
  ok(c.candidates.some((x) => /^--total/.test(x)), JSON.stringify(c));
});

/* ---- hashes (published test vectors) ---- */
test("MD5, SHA-1 and SHA-2 test vectors", () => {
  eq(hx(H.md5, ""), "d41d8cd98f00b204e9800998ecf8427e");
  eq(hx(H.md5, "abc"), "900150983cd24fb0d6963f7d28e17f72");
  eq(hx(H.sha1, "abc"), "a9993e364706816aba3e25717850c26c9cd0d89d");
  eq(hx(H.sha224, "abc"), "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7");
  eq(hx(H.sha256, "abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  eq(hx(H.sha384, "abc"), "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7");
  eq(hx(H.sha512, "abc"), "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f");
  eq(hx(H.sha256, "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"), "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  eq(hx(H.sha1, "a".repeat(1000)), "291e9a6c66994949b57ba5e650361e98fc36b1ba");
});
test("BLAKE2b, SHA-3, SM3 test vectors", () => {
  eq(hx(H.blake2b, "abc", 64), "ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d17d87c5392aab792dc252d5de4533cc9518d38aa8dbf1925ab92386edd4009923");
  eq(hx(H.blake2b, "", 64), "786a02f742015903c6c6fd852552d272912f4740e15847618a86e217f71f5419d25e1031afee585313896444934eb04b903a685b1448b755d56f701afe9be2ce");
  eq(hx(H.sha3, "abc", 256), "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532");
  eq(hx(H.sha3, "", 224), "6b4e03423667dbb73b6e15454f0eb1abd4597f9a1b078e3f5b5a6bc7");
  eq(hx(H.sm3, "abc"), "66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0");
});
test("POSIX CRC, CRC-32, BSD and System V sums", () => {
  eq(H.crc(H.bytes("abc")), 1219131554);
  eq(H.crc(H.bytes("")), 4294967295);
  eq(H.crc32(H.bytes("abc")), 0x352441c2);
  const f = "apple\nbanana\ncherry\n";
  eq(H.crc(H.bytes(f)), 4267296084);
  eq(H.crc32(H.bytes(f)), 1252239575);
  eq(H.bsd(H.bytes(f)), 22875);
  eq(H.sysv(H.bytes(f)), 1822);
});
test("UTF-8 text is hashed as its bytes", () => {
  // printf 'caf\xc3\xa9\n' | md5sum on a real system
  eq(out("echo café | md5sum"), hx(H.md5, "caf\xc3\xa9\n") + "  -\n");
  eq(out("echo café | wc -c"), "6\n");
  eq(out("echo café | wc -m"), "5\n");
});

/* ---- checksum commands ---- */
test("md5sum, sha256sum, b2sum output formats", () => {
  eq(out("md5sum fruit.txt"), "4270f30ef42823dce92ba0eb07ebb533  fruit.txt\n");
  eq(out("md5sum --tag fruit.txt"), "MD5 (fruit.txt) = 4270f30ef42823dce92ba0eb07ebb533\n");
  eq(out("md5sum -b fruit.txt"), "4270f30ef42823dce92ba0eb07ebb533 *fruit.txt\n");
  eq(out("printf x > 'c\\d'; md5sum 'c\\d'"), "\\9dd4e461268c8034f5c8564e155c67a6  c\\\\d\n");
  eq(out("b2sum -l 128 --tag fruit.txt").slice(0, 25), "BLAKE2b-128 (fruit.txt) =");
});
test("cksum algorithms and errors", () => {
  eq(out("cksum fruit.txt"), "777318832 77 fruit.txt\n");
  eq(out("cksum < fruit.txt"), "777318832 77\n");
  has(out("cksum -a sha3 -l 256 fruit.txt"), "SHA3-256 (fruit.txt) = ");
  const r = run("cksum -a sha2 fruit.txt");
  eq(r.status, 1);
  eq(r.stderr, "cksum: --algorithm=sha2 requires specifying --length 224, 256, 384, or 512\n");
  const b = run("b2sum -l 7 fruit.txt");
  eq(b.stderr, "b2sum: invalid length: \u20187\u2019\nb2sum: length is not a multiple of 8\n");
});
test("check mode: OK, FAILED, unreadable and badly formatted lines", () => {
  const sh = shell();
  sh.run("md5sum fruit.txt numbers.txt > sums; echo 1 >> numbers.txt; printf 'junk\\n' >> sums");
  const r = sh.run("md5sum -c sums");
  eq(r.stdout, "fruit.txt: OK\nnumbers.txt: FAILED\n");
  eq(r.stderr, "md5sum: WARNING: 1 line is improperly formatted\nmd5sum: WARNING: 1 computed checksum did NOT match\n");
  eq(r.status, 1);
  const q = sh.run("md5sum -c --status sums");
  eq([q.stdout, q.stderr, q.status], ["", "", 1]);
  const m = sh.run("echo '00000000000000000000000000000000  gone' | md5sum -c");
  eq(m.stdout, "gone: FAILED open or read\n");
  has(m.stderr, "md5sum: gone: No such file or directory");
  has(m.stderr, "WARNING: 1 listed file could not be read");
  eq(sh.run("md5sum --tag fruit.txt | sha1sum -c").stderr, "sha1sum: 'standard input': no properly formatted checksum lines found\n");
  eq(sh.run("cksum -a sha256 fruit.txt | cksum -c").stdout, "fruit.txt: OK\n");
});
test("sum formats", () => {
  eq(out("sum fruit.txt"), "06217     1 fruit.txt\n");
  eq(out("sum -s fruit.txt").split(" ").length, 3);
});

/* ---- cat, tac, nl ---- */
test("cat numbering, squeezing and nonprinting", () => {
  eq(out("printf '\\n\\nx\\n\\n\\ny' | cat -sn"), "     1\t\n     2\tx\n     3\t\n     4\ty");
  eq(out("printf 'a\\r\\nb\\tc\\n' | cat -A"), "a^M$\nb^Ic$\n");
  eq(out("printf 'x\\ny' > y; cat -n y y"), "     1\tx\n     2\tyx\n     3\ty");
  const r = run("cat nope fruit.txt");
  eq(r.stderr, "cat: nope: No such file or directory\n");
  eq(r.status, 1);
  eq(run("cat data").stderr, "cat: data: Is a directory\n");
});
test("cat reads standard input once for each -", () => {
  eq(out("echo in | cat - -"), "in\n");
});
test("tac separators", () => {
  eq(out("printf 'a\\nb\\nc\\n' | tac"), "c\nb\na\n");
  eq(out("printf 'a\\nb' | tac"), "ba\n");
  eq(out("printf 'a\\nb\\n' | tac -b"), "\n\nba");
  eq(out("printf 'a1b22c' | tac -r -s '[0-9]'"), "c2b2a1");
});
test("nl styles, formats and sections", () => {
  eq(out("printf 'a\\n\\nb\\n' | nl"), "     1\ta\n       \n     2\tb\n");
  eq(out("printf 'a\\n\\n\\n\\nb\\n' | nl -ba -l2"), "     1\ta\n       \n     2\t\n       \n     3\tb\n");
  eq(out("printf 'x\\ny\\n' | nl -n rz -w 3 -s:"), "001:x\n002:y\n");
  eq(out("printf 'apple\\nfig\\n' | nl -bp'^a'"), "     1\tapple\n       fig\n");
  eq(out("printf '\\\\:\\\\:\\nx\\n\\\\:\\\\:\\ny\\n' | nl"), "\n     1\tx\n\n     1\ty\n");
  eq(run("nl -bx fruit.txt").stderr, "nl: invalid body numbering style: \u2018x\u2019\nTry 'nl --help' for more information.\n");
});

/* ---- od ---- */
test("od default, -c, -t x1z, duplicate suppression", () => {
  eq(out("echo hello | od -c"), "0000000   h   e   l   l   o  \\n\n0000006\n");
  eq(out("printf 'hi\\n' | od"), "0000000 064550 000012\n0000003\n");
  eq(out("printf 'abc' | od -t x1z"), "0000000 61 62 63                                         >abc<\n0000003\n");
  eq(out("head -c 64 /dev/zero | od -x"), "0000000 0000 0000 0000 0000 0000 0000 0000 0000\n*\n0000100\n");
  eq(out("printf 'abc' | od -t x4 -c"), "0000000        00636261\n          a   b   c\n0000003\n");
  eq(out("printf '\\x00\\x00\\x80\\x3f' | od -A n -f"), "               1\n");
  eq(out("printf 'ab\\0hello\\0' | od -S 3"), "0000003 hello\n");
});

/* ---- base64, base32, basenc ---- */
test("base64 encode, wrap, decode and errors", () => {
  eq(out("printf hi | base64"), "aGk=\n");
  eq(out("printf hi | base64 -w 0"), "aGk=");
  eq(out("printf '' | base64"), "");
  eq(out("echo aGk | base64 -d"), "hi");
  const r = run("echo 'aG k=' | base64 -d");
  eq([r.stdout, r.stderr, r.status], ["h", "base64: invalid input\n", 1]);
  eq(out("echo 'aG!k=' | base64 -di"), "hi");
  eq(out("echo héllo | base64 | base64 -d"), "héllo\n");
  eq(run("base64 a b").stderr, "base64: extra operand \u2018b\u2019\nTry 'base64 --help' for more information.\n");
});
test("base32 and basenc encodings", () => {
  eq(out("printf hi | base32"), "NBUQ====\n");
  eq(out("echo NBUQ==== | base32 -d"), "hi");
  eq(out("printf 'hi?>' | basenc --base64url"), "aGk_Pg==\n");
  eq(out("printf hi | basenc --base16"), "6869\n");
  eq(out("printf hi | basenc --base2lsbf"), "0001011010010110\n");
  eq(out("printf hello | basenc --base58"), "Cn8eVZg\n");
  eq(out("printf abcd | basenc --z85"), "vpA.S\n");
  eq(run("basenc fruit.txt").stderr, "basenc: missing encoding type\nTry 'basenc --help' for more information.\n");
});

/* ---- fold, fmt, pr ---- */
test("fold widths and -s", () => {
  eq(out("echo 'The quick brown fox jumps' | fold -w 10"), "The quick \nbrown fox \njumps\n");
  eq(out("echo 'The quick brown fox jumps' | fold -s -w 10"), "The quick \nbrown fox \njumps\n");
  eq(out("printf 'a\\tb\\tc\\n' | fold -w 10"), "a\tb\n\tc\n");
  eq(out("printf 'héllo\\n' | fold -w 2"), "hé\nll\no\n");
});
test("fmt fills paragraphs like GNU fmt", () => {
  eq(out("echo 'aaaa bbbb cccc' | fmt -w 9"), "aaaa\nbbbb cccc\n");
  eq(out("echo 'This is a sentence.  Another one here.' | fmt -w 30"), "This is a sentence.  Another\none here.\n");
  eq(out("printf 'one\\ntwo\\n\\nthree\\n' | fmt"), "one two\n\nthree\n");
});
test("pr pages, columns and merge", () => {
  const p = out("pr fruit.txt").split("\n");
  eq(p.length, 67);
  eq(p[2], "2026-12-11 09:00                    fruit.txt                     Page 1");
  eq(out("printf '1\\n2\\n3\\n4\\n5\\n' | pr -t -2"), "1\t\t\t\t    4\n2\t\t\t\t    5\n3\n");
  eq(out("printf 'a\\nb\\n' > x; printf '1\\n' > y; pr -m -t x y"), "a\t\t\t\t    1\nb\t\t\t\t    \n");
  eq(out("printf 'a\\nb\\n' | pr -t -n"), "    1\ta\n    2\tb\n");
});

/* ---- head, tail ---- */
test("head counts, negative counts, headers and errors", () => {
  eq(out("head -n 2 fruit.txt"), "apple\nbanana\n");
  eq(out("head -3 fruit.txt").split("\n").length, 4);
  eq(out("printf 'a\\nb\\nc\\n' | head -n -1"), "a\nb\n");
  eq(out("printf 'abcdef' | head -c -2"), "abcd");
  eq(out("head -n 1 fruit.txt numbers.txt"), "==> fruit.txt <==\napple\n\n==> numbers.txt <==\n42\n");
  const r = run("head nope");
  eq([r.stderr, r.status], ["head: cannot open 'nope' for reading: No such file or directory\n", 1]);
  eq(run("head -n x fruit.txt").stderr, "head: invalid number of lines: \u2018x\u2019\n");
  eq(out("head -c 1K access.log | wc -c"), "1024\n");
});
test("tail counts, +N and errors", () => {
  eq(out("printf 'a\\nb\\nc\\n' | tail -n 2"), "b\nc\n");
  eq(out("printf 'a\\nb\\nc\\n' | tail -n +2"), "b\nc\n");
  eq(out("printf 'abcdef' | tail -c 2"), "ef");
  eq(out("printf 'abcdef' | tail -c +5"), "ef");
  eq(out("printf 'a\\nb' | tail -n 1"), "b");
  eq(run("tail data").stderr, "tail: error reading 'data': Is a directory\n");
  eq(out("tail -f -n 1 numbers.txt"), "15\n");
});
test("yes | head stops yes through SIGPIPE", () => {
  const r = run("yes | head -n 3");
  eq([r.stdout, r.status], ["y\ny\ny\n", 0]);
  eq(out("yes a b | head -n 1"), "a b\n");
  eq(r.trace[0].cmd, "yes");
});

/* ---- split, csplit ---- */
test("split by lines, bytes and chunks", () => {
  const sh = shell();
  sh.run("split -l 5 fruit.txt");
  eq(sh.run("echo x*").stdout, "xaa xab xac\n");
  eq(sh.fs.read("xac"), "cherry\nkiwi\n");
  sh.run("split -b 4 -d numbers.txt n");
  eq(sh.fs.read("n00"), "42\n7");
  sh.run("printf 'xxxxxxxxxx' > ten; split -n 3 ten c");
  eq([sh.fs.read("caa"), sh.fs.read("cab"), sh.fs.read("cac")], ["xxxx", "xxx", "xxx"]);
  eq(sh.run("split -n l/2/2 fruit.txt").stdout, "fig\napple\ngrape\ncherry\nkiwi\n");
  const r = sh.run("split -l 1 -b 2 fruit.txt");
  eq([r.stderr, r.status], ["split: cannot split in more than one way\nTry 'split --help' for more information.\n", 1]);
  eq(sh.run("split --verbose -l 6 fruit.txt q").stdout, "creating file 'qaa'\ncreating file 'qab'\n");
});
test("split widens suffixes past xyz", () => {
  const sh = shell();
  sh.run("for i in {1..680}; do echo $i; done | split -l 1");
  ok(sh.fs.exists("xyz") && sh.fs.exists("xzaaa") && sh.fs.exists("xzaad"), "xyz then xzaaa");
});
test("csplit by line number, regexp and repeat", () => {
  const sh = shell();
  eq(sh.run("csplit numbers.txt 4 8").stdout, "8\n11\n9\n");
  eq(sh.fs.read("xx01"), "3\n100\n56\n7\n");
  const r = sh.run("csplit numbers.txt /999/");
  eq([r.stdout, r.stderr, r.status], ["28\n", "csplit: \u2018/999/\u2019: match not found\n", 1]);
  ok(!sh.fs.exists("xx00") || sh.fs.read("xx00") === "42\n7\n19\n", "files removed after an error");
  const k = shell();
  eq(k.run("csplit -s -f part numbers.txt '/7/' '{1}'").stdout, "");
  eq(k.fs.read("part01"), "7\n19\n3\n100\n56\n");
});

/* ---- wc ---- */
test("wc counts and column widths", () => {
  eq(out("wc fruit.txt"), "12 12 77 fruit.txt\n");
  eq(out("wc -l fruit.txt"), "12 fruit.txt\n");
  eq(out("cat fruit.txt | wc"), "     12      12      77\n");
  eq(out("cat fruit.txt | wc -l"), "12\n");
  eq(out("wc fruit.txt numbers.txt"), " 12  12  77 fruit.txt\n 10  10  28 numbers.txt\n 22  22 105 total\n");
  eq(out("wc --total=only fruit.txt numbers.txt"), "22 22 105\n");
  eq(out("printf 'é\\tb\\n' | wc -mcL"), "      4       5       9\n");
  const r = run("wc data");
  eq([r.stdout, r.stderr, r.status], ["      0       0       0 data\n", "wc: data: Is a directory\n", 1]);
});

/* ---- echo ---- */
test("/usr/bin/echo is the coreutils echo", () => {
  eq(out("/usr/bin/echo -e 'a\\tb\\0101\\c zzz'"), "a\tbA");
  eq(out("/usr/bin/echo a --help"), "a --help\n");
  eq(out("/usr/bin/echo -n x"), "x");
  eq(out("/usr/bin/echo -- -n"), "-- -n\n");
});

done("text-a");
