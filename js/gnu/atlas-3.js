/* GNU package atlas, part 3 (gcc … gnumed). Data only: see the contract in js/gnu. */
(function () {
  const A = (window.GNU_ATLAS = window.GNU_ATLAS || []);
  A.push(
    {
      id: "gcc", name: "GNU Compiler Collection", cat: "dev", tags: ["compiler", "c", "c++", "fortran", "ada", "go"],
      summary: "The GNU Compiler Collection: compilers for C, C++, Fortran, Ada, Go and more, plus their runtime libraries.",
      about: "GCC turns source code into machine code. It started as the GNU C Compiler and now has front ends for C, C++, Objective-C, Fortran, Ada, Go and other languages, sharing one optimizer and many back ends for different processors. It builds the Linux kernel, the GNU C Library and most software in GNU/Linux distributions. Its first release was in 1987.",
      cmds: ["gcc", "g++", "cpp", "gfortran"], try: "gcc -Wall -o hello hello.c && ./hello",
      example: "#include <stdio.h>\nint main(void) {\n  puts(\"Hello, world\");\n  return 0;\n}",
      lang: ["C", "C++"], since: 1987, status: "active",
      fedora: "gcc", brew: "gcc", related: ["binutils", "gdb", "make", "gnat", "libc"], stage: 16, url: "https://www.gnu.org/software/gcc/"
    },
    {
      id: "gcide", name: "GNU Collaborative International Dictionary of English", cat: "doc", tags: ["dictionary", "english", "words"],
      summary: "A free dictionary of English, built from several public-domain and free sources.",
      about: "GCIDE is a large English dictionary that anyone may copy and improve. Much of it comes from the public-domain 1913 edition of Webster's Revised Unabridged Dictionary, with additions from other free sources. It is data, not a program: you read it with a dictionary server and client such as GNU Dico.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "active",
      fedora: null, brew: null, related: ["dico"], stage: null, url: "https://www.gnu.org/software/gcide/"
    },
    {
      id: "gcl", name: "GNU Common Lisp", cat: "lang", tags: ["lisp", "common-lisp", "compiler", "interpreter"],
      summary: "An implementation of Common Lisp that compiles Lisp to native code by way of C.",
      about: "GCL is a Common Lisp system that can compile Lisp functions to native object code and load such modules straight into its running image. It includes a source-level debugger, a garbage collector and an interface to the Tk toolkit for graphical programs. It descends from Kyoto Common Lisp, and the Maxima computer algebra system can be built on it.",
      cmds: ["gcl"], try: "gcl", example: "(defun square (x) (* x x))\n(square 12)", lang: ["C", "Common Lisp"], since: null, status: "active",
      fedora: "gcl", brew: "gcl", related: ["clisp", "emacs"], stage: null, url: "https://www.gnu.org/software/gcl/"
    },
    {
      id: "gcompris", name: "GCompris", cat: "edu", tags: ["children", "education", "games", "learning"],
      summary: "A suite of educational activities for children aged 2 to 10.",
      about: "GCompris offers more than a hundred activities that teach children to use a mouse and keyboard, read, count, do arithmetic and learn some science and geography, plus games such as chess and sudoku. It is used at home and in schools in many languages. Today it is developed within the KDE community and built with the Qt toolkit.",
      cmds: ["gcompris-qt"], try: null, example: null, lang: ["C++", "QML"], since: null, status: "active",
      fedora: "gcompris-qt", brew: null, related: ["gnubik", "glean"], stage: null, url: "https://www.gnu.org/software/gcompris/"
    },
    {
      id: "gdb", name: "GDB, the GNU Debugger", cat: "dev", tags: ["debugger", "breakpoints", "c", "c++"],
      summary: "The GNU debugger: watch a program run, stop it at breakpoints, inspect its variables and find out why it crashed.",
      about: "GDB lets you run a program step by step, stop it where you choose, print and change its variables, and look at the call stack after a crash. It works with C, C++, Ada, Fortran, Go, Rust and other languages, and can debug programs on another machine through `gdbserver`. Richard Stallman wrote the first version in 1986.",
      cmds: ["gdb", "gdbserver"], try: "gcc -g -o hello hello.c && gdb ./hello", example: null, lang: ["C", "C++"], since: 1986, status: "active",
      fedora: "gdb", brew: "gdb", related: ["gcc", "binutils", "ddd"], stage: 16, url: "https://www.gnu.org/software/gdb/"
    },
    {
      id: "gdbm", name: "GNU dbm", cat: "lib", tags: ["database", "key-value", "hash", "library"],
      summary: "A library for storing key/value pairs in a hashed database file, compatible with the Unix dbm interfaces.",
      about: "GDBM keeps a simple database in one file: you store and fetch values by key, quickly, without a database server. It also offers the traditional Unix dbm and ndbm interfaces for older programs. Languages such as Python and Perl use it for their dbm modules, and `gdbmtool` lets you open and edit a database by hand.",
      cmds: ["gdbmtool", "gdbm_dump", "gdbm_load"], try: null,
      example: "GDBM_FILE db = gdbm_open(\"test.db\", 0, GDBM_WRCREAT, 0644, NULL);\ndatum k = { \"name\", 4 }, v = { \"gnu\", 3 };\ngdbm_store(db, k, v, GDBM_REPLACE);\ngdbm_close(db);",
      lang: ["C"], since: null, status: "active",
      fedora: "gdbm", brew: "gdbm", related: ["recutils"], stage: null, url: "https://www.gnu.org/software/gdbm/"
    },
    {
      id: "gengen", name: "GNU Gengen", cat: "dev", tags: ["code-generation", "templates", "c", "c++"],
      summary: "Generates text-generator functions from templates with parameters, for use in C and C++ programs.",
      about: "With Gengen you write a template file with named parameters, and Gengen turns it into a C or C++ function that fills in those parameters at run time and returns the finished text. It is useful when a program must write out code or other text with a fixed shape. Gengetopt uses it to produce its option parsers.",
      cmds: ["gengen"], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gengetopt"], stage: null, url: "https://www.gnu.org/software/gengen/"
    },
    {
      id: "gengetopt", name: "GNU Gengetopt", cat: "dev", tags: ["command-line", "options", "getopt", "code-generation"],
      summary: "Writes a C function that parses a program's command-line options from a short description file.",
      about: "You list your options in a `.ggo` file and Gengetopt generates C code that parses them with `getopt_long`, in both short (`-h`) and long (`--help`) forms as the GNU coding standards ask. It also writes the `--help` and `--version` output for you. This saves a lot of repetitive code in programs with many options. Its last release, 2.23, came out in 2019.",
      cmds: ["gengetopt"], try: "gengetopt --input=cmdline.ggo",
      example: "package \"hello\"\nversion \"1.0\"\noption \"name\" n \"Who to greet\" string optional",
      lang: ["C++"], since: null, status: "inactive",
      fedora: "gengetopt", brew: "gengetopt", related: ["gengen", "help2man", "gnustandards"], stage: null, url: "https://www.gnu.org/software/gengetopt/"
    },
    {
      id: "gettext", name: "GNU gettext", cat: "dev", tags: ["i18n", "translation", "localization", "po-files"],
      summary: "Tools and a runtime library that let programs show their messages in the user's language.",
      about: "Gettext is how most free software gets translated. `xgettext` pulls marked strings out of the source code into a template, translators fill in `.po` files for their language, `msgfmt` compiles them, and at run time the program looks up each message in the user's language. Most GNU packages use it.",
      cmds: ["xgettext", "msgfmt", "msgmerge", "msginit", "gettext", "ngettext", "envsubst"], try: "xgettext -k_ -o hello.pot hello.c",
      example: "#include <libintl.h>\n#define _(s) gettext(s)\nprintf(_(\"Hello, world!\\n\"));",
      lang: ["C"], since: null, status: "active",
      fedora: "gettext", brew: "gettext", related: ["glibc", "autoconf", "automake"], stage: 18, url: "https://www.gnu.org/software/gettext/"
    },
    {
      id: "gforth", name: "Gforth", cat: "lang", tags: ["forth", "interpreter", "stack", "vmgen"],
      summary: "A fast, portable implementation of the Forth programming language.",
      about: "Gforth runs Forth, a small stack-based language long used in embedded systems and firmware. Its interactive interpreter has command history and completion, and it ships an Emacs mode for editing Forth code. It also includes vmgen, a tool for generating fast virtual machine interpreters.",
      cmds: ["gforth", "vmgen"], try: "gforth -e '2 3 + . cr bye'", example: ": square ( n -- n*n ) dup * ;\n7 square .", lang: ["C", "Forth"], since: null, status: "active",
      fedora: "gforth", brew: "gforth", related: ["emacs"], stage: 26, url: "https://www.gnu.org/software/gforth/"
    },
    {
      id: "ggradebook", name: "GNU Gradebook", cat: "edu", tags: ["teachers", "grades", "school"],
      summary: "A graphical program for teachers to keep track of student grades.",
      about: "GNU Gradebook lets a teacher record students, assignments and scores and work out final grades. It supports several grading styles, including American letter grades (A to F) and European numeric scales. It has seen no new releases in many years.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gcompris"], stage: null, url: "https://www.gnu.org/software/ggradebook/"
    },
    {
      id: "ghostscript", name: "GNU Ghostscript", cat: "doc", tags: ["postscript", "pdf", "printing", "rendering"],
      summary: "An interpreter for PostScript and PDF that renders pages to screens, printers and image files.",
      about: "Ghostscript reads PostScript and PDF files and draws them: as images, as new PDF files, or in the formats many printers understand. Print systems and document viewers rely on it, and scripts such as `ps2pdf` wrap it. GNU Ghostscript was the GPL-licensed edition; Linux distributions now ship Artifex's AGPL-licensed Ghostscript, which works the same way.",
      cmds: ["gs", "ps2pdf", "pdf2ps"], try: "ps2pdf report.ps report.pdf", example: null, lang: ["C"], since: null, status: "inactive",
      fedora: "ghostscript", brew: "ghostscript", related: ["gv", "groff", "a2ps", "enscript"], stage: 24, url: "https://www.gnu.org/software/ghostscript/"
    },
    {
      id: "gift", name: "GNU Image-Finding Tool", cat: "media", tags: ["images", "search", "retrieval"],
      summary: "A content-based image retrieval system: find pictures that look like an example picture.",
      about: "GIFT searches a collection of images by their content rather than by file names or tags: you give it an example image and it returns images that look similar. It includes a tool to index whole directory trees of pictures. It came out of university research and has not been updated in many years.",
      cmds: [], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gimp"], stage: null, url: "https://www.gnu.org/software/gift/"
    },
    {
      id: "gimp", name: "GIMP", cat: "media", tags: ["images", "photo", "painting", "graphics"],
      summary: "The GNU Image Manipulation Program, for photo retouching, image composition and digital painting.",
      about: "GIMP edits raster images: retouch photos, combine layers, paint, and convert between image formats. Plugins and scripts in Scheme and Python extend it, and it can run batch jobs without opening a window. GTK, the toolkit behind GNOME, was first written for GIMP. GIMP 3.0 came out in 2025.",
      cmds: ["gimp"], try: null, example: null, lang: ["C"], since: null, status: "active",
      fedora: "gimp", brew: null, related: ["gift", "guile"], stage: null, url: "https://www.gnu.org/software/gimp/"
    },
    {
      id: "glean", name: "GNU Glean", cat: "edu", tags: ["self-study", "flashcards", "guile"],
      summary: "A modular self-study system, more flexible than plain flash cards, run from the Guile REPL.",
      about: "Glean lets learners define subjects and the activities used to study them, and keeps track of progress. It currently has a text interface inside the Guile read-eval-print loop (REPL) and an experimental web interface. It is written in Guile Scheme and is still early in development.",
      cmds: [], try: null, example: null, lang: ["Scheme"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["guile", "gcompris"], stage: null, url: "https://www.gnu.org/software/glean/"
    },
    {
      id: "global", name: "GNU GLOBAL", cat: "dev", tags: ["tags", "source-navigation", "cross-reference"],
      summary: "A source code tagging system that finds where functions and variables are defined and used.",
      about: "GLOBAL indexes a source tree so you can jump to a definition or list every place a name is used, from the shell, from editors such as Emacs and Vim, or in a browser. `gtags` builds the index, `global` queries it, and `htags` makes a browsable HTML version of the code. It helps most in large, deeply nested projects.",
      cmds: ["gtags", "global", "htags"], try: "gtags && global -x main", example: null, lang: ["C"], since: null, status: "active",
      fedora: "global", brew: "global", related: ["idutils", "cflow", "emacs"], stage: 18, url: "https://www.gnu.org/software/global/"
    },
    {
      id: "glpk", name: "GNU Linear Programming Kit", cat: "sci", tags: ["optimization", "linear-programming", "mip", "mathprog"],
      summary: "A C library and a solver for linear and mixed integer programming problems.",
      about: "GLPK finds the best value of a linear objective under linear constraints, the kind of problem behind scheduling, routing and resource planning. You can call it from C or write models in GNU MathProg, a subset of the AMPL modeling language, and solve them with the stand-alone `glpsol` program. Fedora puts `glpsol` in the `glpk-utils` package.",
      cmds: ["glpsol"], try: "glpsol --math model.mod",
      example: "var x >= 0;\nvar y >= 0;\nmaximize z: 3*x + 2*y;\ns.t. limit: x + y <= 4;\nend;",
      lang: ["C"], since: null, status: "active",
      fedora: "glpk", brew: "glpk", related: ["gsl", "octave"], stage: 26, url: "https://www.gnu.org/software/glpk/"
    },
    {
      id: "gmediaserver", name: "GNU MediaServer", cat: "media", tags: ["upnp", "media-server", "streaming"],
      summary: "A UPnP media server that shares audio and video files with players on the local network.",
      about: "GMediaServer runs in the background and offers a directory of audio and video files to network media players that speak UPnP (Universal Plug and Play). It is a small command-line program with no graphical interface. It has not had a release in many years.",
      cmds: ["gmediaserver"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null, url: "https://www.gnu.org/software/gmediaserver/"
    },
    {
      id: "gmp", name: "GNU Multiple Precision Arithmetic Library", cat: "lib", tags: ["bignum", "arithmetic", "math", "integers"],
      summary: "A fast library for arithmetic on integers, fractions and floating-point numbers of any size.",
      about: "GMP does arithmetic with numbers as large as memory allows, on signed integers, rational numbers and floating-point numbers. It is heavily optimized, with hand-written assembly for many processors. GCC needs it (with MPFR and MPC) to build, and cryptography tools and computer algebra systems use it.",
      cmds: [], try: null,
      example: "mpz_t n;\nmpz_init(n);\nmpz_ui_pow_ui(n, 2, 100);   /* n = 2^100 */\ngmp_printf(\"%Zd\\n\", n);\nmpz_clear(n);",
      lang: ["C", "Assembly"], since: null, status: "active",
      fedora: "gmp", brew: "gmp", related: ["mpfr", "mpc", "gcc", "guile"], stage: 26, url: "https://www.gnu.org/software/gmp/"
    },
    {
      id: "gnash", name: "Gnash", cat: "media", tags: ["flash", "swf", "player"],
      summary: "A free player for Adobe Flash (SWF) movies, as a standalone program and a browser plugin.",
      about: "Gnash plays SWF files, the format of Flash animations and games, supporting version 7 and parts of versions 8 and 9. It could use several audio and video back ends. Flash has since been retired by browsers and by Adobe, and Gnash has not had a release in many years.",
      cmds: ["gnash"], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null, url: "https://www.gnu.org/software/gnash/"
    },
    {
      id: "gnat", name: "GNAT", cat: "lang", tags: ["ada", "compiler", "gcc"],
      summary: "The GNU Ada compiler, built into GCC.",
      about: "GNAT compiles Ada, a language designed for large, long-lived and safety-critical programs such as those in aviation and rail. It is the Ada front end of GCC and is released with it, so it shares GCC's optimizer and back ends. `gnatmake` compiles a program and everything it depends on in one step.",
      cmds: ["gnatmake", "gnat"], try: "gnatmake hello.adb",
      example: "with Ada.Text_IO;\nprocedure Hello is\nbegin\n   Ada.Text_IO.Put_Line (\"Hello, world\");\nend Hello;",
      lang: ["Ada", "C"], since: null, status: "active",
      fedora: "gcc-gnat", brew: null, related: ["gcc", "gdb"], stage: 26, url: "https://www.gnu.org/software/gnat/"
    },
    {
      id: "gnats", name: "GNATS", cat: "dev", tags: ["bug-tracking", "issues", "problem-reports"],
      summary: "A set of tools for tracking bugs and other problem reports in a shared database.",
      about: "GNATS stores problem reports in a database that can be queried and edited from the command line, from Emacs or, most often, from the Gnatsweb web interface. Reports can also arrive by email. It was used by many free software projects, including GCC, before newer bug trackers took over.",
      cmds: ["send-pr", "query-pr", "edit-pr"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gnatsweb"], stage: null, url: "https://www.gnu.org/software/gnats/"
    },
    {
      id: "gnatsweb", name: "Gnatsweb", cat: "web", tags: ["bug-tracking", "web", "gnats"],
      summary: "The web interface for the GNATS bug-tracking system.",
      about: "Gnatsweb lets people submit, search and edit GNATS problem reports from a web browser instead of the command line. It is a CGI program that talks to a GNATS server. It is part of the GNATS project and shares its status.",
      cmds: [], try: null, example: null, lang: ["Perl"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gnats"], stage: null, url: "https://www.gnu.org/software/gnatsweb/"
    },
    {
      id: "gnowsys", name: "GNOWSYS", cat: "edu", tags: ["knowledge", "semantic", "web", "django"],
      summary: "Gnowledge Networking and Organizing System: a web server for building knowledge networks together.",
      about: "GNOWSYS is a server for collaboratively creating networks of knowledge, linking concepts and resources so they can be browsed and organized. It is written in Python with the Django web framework. Its Savannah page lists it as alpha software.",
      cmds: [], try: null, example: null, lang: ["Python"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null, url: "https://www.gnu.org/software/gnowsys/"
    },
    {
      id: "gnu-c-manual", name: "The GNU C Reference Manual", cat: "doc", tags: ["c", "manual", "reference"],
      summary: "A reference manual for the C language as implemented by GCC.",
      about: "This manual describes the constructs of the C language, including GNU extensions, as GCC compiles them. It is a reference, not a tutorial, and it does not cover library functions; those are documented in the GNU C Library manual.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gcc", "libc", "c-intro-and-ref"], stage: null, url: "https://www.gnu.org/software/gnu-c-manual/"
    },
    {
      id: "gnu-crypto", name: "GNU Crypto", cat: "sec", tags: ["java", "cryptography", "library"],
      summary: "Free implementations of cryptographic algorithms and tools in Java.",
      about: "GNU Crypto aimed to provide correct, versatile implementations of ciphers, hashes and other cryptographic building blocks for Java programmers. It was written to support free Java implementations, and its code was folded into GNU Classpath. It is no longer developed on its own.",
      cmds: [], try: null, example: null, lang: ["Java"], since: null, status: "decommissioned",
      fedora: null, brew: null, related: ["classpath"], stage: null, url: "https://www.gnu.org/software/gnu-crypto/"
    },
    {
      id: "gnu-pw-mgr", name: "GNU Password Manager", cat: "sec", tags: ["passwords", "security", "cli"],
      summary: "Rebuilds hard passwords on demand from a phrase you remember, instead of storing them.",
      about: "gnu-pw-mgr does not keep a vault of passwords. You type a remembered transformation of a site's name or address, and it combines that with a secret seed to produce the same password and user name hint every time. That limits what an attacker can steal from your computer.",
      cmds: ["gnu-pw-mgr"], try: null, example: null, lang: ["C"], since: null, status: "active",
      fedora: null, brew: null, related: ["gnupg"], stage: null, url: "https://www.gnu.org/software/gnu-pw-mgr/"
    },
    {
      id: "gnuae", name: "GnuAE", cat: "sci", tags: ["solar", "wind", "electrical", "off-grid"],
      summary: "A GTK program for designing solar and wind powered homes that follow the US National Electrical Code.",
      about: "GnuAE (Alternative Energy) helps plan photovoltaic and wind power systems for houses. Its database of parts and average prices lets you compare the cost of different choices, and it helps size the wiring to meet the National Electrical Code (NEC), with a built-in NEC calculator. Its Savannah page says it is looking for a co-maintainer.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gnucap"], stage: null, url: "https://www.gnu.org/software/gnuae/"
    },
    {
      id: "gnuastro", name: "GNU Astronomy Utilities", cat: "sci", tags: ["astronomy", "fits", "images", "data-analysis"],
      summary: "Command-line programs and a library for working with astronomical images and tables.",
      about: "Gnuastro is a set of programs, all starting with `ast`, that read, crop, combine, measure and convert astronomical data, mostly in the FITS format used by observatories. Examples are `astfits` to inspect FITS files, `astcrop` to cut regions and `astnoisechisel` to detect faint objects. Its functions are also available as a C library.",
      cmds: ["astfits", "asttable", "astcrop", "astarithmetic", "astnoisechisel"], try: "astfits image.fits", example: null, lang: ["C"], since: null, status: "active",
      fedora: "gnuastro", brew: "gnuastro", related: ["gsl"], stage: null, url: "https://www.gnu.org/software/gnuastro/"
    },
    {
      id: "gnubatch", name: "GNUbatch", cat: "admin", tags: ["batch", "scheduling", "jobs"],
      summary: "A batch scheduler that runs jobs at set times or after other jobs finish, across networked machines.",
      about: "GNUbatch runs computing jobs at given dates and times or when the jobs they depend on have completed. Jobs can run on any number of processors shared across a network, with full access control over who may run or change them. It has not been updated in many years.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: ["mcron"], stage: null, url: "https://www.gnu.org/software/gnubatch/"
    },
    {
      id: "gnubg", name: "GNU Backgammon", cat: "games", tags: ["backgammon", "board-game", "neural-network"],
      summary: "Plays, analyzes and teaches backgammon, with a strong neural-network evaluation engine.",
      about: "GNU Backgammon plays backgammon well enough to challenge expert players, and it can analyze your games to show mistakes. Its evaluation engine is based on artificial neural networks. It has a 3D graphical board as well as a plain text interface for the terminal.",
      cmds: ["gnubg"], try: "gnubg -t", example: null, lang: ["C"], since: null, status: "active",
      fedora: "gnubg", brew: null, related: ["gnugo", "chess"], stage: null, url: "https://www.gnu.org/software/gnubg/"
    },
    {
      id: "gnubiff", name: "GNUbiff", cat: "net", tags: ["email", "notification", "pop3", "imap"],
      summary: "Checks your mailboxes and tells you when new mail arrives.",
      about: "GNUbiff watches several mailboxes at once, over POP3 and IMAP or in local MH and mbox files, and shows a notice when new messages come in. It uses GTK for its pop-ups and could integrate with the GNOME desktop. It has not had a release in many years.",
      cmds: ["gnubiff"], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["mailutils"], stage: null, url: "https://www.gnu.org/software/gnubiff/"
    },
    {
      id: "gnubik", name: "GNUbik", cat: "games", tags: ["puzzle", "cube", "3d", "guile"],
      summary: "A 3D Rubik's-cube style puzzle you can resize, recolor and script with Guile.",
      about: "GNUbik shows a cube in 3D that you turn until each face has one color. You can change the cube's size (3x3x3 by default), its colors, or put photos on its faces. Scripts written in Guile Scheme can drive it and add new moves to its menus.",
      cmds: ["gnubik"], try: null, example: null, lang: ["C", "Scheme"], since: null, status: "inactive",
      fedora: "gnubik", brew: null, related: ["guile", "gnubg"], stage: null, url: "https://www.gnu.org/software/gnubik/"
    },
    {
      id: "gnuboot", name: "GNU Boot", cat: "core", tags: ["firmware", "bios", "coreboot", "bootloader"],
      summary: "A free boot firmware distribution that starts your hardware and boots the operating system.",
      about: "GNU Boot replaces a computer's proprietary BIOS or UEFI firmware with free software, on the models it supports. It packages coreboot to initialize the hardware, together with payloads such as GRUB or SeaBIOS that load the operating system. Installing it means writing the computer's flash chip, so follow its documentation carefully.",
      cmds: [], try: null, example: null, lang: ["C"], since: null, status: "active",
      fedora: null, brew: null, related: ["grub", "linux-libre"], stage: 25, url: "https://www.gnu.org/software/gnuboot/"
    },
    {
      id: "gnucap", name: "GNU Circuit Analysis Package", cat: "sci", tags: ["electronics", "circuit-simulation", "spice"],
      summary: "A general-purpose electronic circuit simulator for DC, AC, transient and Fourier analysis.",
      about: "Gnucap simulates electronic circuits described in a netlist, much like SPICE, and computes DC operating points, AC frequency response, transient behavior over time and Fourier analysis. Its engine is designed for true mixed-mode simulation of analog and digital parts. It runs as an interactive command-line program.",
      cmds: ["gnucap"], try: "gnucap", example: null, lang: ["C++"], since: null, status: "active",
      fedora: "gnucap", brew: null, related: ["gnuae", "octave"], stage: null, url: "https://www.gnu.org/software/gnucap/"
    },
    {
      id: "gnucash", name: "GnuCash", cat: "office", tags: ["accounting", "finance", "double-entry", "budget"],
      summary: "Personal and small-business accounting software based on double-entry bookkeeping.",
      about: "GnuCash tracks bank accounts, stocks, income and expenses with double-entry accounting, so every transaction balances. It imports QIF, OFX and HBCI data and matches transactions, schedules recurring ones, and also handles invoices, customers and vendors for small businesses. It is a graphical program, with reports written in Scheme.",
      cmds: ["gnucash"], try: null, example: null, lang: ["C", "C++", "Scheme"], since: null, status: "active",
      fedora: "gnucash", brew: null, related: ["guile"], stage: null, url: "https://www.gnu.org/software/gnucash/"
    },
    {
      id: "gnucobol", name: "GnuCOBOL", cat: "lang", tags: ["cobol", "compiler", "business"],
      summary: "A free, modern COBOL compiler that translates COBOL into C and then into native programs.",
      about: "GnuCOBOL, formerly OpenCOBOL, compiles COBOL programs by translating them to C and handing them to a C compiler such as GCC. It implements much of COBOL 85, X/Open COBOL and newer ISO standards, plus many extensions from IBM, Micro Focus and other compilers. That makes it useful for running and moving older business programs.",
      cmds: ["cobc", "cobcrun"], try: "cobc -x hello.cob && ./hello",
      example: "       IDENTIFICATION DIVISION.\n       PROGRAM-ID. HELLO.\n       PROCEDURE DIVISION.\n           DISPLAY \"Hello, world\".\n           STOP RUN.",
      lang: ["C"], since: null, status: "active",
      fedora: "gnucobol", brew: "gnucobol", related: ["gcc", "gmp"], stage: 26, url: "https://www.gnu.org/software/gnucobol/"
    },
    {
      id: "gnucomm", name: "GnuComm", cat: "net", tags: ["telephony", "voip", "sip"],
      summary: "The umbrella project for GNU telephony software such as Bayonne and SIP Witch.",
      about: "GnuComm groups the GNU Project's telecom software: the Bayonne telephony server, the SIP Witch call server, and their supporting libraries such as Common C++ (uCommon), ccAudio, ccScript, ccRTP and ZRTP. It is a family of packages rather than one program.",
      cmds: [], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["sipwitch", "bayonne", "ccrtp", "commoncpp"], stage: null, url: "https://www.gnu.org/software/gnucomm/"
    },
    {
      id: "gnudos", name: "GnuDOS", cat: "text", tags: ["console", "file-manager", "editor", "beginners"],
      summary: "Console programs, a file manager, text editor and form designer, for users coming from DOS.",
      about: "GnuDOS helps people used to DOS feel at home on a GNU system. It provides a console file manager (Prime), a text editor (Mino) and a form designer (Fog), plus a core library for building similar full-screen console tools. It has not had a release in many years.",
      cmds: ["prime", "mino", "fog"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gnuit", "ncurses"], stage: null, url: "https://www.gnu.org/software/gnudos/"
    },
    {
      id: "gnufm", name: "GNU FM", cat: "web", tags: ["music", "scrobbling", "community", "php"],
      summary: "Server software for a music community site that records and shares what people listen to.",
      about: "GNU FM runs a music website where listeners' players send a record of each song played (\"scrobbling\"), and users get listening statistics, recommendations and profiles. It is written in PHP and powers the Libre.fm service. Its development has been quiet for years.",
      cmds: [], try: null, example: null, lang: ["PHP"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null, url: "https://www.gnu.org/software/gnufm/"
    },
    {
      id: "gnugo", name: "GNU Go", cat: "games", tags: ["go", "board-game", "ai", "sgf"],
      summary: "A program that plays the board game Go, in a terminal or through graphical front ends.",
      about: "GNU Go plays Go against you, drawing the board in ASCII characters in a terminal, or through third-party graphical interfaces and Emacs. It reads and writes games in SGF (Smart Game Format) and talks to other programs with the Go Text Protocol (GTP) and the Go Modem Protocol. Newer neural-network engines are stronger, but it is small and easy to run.",
      cmds: ["gnugo"], try: "gnugo --boardsize 9", example: null, lang: ["C"], since: null, status: "inactive",
      fedora: "gnugo", brew: "gnu-go", related: ["gnubg", "chess"], stage: null, url: "https://www.gnu.org/software/gnugo/"
    },
    {
      id: "gnuit", name: "GNU Interactive Tools", cat: "text", tags: ["file-manager", "two-pane", "console", "hex-viewer"],
      summary: "Console tools: a two-pane file manager, an ASCII/hex file viewer and a process viewer.",
      about: "GNU Interactive Tools (gnuit) provide an orthodox, two-pane file manager in the style of Norton Commander, a file viewer that shows text or hexadecimal, and a process viewer and killer. Helper scripts include one that unpacks any kind of archive. Everything can be extended through configuration files. It has not had a release in many years.",
      cmds: [], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gnudos", "ncurses"], stage: null, url: "https://www.gnu.org/software/gnuit/"
    },
    {
      id: "gnujdoc", name: "GNU jdoc", cat: "meta", tags: ["japanese", "translation", "documentation"],
      summary: "A project that translated GNU manuals into Japanese.",
      about: "gnujdoc collected Japanese translations of the documentation of GNU packages, so Japanese-speaking users could read the manuals in their own language. It has not been active in many years.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: ["texinfo"], stage: null, url: "https://www.gnu.org/software/gnujdoc/"
    },
    {
      id: "gnujump", name: "GNUjump", cat: "games", tags: ["arcade", "platform", "multiplayer"],
      summary: "An arcade game where you jump from platform to platform while the floor keeps falling faster.",
      about: "In GNUjump you climb by jumping between platforms that drop away, faster the higher you get. It supports several players on one machine, themes for its graphics and sounds, and saving replays. It uses the SDL library.",
      cmds: ["gnujump"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: "gnujump", brew: null, related: ["gnukart"], stage: null, url: "https://www.gnu.org/software/gnujump/"
    },
    {
      id: "gnukart", name: "GNU Kart", cat: "games", tags: ["racing", "kart", "opengl", "sdl"],
      summary: "A simple kart racing game with characters based on GNU and free software mascots.",
      about: "GNU Kart is a 3D kart racing game drawn with OpenGL and SDL, meant to grow into a general, extensible racing game. It began as SpeedX and was renamed in 2010. Its Savannah page lists it as pre-alpha, and its last announced release was an alpha in 2010.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gnujump"], stage: null, url: "https://www.gnu.org/software/gnukart/"
    },
    {
      id: "gnulib", name: "Gnulib", cat: "build", tags: ["portability", "autoconf", "source-library", "modules"],
      summary: "The GNU portability library: shared source modules that GNU packages copy into their own trees.",
      about: "Gnulib collects code that many GNU packages need: replacements for functions missing or broken on some systems, Unicode string handling, hashing and much more. It is not installed as a compiled library; instead `gnulib-tool` copies the chosen modules and their Autoconf tests into your project. Coreutils, grep, tar and many other GNU packages use it.",
      cmds: ["gnulib-tool"], try: "gnulib-tool --list", example: null, lang: ["C", "Shell"], since: null, status: "active",
      fedora: "gnulib-devel", brew: null, related: ["autoconf", "automake", "coreutils"], stage: 17, url: "https://www.gnu.org/software/gnulib/"
    },
    {
      id: "gnumach", name: "GNU Mach", cat: "core", tags: ["microkernel", "hurd", "kernel", "mach"],
      summary: "The microkernel that the GNU Hurd runs on.",
      about: "GNU Mach is the GNU Project's version of the Mach microkernel. It handles only the basics, such as tasks, threads, memory and passing messages between processes; the Hurd's servers run on top of it and provide file systems, networking and the rest of the operating system. It runs on 32-bit and 64-bit x86 PCs.",
      cmds: [], try: null, example: null, lang: ["C"], since: null, status: "active",
      fedora: null, brew: null, related: ["hurd", "mig", "libc"], stage: 25, url: "https://www.gnu.org/software/gnumach/"
    },
    {
      id: "gnumed", name: "GNUmed", cat: "health", tags: ["medical-records", "emr", "clinic", "postgresql"],
      summary: "Electronic medical record software for running a paperless medical practice.",
      about: "GNUmed helps doctors keep patient records, problems, medications, test results and documents on the computer instead of on paper. It is a graphical client written in Python with wxPython, storing data in a PostgreSQL database. Its interface is available in several languages.",
      cmds: [], try: null, example: null, lang: ["Python"], since: null, status: "active",
      fedora: null, brew: null, related: ["health"], stage: null, url: "https://www.gnu.org/software/gnumed/"
    }
  );
})();
