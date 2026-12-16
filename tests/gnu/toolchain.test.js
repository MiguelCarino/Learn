/* Toolchain tests: gcc and the C interpreter, binutils, gdb, make, m4,
   Autotools, bison/flex/gperf, gettext, Texinfo, help2man, indent, cflow, hello.
   Run: scratchpad/jsnode /w/tests/gnu/toolchain.test.js
   Expected outputs were checked against the real tools on Fedora (GCC 16.2,
   binutils 2.47, make 4.4.1, m4 1.4.21, gdb 18.1, autoconf 2.73, automake 1.18.1,
   bison 3.8.2, flex 2.6.4, gettext 1.0, texinfo 7.3, indent 2.2.13, cflow 1.8). */
"use strict";
const { GNUSH, shell, test, eq, ok, has, done } = require("./load.js");

const HOME = "/home/learner/";
const sh = (files, cwd) => { const f = {}; for (const [k, v] of Object.entries(files || {})) f[HOME + k] = v; const s = shell({ files: f }); if (cwd) s.run("cd " + cwd); return s; };
const all = (r) => r.chunks.map((c) => c.text).join("");
const run = (files, ...lines) => { const s = sh(files); let r; for (const l of lines) r = s.run(l); return r; };

const HELLO = '#include <stdio.h>\n\nint main(void)\n{\n    printf("Hello, world!\\n");\n    return 0;\n}\n';
const PROG = "#include <stdio.h>\n\nint square(int n)\n{\n    return n * n;\n}\n\nint main(void)\n{\n    int total = 0;\n    for (int i = 1; i <= 3; i++)\n        total += square(i);\n    printf(\"total = %d\\n\", total);\n    return 0;\n}\n";
const LOOP = "#include <stdio.h>\n\nint factorial(int n)\n{\n    if (n <= 1)\n        return 1;\n    return n * factorial(n - 1);\n}\n\nint main(void)\n{\n    int total = 0;\n    for (int i = 1; i <= 5; i++) {\n        total += factorial(i);\n    }\n    printf(\"total = %d\\n\", total);\n    return 0;\n}\n";

/* ------------------------------------------------------------------ */
/* every command answers --help and --version                          */
/* ------------------------------------------------------------------ */
const CMDS = "gcc cc g++ c++ cpp as ld nm objdump readelf strings size strip ar ranlib addr2line gdb make autoconf autoheader autoreconf automake aclocal libtool libtoolize m4 bison yacc flex gperf gettext ngettext msgfmt msgmerge msginit xgettext makeinfo texi2any install-info help2man indent cflow hello".split(" ");
test("every command is registered as a simulation with flags", () => {
  for (const n of CMDS) {
    const d = GNUSH.commands[n];
    ok(d, n + " registered");
    ok(d.sim, n + " is marked sim");
    ok(d.summary && d.usage, n + " has summary and usage");
    ok(Object.keys(d.flags || {}).length > 0, n + " has flags");
  }
});
test("every command runs cleanly with --help and --version", () => {
  for (const n of CMDS) {
    const r = run({}, n + " --help");
    eq(r.status, 0, n + " --help status");
    ok(r.stdout.length > 40, n + " --help prints usage");
    eq(r.stderr, "", n + " --help stderr");
    const v = run({}, n + " --version");
    eq(v.status, 0, n + " --version status");
    ok(/\d+\.\d+/.test(v.stdout), n + " --version prints a version");
  }
});
test("--version texts match the real tools", () => {
  has(run({}, "gcc --version").stdout, "gcc (GCC) 16.2.1 20261029 (Red Hat 16.2.1-3)\nCopyright (C) 2026 Free Software Foundation, Inc.\n");
  eq(run({}, "make --version").stdout.split("\n")[0], "GNU Make 4.4.1");
  eq(run({}, "m4 --version").stdout.split("\n")[0], "m4 (GNU M4) 1.4.21");
  eq(run({}, "nm --version").stdout.split("\n")[0], "GNU nm version 2.47.20260726");
  eq(run({}, "gdb --version").stdout.split("\n")[0], "GNU gdb (Fedora Linux) 18.1-1.fc45");
  eq(run({}, "bison --version").stdout.split("\n")[0], "bison (GNU Bison) 3.8.2");
  eq(run({}, "flex --version").stdout, "flex 2.6.4\n");
  eq(run({}, "hello --version").stdout.split("\n")[0], "hello (GNU Hello) 2.12.3");
  eq(run({}, "autoconf --version").stdout.split("\n")[0], "autoconf (GNU Autoconf) 2.73");
  eq(run({}, "automake --version").stdout.split("\n")[0], "automake (GNU automake) 1.18.1");
  eq(run({}, "gcc -dumpversion").stdout, "16\n");
  eq(run({}, "gcc -dumpmachine").stdout, "x86_64-redhat-linux\n");
});

/* ------------------------------------------------------------------ */
/* gcc: building and running                                           */
/* ------------------------------------------------------------------ */
test("gcc hello.c builds a.out that runs", () => {
  const s = sh({ "hello.c": HELLO });
  const r = s.run("gcc hello.c");
  eq(r.status, 0); eq(all(r), "");
  const l = s.run("ls -l a.out").stdout;
  ok(/^-rwxr-xr-x /.test(l), "a.out is executable: " + l);
  eq(s.run("./a.out").stdout, "Hello, world!\n");
  eq(s.run("head -c 4 a.out | od -c | head -1").stdout.replace(/\s+/g, " "), "0000000 177 E L F ");
});
test("the seeded src/ project builds and runs (gcc, make)", () => {
  const s = sh();
  s.run("cd src");
  const r = s.run("make");
  eq(r.stdout, "gcc -Wall -O2 -c hello.c\ngcc -Wall -O2 -c util.c\ngcc -Wall -O2 -o hello hello.o util.o\n");
  eq(s.run("./hello").stdout, "Hello, GNU!\n2 + 3 = 5\n");
  eq(s.run("make").stdout, "make: 'hello' is up to date.\n");
  s.run("touch util.h");
  eq(s.run("make").stdout, "gcc -Wall -O2 -c hello.c\ngcc -Wall -O2 -c util.c\ngcc -Wall -O2 -o hello hello.o util.o\n");
  eq(s.run("make clean").stdout, "rm -f hello *.o\n");
});
test("C interpreter: arithmetic, loops, recursion, arrays, strings, structs", () => {
  const src = `#include <stdio.h>
#include <string.h>
#include <stdlib.h>
struct point { int x, y; };
int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
static int sum(const int *a, int n) { int s = 0; for (int i = 0; i < n; i++) s += a[i]; return s; }
int main(int argc, char *argv[])
{
    int a[5] = {1, 2, 3, 4, 5};
    char buf[32];
    struct point p = {3, 4};
    struct point *pp = &p;
    long big = 1;
    unsigned u = 0;
    double d = 10.0 / 4;
    for (int i = 1; i <= 20; i++) big *= i;
    u -= 1;
    strcpy(buf, "abc");
    strcat(buf, "def");
    char *dup = strdup(buf);
    printf("%d %d %ld %u %.3f %s %zu %c\\n", fib(15), sum(a, 5), big, u, d, dup, strlen(dup), buf[1]);
    printf("%d %d %d %5.1f|%-6s|%x %o %e %g\\n", pp->x, p.y, argc, 3.14159, "ab", 255, 8, 12345.678, 0.0001);
    printf("%d %d %d %d\\n", 7 / 2, -7 / 2, 7 % 3, -7 % 3);
    printf("%s\\n", argc > 1 ? argv[1] : "none");
    switch (p.x) { case 1: puts("one"); break; case 3: puts("three"); /* fall through */ default: puts("dflt"); }
    int k = 0; do { k += 2; } while (k < 7);
    printf("k=%d %d\\n", k, (int) sizeof(struct point));
    free(dup);
    return 3;
}
`;
  const s = sh({ "t.c": src });
  eq(all(s.run("gcc -Wall -o t t.c")), "");
  const r = s.run("./t xyz");
  eq(r.stdout, "610 15 2432902008176640000 4294967295 2.500 abcdef 6 b\n3 4 2   3.1|ab    |ff 10 1.234568e+04 0.0001\n3 -3 1 -1\nxyz\nthree\ndflt\nk=8 8\n");
  eq(r.status, 3);
});
test("C interpreter: scanf, getchar, fgets from standard input", () => {
  const src = '#include <stdio.h>\nint main(void){ int a, b; char w[20]; if (scanf("%d %d %19s", &a, &b, w) != 3) return 1; printf("%d %s\\n", a + b, w); int c, n = 0; while ((c = getchar()) != EOF) if (c == \'\\n\') n++; printf("lines=%d\\n", n); return 0; }\n';
  const s = sh({ "s.c": src });
  s.run("gcc -o s s.c");
  eq(s.run("printf '2 40 word\\nx\\ny\\n' | ./s").stdout, "42 word\nlines=3\n");
});
test("C interpreter: rand() follows glibc", () => {
  const s = sh({ "r.c": "#include <stdio.h>\n#include <stdlib.h>\nint main(void){ printf(\"%d %d\\n\", rand(), rand()); srand(42); printf(\"%d\\n\", rand()); return 0; }\n" });
  s.run("gcc r.c");
  eq(s.run("./a.out").stdout, "1804289383 846930886\n71876166\n");
});
test("C interpreter: crashes print what bash prints", () => {
  const s = sh({ "c.c": "#include <stdio.h>\nint main(void){ int *p = NULL; printf(\"before\\n\"); *p = 5; return 0; }\n", "z.c": "int main(void){ int z = 0; return 5 / z; }\n", "f.c": "#include <stdlib.h>\nint main(void){ char *p = malloc(4); free(p); free(p); return 0; }\n", "a.c": "#include <assert.h>\nint main(void){ int x = 1; assert(x == 2); return 0; }\n" });
  s.run("gcc -o c c.c; gcc -o z z.c; gcc -o f f.c; gcc -o a a.c");
  let r = s.run("./c");
  eq(r.stdout, "before\n"); eq(r.stderr, "Segmentation fault (core dumped)\n"); eq(r.status, 139);
  r = s.run("./z"); eq(r.stderr, "Floating point exception (core dumped)\n"); eq(r.status, 136);
  r = s.run("./f"); eq(r.stderr, "free(): double free detected in tcache 2\nAborted (core dumped)\n"); eq(r.status, 134);
  r = s.run("./a"); eq(r.stderr, "./a: a.c:2: main: Assertion `x == 2' failed.\nAborted (core dumped)\n"); eq(r.status, 134);
});
test("C interpreter: files, exit status, infinite loops are stopped", () => {
  const s = sh({ "w.c": '#include <stdio.h>\n#include <stdlib.h>\nint main(void){ FILE *f = fopen("out.txt", "w"); fprintf(f, "x=%d\\n", 7); fclose(f); FILE *g = fopen("nope.txt", "r"); if (!g) { perror("nope.txt"); exit(2); } return 0; }\n', "l.c": "int main(void){ for(;;); }\n" });
  s.run("gcc -o w w.c; gcc -o l l.c");
  const r = s.run("./w");
  eq(r.stderr, "nope.txt: No such file or directory\n"); eq(r.status, 2);
  eq(s.run("cat out.txt").stdout, "x=7\n");
  const r2 = s.run("./l");
  ok(r2.status !== 0 && /ran for too long/.test(r2.stderr), "loop stopped: " + r2.stderr);
});

/* ------------------------------------------------------------------ */
/* gcc diagnostics (checked against GCC 16.2 in a UTF-8 locale)        */
/* ------------------------------------------------------------------ */
test("missing #include <stdio.h>", () => {
  const r = run({ "noinc.c": 'int main(void)\n{\n    printf("Hello\\n");\n    return 0;\n}\n' }, "gcc -Wall -c noinc.c");
  eq(r.stderr, "noinc.c: In function \u2018main\u2019:\nnoinc.c:3:5: error: implicit declaration of function \u2018printf\u2019 [-Wimplicit-function-declaration]\n    3 |     printf(\"Hello\\n\");\n      |     ^~~~~~\nnoinc.c:1:1: note: include \u2018<stdio.h>\u2019 or provide a declaration of \u2018printf\u2019\n  +++ |+#include <stdio.h>\n    1 | int main(void)\nnoinc.c:3:5: warning: incompatible implicit declaration of built-in function \u2018printf\u2019 [-Wbuiltin-declaration-mismatch]\n    3 |     printf(\"Hello\\n\");\n      |     ^~~~~~\nnoinc.c:3:5: note: include \u2018<stdio.h>\u2019 or provide a declaration of \u2018printf\u2019\n");
  eq(r.status, 1);
});
test("missing semicolon", () => {
  const r = run({ "semi.c": '#include <stdio.h>\n\nint main(void)\n{\n    printf("Hello\\n")\n    return 0;\n}\n' }, "gcc -c semi.c");
  eq(r.stderr, "semi.c: In function \u2018main\u2019:\nsemi.c:5:22: error: expected \u2018;\u2019 before \u2018return\u2019\n    5 |     printf(\"Hello\\n\")\n      |                      ^\n      |                      ;\n    6 |     return 0;\n      |     ~~~~~~            \n");
});
test("undeclared identifier, with and without a suggestion", () => {
  let r = run({ "u.c": '#include <stdio.h>\n\nint main(void)\n{\n    int a = 2;\n    printf("%d\\n", a + b);\n    return 0;\n}\n' }, "gcc -c u.c");
  eq(r.stderr, "u.c: In function \u2018main\u2019:\nu.c:6:24: error: \u2018b\u2019 undeclared (first use in this function)\n    6 |     printf(\"%d\\n\", a + b);\n      |                        ^\nu.c:6:24: note: each undeclared identifier is reported only once for each function it appears in\n");
  r = run({ "u.c": '#include <stdio.h>\nint main(void)\n{\n    int total = 0;\n    printf("%d\\n", totl);\n    return 0;\n}\n' }, "gcc -c u.c");
  has(r.stderr, "u.c:5:20: error: \u2018totl\u2019 undeclared (first use in this function); did you mean \u2018total\u2019?\n    5 |     printf(\"%d\\n\", totl);\n      |                    ^~~~\n      |                    total\n");
});
test("unbalanced braces and stray brace", () => {
  let r = run({ "b.c": '#include <stdio.h>\n\nint main(void)\n{\n    if (1) {\n        printf("x\\n");\n    return 0;\n}\n' }, "gcc -c b.c");
  eq(r.stderr, "b.c: In function \u2018main\u2019:\nb.c:8:1: error: expected declaration or statement at end of input\n    8 | }\n      | ^\n");
  r = run({ "b.c": "int main(void)\n{\n    return 0;\n}\n}\n" }, "gcc -c b.c");
  eq(r.stderr, "b.c:5:1: error: expected identifier or \u2018(\u2019 before \u2018}\u2019 token\n    5 | }\n      | ^\n");
});
test("-Wall warnings: format, unused, return type", () => {
  const r = run({ "w.c": '#include <stdio.h>\n\nint main(void)\n{\n    int unused;\n    double d = 2.5;\n    printf("%d\\n", d);\n}\nint f(int x) { if (x) return 1; }\n' }, "gcc -Wall -c w.c");
  eq(r.stderr, "w.c: In function \u2018main\u2019:\nw.c:7:14: warning: format \u2018%d\u2019 expects argument of type \u2018int\u2019, but argument 2 has type \u2018double\u2019 [-Wformat=]\n    7 |     printf(\"%d\\n\", d);\n      |             ~^     ~\n      |              |     |\n      |              int   double\n      |             %f\nw.c:5:9: warning: unused variable \u2018unused\u2019 [-Wunused-variable]\n    5 |     int unused;\n      |         ^~~~~~\nw.c: In function \u2018f\u2019:\nw.c:9:33: warning: control reaches end of non-void function [-Wreturn-type]\n    9 | int f(int x) { if (x) return 1; }\n      |                                 ^\n");
  eq(r.status, 0);
  eq(run({ "w.c": "int main(void) { int unused; return 0; }\n" }, "gcc -c w.c").stderr, "");
});
test("-Werror and uninitialized variables", () => {
  const r = run({ "e.c": '#include <stdio.h>\nint main(void)\n{\n    int n;\n    printf("%d\\n", n);\n    return 0;\n}\n' }, "gcc -Wall -Werror -c e.c");
  eq(r.stderr, "e.c: In function \u2018main\u2019:\ne.c:5:5: error: \u2018n\u2019 is used uninitialized [-Werror=uninitialized]\n    5 |     printf(\"%d\\n\", n);\n      |     ^~~~~~~~~~~~~~~~~\ne.c:4:9: note: \u2018n\u2019 was declared here\n    4 |     int n;\n      |         ^\ncc1: all warnings being treated as errors\n");
  eq(r.status, 1);
});
test("type errors: int-conversion, incompatible pointers, wrong argument count", () => {
  const r = run({ "t.c": "int add(int a, int b) { return a + b; }\nint main(void)\n{\n    int y = \"hi\";\n    return add(1);\n}\n" }, "gcc -c t.c");
  has(r.stderr, "t.c:4:13: error: initialization of \u2018int\u2019 from \u2018char *\u2019 makes integer from pointer without a cast [-Wint-conversion]\n    4 |     int y = \"hi\";\n      |             ^~~~\n");
  has(r.stderr, "t.c:5:12: error: too few arguments to function \u2018add\u2019; expected 2, have 1\n    5 |     return add(1);\n      |            ^~~\nt.c:1:5: note: declared here\n");
});
test("linker errors", () => {
  let r = run({ "m.c": "#include <stdio.h>\n#include <math.h>\nint main(int argc, char *argv[])\n{\n    double x = argc;\n    printf(\"%f\\n\", sqrt(x));\n    return 0;\n}\n" }, "gcc m.c");
  ok(/^\/usr\/bin\/ld\.bfd: \/tmp\/cc\w{6}\.o: in function `main':\nm\.c:\(\.text\+0x[0-9a-f]+\): undefined reference to `sqrt'\ncollect2: error: ld returned 1 exit status\n$/.test(r.stderr), r.stderr);
  eq(run({ "m.c": "#include <stdio.h>\n#include <math.h>\nint main(int argc, char *argv[])\n{\n    printf(\"%.3f\\n\", sqrt(argc + 1.0));\n    return 0;\n}\n" }, "gcc m.c -lm && ./a.out").stdout, "1.414\n");
  r = run({ "n.c": "int foo(void) { return 1; }\n" }, "gcc n.c");
  eq(r.stderr, "/usr/bin/ld.bfd: /usr/lib/gcc/x86_64-redhat-linux/16/../../../../lib64/crt1.o: in function `_start':\n(.text+0x1b): undefined reference to `main'\ncollect2: error: ld returned 1 exit status\n");
  eq(run({}, "gcc nope.c").stderr, "cc1: fatal error: nope.c: No such file or directory\ncompilation terminated.\n");
  eq(run({}, "gcc").stderr, "gcc: fatal error: no input files\ncompilation terminated.\n");
  eq(run({ "i.c": '#include "nofile.h"\n' }, "gcc -c i.c").stderr, "i.c:1:10: fatal error: nofile.h: No such file or directory\n    1 | #include \"nofile.h\"\n      |          ^~~~~~~~~~\ncompilation terminated.\n");
});
test("gcc -E, -S, -c, -MM, -D, -I", () => {
  const files = { "pp.c": "#define SQ(x) ((x)*(x))\n#define N 3\n/* comment */\nint main(void)\n{\n    int a = SQ(N); // c\n    return a;\n}\n" };
  eq(run(files, "gcc -E pp.c").stdout, '# 0 "pp.c"\n# 0 "<built-in>"\n# 0 "<command-line>"\n# 1 "/usr/include/stdc-predef.h" 1 3\n# 0 "<command-line>" 2\n# 1 "pp.c"\n\n\n\nint main(void)\n{\n    int a = ((3)*(3));\n    return a;\n}\n');
  eq(run(files, "gcc -E -P pp.c").stdout, "int main(void)\n{\n    int a = ((3)*(3));\n    return a;\n}\n");
  eq(run({ "d.c": "#ifdef DEBUG\nint debug = LEVEL;\n#else\nint debug = 0;\n#endif\n" }, "gcc -E -P -DDEBUG -DLEVEL=2 d.c").stdout, "int debug = 2;\n");
  const s = sh({ "prog.c": PROG });
  s.run("gcc -S prog.c");
  const asm = s.run("cat prog.s").stdout;
  has(asm, '\t.file\t"prog.c"\n\t.text\n\t.globl\tsquare\n\t.type\tsquare, @function\nsquare:\n.LFB0:\n\t.cfi_startproc\n\tpushq\t%rbp\n\t.cfi_def_cfa_offset 16\n\t.cfi_offset 6, -16\n\tmovq\t%rsp, %rbp\n\t.cfi_def_cfa_register 6\n\tmovl\t%edi, -4(%rbp)\n\tmovl\t-4(%rbp), %eax\n\timull\t%eax, %eax\n\tpopq\t%rbp\n');
  has(asm, '.LC0:\n\t.string\t"total = %d\\n"\n');
  has(asm, '\t.ident\t"GCC: (GNU) 16.2.1 20261029 (Red Hat 16.2.1-3)"\n\t.section\t.note.GNU-stack,"",@progbits\n');
  has(run({ "h.c": HELLO }, "gcc -S -o - h.c").stdout, "\tmovl\t$.LC0, %edi\n\tcall\tputs\n");
  const t = sh({ "main.c": '#include <stdio.h>\n#include "util.h"\nint main(void) { printf("%d\\n", add(2,3)); return 0; }\n', "util.c": '#include "util.h"\nint add(int a, int b) { return a + b; }\n', "util.h": "int add(int a, int b);\n" });
  eq(t.run("gcc -MM main.c util.c").stdout, "main.o: main.c util.h\nutil.o: util.c util.h\n");
  eq(all(t.run("gcc -c main.c util.c && gcc -o m main.o util.o && ./m")), "5\n");
  eq(t.run("gcc -c -o z.o main.c util.c").stderr, "gcc: fatal error: cannot specify \u2018-o\u2019 with \u2018-c\u2019, \u2018-S\u2019 or \u2018-E\u2019 with multiple files\ncompilation terminated.\n");
  ok(/multiple definition of `add'/.test(t.run("gcc -o x main.c util.c util.c").stderr), "multiple definition");
  eq(t.run("mkdir inc; mv util.h inc/; gcc -Iinc -o m2 main.c util.c && ./m2").stdout, "5\n");
});
test("as turns gcc -S output back into a working object", () => {
  const s = sh({ "hello.c": HELLO });
  eq(all(s.run("gcc -S hello.c && as hello.s -o hello.o && gcc hello.o -o hello && ./hello")), "Hello, world!\n");
  eq(s.run("cpp hello.c | tail -6").stdout, "# 2 \"hello.c\" 2\n\nint main(void)\n{\n    printf(\"Hello, world!\\n\");\n    return 0;\n}\n".split("\n").slice(-7).join("\n"));
});
test("static and shared libraries", () => {
  const s = sh({ "main.c": '#include <stdio.h>\nint add(int, int);\nint main(void) { printf("%d\\n", add(2, 3)); return 0; }\n', "util.c": "int add(int a, int b) { return a + b; }\n" });
  eq(all(s.run("gcc -c util.c && ar rcs libutil.a util.o")), "");
  eq(s.run("ar t libutil.a").stdout, "util.o\n");
  ok(/^rw-r--r-- 1000\/1000 +\d+ \w{3} +\d+ \d\d:\d\d \d{4} util\.o\n$/.test(s.run("ar tv libutil.a").stdout), s.run("ar tv libutil.a").stdout);
  eq(s.run("nm libutil.a").stdout, "\nutil.o:\n0000000000000000 T add\n");
  eq(all(s.run("gcc main.c -L. -lutil -o m && ./m")), "5\n");
  eq(s.run("gcc main.c -lnope").stderr, "/usr/bin/ld.bfd: cannot find -lnope: No such file or directory\ncollect2: error: ld returned 1 exit status\n");
  eq(all(s.run("gcc -shared -fPIC -o libutil.so util.c && rm libutil.a && gcc main.c -L. -lutil -o d")), "");
  const r = s.run("./d");
  eq(r.stderr, "./d: error while loading shared libraries: libutil.so: cannot open shared object file: No such file or directory\n"); eq(r.status, 127);
  eq(s.run("LD_LIBRARY_PATH=. ./d").stdout, "5\n");
});

/* ------------------------------------------------------------------ */
/* binutils (formats checked against binutils 2.47)                    */
/* ------------------------------------------------------------------ */
test("nm, size and objdump on an object file", () => {
  const s = sh({ "prog.c": PROG });
  s.run("gcc -c prog.c");
  eq(s.run("nm prog.o").stdout, "000000000000000f T main\n                 U printf\n0000000000000000 T square\n");
  eq(s.run("size prog.o").stdout, "   text\t   data\t    bss\t    dec\t    hex\tfilename\n    237\t      0\t      0\t    237\t     ed\tprog.o\n");
  const d = s.run("objdump -d prog.o").stdout;
  eq(d.split("\n").slice(0, 14).join("\n"), "\nprog.o:     file format elf64-x86-64\n\n\nDisassembly of section .text:\n\n0000000000000000 <square>:\n   0:\t55                   \tpush   %rbp\n   1:\t48 89 e5             \tmov    %rsp,%rbp\n   4:\t89 7d fc             \tmov    %edi,-0x4(%rbp)\n   7:\t8b 45 fc             \tmov    -0x4(%rbp),%eax\n   a:\t0f af c0             \timul   %eax,%eax\n   d:\t5d                   \tpop    %rbp\n   e:\tc3                   \tret");
  has(d, "  17:\tc7 45 fc 00 00 00 00 \tmovl   $0x0,-0x4(%rbp)\n  1e:\tc7 45 f8 01 00 00 00 \tmovl   $0x1,-0x8(%rbp)\n  25:\teb 11                \tjmp    38 <main+0x29>\n");
  has(d, "  38:\t83 7d f8 03          \tcmpl   $0x3,-0x8(%rbp)\n  3c:\t7e e9                \tjle    27 <main+0x18>\n");
  has(s.run("objdump -d -M intel prog.o").stdout, "   4:\t89 7d fc             \tmov    DWORD PTR [rbp-0x4],edi\n");
  eq(s.run("nm -u prog.o").stdout, "                 U printf\n");
  eq(s.run("nm notes.txt").stderr, "nm: notes.txt: file format not recognized\n");
  eq(s.run("nm nope").stderr, "nm: 'nope': No such file\n");
});
test("nm, size, readelf and objdump on an executable", () => {
  const s = sh({ "prog.c": PROG });
  s.run("gcc -o prog prog.c");
  const n = s.run("nm prog").stdout;
  has(n, "0000000000401145 T main\n                 U printf@GLIBC_2.2.5\n00000000004010c0 t register_tm_clones\n0000000000401136 T square\n");
  has(n, "00000000004004a8 R _IO_stdin_used\n");
  eq(s.run("size prog").stdout, "   text\t   data\t    bss\t    dec\t    hex\tfilename\n   1177\t    532\t      4\t   1713\t    6b1\tprog\n");
  const h = s.run("readelf -h prog").stdout;
  has(h, "  Type:                              EXEC (Executable file)\n  Machine:                           Advanced Micro Devices X86-64\n  Version:                           0x1\n  Entry point address:               0x401040\n");
  has(s.run("readelf -h prog.o 2>&1; gcc -c prog.c; readelf -h prog.o").stdout, "  Type:                              REL (Relocatable file)\n");
  const d = s.run("objdump -d prog").stdout;
  has(d, "0000000000401145 <main>:\n  401145:\t55                   \tpush   %rbp\n");
  has(d, "  401162:\te8 cf ff ff ff       \tcall   401136 <square>\n");
  has(d, "  401179:\tbf b8 04 40 00       \tmov    $0x4004b8,%edi\n  40117e:\tb8 00 00 00 00       \tmov    $0x0,%eax\n  401183:\te8 a8 fe ff ff       \tcall   401030 <printf@plt>\n");
  const str = s.run("strings prog").stdout;
  has(str, "/lib64/ld-linux-x86-64.so.2\n__libc_start_main\nprintf\nlibc.so.6\nGLIBC_2.2.5\nGLIBC_2.34\n__gmon_start__\ntotal = %d\n");
  has(str, "GCC: (GNU) 16.2.1 20261029 (Red Hat 16.2.1-3)\n");
  eq(s.run("readelf -h notes.txt").stderr, "readelf: Error: Not an ELF file - it has the wrong magic bytes at the start\n");
  s.run("strip prog");
  eq(s.run("nm prog").stderr, "nm: prog: no symbols\n");
  eq(s.run("./prog").stdout, "total = 14\n");
});
test("addr2line with -g", () => {
  const s = sh({ "loop.c": LOOP });
  s.run("gcc -g -o loop loop.c");
  eq(s.run("addr2line -f -e loop 0x401141").stdout, "factorial\n/home/learner/loop.c:5\n");
  s.run("gcc -o nog loop.c");
  eq(s.run("addr2line -e nog 0x401141").stdout, "??:?\n");
});

/* ------------------------------------------------------------------ */
/* gdb                                                                  */
/* ------------------------------------------------------------------ */
test("gdb: breakpoints, backtrace, print, next, step, finish", () => {
  const s = sh({ "loop.c": LOOP });
  s.run("gcc -g -o loop loop.c");
  const r = s.run("gdb -batch -ex 'break factorial' -ex run -ex bt -ex 'print n' -ex continue -ex 'info locals' -ex 'delete 1' -ex next -ex next -ex next -ex 'print total' -ex 'print &total' -ex 'print factorial' -ex continue ./loop");
  eq(r.stdout.split("\n").slice(0, 18).join("\n"), "Breakpoint 1 at 0x401141: file loop.c, line 5.\n[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib64/libthread_db.so.1\".\n\nBreakpoint 1, factorial (n=1) at loop.c:5\n5\t    if (n <= 1)\n#0  factorial (n=1) at loop.c:5\n#1  0x0000000000401183 in main () at loop.c:14\n$1 = 1\n\nBreakpoint 1, factorial (n=2) at loop.c:5\n5\t    if (n <= 1)\nNo locals.\n7\t    return n * factorial(n - 1);\n8\t}\nmain () at loop.c:13\n13\t    for (int i = 1; i <= 5; i++) {\n$2 = 3");
  has(r.stdout, "$4 = {int (int)} 0x401136 <factorial>\ntotal = 153\n[Inferior 1 (process ");
  has(r.stdout, ") exited normally]\n");
});
test("gdb: watch, display, info locals, p/x, kill", () => {
  const s = sh({ "loop.c": LOOP });
  s.run("gcc -g -o loop loop.c");
  const r = s.run("gdb -q -batch -ex 'break 14' -ex run -ex 'info locals' -ex next -ex 'p total' -ex 'p/x total' -ex next -ex next -ex 'watch total' -ex continue -ex continue -ex kill ./loop");
  has(r.stdout, "Breakpoint 1, main () at loop.c:14\n14\t        total += factorial(i);\ni = 1\ntotal = 0\n13\t    for (int i = 1; i <= 5; i++) {\n$1 = 1\n$2 = 0x1\n");
  has(r.stdout, "Hardware watchpoint 2: total\n\nBreakpoint 1, main () at loop.c:14\n14\t        total += factorial(i);\n\nHardware watchpoint 2: total\n\nOld value = 3\nNew value = 9\nmain () at loop.c:13\n13\t    for (int i = 1; i <= 5; i++) {\n");
  has(r.stdout, "Kill the program being debugged? (y or n) [answered Y; input not from terminal]\n[Inferior 1 (process ");
});
test("gdb: commands from a pipe, no -g, segfault", () => {
  const s = sh({ "loop.c": LOOP, "crash.c": "#include <stdio.h>\nint main(void)\n{\n    int *p = 0;\n    *p = 42;\n    return 0;\n}\n" });
  s.run("gcc -g -o loop loop.c; gcc -o nog loop.c; gcc -g -o crash crash.c");
  const r = s.run("printf 'run\\nquit\\n' | gdb -q ./loop");
  eq(r.stdout.replace(/process \d+/, "process N"), "Reading symbols from ./loop...\n(gdb) Starting program: /home/learner/loop \n[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib64/libthread_db.so.1\".\ntotal = 153\n[Inferior 1 (process N) exited normally]\n(gdb) ");
  const r2 = s.run("gdb -batch -ex 'break main' -ex run -ex next -ex 'info locals' ./nog");
  eq(r2.stdout, "Breakpoint 1 at 0x401169\n[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib64/libthread_db.so.1\".\n\nBreakpoint 1, 0x0000000000401169 in main ()\nSingle stepping until exit from function main,\nwhich has no line number information.\ntotal = 153\n0x00007ffff7c2a1ca in __libc_start_call_main () from /lib64/libc.so.6\nNo symbol table info available.\n");
  const r3 = s.run("gdb -batch -ex run -ex bt -ex 'print p' ./crash");
  has(r3.stdout, "\nProgram received signal SIGSEGV, Segmentation fault.\n");
  // gdb 18 shows the address in frame #0 when the program stopped in the middle of a line
  ok(/ in main \(\) at crash.c:5\n5\t    \*p = 42;\n#0  0x0000000000(40[0-9a-f]{4}) in main \(\) at crash.c:5\n\$1 = \(int \*\) 0x0\n/.test(r3.stdout), r3.stdout);
  eq(s.run("gdb -batch ./nofile").stdout, "./nofile: No such file or directory.\n");
});

/* ------------------------------------------------------------------ */
/* make (checked against GNU make 4.4.1)                               */
/* ------------------------------------------------------------------ */
test("make: errors and messages", () => {
  const s = sh({ "Makefile.spaces": "all:\n        echo hi\n", "Makefile.recipe": "\techo hi\nall:\n", "Makefile.norule": "all: foo\n\techo done\n", "Makefile.fail": "all:\n\tfalse\n\techo after\n", "Makefile.ign": "all:\n\t-false\n\t@echo after\n" });
  eq(s.run("make -f Makefile.spaces").stderr, "Makefile.spaces:2: *** missing separator (did you mean TAB instead of 8 spaces?).  Stop.\n");
  eq(s.run("make -f Makefile.recipe").stderr, "Makefile.recipe:1: *** recipe commences before first target.  Stop.\n");
  eq(s.run("make -f Makefile.norule").stderr, "make: *** No rule to make target 'foo', needed by 'all'.  Stop.\n");
  let r = s.run("make -f Makefile.fail");
  eq(all(r), "false\nmake: *** [Makefile.fail:2: all] Error 1\n"); eq(r.status, 2);
  r = s.run("make -f Makefile.ign");
  eq(all(r), "false\nmake: [Makefile.ign:2: all] Error 1 (ignored)\nafter\n"); eq(r.status, 0);
  r = s.run("make");
  eq(r.stderr, "make: *** No targets specified and no makefile found.  Stop.\n"); eq(r.status, 2);
  eq(s.run("make nothing").stderr, "make: *** No rule to make target 'nothing'.  Stop.\n");
});
test("make: variables, functions, automatic variables, pattern rules", () => {
  const s = sh({
    "a.c": "", "b.c": "",
    "Makefile.funcs": "SRC := $(wildcard *.c)\nOBJ = $(SRC:.c=.o)\nX ?= one\nX ?= two\nY = a\nY += b\n.PHONY: show\nshow:\n\t@echo $(SRC) / $(OBJ) / $(X) / $(Y) / $(patsubst %.c,%.s,$(SRC)) / $(notdir src/a.c) $(dir src/a.c) $(basename a.c b.h) $(words a b c) $(word 2,a b c) $(filter %.c,a.c b.h) $(filter-out %.c,a.c b.h) $(sort c b a b) $(addprefix x/,a b) $(subst a,A,banana) $(strip  a   b ) $(if ,yes,no) $(foreach v,1 2,[$(v)]) $(shell echo sh) $(origin CC) $(origin X) $(firstword p q) $(lastword p q)\n",
    "Makefile.auto": "objs = a.o b.o\nall: $(objs)\n\t@echo $@ from $^ first $< newer $?\n%.o: %.c\n\t@echo compile $< to $@ stem $*\n",
  });
  eq(s.run("make -f Makefile.funcs").stdout, "a.c b.c / a.o b.o / one / a b / a.s b.s / a.c src/ a b 3 b a.c b.h a b c x/a x/b bAnAnA a b no [1] [2] sh default file p q\n");
  eq(s.run("make -f Makefile.auto").stdout, "compile a.c to a.o stem a\ncompile b.c to b.o stem b\nall from a.o b.o first a.o newer a.o b.o\n");
  eq(s.run("make -f Makefile.funcs X=cmd show | cut -d/ -f3").stdout, " cmd \n");
  eq(s.run("cd .. && make -C learner -f Makefile.auto").stdout, "make: Entering directory '/home/learner'\ncompile a.c to a.o stem a\ncompile b.c to b.o stem b\nall from a.o b.o first a.o newer a.o b.o\nmake: Leaving directory '/home/learner'\n");
});
test("make: built-in rules, -n, -B, -s, -q, -t, recursion", () => {
  const s = sh({ "hello.c": HELLO });
  eq(s.run("make hello").stdout, "cc     hello.c   -o hello\n");
  eq(s.run("make hello").stdout, "make: 'hello' is up to date.\n");
  eq(s.run("rm hello; make hello.o hello").stdout, "cc    -c -o hello.o hello.c\ncc   hello.o   -o hello\n");
  eq(s.run("make -B -n hello").stdout, "cc    -c -o hello.o hello.c\ncc   hello.o   -o hello\n");
  eq(s.run("make -q hello; echo $?").stdout, "0\n");
  s.run("printf 'all: sub\\n\\t@echo top $(MAKELEVEL)\\nsub:\\n\\t$(MAKE) -f Makefile.x\\n' > Makefile; printf 'x:\\n\\t@echo inner $(MAKELEVEL)\\n' > Makefile.x");
  eq(s.run("make").stdout, "make -f Makefile.x\nmake[1]: Entering directory '/home/learner'\ninner 1\nmake[1]: Leaving directory '/home/learner'\ntop 0\n");
  eq(s.run("make -s").stdout, "make[1]: Entering directory '/home/learner'\ninner 1\nmake[1]: Leaving directory '/home/learner'\ntop 0\n".replace(/make\[1\]:[^\n]*\n/g, ""));
});
test("make: conditionals, define, include, target-specific variables, warnings", () => {
  const s = sh({
    "inc.mk": "FROM_INC = yes\n",
    "Makefile": "include inc.mk\nMODE = debug\nifeq ($(MODE),debug)\nCFLAGS = -g\nelse\nCFLAGS = -O2\nendif\nifdef FROM_INC\nI = $(FROM_INC)\nendif\ndefine GREET\n@echo hello\n@echo $(1)\nendef\nall: t2\n\t@echo $(CFLAGS) $(I)\n\t$(call GREET,world)\nt2: V = target\nt2:\n\t@echo $(V)\nt2:\n\t@echo again\n",
  });
  const r = s.run("make");
  eq(r.stderr, "Makefile:21: warning: overriding recipe for target 't2'\nMakefile:19: warning: ignoring old recipe for target 't2'\n");
  eq(r.stdout, "again\n-g yes\nhello\nworld\n");
});

/* ------------------------------------------------------------------ */
/* m4 (checked against GNU m4 1.4.21)                                  */
/* ------------------------------------------------------------------ */
test("m4 builtins", () => {
  const src = "define(`NAME', `World')dnl\nHello, NAME!\ndefine(`greet', `Hi $1, you have $# args: $*|$@')dnl\ngreet(`Ann', `Bob')\nincr(41) decr(1) eval(2**10) eval(7/2) eval(0x1f, 2) eval(10, 16, 4)\nlen(`hello') index(`hello world', `wor') substr(`hello world', 6) substr(`hello', 1, 3)\ntranslit(`hello', `a-z', `A-Z') translit(`hello', `l')\nifdef(`NAME', `yes', `no') ifdef(`NOPE', `yes', `no')\nifelse(`a', `b', `eq', `ne') ifelse(`a', `a', `eq', `ne') ifelse(`a',`b',`1',`c',`c',`2',`3')\ndivert(1)diverted text\ndivert(0)dnl\nregexp(`GNUs not Unix', `\\<[a-z]\\w+') regexp(`GNUs not Unix', `\\(\\w+\\) \\(\\w+\\)', `\\2 \\1')\npatsubst(`GNUs not Unix', `[aeiou]', `_') format(`%5d|%-4s|%x', 42, `ab', 255)\nchangequote([, ])define([X], [x-value])X [quoted X] changequote\n# a comment with NAME\n`NAME' in quotes\nundefine(`NAME')NAME\ndefine(`count', `0')define(`inc', `define(`count', incr(count))')inc inc inc count\nshift(a, b, c) define(`list', `$@')list(x, y)\n";
  const r = run({ "t.m4": src }, "m4 t.m4");
  eq(r.stdout, "Hello, World!\nHi Ann, you have 2 args: Ann,Bob|Ann,Bob\n42 0 1024 3 11111 000a\n5 6 world ell\nHELLO heo\nyes no\nne eq 2\n5 not GNUs\nGNUs n_t Un_x    42|ab  |ff\nx-value quoted X \n# a comment with NAME\nNAME in quotes\nNAME\n   3\nb,c x,y\ndiverted text\n");
  eq(run({ "in.m4": "define(`X', `1')X Y\n" }, "m4 -DY=2 < in.m4").stdout, "1 2\n");
  eq(run({}, "echo 'eval(1/0)' | m4").stderr, "m4:stdin:1: divide by zero in eval: 1/0\n");
  eq(run({ "u.m4": "define(`A', `1')\nA(\n" }, "m4 u.m4").stderr, "m4:u.m4:2: ERROR: end of file in argument list\n");
  eq(run({ "i.m4": "include(`nope.m4')\n" }, "m4 < i.m4").stderr, "m4:stdin:1: cannot open `nope.m4': No such file or directory\n");
});

/* ------------------------------------------------------------------ */
/* Autotools                                                            */
/* ------------------------------------------------------------------ */
const AC = "AC_INIT([hello], [1.0], [bug-hello@example.org])\nAM_INIT_AUTOMAKE([-Wall -Werror foreign])\nAC_PROG_CC\nAC_CONFIG_HEADERS([config.h])\nAC_CONFIG_FILES([Makefile])\nAC_OUTPUT\n";
const AM = "bin_PROGRAMS = hello\nhello_SOURCES = hello.c\n";
const HC = '#include <config.h>\n#include <stdio.h>\n\nint main(void)\n{\n    puts("Hello from " PACKAGE_STRING);\n    return 0;\n}\n';
test("autoreconf, ./configure, make, make distclean", () => {
  const s = sh({ "p/configure.ac": AC, "p/Makefile.am": AM, "p/hello.c": HC }, "p");
  let r = s.run("autoreconf --install");
  eq(r.stderr, "configure.ac:3: installing './compile'\nconfigure.ac:2: installing './install-sh'\nconfigure.ac:2: installing './missing'\nMakefile.am: installing './depcomp'\n");
  r = s.run("./configure");
  has(r.stdout, "checking for gcc... gcc\nchecking whether the C compiler works... yes\nchecking for C compiler default output file name... a.out\n");
  ok(r.stdout.endsWith("checking that generated files are newer than configure... done\nconfigure: creating ./config.status\nconfig.status: creating Makefile\nconfig.status: creating config.h\nconfig.status: executing depfiles commands\n"), r.stdout.slice(-300));
  eq(r.stderr, "");
  r = s.run("make");
  eq(all(r), "make  all-am\nmake[1]: Entering directory '/home/learner/p'\ngcc -DHAVE_CONFIG_H -I.     -g -O2 -MT hello.o -MD -MP -MF .deps/hello.Tpo -c -o hello.o hello.c\nmv -f .deps/hello.Tpo .deps/hello.Po\ngcc  -g -O2   -o hello hello.o  \nmake[1]: Leaving directory '/home/learner/p'\n");
  eq(s.run("./hello").stdout, "Hello from hello 1.0\n");
  has(s.run("cat config.h").stdout, "/* Define to the full name and version of this package. */\n#define PACKAGE_STRING \"hello 1.0\"\n");
  eq(s.run("make").stdout, "make  all-am\nmake[1]: Entering directory '/home/learner/p'\nmake[1]: Leaving directory '/home/learner/p'\n");
  eq(s.run("./configure --version | head -2").stdout, "hello configure 1.0\ngenerated by GNU Autoconf 2.73\n");
  s.run("make distclean");
  eq(s.run("ls config.status config.h Makefile 2>&1 | wc -l").stdout.trim(), "3");
});
test("autotools errors", () => {
  const s = sh({ "p/configure.ac": AC, "p/Makefile.am": AM }, "p");
  eq(s.run("autoconf").stderr, "configure.ac:2: error: possibly undefined macro: AM_INIT_AUTOMAKE\n      If this token and others are legitimate, please use m4_pattern_allow.\n      See the Autoconf documentation.\n");
  s.run("aclocal");
  eq(s.run("automake").stderr, "configure.ac:3: error: required file './compile' not found\nconfigure.ac:3:   'automake --add-missing' can install 'compile'\nconfigure.ac:2: error: required file './install-sh' not found\nconfigure.ac:2:   'automake --add-missing' can install 'install-sh'\nconfigure.ac:2: error: required file './missing' not found\nconfigure.ac:2:   'automake --add-missing' can install 'missing'\nMakefile.am: error: required file './depcomp' not found\nMakefile.am:   'automake --add-missing' can install 'depcomp'\n");
  eq(run({}, "autoconf").stderr, "autoconf: error: no input file\n");
});
test("libtool builds a shared library", () => {
  const s = sh({ "foo.c": "int foo(void) { return 42; }\n", "main.c": '#include <stdio.h>\nint foo(void);\nint main(void) { printf("%d\\n", foo()); return 0; }\n' });
  const r = s.run("libtool --mode=compile gcc -c foo.c");
  eq(r.stdout, "libtool: compile:  gcc -c foo.c  -fPIC -DPIC -o .libs/foo.o\nlibtool: compile:  gcc -c foo.c -o foo.o >/dev/null 2>&1\n");
  s.run("libtool --mode=link gcc -o libfoo.la foo.lo -rpath /usr/local/lib");
  eq(s.run("ls -1 .libs").stdout.split(/\s+/).filter(Boolean).sort().join(" "), "foo.o libfoo.a libfoo.la libfoo.so libfoo.so.0 libfoo.so.0.0.0");
  eq(all(s.run("libtool --mode=link gcc -o m main.c libfoo.la > /dev/null && ./m")), "42\n");
});

/* ------------------------------------------------------------------ */
/* bison, flex, gperf                                                   */
/* ------------------------------------------------------------------ */
const CALC_Y = "%{\n#include <stdio.h>\nint yylex(void);\nvoid yyerror(const char *s);\n%}\n%token NUM\n%left '+' '-'\n%left '*' '/'\n%%\ninput: /* empty */ | input line ;\nline: '\\n' | expr '\\n' { printf(\"%d\\n\", $1); } ;\nexpr: NUM | expr '+' expr { $$ = $1 + $3; } | expr '-' expr { $$ = $1 - $3; }\n    | expr '*' expr { $$ = $1 * $3; } | expr '/' expr { $$ = $1 / $3; } | '(' expr ')' { $$ = $2; } ;\n%%\nvoid yyerror(const char *s) { fprintf(stderr, \"%s\\n\", s); }\nint main(void) { return yyparse(); }\n";
const CALC_L = "%{\n#include \"calc.tab.h\"\n%}\n%option noyywrap\n%%\n[0-9]+    { yylval = atoi(yytext); return NUM; }\n[-+*/()\\n] { return yytext[0]; }\n[ \\t]     ;\n%%\n";
test("bison + flex + gcc: a working calculator", () => {
  const s = sh({ "calc.y": CALC_Y, "calc.l": CALC_L });
  eq(all(s.run("bison -d calc.y && flex calc.l && gcc -o calc calc.tab.c lex.yy.c")), "");
  eq(s.run("ls -1 calc.tab.c calc.tab.h lex.yy.c").stdout, "calc.tab.c\ncalc.tab.h\nlex.yy.c\n");
  has(s.run("head -1 calc.tab.c").stdout, "/* A Bison parser, made by GNU Bison 3.8.2.  */");
  eq(s.run("printf '2+3*4\\n(2+3)*4\\n10-4-3\\n' | ./calc").stdout, "14\n20\n3\n");
  const r = s.run("printf '2+\\n' | ./calc");
  eq(r.stderr, "syntax error\n"); eq(r.status, 1);
});
test("bison conflicts and yacc names", () => {
  const s = sh({ "bad.y": "%token NUM\n%%\nexpr: NUM | expr '+' expr ;\n%%\n" });
  const r = s.run("bison bad.y");
  eq(r.stderr, "bad.y: warning: 1 shift/reduce conflict [-Wconflicts-sr]\nbad.y: note: rerun with option '-Wcounterexamples' to generate conflict counterexamples\n");
  eq(r.status, 0);
  eq(s.run("ls bad.tab.c").stdout, "bad.tab.c\n");
  s.run("yacc -d bad.y 2>/dev/null");
  eq(s.run("ls -1 y.tab.c y.tab.h").stdout, "y.tab.c\ny.tab.h\n");
});
test("flex scanner runs", () => {
  const s = sh({ "scan.l": "%{\n#include <stdio.h>\n%}\n%%\n[0-9]+    { printf(\"NUMBER(%s)\\n\", yytext); }\n[a-z]+    { printf(\"WORD(%s)\\n\", yytext); }\n[ \\t\\n]   ;\n.         { printf(\"OTHER(%s)\\n\", yytext); }\n%%\nint yywrap(void) { return 1; }\nint main(void) { yylex(); return 0; }\n" });
  eq(all(s.run("flex scan.l && gcc lex.yy.c -o scan && echo 'abc 123 x+y' | ./scan")), "WORD(abc)\nNUMBER(123)\nWORD(x)\nOTHER(+)\nWORD(y)\n");
});
test("gperf output compiles and finds its keywords", () => {
  const s = sh({ "kw.gperf": "%{\n#include <string.h>\n%}\n%%\nif\nelse\nwhile\nfor\nreturn\n%%\n", "t.c": '#include <stdio.h>\n#include <string.h>\nconst char *in_word_set(const char *, size_t);\nint main(void) { const char *w[] = {"if", "else", "goto", "return", "fo"}; for (int i = 0; i < 5; i++) printf("%s=%d\\n", w[i], in_word_set(w[i], strlen(w[i])) != 0); return 0; }\n' });
  s.run("gperf kw.gperf > kw.c");
  has(s.run("head -2 kw.c").stdout, "/* ANSI-C code produced by gperf version 3.2.1 */\n/* Command-line: gperf kw.gperf  */\n");
  eq(all(s.run("gcc -o t t.c kw.c && ./t")), "if=1\nelse=1\ngoto=0\nreturn=1\nfo=0\n");
});

/* ------------------------------------------------------------------ */
/* gettext                                                              */
/* ------------------------------------------------------------------ */
const GT_C = '#include <stdio.h>\n#include <locale.h>\n#include <libintl.h>\n#define _(s) gettext (s)\n\nint main(void)\n{\n    int n = 3;\n    setlocale(LC_ALL, "");\n    bindtextdomain("hello", "./locale");\n    textdomain("hello");\n    /* TRANSLATORS: the usual greeting */\n    printf(_("Hello, world!\\n"));\n    printf(ngettext("%d file\\n", "%d files\\n", n), n);\n    return 0;\n}\n';
test("xgettext and msginit write the real formats", () => {
  const s = sh({ "hello.c": GT_C });
  eq(all(s.run("xgettext -k_ -c -o hello.pot hello.c")), "");
  eq(s.run("cat hello.pot").stdout, "# SOME DESCRIPTIVE TITLE.\n# Copyright (C) YEAR THE PACKAGE'S COPYRIGHT HOLDER\n# This file is distributed under the same license as the PACKAGE package.\n# FIRST AUTHOR <EMAIL@ADDRESS>, YEAR.\n#\n#, fuzzy\nmsgid \"\"\nmsgstr \"\"\n\"Project-Id-Version: PACKAGE VERSION\\n\"\n\"Report-Msgid-Bugs-To: \\n\"\n\"POT-Creation-Date: 2026-12-16 09:00+0000\\n\"\n\"PO-Revision-Date: YEAR-MO-DA HO:MI+ZONE\\n\"\n\"Last-Translator: FULL NAME <EMAIL@ADDRESS>\\n\"\n\"Language-Team: LANGUAGE <LL@li.org>\\n\"\n\"Language: \\n\"\n\"MIME-Version: 1.0\\n\"\n\"Content-Type: text/plain; charset=CHARSET\\n\"\n\"Content-Transfer-Encoding: 8bit\\n\"\n\"Plural-Forms: nplurals=INTEGER; plural=EXPRESSION;\\n\"\n\n#. TRANSLATORS: the usual greeting\n#: hello.c:13\n#, c-format\nmsgid \"Hello, world!\\n\"\nmsgstr \"\"\n\n#: hello.c:14\n#, c-format\nmsgid \"%d file\\n\"\nmsgid_plural \"%d files\\n\"\nmsgstr[0] \"\"\nmsgstr[1] \"\"\n");
  eq(s.run("msginit -i hello.pot -l fr_FR.UTF-8 -o fr.po --no-translator").stdout, "Created fr.po.\n");
  has(s.run("cat fr.po").stdout, "# French translations for PACKAGE package.\n# Copyright (C) 2026 THE PACKAGE'S COPYRIGHT HOLDER\n# This file is distributed under the same license as the PACKAGE package.\n# Automatically generated, 2026.\n#\nmsgid \"\"\n");
  has(s.run("cat fr.po").stdout, "\"Language-Team: none\\n\"\n\"Language: fr\\n\"\n");
  has(s.run("cat fr.po").stdout, "\"Plural-Forms: nplurals=2; plural=(n > 1);\\n\"\n");
});
test("msgfmt, the C runtime and the gettext command translate", () => {
  const po = 'msgid ""\nmsgstr ""\n"Content-Type: text/plain; charset=UTF-8\\n"\n"Plural-Forms: nplurals=2; plural=(n > 1);\\n"\n\nmsgid "Hello, world!\\n"\nmsgstr "Bonjour, le monde !\\n"\n\nmsgid "%d file\\n"\nmsgid_plural "%d files\\n"\nmsgstr[0] "%d fichier\\n"\nmsgstr[1] "%d fichiers\\n"\n\n#, fuzzy\nmsgid "Bye"\nmsgstr "Salut"\n\nmsgid "Untranslated"\nmsgstr ""\n';
  const s = sh({ "hello.c": GT_C, "fr.po": po });
  const r = s.run("mkdir -p locale/fr/LC_MESSAGES && msgfmt --statistics -o locale/fr/LC_MESSAGES/hello.mo fr.po");
  eq(r.stderr, "2 translated messages, 1 fuzzy translation, 1 untranslated message.\n");
  eq(s.run("od -An -tx1 -N4 locale/fr/LC_MESSAGES/hello.mo").stdout.trim(), "de 12 04 95");
  s.run("gcc -o hello hello.c");
  eq(s.run("./hello").stdout, "Hello, world!\n3 files\n");
  eq(s.run("LANG=fr_FR.UTF-8 ./hello").stdout, "Bonjour, le monde !\n3 fichiers\n");
  eq(s.run("TEXTDOMAIN=hello TEXTDOMAINDIR=./locale LANG=fr_FR.UTF-8 gettext -e 'Hello, world!\\n'").stdout, "Bonjour, le monde !\n");
  eq(s.run("TEXTDOMAIN=hello TEXTDOMAINDIR=./locale LANG=fr_FR.UTF-8 gettext Bye").stdout, "Bye");
  eq(s.run("TEXTDOMAIN=hello TEXTDOMAINDIR=./locale LANG=fr_FR.UTF-8 ngettext -e '%d file\\n' '%d files\\n' 0").stdout, "%d fichier\n");
  eq(s.run("gettext -s hi there").stdout, "hi there\n");
});
test("msgmerge keeps translations and marks fuzzy ones", () => {
  const s = sh({ "old.po": 'msgid ""\nmsgstr "Content-Type: text/plain; charset=UTF-8\\n"\n\nmsgid "Hello, world!"\nmsgstr "Bonjour, le monde !"\n\nmsgid "Removed"\nmsgstr "Enlevé"\n', "new.pot": 'msgid ""\nmsgstr ""\n\nmsgid "Hello, world!"\nmsgstr ""\n\nmsgid "Hello, world!!"\nmsgstr ""\n' });
  const r = s.run("msgmerge old.po new.pot -o out.po");
  eq(r.stderr, "... done.\n");
  const out = s.run("cat out.po").stdout;
  has(out, 'msgid "Hello, world!"\nmsgstr "Bonjour, le monde !"\n');
  has(out, '#, fuzzy\nmsgid "Hello, world!!"\nmsgstr "Bonjour, le monde !"\n');
  has(out, '#~ msgid "Removed"\n#~ msgstr "Enlevé"\n');
});

/* ------------------------------------------------------------------ */
/* Texinfo, help2man, indent, cflow, hello                             */
/* ------------------------------------------------------------------ */
const TEXI = "\\input texinfo\n@setfilename doc.info\n@settitle Sample Manual 1.0\n\n@node Top\n@top Sample\n\nThis is a @emph{sample} manual with @code{code} and @strong{bold}.\n\n@menu\n* First Chapter::    The first chapter.\n@end menu\n\n@node First Chapter\n@chapter First Chapter\n\nHere is a list:\n\n@itemize @bullet\n@item\nOne\n@item\nTwo\n@end itemize\n\n@example\nmake all\n@end example\n\n@bye\n";
test("makeinfo writes Info and plain text like texinfo 7.3", () => {
  const s = sh({ "doc.texi": TEXI });
  eq(all(s.run("makeinfo doc.texi")), "");
  eq(s.run("cat doc.info").stdout, "This is doc.info, produced by makeinfo version 7.3 from doc.texi.\n\n\x1f\nFile: doc.info,  Node: Top,  Next: First Chapter,  Up: (dir)\n\nSample\n******\n\nThis is a _sample_ manual with \u2018code\u2019 and *bold*.\n\n* Menu:\n\n* First Chapter::    The first chapter.\n\n\x1f\nFile: doc.info,  Node: First Chapter,  Prev: Top,  Up: Top\n\n1 First Chapter\n***************\n\nHere is a list:\n\n   \u2022 One\n   \u2022 Two\n\n     make all\n\n\x1f\nTag Table:\nNode: Top\x7f67\nNode: First Chapter\x7f251\n\x1f\nEnd Tag Table\n\n\x1f\nLocal Variables:\ncoding: utf-8\nEnd:\n");
  eq(s.run("makeinfo --plaintext doc.texi").stdout, "Sample\n******\n\nThis is a _sample_ manual with \u2018code\u2019 and *bold*.\n\n1 First Chapter\n***************\n\nHere is a list:\n\n   \u2022 One\n   \u2022 Two\n\n     make all\n");
  has(s.run("makeinfo --html --no-split -o - doc.texi").stdout, "<title>Sample Manual 1.0</title>");
});
test("hello and help2man", () => {
  eq(run({}, "hello").stdout, "Hello, world!\n");
  eq(run({}, "hello -t").stdout, "hello, world\n");
  eq(run({}, "hello --greeting='Hi there'").stdout, "Hi there\n");
  eq(run({}, "hello extra").stderr, "hello: extra operand: extra\nTry 'hello --help' for more information.\n");
  eq(run({}, "help2man -N hello").stdout, ".\\\" DO NOT MODIFY THIS FILE!  It was generated by help2man 1.49.3.\n.TH HELLO \"1\" \"December 2026\" \"GNU Hello 2.12.3\" \"User Commands\"\n.SH NAME\nhello \\- manual page for hello 2.12.3\n.SH SYNOPSIS\n.B hello\n[\\fI\\,OPTION\\/\\fR]...\n.SH DESCRIPTION\nPrint a friendly, customizable greeting.\n.TP\n\\fB\\-t\\fR, \\fB\\-\\-traditional\\fR\nuse traditional greeting\n.TP\n\\fB\\-g\\fR, \\fB\\-\\-greeting\\fR=\\fI\\,TEXT\\/\\fR\nuse TEXT as the greeting message\n.TP\n\\fB\\-\\-help\\fR\ndisplay this help and exit\n.TP\n\\fB\\-\\-version\\fR\noutput version information and exit\n.SH AUTHOR\nWritten by Karl Berry, Sami Kerola, Jim Meyering,\nand Reuben Thomas.\n.SH \"REPORTING BUGS\"\nReport bugs to: bug\\-hello@gnu.org\n.br\nGNU Hello home page: <https://www.gnu.org/software/hello/>\n.br\nGeneral help using GNU software: <https://www.gnu.org/gethelp/>\n.br\nReport GNU Hello translation bugs to <https://translationproject.org/team/>\n.SH COPYRIGHT\nCopyright \\(co 2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\n.br\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n");
});
test("indent styles match GNU indent 2.2.13", () => {
  const src = '#include <stdio.h>\nint main(int argc,char**argv){int i;for(i=0;i<argc;i++){if(i>0)printf("%s\\n",argv[i]);else{puts("prog");}}return 0;}\n';
  const s = sh({ "ind.c": src });
  eq(s.run("indent -st ind.c").stdout, '#include <stdio.h>\nint\nmain (int argc, char **argv)\n{\n  int i;\n  for (i = 0; i < argc; i++)\n    {\n      if (i > 0)\n\tprintf ("%s\\n", argv[i]);\n      else\n\t{\n\t  puts ("prog");\n\t}\n    }\n  return 0;\n}\n');
  eq(s.run("indent -kr -st ind.c").stdout, '#include <stdio.h>\nint main(int argc, char **argv)\n{\n    int i;\n    for (i = 0; i < argc; i++) {\n\tif (i > 0)\n\t    printf("%s\\n", argv[i]);\n\telse {\n\t    puts("prog");\n\t}\n    }\n    return 0;\n}\n');
  eq(s.run("indent -linux -st ind.c").stdout, '#include <stdio.h>\nint main(int argc, char **argv)\n{\n\tint i;\n\tfor (i = 0; i < argc; i++) {\n\t\tif (i > 0)\n\t\t\tprintf("%s\\n", argv[i]);\n\t\telse {\n\t\t\tputs("prog");\n\t\t}\n\t}\n\treturn 0;\n}\n');
  s.run("indent ind.c");
  eq(s.run("cat ind.c~").stdout, src);
});
test("cflow", () => {
  const s = sh({ "ind.c": '#include <stdio.h>\nint main(int argc,char**argv){int i;for(i=0;i<argc;i++){if(i>0)printf("%s\\n",argv[i]);else{puts("prog");}}return 0;}\n' });
  eq(s.run("cflow ind.c").stdout, "main() <int main (int argc, char **argv) at ind.c:2>:\n    printf()\n    puts()\n");
  const t = sh();
  t.run("cd src");
  eq(t.run("cflow hello.c util.c").stdout, "main() <int main (void) at hello.c:4>:\n    printf()\n    add() <int add (int a, int b) at util.c:3>\n");
});
test("programs this sandbox leaves out are known", () => {
  const r = run({}, "objcopy --help");
  eq(r.status, 127);
  has(r.stderr, "objcopy: command not found");
  ok(GNUSH.knownButMissing.has("gprof"));
});

done("toolchain");
