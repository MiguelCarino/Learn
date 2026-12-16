/* Toolchain QA: regression tests for bugs found by comparing the simulated
   toolchain with the real tools on Fedora (GCC 16.2, binutils 2.47, make 4.4.1,
   m4 1.4.21, gdb 18.1, gettext 1.0, flex 2.6.4, autoconf 2.73, automake 1.18.1).
   Each expected output below was checked against the real tool.
   Run: scratchpad/jsnode /w/tests/gnu/toolchain-qa.test.js */
"use strict";
const { shell, test, eq, ok, has, done } = require("./load.js");

const HOME = "/home/learner/";
const sh = (files) => { const f = {}; for (const [k, v] of Object.entries(files || {})) f[HOME + k] = v; return shell({ files: f }); };
const all = (r) => r.chunks.map((c) => c.text).join("");
const run = (files, ...lines) => { const s = sh(files); let r; for (const l of lines) r = s.run(l); return r; };

const HELLO = '#include <stdio.h>\n\nint main(void)\n{\n    printf("Hello, world!\\n");\n    return 0;\n}\n';
const UTIL_C = '#include "util.h"\n\nint add(int a, int b)\n{\n    return a + b;\n}\n';
const UTIL_H = "#ifndef UTIL_H\n#define UTIL_H\nint add(int a, int b);\n#endif\n";
const MAIN_C = '#include <stdio.h>\n#include "util.h"\n\nint main(void)\n{\n    printf("Hello, GNU!\\n");\n    printf("2 + 3 = %d\\n", add(2, 3));\n    return 0;\n}\n';
const PROJ = { "hello.c": MAIN_C, "util.c": UTIL_C, "util.h": UTIL_H };

/* ---------------- g++ and the C++ iostreams ---------------- */
test("g++: the course's iostream program builds and runs", () => {
  const s = sh({ "hi.cpp": '#include <iostream>\nint main() { std::cout << "Hi from C++\\n"; }\n' });
  const r = s.run("g++ -Wall -o hi hi.cpp");
  eq(all(r), ""); eq(r.status, 0);
  eq(s.run("./hi").stdout, "Hi from C++\n");
});
test("g++: cout/cerr with ints, doubles, chars, bools, endl; using namespace std", () => {
  const src = "#include <iostream>\nusing namespace std;\n\nint main()\n{\n    int n = 42;\n    double d = 3.5;\n    char c = 'x';\n    bool b = true;\n    long big = 1234567890123L;\n    const char *s = \"text\";\n" +
    "    cout << \"n=\" << n << \" d=\" << d << ' ' << c << \" b=\" << b << endl;\n    cout << big << \" \" << s << '\\n';\n    cerr << \"to stderr\" << endl;\n    cout << 1.0/3 << \" \" << 100.0 << \" \" << 1e10 << endl;\n    return 0;\n}\n";
  const s = sh({ "a.cpp": src });
  eq(all(s.run("g++ -Wall -o a a.cpp")), "");
  const r = s.run("./a");
  eq(r.stdout, "n=42 d=3.5 x b=1\n1234567890123 text\n0.333333 100 1e+10\n");
  eq(r.stderr, "to stderr\n");
});
test("g++: std::cin >> reads numbers, also as a loop condition", () => {
  const src = '#include <iostream>\n\nint main()\n{\n    int a, b;\n    std::cin >> a >> b;\n    std::cout << a + b << std::endl;\n    int x, sum = 0;\n    while (std::cin >> x)\n        sum += x;\n    std::cout << "sum " << sum << std::endl;\n    return 0;\n}\n';
  const s = sh({ "a.cpp": src });
  eq(all(s.run("g++ -Wall -o a a.cpp")), "");
  eq(s.run("printf '3 4\\n1 2 3\\n' | ./a").stdout, "7\nsum 6\n");
});
test("g++: <cstdio> and friends, std::printf", () => {
  const s = sh({ "a.cpp": '#include <cstdio>\n#include <cstring>\nint main()\n{\n    std::printf("ok %zu\\n", std::strlen("abc"));\n    return 0;\n}\n' });
  eq(all(s.run("g++ -o a a.cpp")), "");
  eq(s.run("./a").stdout, "ok 3\n");
});

/* ---------------- printf rounding (glibc rounds exact halves to even) ---------------- */
test("printf %f/%e/%g round exact halves to even like glibc", () => {
  const src = '#include <stdio.h>\nint main(void)\n{\n    printf("%.1f %.2f %.0f %.0f %5.1f|%.1e %g %.3g\\n", 2.25, 0.125, 2.5, 3.5, 2.25, 2.25, 0.5, 2.0625);\n    printf("%.2f %.1f\\n", 1.005, 0.35);\n    return 0;\n}\n';
  const s = sh({ "p.c": src });
  s.run("gcc -o p p.c");
  // 1.005 and 0.35 are not exact halves in binary, so they round normally
  eq(s.run("./p").stdout, "2.2 0.12 2 4   2.2|2.2e+00 0.5 2.06\n1.00 0.3\n");
});

/* ---------------- gcc driver ---------------- */
test("gcc: missing option arguments use gcc's own wording", () => {
  const s = sh({ "m.c": "int main(void){return 0;}\n" });
  eq(s.run("gcc m.c -o").stderr, "gcc: error: missing filename after \u2018-o\u2019\n");
  eq(s.run("gcc -o").stderr, "gcc: error: missing filename after \u2018-o\u2019\ngcc: fatal error: no input files\ncompilation terminated.\n");
  eq(s.run("gcc m.c -I").stderr, "gcc: error: missing path after \u2018-I\u2019\n");
  eq(s.run("gcc m.c -D").stderr, "gcc: error: macro name missing after \u2018-D\u2019\n");
  eq(s.run("gcc m.c -l").stderr, "gcc: error: missing argument to \u2018-l\u2019\n");
});
test("gcc -E -P drops blank lines", () => {
  const r = run({ "p.c": "int a;\n\nint b;\n\n\n\nint c;\n#define X 1\nint d = X;\n#ifdef Y\nint e;\n#endif\nint f;\n" }, "gcc -E -P p.c");
  eq(r.stdout, "int a;\nint b;\nint c;\nint d = 1;\nint f;\n");
});
test("parse errors at end of input point where gcc points", () => {
  let r = run({ "e.c": "int main(void)\n{\n    return 0;\n" }, "gcc -c e.c");
  eq(r.stderr, "e.c: In function \u2018main\u2019:\ne.c:3:5: error: expected declaration or statement at end of input\n    3 |     return 0;\n      |     ^~~~~~\n");
  r = run({ "e.c": "int main(void)\n{\n    if (1) {\n        return 2;\n" }, "gcc -c e.c");
  eq(r.stderr, "e.c: In function \u2018main\u2019:\ne.c:4:9: error: expected declaration or statement at end of input\n    4 |         return 2;\n      |         ^~~~~~\ne.c:4:9: error: expected declaration or statement at end of input\n");
  r = run({ "e.c": "int f(void)\n{\n    return 0;\n}\nint g" }, "gcc -c e.c");
  eq(r.stderr, "e.c:5:1: error: expected \u2018=\u2019, \u2018,\u2019, \u2018;\u2019, \u2018asm\u2019 or \u2018__attribute__\u2019 at end of input\n    5 | int g\n      | ^~~\n");
  // no source lines for code read from a pipe
  r = run({}, "echo 'int main(void){ return x; }' | gcc -x c -c - -o q.o");
  eq(r.stderr, "<stdin>: In function \u2018main\u2019:\n<stdin>:1:24: error: \u2018x\u2019 undeclared (first use in this function)\n<stdin>:1:24: note: each undeclared identifier is reported only once for each function it appears in\n");
});

/* ---------------- gcc -S and the object layout ---------------- */
test("gcc -S: .text right after .file; static zero data is .local/.comm", () => {
  const s = sh({ "hello.c": HELLO, "g.c": "static int y = 0;\nint w;\nstatic int v;\nstatic char buf[100];\nint f(void){ static int cnt; return y+w+v+buf[0]+cnt++; }\n" });
  eq(s.run("gcc -S -o - hello.c | head -5").stdout, '\t.file\t"hello.c"\n\t.text\n\t.section\t.rodata\n.LC0:\n\t.string\t"Hello, world!"\n');
  eq(s.run("gcc -O2 -S -o - hello.c | head -3").stdout, '\t.file\t"hello.c"\n\t.text\n\t.section\t.rodata.str1.1,"aMS",@progbits,1\n');
  eq(s.run("gcc -S -o - g.c | head -18").stdout, '\t.file\t"g.c"\n\t.text\n\t.local\ty\n\t.comm\ty,4,4\n\t.globl\tw\n\t.bss\n\t.align 4\n\t.type\tw, @object\n\t.size\tw, 4\nw:\n\t.zero\t4\n\t.local\tv\n\t.comm\tv,4,4\n\t.local\tbuf\n\t.comm\tbuf,100,32\n\t.local\tcnt.0\n\t.comm\tcnt.0,4,4\n\t.text\n');
  s.run("gcc -c g.c");
  eq(s.run("nm g.o").stdout, "0000000000000020 b buf\n0000000000000084 b cnt.0\n0000000000000000 T f\n0000000000000008 b v\n0000000000000000 B w\n0000000000000004 b y\n");
});
test("a static const array goes to .rodata (nm r), arrays get gcc's alignment", () => {
  const r = run({ "g3.c": "static int t[3] = {1,2,3};\nstatic const char m[] = \"hi\";\nint g(void){ static int k = 5; return t[0]+m[0]+k; }\nint arr[10];\ndouble dd[4];\n" }, "gcc -c g3.c && nm g3.o");
  eq(r.stdout, "0000000000000000 B arr\n0000000000000040 B dd\n0000000000000000 T g\n000000000000000c d k.0\n0000000000000000 r m\n0000000000000000 d t\n");
});
test("gcc -O0 code: a + b, constants into pointers, *p = 42", () => {
  const s = sh({ "o.c": "int f(int a,int b){return a+b;}\nint g(int a,int b){return a-b;}\n", "crash.c": "#include <stdio.h>\nint main(void)\n{\n    int *p = 0;\n    *p = 42;\n    return 0;\n}\n" });
  s.run("gcc -c o.c");
  has(s.run("objdump -d o.o").stdout, "   a:\t8b 55 fc             \tmov    -0x4(%rbp),%edx\n   d:\t8b 45 f8             \tmov    -0x8(%rbp),%eax\n  10:\t01 d0                \tadd    %edx,%eax\n");
  has(s.run("gcc -S -o - o.c").stdout, "\tmovl\t-4(%rbp), %eax\n\tsubl\t-8(%rbp), %eax\n");
  s.run("gcc -g -o crash crash.c");
  // no library calls: no .plt, so main starts at 0x401116 as with the real toolchain
  eq(s.run("objdump -d crash --no-show-raw-insn | grep -A8 '<main>:'").stdout,
    "0000000000401116 <main>:\n  401116:\tpush   %rbp\n  401117:\tmov    %rsp,%rbp\n  40111a:\tmovq   $0x0,-0x8(%rbp)\n  401122:\tmov    -0x8(%rbp),%rax\n  401126:\tmovl   $0x2a,(%rax)\n  40112c:\tmov    $0x0,%eax\n  401131:\tpop    %rbp\n  401132:\tret\n");
});

/* ---------------- linking ---------------- */
test("a static library only serves the files named before it", () => {
  const s = sh(PROJ);
  s.run("gcc -c util.c hello.c && ar rcs libutil.a util.o && mkdir lib && mv libutil.a lib/");
  const r = s.run("gcc -Llib -lutil hello.o");
  eq(r.status, 1);
  eq(r.stderr, "/usr/bin/ld.bfd: hello.o: in function `main':\nhello.c:(.text+0x19): undefined reference to `add'\ncollect2: error: ld returned 1 exit status\n");
  eq(s.run("gcc hello.o -Llib -lutil -o hello && ./hello").stdout, "Hello, GNU!\n2 + 3 = 5\n");
});
test("ld and as name themselves like the real ones", () => {
  const s = sh({ "hello.c": HELLO, "n.txt": "hello world\nline two\n", "m.txt": "abc\n" });
  s.run("gcc -c hello.c");
  eq(s.run("ld hello.o").stderr, "/usr/bin/ld.bfd: warning: cannot find entry symbol _start; defaulting to 0000000000401000\n/usr/bin/ld.bfd: hello.o: in function `main':\nhello.c:(.text+0xa): undefined reference to `puts'\n");
  eq(s.run("ld").stderr, "/usr/bin/ld.bfd: no input files\n");
  eq(s.run("ld n.txt").stderr, "/usr/bin/ld.bfd:n.txt: file format not recognized; treating as linker script\n/usr/bin/ld.bfd:n.txt:1: syntax error\n");
  eq(s.run("ld m.txt").stderr, "/usr/bin/ld.bfd:m.txt: file format not recognized; treating as linker script\n/usr/bin/ld.bfd:m.txt:0: syntax error\n");
  eq(s.run("as nope.s").stderr, "nope.s: Assembler messages:\nError: can't open nope.s for reading: No such file or directory\n");
});

/* ---------------- ar ---------------- */
test("ar: usage, missing archive, missing members", () => {
  const s = sh(PROJ);
  let r = s.run("ar");
  eq(r.status, 1); ok(/^Usage: ar \[emulation options\] \[-\]\{dmpqrstx\}\[abcDfilMNoOPsSTuvV\]/.test(r.stderr), r.stderr);
  has(r.stderr, "ar: supported targets: elf64-x86-64");
  eq(s.run("ar rcs").status, 1);
  r = s.run("ar t nope.a"); eq(r.stderr, "ar: nope.a: No such file or directory\n"); eq(r.status, 9);
  eq(s.run("ar x nope.a").status, 9);
  s.run("gcc -c util.c && ar rcs lib.a util.o");
  r = s.run("ar t lib.a missing.o"); eq(r.stderr, "no entry missing.o in archive\n"); eq(r.status, 0);
  r = s.run("ar d lib.a nothere.o"); eq(all(r), ""); eq(r.status, 0);
  eq(s.run("ar dv lib.a nothere.o").stdout, "No member named `nothere.o'\n");
  r = s.run("ar d new.a util.o"); eq(r.stderr, "ar: creating new.a\n"); eq(s.run("ar t new.a").stdout, "");
});

/* ---------------- nm, objdump, size, strings, readelf ---------------- */
test("nm -A / -o: a file name on every line, no headers", () => {
  const s = sh(PROJ);
  s.run("gcc -c hello.c util.c && ar rcs libutil.a util.o");
  eq(s.run("nm -A hello.o util.o").stdout, "hello.o:                 U add\nhello.o:0000000000000000 T main\nhello.o:                 U printf\nhello.o:                 U puts\nutil.o:0000000000000000 T add\n");
  eq(s.run("nm -o libutil.a").stdout, "libutil.a:util.o:0000000000000000 T add\n");
});
test("objdump -h: RELOC only when there are relocations, real alignments", () => {
  const s = sh(PROJ);
  s.run("gcc -c util.c hello.c");
  const h = s.run("objdump -h util.o").stdout;
  has(h, "  0 .text         00000014  0000000000000000  0000000000000000  00000040  2**0\n                  CONTENTS, ALLOC, LOAD, READONLY, CODE\n");
  has(h, "  1 .data         00000000  0000000000000000  0000000000000000  00000054  2**0\n");
  has(h, "  4 .note.GNU-stack 00000000  ");
  has(s.run("objdump -h hello.o").stdout, "CONTENTS, ALLOC, LOAD, RELOC, READONLY, CODE");
});
test("objdump -r, size -A and strings -t x on hello.o", () => {
  const s = sh({ "hello.c": HELLO });
  s.run("gcc -c hello.c");
  eq(s.run("objdump -r hello.o").stdout, "\nhello.o:     file format elf64-x86-64\n\nRELOCATION RECORDS FOR [.text]:\nOFFSET           TYPE              VALUE\n0000000000000005 R_X86_64_32       .rodata\n000000000000000a R_X86_64_PLT32    puts-0x0000000000000004\n\n\nRELOCATION RECORDS FOR [.eh_frame]:\nOFFSET           TYPE              VALUE\n0000000000000020 R_X86_64_PC32     .text\n\n\n");
  eq(s.run("size -A hello.o").stdout, "hello.o  :\nsection              size   addr\n.text                  21      0\n.data                   0      0\n.bss                    0      0\n.rodata                14      0\n.comment               47      0\n.note.GNU-stack         0      0\n.note.gnu.property     48      0\n.eh_frame              56      0\nTotal                 186\n\n\n");
  eq(s.run("strings -t x hello.o | head -2").stdout, "     55 Hello, world!\n     63 GCC: (GNU) 16.2.1 20261029 (Red Hat 16.2.1-3)\n");
});
test("readelf on a tiny file, objdump without options", () => {
  const s = sh({ "t.txt": "hello\n" });
  eq(s.run("readelf -h t.txt").stderr, "readelf: Error: t.txt: Failed to read file's magic number\n");
  s.run("head -c 100 /dev/zero > z");
  eq(s.run("readelf -h z").stderr, "readelf: Error: Not an ELF file - it has the wrong magic bytes at the start\n");
  eq(s.run("objdump").status, 2);
});
test("addr2line: a function starts on the line of its opening brace", () => {
  const s = sh(PROJ);
  s.run("gcc -g -O0 -o hello hello.c util.c");
  eq(s.run("addr2line -e hello $(nm hello | awk '/ T add$/{print $1}')").stdout, "/home/learner/util.c:4\n");
  eq(s.run("addr2line -f -e hello $(nm hello | awk '/ T main$/{print $1}')").stdout, "main\n/home/learner/hello.c:5\n");
});

/* ---------------- gdb ---------------- */
test("gdb: list FUNCTION shows that function's own file, as written", () => {
  const s = sh(PROJ);
  s.run("gcc -g -O0 -o hello hello.c util.c");
  eq(s.run("gdb -q -batch -ex 'list add' ./hello").stdout, '1\t#include "util.h"\n2\t\n3\tint add(int a, int b)\n4\t{\n5\t    return a + b;\n6\t}\n');
  eq(s.run("gdb -q -batch -ex 'list util.c:1' -ex list ./hello").stdout, '1\t#include "util.h"\n2\t\n3\tint add(int a, int b)\n4\t{\n5\t    return a + b;\n6\t}\nEnd of the file was already reached, use "list ." to list the current location again\n');
});
test("gdb: info functions REGEXP", () => {
  const s = sh(PROJ);
  s.run("gcc -g -O0 -o hello hello.c util.c; gcc -o h2 hello.c util.c");
  eq(s.run("gdb -q -batch -ex 'info functions ^a' -ex 'info functions zzz' ./hello").stdout, 'All functions matching regular expression "^a":\n\nFile util.c:\n3:\tint add(int, int);\nAll functions matching regular expression "zzz":\n');
  const r = s.run("gdb -q -batch -ex 'info functions' ./hello").stdout;
  has(r, "All defined functions:\n\nFile hello.c:\n4:\tint main(void);\n\nFile util.c:\n3:\tint add(int, int);\n\nNon-debugging symbols:\n0x0000000000401000  _init\n");
  has(r, "  _start\n");
  const r2 = s.run("gdb -q -batch -ex 'info functions add' ./h2").stdout;
  ok(/^All functions matching regular expression "add":\n\nNon-debugging symbols:\n0x00000000004011[0-9a-f]{2}  add\n$/.test(r2), r2);
});
test("gdb: print works before run and without a program", () => {
  eq(run({}, "gdb -q -batch -ex 'print 1+2' -ex 'print 7/2.0' -ex 'print sizeof(int)' -ex 'print/x 255' -ex 'print 10/3' -ex 'print x'").stdout, "$1 = 3\n$2 = 3.5\n$3 = 4\n$4 = 0xff\n$5 = 3\nNo symbol table is loaded.  Use the \"file\" command.\n");
  const s = sh(PROJ);
  s.run("gcc -g -o hello hello.c util.c; gcc -o h2 hello.c util.c");
  ok(/^\$1 = \{int \(int, int\)\} 0x4011[0-9a-f]{2} <add>\n$/.test(s.run("gdb -q -batch -ex 'print add' ./hello").stdout), "print add (in util.c) before run");
  ok(/^\$1 = \{<text variable, no debug info>\} 0x4011[0-9a-f]{2} <add>\n$/.test(s.run("gdb -q -batch -ex 'print add' ./h2").stdout), "print add without -g");
});
test("gdb without -g: break after the prologue, no arguments in the backtrace", () => {
  const s = sh(PROJ);
  s.run("gcc -o hello hello.c util.c");
  const add = parseInt(s.run("nm hello | awk '/ T add$/{print $1}'").stdout, 16);
  const r = s.run("gdb -q -batch -ex 'break add' -ex run -ex bt ./hello").stdout;
  const bp = (add + 4).toString(16).padStart(16, "0");
  has(r, "Breakpoint 1 at 0x" + (add + 4).toString(16) + "\n");
  has(r, "\nBreakpoint 1, 0x" + bp + " in add ()\n#0  0x" + bp + " in add ()\n#1  0x");
  ok(/#1  0x0000000000401[0-9a-f]{3} in main \(\)\n/.test(r), r);
});
test("gdb -batch: finish without 'Run till exit'; the faulting address in frame #0", () => {
  const s = sh(Object.assign({ "c.c": "#include <stdio.h>\n\nint main(void)\n{\n    int *p = NULL;\n    printf(\"%d\\n\", *p);\n    return 0;\n}\n" }, PROJ));
  s.run("gcc -g -O0 -o hello hello.c util.c; gcc -g -o c c.c");
  const f = s.run("gdb -q -batch -ex 'break add' -ex run -ex finish ./hello").stdout;
  ok(f.indexOf("Run till exit") < 0, f);
  ok(/\n0x0000000000401[0-9a-f]{3} in main \(\) at hello\.c:7\n7\t    printf\("2 \+ 3 = %d\\n", add\(2, 3\)\);\nValue returned is \$1 = 5\n/.test(f), f);
  const r = s.run("gdb -q -batch -ex run -ex bt ./c").stdout;
  // the address of "mov (%rax),%eax", the instruction that reads through the null pointer
  has(r, "\nProgram received signal SIGSEGV, Segmentation fault.\n0x000000000040114a in main () at c.c:6\n6\t    printf(\"%d\\n\", *p);\n#0  0x000000000040114a in main () at c.c:6\n");
  has(s.run("objdump -d c --no-show-raw-insn").stdout, "  40114a:\tmov    (%rax),%eax\n");
});
test("gdb: a breakpoint on a for or while line stops once; do-while's condition line each time", () => {
  const s = sh({ "w.c": "#include <stdio.h>\nint main(void)\n{\n    int i, s = 0;\n    for (i = 0; i < 1000; i++) s += i;\n    printf(\"%d\\n\", s);\n    for (i = 0; i < 3; i++)\n        s--;\n    return 0;\n}\n",
    "wh.c": "#include <stdio.h>\nint main(void)\n{\n    int i = 0, s = 0;\n    while (i < 3)\n        s += i++;\n    do\n        s--;\n    while (s > 0);\n    printf(\"%d\\n\", s);\n    return 0;\n}\n" });
  s.run("gcc -g -o w w.c; gcc -g -o wh wh.c");
  let r = s.run("gdb -batch -ex 'break 5' -ex run -ex continue -ex 'info breakpoints' ./w").stdout;
  has(r, "\nBreakpoint 1, main () at w.c:5\n5\t    for (i = 0; i < 1000; i++) s += i;\n499500\n[Inferior 1 (process ");
  has(r, "\tbreakpoint already hit 1 time\n");
  r = s.run("gdb -batch -ex 'break 7' -ex run -ex next -ex next -ex next -ex next ./w").stdout;
  has(r, "\nBreakpoint 1, main () at w.c:7\n7\t    for (i = 0; i < 3; i++)\n8\t        s--;\n7\t    for (i = 0; i < 3; i++)\n8\t        s--;\n7\t    for (i = 0; i < 3; i++)\n");
  r = s.run("gdb -batch -ex 'break 5' -ex 'break 9' -ex run -ex c -ex c -ex c -ex c -ex 'info breakpoints' ./wh").stdout;
  has(r, "\tbreakpoint already hit 1 time\n2       breakpoint     keep y   ");
  has(r, "\tbreakpoint already hit 3 times\n");
});

/* ---------------- C runtime ---------------- */
test("writing to a string literal is a segmentation fault", () => {
  const s = sh({ "str.c": '#include <stdio.h>\n#include <string.h>\nint main(void)\n{\n    char a[] = "abc";\n    a[0] = \'X\';\n    puts(a);\n    char *s = "abc";\n    s[0] = \'X\';\n    puts(s);\n    return 0;\n}\n',
    "tok.c": '#include <stdio.h>\n#include <string.h>\nint main(void)\n{\n    char *p = strtok("a b", " ");\n    puts(p);\n    return 0;\n}\n' });
  s.run("gcc -o str str.c; gcc -o tok tok.c");
  const r = s.run("./str");
  eq(r.stdout, "Xbc\n"); eq(r.stderr, "Segmentation fault (core dumped)\n"); eq(r.status, 139);
  eq(s.run("./tok").status, 139);
});

/* ---------------- make ---------------- */
test("make: the TAB hint only for 8 spaces; recursive variable points at its definition", () => {
  eq(run({ "Makefile": "all:\n    echo four\n" }, "make").stderr, "Makefile:2: *** missing separator.  Stop.\n");
  eq(run({ "Makefile": "all:\n        echo eight\n" }, "make").stderr, "Makefile:2: *** missing separator (did you mean TAB instead of 8 spaces?).  Stop.\n");
  eq(run({ "Makefile": "        echo eight\n" }, "make").stderr, "Makefile:1: *** missing separator (did you mean TAB instead of 8 spaces?).  Stop.\n");
  eq(run({ "Makefile": "X = $(X) y\nall:\n\techo $(X)\n" }, "make").stderr, "Makefile:1: *** Recursive variable 'X' references itself (eventually).  Stop.\n");
  eq(run({ "M3": "X = $(X) y\nY := $(X)\nall:\n\techo hi\n" }, "make -f M3").stderr, "M3:1: *** Recursive variable 'X' references itself (eventually).  Stop.\n");
});
test("make -p prints the data base (the course's grep for %.o: %.c)", () => {
  const s = sh({ "Makefile": "CC = gcc\nhello: hello.o\n\t$(CC) -o $@ $^\nclean:\n\trm -f hello\n.PHONY: clean\n" });
  let r = s.run("make -p -f /dev/null | grep -A2 '^%.o: %.c'");
  ok(r.stdout.startsWith("%.o: %.c\n#  recipe to execute (built-in):\n\t$(COMPILE.c) $(OUTPUT_OPTION) $<\n"), r.stdout);
  r = s.run("make -p -f /dev/null");
  eq(r.stderr, "make: *** No targets.  Stop.\n"); eq(r.status, 2);
  ok(r.stdout.startsWith("# GNU Make 4.4.1\n# Built for x86_64-redhat-linux-gnu\n"), r.stdout.slice(0, 80));
  has(r.stdout, "\n# Variables\n\n");
  has(r.stdout, "# default\nARFLAGS = -rv\n");
  has(r.stdout, "\n# Implicit Rules\n\n");
  has(r.stdout, "\n# Files\n\n");
  r = s.run("make -pn clean");
  has(r.stdout, "# makefile (from 'Makefile', line 1)\nCC = gcc\n");
  has(r.stdout, "clean:\n#  Phony target (prerequisite of .PHONY).\n");
  has(r.stdout, "#  recipe to execute (from 'Makefile', line 5):\n\trm -f hello\n");
});

/* ---------------- gettext ---------------- */
test("msginit keeps the territory unless it is the language's main one", () => {
  const s = sh({ "h.pot": 'msgid ""\nmsgstr ""\n"Content-Type: text/plain; charset=CHARSET\\n"\n\nmsgid "hi"\nmsgstr ""\n' });
  eq(s.run("msginit -i h.pot -l es_MX.UTF-8 --no-translator").stdout, "Created es_MX.po.\n");
  has(s.run("cat es_MX.po").stdout, '"Language: es_MX\\n"');
  for (const [loc, lang] of [["de_DE.UTF-8", "de"], ["pt_BR.UTF-8", "pt_BR"], ["es_ES.UTF-8", "es"], ["en_GB.UTF-8", "en_GB"], ["zh_CN.UTF-8", "zh_CN"]]) {
    s.run("rm -f x.po; msginit -i h.pot -l " + loc + " -o x.po --no-translator");
    has(s.run("cat x.po").stdout, '"Language: ' + lang + '\\n"', loc);
  }
});
test("msgfmt: newline checks always, format checks with -c, duplicates, broken strings", () => {
  const po = 'msgid ""\nmsgstr "Content-Type: text/plain; charset=UTF-8\\n"\n\n#, c-format\nmsgid "x %d"\nmsgstr "y"\n\n#, c-format\nmsgid "z %d"\nmsgstr "w %s"\n\n#, c-format\nmsgid "p"\nmsgstr "q %d"\n\n#, c-format\nmsgid "%s and %d"\nmsgstr "%s"\n\n#, c-format\nmsgid "%d"\nmsgstr "%d %d"\n\nmsgid "one"\nmsgid_plural "many\\n"\nmsgstr[0] "uno"\nmsgstr[1] "muchos"\n';
  const s = sh({ "b5.po": po, "b3.po": 'msgid "a"\nmsgstr "b"\nmsgid "unterminated\nmsgstr "q"\n', "b4.po": 'msgid "a"\nmsgstr "b"\nmsgid "a"\nmsgstr "c"\n', "n.po": 'msgid "a\\n"\nmsgstr "b"\n' });
  let r = s.run("msgfmt --check-format -o /dev/null b5.po");
  eq(r.stderr, "b5.po:6: number of format specifications in 'msgid' and 'msgstr' does not match\nb5.po:10: format specifications in 'msgid' and 'msgstr' for argument 1 are not the same\nb5.po:14: number of format specifications in 'msgid' and 'msgstr' does not match\nb5.po:18: number of format specifications in 'msgid' and 'msgstr' does not match\nb5.po:22: number of format specifications in 'msgid' and 'msgstr' does not match\nb5.po:26: 'msgid' and 'msgid_plural' entries do not both end with '\\n'\nmsgfmt: found 6 fatal errors\n");
  eq(r.status, 1);
  eq(s.run("msgfmt -o /dev/null b5.po").stderr, "b5.po:26: 'msgid' and 'msgid_plural' entries do not both end with '\\n'\nmsgfmt: found 1 fatal error\n");
  eq(s.run("msgfmt -o /dev/null n.po").stderr, "n.po:2: 'msgid' and 'msgstr' entries do not both end with '\\n'\nmsgfmt: found 1 fatal error\n");
  eq(s.run("msgfmt -o /dev/null b3.po").stderr, "b3.po:4: end-of-line within string\nmsgfmt: found 1 fatal error\n");
  eq(s.run("msgfmt -o /dev/null b4.po").stderr, "b4.po:3: duplicate message definition...\nb4.po:2: ...this is the location of the first definition\nmsgfmt: found 1 fatal error\n");
});

/* ---------------- flex ---------------- */
test("flex reports bad rules (and never hangs on them)", () => {
  const cases = [
    ["%%\n[0-9 { return 1; }\n%%\n", "f.l:2: bad character class\nf.l:2: unrecognized rule\nf.l:2: fatal parse error\n"],
    ['%%\n"abc { return 1; }\n%%\n', "f.l:2: missing quote\nf.l:3: unrecognized rule\nf.l:3: fatal parse error\n"],
    ["%%\n[0-9]+ { return 1; \n%%\n", "f.l:4: EOF encountered inside an action\n"],
    ["%option nosuchopt\n%%\na  ;\n", "f.l:1: unrecognized %option: suchopt\n"],
    ["%%\n{abc}  ;\n", "f.l:2: undefined definition {abc}\n"],
    ["%%\n[z-a]  ;\n", "f.l:2: negative range in character class\n"],
    ["%%\n[[:foo:]]  ;\n", "f.l:2: bad character class expression: [:foo:]\n"],
    ["%%\na{3,1}  ;\n", "f.l:2: bad iteration values\n"],
    ["%%\nab)  ;\n", "f.l:2: unbalanced parenthesis\n"],
  ];
  for (const [src, err] of cases) {
    const r = run({ "f.l": src }, "flex f.l");
    eq(r.stderr, err, JSON.stringify(src)); eq(r.status, 1, JSON.stringify(src));
  }
  // "[:" without ":]" is plain characters in a class (this used to loop forever)
  eq(run({ "f.l": "%%\n[a[:alpha]  ;\n" }, "flex f.l").status, 0);
  const s = sh({ "ok.l": '%option noyywrap yylineno nounput noinput\nDIGIT [0-9]\n%%\n{DIGIT}+ { printf("num %s\\n", yytext); }\n[[:alpha:]]+ { printf("word %s\\n", yytext); }\n.|\\n ;\n%%\nint main(void){ yylex(); return 0; }\n' });
  eq(all(s.run("flex ok.l && gcc lex.yy.c")), "");
  eq(s.run("echo 'ab 12 c3' | ./a.out").stdout, "word ab\nnum 12\nword c\nnum 3\n");
});

/* ---------------- m4 ---------------- */
test("m4: runaway macros stop; -L limits nesting with m4's message", () => {
  let r = run({ "r.m4": "define(`r', `r')r\n" }, "m4 r.m4");
  eq(r.status, 1); has(r.stderr, "[sandbox: m4 ran for too long and was stopped");
  r = run({ "r3.m4": "define(`r', `r(r)')r\n" }, "m4 r3.m4");
  eq(r.stderr, "m4: stack overflow\n"); eq(r.status, 1);
  const g = "define(`g', `ifelse($1,0,0,`incr(g(decr($1)))')')g(1500)\n";
  eq(run({ "g.m4": g }, "m4 g.m4").stdout, "1500\n");
  r = run({ "g.m4": g }, "m4 -L 100 g.m4");
  eq(r.stderr, "m4:g.m4:1: recursion limit of 100 exceeded, use -L<N> to change it\n"); eq(r.status, 1);
});

/* ---------------- Autotools ---------------- */
test("configure without config.h puts -D flags in DEFS; make install DESTDIR works", () => {
  const s = sh(Object.assign({ "configure.ac": "AC_INIT([greet], [1.0], [you@example.org])\nAM_INIT_AUTOMAKE([-Wall foreign])\nAC_PROG_CC\nAC_CONFIG_FILES([Makefile])\nAC_OUTPUT\n", "Makefile.am": "bin_PROGRAMS = greet\ngreet_SOURCES = hello.c util.c util.h\n" }, PROJ));
  s.run("autoreconf --install");
  s.run("./configure");
  const r = s.run("make");
  has(r.stdout, 'gcc -DPACKAGE_NAME=\\"greet\\" -DPACKAGE_TARNAME=\\"greet\\" -DPACKAGE_VERSION=\\"1.0\\" -DPACKAGE_STRING=\\"greet\\ 1.0\\" -DPACKAGE_BUGREPORT=\\"you@example.org\\" -DPACKAGE_URL=\\"\\" -DPACKAGE=\\"greet\\" -DVERSION=\\"1.0\\" -I.     -g -O2 -MT hello.o -MD -MP -MF .deps/hello.Tpo -c -o hello.o hello.c\n');
  ok(r.stdout.indexOf("Entering directory") < 0, "no recursive make for 'all' without config.h");
  eq(s.run("./greet").stdout, "Hello, GNU!\n2 + 3 = 5\n");
  const i = s.run("make install DESTDIR=/tmp/stage");
  eq(i.status, 0, all(i));
  has(i.stdout, "/usr/bin/install -c greet '/tmp/stage/usr/local/bin'\n");
  eq(s.run("ls /tmp/stage/usr/local/bin").stdout, "greet\n");
});

/* ---------------- diagnostics ---------------- */
test("-Wuninitialized points where gcc points", () => {
  const r = run({ "u.c": '#include <stdio.h>\nint main(void)\n{\n    int a, c, t, x;\n    int b;\n    b = a + 1;\n    printf("%d\\n", c);\n    t += 2;\n    int y = x + 1;\n    return b + t + y;\n}\n', "u3.c": "int main(void)\n{\n    int a, c;\n    while (c < 3)\n        c++;\n    if (a)\n        return 1;\n    return 0;\n}\n" }, "gcc -Wall -c u.c u3.c");
  eq(r.stderr, "u.c: In function ‘main’:\n" +
    "u.c:6:7: warning: ‘a’ is used uninitialized [-Wuninitialized]\n    6 |     b = a + 1;\n      |     ~~^~~~~~~\nu.c:4:9: note: ‘a’ was declared here\n    4 |     int a, c, t, x;\n      |         ^\n" +
    "u.c:7:5: warning: ‘c’ is used uninitialized [-Wuninitialized]\n    7 |     printf(\"%d\\n\", c);\n      |     ^~~~~~~~~~~~~~~~~\nu.c:4:12: note: ‘c’ was declared here\n    4 |     int a, c, t, x;\n      |            ^\n" +
    "u.c:8:7: warning: ‘t’ is used uninitialized [-Wuninitialized]\n    8 |     t += 2;\n      |     ~~^~~~\nu.c:4:15: note: ‘t’ was declared here\n    4 |     int a, c, t, x;\n      |               ^\n" +
    "u.c:9:9: warning: ‘x’ is used uninitialized [-Wuninitialized]\n    9 |     int y = x + 1;\n      |         ^\nu.c:4:18: note: ‘x’ was declared here\n    4 |     int a, c, t, x;\n      |                  ^\n" +
    "u3.c: In function ‘main’:\nu3.c:4:14: warning: ‘c’ is used uninitialized [-Wuninitialized]\n    4 |     while (c < 3)\n      |            ~~^~~\nu3.c:3:12: note: ‘c’ was declared here\n    3 |     int a, c;\n      |            ^\n" +
    "u3.c:6:8: warning: ‘a’ is used uninitialized [-Wuninitialized]\n    6 |     if (a)\n      |        ^\nu3.c:3:9: note: ‘a’ was declared here\n    3 |     int a, c;\n      |         ^\n");
});
test("-Wsign-compare with -Wextra", () => {
  const r = run({ "sc.c": "int main(void)\n{\n    unsigned u = 3; int i = -1; long l = 2; unsigned char c = 1; unsigned long ul = 2;\n    if (u < 2) return 1;\n    if (i < c) return 2;\n    if (l < u) return 3;\n    if (u == i) return 4;\n    if (i < ul) return 5;\n    for (int k = 0; k < sizeof(int); k++) ;\n    return 0;\n}\n" }, "gcc -Wextra -c sc.c");
  eq(r.stderr, "sc.c: In function ‘main’:\nsc.c:7:11: warning: comparison of integer expressions of different signedness: ‘unsigned int’ and ‘int’ [-Wsign-compare]\n    7 |     if (u == i) return 4;\n      |           ^~\nsc.c:8:11: warning: comparison of integer expressions of different signedness: ‘int’ and ‘long unsigned int’ [-Wsign-compare]\n    8 |     if (i < ul) return 5;\n      |           ^\nsc.c:9:23: warning: comparison of integer expressions of different signedness: ‘int’ and ‘long unsigned int’ [-Wsign-compare]\n    9 |     for (int k = 0; k < sizeof(int); k++) ;\n      |                       ^\n");
  eq(run({ "sc.c": "int f(unsigned u, int i) { return u < i; }\n" }, "gcc -Wall -c sc.c").stderr, "");
});
test("strcpy of a too long string literal: -Wstringop-overflow (also with -Werror)", () => {
  const src = '#include <string.h>\n#include <stdio.h>\n\nint main(void)\n{\n    char buf[4];\n    strcpy(buf, "toolong");\n    puts(buf);\n    return 0;\n}\n';
  const warn = "s.c: In function ‘main’:\ns.c:7:5: warning: ‘__builtin_memcpy’ writing 8 bytes into a region of size 4 overflows the destination [-Wstringop-overflow=]\n    7 |     strcpy(buf, \"toolong\");\n      |     ^~~~~~~~~~~~~~~~~~~~~~\ns.c:6:10: note: destination object ‘buf’ of size 4\n    6 |     char buf[4];\n      |          ^~~\n";
  eq(run({ "s.c": src }, "gcc -c s.c").stderr, warn);
  const src2 = src.replace("    char buf[4];\n", "    char buf[4];\n    int x;\n").replace("    puts(buf);\n", "    puts(buf);\n    printf(\"%d\\n\", 1L);\n    return x;\n");
  const r = run({ "s.c": src2 }, "gcc -Wall -Werror -c s.c");
  has(r.stderr, "[-Werror=format=]");
  has(r.stderr, "error: ‘x’ is used uninitialized [-Werror=uninitialized]");
  has(r.stderr, "[-Werror=stringop-overflow=]");
  has(r.stderr, "cc1: all warnings being treated as errors\n");
});
test("unknown type names, excess initializers, missing members, spelling suggestions", () => {
  let r = run({ "r.c": "int main(void)\n{\n    foo_t x;\n    bar y = 2;\n    retrun 0;\n    return 0;\n}\n" }, "gcc -c r.c");
  eq(r.stderr, "r.c: In function ‘main’:\nr.c:3:5: error: unknown type name ‘foo_t’\n    3 |     foo_t x;\n      |     ^~~~~\nr.c:4:5: error: unknown type name ‘bar’\n    4 |     bar y = 2;\n      |     ^~~\nr.c:5:5: error: ‘retrun’ undeclared (first use in this function)\n    5 |     retrun 0;\n      |     ^~~~~~\nr.c:5:5: note: each undeclared identifier is reported only once for each function it appears in\nr.c:5:11: error: expected ‘;’ before numeric constant\n    5 |     retrun 0;\n      |           ^~\n      |           ;\n");
  r = run({ "e.c": "int main(void)\n{\n    int x = 1\n    int y = 2;\n    retrun x + y;\n}\n" }, "gcc -c e.c");
  eq(r.stderr, "e.c: In function ‘main’:\ne.c:4:5: error: expected ‘,’ or ‘;’ before ‘int’\n    4 |     int y = 2;\n      |     ^~~\ne.c:5:5: error: unknown type name ‘retrun’\n    5 |     retrun x + y;\n      |     ^~~~~~\ne.c:5:14: error: expected ‘=’, ‘,’, ‘;’, ‘asm’ or ‘__attribute__’ before ‘+’ token\n    5 |     retrun x + y;\n      |              ^\n");
  r = run({ "x.c": "int main(void)\n{\n    int arr[3] = {1, 2, 3, 4};\n    struct { int a; } t = {1, 2};\n    return 0;\n}\n" }, "gcc -c x.c");
  eq(r.stderr, "x.c: In function ‘main’:\nx.c:3:28: warning: excess elements in array initializer\n    3 |     int arr[3] = {1, 2, 3, 4};\n      |                            ^\nx.c:3:28: note: (near initialization for ‘arr’)\nx.c:4:31: warning: excess elements in struct initializer\n    4 |     struct { int a; } t = {1, 2};\n      |                               ^\nx.c:4:31: note: (near initialization for ‘t’)\n");
  r = run({ "m.c": "struct pt { int x; };\nint main(void)\n{\n    struct pt p, *q = &p;\n    p.y = 3;\n    q->z = 1;\n    p.xx = 2;\n    return 0;\n}\n" }, "gcc -c m.c");
  eq(r.stderr, "m.c: In function ‘main’:\nm.c:5:6: error: ‘struct pt’ has no member named ‘y’\n    5 |     p.y = 3;\n      |      ^\nm.c:6:6: error: ‘struct pt’ has no member named ‘z’\n    6 |     q->z = 1;\n      |      ^~\nm.c:7:7: error: ‘struct pt’ has no member named ‘xx’; did you mean ‘x’?\n    7 |     p.xx = 2;\n      |       ^~\n      |       x\n");
  for (const [w, want] of [["foo", ""], ["prinf", "printf"], ["putz", "puts"], ["fopn", "fopen"], ["sqr", ""]]) {
    const e = run({ "e.c": "#include <stdio.h>\nint main(void)\n{\n    " + w + "(1);\n    return 0;\n}\n" }, "gcc -c e.c").stderr.split("\n")[1];
    eq(e, "e.c:4:5: error: implicit declaration of function ‘" + w + "’" + (want ? "; did you mean ‘" + want + "’?" : "") + " [-Wimplicit-function-declaration]", w);
  }
});

done("toolchain-qa");
