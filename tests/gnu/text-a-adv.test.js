/* Regression tests for bugs found by adversarial QA of js/gnu/cmd-text-a.js.
   Run: scratchpad/jsnode /w/tests/gnu/text-a-adv.test.js
   The matching differential cases (checked against real GNU coreutils 9.11)
   are in cases/text-a-adv.txt. */
"use strict";
const { run, test, eq, ok, has, done } = require("./load.js");

const res = (line) => { const r = run(line); return [r.stdout, r.stderr, r.status]; };
const noCrash = (line) => {
  const r = run(line);
  ok(!/sandbox error|sandbox:|TypeError|RangeError|recursion/.test(r.stderr), line + " -> " + r.stderr);
  return r;
};

test("regex errors use the GNU regcomp messages", () => {
  eq(res("nl -bp'[abc' fruit.txt"), ["", "nl: Unmatched [, [^, [:, [., or [=\n", 1]);
  eq(res("nl -bp'[' fruit.txt"), ["", "nl: Invalid regular expression\n", 1]);
  eq(res("printf 'a1b' | tac -r -s '\\('"), ["", "tac: Unmatched ( or \\(\n", 1]);
  eq(res("csplit numbers.txt '/a\\{1/'"), ["", "csplit: ‘/a\\\\{1/’: invalid regular expression: Unmatched \\{\n", 1]);
  eq(res("nl -bp'x\\1' fruit.txt")[1], "nl: Invalid back reference\n");
  eq(res("nl -bp'[[:foo:]]' fruit.txt")[1], "nl: Invalid character class name\n");
  // a reversed range is valid and matches nothing
  eq(run("printf 'b\\n' | nl -bp'[b-a]'").stdout, "       b\n");
});

test("numeric option limits and messages", () => {
  eq(res("printf 'a\\n\\nb\\n' | nl -ba -l 0")[2], 0);
  eq(res("od -w0 fruit.txt")[1], "od: invalid -w argument '0'\n");
  eq(res("od -j 1Q fruit.txt")[1], "od: -j argument '1Q' too large\n");
  eq(res("od -N 1kx fruit.txt")[1], "od: invalid suffix in -N argument '1kx'\n");
  eq(res("fold -w -1 fruit.txt")[1], "fold: invalid number of columns: ‘-1’\n");
  eq(res("fold -w 99999999999999999999 fruit.txt")[1], "fold: invalid number of columns: ‘99999999999999999999’: Numerical result out of range\n");
  eq(res("fmt -w -1 fruit.txt")[1], "fmt: invalid width: ‘-1’\n");
  eq(res("pr -0 fruit.txt"), ["", "pr: invalid number of columns: ‘0’: Numerical result out of range\n", 1]);
  eq(res("pr -l x fruit.txt")[1], "pr: '-l PAGE_LENGTH' invalid number of lines: ‘x’\n");
  eq(res("pr -w 99999999999999999999 fruit.txt")[1], "pr: '-w PAGE_WIDTH' invalid number of characters: ‘99999999999999999999’: Value too large for defined data type\n");
  eq(res("nl -w 99999999999 fruit.txt")[1], "nl: invalid line number field width: ‘99999999999’: Value too large for defined data type\n");
  eq(res("printf 'a\\nb\\n' | nl -v 9223372036854775807"), ["9223372036854775807\ta\n", "nl: line number overflow\n", 1]);
  eq(res("head -n --3 fruit.txt")[1], "head: invalid number of lines: ‘-3’\n");
  eq(run("base64 -w 99999999999999999999 fruit.txt").stdout.indexOf("\n"), -1);
  eq(res("split -a 0 -l 5 fruit.txt; echo x*")[0], "xaa xab xac\n");
  eq(res("csplit numbers.txt 2 '{-1}'")[1], "csplit: ‘{-1’}: integer required between '{' and '}'\n");
  eq(res("csplit numbers.txt 2 '{3'")[1], "csplit: ‘{3’: '}' is required in repeat count\n");
});

test("head and tail print no header for a file they cannot open", () => {
  eq(res("chmod 000 fruit.txt; head -n 1 fruit.txt numbers.txt"),
    ["==> numbers.txt <==\n42\n", "head: cannot open 'fruit.txt' for reading: Permission denied\n", 1]);
  eq(res("chmod 000 fruit.txt; tail -n 1 numbers.txt fruit.txt")[0], "==> numbers.txt <==\n15\n");
});

test("pr expands input tabs in columns unless the separator is a TAB", () => {
  eq(run("printf 'x\\nab\\tcdefgh\\n' | pr -t -2 -w 30").stdout, "x\t       ab      cdefgh\n");
  eq(run("printf 'x\\n\\tab\\n' | pr -t -2 -s").stdout, "x\t\tab\n");
});

test("checksums: --check quoting, BSD lines without spaces, --tag/--untagged order", () => {
  eq(res("printf x > 'a\\b'; md5sum 'a\\b' > s; md5sum -c s")[0], "'a\\b': OK\n");
  eq(run("printf 'MD5(fruit.txt)= %s\\n' $(md5sum fruit.txt | cut -d' ' -f1) | md5sum -c").stdout, "fruit.txt: OK\n");
  has(run("cksum -a md5 --untagged --tag fruit.txt").stdout, "MD5 (fruit.txt) = ");
});

test("wc counts only valid characters; invalid bytes join words", () => {
  eq(run("printf 'a\\xffb \\xc3\\x01\\n' | wc -m").stdout, "5\n");
  eq(run("printf '\\xff \\xff\\x01' | wc -w").stdout, "2\n");
  eq(run("printf 'a\\xef\\xbb\\xbfb c' | wc -L").stdout, "4\n");
});

test("/usr/bin/echo -e follows coreutils, not bash", () => {
  eq(run("/usr/bin/echo -e '\\u00e9 \\1 \\101 \\0101'").stdout, "\\u00e9 \x01 A A\n");
  eq(run("/usr/bin/echo -e 'stop\\cnot' more").stdout, "stop");
});

test("tac -s '' separates at NUL bytes; -r needs a separator", () => {
  eq(run("printf 'x\\0y\\0' | tac -s '' | od -c").stdout, "0000000   y  \\0   x  \\0\n0000004\n");
  eq(res("printf 'a' | tac -r -s ''")[1], "tac: separator cannot be empty\n");
});

test("od -t f2/fH/fB (half precision and bfloat16)", () => {
  eq(run("printf '\\x00\\x3c\\x00\\xc0' | od -t f2").stdout, "0000000               1              -2\n0000004\n");
  eq(run("printf '\\x80\\x3f\\xcd\\x3d' | od -t fB").stdout, "0000000               1     0.100097656\n0000004\n");
});

test("UTF-8 cut by head -c stays bytes", () => {
  eq(run("printf '\\xe4\\xbd\\xa0\\xe5\\xa5\\xbd\\n' | head -c 4 | od -c").stdout, "0000000 344 275 240 345\n0000004\n");
  eq(run("echo café | od -c").stdout, "0000000   c   a   f 303 251  \\n\n0000006\n");
});

test("huge sizes stop at the output cap instead of exhausting memory", () => {
  ok(noCrash("pr -l 1000000000 fruit.txt | wc -l").status === 0);
  noCrash("pr -w 2147483647 -2 -t fruit.txt | wc -c");
  noCrash("pr -W 2147483647 fruit.txt | wc -c");
  noCrash("nl -w 2147483647 fruit.txt | wc -c");
  eq(run("nl -w 70000 fruit.txt | head -n 1 | wc -c").stdout, "70007\n");
  has(noCrash("split -n 99999999999999999999 fruit.txt").stderr, "sandbox allows");
  has(noCrash("split -a 300 fruit.txt").stderr, "File name too long");
});

done("text-a-adv");
