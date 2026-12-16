/* Unit tests for js/gnu/cmd-grep-sed.js: the POSIX regex translator,
   grep/egrep/fgrep and sed. The byte-for-byte comparison with real GNU
   tools lives in tests/gnu/cases/grep-sed.txt (run with difftest.sh).
   Run: scratchpad/jsnode /w/tests/gnu/grep-sed.test.js */
"use strict";
const { GNUSH, run, shell, test, eq, ok, has, done } = require("./load.js");

const R = GNUSH.regex;
const m = (re, s) => { const x = re.exec(s); return x ? x[0] : null; };

/* ---- the translator ---- */
test("regex API is exposed", () => {
  ok(R && typeof R.bre === "function" && typeof R.ere === "function", "GNUSH.regex.bre/ere");
  ok(typeof R.translate === "function" && typeof R.matcher === "function");
});
test("BRE: GNU escapes \\+ \\? \\| and intervals", () => {
  eq(m(R.bre("ab\\+"), "xabbb"), "abbb");
  eq(m(R.bre("ab\\?c"), "ac"), "ac");
  eq(m(R.bre("cat\\|dog"), "hotdog"), "dog");
  eq(m(R.bre("a\\{2,3\\}"), "aaaa"), "aaa");
  eq(m(R.bre("a\\{,2\\}b"), "aaab"), "aab");
  eq(m(R.bre("a+b"), "a+b"), "a+b", "plain + is literal in BRE");
  eq(m(R.bre("a{1}"), "a{1}"), "a{1}", "plain braces are literal in BRE");
});
test("BRE: context-dependent * ^ $", () => {
  eq(m(R.bre("*a"), "x*a"), "*a");
  eq(m(R.bre("^*a"), "*a"), "*a");
  eq(m(R.bre("a^b"), "a^b"), "a^b");
  eq(m(R.bre("a$b"), "a$b"), "a$b");
  eq(m(R.bre("\\(^a\\)"), "ab"), "a");
  eq(R.bre("b$\\|x").test("ab"), true);
});
test("BRE: groups and back-references", () => {
  eq(m(R.bre("\\(ab\\)\\1"), "xababx"), "abab");
  eq(m(R.bre("^\\(.*\\)\\1$"), "abcabc"), "abcabc");
  eq(R.bre("\\(a\\)\\1").posix.ngroups, 1);
});
test("ERE: operators, empty group, ignored leading *", () => {
  eq(m(R.ere("(ab)+"), "abababx"), "ababab");
  eq(m(R.ere("colou?r"), "color"), "color");
  eq(m(R.ere("x{2}"), "xxx"), "xx");
  eq(m(R.ere("a{1"), "a{1"), "a{1", "invalid interval is literal in grep -E");
  eq(R.ere("()").test("abc"), true);
  eq(m(R.ere("a)"), "a)"), "a)", "unmatched ) is literal in ERE");
  const warns = [];
  eq(m(R.ere("*x", { warn: (w) => warns.push(w) }), "x"), "x");
  eq(warns, ["* at start of expression"]);
  eq(m(R.ere("a**"), "aaa"), "aaa");
});
test("bracket expressions: classes and edge cases", () => {
  eq(m(R.bre("[]a]*"), "a]a]x"), "a]a]");
  eq(m(R.bre("[^]a]"), "]ab"), "b");
  eq(m(R.bre("[a-]*"), "-a-b"), "-a-");
  eq(m(R.bre("[[:digit:]]\\+"), "ab123c"), "123");
  eq(m(R.bre("[[:upper:][:digit:]]*"), "A1b"), "A1");
  eq(m(R.bre("[\\]*"), "\\\\x"), "\\\\", "backslash is literal inside brackets");
  eq(m(R.bre("[[.-.]]"), "a-b"), "-");
  eq(m(R.bre("[[=e=]]"), "hello"), "e");
  eq(m(R.bre("[[:alpha:]]*"), "café!"), "café");
});
test("GNU word and buffer escapes", () => {
  eq(m(R.bre("\\w\\+"), "  foo_1 bar"), "foo_1");
  eq(m(R.bre("\\W"), "ab-c"), "-");
  eq(m(R.bre("\\s"), "a\tb"), "\t");
  eq(m(R.bre("\\S\\+"), "  xy "), "xy");
  eq(m(R.bre("\\<the\\>"), "other the"), "the");
  eq(R.bre("\\<the\\>").exec("other the").index, 6);
  eq(m(R.bre("\\bfo"), "a fox"), "fo");
  eq(R.bre("\\Bin").test("in"), false);
  eq(R.bre("a\\'").test("ba"), true);
  eq(R.bre("\\`a").test("ba"), false);
});
test("sed escapes in regexes", () => {
  eq(m(R.bre("a\\nb", { sed: true }), "a\nb"), "a\nb");
  eq(m(R.bre("\\t", { sed: true }), "x\ty"), "\t");
  eq(m(R.bre("\\x41", { sed: true }), "zA"), "A");
  eq(m(R.bre("[\\n]", { sed: true }), "a\nb"), "\n");
});
test("errors use GNU wording", () => {
  const msg = (f) => { try { f(); return null; } catch (e) { ok(e instanceof R.Error, "RegexError"); return e.message; } };
  eq(msg(() => R.bre("[a")), "Unmatched [, [^, [:, [., or [=");
  eq(msg(() => R.bre("\\(a")), "Unmatched ( or \\(");
  eq(msg(() => R.bre("a\\)")), "Unmatched ) or \\)");
  eq(msg(() => R.ere("(a")), "Unmatched ( or \\(");
  eq(msg(() => R.bre("a\\{1")), "Unmatched \\{");
  eq(msg(() => R.bre("a\\{2,1\\}")), "Invalid content of \\{\\}");
  eq(msg(() => R.bre("[z-a]")), "Invalid range end");
  eq(msg(() => R.bre("[[:nope:]]")), "Invalid character class name");
  eq(msg(() => R.bre("a\\")), "Trailing backslash");
  eq(msg(() => R.ere("(a)\\2")), "Invalid back reference");
  eq(msg(() => R.bre("[:space:]")), "character class syntax is [[:space:]], not [:space:]");
});
test("grep warnings for stray backslashes", () => {
  const w = R.translate("\\d\\/\\ \\]", {}).warnings;
  eq(w, ["stray \\ before d", "stray \\ before /", "stray \\ before white space"]);
});
test("matcher finds the leftmost-longest match", () => {
  const M = R.matcher(R.ere("a|ab|abc"));
  eq(M.exec("xabcd", 0)[0], "abc");
  const M2 = R.matcher(R.ere("(ab)?(abcd)?"));
  eq(M2.exec("abcd", 0)[0], "abcd");
  eq(R.matcher(R.bre("x*")).exec("abc", 1).index, 1);
});

/* ---- grep ---- */
test("grep basics and exit status", () => {
  let r = run("grep -n TODO notes.txt");
  eq(r.stdout, "3:TODO: back up the photos folder\n5:TODO: renew the library books\n");
  eq(r.status, 0);
  eq(run("grep zzz fruit.txt").status, 1);
  r = run("grep x nope.txt");
  eq(r.stderr, "grep: nope.txt: No such file or directory\n");
  eq(r.status, 2);
  eq(run("grep -s x nope.txt").stderr, "");
  eq(run("grep -q apple nope.txt fruit.txt").status, 0);
  eq(run("grep -c apple fruit.txt").stdout, "3\n");
});
test("grep usage errors", () => {
  let r = run("grep");
  eq(r.stderr, "Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.\n");
  eq(r.status, 2);
  r = run("grep -k x");
  has(r.stderr, "grep: invalid option -- 'k'\nUsage: grep");
  eq(run("grep -m x a fruit.txt").stderr, "grep: invalid max count\n");
  eq(run("grep -A x a fruit.txt").stderr, "grep: x: invalid context length argument\n");
  eq(run("grep -E -F x fruit.txt").stderr, "grep: conflicting matchers specified\n");
});
test("grep file name prefixes and -l -L -c", () => {
  eq(run("grep kiwi fruit.txt words.txt").stdout, "fruit.txt:kiwi\n");
  eq(run("grep -h the words.txt").stdout, "the\nthe\n");
  eq(run("grep -l the words.txt poem.txt fruit.txt").stdout, "words.txt\npoem.txt\n");
  eq(run("grep -L the words.txt poem.txt fruit.txt").stdout, "fruit.txt\n");
  eq(run("echo hi | grep -H hi").stdout, "(standard input):hi\n");
  eq(run("echo hi | grep --label=in -c -H hi").stdout, "in:1\n");
});
test("grep -o, -w, -x, -b, -i", () => {
  eq(run("grep -o 'an' <<< banana").stdout, "an\nan\n");
  eq(run("grep -ow 'fo*' <<< 'foo food fo'").stdout, "foo\nfo\n");
  eq(run("grep -x fox words.txt").stdout, "fox\nfox\n");
  eq(run("grep -ob b <<< 'ab ab'").stdout, "1:b\n4:b\n");
  eq(run("grep -b -o z <<< 'éz'").stdout, "2:z\n");
  eq(run("grep -i -c the words.txt").stdout, "3\n");
});
test("grep -e, -f and newline-separated patterns", () => {
  eq(run("grep -e fig -e kiwi fruit.txt").stdout, "fig\nkiwi\n");
  eq(run("grep $'fig\\nkiwi' fruit.txt").stdout, "fig\nkiwi\n");
  eq(run("printf 'fig\\n' > p; grep -f p fruit.txt").stdout, "fig\n");
  eq(run("grep -f /dev/null fruit.txt").status, 1);
  eq(run("grep -e '\\(r\\)\\1' -e '\\(p\\)\\1' -c fruit.txt").stdout, "6\n");
});
test("grep context and group separators", () => {
  eq(run("grep -n -C 1 -e l2 -e l6 <<< $'l1\\nl2\\nl3\\nl4\\nl5\\nl6\\nl7'").stdout,
    "1-l1\n2:l2\n3-l3\n--\n5-l5\n6:l6\n7-l7\n");
  eq(run("grep -A 0 apple fruit.txt").stdout, "apple\n--\napple\n--\napple\n");
  eq(run("grep --no-group-separator -A 0 apple fruit.txt").stdout, "apple\napple\napple\n");
  eq(run("grep -2 l3 <<< $'l1\\nl2\\nl3\\nl4\\nl5'").stdout, "l1\nl2\nl3\nl4\nl5\n");
  eq(run("grep -m 1 -A 2 '[2-9]' <<< $'1\\n2\\n3\\n4\\n5'").stdout, "2\n3\n4\n");
});
test("grep --color=always uses GNU escape sequences", () => {
  eq(run("echo abc | grep --color=always -n b").stdout,
    "\x1b[32m\x1b[K1\x1b[m\x1b[K\x1b[36m\x1b[K:\x1b[m\x1b[Ka\x1b[01;31m\x1b[Kb\x1b[m\x1b[Kc\n");
});
test("grep -r, --include, --exclude, binary files", () => {
  eq(run("grep -r Year-end data").stdout, "data/archive/notes-2025.txt:Year-end notes: archive the old logs, renew the domain.\n");
  eq(run("grep -r Year-end data/archive/notes-2025.txt").stdout, "Year-end notes: archive the old logs, renew the domain.\n");
  eq(run("cd data && grep -rl Year-end").stdout, "archive/notes-2025.txt\n");
  eq(run("grep -rl --include='*.h' define src").stdout, "src/util.h\n");
  eq(run("grep -r --exclude-dir=archive Year-end data").status, 1);
  let r = run("grep JFIF photos/cat.jpg");
  eq(r.stdout, "");
  eq(r.stderr, "grep: photos/cat.jpg: binary file matches\n");
  eq(r.status, 0);
  eq(run("grep -I JFIF photos/cat.jpg").status, 1);
  eq(run("grep -a -o JFIF photos/cat.jpg").stdout, "JFIF\n");
  eq(run("grep apple data").stderr, "grep: data: Is a directory\n");
});
test("grep -z and -Z", () => {
  eq(run("printf 'one\\0two\\0' | grep -z t").stdout, "two\0");
  eq(run("grep -lZ apple fruit.txt").stdout, "fruit.txt\0");
});
test("grep -P uses JavaScript regular expressions", () => {
  eq(run("grep -oP '(?<=user )\\w+' data/app.log").stdout.split("\n")[0], "ana");
  eq(run("grep -P '(?i)APPLE' -c fruit.txt").stdout, "3\n");
});
test("egrep and fgrep warn and run grep -E / -F", () => {
  const r = run("egrep 'fig|kiwi' fruit.txt");
  eq(r.stderr, "egrep: warning: egrep is obsolescent; using grep -E\n");
  eq(r.stdout, "fig\nkiwi\n");
  eq(run("fgrep -c '.*' fruit.txt").stdout, "0\n");
});
test("grep in a pipeline is traced", () => {
  const r = run("grep apple fruit.txt | grep -c a");
  eq(r.stdout, "3\n");
  eq(r.trace.map((t) => t.cmd), ["grep", "grep"]);
  eq(r.trace[1].stdin, "apple\napple\napple\n");
});

/* ---- sed ---- */
test("sed printing, addresses and ranges", () => {
  eq(run("sed -n 2p fruit.txt").stdout, "banana\n");
  eq(run("sed -n '$p' fruit.txt").stdout, "kiwi\n");
  eq(run("sed -n '0,/apple/p' fruit.txt").stdout, "apple\n");
  eq(run("sed -n '1,/apple/p' fruit.txt").stdout, "apple\nbanana\ncherry\napple\n");
  eq(run("sed -n '2,+1p' fruit.txt").stdout, "banana\ncherry\n");
  eq(run("sed -n '2,~4p' fruit.txt").stdout, "banana\ncherry\napple\n");
  eq(run("sed -n '1~5p' fruit.txt").stdout, "apple\nbanana\ncherry\n");
  eq(run("sed -n '5,2p' fruit.txt").stdout, "date\n");
  eq(run("sed '2!d' fruit.txt").stdout, "banana\n");
  eq(run("sed -n '$=' access.log").stdout, run("grep -c '' access.log").stdout);
});
test("sed substitution flags and replacement escapes", () => {
  eq(run("sed 's/a/A/2g' <<< banana").stdout, "banAnA\n");
  eq(run("sed 's/x*/-/g' <<< abc").stdout, "-a-b-c-\n");
  eq(run("sed 's/a*/x/g' <<< baaac").stdout, "xbxcx\n");
  eq(run("sed -E 's/(\\w+) (\\w+)/\\u\\1 \\U\\2\\E!/' <<< 'hello world'").stdout, "Hello WORLD!\n");
  eq(run("sed 's/b/\\n/' <<< abc").stdout, "a\nc\n");
  eq(run("sed 's/E/x/Ig' <<< eEe").stdout, "xxx\n");
  eq(run("sed 'N;s/^b/X/M' <<< $'a\\nb'").stdout, "a\nX\n");
  eq(run("sed -E 's/a|ab/X/' <<< abc").stdout, "Xc\n");
  eq(run("sed 's/a/b/;s//c/' <<< aaa").stdout, "bca\n");
  eq(run("sed -n 's/an/AN/gp' fruit.txt").stdout, "bANANa\nbANANa\n");
});
test("sed text commands, hold space and branches", () => {
  eq(run("sed '1!G;h;$!d' <<< $'1\\n2\\n3'").stdout, "3\n2\n1\n");
  eq(run("sed ':a;N;$!ba;s/\\n/+/g' <<< $'1\\n2\\n3'").stdout, "1+2+3\n");
  eq(run("sed '$!N;s/\\n/ /' <<< $'1\\n2\\n3'").stdout, "1 2\n3\n");
  eq(run("sed 'N;P;D' <<< $'1\\n2\\n3'").stdout, "1\n2\n3\n");
  eq(run("sed '2i\\  indented' <<< $'a\\nb'").stdout, "a\n  indented\nb\n");
  eq(run("sed '1a after' <<< $'a\\nb'").stdout, "a\nafter\nb\n");
  eq(run("sed $'2,3c\\\\\\ngone' <<< $'a\\nb\\nc\\nd'").stdout, "a\ngone\nd\n");
  eq(run("sed 's/a/A/;T;s/b/B/' <<< ab").stdout, "AB\n");
  eq(run("sed 's/z/Z/;T;s/b/B/' <<< ab").stdout, "ab\n");
  eq(run("sed 'y/abc/ABC/' <<< aabbcc").stdout, "AABBCC\n");
  eq(run("sed 2q <<< $'a\\nb\\nc'").stdout, "a\nb\n");
  eq(run("sed 2Q <<< $'a\\nb\\nc'").stdout, "a\n");
  eq(run("sed q5 <<< a").status, 5);
});
test("sed l, =, F, z and missing final newline", () => {
  eq(run("sed -n l <<< $'a\\tb\\\\c\\001é'").stdout, "a\\tb\\\\c\\001\\303\\251$\n");
  eq(run("sed -n 'l 5' <<< abcdefgh").stdout, "abcd\\\nefgh$\n");
  eq(run("sed = <<< $'a\\nb'").stdout, "1\na\n2\nb\n");
  eq(run("sed -n F numbers.txt").stdout.split("\n")[0], "numbers.txt");
  eq(run("printf x | sed p").stdout, "x\nx");
  eq(run("printf x | sed 'a y'").stdout, "x\ny\n");
  eq(run("printf 'a\\nb' | sed N").stdout, "a\nb");
});
test("sed files: -s, -i with suffix, w, r, R", () => {
  eq(run("sed -s -n '$p' fruit.txt numbers.txt").stdout, "kiwi\n15\n");
  eq(run("sed -n '$p' fruit.txt numbers.txt").stdout, "15\n");
  const sh = shell();
  let r = sh.run("sed -i.bak '1d' numbers.txt; sed -s -n 1p numbers.txt numbers.txt.bak");
  eq(r.stdout, "7\n42\n");
  r = sh.run("sed -n '/apple/w out.txt' fruit.txt; sed -n '$=' out.txt");
  eq(r.stdout, "3\n");
  eq(run("sed '1r numbers.txt' <<< x").stdout.split("\n").slice(0, 3), ["x", "42", "7"]);
  eq(run("sed 'R numbers.txt' <<< $'a\\nb'").stdout, "a\n42\nb\n7\n");
  eq(run("sed -n 'w /dev/stdout' <<< hi").stdout, "hi\n");
  r = run("sed p nope.txt");
  eq(r.stderr, "sed: can't read nope.txt: No such file or directory\n");
  eq(r.status, 2);
});
test("sed -z, -E, -f, #n and the e command", () => {
  eq(run("printf 'a\\0b\\0' | sed -z 's/^/>/'").stdout, ">a\0>b\0");
  eq(run("sed -E 's/(p+)/[\\1]/' <<< apple").stdout, "a[pp]le\n");
  eq(run("printf '#n\\n/fig/p\\n' > s.sed; sed -f s.sed fruit.txt").stdout, "fig\n");
  eq(run("sed '1e echo first' <<< x").stdout, "first\nx\n");
  eq(run("sed 's/x/echo sub/e' <<< x").stdout, "sub\n");
});
test("sed compile errors match GNU", () => {
  const e = (script) => run("sed " + script + " <<< x");
  eq(e("k").stderr, "sed: -e expression #1, char 1: unknown command: 'k'\n");
  eq(e("k").status, 1);
  eq(e("'s/a/b'").stderr, "sed: -e expression #1, char 5: unterminated 's' command\n");
  eq(run("sed -e p -e 's/a' <<< x").stderr, "sed: -e expression #2, char 3: unterminated 's' command\n");
  eq(e("'s/a/b/q'").stderr, "sed: -e expression #1, char 7: unknown option to 's'\n");
  eq(e("'y/ab/c/'").stderr, "sed: -e expression #1, char 7: 'y' command strings have different lengths\n");
  eq(e("'b foo'").stderr, "sed: can't find label for jump to 'foo'\n");
  eq(e("'{p'").stderr, "sed: -e expression #1, char 0: unmatched '{'\n");
  eq(e("0p").stderr, "sed: -e expression #1, char 2: invalid usage of line address 0\n");
  eq(e("'s/\\(a/b/'").stderr, "sed: -e expression #1, char 8: Unmatched ( or \\(\n");
  eq(e("'s/x/\\1/'").stderr, "sed: -e expression #1, char 7: invalid reference \\1 on 's' command's RHS\n");
  eq(e("'1,2q'").stderr, "sed: -e expression #1, char 4: command only uses one address\n");
  eq(run("printf 'p\\nk\\n' > b.sed; sed -f b.sed <<< x").stderr, "sed: file b.sed line 2: unknown command: 'k'\n");
  const r = run("sed");
  has(r.stderr, "Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...");
  eq(r.status, 1);
});

/* ---- registry, help, man, explain, completion ---- */
test("every command answers --help and --version", () => {
  for (const name of ["grep", "egrep", "fgrep", "sed"]) {
    const def = GNUSH.commands[name];
    ok(def && def.pkg && def.summary && def.usage, name + " def");
    ok(Object.keys(def.flags).length > 10, name + " flags");
    const h = run(name + " --help");
    eq(h.status, 0, name + " --help status");
    has(h.stdout, "Usage: ");
    const v = run(name + " --version");
    eq(v.status, 0);
    has(v.stdout, "(GNU " + def.pkg + ")");
  }
  has(run("grep --version").stdout, "grep (GNU grep) 3.12");
  has(run("sed --version").stdout, "sed (GNU sed) 4.10");
});
test("man, explain and tab completion use the flag tables", () => {
  has(run("man grep").stdout, "--only-matching");
  has(run("man sed").stdout, "--in-place");
  const toks = GNUSH.explain("grep -n TODO notes.txt");
  const flag = toks.find((t) => t.text === "-n");
  ok(flag && /line number/.test(flag.note), "explain -n");
  const c = shell().complete("sed --in-pl");
  ok(c.candidates.some((x) => /^--in-place/.test(x)), "complete --in-place");
});
test("large input stays fast", () => {
  const t0 = Date.now();
  const r = run("grep -c -E 'ERROR|WARN' data/big.log; sed -n 's/\\(INFO\\|WARN\\)/[&]/gp' data/big.log | grep -c '\\['");
  ok(Date.now() - t0 < 3000, "took " + (Date.now() - t0) + " ms");
  eq(r.status, 0);
});

/* ---- adversarial QA (see tests/gnu/cases/grep-sed-adv.txt) ---- */
test("sed: endless loops and runaway buffers stop with a message", () => {
  const saved = GNUSH.MAX_MS;
  GNUSH.MAX_MS = 300;
  try {
    for (const script of [":a;ba", "G;D", ":a;s/x*/y/;ta"]) {
      const r = run("sed '" + script + "' <<< x");
      eq(r.status, 1, script);
      has(r.stderr, "sed: sandbox: script stopped after", script);
    }
  } finally { GNUSH.MAX_MS = saved; }
  const r = run("sed ':a;H;x;ba' <<< xxxxxxxxxx");
  eq(r.status, 1);
  has(r.stderr, "pattern or hold space grew past");
});
test("no internal error escapes on odd input", () => {
  for (const line of ["grep -f /dev/zero fruit.txt", "grep -P '(' <<< a", "sed -n l /dev/urandom", "grep -a -o . /dev/urandom",
    "grep -b -a x /dev/urandom", "sed 's/./&/g' /dev/urandom", "printf '\\xed\\xa0\\x80\\n' | grep -c ."]) {
    const r = run(line);
    ok(!/sandbox error|too much recursion/.test(r.stderr), line + ": " + r.stderr);
  }
});
test("characters outside the BMP count as one character", () => {
  eq(run("grep -o . <<< '😀'").stdout, "😀\n");
  eq(run("grep -c '^.$' <<< '😀'").stdout, "1\n");
  eq(run("grep -c '^..$' <<< '😀'").stdout, "0\n");
  eq(run("grep -o '[^a]' <<< '😀a'").stdout, "😀\n");
  eq(run("grep -o '[😀x]' <<< 'a😀x'").stdout, "😀\nx\n");
  eq(run("sed 's/./X/g' <<< '😀a'").stdout, "XX\n");
  eq(run("grep -o -b . <<< 'é😀x'").stdout, "0:é\n2:😀\n6:x\n");
});
test("UTF-8 byte input is decoded; bytes that are not UTF-8 make a binary file", () => {
  eq(run("printf 'caf\\xc3\\xa9\\n' | grep -o 'caf.'").stdout, "café\n");
  const r = run("printf 'abc\\nabc\\x80\\nabc\\n' | grep abc");
  eq(r.stdout, "abc\nabc\n");
  eq(r.stderr, "grep: (standard input): binary file matches\n");
  eq(r.status, 0);
  eq(run("printf 'abc\\x80\\n' | grep -c abc").stdout, "1\n");
  eq(run("printf 'abc\\x80\\n' | grep -a abc").stdout, "abc\x80\n");
  eq(run("printf '\\x80\\xff\\n' | sed -n l").stdout, "\\200\\377$\n");
  eq(run("printf 'a\\x80b\\n' | sed 's/b/X/'").stdout, "a\x80X\n");
});
test("grep: -NUM context, also in bundles, but not option arguments", () => {
  eq(run("grep -5n kiwi fruit.txt").stdout.split("\n")[0], "7-elderberry");
  eq(run("grep -n1 kiwi fruit.txt").stdout, "11-cherry\n12:kiwi\n");
  const a = run("grep -A -1 x fruit.txt");
  eq(a.stderr, "grep: -1: invalid context length argument\n");
  eq(run("grep -e -1 fruit.txt").status, 1);
  eq(run("grep --regexp -1 fruit.txt").status, 1);
  eq(run("grep -m -1 apple fruit.txt").stdout, "apple\napple\napple\n");
});
test("grep: -T, -l over -c, standard input read once, bad --color", () => {
  eq(run("grep -T -n apple fruit.txt").stdout, " 1:\tapple\n 4:\tapple\n 9:\tapple\n");
  eq(run("grep -T apple fruit.txt").stdout, "apple\napple\napple\n");
  eq(run("grep -lc apple fruit.txt numbers.txt").stdout, "fruit.txt\n");
  eq(run("echo kiwi | grep -c kiwi - -").stdout, "(standard input):1\n(standard input):0\n");
  const c = run("grep --color=bogus x fruit.txt");
  eq(c.status, 0);
  has(c.stdout, "Usage: grep [OPTION]... PATTERNS [FILE]...");
  eq(run("grep -P '\\p{L}+' -o <<< 'añb'").stdout, "añb\n");
  eq(run("grep '[à-ü]' <<< é").stderr, "grep: Invalid collation character\n");
  eq(run("grep '[[:alpha:]-z]' <<< -").stderr, "grep: Invalid range end\n");
});
test("sed: hold space keeps its own missing-newline flag", () => {
  eq(run("printf a | sed G").stdout, "a\n\n");
  eq(run("printf a | sed 'H;g'").stdout, "\na");
  eq(run("printf 'a\\nb' | sed '1h;2g'").stdout, "a\na\n");
  eq(run("printf a | sed x").stdout, "\n");
});
test("sed: -z joins with NUL, l 1, addr,~N, blanks between s flags", () => {
  eq(run("printf 'a\\0b\\0' | sed -z 'G'").stdout, "a\0\0b\0\0");
  eq(run("printf 'a\\0b\\0' | sed -z '$!N;s/\\n/+/'").stdout, "a\0b\0");
  eq(run("sed -n 'l 1' <<< abc").stdout, "\\\na\\\nb\\\nc$\n");
  eq(run("seq 10 | sed -n '4,~4p'").stdout, "4\n5\n6\n7\n8\n");
  eq(run("sed -n '0~0p' fruit.txt").stderr, "sed: -e expression #1, char 4: invalid usage of line address 0\n");
  eq(run("sed 's/a/b/ g' <<< aa").stdout, "bb\n");
  eq(run("sed 's/[/]/X/' <<< a/b").stdout, "aXb\n");
  eq(run("sed 's/[/X/' <<< a").stderr, "sed: -e expression #1, char 6: unterminated 's' command\n");
});
test("sed: escapes, case conversion and error positions", () => {
  eq(run("sed 's/\\x2e/X/' <<< a.b").stdout, "X.b\n", "\\x2e is a regex dot, as in GNU");
  eq(run("sed 's/x/\\xc3\\xa9/' <<< x").stdout, "é\n");
  eq(run("sed 's/x/a\\c/' <<< x").stdout, "a\\\n");
  eq(run("sed 's/x/\\c\\\\/' <<< x").stdout, "\x1c\n");
  eq(run("sed 's/.*/\\U&/' <<< straße").stdout, "STRAßE\n");
  eq(run("sed 's/.*/\\L&/' <<< İ").stdout, "i\n");
  eq(run("sed 's/[α-ω]/X/' <<< β").stderr, "sed: -e expression #1, char 12: Invalid collation character\n");
  eq(run("sed '#nx' numbers.txt").stdout, "");
  eq(run("printf '1d\\n2{\\np\\n' > bad.sed; sed -f bad.sed fruit.txt").stderr, "sed: file bad.sed line 2: unmatched '{'\n");
});
test("sed -i: needs a writable directory, not a writable file", () => {
  const r = run("chmod 444 fruit.txt; sed -i 1d fruit.txt; echo $?; sed -n 1p fruit.txt; stat -c %a fruit.txt 2>/dev/null || true");
  ok(/^0\nbanana\n/.test(r.stdout), r.stdout);
  const d = run("chmod 555 data; sed -i 1d data/readme.txt; echo $?");
  has(d.stderr, "sed: couldn't open temporary file data/sed");
  has(d.stdout, "4");
});

test("nested repetition runs in linear time (no exponential backtracking)", () => {
  const t0 = Date.now();
  eq(run("grep -E '(a|aa)+$' <<< " + "a".repeat(60) + "b").status, 1);
  eq(run("grep '\\(a*\\)*b' <<< " + "a".repeat(60) + "c").status, 1);
  eq(run("grep -E '(\\w+\\s?)+$' <<< " + "a".repeat(60) + "!").status, 1);
  eq(run("grep -oE '(a*)*b' <<< 'aaab " + "a".repeat(60) + "c ab'").stdout, "aaab\nab\n");
  eq(run("sed -E 's/((a|aa)+)b/[\\1]/' <<< aaaaaab").stdout, "[aaaaaa]\n");
  eq(run("sed -E 's/(a|ab)(c|bcd)(d*)/[\\1|\\2|\\3]/' <<< abcd").stdout, "[a|bcd|]\n");
  ok(Date.now() - t0 < 3000, "took " + (Date.now() - t0) + " ms");
});

done("grep-sed");
