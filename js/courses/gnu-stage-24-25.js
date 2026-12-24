/* =====================================================================
   Carino Learn — course: GNU system, stages 0 and 13
   24  Documents & printing  (groff and the -man macros, man vs Texinfo,
       help2man, enscript, a2ps, Ghostscript, gv, plotutils, LilyPond,
       GNU TeXmacs, Unifont, FreeFont, FriBidi)
   25  The GNU system  (history, the four freedoms, copyleft and the GNU
       licenses, GNU/Linux, the GNU C Library, Hurd + GNU Mach + MIG,
       Linux-libre, GRUB, GNU Shepherd, GNU Guix, GNU Boot, Gnulib, the
       GNU Coding Standards, Emacs, Savannah and ftp.gnu.org)
   Plus their labs: a man page workshop (live -man renderer), the GNU
   system stack map with a "GNU, or not?" quiz, and one GNU-terminal
   quest lab per stage.
   Loads after js/courses/gnu.js, js/labs.js and the terminal UI.
   Styles: css/gnu-stage-24-25.css (every class is g24-*).
   ===================================================================== */

(function () {
  "use strict";

  const C = window.COURSES && window.COURSES["gnu-system"];
  if (!C) return;

  /* ================================================================ 24 */
  const stage24 = {
    n: 12,
    title: "Documents & printing",
    tag: "man pages, PostScript & PDF",
    time: "2–3 hrs",
    payoff:
      "Every command you have used has a manual page, and every one of those pages is a small " +
      "text file written in **troff macros**. This stage shows you how to write one and how GNU's " +
      "other documentation system, **Texinfo**, differs from it. Then come the printing tools: " +
      "`enscript` and `a2ps` turn text and source code into PostScript, **Ghostscript** converts " +
      "PostScript and PDF into almost anything, and `gv` shows the result. It ends with the " +
      "specialists: **plotutils** for charts, **LilyPond** for sheet music, **GNU TeXmacs** for " +
      "scientific writing, the **Unifont** and **FreeFont** font families, and **FriBidi** for " +
      "text that runs right to left.",
    concepts: ["groff", "nroff / troff", "-man macros", ".TH .SH .TP .B .I", "man ./file.1",
      "help2man", "Texinfo", "info", "makeinfo / texi2any", "enscript", "a2ps", "PostScript",
      "Ghostscript (gs)", "ps2pdf", "gv", "plotutils (graph)", "LilyPond", "GNU TeXmacs",
      "GNU Unifont", "GNU FreeFont", "FriBidi"],
    code: String.raw`# Install what this stage uses (Fedora):
#   sudo dnf install groff groff-perl ghostscript enscript a2ps gv plotutils fribidi \
#                    texinfo help2man hello lilypond
mkdir -p ~/doclab && cd ~/doclab

# 1. Write a man page in the -man macros
cat > greet.1 <<'EOF'
.TH GREET 1 "December 2026" "greet 1.0" "User Commands"
.SH NAME
greet \- print a friendly greeting
.SH SYNOPSIS
.B greet
[\fB\-n\fR \fINAME\fR]
.SH DESCRIPTION
.B greet
prints a greeting on standard output.
.SH OPTIONS
.TP
.BI \-n " NAME"
Greet
.I NAME
instead of the whole world.
.SH SEE ALSO
.BR echo (1)
EOF

# 2. Read it the way man would, then format it for paper
man ./greet.1                            # a slash in the name: read this file
nroff -man greet.1 | head -n 8           # nroff = groff set up for a terminal
groff -man -Tps  greet.1 > greet.ps      # PostScript, for a printer
groff -man -Tpdf greet.1 > greet.pdf     # PDF (the gropdf driver, from groff-perl)

# 3. man vs Info: the short reference and the full manual
man ls                                   # the reference page (q quits)
info coreutils 'ls invocation'           # the chapter from the coreutils manual
help2man -N -o hello.1 hello             # a man page generated from 'hello --help'

# 4. Plain text and source code to PostScript
printf '#include <stdio.h>\n\nint main(void)\n{\n  puts("hello, world");\n  return 0;\n}\n' > hello.c
enscript --highlight=c --color -p hello.ps hello.c   # [ 1 page * 1 copy ] left in hello.ps
a2ps -o hello-2up.ps hello.c             # two pages per sheet, with headers

# 5. Ghostscript: PostScript and PDF in, almost anything out
ps2pdf hello.ps hello.pdf                # a Ghostscript wrapper script: PS to PDF
gs -q -dBATCH -dNOPAUSE -sDEVICE=pdfwrite -sOutputFile=both.pdf greet.ps hello.ps
gs -q -dBATCH -dNOPAUSE -sDEVICE=png16m -r96 -sOutputFile=page-%d.png both.pdf
gv both.pdf &                            # look at it in a window

# 6. Charts, music, scientific writing, fonts, right-to-left text
seq 0 10 | awk '{ print $1, $1 * $1 }' | graph -T svg -X x -Y 'x squared' > squares.svg
printf '%s\n' '\version "2.24.0"' "\\relative c' { \\time 3/4 c4 e g | c2. \\bar \"|.\" }" > tune.ly
lilypond tune.ly                         # engraves the notes into tune.pdf
texmacs &                                # GNU TeXmacs (sudo dnf install TeXmacs)
fc-list : family | grep -i -e unifont -e free   # GNU Unifont and GNU FreeFont, if installed
printf 'GNU שלום\n' | fribidi --nopad   # Hebrew put in display order`,
    lang: "bash",
    walkthrough: [
      "**The install line** — package names on Fedora. `groff-perl` holds the PDF output driver (`gropdf`), and `hello` is GNU Hello, the example program used later. `gv`, `lilypond` and `TeXmacs` are larger graphical programs: install them only if you want to try them.",
      "**`cat > greet.1 <<'EOF'`** — writes everything up to the `EOF` line into `greet.1`. The quotes around `'EOF'` stop the shell from touching the backslashes, which matter to troff. The `.1` ending is the manual **section**: 1 is user commands, 5 is file formats, 8 is administration commands.",
      "**`.TH GREET 1 \"December 2026\" \"greet 1.0\" \"User Commands\"`** — the **t**itle **h**eader: page name, section, date, source (program and version) and manual name. `man` prints them in the header and footer of the page. Lines that start with a dot are **requests** or **macros**; every other line is text.",
      "**`.SH NAME`** and **`greet \\- print a friendly greeting`** — `.SH` starts a **s**ection **h**eading. The NAME line must keep the form `name \\- short description`: `mandb` reads it to build the index that `whatis` and `man -k` search. `\\-` asks for a real minus sign instead of a hyphen, so the dash can be copied and searched.",
      "**`.B greet`** and **`[\\fB\\-n\\fR \\fINAME\\fR]`** — `.B` prints its line in **bold**. Inside a line, `\\fB` switches to bold, `\\fI` to italic and `\\fR` back to roman (normal). The convention: what you type literally is bold, what you replace is italic. A terminal usually shows italic as underlined text.",
      "**`.TP`** then **`.BI \\-n \" NAME\"`** — a **t**agged **p**aragraph: the next line is the tag (the option), and the text after it is indented below. `.BI` alternates **b**old and **i**talic between its arguments, so `-n` is bold and `NAME` italic; the quotes keep the space.",
      "**`.BR echo (1)`** — alternates bold and roman: the usual way to point at another page, `echo(1)`. Other macros used in real pages: `.PP` (new paragraph), `.SS` (subsection), `.RS`/`.RE` (indent more, then less), `.nf`/`.fi` (stop and restart line filling, for examples). `man 7 groff_man` lists them all.",
      "**`man ./greet.1`** — when the name contains a slash, `man` formats that file instead of searching the manual path. To make `man greet` work for you, copy the file into `~/.local/share/man/man1/`; `man` finds it there when `~/.local/bin` is in your `PATH`, as it is on Fedora.",
      "**`nroff -man greet.1`** — `man` really runs **groff**, GNU's version of the 1970s troff typesetter. `nroff` is the same program set up for a fixed-width terminal; `-man` loads the man macro package.",
      "**`groff -man -Tps`** and **`-Tpdf`** — the same source, a different output **device**: `-Tps` writes PostScript, `-Tpdf` writes PDF, `-Tutf8` writes terminal text. One source file becomes a screen page, a printed page and a PDF.",
      "**`man ls`** vs **`info coreutils 'ls invocation'`** — GNU writes its full manuals in **Texinfo**. One `.texi` source becomes an **Info** file (read with `info`, or with `C-h i` inside Emacs), HTML and a printed PDF; `makeinfo`, also called `texi2any`, does the conversion. Man pages are the short reference; Info manuals have chapters, an index and cross-references. In `info`: Space pages down, `n` and `p` go to the next and previous node, `u` goes up, `l` goes back, `q` quits.",
      "**`help2man -N -o hello.1 hello`** — runs `hello --help` and `hello --version` and turns their output into a man page, so a program that follows the GNU conventions gets a man page for free. Many GNU man pages are made this way and say that the full documentation is the Texinfo manual. `-N` leaves out the paragraph that points to it.",
      "**The `printf ... > hello.c` line** — a seven-line C file to print. `printf` turns each `\\n` into a newline.",
      "**`enscript --highlight=c --color -p hello.ps hello.c`** — GNU Enscript turns text into PostScript with a header on each page. `--highlight=c` marks C keywords and comments, `--color` prints them in color, and `-p` names the output file. It reports `[ 1 page * 1 copy ] left in hello.ps`.",
      "**`a2ps -o hello-2up.ps hello.c`** — GNU a2ps (\"any to PostScript\") does the same job with different defaults: two pages side by side on each sheet, in landscape, with source code highlighted. `-1` prints one page per sheet, `-o` names the output file.",
      "**`ps2pdf hello.ps hello.pdf`** — a small script that runs **Ghostscript**, the interpreter for PostScript and PDF. GNU used to release its own GNU Ghostscript; today's Ghostscript from Artifex is free software under the GNU AGPL, and it is the one distributions ship.",
      "**`gs -q -dBATCH -dNOPAUSE -sDEVICE=pdfwrite -sOutputFile=both.pdf greet.ps hello.ps`** — the long form. `-q` is quiet, `-dBATCH` exits when done, `-dNOPAUSE` doesn't wait between pages (`-o FILE` sets the output file and also turns on `-dBATCH` and `-dNOPAUSE`, but not `-q`). `-sDEVICE` picks the output driver; `pdfwrite` writes PDF, so this joins two files into one two-page PDF.",
      "**`-sDEVICE=png16m -r96 -sOutputFile=page-%d.png`** — renders each page as a color PNG at 96 dots per inch; `%d` becomes the page number, giving `page-1.png` and `page-2.png`. `-sDEVICE=txtwrite` pulls the text out of a PDF instead.",
      "**`gv both.pdf &`** — GNU gv is a small viewer for PostScript and PDF that draws pages with Ghostscript. The `&` runs it in the background so you get your prompt back.",
      "**`seq 0 10 | awk ... | graph -T svg ...`** — `graph` from GNU **plotutils** reads pairs of numbers (x then y) and draws a chart. `-T` picks the format (`svg`, `png`, `ps`, `X` for a window), `-X` and `-Y` label the axes. plotutils also has `plot`, `pic2plot`, `spline` and `ode`.",
      "**The `printf ... > tune.ly` line** and **`lilypond tune.ly`** — GNU **LilyPond** engraves sheet music from text. `\\version` says which syntax the file uses (`convert-ly` updates old files), `\\relative c'` starts near middle C, `c4` is a quarter note, `c2.` a dotted half note. LilyPond writes `tune.pdf`.",
      "**`texmacs &`** — **GNU TeXmacs** is a what-you-see-is-what-you-get editor for scientific documents, with TeX-quality typesetting of mathematics and sessions for computer algebra systems. It has its own file format and exports LaTeX, HTML and PDF.",
      "**`fc-list : family | grep -i -e unifont -e free`** — lists installed font families. **GNU Unifont** is a bitmap font with a glyph for every visible character in Unicode's Basic Multilingual Plane; GRUB's graphical menu uses a font converted from it. **GNU FreeFont** gives outline fonts, FreeSerif, FreeSans and FreeMono, that cover many writing systems. On Fedora: `sudo dnf install unifont-fonts gnu-free-serif-fonts gnu-free-sans-fonts gnu-free-mono-fonts`.",
      "**`printf 'GNU שלום\\n' | fribidi --nopad`** — files store right-to-left text such as Hebrew and Arabic in **logical** order, the order it is typed. To show a line that mixes directions, software reorders it with the Unicode Bidirectional Algorithm; GNU **FriBidi** implements it, and text libraries such as Pango (used by GTK) rely on it. The command prints the line in **display** order; `--nopad` stops it padding the line to 80 columns.",
    ],
    exercise:
      "Write a man page for a small script of your own (or for `greet`):\n" +
      "  1. Give it NAME, SYNOPSIS, DESCRIPTION, OPTIONS (with `.TP` for each option) and\n" +
      "     SEE ALSO sections. Check it with `man ./yourtool.1`.\n" +
      "  2. Make `man yourtool` work by copying it into `~/.local/share/man/man1/`.\n" +
      "  3. Produce `yourtool.pdf` two ways: `groff -man -Tpdf`, and `groff -man -Tps` followed by\n" +
      "     `ps2pdf`. Open both with `gv`.\n" +
      "  4. Print the script itself to `listing.ps` with `enscript --highlight=bash`, then join the\n" +
      "     man page and the listing into one PDF with `gs -sDEVICE=pdfwrite`.\n" +
      "  5. Make a PNG preview of page 1 of that PDF with Ghostscript's `png16m` device.",
    drills: [
      "Find where a real page lives with `man -w ls`, then read its source: `zcat \"$(man -w ls)\" | head -n 40`. Which macros do you recognize?",
      "Pull the text back out of a PDF: `gs -q -sDEVICE=txtwrite -o - both.pdf | head`.",
      "Print two source files side by side on a landscape page: `enscript -2r -p listing.ps hello.c greet.1`.",
      "Plot a sine wave: `seq 0 0.1 6.3 | awk '{ print $1, sin($1) }' | graph -T svg > sine.svg` and open it in a browser.",
      "Open `info grep` and move around with `n`, `p`, `u` and `l` until you find the section on regular expressions.",
      "Add a second voice of notes to `tune.ly` (look up `<<` and `>>` in the LilyPond manual) and engrave it again.",
    ],
    note:
      "`enscript` and `a2ps` print by default. Run `enscript hello.c` without `-p` (or `a2ps hello.c` " +
      "without `-o`) and the PostScript goes straight to your default printer (through `lpr` or `lp`), not " +
      "to a file. Always name an output file while you experiment; `-p -` (or `-o -`) sends it to " +
      "standard output. A second trap: `man greet.1` (no slash) searches the manual for a page " +
      "called `greet.1` and fails; write `man ./greet.1` for a file in the current folder.",
  };

  /* ================================================================ 25 */
  const stage25 = {
    n: 13,
    title: "The GNU system",
    tag: "freedom, licenses & the whole stack",
    time: "2–3 hrs",
    payoff:
      "For 25 stages you have used GNU programs. This stage steps back to ask what **GNU** is: a " +
      "complete free operating system, announced in 1983, whose pieces you have been running all " +
      "along. You will check which parts of your own computer are GNU, read the licenses that keep " +
      "them free, meet the parts most people never see (the C library, the boot loader, the Hurd " +
      "kernel, Guix), and see where GNU releases are published and how to check that one is genuine.",
    concepts: ["GNU (1983)", "GNU Manifesto (1985)", "Free Software Foundation", "the four freedoms",
      "copyleft", "GPL", "LGPL", "AGPL", "GFDL", "GNU/Linux", "GNU C Library (glibc)", "GNU Hurd",
      "GNU Mach", "MIG", "Linux-libre", "GRUB", "GNU Shepherd", "GNU Guix", "GNU Boot", "Gnulib",
      "GNU Coding Standards", "GNU Emacs", "Savannah", "ftp.gnu.org", "alpha.gnu.org"],
    code: String.raw`# 1. Which parts of this computer are GNU?
uname -o                                 # GNU/Linux
uname -sr                                # Linux 7.3.8-300.fc45.x86_64: the kernel and its release
ldd --version | head -n 1                # ldd (GNU libc) 2.xx
/lib64/libc.so.6 | head -n 1             # the C library can run: it prints its banner
ls --version | head -n 1                 # ls (GNU coreutils) 9.x
bash --version | head -n 1               # GNU bash, version 5.x
rpm -qf /usr/bin/ls /usr/bin/grep /usr/bin/awk   # the package each program came from

# 2. The licenses that keep them free
rpm -q --qf '%-12{NAME} %{LICENSE}\n' bash sed tar fribidi ghostscript
head -n 2 /usr/share/licenses/bash/COPYING      # GNU GENERAL PUBLIC LICENSE, Version 3

# 3. Where GNU releases come from, and how to check one (stage 15 builds it)
cd /tmp
wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz
wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz.sig
wget https://ftp.gnu.org/gnu/gnu-keyring.gpg
gpgv --keyring ./gnu-keyring.gpg hello-2.12.3.tar.gz.sig hello-2.12.3.tar.gz   # Good signature from ...
tar -xzf hello-2.12.3.tar.gz && cd hello-2.12.3
ls                                       # README NEWS COPYING ChangeLog configure ...
git clone https://git.savannah.gnu.org/git/hello.git   # the development history

# 4. The layers under it all
ls /lib/firmware | head -n 5             # non-free firmware files: Linux-libre leaves these out
rpm -qa 'grub2*' | sort                  # GRUB, the GNU boot loader (Fedora calls it grub2)
sudo grub2-editenv list                  # saved_entry=...: the entry GRUB boots by default
systemctl --version | head -n 1          # Fedora's PID 1 is systemd; GNU's is the Shepherd
emacs --version | head -n 1              # GNU Emacs (sudo dnf install emacs)`,
    lang: "bash",
    walkthrough: [
      "**`uname -o`** — prints the operating system: `GNU/Linux`. That name tells the story. Richard Stallman announced the GNU project on 27 September 1983 to build a complete Unix-like system that is all free software (GNU stands for \"GNU's Not Unix\"). He published the **GNU Manifesto** in 1985 and founded the **Free Software Foundation** (FSF) the same year. By the early 1990s GNU had a compiler, a shell, an editor, a C library and the tools, but its kernel was not ready. In 1991 Linus Torvalds wrote **Linux**, and once it became free software in 1992, GNU plus Linux made a complete free system. The FSF asks people to call it **GNU/Linux** for that reason; many just say \"Linux\".",
      "**`uname -sr`** — the kernel's name and release. Linux is not a GNU package: it is the kernel, written and released separately under the GPL version 2.",
      "**`ldd --version`** — `ldd` comes with the **GNU C Library** (glibc). Every C program on the system calls it to open files, allocate memory, print, look up host names and handle locales, and it turns those calls into **system calls** to the kernel. It is licensed under the **LGPL**, so programs that are not free can still link to it.",
      "**`/lib64/libc.so.6`** — the library itself is also a program: run it and it prints its version, the compiler that built it and where to report bugs.",
      "**`ls --version`** and **`bash --version`** — every GNU program accepts `--version` and `--help`. That is a rule of the **GNU Coding Standards**, the document (`gnustandards`) that also asks for long options, Texinfo manuals and files such as `README`, `NEWS` and `COPYING` in each release.",
      "**`rpm -qf /usr/bin/ls ...`** — asks which package installed each file: `coreutils`, `grep`, `gawk`. Fedora's `awk` is GNU awk.",
      "**`rpm -q --qf '%-12{NAME} %{LICENSE}\\n' ...`** — prints each package's license in short names. GNU defines free software by **four freedoms**: (0) run the program for any purpose; (1) study how it works and change it, which needs the source code; (2) give copies to others; (3) give others copies of your changed versions. **Copyleft** uses copyright to keep those freedoms attached: anyone who passes on the program, changed or not, must pass the freedoms on too. `-or-later` means \"this version of the license, or any later one\".",
      "**The license names you'll see** — **GPL** (GNU General Public License): copyleft for programs (bash, sed, tar). **LGPL** (Lesser GPL): copyleft for the library itself, but programs that only link to it may use any license (glibc, FriBidi). **AGPL** (Affero GPL): the GPL plus one rule for server software: users who interact with a changed version over a network must be offered its source (Ghostscript). **GFDL** (GNU Free Documentation License): for manuals, such as the ones written in Texinfo.",
      "**`head -n 2 .../bash/COPYING`** — Fedora keeps each package's license text under `/usr/share/licenses/`. GPL version 3 is dated 29 June 2007; version 2 dates from 1991.",
      "**`wget https://ftp.gnu.org/gnu/hello/...`** — every GNU release is published on **ftp.gnu.org** (and its mirrors, through `https://ftpmirror.gnu.org/`), in a folder named after the package. Test releases for the brave go to **alpha.gnu.org**. **GNU Hello** is the GNU project's example package: it does almost nothing, but it is built, documented, translated and released exactly as the Coding Standards say.",
      "**`hello-2.12.3.tar.gz.sig`** and **`gnu-keyring.gpg`** — the `.sig` is a detached signature made with the maintainer's OpenPGP key; the keyring holds the public keys of GNU maintainers.",
      "**`gpgv --keyring ./gnu-keyring.gpg ...`** — checks that the tarball is exactly the one the maintainer signed, using only the keys in that keyring. Look for `Good signature from` and the maintainer's name. `gpgv` is GnuPG's small verify-only tool; `gpg --verify` in recent GnuPG versions ignores `--keyring` (it notes that \"Specified keyrings are ignored\"), so with `gpg` you would first import the keyring with `gpg --import gnu-keyring.gpg`, then see a warning that the key is not certified with a trusted signature. That warning is normal: it only means you have not marked the key as trusted yourself.",
      "**`tar -xzf ... && cd hello-2.12.3`** and **`ls`** — unpack and look. Besides the source, you will find `README`, `NEWS` (what changed), `COPYING` (the license) and `ChangeLog`. The `lib/` folder is mostly **Gnulib**: GNU's library of portability code, copied into each package's source instead of being installed as a shared library. The `configure` script is what Autoconf generated (stage 5); stage 15, the capstone, builds, tests and installs this same release.",
      "**`git clone https://git.savannah.gnu.org/git/hello.git`** — GNU packages are developed on **Savannah** (savannah.gnu.org), the FSF's own hosting for source code, bug trackers and mailing lists. Each package has volunteer **maintainers**, appointed by GNU, who make the releases.",
      "**`ls /lib/firmware`** — firmware files the Linux kernel loads into Wi-Fi cards, graphics chips and other devices. Many come only as binaries without source code. **GNU Linux-libre**, maintained by FSF Latin America, is Linux with those parts removed: it is the kernel of the fully free distributions the FSF recommends.",
      "**`rpm -qa 'grub2*'`** and **`grub2-editenv list`** — **GRUB** (GRand Unified Bootloader) is GNU's boot loader: it shows the boot menu, then loads the kernel and the initial RAM disk. Fedora names its commands `grub2-*`. Before GRUB runs, the firmware runs: usually the computer maker's UEFI, or on some older laptops **GNU Boot**, a free firmware distribution built on coreboot.",
      "**`systemctl --version`** — after the kernel starts, PID 1 starts every service. Fedora uses systemd, which is not a GNU package. GNU's own is the **GNU Shepherd**, a service manager written in Guile Scheme that you control with `herd`, for example `herd status`.",
      "**GNU Guix and the Hurd (nothing to run on Fedora)** — **GNU Guix** is a functional package manager: each package is built in isolation from a precise recipe, so builds can be reproduced exactly, and an upgrade that goes wrong can be rolled back to the previous generation. `guix install hello`, `guix package --roll-back` and `guix shell python -- python3` (a throwaway environment) are typical commands. **Guix System** is the full distribution built with it, using the Shepherd and Linux-libre. **GNU Hurd** is GNU's own kernel: a set of servers (file systems, network, processes) running on the **GNU Mach** microkernel and talking through messages whose code is generated by **MIG**, the Mach Interface Generator. Debian GNU/Hurd lets you try it in a virtual machine.",
      "**`emacs --version`** — **GNU Emacs** was one of GNU's first programs and is still one of its pillars: an editor that is really a Lisp environment, with the Info reader, a mail client, a file manager and Org mode built in. Inside it, `C-h C-c` shows the GPL.",
    ],
    exercise:
      "Take an inventory of your own system:\n" +
      "  1. Print the home page of a dozen packages:\n" +
      "     `rpm -q --qf '%{NAME} %{URL}\\n' bash coreutils grep sed gawk tar gzip glibc systemd openssh curl wget2`\n" +
      "  2. Count how many of them have their home page on gnu.org (`grep -c gnu.org`). A URL is\n" +
      "     only a hint: GNU Wget2, for one, is developed on GitLab.\n" +
      "  3. For three of them, print the license with `--qf '%{LICENSE}'` and say whether it is a\n" +
      "     GNU license, and which one.\n" +
      "  4. Download and verify GNU Hello as in the code above, unpack it, and read its `NEWS`\n" +
      "     file: which version is it, and what changed in it? (Stage 15 builds and installs it.)",
    drills: [
      "Count the installed packages whose home page is on gnu.org: `rpm -qa --qf '%{URL}\\n' | grep -c 'gnu.org'`.",
      "Find where the terms start in the GPL: `grep -n 'TERMS AND CONDITIONS' /usr/share/licenses/bash/COPYING`.",
      "Compare `hello --help` with `ls --help`: both end with the same kind of bug-report and help lines. Why?",
      "Explain in one sentence each why glibc uses the LGPL and not the GPL, and what the AGPL adds to the GPL.",
      "Run `getconf GNU_LIBC_VERSION` and check it matches `ldd --version`.",
      "In the stack lab below, find the layer each of these belongs to: GRUB, glibc, Shepherd, Linux-libre, coreutils, GCC.",
    ],
    note:
      "A checksum file and a signature are not the same protection. A `SHA256SUMS` file downloaded " +
      "from the same mirror as the tarball only proves the download wasn't damaged on the way: " +
      "anyone who can change the tarball on that server can change the checksum too. The `.sig` " +
      "file can only be made with the maintainer's private key, so verify it against a key you got " +
      "another way (the GNU keyring, or the fingerprint in the release announcement). Also note " +
      "that a GNU license does not make a program a GNU package: systemd and Linux are free " +
      "software under GNU licenses, but they are not part of GNU.",
  };

  C.stages.push(stage24, stage25);

  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS["gnu-system"] = LABS["gnu-system"] || []);

  /* ---------------------------------------------------------------
     Shared helpers
     --------------------------------------------------------------- */
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  let uidN = 0;
  const nextId = (p) => "g24-" + p + "-" + (++uidN);

  function ensureCss() {
    try {
      if (typeof document === "undefined") return;
      if (document.querySelector('link[href*="gnu-stage-24-25.css"]')) return;
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = "css/gnu-stage-24-25.css";
      document.head.appendChild(l);
    } catch (e) { /* styling is optional */ }
  }

  /* A GNU terminal with quests, or a polite message when the engine or
     the terminal UI failed to load. */
  function mountTerm(host, opts) {
    ensureCss();
    const G = window.GNUSH;
    const fail = (why) => {
      host.innerHTML =
        `<div class="g24-fail" role="status"><b>The GNU terminal failed to load</b>, so this lab ` +
        `can't run right now${why ? ` (${esc(why)})` : ""}. Reload the page to try again; every ` +
        `command in the stage above also works in any GNU/Linux terminal.</div>`;
      return null;
    };
    if (!G || typeof G.mountTerminal !== "function") return fail("");
    try { return G.mountTerminal(host, opts); }
    catch (e) { return fail(e && e.message ? e.message : String(e)); }
  }
  const outOf = (r) => (r && typeof r.stdout === "string" ? r.stdout : "");
  const readF = (sh, p) => { try { return sh.fs.read(p); } catch (e) { return null; } };
  const existsF = (sh, p) => { try { return !!sh.fs.exists(p); } catch (e) { return false; } };
  const lines = (s) => String(s).replace(/\s+$/, "").split("\n").map((x) => x.replace(/\s+$/, ""));
  const sameLines = (got, want) => lines(got).join("\n") === lines(want).join("\n");
  const sameSet = (got, want) => lines(got).filter(Boolean).sort().join("\n") ===
    lines(want).filter(Boolean).sort().join("\n");
  // terminal text without SGR colour codes or nroff overstrikes (X\bX bold, _\bX underline)
  const plain = (s) => String(s).replace(/\x1b\[[0-9;]*m/g, "").replace(/[^\n]\x08/g, "");
  const traceHas = (r, names) => !!(r && Array.isArray(r.trace) &&
    r.trace.some((t) => t && names.indexOf(t.cmd) >= 0 && t.status === 0));
  const reducedMotion = () => {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
    catch (e) { return false; }
  };

  /* ---------------------------------------------------------------
     A small renderer for the -man macros, enough for the pages a
     learner writes: .TH .SH .SS .PP/.LP/.P .TP .IP .RS/.RE .br .sp
     .nf/.fi .EX/.EE, the font macros and the common escapes.
     Output: an array of lines, each { ind, chars: [{c, f}] }.
     --------------------------------------------------------------- */
  const FONT_MACROS = { B: ["B"], I: ["I"], BR: ["B", "R"], RB: ["R", "B"], BI: ["B", "I"],
    IB: ["I", "B"], IR: ["I", "R"], RI: ["R", "I"], SB: ["B"], SM: ["R"] };
  const QUIET_MACROS = new Set(["ad", "na", "hy", "nh", "ne", "in", "ti", "ll", "so", "PD", "UR",
    "UE", "MT", "ME", "SY", "YS", "OP", "TQ", "HP", "ft", "ds", "de", "ie", "if", "el", "nr",
    "\\\"", "ig", "cs", "ss", "fam", "mso", "ce", "ps", "vs", "tr", "do", "AT", "UC", "DT", "PU"]);
  const SPECIAL = { em: "—", en: "–", aq: "'", lq: "“", rq: "”", dq: "\"", oq: "‘", cq: "’",
    bu: "•", co: "©", rg: "®", tm: "™", mi: "−", hy: "-", "->": "→", "<-": "←", de: "°", mu: "×" };

  function parseArgs(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      while (s[i] === " " || s[i] === "\t") i++;
      if (i >= s.length) break;
      let a = "";
      if (s[i] === "\"") {
        i++;
        while (i < s.length) {
          if (s[i] === "\"") { if (s[i + 1] === "\"") { a += "\""; i += 2; continue; } i++; break; }
          a += s[i++];
        }
      } else {
        while (i < s.length && s[i] !== " " && s[i] !== "\t") a += s[i++];
      }
      out.push(a);
    }
    return out;
  }

  /** text with escapes -> [{c, f}] ; state.font is the current font */
  function inline(text, st) {
    const out = [];
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch !== "\\") { out.push({ c: ch, f: st.font }); i++; continue; }
      const n = text[i + 1];
      if (n === undefined) { i++; continue; }
      if (n === "\"") break;                              // comment to end of line
      if (n === "f") {
        let f = text[i + 2] || "R";
        let len = 3;
        if (f === "(") { f = text.substr(i + 3, 2); len = 5; }
        else if (f === "[") { const j = text.indexOf("]", i + 3); f = text.slice(i + 3, j < 0 ? text.length : j); len = (j < 0 ? text.length : j + 1) - i; }
        if (f === "P" || f === "") { const p = st.prevFont || "R"; st.prevFont = st.font; st.font = p; }
        else {
          st.prevFont = st.font;
          st.font = /B/.test(f) ? "B" : /I/.test(f) ? "I" : "R";
        }
        i += len; continue;
      }
      if (n === "(") { const k = text.substr(i + 2, 2); out.push({ c: SPECIAL[k] || "?", f: st.font }); i += 4; continue; }
      if (n === "[") {
        const j = text.indexOf("]", i + 2);
        const k = text.slice(i + 2, j < 0 ? text.length : j);
        out.push({ c: SPECIAL[k] || "?", f: st.font });
        i = j < 0 ? text.length : j + 1; continue;
      }
      if (n === "-") { out.push({ c: "-", f: st.font }); i += 2; continue; }
      if (n === "e" || n === "\\") { out.push({ c: "\\", f: st.font }); i += 2; continue; }
      if (n === " " || n === "~") { out.push({ c: " ", f: st.font }); i += 2; continue; }
      if (n === "&" || n === "c" || n === "|" || n === "^" || n === "%" || n === ":") { i += 2; continue; }
      if (n === "s") { i += 2; if (/[-+]/.test(text[i] || "")) i++; while (/\d/.test(text[i] || "")) i++; continue; }
      out.push({ c: n, f: st.font }); i += 2;
    }
    return out;
  }

  function renderMan(src, W) {
    W = W || 78;
    const outLines = [];
    const warn = [];
    const facts = { th: null, thArgs: 0, sections: [], firstMacro: null, nameLine: null, unknown: [] };
    const st = { font: "R", prevFont: "R" };
    let rs = 0;                                  // .RS depth
    const base = () => 5 + rs * 7;     // groff 1.23+ indents paragraphs 5n in a terminal
    let ind = 5;                                 // current fill indent
    let nofill = false;
    let words = [];                              // pending words: arrays of {c,f}
    let tag = null;                              // { chars, at, width } for .TP/.IP
    let wantTag = false; let tagWidth = 7;
    let nextIs = null;                           // "SH" | "SS" | "NAMELINE" when heading text is on the next line
    let inName = false;

    const emit = (indent, chars) => { outLines.push({ ind: indent, chars: chars }); afterHeading = false; };
    let afterHeading = false;                    // no paragraph space right under a heading
    const blank = () => {
      if (afterHeading) return;
      if (outLines.length && outLines[outLines.length - 1].chars.length) emit(0, []);
    };
    const wlen = (w) => w.length;

    function flush() {
      if (tag) {
        const t = tag; tag = null;
        if (t.chars.length + 1 <= t.width && words.length) {
          fill(words, ind, { at: t.at, chars: t.chars });
        } else {
          emit(t.at, t.chars);
          if (words.length) fill(words, ind, null);
        }
      } else if (words.length) fill(words, ind, null);
      words = [];
    }
    function fill(ws, indent, lead) {
      let cur = [];
      let curLen = 0;
      let first = true;
      const room = Math.max(20, W - indent);
      const put = (justify) => {
        // like nroff's default adjustment: stretch the spaces so the line reaches the right margin
        const gaps = cur.length - 1;
        let extra = justify && gaps > 0 ? Math.max(0, room - curLen) : 0;
        if (extra > gaps * 3) extra = 0;                   // a very short line stays ragged
        const per = gaps ? Math.floor(extra / gaps) : 0;
        let rem = gaps ? extra - per * gaps : 0;
        let chars = [];
        cur.forEach((w, k) => {
          if (k) {
            let n = 1 + (cur[k - 1].eos ? 1 : 0) + per + (rem > 0 ? 1 : 0);
            if (rem > 0) rem--;
            while (n--) chars.push({ c: " ", f: "R" });
          }
          chars = chars.concat(w);
        });
        if (first && lead) {
          const pad = indent - lead.at - lead.chars.length;
          const sp = [];
          for (let k = 0; k < pad; k++) sp.push({ c: " ", f: "R" });
          emit(lead.at, lead.chars.concat(sp, chars));
        } else emit(indent, chars);
        first = false; cur = []; curLen = 0;
      };
      ws.forEach((w) => {
        const gap = cur.length ? (cur[cur.length - 1].eos ? 2 : 1) : 0;
        if (cur.length && curLen + gap + wlen(w) > room) put(true);
        const g2 = cur.length ? (cur[cur.length - 1].eos ? 2 : 1) : 0;
        cur.push(w); curLen += g2 + wlen(w);
      });
      if (cur.length) put(false);
    }
    function addText(chars) {
      if (nofill) { flush(); emit(ind, chars); return; }
      let w = [];
      chars.forEach((ch) => {
        if (ch.c === " " || ch.c === "\t") { if (w.length) { words.push(w); w = []; } }
        else w.push(ch.c === " " ? { c: " ", f: ch.f } : ch);
      });
      if (w.length) words.push(w);
      // troff puts two spaces after a sentence that ends at the end of an input line
      const last = words[words.length - 1];
      if (last && chars.length) {
        const tail = chars.map((c) => c.c).join("").replace(/\s+$/, "");
        if (/[.?!]["')\]]*$/.test(tail)) last.eos = true;
      }
    }
    /** a finished text line: goes to a heading, a tag, or the paragraph */
    function textLine(chars) {
      if (nextIs === "SH" || nextIs === "SS") {
        const lvl = nextIs; nextIs = null;
        heading(lvl, chars.map((c) => c.c).join(""));
        return;
      }
      if (wantTag) {
        wantTag = false;
        tag = { chars: chars, at: base(), width: tagWidth };
        ind = base() + tagWidth;
        return;
      }
      addText(chars);
    }
    function heading(lvl, text) {
      flush();
      blank();
      const t = text.trim();
      if (lvl === "SH") facts.sections.push(t);
      inName = lvl === "SH" && /^NAME$/i.test(t);
      rs = 0;
      emit(lvl === "SH" ? 0 : 3, Array.from(t).map((c) => ({ c: c, f: "B" })));
      afterHeading = true;
      ind = base();
    }

    const srcLines = String(src).replace(/\r\n?/g, "\n").split("\n");
    srcLines.forEach((raw, idx) => {
      const ln = idx + 1;
      if (/^[.']\s*\\"/.test(raw)) return;                 // comment line
      if (/^[.']/.test(raw)) {
        const m = raw.match(/^[.']\s*(\S*)\s*(.*)$/);
        const name = m ? m[1] : "";
        const rest = m ? m[2] : "";
        if (!name) return;                                   // a lone dot
        if (!facts.firstMacro) facts.firstMacro = { name: name, line: ln };
        const args = parseArgs(rest);
        if (name === "TH") {
          facts.th = args; facts.thArgs = args.length;
          return;
        }
        if (name === "SH" || name === "SS") {
          if (args.length) heading(name, args.join(" "));
          else { flush(); nextIs = name; }
          return;
        }
        if (name === "PP" || name === "LP" || name === "P") { flush(); blank(); ind = base(); wantTag = false; return; }
        if (name === "TP") {
          flush(); blank();
          const n = parseInt(args[0], 10);
          tagWidth = isFinite(n) && n > 0 && n < 40 ? n : 7;
          wantTag = true; return;
        }
        if (name === "IP") {
          flush(); blank();
          const n = parseInt(args[1], 10);
          tagWidth = isFinite(n) && n > 0 && n < 40 ? n : 7;
          const s2 = { font: "R", prevFont: "R" };
          const tchars = args[0] ? inline(args[0], s2) : [];
          if (tchars.length) tag = { chars: tchars, at: base(), width: tagWidth };
          ind = base() + tagWidth;
          return;
        }
        if (name === "RS") { flush(); rs++; ind = base(); return; }
        if (name === "RE") { flush(); rs = Math.max(0, rs - 1); ind = base(); return; }
        if (name === "br") { flush(); return; }
        if (name === "sp") { flush(); emit(0, []); return; }
        if (name === "nf" || name === "EX") { flush(); nofill = true; return; }
        if (name === "fi" || name === "EE") { flush(); nofill = false; return; }
        if (FONT_MACROS[name]) {
          const fonts = FONT_MACROS[name];
          if (!args.length) {                               // applies to the next text line
            const nxt = srcLines[idx + 1];
            if (nxt != null && !/^[.']/.test(nxt)) {
              srcLines[idx + 1] = "\\f" + fonts[0] + nxt + "\\fR";
            }
            return;
          }
          let chars = [];
          args.forEach((a, k) => {
            const s2 = { font: fonts[fonts.length === 1 ? 0 : k % 2], prevFont: "R" };
            chars = chars.concat(inline(a, s2));
          });
          textLine(chars);
          return;
        }
        if (QUIET_MACROS.has(name)) return;
        facts.unknown.push("." + name + " (line " + ln + ")");
        return;
      }
      if (!raw.trim()) { flush(); emit(0, []); return; }
      if (inName && facts.nameLine == null) facts.nameLine = raw;
      const chars = inline(raw, st);
      textLine(chars);
    });
    flush();
    while (outLines.length && !outLines[outLines.length - 1].chars.length) outLines.pop();

    /* header and footer from .TH */
    const th = facts.th || [];
    const title = (th[0] || "UNTITLED") + (th[1] ? "(" + th[1] + ")" : "");
    const three = (a, b, c) => {
      const left = a, right = c;
      const mid = Math.max(1, Math.ceil((W - b.length) / 2));       // groff rounds the centre up
      let s = left;
      while (s.length < mid) s += " ";
      if (s.length > mid) s += " ";
      s += b;
      const end = Math.max(s.length + 1, W - right.length);
      while (s.length < end) s += " ";
      return s + right;
    };
    const header = three(title, th[4] || "", title);
    const footer = three(th[3] || "", th[2] || "", title);

    /* lint: the conventions mandb, whatis and readers rely on */
    const checks = [];
    checks.push({
      ok: !!(facts.firstMacro && facts.firstMacro.name === "TH" && facts.thArgs >= 2),
      text: "The page starts with <code>.TH NAME SECTION</code>",
      why: facts.th ? (facts.thArgs < 2 ? ".TH needs at least a name and a section number." : "Put .TH before every other macro.") : "Without .TH there is no header, and man has no page name or section.",
    });
    const secs = facts.sections.map((s) => s.toUpperCase());
    checks.push({ ok: secs.indexOf("NAME") >= 0, text: "It has a <code>.SH NAME</code> section", why: "whatis and man -k read the NAME section to build their index." });
    const nl = facts.nameLine || "";
    checks.push({
      ok: /\S\s+\\-\s+\S/.test(nl),
      text: "The NAME line reads <code>name \\- description</code>",
      why: nl ? "Write it as: name \\- what it does (a backslash before the dash)." : "Add a line after .SH NAME.",
    });
    checks.push({ ok: secs.indexOf("SYNOPSIS") >= 0, text: "It has a <code>SYNOPSIS</code>", why: "Show how the command is typed." });
    checks.push({ ok: secs.indexOf("DESCRIPTION") >= 0, text: "It has a <code>DESCRIPTION</code>", why: "Explain what the command does." });
    checks.push({
      ok: facts.sections.every((s) => s === s.toUpperCase()),
      text: "Section headings are in capitals",
      why: "By convention every .SH heading is upper case: " + facts.sections.filter((s) => s !== s.toUpperCase()).join(", "),
    });
    checks.push({
      ok: !facts.unknown.length,
      text: "Every macro is one the man package knows",
      why: "Unknown to this renderer: " + facts.unknown.slice(0, 4).join(", ") + (facts.unknown.length > 4 ? " …" : "") + ". Check the spelling.",
    });
    return { lines: outLines, header: header, footer: footer, checks: checks, sections: facts.sections };
  }

  function linesToHtml(lines) {
    return lines.map((ln) => {
      let s = "";
      for (let k = 0; k < ln.ind; k++) s += " ";
      let cur = null; let buf = "";
      const close = () => {
        if (!buf) return;
        if (cur === "B") s += "<b>" + esc(buf) + "</b>";
        else if (cur === "I") s += "<span class=\"g24-it\">" + esc(buf) + "</span>";
        else s += esc(buf);
        buf = "";
      };
      ln.chars.forEach((ch) => {
        const f = ch.c === " " ? (cur === "I" ? "R" : cur) : ch.f;
        if (f !== cur) { close(); cur = f; }
        buf += ch.c;
      });
      close();
      return s;
    }).join("\n");
  }

  const SAMPLE_PAGE = String.raw`.TH GREET 1 "December 2026" "greet 1.0" "User Commands"
.SH NAME
greet \- print a friendly greeting
.SH SYNOPSIS
.B greet
[\fB\-n\fR \fINAME\fR] [\fB\-\-shout\fR]
.SH DESCRIPTION
.B greet
prints a greeting on standard output.
With no options it greets the whole world.
.SH OPTIONS
.TP
.BI \-n " NAME"
Greet
.I NAME
instead of the whole world.
.TP
.B \-\-shout
Print the greeting in capital letters.
.SH EXIT STATUS
0 on success, 1 if
.I NAME
is empty.
.SH EXAMPLES
.nf
$ greet \-n Ada
Hello, Ada!
.fi
.SH SEE ALSO
.BR echo (1),
.BR printf (1)
`;
  const BROKEN_PAGE = String.raw`.SH Name
greet - print a friendly greeting
.SH SYNOPSIS
.B greet
[\fB\-n\fR \fINAME\fR]
.TH GREET 1 "December 2026" "greet 1.0" "User Commands"
.Sh DESCRIPTION
.B greet
prints a greeting on standard output.
`;
  const STARTER_PAGE = String.raw`.TH MYTOOL 1 "December 2026" "mytool 0.1" "User Commands"
.SH NAME
mytool \-
.SH SYNOPSIS
.B mytool
[\fIOPTION\fR]... \fIFILE\fR
.SH DESCRIPTION
`;

  /* ---- lab: man page workshop (stage 12) --------------------------- */
  L.push({
    at: 12,
    title: "Man page workshop",
    blurb:
      "Write `-man` macros on the left and see the page the way `man` would draw it on the right, " +
      "as you type. The checklist below the page tracks the conventions `whatis`, `man -k` and " +
      "readers depend on. Start from the sample, try the broken page and fix it, or start blank.",
    mount(host) {
      ensureCss();
      const idSrc = nextId("src"), idOut = nextId("out"), idSt = nextId("st"), idCs = nextId("cs");
      host.innerHTML = `
        <div class="g24-wk">
          <div class="g24-bar" role="group" aria-label="Choose a starting page">
            <button type="button" class="viz-btn on" data-p="sample" aria-pressed="true">Sample page</button>
            <button type="button" class="viz-btn" data-p="broken" aria-pressed="false">Broken page</button>
            <button type="button" class="viz-btn" data-p="starter" aria-pressed="false">Start your own</button>
          </div>
          <div class="g24-split">
            <div class="g24-pane">
              <label class="g24-lbl" for="${idSrc}">greet.1 <span>(troff source, -man macros)</span></label>
              <textarea id="${idSrc}" class="g24-src" spellcheck="false" autocapitalize="off"
                autocomplete="off" rows="18" aria-describedby="${idCs}"></textarea>
            </div>
            <div class="g24-pane">
              <div class="g24-lbl" id="${idOut}-l">man ./greet.1 <span>(what the terminal shows)</span></div>
              <pre class="g24-page" id="${idOut}" tabindex="0" role="region" aria-labelledby="${idOut}-l"></pre>
            </div>
          </div>
          <div class="g24-checks">
            <p class="g24-st" id="${idSt}" aria-live="polite"></p>
            <ul class="g24-cl"></ul>
          </div>
          <details class="g24-cheat" id="${idCs}">
            <summary>Macro cheat sheet</summary>
            <dl>
              <dt><code>.TH NAME SEC DATE SOURCE MANUAL</code></dt><dd>title header: first line of every page</dd>
              <dt><code>.SH TEXT</code> · <code>.SS TEXT</code></dt><dd>section heading · subsection heading</dd>
              <dt><code>.PP</code></dt><dd>start a new paragraph</dd>
              <dt><code>.TP</code></dt><dd>tagged paragraph: the next line is the tag, then indented text</dd>
              <dt><code>.IP tag</code></dt><dd>indented paragraph with an optional tag, for lists</dd>
              <dt><code>.B</code> · <code>.I</code></dt><dd>bold · italic (the rest of the line, or the next line)</dd>
              <dt><code>.BR</code> · <code>.IR</code> · <code>.BI</code></dt><dd>alternate two fonts between arguments: <code>.BR ls (1)</code></dd>
              <dt><code>.RS</code> · <code>.RE</code></dt><dd>indent more · back again</dd>
              <dt><code>.nf</code> · <code>.fi</code></dt><dd>stop filling lines (for examples) · fill again</dd>
              <dt><code>.br</code> · <code>.sp</code></dt><dd>line break · blank line</dd>
              <dt><code>\\fB</code> <code>\\fI</code> <code>\\fR</code></dt><dd>switch to bold, italic, roman inside a line</dd>
              <dt><code>\\-</code> · <code>.\\"</code></dt><dd>a real minus sign · a comment line</dd>
            </dl>
          </details>
        </div>`;
      const ta = host.querySelector("#" + idSrc);
      const out = host.querySelector("#" + idOut);
      const stEl = host.querySelector("#" + idSt);
      const cl = host.querySelector(".g24-cl");
      const presets = { sample: SAMPLE_PAGE, broken: BROKEN_PAGE, starter: STARTER_PAGE };
      let lastSummary = "";
      let pending = 0;
      function draw() {
        pending = 0;
        let r;
        try { r = renderMan(ta.value, 78); }
        catch (e) { out.textContent = "(this page could not be drawn: " + (e && e.message) + ")"; return; }
        out.innerHTML = "<span class=\"g24-hf\">" + esc(r.header) + "</span>\n\n" +
          linesToHtml(r.lines) + "\n\n<span class=\"g24-hf\">" + esc(r.footer) + "</span>";
        cl.innerHTML = r.checks.map((c) =>
          `<li class="${c.ok ? "g24-ok" : "g24-no"}"><span class="g24-mk" aria-hidden="true">${c.ok ? "✓" : "!"}</span>` +
          `<span>${c.text}${c.ok ? "" : `<small>${esc(c.why)}</small>`}</span>` +
          `<span class="g24-sr">${c.ok ? "passes" : "needs work"}</span></li>`).join("");
        const good = r.checks.filter((c) => c.ok).length;
        const summary = good === r.checks.length
          ? "All " + good + " checks pass: this page follows the man conventions."
          : good + " of " + r.checks.length + " checks pass.";
        if (summary !== lastSummary) { stEl.textContent = summary; lastSummary = summary; }
      }
      const schedule = () => {
        if (pending) return;
        pending = 1;
        if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(draw);
        else setTimeout(draw, 16);
      };
      ta.addEventListener("input", schedule);
      ta.addEventListener("keydown", (e) => {
        // Tab inserts nothing useful in troff; let it move focus (keyboard users need that).
        if (e.key === "Escape") ta.blur();
      });
      host.querySelectorAll("[data-p]").forEach((b) => {
        b.addEventListener("click", () => {
          host.querySelectorAll("[data-p]").forEach((x) => {
            const on = x === b;
            x.classList.toggle("on", on);
            x.setAttribute("aria-pressed", on ? "true" : "false");
          });
          ta.value = presets[b.dataset.p] || "";
          draw();
        });
      });
      ta.value = SAMPLE_PAGE;
      draw();
    },
  });

  /* ---- lab: GNU terminal, stage 12 ------------------------------- */
  const D24 = "/home/learner/doclab/";
  const GREET_TYPO = String.raw`.TH GREET 1 "December 2026" "greet 1.0" "User Commands"
.SH NAME
greet \- print a friendly greeting
.SH SYNOPSYS
.B greet
[\fB\-n\fR \fINAME\fR]
.SH DESCRIPTION
.B greet
prints a greeting on standard output.
.SH OPTIONS
.TP
.BI \-n " NAME"
Greet
.I NAME
instead of the whole world.
.SH SEE ALSO
.BR echo (1)
`;
  const GUIDE_TEXI = String.raw`\input texinfo
@setfilename guide.info
@settitle Greet Guide

@node Top
@top Greet

This manual explains @command{greet}.

@menu
* Invoking::   Command-line options.
@end menu

@node Invoking
@chapter Invoking greet

Run @code{greet -n Ada} to greet Ada.

@bye
`;
  L.push({
    at: 12,
    title: "Try it in the GNU terminal: documents & printing",
    blurb:
      "A shell in your browser with practice files in `~/doclab`: a man page with a mistake in " +
      "it, a C file and a small Texinfo manual. `groff`, `enscript`, `gs` and `makeinfo` here are " +
      "small in-browser versions of the real programs, and every quest is checked against what your command printed or left " +
      "on disk, so any command that gets the right result counts.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-24",
        cwd: "/home/learner/doclab",
        intro:
          "Practice files for stage 12 are here in ~/doclab: greet.1 (a man page),\n" +
          "hello.c and guide.texi. Try: ls, then cat greet.1\n",
        files: {
          [D24 + "greet.1"]: GREET_TYPO,
          [D24 + "hello.c"]: "#include <stdio.h>\n\nint main(void)\n{\n  puts(\"hello, world\");\n  return 0;\n}\n",
          [D24 + "guide.texi"]: GUIDE_TEXI,
        },
        quests: [
          {
            id: "sections",
            title: "Find the sections",
            goal: "Print only the section-heading lines of `greet.1`: the lines that start with `.SH`.",
            hint: "`grep` with a pattern anchored at the start of the line. A dot means \"any character\" in a regex, so escape it.",
            solution: "grep '^\\.SH' greet.1",
            check: (r) => sameLines(outOf(r),
              ".SH NAME\n.SH SYNOPSYS\n.SH DESCRIPTION\n.SH OPTIONS\n.SH SEE ALSO"),
          },
          {
            id: "typo",
            title: "Fix the typo",
            goal: "One heading is misspelled: `SYNOPSYS`. Fix it to `SYNOPSIS` in the file itself.",
            hint: "`sed -i` edits a file in place; `s/old/new/` replaces.",
            solution: "sed -i 's/SYNOPSYS/SYNOPSIS/' greet.1",
            check: (r, sh) => {
              const t = readF(sh, D24 + "greet.1");
              return t != null && /^\.SH SYNOPSIS$/m.test(t) && !/SYNOPSYS/.test(t) && /^\.TH GREET 1/m.test(t);
            },
          },
          {
            id: "render",
            title: "Render the page",
            goal: "Format `greet.1` for the terminal with the man macros, the way `man` does.",
            hint: "`nroff -man FILE`, or `groff -man -Tutf8 FILE`. (`man ./greet.1` reads a file on a real system; this sandbox's `man` only knows installed pages.)",
            solution: "nroff -man greet.1",
            check: (r) => traceHas(r, ["nroff", "groff", "man"]) &&
              /^\s*SYNOPSIS\s*$/m.test(plain(outOf(r))) && /greet\s+[-\u2010\u2212]\s+print a friendly/.test(plain(outOf(r))),
          },
          {
            id: "enscript",
            title: "Source code to PostScript",
            goal: "Turn `hello.c` into a PostScript file called `hello.ps` with GNU Enscript. Don't send it to a printer!",
            hint: "`enscript -p OUTPUT INPUT`; `--highlight=c` is a nice extra.",
            solution: "enscript --highlight=c -p hello.ps hello.c",
            check: (r, sh) => {
              const t = readF(sh, D24 + "hello.ps");
              return t != null && /^%!PS/.test(t) && traceHas(r, ["enscript", "a2ps"]);
            },
          },
          {
            id: "gs",
            title: "PostScript to PDF",
            goal: "Use Ghostscript's `pdfwrite` device to convert `hello.ps` into `hello.pdf`.",
            hint: "`gs -q -dBATCH -dNOPAUSE -sDEVICE=... -sOutputFile=... INPUT`",
            solution: "gs -q -dBATCH -dNOPAUSE -sDEVICE=pdfwrite -sOutputFile=hello.pdf hello.ps",
            check: (r, sh) => {
              const t = readF(sh, D24 + "hello.pdf");
              return t != null && /^%PDF-/.test(t) && traceHas(r, ["gs", "ghostscript", "ps2pdf"]);
            },
          },
          {
            id: "info",
            title: "Build the Info manual",
            goal: "Compile `guide.texi` with Texinfo into `guide.info` (or print it as plain text).",
            hint: "`makeinfo FILE.texi` writes the file named by `@setfilename`; `makeinfo --plaintext` prints text instead.",
            solution: "makeinfo guide.texi",
            check: (r, sh) => /Invoking greet/.test(readF(sh, D24 + "guide.info") || "") ||
              (traceHas(r, ["makeinfo", "texi2any"]) && /Invoking greet/.test(outOf(r))),
          },
        ],
      });
    },
  });

  /* ---------------------------------------------------------------
     The GNU system stack (stage 13)
     --------------------------------------------------------------- */
  // fallback names and summaries when the atlas (window.GNU_ATLAS) is absent
  const PKG = {
    gnuboot: ["GNU Boot", "Free boot firmware, built on coreboot, for some older computers."],
    grub: ["GNU GRUB", "The boot loader: shows the boot menu and loads the kernel."],
    "linux-libre": ["GNU Linux-libre", "The Linux kernel with the parts that have no source code removed."],
    hurd: ["GNU Hurd", "GNU's own kernel: a set of servers running on GNU Mach."],
    gnumach: ["GNU Mach", "The microkernel the Hurd runs on."],
    mig: ["GNU MIG", "The Mach Interface Generator: writes the message-passing code for Mach."],
    libc: ["The GNU C Library", "The C library: the interface between programs and the kernel."],
    readline: ["GNU Readline", "Line editing and history for interactive programs such as bash."],
    ncurses: ["GNU ncurses", "Full-screen text interfaces in a terminal."],
    gmp: ["GNU MP", "Arithmetic on numbers of any size."],
    gnulib: ["Gnulib", "Portability code shared, as source, by GNU packages."],
    shepherd: ["GNU Shepherd", "A service manager and init system written in Guile Scheme."],
    mcron: ["GNU mcron", "A cron replacement written in Guile."],
    bash: ["GNU Bash", "The shell."],
    coreutils: ["GNU Coreutils", "ls, cp, mv, cat, sort and about a hundred more basic tools."],
    findutils: ["GNU Findutils", "find, xargs and locate."],
    grep: ["GNU grep", "Search text for lines that match a pattern."],
    sed: ["GNU sed", "The stream editor."],
    gawk: ["GNU Awk", "The awk language for processing columns of text."],
    tar: ["GNU tar", "Create and extract archives."],
    gzip: ["GNU Gzip", "Compress and decompress files."],
    diffutils: ["GNU Diffutils", "diff, cmp and sdiff: compare files."],
    gcc: ["GNU Compiler Collection", "Compilers for C, C++, Fortran, Ada, Go and more."],
    binutils: ["GNU Binutils", "The assembler, the linker and tools for object files."],
    make: ["GNU Make", "Rebuild only what changed, from a Makefile."],
    gdb: ["GDB", "The GNU debugger."],
    autoconf: ["GNU Autoconf", "Writes the configure scripts of GNU packages."],
    automake: ["GNU Automake", "Writes portable Makefiles for GNU packages."],
    gettext: ["GNU gettext", "Translate a program's messages into other languages."],
    texinfo: ["GNU Texinfo", "The documentation format of GNU manuals."],
    emacs: ["GNU Emacs", "The extensible editor."],
    gimp: ["GIMP", "The GNU Image Manipulation Program."],
    gnucash: ["GnuCash", "Personal and small-business accounting."],
    gnupg: ["GNU Privacy Guard", "Encryption and signatures with OpenPGP."],
    icecat: ["GNU IceCat", "A web browser based on Firefox, with non-free parts removed."],
    lilypond: ["GNU LilyPond", "Music engraving from text."],
    guix: ["GNU Guix", "A functional package manager and a complete GNU system."],
    gnustandards: ["GNU Coding Standards", "How GNU programs should be written, documented and released."],
  };
  const LAYERS = [
    {
      id: "apps", title: "Desktop & applications", short: "GNOME · Emacs · GIMP · GnuCash · IceCat",
      what: "The programs people open: a desktop, an editor, image and office tools, a browser. GNOME " +
        "began in 1997 as part of the GNU Project. GNU Emacs, from 1985, is still one of GNU's pillars.",
      fedora: "Fedora Workstation uses GNOME. Emacs, GIMP and GnuCash are a `dnf install` away; IceCat is packaged by the fully free distributions.",
      gnu: ["emacs", "gimp", "gnucash", "icecat", "gnupg", "lilypond"],
      not: "Firefox, LibreOffice, Vim and most other apps are free software but not GNU packages.",
    },
    {
      id: "tool", title: "Toolchain", short: "gcc · binutils · make · gdb · autoconf",
      what: "The tools that build every other layer from source: compile (GCC), assemble and link " +
        "(Binutils), rebuild what changed (Make), debug (GDB), and configure for each system " +
        "(Autoconf, Automake, Libtool). GCC itself first came out in 1987.",
      fedora: "`sudo dnf install gcc make gdb autoconf automake` gives you the same toolchain the distribution is built with.",
      gnu: ["gcc", "binutils", "make", "gdb", "autoconf", "automake", "gettext", "texinfo", "gnustandards"],
      not: "LLVM and Clang are a separate, non-GNU compiler family.",
    },
    {
      id: "user", title: "Core userland", short: "bash · coreutils · grep · sed · gawk · tar",
      what: "The shell and the hundred-odd small commands this whole course has used. They are what " +
        "makes a computer running Linux feel like a GNU system.",
      fedora: "All GNU on Fedora: `rpm -qf /usr/bin/ls` says coreutils, and `uname -o` says GNU/Linux.",
      gnu: ["bash", "coreutils", "findutils", "grep", "sed", "gawk", "tar", "gzip", "diffutils"],
      not: "Distributions such as Alpine use BusyBox and musl instead, so they are Linux but not GNU/Linux.",
    },
    {
      id: "init", title: "Init & services", short: "GNU Shepherd (Fedora: systemd)",
      what: "Process number 1, started by the kernel. It starts every service (network, logging, " +
        "the login screen) and restarts them when they fail.",
      fedora: "Fedora uses systemd, which is free software but not GNU. Guix System uses the GNU Shepherd, controlled with `herd`.",
      gnu: ["shepherd", "mcron"],
      not: "systemd, OpenRC and runit are not GNU packages.",
    },
    {
      id: "libc", title: "GNU C Library", short: "glibc · plus readline, ncurses, GMP",
      what: "Every program calls the C library to open files, allocate memory, print, look up host " +
        "names and handle languages; it turns those calls into system calls to the kernel. On the " +
        "Hurd it turns them into messages to Hurd servers instead. Its LGPL license lets programs " +
        "under any license link to it. Libraries such as Readline and ncurses sit on top of it.",
      fedora: "`ldd --version` prints its version. Gnulib, GNU's portability library, fills the gaps on systems whose C library lacks something.",
      gnu: ["libc", "readline", "ncurses", "gmp", "gnulib"],
      not: "musl (Alpine) and Bionic (Android) are other C libraries for Linux.",
    },
    {
      id: "kern", title: "Kernel", short: "Linux-libre · or GNU Hurd on GNU Mach",
      what: "Runs programs, manages memory and drives the hardware. Most GNU systems use Linux. GNU's " +
        "own kernel, the Hurd, is a set of servers (file systems, network, processes) on the GNU " +
        "Mach microkernel, talking through messages whose code MIG generates. GNU Linux-libre is " +
        "Linux with the parts that have no source code removed.",
      fedora: "Fedora ships the Linux kernel with non-free firmware files in `/lib/firmware`. Debian GNU/Hurd lets you try the Hurd in a virtual machine.",
      gnu: ["linux-libre", "hurd", "gnumach", "mig"],
      not: "Linux itself (by Linus Torvalds, 1991) is not a GNU package, though it uses the GNU GPL version 2.",
    },
    {
      id: "boot", title: "Boot loader", short: "GRUB",
      what: "Runs after the firmware: shows the boot menu, then loads the kernel and the initial RAM " +
        "disk into memory and jumps to it. GRUB can boot Linux, the Hurd and other systems.",
      fedora: "Fedora uses GRUB 2; its commands are named `grub2-*`, for example `grub2-editenv list`. GRUB's graphical menu uses a font made from GNU Unifont.",
      gnu: ["grub"],
      not: "systemd-boot and rEFInd are other boot loaders.",
    },
    {
      id: "hw", title: "Hardware & firmware", short: "CPU · memory · disks · firmware",
      what: "The machine and the first code it runs at power-on: the firmware (UEFI or BIOS), which " +
        "checks the hardware and starts the boot loader. Usually that firmware is proprietary. GNU " +
        "Boot is a free replacement, built on coreboot, for a list of supported older computers.",
      fedora: "Most PCs use the maker's UEFI firmware. `sudo dmidecode -t bios` shows which.",
      gnu: ["gnuboot"],
      not: "UEFI firmware from PC makers, and coreboot itself, are not GNU packages.",
    },
  ];
  const GUIX = {
    id: "guix", title: "GNU Guix", short: "builds and installs every layer above the firmware",
    what: "A functional package manager: each package is built from a precise recipe, in isolation, " +
      "so the same recipe gives the same result and an upgrade can be rolled back. It runs on top of " +
      "any GNU/Linux distribution, or as Guix System, a whole distribution that uses Linux-libre, the " +
      "Shepherd and GRUB, all configured from one Scheme file.",
    fedora: "Not packaged for Fedora; guix.gnu.org has an installer. Typical commands: `guix install hello`, `guix package --roll-back`, `guix shell python -- python3`.",
    gnu: ["guix"],
    not: "Nix, which inspired Guix, is not a GNU package.",
  };

  const QUIZ = [
    { name: "bash", gnu: true, why: "GNU Bash, the \"Bourne-Again SHell\", has been GNU's shell since 1989." },
    { name: "Vim", gnu: false, why: "Vim is free software by Bram Moolenaar and its community, under its own Vim license. GNU's editors include Emacs, nano and ed." },
    { name: "curl", gnu: false, why: "curl is by Daniel Stenberg and contributors, under an MIT-style license. GNU's downloader is Wget." },
    { name: "Wget", gnu: true, why: "GNU Wget downloads files over HTTP, HTTPS and FTP, and can mirror whole sites." },
    { name: "systemd", gnu: false, why: "systemd is free software under the LGPL, but it is its own project, not a GNU package. GNU's init system is the Shepherd." },
    { name: "GRUB", gnu: true, why: "GNU GRUB, the GRand Unified Bootloader, is the boot loader on most GNU/Linux systems." },
    { name: "nano", gnu: true, why: "GNU nano, the small terminal editor, started as a free clone of Pico and is a GNU package." },
    { name: "OpenSSH", gnu: false, why: "OpenSSH comes from the OpenBSD project, under BSD-style licenses." },
    { name: "Firefox", gnu: false, why: "Firefox is Mozilla's browser, under the Mozilla Public License." },
    { name: "IceCat", gnu: true, why: "GNU IceCat is GNU's version of Firefox, with the non-free parts removed and privacy add-ons included." },
    { name: "Linux (the kernel)", gnu: false, why: "Linux is Linus Torvalds' kernel, released under the GNU GPL version 2 but not part of GNU. GNU Linux-libre is a GNU package." },
    { name: "GIMP", gnu: true, why: "GIMP, the GNU Image Manipulation Program, is a GNU package." },
  ];
  const TIMELINE = [
    ["1983", "27 September: Richard Stallman announces the GNU project, a complete free Unix-like system."],
    ["1985", "The GNU Manifesto is published, GNU Emacs is released and the Free Software Foundation is founded."],
    ["1987", "The first release of GCC, the GNU C Compiler."],
    ["1989", "The first version of the GNU General Public License."],
    ["1991", "GPL version 2 and the Library GPL; Linus Torvalds starts Linux."],
    ["1992", "Linux becomes free software under the GPL: GNU plus Linux is a complete free system."],
    ["2007", "GPL version 3, then the GNU Affero GPL version 3."],
  ];

  function atlasMap() {
    const m = {};
    const A = window.GNU_ATLAS;
    if (Array.isArray(A)) A.forEach((e) => { if (e && e.id) m[String(e.id)] = e; });
    return m;
  }

  L.push({
    at: 13,
    title: "The GNU system stack",
    blurb:
      "An operating system is layers, each standing on the one below. Click (or Tab to and press " +
      "Enter on) any layer to see what it does, which GNU packages live there and what Fedora uses " +
      "instead. Then test yourself: which of these twelve well-known programs are GNU?",
    mount(host) {
      ensureCss();
      const atlas = atlasMap();
      const SVGNS = "http://www.w3.org/2000/svg";
      const idDet = nextId("det"), idQs = nextId("qs");
      const VW = 400, LH = 50, GAP = 6, TOP = 6, SIDE = 40;
      const H = TOP * 2 + LAYERS.length * LH + (LAYERS.length - 1) * GAP;

      host.innerHTML = `
        <div class="g24-stack">
          <div class="g24-map">
            <svg class="g24-svg" viewBox="0 0 ${VW} ${H}" role="group"
              aria-label="The layers of a GNU system, from applications at the top to hardware at the bottom"></svg>
            <p class="g24-hintline">Arrow keys move between layers.</p>
          </div>
          <div class="g24-det" id="${idDet}" aria-live="polite"></div>
        </div>
        <section class="g24-tl" aria-label="GNU timeline">
          <h4 class="g24-h">How GNU came together</h4>
          <ol>${TIMELINE.map((t) => `<li><b>${t[0]}</b><span>${esc(t[1])}</span></li>`).join("")}</ol>
        </section>
        <section class="g24-quiz" aria-labelledby="${idQs}-h">
          <div class="g24-qhead">
            <h4 class="g24-h" id="${idQs}-h">GNU, or not?</h4>
            <p class="g24-score" id="${idQs}" aria-live="polite"></p>
            <button type="button" class="viz-btn g24-reset">Start again</button>
          </div>
          <div class="g24-cards"></div>
        </section>`;

      const svg = host.querySelector(".g24-svg");
      const det = host.querySelector("#" + idDet);
      const mk = (tag, attrs, parent) => {
        const el = document.createElementNS(SVGNS, tag);
        Object.keys(attrs || {}).forEach((k) => el.setAttribute(k, attrs[k]));
        if (parent) parent.appendChild(el);
        return el;
      };
      const groups = [];
      const mainW = VW - 8 - SIDE - 8;
      const all = LAYERS.concat([GUIX]);

      LAYERS.forEach((ly, i) => {
        const y = TOP + i * (LH + GAP);
        const g = mk("g", { class: "g24-layer g24-l-" + ly.id, tabindex: "0", role: "button",
          "aria-pressed": "false", "aria-label": ly.title + ": " + ly.short, "data-k": String(i) }, svg);
        g.style.setProperty("--g24-delay", ((LAYERS.length - 1 - i) * 60) + "ms");
        mk("rect", { x: 8, y: y, width: mainW, height: LH, rx: 8 }, g);
        const t1 = mk("text", { x: 20, y: y + 21, class: "g24-t1" }, g); t1.textContent = ly.title;
        const t2 = mk("text", { x: 20, y: y + 39, class: "g24-t2" }, g); t2.textContent = ly.short;
        groups.push(g);
      });
      // Guix spans from the apps down to the boot loader: it builds and configures all of them.
      {
        const y0 = TOP, y1 = TOP + 6 * (LH + GAP) + LH;
        const x = VW - 8 - SIDE;
        const g = mk("g", { class: "g24-layer g24-l-guix", tabindex: "0", role: "button",
          "aria-pressed": "false", "aria-label": GUIX.title + ": " + GUIX.short, "data-k": String(LAYERS.length) }, svg);
        g.style.setProperty("--g24-delay", "480ms");
        mk("rect", { x: x, y: y0, width: SIDE, height: y1 - y0, rx: 8 }, g);
        const cx = x + SIDE / 2, cy = (y0 + y1) / 2;
        const t = mk("text", { x: cx, y: cy, class: "g24-t1 g24-vert", "text-anchor": "middle",
          transform: "rotate(-90 " + cx + " " + cy + ")" }, g);
        t.textContent = "GNU Guix: builds every layer";
        groups.push(g);
      }
      if (!reducedMotion()) svg.classList.add("g24-anim");

      function pkgItem(id) {
        const a = atlas[id];
        const fb = PKG[id] || [id, ""];
        const name = a && a.name ? a.name : fb[0];
        const sum = a && a.summary ? a.summary : fb[1];
        return `<li><b>${esc(name)}</b>${sum ? ` <span>${codeMd(sum)}</span>` : ""}</li>`;
      }
      const codeMd = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
      function show(k, focus) {
        const ly = all[k];
        groups.forEach((g, j) => {
          const on = j === k;
          g.classList.toggle("is-on", on);
          g.setAttribute("aria-pressed", on ? "true" : "false");
        });
        det.innerHTML = `
          <h4 class="g24-h">${esc(ly.title)}</h4>
          <p>${codeMd(ly.what)}</p>
          <p class="g24-fed"><b>On Fedora:</b> ${codeMd(ly.fedora)}</p>
          <p class="g24-sub">GNU packages on this layer</p>
          <ul class="g24-pk">${ly.gnu.map(pkgItem).join("")}</ul>
          <p class="g24-not">${codeMd(ly.not)}</p>`;
        if (!reducedMotion()) { det.classList.remove("g24-in"); void det.offsetWidth; det.classList.add("g24-in"); }
        if (focus) groups[k].focus();
      }
      groups.forEach((g, k) => {
        g.addEventListener("click", () => show(k, false));
        g.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(k, false); }
          else if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); show(Math.min(all.length - 1, k + 1), true); }
          else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); show(Math.max(0, k - 1), true); }
          else if (e.key === "Home") { e.preventDefault(); show(0, true); }
          else if (e.key === "End") { e.preventDefault(); show(all.length - 1, true); }
        });
      });
      show(2, false);                                        // start on the core userland

      /* quiz */
      const cards = host.querySelector(".g24-cards");
      const score = host.querySelector("#" + idQs);
      const answers = {};
      function drawQuiz() {
        cards.innerHTML = QUIZ.map((q, i) => {
          const a = answers[i];
          const done = a != null;
          const right = done && a === q.gnu;
          return `
          <div class="g24-card${done ? (right ? " g24-right" : " g24-wrong") : ""}" role="group" aria-label="${esc(q.name)}">
            <div class="g24-cname">${esc(q.name)}</div>
            <div class="g24-cbtn">
              <button type="button" class="viz-btn${done && a === true ? (right ? " ok" : " bad") : ""}" data-i="${i}" data-a="1"
                aria-pressed="${done && a === true ? "true" : "false"}" ${done ? "disabled" : ""}>GNU</button>
              <button type="button" class="viz-btn${done && a === false ? (right ? " ok" : " bad") : ""}" data-i="${i}" data-a="0"
                aria-pressed="${done && a === false ? "true" : "false"}" ${done ? "disabled" : ""}>Not GNU</button>
            </div>
            ${done ? `<p class="g24-why"><b>${right ? "Right." : "Not quite."}</b> ${q.gnu ? "A GNU package." : "Not a GNU package."} ${esc(q.why)}</p>` : ""}
          </div>`;
        }).join("");
        const n = Object.keys(answers).length;
        const good = Object.keys(answers).filter((i) => answers[i] === QUIZ[i].gnu).length;
        score.textContent = n === 0 ? "Pick an answer for each program."
          : n < QUIZ.length ? good + " right out of " + n + " answered."
            : "Done: " + good + " of " + QUIZ.length + " right." + (good === QUIZ.length ? " Every one." : "");
      }
      cards.addEventListener("click", (e) => {
        const b = e.target && e.target.closest ? e.target.closest("button[data-i]") : null;
        if (!b || b.disabled) return;
        const i = +b.dataset.i;
        answers[i] = b.dataset.a === "1";
        drawQuiz();
        const card = cards.querySelectorAll(".g24-card")[i];
        const why = card && card.querySelector(".g24-why");
        if (why) { why.setAttribute("tabindex", "-1"); why.focus(); }
      });
      host.querySelector(".g24-reset").addEventListener("click", () => {
        Object.keys(answers).forEach((k) => delete answers[k]);
        drawQuiz();
        const first = cards.querySelector("button");
        if (first) first.focus();
      });
      drawQuiz();
    },
  });

  /* ---- lab: GNU terminal, stage 13 ------------------------------- */
  const D25 = "/home/learner/gnu/";
  // greet-1.0.tar.gz: a real gzip'd tar made with GNU tar (README, NEWS, COPYING), and its SHA-256
  const TGZ_B64 =
    "H4sIAAAAAAACA+2W32/TMBDH8+y/4p6mDS1pEjet1CcGtBUSK9OmgXh0m0tmkdiR7TDy3+OkgWmVtrcWCe7z4vPPs3L53rk0" +
    "iC5MongSHI3YM8+yofUctoOdZDzmGed8GJ/zaRJAFpyA1jphAIL/lPJP/N9/vvn2cbM+Uvxn0+mL8edZ8jz+ScznPICY4n+a" +
    "+IO0UHgDrC7cozC4gE63sBMKDObSOiO3rUOQDoTKJ9pArXNZdH6AtSpHA+4BwaGpLehi6Kw397BGhUZUcNNuK7mDT3KHyiII" +
    "C00/Yh8wh23H+uWr3vvd6B1W2p8qnNTqElD6eQM/0FjfB/7bwXjaJWjDzoXrL2xAN/2mC3/LDirhnvZFLCBe1/9m+fXuePn/" +
    "Nf0n8fRQ/zEn/Z+EL6Ou/B8A52mczsIkDePkgrE3sJLGOp8BKhTWp4R9qvAJYLRCBZur6yVJ69/Q/+3y6sP18m/oP52lh/pP" +
    "04T0f7r67+PP2N5sjFTOgvAPAokqr7q92qUqI8betbLKhxQglf9uVbVgANFkp1Uhy9ZX7rMzqMX3p3Zcxtgtinyo27VQrX8T" +
    "PPqyvug7fvvgIEr8mkYbB9u2tOD0ojfCYe4t/hR1U2GkTUnZhiAIgiAIgiAIgiAIgiAIgiAIgiBe5BfI3BPEACgAAA==";
  const TGZ_SHA = "67a25b39b4a3b80cb2821a04ed79fb679234f1a0894aa1dceca5d17c6d81f1d6";
  function b64ToLatin1(b) {
    try { if (typeof atob === "function") return atob(b); } catch (e) { /* fall through */ }
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "", bits = 0, val = 0;
    for (const ch of b) {
      const k = A.indexOf(ch);
      if (k < 0) continue;
      val = (val << 6) | k; bits += 6;
      if (bits >= 8) { bits -= 8; out += String.fromCharCode((val >> bits) & 255); }
    }
    return out;
  }
  const PACKAGES_CSV =
    "name,license,gnu\n" +
    "bash,GPL-3.0-or-later,yes\n" +
    "coreutils,GPL-3.0-or-later,yes\n" +
    "glibc,LGPL-2.1-or-later,yes\n" +
    "curl,curl (MIT-style),no\n" +
    "openssh,BSD-style,no\n" +
    "systemd,LGPL-2.1-or-later,no\n" +
    "wget,GPL-3.0-or-later,yes\n" +
    "vim,Vim,no\n" +
    "gnupg2,GPL-3.0-or-later,yes\n" +
    "nextcloud-server,AGPL-3.0-or-later,no\n" +
    "linux,GPL-2.0-only,no\n" +
    "emacs,GPL-3.0-or-later,yes\n" +
    "grub2,GPL-3.0-or-later,yes\n" +
    "firefox,MPL-2.0,no\n" +
    "sudo,ISC,no\n";
  const FREEDOMS =
    "Freedom 2: give copies to others, so you can help your neighbor.\n" +
    "Freedom 0: run the program as you wish, for any purpose.\n" +
    "Freedom 3: give others copies of your changed versions.\n" +
    "Freedom 1: study how the program works and change it (this needs the source code).\n";

  L.push({
    at: 13,
    title: "Try it in the GNU terminal: the GNU system",
    blurb:
      "A shell in your browser with practice files in `~/gnu`: the four freedoms out of order, a " +
      "table of packages and their licenses, and a small release tarball with its checksum file. " +
      "Each quest is checked against what your command printed or left on disk.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-25",
        cwd: "/home/learner/gnu",
        intro:
          "Practice files for stage 13 are here in ~/gnu: freedoms.txt, packages.csv, and\n" +
          "release/ with greet-1.0.tar.gz and SHA256SUMS. Try: ls -R\n",
        files: {
          [D25 + "freedoms.txt"]: FREEDOMS,
          [D25 + "packages.csv"]: PACKAGES_CSV,
          [D25 + "release/greet-1.0.tar.gz"]: { data: b64ToLatin1(TGZ_B64), mode: 0o644 },
          [D25 + "release/SHA256SUMS"]: TGZ_SHA + "  greet-1.0.tar.gz\n",
        },
        quests: [
          {
            id: "uname",
            title: "Name the system",
            goal: "Ask the system for the name of its operating system (not the kernel).",
            hint: "`uname` has an option for the **o**perating system.",
            solution: "uname -o",
            check: (r) => outOf(r).trim() === "GNU/Linux",
          },
          {
            id: "version",
            title: "Whose ls is this?",
            goal: "Print the first line of `ls --version`: it names the package `ls` belongs to.",
            hint: "Pipe it into `head -n 1`.",
            solution: "ls --version | head -n 1",
            check: (r) => /^ls \(GNU coreutils\) \S+$/.test(outOf(r).trim()),
          },
          {
            id: "freedoms",
            title: "The four freedoms, in order",
            goal: "Print `freedoms.txt` sorted, so the freedoms read 0, 1, 2, 3.",
            hint: "`sort` orders lines.",
            solution: "sort freedoms.txt",
            check: (r) => sameLines(outOf(r), lines(FREEDOMS).slice().sort().join("\n")),
          },
          {
            id: "gnulist",
            title: "Which are GNU?",
            goal: "From `packages.csv`, print just the **names** of the packages whose `gnu` column is `yes`.",
            hint: "`awk -F,` splits on commas; `$3` is the third column and `$1` the first.",
            solution: "awk -F, '$3 == \"yes\" { print $1 }' packages.csv",
            check: (r) => sameSet(outOf(r), "bash\ncoreutils\nglibc\nwget\ngnupg2\nemacs\ngrub2"),
          },
          {
            id: "gnulicense",
            title: "GNU license, not GNU",
            goal: "How many packages in `packages.csv` use a GNU license (GPL, LGPL or AGPL) but are **not** GNU packages? Print just the number.",
            hint: "Two `grep`s in a pipe: one for `GPL`, then `-c` to count the lines that end in `,no`.",
            solution: "grep GPL packages.csv | grep -c ',no$'",
            check: (r) => outOf(r).trim() === "3" &&
              traceHas(r, ["grep", "egrep", "awk", "gawk", "wc", "cut", "sed", "sort", "uniq", "datamash"]),
          },
          {
            id: "sha",
            title: "Check the download",
            goal: "In `release/`, check `greet-1.0.tar.gz` against the hash listed in `SHA256SUMS`.",
            hint: "`cd release`, then `sha256sum -c` reads a checksum file and checks each file it names.",
            solution: "cd ~/gnu/release && sha256sum -c SHA256SUMS",
            check: (r) => r.status === 0 && traceHas(r, ["sha256sum"]) && /greet-1\.0\.tar\.gz: OK/.test(outOf(r)),
          },
          {
            id: "untar",
            title: "Unpack the release",
            goal: "Extract `release/greet-1.0.tar.gz` and look for the files every GNU release carries: `README`, `NEWS`, `COPYING`.",
            hint: "`tar -xzf FILE` extracts a gzip-compressed archive into the current folder.",
            solution: "cd ~/gnu/release && tar -xzf greet-1.0.tar.gz && ls greet-1.0",
            check: (r, sh) => {
              const cands = [D25 + "release/greet-1.0/", D25 + "greet-1.0/"];
              try { if (sh && sh.cwd) cands.push(String(sh.cwd).replace(/\/?$/, "/") + "greet-1.0/"); } catch (e) { /* ignore */ }
              return cands.some((d) => {
                const t = readF(sh, d + "NEWS");
                return t != null && /First release/.test(t) && existsF(sh, d + "README") && existsF(sh, d + "COPYING");
              });
            },
          },
        ],
      });
    },
  });
})();
