/* Engine tests: parser, expansions, redirections, here-docs, control flow,
   VFS errors, getopt, glob, trace, explain, completion.
   Run: scratchpad/jsnode /w/tests/gnu/engine.test.js */
"use strict";
process.env.GNUSH_ENGINE_ONLY = "1";
const { GNUSH, shell, test, eq, ok, has, done } = require("./load.js");

// Test-only programs (names that no real command file uses).
GNUSH.register("tcat", { pkg: "test", summary: "copy stdin or files to stdout", usage: "tcat [FILE]...", flags: { "-n": "number lines" },
  fn(ctx) {
    if (!ctx.args.length) { ctx.out(ctx.stdin); return 0; }
    let st = 0;
    for (const f of ctx.args) {
      if (f === "-") { ctx.out(ctx.stdin); continue; }
      try { ctx.out(ctx.fs.read(f)); } catch (e) { st = ctx.fail(e, f); }
    }
    return st;
  } });
GNUSH.register("targs", { pkg: "test", summary: "print each argument in angle brackets", usage: "targs [ARG]...",
  fn(ctx) { ctx.out(ctx.args.map((a) => "<" + a + ">").join("") + "\n"); return 0; } });
GNUSH.register("tupper", { pkg: "test", summary: "upper-case stdin", usage: "tupper",
  fn(ctx) { ctx.out(ctx.stdin.toUpperCase()); return 0; } });
GNUSH.register("tyes", { pkg: "test", summary: "print y forever", usage: "tyes",
  fn(ctx) { for (;;) ctx.out("y\n"); } });
GNUSH.register("thead", { pkg: "test", summary: "first line of stdin", usage: "thead",
  fn(ctx) { ctx.out(ctx.stdin.split("\n")[0] + "\n"); return 0; } });
GNUSH.register("tstatus", { pkg: "test", summary: "exit with the given status", usage: "tstatus N",
  fn(ctx) { return +ctx.args[0]; } });
GNUSH.register("tenv", { pkg: "test", summary: "print one environment variable", usage: "tenv NAME",
  fn(ctx) { ctx.out((ctx.env[ctx.args[0]] == null ? "(unset)" : ctx.env[ctx.args[0]]) + "\n"); return 0; } });
GNUSH.register("tthrow", { pkg: "test", summary: "throw", usage: "tthrow", fn() { throw new Error("boom"); } });
GNUSH.register("tls", { pkg: "coreutils", summary: "list", usage: "tls [OPTION]... [FILE]...",
  flags: { "-l": "use a long listing format", "-a": "do not ignore entries starting with .", "--all": "do not ignore entries starting with .", "-h": "with -l, print sizes like 1K 234M 2G", "--color=WHEN": "color the output" },
  fn(ctx) { const r = ctx.getopt({ short: "lah", long: { all: "a", color: "color::" } }); if (r.error) return ctx.usage(r.error, 2); ctx.out(JSON.stringify(r.opts) + " " + r.rest.join(",") + "\n"); return 0; } });

const R = (line, opts) => {
  const sh = shell(Object.assign({ interactive: true }, opts || {}));
  return sh.run(line);
};
const out = (line, opts) => R(line, opts).stdout;

/* ------------------------------------------------------------------ */
test("echo basics", () => {
  eq(out("echo hello   world"), "hello world\n");
  eq(out("echo -n hi"), "hi");
  eq(out("echo -e 'a\\tb\\nc'"), "a\tb\nc\n");
  eq(out("echo -e 'stop\\cnot'"), "stop");
  eq(out("echo -E 'a\\nb'"), "a\\nb\n");
  eq(out("echo"), "\n");
  eq(out("echo -x"), "-x\n");
});
test("quoting", () => {
  eq(out("echo 'single $HOME' \"double $HOME\""), "single $HOME double /home/learner\n");
  eq(out("echo a\\ b \\$HOME"), "a b $HOME\n");
  eq(out("echo \"a\\\"b\" 'it'\\''s'"), "a\"b it's\n");
  eq(out("echo $'tab\\there' $'\\x41\\101'"), "tab\there AA\n");
  eq(out("targs '' \"\" a''b"), "<><><ab>\n");
  eq(out("echo \"line1\nline2\""), "line1\nline2\n");
  eq(out("echo \"\\$ \\` \\\\ \\a\""), "$ ` \\ \\a\n");
});
test("comments and line continuation", () => {
  eq(out("echo a # comment\necho b"), "a\nb\n");
  eq(out("echo a#b"), "a#b\n");
  eq(out("echo one \\\ntwo"), "one two\n");
});
test("parameter expansion", () => {
  const sh = shell();
  eq(sh.run("x=hello; echo $x ${x} ${#x}").stdout, "hello hello 5\n");
  eq(sh.run("echo ${unset:-def} ${x:-def} ${unset-d2} ${x:+alt} [${unset:+alt}]").stdout, "def hello d2 alt []\n");
  eq(sh.run("echo ${y:=assigned}; echo $y").stdout, "assigned\nassigned\n");
  eq(sh.run("f=archive.tar.gz; echo ${f%.gz} ${f%%.*} ${f#*.} ${f##*.}").stdout, "archive.tar archive tar.gz gz\n");
  eq(sh.run("p=/usr/local/bin; echo ${p/local/LOCAL} ${p//\\//:} ${p/#\\/usr/U} ${p/%bin/B}").stdout, "/usr/LOCAL/bin :usr:local:bin U/local/bin /usr/local/B\n");
  eq(sh.run("s=Hello; echo ${s^^} ${s,,} ${s:1:3} ${s: -2} ${s:2}").stdout, "HELLO hello ell lo llo\n");
  eq(sh.run("n=x; x=42; echo ${!n}").stdout, "42\n");
  const r = sh.run("echo ${zz:?not set}");
  eq(r.status, 1);
  has(r.stderr, "zz: not set");
  eq(sh.run("echo ${#}").stdout, "0\n");
});
test("special parameters", () => {
  const sh = shell();
  eq(sh.run("false; echo $?; true; echo $?").stdout, "1\n0\n");
  eq(sh.run("set -- a 'b c' d; echo $# $1 $2 $3; echo \"$*\"").stdout, "3 a b c d\na b c d\n");
  eq(sh.run("set -- a 'b c'; targs \"$@\"; targs $@; targs \"$*\"").stdout, "<a><b c>\n<a><b><c>\n<a b c>\n");
  eq(sh.run("set --; targs \"$@\" x").stdout, "<x>\n");
  eq(sh.run("echo $0 $$").stdout, "bash 4242\n");
  eq(sh.run("IFS=:; set -- a b; echo \"$*\"").stdout, "a:b\n");
});
test("command substitution", () => {
  eq(out("echo $(echo hi) `echo there`"), "hi there\n");
  eq(out("x=$(printf 'a\\n\\n\\n'); echo \"[$x]\""), "[a]\n");
  eq(out("echo $(echo $(echo nested))"), "nested\n");
  eq(out("x=$(false); echo $?"), "1\n");
  eq(out("echo \"$(echo 'a  b')\" $(echo 'a  b')"), "a  b a b\n");
  eq(out("cd /tmp; x=$(cd /; pwd); echo $x $PWD"), "/ /tmp\n");
  eq(out("echo $(< notes.txt) | tcat", {}).split(" ").slice(0, 2).join(" "), "Shopping: milk,");
});
test("arithmetic", () => {
  eq(out("echo $((1 + 2 * 3)) $(( (1+2)*3 )) $((7/2)) $((7%3)) $((2**10)) $((-7/2))"), "7 9 3 1 1024 -3\n");
  eq(out("x=5; echo $((x+1)) $(($x*2)) $((x++)) $x $((++x)) $((x-=2))"), "6 10 5 6 7 5\n");
  eq(out("echo $((0x1F)) $((010)) $((2#1010)) $((16#ff))"), "31 8 10 255\n");
  eq(out("echo $((1<2)) $((3==3 && 0)) $((5>3 ? 10 : 20)) $((~0)) $((1<<4)) $((6&3)) $((6|3)) $((6^3))"), "1 0 10 -1 16 2 7 5\n");
  eq(out("echo $((9223372036854775807 + 1))"), "-9223372036854775808\n");
  eq(out("a=3; b=a; echo $((b+1))"), "4\n");
  eq(out("((x=3*4)); echo $x; (( x > 10 )) && echo big"), "12\nbig\n");
  const r = R("echo $((1/0))");
  eq(r.status, 1);
  has(r.stderr, "division by 0");
  eq(out("let a=2+3 b=a*2; echo $a $b"), "5 10\n");
});
test("brace expansion", () => {
  eq(out("echo {a,b,c}"), "a b c\n");
  eq(out("echo x{1..3}y"), "x1y x2y x3y\n");
  eq(out("echo {3..1} {a..e..2} {01..03} {0..10..5}"), "3 2 1 a c e 01 02 03 0 5 10\n");
  eq(out("echo {a,b}{1,2}"), "a1 a2 b1 b2\n");
  eq(out("echo {a,{b,c}}"), "a b c\n");
  eq(out("echo {a} {} '{a,b}' \"{a,b}\" a{b"), "{a} {} {a,b} {a,b} a{b\n");
  eq(out("echo ${HOME}{1,2}"), "/home/learner1 /home/learner2\n");
});
test("tilde expansion", () => {
  eq(out("echo ~ ~/data ~root '~' \"~\""), "/home/learner /home/learner/data /root ~ ~\n");
  eq(out("cd /tmp; cd /etc; echo ~-  ~+"), "/tmp /etc\n");
  eq(out("x=~/a:~/b; echo $x"), "/home/learner/a:/home/learner/b\n");
});
test("word splitting", () => {
  eq(out("x='a   b  c'; targs $x; targs \"$x\""), "<a><b><c>\n<a   b  c>\n");
  eq(out("x=' lead trail '; targs $x"), "<lead><trail>\n");
  eq(out("IFS=:; x='a:b::c'; targs $x"), "<a><b><><c>\n");
  eq(out("x=''; targs $x \"$x\""), "<>\n");
  eq(out("x='a b'; targs pre$x"), "<prea><b>\n");
});
test("globbing", () => {
  eq(out("echo *.txt"), "fruit.txt notes.txt numbers.txt poem.txt words.txt\n");
  eq(out("echo data/*.log"), "data/app.log data/big.log data/old.log\n");
  eq(out("echo src/*.[ch]"), "src/hello.c src/util.c src/util.h\n");
  eq(out("echo nomatch*.xyz"), "nomatch*.xyz\n");
  eq(out("echo '*.txt' \"*.txt\" \\*.txt"), "*.txt *.txt *.txt\n");
  eq(out("echo .b*"), ".bash_history .bashrc\n");
  eq(out("echo */"), "data/ photos/ src/\n");
  eq(out("echo photos/[!bc]*"), "photos/mountain.jpg photos/party.jpg photos/sunset.jpg\n");
  eq(out("echo /etc/host*"), "/etc/hostname /etc/hosts\n");
  eq(out("x='*.csv'; echo $x \"$x\""), "people.csv *.csv\n");
  eq(out("echo [[:upper:]]*"), "[[:upper:]]*\n");
  eq(out("set -f; echo *.csv"), "*.csv\n");
});
test("VFS glob directly", () => {
  const fs = shell().fs;
  eq(fs.glob("src/*.c"), ["src/hello.c", "src/util.c"]);
  eq(fs.glob("/usr/share/dict/w*"), ["/usr/share/dict/words"]);
  eq(fs.glob("*/*.csv"), ["data/sales.csv"]);
  eq(fs.glob("nothing*"), []);
  eq(fs.glob("data/archive/*"), ["data/archive/2025-q4.csv", "data/archive/notes-2025.txt"]);
});
test("pipelines and trace", () => {
  const sh = shell();
  const r = sh.run("echo hello | tupper | tcat");
  eq(r.stdout, "HELLO\n");
  eq(r.trace.length, 3);
  eq(r.trace.map((t) => t.cmd), ["echo", "tupper", "tcat"]);
  eq(r.trace[1].stdin, "hello\n");
  eq(r.trace[1].stdout, "HELLO\n");
  eq(r.trace.map((t) => t.stageIndex), [0, 1, 2]);
  eq(r.trace.map((t) => t.pipelineIndex), [0, 0, 0]);
  const r2 = sh.run("echo a; echo b | tcat");
  eq(r2.trace.map((t) => [t.pipelineIndex, t.stageIndex]), [[0, 0], [1, 0], [1, 1]]);
  eq(sh.run("tyes | thead").stdout, "y\n");
  eq(sh.run("tyes | thead; echo ${PIPESTATUS[@]}").stdout, "y\n141 0\n");
  eq(sh.run("tstatus 3 | tstatus 0; echo $?; set -o pipefail; tstatus 3 | tstatus 0; echo $?").stdout, "0\n3\n");
  eq(sh.run("! tstatus 1; echo $?").stdout, "0\n");
  eq(sh.run("echo x | read v; echo \"[$v]\"").stdout, "[]\n");
  eq(sh.run("echo err >&2 |& tupper").stdout, "ERR\n");
});
test("lists and exit status", () => {
  eq(out("true && echo yes || echo no; false && echo yes || echo no"), "yes\nno\n");
  eq(out("false; echo $?; tstatus 7; echo $?"), "1\n7\n");
  eq(out("tstatus 300; echo $?"), "44\n");
  eq(out("echo a; echo b ; echo c"), "a\nb\nc\n");
});
test("redirections", () => {
  const sh = shell();
  sh.run("echo first > out.txt; echo second >> out.txt");
  eq(sh.fs.read("out.txt"), "first\nsecond\n");
  eq(sh.run("tcat < out.txt").stdout, "first\nsecond\n");
  eq(sh.run("tcat nope 2> err.txt; tcat err.txt").stdout, "tcat: nope: No such file or directory\n");
  let r = sh.run("tcat nope 2>/dev/null; echo $?");
  eq(r.stdout, "1\n"); eq(r.stderr, "");
  r = sh.run("{ echo out; echo err >&2; } > both.txt 2>&1; tcat both.txt");
  eq(r.stdout, "out\nerr\n");
  r = sh.run("{ echo out; echo err >&2; } 2>&1 > only.txt");
  eq(r.stdout, "err\n");
  eq(sh.fs.read("only.txt"), "out\n");
  sh.run("echo all &> amp.txt; tcat nope &>> amp.txt");
  eq(sh.fs.read("amp.txt"), "all\ntcat: nope: No such file or directory\n");
  r = sh.run("echo x > /nonexistent/dir/file");
  eq(r.status, 1);
  eq(r.stderr, "bash: /nonexistent/dir/file: No such file or directory\n");
  r = sh.run("echo x > /etc/passwd");
  eq(r.stderr, "bash: /etc/passwd: Permission denied\n");
  r = sh.run("echo x > data");
  eq(r.stderr, "bash: data: Is a directory\n");
  r = sh.run("tcat < missing.txt");
  eq(r.stderr, "bash: missing.txt: No such file or directory\n");
  eq(r.status, 1);
  r = sh.run("f=; echo x > $f");
  has(r.stderr, "ambiguous redirect");
  sh.run("> empty.txt");
  eq(sh.fs.read("empty.txt"), "");
  eq(sh.run("echo to-null > /dev/null; echo $?").stdout, "0\n");
  eq(sh.run("echo hi > /dev/stderr").stderr, "hi\n");
  eq(sh.run("tcat /dev/null; echo done").stdout, "done\n");
  eq(sh.run("echo x 1>&2").stderr, "x\n");
  eq(sh.run("echo a >f1; echo b >>f1; tcat <f1 | tupper").stdout, "A\nB\n");
});
test("here-documents and here-strings", () => {
  const sh = shell();
  eq(sh.run("tcat <<EOF\nhello $USER\n$((1+1)) $(echo sub)\nEOF").stdout, "hello learner\n2 sub\n");
  eq(sh.run("tcat <<'EOF'\nhello $USER\nEOF").stdout, "hello $USER\n");
  eq(sh.run("tcat <<\"EOF\"\n`x` $y\nEOF").stdout, "`x` $y\n");
  eq(sh.run("tcat <<-EOF\n\t\tindented\n\tEOF").stdout, "indented\n");
  eq(sh.run("tcat <<EOF | tupper\nabc\nEOF").stdout, "ABC\n");
  eq(sh.run("tcat <<A; tcat <<B\none\nA\ntwo\nB").stdout, "one\ntwo\n");
  eq(sh.run("tcat <<< 'here string'").stdout, "here string\n");
  eq(sh.run("x=5; tcat <<< \"x is $x\"").stdout, "x is 5\n");
  eq(sh.run("tcat <<EOF\n'quotes' \"stay\" \\$ \\\\\nEOF").stdout, "'quotes' \"stay\" $ \\\n");
  const r = sh.run("tcat <<EOF\nno end");
  eq(r.stdout, "no end\n");
  has(r.stderr, "here-document");
});
test("if / elif / else", () => {
  eq(out("if true; then echo a; fi"), "a\n");
  eq(out("if false; then echo a; else echo b; fi"), "b\n");
  eq(out("x=2; if [ $x -eq 1 ]; then echo one; elif [ $x -eq 2 ]; then echo two; else echo other; fi"), "two\n");
  eq(out("if [ -d data ] && [ -f notes.txt ]; then echo both; fi"), "both\n");
  eq(out("if ! [ -e nope ]; then echo missing; fi"), "missing\n");
  eq(out("if\ntrue\nthen\necho multi\nfi"), "multi\n");
});
test("for loops", () => {
  eq(out("for i in 1 2 3; do echo $i; done"), "1\n2\n3\n");
  eq(out("for f in *.csv src/*.h; do echo \"[$f]\"; done"), "[people.csv]\n[src/util.h]\n");
  eq(out("for i in {1..5}; do [ $i -eq 3 ] && continue; [ $i -eq 5 ] && break; echo $i; done"), "1\n2\n4\n");
  eq(out("for ((i=0; i<3; i++)); do echo -n $i; done; echo"), "012\n");
  eq(out("set -- x y; for a; do echo $a; done"), "x\ny\n");
  eq(out("for i in a b; do for j in 1 2; do [ $j = 2 ] && continue 2; echo $i$j; done; done"), "a1\nb1\n");
  eq(out("for i in 1 2 3\ndo\n  echo $i\ndone | tcat"), "1\n2\n3\n");
});
test("while / until / read loops", () => {
  eq(out("i=0; while [ $i -lt 3 ]; do echo $i; i=$((i+1)); done"), "0\n1\n2\n");
  eq(out("i=3; until [ $i -eq 0 ]; do echo $i; ((i--)); done"), "3\n2\n1\n");
  eq(out("while read -r line; do echo \"> $line\"; done < fruit.txt | thead"), "> apple\n");
  eq(out("n=0; while read l; do n=$((n+1)); done < people.csv; echo $n"), "16\n");
  eq(out("while IFS=, read -r name age city dept; do echo \"$name is $age\"; done <<EOF\nAna,34,Monterrey,Eng\nBen,28,Austin,Sales\nEOF"), "Ana is 34\nBen is 28\n");
  eq(out("printf 'a\\nb\\nc' | while read x; do echo $x; done"), "a\nb\n");
});
test("case", () => {
  eq(out("case apple in a*) echo A;; b*) echo B;; esac"), "A\n");
  eq(out("case x.txt in *.jpg|*.png) echo image;; *.txt) echo text;; *) echo other;; esac"), "text\n");
  eq(out("case Z in [a-z]) echo lower;; [A-Z]) echo upper;; esac"), "upper\n");
  eq(out("case q in (q) echo paren;; esac"), "paren\n");
  eq(out("case a in a) echo one;& b) echo two;; c) echo three;; esac"), "one\ntwo\n");
  eq(out("x='*'; case abc in \"$x\") echo lit;; $x) echo glob;; esac"), "glob\n");
  eq(out("case nomatch in a) echo a;; esac; echo $?"), "0\n");
});
test("functions", () => {
  eq(out("greet() { echo \"hi $1\"; }; greet you"), "hi you\n");
  eq(out("function sq { echo $(( $1 * $1 )); }; sq 7"), "49\n");
  eq(out("f() { local x=inner; echo $x; }; x=outer; f; echo $x"), "inner\nouter\n");
  eq(out("f() { return 3; }; f; echo $?"), "3\n");
  eq(out("f() { echo $#; shift; echo $1; }; f a b c"), "3\nb\n");
  eq(out("fact() { if [ $1 -le 1 ]; then echo 1; else echo $(( $1 * $(fact $(($1-1))) )); fi; }; fact 5"), "120\n");
  eq(out("f() { g; }; g() { echo from-g; }; f"), "from-g\n");
  const r = R("f() { f; }; f");
  has(r.stderr, "maximum function nesting level exceeded");
  eq(out("f() { echo $1; }; set -- outer; f inner; echo $1"), "inner\nouter\n");
});
test("subshells and groups", () => {
  eq(out("x=1; (x=2; echo $x); echo $x"), "2\n1\n");
  eq(out("(cd /etc; pwd); pwd"), "/etc\n/home/learner\n");
  eq(out("{ echo a; echo b; } | tupper"), "A\nB\n");
  eq(out("x=1; { x=2; }; echo $x"), "2\n");
  eq(out("(exit 4); echo $?"), "4\n");
});
test("[[ ]] conditionals", () => {
  eq(out("[[ -f notes.txt && -d data ]] && echo ok"), "ok\n");
  eq(out("x='a b'; [[ $x == 'a b' ]] && echo eq"), "eq\n");
  eq(out("[[ foo.txt == *.txt ]] && echo glob; [[ foo.txt == '*.txt' ]] || echo literal"), "glob\nliteral\n");
  eq(out("[[ 2024-05 =~ ^([0-9]+)-([0-9]+)$ ]] && echo ${BASH_REMATCH[1]} ${BASH_REMATCH[2]}"), "2024 05\n");
  eq(out("[[ 10 -gt 9 ]] && echo num; [[ 10 > 9 ]] || echo str"), "num\nstr\n");
  eq(out("[[ ! -e nope ]] && echo none"), "none\n");
  eq(out("[[ -z '' && -n x ]] && echo zn"), "zn\n");
  eq(out("[[ (1 -eq 1) || (1 -eq 2) ]] && echo grp"), "grp\n");
  eq(out("x=5; [[ $x -lt 10 ]] && echo less"), "less\n");
});
test("test and [", () => {
  eq(out("[ a = a ] && echo y; [ a != b ] && echo y2; test 3 -lt 4 && echo y3"), "y\ny2\ny3\n");
  eq(out("[ -n \"\" ] || echo empty; [ -z \"\" ] && echo z"), "empty\nz\n");
  eq(out("[ -r /etc/shadow ] || echo noread; [ -w /etc/passwd ] || echo nowrite; [ -x /usr ] && echo x"), "noread\nnowrite\nx\n");
  eq(out("[ data/big.log -nt data/old.log ] && echo newer"), "newer\n");
  eq(out("[ 1 -eq 1 -a 2 -eq 2 ] && echo and; [ 1 -eq 2 -o 2 -eq 2 ] && echo or"), "and\nor\n");
  eq(out("[ \\( 1 -eq 1 \\) ] && echo paren"), "paren\n");
  let r = R("[ 1 -eq a ]");
  eq(r.status, 2); eq(r.stderr, "bash: [: a: integer expected\n");
  r = R("[ a");
  eq(r.status, 2); eq(r.stderr, "bash: [: missing `]'\n");
  r = R("[ a b c ]");
  eq(r.stderr, "bash: [: b: binary operator expected\n");
  r = R("test a b c d e");
  eq(r.status, 2); has(r.stderr, "too many arguments");
  eq(out("[ ]; echo $?; [ x ]; echo $?"), "1\n0\n");
});
test("printf", () => {
  eq(out("printf '%s-%s\\n' a b c d"), "a-b\nc-d\n");
  eq(out("printf '%d %i %x %X %o %c\\n' 42 -7 255 255 8 hello"), "42 -7 ff FF 10 h\n");
  eq(out("printf '[%5s][%-5s][%.2s]\\n' ab ab abcdef"), "[   ab][ab   ][ab]\n");
  eq(out("printf '%05d|%+d|% d|%5.1f|%e|%g|%g\\n' 42 5 5 3.14159 1234.5 0.0001 1e10"), "00042|+5| 5|  3.1|1.234500e+03|0.0001|1e+10\n");
  eq(out("printf '%%|%b|%q\\n' 'a\\tb' 'a b'"), "%|a\tb|a\\ b\n");
  eq(out("printf '%s\\n'"), "\n");
  eq(out("printf 'no newline'"), "no newline");
  eq(out("printf '%d\\n' \"'A\""), "65\n");
  eq(out("printf -v v '%03d' 5; echo $v"), "005\n");
  eq(out("printf '%#x %#o\\n' 255 8"), "0xff 010\n");
  const r = R("printf '%d\\n' abc");
  eq(r.stdout, "0\n"); eq(r.status, 1); has(r.stderr, "printf: abc: invalid number");
});
test("read", () => {
  eq(out("read a b c <<< 'x y z w'; echo \"$a|$b|$c\""), "x|y|z w\n");
  eq(out("read -r line <<< 'back\\slash'; echo \"$line\""), "back\\slash\n");
  eq(out("read line <<< 'back\\slash'; echo \"$line\""), "backslash\n");
  eq(out("read <<< '  spaced  '; echo \"[$REPLY]\""), "[  spaced  ]\n");
  eq(out("read v <<< '  spaced  '; echo \"[$v]\""), "[spaced]\n");
  eq(out("read -a arr <<< 'p q r'; echo ${arr[1]} ${#arr[@]}"), "q 3\n");
  eq(out("IFS=: read -r u x uid rest < /etc/passwd; echo $u $uid"), "root 0\n");
  eq(out("read x < /dev/null; echo $?"), "1\n");
  eq(out("{ read a; read b; } < fruit.txt; echo $a $b"), "apple banana\n");
  eq(out("read -n 3 x <<< abcdef; echo $x"), "abc\n");
});
test("variables, export, env of children", () => {
  const sh = shell();
  eq(sh.run("X=1; tenv X; export X; tenv X").stdout, "(unset)\n1\n");
  eq(sh.run("Y=temp tenv Y; echo \"[$Y]\"").stdout, "temp\n[]\n");
  eq(sh.run("export Z=zed; tenv Z; unset Z; tenv Z").stdout, "zed\n(unset)\n");
  eq(sh.run("readonly R=1; R=2; echo $R").stdout, "1\n");
  has(sh.run("readonly R2=1; R2=2").stderr, "R2: readonly variable");
  eq(sh.run("declare -i n=5; n+=3; echo $n").stdout, "8\n");
  eq(sh.run("a+=x; a+=y; echo $a").stdout, "xy\n");
  eq(sh.run("declare -A m; m[k]=v; m[z]=w; echo ${m[k]} ${#m[@]}").stdout, "v 2\n");
  eq(sh.run("arr=(one two three); arr[5]=six; echo ${arr[@]} ${#arr[@]} ${!arr[@]}").stdout, "one two three six 4 0 1 2 5\n");
  eq(sh.run("arr=(x y z); echo ${arr[-1]} ${arr[@]:1}").stdout, "z y z\n");
  eq(sh.run("arr=(a b); arr+=(c); echo ${arr[*]}").stdout, "a b c\n");
  has(sh.run("declare -p arr").stdout, 'declare -a arr=([0]="a" [1]="b" [2]="c")');
  has(sh.run("export -p").stdout, 'declare -x HOME="/home/learner"');
});
test("set -e, set -u, set -x", () => {
  let r = R("set -e; echo a; false; echo b");
  eq(r.stdout, "a\n"); eq(r.status, 1); eq(r.exit, true);
  eq(out("set -e; false || echo rescued; if false; then :; fi; echo still"), "rescued\nstill\n");
  eq(out("set -e; false && echo no; echo after"), "after\n");
  r = R("set -u; echo $nope; echo after");
  has(r.stderr, "nope: unbound variable");
  r = R("set -x; echo hi 'a b'");
  eq(r.stderr, "+ echo hi 'a b'\n");
});
test("aliases", () => {
  const sh = shell();
  eq(sh.run("alias hi='echo hello'; hi there").stdout, "hello there\n");
  eq(sh.run("alias hi").stdout, "alias hi='echo hello'\n");
  eq(sh.run("unalias hi; hi").status, 127);
  eq(sh.run("alias ll").stdout, "alias ll='ls -l'\n");
});
test("cd, pwd, pushd", () => {
  const sh = shell();
  eq(sh.run("cd data && pwd").stdout, "/home/learner/data\n");
  eq(sh.run("cd ..; pwd; cd -").stdout, "/home/learner\n/home/learner/data\n");
  eq(sh.run("cd; pwd; cd ~/src; pwd").stdout, "/home/learner\n/home/learner/src\n");
  let r = sh.run("cd nope");
  eq(r.stderr, "bash: cd: nope: No such file or directory\n"); eq(r.status, 1);
  r = sh.run("cd /etc/passwd");
  eq(r.stderr, "bash: cd: /etc/passwd: Not a directory\n");
  r = sh.run("cd /root");
  eq(r.stderr, "bash: cd: /root: Permission denied\n");
  r = sh.run("cd a b");
  eq(r.stderr, "bash: cd: too many arguments\n"); eq(r.status, 2);
  eq(sh.run("cd /bin; pwd; pwd -P").stdout, "/bin\n/usr/bin\n");
  eq(sh.run("cd /tmp; pushd /etc >/dev/null; pwd; popd >/dev/null; pwd").stdout, "/etc\n/tmp\n");
  eq(sh.prompt(), "[learner@gnu tmp]$ ");
  sh.run("cd");
  eq(sh.prompt(), "[learner@gnu ~]$ ");
});
test("command lookup and errors", () => {
  let r = R("nosuchcmd arg");
  eq(r.status, 127); eq(r.stderr, "bash: nosuchcmd: command not found\n");
  r = R("./nope");
  eq(r.status, 127); eq(r.stderr, "bash: ./nope: No such file or directory\n");
  r = R("/etc");
  eq(r.status, 126); eq(r.stderr, "bash: /etc: Is a directory\n");
  r = R("./notes.txt");
  eq(r.status, 126); eq(r.stderr, "bash: ./notes.txt: Permission denied\n");
  GNUSH.knownButMissing.add("gimp");
  r = R("gimp");
  eq(r.status, 127); has(r.stderr, "gimp: command not found"); has(r.stderr, "sandbox");
  r = R("tthrow");
  eq(r.status, 1); has(r.stderr, "tthrow: sandbox error: boom");
  r = R("echo hi", { interactive: false });
  eq(r.stdout, "hi\n");
  r = R("nosuch", { interactive: false });
  eq(r.stderr, "bash: line 1: nosuch: command not found\n");
  eq(out("type -t echo cd if tcat ll"), "builtin\nbuiltin\nkeyword\nfile\nalias\n");
  eq(out("type tcat"), "tcat is /usr/bin/tcat\n");
  eq(out("command -v tcat cd"), "/usr/bin/tcat\ncd\n");
  eq(out("/usr/bin/tupper <<< abc"), "ABC\n");
  eq(out("PATH=/nowhere; tcat notes.txt 2>&1 | head -c 0; echo $?"), "127\n");
});
test("scripts", () => {
  const sh = shell();
  sh.run("printf '#!/bin/bash\\necho \"script $1 $#\"\\nexit 3\\n' > s.sh");
  let r = sh.run("./s.sh a b");
  eq(r.status, 126);
  eq(r.stderr, "bash: ./s.sh: Permission denied\n");
  sh.fs.chmod("s.sh", 0o755);
  r = sh.run("./s.sh a b; echo $?");
  eq(r.stdout, "script a 2\n3\n");
  r = sh.run("bash s.sh x");
  eq(r.stdout, "script x 1\n");
  eq(sh.run("bash -c 'echo $0 $1' zero one").stdout, "zero one\n");
  sh.run("printf 'X=fromsrc\\nf() { echo func; }\\n' > lib.sh");
  eq(sh.run("source lib.sh; echo $X; f; . ./lib.sh; echo ok").stdout, "fromsrc\nfunc\nok\n");
  sh.run("printf 'echo \"$V\"; nosuch\\n' > t.sh; chmod 755 t.sh 2>/dev/null");
  sh.fs.chmod("t.sh", 0o755);
  r = sh.run("V=vis ./t.sh");
  eq(r.stdout, "vis\n");
  eq(r.stderr, "./t.sh: line 1: nosuch: command not found\n");
  sh.run("printf '#!/usr/bin/python3\\nprint(1)\\n' > p.py");
  sh.fs.chmod("p.py", 0o755);
  r = sh.run("./p.py");
  eq(r.status, 126); has(r.stderr, "bad interpreter");
  sh.fs.write("bin.elf", "\x7fELF\x02rest");
  sh.fs.chmod("bin.elf", 0o755);
  r = sh.run("./bin.elf");
  eq(r.status, 126); eq(r.stderr, "bash: ./bin.elf: cannot execute binary file: Exec format error\n");
  GNUSH.binfmt.elf = (ctx) => { ctx.out("elf ran " + ctx.args.join(",") + "\n"); return 0; };
  eq(sh.run("./bin.elf x y").stdout, "elf ran x,y\n");
  delete GNUSH.binfmt.elf;
  sh.run("printf 'trap \"echo bye\" EXIT\\necho hi\\n' > tr.sh");
  eq(sh.run("bash tr.sh").stdout, "hi\nbye\n");
});
test("background jobs", () => {
  const sh = shell();
  const r = sh.run("echo bg &");
  eq(r.stdout, "bg\n");
  ok(/^\[1\] \d+\n$/.test(r.stderr), r.stderr);
  const j = sh.run("true");
  eq(j.stderr, "[1]+  Done                    echo bg\n");
  eq(sh.run("true").stderr, "");
  const j2 = sh.run("echo x >/dev/null & jobs");
  has(j2.stdout, "[1]+  Done                    echo x >/dev/null");
  const r2 = sh.run("tstatus 2 & wait $!; echo $?");
  eq(r2.stdout, "2\n");
});
test("syntax errors never throw", () => {
  const bad = ["echo | |", "if then fi", ")", "done", "echo \"abc", "echo $(ls", "for x in; do", "case x in", "{ echo", "((", "f() {", "echo >", "|", "&&", ";;", "[[ a", "echo ${", "while true; do echo; done done"];
  for (const b of bad) {
    const r = R(b);
    ok(r.status === 2 || r.status === 1, b + " -> " + r.status);
    ok(/syntax error|unexpected EOF|unexpected end/.test(r.stderr), b + " -> " + r.stderr);
  }
  eq(R("echo | |").stderr, "bash: syntax error near unexpected token `|'\n");
  eq(R("echo | |", { interactive: false }).stderr, "bash: -c: line 1: syntax error near unexpected token `|'\nbash: -c: line 1: `echo | |'\n");
  eq(R("echo \"abc").stderr, "bash: unexpected EOF while looking for matching `\"'\n");
  eq(R("if true; then echo").stderr, "bash: syntax error: unexpected end of file from `if' command on line 1\n");
  eq(R("").status, 0);
  eq(R("   # only a comment").status, 0);
});
test("guards", () => {
  let r = R("while :; do :; done");
  eq(r.status, 1); has(r.stderr, "loop iterations");
  r = R("tyes");
  eq(r.status, 141); has(r.stderr, "output stopped");
  r = R("for i in {1..20000}; do echo $i; done | tail_missing_is_fine 2>/dev/null; echo end");
  eq(r.stdout, "end\n");
  r = R("x=$(tyes); echo ${#x}");
  ok(+r.stdout > 1000, r.stdout);
});
test("misc builtins", () => {
  const sh = shell();
  eq(sh.run("umask").stdout, "0022\n");
  eq(sh.run("umask 077; umask; umask -S").stdout, "0077\nu=rwx,g=,o=\n");
  sh.run("umask 022");
  eq(sh.run("echo hi > m.txt; history | tail_none 2>/dev/null; history 2").stdout.split("\n").length, 3);
  eq(sh.run("x=3; eval 'echo $x; y=4'; echo $y").stdout, "3\n4\n");
  eq(sh.run("set -- a b c; shift 2; echo $1 $#").stdout, "c 1\n");
  eq(sh.run("getopts 'ab:' o -b val; echo $o $OPTARG").stdout, "b val\n");
  eq(sh.run("OPTIND=1; f() { while getopts 'xy:' o; do echo \"$o=${OPTARG:-}\"; done; shift $((OPTIND-1)); echo rest $*; }; f -x -y 3 file").stdout, "x=\ny=3\nrest file\n");
  eq(sh.run("mapfile -t L < fruit.txt; echo ${#L[@]} ${L[2]}").stdout, "12 cherry\n");
  eq(sh.run("type f").stdout.split("\n")[0], "f is a function");
  eq(sh.run("hash").stdout, "hash: hash table empty\n");
  has(sh.run("help cd").stdout, "cd: cd [-L|[-P [-e]]] [dir]");
  has(sh.run("help").stdout, "These shell commands are defined internally.");
  eq(sh.run("clear").clear, true);
  has(sh.run("kill -l").stdout, " 9) SIGKILL");
  eq(sh.run("kill 99999").stderr, "bash: kill: (99999) - No such process\n");
  eq(sh.run("true; : ; echo $?").stdout, "0\n");
  has(sh.run("set -o").stdout, "pipefail      ");
  eq(sh.run("break").stderr, "bash: break: only meaningful in a `for', `while', or `until' loop\n");
  eq(sh.run("return").status, 2);
  const e = sh.run("exit 5");
  eq(e.status, 5); eq(e.exit, true); eq(e.stderr, "exit\n");
});
test("man, info, --help, --version", () => {
  let r = R("man tls");
  has(r.stdout, "NAME\n       tls - list");
  has(r.stdout, "SYNOPSIS\n       tls [OPTION]... [FILE]...");
  has(r.stdout, "-l     use a long listing format");
  r = R("man nosuch");
  eq(r.status, 16); eq(r.stderr, "No manual entry for nosuch\n");
  eq(R("man").stderr, "What manual page do you want?\nFor example, try 'man man'.\n");
  r = R("tls --help");
  has(r.stdout, "Usage: tls [OPTION]... [FILE]...\nList.\n");
  has(r.stdout, "  -a, --all");
  r = R("tls --version");
  eq(r.stdout.split("\n")[0], "tls (GNU coreutils) 9.11");
  has(R("info tls").stdout, "File: coreutils.info");
});
test("getopt", () => {
  const g = (args, spec) => GNUSH.getopt(args, spec);
  const spec = { short: "alhn:v", long: { all: "a", lines: "n:", "human-readable": "h", verbose: "v", color: "color::", "dry-run": "dry-run" } };
  let r = g(["-lah", "x"], spec);
  eq(r.opts, { l: true, a: true, h: true }); eq(r.rest, ["x"]);
  r = g(["-n5", "-n", "7", "--lines=9", "--lines", "11"], spec);
  eq(r.opts.n, "11"); eq(r.lists.n, ["5", "7", "9", "11"]);
  r = g(["file", "-l", "--", "-a"], spec);
  eq(r.rest, ["file", "-a"]); eq(r.opts, { l: true });
  r = g(["-vv", "--verb"], spec);
  eq(r.opts.v, 3);
  r = g(["--hum", "--col", "--color=always", "--dry"], spec);
  eq(r.opts.h, true); eq(r.opts.color, "always"); eq(r.opts["dry-run"], true);
  eq(g(["-z"], spec).error, "invalid option -- 'z'");
  eq(g(["-n"], spec).error, "option requires an argument -- 'n'");
  eq(g(["--lines"], spec).error, "option '--lines' requires an argument");
  eq(g(["--nope"], spec).error, "unrecognized option '--nope'");
  eq(g(["--all=x"], spec).error, "option '--all' doesn't allow an argument");
  eq(g(["--l"], { short: "", long: { lines: "n:", list: "l" } }).error, "option '--l' is ambiguous; possibilities: '--lines' '--list'");
  r = g(["a", "-l"], Object.assign({ permute: false }, spec));
  eq(r.rest, ["a", "-l"]);
  eq(g(["-"], spec).rest, ["-"]);
  r = g(["-n", "-5"], spec);
  eq(r.opts.n, "-5");
  eq(r.order, [["n", "-5"]]);
  const sh = shell();
  r = sh.run("tls -l --all x");
  eq(r.stdout, '{"l":true,"a":true} x\n');
  r = sh.run("tls -q");
  eq(r.status, 2); eq(r.stderr, "tls: invalid option -- 'q'\nTry 'tls --help' for more information.\n");
});
test("VFS operations and errors", () => {
  const sh = shell();
  const fs = sh.fs;
  const code = (fn) => { try { fn(); return "ok"; } catch (e) { ok(e instanceof GNUSH.FsError, "FsError expected, got " + e); return e.code + ":" + e.message; } };
  eq(code(() => fs.read("nope")), "ENOENT:No such file or directory");
  eq(code(() => fs.read("data")), "EISDIR:Is a directory");
  eq(code(() => fs.read("notes.txt/x")), "ENOTDIR:Not a directory");
  eq(code(() => fs.read("/etc/shadow")), "EACCES:Permission denied");
  eq(code(() => fs.mkdir("data")), "EEXIST:File exists");
  eq(code(() => fs.mkdir("a/b/c")), "ENOENT:No such file or directory");
  eq(code(() => fs.mkdir("a/b/c", { parents: true })), "ok");
  ok(fs.isDir("a/b/c"));
  eq(fs.stat("a/b/c").mode, 0o755);
  eq(code(() => fs.rmdir("a")), "ENOTEMPTY:Directory not empty");
  eq(code(() => fs.rmdir("notes.txt")), "ENOTDIR:Not a directory");
  eq(code(() => fs.unlink("data")), "EISDIR:Is a directory");
  eq(code(() => fs.write("/etc/new", "x")), "EACCES:Permission denied");
  eq(code(() => fs.unlink("/etc/passwd")), "EACCES:Permission denied");
  eq(code(() => fs.rename("data", "data/archive/inside")), "EINVAL:Invalid argument");
  eq(code(() => fs.readlink("notes.txt")), "EINVAL:Invalid argument");
  eq(code(() => fs.chmod("/etc/passwd", 0o777)), "EPERM:Operation not permitted");
  eq(code(() => fs.chown("notes.txt", 0, -1)), "EPERM:Operation not permitted");
  eq(code(() => fs.link("data", "d2")), "EPERM:Operation not permitted");
  fs.write("new.txt", "abc");
  const n = fs.stat("new.txt");
  eq([n.type, n.size, n.mode, n.uid, n.gid, n.nlink], ["file", 3, 0o644, 1000, 1000, 1]);
  fs.link("new.txt", "hard.txt");
  eq(fs.stat("new.txt").nlink, 2);
  fs.symlink("new.txt", "soft.txt");
  eq(fs.lstat("soft.txt").type, "symlink");
  eq(fs.read("soft.txt"), "abc");
  eq(fs.readlink("soft.txt"), "new.txt");
  fs.symlink("loop2", "loop1"); fs.symlink("loop1", "loop2");
  eq(code(() => fs.read("loop1")), "ELOOP:Too many levels of symbolic links");
  fs.symlink("missing", "dangling");
  ok(!fs.exists("dangling") && fs.lexists("dangling"));
  fs.rename("new.txt", "renamed.txt");
  ok(!fs.exists("new.txt") && fs.read("renamed.txt") === "abc");
  eq(fs.realpath("/usr/bin/../../etc/./hosts"), "/etc/hosts");
  eq(fs.realpath("/bin"), "/usr/bin");
  eq(fs.abs("../x/./y"), "/home/x/y");
  eq(fs.readdir("src"), ["Makefile", "README", "hello.c", "util.c", "util.h"]);
  ok(fs.access("notes.txt", "r") && fs.access("notes.txt", "w") && !fs.access("notes.txt", "x"));
  fs.write("/tmp/mine", "1");
  eq(fs.stat("/tmp").mode, 0o1777);
  // sticky /tmp: cannot delete root's file
  fs.user = { name: "root", uid: 0, gid: 0, groups: [0] };
  fs.write("/tmp/roots", "r");
  fs.user = { name: "learner", uid: 1000, gid: 1000, groups: [1000, 10] };
  eq(code(() => fs.unlink("/tmp/roots")), "EPERM:Operation not permitted");
  eq(code(() => fs.unlink("/tmp/mine")), "ok");
  eq(fs.read("/dev/null"), "");
  eq(fs.read("/dev/zero", { bytes: 4 }), "\0\0\0\0");
  eq(fs.read("/dev/urandom", { bytes: 8 }), shell().fs.read("/dev/urandom", { bytes: 8 }));
  eq(fs.read("/dev/urandom", { bytes: 100 }).length, 100);
  fs.write("/dev/null", "discard");
  eq(fs.userName(1000), "learner"); eq(fs.groupName(10), "wheel"); eq(fs.uidOf("root"), 0); eq(fs.homeOf("learner"), "/home/learner");
  eq(fs.df()[0].mount, "/");
  eq(fs.mountOf("/tmp/x").mount, "/tmp");
  eq(GNUSH.modeString(fs.stat("/tmp")), "drwxrwxrwt");
  eq(GNUSH.modeString(fs.lstat("/bin")), "lrwxrwxrwx");
  eq(GNUSH.modeString(fs.stat("/dev/null")), "crw-rw-rw-");
  fs.mknod("pipe", "fifo", 0o644);
  eq(fs.stat("pipe").type, "fifo");
  eq(code(() => fs.mknod("dev", "chr", 0o644)), "EPERM:Operation not permitted");
  eq(code(() => fs.chdir("notes.txt")), "ENOTDIR:Not a directory");
  fs.utimes("notes.txt", 1, 2);
  eq(fs.stat("notes.txt").mtime, 2);
});
test("seed", () => {
  const sh = shell();
  const fs = sh.fs;
  eq(fs.read("/etc/hostname"), "gnu\n");
  eq(fs.read("people.csv").split("\n")[0], "name,age,city,dept");
  eq(fs.read("people.csv").trim().split("\n").length, 16);
  eq(fs.read("access.log").trim().split("\n").length, 40);
  ok(fs.read("/usr/share/dict/words").split("\n").length > 500);
  eq(fs.stat("photos/beach.jpg").size, 184320);
  ok(fs.exists("/usr/bin/tcat"), "stub for registered programs");
  ok(fs.exists("/usr/bin/bash") && fs.exists("/bin/sh"));
  eq(fs.stat("/home/learner").mode, 0o700);
  eq(new Date(fs.stat("data/old.log").mtime).toISOString(), "2025-09-03T14:20:00.000Z");
  const m = GNUSH.seedManifest();
  ok(m.some((e) => e.path === "/home/learner/notes.txt" && e.type === "file" && e.mode === 0o644));
  ok(m.some((e) => e.path === "/bin" && e.target === "usr/bin"));
  GNUSH.seedHooks.push((f) => f._put("/home/learner/hooked.txt", "file", { data: "h", uid: 1000, gid: 1000 }));
  ok(shell().fs.exists("hooked.txt"));
  GNUSH.seedHooks.pop();
  const s2 = shell({ files: { "extra/a.txt": "A\n", "/tmp/b.txt": "B" }, cwd: "/tmp" });
  eq(s2.run("pwd; tcat b.txt ~/extra/a.txt").stdout, "/tmp\nBA\n");
});
test("explain", () => {
  const sh = shell();
  const e = GNUSH.explain("tls -lah data | tupper > out.txt 2>&1 && echo \"$HOME\" $USER", sh);
  eq(e.map((t) => t.text), ["tls", "-lah", "data", "|", "tupper", ">", "out.txt", "2>&1", "&&", "echo", "\"$HOME\"", "$USER"]);
  eq(e.map((t) => t.kind), ["cmd", "flag", "arg", "op", "cmd", "redir", "arg", "redir", "op", "cmd", "string", "var"]);
  has(e[0].note, "list");
  has(e[1].note, "-l: use a long listing format");
  has(e[1].note, "-h: with -l");
  eq(e[2].note, "a directory");
  has(e[3].note, "pipe");
  has(e[7].note, "stderr");
  has(e[11].note, "learner");
  const e2 = GNUSH.explain("tls --all --color=never x*", sh);
  eq(e2[1].note, "do not ignore entries starting with .");
  has(e2[2].note, "color the output");
  has(e2[3].note, "pattern");
  const e3 = GNUSH.explain("for f in *.txt; do echo $f; done");
  eq(e3[0].kind, "op");
  eq(e3.map((t) => t.text), ["for", "f", "in", "*.txt", ";", "do", "echo", "$f", ";", "done"]);
  eq(GNUSH.explain("echo \"unterminated").length >= 1, true);
  eq(GNUSH.explain("X=1 tls").map((t) => t.kind), ["var", "cmd"]);
  eq(sh.explain("echo hi")[0].kind, "cmd");
});
test("completion", () => {
  const sh = shell();
  let c = sh.complete("tl");
  ok(c.candidates.indexOf("tls") >= 0); eq(c.replaceFrom, 0);
  c = sh.complete("tcat no");
  eq(c.candidates, ["notes.txt"]); eq(c.replaceFrom, 5);
  c = sh.complete("tcat da");
  eq(c.candidates, ["data/"]);
  c = sh.complete("tcat data/ap");
  eq(c.candidates, ["data/app.log"]);
  c = sh.complete("cd ");
  eq(c.candidates, ["data/", "photos/", "src/"]);
  c = sh.complete("tcat .b");
  eq(c.candidates, [".bash_history", ".bashrc"]);
  c = sh.complete("echo $HO");
  eq(c.candidates, ["$HOME", "$HOSTNAME", "$HOSTTYPE"]);
  c = sh.complete("tls --a");
  eq(c.candidates, ["--all"]);
  c = sh.complete("tls --");
  ok(c.candidates.indexOf("--color") >= 0 && c.candidates.indexOf("--help") >= 0);
  c = sh.complete("echo hi | tup");
  eq(c.candidates, ["tupper"]); eq(c.replaceFrom, 10);
  c = sh.complete("tcat ~/sr");
  eq(c.candidates, ["~/src/"]);
  c = sh.complete("tcat /et");
  eq(c.candidates, ["/etc/"]);
  eq(sh.complete("").candidates.length > 20, true);
});
test("onRun, history, chunks", () => {
  const sh = shell();
  const seen = [];
  sh.onRun((line, r) => seen.push([line, r.status]));
  const r = sh.run("echo out; echo err >&2; echo out2");
  eq(r.chunks, [{ fd: 1, text: "out\n" }, { fd: 2, text: "err\n" }, { fd: 1, text: "out2\n" }]);
  sh.run("false");
  eq(seen, [["echo out; echo err >&2; echo out2", 0], ["false", 1]]);
  eq(sh.history.slice(-2), ["echo out; echo err >&2; echo out2", "false"]);
  eq(sh.run("history 1").stdout, "    3  history 1\n");
});
test("nested sh.run from a command", () => {
  GNUSH.register("trun", { pkg: "test", summary: "run a line", usage: "trun LINE", fn(ctx) {
    const r = ctx.sh.run(ctx.args.join(" "), { stdin: "from-stdin\n" });
    ctx.out("[" + r.stdout + "]" + r.status + "\n");
    return 0;
  } });
  const sh = shell();
  eq(sh.run("trun 'cd /etc; pwd; tcat'; pwd").stdout, "[/etc\nfrom-stdin\n]0\n/home/learner\n");
  eq(sh.run("trun false").stdout, "[]1\n");
});
test("process substitution", () => {
  eq(out("tcat <(echo inner)"), "inner\n");
  eq(out("while read l; do echo got $l; done < <(echo a; echo b)"), "got a\ngot b\n");
  eq(out("tcat <(echo x) >/dev/null; echo /dev/fd/*"), "/dev/fd/*\n");
});
test("performance", () => {
  const sh = shell();
  const t0 = Date.now();
  const r = sh.run("s=0; for i in {1..5000}; do s=$((s+i)); done; echo $s");
  eq(r.stdout, "12502500\n");
  ok(Date.now() - t0 < 3000, "5000 iterations took " + (Date.now() - t0) + " ms");
  const t1 = Date.now();
  for (let i = 0; i < 50; i++) shell();
  ok(Date.now() - t1 < 3000, "50 shells took " + (Date.now() - t1) + " ms");
});

test("runArgv for xargs-style commands", () => {
  GNUSH.register("trunv", { pkg: "test", summary: "run argv", usage: "trunv CMD [ARG]...", fn(ctx) {
    const r = ctx.sh.runArgv(ctx.args, { stdin: "in\n", env: { TV: "child" } });
    ctx.out("[" + r.stdout + "|" + r.stderr + "]" + r.status + "\n");
    return 0;
  } });
  const sh = shell();
  eq(sh.run("trunv targs 'a b' '$HOME' '*'").stdout, "[<a b><$HOME><*>\n|]0\n");
  eq(sh.run("trunv tcat").stdout, "[in\n|]0\n");
  eq(sh.run("trunv tenv TV; tenv TV").stdout, "[child\n|]0\n(unset)\n");
  eq(sh.run("trunv nosuch").stdout, "[|bash: nosuch: command not found\n]127\n");
  eq(sh.run("trunv cd /").stdout, "[|]0\n");
  eq(sh.run("pwd").stdout, "/home/learner\n");
  const r = sh.run("trunv tcat | tupper");
  eq(r.trace.map((t) => t.cmd), ["trunv", "tupper"]);
  const d = shell().runArgv(["echo", "direct"]);
  eq(d.stdout, "direct\n");
});
test("ctx contract", () => {
  let seen = null;
  GNUSH.register("tctx", { pkg: "test", summary: "inspect ctx", usage: "tctx", fn(ctx) {
    seen = { argv: ctx.argv, args: ctx.args, name: ctx.name, tty: ctx.tty, stdinTTY: ctx.stdinTTY, cols: ctx.cols, cwd: ctx.cwd,
      user: ctx.user.name, uid: ctx.user.uid, now: ctx.now(), env: ctx.env.HOME, fsSame: ctx.fs === ctx.sh.fs };
    ctx.env.HOME = "/changed";
    return 0;
  } });
  const sh = shell();
  sh.run("tctx a b");
  eq(seen, { argv: ["tctx", "a", "b"], args: ["a", "b"], name: "tctx", tty: true, stdinTTY: true, cols: 80, cwd: "/home/learner",
    user: "learner", uid: 1000, now: GNUSH.NOW, env: "/home/learner", fsSame: true });
  eq(sh.run("echo $HOME").stdout, "/home/learner\n");
  sh.run("tctx | tcat");
  eq(seen.tty, false);
  sh.run("echo x | tctx");
  eq(seen.stdinTTY, false);
  // a command that never reads stdin leaves it for the next reader
  eq(sh.run("{ targs; read l; echo \"[$l]\"; } < fruit.txt").stdout, "\n[apple]\n");
  eq(sh.run("{ tcat >/dev/null; read l; echo \"[$l]\"; } < fruit.txt").stdout, "[]\n");
  // returning true/false/undefined
  GNUSH.register("tret", { pkg: "test", summary: "", usage: "", fn(ctx) { return ctx.args[0] === "t" ? true : ctx.args[0] === "f" ? false : undefined; } });
  eq(sh.run("tret t; echo $?; tret f; echo $?; tret; echo $?").stdout, "0\n1\n0\n");
  // FsError thrown out of fn
  GNUSH.register("tfs", { pkg: "test", summary: "", usage: "", fn(ctx) { ctx.fs.read("missing"); } });
  eq(sh.run("tfs").stderr, "tfs: missing: No such file or directory\n");
  // writes to /dev/stdout and /dev/stderr through the fs
  GNUSH.register("ttee", { pkg: "test", summary: "", usage: "", fn(ctx) { ctx.fs.write(ctx.args[0], "via fs\n"); return 0; } });
  eq(sh.run("ttee /dev/stdout").stdout, "via fs\n");
  eq(sh.run("ttee /dev/stderr").stderr, "via fs\n");
  GNUSH.register("tstdin", { pkg: "test", summary: "", usage: "", fn(ctx) { ctx.out(ctx.fs.read("/dev/stdin")); return 0; } });
  eq(sh.run("echo piped | tstdin").stdout, "piped\n");
  // a command looping on output past the time budget is stopped (if it lets exceptions through)
  GNUSH.register("tslow", { pkg: "test", summary: "", usage: "", fn(ctx) { for (;;) { try { ctx.out(""); ctx.out("x"); } catch (e) { if (e === GNUSH.SIGPIPE) continue; throw e; } } } });
  const t0 = Date.now();
  const r = sh.run("tslow");
  ok(Date.now() - t0 < GNUSH.MAX_MS + 3000, "stopped in time");
  has(r.stderr, "sandbox: stopped after");
});
test("fuzz: sh.run never throws", () => {
  const alphabet = ["echo", " ", "a", "$", "(", ")", "{", "}", "'", '"', "`", "|", "&", ";", "<", ">", "\n", "\\", "*", "?", "[", "]",
    "if", "then", "fi", "for", "do", "done", "case", "esac", "in", "$((", "))", "${", "#", "!", "=", "x", "1", "<<", "EOF", "2>&1", ":", "~", ",", "..", "%", "/"];
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const sh = shell();
  for (let n = 0; n < 1500; n++) {
    let line = "";
    const len = 1 + Math.floor(rnd() * 14);
    for (let k = 0; k < len; k++) line += alphabet[Math.floor(rnd() * alphabet.length)];
    let r;
    try { r = sh.run(line); } catch (e) { throw new Error("threw on " + JSON.stringify(line) + ": " + (e && e.stack || e)); }
    ok(r && typeof r.status === "number" && typeof r.stdout === "string", "bad result for " + JSON.stringify(line));
    ok(!/internal error/.test(r.stderr), "internal error for " + JSON.stringify(line) + ": " + r.stderr);
    if (n % 100 === 0) { sh.run("cd ~"); }
  }
  for (const l of ["echo ${", "echo $((", "a=(", "case", "<<", "f() {", "$(", "`", "[[", "((", "for ((", "x=$((1+)) y", "echo ${x:?}", "${!}", "${#@x}"]) {
    const r = sh.run(l);
    ok(typeof r.status === "number");
    ok(!/internal error/.test(r.stderr), l + ": " + r.stderr);
  }
  ok(sh.complete("echo 'unterm").candidates !== undefined);
  ok(Array.isArray(GNUSH.explain("echo $((") ));
});

done("engine");
