/* =====================================================================
   Carino Learn — course: GNU system, stages 4 and 5
   16  Compiling: gcc, binutils & gdb
   17  Building: make & the Autotools
   Plus their inline labs: a compile-pipeline stepper, a "make: what
   rebuilds?" dependency graph, and one GNU-terminal practice lab per stage.
   Loads after js/courses/gnu.js, js/labs.js and the terminal UI.
   CSS: css/gnu-stage-16-17.css (every class starts with g16-).
   ===================================================================== */

(function () {
  "use strict";

  const C = window.COURSES && window.COURSES["gnu-system"];
  if (!C) return;

  /* ---------------------------------------------------------------- 16 */
  const stage16 = {
    n: 4,
    title: "Compiling: gcc, binutils & gdb",
    tag: "source → program",
    time: "1 day",
    payoff:
      "A C program is plain text until a compiler turns it into machine code. GCC (the GNU " +
      "Compiler Collection) does that in four steps — preprocess, compile, assemble, link — " +
      "and GNU binutils give you the tools to look inside the result: which functions a file " +
      "defines, its machine code, its sizes, the text inside it. When the program misbehaves, " +
      "the GNU debugger `gdb` lets you stop it mid-run and ask questions. Once you have seen " +
      "each step, compiler errors stop being mysterious: you know which step failed and why.",
    concepts: [
      "cpp → cc1 → as → ld",
      "gcc -Wall -O2 -g",
      "-c and -o",
      "-I -L -l",
      "g++ for C++",
      "ELF object files",
      "nm · objdump · readelf",
      "size · strings · strip",
      "ar static libraries",
      "the BFD library",
      "gdb: break run next step print bt",
      "ddd",
      "gprofng",
    ],
    code:
`sudo dnf install gcc gcc-c++ gdb binutils   # the GNU toolchain on Fedora
cd ~/src                       # hello.c, util.c and util.h from the practice files

# The four steps, one at a time
gcc -E hello.c -o hello.i      # 1 preprocess (cpp): paste in #include files, expand macros
gcc -S hello.c -o hello.s      # 2 compile (cc1): C becomes assembly text
gcc -c hello.c -o hello.o      # 3 assemble (as): assembly becomes an object file
gcc -c util.c -o util.o
gcc hello.o util.o -o hello    # 4 link (ld): objects + the C library become a program
./hello

# The everyday form: all four steps at once, with warnings, optimization and debug info
gcc -Wall -O2 -g -o hello hello.c util.c
gcc -v -o hello hello.c util.c 2>&1 | grep -E 'cc1|collect2'   # watch gcc call each program

# Look inside with GNU binutils
nm hello.o                     # symbols: T = defined here, U = needed from elsewhere
readelf -h hello.o | grep Type # REL (Relocatable file): an object, not a program yet
objdump -d util.o              # disassemble the machine code of add()
size hello.o util.o hello      # bytes of code (text), initialized data and bss
strings hello | grep Hello     # printable text stored inside the binary
objdump -i | head -3           # the BFD library behind objdump, nm and ld

# Libraries: -I says where headers are, -L where libraries are, -l which library
mkdir -p ~/libdemo/include ~/libdemo/lib && cd ~/libdemo
cp ~/src/util.h include/ && cp ~/src/hello.c .
ar rcs lib/libutil.a ~/src/util.o    # a static library is an ar archive of object files
ar t lib/libutil.a
gcc -Wall -Iinclude -c hello.c       # util.h is not next to hello.c here, so -I is needed
gcc hello.o -Llib -lutil -o hello    # -lutil means lib/libutil.a; put it AFTER the objects
./hello
cp hello hello.stripped && strip hello.stripped
ls -l hello hello.stripped           # strip removes the symbol table: smaller, harder to debug

# C++ goes through the same toolchain with g++
cat > hi.cpp <<'EOF'
#include <iostream>
int main() { std::cout << "Hi from C++\\n"; }
EOF
g++ -Wall -o hi hi.cpp && ./hi

# Debug: build with -g (debug info) and -O0 (no optimization) so lines map one to one
cd ~/src && gcc -g -O0 -o hello hello.c util.c
gdb -q ./hello
#   (gdb) break add       stop whenever add() is called
#   (gdb) run             start the program
#   (gdb) bt              backtrace: who called whom
#   (gdb) print a + b     evaluate an expression with the program's variables
#   (gdb) next            run the next line (step OVER calls); step goes INTO them
#   (gdb) quit
gdb -q -batch -ex 'break add' -ex run -ex bt -ex 'print a + b' ./hello   # the same, scripted

# Profile: where does the time go?  (sudo dnf install binutils-gprofng)
gprofng collect app ./hello          # records an experiment directory, test.1.er
gprofng display text -functions test.1.er`,
    lang: "bash",
    walkthrough: [
      "**`sudo dnf install gcc gcc-c++ gdb binutils`** — installs the C compiler, the C++ compiler, the debugger and the binary utilities. `gcc` itself is only a **driver**: it runs other programs (the preprocessor, the compiler proper `cc1`, the assembler `as`, the linker `ld`) in the right order with the right options.",
      "**`gcc -E hello.c -o hello.i`** — stops after **preprocessing**. Every `#include` line is replaced by the whole file it names and every macro is expanded. Our 9-line `hello.c` becomes a file of over 800 lines, because `<stdio.h>` and everything it includes is pasted in. Lines that start with `#` and a number are line markers, so later error messages can still point at your original file and line.",
      "**`gcc -S hello.c -o hello.s`** — stops after **compiling**: C becomes human-readable x86-64 assembly. Look inside and you will find `call puts` where you wrote `printf(\"Hello, GNU!\\n\")`: GCC replaces a `printf` of a plain string ending in a newline with the simpler `puts`.",
      "**`gcc -c hello.c -o hello.o`** — stops after **assembling** (the GNU assembler `as`). The result is an **object file**: machine code in ELF (Executable and Linkable Format), but with holes where it calls functions defined elsewhere, such as `add` and `printf`. `-c` means \"compile only, don't link\" and `-o` names the output file.",
      "**`gcc hello.o util.o -o hello`** — **linking**. `gcc` runs `collect2`, which runs `ld`, the GNU linker: it joins the object files, fills each hole with the right address (`add` from `util.o`, `printf` and `puts` from the C library) and writes an executable. `./hello` then prints `Hello, GNU!` and `2 + 3 = 5`.",
      "**`gcc -Wall -O2 -g -o hello hello.c util.c`** — the form you type every day: all four steps in one command. **`-Wall`** turns on the common warnings (always use it; many real bugs show up first as warnings), **`-O2`** optimizes for speed, **`-g`** stores debug information so `gdb` can show source lines and variable names.",
      "**`gcc -v ... | grep -E 'cc1|collect2'`** — `-v` (verbose) prints every program gcc runs. You see `cc1` once for each `.c` file and then `collect2` for the link: the pipeline is real, not a figure of speech. `-v` writes to standard error, hence `2>&1` before the pipe.",
      "**`nm hello.o`** — lists the **symbols** (named functions and variables). `T main` means \"main is defined in this file's text (code) section\"; `U add`, `U printf` and `U puts` mean \"used here but **U**ndefined: the linker must find them\". `nm util.o` shows `T add`. An \"undefined reference to `add`\" link error means no object or library you gave the linker has a `T add`.",
      "**`readelf -h hello.o | grep Type`** — `readelf` prints the structure of an ELF file. The header says `REL (Relocatable file)`: an object file, still full of holes. On the linked program the type changes to an executable (`EXEC`, or `DYN` for a position-independent one).",
      "**`objdump -d util.o`** — **disassembles**: shows each machine-code byte next to the instruction it encodes. For `add` you will see the arguments arrive in registers `%edi` and `%esi`, an `add` instruction, and `ret`.",
      "**`size hello.o util.o hello`** — prints the size of the **text** (code and constants), **data** (initialized variables) and **bss** (zero-initialized variables) sections of each file, plus the total. The linked program is much bigger than its two objects: the linker adds start-up code that runs before `main`.",
      "**`strings hello | grep Hello`** — prints every run of printable characters found in a binary file. Handy for finding messages, file paths or version strings in a program you didn't build.",
      "**`objdump -i | head -3`** — `objdump`, `nm`, `size`, `strip`, `ar` and the GNU linker are all built on **BFD** (the Binary File Descriptor library), which reads and writes many object-file formats through one interface. `objdump -i` lists the formats and machines your copy of BFD supports.",
      "**`ar rcs lib/libutil.a ~/src/util.o`** — a **static library** is just an archive of object files made with `ar`: `r` inserts (or replaces) the members, `c` creates the archive without a warning, `s` writes an index of the symbols so the linker can search it quickly (the job `ranlib` also does). `ar t` lists the members.",
      "**`gcc -Wall -Iinclude -c hello.c`** — `-I DIR` adds a directory to the list searched for `#include` files. Here `util.h` lives in `include/`, so without `-Iinclude` you get `fatal error: util.h: No such file or directory`.",
      "**`gcc hello.o -Llib -lutil -o hello`** — `-L DIR` adds a directory to the library search path and **`-lutil`** means \"the library called `libutil`\" (`libutil.so` or `libutil.a`). Order matters: the linker reads left to right and only takes from a static library what earlier files asked for, so `gcc -Llib -lutil hello.o` fails with `undefined reference to 'add'`.",
      "**`strip hello.stripped`** — removes the symbol table and debug information. The file gets smaller and still runs, but `nm` and `gdb` have much less to show you. Distributions strip installed programs and ship the debug information in separate `-debuginfo` packages.",
      "**`g++ -Wall -o hi hi.cpp`** — `g++` is the same driver set up for C++: it compiles `.cpp` files as C++ and links the C++ standard library (`libstdc++`). Using `gcc` to link C++ code usually fails with undefined references to `std::` names, which is why `g++` exists.",
      "**`gcc -g -O0 -o hello hello.c util.c`** — a debug build. With `-O2` the optimizer moves, merges and removes code, so `gdb` may show variables as `<optimized out>` and jump between lines. `-O0` (or `-Og`, optimizations that don't hurt debugging) keeps the machine code close to the source.",
      "**`gdb -q ./hello`** — starts the debugger on the program (`-q` skips the banner). **`break add`** sets a breakpoint, **`run`** starts the program, which stops at `add (a=2, b=3) at util.c:5`. **`bt`** (backtrace) shows the chain of calls: `#0 add` called from `#1 main () at hello.c:7`. **`print a + b`** prints `$1 = 5`. **`next`** runs one source line, stepping over calls; **`step`** steps into them. `continue` runs to the next breakpoint, `quit` leaves.",
      "**`gdb -q -batch -ex ...`** — the same session without typing: each `-ex` runs one gdb command, `-batch` exits at the end. Useful in scripts and for getting a backtrace from a crash. For a graphical front end, **DDD** (the GNU Data Display Debugger, `sudo dnf install ddd`, then `ddd ./hello`) runs gdb for you and draws your data structures as linked boxes.",
      "**`gprofng collect app ./hello`** — **gprofng**, the newer GNU profiler in binutils, runs the program and samples where it spends its time, saving the results in `test.1.er`. `gprofng display text -functions test.1.er` lists the functions by CPU time. Our tiny program finishes too quickly to show anything, but on a real workload this tells you which function to make faster.",
    ],
    exercise:
      "Use the practice project in ~/src (hello.c, util.c, util.h):\n" +
      "  1. Run the four steps one at a time (gcc -E, -S, -c, then link) and run ./hello.\n" +
      "  2. Use nm on hello.o and util.o: which symbols are U in one and T in the other?\n" +
      "  3. Link with only hello.o (gcc hello.o -o broken) and read the linker error.\n" +
      "     Explain it using what nm showed you.\n" +
      "  4. Build a static library libutil.a with ar and link hello against it with -L and -l.\n" +
      "  5. Build with gcc -g -O0, then in gdb: break add, run, bt, print a, print b, quit.\n" +
      "  6. Compare ls -l of the program before and after strip.",
    drills: [
      "Run `gcc -save-temps -c hello.c` and list the directory: `-save-temps` keeps the `.i` and `.s` files that gcc normally deletes.",
      "Write `int main(void) { int x; return x; }` to `w.c`. Compile it with `gcc -c w.c`, then with `gcc -Wall -c w.c`, and read the warning that only the second one prints.",
      "Run `nm -C` on an object built by `g++` and compare it with plain `nm`: `-C` turns the encoded C++ names back into readable ones.",
      "Run `readelf -S hello.o` to list its sections (`.text`, `.data`, `.bss`, `.rodata`...) and find which one holds the string \"Hello, GNU!\".",
      "Use `addr2line -e hello 0x...` with an address from `objdump -d hello` (build with `-g`) to turn an address back into a file and line number.",
      "In `gdb`, set `break main`, `run`, then alternate `next` and `step` and notice where `step` goes into `add` and `next` doesn't.",
    ],
    note:
      "The error message tells you which step failed. `fatal error: foo.h: No such file or directory` " +
      "is the **preprocessor** (fix it with `-I` or by installing the `-devel` package that has the " +
      "header). A message with a line number and `error:` is the **compiler** reading your C. " +
      "`undefined reference to 'something'` comes from the **linker** (`ld` via `collect2`): the code " +
      "compiled fine, but no object or library on the command line defines that symbol — add the " +
      "missing `.o`, or the right `-l`, after the files that use it.",
  };

  /* ---------------------------------------------------------------- 17 */
  const stage17 = {
    n: 5,
    title: "Building: make & the Autotools",
    tag: "rebuild only what changed",
    time: "1 day",
    payoff:
      "Typing every gcc command by hand works for two files and fails for two hundred. GNU `make` " +
      "reads a Makefile that says what each file is built from and how, compares timestamps, and " +
      "rebuilds only what is out of date. On top of `make`, the GNU Autotools write portable " +
      "Makefiles for you, which is why thousands of free programs install with the same three " +
      "commands: `./configure && make && make install`. Knowing both lets you build almost any " +
      "source tarball and fix it when the build stops.",
    concepts: [
      "target: prerequisites",
      "tab-indented recipes",
      "timestamps decide",
      "variables CC CFLAGS",
      "$@ $< $^",
      "pattern rules %.o: %.c",
      ".PHONY",
      "make -n -B -j",
      "./configure && make && make install",
      "autoconf · automake",
      "libtool",
      "m4 · autoconf-archive",
      "gnulib",
      "config.guess / config.sub",
      "GNU Hello",
      "--prefix and DESTDIR",
    ],
    code:
`cd ~/src
rm -f hello *.o              # start from a clean slate
cat Makefile                 # three rules and a clean target, written by hand
make                         # builds hello, running only the recipes it needs
make                         # make: 'hello' is up to date.
touch util.h                 # pretend you edited the header
make -n                      # dry run: print the commands that WOULD run, run nothing
make                         # both objects list util.h, so both rebuild, then the link
touch util.c && make         # now only util.o and the link step
make clean                   # a .PHONY target: always runs, never a file
make -j4 CFLAGS='-O0 -g'     # override a variable; run up to 4 recipes at once

# The same build with automatic variables and a pattern rule
cat > Makefile.pattern <<'EOF'
CC     = gcc
CFLAGS = -Wall -O2
OBJS   = hello.o util.o

hello: $(OBJS)
\t$(CC) $(CFLAGS) -o $@ $^

%.o: %.c util.h
\t$(CC) $(CFLAGS) -c $< -o $@

.PHONY: clean
clean:
\trm -f hello $(OBJS)
EOF
make -f Makefile.pattern clean && make -f Makefile.pattern

# The GNU ritual, on GNU Hello (the GNU project's example package)
sudo dnf install wget autoconf automake libtool autoconf-archive
wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz
tar xf hello-2.12.3.tar.gz && cd hello-2.12.3
./configure --prefix=$HOME/.local    # probe this system, write the Makefiles
make                                 # build
make check                           # run the package's test suite
make install                         # copy to ~/.local/bin, ~/.local/share/man, ...
make install DESTDIR=/tmp/stage      # or install under /tmp/stage, for packaging
~/.local/bin/hello --greeting='Hi'
build-aux/config.guess               # this machine's "triplet": x86_64-pc-linux-gnu

# Your own Autotools project: two short input files
mkdir -p ~/greet && cd ~/greet && cp ~/src/hello.c ~/src/util.c ~/src/util.h .
cat > configure.ac <<'EOF'
AC_INIT([greet], [1.0], [you@example.org])
AM_INIT_AUTOMAKE([-Wall foreign])
AC_PROG_CC
AC_CONFIG_FILES([Makefile])
AC_OUTPUT
EOF
cat > Makefile.am <<'EOF'
bin_PROGRAMS = greet
greet_SOURCES = hello.c util.c util.h
EOF
autoreconf --install        # runs aclocal, autoconf and automake: writes configure, Makefile.in
./configure && make && ./greet
make distcheck              # makes greet-1.0.tar.gz and proves it builds from the tarball`,
    lang: "bash",
    walkthrough: [
      "**`cat Makefile`** — a Makefile is a list of **rules**. `hello: hello.o util.o` says \"the **target** `hello` is built from the **prerequisites** `hello.o` and `util.o`\". The indented line under it is the **recipe**: the shell command that builds the target. `CC = gcc` and `CFLAGS = -Wall -O2` are **variables**, used as `$(CC)` and `$(CFLAGS)`.",
      "**`make`** — with no argument, make builds the **first** target in the file (`hello`). It first makes sure each prerequisite is up to date (building `hello.o` from `hello.c` and `util.h`, `util.o` from `util.c` and `util.h`), then links. It prints each recipe line before running it: `gcc -Wall -O2 -c hello.c`, `gcc -Wall -O2 -c util.c`, `gcc -Wall -O2 -o hello hello.o util.o`.",
      "**`make` again** — prints `make: 'hello' is up to date.` and runs nothing. The rule make follows: a target is rebuilt when it **doesn't exist** or when **any prerequisite has a newer modification time** than it. Nothing changed, so nothing is rebuilt. This is the whole point of make.",
      "**`touch util.h`** — `touch` sets a file's modification time to now, as saving it in an editor would. `util.h` is now newer than `hello.o` and `util.o`.",
      "**`make -n`** — a **dry run** (also `--just-print`): make prints the commands it would run and runs none of them. Use it before any build you are unsure about. Here it lists all three commands, because both objects depend on `util.h`.",
      "**`make`** — rebuilds both objects and then `hello`, because once an object is rebuilt it is newer than `hello`. Changes ripple **up** the dependency graph, and only along the edges that lead to the changed file.",
      "**`touch util.c && make`** — only `gcc -Wall -O2 -c util.c` and the link run; `hello.o` doesn't depend on `util.c`, so it is left alone. If you forget to list a header as a prerequisite, make won't rebuild after you edit it, and you get a program built from stale objects.",
      "**`make clean`** — runs the `clean` rule, which deletes the build output. `.PHONY: clean` tells make that `clean` is not a file. Without it, if a file named `clean` ever existed, make would say `make: 'clean' is up to date.` and delete nothing.",
      "**`make -j4 CFLAGS='-O0 -g'`** — a `NAME=value` argument overrides the variable set in the Makefile, here to make a debug build. **`-j4`** runs up to four recipes at the same time when they don't depend on each other (the two `.o` files can build in parallel; the link waits for both). Also handy: `make -B` rebuilds everything regardless of timestamps, and `make -C dir` runs make in another directory.",
      "**`hello: $(OBJS)` with `$@` and `$^`** — **automatic variables** save repeating names: **`$@`** is the target, **`$^`** is all the prerequisites, **`$<`** is the first prerequisite. (A recipe line must start with a **tab** character, not spaces; the `<<'EOF'` here-document keeps the tabs.)",
      "**`%.o: %.c util.h`** — a **pattern rule**: \"any `X.o` is built from `X.c` (and `util.h`)\". One rule now covers every object file. GNU make also has built-in rules (`make -p` prints them), which is why many small Makefiles leave out the recipes for `.o` files entirely.",
      "**`wget ... && tar xf hello-2.12.3.tar.gz`** — **GNU Hello** prints \"Hello, world!\", and exists as a complete example of a GNU package: Autotools build, test suite, manual, man page, translations into dozens of languages, and portability code from **gnulib**. Release 2.12.3 came out in March 2026. Its `lib/` and `m4/` directories are gnulib modules copied into the package.",
      "**`./configure --prefix=$HOME/.local`** — `configure` is a long portable shell script (thousands of lines) that checks the system: which compiler you have, which headers and functions exist, how to build there. It ends by writing `Makefile`s from the `Makefile.in` templates. **`--prefix`** chooses where `make install` will put things; the default is `/usr/local`, which needs root.",
      "**`make`, `make check`, `make install`** — build, run the test suite, then copy the program to `$prefix/bin`, its man page to `$prefix/share/man` and its translations to `$prefix/share/locale`. Every Autotools package has these same targets, plus `make uninstall` and `make clean`.",
      "**`make install DESTDIR=/tmp/stage`** — **`DESTDIR`** puts a prefix in front of every installed path *without* changing the prefix the program was built for: files land in `/tmp/stage/home/you/.local/bin/hello`. Packagers use it to collect the files for an RPM or a tarball. `--prefix` is where the program will live; `DESTDIR` is a temporary place to copy it now.",
      "**`build-aux/config.guess`** — from the GNU **config** package: it prints the canonical name of this system as a **triplet**, CPU-vendor-OS, for example `x86_64-pc-linux-gnu`. Its partner `config.sub` turns short names into canonical ones (`build-aux/config.sub arm64-linux` prints `aarch64-unknown-linux-gnu`). `configure` uses both for `--build` and `--host` when cross-compiling.",
      "**`configure.ac`** — the input to **autoconf**. Its macros are written in **GNU m4**, a macro processor: `AC_INIT` names the package and version, `AM_INIT_AUTOMAKE` turns on automake (`foreign` relaxes GNU's rule that every package ship files like `NEWS` and `ChangeLog`), `AC_PROG_CC` finds a C compiler, `AC_CONFIG_FILES` lists the files to generate, `AC_OUTPUT` writes them. Hundreds of ready-made extra checks, named `AX_...`, come in the **autoconf-archive** package.",
      "**`Makefile.am`** — the input to **automake**: just *what* to build. `bin_PROGRAMS = greet` means \"a program called `greet`, installed into `bin`\", and `greet_SOURCES` lists its files. Automake expands this into a `Makefile.in` of hundreds of lines with `install`, `clean`, `dist`, `check` and automatic header dependencies. For shared libraries you would add `LT_INIT` and use **libtool** (`lib_LTLIBRARIES = libutil.la`), which hides how each system builds and links them.",
      "**`autoreconf --install`** — runs the tools in the right order: `aclocal` (collects m4 macros into `aclocal.m4`), `autoconf` (`configure.ac` → `configure`), `automake` (`Makefile.am` → `Makefile.in`), and copies helper scripts such as `install-sh` and `depcomp`. Developers run this; people who download a release tarball only run `./configure`.",
      "**`./configure && make && ./greet`** — the same ritual on your own project; `./greet` prints `Hello, GNU!` and `2 + 3 = 5`. **`make distcheck`** builds the release tarball `greet-1.0.tar.gz`, unpacks it in a fresh directory, builds and tests it there, and only then says `archives ready for distribution`: proof that you didn't forget to list a file.",
    ],
    exercise:
      "In ~/src:\n" +
      "  1. Run make, then make again, and read the 'up to date' message.\n" +
      "  2. touch hello.c, then predict which commands make will run. Check with make -n,\n" +
      "     then run make.\n" +
      "  3. Write Makefile.pattern with a pattern rule and $@ $< $^ and build with make -f.\n" +
      "  4. Add a 'run' target that depends on hello and runs ./hello; mark it .PHONY.\n" +
      "Then, on a machine with the Autotools installed:\n" +
      "  5. Build GNU Hello with ./configure --prefix=$HOME/.local && make && make install\n" +
      "     and run ~/.local/bin/hello.\n" +
      "  6. Make the ~/greet project with configure.ac and Makefile.am, run autoreconf --install,\n" +
      "     ./configure and make, and look at how long the generated configure is (wc -l).",
    drills: [
      "Run `make -B -n` in ~/src: `-B` treats every target as out of date, so the dry run lists every command.",
      "Delete just `util.o` (`rm util.o`) and run `make`: a missing target is always rebuilt, and then `hello` is relinked.",
      "Replace the tab before a recipe with spaces and run `make`: read the `missing separator` error, then put the tab back.",
      "Run `printf 'define(GREET, Hello)GREET, world\\n' | m4` and see the macro expand to `Hello, world` — the same mechanism autoconf is built on.",
      "In the hello-2.12.3 directory, run `build-aux/config.sub arm64-linux` and `build-aux/config.guess` and compare the two triplets.",
      "Run `make -p -f /dev/null | grep -A2 '^%.o: %.c'` to see GNU make's built-in rule for compiling C.",
    ],
    note:
      "The most common make surprise is a recipe indented with spaces: GNU make stops with " +
      "`Makefile:5: *** missing separator.  Stop.` (with exactly 8 spaces it adds `did you mean TAB " +
      "instead of 8 spaces?`). Some editors turn tabs into spaces, so configure " +
      "yours to keep real tabs in Makefiles. The second is an incomplete prerequisite list: if " +
      "`hello.o` doesn't list `util.h`, editing the header rebuilds nothing, and the program mixes " +
      "old and new code. When a build acts strangely, `make clean && make` (or `make -B`) shows " +
      "whether the timestamps were to blame. And never edit a generated `Makefile` or `configure`: " +
      "change `Makefile.am` or `configure.ac` and run `autoreconf` again.",
  };

  C.stages.push(stage16, stage17);

  /* ====================================================================
     Labs
     ==================================================================== */
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS["gnu-system"] = LABS["gnu-system"] || []);

  const esc = (s) =>
    String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
             .replace(/"/g, "&quot;");
  const fmt = (s) => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  const reducedMotion = () => {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
    catch (e) { return false; }
  };
  let uid = 0;
  const nextId = (p) => "g16-" + p + "-" + (++uid);

  /* ---- the compile pipeline, step by step (at 16) -------------------- */
  const PIPE = [
    {
      file: "hello.c", kind: "C source", tool: "you", cmd: "cat hello.c",
      title: "The source file",
      what: "The program as you wrote it: plain text in C. `#include` lines ask for other files " +
            "to be pasted in; `add()` is only declared in `util.h` and defined in another file, `util.c`.",
      meta: "9 lines of text",
      peek: '#include <stdio.h>\n#include "util.h"\n\nint main(void)\n{\n    printf("Hello, GNU!\\n");\n' +
            '    printf("2 + 3 = %d\\n", add(2, 3));\n    return 0;\n}',
    },
    {
      file: "hello.i", kind: "preprocessed C", tool: "cpp", cmd: "gcc -E hello.c -o hello.i",
      title: "1 · Preprocess",
      what: "The **preprocessor** pastes in every `#include` file and expands every macro. The " +
            "result is still C, but over 800 lines long: all of `<stdio.h>` is in there, including the " +
            "declaration of `printf`. Lines like `# 3 \"hello.c\" 2` are markers that keep track of " +
            "which file and line each piece came from.",
      meta: "about 850 lines (most of them from <stdio.h>)",
      peek: "...\nextern int printf (const char *__restrict __format, ...);\n...\n" +
            '# 1 "util.h" 1\n...\n# 4 "util.h"\nint add(int a, int b);\n# 3 "hello.c" 2\n\nint main(void)\n{\n' +
            '    printf("Hello, GNU!\\n");\n    printf("2 + 3 = %d\\n", add(2, 3));\n    return 0;\n}',
    },
    {
      file: "hello.s", kind: "assembly", tool: "cc1", cmd: "gcc -S hello.c -o hello.s",
      title: "2 · Compile",
      what: "The **compiler proper**, `cc1`, turns C into assembly language for this CPU (here x86-64). " +
            "Each line is one machine instruction written as text. Notice `call puts`: GCC swapped the " +
            "first `printf` for the simpler `puts`, because the string has no `%` and ends in a newline.",
      meta: "x86-64 assembly text (gcc -O0)",
      peek: "main:\n\tpushq\t%rbp\n\tmovq\t%rsp, %rbp\n\tmovl\t$.LC0, %edi\n\tcall\tputs\n" +
            "\tmovl\t$3, %esi\n\tmovl\t$2, %edi\n\tcall\tadd\n\tmovl\t%eax, %esi\n\tmovl\t$.LC1, %edi\n" +
            "\tmovl\t$0, %eax\n\tcall\tprintf\n\tmovl\t$0, %eax\n\tpopq\t%rbp\n\tret",
    },
    {
      file: "hello.o", kind: "ELF object", tool: "as", cmd: "gcc -c hello.c -o hello.o",
      title: "3 · Assemble",
      what: "The **GNU assembler**, `as`, encodes each instruction as bytes and writes an ELF " +
            "**object file**. It starts with the bytes `7f 45 4c 46` (`.ELF`). Calls to `add`, `puts` and " +
            "`printf` are still holes: `nm` lists them as `U`, undefined. `util.c` becomes `util.o` the same way.",
      meta: "binary: an ELF relocatable file",
      peek: "$ od -A x -t x1z -N 16 hello.o\n000000 7f 45 4c 46 02 01 01 00 00 00 00 00 00 00 00 00  >.ELF............<\n\n" +
            "$ nm hello.o\n                 U add\n0000000000000000 T main\n                 U printf\n                 U puts",
    },
    {
      file: "hello", kind: "executable", tool: "ld", cmd: "gcc hello.o util.o -o hello",
      title: "4 · Link",
      what: "The **linker**, `ld` (run by gcc through `collect2`), joins `hello.o` and `util.o`, fills " +
            "each hole with a real address — `add` from `util.o`, `puts` and `printf` from the C " +
            "library — and adds the start-up code that calls `main`. The result is a program you can run.",
      meta: "binary: an ELF executable",
      peek: "$ ./hello\nHello, GNU!\n2 + 3 = 5\n\n$ size hello\n   text\t   data\t    bss\t    dec\t    hex\tfilename\n" +
            "   1244\t    540\t      4\t   1788\t    6fc\thello      (sizes vary with the compiler)",
    },
  ];

  L.push({
    at: 4,
    title: "From hello.c to hello, one step at a time",
    blurb:
      "`gcc` hides four programs behind one command. Step through the pipeline and see what each one " +
      "reads, what it writes, and the command that stops gcc right after it.",
    mount(host) {
      let cur = 0;
      const liveId = nextId("pipe");
      host.innerHTML = `
        <div class="viz g16-pipe">
          <ol class="g16-chain" aria-label="Compile pipeline">
            ${PIPE.map((s, i) => `
              ${i ? `<li class="g16-arrow" aria-hidden="true"><span class="g16-tool">${esc(s.tool)}</span><span class="g16-arrow-line"></span></li>` : ""}
              <li class="g16-chain-item">
                <button type="button" class="g16-node" data-i="${i}">
                  <span class="g16-file">${esc(s.file)}</span>
                  <span class="g16-kind">${esc(s.kind)}</span>
                </button>
              </li>`).join("")}
          </ol>
          <div class="g16-detail">
            <div class="gnu-cmdline g16-cmdline"><span class="prompt">$</span> <code data-r="cmd"></code></div>
            <div id="${liveId}" aria-live="polite">
              <h4 class="g16-step-title" data-r="title"></h4>
              <p class="g16-what" data-r="what"></p>
            </div>
            <div class="g16-meta" data-r="meta"></div>
            <pre class="g16-peek" data-r="peek" tabindex="0" aria-label="What the output file looks like"></pre>
          </div>
          <div class="viz-ctrls g16-ctrls">
            <button type="button" class="viz-btn" data-go="-1">← Back</button>
            <button type="button" class="viz-btn primary" data-go="1">Next step →</button>
            <span class="viz-status" data-r="pos"></span>
          </div>
          <p class="g16-tip">Tip: <code>gcc -save-temps -c hello.c</code> keeps <code>hello.i</code> and <code>hello.s</code>, which gcc normally deletes.</p>
        </div>`;
      const q = (s) => host.querySelector(s);
      const nodes = Array.from(host.querySelectorAll(".g16-node"));
      const arrows = Array.from(host.querySelectorAll(".g16-arrow"));
      function paint() {
        const s = PIPE[cur];
        nodes.forEach((b, i) => {
          b.classList.toggle("is-on", i === cur);
          b.classList.toggle("is-done", i < cur);
          if (i === cur) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
          b.setAttribute("aria-label", PIPE[i].file + ", " + PIPE[i].kind + (i < cur ? ", done" : ""));
        });
        arrows.forEach((a, i) => a.classList.toggle("is-done", i < cur));
        q('[data-r="cmd"]').textContent = s.cmd;
        q('[data-r="title"]').textContent = s.title + (s.tool !== "you" ? " — " + s.tool : "");
        q('[data-r="what"]').innerHTML = fmt(s.what);
        q('[data-r="meta"]').textContent = s.file + " · " + s.meta;
        q('[data-r="peek"]').textContent = s.peek;
        q('[data-r="pos"]').textContent = "step " + (cur + 1) + " of " + PIPE.length;
        q('[data-go="-1"]').disabled = cur === 0;
        q('[data-go="1"]').disabled = cur === PIPE.length - 1;
        const d = q(".g16-detail");
        if (!reducedMotion()) { d.classList.remove("g16-flash"); void d.offsetWidth; d.classList.add("g16-flash"); }
      }
      function go(i) { cur = Math.max(0, Math.min(PIPE.length - 1, i)); paint(); }
      host.addEventListener("click", (e) => {
        const n = e.target.closest(".g16-node");
        if (n) { go(+n.dataset.i); return; }
        const b = e.target.closest("[data-go]");
        if (b) go(cur + (+b.dataset.go));
      });
      host.addEventListener("keydown", (e) => {
        const n = e.target.closest && e.target.closest(".g16-node");
        if (!n) return;
        let to = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") to = cur + 1;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = cur - 1;
        else if (e.key === "Home") to = 0;
        else if (e.key === "End") to = PIPE.length - 1;
        if (to === null) return;
        e.preventDefault();
        go(to);
        nodes[cur].focus();
      });
      paint();
    },
  });

  /* ---- shared: the GNU terminal, or a short message if it's missing --- */
  function mountTerm(host, opts) {
    const G = window.GNUSH;
    if (!G || typeof G.mountTerminal !== "function") {
      host.innerHTML = '<div class="viz g16-noterm" role="status">The GNU terminal failed to load, so ' +
        "this practice lab can't run. Reload the page to try again; the commands in the stage above " +
        "work the same in a real terminal.</div>";
      return null;
    }
    try { return G.mountTerminal(host, opts); }
    catch (err) {
      host.innerHTML = '<div class="viz g16-noterm" role="status">The GNU terminal failed to start. ' +
        "Reload the page to try again.</div>";
      if (window.console) console.error(err);
      return null;
    }
  }
  // quest checks never throw: a missing file or command just means "not yet"
  const safe = (fn) => function (result, sh) { try { return !!fn(result || {}, sh); } catch (e) { return false; } };
  const st = (sh, p) => { try { return sh.fs.exists(p) ? sh.fs.stat(p) : null; } catch (e) { return null; } };
  const ran = (result, name, pred) =>
    (result.trace || []).some((t) => t && t.cmd === name && (!pred || pred(t)));

  /* ---- practice files ---- */
  const HELLO_C = '#include <stdio.h>\n#include "util.h"\n\nint main(void)\n{\n    printf("Hello, GNU!\\n");\n' +
                  '    printf("2 + 3 = %d\\n", add(2, 3));\n    return 0;\n}\n';
  const UTIL_C = '#include "util.h"\n\nint add(int a, int b)\n{\n    return a + b;\n}\n';
  const UTIL_H = "#ifndef UTIL_H\n#define UTIL_H\n\nint add(int a, int b);\n\n#endif\n";
  const D16 = "/home/learner/c16/";
  // a file in the practice folder, or wherever the learner is standing
  const path16 = (sh, name) => (st(sh, D16 + name) ? D16 + name : (sh.cwd || "") + "/" + name);
  const find16 = (sh, name) => st(sh, path16(sh, name));
  const data16 = (sh, name) => { try { return find16(sh, name) ? String(sh.fs.read(path16(sh, name)) || "") : ""; } catch (e) { return ""; } };
  // made by gcc (an ELF file), not by touch or echo
  const isElf16 = (sh, name) => data16(sh, name).slice(0, 4) === "\x7fELF";

  /* ---- GNU terminal for stage 4 ---- */
  L.push({
    at: 4,
    title: "Try it in the GNU terminal: compile, inspect, link",
    blurb:
      "A practice folder, `~/c16`, holds `hello.c`, `util.c`, `util.h` and a buggy `warn.c`. Walk the " +
      "compile pipeline one step at a time, then look inside the results with binutils. The compiler " +
      "here is a teaching simulation of GCC: the commands and file names are real, the machine code is not.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-16",
        cwd: "/home/learner/c16",
        intro: "You are in ~/c16, next to hello.c, util.c, util.h and warn.c. Try ls -l and cat hello.c, then follow the quests.",
        files: {
          "/home/learner/c16/hello.c": HELLO_C,
          "/home/learner/c16/util.c": UTIL_C,
          "/home/learner/c16/util.h": UTIL_H,
          "/home/learner/c16/warn.c": "int main(void)\n{\n    int x;\n    return x;\n}\n",
        },
        quests: [
          {
            id: "pre", title: "Preprocess only",
            goal: "Stop gcc after the preprocessor and save the result: `gcc -E hello.c -o hello.i`. Then look at the end of it with `tail hello.i`: your code, after the pasted-in headers.",
            hint: "`-E` stops after preprocessing; `-o` names the output file.",
            solution: "gcc -E hello.c -o hello.i",
            check: safe((r, sh) => {
              return /extern int printf/.test(data16(sh, "hello.i")) && /int main/.test(data16(sh, "hello.i"));
            }),
          },
          {
            id: "asm", title: "Compile to assembly",
            goal: "Stop after the compiler proper: `gcc -S hello.c -o hello.s`, then read it with `cat hello.s`.",
            hint: "`-S` (capital S) writes assembly text instead of an object file.",
            solution: "gcc -S hello.c -o hello.s",
            check: safe((r, sh) => /\bmain:/.test(data16(sh, "hello.s"))),
          },
          {
            id: "obj", title: "Make both object files",
            goal: "Assemble each source file into an object file: `hello.o` and `util.o`.",
            hint: "`gcc -c` compiles without linking. Do it for both files, or give both at once: `gcc -c hello.c util.c`.",
            solution: "gcc -c hello.c util.c",
            check: safe((r, sh) => isElf16(sh, "hello.o") && isElf16(sh, "util.o")),
          },
          {
            id: "link", title: "Link and run",
            goal: "Link the two objects into a program called `hello`, then run it with `./hello`.",
            hint: "`gcc hello.o util.o -o hello`, then `./hello`.",
            solution: "gcc hello.o util.o -o hello && ./hello",
            check: safe((r, sh) => isElf16(sh, "hello") &&
              (r.trace || []).some((t) => t && /(^|\/)hello$/.test(t.cmd || "") && /Hello, GNU!/.test(String(t.stdout || "")))),
          },
          {
            id: "nm", title: "Read the symbol table",
            goal: "List the symbols in `hello.o` with `nm`. Which ones are `U`, undefined?",
            hint: "`nm hello.o`",
            solution: "nm hello.o",
            check: safe((r) => ran(r, "nm", (t) => t.status === 0 && /add/.test(String(t.stdout || "")))),
          },
          {
            id: "ar", title: "Build a static library",
            goal: "Pack `util.o` into a static library `libutil.a` with `ar`, then list its members with `ar t libutil.a`.",
            hint: "`ar rcs libutil.a util.o`",
            solution: "ar rcs libutil.a util.o && ar t libutil.a",
            check: safe((r, sh) => data16(sh, "libutil.a").slice(0, 7) === "!<arch>" && ran(r, "ar", (t) => t.status === 0)),
          },
          {
            id: "wall", title: "Let the compiler warn you",
            goal: "`warn.c` returns a variable that was never set. Compile it with warnings turned on and read what gcc says.",
            hint: "`gcc -Wall -c warn.c`",
            solution: "gcc -Wall -c warn.c",
            check: safe((r) => ran(r, "gcc", (t) => (t.argv || []).indexOf("-Wall") >= 0 &&
              /warning/i.test(String(t.stderr || "") + String(t.stdout || "")))),
          },
        ],
      });
    },
  });

  /* ---- make: what rebuilds? (at 17) ---------------------------------- */
  L.push({
    at: 5,
    title: "make: what rebuilds?",
    blurb:
      "Each box is a file with its modification time. **Touch** a file (as if you saved it in an editor), " +
      "then press **make**: watch make walk the graph, compare timestamps and run only the recipes it " +
      "needs. Turn on `-n` for a dry run that prints the commands without running them.",
    mount(host) {
      // the project: prog <- main.o util.o <- main.c util.c util.h
      const NODES = {
        "prog":   { x: 230, y: 40,  deps: ["main.o", "util.o"], recipe: "gcc -Wall -O2 -o prog main.o util.o" },
        "main.o": { x: 125, y: 145, deps: ["main.c", "util.h"], recipe: "gcc -Wall -O2 -c main.c" },
        "util.o": { x: 335, y: 145, deps: ["util.c", "util.h"], recipe: "gcc -Wall -O2 -c util.c" },
        "main.c": { x: 70,  y: 250, deps: null },
        "util.h": { x: 230, y: 250, deps: null },
        "util.c": { x: 390, y: 250, deps: null },
      };
      const NAMES = Object.keys(NODES);
      const RULE_LINE = { "prog": [4, 5], "main.o": [7, 8], "util.o": [10, 11], "clean": [13, 14] };
      const MAKEFILE = [
        "CC = gcc",
        "CFLAGS = -Wall -O2",
        "",
        "prog: main.o util.o",
        "\t$(CC) $(CFLAGS) -o prog main.o util.o",
        "",
        "main.o: main.c util.h",
        "\t$(CC) $(CFLAGS) -c main.c",
        "",
        "util.o: util.c util.h",
        "\t$(CC) $(CFLAGS) -c util.c",
        "",
        "clean:",
        "\trm -f prog *.o",
        "",
        ".PHONY: clean",
      ];
      const T = (h, m, s) => h * 3600 + m * 60 + s;
      const INITIAL = {
        "util.h": T(8, 40, 5), "main.c": T(8, 41, 10), "util.c": T(8, 41, 40),
        "main.o": T(8, 52, 30), "util.o": T(8, 52, 31), "prog": T(8, 52, 32),
      };
      let mt, clock, dry = false, busy = false, timers = [], touched = null;
      const NW = 118, NH = 50;
      const hms = (t) => [Math.floor(t / 3600) % 24, Math.floor(t / 60) % 60, t % 60]
        .map((v) => String(v).padStart(2, "0")).join(":");
      const svgId = nextId("mk");

      function reset() {
        mt = Object.assign({}, INITIAL);
        clock = T(9, 0, 0);
        touched = null;
      }
      reset();

      // edges: from each prerequisite up to its target
      const EDGES = [];
      NAMES.forEach((t) => (NODES[t].deps || []).forEach((d) => EDGES.push([d, t])));
      const edgeSvg = EDGES.map(([d, t]) => {
        const a = NODES[d], b = NODES[t];
        const x1 = a.x, y1 = a.y - NH / 2, x2 = b.x, y2 = b.y + NH / 2 + 6;
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const hx = x2, hy = y2;
        const p = (r, da) => (hx - r * Math.cos(ang + da)).toFixed(1) + "," + (hy - r * Math.sin(ang + da)).toFixed(1);
        return `<g class="g16-edge" data-e="${esc(d)}>${esc(t)}">
            <line x1="${x1}" y1="${y1}" x2="${(hx - 6 * Math.cos(ang)).toFixed(1)}" y2="${(hy - 6 * Math.sin(ang)).toFixed(1)}"></line>
            <polygon points="${hx},${hy} ${p(9, 0.45)} ${p(9, -0.45)}"></polygon>
          </g>`;
      }).join("");
      const nodeSvg = NAMES.map((n) => {
        const v = NODES[n];
        return `<g class="g16-n ${v.deps ? "is-target" : "is-source"}" data-n="${esc(n)}" transform="translate(${v.x - NW / 2},${v.y - NH / 2})">
            <rect width="${NW}" height="${NH}" rx="8"></rect>
            <text class="g16-n-name" x="${NW / 2}" y="21" text-anchor="middle">${esc(n)}</text>
            <text class="g16-n-time" x="${NW / 2}" y="39" text-anchor="middle"></text>
          </g>`;
      }).join("");

      host.innerHTML = `
        <div class="viz g16-make">
          <div class="g16-make-grid">
            <div class="g16-graph-wrap">
              <svg class="g16-graph" viewBox="0 0 460 285" role="img" aria-labelledby="${svgId}">
                <title id="${svgId}">Dependency graph: prog is built from main.o and util.o; main.o from main.c and util.h; util.o from util.c and util.h.</title>
                ${edgeSvg}${nodeSvg}
              </svg>
              <div class="g16-legend" aria-hidden="true">
                <span><i class="g16-sw g16-sw-stale"></i>out of date</span>
                <span><i class="g16-sw g16-sw-active"></i>checking</span>
                <span><i class="g16-sw g16-sw-built"></i>just built</span>
                <span><i class="g16-sw g16-sw-missing"></i>missing</span>
              </div>
            </div>
            <div class="g16-mf">
              <div class="g16-mf-h"><code>Makefile</code></div>
              <pre class="g16-mf-b" data-r="mf">${MAKEFILE.map((l, i) =>
                `<span class="g16-mf-l" data-l="${i + 1}">${esc(l.replace(/\t/g, "    ")) || " "}</span>`).join("")}</pre>
            </div>
          </div>

          <div class="g16-make-ctrls">
            <div class="g16-group" role="group" aria-label="Edit a file">
              <span class="g16-group-h">edit</span>
              ${["main.c", "util.c", "util.h"].map((f) =>
                `<button type="button" class="viz-btn mono" data-touch="${f}">touch ${f}</button>`).join("")}
            </div>
            <div class="g16-group" role="group" aria-label="Run make">
              <span class="g16-group-h">build</span>
              <button type="button" class="viz-btn mono" data-dry aria-pressed="false">-n dry run</button>
              <button type="button" class="viz-btn primary mono" data-make="">make</button>
              <button type="button" class="viz-btn mono" data-make="clean">make clean</button>
              <button type="button" class="viz-btn" data-reset>reset</button>
            </div>
          </div>

          <div class="gnu-cmdline g16-cmdline"><span class="prompt">$</span> <code data-r="cmd">make</code></div>
          <pre class="g16-out" data-r="out" aria-label="make output"></pre>
          <p class="g16-say" data-r="say" aria-live="polite"></p>
          <table class="g16-files">
            <caption>Files and their modification times</caption>
            <thead><tr><th scope="col">file</th><th scope="col">modified</th><th scope="col">state</th></tr></thead>
            <tbody data-r="files"></tbody>
          </table>
        </div>`;

      const q = (s) => host.querySelector(s);
      const gNode = (n) => host.querySelector(`.g16-n[data-n="${n}"]`);
      const out = q('[data-r="out"]'), say = q('[data-r="say"]');

      function staleSet() {
        // what make would rebuild right now (dry evaluation, no side effects)
        const tmp = Object.assign({}, mt), s = new Set();
        (function walk(t) {
          const v = NODES[t];
          if (!v.deps) return;
          v.deps.forEach(walk);
          if (tmp[t] == null || v.deps.some((d) => s.has(d) || (tmp[d] != null && tmp[d] > tmp[t]))) s.add(t);
        })("prog");
        return s;
      }

      function paintGraph() {
        const stale = staleSet();
        NAMES.forEach((n) => {
          const g = gNode(n);
          g.classList.toggle("is-missing", mt[n] == null);
          g.classList.toggle("is-stale", stale.has(n));
          g.classList.toggle("is-touched", touched === n);
          g.querySelector(".g16-n-time").textContent = mt[n] == null ? "(missing)" : hms(mt[n]);
        });
        EDGES.forEach(([d, t]) => {
          const e = host.querySelector(`.g16-edge[data-e="${d}>${t}"]`);
          e.classList.toggle("is-newer", mt[d] != null && (mt[t] == null || mt[d] > mt[t]));
        });
        q('[data-r="files"]').innerHTML = ["main.c", "util.c", "util.h", "main.o", "util.o", "prog"].map((n) =>
          `<tr class="${stale.has(n) ? "is-stale" : ""}"><th scope="row"><code>${esc(n)}</code></th>` +
          `<td class="num">${mt[n] == null ? "—" : hms(mt[n])}</td>` +
          `<td>${mt[n] == null ? "missing" : NODES[n].deps ? (stale.has(n) ? "out of date" : "up to date") : "source"}</td></tr>`).join("");
      }

      function setBusy(on) {
        busy = on;
        host.querySelector(".g16-make").setAttribute("aria-busy", on ? "true" : "false");
        host.querySelectorAll(".g16-make-ctrls button").forEach((b) => {
          b.classList.toggle("g16-wait", on);
          if (on) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled");
        });
      }
      function clearMarks() {
        host.querySelectorAll(".g16-n").forEach((g) => g.classList.remove("is-active", "is-built"));
        host.querySelectorAll(".g16-mf-l").forEach((l) => l.classList.remove("is-on"));
      }
      function markRule(t) {
        host.querySelectorAll(".g16-mf-l").forEach((l) => l.classList.remove("is-on"));
        (RULE_LINE[t] || []).forEach((ln) => {
          const el = host.querySelector(`.g16-mf-l[data-l="${ln}"]`);
          if (el) el.classList.add("is-on");
        });
      }
      function cmdText(target) { return "make" + (dry ? " -n" : "") + (target ? " " + target : ""); }

      function plan() {
        // GNU make's algorithm: depth first; a target is remade when it is
        // missing or any prerequisite is newer (or was remade in this run).
        const shadow = Object.assign({}, mt);
        const remade = new Set();
        let t = clock;
        const events = [];
        (function walk(name) {
          const v = NODES[name];
          if (!v.deps) return;
          v.deps.forEach(walk);
          events.push({ kind: "check", node: name });
          let why = null;
          if (shadow[name] == null) why = "it does not exist";
          else {
            const redo = v.deps.filter((d) => remade.has(d));
            const newer = v.deps.filter((d) => !remade.has(d) && shadow[d] != null && shadow[d] > shadow[name]);
            const parts = [];
            if (redo.length) parts.push(redo.join(" and ") + (dry ? " would be" : (redo.length > 1 ? " were" : " was")) + " rebuilt");
            if (newer.length) parts.push(newer.join(" and ") + (newer.length > 1 ? " are" : " is") + " newer");
            if (parts.length) why = parts.join(", and ");
          }
          if (why) {
            t += 1;
            shadow[name] = t;
            remade.add(name);
            events.push({ kind: "build", node: name, line: v.recipe, why: why, at: t });
          }
        })("prog");
        return events;
      }

      function finishSay(events, target) {
        const built = events.filter((e) => e.kind === "build");
        if (target === "clean") {
          say.innerHTML = dry
            ? fmt("`make -n clean` only printed the command. The files are still there.")
            : fmt("`clean` is **.PHONY**: it isn't a file, so make always runs its recipe. Every target is now missing, so the next `make` rebuilds all three.");
          return;
        }
        if (!built.length) {
          say.innerHTML = fmt("Every target is newer than all of its prerequisites, so make has **nothing to do**. Touch a source file and try again.");
          return;
        }
        const whys = built.map((e) => "**" + e.node + "**: " + e.why).join("; ");
        say.innerHTML = fmt((dry ? "Dry run: nothing was built and no timestamp changed. Make would rebuild " :
          "Rebuilt " + built.length + " of 3 targets. ") + whys + ".");
      }

      function runMake(target) {
        if (busy) return;
        timers.forEach(clearTimeout); timers = [];
        clearMarks();
        q('[data-r="cmd"]').textContent = cmdText(target);
        out.textContent = "";
        if (target === "clean") {
          markRule("clean");
          out.textContent = "rm -f prog *.o";
          if (!dry) { mt.prog = mt["main.o"] = mt["util.o"] = null; touched = null; }
          paintGraph();
          finishSay([], "clean");
          return;
        }
        const events = plan();
        const lines = [];
        const anyBuild = events.some((e) => e.kind === "build");
        const step = (e) => {
          host.querySelectorAll(".g16-n").forEach((g) => g.classList.remove("is-active"));
          const g = gNode(e.node);
          markRule(e.node);
          if (e.kind === "check") { g.classList.add("is-active"); return; }
          lines.push(e.line);
          out.textContent = lines.join("\n");
          if (!dry) { clock = e.at; mt[e.node] = e.at; }
          g.classList.add(dry ? "is-active" : "is-built");
          paintGraph();
        };
        const end = () => {
          host.querySelectorAll(".g16-n").forEach((g) => g.classList.remove("is-active"));
          host.querySelectorAll(".g16-mf-l").forEach((l) => l.classList.remove("is-on"));
          if (!anyBuild) out.textContent = "make: 'prog' is up to date.";
          if (!dry) touched = null;
          paintGraph();
          finishSay(events, "");
          setBusy(false);
        };
        if (reducedMotion()) { events.forEach(step); end(); return; }
        setBusy(true);
        say.textContent = "make is checking timestamps…";
        events.forEach((e, i) => timers.push(setTimeout(() => step(e), 120 + i * 520)));
        timers.push(setTimeout(end, 120 + events.length * 520 + 80));
      }

      host.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || !host.contains(b)) return;
        if (busy) return;
        if (b.hasAttribute("data-touch")) {
          const f = b.dataset.touch;
          clock += 60;
          mt[f] = clock;
          touched = f;
          clearMarks();
          q('[data-r="cmd"]').textContent = "touch " + f;
          out.textContent = "";
          const ups = NAMES.filter((n) => (NODES[n].deps || []).indexOf(f) >= 0);
          say.innerHTML = fmt("`" + f + "` now has the newest time, " + hms(clock) + ". It is a prerequisite of " +
            ups.map((u) => "`" + u + "`").join(" and ") + ", so " + (ups.length > 1 ? "they are" : "it is") +
            " out of date — and so is `prog`, which is built from " + (ups.length > 1 ? "them" : "it") + ".");
          paintGraph();
        } else if (b.hasAttribute("data-dry")) {
          dry = !dry;
          b.setAttribute("aria-pressed", dry ? "true" : "false");
          b.classList.toggle("on", dry);
          q('[data-r="cmd"]').textContent = cmdText("");
        } else if (b.hasAttribute("data-make")) {
          runMake(b.dataset.make);
        } else if (b.hasAttribute("data-reset")) {
          reset();
          clearMarks();
          out.textContent = "";
          q('[data-r="cmd"]').textContent = cmdText("");
          say.innerHTML = fmt("Back to a fresh build: every target is newer than its prerequisites.");
          paintGraph();
        }
      });

      paintGraph();
      say.innerHTML = fmt("Everything is built and up to date. Touch a file, then press **make**.");
    },
  });

  /* ---- GNU terminal for stage 5 ---- */
  const SRC = "/home/learner/src/";
  const GREET = "/home/learner/greet/";
  const T0 = Date.parse("2026-12-15T00:00:00Z"); // the practice sources are older than this
  const mtime = (sh, p) => { const s = st(sh, p); return s ? s.mtime : null; };
  const lastMake = (r, pred) => ran(r, "make", (t) => t.status === 0 && (!pred || pred(t)));
  const isDry = (t) => (t.argv || []).some((a) => /^-[a-zA-Z]*n[a-zA-Z]*$/.test(a) ||
    a === "--dry-run" || a === "--just-print" || a === "--recon");

  L.push({
    at: 5,
    title: "Try it in the GNU terminal: make and the Autotools",
    blurb:
      "`~/src` holds a two-file C program and its `Makefile`; `~/greet` is the start of an Autotools " +
      "project. Build, touch, dry-run and clean with `make`, then generate a `configure` script and run it. `make`, " +
      "`gcc` and the Autotools here are teaching simulations: the commands and the files they create are real, the compiler output is not.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-17",
        cwd: "/home/learner/src",
        intro: "You are in ~/src, next to a two-file C program and its Makefile. Start with cat Makefile, then follow the quests.",
        files: {
          "/home/learner/greet/configure.ac":
            "AC_INIT([greet], [1.0], [you@example.org])\nAM_INIT_AUTOMAKE([-Wall foreign])\nAC_PROG_CC\n" +
            "AC_CONFIG_FILES([Makefile])\nAC_OUTPUT\n",
          "/home/learner/greet/Makefile.am": "bin_PROGRAMS = greet\ngreet_SOURCES = hello.c util.c util.h\n",
          "/home/learner/greet/hello.c": HELLO_C,
          "/home/learner/greet/util.c": UTIL_C,
          "/home/learner/greet/util.h": UTIL_H,
        },
        quests: [
          {
            id: "build", title: "Build with make",
            goal: "Read the `Makefile`, then run `make` to build the program `hello` from `hello.o` and `util.o`.",
            hint: "Just `make`: it builds the first target in the file.",
            solution: "make",
            check: safe((r, sh) => st(sh, SRC + "hello") && st(sh, SRC + "hello.o") && st(sh, SRC + "util.o")),
          },
          {
            id: "uptodate", title: "Nothing to do",
            goal: "Run `make` a second time and read what it says.",
            hint: "Nothing changed since the last build, so make should report that `hello` is up to date.",
            solution: "make",
            check: safe((r, sh) => st(sh, SRC + "hello") && lastMake(r, (t) => /up to date|Nothing to be done/i.test(String(t.stdout || "") + String(t.stderr || "")))),
          },
          {
            id: "dry", title: "Touch the header, then dry run",
            goal: "Pretend you edited the header with `touch util.h`, then ask make what it would do, without doing it: `make -n`.",
            hint: "`touch util.h` then `make -n`. Both objects list util.h, so expect three commands.",
            solution: "touch util.h && make -n",
            check: safe((r, sh) => {
              const h = mtime(sh, SRC + "util.h"), o = mtime(sh, SRC + "hello.o");
              return h != null && o != null && h > T0 && h > o &&
                lastMake(r, (t) => isDry(t) && /util\.c/.test(String(t.stdout || "")));
            }),
          },
          {
            id: "rebuild", title: "Rebuild for real",
            goal: "Now run `make` for real, so both objects and `hello` are newer than `util.h` again.",
            hint: "`make`",
            solution: "make",
            check: safe((r, sh) => {
              const h = mtime(sh, SRC + "util.h");
              return h != null && h > T0 && ["hello", "hello.o", "util.o"].every((f) => {
                const m = mtime(sh, SRC + f);
                return m != null && m >= h;
              });
            }),
          },
          {
            id: "clean", title: "Clean up",
            goal: "Delete everything the build made, using the Makefile's `clean` target.",
            hint: "`make clean` runs `rm -f hello *.o`.",
            solution: "make clean",
            check: safe((r, sh) => lastMake(r, (t) => (t.argv || []).indexOf("clean") >= 0) &&
              !st(sh, SRC + "hello") && !st(sh, SRC + "hello.o") && !st(sh, SRC + "util.o")),
          },
          {
            id: "vars", title: "Override a variable",
            goal: "Build a debug version by overriding `CFLAGS` on the command line: `make CFLAGS='-O0 -g'`.",
            hint: "A `NAME=value` argument to make beats the value in the Makefile. Watch the gcc lines change.",
            solution: "make CFLAGS='-O0 -g'",
            check: safe((r, sh) => st(sh, SRC + "hello") && lastMake(r, (t) => /-O0 -g/.test(String(t.stdout || "")))),
          },
          {
            id: "autoreconf", title: "Generate a configure script",
            goal: "Go to `~/greet`, read `configure.ac` and `Makefile.am`, then turn them into `configure` and `Makefile.in` with `autoreconf --install`.",
            hint: "`cd ~/greet` then `autoreconf --install`, then `ls`.",
            solution: "cd ~/greet && autoreconf --install && ls",
            check: safe((r, sh) => st(sh, GREET + "configure") && st(sh, GREET + "Makefile.in")),
          },
          {
            id: "ritual", title: "Configure, make, run",
            goal: "In `~/greet`, do what every user of a release tarball does: `./configure && make`, then run the new program with `./greet`.",
            hint: "`./configure` writes the `Makefile` from `Makefile.in`; `make` builds `greet`; `./greet` runs it.",
            solution: "./configure && make && ./greet",
            check: safe((r, sh) => {
              let d = "";
              try { d = st(sh, GREET + "greet") ? String(sh.fs.read(GREET + "greet") || "") : ""; } catch (e) { d = ""; }
              return d.slice(0, 4) === "\x7fELF" && st(sh, GREET + "Makefile") &&
                (r.trace || []).some((t) => t && /(^|\/)greet$/.test(t.cmd || "") && /Hello, GNU!/.test(String(t.stdout || "")));
            }),
          },
        ],
      });
    },
  });
})();
