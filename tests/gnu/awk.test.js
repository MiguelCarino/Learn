/* Unit tests for js/gnu/cmd-awk.js (gawk / awk).
   Run: scratchpad/jsnode /w/tests/gnu/awk.test.js
   The differential cases in tests/gnu/cases/awk.txt compare against real
   gawk; these tests cover what that cannot: terminal (tty) behaviour, the
   registry entries, helpers, sandbox limits and the shell integration. */
"use strict";
const { GNUSH, run, shell, test, eq, ok, has, done } = require("./load.js");

const awk = (prog, opts) => run(prog, opts);

test("gawk and awk are registered with help, flags and version", () => {
  for (const n of ["awk", "gawk"]) {
    const d = GNUSH.commands[n];
    ok(d && typeof d.fn === "function", n + " registered");
    eq(d.pkg, "gawk");
    ok(d.flags["-F"] && d.flags["--field-separator"] && d.flags["-v"] && d.flags["-f"], "flags dictionary");
    const h = run(n + " --help");
    eq(h.status, 0);
    has(h.stdout, "Usage: " + n + " [POSIX or GNU style options] -f progfile [--] file ...");
    const v = run(n + " --version");
    eq(v.status, 0);
    has(v.stdout, "GNU Awk 5.4.1");
  }
  has(run("man awk").stdout, "-F, --field-separator");
});

test("basic field printing and patterns", () => {
  eq(awk("awk '{ print $1 }' <<< 'a b c'").stdout, "a\n");
  eq(awk("awk -F, 'NR > 1 && $2 > 45 { print $1 }' people.csv").stdout, "Grace\nLuis\n");
  eq(awk("awk 'END { print NR }' fruit.txt").stdout, "12\n");
  eq(awk("awk 'NR == 2, NR == 4' fruit.txt").stdout, "banana\ncherry\napple\n");
  eq(awk("awk '/^c/,/^d/' fruit.txt").stdout, "cherry\napple\ndate\ncherry\nkiwi\n");
});

test("array iteration follows gawk's hash order", () => {
  eq(awk("awk 'BEGIN { b[\"x\"]; b[\"y\"]; b[\"apple\"]; b[\"z\"]; b[\"banana\"]; for (k in b) printf \"%s \", k }'").stdout, "x apple y z banana ");
  eq(awk("awk 'BEGIN { a[3]; a[1]; a[20]; a[2]; for (k in a) printf \"%s \", k }'").stdout, "1 2 3 20 ");
  const o = new GNUSH.awk.Order();
  for (const k of ["x", "y", "apple", "z", "banana"]) o.insert(k);
  eq(o.keys(), ["x", "apple", "y", "z", "banana"]);
});

test("rand() matches gawk's generator", () => {
  eq(awk("awk 'BEGIN { print rand(), rand(), rand(); srand(1); print rand() }'").stdout, "0.924046 0.593909 0.306394\n0.924046\n");
  eq(awk("awk 'BEGIN { print srand(5), srand() }'").stdout.split(" ")[0], "1");
});

test("strnum comparisons", () => {
  eq(awk("echo '10 9' | awk '{ print ($1 < $2), ($1 < \"9\") }'").stdout, "0 1\n");
  eq(awk("awk 'BEGIN { print (\"10\" < \"9\"), (10 < 9), (x == 0), (x == \"\") }'").stdout, "1 0 1 1\n");
});

test("number output: integers, OFMT, CONVFMT, special values", () => {
  eq(awk("awk 'BEGIN { print 1/3, 1e30, 2^53, 0.1+0.2, -0 }'").stdout, "0.333333 1000000000000000019884624838656 9007199254740992 0.3 0\n");
  eq(awk("awk 'BEGIN { print log(0), -log(0) }'").stdout, "-inf +inf\n");
  const r = awk("awk 'BEGIN { print log(-1) }'");
  eq(r.stdout, "-nan\n");
  has(r.stderr, "warning: log: received negative argument -1");
});

test("printf conversions and errors", () => {
  eq(awk("awk 'BEGIN { printf \"%5.2f|%-4s|%03d|%x|%c\\n\", 3.14159, \"ab\", 7, 255, 65 }'").stdout, " 3.14|ab  |007|ff|A\n");
  eq(awk("awk 'BEGIN { printf \"%.0f %.0f %.2f\\n\", 0.5, 2.5, 1.005 }'").stdout, "0 2 1.00\n");
  const r = awk("awk 'BEGIN { printf \"%s %s\\n\", \"a\" }'");
  eq(r.status, 2);
  has(r.stderr, "fatal: not enough arguments to satisfy format string");
});

test("sub, gsub and gensub replacement rules", () => {
  eq(awk("awk 'BEGIN { s = \"aaa\"; gsub(/a/, \"[&]\", s); print s }'").stdout, "[a][a][a]\n");
  eq(awk("awk 'BEGIN { s = \"abc\"; gsub(/x*/, \"-\", s); print s }'").stdout, "-a-b-c-\n");
  eq(awk("awk 'BEGIN { print gensub(/(a)(b)/, \"\\\\2\\\\1\", \"g\", \"abab\") }'").stdout, "baba\n");
});

test("leftmost-longest matching for alternations", () => {
  eq(awk("awk 'BEGIN { print match(\"abcd\", /ab|abcd/), RLENGTH }'").stdout, "1 4\n");
  eq(GNUSH.awk.translateEre("a{2,}").src, "a{2,}");
  eq(GNUSH.awk.translateEre("\\<the\\>").ctx, true);
});

test("fields and $0 rebuilding", () => {
  eq(awk("awk '{ $5 = \"e\"; print; print NF }' <<< 'a b c'").stdout, "a b c  e\n5\n");
  eq(awk("awk '{ NF = 2 } 1' OFS=- <<< 'a b c'").stdout, "a-b\n");
  eq(awk("awk -F, -v OFS=';' '{ $1 = $1 } 1' <<< 'x,y'").stdout, "x;y\n");
});

test("paragraph mode and regex RS", () => {
  eq(awk("awk 'BEGIN { RS = \"\" } END { print NR }' poem.txt").stdout, "3\n");
  eq(awk("awk 'BEGIN { RS = \"[0-9]+\" } { printf \"%s:%s \", $0, RT }' <<< 'a1b22c'").stdout, "a:1 b:22 c\n: ");
});

test("user functions: locals, arrays by reference, recursion", () => {
  eq(awk("awk 'function fill(a, n,  i) { for (i = 1; i <= n; i++) a[i] = i } BEGIN { fill(x, 3); print length(x), i \"\" }'").stdout, "3 \n");
  eq(awk("awk 'function fact(n) { return n <= 1 ? 1 : n * fact(n - 1) } BEGIN { print fact(10) }'").stdout, "3628800\n");
  eq(awk("awk 'function f(n) { return n ? f(n - 1) : 0 } BEGIN { print f(500) }'").stdout, "0\n");
});

test("getline forms", () => {
  eq(awk("awk 'BEGIN { while ((getline l < \"numbers.txt\") > 0) s += l; print s, NR }'").stdout, "360 0\n");
  eq(awk("awk 'BEGIN { \"echo hi there\" | getline; print $2, NR }'").stdout, "there 0\n");
  eq(awk("awk 'NR == 1 { getline x; print $0, x, NR }' fruit.txt").stdout, "apple banana 2\n");
  eq(awk("awk 'BEGIN { print (getline l < \"nope\"), ERRNO }'").stdout, "-1 No such file or directory\n");
});

test("output redirection writes files in the sandbox", () => {
  const sh = shell();
  eq(sh.run("awk '{ print $1 > ($1 \".out\") }' fruit.txt").status, 0);
  eq(sh.fs.read("/home/learner/apple.out"), "apple\napple\napple\n");
  sh.run("awk 'BEGIN { print \"more\" >> \"apple.out\" }'");
  eq(sh.fs.read("/home/learner/apple.out"), "apple\napple\napple\nmore\n");
});

test("pipes and system() run sandbox commands, in gawk's order", () => {
  // stdout to the terminal is line-buffered: END output comes before the pipe's
  eq(awk("awk '{ print $1 | \"read a; read b; echo $b $a\" } END { print \"end\" }' numbers.txt").stdout, "end\n7 42\n");
  // piped onwards it is block-buffered: the pipe's output comes first
  eq(awk("awk '{ print $1 | \"read a; read b; echo $b $a\" } END { print \"end\" }' numbers.txt | awk 1").stdout, "7 42\nend\n");
  eq(awk("awk 'BEGIN { print \"a\"; system(\"echo b\"); print \"c\" }' | awk 1").stdout, "a\nb\nc\n");
  eq(awk("awk 'BEGIN { ENVIRON[\"FOO\"] = \"bar\"; system(\"echo $FOO\") }'").stdout, "bar\n");
  eq(awk("awk 'BEGIN { print close(\"nothing\"); r = system(\"exit 3\"); print r }'").stdout, "-1\n3\n");
});

test("syntax errors look like gawk's", () => {
  const r = awk("awk 'BEGIN { print 1 +* 2 }'");
  eq(r.status, 1);
  eq(r.stderr, "awk: cmd. line:1: BEGIN { print 1 +* 2 }\nawk: cmd. line:1:                  ^ syntax error\n");
  eq(awk("gawk '{ print $1'").stderr, "gawk: cmd. line:1: { print $1\ngawk: cmd. line:1:           ^ unexpected newline or end of string\n");
  eq(awk("awk 'BEGIN { next }'").stderr, "awk: cmd. line:1: error: `next' used in BEGIN action\n");
});

test("runtime errors are fatal with status 2", () => {
  const r = awk("echo a | awk '{ x = 1 / 0 }'");
  eq(r.status, 2);
  eq(r.stderr, "awk: cmd. line:1: (FILENAME=- FNR=1) fatal: division by zero attempted\n");
  eq(awk("awk '{ print }' nope").stderr, "awk: fatal: cannot open file `nope' for reading: No such file or directory\n");
  eq(awk("awk 'BEGIN { a[1]; a = 2 }'").stderr, "awk: cmd. line:1: fatal: attempt to use array `a' in a scalar context\n");
});

test("option errors print the usage", () => {
  const r = awk("awk -z 'BEGIN {}'");
  eq(r.status, 1);
  ok(r.stderr.startsWith("Usage: awk [POSIX or GNU style options]"), "usage on stderr");
  eq(awk("awk").status, 1);
  eq(awk("awk -F").stderr.split("\n")[0], "awk: option requires an argument -- F");
});

test("sandbox limits stop runaway programs", () => {
  const r = awk("awk 'BEGIN { while (1) x++ }'");
  eq(r.status, 2);
  has(r.stderr, "sandbox: program stopped");
  const d = awk("awk 'function f(n) { return f(n + 1) } BEGIN { f(1) }'");
  eq(d.status, 2);
  has(d.stderr, "nested too deeply");
  eq(awk("awk 'BEGIN { while (1) print \"y\" }' | awk 'NR == 3 { print; exit }'").stdout, "y\n");
});

test("extensions: ordchr, time, readfile; others fail like gawk", () => {
  eq(awk("awk -l ordchr 'BEGIN { print ord(\"A\"), chr(97) }'").stdout, "65 a\n");
  eq(awk("awk '@load \"readfile\"; BEGIN { printf \"%s\", readfile(\"numbers.txt\") }' | awk 'END { print NR }'").stdout, "10\n");
  eq(awk("awk -l nosuch 'BEGIN {}'").stderr, "awk: fatal: cannot open shared library `nosuch' for reading: No such file or directory\n");
});

test("-f program files, -v, ARGV assignments", () => {
  const sh = shell();
  sh.run("printf '{ n++ }\\nEND { print n, v }\\n' > p.awk");
  eq(sh.run("awk -v v=x -f p.awk fruit.txt").stdout, "12 x\n");
  eq(sh.run("awk '{ print v }' v=1 numbers.txt v=2 fruit.txt | awk '{ c[$1]++ } END { print c[1], c[2] }'").stdout, "10 12\n");
});

test("explain and completion know awk's options", () => {
  const ex = GNUSH.explain("awk -F : '{ print $1 }' /etc/passwd");
  ok(ex.some((t) => t.kind === "flag" && /field separator/.test(t.note || "")), "explains -F");
  const c = shell().complete("awk --field-s");
  ok(c.candidates.some((x) => /--field-separator/.test(x)), "completes --field-separator");
});

test("strftime and mktime use UTC and the virtual clock", () => {
  eq(awk("awk 'BEGIN { print strftime(\"%Y-%m-%d %H:%M:%S\", 0) }'").stdout, "1970-01-01 00:00:00\n");
  eq(awk("awk 'BEGIN { print strftime(\"%F %T\", systime()) }'").stdout, "2026-12-16 09:00:00\n");
  eq(awk("awk 'BEGIN { print mktime(\"2026 12 16 09 00 00\") == systime() }'").stdout, "1\n");
});

test("adversarial QA regressions (tests/gnu/cases/awk-adv.txt)", () => {
  // backslash right after [ in a regexp constant
  eq(awk("awk 'BEGIN { print (\"^\" ~ /[\\^]/), (\"\\\\\" ~ /[\\\\]/) }'").stdout, "1 1\n");
  // classes and . follow the C.UTF-8 locale
  eq(awk("awk 'BEGIN { print (\"\u00e9\" ~ /[[:alpha:]]/), (\"\u{1F600}\" ~ /^.$/), (\"y\" ~ /[[:digit:]x-z]/) }'").stdout, "1 1 1\n");
  // -v NF=3, -W long options
  eq(awk("awk -v NF=3 'BEGIN { print NF }'").stdout, "3\n");
  eq(awk("awk -W version").stdout.split("\n")[0].startsWith("GNU Awk"), true);
  eq(awk("awk -W 'field-separator=,' '{ print $2 }' <<< 'a,b'").stdout, "b\n");
  // stdin is read once: by getline < \"-\" or by the main input, not both
  eq(awk("printf '1\\n2\\n' | awk 'BEGIN { while ((getline l < \"-\") > 0) n++ } END { print n, NR }'").stdout, "2 0\n");
  // semantic errors gawk reports at parse time
  has(awk("awk 'function g(n) { return n } BEGIN { print g (2) }'").stderr, "called with space between name and `('");
  has(awk("awk 'function NR() { }'").stderr, "function name `NR' previously defined");
  has(awk("awk 'BEGIN { x = NF[1] }'").stderr, "attempt to use scalar `NF' as an array");
  has(awk("awk 'BEGIN { x = 1; split(\"a\", x) }'").stderr, "split: second argument is not an array");
  has(awk("awk 'BEGIN { print \"x\" > \"\" }'").stderr, "expression for `>' redirection has null string value");
  // indirect calls, numeric corners
  eq(awk("awk 'function add(a, b) { return a + b } BEGIN { f = \"add\"; print @f(2, 3); f = \"toupper\"; print @f(\"x\") }'").stdout, "5\nX\n");
  eq(awk("awk 'BEGIN { printf \"%x %d\\n\", 2^64, 2^64; print xor(2^53, 1), strtonum(\"-0x10\"), strtonum(\" 012\") }'").stdout,
    "1.84467e+19 18446744073709551616\n1 0 12\n");
  eq(awk("awk 'BEGIN { print mktime(\"300000 1 1 0 0 0\"), mktime(\"2026 1 1 0 0 0 1\") }'").stdout, "9404918380800 1767222000\n");
  eq(awk("awk 'BEGIN { IGNORECASE = 1; RS = \"x\" } { print NR \":\" $0 }' <<< 'aXbxc'").stdout, "1:aXb\n2:c\n\n");
  eq(awk("awk 'BEGIN { print \"x\" > \"/dev/fd/1\" }'").stdout, "x\n");
});

test("runaway programs stop with a message instead of an exception", () => {
  const deep = awk("awk 'function f(n) { return f(n + 1) } BEGIN { f(1) }'");
  eq(deep.status, 2);
  has(deep.stderr, "nested too deeply");
  const big = awk("awk 'BEGIN { s = \"a\"; while (1) s = s s }'");
  eq(big.status, 2);
  has(big.stderr, "out of memory");
  const r = awk("awk 'BEGIN { while (1) print \"y\" }' | awk 'NR == 3 { print; exit }'");
  eq(r.stdout, "y\n");
});

test("every command in the group runs cleanly with --help", () => {
  for (const n of ["awk", "gawk"]) {
    const r = run(n + " --help");
    eq(r.status, 0);
    eq(r.stderr, "");
  }
});

done("awk");
