/* Unit tests for js/gnu/cmd-text-b.js:
   sort shuf uniq comm ptx tsort cut paste join tr expand unexpand numfmt seq factor tee
   Run: scratchpad/jsnode /w/tests/gnu/text-b.test.js
   Expected outputs were checked against GNU coreutils 9.11 on Fedora (LC_ALL=C.UTF-8);
   tests/gnu/cases/text-b.txt compares many more lines with the real tools. */
"use strict";
const { GNUSH, run, shell, test, eq, ok, has, done } = require("./load.js");

const CMDS = ["sort", "shuf", "uniq", "comm", "ptx", "tsort", "cut", "paste", "join", "tr", "expand", "unexpand", "numfmt", "seq", "factor", "tee"];
const out = (line, opts) => run(line, opts).stdout;

/* ---------- registry, help, version, man ---------- */
test("every command is registered as a coreutils program with flags", () => {
  for (const c of CMDS) {
    const d = GNUSH.commands[c];
    ok(d, c + " is registered");
    eq(d.pkg, "coreutils", c);
    ok(typeof d.summary === "string" && d.summary.length > 5, c + " summary");
    ok(/^[a-z]+ /.test(d.usage), c + " usage");
    ok(GNUSH.programs[c] === d, c + " is a program, not a builtin");
  }
});
test("--help runs cleanly for every command", () => {
  for (const c of CMDS) {
    const r = run(c + " --help");
    eq(r.status, 0, c);
    eq(r.stderr, "", c);
    has(r.stdout, "Usage: " + c, c);
  }
});
test("--version prints GNU coreutils text", () => {
  for (const c of CMDS) {
    const r = run(c + " --version");
    eq(r.status, 0, c);
    has(r.stdout, c + " (GNU coreutils) ", c);
    has(r.stdout, "Written by ", c);
  }
});
test("man pages render from the registry", () => {
  for (const c of CMDS) {
    const m = GNUSH.manPage(c);
    has(m, "NAME", c);
    has(m, "SYNOPSIS", c);
  }
  has(GNUSH.manPage("sort"), "--numeric-sort");
});
test("tab completion offers long flags", () => {
  const sh = shell();
  eq(sh.complete("sort --num").candidates, ["--numeric-sort"]);
  ok(sh.complete("numfmt --t").candidates.indexOf("--to") >= 0);
  ok(sh.complete("cut --comp").candidates.indexOf("--complement") >= 0);
});
test("explain annotates flags from the dictionaries", () => {
  const ex = GNUSH.explain("uniq -c");
  const f = ex.find((t) => t.text === "-c");
  eq(f.kind, "flag");
  has(f.note, "number of occurrences");
});

/* ---------- sort ---------- */
test("sort basics", () => {
  eq(out("printf 'b\\na\\nc\\n' | sort"), "a\nb\nc\n");
  eq(out("printf 'b\\na\\nc\\n' | sort -r"), "c\nb\na\n");
  eq(out("sort -n numbers.txt"), "3\n7\n7\n15\n19\n23\n42\n56\n88\n100\n");
  eq(out("sort -u fruit.txt"), "apple\nbanana\ncherry\ndate\nelderberry\nfig\ngrape\nkiwi\n");
  eq(out("printf 'no newline' | sort"), "no newline\n");
});
test("sort keys, separators and per-key options", () => {
  eq(out("sort -t, -k2,2n people.csv").split("\n").slice(0, 3), ["name,age,city,dept", "Elena,23,Madrid,Marketing", "Noah,25,Austin,Marketing"]);
  eq(out("printf '2 b\\n1 a\\n2 a\\n' | sort -k1,1n -k2r"), "1 a\n2 b\n2 a\n");
  eq(out("printf 'x   b\\ny a\\nz  c\\n' | sort -k2"), "x   b\nz  c\ny a\n");
  eq(out("printf 'x   b\\ny a\\nz  c\\n' | sort -k2b"), "y a\nx   b\nz  c\n");
  eq(out("printf 'a:xx3b:1\\nb:xx1a:2\\nc:xx2c:0\\n' | sort -t: -k2.3,2.3n"), "b:xx1a:2\nc:xx2c:0\na:xx3b:1\n");
});
test("sort -n -g -h -M -V orderings", () => {
  eq(out("printf '10\\n9\\n-1\\n-10\\n0\\n-0\\n+5\\n1.5\\n.5\\nabc\\n' | sort -n"), "-10\n-1\n+5\n-0\n0\nabc\n.5\n1.5\n9\n10\n");
  eq(out("printf '1e3\\n2\\ninf\\n-inf\\nnan\\nabc\\n' | sort -g"), "abc\nnan\n-inf\n2\n1e3\ninf\n");
  eq(out("printf '1K\\n2M\\n500\\n1G\\n3k\\n' | sort -h"), "500\n1K\n3k\n2M\n1G\n");
  eq(out("printf 'Mar\\njan\\nFeb\\nxyz\\n' | sort -M"), "xyz\njan\nFeb\nMar\n");
  eq(out("printf 'file10\\nfile2\\nfile1\\n' | sort -V"), "file1\nfile2\nfile10\n");
});
test("sort -f -d -s -u and last-resort byte order", () => {
  eq(out("printf 'b\\nB\\na\\nA\\n' | sort"), "A\nB\na\nb\n");
  eq(out("printf 'b\\nB\\na\\nA\\n' | sort -f"), "A\na\nB\nb\n");
  eq(out("printf 'b\\nB\\na\\nA\\n' | sort -fu"), "a\nb\n");
  eq(out("printf 'x 1\\ny 1\\nz 01\\n' | sort -k2n -u"), "x 1\n");
  eq(out("printf 'b 1\\na 1\\n' | sort -s -k2,2"), "b 1\na 1\n");
  eq(out("printf 'é\\ne\\nz\\nÉ\\n' | sort"), "e\nz\nÉ\né\n");
});
test("sort -c, -C, -m, -o, -z", () => {
  const r = run("printf 'b\\na\\n' | sort -c");
  eq([r.status, r.stderr], [1, "sort: -:2: disorder: a\n"]);
  eq(run("printf 'b\\na\\n' | sort -C").status, 1);
  eq(run("printf 'b\\na\\n' | sort -C").stderr, "");
  eq(out("printf 'a\\nc\\n' > s1; printf 'b\\nd\\n' > s2; sort -m s1 s2"), "a\nb\nc\nd\n");
  eq(out("sort -o fruit.txt fruit.txt; sort -c fruit.txt && echo sorted"), "sorted\n");
  eq(out("printf 'b\\0a\\0' | sort -z | tr '\\0' ,"), "a,b,");
});
test("sort errors use GNU wording and status 2", () => {
  const cases = [
    ["sort nope", "sort: cannot read: nope: No such file or directory\n"],
    ["sort data", "sort: read failed: data: Is a directory\n"],
    ["sort -k0 fruit.txt", "sort: field number is zero: invalid field specification ‘0’\n"],
    ["sort -k1x fruit.txt", "sort: stray character in field spec: invalid field specification ‘1x’\n"],
    ["sort -t ab fruit.txt", "sort: multi-character tab ‘ab’\n"],
    ["sort -gn fruit.txt", "sort: options '-gn' are incompatible\n"],
    ["sort -c fruit.txt numbers.txt", "sort: extra operand 'numbers.txt' not allowed with -c\n"],
  ];
  for (const [line, err] of cases) {
    const r = run(line);
    eq(r.stderr, err, line);
    eq(r.status, 2, line);
  }
});
test("sort -R groups equal keys and keeps every line", () => {
  const r = out("sort -R fruit.txt");
  const lines = r.trim().split("\n");
  eq(lines.slice().sort().join(","), out("sort fruit.txt").trim().split("\n").join(","));
  // identical lines are adjacent
  const seen = new Set();
  let prev = null;
  for (const l of lines) { if (l !== prev) { ok(!seen.has(l), "group of " + l + " is split"); seen.add(l); } prev = l; }
});

/* ---------- shuf ---------- */
test("shuf permutes, is repeatable, and honours -n -i -e -r", () => {
  const a = out("shuf -i 1-20"), b = out("shuf -i 1-20");
  eq(a, b, "same command, same order");
  eq(a.trim().split("\n").map(Number).sort((x, y) => x - y).join(","), Array.from({ length: 20 }, (_, i) => i + 1).join(","));
  ok(a !== out("seq 20"), "looks shuffled");
  eq(out("shuf -n 3 -e a b c d e").split("\n").length, 4);
  eq(out("shuf -r -n 4 -e x"), "x\nx\nx\nx\n");
  eq(out("shuf -n 0 -e a b"), "");
  eq(out("shuf -i 3-2"), "");
});
test("shuf errors", () => {
  eq(run("shuf -i 5-1").stderr, "shuf: invalid input range: ‘5-1’\n");
  eq(run("shuf -e -i 1-3").stderr, "shuf: cannot combine -e and -i options\nTry 'shuf --help' for more information.\n");
  eq(run("shuf -r < /dev/null").stderr, "shuf: no lines to repeat\n");
});
test("an endless producer stops at the pipe cap", () => {
  const r = run("shuf -r -e a | uniq -c");
  eq(r.status, 0);
  ok(/^ +\d+ a\n$/.test(r.stdout), r.stdout);
  const s = run("seq 1 inf | tr -d 0-9 | uniq -c");
  ok(/^ +\d+ \n$/.test(s.stdout), s.stdout);
});

/* ---------- uniq ---------- */
test("uniq modes", () => {
  eq(out("sort fruit.txt | uniq -c").split("\n")[0], "      3 apple");
  eq(out("sort fruit.txt | uniq -d"), "apple\nbanana\ncherry\n");
  eq(out("sort fruit.txt | uniq -u"), "date\nelderberry\nfig\ngrape\nkiwi\n");
  eq(out("printf 'a\\na\\nb\\n' | uniq -D"), "a\na\n");
  eq(out("printf 'a\\na\\nb\\n' | uniq -Du"), "a\n");
  eq(out("printf 'a\\na\\nb\\nc\\nc\\n' | uniq --all-repeated=separate"), "a\na\n\nc\nc\n");
  eq(out("printf 'a\\na\\nb\\nc\\nc\\n' | uniq --group=both"), "\na\na\n\nb\n\nc\nc\n\n");
  eq(out("printf 'a\\nA\\n' | uniq -i -c"), "      2 a\n");
  eq(out("printf 'x a\\ny a\\n' | uniq -f1"), "x a\n");
  eq(out("printf 'éa\\nèa\\n' | uniq -s1 -c"), "      2 éa\n", "-s counts characters");
});
test("uniq errors", () => {
  eq(run("uniq -f x fruit.txt").stderr, "uniq: x: invalid number of fields to skip\n");
  eq(run("uniq -D -c fruit.txt").stderr, "uniq: printing all duplicated lines and repeat counts is meaningless\nTry 'uniq --help' for more information.\n");
});

/* ---------- comm ---------- */
test("comm columns, totals and order checking", () => {
  const files = { "/home/learner/c1": "a\nb\nd\n", "/home/learner/c2": "b\nc\nd\n" };
  eq(run("comm c1 c2", { files }).stdout, "a\n\t\tb\n\tc\n\t\td\n");
  eq(run("comm -12 c1 c2", { files }).stdout, "b\nd\n");
  eq(run("comm --total -3 c1 c2", { files }).stdout, "a\n\tc\n1\t1\t2\ttotal\n");
  eq(run("comm --output-delimiter=:: c1 c2", { files }).stdout, "a\n::::b\n::c\n::::d\n");
  const r = run("printf 'a\\nc\\nb\\nd\\n' > u1; printf 'b\\nc\\ne\\n' > u2; comm u1 u2");
  eq(r.stderr, "comm: file 1 is not in sorted order\ncomm: input is not in sorted order\n");
  eq(r.status, 1);
});

/* ---------- ptx ---------- */
test("ptx default (dumb terminal) layout", () => {
  eq(out("echo 'the quick brown fox' | ptx"),
    "                           the quick   brown fox\n" +
    "                     the quick brown   fox\n" +
    "                                 the   quick brown fox\n" +
    "                                       the quick brown fox\n");
  const p = out("ptx poem.txt").split("\n");
  eq(p[0], "          /That perches in the soul,   And sings the tune without the/");
});
test("ptx roff, TeX and auto references", () => {
  eq(out("printf 'a b\\nc d\\n' | ptx -G"), '.xx "" "" "a b" ""\n.xx "" "a" "b" ""\n.xx "" "" "c d" ""\n.xx "" "c" "d" ""\n');
  has(out("ptx -T poem.txt"), "\\xx {}{That perches in the soul,}{And}{ sings the tune without the}{}");
  has(out("ptx -A poem.txt"), "poem.txt:3:");
});

/* ---------- tsort ---------- */
test("tsort orders and reports loops", () => {
  eq(out("printf 'a b\\nb c\\n' | tsort"), "a\nb\nc\n");
  eq(out("printf 'b c a b x x\\n' | tsort"), "a\nx\nb\nc\n");
  const r = run("printf 'a b b a c d\\n' | tsort");
  eq(r.stdout, "c\nd\na\nb\n");
  eq(r.stderr, "tsort: -: input contains a loop:\ntsort: a\ntsort: b\n");
  eq(r.status, 1);
  eq(run("printf 'a b c\\n' | tsort").stderr, "tsort: -: input contains an odd number of tokens\n");
});

/* ---------- cut ---------- */
test("cut fields, characters and bytes", () => {
  eq(out("cut -d, -f1,3 people.csv").split("\n")[1], "Ana,Monterrey");
  eq(out("cut -d, --complement -f2-3 people.csv").split("\n")[1], "Ana,Engineering");
  eq(out("printf 'abcdef\\n' | cut -c2-4"), "bcd\n");
  eq(out("printf 'éab\\n' | cut -c1"), "é\n");
  eq(out("printf 'éab\\n' | cut -b1-2"), "é\n");
  eq(out("printf 'abcdef\\n' | cut -c1-2,4-5 --output-delimiter=:"), "ab:de\n");
  eq(out("printf 'a:b\\nnone\\n' | cut -s -d: -f2"), "b\n");
  eq(out("printf 'a:b\\nnone\\n' | cut -d: -f2"), "b\nnone\n");
});
test("cut errors", () => {
  eq(run("cut fruit.txt").stderr, "cut: you must specify a list of bytes, characters, or fields\nTry 'cut --help' for more information.\n");
  eq(run("cut -f0 fruit.txt").stderr, "cut: fields are numbered from 1\nTry 'cut --help' for more information.\n");
  eq(run("cut -f3-1 fruit.txt").stderr, "cut: invalid decreasing range\nTry 'cut --help' for more information.\n");
  eq(run("cut -d: -c1 fruit.txt").stderr, "cut: an input delimiter makes sense\n\tonly when operating on fields\nTry 'cut --help' for more information.\n");
});

/* ---------- paste ---------- */
test("paste parallel and serial", () => {
  const files = { "/home/learner/p1": "a\nb\n", "/home/learner/p2": "x\ny\nz\n" };
  eq(run("paste p1 p2", { files }).stdout, "a\tx\nb\ty\n\tz\n");
  eq(run("paste p2 p1", { files }).stdout, "x\ta\ny\tb\nz\t\n");
  eq(run("paste -d ',;' p1 p2 p2", { files }).stdout, "a,x;x\nb,y;y\n,z;z\n");
  eq(run("paste -s p1 p2 /dev/null", { files }).stdout, "a\tb\nx\ty\tz\n\n");
  eq(out("seq 1 7 | paste - - -"), "1\t2\t3\n4\t5\t6\n7\t\t\n");
  eq(run("paste -d 'a\\' fruit.txt").stderr, "paste: delimiter list ends with an unescaped backslash: a\\\n");
});

/* ---------- join ---------- */
test("join pairs, unpaired lines and formats", () => {
  const files = { "/home/learner/j1": "1 apple\n2 banana\n3 cherry\n", "/home/learner/j2": "1 red\n3 dark red\n4 green\n" };
  eq(run("join j1 j2", { files }).stdout, "1 apple red\n3 cherry dark red\n");
  eq(run("join -a1 -a2 j1 j2", { files }).stdout, "1 apple red\n2 banana\n3 cherry dark red\n4 green\n");
  eq(run("join -v2 j1 j2", { files }).stdout, "4 green\n");
  eq(run("join -o auto -a1 -a2 -e NONE j1 j2", { files }).stdout, "1 apple red\n2 banana NONE\n3 cherry dark\n4 NONE green\n");
  eq(run("join -a2 -o 0,1.2,2.2 -e - j1 j2", { files }).stdout, "1 apple red\n3 cherry dark\n4 - green\n");
  eq(out("printf 'a,1\\nb,2\\n' > k1; printf 'x,a\\ny,b\\n' > k2; join -t, -2 2 k1 k2"), "a,1,x\nb,2,y\n");
  eq(out("printf 'id name\\n1 ana\\n' > h1; printf 'id age\\n1 34\\n' > h2; join --header h1 h2"), "id name age\n1 ana 34\n");
});
test("join order checking", () => {
  const r = run("printf 'x 1\\na 2\\n' > a; printf 'a  b  \\nc d\\n' > b; join -a1 -a2 a b");
  eq(r.stdout, "a b\nc d\nx 1\na 2\n");
  eq(r.stderr, "join: a:2: is not sorted: a 2\njoin: input is not in sorted order\n");
  eq(r.status, 1);
  eq(run("join -a 3 fruit.txt fruit.txt").stderr, "join: invalid file number: ‘3’\n");
});

/* ---------- tr ---------- */
test("tr translate, delete, squeeze, complement", () => {
  eq(out("echo hello | tr a-z A-Z"), "HELLO\n");
  eq(out("echo HELLO | tr '[:upper:]' '[:lower:]'"), "hello\n");
  eq(out("echo hello | tr -s l"), "helo\n");
  eq(out("echo 'a  b   c' | tr -s ' ' _"), "a_b_c\n");
  eq(out("echo hello | tr -c a-z X"), "helloX");
  eq(out("echo hello world | tr -cd 'a-z\\n'"), "helloworld\n");
  eq(out("echo hello | tr -ds l o"), "heo\n");
  eq(out("echo abc | tr -t abc xy"), "xyc\n");
  eq(out("echo abcdef | tr a-f '[x*2]y'"), "xxyyyy\n");
  eq(out("echo é | tr é e"), "ee\n", "tr works on bytes");
});
test("tr keeps binary data as bytes", () => {
  const r = run("tr -d '\\000' < photos/cat.jpg | tr -dc 'A-Za-z' | tr -d a-z | tr -d A-Z");
  eq(r.status, 0);
  eq(r.stdout, "");
});
test("tr errors", () => {
  eq(run("tr").stderr, "tr: missing operand\nTry 'tr --help' for more information.\n");
  eq(run("tr a").stderr, "tr: missing operand after ‘a’\nTwo strings must be given when translating.\nTry 'tr --help' for more information.\n");
  eq(run("tr z-a x").stderr, "tr: range-endpoints of 'z-a' are in reverse collating sequence order\n");
  eq(run("tr a '[:digit:]'").stderr, "tr: when translating, the only character classes that may appear in\nstring2 are 'upper' and 'lower'\n");
  eq(run("echo abc | tr a-z '[:upper:]'").stderr, "tr: misaligned [:upper:] and/or [:lower:] construct\n");
});

/* ---------- expand / unexpand ---------- */
test("expand tab stops", () => {
  eq(out("printf 'a\\tb\\n' | expand"), "a       b\n");
  eq(out("printf 'a\\tb\\tc\\td\\n' | expand -t 2,+4"), "a b   c   d\n");
  eq(out("printf 'a\\tb\\tc\\td\\n' | expand -t 2,/4"), "a b c   d\n");
  eq(out("printf 'a\\tb\\tc\\td\\n' | expand -t 2,5"), "a b  c d\n");
  eq(out("printf 'a\\tb\\n' | expand -3"), "a  b\n");
  eq(out("printf '  \\tx\\ty\\n' | expand -i"), "        x\ty\n");
  eq(run("expand -t 4,2 src/Makefile").stderr, "expand: tab sizes must be ascending\n");
});
test("unexpand", () => {
  eq(out("printf '        a       b\\n' | unexpand"), "\ta       b\n");
  eq(out("printf 'a       b       c\\n' | unexpand -a"), "a\tb\tc\n");
  eq(out("printf 'a b    c\\n' | unexpand -a -t 4"), "a b\t   c\n");
  eq(out("printf '        a        b\\n' | unexpand --first-only -t 4"), "\t\ta        b\n");
  eq(out("expand src/Makefile | unexpand"), GNUSH.seedManifest().find((e) => e.path === "/home/learner/src/Makefile").data);
});

/* ---------- numfmt ---------- */
test("numfmt scaling", () => {
  eq(out("numfmt --to=si 1500 1000 999 12345 1000000"), "1.5k\n1.0k\n999\n13k\n1.0M\n");
  eq(out("numfmt --to=iec 1536 1025 1023 1048576"), "1.5K\n1.1K\n1023\n1.0M\n");
  eq(out("numfmt --to=iec-i 4096"), "4.0Ki\n");
  eq(out("numfmt --from=si 1K 1.5M"), "1000\n1500000\n");
  eq(out("numfmt --from=auto 1Ki 1K"), "1024\n1000\n");
  eq(out("numfmt --to=si --round=down 1999"), "1.9k\n");
  eq(out("numfmt --format=%010f 1234"), "0000001234\n");
  eq(out("numfmt --format='%.2f' 3.14159"), "3.15\n");
  eq(out("echo 'a 1000 x' | numfmt --to=si --field=2"), "a 1.0k x\n");
  eq(out("numfmt --header --to=si <<< $'size\\n1000'"), "size\n1.0k\n");
});
test("numfmt invalid input modes", () => {
  const a = run("numfmt 1 x 3");
  eq([a.stdout, a.stderr, a.status], ["1\n", "numfmt: invalid number: ‘x’\n", 2]);
  const w = run("numfmt --invalid=warn 1 x 3");
  eq([w.stdout, w.status], ["1\nx\n3\n", 0]);
  eq(run("numfmt --invalid=fail 1 x").status, 2);
  eq(run("numfmt 1K").stderr, "numfmt: rejecting suffix in input: ‘1K’ (consider using --from)\n");
});

/* ---------- seq ---------- */
test("seq formats", () => {
  eq(out("seq 3"), "1\n2\n3\n");
  eq(out("seq 5 1"), "");
  eq(out("seq -w 8 10"), "08\n09\n10\n");
  eq(out("seq 0 0.1 0.3"), "0.0\n0.1\n0.2\n0.3\n");
  eq(out("seq -s, 1 5"), "1,2,3,4,5\n");
  eq(out("seq -f %03g 1 3"), "001\n002\n003\n");
  eq(out("seq 10 -3 1"), "10\n7\n4\n1\n");
  eq(out("seq -3 -1"), "-3\n-2\n-1\n");
  eq(out("seq 18446744073709551615 18446744073709551617"), "18446744073709551615\n18446744073709551616\n18446744073709551617\n");
  eq(out("seq 0 0.000001 0.000003"), "0.000000\n0.000001\n0.000002\n0.000003\n");
});
test("seq errors", () => {
  eq(run("seq 1 0 5").stderr, "seq: invalid Zero increment value: ‘0’\nTry 'seq --help' for more information.\n");
  eq(run("seq -f %d 1").stderr, "seq: format ‘%d’ has unknown %d directive\n");
  eq(run("seq").status, 1);
});

/* ---------- factor ---------- */
test("factor", () => {
  eq(out("factor 12 1 0 97 600851475143 18446744073709551617"),
    "12: 2 2 3\n1:\n0:\n97: 97\n600851475143: 71 839 1471 6857\n18446744073709551617: 274177 67280421310721\n");
  eq(out("factor -h 8 12 1024"), "8: 2^3\n12: 2^2 3\n1024: 2^10\n");
  eq(out("echo 6 8 | factor"), "6: 2 3\n8: 2 2 2\n");
  const r = run("factor x 6");
  eq([r.stdout, r.stderr, r.status], ["6: 2 3\n", "factor: ‘x’ is not a valid positive integer\n", 1]);
});
test("factor products of random primes", () => {
  const primes = [2n, 3n, 101n, 65537n, 4294967291n, 1000000007n, 998244353n];
  const rnd = GNUSH.prng(42);
  for (let k = 0; k < 15; k++) {
    const fs = [];
    let n = 1n;
    for (let j = 0; j < 3; j++) { const p = primes[Math.floor(rnd() * primes.length)]; fs.push(p); n *= p; }
    fs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    eq(out("factor " + n), n + ": " + fs.join(" ") + "\n");
  }
});

/* ---------- tee ---------- */
test("tee writes standard output and files", () => {
  const sh = shell();
  eq(sh.run("echo hi | tee t1 t2").stdout, "hi\n");
  eq(sh.fs.read("t1"), "hi\n");
  eq(sh.fs.read("t2"), "hi\n");
  sh.run("echo more | tee -a t1");
  eq(sh.fs.read("t1"), "hi\nmore\n");
  const r = sh.run("echo x | tee data");
  eq([r.stdout, r.stderr, r.status], ["x\n", "tee: data: Is a directory\n", 1]);
});

/* ---------- pipelines and trace ---------- */
test("pipeline trace shows each stage", () => {
  const r = run("sort fruit.txt | uniq -c | sort -rn | head -n 1 2>/dev/null; true");
  const cmds = r.trace.map((t) => t.cmd);
  ok(cmds.indexOf("uniq") >= 0 && cmds.indexOf("sort") >= 0);
  const u = r.trace.find((t) => t.cmd === "uniq");
  has(u.stdout, "      3 apple");
});

/* ---------- regressions found by tests/gnu/cases/text-b-adv.txt ---------- */
test("ptx -G with a gap wider than the line stops (GNU loops forever)", () => {
  const r = run("printf 'x,y z\\nab,cd ef\\n' | ptx -G -g 50");
  eq(r.status, 0);
  has(r.stdout, '.xx "" "" "x,y z" ""');
});
test("huge widths stop at the output cap instead of failing", () => {
  for (const line of ["numfmt --padding=1000000000 1", "seq -f %.1000000000f 1", "printf 'a\\tb\\n' | expand -t 1000000000", "ptx -w 1000000000 poem.txt"]) {
    const r = run(line);
    ok(!/sandbox(:| error)/.test(r.stderr) || /output stopped/.test(r.stderr), line + ": " + r.stderr);
  }
  eq(out("seq -f %.1000g 1 2"), "1\n2\n");
});
test("binary bytes stay bytes in tr", () => {
  eq(out("printf 'a\\xffb\\x80\\n' | tr '\\377\\200' 'XY'"), "aXbY\n");
});
test("tr does not permute options after operands", () => {
  const r = run("echo abc | tr --delete a --squeeze-repeats");
  has(r.stderr, "tr: extra operand ‘--squeeze-repeats’");
  eq(r.status, 1);
});
test("comm - - reads standard input once", () => {
  const r = run("comm - - <<< a");
  eq([r.stdout, r.stderr, r.status], ["a\n", "comm: -: No such file or directory\n", 1]);
});
test("numfmt keeps a missing final newline and drops the sign of zero", () => {
  eq(out("printf '1000\\n2000' | numfmt --to=si"), "1.0k\n2.0k");
  eq(out("numfmt -- -0 -0.0"), "0\n0.0\n");
});
test("cut: empty --output-delimiter is NUL; empty complement prints empty lines", () => {
  eq(out("printf 'a\\tb\\n' | cut -f1,2 --output-delimiter="), "a\0b\n");
  eq(out("printf 'a:b\\nq\\n' | cut -d: -f1- --complement"), "\n\n");
  eq(out("printf 'a:b\\nq\\n' | cut -d: -f1- --complement -s"), "");
});
test("quote() escapes backslashes; directory read errors use each program's wording", () => {
  has(run("printf 'b\\n' | sort -t '\\t'").stderr, "sort: multi-character tab ‘\\\\t’");
  eq(run("uniq data").stderr, "uniq: error reading 'data': Is a directory\n");
  eq(run("join data fruit.txt").stderr, "join: read error: Is a directory\n");
  eq(run("tsort data").stderr, "tsort: data: read error: Is a directory\n");
  const p = run("paste data fruit.txt");
  has(p.stdout, "\tapple\n");
  eq([p.stderr, p.status], ["paste: data: Is a directory\n", 1]);
});
test("factor splits standard input at blanks and newlines only", () => {
  const r = run("printf '10\\t20\\v30\\n' | factor");
  eq(r.stdout, "10: 2 5\n");
  has(r.stderr, "‘20\\v30’ is not a valid positive integer");
});

done("text-b");
