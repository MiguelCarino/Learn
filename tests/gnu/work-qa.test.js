/* Adversarial QA tests for js/gnu/cmd-work.js. Each expected output was
   compared with the real program on Fedora (C.UTF-8, TZ=UTC): bc 1.08.2,
   units 2.27, datamash 1.9, recutils 1.9, GNU ed, stow 2.4.1, gcal 4.1,
   util-linux cal/fdisk 2.42, sharutils 4.15.2, groff 1.24.1, diction 1.13,
   parallel 20261022, gnupg 2.4, parted 3.7, mtools, xorriso 1.5.8,
   ghostscript 10.07. The rest are crash and runaway checks.
   Run: scratchpad/jsnode /w/tests/gnu/work-qa.test.js */
"use strict";
const { shell, test, eq, ok, has, done } = require("./load.js");

const R = (line, opts) => shell(Object.assign({ interactive: false, env: { TZ: "UTC", LC_ALL: "C.UTF-8" } }, opts || {})).run(line);
const out = (line, opts) => R(line, opts).stdout;
const err = (line, opts) => R(line, opts).stderr;
function withFiles(files, sizes) {
  const sh = shell({ interactive: false, env: { TZ: "UTC", LC_ALL: "C.UTF-8" } });
  sh.fs.mkdir("/tmp/qa", { parents: true });
  sh.run("cd /tmp/qa");
  for (const k in files || {}) { sh.fs.mkdir(("/tmp/qa/" + k).replace(/\/[^/]*$/, ""), { parents: true }); sh.fs.write("/tmp/qa/" + k, files[k]); }
  for (const k in sizes || {}) { const n = sh.fs.write("/tmp/qa/" + k, ""); n.size = sizes[k]; }
  return sh;
}

/* ---- bc / dc ---- */
test("bc: 68 digits and a backslash per line, dc 69", () => {
  const l = out("echo 'scale=100; 4*a(1)' | bc -l").split("\n");
  eq(l[0], "3.141592653589793238462643383279502884197169399375105820974944592307\\");
  eq(out("echo " + "9".repeat(68) + " | bc"), "9".repeat(68) + "\n");
  eq(out("echo " + "9".repeat(69) + " | bc"), "9".repeat(68) + "\\\n9\n");
  eq(out("echo '" + "9".repeat(69) + " p' | dc"), "9".repeat(69) + "\n");
  eq(out("echo '" + "9".repeat(70) + " p' | dc"), "9".repeat(69) + "\\\n9\n");
});
test("bc: syntax errors keep status 0; bad options print usage on stdout", () => {
  const r = R("echo '1+' | bc");
  eq(r.status, 0);
  eq(r.stderr, "(standard_in) 2: syntax error\n");
  const b = R("bc -x");
  eq(b.status, 1);
  eq(b.stderr, "bc: invalid option -- 'x'\n");
  has(b.stdout, "usage: bc [options] [file ...]\n");
  has(b.stdout, "\nPlease report bugs to <bug-bc@gnu.org>\n");
});
test("bc: void functions, ibase up to 36, clamped digits, GNU messages", () => {
  eq(out("echo 'define void p() { print \"hi\\n\" }; p()' | bc"), "hi\n");
  eq(out("echo 'XYZ; 9A; A.B; A' | bc"), "999\n99\n9.9\n10\n");
  eq(out("echo 'ibase=20; 10; J; 1J' | bc"), "20\n19\n39\n");
  eq(out("echo 'ibase=16; 1G; G' | bc"), "31\n16\n");
  has(err("echo 'ibase=37' | bc"), "ibase too large, set to 36\n");
  has(err("echo 'a[-1]' | bc"), "Array a subscript out of bounds.\n");
  eq(err("echo 'break' | bc"), "(standard_in) 1: Break outside a for/while\n");
  eq(err("echo 'continue' | bc"), "(standard_in) 1: Continue outside a for\n");
});
test("dc: a missing file is reported and the rest still runs", () => {
  const sh = withFiles({ "f.dc": "3 4 * p\n" });
  const r = sh.run("dc nosuch f.dc");
  eq(r.stdout, "12\n");
  eq(r.stderr, "dc: Could not open file nosuch\n");
  eq(r.status, 0);
});
test("bc/dc: huge numbers stop with a message instead of exhausting memory", () => {
  const t = Date.now();
  has(err("echo '1000000 k 2 v p' | dc"), "dc: sandbox: numbers longer than 200000 digits");
  eq(err("echo '[lax]sa lax' | dc"), "dc: sandbox: too many steps (an endless loop?)\n");
  eq(out("echo 'scale=100000; 1/3' | bc | wc -c"), "102942\n");
  ok(Date.now() - t < 20000, "fast enough");
});

/* ---- units ---- */
test("units: unit lists like ft;in and hr;min", () => {
  eq(out("units '1.75 m' 'ft;in'"), "\t5 ft + 8.8976378 in\n");
  eq(out("units -t '1.75 m' 'ft;in'"), "5;8.8976378\n");
  eq(out("units mile 'ft;in'"), "\t5280 ft\n");
  eq(out("units -t mile 'ft;in'"), "5280\n");
  eq(out("units -t '100 min' 'hr;min'"), "1;40\n");
  eq(out("units -t '30 min' 'hr;min'"), "0;30\n");
  eq(out("units '1 hour + 1 s' 'hr;min;sec'"), "\t1 hr + 1 sec\n");
  eq(out("units -t '1 hour + 1 s' 'hr;min;sec'"), "1;0;1\n");
  eq(out("units '5.5 ft' 'm;cm'"), "\t1 m + 67.64 cm\n");
  eq(out("units -v '1.75 m' 'ft;in'"), "\t1.75 m = 5 ft + 8.8976378 in\n");
  eq(out("units '0 m' 'ft;in'"), "\t0 in\n");
  eq(out("units -t '0 m' 'ft;in'"), "0;0\n");
  eq(out("units mile ';ft'"), "Error: blank unit not allowed\n");
  eq(out("units kg 'ft;in'"), "conformability error\n\t1 kg\n\t0.3048 m\n");
});

/* ---- datamash ---- */
test("datamash: per-line operations", () => {
  const sh = withFiles({ "p.tsv": "1.5\n-2.5\n2.5\n-0.4\n", "h.tsv": "ab\nhello world\n", "d.tsv": "/a/b.txt\nc\n/x/\n/\n" });
  eq(sh.run("datamash round 1 floor 1 ceil 1 trunc 1 frac 1 < p.tsv").stdout, "2\t1\t2\t1\t0.5\n-3\t-3\t-2\t-2\t-0.5\n3\t2\t3\t2\t0.5\n0\t-1\t0\t0\t-0.4\n");
  eq(sh.run("datamash md5 1 sha1 1 base64 1 < h.tsv").stdout.split("\n")[0], "187ef4436122d1cc2f40dc2b92f0eba0\tda23614e02469a0d7c7bd1bdab5c9c474b1904dc\tYWI=");
  eq(sh.run("datamash basename 1 dirname 1 < d.tsv").stdout, "b.txt\t/a\nc\t.\nx\t/\n/\t/\n");
  eq(sh.run("datamash round 1 sum 2 < p.tsv").stderr, "datamash: conflicting operation found: expecting line operations, but found groupby operation ‘sum’\n");
});
test("datamash: pair operations, --full, empty lines, strict numbers", () => {
  const sh = withFiles({ "p.tsv": "1\t2\n2\t4\n3\t7\n", "f.csv": "a,1,x\na,5,y\na,3,z\n", "e.tsv": "a\n\na\n", "w.tsv": " 1\n2 \n" });
  eq(sh.run("datamash pcov 1:2 ppearson 1:2 scov 1:2 dotprod 1:2 < p.tsv").stdout, "1.6666666666667\t0.99339926779878\t2.5\t31\n");
  eq(sh.run("datamash sum 1:2 < p.tsv").stderr, "datamash: operation ‘sum’ cannot use pair of fields\n");
  eq(sh.run("datamash scov 1 < p.tsv").stderr, "datamash: operation ‘scov’ requires field pairs\n");
  const f = sh.run("datamash -t, -f -g1 max 2 < f.csv");
  eq(f.stdout, "a,5,y,5\n");
  eq(f.stderr, "datamash: Using -f/--full with non-linewise operations is deprecated and will be disabled in a future release.\n");
  eq(sh.run("datamash -t, -f -g1 last 2 < f.csv 2>/dev/null").stdout, "a,3,z,3\n");
  eq(sh.run("datamash -g 1 count 1 < e.tsv").stderr, "datamash: invalid input: field 1 requested, line 2 has only 0 fields\n");
  eq(sh.run("datamash sum 1 < w.tsv").stderr, "datamash: invalid numeric value in line 2 field 1: '2 '\n");
  eq(sh.run("datamash sum 0 < p.tsv").stderr, "datamash: invalid field '0' for operation ‘sum’\n");
});

/* ---- recutils ---- */
const BOOKS = "%rec: Book\n%key: Id\n\nId: 1\nTitle: A\nYear: 1985\nLocation: home\n\nId: 2\nTitle: B\nYear: 1983\nLocation: loaned\n\nId: 3\nTitle: C\nYear: 1987\nLocation: home\n";
test("recsel: aggregates, -G grouping and field subscripts", () => {
  const sh = withFiles({ "b.rec": BOOKS, "p.rec": "Name: Ada\nEmail: a@x\nEmail: a@y\n", "v.rec": "V: 1\n\nV: 2.5\n\nV: x\n" });
  eq(sh.run("recsel -p 'Count(Id),Sum(Year),Min(Year),Max(Year)' b.rec").stdout, "Count_Id: 3\nSum_Year: 5955\nMin_Year: 1983\nMax_Year: 1987\n");
  eq(sh.run("recsel -p 'Avg(V),Sum(V),Count(V),Min(V)' v.rec").stdout, "Avg_V: 1.16667\nSum_V: 3.5\nCount_V: 3\nMin_V: 1\n");
  eq(sh.run("recsel -G Location -p 'Location,Avg(Year):A,count(Id)' b.rec").stdout, "Location: home\nA: 1986\ncount_Id: 2\n\nLocation: loaned\nA: 1983\ncount_Id: 1\n");
  eq(sh.run("recsel -p 'Title,Count(Id)' b.rec").stdout, "Title: A\nCount_Id: 1\n\nTitle: B\nCount_Id: 1\n\nTitle: C\nCount_Id: 1\n");
  eq(sh.run("recsel -P 'Count(Id)' b.rec").stdout, "3\n");
  eq(sh.run("recsel -p Email[1] p.rec").stdout, "Email: a@y\n");
  eq(sh.run("recsel -n 0-99999999 b.rec | head -1").stdout, "Id: 1\n");
});
test("recins: untyped records go before the typed sets; files must exist", () => {
  const sh = withFiles({ "b.rec": "%rec: Book\n\nTitle: A\n" });
  sh.run("recins -f Id -v 4 b.rec");
  eq(sh.fs.read("/tmp/qa/b.rec"), "Id: 4\n\n%rec: Book\n\nTitle: A\n");
  const r = sh.run("recins -f A -v 1 new.rec");
  eq(r.status, 1);
  eq(r.stderr, "recins: error: file new.rec is not writable.\n");
});

/* ---- ed ---- */
test("ed: g// command lists continue over lines; failed s inside g is quiet", () => {
  const sh = withFiles({ "f.txt": "one\ntwo\nthree\nfour\nfive\n" });
  eq(sh.run("printf '1,$g/o/s/o/O/\\\\\\np\\nQ\\n' | ed -s f.txt").stdout, "One\ntwO\nfOur\n");
  eq(sh.run("printf 'g/o/s/o/O/\\\\\\ns/n/N/\\\\\\np\\nQ\\n' | ed -s f.txt").stdout, "ONe\ntwO\nfOur\n");
  eq(sh.run("printf 'z\\nq\\n' | ed -s f.txt").stdout, "?\n");
});
test("ed: g//s over 30000 lines is fast; regexes cannot backtrack forever", () => {
  const sh = withFiles({ "f": "a".repeat(40) + "\naaab\n" });
  let t = Date.now();
  eq(sh.run("seq 30000 > big; printf 'g/./s/$/x/\\nw\\nq\\n' | ed -s big; tail -1 big").stdout, "30000x\n");
  ok(Date.now() - t < 5000, "g//s took " + (Date.now() - t) + "ms");
  t = Date.now();
  eq(sh.run("printf ',s/\\\\(a*\\\\)*b/x/\\n,p\\nQ\\n' | ed -s f").stdout, "a".repeat(40) + "\nx\n");
  eq(sh.run("printf 'g/\\\\(a\\\\{1,\\\\}\\\\)*b/p\\nq\\n' | ed -s f").stdout, "aaab\n");
  ok(Date.now() - t < 2000, "nested repeats took " + (Date.now() - t) + "ms");
  eq(sh.run("printf 'g/^1x$/s/1/one/\\nu\\n1p\\nQ\\n' | ed -s big").stdout, "1x\n", "one undo reverts the whole g//");
});

/* ---- stow ---- */
test("stow: refolding, revert notes, help and option errors", () => {
  const sh = withFiles({ "stow/hello/bin/hello": "h\n", "stow/vim/bin/vimx": "v\n", "stow/a/bin/a": "1", "stow/b/bin/b": "1" });
  sh.run("cd stow && stow hello vim");
  const r = sh.run("cd /tmp/qa/stow && stow -v -D vim");
  eq(r.stderr, "UNLINK: bin/vimx\nUNLINK: bin/hello\nRMDIR bin\nLINK: bin => stow/hello/bin\n");
  eq(sh.fs.readlink("/tmp/qa/bin"), "stow/hello/bin");
  eq(sh.run("cd /tmp/qa/stow && stow -R -v hello").stderr, "UNLINK: bin\nLINK: bin => stow/hello/bin (reverts previous action)\n");
  const n = sh.run("stow");
  eq(n.status, 1);
  eq(n.stderr, "stow: No packages to stow or unstow\n\n");
  has(n.stdout, "stow (GNU Stow) version 2.4.1\n\nSYNOPSIS:");
  eq(sh.run("stow --help").stdout, n.stdout);
  eq(sh.run("stow -x").stderr, "Unknown option: x\n");
  has(sh.run("cd /tmp/qa/stow && stow -t /nonexistent hello").stderr, "stow: --target value '/nonexistent' is not a valid directory\n\n");
});

/* ---- cal / gcal ---- */
test("cal: argument checks and -Y spacing", () => {
  eq(err("cal 1 0"), "cal: illegal year value: use positive integer\n");
  eq(err("cal 2 2024 extra"), "cal: illegal month value: use 1-12\n");
  eq(out("cal 10000").split("\n")[0].trim(), "10000");
  eq(out("cal -Y 1 2026").split("\n")[0], "    January 2026           February 2026           March 2026     ");
});
test("gcal: -s DAY, -K weeks, -j, -i standard layout, '.' ranges, help", () => {
  eq(out("gcal -s Monday 3 2025"), "\nMarch 2025\n\nMonday          3 10 17 24 31\nTuesday         4 11 18 25   \nWednesday       5 12 19 26   \n" +
    "Thursday        6 13 20 27   \nFriday          7 14 21 28   \nSaturday     1  8 15 22 29   \nSunday       2  9 16 23 30   \n");
  eq(out("gcal -K 2 2026").split("\n").slice(-2)[0], "Week        05 06 07 08      ");
  eq(out("gcal -s1 -K 2 2026").split("\n").slice(-2)[0], "Week        05 06 07 08 09   ");
  has(out("gcal -j"), "Wednesday   336 343<350>357 364    \n");
  eq(out("gcal -i"), "\n    December 2026\n Su Mo Tu We Th Fr Sa\n        1  2  3  4  5\n  6  7  8  9 10 11 12\n 13 14 15<16>17 18 19\n 20 21 22 23 24 25 26\n 27 28 29 30 31      \n                     \n");
  const y = out("gcal -i 2026").split("\n");
  eq(y.length - 1, 43);
  eq(y[2], " ".repeat(34) + "2026");
  eq(y[5], "      January                   February                   March");
  eq(out("gcal .").split("\n").slice(2, 6).join("|"), " ".repeat(25) + "2026/2027|||     November          December          January");
  has(out("gcal .+"), "     December          January           February\n");
  has(out("gcal .-"), "     October           November          December\n");
  has(out("gcal --help"), "Usage:  gcal [-|/{[?|h|??|hh|L|V]|{CDFIPHKNORSXbcfijnpqrsuv}}] [[MM] [YYYY]]\n");
  has(err("gcal -s xyz"), "gcal: option with invalid argument -- sxyz\n");
  eq(R("gcal -H no").status, 0);
});

/* ---- sharutils ---- */
test("uuencode/uudecode/unshar: GNU error texts and output order", () => {
  eq(err("uuencode nosuch x"), "uuencode fatal error:\nfserr 2 (No such file or directory) performing 'freopen of stdin' on nosuch\n");
  eq(err("echo junk | uudecode"), "uudecode fatal error:\nstandard input: Invalid or missing 'begin' line\n");
  eq(err("printf 'begin 644 x\\n#86)C\\n' | uudecode"), "uudecode fatal error:\nstandard input: Short file");
  eq(err("printf 'begin 644 x\\n#86)C\\n`\\n' | uudecode"), "uudecode fatal error:\nstandard input: No `end' line");
  const sh = withFiles({ "a.txt": "A\n" });
  sh.run("shar -q a.txt > s.shar");
  eq(sh.run("unshar s.shar | cat").stdout.split("\n").slice(-2).join("|"), "s.shar:|");
  eq(sh.run("unshar s.shar | cat").stdout.split("\n")[1], "x - SKIPPING a.txt (file already exists)");
  eq(sh.run("echo garbage > g; unshar g; echo $?").stdout, "0\n");
  eq(sh.run("unshar nosuch").stderr, "fs error 2 (No such file or directory) stat-ing nosuch\n");
  eq(sh.run("unshar nosuch").status, 66);
});

/* ---- groff ---- */
test("groff: .ll, kept spaces, registers, macros, tbl, glyphs, errors", () => {
  eq(out("printf '.ll 3i\\nthe quick brown fox jumps over the lazy dog and more words here\\n.ll +5\\nthe quick brown fox jumps over the lazy dog and more words\\n' | groff -Tascii | head -4"),
    "the quick brown fox jumps over\nthe  lazy  dog  and more words\nhere the quick brown fox jumps\nover the lazy dog and more words\n");
  eq(out("printf '  two  spaces  inside\\nnext\\n' | groff -Tascii | head -1"), "  two  spaces  inside next\n");
  eq(out("printf 'end of sentence.  Next one.\\nAnother. And\\n' | groff -Tascii | head -1"), "end of sentence.  Next one.  Another. And\n");
  eq(out("printf '.nr N 5\\n.nr N +2\\n\\\\n[N]\\n.nr N -1\\n\\\\nN\\n' | groff -Tascii | head -1"), "7 6\n");
  eq(out("printf '.de XX\\nmacro \\\\\\\\$1 and \\\\\\\\$2\\n..\\n.XX one two\\n' | groff -Tascii | head -1"), "macro one and two\n");
  eq(out("printf '.TS\\ntab(;);\\nl r c.\\na;b;c\\nlonger;x;yy\\n.TE\\nafter\\n' | groff -t -Tascii | head -3"), "a        b   c\nlonger   x   yy\nafter\n");
  eq(out("printf '\\\\(co \\\\(em \\\\(bu \\\\- x\\n' | groff -Tascii | head -1"), "(C) -- * - x\n");
  eq(out("printf 'a\\\\-b \\\\(em c\\n' | groff -Tutf8 | head -1"), "a−b —— c\n");
  eq(out("printf '.SH A\\n.SS sub\\ntext\\n' | groff -man -Tascii"), "\nA\n   sub\n     text\n\n\n");
  const r = R("groff -Tutf8 nosuch");
  eq(r.status, 4);
  eq(r.stderr, "troff: fatal error: cannot open 'nosuch': No such file or directory\n");
  eq(R("echo x | groff -T foo").status, 3);
  eq(out("printf '.ds S one\\n\\\\*S\\n' | groff -Tascii | head -1") + out("printf '\\\\*S|\\n' | groff -Tascii | head -1"), "one\n|\n");
});
test("groff: odd input never hangs or throws", () => {
  const t = Date.now();
  eq(out("printf '.de A\\n.A\\n.A\\n..\\n.A\\n' | groff -Tascii | head -1"), "[troff: macro 'A' expanded too many times; stopped]\n");
  eq(R("printf '.ll -50\\nhello world\\n.in 500\\nmore text\\n.ti -900\\nx\\n' | groff -Tascii").stderr, "");
  eq(R("printf '.sp 99999999\\n' | groff -Tascii").stderr, "");
  eq(R("printf '.bp\\n%.0s' {1..2000} | groff -Tascii | wc -l").stdout, "132066\n");
  ok(Date.now() - t < 10000, "groff stress took " + (Date.now() - t) + "ms");
});

/* ---- aspell, diction ---- */
test("aspell: everyday words pass, suggestions start with the likely word", () => {
  eq(out("printf 'The quick brown fox jumpd over the lazzy dog.\\nTeh cat sat on teh mat.\\nA clean sample application.\\n' | aspell list"), "jumpd\nlazzy\nTeh\nteh\n");
  eq(out("echo 'The 2nd item, x86 and e-mail' | aspell list"), "nd\n");
  for (const [w, s] of [["helo", "hello"], ["speling", "spelling"], ["recieve", "receive"], ["occured", "occurred"], ["truely", "truly"], ["begining", "beginning"], ["wierd", "weird"], ["comming", "coming"]])
    has(out("echo " + w + " | aspell -a").split("\n")[1], ": " + s, w);
});
test("diction: GNU 1.13 phrases and doubled words", () => {
  const sh = withFiles({ "w.txt": "It is important to note that the meeting was in close proximity to the office. This is a very unique idea.\n" });
  eq(sh.run("diction w.txt").stdout, "w.txt:1.1-1.78: It is important to note that the meeting was [in close proximity to] the office.\n\nw.txt:1.80-1.106: This is a [very] [unique] idea.\n\n3 phrases in 2 sentences found.\n");
  eq(out("echo 'There is a cat. It is basically fine.' | diction -s"), "(stdin):1.1-1.15: [There is -> (a dead phrase; rewrite the sentence and it will probably improve)] a cat.\n\n(stdin):1.17-1.37: It is [basically] fine.\n\n2 phrases in 2 sentences found.\n");
  eq(out("printf 'The cat sat sat.\\nOn the the\\nmat. Ok ok.\\n' | diction"), "(stdin):1-1:1-16: The cat sat [sat].\n\n(stdin):2-3:1-4: On the [the] mat.\n\nNo phrases in 3 sentences found.\n");
});

/* ---- pagers ---- */
test("more: names every file through a pipe; directories on stdout", () => {
  const sh = withFiles({ "a": "A\n", "d/x": "1" });
  eq(sh.run("more a | cat").stdout, "::::::::::::::\na\n::::::::::::::\nA\n");
  eq(sh.run("more d | cat").stdout, "\n*** d: directory ***\n\n");
  eq(sh.run("less nosuch").stderr, "nosuch: No such file or directory\n");
});

/* ---- parallel, screen ---- */
test("parallel: -N, --halt, --results, -q", () => {
  eq(out("parallel -N2 -k echo ::: a b c d"), "a b\nc d\n");
  eq(out("parallel -k -N2 echo {1}+{2} ::: a b c d e"), "a+b\nc+d\ne+\n");
  const h = R("parallel -k --halt now,fail=1 -j1 'echo {}; test {} != 2' ::: 1 2 3; echo $?");
  eq(h.stdout, "1\n2\n1\n");
  eq(h.stderr, "parallel: This job failed:\necho 2; test 2 != 2\n");
  eq(out("parallel --results out echo ::: a b; find out | sort; cat out/1/a/stdout out/1/b/seq"),
    "out\nout/1\nout/1/a\nout/1/a/seq\nout/1/a/stderr\nout/1/a/stdout\nout/1/b\nout/1/b/seq\nout/1/b/stderr\nout/1/b/stdout\na\n2");
  eq(out("parallel -q -k echo {} ::: 'with  space'"), "with  space\n");
});
test("screen: bash -c sessions run; ambiguous names list the candidates", () => {
  const sh = withFiles({});
  eq(sh.run("screen -dmS j bash -c 'echo hi > out.txt'; cat out.txt").stdout, "hi\n");
  sh.run("screen -dmS a sleep 9; screen -dmS a sleep 9");
  has(sh.run("screen -r a").stdout, "There are several suitable screens on:\n");
});

/* ---- wget, gpg ---- */
test("wget: bundled -qO- and Length without a size below 1 KiB", () => {
  eq(out("wget -qO- example.org/data/numbers.csv | head -2"), "n,square\n1,1\n");
  has(err("wget http://example.org/docs/notes.txt"), "Length: 81 [text/plain]\n");
  has(err("wget -O /dev/null https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz"), "Length: 20518 (20K) [application/x-gzip]\n");
});
test("gpg --print-md wraps like gpg 2.4", () => {
  const sh = withFiles({ "m.txt": "x\n", "longername.txt": "x\n" });
  eq(sh.run("gpg --print-md SHA256 m.txt longername.txt 2>/dev/null").stdout,
    "m.txt: 73CB3858 A687A849 4CA33230 53016282 F3DAD39D 42CF62CA 4E79DDA2 AAC7D9AC\nlongername.txt: 73CB3858 A687A849 4CA33230 53016282 F3DAD39D 42CF62CA 4E79DDA2\n                AAC7D9AC\n");
  eq(sh.run("gpg --print-md SHA1 m.txt 2>/dev/null").stdout, "m.txt: 6FCF 9DFB D479 ED82 697F  EE71 9B9F 8C61 0A11 FF2A\n");
});

/* ---- disks ---- */
const IMG = { "d.img": 104857600 };
test("parted: 100% end, logical partitions, esp, -m, errors", () => {
  let sh = withFiles({}, IMG);
  eq(sh.run("parted -s d.img mklabel gpt mkpart data ext4 1MiB 100% unit MiB print").stdout.split("\n")[7], " 1      1.00MiB  100MiB  99.0MiB               data");
  eq(sh.run("parted -s d.img unit s print").stdout.split("\n")[7], " 1      2048s  204766s  202719s               data");
  sh = withFiles({}, IMG);
  eq(sh.run("parted -s d.img mklabel msdos mkpart primary 1MiB 10MiB mkpart extended 10MiB 90MiB mkpart logical 11MiB 20MiB print").stdout.split("\n").slice(7, 10).join("\n"),
    " 1      1049kB  10.5MB  9437kB  primary\n 2      10.5MB  94.4MB  83.9MB  extended               lba\n 5      11.5MB  21.0MB  9437kB  logical");
  eq(sh.run("parted -s -m d.img unit MiB print").stdout, "BYT;\n/tmp/qa/d.img:100MiB:file:512:512:msdos::;\n1:1.00MiB:10.0MiB:9.00MiB:::;\n2:10.0MiB:90.0MiB:80.0MiB:::lba;\n5:11.0MiB:20.0MiB:9.00MiB:::;\n");
  sh = withFiles({}, IMG);
  has(sh.run("parted -s d.img mklabel gpt mkpart a 1MiB 20MiB set 1 boot on print").stdout, "               a     boot, esp\n");
  eq(sh.run("parted -s d.img mkpart b 1MiB 200MiB").stderr, "Error: The location 200MiB is outside of the device /tmp/qa/d.img.\n");
  const z = sh.run("parted -s d.img mklabel msdos mkpart primary 0 10MiB unit s print");
  eq(z.stderr, "Warning: The resulting partition is not properly aligned for best performance: 1s % 2048s != 0s\n");
  has(z.stdout, " 1      1s     20479s  20479s  primary\n");
  eq(sh.run("parted -s d.img mklabel bogus").stderr, "parted: invalid token: bogus\nError: Expecting a disk label type.\n");
  sh = withFiles({}, IMG);
  eq(sh.run("parted -s d.img print").status, 1);
});
test("fdisk and mtools details", () => {
  const sh = withFiles({}, { "d.img": 104857600, "f.img": 1474560 });
  eq(sh.run("fdisk -l d.img").stdout, "Disk d.img: 100 MiB, 104857600 bytes, 204800 sectors\nUnits: sectors of 1 * 512 = 512 bytes\nSector size (logical/physical): 512 bytes / 512 bytes\nI/O size (minimum/optimal): 512 bytes / 512 bytes\n");
  const f = sh.run("printf 'o\\nn\\np\\n1\\n\\n+20M\\nw\\n' | fdisk d.img").stdout;
  ok(f.indexOf("Using default response") < 0, "an answered prompt uses the answer");
  ok(/disk identifier 0x[0-9a-f]{8}\.\n\nCommand \(m for help\)/.test(f), "one blank line before the first prompt");
  sh.run("mformat -i f.img -v DISK ::");
  has(sh.run("mdir -i f.img ::").stdout, " Volume in drive : is DISK       \n");
  eq(sh.run("mdir -i nosuch.img ::").stderr, "Can't open nosuch.img: No such file or directory\nCannot initialize '::'\n");
});
test("xorriso: -find tests, -pvd_info, native -outdev/-map", () => {
  const sh = withFiles({ "iso/a.txt": "hi\n", "iso/sub/b": "x\n" });
  sh.run("xorriso -outdev o.iso -volid DATA -map iso / 2>/dev/null");
  eq(sh.run("xorriso -indev o.iso -find / 2>/dev/null").stdout, "'/'\n'/a.txt'\n'/sub'\n'/sub/b'\n");
  eq(sh.run("xorriso -indev o.iso -find / -name '*.txt' 2>/dev/null").stdout, "'/a.txt'\n");
  eq(sh.run("xorriso -indev o.iso -find / -type d 2>/dev/null").stdout, "'/'\n'/sub'\n");
  eq(sh.run("xorriso -indev o.iso -pvd_info 2>/dev/null").stdout.split("\n")[2], "Volume Id    : DATA");
});
test("ddrescue prints its banner only after opening the input; gs -c and error streams", () => {
  const r = R("ddrescue nosuch out.img");
  eq(r.stdout, "");
  eq(r.stderr, "ddrescue: nosuch: Can't open input file: No such file or directory\n");
  eq(out("gs -dNODISPLAY -q -c '1 2 add ==' -c quit"), "3\n");
  eq(out("gs -q -dNODISPLAY -dBATCH -c '(hello) print'"), "hello");
  const g = R("gs -q -dNODISPLAY -c '2 3 mul = 1 0 div' -c quit");
  has(g.stdout, "6\nError: /undefinedresult in --div--\nOperand stack:\n   1   0\n");
  eq(g.stderr, "GPL Ghostscript 10.07.1: Unrecoverable error, exit code 1\n");
  const n = R("gs -q -dNOPAUSE -dBATCH -sDEVICE=pdfwrite -sOutputFile=o.pdf nosuch.ps");
  has(n.stdout, "Error: /undefinedfilename in (nosuch.ps)\n");
  eq(n.stderr, "GPL Ghostscript 10.07.1: Unrecoverable error, exit code 1\n");
  const p = R("ps2pdf nosuch.ps");
  eq(p.stdout, "");
  has(p.stderr, "Error: /undefinedfilename in (nosuch.ps)\n");
});
test("enscript --word-wrap and -c", () => {
  const sh = withFiles({ "l.txt": "x".repeat(200) + "\n", "w.txt": "x ".repeat(200) + "\n" });
  eq(sh.run("enscript -c -p out.ps l.txt").stderr, "[ 1 page * 1 copy ] left in out.ps\n1 line was truncated\n");
  eq(sh.run("enscript --word-wrap -p out.ps w.txt").stderr, "[ 1 page * 1 copy ] left in out.ps\n1 line was wrapped\n");
});

test("dc: a string as an array index is an error, not a crash", () => {
  eq(err("dc -e '[x] 1 :a'"), "");
  eq(err("dc -e '[x] ;a'"), "dc: array index must be a nonnegative integer\n");
  eq(err("dc -e '1 [x] :a'"), "dc: array index must be a nonnegative integer\n");
  ok(!/sandbox error/.test(err("dc /etc/passwd")), "dc on a text file");
});

done("work-qa");
