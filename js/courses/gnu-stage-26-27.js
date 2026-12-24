/* =====================================================================
   Carino Learn — course: GNU system, stages 2 and 15
   26  GNU languages & libraries
   27  Capstone: from tarball to installed
   Plus their inline labs: "the same problem in six GNU languages" (the
   gawk tab runs in the sandbox), "GNU libraries inside everyday
   programs", one GNU-terminal practice lab per stage, and the capstone:
   a guided quest chain from wget to help2man in the GNU terminal.
   Loads after js/courses/gnu.js, js/labs.js and the terminal UI.
   CSS: css/gnu-stage-26-27.css (every class starts with g26-).
   Facts checked on Fedora 45 (Dec 2026): package names, command names,
   outputs and ldd results come from real runs, not from memory.
   ===================================================================== */

(function () {
  "use strict";

  const C = window.COURSES && window.COURSES["gnu-system"];
  if (!C) return;

  /* ---------------------------------------------------------------- 26 */
  const stage26 = {
    n: 14,
    title: "GNU languages & libraries",
    tag: "beyond C and the shell",
    time: "1 day",
    payoff:
      "GNU is not only commands. It includes whole programming languages — Scheme, Common Lisp, " +
      "Forth, Prolog, COBOL, Ada, Smalltalk, APL and the numeric languages Octave and R — and " +
      "the libraries that thousands of other programs are built on: exact big numbers, line " +
      "editing, terminal screens, Unicode, domain names, certificates. You do not need to learn " +
      "them all. The goal of this stage is to recognize each one, know what problem it solves, " +
      "and be able to install it and run a first program on Fedora.",
    concepts: [
      "gawk as a language",
      "Guile: GNU's extension language",
      "CLISP · GCL (Common Lisp)",
      "MIT/GNU Scheme · Kawa",
      "GNU Smalltalk",
      "Gforth",
      "GNU Prolog",
      "GnuCOBOL",
      "GNAT (Ada)",
      "GNU Octave",
      "GNU R",
      "GNU APL",
      "GNU Pascal (history)",
      "GMP · MPFR · MPC",
      "GSL",
      "GLPK",
      "Readline",
      "ncurses",
      "libunistring · libiconv",
      "GDBM",
      "libtasn1 · libidn2",
      "ldd",
    ],
    code:
`sudo dnf install gawk guile30 guile30-devel gforth gprolog gnucobol octave R \\
                 clisp gcl kawa gcc-gnat gmp-devel gsl glpk-utils gdbm idn2

# gawk is a whole language: functions, recursion, arrays
cat > fact.awk <<'EOF'
function fact(n) { return n < 2 ? 1 : n * fact(n - 1) }
BEGIN { for (i = 1; i <= 10; i++) printf "%d! = %d\\n", i, fact(i) }
EOF
gawk -f fact.awk | tail -n 1        # 10! = 3628800
gawk 'BEGIN { print 2^100 + 1 }'    # 1267650600228229401496703205376: the + 1 is lost
gawk -M 'BEGIN { print 2^100 + 1 }' # 1267650600228229401496703205377: -M is exact (GMP and MPFR)

# The same idea in other GNU languages
guile3.0 -c '(define (f n) (if (< n 2) 1 (* n (f (- n 1))))) (display (f 20)) (newline)'
gforth -e ': f dup 2 < if drop 1 else dup 1- recurse * then ; 10 f . cr bye'
octave --no-gui -q --eval 'disp(prod(1:10))'
R -q -e 'factorial(10)'
clisp -q -x '(* 1 2 3 4 5)'
kawa -e '(display (* 6 7))'
gprolog --consult-file fact.pl      # fact.pl and fact.cob are in the lab below
cobc -x fact.cob && ./fact          # GnuCOBOL: COBOL -> C -> gcc -> a program

# Guile as an extension language: Scheme running inside a C program
cat > embed.c <<'EOF'
#include <stdio.h>
#include <libguile.h>

int main(void)
{
    scm_init_guile();
    scm_c_eval_string("(define (greet who) (string-append \\"Hello, \\" who \\"!\\"))");
    SCM s = scm_c_eval_string("(greet \\"GNU\\")");
    printf("%s\\n", scm_to_locale_string(s));
    return 0;
}
EOF
gcc -Wall embed.c $(pkg-config --cflags --libs guile-3.0) -o embed && ./embed

# GMP from C: integers as big as memory allows
cat > fact-gmp.c <<'EOF'
#include <stdio.h>
#include <gmp.h>

int main(void)
{
    mpz_t f;
    mpz_init(f);
    mpz_fac_ui(f, 50);
    gmp_printf("50! = %Zd\\n", f);
    mpz_clear(f);
    return 0;
}
EOF
gcc fact-gmp.c -lgmp -o fact-gmp && ./fact-gmp

# The libraries underneath the programs you already use
ldd /usr/bin/gawk | grep -E 'gmp|mpfr|readline'
ldd "$(gcc -print-prog-name=cc1)" | grep -E 'gmp|mpfr|mpc'
gsl-randist 1 5 gaussian 1.0        # GSL: five random numbers from a normal distribution
idn2 münchen.de                     # libidn2: xn--mnchen-3ya.de
printf 'store ana 555-0101\\nfetch ana\\n' | gdbmtool phones.db   # GDBM: a key-value file`,
    lang: "bash",
    walkthrough: [
      "**`sudo dnf install ...`** installs a dozen GNU languages and library tools in one go. Watch the names: Fedora calls Guile 3 `guile30` (its command is `guile3.0`), GNAT, the Ada compiler, is `gcc-gnat`, and the GLPK solver is in `glpk-utils`. **MIT/GNU Scheme**, **GNU Smalltalk** (`gst`) and **GNU APL** (`apl`) are not in Fedora's repositories: build them from their GNU release tarballs, the way stage 15 builds GNU Hello. (Fedora does have a package called `gst`, but it is an unrelated hardware stress-testing tool, not GNU Smalltalk.)",
      "**`cat > fact.awk <<'EOF'`** writes a two-line program into a file. The quoted `'EOF'` stops the shell from touching the `$` and `\\` signs inside.",
      "**`function fact(n) { ... }`** — gawk has user functions, recursion, associative arrays, `printf` and more. A `BEGIN` block runs before any input is read, so this program needs no input at all: gawk as a general-purpose language, not just a column cutter.",
      "**`gawk -f fact.awk`** runs the program from a file (`-f`). `tail -n 1` keeps the last line: `10! = 3628800`.",
      "**`gawk -M`** switches gawk to arbitrary precision. Normal awk numbers are 64-bit floating point, exact only up to 2^53, about 9 × 10^15. 2^100 itself happens to fit (it is a power of two), but 2^100 + 1 does not, so plain gawk silently drops the 1. With `-M` gawk uses the **GMP** and **MPFR** libraries and gets all 31 digits right. It is slower, so turn it on only when you need it.",
      "**`guile3.0 -c '...'`** — **GNU Guile** is GNU's Scheme, the official extension language of the GNU project. Code is nested lists: `(* n (f (- n 1)))` means n × f(n − 1). Integers grow without limit, so `(f 20)` prints `2432902008176640000` exactly.",
      "**`gforth -e '...'`** — **Gforth** is GNU's Forth. Words take their inputs from a stack and leave results on it: `: f ... ;` defines a new word `f`, `dup` copies the top of the stack, `recurse` calls `f` again, and `.` prints the top number. `bye` leaves Forth.",
      "**`octave --eval 'disp(prod(1:10))'`** — **GNU Octave** is a numerical language that is mostly compatible with MATLAB. `1:10` is a vector of the numbers 1 to 10 and `prod` multiplies them, no loop needed. `--no-gui -q` keeps it in the terminal without the banner.",
      "**`R -q -e 'factorial(10)'`** — **GNU R** is the statistics language; it is a GNU package. It prints `[1] 3628800`: R treats even one number as a vector, and `[1]` is the index of the first element shown.",
      "**`clisp -q -x '(* 1 2 3 4 5)'`** — **GNU CLISP** is a Common Lisp; `-x` evaluates an expression and prints `120`. **GCL**, GNU Common Lisp, is another Common Lisp that compiles Lisp to C. **Kawa** is a Scheme that compiles to Java bytecode and runs on the Java Virtual Machine (JVM): `kawa -e` prints `42`.",
      "**`gprolog --consult-file fact.pl`** — **GNU Prolog** is a logic language: you state facts and rules and Prolog searches for answers. It also compiles programs to native executables with `gplc` (which needs gcc) and has a constraint solver over integers.",
      "**`cobc -x fact.cob && ./fact`** — **GnuCOBOL** translates COBOL into C and hands it to gcc, so `-x` gives you an ordinary executable. COBOL still runs payroll, banking and government systems; `cobc` lets you build and test such code on GNU/Linux.",
      "**`cat > embed.c ...`** — this is what an *extension language* means: a C program starts Guile with `scm_init_guile()`, defines a Scheme function at run time and calls it. GnuCash runs its reports in Guile this way, GNU Guix is written in Guile, and GDB and GNU Make can be built with Guile support (Fedora builds both without it).",
      "**`gcc ... $(pkg-config --cflags --libs guile-3.0)`** — `pkg-config` prints the `-I` and `-l` flags the Guile library needs (from the `guile30-devel` package), so you don't have to know where it is installed. `./embed` prints `Hello, GNU!`.",
      "**`fact-gmp.c`** uses **GMP**, the GNU Multiple Precision Arithmetic Library: `mpz_t` is an integer of any size, `mpz_fac_ui` computes a factorial, and `gmp_printf`'s `%Zd` prints it. `-lgmp` links the library (headers from `gmp-devel`). 50! has 65 digits, far beyond what a C `long` can hold.",
      "**`ldd /usr/bin/gawk`** lists the shared libraries a program loads. On Fedora gawk loads `libgmp`, `libmpfr` (for `-M`) and `libreadline` (for its debugger's command line).",
      "**`ldd \"$(gcc -print-prog-name=cc1)\"`** — `cc1` is GCC's compiler proper (stage 4). It needs GMP, **MPFR** (floating point with correct rounding) and **MPC** (complex numbers on top of MPFR) to calculate constant expressions at compile time exactly. You cannot build GCC without these three.",
      "**`gsl-randist 1 5 gaussian 1.0`** — the **GNU Scientific Library** (GSL) is over a thousand C functions for numerical work: random numbers, statistics, linear algebra, integration, special functions. The package ships two small demo tools; this one prints five random numbers (seed 1) from a normal distribution with standard deviation 1.0.",
      "**`idn2 münchen.de`** — **libidn2** converts internationalized domain names to the ASCII form the Domain Name System (DNS) can look up: `xn--mnchen-3ya.de`. `wget`, GnuTLS and GDB load it. (It needs a UTF-8 locale, the default on Fedora.)",
      "**`gdbmtool phones.db`** — **GDBM**, the GNU database manager, stores keys and values in one file. `store` adds a pair and `fetch` prints `555-0101`. man-db keeps its index of manual pages in GDBM files.",
    ],
    exercise:
      "Make gawk your first non-shell scripting language:\n" +
      "  1. Write `wordfreq.awk` whose first line is `#!/usr/bin/gawk -f`, which counts how often each word appears (`count[tolower($i)]++` for every field) and prints `count word` pairs in its `END` block.\n" +
      "  2. `chmod +x wordfreq.awk` and run it on a long text file, for example `./wordfreq.awk /usr/share/licenses/gawk/COPYING | sort -rn | head`.\n" +
      "  3. Write the same program in one more GNU language from this stage (Guile, Octave or R are the easiest) and check that both give the same top ten.\n" +
      "  4. Run `ldd` on three programs you use every day and name every GNU library you find.",
    drills: [
      "Run `gawk 'BEGIN { print 2^53 + 1 }'` and then `gawk -M 'BEGIN { print 2^53 + 1 }'`. Explain why the first answer is wrong.",
      "In Guile, run `guile3.0 -c '(display (expt 2 200)) (newline)'` and count the digits with `| tr -d '\\n' | wc -c`.",
      "Start `gforth` and type `2 3 + 4 * .` then `bye`. Write the same calculation the usual way, with parentheses.",
      "Save this as `plan.mod` and solve it with `glpsol --math plan.mod` (GLPK, the GNU Linear Programming Kit): `var x >= 0; var y >= 0; maximize profit: 3*x + 2*y; s.t. wood: x + y <= 4; s.t. labor: x + 3*y <= 6; s.t. saws: x <= 3; solve; printf \"x = %g, y = %g\\n\", x, y; end;` — it should print `x = 3, y = 1`.",
      "Convert text between character sets: `echo 'café' | iconv -f UTF-8 -t ISO-8859-1 | od -c`. On GNU/Linux `iconv` comes from the GNU C Library; **GNU libiconv** provides the same function on systems whose C library lacks it.",
      "Run `ldd /usr/bin/bash | grep tinfo`. That is the terminfo part of **ncurses**, which also gives you `tput cols`, `tput colors` and `clear`. Try them.",
      "Put `set editing-mode vi` in `~/.inputrc`, open a new terminal and press Esc on the command line. Every program that uses **GNU Readline** (bash, gdb, bc, gpg's prompts) now has vi keys. Remove the line to go back.",
    ],
    note:
      "Fedora installs Guile 3 as `guile3.0`, with no plain `guile` command, so a script that starts " +
      "with `#!/usr/bin/guile` fails with \"bad interpreter\". Use `#!/usr/bin/env guile3.0`, or " +
      "check `rpm -ql guile30 | grep bin/` for the real name. The same trap exists for other " +
      "versioned languages. A piece of history: **GNU Pascal** (`gpc`) was a Pascal front end for " +
      "GCC; it is no longer developed and GCC does not include it. For Pascal today people use Free " +
      "Pascal, which is free software but not a GNU package. And when a language says it is " +
      "\"GNU\" but its package is missing, the GNU project page (gnu.org/software/NAME) links the " +
      "release tarballs: the next stage shows you how to verify, build and install one safely.",
  };

  /* ---------------------------------------------------------------- 27 */
  const stage27 = {
    n: 15,
    title: "Capstone: from tarball to installed",
    tag: "capstone",
    time: "2–3 hrs",
    payoff:
      "Every GNU package is released the same way: a `.tar.gz` file, a signature next to it, " +
      "and inside, a `configure` script and a Makefile. Learn the routine once with GNU Hello, " +
      "the package that exists to show it, and you can build any GNU program from source: " +
      "download it, prove it is genuine, build it, test it, install it where it can't damage " +
      "your system, change it with a patch, and write its manual page. This stage ties " +
      "together `wget`, `gpg`, `tar`, the Autotools, `make`, GNU Stow, `diff`, `patch` and " +
      "`help2man` from earlier stages.",
    concepts: [
      "wget",
      "gnu-keyring.gpg",
      "gpg --verify",
      "tar -tzf · tar -xzf",
      "./configure --prefix",
      "make · make check · make install",
      "GNU Stow",
      "~/.local/bin in PATH",
      "diff -u",
      "patch -p0 --dry-run",
      "help2man",
      "man -l",
      "stow -D",
    ],
    code:
`sudo dnf install wget2-wget gnupg2 gcc make stow help2man diffutils patch
cd ~

# 1. Download the release, its signature and the GNU keyring
wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz
wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz.sig
wget https://ftp.gnu.org/gnu/gnu-keyring.gpg

# 2. Verify: is this exactly the file the maintainer signed?
gpg --import gnu-keyring.gpg
gpg --verify hello-2.12.3.tar.gz.sig hello-2.12.3.tar.gz   # look for "Good signature"

# 3. Look inside before you unpack, then unpack
tar -tzf hello-2.12.3.tar.gz | head -n 3   # everything inside one folder? good
tar -xzf hello-2.12.3.tar.gz
cd hello-2.12.3

# 4. Configure for a private prefix, build, test
./configure --prefix="$HOME/.local/stow/hello-2.12.3"
make
make check                                 # 7 tests: 6 PASS, 1 SKIP, 0 FAIL
./hello                                    # Hello, world!

# 5. Install into its own folder, then let Stow link it into ~/.local
make install
cd ~/.local/stow
stow hello-2.12.3
hello                                      # Fedora's ~/.bashrc puts ~/.local/bin in PATH
type hello                                 # hello is /home/you/.local/bin/hello

# 6. Change the greeting and keep the change as a patch
cd ~/hello-2.12.3
cp src/hello.c src/hello.c.orig
sed -i 's/Hello, world!/Hello, GNU!/' src/hello.c
diff -u src/hello.c.orig src/hello.c > ~/greeting.patch
mv src/hello.c.orig src/hello.c            # back to the original...
patch -p0 --dry-run < ~/greeting.patch     # ...check the patch applies...
patch -p0 < ~/greeting.patch               # ...and apply it for real
make && make install
hello                                      # Hello, GNU!

# 7. Write a man page from --help and --version
help2man -N -n 'print a friendly greeting' -o ~/hello.1 ./hello
man -l ~/hello.1`,
    lang: "bash",
    walkthrough: [
      "**`sudo dnf install ...`** — the tools for this stage. On Fedora the `wget` command comes from the `wget2-wget` package (GNU Wget2); the options used here work the same in both.",
      "**`wget .../hello-2.12.3.tar.gz`** downloads the release. Every GNU package lives at `https://ftp.gnu.org/gnu/NAME/` (or a nearby mirror through `https://ftpmirror.gnu.org/NAME/`). Open the folder in a browser to see every version ever released.",
      "**`wget ....tar.gz.sig`** downloads the *detached signature*: a small file made by the maintainer's private key over the exact bytes of the tarball.",
      "**`wget .../gnu-keyring.gpg`** downloads the public keys of all GNU maintainers. Fetch it from the GNU server over HTTPS, not from a mirror.",
      "**`gpg --import gnu-keyring.gpg`** adds those public keys to your keyring (stage 10). It reports how many keys were imported.",
      "**`gpg --verify SIG FILE`** checks the signature against the tarball. `Good signature from \"...\"` and exit status 0 mean the file is exactly what that maintainer signed. The warning that the key \"is not certified with a trusted signature\" only means you have not personally marked that key as trusted; it does not mean the check failed. `BAD signature` means stop: do not build it.",
      "**`tar -tzf ... | head -n 3`** lists the archive without extracting (`-t`). A well-made tarball puts everything inside one folder, `hello-2.12.3/`, so unpacking can't scatter files into your home directory.",
      "**`tar -xzf`** extracts (`-x`) a gzip-compressed (`-z`) file (`-f`). `cd hello-2.12.3` and look around: `README`, `INSTALL`, `NEWS`, the `configure` script and the `src/` folder.",
      "**`./configure --prefix=\"$HOME/.local/stow/hello-2.12.3\"`** checks your system (compiler, headers, functions) and writes the Makefiles. `--prefix` decides where `make install` will put files. The default is `/usr/local`, which needs root; a folder in your home does not, and one folder per package is what Stow wants.",
      "**`make`** compiles everything; the program `hello` appears in the build folder.",
      "**`make check`** runs the package's own test suite before you install. GNU Hello 2.12.3 reports 7 tests: 6 pass, 1 is skipped, 0 fail. Never install a program whose tests fail without finding out why.",
      "**`./hello`** runs the freshly built program from the build folder: `Hello, world!`.",
      "**`make install`** copies the program to `PREFIX/bin`, the manual to `PREFIX/share/man`, the Info manual to `PREFIX/share/info` and the translations to `PREFIX/share/locale`, all inside `~/.local/stow/hello-2.12.3`.",
      "**`cd ~/.local/stow && stow hello-2.12.3`** — **GNU Stow** makes symbolic links in the parent folder, `~/.local`, pointing into the package folder. If `~/.local/bin` did not exist yet, Stow links the whole folder (`~/.local/bin -> stow/hello-2.12.3/bin`); as soon as a second package needs it, Stow turns it into a real folder of links. `stow -D hello-2.12.3` removes every link again: a clean uninstall.",
      "**`hello`** — Fedora's default `~/.bashrc` adds `~/.local/bin` to `PATH`, so the command is found. If yours does not, add `export PATH=\"$HOME/.local/bin:$PATH\"` to `~/.bashrc`. **`type hello`** shows which file runs.",
      "**`cp src/hello.c src/hello.c.orig`** keeps a pristine copy to compare against. The greeting is on line 148 of `src/hello.c`: `greeting_msg = _(\"Hello, world!\");` (`_()` marks the text for translation with gettext).",
      "**`sed -i 's/Hello, world!/Hello, GNU!/' src/hello.c`** makes the change in place (GNU text tools, stage 8).",
      "**`diff -u src/hello.c.orig src/hello.c > ~/greeting.patch`** saves the change in unified format: a `---`/`+++` header with both file names, then a hunk `@@ -145,7 +145,7 @@` with three lines of context around one `-` line and one `+` line. `diff` exits with status 1 because the files differ; that is not an error.",
      "**`mv src/hello.c.orig src/hello.c`** puts the original back, so you can watch `patch` redo the change. That is exactly what someone else does with a patch you send them.",
      "**`patch -p0 --dry-run < ~/greeting.patch`** checks that the patch applies cleanly without changing anything: `checking file src/hello.c`. `-p0` uses the file names in the patch as they are (strip zero leading folders); patches made between two whole source trees usually need `-p1`.",
      "**`patch -p0 < ~/greeting.patch`** applies it for real: `patching file src/hello.c`.",
      "**`make && make install`** rebuilds only what changed and reinstalls it into the same folder, so the links Stow made already point at the new program. `hello` now prints `Hello, GNU!`.",
      "**`help2man -N -n '...' -o ~/hello.1 ./hello`** runs the program with `--help` and `--version` and turns the output into a manual page in the `man` format. `-n` sets the one-line description in the NAME section; `-N` leaves out the \"see the Texinfo manual\" paragraph. GNU Hello's own `hello.1` is made this way, with extra sections from `man/hello.x` (`help2man -i FILE` includes such a file).",
      "**`man -l ~/hello.1`** (`-l`: a local file, not a name to look up) shows the page you just wrote. Copy it to `~/.local/stow/hello-2.12.3/share/man/man1/` to install it with the package.",
    ],
    exercise:
      "Build a second GNU package the same way, from scratch, without looking at the code above:\n" +
      "  1. Pick a small one, such as GNU `units`, `which` or `sed`, and find its newest release in its folder on `https://ftp.gnu.org/gnu/`.\n" +
      "  2. Download the tarball and its `.sig`, and verify it. Show the `Good signature` line.\n" +
      "  3. Configure it with `--prefix=$HOME/.local/stow/NAME-VERSION`, then `make`, `make check` and `make install`.\n" +
      "  4. `stow` it, run it, and use `type` to prove the new copy is the one that runs.\n" +
      "  5. Uninstall GNU Hello with `stow -D hello-2.12.3` (run inside `~/.local/stow`) and show that `type hello` no longer finds it.",
    drills: [
      "Change one byte of a copy of the tarball (`cp hello-2.12.3.tar.gz bad.tar.gz && printf 'x' | dd of=bad.tar.gz bs=1 seek=1000 conv=notrunc`) and verify `bad.tar.gz` against the same `.sig`. Read the error and the exit status.",
      "Run `./configure --help | less` inside the source folder and find `--prefix`, `--bindir` and `--disable-nls`.",
      "After the patch, run `make check` again. `tests/hello-1` now fails: it expects `Hello, world!`. Open `tests/hello-1` and explain what it checks.",
      "Run `hello --greeting='Hi there'` and `hello --traditional`. Then compare with `hello --help` and with the man page you made.",
      "In `~/.local/stow`, unstow GNU Hello with `stow -D hello-2.12.3`, then run `stow -n -v hello-2.12.3` (`-n`: show what would happen, change nothing) and read its plan: one `LINK:` line per link. Run `stow hello-2.12.3` again to put the links back.",
      "Look at `~/greeting.patch` with `cat -A` and find the tab between the file name and the date on the `---` line.",
    ],
    note:
      "Install into a prefix you own, never straight into `/usr`. Files that `make install` drops " +
      "into `/usr` or `/usr/local` are unknown to `dnf`, can overwrite packaged files, and are hard " +
      "to remove: GNU packages offer `make uninstall`, but only while you still have the exact " +
      "configured source tree. One folder per package plus Stow makes uninstalling a single `stow -D`. " +
      "Second gotcha: after you change the greeting, `make check` reports `FAIL: tests/hello-1`, " +
      "because that test compares the output with `Hello, world!`. The tests did their job: they " +
      "noticed a change in behavior. A real patch would update the test in the same patch.",
  };

  C.stages.push(stage26, stage27);

  /* ====================================================================
     Labs
     ==================================================================== */
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS["gnu-system"] = LABS["gnu-system"] || []);

  const H = "/home/learner";
  const esc = (s) =>
    String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const fmt = (s) => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  const reducedMotion = () => {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
    catch (e) { return false; }
  };
  let uid = 0;
  const nextId = (p) => "g26-" + p + "-" + (++uid);
  function flash(el) {
    if (!el || reducedMotion()) return;
    el.classList.remove("g26-flash");
    void el.offsetWidth;
    el.classList.add("g26-flash");
  }

  /* ---- shared: the GNU terminal, or a short message if it's missing --- */
  function mountTerm(host, opts) {
    const G = window.GNUSH;
    if (!G || typeof G.mountTerminal !== "function") {
      host.innerHTML = '<div class="viz g26-noterm" role="status">The GNU terminal failed to load, so ' +
        "this practice lab can't run. Reload the page to try again; the commands in the stage above " +
        "work the same in a real terminal.</div>";
      return null;
    }
    try { return G.mountTerminal(host, opts); }
    catch (err) {
      host.innerHTML = '<div class="viz g26-noterm" role="status">The GNU terminal failed to start. ' +
        "Reload the page to try again.</div>";
      if (window.console) console.error(err);
      return null;
    }
  }
  // quest checks never throw: a missing file or command just means "not yet"
  const safe = (fn) => function (result, sh) { try { return !!fn(result || {}, sh); } catch (e) { return false; } };
  const st = (sh, p) => { try { return sh.fs.exists(p) ? sh.fs.stat(p) : null; } catch (e) { return null; } };
  const lst = (sh, p) => { try { return sh.fs.lstat(p); } catch (e) { return null; } };
  const rd = (sh, p) => { try { return String(sh.fs.read(p)); } catch (e) { return ""; } };
  const ls = (sh, d) => { try { return sh.fs.readdir(d) || []; } catch (e) { return []; } };
  const traceOf = (result) => (Array.isArray(result.trace) ? result.trace : []).filter(Boolean);
  const base = (cmd) => String(cmd || "").split("/").pop();
  const ran = (result, names, pred) => {
    const set = [].concat(names);
    return traceOf(result).some((t) => set.indexOf(base(t.cmd)) >= 0 && (!pred || pred(t)));
  };
  const argvOf = (t) => (Array.isArray(t.argv) ? t.argv.map(String) : []);
  const both = (t) => String(t.stdout || "") + String(t.stderr || "");
  const getVar = (sh, n) => {
    try { if (typeof sh.getVar === "function") { const v = sh.getVar(n); if (v != null) return String(v); } } catch (e) { /* fall through */ }
    try { return sh.env && sh.env[n] != null ? String(sh.env[n]) : ""; } catch (e) { return ""; }
  };
  const cwdOf = (sh) => { try { return sh.fs.cwd || sh.cwd || H; } catch (e) { return H; } };

  /* ====================================================================
     Stage 14 lab 1: the same problem in six GNU languages
     ==================================================================== */
  const FACT_AWK =
    "function fact(n) { return n < 2 ? 1 : n * fact(n - 1) }\n" +
    "BEGIN { for (i = 1; i <= 10; i++) printf \"%d! = %d\\n\", i, fact(i) }\n";
  const FACT_OUT = [1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800]
    .map((f, i) => (i + 1) + "! = " + f).join("\n") + "\n";

  const SIX = [
    {
      id: "gawk", name: "gawk", file: "fact.awk", family: "pattern → action",
      run: "gawk -f fact.awk", pkg: "gawk",
      code: FACT_AWK,
      idea:
        "A program is a list of **pattern { action }** rules that gawk applies to every input line. " +
        "`BEGIN` runs before any input, so this program reads nothing: it is gawk as an ordinary " +
        "language, with functions, recursion and `printf`. Numbers are 64-bit floating point; " +
        "`gawk -M` makes them exact (GMP and MPFR).",
      live: true,
    },
    {
      id: "guile", name: "Guile", file: "fact.scm", family: "Scheme (a Lisp)",
      run: "guile3.0 fact.scm", pkg: "guile30",
      code:
        "(define (fact n)\n" +
        "  (if (< n 2) 1 (* n (fact (- n 1)))))\n\n" +
        "(do ((i 1 (+ i 1))) ((> i 10))\n" +
        "  (simple-format #t \"~A! = ~A\\n\" i (fact i)))\n",
      idea:
        "Code is data: every expression is a list in parentheses with the operator first, " +
        "`(* n (fact (- n 1)))`. Integers never overflow. Guile is built to be **embedded**: a C " +
        "program can start it and let users extend the program in Scheme. The first run prints " +
        "a note while Guile compiles the file to bytecode; later runs are quiet.",
    },
    {
      id: "gforth", name: "Gforth", file: "fact.fs", family: "stack",
      run: "gforth fact.fs", pkg: "gforth",
      code:
        ": fact ( n -- n! )  dup 2 < if drop 1 else dup 1- recurse * then ;\n" +
        ": show ( -- )  11 1 do  i 0 .r .\" ! = \"  i fact 0 .r cr  loop ;\n" +
        "show bye\n",
      idea:
        "No variables, no parentheses: words take their inputs from a **stack** and leave their " +
        "results on it. `: fact ... ;` defines a new word; the comment `( n -- n! )` documents " +
        "what it takes and leaves. `dup` copies the top item, `recurse` calls the word being " +
        "defined, `0 .r` prints a number without padding.",
    },
    {
      id: "prolog", name: "GNU Prolog", file: "fact.pl", family: "logic",
      run: "gprolog --consult-file fact.pl", pkg: "gprolog",
      note: "Shown without the lines GNU Prolog prints first: its banner and two lines about compiling `fact.pl` to byte code.",
      code:
        "fact(0, 1).\n" +
        "fact(N, F) :- N > 0, M is N - 1, fact(M, G), F is N * G.\n\n" +
        "show :- between(1, 10, N), fact(N, F), format(\"~d! = ~d~n\", [N, F]), fail.\n" +
        "show.\n\n" +
        ":- initialization((show, halt)).\n",
      idea:
        "You don't write steps; you state **facts and rules**: the factorial of 0 is 1, and " +
        "F is the factorial of N if F = N × the factorial of N − 1. Prolog finds answers by " +
        "searching. `fail` makes it backtrack and try the next N from `between/3`, which is how " +
        "this program loops.",
    },
    {
      id: "cobol", name: "GnuCOBOL", file: "fact.cob", family: "business records",
      run: "cobc -x fact.cob && ./fact", pkg: "gnucobol",
      code:
        "       IDENTIFICATION DIVISION.\n" +
        "       PROGRAM-ID. FACT.\n" +
        "       DATA DIVISION.\n" +
        "       WORKING-STORAGE SECTION.\n" +
        "       01 N        PIC 99.\n" +
        "       01 F        PIC 9(18) VALUE 1.\n" +
        "       01 N-OUT    PIC Z9.\n" +
        "       01 F-OUT    PIC Z(17)9.\n" +
        "       PROCEDURE DIVISION.\n" +
        "           PERFORM VARYING N FROM 1 BY 1 UNTIL N > 10\n" +
        "               MULTIPLY N BY F\n" +
        "               MOVE N TO N-OUT\n" +
        "               MOVE F TO F-OUT\n" +
        "               DISPLAY FUNCTION TRIM(N-OUT) \"! = \" FUNCTION TRIM(F-OUT)\n" +
        "           END-PERFORM\n" +
        "           STOP RUN.\n",
      idea:
        "Written to read like English and to handle **business records**: every variable is " +
        "declared with a picture (`PIC 9(18)` = an 18-digit decimal number, `Z` = a digit shown " +
        "as a space when it is a leading zero). Fixed format: code starts in column 8. `cobc` " +
        "translates COBOL to C and calls gcc.",
    },
    {
      id: "octave", name: "GNU Octave", file: "fact.m", family: "arrays",
      run: "octave --no-gui -q fact.m", pkg: "octave",
      code:
        "n = 1:10;\n" +
        "f = cumprod(n);\n" +
        "printf(\"%d! = %d\\n\", [n; f]);\n",
      idea:
        "Everything is a **matrix**, so loops are rare. `1:10` is a row of ten numbers, " +
        "`cumprod` gives the running product (1, 2, 6, 24, ...), and `[n; f]` stacks the two rows. " +
        "`printf` reuses its format for every column. The language is mostly compatible with " +
        "MATLAB.",
    },
  ];

  function runGawk(program) {
    const G = window.GNUSH;
    if (!G || typeof G.createShell !== "function") return null;
    const sh = G.createShell({ files: { [H + "/fact.awk"]: program }, cwd: H });
    return sh.run("gawk -f fact.awk");
  }

  L.push({
    at: 14,
    title: "One problem, six GNU languages",
    blurb:
      "Factorials from 1 to 10, written in gawk, Guile, Gforth, GNU Prolog, GnuCOBOL and GNU Octave. " +
      "Each tab shows the program, how to run it on Fedora and the idea behind the language. " +
      "The gawk tab is live: edit the program and run it in the sandbox.",
    mount(host) {
      const tabsId = nextId("tabs");
      let cur = 0;
      host.innerHTML = `
        <div class="viz g26-six">
          <div class="g26-tabs" role="tablist" aria-label="Languages" id="${tabsId}">
            ${SIX.map((l, i) => `
              <button type="button" role="tab" class="g26-tab" id="${tabsId}-t${i}" data-i="${i}"
                aria-controls="${tabsId}-p" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">
                <span class="g26-tab-name">${esc(l.name)}</span>
                <span class="g26-tab-fam">${esc(l.family)}</span>
              </button>`).join("")}
          </div>
          <div class="g26-panel" role="tabpanel" id="${tabsId}-p" tabindex="0" aria-labelledby="${tabsId}-t0">
            <div class="g26-panel-grid">
              <div class="g26-src">
                <div class="g26-src-top">
                  <span class="g26-file" data-r="file"></span>
                  <span class="g26-live-tag" data-r="livetag" hidden>live in the sandbox</span>
                </div>
                <pre class="g26-code" data-r="code" tabindex="0"></pre>
                <label class="g26-edit-l" data-r="editwrap" hidden>
                  <span class="g26-sr">The gawk program (editable)</span>
                  <textarea class="g26-edit" data-r="edit" rows="5" spellcheck="false" autocomplete="off"
                    autocapitalize="off" aria-describedby="${tabsId}-kbd"></textarea>
                </label>
                <div class="gnu-cmdline g26-cmd"><span class="prompt">$</span> <code data-r="run"></code></div>
                <div class="viz-ctrls g26-ctrls" data-r="ctrls" hidden>
                  <button type="button" class="viz-btn primary" data-act="run">Run with gawk</button>
                  <button type="button" class="viz-btn" data-act="reset">Reset program</button>
                  <span class="g26-kbd" id="${tabsId}-kbd">Ctrl+Enter runs it too</span>
                </div>
              </div>
              <div class="g26-side">
                <h4 class="g26-h">The idea</h4>
                <p class="g26-idea" data-r="idea"></p>
                <p class="g26-pkg">Fedora package: <code data-r="pkg"></code></p>
                <h4 class="g26-h" data-r="outh">Output</h4>
                <pre class="g26-out" data-r="out" tabindex="0" aria-live="polite"></pre>
                <p class="g26-status" data-r="status" role="status"></p>
              </div>
            </div>
          </div>
        </div>`;
      const q = (s) => host.querySelector(s);
      const tabs = Array.from(host.querySelectorAll(".g26-tab"));
      const panel = q(".g26-panel");
      const edit = q('[data-r="edit"]');
      const out = q('[data-r="out"]');
      const status = q('[data-r="status"]');
      let program = FACT_AWK;
      edit.value = program;

      function show(i) {
        cur = i;
        const l = SIX[i];
        tabs.forEach((t, k) => {
          t.setAttribute("aria-selected", String(k === i));
          t.tabIndex = k === i ? 0 : -1;
          t.classList.toggle("g26-on", k === i);
        });
        panel.setAttribute("aria-labelledby", tabs[i].id);
        q('[data-r="file"]').textContent = l.file;
        q('[data-r="run"]').textContent = l.run;
        q('[data-r="idea"]').innerHTML = fmt(l.idea);
        q('[data-r="pkg"]').textContent = l.pkg;
        q('[data-r="livetag"]').hidden = !l.live;
        q('[data-r="code"]').hidden = !!l.live;
        q('[data-r="code"]').textContent = l.code;
        q('[data-r="editwrap"]').hidden = !l.live;
        q('[data-r="ctrls"]').hidden = !l.live;
        if (l.live) {
          q('[data-r="outh"]').textContent = "Output (from the sandbox)";
          runLive(false);
        } else {
          q('[data-r="outh"]').textContent = "Output (on Fedora)";
          out.textContent = FACT_OUT;
          out.classList.remove("g26-err");
          status.innerHTML = fmt("Same ten lines as every other tab." + (l.note ? " " + l.note : ""));
        }
        flash(panel);
      }

      function runLive(announce) {
        program = edit.value;
        let r = null;
        try { r = runGawk(program); } catch (e) { r = null; }
        out.classList.remove("g26-err");
        if (!r) {
          out.textContent = FACT_OUT;
          status.textContent = "The sandbox did not load, so this is the output real gawk prints.";
          return;
        }
        const text = String(r.stdout || "") + (r.stderr ? String(r.stderr) : "");
        out.textContent = text || "(no output)";
        if (r.stderr) out.classList.add("g26-err");
        const same = String(r.stdout || "") === FACT_OUT;
        status.textContent = "gawk exited with status " + r.status +
          (r.status === 0 ? (same ? ". Same output as the other five languages." : ". Your version prints something different from the other tabs.") : ".");
        if (announce) flash(out);
      }

      host.addEventListener("click", (e) => {
        const t = e.target.closest(".g26-tab");
        if (t) { show(+t.dataset.i); return; }
        const b = e.target.closest("[data-act]");
        if (!b) return;
        if (b.dataset.act === "run") runLive(true);
        else if (b.dataset.act === "reset") { edit.value = FACT_AWK; runLive(true); }
      });
      host.addEventListener("keydown", (e) => {
        if (e.target === edit && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          runLive(true);
          return;
        }
        const t = e.target.closest && e.target.closest(".g26-tab");
        if (!t) return;
        let to = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") to = (cur + 1) % SIX.length;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = (cur - 1 + SIX.length) % SIX.length;
        else if (e.key === "Home") to = 0;
        else if (e.key === "End") to = SIX.length - 1;
        if (to === null) return;
        e.preventDefault();
        show(to);
        tabs[to].focus();
      });
      show(0);
    },
  });

  /* ====================================================================
     Stage 14 lab 2: GNU libraries inside everyday programs (ldd, Fedora 45)
     ==================================================================== */
  const LIBS = [
    { id: "gmp", name: "GMP", so: "libgmp",
      what: "The GNU Multiple Precision Arithmetic Library: integers, fractions and floating-point numbers of any size. GCC cannot be built without it; `gawk -M` and Guile's big integers use it." },
    { id: "mpfr", name: "MPFR", so: "libmpfr",
      what: "Floating-point numbers with the precision you choose and correct rounding, built on GMP. GCC uses it to calculate constant expressions such as `sin(0.5)` at compile time." },
    { id: "mpc", name: "MPC", so: "libmpc",
      what: "Complex numbers with correct rounding, built on MPFR. GCC uses it for complex-number constants." },
    { id: "readline", name: "Readline", so: "libreadline",
      what: "Line editing and history for interactive programs: arrow keys, Ctrl-R search, settings in `~/.inputrc`. Bash uses Readline too, but builds in its own copy, so `ldd` does not list it for bash." },
    { id: "ncurses", name: "ncurses", so: "libtinfo / libncursesw",
      what: "Terminal handling: cursor movement, colors and full-screen text interfaces. `libtinfo` is its terminfo part, the database of what each terminal can do. It also provides `tput`, `clear` and `infocmp`." },
    { id: "unistring", name: "libunistring", so: "libunistring",
      what: "Unicode string functions: length in characters, case mapping, line breaking, for UTF-8, UTF-16 and UTF-32 text." },
    { id: "idn2", name: "libidn2", so: "libidn2",
      what: "Internationalized domain names (IDNA2008): turns `münchen.de` into `xn--mnchen-3ya.de` so the Domain Name System can look it up." },
    { id: "tasn1", name: "libtasn1", so: "libtasn1",
      what: "ASN.1 (Abstract Syntax Notation One) and its DER encoding, the format of X.509 certificates. GnuTLS uses it to read certificates." },
    { id: "gdbm", name: "GDBM", so: "libgdbm",
      what: "The GNU database manager: keys and values in a single file. man-db keeps its index of manual pages in GDBM files." },
  ];
  const PROGS = [
    { id: "gawk", name: "gawk", what: "GNU awk", libs: ["gmp", "mpfr", "readline", "ncurses"] },
    { id: "cc1", name: "cc1", what: "GCC's compiler proper", libs: ["gmp", "mpfr", "mpc"] },
    { id: "bash", name: "bash", what: "the shell", libs: ["ncurses"] },
    { id: "wget2", name: "wget2", what: "what `wget` runs on Fedora", libs: ["gmp", "idn2", "tasn1", "unistring"] },
    { id: "gdb", name: "gdb", what: "the GNU debugger", libs: ["gmp", "mpfr", "readline", "ncurses", "unistring", "idn2"] },
    { id: "guile", name: "guile3.0", what: "GNU Guile", libs: ["gmp", "unistring"] },
    { id: "gpg", name: "gpg", what: "GnuPG", libs: ["readline", "ncurses"] },
    { id: "gnutls", name: "gnutls-cli", what: "GnuTLS client", libs: ["gmp", "unistring", "idn2", "tasn1"] },
    { id: "bc", name: "bc", what: "the calculator", libs: ["readline", "ncurses"] },
    { id: "octave", name: "octave-cli", what: "GNU Octave", libs: ["readline", "ncurses", "unistring", "idn2"] },
    { id: "r", name: "R", what: "GNU R (`/usr/bin/R` is a shell script that starts this program)", libs: ["readline", "ncurses"], cmd: "ldd /usr/lib64/R/bin/exec/R" },
    { id: "man", name: "man", what: "man-db", libs: ["gdbm"] },
  ];

  L.push({
    at: 14,
    title: "GNU libraries inside everyday programs",
    blurb:
      "Pick a library to see which programs load it, or pick a program to see its GNU libraries. " +
      "The data is what `ldd` printed on Fedora 45, which also counts libraries loaded indirectly, " +
      "through another library (wget2 gets GMP through GnuTLS, for example).",
    mount(host) {
      const sel = { kind: "lib", id: "gmp" };
      const liveId = nextId("libs");
      host.innerHTML = `
        <div class="viz g26-libs">
          <div class="g26-libs-h">Libraries</div>
          <div class="g26-chips" role="group" aria-label="GNU libraries">
            ${LIBS.map((l) => `<button type="button" class="g26-chip" data-lib="${l.id}" aria-pressed="false">${esc(l.name)}</button>`).join("")}
          </div>
          <div class="g26-libs-h">Programs</div>
          <div class="g26-progs" role="group" aria-label="Programs">
            ${PROGS.map((p) => `
              <button type="button" class="g26-prog" data-prog="${p.id}" aria-pressed="false">
                <span class="g26-prog-name">${esc(p.name)}</span>
                <span class="g26-prog-what">${fmt(p.what)}</span>
                <span class="g26-dots" aria-hidden="true">${LIBS.map((l) => `<i data-d="${l.id}"${p.libs.indexOf(l.id) >= 0 ? ' class="g26-has"' : ""}></i>`).join("")}</span>
              </button>`).join("")}
          </div>
          <div class="g26-libs-detail" id="${liveId}" aria-live="polite">
            <div class="gnu-cmdline g26-cmd"><span class="prompt">$</span> <code data-r="cmd"></code></div>
            <h4 class="g26-h" data-r="title"></h4>
            <p class="g26-idea" data-r="what"></p>
            <p class="g26-users" data-r="users"></p>
          </div>
        </div>`;
      const q = (s) => host.querySelector(s);
      const chips = Array.from(host.querySelectorAll(".g26-chip"));
      const progs = Array.from(host.querySelectorAll(".g26-prog"));
      const libById = (id) => LIBS.find((l) => l.id === id);
      const progById = (id) => PROGS.find((p) => p.id === id);

      function paint() {
        let litLibs = [], litProgs = [];
        if (sel.kind === "lib") {
          const l = libById(sel.id);
          litLibs = [l.id];
          litProgs = PROGS.filter((p) => p.libs.indexOf(l.id) >= 0).map((p) => p.id);
          q('[data-r="cmd"]').textContent = "ldd /usr/bin/PROGRAM | grep " + l.so.split(" ")[0];
          q('[data-r="title"]').textContent = l.name + " (" + l.so + ")";
          q('[data-r="what"]').innerHTML = fmt(l.what);
          const names = litProgs.map((id) => progById(id).name);
          q('[data-r="users"]').textContent = names.length + " of " + PROGS.length + " programs load it: " + names.join(", ") + ".";
        } else {
          const p = progById(sel.id);
          litProgs = [p.id];
          litLibs = p.libs.slice();
          q('[data-r="cmd"]').textContent = p.cmd || (p.id === "cc1" ? 'ldd "$(gcc -print-prog-name=cc1)"' : "ldd $(command -v " + p.name + ")");
          q('[data-r="title"]').textContent = p.name + " — " + p.what.replace(/`/g, "");
          q('[data-r="what"]').innerHTML = fmt("Loads " + p.libs.length + " of the " + LIBS.length + " GNU libraries shown here: **" +
            p.libs.map((id) => libById(id).name).join(", ") + "**. Pick a library to read what it does.");
          q('[data-r="users"]').textContent = "";
        }
        chips.forEach((c) => {
          const on = litLibs.indexOf(c.dataset.lib) >= 0;
          c.classList.toggle("g26-on", on);
          c.setAttribute("aria-pressed", String(sel.kind === "lib" && sel.id === c.dataset.lib));
        });
        progs.forEach((b) => {
          const on = litProgs.indexOf(b.dataset.prog) >= 0;
          b.classList.toggle("g26-on", on);
          b.classList.toggle("g26-dim", !on);
          b.setAttribute("aria-pressed", String(sel.kind === "prog" && sel.id === b.dataset.prog));
          b.querySelectorAll("i").forEach((d) => d.classList.toggle("g26-hl", litLibs.indexOf(d.dataset.d) >= 0 && d.classList.contains("g26-has")));
        });
        flash(q(".g26-libs-detail"));
      }
      host.addEventListener("click", (e) => {
        const c = e.target.closest(".g26-chip");
        if (c) { sel.kind = "lib"; sel.id = c.dataset.lib; paint(); return; }
        const p = e.target.closest(".g26-prog");
        if (p) { sel.kind = "prog"; sel.id = p.dataset.prog; paint(); }
      });
      paint();
    },
  });

  /* ====================================================================
     Stage 14 lab 3: GNU terminal practice
     ==================================================================== */
  const LANGS_CSV =
    "language,paradigm,run_with,fedora_package\n" +
    "gawk,text,gawk -f prog.awk,gawk\n" +
    "Guile,lisp,guile3.0 prog.scm,guile30\n" +
    "CLISP,lisp,clisp prog.lisp,clisp\n" +
    "GCL,lisp,gcl,gcl\n" +
    "MIT/GNU Scheme,lisp,mit-scheme,-\n" +
    "Kawa,lisp,kawa prog.scm,kawa\n" +
    "GNU Smalltalk,objects,gst prog.st,-\n" +
    "Gforth,stack,gforth prog.fs,gforth\n" +
    "GNU Prolog,logic,gprolog,gprolog\n" +
    "GnuCOBOL,business,cobc -x prog.cob,gnucobol\n" +
    "GNAT (Ada),procedural,gnatmake prog.adb,gcc-gnat\n" +
    "GNU Pascal,procedural,gpc prog.pas,-\n" +
    "GNU Octave,arrays,octave prog.m,octave\n" +
    "GNU APL,arrays,apl,-\n" +
    "GNU R,statistics,Rscript prog.R,R\n";
  const WORDFREQ_AWK =
    "#!/usr/bin/gawk -f\n" +
    "# wordfreq.awk: count how often each word appears\n" +
    "{\n" +
    "    for (i = 1; i <= NF; i++)\n" +
    "        count[tolower($i)]++\n" +
    "}\n" +
    "END {\n" +
    "    for (w in count)\n" +
    "        print count[w], w\n" +
    "}\n";
  const D26 = H + "/langs";
  const csvRows = (sh) => rd(sh, D26 + "/gnu-langs.csv").split("\n").slice(1).filter(Boolean).map((l) => l.split(","));
  const linesOf = (s) => String(s || "").split("\n").map((x) => x.trim()).filter(Boolean);
  const sameSet = (a, b) => a.length === b.length && a.slice().sort().join("\n") === b.slice().sort().join("\n");

  L.push({
    at: 14,
    title: "Try it in the GNU terminal: gawk as a language",
    blurb:
      "The sandbox has gawk, `bc` and `dc` but not the other languages, so this lab makes gawk do the " +
      "work: run and change a program, count words with a script file, and query a table of every GNU " +
      "language in this stage. `~/langs` holds `fact.awk`, `wordfreq.awk` and `gnu-langs.csv`.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-26",
        cwd: D26,
        files: {
          [D26 + "/fact.awk"]: FACT_AWK,
          [D26 + "/wordfreq.awk"]: { data: WORDFREQ_AWK, mode: 0o755 },
          [D26 + "/gnu-langs.csv"]: LANGS_CSV,
        },
        intro: "You are in ~/langs: fact.awk, wordfreq.awk and gnu-langs.csv. Try `cat fact.awk`, then follow the quests.",
        quests: [
          {
            id: "fact", title: "Run a gawk program",
            goal: "Run the factorial program from its file: `gawk -f fact.awk`.",
            hint: "`-f FILE` tells gawk to read the program from FILE instead of the command line.",
            solution: "gawk -f fact.awk",
            check: safe((r) => ran(r, ["gawk", "awk"], (t) => t.status === 0 && /^10! = 3628800$/m.test(String(t.stdout || "")))),
          },
          {
            id: "fifteen", title: "Change the program",
            goal: "Edit `fact.awk` so it goes up to 15, then run it again. The last line should be `15! = 1307674368000`.",
            hint: "`sed -i 's/i <= 10/i <= 15/' fact.awk`, then `gawk -f fact.awk | tail -n 1`.",
            solution: "sed -i 's/i <= 10/i <= 15/' fact.awk && gawk -f fact.awk | tail -n 1",
            check: safe((r, sh) => /i\s*<=\s*15/.test(rd(sh, D26 + "/fact.awk")) &&
              ran(r, ["gawk", "awk"], (t) => t.status === 0 && /15! = 1307674368000/.test(String(t.stdout || "")))),
          },
          {
            id: "bignum", title: "Exact big numbers",
            goal: "Plain gawk gets `2^100 + 1` wrong: try `gawk 'BEGIN { print 2^100 + 1 }'` and look at the last digit. Real gawk fixes it with `-M` (GMP inside), but this sandbox's gawk has no `-M`. Get the exact answer from `bc`, the GNU calculator, instead: `echo '2^100 + 1' | bc`.",
            hint: "bc works with numbers of any size. Pipe the expression into it.",
            solution: "echo '2^100 + 1' | bc",
            check: safe((r) => ran(r, "bc", (t) => t.status === 0 && /1267650600228229401496703205377/.test(String(t.stdout || "")))),
          },
          {
            id: "stack", title: "Think like Forth",
            goal: "Forth works on a stack. So does `dc`, the GNU desk calculator. Compute 5! the stack way: push 5 4 3 2 1, multiply four times, print: `echo '5 4 3 2 1 * * * * p' | dc`.",
            hint: "Each `*` pops two numbers and pushes their product; `p` prints the top of the stack.",
            solution: "echo '5 4 3 2 1 * * * * p' | dc",
            check: safe((r) => ran(r, "dc", (t) => t.status === 0 && /^120$/m.test(String(t.stdout || "")))),
          },
          {
            id: "words", title: "A gawk script file",
            goal: "Read `wordfreq.awk`, then use it to find the three most common words in `~/poem.txt`: `gawk -f wordfreq.awk ~/poem.txt | sort -rn | head -n 3`.",
            hint: "gawk prints `count word` pairs in no particular order; `sort -rn` puts the biggest count first.",
            solution: "gawk -f wordfreq.awk ~/poem.txt | sort -rn | head -n 3",
            check: safe((r, sh) => {
              if (!ran(r, ["gawk", "awk"], (t) => t.status === 0)) return false;
              const words = rd(sh, H + "/poem.txt").split(/\s+/).filter(Boolean);
              if (!words.length) return false;
              const n = {};
              words.forEach((w) => { w = w.toLowerCase(); n[w] = (n[w] || 0) + 1; });
              const max = Math.max.apply(null, Object.keys(n).map((k) => n[k]));
              const first = linesOf(r.stdout)[0] || "";
              const m = first.match(/^(\d+)\s+(\S+)$/);
              return !!m && +m[1] === max && n[m[2]] === max;
            }),
          },
          {
            id: "notpkg", title: "Which ones aren't packaged?",
            goal: "In `gnu-langs.csv`, a `-` in the fourth column means Fedora has no package. Print the name of every such language with gawk (`-F,` splits on commas; skip the header with `NR > 1`).",
            hint: "`gawk -F, 'NR > 1 && $4 == \"-\" { print $1 }' gnu-langs.csv`",
            solution: "gawk -F, 'NR > 1 && $4 == \"-\" { print $1 }' gnu-langs.csv",
            check: safe((r, sh) => {
              const want = csvRows(sh).filter((c) => c[3] === "-").map((c) => c[0]);
              return want.length > 0 && ran(r, ["gawk", "awk"]) && r.status === 0 && sameSet(linesOf(r.stdout), want);
            }),
          },
          {
            id: "paradigm", title: "Count by paradigm",
            goal: "Count the languages per paradigm (column 2) with an array, biggest group first. The top line should name the paradigm with the most languages.",
            hint: "`gawk -F, 'NR > 1 { n[$2]++ } END { for (p in n) print n[p], p }' gnu-langs.csv | sort -rn`",
            solution: "gawk -F, 'NR > 1 { n[$2]++ } END { for (p in n) print n[p], p }' gnu-langs.csv | sort -rn",
            check: safe((r, sh) => {
              const n = {};
              csvRows(sh).forEach((c) => { n[c[1]] = (n[c[1]] || 0) + 1; });
              const keys = Object.keys(n);
              const max = Math.max.apply(null, keys.map((k) => n[k]));
              const top = keys.filter((k) => n[k] === max);
              const first = (linesOf(r.stdout)[0] || "").match(/^(\d+)\s+(\S+)$/);
              return !!first && ran(r, ["gawk", "awk"]) && +first[1] === max && top.indexOf(first[2]) >= 0 &&
                linesOf(r.stdout).length === keys.length;
            }),
          },
        ],
      });
    },
  });

  /* ====================================================================
     Stage 15 lab 1: warm-up in the GNU terminal (release, verify, patch, stow)
     ==================================================================== */
  const GREET = '#!/bin/sh\n# greet: print a friendly greeting\necho "Hello, world!"\n';
  const linkTarget = (sh, p) => { try { return sh.fs.realpath(p); } catch (e) { return ""; } };
  const viaLink = (sh, binDir, name) => {
    const a = lst(sh, binDir), b = lst(sh, binDir + "/" + name);
    return !!((a && a.type === "symlink") || (b && b.type === "symlink"));
  };

  L.push({
    at: 15,
    title: "Try it in the GNU terminal: a release in miniature",
    blurb:
      "A warm-up for the capstone with a tiny package, `~/greet-1.0`, a one-line shell script. Be the " +
      "maintainer (pack and checksum a release), then the user (unpack, patch, install with Stow, run). " +
      "The sandbox's `tar`, `sha256sum`, `diff`, `patch`, `install` and `stow` follow the real GNU tools' options and output.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-27",
        cwd: H,
        files: {
          [H + "/greet-1.0/greet"]: { data: GREET, mode: 0o755 },
          [H + "/greet-1.0/README"]: "greet 1.0\n\nPrints a friendly greeting. Install the script `greet` into any bin folder.\n",
          [H + "/greet-1.0/NEWS"]: "* Noteworthy changes in release 1.0\n\nFirst release.\n",
        },
        intro: "~/greet-1.0 is a tiny package: a script called greet, a README and NEWS. Try `ls -l greet-1.0` and `cat greet-1.0/greet`.",
        quests: [
          {
            id: "pack", title: "Make a release tarball",
            goal: "Pack the folder into a gzip-compressed tarball: `tar -czf greet-1.0.tar.gz greet-1.0`. Then list it with `tar -tzf greet-1.0.tar.gz`.",
            hint: "`-c` create, `-z` gzip, `-f` the archive's file name. Name the folder last.",
            solution: "tar -czf greet-1.0.tar.gz greet-1.0 && tar -tzf greet-1.0.tar.gz",
            check: safe((r, sh) => {
              const s = st(sh, H + "/greet-1.0.tar.gz");
              return !!s && s.type === "file" && rd(sh, H + "/greet-1.0.tar.gz").slice(0, 2) === "\x1f\x8b";
            }),
          },
          {
            id: "sum", title: "Publish a checksum",
            goal: "Write the tarball's SHA-256 checksum to `greet-1.0.tar.gz.sha256`, then check the tarball against it with `sha256sum -c`.",
            hint: "`sha256sum greet-1.0.tar.gz > greet-1.0.tar.gz.sha256`, then `sha256sum -c greet-1.0.tar.gz.sha256` should say `OK`.",
            solution: "sha256sum greet-1.0.tar.gz > greet-1.0.tar.gz.sha256 && sha256sum -c greet-1.0.tar.gz.sha256",
            check: safe((r, sh) => !!st(sh, H + "/greet-1.0.tar.gz.sha256") &&
              ran(r, "sha256sum", (t) => t.status === 0 && argvOf(t).some((a) => a === "-c" || a === "--check") && /: OK/.test(String(t.stdout || "")))),
          },
          {
            id: "unpack", title: "Unpack it somewhere else",
            goal: "Now be the user: make `~/build` and unpack the tarball into it with `tar -xzf ... -C ~/build`.",
            hint: "`mkdir -p ~/build && tar -xzf greet-1.0.tar.gz -C ~/build` (`-C` changes into that folder first).",
            solution: "mkdir -p ~/build && tar -xzf greet-1.0.tar.gz -C ~/build",
            check: safe((r, sh) => /Hello/.test(rd(sh, H + "/build/greet-1.0/greet"))),
          },
          {
            id: "diff", title: "Make a patch",
            goal: "In `~/build`, copy the tree to `greet-1.0.orig`, change the greeting in `greet-1.0/greet` with `sed -i`, and save the difference as `~/build/greet.patch` with `diff -ru`.",
            hint: "`cd ~/build && cp -r greet-1.0 greet-1.0.orig && sed -i 's/Hello, world!/Hello, GNU!/' greet-1.0/greet && diff -ru greet-1.0.orig greet-1.0 > greet.patch`",
            solution: "cd ~/build && cp -r greet-1.0 greet-1.0.orig && sed -i 's/Hello, world!/Hello, GNU!/' greet-1.0/greet && diff -ru greet-1.0.orig greet-1.0 > greet.patch",
            check: safe((r, sh) => {
              const p = rd(sh, H + "/build/greet.patch");
              return /^--- /m.test(p) && /^\+\+\+ /m.test(p) && /^@@ /m.test(p) && /^-echo "Hello, world!"/m.test(p) && /^\+echo /m.test(p);
            }),
          },
          {
            id: "patch", title: "Apply the patch",
            goal: "Apply `~/build/greet.patch` to the original tree in `~/greet-1.0`. The paths in the patch start with a folder name, so strip one level with `-p1`. Try `--dry-run` first.",
            hint: "`cd ~/greet-1.0 && patch -p1 --dry-run < ~/build/greet.patch`, then the same without `--dry-run`.",
            solution: "cd ~/greet-1.0 && patch -p1 < ~/build/greet.patch",
            check: safe((r, sh) => {
              const now = rd(sh, H + "/greet-1.0/greet"), want = rd(sh, H + "/build/greet-1.0/greet");
              const patched = ran(r, "patch", (t) => t.status === 0 && argvOf(t).indexOf("--dry-run") < 0);
              return patched && !!now && now !== GREET && now === want;
            }),
          },
          {
            id: "stow", title: "Install it with Stow",
            goal: "Install the patched script as `~/.local/stow/greet-1.0/bin/greet`, then run `stow greet-1.0` inside `~/.local/stow` so that `~/.local/bin/greet` appears.",
            hint: "`install -D -m 755 ~/greet-1.0/greet ~/.local/stow/greet-1.0/bin/greet && cd ~/.local/stow && stow greet-1.0`",
            solution: "install -D -m 755 ~/greet-1.0/greet ~/.local/stow/greet-1.0/bin/greet && cd ~/.local/stow && stow greet-1.0",
            check: safe((r, sh) => {
              const real = linkTarget(sh, H + "/.local/bin/greet");
              return real.indexOf(H + "/.local/stow/greet-1.0/") === 0 && viaLink(sh, H + "/.local/bin", "greet");
            }),
          },
          {
            id: "run", title: "Run the installed program",
            goal: "Put `~/.local/bin` at the front of `PATH`, then run `greet` and check which file ran with `type greet`.",
            hint: "`export PATH=\"$HOME/.local/bin:$PATH\"`, then `greet` and `type greet`.",
            solution: "export PATH=\"$HOME/.local/bin:$PATH\"; greet; type greet",
            // a script's own output is traced under the commands inside it, so read the line's stdout
            check: safe((r) => ran(r, "greet", (t) => t.status === 0) && /Hello/.test(String(r.stdout || "")) &&
              !/Hello, world!/.test(String(r.stdout || ""))),
          },
        ],
      });
    },
  });

  /* ====================================================================
     Stage 15 lab 2: the capstone quest chain
     ==================================================================== */
  const RE_TGZ = /^hello-\d+(\.\d+)*\.tar\.gz$/;
  const RE_SIG = /^hello-\d+(\.\d+)*\.tar\.gz\.sig$/;
  const RE_DIR = /^hello-\d+(\.\d+)*$/;
  function places(sh) {
    const out = [];
    [H, H + "/Downloads", H + "/src", H + "/build", cwdOf(sh)].forEach((d) => { if (d && out.indexOf(d) < 0) out.push(d); });
    return out;
  }
  function findIn(sh, dirs, re, type) {
    const out = [];
    dirs.forEach((d) => ls(sh, d).forEach((n) => {
      if (!re.test(n)) return;
      const p = (d === "/" ? "" : d) + "/" + n;
      const s = st(sh, p);
      if (s && (!type || s.type === type) && out.indexOf(p) < 0) out.push(p);
    }));
    return out;
  }
  // unpacked GNU Hello source trees (a folder hello-X.Y.Z with a configure script)
  const srcDirs = (sh) => findIn(sh, places(sh), RE_DIR, "dir").filter((d) => !!st(sh, d + "/configure"));
  const stowDirs = (sh) => findIn(sh, [H + "/.local/stow"], RE_DIR, "dir");
  const isExec = (s) => !!s && s.type === "file" && (s.mode & 0o111) !== 0;
  // a hello program that the learner ran from ~/.local/bin (by path, or by name with ~/.local/bin first in PATH)
  function ranInstalledHello(r, sh, pred) {
    const path = getVar(sh, "PATH").split(":");
    const iLocal = path.findIndex((p) => /\/\.local\/bin\/?$/.test(p));
    const iSys = path.findIndex((p) => /^\/(usr\/)?(local\/)?bin\/?$/.test(p));
    const localFirst = iLocal >= 0 && (iSys < 0 || iLocal < iSys);
    return traceOf(r).some((t) => {
      if (base(t.cmd) !== "hello" || t.status !== 0) return false;
      const cmd = String(t.cmd);
      const installed = /\.local\/bin\/hello$/.test(cmd) || (cmd === "hello" && localFirst);
      const a = argvOf(t).slice(1);
      const plain = !a.some((x) => /^(-g|-t|--greeting|--traditional|--gr|--tr)/.test(x));
      return installed && plain && pred(String(t.stdout || ""));
    });
  }
  function patchFiles(sh) {
    const dirs = places(sh).concat(srcDirs(sh), srcDirs(sh).map((d) => d + "/src"));
    return findIn(sh, dirs, /\.(patch|diff)$/, "file");
  }
  // the greeting a learner's patch introduces, or ""
  function patchedGreeting(sh) {
    for (const f of patchFiles(sh)) {
      const t = rd(sh, f);
      if (!/^@@ /m.test(t) || !/^-.*Hello, world!/m.test(t)) continue;
      const m = t.match(/^\+(?!\+\+ ).*?"([^"]+)"/m);
      if (m && m[1] !== "Hello, world!") return m[1];
    }
    return "";
  }
  function helpOutFile(t) {
    const a = argvOf(t);
    for (let i = 1; i < a.length; i++) {
      if (a[i] === "-o" || a[i] === "--output") return a[i + 1] || "";
      if (/^--output=/.test(a[i])) return a[i].slice(9);
      if (/^-o./.test(a[i])) return a[i].slice(2);
      if (/^-[A-Za-z]*o$/.test(a[i]) && a[i].length > 2) return a[i + 1] || "";
    }
    return "";
  }
  const hasCmd = (name) => { try { return !!(window.GNUSH.commands && window.GNUSH.commands[name]); } catch (e) { return false; } };
  // used only if this copy of the sandbox has no help2man: look at the text help2man would read
  const MAN_FALLBACK = {
    id: "man", title: "14 · What help2man reads",
    goal: "On a real system, `help2man -N -n 'print a friendly greeting' -o ~/hello.1 ./hello` writes the man page (this sandbox has no help2man). It builds the page from two outputs. Look at both in one line: `./hello --help; ./hello --version`.",
    hint: "Run it in the source folder, `~/hello-2.12`. `--help` becomes the SYNOPSIS, DESCRIPTION and OPTIONS sections; `--version` gives the program name and version for the page header.",
    solution: "cd ~/hello-2.12 && ./hello --help; ./hello --version",
    check: safe((r) => ran(r, "hello", (t) => t.status === 0 && argvOf(t).indexOf("--help") >= 0) &&
      ran(r, "hello", (t) => t.status === 0 && argvOf(t).indexOf("--version") >= 0)),
  };
  const absFrom = (sh, p) => (p[0] === "/" ? p : p[0] === "~" ? H + p.slice(1) : cwdOf(sh) + "/" + p);

  L.push({
    at: 15,
    title: "Capstone: GNU Hello, from tarball to installed",
    blurb:
      "The whole stage in the GNU terminal, one quest at a time: download, verify, unpack, configure, " +
      "build, test, install, stow, run, patch, rebuild and write the man page. Every quest is checked " +
      "on the sandbox itself — the files you made, the signature check's result, the greeting the " +
      "installed program prints. The network, GnuPG and the compiler are teaching simulations; the " +
      "commands are the real ones.",
    mount(host) {
      mountTerm(host, {
        rows: 18,
        storageKey: "gnu-27-capstone",
        cwd: H,
        intro:
          "Capstone: build GNU Hello from its release tarball. The sandbox has no network: its wget reaches a " +
          "small virtual ftp.gnu.org that serves a stand-in for GNU Hello 2.12 (the real server's current " +
          "release is 2.12.3, as in the stage above). Start in your home folder; the quests tell you what to do " +
          "next, with a hint if you get stuck. `ls`, `pwd` and `cat` are always there to look around. Reloading the " +
          "page starts a fresh sandbox but keeps your ticks and your command history: press the Up arrow to run " +
          "the earlier steps again.",
        quests: [
          {
            id: "get", title: "1 · Download the tarball",
            goal: "Download GNU Hello: `wget https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz`. Then `ls -l` to see it.",
            hint: "Every GNU package lives at `https://ftp.gnu.org/gnu/NAME/`. Run the command from your home folder.",
            solution: "wget https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz",
            check: safe((r, sh) => findIn(sh, places(sh), RE_TGZ, "file").some((p) => rd(sh, p).slice(0, 2) === "\x1f\x8b")),
          },
          {
            id: "sig", title: "2 · Download the signature and keyring",
            goal: "Fetch the detached signature (the same URL plus `.sig`) and the GNU keyring, `https://ftp.gnu.org/gnu/gnu-keyring.gpg`.",
            hint: "`wget https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz.sig https://ftp.gnu.org/gnu/gnu-keyring.gpg` (wget takes several URLs).",
            solution: "wget https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz.sig https://ftp.gnu.org/gnu/gnu-keyring.gpg",
            check: safe((r, sh) => findIn(sh, places(sh), RE_SIG, "file").length > 0 &&
              findIn(sh, places(sh), /^gnu-keyring\.gpg$/, "file").length > 0),
          },
          {
            id: "import", title: "3 · Import the maintainers' keys",
            goal: "Add the keys in `gnu-keyring.gpg` to your GnuPG keyring.",
            hint: "`gpg --import gnu-keyring.gpg`",
            solution: "gpg --import gnu-keyring.gpg",
            check: safe((r) => ran(r, ["gpg", "gpg2"], (t) => t.status === 0 && argvOf(t).indexOf("--import") >= 0)),
          },
          {
            id: "verify", title: "4 · Verify the signature",
            goal: "Check the tarball against its signature. You want `Good signature` and exit status 0.",
            hint: "`gpg --verify hello-2.12.tar.gz.sig hello-2.12.tar.gz` — the signature first, then the file it signs. Then `echo $?`.",
            solution: "gpg --verify hello-2.12.tar.gz.sig hello-2.12.tar.gz",
            check: safe((r) => ran(r, ["gpg", "gpg2", "gpgv"], (t) => t.status === 0 &&
              (base(t.cmd) === "gpgv" || argvOf(t).indexOf("--verify") >= 0) && /Good signature/.test(both(t)))),
          },
          {
            id: "unpack", title: "5 · Look, then unpack",
            goal: "List the archive with `tar -tzf` to see that everything is inside one folder, then extract it with `tar -xzf`.",
            hint: "`tar -tzf hello-2.12.tar.gz | head`, then `tar -xzf hello-2.12.tar.gz`.",
            solution: "tar -xzf hello-2.12.tar.gz",
            check: safe((r, sh) => srcDirs(sh).length > 0),
          },
          {
            id: "configure", title: "6 · Configure with a private prefix",
            goal: "Go into the source folder and run `./configure` with `--prefix=$HOME/.local/stow/hello-2.12`, so the install goes into a folder you own.",
            hint: "`cd hello-2.12 && ./configure --prefix=$HOME/.local/stow/hello-2.12`",
            solution: "cd ~/hello-2.12 && ./configure --prefix=$HOME/.local/stow/hello-2.12",
            check: safe((r, sh) => srcDirs(sh).some((d) => {
              if (!st(sh, d + "/Makefile")) return false;
              const viaTrace = ran(r, "configure", (t) => argvOf(t).some((a) => /^--prefix=.*\.local\/stow\//.test(a)));
              return viaTrace || /\.local\/stow\//.test(rd(sh, d + "/Makefile")) || /\.local\/stow\//.test(rd(sh, d + "/config.status"));
            })),
          },
          {
            id: "make", title: "7 · Build it",
            goal: "Run `make` in the source folder. A program called `hello` should appear; try `./hello`.",
            hint: "`make`, then `ls -l hello` and `./hello`.",
            solution: "make && ./hello",
            check: safe((r, sh) => srcDirs(sh).some((d) => isExec(st(sh, d + "/hello")) || isExec(st(sh, d + "/src/hello")))),
          },
          {
            id: "check", title: "8 · Run the test suite",
            goal: "Run the package's own tests before installing anything. Every test should pass or be skipped; none should fail.",
            hint: "`make check`",
            solution: "make check",
            check: safe((r) => ran(r, "make", (t) => t.status === 0 && argvOf(t).indexOf("check") >= 0)),
          },
          {
            id: "install", title: "9 · Install into the prefix",
            goal: "Run `make install`. Because of `--prefix`, the files go into `~/.local/stow/hello-2.12`. Look with `ls -R ~/.local/stow | head`.",
            hint: "`make install`",
            solution: "make install",
            check: safe((r, sh) => stowDirs(sh).some((d) => isExec(st(sh, d + "/bin/hello")))),
          },
          {
            id: "stow", title: "10 · Stow it",
            goal: "In `~/.local/stow`, run `stow hello-2.12` so that `~/.local/bin/hello` links into the package. Check with `ls -l ~/.local`.",
            hint: "`cd ~/.local/stow && stow hello-2.12`",
            solution: "cd ~/.local/stow && stow hello-2.12",
            check: safe((r, sh) => {
              const real = linkTarget(sh, H + "/.local/bin/hello");
              return real.indexOf(H + "/.local/stow/") === 0 && viaLink(sh, H + "/.local/bin", "hello");
            }),
          },
          {
            id: "run", title: "11 · Run the installed hello",
            goal: "Make sure `~/.local/bin` comes first in `PATH`, run `hello`, and check with `type hello` which file ran. It should greet you with `Hello, world!`.",
            hint: "`export PATH=\"$HOME/.local/bin:$PATH\"`, then `hello` and `type hello`. Running `~/.local/bin/hello` by its full path counts too.",
            solution: "export PATH=\"$HOME/.local/bin:$PATH\"; hello; type hello",
            check: safe((r, sh) => ranInstalledHello(r, sh, (out) => /Hello, world!/.test(out))),
          },
          {
            id: "patch", title: "12 · Change the greeting as a patch",
            goal: "Go back to the source folder (`cd ~/hello-2.12`). Copy `src/hello.c` to `src/hello.c.orig`, change `Hello, world!` to `Hello, GNU!` with `sed -i`, and save the change with `diff -u src/hello.c.orig src/hello.c > ~/greeting.patch`. Read it with `cat ~/greeting.patch`.",
            hint: "`cd ~/hello-2.12 && cp src/hello.c src/hello.c.orig && sed -i 's/Hello, world!/Hello, GNU!/' src/hello.c && diff -u src/hello.c.orig src/hello.c > ~/greeting.patch`",
            solution: "cd ~/hello-2.12 && cp src/hello.c src/hello.c.orig && sed -i 's/Hello, world!/Hello, GNU!/' src/hello.c && diff -u src/hello.c.orig src/hello.c > ~/greeting.patch",
            check: safe((r, sh) => {
              const g = patchedGreeting(sh);
              return !!g && srcDirs(sh).some((d) => rd(sh, d + "/src/hello.c").indexOf('"' + g + '"') >= 0);
            }),
          },
          {
            id: "rebuild", title: "13 · Rebuild, reinstall, run",
            goal: "Run `make && make install` in the source folder, then `hello` again. The installed program should now print your new greeting. (Stow's links already point at the package folder, so there is nothing to re-stow.)",
            hint: "`make && make install && hello`. `make check` would now fail, because its test expects the old greeting (in the real GNU Hello it is `tests/hello-1`): that's the tests doing their job.",
            solution: "cd ~/hello-2.12 && make && make install && hello",
            check: safe((r, sh) => {
              const g = patchedGreeting(sh);
              return !!g && ranInstalledHello(r, sh, (out) => out.indexOf(g) >= 0);
            }),
          },
          {
            id: "man", title: "14 · Write the man page",
            goal: "Generate a manual page from the program's `--help` and `--version` output: `help2man -N -n 'print a friendly greeting' -o ~/hello.1 ./hello`. Then read it with `cat ~/hello.1`.",
            hint: "help2man runs the program for you; give it the path of the program as the last argument.",
            solution: "cd ~/hello-2.12 && help2man -N -n 'print a friendly greeting' -o ~/hello.1 ./hello",
            check: safe((r, sh) => ran(r, "help2man", (t) => {
              if (t.status !== 0) return false;
              const o = helpOutFile(t);
              if (o) return /^\.TH\s+HELLO/im.test(rd(sh, absFrom(sh, o)));
              return /^\.TH\s+HELLO/im.test(String(t.stdout || ""));
            })),
          },
        ].map((q) => (q.id === "man" && !hasCmd("help2man") ? MAN_FALLBACK : q)),
      });
    },
  });
})();
